const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { Blob, File } = require('node:buffer');

function backupContext(navigator, click = () => {}) {
  const events = [];
  const context = {
    navigator, Blob, File, Date, console,
    purchases: [], expenses: [], incomes: [], transfers: [], monthlyBudgets: {}, catBudgetsByMonth: {}, categoryLabels: {}, reminders: [], favorites: [], accounts: [], groceryItems: [],
    getDefaultPayer: () => '', getBackupStamp: () => 'stamp',
    setLastBackupAt: () => { events.push('timestamp'); return true; },
    updateBackupInfo: () => events.push('info'), toast: message => events.push(message),
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} },
    setTimeout: callback => callback(),
    document: { body: { appendChild: () => events.push('append') }, createElement: () => ({ click, remove: () => events.push('remove') }) }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../backup-restore.js'), 'utf8'), context);
  return { context, events };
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
  assert.equal(backup.accounts[0].openingPaise, 2500);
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
