import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('본문을 새로 그려 홈을 열면 하루 띠의 이름이 들어가는지 다시 잰다', () => {
  const s = readFileSync(new URL('../src/live/wc/core/views.js', import.meta.url), 'utf8');
  const fn = s.slice(s.indexOf('  function renderMain()'));
  const paint = fn.indexOf('el.innerHTML = fn();'), fit = fn.indexOf("if (S.view === 'home' && typeof homeRailFit === 'function') homeRailFit(el);");
  assert.ok(paint > 0 && fit > paint && fit < fn.indexOf('\n  }\n'));
});
