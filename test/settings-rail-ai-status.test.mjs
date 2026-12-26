import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rd = p => fs.readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');

test('설정 왼쪽 메뉴는 구역 이름만 보이고 요약 설명줄(small)을 두지 않는다', () => {
  const set = rd('settings/report-settings.js');
  const rail = set.match(/return `\$\{panes\.map\([\s\S]*?\.join\(''\)/)[0];
  assert.doesNotMatch(rail, /<small>/, '메뉴 항목에 설명줄이 없다');
  assert.match(rail, /class="set-nl-t"/);
  assert.match(set, /function settingsRailPaint\(\)/, '메뉴를 다시 그리는 함수는 남긴다');
});