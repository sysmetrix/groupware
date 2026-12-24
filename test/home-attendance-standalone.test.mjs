// v1.152 홈의 내 근태는 그룹웨어 일정(회의·행사) 조회나 부서 근태 달력 조회가 안 돼도 사라지지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {expandPlanned, buildTeamCalendar, appInfoIndex} from '../src/live/attendance-model.mjs';

const home = fs.readFileSync(new URL('../src/live/wc/home/home-view.js', import.meta.url), 'utf8') + '\n' + fs.readFileSync(new URL('../src/live/wc/home/home-rail-view.js', import.meta.url), 'utf8');

test('내 신청만으로 그날의 내 출장·휴가·근무일대체를 만들 수 있다(부서 자료 없이)', () => {
  const apps = [
    {empCd: 'ME', atNm: '관내출장', startDt: '20261211', endDt: '20261211', startTm: '1300', endTm: '1500', approState: '1', appTm: 120, appDy: 0},
    {empCd: 'ME', atNm: '연장근무', startDt: '20261211', endDt: '20261211', startTm: '1800', endTm: '2000', approState: '1', appTm: 120, appDy: 0},
    {empCd: 'ME', atNm: '근무일대체', startDt: '20261212', endDt: '20261212', startTm: '0900', endTm: '1800', approState: '1', appTm: 0, appDy: 1},
    {empCd: 'OTHER', atNm: '연차', startDt: '20261211', endDt: '20261211', startTm: '0900', endTm: '1800', approState: '1', appTm: 0, appDy: 1}
  ];
  const mine = d8 => { const rows = expandPlanned(apps, {fromYmd: d8, toYmd: d8, todayYmd: '20261212', meCd: 'ME', includePast: true}).filter(r => r.mine); return (buildTeamCalendar(rows, new Date('2026-12-12T01:00:00Z'), appInfoIndex(apps)).byDate[d8] || []).filter(x => x.mine && x.kind !== 'ot'); };
  const d11 = mine('20261211'), d12 = mine('20261212');
  assert.deepEqual(d11.map(x => x.kind + ':' + x.label), ['trip:관내출장']);
  assert.equal(d11[0].time, '13:00~15:00');
  assert.deepEqual(d12.map(x => x.kind), ['swap']);
});

test('홈 코드: 부서 자료를 못 쓰면 내 신청에서, 일정 조회가 실패해도 띠는 그린다', () => {
  assert.match(home, /function homeMineFromApps\(d8\)/);
  assert.equal((home.match(/homeMineFromApps\(/g) || []).length, 3, '정의 1 + 오늘 1 + 다른 날 1');
  assert.ok(!/if \(!d\.loaded \|\| d\.scheduleUnknown/.test(home), '일정 조회 실패가 띠 전체를 지우지 않는다');
  assert.match(home, /const railOff = homeRailOff\(\)/);
  assert.match(home, /unknown: !!d\.scheduleUnknown/);
});

test('홈: 부재 줄은 4명에서 잘리지 않고 펼칠 수 있으며, 주말 휴일근무·근무일대체 직원도 줄로 보인다', () => {
  assert.match(home, /HOME_ACTS\.homeRailPeople/);
  assert.match(home, /homeRailSt\.allPeople \? people : people\.slice\(0, 4\)/);
  assert.match(home, /sum\.ot \|\| \[\]\)\.filter\(x => !x\.mine\)/);
  assert.match(home, /kind: x\.kind === 'ot' \|\| x\.kind === 'swap' \? 'car' : 'away'/);
  assert.match(home, /휴일·시간외 근무/);
});
