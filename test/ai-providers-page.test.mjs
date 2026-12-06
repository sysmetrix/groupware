// chat/ai.js: 확장 없이(북마크 실행) 여러 회사 키를 화면 저장소에 두고 쓰는 경우. 키는 지어낸 모양이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import * as C from '../src/live/chat.mjs';
import * as T from '../src/live/agent-team.mjs';
import * as B from '../src/live/briefing.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OA = 'sk-proj-' + 'P'.repeat(40);
const GM = 'AIza' + 'g'.repeat(35);
const CL = 'sk-ant-api03-' + 'c'.repeat(40);

async function load(db) {
  const code = await fs.readFile(path.join(root, 'src/live/wc/chat/ai.js'), 'utf8');
  const fetches = [], toasts = [], overlay = {innerHTML: ''};
  const ss = new Map();
  const ctx = {R: {...B, ...C, ...T}, S: {settings: {}, a: {deadlines: []}}, mineVisible: () => [], stateOf: () => '', currentKey: 'u1', console, JSON, Date, Math, Promise, Error, Object, Array, Set, Map, String, Number, RegExp,
    store: {get: (k, d) => k in db ? JSON.parse(JSON.stringify(db[k])) : d, set: (k, v) => { db[k] = JSON.parse(JSON.stringify(v)); return true; }, del: k => { delete db[k]; }},
    sessionStorage: {getItem: k => ss.has(k) ? ss.get(k) : null, setItem: (k, v) => ss.set(k, String(v)), removeItem: k => ss.delete(k)},
    getPrefix: () => 'p:', allowed: () => true, gated: () => false, esc: x => String(x ?? ''), ic: () => '', toast: m => toasts.push(m), logError() {}, cuBodyModeHtml: () => '',
    $: sel => sel === '#overlay' ? overlay : null, setTimeout, clearTimeout, AbortController,
    fetch: async (url, init) => { fetches.push({url, init}); return {ok: true, status: 200, json: async () => ({choices: [{message: {content: '네'}, finish_reason: 'stop'}]})}; }};
  vm.createContext(ctx);
  vm.runInContext(code + '\nthis.api={aiConnected,aiKeyOf,aiCall,aiSetPrimary,aiProviderOf,aiReady,aiStatusLine:typeof aiStatusLine==="function"?aiStatusLine:null};', ctx);
  return {api: ctx.api, db, fetches, toasts, overlay};
}
const J = x => JSON.parse(JSON.stringify(x));

test('화면 저장: 기본 Gemini + 추가 ChatGPT를 함께 쓰고, 회사마다 자기 키·주소로 보낸다', async () => {
  const t = await load({ai: {key: GM, model: 'gemini-3.5-flash'}, aiMore: {openai: {key: OA, model: 'gpt-6-luna'}}});
  assert.deepEqual(J(t.api.aiConnected()), [{id: 'gemini', model: 'gemini-3.5-flash', primary: true}, {id: 'openai', model: 'gpt-6-luna', primary: false}]);
  assert.equal(t.api.aiKeyOf('openai'), OA);
  assert.equal(t.api.aiKeyOf('claude'), '');
  const j = await t.api.aiCall('openai', 'gpt-6-luna', C.chatBuildRequest({system: 's', contents: [{role: 'user', parts: [{text: '안녕'}]}]}));
  assert.equal(C.chatParseResponse(j).text, '네');
  assert.equal(t.fetches[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(t.fetches[0].init.headers.Authorization, 'Bearer ' + OA);
  assert.equal(JSON.parse(t.fetches[0].init.body).model, 'gpt-6-luna');
  await assert.rejects(() => t.api.aiCall('claude', '', {contents: []}), e => e.status === 401);
});

test('화면 저장: 기본 AI 바꾸기는 키를 지우지 않고 칸만 바꾼다', async () => {
  const t = await load({ai: {key: GM, model: 'gemini-3.5-flash'}, aiMore: {openai: {key: OA, model: 'gpt-6-luna'}, claude: {key: CL, model: ''}}});
  await t.api.aiSetPrimary('openai');
  assert.deepEqual(t.db.ai, {key: OA, model: 'gpt-6-luna'});
  assert.deepEqual(Object.keys(t.db.aiMore).sort(), ['claude', 'gemini']);
  assert.equal(t.api.aiConnected()[0].id, 'openai');
  assert.match(t.toasts.at(-1), /ChatGPT/);
});

test('화면 저장: 기본 키 없이 남은 추가 키는 쓰지 않는다(다른 사람 키가 섞이지 않게)', async () => {
  const t = await load({aiMore: {openai: {key: OA, model: ''}}});
  assert.deepEqual(J(t.api.aiConnected()), []);
  assert.equal(t.api.aiReady(), false);
});
