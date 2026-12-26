// v1.53.0 개인화: 근무시간·홈 구역·시작 화면 설정의 순수 로직과 설정 옮기기, 화면 조각 연결 검사.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {homeWorkHours, homeHiddenCards, homeTimedQuestion, HOME_CARDS, HOME_START_VIEWS} from '../src/live/home-model.mjs';
import {resDefaultTimes} from '../src/live/resource-model.mjs';
import {setxBuild, setxParse, SETX_KEYS, SETX_SECTIONS} from '../src/live/settings-transfer.mjs';
import {handlerSource} from './lib/handlers.mjs';

const read = f => fs.readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');

test('근무시간: 기본값, 사용자 값, 잘못된 값은 기본으로', () => {
  assert.deepEqual(homeWorkHours({}), {start: '09:00', end: '18:00', startMin: 540, endMin: 1080, custom: false});
  assert.equal(homeWorkHours(undefined).end, '18:00');
  const w = homeWorkHours({workStart: '08:30', workEnd: '17:30'});
  assert.deepEqual([w.start, w.end, w.startMin, w.endMin, w.custom], ['08:30', '17:30', 510, 1050, true]);
  for (const bad of [{workStart: '9:00', workEnd: '18:00'}, {workStart: '09:00', workEnd: '25:00'}, {workStart: '18:00', workEnd: '09:00'}, {workStart: '09:00', workEnd: '09:30'}, {workStart: 900, workEnd: 1800}]) {
    assert.equal(homeWorkHours(bad).custom, false, JSON.stringify(bad));
    assert.equal(homeWorkHours(bad).end, '18:00');
  }
});

test('홈 구역: 알려진 id만, 중복 제거', () => {
  assert.deepEqual(homeHiddenCards({homeHide: ['budget', 'budget', 'x', 'chat']}), ['budget', 'chat']);
  assert.deepEqual(homeHiddenCards({}), []);
  assert.deepEqual(homeHiddenCards({homeHide: 'budget'}), []);
  assert.equal(HOME_CARDS.length, 10);
  assert.ok(['weather', 'policy', 'news'].every(id => HOME_CARDS.some(c => c[0] === id)), '날씨·정책 동향·관련 뉴스는 끌 수 있는 홈 구역이다');
  assert.ok(!HOME_CARDS.some(c => ['first', 'core', 'next'].includes(c[0])), '먼저 할 일·오늘 현황은 끌 수 없다');
  assert.ok(HOME_START_VIEWS.includes('home') && HOME_START_VIEWS.includes('last'));
});

test('시간대 추천 질문: 근무시간 기준, 근무일이 아니면 없음', () => {
  const w = homeWorkHours({});
  assert.equal(homeTimedQuestion(9 * 60 + 10, w, true), '아침 브리핑 해줘');
  assert.equal(homeTimedQuestion(14 * 60, w, true), '');
  assert.equal(homeTimedQuestion(17 * 60, w, true), '퇴근 전 점검해줘');
  assert.equal(homeTimedQuestion(17 * 60, w, false), '');
  const late = homeWorkHours({workStart: '10:00', workEnd: '19:00'});
  assert.equal(homeTimedQuestion(17 * 60, late, true), '');
  assert.equal(homeTimedQuestion(18 * 60 + 5, late, true), '퇴근 전 점검해줘');
  assert.equal(homeTimedQuestion(NaN, w, true), '');
});

test('자원 예약 기본 시작: dayStart를 따르고 기본은 09:00', () => {
  const day = '20991231';
  assert.equal(resDefaultTimes({date: day, bookings: [], now: new Date('2099-01-01T00:00:00Z')}).start, '09:00');
  assert.equal(resDefaultTimes({date: day, bookings: [], now: new Date('2099-01-01T00:00:00Z'), dayStart: 10 * 60}).start, '10:00');
});

test('설정 옮기기: 새 설정 항목 왕복과 잘못된 값 거부', () => {
  for (const k of ['startView', 'density', 'homeHide', 'workStart', 'workEnd']) assert.ok(SETX_KEYS.includes(k), k);
  const src = {startView: 'today', density: 'compact', homeHide: ['budget', 'budget', 'zzz'], workStart: '08:30', workEnd: '17:30', tourDone: true};
  const text = setxBuild(src, {version: 't'});
  const doc = JSON.parse(text).settings;
  assert.deepEqual(doc, {startView: 'today', density: 'compact', homeHide: ['budget'], workStart: '08:30', workEnd: '17:30'});
  const r = setxParse(text, {});
  assert.equal(r.ok, true);
  assert.equal(r.patch.workEnd, '17:30');
  const bad = JSON.stringify({kind: 'bwyf-gw-bisu-settings', format: 1, settings: {startView: 'evil', density: 'huge', workStart: '9am', homeHide: 'x'}});
  const rb = setxParse(bad, {});
  assert.deepEqual(rb.patch || {}, {});
});

test('화면 조각 연결: 설정 저장·기본값·되돌리기·홈·자동화·추천 질문이 같은 키를 쓴다', () => {
  const settings = read('wc/settings/report-settings.js'), home = read('wc/home/home-view.js') + '\n' + read('wc/home/home-rail-view.js');
  for (const k of ['startView', 'density', 'homeHide', 'workStart', 'workEnd']) {
    assert.ok(settings.includes(`'${k}'`) || k === 'homeHide' && settings.includes('homeShow.'), `save list: ${k}`);
    assert.ok(Object.values(SETX_SECTIONS).flat().some(x => x.split(':')[0] === k), `reset list: ${k}`);
  }
  assert.ok(home.includes("hmOff('signals')") && home.includes("hmOff('chat')") && home.includes('hmWh()'));
  assert.ok(read('wc/settings/automation.js').includes('autoPresets()'));
  assert.ok(read('wc/chat/engine.js').includes('homeTimedQuestion'));
  assert.ok(read('wc/core/lifecycle.js').includes('startViewPick()'));
  assert.ok(handlerSource().includes("t.id === 'setFind'"));
});
