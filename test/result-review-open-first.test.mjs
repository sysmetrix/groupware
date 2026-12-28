import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 계획서가 이미 연결돼 있으면 검토 창을 먼저 열고, 본문 읽기와 실적 자료 찾기는 창 안에서 이어 채운다.
const read = p => readFileSync(new URL('../src/live/wc/drafting/' + p, import.meta.url), 'utf8');
const defer = () => { let done; const promise = new Promise(r => { done = r; }); return {promise, done}; };
const tick = () => new Promise(r => setImmediate(r));

function setup() {
  const item = () => ({querySelectorAll: () => [], insertAdjacentHTML() {}});
  const inputs = Array.from({length: 5}, () => { const box = item(); return {value: '', dataset: {}, classList: {add() {}, remove() {}}, addEventListener() {}, closest: () => box}; });
  const els = {'#rptTitle': {value: '결과보고', focus() {}}, '#rptBody': {value: ''}, '#rptStatus': {textContent: ''}, '#rptMeta': {checked: false}, '#rptCancel': {}, '#rptApply': {}, '#rptRebuild': {}, '#rptFrom': {textContent: ''}, '#rptEvid': {innerHTML: ''}};
  const dlg = {isConnected: true, parentElement: {}, querySelectorAll: s => (s === '[data-fact]' ? inputs : []), querySelector: s => els[s]};
  const ov = {innerHTML: '', querySelector: () => dlg, addEventListener() {}, removeEventListener() {}};
  const ctx = {S: {}, $: () => ov, esc: String, confirm: () => false, window: {addEventListener() {}, removeEventListener() {}},
    MutationObserver: class { observe() {} disconnect() {} }, closeOverlay() { dlg.isConnected = false; },
    R: {planToResultTitle: () => '결과보고', planFacts: b => (b ? ['1월', '강당', '10명', '', ''] : []), moneyKo: n => n + '원'},
    resultReviewedBody: (p, facts) => ({text: '본문 ' + (p.body || '') + ' ' + facts[0]})};
  return {ctx, ov, els, inputs, run: vm.runInNewContext(read('result-review.js') + '\nreviewResultDraft', ctx)};
}

test('창이 먼저 열리고, 계획서를 읽는 동안에는 반영하지 않으며, 늦게 온 본문과 자료를 채운다', async () => {
  const {ov, els, inputs, run} = setup(), plan = defer(), found = defer();
  let result = 'open';
  run({title: '사업 계획', docNo: '실-1'}, {sources: [], suggestions: [], scope: '', later: {plan: plan.promise, evidence: found.promise}}, undefined).then(v => { result = v; });
  assert.match(ov.innerHTML, /aria-label="결과보고 검토"/);
  assert.match(ov.innerHTML, /찾는 중/);
  assert.match(ov.innerHTML, /계획서 본문을 읽는 중/);
  els['#rptApply'].onclick();
  await tick();
  assert.equal(result, 'open');
  assert.match(els['#rptStatus'].textContent, /읽는 중/);
  assert.equal(els['#rptBody'].readOnly, true);
  inputs[0].dataset.typed = '1'; // 사용자가 적었다가 비운 칸

  plan.done({plan: {title: '사업 계획', docNo: '실-1', body: '계획본문'}, template: null});
  await tick();
  assert.equal(inputs[0].value, '', '사용자가 비운 칸은 다시 채우지 않는다');
  assert.equal(inputs[1].value, '강당');
  assert.equal(els['#rptBody'].readOnly, false);
  assert.equal(inputs[2].value, '', '인원은 계획서 값을 미리 넣지 않는다');
  assert.match(els['#rptBody'].value, /계획본문/);

  inputs[1].value = '직접 적은 장소';
  found.done({sources: [{kind: '선택한 계획서'}, {title: '중간보고', kind: '내 결재문서'}], suggestions: [], scope: '확인'});
  await tick();
  assert.match(els['#rptEvid'].innerHTML, /연결 자료 1건/);
  assert.match(els['#rptEvid'].innerHTML, /중간보고/);
  assert.equal(inputs[1].value, '직접 적은 장소');

  els['#rptApply'].onclick();
  await tick();
  assert.equal(result.title, '결과보고');
});

test('연결한 계획서로 시작할 때 검색을 기다리는 빈 창을 띄우지 않는다', () => {
  const engine = read('draft-engine.js');
  assert.doesNotMatch(engine, /관련 자료 조회">/);
  assert.doesNotMatch(engine, /await resultEvidence\(/);
});
