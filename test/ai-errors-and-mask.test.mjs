// v1.227.0: 개인정보 가림을 하나로 합친 것과 AI 오류 구분, 근태 상신 결과 기록. 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {maskPersonal, chatSanitizeText, chatErrorKind, chatErrorHint, chatErrorMessage} from '../src/live/chat-llm.mjs';
import {cuMaskBody} from '../src/live/chat-understand.mjs';

const read = f => fs.readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');

test('가림: 대화와 메일 정리 두 경로가 같은 표본을 모두 가린다', () => {
  const hide = ['kim@example.org', 'kim.lee+a@mail.example.co.kr', '010-1234-5678', '01012345678', '010 1234 5678', '010.1234.5678', '(010) 1234-5678', '010 - 1234 - 5678', '+82-10-1234-5678', '+82 10 1234 5678',
    '032-123-4567', '032 123 4567', '032.123.4567', '(032)123-4567', '02-123-4567', '0507-1234-5678', ['900101', '1234567'].join('-'), '900101 1234567', '9001011234567', '900101-5234567', '110-123-456789', '123456-01-123456', '110 123 456789', '110123456789', '123-45-67890', '010\u20111234\u20115678', '010\u20131234\u20135678', '110\u2013123\u2013456789', '예시@sample.kr', '1-02 123 4567', '0314506-6348564', '237849-1974 564991', ['900101', '1234567'].join('    -    '), '02\uFF0D1234\uFF0D5678', '123-4567-8'];
  for (const v of hide) for (const [name, f] of [['대화', s => chatSanitizeText(s, 500)], ['메일', cuMaskBody]]) {
    for (const s of [`문의 ${v} 입니다`, `문의:${v}, 확인`, `담당자(${v})`]) {
      const out = f(s);
      assert.ok(!out.includes(v) && !/\d{4}/.test(out), `${name}: ${s} → ${out}`);
    }
  }
});

test('가림: 날짜·시각·금액·문서번호는 남긴다', () => {
  for (const v of ['2026-12-24', '2026. 12. 24.', '2026.12.24 14:00', '2026-12-24 14:00', '12-24', '09:00~18:00', '1,540,000원', '금450,000원', '예시부서-1234', '예시부서-12345(2026. 11. 16.)', '20261224', 'A201', '제2026-15호', '3건 중 2건', '문서번호 2026-0001', '제2026-0001호', '문서번호 2026\u20110001', '2026\u201112\u201124 09:30', '1,234,567,890원(부가세 포함)'])
    for (const f of [s => chatSanitizeText(s, 500), cuMaskBody]) assert.equal(f(`기한 ${v} 확인`), `기한 ${v} 확인`);
  for (const w of ['원본', '원도급', '원이름', ' 원 확인']) assert.ok(!/\d{4}/.test(maskPersonal('계좌 123456789012' + w)), w);
  for (const s of ['계좌 123456789012원을 확인', '계좌번호: 123456789012원']) assert.ok(!/\d{4}/.test(maskPersonal(s)), s);
  assert.equal(maskPersonal('연락처 2026-0001'), '연락처 ***');
  assert.equal(maskPersonal(null), '');
});

test('가림: 긴 글에서도 시간이 길이만큼만 는다', () => {
  for (const s of ['a'.repeat(200000), '123456' + ' '.repeat(200000), '1-'.repeat(100000), '12-'.repeat(60000), '가'.repeat(200000), '0 '.repeat(100000), 'a@' + 'b.'.repeat(80000)]) {
    const t0 = performance.now(); maskPersonal(s); const ms = performance.now() - t0;
    assert.ok(ms < 1500, `${s.slice(0, 8)}… ${Math.round(ms)}ms`);
  }
});

test('AI 오류: 세 회사의 같은 까닭은 같은 말로, 서로 다른 까닭은 다른 말로 안내한다', () => {
  const cases = {
    key: [[400, 'API key not valid. Please pass a valid API key.'], [401, 'Incorrect API key provided'], [401, 'invalid x-api-key'], [422, 'API key not valid']],
    quota: [[429, 'Resource has been exhausted'], [429, 'You exceeded your current quota'], [429, 'rate limit']],
    server: [[503, 'The model is overloaded'], [500, 'server error'], [529, 'Overloaded']],
    format: [[400, 'Invalid JSON payload received'], [400, "Unsupported parameter: 'temperature'"], [400, 'temperature: not supported']],
    timeout: [[0, 'timeout'], [0, 'signal is aborted without reason'], [0, 'abort']],
  };
  const said = new Set();
  for (const [kind, list] of Object.entries(cases)) {
    const hints = new Set(list.map(([s, m]) => { assert.equal(chatErrorKind(s, m), kind, `${s} ${m}`); return chatErrorHint(s, m); }));
    assert.equal(hints.size, 1); said.add([...hints][0]);
  }
  assert.equal(said.size, 5);
  assert.equal(chatErrorKind(400, 'Your credit balance is too low to access the API'), 'billing');
  assert.equal(chatErrorKind(500, 'Failed to retrieve credit balance'), 'server');
  assert.equal(chatErrorKind(403, '관리자가 정한 AI 주소만 쓸 수 있어 Claude로 보내지 않았습니다'), 'policy');
  assert.equal(chatErrorKind(0, 'Failed to fetch', 'net'), 'net');
  assert.equal(chatErrorKind(404, 'x'), 'model');
  assert.doesNotMatch(chatErrorMessage(429), /무료/, '유료 회사에도 쓰는 문구다');
  assert.doesNotMatch(chatErrorHint(400, 'Unsupported parameter'), /거절되었습니다|다시 연결/);
  assert.match(chatErrorMessage(503), /기본 모드로 답합니다/); assert.doesNotMatch(chatErrorHint(503), /기본 모드/);
});

test('근태 상신 결과: 제목이 같은 새 문서 하나일 때만 상신 확인으로 남고, 나머지는 까닭과 함께 상신 미확인이다', async () => {
  const src = read('wc/attendance/request-ui.js'), fn = src.slice(src.indexOf('  async function attWatchApprovalPopup('));
  const T = '(12-30)연차(홍길동)';
  const toasts = [];
  const run = async (submittedRange, known, {title = T, swap = false, noGw = false, page = ''} = {}) => {
    const logs = [], S = {userKey: 'a'};
    const c = {S, attPopupPostState: () => 'closed', wait: async () => {}, GW: noGw ? undefined : {submittedRange: async x => { if (swap) S.userKey = 'b'; return submittedRange(x); }}, ATT_FORM: {leave: '휴가신청'}, toast: x => toasts.push(x), refresh() {}, setTimeout: () => 0, Date, Set, logActionRecord: r => logs.push(r)};
    if (page) c.getUserKey = () => page;
    vm.createContext(c); vm.runInContext(fn + '\nthis.run = attWatchApprovalPopup;', c); await c.run({}, {}, {type: 'leave', title, from: '2026-12-30', kind: '연차'}, known && new Set(known)); return logs;
  };
  const toastsOf = () => toasts.splice(0);
  const docs = (...ts) => async () => ({docs: ts.map((title, i) => ({docId: String(i + 2), title, status: '결재중'}))});
  const [ok] = await run(docs(T), ['1']);
  assert.equal(ok.verified, true); assert.equal(ok.status, 'success'); assert.match(ok.summary, /^상신 확인: /); assert.equal(ok.command, '근태 상신 확인: 휴가신청'); assert.equal(ok.target, '2026-12-30 연차');
  for (const [logs, why] of [
    [await run(async () => { throw new Error('x'); }, ['1']), /조회하지 못했습니다/],
    [await run(docs(), ['1']), /찾지 못했습니다/],
    [await run(docs('다른 문서'), ['1']), /이 신청인지 확인하지 못했습니다/],
    [await run(docs(T), null), /방금 상신한 것인지 알 수 없습니다/],
    [await run(docs(T, T), ['1']), /2건이라/],
    [await run(docs('제목 모름'), ['1'], {title: ''}), /이 신청인지 확인하지 못했습니다/],
    [await run(null, ['1'], {noGw: true}), /조회할 수 없었습니다/]]) {
    assert.equal(logs.length, 1); assert.equal(logs[0].verified, false); assert.equal(logs[0].status, 'partial'); assert.match(logs[0].summary, /^상신 미확인: /); assert.match(logs[0].summary, why);
  }
  toastsOf();
  assert.equal((await run(docs(T), ['1'], {swap: true})).length, 0, '계정이 바뀌면 다른 사람 내역에 남기지 않는다');
  assert.deepEqual(toastsOf(), [], '계정이 바뀌면 알리지도 않는다');
  let asked = 0;
  assert.equal((await run(async () => { asked++; return {docs: []}; }, ['1'], {page: 'b'})).length, 0); assert.equal(asked, 0, '그룹웨어만 먼저 다른 계정이 되어도 그 사람의 문서를 조회하지 않는다');
  assert.equal((await run(docs(T), ['1'], {page: 'a'})).length, 1);
});

test('안내: AI로 자료가 가는 회사를 모두 적는다', () => {
  for (const t of [read('../../README.md'), read('../../scripts/quick-install-page.mjs'), read('wc/safety/governance.js')]) for (const n of ['Google Gemini', 'OpenAI ChatGPT', 'Anthropic Claude']) assert.ok(t.includes(n), n);
});
