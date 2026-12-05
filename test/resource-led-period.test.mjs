// v1.70 LED 패널 기간 예약: 그룹웨어의 실제 LED 패널 예약은 '12/01 09:00 ~ 12/31 18:00'처럼 여러 날 한 건이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as R from '../src/live/resource-model.mjs';
import {handlerSource} from './lib/handlers.mjs';

const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');
const now = new Date('2026-12-04T05:30:00Z'); // 14:30 KST
const dec = [{start: '202612011500', end: '202612311510', title: '12월 홍보', who: '담당자'}];

test('LED 패널(이름·분류)만 기간 예약, 차량·회의실은 하루 시간대 예약', () => {
  assert.equal(R.resUsesPeriod({name: '1층 LED패널(2)'}), true);
  assert.equal(R.resUsesPeriod({name: '현관 전광판'}), true);
  assert.equal(R.resUsesPeriod({name: '관용차량(니로EV)'}), false);
  assert.equal(R.resUsesPeriod({name: '대회의실'}), false);
  assert.equal(R.resUsesPeriod(null), false);
});

test('기간 검사: 예약명·날짜·순서·지난 시각·90일 안 시작·366일까지', () => {
  const ok = R.validatePeriodBooking({title: '1월 홍보', startDate: '20270101', startTime: '09:00', endDate: '20270131', endTime: '18:00', now});
  assert.equal(ok.ok, true); assert.equal(ok.start12, '202701010900'); assert.equal(ok.end12, '202701311800'); assert.equal(ok.days, 31);
  assert.deepEqual(R.validatePeriodBooking({title: '', startDate: '20270101', startTime: '09:00', endDate: '20270101', endTime: '18:00', now}).errors, ['예약명을 입력하세요']);
  assert.match(R.validatePeriodBooking({title: 'x', startDate: '20270110', startTime: '09:00', endDate: '20270105', endTime: '18:00', now}).errors.join(), /뒤여야/);
  assert.match(R.validatePeriodBooking({title: 'x', startDate: '20261204', startTime: '09:00', endDate: '20261210', endTime: '18:00', now}).errors.join(), /지난 시각/);
  assert.match(R.validatePeriodBooking({title: 'x', startDate: '20270401', startTime: '09:00', endDate: '20270402', endTime: '18:00', now}).errors.join(), /90일 안/);
  assert.match(R.validatePeriodBooking({title: 'x', startDate: '20270101', startTime: '09:00', endDate: '20280105', endTime: '18:00', now}).errors.join(), /366일까지/);
  assert.match(R.validatePeriodBooking({title: 'x', startDate: '20270230', startTime: '09:00', endDate: '20270301', endTime: '18:00', now}).errors.join(), /시작일·종료일을 선택/);
});

test('기간 겹침: 여러 날 예약과 겹치면 그 예약, 끝나는 시각에 시작하면 겹치지 않음', () => {
  assert.equal(R.resConflictRange(dec, '202612301000', '202701051800').title, '12월 홍보');
  assert.equal(R.resConflictRange(dec, '202612311510', '202701311800'), null);
  assert.equal(R.resConflictRange(dec, '202701010900', '202612311800'), null, '순서가 뒤집히면 판정하지 않는다');
});

test('기본 기간: 고른 날부터 1주(09:00~18:00), 오늘은 지금 뒤 30분 단위, 막히면 그 예약이 끝난 다음 날부터', () => {
  assert.deepEqual(R.resDefaultPeriod({date: '20261204', bookings: [], now}), {startDate: '20261204', startTime: '15:00', endDate: '20261210', endTime: '18:00'});
  assert.deepEqual(R.resDefaultPeriod({date: '20261207', bookings: [], now}), {startDate: '20261207', startTime: '09:00', endDate: '20261213', endTime: '18:00'});
  assert.deepEqual(R.resDefaultPeriod({date: '20261204', bookings: dec, now}), {startDate: '20270101', startTime: '09:00', endDate: '20270107', endTime: '18:00'});
  assert.equal(R.resMonthEnd('20270115'), '20270131');
  assert.equal(R.resMonthEnd('20280210'), '20280229');
});

test('수집기: period=true일 때만 날짜가 다른 예약을 올리고, 한도는 실제 분으로 센다', () => {
  const col = read('collector.browser.js');
  assert.match(col, /async function reserveResource\(\{resSeq, title, start, end, desc = '', period = false\}\)/);
  assert.match(col, /reserveResourceInner\(\{resSeq, title, start, end, desc, period: period === true\}\)/);
  assert.match(col, /\(!period && start\.slice\(0, 8\) !== end\.slice\(0, 8\)\)/);
  assert.match(col, /기간은 366일까지 예약할 수 있습니다/);
  assert.match(col, /detail\.limitMin > 0 && at12\(end\) - at12\(start\) > detail\.limitMin/);
});

test('화면: LED 패널이면 기간(시작일 시각 ~ 종료일 시각) 칸과 1주·2주·말일까지 단추, 저장은 period로', () => {
  const ui = read('wc/schedule/resource.js'), ev = handlerSource();
  assert.match(ui, /dfield\('resPSD'/);
  assert.match(ui, /dfield\('resPED'/);
  assert.match(ui, /data-act="resPDur"/);
  assert.match(ui, /read\('span', 'spanErr', q\.date, resShift\(q\.date, 400\)\)/);
  assert.match(ui, /\.\.\.\(period \? \{period: true\} : \{\}\)/);
  assert.match(ev, /(?:case 'resPDur':|HOME_ACTS\.resPDur = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?) resPDur\(el\.dataset\.v\); (?:break;|\};)/);
  assert.match(ev, /\/\^resP\(SD\|ED\|ST\|ET\)\$\/\.test\(t\.id \|\| ''\)\) resPChange\(t\.id\)/);
});
