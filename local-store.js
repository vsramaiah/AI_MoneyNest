(function () {
  const SNAPSHOT_KEY = "gt_state_v1";
  const SUPPORTED_SCHEMA = 4;
  const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
  const LEGACY_KEYS = ["gt_p", "gt_e", "gt_i", "gt_t", "gt_b", "gt_cb", "gt_bm", "gt_cbm", "gt_del", "gt_cl"];
  const ENTRY_FIELDS = ["purchases", "expenses", "incomes", "transfers"];

  const isMap = value => value !== null && typeof value === "object" && !Array.isArray(value);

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
      return ["weekly", "monthly", "yearly"].includes(reminder.frequency) && Number.isInteger(reminder.anchorDay) && reminder.anchorDay >= 1 && reminder.anchorDay <= 31;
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
      if (kind === "purchase") {
        if (entry.total !== undefined) entry.total = readMoney(entry.total, `purchase ${entry.id} total`);
        if (entry.items !== undefined) {
          if (!Array.isArray(entry.items)) { entry.items = []; ctx.repairs++; }
          else {
            const items = entry.items.filter(isMap);
            if (items.length !== entry.items.length) ctx.repairs++;
            entry.items = items.map(item => {
              if (typeof item.name === "string") return item;
              ctx.repairs++;
              return { ...item, name: String(item.name ?? "") };
            });
          }
        }
      } else {
        entry.amount = readMoney(entry.amount, `${kind} ${entry.id}`);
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

  // Single entry point for restore and load: returns a clean state plus a repairs count.
  function normalizeState(data, deps) {
    if (!isMap(data)) throw new Error("MoneyNest saved data is invalid. Restore a backup.");
    const incoming = data;
    const ctx = { repairs: 0, ids: new Set(), deps };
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
    const state = {
      purchases: sanitizeEntries(incoming.purchases, "purchase", ctx),
      expenses: sanitizeEntries(incoming.expenses, "expense", ctx),
      incomes: sanitizeEntries(incoming.incomes, "income", ctx),
      transfers: sanitizeEntries(incoming.transfers, "transfer", ctx),
      monthlyBudgets,
      catBudgetsByMonth,
      categoryLabels: sanitizeStringMap(incoming.categoryLabels, ctx),
      reminders: (incoming.reminders || []).map(reminder => ({ ...reminder })),
      favorites: (incoming.favorites || []).map(favorite => ({ ...favorite, record: { ...favorite.record } }))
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
      if (parsed.schema !== undefined && (!Number.isInteger(parsed.schema) || parsed.schema < 1 || parsed.schema > SUPPORTED_SCHEMA)) {
        throw new Error(`MoneyNest saved data uses a newer format (${parsed.schema}). Update the app instead of repairing it.`);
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
    const legacyBudget = parseFloat(localStorage.getItem("gt_b") || "0");
    if (legacyBudget > 0) legacy.budget = legacyBudget;
    const legacyCatBudgets = read("gt_cb", undefined);
    if (legacyCatBudgets !== undefined) legacy.catBudgets = legacyCatBudgets;
    return normalizeState(legacy, deps);
  }

  function saveLocalState(state) {
    if (!validReminders(state.reminders || [])) throw new Error("MoneyNest reminders are invalid; nothing was saved.");
    if (!validFavorites(state.favorites || [])) throw new Error("MoneyNest favourites are invalid; nothing was saved.");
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
      favorites: state.favorites || []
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
    validFavorites
  };
})();
