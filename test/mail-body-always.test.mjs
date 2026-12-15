import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
// 메일 처리 창 함수는 v1.172 에서 work/mail-pane.js 로 옮겼다(파일 길이 기준 600줄).
const detail = readFileSync(new URL('../src/live/wc/work/detail-pane.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../src/live/wc/work/mail-pane.js', import.meta.url), 'utf8');
const chunk = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

// 안 읽은 메일도 읽은 메일처럼 창을 열면 본문을 자동으로 읽는다(예전에는 [본문·첨부 보기] 버튼을 눌러야 했다).
function boxHarness() {
  const calls = [], timers = [];
  const ctx = {S: {}, ic: () => '', esc: s => String(s ?? ''), loadMailDetail: (m, allow) => calls.push({uid: m.uid, allow}), setTimeout: fn => timers.push(fn)};
  const fn = runInNewContext(chunk(detail, '  function mailFilesBox', '  function mailPane') + ';mailFilesBox', ctx);
  return {fn, calls, timers};
}
for (const [label, seen, allow] of [['읽은 메일', true, false], ['안 읽은 메일', false, true]]) {
  test(`메일 창: ${label}은 버튼 없이 본문을 바로 읽는다`, () => {
    const h = boxHarness();
    const html = h.fn({uid: '7', box: 'INBOX', seen});
    assert.doesNotMatch(html, /data-act="mailDetail"|본문·첨부 보기/);
    assert.match(html, /class="sk"/);
    h.timers.forEach(f => f());
    assert.deepEqual(h.calls, [{uid: '7', allow}]);
  });
}
test('메일 창: 검색 결과·다른 메일함 메일도 같은 본문 창(mailPane)을 쓴다', () => {
  assert.match(detail, /if \(it\.type === 'mail'\) return mailPane\(/);
  assert.match(detail, /mailPane\(findMail\(sel\.box, sel\.uid\) \|\| mailStub\(sel\)/);
  assert.match(detail, /mailPane\(findMail\(x\.ref\.box, x\.ref\.uid\) \|\| mailStub\(x\.ref\)/);
});
