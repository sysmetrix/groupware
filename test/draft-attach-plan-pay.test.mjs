import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {draftAttachLines, attachBlockOf, withAttachBlock, reportAttachLines, draftParas, draftView, draftLayout, PLAN_LABEL} from '../src/live/draft-model.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const F = (name, size = 10) => ({name, size});

test('붙임 줄: 하나면 짧은 이름, 여럿이면 번호, 같은 이름의 HWPX·PDF는 한 건', () => {
  assert.deepEqual(draftAttachLines([]), []);
  assert.deepEqual(draftAttachLines(['(26.12.21.) 2026년 예시사업 운영계획(안).hwpx', '(26.12.21.) 2026년 예시사업 운영계획(안).pdf']), ['붙임  운영계획서 1부.  끝.']);
  assert.deepEqual(draftAttachLines(['예시 교육 안내문.pdf']), ['붙임  안내문 1부.  끝.']);
  assert.deepEqual(draftAttachLines(['예시 참가 계획서.hwpx', '붙임2. 예시_일정표_최종_v02.pdf']), ['붙임  1. 참가계획서 1부.', '      2. 예시 일정표 1부.  끝.']);
  assert.deepEqual(draftAttachLines(['가 안내문.pdf', '나 안내문.pdf']), ['붙임  1. 가 안내문 1부.', '      2. 나 안내문 1부.  끝.'], '짧은 이름이 겹치면 파일 이름으로 가린다');
  assert.deepEqual(reportAttachLines([{name: '예시 결과보고.hwpx', report: true}]), ['붙임  결과보고서 1부.  끝.']);
});

test('붙임 부분 바꾸기: 지급 건의는 끝.을 옮기고, 비우면 되돌린다', () => {
  const pay = '1. 관련\r\n 가. 예산과목: 예시 운영비(출).  끝.';
  const on = withAttachBlock(pay, '붙임  청구서 1부.  끝.');
  assert.equal(on, '1. 관련\r\n 가. 예산과목: 예시 운영비(출)\r\n\r\n붙임  청구서 1부.  끝.');
  assert.equal(attachBlockOf(on), '붙임 청구서 1부. 끝.'); assert.equal(attachBlockOf(pay), '');
  assert.equal(withAttachBlock(on, ''), pay);
  const two = withAttachBlock(on, ['붙임  1. 가 1부.', '      2. 나 1부.  끝.']);
  assert.equal((two.match(/끝\./g) || []).length, 1); assert.equal((two.match(/붙임/g) || []).length, 1);
});

const pickerOf = () => {
  const src = read('src/live/wc/drafting/attach-file.js');
  return runInNewContext(src + ';({draftFilePicker, draftFilesOn})', {esc: s => String(s ?? ''), Promise, setTimeout});
};
const mkBox = () => { const inp = {}, box = {innerHTML: '', querySelector: () => inp, querySelectorAll: () => box.checks || []}; return box; };
const drop = (box, files) => box.ondrop({preventDefault() {}, dataTransfer: {files}});

test('파일 고르기 칸: 여러 파일, 같은 이름은 교체, 빈 파일은 빼고 알린다', () => {
  const {draftFilePicker, draftFilesOn} = pickerOf(), box = mkBox(), items = []; let n = 0;
  draftFilePicker(box, items, {id: 'x', rank: s => (/계획/.test(s) ? 0 : 1), change: () => n++});
  drop(box, [F('일정표.pdf'), F('예시 운영계획.hwpx'), F('빈폴더', 0)]);
  assert.equal(items.map(x => x.file.name).join(), '예시 운영계획.hwpx,일정표.pdf'); assert.match(box.innerHTML, /넣지 않았습니다: 빈폴더/); assert.equal(n, 1);
  drop(box, [F('일정표.pdf', 99)]); assert.equal(items.length, 2); assert.equal(items[1].file.size, 99);
  drop(box, [F('빈것', 0)]); assert.equal(n, 2, '넣은 것이 없으면 바뀌었다고 하지 않는다');
  items[1].on = false; assert.equal(draftFilesOn(items).length, 1);
});

const planDlg = () => {
  const mk = () => ({handlers: {}, addEventListener(k, h) { this.handlers[k] = h; }, querySelector: () => null, focus() {}, value: ''});
  let dlg, pick; const nodes = {};
  const ov = {html: '', firstElementChild: null, querySelector: q => (q === '.pl-dlg' ? dlg : null)};
  Object.defineProperty(ov, 'innerHTML', {get: () => ov.html, set: v => { ov.html = v; ov.firstElementChild = {dataset: {}}; dlg = mk(); for (const k of ['#plTitle', '#plBody', '#plSrc', '#plKeep', '#plErr', '#plNo', '#plOk', '#plBodyStats', '#plFiles', '#plAttNote']) nodes[k] = mk(); nodes['#plBody'].value = (v.match(/id="plBody"[^>]*>([\s\S]*?)<\/textarea>/) || [])[1] || ''; }});
  const ctx = {S: {}, $: q => (q === '#overlay' ? ov : nodes[q] || null), esc: s => String(s ?? ''), closeOverlay() {}, setTimeout() {}, MutationObserver: class { observe() {} disconnect() {} },
    draftFilesOn: l => l.filter(x => x.on).map(x => x.file), draftFilePicker: (box, items, o) => { pick = {items, o}; },
    R: {kstNow: () => ({y: 2026}), buildPlanSkeleton: () => ({text: '1. 관련\n 가. 소요예산: 없음.\n\n붙임  운영계획서 1부.  끝.\n'}), patternTokens: () => [], draftAttachLines, attachBlockOf, withAttachBlock, draftParas, draftView, draftLayout, PLAN_LABEL}, draftBrk: () => [], draftLay: t => draftLayout(t)};
  const p = runInNewContext(read('src/live/wc/drafting/plan-draft.js') + ';({askPlanDraft})', ctx).askPlanDraft();
  return {p, nodes, get dlg() { return dlg; }, add: (...names) => { for (const n of names) pick.items.push({file: F(n), on: true}); pick.o.change(); }, off: () => { for (const x of pick.items) x.on = false; pick.o.change(); }, get items() { return pick.items; }};
};
const tick = () => new Promise(r => setImmediate(r));

test('계획 창: 본문을 고쳐도 붙임 줄은 파일을 따라가고, 다 끄면 틀의 붙임으로 돌아간다', async () => {
  const d = planDlg(); await tick(); const body = () => d.nodes['#plBody'];
  body().value = body().value.replace('없음', '100원'); body().handlers.input();
  d.add('예시 운영계획.hwpx', '일정표.pdf');
  assert.match(body().value, /100원/); assert.match(body().value, /붙임  1\. 운영계획서 1부\.\n      2\. 일정표 1부\.  끝\.$/);
  await d.dlg.handlers.click({target: {closest: () => ({dataset: {plAct: 'binder', v: '예시철'}})}});
  assert.equal(d.items.length, 2, '다시 그려도 파일이 남는다'); assert.match(body().value, /2\. 일정표/);
  d.off(); assert.match(body().value, /\n붙임  운영계획서 1부\.  끝\.$/); assert.doesNotMatch(body().value, /일정표/);
});

test('계획 창: 붙임 줄을 직접 고쳤으면 두고 알리며, 고른 파일을 함께 넘긴다', async () => {
  const d = planDlg(); await tick(); const body = d.nodes['#plBody'];
  body.value = body.value.replace('운영계획서 1부', '계획서와 서약서 각 1부'); body.handlers.input();
  d.add('예시 운영계획.hwpx');
  assert.match(body.value, /서약서 각 1부/); assert.match(d.nodes['#plAttNote'].textContent, /그대로 두었습니다/);
  d.nodes['#plTitle'].value = '예시사업 운영계획'; d.nodes['#plOk'].onclick();
  const out = await d.p; assert.equal(out.attach.map(f => f.name).join(), '예시 운영계획.hwpx'); assert.match(out.body.text, /서약서 각 1부/);
});

const pay = () => {
  const nodes = {'#payAttBox': {hidden: true}, '#payAttText': {value: '', dataset: {}}, '#overlay': {firstElementChild: {dataset: {}}}, '#payTitle': {value: '예시사업 운영비 지급 건의'}, '#payAmt': {value: '1000'}, '#payPlan': {value: 'p'}}, calls = [], notes = [];
  const docs = {b: {title: '틀 지급 건의', body: '틀'}, p: {id: 'p', title: '예시 운영계획', docNo: '예시-1', runday: '2026-12-01', body: '계획'}};
  const ctx = {S: {pay: {baseId: 'b', files: []}}, currentKey: 'u', $: q => nodes[q] || null, esc: String, patLoad: () => ({docs}), patModel: () => ({}), gated: () => false, toast: m => { throw new Error(m); }, closeOverlay() {}, openDraftFrame: async () => ({}), fillDraft: async (f, s) => { calls.push(s); return []; }, showDraftReport: (t, s, n) => notes.push(...n),
    draftFilesOn: l => l.filter(x => x.on).map(x => x.file),
    draftBrk: () => [], draftLay: t => draftLayout(t), R: {payCount: () => ({n: 1}), proposalPlanNos: () => [], draftLayout, draftAttachLines, attachBlockOf, withAttachBlock, parseWon: Number, paymentRowAmount: r => Number(r.unit) * Number(r.count) || 0, paymentRowsFromPlan: () => [{}], paymentTableHtml: () => ({html: '', rows: 1, total: 1000}), formatRunRef: () => '', predictDraftMeta: () => ({}), moneyKo: n => n + '원', PAY_TABLE_ANCHOR: 'x', buildPaymentProposalBody: () => ({text: '1. 관련\r\n 가. 예산과목: 예시(출).  끝.', lines: [], notes: []})}};
  return {f: runInNewContext(read('src/live/wc/drafting/payment-goods.js') + ';({payRun, payAttSync})', ctx), nodes, calls, notes, files: ctx.S.pay.files};
};

test('지급 건의: 붙임 줄 칸이 파일을 따라가고, 파일과 붙임 줄이 기안으로 넘어간다', async () => {
  const p = pay(), t = p.nodes['#payAttText'];
  p.files.push({file: F('청구서.pdf'), on: true}); p.f.payAttSync();
  assert.equal(t.value, '붙임  청구서 1부.  끝.'); assert.equal(p.nodes['#payAttBox'].hidden, false);
  p.files.push({file: F('견적서.pdf'), on: true}); p.f.payAttSync(); assert.match(t.value, /2\. 견적서 1부\.  끝\.$/);
  t.value = '붙임  청구서 및 견적서 각 1부.  끝.'; p.f.payAttSync(); assert.match(t.value, /각 1부/, '직접 고친 줄은 둔다');
  await p.f.payRun(); const s = p.calls[0];
  assert.equal(s.attach.length, 2); assert.match(s.body.text, /예시\(출\)\n\n붙임  청구서 및 견적서 각 1부\.  끝\.$/); assert.equal(s.body.lines.length, 4);
});

test('지급 건의: 파일이 없으면 본문을 바꾸지 않는다', async () => {
  const p = pay(); await p.f.payRun(); assert.equal(p.calls[0].attach.length, 0); assert.match(p.calls[0].body.text, /예시\(출\)\.  끝\.$/);
});
