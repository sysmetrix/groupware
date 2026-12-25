import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {GW_SEL_SRC} from './lib/storage.mjs';
import {draftIndentPt} from '../src/live/draft-model.mjs';
const s = readFileSync(new URL('../src/live/wc/drafting/draft-engine.js', import.meta.url), 'utf8');
// 문단마다 모양을 따로 기억하는 가짜 한글 편집기. stuck 번째 문단은 모양이 바뀌지 않는다.
const env = ({stuck = -1} = {}) => {
  let raw = '', at = 0; const shapes = {}, base = {LeftMargin: 0, Indentation: 0, AlignType: 0, BreakNonLatinWord: 1};
  const c = {PutFieldText(_k, v) { raw = v.replace(/(?<!\r)\n/g, ''); }, GetFieldText: () => raw, MoveToField() {}, GetPos: () => ({list: 3, para: 5, pos: 0}), SetPos(_l, p) { at = p - 5; }, Run() {},
    CreateAction: () => ({CreateSet: () => { const v = {}; return {v, SetItem(k, x) { v[k] = x; }, Item: k => v[k]}; }, GetDefault(x) { Object.assign(x.v, shapes[at] || base); }, Execute(x) { if (at !== stuck) shapes[at] = {...x.v}; return true; }})};
  const fn = vm.runInNewContext(GW_SEL_SRC + '\n' + s.slice(s.indexOf('function putBody('), s.indexOf('  function preflight(')) + ';putBody', {R: {draftIndentPt}});
  return {shapes, raw: () => raw, put: text => fn({contentDocument: {querySelector: () => ({contentWindow: {HwpCtrl: c}})}}, {text, lines: text.split(/\r?\n/)})};
};
test('실제 한글 필드가 단독 LF를 버려도 검토한 빈 문단과 줄바꿈을 보존한다', () => {
  const e = env(), text = '1. 관련\n\n2. 실제 결과\n끝.';
  assert.equal(e.put(text).ok, true); assert.equal(e.raw(), text.replace(/\n/g, '\r\n'));
});
test('둘째 줄 자리: 결재문서에서 잰 값과 같다', () => {
  const pt = {'2. 결과를 보고합니다.': 18, '  가. 기    간: 2026. 7. 1.': 96, '  나. 예산과목: 정책)전략': 96, '  1. 사 업 명: 모의': 90, '  가. 지출내역': 36, '  가. 2026. 11. 22. 14:00': 36, '붙임  결과보고서 1부.  끝.': 36, '붙임  1. 결과보고서 1부.': 54, '      2. 현황표 1부.  끝.': 54, '     1) 산출 지표 60개': 48, '': 0, '이어지는 글': 0, '  가. 사 업 명: ': 0};
  for (const [l, v] of Object.entries(pt)) assert.equal(draftIndentPt(l), v, JSON.stringify(l));
});
test('항목 줄은 내어쓰기·왼쪽 정렬·낱말 단위로 바뀌고, 빈 줄과 보통 글은 그대로다', () => {
  const e = env(), r = e.put('1. 관련입니다.\r\n  가. 주요내용: 긴 내용\r\n\r\n이어지는 글\r\n붙임  결과보고서 1부.  끝.');
  assert.equal(r.ok, true); assert.match(r.detail, /줄 맞춤 3\/3/);
  assert.deepEqual(JSON.parse(JSON.stringify(e.shapes)), {0: {LeftMargin: 0, Indentation: -3600, AlignType: 1, BreakNonLatinWord: 0}, 1: {LeftMargin: 0, Indentation: -19200, AlignType: 1, BreakNonLatinWord: 0}, 4: {LeftMargin: 0, Indentation: -7200, AlignType: 1, BreakNonLatinWord: 0}});
  const bad = env({stuck: 1}).put('1. 관련입니다.\r\n  가. 주요내용: 긴 내용'); assert.equal(bad.ok, false, '문단 모양이 안 들어가면 임시저장하지 않는다'); assert.match(bad.detail, /1\/2/);
});
test('기안 본문을 만드는 모든 길이 같은 줄 맞춤을 쓴다', () => {
  for (const f of ['drafting/result-review.js', 'drafting/result-body.js', 'drafting/plan-draft.js', 'work/detail-pane.js']) assert.doesNotMatch(readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8'), /\bhang\b/, f);
});
