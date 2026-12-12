import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const lifecycle = readFileSync(new URL('../src/live/wc/core/lifecycle.js', import.meta.url), 'utf8');
const views = readFileSync(new URL('../src/live/wc/core/views.js', import.meta.url), 'utf8');
const searchBoard = readFileSync(new URL('../src/live/wc/work/search-board.js', import.meta.url), 'utf8');

function makeHarness(initialView = 'home') {
  const goCode = views.match(/const go = (?:\(v, opts\)|v) => \{[\s\S]+?\n  };\r?\n/)[0];
  const popCode = lifecycle.match(/let backArmed = false;[\s\S]+?const onPop = \(\) => \{[\s\S]+?\n  };\r?\n/)[0];
  let closed = 0, allowLeave = true;
  const S = {
    open: true,
    view: initialView,
    sel: null,
    focus: false,
    helpOpen: false,
    paletteOpen: false,
    menuOpen: '',
    pane: {url: '', previewBack: false, dirty: false, expanded: false, tall: false},
    multi: new Set(),
    settings: {},
  };
  const context = {
    S,
    VIEWS: [],
    root: {activeElement: null, querySelector: () => null},
    location: {href: 'https://gw.bwyf.or.kr/?gw-view=home#/'},
    history: {state: null, pushState() {}, replaceState() {}, back() {}},
    viewUrl: v => `https://gw.bwyf.or.kr/?gw-view=${v}#/`,
    viewAvailable: () => true,
    viewDefaults: () => {},
    leavePane: () => allowLeave,
    closeOverlay: () => {},
    returnFromOriginalScreen: () => {},
    stopFocus: () => {},
    render: () => {},
    $: () => null,
    navView: () => S.view,
    close: () => { closed++; S.open = false; },
  };
  vm.createContext(context);
  vm.runInContext(popCode + '\n' + goCode + '\nthis.go = go; this.armBack = armBack; this.onPop = onPop; this.pushViewHistory = pushViewHistory;', context);
  context.armBack();
  return {
    S,
    go: (...a) => context.go(...a),
    pop: () => context.onPop(),
    pushHistory: v => context.pushViewHistory(v),
    setAllowLeave: v => { allowLeave = v; },
    get closed() { return closed; },
  };
}

test('뒤로가기를 누르면 첫 화면이 아니라 직전 화면으로 차례대로 돌아간다', () => {
  const h = makeHarness('home');
  assert.equal(h.go('budget'), true);
  assert.equal(h.go('calendar'), true);
  assert.equal(h.go('mail'), true);
  assert.equal(h.S.view, 'mail');

  h.pop(); assert.equal(h.S.view, 'calendar');
  h.pop(); assert.equal(h.S.view, 'budget');
  h.pop(); assert.equal(h.S.view, 'home');
  assert.equal(h.closed, 0);

  h.pop(); assert.equal(h.closed, 1);
});

test('방문 이력이 없는 상태에서 홈이 아닌 화면이면 뒤로가기로 홈으로 이동한다', () => {
  const h = makeHarness('budget');
  h.pop(); assert.equal(h.S.view, 'home');
  assert.equal(h.closed, 0);
  h.pop(); assert.equal(h.closed, 1);
});

test('이탈이 취소되면 직전 화면 이력을 잃지 않고 다음 뒤로가기에서 복귀한다', () => {
  const h = makeHarness('home');
  assert.equal(h.go('budget'), true);
  assert.equal(h.go('mail'), true);
  h.setAllowLeave(false);

  h.pop(); assert.equal(h.S.view, 'mail');

  h.setAllowLeave(true);
  h.pop(); assert.equal(h.S.view, 'budget');
  h.pop(); assert.equal(h.S.view, 'home');
});

test('통합검색으로 바로 전환할 때도 직전 화면을 이력에 남긴다', () => {
  assert.match(searchBoard, /pushViewHistory\(S\.view\)/);
  const h = makeHarness('home');
  assert.equal(h.go('budget'), true);
  h.pushHistory(h.S.view);
  h.S.view = 'search';

  h.pop(); assert.equal(h.S.view, 'budget');
});
