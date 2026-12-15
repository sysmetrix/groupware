// v1.169: 화면을 열 때 따로 읽는 자료(자원 목록·예약 현황·예산 원장 내역 등)의 모양 검사와 진단 목록.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {contractCheckOnDemand, contractOdRows, CONTRACT_OD_LABEL} from '../src/live/contract.mjs';

const rd = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');

test('자원 목록: 비어 있으면 읽지 못한 것으로 본다(수집기는 모양이 달라도 빈 목록을 돌려준다)', () => {
  assert.equal(contractCheckOnDemand('resourceList', []).ok, false);
  assert.match(contractCheckOnDemand('resourceList', []).issues[0].detail, /하나도 읽지 못했습니다/);
  assert.equal(contractCheckOnDemand('resourceList', [{resSeq: '1', name: '회의실'}, {resSeq: '2', name: '차량'}, {resSeq: '3', name: '강당'}]).ok, true);
  assert.equal(contractCheckOnDemand('resourceList', null).ok, false);
});

test('자원 예약 현황: 빈 목록은 정상, 시작·종료가 대부분 비면 문제, 자원 번호는 보지 않는다', () => {
  assert.equal(contractCheckOnDemand('resourceBookings', []).ok, true);
  const okRows = [1, 2, 3].map(i => ({resSeq: '', start: '2026121409' + i, end: '2026121410' + i}));
  assert.equal(contractCheckOnDemand('resourceBookings', okRows).ok, true);
  const bad = [1, 2, 3].map(i => ({resSeq: String(i), start: '', end: ''}));
  const r = contractCheckOnDemand('resourceBookings', bad);
  assert.equal(r.ok, false); assert.deepEqual(r.areas, ['schedule']);
  assert.equal(contractCheckOnDemand('resourceBookings', {}).ok, false);
});

test('예산 원장 내역: 서버 합계가 있는데 한 줄도 없거나 날짜·과목이 대부분 비면 문제', () => {
  assert.equal(contractCheckOnDemand('budgetLedger', {rows: [], sum: 0}).ok, true, '합계 0이면 내역 없음이 정상');
  const empty = contractCheckOnDemand('budgetLedger', {rows: [], sum: 1200000});
  assert.equal(empty.ok, false); assert.match(empty.issues[0].detail, /내역을 한 줄도/);
  const rows = [1, 2, 3].map(i => ({date: '2026120' + i, code: '노121', amount: 1000}));
  assert.equal(contractCheckOnDemand('budgetLedger', {rows, sum: 3000}).ok, true);
  assert.equal(contractCheckOnDemand('budgetLedger', {rows: rows.map(r => ({...r, date: '', code: ''})), sum: 3000}).ok, false);
  assert.equal(contractCheckOnDemand('budgetLedger', null).ok, false);
});

test('진단 목록: 읽지 않은 화면, 정상, 확인 필요를 구분한다', () => {
  const rows = contractOdRows({resourceList: {ok: true, at: 1}, budgetLedger: {ok: false, at: 2, issues: [{where: '예산 원장 내역', detail: '서버 합계는 5인데 내역을 한 줄도 읽지 못했습니다'}]}});
  assert.deepEqual(rows.map(r => r.kind), Object.keys(CONTRACT_OD_LABEL));
  const by = k => rows.find(r => r.kind === k);
  assert.equal(by('cardUsage').state, 'unread');
  assert.equal(by('resourceList').state, 'ok');
  assert.equal(by('budgetLedger').state, 'check');
  assert.match(by('budgetLedger').text, /내역을 한 줄도/);
  assert.equal(contractOdRows(null).every(r => r.state === 'unread'), true);
});

test('contractNote: 결과를 S.contractOd 에 남기고 같은 문제는 오류 기록에 한 번만 적는다', () => {
  const src = rd('wc/core/data.js');
  const fn = src.match(/function contractNote\(kind, payload\) \{[\s\S]*?\n  \}\n/)[0];
  const logs = [];
  const ctx = {S: {}, logError: (w, m) => logs.push(w + ':' + m), R: {contractCheckOnDemand}};
  vm.runInNewContext(fn + '\nthis.note = contractNote;', ctx);
  assert.equal(ctx.note('resourceList', []).ok, false);
  assert.equal(ctx.S.contractOd.resourceList.ok, false);
  ctx.note('resourceList', []);
  assert.equal(logs.length, 1, '같은 문제는 한 번만');
  assert.equal(ctx.note('resourceList', [{resSeq: '1', name: 'a'}, {resSeq: '2', name: 'b'}, {resSeq: '3', name: 'c'}]).ok, true);
  assert.equal(ctx.S.contractOd.resourceList.ok, true);
  assert.equal(ctx.note('cardUsage', {rows: []}).ok, true);
  const bare = {S: {}, logError() {}, R: {}};
  vm.runInNewContext(fn + '\nthis.note = contractNote;', bare);
  assert.equal(bare.note('x', 1).ok, true, '검사 함수가 없으면 문제없음');
});

test('연결: 화면 조각이 읽은 자료를 contractNote 로 검사하고 진단이 목록을 보인다', () => {
  assert.match(rd('wc/schedule/resource.js'), /contractNote\('resourceList'/);
  assert.match(rd('wc/schedule/resource.js'), /contractNote\('resourceBookings'/);
  assert.match(rd('wc/budget/budget.js'), /contractNote\('budgetLedger'/);
  for (const [f, k] of [['budget/card.js', 'cardUsage'], ['budget/etax.js', 'etaxInvoices'], ['todo/todo.js', 'todoList']]) assert.match(rd('wc/' + f), new RegExp(`contractNote\\('${k}'`));
  assert.match(rd('wc/safety/governance.js'), /R\.contractOdRows\(S\.contractOd\)/);
});