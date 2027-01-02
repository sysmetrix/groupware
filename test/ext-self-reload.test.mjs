// 확장 자기 새로고침(v1.162): 자동 교체가 설치 폴더의 파일을 새 판으로 바꿨는데 크롬이 옛 판을 돌리고 있으면 확장이 스스로 새로고침한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const bgSrc = await fs.readFile(new URL('src/live/ext/background.js', root), 'utf8');
const bridgeSrc = await fs.readFile(new URL('src/live/ext/bridge.js', root), 'utf8');

const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function fakePort(name, origin = 'https://gw.bwyf.or.kr') {
  const onMsg = listeners(), onDis = listeners();
  const p = {name, sender: {origin}, disconnected: false, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add}, postMessage() {}, disconnect() { p.disconnected = true; onDis.fire(); }};
  return p;
}
async function load({running = '1.161.0', disk = '1.162.0', manifest, file} = {}) {
  const onConnect = listeners(), store = new Map(), sess = new Map(), state = {reloads: 0, fetched: []};
  const chrome = {
    runtime: {onConnect: {addListener: onConnect.add}, getManifest: () => ({version: running}), getURL: p => 'chrome-extension://abc/' + p, reload: () => { state.reloads++; }},
    storage: {local: {get: async k => ({[k]: store.get(k)}), set: async o => { for (const [k, v] of Object.entries(o)) store.set(k, v); }}, session: {get: async k => (k === null ? Object.fromEntries(sess) : {[k]: sess.get(k)}), set: async o => { for (const [kk, v] of Object.entries(o)) sess.set(kk, v); }}},
    tabs: {create: async () => ({id: 1}), update: async () => {}, remove: async () => {}}, scripting: {},
  };
  const fetch = async (url, init) => { state.fetched.push({url, init}); if (!url.endsWith('manifest.json')) return file ? file(url) : {ok: true, status: 200}; if (manifest) return manifest(); return {ok: true, status: 200, json: async () => ({version: disk})}; };
  const ctx = vm.createContext({chrome, fetch, AbortController, TextDecoder, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String, Number, Math});
  vm.runInContext(bgSrc, ctx, {filename: 'background.js'});
  vm.runInContext('selfSettleMs = 0', ctx);
  const check = async () => { const p = fakePort('self-check'); onConnect.fire(p); const t0 = Date.now(); while (!p.disconnected) { if (Date.now() - t0 > 2000) throw new Error('포트가 닫히지 않음'); await new Promise(r => setTimeout(r, 5)); } return p; };
  return {ctx, state, store, sess, check, onConnect};
}

test('디스크 manifest 가 실행 중인 판보다 새것이면 스스로 새로고침하고 시도를 기록한다', async () => {
  const b = await load({running: '1.161.0', disk: '1.162.0'});
  await b.check();
  assert.equal(b.state.reloads, 1);
  assert.equal(b.state.fetched[0].url, 'chrome-extension://abc/manifest.json');
  assert.equal(b.state.fetched[0].init.cache, 'no-store');
  assert.deepEqual(b.state.fetched.map(f => f.url.split('/').pop()), ['manifest.json', 'manifest.json', 'background.js', 'bridge.js', 'mount.js', 'gw-live.js'], '두 번 읽고 나머지 파일도 읽히는지 본다');
  assert.equal(b.store.get('selfReload').to, '1.162.0');
});

test('같은 판·더 옛 판·알 수 없는 모양이면 새로고침하지 않는다', async () => {
  for (const disk of ['1.161.0', '1.160.9', '1.9.0', 'abc', '', '1.162.0-beta']) {
    const b = await load({running: '1.161.0', disk});
    await b.check();
    assert.equal(b.state.reloads, 0, disk);
  }
  const bad = await load({manifest: () => ({ok: false, status: 404, json: async () => ({})})});
  await bad.check(); assert.equal(bad.state.reloads, 0);
  const broken = await load({manifest: () => ({ok: true, json: async () => { throw new Error('깨진 JSON'); }})});
  await broken.check(); assert.equal(broken.state.reloads, 0);
  const down = await load({manifest: () => { throw new Error('읽기 실패'); }});
  await down.check(); assert.equal(down.state.reloads, 0);
});

test('같은 판으로는 한 시간 안에 한 번만 시도해 새로고침이 되풀이되지 않는다', async () => {
  const b = await load({running: '1.161.0', disk: '1.162.0'});
  await b.check(); await b.check();
  assert.equal(b.state.reloads, 1);
  const rec = b.store.get('selfReload'); rec.at -= 3600_001; b.store.set('selfReload', rec);
  await b.check();
  assert.equal(b.state.reloads, 2, '한 시간이 지나면 다시 시도한다');
  const next = await load({running: '1.161.0', disk: '1.162.0'});
  next.store.set('selfReload', {to: '1.161.5', at: Date.now()});
  await next.check();
  assert.equal(next.state.reloads, 1, '다른 판이면 바로 시도한다');
});

test('구글 일정 읽는 중이거나 AI 연결이 열려 있으면 미룬다', async () => {
  const busy = await load();
  vm.runInContext('busy = true', busy.ctx);
  await busy.check(); assert.equal(busy.state.reloads, 0);
  assert.equal(busy.store.has('selfReload'), false, '미룬 것은 시도로 세지 않는다');
  vm.runInContext('busy = false', busy.ctx);
  await busy.check(); assert.equal(busy.state.reloads, 1);
  const month = await load();
  vm.runInContext('readMonth = () => new Promise(r => { globalThis.monthDone = r; })', month.ctx);
  const mp = fakePort('gcal-month'); mp.sender.tab = {id: 7}; let ask; mp.onMessage.addListener = f => { ask = f; };
  month.onConnect.fire(mp); const reading = ask({name: 'bwyfgw-gmabcdefgh12', cals: 1});
  await month.check(); assert.equal(month.state.reloads, 0, '한 달 일정을 읽는 중');
  vm.runInContext('monthDone({ok: true})', month.ctx); await reading;
  await month.check(); assert.equal(month.state.reloads, 1, '다 읽으면 한다');
  const late = await load(), L = late.store, set0 = L.set.bind(L); let once = true;
  L.set = (k, v) => { if (once) { once = false; vm.runInContext('monthReads = 1', late.ctx); } return set0(k, v); };
  await late.check(); assert.equal(late.state.reloads, 0, '시도를 적는 사이 읽기가 시작됨');
  vm.runInContext('monthReads = 0', late.ctx); await late.check(); assert.equal(late.state.reloads, 1, '미룬 것은 시도로 세지 않아 바로 다시 한다');
  const ai = await load();
  const port = fakePort('ai-proxy'); ai.onConnect.fire(port);
  await ai.check(); assert.equal(ai.state.reloads, 0, 'AI 연결이 열려 있음');
  port.disconnect();
  await ai.check(); assert.equal(ai.state.reloads, 1, 'AI 연결이 닫히면 한다');
});

test('그룹웨어 화면이 아닌 곳에서 온 연결은 무시한다', async () => {
  const b = await load();
  const p = fakePort('self-check', 'https://evil.example'); b.onConnect.fire(p);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(b.state.reloads, 0); assert.equal(b.state.fetched.length, 0);
});

test('버전 비교: 자리별 숫자로 비교한다', async () => {
  const b = await load();
  const f = (a, c) => vm.runInContext(`extNewer(${JSON.stringify(a)}, ${JSON.stringify(c)})`, b.ctx);
  assert.equal(f('1.162.0', '1.161.9'), true);
  assert.equal(f('1.10.0', '1.9.9'), true);
  assert.equal(f('2.0.0', '1.999.9'), true);
  assert.equal(f('1.161.0', '1.161.0'), false);
  assert.equal(f('1.160.9', '1.161.0'), false);
});

test('다리(bridge.js)는 열릴 때 한 번, 이후 10분마다 확인을 부탁하고 옛 다리는 멈춘다', () => {
  assert.match(bridgeSrc, /chrome\.runtime\.connect\(\{name: 'self-check'\}\)/);
  assert.match(bridgeSrc, /setTimeout\(function \(\) \{ if \(isOwner\(\)\) selfCheck\(\); \}, 5000\)/);
  assert.match(bridgeSrc, /typeof setInterval === 'function'/);
  assert.match(bridgeSrc, /setInterval\(function \(\) \{ if \(!isOwner\(\)\) \{ clearInterval\(selfTimer\); return; \} selfCheck\(\); \}, 600000\)/);
});

test('이번 세션만 저장한 AI 키가 있으면 미룬다(확장을 새로고침하면 세션 저장소가 지워진다)', async () => {
  const b = await load();
  b.sess.set('aiKeyCfg:u1', {key: 'k', sessionOnly: true});
  await b.check(); assert.equal(b.state.reloads, 0);
  assert.equal(b.store.has('selfReload'), false);
  b.sess.clear(); b.sess.set('gcalWorkerTabs', [1]);
  await b.check(); assert.equal(b.state.reloads, 1, '다른 세션 값은 막지 않는다');
});

test('교체가 진행 중이면(두 번 읽은 판이 다르거나 파일이 아직 없으면) 새로고침하지 않는다', async () => {
  let n = 0;
  const flipping = await load({manifest: () => ({ok: true, json: async () => ({version: n++ === 0 ? '1.162.0' : '1.162.1'})})});
  await flipping.check(); assert.equal(flipping.state.reloads, 0);
  for (const miss of ['background.js', 'bridge.js', 'mount.js', 'gw-live.js']) {
    const b = await load({file: url => ({ok: !url.endsWith(miss), status: url.endsWith(miss) ? 404 : 200})});
    await b.check(); assert.equal(b.state.reloads, 0, miss);
  }
});

test('기다리는 사이 작업이 시작되면 새로고침하지 않고, 탭 여러 개가 동시에 물어도 한 번만 한다', async () => {
  const b = await load();
  b.ctx.__setBusy = () => vm.runInContext('busy = true', b.ctx);
  const origFile = b.ctx.fetch;
  b.ctx.fetch = async (url, init) => { if (url.endsWith('gw-live.js')) b.ctx.__setBusy(); return origFile(url, init); };
  await b.check(); assert.equal(b.state.reloads, 0, '직전 재확인');
  const c = await load();
  await Promise.all([c.check(), c.check(), c.check()]);
  assert.equal(c.state.reloads, 1);
});
