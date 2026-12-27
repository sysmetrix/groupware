// 메일 창의 기능 줄: 수집기의 쓰기 경계(되돌릴 수 있는 것만, 누른 때에만)와 원래 메일 창 주소, 화면의 버튼 구성.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const ORIGIN = 'https://gw.bwyf.or.kr', plain = x => JSON.parse(JSON.stringify(x));
const ME = {ucUserInfo: {empSeq: '1', groupSeq: 'g', compSeq: 'c', bizSeq: 'b', deptSeq: 'd', loginId: 'u', empName: '홍길동', emailAdd: 'me', emailDomain: 'example.or.kr'}};
function collector({active = true, reply = {}} = {}) {
  const calls = [];
  const client = {call() {}, post: (p, body) => {
    calls.push({p, body});
    const r = reply[p];
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve(r instanceof ArrayBuffer ? r : {resultCode: 0, resultData: r === undefined ? {} : r});
  }};
  const req = () => ({A: client});
  req.m = {42: function signer() { return 'wehago-sign getTransactionId'; }};
  const window = {webpackChunkklago_ui_gw: {push: ([, , cb]) => cb(req)}};
  const box = {window, location: {origin: ORIGIN}, navigator: {userActivation: {isActive: active}}, sessionStorage: {getItem: () => JSON.stringify(ME)}, performance: {now: () => 0}, Intl, Date, JSON, Promise, setTimeout, clearTimeout, URL, encodeURIComponent, ArrayBuffer, Uint8Array, Blob, TextDecoder};
  vm.runInNewContext(read('collector.browser.js'), box);
  return {api: window.BWYFGW, calls};
}
const BOXES = {'/mail/mail000A01': {mailboxList: [{mboxSeq: 571, name: 'INBOX'}, {mboxSeq: 574, name: 'SENT'}, {mboxSeq: 580, name: 'TRASH'}, {mboxSeq: '7324', name: '외부'}]}};

test('읽음·안읽음·중요: 그룹웨어 메일 화면과 같은 요청을 한 번 보낸다', async () => {
  const {api, calls} = collector();
  await api.mailMark({uid: '7', op: 'unseen', box: 'INBOX'});
  await api.mailMark({uid: '7', op: 'seen'});
  await api.mailMark({uid: '7', op: 'flag'});
  assert.deepEqual(plain(calls), [
    {p: '/mail/mail002A15', body: {mbox: 'INBOX', uids: '7', type: 'unseen'}},
    {p: '/mail/mail002A15', body: {mbox: 'INBOX', uids: '7', type: 'seen'}},
    {p: '/mail/mail002A20', body: {uid: '7', flagged: '1'}}]);
});
test('메일 쓰기는 사람이 누른 때에만, 숫자 번호 하나에만 보낸다', async () => {
  const off = collector({active: false});
  await assert.rejects(off.api.mailMark({uid: '7', op: 'seen'}), /직접 누른/);
  const on = collector();
  for (const uid of ['7,8', '', 'x']) await assert.rejects(on.api.mailMark({uid, op: 'seen'}), /번호/);
  await assert.rejects(on.api.mailMark({uid: '7', op: 'delete'}), /알 수 없는/);
  assert.equal(off.calls.length + on.calls.length, 0);
});
test('여러 통은 쉼표로 이어 한 번에 보내고, 하나라도 번호가 이상하거나 100통이 넘으면 보내지 않는다', async () => {
  const {api, calls} = collector();
  await api.mailMark({uids: ['7', '8', '7'], op: 'unseen', box: 'INBOX'});
  assert.deepEqual(plain(calls), [{p: '/mail/mail002A15', body: {mbox: 'INBOX', uids: '7,8', type: 'unseen'}}]);
  await assert.rejects(api.mailMark({uids: ['7', '8,9'], op: 'seen'}), /번호/); await assert.rejects(api.mailMark({uids: [], op: 'seen'}), /번호/);
  await assert.rejects(api.mailMark({uids: Array.from({length: 101}, (_, i) => String(i + 1)), op: 'seen'}), /100통/);
  assert.equal(calls.length, 1);
});
test('이동: 있는 메일함으로만 옮기고 휴지통·보낸메일함은 거절한다', async () => {
  const {api, calls} = collector({reply: BOXES});
  assert.equal((await api.mailMark({uid: '7', op: 'move', seq: '7324'})).to, '외부');
  assert.deepEqual(plain(calls.at(-1)), {p: '/mail/mail002A08', body: {uids: '7', targetbox: '', targetSeq: '7324'}});
  for (const seq of ['580', '574', '999', '']) await assert.rejects(api.mailMark({uid: '7', op: 'move', seq}), /옮길 수 없는/);
  assert.equal(calls.filter(c => c.p === '/mail/mail002A08').length, 1);
});
test('통신이 끊겨 결과를 모르면 되풀이하지 않고 모른다고 알린다', async () => {
  const {api, calls} = collector({reply: {'/mail/mail002A15': new TypeError('Failed to fetch')}});
  await assert.rejects(api.mailMark({uid: '7', op: 'unseen'}), e => e.code === 'UNKNOWN');
  assert.equal(calls.length, 1);
});
test('메일 저장은 압축 파일만 받고, 오류 응답을 파일로 넘기지 않는다', async () => {
  const zip = new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]).buffer, bad = Uint8Array.from(Buffer.from('{"resultCode":-1}')).buffer;
  assert.equal((await collector({reply: {'/mail/mail002A11': zip}}).api.mailFile({uid: '7'})).size, 6);
  await assert.rejects(collector({reply: {'/mail/mail002A11': bad}}).api.mailFile({uid: '7'}), /받지 못했/);
});
test('원문 주소: 모든 버튼이 있는 메일 창(UDAP006)을 쓰고, 번호가 없으면 응답의 주소를 그대로 둔다', async () => {
  const mail = more => ({'/mail/mail002A01': {mime: {body: {html: ''}, fileList: []}, decodeMime: {subject: '가', from: '김하나 &lt;kim@example.org&gt;', email: 'me@example.or.kr', url: '/#/popup?callComp=UDAP007&muid=enc'}, ...more}});
  const a = await collector({reply: mail({muid: '7', mboxSeq: '571', mboxName: 'INBOX', flagged: '1'})}).api.mailDetail({uid: '7', seen: true});
  const q = new URLSearchParams(a.readUrl.split('?')[1]);
  assert.deepEqual(['callComp', 'muid', 'boxName', 'mboxSeq', 'inOutCheck', 'rejectFromEmail'].map(k => q.get(k)), ['UDAP006', '7', 'INBOX', '571', '1', 'kim@example.org']);
  assert.equal(a.flagged, true); assert.equal(a.box, 'INBOX');
  const b = await collector({reply: mail({})}).api.mailDetail({uid: '7', seen: true});
  assert.match(b.readUrl, /UDAP007/);
});

function tools(over = {}) {
  const S = {sel: {type: 'mail', uid: '2'}, view: 'mail', raw: {data: {mail: {boxes: [{seq: 571, name: 'INBOX'}, {seq: 580, name: 'TRASH'}, {seq: 7324, name: '외부'}]}}}, ...over};
  const rows = ['1', '2', '3'].map(uid => ({dataset: {act: 'selMail', box: 'INBOX', uid}}));
  const ctx = {S, HOME_ACTS: {}, ic: () => '', esc: s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])), $: q => (q === '#main' ? {querySelectorAll: () => rows} : null)};
  vm.runInNewContext(read('wc/work/mail-tools.js') + '\nObject.assign(globalThis, {mailToolsHtml, mailMoveMenuHtml, mailNavAt, MAIL_NAV});', ctx);
  return {S, ctx, rows};
}
const FULL = {readUrl: ORIGIN + '/#/popup?callComp=UDAP006&muid=2', box: 'INBOX'};
const names = html => [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(m => m[1]);

test('메일 창에 그룹웨어 원래 버튼이 모두 있다', () => {
  const html = tools().ctx.mailToolsHtml({uid: '2', seen: true}, FULL);
  assert.deepEqual(names(html), ['읽음', '안읽음', '삭제', '스팸신고', '수신차단', '이동', '중요', '인쇄', 'PC에 저장', '내보내기', '주고받은메일', '부가기능', '이전', '다음', '목록']);
  assert.match(html, /data-v="seen" disabled/); assert.doesNotMatch(html, /data-v="unseen" disabled/);
});
test('원래 메일 창 주소가 없으면 그 창에서 하는 버튼은 까닭을 적고 누를 수 없게 한다', () => {
  const html = tools().ctx.mailToolsHtml({uid: '2', seen: true}, {readUrl: ''});
  assert.equal((html.match(/data-act="mailOrig"[^>]* disabled/g) || []).length, 5);
  assert.match(html, /받은메일함에서 처리하세요/);
});
test("'안 읽음'만 볼 때 열어 본 메일이 목록에서 빠져도 이전·다음 차례를 지킨다", () => {
  const t = tools(); assert.equal(t.ctx.mailNavAt('2').next.uid, '3');
  t.rows.splice(1, 1); assert.equal(t.ctx.mailNavAt('2').prev.uid, '1');
  t.ctx.MAIL_NAV.keep = true; t.S.sel = {type: 'mail', uid: '3'}; assert.equal(t.ctx.mailNavAt('3').prev.uid, '2');
  t.S.sel = {type: 'mail', uid: '3'}; assert.equal(t.ctx.mailNavAt('3').prev.uid, '1', '목록에서 새로 고르면 그때 목록을 쓴다');
});
test('이동 메뉴에는 지금 메일함과 휴지통이 없다', () => {
  const html = tools().ctx.mailMoveMenuHtml('', {dataset: {uid: '2', box: 'INBOX'}});
  assert.match(html, /외부/); assert.doesNotMatch(html, /TRASH|받은메일함/);
});
test('삭제·스팸신고·수신차단은 비서가 보내지 않고 원래 창의 버튼만 누른다', () => {
  assert.doesNotMatch(read('collector.browser.js') + read('wc/work/mail-tools.js'), /mail002A0[569]|mail002A23|mail002A40/);
});
test('안읽음 응답을 기다리는 사이 그 메일을 다시 열었으면 지금 연 창을 기준으로 안 읽음을 지킨다', async () => {
  const t = tools(); let done;
  const c = {}; t.S.mailDet = {2: c};
  Object.assign(t.ctx, {currentKey: 'U', GW: {mailMark: () => new Promise(r => { done = r; })}, findMail: () => null, paneMailRef: () => ({uid: t.S.sel.uid}), renderMain() {}, renderPane() {}, toast() {}});
  const p = t.ctx.HOME_ACTS.mailSeen({dataset: {uid: '2', box: 'INBOX'}}, 'unseen');
  t.S.sel = {type: 'mail', uid: '3'}; t.S.sel = {type: 'mail', uid: '2'};
  done({ok: true}); await p;
  assert.equal(c.unreadSel, t.S.sel);
});
test('원래 창을 닫고 다시 열면 앞서 누른 삭제가 새 창의 버튼을 누르지 않는다', async () => {
  const t = tools(); let clicks = 0;
  const frame = () => ({isConnected: true, contentDocument: {querySelectorAll: () => [{textContent: '삭제', getClientRects: () => [1], click: () => { clicks++; }}]}});
  let now = frame(), resume; t.S.pane = {url: ''}; t.S.mailDet = {2: FULL};
  Object.assign(t.ctx, {$: () => now, wait: () => new Promise(r => { resume = r; }), openUrl: u => { t.S.pane.url = u; return true; }, toast() {}});
  const p = t.ctx.HOME_ACTS.mailOrig({dataset: {uid: '2'}}, 'del');
  now.isConnected = false; now = frame(); resume(); await p; assert.equal(clicks, 0);
  const q = t.ctx.HOME_ACTS.mailOrig({dataset: {uid: '2'}}, 'del'); resume(); await q; assert.equal(clicks, 1);
});
