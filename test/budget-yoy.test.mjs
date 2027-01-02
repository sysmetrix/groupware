import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {budgetYoY} from '../src/live/budget-model.mjs';
import {segBar} from './lib/ui.mjs';

// v1.108.2 작년 같은 시기 비교: 1월~끝난 달 누계를 올해와 작년으로 견준다. 읽지 못한 달이 있으면 비교하지 않는다.
test('끝난 달까지의 누계를 견주고 비율을 낸다', () => {
  const cur = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, null];
  const prev = [80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 400];
  const y = budgetYoY(cur, prev, 11);
  assert.equal(y.upTo, 11); assert.equal(y.cur, 1100); assert.equal(y.prev, 880); assert.equal(y.ratio, 1100 / 880);
});

test('끝나지 않은 달(null)은 범위 밖이면 상관없고, 범위 안이면 비교하지 않는다', () => {
  const prev = Array(12).fill(10);
  assert.ok(budgetYoY([1, 2, 3, null, null, null, null, null, null, null, null, null], prev, 3));
  assert.equal(budgetYoY([1, 2, null, 4], prev, 4), null);
  assert.equal(budgetYoY([1, 2, 3, 4], [1, 2, null, 4], 4), null);
});

test('작년 누계가 0 이하이거나 자료가 짧거나 잘못이면 null이고, 달 수는 1~12로 맞춘다', () => {
  assert.equal(budgetYoY([5, 5], [0, 0], 2), null);
  assert.equal(budgetYoY([5, 5], [-5, 0], 2), null);
  assert.equal(budgetYoY([5], [5, 5], 2), null);
  assert.equal(budgetYoY(null, [1], 1), null);
  assert.equal(budgetYoY([7], [7], 0).upTo, 1);
  assert.equal(budgetYoY(Array(12).fill(1), Array(12).fill(1), 99).upTo, 12);
  assert.equal(budgetYoY([1, 2], [2, 4], 2).ratio, 0.5);
});

test('사업 상세는 작년 월별도 함께 읽고, 점선 눈금과 누계 문구를 보인다', () => {
  const det = readFileSync(new URL('../src/live/wc/budget/budget.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.match(det, /GW\.budgetMonthly\(\{project, code, year: yr - 1\}\)\.catch\(\(\) => null\)/);
  assert.match(det, /res\.prev = await prevP/);
  assert.match(det, /R\.budgetYoY\(vals, pv, upTo\)/);
  assert.match(det, /class="budget-month-prev" style="bottom:/);
  assert.match(det, /같은 달 비교는 일부 달을 읽지 못해 생략/);
  assert.match(css, /\.wc \.budget-month-prev\{position:absolute;/);
  assert.match(css, /\.wc \.budget-month-plot\{position:relative;/);
});

test('월별 차트가 작년 점선 눈금과 누계 문구를 그리고, 작년 자료가 없으면 올해 차트만 그린다', () => {
  const src = readFileSync(new URL('../src/live/wc/budget/budget.js', import.meta.url), 'utf8');
  const code = src.slice(src.indexOf('  const isPinned ='), src.indexOf('  // 모든 사업에서 찾은 과목'));
  const month = (n, v) => ({rows: [{code: '항', executed: v}]});
  const cur = Array.from({length: 12}, (_, i) => month(i + 1, i < 11 ? 100 : 0)), prevM = Array.from({length: 12}, (_, i) => month(i + 1, 80));
  const mk = prev => ({project: 'A', filter: '항', q: '', table: {project: 'A', year: '2026', rows: [{code: '항', level: '세', name: '항', budget: 2000, executed: 1100, balance: 900, rate: 55}]}, monthly: {code: '항', months: cur, prev}, month: ''});
  const ctxOf = b => { const c = {S: {budget: b, settings: {budget: []}, a: {budget: {elapsedPct: 94, url: ''}}}, segBar, esc: x => String(x ?? ''), won: String, pct: String, ic: () => '', pgh: () => '', shortLabels: a => a, ymd8: String,
    R: {kstNow: () => ({y: 2026, m: 12, d: 10}), budgetYoY, budgetFlag: () => null}};
    vm.createContext(c); vm.runInContext(code + '\nthis.render = vBudget;', c); return c; };
  let html = ctxOf(mk({months: prevM})).render();
  assert.equal((html.match(/class="budget-month-prev"/g) || []).length, 12);
  assert.match(html, /11월 말 누계 올해 1100원 · 작년 880원\(작년의 125%\)/);
  assert.match(html, /1월 집행 100원 · 작년 80원/);
  html = ctxOf(mk(null)).render();
  assert.doesNotMatch(html, /budget-month-prev|11월 말 누계/); assert.match(html, /12월/);
  html = ctxOf(mk({months: prevM.map((m, i) => (i === 3 ? {error: true} : m))})).render();
  assert.match(html, /작년 같은 달 비교는 일부 달을 읽지 못해 생략/);
  assert.equal((html.match(/class="budget-month-prev"/g) || []).length, 11);
});