// 큰 자료(정책 동향)를 IndexedDB로 옮기기: 옮기는 중·실패·계정 전환에서 자료가 남는지(v1.283)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../src/live/wc/core/storage.js', import.meta.url), 'utf8');
const key = (k, u = 'A') => `bwyfgw:wc:${u}:${k}`;
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };

/** IndexedDB 흉내: disk 는 '새로 고침' 뒤에도 남는다. fail: open 실패, abort: 쓰기 실패. */
function fakeIdb(disk, {fail = false, abort = false} = {}) {
  const later = f => setImmediate(f);
  const db = {objectStoreNames: {contains: () => true}, transaction() {
    const tx = {objectStore: () => ({
      get(k) { const rq = {}, v = disk.has(k) ? structuredClone(disk.get(k)) : undefined; later(() => { rq.result = v; rq.onsuccess && rq.onsuccess(); }); return rq; },
      put(v, k) { const c = structuredClone(v); later(() => { if (abort) return tx.onabort && tx.onabort(); disk.set(k, c); tx.oncomplete && tx.oncomplete(); }); },
      delete(k) { later(() => { disk.delete(k); tx.oncomplete && tx.oncomplete(); }); },
    })};
    return tx;
  }};
  return {open() { const rq = {}; later(() => { if (fail) return rq.onerror(); rq.result = db; rq.onsuccess(); }); return rq; }};
}
function boot({ls = new Map(), disk = new Map(), user = 'A', idb = {}, S} = {}) {
  const who = {user};
  const localStorage = new Proxy({getItem: k => ls.get(k) ?? null, setItem: (k, v) => { ls.set(k, String(v)); }, removeItem: k => { ls.delete(k); }}, {ownKeys: () => [...ls.keys()], getOwnPropertyDescriptor: () => ({enumerable: true, configurable: true})});
  const ctx = vm.createContext({console, localStorage, indexedDB: fakeIdb(disk, idb), setTimeout, sessionStorage: {getItem: () => (who.user ? JSON.stringify({ucUserInfo: {empSeq: who.user}}) : null)}, window: {addEventListener() {}}, previewCache: new Map(), routingFailAt: 0, toast() {}});
  vm.runInContext(src + ';globalThis.api={S,store,idbWait,switchUserStorage};', ctx);
  if (S) Object.assign(ctx.api.S, S);
  return {...ctx.api, ls, disk};
}
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
const CACHE = {pop: {ok: 1}, 'bill:청소년': {at: 1, rows: [{id: 'x'}]}};

test('localStorage 에 있던 정책 자료는 IndexedDB에 적힌 뒤 지워지고, 새로 고쳐도 그대로 읽힌다', async () => {
  const ls = new Map([[key('policyCache'), JSON.stringify(CACHE)], [key('policyPopG'), '{"v":2}'], [key('chatHist'), '["h"]']]);
  const a = boot({ls});
  assert.ok(ls.has(key('policyCache')), '적히기 전에는 지우지 않는다');
  await a.idbWait(); await settle();
  assert.ok(!ls.has(key('policyCache')) && !ls.has(key('policyPopG'))); assert.ok(ls.has(key('chatHist')));
  same(a.disk.get(key('policyCache')), CACHE);
  const b = boot({ls, disk: a.disk}); await b.idbWait();
  same(b.store.get('policyCache', null), CACHE); same(b.store.get('policyPopG', null), {v: 2});
});

test('IndexedDB를 열지 못하거나 쓰지 못하면 localStorage 의 자료가 남는다', async () => {
  for (const idb of [{fail: true}, {abort: true}]) {
    const ls = new Map([[key('policyCache'), JSON.stringify(CACHE)]]), a = boot({ls, idb});
    await a.idbWait(); await settle();
    same(a.store.get('policyCache', null), CACHE); await settle();
    same(JSON.parse(ls.get(key('policyCache'))), CACHE);
    a.store.set('patterns', {docs: {n: 1}}); await settle();
    same(JSON.parse(ls.get(key('patterns'))), {docs: {n: 1}}, '새로 적은 자료도 잃지 않는다');
  }
});

test('쓰기에 실패해 localStorage 에 남긴 새 값은 다음에 열 때 이전 값에 밀리지 않는다', async () => {
  for (const k of ['patterns', 'routing', 'policyCache', 'policyPopG']) {
    const disk = new Map([[key(k), {v: 'old'}]]), ls = new Map(), a = boot({ls, disk, idb: {abort: true}});
    await a.idbWait(); a.store.set(k, {v: 'new'}); await settle();
    const b = boot({ls, disk}); await b.idbWait(); await settle();
    same(b.store.get(k, null), {v: 'new'}); same(disk.get(key(k)), {v: 'new'}); assert.ok(!ls.has(key(k)));
  }
});

test('보관함을 읽기 전에 적은 값은 보관하던 자료와 합치고, 빈 화면 상태는 버린다', async () => {
  const disk = new Map([[key('policyCache'), CACHE], [key('patterns'), {docs: {old: 1, both: 1}}], [key('routing'), {v: 'old'}]]);
  const a = boot({disk, S: {policy: {cache: {}}}});
  a.store.set('policyCache', {}); a.store.set('patterns', {docs: {both: 2, now: 1}}); a.store.set('routing', {v: 'new'});
  await a.idbWait(); await settle();
  same(a.store.get('policyCache', null), CACHE); same(disk.get(key('policyCache')), CACHE);
  same(disk.get(key('patterns')), {docs: {old: 1, both: 2, now: 1}}); same(disk.get(key('routing')), {v: 'new'}); same(a.store.get('routing', null), {v: 'new'});
  assert.equal(a.S.policy, null);
});

test('읽는 사이 지운 자료는 되살아나지 않는다', async () => {
  const disk = new Map([[key('patterns'), {docs: {old: 1}}]]), a = boot({disk});
  a.store.del('patterns'); await a.idbWait(); await settle();
  assert.equal(a.store.get('patterns', null), null); assert.ok(!disk.has(key('patterns')));
});

test('계정을 바꾸면 그 계정의 자료만 읽는다', async () => {
  const disk = new Map([[key('policyCache', 'A'), {who: 'A'}], [key('policyCache', 'B'), {who: 'B'}]]);
  const a = boot({disk}); a.switchUserStorage('B');
  await a.idbWait(); await settle();
  same(a.store.get('policyCache', null), {who: 'B'}); same(disk.get(key('policyCache', 'A')), {who: 'A'});
});

test('다른 계정에 갔다 온 사이 지운 자료는 되살아나지 않는다', async () => {
  const disk = new Map([[key('patterns'), {docs: {old: 1}}]]), a = boot({disk}); await a.idbWait();
  a.switchUserStorage('B'); await a.idbWait(); disk.delete(key('patterns'));
  a.switchUserStorage('A'); await a.idbWait(); await settle();
  assert.equal(a.store.get('patterns', null), null); assert.ok(!disk.has(key('patterns')));
});

test('지운 뒤 다른 탭에서 새로 저장한 자료는 계정을 오간 뒤 보인다', async () => {
  const disk = new Map([[key('patterns'), {docs: {old: 1}}]]), a = boot({disk}); await a.idbWait();
  a.store.del('patterns'); await settle(); a.switchUserStorage('B'); await a.idbWait(); disk.set(key('patterns'), {docs: {now: 1}});
  a.switchUserStorage('A'); await a.idbWait(); same(a.store.get('patterns', null), {docs: {now: 1}});
});

test('정책 묶음은 보관함을 읽은 뒤에 연다', () => {
  const chunk = fs.readFileSync(new URL('../scripts/lib/policy-chunk.mjs', import.meta.url), 'utf8');
  assert.ok(chunk.includes('await idbWait()') && chunk.indexOf('await idbWait()') < chunk.indexOf('POLCH.ex = make('));
});
