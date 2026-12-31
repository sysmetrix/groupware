import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = name => fs.readFileSync(new URL('../src/live/wc/work/' + name, import.meta.url), 'utf8');
const defer = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return {promise, resolve, reject}; };
const node = (scope = 'dept', extra = {}) => ({key: scope + '-one', name: '업무 자료', group: '공통', year: '2026', scope, dept: '자료지원팀', ...extra});
const plain = x => JSON.parse(JSON.stringify(x));
function setup() {
  const trees = [], docs = [], screens = [], state = {mode: 'binder'};
  const c = {
    currentKey: 'test-account-a', userKey: 'test-account-a', S: {view: 'docs'},
    getUserKey: () => c.userKey, dfState: () => state,
    today: () => '2026-12-31', esc: x => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    ic: () => '', myDept: () => '기획지원팀', $: () => null,
    renderMain: () => screens.push(c.bndHtml()), toast: () => {},
    GW: {
      binderTree: options => { const d = defer(); trees.push({options: plain(options), ...d}); return d.promise; },
      binderDocs: options => { const d = defer(); docs.push({options: plain(options), ...d}); return d.promise; },
    },
  };
  vm.createContext(c);
  const source = read('boards.js');
  vm.runInContext(source.slice(source.indexOf('  // ----- 기록물철별 문서')) + ';Object.assign(this, {BND, bndLoad, bndEnsure, bndScope, bndOpen, bndPick, bndHtml, bndDocs});', c);
  // wbLive/wbErr/wbMore belong to the shared board prelude, not a separate UI area.
  vm.runInContext('const wbLive = () => currentKey === getUserKey(); const wbErr = e => String(e.message || e); const wbMore = (total, got, last) => last > 0 && (total == null || got < total);', c);
  return {c, trees, docs, screens};
}
const assertScopes = (html, selected) => {
  assert.match(html, /role="group" aria-label="기록물철 조회 범위"/);
  for (const scope of ['dept', 'share']) assert.match(html, new RegExp(`aria-pressed="${scope === selected}" data-act="bndScope" data-v="${scope}"`));
  assert.match(html, /우리 부서/); assert.match(html, /공유받은 철/);
};

test('default department load and explicit shared scope use chips without auto-selecting or opening docs', async () => {
  const {c, trees, docs} = setup();
  const first = c.bndLoad();
  assert.deepEqual(trees[0].options, {scope: 'dept'});
  assertScopes(c.bndHtml(), 'dept');
  trees[0].resolve([node()]); await first;
  assert.equal(c.BND.key, ''); assert.equal(docs.length, 0);
  const shared = c.bndScope('share');
  assert.deepEqual(trees[1].options, {scope: 'share'});
  assertScopes(c.bndHtml(), 'share');
  trees[1].resolve([node('share')]); await shared;
  const html = c.bndHtml();
  assert.match(html, /자료지원팀 · 공통/);
  assert.equal(c.BND.key, ''); assert.equal(docs.length, 0);
  assert.equal(c.bndScope('share'), undefined, 'same scope is a no-op');
  assert.equal(c.bndScope('all'), undefined, 'unknown scope is rejected');
  assert.equal(trees.length, 2);
  const again = c.bndLoad();
  assert.deepEqual(trees[2].options, {scope: 'share'}, 'reload preserves scope');
  trees[2].resolve([]); await again;
});

test('switching scope while tree load is deferred rejects the stale result and stale error', async () => {
  for (const rejectOld of [false, true]) {
    const {c, trees, docs} = setup();
    const old = c.bndLoad(), next = c.bndScope('share');
    if (rejectOld) trees[0].reject(new Error('old error')); else trees[0].resolve([node()]);
    await old;
    assert.equal(c.BND.busy, true); assert.equal(c.BND.tree, null); assert.equal(c.BND.err, '');
    trees[1].resolve([node('share')]); await next;
    assert.equal(c.BND.tree[0].scope, 'share'); assert.equal(c.BND.busy, false); assert.equal(docs.length, 0);
  }
});

test('scope switch resets document state and ignores pending doc replies and reserved selection', async () => {
  const {c, trees, docs} = setup();
  const first = c.bndLoad(); trees[0].resolve([node()]); await first;
  c.BND.want = 'dept-one'; c.BND.more = true;
  c.bndPick('dept-one');
  assert.equal(docs.length, 1);
  const next = c.bndScope('share');
  assert.equal(c.BND.key, ''); assert.equal(c.BND.want, ''); assert.equal(c.BND.dBusy, false);
  assert.equal(c.BND.more, false); assert.equal(c.BND.loaded, false); assert.equal(c.BND.page, 0);
  assert.deepEqual(plain(c.BND.docs), []);
  docs[0].resolve({docs: [{docId: 'old', title: '이전 문서'}], total: 1});
  await new Promise(resolve => setImmediate(resolve));
  trees[1].resolve([node('share')]); await next;
  assert.equal(c.BND.key, ''); assert.equal(c.BND.page, 0); assert.equal(c.BND.loaded, false);
  assert.deepEqual(plain(c.BND.docs), []); assert.equal(docs.length, 1);
});

test('owner changes during a deferred load start a new guarded request even while old load is busy', async () => {
  const {c, trees, docs} = setup();
  const old = c.bndLoad();
  c.currentKey = c.userKey = 'test-account-b';
  c.bndEnsure();
  assert.equal(trees.length, 2); assert.equal(c.BND.owner, 'test-account-b');
  trees[0].resolve([node('dept', {name: '이전 계정 자료'})]); await old;
  assert.equal(c.BND.tree, null); assert.equal(c.BND.busy, true);
  trees[1].resolve([node('dept', {name: '새 계정 자료'})]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(c.BND.tree[0].name, '새 계정 자료'); assert.equal(docs.length, 0);
  c.userKey = 'different-account';
  assert.equal(c.bndScope('share'), undefined);
  assert.equal(trees.length, 2); assert.doesNotMatch(c.bndHtml(), /새 계정 자료/);
});

test('empty and error states retain scope chips and allow returning to department', async () => {
  for (const error of [false, true]) {
    const {c, trees, docs} = setup();
    const shared = c.bndScope('share');
    if (error) trees[0].reject(new Error('<failed>')); else trees[0].resolve([]);
    await shared;
    let html = c.bndHtml(); assertScopes(html, 'share');
    assert.match(html, error ? /role="alert"/ : /공유받은 기록물철이 없습니다/);
    if (error) { assert.match(html, /&lt;failed>/); assert.doesNotMatch(html, /<failed>/); }
    const recovery = c.bndScope('dept');
    trees[1].resolve([node()]); await recovery;
    html = c.bndHtml(); assertScopes(html, 'dept'); assert.match(html, /업무 자료/);
    assert.equal(c.BND.err, ''); assert.equal(docs.length, 0);
  }
});

test('shared department labels are escaped and distinguish identical group names', async () => {
  const {c, trees} = setup();
  const shared = c.bndScope('share');
  trees[0].resolve([node('share', {dept: '<owner>', group: '<group>'}), node('share', {key: 'share-two', dept: '운영지원팀'})]);
  await shared;
  const html = c.bndHtml();
  assert.match(html, /&lt;owner> · &lt;group>/); assert.doesNotMatch(html, /<owner>|<group>/);
  assert.match(html, /운영지원팀 · 공통/);
});

test('scope action is registered only in existing work actions and classified as a docs filter', () => {
  const actions = read('actions.js');
  assert.equal((actions.match(/HOME_ACTS\.bndScope\s*=/g) || []).length, 1);
  assert.match(actions, /HOME_ACTS\.bndScope = \(el, v\) => \{ bndScope\(v\); \};/);
  assert.match(actions, /bndScope는 NAV_AT\.docs.*거르는 동작/);
});

test('공유철 화면에서 대화의 부서철 링크를 열면 부서 범위를 다시 불러온다', async () => {
  const {c, trees, docs} = setup(); const initial = c.bndScope('share'); trees[0].resolve([node('share')]); await initial;
  c.bndOpen('dept-one'); assert.deepEqual(trees[1].options, {scope:'dept'}); trees[1].resolve([node('dept')]);
  await new Promise(resolve=>setImmediate(resolve)); assert.equal(c.BND.key,'dept-one'); assert.equal(docs.length,1); assert.equal(docs[0].options.scope,'dept');
});
