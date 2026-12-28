// v1.264 동시성: 1분마다 알림 1건으로 바뀐 것을 알아채고, 한 탭이 읽은 자료를 같은 계정의 다른 탭도 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {liveUsable} from '../src/live/briefing.mjs';

const keys = readFileSync(new URL('../src/live/wc/core/timers-keys.js', import.meta.url), 'utf8');
const code = keys.slice(keys.indexOf('  const LIVE_TICK'), keys.indexOf('  // v1.19.2: 작업 중이라'));
const ME = {empSeq: '1', loginId: 'a', compSeq: 'C', deptSeq: 'D'};
const T0 = Date.parse('2026-12-28T00:00:00Z');

function world({locks = true} = {}) {
  const w = {now: T0, alerts: ['1'], tabs: [], pulses: 0, reads: 0, failPulse: false, failRead: false, partial: false, held: false, onRead: null};
  const D = class extends Date { constructor(...a) { super(...(a.length ? a : [w.now])); } static now() { return w.now; } };
  const alerts = () => ({alerts: w.alerts.map(id => ({id, type: 'EAPPROVAL'}))});
  w.tab = ({hidden = false, user = 'u1', version = '1', settings = {refreshMin: 5}, principal = ME} = {}) => {
    const t = {hidden, applied: [], stale: 0, listeners: {}, S: {settings, loading: false, error: '', raw: null, lastRefresh: null}};
    const Bc = class { constructor() { t.bc = this; } postMessage(m) { const c = structuredClone(m); for (const o of w.tabs) if (o !== t) o.bc.onmessage({data: c}); } close() { t.closed = true; } };
    const make = () => ({principal, collectedAt: new Date(w.now).toISOString(), options: {}, status: {alerts: {ok: true}, mail: {ok: true}, approval: {ok: true}}, data: {alerts: alerts()}});
    const GW = {version, collect: async () => { w.pulses++; if (w.failPulse) return {status: {alerts: {ok: false}}, data: {}}; return make(); }};
    const refresh = async () => { w.reads++; t.S.loading = true; const raw = make(); if (w.onRead) w.onRead(); w.now += 3000; t.S.loading = false; if (w.failRead) { t.S.error = 'x'; return; } t.S.error = ''; raw.collectedAt = new Date(w.now).toISOString(); if (w.partial) raw.status.approval = {ok: false}; t.S.raw = raw; t.S.lastRefresh = new D(); t.api.liveSend(raw, {at: 'p'}); };
    const nav = locks ? {locks: {request: async (n, o, f) => { if (w.held) return f(null); w.held = true; try { return await f({}); } finally { w.held = false; } }}} : {};
    const doc = {get hidden() { return t.hidden; }, get visibilityState() { return t.hidden ? 'hidden' : 'visible'; }, addEventListener: (k, f) => { t.listeners[k] = f; }, removeEventListener: k => { delete t.listeners[k]; }};
    const names = ['S', 'GW', 'R', 'BroadcastChannel', 'navigator', 'document', 'currentKey', 'getUserKey', 'refresh', 'applyFresh', 'monStale', 'ntfTake', 'setInterval', 'clearInterval', 'Date'];
    t.api = new Function(...names, code + '\nreturn {schedule, liveTick, liveSend, liveStop, on: () => !!timer};')(t.S, GW, {liveUsable}, Bc, nav, doc, user, () => user, refresh,
      (raw, o) => { t.applied.push(o.shared); t.S.raw = raw; t.S.lastRefresh = new D(); }, () => { t.stale++; }, () => {}, () => 1, () => {}, D);
    t.refresh = refresh; w.tabs.push(t); t.api.schedule(); return t;
  };
  /** 지정한 초 동안 15초마다 모든 탭의 시계를 돌린다. */
  w.run = async sec => { for (let s = 0; s < sec; s += 15) { w.now += 15000; await Promise.all(w.tabs.map(t => t.api.liveTick())); } };
  return w;
}

test('새 알림이 없으면 1분에 한 번 알림만 묻고, 전체는 설정한 주기에만 읽는다', async () => {
  const w = world(), a = w.tab(); await a.refresh(); w.reads = 0;
  await w.run(240); assert.equal(w.reads, 0); assert.ok(w.pulses >= 3 && w.pulses <= 5, String(w.pulses));
  await w.run(75); assert.equal(w.reads, 1);
});

test('새 결재 알림이 오면 1분 남짓 안에 전체를 읽고, 업무 흐름 자료도 다시 읽게 한다', async () => {
  const w = world(), a = w.tab(); await a.refresh(); await w.run(60); w.reads = 0;
  w.alerts = ['2', '1']; await w.run(75);
  assert.equal(w.reads, 1); assert.equal(a.stale, 1);
  await w.run(120); assert.equal(w.reads, 1, '같은 알림으로 다시 읽지 않는다');
});

test('읽는 사이에 온 알림은 다음 확인에서 다시 잡는다', async () => {
  const w = world(), a = w.tab(); await a.refresh(); await w.run(60); w.reads = 0;
  w.alerts = ['2', '1']; w.onRead = () => { w.onRead = null; w.alerts = ['3', '2', '1']; };
  await w.run(180); assert.equal(w.reads, 2);
});

test('탭이 둘이어도 한 번만 묻고 한 번만 읽으며, 두 탭이 같은 자료를 본다', async () => {
  const w = world(), a = w.tab(), b = w.tab(); await a.refresh(); b.S.raw = structuredClone(a.S.raw); b.S.lastRefresh = a.S.lastRefresh; await w.run(60);
  w.reads = 0; w.pulses = 0; w.alerts = ['2', '1']; await w.run(75);
  assert.equal(w.reads, 1); assert.ok(w.pulses <= 2, String(w.pulses));
  assert.equal(a.S.raw.collectedAt, b.S.raw.collectedAt); assert.deepEqual([...a.applied, ...b.applied], [{prev: {at: 'p'}}]);
  assert.equal(a.stale + b.stale, 2, '두 탭 모두 업무 흐름을 다시 읽게 한다');
  await w.run(120); assert.equal(w.reads, 1);
});

test('다른 계정·다른 판·다른 부서의 탭에는 넣지 않는다', async () => {
  const w = world(), a = w.tab(), others = [w.tab({user: 'u2'}), w.tab({version: '2'}), w.tab({principal: {...ME, deptSeq: 'X'}})];
  for (const o of others) o.S.raw = {principal: o === others[2] ? {...ME, deptSeq: 'X'} : ME, collectedAt: '2026-01-01T00:00:00Z', options: {}, status: {}, data: {}};
  await a.refresh(); assert.deepEqual(others.map(o => o.applied.length), [0, 0, 0]);
});

test('가려진 탭과 끔에서는 묻지 않고, 실패하면 간격을 늘리며, 닫으면 모두 멈춘다', async () => {
  const h = world(), a = h.tab({hidden: true}); await a.refresh(); h.reads = 0; await h.run(600); assert.deepEqual([h.reads, h.pulses], [0, 0]);
  const z = world(), off = z.tab({settings: {refreshMin: 0}}); assert.equal(off.api.on(), false); await z.run(600); assert.deepEqual([z.reads, z.pulses], [0, 0]);
  const f = world(), c = f.tab({settings: {refreshMin: 30}}); await c.refresh(); f.failPulse = true; await f.run(1200); assert.ok(f.pulses <= 6, String(f.pulses));
  c.api.liveStop(); assert.equal(c.api.on(), false); assert.equal(c.closed, true); assert.equal(c.listeners.visibilitychange, undefined);
});

test('다시 읽기에 실패하면 새 알림을 본 것으로 치지 않는다', async () => {
  const w = world({locks: false}), a = w.tab(); await a.refresh(); await w.run(60); w.reads = 0; w.failRead = true; w.alerts = ['2', '1'];
  await w.run(75); assert.equal(w.reads, 1); w.failRead = false; await w.run(150); assert.equal(w.reads, 2); assert.equal(a.S.error, '');
});

test('전체 읽기가 거듭 실패하면 간격을 늘리고, 탭이 둘이어도 같다', async () => {
  for (const n of [1, 2]) {
    const w = world(), tabs = Array.from({length: n}, () => w.tab({settings: {refreshMin: 60}})); for (const t of tabs) await t.refresh();
    await w.run(60); w.reads = 0; w.failRead = true; w.alerts = ['2', '1'];
    await w.run(1200); assert.ok(w.reads >= 3 && w.reads <= 5, `${n}탭 ${w.reads}번`);
    w.failRead = false; await w.run(660); const done = w.reads; await w.run(600); assert.equal(w.reads, done, '읽고 나면 멈춘다');
  }
});

test('잘 읽히던 영역만 빠지면 한 번 더 읽고, 계속 막혀 있으면 되풀이하지 않는다', async () => {
  const w = world(), a = w.tab({settings: {refreshMin: 60}}); await a.refresh(); await w.run(60); w.reads = 0; w.partial = true; w.alerts = ['2', '1'];
  await w.run(75); assert.equal(w.reads, 1); w.partial = false; await w.run(150); assert.equal(w.reads, 2); assert.equal(a.S.raw.status.approval.ok, true);
  w.reads = 0; w.partial = true; w.alerts = ['3', '2', '1']; await w.run(900); assert.equal(w.reads, 2);
  w.pulses = 0; await w.run(240); assert.ok(w.pulses >= 3, '알림 확인은 제 간격으로 돌아온다');
});

test('더 오래됐거나, 잘 읽힌 영역이 실패했거나, 조회 설정이 다른 자료는 쓰지 않는다', () => {
  const cur = {principal: ME, collectedAt: '2026-12-28T00:00:00Z', options: {}, status: {mail: {ok: true}, budget: {ok: false}}, data: {approval: {lists: {a: {docs: []}}}}}, raw = {...cur, collectedAt: '2026-12-28T00:01:00Z'};
  assert.equal(liveUsable(cur, raw), true);
  assert.equal(liveUsable(cur, cur), false); assert.equal(liveUsable(null, raw), false);
  assert.equal(liveUsable(cur, {...raw, durationMs: 90000}), false, '먼저 시작해 늦게 끝난 읽기');
  assert.equal(liveUsable(cur, {...raw, sessionExpired: true}), false);
  assert.equal(liveUsable(cur, {...raw, status: {mail: {ok: false}}}), false);
  assert.equal(liveUsable(cur, {...raw, data: {approval: {lists: {a: {error: 'x'}}}}}), false);
  assert.equal(liveUsable(cur, raw, {mailCount: 200}), false);
});

test('확인을 시작한 뒤 읽음으로 바꾼 알림은 늦게 온 답이 되돌리지 않는다', () => {
  const src = readFileSync(new URL('../src/live/wc/work/notifications-people.js', import.meta.url), 'utf8'), fn = src.slice(src.indexOf('  function ntfTake('), src.indexOf('  async function notificationsBackground()'));
  const NTF = {items: [{id: '1', read: true}], at: '2026-12-28T00:00:00Z', touched: 500, loading: false, page: 1}, S = {view: 'home', open: true};
  const take = new Function('NTF', 'S', 'isUserBusy', 'renderHead', 'renderMain', 'ntfPopDraw', 'let ntfBgAt = 0, ntfMarking = false;' + fn + 'return ntfTake;')(NTF, S, () => false, () => {}, () => {}, () => {});
  take([{id: '1', read: false}], '2026-12-28T00:01:00Z', 400); assert.equal(NTF.items[0].read, true);
  take([{id: '2', read: false}, {id: '1', read: true}], '2026-12-28T00:02:00Z', 600); assert.equal(NTF.items.length, 2);
  take([{id: '1', read: false}], '2026-12-28T00:01:30Z', 700); assert.equal(NTF.items.length, 2, '더 오래된 답');
});
