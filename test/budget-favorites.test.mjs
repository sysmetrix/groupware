import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import {homeBudgetCards, homeBudgetLine} from '../src/live/home-model.mjs';
import {setxBuild} from '../src/live/settings-transfer.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const home = read('wc/budget/budget-home.js'), acts = read('wc/budget/actions.js');
const cut = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); const j = s.indexOf(b, i); assert.ok(j > i, b); return s.slice(i, j); };
const plain = x => JSON.parse(JSON.stringify(x));
const pin = (filter, more) => ({project: 'P', filter, label: filter, ...more});
const row = (code, level, path, budget, executed) => ({code, name: code, level, path, budget, executed, balance: budget - executed});
const ROWS = [row('가1', '관', '가1|', 1000, 600), row('가11', '항', '가1|가11|', 700, 400), row('가1111', '세', '가1|가11|가111|가1111|', 300, 200)];

function world(budget, {save = () => true, group = ''} = {}) {
  const S = {settings: {budget, budgetGroups: ['자주 봄']}, budget: {}, undo: []}, toasts = [];
  const ctx = {S, R, HOME_ACTS: {}, BM: {group, mineSort: 'own', edit: false}, BP: {rows: {}, basis: {}}, budgetThisYear: () => 2026, toast: m => toasts.push(m), toastUndo: m => toasts.push('↩' + m), pushUndo: (l, sets, run) => S.undo.push(run),
    renderMain() {}, root: {querySelector: () => null, querySelectorAll: () => []}, saveLocal: () => { const ok = save(S); S.settings = {...S.settings}; return ok; }};
  runInNewContext([cut(home, '  const bmGroups =', '  // 관심 사업 목록 정리'), cut(home, '  const bmPins =', '\n'), cut(home, '  function budgetPinned(', '  function budgetMode()'),
    cut(home, '  HOME_ACTS.bmMineSort =', '  HOME_ACTS.bmGrpAdd ='), cut(home, '  function bmMineOrder(', '  function vBudgetMine()'), cut(acts, '  HOME_ACTS.bPin =', '  HOME_ACTS.budgetTab ='),
    ';Object.assign(globalThis, {budgetPinned, bmMineOrder});'].join('\n'), ctx);
  return {S, ctx, toasts, list: () => plain(ctx.S.settings.budget), act: (name, d, v) => ctx.HOME_ACTS[name]({dataset: d}, v, {stopPropagation() {}})};
}

test('빼면 되돌리기에 자리와 그룹까지 남기고, 그룹을 보던 중이면 그 그룹에 담는다', () => {
  const w = world([pin('가11', {group: '자주 봄'}), pin('가12')]);
  w.act('bPin', {p: 'P', f: '가11'});
  assert.deepEqual(w.list().map(x => x.filter), ['가12']); assert.match(w.toasts[0], /^↩/);
  w.act('bPin', {p: 'P', f: '가13', l: '가13'}); w.act('bmGrpSet', {p: 'P', f: '가12'}, '자주 봄');
  w.S.undo[0]();
  assert.deepEqual(w.list().map(x => x.filter + (x.group || '')), ['가11자주 봄', '가12자주 봄', '가13'], '뺀 뒤에 한 일은 그대로 둔다');
  w.S.undo[0](); assert.equal(w.list().length, 3, '이미 있으면 다시 넣지 않는다');
  const g = world([], {group: '자주 봄'});
  g.act('bPin', {p: 'P', f: '가1111', l: '강사수당', h: '가11', hn: '자치'});
  assert.equal(g.list()[0].group, '자주 봄'); assert.match(g.toasts[0], /세목을 내 사업 ‘자주 봄’ 그룹에 추가/);
});

test('저장하지 못하면 설정 객체가 바뀌었어도 목록을 되돌린다', () => {
  for (const [name, d, v] of [['bPin', {p: 'P', f: '가13'}], ['bPin', {p: 'P', f: '가11'}], ['bmMove', {p: 'P', f: '가11'}, '1'], ['bmGrpSet', {p: 'P', f: '가11'}, '자주 봄'], ['bUnpin', {i: '0'}]]) {
    const w = world([pin('가11'), pin('가12')], {save: () => false});
    w.act(name, d, v); assert.deepEqual(w.list(), [pin('가11'), pin('가12')], name); assert.match(w.toasts[0], /저장하지 못했습니다/);
  }
});

test('보이는 줄끼리만 자리를 바꾸고 다른 그룹 항목은 그대로 둔다', () => {
  const w = world([pin('가', {group: '자주 봄'}), pin('나'), pin('다', {group: '자주 봄'})], {group: '자주 봄'});
  w.act('bmMove', {p: 'P', f: '다'}, '-1'); assert.deepEqual(w.list().map(x => x.filter), ['다', '나', '가']);
  w.act('bmMove', {p: 'P', f: '다'}, '-1'); assert.deepEqual(w.list().map(x => x.filter), ['다', '나', '가'], '맨 위에서는 움직이지 않는다');
  w.act('bmGrpSet', {p: 'P', f: '다'}, ''); assert.equal('group' in w.list()[0], false);
  w.act('bmGrpSet', {p: 'P', f: '나'}, '없는 그룹'); assert.equal(w.list()[1].group, undefined);
});

test('정렬은 잔액·집행률로 세우고 읽지 못한 줄은 뒤로 보낸다', () => {
  const r = (id, budget, executed) => ({id, c: budget === null ? null : {f: {budget, executed}}}), rows = [r('읽는중', null), r('가', 100, 90), r('나', 1000, 950), r('다', 200, 100)];
  const w = world([]), ids = s => { w.ctx.BM.mineSort = s; return w.ctx.bmMineOrder(rows).map(x => x.id).join(); };
  assert.equal(ids('own'), '읽는중,가,나,다'); assert.equal(ids('left'), '다,나,가,읽는중'); assert.equal(ids('low'), '다,가,나,읽는중');
});

test('홈은 새로고침 전에도 지금 담긴 목록을 따르고, 모르는 금액은 지어내지 않는다', () => {
  const w = world([pin('가1111', {h: '가11', hn: '자치'}), pin('가11'), pin(''), pin('가99')]), got = [{...pin('가11'), rows: [ROWS[1]]}, {...pin('뺀것'), rows: [ROWS[0]]}];
  w.S.budget.all = {year: 2026, projects: [{project: 'P', rows: ROWS}]};
  const list = w.ctx.budgetPinned(got);
  assert.deepEqual([...list].map(x => x.filter), ['가1111', '가11', '', '가99'], '뺀 것은 없고 순서는 내 순서');
  const cards = homeBudgetCards(list);
  assert.equal(cards.items[0].budget, 300); assert.equal(cards.items[2].label, '조회 전', '사업 전체 합계는 모르면 비워 둔다'); assert.equal(cards.items[3].label, '단위사업 없음');
  assert.equal(cards.total.budget, 700); assert.equal(cards.failed, 1);
  w.S.budget.all.year = 2025; assert.equal(w.ctx.budgetPinned([])[0].wait, true, '지난해 자료로 채우지 않는다');
  assert.match(homeBudgetLine({cards: homeBudgetCards(w.ctx.budgetPinned([]))}).text, /다음 새로고침/);
  w.ctx.BP.rows['P|가1111'] = []; w.ctx.BP.basis['P|가1111'] = {rowCount: 0};
  assert.equal(homeBudgetCards(w.ctx.budgetPinned([])).items[0].label, '자료 없음', '예산이 아직 없는 해를 없어진 세목으로 말하지 않는다');
});

test('없어진 세목은 세목이라고 알리고, 그룹은 설정 파일로 옮겨진다', () => {
  assert.equal(homeBudgetCards([{...pin('가1111', {h: '가11'}), rows: [], rowCount: 5}]).items[0].label, '세목 없음');
  const s = JSON.parse(setxBuild({budget: [pin('가11', {group: ' 자주 봄 '})], budgetGroups: ['자주 봄', '자주 봄', '']})).settings;
  assert.equal(s.budget[0].group, '자주 봄'); assert.deepEqual(s.budgetGroups, ['자주 봄']);
});

test('다른 화면에서 같은 사업의 다른 세목·사업 전체를 누르면 보던 세목이 남지 않고 올해 자료로 연다', () => {
  const line = acts.split('\n').find(l => l.includes('HOME_ACTS.goBudgetCode ='));
  const run = (v, b) => { const S = {view: 'overview', budget: {seq: 0, mode: 'mine', year: 2025, project: 'P', filter: '가1111', table: {project: 'P', rows: [{code: '가1111'}]}, ...b}}, ctx = {S, HOME_ACTS: {}, leavePane: () => true, budgetYearReset: y => { S.budget.year = y; S.budget.table = null; }, go: () => true, renderMain() {}, loadLedger: c => { S.opened = c; }}; runInNewContext(line, ctx); ctx.HOME_ACTS.goBudgetCode({dataset: {p: 'P'}}, v); return S; };
  let s = run('가1112'); assert.equal(s.budget.filter, ''); assert.equal(s.budget.pendingLedger, '가1112'); assert.equal(s.budget.year, 0);
  s = run(''); assert.equal(s.budget.filter, ''); assert.equal(s.budget.table, null); assert.equal(s.budget.pendingLedger, '');
  s = run('가1111', {year: 0}); assert.equal(s.budget.filter, '가1111'); assert.equal(s.opened, '가1111', '보던 표에 있는 과목은 그대로 연다');
});

test('전체 새로고침은 내 사업 자료도 비우고, 보던 결의 내역을 다시 열게 한다', () => {
  const src = cut(read('wc/core/data.js'), '  function invalidateBudgetRefresh(', '  function applyDeferredBudgetInvalidation()'), plan = cut(read('wc/budget/plan.js'), '  const BP =', '  function budgetBasis(');
  const S = {view: 'budget', budget: {seq: 1, mode: 'detail', budgetTab: 'ledger', month: '03', ledger: {bgtCd: '__ALL'}}};
  const BP = runInNewContext(plan + '\n' + src + ';for (const m of [BP.rows, BP.basis, BP.ledger, BP.err, BP.busy]) m.a = 1; invalidateBudgetRefresh(); BP;', {S});
  for (const m of [BP.rows, BP.basis, BP.ledger, BP.err, BP.busy]) assert.deepEqual(Object.keys(m), []);
  assert.equal(S.budget.pendingLedger, '__ALL'); assert.equal(S.budget.keep.month, '03'); assert.equal(S.budget.ledger, null);
});

test('읽는 중에 새로고침으로 비워져도 과목부터 다시 읽고, 끝없이 다시 그리지 않는다', async () => {
  const plan = read('wc/budget/plan.js'), waits = [], S = {view: 'budget', budget: {}, settings: {budget: [pin('가1111')]}};
  let draws = 0, asked = 0;
  const ctx = {S, currentKey: 'U', GW: {budgetProject: async () => { asked++; return {year: 2026, rows: ROWS.filter(r => r.code === '가1111'), rowCount: 3}; }, budgetLedger: () => new Promise(r => waits.push(() => r({rows: []})))}, logError() {}, budgetMode: () => 'mine', renderMain: () => { if (++draws > 50) throw new Error('다시 그리기가 끝나지 않는다'); ctx.bmEnsure(); }};
  runInNewContext([cut(plan, '  const BP = {', '  function budgetBasis('), cut(plan, '  function bpRows(', '  // 편집기의'), cut(plan, '  async function bpLoadLedger(', '  const bpAllPlans ='), cut(home, '  const bmPins =', '\n'), cut(home, '  function bmEnsure()', '  function bmMineData()'), ';Object.assign(globalThis, {bmEnsure, budgetPlanForget, BP});'].join('\n'), ctx);
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };
  ctx.bmEnsure(); await settle(); ctx.budgetPlanForget();
  while (waits.length) { waits.shift()(); await settle(); }
  assert.ok(draws <= 3, '다시 그리기 ' + draws + '회'); assert.equal(asked, 2); assert.ok(ctx.BP.rows['P|가1111'] && ctx.BP.ledger['P|가1111']); assert.equal(ctx.BP.busy['P|가1111'], null);
});
