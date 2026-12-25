import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {GW_SEL_SRC} from './lib/storage.mjs';
import {draftIndentPt, draftParas, draftFit, draftView, draftBreaks, draftLayout, draftSqueeze, hwpmlBreaks, textWidthPt, DRAFT_LINE_PT, DRAFT_SQUEEZE} from '../src/live/draft-model.mjs';
const s = readFileSync(new URL('../src/live/wc/drafting/hwp-fill.js', import.meta.url), 'utf8');
// 문단마다 모양을 따로 기억하는 가짜 한글 편집기. stuck 번째 문단은 모양이 바뀌지 않는다.
const env = ({stuck = -1} = {}) => {
  let raw = '', at = 0; const shapes = {}, base = {LeftMargin: 0, Indentation: 0, AlignType: 0, BreakNonLatinWord: 1};
  const c = {PutFieldText(_k, v) { raw = v.replace(/(?<!\r)\n/g, ''); }, GetFieldText: () => raw, MoveToField() {}, GetPos: () => ({list: 3, para: 5, pos: 0}), SetPos(_l, p) { at = p - 5; }, Run() {},
    CreateAction: () => ({CreateSet: () => { const v = {}; return {v, SetItem(k, x) { v[k] = x; }, Item: k => v[k]}; }, GetDefault(x) { Object.assign(x.v, shapes[at] || base); }, Execute(x) { if (at !== stuck) shapes[at] = {...x.v}; return true; }})};
  const fn = vm.runInNewContext(GW_SEL_SRC + '\n' + s.slice(s.indexOf('function putBody('), s.indexOf('  // v1.75: 본문의 표 자리')) + ';putBody', {R: {draftParas, draftFit, DRAFT_SQUEEZE}});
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

// 문단을 글자·줄바꿈·자간까지 들고 있는 편집기. 줄 번호는 글자 폭으로 센다.
const layEnv = ({noBreak = false} = {}) => {
  let paras = [], cur = [0, 0], sel = null; const shapes = {};
  const lineOf = (p, pos) => { let n = 0; for (let i = 0; i < p; i++) n += 1 + paras[i].filter(c => c.ch === '\v').length; let w = 0; const ind = -(shapes[p]?.Indentation || 0) / 200; for (let i = 0; i < Math.min(pos, paras[p].length); i++) { const c = paras[p][i]; if (c.ch === '\v') { n++; w = ind; continue; } w += textWidthPt(c.ch) * (1 + c.sp / 100); if (w > DRAFT_LINE_PT) { n++; w = ind + textWidthPt(c.ch); } } return n; };
  const off = p => (p ? 0 : 8);
  const c = {PutFieldText(_k, v) { paras = v.split('\r\n').map(l => [...l].map(ch => ({ch, sp: 0}))); }, GetFieldText: () => paras.map(p => p.map(x => x.ch).join('').replace(/\v/g, '')).join('\r\n'), MoveToField() {}, GetPos: () => ({list: 0, para: 4, pos: 8}),
    SetPos(_l, p, pos) { cur = [p - 4, pos - off(p - 4)]; }, KeyIndicator: () => ({line: lineOf(cur[0], cur[1])}), SelectText(p, a, _q, b) { sel = [p - 4, a - off(p - 4), b - off(p - 4)]; }, Run(k) { if (k === 'BreakLine' && !noBreak) paras[cur[0]].splice(cur[1], 0, {ch: '\v', sp: 0}); },
    CreateAction: name => ({CreateSet: () => { const v = {}; return {v, SetItem(k, x) { v[k] = x; }, Item: k => v[k]}; }, GetDefault(x) { if (name === 'ParagraphShape') Object.assign(x.v, shapes[cur[0]] || {}); }, Execute(x) { if (name === 'ParagraphShape') shapes[cur[0]] = {...x.v}; else for (let i = sel[1]; i < sel[2]; i++) paras[sel[0]][i].sp = x.v.SpacingHangul; }})};
  const fn = vm.runInNewContext(GW_SEL_SRC + '\n' + s.slice(s.indexOf('function putBody('), s.indexOf('  // v1.75: 본문의 표 자리')) + ';putBody', {R: {draftParas, draftFit, DRAFT_SQUEEZE}});
  return {sp: p => paras[p].map(x => x.sp), text: p => paras[p].map(x => x.ch).join(''), put: text => fn({contentDocument: {querySelector: () => ({contentWindow: {HwpCtrl: c}})}}, {text, lines: text.split(/\r?\n/)})};
};
const BUD = '  사. 예산과목: 정책)전략경영실 운영 단위)시민성과 행동을 잇는 참여 플랫폼 구축 세부)젠더·유스 거버넌스 운영 편성목)경비 통계목)일반보상금 부기)젠더·유스 거버넌스 보상금(자)';
const cut = (p, brk) => draftBreaks([p], brk)[0].split('\v').map(x => x.trim());
test('예산과목은 올린 문서와 같은 자리에서 나눈다', () => {
  assert.deepEqual(cut(BUD).slice(1), ['세부)젠더·유스 거버넌스 운영 편성목)경비 통계목)일반보상금', '부기)젠더·유스 거버넌스 보상금(자)']);
  assert.deepEqual(cut(BUD.replace(/세부.*/, '세부)젠더·유스 거버넌스 운영편성목)경비 통계목)사무관리비 부기)참석수당(출)편성목)경비 통계목)행사운영비 부기)운영비(출)')).slice(1), ['세부)젠더·유스 거버넌스 운영', '편성목)경비 통계목)사무관리비 부기)참석수당(출)', '편성목)경비 통계목)행사운영비 부기)운영비(출)'], '과목이 여럿이면 하나에 한 줄, 붙어 읽힌 글자도 가른다');
  assert.equal(cut('  마. 예산과목: 정책)예시 단위)예시 세부)예시 편성목)경비').length, 1, '한 줄에 들어가면 나누지 않는다');
});
test('지난 문서에서 직접 나눈 자리와 ※ 앞에서 나누고, 짧은 ※는 그대로 둔다', () => {
  const xml = '<P A="1"><TEXT CharShape="1"><CHAR>  가. 사 업 명: 예시 워크숍 과정 (1기)</CHAR></TEXT><TEXT><CHAR>\n   <LINEBREAK/>\n </CHAR></TEXT><TEXT><CHAR>추가 - 예시 &lt;심화&gt; 과정</CHAR></TEXT></P>';
  const r = hwpmlBreaks(xml, '1. 관련\r\n  가. 사 업 명: 예시 워크숍 과정 (1기)추가 - 예시 <심화> 과정');
  assert.equal(r.body, '1. 관련\r\n  가. 사 업 명: 예시 워크숍 과정 (1기) 추가 - 예시 <심화> 과정'); assert.equal(r.brk.length, 1);
  assert.deepEqual(cut('  다. 사 업 명: 예시 워크숍 과정 (1기) 추가 - 예시 <심화> 과정', r.brk).slice(1), ['추가 - 예시 <심화> 과정']);
  assert.equal(cut('  나. 운영일정: 2027. 1. 27.(수) <총 1회>※ 사전 학습').length, 2); assert.equal(cut('  사. 소요예산: 금2,500,000원 ※ 예시 지원사업비').length, 1);
  assert.deepEqual(hwpmlBreaks('', '가\r\n나'), {body: '가\r\n나', brk: []});
});
test('화면 칸과 문단을 오가도 같고, 직접 옮긴 줄은 그대로 둔다', () => {
  const v = draftLayout('1. 관련\n' + BUD + '\n\n붙임  1. 가 1부.2. 나 1부.  끝.');
  assert.match(v, /\n {16}세부\)/); assert.match(v, /붙임  1\. 가 1부\.\n {6}2\. 나 1부\.  끝\.$/); assert.equal(draftLayout(v), v); assert.equal(draftView(draftParas(v)), v);
  assert.equal(draftParas('  가. 예산과목: 정책)가\n                단위)나')[0], '  가. 예산과목: 정책)가 \v단위)나');
});
test('자간: 조금 넘치면 한 줄에 들어갈 만큼만 좁히고, 많이 넘치면 두지 않는다', () => {
  assert.equal(draftSqueeze(494, 494), 0); assert.equal(draftSqueeze(498, 494), -1); assert.equal(draftSqueeze(528, 494), -7); assert.equal(draftSqueeze(560, 494), 0);
  const long = '2. 2026년 청소년·청년 성장과 참여 지원을 위한 자문회의를 다음과 같이 운영하고자 합니다.';
  const e = layEnv(), r = e.put('1. 관련입니다.\r\n' + long + '\r\n' + draftLayout(BUD) + '\r\n  아. 비고: 짧은 글');
  assert.equal(r.ok, true, r.detail); assert.match(r.detail, /줄바꿈 2\/2 · 자간 맞춤 1줄/); assert.equal((e.text(2).match(/\v/g) || []).length, 2);
  assert.ok(e.sp(1)[0] < 0 && e.sp(1)[0] >= -7); assert.ok(e.sp(3).every(x => x === 0));
  assert.equal(layEnv({noBreak: true}).put(draftLayout(BUD)).ok, false, '줄바꿈이 안 들어가면 임시저장하지 않는다');
});

test('예산과목은 다른 문서의 자리로 더 쪼개지 않고 맞춤 빈칸을 지키며, ※는 모두 새 줄로 내린다', () => {
  assert.deepEqual(cut(BUD, [['젠더·유스거버넌스', '편성목)경비통'], ['목)일반보상금', '부기)젠더·유']]), cut(BUD));
  const many = '  라. 예산과목: 정책)전략경영실 운영 단위)시민성과 행동을 잇는 참여 플랫폼 구축 세부)예시 운영 편성목)경비 통계목)회의비     부기)회의비(자) 통계목)행사운영비 부기)운영비(출).  끝.';
  assert.deepEqual(cut(many).slice(1), ['세부)예시 운영 편성목)경비', '통계목)회의비     부기)회의비(자)', '통계목)행사운영비 부기)운영비(출).  끝.']);
  assert.equal(cut('  2. 일    시: 2026. 6. 14.(일) <4회> ※ 본 교육: 매주※ 수료식: 7. 11.(토)').length, 3);
});

test('과목마다 한 줄일 때, 자간을 좁혀 들어가는 과목은 부기를 떼어 놓지 않는다', () => {
  const p = '  아. 예산과목: 정책)전략경영실 단위)시민성과 행동을 잇는 참여 플랫폼 구축 세부)젠더·유스 거버넌스 운영 편성목)경비 통계목)사무관리비 부기)젠더·유스 거버넌스 회의 참석수당(출) 편성목)경비 통계목)행사운영비 부기)젠더·유스 거버넌스 운영비(출)';
  assert.deepEqual(cut(p).slice(1), ['세부)젠더·유스 거버넌스 운영', '편성목)경비 통계목)사무관리비 부기)젠더·유스 거버넌스 회의 참석수당(출)', '편성목)경비 통계목)행사운영비 부기)젠더·유스 거버넌스 운영비(출)']);
  const e = layEnv(), r = e.put(draftView(draftBreaks([p]))); assert.equal(r.ok, true, r.detail); assert.ok(e.sp(0).every((x, i) => e.text(0)[i] === '\v' || e.text(0)[i] === ' ' || x === -7), '문단 전체를 같은 자간으로');
  assert.equal(draftBreaks([p], [], {squeeze: false})[0].split('\v').length, 5);
  assert.equal(draftBreaks([p.replace('운영 편성목', '운영편성목')], [], {budget: false})[0], p, '자동 줄바꿈을 고르면 나누지 않고 붙은 글자만 띄운다');
});
