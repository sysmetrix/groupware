import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.106.7 헤더 사용성: 메뉴 열림 상태·키보드·좁은 폭의 갱신 시각·말풍선. 소스 구조로 확인한다(실제 동작은 둘러보기에서 확인).
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const shell = wc('core/shell.js'), overlays = wc('core/overlays.js'), keys = wc('core/timers-keys.js'), views = wc('core/views.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('새로 만들기·더 보기 단추는 메뉴 단추임을 알리고 열림 상태를 갖는다', () => {
  assert.match(shell, /data-act="menuNew"[^>]*aria-haspopup="menu" aria-expanded="false"/);
  assert.match(shell, /data-act="menuView"[^>]*aria-haspopup="menu" aria-expanded="false"/);
  assert.match(overlays, /header \[data-act=menuNew\]' : 'header \[data-act=menuView\]'\)\?\.setAttribute\('aria-expanded', 'true'\)/);
  assert.match(overlays, /header \[data-act=menuNew\], header \[data-act=menuView\]'\)\.forEach\(b => b\.setAttribute\('aria-expanded', 'false'\)\)/);
});

test('메뉴를 열면 첫 항목으로 초점이 가고, 글자 크기·화면 모드로 다시 열어도 누른 항목에 남는다', () => {
  assert.match(overlays, /items\.find\(e => keepAct && e\.dataset\.act === keepAct\) \|\| items\[0\]\)\?\.focus/);
  assert.match(overlays, /if \(!inMenu\) lastOverlayFocus = anchor \|\| root\.activeElement;/);
});

test('방향키·Home·End로 메뉴 항목을 옮긴다(끝에서 처음으로 돈다)', () => {
  assert.match(keys, /S\.menuOpen === 'new' \|\| S\.menuOpen === 'view'\) && \['ArrowDown', 'ArrowUp', 'Home', 'End'\]/);
  assert.match(keys, /\(i \+ \(e\.key === 'ArrowDown' \? 1 : -1\) \+ items\.length\) % items\.length/);
});

test('갱신 시각은 말풍선으로 시각과 지난 시간을 알리고, 좁은 폭에서도 숨기지 않고 아이콘으로 남긴다', () => {
  assert.match(views, /attrSet\(m, 'data-tip'/); assert.match(views, /분 지난 자료입니다/);
  assert.match(shell, /id="meta" data-act="refresh" data-tip=/);
  assert.match(css, /@media\(max-width:1200px\)\{\.wc header \.stat\{display:inline-flex;/);
  assert.match(css, /\.wc header :is\(\.stat,\.hb\)\[data-tip\]:is\(:hover,:focus-visible\)::after/);
});

test('좁은 폭에서도 AI 지시는 아이콘으로 남고, 돌아가기 단추는 말풍선과 이름을 가진다', () => {
  assert.match(css, /@media\(max-width:640px\)\{\.wc header \[data-act="openCmd"\]\{display:inline-flex;font-size:0/);
  assert.match(shell, /data-act="close" aria-label="그룹웨어로 돌아가기" data-tip=/);
  assert.match(shell, /data-act="openCmd" data-tip=[^>]*aria-label="AI 지시"/);
});

test('머리줄에 있는 AI 지시는 새로 만들기 메뉴에서 중복으로 빼고, 검색칸의 Ctrl K 표시가 숨는 폭을 위해 더 보기에 명령 찾기를 남긴다', () => {
  assert.doesNotMatch(overlays, /action\('openCmd'/);
  assert.match(overlays, /data-act="openPalette">\$\{ic\('search'\)\}명령 찾기 <span class="muted">Ctrl\+K/);
});
