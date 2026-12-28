// 눌러서 뜨는 창의 자리: 글자 크기(화면 배율)를 키워도 단추 곁, 화면 안에 놓인다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {zoomViewportUnits} from '../scripts/live-build.mjs';

const src = fs.readFileSync(new URL('../src/live/wc/core/overlays.js', import.meta.url), 'utf8').replace(/\r\n?/g, '\n');
const part = src.slice(src.indexOf('  function uiZoom()'), src.indexOf('  // ⓘ 말풍선은'));
// 1537×982 화면. rect()에는 .wc 안 px을 주고, getBoundingClientRect는 화면 px(배율 곱)을 돌려준다.
function setup(z, W = 1537, H = 982) {
  const rect = (l, t, w, h) => ({getBoundingClientRect: () => ({left: l * z, top: t * z, right: (l + w) * z, bottom: (t + h) * z, width: w * z, height: h * z}), getClientRects: () => [1]});
  const wcEl = {...rect(0, 0, W / z, H / z), currentCSSZoom: z};
  const ctx = vm.createContext({wcEl, window: {addEventListener() {}}, srchIsOpen: () => false, getComputedStyle: el => ({maxHeight: el.cap || 'none'})});
  vm.runInContext(part + '\nthis.uiPlace = uiPlace;', ctx);
  return {rect, place: ctx.uiPlace, W: W / z, H: H / z};
}
const px = v => parseFloat(v);

test('부서 선택 창: 배율 1.14에서도 오른쪽 끝 단추에 맞춰 화면 안에 놓인다', () => {
  const {rect, place, W, H} = setup(1.14);
  const pop = {style: {}, offsetWidth: 460, offsetHeight: 528, isConnected: true, cap: '540px'};
  place(pop, rect(1212, 407, 87, 28), {align: 'right'});
  assert.equal(px(pop.style.left), 1212 + 87 - 460);
  assert.ok(px(pop.style.left) + 460 <= W - 8);
  const height = px(pop.style.maxHeight);
  const top = pop.style.top === 'auto' ? H - px(pop.style.bottom) - height : px(pop.style.top);
  assert.ok(top >= 0 && top + height <= H + 1, '위아래도 화면 안');
});

test('화면 아래 단추의 메뉴는 위로 뒤집고, 왼쪽·오른쪽 끝은 안으로 민다', () => {
  const {rect, place, W, H} = setup(1.28);
  const pop = {style: {}, offsetWidth: 320, offsetHeight: 300, isConnected: true};
  place(pop, rect(W - 40, H - 60, 30, 28), {align: 'left'});
  assert.equal(pop.style.top, 'auto');
  assert.ok(px(pop.style.bottom) >= 60);
  assert.ok(px(pop.style.left) + 320 <= W - 8);
  place(pop, rect(0, 10, 30, 28), {align: 'right'});
  assert.ok(px(pop.style.left) >= 8);
});

test('단추가 스크롤 밖에 있어도 창은 화면 안에 뜬다', () => {
  const {rect, place, H} = setup(1.28, 1100, 760);
  const pop = {style: {}, offsetWidth: 460, offsetHeight: 420, isConnected: true};
  place(pop, rect(300, H + 500, 80, 28), {align: 'right'});
  const height = px(pop.style.maxHeight), top = pop.style.top === 'auto' ? H - px(pop.style.bottom) - height : px(pop.style.top);
  assert.ok(top >= 0 && top + height <= H + 1, JSON.stringify(pop.style));
});

test('빌드는 vh·vw를 배율로 나눠 싣는다', () => {
  assert.equal(zoomViewportUnits('.a{max-height:90vh;width:min(760px,96vw)}'), '.a{max-height:calc(90vh/var(--vz,1));width:min(760px,calc(96vw/var(--vz,1)))}');
  assert.equal(zoomViewportUnits('.b{height:calc(100dvh - 84px);font-size:clamp(20px,1.8vw,26px)}'), '.b{height:calc(calc(100dvh/var(--vz,1)) - 84px);font-size:clamp(20px,calc(1.8vw/var(--vz,1)),26px)}');
});
