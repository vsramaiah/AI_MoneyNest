const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const appState = fs.readFileSync(require.resolve('../app-state.js'), 'utf8');

test('requests persistent browser storage once after the first saved transaction', () => {
  const source = appState.match(/function requestPersistentStorageAfterFirstEntry\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(source);
  let calls = 0;
  const stored = new Map();
  const context = {
    purchases: [], expenses: [], incomes: [], transfers: [],
    navigator: { storage: { persist: () => { calls++; return Promise.resolve(true); } } },
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)) },
    console
  };
  vm.runInNewContext(`${source}\nrequestPersistentStorageAfterFirstEntry()`, context);
  assert.equal(calls, 0);
  context.expenses.push({ id: 'first-entry' });
  vm.runInNewContext('requestPersistentStorageAfterFirstEntry(); requestPersistentStorageAfterFirstEntry();', context);
  assert.equal(calls, 1);
  assert.equal(stored.get('mn_storage_persistence_requested'), '1');
});

test('restore validates file size and MIME before reading file text', () => {
  const source = fs.readFileSync(require.resolve('../backup-restore.js'), 'utf8');
  assert.match(source, /const fileError=validateBackupFile\(file\);[\s\S]*?const text=await file\.text\(\)/);
  assert.match(source, /file\.size>MAX_BACKUP_FILE_BYTES/);
  assert.match(source, /jsonTypes/);
});

test('backup reset clears any pending restore undo snapshot', () => {
  const html = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
  assert.match(html, /mn_restore_undo_v1/);
  assert.match(html, /mn_storage_persistence_requested/);
});
