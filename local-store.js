(function () {
  const SNAPSHOT_KEY = "gt_state_v1";
  const SUPPORTED_SCHEMA = 10;
  const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
  const LEGACY_KEYS = ["gt_p", "gt_e", "gt_i", "gt_t", "gt_b", "gt_cb", "gt_bm", "gt_cbm", "gt_del", "gt_cl"];
  const ENTRY_FIELDS = ["purchases", "expenses", "incomes", "transfers"];

  const isMap = value => value !== null && typeof value === "object" && !Array.isArray(value);

  function validAccounts(value, { allowLegacyUpi = false } = {}) {
    if (!Array.isArray(value)) return false;
    const ids = new Set();
    return value.every(account => {
      if (!isMap(account) || typeof account.id !== 'string' || !SAFE_ID.test(account.id) || ids.has(account.id)) return false;
      ids.add(account.id);
      return typeof account.name === 'string' && !!account.name.trim() && account.name.length <= 80 && (['cash', 'bank', 'credit_card'].includes(account.type) || (allowLegacyUpi && account.type === 'upi')) && Number.isSafeInteger(account.openingPaise) && typeof account.archived === 'boolean' && (account.legacyUpiAccount === undefined || typeof account.legacyUpiAccount === 'boolean');
    });
  }

  function validateAccountLinks(state, options = {}) {
    if (!validAccounts(state.accounts, options)) throw new Error('MoneyNest accounts are invalid. Your data was not changed.');
    const ids = new Set(state.accounts.map(account => account.id));
    if (!options.allowBrokenLinks) {
      for (const field of ['purchases', 'expenses', 'incomes']) {
        if (state[field].some(record => !ids.has(record.accountId))) throw new Error('MoneyNest contains a transaction with an invalid account. Your data was not changed.');
      }
      for (const record of state.transfers) {
        if (record.kind === 'own' ? !ids.has(record.fromAccountId) || !ids.has(record.toAccountId) : !ids.has(record.accountId)) throw new Error('MoneyNest contains a transfer with an invalid account. Your data was not changed.');
      }
    }
    for (const reminder of state.reminders || []) {
      if (!options.allowBrokenReminderLinks && reminder.kind && (!ids.has(reminder.accountId) || (reminder.kind === 'transfer' && !ids.has(reminder.toAccountId)))) throw new Error('MoneyNest contains a recurring entry with an invalid account. Your data was not changed.');
    }
  }

  function repairTransactionAccountLinks(state, ctx) {
    const accountIds = new Set(state.accounts.map(account => account.id));
    let unspecified = state.accounts.find(account => account.id === 'account-unspecified');
    const ensureUnspecified = () => {
      if (!unspecified) {
        unspecified = { id: 'account-unspecified', name: 'Unspecified payment', type: 'bank', openingPaise: 0, archived: false };
        state.accounts.push(unspecified);
        accountIds.add(unspecified.id);
      }
      return unspecified.id;
    };
    const repair = (record, field) => {
      if (accountIds.has(record[field])) return;
      record[field] = ensureUnspecified();
      ctx.repairs++;
    };
    for (const field of ['purchases', 'expenses', 'incomes']) state[field].forEach(record => repair(record, 'accountId'));
    state.transfers.forEach(record => {
      if (record.kind === 'own') {
        repair(record, 'fromAccountId');
        repair(record, 'toAccountId');
      } else {
        repair(record, 'accountId');
      }
    });
    state.reminders.forEach(reminder => {
      if (!reminder.kind) return;
      repair(reminder, 'accountId');
      if (reminder.kind === 'transfer') repair(reminder, 'toAccountId');
    });
  }

  function validFavorites(value) {
    if (!Array.isArray(value)) return false;
    const ids = new Set();
    return value.every(favorite => {
      if (!isMap(favorite) || typeof favorite.id !== "string" || !SAFE_ID.test(favorite.id) || ids.has(favorite.id)) return false;
      ids.add(favorite.id);
      if (!["purchase", "expense", "income", "transfer"].includes(favorite.type) || !isMap(favorite.record)) return false;
      const record = favorite.record;
      if (typeof record.id !== "string" || !SAFE_ID.test(record.id) || typeof record.datetime !== "string" || !Number.isFinite(Date.parse(record.datetime))) return false;
      if (favorite.type === "purchase") return typeof record.store === "string" && Array.isArray(record.items) && record.items.every(item => isMap(item) && typeof item.name === "string") && toNumber(record.total) !== null;
      if (toNumber(record.amount) === null) return false;
      if (favorite.type === "transfer") return typeof record.from === "string" && typeof record.to === "string";
      return typeof record.category === "string";
    });
  }

  function validReminders(value) {
    if (!Array.isArray(value)) return false;
    const ids = new Set();
    return value.every(reminder => {
      if (!isMap(reminder) || typeof reminder.id !== "string" || !SAFE_ID.test(reminder.id) || ids.has(reminder.id)) return false;
      ids.add(reminder.id);
      if (typeof reminder.title !== "string" || !reminder.title.trim() || reminder.title.length > 100) return false;
      if (typeof reminder.dueDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(reminder.dueDate)) return false;
      const date = new Date(`${reminder.dueDate}T00:00:00Z`);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== reminder.dueDate) return false;
      if (!["weekly", "monthly", "half-yearly", "yearly"].includes(reminder.frequency) || !Number.isInteger(reminder.anchorDay) || reminder.anchorDay < 1 || reminder.anchorDay > 31) return false;
      if (reminder.amountPaise !== undefined && (!Number.isSafeInteger(reminder.amountPaise) || reminder.amountPaise <= 0)) return false;
      if (reminder.kind === undefined) return !["accountId", "toAccountId", "category", "subcategory", "leaf"].some(key => reminder[key] !== undefined);
      if (!["expense", "income", "transfer"].includes(reminder.kind) || !Number.isSafeInteger(reminder.amountPaise) || reminder.amountPaise <= 0) return false;
      if (typeof reminder.accountId !== "string" || !SAFE_ID.test(reminder.accountId)) return false;
      if (reminder.kind === "transfer") return typeof reminder.toAccountId === "string" && SAFE_ID.test(reminder.toAccountId) && reminder.accountId !== reminder.toAccountId;
      return typeof reminder.category === "string" && !!reminder.category.trim() && reminder.category.length <= 100 && (reminder.subcategory === undefined || (typeof reminder.subcategory === "string" && reminder.subcategory.length <= 100)) && (reminder.leaf === undefined || (typeof reminder.leaf === "string" && reminder.leaf.length <= 100)) && reminder.toAccountId === undefined;
    });
  }

  // Strict number parsing: numbers pass, numeric strings are converted, anything else is rejected.
  function toNumber(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  // Money is never guessed: an unreadable amount stops the load so nothing gets overwritten.
  function readMoney(value, label) {
    const number = toNumber(value);
    if (number === null) {
      throw new Error(`MoneyNest saved data has an unreadable amount (${label}). Your data was not changed. Download the raw data, then restore a backup.`);
    }
    return number;
  }

  function newId(deps) {
    return typeof deps.uid === "function"
      ? deps.uid()
      : Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  // Keeps every well-formed entry, repairs fixable problems and counts everything it touched.
  function sanitizeEntries(list, kind, ctx) {
    if (!Array.isArray(list)) throw new Error(`MoneyNest saved data is invalid (${kind}). Restore a backup.`);
    const out = [];
    for (const raw of list) {
      if (!isMap(raw)) { ctx.repairs++; continue; }
      const entry = { ...raw };
      if (typeof entry.id !== "string" || !SAFE_ID.test(entry.id) || ctx.ids.has(entry.id)) {
        entry.id = newId(ctx.deps);
        ctx.repairs++;
      }
      ctx.ids.add(entry.id);
      if (typeof entry.datetime !== 'string' || !entry.datetime.trim() || !Number.isFinite(Date.parse(entry.datetime))) {
        ctx.repairs++;
        ctx.invalidDates++;
      }
      if (kind === "purchase") {
        if (entry.total !== undefined) entry.total = readMoney(entry.total, `purchase ${entry.id} total`);
        if (entry.items !== undefined) {
          if (!Array.isArray(entry.items)) { entry.items = []; ctx.repairs++; }
          else {
            const items = entry.items.filter(isMap);
            if (items.length !== entry.items.length) ctx.repairs++;
            entry.items = items.map((item, itemIndex) => {
              const originalName = String(item.name ?? '').trim();
              const name = originalName.replace(/\s+/g, ' ') || 'Unnamed item';
              if (!originalName) { ctx.repairs++; ctx.repairedLineKeys.add(`${entry.id}:${itemIndex}`); }
              return { ...item, name };
            });
          }
        }
        if (entry.total === undefined) {
          if (!entry.items?.length || entry.items.some(item => item.price === undefined || item.price === '')) throw new Error(`MoneyNest saved data has an unreadable amount (purchase ${entry.id} total). Your data was not changed.`);
          entry.total = entry.items.reduce((sum, item) => sum + readMoney(item.price, `purchase ${entry.id} item price`), 0);
          ctx.repairs++;
        }
        if (entry.items?.length && entry.items.every(item => item.price !== undefined && item.price !== '')) {
          const lineTotal = entry.items.reduce((sum, item) => sum + readMoney(item.price, `purchase ${entry.id} item price`), 0);
          if (lineTotal !== entry.total) {
            ctx.totalMismatches.push(entry.id);
          }
        }
      } else {
        entry.amount = readMoney(entry.amount, `${kind} ${entry.id}`);
        if (kind === 'transfer' && entry.kind !== 'own' && !['sent', 'receive'].includes(String(entry.direction || '').trim().toLowerCase())) {
          if (!entry.needsDirectionReview) ctx.repairs++;
          entry.needsDirectionReview = true;
        } else if (kind === 'transfer') {
          delete entry.needsDirectionReview;
        }
      }
      out.push(entry);
    }
    return out;
  }

  function sanitizeNumberMap(value, ctx) {
    const out = {};
    if (value === undefined || value === null) return out;
    if (!isMap(value)) { ctx.repairs++; return out; }
    for (const [key, entry] of Object.entries(value)) {
      const number = toNumber(entry);
      if (number === null) ctx.repairs++; else out[key] = number;
    }
    return out;
  }

  function sanitizeNestedNumberMap(value, ctx) {
    const out = {};
    if (value === undefined || value === null) return out;
    if (!isMap(value)) { ctx.repairs++; return out; }
    for (const [key, entry] of Object.entries(value)) out[key] = sanitizeNumberMap(entry, ctx);
    return out;
  }

  function sanitizeStringMap(value, ctx) {
    const out = {};
    if (value === undefined || value === null) return out;
    if (!isMap(value)) { ctx.repairs++; return out; }
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === "string") out[key] = entry; else ctx.repairs++;
    }
    return out;
  }

  function validateMoneyBounds(state) {
    let aggregate = 0;
    function check(value, addToAggregate = true) {
      if (!Number.isSafeInteger(value)) throw new Error('MoneyNest contains an invalid paise amount. Your data was not changed.');
      const absolute = Math.abs(value);
      if (addToAggregate && aggregate > Number.MAX_SAFE_INTEGER - absolute) throw new Error('MoneyNest totals are too large to calculate safely. Your data was not changed.');
      if (addToAggregate) aggregate += absolute;
    }
    function checkRecord(record, kind, addToAggregate = true) {
      const field = kind === 'purchase' ? 'total' : 'amount';
      if (record[field] !== undefined) check(record[field], addToAggregate);
      if (kind === 'purchase') {
        (record.items || []).forEach(item => {
          if (item.price !== undefined && item.price !== '') check(item.price, addToAggregate);
        });
        if (record.entryDetails?.price !== undefined && record.entryDetails.price !== '') check(record.entryDetails.price, false);
      }
    }
    for (const [field, kind] of [['purchases', 'purchase'], ['expenses', 'expense'], ['incomes', 'income'], ['transfers', 'transfer']]) {
      (state[field] || []).forEach(record => checkRecord(record, kind));
    }
    Object.values(state.monthlyBudgets || {}).forEach(value => check(value));
    Object.values(state.catBudgetsByMonth || {}).forEach(map => Object.values(map).forEach(value => check(value)));
    (state.accounts || []).forEach(account => check(account.openingPaise));
    (state.reminders || []).forEach(reminder => { if (reminder.amount !== undefined) check(reminder.amount, false); });
    (state.favorites || []).forEach(favorite => checkRecord(favorite.record, favorite.type, false));
  }

  // Single entry point for restore and load: returns a clean state plus a repairs count.
  function normalizeState(data, deps) {
    if (!isMap(data)) throw new Error("MoneyNest saved data is invalid. Restore a backup.");
    const version = data.schemaVersion ?? data.schema ?? 4;
    if (!Number.isInteger(version) || version < 1 || version > SUPPORTED_SCHEMA) throw new Error(`MoneyNest saved data uses a newer format (${version}). Update the app instead of repairing it.`);
    let incoming;
    try { incoming = window.MoneyNestMoney.migrateMoneyState(data, SUPPORTED_SCHEMA); }
    catch (error) { throw new Error(`MoneyNest saved data has an unreadable amount. Your data was not changed. ${error.message}`); }
    const ctx = { repairs: 0, invalidDates: 0, totalMismatches: [], repairedLineKeys: new Set(), ids: new Set(), deps };
    const curMonthKey = deps.curM();
    const monthlyBudgets = sanitizeNumberMap(incoming.monthlyBudgets, ctx);
    const catBudgetsByMonth = sanitizeNestedNumberMap(incoming.catBudgetsByMonth, ctx);

    // Older exports stored a single budget / category budget map.
    if (incoming.budget !== undefined) {
      const legacyBudget = toNumber(incoming.budget);
      if (legacyBudget === null) ctx.repairs++;
      else if (legacyBudget > 0 && !Object.keys(monthlyBudgets).length) monthlyBudgets[curMonthKey] = legacyBudget;
    }
    if (incoming.catBudgets !== undefined && !Object.keys(catBudgetsByMonth).length) {
      catBudgetsByMonth[curMonthKey] = sanitizeNumberMap(incoming.catBudgets, ctx);
    }

    if (incoming.reminders !== undefined && !validReminders(incoming.reminders)) throw new Error("MoneyNest reminders are invalid. Restore a backup.");
    if (incoming.favorites !== undefined && !validFavorites(incoming.favorites)) throw new Error("MoneyNest favourites are invalid. Restore a backup.");
    let state = {
      purchases: sanitizeEntries(incoming.purchases, "purchase", ctx),
      expenses: sanitizeEntries(incoming.expenses, "expense", ctx),
      incomes: sanitizeEntries(incoming.incomes, "income", ctx),
      transfers: sanitizeEntries(incoming.transfers, "transfer", ctx),
      monthlyBudgets,
      catBudgetsByMonth,
      categoryLabels: sanitizeStringMap(incoming.categoryLabels, ctx),
      reminders: (incoming.reminders || []).map(reminder => ({ ...reminder })),
      favorites: (incoming.favorites || []).map(favorite => ({ ...favorite, record: { ...favorite.record } })),
      accounts: incoming.accounts,
      groceryItems: incoming.groceryItems || []
    };
    if (version < 6) state = window.MoneyNestAccounts.migrateAccounts(state);
    validateAccountLinks(state, { allowLegacyUpi: version < 8, allowBrokenLinks: true, allowBrokenReminderLinks: true });
    if (version < 7) state = window.MoneyNestAccounts.consolidateCreditCards(state);
    if (version < 8) state.accounts = state.accounts.map(account => account.type === 'upi' ? { ...account, type: 'bank', legacyUpiAccount: true } : account);
    state.accounts = window.MoneyNestAccounts.normalizeDefaultAccounts(state.accounts);
    repairTransactionAccountLinks(state, ctx);
    validateAccountLinks(state, { allowBrokenLinks: true });
    if (version < 9) state = window.MoneyNestGrocery.migrateCatalog(state, () => newId(deps));
    else {
      if (!Array.isArray(state.groceryItems)) throw new Error('MoneyNest grocery catalog is invalid. Your data was not changed.');
      const catalogIds = new Set(state.groceryItems.map(item => item.id));
      state.purchases = state.purchases.map(purchase => ({ ...purchase, items: (purchase.items || []).map((line, index) => {
        if (catalogIds.has(line.itemId)) return line;
        const linked = window.MoneyNestGrocery.linkItems(state.groceryItems, [line], () => newId(deps));
        state.groceryItems = linked.catalog;
        catalogIds.add(linked.lines[0].itemId);
        if (!ctx.repairedLineKeys.has(`${purchase.id}:${index}`)) ctx.repairs++;
        return linked.lines[0];
      }) }));
    }
    if (!window.MoneyNestGrocery.validGroceryItems(state.groceryItems) || !window.MoneyNestGrocery.validatePurchaseLinks(state.purchases, state.groceryItems)) throw new Error('MoneyNest grocery catalog is invalid. Your data was not changed.');
    state.repairs = ctx.repairs;
    state.invalidDates = ctx.invalidDates;
    state.totalMismatches = ctx.totalMismatches;
    state.schema = SUPPORTED_SCHEMA;
    state.migrated = version < SUPPORTED_SCHEMA;
    state.accountsMigrated = version < 6;
    validateMoneyBounds(state);
    return state;
  }

  function loadLocalState(deps) {
    const snapshot = localStorage.getItem(SNAPSHOT_KEY);
    if (snapshot !== null) {
      let parsed;
      try { parsed = JSON.parse(snapshot); } catch { throw new Error("MoneyNest saved data could not be read. Restore a backup."); }
      if (!isMap(parsed)) throw new Error("MoneyNest saved data is invalid. Restore a backup.");
      const version = parsed.schemaVersion ?? parsed.schema ?? 4;
      if (!Number.isInteger(version) || version < 1 || version > SUPPORTED_SCHEMA) {
        throw new Error(`MoneyNest saved data uses a newer format (${version}). Update the app instead of repairing it.`);
      }
      // A missing or wrong collection means structural damage; never treat it as "no transactions".
      for (const field of ENTRY_FIELDS) {
        if (!Array.isArray(parsed[field])) throw new Error(`MoneyNest saved data is missing or has damaged ${field}. Restore a backup.`);
      }
      return normalizeState(parsed, deps);
    }

    const read = (key, fallback) => {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      try { return JSON.parse(raw); } catch { throw new Error(`MoneyNest saved data is invalid (${key}). Restore a backup.`); }
    };
    const legacy = {
      purchases: read("gt_p", []),
      expenses: read("gt_e", []),
      incomes: read("gt_i", []),
      transfers: read("gt_t", []),
      monthlyBudgets: read("gt_bm", undefined),
      catBudgetsByMonth: read("gt_cbm", undefined),
      categoryLabels: read("gt_cl", undefined)
    };
    for (const field of ENTRY_FIELDS) {
      if (!Array.isArray(legacy[field])) throw new Error(`MoneyNest saved data is invalid (${field}). Restore a backup.`);
    }
    const rawBudget = localStorage.getItem("gt_b");
    const legacyBudget = rawBudget === null ? 0 : readMoney(rawBudget, "legacy budget");
    if (legacyBudget > 0) legacy.budget = legacyBudget;
    const legacyCatBudgets = read("gt_cb", undefined);
    if (legacyCatBudgets !== undefined) legacy.catBudgets = legacyCatBudgets;
    return normalizeState(legacy, deps);
  }

  function saveLocalState(state) {
    if (!validReminders(state.reminders || [])) throw new Error("MoneyNest reminders are invalid; nothing was saved.");
    if (!validFavorites(state.favorites || [])) throw new Error("MoneyNest favourites are invalid; nothing was saved.");
    validateAccountLinks(state, { allowBrokenLinks: true });
    validateMoneyBounds(state);
    const payload = {
      schema: SUPPORTED_SCHEMA,
      purchases: state.purchases,
      expenses: state.expenses,
      incomes: state.incomes,
      transfers: state.transfers,
      monthlyBudgets: state.monthlyBudgets,
      catBudgetsByMonth: state.catBudgetsByMonth,
      categoryLabels: state.categoryLabels,
      reminders: state.reminders || [],
      favorites: state.favorites || [],
      accounts: state.accounts,
      groceryItems: state.groceryItems
    };
    try {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(payload));
    } catch (error) {
      console.warn("MoneyNest local save failed", error);
      throw new Error("MoneyNest local save failed. Export a backup and free browser storage.");
    }
    for (const key of LEGACY_KEYS) {
      try { localStorage.removeItem(key); } catch (error) { console.warn("MoneyNest legacy storage cleanup failed", error); }
    }
  }

  window.MoneyNestLocalStore = {
    loadLocalState,
    normalizeState,
    saveLocalState,
    validReminders,
    validFavorites,
    validAccounts,
    validateAccountLinks,
    SUPPORTED_SCHEMA
  };
})();
