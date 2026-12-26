import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const chunk = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); return s.slice(i, s.indexOf(b, i)); };
const events = read('src/live/wc/core/events.js'), keys = read('src/live/wc/core/timers-keys.js');
const life = read('src/live/wc/core/lifecycle.js'), exp = read('src/live/wc/budget/expense.js');

function world(touched) {
  let bar = null, focused = null, closed = 0, armed = 0;
  const field = {isConnected: true, focus() { focused = 'field'; }}, firstInput = {focus() { focused = 'first'; }};
  const dlg = {contains: x => x === field, insertAdjacentHTML() { bar = {remove() { bar = null; }, scrollIntoView() {}}; },
    querySelector: q => q === '.ov-discard' ? bar : q.includes('ovDiscardNo') ? {focus() { focused = 'no'; }} : null};
  const first = {dataset: {touched}, querySelector: q => q === '.dlg' ? dlg : null};
  const S = {open: true, paletteOpen: true, pane: {}};
  const ctx = {S, AUTO: {running: false}, root: {activeElement: field}, closeOverlay: () => { closed++; S.paletteOpen = false; },
    $: q => q === '#overlay' ? {firstElementChild: first} : q === '#overlay .ov-discard' ? bar : q.startsWith('#overlay .dlg input') ? firstInput : null,
    navCur: {i: 2, place: {v: 'home'}}, navClosing: false, navStay: false, navBack: false, navHere: () => ({id: 'a', i: 1, place: {v: 'home'}}), setTimeout() {}, history: {go: d => { assert.equal(d, 1); armed++; }}};
  const src = chunk(events, '  let ovDiscardBack', "  root.addEventListener('click', async e") + chunk(keys, '  function handleKey(e)', "  root.addEventListener('keyup'")
    + chunk(life, '  const onPop = () => {', "  window.addEventListener('popstate'") + ';({handleKey, onPop})';
  const f = runInNewContext(src, ctx);
  return {f, ctx, first, esc: () => f.handleKey({key: 'Escape', composedPath: () => [{}], stopPropagation() {}, preventDefault() {}}), get: () => ({bar: !!bar, focused, closed, armed}), gone: () => { field.isConnected = false; }};
}

test('적던 내용이 있으면 Esc가 창을 닫지 않고 묻고, 다시 Esc면 적던 칸으로 돌아간다', () => {
  const w = world('1');
  w.esc(); assert.deepEqual(w.get(), {bar: true, focused: 'no', closed: 0, armed: 0});
  w.esc(); assert.deepEqual(w.get(), {bar: false, focused: 'field', closed: 0, armed: 0});
  w.esc(); assert.equal(w.get().bar, true, '그 뒤 Esc도 다시 묻는다');
  w.gone(); w.esc(); assert.equal(w.get().focused, 'first', '적던 칸이 다시 그려졌으면 첫 칸으로');
});
test('적은 것이 없으면 Esc가 바로 닫는다', () => { const w = world(undefined); w.esc(); assert.equal(w.get().closed, 1); assert.equal(w.get().bar, false); });
test('뒤로 가기도 적던 내용이 있으면 닫지 않고 묻는다', () => {
  let w = world('1'); w.f.onPop(); assert.deepEqual(w.get(), {bar: true, focused: 'no', closed: 0, armed: 1});
  w = world(undefined); w.f.onPop(); assert.equal(w.get().closed, 1); assert.equal(w.get().armed, 1);
});

function expWorld(count) {
  const overlay = {html: '', firstElementChild: null, querySelectorAll: () => []};
  Object.defineProperty(overlay, 'innerHTML', {get: () => overlay.html, set: v => { overlay.html = v; overlay.firstElementChild = {dataset: {}}; }});
  const inputs = [];
  const rows = Array.from({length: count}, (_, i) => ({date: '20261201', place: '가맹점' + i, amount: 1000 + i}));
  const session = {p: {kind: '건의', title: '예시', docNo: '1'}, planned: 0, cards: [{date: '', merchant: '', amount: '', approval: ''}], transfers: []};
  const ctx = {S: {exp: session}, HOME_ACTS: {}, currentKey: 'A', CDU: {owner: 'A', data: {rows}}, cduSyncOwner: () => true, ETX: {}, etxSyncOwner: () => false, ic: () => '', esc: s => String(s ?? ''), toast() {},
    overlayMark: () => 1, overlayLive: () => true, GW: {},
    R: {cduOpenPays: r => r, cduDash: String, cduDayLabel: d => d, cduPeriod: () => ({}), moneyKo: String},
    $: q => q === '#overlay' ? overlay : q === '#expForm' && overlay.html.includes('id="expForm"') ? {querySelectorAll: () => inputs} : null};
  const f = runInNewContext(exp + ';({expRender, expMore, expImportCard, expLoadEvidence})', ctx);
  return {f, ctx, overlay, session, inputs, rows, chips: () => (overlay.html.match(/data-act="expImportCard"/g) || []).length};
}
test('불러올 카드가 12건을 넘으면 전체 건수와 남은 건수를 보이고 [더 보기]로 끝까지 본다', () => {
  const w = expWorld(30); w.f.expRender();
  assert.equal(w.chips(), 12); assert.match(w.overlay.html, /\(30건 중 12건 표시\)/); assert.match(w.overlay.html, /더 보기 \(18건 남음\)/);
  w.f.expMore('card'); assert.equal(w.chips(), 24); assert.match(w.overlay.html, /<details[^>]* open>/);
  w.f.expMore('card'); assert.equal(w.chips(), 30); assert.doesNotMatch(w.overlay.html, /더 보기/); assert.match(w.overlay.html, /\(30건\)/);
  w.f.expImportCard(29); assert.equal(w.session.cards[0].merchant, '가맹점29');
});
test('화면에 보인 뒤 목록이 바뀌었으면 같은 번호의 다른 증빙을 넣지 않는다', () => {
  const w = expWorld(3); w.f.expRender();
  w.ctx.CDU.data = {rows: [{date: '20261202', place: '다른가맹점', amount: 5}]};
  w.f.expImportCard(0); assert.equal(w.session.cards[0].merchant, ''); assert.match(w.overlay.html, /다른가맹점/);
  w.f.expImportCard(0); assert.equal(w.session.cards[0].merchant, '다른가맹점');
});
test('뒤로 가기는 열린 날짜 달력부터 닫는다', () => { const w = world('1'); let dp = true; w.ctx.dpIsOpen = () => dp; w.ctx.dpClose = () => { dp = false; }; w.f.onPop(); assert.equal(dp, false); assert.equal(w.get().bar, false); });
test('12건 이하면 [더 보기]가 없다', () => { const w = expWorld(12); w.f.expRender(); assert.equal(w.chips(), 12); assert.match(w.overlay.html, /\(12건\)/); assert.doesNotMatch(w.overlay.html, /더 보기/); });
test('지출 창은 다시 그려도 적던 내용이 있다는 표시를 잇는다', () => {
  const w = expWorld(30); w.f.expRender(); w.f.expMore('card');
  assert.equal(w.overlay.firstElementChild.dataset.touched, undefined, '보기만 했으면 묻지 않는다');
  w.overlay.firstElementChild.dataset.touched = '1'; w.f.expMore('card'); assert.equal(w.overlay.firstElementChild.dataset.touched, '1');
});
test('증빙을 읽는 동안 적은 내용은 다시 그려도 남는다', async () => {
  const w = expWorld(0); let done; w.ctx.GW.cardUsage = () => new Promise(r => { done = r; });
  w.f.expRender(); const p = w.f.expLoadEvidence('card');
  w.inputs.push({dataset: {f: 'cards.0.merchant'}, value: '읽는 중 입력'}); done({rows: []}); await p;
  assert.equal(w.session.cards[0].merchant, '읽는 중 입력'); assert.match(w.overlay.html, /읽는 중 입력/);
});

test('배포는 main의 CI가 통과한 최신 커밋만 한다', () => {
  const y = read('.github/workflows/pages.yml');
  assert.doesNotMatch(y, /^ {2}push:/m, 'main push에 바로 배포하지 않는다');
  assert.match(y, /workflow_run:\n {4}workflows: \[CI\]\n {4}types: \[completed\]\n {4}branches: \[main\]/);
  assert.match(read('.github/workflows/ci.yml'), /^name: CI$/m, '이름이 바뀌면 배포가 시작되지 않는다');
  assert.match(y, /workflow_run\.conclusion == 'success' && github\.event\.workflow_run\.event == 'push'/);
  assert.match(y, /needs: gate\n {4}if: needs\.gate\.outputs\.go == 'true'/);
  assert.equal((y.match(/ref: \$\{\{ needs\.gate\.outputs\.sha \}\}/g) || []).length, 2, '빌드와 릴리스가 확인한 커밋을 쓴다');
  assert.doesNotMatch(y, /GITHUB_SHA/);
  assert.match(y, /branch=main&event=push&status=success/);
  assert.doesNotMatch(y, /^concurrency:/m, '건너뛸 실행이 기다리던 배포를 밀어내지 않는다');
  assert.match(y, /if: steps\.fresh\.outputs\.go == 'true'\n {8}uses: actions\/deploy-pages/);
  assert.match(y, /if: needs\.deploy\.outputs\.done == 'true'/);
});
test('계획 기안 창은 기록물철 등으로 다시 그려도 적던 내용이 있다는 표시를 잇는다', async () => {
  const src = read('src/live/wc/drafting/plan-draft.js');
  const mk = () => ({handlers: {}, addEventListener(k, h) { this.handlers[k] = h; }, querySelector: () => null, focus() {}, value: ''});
  let dlg; const nodes = {};
  const ov = {html: '', firstElementChild: {dataset: {touched: '1'}}, querySelector: q => q === '.pl-dlg' ? dlg : null};
  Object.defineProperty(ov, 'innerHTML', {get: () => ov.html, set: v => { ov.html = v; ov.firstElementChild = {dataset: {}}; dlg = mk(); for (const k of ['#plTitle', '#plBody', '#plSrc', '#plKeep', '#plErr', '#plNo', '#plOk', '#plBodyStats']) nodes[k] = mk(); }});
  const ctx = {S: {}, $: q => q === '#overlay' ? ov : nodes[q] || null, esc: s => String(s ?? ''), closeOverlay() {}, setTimeout() {}, MutationObserver: class { observe() {} disconnect() {} },
    R: {kstNow: () => ({y: 2026}), buildPlanSkeleton: () => ({text: '본문'}), patternTokens: () => []}};
  const f = runInNewContext(src + ';({askPlanDraft})', ctx);
  f.askPlanDraft(); await new Promise(r => setImmediate(r));
  assert.match(ov.html, /pl-dlg/); assert.equal(ov.firstElementChild.dataset.touched, undefined, '앞에 열렸던 창의 표시는 잇지 않는다');
  const pick = () => dlg.handlers.click({target: {closest: () => ({dataset: {plAct: 'binder', v: '예시철'}})}});
  await pick(); assert.equal(ov.firstElementChild.dataset.touched, undefined);
  ov.firstElementChild.dataset.touched = '1'; await pick(); assert.equal(ov.firstElementChild.dataset.touched, '1');
});
