// 주제 비교: 정해 둔 18개 주제를 모두 견주되, 고른 적 없는 주제는 비교를 열 때 하루 한 번 달별 건수만 받는다. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

const root = new URL('../src/live/wc/', import.meta.url), files = JSON.stringify(JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'))).match(/policy\/[\w-]+\.js/g);
const code = (await Promise.all(files.map(f => readFile(new URL(f, root), 'utf8')))).join('\n');
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[m]);
const KEY = 'abcdefabcdefabcdefabcdefabcdef12', row = (id, date) => ({id, name: '예시법 ' + id, date, result: '', committee: ''});
function app({key = KEY, reply = w => ({ok: true, rows: [row(w + '1', '20261110'), row('같은 의안', '20261011'), row(w + '2', '20260303')]})} = {}) {
  const mem = {policyKeys: key ? {assembly: key} : {}}, asked = [], puts = [], clock = {now: Date.UTC(2026, 11, 22, 3)};
  class D extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } }
  const env = {R, S: {view: 'policy'}, HOME_ACTS: {}, esc, ic: () => '', Date: D, today: () => '2026-12-22', window: {document: {documentElement: {getAttribute: () => null}}, location: {origin: 'x'}}, store: {get: (k, d) => mem[k] ?? d, set: (k, v) => { puts.push(k); mem[k] = v; return true; }}, root: {getElementById: () => null, querySelector: () => null, querySelectorAll: () => []}, $: () => null, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, renderMain() {}, renderNav() {}, toast() {}, copyText() {}, chartTable: () => '', pgh: t => t, logError() {}, asked, reply};
  const api = new Function('env', `with (env) { ${code}\n polBillsWord = async (w, k) => { asked.push(w); return reply(w); }; return {vPolicy, policyState, polCmpLoad, polCmpMatrix, polCtx, polCacheTidy, policyHomeHtml, HOME_ACTS}; }`)(env), p = api.policyState();
  for (const t of R.POLICY_TOPICS) p.cache['bill:' + t.label] = {ok: true, full: !!key, at: clock.now, sig: 's', total: 2, rows: [row('a', '20261110'), row('b', '20260210')]};
  return {...api, p, mem, asked, puts, clock, more: R.POLICY_TOPICS_MORE.flatMap(t => t.words)};
}

test('18개 주제를 모두 견주고, 여러 낱말에 걸린 의안은 한 번만 세며, 목록이 아니라 달별 건수만 남긴다', async () => {
  const a = app(); await a.polCmpLoad(false);
  assert.deepEqual(a.asked.slice().sort(), a.more.slice().sort());
  const m = a.polCmpMatrix(a.polCtx()), child = m.find(r => r.id === 'child'), n = R.policyTopic('child').words.length;
  assert.equal(m.length, 18); assert.ok(m.every(r => r.trend && r.trend.full));
  assert.deepEqual([child.total, child.trend.recent3], [n * 2 + 1, n + 1]);
  assert.doesNotMatch(JSON.stringify(a.mem.policyCache.cmpall), /예시법|같은 의안/); assert.ok(JSON.stringify(a.p.cache.cmpall).length < 4000);
  a.p.role = 'plan'; a.HOME_ACTS.polAnTab(null, 'cmp'); const h = a.vPolicy();
  assert.match(h, /18개 주제 가운데/); assert.equal((h.match(/data-act="polCmpPick"/g) || []).length, 18); assert.doesNotMatch(h, /undefined|NaN/);
});

test('하루에 한 번만 받고, 새로 고른 주제는 자기 목록을 쓰며, 정리해도 비교 자료는 남는다', async () => {
  const a = app(); await a.polCmpLoad(false); const n = a.asked.length;
  await a.polCmpLoad(false); a.clock.now += 2 * 3600_000; await a.polCmpLoad(false); assert.equal(a.asked.length, n);
  a.clock.now += 23 * 3600_000; await a.polCmpLoad(false); assert.equal(a.asked.length, n * 2);
  a.p.topic = 'housing'; a.p.cache['bill:주거'] = {ok: true, full: true, at: 1, sig: 's', total: 9, rows: [row('z', '20261110')]};
  assert.equal(a.polCmpMatrix(a.polCtx()).find(r => r.id === 'housing').total, 9, '지금 고른 주제는 첫 화면과 같은 숫자');
  a.polCacheTidy(); assert.ok(a.p.cache.cmpall.t.climate);
});

test('일부를 받지 못하면 받은 것은 남기고 못 받은 주제를 말하며, 저절로 되풀이하지 않는다', async () => {
  const a = app({reply: w => (w === '장애' ? {ok: false, msg: '응답이 늦어 멈췄습니다.'} : {ok: true, rows: [row(w, '20261110')]})}); await a.polCmpLoad(false);
  assert.deepEqual(a.p.cmpBad, ['장애·포용']); assert.equal(Object.keys(a.p.cache.cmpall.t).length, 11);
  a.p.role = 'plan'; a.HOME_ACTS.polAnTab(null, 'cmp'); assert.match(a.vPolicy(), /받지 못한 주제: 장애·포용\. 까닭: 응답이 늦어[\s\S]*17개 주제 가운데/);
  const n = a.asked.length; await a.polCmpLoad(false); assert.equal(a.asked.length, n);
  await a.HOME_ACTS.polCmpRetry(); await new Promise(r => setImmediate(r)); assert.deepEqual(a.asked.slice(n), ['장애'], '다시 받기는 못 받은 주제만 부른다');
  // 새로 연 화면(실패 기록 없음)도 한 시간 안에는 저절로 부르지 않고, 비어 있는 주제를 말한다
  a.p.cmpBad = []; a.p.cmpWhy = ''; const k = a.asked.length; await a.polCmpLoad(false); assert.equal(a.asked.length, k); assert.match(a.vPolicy(), /받지 못한 주제: 장애·포용\. </);
});

test('받는 중에는 일부만 견준 문장을 담지 못하게 하고, 공공·경영에서는 비교 자료를 받지 않는다', async () => {
  const a = app(); a.p.role = 'plan'; a.HOME_ACTS.polAnTab(null, 'cmp'); a.p.cmpRun = {n: 12, done: 3};
  let h = a.vPolicy(); assert.match(h, /받는 중입니다\(3\/12\)/); assert.doesNotMatch(h, /개 주제 가운데/); a.p.cmpRun = null; assert.match(a.vPolicy(), /개 주제 가운데/);
  a.p.role = 'public-management'; a.p.busy = 1; a.HOME_ACTS.polRefresh(); await new Promise(r => setImmediate(r)); assert.equal(a.asked.length, 0);
});

test('지난 방문 대비: 비교 화면에서 본 건수를 남겨 이미 본 것을 다시 늘었다고 하지 않는다', async () => {
  const a = app(); a.p.cache['bill:주거'] = {ok: true, full: true, at: 1, sig: 's', total: 1, rows: [row('z', '20261110')]};
  await a.polCmpLoad(false); a.p.role = 'plan'; a.vPolicy(); const seen = a.polCmpMatrix(a.polCtx()).find(r => r.id === 'housing').total;
  assert.equal(seen, 5); assert.equal(a.p.snap.cur.t.housing.n, seen); assert.ok(a.p.snap.cur.t.climate);
});

test('조회 한도를 넘으면 나머지 주제는 부르지 않고, 키가 없으면 아예 받지 않는다', async () => {
  const a = app({reply: () => ({ok: false, msg: '열린국회 조회 한도를 넘었습니다.'})}); await a.polCmpLoad(false);
  assert.ok(a.asked.length <= 2, String(a.asked.length)); assert.equal(a.p.cmpBad.length, 12); assert.equal(a.p.cache.cmpall, undefined); assert.equal(a.p.cmpRun, null);
  const b = app({key: ''}); await b.polCmpLoad(true); assert.equal(b.asked.length, 0); assert.equal(b.polCmpMatrix(b.polCtx()).length, 6);
});

test('낱말을 바꾼 주제의 옛 건수와 깨진 저장값은 쓰지 않는다', () => {
  const a = app(); a.p.cache.cmpall = {t: {child: {at: 1, sig: '옛낱말', n: 5, m: {202611: 5}}, senior: {sig: R.policyTopic('senior').words.join(','), at: 5}}};
  const m = a.polCmpMatrix(a.polCtx()); assert.deepEqual(['child', 'senior'].map(id => m.find(r => r.id === id).trend), [null, null]);
  assert.equal(R.policyCmpBills(null), null); assert.deepEqual(R.policyCmpPack([{date: '20261101'}, {date: ''}, null]), {n: 3, m: {202611: 1}});
});

test('키 없이 받은 직접 입력 건수: 띄어 쓴 낱말이 이어진 이름만 센 값임을 알린다', () => {
  const t = R.policyCustomTopic('디지털 성범죄'), one = R.policyCustomTopic('딥페이크');
  assert.deepEqual([R.policyBillNear(t, {full: false}), R.policyBillNear(t, {full: true}), R.policyBillNear(one, {full: false}), R.policyBillNear(R.policyTopic('youth'), {full: false}), R.policyBillNear(t, null)], [true, false, false, false, false]);
});

test('홈: 국회·부처 가운데 한쪽만 받지 못하면 그 사실을 말하고, 예전 판 확장은 고장으로 말하지 않는다', () => {
  const a = app(), feed = {ok: true, at: 5, sig: 's', rows: [{id: '1', name: '예고', date: '20261230', due: '20261230', sub: '예시부', url: ''}]}; a.p.homeSrc = 'notice';
  a.p.cache['mnotice:청소년'] = feed; a.p.err['notice:청소년'] = '응답 500'; assert.match(a.policyHomeHtml(), /국회 입법예고는 받지 못해 세지 않았습니다\. 까닭: 응답 500/);
  delete a.p.cache['mnotice:청소년']; a.p.err = {'mnotice:청소년': '확장 프로그램이 예전 판이라 이 자료를 받을 수 없습니다.'}; a.p.cache['notice:청소년'] = feed; assert.doesNotMatch(a.policyHomeHtml(), /받지 못해/);
  a.p.err = {'mnotice:청소년': '응답 503'}; assert.match(a.policyHomeHtml(), /부처 입법예고는 받지 못해/); a.p.cache['mnotice:청소년'] = feed; assert.match(a.policyHomeHtml(), /부처 입법예고는 새로 받지 못해 .* 자료를 보여 드립니다/); a.p.err = {}; assert.doesNotMatch(a.policyHomeHtml(), /받지 못해/);
});
