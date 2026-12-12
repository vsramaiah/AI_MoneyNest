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
  assert.equal(Object.hasOwn(icons.transferIcons, 'UPI'), false);
  assert.equal(icons.transferIconList.some(({ category, icon }) => category === 'UPI' || icon === 'qr_code'), false);
  assert.deepEqual(icons.transferIconList.find(({ category }) => category === 'Between my accounts'), { category: 'Between my accounts', icon: 'swap_horiz' });
  assert.ok(icons.materialSymbolNames.includes('mixture_med'));
  assert.ok(icons.materialSymbolNames.includes('account_balance'));
  assert.ok(icons.materialSymbolNames.includes('keyboard_arrow_up'));
  assert.ok(icons.materialSymbolNames.includes('cloud_sync'));
  assert.ok(icons.materialSymbolNames.includes('table_view'));
  assert.ok(icons.materialSvgPaths.cloud_sync);
  assert.ok(icons.materialSvgPaths.keyboard_arrow_up);
  assert.equal(icons.materialSvgPaths.keyboard_arrow_down, '<path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/>');
  assert.ok(icons.materialSvgPaths.table_view);
  assert.ok(icons.materialSvgPaths.history);
  assert.ok(icons.materialSvgPaths.database);
  assert.ok(icons.materialSvgPaths.download);
  assert.ok(icons.materialSvgPaths.upload);
  assert.ok(icons.materialSvgPaths.chevron_right);
  assert.ok(icons.materialSvgPaths.person);
  assert.ok(icons.materialSvgPaths.lock);
  assert.ok(icons.materialSvgPaths.phone_iphone);
  assert.ok(icons.materialSymbolNames.includes('mobile_2'));
  assert.ok(icons.materialSvgPaths.mobile_2);
  assert.ok(icons.materialSymbolNames.includes('delete_forever'));
  assert.ok(icons.materialSvgPaths.delete_forever);
  assert.ok(icons.materialSvgPaths.mixture_med);
  assert.ok(icons.materialSvgPaths.transportation);
  assert.ok(icons.materialSvgPaths.home_storage);
  assert.ok(icons.materialSvgPaths.alteration);
  const suppliedNames = [
    'notifications_active',
    'favorite',
    'tune',
    'arrow_right_alt',
    'check_circle',
    'check_circle_filled',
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
  assert.ok(icons.materialSvgPaths.arrow_back);
  assert.equal(Object.hasOwn(icons.materialSvgPaths, 'arrow_left_alt'), false);
  assert.equal(icons.materialSvgPaths.arrow_forward, icons.materialSvgPaths.arrow_right_alt);
  assert.equal(icons.materialSvgPaths.chevron_left, icons.materialSvgPaths.chevron_backward);
  assert.equal(icons.materialSvgPaths.chevron_right, icons.materialSvgPaths.chevron_forward);
  assert.equal(icons.materialSvgPaths.mobile, icons.materialSvgPaths.mobile_3);
  assert.equal(icons.materialSvgPaths.notification_active, icons.materialSvgPaths.notifications_active);
  assert.match(icons.materialSvgPaths.check_circle_filled, /<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor"/);
  assert.doesNotMatch(icons.materialSvgPaths.check_circle_filled, /stroke="#fff"/);
  assert.equal(icons.materialSvgPaths.check_circle, icons.materialSvgPaths.check_circle_filled);
  assert.match(icons.materialSvgPaths.menu, /M4 7h16M4 12h16M4 17h16/);
  assert.equal(icons.categoryIcons['Shopping › Alterations'], 'alteration');
  const mappedNames = [
    ...Object.values(icons.categoryIcons),
    ...Object.values(icons.incomeIcons),
    ...Object.values(icons.transferIcons)
  ];
  for (const name of mappedNames) assert.ok(icons.materialSymbolNames.includes(name), name);
});

test('every statically referenced icon has a local renderer', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'moneynest-app.html'), 'utf8');
  const references = new Set();
  const patterns = [
    /class="material-symbols-rounded[^\"]*"[^>]*>([a-z][a-z0-9_]*)<\/span>/g,
    /iconHtml\(["']([a-z][a-z0-9_]*)["']/g,
    /data-icon="([a-z][a-z0-9_]*)"/g
  ];
  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) references.add(match[1]);
  }
  for (const name of references) {
    assert.ok(icons.materialSymbolNames.includes(name) || icons.materialSvgPaths[name], `No local renderer for ${name}`);
  }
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
  assert.match(html, /name==='edit'\?'mn-filled-edit'/);
  assert.match(html, /\.mn-filled-edit\{fill:currentColor!important;stroke:none!important\}/);
  assert.match(html, /const wrapper=document\.createElement\('span'\)/);
  assert.match(html, /svg\.setAttribute\('class','mn-inline-icon'\)/);
  assert.match(html, /wrapper\.append\(svg\)/);
  assert.match(html, /new MutationObserver\(/);
  assert.match(html, /aria-label="Previous month"><span class="material-symbols-rounded" aria-hidden="true">chevron_backward<\/span><\/button>/);
  assert.match(html, /aria-label="Next month"><span class="material-symbols-rounded" aria-hidden="true">chevron_forward<\/span><\/button>/);
  assert.match(html, /onclick="shiftSessionMonth\(-1\)" aria-label="Previous month"><span class="material-symbols-rounded session-month-chevron" aria-hidden="true">chevron_backward<\/span>/);
  assert.match(html, /onclick="shiftSessionMonth\(1\)" aria-label="Next month"><span class="material-symbols-rounded session-month-chevron" aria-hidden="true">chevron_forward<\/span>/);
  assert.match(html, /class="home-section-icon"><span class="material-symbols-rounded" aria-hidden="true">notifications_active<\/span><\/span>Scheduled Reminders/);
  assert.match(html, /function setSettingsTopHeader\(title,onBack\)/);
  assert.match(html, /setSettingsTopHeader\('Recurring Reminders',\(\)=>closeReminderSetup\(\)\)/);
  assert.match(html, /setSettingsTopHeader\('Accounts',\(\)=>closeAccountsManager\(\)\)/);
  assert.match(html, /<strong>Categories &amp; Limits<\/strong><\/header>/);
  assert.match(html, /#wrap\.settings-subpage-open #accountsPanel \.accounts-manager-head,#wrap\.settings-subpage-open #reminderSetupPanel \.reminder-setup-head\{display:none\}/);
  assert.match(html, /#v-ins \.settings-subpage\{display:grid;grid-template-columns:minmax\(0,1fr\);gap:12px;width:100%;min-width:0;box-sizing:border-box;margin:-8px 0 0/);
  assert.match(html, /html\{background:var\(--background\);scrollbar-gutter:stable\}/);
  assert.match(html, /#v-ins \.settings-subpage-head,#v-ins \.settings-subpage-body,#v-ins \.settings-subpage>\.csv-export-card,#v-ins \.accounts-manager-card,#v-ins \.reminder-manager-card\{justify-self:stretch;width:100%;max-width:none;min-width:0;box-sizing:border-box;margin-left:0;margin-right:0\}/);
  assert.match(html, /#wrap\.settings-subpage-open>\.page-context-header\{position:sticky;top:0;z-index:50;display:flex!important;width:100%;max-width:none;box-sizing:border-box;margin-left:0;margin-right:0\}/);
  assert.match(html, /#v-ins \.settings-subpage-head\{position:sticky;top:0;z-index:40;align-self:start;min-height:52px;margin:0 0 14px/);
  assert.match(html, /#v-ins \.settings-subpage-body\{margin:0;/);
  assert.match(html, /#v-ins \.settings-subpage>\.csv-export-card\{display:block;margin:0;/);
  assert.match(html, /max-width:480px!important;height:100dvh/);
  assert.match(html, /@media\(max-width:420px\)\{#catMgrMod \.category-manager-sheet\{padding-left:12px;padding-right:12px\}\}/);
  assert.match(html, /class="account-month-pill"><span id="accountActivityMonth">Dec 2026<\/span><\/span><\/div>/);
  assert.match(html, /\.reminder-form-actions \.reminder-add-button svg\{width:19px;height:19px;fill:currentColor;stroke:none\}/);
  assert.match(html, /#wrap>\.page-context-header button svg\{width:18px;height:18px;fill:currentColor;stroke:none\}/);
  assert.match(html, /#v-hist \.reports-month-switch\{grid-template-columns:36px minmax\(0,1fr\) 36px;min-height:50px;padding:4px 10px!important;gap:6px\}/);
  assert.match(html, /#v-list #sub-sess \.month-nav,#v-list #sub-cal \.calendar-head\{grid-template-columns:36px minmax\(0,1fr\) 36px;min-height:50px;padding:4px 10px!important;gap:6px\}/);
  assert.match(html, /id="openAddCategoryLimits" onclick="openCategoriesManager\(\)"><span class="material-symbols-rounded" aria-hidden="true">tune<\/span><span>Category &amp; Limits<\/span>/);
  assert.match(html, /id="viewFavoritesBtn" onclick="openFavoritesList\(\)"><span class="material-symbols-rounded" aria-hidden="true">favorite<\/span><span>Favourites<\/span>/);
  assert.match(html, /#v-add #addMainPanel>\.subtabs \.stab \.material-symbols-rounded\{display:inline-grid;place-items:center;flex:0 0 18px;width:18px;height:18px;min-width:18px;font-size:18px;line-height:1\}/);
  assert.match(html, /id="addTab-expense" onclick="setAddMode\('expense'\)"><span class="material-symbols-rounded" aria-hidden="true">payments<\/span>Expense/);
  assert.match(html, /id="addTab-income" onclick="setAddMode\('income'\)"><span class="material-symbols-rounded" aria-hidden="true">account_balance_wallet<\/span>Income/);
  assert.match(html, /id="addTab-transfer" onclick="setAddMode\('transfer'\)"><span class="material-symbols-rounded" aria-hidden="true">swap_horiz<\/span>Transfer/);
  assert.match(html, /function enhanceSelectDropdownIcons\(root=document\)/);
  assert.match(html, /wrapper\.insertAdjacentHTML\('beforeend',iconHtml\('keyboard_arrow_down'\)\)/);
  assert.match(html, /aria-label="Move \$\{safeText\(account\.name\)\} up">\$\{iconHtml\('keyboard_arrow_up'\)\}/);
  assert.match(html, /aria-label="Move \$\{safeText\(account\.name\)\} down">\$\{iconHtml\('keyboard_arrow_down'\)\}/);
  assert.doesNotMatch(html, /time-picker-chevron/);
  assert.match(html, /#v-add #expDrillDown\{min-width:0;padding-inline:14px\}/);
  assert.match(html, /#v-add #expBreadcrumb\{min-width:0;margin-inline:14px\}/);
  assert.match(html, /#v-add \.add-header-actions\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\);align-items:center;gap:10px;width:100%;min-width:0;max-width:100%;margin:0 0 10px\}/);
  assert.match(html, /#v-add \.add-shell,#v-add \.add-panel,#v-add #addFormPanel,#v-add #expDrillDown,#v-add #expForm,#v-add #expFormFields\{width:100%;min-width:0;max-width:100%\}/);
  assert.match(html, /id="openReminderSetupBtn" onclick="openReminderSetup\(\)"><span class="material-symbols-rounded" aria-hidden="true">calendar_month<\/span><span>Recurring<\/span>/);
  assert.match(html, /\.reminder-status-icon svg\{width:20px;height:20px;fill:currentColor;stroke:none\}/);
  assert.match(html, /class="dash-month-switch">[\s\S]*?aria-label="Previous month"><span class="material-symbols-rounded" aria-hidden="true">chevron_backward<\/span>[\s\S]*?aria-label="Next month"><span class="material-symbols-rounded" aria-hidden="true">chevron_forward<\/span>/);
  assert.match(html, /class="insights-month-switch reports-month-switch"[\s\S]*?aria-label="Previous month"><span class="material-symbols-rounded" aria-hidden="true">chevron_backward<\/span>[\s\S]*?aria-label="Next month"><span class="material-symbols-rounded" aria-hidden="true">chevron_forward<\/span>/);
  assert.match(html, /mn-inline-icon/);
  assert.match(serviceWorker, /"\.\/fonts\/icons\.js"/);
  assert.match(serviceWorker, /const FONT_CACHE = `\$\{VERSION\}-fonts`/);
});
