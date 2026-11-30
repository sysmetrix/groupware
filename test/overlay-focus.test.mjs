import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('대화창은 열릴 때 초점을 창 안으로 옮기고 연 버튼을 기억해 닫을 때 돌려준다', () => {
  const src = fs.readFileSync(new URL('../src/live/wc/15-overlays-palette-help-menus.js', import.meta.url), 'utf8');
  assert.match(src, /new MutationObserver\([\s\S]*?lastOverlayFocus = root\.activeElement[\s\S]*?\[role=dialog\][\s\S]*?dlg\.focus\(/);
  assert.match(src, /function closeOverlay\(\)[\s\S]*?lastOverlayFocus\.focus\(\)/);
});
