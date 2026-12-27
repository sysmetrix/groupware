// 새해 첫 주: 연차·예산이 아직 등록되지 않은 때와 해를 넘는 기간 말. 이름과 숫자는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cuPeriod} from '../src/live/chat-understand.mjs';
import {leaveUngranted, buildAiContext} from '../src/live/briefing.mjs';
import {shareAnswer} from '../src/live/tool-share.mjs';

const p = (t, d) => { const x = cuPeriod(t, d); return [x.from, x.to, x.label]; };
test('기간 말: 작년 12월은 그 달만, 다음 달은 다음 달, 분기·반기는 이미 시작한 가장 가까운 것', () => {
  assert.deepEqual(p('작년 12월 출장', '2027-01-04'), ['20261201', '20261231', '2026년 12월']);
  assert.deepEqual(p('올해 3월 출장', '2026-12-28'), ['20260301', '20260331', '3월']);
  assert.deepEqual(p('다음 달', '2026-12-28'), ['20270101', '20270131', '2027년 1월']);
  assert.deepEqual(p('다음 달', '2027-01-31'), ['20270201', '20270228', '2월']);
  assert.deepEqual(p('다음 주 휴가', '2026-12-27'), ['20261228', '20270103', '다음 주']);
  assert.deepEqual(p('다다음 주 휴가', '2026-12-27'), ['20270104', '20270110', '다다음 주']);
  assert.deepEqual(p('2025년 4분기 휴가', '2026-12-27'), ['20251001', '20251231', '2025년 4분기']);
  assert.deepEqual(p('2025년 휴가', '2026-12-27'), ['20250101', '20251231', '2025년']);
  assert.deepEqual(p('2026년 휴가', '2026-12-27'), ['20260101', '20261227', '올해(2026년)']);
  assert.deepEqual(p('이번 주', '2026-12-27'), ['20261221', '20261227', '이번 주']);
  assert.deepEqual(p('4분기', '2027-01-04'), ['20261001', '20261231', '2026년 4분기']);
  assert.deepEqual(p('4/4분기', '2026-12-28'), ['20261001', '20261231', '4분기']);
  assert.deepEqual(p('작년 상반기', '2027-01-04'), ['20260101', '20260630', '2026년 상반기']);
  assert.deepEqual(p('하반기', '2026-03-02'), ['20250701', '20251231', '2025년 하반기']);
  assert.deepEqual(p('12월', '2027-01-04'), ['20261201', '20261231', '2026년 12월']);
  assert.deepEqual(p('작년', '2027-01-04'), ['20260101', '20261231', '작년(2026년)']);
  assert.deepEqual(p('올해', '2027-01-04'), ['20270101', '20270104', '올해(2027년)']);
});
test('연차가 아직 부여되지 않은 것과 다 쓴 것을 구분한다', () => {
  assert.equal(leaveUngranted({granted: 0, used: 0, remaining: 0}), true);
  assert.equal(leaveUngranted({granted: 15, used: 15, remaining: 0}), false);
  assert.equal(leaveUngranted({granted: 0, used: 1, remaining: -1}), false, '당겨 쓴 것은 그대로 보인다');
  for (const v of [null, undefined, {}, {granted: null, used: null, remaining: null}]) assert.equal(leaveUngranted(v), false, '읽지 못한 것은 다른 문구다');
  const ctx = leave => buildAiContext({mine: [], deadlines: [], todayAway: [], ownProblems: [], leave}, new Date('2027-01-04T01:00:00Z'));
  assert.match(String(ctx({granted: 0, used: 0, remaining: 0})), /아직 부여되지 않아/); assert.match(String(ctx({granted: 15, used: 15, remaining: 0})), /남은 연차: 0일/);
});
test('가린 요약은 한도에서 잘린 건수를 온전한 수처럼 말하지 않는다', () => {
  assert.match(shareAnswer({level: 'summary', label: '배부·접수 이력', res: {ok: true, data: {count: 1000, capped: true}}}), /1000건\. 한 번에 읽는 한도까지만/);
  assert.doesNotMatch(shareAnswer({level: 'summary', label: '배부·접수 이력', res: {ok: true, data: {count: 30, capped: false}}}), /한도/);
});
