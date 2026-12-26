// 자동 받기: 부처 입법예고·부천시의회·공모사업이 없거나 오래됐으면 다른 자료가 새것이어도 받되, 같은 조건에서는 한 번만 받는다. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

const base = new URL('../src/live/wc/', import.meta.url), T8 = '20261222';
const manifest = JSON.parse(await readFile(new URL('manifest.json', base), 'utf8'));
const files = JSON.stringify(manifest).match(/policy\/[\w-]+\.js/g);
const code = (await Promise.all(files.map(f => readFile(new URL(f, base), 'utf8')))).join('\n');
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[m]);

// 정책 동향 조각을 모두 이어 붙여 실제 받기·그리기를 돌린다. 바깥(확장·공공데이터)만 흉내 낸다.
function app({ext = true, keys = {}, view = 'policy', reply = () => ({ok: true, total: 0, rows: []})} = {}) {
  const asked = [], later = [], mem = {policyKeys: keys}, attr = {'data-bwyfgw-polsrc': ext ? '1' : null}, clock = {now: Date.now()};
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } }
  const env = {R, S: {view}, HOME_ACTS: {}, esc, ic: () => '', Date: FakeDate, today: () => '2026-12-22', window: {document: {documentElement: {getAttribute: k => attr[k] ?? null}}, location: {origin: 'x'}}, store: {get: (k, d) => mem[k] ?? d, set: (k, v) => { mem[k] = v; return true; }},
    root: {getElementById: () => null, querySelector: () => null}, $: () => null, setTimeout: f => { later.push(f); return 1; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, renderMain() {}, renderNav() {}, toast() {}, pgh: t => t, logError() {}, policySyncPull: async () => {}, asked, reply};
  const api = new Function('env', `with (env) { ${code}
    policySyncPull = async () => {};
    polFetch = async () => ({error: '응답 500'});
    polExtAsk = async (name, a) => { asked.push(a.src + ':' + (a.word || a.th || a.year)); return reply(a); };
    return {vPolicy, policyLoad, policyHomeKick, policyState, polTrySig, polBoardInput, polCtx, polSrcStale}; }`)(env);
  const p = api.policyState();
  // 화면을 한 번 그리고, 그리며 예약한 일(받기 등)을 끝까지 돌린다
  const draw = async () => { const h = api.vPolicy(); for (const f of later.splice(0)) await f(); for (let i = 0; i < 400 && p.busy; i++) await new Promise(r => setImmediate(r)); return h; };
  const fill = (ago = 60_000) => { const at = clock.now - ago; for (const t of [...R.policyTopicAll(), R.POLICY_TOPIC_MGMT]) p.cache['bill:' + t.label] = {ok: true, at, sig: t.words.join(',') + '|-', total: 0, rows: []}; };
  return {...api, env, p, attr, asked, draw, fill, clock, kick: async () => { await api.policyHomeKick(); for (let i = 0; i < 400 && p.busy; i++) await new Promise(r => setImmediate(r)); }};
}
const ALL = ['mnotice:청소년', 'council:10', 'grant:2025', 'grant:2026', 'grant:2027'];

test('다른 자료가 새것이어도 새 셋이 없으면 받고, 다시 그려도 되풀이해 부르지 않는다', async () => {
  const a = app(); a.fill();
  await a.draw();
  assert.deepEqual(a.asked, ALL);
  for (let i = 0; i < 5; i++) await a.draw();
  assert.equal(a.asked.length, ALL.length, '같은 조건에서 한 번만');
  // 받은 것이 모두 새것이면 새로 열어도 부르지 않는다
  a.p.tried.clear(); await a.draw(); assert.equal(a.asked.length, ALL.length);
  // 부처 입법예고만 오래되면 그것만 받는다
  a.clock.now += 2 * 3600_000; a.fill(); a.p.tried.clear(); await a.draw(); assert.deepEqual(a.asked.slice(ALL.length), ['mnotice:청소년']);
});

test('키가 없어도 주제를 바꾸면 그 주제의 부처 입법예고를 받는다', async () => {
  const a = app(); a.fill(); await a.draw(); a.asked.length = 0;
  a.p.topic = 'housing'; await a.draw(); await a.draw();
  assert.deepEqual(a.asked, ['mnotice:주거', 'mnotice:주택']);
  a.p.role = 'public-management'; a.asked.length = 0; await a.draw(); await a.draw();
  assert.deepEqual(a.asked, ['mnotice:출자·출연', 'mnotice:출연']);
});

test('확장이 예전 판이면 부르지 않고, 새 판으로 바꾸면 그때 한 번 받는다', async () => {
  const a = app({ext: false}); a.fill();
  await a.draw(); await a.draw();
  assert.deepEqual([a.asked, a.p.busy], [[], 0]);
  await a.policyLoad(true); assert.match(a.p.err.council, /예전 판/); assert.equal(a.p.failAt, undefined, '예전 판이라 못 받은 것은 쉬는 시간을 두지 않는다');
  a.attr['data-bwyfgw-polsrc'] = '1';
  await a.draw(); assert.deepEqual(a.asked, ALL);
  for (let i = 0; i < 3; i++) await a.draw(); assert.equal(a.asked.length, ALL.length);
});

test('홈 카드에서도 새 셋이 없으면 받고 되풀이하지 않는다', async () => {
  const a = app({view: 'home'}); a.fill();
  await a.kick(); assert.deepEqual(a.asked, ALL);
  await a.kick(); await a.kick(); assert.equal(a.asked.length, ALL.length);
  const b = app({view: 'home', ext: false}); b.fill(); await b.kick(); assert.equal(b.asked.length, 0);
});

test('사이트가 멈춰 있으면 의회·공모는 10분 쉬고, [새로 받기]는 바로 부른다', async () => {
  const a = app({reply: x => (x.src === 'mnotice' ? {ok: true, total: 0, rows: []} : {ok: false, error: 'timeout'})}); a.fill();
  await a.draw(); assert.deepEqual(a.asked, ALL); assert.match(a.p.err.council, /늦어/); a.asked.length = 0;
  for (const t of ['housing', 'young', 'senior']) { a.p.topic = t; await a.draw(); }
  assert.ok(a.asked.length && a.asked.every(x => x.startsWith('mnotice:')), a.asked.join());
  assert.match(a.p.err.council, /늦어/, '쉬는 동안에도 못 받았다고 알린다');
  a.asked.length = 0; await a.policyLoad(true); assert.ok(a.asked.includes('council:10') && a.asked.includes('grant:2026'));
  a.clock.now += 11 * 60_000; a.asked.length = 0; a.p.topic = 'child'; await a.draw(); assert.ok(a.asked.includes('council:10'), '10분이 지나면 다시 부른다');
});

test('받지 않고 있을 때는 받는 중이라고 하지 않는다', async () => {
  const a = app({ext: false}); a.fill();
  const miss = () => a.polBoardInput(a.polCtx()).miss;
  assert.deepEqual([miss().council, miss().mnotice], ['아직 받지 않음', '아직 받지 않음']);
  a.p.busy = 1; assert.equal(miss().council, '받는 중');
  a.p.busy = 0; a.p.err.council = '응답 500'; assert.equal(miss().council, '조회 못 함');
  const say = (o, m) => R.policyFieldLead(R.policyFieldFeed({t8: T8, prevVisit: '20261220', ...o}), '아직 받지 않음', {m}).text;
  assert.equal(say({}, '아직 받지 않음'), '아직 받은 자료가 없습니다');
  assert.equal(say({bills: []}, '아직 받지 않음'), '입법예고를 아직 받지 않았습니다');
});
