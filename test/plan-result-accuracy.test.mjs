// 계획·결과보고 기안이 사실과 다른 값을 담지 않는지(v1.240): 고르지 않은 문서의 값, 지운 칸, 읽는 중·실패, 시각의 쌍점
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as B from '../src/live/briefing.mjs';
const read = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
const BODY = '1. 모의부서-7(2026. 1. 2.)호와 관련입니다.\r\n2. 2026년『모의 달빛 사업』을 다음과 같이 운영하고자 합니다.\r\n  가. 사 업 명: 2026년『모의 달빛 사업』\r\n  나. 운영일정: 2026. 5. 6.(수) 14:00\r\n  다. 참가인원: 총 40명\r\n  라. 소요예산: 금2,000원(금이천원)\r\n\r\n붙임  1. 모의 달빛 명단 1부.\r\n      2. 운영계획서 1부.  끝.';
const doc = (o = {}) => ({id: 'a', title: '2026년『모의 달빛 사업』 운영계획', docNo: '모의부서-8', form: '일반기안문', binder: '달빛철', date: '2026-05-01', body: BODY, lay: 1, ...o});
const NEW = '2027년『모의 새벽 사업』 운영계획';

test('참고 계획서를 고르지 않으면 항목 이름만 쓰고 다른 사업의 값·붙임을 넣지 않는다', () => {
  const sk = B.buildPlanSkeleton(B.buildPatternModel([doc()]), {title: NEW, keepContent: true});
  assert.match(sk.text, /가\. 사 업 명: 2027년『모의 새벽 사업』/); assert.match(sk.text, /나\. 운영일정: \r\n/); assert.doesNotMatch(sk.text, /달빛|40명|2,000|모의부서/);
  assert.equal(sk.namesOnly, true); assert.deepEqual(sk.stale, []); assert.equal(sk.lines.at(-1), '붙임  운영계획서 1부.  끝.');
  assert.match(B.applyPlanValues(sk, {when: '3월 4일'}).text, /운영일정: 3월 4일/, '지시에서 읽은 값은 넣는다');
  assert.match(B.buildPlanSkeleton(B.buildPatternModel([doc()]), {title: '2027년 사업 운영계획', keepContent: true, named: false}).text, /사 업 명: \r\n/, '제목을 적기 전에는 사업명도 비운다');
});
test('참고 계획서를 고르면 사업명은 새 이름으로 바꾸고, 이어받은 지난 값을 항목으로 알린다', () => {
  const sk = B.buildPlanSkeleton(null, {title: NEW, sourceDoc: doc(), keepContent: true});
  assert.match(sk.text, /사 업 명: 2027년『모의 새벽 사업』/); assert.match(sk.text, /총 40명/); assert.deepEqual(sk.stale.map(x => x.label), ['관련 문서번호', '운영일정', '참가인원', '소요예산']);
});
test('항목 이름이 없는 줄의 시각을 쌍점에서 자르지 않는다', () => {
  const f = vm.runInNewContext(read('drafting/plan-draft.js') + ';planFormatBody', {R: B});
  const text = '1. 관련\n  가. 2026. 10. 23. 14:00 개회\n  나. 1부 10:00~12:00\n  다. 장    소:모의 회관\n  1. 2026. 1. 2. 09:30 시작';
  assert.deepEqual(f(text).split('\r\n'), ['1. 관련', '  가. 2026. 10. 23. 14:00 개회', '  나. 1부 10:00~12:00', '  다. 장    소: 모의 회관', '  1. 2026. 1. 2. 09:30 시작']);
  const sk = B.buildPlanSkeleton(null, {title: NEW, sourceDoc: doc({body: '1. 관련\r\n2. 운영\r\n  가. 1부 10:00~12:00\r\n  나. 장소: 모의'}), keepContent: true}); assert.match(sk.text, /가\. 1부 10:00~12:00\r\n  나\. 장소: 모의/);
});
test('○ 세기: 단위 앞과 값이 ○뿐인 칸만 센다', () => {
  assert.equal(B.draftBlankCount('  가. 장    소: ○\n  나. 인    원: ○명\n  다. 예산: ○원\n○ 소제목\n  라. 부기: ○ 모의'), 3);
});

const planWin = ({docs, readDoc}) => {
  const mk = () => ({handlers: {}, addEventListener(k, h) { this.handlers[k] = h; }, querySelector: () => null, focus() {}, value: '', textContent: ''});
  let dlg = null, html = '', closed = 0; const nodes = {}, first = () => (html ? {dataset: {}} : null);
  const ov = {querySelector: q => (q === '.pl-dlg' ? dlg : null), get firstElementChild() { return first(); }, get innerHTML() { return html; }, set innerHTML(v) { html = v; dlg = v ? mk() : null; for (const k of ['#plTitle', '#plBody', '#plSrc', '#plKeep', '#plErr', '#plNo', '#plOk', '#plBodyStats', '#plStale']) nodes[k] = v ? mk() : null; if (v) { nodes['#plBody'].value = (v.match(/id="plBody"[^>]*>([\s\S]*?)<\/textarea>/) || [])[1]; nodes['#plTitle'].value = (v.match(/id="plTitle" value="([^"]*)"/) || [])[1]; } }};
  const ctx = {S: {}, currentKey: 'u', $: q => (q === '#overlay' ? ov : nodes[q] || null), esc: s => String(s ?? ''), closeOverlay() { closed++; ov.innerHTML = ''; }, setTimeout() {}, MutationObserver: class { observe() {} disconnect() {} }, R: B, draftBrk: () => [], draftLay: x => x, draftFilesOn: () => [],
    patLoad: () => ({docs}), patModel: () => B.buildPatternModel(Object.values(docs)), patSaveDoc: d => { docs[d.id] = {...docs[d.id], ...d}; }, readDocPattern: readDoc};
  const p = vm.runInNewContext(read('drafting/plan-draft.js') + ';askPlanDraft', ctx)();
  return {p, nodes, html: () => html, pick: id => { nodes['#plSrc'].value = id; return nodes['#plSrc'].handlers.change(); }, title: v => { nodes['#plTitle'].value = v; nodes['#plTitle'].handlers.input(); }, act: (k, v) => dlg.handlers.click({target: {closest: () => ({dataset: {plAct: k, v}})}})};
};
const tick = () => new Promise(r => setImmediate(r));
test('계획 창: 읽는 동안에는 반영하지 않고, 닫은 창을 되살리지 않는다', async () => {
  let open; const docs = {a: doc({body: '', lay: 0})}, w = planWin({docs, readDoc: () => new Promise(r => { open = r; })}); await tick();
  w.title(NEW); const loading = w.pick('a'); assert.match(w.html(), /id="plOk" disabled/); w.nodes['#plOk'].onclick(); assert.match(w.nodes['#plErr'].textContent, /조회 중/);
  w.nodes['#plNo'].onclick(); assert.equal(await w.p, null); open(doc()); await loading; assert.equal(w.html(), '', '닫은 창을 다시 그리지 않는다'); assert.equal(docs.a.body, BODY, '읽은 문서는 저장해 둔다');
});
test('계획 창: 읽는 사이 다른 계획서를 고르면 늦게 온 문서의 기록물철을 쓰지 않는다', async () => {
  let open; const docs = {a: doc({body: '', lay: 0, binder: ''}), b: doc({id: 'b', title: '2026년『모의 햇빛 사업』 운영계획', binder: '햇빛철', body: BODY.replaceAll('달빛', '햇빛')})};
  const w = planWin({docs, readDoc: () => new Promise(r => { open = r; })}); await tick(); w.title(NEW); const la = w.pick('a'); await w.pick('b'); open(doc()); await la;
  w.nodes['#plOk'].onclick(); const out = await w.p; assert.equal(out.binder, '햇빛철'); assert.match(out.binderBasis, /햇빛/); assert.match(out.basis, /햇빛/); assert.deepEqual([...out.stale], ['관련 문서번호', '운영일정', '참가인원', '소요예산']);
});
test('계획 창: 본문을 조회하지 못하면 이유를 보이고, 그 문서를 바탕으로 썼다고 하지 않는다', async () => {
  const w = planWin({docs: {a: doc({body: '', lay: 0}), c: doc({id: 'c', title: '2026년『모의 구름 사업』 운영계획'})}, readDoc: async () => ({id: 'a', err: '못 읽음'})}); await tick(); w.title(NEW); await w.pick('a');
  assert.match(w.html(), /본문을 조회하지 못해/); assert.doesNotMatch(w.nodes['#plBody'].value, /40명/); w.nodes['#plOk'].onclick(); const out = await w.p; assert.equal(out.basis, ''); assert.match(out.names, /구름/);
});

const review = (settings, body) => {
  const el = (o = {}) => ({value: '', dataset: {}, title: '', on: {}, classList: {add() {}, remove() {}}, addEventListener(k, f) { this.on[k] = f; }, focus() {}, ...o}), inputs = Array.from({length: 5}, () => el()), by = Object.fromEntries(['#rptTitle', '#rptBody', '#rptStatus', '#rptMeta', '#rptCancel', '#rptApply', '#rptRebuild'].map(k => [k, el()])); let btns = [], html = '';
  const dlg = {isConnected: true, parentElement: {dataset: {}}, querySelectorAll: s => (s === '[data-fact]' ? inputs : s === '[data-bud]' ? btns : []), querySelector: s => by[s] || null};
  const ov = {set innerHTML(v) { html = v; btns = [...v.matchAll(/data-bud="(\w+)"/g)].map(m => el({dataset: {bud: m[1]}})); }, querySelector: () => dlg, addEventListener() {}, removeEventListener() {}};
  vm.runInNewContext(read('drafting/result-body.js') + '\n' + read('drafting/result-review.js') + '\nreviewResultDraft', {S: {settings}, $: () => ov, esc: String, R: B, window: {addEventListener() {}}, MutationObserver: class { observe() {} }})({title: '2026년『모의 달빛 사업』 운영계획', docNo: '모의부서-8', body}, {scope: '', sources: [], suggestions: []}, null);
  return {inputs, html, text: () => by['#rptBody'].value, say: () => by['#rptStatus'].textContent, btn: k => btns.find(b => b.dataset.bud === k)};
};
test('결과보고: 확정처럼 적힌 계획 인원·예산은 비워 두고 단추로 적으며, 설정이 plan이면 예전처럼 채운다', () => {
  const x = review({}, BODY); assert.equal(x.inputs[2].value, ''); assert.match(x.html, /placeholder="계획: 총 40명"/); assert.match(x.text(), /참가인원: ○명\n  라\. 소요예산: ○원/); assert.match(x.text(), /운영일정: 2026\. 5\. 6\.\(수\) 14:00/); assert.match(x.say(), /○ 2곳/);
  x.btn('plan3').onclick(); assert.match(x.text(), /소요예산: 금2,000원\(금이천원\)/); assert.equal(x.inputs[3].dataset.fromPlan, '1');
  const p = review({resultPlanValues: 'plan'}, BODY); assert.match(p.text(), /참가인원: 총 40명/); assert.equal(p.btn('plan2'), undefined);
  assert.match(review({}, BODY.replace('금2,000원(금이천원)', '없음.')).text(), /소요예산: 없음\./);
});
test('결과보고: 지운 칸은 계획서 값을 되살리지 않고 ○로 남긴다', () => {
  const x = review({}, BODY); x.inputs[0].value = ''; x.inputs[0].on.input({target: x.inputs[0]}); assert.match(x.text(), /나\. 운영일정: ○\n/); assert.match(x.say(), /○ 3곳/);
});
test('연초 문서까지 닿도록 1년 목록을 1000건으로 읽는다', () => {
  for (const f of ['drafting/draft-engine.js', 'drafting/plan-draft.js']) { assert.match(read(f), /submittedRange\(\{days: 365, size: 1000\}\)/); assert.doesNotMatch(read(f), /size: 400/); }
});
