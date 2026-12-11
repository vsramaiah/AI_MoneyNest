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
  assert.ok(icons.materialSymbolNames.includes('cloud_sync'));
  assert.ok(icons.materialSymbolNames.includes('table_view'));
  assert.ok(icons.materialSvgPaths.cloud_sync);
  assert.ok(icons.materialSvgPaths.table_view);
  assert.ok(icons.materialSvgPaths.history);
  assert.ok(icons.materialSvgPaths.database);
  assert.ok(icons.materialSvgPaths.download);
  assert.ok(icons.materialSvgPaths.upload);
  assert.ok(icons.materialSvgPaths.chevron_right);
  assert.ok(icons.materialSvgPaths.person);
  assert.ok(icons.materialSvgPaths.lock);
  assert.ok(icons.materialSvgPaths.phone_iphone);
  assert.ok(icons.materialSvgPaths.mixture_med);
  assert.ok(icons.materialSvgPaths.transportation);
  assert.ok(icons.materialSvgPaths.home_storage);
  assert.ok(icons.materialSvgPaths.alteration);
  const suppliedNames = [
    'notifications_active',
    'favorite',
    'tune',
    'arrow_right_alt',
    'arrow_left_alt',
    'check_circle',
    'chevron_backward',
    'chevron_forward',
    'mobile_3',
    'table_view',
    'keyboard_arrow_down',
    'event_upcoming'
  ];
  for (const name of suppliedNames) {
    assert.ok(icons.materialSymbolNames.includes(name), name);
    assert.ok(icons.materialSvgPaths[name], name);
  }
  assert.equal(icons.materialSvgPaths.arrow_back, icons.materialSvgPaths.arrow_left_alt);
  assert.equal(icons.materialSvgPaths.arrow_forward, icons.materialSvgPaths.arrow_right_alt);
  assert.equal(icons.materialSvgPaths.chevron_left, icons.materialSvgPaths.chevron_backward);
  assert.equal(icons.materialSvgPaths.chevron_right, icons.materialSvgPaths.chevron_forward);
  assert.equal(icons.materialSvgPaths.mobile, icons.materialSvgPaths.mobile_3);
  assert.equal(icons.materialSvgPaths.notification_active, icons.materialSvgPaths.notifications_active);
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
  assert.match(html, /materialSvgPaths\.fallback/);
  assert.match(icons.materialSvgPaths.fallback, /M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z/);
  assert.match(html, /MoneyNestIcons\.materialSvgPaths\[name\]/);
  assert.match(html, /function hydrateMaterialSymbolSpans\(root=document\)/);
  assert.match(html, /const wrapper=document\.createElement\('span'\)/);
  assert.match(html, /svg\.setAttribute\('class','mn-inline-icon'\)/);
  assert.match(html, /wrapper\.append\(svg\)/);
  assert.match(html, /new MutationObserver\(/);
  assert.match(html, /aria-label="Previous month"><span class="material-symbols-rounded" aria-hidden="true">chevron_backward<\/span><\/button>/);
  assert.match(html, /aria-label="Next month"><span class="material-symbols-rounded" aria-hidden="true">chevron_forward<\/span><\/button>/);
  assert.match(html, /onclick="shiftSessionMonth\(-1\)" aria-label="Previous month"><span class="material-symbols-rounded session-month-chevron" aria-hidden="true">chevron_backward<\/span>/);
  assert.match(html, /onclick="shiftSessionMonth\(1\)" aria-label="Next month"><span class="material-symbols-rounded session-month-chevron" aria-hidden="true">chevron_forward<\/span>/);
  assert.match(html, /class="dash-month-switch">[\s\S]*?aria-label="Previous month"><span class="material-symbols-rounded" aria-hidden="true">chevron_backward<\/span>[\s\S]*?aria-label="Next month"><span class="material-symbols-rounded" aria-hidden="true">chevron_forward<\/span>/);
  assert.match(html, /class="insights-month-switch reports-month-switch"[\s\S]*?aria-label="Previous month"><span class="material-symbols-rounded" aria-hidden="true">chevron_backward<\/span>[\s\S]*?aria-label="Next month"><span class="material-symbols-rounded" aria-hidden="true">chevron_forward<\/span>/);
  assert.match(html, /mn-inline-icon/);
  assert.match(serviceWorker, /"\.\/fonts\/icons\.js"/);
  assert.match(serviceWorker, /const FONT_CACHE = `\$\{VERSION\}-fonts`/);
});
