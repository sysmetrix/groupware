// v1.242 예산 고도화: 통계목별 집계, 집행잔액, 전년도 짝, 합계 검산, 보고용 표, 자동 새로고침 때 보던 화면 유지. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import {docExportXlsx} from '../src/live/doc-export.mjs';
import {homeBudgetCards, homeBudgetLine} from '../src/live/home-model.mjs';

const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const row = (level, code, name, path, budget, executed) => ({level, code, name, path, budget, executed, balance: budget - executed});
// 항 하나에 통계목 두 개
const project = (id, name, a, b) => ({project: id, name, rows: [
  row('관', 'G', '사업비', 'G|', a[0] + b[0], a[1] + b[1]), row('항', 'H', '○ 예시 활동', 'G|H|', a[0] + b[0], a[1] + b[1]),
  row('목', 'M1', '200 경비_201-03 행사운영비(25년)', 'G|H|M1|', ...a), row('세', 'S1', '○ 예시 운영비', 'G|H|M1|S1|', ...a),
  row('목', 'M2', '300 경상이전_301 일반보상금', 'G|H|M2|', ...b), row('세', 'S2', '예시 보상금', 'G|H|M2|S2|', ...b)]});
const ALL = {year: 2026, projects: [project('P1', '가사업', [1000, 900], [500, 500]), project('P2', '나사업', [300, 310], [200, 50]), {project: 'P0', name: '예시(세입)', rows: [row('관', 'G', '수입', 'G|', 0, 9999), row('목', 'M9', '목적사업수입(622-01)', 'G|M9|', 0, 9999)]}, {project: 'P9', name: '못읽음', rows: [], error: 'X'}]};

test('통계목: 코드와 이름을 뽑고, 이월 표시와 비목 이름은 뗀다', () => {
  assert.deepEqual(R.budgetStat('200 경비_201-03 행사운영비(25년)'), {code: '201-03', name: '행사운영비'});
  assert.deepEqual(R.budgetStat('100 인건비_107 퇴직급여'), {code: '107', name: '퇴직급여'});
  assert.deepEqual(R.budgetStat('○ 예시 운영비(출)'), {code: '', name: '통계목 미분류'});
});
test('통계목별 합계는 사업별 합계와 같고 세입·미조회 사업은 빠진다', () => {
  const g = R.budgetByStat(ALL), p = R.budgetProjects(ALL).filter(x => !x.income && !x.empty && !x.error);
  assert.deepEqual(g.map(x => [x.code, x.name, x.budget, x.executed, x.left, x.rows.length]), [['201-03', '행사운영비', 1300, 1210, 90, 2], ['301', '일반보상금', 700, 550, 150, 2]]);
  for (const k of ['budget', 'executed']) assert.equal(g.reduce((s, x) => s + x[k], 0), p.reduce((s, x) => s + x[k], 0));
});
test('지출 사업 안의 세입 과목은 집행액·통계목·집행잔액에 들어가지 않는다', () => {
  const p = project('P1', '가사업', [1000, 900], [500, 500]); p.rows.push(row('관', '세입61', '영업외수익', '세입61|', 0, 400), row('목', '세입611', '기타이자수익(671-01)', '세입61|세입611|', 0, 400), row('세', '세입6111', '기타수입', '세입61|세입611|세입6111|', 0, 400));
  const all = {projects: [p]}, [x] = R.budgetProjects(all);
  assert.deepEqual([x.executed, x.incomeIn, x.income, x.rows.length], [1400, 400, false, 2]);
  assert.equal(R.budgetByStat(all).reduce((s, g) => s + g.executed, 0), 1400); assert.deepEqual(R.budgetLeftRows(all).map(r => r.balance), [100]);
  assert.equal(R.budgetProjectTotals(all)[0].executed, 1400, '비서 답도 같은 값');
});
test('집행잔액: 예산 초과가 맨 앞, 그다음 잔액 큰 순, 잔액 0인 세목은 뺀다', () => {
  assert.deepEqual(R.budgetLeftRows(ALL).map(r => [r.project, r.name, r.stat, r.hangName, r.balance]), [['P2', '예시 운영비', '행사운영비', '예시 활동', -10], ['P2', '예시 보상금', '일반보상금', '예시 활동', 150], ['P1', '예시 운영비', '행사운영비', '예시 활동', 100]]);
});
test('전년도 짝: 코드가 같아도 이름이 다르면 다른 사업이다', () => {
  const find = R.budgetPrevFinder({projects: [{project: 'P1', rows: [row('항', 'H1', '○ 예시 활동(25년)', '', 10, 5), row('항', 'H2', '전혀 다른 사업', '', 20, 5), row('항', 'H7', '코드 바뀐 사업', '', 30, 5)]}]});
  assert.equal(find('P1', {level: '항', code: 'H1', name: '예시 활동'}).budget, 10);
  assert.equal(find('P1', {level: '항', code: 'H2', name: '새 사업'}), null);
  assert.equal(find('P1', {level: '항', code: 'H3', name: '코드 바뀐 사업'}).budget, 30);
  assert.equal(find('P5', {level: '항', code: 'H1', name: '예시 활동'}), null);
});
test('합계 검산: 맞으면 비어 있고, 어긋난 단계와 차액을 돌려준다', () => {
  assert.deepEqual(R.budgetIntegrity(ALL), []);
  const bad = JSON.parse(JSON.stringify(ALL)); bad.projects[0].rows[5].executed -= 7; bad.projects[0].rows[5].balance += 7;
  assert.deepEqual(R.budgetIntegrity(bad), [{project: 'P1', name: '가사업', level: '세', budget: 0, executed: -7}]);
});
const LINES = [{cells: ['합계'], budget: 1000, executed: 892.3 * 1, prev: {budget: 500, executed: 450}, total: true}, {cells: ['새 사업'], budget: 100, executed: 120, prev: null}, {cells: ['예산 없음'], budget: 0, executed: 5, prev: {budget: 0, executed: 0}}];
test('보고용 표: 전년도 증감은 %p, 예산 0원과 전년도 없음은 0이 아니라 -', () => {
  const t = R.budgetSheet({title: '예시', labels: ['사업'], widths: [20], lines: LINES, compare: true}), at = (i, h) => t.rows[i][t.head.indexOf(h)];
  assert.deepEqual([at(0, '집행률(%)'), at(0, '전년도 집행률(%)'), at(0, '집행률 증감(%p)')], [89.23, 90, -0.77]);
  assert.deepEqual([at(1, '전년도 예산액'), at(1, '집행률 증감(%p)'), at(1, '비고'), at(1, '집행잔액')], ['-', '-', '예산 초과', -20]);
  assert.equal(at(2, '집행률(%)'), '-');
  assert.deepEqual(t.bold, [0]); assert.equal(t.landscape, true); assert.ok(t.rows.every(r => r.length === t.head.length && t.widths.length === t.head.length));
});
test('엑셀: 금액은 숫자 서식, 집행률은 소수 둘째 자리 서식, 합계 줄은 굵게', () => {
  const x = new TextDecoder().decode(docExportXlsx(R.budgetSheet({title: '예시', sub: ['단위: 원, %'], labels: ['사업'], widths: [20], lines: LINES.slice(1)})));
  assert.match(x, /<c r="B4" s="6"><v>100<\/v>/); assert.match(x, /<c r="D4" s="7"><v>120<\/v>/); assert.match(x, /<c r="D5" s="7" t="inlineStr"/);
  const xf = x.match(/<cellXfs count="(\d+)">(.*?)<\/cellXfs>/); assert.equal((xf[2].match(/<xf /g) || []).length, Number(xf[1]));
  assert.match(new TextDecoder().decode(docExportXlsx(R.budgetSheet({labels: ['사업'], lines: LINES}))), /<c r="B3" s="9"><v>1000<\/v>/);
});
test('한글용 표: 특수문자를 막고 숫자는 쉼표·둘째 자리', () => {
  const c = R.budgetSheetRich(R.budgetSheet({title: '<b>', labels: ['사업'], lines: [{cells: ['<img src=x>'], budget: 1234567, executed: 1234567}]}));
  assert.doesNotMatch(c.html, /<img|<b><b>/); assert.match(c.html, /<td align="right">1,234,567<\/td>/); assert.match(c.text, /1,234,567\t1,234,567\t100\.00\t0/);
});
test('자동 새로고침은 보고 있는 사업 상세의 자료를 떠날 때 갱신한다', () => {
  assert.match(read('wc/core/data.js'), /deferBudgetInvalidation: deferRender \|\| \(silent && !!S\.open && S\.view === 'budget' && S\.budget\?\.mode === 'detail'\)/);
  assert.match(read('wc/core/timers-keys.js'), /if \(!auto \|\| S\.view !== 'budget' \|\| S\.budget\?\.mode !== 'detail'\) applyDeferredBudgetInvalidation\(\)/); assert.match(read('wc/core/timers-keys.js'), /applyPendingRefresh\(\{auto: true\}\)/);
  const v = read('wc/core/views.js'), i = v.indexOf('  function viewDefaults(v) {'), fn = v.slice(i, v.indexOf('\n  }\n', i) + 5);
  const run = to => { let n = 0; vm.runInNewContext(fn + `;viewDefaults('${to}')`, {S: {}, applyDeferredBudgetInvalidation: () => { n++; }, today: () => '2026-12-22'}); return n; };
  assert.equal(run('home'), 1); assert.equal(run('budget'), 1, '다른 화면에서 들어올 때도 미룬 갱신을 반영한다');
});
test('새해: 자료가 아직 없는 것과 읽기 실패를 다르게 말한다', () => {
  assert.match(homeBudgetLine({cards: homeBudgetCards([{project: 'P', rows: []}])}).text, /아직 그룹웨어에 없습니다/);
  assert.match(homeBudgetLine({cards: homeBudgetCards([{project: 'P', error: 'X'}])}).text, /조회하지 못했습니다/);
  for (const f of ['budget-home.js', 'budget.js']) assert.match(read('wc/budget/' + f), /예산에 이 \$\{[^}]*'세목' : '단위사업'\}/);
});
test('전년도 비교: 못 읽은 사업이 있으면 합계를 견주지 않고, 자료 없는 해는 0원으로 보지 않는다', () => {
  const src = read('wc/budget/budget-home.js'), i = src.indexOf('  const bmPrev ='), code = src.slice(i, src.indexOf('  function vBudgetAll() {'));
  const run = (prev, view = 'proj', all = ALL) => vm.runInNewContext(code + ';bmAllData()', {R, S: {budget: {all, prevAll: prev, prevOwner: 'u'}}, BM: {cmp: true, view, sort: 'order'}, bmPins: () => [], currentKey: 'u', GW: {}, esc: String});
  const clean = {...ALL, projects: ALL.projects.slice(0, 3)}, last = {...clean, year: 2025};
  assert.equal(run(last, 'proj', clean).total.prev.budget, 2000);
  for (const view of ['proj', 'stat']) { const d = run(last, view); assert.equal(d.total.prev, null, '올해 못 읽은 사업이 있으면 합계 비교 생략'); assert.deepEqual([...d.gap], ['못읽음']); }
  const half = {year: 2025, projects: [clean.projects[0], {project: 'P2', name: '나사업', rows: [], error: 'X'}]}, d = run(half, 'proj', clean);
  assert.equal(d.list.find(x => x.code === 'P2').prevMiss, true); assert.equal(d.list.find(x => x.code === 'P1').prev.budget, 1500);
  const none = run({year: 2025, projects: clean.projects.map(p => ({...p, rows: []}))}, 'proj', clean); assert.equal(none.noPrev, true); assert.equal(none.prev, null); assert.equal(none.total.prev, null);
});
test('전년도 응답: 연도를 바꾼 뒤 늦게 온 옛 응답은 버리고, 계정이 바뀌면 담지 않는다', async () => {
  const src = read('wc/budget/budget-home.js'), i = src.indexOf('  const bmPrev ='), code = src.slice(i, src.indexOf('  const bmRowName ='));
  const waits = [], b = {all: {year: 2026}}, ctx = {S: {budget: b, view: 'budget'}, GW: {budgetAll: () => new Promise(r => waits.push(r))}, budgetMode: () => 'all', renderMain() {}, currentKey: 'u', getUserKey: () => ctx.live, live: 'u'};
  vm.createContext(ctx); vm.runInContext(code + ';this.load = loadBudgetPrev;', ctx);
  const p1 = ctx.load(); b.prevReq++; b.prevBusy = 0; const p2 = ctx.load(); waits[1]({year: 2025, tag: 'new'}); await p2; waits[0]({year: 2025, tag: 'old'}); await p1;
  assert.equal(b.prevAll.tag, 'new'); assert.equal(b.prevBusy, 0);
  b.prevAll = null; const p3 = ctx.load(); ctx.live = 'v'; waits[2]({year: 2025}); await p3; assert.equal(b.prevAll, null); assert.equal(b.prevBusy, 0, '읽는 중 표시가 남지 않는다');
});
test('사업을 읽는 사이 사업만 바뀌면 멈추지 않고 바뀐 사업을 읽는다', async () => {
  const src = read('wc/budget/budget.js'), code = src.slice(src.indexOf('  async function loadBudget()'), src.indexOf('  async function loadLedger('));
  const asked = [], b = {project: 'A', filter: '', seq: 0, catalog: [{}]}, ctx = {S: {budget: b, view: 'budget', settings: {budget: []}}, GW: {budgetProject: async t => { asked.push(t.project); if (asked.length === 1) b.project = 'B'; return {project: t.project, rows: [{code: 'x', path: 'x'}]}; }}, renderMain() {}, loadLedger() {}};
  vm.createContext(ctx); vm.runInContext(code + ';this.load = loadBudget', ctx); await ctx.load(); await new Promise(r => setImmediate(r));
  assert.deepEqual(asked, ['A', 'B']); assert.equal(b.busy, false); assert.equal(b.table.project, 'B');
  assert.match(read('wc/core/overlays.js'), /if \(go\('budget'\)\) HOME_ACTS\.bOpen/);
});
test('올해 경과율과 견주는 표시가 예산 차트·브리핑에 남아 있지 않다', () => {
  for (const f of ['wc/core/charts.js', 'briefing.mjs']) assert.doesNotMatch(read(f), /연간 경과/, f);
});
