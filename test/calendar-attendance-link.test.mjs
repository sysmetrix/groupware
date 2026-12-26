// v1.219 일정·예약 ↔ 근태·연차 날짜 연결: 날짜를 넘기고, 오갈 때 보던 날을 지키고, 동료의 휴가 사유는 넘기지 않는다. 이름은 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {buildTeamCalendar, expandPlanned, appInfoIndex, deptAwayOn} from '../src/live/attendance-model.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const pick = (src, name) => { const i = src.indexOf(`function ${name}(`); let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } throw new Error(name); };
const app = o => ({deptNm: '가부서', startDt: '20261230', endDt: '20261230', startTm: '0900', endTm: '1800', approState: '1', ...o});
const APPS = [
  app({empCd: '1', korNm: '나본인', atNm: '연차', reason: '내사유'}),
  app({empCd: '2', korNm: '김동료', atNm: '병가(업무외)', reason: '비밀진료', endDt: '20261231'}),
  app({empCd: '3', korNm: '이동료', atNm: '관내출장', reason: '업무협의', place: '시청'}),
  app({empCd: '4', korNm: '박다른', atNm: '연차', reason: '가족행사', deptNm: '나부서'}),
];

test('다른 직원의 휴가 사유는 달력 자료에 남지 않고, 내 사유와 출장 목적은 남는다', () => {
  const rows = expandPlanned(APPS, {fromYmd: '20261201', toYmd: '20261231', todayYmd: '20261223', meCd: '1', includePast: true});
  const cal = buildTeamCalendar(rows, new Date('2026-12-23T05:00:00Z'), appInfoIndex(APPS));
  assert.doesNotMatch(JSON.stringify(cal), /비밀진료|가족행사/);
  const day = cal.byDate['20261230'], of = n => day.find(x => x.name === n);
  assert.match(of('나본인').detail, /내사유/);
  assert.match(of('이동료').detail, /시청 · 업무협의/);
  assert.equal(of('김동료').label, '병가(업무외)'); assert.equal(of('김동료').detail, '09:00~18:00');
});

test('신청 창 요약은 같은 부서의 다른 직원만, 여러 날이어도 한 번씩 센다', () => {
  const w = deptAwayOn(appInfoIndex(APPS), {days: ['20261230', '20261231'], dept: '가부서', me: '1'});
  assert.deepEqual(w, {leave: ['김동료'], trip: ['이동료']});
  assert.deepEqual(deptAwayOn(null, {days: ['20261230'], dept: '가부서', me: '1'}), {leave: [], trip: []});
});

test('일정과 근태를 오갈 때는 보던 달·날짜를 지키고, 홈을 거치면 오늘부터 연다', () => {
  const ctx = {S: {cal: {offset: 0, day: ''}}, today: () => '2026-12-23'};
  vm.createContext(ctx); vm.runInContext(pick(read('core/views.js'), 'viewDefaults') + '; this.vd = viewDefaults;', ctx);
  const c = ctx.S.cal;
  ctx.vd('calendar'); assert.equal(c.day, '20261223');
  c.offset = 2; c.day = '20270210';
  ctx.vd('attendance'); ctx.vd('calendar'); assert.deepEqual([c.offset, c.day], [2, '20270210']);
  ctx.vd('resource'); ctx.vd('calendar'); assert.equal(c.day, '20270210');
  ctx.vd('attendance'); ctx.vd('home'); ctx.vd('attendance'); ctx.vd('calendar'); assert.deepEqual([c.offset, c.day], [0, '20261223']);
});

test('차량 예약은 자원을 비워 맨 앞(관용차량)으로 열고 30분 단위로 넓힌다', () => {
  const calls = [], s = {bookings: []};
  const ctx = {R: {minToHm: n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`}, resInvalidate: () => calls.push('invalidate'), resPreset: (...a) => calls.push(a), resState: () => s};
  vm.createContext(ctx); vm.runInContext(pick(read('schedule/resource.js'), 'resPresetCar') + '; this.run = resPresetCar;', ctx);
  ctx.run('20261224', '09:10', '15:40');
  assert.deepEqual(calls, ['invalidate', ['', '20261224', '09:00', '16:00']]); assert.equal(s.bookings, null);
});

test('전자결재 창이 열려 있는 동안에는 차량 예약으로 화면을 옮기지 않는다', () => {
  const line = read('attendance/actions.js'), i = line.indexOf('HOME_ACTS.attTripReserve'), src = line.slice(i, line.indexOf('\n  };', i) + 5);
  const went = [], toasts = [], ctx = {HOME_ACTS: {}, attLastPop: {closed: false}, toast: t => toasts.push(t), closeOverlay() {}, resPresetCar: (...a) => went.push(a), go: v => went.push(v)};
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const el = {dataset: {v: '20261224', s: '09:00', e: '15:00'}};
  ctx.HOME_ACTS.attTripReserve(el); assert.equal(went.length, 0); assert.match(toasts[0], /전자결재 창을 먼저/);
  ctx.attLastPop.closed = true; ctx.HOME_ACTS.attTripReserve(el);
  assert.deepEqual(went, [['20261224', '09:00', '15:00'], 'resource']);
});

test('신청 창 한 줄: 읽는 중·읽지 못함·없음을 구분하고 제목을 이스케이프한다', () => {
  const ui = read('attendance/request-ui.js'), box = {innerHTML: ''};
  const run = ({ready = true, err = '', slot = {data: {}}, events = []} = {}) => {
    const ctx = {S: {appsC: {data: {idx: appInfoIndex(APPS), me: '1'}}}, R: {deptAwayOn}, GW: {teamPlanned() {}}, allowed: () => true, loadApps: () => Promise.resolve(), myDept: () => '가부서', appsReady: () => ready, appsError: () => err,
      calSchedEnsure: () => slot, calSchedData: () => ({events}), calEventDays: e => [e.day], dtm12: s => s, ymd8: String, $: () => box, esc: s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')};
    vm.createContext(ctx); vm.runInContext(['attShiftIso', 'attShortDate', 'attCtxPaint'].map(n => pick(ui, n)).join('\n') + '; this.run = attCtxPaint;', ctx);
    ctx.run({s: '2026-12-30T09:00', e: '2026-12-30T18:00'}); return box.innerHTML;
  };
  const html = run({events: [{day: '2026-12-30', title: '<b>회의', start: '2026-12-30 10:00'}, {day: '2026-12-29', title: '다른날', start: '2026-12-29 10:00'}]});
  assert.match(html, /휴가·외출 1명\(김동료\) · 출장 1명\(이동료\)/); assert.match(html, /1건\(10:00 &lt;b>회의\)/); assert.doesNotMatch(html, /병가|비밀|다른날|박다른/);
  assert.match(run(), /등록된 그룹웨어 일정 없음/);
  const failed = run({ready: false, err: '오류', slot: {data: null, busy: false, err: '오류'}});
  assert.equal((failed.match(/읽지 못했습니다/g) || []).length, 2); assert.doesNotMatch(failed, /없음/);
  const loading = run({ready: false, slot: {data: null, busy: true, p: new Promise(() => {})}});
  assert.equal((loading.match(/확인하는 중/g) || []).length, 2);
});

test('양쪽 날짜 상세에 서로 가는 단추가 고른 날짜를 넘긴다', () => {
  const cal = read('schedule/calendar.js'), att = read('attendance/attendance.js');
  for (const t of ['leave', 'trip']) assert.ok(cal.includes(`data-act="quickAtt" data-t="${t}" data-v="\${esc(d8)}"`));
  assert.ok(cal.includes('data-act="goAttendanceDay" data-v="${esc(d8)}"'));
  assert.ok(att.includes('data-act="goCalendarDay" data-v="${esc(selDay)}"'));
});
