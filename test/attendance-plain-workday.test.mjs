import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as attModel from '../src/live/attendance-model.mjs';

const attendance = readFileSync(new URL('../src/live/wc/attendance/attendance.js', import.meta.url), 'utf8');
function html(rows, apps = {}) {
  const S = {raw: {data: {attendance: {overtime: {me: 'me', apps: [], days: []}, today: {}, month: {}}, leave: {year: 2026, history: []}}}, att: {month: '202611', rows, day: '', error: false, busy: false}, a: {actions: [], today: {isWorkday: true}}};
  const ctx = {S, workHoursView: () => '', workHoursToDate: () => null, tip: () => '', Date, WD: ['일', '월', '화', '수', '목', '금', '토'], today: () => '2026-11-30', esc: String, hm4: x => x || '', mins: x => String(x ?? ''), fmtDays: String, ymd8: x => String(x), pgh: () => '', ic: () => '', myAppInfos: d => apps[d] || [], appsReady: () => true, actionRow: () => '', R: {...attModel, kstNow: () => ({y: 2026, m: 11, d: 30}), attendanceAnomalies: () => [], appInfoLine: () => ''}};
  vm.createContext(ctx); vm.runInContext(attendance + '\nthis.run = vAttendance;', ctx);
  return ctx.run();
}
const cell = (h, d8) => new RegExp(`<div class="c ([^"]*)"[^>]*data-v="${d8}"[^>]*>[\\s\\S]*?</div>\\s*(?:</div>|<div class="c)`).exec(h)?.[0] || '';

test('출퇴근 지문이 없는 평소 평일은 정상 근무로 보인다(결근·미인정으로 비워 두지 않는다)', () => {
  const rows = [
    {date: '20261102', result: '결근', holiday: false, come: '', leave: ''},
    {date: '20261106', result: '미인정', item: '관내출장', holiday: false, come: '', leave: ''},
    {date: '20261103', result: '조퇴', item: '외출', holiday: false, come: '', leave: ''},
    {date: '20261107', result: '휴일', holiday: true, come: '', leave: ''},
  ];
  const h = html(rows, {'20261103': [{item: '외출', time: '09:00~12:00'}]});
  assert.match(cell(h, '20261102'), /class="c okd/);
  assert.match(cell(h, '20261102'), />근무</);
  assert.match(cell(h, '20261106'), /class="c okd/);
  assert.doesNotMatch(cell(h, '20261103'), /class="c okd/); // 외출·조퇴는 일부 근무
  assert.doesNotMatch(cell(h, '20261107'), /class="c okd/); // 휴일
});

test('근태 달력과 업무 현황은 같은 날을 같은 말로 판정한다', () => {
  const rows = [
    {date: '20261102', result: '결근', come: '', leave: ''}, {date: '20261103', result: '정상', come: '0855', leave: '1802'},
    {date: '20261104', result: '조퇴', item: '외출', come: '0900', leave: '1500'}, {date: '20261105', result: '결근', come: '', leave: ''},
    {date: '20261107', result: '휴일', holiday: true, come: '', leave: ''}, {date: '20261109', result: '미인정', item: '시간외근무', come: '0900', leave: ''},
  ];
  const charts = readFileSync(new URL('../src/live/wc/core/charts.js', import.meta.url), 'utf8');
  const S = {raw: {data: {attendance: {days: rows, overtime: {me: 'me', apps: [], days: rows}, today: {}, month: {}}, leave: {year: 2026, history: [{approved: true, days: 1, start: '20261105', end: '20261105'}]}}}, att: {month: '202611', rows, day: '20261102'}, a: {actions: [], anomalies: [{date: '20261109', missing: ['퇴근']}], today: {isWorkday: true}}};
  const ctx = {S, workHoursView: () => '', workHoursToDate: () => null, tip: () => '', Date, WD: ['일'], today: () => '2026-11-30', esc: String, hm4: x => x || '', mins: String, fmtDays: String, ymd8: String, pgh: () => '', ic: () => '', myAppInfos: () => [], appsReady: () => true, actionRow: () => '', pct: String, won: String, R: {...attModel, kstNow: () => ({y: 2026, m: 11, d: 30}), attendanceAnomalies: () => S.a.anomalies, appInfoLine: () => ''}};
  vm.createContext(ctx); vm.runInContext(attendance + charts + '\nthis.a = vAttendance(); this.b = chartAttendance();', ctx);
  const want = {20261102: ['okd', '정상'], 20261103: ['okd', '정상'], 20261104: ['part', '조퇴'], 20261105: ['lv', '휴가'], 20261107: ['off', '휴일'], 20261109: ['bad', '확인 필요']};
  for (const [d, [cls, word]] of Object.entries(want)) {
    assert.match(cell(ctx.a, d), new RegExp('class="c ' + cls), '근태 달력 ' + d);
    assert.ok(ctx.b.includes(`<b>${Number(d.slice(6))}</b><br>${word}</button>`), '업무 현황 ' + d);
  }
  assert.match(ctx.a, /정상 근무 \(그룹웨어 기록: 결근\)/, '그룹웨어 원래 값은 날짜 상세에 남긴다');
});
