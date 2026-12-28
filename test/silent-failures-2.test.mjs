// v1.172: 조용한 실패 정리 2차 — AI 팀 기록 저장 실패는 오류 기록에 남기고, 기안 사전점검은 한글 본문을 읽지 못하면 덮어쓰지 않고 멈춘다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const rd = p => readFileSync(new URL('../src/live/wc/' + p, import.meta.url), 'utf8');

test('AI 팀 실행 기록 저장 실패는 오류 기록(logError)에 남고 조용히 넘어가지 않는다', () => {
  const src = rd('chat/team.js');
  const hits = src.match(/catch \(e\) \{ if \(typeof logError === 'function'\) logError\('AI 팀 기록'/g) || [];
  assert.equal(hits.length, 3, '결과보고 문장 초안·계획서 검토·보고서 다듬기 세 곳');
  assert.doesNotMatch(src, /logActionRecord\(\{command: 'AI 팀:[^\n]*\} catch \{\} \}/);
});

test('사전점검: 한글 본문을 읽다 예외가 나면 비어 있다고 보지 않고 멈춘다', async () => {
  const src = rd('drafting/draft-engine.js');
  const fn = src.match(/function bodyFieldPresent\(ctrl\) \{[^\n]*\n/)[0] + src.match(/async function preflight\(f, spec\) \{[\s\S]*?\n  \}\n/)[0];
  const mk = ctrl => {
    const d = {contentDocument: null, querySelector: sel => (sel === 'HWP' ? {contentWindow: {HwpCtrl: ctrl}} : sel === 'TITLE' ? {value: ''} : null)};
    const f = {contentDocument: d, contentWindow: {}};
    const ctx = {GW_SEL: {hwpFrame: 'HWP', draftTitle: 'TITLE'}, allDlgs: () => [], isGwUpdateScreen: () => false, S: {pane: {}}, R: {draftOverwriteCheck: () => ({ok: true}), DRAFT_OVERWRITE_CHANGED: 'CHANGED'}, confirm: () => true};
    vm.runInNewContext(fn + '\nthis.f = preflight;', ctx);
    return ctx.f(f, {title: '제목', body: {text: '새 본문'}});
  };
  const msg = await mk({GetFieldText() { throw new Error('not ready'); }});
  assert.match(msg, /본문을 조회하지 못했습니다.*덮어쓰지 않으려고 멈췄습니다/);
});
test('사전점검: 본문 필드가 없는 표 양식은 읽기 예외가 나도 비어 있는 것으로 보고 진행한다', async () => {
  const src = rd('drafting/draft-engine.js');
  const fn = src.match(/function bodyFieldPresent\(ctrl\) \{[^\n]*\n/)[0] + src.match(/async function preflight\(f, spec\) \{[\s\S]*?\n  \}\n/)[0];
  const run = ctrl => {
    const d = {contentDocument: null, querySelector: sel => (sel === 'HWP' ? {contentWindow: {HwpCtrl: ctrl}} : sel === 'TITLE' ? {value: ''} : null)};
    const f = {contentDocument: d, contentWindow: {}};
    const ctx = {GW_SEL: {hwpFrame: 'HWP', draftTitle: 'TITLE'}, allDlgs: () => [], isGwUpdateScreen: () => false, S: {pane: {}}, R: {draftOverwriteCheck: () => ({ok: true}), DRAFT_OVERWRITE_CHANGED: 'CHANGED'}, confirm: () => true};
    vm.runInNewContext(fn + '\nthis.f = preflight;', ctx);
    return ctx.f(f, {title: '제목', body: {text: ''}});
  };
  const noField = {FieldExist: () => false, GetFieldText() { throw new Error('no field'); }};
  assert.equal(await run(noField), '', '필드가 없으면 진행');
  const hasField = {FieldExist: () => true, GetFieldText() { throw new Error('not ready'); }};
  assert.match(await run(hasField), /본문을 조회하지 못했습니다/, '필드가 있는데 못 읽으면 멈춤');
  const noApi = {GetFieldText() { throw new Error('x'); }};
  assert.match(await run(noApi), /본문을 조회하지 못했습니다/, 'FieldExist 를 못 쓰면 안전한 쪽(멈춤)');
});
