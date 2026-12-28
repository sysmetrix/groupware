import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src = part => readFileSync(new URL(`../src/live/wc/${part}`, import.meta.url), 'utf8');
const cut = (s, from, to) => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from)));
const data = src('core/data.js'), budget = src('budget/budget.js'), plan = src('budget/plan.js');
const home = src('budget/budget-home.js');

test('교체할 때 전역 이벤트와 할 일 편집창의 감시를 해제한다', () => {
  const destroy = cut(src('core/lifecycle.js'), '  function destroy()', 'tipBubble.remove();');
  assert.match(destroy, /stopBootListeners\(\)/);
  assert.match(destroy, /todoCleanupWorkspace\(\)/);
  for (const [part, lines] of Object.entries({
    'core/data.js': /addEventListener\('(?:beforeunload|pagehide)'[^;]+/g,
    'core/events.js': /document\.addEventListener\(n, pressEnd[^;]+/g,
    'work/notifications-people.js': /document\.addEventListener\('visibilitychange'.*$/gm,
    'schedule/gcal-view.js': /addEventListener\('(?:visibilitychange|focus)'[^;]+/g,
  })) {
    const matches = src(part).match(lines);
    assert.ok(matches?.length, part);
    for (const line of matches) assert.match(line, /bootListenerOptions|bootOptions/, part);
  }
  const window = new EventTarget();
  const ctx = {window, AbortController};
  runInNewContext(cut(data, '  let leavingAt', '  function logError') + '\nthis.noise = leaveNoise; this.stop = stopBootListeners;', ctx);
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(ctx.noise('Failed to fetch'), true);
  const second = {window, AbortController};
  runInNewContext(cut(data, '  let leavingAt', '  function logError') + '\nthis.noise = leaveNoise; stopBootListeners();', second);
  window.dispatchEvent(new Event('beforeunload'));
  assert.equal(second.noise('Failed to fetch'), false);
});

test('조용한 새로고침은 10분 미만의 전체 예산만 남겨 강제 조회하고, 실패해도 남긴다', async () => {
  const old = {projects: [], at: Date.now() - 1000}, next = {projects: [], at: Date.now()};
  const S = {view: 'home', budget: {all: old, allRecs: ['old'], seq: 0}};
  let finish, fail, options;
  const ctx = {S, R: {budgetRecords: () => ['new']}, GW: {budgetAll: opt => { options = opt; return new Promise((res, rej) => { finish = res; fail = rej; }); }}};
  runInNewContext([cut(data, '  function budgetWithinRefreshWindow(', '  // ----- 내 일'), cut(budget, '  async function loadBudgetAll(', '  function budgetQuery'), 'Object.assign(this, {invalidateBudgetRefresh, loadBudgetAll});'].join('\n'), ctx);
  ctx.invalidateBudgetRefresh(true);
  assert.equal(S.budget.all, old);
  const read = ctx.loadBudgetAll();
  assert.equal(options.force, true);
  assert.equal(S.budget.all, old);
  finish(next); await read;
  assert.equal(S.budget.all, next);
  ctx.invalidateBudgetRefresh(true);
  const broken = ctx.loadBudgetAll();
  fail(new Error('offline')); await broken;
  assert.equal(S.budget.all, next);
  assert.equal(S.budget.allErr, 'offline');
  ctx.invalidateBudgetRefresh(true);
  S.view = 'budget'; S.budget.mode = 'all';
  ctx.renderMain = () => assert.fail('사업 상세로 옮긴 뒤에는 전체 표를 다시 그리지 않는다');
  const background = ctx.loadBudgetAll();
  const ledger = {bgtCd: 'A'};
  Object.assign(S.budget, {mode: 'detail', ledger});
  finish(next); await background;
  assert.equal(S.budget.ledger, ledger);
  S.view = 'home';
  ctx.invalidateBudgetRefresh(true);
  const late = ctx.loadBudgetAll(), finishLate = finish;
  const manual = ctx.loadBudgetAll(true);
  assert.equal(S.budget.all, null);
  finishLate(old); await late;
  assert.equal(S.budget.all, null);
  finish(next); await manual;
  S.budget.all = {...old, at: Date.now() - 600000};
  ctx.invalidateBudgetRefresh(true);
  assert.equal(S.budget.all, null);
  S.budget.all = old;
  ctx.invalidateBudgetRefresh();
  assert.equal(S.budget.all, null);
});

test('내 사업은 앞 세목을 표시용으로만 쓰고, 계정 전환 뒤 늦은 응답을 버린다', async () => {
  const S = {view: 'home', budget: {}};
  const ctx = {S, currentKey: 'A', GW: {budgetProject: async () => ({year: 2026, rows: ['old']})}, logError() {}};
  runInNewContext(cut(data, '  function budgetWithinRefreshWindow(', '  function invalidateBudgetRefresh(') + cut(plan, '  const BP =', '  const bpAllPlans') + '\nObject.assign(this, {BP, bpRows, bpLoadRows, bpLoadLedger, budgetPlanForget});', ctx);
  await ctx.bpLoadRows('P', 'F');
  ctx.budgetPlanForget(true);
  assert.deepEqual(ctx.BP.rows['P|F'], ['old']);
  assert.equal(ctx.bpRows('P', 'F'), null);
  ctx.GW.budgetProject = async () => { throw new Error('offline'); };
  await ctx.bpLoadLedger('P', 'F');
  assert.deepEqual(ctx.BP.rows['P|F'], ['old']);
  assert.equal(ctx.BP.err['P|F'], 'offline');
  const status = runInNewContext(cut(home, '  function budgetRefreshStatus(', '  function bmEnsure(') + '\nbudgetRefreshStatus("2026-12-27T04:05:00Z", true)', {esc: String});
  assert.match(status, /새로 조회하지 못했습니다 · 13:05 기준/);
  let finish;
  ctx.GW.budgetProject = () => new Promise(res => { finish = res; });
  const running = ctx.bpLoadRows('P', 'F');
  ctx.currentKey = 'B'; S.budget = {};
  ctx.budgetPlanForget();
  finish({year: 2026, rows: ['late']}); await running;
  assert.equal(ctx.BP.rows['P|F'], undefined);
});

test('상세를 보다 미뤄 둔 예산 갱신은 다른 보기로 옮기거나 검색하면 시작한다', () => {
  let applied = 0, loads = 0;
  const S = {view: 'budget', budget: {mode: 'detail', refreshInvalidationPending: true}}, BM = {open: new Set(), ret: null}, HOME_ACTS = {};
  const ctx = {S, BM, HOME_ACTS, root: {querySelector: () => null}, setTimeout() {}, renderMain() {}, render() {}, applyDeferredBudgetInvalidation() { applied++; }};
  runInNewContext(cut(home, '  HOME_ACTS.bMode =', '\n  };') + '\n};\n' + cut(home, '  function bmChange(', "    if (t.id === 'bAllSort')") + '}\nthis.bmChange = bmChange;', ctx);
  HOME_ACTS.bMode({}, 'detail'); assert.equal(applied, 0);
  HOME_ACTS.bMode({}, 'mine'); assert.equal(applied, 1);
  S.budget.mode = 'detail'; ctx.bmChange({id: 'bSel', value: '__all'}); assert.equal(applied, 2);
  runInNewContext('let pendingIdleAt = 0;' + cut(src('core/timers-keys.js'), '  function applyPendingRefresh(', '  function autoApplyPending') + '\nthis.apply = applyPendingRefresh;', ctx);
  S.budget.mode = 'mine'; ctx.apply({auto: true}); assert.equal(applied, 3);
  S.budget.mode = 'detail'; ctx.apply({auto: true}); assert.equal(applied, 3);
  Object.assign(ctx, {GW: {budgetAll() {}}, loadBudgetAll() { loads++; }});
  runInNewContext(cut(budget, '  function budgetQuery()', '  // 빠른 메뉴') + '\nthis.query = budgetQuery;', ctx);
  Object.assign(S.budget, {q: '여비', all: {}, forceAll: true}); ctx.query(); assert.equal(loads, 1);
  S.budget.forceAll = false; ctx.query(); assert.equal(loads, 1);
});

test('읽는 중이어도 10분이 지난 앞 금액은 비우고, 뒤로 가기로 상세를 떠나도 미룬 갱신을 시작한다', () => {
  assert.match(cut(home, '  function bmEnsure(', '  function bmMineData('), /if \(basis\?\.stale && typeof budgetWithinRefreshWindow/);
  assert.match(cut(home, '  function vBudgetAll(', '    // v1.25.1'), /if \(b\.all && b\.forceAll && typeof budgetWithinRefreshWindow/);
  assert.match(cut(home, '  function budgetPlaceSet(', '    const kept ='), /if \(p\.m !== 'detail'\) \{[^}]*applyDeferredBudgetInvalidation\(\); return; \}/);
});

test('다시 조회에 실패한 관심 사업도 10분이 지나면 앞 금액을 비운다', () => {
  const at = min => new Date(Date.now() - min * 60000).toISOString();
  const BP = {rows: {A: [1], B: [2]}, basis: {A: {stale: true, asOf: at(12)}, B: {stale: true, asOf: at(5)}}, err: {A: 'offline', B: 'offline'}, busy: {}, ledger: {}};
  const ctx = {BP, bmPins: () => [{project: 'A'}, {project: 'B'}], bpKey: p => p, bpLoadLedger: () => assert.fail('실패한 조회를 저절로 되풀이하지 않는다')};
  runInNewContext(cut(data, '  function budgetWithinRefreshWindow(', '  function invalidateBudgetRefresh(') + cut(home, '  function bmEnsure(', '  function bmMineData(') + '\nbmEnsure();', ctx);
  assert.equal(BP.rows.A, undefined); assert.deepEqual(BP.rows.B, [2]);
});

test('사용처가 없는 조각 함수와 예산 공개 목록 항목을 지운다', () => {
  for (const [part, name] of [['budget/plan.js', 'bpForecastFor'], ['schedule/gcal.js', 'gcalOpenTab'], ['todo/todo-views.js', 'todoMonday'], ['areas.json', 'bpForecastFor']]) {
    assert.doesNotMatch(src(part), new RegExp(`\\b${name}\\b`));
  }
});
