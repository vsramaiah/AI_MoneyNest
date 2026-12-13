const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync(require.resolve('../moneynest-app.html'), 'utf8');
const icons = require('../fonts/icons.js');

test('inline application scripts remain syntactically valid', () => {
  const inlineScripts = [...app.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes, body]) => !/\bsrc\s*=/.test(attributes) && !/type\s*=\s*["']application\/(?:json|ld\+json)/i.test(attributes) && body.trim());
  assert(inlineScripts.length > 0);
  inlineScripts.forEach(([, , body], index) => new vm.Script(body, { filename: `moneynest-inline-${index + 1}.js` }));
});

test('Expense category Back moves up one picker level at a time', () => {
  const source = app.match(/function changeEntryCategory\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(source);
  const runBack = state => {
    let captured = false;
    let rendered = false;
    const elements = { expForm: { style: {} }, expTotal: { textContent: '' } };
    const context = {
      addMode: 'expense',
      expState: { ...state },
      editingDraft: null,
      captureEditingDraft() { captured = true; },
      toast() {},
      document: { getElementById(id) { return elements[id]; } },
      renderExpDrillDown() { rendered = true; }
    };
    vm.runInNewContext(`${source}\nchangeEntryCategory();`, context);
    return { state: context.expState, captured, rendered, formDisplay: elements.expForm.style.display };
  };
  assert.deepEqual(runBack({ l1: 'Food', l2: 'Fruits', l3: 'Apple' }), {
    state: { l1: 'Food', l2: 'Fruits', l3: null }, captured: true, rendered: true, formDisplay: 'none'
  });
  assert.deepEqual(runBack({ l1: 'Bills', l2: 'Electricity', l3: null }), {
    state: { l1: 'Bills', l2: null, l3: null }, captured: true, rendered: true, formDisplay: 'none'
  });
  assert.deepEqual(runBack({ l1: 'Bills', l2: null, l3: null }), {
    state: { l1: null, l2: null, l3: null }, captured: true, rendered: true, formDisplay: 'none'
  });
});

test('month navigation synchronizes Home, Reports, Past Sessions, and Calendar View', () => {
  const functionNames = ['setAppMonth', 'shiftBudgetMonth', 'shiftSessionMonth', 'shiftCalendarMonth'];
  const functions = functionNames.map(name => {
    const source = app.match(new RegExp(`function ${name}\\([^)]*\\)\\{[\\s\\S]*?\\n\\}`))?.[0];
    assert.ok(source, `${name} is defined`);
    return source;
  }).join('\n');

  for (const [handler, delta, expectedYear, expectedMonth] of [
    ['shiftBudgetMonth', -1, 2026, 10],
    ['shiftSessionMonth', 1, 2027, 0],
    ['shiftCalendarMonth', -1, 2026, 10]
  ]) {
    const rendered = [];
    const context = {
      budgetCursor: new Date(2026, 11, 1),
      sessionCursor: new Date(2026, 11, 1),
      calCursor: new Date(2026, 11, 1),
      sessionDateFilter: null,
      selectedCalendarDate: new Date(2026, 11, 9),
      renderDash() { rendered.push('home'); },
      renderHist() { rendered.push('reports'); },
      renderSessions() { rendered.push('sessions'); },
      renderCalendarView() { rendered.push('calendar'); }
    };
    vm.runInNewContext(`${functions}\n${handler}(${delta});`, context);
    for (const cursor of [context.budgetCursor, context.sessionCursor, context.calCursor]) {
      assert.equal(cursor.getFullYear(), expectedYear);
      assert.equal(cursor.getMonth(), expectedMonth);
    }
    assert.equal(context.selectedCalendarDate, null);
    assert.deepEqual(rendered, ['home', 'reports', 'sessions', 'calendar']);
  }
});

test('Calendar View date taps open Past Sessions filtered to that day', () => {
  const source = app.match(/function selectCalendarDate\([^)]*\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(source);
  let selectedTab = null;
  let monthSet = null;
  let scrollOptions = null;
  const controls = {
    txSearch: { value: 'old search' },
    txFilter: { value: 'expense' },
    txAccountFilter: { value: 'account-1' },
    txPaidByFilter: { value: 'payer-1' },
    'sub-sess': { scrollIntoView(options) { scrollOptions = options; } }
  };
  const context = {
    selectedCalendarDate: null,
    sessionDateFilter: null,
    sessionCategoryFilter: { key: 'Food', label: 'Food', mode: 'Expense' },
    setAppMonth(month) { monthSet = month; },
    showSubTab(id) { selectedTab = id; },
    document: { getElementById(id) { return controls[id] || null; } }
  };
  vm.runInNewContext(`${source}\nselectCalendarDate(2026, 11, 9);`, context);
  assert.equal(context.selectedCalendarDate.getFullYear(), 2026);
  assert.equal(context.selectedCalendarDate.getMonth(), 11);
  assert.equal(context.selectedCalendarDate.getDate(), 9);
  assert.equal(context.sessionDateFilter.getDate(), 9);
  assert.equal(context.sessionCategoryFilter, null);
  assert.equal(monthSet.getFullYear(), 2026);
  assert.equal(monthSet.getMonth(), 11);
  assert.equal(selectedTab, 'sess');
  assert.equal(controls.txSearch.value, '');
  assert.equal(controls.txFilter.value, 'all');
  assert.equal(controls.txAccountFilter.value, '');
  assert.equal(controls.txPaidByFilter.value, '');
  assert.equal(scrollOptions.behavior, 'smooth');
  assert.equal(scrollOptions.block, 'start');
});

test('Past Sessions applies and clears the selected calendar-day filter', () => {
  const renderer = app.match(/function renderSessions\(\)\{[\s\S]*?\n\}/)?.[0];
  const clear = app.match(/function clearSessionDateFilter\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(renderer);
  assert.ok(clear);
  assert.match(renderer, /sessionDateFilter&&\(safeTime\(entry\.datetime\)===null\|\|!sameDay\(new Date\(entry\.datetime\),sessionDateFilter\)\)/);
  assert.match(renderer, /clearSessionDateFilter\(\)/);
  assert.match(clear, /sessionDateFilter=null;\s*selectedCalendarDate=null;\s*renderSessions\(\);\s*renderCalendarView\(\)/);
  assert.match(app, /let histSF='All',insightCategoryFilter=null,sessionCategoryFilter=null,sessionDateFilter=null/);
});

test('Past Sessions Clear date resets the shared date selection', () => {
  const clearSessions = app.match(/function clearSessionDateFilter\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(clearSessions);
  let sessionRenders = 0;
  let calendarRenders = 0;
  const context = {
    selectedCalendarDate: new Date(2026, 11, 9),
    sessionDateFilter: new Date(2026, 11, 9),
    renderSessions() { sessionRenders += 1; },
    renderCalendarView() { calendarRenders += 1; }
  };
  vm.runInNewContext(`${clearSessions}\nclearSessionDateFilter();`, context);
  assert.equal(context.selectedCalendarDate, null);
  assert.equal(context.sessionDateFilter, null);
  assert.equal(sessionRenders, 1);
  assert.equal(calendarRenders, 1);
});

test('Calendar View Delete Month removes every transaction type only for the selected month', async () => {
  const deletePredicate = app.match(/async function deleteEntriesForPredicate\([^)]*\)\{[\s\S]*?\n\}/)?.[0];
  const deleteMonth = app.match(/async function deleteCalendarMonth\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(deletePredicate);
  assert.ok(deleteMonth);
  const entry = datetime => ({ id: datetime, datetime });
  const context = {
    calCursor: new Date(2026, 11, 1),
    selectedCalendarDate: new Date(2026, 11, 9),
    editingEntry: null,
    purchases: [entry('2026-12-04T12:00:00'), entry('2027-01-02T12:00:00')],
    expenses: [entry('2026-12-05T12:00:00'), entry('2027-01-03T12:00:00')],
    incomes: [entry('2026-12-06T12:00:00'), entry('2027-01-04T12:00:00')],
    transfers: [entry('2026-12-07T12:00:00'), entry('2027-01-05T12:00:00')],
    safeTime(value) { const time = new Date(value).getTime(); return Number.isFinite(time) ? time : null; },
    confirm() { return true; },
    persistLocalChange() { return true; },
    renderCalendarView() {},
    renderDash() {},
    renderHist() {},
    renderSessions() {},
    _buildPriceCache() {},
    updateHdr() {},
    toast() {}
  };
  await vm.runInNewContext(`${deletePredicate}\n${deleteMonth}\ndeleteCalendarMonth();`, context);
  for (const [type, expectedDate] of Object.entries({
    purchases: '2027-01-02T12:00:00',
    expenses: '2027-01-03T12:00:00',
    incomes: '2027-01-04T12:00:00',
    transfers: '2027-01-05T12:00:00'
  })) {
    assert.deepEqual(context[type].map(record => record.datetime), [expectedDate]);
  }
  assert.equal(context.selectedCalendarDate, null);
});

test('Calendar date taps route to Past Sessions without rendering transaction details in Calendar View', () => {
  const calendarRenderer = app.match(/function renderCalendarView\(\)\{[\s\S]*?\n\}/)?.[0];
  const dateSelection = app.match(/function selectCalendarDate\([^)]*\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(calendarRenderer);
  assert.ok(dateSelection);
  assert.match(calendarRenderer, /grid\.addEventListener\('click'/);
  assert.match(calendarRenderer, /data-calendar-date=/);
  assert.doesNotMatch(calendarRenderer, /onclick="selectCalendarDate/);
  assert.match(dateSelection, /sessionDateFilter=new Date\(selectedCalendarDate\)/);
  assert.match(dateSelection, /showSubTab\('sess'\)/);
  assert.doesNotMatch(app, /id="calendarDayPanel"|function renderCalendarDayTransactions\(/);
});

test('Calendar View highlights the selected day and only shows Delete Day while selected', () => {
  const calendarRenderer = app.match(/function renderCalendarView\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(calendarRenderer);
  assert.match(app, /id="calendarDeleteDayBtn" onclick="deleteCalendarDay\(\)" hidden>Delete Day/);
  assert.match(calendarRenderer, /deleteDayButton\.hidden=!hasSelectedCalendarDate/);
  assert.match(calendarRenderer, /class="calendar-cell\$\{selected\?' selected':''\}"/);
  assert.match(calendarRenderer, /class="calendar-day\$\{isToday\?' today':''\}\$\{selected\?' selected':''\}"/);
  assert.match(app, /\.calendar-cell\.selected\{border-color:#102359;background:#ECEEF6;box-shadow:inset 0 0 0 1px #102359\}/);
  assert.match(app, /#v-list #sub-cal \.calendar-day\.today,#v-list #sub-cal \.calendar-day\.selected\{[^}]*background:var\(--primary\);color:var\(--surface\)/);
});

test('Calendar View Delete Day removes all selected-day transaction types and clears the filter', async () => {
  const sameDay = app.match(/function sameDay\([^)]*\)\{[\s\S]*?\n\}/)?.[0];
  const deletePredicate = app.match(/async function deleteEntriesForPredicate\([^)]*\)\{[\s\S]*?\n\}/)?.[0];
  const deleteDay = app.match(/async function deleteCalendarDay\(\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(sameDay);
  assert.ok(deletePredicate);
  assert.ok(deleteDay);
  const entry = datetime => ({ id: datetime, datetime });
  const context = {
    selectedCalendarDate: new Date(2026, 11, 9),
    sessionDateFilter: new Date(2026, 11, 9),
    editingEntry: null,
    purchases: [entry('2026-12-09T12:00:00'), entry('2026-12-10T12:00:00')],
    expenses: [entry('2026-12-09T13:00:00'), entry('2026-12-10T13:00:00')],
    incomes: [entry('2026-12-09T14:00:00'), entry('2026-12-10T14:00:00')],
    transfers: [entry('2026-12-09T15:00:00'), entry('2026-12-10T15:00:00')],
    safeTime(value) { const time = new Date(value).getTime(); return Number.isFinite(time) ? time : null; },
    confirm() { return true; },
    persistLocalChange() { return true; },
    renderDash() {},
    renderHist() {},
    renderSessions() {},
    renderCalendarView() {},
    _buildPriceCache() {},
    updateHdr() {},
    toast() {}
  };
  await vm.runInNewContext(`${sameDay}\n${deletePredicate}\n${deleteDay}\ndeleteCalendarDay();`, context);
  for (const type of ['purchases', 'expenses', 'incomes', 'transfers']) {
    assert.deepEqual(context[type].map(record => record.datetime), [`2026-12-10T${type === 'purchases' ? '12' : type === 'expenses' ? '13' : type === 'incomes' ? '14' : '15'}:00:00`]);
  }
  assert.equal(context.selectedCalendarDate, null);
  assert.equal(context.sessionDateFilter, null);
});

test('Home update action replaces the floating update banner', () => {
  const headerActions = app.slice(app.indexOf('<div class="topbar-actions">'), app.indexOf('</div>', app.indexOf('<div class="topbar-actions">')));
  assert.match(headerActions, /class="home-update-button" type="button" id="updateReloadBtn"[^>]*hidden/);
  assert(headerActions.indexOf('id="updateReloadBtn"') < headerActions.indexOf('onclick="openHeaderSearch()"'));
  assert.doesNotMatch(app, /id="updateBanner"/);
  assert.match(app, /\.home-update-button svg\{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1\.5/);
  const pwa = fs.readFileSync(require.resolve('../pwa.js'), 'utf8');
  assert.match(pwa, /if\(updateReloadBtn\) updateReloadBtn\.hidden=false/);
});

test('transaction amount colors are consistent while Home cashflow colors stay fixed', () => {
  assert.match(app, /--income:#006D39/);
  assert.match(app, /--expense:#B3361B/);
  assert.match(app, /--transfer:#2457C5/);
  assert.match(app, /\.session-tx-amount\{\s*color:#B3361B/);
  assert.match(app, /\.session-tx-amount\.income\{\s*color:#006D39/);
  assert.match(app, /\.session-tx-amount\.transfer\{\s*color:#2457C5/);
  assert.match(app, /const OWN_TRANSFER_STYLE=\{icon:'swap_horiz',color:'#2457C5',bg:'#E4ECFB'\}/);
  assert.match(app, /#v-dash \.hero-metric-card:first-child \.value\{color:#8FE0B8!important\}/);
  assert.match(app, /#v-dash \.hero-metric-card:nth-child\(2\) \.value\{color:#FFB4A2!important\}/);
});

test('Home Account Activity uses income green and expense red totals', () => {
  assert.match(app, /\.account-total:not\(\.credit\) strong\{color:#006D39\}/);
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
  assert.match(health, /"Pharmacy":\{icon:"mixture_med"/);
  assert.match(health, /"Lab Tests":\{icon:"biotech"/);
  assert.doesNotMatch(health, /"Medical":/);
  assert.match(app, /normalizedCategory==='Health'&&normalizedSubcategory==='Medical'\) return \{category:'Health',subcategory:'Hospital',leaf:null\}/);
  for (const name of ['medication','biotech','directions_walk']) assert.ok(icons.materialSvgPaths[name], `Missing ${name} SVG mapping`);
  assert.match(app, /function iconHtml\(name,filled=false,extraClass=''\)[\s\S]*?materialSvgPaths\[name\]/);
  assert.match(app, /\.mn-inline-icon\{width:1em;height:1em;fill:currentColor;stroke:none/);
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
  assert.ok(icons.materialSvgPaths.tire_repair);
  assert.match(app, /function iconHtml\(name,filled=false,extraClass=''\)[\s\S]*?materialSvgPaths\[name\]/);
});

test('Requested category and transport icons have offline SVG fallbacks', () => {
  const requestedIcons = ['mixture_med', 'countertops', 'luggage', 'apparel', 'watch', 'transportation', 'electric_rickshaw', 'two_wheeler', 'directions_bus', 'train', 'tram', 'directions_car'];
  for (const icon of requestedIcons) assert.ok(icons.materialSvgPaths[icon]||icons.materialSymbolNames.includes(icon), `Missing registered icon ${icon}`);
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
  assert.match(app, /id="openAddCategoryLimits" onclick="openCategoriesManager\(\)"><span class="material-symbols-rounded" aria-hidden="true">tune<\/span>/);
  assert.match(app, /class="view-favorites-btn add-header-action" id="viewFavoritesBtn" onclick="openFavoritesList\(\)"><span class="material-symbols-rounded" aria-hidden="true">favorite<\/span>/);
  assert.doesNotMatch(app, /\$\{iconHtml\('(tune|favorite)'\)\}/);
  assert.match(app, /#v-add \.add-header-actions\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.ok(icons.materialSymbolNames.includes('tune'));
  assert.ok(icons.materialSymbolNames.includes('favorite'));
});

test('Category & Limits shortcut follows Favourites visibility in Expense mode only', () => {
  assert.match(app, /const showExpenseQuickActions=addMode==='expense'&&!l1&&!editingEntry&&!duplicatingEntry/);
  assert.match(app, /if\(categoryLimitsButton\) categoryLimitsButton\.hidden=!showExpenseQuickActions/);
  assert.match(app, /if\(favoritesButton\) favoritesButton\.hidden=!showExpenseQuickActions/);
  assert.match(app, /if\(quickActionsRow\) quickActionsRow\.hidden=!showExpenseQuickActions/);
});

test('Categories & Limits groups are collapsed by default and expand on demand', () => {
  assert.match(app, /class="category-editor-identity" aria-expanded="false" aria-controls="categoryBody_\$\{catId\}"/);
  assert.match(app, /id="categoryBody_\$\{catId\}" hidden>/);
  assert.match(app, /const expanded=button\.getAttribute\('aria-expanded'\)!=='true';[\s\S]*body\.hidden=!expanded/);
});

test('currency inputs across the app use the Home hero amount font', () => {
  assert.match(app, /#wrap input\[data-money-input\],#wrap \.category-manager-limit input\{font-family:Alata,'Instrument Sans',sans-serif!important;font-variant-numeric:tabular-nums/);
  assert.match(app, /\.category-manager-limit input\{[^}]*font:500 12px Alata,'Instrument Sans',sans-serif/);
});

test('Export CSV date popovers align From and To calendars independently', () => {
  assert.match(app, /#v-ins #csvExportEndPicker\{left:auto;right:0\}/);
  assert.doesNotMatch(app, /\.csv-export-date-picker:last-child \.date-picker-popover\{left:auto;right:0\}/);
  assert.match(app, /function positionDatePickerInViewport\(trigger,picker\)/);
  assert.match(app, /positionDatePickerInViewport\(document\.getElementById\('datePickerTrigger'\),picker\)/);
  assert.match(app, /positionDatePickerInViewport\(document\.getElementById\('reminderDatePickerTrigger'\),picker\)/);
  assert.match(app, /positionDatePickerInViewport\(document\.getElementById\(`csvExport\$\{which==='start'\?'Start':'End'\}Trigger`\),picker\)/);
});

test('all date picker month headers use consistent uppercase styling', () => {
  assert.match(app, /\.date-picker-head>strong\{[^}]*text-transform:uppercase/);
});

test('colored icon badges share the app squircle shape', () => {
  assert.match(app, /#wrap :is\(\.icon-badge,\.tool-icon,\.banner-icon[\s\S]*?\.qicon\),#setup :is\(\.wl-btn-icon,\.wl-point-icon\)\{border-radius:28%!important\}/);
});

test('About brand mark alone has a subtle outline border', () => {
  assert.match(app, /\.settings-about-brand\{[^}]*border:1px solid #D5D4CE/);
});

test('VISIRA footer heart uses the centralized filled SVG icon', () => {
  assert.match(app, /data-icon="favorite_filled"/);
  const icons = fs.readFileSync(require.resolve('../fonts/icons.js'), 'utf8');
  assert.match(icons, /favorite_filled:\s*'<path[^']+\/>',/);
});

test('Settings scheduled reminders use divided rows and a four-action strip', () => {
  assert.match(app, /class="reminder-scheduled-card"><div class="reminder-saved-head"/);
  assert.match(app, /settings-reminder-actions\{display:grid;grid-template-columns:1\.3fr 1fr 1fr 1fr;height:40px/);
  assert.match(app, /settings-reminder-actions"><button type="button" class="mark-paid"/);
  assert.match(app, /class="skip-reminder" onclick="skipRecurringReminder/);
  assert.match(app, /class="edit-reminder" onclick="editReminder/);
  assert.match(app, /class="delete-reminder" onclick="deleteReminder/);
});

test('Settings reminder action cells have a visible bottom border', () => {
  assert.match(app, /\.settings-reminder-actions button\{[^}]*border-bottom:1px solid #D5D4CE/);
});

test('Saved account actions use a divided edge-to-edge footer strip', () => {
  assert.match(app, /\.account-manage-actions\{grid-column:1\/-1;display:grid;grid-template-columns:1\.2fr 1\.2fr \.8fr \.8fr/);
  assert.match(app, /\.account-manage-actions button\{[^}]*height:40px[^}]*border-bottom:1px solid #D5D4CE/);
  assert.match(app, /\.account-manage-actions button\+button\{border-left:1px solid #D5D4CE\}/);
  assert.match(app, /\.account-manage-actions button\{[^}]*border-radius:0!important/);
  assert.match(app, /\.account-manage-actions button\.rbtn\{min-height:40px;border-radius:0!important/);
});

test('Saved Accounts heading uses the same tinted divided card header as reminders', () => {
  assert.match(app, /\.accounts-saved-card\{[^}]*border:1px solid #D5D4CE;border-radius:20px/);
  assert.match(app, /\.accounts-saved-head\{[^}]*padding:10px 14px;border:0;background:rgba\(242,240,235,\.4\)/);
  assert.match(app, /class="accounts-saved-card"><div class="accounts-saved-head"/);
});

test('Saved Accounts show the opening balance instead of the current balance', () => {
  assert.match(app, /const openingBalance=Number\.isSafeInteger\(account\.openingPaise\)\?account\.openingPaise:0/);
  assert.match(app, /class="account-manage-balance\$\{openingBalance<0\?' negative':''\}"\>\$\{fmt\(openingBalance\)\}/);
  assert.doesNotMatch(app, /account-manage-opening/);
});

test('Saved Accounts deletion uses the MoneyNest confirmation dialog', () => {
  assert.match(app, /id="accountDeleteConfirmModal"[\s\S]*?role="dialog" aria-modal="true"[\s\S]*?Delete account\?[\s\S]*?data-account-delete-choice="cancel"[\s\S]*?data-account-delete-choice="delete"/);
  const start = app.indexOf('let accountDeleteChoiceResolver=null;');
  const end = app.indexOf('function renderDash(', start);
  const accountDelete = app.slice(start, end);
  assert.match(accountDelete, /async function deleteAccount\(id\)/);
  assert.match(accountDelete, /requestAccountDeleteChoice\(\)/);
  assert.doesNotMatch(accountDelete, /confirm\(/);
});

test('Backup & Restore header icon is centered without inline baseline offset', () => {
  assert.match(app, /\.backup-section-header-badge\{[^}]*display:grid;place-items:center/);
  assert.match(app, /\.backup-section-header-badge \.material-symbols-rounded\{display:block;font-size:18px;line-height:1\}/);
});

test('Clear Local Data uses the branded backup-first confirmation dialog', () => {
  assert.match(app, /id="clearDataConfirmModal"[\s\S]*?role="dialog" aria-modal="true"[\s\S]*?Clear local data\?[\s\S]*?data-clear-choice="cancel"[\s\S]*?data-clear-choice="clear"[\s\S]*?data-clear-choice="backup"[^>]*>Back up &amp; Clear/);
  const reset = app.slice(app.indexOf('async function resetApp()'), app.indexOf('const ORIGINAL_DATA_KEYS', app.indexOf('async function resetApp()')));
  assert.match(reset, /requestClearDataChoice\(\)/);
  assert.match(reset, /choice==='backup'&&!await downloadBackupFile\(\{silent:true\}\)/);
  assert.doesNotMatch(reset, /confirm\(/);
});

test('Clear Local Data backs up before clearing when that action is selected', async () => {
  const start = app.indexOf('async function resetApp()');
  const end = app.indexOf('const ORIGINAL_DATA_KEYS', start);
  const events = [];
  const context = {
    DEFAULT_PAYER_KEY: 'default-payer',
    LAST_BACKUP_AT_KEY: 'backup-time',
    ONBOARDED_KEY: 'onboarded',
    requestClearDataChoice: async () => 'backup',
    downloadBackupFile: async options => { events.push(['backup', options.silent]); return true; },
    clearBackupDirectoryHandle: async () => events.push('clear-folder'),
    localStorage: { removeItem: key => events.push(['remove', key]) },
    location: { reload: () => events.push('reload') },
    console
  };
  vm.runInNewContext(app.slice(start, end), context);
  await context.resetApp();
  assert.deepEqual(events.slice(0, 2), [['backup', true], 'clear-folder']);
  assert.equal(events.at(-1), 'reload');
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

test('Person-transfer To choices show Cash, Account, and Credit Card without UPI', () => {
  assert.match(app, /field==='transferTo'\?\['Cash','Account','Credit Card'\]/);
  assert.match(app, /const optionLabel=opt/);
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
  assert.match(app, /\['Gifts','Lifestyle>Gifts'\]/);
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
  assert.ok(icons.materialSvgPaths.bed);
  assert.ok(icons.materialSvgPaths.inventory_2||icons.materialSymbolNames.includes('inventory_2'));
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
  assert.match(home, /class="home-section-icon"><span class="material-symbols-rounded" aria-hidden="true">notifications_active<\/span><\/span>Scheduled Reminders/);
  assert.match(app, /#v-dash \.home-reminders-card\{background:#fff;border-color:#D5D4CE\}/);
  assert.match(app, /#v-dash \.home-reminders-card>\.section-title\{background:#EEF1F8/);
  assert.match(app, /#v-dash \.home-reminders-card>\.section-title h2\{color:#102359\}/);
  assert.match(app, /#v-dash \.home-reminder-actions\{grid-column:1\/-1;display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(app, /#v-dash \.home-reminder-actions button\{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:0;height:40px;padding:0 5px;border:0;border-bottom:1px solid #D5D4CE;border-radius:0;background:#fff;color:#102359/);
  assert.match(app, /#v-dash \.home-reminder-row\{grid-template-columns:36px minmax\(0,1fr\) auto;align-items:center/);
  assert.match(app, /#v-dash \.home-reminder-date\{overflow:hidden;color:#5B6577/);
  assert.match(app, /#v-dash \.home-reminder-summary\{display:flex;flex:0 0 auto;flex-direction:column;align-items:flex-end/);
  assert.match(app, /#v-dash \.home-reminder-actions button:first-child\{background:#E8F5EE;color:#005229\}/);
  const reminderRenderer = app.slice(app.indexOf('function renderReminders(){'), app.indexOf('\nfunction saveFavorite', app.indexOf('function renderReminders(){')));
  assert.match(reminderRenderer, /const homeDue=sorted\.slice\(0,3\)/);
  assert.match(reminderRenderer, /markReminderPaid\('\$\{reminder\.id\}'\)[\s\S]*skipRecurringReminder\('\$\{reminder\.id\}'\)[\s\S]*Skip/);
  assert.match(reminderRenderer, /class="home-reminder-heading"[\s\S]*class="home-reminder-date"[\s\S]*class="home-reminder-summary">\$\{Number\.isSafeInteger\(reminder\.amountPaise\)[\s\S]*class="reminder-status-pill[\s\S]*class="home-reminder-actions"/);
  const actions = home.slice(home.indexOf('class="home-actions"'), home.indexOf('class="home-top-items-card"'));
  assert(actions.indexOf('Add Income') < actions.indexOf('Add Expense'));
  assert(actions.indexOf('Add Expense') < actions.indexOf('Transfer'));
  assert.match(app, /filter\(item=>item\.count>=2\)[\s\S]*?slice\(0,5\)/);
  assert.match(app, /top-item-count">×\$\{c\}/);
});

test('account editing uses the inline form instead of browser prompts', () => {
  const editor = app.slice(app.indexOf('function editAccount(id)'), app.indexOf('\nfunction toggleAccountArchive', app.indexOf('function editAccount(id)')));
  assert.doesNotMatch(editor, /prompt\(/);
  assert.match(editor, /accountSubmitBtn/);
  assert.match(editor, /accountCancelBtn/);
  assert.match(app, /id="accountForm" onsubmit="addAccount\(event\)"/);
  assert.match(app, /id="accountCancelBtn" onclick="resetAccountEditor\(\)" hidden/);
  assert.match(app, /function resetAccountEditor\(\)/);
});

test('requested font families are local, role-assigned and precached offline', () => {
  const serviceWorker = fs.readFileSync(require.resolve('../service-worker.js'), 'utf8');
  for (const file of ['Alata-Regular.ttf', 'InstrumentSans-Variable.ttf', 'SplineSansMono-Variable.ttf']) {
    assert(fs.existsSync(require.resolve(`../fonts/${file}`)), `${file} should be bundled`);
    assert(serviceWorker.includes(`./fonts/${file}`), `${file} should be precached`);
  }
  assert.match(app, /h1,\.wl-name,\.brand-lockup strong,\.hello-title,\.dash-balance-value[^}]*font-family:Alata/);
  assert.match(app, /--font-body:"Instrument Sans","Segoe UI",system-ui/);
  assert.match(app, /font-family:var\(--font-body\)/);
  assert.doesNotMatch(app, /font-family:Inter/);
  assert.doesNotMatch(serviceWorker, /Inter-Variable\.ttf/);
  assert.match(app, /#appVersionText,.mono-value\{font-family:'Spline Sans Mono'/);
  assert.doesNotMatch(app, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
});

test('MoneyNest palette covers requested card headers, tabs, metrics, alerts and Add nav', () => {
  assert.match(app, /--primary:#102359;--primary-strong:#102359;--green:#006D39;--income:#006D39;--expense:#B3361B;--gold:#E3A317/);
  assert.match(app, /--border-strong:#B7B5AC/);
  assert.match(app, /--gold-foreground:#765300/);
  assert.match(app, /\.backup-status-strip[^}]*color:var\(--gold-foreground\)/);
  assert.match(app, /\.report-account-icon\.cash\{background:#FBF0D2;color:var\(--gold-foreground\)\}/);
  assert.match(app, /\.tool-icon\.insight-icon\{background:var\(--gold-soft\);color:var\(--gold-foreground\)\}/);
  assert.match(app, /#v-dash \.home-top-items-header[^}]*background:#EEF1F8/);
  assert.match(app, /#reportsOverviewPanel \.insights-card-head \.insights-card-title::before\{content:none\}/);
  assert.match(app, /\.seg button\.on,\.stab\.on,\.insights-tabchip\.active[^}]*background:#102359!important/);
  assert.match(app, /\.nav \.add-btn \.nav-icon\{background:#E3A317!important;color:#102359!important\}/);
  assert.match(app, /\.grocery-alert-card,\.home-price-alerts[^}]*background:#FBF0D2!important/);
});

test('gold foreground meets readable contrast on the warm gold surface', () => {
  const foreground = app.match(/--gold-foreground:(#[0-9A-Fa-f]{6})/)?.[1];
  const background = app.match(/--gold-soft:(#[0-9A-Fa-f]{6})/)?.[1];
  const luminance = hex => {
    const channels = hex.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16) / 255).map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const ratio = (Math.max(luminance(foreground), luminance(background)) + 0.05) / (Math.min(luminance(foreground), luminance(background)) + 0.05);
  assert.ok(ratio >= 4.5, `gold text contrast is ${ratio.toFixed(2)}:1`);
});

test('Reports Overview starts with the budget gauge and contains just the five reference cards', () => {
  const overview = app.slice(app.indexOf('<div id="reportsOverviewPanel">'), app.indexOf('id="reportsCategoriesPanel"'));
  const titles = [...overview.matchAll(/class="insights-card-title">([^<]+)</g)].map(match => match[1]);
  assert.deepEqual(titles, ['This Month Overview', 'Income vs expense · 6 months', 'Net worth · 12 months', 'Recent Transactions']);
  assert.match(app, /accounts:\['insightsPaymentSection','insightsPaidBySection'\]/);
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

test('reports cap category changes and total mismatch warnings are dismissible', () => {
  assert.match(app, /categoryChangePercent\(item\.value,item\.prevValue\)/);
  assert.match(app, /Math\.abs\(rawChange\)>999\?'\>999'/);
  assert.match(app, /function showTotalMismatchNotice\(\)[\s\S]*?Saved totals were preserved/);
  assert.match(app, /function dismissTotalMismatchNotice\(\)[\s\S]*?mn_dismissed_total_mismatches/);
  assert.match(app, /Dismiss<\/button>/);
  assert.doesNotMatch(app, /toast\(`\$\{window\.__moneynestTotalMismatches/);
});

test('restore warning lists the full set of replaced data', () => {
  const restore = fs.readFileSync(require.resolve('../backup-restore.js'), 'utf8');
  assert.match(app, /Restoring replaces your transactions, accounts, grocery items, budgets, reminders, favourites, and profile name/);
  assert.match(restore, /saveRestoreUndoSnapshot\(\)/);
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
  const transportStart = app.indexOf('"Transport":{icon:"transportation"');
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
