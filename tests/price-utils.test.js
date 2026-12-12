const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizePrice, normalizeName, normalizeItemVariant } = require('../price-utils.js');

test('normalizes line totals to comparable base units', () => {
  for (const [price, qty, unit, expected] of [
    [40, 500, 'g', { perBase: 80, baseUnit: 'kg' }],
    [70, 1, 'kg', { perBase: 70, baseUnit: 'kg' }],
    [20, 500, 'ml', { perBase: 40, baseUnit: 'ltr' }],
    [40, 1, 'ltr', { perBase: 40, baseUnit: 'ltr' }],
    [120, 1, 'dozen', { perBase: 10, baseUnit: 'pcs' }],
    [20, 2, 'pcs', { perBase: 10, baseUnit: 'pcs' }],
    [60, 2, 'box', { perBase: 30, baseUnit: 'box' }],
    [30, 2, 'bottle', { perBase: 15, baseUnit: 'bottle' }],
    [15, 3, 'pack', { perBase: 5, baseUnit: 'pack' }],
    [40, 500, 'gm', { perBase: 80, baseUnit: 'kg' }],
    [40, 1, 'liter', { perBase: 40, baseUnit: 'ltr' }],
    [120, 1, 'pieces', { perBase: 120, baseUnit: 'pcs' }],
    [30, 2, 'bottles', { perBase: 15, baseUnit: 'bottle' }],
    [40, 0.5, 'kg', { perBase: 80, baseUnit: 'kg' }]
  ]) assert.deepEqual(normalizePrice(price, qty, unit), expected);
});

test('normalizes item names without changing stored values', () => {
  assert.equal(normalizeName('  Chicken   Biryani  '), 'chicken biryani');
  assert.equal(normalizeName(null), '');
});

test('rounds derived per-unit prices to integer paise', () => {
  assert.deepEqual(normalizePrice(250, 3, 'pcs'), { perBase: 83, baseUnit: 'pcs' });
  assert.equal(normalizePrice(1, Number.MAX_SAFE_INTEGER, 'pcs'), null);
});

test('normalizes Unicode compatibility forms before matching names', () => {
  assert.equal(normalizeName('  Ｔｏｍａｔｏ　 Ｓａｕｃｅ '), 'tomato sauce');
  assert.equal(normalizeItemVariant('Ｔｏｍａｔｏｅｓ'), normalizeItemVariant('tomato'));
});

test('groups common singular and plural forms without merging different products', () => {
  assert.equal(normalizeItemVariant('Tomatoes'), normalizeItemVariant('tomatos'));
  assert.equal(normalizeItemVariant('Tomatoes'), normalizeItemVariant('tomato'));
  assert.equal(normalizeItemVariant('Potatoes'), normalizeItemVariant('potato'));
  assert.equal(normalizeItemVariant('Eggs'), normalizeItemVariant('egg'));
  assert.notEqual(normalizeItemVariant('Cherry tomatoes'), normalizeItemVariant('Tomatoes'));
  assert.notEqual(normalizeItemVariant('Tomato sauce'), normalizeItemVariant('Tomato'));
  assert.notEqual(normalizeItemVariant('Glass'), normalizeItemVariant('Gla'));
  assert.equal(normalizeItemVariant('molasses'), 'molasses');
  assert.equal(normalizeItemVariant('molasses'), normalizeItemVariant('molasses'));
  assert.equal(normalizeItemVariant('oats'), 'oat');
});

test('variant normalization only suggests matches and merge requires confirmation', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
  assert.match(html, /function mergeGroceryPrompt[\s\S]*normalizeItemVariant[\s\S]*if\(!confirm\(/);
  assert.doesNotMatch(html, /function loadIns\(/);
});

test('rejects invalid, zero and unsupported quantities or prices', () => {
  for (const args of [[40, 0, 'kg'], [40, 'bad', 'kg'], [40, null, 'kg'], [0, 1, 'kg'], [Infinity, 1, 'kg'], [5, 1, 'rs']]) {
    assert.equal(normalizePrice(...args), null);
  }
  for (const unit of ['constructor', '__proto__', 'toString']) assert.equal(normalizePrice(40, 1, unit), null);
});
