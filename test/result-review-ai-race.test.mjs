import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../src/live/wc/drafting/result-review.js', import.meta.url), 'utf8');
const draft = '참여자 30명이 활동을 마쳤습니다.';

function startDraft() {
  const inputs = ['12월 18일', '교육실', '30명', '10만 원', '기존 성과'].map(value => ({
    value, dataset: {}, classList: {add() {}, remove() {}},
    addEventListener(_name, listener) { this.oninput = listener; },
  }));
  const aiBox = {
    innerHTML: '<button id="rptAiGo"></button>',
    querySelector(selector) {
      if (!this.innerHTML.includes(`id="${selector.slice(1)}"`)) return null;
      return this[selector] ??= {remove() {}};
    },
  };
  const fields = {
    '#rptAi': aiBox, '#rptTitle': {focus() {}}, '#rptBody': {}, '#rptStatus': {},
    '#rptRebuild': {}, '#rptMeta': {}, '#rptCancel': {}, '#rptApply': {},
  };
  const dlg = {
    isConnected: true,
    querySelector: selector => fields[selector],
    querySelectorAll: selector => selector === '[data-fact]' ? inputs : [],
  };
  const ov = {querySelector: () => dlg, addEventListener() {}};
  const response = Promise.withResolvers();
  const run = vm.runInNewContext(src + '\nreviewResultDraft', {
    S: {}, $: () => ov, esc: value => value,
    R: {planToResultTitle: () => '결과보고'},
    resultReviewedBody: (_plan, values) => ({text: values.join(' / ')}),
    aiReady: () => true,
    teamDraftResult: (_title, facts) => {
      assert.deepEqual(Array.from(facts, pair => pair[1]), ['12월 18일', '교육실', '30명', '10만 원', '기존 성과']);
      return response.promise;
    },
    window: {addEventListener() {}},
    MutationObserver: class { observe() {} },
  });
  run({title: '운영계획'}, {scope: ''}, null);
  aiBox.querySelector('#rptAiGo').onclick();
  const pending = aiBox.querySelector('#rptAiSend').onclick();
  return {
    aiBox, inputs, body: fields['#rptBody'],
    async finish() {
      response.resolve({ok: true, text: draft});
      await pending;
    },
    edit(index, value) {
      const input = inputs[index];
      input.value = value;
      input.oninput({target: input});
    },
  };
}

test('AI 응답을 기다리며 참여 인원을 바꾸면 수동 반영만 제공한다', async () => {
  const review = startDraft();
  review.edit(2, '40명');
  await review.finish();

  assert.equal(review.inputs[4].value, '기존 성과');
  assert.match(review.body.value, /40명.*기존 성과/);
  assert.match(review.aiBox.innerHTML, /입력한 실적이 변경되어 자동으로 넣지 않았습니다\. 다시 만들거나 확인 후 넣으세요/);
  assert.match(review.aiBox.innerHTML, /<pre class="rpt-ai-pre">참여자 30명이 활동을 마쳤습니다\.<\/pre>/);
  const put = review.aiBox.querySelector('#rptAiPut');
  assert.ok(put);
  put.onclick();
  assert.equal(review.inputs[4].value, draft);
  assert.ok(review.body.value.endsWith(draft));
});

test('AI 응답을 기다리며 실적을 바꾸지 않으면 자동 반영한다', async () => {
  const review = startDraft();
  await review.finish();

  assert.equal(review.inputs[4].value, draft);
  assert.ok(review.body.value.endsWith(draft));
  assert.equal(review.aiBox.querySelector('#rptAiPut'), null);
});

test('AI 응답을 기다리며 성과 칸만 바꾸면 직접 입력한 성과를 보존한다', async () => {
  const review = startDraft();
  review.edit(4, '직접 고친 성과');
  await review.finish();

  assert.equal(review.inputs[4].value, '직접 고친 성과');
  assert.ok(review.body.value.endsWith('직접 고친 성과'));
  assert.ok(review.aiBox.querySelector('#rptAiPut'));
});
