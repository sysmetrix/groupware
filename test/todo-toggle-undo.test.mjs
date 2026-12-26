import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const toggleSrc = readFileSync(new URL('../src/live/wc/todo/todo-handlers.js', import.meta.url), 'utf8').match(/  HOME_ACTS\.tdToggle = \(el, v, e\) => \{[\s\S]*?\n  \};\n  async function tdToggleRun[\s\S]*?\n  \}/)[0];
const undoSrc = readFileSync(new URL('../src/live/wc/todo/hide-snooze-undo.js', import.meta.url), 'utf8').match(/  function undo\(\) \{[\s\S]*?\n  \}/)[0];
const pressSrc = readFileSync(new URL('../src/live/wc/todo/hide-snooze-undo.js', import.meta.url), 'utf8').match(/  function donePress\(el, e, run\) \{[\s\S]*?\n  \}/)[0];

function setup(todo, toggleResults) {
  const toasts = [], calls = [];
  const S = {undo: [], hidden: {}, snooze: {}, plan: {}, todos: [], todosGw: true, settings: {}};
  const c = {
    S, currentKey: 'u1', HOME_ACTS: {}, R: {tdRepeatLabel: () => '매주'}, toasts, calls,
    todoFind: () => todo,
    pushUndo: label => S.undo.push({label, hidden: {}, snooze: {}, plan: {}, todos: []}),
    todoToggle: async (id, done) => { calls.push([id, done]); return toggleResults.shift(); },
    toast: m => toasts.push(['toast', m]), toastUndo: m => toasts.push(['undo', m]),
    saveLocal: () => {}, render: () => {},
  };
  vm.createContext(c);
  vm.runInContext(`${toggleSrc}\n${undoSrc}\n${pressSrc}\nthis.undo = undo;`, c);
  return c;
}
const el = {dataset: {id: 'td1'}};

test('개인 ToDo 끝냄은 되돌리기를 제공하고, 되돌리면 그룹웨어 완료를 해제한다', async () => {
  const c = setup({done: false, meta: {}}, [{ok: true, done: true}, {ok: true, done: false}]);
  await c.HOME_ACTS.tdToggle(el);
  assert.deepEqual(c.toasts.at(-1), ['undo', '완료했습니다(그룹웨어 ToDo 완료).']);
  c.undo(); await new Promise(setImmediate);
  assert.deepEqual(c.calls, [['td1', true], ['td1', false]]);
  assert.match(c.toasts.at(-1)[1], /되돌렸습니다: 완료 처리/);
  assert.equal(c.S.undo.length, 0);
});

test('저장 실패는 되돌리기 항목을 남기지 않고, 되돌리기 실패는 실패를 알린다', async () => {
  const c = setup({done: false, meta: {}}, [{ok: false, text: '저장하지 못했습니다'}]);
  await c.HOME_ACTS.tdToggle(el);
  assert.deepEqual(c.toasts.at(-1), ['toast', '저장하지 못했습니다']); assert.equal(c.S.undo.length, 0);
  const d = setup({done: false, meta: {}}, [{ok: true, done: true}, {ok: false, text: '완료를 해제하지 못했습니다'}]);
  await d.HOME_ACTS.tdToggle(el); d.undo(); await new Promise(setImmediate);
  assert.equal(d.toasts.at(-1)[1], '완료를 해제하지 못했습니다');
});

test('반복 ToDo와 완료 해제는 되돌리기 항목을 만들지 않는다', async () => {
  const rep = setup({done: false, meta: {rp: {f: 'w'}}}, [{ok: true, done: true}]);
  await rep.HOME_ACTS.tdToggle(el);
  assert.equal(rep.S.undo.length, 0); assert.equal(rep.toasts.at(-1)[0], 'toast');
  const reopen = setup({done: true, meta: {}}, [{ok: true, done: false}]);
  await reopen.HOME_ACTS.tdToggle(el);
  assert.equal(reopen.S.undo.length, 0); assert.equal(reopen.toasts.at(-1)[1], '완료를 취소했습니다.');
});

test('완료 단추: 연달아 누른 두 번째 클릭은 받지 않고, 누른 사이 이미 완료됐으면 거꾸로 풀지 않는다', async () => {
  const todo = {done: false, meta: {}}, c = setup(todo, [{ok: true, done: true}]);
  Object.assign(c, {matchMedia: () => ({matches: false}), setTimeout});
  const cls = new Set(['done-btn']), btn = {dataset: {id: 'td1'}, classList: {contains: x => cls.has(x), add: x => cls.add(x)}, closest: () => null};
  const first = c.HOME_ACTS.tdToggle(btn, '', {detail: 1});
  c.HOME_ACTS.tdToggle(btn, '', {detail: 1}); // 그리는 중
  c.HOME_ACTS.tdToggle(el, '', {detail: 2}); // 같은 자리 두 번째 클릭
  await first;
  assert.deepEqual(c.calls, [['td1', true]]);
  const late = {done: false, meta: {}}, d = setup(late, [{ok: true, done: false}]);
  Object.assign(d, {matchMedia: () => ({matches: false}), setTimeout});
  const cls2 = new Set(['done-btn']), wait = d.HOME_ACTS.tdToggle({dataset: {id: 'td1'}, classList: {contains: x => cls2.has(x), add: x => cls2.add(x)}, closest: () => null}, '', {detail: 1});
  late.done = true; await wait;
  assert.deepEqual(d.calls, []);
});
