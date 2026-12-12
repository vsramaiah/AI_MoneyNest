const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
global.window = { MoneyNestLocalStore: { SUPPORTED_SCHEMA: 10 } };
const { toPaise, fromPaise, decimalPaise, formatMoney, formatMoneyCompact, formatCompactAmount, formatCalendarAmount, formatMoneyInput, parseMoneyInput, migrateMoneyState, transferEffect } = require('../money.js');

test('converts rupees to paise and back', () => {
  for (const [rupees, paise] of [[0, 0], [12.5, 1250], [0.1 + 0.2, 30], [250000, 25000000]]) {
    assert.equal(toPaise(rupees), paise);
    assert.equal(toPaise(fromPaise(paise)), paise);
  }
});

test('formats Indian-grouped money inputs and parses them without changing value', () => {
  for (const [value, formatted, paise] of [
    ['1234', '1,234', 123400],
    ['123456', '1,23,456', 12345600],
    ['1234567.89', '12,34,567.89', 123456789],
    ['-123456.5', '-1,23,456.5', -12345650]
  ]) {
    assert.equal(formatMoneyInput(value), formatted);
    assert.equal(toPaise(formatted), paise);
  }
  assert.equal(formatMoneyInput('123456.'), '1,23,456.');
  assert.equal(parseMoneyInput('12,34,567.89'), 1234567.89);
  assert.equal(toPaise('0.1'), 10);
  assert.equal(toPaise('12,34,567.89'), 123456789);
  assert.throws(() => toPaise('12.345'), /two decimal places/);
  assert.throws(() => toPaise('1,2,345'));
});

test('migrates old money once including budgets and favourites', () => {
  const old = { schema: 4, purchases: [{ total: 12.5, items: [{ price: '12.50', qty: 2 }], entryDetails: { price: '12.50' } }], expenses: [{ amount: 0.1 + 0.2 }], incomes: [{ amount: 20 }], transfers: [{ amount: 10, direction: 'Sent' }], monthlyBudgets: { '2026-12': 100 }, catBudgetsByMonth: { '2026-12': { Food: 12.5 } }, favorites: [{ type: 'expense', record: { amount: 2.5 } }] };
  const migrated = migrateMoneyState(old);
  assert.equal(migrated.purchases[0].total, 1250);
  assert.equal(migrated.purchases[0].items[0].price, 1250);
  assert.equal(migrated.purchases[0].items[0].qty, 2);
  assert.equal(migrated.expenses[0].amount, 30);
  assert.equal(migrated.favorites[0].record.amount, 250);
  assert.equal(migrated.catBudgetsByMonth['2026-12'].Food, 1250);
  assert.equal(migrated.transfers[0].kind, 'person');
  assert.deepEqual(migrateMoneyState(migrated), migrated);
  assert.equal(old.purchases[0].total, 12.5);
});

test('classifies own and person transfers', () => {
  assert.equal(transferEffect({ kind: 'own', direction: 'Receive' }), 0);
  assert.equal(transferEffect({ kind: 'person', direction: 'Receive' }), 1);
  assert.equal(transferEffect({ direction: 'Sent' }), -1);
  assert.equal(transferEffect({ direction: '' }), 0);
  assert.equal(transferEffect({ direction: 'unknown' }), 0);
  assert.equal(migrateMoneyState({ schema: 4, transfers: [{ amount: 1, kind: 'own' }] }).transfers[0].kind, 'person');
});

test('transfer selection updates state, accessibility and visible fields', () => {
  const html = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
  const start = html.indexOf('function setTransferKind(');
  const end = html.indexOf('function showExpForm(', start);
  assert(start >= 0 && end > start);
  assert.match(html.slice(end), /class="chip md\$\{transferKind==='person'/);
  const field = { value: 'person' };
  const buttons = ['person', 'own'].map(kind => ({
    dataset: { transferKind: kind },
    classList: { toggle(name, selected) { this.selected = selected; } },
    setAttribute(name, value) { this[name] = value; }
  }));
  const fields = [{ hidden: false }, { hidden: false }];
  const ownFields = [{ hidden: true }];
  const document = {
    getElementById: () => field,
    querySelectorAll: selector => selector === '[data-transfer-kind]' ? buttons : selector === '[data-person-transfer-field]' ? fields : ownFields
  };
  const context = { document };
  vm.runInNewContext(html.slice(start, end), context);
  context.setTransferKind('own');
  assert.equal(field.value, 'own');
  assert.equal(buttons[1]['aria-pressed'], 'true');
  assert.equal(buttons[0]['aria-pressed'], 'false');
  assert(fields.every(item => item.hidden));
  assert(ownFields.every(item => !item.hidden));
  context.setTransferKind('person');
  assert.equal(buttons[0]['aria-pressed'], 'true');
  assert(fields.every(item => !item.hidden));
  assert(ownFields.every(item => item.hidden));
});

test('cashflow includes person transfers and excludes own transfers', () => {
  const html = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
  const start = html.indexOf('function isTransferReceive(');
  const end = html.indexOf('function getCombinedEntriesForMonth(', start);
  assert(start >= 0 && end > start);
  const context = { transferEffect };
  vm.runInNewContext(html.slice(start, end), context);
  const records = [
    { kind: 'person', direction: 'Sent', amount: 1025 },
    { kind: 'person', direction: 'Receive', amount: 2300 },
    { kind: 'own', direction: 'Sent', amount: 50000 },
    { kind: 'own', direction: 'Receive', amount: 90000 }
  ];
  assert.equal(context.sumTransferExpense(records), 1025);
  assert.equal(context.sumTransferIncome(records), 2300);
  for (const record of records.slice(2)) {
    assert.equal(context.entryExpenseAmount({ type: 'transfer', record }), 0);
    assert.equal(context.entryIncomeAmount({ type: 'transfer', record }), 0);
  }
});

test('formats safe large paise without dropping the smallest unit', () => {
  assert.equal(formatMoney(9007199254740991), '₹9,00,71,99,25,47,409.91');
  assert.equal(decimalPaise(1250), '12.50');
  assert.equal(decimalPaise(9007199254740991), '90071992547409.91');
  assert.equal(formatMoney(-123456), '−₹1,234.56');
  assert.equal(formatMoneyCompact(-12000000), '−₹1.2L');
});

test('formats calendar amounts with compact K and M units', () => {
  assert.equal(formatCompactAmount(328), '328');
  assert.equal(formatCompactAmount(1000), '1K');
  assert.equal(formatCompactAmount(1200), '1.2K');
  assert.equal(formatCompactAmount(1230), '1.2K');
  assert.equal(formatCompactAmount(1249), '1.2K');
  assert.equal(formatCompactAmount(1250), '1.3K');
  assert.equal(formatCompactAmount(1251), '1.3K');
  assert.equal(formatCompactAmount(-1250), '-1.3K');
  assert.equal(formatCompactAmount(10000), '10K');
  assert.equal(formatCompactAmount(100000), '100K');
  assert.equal(formatCompactAmount(1000000), '1M');
  assert.equal(formatCompactAmount(10000000), '10M');
  assert.equal(formatCompactAmount(999949), '999.9K');
  assert.equal(formatCompactAmount(999950), '1M');
  assert.equal(formatCompactAmount(999950000), '1B');
});

test('formats signed calendar amounts with rupee symbols', () => {
  assert.equal(formatCalendarAmount(toPaise(1200), 'expense'), '−₹1.2K');
  assert.equal(formatCalendarAmount(toPaise(18000), 'income'), '+₹18K');
  assert.equal(formatCalendarAmount(toPaise(8200)), '₹8.2K');
});

test('rejects unreadable and unsafe amounts', () => {
  for (const value of ['', 'bad', null, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => toPaise(value));
  }
  assert.throws(() => fromPaise(12.5));
  assert.throws(() => fromPaise(Number.MAX_SAFE_INTEGER + 1));
});
