import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {budgetDeadline, budgetUnusedRisk, BUDGET_CLOSE} from '../src/live/budget-model.mjs';

// 회계마감은 해마다 12월 15일(사용자 확인 2026-12-10). 2026-12-15는 화요일이다.
const hol = ['20261225'];

test('마감일은 12월 15일이고, 12/10(목)에는 마감 3영업일 전이라 inner, 오늘 포함 영업일 4일', () => {
  assert.deepEqual(BUDGET_CLOSE, {m: 12, d: 15});
  const d = budgetDeadline({y: 2026, m: 12, d: 10}, hol);
  assert.equal(d.close, '20261215'); assert.equal(d.daysLeft, 5);
  assert.equal(d.bizAfter, 3); assert.equal(d.bizLeft, 4); assert.equal(d.phase, 'inner');
  assert.equal(d.label, '회계마감 12/15(화)까지 영업일 4일(오늘 포함)');
});

test('단계: 60일 넘게 남으면 far, 60일 안이면 risk, 마감 3영업일 전부터 inner, 지나면 past', () => {
  assert.equal(budgetDeadline({y: 2026, m: 9, d: 1}, hol).phase, 'far');
  assert.equal(budgetDeadline({y: 2026, m: 10, d: 16}, hol).phase, 'risk'); // 60일
  assert.equal(budgetDeadline({y: 2026, m: 10, d: 15}, hol).phase, 'far'); // 61일
  assert.equal(budgetDeadline({y: 2026, m: 12, d: 9}, hol).phase, 'risk'); // 수요일: 남은 영업일 4(목·금·월·화)
  assert.equal(budgetDeadline({y: 2026, m: 12, d: 15}, hol).phase, 'inner');
  assert.equal(budgetDeadline({y: 2026, m: 12, d: 15}, hol).label, '회계마감 12/15(화)까지 오늘이 마감일입니다');
  const past = budgetDeadline({y: 2026, m: 12, d: 16}, hol);
  assert.equal(past.phase, 'past'); assert.match(past.label, /지났습니다/);
});

test('마감일이 주말이면 앞 영업일이 실제 마감이고, 공휴일도 영업일에서 뺀다', () => {
  assert.equal(budgetDeadline({y: 2029, m: 12, d: 1}, []).close, '20291214'); // 2029-12-15는 토요일 → 금요일
  assert.equal(budgetDeadline({y: 2030, m: 12, d: 1}, []).close, '20301213'); // 2030-12-15는 일요일 → 금요일
  assert.equal(budgetDeadline({y: 2026, m: 12, d: 10}, ['20261211']).bizAfter, 2); // 12/11이 공휴일이면 하루 준다
  const sat = budgetDeadline({y: 2026, m: 12, d: 12}, hol); // 토요일
  assert.equal(sat.todayBiz, false); assert.equal(sat.bizLeft, 2);
  assert.equal(budgetDeadline({}, hol), null);
});

test('불용 위험: 마감 60일 안에 계획 없는 잔액이 10만 원 이상일 때만, 3영업일 전부터는 급함', () => {
  const risk = budgetDeadline({y: 2026, m: 11, d: 20}, hol), inner = budgetDeadline({y: 2026, m: 12, d: 10}, hol);
  const far = budgetDeadline({y: 2026, m: 6, d: 1}, hol), past = budgetDeadline({y: 2026, m: 12, d: 20}, hol);
  assert.deepEqual(budgetUnusedRisk(500000, risk), {label: '불용 위험', tone: 'check'});
  assert.deepEqual(budgetUnusedRisk(500000, inner), {label: '불용 위험', tone: 'urgent'});
  assert.equal(budgetUnusedRisk(99999, inner), null);
  assert.equal(budgetUnusedRisk(500000, far), null);
  assert.equal(budgetUnusedRisk(500000, past), null);
  assert.equal(budgetUnusedRisk(NaN, inner), null);
  assert.equal(budgetUnusedRisk(500000, null), null);
});

test('예산 화면: 경과 빨간 선과 선형 추정이 없고 마감 띠와 불용 위험 표시가 있다', () => {
  const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
  const home = wc('budget/budget-home.js'), det = wc('budget/budget.js'), css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /<b style="left:/); assert.doesNotMatch(css, /\.bm-bar b\{/);
  assert.doesNotMatch(home, /올해 경과 \$\{/); assert.doesNotMatch(det, /연말 단순 추정|executed \/ f/);
  assert.match(home, /bmDeadlineHtml\(dl\)\}\$\{grpBar\}/);
  assert.match(home, /<section class="bm-sum" aria-label="\$\{esc\(sumTitle\)\}"/);
  assert.match(home, /R\.budgetUnusedRisk\(Math\.max\(0, f\.budget - f\.forecast\), dl\)/);
  assert.match(det, /bmDeadlineHtml\(bmDeadline\(\)\)/);
  assert.match(css, /\.wc \.bm-dl-inner\{background:var\(--hi-soft\)\}/);
});
