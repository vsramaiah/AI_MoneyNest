(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MoneyNestAccounts = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const templates = {
    cash: { id: 'account-cash', name: 'Cash', type: 'cash' },
    bank: { id: 'account-bank', name: 'Account', type: 'bank' },
    credit: { id: 'account-credit', name: 'Credit Card', type: 'credit_card' },
    unspecified: { id: 'account-unspecified', name: 'Unspecified payment', type: 'bank' }
  };
  const channels = { cash: 'cash', account: 'bank', 'bank account': 'bank', upi: 'bank', 'debit card': 'bank', 'credit card': 'credit', 'rupay credit card': 'credit', 'rupay credit upi': 'credit', 'rupay credit card upi': 'credit' };
  const defaultAccounts = {
    'account-cash': { name: 'Cash', type: 'cash' },
    'account-bank': { name: 'Account', type: 'bank' },
    'account-credit': { name: 'Credit Card', type: 'credit_card' }
  };

  function normalizeDefaultAccounts(accounts) {
    const rank = new Map(Object.keys(defaultAccounts).map((id, index) => [id, index]));
    return (accounts || []).map(account => {
      const canonical = defaultAccounts[account.id];
      return canonical ? { ...account, name: canonical.name, type: canonical.type } : { ...account };
    }).map((account, index) => ({ account, index }))
      .sort((left, right) => (rank.get(left.account.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(right.account.id) ?? Number.MAX_SAFE_INTEGER) || left.index - right.index)
      .map(item => item.account);
  }

  function migrateAccounts(state) {
    const accounts = [];
    const lookup = channel => {
      const text = String(channel || '').trim().toLowerCase();
      const key = Object.prototype.hasOwnProperty.call(channels, text) ? channels[text] : 'unspecified';
      const template = templates[key];
      if (!accounts.some(account => account.id === template.id)) accounts.push({ ...template, openingPaise: 0, archived: false });
      return template.id;
    };
    const result = { ...state };
    result.purchases = state.purchases.map(record => ({ ...record, accountId: lookup(record.payMode) }));
    result.expenses = state.expenses.map(record => ({ ...record, accountId: lookup(record.payMode) }));
    result.incomes = state.incomes.map(record => ({ ...record, accountId: lookup('Account') }));
    result.transfers = state.transfers.map(record => record.kind === 'own'
      ? { ...record, fromAccountId: lookup(record.from), toAccountId: lookup(record.to) }
      : { ...record, accountId: lookup(['receive', 'sent'].includes(String(record.direction || '').trim().toLowerCase()) ? (String(record.direction).trim().toLowerCase() === 'receive' ? record.to : record.from) : 'Unspecified payment') });
    if (!accounts.length) lookup('Account');
    result.accounts = accounts;
    return result;
  }

  function accountBalances(state) {
    const balances = Object.create(null);
    state.accounts.forEach(account => {
      if (!account || typeof account.id !== 'string' || !Number.isSafeInteger(account.openingPaise) || Object.prototype.hasOwnProperty.call(balances, account.id)) throw new Error('Invalid account balance');
      balances[account.id] = account.openingPaise;
    });
    function add(id, amount) {
      if (!Object.prototype.hasOwnProperty.call(balances, id)) throw new Error('Transaction references an unknown account');
      const result = balances[id] + amount;
      if (!Number.isSafeInteger(result)) throw new Error('Account balance exceeds the safe range');
      balances[id] = result;
    }
    state.purchases.forEach(record => add(record.accountId, -record.total));
    state.expenses.forEach(record => add(record.accountId, -record.amount));
    state.incomes.forEach(record => add(record.accountId, record.amount));
    state.transfers.forEach(record => {
      if (record.kind === 'own') { add(record.fromAccountId, -record.amount); add(record.toAccountId, record.amount); }
      else {
        const direction = String(record.direction || '').trim().toLowerCase();
        if (direction === 'receive') add(record.accountId, record.amount);
        else if (direction === 'sent') add(record.accountId, -record.amount);
      }
    });
    return { ...balances };
  }

  function consolidateCreditCards(state) {
    const isRupayName = value => /^rupay(?:\s+credit(?:\s+card)?(?:\s+upi)?)?$/i.test(String(value || '').trim());
    const legacy = state.accounts.filter(account => account.id === 'account-rupay' || (account.id !== 'account-credit' && account.type === 'credit_card' && isRupayName(account.name)));
    if (legacy.some(account => account.type !== 'credit_card')) throw new Error('The RuPay account has an incompatible type.');
    const legacyIds = new Set(legacy.map(account => account.id));
    let target = state.accounts.find(account => account.id === 'account-credit' && !legacyIds.has(account.id));
    if (target && target.type !== 'credit_card') throw new Error('The credit-card account has an incompatible type.');
    if (!target) target = state.accounts.find(account => !legacyIds.has(account.id) && account.type === 'credit_card' && account.name.trim().toLowerCase() === 'credit card');
    let accounts = state.accounts.map(account => account.id === 'account-credit' && account.type === 'credit_card' && isRupayName(account.name) ? { ...account, name: 'Credit Card' } : { ...account });
    if (legacy.length) {
      const openingPaise = legacy.reduce((sum, account) => {
        const total = sum + account.openingPaise;
        if (!Number.isSafeInteger(total)) throw new Error('Combined opening balance is too large.');
        return total;
      }, target?.openingPaise || 0);
      if (target) {
        accounts = accounts.filter(account => !legacyIds.has(account.id)).map(account => account.id === target.id ? { ...account, openingPaise, archived: account.archived && legacy.every(item => item.archived) } : account);
      } else {
        if (accounts.some(account => account.id === 'account-credit')) throw new Error('The credit-card account ID is already in use.');
        target = { ...legacy[0], id: 'account-credit', name: 'Credit Card', openingPaise, archived: legacy.every(item => item.archived) };
        let inserted = false;
        accounts = accounts.flatMap(account => {
          if (!legacyIds.has(account.id)) return [account];
          if (inserted) return [];
          inserted = true;
          return [target];
        });
      }
    }
    const label = value => isRupayName(value) ? 'Credit Card' : value;
    const record = source => {
      const next = { ...source };
      for (const field of ['payMode', 'from', 'to']) if (next[field] !== undefined) next[field] = label(next[field]);
      for (const field of ['accountId', 'fromAccountId', 'toAccountId']) if (legacyIds.has(next[field])) next[field] = target.id;
      return next;
    };
    return { ...state, accounts, purchases: state.purchases.map(record), expenses: state.expenses.map(record), incomes: state.incomes.map(record), transfers: state.transfers.map(record), favorites: (state.favorites || []).map(favorite => ({ ...favorite, record: record(favorite.record) })) };
  }

  function canDeleteAccount(state, id) {
    const account = state.accounts.find(entry => entry.id === id);
    return !!account && !account.archived && !state.purchases.some(record => record.accountId === id)
      && !state.expenses.some(record => record.accountId === id)
      && !state.incomes.some(record => record.accountId === id)
      && !state.transfers.some(record => [record.accountId, record.fromAccountId, record.toAccountId].includes(id))
      && !(state.favorites || []).some(favorite => [favorite.record?.accountId, favorite.record?.fromAccountId, favorite.record?.toAccountId].includes(id));
  }
  return { migrateAccounts, consolidateCreditCards, normalizeDefaultAccounts, accountBalances, canDeleteAccount };
});
