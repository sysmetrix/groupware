// 연간 업무 실적, 기간별 실적 대화, 결과보고 없는 계획서 조회, 새해 날짜·계획서 제목(지어낸 자료만 쓴다)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as B from '../src/live/briefing.mjs';
import * as C from '../src/live/chat.mjs';
import {cuPeriod} from '../src/live/chat-understand.mjs';
import {planTitleForYear} from '../src/live/draft-model.mjs';
import {tdPlanEnd} from '../src/live/todo-plan.mjs';
const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const NOW = new Date('2026-12-26T03:00:00Z'), JAN = new Date('2027-01-05T03:00:00Z');
const p2 = n => String(n).padStart(2, '0');

// 672건: 사업 문서 400, 사업명 없는 문서 120, 접수 100, 복무 52. 1월부터 12월까지 고르게.
const YEAR = Array.from({length: 672}, (_, i) => {
  const base = {date: '2026-' + p2(i % 12 + 1) + '-' + p2(i % 25 + 1) + ' 10:00', docNo: '예시부서-' + (i + 1), status: '결재완료', form: '일반기안문'};
  if (i < 400) return {...base, title: '2026년『모의 사업 ' + (i % 8 + 1) + '』 ' + ['운영계획', '물품 구입', '강사비 지급 건의', '홍보 협조 요청', '운영 결과보고'][i % 5]};
  if (i < 520) return {...base, title: ['예시 자료 제출', '예시 비품 구입'][i % 2]};
  if (i < 620) return {...base, title: '예시 공문 ' + i + ' 협조 요청', form: '접수문서'};
  return {...base, title: '(' + p2(i % 12 + 1) + '-05)관외출장(홍길동)', form: '출장신청서'};
});
const YR = {submitted: YEAR, me: '예시부서 홍길동', from: '20260101', to: '20261226', now: NOW};

test('연간 실적: 672건을 사업·종류·달로 세고 1월을 빠뜨리지 않는다', () => {
  const t = B.weeklyReport(YR), lines = t.split('\n');
  assert.equal(lines[0], '□ 2026년 연간 업무 실적 (2026. 1. 1. ~ 12. 26.) — 예시부서 홍길동');
  assert.match(t, /^○ 기안·보고 520건 \(결재완료 520, 진행 0\)$/m); assert.match(t, /^○ 사업별 추진 실적$/m);
  assert.equal(lines.filter(l => /^ {2}- 『모의 사업 \d』 50건: 계획 10건, 결과보고 10건, 지급·지출 20건, 요청·협조 10건 \(예시부서-\d+, 예시부서-\d+, 예시부서-\d+ 등\)$/.test(l)).length, 8);
  assert.match(t, /^○ 그 밖의 업무 120건: 지급·지출 60건, 요청·협조 60건$/m);
  const mon = t.match(/^○ 월별 기안 건수: (.+)$/m)[1].split(', '); assert.equal(mon.length, 12); assert.match(mon[0], /^1월 4\d건$/); assert.equal(mon.reduce((n, x) => n + +x.match(/ (\d+)건/)[1], 0), 520);
  assert.match(t, /^○ 접수 처리 100건: 요청·협조 100건$/m); assert.match(t, /^○ 복무 신청 52건: 출장 52건$/m); assert.doesNotMatch(t, /예시 공문/); assert.ok(lines.length < 30);
});
test('접수 이력과 상신 목록에 함께 있는 접수 문서는 한 번만, 달마다 같은 제목은 따로 센다', () => {
  const recv = m => ({title: '월간 모의 자료 요청', form: '접수문서', date: '2026-' + p2(m) + '-03'}), submitted = [1, 2, 3, 4].map(recv);
  assert.match(B.weeklyReport({...YR, submitted, receipts: [{title: '월간 모의 자료 요청', date: '2026-04-03'}]}), /접수 처리 4건/);
  assert.match(B.weeklyReport({...YR, submitted, receipts: submitted.map(d => ({title: d.title}))}), /접수 처리 4건/);
});
test('머리말 종류와 초안 기간 읽기', () => {
  for (const [a, b, k] of [['20261221', '20261226', '주간'], ['20261201', '20261215', '기간'], ['20261101', '20261130', '월간'], ['20260101', '20260331', '기간'], ['20260101', '20261226', '연간'], ['20250701', '20260630', '기간'], ['', '', '주간']]) assert.equal(B.reportKind(a, b), k, a);
  const cross = B.weeklyReport({submitted: [{title: '『모의』 운영계획', docNo: '예시부서-1', date: '2025-12-02'}, {title: '『모의』 결과보고', docNo: '예시부서-1', date: '2026-02-02'}], from: '20251201', to: '20260331', now: NOW});
  assert.match(cross, /^□ 기간 업무 실적 \(2025\. 12\. 1\. ~ 2026\. 3\. 31\.\)/); assert.match(cross, /예시부서-1\[2025년\], 예시부서-1\[2026년\]/); assert.match(cross, /2025년 12월 1건, 2026년 1월 0건, 2월 1건, 3월 0건/);
  const p = B.weeklyDraftPeriod(B.weeklyReport(YR), JAN); assert.deepEqual(p, {label: '1/1~12/26', full: '2026. 1. 1. ~ 12. 26.', ageDays: 10, stale: true});
  assert.equal(B.weeklyDraftPeriod(cross, NOW).label, '12/1~3/31'); assert.equal(B.weeklyDraftPeriod('□ 월간 업무 실적 (11.1. ~ 11.30.)', NOW).label, '11/1~11/30');
});
test('사업명 묶음은 띄어쓰기·따옴표가 달라도 하나로, 건수가 많은 사업부터', () => {
  const r = B.reportByProject([{title: '「모의 나」 계획', date: '2026-01-01'}, {title: "『'모의' 가』 운영계획(변경)", date: '2026-03-01'}, {title: '『모의가』 물품 구입', date: '2026-02-01'}, {title: '제목만 있는 문서'}]);
  assert.deepEqual(r.projects.map(p => [p.name, p.count]), [['모의가', 2], ['모의 나', 1]]); assert.deepEqual(r.projects[0].kinds, {'지급·지출': 1, 계획: 1}); assert.deepEqual(r.rest, {count: 1, kinds: {기타: 1}});
});
test('주간·월간 초안은 그대로다', () => {
  const docs = [{title: '『모의』 운영계획', docNo: '예시부서-1', status: '결재완료'}, {title: '모의 안내', status: '진행'}, {title: '모의 공문', form: '접수문서'}, {title: '(12-22)연차(홍길동)', form: '연차휴가신청서'}];
  const body = '○ 기안·보고 2건 (결재완료 1, 진행 1)\n  - 『모의』 운영계획 (예시부서-1)\n  - 모의 안내 — 진행\n\n○ 접수 처리 1건\n  - 모의 공문\n\n○ 복무 신청 1건: 연차\n\n※ 그룹웨어 목록 기준 자동 초안(2026-12-26). 제출 전 내용을 확인·보완하세요.';
  assert.equal(B.weeklyReport({submitted: docs, from: '20261221', to: '20261226', now: NOW}), '□ 주간 업무 실적 (12.21. ~ 12.26.)\n\n' + body);
  assert.equal(B.weeklyReport({submitted: docs, from: '20261201', to: '20261226', now: NOW}), '□ 월간 업무 실적 (12.1. ~ 12.26.)\n\n' + body);
});
test('조회 기간 버튼: 올해, 1·2월에는 지난해. 내려받는 파일에도 연도가 들어간다', () => {
  const rs = read('report/report-state.js'), ed = read('report/report-editor.js');
  const range = vm.runInNewContext(rs.slice(rs.indexOf('  function reportRange('), rs.indexOf('  function reportCollectedAt(')) + ';reportRange', {R: B});
  assert.deepEqual({...range('year', NOW)}, {from: '2026-01-01', to: '2026-12-26'}); assert.deepEqual({...range('lastyear', JAN)}, {from: '2026-01-01', to: '2026-12-31'});
  for (const [m, on, off] of [[12, '올해', '지난해'], [2, '지난해', '올해']]) {
    const html = vm.runInNewContext(ed + ';vReport()', {S: {weekly: ''}, R: {kstNow: () => ({m}), REPORT_TEMPLATES: [{id: 'personal', label: '개인 업무실적'}], REPORT_SOURCES: []}, reportState: () => ({range: {from: '', to: ''}, note: '', template: 'personal', editorMode: 'text', sources: {}, basket: new Set(), excluded: new Set(), manual: [], manualDraft: '', built: null}), weeklyHtml: () => '', pgh: () => '', ic: () => '', esc: String, store: {get: () => null}});
    assert.ok(html.includes('>' + on + '</button>')); assert.ok(!html.includes('>' + off + '</button>'));
  }
  const table = vm.runInNewContext(rs.slice(rs.indexOf('  function weeklyExportText('), rs.indexOf('  function briefCoverage(')) + ';weeklyExportTable()', {S: {weekly: B.weeklyReport(YR)}, R: B});
  assert.equal(table.title, '업무 실적 보고서 (2026. 1. 1. ~ 12. 26.)'); assert.ok(table.rows.some(r => /월별 기안 건수/.test(r[1])));
});

const tools = ({today = '2026-12-26', docs = YEAR, pend = [], learn = async () => ({done: 0, errors: 0, left: 0}), ...extra} = {}) => {
  const reg = new Map(), copied = [], asked = [], list = Object.assign([...pend], {learnedCount: 5, ...extra});
  const ctx = {currentKey: 'a', getUserKey: () => ctx.currentKey, R: {...B, ...C, cuPeriod, tdPlanEnd}, S: {a: {}, raw: {principal: {deptName: '예시부서', name: '홍길동'}}}, today: () => today, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, copyText: x => copied.push(x), allowed: () => true, logError() {},
    GW: {submittedRange: async a => { asked.push(a); return {from: a.from, to: a.to, docs}; }}, CHAT_TOOLS: reg, chatRegisterTool: d => reg.set(d.name, d), getPendingPlansList: () => list, learnPatterns: learn};
  vm.runInNewContext(read('chat/tools-read.js'), ctx); reg.set('prepare_draft', {run: async a => ({ok: true, cards: [{type: 'confirm', title: '시작 ' + a.kind}]})});
  return {run: (n, a = {}, c = {}) => reg.get(n).run(a, c), asked, copied, ctx, reg};
};
test('대화: 기간을 말하면 그 기간의 실적으로 간다. KPI·예산·집행 실적은 잡지 않는다', () => {
  for (const [q, period] of [['올해 업무 실적 정리해줘', '올해'], ['작년 실적 정리해줘', '작년'], ['지난달 실적 정리해줘', '지난달'], ['이번 달 실적 정리해줘', '이번달'], ['12월 업무 실적 정리해줘', '12월'], ['작년 12월 실적 정리해줘', '작년12월']]) { const r = C.chatIntent(q, NOW); assert.equal(r.tool, 'get_weekly_summary', q); assert.equal(r.args.period.replace(/\s/g, ''), period, q); }
  for (const q of ['올해 KPI 실적 정리해줘', '올해 예산 실적 정리해줘', '이번 달 집행 실적 알려줘', '올해 실적 대비 예산 집행 알려줘', '우리 부서 올해 실적 정리해줘']) assert.notEqual(C.chatIntent(q, NOW).tool, 'get_weekly_summary', q);
  assert.deepEqual(C.chatIntent('지난주 실적 정리해줘', NOW).args, {week: 'last'}); assert.deepEqual(C.chatIntent('지난주랑 이번 주 실적 비교해줘', NOW).args, {compare: true});
});
test('기간 실적 도구: 1,000건까지 읽고 오늘 뒤는 묻지 않으며, 잘렸으면 말한다', async () => {
  const t = tools(), y = await t.run('get_weekly_summary', {period: '올해'}); assert.deepEqual({...t.asked[0]}, {size: 1000, from: '20260101', to: '20261226'});
  assert.match(y.text, /^올해\(1\/1~12\/26\) 상신 문서는 572건, 접수한 문서는 100건입니다\./); assert.match(y.cards[0].text, /사업별 추진 실적/); assert.equal(t.copied.length, 0);
  for (const [td, period, from, to, lb] of [['2027-01-05', '작년', '20260101', '20261231', '2026년'], ['2027-01-05', '지난달', '20261201', '20261231', '2026년 12월'], ['2027-01-05', '12월', '20261201', '20261231', '2026년 12월'], ['2026-12-26', '작년 12월', '20251201', '20251231', '2025년 12월'], ['2026-12-26', '올해 3월', '20260301', '20260331', '2026년 3월'], ['2026-12-26', '이번 달', '20261201', '20261226', '12월']]) { const x = tools({today: td, docs: []}), r = await x.run('get_weekly_summary', {period}); assert.deepEqual([x.asked[0].from, x.asked[0].to], [from, to], period); assert.ok(r.text.startsWith(lb + '('), r.text); }
  for (const [td, period, from, to] of [['2026-12-26', '상반기', '20260101', '20260630'], ['2027-01-05', '작년 하반기', '20260701', '20261231'], ['2027-01-05', '4분기', '20261001', '20261231'], ['2026-12-26', '4분기', '20261001', '20261226'], ['2027-01-05', '2025년 4분기', '20251001', '20251231'], ['2026-12-26', '2026년 4분기', '20261001', '20261226']]) { const h = tools({today: td}); await h.run('get_weekly_summary', {period}); assert.deepEqual([h.asked[0].from, h.asked[0].to], [from, to], period); }
  for (const period of ['2030년', '아무 때나', '전체']) assert.equal((await tools().run('get_weekly_summary', {period})).ok, false, period);
  assert.match((await tools({docs: Array(1000).fill(YEAR[0])}).run('get_weekly_summary', {period: '올해'})).text, /1,000건에서 잘려/);
  const w = tools({docs: []}); await w.run('get_weekly_summary', {week: 'last'}); assert.deepEqual({...w.asked[0]}, {size: 100, from: '20261214', to: '20261220'});
});
test('대화: 결과보고 안 한 계획서는 조회로, 써 달라는 말은 기안 준비로', () => {
  for (const q of ['결과보고 안 한 계획서 알려줘', '결과보고 밀린 거 뭐 있어', '결과보고 안 올린 거 있어?', '결과보고서 없는 계획서 보여줘']) assert.equal(C.chatIntent(q, NOW).tool, 'list_missing_reports', q);
  for (const q of ['어제 깜빡하고 결과보고 못 올렸어', '결과보고 아직 못 했어']) assert.notEqual(C.chatIntent(q, NOW).tool, 'list_missing_reports', q);
  for (const q of ['결과보고 써줘', '결과보고 작성해줘', '밀린 결과보고 써줘']) assert.equal(C.chatIntent(q, NOW).tool, 'prepare_draft', q);
});
test('결과보고 없는 계획서: 건수·끝난 일정·모르는 범위를 말하고, 외부 AI에는 건수만 준다', async () => {
  const plan = (n, end, o = {}) => ({id: 'p' + n, title: '『비밀 모의 ' + n + '』 운영계획', docNo: '예시부서-' + n, date: '2026-10-0' + n, body: end ? '  나. 운영일정: ' + end : '', ...o});
  const pend = [plan(1, '2026. 12. 20.(일)'), plan(2, '2026. 11. 3.(화)'), plan(3, '2027. 1. 8.(금)'), plan(4, ''), plan(5, '2026. 5. 1.', {similarReport: true}), plan(6, '2025. 5. 1.', {date: '2025-04-01'})];
  const r = await tools({pend, learn: async () => ({done: 3, errors: 1, left: 2})}).run('list_missing_reports');
  assert.match(r.text, /^결과보고가 확인되지 않은 계획서는 4건입니다\. 일정이 종료된 것이 2건입니다\./); assert.match(r.text, /동료가 상신한 결과보고는 알 수 없습니다/); assert.match(r.text, /조회하지 못한 문서가 3건/);
  assert.equal(r.cards[0].items[0].title, '『비밀 모의 2』 운영계획'); assert.match(r.cards[0].items[0].sub, /예시부서-2 · 일정 ~11\/3/); assert.equal(r.cards[1].type, 'confirm'); assert.equal(r.cards[1].title, '시작 result');
  assert.doesNotMatch(r.llm + JSON.stringify(r.data), /비밀|예시부서/);
  const none = await tools({learnedCount: 0}).run('list_missing_reports'); assert.equal(none.ok, false); assert.match(none.text, /확인 불가/);
  assert.match((await tools({learn: async () => ({errMsg: 'x'})}).run('list_missing_reports')).text, /새로 조회하지 못해/);
});
test('새해: 지난 일을 묻는 12월 30일은 지난해, 신청·예정은 다음 12월이다', () => {
  const d = (q, now = JAN) => C.chatParseDate(q, now).date;
  for (const q of ['12월 30일 출장 갔었어?', '12월 30일에 몇 시에 퇴근했어?', '12월 30일에 온 메일 보여줘', '12/30 회의 있었나?']) assert.equal(d(q), '2026-12-30', q);
  for (const q of ['12월 30일 연차 신청해줘', '12월 30일 회의 잡혔어?', '12월 30일 휴가 냈어?', '12월 30일 일정 알려줘', '12월 30일 회의하기로 했어', '12월 30일 회의 있어?']) assert.equal(d(q), '2027-12-30', q);
  assert.equal(d('3월 5일 출장 갔었어?', NOW), '2026-03-05'); assert.equal(d('3월 5일 연차 신청해줘', NOW), '2027-03-05'); assert.equal(d('12월 30일 갔었나?', new Date('2026-11-16T01:00:00Z')), '2026-12-30');
});
test('계획서 제목의 연도만 바꾼다', () => {
  for (const [a, b] of [['2026년『모의 사업』 운영계획', '2027년『모의 사업』 운영계획'], ['2026. 『모의 사업』 운영계획(변경)', '2027. 『모의 사업』 운영계획'], ['2026년『2025 모의 기록』 운영계획(안)', '2027년『2025 모의 기록』 운영계획'], ['모의 교육 참가계획', '모의 교육 참가계획'], ['모의 회의(2026. 5. 6.) 참가계획', '모의 회의(2026. 5. 6.) 참가계획'], ['2026학년도 모의 계획(2차 변경)', '2027학년도 모의 계획']]) assert.equal(planTitleForYear(a, 2027), b);
});
const planWin = (now, old) => {
  const mk = () => ({handlers: {}, addEventListener(k, h) { this.handlers[k] = h; }, querySelector: () => null, focus() {}, remove() {}, value: '', textContent: ''});
  let dlg = null, html = ''; const nodes = {}, body = '1. 관련\r\n2. 운영\r\n  가. 사 업 명: 2026년『모의 달빛』\r\n  나. 장소: 모의 회관';
  const ov = {querySelector: q => (q === '.pl-dlg' ? dlg : null), get firstElementChild() { return html ? {dataset: {}} : null; }, get innerHTML() { return html; }, set innerHTML(v) { html = v; dlg = v ? mk() : null; for (const k of ['#plTitle', '#plBody', '#plSrc', '#plOk', '#plNo', '#plErr']) nodes[k] = v ? mk() : null; if (v) { nodes['#plBody'].value = v.match(/id="plBody"[^>]*>([\s\S]*?)<\/textarea>/)[1]; nodes['#plTitle'].value = v.match(/id="plTitle" value="([^"]*)"/)[1]; } }};
  const docs = {a: {id: 'a', title: old, form: '일반기안문', binder: '모의철', date: '2026-05-01', body, lay: 1}}, y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
  vm.runInNewContext(read('drafting/plan-draft.js') + ';askPlanDraft', {S: {}, currentKey: 'u', $: q => (q === '#overlay' ? ov : nodes[q] || null), esc: s => String(s ?? ''), closeOverlay() {}, setTimeout() {}, MutationObserver: class { observe() {} disconnect() {} }, R: {...B, kstNow: () => ({y, m})}, draftLay: x => x, draftFilesOn: () => [], patLoad: () => ({docs}), patModel: () => B.buildPatternModel(Object.values(docs))})();
  return {nodes, html: () => html, pick: () => { nodes['#plSrc'].value = 'a'; return nodes['#plSrc'].handlers.change(); }, title: v => { nodes['#plTitle'].value = v; nodes['#plTitle'].handlers.input(); }, act: k => dlg.handlers.click({target: {closest: () => ({dataset: {plAct: k}})}})};
};
test('계획 창: 빈 제목만 채우고, 12월에는 내년으로 바꾸는 단추를 하나 둔다', async () => {
  const j = planWin(JAN, '2026년『모의 달빛』 운영계획(변경)'); await j.pick(); assert.equal(j.nodes['#plTitle'].value, '2027년『모의 달빛』 운영계획'); assert.match(j.html(), /지난 계획서 제목에서 연도만 바꿨습니다/); assert.doesNotMatch(j.html(), /nextYear/); assert.match(j.nodes['#plBody'].value, /사 업 명: 2027년『모의 달빛』/);
  const d = planWin(NOW, '2026년『모의 달빛』 운영계획'); await d.pick(); assert.equal(d.nodes['#plTitle'].value, '2026년『모의 달빛』 운영계획'); assert.equal(d.html().split('2027년으로').length, 2);
  await d.act('nextYear'); assert.equal(d.nodes['#plTitle'].value, '2027년『모의 달빛』 운영계획'); assert.doesNotMatch(d.html(), /nextYear/);
  const t = planWin(NOW, '2026년『모의 달빛』 운영계획'); t.title('직접 적은 제목'); await t.pick(); assert.equal(t.nodes['#plTitle'].value, '직접 적은 제목'); assert.doesNotMatch(t.html(), /plTitleNote/);
});

// ---------- 독립 검토에서 나온 결함 ----------
test('조회하는 사이 계정이 바뀌면 앞 계정의 문서를 보이지도 복사하지도 않는다', async () => {
  for (const args of [{period: '올해', draft: true}, {week: 'last', draft: true}]) {
    const t = tools(); t.ctx.GW.submittedRange = async a => { t.ctx.currentKey = 'b'; t.ctx.S.raw = {principal: {name: '김보기'}}; return {from: a.from, to: a.to, docs: YEAR}; };
    const r = await t.run('get_weekly_summary', args); assert.equal(r.ok, false); assert.match(r.text, /계정이 바뀌어/); assert.equal(t.copied.length, 0); assert.equal(r.cards, undefined);
  }
  const m = tools({pend: [{id: 'p', title: '모의 계획', docNo: '예시-1', date: '2026-10-01'}]}); m.ctx.learnPatterns = async () => { m.ctx.currentKey = 'b'; return {}; }; assert.equal((await m.run('list_missing_reports')).ok, false);
  const src = read('chat/quality.js'), part = src.slice(src.indexOf('  // 주간 실적 "한 문단으로"')), copied = [], env = {currentKey: 'a', copyText: x => copied.push(x), CHAT_TOOLS: new Map([['get_weekly_summary', {run: async () => { env.currentKey = 'b'; return {ok: true, text: '', llm: '기안·보고 1건 (결재완료 1, 진행 0)'}; }}]])};
  env.chatSameUser = () => { const o = env.currentKey; return () => env.currentKey === o; }; vm.runInNewContext(part.slice(0, part.indexOf('\n  }; } }') + 9), env);
  assert.equal((await env.CHAT_TOOLS.get('get_weekly_summary').run({}, {userText: '올해 실적 한 문단으로'})).ok, false); assert.equal(copied.length, 0);
});
test('접수: 제목이 같아도 보낸 곳이나 날짜가 다르면 따로, 같은 문서는 한 번만', () => {
  const n = (submitted, receipts, o = {}) => +(B.weeklyReport({from: '20261201', to: '20261226', now: NOW, ...o, submitted: submitted.map(d => ({form: '접수문서', ...d})), receipts}).match(/접수 처리 (\d+)건/) || [0, 0])[1], T = '자료 제출';
  for (const o of [{}, {from: '20260101'}]) {
    assert.equal(n([{title: T, sendOrg: '예시시청', date: '2026-12-03'}], [{title: T, sendOrg: '모의구청', date: '2026-12-03'}], o), 2);
    assert.equal(n([{title: T, sendOrg: '예시시청', date: '2026-12-22'}], [{title: T, sendOrg: '예시시청', date: '2026-12-02'}], o), 2);
    assert.equal(n([{title: T, sendOrg: '예시시청', date: '2026-12-04 09:00'}], [{title: T, sendOrg: '예시 시청', date: '2026-12-02 17:00'}], o), 1, '도착 이틀 뒤 접수');
    assert.equal(n([{title: T, date: '2026-12-03'}], [{title: T, sendOrg: '-'}], o), 1, '보낸 곳을 모르면 제목으로');
    assert.equal(n([{title: '가'.repeat(140), sendOrg: '예시시청', date: '2026-12-03'}], [{title: '가'.repeat(100), sendOrg: '예시시청', date: '2026-12-03'}], o), 1);
    assert.equal(n([{title: T, docId: '1'}, {title: T, docId: '1'}, {title: T, docId: '2'}], [{title: T, docId: '2'}], o), 2);
    assert.equal(n([{title: T, sendOrg: '예시시청', date: '2026-12-08'}, {title: T, sendOrg: '예시시청', date: '2026-12-03'}], [{title: T, sendOrg: '예시시청', date: '2026-12-08'}], o), 2, '가까운 날짜끼리 짝짓는다');
  }
});
test('지난 날짜의 출퇴근 시각은 그날 기록으로 답하고, 없으면 확인되지 않는다고 한다', async () => {
  const at = q => C.chatIntent(q, JAN), t = tools({today: '2027-01-05'}), asked = [];
  for (const [q, date] of [['12월 30일에 몇 시에 퇴근했어?', '2026-12-30'], ['어제 몇 시에 퇴근했어?', '2027-01-04'], ['금요일 몇 시에 퇴근했어?', '2027-01-01']]) assert.deepEqual([at(q).tool, at(q).args.date], ['get_my_attendance', date], q);
  assert.equal(at('오늘 몇 시에 퇴근해야 돼?').args.leave_time, true); assert.equal(at('박 주임 어제 몇 시에 퇴근했어').tool, '');
  t.ctx.GW.attendanceDays = async a => { asked.push(a.from, a.to); return [{date: '20261230', come: '0851', leave: '1807'}]; };
  assert.match((await t.run('get_my_attendance', {date: '2026-12-30'})).text, /^2026년 12\/30\(수\) 기록은 출근 08:51, 퇴근 18:07입니다\.$/); assert.deepEqual(asked, ['20261230', '20261230']);
  const none = await t.run('get_my_attendance', {date: '2026-12-29'}); assert.equal(none.ok, false); assert.match(none.text, /확인되지 않습니다/); assert.equal((await t.run('get_my_attendance', {date: '2027-01-06'})).ok, false);
  t.ctx.GW.attendanceDays = async () => { throw new Error('x'); }; assert.match((await t.run('get_my_attendance', {date: '2026-12-30'})).text, /조회하지 못해 확인할 수 없습니다/);
  const f = read('chat/find.js'), reg = new Map([['get_work_hours', {run: () => 'today'}], ['get_my_attendance', {run: a => a.date}]]), p = f.slice(f.indexOf('  // "오늘 몇 시에 퇴근해야 돼?"'));
  vm.runInNewContext(p.slice(0, p.indexOf('\n  }; } }') + 9), {CHAT_TOOLS: reg, S: {raw: {}}, today: () => '2027-01-05', R: {chatParseDate: () => ({date: '2026-12-30'})}}); assert.equal(await reg.get('get_work_hours').run({leave_time: true}, {userText: '12월 30일 퇴근'}), '2026-12-30');
});
test('결과보고 기한·첨부를 묻는 말은 계획서 조회로 잡지 않는다', () => {
  for (const q of ['결과보고 기한 며칠 남았어?', '결과보고서에 누락된 첨부파일 찾아줘', '결과보고서에 빠진 내용 있는지 확인해줘', '남은 결과보고 기한 알려줘', '결과보고 안 올린 첨부파일 있어?']) assert.notEqual(C.chatIntent(q, NOW).tool, 'list_missing_reports', q);
  for (const q of ['결과보고 작성 안 한 거 있나', '밀린 결과보고 있어?', '결과보고 몇 건 남았어?', '결과보고 누락된 계획서 찾아줘', '결과보고 미작성 목록 보여줘']) assert.equal(C.chatIntent(q, NOW).tool, 'list_missing_reports', q);
});
test('여러 달을 말하면 처음부터 끝까지 조회하고, 못 알아들으면 좁혀 답하지 않는다', async () => {
  for (const [td, q, from, to] of [['2026-12-26', '작년 1월부터 3월 실적 정리해줘', '20250101', '20250331'], ['2026-12-26', '1월 ~ 3월 실적 정리해줘', '20260101', '20260331'], ['2026-12-26', '1~3월 실적 정리해줘', '20260101', '20260331'], ['2026-12-26', '작년 11월부터 올해 2월까지 실적 정리해줘', '20251101', '20260228'], ['2026-12-26', '3월부터 지금까지 한 일 정리해줘', '20260301', '20261226'], ['2027-01-05', '10월부터 12월 실적 정리해줘', '20261001', '20261231'], ['2027-01-05', '11월부터 실적 정리해줘', '20261101', '20270105'], ['2026-12-26', '9월부터 지난달까지 실적 정리해줘', '20260901', '20261130']]) {
    const r = C.chatIntent(q, new Date(td + 'T03:00:00Z')), t = tools({today: td, docs: []}); assert.equal(r.tool, 'get_weekly_summary', q); assert.equal((await t.run(r.tool, r.args)).ok, true, q); assert.deepEqual([t.asked[0].from, t.asked[0].to], [from, to], q);
  }
  for (const q of ['10월, 11월 실적 정리해줘', '작년이랑 올해 실적 정리해줘', '작년 1월 1일부터 3월 15일까지 실적 정리해줘', '올해 13월 실적 정리해줘']) { const r = C.chatIntent(q, NOW), t = tools(), x = await t.run('get_weekly_summary', r.args); assert.equal(x.ok, false, q); assert.match(x.text, /시작일과 종료일/); assert.equal(t.asked.length, 0, q); }
  assert.match((await tools({docs: []}).run('get_weekly_summary', {period: '올해 11월부터 12월'})).text, /오늘까지의 자료/);
});
test('사업명 표시가 없는 계획·결과보고에서도 사업을 찾고, 공문 제목에서는 만들지 않는다', () => {
  for (const [t, n] of [['2026년 예시 청년 연합 교류활동 운영계획', '예시 청년 연합 교류활동'], ['2026년 예시 청년 연합 교류활동 운영 결과보고', '예시 청년 연합 교류활동'], ['2026년 예시 콘퍼런스 참가 결과보고', '예시 콘퍼런스'], ['2026년 예시 교류활동 운영 예산 변경(2차) 계획', '예시 교류활동'], ['2026년 예시캠프 운영 결과보고(수정)', '예시캠프'], ['예시 누리집 구축·운영 계획(안)', '예시 누리집'], ['2026년 예시 모임 연간 운영계획', '예시 모임'], ['2026년 예시 모임 운영계획 제출', ''], ['예시 모임 결과보고 알림', ''], ['2026년 운영계획', ''], ['주요업무 추진계획', '']]) assert.equal(B.reportPlanName(t), n, t);
  const doc = (title, i) => ({title, docNo: '예시-' + i, date: '2026-0' + (i % 9 + 1) + '-01'});
  const r = B.reportByProject(['『모의 협력』 자료 요청', '『모의 협력』 자료 제출', '『모의 협력』 홍보 안내', '2026년 예시 교류활동 운영계획', '『예시 교류활동』 운영 결과보고', '예시 교류활동 강사비 지급 건의', '예시 교류 강사비 지급 건의', '예시 교류활동 결과 제출', '『한 번 온 사업』 홍보 요청', '2026년 예시캠프 참가계획'].map(doc));
  assert.deepEqual(r.projects.map(p => [p.name.replace(/\s/g, ''), p.count]), [['예시교류활동', 3], ['예시캠프', 1], ['모의협력', 3]]); assert.deepEqual(r.rest, {count: 3, kinds: {'지급·지출': 1, '요청·협조': 2}});
});

test('연간 실적: 기관 이름만 남기지 않고, 해가 섞인 사업은 연도를 빼며, 외출은 휴가와 나눠 센다', async () => {
  const {reportPlanName, reportByProject, weeklyReport} = await import('../src/live/briefing.mjs');
  assert.equal(reportPlanName('2026년 예시재단 연간 운영계획'), '예시재단 연간 운영');
  assert.equal(reportPlanName('2026년 예시센터 연간 사업 및 운영계획서'), '예시센터 연간 사업 및 운영');
  assert.equal(reportPlanName('2026년 예시 거버넌스 연간 운영계획'), '예시 거버넌스');
  const p = reportByProject([{title: '「2025년 예시 시행계획」 자료 제출', date: '2026-01-05'}, {title: '「2026년 예시 시행계획」 자료 제출', date: '2026-02-05'}]).projects;
  assert.equal(p.length, 1); assert.equal(p[0].name, '예시 시행계획');
  const t = weeklyReport({submitted: [{title: '(12-22)외출(가나다)', form: '연차휴가신청서', date: '2026-12-22'}, {title: '(12-14)연차(가나다)', form: '연차휴가신청서', date: '2026-12-14'}], from: '20260101', to: '20261226'});
  assert.match(t, /외출·조퇴 1건/); assert.match(t, /휴가 1건/);
});
