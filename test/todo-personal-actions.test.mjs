import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const actions = read('todo/actions.js');
const todoSrc = read('todo/todo.js');
const later = todoSrc.match(/  const todoCanLater = [^\n]+\n  const todoLaterPatch = [^\n]+\n/)[0];
const views = read('core/views.js');
const moveSel = views.match(/  function moveSel\(step\) \{[\s\S]*?\n  \}/)[0];
const DAY = '2026-12-08';

function setup(list, {saveFail = new Set(), toggleFail = new Set()} = {}) {
  const log = [], toasts = [];
  const c = {
    S: {multi: new Set(), undo: [], hidden: {}, snooze: {}, plan: {}, todos: [], todosGw: true}, TD: {}, currentKey: 'u1', HOME_ACTS: {}, log, toasts,
    today: () => DAY, todoAddDays: (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); },
    todoFind: id => list.find(t => t.id === id),
    todoSave: async (id, patch) => { log.push(['save', id, patch]); return saveFail.has(id) ? {ok: false, text: '저장하지 못했습니다'} : {ok: true}; },
    todoToggle: async (id, done) => { log.push(['toggle', id, done]); return toggleFail.has(id) ? {ok: false, text: '완료를 저장하지 못했습니다'} : {ok: true, done}; },
    pushUndo: label => c.S.undo.push({label}), toast: m => toasts.push(['toast', m]), toastUndo: m => toasts.push(['undo', m]),
    refreshQueue: () => log.push(['refresh']),
    markDoneKeys: k => log.push(['markDone', k]), hide: k => log.push(['hide', k]), snooze: k => log.push(['snooze', k]), startFocus: k => log.push(['focus', k]),
  };
  vm.createContext(c);
  vm.runInContext(`${later}\n${actions}`, c);
  return c;
}
const todo = (id, extra = {}) => ({id, title: id, due: DAY, start: '', canProgress: true, readonly: false, done: false, meta: {}, ...extra});

test('내일로: 기한이 오늘이거나 지난 내 할 일만, 하루짜리는 시작일도 함께 옮기고, 되돌리면 원래 기한으로 돌아간다', async () => {
  const one = todo('td1', {start: DAY}), span = todo('td2', {due: '2026-12-05', start: '2026-12-01'});
  const c = setup([one, span, todo('td3', {due: '2026-12-20'}), todo('td4', {readonly: true}), todo('td5', {done: true})]);
  for (const id of ['td3', 'td4', 'td5']) assert.equal(vm.runInContext(`todoCanLater(todoFind('${id}'))`, c), false, id);
  c.S.multi = new Set(['td:td1', 'td:td2', 'td:td3']);
  c.HOME_ACTS.batchTdLater(); await new Promise(setImmediate); await new Promise(setImmediate);
  const saves = c.log.filter(x => x[0] === 'save');
  assert.deepEqual(saves.map(x => [x[1], x[2].due, x[2].start]), [['td1', '2026-12-09', '2026-12-09'], ['td2', '2026-12-09', undefined]]);
  assert.equal(c.S.multi.size, 0);
  assert.match(c.toasts.at(-1)[1], /2건의 기한을 12\/09로 미뤘습니다.*1건은 기한이 내일 이후라 제외/); assert.equal(c.toasts.at(-1)[0], 'undo');
  c.log.length = 0; const r = await c.S.undo.at(-1).after();
  assert.equal(r.ok, true); assert.deepEqual(c.log.map(x => [x[1], x[2].due, x[2].start]), [['td1', DAY, DAY], ['td2', '2026-12-05', '2026-12-01']]);
});

test('내일로: 하나라도 실패하면 성공으로 말하지 않고, 모두 실패하면 되돌리기를 남기지 않으며, 대상이 없으면 안내만 한다', async () => {
  const c = setup([todo('td1'), todo('td2')], {saveFail: new Set(['td2'])});
  c.HOME_ACTS.tdLater({dataset: {id: 'td1'}}, '', {stopPropagation() {}}); await new Promise(setImmediate); await new Promise(setImmediate);
  assert.equal(c.S.undo.length, 1);
  c.S.multi = new Set(['td:td2']); c.HOME_ACTS.batchTdLater(); await new Promise(setImmediate); await new Promise(setImmediate);
  assert.equal(c.S.undo.length, 1); assert.equal(c.toasts.at(-1)[1], '저장하지 못했습니다');
  const d = setup([todo('td9', {due: '2026-12-30'})]); d.S.multi = new Set(['td:td9']); d.HOME_ACTS.batchTdLater();
  assert.match(d.toasts.at(-1)[1], /기한을 연기할 수 있는 할 일이 없습니다/); assert.equal(d.S.multi.size, 1);
});

test('일괄 끝냄: 건수와 실패를 세고, 반복 ToDo는 되돌리기에서 뺀다. 그룹웨어 일괄 처리는 개인 선택을 쓰지 않는다', async () => {
  const c = setup([todo('td1'), todo('td2', {meta: {rp: {f: 'w'}}}), todo('td3'), todo('td4', {canProgress: false})], {toggleFail: new Set(['td3'])});
  c.S.multi = new Set(['td:td1', 'td:td2', 'td:td3', 'td:td4', 'doc:a', 'mail:b']);
  c.HOME_ACTS.batchHide({}); c.HOME_ACTS.batchDone({}); c.HOME_ACTS.batchSnooze({});
  assert.equal(JSON.stringify(c.log.filter(x => ['hide', 'markDone', 'snooze'].includes(x[0])).map(x => x[1])), JSON.stringify([['doc:a', 'mail:b'], ['doc:a', 'mail:b'], ['doc:a', 'mail:b']]));
  c.log.length = 0; await c.HOME_ACTS.batchTdDone();
  assert.deepEqual(c.log.filter(x => x[0] === 'toggle').map(x => x[1]), ['td1', 'td2', 'td3']);
  assert.match(c.toasts.at(-1)[1], /2건을 완료했습니다 \(1건 실패\)/);
  assert.equal(c.S.undo.length, 1); c.log.length = 0; await c.S.undo.at(-1).after();
  assert.deepEqual(c.log.filter(x => x[0] === 'toggle').map(x => [x[1], x[2]]), [['td1', false]]);
});

function rowEl(cls, k, onFocus) {
  const main = {focus: () => onFocus(k)};
  return {dataset: {k}, classList: {contains: x => cls.includes(x)}, querySelector: () => main, focus: () => onFocus(k), scrollIntoView() {}, ck: k};
}
test('J/K 이동은 화면 순서대로 초점만 옮긴다(그룹웨어 줄은 열지 않고, 개인 줄은 제목 버튼)', () => {
  const events = [];
  const rows = [rowEl('row', 'doc:1', k => events.push(['focus', k])), rowEl('td-row', 'td:a', k => events.push(['focus', k])), rowEl('row', 'doc:2', k => events.push(['focus', k]))];
  const root = {activeElement: null, querySelectorAll: () => rows, querySelector: sel => rows.find(r => sel.includes(`"${r.dataset.k}"`)) || null};
  const c = {root, S: {sel: {key: 'doc:1'}}, CSS: {escape: s => s}, selectAction: k => { events.push(['select', k]); c.S.sel = {key: k}; }};
  vm.createContext(c); vm.runInContext(`${moveSel}\nthis.moveSel = moveSel;`, c);
  c.moveSel(1); assert.deepEqual(events.at(-1), ['focus', 'td:a']);
  root.activeElement = {closest: () => rows[1]}; c.moveSel(1); assert.deepEqual(events.at(-1), ['focus', 'doc:2']);
  root.activeElement = {closest: () => rows[1]}; c.moveSel(-1); assert.deepEqual(events.at(-1), ['focus', 'doc:1']);
  assert.equal(events.filter(e => e[0] === 'select').length, 0); // 옮기기만으로 상세 창을 열지 않는다
  // 초점이 풀려도 마지막으로 옮긴 줄에서 이어진다
  root.activeElement = null; c.S.sel = null; c.moveSel(1); assert.deepEqual(events.at(-1), ['focus', 'td:a']);
});
