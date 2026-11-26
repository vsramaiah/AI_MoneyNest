(function () {
  function defaultCloudState() {
    return {
      purchases: [],
      expenses: [],
      incomes: [],
      transfers: [],
      monthlyBudgets: {},
      catBudgetsByMonth: {},
      deletedIds: [],
      categoryLabels: {},
      version: 0
    };
  }

  function loadLocalState(deps) {
    const state = defaultCloudState();
    const curMonthKey = deps.curM();
    const uniq = deps.uniq;
    const readStored = (key, fallback, validate) => {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      let value;
      try { value = JSON.parse(raw); } catch { throw new Error(`MoneyNest saved data is invalid (${key}). Restore a backup.`); }
      if (!validate(value)) throw new Error(`MoneyNest saved data is invalid (${key}). Restore a backup.`);
      return value;
    };
    const isMap = value => value !== null && typeof value === "object" && !Array.isArray(value);
    const isEntryList = value => Array.isArray(value) && value.every(entry => isMap(entry));
    const isPurchaseList = value => isEntryList(value) && value.every(entry => entry.items === undefined || (Array.isArray(entry.items) && entry.items.every(item => isMap(item) && typeof item.name === "string")));

    const snapshot = localStorage.getItem("gt_state_v1");
    if (snapshot !== null) {
      const parsed = JSON.parse(snapshot);
      if (!isMap(parsed) || !isPurchaseList(parsed.purchases) || !isEntryList(parsed.expenses) || !isEntryList(parsed.incomes) || !isEntryList(parsed.transfers) || (parsed.monthlyBudgets !== undefined && !isMap(parsed.monthlyBudgets)) || (parsed.catBudgetsByMonth !== undefined && !isMap(parsed.catBudgetsByMonth)) || (parsed.categoryLabels !== undefined && !isMap(parsed.categoryLabels)) || (parsed.deletedIds !== undefined && !Array.isArray(parsed.deletedIds))) throw new Error("MoneyNest saved data is invalid. Restore a backup.");
      return normalizeCloudState(parsed, deps);
    }

    state.purchases = readStored("gt_p", [], isPurchaseList);
    state.expenses = readStored("gt_e", [], isEntryList);
    state.incomes = readStored("gt_i", [], isEntryList);
    state.transfers = readStored("gt_t", [], isEntryList);
    state.monthlyBudgets = readStored("gt_bm", {}, isMap);
    state.catBudgetsByMonth = readStored("gt_cbm", {}, isMap);

    const legacyBudget = parseFloat(localStorage.getItem("gt_b") || "0");
    if (legacyBudget > 0 && !Object.keys(state.monthlyBudgets).length) {
      state.monthlyBudgets[curMonthKey] = legacyBudget;
    }

    {
      const legacyCatBudgets = readStored("gt_cb", {}, isMap);
      if (legacyCatBudgets && typeof legacyCatBudgets === "object" && !Array.isArray(legacyCatBudgets) && !Object.keys(state.catBudgetsByMonth).length) {
        state.catBudgetsByMonth[curMonthKey] = legacyCatBudgets;
      }
    }

    state.deletedIds = uniq(readStored("gt_del", [], Array.isArray));
    state.categoryLabels = readStored("gt_cl", {}, isMap);

    return state;
  }

  function normalizeCloudState(data, deps) {
    const base = defaultCloudState();
    const incoming = data && typeof data === "object" ? data : {};
    const monthly = incoming.monthlyBudgets && typeof incoming.monthlyBudgets === "object" ? incoming.monthlyBudgets : {};
    const catMonthly = incoming.catBudgetsByMonth && typeof incoming.catBudgetsByMonth === "object" ? incoming.catBudgetsByMonth : {};
    const curMonthKey = deps.curM();
    const uniq = deps.uniq;

    if ((parseFloat(incoming.budget) || 0) > 0 && !Object.keys(monthly).length) {
      monthly[curMonthKey] = parseFloat(incoming.budget) || 0;
    }

    if (incoming.catBudgets && typeof incoming.catBudgets === "object" && !Array.isArray(incoming.catBudgets) && !Object.keys(catMonthly).length) {
      catMonthly[curMonthKey] = incoming.catBudgets;
    }

    return {
      purchases: Array.isArray(incoming.purchases) ? incoming.purchases : base.purchases,
      expenses: Array.isArray(incoming.expenses) ? incoming.expenses : base.expenses,
      incomes: Array.isArray(incoming.incomes) ? incoming.incomes : base.incomes,
      transfers: Array.isArray(incoming.transfers) ? incoming.transfers : base.transfers,
      monthlyBudgets: monthly,
      catBudgetsByMonth: catMonthly,
      deletedIds: uniq(Array.isArray(incoming.deletedIds) ? incoming.deletedIds : base.deletedIds),
      categoryLabels: incoming.categoryLabels && typeof incoming.categoryLabels === "object" ? incoming.categoryLabels : base.categoryLabels,
      version: incoming.version !== undefined ? Number(incoming.version) || 0 : base.version
    };
  }

  function saveLocalState(state, deps) {
    const deletedIds = deps.uniq(state.deletedIds);
    try {
      localStorage.setItem("gt_state_v1", JSON.stringify({...state, deletedIds}));
    } catch (error) {
      console.warn("MoneyNest local save failed", error);
      throw new Error("MoneyNest local save failed. Export a backup and free browser storage.");
    }
    for (const key of ["gt_p", "gt_e", "gt_i", "gt_t", "gt_b", "gt_cb", "gt_bm", "gt_cbm", "gt_del", "gt_cl"]) {
      try { localStorage.removeItem(key); } catch (error) { console.warn("MoneyNest legacy storage cleanup failed", error); }
    }
    return deletedIds;
  }

  window.MoneyNestLocalStore = {
    defaultCloudState,
    loadLocalState,
    normalizeCloudState,
    saveLocalState
  };
})();
