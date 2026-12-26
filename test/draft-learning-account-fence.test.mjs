import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../src/live/wc/drafting/draft-engine.js', import.meta.url), 'utf8');
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return {promise, resolve, reject}; };
const doc = id => ({docId: id, title: id + ' 계획', form: '일반기안문', tiKeyCode: 'other'});
function harness() {
  const lists = [], reads = [], stores = new Map(), progress = [];
  const ctx = {currentKey: 'A', sessionKey: 'A', S: {apEpoch: 0}, POLICY: {}, logError() {}, toast() {},
    getUserKey() { return ctx.sessionKey; },
    GW: {submittedRange() { const d = deferred(); lists.push(d); return d.promise; }},
    store: {get() { return stores.get(ctx.currentKey) || null; }, set(k, v) { stores.set(ctx.currentKey, v); return true; }},
    readForTest(item) { const d = deferred(); reads.push({item, ...d}); return d.promise; }};
  const first = source.slice(source.indexOf('  // ---------- 학습 데이터 저장소 ----------'), source.indexOf('  // ---------- 결과보고 대상'));
  const body = first.replace(/  async function readDocPattern\(it[^\n]*\) \{[\s\S]*?\n  \}\n\s*  \/\/ 아직 학습하지/, '  async function readDocPattern(it, {xml = false} = {}) { return readForTest(it); }\n\n  // 아직 학습하지');
  assert.notEqual(first, body);
  const api = runInNewContext(body + '\nfunction getPendingPlansList() {}\nlearningListeners.add(p => onProgress(p));\n({learnPatterns, getPendingPlansList, progress: () => learningProgress, switchTo: (key, epoch) => { currentKey = key; S.apEpoch = epoch; setSessionKey(key); }, setKeyOnly: key => setSessionKey(key)})', {...ctx, onProgress: p => progress.push(p), setSessionKey: key => { ctx.currentKey = key; ctx.sessionKey = key; }});
  // The VM owns its globals; use its own context as the mutable session object.
  return {ctx: api, lists, reads, stores, progress};
}

 test('stale listing cannot populate cache or read after a switch', async () => {
  const h = harness(), old = h.ctx.learnPatterns(); h.ctx.switchTo('B', 1); const fresh = h.ctx.learnPatterns();
  assert.equal(h.lists.length, 2); h.lists[0].resolve({docs: [doc('old')]});
  assert.match((await old).errMsg, /중단/); assert.equal(h.reads.length, 0); assert.equal(Object.keys(h.ctx.getPendingPlansList.sub).length, 0);
  h.lists[1].resolve({docs: []}); assert.equal((await fresh).errors, 0);
});
 test('old reads cannot save, report or clear a newer task', async () => {
  const h = harness(), old = h.ctx.learnPatterns({conc: 1}); h.lists[0].resolve({docs: [doc('old'), doc('old2')]}); await new Promise(setImmediate);
  assert.equal(h.reads.length, 1); h.ctx.switchTo('B', 1); const fresh = h.ctx.learnPatterns(); h.lists[1].resolve({docs: [doc('new')]}); await new Promise(setImmediate);
  const before = h.progress.length; h.reads[0].resolve({id: 'old', body: 'private'}); assert.match((await old).errMsg, /중단/);
  assert.equal(h.progress.length, before); assert.equal(h.stores.has('B'), false); const same = h.ctx.learnPatterns(); assert.equal(h.lists.length, 2);
  h.reads[1].resolve({id: 'new', body: 'new'}); assert.equal((await fresh).done, 1); assert.equal((await same).done, 1);
  assert.deepEqual(Object.keys(h.stores.get('B').docs), ['new']); assert.equal(h.reads.length, 2);
});
 test('return to same account in a new generation does not reuse old work', async () => {
  const h = harness(), old = h.ctx.learnPatterns(); h.ctx.switchTo('B', 1); h.ctx.switchTo('A', 2); const fresh = h.ctx.learnPatterns();
  assert.equal(h.lists.length, 2); h.lists[0].resolve({docs: [doc('old')]}); assert.match((await old).errMsg, /중단/);
  h.lists[1].resolve({docs: []}); assert.equal((await fresh).errors, 0);
});
 test('login mismatch stops work before storage switches', async () => {
  const h = harness(), old = h.ctx.learnPatterns(); h.ctx.setKeyOnly('B'); h.lists[0].resolve({docs: [doc('old')]});
  assert.match((await old).errMsg, /중단/); assert.equal(h.reads.length, 0);
});

test('normal learning reports saved, failed and remaining counts', async () => {
  const h = harness(), work = h.ctx.learnPatterns({limit: 2, conc: 1});
  h.lists[0].resolve({docs: [doc('one'), doc('two'), doc('three')]});
  await new Promise(setImmediate);
  h.reads[0].resolve({id: 'one'});
  await new Promise(setImmediate);
  h.reads[1].resolve({err: '읽기 실패'});
  const result = await work;
  assert.deepEqual({...result}, {done: 1, errors: 1, left: 1});
  assert.deepEqual(Object.keys(h.stores.get('A').docs), ['one']);
  assert.deepEqual({...h.progress.at(-1)}, {phase: 'reading', done: 1, errors: 1, total: 2});
});
