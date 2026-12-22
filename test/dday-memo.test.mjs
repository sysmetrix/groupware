import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as R from '../src/live/todo-plan.mjs';

test('홈 D-day: 기존 카드와 늦게 그린 카드에서 연결 정보만 숨긴다', () => {
  const src = readFileSync('src/live/wc/core/lifecycle.js', 'utf8');
  const code = src.slice(src.indexOf('function cleanDdayMemos'), src.indexOf('function destroy()'));
  const block = '— GW 비서 정보(이 아래는 고치지 마세요) —\n⟦gwb:{"ln":[["d","u:1","예시-1","문서"]],"v":1}⟧';
  const cards = ['확인\n\n' + block + '\n추가', block, '일반  ', '⟦gwb:{bad}⟧'].map(textContent => ({textContent}));
  let update;
  class Observer { constructor(fn) { update = fn; } observe() {} }
  const document = {querySelectorAll(selector) {
    assert.equal(selector, '.dDayList .ddayBox.type-kiss dl > dd:last-child');
    return cards;
  }};
  new Function('document', 'MutationObserver', 'R', code)(document, Observer, R);
  assert.deepEqual(cards.map(c => c.textContent), ['확인\n추가', '', '일반  ', '⟦gwb:{bad}⟧']);
  cards.push({textContent: '신규' + block});
  update([{type: 'childList', addedNodes: [cards.at(-1)]}]);
  assert.equal(cards.at(-1).textContent, '신규');
  cards[0].textContent = '변경' + block;
  update([{type: 'characterData', target: {data: cards[0].textContent}}]);
  assert.equal(cards[0].textContent, '변경');
});
