// 운영자가 거둬들인 버전: 아직 안 바꾼 PC에는 퍼지지 않고, 이미 쓰는 PC는 배포 중인 직전 정상 버전으로 돌아간다.
// 실제 조각의 업데이트 구간을 통째로 돌리고 브라우저만 흉내 낸다. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash, webcrypto} from 'node:crypto';
import {MOUNT_JS} from '../scripts/live-build.mjs';
import {LS_SRC} from './lib/storage.mjs';
import * as R from '../src/live/governance-model.mjs';

const gov = fs.readFileSync(new URL('../src/live/wc/safety/governance.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = gov.indexOf(a), j = gov.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return gov.slice(i, j); };
const SRC = cut('  // ---------- 업데이트 확인 ----------', '  // ---------- 데이터 관리') + cut('  async function govUpdate', '  // ---------- 최초 사용 안내');
const sha = s => createHash('sha256').update(s).digest('hex');
const code = v => `/*! BWYF groupware live bundle v${v} */`;
const BASE = 'https://sysmetrix.github.io/groupware/', META = 'bwyfgw:wc:auto';
const GOOD = '1.229.0', BAD = '1.230.0';
const tick = () => new Promise(r => setTimeout(r, 5));
const plain = x => JSON.parse(JSON.stringify(x));

/** site: 배포 사이트가 알리는 것. {version, withdrawn, body(다른 내용을 줄 때)} 또는 null(접속 불가). tag: GitHub 릴리스. */
function pc({running = BAD, site, tag = '', auto = true, open = false, ext = true, info = null, stored, ss = new Map(), quota = false, policy = {}} = {}) {
  const e = {site, tag, ls: new Map(), cache: new Map(), ran: [], toasts: [], errors: [], urls: [], draft: false, asked: 0, intervals: [], buttons: []};
  const put = v => { e.cache.set('/bwyfgw-wc/' + sha(code(v)), 'x'); };
  if (stored) { put(stored); e.ls.set(META, JSON.stringify({sha256: sha(code(stored)), version: stored})); }
  let saved = info;
  const c = {
    VERSION: running, R, POLICY: policy, S: {open, view: 'work', settings: auto ? {} : {autoUpdate: false}, pane: {}},
    allowed: () => true, leavePane: () => true, renderNav() {}, renderHead() {}, openChangelog() {}, closeOverlay() {}, drawDiag() {}, toastHold() {},
    toast: m => e.toasts.push(m), logError: (w, m) => e.errors.push(`${w}: ${m}`), confirm: () => { e.asked++; return false; },
    todoUnsaved: () => e.draft, $: () => null,
    root: {querySelector: s => (s === '.toast' ? {insertAdjacentHTML: (_, h) => e.buttons.push(h)} : null)},
    store: {get: (k, d) => (k === 'updateInfo' && saved ? saved : d), set: (k, v) => { if (quota) return false; saved = v; }},
    localStorage: {getItem: k => e.ls.get(k) ?? null, setItem: (k, v) => e.ls.set(k, v), removeItem: k => e.ls.delete(k)},
    sessionStorage: {getItem: k => ss.get(k) ?? null, setItem: (k, v) => ss.set(k, v)},
    document: {visibilityState: 'visible', addEventListener() {}, removeEventListener() {}},
    crypto: webcrypto, TextEncoder, Uint8Array, Response, AbortController, setTimeout: (f, ms) => (ms === 3000 ? 0 : setTimeout(f, ms)), clearTimeout,
    setInterval: f => e.intervals.push(f), clearInterval() {},
    fetch: async url => {
      e.urls.push(url);
      const ok = x => ({ok: true, status: 200, json: async () => x, text: async () => x});
      if (url.startsWith('https://api.github.com')) { if (!e.tag) throw new TypeError('x'); return ok({tag_name: 'v' + e.tag, html_url: ''}); }
      if (!e.site) throw new TypeError('x');
      const body = e.site.body || code(e.site.version), h = e.site.sha || sha(body);
      return url === BASE + 'current.json' ? ok({version: e.site.version, sha256: h, file: `gw-live-${h}.js`, ...('withdrawn' in e.site ? {withdrawn: e.site.withdrawn} : {})}) : ok(body);
    },
  };
  const caches = {open: async () => ({keys: async () => [...e.cache.keys()], delete: async k => e.cache.delete(k), put: async (k, v) => { e.cache.set(k, v); }})};
  c.window = {BWYFGW_EXT: ext ? 1 : undefined, caches, BWYFGW_WC: {open() { e.ran.push('open'); }, mount() { e.ran.push('mount'); }}, alert() {}};
  const ctx = vm.createContext(c);
  ctx.eval = s => e.ran.push(s.match(/v(\d+\.\d+\.\d+)/)[1]);
  Object.assign(e, vm.runInContext(`${LS_SRC}\n${SRC}\n;({autoUpdate, autoUpdateApply, updateNow, checkUpdate, updateFetch, govUpdate})`, ctx));
  return Object.assign(e, {S: c.S, ss, info: () => saved, downloads: () => e.urls.filter(u => u.endsWith('.js')).length, ready: v => { c.S.updReady = {src: code(v), sha256: sha(code(v)), version: v}; put(v); }});
}
const pulled = {version: GOOD, withdrawn: [BAD]};

test('목록 정규화: X.Y.Z 꼴 문자열만, 겹침 없이, 20개까지', () => {
  for (const v of [undefined, null, '1.230.0', {0: '1.230.0', length: 1}, 5]) assert.deepEqual(R.withdrawnList(v), []);
  assert.deepEqual(R.withdrawnList(['1.230.0', 'v1.230.0', '1.230', '1.230.0-b', ' 1.230.0', '01.2.3', 1.2, null, ['1.2.3'], '<b>', '1.230.0', '1.231.0']), ['1.231.0', '1.230.0']);
  const many = R.withdrawnList(Array.from({length: 50}, (_, i) => `1.${i}.0`));
  assert.deepEqual([many.length, many[0], many[19]], [20, '1.49.0', '1.30.0'], '넘치면 새 번호부터 남긴다');
});

test('바꿀지 판정: 낮은 버전으로는 지금 버전이 거둬들여졌을 때만 간다', () => {
  for (const [v, latest, list, want] of [
    [GOOD, BAD, [], 'up'], [GOOD, BAD, [BAD], ''], [BAD, GOOD, [BAD], 'back'], [BAD, GOOD, [], ''], [BAD, GOOD, undefined, ''], [BAD, GOOD, ['1.231.0'], ''],
    [BAD, GOOD, [BAD, GOOD], ''], [BAD, BAD, [BAD], ''], [BAD, '1.231.0', [BAD], 'up'], [BAD, '', [BAD], ''], [BAD, 'x', [BAD], ''],
  ]) assert.equal(R.updateStep(v, latest, list), want, JSON.stringify([v, latest, list]));
});

test('쓰는 중인 버전이 거둬들여지면 이전 버전으로 조용히 돌아가고, 확장 보관본도 바뀐다', async () => {
  const e = pc({site: pulled, stored: BAD});
  await e.autoUpdate(true);
  assert.deepEqual(e.ran, [GOOD, 'mount']);
  assert.deepEqual([...e.cache.keys()], ['/bwyfgw-wc/' + sha(code(GOOD))]);
  assert.equal(JSON.parse(e.ls.get(META)).version, GOOD);
  assert.deepEqual(plain(e.info().withdrawn), [BAD]);
});

test('거둬들임이 없거나 다른 버전이면 옛 current.json을 받아도 내려가지 않는다', async () => {
  for (const site of [{version: GOOD}, {version: GOOD, withdrawn: BAD}, {version: GOOD, withdrawn: ['1.228.0']}, {version: BAD, withdrawn: [BAD]}, {version: GOOD, withdrawn: [GOOD, BAD]}]) {
    const e = pc({site});
    await e.autoUpdate(true); await e.updateNow();
    assert.deepEqual([e.ran, e.downloads()], [[], 0], JSON.stringify(site));
    assert.equal(e.S.updBusy, false);
    assert.match(e.toasts.at(-1), /바꿀 버전이 없습니다/);
  }
});

test('아직 안 바꾼 PC: 배포 중인 버전 자체가 거둬들인 것이면 받지도, 새 버전이라고 알리지도 않는다', async () => {
  const e = pc({running: GOOD, site: {version: BAD, withdrawn: [BAD]}});
  await e.autoUpdate(true);
  const i = await e.checkUpdate(false);
  assert.deepEqual([e.ran, e.downloads(), i.latest], [[], 0, '']);
  assert.match(i.err, /거둬들인 버전/);
  assert.equal(e.urls.length, 1, '바로 다시 요청하지 않는다');
});

test('받아 둔 거둬들인 버전은 타이머·닫기·지금 바꾸기 어디서도 적용하지 않고 버린다', async () => {
  const info = {at: Date.now(), latest: GOOD, src: 'pages', err: '', withdrawn: [BAD]};
  for (const go of [e => e.intervals[1](), e => e.autoUpdateApply(), e => e.autoUpdateApply(true), e => e.updateNow()]) {
    const e = pc({running: GOOD, site: pulled, info, stored: BAD}); e.ready(BAD);
    await go(e); await tick();
    assert.deepEqual([e.ran, e.S.updReady, e.ls.has(META), e.cache.size], [[], null, false, 0], String(go));
  }
  // 확인하는 순간에도 버린다
  const e = pc({running: GOOD, site: pulled, stored: BAD}); e.ready(BAD);
  await e.checkUpdate(true); await tick();
  assert.deepEqual([e.S.updReady, e.ls.has(META)], [null, false]);
});

test('확장에 보관한 다른 정상 판은 지우지 않는다', async () => {
  const e = pc({running: GOOD, site: pulled, stored: GOOD});
  await e.autoUpdate(true); await tick();
  assert.deepEqual([JSON.parse(e.ls.get(META)).version, e.cache.size], [GOOD, 1]);
});

test('거둬들임이 풀리면 받아 둔 이전 버전으로 내려가지 않는다', async () => {
  const e = pc({site: pulled, open: true});
  await e.autoUpdate(true);
  assert.equal(e.S.updReady.version, GOOD);
  e.site = {version: BAD}; await e.checkUpdate(true); e.S.open = false;
  assert.equal(e.autoUpdateApply(), false);
  assert.deepEqual([e.ran, e.S.updReady], [[], null]);
});

test('열어서 쓰는 중에는 이유를 한 번 알리고 닫을 때 바꾼다. 적던 내용이 있으면 미룬다', async () => {
  const e = pc({site: pulled, open: true});
  await e.autoUpdate(true); await e.autoUpdate(); e.autoUpdateApply();
  assert.deepEqual(e.ran, []);
  assert.equal(e.toasts.length, 1);
  assert.match(e.toasts[0], /^v1\.230\.0에 문제가 있어 이전 버전\(v1\.229\.0\)으로 돌아갑니다\. 2분쯤/);
  assert.deepEqual([e.urls.length, e.downloads()], [3, 1], '다시 확인해도 3분 안에는 요청하지 않고, 받아 둔 것을 다시 받지 않는다');
  e.S.open = false; e.draft = true;
  assert.equal(e.autoUpdateApply(), false);
  e.draft = false;
  assert.equal(e.autoUpdateApply(), true);
  assert.deepEqual(e.ran, [GOOD, 'mount']);
});

test('저장이 막힌 PC에서도 받아 둔 이전 버전을 버리고 다시 받는 고리가 없다', async () => {
  const e = pc({site: pulled, open: true, quota: true, info: {at: 1, latest: BAD, withdrawn: []}});
  await e.autoUpdate(true); await e.autoUpdate(); await e.autoUpdate();
  assert.equal(e.downloads(), 1);
  assert.equal(e.S.updReady.version, GOOD);
});

test('자동 업데이트를 껐으면 바꾸지 않고 한 번 알리며, 지금 바꾸기로 바꾼다', async () => {
  const e = pc({site: pulled, auto: false, open: true});
  await e.checkUpdate(false); await e.autoUpdate(); await e.checkUpdate(false);
  assert.deepEqual([e.ran, e.downloads(), e.urls.length], [[], 0, 1]);
  assert.equal(e.toasts.length, 1);
  assert.match(e.toasts[0], /v1\.230\.0에 문제가 있습니다.*이전 버전\(v1\.229\.0\)으로 돌아갑니다/);
  assert.match(e.buttons.join(''), /data-act="updateNow"/);
  await e.updateNow();
  assert.deepEqual(e.ran, [GOOD, 'open']);
  assert.match(e.toasts.at(-1), /이전 버전을 받는 중/);
  const shut = pc({site: pulled, auto: false}); await shut.autoUpdate();
  assert.equal(shut.urls.length, 0, '닫혀 있으면 끈 사람의 PC에서 새로 요청하지 않는다');
});

test('[업데이트 확인]: 최신이라고 하지 않고 돌아갈 버전을 알린다', async () => {
  const e = pc({site: pulled, auto: false, open: true});
  await e.govUpdate();
  assert.equal(e.toasts.length, 1);
  assert.match(e.toasts[0], /이전 버전\(v1\.229\.0\)/);
});

test('GitHub 대체 경로: 알던 목록을 지키고, 거둬들인 버전을 최신이라고 하지 않는다', async () => {
  const known = {at: 1, latest: GOOD, src: 'pages', withdrawn: [BAD]};
  for (const [running, tag, latest] of [[GOOD, BAD, ''], [BAD, BAD, ''], [BAD, GOOD, ''], [GOOD, '1.231.0', '1.231.0'], [GOOD, '', '']]) {
    const e = pc({running, site: null, tag, info: known}), i = await e.checkUpdate(true);
    assert.deepEqual([i.latest, plain(i.withdrawn)], [latest, [BAD]], running + ' ' + tag);
    await e.autoUpdate(); assert.deepEqual(e.ran, []);
  }
  const e = pc({running: GOOD, site: null, tag: GOOD}), i = await e.checkUpdate(true);
  assert.equal('withdrawn' in i, false, '배포 사이트를 읽은 적이 없으면 없음이라고 적지 않는다');
});

test('돌아갈 때도 해시·서명·버전 일치를 확인한다', async () => {
  for (const [site, policy, why] of [[{...pulled, sha: 'a'.repeat(64)}, {}, /무결성/], [{...pulled, body: code('1.228.0')}, {}, /안내된 버전과 다릅니다/], [pulled, {updatePublicKey: {x: 'x', y: 'y'}}, /서명 검증 실패/]]) {
    const e = pc({site, policy}); await e.autoUpdate(true);
    assert.deepEqual([e.ran, e.S.updReady, e.S.updBusy], [[], undefined, false]);
    assert.match(e.errors.join(), why);
  }
});

test('한 탭에서 두 버전 사이를 오가지 않고, 이미 시도했으면 단추로만 바꾼다', async () => {
  const ss = new Map();
  await pc({running: GOOD, site: {version: BAD}, ss}).autoUpdate(true);
  await pc({site: pulled, ss}).autoUpdate(true);
  const again = pc({running: GOOD, site: {version: BAD}, ss}); await again.autoUpdate(true);
  assert.deepEqual(again.ran, [], '옛 current.json이 다시 와도 같은 탭에서 문제 버전으로 가지 않는다');
  const e = pc({site: pulled, ss, open: true}); await e.autoUpdate(true); e.autoUpdateApply();
  assert.deepEqual([e.ran, e.toasts.length], [[], 1]);
  assert.match(e.toasts[0], /지금 바꾸기/);
});

// ---------- 확장의 시작 스크립트(mount.js): 돌아간 뒤 새로고침 ----------
async function reload(bundled, kept, back) {
  const got = [], src = `window.BWYFGW_WC = {version: ${JSON.stringify(kept)}, mount: () => got.push(${JSON.stringify(kept)})};`;
  const window = {BWYFGW_WC: {version: bundled, mount: () => got.push(bundled)}, webpackChunk_app: []}; window.top = window;
  const ctx = vm.createContext({window, got, location: {hash: ''}, document: {visibilityState: 'visible', body: {append() {}}}, setTimeout: () => 0, crypto: webcrypto, TextEncoder, Uint8Array,
    localStorage: {getItem: () => JSON.stringify({sha256: sha(src), version: kept, ...(back ? {back} : {})}), removeItem() {}}, caches: {open: async () => ({match: async () => new Response(src)})}});
  ctx.eval = s => vm.runInContext(s, ctx);
  vm.runInContext(MOUNT_JS, ctx); await new Promise(r => setTimeout(r, 30));
  return got;
}
test('확장 새로고침: 함께 설치된 판이 더 옛것이거나 같으면 돌아간 버전으로 시작한다', async () => {
  assert.deepEqual(await reload('1.200.0', GOOD), [GOOD]);
  assert.deepEqual(await reload(GOOD, GOOD), [GOOD]);
});
test('함께 설치된 판 자체를 거둬들였으면 새로고침해도 돌아간 버전으로 시작하고, 표시가 없거나 다른 판이면 낮은 버전을 쓰지 않는다', async () => {
  assert.deepEqual(await reload(BAD, GOOD, ['1.231.0', BAD]), [GOOD], '여러 판을 거둬들였을 때도');
  assert.deepEqual(await reload(BAD, GOOD), [BAD]);
  assert.deepEqual(await reload('1.231.0', GOOD, [BAD]), ['1.231.0']);
  const e = pc({site: pulled}); await e.autoUpdate(true);
  assert.deepEqual(JSON.parse(e.ls.get(META)).back, [BAD]);
  const up = pc({running: GOOD, site: {version: BAD}}); await up.autoUpdate(true);
  assert.equal('back' in JSON.parse(up.ls.get(META)), false, '돌아갈 때만 표시를 남긴다');
});

test('받아 둔 뒤 거둬들이기가 취소되면 지금 바꾸기도 돌아가지 않고, 확인이 오래됐으면 저절로 바꾸지 않는다', async () => {
  const e = pc({site: pulled, open: true}); await e.autoUpdate(true);
  assert.equal(e.S.updReady.version, GOOD);
  e.site = {version: BAD}; await e.updateNow();
  assert.deepEqual([e.ran, e.S.updBusy], [[], false]);
  const old = pc({site: pulled, open: true}); await old.autoUpdate(true);
  old.info().at -= 30 * 60e3; old.S.open = false;
  assert.equal(old.autoUpdateApply(), false); assert.deepEqual(old.ran, []);
});

test('겹쳐 시작한 확인은 실행 파일을 한 번만 받는다', async () => {
  const e = pc({site: pulled, open: true});
  await Promise.all([e.autoUpdate(true), e.autoUpdate(true)]);
  assert.equal(e.downloads(), 1);
});
