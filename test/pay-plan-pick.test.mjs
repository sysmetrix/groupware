import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as DM from '../src/live/draft-model.mjs';

const src = readFileSync(new URL('../src/live/wc/drafting/payment-goods.js', import.meta.url), 'utf8');
const BODY = n => '1. 관련\n  가. 일시: 2026. 3. ' + n + '.(월) 10:00\n  나. 장소: 예시실 ' + n + '\n  다. 인원: 10명';

test('건의가 가리키는 문서번호: 참조문서 칸이 먼저, 없으면 본문 1번 줄', () => {
  assert.deepEqual(DM.proposalPlanNos({refs: ['예시부서-12(2026. 2. 19., "가")'], body: '1. 예시부서-9(2026. 3. 4.)호와 관련입니다.'}), ['예시부서-12', '예시부서-9']);
  assert.deepEqual(DM.proposalPlanNos({body: '1. 예시부서-12호(2026. 3. 4.)호와 관련됩니다.\r\n2. 다른-3(가)'}), ['예시부서-12']);
  assert.deepEqual(DM.proposalPlanNos({refs: ['예시부서-12(2026. 2. 19., "3-1(가) 계획")']}), ['예시부서-12'], '제목 속 숫자는 번호가 아니다');
  assert.deepEqual(DM.proposalPlanNos({body: '예시 활동비를 다음과 같이 건의합니다.'}), []); assert.deepEqual(DM.proposalPlanNos(null), []);
});

function setup({refs = ['예시부서-1(2026. 2. 19., "가")'], list = true, readErr = false, tblErr = false} = {}) {
  const docs = {
    b: {id: 'b', title: '예시 거버넌스 운영비 지급 건의', docNo: '예시부서-50', binder: '철', form: '일반기안문', refs, body: '틀'},
    n: {id: 'n', title: '최근 다른사업 운영계획', docNo: '예시부서-40', binder: '다른철', form: '일반기안문', date: '2026-12-07', body: BODY(9), runday: '예시부서-40(2026-12-07)', lay: 1},
  };
  const sub = [
    {docId: 'o', tiKeyCode: 't', title: '예시 거버넌스 연간 운영계획', docNo: '예시부서-1', form: '일반기안문', date: '2026-02-19', status: '결재완료'},
    {docId: 'x', tiKeyCode: 't', title: '지운 운영계획', docNo: '예시부서-2', form: '일반기안문', date: '2026-02-20', status: '삭제'},
  ];
  const nodes = {}, toasts = [], reads = [], drafts = [], notes = []; let html = '', gate = null;
  const node = (k, value = '') => (nodes[k] = {value, dataset: {}, textContent: '', focus() {}});
  const overlay = {firstElementChild: {dataset: {}}, get innerHTML() { return html; }, set innerHTML(v) {
    html = v; for (const k of Object.keys(nodes)) delete nodes[k];
    if (/id="payPlan"/.test(v)) {
      const el = node('#payPlan', (v.match(/<option value="([^"]*)"[^>]*selected/) || [])[1] || ''); Object.defineProperty(el, 'innerHTML', {get: () => el.h, set: h => { el.h = h; }});
      node('#payPlanNote'); node('#payTitle', docs.b.title); node('#payAmt', '1000'); node('#payFiles');
    }
    for (const m of v.matchAll(/<input id="(gd\w+)" value="([^"]*)"/g)) node('#' + m[1], m[2]);
    for (const m of v.matchAll(/data-pay-row="(\d)" data-pay-k="(\w+)" data-auto="([^"]*)" value="([^"]*)"/g)) { const el = node(`[data-pay-row="${m[1]}"][data-pay-k="${m[2]}"]`, m[4]); el.dataset.auto = m[3]; }
  }};
  const ctx = {S: {}, currentKey: 'u', gated: () => false, ic: () => '', esc: s => String(s ?? ''), toast: m => toasts.push(m), logError() {}, closeOverlay() { overlay.innerHTML = ''; }, setTimeout() {},
    $: q => (q === '#overlay' ? overlay : nodes[q] || null), patLoad: () => ({docs}), patSaveDoc: d => { docs[d.id] = d; }, patModel: () => DM.buildPatternModel(Object.values(docs)),
    GW: {submittedRange: async o => { assert.equal(o.size, 1000); if (gate) await gate.p; if (!list) throw new Error('조회 실패'); return {docs: sub}; }},
    readDocPattern: async (it, o) => { if (o && o.xml) return tblErr ? {id: it.id, err: '못 읽음'} : {id: it.id, xml: 'XML'}; reads.push(it.id); return readErr ? {id: it.id, err: '못 읽음'} : {id: it.id, title: it.title, docNo: it.docNo, form: it.form, date: it.date, binder: '거버넌스철', lay: 1, body: BODY(2), runday: it.docNo + '(2026-02-19)'}; },
    openDraftFrame: async () => ({}), fillDraft: async (f, s) => { drafts.push(s); return []; }, showDraftReport: (t, s, n) => notes.push(...n),
    draftBrk: () => [], draftLay: t => t, PAT_KEY: 'p', store: {set() {}}, draftFilePicker() {}, draftFilesOn: l => (l || []).filter(x => x.on).map(x => x.file),
    R: {...DM, payTableBase: () => ({cols: 'amount', note: '운영물품 등', head: '일시'}), payTableXml: (x, rows) => ({xml: 'TBL', rows: rows.length, total: 1000}), buildPaymentProposalBody: () => ({text: '1. 관련', lines: ['1. 관련'], notes: []})}};
  const f = runInNewContext("'use strict';" + src + ';({payForm, payRun, payPlanChanged, payRowsFollowPlan, goodsRun, goodsSubmit, goodsPickPlan, planDocs, draftPlanListLoad})', ctx);
  return {f, ctx, nodes, docs, toasts, reads, drafts, notes, overlay, hold() { gate = {}; gate.p = new Promise(r => { gate.open = r; }); return gate; }};
}
const row = (s, k) => s.nodes[`[data-pay-row="0"][data-pay-k="${k}"]`].value;

test('참조한 계획서를 비서가 읽어 둔 문서에 없어도 1년치 목록에서 번호로 찾아 고르고, 일시·장소를 채운다', async () => {
  const s = setup(), p = s.f.payForm('b');
  assert.equal(s.nodes['#payPlan'].value, '', '찾기 전에 최근 계획서를 대신 고르지 않는다'); assert.doesNotMatch(row(s, 'place'), /9/);
  await p;
  assert.equal(s.nodes['#payPlan'].value, 'o'); assert.deepEqual(s.reads, ['o']); assert.match(row(s, 'place'), /예시실 2/); assert.match(s.nodes['#payPlanNote'].textContent, /틀 건의가 참조한 계획서/);
  assert.ok(!s.f.planDocs().some(d => d.id === 'x'), '지운 문서는 목록에 넣지 않는다');
  await s.f.payRun(); assert.equal(s.drafts[0].ref.docNo, '예시부서-1'); assert.equal(s.drafts[0].meta.binder, '거버넌스철');
  assert.equal(s.drafts[0].table.hwpml, 'TBL', '틀 건의의 실제 표를 쓴다'); assert.equal(s.drafts[0].table.data[0].note, '운영물품 등', '틀 표의 품목 이름을 미리 적는다');
  const n = setup({tblErr: true}); await n.f.payForm('b'); await n.f.payRun(); assert.equal(n.drafts[0].table.hwpml, undefined); assert.match(n.drafts[0].table.html, /<table/);
});

test('찾지 못하면 비워 두고 이유를 적으며, 고르기 전에는 작성하지 않는다', async () => {
  for (const [o, re] of [[{refs: ['예시부서-777(2025. 1. 2., "가")']}, /예시부서-777.*찾지 못했습니다/], [{refs: []}, /번호가 없습니다/], [{list: false}, /목록을 조회하지 못했습니다/]]) {
    const s = setup(o); await s.f.payForm('b');
    assert.equal(s.nodes['#payPlan'].value, ''); assert.match(s.nodes['#payPlanNote'].textContent, re);
    await s.f.payRun(); assert.equal(s.drafts.length, 0); assert.match(s.toasts.at(-1), /근거 계획서를 골라/);
  }
});

test('찾는 동안 직접 고른 계획서는 바꾸지 않는다', async () => {
  const s = setup(), g = s.hold(), p = s.f.payForm('b');
  s.nodes['#payPlan'].value = 'n'; s.f.payPlanChanged(); s.f.payRowsFollowPlan(); g.open(); await p;
  assert.equal(s.nodes['#payPlan'].value, 'n'); assert.match(row(s, 'place'), /예시실 9/); assert.deepEqual(s.reads, []);
});

test('계획서를 읽지 못하면 창과 적은 내용을 두고 작성하지 않는다', async () => {
  const s = setup({readErr: true}); await s.f.payForm('b');
  assert.match(s.nodes['#payPlanNote'].textContent, /조회하지 못했습니다/);
  await s.f.payRun(); assert.equal(s.drafts.length, 0); assert.ok(s.nodes['#payTitle']); assert.match(s.toasts.at(-1), /작성하지 않았습니다/);
});

test('물품매입 품의: 목록에서 찾은 계획서로 열고, 고른 파일을 기안으로 넘긴다', async () => {
  const s = setup(); await s.f.draftPlanListLoad(); await s.f.goodsRun('o');
  assert.match(s.overlay.innerHTML, /id="gdFiles"/); assert.match(s.overlay.innerHTML, /근거 계획서: 예시 거버넌스 연간 운영계획/);
  Object.assign(s.nodes['#gdR0_name'], {value: '예시물품'}); s.nodes['#gdR0_price'].value = '1000'; s.nodes['#gdR0_qty'].value = '2';
  s.ctx.S.goods.files.push({file: {name: '견적서.pdf'}, on: true}, {file: {name: '시안.pdf'}, on: true}, {file: {name: '뺀것.pdf'}, on: false});
  await s.f.goodsSubmit();
  assert.equal(s.drafts[0].attach.map(x => x.name).join(), '견적서.pdf,시안.pdf'); assert.equal(s.drafts[0].ref.docNo, '예시부서-1'); assert.ok(!s.notes.some(n => /넣지 않았습니다/.test(n)));
});

test('물품매입 품의: 붙임이 없으면 알리고, 계획서를 읽지 못하면 열지 않는다', async () => {
  const s = setup(); await s.f.goodsRun('n'); s.nodes['#gdR0_name'].value = '예시물품'; s.nodes['#gdR0_price'].value = '1000'; s.nodes['#gdR0_qty'].value = '1';
  await s.f.goodsSubmit(); assert.equal(s.drafts[0].attach.length, 0); assert.ok(s.notes.some(n => /붙임 파일은 넣지 않았습니다/.test(n)));
  const e = setup({readErr: true}); await e.f.draftPlanListLoad(); await e.f.goodsRun('o'); assert.doesNotMatch(e.overlay.innerHTML, /물품매입 품의 작성/); assert.match(e.toasts.at(-1), /조회하지 못했습니다/);
});

test('작성 시작을 누르고 기다리는 동안 계획서를 바꾸면 섞어 쓰지 않고 멈춘다', async () => {
  const s = setup(); await s.f.payForm('b'); let open; s.ctx.S.pay.tbl = new Promise(r => { open = r; });
  const p = s.f.payRun(); await new Promise(r => setImmediate(r)); s.nodes['#payPlan'].value = 'n'; open(null); await p;
  assert.equal(s.drafts.length, 0); assert.match(s.toasts.at(-1), /바뀌었습니다/); await s.f.payRun(); assert.equal(s.drafts[0].ref.docNo, '예시부서-40');
});

test('물품매입 입력 검사: 틀린 값은 막고, 비운 칸은 알린다', () => {
  const ok = {name: '물품', price: '1,000', qty: '2'}, run = o => DM.goodsCheck({rows: [ok], due: {month: '1', day: '2'}, purpose: '목적', budget: {policy: 'a', unit: 'b', detail: 'c', kind: 'd', stat: 'e'}, today: '2026-12-26', ...o});
  assert.deepEqual(run({}), {stop: [], blank: []}, '연말에 적은 1월은 다음 해');
  for (const price of ['1,000.5', '10.000', '-500', '0', '', '천원']) assert.equal(run({rows: [{...ok, price}]}).stop.length, 1, price);
  assert.match(run({rows: [ok, {price: '100', qty: '1'}]}).stop[0], /2번째 줄의 품명/); assert.match(run({due: {month: '13', day: '45'}}).stop[0], /없는 날짜/); assert.match(run({due: {month: '12', day: '20'}}).stop[0], /지난 날짜/);
  assert.deepEqual(run({due: {}, purpose: '', budget: {policy: 'a'}}).blank, ['납품기한', '집행목적', '단위사업', '세부사업', '편성목', '통계목']);
});
test('사업 이름: 계획서 제목 끝의 말과 남는 가운뎃점을 뗀다', () => {
  assert.deepEqual(['2026년 예시 활동 운영 예산 변경(2차) 계획', '2026년 예시 시스템 구축·운영 계획', '2026년『예시』 운영계획(안)'].map(DM.planProject), ['2026년 예시 활동', '2026년 예시 시스템', '2026년『예시』']);
});
test('금액과 내역 합계가 다르거나 단가가 빈 줄이 있으면 작성하지 않는다', async () => {
  const s = setup(); await s.f.payForm('b'); s.nodes['[data-pay-row="0"][data-pay-k="unit"]'].value = '1000'; s.nodes['#payAmt'].value = '200000'; await s.f.payRun(); assert.equal(s.drafts.length, 0); assert.match(s.toasts.at(-1), /다릅니다/);
  s.nodes['#payAmt'].value = '1000'; Object.assign(s.nodes['[data-pay-row="1"][data-pay-k="when"]'], {value: '3. 1.'}); await s.f.payRun(); assert.equal(s.drafts.length, 0); assert.match(s.toasts.at(-1), /2번째 줄의 단가/);
});
test('기안 화면을 열지 못하면 적은 창을 되살린다', async () => {
  const s = setup(); await s.f.goodsRun('n'); s.nodes['#gdR0_name'].value = '예시물품'; s.nodes['#gdR0_price'].value = '1000'; s.nodes['#gdR0_qty'].value = '1';
  const back = []; s.overlay.childNodes = ['창']; s.overlay.append = (...n) => back.push(...n); s.ctx.openDraftFrame = async () => null;
  await s.f.goodsSubmit(); assert.deepEqual(back, ['창']); assert.match(s.toasts.at(-1), /적은 내용은 그대로/); assert.equal(s.drafts.length, 0);
});
test('계획서에 과목이 여럿이면 고르고, 고르면 다섯 칸과 집행목적이 함께 바뀐다', async () => {
  const s = setup(); s.docs.n.body = '  가. 예산과목: 정책)예시실 운영 단위)플랫폼 세부)활동 편성목)경비 통계목)행사운영비 부기)운영비(출) 통계목)일반보상금 부기)보상금(자)'; await s.f.goodsRun('n');
  assert.match(s.overlay.innerHTML, /name="gdGroup"/); assert.equal(s.nodes['#gdB_stat'].value, '행사운영비'); assert.match(s.nodes['#gdPurpose'].value, /운영비\(출\)/);
  s.nodes['#gdTitle'].value = '예시 모바일 쿠폰 구입'; s.nodes['#gdTitle'].oninput(); assert.equal(s.nodes['#gdB_stat'].value, '일반보상금'); assert.match(s.nodes['#gdPurpose'].value, /\[◎보상금\(자\)\]/); assert.equal(s.nodes['#gdB_policy'].value, '예시실'); assert.equal(s.nodes['#gdPurpose'].value, '예시에 필요한 모바일 쿠폰을 구입하고자 함. [◎보상금(자)]');
  s.nodes['#gdPurpose'].value = '직접 적은 목적'; s.nodes['#gdTitle'].value = '예시 배너 제작'; s.nodes['#gdTitle'].oninput(); assert.equal(s.nodes['#gdPurpose'].value, '직접 적은 목적');
  assert.equal(DM.goodsPurpose('2026년「예시」성과공유회 홍보물 제작', '운영비'), '2026년「예시」성과공유회에 필요한 홍보물을 제작하고자 함. [◎운영비]'); assert.equal(DM.goodsPurpose('제목'), '');
});

test('물품매입 창은 오류 없이 끝까지 열리고, 줄 추가로 10줄까지 적는다', async () => {
  const s = setup(), more = {}, orig = Object.getOwnPropertyDescriptor(s.overlay, 'innerHTML');
  Object.defineProperty(s.overlay, 'innerHTML', {get: orig.get, set(v) { orig.set.call(s.overlay, v); if (/id="gdMore"/.test(v)) { s.nodes['#gdMore'] = more; for (let i = 0; i < 10; i++) s.nodes['#gdTr' + i] = {hidden: i > 5}; } }});
  await s.f.goodsRun('n'); assert.equal(typeof s.nodes['#gdTitle'].oninput, 'function'); assert.equal(typeof more.onclick, 'function');
  for (let i = 0; i < 4; i++) more.onclick(); assert.equal(s.nodes['#gdTr9'].hidden, false); assert.equal(more.disabled, true);
});

test('과목을 직접 골라도 집행목적은 제목을 따라가고, 고른 과목은 그대로 둔다', async () => {
  const s = setup(); s.docs.n.body = '  가. 예산과목: 정책)예시실 단위)플랫폼 세부)활동 편성목)경비 통계목)행사운영비 부기)운영비(출) 통계목)회의비 부기)회의비(자) 통계목)일반보상금 부기)보상금(자)';
  const orig = Object.getOwnPropertyDescriptor(s.overlay, 'innerHTML'), radio = {}; Object.defineProperty(s.overlay, 'innerHTML', {get: orig.get, set(v) { orig.set.call(s.overlay, v); if (/id="gdG1"/.test(v)) s.nodes['#gdG1'] = radio; }});
  await s.f.goodsRun('n'); const type = v => { s.nodes['#gdTitle'].value = v; s.nodes['#gdTitle'].oninput(); };
  type('예시 배너 제작'); radio.onchange(); type('예시 상품권 구입');
  assert.equal(s.nodes['#gdB_stat'].value, '회의비'); assert.equal(s.nodes['#gdPurpose'].value, '예시에 필요한 상품권을 구입하고자 함. [◎회의비(자)]');
});
