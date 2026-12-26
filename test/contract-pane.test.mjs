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
  assert.match(src, /tries < 8 && !\/권한이 없\/\.test\(text\)/);
  assert.match(src, /paneContractNote\(text, tries\);/);
  const fn = src.match(/function paneContractNote\(text, tries\) \{[\s\S]*?\n  \}\n/)[0];
  const box = {style: {}, innerHTML: ''}, calls = [];
  const ctx = {contractNote: (k, p) => { calls.push(k); return contractCheckOnDemand(k, p); }, $: () => box, ic: () => '', esc: s => s};
  vm.runInNewContext(fn + '\nthis.f = paneContractNote;', ctx);
  ctx.f(body, 0); assert.equal(box.style.display, undefined);
  ctx.f('열람할 권한이 없습니다.', 0); assert.match(box.innerHTML, /열람할 권한이 없거나/);
  ctx.f('', 8); assert.match(box.innerHTML, /retryOriginal/);
  assert.deepEqual(calls, ['paneOpen', 'paneOpen', 'paneOpen']);
});