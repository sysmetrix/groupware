import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('대화창은 열릴 때 초점을 창 안으로 옮기고 연 버튼을 기억해 닫을 때 돌려준다', () => {
  const src = fs.readFileSync(new URL('../src/live/wc/core/overlays.js', import.meta.url), 'utf8');
  assert.match(src, /new MutationObserver\([\s\S]*?lastOverlayFocus = root\.activeElement[\s\S]*?\[role=dialog\][\s\S]*?dlg\.focus\(/);
  assert.match(src, /function closeOverlay\(\)[\s\S]*?lastOverlayFocus = overlayReturn\(lastOverlayFocus\);[\s\S]*?lastOverlayFocus\.focus\(/);
});

test('창을 연 단추가 다시 그려졌으면 닫는 순간의 같은 단추로, 없으면 본문으로 초점을 돌린다', () => {
  const src = fs.readFileSync(new URL('../src/live/wc/core/overlays.js', import.meta.url), 'utf8');
  const fn = src.match(/function overlayReturn\(el\) \{[\s\S]*?\n {2}\}/)[0];
  const main = {id: 'main'}, btn = (act, v, isConnected = true) => ({isConnected, dataset: {act, v}});
  let now = [];
  const c = vm.createContext({root: {querySelectorAll: () => now}, $: () => main});
  vm.runInContext(fn + '; this.go = overlayReturn;', c);
  const old = btn('gcalNew', '20270103', false), other = btn('gcalNew', '20270104'), again = btn('gcalNew', '20270103');
  now = [other, again]; assert.equal(c.go(old), again);
  now = [other]; assert.equal(c.go(old), main, '다른 날의 단추로 보내지 않는다');
  assert.equal(c.go(other), other, '그대로 있는 단추는 바꾸지 않는다');
  assert.equal(c.go(null), null);
});
