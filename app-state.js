function loadLocalState(){
  const state=window.MoneyNestLocalStore.loadLocalState({curM,uid});
  purchases=state.purchases;
  expenses=state.expenses;
  incomes=state.incomes;
  transfers=state.transfers;
  monthlyBudgets=state.monthlyBudgets;
  catBudgetsByMonth=state.catBudgetsByMonth;
  categoryLabels=state.categoryLabels;
  reminders=state.reminders;
  favorites=state.favorites;
  window.__moneynestRepairs=state.repairs||0;
}
function normalizeState(data){
  return window.MoneyNestLocalStore.normalizeState(data,{curM,uid});
}
// Validates, repairs and saves a full state (used by restore). Returns {repairs} on success, false on failure.
function applyState(data){
  const state=normalizeState(data);
  state.purchases=normalizePurchaseStores(state.purchases);
  try {
    window.MoneyNestLocalStore.saveLocalState(state);
  } catch(err) {
    toast(err.message||'Local save failed. Export a backup and free browser storage.',4500);
    return false;
  }
  purchases=state.purchases;
  expenses=state.expenses;
  incomes=state.incomes;
  transfers=state.transfers;
  monthlyBudgets=state.monthlyBudgets;
  catBudgetsByMonth=state.catBudgetsByMonth;
  categoryLabels=state.categoryLabels;
  reminders=state.reminders;
  favorites=state.favorites;
  // The data is already saved at this point, so a cache problem must not look like a failed restore.
  try{ _buildPriceCache(); }catch(err){ console.warn('Price cache rebuild failed',err); }
  return {repairs:state.repairs||0};
}
function saveLocal(){
  try{
    window.MoneyNestLocalStore.saveLocalState({
      purchases,
      expenses,
      incomes,
      transfers,
      monthlyBudgets,
      catBudgetsByMonth,
      categoryLabels,
      reminders,
      favorites
    });
    return true;
  }catch(err){
    console.warn(err);
    toast(err.message||'Local save failed. Export a backup and free browser storage.',4500);
    return false;
  }
}
// Keeps several open windows/tabs in sync: reload from storage when another window saves.
function handleStorageEvent(event){
  if(event.storageArea&&event.storageArea!==localStorage) return;
  const wrap=document.getElementById('wrap');
  if(event.key===null||(event.key==='gt_state_v1'&&event.newValue===null)){
    // Another window cleared the data (reset); reload so this window cannot write stale data back.
    location.reload();
    return;
  }
  if(event.key!=='gt_state_v1'||!wrap||wrap.style.display==='none') return;
  try{
    loadLocalState();
    if(window.__moneynestRepairs){
      // Damaged data must go through the startup repair path (safe copy first), so reload instead.
      location.reload();
      return;
    }
    refreshAllViews();
    updateHdr();
    toast('Updated from another MoneyNest window');
  }catch(err){
    console.warn('Could not sync from another window',err);
  }
}
window.addEventListener('storage',handleStorageEvent);
function getProfileName(){
  return (localStorage.getItem(PROFILE_NAME_KEY) || 'User').trim() || 'User';
}
function setProfileName(name){
  localStorage.setItem(PROFILE_NAME_KEY, (name || 'User').trim() || 'User');
}
function renderProfileName(){
  const greetingNameEl=document.getElementById('homeGreetingName');
  const greetingInputEl=document.getElementById('homeGreetingInput');
  const profileName=getProfileName();
  if(greetingNameEl) greetingNameEl.textContent=profileName;
  if(greetingInputEl) greetingInputEl.value=profileName;
}
function editProfileName(){
  const titleRow=document.getElementById('helloTitleRow');
  const editRow=document.getElementById('helloNameEdit');
  const input=document.getElementById('homeGreetingInput');
  if(!titleRow||!editRow||!input) return;
  input.value=getProfileName();
  titleRow.classList.add('editing');
  editRow.classList.add('on');
  setTimeout(()=>{
    input.focus();
    input.select();
  },0);
}
function closeProfileNameInline(){
  document.getElementById('helloTitleRow')?.classList.remove('editing');
  document.getElementById('helloNameEdit')?.classList.remove('on');
}
function saveProfileNameInline(){
  const input=document.getElementById('homeGreetingInput');
  const cleaned=(input?.value||'').trim();
  if(!cleaned){
    toast('Name cannot be empty');
    input?.focus();
    return;
  }
  setProfileName(cleaned);
  renderProfileName();
  closeProfileNameInline();
  toast('Name updated');
}
function getLastBackupAt(){
  return Number(localStorage.getItem(LAST_BACKUP_AT_KEY) || '0') || 0;
}
function setLastBackupAt(timestamp){
  localStorage.setItem(LAST_BACKUP_AT_KEY, String(Number(timestamp) || Date.now()));
}
function formatBackupTime(timestamp){
  if(!timestamp) return 'Never';
  const date=new Date(timestamp);
  return `${date.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})} at ${date.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})}`;
}
function getBackupStamp(date=new Date()){
  return `${date.getFullYear()}${String(date.getMonth()+1).padStart(2,'0')}${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}${String(date.getMinutes()).padStart(2,'0')}${String(date.getSeconds()).padStart(2,'0')}`;
}
function updateBackupInfo(){
  const backupInfoEl=document.getElementById('backupInfo');
  if(!backupInfoEl) return;
  const lastBackupAt=getLastBackupAt();
  backupInfoEl.classList.remove('warn');
  if(!lastBackupAt){
    backupInfoEl.classList.add('warn');
    backupInfoEl.textContent=hasAnyLocalData()
      ?'Backup reminder: No backup download started yet. Download one now to protect your data.'
      :'Last backup download: Never';
    return;
  }
  const ageDays=Math.floor((Date.now()-lastBackupAt)/(24*60*60*1000));
  if(ageDays>=7){
    backupInfoEl.classList.add('warn');
    backupInfoEl.textContent=`Backup reminder: Last backup download was started ${ageDays} days ago. Export a fresh backup.`;
    return;
  }
  backupInfoEl.textContent=`Last backup download started: ${formatBackupTime(lastBackupAt)}. Check your downloads.`;
}
function hasAnyLocalData(){
  return !!(
    purchases.length||
    expenses.length||
    incomes.length||
    transfers.length||
    reminders.length||
    favorites.length||
    Object.keys(monthlyBudgets||{}).length||
    Object.keys(catBudgetsByMonth||{}).length
  );
}
