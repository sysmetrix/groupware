import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src = readFileSync(new URL('../src/live/wc/budget/budget-home.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
import * as R from '../src/live/briefing.mjs';
import {segBar} from './lib/ui.mjs';
const i = src.indexOf('  const bmPrev ='), fn = src.slice(i, src.indexOf('  // ---------- 내보내기: 지금 보는 표를'));
const view = projects => runInNewContext(fn + ';vBudgetAll()', {R, bmExportBtns: () => '', segBar, currentKey: 'u', getUserKey: () => 'u', root: {}, renderMain() {}, S: {a: {budget: {elapsedPct: 50, url: ''}}, budget: {all: {year: 2026, projects}}}, GW: {}, BM: {q: '', sort: 'order', open: new Set()}, bmPins: () => [],
  pgh: () => '', esc: s => String(s ?? ''), won: n => Number(n).toLocaleString('ko-KR'), pct: n => n + '%', ic: () => '', bmBar: () => '', bRateHome: (e, b) => b ? Math.round(e / b * 100) : 0, budgetMode: () => 'all',
  budgetYearHtml: () => '', budgetModeTabs: () => '', budgetBasis: () => '', budgetYear: () => 0, bmDeadline: () => null, bmDeadlineHtml: () => '', budgetNoData: () => '자료 없음'});
const ok = {project: 'P1', name: '예시사업', rows: [{level: '관', code: 'G', name: '관', budget: 1000, executed: 500, balance: 500}]};
const bad = (project, name) => ({project, name, rows: [], error: 'BAD_NUMBER', message: '금액 형식을 읽지 못했습니다.'});

test('읽지 못한 사업은 0원이 아니라 미확인으로 보인다', () => {
  const h = view([ok, bad('P2', '못읽은사업'), bad('P0', '세입예산')]);
  assert.equal((h.match(/<span class="num" data-l="[^"]+">미확인<\/span>/g) || []).length, 6);
  assert.match(h, /예산 1,000원 · 집행 500원/); assert.match(h, /일부 사업 미조회[^<]*못읽은사업, 세입예산/); assert.doesNotMatch(h, /수입 0원/);
});
test('하나도 읽지 못했으면 합계도 0원으로 보이지 않는다', () => {
  const h = view([bad('P1', '예시사업')]);
  assert.match(h, /집행률 <b>미확인<\/b>/); assert.doesNotMatch(h, /예산 0원|>0%</);
});
test('좁은 창에서 표 머리글이 숨어도 숫자마다 이름표가 있다', () => {
  for (const p of [ok, bad('P2', '못읽은사업')]) assert.deepEqual([...view([p]).match(/<summary>.*?<\/summary>/)[0].matchAll(/data-l="([^"]+)"/g)].map(m => m[1]), ['예산', '집행', '집행률', '잔액']);
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.match(css, /\.bm-proj>summary>\[data-l\]::before\{content:attr\(data-l\)/);
});
