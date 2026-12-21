import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as R from '../src/live/chat-understand.mjs';

function pick(relPath, head) {
  const source = readFileSync(new URL(`../src/live/wc/${relPath}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const start = source.indexOf(`\n  ${head}`);
  assert.ok(start >= 0, `${relPath}: ${head}`);
  const end = head.startsWith('const ') ? source.indexOf('\n', start + 1) : source.indexOf('\n  }\n', start) + 4;
  return source.slice(start + 1, end);
}

const mail = {title: '협조 요청', ref: {box: 'INBOX', uid: '12'}};
const chatParts = [
  pick('chat/understand.js', 'const cuCut ='),
  pick('chat/understand.js', 'async function cuMailDraftFor('),
  pick('chat/understand.js', 'async function cuReplyDraft('),
];
const composePart = pick('work/mail-compose.js', 'async function autoFillMail(');
const askConfirmPart = pick('core/overlays.js', 'function askConfirm(');

function chatEnv({aiReply = '보내주신 자료를 확인했습니다.\n내일 오전 중 회신드리겠습니다.', aiFails = false, confirmResult = true} = {}) {
  const confirms = [], replies = [], copied = [];
  const api = vm.runInNewContext(chatParts.join('\n') + '\n;({cuMailDraftFor, cuReplyDraft})', {
    R,
    cuLoad: async () => ({det: {subject: '협조 요청', text: '요청 본문입니다.'}}),
    cuBodyText: det => det.text,
    cuAiOk: () => true,
    cuMode: () => 'always',
    cuFocus: () => ({uid: mail.ref.uid, ai: {asks: [{what: '자료 회신'}]}}),
    cuSetFocus() {},
    cuGeminiText: async () => {
      if (aiFails) throw new Error('AI 일시 오류');
      return aiReply;
    },
    cuAiErr: e => e.message,
    logError() {},
    confirmAct: async (anchor, title, message, okLabel) => {
      confirms.push({anchor, title, message, okLabel});
      return confirmResult;
    },
    cmdMailReplyTo: async (...args) => {
      replies.push(args);
      return 'filled';
    },
    copyText: text => copied.push(text),
  });
  return {api, confirms, replies, copied};
}

function composeEnv({draft, confirmResult = true, onConfirm = null, mailRef = {box: 'INBOX', uid: '12', subject: '협조 요청'}, withToast = true} = {}) {
  const confirms = [], runs = [], copied = [], toasts = [];
  const S = {pane: {fillBusy: false, url: 'https://gw.example/mail/read?uid=12'}};
  let currentMail = mailRef;
  const ctx = {
    R,
    S,
    paneMailRef: () => currentMail,
    isMailCompose: () => false,
    cuMailDraftFor: async () => draft,
    confirmAct: async (anchor, title, message, okLabel) => {
      confirms.push({anchor, title, message, okLabel});
      if (onConfirm) onConfirm({S, setMail: next => { currentMail = next; }});
      return confirmResult;
    },
    autoFillMailRun: async (templateType, custom, note) => {
      runs.push({templateType, custom, note});
      return true;
    },
    copyText: text => copied.push(text),
  };
  if (withToast) ctx.toast = msg => toasts.push(msg);
  const api = vm.runInNewContext(composePart + '\n;({autoFillMail})', ctx);
  return {api, S, confirms, runs, copied, toasts};
}

test('채팅 경로: AI 초안 확인에서 취소하면 편집기에 넣지 않고 복사·안내·초안 카드를 돌려준다', async () => {
  const {api, confirms, replies, copied} = chatEnv({confirmResult: false});
  const res = await api.cuReplyDraft(mail, '답장 써줘', '내일 오전 회신');
  assert.equal(confirms.length, 1);
  assert.equal(confirms[0].title, 'AI 초안 확인');
  assert.equal(confirms[0].okLabel, '답장 창에 넣기');
  assert.equal(confirms[0].message, '보내주신 자료를 확인했습니다.\n내일 오전 중 회신드리겠습니다.');
  assert.equal(replies.length, 0);
  assert.deepEqual(copied, ['보내주신 자료를 확인했습니다.\n내일 오전 중 회신드리겠습니다.']);
  assert.equal(res.ok, false);
  assert.equal(res.text, '초안을 넣지 않았습니다. 초안은 복사해 두었습니다.');
  assert.equal(res.cards[0].sensitive, true);
  assert.match(res.cards[0].text, /근거: 메일 「협조 요청」 본문\(가림 처리\) · 말씀하신 요점 · 메일에서 정리한 요청 1건$/);
});

test('채팅 경로: AI 초안 확인에서 승인하면 답장 창에 넣는다', async () => {
  const {api, confirms, replies, copied} = chatEnv({confirmResult: true});
  const res = await api.cuReplyDraft(mail, '답장 써줘', '');
  assert.equal(confirms.length, 1);
  assert.equal(confirms[0].title, 'AI 초안 확인');
  assert.equal(confirms[0].okLabel, '답장 창에 넣기');
  assert.equal(replies.length, 1);
  assert.equal(replies[0][5], 'ai');
  assert.equal(copied.length, 0);
  assert.equal(res.ok, true);
});

test('채팅 경로: 기본 문안(via !== ai)은 확인 창 없이 바로 넣는다', async () => {
  const {api, confirms, replies} = chatEnv({aiFails: true, confirmResult: false});
  const res = await api.cuReplyDraft(mail, '답장 써줘', '');
  assert.equal(confirms.length, 0);
  assert.equal(replies.length, 1);
  assert.equal(replies[0][5], 'plain');
  assert.equal(res.ok, true);
});

test('채팅 경로: 1,200자를 넘는 AI 초안은 미리보기에서 처음 1,200자와 말줄임표만 보이고 취소 시 전체를 복사한다', async () => {
  const longLines = Array.from({length: 5}, (_, i) => `${i}:` + '가'.repeat(298));
  const full = longLines.join('\n');
  assert.ok(full.length > 1200);
  const {api, confirms, replies, copied} = chatEnv({aiReply: full, confirmResult: false});
  await api.cuReplyDraft(mail, '답장 써줘', '');
  assert.equal(confirms.length, 1);
  assert.equal(confirms[0].message, full.slice(0, 1200) + '…');
  assert.equal(replies.length, 0);
  assert.deepEqual(copied, [full]);
});

test('메일 화면 경로: AI 초안 확인에서 취소하면 편집기에 넣지 않고 복사·안내한다', async () => {
  const anchor = {id: 'btn-ai'};
  const lines = ['확인했습니다.', '오후에 회신드리겠습니다.'];
  const {api, S, confirms, runs, copied, toasts} = composeEnv({
    draft: {via: 'ai', lines, note: ''},
    confirmResult: false,
  });
  const ok = await api.autoFillMail('ai', null, anchor);
  assert.equal(ok, false);
  assert.equal(S.pane.fillBusy, false);
  assert.equal(confirms.length, 1);
  assert.equal(confirms[0].anchor, anchor);
  assert.equal(confirms[0].title, 'AI 초안 확인');
  assert.equal(confirms[0].message, lines.join('\n'));
  assert.equal(confirms[0].okLabel, '답장 창에 넣기');
  assert.equal(runs.length, 0);
  assert.deepEqual(copied, [lines.join('\n')]);
  assert.ok(toasts.includes('초안을 넣지 않았습니다. 초안은 복사해 두었습니다.'));
});

test('메일 화면 경로: AI 초안 확인에서 승인하면 편집기에 넣는다', async () => {
  const lines = ['확인했습니다.'];
  const {api, confirms, runs, copied} = composeEnv({
    draft: {via: 'ai', lines, note: ''},
    confirmResult: true,
  });
  const ok = await api.autoFillMail('ai', null, null);
  assert.equal(ok, true);
  assert.equal(confirms.length, 1);
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0], {templateType: 'custom', custom: lines, note: ''});
  assert.equal(copied.length, 0);
});

test('메일 화면 경로: 기본 문안(via !== ai)은 확인 창 없이 바로 넣는다', async () => {
  const lines = ['기본 문안입니다.'];
  const {api, confirms, runs} = composeEnv({
    draft: {via: 'plain', lines, note: '기본 문안'},
    confirmResult: false,
  });
  const ok = await api.autoFillMail('ai', null, null);
  assert.equal(ok, true);
  assert.equal(confirms.length, 0);
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0], {templateType: 'custom', custom: lines, note: '기본 문안'});
});

test('메일 화면 경로: 1,200자를 넘는 AI 초안은 미리보기에서 처음 1,200자와 말줄임표만 보이고 취소 시 전체를 복사한다', async () => {
  const lines = Array.from({length: 4}, () => '나'.repeat(350));
  const full = lines.join('\n');
  assert.ok(full.length > 1200);
  const {api, confirms, runs, copied} = composeEnv({
    draft: {via: 'ai', lines, note: ''},
    confirmResult: false,
  });
  const ok = await api.autoFillMail('ai', null, null);
  assert.equal(ok, false);
  assert.equal(confirms.length, 1);
  assert.equal(confirms[0].message, full.slice(0, 1200) + '…');
  assert.equal(runs.length, 0);
  assert.deepEqual(copied, [full]);
});

test('메일 화면 경로: 확인 창이 떠 있는 동안 다른 메일로 바뀌면 승인해도 편집기에 넣지 않고 복사·안내한다', async () => {
  const lines = ['이전 메일의 AI 초안입니다.'];
  const {api, S, confirms, runs, copied, toasts} = composeEnv({
    draft: {via: 'ai', lines, note: ''},
    confirmResult: true,
    onConfirm: ({setMail}) => {
      setMail({box: 'INBOX', uid: '99', subject: '다른 메일'});
    },
  });
  const ok = await api.autoFillMail('ai', null, null);
  assert.equal(ok, false);
  assert.equal(S.pane.fillBusy, false);
  assert.equal(confirms.length, 1);
  assert.equal(runs.length, 0);
  assert.deepEqual(copied, [lines.join('\n')]);
  assert.ok(toasts.includes('화면이 바뀌어 초안을 넣지 않았습니다. 초안은 복사해 두었습니다.'));
});

test('메일 화면 경로: 확인 창이 떠 있는 동안 처리 창 URL이 바뀌면 승인해도 편집기에 넣지 않고 복사·안내한다', async () => {
  const lines = ['이전 화면의 AI 초안입니다.'];
  const {api, S, confirms, runs, copied, toasts} = composeEnv({
    draft: {via: 'ai', lines, note: ''},
    confirmResult: true,
    onConfirm: ({S: state}) => {
      state.pane.url = 'https://gw.example/mail/read?uid=99';
    },
  });
  const ok = await api.autoFillMail('ai', null, null);
  assert.equal(ok, false);
  assert.equal(S.pane.fillBusy, false);
  assert.equal(confirms.length, 1);
  assert.equal(runs.length, 0);
  assert.deepEqual(copied, [lines.join('\n')]);
  assert.ok(toasts.includes('화면이 바뀌어 초안을 넣지 않았습니다. 초안은 복사해 두었습니다.'));
});

test('메일 화면 경로: toast가 없는 격리 환경에서도 취소 분기가 예외 없이 복사하고 종료한다', async () => {
  const lines = ['확인했습니다.'];
  const {api, S, confirms, runs, copied} = composeEnv({
    draft: {via: 'ai', lines, note: ''},
    confirmResult: false,
    withToast: false,
  });
  const ok = await api.autoFillMail('ai', null, null);
  assert.equal(ok, false);
  assert.equal(S.pane.fillBusy, false);
  assert.equal(confirms.length, 1);
  assert.equal(runs.length, 0);
  assert.deepEqual(copied, [lines.join('\n')]);
});

test('askConfirm은 초안 본문의 HTML 특수문자를 이스케이프해 표시한다', async () => {
  const ov = {innerHTML: '', querySelector: () => ({})};
  const listeners = {};
  const api = vm.runInNewContext(askConfirmPart + '\n;({askConfirm})', {
    S: {},
    $: sel => sel === '#overlay' ? ov : ({addEventListener: (_e, fn) => { listeners[sel] = fn; }, focus() {}}),
    esc: s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])),
    MutationObserver: class { observe() {} disconnect() {} },
    closeOverlay() {},
    setTimeout() {},
  });
  const p = api.askConfirm('AI 초안 확인', '<img src=x onerror=alert(1)>', '답장 창에 넣기');
  assert.match(ov.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.ok(!ov.innerHTML.includes('<img '));
  listeners['#cfNo']();
  assert.equal(await p, false);
});
