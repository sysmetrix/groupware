import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const toggleSrc = readFileSync(new URL('../src/live/wc/todo/todo-handlers.js', import.meta.url), 'utf8').match(/  HOME_ACTS\.tdToggle = async el => \{[\s\S]*?\n  \};/)[0];
const undoSrc = readFileSync(new URL('../src/live/wc/todo/hide-snooze-undo.js', import.meta.url), 'utf8').match(/  function undo\(\) \{[\s\S]*?\n  \}/)[0];

function setup(todo, toggleResults) {
  const toasts = [], calls = [];
  const S = {undo: [], hidden: {}, snooze: {}, plan: {}, todos: [], todosGw: true, settings: {}};
  const c = {
    S, HOME_ACTS: {}, R: {tdRepeatLabel: () => '매주'}, toasts, calls,
    todoFind: () => todo,
    pushUndo: label => S.undo.push({label, hidden: {}, snooze: {}, plan: {}, todos: []}),
    todoToggle: async (id, done) => { calls.push([id, done]); return toggleResults.shift(); },
    toast: m => toasts.push(['toast', m]), toastUndo: m => toasts.push(['undo', m]),
    saveLocal: () => {}, render: () => {},
  };
  vm.createContext(c);
  vm.runInContext(`${toggleSrc}\n${undoSrc}\nthis.undo = undo;`, c);
  return c;
}
const el = {dataset: {id: 'td1'}};

test('개인 ToDo 끝냄은 되돌리기를 제공하고, 되돌리면 그룹웨어 완료를 해제한다', async () => {
  const c = setup({done: false, meta: {}}, [{ok: true, done: true}, {ok: true, done: false}]);
  await c.HOME_ACTS.tdToggle(el);
  assert.deepEqual(c.toasts.at(-1), ['undo', '끝냄으로 표시했습니다(그룹웨어 ToDo 완료).']);
  c.undo(); await new Promise(setImmediate);
  assert.deepEqual(c.calls, [['td1', undefined], ['td1', false]]);
  assert.match(c.toasts.at(-1)[1], /되돌렸습니다: 끝냄 표시/);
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
  assert.equal(reopen.S.undo.length, 0); assert.equal(reopen.toasts.at(-1)[1], '끝냄을 취소했습니다.');
});
