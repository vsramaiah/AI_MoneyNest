const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const icons = require('../fonts/icons.js');

test('central icon registry includes existing category, income and app symbols', () => {
  assert.equal(icons.categoryIcons.Fruits, 'nutrition');
  assert.equal(icons.categoryIcons['Dry Fruits'], 'avocado_bean');
  assert.equal(icons.categoryIcons.Essentials, 'shopping_cart');
  assert.equal(icons.categoryIcons.Groceries, 'shopping_cart');
  assert.deepEqual(icons.expensecategoryIconList.find(({ category }) => category === 'Essentials › Fruits'), { category: 'Essentials › Fruits', icon: 'nutrition' });
  assert.equal(icons.incomeIcons.Salary, 'payments');
  assert.deepEqual(icons.incomeIconList.find(({ category }) => category === 'Salary'), { category: 'Salary', icon: 'payments' });
  assert.equal(icons.transferIcons.UPI, 'qr_code');
  assert.deepEqual(icons.transferIconList.find(({ category }) => category === 'Between my accounts'), { category: 'Between my accounts', icon: 'swap_horiz' });
  assert.ok(icons.materialSymbolNames.includes('mixture_med'));
  assert.ok(icons.materialSymbolNames.includes('account_balance'));
  assert.ok(icons.materialSvgPaths.mixture_med);
  assert.ok(icons.materialSvgPaths.transportation);
  assert.ok(icons.materialSvgPaths.home_storage);
  assert.ok(icons.materialSvgPaths.alteration);
  assert.equal(icons.categoryIcons['Shopping › Alterations'], 'alteration');
  const mappedNames = [
    ...Object.values(icons.categoryIcons),
    ...Object.values(icons.incomeIcons),
    ...Object.values(icons.transferIcons)
  ];
  for (const name of mappedNames) assert.ok(icons.materialSymbolNames.includes(name), name);
});

test('account option icon colors match the app account palette', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'moneynest-app.html'), 'utf8');
  assert.match(html, /Account:\{bg:'#E4ECFB',fg:'#2457C5'\}/);
  assert.match(html, /'Bank Account':\{bg:'#E4ECFB',fg:'#2457C5'\}/);
  assert.match(html, /Cash:\{bg:'#FBF0D2',fg:'#B88718'\}/);
  assert.match(html, /'Credit Card':\{bg:'#F8E6E1',fg:'#B3361B'\}/);
});

test('category icon list covers every expense category and subcategory path', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'moneynest-app.html'), 'utf8');
  const marker = 'const EXPENSE_TREE=';
  const start = html.indexOf(marker) + marker.length;
  let depth = 0;
  let quote = '';
  let escaped = false;
  let end = start;
  for (; end < html.length; end += 1) {
    const character = html[end];
    if (quote) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === quote) quote = '';
    } else if (character === '"' || character === "'") quote = character;
    else if (character === '{') depth += 1;
    else if (character === '}' && --depth === 0) {
      end += 1;
      break;
    }
  }
  const expenseTree = Function(`return (${html.slice(start, end)})`)();
  const listed = new Map(icons.expensecategoryIconList.map(({ category, icon }) => [category, icon]));
  assert.equal(listed.size, icons.expensecategoryIconList.length, 'Category paths should not be duplicated');
  const visit = (nodes, parents = []) => {
    for (const [name, node] of Object.entries(nodes)) {
      const displayName = name === 'Groceries' ? 'Essentials' : name;
      const category = [...parents, displayName].join(' › ');
      assert.equal(listed.get(category), node.icon, `Missing or incorrect icon for ${category}`);
      if (node.sub) visit(node.sub, [...parents, displayName]);
    }
  };
  visit(expenseTree);
});

test('icon registry is loaded before app code and cached for offline use', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'moneynest-app.html'), 'utf8');
  const serviceWorker = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
  assert.match(html, /<script src="\.\/fonts\/icons\.js"><\/script>\s*<script>/);
  assert.match(html, /const CATEGORY_ICONS=window\.MoneyNestIcons\.categoryIcons/);
  assert.match(html, /materialSymbolNames\.includes\(name\)/);
  assert.match(html, /return `<span class="\$\{cls\}">\$\{name\}<\/span>`/);
  assert.match(html, /<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"\/>/);
  assert.match(html, /MoneyNestIcons\.materialSvgPaths\[name\]/);
  assert.match(html, /mn-inline-icon/);
  assert.match(serviceWorker, /"\.\/fonts\/icons\.js"/);
  assert.match(serviceWorker, /const FONT_CACHE = `\$\{VERSION\}-fonts`/);
});
