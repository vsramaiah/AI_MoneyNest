const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { Blob, File } = require('node:buffer');

function backupContext(navigator, click = () => {}) {
  const events = [];
  const stored = new Map();
  const context = {
    navigator, Blob, File, Date, console,
    window: { MoneyNestLocalStore: { SUPPORTED_SCHEMA: 10 }, MoneyNestPriceUtils: { APP_VERSION: '2.3.4' } },
    purchases: [], expenses: [], incomes: [], transfers: [], monthlyBudgets: {}, catBudgetsByMonth: {}, categoryLabels: {}, reminders: [], favorites: [], accounts: [], groceryItems: [],
    getDefaultPayer: () => '', getProfileName: () => 'Asha', getBackupStamp: () => 'stamp',
    PROFILE_NAME_KEY: 'profile', DEFAULT_PAYER_KEY: 'payer',
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: key => stored.delete(key) },
    setLastBackupAt: () => { events.push('timestamp'); return true; },
    updateBackupInfo: () => events.push('info'), toast: message => events.push(message),
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} },
    setTimeout: callback => callback(),
    document: { body: { appendChild: () => events.push('append') }, createElement: () => ({ click, remove: () => events.push('remove') }) }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../backup-restore.js'), 'utf8'), context);
  return { context, events, stored };
}

test('backup shares files and records time only after success', async () => {
  const { context, events } = backupContext({ canShare: () => true, share: async () => { events.push('share'); } });
  assert.equal(await context.downloadBackupFile(), true);
  assert.deepEqual(events.slice(0, 2), ['share', 'timestamp']);
});

test('backup snapshots include accounts and grocery catalog in schema 10', () => {
  const { context } = backupContext({});
  context.accounts.push({ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 2500, archived: false });
  const backup = context.buildBackupSnapshot();
  assert.equal(backup.schemaVersion, 10);
  assert.equal(backup.appVersion, '2.3.4');
  assert.equal(backup.profileName, 'Asha');
  assert.equal(backup.accounts[0].openingPaise, 2500);
});

test('restore uses one Cancel, Replace, or Back up and Replace modal', () => {
  const source = fs.readFileSync(require.resolve('../backup-restore.js'), 'utf8');
  assert.match(source, /function requestRestoreChoice\(\)/);
  assert.doesNotMatch(source, /confirm\(/);
  const html = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
  for (const choice of ['cancel', 'replace', 'backup']) assert.match(html, new RegExp(`data-restore-choice="${choice}"`));
  assert.match(html, /Back up &amp; Replace/);
});

test('backup file type and size are checked before reading content', async () => {
  const { context } = backupContext({});
  let reads = 0;
  const badFile = { name: 'backup.png', type: 'image/png', size: 10, text: async () => { reads++; return '{}'; } };
  const event = { target: { files: [badFile], value: 'selected' } };
  await context.handleRestoreBackup(event);
  assert.equal(reads, 0);
  assert.equal(event.target.value, '');
  assert.match(context.validateBackupFile({ name: 'big.json', type: 'application/json', size: 50 * 1024 * 1024 + 1 }), /50 MB/);
  assert.equal(context.validateBackupFile({ name: 'ok.json', type: 'application/json', size: 10 }), '');
});

test('undo snapshot includes current profile and state before replacement', () => {
  const { context, stored } = backupContext({});
  context.expenses.push({ id: 'existing', amount: 100 });
  assert.equal(context.saveRestoreUndoSnapshot(), true);
  const snapshot = JSON.parse(stored.get('mn_restore_undo_v1'));
  assert.equal(snapshot.profileName, 'Asha');
  assert.equal(snapshot.expenses[0].id, 'existing');
});

test('restore undo notice dismisses after five seconds and expires its snapshot', () => {
  const { context, stored } = backupContext({});
  let dismiss;
  let delay;
  const notice = { hidden: true, remove(){this.removed=true;} };
  context.document = { getElementById: id => id==='restoreUndoNotice'?notice:null };
  context.setTimeout = (callback, milliseconds) => { dismiss=callback; delay=milliseconds; return 7; };
  context.clearTimeout = () => {};
  stored.set('mn_restore_undo_v1', JSON.stringify({ app:'MoneyNest' }));
  context.showRestoreUndoNotice();
  assert.equal(notice.hidden, false);
  assert.equal(delay, 5000);
  dismiss();
  assert.equal(notice.removed, true);
  assert.equal(stored.has('mn_restore_undo_v1'), false);
});

test('undo restore reapplies the snapshot and restores profile preferences', () => {
  const { context, stored, events } = backupContext({});
  const snapshot = { app: 'MoneyNest', appVersion: '2.3.4', schemaVersion: 10, profileName: 'Asha', defaultPayer: 'Ram' };
  stored.set('mn_restore_undo_v1', JSON.stringify(snapshot));
  context.validateBackupShape = () => ({ ok: true });
  context.applyState = data => { events.push(['apply', data]); return { repairs: 0 }; };
  context.renderProfileName = () => events.push('profile');
  context.refreshAllViews = () => events.push('refresh');
  context.updateHdr = () => events.push('header');
  context.showRestoredTransactions = () => events.push('transactions');
  context.document = { getElementById: () => ({ remove: () => events.push('hide') }) };
  assert.equal(context.undoLastRestore(), true);
  assert.equal(stored.get('profile'), 'Asha');
  assert.equal(stored.get('payer'), 'Ram');
  assert.equal(stored.has('mn_restore_undo_v1'), false);
  assert(events.some(event => Array.isArray(event) && event[0] === 'apply'));
});

test('restored transactions open the newest month with list filters cleared', () => {
  const { context, events } = backupContext({});
  const controls = {
    txSearch: { value: 'old query' },
    txFilter: { value: 'income' },
    txAccountFilter: { value: 'old-account' },
    txPaidByFilter: { value: 'old-payer' },
    txFilterSheet: { hidden: false },
    txFilterToggle: { setAttribute: (...args) => events.push(args) },
    navList: { id: 'navList' }
  };
  context.document = { getElementById: id => controls[id] || null };
  context.purchases.push({ datetime: '2026-02-18T12:00:00' });
  context.expenses.push({ datetime: '2026-03-04T12:00:00' });
  context.incomes.push({ datetime: '2026-01-09T12:00:00' });
  context.transfers.push({ datetime: '2026-02-25T12:00:00' });
  context.sessionCursor = new Date('2026-12-01T00:00:00');
  context.sessionCategoryFilter = { key: 'old-category' };
  context.goTab = (...args) => events.push(args);

  assert.equal(context.showRestoredTransactions(), true);
  assert.equal(context.sessionCursor.getFullYear(), 2026);
  assert.equal(context.sessionCursor.getMonth(), 2);
  assert.equal(controls.txSearch.value, '');
  assert.equal(controls.txFilter.value, 'all');
  assert.equal(controls.txAccountFilter.value, '');
  assert.equal(controls.txPaidByFilter.value, '');
  assert.equal(controls.txFilterSheet.hidden, true);
  assert.equal(context.sessionCategoryFilter, null);
  assert.equal(events.at(-1)[0], 'list');
});

test('cancelled share does not record time or report success', async () => {
  const { context, events } = backupContext({ canShare: () => true, share: async () => { const error = new Error('cancel'); error.name = 'AbortError'; throw error; } });
  assert.equal(await context.downloadBackupFile(), false);
  assert.equal(events.length, 0);
});

test('failed share falls back to downloading the backup', async () => {
  const backup = backupContext({ canShare: () => true, share: async () => { throw new Error('share unavailable'); } }, () => backup.events.push('click'));
  assert.equal(await backup.context.downloadBackupFile(), true);
  assert.deepEqual(backup.events.slice(0, 3), ['append', 'click', 'timestamp']);
  assert(backup.events.includes('Backup download started. Check your downloads.'));
});

test('download attaches and removes the link, and failure does not record time', async () => {
  const good = backupContext({}, () => good.events.push('click'));
  assert.equal(await good.context.downloadBackupFile(), true);
  assert.deepEqual(good.events.slice(0, 3), ['append', 'click', 'timestamp']);
  assert(good.events.includes('remove'));
  const failed = backupContext({}, () => { throw new Error('blocked'); });
  assert.equal(await failed.context.downloadBackupFile(), false);
  assert(!failed.events.includes('timestamp'));
  assert(failed.events.includes('remove'));
});

test('a selected backup folder receives the JSON snapshot instead of a browser download', async () => {
  const backup = backupContext({ share: () => { throw new Error('folder save should not share'); } });
  const writes = [];
  const directory = {
    name: 'MoneyNest Backups',
    getFileHandle: async (name, options) => {
      assert.match(name, /^moneynest-backup-/);
      assert.equal(options.create, true);
      return { createWritable: async () => ({ write: async blob => writes.push(await blob.text()), close: async () => writes.push('closed') }) };
    }
  };
  backup.context.getBackupDirectoryHandle = async () => directory;
  backup.context.requestBackupDirectoryPermission = async () => true;
  assert.equal(await backup.context.downloadBackupFile(), true);
  assert.equal(writes.at(-1), 'closed');
  assert.equal(JSON.parse(writes[0]).app, 'MoneyNest');
  assert(!backup.events.includes('append'));
  assert(backup.events.includes('Backup saved in “MoneyNest Backups”.'));
});

test('restore selection lists only JSON and BK files from the saved folder', async () => {
  const backup = backupContext({});
  const folderFiles = [
    ['moneynest-backup-2026-12-12.json', { kind: 'file' }],
    ['old-backup.bk', { kind: 'file' }],
    ['notes.txt', { kind: 'file' }],
    ['subfolder', { kind: 'directory' }]
  ];
  const directory = { name: 'MoneyNest Backups', async *entries(){ yield* folderFiles; } };
  let options = [];
  let opened = false;
  const select = { replaceChildren(...items){ options=items; }, focus(){} };
  const modal = { hidden: true, classList: { add(){opened=true;} }, querySelector(){return select;} };
  backup.context.document = { getElementById(id){ return id==='backupFolderRestoreSelect'?select:id==='backupFolderRestoreModal'?modal:null; }, createElement(){return {}} };
  backup.context.getBackupDirectoryHandle = async () => directory;
  backup.context.requestBackupDirectoryPermission = async () => true;
  await backup.context.triggerRestoreBackup();
  assert.equal(opened, true);
  assert.deepEqual(options.map(option=>option.textContent).sort(), ['moneynest-backup-2026-12-12.json','old-backup.bk'].sort());
});

test('restore opens the selected file handle from the saved folder only', async () => {
  const backup = backupContext({});
  const expectedFile = { name: 'inside-folder.json', type: 'application/json', size: 20 };
  let restoredFile = null;
  let closed = false;
  const picker = { classList: { add(){}, remove(){closed=true;} }, hidden: false, querySelector(){return select;} };
  const select = { value: '0', replaceChildren(...options){this.value=options[0]?.value||'0';}, focus(){} };
  backup.context.document = { getElementById(id){ return id==='backupFolderRestoreSelect'?select:id==='backupFolderRestoreModal'?picker:null; }, createElement(){return {}} };
  backup.context.getBackupDirectoryHandle = async()=>({async *entries(){yield ['inside-folder.json',{kind:'file',getFile:async()=>expectedFile}];}});
  backup.context.requestBackupDirectoryPermission = async()=>true;
  backup.context.handleRestoreBackup = async event=>{restoredFile=event.target.files[0];};
  await backup.context.triggerRestoreBackup();
  assert.equal(await backup.context.restoreSelectedFolderBackup(), true);
  assert.equal(restoredFile, expectedFile);
  assert.equal(closed, true);
});

test('Device Backup UI exposes remembered-folder controls and a folder-only restore selector', () => {
  const html = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
  assert.match(html, /id="backupFolderName"/);
  assert.match(html, /id="backupFolderChoose" onclick="chooseBackupDirectory\(\)"/);
  assert.match(html, /id="backupFolderForget" onclick="forgetBackupDirectory\(\)"/);
  assert.match(html, /id="backupFolderRestoreSelect"/);
  assert.match(html, /onclick="restoreSelectedFolderBackup\(\)"/);
});

test('backup version validation accepts older dotted versions', () => {
  const html = fs.readFileSync(path.join(__dirname, '../moneynest-app.html'), 'utf8');
  const start = html.indexOf('function isValidVersionValue(');
  const end = html.indexOf('function validateBackupEntryArray(', start);
  assert(start >= 0 && end > start);
  const context = {};
  vm.runInNewContext(html.slice(start, end), context);
  for (const version of [undefined, null, 2, '2.0', '2.1.1', 'v2.1.1']) assert.equal(context.isValidVersionValue(version), true);
  assert.equal(context.isValidVersionValue('not-a-version'), false);
});
