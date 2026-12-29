// 사이드바 기본 펼침 + 위로 접기 + 노션 스타일 호버 플로팅 드로어 검증(v1.277).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rd = f => fs.readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');
const storage = rd('wc/core/storage.js');
const shell = rd('wc/core/shell.js');
const views = rd('wc/core/views.js');
const overlays = rd('wc/core/overlays.js');
const css = rd('wc.css');

test('사이드바 기본값은 펴져 있으며(navMini: false) 기존 기본값 사용자를 한 번 펼침으로 전환한다', () => {
  assert.match(storage, /const DEFAULT_SETTINGS = \{[^\n]*navMini:\s*false/);
  assert.match(storage, /if \(!raw\.navOpenDefV1\)/);
});

test('접힘(navmini) 시 데스크톱에서 본문 폭을 넓히고(0px) 위로 접히며 호버(nav-peek)로 풀 메뉴가 뜬다', () => {
  assert.match(shell, /<div id="navEdge" class="nav-edge" aria-hidden="true"><\/div>/);
  assert.match(shell, /wcEl\.classList\.remove\('nav-peek'\)/);
  assert.match(shell, /wcEl\.dataset\.navMute = '1'/);
  assert.match(views, /const canPeek = \(\) => wcEl\.classList\.contains\('navmini'\) && window\.innerWidth > 900;/);
  assert.match(views, /edge\.addEventListener\('pointerenter'/);
  assert.match(views, /tg\.addEventListener\('pointerenter'/);
  assert.match(views, /nv\.addEventListener\('pointerenter'/);
  assert.match(views, /wcEl\.classList\.toggle\('nav-peek', on\)/);
  assert.match(overlays, /wcEl\.classList\.contains\('navmini'\) && !wcEl\.classList\.contains\('nav-peek'\)/);

  assert.match(css, /@media \(min-width:901px\)\{\s*#wc\.navmini\{--navW:0px\}/);
  assert.match(css, /#wc\.navmini>#main\{grid-column:2\}/);
  assert.match(css, /#wc\.navmini>\.nav-edge\{display:block;position:fixed;top:52px;left:0;bottom:0;width:16px;z-index:25\}/);
  assert.match(css, /#wc\.navmini>#nav\{[^}]*transform:translateY\(-14px\) scaleY\(\.95\);transform-origin:top left;opacity:0;visibility:hidden;pointer-events:none/);
  assert.match(css, /#wc\.navmini\.nav-peek>#nav\{transform:translateY\(0\) scaleY\(1\);opacity:1;visibility:visible;pointer-events:auto\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{#wc\.navmini>#nav\{transition:none;transform:none\}\}/);
});
