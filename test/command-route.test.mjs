// AI 지시창 판단(v1.45): 묻는 말은 실행하지 않고, 말한 값은 신청 창에 넘기며, 모르는 지시는 검색으로 떠넘기지 않는다.
// 문장은 모두 지어낸 것이다(실제 직원·문서 이름 없음).
import test from 'node:test';
import assert from 'node:assert/strict';
import {cuCommandRoute, cuCommandTime, cuCommandTrip} from '../src/live/chat-understand.mjs';

const R = q => cuCommandRoute(q);
const cases = [
  // 근태 — 신청
  ['이번주 토요일 휴일근무 올려줘', 'overtime', {kind: '휴일근무'}],
  ['토요일에 근무해야 해서 신청 좀', 'overtime', {kind: '휴일근무'}],
  ['오늘 7시부터 9시까지 연장근무 신청', 'overtime', {kind: '연장근무', time: '19:00~21:00'}],
  ['내일 오전 반차 쓸게', 'leave', {kind: '오전반차'}],
  ['모레 연차 신청해줘', 'leave', {kind: '연차'}],
  ['내일 보상휴가 4시 45분부터 6시까지 쓸게', 'leave', {kind: '보상휴가', time: '16:45~18:00'}],
  ['내일 휴일근무 대신 대체휴가 쓸래', 'leave', {kind: '대체휴가'}],
  ['내일 오후 2시부터 5시까지 시청 출장 청년정책 협의', 'trip', {time: '14:00~17:00', visit: '시청', purpose: '청년정책 협의'}],
  ['다음주 화요일 관외출장 서울 교육 참석', 'trip', {kind: '관외', visit: '서울', purpose: '교육 참석'}],
  ['내일 하루 관내출장 시청 회의', 'trip', {kind: '관내', visit: '시청', purpose: '회의'}],
  // 근태 — 묻는 말은 비서에게
  ['연차 며칠 남았어?', 'chat'],
  ['이번 달 출장 몇 번 갔어', 'chat'],
  ['휴일근무 몇 시간 했지', 'chat'],
  // 기안
  ['청소년 축제 결과보고 기안해줘', 'result'],
  ['결과보고 안 한 계획서 뭐 있어?', 'result'],
  ['강사비 지급 품의 올려줘', 'pay'],
  ['지출결의서 작성', 'pay'],
  ['내년 운영계획서 올려줘', 'plan'],
  ['데이터 교육 참가계획 써줘', 'plan'],
  ['보고서 작성', 'chooseDraft'],
  ['지급 결의 현황 보여줘', 'chat'],
  // 메일
  ['어제 받은 자료요청 메일 회신해줘', 'mailSubmit'],
  ['시간외 확인 회신문 작성', 'mailConfirm'],
  ['샘플 메일에 답장 써줘', 'chat'],
  ['그 메일 답장했나?', 'sentCheck'],
  ['주당근무시간 보냈는지 확인', 'sentCheck'],
  // 그 밖
  ['결재할 문서 뭐 있어?', 'chat'],
  ['회의실 내일 2시 예약', 'chat'],
  ['안전교육 공문 찾아줘', 'search'],
  ['음 그거 어떻게 하지', 'chat'],
  ['복무규정', 'search'],
  ['샘플이름', 'search'],
];

test('command console routes each sentence to the right job and keeps the values the user said', () => {
  for (const [q, route, preset] of cases) {
    const r = R(q);
    assert.equal(r.route, route, `${q} → ${r.route} (${r.why})`);
    if (preset) for (const [k, v] of Object.entries(preset)) assert.equal(r.preset[k], v, `${q}: ${k}`);
  }
});

test('questions about attendance never open an application form', () => {
  for (const q of ['연차 몇 개 남았어', '반차 언제 썼지', '출장 신청 내역 보여줘', '시간외 근무 현황 알려줘', '휴가 쓴 거 있어?']) assert.equal(R(q).route, 'chat', q);
});

test('unknown commands go to the assistant, not to a search page', () => {
  assert.equal(R('이거 좀 처리해 줘').route, 'chat');
  assert.equal(R('').route, 'chat');
});

test('time ranges are read in working hours', () => {
  assert.equal(cuCommandTime('오후 2시부터 5시까지'), '14:00~17:00');
  assert.equal(cuCommandTime('9시부터 6시까지'), '09:00~18:00');
  assert.equal(cuCommandTime('2시 반부터 4시까지'), '14:30~16:00');
  assert.equal(cuCommandTime('19:00~21:30'), '19:00~21:30');
  assert.equal(cuCommandTime('저녁 7시부터 9시'), '19:00~21:00');
  assert.equal(cuCommandTime('시간 미정'), '');
});

test('trip parser leaves unknown values empty instead of guessing', () => {
  assert.deepEqual(cuCommandTrip('내일 출장 신청해줘'), {visit: '', purpose: ''});
  assert.equal(cuCommandTrip('다음주 수요일 도청 관외출장').visit, '도청');
  assert.equal(cuCommandTrip('시청에 출장 다녀올게').visit, '시청');
});
