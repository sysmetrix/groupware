import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as plan from '../src/live/todo-plan.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const board = read('todo/board.js');
const parser = board.match(/  const parseDue = v => \{[\s\S]*?\n  \};/)[0];
const input = board.match(/  addTodoFromInput = (?:async )?function \(\) \{[\s\S]*?\n  \};/)[0];

function boardCtx({gw = true, title = '보고서 금요일 !중요', due = '', created = {ok: true}} = {}) {
  const calls = [], toasts = [];
  const els = {'#tdTitle': {value: title, focus: () => calls.push('focus-title')}, '#tdDue': {value: due, focus: () => calls.push('focus-due')}};
  const c = {R: {kstNow: () => ({y: 2026}), tdParseQuick: t => plan.tdParseQuick(t, new Date('2026-12-08T03:00:00Z'))}, $: s => els[s], calls, toasts,
    toast: m => toasts.push(m), addTodo: (...a) => calls.push(['add', ...a]), todoCreate: async o => { calls.push(['create', o]); return created; }};
  if (gw) c.todoGwOk = () => true;
  vm.createContext(c);
  vm.runInContext(`${parser}\n const dueError = '잘못된 기한';\n let addTodoFromInput;\n${input}\nthis.run = () => addTodoFromInput();`, c);
  return c;
}

test('보드 추가: 제목 끝의 날짜 말과 !중요를 읽고, 기한 칸에 쓴 날짜가 우선한다', async () => {
  const c = boardCtx(); await c.run();
  assert.equal(c.calls[0][0], 'create');
  const o = c.calls[0][1];
  assert.equal(o.title, '보고서'); assert.equal(o.importance, '2'); assert.match(o.due, /^2026-12-1[0-1]$/);
  assert.equal(c.toasts.at(-1).startsWith('그룹웨어 ToDo에 추가했습니다'), true);
  const d = boardCtx({due: '12/24'}); await d.run();
  assert.equal(d.calls[0][1].due, '2026-12-24'); assert.equal(d.calls[0][1].title, '보고서');
  const e = boardCtx({title: '!긴급'}); await e.run();
  assert.equal(e.calls.filter(x => x[0] === 'create').length, 0); assert.equal(e.toasts.at(-1), '할 일 제목을 입력하세요.');
  const f = boardCtx({created: {ok: false, text: '저장하지 못했습니다'}}); await f.run();
  assert.equal(f.toasts.at(-1), '저장하지 못했습니다');
});

test('보드 추가: 그룹웨어에 연결되지 않았거나 잘못된 날짜면 예전처럼 동작한다', async () => {
  const c = boardCtx({gw: false, title: '업무', due: '2/30'}); await c.run();
  assert.equal(JSON.stringify(c.calls), '["focus-due"]'); assert.equal(c.toasts.at(-1), '잘못된 기한');
  const d = boardCtx({gw: false, title: '업무', due: '2/28'}); await d.run();
  assert.equal(JSON.stringify(d.calls[0]), JSON.stringify(['add', '업무', '2026-02-28', '직접 추가']));
});
