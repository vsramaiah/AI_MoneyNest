const BACKUP_SCHEMA_VERSION=window.MoneyNestLocalStore.SUPPORTED_SCHEMA;
const BACKUP_APP_VERSION=window.MoneyNestPriceUtils?.APP_VERSION||'0.0.0';
const RESTORE_UNDO_KEY='mn_restore_undo_v1';
const BACKUP_LOCATION_DB='moneynest-backup-location';
const BACKUP_LOCATION_STORE='settings';
const BACKUP_LOCATION_KEY='directory-handle';
const MAX_BACKUP_FILE_BYTES=50*1024*1024;
let restoreChoiceResolver=null;
let folderRestoreFiles=[];
let backupDirectoryLookup=null;
let restoreUndoDismissTimer=null;
function openBackupLocationDb(){
  if(typeof indexedDB==='undefined') return Promise.resolve(null);
  return new Promise(resolve=>{
    let request;
    try{request=indexedDB.open(BACKUP_LOCATION_DB,1);}catch(error){resolve(null);return;}
    request.onupgradeneeded=()=>request.result.createObjectStore(BACKUP_LOCATION_STORE);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>resolve(null);
  });
}
async function getBackupDirectoryHandle(){
  if(backupDirectoryLookup) return backupDirectoryLookup;
  backupDirectoryLookup=(async()=>{
    const db=await openBackupLocationDb();
    if(!db) return null;
    return new Promise(resolve=>{
      const request=db.transaction(BACKUP_LOCATION_STORE,'readonly').objectStore(BACKUP_LOCATION_STORE).get(BACKUP_LOCATION_KEY);
      request.onsuccess=()=>resolve(request.result||null);
      request.onerror=()=>resolve(null);
    });
  })();
  return backupDirectoryLookup;
}
async function saveBackupDirectoryHandle(handle){
  const db=await openBackupLocationDb();
  if(!db) throw new Error('Folder selection cannot be saved in this browser.');
  await new Promise((resolve,reject)=>{
    const transaction=db.transaction(BACKUP_LOCATION_STORE,'readwrite');
    transaction.objectStore(BACKUP_LOCATION_STORE).put(handle,BACKUP_LOCATION_KEY);
    transaction.oncomplete=resolve;
    transaction.onerror=()=>reject(transaction.error||new Error('Folder selection could not be saved.'));
    transaction.onabort=()=>reject(transaction.error||new Error('Folder selection could not be saved.'));
  });
  backupDirectoryLookup=Promise.resolve(handle);
}
async function clearBackupDirectoryHandle(){
  const db=await openBackupLocationDb();
  if(db) await new Promise((resolve,reject)=>{
    const transaction=db.transaction(BACKUP_LOCATION_STORE,'readwrite');
    transaction.objectStore(BACKUP_LOCATION_STORE).delete(BACKUP_LOCATION_KEY);
    transaction.oncomplete=resolve;
    transaction.onerror=()=>reject(transaction.error||new Error('Folder selection could not be cleared.'));
  });
  backupDirectoryLookup=Promise.resolve(null);
}
async function requestBackupDirectoryPermission(handle,mode='readwrite'){
  if(!handle) return false;
  if(typeof handle.queryPermission!=='function') return true;
  let permission=await handle.queryPermission({mode});
  if(permission!=='granted'&&typeof handle.requestPermission==='function') permission=await handle.requestPermission({mode});
  return permission==='granted';
}
async function chooseBackupDirectory(){
  if(typeof window.showDirectoryPicker!=='function'){
    toast('Choosing a backup folder is not supported by this browser. Downloads will use the browser’s normal location.',6000);
    return false;
  }
  try{
    const handle=await window.showDirectoryPicker({mode:'readwrite'});
    await saveBackupDirectoryHandle(handle);
    updateBackupFolderInfo();
    toast(`Backup folder set to “${handle.name}”.`);
    return true;
  }catch(error){
    if(error?.name!=='AbortError') toast('Could not save the selected backup folder.');
    return false;
  }
}
async function forgetBackupDirectory(){
  try{
    await clearBackupDirectoryHandle();
    updateBackupFolderInfo();
    toast('Saved backup folder cleared.');
    return true;
  }catch(error){
    toast('Could not clear the saved backup folder.');
    return false;
  }
}
async function updateBackupFolderInfo(){
  const label=document.getElementById('backupFolderName');
  const change=document.getElementById('backupFolderChoose');
  const forget=document.getElementById('backupFolderForget');
  if(!label) return;
  const handle=await getBackupDirectoryHandle();
  label.textContent=handle?`Backups saved in: ${handle.name}`:'Backup folder: Not selected';
  if(change) change.textContent=handle?'Change folder':'Choose folder';
  if(forget) forget.hidden=!handle;
}
async function listFolderBackupFiles(handle){
  if(!handle||typeof handle.entries!=='function') return [];
  const files=[];
  for await(const [name,entry] of handle.entries()){
    if(entry.kind==='file'&&/\.(json|bk)$/i.test(name)) files.push({name,handle:entry});
  }
  return files.sort((a,b)=>b.name.localeCompare(a.name,undefined,{numeric:true,sensitivity:'base'}));
}
function validateBackupFile(file){
  if(!file||!Number.isFinite(file.size)||file.size<=0) return 'The selected backup file is empty or unreadable.';
  if(file.size>MAX_BACKUP_FILE_BYTES) return 'Backup files must be 50 MB or smaller.';
  const fileType=String(file.type||'').split(';')[0].trim().toLowerCase();
  const jsonTypes=['application/json','text/json','application/octet-stream'];
  const jsonExtension=/\.(json|bk)$/i.test(String(file.name||''));
  if(!jsonExtension&&!['application/json','text/json'].includes(fileType)) return 'Choose a MoneyNest JSON backup file.';
  if(fileType&&!jsonTypes.includes(fileType)) return 'The selected file type is not supported. Choose a JSON backup.';
  if(!jsonExtension&&fileType==='application/octet-stream') return 'Choose a file with a .json or .bk extension.';
  return '';
}
function requestRestoreChoice(){
  const modal=document.getElementById('restoreConfirmModal');
  if(!modal) return Promise.resolve('cancel');
  return new Promise(resolve=>{
    restoreChoiceResolver=resolve;
    modal.hidden=false;
    modal.classList.add('on');
    modal.querySelector('[data-restore-choice="backup"]')?.focus();
    modal.addEventListener('click',event=>{if(event.target===modal)resolveRestoreChoice('cancel');},{once:true});
    document.addEventListener('keydown',handleRestoreModalKeydown);
  });
}
function handleRestoreModalKeydown(event){
  if(event.key==='Escape'){event.preventDefault();resolveRestoreChoice('cancel');}
}
function resolveRestoreChoice(choice){
  if(!restoreChoiceResolver) return;
  const resolve=restoreChoiceResolver;
  restoreChoiceResolver=null;
  const modal=document.getElementById('restoreConfirmModal');
  modal?.classList.remove('on');
  if(modal) modal.hidden=true;
  document.removeEventListener('keydown',handleRestoreModalKeydown);
  document.getElementById('restoreBackupInput')?.focus();
  resolve(choice);
}
function saveRestoreUndoSnapshot(){
  try{
    localStorage.setItem(RESTORE_UNDO_KEY,JSON.stringify(buildBackupSnapshot()));
    return true;
  }catch(error){
    console.warn('Could not save the pre-restore snapshot',error);
    toast('Could not create an undo snapshot. Restore was cancelled to protect your current data.',6000);
    return false;
  }
}
function showRestoreUndoNotice(){
  let notice=document.getElementById('restoreUndoNotice');
  if(!notice){
    notice=document.createElement('div');
    notice.id='restoreUndoNotice';
    notice.className='restore-undo-notice';
    notice.setAttribute('role','status');
    const label=document.createElement('span');
    label.textContent='Backup restored.';
    const button=document.createElement('button');
    button.type='button';
    button.textContent='Undo restore';
    button.addEventListener('click',undoLastRestore);
    notice.append(label,button);
    document.body.appendChild(notice);
  }
  notice.hidden=false;
  if(restoreUndoDismissTimer!==null) clearTimeout(restoreUndoDismissTimer);
  restoreUndoDismissTimer=setTimeout(()=>{
    restoreUndoDismissTimer=null;
    hideRestoreUndoNotice();
    try{localStorage.removeItem(RESTORE_UNDO_KEY);}catch(error){console.warn('Could not clear the expired restore undo snapshot',error);}
  },5000);
}
function hideRestoreUndoNotice(){
  if(restoreUndoDismissTimer!==null){clearTimeout(restoreUndoDismissTimer);restoreUndoDismissTimer=null;}
  document.getElementById('restoreUndoNotice')?.remove();
}
function restoreBackupPreferences(data){
  if(typeof data.profileName==='string'){
    if(data.profileName.trim()) localStorage.setItem(PROFILE_NAME_KEY,data.profileName.trim());
    else localStorage.removeItem(PROFILE_NAME_KEY);
    renderProfileName();
  }
  if(typeof data.defaultPayer==='string'){
    if(data.defaultPayer.trim()) localStorage.setItem(DEFAULT_PAYER_KEY,data.defaultPayer.trim());
    else localStorage.removeItem(DEFAULT_PAYER_KEY);
  }
}
function undoLastRestore(){
  let snapshot;
  try{snapshot=JSON.parse(localStorage.getItem(RESTORE_UNDO_KEY)||'null');}
  catch(error){toast('The undo snapshot could not be read.');return false;}
  if(!snapshot){toast('There is no restore to undo.');return false;}
  const validation=validateBackupShape(snapshot);
  if(!validation.ok){toast('The undo snapshot is invalid; current data was not changed.');return false;}
  const applied=applyState(snapshot);
  if(!applied) return false;
  try{
    restoreBackupPreferences(snapshot);
    localStorage.removeItem(RESTORE_UNDO_KEY);
  }catch(error){console.warn('Could not restore backup preferences',error);toast('Data was restored, but the profile settings could not be restored.');return false;}
  try{refreshAllViews();updateHdr();showRestoredTransactions();}catch(error){console.warn('Undo refresh failed',error);}
  hideRestoreUndoNotice();
  toast('Previous data restored.');
  return true;
}
function isMoneyValue(value){
  if(typeof value==='number') return Number.isFinite(value);
  return typeof value==='string' && value.trim()!=='' && Number.isFinite(Number(value));
}
function validateBackupShape(data){
  if(!isPlainObject(data)) return {ok:false,message:'Backup file must contain a JSON object.'};
  if(data.app && data.app!=='MoneyNest') return {ok:false,message:'Backup file is not a MoneyNest export.'};
  if(data.exportedAt!==undefined && !isValidDateValue(data.exportedAt)) return {ok:false,message:'Backup export date is invalid.'};
  if(!isValidVersionValue(data.version)) return {ok:false,message:'Backup version is invalid.'};
  if(data.appVersion!==undefined&&!isValidVersionValue(data.appVersion)) return {ok:false,message:'Backup app version is invalid.'};
  const schemaVersion=data.schemaVersion??data.schema??4;
  if(!Number.isInteger(schemaVersion)||schemaVersion<1) return {ok:false,message:'Backup schema version is invalid.'};
  if(schemaVersion>BACKUP_SCHEMA_VERSION) return {ok:false,message:`This backup was made by a newer version of MoneyNest (format ${schemaVersion}). Update the app, then try again.`};
  try{ window.MoneyNestMoney.migrateMoneyState(data,BACKUP_SCHEMA_VERSION); }catch(error){ return {ok:false,message:'Backup contains an invalid money amount or unsupported format.'}; }
  if(!validateBackupEntryArray(data.purchases,[item=>typeof item.store==='string',item=>item.total===undefined||isMoneyValue(item.total),item=>validateBackupItems(item.items)])) return {ok:false,message:'Backup purchases data is invalid.'};
  if(!validateBackupEntryArray(data.expenses,[item=>isMoneyValue(item.amount),item=>typeof item.category==='string'])) return {ok:false,message:'Backup expenses data is invalid.'};
  if(!validateBackupEntryArray(data.incomes,[item=>isMoneyValue(item.amount),item=>typeof item.category==='string'])) return {ok:false,message:'Backup incomes data is invalid.'};
  if(!validateBackupEntryArray(data.transfers,[item=>isMoneyValue(item.amount),item=>typeof item.from==='string',item=>typeof item.to==='string'])) return {ok:false,message:'Backup transfers data is invalid.'};
  if(!validateNumericMap(data.monthlyBudgets||{})) return {ok:false,message:'Backup monthly budgets are invalid.'};
  if(!validateNestedNumericMap(data.catBudgetsByMonth||{})) return {ok:false,message:'Backup category budgets are invalid.'};
  if(data.categoryLabels!==undefined && !validateStringMap(data.categoryLabels)) return {ok:false,message:'Backup category labels are invalid.'};
  if(data.defaultPayer!==undefined && typeof data.defaultPayer!=='string') return {ok:false,message:'Backup default payer is invalid.'};
  if(data.profileName!==undefined && typeof data.profileName!=='string') return {ok:false,message:'Backup profile name is invalid.'};
  if(data.reminders!==undefined && !window.MoneyNestLocalStore.validReminders(data.reminders)) return {ok:false,message:'Backup reminders are invalid.'};
  if(data.favorites!==undefined && !window.MoneyNestLocalStore.validFavorites(data.favorites)) return {ok:false,message:'Backup favourites are invalid.'};
  if(schemaVersion>=6){
    const options={allowLegacyUpi:schemaVersion<8};
    if(!window.MoneyNestLocalStore.validAccounts(data.accounts,options)) return {ok:false,message:'Backup accounts are invalid.'};
    try{window.MoneyNestLocalStore.validateAccountLinks(data,options);}catch(error){return {ok:false,message:'Backup account links are invalid.'};}
  }
  if(schemaVersion>=9&&(!window.MoneyNestGrocery.validGroceryItems(data.groceryItems)||!window.MoneyNestGrocery.validatePurchaseLinks(data.purchases,data.groceryItems))) return {ok:false,message:'Backup grocery catalog is invalid.'};
  return {ok:true};
}
function buildBackupSnapshot(timestamp=new Date()){
  return {
    app:'MoneyNest',
    appVersion:BACKUP_APP_VERSION,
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
    profileName:typeof getProfileName==='function'?getProfileName():'',
    defaultPayer:getDefaultPayer()
  };
}
async function downloadBackupFile({timestamp=new Date(),silent=false}={}){
  let url=null;
  let anchor=null;
  try{
    const blob=new Blob([JSON.stringify(buildBackupSnapshot(timestamp),null,2)],{type:'application/json;charset=utf-8'});
    const filename=`moneynest-backup-${getBackupStamp(timestamp)}.json`;
    const directoryHandle=await getBackupDirectoryHandle();
    let savedToFolder=false;
    if(directoryHandle){
      if(!await requestBackupDirectoryPermission(directoryHandle,'readwrite')){
        toast('Allow access to your saved backup folder, or choose the folder again in Settings.');
        return false;
      }
      const fileHandle=await directoryHandle.getFileHandle(filename,{create:true});
      const writable=await fileHandle.createWritable();
      try{await writable.write(blob);await writable.close();}
      catch(error){try{await writable.abort();}catch(abortError){}throw error;}
      savedToFolder=true;
    }
    let file=null;
    let shared=false;
    if(!savedToFolder){
      try{file=typeof File==='function'?new File([blob],filename,{type:'application/json'}):null;}catch(error){console.warn('Backup file sharing is unavailable',error);}
      let canShare=false;
      if(file&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'){
        try{canShare=navigator.canShare({files:[file]});}catch(error){canShare=false;}
      }
      if(canShare){
        try{await navigator.share({files:[file],title:'MoneyNest backup'});shared=true;}
        catch(error){if(error?.name==='AbortError')return false;console.warn('Backup sharing failed; trying download',error);}
      }
      if(!shared){
        url=URL.createObjectURL(blob);
        anchor=document.createElement('a');
        anchor.href=url;
        anchor.download=filename;
        document.body.appendChild(anchor);
        anchor.click();
      }
    }
    const saved=setLastBackupAt(timestamp.getTime());
    if(saved!==false){
      updateBackupInfo();
      if(!silent) toast(savedToFolder?`Backup saved in “${directoryHandle.name}”.`:shared?'Backup shared. Verify it was saved.':'Backup download started. Check your downloads.');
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
async function triggerRestoreBackup(){
  const directoryHandle=await getBackupDirectoryHandle();
  if(!directoryHandle){document.getElementById('restoreBackupInput')?.click();return;}
  if(!await requestBackupDirectoryPermission(directoryHandle,'read')){
    toast('Allow access to your saved backup folder, or choose the folder again in Settings.');
    return;
  }
  try{
    folderRestoreFiles=await listFolderBackupFiles(directoryHandle);
    if(!folderRestoreFiles.length){toast(`No .json or .bk backup files found in “${directoryHandle.name}”.`);return;}
    const select=document.getElementById('backupFolderRestoreSelect');
    if(select){
      select.replaceChildren(...folderRestoreFiles.map((file,index)=>{
        const option=document.createElement('option');
        option.value=String(index);
        option.textContent=file.name;
        return option;
      }));
    }
    const modal=document.getElementById('backupFolderRestoreModal');
    if(modal){modal.hidden=false;modal.classList.add('on');modal.querySelector('select')?.focus();}
  }catch(error){
    console.warn('Could not list backups in the saved folder',error);
    toast('Could not read the saved backup folder. Choose it again in Settings.');
  }
}
function closeBackupFolderRestorePicker(){
  const modal=document.getElementById('backupFolderRestoreModal');
  if(modal){modal.classList.remove('on');modal.hidden=true;}
}
async function restoreSelectedFolderBackup(){
  const index=Number(document.getElementById('backupFolderRestoreSelect')?.value);
  const selected=folderRestoreFiles[index];
  if(!selected){toast('Choose a backup file from the saved folder.');return false;}
  try{
    const file=await selected.handle.getFile();
    closeBackupFolderRestorePicker();
    await handleRestoreBackup({target:{files:[file],value:''}});
    return true;
  }catch(error){
    console.warn('Could not open backup from the saved folder',error);
    toast('Could not open that backup file.');
    return false;
  }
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
    const fileError=validateBackupFile(file);
    if(fileError){toast(fileError,5000);return;}
    const text=await file.text();
    const parsed=JSON.parse(text);
    const validation=validateBackupShape(parsed);
    if(!validation.ok){
      toast(validation.message || 'Invalid backup file', 5000);
      return;
    }
    if(hasAnyLocalData()||getProfileName()!=='User'||!!getDefaultPayer()){
      const choice=await requestRestoreChoice();
      if(choice==='cancel') return;
      if(choice==='backup'&&!await downloadBackupFile({silent:true})) return;
    }
    if(!saveRestoreUndoSnapshot()) return;
    // Nothing is replaced until applyState saves successfully; it throws or returns false before that point.
    const applied=applyState(parsed);
    if(!applied) return;
    // From here on the data HAS been replaced, so follow-up problems are reported as warnings, not as a failed restore.
    const warnings=[];
    try{
      restoreBackupPreferences(parsed);
    }catch(err){ console.warn(err); warnings.push('the profile settings'); }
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
    showRestoreUndoNotice();
  }catch(err){
    console.warn(err);
    toast('Backup restore failed. Your current data was not changed. Use a valid MoneyNest backup JSON.',5000);
  }finally{
    event.target.value='';
  }
}
