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
const keys = rd('wc/core/timers-keys.js');
const css = rd('wc.css');

test('사이드바 기본값은 작게 접고 기존 설정을 보존하며 3모드 전환과 [ 키를 지원한다', () => {
  assert.match(storage, /const DEFAULT_SETTINGS = \{[^\n]*navMini:\s*true,\s*navMode:\s*'mini'/);
  assert.match(storage, /includes\(raw\.navMode\)/);
  assert.match(home, /HOME_ACTS\.navMini = \(_el, v\) =>/);
  assert.match(home, /v === 'key' \? \(cur === 'mini' \? 'hide' : 'mini'\)/);
  assert.match(home, /cur === 'open' \? 'mini' : cur === 'mini' \? 'hide' : 'open'/);
  assert.match(keys, /BracketLeft' && window\.innerWidth > 900\) \{ HOME_ACTS\.navMini\(null, 'key'\);/);
  assert.match(views, /class="nav-modes"/);
  assert.match(views, /const NAV_MODE_IC = \{/);
  assert.match(css, /#wc \.nav-modes button\{[^}]*width:28px;height:28px/);
  assert.match(css, /#wc\.navmini nav a\{[^}]*min-height:48px/);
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
  assert.match(css, /#wc\.navhide>#nav\{[^}]*width:72px;[^}]*transform:translateY\(-14px\) scaleY\(\.95\);transform-origin:top left;opacity:0;visibility:hidden;pointer-events:none/);
  assert.match(css, /#wc\.navhide\.nav-peek>#nav\{transform:translateY\(0\) scaleY\(1\);opacity:1;visibility:visible;pointer-events:auto\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{#wc\.navhide>#nav\{transition:none;transform:none\}\}/);
});

test('데스크톱 호버 메뉴는 좁은 메뉴와 같은 항목·배지·단축키 스타일을 쓴다', () => {
  const mini = css.slice(css.indexOf('#wc.navmini nav{padding:8px 6px}'), css.indexOf('\n', css.indexOf('#wc.navmini nav .foot .navver b{white-space:nowrap}')));
  const hover = css.slice(css.indexOf('/* 호버 드로어는 본문 폭'));
  assert.match(hover, /@media \(min-width:901px\)/);
  assert.ok(mini.startsWith('#wc.navmini nav{'));
  assert.ok(hover.includes(mini.replaceAll('#wc.navmini', '#wc.navhide')));
  for (const selector of ['.nav-modes', '.nav-modes button.on', '.nav-modes .nve-go', 'nav a .hk']) {
    assert.ok(hover.includes('#wc.navhide ' + selector), selector);
  }
  assert.match(hover, /@media\(max-height:740px\)/);
  assert.match(views, /e\.pointerType === 'touch'/);
  assert.match(views, /S\.menuOpen === 'fav'/);
  assert.match(views, /e\.key === 'Escape' && here/);
});
