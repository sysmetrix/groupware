import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {GW_SEL_SRC} from './lib/storage.mjs';
import * as R from '../src/live/briefing.mjs';
const detail = readFileSync(new URL('../src/live/wc/work/detail-pane.js', import.meta.url), 'utf8');
const chunk = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
const URL_OF = id => `https://gw.bwyf.or.kr/#popup?MicroModuleCode=ea&callComp=UCAP001&diKeyCode=${id}&tiKeyCode=40`;
function harness(S) {
  let confirms = 0, message = '';
  const ctx = {S, R, $: () => null, confirm: m => { confirms++; message = m; return false; }};
  const api = runInNewContext(chunk(detail, '  const PANE_ACTION_LISTS', '  function markPaneDirty') + chunk(detail, '  function leavePane()', '  // After the user') + ';({paneDocDone,leavePane})', ctx);
  return {api, S, confirms: () => confirms, message: () => message};
}
const lists = (kind, status) => ({approval: {lists: {[kind]: {docs: [{docId: 'd1', url: URL_OF('111'), status}]}}}});
test('결재완료된 내 상신문서는 닫을 때 묻지 않는다', () => {
  const h = harness({pane: {url: URL_OF('111'), dirty: true}, a: lists('submitted', '결재완료(이은경)')});
  assert.equal(h.api.paneDocDone(), true); assert.equal(h.api.leavePane(), true); assert.equal(h.confirms(), 0); assert.equal(h.S.pane.dirty, false);
});
test('결재중 문서는 입력이 있으면 짧게 한 번 묻는다', () => {
  const h = harness({pane: {url: URL_OF('111'), dirty: true}, a: lists('submitted', '결재중(서원하)')});
  assert.equal(h.api.paneDocDone(), false); assert.equal(h.api.leavePane(), false); assert.equal(h.confirms(), 1);
  assert.ok(h.message().length < 60, '경고 문구는 한 줄로 짧게: ' + h.message());
});
test('배부·접수·발송 대기 문서는 결재완료여도 내가 이어서 처리하므로 계속 묻는다', () => {
  for (const kind of ['distWaiting', 'myReceipt', 'deptWaiting', 'sendWaiting', 'pending']) {
    const h = harness({pane: {url: URL_OF('111'), dirty: true}, a: lists(kind, '결재완료(이은경)')});
    assert.equal(h.api.paneDocDone(), false, kind); assert.equal(h.api.leavePane(), false, kind);
  }
});
test('목록에서 찾지 못한 문서는 완료로 보지 않는다', () => {
  const h = harness({pane: {url: URL_OF('999'), dirty: true}, a: lists('submitted', '결재완료(이은경)')});
  assert.equal(h.api.paneDocDone(), false);
});
test('그룹웨어 문서 보기 화면(editorView)은 입력으로 세지 않는다', () => {
  assert.match(detail, /editorView\\\.html/);
  assert.match(detail, /'hidden', 'password', 'button', 'submit', 'file'/);
});
test('예산 집행 원장 줄은 결재문서 원본을 바로 연다', () => {
  const src = readFileSync(new URL('../src/live/wc/budget/actions.js', import.meta.url), 'utf8');
  assert.match(src, /HOME_ACTS\.ledgerRow = [\s\S]*?findAndOpenDocNo\(r\.docNo, r\.desc, r\.date\)/);
});
test('문서를 누르는 여러 영역이 같은 방식(원본 바로 열기)을 쓴다', () => {
  for (const [file, re] of [['chat/ui.js', /selectAction\(v, \{openDocument: true\}\)/], ['chat/ui.js', /selectAction\(itemKey, \{openDocument: true\}\)/], ['core/overlays.js', /selectAction\(x\.key, \{openDocument: true\}\)/], ['schedule/actions.js', /selectAction\(el\.dataset\.k, \{openDocument: true\}\)/], ['work/actions.js', /selDeadline[^\n]*openDocument: true/], ['todo/todo-views.js', /selectAction\(act\.key, \{openDocument: true\}\)/], ['todo/actions.js', /selectAction\(k, \{openDocument: true\}\)/], ['chat/open.js', /selectAction\(p\.x\.key, \{openDocument: true\}\)/]])
    assert.match(readFileSync(new URL('../src/live/wc/' + file, import.meta.url), 'utf8'), re, file);
});
test('문서 화면에 칸이 늦게 생겨도 고친 것으로 세지 않지만, 처음 있던 칸을 고치면 센다', () => {
  const fields = [{tagName: 'INPUT', type: 'text', value: 'a', checked: false}], listeners = {};
  const doc = {location: {href: 'https://gw.bwyf.or.kr/'}, querySelectorAll: s => s === 'iframe' ? [] : fields, querySelector: () => null, addEventListener: (n, fn) => listeners[n] = fn};
  const frame = {isConnected: true, contentDocument: doc};
  const S = {pane: {url: '/doc', dirty: false}};
  const api = runInNewContext(GW_SEL_SRC + chunk(detail, '  function markPaneDirty', '  // 메일 쓰기') + chunk(detail, '  function leavePane()', '  // After the user') + ';({watchDirty,leavePane})', {S, $: s => s === '#frame iframe' ? frame : {style: {}}, setInterval: () => 1, clearInterval() {}, confirm: () => false});
  api.watchDirty(frame, '/doc');
  fields.push({tagName: 'DIV', type: undefined, value: undefined, checked: undefined, isContentEditable: true, innerHTML: '<p>늦게 그려짐</p>'});
  assert.equal(api.leavePane(), true, '늦게 생긴 칸은 묻지 않는다');
  fields[0].value = 'b';
  assert.equal(api.leavePane(), false, '처음부터 있던 칸을 고치면 묻는다');
});
