import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

// v1.68: 확장 새로고침·업데이트 뒤 F5 없이 다시 연결되도록
// - bridge.js는 확장 판(data-bwyfgw-ext)과 자기 표(data-bwyfgw-bridge)를 적고, 새 다리가 들어오면 옛 다리는 답하지 않는다.
// - background.js는 onInstalled 때 열린 그룹웨어 탭에 bridge.js를 다시 넣는다.
// - 화면은 옛 다리의 'no-extension'을 잠시 미루고, 확장 상태 확인 실패 때 간격을 두고 다시 묻는다.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readExt = f => fs.readFile(path.join(root, 'src', 'live', 'ext', f), 'utf8');
const readWc = f => fs.readFile(path.join(root, 'src', 'live', 'wc', f), 'utf8');
const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x)), list: a}; };

function fakeDoc() {
  const attrs = {};
  return {attrs, documentElement: {setAttribute: (k, v) => { attrs[k] = String(v); }, getAttribute: k => (k in attrs ? attrs[k] : null)}};
}
function fakeWin() {
  const handlers = [], posted = [];
  const win = {
    top: null, handlers, posted,
    addEventListener: (t, f) => { if (t === 'message') handlers.push(f); },
    removeEventListener: (t, f) => { const i = handlers.indexOf(f); if (i >= 0) handlers.splice(i, 1); },
    postMessage: m => posted.push(m),
  };
  win.top = win;
  return win;
}
async function loadBridge(win, doc, version, connect) {
  const ctx = vm.createContext({
    window: win, document: doc, location: {origin: 'https://gw.bwyf.or.kr'},
    chrome: {runtime: {connect, getManifest: () => ({version})}},
    Object, Array, String, Math, Date,
  });
  vm.runInContext(await readExt('bridge.js'), ctx, {filename: 'bridge.js'});
}

test('bridge: 확장 판과 다리 표를 적는다', async () => {
  const win = fakeWin(), doc = fakeDoc();
  await loadBridge(win, doc, '1.68.0', () => { throw new Error('no'); });
  assert.equal(doc.attrs['data-bwyfgw-ext'], '1.68.0');
  assert.equal(doc.attrs['data-bwyfgw-ai'], '1');
  assert.equal(doc.attrs['data-bwyfgw-gcal'], '1');
  assert.match(doc.attrs['data-bwyfgw-bridge'], /^[a-z0-9]{6,}$/);
});

test('bridge: 새 다리가 들어오면 옛 다리는 답하지 않고 빠진다', async () => {
  const win = fakeWin(), doc = fakeDoc();
  // 옛 다리: 확장과 연결이 끊긴 상태(connect가 예외)
  await loadBridge(win, doc, '1.68.0', () => { throw new Error('Extension context invalidated.'); });
  const firstToken = doc.attrs['data-bwyfgw-bridge'];
  const ports = [];
  await loadBridge(win, doc, '1.68.1', opts => {
    const onMsg = listeners(), onDis = listeners();
    const p = {name: opts.name, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add}, postMessage: () => setTimeout(() => onMsg.fire({type: 'result', ok: true, hasKey: false}), 0), disconnect() {}};
    ports.push(p); return p;
  });
  assert.notEqual(doc.attrs['data-bwyfgw-bridge'], firstToken);
  assert.equal(doc.attrs['data-bwyfgw-ext'], '1.68.1');
  const ev = {source: win, origin: 'https://gw.bwyf.or.kr', data: {bwyfgw: 'ai-proxy', id: 'q1', op: 'status', owner: ''}};
  [...win.handlers].forEach(h => h(ev));
  await new Promise(r => setTimeout(r, 10));
  const replies = win.posted.filter(m => m.id === 'q1' && m.type === 'result');
  assert.equal(replies.length, 1, '답은 새 다리 하나만');
  assert.equal(replies[0].ok, true);
  assert.equal(ports.length, 1);
  assert.equal(win.handlers.length, 1, '옛 다리는 메시지 듣기를 그만둔다');
});

test('background: 설치·새로고침 때 열린 그룹웨어 탭에 다리를 다시 넣는다', async () => {
  const onInstalled = listeners(), injected = [], queries = [];
  const chrome = {
    runtime: {onConnect: {addListener() {}}, onInstalled: {addListener: onInstalled.add}},
    storage: {},
    tabs: {query: async q => { queries.push(q); return [{id: 1, url: 'https://gw.bwyf.or.kr/#/'}, {id: 2, url: 'https://gw.bwyf.or.kr/x', discarded: true}, {id: 3, url: 'https://gw.bwyf.or.kr/#/login'}]; }},
    scripting: {executeScript: async ({target, files}) => { if (target.tabId === 3) throw new Error('Cannot access contents'); injected.push([target.tabId, files]); return []; }},
  };
  const ctx = vm.createContext({chrome, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String});
  vm.runInContext(await readExt('background.js'), ctx, {filename: 'background.js'});
  assert.equal(onInstalled.list.length >= 1, true);
  onInstalled.fire({reason: 'update'});
  await new Promise(r => setTimeout(r, 20));
  assert.equal(JSON.stringify(queries), JSON.stringify([{url: 'https://gw.bwyf.or.kr/*'}]));
  assert.equal(JSON.stringify(injected), JSON.stringify([[1, ['bridge.js']]]), '잠든 탭은 건너뛰고, 넣지 못한 탭은 오류 없이 지나간다');
});

test('build: 확장 manifest가 그룹웨어 탭에 다리를 다시 넣을 권한을 가진다', async () => {
  const build = await fs.readFile(path.join(root, 'scripts', 'live-build.mjs'), 'utf8');
  assert.match(build, /host_permissions: \[[^\]]*'https:\/\/gw\.bwyf\.or\.kr\/\*'/);
});

test('화면: 옛 다리의 no-extension은 잠시 미루고, 확장 상태 확인 실패는 간격을 두고 다시 묻는다', async () => {
  const ai = await readWc('chat/ai.js'), gs = await readWc('schedule/gsync.js');
  for (const src of [ai, gs]) assert.match(src, /m\.error === 'no-extension' && !tentative/);
  assert.match(ai, /Date\.now\(\) >= aiSwRetryAt/);
  assert.match(ai, /Math\.min\(600000, 15000 \* 2 \*\* /);
  assert.match(ai, /function extInfo\(\)/);
  assert.match(ai, /R\.compareVersions\(v, '1\.68\.0'\) < 0/, '판 표시를 처음 적는 확장이 최소 판');
  assert.match(gs, /'ext-old':/);
});
