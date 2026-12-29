// v1.167: 정책 동향 묶음 분리. 본 번들에서 정책 조각이 빠지고, 별도 묶음이 SHA-256 으로 이어지며, 자리표시 동작이 맞는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {assemble, readSources, finalizeChunk} from '../scripts/live-build.mjs';
import {stubSource, SHA_TOKEN} from '../scripts/lib/policy-chunk.mjs';

const EXPORTS = ['reportEditorSync', 'reportEnsure', 'reportState', 'reportStatus', 'vBriefing', 'vOverview', 'vReport', 'polAgeInput', 'polCustomInput', 'polFilterInput', 'polInsightInput', 'polMemoInput', 'polSecChange', 'policyGovNews', 'policyGovRefresh', 'policyHomeHtml', 'policyHomeKick', 'policyHomeTopic', 'policyNavCount', 'policySyncIngest', 'vPolicy', 'kpiEnsure', 'vKpi', 'openRecorder', 'recAbort', 'recPopup', 'recPrep'];
const BROWSER = new Set(['NaN', 'AbortController', 'Array', 'Blob', 'Boolean', 'CSS', 'Date', 'DecompressionStream', 'Error', 'JSON', 'Map', 'Math', 'MutationObserver', 'Number', 'Object', 'Promise', 'Response', 'Set', 'String', 'TextDecoder', 'URL', 'URLSearchParams', 'Uint8Array', 'WeakMap', 'WeakSet', '__polKey', 'clearInterval', 'clearTimeout', 'confirm', 'document', 'encodeURIComponent', 'fetch', 'getComputedStyle', 'setInterval', 'setTimeout', 'undefined', 'window']);

const asmSources = await readSources(fileURLToPath(new URL('..', import.meta.url)));
const asm = assemble(asmSources, {chunk: true});

test('정책 묶음: 바깥이 쓰는 이름만 내보내고, 쓰는 본 번들 이름·브라우저 이름이 예상 밖으로 늘지 않는다', () => {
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
    S: {view: 'policy'}, R: {OUTLOOK_DEFAULT_TOPIC: '기본'}, HOME_ACTS: {}, painted: [], toasts: [], got: null,
    pgh: t => `<h1>${t}</h1>`, esc: s => String(s), renderNav() { ctx.painted.push('nav'); }, renderMain() { ctx.painted.push('main'); }, homeInfoRefresh() { ctx.painted.push('home'); },
    getUserKey: () => ctx.who || 'a', logError() {}, toast(m) { ctx.toasts.push(m); }, currentKey: 'a',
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

test('자리표시: 묶음을 받는 사이 계정이 바뀌면 앞 계정의 할 일 목록을 넘기지 않는다', async () => {
  const text = FAKE.replace('B.got = a;', 'window.got = a;'), same = await stubEnv({text}), other = await stubEnv({text});
  for (const c of [same, other]) c.api.policySyncIngest([1], true);
  other.currentKey = 'b';
  await same.api.polChunkLoad(); await other.api.polChunkLoad();
  assert.equal(same.got[1], true); assert.equal(other.got, null);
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

// v1.174: 정책 계산 모듈(policy-model.mjs)도 본 번들에서 빼 정책 묶음 안에 넣는다.
import * as policyModel from '../src/live/policy-model.mjs';
import * as outlookModel from '../src/live/outlook-model.mjs';

test('정책 계산 모듈은 본 번들에 없고 정책 묶음 안에 있으며, 묶음의 R 은 본 번들 R 과 합쳐진다', () => {
  assert.doesNotMatch(asm.bundle, /function policyBillsParse\(/);
  assert.doesNotMatch(asm.bundle, /const POLICY_TOPICS = \[/);
  assert.match(asm.policyChunk.src, /function policyBillsParse\(/);
  assert.match(asm.policyChunk.src, /const R = Object\.freeze\(\{\.\.\.__R0, \.\.\.__PM\}\)/);
  assert.match(asm.policyChunk.src, /const __R0 = B\.R;/);
  const mono = assemble(asmSources, {});
  assert.match(mono.bundle, /function policyBillsParse\(/, '기본 조립(시험·검사용)은 한 덩어리 그대로');
});

test('본 번들 R 에는 정책 모델 이름이 없고(tdMetaCompose 는 묶음이 꺼내 쓰므로 있다), 본 번들 코드는 옮긴 이름을 쓰지 않는다', () => {
  const m = asm.bundle.match(/window\.BWYFGW_REPORT = Object\.freeze\(\{([^}]*)\}\)/)[1];
  assert.doesNotMatch(m, /\bpolicyBillsParse\b|\bPOLICY_TOPICS\b/);
  assert.match(m, /\btdMetaCompose\b/);
  assert.ok(Object.keys(policyModel).length > 100, '정책 모델 이름 수');
});

test('기본 주제(본 번들)는 정책 모델의 첫 주제와 같다', () => {
  const t = policyModel.POLICY_TOPICS[0], d = outlookModel.OUTLOOK_DEFAULT_TOPIC;
  assert.equal(d.id, t.id); assert.equal(d.label, t.label); assert.deepEqual([...d.words], [...t.words]);
});

test('모델을 분리한 묶음은 한 번 실행하면 R 에 정책 모델 이름이 들어 있다(합성 실행)', async () => {
  const f = await finalizeChunk(asm, {minify: false});
  const ctx = {window: {}};
  vm.createContext(ctx);
  vm.runInContext(f.chunk.text, ctx);
  assert.equal(typeof ctx.window.BWYFGW_POLCH, 'function');
  let seen = null;
  const R0 = {tdMetaCompose: (memo, meta) => memo + JSON.stringify(meta), kstNow: () => ({date: '2026-12-14'})};
  const B = new Proxy({R: R0}, {get: (t, k) => (k in t ? t[k] : (k === 'HOME_ACTS' ? {} : k === 'S' ? {policy: null, settings: {}, view: 'home'} : () => ({})))});
  try { ctx.window.BWYFGW_POLCH(B); } catch (e) { seen = e; }
  // 실행 중 오류가 나도 R 합치기(__PM) 단계까지는 지나야 한다: 오류가 R/__PM/tdMetaCompose 관련이면 실패
  assert.doesNotMatch(String(seen && seen.message), /__PM|__R0|tdMetaCompose|is not defined.*policy[A-Z]/);
});

test('빌드 검사: 정책 모델이 본 번들 이름을 새로 쓰거나, 본 번들이 정책 모델 이름을 쓰면 빌드가 멈춘다', () => {
  const pm2 = asmSources.policyModel + '\nexport function polBadUse() { return someBriefingOnly(1); }\n';
  const bad1 = {...asmSources, policyModel: pm2, briefing: asmSources.briefing.replace(asmSources.policyModel, pm2)}; // 모델 원문은 briefing 안에 정확히 한 번 있어야 분리된다
  assert.throws(() => assemble(bad1, {chunk: true}), /찾을 수 없는 이름을 씁니다: someBriefingOnly/);
  const bad2 = {...asmSources, template: asmSources.template.replace('const GW = window.BWYFGW', 'const __x = R.policyBillsParse; const GW = window.BWYFGW')};
  assert.throws(() => assemble(bad2, {chunk: true}), /본 번들이 아직 씁니다: policyBillsParse/);
});

// ---------- v1.261: 반복 작업 기록기도 같은 묶음에 싣는다 ----------
import fs from 'node:fs';
import {RECORDER_PARTS} from '../scripts/lib/policy-chunk.mjs';

test('기록기: 실행·화면·판정은 묶음에만 있고, 위험 단추 판정과 저장한 작업 목록은 본 번들에 있다', () => {
  for (const n of ['async function recPlay(', 'function rcFinish(']) { assert.ok(asm.policyChunk.src.includes(n), n + ' 묶음'); assert.ok(!asm.bundle.includes(n), n + ' 본 번들'); }
  for (const n of ['const recDanger = ', 'const REC_DANGER = ', 'const macroLoad = ', 'function recCommands(']) { assert.ok(asm.bundle.includes(n), n + ' 본 번들'); assert.ok(!asm.policyChunk.src.includes(n), n + ' 묶음'); }
  assert.ok(asm.policyChunk.needs.includes('recDanger') && asm.policyChunk.needs.includes('installGuard'), '기록기는 본 번들의 차단 규칙을 받아 쓴다');
  for (const n of ['openRec', 'recGo', 'recPlay', 'recImportText']) assert.ok(asm.policyChunk.acts.includes(n), n);
  const wc = new URL('../src/live/wc/', import.meta.url), man = JSON.parse(fs.readFileSync(new URL('manifest.json', wc), 'utf8')).parts;
  assert.deepEqual(man.filter(f => /^safety\/recorder/.test(f)), ['safety/recorder-guard.js', ...RECORDER_PARTS], '새 기록기 조각은 어디에 둘지 RECORDER_PARTS 에 정한다');
});

test('기록기 자리표시: 묶음이 없으면 멈추기·새 창 따라가기는 아무 일도 하지 않고, 열기는 묶음을 받은 뒤 한 번 실행한다', async () => {
  const text = 'window.BWYFGW_POLCH = function (B) { const n = {open: 0, prep: []}; window.seen = n; return {vPolicy: () => "", openRecorder: () => { n.open++; }, recPrep: id => { n.prep.push(id); }, recAbort: () => { n.abort = 1; }, recPopup: w => { n.popup = w; }}; };';
  const code = hash => stubSource({exports: ['vPolicy', 'openRecorder', 'recPrep', 'recAbort', 'recPopup'], acts: ['recPlay'], needs: [], usesKey: false}).split(SHA_TOKEN).join(hash);
  const run = async (ctx, hash) => vm.runInContext(`(function(){ ${code(hash)}\nthis.rec = {openRecorder, recPrep, recAbort, recPopup}; }).call(this)`, ctx);
  const ok = await stubEnv({text}); await run(ok, crypto.createHash('sha256').update(text).digest('hex'));
  assert.equal(ok.rec.recAbort(), undefined); assert.equal(ok.rec.recPopup({}), undefined); assert.equal(ok.seen, undefined, '이 둘은 묶음을 부르지도 않는다');
  await ok.rec.recPrep('m1'); assert.deepEqual([...ok.seen.prep], ['m1']); assert.match(ok.toasts[0], /불러오는 중/);
  ok.rec.openRecorder(); assert.equal(ok.seen.open, 1, '받은 뒤에는 바로 연다'); ok.rec.recAbort(); assert.equal(ok.seen.abort, 1);
  const hash = crypto.createHash('sha256').update(text).digest('hex'), two = await stubEnv({text}); await run(two, hash);
  await Promise.all([two.rec.recPrep('m1'), two.rec.openRecorder(), two.rec.recPrep('m2')]); assert.deepEqual([[...two.seen.prep], two.seen.open], [['m2'], 0], '받는 동안 여러 번 누르면 마지막 것만 한 번');
  const sw = await stubEnv({text}); await run(sw, hash); const wait = sw.rec.recPrep('m1'); sw.currentKey = 'b'; await wait; assert.deepEqual([...sw.seen.prep], [], '계정이 바뀌면 앞 계정의 요청을 버린다');
  for (const [now, n] of [[0, 1], [7, 0]]) { const ov = await stubEnv({text}); let m = 3; ov.overlayMark = () => m; ov.overlayLive = x => x === m; await run(ov, hash); const w = ov.rec.recPrep('m1'); m = now; await w; assert.equal(ov.seen.prep.length, n, now ? '그 사이 연 다른 창을 닫지 않는다' : '메뉴가 닫힌 것은 괜찮다'); }
  const no = await stubEnv({text, fail: true}); await run(no, 'a'.repeat(64));
  await no.rec.openRecorder(); assert.match(no.toasts.at(-1), /반복 작업 기록기를 불러오지 못했습니다/);
  no.toasts.length = 0; await no.HOME_ACTS.recPlay(null, 'x', null); assert.deepEqual(no.toasts.length, 1); assert.match(no.toasts[0], /반복 작업 기록기/, '정책 동향이 아니라 기록기라고 알린다');
});

// ---------- v1.267: 흐름·보고 화면도 같은 묶음에 싣는다 ----------
test('흐름·보고: 화면 조각과 계산 모듈은 묶음에만 있고, 묶음 안의 계산은 본 번들 함수를 R 에서 꺼내 쓴다', () => {
  for (const n of ['function reportBuildStructured(', 'function makeWeekly(', 'function openHomeBriefModal(']) { assert.ok(asm.policyChunk.src.includes(n), n + ' 묶음'); assert.ok(!asm.bundle.includes(n), n + ' 본 번들'); }
  const uses = asm.policyChunk.src.match(/const \{([^}]*)\} = R;/)[1].split(', ');
  for (const n of ['tdMetaCompose', 'cleanTitle', 'budgetRate', 'deptGraph']) { assert.ok(uses.includes(n), n); assert.ok(asm.shipped.includes(n), n + ' 은 본 번들 R 에도 있어야 한다'); }
  assert.deepEqual(uses.filter(n => !asm.shipped.includes(n)), []);
  for (const n of ['homeBriefOpen', 'richBrief', 'mkWeekly', 'dlWeeklyHwpx']) assert.ok(asm.policyChunk.acts.includes(n), n);
});

test('흐름·보고 자리표시: 받는 동안 안내를 보이고, 받으면 그 화면을 다시 그리며, 실패하면 다시 시도를 보인다', async () => {
  const text = 'window.BWYFGW_POLCH = function (B) { return {vReport: () => "<p>보고서</p>", vOverview: () => "<p>실적</p>", vBriefing: () => "<p>브리핑</p>", reportEnsure: () => "읽음"}; };';
  const hash = crypto.createHash('sha256').update(text).digest('hex');
  const load = (ctx, sha) => vm.runInContext(`(function(){ ${stubSource({exports: EXPORTS, acts: ['homeBriefOpen', 'mkWeekly'], needs: [], usesKey: false}).split(SHA_TOKEN).join(sha)}\nthis.rp = {vReport, vOverview, vBriefing, reportEnsure, reportState, polChunkLoad}; }).call(this)`, ctx);
  for (const [view, name, done] of [['report', 'vReport', '보고서'], ['overview', 'vOverview', '실적'], ['briefing', 'vBriefing', '브리핑']]) {
    const c = await stubEnv({text}); c.S.view = view; load(c, hash);
    assert.equal(c.rp.reportEnsure(), undefined); assert.equal(c.rp.reportState(), undefined);
    assert.match(c.rp[name](), /불러오는 중/); await c.rp.polChunkLoad();
    assert.ok(c.painted.includes('main'), '받으면 다시 그린다'); assert.equal(c.rp[name](), `<p>${done}</p>`); assert.equal(c.rp.reportEnsure(), '읽음');
  }
  const no = await stubEnv({text, fail: true}); no.S.view = 'report'; load(no, hash);
  no.S.weekly = '□ 업무 <실적>'; no.esc = s => String(s).replace(/</g, '&lt;'); no.rp.vReport(); await assert.rejects(no.rp.polChunkLoad()); assert.ok(no.painted.includes('main'));
  no.fetched = ''; assert.match(no.rp.vReport(), /화면을 불러오지 못했습니다[\s\S]*polChunkRetry/); assert.match(no.rp.vReport(), /<textarea readonly[^>]*>□ 업무 &lt;실적>/, '받지 못해도 저장된 초안은 읽을 수 있다'); assert.doesNotMatch(no.rp.vOverview(), /textarea/);
  assert.equal(no.fetched, '', '실패한 뒤 다시 그릴 때마다 또 받지 않는다');
  await no.HOME_ACTS.mkWeekly(null, '', null); assert.match(no.toasts.at(-1), /보고 화면을 불러오지 못했습니다/);
});

test('오늘 브리핑 자리표시: 받는 중임을 알리고 연 뒤, 그 사이 계정이나 연 창이 바뀌면 열지 않는다', async () => {
  const text = 'window.BWYFGW_POLCH = function (B) { B.HOME_ACTS.homeBriefOpen = () => { B.HOME_ACTS.opened = (B.HOME_ACTS.opened || 0) + 1; }; return {}; };';
  const hash = crypto.createHash('sha256').update(text).digest('hex');
  const run = async (change, who) => {
    const c = await stubEnv({text}); c.who = who; c.nav = 1; c.navIndex = () => c.nav; let m = 0; c.overlayMark = () => m; c.overlayLive = x => x === m;
    vm.runInContext(`(function(){ ${stubSource({exports: [], acts: ['homeBriefOpen'], needs: ['HOME_ACTS'], usesKey: false}).split(SHA_TOKEN).join(hash)} }).call(this)`, c);
    const w = c.HOME_ACTS.homeBriefOpen(null, '', null); assert.match(c.toasts[0], /브리핑을 불러오는 중/); change(c, v => { m = v; }); await w; return c.HOME_ACTS.opened || 0;
  };
  assert.equal(await run(() => {}), 1);
  assert.equal(await run(c => { c.currentKey = 'b'; }), 0);
  assert.equal(await run((c, set) => set(5)), 0);
  assert.equal(await run(c => { c.who = 'b'; }), 0, '비서가 아직 앞 계정 자료를 들고 있어도 실제 로그인 계정이 바뀌면 하지 않는다');
  assert.equal(await run(c => { c.S.view = 'mail'; }), 0, '다른 메뉴로 갔으면 열지 않는다');
  assert.equal(await run(c => { c.nav = 2; }), 0, '다른 메뉴에 갔다 돌아왔어도 열지 않는다');
  assert.equal(await run(() => {}, 'b'), 0, '비서 자료와 로그인 계정이 처음부터 다르면 하지 않는다');
  assert.equal(await run(c => { c.S.open = true; }), 0, '비서를 닫거나 새로 열었으면 하지 않는다');
});

test('미리 받기: 보관본이 없으면 받아서 보관만 하고 실행하지 않으며, 다음에는 인터넷 없이 연다', async () => {
  const text = 'window.ran = (window.ran || 0) + 1; window.BWYFGW_POLCH = function () { return {vPolicy: () => "정책"}; };', hash = crypto.createHash('sha256').update(text).digest('hex');
  const c = await stubEnv({text}), box = new Map(['a', 'b', 'c'].map(k => ['/bwyfgw-pol/' + k, new Response('옛것')]));
  c.caches = {open: async () => ({match: async k => box.get(k)?.clone(), keys: async () => [...box.keys()], delete: async k => box.delete(k), put: async (k, r) => { box.set(k, r); }})};
  let n = 0; const get = c.fetch, timers = []; c.fetch = async u => { n++; return get(u); };
  const real = c.setTimeout; c.setTimeout = (fn, ms) => { if (ms !== 8000) return real(fn, ms); timers.push(fn); };
  vm.runInContext(`(function(){ ${stubSource({exports: ['vPolicy'], acts: [], needs: [], usesKey: false}).split(SHA_TOKEN).join(hash)}\nthis.k = {polChunkLoad, vPolicy}; }).call(this)`, c);
  assert.equal(timers.length, 1); await timers[0]();
  assert.equal(n, 1); assert.deepEqual([...box.keys()], ['/bwyfgw-pol/b', '/bwyfgw-pol/c', '/bwyfgw-pol/' + hash], '앞 판은 두 개까지 남긴다'); assert.equal(c.ran, undefined, '실행은 하지 않는다');
  await timers[0](); assert.equal(n, 1, '이미 있으면 또 받지 않는다');
  c.fetch = async () => { throw new Error('인터넷 막힘'); };
  await c.k.polChunkLoad(); assert.equal(c.ran, 1); assert.equal(c.k.vPolicy(), '정책');
});

test('미리 받기와 화면 열기가 겹치면 한 번만 받고, 받은 뒤 첫 그리기 전에 보던 자리를 넣는다', async () => {
  const text = 'window.BWYFGW_POLCH = function () { return {vReport: () => "보고서"}; };', hash = crypto.createHash('sha256').update(text).digest('hex');
  const c = await stubEnv({text}), log = [], timers = []; c.S.view = 'report';
  c.caches = {open: async () => ({match: async () => undefined, keys: async () => [], delete: async () => {}, put: async () => {}})};
  let n = 0; const get = c.fetch, real = c.setTimeout; c.fetch = async u => { n++; return get(u); }; c.setTimeout = (fn, ms) => { if (ms !== 8000) return real(fn, ms); timers.push(fn); };
  c.navLateSet = () => { log.push('자리'); return {}; }; c.navAfter = () => log.push('뒤처리'); c.renderMain = () => log.push('그리기');
  vm.runInContext(`(function(){ ${stubSource({exports: ['vReport'], acts: [], needs: [], usesKey: false}).split(SHA_TOKEN).join(hash)}\nthis.k = {polChunkLoad}; }).call(this)`, c);
  await Promise.all([timers[0](), c.k.polChunkLoad()]);
  assert.equal(n, 1); assert.deepEqual(log, ['자리', '그리기', '뒤처리']);
});
