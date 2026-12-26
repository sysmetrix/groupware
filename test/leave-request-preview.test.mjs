import test from 'node:test';
import assert from 'node:assert/strict';
import {leaveRequestPreview} from '../src/live/attendance-model.mjs';
import {workHoursKrHolidays} from '../src/live/work-hours.mjs';

const ledger = {year: '2026', balances: {basic: 2.3125, reward: .15625, change: 1}, breakdown: {inApproval: 0}};
const preview = (opts = {}) => leaveRequestPreview({kind: '연차', start: '2026-12-08T09:00', end: '2026-12-08T18:00', ledger, holidays: [], fresh: true, ...opts});

test('휴가 유형에 해당하는 원장만 분 단위로 비교한다', () => {
  for (const [kind, key, balance, deduction, after] of [
    ['연차', 'basic', 1110, 480, 630], ['오전반차', 'basic', 1110, 240, 870],
    ['오후반차', 'basic', 1110, 240, 870], ['대체휴가', 'change', 480, 480, 0],
    ['보상휴가', 'reward', 75, 480, -405], ['오전반차(보상)', 'reward', 75, 240, -165],
    ['오후반차(보상)', 'reward', 75, 240, -165],
  ]) {
    const p = preview({kind});
    assert.deepEqual([p.key, p.balance, p.deduction, p.after], [key, balance, deduction, after], kind);
  }
});

test('기간은 주말, 공휴일, 그룹웨어 휴일을 빼고 센다', () => {
  const holidays = [...workHoursKrHolidays('20261224', '20261229'), {date: '20261228', title: '재단 휴일'}];
  assert.equal(preview({start: '2026-12-24T09:00', end: '2026-12-29T18:00', holidays}).deduction, 960);
  assert.equal(preview({start: '2026-12-25T09:00', end: '2026-12-28T18:00', holidays}).issue, 'noWorkdays');
  assert.equal(preview({kind: '오전반차', end: '2026-12-09T14:00'}).deduction, 240);
});

test('외출과 조퇴는 점심시간을 빼고 분 단위로 계산한다', () => {
  assert.equal(preview({kind: '외출', start: '2026-12-08T11:30', end: '2026-12-08T13:20'}).deduction, 50);
  assert.equal(preview({kind: '조퇴', start: '2026-12-08T17:20'}).deduction, 40);
  assert.equal(preview({kind: '외출', start: '2026-12-08T12:00', end: '2026-12-08T13:00'}).issue, 'lunch');
  assert.equal(preview({kind: '조퇴', end: '2026-12-08T18:10'}).issue, 'hours');
  assert.equal(preview({kind: '조퇴', end: '2026-12-07T18:10'}).issue, 'time');
});

test('보상휴가는 분 단위로 보상 잔여에서만 차감하며 여러 날은 근무일별 같은 시간으로 센다', () => {
  const reward = (start, end, opt) => preview({kind: '보상휴가', start, end, ...opt});
  const exact = reward('2026-12-08T16:45', '2026-12-08T18:00');
  assert.deepEqual([exact.key, exact.deduction, exact.after], ['reward', 75, 0]);
  assert.equal(reward('2026-12-08T16:44', '2026-12-08T18:00').after, -1);
  assert.equal(reward('2026-12-08T11:45', '2026-12-08T13:15').deduction, 30);
  assert.equal(reward('2026-12-08T12:15', '2026-12-08T12:45').issue, 'lunch');
  assert.equal(reward('2026-12-24T10:00', '2026-12-28T17:01', {holidays: workHoursKrHolidays('20261224', '20261228')}).deduction, 722);
});

test('자료가 불확실하거나 신청 연도가 다르면 잔여를 확정하지 않는다', () => {
  for (const opts of [{ledger: null}, {fresh: false}, {ledger: {...ledger, breakdown: {inApproval: 1}}}, {ledger: {...ledger, breakdown: {}}}, {holidays: false}]) assert.equal(preview(opts).after, null);
  assert.equal(preview({fresh: false}).balance, 1110);
  assert.equal(preview({ledger: {...ledger, year: '2025'}}).balance, null);
  assert.equal(preview({end: '2027-01-01T18:00'}).issue, 'year');
  assert.equal(preview({start: '2026-02-30T09:00'}).issue, 'dates');
});
