import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// v1.78.1: 자동 새로고침·탭 복귀·창 크기 변경 때 같은 내용을 다시 그려 홈이 깜빡이던 문제.
const src = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const shell = src('wc/core/shell.js');
const homeView = src('wc/home/home-view.js');
const views = src('wc/core/views.js');
const css = src('wc.css');

const fakeEl = () => {
  let html = '', writes = 0;
  return {
    get innerHTML() { return html; },
    set innerHTML(v) { html = v; writes++; },
    get writes() { return writes; },
    contains: () => false,
    querySelectorAll: () => [],
  };
};
const slice = (s, from, to) => { const a = s.indexOf(from); const b = s.indexOf(to, a + from.length); assert.ok(a >= 0 && b > a, from); return s.slice(a, b); };

function context() {
  const ctx = {root: {activeElement: null}, $: () => null, WeakMap};
  vm.createContext(ctx);
  vm.runInContext(slice(shell, 'const htmlLast = new WeakMap();', '// 값이 바뀐 것만 고친다') + '\nthis.htmlSet = htmlSet; this.htmlLast = htmlLast;', ctx);
  vm.runInContext(slice(homeView, 'function homeReplaceHtml(region, html) {', 'function homePartialRefresh()') + '\nthis.homeReplaceHtml = homeReplaceHtml;', ctx);
  return ctx;
}

test('htmlSet은 같은 내용이면 다시 쓰지 않고, 바뀌면 쓴다', () => {
  const {htmlSet} = context();
  const el = fakeEl();
  assert.equal(htmlSet(el, '<b>1</b>'), true);
  assert.equal(htmlSet(el, '<b>1</b>'), false);
  assert.equal(el.writes, 1);
  assert.equal(htmlSet(el, '<b>2</b>'), true);
  assert.equal(el.writes, 2);
  assert.equal(htmlSet(null, 'x'), false);
});

test('홈 부분 갱신은 바뀌지 않은 영역을 다시 그리지 않는다', () => {
  const {homeReplaceHtml} = context();
  const region = fakeEl();
  homeReplaceHtml(region, '<section>오늘</section>');
  homeReplaceHtml(region, '<section>오늘</section>');
  homeReplaceHtml(region, '<section>오늘</section>');
  assert.equal(region.writes, 1);
  homeReplaceHtml(region, '<section>내일</section>');
  assert.equal(region.writes, 2);
});

test('메뉴·머리줄·알림띠는 같은 내용이면 다시 그리지 않는 경로를 쓴다', () => {
  assert.match(views, /if \(!htmlSet\(nav, navGroups/);
  assert.match(views, /htmlSet\(b, parts\.join\(''\)\)/);
  assert.match(views, /htmlSet\(m, S\.loading \?/);
  assert.doesNotMatch(views, /nav\.innerHTML\s*=/);
  assert.doesNotMatch(views, /\bm\.innerHTML\s*=/);
});

test('이미 그려진 홈을 고칠 때 막대 등장 연출을 다시 돌리지 않는다', () => {
  assert.match(homeView, /hm\.classList\.add\('hmx-still'\)/);
  assert.match(css, /\.wc \.hm\.hmx-still \.hmx-bar i\{animation:none\}/);
});

test('창 크기 변경은 한 화면 그리기에 한 번만 배치를 다시 맞춘다', () => {
  const tk = src('wc/core/timers-keys.js');
  assert.match(tk, /requestAnimationFrame\(\(\) => \{ lookRaf = 0; applyLook\(\); keepPaneContext\(\); (?:if \(typeof homeRailFit === 'function'\) homeRailFit\(\$\('#hmRailBox'\)\); )?\}\)/);
});

test('자동 새로고침 동안에는 머리줄 로딩 띠를 돌리지 않는다', () => {
  const data = src('wc/core/data.js'), motion = src('wc/core/motion.js');
  assert.match(data, /refreshQuiet = !!silent;/);
  assert.match(data, /finally \{ S\.loading = false; refreshQuiet = false; \}/);
  assert.match(motion, /!\(typeof refreshQuiet === 'boolean' && refreshQuiet\)/);
});
