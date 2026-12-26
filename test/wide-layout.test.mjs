import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

// v1.137 사용자 지적 '브라우저가 넓어지면 본문이 1280px에서 멈춰 오른쪽이 비고 끝까지 활용하지 못한다'.
test('넓은 화면: 본문 폭 제한이 화면 너비에 따라 넓어지고, 정책 동향은 제한 없이 채운다', () => {
  assert.match(css, /@container \(min-width:1400px\)\{\s*\.wc main>\*\{max-width:min\(100%,1760px\)\}/);
  assert.match(css, /\.wc main:has\(\.pol-modebar\)>\*\{max-width:none\}/);
  assert.match(css, /\.wc \.hm,\.wc \.hm\.desk\{max-width:min\(100%,1840px\)\}/);
});

test('넓은 화면: 인구 카드는 열을 늘려 나란히 놓고, 그래프와 표는 가로로 나눈다. 좁은 화면은 그대로 한 줄', () => {
  assert.match(css, /\.wc \.pol-popgrid\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(min\(600px,100%\),1fr\)\)/);
  assert.match(css, /\.wc \.pol-popbody\{display:block\}/);
  assert.match(css, /@container \(min-width:1500px\)\{[^@]*\.wc \.pol-popbody\{display:grid;grid-template-columns:minmax\(0,1\.2fr\) minmax\(0,1fr\)/);
  // 좁은 화면 규칙(1280px 제한)은 남아 있다
  assert.match(css, /main>\*\{max-width:1280px\}/);
});
