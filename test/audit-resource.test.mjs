import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import {segBar} from './lib/ui.mjs';

const source = readFileSync(new URL('../src/live/wc/schedule/resource.js', import.meta.url), 'utf8');
const day = '20261124', next = '20261125';
// v1.70: LED 패널은 기간 예약으로 바뀌어(현황을 한 번 더 읽는다) 하루 시간표 시험은 세미나실로 한다. 기간 예약은 맨 아래 시험.
const list = [{resSeq: '1', name: '세미나실'}, {resSeq: '2', name: '회의실'}];
const booking = (start, end, title = 'LED 점검', resSeq = '1') => ({start, end, title, resSeq, who: '예약자'});
// v1.26: 예약 칸이 시간표 위로 올라갔다. 시간표는 '이 날의 예약 시간표'부터 다음 묶음(내 예약 현황·다가오는 예약) 앞까지.
const timeline = html => { const a = html.indexOf('이 날의 예약 시간표'); const ends = ['<h2 id="resMine"', '<h2>다가오는 예약'].map(m => html.indexOf(m)).filter(i => i > a); return html.slice(a, ends.length ? Math.min(...ends) : undefined); };
const flush = () => new Promise(setImmediate);

function setup(resources = list) {
  const requests = [], boards = [], errors = []; // boards: 자원별 하루 보기(모든 자원을 한 번에 읽는 조회). 예약 칸·시간표의 조회(requests)와 따로 센다
  let renders = 0;
  const c = {currentKey: 'A', sessionKey: 'A', S: {view: 'resource'}, allowed: () => true, segBar, esc: String, ic: () => '', pgh: () => '', $: () => null,
    getUserKey: () => c.sessionKey, renderMain: () => { renders++; c.resEnsure(); }, logError: (...e) => errors.push(e),
    GW: {links: {route: () => ''}, resourceList: async () => resources, resourceBookings: q => new Promise((resolve, reject) => (q.resSeqs.length > 1 ? boards : requests).push({q, resolve, reject}))},
    R: {...R, kstNow: () => ({date: '2026-11-24'})}};
  vm.createContext(c);
  vm.runInContext(source, c);
  return {c, requests, boards, errors, renders: () => renders, timeline: () => timeline(c.vResource())};
}

test('resource availability is unknown while pending and a verified empty day is free', async () => {
  const h = setup();
  const done = h.c.resLoad();
  await flush();
  assert.deepEqual(h.requests.map(r => JSON.parse(JSON.stringify(r.q))), [
    {from: day, to: day, resSeqs: ['1']}, {from: day, to: '20261224', resSeqs: ['1']},
  ]);
  assert.match(h.timeline(), /예약 현황을 조회하는 중/);
  assert.doesNotMatch(h.timeline(), /비어 있음|예약이 없습니다|가용 시간이 없습니다/);
  h.requests[0].resolve([]);
  await flush();
  assert.match(h.timeline(), /예약이 없습니다/);
  assert.match(h.timeline(), /09:00~18:00<\/b> · 비어 있음/);
  assert.match(h.c.vResource(), /다가오는 예약을 조회하는 중/);
  h.requests[1].resolve([]);
  await done;
  assert.match(h.c.vResource(), /다가오는 예약이 없습니다/);
});

test('one 09:00–10:00 LED booking leaves a gap and cannot repeat on the next day', async () => {
  const h = setup();
  const first = h.c.resLoad();
  await flush();
  const sameDay = booking(day + '0900', day + '1000');
  const otherResource = booking(day + '1000', day + '1800', '다른 자원', '2');
  for (const r of h.requests.slice(0, 2)) r.resolve([sameDay, otherResource]);
  await first;
  assert.match(h.timeline(), /09:00~10:00<\/b> · 예약됨 · LED 점검[\s\S]*10:00~18:00<\/b> · 비어 있음/);
  assert.doesNotMatch(h.timeline(), /가용 시간이 없습니다|다른 자원/);
  const second = h.c.resDay(1);
  assert.equal(h.requests[2].q.from, next);
  assert.equal(h.requests[2].q.to, next);
  assert.doesNotMatch(h.c.vResource(), /LED 점검/);
  for (const r of h.requests.slice(2)) r.resolve([sameDay]); // Ignore out-of-range rows even when the endpoint returns them.
  await second;
  assert.match(h.timeline(), /09:00~18:00<\/b> · 비어 있음/);
  assert.doesNotMatch(h.c.vResource(), /LED 점검/);
});

test('fully booked, cross-midnight and short off-grid gaps remain distinguishable', async () => {
  const h = setup();
  const first = h.c.resLoad();
  await flush();
  h.requests[0].resolve([booking('202611231500', day + '0940'), booking(day + '0941', next + '1015', '연속 예약')]);
  h.requests[1].resolve([]);
  await first;
  assert.match(h.timeline(), /00:00~09:40<\/b> · 예약됨/);
  assert.match(h.timeline(), /09:40~09:41<\/b> · 비어 있음[\s\S]*30분 단위 선택 불가/);
  assert.match(h.timeline(), /09:41~24:00<\/b> · 예약됨/);
  assert.match(h.timeline(), /원래 예약 기간 2026-11-24 09:41 ~ 2026-11-25 10:15/);
  assert.doesNotMatch(h.timeline(), /가용 시간이 없습니다|data-act="resFree"/);
  const second = h.c.resReload();
  h.requests[2].resolve([booking(day + '0900', day + '1800')]);
  h.requests[3].resolve([]);
  await second;
  assert.match(h.timeline(), /가용 시간이 없습니다/);
  assert.doesNotMatch(h.timeline(), /비어 있음|data-act="resFree"/);
});

test('late day and resource responses cannot replace the current selection', async () => {
  const h = setup();
  const staleDate = h.c.resLoad();
  await flush();
  const staleRes = h.c.resDay(1);
  const latest = h.c.resSel('2');
  h.requests[4].resolve([booking(next + '1100', next + '1200', '현재 결과', '2')]);
  h.requests[5].resolve([]);
  await latest;
  const freshRenders = h.renders();
  h.requests[0].resolve([booking(day + '0900', day + '1000', '이전 날짜')]);
  h.requests[1].reject(new Error('늦은 이전 날짜 오류'));
  h.requests[2].resolve([booking(next + '1000', next + '1100', '이전 자원')]);
  h.requests[3].resolve([]);
  await Promise.all([staleDate, staleRes]);
  assert.equal(h.renders(), freshRenders);
  assert.equal(h.errors.length, 0);
  assert.match(h.timeline(), /현재 결과/);
  assert.doesNotMatch(h.c.vResource(), /이전 날짜|이전 자원/);
});

test('session changes hide old rows and ignore pending responses before account state refresh', async () => {
  const h = setup();
  const old = h.c.resLoad();
  await flush();
  h.requests[0].resolve([booking(day + '0900', day + '1000', 'A 비공개 예약')]);
  await flush();
  assert.match(h.timeline(), /A 비공개 예약/);
  h.c.sessionKey = 'B';
  assert.doesNotMatch(h.timeline(), /A 비공개 예약/);
  h.c.resEnsure();
  assert.equal(h.requests.length, 2);
  h.c.currentKey = 'B';
  const fresh = h.c.resLoad();
  await flush();
  h.requests[2].resolve([]); h.requests[3].resolve([]);
  await fresh;
  const freshRenders = h.renders();
  h.requests[1].resolve([booking(day + '0900', day + '1000', 'A 비공개 예약')]);
  await old;
  assert.equal(h.renders(), freshRenders);
  assert.match(h.timeline(), /예약이 없습니다/);
  assert.doesNotMatch(h.c.vResource(), /A 비공개 예약/);
});

test('timeout and malformed data stay unknown, upcoming success is independent, and retry recovers', async () => {
  const h = setup();
  const pending = h.c.resLoad();
  await flush();
  h.requests[0].reject(Object.assign(new Error('응답 시간 초과'), {code: 'TIMEOUT'}));
  h.requests[1].resolve([booking(next + '1100', next + '1200', '내일 예약')]);
  await pending;
  assert.match(h.timeline(), /가용 시간을 확인할 수 없습니다.*응답 시간 초과/);
  assert.match(h.timeline(), /다시 시도/);
  assert.doesNotMatch(h.timeline(), /예약이 없습니다|가용 시간이 없습니다|data-act="resFree"/);
  assert.match(h.c.vResource(), /내일 예약/);
  const malformed = h.c.resReload();
  h.requests[2].resolve([booking(day + '0961', day + '1100')]);
  h.requests[3].resolve(null);
  await malformed;
  assert.match(h.timeline(), /날짜·시간을 확인할 수 없는 응답/);
  assert.match(h.c.vResource(), /다가오는 예약을 확인할 수 없습니다/);
  const retry = h.c.resReload();
  h.requests[4].resolve([]); h.requests[5].reject(new Error('별도 조회 실패'));
  await retry;
  assert.match(h.timeline(), /09:00~18:00<\/b> · 비어 있음/);
  assert.doesNotMatch(h.timeline(), /별도 조회 실패/);
  assert.match(h.c.vResource(), /다가오는 예약을 확인할 수 없습니다.*별도 조회 실패/);
});


test('취소·반려는 기본 목록에서 숨기고 이력 보기로 복원한다', async () => {
  const h = setup();
  const s = h.c.resState();
  s.date = day; s.list = list; s.sel = '1'; s.request = {owner:'A',date:day,sel:'1'}; s.bookings = []; s.upcoming = [];
  s.mine = [{start:day+'0900',end:day+'1000',title:'유효 예약',name:'차량',status:'CO'}, {start:day+'1100',end:day+'1200',title:'취소 예약',name:'차량',status:'CA'}, {start:day+'1300',end:day+'1400',title:'반려 예약',name:'차량',status:'RJ'}];
  let html = h.c.vResource();
  assert.match(html, /유효 예약/); assert.doesNotMatch(html, /취소 예약|반려 예약/); assert.match(html, /취소·반려 보기 2건/);
  h.c.resHistory(); html = h.c.vResource();
  assert.match(html, /취소 예약/); assert.match(html, /반려 예약/); assert.match(html, /취소·반려 숨기기/);
});

test('LED 패널은 기간 예약: 현황을 400일 범위로 한 번 더 읽고 기간 칸·겹침 안내를 보인다', async () => {
  const h = setup([{resSeq: '7', name: '1층 LED패널(2)'}]);
  const done = h.c.resLoad();
  await flush();
  const qs = h.requests.map(r => JSON.parse(JSON.stringify(r.q)));
  assert.equal(qs.length, 3);
  assert.deepEqual(qs[2], {from: day, to: '20271229', resSeqs: ['7']});
  for (const r of h.requests) r.resolve([]);
  await done;
  const html = h.c.vResource();
  assert.match(html, /기간으로 예약/);
  assert.match(html, /data-act="resPDur"/);
  assert.doesNotMatch(html, /id="resStart"/);
  const s = h.c.resState();
  assert.ok(s.pform.sd && s.pform.ed > s.pform.sd, '기본 기간이 채워진다');
  s.span = [{start: s.pform.sd + '0000', end: s.pform.ed + '2359', title: '홍보', who: '예약자'}];
  assert.match(h.c.resFormState().text, /홍보\(예약자\) 예약과 겹칩니다/);
  assert.equal(h.c.resFormState().ok, false);
});

test('내 예약 조회는 늦은 이전 응답보다 최신 응답을 우선한다', async () => {
  const h = setup(), pending = [];
  h.c.GW.myReservations = () => new Promise(resolve => pending.push(resolve));
  const s = h.c.resState(), old = h.c.resLoadMine(s), fresh = h.c.resLoadMine(s);
  pending[1]([{title:'최신'}]); await fresh;
  pending[0]([{title:'오래됨'}]); await old;
  assert.equal(s.mine[0].title, '최신');
});

test('자원별 하루 보기: 늦어도 예약을 막지 않고, 읽기 전에는 비었다고 하지 않으며, 모르는 자원이 섞이면 보이지 않는다', async () => {
  const board = h => (h.c.vResource().match(/<section class="card2 rb"[\s\S]*?<\/section>/) || [''])[0];
  const h = setup(), first = h.c.resLoad();
  await flush();
  assert.deepEqual(JSON.parse(JSON.stringify(h.boards.map(b => b.q))), [{from: day, to: day, resSeqs: ['1', '2']}]);
  for (const r of h.requests) r.resolve([]);
  await first; // 하루 보기의 답이 아직 없어도 예약 화면은 끝난다
  assert.match(h.timeline(), /비어 있음/); assert.match(board(h), /확인 중/); assert.doesNotMatch(board(h), /비어 있음/);
  h.boards[0].resolve([booking(day + '0900', day + '1200', '이사회', '2')]);
  await flush();
  assert.match(board(h), /세미나실<small>비어 있음[\s\S]*회의실<small>예약 1건[\s\S]*이사회 · 예약자/);
  const second = h.c.resReload(); h.boards[1].resolve([booking(day + '0900', day + '1000', '?', '9')]); for (const r of h.requests.slice(2)) r.resolve([]);
  await second; await flush();
  assert.equal(board(h), ''); assert.match(h.timeline(), /비어 있음/);
});
