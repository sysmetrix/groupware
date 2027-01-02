// v1.55.0: 조회 속도 기록(순수 로직)과 연결.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as B from '../src/live/briefing.mjs';
import * as U from '../src/live/usage.mjs';
import {perfEntry, perfAdd, perfSummary, PERF_KEEP} from '../src/live/usage.mjs';

const read = f => fs.readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');

test('perfEntry: 전체·영역별 시간만 뽑고 느린 순 3개, 실패 수를 센다', () => {
  const e = perfEntry({durationMs: 1234.4, status: {mail: {ok: true, ms: 900}, approval: {ok: false, ms: 1200}, budget: {ok: true, ms: 50}, att: {ok: true, ms: 70}, 'bad name': {ok: true, ms: 9999}}}, 1000);
  assert.equal(e.ms, 1234);
  assert.equal(e.fail, 1);
  assert.deepEqual(e.top, [['approval', 1200], ['mail', 900], ['att', 70]]);
  assert.equal(e.at, 1000);
});

test('perfEntry: 숫자가 아니거나 비정상이면 null, 제목 같은 내용은 담지 않는다', () => {
  for (const bad of [null, {}, {durationMs: 'x'}, {durationMs: -1}, {durationMs: 4e9}]) assert.equal(perfEntry(bad), null);
  const e = perfEntry({durationMs: 10, status: {mail: {ok: true, ms: 5, message: '비밀 제목'}}});
  assert.ok(!JSON.stringify(e).includes('비밀'));
});

test('perfAdd: 최근 30개만 남기고 깨진 값은 버린다', () => {
  let l = [];
  for (let i = 0; i < 40; i++) l = perfAdd(l, {at: i, ms: i * 10, fail: 0, top: []});
  assert.equal(l.length, PERF_KEEP);
  assert.equal(l[0].at, 10);
  assert.equal(perfAdd(l, null).length, PERF_KEEP);
  assert.deepEqual(perfAdd('x', {at: 1, ms: 5}), [{at: 1, ms: 5}]);
});

test('perfSummary: 중앙값·최대·가장 느린 영역·실패 회수', () => {
  assert.deepEqual(perfSummary([]), {n: 0});
  const s = perfSummary([{at: 1, ms: 1000, fail: 0, top: [['mail', 700]]}, {at: 2, ms: 3000, fail: 1, top: [['approval', 2500], ['mail', 900]]}, {at: 3, ms: 2000, fail: 0, top: []}]);
  assert.equal(s.n, 3); assert.equal(s.median, 2000); assert.equal(s.max, 3000); assert.equal(s.last, 2000); assert.equal(s.failRuns, 1);
  assert.deepEqual(s.worst, ['approval', 2500]);
  assert.equal(perfSummary([{at: 1, ms: 1000}, {at: 2, ms: 2000}]).median, 1500);
});

test('연결: 읽기 직후 기록하고 진단에 보인다', () => {
  assert.ok(read('wc/core/data.js').includes("store.set('perf', R.perfAdd(store.get('perf', []), R.perfEntry(raw)))"));
  assert.ok(read('wc/safety/governance.js').includes("add('조회 속도'"));
});

/** core/usage.js 와 core/data.js 의 refresh 를 실제로 돌린다. 조회는 손으로 끝낸다. 값은 지어낸 것이다. */
function live() {
  const mem = new Map(), waits = [], toasts = [], overlay = {innerHTML: ''}, noop = () => {};
  const c = vm.createContext({
    now: 1000, Date: class extends Date { static now() { return c.now; } }, R: {...B, ...U, perfEntry: raw => U.perfEntry(raw, c.now)}, S: {settings: {}, userKey: 'U1'}, HOME_ACTS: {}, VIEWS: [], VERSION: '1.0.0', CHAT_TOOLS: new Map(),
    currentKey: 'U1', getUserKey: () => 'U1', getPrefix: () => 'U1:', LS: {set: (k, v) => mem.set(k, v)},
    store: {get: (k, d) => (mem.has('U1:' + k) ? JSON.parse(mem.get('U1:' + k)) : d), set: (k, v) => mem.set('U1:' + k, JSON.stringify(v)), del: k => mem.delete('U1:' + k)},
    GW: {collect: () => new Promise(ok => waits.push(() => ok({durationMs: 700, status: {mail: {ok: true, ms: 500}}})))},
    document: {addEventListener: noop}, performance: {now: () => 0}, setInterval: () => 0, setTimeout: noop, requestAnimationFrame: noop, closeOverlay: noop, saveLocal: noop, toast: t => toasts.push(t), ic: () => '', esc: String, $: () => overlay,
    renderHead: noop, render: noop, ingest: noop, loadForms: noop, isUserBusy: () => false, errorList: () => [],
  });
  const data = read('wc/core/data.js').replaceAll('\r\n', '\n'), a = data.indexOf('  let refreshQuiet'), b = data.indexOf('  // 자주 쓰는 결재 양식', a);
  assert.ok(a > 0 && b > a);
  vm.runInContext(read('wc/core/usage.js') + data.slice(a, b) + ';Object.assign(globalThis, {refresh, openUsage});', c);
  const perf = () => JSON.parse(mem.get('U1:perf') || '[]').map(x => x.at);
  return {c, mem, waits, toasts, overlay, perf, async run(at, mid = noop) { c.now = at; const p = c.refresh(); mid(); c.now = at + 700; waits.shift()(); await p; assert.equal(c.S.error, ''); }};
}

test('기록 지우기: 조회 속도도 함께 지우고, 지우기 전에 시작한 조회는 다시 적지 않는다', async () => {
  const h = live();
  await h.run(1000); await h.run(3000);
  assert.deepEqual(h.perf(), [1700, 3700]);
  h.c.now = 4000; h.c.HOME_ACTS.usageClear();
  assert.equal(h.mem.has('U1:perf'), false);
  assert.match(h.toasts.at(-1), /조회 속도/); assert.match(h.overlay.innerHTML, /조회 속도만 이 브라우저에/);
  await h.run(5000);
  await h.run(7000, () => { h.c.now = 7100; h.c.HOME_ACTS.usageClear(); });
  assert.deepEqual(h.perf(), [], '조회하는 사이 지웠으면 그 조회도 적지 않는다');
  await h.run(9000); assert.deepEqual(h.perf(), [9700], '지운 뒤 새 조회는 다시 적는다');
  h.c.S.settings.usageLog = false; await h.run(11000); assert.deepEqual(h.perf(), [9700], '끄면 적지 않는다');
});
