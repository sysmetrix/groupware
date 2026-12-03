// v1.56.0: 실제 질문에서 드러난 라우팅 빈틈 6건(지난주 근무시간, 주당 근무시간 표, "몇 시까지" 이름 오인, 12월 마감).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chatIntent, chatExtractName} from '../src/live/chat.mjs';

const now = new Date('2026-12-03T10:00:00Z');
const tool = q => chatIntent(q, now);

test('지난주 근무시간은 지난주 합계로, 이번 주는 그대로', () => {
  assert.deepEqual(tool('지난주 근무시간 합계 알려줘').args, {week: true, last: true});
  assert.deepEqual(tool('저번 주에 몇 시간 일했어?').args, {week: true, last: true});
  assert.deepEqual(tool('이번 주 근무시간').args, {week: true});
  assert.notEqual(tool('지난주 근무시간 신청해줘').tool, 'get_work_hours');
});

test('주당 근무시간 표·엑셀은 근태 화면을 연다', () => {
  for (const q of ['근무시간 표 엑셀로 만들어줘', '주당 근무시간 표 보여줘']) { const r = tool(q); assert.equal(r.tool, 'open_view'); assert.equal(r.args.view, 'attendance'); }
});

test('"몇 시까지"는 직원 이름이 아니고 내일 일정 조회가 된다', () => {
  assert.equal(chatExtractName('내일 몇 시까지 어디로 가야 해?'), '');
  const r = tool('내일 몇 시까지 어디로 가야 해?');
  assert.equal(r.tool, 'get_schedule'); assert.equal(r.args.date, '2026-12-04');
});

test('"12월 마감"은 그달 말일까지, 월이 없으면 14일, 이번 주는 7일', () => {
  assert.equal(tool('12월 마감인 일 정리해줘').args.days, 29);
  assert.equal(tool('1월 마감 알려줘').args.days, 60);
  assert.equal(tool('마감 알려줘').args.days, 14);
  assert.equal(tool('이번 주 마감 알려줘').args.days, 7);
});

test('지난주 합계 계산이 도구에 연결돼 있다', () => {
  const src = fs.readFileSync(new URL('../src/live/wc/36-chat-tools-more.js', import.meta.url), 'utf8');
  assert.ok(src.includes('chatWeekHours(at, nav, !!a.last)') && src.includes("last ? chatAddDays(mon0, -1) : t0"));
});
