// 그룹웨어 응답의 칸 이름이 바뀌었을 때 0원·'비어 있음'으로 보이지 않는지, 지난해 자료를 올해로 답하지 않는지 본다. 값은 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as B from '../src/live/budget-model.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const src = read('collector.browser.js');
const cut = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); const j = s.indexOf(b, i); assert.ok(j > i, b); return s.slice(i, j); };
const collector = reply => runInNewContext(cut(src, '  class GwError', '\n\n') + cut(src, '  const str = (v', '  // 영문 낱말은') + 'const mask = str, arr = v => Array.isArray(v) ? v : [], call = async () => reply;'
  + cut(src, '  const budgetRow =', '  async function collectBudget') + cut(src, '  async function resourceBookings', '  async function resourceDetail') + '({needKey, budgetTable, resourceBookings})', {reply, kstParts: () => ({y: '2027'}), console});
const table = printList => collector({printList}).budgetTable({erpCompSeq: '1'}, {project: 'P1'});
const row = o => ({bgtCd: 'C1', bgtNm: '모의 과목', divFgNm: '세', abgtSumAm: 1000, unitAm: 400, subAm: 600, ...o});
const without = (r, ...ks) => { const o = {...r}; for (const k of ks) delete o[k]; return o; };
const shape = e => e.code === 'SHAPE_CHANGED';

test('예산: 금액 칸 이름이 바뀌면 0원으로 보이지 않고 조회 실패로 알린다', async () => {
  assert.equal((await table([row(), row()])).rows[0].balance, 600);
  for (const k of ['abgtSumAm', 'unitAm', 'subAm']) await assert.rejects(table([without(row(), k)]), shape, k);
  await assert.rejects(table([without(row(), 'abgtSumAm', 'unitAm', 'subAm')]), shape);
});
test('예산: 새해에 집행이 없어 빈 칸을 빼고 준 자료와 일부 줄만 빈 자료는 그대로 읽는다', async () => {
  const jan = await table([without(row({subAm: 1000}), 'unitAm')]); assert.deepEqual([jan.rows[0].budget, jan.rows[0].executed, jan.rows[0].balance], [1000, 0, 1000]);
  assert.equal((await table([row(), without(row(), 'unitAm')])).rows.length, 2);
  assert.equal((await table([])).rows.length, 0);
  const none = without(row(), 'abgtSumAm', 'unitAm', 'subAm'); assert.equal((await collector({printList: [none]}).budgetTable({erpCompSeq: '1'}, {project: 'P1'}, {zero: true})).rows[0].name, '모의 과목', '0원 과목까지 받는 조회는 금액 칸이 모두 빠질 수 있다');
});
test('카드·세금계산서·원장이 함께 쓰는 금액 칸 확인', () => {
  const {needKey} = collector(null);
  assert.equal(needKey([], 'sumAm').length, 0); assert.equal(needKey([{}, {sumAm: null}], 'sumAm').length, 2);
  assert.throws(() => needKey([{total: 1}], 'sumAm'), shape);
  for (const use of ["needKey(d, 'sunginAm')", "needKey(d, 'sumAm')", "needKey(d, 'unitAm')", "needKey(d.result, 'unitAm')", "needKey(arr(d && d.result), 'unitAm')"]) assert.ok(src.includes(use), use);
});
test('자원 예약: 시각을 읽지 못하면 비었다고 하지 않는다', async () => {
  const get = resultList => collector({resultList}).resourceBookings({from: '20270104', to: '20270104'}), ok = {resSeq: '1', resStartDate: '202701041000', resEndDate: '202701041100'};
  assert.equal((await get([ok])).length, 1); assert.equal((await get([])).length, 0); assert.equal((await get([ok, ok, {resSeq: '1'}])).length, 3);
  await assert.rejects(get([{resSeq: '1', begin: '202701041000'}]), shape);
});

const more = read('wc/chat/tools-more.js');
const NOW = () => ({y: 2027, m: 1, d: 4});
test('비서: 작년 연차는 지난해 원장을 읽고, 다른 해가 오면 답하지 않는다', async () => {
  const run = (leave, ok = true) => { const asked = []; return runInNewContext(cut(more, '  async function chatLastLeave', '  const CHAT_SRC_NAME') + 'chatLastLeave()', {R: {kstNow: NOW}, GW: {collect: async o => { asked.push(o); return {status: {leave: {ok}}, data: {leave}}; }}, chatSameUser: () => () => true, fmtDays: n => n + '일', leaveTypesText: () => ''}).then(r => ({r, asked})); };
  const a = await run({year: '2026', granted: 15, used: 12, remaining: 3});
  assert.equal(a.asked[0].leaveYear, '2026'); assert.match(a.r.text, /^2026년 연차는 받은 15일 가운데 12일/); assert.match(a.r.text, /넘어왔는지는 이 자료로 알 수 없습니다/);
  for (const [lv, ok] of [[{year: '2027', granted: 15, used: 0, remaining: 15}, true], [null, true], [{year: '2026', granted: 1, used: 1, remaining: 0}, false]]) assert.equal((await run(lv, ok)).r.ok, false);
});
test('비서: 아직 없는 새해 예산은 0원이라 하지 않고, 작년 예산은 해를 밝힌다', async () => {
  const rows = [{code: '1', name: '모의비', level: '관', path: '1', budget: 1000, executed: 250, balance: 750, rate: 25}];
  const run = (query, all) => { let tool; const asked = []; runInNewContext(cut(more, "  chatRegisterTool({\n    name: 'search_budget'", '  // 지난해 연차.'), {chatRegisterTool: t => { tool = t; }, R: {...B, kstNow: NOW}, S: {}, GW: {budgetAll: async o => { asked.push(o); return all; }}, won: n => String(n), pct: n => n + '%'}); return tool.run({query}).then(r => ({r, asked})); };
  const none = await run('모의비 잔액', {year: 2027, projects: [{project: 'A', name: '사업', rows: []}], empty: [], names: {}});
  assert.match(none.r.text, /2027년 예산 자료가 아직 그룹웨어에 없습니다\. 0원이라는 뜻이 아니며/);
  const fail = await run('모의비 잔액', {year: 2027, projects: [{project: 'A', name: '사업', rows: [], error: 'TIMEOUT'}], empty: [], names: {}});
  assert.doesNotMatch(fail.r.text, /아직 그룹웨어에 없습니다/, '읽지 못한 것을 없다고 하지 않는다');
  const last = await run('작년 예산 얼마 썼어', {year: 2026, projects: [{project: 'A', name: '사업', rows}], empty: [], names: {}});
  assert.equal(last.asked[0].year, 2026); assert.match(last.r.text, /^2026년 자료입니다\. 조회된 사업 1개 합계: 예산 1000원 · 집행 250원\(25%\)/); assert.match(last.r.text, /작년에 종료된 사업은 빠졌을 수/);
});
