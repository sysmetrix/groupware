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

test('v1.57: 월 단위 시간외·담당 사업·메일 발신자·개수·할 일 제목', () => {
  assert.equal(tool('11월 시간외근무 몇 시간이야?').tool, 'open_view');
  assert.equal(tool('12월 시간외근무 몇 시간이야?').tool, 'get_work_hours');
  assert.equal(tool('내가 담당하는 사업 알려줘').tool, 'budget_forecast');
  assert.equal(tool('이번 달 휴가 쓴 날 알려줘').tool, 'list_my_requests');
  assert.equal(tool('금메달문구가 보낸 메일 있어?').args.from, '금메달문구');
  assert.equal(tool('김소연이 보낸 메일 있어?').args.from, '김소연');
  assert.equal(tool('최근에 온 메일 3개만 보여줘').args.limit, 3);
  assert.equal(tool('안 읽은 메일 몇 통이야?').args.limit, undefined);
  assert.equal(tool('내 할 일에 12월 5일까지 보고서 제출 추가해줘').args.title, '12월 5일까지 보고서 제출');
  assert.equal(tool('HDMI 견적서 메일 누가 보냈어?').args.when, true);
  assert.equal(tool('내일 몇 시에 출근해야 해?').tool, 'get_schedule');
});
