const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');

test('inline application scripts remain syntactically valid', () => {
  const inlineScripts = [...app.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes, body]) => !/\bsrc\s*=/.test(attributes) && !/type\s*=\s*["']application\/(?:json|ld\+json)/i.test(attributes) && body.trim());
  assert(inlineScripts.length > 0);
  inlineScripts.forEach(([, , body], index) => new vm.Script(body, { filename: `moneynest-inline-${index + 1}.js` }));
});

test('Home update action replaces the floating update banner', () => {
  const home = app.slice(app.indexOf('<div class="view on" id="v-dash">'), app.indexOf('<div class="view" id="v-groc">'));
  assert.match(home, /class="home-update-button" type="button" id="updateReloadBtn"[^>]*hidden/);
  assert(home.indexOf('id="updateReloadBtn"') < home.indexOf('onclick="openHeaderSearch()"'));
  assert.doesNotMatch(app, /id="updateBanner"/);
  const pwa = fs.readFileSync(require.resolve('../pwa.js'), 'utf8');
  assert.match(pwa, /if\(updateReloadBtn\) updateReloadBtn\.hidden=false/);
});

test('transaction amount colors are consistent while Home cashflow colors stay fixed', () => {
  assert.match(app, /--income:#168054/);
  assert.match(app, /--expense:#B3361B/);
  assert.match(app, /--transfer:#2457C5/);
  assert.match(app, /\.session-tx-amount\{\s*color:#B3361B/);
  assert.match(app, /\.session-tx-amount\.income\{\s*color:#168054/);
  assert.match(app, /\.session-tx-amount\.transfer\{\s*color:#2457C5/);
  assert.match(app, /const OWN_TRANSFER_STYLE=\{icon:'swap_horiz',color:'#2457C5',bg:'#E4ECFB'\}/);
  assert.match(app, /#v-dash \.hero-metric-card:first-child \.value\{color:#8FE0B8!important\}/);
  assert.match(app, /#v-dash \.hero-metric-card:nth-child\(2\) \.value\{color:#FFB4A2!important\}/);
});

test('Home Account Activity uses income green and expense red totals', () => {
  assert.match(app, /\.account-total:not\(\.credit\) strong\{color:#168054\}/);
  assert.match(app, /\.account-total\.credit strong\{color:#B3361B\}/);
});

test('Fruits is an Essentials grocery category and old paths normalize to it', () => {
  const treeStart = app.indexOf('const EXPENSE_TREE={');
  const treeEnd = app.indexOf('\nconst CATEGORY_ICONS=', treeStart);
  const tree = app.slice(treeStart, treeEnd);
  const food = tree.slice(tree.indexOf('"Food & Drinks"'), tree.indexOf('"Groceries"'));
  const groceries = tree.slice(tree.indexOf('"Groceries"'));
  assert.doesNotMatch(food, /"Fruits":/);
  assert.match(groceries, /"Fruits":\{icon:"nutrition",_grocery:true/);
  assert.match(app, /normalizedCategory==='Food & Drinks'&&normalizedSubcategory==='Fruits'\) return \{category:'Groceries',subcategory:'Fruits',leaf:null\}/);
  assert.match(app, /categoryLabels\[key\]\|\|categoryLabels\[legacyKey\]/);
});

test('Health replaces Medical with Hospital and adds Pharmacy and Lab Tests', () => {
  const healthStart = app.indexOf('"Health":{icon:"medical_services"');
  const healthEnd = app.indexOf('\n  "Home":', healthStart);
  const health = app.slice(healthStart, healthEnd);
  assert.match(health, /"Hospital":\{icon:"local_hospital"/);
  assert.match(health, /"Pharmacy":\{icon:"medication"/);
  assert.match(health, /"Lab Tests":\{icon:"biotech"/);
  assert.doesNotMatch(health, /"Medical":/);
  assert.match(app, /normalizedCategory==='Health'&&normalizedSubcategory==='Medical'\) return \{category:'Health',subcategory:'Hospital',leaf:null\}/);
  assert.match(app, /medication:'<rect/);
  assert.match(app, /biotech:'<path/);
  assert.match(app, /directions_walk:'<path/);
  assert.match(app, /if\(INLINE_MONEY_NEST_ICONS\[name\]\) return `<svg class="\$\{cls\} mn-inline-icon"/);
  assert.match(app, /\.mn-inline-icon\{width:1em;height:1em;fill:none;stroke:currentColor/);
});

test('Insurance is top-level, keeps Health and Life, adds Vehicle, and remaps legacy entries and budgets', () => {
  const treeStart = app.indexOf('const EXPENSE_TREE={');
  const treeEnd = app.indexOf('\nconst CATEGORY_ICONS=', treeStart);
  const tree = app.slice(treeStart, treeEnd);
  assert.match(tree, /"Insurance":\{icon:"health_and_safety",sub:\{[\s\S]*"Health":\{icon:"health_and_safety"[\s\S]*"Life":\{icon:"favorite"[\s\S]*"Vehicle":\{icon:"directions_car"/);
  assert.doesNotMatch(tree.slice(tree.indexOf('"Health":{icon:"medical_services"'), tree.indexOf('\n  "Home":')), /"Insurance":/);
  assert.match(app, /normalizedCategory==='Health'&&normalizedSubcategory==='Insurance'\) return \{category:'Insurance',subcategory:normalizedLeaf\|\|null,leaf:null\}/);
  assert.match(app, /normalizedParts\[0\]==='Health'&&normalizedParts\[1\]==='Insurance'\) normalizedParts\.splice\(0,2,'Insurance'\)/);
  assert.match(app, /\['Health>Insurance','Insurance'\],\['Health>Insurance>Health','Insurance>Health'\],\['Health>Insurance>Life','Insurance>Life'\]/);
});

test('Vehicle has Accessories, Tires, and Oil Change instead of Insurance', () => {
  const vehicleStart = app.indexOf('"Vehicle":{icon:"moped"');
  const vehicleEnd = app.indexOf('\n  }}', vehicleStart);
  const vehicle = app.slice(vehicleStart, vehicleEnd);
  assert.match(vehicle, /"Accessories":\{/);
  assert.match(vehicle, /"Tires":\{/);
  assert.match(vehicle, /"Oil Change":\{/);
  assert.doesNotMatch(vehicle, /"Insurance":\{/);
  assert.match(app, /tire_repair:'<circle cx="12" cy="12" r="8\.5"\/><circle cx="12" cy="12" r="3"\/>/);
  assert.match(app, /if\(INLINE_MONEY_NEST_ICONS\[name\]\) return `<svg class="\$\{cls\} mn-inline-icon"/);
});

test('Requested category and transport icons have offline SVG fallbacks', () => {
  const requestedIcons = ['mixture_med', 'countertops', 'luggage', 'apparel', 'watch', 'transportation', 'electric_rickshaw', 'two_wheeler', 'directions_bus', 'train', 'tram', 'directions_car'];
  for (const icon of requestedIcons) assert.match(app, new RegExp(`(^|\\n)\\s*${icon}:`));
  assert.match(app, /"Pharmacy":\{icon:"mixture_med"/);
  assert.match(app, /"Kitchen Items":\{icon:"countertops"/);
  assert.match(app, /"Bags":\{icon:"luggage"/);
  assert.match(app, /"Clothes":\{icon:"apparel"/);
  assert.match(app, /"Watches":\{icon:"watch"/);
  assert.match(app, /"Transport":\{icon:"transportation"/);
  assert.match(app, /"Bike":\{icon:"two_wheeler"[\s\S]*"Bus":\{icon:"directions_bus"[\s\S]*"Train":\{icon:"train"[\s\S]*"Metro":\{icon:"tram"[\s\S]*"Uber":\{icon:"directions_car"[\s\S]*"Auto":\{icon:"electric_rickshaw"/);
});

test('Add Entry quick-action row shows Category & Limits and Favourites on opposite sides', () => {
  assert.match(app, /class="add-favorites-row add-header-actions" id="addFavoritesRow"/);
  assert.match(app, /id="openAddCategoryLimits" onclick="openCategoriesManager\(\)"\><svg class="mn-inline-icon" viewBox="0 0 24 24"/);
  assert.match(app, /class="view-favorites-btn add-header-action" id="viewFavoritesBtn" onclick="openFavoritesList\(\)"\><svg class="mn-inline-icon" viewBox="0 0 24 24"/);
  assert.doesNotMatch(app, /\$\{iconHtml\('(tune|favorite)'\)\}/);
  assert.match(app, /#v-add \.add-header-actions\{display:flex;align-items:center;justify-content:space-between/);
  assert.match(app, /tune:'<path/);
  assert.match(app, /favorite:'<path/);
});

test('Category & Limits shortcut follows Favourites visibility in Expense mode only', () => {
  assert.match(app, /const showExpenseQuickActions=addMode==='expense'&&!l1&&!editingEntry&&!duplicatingEntry/);
  assert.match(app, /if\(categoryLimitsButton\) categoryLimitsButton\.hidden=!showExpenseQuickActions/);
  assert.match(app, /if\(favoritesButton\) favoritesButton\.hidden=!showExpenseQuickActions/);
  assert.match(app, /if\(quickActionsRow\) quickActionsRow\.hidden=!showExpenseQuickActions/);
});

test('Expense category and sub-category picker uses compact three-column tiles', () => {
  assert.match(app, /#v-add \.add-picker-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(app, /#v-add \.add-picker-tile\{display:flex;align-items:center;gap:6px;min-width:0;min-height:44px/);
  assert.match(app, /<div class="add-picker-grid">\s*\$\{getSortedCategoryEntries\(node,\[l1,l2\]\.filter\(Boolean\)\)\.map/);
  assert.match(app, /class="add-picker-tile" onclick="selectExpLevel\(\$\{level\},this\.dataset\.n\)"/);
});

test('Income categories and Transfer From/To use compact four-column option tiles', () => {
  assert.match(app, /#v-add \.f:has\(#ef_incomeCategory\) \.add-option-grid,#v-add \.f:has\(#ef_transferFrom\) \.add-option-grid,#v-add \.f:has\(#ef_transferTo\) \.add-option-grid\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(app, /#v-add \.f:has\(#ef_incomeCategory\) \.add-option-card,#v-add \.f:has\(#ef_transferFrom\) \.add-option-card,#v-add \.f:has\(#ef_transferTo\) \.add-option-card\{display:flex;flex-direction:row/);
  assert.match(app, /#v-add \.f:has\(#ef_incomeCategory\) \.add-option-card,#v-add \.f:has\(#ef_transferFrom\) \.add-option-card,#v-add \.f:has\(#ef_transferTo\) \.add-option-card\{min-height:42px;padding:5px 6px/);
  assert.match(app, /#v-add \.f:has\(#ef_incomeCategory\) \.add-option-text,#v-add \.f:has\(#ef_transferFrom\) \.add-option-text,#v-add \.f:has\(#ef_transferTo\) \.add-option-text,#v-add \.f:has\(#ef_direction\) \.add-option-text\{font-size:11px\}/);
  assert.match(app, /#v-add \.f:has\(#ef_direction\) \.add-option-card\{flex-direction:row;min-height:42px;padding:4px 10px;gap:6px;border-radius:999px;font-size:11px\}/);
  assert.match(app, /#v-add \.f:has\(#ef_direction\) \.add-option-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(app, /#v-add \.f:has\(#ef_direction\) \.add-option-card\{flex-direction:row;min-height:42px;padding:4px 10px;gap:6px/);
});

test('Person-transfer To choices show Cash, Bank Account, and Credit Card without UPI', () => {
  assert.match(app, /field==='transferTo'\?\['Cash','Account','Credit Card'\]/);
  assert.match(app, /field==='transferTo'&&opt==='Account'\?'Bank Account':opt/);
  assert.match(app, /#v-add \.f:has\(#ef_transferTo\) \.add-option-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/);
});

test('Vehicle Fuel renders liters and odometer in a shared two-column row', () => {
  assert.match(app, /#v-add \.add-field-pair\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(app, /if\(isVehicleFuel&&field==='liters'\) return `\$\{html\}<div class="add-field-pair">\$\{buildFieldHtml\('liters',meta\)\}\$\{buildFieldHtml\('odometer',meta\)\}<\/div>`/);
});

test('Gifts is a top-level expense category and legacy Lifestyle entries map to it', () => {
  const treeStart = app.indexOf('const EXPENSE_TREE={');
  const treeEnd = app.indexOf('\nconst CATEGORY_ICONS=', treeStart);
  const tree = app.slice(treeStart, treeEnd);
  assert.doesNotMatch(tree, /"Lifestyle":/);
  assert.match(tree, /"Gifts":\{icon:"redeem",fields/);
  assert.match(tree, /"Gifts":\{icon:"redeem",fields:\["amount","recipient","date","notes"\]\}/);
  assert.match(app, /normalizedCategory==='Lifestyle'&&normalizedSubcategory==='Gifts'\) return \{category:'Gifts',subcategory:null,leaf:null\}/);
  assert.match(app, /budgets\['Lifestyle>Gifts'\]/);
});

test('Shopping is a top-level category with requested subcategories and legacy mapping', () => {
  const treeStart = app.indexOf('const EXPENSE_TREE={');
  const treeEnd = app.indexOf('\nconst CATEGORY_ICONS=', treeStart);
  const tree = app.slice(treeStart, treeEnd);
  assert.doesNotMatch(tree, /"Lifestyle":/);
  const shopping = tree.slice(tree.indexOf('"Shopping":{icon:"shopping_bag",sub:{'));
  for (const name of ['Clothes','Alterations','Cosmetics','Shoes','Electronics','Jewellery','Bags','Watches']) assert.match(shopping, new RegExp(`"${name}":`));
  assert.match(app, /normalizedCategory==='Lifestyle'&&normalizedSubcategory==='Shopping'\) return \{category:'Shopping',subcategory:null,leaf:null\}/);
  assert.match(app, /\['Shopping','Lifestyle>Shopping'\]/);
});

test('Home expense category includes Bedding, Kitchen Items and Storage', () => {
  const homeStart = app.indexOf('"Home":{icon:"home"');
  const homeEnd = app.indexOf('\n  "Entertainment":', homeStart);
  const home = app.slice(homeStart, homeEnd);
  for (const name of ['Bedding','Kitchen Items','Storage']) assert.match(home, new RegExp(`"${name}":`));
  assert.match(app, /bed:'<path/);
  assert.match(app, /inventory_2:'<path/);
});

test('Home dashboard follows the mobile-first section order and keeps repeat-item data dynamic', () => {
  const home = app.slice(app.indexOf('<div class="view on" id="v-dash">'), app.indexOf('<div class="view" id="v-groc">'));
  const sections = ['class="dash-hero"', 'class="today-spent-strip"', 'class="home-actions"', 'class="account-summary"', 'id="homeReminderPanel"', 'class="card home-top-items-card"'];
  const offsets = sections.map(section => home.indexOf(section));
  assert(offsets.every(offset => offset >= 0));
  assert.deepEqual(offsets, [...offsets].sort((first, second) => first - second));
  assert.match(app, /\.home-header\{position:sticky;top:0/);
  assert.match(app, /#v-dash #dashBudgetRemaining,#v-dash #homePriceAlerts,#v-dash #catAlerts,#v-dash #accountSetupBanner[^}]*\{display:none!important\}/);
  assert.match(app, /#wrap>\.topbar\.home-header \.brand-row\{display:flex!important/);
  assert.match(app, /#v-dash \.dash-hero-top\{display:grid!important;grid-template-columns:minmax\(0,1fr\) 86px/);
  assert.match(app, /#v-dash \.hero-ring\{grid-column:2;grid-row:1;position:relative[^}]*overflow:hidden/);
  assert.match(app, /\.home-top-items-header h2\{[^}]*color:var\(--home-navy\)!important/);
  assert.match(home, /class="card home-reminders-card" id="homeReminderPanel"/);
  assert.match(home, /aria-hidden="true">calendar_month<\/span><\/span>Scheduled Reminders/);
  assert.match(app, /#v-dash \.home-reminders-card\{background:#E6E6FA/);
  assert.match(app, /#v-dash \.home-reminders-card>\.section-title\{background:#E6E6FA/);
  assert.match(app, /#v-dash \.home-reminders-card>\.section-title h2\{color:#102359\}/);
  assert.match(app, /#v-dash \.home-reminders-card \.reminder-row-actions button\{white-space:nowrap/);
  assert.match(app, /const homeActions=!allowDelete&&controls/);
  const reminderRenderer = app.slice(app.indexOf('function renderReminders(){'), app.indexOf('\nfunction saveFavorite', app.indexOf('function renderReminders(){')));
  assert.match(reminderRenderer, /const homeDue=sorted\.slice\(0,3\)/);
  const actions = home.slice(home.indexOf('class="home-actions"'), home.indexOf('class="home-top-items-card"'));
  assert(actions.indexOf('Add Income') < actions.indexOf('Add Expense'));
  assert(actions.indexOf('Add Expense') < actions.indexOf('Transfer'));
  assert.match(app, /filter\(item=>item\.count>=2\)[\s\S]*?slice\(0,5\)/);
  assert.match(app, /top-item-count">×\$\{c\}/);
});

test('requested font families are local, role-assigned and precached offline', () => {
  const serviceWorker = fs.readFileSync(require.resolve('../service-worker.js'), 'utf8');
  for (const file of ['Alata-Regular.ttf', 'InstrumentSans-Variable.ttf', 'SplineSansMono-Variable.ttf']) {
    assert(fs.existsSync(require.resolve(`../fonts/${file}`)), `${file} should be bundled`);
    assert(serviceWorker.includes(`./fonts/${file}`), `${file} should be precached`);
  }
  assert.match(app, /h1,\.wl-name,\.brand-lockup strong,\.hello-title,\.dash-balance-value[^}]*font-family:Alata/);
  assert.match(app, /font-family:'Instrument Sans',Inter,system-ui,sans-serif/);
  assert.match(app, /#appVersionText,.mono-value\{font-family:'Spline Sans Mono'/);
  assert.doesNotMatch(app, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
});

test('MoneyNest palette covers requested card headers, tabs, metrics, alerts and Add nav', () => {
  assert.match(app, /--primary:#102359;--primary-strong:#102359;--green:#168054;--income:#168054;--expense:#B3361B;--gold:#E3A317/);
  assert.match(app, /#v-hist \.insights-card:not\(\.csv-export-card\)>\.insights-card-head[^}]*background:#EEF1F8!important/);
  assert.match(app, /#reportsOverviewPanel \.insights-card-head \.insights-card-title::before\{content:none\}/);
  assert.match(app, /\.seg button\.on,\.stab\.on,\.insights-tabchip\.active[^}]*background:#102359!important/);
  assert.match(app, /\.nav \.add-btn \.nav-icon\{background:#E3A317!important;color:#102359!important\}/);
  assert.match(app, /\.grocery-alert-card,\.home-price-alerts[^}]*background:#FBF0D2!important/);
});

test('Reports Overview starts with the budget gauge and contains just the five reference cards', () => {
  const overview = app.slice(app.indexOf('<div id="reportsOverviewPanel">'), app.indexOf('id="reportsCategoriesPanel"'));
  const titles = [...overview.matchAll(/class="insights-card-title">([^<]+)</g)].map(match => match[1]);
  assert.deepEqual(titles, ['This Month Overview', 'Income vs expense · 6 months', 'Net worth · 12 months', 'Recent Transactions', 'Spending by Person']);
  assert.equal(app.split('id="insBudgetGauge"').length, 2);
});

test('account balance render paths catch failures and offer a backup-first repair action', () => {
  assert.match(app, /function renderAccountsManager\(\)[\s\S]*?try\{balances=window\.MoneyNestAccounts\.accountBalances[\s\S]*?catch\(error\)\{balances=\{\};showAccountRepairNotice\(\);\}/);
  assert.match(app, /function repairUnknownAccounts\(\)[\s\S]*?keepOriginalDataCopy\(\)[\s\S]*?account-unspecified[\s\S]*?saveLocal\(\)/);
  assert.match(app, /Some entries point to an unknown account/);
});

test('transfer issues are surfaced in Settings and person direction stays explicit', () => {
  assert.match(app, /id="transferReviewPanel"/);
  assert.match(app, /function renderTransferReviews\(\)[\s\S]*?needsDirectionReview[\s\S]*?startEdit\('.*?'\,'transfer'\)/);
  assert.match(app, /Choose whether this transfer was sent or received/);
  assert.match(app, /setFormValue\('direction',record\.direction\|\|''\)/);
});

test('reports cap category changes and startup announces preserved total mismatches', () => {
  assert.match(app, /categoryChangePercent\(item\.value,item\.prevValue\)/);
  assert.match(app, /Math\.abs\(rawChange\)>999\?'\>999'/);
  assert.match(app, /__moneynestTotalMismatches\?\.length[\s\S]*?Totals were preserved/);
});

test('restore warning lists the full set of replaced data', () => {
  const restore = fs.readFileSync(require.resolve('../backup-restore.js'), 'utf8');
  assert.match(restore, /replace all current MoneyNest transactions, accounts, grocery items, budgets, reminders, and favourites/);
});

test('README names current backup location, categories, recurring behavior and modules', () => {
  const readme = fs.readFileSync(require.resolve('../README.md'), 'utf8');
  assert.match(readme, /Open \*\*Settings\*\*/);
  assert.match(readme, /\nEssentials\n/);
  assert.match(readme, /Mark paid[\s\S]*?Confirm[\s\S]*?creates the transaction/);
  for (const file of ['reminder-utils.js', 'report-utils.js', 'grocery-catalog.js']) assert(readme.includes(file));
  assert.doesNotMatch(readme, /Open \*\*More\*\*/);
});

test('Transport includes Bike, Bus, Train, Metro, Uber and Auto', () => {
  const transportStart = app.indexOf('"Transport":{icon:"commute"');
  const transportEnd = app.indexOf('\n  "Vehicle":', transportStart);
  const transport = app.slice(transportStart, transportEnd);
  for (const name of ['Bike','Bus','Train','Metro','Uber','Auto']) assert.match(transport, new RegExp(`"${name}":`));
  assert.match(transport, /"Travel":/);
});

test('Others has no subcategories and legacy paths normalize to Others', () => {
  assert.match(app, /"Others":\{icon:"more_horiz",fields:\["customName","amount","date","notes"\]\}/);
  assert.match(app, /normalizedParts\[0\]==='Others'&&\['Custom','Misc'\]\.includes\(normalizedParts\[1\]\)\) normalizedParts\.splice\(1\)/);
  assert.match(app, /Others>Custom/);
  assert.match(app, /Others>Misc/);
});

test('Lifestyle and Gadgets are removed and old Gadgets entries map to Others', () => {
  const treeStart = app.indexOf('const EXPENSE_TREE={');
  const treeEnd = app.indexOf('\nconst CATEGORY_ICONS=', treeStart);
  const tree = app.slice(treeStart, treeEnd);
  assert.doesNotMatch(tree, /"Lifestyle":/);
  assert.doesNotMatch(tree, /"Gadgets":/);
  assert.doesNotMatch(app, /Gadgets:/);
  assert.match(app, /normalizedCategory==='Gadgets'\|\|normalizedCategory==='Lifestyle'&&normalizedSubcategory==='Gadgets'\) return \{category:'Others',subcategory:null,leaf:null\}/);
  assert.match(app, /budgets\['Lifestyle>Gadgets'\]/);
});
