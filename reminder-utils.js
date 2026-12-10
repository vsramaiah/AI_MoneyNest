(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MoneyNestReminderUtils = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function nextReminderDate(reminder) {
    const date = new Date(`${reminder.dueDate}T00:00:00Z`);
    if (!Number.isFinite(date.getTime()) || !['weekly', 'monthly', 'half-yearly', 'yearly'].includes(reminder.frequency)) throw new TypeError('Invalid reminder date or frequency');
    if (reminder.frequency === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
    else {
      const month = date.getUTCMonth() + (reminder.frequency === 'yearly' ? 12 : reminder.frequency === 'half-yearly' ? 6 : 1);
      date.setUTCDate(1);
      date.setUTCMonth(month);
      const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      date.setUTCDate(Math.min(reminder.anchorDay, lastDay));
    }
    return date.toISOString().slice(0, 10);
  }

  function advanceReminder(reminder) {
    return { ...reminder, dueDate: nextReminderDate(reminder) };
  }

  return { nextReminderDate, advanceReminder };
});
