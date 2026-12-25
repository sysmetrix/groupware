// Authoring safety regressions for the work center fragments (no live API, no build).
// Each test pulls the real function source out of src/live/wc/*.js and runs it in a vm with mocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as DRAFT_R from '../src/live/briefing.mjs';
import {GW_SEL_SRC} from './lib/storage.mjs';

const read = f => fs.readFileSync(new URL(`../src/live/wc/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// Top-level fragment functions are indented 2 spaces and end at the first "\n  }\n"; one-line consts end at the line break.
function pick(file, head) {
  const s = read(file);
  const i = s.indexOf(`\n  ${head}`);
  assert.ok(i >= 0, `${head} not found in ${file}`);
  const end = head.startsWith('const ') ? s.indexOf('\n', i + 1) : s.indexOf('\n  }\n', i) + 4;
  return s.slice(i + 1, end);
}
function run(globals, parts, out) {
  const ctx = vm.createContext({...globals});
  return vm.runInContext(`${GW_SEL_SRC}\n${parts.join('\n')}\n;(${out})`, ctx);
}
const spy = (impl = () => {}) => { const f = (...a) => { f.calls.push(a); return impl(...a); }; f.calls = []; return f; };
const answers = list => spy(() => list.shift());

const BASE = new Date('2026-11-10T03:00:00Z'); // 2026-11-10 12:00 KST
const PARSE = pick('chat/command-console.js', 'function parseKoreanDate(');
const parseAt = base => { const p = run({}, [PARSE], 'parseKoreanDate'); return t => p(t, base); };

test('parseKoreanDate rejects impossible dates instead of rolling them over', () => {
  const p = parseAt(BASE);
  for (const t of ['2026-02-30', '2월 30일', '2/29', '2026.02.29', '4/31', '13/1', '0/5', '2026-13-01']) assert.equal(p(t), null, t);
  assert.equal(p('2028-02-29').iso, '2028-02-29');
});

test('parseKoreanDate honours an explicit year, past or future', () => {
  const p = parseAt(BASE);
  assert.equal(p('2027년 1월 5일 연차').iso, '2027-01-05');
  assert.equal(p('2027.1.5').iso, '2027-01-05');
  assert.equal(p('2025-12-31').iso, '2025-12-31');
  assert.equal(p('2026년 11월 20일 금요일').iso, '2026-11-20'); // explicit date beats the weekday word
});

test('parseKoreanDate without a year picks the nearest year, keeping recent past dates', () => {
  assert.equal(parseAt(BASE)('11/3').iso, '2026-11-03'); // last week stays this year (retroactive attendance)
  assert.equal(parseAt(BASE)('11월 20일').iso, '2026-11-20');
  assert.equal(parseAt(BASE)('3/5').iso, '2027-03-05');
  assert.equal(parseAt(new Date('2026-12-28T03:00:00Z'))('1/5').iso, '2027-01-05');
  assert.equal(parseAt(new Date('2026-01-03T03:00:00Z'))('12/28').iso, '2025-12-28');
  assert.equal(parseAt(BASE)('내일').iso, '2026-11-11');
  assert.equal(parseAt(BASE)('다음 주 수요일').iso, '2026-11-18');
});

test('attendance attYmd uses the validated parser', () => {
  const attYmd = run({BASE}, [`const parseKoreanDate = (t, b = BASE) => (${PARSE})(t, b);`, pick('attendance/request.js', 'const attYmd =')], 'attYmd');
  assert.equal(attYmd('2026-02-30'), '');
  assert.equal(attYmd('2/31'), '');
  assert.equal(attYmd(''), '');
  assert.equal(attYmd('2026-11-20'), '2026-11-20');
  assert.equal(attYmd('11-20'), '2026-11-20');
  assert.equal(attYmd('2027.01.05'), '2027-01-05');
});

// ---- navigation guard ----
const U = 'https://gw.example/#/popup?MicroModuleCode=ea&tiKeyCode=mg_1';
const PANE = [pick('work/detail-pane.js', 'function leavePane('), pick('work/detail-pane.js', 'function paneUrlSafe('), pick('work/detail-pane.js', 'function openUrl(')];
const paneEnv = (pane, confirmAnswers) => ({S: {sel: null, pane: {url: U, mounted: U, dirty: false, expanded: false, ...pane}}, confirm: answers(confirmAnswers), renderPane: spy()});

test('openUrl asks before reusing the same URL while the user is typing; decline changes nothing', () => {
  const g = paneEnv({dirty: true}, [false]);
  const openUrl = run(g, PANE, 'openUrl');
  assert.equal(openUrl(U, {title: 't'}), false);
  assert.equal(g.confirm.calls.length, 1);
  assert.equal(g.renderPane.calls.length, 0);
  assert.equal(g.S.pane.dirty, true);
  assert.equal(g.S.pane.mounted, U);
});

test('openUrl same URL: accepting discard remounts a fresh screen; clean pane is a silent no-op', () => {
  const g = paneEnv({dirty: true}, [true]);
  assert.equal(run(g, PANE, 'openUrl')(U), true);
  assert.equal(g.S.pane.mounted, '', 'forces renderPane to recreate the iframe');
  assert.equal(g.renderPane.calls.length, 1);
  const c = paneEnv({}, []);
  assert.equal(run(c, PANE, 'openUrl')(U), true);
  assert.equal(c.confirm.calls.length, 0);
  assert.equal(c.S.pane.mounted, U, 'no reload when nothing was typed');
  const u = paneEnv({url: '', mounted: ''}, [false]);
  assert.equal(run(u, PANE, 'openUrl')(U, {unread: true}), false, 'declined read receipt');
});

test('openDraftFrame aborts on declined same-URL navigation without waiting or touching the frame', async () => {
  const g = {...paneEnv({dirty: true}, [false]), GW: {links: {draft: () => U}}, wait: spy(async () => {}), $: spy()};
  const openDraftFrame = run(g, [...PANE, pick('drafting/draft-engine.js', 'async function openDraftFrame(')], 'openDraftFrame');
  assert.equal(await openDraftFrame('mg_1', '일반기안문', 't'), null);
  assert.equal(g.wait.calls.length + g.renderPane.calls.length, 0);
  assert.equal(g.S.pane.expanded, false);
});

// ---- attendance ----
const AU = 'https://gw.example/#/HP/HPD0110';
const ATT = [...PANE, pick('attendance/request.js', 'const ATT_FORM ='), pick('attendance/request.js', 'async function fillAttendanceForm(')];
const attEnv = (pane, confirmAnswers, frame = null) => ({...paneEnv({url: AU, mounted: AU, ...pane}, confirmAnswers), GW: {links: {route: () => AU}, routes: {attendanceRequest: 'HPD0110'}},
  wait: spy(async () => {}), waitFor: spy(async () => null), toast: spy(), installGuard: spy(), AUTO: {running: false, blocked: []}, $: spy(() => frame), logActionRecord: spy()});

test('fillAttendanceForm: declined same-URL navigation writes nothing', async () => {
  const g = attEnv({dirty: true}, [false]);
  await run(g, ATT, 'fillAttendanceForm')({type: 'leave', kind: '연차', from: '2026-11-20', to: '2026-11-20'});
  assert.equal(g.installGuard.calls.length + g.logActionRecord.calls.length, 0);
  assert.equal(g.AUTO.running, false);
});

test('fillAttendanceForm: an already open application is not overwritten without consent (single prompt)', async () => {
  const el = t => ({children: [], textContent: t, getBoundingClientRect: () => ({width: 10, height: 10})});
  const doc = {querySelectorAll: () => [el('연차휴가신청서'), el('신청정보')]};
  const g = attEnv({}, [false], {contentDocument: doc, contentWindow: {}});
  await run(g, ATT, 'fillAttendanceForm')({type: 'leave', kind: '연차', from: '2026-11-20', to: '2026-11-20'});
  assert.equal(g.confirm.calls.length, 1);
  assert.match(g.confirm.calls[0][0], /이미 열려 있는 신청서/);
  assert.equal(g.installGuard.calls.length + g.logActionRecord.calls.length, 0);
  assert.equal(g.AUTO.running, false);
});

// ---- draft preflight ----
const DRAFT = [pick('drafting/draft-engine.js', 'const dlgOf ='), pick('drafting/draft-engine.js', 'const allDlgs ='), pick('drafting/draft-engine.js', 'async function preflight('), pick('drafting/draft-engine.js', 'async function fillDraft(')];
function draftEnv({title = '', body = '', filled, base, answers: a = [], ask}) {
  const input = {value: title};
  const ctrl = {GetFieldText: () => body, PutFieldText: spy()};
  const f = {contentWindow: {__wcFilled: filled, __wcBase: base}, contentDocument: {querySelectorAll: () => [], querySelector: s => (/hwpBuild/.test(s) ? {contentWindow: {HwpCtrl: ctrl}} : /제목/.test(s) ? input : null)}};
  const g = {R: DRAFT_R, currentKey: 'u1', getUserKey: () => 'u1', S: {pane: {url: ''}}, ...(ask ? {askConfirm: ask} : {}), confirm: answers(a), installGuard: spy(), setNative: spy(), AUTO: {running: false, blocked: []}, window: {addEventListener() {}}, setTimeout() {}, wait: async () => {}};
  return {g, f, input, ctrl, api: run(g, DRAFT, '{preflight, fillDraft}')};
}
const SPEC = {title: '새 기안', meta: {}, body: {text: '1. 새 본문\r\n2. 둘째 줄', lines: ['1. 새 본문', '2. 둘째 줄'], hang: [false, false]}};

test('preflight asks before replacing an existing HWP body with a new one; decline stops before any write', async () => {
  const t = draftEnv({body: '사용자가 쓴 본문', answers: [false]});
  const steps = await t.api.fillDraft(t.f, SPEC);
  assert.equal(t.g.confirm.calls.length, 1);
  assert.equal(JSON.stringify(steps.map(s => [s.name, s.ok])), JSON.stringify([['사전점검', false]])); // vm realm arrays: compare by value
  assert.equal(t.g.installGuard.calls.length + t.g.setNative.calls.length + t.ctrl.PutFieldText.calls.length, 0);
  assert.equal(t.input.value, '');
});

test('preflight keeps existing protections and stays quiet on a fresh or identical form', async () => {
  const fresh = draftEnv({});
  assert.equal(await fresh.api.preflight(fresh.f, SPEC), '');
  assert.equal(fresh.g.confirm.calls.length, 0, 'fresh form: no prompt');
  const noBody = draftEnv({body: '내 본문', answers: [false]});
  assert.notEqual(await noBody.api.preflight(noBody.f, {...SPEC, body: null}), '');
  const typedTitle = draftEnv({title: '내가 쓴 제목', answers: [false]});
  assert.notEqual(await typedTitle.api.preflight(typedTitle.f, SPEC), '');
  const again = draftEnv({title: '새 기안', body: '1. 새 본문\r2. 둘째 줄'});
  assert.equal(await again.api.preflight(again.f, SPEC), '');
  assert.equal(again.g.confirm.calls.length, 0);
  const refill = draftEnv({title: '새 기안', filled: 1, answers: [false]});
  assert.notEqual(await refill.api.preflight(refill.f, SPEC), '');
});

test('v1.52 preflight: the form sample text of a window the assistant just opened is not asked about', async () => {
  const tpl = draftEnv({body: '1. 관련:\n2. 내용', base: {title: '', body: '1. 관련:\n2. 내용'}});
  assert.equal(await tpl.api.preflight(tpl.f, SPEC), '');
  assert.equal(tpl.g.confirm.calls.length, 0);
  // 양식 예시 글에서 한 글자라도 바뀌었으면(사람이 고침) 다시 묻는다
  const edited = draftEnv({body: '1. 관련: 내가 쓴 근거\n2. 내용', base: {title: '', body: '1. 관련:\n2. 내용'}, answers: [false]});
  assert.equal(await edited.api.preflight(edited.f, SPEC), DRAFT_R.DRAFT_OVERWRITE_CANCELLED);
  // 비서가 채운 적이 있는 창은 처음 값이 남아 있어도 늘 묻는다(저장하지 않은 초안일 수 있음)
  const filled = draftEnv({title: '지난 운영계획', body: '1. 지난 본문', filled: 1, base: {title: '지난 운영계획', body: '1. 지난 본문'}, answers: [false]});
  assert.notEqual(await filled.api.preflight(filled.f, SPEC), '');
});

test('v1.52 preflight: the in-app dialog says what is in the window and what will be lost', async () => {
  const seen = [];
  const t = draftEnv({title: '2026년 사업 운영계획', body: '1. 관련입니다.\n2. 다음과 같이 운영합니다.', filled: 1, ask: async (...a) => { seen.push(a); return false; }});
  assert.equal(await t.api.preflight(t.f, SPEC), DRAFT_R.DRAFT_OVERWRITE_CANCELLED);
  assert.equal(t.g.confirm.calls.length, 0, 'native confirm is not used when the app dialog exists');
  const [title, msg, ok, danger] = seen[0];
  assert.equal(title, '기안 창의 내용을 바꿀까요?');
  assert.match(msg, /비서가 앞서 채운 초안/);
  assert.match(msg, /지금 제목: 2026년 사업 운영계획/);
  assert.match(msg, /지금 본문: 2줄 · 첫 줄 "1\. 관련입니다\."/);
  assert.match(msg, /넣을 제목: 새 기안/);
  assert.match(msg, /임시저장/);
  assert.equal(ok, '바꿔 넣기'); assert.equal(danger, true);
  const yes = draftEnv({body: '사용자가 쓴 본문', ask: async () => true});
  assert.equal(await yes.api.preflight(yes.f, SPEC), '');
});

test('v1.52 preflight (검토 반영): 사람이 입력한 표시가 있으면 양식 예시로 보지 않고, 확인창 동안 바뀐 내용은 덮어쓰지 않는다', async () => {
  const typed = draftEnv({body: '1. 관련:\n2. 내용', base: {title: '', body: '1. 관련:\n2. 내용'}, answers: [false]});
  typed.g.S.pane.dirty = true;
  assert.equal(await typed.api.preflight(typed.f, SPEC), DRAFT_R.DRAFT_OVERWRITE_CANCELLED, 'dirty 창은 base를 믿지 않고 묻는다');
  const changed = draftEnv({body: '사용자가 쓴 본문', ask: async () => { changed.input.value = '확인창 보는 동안 쓴 제목'; return true; }});
  assert.equal(await changed.api.preflight(changed.f, SPEC), DRAFT_R.DRAFT_OVERWRITE_CHANGED);
  const thrown = draftEnv({body: '사용자가 쓴 본문', ask: async () => { throw new Error('overlay busy'); }});
  assert.equal(await thrown.api.preflight(thrown.f, SPEC), DRAFT_R.DRAFT_OVERWRITE_CANCELLED, '확인창 오류는 취소로 본다');
});

// ---- mail reply autofill ----
test('cmdMailReplyTo does not autofill when the user keeps the reply they are typing', async () => {
  const CU = 'https://gw.example/#/popup?MicroModuleCode=mail&re=3';
  const g = {...paneEnv({url: CU, mounted: CU, dirty: true}, [false]), GW: {links: {compose: () => CU}}, closeOverlay: spy(), selectAction: spy(), toast: spy(), waitMailEditor: spy(async () => true), autoFillMail: spy(), logActionRecord: spy()};
  g.S.sel = {type: 'action', key: 'k'};
  await run(g, [...PANE, pick('chat/command-console.js', 'async function cmdMailReplyTo(')], 'cmdMailReplyTo')('회신', 'confirm', {key: 'k', ref: {box: 'INBOX', uid: '3'}, title: 't'});
  assert.equal(g.autoFillMail.calls.length + g.waitMailEditor.calls.length, 0);
  assert.equal(g.confirm.calls.length, 1);
});
