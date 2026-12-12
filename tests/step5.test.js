const test = require('node:test');
const assert = require('node:assert/strict');
const reminders = require('../reminder-utils.js');
const reports = require('../report-utils.js');
const accounts = require('../accounts.js');

test('recurring reminder dates preserve month-end anchors and leap-day anchors', () => {
  assert.equal(reminders.nextReminderDate({ dueDate: '2026-01-31', frequency: 'monthly', anchorDay: 31 }), '2026-02-28');
  assert.equal(reminders.nextReminderDate({ dueDate: '2026-02-28', frequency: 'monthly', anchorDay: 31 }), '2026-03-31');
  assert.equal(reminders.nextReminderDate({ dueDate: '2024-02-29', frequency: 'yearly', anchorDay: 29 }), '2025-02-28');
  assert.equal(reminders.nextReminderDate({ dueDate: '2024-02-29', frequency: 'monthly', anchorDay: 29 }), '2024-03-29');
  assert.equal(reminders.nextReminderDate({ dueDate: '2026-01-31', frequency: 'half-yearly', anchorDay: 31 }), '2026-07-31');
  assert.equal(reminders.nextReminderDate({ dueDate: '2026-08-31', frequency: 'half-yearly', anchorDay: 31 }), '2027-02-28');
});

test('skip advances one occurrence without creating a transaction', () => {
  const oldReminder = { id: 'rent', title: 'Rent', dueDate: '2026-01-31', frequency: 'monthly', anchorDay: 31 };
  const next = reminders.advanceReminder(oldReminder, '2026-01-31');
  assert.equal(next.dueDate, '2026-02-28');
  assert.deepEqual({ ...next, dueDate: oldReminder.dueDate }, oldReminder);
});

test('overdue reminder advancement catches up to the next future occurrence', () => {
  const overdue = { id: 'rent', title: 'Rent', dueDate: '2026-01-31', frequency: 'monthly', anchorDay: 31 };
  assert.equal(reminders.advanceReminder(overdue, '2026-03-15').dueDate, '2026-03-31');
  assert.equal(reminders.advanceReminder({ ...overdue, dueDate: '2024-02-29', frequency: 'yearly', anchorDay: 29 }, '2026-12-12').dueDate, '2027-02-28');
});

test('reminder advancement rejects invalid anchor days', () => {
  const reminder = { dueDate: '2026-01-01', frequency: 'monthly', anchorDay: 1 };
  for (const anchorDay of [0, 32, 1.5, undefined]) assert.throws(() => reminders.nextReminderDate({ ...reminder, anchorDay }), /anchor day/);
});

test('historical net worth uses account balances through the requested month end', () => {
  const state = {
    accounts: [
      { id: 'bank', name: 'Bank', type: 'bank', openingPaise: 100000, archived: false },
      { id: 'card', name: 'Card', type: 'credit_card', openingPaise: 0, archived: false }
    ],
    purchases: [{ id: 'p1', datetime: '2026-01-10T12:00:00', accountId: 'card', total: 3000 }],
    expenses: [{ id: 'e1', datetime: '2026-02-02T12:00:00', accountId: 'bank', amount: 5000 }],
    incomes: [{ id: 'i1', datetime: '2026-02-03T12:00:00', accountId: 'bank', amount: 20000 }],
    transfers: [{ id: 't1', datetime: '2026-02-04T12:00:00', kind: 'own', fromAccountId: 'bank', toAccountId: 'card', amount: 1000 }]
  };
  assert.equal(reports.netWorthAt(state, Date.parse('2026-02-01T00:00:00'), accounts), 97000);
  assert.equal(reports.netWorthAt(state, Date.parse('2026-03-01T00:00:00'), accounts), 112000);
});

test('invalid-date entries affect only the latest point when requested', () => {
  const state = {
    accounts: [{ id: 'bank', name: 'Bank', type: 'bank', openingPaise: 10000, archived: false }],
    purchases: [], expenses: [{ id: 'unknown-date', datetime: 'bad-date', accountId: 'bank', amount: 2500 }],
    incomes: [], transfers: []
  };
  const monthEnd = Date.parse('2026-12-01T00:00:00');
  assert.equal(reports.netWorthAt(state, monthEnd, accounts), 10000);
  assert.equal(reports.netWorthAt(state, Date.parse('2027-01-01T00:00:00'), accounts, true), 7500);
});

test('category changes are new below the prior-amount threshold', () => {
  assert.equal(reports.categoryChangePercent(50000, 9999), null);
  assert.equal(reports.categoryChangePercent(200000, 10000), 1900);
});
