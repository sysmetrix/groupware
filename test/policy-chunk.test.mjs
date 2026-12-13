// v1.167: 정책 동향 묶음 분리. 본 번들에서 정책 조각이 빠지고, 별도 묶음이 SHA-256 으로 이어지며, 자리표시 동작이 맞는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {assemble, readSources, finalizeChunk} from '../scripts/live-build.mjs';
import {stubSource, SHA_TOKEN} from '../scripts/lib/policy-chunk.mjs';

const EXPORTS = ['polAgeInput', 'polCustomInput', 'polFilterInput', 'polInsightInput', 'polMemoInput', 'polSecChange', 'policyGovNews', 'policyHomeHtml', 'policyHomeKick', 'policyHomeTopic', 'policyNavCount', 'policySyncIngest', 'vPolicy'];
const BROWSER = new Set(['AbortController', 'Array', 'Blob', 'Boolean', 'Date', 'DecompressionStream', 'Error', 'JSON', 'Map', 'Math', 'Number', 'Object', 'Promise', 'Response', 'Set', 'String', 'TextDecoder', 'Uint8Array', '__polKey', 'clearInterval', 'clearTimeout', 'confirm', 'encodeURIComponent', 'fetch', 'setInterval', 'setTimeout', 'undefined', 'window']);

const asmSources = await readSources(fileURLToPath(new URL('..', import.meta.url)));
const asm = assemble(asmSources, {chunk: true});

test('정책 묶음: 바깥이 쓰는 이름 13개만 내보내고, 쓰는 본 번들 이름·브라우저 이름이 예상 밖으로 늘지 않는다', () => {
  const c = asm.policyChunk;
  assert.deepEqual(c.exports, [...EXPORTS].sort());
  assert.deepEqual(c.residual.filter(n => !BROWSER.has(n)), [], '브라우저 기본 이름이 아닌 것이 섞였다(본 번들 이름이면 needs 에 들어가야 한다)');
  assert.ok(c.acts.includes('polTopic') && c.acts.includes('hmPolTopic') && c.acts.length > 40);
  assert.ok(!c.needs.includes('currentKey'), 'currentKey 는 값 복사가 아니라 호출(__polKey)로 읽는다');
  assert.match(c.src, /__polKey\(\)/);
});

test('본 번들에는 정책 조각이 없고 자리표시와 해시 자리만 있다', () => {
  assert.doesNotMatch(asm.bundle, /function polCtx\(/);
  assert.doesNotMatch(asm.bundle, /function policyLoad\(/);
  assert.equal(asm.bundle.split(SHA_TOKEN).length, 2, '해시 자리는 한 곳');
  assert.match(asm.bundle, /function vPolicy\(\)/);
  const mono = assemble(asmSources, {});
  assert.match(mono.bundle, /function policyLoad\(/, '기본 조립(시험·검사용)은 한 덩어리 그대로');
  assert.equal(mono.policyChunk, null);
});

test('finalizeChunk: 파일 이름의 해시와 내용이 같고 본 번들이 그 해시를 부른다', async () => {
  const f = await finalizeChunk(asm, {minify: false});
  assert.equal(f.chunk.file, `gw-policy-${f.chunk.sha256}.js`);
  assert.equal(crypto.createHash('sha256').update(f.chunk.text).digest('hex'), f.chunk.sha256);
  assert.ok(f.bundle.includes(f.chunk.sha256) && !f.bundle.includes(SHA_TOKEN));
});

// 자리표시 동작: 가짜 환경에서 본 번들 쪽 코드만 실행한다.
async function stubEnv({text, sha = null, fail = false}) {
  const hash = sha || crypto.createHash('sha256').update(text).digest('hex');
  const ctx = {
    S: {view: 'policy'}, R: {POLICY_TOPICS: ['기본']}, HOME_ACTS: {}, painted: [], toasts: [], got: null,
    pgh: t => `<h1>${t}</h1>`, esc: s => String(s), renderNav() { ctx.painted.push('nav'); }, renderMain() { ctx.painted.push('main'); }, homeInfoRefresh() { ctx.painted.push('home'); },
    logError() {}, toast(m) { ctx.toasts.push(m); },
    TextEncoder, Response, AbortController, setTimeout, clearTimeout, Promise, Array, Uint8Array, crypto: crypto.webcrypto,
    fetch: async url => { ctx.fetched = url; return fail ? {ok: false, status: 404, text: async () => ''} : {ok: true, status: 200, text: async () => text}; },
  };
  ctx.window = ctx; ctx.BWYFGW_DEMO = true;
  vm.createContext(ctx);
  const code = stubSource({exports: EXPORTS, acts: ['polTab'], needs: [], usesKey: false}).split(SHA_TOKEN).join(hash);
  vm.runInContext(`(function(){ ${code}\nthis.api = {polChunkLoad, vPolicy, policyHomeHtml, policyHomeKick, policyHomeTopic, policyGovNews, policyNavCount, policySyncIngest, polFilterInput, POLCH}; }).call(this)`, ctx);
  return ctx;
}
const FAKE = 'window.BWYFGW_POLCH = function (B) { return {vPolicy: () => "<p>정책</p>", policyHomeHtml: () => "<b>카드</b>", policyHomeKick: () => "kick", policyHomeTopic: () => "t", policyGovNews: () => "n", policyNavCount: () => ({n: 2}), policySyncIngest: (...a) => { B.got = a; return 1; }, polFilterInput: () => "f", polAgeInput() {}, polCustomInput() {}, polInsightInput() {}, polMemoInput() {}, polSecChange() {}}; };';

test('자리표시: 묶음이 없을 때의 값과, 받은 뒤 묶음으로 넘기는 동작', async () => {
  const ctx = await stubEnv({text: FAKE});
  const a = ctx.api;
  assert.equal(a.policyHomeHtml(), '');
  assert.equal(a.policyHomeTopic(), '기본');
  assert.equal(a.policyGovNews('x'), null);
  assert.equal(a.policyNavCount(), null);
  assert.equal(a.polFilterInput(), undefined);
  a.policySyncIngest([1], true); // 묶음이 오기 전 값은 기억해 두었다가 받은 뒤 넘긴다
  assert.match(a.vPolicy(), /불러오는 중/);
  await a.polChunkLoad();
  assert.ok(ctx.fetched.endsWith('.js') && ctx.fetched.includes('gw-policy-'));
  assert.equal(a.vPolicy(), '<p>정책</p>');
  assert.equal(a.policyHomeHtml(), '<b>카드</b>');
  assert.equal(a.policyNavCount().n, 2);
  assert.deepEqual(ctx.painted.sort(), ['main', 'nav']);
});

test('자리표시: 해시가 다른 묶음은 실행하지 않고 오류와 다시 시도를 보인다', async () => {
  const ctx = await stubEnv({text: FAKE, sha: 'a'.repeat(64)});
  await assert.rejects(ctx.api.polChunkLoad(), /무결성/);
  assert.match(ctx.api.vPolicy(), /불러오지 못했습니다[\s\S]*polChunkRetry/);
  assert.equal(ctx.window.BWYFGW_POLCH, undefined, '검증 전에는 실행하지 않는다');
});

test('자리표시: 받기에 실패해도 화면 처리기는 알림을 보이고 멈추지 않는다', async () => {
  const ctx = await stubEnv({text: FAKE, fail: true});
  await ctx.HOME_ACTS.polTab(null, 'x', null);
  assert.equal(ctx.toasts.length, 1);
  assert.ok(ctx.HOME_ACTS.polTab.lazy, '처리기는 받는 동안의 자리표시');
});
