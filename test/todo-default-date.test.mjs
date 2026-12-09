import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/todo-plan.mjs';
import {todoSource} from './lib/handlers.mjs';
const src = todoSource();
const bulk = fs.readFileSync(new URL('../src/live/wc/todo/todo-views.js', import.meta.url), 'utf8');
function harness(text, date, chosen = false) {
  const inputs = {tdQuick: {value: text, focus() {}}, tdQuickDue: {value: date, dataset: chosen ? {userSet:'1'} : {}}, tdQuickImp: {value: '0'}};
  let created;
  const c = {R, TD: {}, root: {querySelector: () => null}, today: () => '2026-11-24', $: s => inputs[s.slice(1)], todoSplitQuick: s => R.tdParseQuick(s, new Date('2026-11-24T03:00:00Z')), todoCreate: async o => { created = o; return {ok:true}; }, toast() {}, todoMd: x => x, setTimeout() {}};
  vm.createContext(c);
  vm.runInContext(src.slice(src.indexOf('  async function todoQuickAdd()'), src.indexOf('  // 다른 화면의 "할 일로"')), c);
  return {run: () => c.todoQuickAdd(), result: () => created, inputs};
}
test('빠른 추가: 기본 오늘, 문장 날짜, 기간, 직접 선택과 초기화', async () => {
  for (const [text, date, chosen, start, due] of [
    ['자료 준비', '2026-11-24', false, '2026-11-24','2026-11-24'],
    ['자료 준비 11/28', '2026-11-24', false, '2026-11-28','2026-11-28'],
    ['자료 준비 11/25~11/28', '2026-11-24', false, '2026-11-25','2026-11-28'],
    ['자료 준비 11/28', '2026-11-24', true, '2026-11-24','2026-11-24'],
    ['자료 준비 11/28', '2026-11-26', true, '2026-11-26','2026-11-26'],
    ['자료 준비', '', true, '', ''],
  ]) { const h = harness(text,date,chosen); await h.run(); assert.equal(h.result().start,start); assert.equal(h.result().due,due); assert.equal(h.inputs.tdQuickDue.value,'2026-11-24'); }
});
test('자세히 쓰기 날짜 표시 및 일괄 추가의 기본 날짜가 연결된다', () => {
  assert.ok(src.includes("todoDateField('tdeStart', t.start || t.due || ''"));
  assert.match(src, /HOME_ACTS\.tdNew = .*sp\.due \|\| today\(\)/);
  // 여러 개 추가: 줄에 날짜가 없으면 창의 기본 기한·중요도(처음 값은 빠른 추가 칸)를 쓰고, 미리보기와 저장이 같은 계산(todoBulkRows)을 쓴다.
  assert.match(bulk, /todoDateField\('tdeBulkDue', dueNow/);
  assert.equal((bulk.match(/todoBulkRows\(\)/g) || []).length, 3, '정의 1 + 미리보기·저장');
  const a = bulk.indexOf('  function todoBulkRows()'), b = bulk.indexOf('  // ---------- 처리기 ----------');
  const inputs = {tdeBulk: {value: '- 자료 준비\n\n결과보고 11/28 !긴급'}, tdeBulkDue: {value: '2026-12-01'}, tdeBulkImp: {value: '2'}};
  const c = {R, TD: {}, today: () => '2026-11-24', $: s => inputs[s.slice(1)]};
  vm.createContext(c); vm.runInContext(bulk.slice(a, b) + '\n;globalThis.out = todoBulkRows();', c);
  const [x, y] = c.out.rows;
  assert.deepEqual([x.title, x.due, x.start, x.imp, x.own, x.line], ['자료 준비', '2026-12-01', '2026-12-01', '2', false, 0]);
  assert.deepEqual([y.title, y.imp, y.own, y.line], ['결과보고', '3', true, 2]);
  // 종류를 고르면 종류가 없는 줄만 '종류(이름)'으로, 이미 쓴 종류는 그대로
  c.TD.bulkKind = '구매'; inputs.tdeBulk.value = '발표회 다과\n보고서(발표회) 초안'; vm.runInContext(bulk.slice(a, b) + '\n;globalThis.out2 = todoBulkRows();', c);
  assert.deepEqual(c.out2.rows.map(r => r.title), ['구매(발표회 다과)', '보고서(발표회) 초안']);
});
