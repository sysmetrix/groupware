// 확장 서비스 워커: ChatGPT(OpenAI) 연결과 여러 회사 키를 함께 두기(v1.79.0). 키는 지어낸 모양이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const listeners = () => { const a = []; return {add: fn => a.push(fn), fire: (...x) => a.forEach(f => f(...x))}; };
function fakePort() {
  const onMsg = listeners(), onDis = listeners(), sent = [];
  return {name: 'ai-proxy', sender: {origin: 'https://gw.bwyf.or.kr'}, sent, onMessage: {addListener: onMsg.add}, onDisconnect: {addListener: onDis.add}, postMessage: m => sent.push(m), disconnect() {}, _msg: m => onMsg.fire(m)};
}
function memStorage() {
  const map = new Map();
  return {_map: map, get: async k => ({[k]: map.get(k)}), set: async o => { for (const [k, v] of Object.entries(o)) map.set(k, v); }, remove: async k => { map.delete(k); }};
}
async function loadBg(reply = async () => ({ok: true, status: 200, json: async () => ({choices: [{message: {content: '연결됨'}, finish_reason: 'stop'}]})})) {
  const onConnect = listeners(), calls = [];
  const chrome = {runtime: {onConnect: {addListener: onConnect.add}}, storage: {local: memStorage(), session: memStorage()}, tabs: {}, scripting: {}};
  const fetch = async (url, init) => { calls.push({url, init}); return reply(url, init); };
  const ctx = vm.createContext({chrome, fetch, AbortController, TextDecoder, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String});
  vm.runInContext(await fs.readFile(path.join(root, 'src', 'live', 'ext', 'background.js'), 'utf8'), ctx);
  const ask = async m => { const p = fakePort(); onConnect.fire(p); p._msg({owner: 'u1', ...m}); const t0 = Date.now(); while (!p.sent.length) { if (Date.now() - t0 > 3000) throw new Error('timeout'); await new Promise(r => setTimeout(r, 5)); } return JSON.parse(JSON.stringify(p.sent[0])); };
  return {ask, calls, chrome};
}
const OA = 'sk-proj-' + 'O'.repeat(40);
const CL = 'sk-ant-api03-' + 'C'.repeat(40);
const GM = 'AIzaSyTestKey1234567890abcdefghijk';
const has = r => Object.fromEntries(Object.entries(r.providers || {}).map(([k, v]) => [k, v.hasKey]));

test('확장: ChatGPT 키는 OpenAI 주소로만, Bearer 헤더로 보내고 키 원문은 돌려주지 않는다', async () => {
  const bg = await loadBg();
  const sv = await bg.ask({op: 'save', key: OA, model: 'gpt-6-luna'});
  assert.equal(sv.ok, true);
  assert.equal(sv.provider, 'openai');
  assert.equal(JSON.stringify(sv).includes(OA), false);
  const r = await bg.ask({op: 'request', path: 'openai/chat/completions', body: {model: 'gpt-6-luna', messages: []}});
  assert.equal(r.ok, true);
  assert.equal(bg.calls[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(bg.calls[0].init.headers.Authorization, 'Bearer ' + OA);
  assert.equal(bg.calls[0].init.headers['x-goog-api-key'], undefined);
  assert.equal(bg.calls[0].init.redirect, 'error');
  for (const bad of ['openai/models', 'openai/../x', 'openai/chat/completions?x=1', 'openai/files']) assert.equal((await bg.ask({op: 'request', path: bad, body: {}})).error, 'bad-path');
  assert.equal((await bg.ask({op: 'request', path: 'openai/chat/completions'})).error, 'bad-path', '본문 없는 요청 차단');
  assert.equal(bg.calls.length, 1);
});

test('확장: 여러 회사 키를 함께 두고, 회사마다 자기 키로만 보낸다', async () => {
  const bg = await loadBg(async url => ({ok: true, status: 200, json: async () => ({})}));
  await bg.ask({op: 'save', key: GM, model: 'gemini-3.5-flash'});
  const s2 = await bg.ask({op: 'save', key: CL, model: 'claude-haiku-5-5', extra: true});
  assert.equal(s2.primary, 'gemini', '추가 연결은 기본 AI를 바꾸지 않는다');
  const s3 = await bg.ask({op: 'save', key: OA, model: 'gpt-6-luna', extra: true});
  assert.deepEqual(has(s3), {gemini: true, openai: true, claude: true});
  const st = await bg.ask({op: 'status'});
  assert.equal(st.hasKey, true);
  assert.equal(st.model, 'gemini-3.5-flash', '옛 화면이 보는 기본 칸은 그대로 Gemini');
  assert.equal(JSON.stringify(st).match(/sk-|AIza/g), null);
  await bg.ask({op: 'request', path: 'models/gemini-3.5-flash:generateContent', body: {contents: []}});
  await bg.ask({op: 'request', path: 'claude/messages', body: {messages: []}});
  await bg.ask({op: 'request', path: 'openai/chat/completions', body: {messages: []}});
  assert.equal(bg.calls[0].init.headers['x-goog-api-key'], GM);
  assert.equal(bg.calls[1].init.headers['x-api-key'], CL);
  assert.equal(bg.calls[2].init.headers.Authorization, 'Bearer ' + OA);
  // 화면이 다른 회사 키를 직접 넘겨도 회사가 다르면 보내지 않는다.
  assert.equal((await bg.ask({op: 'request', path: 'openai/chat/completions', body: {}, key: CL})).error, 'wrong-provider');
  assert.equal(bg.calls.length, 3);
});

test('확장: 기본 AI 바꾸기·회사 하나 지우기·모두 지우기', async () => {
  const bg = await loadBg();
  await bg.ask({op: 'save', key: GM, model: 'gemini-3.5-flash'});
  await bg.ask({op: 'save', key: OA, model: 'gpt-6-luna', extra: true});
  const sp = await bg.ask({op: 'setPrimary', provider: 'openai'});
  assert.equal(sp.primary, 'openai');
  assert.equal(sp.model, 'gpt-6-luna');
  assert.deepEqual(has(sp), {gemini: true, openai: true, claude: false}, '바꿔도 키는 그대로');
  assert.equal((await bg.ask({op: 'setPrimary', provider: 'claude'})).error, 'no-key');
  const sm = await bg.ask({op: 'setModel', provider: 'gemini', model: 'gemini-3.5-flash-lite'});
  assert.equal(sm.ok, true);
  assert.equal((await bg.ask({op: 'status'})).providers.gemini.model, 'gemini-3.5-flash-lite', '다른 회사 칸의 모델만 바뀐다');
  const c1 = await bg.ask({op: 'clear', provider: 'openai'});
  assert.equal(c1.primary, 'gemini', '기본 AI를 지우면 남은 회사가 기본이 된다');
  assert.deepEqual(has(c1), {gemini: true, openai: false, claude: false});
  await bg.ask({op: 'save', key: CL, model: 'claude-haiku-5-5', extra: true});
  const c2 = await bg.ask({op: 'clear'});
  assert.equal(c2.hasKey, false);
  assert.deepEqual(has(c2), {gemini: false, openai: false, claude: false});
});

test('확장: 기본 AI 자리에 다른 회사 키를 저장하면 이전 키는 지우지 않고 그 회사 칸으로 옮긴다', async () => {
  const bg = await loadBg();
  await bg.ask({op: 'save', key: GM, model: 'gemini-3.5-flash'});
  const sv = await bg.ask({op: 'save', key: OA, model: 'gpt-6-luna'});
  assert.equal(sv.primary, 'openai');
  assert.deepEqual(has(sv), {gemini: true, openai: true, claude: false});
});

test('확장 다리: 추가 연결·회사 지정·기본 바꾸기를 서비스 워커로 전달한다', async () => {
  const code = await fs.readFile(path.join(root, 'src', 'live', 'ext', 'bridge.js'), 'utf8');
  const posted = [], listeners = [];
  const port = {onMessage: {addListener() {}}, onDisconnect: {addListener() {}}, postMessage: m => posted.push(m), disconnect() {}};
  const attrs = {};
  const win = {top: null, addEventListener: (t, f) => listeners.push(f), removeEventListener() {}, postMessage() {}};
  win.top = win;
  const ctx = vm.createContext({window: win, document: {documentElement: {setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: k => attrs[k]}}, location: {origin: 'https://gw.bwyf.or.kr'}, chrome: {runtime: {connect: () => port, getManifest: () => ({version: '1.79.0'})}}, Object, Math, Date, Array, String});
  vm.runInContext(code, ctx);
  const send = data => listeners.forEach(f => f({source: win, origin: 'https://gw.bwyf.or.kr', data: {bwyfgw: 'ai-proxy', id: 'x' + posted.length, owner: 'u1', ...data}}));
  send({op: 'save', key: OA, model: 'gpt-6-luna', extra: true});
  send({op: 'clear', provider: 'openai'});
  send({op: 'setPrimary', provider: 'claude'});
  send({op: 'setModel', provider: 'gemini', model: 'm'});
  send({op: 'clear', provider: 'evil'});
  assert.equal(posted[0].extra, true);
  assert.equal(posted[1].provider, 'openai');
  assert.equal(posted[2].op, 'setPrimary');
  assert.equal(posted[2].provider, 'claude');
  assert.equal(posted[3].provider, 'gemini');
  assert.equal(posted[4].provider, undefined, '모르는 회사 이름은 넘기지 않는다');
});

test('확장: 세션 전용 기본 키가 사라지고 다른 회사 키만 남으면 그 키가 기본이 된다', async () => {
  const bg = await loadBg();
  await bg.ask({op: 'save', key: GM, model: 'g', sessionOnly: true});
  await bg.ask({op: 'save', key: OA, model: 'gpt-6-luna', extra: true});
  await bg.chrome.storage.session.remove('aiKeyCfg:u1'); // 브라우저를 닫아 세션 저장소가 비었다
  const st = await bg.ask({op: 'status'});
  assert.equal(st.hasKey, true);
  assert.equal(st.primary, 'openai');
});

test('확장: 오류 문구에서 ChatGPT 키를 가린다', async () => {
  const bg = await loadBg(async () => ({ok: false, status: 401, json: async () => ({error: {message: `Incorrect API key provided: ${OA}`}})}));
  await bg.ask({op: 'save', key: OA, model: 'gpt-6-luna'});
  const r = await bg.ask({op: 'request', path: 'openai/chat/completions', body: {messages: []}});
  assert.equal(r.status, 401);
  assert.equal(r.error.includes(OA), false);
  assert.equal(r.error.includes('sk-proj'), false);
});
