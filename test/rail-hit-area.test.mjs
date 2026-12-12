// v1.162.3 홈 하루 띠 막대: 보이는 높이는 16px 그대로, 누르는 영역은 24px(투명 테두리 4px씩)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');
const L = '.wc .dr2 .dr-lane:not(.dr-lane-m)';

test('내 일정·자원·부재 줄 높이는 24px 이고 막대는 줄 전체를 버튼으로 쓴다', () => {
  assert.ok(css.includes(`${L} .dr-track{height:24px}`));
  assert.match(css, /\.dr-b\{top:0;bottom:0;border:solid transparent;border-width:4px 0;border-radius:5px\/9px;background-clip:padding-box!important\}/);
});

test('호버·키보드 초점은 테두리를 3px 로 줄여 예전처럼 2px 커 보이게 한다', () => {
  assert.ok(css.includes(`${L} .dr-b:hover,${L} .dr-b:focus-visible{top:0;bottom:0;border-width:3px 0;border-radius:5px/8px}`));
});

test('회의 줄(dr-lane-m, 38px)은 건드리지 않는다', () => {
  assert.match(css, /\.wc \.dr2 \.dr-lane-m \.dr-track\{height:38px/);
});
