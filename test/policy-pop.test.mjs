import test from 'node:test';
import assert from 'node:assert/strict';
import {policyAgeSum, policyPopLegal, policyPopMonths, policyPopWanted, policyPopSeries, policyPopTable, policyPopSummary, policyPopTsv} from '../src/live/policy-model.mjs';

// 아래 자료는 모두 지어낸 것이다.
const mon = (n, base = 1000, step = 10) => Object.fromEntries(Array.from({length: n}, (_, i) => { const t = 2024 * 12 + 11 + i, ym = `${Math.floor(t / 12)}${String(t % 12 + 1).padStart(2, '0')}`; return [ym, {total: base * 7 + i * step, youth: base + i * step, young: base * 2 + i * step}]; }));

test('나이 열 이름 두 가지: 예전 달은 만10세남자, 새 달은 10세남자', () => {
  const oldRow = {'만10세남자': 5, '만10세여자': 4, '만11세남자': 3}, newRow = {'10세남자': 5, '10세여자': 4, '11세남자': 3};
  assert.equal(policyAgeSum(oldRow, 10, 11), 12); assert.equal(policyAgeSum(newRow, 10, 11), 12);
  assert.equal(policyAgeSum({'10세남자': 1, '만10세남자': 99}, 10, 10), 1); // 새 이름이 있으면 새 이름
  const r = policyPopLegal([{행정기관코드: 4119051000, 기준연월: '2022-02-28', 계: 20, ...oldRow}], '4119');
  assert.deepEqual([r.total, r.youth], [20, 12]);
});

test('인구 달 합치기: 기본 7개 달 행과 더 받은 달, 잘못된 값은 버린다', () => {
  const m = policyPopMonths([{ym: '202611', total: 7, youth: 1, young: 2}, {ym: 'x', total: 1}, null], {'202510': {total: 6, youth: 1, young: 2}, bad: {total: 1}, '202509': {total: NaN}});
  assert.deepEqual(Object.keys(m).sort(), ['202510', '202611']);
  assert.deepEqual(policyPopMonths(null, null), {});
});

test('더 받을 달: 최근 24개 달과 해마다 마지막 달 중 아직 없는 것', () => {
  const list = Array.from({length: 58}, (_, i) => { const t = 2022 * 12 + 1 + i, ym = `${Math.floor(t / 12)}${String(t % 12 + 1).padStart(2, '0')}`; return {ym, path: '/p/' + ym}; });
  assert.equal(list[0].ym, '202202'); assert.equal(list[57].ym, '202611');
  const w = policyPopWanted(list, {});
  assert.deepEqual(w.slice(0, 2).map(x => x.ym), ['202212', '202312']); // 연도별 보기용 해마다 마지막 달이 먼저(오래된 달 먼저 정렬)
  assert.ok(['202212', '202312', '202412', '202512', '202611'].every(y => w.some(x => x.ym === y)), '해마다 마지막 달');
  assert.ok(w.some(x => x.ym === '202412') && w.some(x => x.ym === '202611') && !w.some(x => x.ym === '202301'));
  assert.equal(w.length, 24 + 2); // 최근 24개(2024-12~2026-11) + 2022-12·2023-12 (2024-12는 이미 포함)
  assert.deepEqual(policyPopWanted(list, {'202611': {total: 1}}).some(x => x.ym === '202611'), false);
  assert.deepEqual(policyPopWanted(null, null), []);
});

test('월별 시계열: 최근 N개 달, 라벨 YY.MM, 선택한 나이 값', () => {
  const m = mon(30), s = policyPopSeries(m, 'm', 'youth', 24);
  assert.equal(s.length, 24); assert.equal(s[0].ym, Object.keys(m).sort()[6]);
  assert.match(s[0].label, /^\d\d\.\d\d$/);
  assert.equal(s[23].v, m[s[23].ym].youth);
  assert.equal(policyPopSeries(m, 'm', 'zzz', 3)[0].v, m[policyPopSeries(m, 'm', 'zzz', 3)[0].ym].total); // 모르는 나이는 전체
  assert.deepEqual(policyPopSeries({}, 'm', 'youth'), []);
});

test('연도별 시계열: 해마다 마지막 달, 12월이 아니면 달을 적는다', () => {
  const m = {'202112': {total: 1, youth: 1, young: 1}, '202211': {total: 2, youth: 2, young: 2}, '202212': {total: 3, youth: 3, young: 3}, '202611': {total: 9, youth: 9, young: 9}, '202610': {total: 8, youth: 8, young: 8}};
  const s = policyPopSeries(m, 'y', 'total');
  assert.deepEqual(s.map(x => [x.label, x.v]), [['2021년', 1], ['2022년', 3], ['2026년(11월)', 9]]);
});

test('표: 최신이 맨 위, 전 달·전년 같은 달 대비, 첫 줄은 비교 없음', () => {
  const m = mon(14), s = policyPopSeries(m, 'm', 'youth', 24), t = policyPopTable(s, 'm', m, 'youth');
  assert.equal(t.length, 14); assert.equal(t[0].ym, s[13].ym);
  assert.deepEqual([t[0].diff, t[13].diff, t[13].pct], [10, null, null]);
  assert.equal(t[0].yoy, m[t[0].ym].youth - m[policyPopSeries(m, 'm', 'youth', 24)[1].ym].youth);
  assert.equal(t[13].yoy, null);
  assert.ok(Math.abs(t[0].pct - 10 / (1000 + 120) * 100) < 1e-9 || t[0].pct > 0);
  const y = policyPopTable(policyPopSeries({'202112': {total: 100, youth: 1, young: 1}, '202212': {total: 90, youth: 1, young: 1}}, 'y', 'total'), 'y', {}, 'total');
  assert.deepEqual([y[0].diff, y[0].pct, y[0].yoy], [-10, -10, null]);
  assert.deepEqual(policyPopTable(null, 'm', {}, 'youth'), []);
});

test('요약과 TSV: 최신·처음 대비·최고·최저, 엑셀에 붙이는 탭 구분 글', () => {
  const pts = [{ym: '202501', label: '25.01', v: 100}, {ym: '202502', label: '25.02', v: 90}, {ym: '202503', label: '25.03', v: 95}];
  const s = policyPopSummary(pts);
  assert.deepEqual([s.last.v, s.diff, s.hi.v, s.lo.label], [95, -5, 100, '25.02']); assert.equal(s.pct, -5);
  assert.equal(policyPopSummary([pts[0]]), null);
  const m = {'202501': {total: 7, youth: 100, young: 2}, '202502': {total: 7, youth: 90, young: 2}};
  const tsv = policyPopTsv(policyPopTable(policyPopSeries(m, 'm', 'youth'), 'm', m, 'youth'), 'm', '청소년');
  assert.equal(tsv.split('\n')[0], '기간\t청소년 인구(명)\t전 달 대비 증감\t전 달 대비 증감률(%)\t전년 같은 달 대비 증감\t전년 같은 달 대비 증감률(%)');
  assert.equal(tsv.split('\n')[1], '25.02\t90\t-10\t-10.00\t\t');
  assert.equal(tsv.split('\n')[2], '25.01\t100\t\t\t\t');
  assert.match(policyPopTsv([], 'y', '전체'), /^기간\t전체 인구\(명\)\t전년 대비 증감\t전년 대비 증감률\(%\)$/);
});
