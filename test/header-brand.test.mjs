import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.110.0 머리줄 브랜드: 재단 이름이 접은 메뉴에서도 보이고, 올리면 둘째 줄이 바뀌며, 본문을 내리면 머리줄에 그림자가 생긴다.
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const shell = wc('core/shell.js'), views = wc('core/views.js'), events = wc('core/events.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('로고 옆에 재단 이름과 둘째 줄(GW 비서 → 처음 화면으로)이 있고, 이름은 정책·소속 기관으로 채운다', () => {
  assert.match(shell, /<span class="brand-name"><b id="orgName">[^<]+<\/b><small><span class="bn-a">GW 비서<\/span><span class="bn-b">처음 화면으로 · H<\/span><\/small><\/span>/);
  assert.match(shell, /class="home" data-act="home" aria-label="GW 비서 처음 화면 \(H\)"/);
  assert.match(views, /POLICY\.orgName \|\| \(S\.raw && S\.raw\.principal && S\.raw\.principal\.compName\)/);
  assert.match(views, /on\.textContent = nm/);
});

test('접은 메뉴(navmini)에서도 이름을 숨기지 않고, 900px 이하에서만 로고만 남긴다', () => {
  assert.doesNotMatch(css, /#wc\.navmini header \.brand-name\{display:none\}/);
  assert.match(css, /#wc header \.home \.brand-name\{display:grid;/);
  assert.match(css, /@media\(max-width:900px\)\{#wc header \.home\{padding:0 6px\}#wc header \.home \.brand-name\{display:none\}\}/);
  assert.match(css, /#wc header \.home:is\(:hover,:focus-visible\) \.bn-b\{transform:none;opacity:1\}/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{#wc header \.home:hover \.logo\{transform:none\}/);
});

test('본문을 내리면 머리줄에 그림자가, 검색칸에 초점이 가면 고리가 생긴다', () => {
  assert.match(events, /root\.addEventListener\('scroll', e => \{ const m = e\.target; if \(!m \|\| m\.id !== 'main'\) return;/);
  assert.match(css, /#wc header\.scrolled\{box-shadow:/);
  assert.match(css, /#wc header \.srch:focus-within\{box-shadow:0 0 0 2px var\(--accent-soft\)/);
});
