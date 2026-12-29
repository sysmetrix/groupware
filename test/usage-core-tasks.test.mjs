// 핵심 업무 완료율(결재·결과보고·예산), 근태 신청에서 멈춘 칸, AI 시험 사용 분리(v1.283). 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';
import * as R from '../src/live/briefing.mjs';
import * as U from '../src/live/usage.mjs';
import {parseUsageInput, buildUsageReport, formatUsageReport} from '../scripts/lib/usage-report.mjs';
const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');

function app({search = '', session = new Map()} = {}) {
  const mem = new Map(), overlay = {innerHTML: ''}, doc = id => ({docId: id});
  const S = {settings: {}, open: true, view: 'approval', pane: {url: '/x'}, sel: {type: 'doc', kind: 'pending', docId: 'd1'}, lastRefresh: new Date(1), raw: {status: {approval: {ok: true}}}, a: {actions: [{key: 'k', ref: {kind: 'pending', docId: 'd2'}}], approval: {lists: {pending: {total: 2, docs: [doc('d1'), doc('d2')]}}}}};
  const c = createContext({R: {...R, ...U}, S, HOME_ACTS: {}, VIEWS: [], VERSION: '1.0.0', CHAT_TOOLS: new Map(), currentKey: 'U1', getUserKey: () => 'U1', getPrefix: () => 'U1:', location: {search}, sessionStorage: {getItem: k => session.get(k) ?? null, setItem: (k, v) => session.set(k, v)},
    store: {get: (k, d) => (mem.has('U1:' + k) ? JSON.parse(mem.get('U1:' + k)) : d), del: k => mem.delete('U1:' + k)}, LS: {set: (k, v) => mem.set(k, v)}, setInterval: () => 0, closeOverlay() {}, saveLocal() {}, toast() {}, download() {}, copyText() {}, ic: () => '', esc: String, $: () => overlay});
  runInContext(read('core/usage.js') + ';Object.assign(globalThis, {usageTask, usageNote, usageViewCheck, usageSteps, openUsage});', c);
  const sum = (kind, key = 'usage') => Object.assign({}, ...Object.values((JSON.parse(mem.get('U1:' + key) || '{"days":{}}')).days).map(d => d[kind] || {}));
  return {c, S, mem, overlay, sum, set: (...ids) => { S.a.approval.lists.pending = {total: ids.length, docs: ids.map(doc)}; S.lastRefresh = new Date(Date.now() + 1000); }};
}

test('결재 처리: 연 문서가 대기 목록에서 빠지면 완료, 닫은 뒤에도 남아 있으면 그만둠', () => {
  const a = app(), go = () => a.c.usageViewCheck();
  go(); go(); assert.deepEqual(a.sum('task'), {approval: 1}, '한 문서는 한 번만 시작한다');
  a.set('d2'); go(); assert.deepEqual(a.sum('task'), {approval: 1, 'approval:done': 1});
  a.S.sel = {type: 'action', key: 'k'}; go(); assert.equal(a.sum('task').approval, 2, '할 일에서 열어도 센다');
  a.S.lastRefresh = new Date(1); a.S.pane.url = ''; go(); assert.equal(a.sum('task')['approval:quit'], undefined, '닫은 뒤 새로 읽기 전에는 모른다');
  a.set('d2'); go(); assert.equal(a.sum('task')['approval:quit'], 1);
});

test('결재 처리: 목록을 읽지 못했거나 다 읽지 못했으면 완료로 세지 않는다', () => {
  const a = app(); a.c.usageViewCheck();
  a.S.a.approval.lists.pending = {error: 'TIMEOUT', docs: []}; a.c.usageViewCheck(); assert.deepEqual(a.sum('task'), {approval: 1});
  a.S.a.approval.lists.pending = {total: 60, docs: [{docId: 'z'}]}; a.S.lastRefresh = new Date(Date.now() + 1000); a.c.usageViewCheck(); assert.deepEqual(a.sum('task'), {approval: 1, 'approval:unsure': 1});
  const n = app(); n.c.usageViewCheck(); n.S.a.approval.lists.pending = {total: null, docs: []}; n.S.lastRefresh = new Date(Date.now() + 1000); n.c.usageViewCheck(); assert.deepEqual(n.sum('task'), {approval: 1, 'approval:unsure': 1});
  const m = app(); m.S.apMore = {pending: [{docId: 'p2'}]}; m.S.sel.docId = 'p2'; m.c.usageViewCheck(); assert.deepEqual(m.sum('task'), {approval: 1}, "'더 보기'로 불러온 문서");
  const b = app(); b.S.sel = {type: 'doc', kind: 'viewing', docId: 'd1'}; b.c.usageViewCheck(); assert.deepEqual(b.sum('task'), {}, '열람 문서는 결재가 아니다');
});

test('시험용 탭의 사용은 따로 적히고, 같은 탭에서는 주소가 바뀌어도 이어진다', () => {
  const session = new Map(), a = app({search: '?gw-view=home&gw-test=1', session});
  a.c.usageNote('act', 'openPay'); assert.deepEqual(a.sum('act'), {}); assert.deepEqual(a.sum('act', 'usageTest'), {openPay: 1});
  a.c.openUsage(); assert.match(a.overlay.innerHTML, /시험용으로 연 탭입니다/);
  const b = app({session}); b.c.usageNote('act', 'openPay'); assert.deepEqual(b.sum('act', 'usageTest'), {openPay: 1});
  a.mem.set('U1:perf', '[]'); a.c.HOME_ACTS.usageClear(); assert.ok(a.mem.has('U1:perf'), '시험 탭에서 지워도 일반 기록은 남는다');
  const c = app({search: '?gw-test=10'}); c.c.usageNote('act', 'openPay'); assert.deepEqual(c.sum('act'), {openPay: 1});
});

test('멈춘 칸: 마지막으로 만진 칸의 이름만 남고, 끝나면 더 따라가지 않는다', () => {
  const a = app(), on = {}, box = {addEventListener: (n, f) => { on[n] = f; }, removeEventListener: n => { delete on[n]; }}, el = s => ({target: {closest: q => q.split(',').includes(s)}});
  const req = read('attendance/request-ui.js'), map = Function(req.slice(req.indexOf('const ATT_STEP_AT'), req.indexOf('  function attOutcome')) + 'return ATT_STEP_AT;')();
  assert.deepEqual(map.map(m => m[1]).filter(k => !U.USAGE_STEPS.some(s => s[0] === k)), []);
  const stop = a.c.usageSteps(box, map, 'attNone');
  on.change(el('#att_s_d')); on.input(el('#att_reason')); on.click(el('#askNo'));
  assert.equal(stop(), 'attDetail'); assert.deepEqual(on, {});
  a.c.usageTask('attendance')('quit'); a.c.usageNote('step', 'attDetail'); a.c.openUsage(); assert.match(a.overlay.innerHTML, /직전에 만진 칸: 방문처·사유 1회/);
  const log = JSON.parse(a.mem.get('U1:usage')); assert.match(U.usageReport(log), /방문처·사유 1회/);
  const names = {views: [], acts: [], tools: [], aiOnly: [], parents: {}};
  for (const text of [JSON.stringify(log), U.usageReport(log)]) assert.match(formatUsageReport(buildUsageReport([parseUsageInput(text)], names)), /직전에 만진 칸: 방문처·사유 1회/);
  const stop2 = a.c.usageSteps(box, map, 'attNone'); on.input(el('#att_reason')); a.c.currentKey = 'U2'; assert.equal(stop2(), '', '계정이 바뀌면 남기지 않는다');
});

test('결과보고·예산 조회는 확인한 것만 완료로 센다', () => {
  const d = read('drafting/draft-engine.js'), b = read('budget/budget.js');
  assert.match(d, /end\(steps\.some\(x => x\.name === '임시저장' && x\.ok && x\.docId\) \? 'done' : 'unsure'\)/);
  assert.match(b, /end\(res\.error \? 'fail' : row && res\.checkSum !== row\.executed \? 'unsure' : 'done'\)/);
});
