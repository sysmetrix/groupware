import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {attKindOf, expandPlanned, buildTeamCalendar, mergeAttendanceRows} from '../src/live/attendance-model.mjs';
import {homeOvertime, homeOvertimePending, homeDayRail} from '../src/live/home-model.mjs';

const app = (o = {}) => ({empCd: 'ME', atNm: '연장근무', startDt: '20261210', endDt: '20261210', startTm: '1800', endTm: '2000', approState: '1', appTm: 120, appDy: 0, ...o});
const NOW = new Date('2026-12-12T06:30:00+09:00');

test('근태 종류: 근무일대체는 보이고, 선택적 근로시간제 기간은 보이지 않는다', () => {
  assert.equal(attKindOf('근무일대체'), 'swap');
  assert.equal(attKindOf('1개월단위'), '');
  assert.equal(attKindOf('3개월단위'), '');
  assert.equal(attKindOf('관외출장'), 'trip');
  assert.equal(attKindOf('대체휴가'), 'leave');
  assert.equal(attKindOf('휴일근무(보상)'), 'ot');
  assert.equal(attKindOf('조퇴'), 'leave');
});

test('같은 날 출장과 연장근무가 있으면 일별 기록의 대표 근태 하나에 가리지 않고 둘 다 나온다', () => {
  const daily = [{emp: 'ME', name: '나', dept: 'A', date: '20261210', item: '관내출장', result: '정상', appStart: '1300', appEnd: '2000', come: '0850', leave: '2010', mine: true}];
  const apps = [app({atNm: '관내출장', startTm: '1300', endTm: '1500', appTm: 120}), app()];
  const planned = expandPlanned(apps, {fromYmd: '20261201', toYmd: '20261231', todayYmd: '20261212', meCd: 'ME', includePast: true});
  const rows = mergeAttendanceRows(daily, planned, {todayYmd: '20261212'});
  const cal = buildTeamCalendar(rows, NOW, new Map());
  const kinds = (cal.byDate['20261210'] || []).filter(x => x.mine).map(x => x.kind).sort();
  assert.deepEqual(kinds, ['ot', 'trip']);
  assert.ok(rows.some(r => String(r.item).includes('연장근무') && r.fingerprintChecked && r.leave === '2010'), '지난 날 신청에는 일별 기록의 지문이 붙는다');
});

test('신청이 없는 날의 일별 기록은 그대로 남고, 같은 종류가 신청에 있으면 중복하지 않는다', () => {
  const daily = [
    {emp: 'B', name: '타', dept: 'A', date: '20261203', item: '연차', result: '정상', mine: false},
    {emp: 'B', name: '타', dept: 'A', date: '20261204', item: '연차, 조퇴', result: '정상', mine: false}
  ];
  const planned = [{emp: 'B', name: '타', dept: 'A', date: '20261204', item: '연차', mine: false}];
  const rows = mergeAttendanceRows(daily, planned, {todayYmd: '20261212'});
  assert.ok(rows.some(r => r.date === '20261203' && r.item === '연차'));
  const d4 = rows.filter(r => r.date === '20261204').map(r => r.item);
  assert.ok(d4.includes('조퇴') && d4.filter(x => x.includes('연차')).length === 1, d4.join('|'));
});

test('오늘과 앞날 신청에는 지문을 붙이지 않는다', () => {
  const planned = [{emp: 'ME', date: '20261212', item: '연장근무', mine: true}];
  const rows = mergeAttendanceRows([{emp: 'ME', date: '20261212', item: '연장근무', come: '0900', leave: '', mine: true}], planned, {todayYmd: '20261212'});
  assert.ok(!rows.some(r => r.fingerprintChecked));
});

test('결재 중인 내 시간외·휴일근무는 따로 받고, 승인된 목록에는 섞지 않는다', () => {
  const apps = [app({approState: '0', startDt: '20261214', endDt: '20261214'}), app({approState: '1', startDt: '20261215', endDt: '20261215'})];
  assert.equal(homeOvertime(apps, {date: '20261214', me: 'ME'}).length, 0);
  const p = homeOvertimePending(apps, {date: '20261214', me: 'ME'});
  assert.equal(p.length, 1);
  assert.equal(p[0].pending, true);
  assert.equal(homeOvertimePending(apps, {date: '20261215', me: 'ME'}).length, 0);
});

test('홈 하루 띠는 결재 중 칸(otp)을 그대로 둔다', () => {
  const r = homeDayRail([{from: '18:00', to: '20:00', label: '연장근무 (결재 중)', kind: 'otp'}], {startMin: 480, endMin: 1320});
  assert.equal(r.blocks[0].kind, 'otp');
});

test('화면 코드: 칸 안 근태는 개수를 자르지 않고, 겹치는 칸은 줄을 나눈다', () => {
  const cal = fs.readFileSync(new URL('../src/live/wc/schedule/calendar.js', import.meta.url), 'utf8');
  assert.ok(!/tm\.slice\(0, its\.length \? 2 : 3\)/.test(cal));
  assert.ok(/\['swap', '근무일대체'\]/.test(cal));
  assert.ok(/mergeAttendanceRows/.test(cal));
  const home = fs.readFileSync(new URL('../src/live/wc/home/home-view.js', import.meta.url), 'utf8') + '\n' + fs.readFileSync(new URL('../src/live/wc/home/home-rail-view.js', import.meta.url), 'utf8');
  assert.ok(/stackRows/.test(home) && /homeOvertimePending/.test(home));
  assert.ok(!/homeTimelineCompact\((v|d)\.timeline, 5\)/.test(home));
});
