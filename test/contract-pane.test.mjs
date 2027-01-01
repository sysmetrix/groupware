// v1.170: 처리 창에 연 그룹웨어 원래 화면의 점검(오류 화면·끝까지 빈 화면은 변경 신호, 권한 없음은 문서 상태).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {contractCheckOnDemand, contractOdRows} from '../src/live/contract.mjs';

const body = '결재 문서 본문 '.repeat(20);
test('정상 문서는 문제없음', () => assert.equal(contractCheckOnDemand('paneOpen', {text: body, tries: 0, max: 8}).ok, true));
test('열람 권한 없음은 변경 신호가 아니다(안내만)', () => {
  const r = contractCheckOnDemand('paneOpen', {text: '열람할 권한이 없습니다.', tries: 0, max: 8});
  assert.equal(r.ok, true); assert.equal(r.pane, 'denied');
});
test('오류 화면은 문제', () => {
  for (const text of ['페이지를 찾을 수 없습니다 ' + body, 'Internal Server Error', '시스템 오류가 발생했습니다.']) {
    const r = contractCheckOnDemand('paneOpen', {text, tries: 2, max: 8}); assert.equal(r.ok, false, text); assert.equal(r.issues[0].kind, 'error-page');
  }
});
test('끝까지 빈 화면만 문제(아직 다시 읽는 중이면 아님)', () => {
  assert.equal(contractCheckOnDemand('paneOpen', {text: '', tries: 3, max: 8}).ok, true);
  const r = contractCheckOnDemand('paneOpen', {text: ' ', tries: 8, max: 8});
  assert.equal(r.ok, false); assert.equal(r.issues[0].kind, 'empty-pane');
  assert.equal(contractCheckOnDemand('paneOpen', {text: body, tries: 8, max: 8}).ok, true, '긴 글이 있으면 정상');
});
test('진단 목록에 원본 화면 열기 줄이 있다', () => {
  assert.equal(contractOdRows({}).find(r => r.kind === 'paneOpen').state, 'unread');
  assert.equal(contractOdRows({paneOpen: {ok: false, issues: [{where: '원본 화면', detail: '빈 화면'}]}}).find(r => r.kind === 'paneOpen').state, 'check');
});
test('scanFrame 연결: 권한 없음은 다시 읽지 않고, 끝까지 읽은 뒤 paneContractNote 를 부른다', () => {
  const src = readFileSync(new URL('../src/live/wc/work/detail-pane.js', import.meta.url), 'utf8');
  assert.match(src, /length < 80 && !\/권한이 없\/\.test\(text\)/);
  assert.match(src, /paneContractNote\(text, tries, drawn\);/);
  const fn = src.match(/function paneContractNote\(text, tries, drawn = false\) \{[\s\S]*?\n  \}\n/)[0];
  const box = {style: {}, innerHTML: ''}, calls = [];
  const ctx = {S: {pane: {dirty: false}}, contractNote: (k, p) => { calls.push(k); return contractCheckOnDemand(k, p); }, $: () => box, ic: () => '', esc: s => s};
  vm.runInNewContext(fn + '\nthis.f = paneContractNote;', ctx);
  ctx.f(body, 0); assert.equal(box.style.display, undefined);
  ctx.f('열람할 권한이 없습니다.', 0); assert.match(box.innerHTML, /열람할 권한이 없거나/);
  ctx.f('', 8); assert.match(box.innerHTML, /retryOriginal/);
  ctx.f(body, 12); assert.equal(box.style.display, 'none', '늦게 내용이 오면 경고를 거둔다'); assert.doesNotMatch(box.innerHTML, /retryOriginal/);
  assert.deepEqual(calls, ['paneOpen', 'paneOpen', 'paneOpen', 'paneOpen']);
});
test('그림만 있는 붙임 미리보기는 빈 화면이 아니다', () => {
  assert.equal(contractCheckOnDemand('paneOpen', {text: '1 / 1', tries: 8, max: 8, drawn: true}).ok, true);
  assert.equal(contractCheckOnDemand('paneOpen', {text: '404 Not Found', tries: 8, max: 8, drawn: true}).ok, false, '오류 화면은 그림이 있어도 알린다');
});
function scanSetup(texts, {img = 0} = {}) {
  const src = readFileSync(new URL('../src/live/wc/work/detail-pane.js', import.meta.url), 'utf8');
  const code = src.slice(src.indexOf('  function paneContractNote'), src.indexOf('  // 지금 열린 원문이')) + src.slice(src.indexOf('  function paneDrawn'), src.indexOf('  const extractHtml'));
  const note = {style: {display: 'none'}, innerHTML: '입력 중입니다'}, timers = []; let n = 0;
  const rect = (width, height) => ({getBoundingClientRect: () => ({width, height})});
  const doc = {location: {hash: ''}, querySelector: () => null, querySelectorAll: s => s.startsWith('img') && img ? [rect(img, img)] : [], body: {get innerText() { return texts(n); }}};
  const S = {pane: {url: 'u', dirty: false}}, f = {isConnected: true, contentDocument: doc};
  const ctx = {S, $: s => s === '#dirtyNote' ? note : null, ic: () => '', esc: s => s, toast() {}, paneDocDate: () => '', R: {extractAllDeadlines: () => []}, setTimeout: fn => timers.push(fn), contractNote: (k, p) => contractCheckOnDemand(k, p)};
  vm.runInNewContext(code + '\nthis.scan = scanFrame;', ctx);
  ctx.scan(f, 'u');
  return {note, step(times) { for (let i = 0; i < times && timers.length; i++) { n++; timers.shift()(); } return note.style.display; }, left: () => timers.length};
}
test('오래 걸리는 화면은 불러오는 동안 경고하지 않는다', () => {
  const s = scanSetup(n => n < 15 ? 'Loading' : body);
  assert.equal(s.step(14), 'none'); assert.equal(s.step(5), 'none'); assert.equal(s.left(), 0);
});
test('빈 화면은 경고하고, 그 뒤 내용이 오면 경고를 거둔다', () => {
  const s = scanSetup(n => n < 12 ? '' : body);
  assert.equal(s.step(9), 'block'); assert.match(s.note.innerHTML, /빈 화면/);
  assert.equal(s.step(9), 'none'); assert.equal(s.note.innerHTML, '입력 중입니다'); assert.equal(s.left(), 0);
});
test('끝까지 불러오는 중이면 결국 알리고, 다시 읽기는 멈춘다', () => {
  const s = scanSetup(() => 'Loading'); assert.equal(s.step(40), 'block'); s.step(100); assert.equal(s.left(), 0);
});
test('그림으로 그려진 화면은 경고하지 않고, 작은 아이콘만 있으면 경고한다', () => {
  assert.equal(scanSetup(() => '1', {img: 400}).step(20), 'none');
  assert.equal(scanSetup(() => '1', {img: 24}).step(9), 'block');
});