// v1.233 복지휴가 잔여·메일 용량·보낸 메일 수신확인. 이름과 주소는 지어낸 것이다.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {welfareLeaveView} from '../src/live/attendance-model.mjs';
import {mailQuotaView, mailReceiptSummary} from '../src/live/briefing.mjs';
const read = p => fs.readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const col = read('collector.browser.js');
const cut = (a, b) => { const s = col.indexOf(a), e = col.indexOf(b, s); assert.ok(s >= 0 && e > s, a); return col.slice(s, e); };
const base = {arr: a => Array.isArray(a) ? a : [], num: v => Number(v) || 0, str: (v, n = 300) => v == null ? '' : String(v).slice(0, n), mask: v => String(v ?? ''), LINKS: {route: v => v}, ROUTES: {leave: 'leave', welfare: 'welfare', mail: 'mail'}, GwError: class extends Error {}};
const plain = v => JSON.parse(JSON.stringify(v));
const grant = (kind, rest, start, end, fixed = true) => ({kind, rest, start, end, fixed});

test('복지휴가: 종류별로 모으고 연차 원장과 겹칠 수 있는 종류를 표시한다', () => {
  const v = welfareLeaveView([grant('보상휴가', 0.5, '20260130', '22991130'), grant('보상휴가', 1, '20260329', '23000131'), grant('장기근속휴가', 15, '20260101', '20351231')], '2026-12-25');
  assert.deepEqual(v.map(k => [k.kind, k.rest, k.end, k.overlap]), [['장기근속휴가', 15, '20351231', false], ['보상휴가', 1.5, '', true]]);
});
test('복지휴가: 가장 이른 마감과 그날 끝나는 일수, 지난 부여·시작 전·확정 전을 나눈다', () => {
  const v = welfareLeaveView([grant('생일휴가', 1, '20260101', '20261231'), grant('생일휴가', 2, '20260101', '20270630'), grant('생일휴가', 5, '20250101', '20251231'), grant('생일휴가', 1, '20270101', '20271231'), grant('생일휴가', 1, '20260101', '20271231', false)], '20261225');
  assert.equal(v.length, 1);
  assert.deepEqual([v[0].rest, v[0].end, v[0].endRest, v[0].daysLeft, v[0].future], [3, '20261231', 1, 6, 2]);
});
test('복지휴가: 읽지 못했거나 숫자·날짜를 믿을 수 없으면 0일이 아니라 null', () => {
  assert.equal(welfareLeaveView(null, '20261225'), null);
  assert.equal(welfareLeaveView([grant('장기근속휴가', null, '20260101', '20351231')], '20261225'), null);
  assert.equal(welfareLeaveView([grant('장기근속휴가', 15, '', '20351231')], '20261225'), null);
  assert.deepEqual(welfareLeaveView([], '20261225'), []);
});
test('메일 용량: 85%·95% 경계와 읽지 못한 값', () => {
  const G = 2 ** 30;
  assert.deepEqual(mailQuotaView({used: 2848378559, max: 3 * G}), {pct: 88, text: '2.65GB / 3GB', level: 'warn'});
  assert.equal(mailQuotaView({used: 0.84 * G, max: G}).level, '');
  assert.equal(mailQuotaView({used: 0.96 * G, max: G}).level, 'high');
  for (const q of [null, undefined, {}, {used: 1, max: 0}, {used: NaN, max: G}]) assert.equal(mailQuotaView(q), null);
});
test('수신확인: 발송취소·삭제는 안 읽음으로 세지 않고, 빠진 사람은 확인 불가로 남긴다', () => {
  const r = mailReceiptSummary({count: 6, people: ['read', 'unread', 'canceled', 'deleted', 'unknown'].map(state => ({state}))});
  assert.deepEqual([r.count, r.read, r.unread.length, r.canceled, r.deleted, r.unknown], [6, 1, 1, 1, 1, 2]);
  assert.equal(r.text, '6명 중 1명 읽음 · 발송취소 1명 · 삭제됨 1명 · 확인 불가 2명');
});
test('수집기 sentReceipts: 보낸메일함 번호로 수신확인함을 부르고 상태 코드를 옮긴다', async () => {
  const calls = [], rec = (x, o = {}) => ({toEmail: 'a@example.org', toAddrName: '가나다', readmail: x, ...o});
  const call = (p, b) => { calls.push([p, b]); return Promise.resolve(p === '/mail/mail000A01' ? {mailboxList: [{name: 'INBOX', mboxSeq: 1}, {name: 'SENT', mboxSeq: 9}]} : {TotalRecordCount: 6, Records: [rec(0), rec(1), rec(2), rec(3), rec(null), {listCnt: 5, subList: [rec(0), rec(1), rec(2), rec(3)]}]}); };
  const d = await vm.runInNewContext(cut('  async function sentReceipts', '  // A subject match') + '; sentReceipts()', {...base, call});
  assert.deepEqual([calls[1][1].boxName, calls[1][1].mboxSeq, calls[1][1].listType], ['RECEPTION', 9, 'receipt']);
  assert.deepEqual(plain(d.rows.slice(0, 5).map(r => r.people[0].state)), ['unread', 'read', 'canceled', 'unread', 'unknown']);
  assert.deepEqual(plain(d.rows[5].people.map(p => p.state)), ['unread', 'read', 'canceled', 'deleted']);
  assert.equal(d.rows[5].count, 5);
});
test('수집기 mailQuota: 값이 비면 0이 아니라 null', async () => {
  const run = d => vm.runInNewContext(cut('  async function mailQuota', '  async function collectMail') + '; mailQuota()', {...base, call: () => Promise.resolve(d)});
  assert.deepEqual(plain(await run({lmailboxsize: 10, lmailboxmaxsize: 20})), {used: 10, max: 20});
  for (const d of [null, {}, {lmailboxsize: null, lmailboxmaxsize: 20}, {lmailboxsize: '', lmailboxmaxsize: 20}, {lmailboxsize: 1, lmailboxmaxsize: 0}]) assert.equal(await run(d), null);
});
test('수집기 welfareLeave: 내 사번 줄만 남기고, 실패해도 연차 조회를 막지 않는다', async () => {
  const code = cut('  async function collectLeave', '  // 2026-11-25: 예산구분');
  const led = Object.fromEntries('basicDy belowBasicDy basicAdjustDy addDy etcDy rewDy changeDy boBasicDy boRewDy boChangeDy useDy useRewDy useChangeDy appProcessDy'.split(' ').map(k => [k, 1]));
  const run = wf => vm.runInNewContext(code + "; collectLeave({erpCompSeq: '1', erpEmpSeq: 'e1'}, {})", {...base, ymd: () => '20260210', kstParts: () => ({y: '2026', m: '02', d: '10'}), call: (p, b) => p.includes('hrd1220') ? wf(b) : Promise.resolve(p.endsWith('02') ? [led] : [])});
  let body; const row = {empCd: 'e1', atNm: '장기근속휴가', startDt: '20260101', endDt: '20351231', grantCnt: 15, useCnt: 0, restCnt: '15', approState: '2'};
  const ok = await run(b => { body = b; return Promise.resolve([row, {...row, empCd: 'e2'}]); });
  assert.deepEqual(plain(ok.welfare), [{kind: '장기근속휴가', start: '20260101', end: '20351231', granted: 15, used: 0, rest: 15, fixed: true}]);
  assert.equal(body.searchStartDt + body.searchEndDt, '2026020120260228');
  assert.deepEqual(plain(body.empCdList), ['e1']);
  const bad = await run(() => Promise.reject(new Error('x')));
  assert.equal(bad.welfare, null); assert.ok(Number.isFinite(bad.remaining));
});
test('화면: 받는 사람 이름과 제목을 이스케이프하고 안 읽은 주소만 복사한다', () => {
  const c = {currentKey: 'me', Date, hhmm: () => '10:00', $: () => null, S: {view: 'mail', mailFilter: 'receipt', raw: {data: {mail: {quota: null}}}}, R: {mailReceiptSummary, mailQuotaView}, tip: () => '', segBar: (...a) => a[2].map(x => x.join(':')).join('|'), mailWhen: String, esc: v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    rows: [{subject: '<b>제목', count: 2, people: [{name: '<img>', email: 'u@example.org', state: 'unread'}, {name: '읽은이', email: 'r@example.org', state: 'read'}]}, {subject: '취소', count: 1, people: [{state: 'canceled'}]}]};
  vm.runInNewContext(read('wc/work/mail-receipt.js') + "; Object.assign(MRC, {owner: 'me', at: Date.now(), data: {rows}}); this.out = mailReceiptHtml(); this.quota = mailQuotaHtml(); S.raw.data.mail = {}; this.none = mailQuotaHtml(); MRC.data = {rows: [{subject: '모름', count: 1, people: [{state: 'unknown'}]}]}; this.lost = mailReceiptHtml(); S.error = 'x'; S.raw.data.mail = {quota: {used: 1, max: 2}}; this.stale = mailQuotaHtml(); this.getUserKey = () => 'you'; this.live = mailReceiptHtml(); currentKey = 'other'; this.other = mailReceiptHtml();", c);
  assert.match(c.lost, /상태 확인 불가 1통/); assert.match(c.lost, /확인된 범위에는/);
  assert.match(c.stale, /확인 불가/, '새로 고침이 실패하면 예전 용량을 지금 값처럼 보이지 않는다');
  assert.doesNotMatch(c.live, /모름/, '다른 계정으로 다시 로그인하면 바로 가린다');
  assert.match(c.out, /left:안 읽은 사람 있음:1\|all:전체:2/);
  assert.match(c.out, /&lt;b>제목/);
  assert.doesNotMatch(c.out, /<img>|r@example\.org/);
  assert.match(c.out, /data-act="copy" data-v="u@example\.org"/);
  assert.match(c.quota, /메일 용량 확인 불가/);
  assert.equal(c.none, '');
  assert.doesNotMatch(c.other, /제목|example/, '계정이 바뀌면 앞 사람의 목록을 보이지 않는다');
});
