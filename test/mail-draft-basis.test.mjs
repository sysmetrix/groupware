import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as R from '../src/live/chat-understand.mjs';

function pick(file, head) {
  const source = readFileSync(new URL(`../src/live/wc/chat/${file}.js`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const start = source.indexOf(`\n  ${head}`);
  assert.ok(start >= 0, head);
  const end = head.startsWith('const ') ? source.indexOf('\n', start + 1) : source.indexOf('\n  }\n', start) + 4;
  return source.slice(start + 1, end);
}

const mail = {title: '메일 목록의 제목', ref: {box: 'INBOX', uid: '7'}};
const subject = '<검토> 양식 확인';
const body = '초안의 근거 줄에 다시 쓰지 않을 메일 본문입니다.';
const parts = [
  pick('understand', 'const cuCut ='),
  pick('understand', 'async function cuMailDraftFor('),
  pick('understand', 'async function cuReplyDraft('),
  pick('command-console', 'async function cmdMailReplyTo('),
  pick('ui', 'const chatRich ='),
];

function draftEnv({title = subject, aiFails = false, asks = [], ready = true} = {}) {
  const records = [], fills = [];
  const api = vm.runInNewContext(parts.join('\n') + '\n;({cuMailDraftFor, cuReplyDraft, cmdMailReplyTo, chatRich})', {
    R,
    cuLoad: async () => ({det: {subject: title, text: body}}),
    cuBodyText: det => det.text,
    cuAiOk: () => true,
    cuMode: () => 'always',
    cuFocus: () => ({uid: mail.ref.uid, ai: {asks}}),
    cuSetFocus() {},
    cuGeminiText: async () => {
      if (aiFails) throw new Error('AI 일시 오류');
      return '보내주신 양식을 확인했습니다.';
    },
    cuAiErr: e => e.message,
    logError() {},
    S: {},
    GW: {links: {compose: kind => kind}},
    closeOverlay() {},
    leavePane: () => true,
    openUrl: () => true,
    autoFillMail: async (_template, lines) => { fills.push(lines); return ready; },
    logActionRecord: record => records.push(record),
    copyText() {},
    esc: s => String(s).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c])),
  });
  return {api, records, fills};
}

test('AI 초안은 실제 사용한 제목, 답장 요점 여부, 정리한 요청 수를 반환한다', async () => {
  const {api} = draftEnv({asks: [{what: '양식 확인'}, {what: '의견 회신'}]});
  const draft = await api.cuMailDraftFor(mail, {points: '양식 검토 완료'});
  assert.deepEqual({...draft.basis}, {subject, hasPoints: true, asks: 2});
});

test('AI 초안 카드 끝에 근거를 표시하고 제목은 화면에서 이스케이프한다', async () => {
  const {api, fills} = draftEnv({asks: [{what: '양식 확인'}, {what: '의견 회신'}]});
  const result = await api.cuReplyDraft(mail, '답장 써줘', '양식 검토 완료');
  const [card] = result.cards;
  assert.equal(card.sensitive, true);
  assert.equal(card.text.split('\n').at(-1), `근거: 메일 「${subject}」 본문(가림 처리) · 말씀하신 요점 · 메일에서 정리한 요청 2건`);
  assert.match(api.chatRich(card.text), /「&lt;검토&gt; 양식 확인」/);
  assert.ok(!card.text.includes(body));
  assert.deepEqual(fills[0], ['보내주신 양식을 확인했습니다.']);
});

test('긴 제목은 근거 줄에서 말줄임표를 포함해 40자로 제한한다', async () => {
  const {api} = draftEnv({title: '가'.repeat(40) + '잘리는 제목'});
  const result = await api.cuReplyDraft(mail, '답장 써줘', '   ');
  assert.equal(result.cards[0].text.split('\n').at(-1), `근거: 메일 「${'가'.repeat(39)}…」 본문(가림 처리)`);
});

test('AI 실패로 기본 문안을 쓰면 근거가 없다고 표시한다', async () => {
  const {api} = draftEnv({aiFails: true, ready: false, asks: [{what: '양식 확인'}]});
  const draft = await api.cuMailDraftFor(mail, {points: '양식 검토 완료'});
  assert.equal(draft.basis, undefined);
  const result = await api.cuReplyDraft(mail, '답장 써줘', '양식 검토 완료');
  assert.equal(result.cards[0].text.split('\n').at(-1), '근거: 없음(기본 문안)');
});

test('작업 내역은 실제 AI 생성만 AI 초안으로 기록한다', async () => {
  const ai = draftEnv();
  await ai.api.cuReplyDraft(mail, '답장 써줘');
  assert.equal(ai.records[0].steps[1], '회신문 종류: AI 초안');

  const plain = draftEnv({aiFails: true});
  await plain.api.cuReplyDraft(mail, '답장 써줘');
  assert.equal(plain.records[0].steps[1], '회신문 종류: 기본 문안');

  const legacy = draftEnv();
  assert.equal(await legacy.api.cmdMailReplyTo('공유 메일', 'custom', mail, ['공유 문구'], 'fw'), 'filled');
  assert.equal(legacy.records[0].steps[1], '회신문 종류: 기본 문안');
  await legacy.api.cmdMailReplyTo('자료 회신', 'submit', mail);
  await legacy.api.cmdMailReplyTo('확인 회신', 'confirm', mail);
  assert.equal(legacy.records[1].steps[1], '회신문 종류: 자료 제출');
  assert.equal(legacy.records[2].steps[1], '회신문 종류: 확인');
});
