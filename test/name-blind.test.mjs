// 홈의 이름 가리기: 이름이 있는 자리를 찾고, 켜기·끄기·실패를 사실대로 다룬다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createNameMask, nameFinder, namesInData} from '../src/live/chat-llm.mjs';

const read = p => fs.readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');
const cut = (s, m) => m.map(([a, n]) => s.slice(a, a + n));

test('이름의 자리를 원문 그대로 돌려주고, 다른 낱말 속 글자는 이름으로 보지 않는다', () => {
  const s = '오세린 확인 · 담당김하늘 · 이솔 연차 · 해이솔길 · 담당이솔 · 오세린 센터장', find = nameFinder(['김하늘', '이솔'], s);
  assert.deepEqual(cut(s, find(s)), ['오세린', '김하늘', '이솔', '이솔', '오세린']);
  assert.deepEqual(find('회의 3건'), []);
  assert.deepEqual(nameFinder([])('김하늘'), []);
});
test('자료의 사람 칸에서만 이름을 모은다', () => {
  const a = {drafter: '박서준', title: '김치찌개', self: null}; a.self = a;
  assert.deepEqual(namesInData({docs: [a], cal: {d: [{name: '최유나', emp: '1'}, {name: '상담실'}, {name: '이야기'}]}, mail: [{from: '알림'}, {from: '예시시청'}, {from: '한지우'}]}, null).sort(), ['박서준', '최유나', '한지우']);
  assert.deepEqual(namesInData([{drafter: '이솔'}, {who: '안내'}, {who: '전자결재'}, {who: '남궁하늘'}, {writer: '관리자'}]).sort(), ['남궁하늘', '이솔']);
});

function setup({roster = async () => createNameMask([])} = {}) {
  const log = [], cls = new Set(), saved = {};
  const ctx = vm.createContext({
    log, cls, saved, S: {view: 'home'}, HOME_ACTS: {}, currentKey: 'a', $: () => null, ic: () => '', R: {nameFinder, namesInData}, aiNameMask: roster,
    wcEl: {classList: {add: c => cls.add(c), remove: (...l) => l.forEach(c => cls.delete(c))}, querySelectorAll: () => [], addEventListener() {}},
    document: {createTreeWalker: () => ({nextNode: () => null})}, NodeFilter: {SHOW_TEXT: 4}, CSS: {highlights: new Map()}, Highlight: class extends Set {}, MutationObserver: class { observe() { log.push('observe'); } disconnect() {} takeRecords() {} },
    store: {get: (k, d) => saved[k] ?? d, set: (k, v) => { saved[k] = v; }}, toast: t => log.push(t), logError() {}, homeReplaceHtml() {}, homeHeadHtml: () => '', homeData: () => ({}),
  });
  ctx.window = ctx;
  vm.runInContext(read('home/name-blind.js') + '\nglobalThis.api = {NB, nameBlindBtn, nameBlindToggle, nameBlindKick};', ctx);
  return ctx;
}
const tick = () => new Promise(r => setTimeout(r, 0));

test('명단을 읽는 동안은 홈을 흐리게 두고, 읽은 뒤에 가림으로 바뀐다', async () => {
  const c = setup(); c.api.nameBlindToggle();
  assert.ok(c.cls.has('nb-wait')); assert.match(c.api.nameBlindBtn(), /가리는 중/);
  await tick();
  assert.ok(c.cls.has('nb-on') && !c.cls.has('nb-wait')); assert.match(c.api.nameBlindBtn(), /이름 보이기/); assert.equal(c.saved.nameBlind, true);
  c.api.nameBlindToggle();
  assert.equal(c.cls.size, 0); assert.equal(c.CSS.highlights.size, 0); assert.equal(c.saved.nameBlind, false);
});
test('명단을 읽지 못하면 가렸다고 하지 않고, 저절로 되풀이하지도 않는다', async () => {
  const c = setup({roster: async () => { throw new Error('x'); }}); c.api.nameBlindToggle(); await tick();
  assert.equal(c.api.NB.on, false); assert.equal(c.cls.size, 0); assert.match(c.log.at(-1), /가리지 못했습니다/);
  const n = c.log.length; c.api.nameBlindKick(); await tick(); assert.equal(c.log.length, n);
});
test('읽는 중에 끄면 늦게 온 명단이 다시 켜지 않는다', async () => {
  let done; const c = setup({roster: () => new Promise(r => { done = r; })});
  c.api.nameBlindToggle(); c.api.nameBlindToggle(); done(createNameMask([])); await tick();
  assert.equal(c.api.NB.on, false); assert.equal(c.cls.size, 0);
});
test('명단을 읽는 사이 계정이 바뀌면 앞 계정의 명단을 쓰지 않는다', async () => {
  const c = setup(); c.api.nameBlindToggle(); c.store.get = () => false; c.currentKey = 'b'; await tick();
  assert.equal(c.api.NB.on, false); assert.equal(c.cls.size, 0);
});
test('실패한 뒤 계정이 바뀌면 새 계정의 설정으로 다시 켠다', async () => {
  let ok = false; const c = setup({roster: async () => { if (!ok) throw new Error('x'); return createNameMask([]); }}); c.api.nameBlindToggle(); await tick();
  ok = true; c.currentKey = 'b'; c.api.nameBlindKick(); await tick(); assert.ok(c.cls.has('nb-on'));
});
test('켜 둔 것은 홈을 다시 열 때 이어진다', async () => {
  const c = setup(); c.saved.nameBlind = true; c.api.nameBlindKick(); await tick(); assert.ok(c.cls.has('nb-on'));
});

// 홈의 N 키: core/timers-keys.js를 그대로 불러 실제 누름으로 본다.
function keys(over = {}) {
  const log = [], doc = {}, noop = () => {};
  const S = {open: true, view: 'home', settings: {singleKeyShortcuts: true}, pane: {}, sel: null, focus: null, ...over};
  const ctx = vm.createContext({S, VIEWS: [], AUTO: {}, HOME_ACTS: {}, $: () => null, setInterval: noop, clearInterval: noop, navigator: {}, setTimeout,
    document: {addEventListener: (k, fn) => { doc[k] = fn; }}, root: {activeElement: null, addEventListener: noop, querySelectorAll: () => []}, window: {addEventListener: noop, innerWidth: 1400},
    nameBlindToggle: () => log.push('blind'), focusNext: () => log.push('next'), focusPrev: noop, selectedAction: () => null, homeKey: () => false});
  vm.runInContext(read('core/timers-keys.js'), ctx);
  return (e = {}, t = {tagName: 'DIV'}) => { log.length = 0; doc.keydown({key: 'n', code: 'KeyN', keyCode: 78, composedPath: () => [{getAttribute: () => null, closest: () => null, ...t}], preventDefault: noop, stopPropagation: noop, ...e}); return log.join(); };
}
test('N 하나로 가린다: 홈에서만, 조합 키·길게 누르기·글자 입력 중에는 듣지 않는다', () => {
  const press = keys();
  assert.equal(press(), 'blind');
  for (const e of [{altKey: true}, {ctrlKey: true}, {metaKey: true}, {shiftKey: true}, {repeat: true}, {isComposing: true}, {keyCode: 229}]) assert.equal(press(e), '', JSON.stringify(e));
  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) assert.equal(press({}, {tagName}), '', tagName);
  assert.equal(press({}, {tagName: 'DIV', isContentEditable: true}), '');
  assert.equal(keys({view: 'today'})(), '');
});
test('N은 창·메뉴가 떠 있거나 한 글자 단축키를 끄면 듣지 않고, 연속 처리에서는 그대로 다음 건이다', () => {
  for (const o of [{paletteOpen: true}, {helpOpen: true}, {menuOpen: 'bell'}, {sel: 'x'}, {pane: {url: 'u'}}, {settings: {singleKeyShortcuts: false}}]) assert.equal(keys(o)(), '', JSON.stringify(o));
  assert.equal(keys({focus: {}})(), 'next');
});
test('가리는 곳은 홈 본문과 홈에서 연 창뿐이다(머리줄·왼쪽 메뉴는 기다리는 동안에도 그대로)', () => {
  const css = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8'), wait = css.match(/\.wc\.nb-wait[^{]*\{/)[0];
  assert.match(read('home/name-blind.js'), /\[\$\('#main'\), \$\('#pane'\)\]/); assert.doesNotMatch(read('home/name-blind.js'), /wcEl\.querySelectorAll|observe\(wcEl/);
  assert.doesNotMatch(wait, /#acct|#gsearch|#srchPop|#overlay|header|nav/);
});
