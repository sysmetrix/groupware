import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 붙박이 옆 칸(일정 하루, 게시판 목록 등)의 높이를 정하는 sideFit 만 떼어 돌린다.
const src = readFileSync(new URL('../src/live/wc/core/views.js', import.meta.url), 'utf8').replace(/\r/g, '');
const code = src.slice(src.indexOf('  const SIDE_PANES ='), src.indexOf('  let sideSize = null;'));
function fit({leftTop, leftHeight, sticky = true, mainBottom = 982}) {
  const left = {getBoundingClientRect: () => ({top: leftTop, bottom: leftTop + leftHeight})}, pane = {style: {minHeight: '', maxHeight: ''}, parentElement: {}}; pane.parentElement.children = [pane, left]; // 게시판처럼 옆 칸이 앞에 있어도 본 칸을 잰다
  const main = {getBoundingClientRect: () => ({top: 52, bottom: mainBottom}), querySelectorAll: () => [pane]};
  const ctx = {$: () => main, uiZoom: () => 1, getComputedStyle: el => (el === main ? {paddingTop: '30px'} : {position: sticky ? 'sticky' : 'static', top: '12px'}), Math, parseFloat};
  vm.runInNewContext(code + '\nsideFit();', ctx);
  return pane.style.maxHeight;
}

test('옆 칸: 맨 위에서는 화면 아래 끝까지만, 내려가면 화면 높이까지 늘고, 왼쪽이 짧으면 왼쪽 높이에 맞춘다', () => {
  assert.equal(fit({leftTop: 333, leftHeight: 1400}), '637px');
  assert.equal(fit({leftTop: -500, leftHeight: 1800}), '876px', '내려간 뒤에는 붙은 자리(94)부터 아래 끝까지');
  assert.equal(fit({leftTop: -600, leftHeight: 1207}), '513px', '왼쪽 끝이 화면 안이면 끝을 맞춘다');
  assert.equal(fit({leftTop: 180, leftHeight: 205}), '320px', '왼쪽이 아주 짧아도 목록은 쓸 수 있게');
  assert.equal(fit({leftTop: 333, leftHeight: 1400, sticky: false}), '', '한 칸으로 쌓인 좁은 창은 손대지 않는다');
});
