import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('../src/live/wc/attendance/request.js', import.meta.url), 'utf8');
const fn = vm.runInNewContext(src.slice(src.indexOf('  function attApprovalBodyState'), src.indexOf('  const ATT_FORM')) + '\nattApprovalBodyState');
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
test('본문이 비어 있다고 확인되면 임시저장을 시도하지 않고, 편집기를 못 찾으면 기존처럼 시도한다', () => {
  const wait = src.indexOf("await waitFor(() => { assertLive(); return attApprovalBodyState(pd, spec) === 'ready'; }");
  const halt = src.indexOf("if (bodyState === 'wait') throw new Error('결재 본문 준비 미확인')", wait);
  const save = src.indexOf('const ts = await tempSaveDoc(', wait);
  assert.ok(wait > 0 && halt > wait && save > halt);
  assert.doesNotMatch(src, /bodyState === 'unknown'\) throw/);
});
