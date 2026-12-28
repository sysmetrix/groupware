import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const wc = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const pane = wc('work/detail-pane.js'), shell = wc('core/shell.js');

test('처리 창은 문서 종류와 상관없이 열 때 크게 보기가 기본값이다', () => {
  assert.match(pane, /if \(previousMode !== mode && mode !== 'summary'\) S\.pane\.tall = true;/);
  assert.match(pane, /\n    S\.pane\.tall = true;\n    renderPane\(\);/);
  assert.doesNotMatch(pane, /MicroModuleCode=ea\|diKeyCode=\|UCAP001\/i\.test\(url\) \|\| S\.sel/);
});

// v1.271: 머리줄에서 19일 동안 한 번도 누르지 않아 계정 메뉴로 모았다(사용자 결정 2026-12-29).
test('자동화 작업 내역은 머리줄이 아니라 계정 메뉴에 있다', () => {
  assert.ok(!shell.includes('data-act="openHistory"'));
  assert.match(wc('core/overlays.js'), /li\('openHistory', '', 'hist', '자동화 작업 내역'/);
});
