(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MoneyNestPriceUtils = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const APP_VERSION = '2.3.4';
  const UNIT_CONVERSIONS = Object.freeze({
    g: ['kg', 1000], gm: ['kg', 1000], gms: ['kg', 1000], gram: ['kg', 1000], grams: ['kg', 1000],
    kg: ['kg', 1], kilogram: ['kg', 1], kilograms: ['kg', 1],
    ml: ['ltr', 1000], milliliter: ['ltr', 1000], milliliters: ['ltr', 1000],
    l: ['ltr', 1], lt: ['ltr', 1], ltr: ['ltr', 1], litre: ['ltr', 1], litres: ['ltr', 1], liter: ['ltr', 1], liters: ['ltr', 1],
    dozen: ['pcs', 1 / 12], dz: ['pcs', 1 / 12],
    pc: ['pcs', 1], pcs: ['pcs', 1], piece: ['pcs', 1], pieces: ['pcs', 1], each: ['pcs', 1], unit: ['pcs', 1], units: ['pcs', 1],
    box: ['box', 1], boxes: ['box', 1], bottle: ['bottle', 1], bottles: ['bottle', 1], pack: ['pack', 1], packs: ['pack', 1]
  });
  function normalizePrice(price, qty, unit) {
    if ((typeof price !== 'number' && typeof price !== 'string') ||
        (typeof qty !== 'number' && typeof qty !== 'string') ||
        String(price).trim() === '' || String(qty).trim() === '') return null;
    const amount = Number(price);
    const quantity = Number(qty);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(quantity) || quantity <= 0) return null;
    const unitKey = String(unit || '').normalize('NFKC').trim().toLowerCase();
    const conversion = Object.prototype.hasOwnProperty.call(UNIT_CONVERSIONS, unitKey) ? UNIT_CONVERSIONS[unitKey] : null;
    if (!conversion) return null;
    const perBase = Math.round(amount / quantity * conversion[1]);
    return Number.isSafeInteger(perBase) && perBase > 0 ? { perBase, baseUnit: conversion[0] } : null;
  }
  function normalizeName(name) {
    return String(name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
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
