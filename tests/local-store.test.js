const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const context = { window: { MoneyNestMoney: require('../money.js'), MoneyNestAccounts: require('../accounts.js'), MoneyNestPriceUtils: require('../price-utils.js'), MoneyNestGrocery: require('../grocery-catalog.js') }, localStorage: {}, console };
vm.runInNewContext(fs.readFileSync(require.resolve('../local-store.js'), 'utf8'), context);
const { normalizeState } = context.window.MoneyNestLocalStore;
const deps = { curM: () => '2026-12', uid: () => 'new-id' };
const base = () => ({ purchases: [], expenses: [], incomes: [], transfers: [] });

test('keeps invalid dates and computes missing purchase totals', () => {
  const state = normalizeState({ ...base(), purchases: [{ id: 'p1', datetime: 'invalid', items: [{ name: 'Milk', price: '40' }, { name: 'Eggs', price: 30 }] }] }, deps);
  assert.equal(state.purchases[0].datetime, 'invalid');
  assert.equal(state.purchases[0].total, 7000);
  assert.equal(state.invalidDates, 1);
  assert.equal(state.repairs, 2);
});

test('builds catalog IDs once and extends the set as missing purchase lines are linked', () => {
  const source = fs.readFileSync(require.resolve('../local-store.js'), 'utf8');
  assert.match(source, /const catalogIds = new Set\(state\.groceryItems\.map\(item => item\.id\)\)/);
  assert.match(source, /catalogIds\.add\(linked\.lines\[0\]\.itemId\)/);
  assert.doesNotMatch(source, /const catalogIds = \(\) => new Set/);
});

test('converts numeric strings and migrates legacy budgets', () => {
  const state = normalizeState({ ...base(), expenses: [{ id: 'e1', datetime: '2026-12-01', amount: '12.5' }], budget: '500', catBudgets: { Food: '100' } }, deps);
  assert.equal(state.expenses[0].amount, 1250);
  assert.equal(state.monthlyBudgets['2026-12'], 50000);
  assert.equal(state.catBudgetsByMonth['2026-12'].Food, 10000);
});

test('keeps entries with missing dates and rejects unreadable money', () => {
  const state = normalizeState({ ...base(), incomes: [{ id: 'i1', amount: '10' }] }, deps);
  assert.equal(state.incomes.length, 1);
  assert.equal(state.incomes[0].datetime, undefined);
  assert.equal(state.invalidDates, 1);
  assert.throws(() => normalizeState({ ...base(), expenses: [{ id: 'e2', datetime: '2026-12-01', amount: 'bad' }] }, deps), /unreadable amount/);
  assert.throws(() => normalizeState({ ...base(), purchases: [{ id: 'p2', datetime: '2026-12-01', items: [{ name: 'Milk' }] }] }, deps), /unreadable amount/);
});

test('restores a schema 4 backup and does not convert schema 5 twice', () => {
  const old = { ...base(), schemaVersion: 4, purchases: [{ id: 'p1', datetime: '2026-12-01', total: 12.5, items: [{ name: 'Rice', qty: 0.5, unit: 'kg', price: 12.5 }] }], incomes: [{ id: 'i1', datetime: '2026-12-01', amount: 100 }], transfers: [{ id: 't1', datetime: '2026-12-01', amount: 2.25, from: 'Cash', to: 'UPI', direction: 'Sent' }], monthlyBudgets: { '2026-12': 200 } };
  const restored = normalizeState(old, deps);
  assert.equal(restored.purchases[0].total, 1250);
  assert.equal(restored.incomes[0].amount, 10000);
  assert.equal(restored.transfers[0].amount, 225);
  assert.equal(restored.transfers[0].kind, 'person');
  assert.equal(restored.monthlyBudgets['2026-12'], 20000);
  const reloaded = normalizeState(restored, deps);
  assert.equal(reloaded.purchases[0].total, 1250);
  assert.equal(reloaded.transfers[0].amount, 225);
  assert.equal(reloaded.migrated, false);
});

test('rejects totals outside the safe integer range', () => {
  assert.throws(() => normalizeState({ ...base(), schema: 5, expenses: [{ id: 'e1', datetime: '2026-12-01', amount: Number.MAX_SAFE_INTEGER }, { id: 'e2', datetime: '2026-12-01', amount: 1 }] }, deps), /too large/);
});

test('migrates schema 5 accounts once and keeps payment fields', () => {
  const old = { ...base(), schema: 5, purchases: [{ id: 'p1', datetime: '2026-12-01', store: 'Dmart', payMode: 'UPI', total: 2500, items: [{ name: 'Rice', price: 2500 }] }], incomes: [{ id: 'i1', datetime: '2026-12-01', amount: 10000 }], transfers: [{ id: 't1', datetime: '2026-12-01', amount: 1200, kind: 'own', from: 'Account', to: 'Credit Card' }] };
  const migrated = normalizeState(old, deps);
  assert.equal(migrated.schema, 10);
  assert.equal(migrated.incomes[0].accountId, 'account-bank');
  assert.equal(migrated.purchases[0].accountId, 'account-bank');
  assert.equal(migrated.purchases[0].payMode, 'UPI');
  assert.equal(migrated.transfers[0].from, 'Account');
  assert.equal(migrated.transfers[0].toAccountId, 'account-credit');
  const again = normalizeState(migrated, deps);
  assert.equal(again.migrated, false);
  assert.equal(again.accounts.length, migrated.accounts.length);
});

test('schema 6 rejects invalid account definitions but permits broken links for recovery', () => {
  assert.doesNotThrow(() => normalizeState({ ...base(), schema: 6, accounts: [] , incomes: [{ id: 'i1', datetime: '2026-12-01', amount: 100, accountId: 'missing' }] }, deps));
  assert.throws(() => normalizeState({ ...base(), schema: 6, accounts: [{ id: 'bad', name: 'Bank', type: 'bank', openingPaise: 1.5, archived: false }] }, deps), /accounts are invalid/);
});

test('repairs blank grocery line names and links every line during backup load', () => {
  const state = normalizeState({ ...base(), schema: 10,
    accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 0, archived: false }],
    groceryItems: [], purchases: [
      { id: 'blank', datetime: '2026-12-01', accountId: 'bank', total: 100, items: [{ name: '', price: 100, qty: 1, unit: 'kg' }] },
      { id: 'spaces', datetime: '2026-12-02', accountId: 'bank', total: 200, items: [{ name: '   ', price: 200, qty: 1, unit: 'kg' }] },
      { id: 'missing', datetime: '2026-12-03', accountId: 'bank', total: 300, items: [{ price: 300, qty: 1, unit: 'kg' }] }
    ]
  }, deps);
  assert.deepEqual([...state.purchases.map(entry => entry.items[0].name)], ['Unnamed item', 'Unnamed item', 'Unnamed item']);
  assert(state.purchases.every(entry => entry.items[0].itemId === state.groceryItems[0].id));
  assert.equal(state.groceryItems[0].name, 'Unnamed item');
  assert.equal(state.repairs, 3);
});

test('preserves mismatched purchase totals without counting them as repairs', () => {
  const state = normalizeState({ ...base(), schema: 10,
    accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 0, archived: false }],
    groceryItems: [{ id: 'rice', name: 'Rice', baseUnit: 'kg', aliases: [] }],
    purchases: [{ id: 'p1', datetime: '2026-12-01', accountId: 'bank', total: 1800, items: [{ name: 'Rice', itemId: 'rice', price: 1200, qty: 1, unit: 'kg' }] }]
  }, deps);
  assert.equal(state.purchases[0].total, 1800);
  assert.deepEqual([...state.totalMismatches], ['p1']);
  assert.equal(state.repairs, 0);
});

test('marks unknown person transfer directions for review without guessing', () => {
  const state = normalizeState({ ...base(), schema: 10,
    accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 10000, archived: false }],
    groceryItems: [],
    transfers: [{ id: 't1', datetime: '2026-12-01', kind: 'person', direction: 'unclear', amount: 500, accountId: 'bank' }]
  }, deps);
  assert.equal(state.transfers[0].direction, 'unclear');
  assert.equal(state.transfers[0].needsDirectionReview, true);
  assert.equal(state.repairs, 1);
});

test('repairs broken transaction account links to Unspecified payment', () => {
  const state = normalizeState({ ...base(), schema: 10,
    accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 0, archived: false }],
    groceryItems: [],
    purchases: [{ id: 'p-broken', datetime: '2026-12-01', total: 100, accountId: 'missing', items: [] }],
    expenses: [{ id: 'e-broken', datetime: '2026-12-01', amount: 100, accountId: 'missing' }],
    incomes: [{ id: 'i-broken', datetime: '2026-12-01', amount: 100, accountId: 'missing' }],
    transfers: [
      { id: 't-broken', datetime: '2026-12-01', kind: 'person', direction: 'sent', amount: 100, accountId: 'missing' },
      { id: 't-own-broken', datetime: '2026-12-01', kind: 'own', amount: 100, fromAccountId: 'missing', toAccountId: 'also-missing' }
    ]
  }, deps);
  const unspecified = state.accounts.find(account => account.id === 'account-unspecified');
  assert.equal(unspecified.name, 'Unspecified payment');
  assert.equal(state.purchases[0].accountId, unspecified.id);
  assert.equal(state.expenses[0].accountId, unspecified.id);
  assert.equal(state.incomes[0].accountId, unspecified.id);
  assert.equal(state.transfers[0].accountId, unspecified.id);
  assert.equal(state.transfers[1].fromAccountId, unspecified.id);
  assert.equal(state.transfers[1].toAccountId, unspecified.id);
  assert.doesNotThrow(() => context.window.MoneyNestAccounts.accountBalances(state));
  assert.equal(state.repairs, 6);
});

test('repairs broken account links on recurring expense and transfer reminders', () => {
  const state = normalizeState({ ...base(), schema: 10,
    accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 0, archived: false }],
    groceryItems: [],
    reminders: [
      { id: 'r-expense', title: 'Rent', dueDate: '2026-12-31', frequency: 'monthly', anchorDay: 31, kind: 'expense', amountPaise: 10000, accountId: 'missing', category: 'Rent' },
      { id: 'r-transfer', title: 'Move funds', dueDate: '2026-12-31', frequency: 'monthly', anchorDay: 31, kind: 'transfer', amountPaise: 10000, accountId: 'bank', toAccountId: 'missing' }
    ]
  }, deps);
  assert.equal(state.reminders[0].accountId, 'account-unspecified');
  assert.equal(state.reminders[1].toAccountId, 'account-unspecified');
  assert.equal(state.repairs, 2);
});

test('schema 6 backups keep account order, opening balances and links', () => {
  const backup = { ...base(), schemaVersion: 6, accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 12345, archived: false }, { id: 'card', name: 'Card', type: 'credit_card', openingPaise: -2500, archived: true }], incomes: [{ id: 'i1', datetime: '2026-12-01', amount: 2000, accountId: 'bank' }], transfers: [{ id: 't1', datetime: '2026-12-01', amount: 500, kind: 'own', from: 'Account', to: 'Credit Card', fromAccountId: 'bank', toAccountId: 'card' }] };
  const restored = normalizeState(backup, deps);
  assert.equal(restored.accounts[0].openingPaise, 12345);
  assert.equal(restored.accounts[1].archived, true);
  assert.equal(restored.incomes[0].accountId, 'bank');
  assert.equal(restored.transfers[0].toAccountId, 'card');
  assert.equal(restored.schema, 10);
  assert.equal(restored.migrated, true);
  assert.equal(normalizeState(restored, deps).migrated, false);
});

test('schema 6 card merge preserves opening amounts and historical links once', () => {
  const old = { ...base(), schema: 6, accounts: [{ id: 'account-credit', name: 'Credit card', type: 'credit_card', openingPaise: -1000, archived: false }, { id: 'account-rupay', name: 'RuPay credit card', type: 'credit_card', openingPaise: -2500, archived: false }], expenses: [{ id: 'e1', datetime: '2026-12-01', category: 'Home', amount: 250, accountId: 'account-rupay', payMode: 'Rupay Credit Card' }], transfers: [{ id: 't1', datetime: '2026-12-01', amount: 300, kind: 'own', from: 'Credit Card', to: 'Rupay Credit Card', fromAccountId: 'account-credit', toAccountId: 'account-rupay' }] };
  const migrated = normalizeState(old, deps);
  assert.equal(migrated.schema, 10);
  assert.equal(migrated.accounts.length, 1);
  assert.equal(migrated.accounts[0].openingPaise, -3500);
  assert.equal(migrated.expenses[0].accountId, 'account-credit');
  assert.equal(migrated.expenses[0].payMode, 'Credit Card');
  assert.equal(migrated.transfers[0].toAccountId, 'account-credit');
  assert.equal(migrated.transfers[0].to, 'Credit Card');
  const again = normalizeState(migrated, deps);
  assert.equal(again.accounts[0].openingPaise, -3500);
  assert.equal(again.migrated, false);
});

test('schema 7 UPI-type accounts retain balances and links as separate bank accounts', () => {
  const old = { ...base(), schema: 7, accounts: [{ id: 'bank', name: 'Main bank', type: 'bank', openingPaise: 5000, archived: false }, { id: 'upi', name: 'UPI wallet', type: 'upi', openingPaise: 1200, archived: false }], expenses: [{ id: 'e1', datetime: '2026-12-01', category: 'Home', amount: 250, accountId: 'upi', payMode: 'UPI' }] };
  const migrated = normalizeState(old, deps);
  assert.equal(migrated.schema, 10);
  assert.equal(migrated.accounts.length, 2);
  assert.equal(migrated.accounts[1].id, 'upi');
  assert.equal(migrated.accounts[1].type, 'bank');
  assert.equal(migrated.accounts[1].legacyUpiAccount, true);
  assert.equal(migrated.accounts[1].openingPaise, 1200);
  assert.equal(migrated.expenses[0].accountId, 'upi');
  assert.equal(migrated.expenses[0].payMode, 'UPI');
  assert.equal(normalizeState(migrated, deps).migrated, false);
});

test('schema 8 rejects the removed UPI account type', () => {
  assert.throws(() => normalizeState({ ...base(), schema: 8, accounts: [{ id: 'upi', name: 'UPI', type: 'upi', openingPaise: 0, archived: false }] }, deps), /accounts are invalid/);
});

test('schema 9 migrates to recurring-capable schema 10 without changing grocery links', () => {
  const state = normalizeState({
    ...base(), schema: 9,
    accounts: [{ id: 'account-bank', name: 'Bank account', type: 'bank', openingPaise: 0, archived: false }],
    groceryItems: [{ id: 'rice', name: 'Rice', baseUnit: 'kg', aliases: ['Sona Masoori'] }],
    purchases: [{ id: 'p1', datetime: '2026-12-01', store: 'Shop', accountId: 'account-bank', total: 9000, items: [{ id: 'line1', itemId: 'rice', name: 'Rice', qty: 1, unit: 'kg', price: 9000 }] }]
  }, deps);
  assert.equal(state.schema, 10);
  assert.equal(state.groceryItems[0].aliases[0], 'Sona Masoori');
  assert.equal(state.purchases[0].items[0].itemId, 'rice');
  assert.equal(normalizeState(state, deps).migrated, false);
});

test('old plain reminders remain valid and recurring reminders require complete fields', () => {
  const { validReminders } = context.window.MoneyNestLocalStore;
  const plain = { id: 'rem-1', title: 'Rent reminder', dueDate: '2026-12-31', frequency: 'monthly', anchorDay: 31 };
  assert.equal(validReminders([plain]), true);
  assert.equal(validReminders([{ ...plain, amountPaise: 250000 }]), true);
  assert.equal(validReminders([{ ...plain, amountPaise: 0 }]), false);
  assert.equal(validReminders([{ ...plain, frequency: 'half-yearly' }]), true);
  assert.equal(validReminders([{ ...plain, kind: 'expense', amountPaise: 10000, accountId: 'bank', category: 'Rent' }]), true);
  assert.equal(validReminders([{ ...plain, kind: 'expense', amountPaise: 10000, accountId: 'bank' }]), false);
  assert.equal(validReminders([{ ...plain, kind: 'transfer', amountPaise: 10000, accountId: 'bank', toAccountId: 'bank' }]), false);
});

test('schema 10 repairs recurring reminders linked to missing accounts', () => {
  const reminder = { id: 'pay-1', title: 'Rent', dueDate: '2026-12-31', frequency: 'monthly', anchorDay: 31, kind: 'expense', amountPaise: 100000, accountId: 'missing', category: 'Rent' };
  const state = normalizeState({
    ...base(), schema: 10, reminders: [reminder],
    accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 0, archived: false }],
    groceryItems: []
  }, deps);
  assert.equal(state.reminders[0].accountId, 'account-unspecified');
  assert.doesNotThrow(() => context.window.MoneyNestAccounts.accountBalances(state));
});

test('schema 6 restores both legacy UPI and RuPay accounts safely', () => {
  const old = { ...base(), schemaVersion: 6, accounts: [{ id: 'upi', name: 'UPI', type: 'upi', openingPaise: 2000, archived: false }, { id: 'account-rupay', name: 'RuPay credit card', type: 'credit_card', openingPaise: -3000, archived: false }], expenses: [{ id: 'e1', datetime: '2026-12-01', category: 'Home', amount: 100, accountId: 'upi', payMode: 'UPI' }, { id: 'e2', datetime: '2026-12-01', category: 'Home', amount: 200, accountId: 'account-rupay', payMode: 'Rupay Credit Card' }] };
  const migrated = normalizeState(old, deps);
  assert.equal(migrated.accounts.find(account => account.id === 'upi').type, 'bank');
  assert.equal(migrated.accounts.find(account => account.id === 'upi').openingPaise, 2000);
  assert.equal(migrated.accounts.find(account => account.id === 'account-credit').openingPaise, -3000);
  assert.equal(migrated.expenses[0].payMode, 'UPI');
  assert.equal(migrated.expenses[1].accountId, 'account-credit');
});
