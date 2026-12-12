(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MoneyNestReminderUtils = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function nextReminderDate(reminder) {
    const dueDate = String(reminder?.dueDate || '');
    const date = new Date(`${dueDate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dueDate || !['weekly', 'monthly', 'half-yearly', 'yearly'].includes(reminder.frequency) || !Number.isInteger(reminder.anchorDay) || reminder.anchorDay < 1 || reminder.anchorDay > 31) throw new TypeError('Invalid reminder date, frequency or anchor day');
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

  function advanceReminder(reminder, throughDate = new Date()) {
    const today = throughDate instanceof Date
      ? `${throughDate.getFullYear()}-${String(throughDate.getMonth() + 1).padStart(2, '0')}-${String(throughDate.getDate()).padStart(2, '0')}`
      : String(throughDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !Number.isFinite(Date.parse(`${today}T00:00:00Z`))) throw new TypeError('Invalid catch-up date');
    let dueDate = nextReminderDate(reminder);
    while (dueDate <= today) dueDate = nextReminderDate({ ...reminder, dueDate });
    return { ...reminder, dueDate };
  }

  return { nextReminderDate, advanceReminder };
});
