import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as model from '../src/live/home-model.mjs';
import {OWNERS_SRC} from './lib/storage.mjs';

const proj = (project, filter, label, budget, executed, extra = {}) => ({project, filter, label, rows: [{code: filter || project, name: label, budget, executed}], ...extra});

test('예산 집행률 카드: 사업별 집행률·잔액·경과율 비교 상태', () => {
  const v = model.homeBudgetCards([
    proj('A', 'a1', '사업 가', 1000, 760),
    proj('B', '', '사업 나', 1000, 400),
    proj('C', '', '사업 다', 1000, 1100),
    proj('D', '', '사업 라', 1000, 960),
  ], 50);
  assert.deepEqual(v.items.map(x => x.state), ['fast', 'ok', 'over', 'full']);
  assert.equal(v.items[0].rate, 76); assert.equal(v.items[0].left, 240); assert.equal(v.items[0].gap, 26);
  assert.equal(v.total.rate, 80.5); assert.equal(v.total.left, 780);
  assert.equal(v.elapsed, 50);
});

test('예산 집행률 카드: 경과율보다 35%p 넘게 낮으면 느림, 경과율을 모르면 비교하지 않는다', () => {
  assert.equal(model.homeBudgetCards([proj('A', '', 'a', 1000, 100)], 80).items[0].state, 'slow');
  const noEl = model.homeBudgetCards([proj('A', '', 'a', 1000, 100)], null).items[0];
  assert.equal(noEl.state, 'ok'); assert.equal(noEl.gap, null); assert.equal(noEl.tip, '');
});

test('예산 집행률 카드: 연말에는 느림 기준이 좁아진다(35→15%p)', () => {
  assert.equal(model.homeBudgetSlowGap(null), -35);
  assert.equal(model.homeBudgetSlowGap(50), -35);
  assert.equal(model.homeBudgetSlowGap(80), -30);
  assert.equal(model.homeBudgetSlowGap(92.3), -15);
  // 12월(경과 92.3%): 68.5%(-23.8%p)는 느림, 77.5%(-14.8%p)는 아직 보통
  const dec = model.homeBudgetCards([proj('A', '', '가', 1000, 685), proj('B', '', '나', 1000, 775)], 92.3);
  assert.deepEqual(dec.items.map(x => x.state), ['slow', 'ok']);
  assert.equal(dec.slowGap, -15);
  // 같은 집행률도 연중(경과 50%)에는 느림이 아니다
  assert.equal(model.homeBudgetCards([proj('A', '', '가', 1000, 250)], 50).items[0].state, 'ok');
});

test('예산 집행률 카드: 조회 실패·예산 0원은 합계에서 빼고 0%로 꾸미지 않는다', () => {
  const v = model.homeBudgetCards([proj('A', '', '가', 1000, 500), {project: 'B', label: '나', error: '실패', rows: []}, proj('C', '', '다', 0, 0)], 50);
  assert.equal(v.failed, 2); assert.equal(v.total.count, 1); assert.equal(v.total.rate, 50);
  assert.equal(v.items[1].state, 'error'); assert.equal(v.items[1].rate, undefined);
  assert.equal(model.homeBudgetCards([{project: 'B', error: 'x'}], 50).total, null);
  assert.equal(model.homeBudgetCards([], 50).empty, true);
});

test('금액 짧게 표시', () => {
  assert.equal(model.homeMoneyShort(120000000), '1.2억');
  assert.equal(model.homeMoneyShort(100000000), '1억');
  assert.equal(model.homeMoneyShort(61240000), '6,124만');
  assert.equal(model.homeMoneyShort(8500), '8,500원');
  assert.equal(model.homeMoneyShort(-30000), '-3만');
  assert.equal(model.homeMoneyShort(NaN), '-');
});

test('잔여 연차 고리: 유형별 남은 연차와 사용을 부여일수 안에서 나눈다', () => {
  const r = model.homeLeaveRing({granted: 19, used: 11, remaining: 8, balances: {basic: 6.5, reward: 1, change: 1}, breakdown: {inApproval: 0.5}});
  assert.equal(r.ok, true); assert.equal(r.typed, true); assert.equal(r.pending, 0.5);
  assert.deepEqual(r.segs.map(s => s.key), ['basic', 'reward', 'change', 'used']);
  assert.equal(r.segs.find(s => s.key === 'used').days, 10.5);
  assert.ok(Math.abs(r.segs.reduce((s, x) => s + x.pct, 0) - 100) < 1e-9);
  assert.equal(r.segs[0].from, 0);
});

test('잔여 연차 고리: 유형별 값을 못 읽으면 합계만, 부여일수를 모르면 그리지 않는다', () => {
  const r = model.homeLeaveRing({granted: 17, used: 10.5, remaining: 6.5});
  assert.equal(r.ok, true); assert.equal(r.typed, false); assert.equal(r.segs[0].label, '남은 연차');
  assert.equal(model.homeLeaveRing(null).ok, false);
  assert.equal(model.homeLeaveRing({remaining: 6}).ok, false);
  assert.equal(model.homeLeaveRing({granted: 0, remaining: 0}).ok, false);
  const over = model.homeLeaveRing({granted: 10, used: 12, remaining: -2, balances: {basic: -2, reward: 0, change: 0}});
  assert.equal(over.ok, true); assert.deepEqual(over.segs.map(s => s.key), ['used']);
});

test('월별 휴가 사용: 지난 승인·예정·결재 중을 나누고 다음 휴가를 고른다', () => {
  const h = [
    {start: '20260105', days: 1, approved: true, kind: '연차'},
    {start: '20261130', days: 0.5, approved: true, kind: '오전반차'},
    {start: '20261209', days: 1, approved: true, kind: '연차'},
    {start: '20261221', days: 0.5, approved: false, kind: '오후반차'},
    {start: '20251225', days: 1, approved: true, kind: '연차'},
    {start: '20261215', days: 2, approved: true, kind: '연차'},
  ];
  const m = model.homeLeaveMonths(h, '2026', '2026-12-02');
  assert.equal(m.months[0].done, 1); assert.equal(m.months[10].done, 0.5);
  assert.equal(m.months[11].planned, 3); assert.equal(m.months[11].pending, 0.5);
  assert.equal(m.next.start, '20261209'); assert.equal(m.next.kind, '연차');
  assert.equal(m.any, true);
  assert.equal(model.homeLeaveMonths([], '2026', '2026-12-02').any, false);
});

const cards = readFileSync(new URL('../src/live/wc/home/home-cards.js', import.meta.url), 'utf8');
function ctx(extra = {}) {
  const calls = [];
  const S = {budget: {}, view: 'home'};
  const c = {S, R: model, esc: x => String(x).replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch])), pct: n => `${Number(n).toFixed(1)}%`, fmtDays: v => `${v}일`, WD: ['일', '월', '화', '수', '목', '금', '토'], today: () => '2026-12-02', HOME_ACTS: {}, go: v => { calls.push(['go', v]); return true; }, calls, ...extra};
  c.HOME_ACTS.bOpen = el => calls.push(['bOpen', el.dataset.p, el.dataset.f]);
  vm.runInNewContext(OWNERS_SRC + '\n' + cards + '\nthis.budget = homeBudgetHtml; this.leave = homeLeaveHtml;', c);
  return c;
}

test('홈 예산 카드: 담당사업이 없으면 안내와 열기 버튼, 있으면 사업별 막대와 사업 상세 이동', () => {
  const c = ctx();
  // v1.81: 합계는 '오늘 현황' 예산 줄이 맡고, 카드는 관심 사업이 둘 이상일 때 사업별 목록만(큰 숫자 없음).
  assert.equal(c.budget({loaded: true, budgetProjects: [], elapsedPct: 50}), '');
  assert.equal(c.budget({loaded: true, budgetProjects: [proj('A', 'a1', '사업 <가>', 1000, 760)], elapsedPct: 50}), '');
  const html = c.budget({loaded: true, budgetProjects: [proj('A', 'a1', '사업 <가>', 1000, 760), proj('B', '', '나', 2000, 500)], elapsedPct: 50});
  assert.match(html, /사업 &lt;가&gt;/); assert.doesNotMatch(html, /사업 <가>/); assert.doesNotMatch(html, /hmx-big/);
  assert.match(html, /data-act="homeBudOpen" data-p="A" data-f="a1"/);
  assert.match(html, /class="hmx-el" style="left:50%"/);
  c.HOME_ACTS.homeBudOpen({dataset: {p: 'A', f: 'a1'}});
  assert.deepEqual(c.calls, [['go', 'budget'], ['bOpen', 'A', 'a1']]); assert.equal(c.S.budget.mode, 'detail');
});

test('홈 연차 카드: 고리·범례·월 막대, 자료가 없으면 확인 불가를 알린다', () => {
  const c = ctx();
  const lv = {year: '2026', granted: 19, used: 11, remaining: 8, balances: {basic: 6.5, reward: 1, change: 1}, breakdown: {inApproval: 0.5}, history: [{start: '20261209', days: 1, approved: true, kind: '연차'}]};
  const html = c.leave({loaded: true, leaveInfo: lv});
  assert.match(html, /class="hmx-arc" data-k="basic"/); assert.match(html, /남은 연차/); assert.match(html, /다음 휴가 <b>12\/9\(수\)/); assert.match(html, /data-act="quickAtt" data-t="leave"/);
  assert.match(c.leave({loaded: true, leaveInfo: null}), /연차 현황을 확인할 수 없습니다/);
  assert.doesNotMatch(c.leave({loaded: true, leaveInfo: {remaining: 6}}), /hmx-arc/);
});

test('홈 예산: 조회 불명은 빈 사업과 구분하고 과거 숫자를 표시하지 않는다', () => {
  const html = ctx().budget({loaded:true, budgetUnknown:true, budgetProjects:[proj('A','','가',1000,200), proj('B','','나',1000,300)]});
  assert.equal(html, '', '조회 불명은 예산 줄이 미확인으로 알린다(카드는 그리지 않는다)');
});
test('남은 예산 비교선은 연간 남은 기간 비율로 전환하고 원래 보기로 복귀한다', () => {
  const c = ctx(), d = {loaded:true,budgetProjects:[proj('A','','가',1000,600), proj('B','','나',1000,300)],elapsedPct:92.1};
  c.HOME_ACTS.homeBudView(null,'left'); const html = c.budget(d);
  assert.match(html,/aria-pressed="true" data-act="homeBudView" data-v="left"/);
  c.HOME_ACTS.homeBudView(null,'rate'); assert.match(c.budget(d),/aria-pressed="true" data-act="homeBudView" data-v="rate"/);
});
