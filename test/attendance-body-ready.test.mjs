import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../src/live/wc/attendance/request.js', import.meta.url), 'utf8');
const uiSrc = readFileSync(new URL('../src/live/wc/attendance/request-ui.js', import.meta.url), 'utf8');
const fn = vm.runInNewContext(uiSrc.slice(uiSrc.indexOf('  function attApprovalBodyState'), uiSrc.indexOf('  // 본문이 준비될 때까지')) + '\nattApprovalBodyState');
const ed = text => ({id: 'dzeditor_0', contentDocument: {body: {innerText: text}, querySelectorAll: () => []}});
const doc = frames => ({querySelectorAll: () => [{id: 'editorView_1', contentDocument: {querySelectorAll: () => frames}}]});
const trip = {type: 'trip', from: '2026-12-21'};
test('근태 결재 본문: 양식과 신청 날짜가 읽히면 ready, 편집기가 비어 있으면 wait, 편집기를 못 찾으면 unknown', () => {
  assert.equal(fn(doc([ed('출장정보 출장기간 2026-12-21(월)')]), trip), 'ready');
  assert.equal(fn(doc([ed('')]), trip), 'wait');
  assert.equal(fn(doc([ed('출장정보 출장기간 2026-12-20')]), trip), 'wait');
  assert.equal(fn(doc([]), trip), 'unknown');
  assert.equal(fn({querySelectorAll: () => []}, trip), 'unknown');
  assert.equal(fn(doc([ed('연차휴가 2026-12-21')]), {type: 'leave', from: '2026-12-21'}), 'ready');
});
test('임시저장 없이 본문 준비를 확인한 뒤 팝업을 포커스하고 감시한다', () => {
  const call = src.indexOf('await attAwaitApprovalBody(pd, spec, step, assertLive);');
  const focus = src.indexOf('pop.focus()', call);
  const watch = src.indexOf('attWatchApprovalPopup(pop, pd, spec, knownSubIds)');
  assert.ok(call > 0 && focus > call && watch > call);
  assert.doesNotMatch(src, /tempSaveDoc\(/);
  const helper = uiSrc.slice(uiSrc.indexOf('async function attAwaitApprovalBody'), uiSrc.indexOf('  // 결재 팝업이 상신 완료 후'));
  assert.match(helper, /if \(st === 'wait'\) throw new Error\('결재 본문 준비 미확인'\)/);
  assert.doesNotMatch(helper, /st === 'unknown'\) throw/);
});

test('attPopupPostState: 상신 완료·권한 없음·빈 화면·이탈 주소를 감지하고 입력 화면은 유지한다', () => {
  const postFn = vm.runInNewContext(
    'const GW_SEL = {binderInput: ".binder"};\n' +
    uiSrc.slice(uiSrc.indexOf('  function attPopupPostState'), uiSrc.indexOf('  // 열린 결재 팝업을 감시하다가')) +
    '\nattPopupPostState'
  );
  const mkDoc = (hasBinder, text) => ({
    querySelector: sel => (hasBinder && sel === '.binder' ? {} : null),
    body: {innerText: text},
  });
  const pd = mkDoc(true, '결재상신');
  assert.equal(postFn({closed: true}, pd), 'closed');
  assert.equal(postFn({closed: false, document: pd, location: {href: 'https://gw.bwyf.or.kr/#/popup?MicroModuleCode=ea&diKeyCode=1'}}, pd), 'open');
  assert.equal(postFn({closed: false, document: pd, location: {href: 'https://gw.bwyf.or.kr/#/home'}}, pd), 'left');
  assert.equal(postFn({closed: false, document: mkDoc(false, '이 문서를 열람할 권한이 없습니다.'), location: {href: 'https://gw.bwyf.or.kr/#/popup?MicroModuleCode=ea&diKeyCode=1'}}, pd), 'done');
  assert.equal(postFn({closed: false, document: mkDoc(false, ''), location: {href: 'https://gw.bwyf.or.kr/#/popup?MicroModuleCode=ea&diKeyCode=1'}}, pd), 'blank');
});