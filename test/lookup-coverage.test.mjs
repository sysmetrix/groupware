import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');
const cut = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const col = read('collector.browser.js'), data = read('wc/core/data.js');
test('결재 표는 현재 탭의 이력 실패만 표시한다', () => {
  const S = {apMore: {}, settings: {}, routing: {dist: [], dept: [], failed: ['dept']}, a: {approval: {lists: {}}}};
  const html = runInNewContext(read('wc/work/approval-mail.js') + ';vApproval', {
    S, R: {}, esc: String, pgh: () => '', ic: () => '', segBar: () => ''
  });
  for (const tab of ['distWaiting', 'deptWaiting']) {
    S.apTab = tab;
    S.a.approval.lists[tab] = {docs: [{title: '예시'}]};
    assert.match(html(), tab === 'distWaiting' ? /비슷한 이력 없음/ : /이력을 (?:읽지|조회하지) 못/);
  }
});

test('예약을 끝까지 읽지 못하면 자원 화면과 업무 흐름에 표시한다', () => {
  const mine = Object.assign([], {more: true}), S = {raw: {}, a: {actions: []}, mon: {owner: 'A', res: mine}};
  const ctx = {S, currentKey: 'A', esc: String, allowed: () => true, pgh: () => '', ic: () => '',
    GW: {links: {route: () => ''}}, TD: {}, today: () => '', appsError: () => false,
    R: {stalledSubmitted: () => [], monItems: () => [], monLeft: () => [], monTies: () => []}};
  const resource = runInNewContext(cut(read('wc/schedule/resource.js'), '  function vResource()', '  // 출장 준비') + ';vResource', {
    ...ctx, ymdDash: String, wdName: String, resState: () => ({date: '20261227', list: [{}], mine, form: {}}), resOwnerValid: () => true,
    segBar: () => '', resBoardHtml: () => '', resWh: () => ({}),
    resInScope: () => false, resTimeOpts: () => [], resFormState: () => ({}), resIsPeriod: () => false, resBtnBusy: () => false, resBtnHtml: () => ''
  });
  assert.match(resource(), /예약이 더 있을 수 있습니다/);
  const mon = runInNewContext(cut(read('wc/monitor/monitor.js'), '  const MON_FRESH', '  /** 지난번 본 모습') + ';monGather', ctx);
  assert.equal(mon().unknown.res, '예약이 더 있을 수 있습니다');
});

test('업무 흐름에서 예약을 선택해도 조회 실패를 0건으로 표시하지 않는다', () => {
  const code = cut(read('wc/monitor/monitor.js'), '  const monNodeOf', '  function monParts');
  const html = runInNewContext(code + ';monListHtml', {
    esc: String, monView: {}, monState: () => ({sel: 'src:res'}),
    R: {MON_STAGE: [], MON_SRC: [], MON_CHG: [], monStuck: () => [], monSort: x => x}
  });
  const g = {agents: [], cols: [{id: 'src', nodes: [{id: 'src:res', label: '예약', n: 0, unknown: '읽지 못했습니다'}]}]};
  assert.doesNotMatch(html(g, [], {}), /0건/);
});

function collector(call) {
  const code = cut(col, '  const arr =', '  const snippetAround') +
    cut(col, '  async function myReservations(', '  async function resourceCheck(') +
    cut(col, '  async function routingHistory(', '  // 결재 목록 상세검색') +
    cut(col, '  async function frequentForms(', '  // Executed amount');
  return runInNewContext(code + ';({routingHistory, frequentForms, myReservations})', {
    call, context: () => ({empSeq: '1'}), approvalBase: () => ({}), ymd: () => '', addDays: d => d,
    str: v => String(v ?? ''), mask: String, GwError: Error, LINKS: {reservation: () => '', draft: () => ''}
  });
}

test('배부·접수와 양식은 한쪽 실패를 표시하고 양쪽 실패는 거절한다', async () => {
  for (const bad of [0, 1, 2, 3]) {
    const api = collector(async path => {
      const first = /023|038/.test(path);
      if (bad & (first ? 1 : 2)) throw Error('조회 실패');
      return path.includes('059') ? [{form_id: '2', form_name: '예시'}] :
        {list: [{tiKeyCode: '1', tiName: '예시', rsDeptName: '팀', rsEmpName: '담당'}]};
    });
    if (bad === 3) {
      await assert.rejects(api.routingHistory());
      await assert.rejects(api.frequentForms());
      continue;
    }
    const r = await api.routingHistory(), f = await api.frequentForms();
    assert.deepEqual(Array.from(r.failed || []), [[], ['dist'], ['dept']][bad]);
    assert.equal(r.dist.length, bad === 1 ? 0 : 1);
    assert.equal(r.dept.length, bad === 2 ? 0 : 1);
    assert.equal(!!f.partial, !!bad);
    assert.equal(f.length, bad ? 1 : 2);
  }
});

test('목록 형식이 틀리면 빈 목록으로 확정하지 않는다', async () => {
  for (const bad of [{뜻밖: 1}, {map: {rows: []}}, '오류 쪽']) {
    const api = collector(async () => bad);
    await assert.rejects(api.routingHistory());
    await assert.rejects(api.frequentForms());
  }
});

test('결과가 없는 정상 응답은 실패가 아니라 0건이다', async () => {
  for (const none of [null, {}, {map: {}}, {map: {totalCount: 0}}, {list: null}, {list: []}]) {
    const api = collector(async path => (path.includes('059') ? null : none));
    const r = await api.routingHistory(), f = await api.frequentForms();
    assert.deepEqual([r.failed.length, r.dist.length, r.dept.length], [0, 0, 0]);
    assert.deepEqual([f.length, !!f.partial], [0, false]);
  }
});

test('읽지 못한 쪽의 탭과 상세 창은 다시 읽고, 0건이라고 하지 않는다', () => {
  const S = {routing: {dist: [], dept: [], failed: ['dist']}};
  const needs = runInNewContext(cut(data, '  const routingNeeds', '  const routingBusy') + ';routingNeeds', {S});
  assert.equal(needs('distWaiting'), true); assert.equal(needs('deptWaiting'), false);
  S.routing = null; assert.equal(needs('deptWaiting'), true);
  const pane = read('wc/work/detail-pane.js');
  const docPane = runInNewContext(cut(pane, '  function docPane(', '  function actsFor(') + ';docPane', {
    S: {routing: {dist: [], dept: [], failed: ['dist']}, a: {approval: {lists: {}}}}, R: {approvalDisplayStatus: () => ({})}, esc: String, actsFor: () => '', ic: () => '', relatedQ: () => '', extractHtml: () => ''});
  assert.match(docPane({}, 'distWaiting').body, /처리 이력을 조회하지 못했습니다/);
  assert.match(docPane({}, 'deptWaiting').body, /비슷한 문서 0건/);
});

function loaders(GW, S) {
  let now = 1e12;
  const saved = {};
  const api = runInNewContext(cut(data, '  let formsRetry', '  // 새로고침·페이지') +
    cut(data, '  let routingP =', '  const previewCache') + ';({loadRouting, loadForms})',
    {GW, S, currentKey: 'A', Date: {now: () => now, parse: Date.parse}, toast() {},
      store: {set(k, v) { saved[k] = v; return true; }}});
  return {...api, saved, advance: ms => { now += ms; }};
}

test('이전 이력 유지, 60초 후 재조회, 정상 이력은 12시간 유지', async () => {
  const old = [{title: '이전'}], S = {routing: {dist: old, dept: [], fetchedAt: new Date(1e12).toISOString()}};
  let calls = 0;
  const h = loaders({routingHistory: async () => {
    calls++;
    if (calls === 2) throw Error('실패');
    return {dist: [], dept: [{title: '새 자료'}], failed: calls === 1 ? ['dist'] : [], fetchedAt: new Date(1e12).toISOString()};
  }}, S);
  await h.loadRouting();
  assert.equal(calls, 0);
  const r = await h.loadRouting(true);
  assert.deepEqual(r.dist, old);
  assert.equal(r.dept[0].title, '새 자료');
  assert.equal(h.saved.routing, undefined);
  h.advance(59999);
  await h.loadRouting();
  assert.equal(calls, 1);
  h.advance(1);
  assert.deepEqual(Array.from((await h.loadRouting()).failed), ['dist', 'dept']);
  h.advance(60000);
  await h.loadRouting();
  await h.loadRouting();
  assert.equal(calls, 3);
  assert.equal(h.saved.routing.dept.length, 1);
});

test('양식 일부 또는 전체 실패는 이전 목록을 지키고 10분 뒤 재시도한다', async () => {
  const old = {list: ['이전'], at: 1}, S = {forms: old};
  let calls = 0;
  const h = loaders({frequentForms: async () => {
    calls++;
    if (calls === 1) return Object.assign(['일부'], {partial: true});
    if (calls === 2) throw Error('실패');
    return ['정상'];
  }}, S);
  for (const n of [1, 2]) {
    await h.loadForms();
    assert.equal(S.forms, old);
    assert.equal(h.saved.forms, undefined);
    h.advance(599999);
    await h.loadForms();
    assert.equal(calls, n);
    h.advance(1);
  }
  await h.loadForms();
  await h.loadForms();
  assert.equal(calls, 3);
  assert.deepEqual(h.saved.forms.list, ['정상']);
});

test('이전 양식이 없으면 일부 목록만 임시로 쓰고 비어 있는 실패 목록은 저장하지 않는다', async () => {
  for (const list of [[], ['일부']]) {
    const S = {}, h = loaders({frequentForms: async () => Object.assign(list, {partial: true})}, S);
    await h.loadForms();
    assert.equal(h.saved.forms, undefined);
    assert.equal(S.forms?.list, list.length ? list : undefined);
  }
});

const page = (n, count = 50) => Array.from({length: count}, (_, i) => ({resSeq: '1', seqNum: n * 50 + i, createSeq: n === 1 ? '2' : '1'}));
async function reservations(load) {
  const calls = [];
  const api = collector(async (_, {pageNum, pageSize}) => {
    assert.equal(pageSize, 50);
    calls.push(pageNum);
    return {resourceSearchList: load(pageNum)};
  });
  const rows = await api.myReservations({from: '20261201', to: '20261231'});
  return {calls, rows};
}

test('내 예약은 전체 줄 수로 다음 쪽을 읽고 겹친 예약은 한 번만 센다', async () => {
  const {calls, rows} = await reservations(n => n === 3 ? [page(2)[0], ...page(3, 1)] : page(n));
  assert.deepEqual(calls, [1, 2, 3]);
  assert.equal(rows.length, 51);
  assert.equal(!!rows.more, false);
});

test('마지막 쪽이 앞쪽과 모두 겹쳐도 끝을 확인한 것이다', async () => {
  const {rows} = await reservations(n => n === 1 ? page(2) : page(2).slice(0, 3));
  assert.equal(rows.length, 50);
  assert.equal(!!rows.more, false);
});

test('예약 반복·6쪽 제한·후속 실패는 더 있을 수 있다고 표시한다', async () => {
  for (const [load, count, length] of [[() => page(2), 2, 50], [page, 6, 250],
    [n => { if (n === 3) throw Error('실패'); return page(n); }, 3, 50], [n => n === 1 ? page(1) : null, 2, 0]]) {
    const {calls, rows} = await reservations(load);
    assert.equal(calls.length, count);
    assert.equal(rows.length, length);
    assert.equal(rows.more, true);
  }
  await assert.rejects(reservations(() => { throw Error('실패'); }));
});
