import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = p => readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const lifecycle = read('core/lifecycle.js'), views = read('core/views.js'), home = read('budget/budget-home.js');
const cut = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); const j = s.indexOf(b, i); assert.ok(j > i, b); return s.slice(i, j); };
const SRC = [
  cut(home, '  function budgetMode()', '  // v1.23: 탭 5개'),
  home.slice(home.indexOf('  function budgetPlace()')),
  cut(lifecycle, '  let navCur = null', "  window.addEventListener('popstate'"),
  cut(lifecycle, '  function navEnd(', '  // 사람이 닫을 때'),
  views.match(/const go = \(v, opts\) => \{[\s\S]+?\n  };\n/)[0],
  'Object.assign(globalThis, {go, navStart, navNote, navAfter, navEnd, onPop, navTouch, budgetKeepApply, budgetKeepDone});',
].join('\n');

// 브라우저 기록을 흉내 낸다: 새로 쌓으면 앞으로 갈 칸이 지워지고, 이동은 나중에 popstate로 알린다.
function makeHarness(initialView = 'home', {entries, at, touched} = {}) {
  const tape = entries || [{groupware: true}];
  let pos = at ?? tape.length - 1, closed = 0, opened = 0, allowLeave = true, blocked = '';
  const main = {scrollTop: 0, focus() {}, querySelector: () => null};
  const S = {open: true, view: initialView, sel: null, focus: false, helpOpen: false, paletteOpen: false, menuOpen: '', multi: new Set(), settings: {},
    pane: {url: '', previewBack: false, dirty: false}, budget: {mode: 'mine', project: '', table: {rows: []}}};
  const loads = [];
  const ctx = {
    S, currentKey: 'U1', VIEWS: [], NAV_AT: {}, openUrl: () => false, renderMain: () => ctx.navNote(), POLICY: {enabled: true}, root: {activeElement: null, querySelector: () => null}, HOME_ACTS: {},
    BM: {ret: null, view: 'proj', open: new Set()}, bmPins: () => [1],
    window: {addEventListener() {}}, navigator: {userActivation: {hasBeenActive: touched !== false}}, queueMicrotask, setTimeout() {},
    history: {
      get state() { return tape[pos]; }, get length() { return tape.length; },
      pushState(s) { tape.length = pos + 1; tape.push(JSON.parse(JSON.stringify(s))); pos++; if (tape.length > 50) { tape.shift(); pos--; } },
      replaceState(s) { tape[pos] = JSON.parse(JSON.stringify(s)); },
      back() { ctx.history.go(-1); },
      go(d) { assert.notEqual(d, 0, 'history.go(0)은 화면을 새로고침한다'); const to = pos + d; if (to < 0 || to >= tape.length) return; setImmediate(() => { pos = to; ctx.onPop(); }); },
    },
    viewUrl: v => '?gw-view=' + v, viewAvailable: v => v !== blocked, viewDefaults: v => { if (v === 'approval') S.apTab = 'submitted'; if (v === 'budget') { ctx.BM.open.clear(); ctx.BM.ret = null; } },
    leavePane: () => allowLeave, closeOverlay: () => { S.paletteOpen = false; }, stopFocus: () => { S.focus = false; },
    returnFromOriginalScreen: () => { S.pane.url = ''; }, render: () => ctx.navNote(), $: q => (q === '#main' ? main : null), navView: () => S.view,
    close: o => { closed++; ctx.navEnd(o && o.popped); S.open = false; }, open: () => { opened++; S.open = true; ctx.navStart(); ctx.navNote(); },
    budgetYearReset: y => { S.budget.year = y; S.budget.table = null; },
    loadLedger: c => { loads.push(c); S.budget.ledger = {bgtCd: c, rows: [{docNo: 'D-1'}, {docNo: 'D-2'}]}; ctx.budgetKeepApply(c); ctx.navNote(); ctx.budgetKeepDone(); },
    loadLedgerAll: () => ctx.loadLedger('__ALL'),
  };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  ctx.HOME_ACTS.ledgerRow = el => { S.sel = {type: 'ledger', row: S.budget.ledger.rows[el.dataset.i]}; S.pane.url = 'doc'; ctx.navNote(); };
  ctx.navStart();
  const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };
  return {
    S, ctx, main, tape, loads, settle,
    go: async v => { const r = ctx.go(v); await settle(); return r; },
    act: async fn => { ctx.navTouch({type: 'click'}); fn(S.budget); ctx.navNote(); await settle(); }, // 사람이 눌러서 바뀐 것
    auto: async fn => { fn(S.budget); ctx.navNote(); await settle(); }, // 자료를 읽다가 저절로 바뀐 것
    back: async (n = 1) => { ctx.history.go(-n); await settle(); }, forward: async () => { ctx.history.go(1); await settle(); },
    setAllowLeave: v => { allowLeave = v; }, block: v => { blocked = v; },
    get closed() { return closed; }, get opened() { return opened; }, get pos() { return pos; },
  };
}
const detail = (project, more) => b => Object.assign(b, {mode: 'detail', project, filter: '', budgetTab: 'subjects', ...more});
const ledger = (code, rows = [{docNo: 'D-1'}, {docNo: 'D-2'}]) => ({budgetTab: 'ledger', ledger: {bgtCd: code, rows}});

test('뒤로 가기는 직전 화면으로 차례대로, 앞으로 가기는 갔던 순서대로 돌아간다', async () => {
  const h = makeHarness('home');
  for (const v of ['budget', 'calendar', 'mail']) assert.equal(await h.go(v), true);
  for (const v of ['calendar', 'budget', 'home']) { await h.back(); assert.equal(h.S.view, v); }
  for (const v of ['budget', 'calendar', 'mail']) { await h.forward(); assert.equal(h.S.view, v); }
  await h.back(3); assert.equal(h.S.view, 'home'); assert.equal(h.closed, 0);
  await h.back(); assert.equal(h.closed, 1);
  await h.forward(); assert.equal(h.opened, 1, '닫힌 뒤 앞으로 가면 다시 열린다'); assert.equal(h.S.view, 'home');
});

test('홈이 아닌 화면으로 열었으면 뒤로 가기로 홈을 거쳐 그룹웨어로 나간다', async () => {
  const h = makeHarness('budget');
  await h.back(); assert.equal(h.S.view, 'home'); assert.equal(h.closed, 0);
  await h.back(); assert.equal(h.closed, 1); assert.equal(h.pos, 0);
});

test('적던 내용이 있어 떠나지 않으면 보던 칸에 남고 앞으로 갈 기록도 그대로다', async () => {
  const h = makeHarness('home');
  for (const v of ['budget', 'mail', 'calendar']) await h.go(v);
  await h.back();
  h.setAllowLeave(false);
  await h.back(); assert.equal(h.S.view, 'mail');
  h.setAllowLeave(true);
  await h.forward(); assert.equal(h.S.view, 'calendar');
  await h.back(2); assert.equal(h.S.view, 'budget');
});

test('열린 창이 있으면 창만 닫고 화면과 앞으로 갈 기록을 지킨다', async () => {
  const h = makeHarness('home');
  await h.go('budget'); await h.go('mail'); await h.back();
  h.S.paletteOpen = true;
  await h.back(); assert.equal(h.S.paletteOpen, false); assert.equal(h.S.view, 'budget');
  await h.forward(); assert.equal(h.S.view, 'mail');
});

test('예산 집행에서 들어간 단계를 하나씩 되돌아가고 다시 들어간다', async () => {
  const h = makeHarness('home'), b = h.S.budget, back = {mode: 'mine', scroll: 340, p: 'A1'};
  await h.go('budget');
  h.main.scrollTop = 340;
  await h.act(x => { detail('A1', {filter: 'F1'})(x); h.ctx.BM.ret = back; });
  h.main.scrollTop = 0;
  await h.act(x => Object.assign(x, ledger('C1')));
  await h.act(x => { x.month = '03'; });
  await h.act(() => h.ctx.HOME_ACTS.ledgerRow({dataset: {i: 1}}));
  assert.equal(h.pos, 5, '홈 · 내 사업 · 사업 상세 · 결의 내역 · 원본 문서');

  await h.back(); assert.equal(h.S.pane.url, ''); assert.equal(h.S.sel, null); assert.equal(b.budgetTab, 'ledger'); assert.equal(b.month, '03');
  await h.back(); assert.equal(b.mode, 'detail'); assert.equal(b.budgetTab, 'subjects'); assert.equal(h.ctx.BM.ret, back);
  await h.back(); assert.equal(h.S.view, 'budget'); assert.equal(b.mode, 'mine'); assert.equal(h.main.scrollTop, 340, '보던 위치로');
  await h.forward(); assert.equal(b.mode, 'detail'); assert.equal(b.budgetTab, 'subjects'); assert.equal(h.main.scrollTop, 0);
  await h.forward(); assert.equal(b.budgetTab, 'ledger'); assert.equal(b.ledger.bgtCd, 'C1'); assert.equal(b.month, '03');
  await h.forward(); assert.equal(h.S.pane.url, 'doc'); assert.equal(h.S.sel.row.docNo, 'D-2');
  assert.deepEqual(h.loads, [], '읽어 둔 결의 내역은 다시 읽지 않는다');
  await h.back(4); assert.equal(h.S.view, 'home'); assert.equal(h.S.pane.url, '');
});

test('다른 과목의 결의 내역으로 돌아가면 그 과목을 다시 읽고, 보던 원본 문서까지 연다', async () => {
  const h = makeHarness('home'), b = h.S.budget;
  await h.go('budget');
  await h.act(detail('A1', ledger('C1')));
  await h.act(() => h.ctx.HOME_ACTS.ledgerRow({dataset: {i: 1}}));
  await h.act(x => { h.S.sel = null; h.S.pane.url = ''; Object.assign(x, ledger('C2', [])); });
  const n = h.tape.length;
  await h.back(); assert.equal(b.ledger.bgtCd, 'C1'); assert.deepEqual(h.loads, ['C1']); assert.equal(h.S.sel.row.docNo, 'D-2');
  await h.forward(); assert.equal(b.ledger.bgtCd, 'C2'); assert.equal(h.S.sel, null);
  assert.equal(h.tape.length, n);
});

test('사업이 다르면 표부터 새로 읽게 하고 읽을 결의 내역을 남긴다', async () => {
  const h = makeHarness('home'), b = h.S.budget;
  await h.go('budget');
  await h.act(detail('A1', ledger('__ALL')));
  await h.act(detail('B1', {ledger: null}));
  await h.back(); assert.equal(b.project, 'A1'); assert.equal(b.table, null); assert.equal(b.pendingLedger, '__ALL');
  const n = h.tape.length;
  await h.auto(x => { x.pendingLedger = ''; }); // 읽는 중에 다시 그려져도 칸을 건드리지 않는다
  assert.equal(h.tape.length, n); assert.equal(h.tape[h.pos].bwyfgwNav.place.b.l, '__ALL');
});

test('누르지 않고 바뀐 것은 칸을 늘리지 않고, 원본 문서를 닫으면 목록 칸으로 돌아간다', async () => {
  const h = makeHarness('home'), b = h.S.budget;
  await h.go('budget');
  await h.act(detail(''));
  const n = h.tape.length;
  await h.auto(x => { x.project = 'A1'; }); assert.equal(h.tape.length, n);
  await h.act(x => Object.assign(x, ledger('C1')));
  const list = h.pos;
  await h.act(() => h.ctx.HOME_ACTS.ledgerRow({dataset: {i: 0}})); assert.equal(h.pos, list + 1);
  await h.act(() => { h.S.sel = null; h.S.pane.url = ''; }); assert.equal(h.pos, list);
  await h.back(); assert.equal(b.budgetTab, 'subjects'); assert.equal(b.project, 'A1');
});

test('새로고침한 뒤에도 보던 예산 화면을 이어 열고 뒤로 갈 수 있다', async () => {
  const a = makeHarness('home');
  await a.go('budget');
  await a.act(detail('A1', {filter: 'F1', ...ledger('C1')}));
  const n = a.tape.length, h = makeHarness('budget', {entries: a.tape, at: a.pos}), b = h.S.budget;
  assert.equal(h.tape.length, n, '칸을 더 쌓지 않는다');
  assert.equal(b.mode, 'detail'); assert.equal(b.project, 'A1'); assert.equal(b.pendingLedger, 'C1');
  await h.back(); assert.equal(b.mode, 'mine');
});

test('비서를 닫으면 쌓은 칸을 지나 그룹웨어 칸으로 가고, 바로 다시 열어도 닫히지 않는다', async () => {
  const h = makeHarness('home');
  await h.go('budget'); await h.go('mail');
  h.ctx.close(); await h.settle(); assert.equal(h.pos, 0); assert.equal(h.closed, 1);
  h.ctx.open(); await h.settle(); await h.go('budget');
  h.ctx.close(); h.ctx.open(); await h.settle();
  assert.equal(h.S.open, true); assert.equal(h.closed, 2); assert.ok(h.pos > 0);
});

test('새 탭에서 주소로 바로 열었으면 처음 누를 때부터 쌓아 그룹웨어 칸을 남긴다', async () => {
  const h = makeHarness('budget', {touched: false});
  await h.auto(() => {}); assert.equal(h.tape.length, 1);
  await h.act(detail('A1')); assert.equal(h.pos, 3, '그룹웨어 · 홈 · 내 사업 · 사업 상세');
  await h.back(); assert.equal(h.S.budget.mode, 'mine');
  await h.back(2); assert.equal(h.closed, 1); assert.equal(h.pos, 0);
});

test('기록이 50칸을 넘어 그룹웨어 칸이 버려졌어도, 닫은 뒤 뒤로 가기로 비서가 다시 열리지 않는다', async () => {
  for (const back of [0, 5]) {
    const h = makeHarness('home');
    for (let i = 0; i < 60; i++) await h.go(i % 2 ? 'mail' : 'budget');
    assert.equal(h.tape.length, 50); if (back) await h.back(back);
    h.ctx.close(); await h.settle();
    assert.equal(h.pos, 0); assert.equal(h.tape[0].bwyfgwNav, undefined); assert.equal(h.S.open, false);
    await h.back(); assert.equal(h.opened, 0);
    await h.forward(); assert.equal(h.opened, 1, '앞으로는 다시 열린다');
  }
});

test('관리자가 끈 화면은 뒤로 갈 때 건너뛴다', async () => {
  const h = makeHarness('home');
  for (const v of ['budget', 'mail', 'calendar']) await h.go(v);
  h.block('mail');
  await h.back(); assert.equal(h.S.view, 'budget');
  await h.forward(); assert.equal(h.S.view, 'budget', '앞으로는 보던 칸에 남는다'); assert.equal(h.pos, 2);
  await h.back(); assert.equal(h.S.view, 'home', '다음 뒤로가 헛돌지 않는다');
});

test('메뉴가 등록한 자리(NAV_AT)도 뒤로·앞으로 되살리고, 저절로 바뀐 자리는 칸을 늘리지 않는다', async () => {
  const h = makeHarness('home'), calls = [];
  h.ctx.NAV_AT.approval = {at: () => h.S.apTab, put: (v, s) => { h.S.apTab = v; h.S.soft = s; }, then: v => { calls.push(v); }, soft: () => ({got: h.S.apTab})};
  await h.go('approval');
  await h.act(() => { h.S.apTab = 'viewing'; });
  await h.back(); assert.equal(h.S.view, 'approval'); assert.equal(h.S.apTab, 'submitted'); assert.equal(h.S.soft.got, 'submitted', '읽어 둔 것을 함께 돌려준다');
  await h.forward(); assert.equal(h.S.apTab, 'viewing'); assert.deepEqual(calls, ['submitted', 'viewing']);
  const n = h.tape.length; await h.auto(() => { h.S.apTab = 'pending'; }); assert.equal(h.tape.length, n); assert.equal(h.tape[h.pos].bwyfgwNav.place.x, 'pending');
  await h.go('mail'); await h.back(); assert.equal(h.S.apTab, 'pending', '들어올 때의 기본 탭에 덮이지 않는다');
  h.ctx.NAV_AT.approval.at = () => { throw new Error('x'); };
  await h.go('mail'); await h.back(); assert.equal(h.S.view, 'approval', '자리를 적지 못해도 메뉴는 오간다');
});

for (const view of ['policy', 'overview', 'report']) test(view + ' 화면 묶음을 늦게 받아도 보던 자리를 되살린다', async () => {
  const reg = h => { h.ctx.NAV_AT[view] = {at: () => h.S.tab || 'all', put: v => { h.S.tab = v; }}; };
  const a = makeHarness('home'); reg(a);
  await a.go(view); await a.act(() => { a.S.tab = 'stat'; });
  const h = makeHarness(view, {entries: a.tape, at: a.pos}), n = h.tape.length;
  h.ctx.navAfter(h.tape[h.pos].bwyfgwNav); await h.auto(() => {});
  assert.equal(h.tape[h.pos].bwyfgwNav.place.x, 'stat', '받기 전에는 칸을 덮지 않는다');
  await h.act(() => {}); assert.equal(h.tape.length, n, '[다시 시도]를 눌러도 칸이 늘거나 자리가 사라지지 않는다');
  const o = makeHarness(view, {entries: a.tape, at: a.pos}); o.ctx.navAfter({...o.tape[o.pos].bwyfgwNav, u: '다른사람'}); reg(o); o.ctx.currentKey = '나';
  assert.equal(o.ctx.navLateSet(), null); assert.equal(o.S.tab, undefined, '받는 사이 계정이 바뀌면 앞 계정의 자리를 넣지 않는다');
  await h.auto(() => reg(h)); assert.equal(h.S.tab, 'stat'); assert.equal(h.tape.length, n); assert.equal(h.tape[h.pos].bwyfgwNav.place.x, 'stat');
});

test('오른쪽 상세와 원본: 뒤로는 하나씩 닫고, 앞으로는 다시 연다', async () => {
  const h = makeHarness('home'), open = [];
  h.ctx.openUrl = (url, o) => { open.push([url, o.title]); if (!h.S.sel) h.S.sel = {type: 'frame', url, title: o.title}; h.S.pane.url = url; h.ctx.navNote(); return true; };
  await h.go('mail');
  await h.act(() => { h.S.sel = {type: 'mail', uid: '7'}; });
  await h.act(() => { h.S.pane.url = 'doc7'; });
  const top = h.pos;
  await h.back(); assert.equal(h.S.pane.url, ''); assert.equal(h.S.sel.uid, '7');
  await h.back(); assert.equal(h.S.sel, null); assert.equal(h.S.view, 'mail');
  await h.forward(); assert.equal(h.S.sel.uid, '7'); await h.forward(); assert.equal(h.S.pane.url, 'doc7'); assert.equal(h.pos, top); assert.equal(h.tape.length, top + 1);
  await h.act(() => { h.S.sel = {type: 'mail', uid: '8'}; h.S.pane.url = 'doc8'; }); assert.equal(h.pos, top, '다음 건으로 넘어가면 칸을 늘리지 않는다');
  await h.go('budget'); await h.back(); assert.equal(h.S.sel.uid, '8'); assert.equal(h.S.pane.url, 'doc8');
});

test('상세를 단추로 닫으면 목록 칸으로 돌아가고, 읽는 데 걸려 늦게 열려도 목록 칸을 덮지 않는다', async () => {
  const h = makeHarness('home');
  await h.go('mail'); const list = h.pos;
  await h.auto(() => { h.S.sel = {type: 'doc', docId: '1'}; }); assert.equal(h.pos, list + 1);
  await h.act(() => { h.S.sel = null; }); assert.equal(h.pos, list);
  await h.back(); assert.equal(h.S.view, 'home');
  // 새로고침 뒤에는 무엇이 열려 있었는지 모르므로 목록만 보인다
  await h.forward(); await h.act(() => { h.S.sel = {type: 'doc', docId: '1'}; });
  const r = makeHarness('mail', {entries: h.tape, at: h.pos}); await r.auto(() => {}); assert.equal(r.S.sel, null); assert.equal(r.tape[r.pos].bwyfgwNav.place.o, undefined);
  await r.back(); assert.equal(r.S.view, 'mail');
});

test('작성 화면은 앞으로 가기로 새로 열지 않고, 뒤로 가면 창처럼 닫힌다', async () => {
  const h = makeHarness('home'), open = []; h.ctx.openUrl = url => { open.push(url); return true; };
  await h.go('mail'); const n = h.tape.length;
  for (const url of ['https://gw/#popup?MicroModuleCode=mail&callComp=UDAP001&mailKind=plain', 'https://gw/#popup?MicroModuleCode=ea&tiKeyCode=20&callComp=UCAP001', 'https://gw/#/HP/HPD/HPD0110']) {
    await h.act(() => { h.S.sel = {type: 'frame', url}; h.S.pane.url = url; }); assert.equal(h.tape.length, n, url);
    await h.back(); assert.equal(h.S.view, 'mail'); assert.equal(h.S.pane.url, ''); h.S.sel = null;
  }
  await h.act(() => { h.S.sel = {type: 'doc', docId: '9'}; h.S.pane.url = 'https://gw/#popup?callComp=UCAP001&diKeyCode=9'; }); assert.equal(h.tape.length, n + 1);
  await h.go('budget'); await h.back(); assert.deepEqual(open, ['https://gw/#popup?callComp=UCAP001&diKeyCode=9']);
});

test('원본까지 들어간 뒤 한 번에 닫으면 목록 칸으로 돌아가고, 다음 뒤로가 상세를 다시 열지 않는다', async () => {
  const h = makeHarness('home');
  await h.go('mail'); const list = h.pos;
  await h.act(() => { h.S.sel = {type: 'mail', uid: '7'}; }); await h.act(() => { h.S.pane.url = 'doc7'; });
  await h.act(() => { h.S.sel = null; h.S.pane.url = ''; }); assert.equal(h.pos, list);
  await h.back(); assert.equal(h.S.view, 'home'); assert.equal(h.S.sel, null);
});

test('상세를 연 채 비서를 닫아도 앞으로 기록이 남고, 그 칸에 가야 상세가 다시 열린다', async () => {
  const h = makeHarness('home');
  await h.go('mail'); await h.act(() => { h.S.sel = {type: 'mail', uid: '7'}; }); const n = h.tape.length;
  h.ctx.close(); await h.settle(); assert.equal(h.pos, 0);
  await h.forward(); assert.equal(h.S.view, 'home'); assert.equal(h.S.sel, null); assert.equal(h.tape.length, n);
  await h.forward(); await h.forward(); assert.equal(h.S.view, 'mail'); assert.equal(h.S.sel.uid, '7');
});

test('다른 메뉴로 떠날 때 다시 그리지 않은 값(검색칸에 적던 말)도 남긴다', async () => {
  const h = makeHarness('home');
  h.ctx.NAV_AT.people = {at: () => '', soft: () => ({q: h.S.q}), put: (v, s) => { h.S.q = s ? s.q : ''; }};
  await h.go('people'); h.S.q = '홍길동'; await h.go('budget'); h.S.q = '';
  await h.back(); assert.equal(h.S.q, '홍길동');
  h.S.q = '김'; await h.back(); h.S.q = ''; await h.forward(); assert.equal(h.S.q, '김');
});

test('이어서 처리 중이거나 적던 내용이 있으면 상세를 함부로 닫지 않는다', async () => {
  const h = makeHarness('home');
  await h.go('mail'); await h.act(() => { h.S.sel = {type: 'mail', uid: '7'}; h.S.pane.url = 'w'; });
  h.setAllowLeave(false); await h.back(); assert.equal(h.S.pane.url, 'w'); assert.equal(h.S.view, 'mail');
  h.setAllowLeave(true); await h.back(); assert.equal(h.S.pane.url, '');
});

test('할 일 편집창이 떠 있으면 창만 닫는다', async () => {
  const h = makeHarness('home'); let closed = 0;
  await h.go('budget'); await h.go('today');
  h.ctx.TD = {sel: '1', over: true}; h.ctx.HOME_ACTS.tdClose = () => { closed++; h.ctx.TD.sel = ''; };
  await h.back(); assert.equal(closed, 1); assert.equal(h.S.view, 'today');
  await h.back(); assert.equal(h.S.view, 'budget');
});

test('계정이 바뀌면 앞 계정이 보던 사업은 되살리지 않는다', async () => {
  const h = makeHarness('home');
  await h.go('budget'); await h.act(detail('A1')); await h.go('mail');
  h.ctx.currentKey = 'U2'; h.S.budget = {project: '', filter: '', table: null};
  await h.back(); assert.equal(h.S.view, 'budget'); assert.equal(h.S.budget.project, ''); assert.equal(h.S.budget.mode, 'mine');
  assert.equal(h.tape[h.pos].bwyfgwNav.place.b.p, undefined);
  h.ctx.currentKey = 'U1'; await h.auto(() => {}); assert.equal(h.tape[h.pos].bwyfgwNav.u, 'U1', '다시 바뀌어도 앞 계정에서 본 것을 섞지 않는다');
});

test('그룹웨어 화면이 기록의 비서 표시를 지워도 원본을 닫을 때 비서가 닫히지 않는다', async () => {
  const h = makeHarness('home');
  await h.go('mail');
  await h.act(() => { h.S.sel = {type: 'mail', uid: '7'}; });
  await h.act(() => { h.S.pane.url = 'doc7'; });
  h.tape[h.pos - 1] = {key: 'gw-router'}; // 그룹웨어 라우터가 상세 칸을 고쳐 썼다
  await h.act(() => { h.S.pane.url = ''; });
  assert.equal(h.closed, 0); assert.equal(h.S.sel.uid, '7'); assert.equal(h.tape[h.pos].bwyfgwNav.place.v, 'mail');
  await h.act(() => { h.S.sel = null; }); assert.equal(h.closed, 0); assert.equal(h.S.view, 'mail');
  await h.back(); assert.equal(h.S.view, 'home'); assert.equal(h.closed, 0);
});

test('표시가 지워진 목록 칸으로 두 칸을 한 번에 돌아가도 번호가 맞아, 닫으면 그룹웨어로 나간다', async () => {
  const h = makeHarness('home');
  await h.go('mail'); const list = h.pos;
  await h.act(() => { h.S.sel = {type: 'mail', uid: '7'}; }); await h.act(() => { h.S.pane.url = 'doc7'; });
  h.tape[list] = {key: 'gw-router'};
  await h.act(() => { h.S.sel = null; h.S.pane.url = ''; });
  assert.equal(h.pos, list); assert.equal(h.tape[list].bwyfgwNav.i, list); assert.equal(h.closed, 0);
  h.ctx.close(); await h.settle(); assert.equal(h.pos, 0);
});
