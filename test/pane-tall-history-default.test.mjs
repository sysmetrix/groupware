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

test('자동화 작업 내역은 사용자 카드 안이 아니라 머리줄 앞쪽에 바로 보인다', () => {
  const hist = shell.indexOf('data-act="openHistory"'), quick = shell.indexOf('data-act="menuNew"'), acct = shell.indexOf('id="acct"');
  assert.ok(hist > 0 && hist < quick && quick < acct);
});
