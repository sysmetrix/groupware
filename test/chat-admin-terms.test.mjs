// 화면 용어를 행정 용어로 바꿔도 추천 질문과 새 용어 질문이 예전 말과 같은 도구로 간다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chatIntent, chatReadMailIntent} from '../src/live/chat.mjs';

const now = new Date('2026-12-28T03:00:00Z');
const PAIRS = [['긴급 업무 알려줘', '급한 일 알려줘'], ['미확인 메일 보여줘', '안 읽은 메일 보여줘'], ['미확인 공지 보여줘', '안 읽은 공지 보여줘'], ['잔여 연차 알려줘', '남은 연차 알려줘'],
  ['우선 처리 업무 알려줘', '먼저 할 일 알려줘'], ['평일 13시 30분에 미확인 메일 보여줘', '평일 13시 30분에 안 읽은 메일 보여줘'], ['세 번째는 익일 다시 알려줘', '세 번째는 내일 다시 알려줘'], ['익일 오전 반차 쓸게', '내일 오전 반차 쓸게']];

test('새 용어로 물어도 예전 말과 같게 알아듣는다', () => {
  for (const [admin, plain] of PAIRS) assert.deepEqual(chatIntent(admin, now), chatIntent(plain, now), admin);
  assert.ok(chatIntent('미확인 메일 보여줘', now).tool, '빈 결과끼리 같은 것이 아니다');
  assert.deepEqual(chatReadMailIntent('미확인 메일 요약해줘'), chatReadMailIntent('안 읽은 메일 요약해줘'));
});
