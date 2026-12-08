import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src = readFileSync(new URL('../src/live/wc/core/charts.js', import.meta.url), 'utf8');
const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const render = (expr, S) => runInNewContext(src + '\n' + expr, {S, esc, pgh: () => '<h1>보고</h1>', ymd8: String, won: String, pct: n => n + '%', ddayText: String});

test('가까운 기한과 결재부터 탐색하는 제목 5개와 대응 데이터 표를 유지한다', () => {
  const row = {name: '사업 합계', code: 'A', rate: 50};
  const S = {a: {approval: {lists: {}, counts: []}, deadlines: [{dday: 14, date: '20261223', key: 'k', title: '기한'}, {dday: 15, title: '범위 밖'}], anomalies: [], budget: {projects: [{project: '시험', rows: [row]}], elapsedPct: 75}}, raw: {data: {attendance: {days: [{date: '20261201'}]}}}, history: [{date: '2026-12-01', total: 3, high: 2}, {date: '2026-12-02', total: 1, high: 1}], settings: {budget: []}};
  const html = render('vOverview()', S);
  assert.deepEqual([...html.matchAll(/<h2\b[^>]*>([^<]+)<\/h2>/g)].map(m => m[1]), ['2주 기한', '결재·문서유통 흐름', '2026년 12월 근태', '예산 · 시험', '처리할 일 추이']);
  assert.equal((html.match(/<details>/g) || []).length, 5);
  for (const action of ['selDeadline', 'goApproval', 'goBudgetCode', 'goAttendanceDay']) assert.match(html, new RegExp('<button[^>]+data-act="' + action + '"'));
  assert.doesNotMatch(html, /범위 밖|null건/);
  assert.match(html, /stroke-dasharray=/);
});

test('달력은 최신 월 날짜와 상태를 버튼에 쓰고, 전체 기간 표에는 이전 달도 남긴다', () => {
  const S = {a: {anomalies: [{date: '20261203'}]}, raw: {data: {attendance: {days: [{date: '20261203', result: '지각'}, {date: '20261130', result: '정상'}, {date: '20261201', result: '정상'}, {date: '20261202', holiday: true}, {date: '20261204'}, {date: '20261205', result: '<확인>'}]}}}};
  const [calendar, table] = render('chartAttendance()', S).split('<details>');
  for (const [day, label] of [[1, '정상'], [2, '휴일'], [3, '확인 필요'], [4, '미확인'], [5, '&lt;확인&gt;']]) assert.ok(calendar.includes(`<b>${day}</b><br>${label}</button>`));
  assert.match(calendar, /aria-label="20261203 · 확인 필요 · 지각"/);
  assert.doesNotMatch(calendar, /20261130|<확인>/);
  assert.match(table, /data-act="goAttendanceDay" data-v="20261130"/);
  assert.match(table, /<td>지각<\/td>/);
});
