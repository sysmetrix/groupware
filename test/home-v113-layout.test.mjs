// v1.113 홈 정리: 연장근무 반영(인사·근태 줄), 지난 시간 휴가는 '다음 휴가'가 아님, 하루 비 예보를 '주의할 날씨 없음'으로 말하지 않음, 홈 배치.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {homeGreeting, homeAttendanceLine, homeLeaveMonths} from '../src/live/home-model.mjs';
import {outlookAdvice, outlookWeatherParse} from '../src/live/outlook-model.mjs';

test('연장근무 중에는 인사가 "수고하셨습니다"가 아니다', () => {
  assert.equal(homeGreeting({hour: 18, name: '가나', overtime: true}).title, '연장근무 중이시네요, 가나 님');
  assert.equal(homeGreeting({hour: 18, name: '가나'}).title, '수고하셨습니다, 가나 님');
});

test('근태 줄: 승인 시간외 근무 중이면 종료 시각과 남은 시간을 보인다', () => {
  const x = homeAttendanceLine({hours: '09:00~18:00', nowMin: 18 * 60 + 52, overtime: [{from: 1080, end: 1260}], remaining: null});
  assert.equal(x.text, '연장근무 21:00까지 2시간 8분 남음');
  const y = homeAttendanceLine({hours: '09:00~18:00', nowMin: 18 * 60 + 52, overtime: [{from: 1200, end: 1260}], remaining: null});
  assert.equal(y.text, '근무 시간 09:00~18:00 (끝남)'); // 아직 시작 전인 시간외는 보이지 않는다
  assert.equal(homeAttendanceLine({hours: '09:00~18:00', nowMin: 1139, overtime: [{from: 1080, end: 1140}], remaining: null}).text, '연장근무 19:00까지 1분 남음');
});

test('이미 끝난 오늘의 시간 단위 휴가는 다음 휴가가 아니라 사용 완료다', () => {
  const h = [{start: '20261210', end: '20261210', startTime: '0900', endTime: '1000', days: 0.125, approved: true, kind: '보상휴가'}];
  const before = homeLeaveMonths(h, '2026', '2026-12-10', '0930');
  assert.equal(before.next && before.next.start, '20261210');
  const after = homeLeaveMonths(h, '2026', '2026-12-10', '1851');
  assert.equal(after.next, null);
  assert.equal(after.months[11].done, 0.125);
  assert.equal(after.months[11].planned, 0);
  assert.equal(homeLeaveMonths(h, '2026', '2026-12-10').next.start, '20261210'); // 시각을 모르면 이전처럼 오늘 건을 앞으로 본다
});

test('오늘 하루 비 예보면 앞 12시간이 맑아도 "주의할 날씨 없음"이라 하지 않는다', () => {
  const hours = Array.from({length: 48}, (_, i) => `2026-12-10T${String(i % 24).padStart(2, '0')}:00`);
  const w = outlookWeatherParse({
    current: {time: '2026-12-10T18:45', temperature_2m: 4, apparent_temperature: 1, weather_code: 3, wind_speed_10m: 3, relative_humidity_2m: 93, precipitation: 0, is_day: 0},
    hourly: {time: hours, temperature_2m: Array(48).fill(3), precipitation_probability: Array(48).fill(0), weather_code: Array(48).fill(3), is_day: Array(48).fill(0)},
    daily: {time: ['2026-12-10', '2026-12-11', '2026-12-12'], weather_code: [61, 3, 0], temperature_2m_max: [5, 6, 4], temperature_2m_min: [2, -1, -5], precipitation_probability_max: [100, 37, 0], sunrise: ['', '', ''], sunset: ['', '', '']},
  }, null);
  assert.match(outlookAdvice(w), /오늘 비 예보가 있습니다\(강수확률 100%\)/);
});

test('홈 배치: 오른쪽은 일정 → 날씨, 정책·뉴스는 대화 아래 전체 폭, 접힌 이전 대화는 빈 대화 칸을 만들지 않는다', () => {
  const view = fs.readFileSync(new URL('../src/live/wc/home/home-view.js', import.meta.url), 'utf8');
  assert.ok(view.indexOf('id="hmDash"') < view.indexOf('id="hmWx"'), '일정 띠 뒤에 날씨');
  assert.ok(view.indexOf('hm3-chat') < view.indexOf('id="hmInfo"'), '대화 뒤에 정책·뉴스');
  const css = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
  assert.match(css, /#chLog:has\(> \.ch-msg:not\(\.ch-brief\)\)/);
  assert.match(css, /grid-template-areas:"main rail" "chat rail" "info info"/);
});
