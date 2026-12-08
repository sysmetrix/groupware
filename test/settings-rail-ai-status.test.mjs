import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rd = p => fs.readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');

test('설정 왼쪽 메뉴의 AI 상태는 AI 연결 줄과 같은 판정을 쓰고, 확장 답이 늦게 오면 다시 그려진다', () => {
  const set = rd('settings/report-settings.js'), ai = rd('chat/ai.js');
  assert.match(set, /const aiOn = typeof chatMode === 'function' \? !!chatMode\(\)\.ready/);
  assert.match(set, /function settingsRailPaint\(\)/);
  assert.match(ai, /function aiStatusPaint\(\)[^\n]*settingsRailPaint\(\)/);
  assert.match(set, /function settingsSecBars\(\) \{\s*settingsRailPaint\(\);/);
});