(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MoneyNestGrocery = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  const priceUtils = root?.MoneyNestPriceUtils || (typeof require === 'function' ? require('./price-utils.js') : null);
  const VALID_BASE_UNITS = new Set(['kg', 'litre', 'piece', 'box', 'bottle', 'pack']);

  function normalizeName(name) {
    return priceUtils.normalizeName(name);
  }

  function catalogName(name) {
    return String(name ?? '').trim().replace(/\s+/g, ' ') || 'Unnamed item';
  }

  function measureGroup(unit) {
    const normalized = priceUtils.normalizePrice(1, 1, unit);
    if (!normalized) return null;
    if (normalized.baseUnit === 'ltr') return 'litre';
    if (normalized.baseUnit === 'pcs') return 'piece';
    return normalized.baseUnit;
  }

  function uniqueId(idFactory, used) {
    const base = String(idFactory());
    let candidate = base;
    let suffix = 1;
    while (used.has(candidate)) candidate = `${base}-${suffix++}`;
    used.add(candidate);
    return candidate;
  }

  function validGroceryItems(items) {
    if (!Array.isArray(items)) return false;
    const ids = new Set();
    return items.every(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(item.id) || ids.has(item.id)) return false;
      ids.add(item.id);
      if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 120 || !VALID_BASE_UNITS.has(item.baseUnit) || !Array.isArray(item.aliases)) return false;
      return item.aliases.every(alias => typeof alias === 'string' && !!alias.trim() && alias.length <= 120);
    });
  }

  function validatePurchaseLinks(purchases, groceryItems) {
    if (!Array.isArray(purchases) || !validGroceryItems(groceryItems)) return false;
    const ids = new Set(groceryItems.map(item => item.id));
    return purchases.every(purchase => Array.isArray(purchase.items) && purchase.items.every(item => typeof item.itemId === 'string' && ids.has(item.itemId)));
  }

  function catalogItemForName(items, name) {
    const key = priceUtils.normalizeItemVariant(name);
    if (!key) return null;
    return items.find(item => priceUtils.normalizeItemVariant(item.name) === key || item.aliases.some(alias => priceUtils.normalizeItemVariant(alias) === key)) || null;
  }

  function migrateCatalog(state, idFactory) {
    const items = [];
    const byName = new Map();
    const frequencies = new Map();
    const usedIds = new Set();
    for (const purchase of state.purchases) {
      for (const line of purchase.items || []) {
        const itemName = catalogName(line.name);
        const key = priceUtils.normalizeItemVariant(itemName);
        if (!byName.has(key)) byName.set(key, itemName);
        const type = measureGroup(line.unit || 'pcs');
        if (type) {
          const counts = frequencies.get(key) || new Map();
          counts.set(type, (counts.get(type) || 0) + 1);
          frequencies.set(key, counts);
        }
      }
    }
    for (const [key, name] of byName) {
      const counts = frequencies.get(key) || new Map();
      const baseUnit = [...counts].sort((first, second) => second[1] - first[1])[0]?.[0] || 'piece';
      items.push({ id: uniqueId(idFactory, usedIds), name, baseUnit, aliases: [] });
    }
    const index = new Map(items.map(item => [priceUtils.normalizeItemVariant(item.name), item.id]));
    const purchases = state.purchases.map(purchase => ({
      ...purchase,
      items: (purchase.items || []).map(line => {
        const key = priceUtils.normalizeItemVariant(catalogName(line.name));
        return { ...line, name: catalogName(line.name), ...(index.has(key) ? { itemId: index.get(key) } : {}) };
      })
    }));
    return { ...state, purchases, groceryItems: items };
  }

  function linkItems(catalog, lines, idFactory) {
    const items = catalog.map(item => ({ ...item, aliases: [...item.aliases] }));
    const usedIds = new Set(items.map(item => item.id));
    const linked = lines.map(line => {
      const name = catalogName(line.name);
      let entry = catalogItemForName(items, name);
      if (!entry) {
        const key = priceUtils.normalizeItemVariant(name);
        const baseUnit = measureGroup(line.unit || 'pcs') || 'piece';
        entry = { id: uniqueId(idFactory, usedIds), name, baseUnit, aliases: [] };
        items.push(entry);
      }
      return { ...line, ...(!String(line.name ?? '').trim() ? { name } : {}), itemId: entry.id };
    });
    return { catalog: items, lines: linked };
  }

  function renameItem(items, id, nextName) {
    const name = String(nextName || '').trim().replace(/\s+/g, ' ');
    if (!name || name.length > 120 || !items.some(item => item.id === id)) return null;
    const targetKey = priceUtils.normalizeItemVariant(name);
    if (items.some(item => item.id !== id && (priceUtils.normalizeItemVariant(item.name) === targetKey || item.aliases.some(alias => priceUtils.normalizeItemVariant(alias) === targetKey)))) return null;
    return items.map(item => {
      if (item.id !== id) return item;
      const aliases = [...item.aliases];
      if (priceUtils.normalizeItemVariant(item.name) !== targetKey && !aliases.some(alias => priceUtils.normalizeItemVariant(alias) === priceUtils.normalizeItemVariant(item.name))) aliases.push(item.name);
      return { ...item, name, aliases };
    });
  }

  function mergeItems(catalog, purchases, keepId, mergeId) {
    if (keepId === mergeId) return null;
    const keep = catalog.find(item => item.id === keepId);
    const merge = catalog.find(item => item.id === mergeId);
    if (!keep || !merge) return null;
    if (!measureGroup(keep.baseUnit) || measureGroup(keep.baseUnit) !== measureGroup(merge.baseUnit)) return null;
    const aliases = [...keep.aliases];
    for (const name of [merge.name, ...merge.aliases]) {
      if (priceUtils.normalizeItemVariant(name) !== priceUtils.normalizeItemVariant(keep.name) && !aliases.some(alias => priceUtils.normalizeItemVariant(alias) === priceUtils.normalizeItemVariant(name))) aliases.push(name);
    }
    return {
      groceryItems: catalog.filter(item => item.id !== mergeId).map(item => item.id === keepId ? { ...item, aliases } : item),
      purchases: purchases.map(purchase => ({ ...purchase, items: (purchase.items || []).map(line => line.itemId === mergeId ? { ...line, itemId: keepId } : line) }))
    };
  }

  function undoMerge(snapshot) {
    return {
      catalog: snapshot.catalog.map(item => ({ ...item, aliases: [...item.aliases] })),
      purchases: snapshot.purchases.map(purchase => ({ ...purchase, items: (purchase.items || []).map(line => ({ ...line })) }))
    };
  }

  function median(values) {
    const sorted = [...values].sort((first, second) => first - second);
    if (!sorted.length) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function itemMetrics(item, purchases) {
    const all = [];
    purchases.forEach((purchase, purchaseIndex) => {
      (purchase.items || []).forEach((line, itemIndex) => {
        if (line.itemId !== item.id) return;
        const price = priceUtils.normalizePrice(line.price, line.qty, line.unit || 'pcs');
        if (price) {
          const timestamp = Date.parse(purchase.datetime || '');
          all.push({ ...line, purchasePrice: line.price, store: purchase.store || '', datetime: purchase.datetime || '', purchaseId: purchase.id, itemIndex, purchaseIndex, timestamp: Number.isFinite(timestamp) ? timestamp : null, price });
        }
      });
    });
    all.sort((first, second) => {
      if (first.timestamp === null && second.timestamp !== null) return -1;
      if (first.timestamp !== null && second.timestamp === null) return 1;
      if (first.timestamp !== null && second.timestamp !== null && first.timestamp !== second.timestamp) return first.timestamp - second.timestamp;
      return first.purchaseIndex - second.purchaseIndex || first.itemIndex - second.itemIndex;
    });
    all.forEach((line, index) => { line.position = index; });
    const expectedUnit = item.baseUnit === 'litre' ? 'ltr' : item.baseUnit === 'piece' ? 'pcs' : item.baseUnit;
    const compatible = all.filter(line => line.price.baseUnit === expectedUnit);
    const groups = new Map();
    compatible.forEach(line => {
      const group = line.price.baseUnit;
      const record = groups.get(group) || { lines: [], latest: -1 };
      record.lines.push(line);
      record.latest = line.position;
      groups.set(group, record);
    });
    const selectedGroup = [...groups].sort((first, second) => second[1].lines.length - first[1].lines.length || second[1].latest - first[1].latest)[0]?.[0] || null;
    const history = selectedGroup ? groups.get(selectedGroup).lines : [];
    const latest = history[history.length - 1] || null;
    const previous = history[history.length - 2] || null;
    const averagePrice = history.length ? Math.round(history.reduce((sum, line) => sum + line.price.perBase, 0) / history.length) : null;
    const storeGroups = new Map();
    history.forEach(line => {
      const key = normalizeName(line.store);
      if (!key) return;
      const entry = storeGroups.get(key) || { store: line.store.trim(), total: 0, count: 0 };
      entry.total += line.price.perBase;
      entry.count++;
      storeGroups.set(key, entry);
    });
    const stores = [...storeGroups.values()].map(store => ({ store: store.store, averagePrice: Math.round(store.total / store.count), count: store.count })).sort((first, second) => first.averagePrice - second.averagePrice || first.store.localeCompare(second.store));
    const priceChangePercent = latest && previous ? Math.round((latest.price.perBase - previous.price.perBase) / previous.price.perBase * 100) : null;
    const priorMedian = history.length >= 3 ? median(history.slice(-6, -1).map(line => line.price.perBase)) : null;
    const alert = !!(latest && history.length >= 3 && priorMedian > 0 && latest.price.perBase * 100 >= priorMedian * 110);
    return {
      history,
      unitGroup: selectedGroup,
      baseUnit: selectedGroup === 'ltr' ? 'litre' : selectedGroup === 'pcs' ? 'piece' : selectedGroup,
      lastPrice: latest?.price.perBase ?? null,
      previousPrice: previous?.price.perBase ?? null,
      averagePrice,
      priceChangePercent,
      cheapestStore: stores[0]?.store || null,
      stores,
      alert,
      otherUnitCount: all.filter(line => line.price.baseUnit !== expectedUnit).length,
      alertMedian: priorMedian,
      alertPercent: latest && priorMedian > 0 ? Math.round((latest.price.perBase - priorMedian) / priorMedian * 100) : null
    };
  }

  function priceAlerts(items, purchases) {
    return items.map(item => ({ item, metrics: itemMetrics(item, purchases) })).filter(result => result.metrics.alert).sort((first, second) => second.metrics.alertPercent - first.metrics.alertPercent);
  }

  return { validGroceryItems, validatePurchaseLinks, measureGroup, migrateCatalog, linkItems, renameItem, mergeItems, undoMerge, itemMetrics, priceAlerts };
});
