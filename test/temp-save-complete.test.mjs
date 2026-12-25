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
  assert.deepEqual(find('-이하 빈칸-').moves, [...Array(4).fill('TableLowerCell'), 'TableRightCell'], '올린 품의서처럼 규격 칸에 적는다');
  assert.equal(find('목적').anchor, '^집 행 목 적\\s*$');
  assert.deepEqual(g.cells.filter(c => c.anchor === '^위 물품을$').map(c => [c.text, c.moves.length]), [['12', 1], ['13', 3]]);
  assert.equal(DM.goodsRowAmount({price: '1,000', qty: '0'}), 0);
});

test('운영계획: 제목 끝 괄호를 떼어 사업명으로 쓰고, 괄호가 붙은 제목에 "운영계획"을 다시 붙이지 않는다', () => {
  assert.equal(DM.buildPlanSkeleton(null, {title: '2026년 청소년 자문회의 운영계획(변경)', keepContent: true}).lines[1], '2. 2026년 청소년 자문회의를 다음과 같이 운영하고자 합니다.');
  const pd = read('wc/drafting/plan-draft.js');
  assert.equal((pd.match(/\/계획\\s\*\(\\\(\[\^\)\]\*\\\)\)\?\$\/\.test\(/g) || []).length, 2);
});

test('물품매입 칸 모양: 올린 품의서의 글자 크기·밑줄을 따르고, 품목이 많으면 줄을 늘린다', () => {
  const mk = (n, o = {}) => DM.goodsCells({items: Array.from({length: n}, (_, i) => ({name: '물품' + i, unit: '개', price: '1000', qty: '1'})), purpose: '2026년 예시사업 운영에 필요한 물품을 구입하고자 함. [◎예시 운영비(자)]', budget: {policy: '예시실', unit: '시민성과 행동을 잇는 참여 플랫폼 구축'}, title: '예시사업 홍보물 제작', ...o});
  const g = mk(2), at = text => g.cells.find(c => c.text === text);
  assert.deepEqual(at('예시실').fmt, {pt: 9, align: 3, line: 160}); assert.equal(at('시민성과 행동을 잇는 참여 플랫폼 구축').fmt.line, 110, '세 줄이면 줄간격을 좁힌다');
  assert.deepEqual(at('VAT 포함').fmt, {pt: 8, align: 3}); assert.equal(at('물품0').fmt, undefined); assert.equal(at('2026년 예시사업 운영에 필요한 물품을 구입하고자 함. [◎예시 운영비(자)]').fmt.align, 1);
  assert.deepEqual(g.tidy.under.map(x => x[1]), ['제조', '제조', '납품']); assert.equal(g.tidy.addRows, 0);
  assert.equal(mk(5).tidy.addRows, 0); assert.ok(!mk(5).cells.some(c => /이하 빈칸/.test(c.text)), '줄이 꽉 차면 적지 않는다'); assert.equal(mk(6).tidy.addRows, 1);
  assert.deepEqual(['예시 물품 구입', '예시 숙소 임차', '예시 기기 수리', '예시 배너 제작'].map(DM.goodsVerb), ['매입', '임차', '수리', '제조']);
  assert.ok(DM.cellPt('1,234,567,890', 55) < 12);
});
test('품의서 양식에서 예산과목 칸 너비와 결재자 수를 읽는다', () => {
  const c = (r, a, w, s) => `<CELL ColAddr="${a}" RowAddr="${r}" Width="${w}"><P><TEXT><CHAR>${s}</CHAR></TEXT></P></CELL>`;
  const x = '<TABLE><ROW>' + c(0, 0, 4300, '건명 :') + '<CELL ColAddr="13" RowAddr="0" Width="30000"><TABLE><ROW>' + ['차장', '부장', '실장', ' '].map((s, i) => c(0, i, 6000, s)).join('') + '</ROW><ROW>' + c(1, 0, 6000, '이름') + '</ROW></TABLE></CELL></ROW><ROW>' + ['정책사업', '단위사업', '세부사업', '편성목', '통계목'].map((s, i) => c(1, i, 4000, s)).join('') + '</ROW></TABLE>';
  assert.deepEqual(DM.goodsFormWidths(x), {budget: [40, 40, 40, 40, 40], approvers: 3}); assert.equal(DM.goodsFormWidths('<HWPML/>'), null);
});

test('예산과목: 통계목이 여럿인 연간 계획서는 묶음으로 나누고, 같은 계획서를 쓴 틀이면 틀의 과목을 지킨다', () => {
  const plan = '  8. 예산과목: 정책)예시실 단위)플랫폼 세부)거버넌스 편성목)경비 통계목)사무관리비 부기)참석수당(출) 통계목)행사운영비 부기)운영비(출) 통계목)일반보상금 부기)보상금(자)';
  const b = DM.goodsBudget(plan); assert.equal(b.groups.length, 3); assert.deepEqual([b.kind, b.stat, b.note, b.detail], ['경비', '행사운영비', '운영비(출)', '거버넌스']);
  const base = '1. x\n2. y\n  가. 지급예정금액: 금30,000원\n  나. 지급계획\n\n  다. 예산과목: 정책)예시실 단위)플랫폼 세부)거버넌스 편성목)경비 통계목)행사운영비 부기)운영비(출).  끝.', o = {ref: 'A-1', title: '예시 지급 건의', amount: 1000, planBody: plan, table: true};
  assert.match(DM.buildPaymentProposalBody(base, {...o, samePlan: true}).text, /통계목\)행사운영비 부기\)운영비\(출\)\.  끝\.$/); assert.doesNotMatch(DM.buildPaymentProposalBody(base, {...o, samePlan: true}).text, /보상금/);
  assert.match(DM.buildPaymentProposalBody(base, o).text, /보상금/, '다른 계획서면 계획서의 과목');
  assert.deepEqual(DM.goodsCells({items: [{name: '가', price: 1, qty: 1}], title: '예시 숙소 임차'}).tidy.under.map(x => x[1]), ['임차', '납품']);
});
