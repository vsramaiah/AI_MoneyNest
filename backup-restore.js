const BACKUP_SCHEMA_VERSION=10;
function isMoneyValue(value){
  if(typeof value==='number') return Number.isFinite(value);
  return typeof value==='string' && value.trim()!=='' && Number.isFinite(Number(value));
}
function validateBackupShape(data){
  if(!isPlainObject(data)) return {ok:false,message:'Backup file must contain a JSON object.'};
  if(data.app && data.app!=='MoneyNest') return {ok:false,message:'Backup file is not a MoneyNest export.'};
  if(data.exportedAt!==undefined && !isValidDateValue(data.exportedAt)) return {ok:false,message:'Backup export date is invalid.'};
  if(!isValidVersionValue(data.version)) return {ok:false,message:'Backup version is invalid.'};
  if(data.schemaVersion!==undefined){
    if(!Number.isInteger(data.schemaVersion)||data.schemaVersion<1) return {ok:false,message:'Backup schema version is invalid.'};
    if(data.schemaVersion>BACKUP_SCHEMA_VERSION) return {ok:false,message:`This backup was made by a newer version of MoneyNest (format ${data.schemaVersion}). Update the app, then try again.`};
  }
  try{ window.MoneyNestMoney.migrateMoneyState(data); }catch(error){ return {ok:false,message:'Backup contains an invalid money amount or unsupported format.'}; }
  if(!validateBackupEntryArray(data.purchases,[item=>typeof item.store==='string',item=>item.total===undefined||isMoneyValue(item.total),item=>validateBackupItems(item.items)])) return {ok:false,message:'Backup purchases data is invalid.'};
  if(!validateBackupEntryArray(data.expenses,[item=>isMoneyValue(item.amount),item=>typeof item.category==='string'])) return {ok:false,message:'Backup expenses data is invalid.'};
  if(!validateBackupEntryArray(data.incomes,[item=>isMoneyValue(item.amount),item=>typeof item.category==='string'])) return {ok:false,message:'Backup incomes data is invalid.'};
  if(!validateBackupEntryArray(data.transfers,[item=>isMoneyValue(item.amount),item=>typeof item.from==='string',item=>typeof item.to==='string'])) return {ok:false,message:'Backup transfers data is invalid.'};
  if(!validateNumericMap(data.monthlyBudgets||{})) return {ok:false,message:'Backup monthly budgets are invalid.'};
  if(!validateNestedNumericMap(data.catBudgetsByMonth||{})) return {ok:false,message:'Backup category budgets are invalid.'};
  if(data.categoryLabels!==undefined && !validateStringMap(data.categoryLabels)) return {ok:false,message:'Backup category labels are invalid.'};
  if(data.defaultPayer!==undefined && typeof data.defaultPayer!=='string') return {ok:false,message:'Backup default payer is invalid.'};
  if(data.reminders!==undefined && !window.MoneyNestLocalStore.validReminders(data.reminders)) return {ok:false,message:'Backup reminders are invalid.'};
  if(data.favorites!==undefined && !window.MoneyNestLocalStore.validFavorites(data.favorites)) return {ok:false,message:'Backup favourites are invalid.'};
  if(data.schemaVersion>=6){
    const options={allowLegacyUpi:data.schemaVersion<8};
    if(!window.MoneyNestLocalStore.validAccounts(data.accounts,options)) return {ok:false,message:'Backup accounts are invalid.'};
    try{window.MoneyNestLocalStore.validateAccountLinks(data,options);}catch(error){return {ok:false,message:'Backup account links are invalid.'};}
  }
  if(data.schemaVersion>=9&&(!window.MoneyNestGrocery.validGroceryItems(data.groceryItems)||!window.MoneyNestGrocery.validatePurchaseLinks(data.purchases,data.groceryItems))) return {ok:false,message:'Backup grocery catalog is invalid.'};
  return {ok:true};
}
function buildBackupSnapshot(timestamp=new Date()){
  return {
    app:'MoneyNest',
    schemaVersion:BACKUP_SCHEMA_VERSION,
    exportedAt:timestamp.toISOString(),
    purchases,
    expenses,
    incomes,
    transfers,
    monthlyBudgets,
    catBudgetsByMonth,
    categoryLabels,
    reminders,
    favorites,
    accounts,
    groceryItems,
    defaultPayer:getDefaultPayer()
  };
}
async function downloadBackupFile({timestamp=new Date(),silent=false}={}){
  let url=null;
  let anchor=null;
  try{
    const blob=new Blob([JSON.stringify(buildBackupSnapshot(timestamp),null,2)],{type:'application/json;charset=utf-8'});
    const filename=`moneynest-backup-${getBackupStamp(timestamp)}.json`;
    let file=null;
    try{file=typeof File==='function'?new File([blob],filename,{type:'application/json'}):null;}catch(error){console.warn('Backup file sharing is unavailable',error);}
    let canShare=false;
    if(file&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'){
      try{canShare=navigator.canShare({files:[file]});}catch(error){canShare=false;}
    }
    let shared=false;
    if(canShare){
      try{
        await navigator.share({files:[file],title:'MoneyNest backup'});
        shared=true;
      }catch(error){
        if(error?.name==='AbortError') return false;
        console.warn('Backup sharing failed; trying download',error);
      }
    }
    if(!shared){
      url=URL.createObjectURL(blob);
      anchor=document.createElement('a');
      anchor.href=url;
      anchor.download=filename;
      document.body.appendChild(anchor);
      anchor.click();
    }
    const saved=setLastBackupAt(timestamp.getTime());
    if(saved!==false){
      updateBackupInfo();
      if(!silent) toast(shared?'Backup shared. Verify it was saved.':'Backup download started. Check your downloads.');
    }
    return true;
  }catch(error){
    console.warn('Backup could not be shared or downloaded',error);
    if(error?.name!=='AbortError') toast('Backup could not be shared or downloaded.',5000);
    return false;
  }finally{
    if(url) setTimeout(()=>{anchor?.remove();URL.revokeObjectURL(url);},1000);
    else anchor?.remove();
  }
}
function exportBackupJson(){
  return downloadBackupFile({timestamp:new Date()});
}
function triggerRestoreBackup(){
  document.getElementById('restoreBackupInput')?.click();
}
function showRestoredTransactions(){
  const entries=[...purchases,...expenses,...incomes,...transfers];
  if(!entries.length){
    goTab('dash',document.getElementById('navDash'));
    return false;
  }
  const latest=entries.reduce((newest,entry)=>{
    const value=Date.parse(entry.datetime);
    return Number.isFinite(value)&&value>newest?value:newest;
  },0);
  if(latest) sessionCursor=new Date(latest);
  sessionCategoryFilter=null;
  const search=document.getElementById('txSearch');
  const type=document.getElementById('txFilter');
  const account=document.getElementById('txAccountFilter');
  const payer=document.getElementById('txPaidByFilter');
  const sheet=document.getElementById('txFilterSheet');
  const toggle=document.getElementById('txFilterToggle');
  if(search) search.value='';
  if(type) type.value='all';
  if(account) account.value='';
  if(payer) payer.value='';
  if(sheet) sheet.hidden=true;
  toggle?.setAttribute('aria-expanded','false');
  goTab('list',document.getElementById('navList'));
  return true;
}
async function handleRestoreBackup(event){
  const file=event.target.files?.[0];
  if(!file) return;
  try{
    const text=await file.text();
    const parsed=JSON.parse(text);
    const validation=validateBackupShape(parsed);
    if(!validation.ok){
      toast(validation.message || 'Invalid backup file', 5000);
      return;
    }
    if(hasAnyLocalData()){
      if(!confirm('Restoring will replace all current MoneyNest transactions, accounts, grocery items, budgets, reminders, and favourites. Continue?')) return;
      if(confirm('Download a backup of your current data first?\n\nOK = download a backup now.\nCancel = skip the backup and continue.')){
        if(!await downloadBackupFile({silent:true})) return;
        if(!confirm('A backup was shared or a download was started. Confirm the file is saved, then press OK to replace the current data.')) return;
      }
    }
    // Nothing is replaced until applyState saves successfully; it throws or returns false before that point.
    const applied=applyState(parsed);
    if(!applied) return;
    // From here on the data HAS been replaced, so follow-up problems are reported as warnings, not as a failed restore.
    const warnings=[];
    try{
      if(typeof parsed.defaultPayer==='string'){
        if(parsed.defaultPayer.trim()) localStorage.setItem(DEFAULT_PAYER_KEY,parsed.defaultPayer.trim());
        else localStorage.removeItem(DEFAULT_PAYER_KEY);
      }
    }catch(err){ console.warn(err); warnings.push('the default payer'); }
    try{ refreshAllViews(); updateHdr(); }catch(err){ console.warn(err); warnings.push('refreshing the screen'); }
    try{
      if(localStorage.getItem(ONBOARDED_KEY)==='pending_restore'){
        localStorage.setItem(ONBOARDED_KEY,'1');
        completeSetup();
      }
    }catch(err){ console.warn(err); warnings.push('opening the app'); }
    const restoredEntryCount=purchases.length+expenses.length+incomes.length+transfers.length;
    try{showRestoredTransactions();}catch(err){console.warn('Could not open restored transactions',err);warnings.push('showing restored transactions');}
    if(warnings.length){
      toast(`Backup restored, but ${warnings.join(' and ')} did not finish. Reload the app to continue.`,7000);
    }else if(applied.repairs){
      toast(`Backup restored. Showing ${restoredEntryCount} entr${restoredEntryCount===1?'y':'ies'} in Transactions; ${applied.repairs} damaged item${applied.repairs!==1?'s were':' was'} repaired.`,6000);
    }else{
      toast(restoredEntryCount?`Backup restored. Showing ${restoredEntryCount} entr${restoredEntryCount===1?'y':'ies'} in Transactions.`:'Backup restored locally. This backup has no transactions.',5000);
    }
  }catch(err){
    console.warn(err);
    toast('Backup restore failed. Your current data was not changed. Use a valid MoneyNest backup JSON.',5000);
  }finally{
    event.target.value='';
  }
}
