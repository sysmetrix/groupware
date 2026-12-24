// 일상 말투: 남을 물었는데 내 기록으로 답하거나, 일정을 지워 달라는 말에 목록만 보여 주지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chatIntent, chatNotDoing} from '../src/live/chat.mjs';

const now = new Date('2026-11-16T01:00:00Z'), tool = q => chatIntent(q, now).tool, MINE = ['get_my_attendance', 'get_work_hours', 'get_leave_status'];

test('다른 사람을 물으면 내 출퇴근·연차로 답하지 않는다', () => {
  for (const q of ['팀장님 오늘 출근했어?', '이가람 대리 출근했나요', '박 주임 출근했어?', '김하늘 야근 얼마나 했어', '김하늘 과장 연차 며칠 남았어', '팀장님 남은 연차', '과장님 퇴근했나?', '오늘 누가 출근했어?', '김하늘 오늘 몇 시에 퇴근했어?', '오늘 팀장님 연차 며칠 남았어?', '김하늘 대리 연차 신청 승인됐어?', '김하늘 대리 연차 신청 현황 보여줘']) assert.ok(!MINE.includes(tool(q)), q + ' → ' + tool(q));
  for (const q of ['과장님 퇴근했나?', '부장님 오늘 몇 시에 출근하셨어?', '이가람님 지문 찍었어?']) assert.match(chatNotDoing(q), /다른 직원의 근무시간/, q);
  for (const q of ['내 근태 확인', '야근 이번 달 몇 시간 했지', '이번 달에 시간외 몇 시간이나 했지?', '연차 며칠 남았어', '지치면 휴가 좀 알려줘']) assert.ok(MINE.includes(tool(q)), q);
});
test('이름과 기간은 버리지 않는다', () => {
  assert.equal(chatIntent('김하늘 팀장님 오늘 휴가 중이야?', now).args.name, '김하늘');
  assert.equal(chatIntent('내일 출장 가는 사람 중에 김하늘 있어?', now).args.name, '김하늘');
  assert.equal(chatIntent('팀장님 오늘 출근했어?', now).args.name, undefined, '직함만으로 누구인지 정하지 않는다');
  assert.deepEqual(chatIntent('지난주 야근 얼마나 했어?', now).args, {week: true, last: true});
  assert.equal(tool('지난달 시간외 몇 시간'), 'open_view', '이번 달 합계로 답하지 않는다');
  assert.equal(tool('연차 신청 팀장님 승인 났어?'), 'list_my_requests', '승인하는 사람을 말한 내 신청');
  assert.equal(tool('남은 결재 하나씩 보여줘'), 'prepare_approval_queue');
});
test('주어 없이 묻거나 승인자를 말한 내 기록은 막지 않는다', () => {
  for (const q of ['한동안 시간외 얼마나 했지?', '이전에 연차 신청 승인됐어?', '제꺼도 연차 신청 승인됐어?', '제가쓴 연차 신청 내역 보여줘', '팀장님이 연차 신청 승인했어?', '여태까지 시간외 얼마나 했어']) { assert.ok([...MINE, 'list_my_requests'].includes(tool(q)), q + ' → ' + tool(q)); assert.equal(chatNotDoing(q), '', q); }
});
test('있는 일정을 지우거나 옮기라는 말은 대신 하지 않는다고 알린다', () => {
  for (const q of ['내일 일정 지워줘', '회의 3시로 옮겨줘', '오늘 일정 다 취소해줘', '금요일 회의 시간 바꿔줘', '약속 시간 5시로 바꿔줘']) { assert.equal(tool(q), '', q); assert.match(chatNotDoing(q), /이미 있는 일정/, q); }
  for (const q of ['내일 회의 등록해줘', '회의록 수정해줘', '할 일에 회의 취소해줘 추가해줘', '취소된 회의 있어?', '회의 취소됐다고 메일 써줘', '방금 회의 취소해줘', '다음 주로 일정 미뤄졌어?']) assert.doesNotMatch(chatNotDoing(q), /이미 있는 일정/, q);
  assert.notEqual(tool('다음 주로 일정 미뤄졌어?'), 'mark_task', '묻는 말을 미루기로 읽지 않는다');
});
test('날짜와 휴가 종류만 말하면 신청 준비, 묻거나 지난 말은 아니다', () => {
  assert.deepEqual(chatIntent('다음주 화요일 오전 반차', now).args, {date: '2026-11-24', end_date: '', kind: '오전반차'});
  for (const q of ['내일 연차 가능해?', '내일 연차?', '어제 연차', '연차']) assert.notEqual(tool(q), 'prepare_leave_request', q);
});
