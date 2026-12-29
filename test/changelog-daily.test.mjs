// 업데이트 내역 창은 하루 한 번(v1.283)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {changelogPlan} from '../src/live/usage.mjs';
import {compareVersions} from '../src/live/governance-model.mjs';

test('하루에 여러 판이 나와도 창은 한 번이고, 미룬 판은 다음 날 함께 보인다', () => {
  const st = {seenVersion: '1.0.0'};
  assert.deepEqual(changelogPlan(st, '1.1.0', '2026-12-30'), {show: true, seen: true, from: '1.0.0'});
  Object.assign(st, {seenVersion: '1.1.0', newsDay: '2026-12-30'});
  assert.deepEqual(changelogPlan(st, '1.2.0', '2026-12-30'), {show: false, seen: false, from: '1.1.0'});
  assert.deepEqual(changelogPlan(st, '1.3.0', '2026-12-31'), {show: true, seen: true, from: '1.1.0'});
  assert.equal(changelogPlan(st, '1.1.0', '2026-12-31').show, false);
});
test('처음 쓰거나 이전 판으로 돌아왔으면 창을 띄우지 않는다', () => {
  for (const st of [{}, {seenVersion: '1.10.0'}]) assert.deepEqual(changelogPlan(st, '1.9.0', '2026-12-30'), {show: false, seen: true, from: ''});
});
test('자동으로 뜬 창은 지난번 뒤의 것을 위에 묶고, 본 것으로 적는다', () => {
  const src = fs.readFileSync(new URL('../src/live/wc/core/changelog.js', import.meta.url), 'utf8'), overlay = {innerHTML: ''}; let saved = 0;
  const S = {settings: {seenVersion: '1.0.0'}}, list = ['1.5.0', '1.4.0', '1.3.0', '1.2.0', '1.0.0'].map(v => ({v, date: '2026-12-30', title: '제목' + v, items: ['내용' + v]}));
  const ctx = {S, VERSION: '1.5.0', GW: {version: '1'}, R: {CHANGELOG: list, CHANGELOG_ALL: 5, compareVersions, usageDay: () => '2026-12-30'}, store: {get: () => null}, versionInfo: () => ({}), allowed: () => true, ic: () => '', esc: String, $: () => overlay, saveLocal: () => { saved++; }};
  vm.runInNewContext(src + "\nopenChangelog('1.0.0');", ctx);
  const h = overlay.innerHTML;
  assert.match(h, /바뀐 것 4건/); assert.ok(h.indexOf('제목1.2.0') < h.indexOf('이전 업데이트') && h.indexOf('이전 업데이트') < h.indexOf('제목1.0.0'));
  assert.doesNotMatch(h, /<details[^>]* open/, '네 개가 넘으면 제목만'); assert.deepEqual([S.settings.seenVersion, S.settings.newsDay, saved], ['1.5.0', '2026-12-30', 1]);
  vm.runInNewContext(src + '\nopenChangelog();', ctx);
  assert.doesNotMatch(overlay.innerHTML, /지난번 확인 뒤/); assert.match(overlay.innerHTML, / open>/);
});
