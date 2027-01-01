// v1.293.1: 실제 그룹웨어의 어두운 화면·좁은 창·팝업에서 찾은 문제가 되살아나지 않는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('여러 줄로 접히는 묶음은 알약이 아니라 패널 곡선이다', () => {
  assert.match(css, /#wc \.seg\{border-radius:var\(--r\)/);
  assert.match(css, /#wc \.att-choices\{border-radius:var\(--r\)\}/);
});

test('본문 위에 붙는 줄은 본문 여백(--mpt)을 따라 붙는다', () => {
  // 창 안에서 창 여백에 맞춰 붙는 할 일 창 머리줄(.td-ed-h)만 고정값을 쓴다
  const fixed = [...css.matchAll(/([^{}]*)\{[^}]*position:sticky;top:-\d+px/g)].map(m => m[1].trim());
  assert.deepEqual(fixed, ['.wc .td-ed-h']);
  for (const c of ['pol-idx', 'pol-modebar']) assert.ok(css.includes(`.${c}{position:sticky;top:calc(-1 * var(--mpt,30px))`), c);
});

test('여러 건 처리 줄은 감싼 상자가 붙어 목록을 내려도 보인다', () => {
  assert.ok(css.includes('#batch,#tdBatch{position:sticky;top:calc(-1 * var(--mpt,20px) + 8px);z-index:3}'));
  assert.doesNotMatch(css, /[}\n]\.batch\{[^}]*position:/);
});

test('직접 정한 홈 배치는 두 줄로 나뉘는 폭(760px)보다 좁을 때만 한 줄이 된다', () => {
  assert.match(css, /@container \(max-width:759\.98px\)\{\.wc \.hm-custom-grid\{grid-template-columns:minmax\(0,1fr\)!important/);
});

test('어두운 화면의 떠 있는 창은 테두리 고리로 뒤 화면과 갈린다', () => {
  const ring = /\.wc\.dark\{[\s\S]*?--sh2:[^;]*0 0 0 1px rgba\(255,255,255,([.\d]+)\)/.exec(css);
  assert.ok(Number(ring[1]) >= .14);
});

test('체크박스는 하나만 고르는 단추처럼 둥글지 않다', () => {
  assert.match(css, /\ninput\[type=checkbox\]\{[^}]*width:16px[^}]*border-radius:4px/);
});

test('붙임 종류 표시는 흰 글자가 읽힌다(4.5 이상)', () => {
  const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const exts = [...css.matchAll(/--ext-([a-z]+):(#[0-9a-f]{6})/g)];
  assert.ok(exts.length >= 7);
  for (const [, name, hex] of exts) assert.ok(1.05 / (lum(hex) + .05) >= 4.5, name);
});

test('지급 건의·품의 표는 좁은 창에서 두 단으로 접히고 칸 이름이 남는다', () => {
  const js = fs.readFileSync(new URL('../src/live/wc/drafting/payment-goods.js', import.meta.url), 'utf8');
  assert.equal([...js.matchAll(/<table class="dr-tbl/g)].length, 2);
  assert.equal([...js.matchAll(/<td data-l="\$\{n\}">/g)].length, 2);
  assert.match(css, /#wc \.dr-tbl tr:not\(:first-child,\[hidden\]\)\{display:grid/, '숨긴 줄은 숨긴 채로 둔다');
  assert.match(css, /#wc \.dr-tbl td::before\{content:attr\(data-l\)/);
});
