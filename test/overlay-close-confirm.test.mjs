import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {handlerSource, isRegistered, defaultDispatch} from './lib/handlers.mjs';

const todoSrc = await fs.readFile(new URL('../src/live/wc/todo/todo.js', import.meta.url), 'utf8');
const evSrc = handlerSource();
const cutFn = (a, b) => todoSrc.slice(todoSrc.indexOf('  function ' + a), todoSrc.indexOf('  function ' + b));
const closeBlock = todoSrc.slice(todoSrc.indexOf('  // v1.64: 바깥 클릭'), todoSrc.indexOf('  HOME_ACTS.tdSave = '));

function todoWorld({base, form, tdState = {}} = {}) {
  const handlers = {}, calls = [], overlay = {innerHTML: ''}, listeners = {};
  const TD = {sel: base ? 'td1' : 'new', dirty: false, editBase: base || null, ...tdState};
  const c = {TD, HOME_ACTS: {}, calls, overlay, S: {paletteOpen: false},
    root: {addEventListener: (t, fn, cap) => { (listeners[t] ||= []).push(fn); }, querySelectorAll: () => [], querySelector: () => null},
    $: q => q === '#overlay' ? overlay : q === '#tdeSub' ? {value: tdState.sub || ''} : q === '#tdeTitle' ? {focus() {}} : q === '#overlay .modal .dlg, #overlay .menu' ? (overlay.innerHTML ? {} : null) : null,
    todoReadEditor: () => form, closeOverlay: () => { overlay.innerHTML = ''; c.S.paletteOpen = false; }, todoSubEditEnd() {}, todoCleanupWorkspace() {}, renderMain: () => calls.push('render'),
    todoSaveEditor: async () => { calls.push('save'); TD.dirty = c.saveOk === false; }, saveOk: true, setTimeout: fn => fn(), Object, JSON, Promise};
  const prelude = todoSrc.slice(todoSrc.indexOf('  function todoEditorDiff'), todoSrc.indexOf('  async function todoSaveEditor'));
  vm.createContext(c);
  vm.runInContext('let todoReturnFocus = null;\n' + prelude + '\n' + closeBlock + '\nthis.hasChanges = todoHasChanges;', c);
  return {c, TD, calls, overlay, listeners};
}
const base = {id: 'td1', title: '보고서', due: '2026-12-05', start: '2026-12-05', imp: '0', rate: 0, dday: false, memo: '', meta: {}};
const same = {title: '보고서', due: '2026-12-05', start: '2026-12-05', importance: '0', dday: false, memo: '', meta: {}, rate: 0};

test('할 일 창: 바뀐 게 없으면 묻지 않고 바로 닫는다(열기만 해도 dirty 표시가 있어도 실제 차이가 없으면)', () => {
  const w = todoWorld({base, form: same, tdState: {dirty: true}});
  assert.equal(w.c.hasChanges(), false);
  w.c.HOME_ACTS.tdClose(); assert.equal(w.TD.sel, ''); assert.equal(w.overlay.innerHTML, ''); assert.ok(w.calls.includes('render'));
});

test('할 일 창: 고친 내용이 있으면 저장할지 묻고, 저장 안 함은 버리고 닫고, 계속 편집은 그대로 둔다', () => {
  const w = todoWorld({base, form: {...same, title: '보고서 수정'}, tdState: {dirty: true}});
  assert.equal(w.c.hasChanges(), true);
  w.c.HOME_ACTS.tdClose(); assert.equal(w.TD.sel, 'td1'); assert.match(w.overlay.innerHTML, /저장할까요\?/); assert.match(w.overlay.innerHTML, /tdAskSave/); assert.match(w.overlay.innerHTML, /tdAskDiscard/); assert.match(w.overlay.innerHTML, /tdAskStay/);
  w.c.HOME_ACTS.tdAskStay(); assert.equal(w.TD.sel, 'td1'); assert.equal(w.overlay.innerHTML, '');
  w.c.HOME_ACTS.tdClose(); w.c.HOME_ACTS.tdAskDiscard(); assert.equal(w.TD.sel, ''); assert.ok(!w.calls.includes('save'));
});

test('할 일 창: 저장하고 닫기는 저장이 성공했을 때만 닫는다', async () => {
  let w = todoWorld({base, form: {...same, memo: '메모'}, tdState: {dirty: true}});
  w.c.HOME_ACTS.tdClose(); await w.c.HOME_ACTS.tdAskSave(); assert.ok(w.calls.includes('save')); assert.equal(w.TD.sel, '');
  w = todoWorld({base, form: {...same, memo: '메모'}, tdState: {dirty: true}}); w.c.saveOk = false;
  w.c.HOME_ACTS.tdClose(); await w.c.HOME_ACTS.tdAskSave(); assert.equal(w.TD.sel, 'td1', '저장 실패면 열어 둔다');
});

test('새 할 일: 건드린 게 없으면 바로, 입력 중인 체크리스트 글이나 파일이 있으면 묻는다', () => {
  let w = todoWorld({form: {title: '', meta: {}}});
  assert.equal(w.c.hasChanges(), false); w.c.HOME_ACTS.tdClose(); assert.equal(w.TD.sel, '');
  w = todoWorld({form: {title: ''}, tdState: {dirty: true}}); assert.equal(w.c.hasChanges(), true);
  w = todoWorld({base, form: same, tdState: {sub: '입력 중'}}); assert.equal(w.c.hasChanges(), true);
  w = todoWorld({base, form: same, tdState: {edFiles: [{name: 'a.txt'}]}}); assert.equal(w.c.hasChanges(), true);
});

test('할 일 창: 어두운 배경을 누르면 닫기 흐름, 안쪽에서 누르거나 끌다 배경에서 떼면 닫지 않는다', () => {
  const w = todoWorld({base, form: same});
  const bg = {classList: {contains: n => n === 'td-workspace'}}, inner = {classList: {contains: () => false}};
  const ev = t => ({composedPath: () => [t]});
  const [down] = w.listeners.mousedown, [click] = w.listeners.click;
  down(ev(bg)); click(ev(bg)); assert.equal(w.TD.sel, '', '배경에서 눌러 배경에서 뗌 → 닫힘');
  const w2 = todoWorld({base, form: same});
  w2.listeners.mousedown[0](ev(inner)); w2.listeners.click[0](ev(bg)); assert.equal(w2.TD.sel, 'td1', '안쪽에서 끌기 시작 → 닫지 않음');
  const w3 = todoWorld({base, form: {...same, title: 'x'}, tdState: {dirty: true}});
  w3.listeners.mousedown[0](ev(bg)); w3.listeners.click[0](ev(bg)); assert.equal(w3.TD.sel, 'td1'); assert.match(w3.overlay.innerHTML, /저장할까요/);
});

test('공통 창: 끌다 바깥에서 뗀 클릭 무시, 입력 흔적이 있으면 닫기 전에 묻기, AI·지출 창도 바깥 클릭으로 닫힘', async () => {
  assert.match(evSrc, /downInDialog = e\.composedPath\(\)\.some/); assert.match(evSrc, /dragged && S\.paletteOpen/);
  assert.match(evSrc, /S\.paletteOpen && typeof overlayDiscardAsk === 'function' && overlayDiscardAsk\(\)/);
  assert.match(evSrc, /case 'ovDiscardYes': closeOverlay\(\)/); assert.match(evSrc, /case 'ovDiscardNo'/);
  assert.match(await fs.readFile(new URL('../src/live/wc/chat/ai.js', import.meta.url), 'utf8'), /const aiShell = [^\n]*<div class="modal" data-act="closeOverlay">/);
  assert.match(await fs.readFile(new URL('../src/live/wc/budget/expense.js', import.meta.url), 'utf8'), /const expShell = [^\n]*<div class="modal" data-act="closeOverlay">/);
  for (const n of ["tdAskStay","tdAskDiscard","tdAskSave"]) assert.ok(isRegistered(n), n + ' 처리기 등록'); assert.ok(defaultDispatch());
});
test('할 일 편집창: Ctrl+Enter·Ctrl+S와 제목 칸 Enter는 저장, 글자 조합 중 Enter는 저장하지 않는다', () => {
  const saved = [];
  const ed = {querySelectorAll: () => [], focus() {}};
  const c = {$: q => q === '#tdEd' ? ed : null, S: {view: 'mytodo', open: true}, dpIsOpen: () => false, root: {activeElement: null}, todoSaveEditor: () => saved.push('save'), HOME_ACTS: {}};
  vm.createContext(c);
  vm.runInContext(todoSrc.slice(todoSrc.indexOf('  function todoWorkspaceKey'), todoSrc.indexOf('  function todoLoadFiles')) + '\nthis.key = todoWorkspaceKey;', c);
  const ev = (o, id = '') => ({isComposing: false, keyCode: 13, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault() {}, stopImmediatePropagation() {}, composedPath: () => [{id}], ...o});
  c.key(ev({key: 'Enter', ctrlKey: true})); c.key(ev({key: 's', ctrlKey: true})); c.key(ev({key: 'Enter'}, 'tdeTitle'));
  assert.equal(saved.length, 3);
  c.key(ev({key: 'Enter'}, 'tdeMemo')); c.key(ev({key: 'Enter', shiftKey: true}, 'tdeTitle')); c.key(ev({key: 'Enter', isComposing: true}, 'tdeTitle')); c.key(ev({key: 'Enter', keyCode: 229}, 'tdeTitle'));
  assert.equal(saved.length, 3, '메모 줄바꿈·조합 중 Enter는 저장 아님');
});
