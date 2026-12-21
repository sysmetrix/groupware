import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/live/wc/chat/command-console.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

function cut(start, end) {
  const from = source.indexOf(`\n  ${start}`);
  const to = source.indexOf(`\n  ${end}`, from + 1);
  assert.ok(from >= 0 && to > from, start);
  return source.slice(from, to);
}

const fragments = [
  cut('const CMD_STOP', '// 받은 메일 항목'),
  cut('function cmdPickMail(', 'async function cmdMailReplyTo('),
].join('\n');
const first = {type: 'mail', title: '일정 안내'};
const second = {type: 'mail', title: '예산 양식'};
const generic = '회신문 작성';

function setup({selected = null, mails = [first, second]} = {}) {
  const picks = [], replies = [], results = [], buttons = [];
  const context = vm.createContext({
    cmdSelectedMail: () => selected,
    mineVisible: () => mails,
    mailActions: () => mails,
    cmdStep() {},
    cmdResultBox: html => {
      results.push(html);
      return {querySelectorAll: () => Array.from(html.matchAll(/data-i="(\d+)"/g), ([, i]) => ({
        dataset: {i},
        addEventListener: (_type, listener) => buttons.push(listener),
      }))};
    },
    esc: text => text,
    cmdMailReplyTo: (...args) => replies.push(args),
  });
  const reply = vm.runInContext(`${fragments}\n;(cmdMailReply)`, context);
  const pickMail = context.cmdPickMail;
  context.cmdPickMail = (q, onPick, options) => {
    picks.push(q);
    return pickMail(q, onPick, options);
  };
  return {reply, picks, replies, results, buttons};
}

test('선택도 낱말도 없으면 메일을 고를 때까지 답장을 열지 않는다', async () => {
  const {reply, picks, replies, results, buttons} = setup();
  await reply(generic, 'confirm');
  assert.deepEqual(replies, []);
  assert.deepEqual(picks, [generic]);
  assert.match(results[0], /어느 메일에 답장할까요\?/);
  buttons[1]();
  assert.deepEqual(replies, [[generic, 'confirm', second]]);
});

test('회신문 써줘의 작성 요청은 메일 제목을 가리키는 낱말로 보지 않는다', async () => {
  const q = '회신문 써줘';
  const {reply, picks, replies, buttons} = setup({mails: [first, {type: 'mail', title: '써줘 서비스 안내'}]});
  await reply(q, 'confirm');
  assert.deepEqual(replies, []);
  assert.deepEqual(picks, [q]);
  assert.equal(buttons.length, 2);
});

test('선택된 메일이 있으면 낱말과 일치하는 다른 메일보다 먼저 사용한다', async () => {
  const {reply, picks, replies} = setup({selected: second});
  const q = '일정 회신문 써줘';
  await reply(q, 'confirm');
  assert.deepEqual(picks, []);
  assert.deepEqual(replies, [[q, 'confirm', second]]);
});

test('메일을 가리키는 낱말이 있으면 고르기를 거쳐 일치하는 한 건에 답장한다', async () => {
  const {reply, picks, replies, results} = setup();
  const q = '예산 회신문 써줘';
  await reply(q, 'submit');
  assert.deepEqual(picks, [q]);
  assert.deepEqual(replies, [[q, 'submit', second]]);
  assert.deepEqual(results, []);
});

test('메일이 없으면 안내를 표시한다', async () => {
  const {reply, picks, replies, results} = setup({mails: []});
  await reply(generic, 'confirm');
  assert.deepEqual(picks, [generic]);
  assert.deepEqual(replies, []);
  assert.match(results[0], /확인할 메일 항목이 없습니다/);
});
