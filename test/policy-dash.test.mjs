import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_MODES, policyModeOk, policyModeNorm, policyDueStrip, policyKpis, policyTopicTrend} from '../src/live/policy-model.mjs';

// 아래 자료는 모두 지어낸 것이다.
const T = '20261210', YM = '202612';
const mk = (ym, n, extra = {}) => Array.from({length: n}, (_, i) => ({id: `${ym}-${i}`, name: `법안 ${ym}-${i}`, date: ym + '10', ...extra}));
const bills = () => [...['202602', '202603', '202604', '202605', '202606', '202607', '202608', '202609', '202610'].flatMap(m => mk(m, 2)), ...mk('202611', 6, {result: '원안가결'}), ...mk('202610', 4, {result: '대안반영폐기'})];

test('모드 다섯: 오늘의 동향이 첫째, 추이는 대시보드 안에, 인구는 부천 현장·지역 안에, 모르는 값은 오늘의 동향으로', () => {
  assert.deepEqual(POLICY_MODES.map(m => m[0]), ['brief', 'local', 'library', 'insight', 'report']);
  assert.deepEqual(POLICY_MODES.map(m => m[1]), ['오늘의 동향', '부천 현장·지역', '자료 찾기', '분석 모음', '보고서·근거']);
  assert.deepEqual(['local', 'brief', 'report', 'zzz', '', null, undefined].map(policyModeNorm), ['local', 'brief', 'report', 'brief', 'brief', 'brief', 'brief']);
  assert.deepEqual(['brief', 'local', 'compare', 'trend', 'x'].map(policyModeOk), [true, true, false, false, false]);
});

test('마감 띠: 남은 날 순서, 지난 것은 빼고, 띠 밖은 개수만', () => {
  const rows = [{id: 'a', name: '가', due: '20261212'}, {id: 'b', name: '나', due: '20261210'}, {id: 'c', name: '다', due: '20261201'}, {id: 'd', name: '라', due: '20270301'}, {id: 'e', name: '마', due: '20261230', url: 'https://pal.assembly.go.kr/x'}];
  const s = policyDueStrip(rows, T, 30);
  assert.deepEqual(s.pts.map(x => [x.name, x.d]), [['나', 0], ['가', 2], ['마', 20]]);
  assert.deepEqual([s.over, s.span, s.pts[2].url], [1, 30, 'https://pal.assembly.go.kr/x']);
  assert.deepEqual(policyDueStrip(null, T), {pts: [], over: 0, span: 30});
  assert.deepEqual(policyDueStrip(rows, ''), {pts: [], over: 0, span: 30});
});

test('지표 카드: 큰 숫자·보조·작은 그림·갈 곳, 받지 못한 자료는 카드 없음', () => {
  const b = bills(), o = {t8: T, trend: policyTopicTrend(b, YM), bills: b, notices: [{id: 'n1', name: '예고', due: '20261212'}, {id: 'n2', name: '예고2', due: '20261230'}], gov: [{date: '20261209'}, {date: '20261120'}, {date: '20261121'}], benefits: [{id: 'x', name: 'a', rank: 0}, {id: 'y', name: 'b', rank: 2}, {id: 'z', name: 'c', rank: 2}], popPts: [{label: 'a', v: 3}, {label: 'b', v: 2}, {label: 'c', v: 1}], popChange: {b: 98515, diff: -4518, pct: -4.4}, ageLabel: '청소년(9~24세)', facility: {n: 6, ours: 5, grade: '모두 우수', yr: '2025'}, certN: 15};
  const k = Object.fromEntries(policyKpis(o).map(x => [x.id, x]));
  assert.deepEqual(Object.keys(k), ['bill', 'status', 'notice', 'gov', 'benefit', 'pop', 'field']);
  assert.deepEqual([k.bill.value, k.bill.tone, k.bill.badge, k.bill.viz.series.length, k.bill.go], [String(b.length), 'up', '늘어남', 12, {mode: 'library', tab: 'bill'}]);
  assert.deepEqual(k.status.viz.segs.map(x => [x.k, x.n]), [['pend', 18], ['ok', 6], ['off', 4]]);
  assert.equal(k.status.value, '64%'); assert.equal(k.status.sub, '28건 중 18건 계류 중'); assert.deepEqual(k.status.go, {mode: 'library', tab: 'bill', st: '계류 중'}); // 카드가 말한 18건을 그대로 연다
  assert.deepEqual([k.notice.value, k.notice.tone, k.notice.badge, k.notice.sub, k.notice.go], ['2', 'hot', '임박', '7일 안 마감 1건', {mode: 'library', tab: 'notice'}]);
  assert.deepEqual(k.notice.viz.pts.map(x => x.d), [2, 20]);
  assert.deepEqual([k.gov.value, k.gov.sub, k.gov.viz.bars.length], ['3', '최근 2주 1건 · 그 앞 2주 2건', 4]);
  assert.equal(k.gov.badge, ''); // 1건과 2건은 줄어든 것으로 치지 않는다
  assert.deepEqual([k.benefit.value, k.benefit.sub, k.benefit.viz.segs.map(x => x.n)], ['3', '부천시 1 · 경기도 0 · 중앙 2', [1, 2]]);
  assert.deepEqual([k.pop.value, k.pop.tone, k.pop.badge, k.pop.sub, k.pop.go], ['98,515명', 'down', '감소', '-4,518명 (-4.4%) · 1년 전보다', {mode: 'local', at: 'pop'}]);
  assert.deepEqual([k.field.value, k.field.sub, k.field.badge], ['6곳', '재단 운영 5곳 · 인증 프로그램 15개', '안전 우수']);
  // 받지 못한 자료는 카드를 만들지 않는다. 키 없이 받은 법률안은 숫자만(그림 없음).
  assert.deepEqual(policyKpis({t8: T}).map(x => x.id), []);
  assert.deepEqual(policyKpis({t8: T, trend: policyTopicTrend(b, YM, false)}).map(x => [x.id, x.viz, x.sub]), [['bill', null, '키 없이 받은 건수']]);
  assert.deepEqual(policyKpis({t8: ''}), []);
  assert.equal(policyKpis({t8: T, notices: []})[0].viz, null);
  assert.equal(policyKpis({t8: T, notices: []})[0].sub, '의견 받는 예고 없음');
});
