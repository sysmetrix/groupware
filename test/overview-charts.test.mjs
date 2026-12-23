import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as attModel from '../src/live/attendance-model.mjs';

const attSrc = readFileSync(new URL('../src/live/wc/attendance/attendance.js', import.meta.url), 'utf8');
const judgeSrc = attSrc.slice(attSrc.indexOf('  function attDayJudge('), attSrc.indexOf('  // v1.192: 월별'));
const src = judgeSrc + readFileSync(new URL('../src/live/wc/core/charts.js', import.meta.url), 'utf8');
const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const render = (expr, S, extra = {}) => runInNewContext(src + '\n' + expr, {S, esc, pgh: () => '<h1>보고</h1>', R: attModel, today: () => '2026-12-31', ymd8: String, won: String, pct: n => n + '%', ddayText: n => n === 0 ? '오늘' : 'D-' + n, ...extra});

test('가까운 기한과 결재부터 탐색하는 제목 5개와 대응 데이터 표를 유지한다', () => {
  const row = {name: '사업 합계', code: 'A', rate: 50};
  const S = {a: {approval: {lists: {}, counts: []}, deadlines: [{dday: 14, date: '20261223', key: 'k', title: '기한'}, {dday: 15, title: '범위 밖'}], anomalies: [], budget: {projects: [{project: '시험', rows: [row]}], elapsedPct: 75}}, raw: {data: {attendance: {days: [{date: '20261201'}]}}}, history: [{date: '2026-12-01', total: 3, high: 2}, {date: '2026-12-02', total: 1, high: 1}], settings: {budget: []}};
  const html = render('vOverview()', S);
  assert.deepEqual([...html.matchAll(/<h2\b[^>]*>([^<]+)<\/h2>/g)].map(m => m[1]), ['다가오는 기한', '결재·문서유통 흐름', '2026년 12월 근태', '예산 · 시험', '처리할 일 추이']);
  assert.equal((html.match(/<table class="vh">/g) || []).length, 5);
  assert.equal((html.match(/<details>/g) || []).length, 0);
  for (const action of ['selDeadline', 'goApproval', 'goBudgetCode', 'goAttendanceDay']) assert.match(html, new RegExp('<button[^>]+data-act="' + action + '"'));
  assert.doesNotMatch(html, /범위 밖|null건/);
  assert.match(html, /stroke-dasharray=/);
});

test('달력은 최신 월 날짜와 상태를 버튼에 쓰고, 전체 기간 표에는 이전 달도 남긴다', () => {
  const S = {a: {anomalies: [{date: '20261203'}]}, raw: {data: {attendance: {days: [{date: '20261203', result: '지각'}, {date: '20261130', result: '정상'}, {date: '20261201', result: '정상'}, {date: '20261202', holiday: true}, {date: '20261204', result: '결근'}, {date: '20261205', result: '<확인>'}]}}}};
  const [calendar, table] = render('chartAttendance()', S).split('<table class="vh">');
  for (const [day, label] of [[1, '정상'], [2, '휴일'], [3, '확인 필요'], [4, '정상'], [5, '&lt;확인&gt;']]) assert.ok(calendar.includes(`<b>${day}</b><br>${label}</button>`));
  assert.match(calendar, /aria-label="20261203 · 확인 필요 · 그룹웨어 기록 지각"/);
  assert.match(calendar, /aria-label="20261204 · 정상 · 그룹웨어 기록 결근"/, '지문 없는 평일은 정상, 원래 값은 설명에');
  assert.doesNotMatch(calendar, /20261130|<확인>/);
  assert.match(table, /data-act="goAttendanceDay" data-v="20261130"/);
  assert.match(table, /<td>확인 필요 · 그룹웨어 기록 지각<\/td>/);
});

test('업무 현황: 8주 상신 막대는 읽은 뒤에만 나오고, 주별·양식별 건수와 부분 읽음을 밝힌다', () => {
  const mk = o => ({a: {deadlines: [], anomalies: [], approval: {lists: {}, counts: []}, budget: {projects: []}}, raw: {data: {}}, history: [], settings: {budget: []}, ovSub: o});
  assert.doesNotMatch(render('chartWeekly()', mk(null)), /최근 8주/);
  assert.match(render('chartWeekly()', mk({busy: true})), /읽는 중/);
  assert.match(render('chartWeekly()', mk({err: true})), /읽지 못했습니다/);
  const now = new Date(), iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const day = n => { const d = new Date(now); d.setDate(d.getDate() - n); return iso(d); };
  const docs = [{date: day(0), form: '일반기안문'}, {date: day(1), form: '일반기안문'}, {date: day(1), form: '지출결의서(기안포함)(A10)'}, {date: day(40), form: '연차휴가신청서'}, {date: day(400), form: '범위 밖'}];
  const html = render('chartWeekly()', mk({docs, at: Date.now()}));
  assert.match(html, /<h2[^>]*>최근 8주 상신<\/h2>/); assert.match(html, /합계 4건/, '8주 밖 문서는 세지 않는다');
  assert.match(html, /일반기안문<\/span>.*<b>2건<\/b>/s); assert.match(html, /지출결의서<\/span>/, '양식 이름 뒤 괄호는 접는다'); assert.doesNotMatch(html, /범위 밖/);
  assert.match(render('chartWeekly()', mk({docs, at: Date.now(), partial: true})), /최근 5건까지만 읽음/);
});

test('업무 현황: 기한은 목록(가까운 순, 최대 6개)이고 근태 달력에는 요일 머리가 있다', () => {
  const dl = Array.from({length: 8}, (_, i) => ({dday: 8 - i, date: '2026120' + (i + 1), key: 'k' + i, title: '기한' + i}));
  const S = {a: {deadlines: dl, anomalies: [], approval: {lists: {}, counts: []}, budget: {projects: []}}, raw: {data: {leave: {upcoming: []}, attendance: {days: [{date: '20261201', result: '정상'}]}}}, history: [], settings: {budget: []}};
  const html = render('chartDeadlines()', S);
  assert.equal((html.match(/class="btn sm rp-flow ov-dl"/g) || []).length, 6);
  assert.ok(html.indexOf('D-1') < html.indexOf('D-6'), '가까운 순');
  assert.match(html, /외 2건/);
  assert.match(render('chartDeadlines()', {...S, a: {...S.a, deadlines: []}}), /2주 안 기한 없음/);
  const cal = render('chartAttendance()', S, {today: () => '2026-12-01'});
  assert.match(cal, />일<\/span><span>월<\/span>.*>토<\/span>/); assert.match(cal, /outline:2px solid var\(--accent\)/, '오늘 날짜 표시');
});
