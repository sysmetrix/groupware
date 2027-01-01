import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../src/live/collector.browser.js', import.meta.url), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));

function collector(resultData, {deptSeq = 'synthetic-current-dept'} = {}) {
  const calls = [];
  const client = {
    call() {},
    async post(endpoint, body, options) {
      calls.push({endpoint, body: plain(body), options});
      return {resultCode: 0, resultData};
    },
  };
  const require = () => ({A: client});
  require.m = {42: function signer() { return 'wehago-sign getTransactionId'; }};
  const window = {webpackChunkklago_ui_gw: {push: ([, , callback]) => callback(require)}};
  runInNewContext(source, {
    window, location: {origin: 'https://gw.bwyf.or.kr'},
    sessionStorage: {getItem: () => JSON.stringify({ucUserInfo: {
      empSeq: 'synthetic-user', groupSeq: 'synthetic-group', compSeq: 'synthetic-comp',
      deptSeq, deptName: 'Do not infer this department', langCode: 'kr',
    }})},
    performance: {now: () => 0}, setTimeout, clearTimeout,
  });
  return {api: window.BWYFGW, calls};
}

function assertRequest(calls, scope, dept) {
  assert.equal(calls.length, 1, 'Only the native read-only binder endpoint is called; no menu/auth preparation');
  assert.equal(calls[0].endpoint, '/ea/ea029A01');
  assert.deepEqual(calls[0].body, {
    groupSeq: 'synthetic-group', langCode: 'kr', compSeq: 'synthetic-comp',
    selectDeptId: dept, searchType: scope,
  }, 'No arbitrary department, user/admin auth flag, or menu override is sent');
}

test('binderTree default preserves dept request and existing leaf fields, with scope added', async () => {
  const data = {list: [{gbn: 'y', labelText: '2026', children: [{gbn: 'w', labelText: '기존 단위업무', children: [
    {gbn: 'a', aiKeyCode: 'binder-old', labelText: '기존 기록물철', aiStopYear: '2026'},
  ]}]}]};
  const {api, calls} = collector(data);
  const result = plain(await api.binderTree());
  assert.deepEqual(result, [{key: 'binder-old', name: '기존 기록물철', group: '기존 단위업무', year: '2026', scope: 'dept'}]);
  assertRequest(calls, 'dept', '');
  const explicit = collector(data);
  assert.deepEqual(plain(await explicit.api.binderTree({scope: 'dept'})), result);
  assertRequest(explicit.calls, 'dept', '');
});

test('binderTree share parses native t/y/sw/sa hierarchy with safe server department labels', async () => {
  const {api, calls} = collector({list: [{gbn: 't', labelText: '공유 부서 (2)', deptSeq: 'server-node-id', children: [
    {gbn: 'y', labelText: '2023', aiStopYear: '2023', children: [
      {gbn: 'sw', labelText: '공유 단위업무', children: [
        {gbn: 'sa', aiKeyCode: 'share-one', labelText: '공유 기록물철', aiStopYear: '2024'},
        {gbn: 'sa', aiKeyCode: 'share-two', labelText: '연도 상속 철'},
      ]},
    ]},
  ]}]});
  assert.deepEqual(plain(await api.binderTree({scope: 'share', selectDeptId: 'arbitrary-dept', searchType: 'admin', menuAuthType: 'ADMIN'})), [
    {key: 'share-one', name: '공유 기록물철', group: '공유 단위업무', year: '2024', scope: 'share', dept: '공유 부서'},
    {key: 'share-two', name: '연도 상속 철', group: '공유 단위업무', year: '2023', scope: 'share', dept: '공유 부서'},
  ]);
  assertRequest(calls, 'share', 'synthetic-current-dept');
});

test('binderTree share accepts missing work group and mixed old/new leaves without leaking sibling labels', async () => {
  const {api, calls} = collector({list: [
    {gbn: 't', labelText: '첫 부서(1)', children: [{gbn: 'y', labelText: '2022', children: [
      {gbn: 'sa', aiKeyCode: 'direct-share', labelText: '직접 공유철'},
    ]}]},
    {gbn: 'w', labelText: '기존 업무', children: [{gbn: 'a', aiKeyCode: 'old-share', labelText: '호환 철', aiStopYear: '2021'}]},
    {gbn: 'sa', aiKeyCode: 'root-share', labelText: '루트 철', deptSeq: 'not-a-label', children: []},
  ]});
  assert.deepEqual(plain(await api.binderTree({scope: 'share'})), [
    {key: 'direct-share', name: '직접 공유철', group: '', year: '2022', scope: 'share', dept: '첫 부서'},
    {key: 'old-share', name: '호환 철', group: '기존 업무', year: '2021', scope: 'share'},
    {key: 'root-share', name: '루트 철', group: '', year: '', scope: 'share', sourceDept: 'not-a-label'},
  ]);
  assertRequest(calls, 'share', 'synthetic-current-dept');
});

test('binderTree rejects unsupported scope and missing shared department before any request', async () => {
  const {api, calls} = collector({list: []});
  for (const scope of ['all', 'admin', 'other-dept', '', null, {}, ['share']]) {
    await assert.rejects(api.binderTree({scope}), {code: 'BAD_QUERY'});
  }
  assert.equal(calls.length, 0);
  for (const deptSeq of ['', null, '   ']) {
    const missing = collector({list: []}, {deptSeq});
    await assert.rejects(missing.api.binderTree({scope: 'share', selectDeptId: 'arbitrary-dept'}), {code: 'BAD_QUERY'});
    assert.equal(missing.calls.length, 0);
  }
});

test('binderTree distinguishes valid empty lists from malformed and overly deep response trees', async () => {
  for (const scope of ['dept', 'share']) {
    const empty = collector({list: []});
    assert.deepEqual(plain(await empty.api.binderTree({scope})), []);
    for (const data of [null, {}, {list: {}}, {list: [null]}, {list: ['bad-node']}, {list: [[]]}, {list: [{gbn: 'y', children: {}}]}]) {
      const broken = collector(data);
      await assert.rejects(broken.api.binderTree({scope}), {code: 'BAD_RESPONSE'});
      assertRequest(broken.calls, scope, scope === 'share' ? 'synthetic-current-dept' : '');
    }
    let deep = {gbn: 'y', children: []};
    for (let i = 0; i < 42; i++) deep = {gbn: 'y', children: [deep]};
    await assert.rejects(collector({list: [deep]}).api.binderTree({scope}), {code: 'BAD_RESPONSE'});
  }
});


test('공유철 목록은 현재 공유목록에서 다시 확인한 메타데이터로만 조회한다', async () => {
  const calls = [];
  const leaf = {gbn: 'sa', aiKeyCode: 'share-one', labelText: '공유 철', aiStopYear: '2023', deptSeq: 'source-dept', wiKey: 'work-key'};
  const client = {call() {}, async post(endpoint, body) { calls.push({endpoint, body: plain(body)}); return {resultCode: 0, resultData: endpoint.endsWith('ea029A01') ? {list: [leaf]} : {totalCount: 1, list: [{diKeyCode:'1',diTitle:'시험'}]}}; }};
  const require = () => ({A:client}); require.m = {42: function signer() {return 'wehago-sign getTransactionId';}};
  const window = {webpackChunkklago_ui_gw:{push:([,,cb])=>cb(require)}};
  runInNewContext(source, {window,location:{origin:'https://gw.bwyf.or.kr'},sessionStorage:{getItem:()=>JSON.stringify({ucUserInfo:{empSeq:'u',deptSeq:'current-dept',compSeq:'c',groupSeq:'g',langCode:'kr'}})},performance:{now:()=>0},setTimeout,clearTimeout});
  const r = await window.BWYFGW.binderDocs({key:'share-one',scope:'share',page:1,sourceDept:'forged',workKey:'forged'});
  assert.equal(r.docs.length,1); assert.equal(calls.length,2); assert.equal(calls[1].body.searchType,'sa'); assert.equal(calls[1].body.deptSeq,'source-dept'); assert.equal(calls[1].body.searchWiKey,'work-key'); assert.equal(calls[1].body.searchStopYear,'2023');
  await assert.rejects(window.BWYFGW.binderDocs({key:'unshared',scope:'share'}),{code:'BAD_QUERY'}); assert.equal(calls.length,3, '공유 해제된 철은 목록을 확인한 뒤 문서 요청을 보내지 않는다');
});
