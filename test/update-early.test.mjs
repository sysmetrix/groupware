// 새 버전 먼저 받는 PC: 배포 사이트가 대기 시각(holdUntil)을 알리면 켠 PC만 바로 바꾸고, 나머지는 그 뒤에 저절로 바꾼다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto, createHash} from 'node:crypto';
import * as R from '../src/live/governance-model.mjs';
import {SETX_KEYS} from '../src/live/settings-transfer.mjs';
import {parseEarlyHours, stampMeta} from '../scripts/withdraw.mjs';
import {LS_SRC} from './lib/storage.mjs';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const gov = read('src/live/wc/safety/governance.js');
const cut = (a, b) => { const i = gov.indexOf(a), j = gov.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return gov.slice(i, j); };
const H = 3600e3, NOW = Date.parse('2026-12-28T01:00:00Z'), OLD = '1.230.0', NEW = '1.231.0';

test('대기 판정: 먼저 받는 PC, 지난 시각, 터무니없이 먼 시각, 거둬들인 버전을 쓰는 PC는 기다리지 않는다', () => {
  const hold = (info, early = false, version = OLD, latest = NEW) => R.updateHold(version, latest, info, early, NOW);
  assert.equal(hold({holdUntil: NOW + H}), NOW + H);
  assert.equal(hold({holdUntil: NOW + H}, true), 0);
  assert.equal(hold({holdUntil: NOW - 1}), 0);
  assert.equal(hold({holdUntil: NOW + 73 * H}), 0);
  for (const bad of [undefined, null, '9999999999999', NaN, Infinity]) assert.equal(hold({holdUntil: bad}), 0);
  assert.equal(hold({holdUntil: NOW + H, withdrawn: [OLD]}), 0, '문제 버전을 쓰는 PC는 고친 버전을 바로 받는다');
  assert.equal(hold({holdUntil: NOW + H, withdrawn: [NEW]}, false, NEW, OLD), 0, '돌아가는 길은 기다리지 않는다');
});

function pc({early = false, holdUntil, withdrawn, open = false} = {}) {
  const body = `/*! BWYF groupware live bundle v${NEW} */`, sha = createHash('sha256').update(body).digest('hex'), e = {ran: [], downloads: 0, now: NOW};
  let saved = null;
  class D extends Date { static now() { return e.now; } }
  const c = {VERSION: OLD, R: {...R, updateHold: (a, b, i, y) => R.updateHold(a, b, i, y, e.now)}, POLICY: {}, S: {open, settings: {updateEarly: early}, pane: {}}, Date: D, allowed: () => true, leavePane: () => true, renderNav() {}, toast() {}, logError: (w, m) => assert.fail(w + m), $: () => null, root: null,
    store: {get: (k, d) => (k === 'updateInfo' && saved ? saved : d), set: (k, v) => { saved = v; }}, localStorage: {getItem: () => null, setItem: (k, v) => { e.kept = JSON.parse(v); }, removeItem() {}}, sessionStorage: {getItem: () => null, setItem() {}},
    document: {visibilityState: 'visible', addEventListener() {}, removeEventListener() {}}, crypto: webcrypto, TextEncoder, Uint8Array, Response, AbortController, setTimeout: (f, ms) => (ms === 3000 ? 0 : setTimeout(f, ms)), clearTimeout, setInterval() {}, clearInterval() {},
    fetch: async url => { if (url.endsWith('.js')) e.downloads++; return {ok: true, status: 200, json: async () => ({version: NEW, sha256: sha, file: `gw-live-${sha}.js`, ...(holdUntil ? {holdUntil} : {}), ...(withdrawn ? {withdrawn} : {})}), text: async () => body}; },
    window: {BWYFGW_EXT: 1, caches: {open: async () => ({keys: async () => [], put: async () => {}})}, BWYFGW_WC: {open() {}, mount() {}}}};
  const ctx = vm.createContext(c); ctx.eval = s => e.ran.push(s.match(/v(\d+\.\d+\.\d+)/)[1]);
  return Object.assign(e, vm.runInContext(`${LS_SRC}\n${cut('  // ---------- 업데이트 확인 ----------', '  // ---------- 데이터 관리')}\n;({autoUpdate, updateNow, updWait})`, ctx), {info: () => saved});
}

test('먼저 받는 PC만 바로 바꾸고, 나머지는 받아 두지도 않다가 시각이 지나면 바꾼다', async () => {
  const first = pc({early: true, holdUntil: NOW + 24 * H}); await first.autoUpdate(true); assert.deepEqual(first.ran, [NEW]);
  const rest = pc({holdUntil: NOW + 24 * H}); await rest.autoUpdate(true); await rest.autoUpdate();
  assert.deepEqual([rest.ran, rest.downloads, rest.kept], [[], 0, undefined], '확장 보관본에 두면 다음에 열 때 바뀌어 버린다');
  assert.equal(rest.updWait(rest.info()), NOW + 24 * H);
  rest.now += 24 * H + 1000; await rest.autoUpdate(); assert.deepEqual(rest.ran, [NEW]);
});
test('대기 시각이 없으면 지금처럼 모든 PC가 바로 바꾸고, 기다리는 중에도 [지금 바꾸기]는 된다', async () => {
  const all = pc(); await all.autoUpdate(true); assert.deepEqual(all.ran, [NEW]);
  const hand = pc({holdUntil: NOW + 24 * H, open: true}); await hand.updateNow(); assert.deepEqual(hand.ran, [NEW]);
  const bad = pc({holdUntil: NOW + 24 * H, withdrawn: [OLD]}); await bad.autoUpdate(true); assert.deepEqual(bad.ran, [NEW]);
});
test('배포 쪽: 시간을 비우면 표시가 없고, 잘못 적으면 멈추며, 커밋 시각부터 잰다', () => {
  assert.deepEqual([parseEarlyHours(undefined), parseEarlyHours('0'), parseEarlyHours(' 24 ')], [0, 0, 24]);
  for (const bad of ['73', '-1', '1.5', '하루']) assert.throws(() => parseEarlyHours(bad), /올바르지 않습니다/);
  assert.deepEqual(stampMeta({version: NEW}, [], 24, NOW), {version: NEW, holdUntil: NOW + 24 * H});
  assert.deepEqual(stampMeta({version: NEW}, [], 0, NOW), {version: NEW});
  assert.match(read('.github/workflows/pages.yml'), /GW_EARLY_HOURS: \$\{\{ vars\.GW_EARLY_HOURS \}\}/);
});
test('이 PC만의 설정이라 설정 옮기기에 담기지 않는다', () => {
  assert.ok(!SETX_KEYS.includes('updateEarly'));
  assert.match(read('src/live/wc/settings/report-settings.js'), /sw\('updateEarly', st\.updateEarly === true/);
});
