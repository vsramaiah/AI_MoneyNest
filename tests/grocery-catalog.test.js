const test = require('node:test');
const assert = require('node:assert/strict');
const grocery = require('../grocery-catalog.js');

const line = (name, price, qty = 1, unit = 'kg', itemId = 'rice') => ({ name, price, qty, unit, itemId });
const purchase = (datetime, item, store = 'Shop') => ({ id: datetime, datetime, store, items: [item] });

test('catalog migration links distinct normalized purchase names and picks common base unit', () => {
  const migrated = grocery.migrateCatalog({ purchases: [
    purchase('2026-01-01', line(' Rice ', 9000, 1, 'kg')),
    purchase('2026-01-02', line('rice', 5000, 500, 'g')),
    purchase('2026-01-03', line('Oil', 10000, 1, 'ltr'))
  ] }, () => 'generated');
  assert.equal(migrated.groceryItems.length, 2);
  const rice = migrated.groceryItems.find(item => item.name.toLowerCase() === 'rice');
  assert.equal(rice.baseUnit, 'kg');
  assert.equal(migrated.purchases[1].items[0].itemId, rice.id);
  assert.equal(migrated.purchases[1].items[0].name, 'rice');
});

test('package units retain compatible price history during catalog migration', () => {
  for (const unit of ['box', 'bottle', 'pack']) {
    const migrated = grocery.migrateCatalog({ purchases: [
      purchase('2026-01-01', line('Tea', 1000, 1, unit)),
      purchase('2026-01-02', line('Tea', 1500, 1, unit))
    ] }, () => `tea-${unit}`);
    const item = migrated.groceryItems[0];
    assert.equal(item.baseUnit, unit);
    assert.equal(grocery.validGroceryItems(migrated.groceryItems), true);
    const metrics = grocery.itemMetrics(item, migrated.purchases);
    assert.equal(metrics.history.length, 2);
    assert.equal(metrics.lastPrice, 1500);
  }
});

test('catalog links singular, plural and Unicode-compatible names', () => {
  const catalog = [{ id: 'tomato', name: 'Tomatoes', baseUnit: 'kg', aliases: [] }];
  const linked = grocery.linkItems(catalog, [line('Ｔｏｍａｔｏ', 200, 1, 'kg')], () => 'unexpected');
  assert.equal(linked.catalog.length, 1);
  assert.equal(linked.lines[0].itemId, 'tomato');
});

test('blank, whitespace and missing grocery names migrate to a linked fallback item', () => {
  const migrated = grocery.migrateCatalog({ purchases: [
    purchase('2026-01-01', line('', 100)),
    purchase('2026-01-02', line('   ', 200)),
    purchase('2026-01-03', { price: 300, qty: 1, unit: 'kg' })
  ] }, () => 'fallback');
  assert.equal(migrated.groceryItems.length, 1);
  assert.equal(migrated.groceryItems[0].name, 'Unnamed item');
  assert(migrated.purchases.every(entry => entry.items[0].itemId === migrated.groceryItems[0].id));
  const linked = grocery.linkItems([], [{ name: '  ' }, { name: undefined }], (() => { let index = 0; return () => `new-${index++}`; })());
  assert(linked.lines.every(item => item.itemId === linked.catalog[0].id));
  assert.equal(linked.catalog[0].name, 'Unnamed item');
});

test('linking and merging keep purchase line values and merge history by stable item ID', () => {
  const catalog = [{ id: 'a', name: 'Rice', baseUnit: 'kg', aliases: [] }, { id: 'b', name: 'Rize', baseUnit: 'kg', aliases: [] }];
  const purchases = [purchase('2026-01-01', line('Rize', 5000, 1, 'kg', 'b'))];
  const merged = grocery.mergeItems(catalog, purchases, 'a', 'b');
  assert.equal(merged.groceryItems.length, 1);
  assert.deepEqual(merged.groceryItems[0].aliases, ['Rize']);
  assert.equal(merged.purchases[0].items[0].itemId, 'a');
  assert.equal(merged.purchases[0].items[0].price, 5000);
  const restored = grocery.undoMerge({ catalog, purchases });
  assert.equal(restored.catalog.length, 2);
  assert.equal(restored.purchases[0].items[0].itemId, 'b');
});

test('merge rejects items with incompatible price-history units', () => {
  const catalog = [
    { id: 'oil', name: 'Oil', baseUnit: 'litre', aliases: [] },
    { id: 'rice', name: 'Rice', baseUnit: 'kg', aliases: [] }
  ];
  assert.equal(grocery.mergeItems(catalog, [], 'oil', 'rice'), null);
});

test('price conversion compares grams and kilograms in integer paise', () => {
  const item = { id: 'rice', name: 'Rice', baseUnit: 'kg', aliases: [] };
  const metrics = grocery.itemMetrics(item, [
    purchase('2026-01-01', line('Rice', 9000, 1, 'kg')),
    purchase('2026-01-02', line('Rice', 5000, 500, 'g')),
    purchase('2026-01-03', line('Rice', 10500, 1, 'kg'))
  ]);
  assert.deepEqual(metrics.history.map(entry => entry.price.perBase), [9000, 10000, 10500]);
  assert.equal(metrics.lastPrice, 10500);
  assert.equal(metrics.cheapestStore, 'Shop');
  assert.equal(metrics.alert, true);
  assert.equal(metrics.otherUnitCount, 0);
});

test('invalid purchase dates do not become the latest dated price', () => {
  const item = { id: 'rice', name: 'Rice', baseUnit: 'kg', aliases: [] };
  const metrics = grocery.itemMetrics(item, [
    purchase('2026-01-01', line('Rice', 900, 1, 'kg', 'rice')),
    purchase('2026-01-05', line('Rice', 1200, 1, 'kg', 'rice')),
    purchase('not-a-date', line('Rice', 100, 1, 'kg', 'rice'))
  ]);
  assert.equal(metrics.history.length, 3);
  assert.equal(metrics.lastPrice, 1200);
});

test('item metrics count purchases with incompatible units', () => {
  const item = { id: 'rice', name: 'Rice', baseUnit: 'kg', aliases: [] };
  const metrics = grocery.itemMetrics(item, [
    purchase('2026-01-01', line('Rice', 9000, 1, 'kg', 'rice')),
    purchase('2026-01-02', line('Rice', 2000, 1, 'pack', 'rice'))
  ]);
  assert.equal(metrics.otherUnitCount, 1);
  assert.equal(metrics.history.length, 1);
});

test('price alert requires three comparable purchases and flags exactly ten percent', () => {
  const item = { id: 'oil', name: 'Oil', baseUnit: 'litre', aliases: [] };
  const two = [purchase('2026-01-01', line('Oil', 10000, 1, 'ltr', 'oil')), purchase('2026-01-02', line('Oil', 10000, 1, 'ltr', 'oil'))];
  assert.equal(grocery.itemMetrics(item, two).alert, false);
  const three = [...two, purchase('2026-01-03', line('Oil', 11000, 1, 'ltr', 'oil'))];
  assert.equal(grocery.itemMetrics(item, three).alert, true);
  const mixed = [...three.slice(0, 2), purchase('2026-01-03', line('Oil', 11000, 1, 'pcs', 'oil'))];
  assert.equal(grocery.itemMetrics(item, mixed).alert, false);
});

test('price rise uses the median of up to five previous purchases', () => {
  const item = { id: 'milk', name: 'Milk', baseUnit: 'litre', aliases: [] };
  const prices = [10000, 10000, 20000, 10000, 10000, 11000];
  const history = prices.map((price, index) => purchase(`2026-01-${String(index + 1).padStart(2, '0')}`, line('Milk', price, 1, 'ltr', 'milk')));
  assert.equal(grocery.itemMetrics(item, history).alert, true);
});
