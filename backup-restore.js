const BACKUP_SCHEMA_VERSION=4;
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
  if(!validateBackupEntryArray(data.purchases,[item=>isValidDateValue(item.datetime),item=>typeof item.store==='string',item=>item.total===undefined||isMoneyValue(item.total),item=>validateBackupItems(item.items)])) return {ok:false,message:'Backup purchases data is invalid.'};
  if(!validateBackupEntryArray(data.expenses,[item=>isMoneyValue(item.amount),item=>isValidDateValue(item.datetime),item=>typeof item.category==='string'])) return {ok:false,message:'Backup expenses data is invalid.'};
  if(!validateBackupEntryArray(data.incomes,[item=>isMoneyValue(item.amount),item=>isValidDateValue(item.datetime),item=>typeof item.category==='string'])) return {ok:false,message:'Backup incomes data is invalid.'};
  if(!validateBackupEntryArray(data.transfers,[item=>isMoneyValue(item.amount),item=>isValidDateValue(item.datetime),item=>typeof item.from==='string',item=>typeof item.to==='string'])) return {ok:false,message:'Backup transfers data is invalid.'};
  if(!validateNumericMap(data.monthlyBudgets||{})) return {ok:false,message:'Backup monthly budgets are invalid.'};
  if(!validateNestedNumericMap(data.catBudgetsByMonth||{})) return {ok:false,message:'Backup category budgets are invalid.'};
  if(data.categoryLabels!==undefined && !validateStringMap(data.categoryLabels)) return {ok:false,message:'Backup category labels are invalid.'};
  if(data.defaultPayer!==undefined && typeof data.defaultPayer!=='string') return {ok:false,message:'Backup default payer is invalid.'};
  if(data.reminders!==undefined && !window.MoneyNestLocalStore.validReminders(data.reminders)) return {ok:false,message:'Backup reminders are invalid.'};
  if(data.favorites!==undefined && !window.MoneyNestLocalStore.validFavorites(data.favorites)) return {ok:false,message:'Backup favourites are invalid.'};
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
    defaultPayer:getDefaultPayer()
  };
}
function downloadBackupFile({timestamp=new Date(),silent=false}={}){
  const snapshot=buildBackupSnapshot(timestamp);
  const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=`moneynest-backup-${getBackupStamp(timestamp)}.json`;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  setLastBackupAt(timestamp.getTime());
  updateBackupInfo();
  if(!silent){
    toast('Backup download started. Check your downloads.');
  }
}
function exportBackupJson(){
  downloadBackupFile({timestamp:new Date()});
}
function triggerRestoreBackup(){
  document.getElementById('restoreBackupInput')?.click();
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
      if(!confirm('Restoring will replace all current MoneyNest transactions, budgets, reminders, and favourites. Continue?')) return;
      if(confirm('Download a backup of your current data first?\n\nOK = download a backup now.\nCancel = skip the backup and continue.')){
        downloadBackupFile({silent:true});
        if(!confirm('A backup download was started. Confirm the file is saved, then press OK to replace the current data.')) return;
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
    if(warnings.length){
      toast(`Backup restored, but ${warnings.join(' and ')} did not finish. Reload the app to continue.`,7000);
    }else if(applied.repairs){
      toast(`Backup restored. ${applied.repairs} damaged item${applied.repairs!==1?'s were':' was'} repaired.`,5000);
    }else{
      toast('Backup restored locally');
    }
  }catch(err){
    console.warn(err);
    toast('Backup restore failed. Your current data was not changed. Use a valid MoneyNest backup JSON.',5000);
  }finally{
    event.target.value='';
  }
}
