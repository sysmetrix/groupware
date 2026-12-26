// v1.241.1 예산 점검에서 찾은 오류의 재발 방지: 겹친 합계, 첫 관만 쓰던 차트, 예산 0원 과목, 비율 근거 비교, 좁은 화면, 지난 회계연도. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import {homeBudgetCards} from '../src/live/home-model.mjs';
import {teamGroundCheck} from '../src/live/agent-team.mjs';

const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

test('홈 합계: 사업 전체와 그 안의 단위사업을 함께 담아도 두 번 더하지 않는다', () => {
  const c = homeBudgetCards([
    {project: 'P1', filter: '', total: {budget: 1000, executed: 500}, rows: [{code: 'G', budget: 100, executed: 100}]},
    {project: 'P1', filter: 'U', rows: [{code: 'U', budget: 400, executed: 400}]},
    {project: 'P2', filter: 'U', rows: [{code: 'U', budget: 1000, executed: 250}]},
  ]);
  assert.deepEqual([c.items.length, c.total.count, c.total.budget, c.total.executed, c.total.rate, c.failed], [3, 2, 2000, 750, 37.5, 0]);
});

test('보고 차트: 사업 전체는 첫 번째 관이 아니라 합계, 같은 사업의 단위사업은 각자 이름', () => {
  const pct = n => Number(n).toFixed(2) + '%', S = {a: {budget: {elapsedPct: 50, projects: [
    {project: 'P1', filter: '', rows: [{level: '관', code: 'G', name: '첫관', budget: 100, executed: 100, balance: 0}], total: {budget: 1000, executed: 500, balance: 500}},
    {project: 'P1', filter: 'U', rows: [{level: '항', code: 'U', name: '단위', budget: 400, executed: 100, balance: 300}]},
  ]}}, settings: {budget: [{project: 'P1', filter: '', label: '전체이름'}, {project: 'P1', filter: 'U', label: '단위이름'}]}, raw: {data: {}}, history: []};
  const h = vm.runInNewContext(read('wc/core/charts.js') + '\nchartBudget();', {R, S, pct, esc: String, won: String, pgh: () => '', ddayText: () => '', ymd8: String, today: () => '2026-12-22'});
  assert.match(h, /aria-label="전체이름 집행률 50\.00%"/); assert.match(h, /aria-label="단위이름 집행률 25\.00%"/); assert.doesNotMatch(h, /100\.00%/);
});

test('예산이 0원이면 0.00%가 아니라 비율 없음', () => {
  assert.equal(R.budgetRateText(500000, 0), '-'); assert.equal(R.budgetRateText(8923, 10000), '89.23%');
});

test('AI 팀 근거 확인: 반올림한 같은 비율은 맞고, 다른 비율과 99.99%→100%는 걸린다', () => {
  assert.deepEqual(teamGroundCheck('집행률은 89.2%, 50%입니다.', ['집행률 89.23% · 50.00%']), []);
  assert.deepEqual(teamGroundCheck('집행률은 87.1%입니다.', ['집행률 89.23%']), ['87.1%']);
  assert.deepEqual(teamGroundCheck('집행률은 100%입니다.', ['집행률 99.99%']), ['100%']);
});

test('마감 문구는 괄호를 겹쳐 쓰지 않는다', () => {
  assert.equal(R.budgetDeadline({y: 2026, m: 12, d: 26}, []).label, '올해 회계마감(12/15 화)이 지났습니다');
});

test('좁은 화면: 숨기는 다섯째 칸은 계획 칸이 있을 때만, 불러오는 중·실패 안내는 숨기지 않는다', () => {
  const css = read('wc.css'), home = read('wc/budget/budget-home.js');
  assert.match(css, /\.bm-mine-tbl\.has-plan td:nth-child\(5\)/); assert.doesNotMatch(css, /\.bm-mine-tbl td:nth-child\(5\)/);
  assert.match(css, /\.bm-mine-tbl td:nth-child\(2\):not\(\[colspan\]\)/);
  assert.match(css, /\.wc td\.bm-rate\{display:table-cell/, '표 칸을 flex로 바꾸면 줄이 어긋난다');
  assert.match(home, /planCols \? ' has-plan' : ''/);
});

test('재단 전체: 안쪽 과목 표도 사업 줄과 같은 순서(예산·집행·집행률·잔액)', () => {
  const src = read('wc/budget/budget-home.js'), i = src.indexOf('  const bmPrev ='), fn = src.slice(i, src.indexOf('  // ---------- 내보내기: 지금 보는 표를'));
  const h = vm.runInNewContext(fn + ';vBudgetAll()', {R, bmExportBtns: () => '', segBar: () => '', currentKey: 'u', getUserKey: () => 'u', root: {}, renderMain() {}, S: {a: {budget: {elapsedPct: 50, url: ''}}, budget: {all: {year: 2025, projects: [{project: 'P', name: '예시', rows: [{level: '관', code: 'G', name: '관', budget: 1000, executed: 500, balance: 500}]}, {project: 'E', name: '빈사업', rows: []}]}}}, GW: {}, BM: {q: '', sort: 'low', open: new Set()}, bmPins: () => [],
    pgh: () => '', esc: String, won: String, pct: n => n + '%', ic: () => '', bmBar: () => '', bRateHome: (e, b) => e / b * 100, budgetYearHtml: () => '', budgetModeTabs: () => '', budgetBasis: () => '', budgetYear: () => 2025, bmDeadline: () => null, bmDeadlineHtml: () => '', budgetNoData: () => ''});
  assert.deepEqual([...h.match(/bm-all-tbl"><tr>(.*?)<\/tr>/)[1].matchAll(/>([^<]+)<\/th>/g)].map(m => m[1]), ['과목', '예산', '집행', '집행률', '잔액']);
  assert.match(h, /<span>50%<\/span><\/td><td class="num">500<\/td>/); assert.match(h, /2025년 예산 자료가 없는 사업/); assert.match(h, /\(단위: 원\)/);
});
