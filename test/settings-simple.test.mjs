// 설정 화면을 기본·상세로 나눈 뒤의 약속: 기본에는 일곱 항목만, 상세는 연 사람에게만, 되돌리기·옮기기는 빠짐없이.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as TX from '../src/live/settings-transfer.mjs';
import {HOME_CARDS, homeHiddenCards, homeWorkHours, HOME_START_VIEWS} from '../src/live/home-model.mjs';
import {attBinderNames, attTeamDeptScope} from '../src/live/attendance-model.mjs';
import {LS_SRC} from './lib/storage.mjs';

const read = f => fs.readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const plain = v => JSON.parse(JSON.stringify(v));
function world(settings, {answer = true, saveOk = true} = {}) {
  const log = {toast: [], undoToast: [], ask: [], del: [], save: 0, render: 0};
  const S = {settings: {budget: [], ...settings}, view: 'settings', undo: [], hidden: {}, snooze: {}, plan: {}, todos: []};
  const noop = () => {};
  const undoSrc = read('todo/hide-snooze-undo.js');
  const pick = (re, src) => { const m = src.match(re); assert.ok(m, String(re)); return m[0]; };
  const ctx = {
    S, R: {...TX, HOME_CARDS, homeHiddenCards, homeWorkHours, HOME_START_VIEWS, attBinderNames, attTeamDeptScope}, window: {}, document: {documentElement: {dataset: {}}}, localStorage: {getItem: () => null, length: 0},
    root: {querySelector: () => null, querySelectorAll: () => []}, $: () => null, currentKey: 'me', getUserKey: () => 'me', getPrefix: () => 'me:', VERSION: '9.9.9',
    rel: () => ({mute: S.settings.mute || [], mine: []}), GW: {version: '1', readOnlyEndpoints: () => []}, store: {del: k => log.del.push(k)}, chatClear: () => { log.clear = (log.clear || 0) + 1; },
    pgh: (t, sub, tools) => '<h1>' + t + '</h1>' + (sub || '') + (tools || ''), esc: v => String(v ?? '').replace(/</g, '&lt;'), ic: () => '',
    askConfirm: async (...a) => { log.ask.push(a); return answer; }, toast: m => log.toast.push(m), toastUndo: m => log.undoToast.push(m),
    saveLocal: () => { log.save++; return saveOk; }, renderMain: () => { log.render++; }, render: noop, renderNav: noop, renderHead: noop, applyLook: noop, schedule: noop, setTimeout, clearTimeout,
  };
  vm.createContext(ctx);
  vm.runInContext(LS_SRC + '\n' + pick(/  function pushUndo[^\n]*\n/, undoSrc) + pick(/  function undo\(\) \{[\s\S]*?\n  \}\n/, undoSrc) + read('settings/report-settings.js') + '\nthis.api = {vSettings, settingsTitleClick, settingsAdv, settingsAdvSet, settingsEnter, settingsJump, settingsSecDefaults, saveSettingField, undo};', ctx);
  return {S, log, ...ctx.api, setAccount: k => { ctx.currentKey = k; }};
}
const titles = html => [...html.matchAll(/<div class="si-t"><b>([^<]+)<\/b>/g)].map(m => m[1]);
const BASIC = ['글자 크기', '글꼴', '화면 색', '처음 열 화면', '근무 시간', '근태 일정 표시 부서', '긴급 업무 알림', '내 담당 문서 업무'];

test('기본 화면에는 여덟 항목만 있고 상세 구역·찾기·관리 단추가 없다', () => {
  const html = world({}).vSettings();
  assert.deepEqual(titles(html), BASIC);
  assert.doesNotMatch(html, /set-rail|setFind|id="set-(?:work|ai|conn|admin|data|move)"|openData|openDiag|상세 설정/);
  assert.match(html, /<h1 data-act="setTitle">설정<\/h1>/);
  assert.match(html, /data-act="resetAll"/);
  assert.doesNotMatch(html, /value="budget"/, '덜 쓰는 첫 화면은 빼 둔다');
  assert.match(world({startView: 'budget'}).vSettings(), /value="budget" checked/, '이미 고른 값은 보인다');
});

test('제목을 3초 안에 다섯 번 눌러야 상세 설정이 열리고, 닫아도 바꾼 값은 남는다', () => {
  const w = world({refreshMin: 10});
  for (let i = 0; i < 4; i++) w.settingsTitleClick();
  assert.equal(w.settingsAdv(), false);
  w.settingsTitleClick();
  assert.equal(w.S.settings.setAdv, true); assert.equal(w.settingsAdv(), true);
  const html = w.vSettings();
  for (const t of [...BASIC, '내 긴급 키워드', '자동 새로고침', '근태 신청 기록물철', '자동 업데이트', '예산 관심 사업', '에이전트 팀', '설정 전용 파일', '관리·진단']) assert.equal(titles(html).filter(x => x === t).length, 1, t);
  assert.equal((html.match(/<div\b/g) || []).length, (html.match(/<\/div>/g) || []).length, '여닫는 div 수가 같다');
  assert.equal((html.match(/<section\b/g) || []).length, (html.match(/<\/section>/g) || []).length);
  w.settingsAdvSet(false);
  assert.equal(w.settingsAdv(), false); assert.equal(w.S.settings.refreshMin, 10);
});

test('천천히 누른 다섯 번은 세지 않는다', () => {
  const src = read('settings/report-settings.js');
  assert.match(src, /filter\(c => c\.key === currentKey && now - c\.at < 3000\)/); assert.match(src, /titleClicks\.length >= 5/);
});

test('다른 화면의 단추로 연 상세 설정은 저장하지 않고 다음에 들어올 때 닫힌다', () => {
  const w = world({});
  w.settingsJump('set-auto');
  assert.equal(w.settingsAdv(), true); assert.equal(w.S.settings.setAdv, undefined); assert.equal(w.log.save, 0);
  assert.match(w.vSettings(), /data-pane="set-ai"/);
  w.setAccount('other'); assert.equal(w.settingsAdv(), false, '계정이 바뀌면 이어지지 않는다');
  w.setAccount('me'); assert.equal(w.settingsAdv(), true);
  w.settingsEnter();
  assert.equal(w.settingsAdv(), false);
  for (let i = 0; i < 4; i++) w.settingsTitleClick();
  w.setAccount('other'); w.settingsTitleClick(); assert.equal(w.settingsAdv(), false, '누른 횟수도 이어지지 않는다');
});

test('기본 화면에서도 전에 변경한 상세 설정과 목록에서 뺀 항목을 알린다', async () => {
  const w = world({autoUpdate: false, homeHide: ['chat', 'news'], mute: [{t: 'key', v: 'a', label: '주간 식단'}]});
  const html = w.vSettings();
  assert.match(html, /전에 변경한 설정 2개가 적용 중입니다/); assert.match(html, /홈에 보일 구역, 자동 업데이트/);
  assert.match(html, /목록 제외 항목:[\s\S]*주간 식단[\s\S]*data-act="delRule"/);
  await w.settingsSecDefaults('hidden');
  assert.doesNotMatch(w.vSettings(), /전에 변경한 설정/);
  assert.doesNotMatch(world({}).vSettings(), /전에 변경한 설정/);
  const own = world({attBinders: ['인사팀'], density: 'compact'});
  assert.match(own.vSettings(), /전에 변경한 설정 1개/, '근태 신청 창에서 바꾸는 기록물철은 세지 않는다');
  await own.settingsSecDefaults('hidden'); assert.deepEqual(plain(own.S.settings.attBinders), ['인사팀']); assert.equal(own.S.settings.density, 'normal');
});

const CHANGED = {navOrder: ['today', 'monitor'], navHidden: ['policy'], fontSize: 'l', font: 'kopub', theme: 'dark', startView: 'today', workStart: '08:00', workEnd: '17:00', teamDeptScope: {mode: 'pick', depts: ['경영지원팀', '시설운영팀']}, notify: true, roles: {sender: true}, urgentWords: ['시의회'], homeHide: ['news'], density: 'compact', refreshMin: 10, mailCount: 200, attBinders: ['인사팀'], notifyOff: ['todo'], notifyHours: 'work', draftBudgetBreak: 'auto', draftSqueeze: false, goodsTidy: false, resultPlanValues: 'plan', toolShare: 'full', readMarkConfirm: false, singleKeyShortcuts: false, autoUpdate: false, chatChips: false, chatSave: false, aiTeam: 'off', aiTeamReview: false, aiTeamMax: 4, aiLead: 'claude', aiWorker: 'gemini', aiLeadTier: 'fast'};
test('처음 값으로 돌린 뒤 되돌리면 모든 설정이 그대로 돌아온다', async () => {
  for (const sec of ['basic', 'work', 'ai', 'hidden', 'all']) {
    const w = world(CHANGED), before = plain(w.S.settings);
    await w.settingsSecDefaults(sec);
    assert.notDeepEqual(plain(w.S.settings), before, sec);
    if (sec === 'all') for (const x of Object.keys(TX.SETX_SECTIONS)) assert.deepEqual(TX.setxSectionChanged(w.S.settings, x), [], x);
    w.undo();
    const after = plain(w.S.settings); delete after.whMarks;
    assert.deepEqual(after, before, sec);
  }
  assert.equal(Object.values(TX.SETX_SECTIONS).flat().length, Object.keys(CHANGED).length + 1, '모든 설정이 어느 구역엔가 들어 있다(homeHide 는 둘로 나뉨)');
});

test('처음 값으로: 그만두면 바꾸지 않고, 저장 실패를 성공처럼 말하지 않는다', async () => {
  const no = world(CHANGED, {answer: false}), before = plain(no.S.settings);
  await no.settingsSecDefaults('all'); assert.deepEqual(plain(no.S.settings), before); assert.equal(no.log.save, 0);
  const bad = world(CHANGED, {saveOk: false}); await bad.settingsSecDefaults('basic');
  assert.match(bad.log.toast[0], /저장하지 못했습니다/); assert.equal(bad.log.undoToast.length, 0);
});

test('대화 기록 저장을 끌 때 먼저 묻고, 그만두면 기록과 설정을 그대로 둔다', async () => {
  const el = () => ({type: 'checkbox', checked: false, dataset: {k: 'chatSave'}});
  const no = world({}, {answer: false}), a = el(); no.saveSettingField(a); await new Promise(r => setTimeout(r, 5));
  assert.equal(a.checked, true); assert.deepEqual(no.log.del, []); assert.notEqual(no.S.settings.chatSave, false); assert.equal(no.log.ask.length, 1);
  const yes = world({}); yes.saveSettingField(el()); assert.deepEqual(yes.log.del, [], '답하기 전에는 지우지 않는다'); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(yes.log.del, ['chatHist']); assert.equal(yes.S.settings.chatSave, false);
  assert.equal(yes.log.clear, 1, '화면에 남은 대화도 비워 다시 켤 때 되살아나지 않는다'); assert.equal(no.log.clear, undefined);
});

test('설정 옮기기: 홈의 모든 구역과 읽음 확인·단축키·자동 업데이트가 담기고, 상세 설정을 연 상태는 담기지 않는다', () => {
  const ids = HOME_CARDS.map(c => c[0]);
  const out = JSON.parse(TX.setxBuild({homeHide: ids, readMarkConfirm: false, singleKeyShortcuts: false, autoUpdate: false, setAdv: true})).settings;
  assert.deepEqual(out, {homeHide: ids, readMarkConfirm: false, singleKeyShortcuts: false, autoUpdate: false});
  for (const k of Object.values(TX.SETX_SECTIONS).flat()) { assert.ok(TX.SETX_KEYS.includes(k.split(':')[0]), k); assert.notEqual(TX.setxLabel(k), k, k + ' 이름'); }
});

test('설정 가져오기: 시작·종료가 맞지 않는 근무 시간은 둘 다 건너뛴다', () => {
  const file = s => JSON.stringify({kind: TX.SETX_KIND, format: 1, settings: s});
  const bad = TX.setxParse(file({workStart: '19:00', workEnd: '09:00', theme: 'dark'}), {});
  assert.deepEqual(bad.patch, {theme: 'dark'}); assert.deepEqual(bad.skipped, ['근무 시작 시각', '근무 종료 시각']); assert.deepEqual(bad.changed.map(c => c.key), ['theme']);
  assert.deepEqual(TX.setxParse(file({workStart: '10:00', theme: 'dark'}), {workEnd: '10:30'}).patch, {theme: 'dark'}, '지금 종료 시각과도 견준다');
  assert.deepEqual(TX.setxParse(file({workStart: '08:00', workEnd: '17:00'}), {}).patch, {workStart: '08:00', workEnd: '17:00'});
});

test('설정 찾기는 흔히 쓰는 다른 말도 알아듣는다', () => {
  const html = world({setAdv: true}).vSettings(), items = [...html.matchAll(/<div data-kw="([^"]*)" class="si[\s\S]*?<b>([^<]+)<\/b>/g)];
  const find = w => items.filter(m => (m[1] + ' ' + m[2]).includes(w)).map(m => m[2]);
  assert.deepEqual(find('테마'), ['화면 색']); assert.deepEqual(find('다크'), ['화면 색']); assert.ok(find('버전').includes('자동 업데이트'));
  const src = read('settings/report-settings.js'), alias = vm.runInNewContext('(' + src.match(/SET_ALIAS = (\{[^\n]*\});/)[1] + ')');
  for (const t of Object.keys(alias)) assert.ok(items.some(m => m[2] === t), '없는 항목의 별칭: ' + t);
});

test('기록물철 이름 정리와 외부 연결의 구글 연결 상태', () => {
  assert.deepEqual(attBinderNames(' 인사팀, 경영지원부\n인사팀, (괄호), '), ['인사팀', '경영지원부']); assert.deepEqual(attBinderNames(undefined), []);
  assert.match(read('settings/external-conn.js'), /S\.settings\.gcal && S\.settings\.gcal\.email/);
  assert.match(read('attendance/request-ui.js'), /data-att-act="binderEdit"/); assert.match(read('attendance/request.js'), /attBinderAct\(act, st, ui, paint, ov\)/);
});
