import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// 화면에만 있던 조회를 비서 도구로 옮긴 것(chat/tools-records.js). 자료는 모두 지어낸 것이다.
const src = readFileSync(new URL('../src/live/wc/chat/tools-records.js', import.meta.url), 'utf8');
const env = (GW = {}, extra = {}) => {
  const tools = {}, ctx = {GW, S: {}, store: {get: (k, d) => d}, today: () => '2026-12-26', allowed: () => true, chatRegisterTool: d => { tools[d.name] = d; }, chatLim: (v, d, max) => Math.min(Math.max(Math.floor(Number(v)) || d, 1), max), chatDateArg: v => (/^\d{4}-\d\d-\d\d$/.test(v) ? v : ''), chatCut: (s, n) => String(s).slice(0, n),
    csFail: (what, e, cards = []) => ({ok: false, text: what + ' 읽지 못했습니다', cards}), csNone: w => ({ok: false, text: w + ' 조회가 없습니다'}), chatSameUser: () => () => true, CHAT_SWITCHED: '바뀜', draftTempUrl: id => 'https://gw.example/' + id, won: n => Number(n).toLocaleString('ko-KR'), ymd8: s => (/^\d{8}/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s || ''), loadRouting: async () => null, ...extra};
  runInNewContext("'use strict';" + src, ctx); return {tools, ctx};
};
const items = r => r.cards.find(c => c.type === 'list').items;

test('임시보관 문서: 제목으로 거르고, 못 읽으면 0건이라고 하지 않는다', async () => {
  const e = env({tempDocs: async () => [{docId: '1', title: '예시 운영계획', at: '2026-12-25 10:00', files: 2}, {docId: '2', title: '다른 문서', at: '2026-12-24 10:00', files: null}]}), r = await e.tools.list_temp_docs.run({query: '운영 계획'});
  assert.equal(r.data.count, 1); assert.match(items(r)[0].sub, /첨부 2개/); assert.ok(!('llm' in r)); assert.equal((await env({tempDocs: async () => { throw new Error('x'); }}).tools.list_temp_docs.run({})).ok, false);
});
test('배부·접수 이력: 비어 있으면 확인하지 못했다고 하고, 한쪽만 비면 빠졌을 수 있다고 알린다', async () => {
  const row = {title: '예시 공문', sendOrg: '예시시', toDept: '예시팀', toEmp: '', date: '2026-12-01 09:00'}, run = v => env({routingHistory: async () => ({})}, {loadRouting: async () => v}).tools.list_routing.run({});
  assert.equal((await run(null)).ok, false); assert.equal((await run({dist: [], dept: []})).ok, false);
  const r = await run({dist: [row], dept: []}); assert.equal(r.data.count, 1); assert.equal(r.data.partial, true); assert.match(r.text, /접수 이력은 조회되지 않아/); assert.equal((await run({dist: [row], dept: [row]})).data.partial, false);
});
test('이전에 읽은 접수 이력이 있어도 이번 실패를 알린다', async () => {
  const r = await env({routingHistory: async () => ({})}, {loadRouting: async () => ({
    dist: [{date: '2026-12-01'}], dept: [{date: '2026-12-02'}], failed: ['dept']
  })}).tools.list_routing.run({});
  assert.equal(r.data.partial, true);
  assert.match(r.text, /접수 이력은 조회되지 않아/);
});
test('내 예약 안내는 더 읽을 수 있는지에 따라 달라진다', async () => {
  const run = rows => env({myReservations: async () => rows}).tools.list_my_reservations.run({});
  assert.doesNotMatch((await run([])).text, /50건|더 있을/);
  const r = await run(Object.assign([], {more: true}));
  assert.match(r.text, /예약이 더 있을 수 있습니다/);
  assert.doesNotMatch(r.text, /0건입니다/);
});
test('내 자원 예약: 취소·반려는 건수에서 빼고 따로 적는다', async () => {
  const b = (status, d) => ({name: '예시 차량', title: '점검', start: d + '0900', end: d + '1200', status}), r = await env({myReservations: async () => [b('CA', '20261230'), b('RC', '20261228')]}).tools.list_my_reservations.run({});
  assert.equal(r.data.count, 1); assert.match(r.text, /취소·반려 1건/); assert.deepEqual(Array.from(items(r), x => x.badge), ['예약 완료', '취소']); assert.match(items(r)[0].sub, /2026-12-28 09:00~12:00/);
});
const budget = (over = {}) => ({budgetCatalog: async () => [{project: 'Z101', name: '예시 운영'}, {project: 'Z102', name: '예시 활동'}],
  budgetProject: async () => ({rows: [{code: '사1', name: '강사수당', level: '세', path: '사|사1', executed: 300}, {code: '사2', name: '재료비', level: '세', path: '사|사2', executed: 50}, {code: '세입1', name: '보조금', level: '세', path: '세입|세입1', executed: 900}, {code: '사', name: '사업비', level: '관', path: '사', executed: 350}]}),
  budgetLedger: async ({bgtCd}) => { const rows = {사1: [{date: '20261201', desc: '강사비', amount: 100, docNo: ''}, {date: '20261105', desc: '강사비', amount: 200, docNo: ''}], 사2: [{date: '20261202', desc: '재료', amount: 50, docNo: ''}], 세입1: [{date: '20260101', desc: '보조금', amount: 900, docNo: ''}]}[bgtCd]; return {rows, checkSum: rows.reduce((s, x) => s + x.amount, 0)}; }, ...over});
test('집행 내역: 세입을 섞지 않고, 과목·월로 거르며, 여러 사업이면 묻는다', async () => {
  const t = env(budget()).tools.get_budget_ledger, all = await t.run({project: 'z101'}); assert.deepEqual([all.data.count, all.data.sum, all.data.partial], [3, 350, false]); assert.ok(!items(all).some(x => x.title === '보조금'));
  assert.deepEqual([(await t.run({project: 'Z101', month: '2026-12'})).data.sum, (await t.run({project: 'Z101', item: '강사'})).data.sum, (await t.run({project: 'Z101', item: '사업비'})).data.sum], [150, 300, 350]);
  const many = await t.run({project: '예시'}); assert.equal(many.ok, false); assert.equal(items(many).length, 2); assert.equal((await t.run({project: 'Z101', item: '보조금'})).ok, false); assert.equal((await t.run({project: 'Z101', month: '12월'})).ok, false); assert.equal((await t.run({project: '없음'})).ok, false);
});
test('집행 내역: 일부를 못 읽거나 합계가 다르면 그렇다고 적고, 모두 못 읽으면 실패로 답한다', async () => {
  const ok = budget().budgetLedger, part = await env(budget({budgetLedger: async a => { if (a.bgtCd === '사2') throw new Error('x'); return ok(a); }})).tools.get_budget_ledger.run({project: 'Z101'}); assert.match(part.text, /1개는 읽지 못해/); assert.equal(part.data.partial, true);
  const odd = await env(budget({budgetLedger: async () => ({rows: [], checkSum: 0})})).tools.get_budget_ledger.run({project: 'Z101'}); assert.match(odd.text, /2개는 내역 합계가 집행액과 달라/); assert.equal((await env(budget({budgetLedger: async () => { throw new Error('x'); }})).tools.get_budget_ledger.run({project: 'Z101'})).ok, false);
});
test('지출결의서: 기간과 상태로 거르고 합계를 낸다', async () => {
  const asked = [], t = env({expenseList: async q => { asked.push({...q}); return [{date: '20261220', seq: 1, title: '예시', amount: 1000, state: 'temp'}, {date: '2026-12-10', seq: 2, title: '예시2', amount: 500, state: 'done'}]; }}).tools.list_expense_docs;
  const r = await t.run({state: 'temp'}); assert.deepEqual(asked[0], {from: '2026-11-26', to: '2026-12-26'}); assert.equal(r.data.count, 1); assert.match(r.text, /1,000원/); assert.match(items(r)[0].sub, /^2026-12-20 1번/); assert.equal((await t.run({from: '2026-12-31', to: '2026-12-01'})).ok, false);
});
test('정책 동향: 지난 마감은 빼고 가까운 마감부터, 받아 둔 것이 없으면 없다고 단정하지 않는다', async () => {
  const at = Date.UTC(2026, 11, 26), cache = {grantall: {at, rows: [{name: '늦은 공모', org: '예시부', due: '20270110'}, {name: '지난 공모', due: '20261201'}, {name: '빠른 공모', due: '20261228'}]}, 'notice:예시': {at, rows: [{name: '지난 예고', date: '20261201', due: '20261201'}, {name: '남은 예고', date: '20261230', due: '20261230'}]}, pop: {at}};
  const t = env({}, {S: {policy: {cache}}}).tools.get_policy_trends, g = await t.run({}); assert.deepEqual(Array.from(items(g), x => x.title), ['빠른 공모', '늦은 공모']); const n = await t.run({kind: 'notice'}); assert.deepEqual(Array.from(items(n), x => x.title + x.sub), ['남은 예고마감 2026-12-30']);
  assert.equal((await t.run({kind: 'bill'})).ok, false); assert.equal((await t.run({query: '늦은'})).data.count, 1);
});
