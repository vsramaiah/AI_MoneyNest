const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function createClassList(initial = []) {
  const classes = new Set(initial);
  return {
    add: value => classes.add(value),
    remove: value => classes.delete(value),
    contains: value => classes.has(value),
    toggle(value, force) {
      if (force === undefined) force = !classes.has(value);
      if (force) classes.add(value);
      else classes.delete(value);
      return force;
    }
  };
}

test('returning to Add Entry keeps the in-progress draft instead of resetting it', () => {
  const views = ['dash', 'add', 'hist', 'list', 'ins'].map((id, index) => ({ id: `v-${id}`, classList: createClassList(index === 0 ? ['on'] : []) }));
  const navButtons = ['Dash', 'Add', 'Hist', 'List', 'Ins'].map(id => ({ id: `nav${id}`, classList: createClassList() }));
  const elements = new Map([...views, ...navButtons].map(element => [element.id, element]));
  const addTabs = ['expense', 'income', 'transfer'].map(mode => ({ id: `addTab-${mode}`, classList: createClassList(), setAttribute(name, value) { this[name] = value; } }));
  const hint = { textContent: '' };
  const document = {
    querySelector(selector) {
      if (selector === '.view.on') return views.find(view => view.classList.contains('on')) || null;
      if (selector === '.nav') return { style: {} };
      if (selector === '#wrap > .topbar') return null;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '.view') return views;
      if (selector === '.nav button') return navButtons;
      if (selector === '[id^="addTab-"]') return addTabs;
      return [];
    },
    getElementById(id) { return elements.get(id) || (id === 'addModeHint' ? hint : null); }
  };
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../ui-shell.js'), 'utf8'), { document, window });
  let mode = 'expense';
  let hasDraft = false;
  let resets = 0;
  let captures = 0;
  const deps = {
    renderDash() {}, renderHist() {}, renderIns() {}, renderSessions() {}, renderCalendarView() {},
    setAddModeState(value) { mode = value; }, getAddMode() { return mode; },
    resetExpPath() { resets += 1; }, captureAddDraft() { captures += 1; hasDraft = true; },
    hasAddDraft() { return hasDraft; },
    setAddMode(value) { window.MoneyNestUI.setAddMode(value, deps); }
  };
  window.MoneyNestUI.goTab('add', elements.get('navAdd'), deps);
  assert.equal(resets, 1);
  window.MoneyNestUI.goTab('hist', elements.get('navHist'), deps);
  assert.equal(captures, 1);
  window.MoneyNestUI.goTab('add', elements.get('navAdd'), deps);
  assert.equal(resets, 1);
  assert.equal(views.find(view => view.id === 'v-add').classList.contains('on'), true);
});

test('entry mode tabs update their accessible selected state', () => {
  const tabs = ['expense', 'income', 'transfer'].map(mode => ({
    id: `addTab-${mode}`,
    classList: createClassList(),
    setAttribute(name, value) { this[name] = value; }
  }));
  const document = {
    querySelectorAll(selector) { return selector === '[id^="addTab-"]' ? tabs : []; },
    getElementById(id) { return tabs.find(tab => tab.id === id) || null; }
  };
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../ui-shell.js'), 'utf8'), { document, window });
  window.MoneyNestUI.setAddMode('income', {
    setAddModeState() {}, resetExpPath() {}
  });
  assert.deepEqual(tabs.map(tab => [tab.getAttribute?.('aria-selected') ?? tab['aria-selected'], tab.tabIndex]), [
    ['false', -1], ['true', 0], ['false', -1]
  ]);
});
