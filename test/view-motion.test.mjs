import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 화면 전환: 메뉴는 한 번에 짧게 나타나고, 달력은 넘긴 방향으로 움직이며, 키보드로 옮기면 움직이지 않는다.
const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const motion = read('wc/core/motion.js'), css = read('wc.css');

function world({off = false, pad = '44px'} = {}) {
  const keys = {}, moves = [], now = {t: 1000};
  const make = id => ({animate: f => { const a = {currentTime: 0, id, from: f[0].transform}; moves.push(a); return a; }});
  const dom = {el: make('처음')};
  const ctx = {document: {addEventListener: (n, f) => { keys[n] = f; }}, bootListenerOptions: () => ({}), motionOff: () => off, $: () => dom.el, getComputedStyle: () => ({paddingRight: pad}), performance: {now: () => now.t}};
  const src = motion.slice(motion.indexOf('  let motionByKey = false;'), motion.indexOf('  // 같은 화면을 다시 그리면'));
  return {...vm.runInNewContext(src + ';({motionSlide, motionStep})', ctx), keys, moves, now, dom, make};
}

test('달력은 넘긴 방향에서 들어오고, 움직이는 사이 다시 그려지면 그 자리부터 잇는다', () => {
  const w = world();
  w.motionSlide('#cal', 1); w.motionSlide('#cal', -3);
  assert.deepEqual(w.moves.map(m => m.from), ['translateX(20px)', 'translateX(-20px)']);
  w.now.t += 80; w.dom.el = w.make('다시 그림'); w.motionStep();
  assert.deepEqual([w.moves[2].id, w.moves[2].currentTime], ['다시 그림', 80]);
  const s = world({pad: '14px'}); s.motionSlide('#cal', 1); assert.equal(s.moves[0].from, 'translateX(14px)', '좁은 창에서는 여백 안에서만 움직인다');
  w.motionStep(); assert.equal(w.moves.length, 3, '같은 요소를 두 번 움직이지 않는다');
  w.now.t += 300; w.dom.el = w.make('늦게 온 자료'); w.motionStep(); assert.equal(w.moves.length, 3, '끝난 뒤 온 자료에는 움직이지 않는다');
});

test('키보드로 넘기거나 제자리면 움직이지 않고, 다시 마우스를 쓰면 움직인다', () => {
  const w = world();
  w.keys.keydown(); w.motionSlide('#cal', 1); assert.equal(w.moves.length, 0);
  const k = world(); k.motionSlide('#cal', 1); k.keys.keydown(); k.motionSlide('#cal', 1); k.dom.el = k.make('키보드로 넘긴 달'); k.motionStep();
  assert.equal(k.moves.length, 1, '마우스로 넘긴 움직임이 키보드로 넘긴 달에 이어지지 않는다');
  w.keys.pointerdown(); w.motionSlide('#cal', 0); assert.equal(w.moves.length, 0);
  w.motionSlide('#cal', 1); assert.equal(w.moves.length, 1);
  const r = world({off: true}); r.motionSlide('#cal', 1); assert.equal(r.moves.length, 0, '움직임 줄이기');
});

test('메뉴 전환은 0.16초에 한 번에 나타나고 줄이 차례로 떠오르지 않는다', () => {
  assert.match(css, /\.wc\.m-view main>\*\{animation:viewIn \.16s ease-out both\}@keyframes viewIn\{from\{opacity:0\}\}/);
  assert.doesNotMatch(css, /\.m-view main \.row/);
});

test('메뉴 전환은 화면 갱신을 기다리지 않고 본문을 바꾼 순간에 한 번만 붙는다', () => {
  const src = motion.slice(motion.indexOf("  let motionShown = '';"), motion.indexOf('  function motionSync()'));
  assert.ok(src.length > 100); assert.doesNotMatch(src, /requestAnimationFrame|motionQueue/);
  assert.match(motion, /new MutationObserver\(records => \{ motionSettle\(records\); motionEnter\(records\); \}\)/);
  const body = {}, main = {contains: t => t === main || t === body}, calls = [];
  const c = vm.createContext({S: {open: true, view: 'home', a: {}}, $: () => main, motionByKey: false, off: false, motionFlag: n => calls.push('+' + n), wcEl: {classList: {remove: n => calls.push('-' + n)}}});
  vm.runInContext("const motionViewKey = () => S.view + '|' + (S.a ? 'data' : 'wait'), motionOff = () => off;" + src + ';this.enter = motionEnter;', c);
  const go = (view, target = main) => { calls.length = 0; c.S.view = view; c.enter([{target}]); return calls.join(); };
  assert.equal(go('calendar'), '+m-view'); assert.equal(go('calendar', body), '', '같은 화면을 다시 그리면 움직이지 않는다');
  assert.equal(go('today', {}), '', '메뉴 줄만 바뀐 때에는 아직 시작하지 않는다'); assert.equal(go('today'), '+m-view');
  c.motionByKey = true; assert.equal(go('attendance'), '-m-view', '키보드'); c.motionByKey = false; c.off = true; assert.equal(go('home'), '-m-view', '움직임 줄이기');
  c.off = false; c.S.open = false; assert.equal(go('calendar'), '', '닫혀 있을 때'); c.S.open = true; assert.equal(go('calendar'), '+m-view');
});
