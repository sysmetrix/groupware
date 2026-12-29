// 사이드바 3모드(기본 펼침 · 작게 접기 72px · 위로 접기/노션 호버 드로어) 검증(v1.277).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rd = f => fs.readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');
const storage = rd('wc/core/storage.js');
const home = rd('wc/home/home-view.js');
const shell = rd('wc/core/shell.js');
const views = rd('wc/core/views.js');
const overlays = rd('wc/core/overlays.js');
const css = rd('wc.css');

test('사이드바 기본값은 펴져 있으며(navMode: open, navMini: false) 3모드 전환·순환을 지원한다', () => {
  assert.match(storage, /const DEFAULT_SETTINGS = \{[^\n]*navMini:\s*false,\s*navMode:\s*'open'/);
  assert.match(storage, /if \(!raw\.navOpenDefV1\)/);
  assert.match(home, /HOME_ACTS\.navMini = \(_el, v\) =>/);
  assert.match(home, /cur === 'open' \? 'mini' : cur === 'mini' \? 'hide' : 'open'/);
  assert.match(views, /class="nav-modes"/);
  assert.match(overlays, /왼쪽 메뉴 고정으로 펴기/);
  assert.match(overlays, /왼쪽 메뉴 작게 접기/);
  assert.match(overlays, /왼쪽 메뉴 위로 접기/);
});

test('작게 접기(navmini 72px)와 위로 접기(navhide 0px + 노션 호버 nav-peek)가 독립 클래스로 모두 동작한다', () => {
  assert.match(shell, /<div id="navEdge" class="nav-edge" aria-hidden="true"><\/div>/);
  assert.match(shell, /wcEl\.classList\.toggle\('navmini', isMini\)/);
  assert.match(shell, /wcEl\.classList\.toggle\('navhide', isHide\)/);
  assert.match(shell, /wcEl\.dataset\.navMute = '1'/);
  assert.match(views, /const canPeek = \(\) => wcEl\.classList\.contains\('navhide'\) && window\.innerWidth > 900;/);
  assert.match(views, /edge\.addEventListener\('pointerenter'/);
  assert.match(views, /tg\.addEventListener\('pointerenter'/);
  assert.match(views, /nv\.addEventListener\('pointerenter'/);
  assert.match(overlays, /wcEl\.classList\.contains\('navhide'\) && !wcEl\.classList\.contains\('nav-peek'\)/);

  assert.match(css, /#wc\.navmini\{--navW:72px\}/);
  assert.match(css, /@media \(min-width:901px\)\{\s*#wc\.navhide\{--navW:0px\}/);
  assert.match(css, /#wc\.navhide>#main\{grid-column:2\}/);
  assert.match(css, /#wc\.navhide>\.nav-edge\{display:block;position:fixed;top:52px;left:0;bottom:0;width:16px;z-index:25\}/);
  assert.match(css, /#wc\.navhide>#nav\{[^}]*transform:translateY\(-14px\) scaleY\(\.95\);transform-origin:top left;opacity:0;visibility:hidden;pointer-events:none/);
  assert.match(css, /#wc\.navhide\.nav-peek>#nav\{transform:translateY\(0\) scaleY\(1\);opacity:1;visibility:visible;pointer-events:auto\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{#wc\.navhide>#nav\{transition:none;transform:none\}\}/);
});
