// 한 PC에서 여러 계정이 로그인해도 설정·할 일·AI 키가 계정별로 따로 보관되는지 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = p => fs.readFile(new URL(p, root), 'utf8');
const storageSrc = await read('src/live/wc/core/storage.js');
const bgSrc = await read('src/live/ext/background.js');

// ---------- 확장 프로그램(Service Worker): 계정별 AI 키 ----------
const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function fakePort(name = 'ai-proxy') {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name, sender: {origin: 'https://gw.bwyf.or.kr'}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add},
    postMessage: m => sent.push(m), disconnect() { onDis.fire(); }, _msg: m => onMsg.fire(m)};
}
const memStorage = () => { const map = new Map(); return {_map: map, get: async k => ({[k]: map.get(k)}), set: async o => { for (const [k, v] of Object.entries(o)) map.set(k, v); }, remove: async k => { map.delete(k); }}; };
async function loadBg() {
  const onConnect = listeners(), local = memStorage(), session = memStorage(), calls = [];
  const chrome = {runtime: {onConnect: {addListener: onConnect.add}}, storage: {local, session}, tabs: {create: async () => ({id: 1}), update: async () => {}, remove: async () => {}}, scripting: {executeScript: async () => []}};
  const fetch = async (url, init) => { calls.push({url, init}); return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{text: 'ok'}]}}]})}; };
  const ctx = vm.createContext({chrome, fetch, AbortController, TextDecoder, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String});
  vm.runInContext(bgSrc, ctx, {filename: 'background.js'});
  const ask = async msg => {
    const p = fakePort(); onConnect.fire(p); p._msg(msg);
    const t0 = Date.now(); while (!p.sent.length) { if (Date.now() - t0 > 3000) throw new Error('timeout'); await new Promise(r => setTimeout(r, 5)); }
    return p.sent[0];
  };
  return {ask, local, session, calls};
}
const KEY_A = 'AIzaSyKeyOfAccountA1234567890abcdef', KEY_B = 'AIzaSyKeyOfAccountB1234567890abcdef';
const GEN = 'models/gemini-2.5-flash:generateContent';

test('AI 키는 계정마다 따로 보관되고 다른 계정으로는 쓸 수 없다', async () => {
  const bg = await loadBg();
  assert.equal((await bg.ask({op: 'save', owner: 'A1', key: KEY_A, model: 'm'})).ok, true);
  const stB = await bg.ask({op: 'status', owner: 'B2'});
  assert.equal(stB.hasKey, false, '계정 B는 A의 키를 보지 못한다');
  assert.equal(stB.perOwner, true);
  const rB = await bg.ask({op: 'request', owner: 'B2', path: GEN, body: {contents: []}});
  assert.equal(rB.ok, false); assert.equal(rB.error, 'no-key');
  assert.equal(bg.calls.length, 0, 'B로는 외부 호출이 나가지 않는다');
  await bg.ask({op: 'save', owner: 'B2', key: KEY_B, model: 'm'});
  assert.equal((await bg.ask({op: 'request', owner: 'A1', path: GEN, body: {contents: []}})).ok, true);
  assert.equal(bg.calls.at(-1).init.headers['x-goog-api-key'], KEY_A, 'A는 자기 키로 호출');
  await bg.ask({op: 'request', owner: 'B2', path: GEN, body: {contents: []}});
  assert.equal(bg.calls.at(-1).init.headers['x-goog-api-key'], KEY_B, 'B는 자기 키로 호출');
  await bg.ask({op: 'clear', owner: 'A1'});
  assert.equal((await bg.ask({op: 'status', owner: 'A1'})).hasKey, false);
  assert.equal((await bg.ask({op: 'status', owner: 'B2'})).hasKey, true, 'A의 삭제는 B의 키에 영향 없음');
});

test('세션 전용 키도 계정별이며 상태 응답에 키 원문이 없다', async () => {
  const bg = await loadBg();
  const sv = await bg.ask({op: 'save', owner: 'A1', key: KEY_A, model: 'm', sessionOnly: true});
  assert.equal(JSON.stringify(sv).includes(KEY_A), false);
  assert.equal(bg.session._map.has('aiKeyCfg:A1'), true);
  assert.equal(bg.local._map.has('aiKeyCfg:A1'), false);
  assert.equal((await bg.ask({op: 'status', owner: 'B2'})).hasKey, false);
});

test('계정을 알 수 없으면(default) 키를 저장하거나 쓰지 않는다', async () => {
  const bg = await loadBg();
  assert.equal((await bg.ask({op: 'save', owner: 'default', key: KEY_A, model: 'm'})).error, 'no-owner');
  assert.equal((await bg.ask({op: 'request', owner: 'default', path: GEN, body: {}})).error, 'no-owner');
  assert.equal((await bg.ask({op: 'status', owner: 'default'})).hasKey, false);
  assert.equal(bg.calls.length, 0);
});

test('계정 구분 없이 저장된 옛 키는 자동으로 쓰이지 않고, 가져오기를 눌러야 그 계정 것이 된다', async () => {
  const bg = await loadBg();
  await bg.ask({op: 'save', key: KEY_A, model: 'm'}); // owner 없는 옛 호출 = 공용 칸
  assert.equal(bg.local._map.has('aiKeyCfg'), true);
  const st = await bg.ask({op: 'status', owner: 'B2'});
  assert.equal(st.hasKey, false); assert.equal(st.legacy, true);
  assert.equal((await bg.ask({op: 'request', owner: 'B2', path: GEN, body: {}})).error, 'no-key');
  const claimed = await bg.ask({op: 'claimLegacy', owner: 'B2'});
  assert.equal(claimed.ok, true); assert.equal(claimed.hasKey, true); assert.equal(claimed.legacy, false);
  assert.equal(bg.local._map.has('aiKeyCfg'), false, '가져간 뒤 공용 칸은 비워진다');
  assert.equal((await bg.ask({op: 'status', owner: 'A1'})).hasKey, false, '다른 계정은 여전히 못 쓴다');
});

test('옛 키 지우기와, owner를 보내지 않는 옛 화면의 동작', async () => {
  const bg = await loadBg();
  await bg.ask({op: 'save', key: KEY_A, model: 'm'});
  assert.deepEqual({...(await bg.ask({op: 'status'}))}, {type: 'result', ok: true, hasKey: true, model: 'm', sessionOnly: false}, '옛 화면은 예전 응답 모양 그대로');
  assert.equal((await bg.ask({op: 'dropLegacy', owner: 'B2'})).ok, true);
  assert.equal(bg.local._map.has('aiKeyCfg'), false);
});

// ---------- 화면(01-storage): 계정 전환과 남은 자료 ----------
function makeStorage(map) {
  const base = {getItem: k => map.has(k) ? map.get(k) : null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k), key: i => [...map.keys()][i] ?? null};
  return new Proxy(base, {
    get: (t, p) => p === 'length' ? map.size : t[p],
    ownKeys: () => [...map.keys()],
    getOwnPropertyDescriptor: (t, p) => map.has(p) ? {enumerable: true, configurable: true, value: map.get(p)} : undefined,
    has: (t, p) => map.has(p) || p in t,
  });
}
function fixture(shared, empSeq) {
  const ses = {userInfo: JSON.stringify({ucUserInfo: {empSeq}})};
  const sandbox = vm.createContext({console, Date, Math, Set, Map, JSON, Object, Array, String, Number, RegExp,
    localStorage: makeStorage(shared), sessionStorage: {getItem: k => ses[k] ?? null},
    window: {addEventListener() {}}, previewCache: new Map(), routingFailAt: 0, GW: {}, renderMain() {}, toast() {}, isUserBusy: () => false, reanalyze() {}, render() {}});
  vm.runInContext(storageSrc + ';globalThis.api={S,saveLocal,switchUserStorage,store,otherAccounts,clearAccountData,touchAccountMeta,getPrefix};', sandbox);
  return sandbox.api;
}

test('A→B→A로 바꿔도 각자의 설정과 할 일이 그대로 돌아온다', () => {
  const shared = new Map(), a = fixture(shared, 'A1');
  a.S.settings.theme = 'dark'; a.S.settings.roles = {distributor: true}; a.S.todos.push({id: 't1', title: 'A의 일'}); a.saveLocal();
  assert.equal(a.switchUserStorage('B2'), true);
  assert.equal(a.S.settings.theme, 'light', 'B는 기본 설정에서 시작');
  assert.equal(a.S.settings.roles, undefined);
  assert.equal(a.S.todos.length, 0);
  a.S.settings.fontSize = 'xl'; a.S.todos.push({id: 't2', title: 'B의 일'}); a.saveLocal();
  a.switchUserStorage('A1');
  assert.equal(a.S.settings.theme, 'dark'); assert.deepEqual(JSON.parse(JSON.stringify(a.S.settings.roles)), {distributor: true});
  assert.equal(a.S.settings.fontSize, 'm'); assert.deepEqual(a.S.todos.map(t => t.id), ['t1']);
  a.switchUserStorage('B2');
  assert.equal(a.S.settings.fontSize, 'xl'); assert.deepEqual(a.S.todos.map(t => t.id), ['t2']);
});

test('다른 계정 자료 목록은 지금 계정을 빼고 보여 주고, 지우기는 그 계정만 지운다', () => {
  const shared = new Map(), a = fixture(shared, 'A1');
  a.S.settings.theme = 'dark'; a.saveLocal(); a.touchAccountMeta('가나다');
  a.switchUserStorage('B2'); a.S.settings.fontSize = 'l'; a.saveLocal(); a.touchAccountMeta('라마');
  const list = a.otherAccounts();
  assert.deepEqual(list.map(o => o.key), ['A1']);
  assert.equal(list[0].name, '가나다'); assert.ok(list[0].bytes > 0);
  assert.equal(a.clearAccountData('B2'), 0, '지금 계정은 지우지 않는다');
  assert.equal(a.clearAccountData('migrated'), 0); assert.equal(a.clearAccountData('default'), 0); assert.equal(a.clearAccountData('../x'), 0);
  assert.ok(a.clearAccountData('A1') > 0);
  assert.equal(a.otherAccounts().length, 0);
  assert.equal(a.store.get('settings').fontSize, 'l', '지금 계정 자료는 그대로');
  assert.equal([...shared.keys()].some(k => k.startsWith('bwyfgw:wc:A1:')), false);
});

test('사용자를 알 수 없을 때(default)는 저장하지 않고, 계정 표시(meta)는 1시간에 한 번만 갱신한다', () => {
  const d = fixture(new Map(), '');
  assert.equal(d.getPrefix(), 'bwyfgw:wc:default:');
  assert.equal(d.store.set('settings', {x: 1}), false);
  const a = fixture(new Map(), 'A1');
  a.touchAccountMeta('가나다'); const first = a.store.get('meta').at;
  a.touchAccountMeta('가나다'); assert.equal(a.store.get('meta').at, first, '같은 이름이면 다시 쓰지 않는다');
  a.touchAccountMeta('다른이름'); assert.equal(a.store.get('meta').name, '다른이름');
});

// ---------- 설정 화면 문구 ----------
test('설정 화면: 업무 범위는 내가 맡은 문서 업무로 설명하고 대기 건수를 보여 준다', async () => {
  const ui = await read('src/live/wc/settings/report-settings.js');
  assert.match(ui, /row\('내가 맡은 문서 업무'/);
  assert.match(ui, /aria-label="내가 맡은 문서 업무 \(복수 선택\)"/);
  assert.equal(ui.includes('내 업무 범위'), false);
  for (const k of ['deptWaiting', 'distWaiting', 'sendWaiting']) assert.ok(ui.includes(`roleN('${k}')`), k);
  assert.ok(ui.includes('data-act="clearOtherAcct"'));
  assert.match(ui, /currentKey === 'default'/);
});
