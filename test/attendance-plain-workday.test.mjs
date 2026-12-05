import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const attendance = readFileSync(new URL('../src/live/wc/attendance/attendance.js', import.meta.url), 'utf8');
function html(rows, apps = {}) {
  const S = {raw: {data: {attendance: {overtime: {me: 'me', apps: [], days: []}, today: {}, month: {}}, leave: {year: 2026, history: []}}}, att: {month: '202611', rows, day: '', error: false, busy: false}, a: {actions: [], today: {isWorkday: true}}};
  const ctx = {S, workHoursView: () => '', workHoursToDate: () => null, tip: () => '', Date, WD: ['일', '월', '화', '수', '목', '금', '토'], today: () => '2026-11-30', esc: String, hm4: x => x || '', mins: x => String(x ?? ''), fmtDays: String, ymd8: x => String(x), pgh: () => '', ic: () => '', myAppInfos: d => apps[d] || [], appsReady: () => true, actionRow: () => '', R: {kstNow: () => ({y: 2026, m: 11, d: 30}), attendanceAnomalies: () => [], appInfoLine: () => ''}};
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
