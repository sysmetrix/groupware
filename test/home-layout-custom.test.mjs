// v1.282 홈 화면 레이아웃 커스텀(순수 함수 모델 + 홈 편집 UI) 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as hm from '../src/live/home-model.mjs';

test('homeLayoutClean: 알 수 없는 id·중복을 걸러내고 빠진 위젯을 기본 영역에 채운다', () => {
  const def = hm.homeLayoutClean(null);
  assert.equal(hm.homeLayoutIsDefault(def), true);
  assert.equal(def.ratio, 'wide-left');
  assert.deepEqual(def.top, ['live']);

  const dirty = hm.homeLayoutClean({
    ratio: 'evil',
    top: ['weather', 'weather', 'unknown'],
    left: ['core', 'first'],
    right: [],
    bottom: [],
  });
  assert.equal(dirty.ratio, 'wide-left');
  assert.deepEqual(dirty.top, ['weather', 'live']);
  assert.equal(dirty.left[0], 'core');
  assert.equal(dirty.left[1], 'first');
  const all = hm.HOME_LAYOUT_ZONES.flatMap(z => dirty[z]);
  assert.equal(new Set(all).size, hm.HOME_LAYOUT_WIDGETS.length);
  assert.equal(all.length, hm.HOME_LAYOUT_WIDGETS.length);
});

test('homeLayoutMove & homeLayoutStep: 영역 간 이동과 같은 영역 순서 이동이 정확하다', () => {
  let lay = hm.homeLayoutClean(null);
  lay = hm.homeLayoutMove(lay, 'weather', 'top', 0);
  assert.deepEqual(lay.top, ['weather', 'live']);
  assert.ok(!lay.right.includes('weather'));
  assert.equal(hm.homeLayoutIsDefault(lay), false);

  lay = hm.homeLayoutStep(lay, 'weather', 1);
  assert.deepEqual(lay.top, ['live', 'weather']);
  lay = hm.homeLayoutStep(lay, 'weather', 1);
  assert.deepEqual(lay.top, ['live', 'weather'], '맨 끝에서는 더 내려가지 않는다');

  lay = hm.homeLayoutStep(lay, 'weather', -1);
  assert.deepEqual(lay.top, ['weather', 'live']);
});

test('homeLayoutPreset: 프리셋 적용 시 모든 위젯이 누락 없이 포함된다', () => {
  for (const key of Object.keys(hm.HOME_LAYOUT_PRESETS)) {
    const p = hm.homeLayoutPreset(key);
    const all = hm.HOME_LAYOUT_ZONES.flatMap(z => p[z]);
    assert.equal(new Set(all).size, hm.HOME_LAYOUT_WIDGETS.length, key);
    assert.equal(all.length, hm.HOME_LAYOUT_WIDGETS.length, key);
  }
  assert.equal(hm.homeLayoutPreset('focus').ratio, 'single');
  assert.equal(hm.homeLayoutPreset('schedule').ratio, 'equal');
});

test('홈 화면 배치 편집: 기본 배치는 기존 구조 유지, 편집 모드·프리셋·열 비율·숨김/복원·되돌리기 동작', () => {
  const src = fs.readFileSync(new URL('../src/live/wc/home/home-view.js', import.meta.url), 'utf8');
  const mem = new Map();
  let rerendered = 0, savedLocal = 0, toasts = [];
  const S = {
    view: 'home', open: true, error: '', settings: {homeHide: ['chat']},
    raw: {principal: {name: '홍길동'}, status: {}, data: {schedule: {start: '20261201', end: '20261231', events: [], holidays: []}, leave: {remaining: 5, granted: 15, used: 10}, attendance: {}, budget: {projects: []}}},
    a: {today: {isWorkday: true}, summary: {}, budget: {projects: []}, approval: {lists: {}}},
    team: {}, homeRes: {day: '20261230', items: []}, hidden: {}, plan: {},
  };
  const ctx = {
    S, R: {...hm, kstNow: () => ({date: '2026-12-30', hh: 10, mm: 0, y: 2026})},
    store: {get: (k, d) => (mem.has(k) ? mem.get(k) : d), set: (k, v) => mem.set(k, v)},
    esc: s => String(s ?? ''), $: () => null, root: {addEventListener() {}, activeElement: null, querySelectorAll: () => []},
    mineVisible: () => [], visibleActions: () => [], isMine: () => true, stateOf: () => 'todo',
    mailSnapshot: () => ({unread: 0}), fmtDays: n => n + '일', today: () => '2026-12-30', hhmm: () => '10:00',
    homeOff: id => (S.settings.homeHide || []).includes(id),
    homeMineFromApps: () => [], homeRailOff: () => 0, homeRailHtml: () => '<div>rail</div>',
    homeLiveHtml: () => '<section class="hm-live">live</section>',
    homeBudgetHtml: () => '<section class="hmx-budget">budget</section>',
    homeLeaveHtml: () => '<section class="hmx-leave">leave</section>',
    weatherHomeHtml: () => '<section class="hm-wx">wx</section>',
    outlookNewsHtml: () => '<section class="hm-news">news</section>',
    policyHomeHtml: () => '<section class="hm-policy">policy</section>',
    chatView: () => '<div>chat</div>',
    renderMain: () => { rerendered++; }, saveLocal: () => { savedLocal++; }, toast: m => toasts.push(m),
    clearTimeout() {}, setTimeout: () => 0,
    logError() {},
  };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.api={vHome,HOME_ACTS};', ctx);

  // 1) 기본 배치는 기존 구조(hm-custom 없음) 유지 + 머리말에 [화면 배치] 버튼
  const defHtml = ctx.api.vHome();
  assert.match(defHtml, /data-act="homeEditToggle"[^>]*>화면 배치</);
  assert.doesNotMatch(defHtml, /hm-custom/);

  // 2) 편집 모드 진입: 프리셋·열 비율·숨긴 위젯 복원 칩 표시
  ctx.api.HOME_ACTS.homeEditToggle();
  assert.equal(rerendered, 1);
  const editHtml = ctx.api.vHome();
  assert.match(editHtml, /class="hm-board"/);
  assert.doesNotMatch(editHtml, /hm3-grid|편집 완료/); // 실제 카드 대신 이름만 놓인 배치판, [완료]는 하나
  assert.match(editHtml, /data-act="homePreset" data-v="schedule"/);
  assert.match(editHtml, /data-act="homeRatio" data-v="equal"/);
  assert.match(editHtml, /data-act="homeWidgetShow" data-v="chat" aria-label="비서에게 묻기 보이기"/);
  assert.match(editHtml, /draggable="true"/);

  // 3) 위젯 영역 이동(weather → top) 및 열 비율 변경(equal) + 되돌리기
  ctx.api.HOME_ACTS.homePreset(null, 'schedule');
  assert.ok(mem.get('homeLayout').top.includes('today'));
  ctx.api.HOME_ACTS.homeRatio(null, 'wide-right');
  assert.equal(mem.get('homeLayout').ratio, 'wide-right');
  assert.match(ctx.api.vHome(), /hm-board-wide-right/);

  ctx.api.HOME_ACTS.homeLayoutUndo();
  assert.equal(mem.get('homeLayout').ratio, 'equal');

  // 4) 위젯 숨기기 / 복원 (필수 위젯 first는 숨길 수 없음)
  ctx.api.HOME_ACTS.homeWidgetHide(null, 'first');
  assert.ok(!S.settings.homeHide.includes('first'));
  ctx.api.HOME_ACTS.homeWidgetHide(null, 'news');
  assert.ok(S.settings.homeHide.includes('news'));
  ctx.api.HOME_ACTS.homeWidgetShow(null, 'news');
  assert.ok(!S.settings.homeHide.includes('news'));
  assert.ok(savedLocal >= 2);

  // 5) 프리셋 적용 후 기본으로 복원
  ctx.api.HOME_ACTS.homePreset(null, 'focus');
  assert.equal(mem.get('homeLayout').ratio, 'single');
  ctx.api.HOME_ACTS.homePreset(null, 'default');
  assert.equal(hm.homeLayoutIsDefault(mem.get('homeLayout')), true);
});

// renderMain 은 홈이 이미 있으면 homePartialRefresh 만 부른다. 배치를 바꾼 뒤에는 false 를 돌려 통째로 다시 그려야 한다(v1.282~v1.286 에서 편집 화면이 안 열리던 회귀).
test('홈 화면 배치 편집: 배치가 달라지면 부분 갱신을 거절해 통째로 다시 그린다', () => {
  const src = fs.readFileSync(new URL('../src/live/wc/home/home-view.js', import.meta.url), 'utf8');
  const mem = new Map(), S = {view: 'home', settings: {}};
  const el = {classList: {contains: () => true, add() {}}};
  const ctx = {
    S, R: {...hm}, store: {get: (k, d) => (mem.has(k) ? mem.get(k) : d), set: (k, v) => mem.set(k, v)},
    $: sel => (sel === '#hm' || sel === '#hmHead' ? el : null), root: {addEventListener() {}},
    renderMain() {}, saveLocal() {}, toast() {},
  };
  vm.createContext(ctx);
  vm.runInContext(src + `
    homeData = () => ({}); homeHeadHtml = () => ''; homeReplaceHtml = () => {}; homeInfoKick = () => {};
    this.api = {HOME_ACTS, homePartialRefresh, draw: () => { homeDrawn = homeLayoutSig(); }};`, ctx);
  const {api} = ctx;
  for (const [name, arg] of [['homeEditToggle'], ['homePreset', 'schedule'], ['homeRatio', 'wide-right'], ['homeWidgetHide', 'news'], ['homeWidgetShow', 'news'], ['homeLayoutUndo'], ['homePreset', 'default'], ['homeEditToggle']]) {
    api.draw();
    assert.equal(api.homePartialRefresh(), true, `${name} 전: 같은 배치는 부분 갱신`);
    api.HOME_ACTS[name](null, arg);
    assert.equal(api.homePartialRefresh(), false, `${name} 뒤: 다시 그려야 함`);
  }
});

test('방향키 한 칸(homeLayoutNudge): 숨긴 카드는 건너뛰고, 구역 끝에서는 이웃 구역으로 넘어간다', () => {
  const base = hm.homeLayoutClean(null);
  assert.deepEqual(hm.homeLayoutNudge(base, 'core', -1).left.slice(0, 2), ['core', 'first']);
  assert.deepEqual(hm.homeLayoutNudge(base, 'first', 1, ['core']).left.slice(0, 3), ['core', 'signals', 'first']);
  assert.ok(hm.homeLayoutNudge(base, 'first', -1).top.includes('first'));
  assert.equal(hm.homeLayoutNudge(base, 'today', -1).left.at(-1), 'today');
  assert.deepEqual(hm.homeLayoutNudge(base, 'live', -1), base);
});
