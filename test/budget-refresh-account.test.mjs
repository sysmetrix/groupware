import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {handlerSource} from './lib/handlers.mjs';

const data = readFileSync(new URL('../src/live/wc/core/data.js', import.meta.url), 'utf8');
const dataCode = data.slice(data.indexOf('  async function refresh('), data.indexOf('  // ----- 내 일'));
const events = handlerSource();

test('silent busy refresh keeps the visible ledger until pending refresh is applied', async () => {
  const ledger = {bgtCd: 'A1', rows: [{desc: 'visible'}]};
  const S = {loading: false, error: '', settings: {budget: [], mailCount: 1, days: 1, roles: {}}, budget: {generation: 2, seq: 4, mreq: 5, allReq: 6, ledger}, apEpoch: 0, apMore: {}, apPages: {}, apBusy: {}, snooze: {}, hidden: {}, plan: {}, todos: [], history: [], newKeys: new Set(), activity: []};
  const raw = {collectedAt: '2026-11-15T00:00:00.000Z', sessionExpired: false, status: {}};
  const ctx = {S, currentKey: '', getUserKey: () => '', isUserBusy: () => true, root: {activeElement: {tagName: 'INPUT', id: 'ledgerQuery'}}, GW: {collect: async () => raw}, R: {analyze: () => ({actions: [], summary: {high: 0, approvalAction: 0, mailUnread: 0}, status: []}), nextState: () => ({})}, store: {get: () => null, set: () => true}, switchUserStorage: () => false, syncLocal() {}, applyUrgentWords() {}, today: () => '2026-11-15', saveLocal() {}, notifyNew() {}, renderHead() {}, renderBand() {}, renderNav() {}, render() {}, loadForms() {}, toast() {}, mineVisible: () => [], logError() {}, Date, Object, Set};
  vm.createContext(ctx); vm.runInContext(dataCode + '\nthis.refresh = refresh; this.apply = applyDeferredBudgetInvalidation;', ctx);
  await ctx.refresh({silent: true});
  assert.equal(S.budget.ledger, ledger);
  assert.equal(S.budget.refreshInvalidationPending, true);
  assert.equal(S.pendingRefresh, true);
  ctx.apply();
  assert.equal(S.budget.ledger, null);
  assert.equal(S.budget.refreshInvalidationPending, false);
  assert.equal(S.budget.seq, 5);
});

test('refresh discards old-account response when the live account changes during collection', async () => {
  let resolve, live = 'A'; const pending = new Promise(r => { resolve = r; }); let stored = 0;
  const S = {loading:false, error:'', settings:{budget:[],mailCount:1,days:1}, raw:{principal:{empSeq:'A'}}, a:{}, budget:{}};
  const states = [];
  const ctx = {S, currentKey:'A', getUserKey:()=>live, GW:{collect:()=>pending}, render(){states.push({loading:S.loading,error:S.error});}, renderHead(){}, toast(){}, logError(){}, isUserBusy:()=>false, Date, Object, Set, store:{get:(k,d)=>d,set(){stored++;}}};
  vm.createContext(ctx); vm.runInContext(dataCode + '\nthis.refresh = refresh;', ctx);
  const running = ctx.refresh({silent:true}); live = 'B'; resolve({principal:{empSeq:'A'}}); await running;
  assert.equal(S.raw,null); assert.equal(S.a,null); assert.equal(stored,0); assert.match(S.error,/계정이 변경/); assert.equal(S.loading,false); assert.equal(states.at(-1).loading,false); assert.match(states.at(-1).error,/계정이 변경/);
});

test('stale ledger-row click is ignored instead of dereferencing a cleared ledger', async () => {
  const listeners = {};
  const split = {addEventListener() {}};
  const toasts = [];
  const S = {menuOpen: '', paletteOpen: false, helpOpen: false, coach: false, budget: {ledger: null}, pane: {}};
  const ctx = {root: {addEventListener(type, fn) { listeners[type] = fn; }, querySelector() { return null; }, querySelectorAll() { return []; }}, S, AUTO: {running: false}, $: selector => selector === '#split' ? split : null, HOME_ACTS: {}, toast: msg => toasts.push(msg), document: {addEventListener() {}, removeEventListener() {}}, window: {innerWidth: 1200}, setTimeout, clearTimeout};
  vm.createContext(ctx); vm.runInContext(events, ctx); ctx.toast = msg => toasts.push(msg);
  const button = {dataset: {act: 'ledgerRow', i: '0'}, tagName: 'BUTTON', getAttribute: () => null};
  await listeners.click({composedPath: () => [button], preventDefault() {}, stopPropagation() {}});
  assert.equal(toasts.length, 1);
  assert.match(toasts[0], /결의 내역이 새로 고쳐졌습니다/);
});

// 새 탭: 비서가 그룹웨어의 로그인 정보보다 먼저 켜지면 'default'(빈 설정)로 시작한다.
function firstLoadCtx({keys, collect}) {
  const S = {userKey: 'default', loading: false, error: '', settings: {budget: [], mailCount: 1, days: 1}, budget: {}};
  const calls = {collect: [], timers: [], logged: [], switched: []};
  let k = 0;
  const ctx = {S, calls, currentKey: 'u', getUserKey: () => keys[Math.min(k, keys.length - 1)], next() { k++; },
    switchUserStorage(key) { calls.switched.push(key); S.userKey = key; S.settings = {...S.settings, budget: [{project: 'A201', filter: '노121'}]}; return true; },
    GW: {collect: async opt => { calls.collect.push(opt); return collect(opt, calls.collect.length); }},
    setTimeout: fn => { calls.timers.push(fn); }, logError: (w, m) => calls.logged.push(m),
    ingest() {}, loadForms() {}, render() {}, renderHead() {}, toast() {}, isUserBusy: () => false, Date, Object, Set, store: {get: (k, d) => d, set() {}}};
  vm.createContext(ctx); vm.runInContext(dataCode + '\nthis.refresh = refresh;', ctx);
  ctx.ingest = () => {}; ctx.loadForms = () => {}; ctx.logError = (w, m) => calls.logged.push(m); // 이 시험은 읽는 순서만 본다
  return ctx;
}

test('새 탭: 로그인 정보가 생긴 뒤 읽을 때는 빈 기본 설정이 아니라 그 사용자의 관심 사업으로 읽는다', async () => {
  const ctx = firstLoadCtx({keys: ['202030'], collect: () => ({principal: {empSeq: '202030'}})});
  await ctx.refresh({silent: true});
  assert.deepEqual(ctx.calls.switched, ['202030']);
  assert.equal(ctx.calls.collect[0].budget.length, 1, '관심 사업이 빠진 채로 읽지 않는다');
  assert.equal(ctx.S.error, '');
});

test('새 탭: 로그인 정보가 아직 없으면(NOT_LOGGED_IN) 오류로 멈추지 않고 다시 읽는다', async () => {
  const ctx = firstLoadCtx({keys: ['default', '202030'], collect: (opt, n) => { if (n === 1) { const e = new Error('그룹웨어에 로그인되어 있지 않습니다.'); e.code = 'NOT_LOGGED_IN'; throw e; } return {principal: {empSeq: '202030'}}; }});
  await ctx.refresh({silent: true});
  assert.match(ctx.S.error, /기다리는 중/);
  assert.equal(ctx.calls.logged.length, 0, '기다리는 동안은 오류 기록을 남기지 않는다');
  assert.equal(ctx.calls.timers.length, 1);
  ctx.next(); // 그 사이 그룹웨어가 로그인 정보를 적었다
  await ctx.calls.timers[0]();
  await new Promise(r => setImmediate(r));
  assert.equal(ctx.calls.collect.length, 2, '처음 사용자(default)와 달라도 다시 읽는다');
  assert.equal(ctx.calls.collect[1].budget.length, 1);
  assert.equal(ctx.S.error, '');
});

test('정말 로그아웃이면 스무 번(약 1분 반) 다시 읽은 뒤 오류를 한 번만 남긴다', async () => {
  const ctx = firstLoadCtx({keys: ['default'], collect: () => { const e = new Error('그룹웨어에 로그인되어 있지 않습니다.'); e.code = 'NOT_LOGGED_IN'; throw e; }});
  await ctx.refresh({silent: true});
  for (let i = 0; i < 21; i++) { const fn = ctx.calls.timers[i]; if (fn) { await fn(); await new Promise(r => setImmediate(r)); } else await ctx.refresh({silent: true}); }
  assert.equal(ctx.calls.timers.length, 20);
  assert.equal(ctx.calls.logged.length, 1);
  assert.match(ctx.S.error, /로그인되어 있지 않습니다/);
});
