import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import * as R from '../src/live/chat.mjs';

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
async function loadBg(reply) {
  const onConnect = listeners(), calls = [];
  const chrome = {runtime: {onConnect: {addListener: onConnect.add}}, storage: {local: memStorage(), session: memStorage()}, tabs: {}, scripting: {}};
  const fetch = async (url, init) => { calls.push({url, init}); return reply(url, init); };
  const ctx = vm.createContext({chrome, fetch, AbortController, TextDecoder, setTimeout, clearTimeout, Date, JSON, Promise, Array, Set, Object, Error, URL, RegExp, String});
  vm.runInContext(await fs.readFile(path.join(root, 'src', 'live', 'ext', 'background.js'), 'utf8'), ctx);
  const ask = async m => { const p = fakePort(); onConnect.fire(p); p._msg(m); const t0 = Date.now(); while (!p.sent.length) { if (Date.now() - t0 > 3000) throw new Error('timeout'); await new Promise(r => setTimeout(r, 5)); } return p.sent[0]; };
  return {ask, calls, chrome};
}
// 지어낸 키 모양(실제 키 아님)
const CLAUDE_KEY = 'sk-ant-api03-' + 'T'.repeat(40);
const GEMINI_KEY = 'AIzaSyTestKey1234567890abcdefghijk';

test('확장: Claude 키를 저장하고 Anthropic 주소로만 보낸다', async () => {
  const bg = await loadBg(async () => ({ok: true, status: 200, json: async () => ({type: 'message', content: [{type: 'text', text: '연결됨'}], stop_reason: 'end_turn'})}));
  const sv = await bg.ask({op: 'save', key: CLAUDE_KEY, model: R.CLAUDE_DEFAULT_MODEL});
  assert.equal(sv.ok, true);
  assert.equal(JSON.stringify(sv).includes(CLAUDE_KEY), false, '응답에 키 원문이 없다');
  const r = await bg.ask({op: 'request', path: 'claude/messages', body: {model: R.CLAUDE_DEFAULT_MODEL, max_tokens: 10, messages: [{role: 'user', content: 'hi'}]}});
  assert.equal(r.ok, true);
  assert.equal(bg.calls.length, 1);
  assert.equal(bg.calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(bg.calls[0].init.headers['x-api-key'], CLAUDE_KEY);
  assert.equal(bg.calls[0].init.headers['anthropic-version'], '2023-06-01');
  assert.equal(bg.calls[0].init.headers['x-goog-api-key'], undefined);
  assert.equal(bg.calls[0].init.redirect, 'error');
});

test('확장: 키와 보낼 곳이 다르면 보내지 않는다', async () => {
  const bg = await loadBg(async () => ({ok: true, status: 200, json: async () => ({})}));
  await bg.ask({op: 'save', key: CLAUDE_KEY, model: R.CLAUDE_DEFAULT_MODEL});
  const toGoogle = await bg.ask({op: 'request', path: 'models/gemini-2.5-flash:generateContent', body: {contents: []}});
  assert.equal(toGoogle.error, 'wrong-provider');
  const gemToClaude = await bg.ask({op: 'request', path: 'claude/messages', body: {messages: []}, key: GEMINI_KEY});
  assert.equal(gemToClaude.error, 'wrong-provider');
  for (const bad of ['claude/models', 'claude/../x', 'claude/messages?x=1']) assert.equal((await bg.ask({op: 'request', path: bad, body: {}})).error, 'bad-path');
  assert.equal((await bg.ask({op: 'request', path: 'claude/messages'})).error, 'bad-path', '본문 없는 요청 차단');
  assert.equal(bg.calls.length, 0);
});

test('확장: Claude 오류 문구에서 키를 가린다', async () => {
  const bg = await loadBg(async () => ({ok: false, status: 401, json: async () => ({type: 'error', error: {message: `invalid x-api-key ${CLAUDE_KEY}`}})}));
  await bg.ask({op: 'save', key: CLAUDE_KEY, model: R.CLAUDE_DEFAULT_MODEL});
  const r = await bg.ask({op: 'request', path: 'claude/messages', body: {messages: []}});
  assert.equal(r.ok, false);
  assert.equal(r.status, 401);
  assert.equal(r.error.includes('sk-ant-'), false);
});

test('채팅 엔진: Claude 키면 Claude 형식으로 보내고 도구 호출을 이어 간다', async () => {
  const ui = await fs.readFile(path.join(root, 'src/live/wc/chat/ui.js'), 'utf8');
  const engine = await fs.readFile(path.join(root, 'src/live/wc/chat/engine.js'), 'utf8');
  const requests = [], calls = [];
  const replies = [
    {type: 'message', content: [{type: 'tool_use', id: 'toolu_x1', name: 'get_staff_status', input: {name: '이주배경'}}], stop_reason: 'tool_use'},
    {type: 'message', content: [{type: 'text', text: '행사 일정인지 직원 일정인지 알려 주세요.'}], stop_reason: 'end_turn'},
  ];
  const db = {chatHistV: 3, chatModels: {at: Date.now(), list: ['gemini-test']}};
  const cfg = {key: CLAUDE_KEY, model: R.CLAUDE_DEFAULT_MODEL};
  const ctx = {R: {...R, kstNow: () => ({date: '2026-12-07'})}, S: {settings: {}, userKey: 'test'}, HOME_ACTS: {}, root: {addEventListener() {}}, setInterval() {}, setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); t.unref(); return t; }, clearTimeout, AbortController, console,
    store: {get: (k, d) => k in db ? db[k] : d, set: (k, v) => db[k] = v, del: k => delete db[k]}, allowed: () => true, aiReady: () => true, aiCfg: () => cfg, AI_HOST: 'https://example.invalid',
    aiIsClaude: c => R.isClaudeKey(c.key) || R.isClaudeModel(c.model),
    aiGenerate: async (c, model, body) => { const cb = R.claudeFromGemini(body, model); requests.push(cb); return R.claudeToGemini(replies.shift()); },
    logError() {}, $: () => null, esc: x => String(x ?? ''), fetch: async () => { throw new Error('Gemini 주소로 보내면 안 된다'); }};
  vm.createContext(ctx); vm.runInContext(ui + '\n' + engine + '\nthis.api={chatSend,chatState,chatRegisterTool,chatMode};', ctx);
  ctx.api.chatRegisterTool({name: 'get_staff_status', kind: 'read', params: {type: 'object', properties: {name: {type: 'string'}}}, run: async a => { calls.push(a); return {ok: true, text: '출근', llm: '가나다: 출근'}; }});
  await ctx.api.chatSend('이주배경 일정 있잖아');
  assert.equal(calls.length, 0, '잘못된 직원 조회는 실행 경계에서 막힌다(Gemini와 같음)');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].model, R.CLAUDE_DEFAULT_MODEL);
  assert.ok(requests[0].tools.some(t => t.name === 'get_staff_status'));
  const res = requests[1].messages.at(-1).content.find(b => b.type === 'tool_result');
  assert.equal(res.tool_use_id, 'toolu_x1', '도구 결과가 같은 호출 번호로 돌아간다');
  assert.match(ctx.api.chatState().msgs.at(-1).text, /조회하지 않았습니다/);
  assert.equal(ctx.api.chatMode().model, R.CLAUDE_DEFAULT_MODEL, '예전 Gemini 모델 목록 대신 Claude 모델을 보여 준다');
});
