import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as chat from '../src/live/chat.mjs';
import * as home from '../src/live/home-model.mjs';
import {kstNow} from '../src/live/briefing.mjs';
import {setxBuild, setxParse, SETX_KEYS} from '../src/live/settings-transfer.mjs';
import {handlerSource, todoSource} from './lib/handlers.mjs';

const read = p => readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');

function notifyWorld(settings, iso) {
  const src = read('core/storage.js'), m = src.match(/const notifyOk = [^\n]+/);
  assert.ok(m, 'notifyOk 정의');
  const fixed = Date.parse(iso);
  class D extends Date { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } }
  const c = {S: {settings}, R: {kstNow, homeWorkHours: home.homeWorkHours}, Date: D};
  vm.runInNewContext(m[0] + '\nthis.ok = notifyOk;', c);
  return c.ok;
}

test('알림 받는 시간: 항상이면 언제나, 근무시간에만이면 평일 근무시간 안에서만', () => {
  assert.equal(notifyWorld({}, '2026-12-05T03:00:00Z')(), true, '기본은 항상(토요일 정오 KST)');
  const w = {notifyHours: 'work'};
  assert.equal(notifyWorld(w, '2026-12-04T03:00:00Z')(), true, '금 12:00 KST');
  assert.equal(notifyWorld(w, '2026-12-04T10:00:00Z')(), false, '금 19:00 KST');
  assert.equal(notifyWorld(w, '2026-12-03T23:30:00Z')(), false, '금 08:30 KST(근무 전)');
  assert.equal(notifyWorld(w, '2026-12-05T03:00:00Z')(), false, '토요일');
  assert.equal(notifyWorld({notifyHours: 'work', workStart: '08:00', workEnd: '17:00'}, '2026-12-03T23:30:00Z')(), true, '근무시간 설정을 따름');
});

test('알림 종류: 끈 종류만 막고 나머지는 시간 설정을 따른다', () => {
  const ok = notifyWorld({notifyOff: ['todo']}, '2026-12-05T03:00:00Z');
  assert.equal(ok('todo'), false); assert.equal(ok('urgent'), true); assert.equal(ok('auto'), true); assert.equal(ok(), true);
});

test('설정 옮기기: 추천 질문·알림 시간·끈 알림 종류·대화 기록 왕복과 잘못된 값 거부', () => {
  for (const k of ['chatChips', 'notifyHours', 'notifyOff', 'chatSave']) assert.ok(SETX_KEYS.includes(k), k);
  const cur = {chatChips: true, notifyHours: 'always', notifyOff: [], chatSave: true};
  const file = setxBuild({chatChips: false, notifyHours: 'work', notifyOff: ['todo', 'todo', 'zzz'], chatSave: false});
  const r = setxParse(file, cur);
  assert.equal(r.ok, true); assert.deepEqual(r.patch, {chatChips: false, notifyHours: 'work', notifyOff: ['todo'], chatSave: false});
  const bad = setxParse(JSON.stringify({kind: 'bwyf-gw-bisu-settings', format: 1, settings: {chatChips: 'no', notifyHours: 'never', notifyOff: 'x'}}), cur);
  assert.deepEqual(bad.ok ? bad.patch : {}, {});
});

test('화면 조각 연결: 비서·AI 구역, 대화창 끄기, 추천 질문, 알림 종류가 같은 키를 쓴다', () => {
  const set = read('settings/report-settings.js');
  assert.match(set, /id="set-ai"/); assert.match(set, /\['set-ai', '비서·AI', /);
  assert.match(set, /data-k="homeShow\.chat"|sw\('homeShow\.chat'/);
  assert.match(set, /filter\(\(\[id\]\) => id !== 'chat'\)/, '홈 구역 목록에는 대화창을 중복해 두지 않는다');
  for (const k of ['chatSave', 'chatChips', 'notifyHours', 'notifyOff']) assert.ok(set.includes(`'${k}'`), k + ' 저장·초기화 연결');
  assert.match(set, /notifyShow\./);
  assert.match(read('chat/ui.js'), /S\.settings\.chatChips === false/);
  assert.match(read('core/data.js'), /notifyOk\('urgent'\)/); assert.match(todoSource(), /notifyOk\('todo'\)/); assert.match(read('settings/automation.js'), /notifyOk\('auto'\)/);
  assert.match(read('home/home-view.js'), /hmOff\('chat'\)/);
});
test('구역별 기본값: 바뀐 설정만 세고 그 구역만 되돌리며 다른 구역·모르는 키는 건드리지 않는다', async () => {
  const {setxSectionChanged: changed, setxSectionReset: reset, SETX_SECTIONS} = await import('../src/live/settings-transfer.mjs');
  assert.deepEqual(Object.keys(SETX_SECTIONS), ['work', 'me', 'ai', 'look']);
  for (const sec of Object.keys(SETX_SECTIONS)) assert.deepEqual(changed({}, sec), [], sec + ' 기본 상태');
  assert.deepEqual(changed({refreshMin: 5, mailCount: 100, roles: {deptReceiver: false}, autoUpdate: true, notify: false}, 'work'), [], '기본값과 같은 명시값은 변경이 아니다');
  const st = {refreshMin: 10, roles: {deptReceiver: true}, density: 'compact', homeHide: ['budget'], chatSave: false, notifyOff: ['todo'], theme: 'dark', autoUpdate: false, budget: [{project: 'A1'}], todos: 1};
  assert.deepEqual(changed(st, 'work'), ['roles', 'refreshMin']);
  assert.deepEqual(changed(st, 'me'), ['density', 'homeHide:rest']);
  assert.deepEqual(changed(st, 'ai'), ['homeHide:chat', 'chatSave']);
  assert.deepEqual(changed(st, 'look'), ['theme', 'notifyOff', 'autoUpdate']);
  const pAi = reset(st, 'ai'); assert.deepEqual(pAi.homeHide, ['budget', 'chat']); assert.ok('chatSave' in pAi && pAi.chatSave === undefined); assert.ok(!('density' in pAi));
  const pMe = reset(st, 'me'); assert.deepEqual(pMe.homeHide, []); assert.equal(pMe.density, 'normal');
  const both = reset({homeHide: ['budget', 'chat']}, 'me'); assert.deepEqual(both.homeHide, ['chat'], '내 화면만 되돌려도 대화창 끔은 유지');
  const bothOn = reset({homeHide: ['budget']}, 'me'); assert.deepEqual(bothOn.homeHide, [], '내 화면만 되돌려도 대화창 켬은 유지');
  const pWork = reset(st, 'work'); assert.deepEqual(pWork, {roles: {}, refreshMin: 5});
  const pLook = reset(st, 'look'); assert.deepEqual(pLook, {theme: 'light', notifyOff: [], autoUpdate: undefined});
  assert.ok(!('budget' in pLook) && !('todos' in pLook));
});

test('화면 조각 연결: 구역 머리 단추, 이벤트, 되돌리기', () => {
  const set = read('settings/report-settings.js'), ev = handlerSource();
  assert.match(set, /data-act="setSecReset"/); for (const s of ['work', 'me', 'ai', 'look']) assert.ok(set.includes(`\${secBar('${s}')}`), s);
  assert.match(set, /async function settingsSecDefaults/); assert.match(set, /pushUndo\('구역 기본값'\)/);
  assert.match(ev, /(?:case 'setSecReset':|HOME_ACTS\.setSecReset = (?:HOME_ACTS\.\w+ = )*(?:async )?(?:\([^)]*\)|\w+) => \{?) settingsSecDefaults\(v\)/);
});
