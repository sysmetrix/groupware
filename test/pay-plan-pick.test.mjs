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
    draftBrk: () => [], PAT_KEY: 'p', store: {set() {}}, draftFilePicker() {}, draftFilesOn: l => (l || []).filter(x => x.on).map(x => x.file),
    R: {...DM, payTableBase: () => ({cols: 'amount', note: '운영물품 등', head: '일시'}), payTableXml: (x, rows) => ({xml: 'TBL', rows: rows.length, total: 1000}), buildPaymentProposalBody: () => ({text: '1. 관련', lines: ['1. 관련'], notes: []})}};
  const f = runInNewContext(src + ';({payForm, payRun, payPlanChanged, payRowsFollowPlan, goodsRun, goodsSubmit, goodsPickPlan, planDocs, draftPlanListLoad})', ctx);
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
  for (const [o, re] of [[{refs: ['예시부서-777(2025. 1. 2., "가")']}, /예시부서-777.*찾지 못했습니다/], [{refs: []}, /번호가 없습니다/], [{list: false}, /목록을 읽지 못했습니다/]]) {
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
  assert.match(s.nodes['#payPlanNote'].textContent, /읽지 못했습니다/);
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
  const e = setup({readErr: true}); await e.f.draftPlanListLoad(); await e.f.goodsRun('o'); assert.doesNotMatch(e.overlay.innerHTML, /물품매입 품의 작성/); assert.match(e.toasts.at(-1), /읽지 못했습니다/);
});

test('작성 시작을 누르고 기다리는 동안 계획서를 바꾸면 섞어 쓰지 않고 멈춘다', async () => {
  const s = setup(); await s.f.payForm('b'); let open; s.ctx.S.pay.tbl = new Promise(r => { open = r; });
  const p = s.f.payRun(); await new Promise(r => setImmediate(r)); s.nodes['#payPlan'].value = 'n'; open(null); await p;
  assert.equal(s.drafts.length, 0); assert.match(s.toasts.at(-1), /바뀌었습니다/); await s.f.payRun(); assert.equal(s.drafts[0].ref.docNo, '예시부서-40');
});
