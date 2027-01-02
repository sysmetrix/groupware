import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 완료한 줄이 빠지면 아래 줄이 올라오고, 저장하지 못해 줄이 남으면 움직이지 않는다.
const src = readFileSync(new URL('../src/live/wc/todo/hide-snooze-undo.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n').match(/ {2}function doneSlide\(row\) \{[\s\S]*?\n {2}\}/)[0];
function world() {
  const moved = [], row = (k, top) => ({tagName: 'DIV', dataset: {k}, querySelector: () => null, getBoundingClientRect: () => ({top}), animate: f => moved.push([k, f[0].transform])});
  let list = [row('a', 0), row('b', 50), row('c', 100)], fire = null, on = false;
  const main = {scrollTop: 0, querySelectorAll: () => list};
  const ctx = {S: {view: 'today'}, $: () => main, uiZoom: () => 1, setTimeout() {}, MutationObserver: class { constructor(f) { fire = () => { if (on) f(); }; } observe() { on = true; } disconnect() { on = false; } }};
  const slide = vm.runInNewContext(src + ';doneSlide', ctx);
  return {ctx, moved, slide, list: () => list, draw: l => { list = l; fire(); }, row};
}
test('줄이 실제로 빠진 순간에 아래 줄만 한 번 올라온다', () => {
  const w = world(); w.slide(w.list()[1]);
  w.draw([w.row('a', 0), w.row('b', 50), w.row('c', 100)]);
  assert.deepEqual(w.moved, [], '저장하는 동안 다시 그려져도 움직이지 않는다');
  w.draw([w.row('a', 0), w.row('c', 50)]);
  assert.deepEqual(w.moved, [['c', 'translateY(50px)']]);
  w.draw([w.row('c', 0)]); assert.equal(w.moved.length, 1, '그 뒤의 다시 그리기에는 움직이지 않는다');
});
test('처리가 끝난 뒤 거르기를 바꿔 줄이 빠진 것에는 움직이지 않는다', () => {
  const w = world(), stop = w.slide(w.list()[1]); stop();
  w.draw([w.row('a', 0), w.row('c', 50)]); assert.deepEqual(w.moved, []);
});
test('그 사이 다른 화면으로 옮겼으면 움직이지 않는다', () => {
  const w = world(); w.slide(w.list()[0]); w.ctx.S.view = 'home'; w.draw([w.row('c', 0)]);
  assert.deepEqual(w.moved, []);
});
