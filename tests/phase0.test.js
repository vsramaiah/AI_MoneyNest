const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const money = require('../money.js');
const accounts = require('../accounts.js');
const priceUtils = require('../price-utils.js');
const grocery = require('../grocery-catalog.js');
const reminders = require('../reminder-utils.js');
const reports = require('../report-utils.js');

const deps = { curM: () => '2026-12', uid: () => 'migrated-item' };
const accountSet = () => [
  { id: 'account-cash', name: 'Cash', type: 'cash', openingPaise: 0, archived: false },
  { id: 'account-bank', name: 'Account', type: 'bank', openingPaise: 5000, archived: false },
  { id: 'account-credit', name: 'Credit Card', type: 'credit_card', openingPaise: -1000, archived: false }
];

function schemaFixture(version) {
  const amount = version < 5 ? 25 : 2500;
  const item = { name: 'Rice', qty: 1, unit: 'kg', price: amount };
  if (version >= 9) item.itemId = 'rice';
  const accountId = version >= 6 ? 'account-cash' : undefined;
  const withAccount = value => accountId ? { ...value, accountId } : value;
  const fixture = {
    schemaVersion: version,
    purchases: [withAccount({ id: 'purchase-1', datetime: '2026-12-01T10:00:00.000Z', store: 'Local Shop', payMode: 'Cash', total: amount, items: [item] })],
    expenses: [withAccount({ id: 'expense-1', datetime: '2026-12-02T10:00:00.000Z', category: 'Essentials', amount })],
    incomes: [{ id: 'income-1', datetime: '2026-12-03T10:00:00.000Z', category: 'Salary', amount, ...(version >= 6 ? { accountId: 'account-bank' } : {}) }],
    transfers: [{ id: 'transfer-1', datetime: '2026-12-04T10:00:00.000Z', amount, from: 'Cash', to: 'Ram', direction: 'sent', ...(version >= 5 ? { kind: 'person' } : {}), ...(version >= 6 ? { accountId: 'account-cash' } : {}) }],
    monthlyBudgets: { '2026-12': amount },
    catBudgetsByMonth: { '2026-12': { Essentials: amount } },
    categoryLabels: { Essentials: 'Essentials' }
  };
  if (version >= 6) fixture.accounts = accountSet();
  if (version >= 9) fixture.groceryItems = [{ id: 'rice', name: 'Rice', baseUnit: 'kg', aliases: ['Sona Masoori'] }];
  return fixture;
}

function createStore() {
  const values = new Map();
  const localStorage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  const context = {
    window: { MoneyNestMoney: money, MoneyNestAccounts: accounts, MoneyNestGrocery: grocery },
    localStorage,
    console
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../local-store.js'), 'utf8'), context);
  return context.window.MoneyNestLocalStore;
}

function createBackupBuilder(state) {
  const context = {
    Date,
    window: { MoneyNestLocalStore: { SUPPORTED_SCHEMA: 10 } },
    ...state,
    getDefaultPayer: () => state.defaultPayer
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../backup-restore.js'), 'utf8'), context);
  return context.buildBackupSnapshot;
}

function persistentData(state) {
  return Object.fromEntries([
    'purchases', 'expenses', 'incomes', 'transfers', 'monthlyBudgets',
    'catBudgetsByMonth', 'categoryLabels', 'reminders', 'favorites',
    'accounts', 'groceryItems'
  ].map(key => [key, state[key]]));
}

test('all core UMD modules load directly in Node', () => {
  for (const module of [money, accounts, priceUtils, grocery, reminders, reports]) {
    assert.equal(typeof module, 'object');
    assert(Object.keys(module).length > 0);
  }
});

test('schema 4, 5, 8 and 9 backups migrate to schema 10', () => {
  const store = createStore();
  for (const version of [4, 5, 8, 9]) {
    const migrated = store.normalizeState(schemaFixture(version), deps);
    assert.equal(migrated.schema, 10, `schema ${version} should migrate to 10`);
    assert.equal(migrated.migrated, true);
    assert.equal(migrated.expenses[0].amount, 2500);
    assert.equal(migrated.purchases[0].total, 2500);
    assert.equal(migrated.incomes[0].amount, 2500);
    assert.equal(migrated.transfers[0].amount, 2500);
    assert.equal(migrated.monthlyBudgets['2026-12'], 2500);
    assert.equal(store.normalizeState(migrated, deps).migrated, false);
  }
});

test('schema 10 backup export, restore, and local reload preserve state', () => {
  const store = createStore();
  const source = {
    ...schemaFixture(10),
    reminders: [{ id: 'rent-reminder', title: 'Rent', dueDate: '2026-12-31', frequency: 'monthly', anchorDay: 31, amountPaise: 100000 }],
    favorites: [{ id: 'favorite-expense', type: 'expense', record: { id: 'expense-1', datetime: '2026-12-02T10:00:00.000Z', category: 'Essentials', amount: 2500, accountId: 'account-cash' } }],
    groceryItems: [{ id: 'rice', name: 'Rice', baseUnit: 'kg', aliases: ['Sona Masoori'] }],
    defaultPayer: 'Ram'
  };
  const exportSnapshot = createBackupBuilder(source);
  const exported = JSON.parse(JSON.stringify(exportSnapshot(new Date('2026-12-12T10:30:00.000Z'))));
  const restored = store.normalizeState(exported, deps);
  store.saveLocalState(restored);
  const reloaded = store.loadLocalState(deps);

  assert.equal(exported.schemaVersion, 10);
  assert.equal(exported.defaultPayer, 'Ram');
  assert.deepEqual(JSON.parse(JSON.stringify(persistentData(reloaded))), JSON.parse(JSON.stringify(persistentData(restored))));
});
