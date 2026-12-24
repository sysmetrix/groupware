// 새 할 일 창: 적었다가 모두 되돌리면 묻지 않고 닫고, 하나라도 다르거나 비교할 수 없으면 묻는다. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as B from '../src/live/briefing.mjs';
import * as T from '../src/live/todo-plan.mjs';

const read = f => readFileSync(new URL('../src/live/wc/todo/' + f, import.meta.url), 'utf8');
const SRC = ['todo.js', 'kinds.js', 'editor.js', 'todo-views.js', 'todo-handlers.js'].map(read).join('\n');
const dec = s => String(s ?? '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// 실제 편집기 HTML에서 입력칸과 id 있는 요소만 읽는 작은 가짜 창
function fakeEditor() {
  let els = [];
  const mk = (tag, a, value) => ({tag, id: a.id || '', type: a.type || '', value, checked: 'checked' in a, disabled: 'disabled' in a, dataset: 'data-kind' in a ? {kind: a['data-kind']} : {}, innerHTML: '', focus() {}, querySelectorAll: () => []});
  const attrs = s => Object.fromEntries([...s.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(m => [m[1], dec(m[2])]));
  return {
    set innerHTML(h) {
      const plain = [...h.matchAll(/<(input|div)\b([^>]*)>/g)].map(m => mk(m[1], attrs(m[2]), attrs(m[2]).value || ''));
      const areas = [...h.matchAll(/<textarea\b([^>]*)>([^<]*)<\/textarea>/g)].map(m => mk('textarea', attrs(m[1]), dec(m[2])));
      const selects = [...h.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)].map(m => {
        const opts = [...m[2].matchAll(/<option value="([^"]*)"([^>]*)>/g)];
        return mk('select', attrs(m[1]), dec((opts.find(o => /selected/.test(o[2])) || opts[0])[1]));
      });
      els = [...plain, ...areas, ...selects];
    },
    byId: id => els.find(e => e.id === id) || null,
    querySelectorAll: q => { assert.equal(q, 'input, select, textarea'); return els.filter(e => e.tag !== 'div'); },
    querySelector: () => null, contains: () => false, focus() {},
  };
}

function world() {
  const ed = fakeEditor(), overlay = {innerHTML: ''}, usage = [];
  const $ = q => (q === '#tdEd' ? (c.TD.sel ? ed : null) : q === '#overlay' ? overlay : /^#\w+$/.test(q) ? ed.byId(q.slice(1)) : null);
  const c = vm.createContext({
    $, R: {...B, ...T}, GW: {}, HOME_ACTS: {}, S: {view: 'home', open: true, settings: {budget: []}, userKey: 'U1'}, currentKey: 'U1', location: {origin: 'https://example.invalid'},
    root: {addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null},
    window: {addEventListener() {}, removeEventListener() {}}, MutationObserver: class { observe() {} disconnect() {} },
    store: {get: (k, d) => d, set() {}}, esc: B.esc || (s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')), ic: () => '', won: String, today: () => '2026-12-10', toast() {}, logError() {}, renderMain() {},
    dateField: (id, v) => `<input type="hidden" id="${id}" value="${v}">`, closeOverlay: () => { overlay.innerHTML = ''; }, confirm: () => true, setTimeout: () => 0,
    usageTask: id => { usage.push(id); return r => usage.push(id + ':' + r); },
  });
  vm.runInContext(SRC + '\nglobalThis.TD = TD;', c);
  c.todoOverlayOpen = () => { c.TD.over = true; ed.innerHTML = c.todoEditorHtml(); };
  c.open = draft => { c.TD.pendingDraft = draft; c.todoOpen('new'); c.TD.pendingDraft = null; assert.equal(c.TD.sel, 'new'); };
  c.type = (id, v) => { const x = $('#' + id); assert.ok(x, id); if (typeof v === 'boolean') { x.checked = v; c.todoChange(x); } else { x.value = v; c.todoInput(x); } };
  // 닫기를 눌러 물으면 true, 바로 닫히면 false
  c.asks = () => { c.HOME_ACTS.tdClose(); const asked = /저장할까요/.test(overlay.innerHTML); assert.equal(c.TD.sel, asked ? 'new' : ''); return asked; };
  return Object.assign(c, {ed, usage, el: id => $('#' + id)});
}
const BLANK = () => ({title: '', due: '2026-12-10', start: '2026-12-10', imp: '0', memo: '', meta: {}, checklist: []});
const FROM_MAIL = () => ({title: '예시 메일 확인', due: '2026-12-11', start: '2026-12-11', imp: '0', memo: '예시 메모 "인용" & <줄>', meta: {ln: [{t: 'mail', k: 'mail:INBOX:1', ti: '예시 메일', mb: 'INBOX', uid: '1'}]}, checklist: []});

const FIELDS = {tdeBiz: '예시 사업', tdeDet: '예시 세부', tdeMemo: '예시 메모', tdeHours: '1.5', tdeStart: '2026-12-09', tdeDue: '2026-12-24', tdeImp: '2', tdeRep: 'wd', tdeMd: '3', tdeW1: true, tdeDday: false};

test('새 할 일: 칸마다 고치면 묻고, 처음 값으로 되돌리면 묻지 않고 닫으며 그만둠을 적지 않는다', () => {
  for (const make of [BLANK, FROM_MAIL]) for (const [id, v] of Object.entries(FIELDS)) {
    const c = world(); c.open(make());
    const first = typeof v === 'boolean' ? c.el(id).checked : c.el(id).value; assert.notEqual(first, v, id);
    c.type(id, v); assert.equal(c.asks(), true, id);
    c.HOME_ACTS.tdAskStay(); c.type(id, first); assert.equal(c.TD.dirty, true);
    assert.equal(c.asks(), false, id + ' 되돌림'); assert.deepEqual(c.usage, []);
  }
});

test('새 할 일: 버리면 시작과 그만둠이 한 번씩 짝지어진다', () => {
  const c = world(); c.open(BLANK()); c.type('tdeBiz', '예시 사업');
  assert.equal(c.asks(), true); c.HOME_ACTS.tdAskDiscard();
  assert.equal(c.TD.sel, ''); assert.deepEqual(c.usage, ['todo', 'todo:quit']);
});

test('새 할 일: 종류·체크리스트·연결·첨부도 비교한다', () => {
  let c = world(); c.open(BLANK());
  const kinds = c.el('tdeKinds'); c.HOME_ACTS.tdeKind({}, '보고서'); assert.equal(kinds.dataset.kind, '보고서'); assert.equal(c.asks(), true);
  c.HOME_ACTS.tdAskStay(); c.HOME_ACTS.tdeKind({}, '보고서'); assert.equal(c.asks(), false);

  c = world(); c.open(BLANK()); c.el('tdeSub').value = '예시 단계'; c.HOME_ACTS.tdSubAdd();
  assert.equal(c.TD.draft.checklist.length, 1); assert.equal(c.asks(), true);
  c.HOME_ACTS.tdAskStay(); c.HOME_ACTS.tdSubDel({dataset: {id: 'n0'}}); assert.equal(c.asks(), false);

  c = world(); c.open(FROM_MAIL()); c.HOME_ACTS.tdLinkDel({dataset: {i: '0'}}); assert.equal(c.asks(), true, '미리 채운 연결을 끊었다');
  c.HOME_ACTS.tdAskStay(); c.HOME_ACTS.tdLinkUndo(); assert.equal(c.asks(), false);

  c = world(); c.open(BLANK()); c.todoChange({id: 'tdeFiles', files: [{name: '예시.txt'}]}); assert.equal(c.asks(), true);
  c.HOME_ACTS.tdAskStay(); c.todoChange({id: 'tdeFiles', files: []}); assert.equal(c.asks(), false);
});

test('새 할 일: 저장하다 남았거나 처음 상태를 모르면 값이 같아도 묻는다', () => {
  for (const set of [{saveTried: true}, {uncertain: true}, {newBase: null}]) {
    const c = world(); c.open(FROM_MAIL()); Object.assign(c.TD, {dirty: true}, set);
    assert.equal(c.asks(), true, JSON.stringify(set));
  }
  const c = world(); c.open(BLANK()); c.type('tdeMemo', '예시'); c.todoRerenderEditor();
  assert.notEqual(c.TD.newBase, null); c.type('tdeMemo', '예시'); assert.equal(c.asks(), true, '고치는 중에 다시 그려도 처음 상태를 바꾸지 않는다');
});

test('새 할 일: 늦게 온 예산 세목으로 다시 그린 뒤에도 처음 상태와 비교한다', () => {
  const c = world(); c.open(BLANK()); assert.equal(c.el('tdeBud'), null);
  c.S.settings.budget = [{project: 'P1', label: '예시 사업'}]; c.bpRows = () => [{level: '세', code: '1', name: '예시 세목'}];
  c.todoRerenderEditor(); assert.ok(c.el('tdeBud'));
  c.type('tdeAmt', '1000'); assert.equal(c.asks(), true);
  c.HOME_ACTS.tdAskStay(); c.type('tdeAmt', ''); assert.equal(c.asks(), false);
});
