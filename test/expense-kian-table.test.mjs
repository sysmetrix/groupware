import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as DM from '../src/live/draft-model.mjs';
import * as DT from '../src/live/draft-table.mjs';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
// 지어낸 건의 표: 머리글 회색, 일시 칸 안 줄바꿈, 장소·인원 세로 합침
const cell = (r, c, w, t, {cs = 1, rs = 1, bf = 1, ps = 0, ch = 0} = {}) => `<CELL ColAddr="${c}" RowAddr="${r}" ColSpan="${cs}" RowSpan="${rs}" Width="${w}" Height="2000" BorderFill="${bf}"><CELLMARGIN Left="510" Right="510" Top="141" Bottom="141"/><PARALIST VertAlign="Center"><P ParaShape="${ps}" Style="0">${String(t).split('|').map(x => `<TEXT CharShape="${ch}"><CHAR>${x}</CHAR></TEXT>`).join('<TEXT CharShape="0"><CHAR>\n  <LINEBREAK/>\n</CHAR></TEXT>')}</P></PARALIST></CELL>`;
const H = {bf: 2, ch: 1};
const XML = `<HWPML><HEAD><BORDERFILLLIST><BORDERFILL Id="1"><LEFTBORDER Type="None" Width="0.12mm"/><RIGHTBORDER Type="Solid" Width="0.12mm"/><TOPBORDER Type="Solid" Width="0.12mm"/><BOTTOMBORDER Type="Solid" Width="0.4mm"/></BORDERFILL><BORDERFILL Id="2"><LEFTBORDER Type="None" Width="0.12mm"/><RIGHTBORDER Type="None" Width="0.12mm"/><TOPBORDER Type="Solid" Width="0.4mm"/><BOTTOMBORDER Type="Solid" Width="0.4mm"/><FILLBRUSH><WINDOWBRUSH FaceColor="14277081"/></FILLBRUSH></BORDERFILL></BORDERFILLLIST><CHARSHAPE Id="0" Height="1100"><CHARSPACING Hangul="0"/></CHARSHAPE><CHARSHAPE Id="1" Height="1100"><CHARSPACING Hangul="0"/><BOLD/></CHARSHAPE><PARASHAPE Id="0" Align="Center"><PARAMARGIN LineSpacing="130"/></PARASHAPE></HEAD><BODY><SECTION Id="0"><P ParaShape="0"><TEXT CharShape="0"><TABLE RowCount="4" ColCount="5">`
  + `<ROW>${['일시', '장소', '대상 및 인원', '산출내역', '금액'].map((t, i) => cell(0, i, 10000, t, H)).join('')}</ROW>`
  + `<ROW>${cell(1, 0, 10000, '12. 1.(화)|14:00~16:00')}${cell(1, 1, 10000, '예시실 A&amp;B', {rs: 2})}${cell(1, 2, 10000, '참가자 7명', {rs: 2})}${cell(1, 3, 10000, '체험비 1,000×7명 =')}${cell(1, 4, 10000, '7,000')}</ROW>`
  + `<ROW>${cell(2, 0, 10000, '12. 2.(수)')}${cell(2, 3, 10000, '숙박료 3,000×1회 =')}${cell(2, 4, 10000, '3,000')}</ROW>`
  + `<ROW>${cell(3, 0, 10000, '합계', H)}${cell(3, 1, 30000, '', {...H, cs: 3})}${cell(3, 4, 10000, '10,000', H)}</ROW></TABLE></TEXT></P></SECTION></BODY></HWPML>`;
const plainOf = h => h.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

test('건의 표를 HTML로 그대로 옮긴다: 줄·합침·줄바꿈·회색·굵게', () => {
  const t = DT.payTableHtml(XML);
  assert.equal((t.html.match(/<tr>/g) || []).length, 4); assert.equal((t.html.match(/rowspan="2"/g) || []).length, 2); assert.match(t.html, /colspan="3"/);
  assert.match(t.html, /12\. 1\.\(화\)<br>14:00~16:00/); assert.match(t.html, /예시실 A&amp;B/); assert.equal((t.html.match(/bgcolor="#d9d9d9"/g) || []).length, 8); assert.match(t.html, /font-weight:bold;">일시/); assert.match(t.html, /word-break:keep-all/);
  assert.equal(t.total, 10000); assert.deepEqual(t.rows[1], {when: '12. 2.(수)', place: '예시실 A&B', who: '참가자 7명', calc: '숙박료 3,000×1회 =', amount: '3,000', note: ''});
  assert.equal(DT.payTableCheck(plainOf(t.html), t.texts).ok, true); assert.deepEqual(DT.payTableCheck(plainOf(t.html).replace('숙박료', ''), t.texts).missing, ['숙박료 3,000×1회 =']);
  assert.equal(DT.payTableHtml('<HWPML/>'), null); assert.equal(DT.payTableCheck('아무 글', []).ok, false);
});

test('지난 결의서 과목 견주기: 분명히 다를 때만 멈춘다', () => {
  const b = '  라. 예산과목: 정책)예시실 단위)예시 세부)예시·운영 편성목)경비 통계목)회의비 부기)예시·네트워크 회의비(자).  끝.', st = n => DT.expenseBudgetMatch(b, n).state;
  assert.equal(st('200 경비_201-03 행사운영비'), 'diff'); assert.equal(st('○ 예시네트워크 회의비(자)'), 'same'); assert.equal(st('회의비'), 'same'); assert.equal(st(''), 'unknown'); assert.equal(st('기타 과목'), 'unknown');
  assert.equal(DT.expenseBudgetMatch('본문 없음', '행사운영비').state, 'unknown');
  assert.equal(DT.expenseBudgetMatch(b.replace(/회의비/g, '일반보상금'), '300 경상이전_301 일반보상금').state, 'same');
});

const D = (id, title, body, more = {}) => ({id, docNo: '예시부서-' + id, title, body, form: '일반기안문', binder: '예시철', date: '2026-10-0' + id, ...more});
test('지출결의 대상: 지출·가입·변경 건의도 금액이 적혀 있으면 넣고, 변경본을 알린다', () => {
  const amt = '1. 관련\r\n  가. 지급금액: 금20,000원(금이만원)';
  const docs = [D(1, '예시 활동 예산 지급 건의', amt), D(2, '예시 활동 예산 지급 건의(변경)', amt), D(3, '예시 프로그램 사용료 지출 건의', '  가. 소요예산: 금240,000원'), D(4, '예시 활동 책임보험 가입 건의', amt), D(5, '예시 제도 개선 건의', '  가. 내용: 예시')];
  const p = Object.fromEntries(DM.pendingPayments(docs).map(x => [x.id, x]));
  assert.deepEqual(Object.keys(p), ['1', '2', '3', '4']); assert.equal(p[1].kind, '지급 건의 · 변경본 있음'); assert.equal(p[2].kind, '지급 건의(변경)'); assert.equal(p[3].amount, 240000);
  assert.deepEqual([p[1], p[2], p[3], p[4]].map(x => x.expenseTitle), ['예시 활동 예산 지급', '예시 활동 예산 지급', '예시 프로그램 사용료 지급', '예시 활동 책임보험료 지급']); assert.match(p[4].expenseForm, /기안포함/);
  const paid = DM.pendingPayments([...docs, {binder: '예시철', form: '지출결의서(기안포함)(A10)', refs: ['예시부서-2(2026. 10. 2., "가")']}]).find(x => x.id === 1); assert.equal(paid.kind, '지급 건의 · 변경본으로 지급됨');
  assert.deepEqual(DM.listProposals(docs).map(d => d.id), [1], '틀 목록은 지급 건의만');
});

test('기안 본문: 지급금액·소요예산 줄도 결의 금액으로 바꾸고 세부내역 줄에 표를 넣는다', () => {
  const k = DM.expenseKianLines('1. 관련\r\n  가. 소요예산: 금240,000원\r\n  나. 세부내역:\r\n옛 표 글\r\n  다. 결제방법: 카드결제', {runRef: '예시부서-3(2026. 10. 3.)', subject: '예시 사용료', total: 230000});
  assert.deepEqual(k.lines.slice(2), ['  가. 지급금액: 금230,000원(금이십삼만원)', '  나. 세부내역:', '  다. 결제방법: 카드결제', '붙임 지급관련서류 1부.  끝.']); assert.equal(k.tableAfter, 3);
});

const BODY = '1. 예시부서-9(2026. 3. 4.)호와 관련입니다.\r\n  가. 지급예정금액: 금10,000원(금일만원)\r\n  나. 지급계획\r\n\r\n  다. 예산과목: 정책)전략경영실 운영 단위)시민성과 행동을 잇는 참여 플랫폼 구축 세부)예시·유스 거버넌스 운영 편성목)경비 통계목)행사운영비 부기)예시 운영비(출).  끝.';
function kian({xml = XML, body = BODY, plan = null} = {}) {
  const mk = () => { const c = {h: ''}; Object.defineProperty(c, 'innerHTML', {get: () => c.h, set: v => { c.h = v; }}); Object.defineProperty(c, 'innerText', {get: () => plainOf(c.h)}); return c; };
  const tc = mk(), bc = mk(), table = {rows: [{innerText: '수신자', cells: []}, {cells: []}, {innerText: '제 목', cells: [{}, tc]}, {cells: [bc]}]};
  const ed = {querySelectorAll: () => [table]}, pd = {getElementById: () => ({contentDocument: {getElementById: () => ({contentDocument: ed})}})};
  const docs = {b: {id: 'b', title: '예시 운영비 지급 건의', docNo: '예시부서-8', runday: '예시부서-8 (2026.12.8)', body}}, listed = {pl: {id: 'pl', docNo: '예시부서-9', title: '예시 연간 운영계획'}}; let loads = 0;
  const src = read('wc/budget/expense-entry.js');
  const f = runInNewContext(src.slice(src.indexOf('  async function expFillKian(')) + ';expFillKian', {R: {...DM, ...DT}, patLoad: () => ({docs}), esc: String, wait: async () => {}, waitFor: async g => g(), expWon: n => n.toLocaleString('en-US') + '원', readDocPattern: async () => (xml === 'err' ? {err: 'x'} : {id: 'b', body, xml}), draftPlanListLoad: async () => { loads++; return true; }, draftPlanListDocs: () => listed, draftPlanRead: async p => ({...p, body: plan || ''})});
  return {run: total => f(pd, {id: 'b'}, total, '예시 운영비 지급'), bc, tc, loads: () => loads};
}
test('기안 칸: 건의 표를 그대로 옮기고 금액이 다르면 알리되 막지 않는다', async () => {
  const s = kian(), r = await s.run(9800);
  assert.equal(r.ok, true, r.detail); assert.match(s.bc.innerHTML, /숙박료 3,000×1회 =/); assert.match(r.detail, /건의의 표를 그대로 옮겨.*결의 금액 9,800원, 건의 표 합계 10,000원/); assert.match(s.bc.innerText, /금9,800원/); assert.match(s.bc.innerText, /2\. 예시 운영비를 다음과/);
  assert.match(s.bc.innerHTML, /(?:&nbsp;){16}세부\)/, '예산과목 둘째 줄은 값 자리에 맞춘다'); assert.doesNotMatch((await kian().run(10000)).detail, /맞는지/);
});
test('기안 칸: 표 자리가 없으면 본문만, 표를 못 읽으면 1년치 목록의 계획서로 한 줄을 만들고 사실대로 적는다', async () => {
  const none = kian({xml: '<HWPML/>', body: '1. 관련\r\n  가. 지급금액: 금10,000원(금일만원)\r\n  나. 지급대상: 예시 강사'}), a = await none.run(10000);
  assert.equal(a.ok, true, a.detail); assert.doesNotMatch(none.bc.innerHTML, /<table/); assert.match(a.detail, /표 없이/);
  const s = kian({xml: 'err', plan: '  가. 운영일시: 2026. 12. 1.(화)\n  나. 운영장소: 예시실\n  다. 참가인원: 7명'}), b = await s.run(10000);
  assert.equal(b.ok, true, b.detail); assert.equal(s.loads(), 1); assert.match(b.detail, /근거 계획서.*건의와 다를 수 있으니/); assert.match(s.bc.innerText, /예시실/);
  const c = await kian({xml: 'err'}).run(10000); assert.equal(c.ok, false); assert.match(c.detail, /일시·장소·대상 및 인원/);
});
test('과목이 다르면 결재상신 창을 열기 전에 멈춘다', () => {
  const e = read('wc/budget/expense-entry.js'), a = e.indexOf('R.expenseBudgetMatch('); assert.ok(a > 0 && a < e.indexOf("btnTxt(d, '결재상신')?.click()")); assert.match(e.slice(a, a + 700), /throw new Error\('예산과목'\)/);
});

test('열 너비를 따로 적어 첫 줄이 합쳐져 있어도 건의 표와 같은 너비로 그린다', () => {
  const h = DT.payTableHtml(XML).html, w = [...h.matchAll(/<col style="width:(\d+)px">/g)].map(m => +m[1]); assert.ok(w.length >= 5); assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 716) <= 4);
});
