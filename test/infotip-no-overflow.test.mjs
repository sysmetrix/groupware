// v1.162.2 ⓘ 말풍선: 평소에는 자리를 차지하지 않아야 한다.
// visibility:hidden 인 말풍선도 스크롤 영역에 들어가, 좁은 화면(760px)의 근태 화면 본문에 빈 가로 스크롤이 260px 생겼다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
const rule = sel => { const i = css.indexOf(sel + '{'); assert.ok(i >= 0, sel + ' 규칙이 있어야 한다'); return css.slice(i, css.indexOf('}', i) + 1); };

test('말풍선 본체와 화살표는 평소 display:none 이고 visibility 로 숨기지 않는다', () => {
  for (const sel of ['.wc .infotip::after', '.wc .infotip::before']) {
    const r = rule(sel);
    assert.match(r, /display:none/, sel);
    assert.doesNotMatch(r, /visibility:hidden/, sel);
  }
});

test('마우스를 올리거나 키보드 초점을 주면 보이고 애니메이션으로 나타난다', () => {
  assert.match(css, /\.wc \.infotip:hover::after,\.wc \.infotip:focus-visible::after\{display:block;[^}]*animation:wc-tip-c/);
  assert.match(css, /\.wc \.infotip:hover::before,\.wc \.infotip:focus-visible::before\{display:block;[^}]*animation:wc-tip-f/);
  for (const k of ['wc-tip-c', 'wc-tip-s', 'wc-tip-f']) assert.match(css, new RegExp('@keyframes ' + k + '\\{'));
  assert.match(css, /animation-name:wc-tip-s/); // 왼쪽·오른쪽 고정형은 가운데 정렬 이동값을 쓰지 않는다
});

test('움직임 줄이기 설정에서는 말풍선 애니메이션을 끈다', () => {
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.wc \.infotip::after,\.wc \.infotip::before\{transition:none;animation:none!important\}/);
});
