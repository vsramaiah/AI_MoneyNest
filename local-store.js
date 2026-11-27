(function () {
  const SNAPSHOT_KEY = "gt_state_v1";
  const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
  const LEGACY_KEYS = ["gt_p", "gt_e", "gt_i", "gt_t", "gt_b", "gt_cb", "gt_bm", "gt_cbm", "gt_del", "gt_cl"];
  const ENTRY_FIELDS = ["purchases", "expenses", "incomes", "transfers"];

  const isMap = value => value !== null && typeof value === "object" && !Array.isArray(value);

  // Strict number parsing: numbers pass, numeric strings are converted, anything else is rejected.
  function toNumber(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  function newId(deps) {
    return typeof deps.uid === "function"
      ? deps.uid()
      : Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  // Keeps every well-formed entry, repairs fixable problems and counts what it touched.
  function sanitizeEntries(list, kind, ctx) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const raw of list) {
      if (!isMap(raw)) { ctx.repairs++; continue; }
      const entry = { ...raw };
      if (typeof entry.id !== "string" || !SAFE_ID.test(entry.id) || ctx.ids.has(entry.id)) {
        entry.id = newId(ctx.deps);
        ctx.repairs++;
      }
      ctx.ids.add(entry.id);
      if (kind === "purchase") {
        if (entry.total !== undefined) {
          const total = toNumber(entry.total);
          if (total === null) { entry.total = 0; ctx.repairs++; } else entry.total = total;
        }
        if (entry.items !== undefined) {
          if (!Array.isArray(entry.items)) { entry.items = []; ctx.repairs++; }
          else {
            const items = entry.items.filter(isMap);
            if (items.length !== entry.items.length) ctx.repairs++;
            entry.items = items.map(item => typeof item.name === "string" ? item : { ...item, name: String(item.name ?? "") });
          }
        }
      } else {
        const amount = toNumber(entry.amount);
        if (amount === null) { entry.amount = 0; ctx.repairs++; } else entry.amount = amount;
      }
      out.push(entry);
    }
    return out;
  }

  function sanitizeNumberMap(value) {
    const out = {};
    if (!isMap(value)) return out;
    for (const [key, entry] of Object.entries(value)) {
      const number = toNumber(entry);
      if (number !== null) out[key] = number;
    }
    return out;
  }

  function sanitizeNestedNumberMap(value) {
    const out = {};
    if (!isMap(value)) return out;
    for (const [key, entry] of Object.entries(value)) out[key] = sanitizeNumberMap(entry);
    return out;
  }

  function sanitizeStringMap(value) {
    const out = {};
    if (!isMap(value)) return out;
    for (const [key, entry] of Object.entries(value)) if (typeof entry === "string") out[key] = entry;
    return out;
  }

  // Single entry point for restore and load: always returns a clean state plus a repairs count.
  function normalizeState(data, deps) {
    const incoming = isMap(data) ? data : {};
    const ctx = { repairs: 0, ids: new Set(), deps };
    const curMonthKey = deps.curM();
    const monthlyBudgets = sanitizeNumberMap(incoming.monthlyBudgets);
    const catBudgetsByMonth = sanitizeNestedNumberMap(incoming.catBudgetsByMonth);

    // Older exports stored a single budget / category budget map.
    const legacyBudget = toNumber(incoming.budget);
    if (legacyBudget !== null && legacyBudget > 0 && !Object.keys(monthlyBudgets).length) {
      monthlyBudgets[curMonthKey] = legacyBudget;
    }
    if (isMap(incoming.catBudgets) && !Object.keys(catBudgetsByMonth).length) {
      catBudgetsByMonth[curMonthKey] = sanitizeNumberMap(incoming.catBudgets);
    }

    const state = {
      purchases: sanitizeEntries(incoming.purchases, "purchase", ctx),
      expenses: sanitizeEntries(incoming.expenses, "expense", ctx),
      incomes: sanitizeEntries(incoming.incomes, "income", ctx),
      transfers: sanitizeEntries(incoming.transfers, "transfer", ctx),
      monthlyBudgets,
      catBudgetsByMonth,
      categoryLabels: sanitizeStringMap(incoming.categoryLabels)
    };
    state.repairs = ctx.repairs;
    return state;
  }

  function loadLocalState(deps) {
    const snapshot = localStorage.getItem(SNAPSHOT_KEY);
    if (snapshot !== null) {
      let parsed;
      try { parsed = JSON.parse(snapshot); } catch { throw new Error("MoneyNest saved data could not be read. Restore a backup."); }
      if (!isMap(parsed)) throw new Error("MoneyNest saved data is invalid. Restore a backup.");
      // A wrong container type means structural damage; do not silently replace it with an empty list.
      for (const field of ENTRY_FIELDS) {
        if (parsed[field] !== undefined && !Array.isArray(parsed[field])) {
          throw new Error(`MoneyNest saved data is invalid (${field}). Restore a backup.`);
        }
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
      monthlyBudgets: read("gt_bm", {}),
      catBudgetsByMonth: read("gt_cbm", {}),
      categoryLabels: read("gt_cl", {})
    };
    for (const field of ENTRY_FIELDS) {
      if (!Array.isArray(legacy[field])) throw new Error(`MoneyNest saved data is invalid (${field}). Restore a backup.`);
    }
    const legacyBudget = parseFloat(localStorage.getItem("gt_b") || "0");
    if (legacyBudget > 0) legacy.budget = legacyBudget;
    const legacyCatBudgets = read("gt_cb", {});
    if (isMap(legacyCatBudgets)) legacy.catBudgets = legacyCatBudgets;
    return normalizeState(legacy, deps);
  }

  function saveLocalState(state) {
    const payload = {
      schema: 2,
      purchases: state.purchases,
      expenses: state.expenses,
      incomes: state.incomes,
      transfers: state.transfers,
      monthlyBudgets: state.monthlyBudgets,
      catBudgetsByMonth: state.catBudgetsByMonth,
      categoryLabels: state.categoryLabels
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
    saveLocalState
  };
})();
