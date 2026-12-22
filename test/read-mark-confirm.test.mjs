// 안 읽은 문서·메일을 열 때의 읽음 확인: 기본은 묻고, 설정에서 끄면 묻지 않는다(v1.50 UI 패턴 점검 2번).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {SETX_SECTIONS} from '../src/live/settings-transfer.mjs';

const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const pane = read('work/detail-pane.js');
const pick = (src, name) => { const i = src.indexOf(`function ${name}(`); let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } throw new Error(name); };

test('readMarkOk asks by default and skips the question when turned off', () => {
  const asked = [];
  const ctx = {S: {settings: {}}, confirm: m => { asked.push(m); return false; }};
  vm.createContext(ctx);
  vm.runInContext(pick(pane, 'readMarkOk') + '; globalThis.f = readMarkOk;', ctx);
  assert.equal(ctx.f('열까요?'), false);
  assert.equal(asked[0], '열까요?', '상세 설정을 열지 않은 사람에게는 보이지 않는 곳을 안내하지 않는다');
  ctx.settingsAdv = () => true; ctx.f('열까요?');
  assert.match(asked[1], /설정 > 업무·홈에서 끌 수 있습니다/);
  ctx.S.settings.readMarkConfirm = false;
  assert.equal(ctx.f('열까요?'), true);
  assert.equal(asked.length, 2);
});

test('every unread-open path goes through readMarkOk and the setting is saved and reset', () => {
  assert.doesNotMatch(pane, /confirm\('아직 (읽지 않은|열람하지 않은)/);
  assert.equal(pane.split("(typeof readMarkOk === 'function' ? readMarkOk : confirm)(").length - 1, 4); // 처리 창 1 + 메일 1 + 새 창 2(조각을 따로 떼어 시험해도 깨지지 않게 감쌈)
  const set = read('settings/report-settings.js');
  assert.match(set, /sw\('readMarkConfirm', st\.readMarkConfirm !== false/);
  assert.match(set, /const allowed = \[[^\]]*'readMarkConfirm'/);
  assert.ok(SETX_SECTIONS.work.includes('readMarkConfirm'));
});
