// 정책 동향 안정성(2026-12-26): 다시 받기, 계정 전환, 저장 공간, 초점, 누르는 동안 미룬 그리기. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/policy-model.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const files = JSON.stringify(JSON.parse(read('manifest.json'))).match(/policy\/[\w-]+\.js/g), code = files.map(read).join('\n');
const tick = () => new Promise(r => setImmediate(r)), HOUR = 3600_000;
const K = {A: 'a'.repeat(32), B: 'b'.repeat(32)};

// ---------- 받기: 정책 조각을 모두 이어 붙이고 바깥(법률안 호출)만 흉내 낸다 ----------
function app({view = 'home', bills = async () => ({ok: true, total: 0, rows: []}), homeOff = () => false} = {}) {
  const clock = {now: Date.parse('2026-12-22T03:00:00Z')}, mem = {A: {policyKeys: {assembly: K.A}}, B: {policyKeys: {assembly: K.B}}}, later = [], asked = [], user = {key: 'A'};
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } }
  const env = {R, S: {view}, HOME_ACTS: {}, esc: s => String(s ?? ''), ic: () => '', Date: FakeDate, today: () => '2026-12-22', window: {document: {documentElement: {getAttribute: () => null}}, location: {origin: 'x'}}, homeOff,
    store: {get: (k, d) => mem[user.key][k] ?? d, set: (k, v) => { mem[user.key][k] = v; return true; }, del: k => { delete mem[user.key][k]; }}, GW: {}, todoGwOk: () => true,
    root: {getElementById: () => null, querySelector: () => null}, $: () => null, setTimeout: f => { later.push(f); return 1; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, renderMain() {}, renderNav() {}, toast() {}, pgh: t => t, logError() {}, asked, bills, clock};
  Object.defineProperty(env, 'currentKey', {get: () => user.key});
  const api = new Function('env', `with (env) { ${code}
    const pull = policySyncPull; policySyncPull = async () => {};
    polFetch = async () => ({error: '응답 500'});
    polAsmFeed = async () => ({ok: true, rows: []});
    polBillsWord = async (w, key) => { asked.push([w, key]); return bills(w, key); };
    return {policyLoad, policyHomeKick, policyState, policyLocalChange, polTrySig, polSyncPush, pull, setAsk: f => { polAsmFeed = f; }, breakJobs: () => { polJob = 0; }, vPolicy}; }`.replace(/const polJob = /, 'let polJob = '))(env);
  const idle = async () => { for (let i = 0; i < 400; i++) { await tick(); if (!env.S.policy?.busy && i > 5) break; } };
  return {...api, env, S: env.S, mem, later, asked, user, clock, idle, to: k => { user.key = k; env.S.policy = null; }};
}

test('6시간이 지나면 화면을 열어 둔 채로도 다시 받고, 실패 직후에는 되풀이하지 않는다', async () => {
  const a = app({bills: async () => ({ok: false, msg: '응답 500'})});
  await a.policyHomeKick(); await a.idle();
  const n = a.asked.length; assert.ok(n > 0);
  for (const h of [0, 1, 4]) { a.clock.now += h * HOUR; await a.policyHomeKick(); await a.idle(); }
  assert.equal(a.asked.length, n, '6시간 안에는 다시 부르지 않는다');
  a.clock.now += HOUR + 1; await a.policyHomeKick(); await a.idle();
  assert.equal(a.asked.length, 2 * n, '6시간이 지나면 한 번 더');
  await a.policyHomeKick(); await a.idle();
  assert.equal(a.asked.length, 2 * n, '그 실패도 되풀이하지 않는다');
});

test('시도 시각은 끝난 때부터 세어, 함께 받은 자료가 모두 오래된 뒤에 다시 받는다', async () => {
  const a = app({bills: async () => { a.clock.now += 1000; return {ok: true, total: 0, rows: []}; }}), t0 = a.clock.now;
  await a.policyLoad(false);
  const sig = a.polTrySig(), end = a.clock.now; assert.ok(end > t0);
  a.clock.now = t0 + 6 * HOUR + 500; a.polTrySig(); assert.ok(a.S.policy.tried.has(sig));
  a.clock.now = end + 6 * HOUR + 1; a.polTrySig(); assert.ok(!a.S.policy.tried.has(sig));
});

test('홈에서 받는 중에 주제를 바꾸면 끝난 뒤 새 주제를 이어서 받는다', async () => {
  for (const off of [false, true]) {
    let moved = false;
    const a = app({homeOff: () => off, bills: async () => { if (!moved) { moved = true; a.env.HOME_ACTS.hmPolTopic(null, 'housing'); } return {ok: true, total: 0, rows: []}; }});
    await a.policyHomeKick(); await a.idle();
    assert.equal(!!a.S.policy.cache['bill:주거'], !off, off ? '홈에서 정책 카드를 숨겼으면 받지 않는다' : '새 주제까지 받는다');
    const n = a.asked.length; await a.idle(); assert.equal(a.asked.length, n, '더 부르지 않는다');
  }
});

test('받는 중에 계정이 바뀌면 앞 계정의 자료와 키를 새 계정에 쓰지 않고 새 계정은 바로 받을 수 있다', async () => {
  let go; const gate = new Promise(r => { go = r; });
  const a = app({bills: async (w, key) => { if (key === K.A) await gate; return {ok: true, total: 1, rows: [{id: key, name: '예시법', date: '20261201'}]}; }});
  const old = a.policyLoad(false); await tick(); const before = a.asked.length;
  a.to('B');
  const next = a.policyLoad(false); await tick();
  go(); await Promise.all([old, next]); await a.idle();
  const p = a.S.policy;
  assert.equal(a.asked.filter(x => x[1] === K.A).length, before, '앞 계정의 키로 더 부르지 않는다');
  assert.ok(p.cache['bill:청소년']); assert.doesNotMatch(JSON.stringify([p.cache, a.mem.B]), new RegExp(K.A));
  assert.ok(p.prog.done <= p.prog.n); assert.equal(p.busy, 0);
});

test('받기 목록을 만들다 예외가 나도 받는 중에 갇히지 않는다', async () => {
  const a = app(); a.breakJobs();
  await assert.rejects(a.policyLoad(false));
  assert.equal(a.S.policy.busy, 0);
});

// ---------- 다른 PC와 맞추기 ----------
const rec = (over = {}) => ({id: 'td1', todoLevel: 1, mine: true, title: R.POLICY_SYNC_TITLE, done: true, contents: '', meta: {pol: {}}, ...over});
test('기다리는 동안 계정이 바뀌면 앞 계정의 키를 새 계정에 저장하지 않는다', async () => {
  const a = app(); a.env.R = {...R, tdFromGw: x => x, policySyncCompose: () => ({ok: true, text: 'x'})};
  let sent = 0;
  a.env.GW = {todoList: async () => ({todos: [], complete: true}), todoCreate: async () => { sent++; a.to('B'); return {id: 'td1'}; }, todoSetDone: async () => {}};
  a.policyLocalChange({region: 'gyeonggi'}); await a.polSyncPush();
  assert.equal(sent, 1); assert.deepEqual(a.mem.B.policyKeys, {assembly: K.B});
  // 목록을 읽는 사이 바뀐 경우
  const b = app(); b.env.R = {...R, tdFromGw: x => x};
  b.env.GW = {todoList: async () => { b.to('B'); return {todos: [rec({meta: {pol: {a: K.A, t: 'zzzzzz'}}})], complete: true}; }};
  await b.pull(); assert.deepEqual(b.mem.B.policyKeys, {assembly: K.B});
});

test('시계가 느린 PC의 변경도 초 단위 기록에서 더 나중으로 남아 번갈아 덮어쓰지 않는다', () => {
  const sec = s => ({...s, at: Math.floor(s.at / 1000) * 1000}); // 기록에 남는 모양
  const other = R.policySyncNorm({region: 'bucheon', at: 1_800_000_000_500}), up = R.policySyncOverlay(sec(other), {region: 'gyeonggi', at: 1_700_000_000_000}), kept = sec(up);
  assert.equal(R.policySyncPick(other, kept).from, 'remote', '먼저 쓴 PC가 다시 덮어쓰지 않는다'); assert.equal(R.policySyncPick(up, kept).push, false);
});

// ---------- 저장소 ----------
function storage({user = 'A', limit = Infinity, init = {}} = {}) {
  const map = new Map(Object.entries(init)), toasts = [], size = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const ls = new Proxy({getItem: k => map.get(k) ?? null, removeItem: k => { map.delete(k); }, setItem: (k, v) => { const old = map.get(k); map.set(k, String(v)); if (size() > limit) { if (old === undefined) map.delete(k); else map.set(k, old); throw new Error('Quota'); } }}, {ownKeys: () => [...map.keys()], getOwnPropertyDescriptor: () => ({enumerable: true, configurable: true})});
  const ctx = vm.createContext({console, localStorage: ls, sessionStorage: {getItem: () => (user ? JSON.stringify({ucUserInfo: {empSeq: user}}) : null)}, window: {addEventListener() {}}, previewCache: new Map(), routingFailAt: 0, toast: m => toasts.push(m)});
  vm.runInContext(read('core/storage.js') + ';globalThis.api={S,saveLocal,switchUserStorage,store};', ctx);
  return {...ctx.api, map, toasts};
}
const key = k => 'bwyfgw:wc:A:' + k;

test('아직 누구인지 모르는 새 탭에서는 저장 실패를 알리지 않고, 사용자가 정해진 뒤의 실패는 알린다', () => {
  const d = storage({user: ''}); d.S.settings.theme = 'dark';
  assert.equal(d.saveLocal(), false); assert.deepEqual(d.toasts, []); assert.ok(!d.S.storageError);
  const a = storage(); a.S.settings.theme = 'dark'; a.store.set = () => false;
  assert.equal(a.saveLocal(), false); assert.equal(a.toasts.length, 1); assert.equal(a.S.storageError, true);
});

test('계정이 바뀌면 정책 동향 화면 상태를 비운다', () => {
  const a = storage(); a.S.policy = {cache: {pop: 1}}; a.switchUserStorage('B'); assert.equal(a.S.policy, null);
});

test('저장 공간이 모자라면 정책 캐시를 대화 기록보다 먼저 줄인다', () => {
  const init = () => ({[key('policyCache')]: JSON.stringify({pop: {ok: 1}, 'bill:청소년': 'x'.repeat(3000)}), [key('chatHist')]: JSON.stringify('h'.repeat(500)), [key('forms')]: '1'});
  const a = storage({limit: 4000, init: init()});
  assert.equal(a.store.set('todos', 'y'.repeat(2000)), true);
  assert.deepEqual(JSON.parse(a.map.get(key('policyCache'))), {pop: {ok: 1}}); assert.ok(a.map.has(key('chatHist')) && a.map.has(key('forms')));
  // 문서 뷰어 캐시가 먼저이고, 그것으로 넉넉하면 정책 캐시도 그대로 둔다
  const b = storage({limit: 6000, init: {...init(), synap_1: 'z'.repeat(2000)}});
  assert.equal(b.store.set('todos', 'y'.repeat(2000)), true); assert.ok(!b.map.has('synap_1')); assert.ok(b.map.get(key('policyCache')).length > 3000);
  // 정책 캐시로도 모자라면 나머지를 줄인다
  const c = storage({limit: 4000, init: init()});
  assert.equal(c.store.set('todos', 'y'.repeat(3600)), true); assert.ok(!c.map.has(key('chatHist')));
  // 정책 자료를 저장하지 못한 때에는 다른 기록을 지우지 않는다
  for (const k of ['policyCache', 'policyPopG']) { const d = storage({limit: 4000, init: init()}); assert.equal(d.store.set(k, 'y'.repeat(5000)), false); assert.ok(d.map.has(key('chatHist')) && d.map.has(key('forms')), k); }
});

// ---------- 초점, 누르는 동안의 그리기 ----------
const views = read('core/views.js'), cut = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b));
test('받기가 끝나 다시 그려도 정책 입력칸의 초점·커서를 지키고 검색칸은 쓰던 글자도 남긴다', () => {
  let active = null;
  const box = (o, value) => ({tagName: 'INPUT', id: '', dataset: {}, value, selectionStart: 1, selectionEnd: 2, classList: {contains: c => c === o.cls}, focus() { active = this; }, setSelectionRange(s, e) { this.sel = [s, e]; }, ...o});
  const ctx = vm.runInNewContext(cut(views, '  const focusSig', '  function viewTabs') + ';({focusKeep, focusBack})', {root: {get activeElement() { return active; }}});
  for (const [o, sel, want] of [[{id: 'polQ'}, '#polQ', '새'], [{id: 'polSv'}, '#polSv', '쓰던'], [{id: 'polInsight'}, '#polInsight', '새'], [{cls: 'pol-memo', dataset: {i: '3'}}, '.pol-memo[data-i="3"]', '새']]) {
    const next = box(o, '새'), el = {contains: () => true, querySelector: s => (s === sel ? next : null)};
    active = box(o, '쓰던'); const k = ctx.focusKeep(el); active = null; ctx.focusBack(el, k);
    assert.equal(active, next, sel); assert.deepEqual([...next.sel], [1, 2]); assert.equal(next.value, want, sel);
  }
});

function press() {
  const clock = {now: 10_000}, timers = new Map(), on = {}; let id = 0, drawn = 0;
  const add = (t, f) => (on[t] = on[t] || []).push(f);
  const ctx = {S: {view: 'policy'}, Date: {now: () => clock.now}, setTimeout: (f, ms) => { timers.set(++id, [clock.now + ms, f]); return id; }, clearTimeout: i => timers.delete(i), rememberPaneOpener: () => { drawn++; }, $: () => ({}), ic: () => '', root: {addEventListener: add}, document: {addEventListener: add}};
  vm.runInNewContext(cut(views, '  function renderMain()', '  // v1.80.0: 핵심 화면') + cut(read('core/events.js'), "  root.addEventListener('pointerdown'", '  // 창에 직접 입력한 흔적') + ';globalThis.draw = renderMain;', Object.assign(ctx, {globalThis: ctx}));
  const fire = (type, e = {}) => on[type].forEach(f => f({type, button: 0, ...e}));
  const at = kind => ({key: ' ', composedPath: () => [{matches: s => s.split(', ').includes(kind)}]});
  const pass = ms => { clock.now += ms; for (const [i, [t, f]] of [...timers]) if (t <= clock.now) { timers.delete(i); f(); } };
  return {ctx, fire, at, pass, timers, drawn: () => drawn};
}
test('뗀 신호가 오지 않아도 미룬 그리기를 3초 뒤 한 번 한다', () => {
  const a = press(); a.fire('pointerdown'); for (let i = 0; i < 3; i++) a.ctx.draw();
  assert.equal(a.drawn(), 0); assert.equal(a.timers.size, 1, '예약은 하나');
  a.pass(3000); assert.equal(a.drawn(), 1); assert.equal(a.timers.size, 0);
  // 뗀 신호가 오면 예약을 거두고 바로 그린다
  a.fire('pointerdown'); a.ctx.draw(); a.fire('pointerup'); a.pass(50); assert.equal(a.drawn(), 2); a.pass(5000); assert.equal(a.drawn(), 2);
  // 그 사이 다른 화면으로 가면 예약이 남지 않는다
  a.fire('pointerdown'); a.ctx.draw(); a.ctx.S.view = 'mail'; a.ctx.draw(); assert.equal(a.drawn(), 3); assert.equal(a.timers.size, 0);
});
test('단추 위에서 스페이스를 누른 동안에도 미루고, 글을 쓰는 칸의 스페이스는 미루지 않는다', () => {
  const a = press(); a.fire('keydown', a.at('button')); a.ctx.draw(); assert.equal(a.drawn(), 0);
  a.fire('keyup', {key: 'Shift'}); a.pass(100); assert.equal(a.drawn(), 0);
  a.fire('keyup', {key: ' '}); a.pass(50); assert.equal(a.drawn(), 1);
  a.fire('keydown', a.at('textarea')); a.ctx.draw(); assert.equal(a.drawn(), 2);
  a.fire('keydown', {...a.at('button'), key: 'a'}); a.ctx.draw(); assert.equal(a.drawn(), 3);
});
