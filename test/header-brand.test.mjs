import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.110.0 머리줄 브랜드: 재단 이름이 접은 메뉴에서도 보이고, 올리면 둘째 줄이 바뀌며, 본문을 내리면 머리줄에 그림자가 생긴다.
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const shell = wc('core/shell.js'), views = wc('core/views.js'), events = wc('core/events.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('로고 옆에 BWYF와 둘째 줄(GW 비서 → 처음 화면으로)이 있고, 소속 기관명으로 덮어쓰지 않는다', () => {
  assert.match(shell, /<span class="brand-name"><b id="orgName">BWYF<\/b><small><span class="bn-a">GW 비서<\/span><span class="bn-b">처음 화면으로 · H<\/span><\/small><\/span>/);
  assert.match(shell, /class="home" data-act="home" aria-label="GW 비서 처음 화면 \(H\)"/);
  assert.doesNotMatch(views, /#orgName/);
});

test('접은 메뉴와 좁은 창에서도 GW 비서 이름을 표시한다', () => {
  assert.doesNotMatch(css, /#wc\.navmini header \.brand-name\{display:none\}/);
  assert.match(css, /#wc header \.home \.brand-name\{display:grid;/);
  assert.match(css, /@media\(max-width:900px\)\{#wc header \.home\{padding:0 6px\}#wc header \.home \.brand-name b\{display:none\}\}/);
  assert.doesNotMatch(shell, /class="home" data-act="home"[^>]*><span class="logo">/);
  assert.match(css, /#wc header \.home:is\(:hover,:focus-visible\) \.bn-b\{transform:none;opacity:1\}/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{#wc header \.home :is\(\.bn-a,\.bn-b\)\{transition:none\}/);
});

test('머리줄은 바탕과 이어져 그림자가 없고 본문만 둥근 면이며, 검색칸에 초점이 가면 고리가 생긴다', () => {
  assert.match(events, /root\.addEventListener\('scroll', e => \{ const m = e\.target; if \(!m \|\| m\.id !== 'main'\) return;/);
  assert.doesNotMatch(css, /header\.scrolled\{/);
  assert.match(css, /#wc>header\{background:transparent;border:0\}/);
  assert.match(css, /#wc>#main\{background:var\(--card\);border-radius:var\(--r-page\)/);
  assert.match(css, /#wc header \.srch:focus-within\{box-shadow:0 0 0 2px var\(--accent-soft\)/);
});
