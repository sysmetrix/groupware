import test from 'node:test';
import assert from 'node:assert/strict';
import {homeRailHours, homeDayRail} from '../src/live/home-model.mjs';

// v1.147 사용자 지적: 홈 시간표가 8시부터 일정 있는 시간까지만 보인다 → 퇴근 전이라 보고 늦어도 22시까지는 늘 보이게.
test('시간표 범위: 기본은 8시~22시(예전 19시), 근무 시작이 이르면 앞당긴다', () => {
  assert.deepEqual(homeRailHours([], {}), {startH: 8, endH: 22});
  assert.deepEqual(homeRailHours([], {startMin: 7 * 60 + 30, workEndMin: 18 * 60}), {startH: 7, endH: 22});
  assert.deepEqual(homeRailHours([], {startMin: 9 * 60}), {startH: 8, endH: 22}); // 시작은 8시보다 늦어지지 않는다
});

test('시간표 범위: 22시 뒤의 일정·시간외·지금 시각이 있으면 24시까지 늘린다(밖으로 밀어내지 않는다)', () => {
  assert.equal(homeRailHours([{from: '20:00', to: '22:00'}], {}).endH, 22);
  assert.equal(homeRailHours([{from: '21:00', to: '23:30'}], {}).endH, 24);
  assert.equal(homeRailHours([{from: '22:30', label: '시작만 있는 일정'}], {}).endH, 23); // 끝이 없으면 30분 일정으로
  assert.equal(homeRailHours([], {workEndMin: 23 * 60}).endH, 24); // 시간외가 늦게까지
  assert.equal(homeRailHours([], {nowMin: 22 * 60 + 40}).endH, 23); // 22시 넘어 보고 있으면 지금이 보이게
  assert.equal(homeRailHours([{from: '23:00', to: '26:00'}], {}).endH, 24); // 24시를 넘지 않는다
  assert.equal(homeRailHours([{allDay: true, label: '종일'}, {from: 'x'}, null], {}).endH, 22); // 종일·잘못된 값은 범위에 영향 없음
});

test('시간표: 22시까지로 그리면 퇴근 뒤 저녁 일정이 칸이 되고 눈금이 22까지 있으며, 띠 밖 일정은 0건', () => {
  const rg = homeRailHours([{from: '19:00', to: '21:00'}], {});
  const r = homeDayRail([{from: '19:00', to: '21:00', label: '저녁 간담회'}, {from: '10:00', to: '11:00', label: '회의'}], {nowMin: 17 * 60, startH: rg.startH, endH: rg.endH});
  assert.equal(r.outside, 0); assert.equal(r.blocks.length, 2); assert.equal(r.ticks.at(-1).h, 22); assert.equal(r.ticks.length, 15);
  const old = homeDayRail([{from: '19:00', to: '21:00', label: '저녁 간담회'}], {nowMin: 17 * 60}); // 예전 19시 끝
  assert.equal(old.outside, 1);
});

test('홈 화면이 이 범위 계산을 쓴다', async () => {
  const {readFileSync} = await import('node:fs');
  const v = readFileSync(new URL('../src/live/wc/home/home-view.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../src/live/wc/home/home-rail-view.js', import.meta.url), 'utf8');
  assert.match(v, /const \{startH, endH\} = R\.homeRailHours\(v\.timeline, \{startMin: wh\.startMin, workEndMin: end, nowMin\}\);/);
  assert.doesNotMatch(v, /Math\.max\(19, Math\.ceil\(end \/ 60\)\)/);
});
