(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MoneyNestPriceUtils = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const APP_VERSION = '2.3.4';
  function normalizePrice(price, qty, unit) {
    if ((typeof price !== 'number' && typeof price !== 'string') ||
        (typeof qty !== 'number' && typeof qty !== 'string') ||
        String(price).trim() === '' || String(qty).trim() === '') return null;
    const amount = Number(price);
    const quantity = Number(qty);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(quantity) || quantity <= 0) return null;
    const units = {
      g: ['kg', 1000], kg: ['kg', 1], ml: ['ltr', 1000], ltr: ['ltr', 1],
      dozen: ['pcs', 1 / 12], pcs: ['pcs', 1], box: ['box', 1],
      bottle: ['bottle', 1], pack: ['pack', 1]
    };
    const conversion = units[String(unit || '').trim().toLowerCase()];
    if (!conversion) return null;
    const perBase = Math.round(amount / quantity * conversion[1]);
    return Number.isSafeInteger(perBase) ? { perBase, baseUnit: conversion[0] } : null;
  }
  function normalizeName(name) {
    return String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  }
  function normalizeItemVariant(name) {
    return normalizeName(name).split(' ').map(word => {
      if (word.length > 4 && word.endsWith('oes')) return word.slice(0, -2);
      if (word.length > 3 && word.endsWith('s') && !/(ss|es|us|is)$/.test(word)) return word.slice(0, -1);
      return word;
    }).join(' ');
  }
  return { APP_VERSION, normalizePrice, normalizeName, normalizeItemVariant };
});
