// 새 판으로 스스로 바꾸기 전에, 저장하지 않은 내용이 있으면 미룬다. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = p => readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const gov = read('safety/governance.js'), res = read('schedule/resource.js'), todo = read('todo/todo-handlers.js');

function apply(over = {}) {
  let ran = 0;
  const c = {S: {open: false, pane: {}, settings: {}, updReady: {sha256: 'x', version: '9.9.9'}, ...over.S}, UPDATE_META: 'm', sessionStorage: {getItem: () => '', setItem() {}}, updateApply: () => { ran++; }, logError() {}, renderNav() {}, toast() {}, updIdle: () => true,
    $: sel => (over.dom || {})[sel.startsWith('#overlay') ? 'mark' : sel] || null, todoUnsaved: () => !!over.todo, resUnsaved: () => !!over.res};
  vm.runInNewContext(cut(gov, '  const updDraft =', '  // 5분마다') + ';this.go = autoUpdateApply;', c);
  return {closed: c.go(), reopen: c.go(true), ran};
}
test('저장하지 않은 내용이 없으면 바꾸고, 있으면 닫혀 있어도 다시 열 때도 미룬다', () => {
  assert.equal(apply().ran, 1);
  for (const o of [{todo: 1}, {res: 1}, {dom: {mark: {}}}, {dom: {'#chInput': {value: ' 질문 '}}}, {S: {chat: {draft: '쓰다 만 질문'}}}, {S: {pane: {dirty: true}}}, {S: {settings: {autoUpdate: false}}}]) {
    const r = apply(o); assert.deepEqual([r.closed, r.reopen, r.ran], [false, false, 0], JSON.stringify(o));
  }
  assert.equal(apply({dom: {'#chInput': {value: '  '}}}).ran, 1, '빈칸만 있으면 막지 않는다');
});
test('자원 예약: 직접 쓴 예약명·내용이나 올리는 중만 저장하지 않은 것으로 본다', () => {
  const run = (form, more = {}, dom = {}) => { const c = {S: {res: {form, list: [{resSeq: '1', name: '관용차량 예시'}], sel: '1', ...more}}, $: s => dom[s] || null}; vm.runInNewContext(cut(res, '  const resDefaultTitle', '\n') + '\n' + cut(res, '  function resUnsaved', '  function resSyncForm') + ';this.r = resUnsaved();', c); return c.r; };
  assert.equal(run({title: '', desc: ''}), false);
  assert.equal(run({title: '관용차량 예약', desc: ''}), false, '자동으로 넣은 이름');
  assert.equal(run({title: '예시 방문', desc: ''}), true);
  assert.equal(run({title: '', desc: '행선지'}), true);
  assert.equal(run({title: '', desc: '', auto: false}), true, '고른 시간');
  assert.equal(run({title: '', desc: '', auto: true}, {pform: {auto: false}}), true);
  assert.equal(run({title: '', desc: ''}, {confirm: true}), true);
  assert.equal(run({title: '', desc: ''}, {}, {'#resTitle': {value: '막 쓰는 중'}}), true, '아직 옮겨 적지 않은 칸도 본다');
  const c = {S: {}, $: () => null}; vm.runInNewContext(cut(res, '  function resUnsaved', '  function resSyncForm') + ';this.r = resUnsaved();', c); assert.equal(c.r, false);
});
test('할 일: 저장하지 못하고 남은 체크리스트나 결과 미확인은 본문이 같아도 저장하지 않은 것이다', () => {
  const run = TD => { const c = {TD: {sel: 'td1', dirty: true, editBase: {}, ...TD}, $: s => (s === '#tdeTitle' ? {} : null), todoReadEditor: () => ({}), todoEditorDiff: () => ({}), todoNewSnap: () => null}; vm.runInNewContext(cut(todo, '  function todoHasChanges', '  function todoForceClose') + ';this.r = todoUnsaved();', c); return c.r; };
  assert.equal(run({}), false);
  assert.equal(run({subRecovery: ['남은 항목']}), true);
  assert.equal(run({uncertain: true}), true);
  assert.equal(run({dirty: false, saving: true}), true);
  assert.equal(run({dirty: false, subRecovery: ['남은 항목']}), true, '본문만 다시 저장한 뒤');
  assert.equal(run({sel: '', saving: true}), false);
});

test('지금 바꾸기: 받는 동안 새로 적은 것이 있으면 다시 묻고, 거절하면 받아 두기만 한다', async () => {
  for (const [late, yes, want] of [[false, false, 1], [true, false, 0], [true, true, 1]]) {
    let typed = false, ran = 0, asked = 0; const S = {pane: {}, settings: {}};
    const c = {S, window: {}, allowed: () => true, leavePane: () => true, toast() {}, logError() {}, updateFetch: async () => { typed = late; return {version: '9.9.9'}; }, updateStore: async () => {}, updateApply: () => { ran++; }, confirm: () => { asked++; return yes; }, updDraft: () => typed};
    vm.runInNewContext(cut(gov, '  async function updateNow', '  /**') + ';this.go = updateNow;', c); await c.go();
    assert.deepEqual([ran, asked], [want, late ? 1 : 0]); if (!want) assert.deepEqual([S.updBusy, S.updReady.version], [false, '9.9.9']);
  }
});

test('닫으며 저장해도 남은 체크리스트가 있으면 편집창을 닫지 않는다', async () => {
  for (const [subRecovery, closed] of [[null, 1], [[], 1], [['남은 항목'], 0]]) {
    let n = 0; const c = {HOME_ACTS: {}, TD: {sel: 'td1', subRecovery}, closeOverlay() {}, todoSaveEditor: async () => { c.TD.dirty = false; }, todoForceClose: () => { n++; }};
    vm.runInNewContext(cut(todo, '  HOME_ACTS.tdAskSave', '\n'), c); await c.HOME_ACTS.tdAskSave(); assert.equal(n, closed);
  }
});
