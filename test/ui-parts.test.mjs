// 화면 부품 하나로 모으기(v1.222): 구획 단추는 core/shell.js 의 segBar 하나로 그리고, 직접 쓴 곳은 더 늘지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {segBar} from './lib/ui.mjs';

const dir = new URL('../src/live/wc/', import.meta.url);
const read = f => fs.readFileSync(new URL(f, dir), 'utf8');
const css = fs.readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('segBar: 고른 것 하나만 켜지고, 건수와 이름을 이스케이프한다', () => {
  const h = segBar('출처', 'todoSrc', [['all', '전체', 3], ['x"', '<b>'], ['z', '셋', 0]], 'all');
  assert.match(h, /^<div class="seg" role="group" aria-label="출처">/);
  assert.match(h, /aria-pressed="true" class="on" data-act="todoSrc" data-v="all">전체<span class="c">3<\/span>/);
  assert.equal((h.match(/aria-pressed="true"/g) || []).length, 1);
  assert.doesNotMatch(h, /<b>|data-v="x""/); assert.match(h, /셋<span class="c">0</, '0건도 보인다');
  assert.match(segBar('', 'a', [['1', '가']], '1', {tabs: true}), /role="tablist"><button type="button" role="tab" aria-selected="true"/);
  assert.equal((segBar('', 'a', [['1', '가'], ['2', '나'], ['3', '다']], v => v !== '2').match(/class="on"/g) || []).length, 2, '여러 개를 켜는 단추');
});

test('구획 단추를 직접 쓴 곳은 지금보다 늘지 않는다', () => {
  // 남은 곳: 위쪽 화면 탭(core/views.js), 별도 묶음인 정책 동향, 색 점이나 입력칸과 섞인 몇 곳. 옮기면 숫자를 줄인다.
  const MAX = 33;
  const n = fs.readdirSync(dir, {recursive: true}).filter(f => f.endsWith('.js')).reduce((s, f) => s + (read(f.replace(/\\/g, '/')).match(/class="seg[ "]/g) || []).length, 0);
  assert.ok(n <= MAX, `class="seg"를 직접 쓴 곳 ${n}곳(한도 ${MAX}). segBar(이름, 동작, 항목, 고른 값)를 쓴다`);
});

test('누르는 영역은 24px 이상이고 단추 모서리는 한 값이다', () => {
  const tip = css.match(/\.wc \.infotip\{[^}]*\}/)[0];
  assert.match(tip, /width:24px;height:24px/);
  assert.match(css.match(/\.wc \.task-pick\{[^}]*\}/)[0], /min-width:28px;min-height:34px/);
  assert.match(css, /\.wc :is\(\.btn,\.ch-btn\)\{[^}]*border-radius:8px/);
});
