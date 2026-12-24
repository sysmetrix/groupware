import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as DM from '../src/live/draft-model.mjs';
import {GW_SEL_SRC} from './lib/storage.mjs';

// v1.75: 자동 기입은 결재 대신 임시저장까지 하고, 표 양식(지급 건의 지출내역·물품매입 명세)도 칸을 다 채운다.
const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const tempSrc = read('wc/drafting/temp-save.js'), engine = read('wc/drafting/draft-engine.js'), att = read('wc/attendance/request.js'), collector = read('collector.browser.js');

function loadTempSave({afterClick, lists}) {
  let call = 0;
  const btn = {innerText: '임시저장', getBoundingClientRect: () => ({width: 40, height: 20}), click() { afterClick(); }};
  const doc = {querySelectorAll: s => (s === '.topBtn, button' ? [btn] : (doc.warn ? [doc.warn] : []))};
  const ctx = {GW: {tempDocs: async () => lists[Math.min(call++, lists.length - 1)]}, AUTO: {allow: false}, location: {origin: 'https://gw.example'}, wait: async () => {}, waitFor: async pred => { for (let i = 0; i < 5; i++) { const r = pred(); if (r) return r; } return null; }};
  vm.createContext(ctx); vm.runInContext(GW_SEL_SRC + '\n' + tempSrc, ctx);
  return {ctx, doc};
}

test('임시저장: 누른 뒤 창이 닫히고 임시보관문서에 새 문서가 생기면 성공', async () => {
  let closed = false;
  const old = {docId: '1', title: '결과보고', at: '2026-12-06 15:00:00'}, fresh = {docId: '2', title: '결과보고', at: '2026-12-06 15:58:12'};
  const {ctx, doc} = loadTempSave({afterClick: () => { closed = true; }, lists: [[old], [fresh, old]]});
  const r = await ctx.tempSaveDoc(doc, () => closed, '결과보고', () => true);
  assert.equal(r.ok, true); assert.equal(r.docId, '2'); assert.match(r.detail, /12-06 15:58/);
  assert.equal(vm.runInContext("draftTempUrl('2')", ctx), 'https://gw.example/#/popup?MicroModuleCode=ea&diKeyCode=2&callComp=UCAP001');
});

test('임시저장: 경고창이 뜨고 창이 그대로면 실패로 알리고, 제목이 다른 새 문서는 성공으로 보지 않는다', async () => {
  const a = loadTempSave({afterClick: () => {}, lists: [[]]});
  a.doc.warn = {innerText: '기록물철을 선택해 주세요', getBoundingClientRect: () => ({width: 10, height: 10})};
  const r1 = await a.ctx.tempSaveDoc(a.doc, () => false, 'x', () => true);
  assert.equal(r1.ok, false); assert.match(r1.detail, /기록물철을 선택해 주세요/);
  let closed = false;
  const b = loadTempSave({afterClick: () => { closed = true; }, lists: [[], [{docId: '9', title: '다른 문서', at: '2026-12-06 16:00:00'}]]});
  const r2 = await b.ctx.tempSaveDoc(b.doc, () => closed, '결과보고', () => true);
  assert.equal(r2.ok, false); assert.match(r2.detail, /찾지 못했습니다/);
  const c = loadTempSave({afterClick: () => { closed = true; }, lists: [[], [{docId: '7', title: '(12-07)관내출장(한서진)', at: '2026-12-06 16:20:00'}]]});
  closed = false;
  const r3 = await c.ctx.tempSaveDoc(c.doc, () => closed, '', null);
  assert.equal(r3.ok, true, '제목을 모를 때(근태 연동 결재)는 새로 생긴 문서'); assert.equal(r3.docId, '7');
});

test('연결: 모든 칸이 맞을 때만 임시저장, 근태는 임시저장 생략 후 팝업 유지·감시, 임시보관 목록은 읽기 전용 API', () => {
  assert.match(engine, /if \(!halted && !AUTO\.blocked\.length && steps\.every\(s => s\.ok\)\) await run\('임시저장'/);
  assert.match(engine, /확인이 필요한 항목이 있어 임시저장하지 않았습니다/);
  assert.doesNotMatch(att, /tempSaveDoc\(/);
  assert.match(att, /attWatchApprovalPopup\(pop, pd, spec, knownSubIds\)/);
  assert.match(collector, /async function tempDocs\(/);
  assert.match(collector, /nMenuID: '11000200', pageCode: 'UCA1010'.*searchSts: '001'/);
  assert.match(collector, /'\/ea\/ea038A09'/);
});

test('지급 건의 지출내역 표: 계획서로 첫 줄을 채우고, 합계·확인 글자가 맞는다', () => {
  const plan = '  나. 운영일정: 2026. 11. 22.(일) 14:00~15:00\n  다. 운영장소: 여성회관 107\n  마. 참가인원: 실 24명';
  const rows = DM.paymentRowsFromPlan(plan, 120000);
  assert.deepEqual(rows[0], {when: '26. 11. 22.(일) 14:00~15:00', place: '여성회관 107', who: '실 24명', unit: 120000, count: 1, note: ''});
  const two = [{when: '26. 12. 10.(목)', place: '회의실', who: '20명', unit: '6,000', count: '20', note: '다과'}, {when: '', place: '', who: '', unit: '', count: ''}];
  const t = DM.paymentTableHtml(two);
  assert.equal(t.total, 120000); assert.equal(t.rows, 1);
  assert.match(t.html, /\(단위: 원\)/); assert.match(t.html, /6,000×20회 =/); assert.match(t.html, /bgcolor="#d9d9d9"/);
  assert.equal(DM.paymentTableCheck('일시 26. 12. 10.(목) 회의실 20명 산출내역 120,000 합계', two).ok, true);
  assert.equal(DM.paymentTableCheck('일시 회의실', two).ok, false);
  assert.equal(DM.paymentTableHtml([{when: '<b>', unit: 1, count: 1}]).html.includes('<b>'), false, 'HTML 이스케이프');
  const base = '1. x\n2. y\n  가. 지출예정금액: 금30,000원\n  나. 지출내역\n(단위: 원)\n일시\n30,000\n  다. 결제방법: 카드결제\n  라. 예산과목: 정책)a 단위)b.  끝.';
  const body = DM.buildPaymentProposalBody(base, {ref: 'A-1', title: '시험 운영비 지급 건의', amount: 120000, table: true});
  assert.deepEqual(body.lines.slice(2, 6), ['  가. 지출예정금액: 금120,000원(금일십이만원)', '  나. 지출내역', '', '  다. 결제방법: 카드결제']);
  assert.ok(!body.notes.some(n => /직접 입력/.test(n)));
  assert.ok(DM.PAY_TABLE_ANCHOR.test('  나. 지급계획') && DM.PAY_TABLE_ANCHOR.test('  나. 지출내역') && !DM.PAY_TABLE_ANCHOR.test('  나. 지출내역: 별첨'));
});

test('물품매입: 예산과목은 운영비 묶음, 칸 이동은 품명 아래·오른쪽, 합계·이하 빈칸·납품기한', () => {
  const b = DM.goodsBudget('  아. 예산과목: 정책)전략경영실 단위)참여 플랫폼 구축 세부)거버넌스 운영편성목)경비 통계목)사무관리비 부기)회의 참석수당(출)편성목)경비 통계목)행사운영비 부기)거버넌스 운영비(출)');
  assert.deepEqual({policy: b.policy, unit: b.unit, detail: b.detail, kind: b.kind, stat: b.stat, note: b.note}, {policy: '전략경영실', unit: '참여 플랫폼 구축', detail: '거버넌스 운영', kind: '경비', stat: '행사운영비', note: '거버넌스 운영비(출)'});
  assert.equal(b.groups.length, 2);
  const g = DM.goodsCells({items: [{name: 'A4 복사용지', spec: '80g', unit: '박스', price: '25000', qty: '2'}, {name: '네임펜', unit: '세트', price: '8,500', qty: '3'}], purpose: '목적', budget: b, due: {month: 12, day: 13}});
  assert.equal(g.total, 75500); assert.equal(g.rows, 2);
  const find = text => g.cells.find(c => c.text === text);
  assert.deepEqual(find('A4 복사용지').moves, ['TableLowerCell']);
  assert.deepEqual(find('50,000').moves, ['TableLowerCell', ...Array(5).fill('TableRightCell')]);
  assert.deepEqual(find('네임펜').moves, ['TableLowerCell', 'TableLowerCell']);
  assert.deepEqual(find('합계').moves, Array(3).fill('TableLowerCell'));
  assert.deepEqual(find('75,500').moves, [...Array(3).fill('TableLowerCell'), ...Array(5).fill('TableRightCell')]);
  assert.deepEqual(find('-이하 빈칸-').moves, Array(4).fill('TableLowerCell'));
  assert.equal(find('목적').anchor, '^집 행 목 적\\s*$');
  assert.deepEqual(g.cells.filter(c => c.anchor === '^위 물품을$').map(c => [c.text, c.moves.length]), [['12', 1], ['13', 3]]);
  assert.equal(DM.goodsRowAmount({price: '1,000', qty: '0'}), 0);
});

test('운영계획: 제목 끝 괄호를 떼어 사업명으로 쓰고, 괄호가 붙은 제목에 "운영계획"을 다시 붙이지 않는다', () => {
  assert.equal(DM.buildPlanSkeleton(null, {title: '2026년 청소년 자문회의 운영계획(변경)', keepContent: true}).lines[1], '2. 2026년 청소년 자문회의를 다음과 같이 운영하고자 합니다.');
  const pd = read('wc/drafting/plan-draft.js');
  assert.equal((pd.match(/\/계획\\s\*\(\\\(\[\^\)\]\*\\\)\)\?\$\/\.test\(/g) || []).length, 2);
});
