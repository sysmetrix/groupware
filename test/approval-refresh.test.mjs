import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as briefing from '../src/live/briefing.mjs';

const read = path => readFileSync(new URL('../src/live/wc/' + path, import.meta.url), 'utf8');
const page = (from, to) => Array.from({length: to - from + 1}, (_, i) => ({docId: String(from + i), title: '문서 ' + (from + i), date: '2026-12-25'}));
const list = (docs = page(1, 30), total = 90) => ({docs, total, label: '상신문서'});
const flush = () => new Promise(resolve => setImmediate(resolve));

function setup() {
  let live = 'A', next = list(), busyInput = false;
  const calls = [], draws = [];
  const S = {
    userKey: 'A', open: true, view: 'approval', apTab: 'submitted', apTabPinned: true,
    a: {approval: {lists: {submitted: list()}, counts: []}}, settings: {roles: {}},
    apMore: {submitted: page(31, 60)}, apPages: {submitted: 2}, apBusy: {}, apFail: {},
    apQ: {viewing: '찾던 제목'}, apSrch: {}, apF: {}, apFD: {submitted: {title: '작성 중'}}, apFOpen: true,
    apEpoch: 4, newKeys: new Set(), activity: [], history: [], snooze: {}, hidden: {}, plan: {},
    pane: {}, multi: new Set(),
  };
  const draw = () => draws.push(S.apMore.submitted?.length || 0);
  const ctx = {
    S, currentKey: 'A', getUserKey: () => live, today: () => '2026-12-27',
    NTF: {}, PEOPLE: {}, root: {get activeElement() { return busyInput ? {tagName: 'INPUT'} : null; }},
    R: {...briefing, analyze: raw => ({approval: {lists: {submitted: raw.list}, counts: []}, status: [], actions: [], summary: {}}), contractCheck: () => ({ok: true})},
    GW: {collect: async () => ({principal: {empSeq: live}, list: next}),
      approvalPage: (tab, n, opts) => new Promise((resolve, reject) => calls.push({tab, n, opts, resolve, reject}))},
    store: {get: () => null, set: () => true},
    syncLocal() {}, applyUrgentWords() {}, saveLocal() {}, notifyNew() {}, renderHead() {}, renderBand() {}, renderNav() {},
    render: draw, renderMain: draw, renderPane() {}, toast() {}, $: () => null,
    switchUserStorage(key) {
      if (key === S.userKey) return false;
      S.userKey = ctx.currentKey = key;
      return true;
    },
  };
  const api = runInNewContext(read('core/data.js') + '\n' + read('work/approval-mail.js') + '\n({refresh, apSearch, apList, loadApprovalMore})', ctx);
  return {...api, S, calls, draws, GW: ctx.GW, setList: l => { next = l; }, setUser: k => { live = k; }, setBusy: b => { busyInput = b; }};
}

test('조용한 새로고침은 같은 첫 쪽과 이어 읽은 60건, 입력 중인 검색 조건을 지킨다', async () => {
  const h = setup();
  h.setBusy(true);
  h.S.apSrch.departmentDocs = list(page(71, 72), 2);
  h.S.apQ.departmentDocs = '검색어';
  h.S.apF.departmentDocs = {status: 'done'};
  const result = h.S.apSrch.departmentDocs;
  await h.refresh({silent: true});
  assert.equal(h.S.apEpoch, 5);
  assert.equal(h.apList('submitted').docs.length + h.S.apMore.submitted.length, 60);
  assert.equal(h.S.apPages.submitted, 2);
  assert.equal(h.S.apQ.viewing, '찾던 제목');
  assert.equal(h.S.apSrch.departmentDocs, result);
  assert.equal(h.S.apQ.departmentDocs, '검색어');
  assert.equal(h.S.apF.departmentDocs.status, 'done');
  assert.equal(h.S.apFD.submitted.title, '작성 중');
  assert.equal(h.S.apFOpen, true);
  assert.equal(h.S.pendingRefresh, true);
  assert.deepEqual(h.draws, []);
  assert.deepEqual(h.calls.map(x => x.n), [2]); // 첫 쪽이 같아도 뒤쪽 문서의 결재 상태는 바뀔 수 있다
  h.calls[0].resolve({docs: page(31, 60).map(d => (d.docId === '40' ? {...d, status: '완료'} : d))});
  await flush();
  assert.equal(h.S.apMore.submitted.find(d => d.docId === '40').status, '완료');
  assert.equal(h.S.apMore.submitted.length, 30);
  assert.equal(h.S.apPages.submitted, 2);
});

test('첫 쪽 변경 뒤 늦은 더 보기 응답은 버리고 새 뒤쪽을 중복 없이 붙인다', async () => {
  const h = setup();
  const stale = h.loadApprovalMore();
  h.setList(list(page(2, 31), 89));
  await h.refresh({silent: true});
  assert.deepEqual(h.calls.map(x => x.n), [3, 2]);
  assert.deepEqual(Array.from(h.S.apMore.submitted || [], d => d.docId), page(32, 60).map(d => d.docId));
  assert.equal(h.draws.at(-1), 29);
  h.calls[0].resolve({docs: page(61, 90)});
  h.calls[1].resolve({docs: [{docId: '31'}, {docId: '33'}, {docId: '33'}, ...page(34, 62)]});
  await stale;
  await flush();
  const ids = [...h.apList('submitted').docs, ...h.S.apMore.submitted].map(d => d.docId);
  assert.equal(ids.length, 60);
  assert.equal(new Set(ids).size, 60);
  assert.equal(ids.includes('1'), false);
  assert.equal(ids.includes('32'), false);
  assert.equal(h.S.apPages.submitted, 2);
  assert.equal(!!h.S.apBusy.submitted, false);
});

test('읽음 변경 때 뒤쪽은 최대 다섯 쪽을 다시 읽고 실제 쪽 번호를 남긴다', async () => {
  const h = setup(), first = page(1, 30);
  h.S.apPages.submitted = 8;
  h.S.a.approval.lists.submitted.total = 300;
  first[0].unread = true;
  h.setList(list(first, 300));
  const requested = [];
  h.GW.approvalPage = async (_, n) => { requested.push(n); return {docs: page(30 * (n - 1) + 1, 30 * n)}; };
  await h.refresh({silent: true});
  await flush();
  assert.deepEqual(requested, [2, 3, 4, 5, 6]);
  assert.equal(h.S.apPages.submitted, 6);
});

test('첫 쪽 비교는 문서 번호의 순서, 총건수, 조회 성공 여부를 확인한다', () => {
  const first = list();
  assert.equal(briefing.sameApprovalFirstPage(first, list()), true);
  assert.equal(briefing.sameApprovalFirstPage(first, list(page(1, 30).reverse())), false);
  assert.equal(briefing.sameApprovalFirstPage(first, list(page(1, 30), 89)), false);
  assert.equal(briefing.sameApprovalFirstPage(first, {...list(), error: 'ERROR'}), false);
});

test('총건수를 모르는 첫 쪽끼리는 문서가 같아도 다르다고 본다', () => {
  assert.equal(briefing.sameApprovalFirstPage(list(page(1, 30), null), list(page(1, 30), null)), false);
});

test('총건수를 몰라도 중간 결과를 반영하지 않고 목표 쪽까지 읽는다', async () => {
  const h = setup();
  h.S.apMore.submitted = page(31, 90);
  h.S.apPages.submitted = 3;
  h.setList(list(page(2, 31), null));
  await h.refresh({silent: true});
  const retained = h.S.apMore.submitted;
  h.calls[0].resolve({docs: page(41, 70)});
  await flush();
  assert.deepEqual(h.calls.map(x => x.n), [2, 3]);
  assert.equal(h.S.apMore.submitted, retained);
  h.calls[1].resolve({docs: page(71, 100)});
  await flush();
  assert.deepEqual(Array.from(h.S.apMore.submitted, d => d.docId), page(41, 100).map(d => d.docId));
  assert.equal(h.S.apPages.submitted, 3);
});

test('같은 첫 쪽으로 새로고침하면 뒤쪽을 다시 읽고 늦게 온 응답은 버린다', async () => {
  const h = setup(), stale = h.loadApprovalMore();
  await h.refresh({silent: true});
  assert.deepEqual(h.calls.map(x => x.n), [3, 2]);
  h.calls[0].resolve({docs: page(61, 90)});
  await stale;
  h.calls[1].resolve({docs: page(31, 60)});
  await flush();
  assert.equal(!!h.S.apBusy.submitted, false);
  assert.equal(h.S.apMore.submitted.length, 30);
  assert.equal(h.S.apPages.submitted, 2);
});

test('뒤쪽을 다시 읽는 중 새로고침이 겹쳐도 목표 쪽까지 다시 읽는다', async () => {
  const h = setup();
  h.setList(list(page(2, 31), 89));
  await h.refresh({silent: true});
  assert.equal(h.S.apMore.submitted?.[0]?.docId, '32');
  h.setList(list());
  await h.refresh({silent: true});
  assert.deepEqual(h.calls.map(x => x.n), [2, 2]);
  h.calls[0].reject(Error('늦은 조회 실패'));
  await flush();
  assert.deepEqual(Array.from(h.S.apMore.submitted, d => d.docId), page(31, 60).map(d => d.docId));
  h.calls[1].resolve({docs: page(32, 61)});
  await flush();
  assert.equal(h.S.apMore.submitted[0].docId, '32');
  assert.equal(h.S.apPages.submitted, 2);
});

test('다시 읽기에 실패하면 더 보기로 재시도하고 첫 쪽 조회 실패면 뒤쪽을 비운다', async () => {
  const h = setup();
  h.S.apMore.submitted = page(31, 90);
  h.S.apPages.submitted = 3;
  h.setList(list(page(2, 31), 89));
  await h.refresh({silent: true});
  h.calls[0].resolve({docs: page(32, 61)});
  await flush();
  h.calls[1].reject(Error('조회 실패'));
  await flush();
  assert.equal(h.S.apMore.submitted?.length || 0, 0);
  assert.equal(h.S.apPages.submitted, 1);
  assert.equal(h.S.apFail.submitted, true);
  assert.equal(!!h.S.apBusy.submitted, false);
  const retry = h.loadApprovalMore();
  assert.equal(h.calls[2].n, 2);
  h.calls[2].resolve({docs: page(32, 61)});
  await retry;
  assert.equal(!!h.S.apFail.submitted, false);
  h.setList({...list([], 0), error: 'ERROR'});
  await h.refresh({silent: true});
  assert.equal(h.S.apMore.submitted?.length || 0, 0);
  assert.equal(h.S.apPages.submitted || 1, 1);
});

test('첫 쪽이 전부면 진행 중인 다시 읽기를 끊고 뒤쪽을 바로 비운다', async () => {
  const h = setup();
  h.setList(list(page(2, 31), 89));
  await h.refresh({silent: true});
  h.setList(list(page(2, 31), 30));
  await h.refresh({silent: true});
  assert.equal(h.S.apMore.submitted?.length || 0, 0);
  assert.equal(h.S.apPages.submitted || 1, 1);
  assert.deepEqual(h.calls.map(x => x.n), [2]);
  h.calls[0].resolve({docs: page(32, 61)});
  await flush();
  assert.equal(h.S.apMore.submitted?.length || 0, 0);
});

test('총건수를 모르면 다음 새로고침 뒤에도 2쪽 재시도를 남긴다', async () => {
  const h = setup();
  h.setList(list(page(2, 31), null));
  await h.refresh({silent: true});
  h.calls[0].reject(Error('조회 실패'));
  await flush();
  await h.refresh({silent: true});
  assert.equal(h.S.apFail.submitted, true);
  const retry = h.loadApprovalMore();
  assert.equal(h.calls[1].n, 2);
  h.calls[1].resolve({docs: page(32, 61)});
  await retry;
});

test('진행 중인 검색은 다시 묻고 입력 중에는 다시 그리지 않는다', async () => {
  const h = setup();
  const stale = h.apSearch('검색어');
  h.setBusy(true);
  const before = h.draws.length;
  await h.refresh({silent: true});
  assert.deepEqual(h.calls.map(x => [x.n, x.opts.query]), [[1, '검색어'], [1, '검색어']]);
  h.calls[0].resolve({docs: page(101, 101)});
  h.calls[1].resolve({docs: page(102, 102)});
  await stale;
  await flush();
  assert.equal(h.S.apSrch.submitted.docs[0].docId, '102');
  assert.equal(h.S.apSrch.submitted.loading, undefined);
  assert.equal(h.draws.length, before);
});

test('직접 새로고침과 계정 전환은 문서와 검색 상태를 비운다', async () => {
  for (const silent of [false, true]) {
    const h = setup();
    if (silent) h.setUser('B');
    await h.refresh({silent});
    for (const key of ['apMore', 'apPages', 'apBusy', 'apFail', 'apQ', 'apSrch', 'apF', 'apFD']) assert.equal(Object.keys(h.S[key]).length, 0, key);
    assert.equal(h.S.apFOpen, false);
  }
});

test('계정이 조회 도중 바뀌면 이전 목록과 검색어를 지운다', async () => {
  const h = setup();
  const refreshing = h.refresh({silent: true});
  h.setUser('B');
  await refreshing;
  assert.equal(h.S.a, null);
  assert.equal(Object.keys(h.S.apMore).length, 0);
  assert.equal(Object.keys(h.S.apQ).length, 0);
});

test('새 계정의 첫 목록 조회가 실패해도 이전 계정의 문서와 검색어를 지운다', async () => {
  const h = setup();
  h.setUser('B');
  h.GW.collect = async () => { throw Error('조회 실패'); };
  await h.refresh({silent: true});
  assert.equal(h.S.a, null);
  assert.equal(Object.keys(h.S.apMore).length, 0);
  assert.equal(Object.keys(h.S.apQ).length, 0);
});

test('계정 전환 뒤 같은 검색어를 입력해도 앞 계정의 검색 결과가 나오지 않는다', async () => {
  const h = setup(), searching = h.apSearch('검색어');
  h.calls[0].resolve({docs: page(101, 101)});
  await searching;
  h.setUser('B');
  await h.refresh({silent: true});
  const second = h.apSearch('검색어');
  assert.equal(h.calls.length, 2);
  h.calls[1].resolve({docs: page(102, 102)});
  await second;
  assert.equal(h.S.apSrch.submitted.docs[0].docId, '102');
});
