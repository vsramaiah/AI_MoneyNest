const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { migrateAccounts, consolidateCreditCards, normalizeDefaultAccounts, accountBalances, canDeleteAccount } = require('../accounts.js');

test('keeps default accounts named and ordered before custom accounts', () => {
  const input = [
    { id: 'custom-bank', name: 'Travel card', type: 'bank', openingPaise: 0, archived: false },
    { id: 'account-credit', name: 'My credit', type: 'credit_card', openingPaise: 0, archived: false },
    { id: 'account-cash', name: 'Wallet', type: 'cash', openingPaise: 0, archived: false },
    { id: 'account-bank', name: 'Main bank', type: 'bank', openingPaise: 0, archived: false }
  ];
  const normalized = normalizeDefaultAccounts(input);
  assert.deepEqual(normalized.map(account => account.name), ['Cash', 'Account', 'Credit Card', 'Travel card']);
  assert.deepEqual(normalized.map(account => account.id), ['account-cash', 'account-bank', 'account-credit', 'custom-bank']);
  assert.equal(input[1].name, 'My credit');
});

test('maps historical modes and assigns income to bank', () => {
  const state = migrateAccounts({ purchases: [{ total: 100, payMode: 'UPI' }], expenses: [{ amount: 200, payMode: 'Credit Card' }, { amount: 30, payMode: 'Cash' }, { amount: 50, payMode: 'Rupay Credit Card' }], incomes: [{ amount: 1000 }], transfers: [{ kind: 'person', direction: 'Sent', from: 'Cash', to: 'UPI', amount: 10 }, { kind: 'own', from: 'Account', to: 'Credit Card', amount: 50 }] });
  assert.equal(state.purchases[0].accountId, 'account-bank');
  assert.equal(state.incomes[0].accountId, 'account-bank');
  assert.equal(state.expenses[0].accountId, 'account-credit');
  assert.equal(state.expenses[2].accountId, 'account-credit');
  assert.equal(state.transfers[0].accountId, 'account-cash');
  assert.equal(state.transfers[1].fromAccountId, 'account-bank');
  assert.equal(state.transfers[1].toAccountId, 'account-credit');
  assert.deepEqual(accountBalances(state), { 'account-bank': 850, 'account-credit': -200, 'account-cash': -40 });
});

test('received transfers count as income and account deletion is guarded', () => {
  const state = migrateAccounts({ purchases: [], expenses: [], incomes: [], transfers: [{ kind: 'person', direction: 'Receive', from: 'Cash', to: 'UPI', amount: 700 }] });
  assert.equal(accountBalances(state)['account-bank'], 700);
  assert.equal(canDeleteAccount(state, 'account-bank'), false);
  state.accounts.push({ id: 'empty', name: 'Empty', type: 'cash', openingPaise: 0, archived: false });
  assert.equal(canDeleteAccount(state, 'empty'), true);
  state.accounts[1].archived = true;
  assert.equal(canDeleteAccount(state, 'empty'), false);
});

test('opening balances, person transfers, purchases and card payments use paise', () => {
  const state = { accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 100000, archived: false }, { id: 'card', name: 'Card', type: 'credit_card', openingPaise: -20000, archived: false }], purchases: [{ accountId: 'card', total: 1250 }], expenses: [{ accountId: 'bank', amount: 500 }], incomes: [{ accountId: 'bank', amount: 1000 }], transfers: [{ kind: 'person', direction: 'Receive', accountId: 'bank', amount: 300 }, { kind: 'person', direction: 'Sent', accountId: 'bank', amount: 200 }, { kind: 'own', fromAccountId: 'bank', toAccountId: 'card', amount: 5000 }] };
  assert.deepEqual(accountBalances(state), { bank: 95600, card: -16250 });
});

test('keeps unknown payment methods in an unspecified account', () => {
  const state = migrateAccounts({ purchases: [], expenses: [{ amount: 10, payMode: 'Unknown' }], incomes: [], transfers: [] });
  assert.equal(state.expenses[0].accountId, 'account-unspecified');
  assert.equal(state.expenses[0].payMode, 'Unknown');
  assert.equal(state.accounts[0].name, 'Unspecified payment');
});

test('prototype property names fall back to the unspecified account', () => {
  const state = migrateAccounts({ purchases: [], expenses: [{ amount: 10, payMode: 'constructor' }, { amount: 20, payMode: '__proto__' }, { amount: 30, payMode: 'toString' }], incomes: [], transfers: [] });
  assert.deepEqual(state.expenses.map(record => record.accountId), ['account-unspecified', 'account-unspecified', 'account-unspecified']);
});

test('maps debit cards and RuPay UPI using their legacy channels', () => {
  const state = migrateAccounts({ purchases: [], expenses: [{ amount: 10, payMode: 'Debit Card' }, { amount: 20, payMode: 'Rupay Credit UPI' }], incomes: [], transfers: [] });
  assert.equal(state.expenses[0].accountId, 'account-bank');
  assert.equal(state.expenses[1].accountId, 'account-credit');
});

test('consolidates balances, links, channels and favourite templates', () => {
  const state = { accounts: [{ id: 'account-credit', name: 'Credit card', type: 'credit_card', openingPaise: -10000, archived: false }, { id: 'account-rupay', name: 'RuPay credit card', type: 'credit_card', openingPaise: -5000, archived: false }], purchases: [{ accountId: 'account-rupay', payMode: 'Rupay Credit Card', total: 200 }], expenses: [{ accountId: 'account-credit', payMode: 'Credit Card', amount: 300 }], incomes: [], transfers: [{ kind: 'own', fromAccountId: 'account-credit', toAccountId: 'account-rupay', from: 'Credit Card', to: 'Rupay Credit Card', amount: 1000 }], favorites: [{ type: 'expense', record: { accountId: 'account-rupay', payMode: 'Rupay Credit Card' } }] };
  const before = accountBalances(state);
  const merged = consolidateCreditCards(state);
  assert.equal(merged.accounts.length, 1);
  assert.equal(merged.accounts[0].openingPaise, -15000);
  assert.equal(merged.purchases[0].payMode, 'Credit Card');
  assert.equal(merged.purchases[0].accountId, 'account-credit');
  assert.equal(merged.transfers[0].toAccountId, 'account-credit');
  assert.equal(merged.transfers[0].to, 'Credit Card');
  assert.equal(merged.favorites[0].record.accountId, 'account-credit');
  assert.equal(accountBalances(merged)['account-credit'], before['account-credit'] + before['account-rupay']);
  assert.equal(state.accounts.length, 2);
});

test('converts a single legacy card and handles renamed canonical cards', () => {
  const base = { purchases: [], expenses: [], incomes: [], transfers: [], favorites: [] };
  const single = consolidateCreditCards({ ...base, accounts: [{ id: 'account-rupay', name: 'My card', type: 'credit_card', openingPaise: -123, archived: true }] });
  assert.equal(single.accounts[0].id, 'account-credit');
  assert.equal(single.accounts[0].name, 'Credit Card');
  assert.equal(single.accounts[0].openingPaise, -123);
  assert.equal(single.accounts[0].archived, true);
  const renamed = consolidateCreditCards({ ...base, accounts: [{ id: 'account-credit', name: 'RuPay Credit Card', type: 'credit_card', openingPaise: 0, archived: false }] });
  assert.equal(renamed.accounts[0].name, 'Credit Card');
});

test('merges custom-named legacy card IDs and preserves an active account', () => {
  const base = { purchases: [], expenses: [], incomes: [], transfers: [], favorites: [] };
  const merged = consolidateCreditCards({ ...base, accounts: [{ id: 'custom-credit', name: 'Credit card', type: 'credit_card', openingPaise: -600, archived: true }, { id: 'custom-rupay', name: 'Rupay Credit UPI', type: 'credit_card', openingPaise: -400, archived: false }] });
  assert.equal(merged.accounts.length, 1);
  assert.equal(merged.accounts[0].id, 'custom-credit');
  assert.equal(merged.accounts[0].openingPaise, -1000);
  assert.equal(merged.accounts[0].archived, false);
});

test('normalizes old payment labels even when no separate card account exists', () => {
  const migrated = migrateAccounts({ purchases: [], expenses: [{ amount: 50, payMode: 'Rupay Credit Card' }], incomes: [], transfers: [], favorites: [] });
  const merged = consolidateCreditCards(migrated);
  assert.equal(merged.expenses[0].payMode, 'Credit Card');
  assert.equal(merged.expenses[0].accountId, 'account-credit');
});

test('keeps accounts referenced by favourites', () => {
  const state = { accounts: [{ id: 'account-cash', name: 'Cash', type: 'cash', openingPaise: 0, archived: false }], purchases: [], expenses: [], incomes: [], transfers: [], favorites: [{ record: { accountId: 'account-cash' } }] };
  assert.equal(canDeleteAccount(state, 'account-cash'), false);
});

test('rejects invalid or duplicate account opening balances', () => {
  const state = { accounts: [{ id: 'a', openingPaise: 0.5 }], purchases: [], expenses: [], incomes: [], transfers: [] };
  assert.throws(() => accountBalances(state), /Invalid account balance/);
  state.accounts = [{ id: 'a', openingPaise: 0 }, { id: 'a', openingPaise: 0 }];
  assert.throws(() => accountBalances(state), /Invalid account balance/);
});

test('bank payment choices appear only for bank accounts and reset when needed', () => {
  const html = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
  const start = html.indexOf('function syncBankPaymentOptions(');
  const end = html.indexOf('function setTransferKind(', start);
  assert(start >= 0 && end > start);
  const accountOptions = html.match(/<select id="accountType"[\s\S]*?<\/select>/)?.[0] || '';
  assert(!accountOptions.includes('value="upi"'));
  let accountId='old-bank', payment='Other';
  const legacy={hidden:false};
  const section={hidden:true,querySelector:()=>legacy};
  const context={document:{getElementById:()=>section},accountById:id=>({type:id==='cash'?'cash':'bank'}),getFormValue:field=>field==='accountId'?accountId:payment,getEditingRecord:()=>({accountId:'old-bank'}),setEntryChip:(field,value)=>{payment=value;}};
  vm.runInNewContext(html.slice(start,end),context);
  context.syncBankPaymentOptions();
  assert.equal(section.hidden,false); assert.equal(legacy.hidden,false); assert.equal(payment,'Other');
  accountId='new-bank'; context.syncBankPaymentOptions(true);
  assert.equal(legacy.hidden,true); assert.equal(payment,'UPI');
  accountId='cash'; context.syncBankPaymentOptions(true);
  assert.equal(section.hidden,true);
});
