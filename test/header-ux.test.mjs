import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// v1.106.7 헤더 사용성: 메뉴 열림 상태·키보드·좁은 폭의 갱신 시각·말풍선. 소스 구조로 확인한다(실제 동작은 둘러보기에서 확인).
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const shell = wc('core/shell.js'), overlays = wc('core/overlays.js'), keys = wc('core/timers-keys.js'), views = wc('core/views.js');
const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8');

test('빠른 작업은 메뉴 단추임을 알리고, 중복된 더 보기 메뉴는 없다', () => {
  assert.match(shell, /data-act="menuNew"[^>]*aria-haspopup="menu" aria-expanded="false"/);
  assert.doesNotMatch(shell, /data-act="menuView"/);
  assert.match(overlays, /root\.querySelector\('header \[data-act=menuNew\]'\)\?\.setAttribute\('aria-expanded', 'true'\)/);
  assert.match(overlays, /root\.querySelectorAll\('header \[data-act=menuNew\]'\)\.forEach\(b => b\.setAttribute\('aria-expanded', 'false'\)\)/);
});

test('메뉴를 열면 첫 항목으로 초점이 가고, 글자 크기·화면 모드로 다시 열어도 누른 항목에 남는다', () => {
  assert.match(overlays, /items\.find\(e => keepAct && e\.dataset\.act === keepAct\) \|\| items\[0\]\)\?\.focus/);
  assert.match(overlays, /if \(!inMenu\) lastOverlayFocus = anchor \|\| root\.activeElement;/);
});

test('방향키·Home·End로 빠른 작업 메뉴 항목을 옮긴다(끝에서 처음으로 돈다)', () => {
  assert.match(keys, /\(S\.menuOpen === 'new' \|\| S\.menuOpen === 'fav'\) && \['ArrowDown', 'ArrowUp', 'Home', 'End'\]/);
  assert.match(keys, /\(i \+ \(e\.key === 'ArrowDown' \? 1 : -1\) \+ items\.length\) % items\.length/);
});

test('갱신 시각은 말풍선으로 시각과 지난 시간을 알리고, 좁은 폭에서도 숨기지 않고 아이콘으로 남긴다', () => {
  assert.match(views, /attrSet\(m, 'data-tip'/); assert.match(views, /R\.agoText\(age\)\} 자료입니다/);
  assert.match(shell, /id="meta" data-act="refresh" data-tip=/);
  assert.match(css, /@media\(max-width:1200px\)\{\.wc header \.stat\{display:inline-flex;/);
  assert.match(css, /\.wc header :is\(\.stat,\.hb\)\[data-tip\]:is\(:hover,:focus-visible\)::after/);
});

test('돌아가기 단추는 말풍선과 이름을 가진다', () => {
  assert.match(shell, /data-act="close" aria-label="그룹웨어로 돌아가기" data-tip=/);
});

test('AI 지시는 빠른 작업 메뉴에서 열고, 메뉴 제거로 명령 찾기도 함께 제거한다', () => {
  assert.doesNotMatch(shell, /data-act="openCmd"/);
  assert.match(overlays, /aria-label="빠른 작업">\$\{allowed\('aiConsole'\) \? action\('openCmd','AI에게 말로 맡기기'[^\n]*<div class="new-section">근태 및 예약/);
  assert.doesNotMatch(overlays, /data-act="openPalette"/);
});
