const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
const appState = fs.readFileSync(require.resolve('../app-state.js'), 'utf8');

test('default account labels and IDs are not treated as user data', () => {
  const source = appState.match(/function hasAnyLocalData\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(source);
  const state = {
    accounts: [
      { id: 'account-cash', name: 'Cash', type: 'cash', openingPaise: 0, archived: false },
      { id: 'account-bank', name: 'Account', type: 'bank', openingPaise: 0, archived: false },
      { id: 'account-credit', name: 'Credit Card', type: 'credit_card', openingPaise: 0, archived: false }
    ],
    purchases: [], expenses: [], incomes: [], transfers: [], reminders: [], favorites: [], groceryItems: [],
    monthlyBudgets: {}, catBudgetsByMonth: {}
  };
  const hasData = sandbox => vm.runInNewContext(`${source}\nhasAnyLocalData()`, sandbox);
  assert.equal(hasData(state), false);
  assert.equal(hasData({ ...state, accounts: [...state.accounts, { id: 'custom', name: 'Savings', type: 'bank', openingPaise: 0, archived: false }] }), true);
  assert.equal(hasData({ ...state, accounts: state.accounts.map(account => account.id === 'account-bank' ? { ...account, openingPaise: 1 } : account) }), true);
});

test('safeText renders zero instead of an empty string', () => {
  const declaration = app.match(/const safeText=[^\n]+;/)?.[0];
  assert.ok(declaration);
  assert.equal(vm.runInNewContext(`${declaration}\nsafeText(0)`), '0');
});

test('mismatch warnings persist dismissal for an unchanged set of purchases', () => {
  assert.match(app, /mn_dismissed_total_mismatches/);
  assert.match(app, /localStorage\.getItem\('mn_dismissed_total_mismatches'\)/);
  assert.match(app, /localStorage\.setItem\('mn_dismissed_total_mismatches',totalMismatchNoticeSignature\(\)\)/);
});
