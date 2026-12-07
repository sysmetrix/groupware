import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {OWNERS_SRC} from './lib/storage.mjs';
async function tools(file, extra = {}) {
  const src = await readFile(new URL('../src/live/wc/' + file, import.meta.url), 'utf8');
  const defs = new Map();
  const mail = await readFile(new URL('../src/live/wc/work/approval-mail.js', import.meta.url), 'utf8');
  vm.runInNewContext(OWNERS_SRC + '\n' + mail + '\n' + src, {chatRegisterTool: x => defs.set(x.name, x), ...extra});
  return defs;
}
test('메일 확인 전 상세 API를 호출하지 않고 본문은 결과 카드에만 담는다', async () => {
  let calls = 0;
  const S = {raw: {data: {mail: {otherUnseen: [], inbox: {records: [{uid: '1', box: 'INBOX', subject: '제목', from: '발신', seen: false, date: '2026-11-14'}], fetched: 1, unseen: 1}}}}, a: {actions: []}};
  const defs = await tools('chat/tools-more.js', {S, GW: {mailDetail: async a => {calls++; assert.equal(a.allowMarkRead, true); assert.equal(a.seen, false); return {text: 'SECRET_MAIL_BODY'};}}, chatModuleOk: () => true, chatLim: () => 8, today: () => '2026-11-14', R: {isNoiseMail: () => false}});
  const r = await defs.get('list_mail').run({});
  assert.equal(calls, 0); assert.doesNotMatch(JSON.stringify(r), /SECRET_MAIL_BODY/);
  const card = r.cards.find(c => c.type === 'confirm'); assert.ok(card); assert.match(card.warn, /읽음/);
  const out = await card.onConfirm(); assert.equal(calls, 1); assert.doesNotMatch(out.text, /SECRET_MAIL_BODY/); assert.match(out.cards[0].text, /SECRET_MAIL_BODY/);
});
test('문서 선택 전에는 본문을 조회하지 않고 모호하거나 불완전한 결과를 차단한다', async () => {
  let calls = 0, result = {found: false, reason: 'ambiguous'};
  const GW = {search: async () => ({groups: {doc: {items: [{docNo: '문서-12', title: '제목'}], total: 1}}}), docPreview: async () => {calls++; return result;}};
  const defs = await tools('chat/tools-read.js', {GW, ymd8: x => x || ''});
  const r = await defs.get('search_documents').run({query: '제목', scope: 'approval'});
  assert.equal(calls, 0); const card = r.cards.find(c => c.type === 'confirm'); assert.ok(card);
  let out = await card.onConfirm(); assert.equal(out.ok, false); assert.match(out.text, /특정/);
  result = {found: false, reason: 'incomplete'}; out = await card.onConfirm(); assert.equal(out.ok, false);
  result = {found: true, text: 'SECRET_DOC_BODY'}; out = await card.onConfirm(); assert.equal(out.ok, true); assert.doesNotMatch(out.text, /SECRET_DOC_BODY/); assert.match(out.cards[0].text, /SECRET_DOC_BODY/);
});
test('메일 본문 확인 카드는 공격적 경고 대신 컴팩트 mail variant를 쓰고 열람 결과에 메타·첨부·액션을 담는다', async () => {
  const S = {raw: {data: {mail: {otherUnseen: [], inbox: {records: [{uid: '42', box: 'INBOX', subject: '11월 시간외근무 확인 요청(~12/7)', from: '이하림', seen: false, attach: true, date: '2026-12-02 10:00'}], fetched: 1, unseen: 1}}}}, a: {actions: []}};
  let focused = null;
  const defs = await tools('chat/tools-more.js', {
    S,
    GW: {mailDetail: async () => ({subject: '11월 시간외근무 확인 요청(~12/7)', from: '이하림', to: '전략실', date: '2026-12-02 10:00', account: 'me@bwyf.or.kr', text: '12/7까지 회신 부탁드립니다. 상세 본문 내용입니다.', files: [{name: '근무표.xlsx', size: 24576}], bigFiles: []})},
    chatModuleOk: () => true, chatLim: () => 8, today: () => '2026-12-02',
    cuSetFocus: x => { focused = x; },
    R: {
      isNoiseMail: () => false,
      mailHighlights: () => ['12/7까지 회신 부탁드립니다.'],
      extractAllDeadlines: () => [{date: '2026-12-07', dday: 5}],
      cuAmounts: () => [{won: 1200000, label: '집행액'}],
      cuReplyNeed: () => ({need: 'yes', reason: '회신 요청 포함'}),
    },
  });
  const r = await defs.get('list_mail').run({});
  const card = r.cards.find(c => c.type === 'confirm');
  assert.equal(card.variant, 'mail');
  assert.equal(card.risk, 'low');
  assert.equal(card.confirmLabel, '본문 보기');
  assert.doesNotMatch(card.confirmLabel, /동의/);

  const out = await card.onConfirm();
  assert.equal(out.ok, true);
  assert.equal(S.mailDet && S.mailDet['42'] && S.mailDet['42'].from, '이하림');
  assert.equal(focused && focused.ref && focused.ref.uid, '42');
  const bodyCard = out.cards[0];
  assert.equal(bodyCard.type, 'mailBody');
  assert.equal(bodyCard.sensitive, true);
  assert.equal(bodyCard.files.length, 1);
  assert.equal(bodyCard.files[0].size, '24KB');
  assert.equal(bodyCard.deadlines[0].date, '2026-12-07');
  assert.equal(bodyCard.amounts[0].won, 1200000);
  assert.equal(bodyCard.replyNeed.need, 'yes');
  assert.deepEqual(bodyCard.highlights, ['12/7까지 회신 부탁드립니다.']);

  const uiSrc = await readFile(new URL('../src/live/wc/chat/ui.js', import.meta.url), 'utf8');
  const ctx = {esc: s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[m])), ic: () => '', HOME_ACTS: {}, root: {addEventListener: () => {}}, setInterval: () => 0};
  vm.runInNewContext(uiSrc, ctx);
  const confirmHtml = ctx.chatCardHtml({...card, id: 'cf1'});
  assert.match(confirmHtml, /ch-var-mail/);
  assert.doesNotMatch(confirmHtml, /ch-btn-danger|ch-risk-high/);
  const mailHtml = ctx.chatCardHtml(bodyCard);
  assert.match(mailHtml, /ch-card-mail/);
  assert.match(mailHtml, /회신 필요/);
  assert.match(mailHtml, /기한 12\/7 \(D-5\)/);
  assert.match(mailHtml, /집행액 1,200,000원/);
  assert.match(mailHtml, /근무표\.xlsx/);
  assert.match(mailHtml, /data-act="dlFile"/);
  assert.match(mailHtml, /data-act="pvFile"/);
  assert.match(mailHtml, /data-act="chatCopyLine"/);
  assert.match(mailHtml, /data-act="chatMailBriefCopy"/);
  assert.match(ctx.chatCardHtml({...bodyCard, text: '이번 주 금요일까지 제출 바랍니다. 감사합니다. 담당자 드림.\n-----Original Message-----\n이전 메일 원문 내용입니다.'}), /이전 메일 인용 펼치기/);
  assert.match(ctx.chatCardHtml({...bodyCard, files: [{name: 'a.pdf', idx: 0}, {name: 'b.xlsx', idx: 1}]}), /data-act="dlAll"/);
  assert.match(mailHtml, /data-act="chatMailCopy"/);
  assert.match(mailHtml, /data-act="chatOpenMailPane"/);
  assert.match(mailHtml, /data-act="chatMailAct"/);
  assert.match(mailHtml, /일정 등록/);
  assert.match(mailHtml, /기안문/);
  assert.match(mailHtml, /data-act="chatMailFind"/);
  assert.match(mailHtml, /data-act="chatMailZoom"/);
  const listCard = r.cards.find(c => c.type === 'list');
  assert.equal(listCard.items[0].act.act, 'chatOpenMailPane');
  const docHtml = ctx.chatCardHtml({type: 'mailBody', kind: 'doc', cid: 'doc:문서-12', subject: '예산 품의', docNo: '문서-12', date: '2026-12-02', text: '품의 본문', amounts: [{won: 500000, label: '예산'}]});
  assert.match(docHtml, /색인 열람/);
  assert.match(docHtml, /예산 500,000원/);
  assert.doesNotMatch(docHtml, /답장 초안/);
  assert.doesNotMatch(docHtml, /일정 등록/);
});
test('확인 결과는 메시지 카드로만 추가되고 AI의 과거 대화에는 메시지 텍스트만 전달한다', async () => {
  const engine = await readFile(new URL('../src/live/wc/chat/engine.js', import.meta.url), 'utf8');
  assert.match(engine, /p\.card\.result = \(r && r\.text\)/);
  assert.match(engine, /chatAddCards\(st, p\.msg,/); // v0.86.0: 확인 결과 카드도 공통 함수로 붙인다(확인 카드는 다시 확인 대기로)
  assert.match(engine, /} else if \(c\) msg\.cards\.push\(c\);/);
  assert.match(engine, /m\.historySafe === true/);
  assert.match(engine, /'직전 답변': recent/);
  assert.doesNotMatch(engine, /'직전 답변':[^\n]*\.cards/);
  assert.doesNotMatch(engine, /text: res\.llm !== undefined \? res\.llm : res\.text, data: res\.data/);
  assert.match(engine, /CHAT_LLM_SUMMARY/);
});
