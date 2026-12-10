(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MoneyNestReports = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function netWorthAt(state, endExclusive, accountApi, includeInvalidDates = false) {
    const beforeEnd = records => (records || []).filter(record => {
      const time = Date.parse(record.datetime);
      return Number.isFinite(time) ? time < endExclusive : includeInvalidDates;
    });
    const balances = accountApi.accountBalances({
      accounts: state.accounts,
      purchases: beforeEnd(state.purchases),
      expenses: beforeEnd(state.expenses),
      incomes: beforeEnd(state.incomes),
      transfers: beforeEnd(state.transfers)
    });
    return Object.values(balances).reduce((sum, balance) => sum + balance, 0);
  }

  function categoryChangePercent(current, previous, minimumPrevious = 10000) {
    if (!Number.isFinite(current) || !Number.isFinite(previous) || previous < minimumPrevious || previous <= 0) return null;
    return Math.round((current - previous) / previous * 100);
  }

  return { netWorthAt, categoryChangePercent };
});
