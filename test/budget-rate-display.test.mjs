import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import {bpForecast, bpProjection} from '../src/live/todo-plan.mjs';
import {segBar} from './lib/ui.mjs';

const cases = [
  ['잔액 1,523원', 10_000_000, 9_998_477, 99.98, '95% 이상 집행'],
  ['전액 집행', 100_000, 100_000, 100, '전액 집행'],
  ['초과 집행', 100_000, 100_160, 100.16, '예산 초과'],
  ['일반 집행', 100_000, 74_250, 74.25],
  ['99.949%', 100_000, 99_949, 99.95, '95% 이상 집행'],
  ['99.95%', 100_000, 99_950, 99.95, '95% 이상 집행'],
  ['99.999%', 100_000, 99_999, 99.99, '95% 이상 집행'],
  ['100.001%', 100_000, 100_001, 100.01, '예산 초과'],
  ['예산 0원', 0, 0, 0],
  ['음수 예산', -100_000, 50_000, 0, '예산 초과'],
];

for (const [name, budget, executed, expected, label] of cases) {
  test(`${name}: 집행률과 과목 표시`, () => {
    const row = {budget, executed, balance: budget - executed, level: '관'};
    assert.equal(R.budgetFlag(row)?.label, label);
    const [project] = R.budgetProjectTotals({projects: [{rows: [row]}]});
    assert.equal(project.rate, expected, '사업 합계');
    assert.equal(project.top[0]?.rate ?? 0, expected, '관 합계');
    assert.equal(R.budgetRate(executed, budget), expected);
  });
}

const fragments = ['home/home-cards.js', 'budget/budget.js', 'budget/plan.js', 'budget/budget-home.js']
  .map(file => readFileSync(new URL(`../src/live/wc/${file}`, import.meta.url), 'utf8')).join('\n');
const pct = n => `${(Math.round(Number(n || 0) * 100) / 100).toFixed(2)}%`;

function render(budget, executed) {
  const makeRow = (level, code) => ({level, code, name: code, budget, executed, balance: budget - executed, rate: 100});
  const rows = [makeRow('관', 'top'), makeRow('항', 'unit'), makeRow('세', 'leaf')];
  const pin = {project: 'P1', filter: 'unit', label: '시험 사업'};
  const b = {...pin, mode: 'detail', table: {rows}, all: {projects: [{...pin, name: pin.label, rows}]}};
  const context = vm.createContext({
    R: {...R, bpForecast, bpProjection}, S: {budget: b, settings: {budget: [pin]}, a: {budget: {}}}, TD: {list: []},
    HOME_ACTS: {}, GW: {}, root: {addEventListener() {}}, segBar, esc: String, won: String, pct, ic: () => '', pgh: () => '',
    today: () => '2026-12-22', shortLabels: names => names,
    homeData: {loaded: true, budgetProjects: [{...pin, rows: [rows[1]]}]},
  });
  return vm.runInContext(`${fragments}
    BP.rows['P1|unit'] = S.budget.table.rows;
    BP.ledger['P1|unit'] = {rows: [], fails: [], sum: 0, exec: 0, at: 0};
    [homeBudgetHtml(homeData), vBudgetAll(), vBudgetMine(), vBudget(), bpView(S.budget)];`, context);
}

for (const [name, budget, executed, expected, label] of cases.slice(0, 3)) {
  test(`${name}: 홈 카드와 예산 화면의 실제 표시`, () => {
    const [home, all, mine, detail, plan] = render(budget, executed);
    const shown = pct(expected);
    assert.deepEqual([
      home.match(/class="hmx-bv">([^<]+)/)?.[1],
      all.match(/재단 전체 · 집행률 <b>([^<]+)/)?.[1],
      ...Array.from(all.matchAll(/<span>([\d.]+%)<\/span>/g), match => match[1]),
      mine.match(/class="bm-rate">.*?<span>([\d.]+%)<\/span>/)?.[1],
      detail.match(/집행률<\/span><strong>([^<]+)/)?.[1],
      plan.match(/집행 \d+원 \(([^)]+)\)/)?.[1],
    ], Array(8).fill(shown));
    assert.equal(home.match(/class="hmx-tag">([^<]+)/)?.[1], label);
    assert.ok(all.includes(`>${label}</span>`));
    assert.ok(detail.includes(`>${label}</span>`));
  });
}

test('계획의 초과 판정은 반올림 전 예상 집행률을 쓴다', () => {
  const budget = 100_000, executed = 100_001;
  assert.ok(bpForecast({rows: [{level: '세', budget, executed}]}).forecastRate > 100.0001);
  assert.match(render(budget, executed)[4], /연말 예상 집행액<\/b>.*?<b class="err">100\.01%<\/b>/);
});
