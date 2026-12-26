import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as R from '../src/live/todo-plan.mjs';

test('홈 D-day: 기존 카드와 늦게 그린 카드에서 연결 정보만 숨긴다', () => {
  const src = readFileSync('src/live/wc/core/lifecycle.js', 'utf8');
  const code = src.slice(src.indexOf('function ddayLinks'), src.indexOf('let flowLast'));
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

test('홈 D-day: 연결·메모 주소를 한 번씩만 모으고 허용한 주소만 연다', async () => {
  const src = readFileSync('src/live/wc/core/lifecycle.js', 'utf8'), views = readFileSync('src/live/wc/core/views.js', 'utf8');
  const code = src.slice(src.indexOf('function ddayLinks'), src.indexOf('  // 카드의 연결 정보 글자와'));
  const flow = views.slice(views.indexOf('function flowSource('), views.indexOf('async function flowPrepare'));
  const origin = 'https://gw.example', doc = id => origin + '/#/popup?MicroModuleCode=ea&diKeyCode=' + id + '&callComp=UCAP001';
  const opened = [], mails = [], S = {open: true, view: 'mail'};
  const ddayLinks = new Function('R', 'location', 'window', 'S', 'open', 'openItem', flow + code + '; return ddayLinks;')(
    R, {origin}, {open: (...a) => opened.push(a)}, S, () => {}, x => mails.push(x));
  const links = ddayLinks({ln: [
    {t: 'doc', k: 'u:1', no: '예시-1', ti: '[계획서] 예시 사업'},
    {t: 'doc', k: 'u:2', u: 'https://evil.example/#/popup?diKeyCode=2&callComp=UCAP001'},
    {t: 'doc', k: 'x', u: 'javascript:alert(1)'},
    {t: 'mail', k: 'mail:INBOX:7', uid: '7', mb: 'INBOX', ti: '예시 메일'},
    {t: 'mail', k: 'mail:INBOX:x', uid: 'x'}, null,
  ]}, '계획서: 예시-1 ' + doc(1) + '\n결과보고: 예시-3 ' + doc(3) + '\n참고 https://www.example.org/a?b=1');
  assert.deepEqual(links.map(x => x.type), ['doc', 'mail', 'doc', 'web'], '같은 문서는 한 번, 다른 사이트의 결재 주소와 javascript: 는 뺀다');
  assert.deepEqual(links.map(x => x.info().kind), ['계획서', '메일', '결과보고', '웹']);
  for (const x of links) await x.run();
  assert.deepEqual(opened.map(a => a[0]), [doc(1), doc(3), 'https://www.example.org/a?b=1']);
  assert.ok(opened.every(a => a[1] === '_blank' && a[2] === 'noopener,noreferrer'));
  assert.deepEqual(mails.map(m => m.ref), [{box: 'INBOX', uid: '7'}]);
});
