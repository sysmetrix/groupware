// 그룹웨어 자료 모양이 바뀌면 어긋난 영역만 멈추고 나머지는 그대로 쓴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {contractCheck, contractGuard, contractMessage} from '../src/live/contract.mjs';

const docs = n => Array.from({length: n}, (_, i) => ({docId: String(i + 1), title: `문서 ${i}`}));
const base = () => ({
  status: {approval: {ok: true}, leave: {ok: true}, attendance: {ok: true}, budget: {ok: true}, schedule: {ok: true}},
  data: {
    approval: {lists: {pending: {label: '결재할 문서', total: 3, docs: docs(3)}, viewing: {label: '열람', total: 3, docs: docs(3)}}},
    leave: {granted: 15, used: 3, remaining: 12, history: [1, 2, 3].map(i => ({start: `2026030${i}`, kind: '연차', days: 1}))},
    attendance: {today: {date: '20261116'}, days: [1, 2, 3].map(i => ({date: `2026110${i}`}))},
    schedule: {holidays: [{date: '20270101'}], events: [1, 2, 3].map(i => ({id: String(i), title: `일정 ${i}`, start: '202611161000'}))},
    budget: {projects: ['P1', 'P2'].map(project => ({project, rows: [1, 2, 3].map(i => ({code: `C${i}`, name: `과목 ${i}`, budget: 10, executed: 1, balance: 9}))}))},
  },
});
const guard = raw => contractGuard(raw, contractCheck(raw));

test('a healthy snapshot is passed through untouched', () => {
  const raw = base(), g = guard(raw);
  assert.equal(g.raw, raw);
  assert.deepEqual(g.stopped, []);
});

test('only the broken area is stopped, and the original snapshot is not changed', () => {
  const raw = base(); raw.data.leave.granted = NaN;
  const g = guard(raw);
  assert.deepEqual(g.stopped, ['leave']);
  assert.equal(g.raw.data.leave, undefined);
  assert.equal(g.raw.status.leave.ok, false);
  assert.equal(g.raw.status.leave.error, 'SHAPE_CHANGED');
  assert.equal(g.raw.data.budget, raw.data.budget);
  assert.equal(raw.status.leave.ok, true);
  assert.ok(raw.data.leave);
  assert.match(contractMessage(contractCheck(raw), g.stopped), /연차에서 읽지 못한 부분은 멈췄습니다\. 다른 기능은 그대로/);
});

test('one budget project or one approval box stops without hiding the others', () => {
  const raw = base();
  raw.data.budget.projects[0].rows.forEach(r => { r.name = ''; });
  raw.data.approval.lists.pending.docs.forEach(d => { d.docId = ''; });
  const g = guard(raw);
  assert.deepEqual(g.stopped.sort(), ['approval', 'budget']);
  assert.equal(g.raw.data.budget.projects[0].error, 'SHAPE_CHANGED');
  assert.equal(g.raw.data.budget.projects[1].error, undefined);
  assert.equal(g.raw.data.approval.lists.pending.error, 'SHAPE_CHANGED');
  assert.equal(g.raw.data.approval.lists.viewing.docs.length, 3);
});

test('missing titles only warn: the list still opens the right document', () => {
  const raw = base(); raw.data.approval.lists.pending.docs.forEach(d => { d.title = ''; });
  const g = guard(raw);
  assert.deepEqual(g.stopped, []);
  assert.equal(g.raw.data.approval.lists.pending.docs.length, 3);
});

test('dates that cannot be read never count as an empty day', () => {
  const raw = base();
  raw.data.attendance.days.forEach(d => { d.date = ''; });
  raw.data.schedule.events.forEach(e => { e.start = '11/16 10:00'; });
  const g = guard(raw);
  assert.equal(g.raw.data.attendance.daysError, 'SHAPE_CHANGED');
  assert.equal(g.raw.data.attendance.today.date, '20261116');
  assert.equal(g.raw.status.schedule.ok, false);
  assert.equal(g.raw.data.schedule.events, null);
  assert.deepEqual(g.raw.data.schedule.holidays, [{date: '20270101'}], '공휴일은 남긴다');
});

test('before the yearly grant, leave that costs no annual days is not a changed screen', () => {
  const raw = base();
  Object.assign(raw.data.leave, {granted: 0, used: 0, remaining: 0, history: [1, 2, 3].map(i => ({start: `2027010${i}`, kind: '공가', days: 0}))});
  assert.equal(contractCheck(raw).ok, true);
  raw.data.leave.history.forEach(h => { h.days = 1; });
  assert.deepEqual(guard(raw).stopped, ['leave']);
});

test('odd inputs never throw', () => {
  for (const bad of [null, undefined, {}, {data: null}, 'text']) assert.doesNotThrow(() => contractGuard(bad, contractCheck(bad)));
});
