// v1.242 뒤 보완: 결의 전으로 남은 증빙을 결의 원장과 견주어, 이미 결의한 건을 할 일로 세지 않는다. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as CU from '../src/live/card-usage.mjs';

const card = (date, amount, approvalNo, extra = {}) => ({date, amount, approvalNo, place: '예시상점', card: '예시카드', status: 'open', resolution: '', ...extra});
const inv = (date, sum, extra = {}) => ({date, sum, balance: sum, status: 'open', supplier: '예시업체', resolution: '', ...extra});
const led = (date, seq, amount, desc = '예시 구입비 지급') => ({date, seq, amount, desc});

test('같은 금액의 결의를 가까운 날짜로 한 번씩만 짝짓고, 다른 증빙에 연결된 결의는 쓰지 않는다', () => {
  const a = card('20260105', 5000, '1'), b = card('20260110', 5000, '2'), c = card('20260110', 5000, '3'), d = card('20260301', 7000, '4'), linked = card('20260301', 7000, '5', {status: 'done', resolution: '20260302 - 9'});
  const m = CU.evidenceSettled([a, b, c, d, linked], [led('20260106', 1, 5000), led('20260111', 2, 5000), led('20260302', 9, 7000)]);
  assert.equal(m.get(a).seq, 1); assert.equal(m.get(b).seq, 2); assert.equal(m.has(c), false, '결의가 두 건이면 카드도 두 건만'); assert.equal(m.has(d), false, '이미 다른 카드에 연결된 결의');
});
test('증빙일 3일 전부터 60일 뒤까지만, 취소된 결제와 음수·일부 결의는 짝짓지 않는다', () => {
  const near = card('20260110', 100, '1'), late = card('20260110', 200, '2'), pay = card('20260110', 300, '3'), back = card('20260111', -300, '3'), part = inv('20260110', 400, {status: 'partial', balance: 100});
  const m = CU.evidenceSettled([near, late, pay, back, part], [led('20260107', 1, 100), led('20260312', 2, 200), led('20260110', 3, 300), led('20260111', 4, -300), led('20260110', 5, 400)]);
  assert.deepEqual([...m.keys()], [near]);
});
test('지출 점검: 결의가 있는 카드는 판단할 일에서 빼고 따로 돌려주며, 원장을 못 읽었으면 모두 남긴다', () => {
  const rows = [card('20260105', 5000, '1'), card('20260110', 6000, '2')], bills = [inv('20260105', 9000), inv('20260106', 8000)], m = CU.evidenceSettled([...rows, ...bills], [led('20260106', 1, 5000), led('20260107', 2, 9000)]);
  const r = CU.exaReport({cards: rows, invoices: bills, settled: m, today: '20260201'});
  assert.deepEqual([r.decide, r.items.length, r.done.length, r.done[0].card.approval], [1, 1, 1, '1']); assert.deepEqual([r.etax.count, r.etax.amount, r.etax.settled], [1, 8000, 1]);
  const all = CU.exaReport({cards: rows, invoices: bills, today: '20260201'}); assert.deepEqual([all.decide, all.done.length, all.etax.count, all.etax.settled], [2, 0, 2, null]);
});
test('건의·품의와 금액이 같아도 이미 결의가 있으면 자동 작성을 권하지 않는다', () => {
  const c = card('20260110', 5000, '1'), ask = {id: 'a', docNo: '예시-1', title: '예시 구입 건의', date: '2026-01-08', amount: 5000}, m = CU.evidenceSettled([c], [led('20260111', 1, 5000)]);
  const x = CU.exaReport({cards: [c], pending: [ask], settled: m, today: '20260120'}).items[0];
  assert.equal(x.level, 'decide'); assert.match(x.why, /같은 금액의 결의\(01\/11/); assert.doesNotMatch(x.why, /자동 작성할 수 있습니다/);
  assert.equal(CU.exaReport({cards: [c], pending: [ask], today: '20260120'}).items[0].level, 'todo');
});
test('화면: 원장을 읽지 못한 때를 밝히고, 단정하지 않는다', () => {
  const s = readFileSync(new URL('../src/live/wc/budget/expense-audit.js', import.meta.url), 'utf8'), c = readFileSync(new URL('../src/live/wc/budget/card.js', import.meta.url), 'utf8');
  assert.match(s, /결의 원장을 조회하지 못해 이미 결의한 건이 섞여 있을 수 있습니다/); assert.match(s, /증빙만 연결되지 않은 것으로 보입니다/); assert.match(c, /같은 금액의 결의 있음/);
});
