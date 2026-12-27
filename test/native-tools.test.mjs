// 그룹웨어 기능 줄: 고른 문서를 번호로 똑같이 고르고, 맞지 않으면 누르지 않는다. 확인창에는 답하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../src/live/wc/work/native-tools.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
// 원래 목록 흉내: 줄에는 번호가 없고, 줄을 그린 자료(listSet)에만 있다.
function nativePage(ids, {label = '회수', same = true, stuck = ''} = {}) {
  const log = [], data = Object.fromEntries(ids.map((id, i) => [i, {diKeyCode: id}]));
  const rows = ids.map(id => {
    const row = {on: false, parentElement: null, scrollHeight: 0, clientHeight: 0, querySelector: q => q === 'label' ? {click: () => { if (id !== stuck) row.on = !row.on; }} : q === 'label svg polygon' && row.on ? {} : null};
    row.__reactInternalInstance$x = {memoizedProps: {}, return: {memoizedProps: {listSet: same ? data : {0: data[0]}}, return: null}};
    return row;
  });
  const btn = {textContent: label, disabled: false, style: {}, getClientRects: () => [1], click: () => log.push([label, ...ids.filter((id, i) => rows[i].on)]), scrollIntoView() {}};
  return {log, rows, btn, doc: {location: {hash: '#/UC/UCA/UCA0000?pageCode=UCA1020&x=pageCode=UCA2010'}, defaultView: {getComputedStyle: () => ({overflowY: ''})}, querySelector: () => null, querySelectorAll: q => q === 'li.listChk' ? rows : q === 'button' ? [btn] : []}};
}
function harness(page, {active = false} = {}) {
  const toasts = [], frame = {isConnected: true, contentDocument: page.doc}, S = {pane: {url: ''}, open: false};
  const ctx = {S, HOME_ACTS: {}, AP_VERB: {submitted: '열기', pending: '결재하기'}, currentKey: 'U', esc, ic: () => '', findMail: () => null, root: {querySelectorAll: () => [], querySelector: () => null},
    $: q => (q === '#frame iframe' ? frame : null), openUrl: u => { S.pane.url = u; return true; }, GW: {links: {route: r => r}}, wait: async () => {}, setTimeout() {}, toast: t => toasts.push(t), navigator: {userActivation: {isActive: active}}};
  vm.runInNewContext(SRC + '\nObject.assign(globalThis, {NAT, NAT_BARS, natLine, natOpen, natPicks, natLeave});', ctx);
  return {ctx, frame, toasts, S};
}
const names = html => [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(m => m[1]);
const bar = (h, k, g, i) => h.ctx.NAT_BARS[k].g[g][i];

test('고른 문서만 번호로 찾아 고른 뒤 버튼을 한 번 누른다', async () => {
  const p = nativePage(['11', '12', '13']), h = harness(p);
  await h.ctx.natOpen('submitted', bar(h, 'submitted', 1, 0), ['12']);
  assert.deepEqual(p.log, [['회수', '12']]);
});
test('원래 화면에 다른 문서가 이미 골라져 있거나, 문서가 없거나, 골라지지 않으면 누르지 않는다', async () => {
  const a = nativePage(['11', '12']); a.rows[0].on = true;
  const b = nativePage(['11', '12']), c = nativePage(['11', '12'], {stuck: '12'}), d = nativePage(['11', '12'], {same: false});
  for (const [p, id] of [[a, '12'], [b, '99'], [c, '12'], [d, '12']]) {
    const h = harness(p); await h.ctx.natOpen('submitted', bar(h, 'submitted', 1, 0), [id]);
    assert.deepEqual(p.log, []); assert.match(h.toasts[0], /누르지 않았습니다/);
  }
});
test('고를 수 없는 버튼이나 없는 버튼은 까닭을 알린다', async () => {
  const p = nativePage(['11']); p.btn.disabled = true;
  const h = harness(p); await h.ctx.natOpen('submitted', bar(h, 'submitted', 1, 0), ['11']);
  assert.deepEqual(p.log, []); assert.match(h.toasts[0], /쓸 수 없습니다/);
  const q = harness(nativePage(['11'], {label: '다른 버튼'})); await q.ctx.natOpen('submitted', bar(q, 'submitted', 1, 0), ['11']);
  assert.match(q.toasts[0], /찾지 못했습니다/);
});
test('기다리는 사이 창을 닫으면 누르지 않는다', async () => {
  const p = nativePage(['11']), h = harness(p); h.ctx.wait = async () => { h.frame.isConnected = false; };
  await h.ctx.natOpen('submitted', bar(h, 'submitted', 1, 0), ['11']); assert.deepEqual(p.log, []);
});
test('새 창을 띄우는 연속결재는 사람이 막 누른 때가 아니면 어디를 누를지 짚어 준다', async () => {
  const p = nativePage(['11'], {label: '연속결재'}), h = harness(p);
  await h.ctx.natOpen('pending', bar(h, 'pending', 0, 1), ['11']);
  assert.deepEqual(p.log, []); assert.match(h.toasts[0], /눌러 주세요/); assert.ok(p.btn.style.outline);
});
test('버튼 구성: 고르기 전에는 막고, 하나만 되는 기능은 여러 건에서 막는다', () => {
  const h = harness(nativePage([])), line = () => h.ctx.natLine('submitted'), off = () => [...line().matchAll(/<button[^>]*data-v="(submitted:\d:\d)"[^>]*>/g)].filter(m => / disabled/.test(m[0])).map(m => m[1]);
  h.ctx.natPicks('submitted', ['1', '2']);
  assert.deepEqual(names(line()).slice(0, 3), ['열람지정', '재기안', '회수']); assert.equal(off().length, 3);
  h.ctx.NAT.ids.add('1'); assert.deepEqual(off(), []);
  h.ctx.NAT.ids.add('2'); assert.deepEqual(off(), ['submitted:0:1', 'submitted:1:0']);
});
test('계정이나 목록이 바뀌면 고른 것을 비우고, 사라진 문서는 빼고 센다', () => {
  const h = harness(nativePage([])); h.ctx.natPicks('submitted'); h.ctx.NAT.ids.add('1'); h.ctx.NAT.ids.add('2');
  assert.equal(h.ctx.natPicks('submitted', ['2', '3']).join(), '2');
  assert.equal(h.ctx.natPicks('viewing').length, 0);
  h.ctx.NAT.ids.add('9'); h.ctx.currentKey = 'V'; assert.equal(h.ctx.natPicks('viewing').length, 0);
});
test('비서는 확인창의 확인·삭제 버튼을 찾거나 누르지 않는다', () => {
  assert.doesNotMatch(SRC, /'확인'|완전삭제|OBTAlert|OBTDialog/);
});
test('버튼이 켜지길 기다리는 사이 고른 것이 바뀌거나 창 안에서 다른 메뉴로 옮기거나 계정이 바뀌면 누르지 않는다', async () => {
  for (const change of [(h, p) => { p.rows[0].on = true; }, (h, p) => { p.doc.location.hash = '#/UC/UCA/UCA0000?pageCode=UCA4020'; }, h => { h.ctx.currentKey = 'V'; }, h => { h.frame.contentDocument = {location: {hash: ''}}; }]) {
    const p = nativePage(['11', '12']), h = harness(p); let n = 0; p.btn.disabled = true;
    h.ctx.wait = async ms => { if (ms === 150 && ++n === 2) { change(h, p); p.btn.disabled = false; } };
    await h.ctx.natOpen('submitted', bar(h, 'submitted', 1, 0), ['12']);
    assert.deepEqual(p.log, []);
  }
});
test('다른 화면을 거쳐 돌아오면 앞서 고른 것이 남지 않는다', () => {
  const h = harness(nativePage([])); Object.assign(h.S, {view: 'approval', apTab: 'submitted'});
  h.ctx.natPicks('submitted'); h.ctx.NAT.ids.add('1'); h.ctx.natLeave(); assert.equal(h.ctx.NAT.ids.size, 1);
  h.S.view = 'home'; h.ctx.natLeave(); assert.equal(h.ctx.NAT.ids.size, 0);
});
