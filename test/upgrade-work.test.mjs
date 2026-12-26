// 기한 연도·접수 도장·지난 접수 문서·답장 기록 없는 요청 메일·사안 흐름·알림 단계 (이름과 문서번호는 모두 지어낸 것)
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {analyze, extractDeadline, extractDeadlineInfo, extractAllDeadlines, unansweredAsks} from '../src/live/briefing.mjs';
import {cuRisks} from '../src/live/chat-understand.mjs';
import {caseText} from './lib/handlers.mjs';

const read = f => readFileSync(new URL('../src/live/wc/work/' + f, import.meta.url), 'utf8');
const kst = s => new Date(s + '+09:00');
const NEWYEAR = kst('2027-01-05T09:00:00'), NOW = kst('2026-12-26T09:00:00');
const dates = (text, now, opts) => extractAllDeadlines(text, now, opts).map(x => x.date);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// ---------- A. 연도 없는 날짜 ----------
test('새해에 본 지난해 공문의 ~12.31.은 지난해, 12월에 쓴 ~1.10.은 다음 해다', () => {
  for (const opts of [{ref: '2026-12-20 10:00:00'}, {ref: '20261220'}, {}]) {
    assert.equal(extractDeadline('자료 제출(~12.31.)', NEWYEAR, opts), '2026-12-31');
    assert.deepEqual(dates('자료를 12. 31.까지 제출', NEWYEAR, opts), ['2026-12-31']);
  }
  for (const now of [NOW, NEWYEAR]) assert.equal(extractDeadline('자료 제출(~1.10.)', now, {ref: '2026-12-20'}), '2027-01-10');
  assert.equal(extractDeadline('자료 제출(~1.10.)', NOW), '2027-01-10');
  assert.equal(extractAllDeadlines('12. 31.까지 제출', NEWYEAR, {ref: '2026-12-20'})[0].dday, -5, '남은 날은 오늘 기준');
});

test('오래된 문서의 기한은 문서 날짜로 보고, 적힌 연도와 없는 날짜는 그대로 지킨다', () => {
  assert.equal(extractDeadline('의견 회신(~2.10.)', NOW, {ref: '2026-02-01'}), '2026-02-10', '다음 해 2월로 읽지 않는다');
  assert.equal(extractDeadline('2028.11.20.까지 제출', NEWYEAR, {ref: '2026-12-20'}), '2028-11-20');
  assert.equal(extractDeadline('제출기한: 2.30.', NEWYEAR), '');
  assert.equal(extractDeadline('제출기한: 2.29.', NEWYEAR), '', '2027년에 없는 날을 이듬해로 넘기지 않는다');
  assert.equal(extractDeadline('자료 제출(~12.31.)', NEWYEAR, {ref: '날짜 없음'}), '2026-12-31');
});

test('열린 원문이 고른 문서일 때만 그 문서 날짜를 연도 기준으로 쓴다', () => {
  const src = read('detail-pane.js'), i = src.indexOf('  function paneDocDate'), d = {docId: '1', url: 'https://gw.example/1', date: '2026-02-01 10:00:00'};
  const ctx = vm.createContext({S: {sel: {type: 'doc', kind: 'myReceipt', docId: '1'}, apMore: {}}, findDoc: () => d, selectedAction: () => ({url: d.url, when: d.date}), paneUrlSafe: u => u});
  vm.runInContext(src.slice(i, src.indexOf('  // After the user opens a document', i)) + 'globalThis.f = paneDocDate;', ctx);
  assert.equal(ctx.f('https://gw.example/1'), d.date);
  assert.equal(ctx.f('https://gw.example/2'), '', '다른 문서를 열었으면 쓰지 않는다');
  ctx.S.sel = {type: 'action', key: 'k'}; assert.equal(ctx.f(d.url), d.date);
  ctx.S.sel = null; assert.equal(ctx.f(d.url), '');
});

// ---------- B. 접수·시행 도장 ----------
test('접수·시행 도장의 날짜는 번호 길이와 상관없이 기한이 아니다', () => {
  for (const no of ['1', '123', '17879', '1234567']) {
    assert.deepEqual(dates(`접수 전략경영실-${no} (2026. 12. 26.)`, NOW), [], no);
    assert.deepEqual(dates(`시행 접수지원과-${no} (2026.12.22)`, NOW), [], no);
    assert.deepEqual(dates(`신청 관련: 가람과-${no}(2026. 12. 22.)호`, NOW), [], no);
  }
  assert.deepEqual(dates('제출기한 안내 가람과-7 (2026.12.22)', NOW, {strict: true}), []);
  assert.deepEqual(dates('접수 전략경영실-123 2026. 12. 26.', NOW), []);
});

test('도장이 섞인 본문에서도 진짜 기한은 남는다', () => {
  const body = '가람과-17879(2026. 12. 22.)호와 관련하여 2026. 12. 30.(수)까지 제출 바랍니다. 시행 가람과-17880 (2026.12.23) 접수 전략경영실-123 (2026. 12. 26.)';
  assert.deepEqual(dates(body, NOW), ['2026-12-30']);
  assert.deepEqual(dates('서식-3 (2026. 12. 30.까지) 제출', NOW), ['2026-12-30']);
  assert.deepEqual(dates('신청 접수 (12. 30.)', NOW), ['2026-12-30']);
});

// ---------- 날짜 형식 표 ----------
// [글, 기대 날짜(여럿이면 쉼표, 없으면 ''), 기대 시각, 글이 쓰인 날짜(기본 2026-12-20)]
const TITLES = [
  ['자료 제출(~12.30.)', '2026-12-30', ''],
  ['자료 제출(~12/30(수) 16:00)', '2026-12-30', '16:00'],
  ['자료 제출(~ 2026. 12. 30.(수) 오후 6시)', '2026-12-30', '18:00'],
  ['자료 제출(~12월 30일)', '2026-12-30', ''],
  ['자료 제출(2026. 12. 30.(수) 18:00까지)', '2026-12-30', '18:00'],
  ['자료 제출(2026. 12. 30.(수) 18시까지)', '2026-12-30', '18:00'],
  ['자료 제출(12. 30.(수요일), 오후 6시 30분까지)', '2026-12-30', '18:30'],
  ['12월 30일(수) 오전 10시까지 의견 회신', '2026-12-30', '10:00'],
  ['2026년 12월 30일까지 의견 회신', '2026-12-30', ''],
  ['12/30까지 회신 요청', '2026-12-30', ''],
  ['제출기한: 1/8', '2027-01-08', ''],
  ['참가 신청(12. 28.~1. 9.)', '2027-01-09', ''],
  ['참가 신청(2026. 12. 30.~1. 9.)', '2027-01-09', '', '2026-02-01'],
  ['참가 신청(2026. 12. 28.(월) 09:00 ~ 12. 31.(목) 18:00)', '2026-12-31', '18:00'],
  ['참가 신청(2026. 12. 30.부터 1. 9.까지)', '2027-01-09', '', '2026-02-01'],
  ['2027년 사업 계획 보고', '', ''],
  ['3시간 교육 과정 안내(12. 30.)', '', ''],
];
const BODIES = [
  ['2026. 12. 30.(수) 18:00까지 제출 바랍니다.', '2026-12-30', '18:00'],
  ['12월 30일(수) 오후 6시까지 회신 바랍니다.', '2026-12-30', '18:00'],
  ['제출기한: 2026. 12. 30.(수) 18시', '2026-12-30', '18:00'],
  ['신청기간: 2026. 12. 30.~1. 9.', '2027-01-09', '', '2026-02-01'],
  ['신청기간: 2026. 12. 28.(월) ~ 2027. 1. 9.(토)', '2027-01-09', ''],
  ['신청기간: 2026. 12. 30.부터 1. 9.까지', '2027-01-09', ''],
  ['신청기간: 12. 28. 09:00 ~ 12. 30. 18:00', '2026-12-30', '18:00'],
  ['신청기간: 2026. 12. 30.(수) ∼ 1. 9.(토)', '2027-01-09', ''],
  ['참가 신청·등록 12. 30.', '2026-12-30', ''],
  ['접수일자: 2026. 12. 26. 회신기한: 12.30.', '2026-12-30', ''],
  ['접수번호: 123 2026.12.26.', '', ''],
  ['접수번호 2026-123 (2026.12.26.) 제출기한 1. 8.', '2027-01-08', ''],
  ['제출 안내. 시행일자: 2026. 12. 22.', '', ''],
  ['회신 요청. 시행 2026. 12. 22.', '', ''],
  ['접수일시 2026. 12. 26. 10:20', '', ''],
  ['시행 가람과-17880 (2026.12.23) 접수 나래과-5 (2026. 12. 26.)', '', ''],
  ['접수일자: 2026. 12. 30.까지', '2026-12-30', ''],
  ['원서접수일: 2026. 12. 30.', '2026-12-30', ''],
  ['1차 12. 28.까지, 2차 1. 8.까지 제출', '2026-12-28,2027-01-08', ''],
  ['행사일: 2026. 12. 30.(수) 14:00', '', ''],
];

test('제목과 본문의 날짜 형식 표', () => {
  assert.ok(TITLES.length + BODIES.length >= 25);
  for (const [text, date, time, ref = '2026-12-20'] of TITLES) assert.deepEqual(extractDeadlineInfo(text, NOW, {ref}), {date, time}, '제목: ' + text);
  for (const [text, want, time, ref = '2026-12-20'] of BODIES) {
    const got = extractAllDeadlines(text, NOW, {ref});
    assert.equal(got.map(x => x.date).join(','), want, '본문: ' + text);
    if (got.length === 1) assert.equal(got[0].time, time, '본문 시각: ' + text);
  }
});

// ---------- analyze 자료 ----------
const mail = (uid, subject, date, extra = {}) => ({uid, box: 'INBOX', subject, from: '김가람', fromEmail: 'garam@example.go.kr', date, seen: true, answered: false, forwarded: false, attach: false, preview: '', ...extra});
const doc = (docId, title, date, extra = {}) => ({docId, title, status: '접수중', statusCode: '001', drafter: '', sender: '가람기관', docNo: '가람과-' + docId, date, attachments: 0, url: 'https://gw.example/' + docId, ...extra});
const raw = ({mails = [], lists = {}} = {}) => ({principal: {name: '홍길동', loginId: 'gildong'}, status: {}, data: {
  mail: {inbox: {records: mails}, otherUnseen: [], url: 'https://gw.example/mail'},
  approval: {counts: [], lists: Object.fromEntries(Object.entries(lists).map(([k, docs]) => [k, {label: k, docs, url: 'https://gw.example/l'}]))},
}});
const run = (r, opts, now = NOW) => analyze(r, null, now, opts);

// ---------- C. 지난 기한 ----------
test('내 접수 문서는 기한이 여러 날 지나도 기한 지남으로 남고, 60일이 넘으면 끊는다', () => {
  const a = run(raw({lists: {myReceipt: [doc('1', '실적 제출(~12.23.)', '2026-12-18 10:00:00'), doc('2', '실적 제출(~11.10.)', '2026-11-01 10:00:00'), doc('3', '실적 제출(~9.10.)', '2026-09-01 10:00:00')]}}));
  const by = id => a.actions.find(x => x.ref.docId === id);
  assert.equal(by('1').state, 'overdue'); assert.equal(by('1').deadline.date, '2026-12-23');
  assert.equal(by('2').state, 'overdue'); assert.equal(by('2').deadline.dday, -46);
  assert.equal(by('3').state, 'todo'); assert.equal(by('3').deadline, null);
  assert.deepEqual(a.deadlines, [], '오래 지난 기한은 달력 등에 쓰는 기한 목록에 넣지 않는다');
});

test('새해에도 지난해 접수 문서가 기한 지남으로 보이고, 남의 접수 문서는 예전대로다', () => {
  const lists = {myReceipt: [doc('1', '실적 제출(~12.31.)', '2026-12-20 10:00:00')], deptWaiting: [doc('2', '현황 제출(~12.31.)', '2026-12-20 10:00:00')]};
  const a = run(raw({lists}), {}, NEWYEAR), by = (r, id) => r.actions.find(x => x.ref.docId === id);
  assert.equal(by(a, '1').state, 'overdue'); assert.equal(by(a, '1').deadline.date, '2026-12-31');
  assert.equal(by(a, '2').state, 'info'); assert.equal(by(a, '2').deadline, null);
  assert.equal(by(run(raw({lists}), {roles: {deptReceiver: true}}, NEWYEAR), '2').state, 'overdue', '부서 접수를 맡았으면 내 일');
});

test('내 결재 차례인 문서도 기한이 지나면 급함이 아니라 기한 지남이다', () => {
  const st = (title, date) => run(raw({lists: {pending: [doc('1', title, date)]}}), {}, NEWYEAR).actions[0];
  const late = st('자료 제출(~12.31.)', '2026-12-20 10:00:00');
  assert.deepEqual([late.state, late.deadline.dday, late.headline, late.priority], ['overdue', -5, '결재하기', 'high']);
  assert.equal(st('자료 제출(~1.10.)', '2026-12-20 10:00:00').state, 'urgent');
  assert.equal(st('예산 집행 품의', '2026-12-20 10:00:00').state, 'urgent');
  assert.equal(st('자료 제출(2027. 1. 8.(금) 18:00까지)', '2027-01-04 10:00:00').deadline.time, '18:00');
});

test('자료를 건넨 말 뒤에 다시 부탁하면 요청으로 본다', () => {
  const pick = s => unansweredAsks([mail('1', s, '2026-12-20 10:00:00')], NOW).length;
  for (const s of ['요청하신 자료 검토 후 회신 요청', '요청 주신 자료 확인 후 회신 부탁드립니다', '송부 자료 검토 후 의견 회신', '보내드린 서식으로 제출 바랍니다', '결과 공유 및 협조 요청']) assert.equal(pick(s), 1, s);
  for (const s of ['요청하신 자료입니다', '요청하신 조사 결과입니다', '요청하신 제출 자료 송부', '요청 주신 건 회신 완료', '요청하신 협조 건 회신드립니다']) assert.equal(pick(s), 0, s);
});

// ---------- E. 답장 기록 없는 요청 ----------
test('요청 메일은 받은 지 4일째부터 21일째까지 최근 것부터 다섯 건만 고른다', () => {
  const list = Array.from({length: 24}, (_, i) => mail('d' + i, `${i}번 자료 제출 요청`, new Date(NOW.getTime() - i * 86400000 + 9 * 3600000).toISOString().slice(0, 10) + ' 18:00:00'));
  assert.deepEqual(unansweredAsks(list, NOW).map(x => x.days), [4, 5, 6, 7, 8]);
  const all = unansweredAsks(list, NOW, {limit: 99}).map(x => x.days);
  assert.equal(all[0], 4); assert.equal(all.at(-1), 21); assert.equal(all.length, 18);
  assert.deepEqual(unansweredAsks(null, NOW), []);
});

test('답장·전달했거나 회신·광고·자동 발송·내 메일·자료를 건넨 메일은 고르지 않는다', () => {
  const D = '2026-12-20 10:00:00';
  const no = [
    mail('1', '자료 제출 요청', D, {answered: true}), mail('2', '자료 제출 요청', D, {forwarded: true}), mail('3', '자료 제출 요청', D, {seen: false}),
    mail('4', 'Re: 자료 제출 요청', D), mail('5', '[회신] 자료 제출 요청', D), mail('6', '회신: 협조 요청', D),
    mail('7', '(광고) 설문 조사 이벤트 안내', D, {fromEmail: 'news@example.com'}), mail('8', '자료 제출 요청', D, {fromEmail: 'no-reply@example.go.kr'}),
    mail('9', '자료 제출 요청', D, {preview: '본 메일은 발신전용입니다.'}), mail('10', '자료 제출 요청', D, {from: '홍길동'}), mail('11', '자료 제출 요청', D, {fromEmail: 'gildong@example.or.kr'}),
    mail('12', '요청하신 자료입니다', D), mail('13', '제출 자료 송부드립니다', D), mail('14', '협조 요청 건 회신드립니다', D), mail('15', '경조사 안내', D),
    mail('16', '회의 안내', D), mail('17', '자료 제출 요청(~12.31.)', D), mail('18', '자료 제출 요청', '날짜 모름'),
  ];
  assert.deepEqual(unansweredAsks(no, NOW, {me: '홍길동', login: 'gildong', limit: 99}).map(x => x.mail.uid), []);
  const yes = ['자료 제출 요청드립니다', '결과 공유 요청', '만족도 조사 참여 안내', 'FW: 의견 취합', '회신 부탁드립니다', '실적 제출(~12.22.)'].map((s, i) => mail('y' + i, s, D));
  assert.equal(unansweredAsks(yes, NOW, {limit: 99}).length, yes.length);
});

test('답장 기록 없는 요청은 확인이 필요한 일로만 보이고 급함 건수를 늘리지 않는다', () => {
  const before = run(raw({mails: []}));
  const a = run(raw({mails: [mail('1', '긴급 자료 제출 요청', '2026-12-20 18:00:00'), mail('2', '실적 제출(~12.22.)', '2026-12-19 10:00:00')]}));
  assert.deepEqual(a.actions.map(x => [x.key, x.state, x.headline, x.priority]), [['mail:INBOX:1', 'check', '6일째 답장 기록 없음', 'medium'], ['mail:INBOX:2', 'check', '7일째 답장 기록 없음', 'medium']]);
  assert.equal(a.summary.mine.urgent, before.summary.mine.urgent); assert.equal(a.summary.high, 0); assert.equal(a.summary.mine.check, 2);
});

test('요청 메일은 3일째에서 4일째로 넘어가도 목록에서 빠지는 때가 없다', () => {
  const r = raw({mails: [mail('1', '자료 제출 요청', '2026-12-20 08:00:00')]});
  for (let h = 0; h < 22 * 24 - 8; h += 5) assert.equal(run(r, {}, new Date(kst('2026-12-20T09:00:00').getTime() + h * 3600000)).actions.length, 1, h + '시간 뒤');
  assert.equal(run(r, {}, kst('2027-01-11T09:00:00')).actions.length, 0, '22일째에는 뺀다');
});

test('놓치기 쉬운 일의 이유는 확인하지 않았다고 단정하지 않는다', () => {
  const r = cuRisks([{key: 'a', title: '자료 제출 요청', state: 'check', type: 'mail', base: 'mailAsk', when: '2026-12-20'}, {key: 'b', title: '의견 요청', state: 'todo', type: 'mail', base: 'mailReply', when: '2026-12-23'}], {today: '2026-12-26'});
  assert.deepEqual(r.map(x => [x.key, x.level, x.why[0]]), [['b', 1, '3일째 답장 기록이 없습니다'], ['a', 2, '6일째 답장 기록이 없습니다']]);
});

// ---------- F. 사안 흐름 ----------
async function flow(groups) {
  const box = {innerHTML: ''}, src = read('search-board.js');
  const code = src.slice(src.indexOf('  async function loadCaseFlow'), src.indexOf('  // ----- 통합검색 -----'));
  const ctx = vm.createContext({$: () => box, esc, S: {search: {}}, runSearch() {}, GW: {search: async () => ({groups})}});
  vm.runInContext(code + '\nglobalThis.go = loadCaseFlow;', ctx);
  await ctx.go('가람 사업');
  return box.innerHTML;
}

test('사안 흐름의 메일 줄은 기존 메일 창으로 열고, 번호가 없으면 단추를 두지 않는다', async () => {
  const html = await flow({doc: {items: []}, mail: {items: [{uid: '7"', box: '외부', subject: '<b>자료', from: '김가람', date: '2026-12-20'}, {subject: '번호 없음', date: '2026-12-19'}]}});
  assert.match(html, /data-act="selMail" data-uid="7&quot;" data-box="외부"/);
  assert.equal(html.split('data-act="selMail"').length - 1, 1);
  assert.doesNotMatch(html, /<b>자료/);
});

test('사안 흐름은 못 읽은 것을 없음으로 보이지 않는다', async () => {
  const doc1 = {items: [{title: '가람 계획', url: 'https://gw.example/1', date: '2026-12-20'}]};
  const part = await flow({doc: doc1, mail: {items: [], error: 'TIMEOUT'}});
  assert.match(part, /메일을 읽지 못했습니다/); assert.match(part, /가람 계획/); assert.doesNotMatch(part, /찾지 못했습니다/);
  const both = await flow({doc: {items: [], error: 'E'}, mail: {items: [], error: 'E'}});
  assert.match(both, /결재문서를 읽지 못했습니다/); assert.match(both, /메일을 읽지 못했습니다/); assert.doesNotMatch(both, /찾지 못했습니다/);
  assert.match(await flow({doc: {items: []}, mail: {items: [], error: 'E'}}), /결재문서에서는 연결된 사안 문서를 찾지 못했습니다/);
  const none = await flow({doc: {items: []}, mail: {items: []}});
  assert.match(none, />연결된 사안 문서를 찾지 못했습니다/); assert.doesNotMatch(none, /읽지 못했습니다/);
});

// ---------- G. 알림 단계 ----------
function ntf(items) {
  const marked = [], asked = [];
  const ctx = vm.createContext({URL, location: {href: 'https://gw.example/#/', origin: 'https://gw.example'}, currentKey: 'A', getUserKey: () => 'A', S: {view: 'notifications'}, esc,
    GW: {readAlert: async id => { marked.push(id); }, collect: async () => ({status: {alerts: {ok: true}}, data: {alerts: {alerts: ctx.next}}, collectedAt: '2026-12-26T00:00:00Z'})},
    pgh: (t, s = '', a = '') => t + s + a, ic: () => '', renderMain() {}, renderHead() {}, toast() {}, $: () => null, root: {},
    askConfirm: async (t, m) => { asked.push(m); return true; }});
  vm.runInContext(read('notifications-people.js') + `\nglobalThis.NTF = NTF; globalThis.view = vNotifications; globalThis.load = loadNotifications;
    globalThis.act = (name, v, el = {dataset: {}}, e = {}) => { switch (name) { ${['notificationsType', 'notificationsTag', 'notificationsReadAll'].map(n => caseText(n)).join('\n')} } };`, ctx);
  ctx.NTF.items = items;
  return Object.assign(ctx, {marked, asked});
}
const al = (id, tag, extra = {}) => ({id: String(id), type: 'EAPPROVAL', title: '문서 ' + id, head: tag ? `[${tag}] 가람` : '가람', time: '202612201000', read: false, ...extra});
const chips = html => [...html.matchAll(/data-act="notificationsTag" data-v="([^"]*)"[^>]*>([^<]*)</g)].map(m => m[2]);

test('전자결재를 고르면 안 읽음이 있는 단계만 많은 순으로 보인다', () => {
  const c = ntf([al(1, '결재종결 알림'), al(2, '결재종결'), al(3, '과접수도착'), al(4, '반려', {read: true}), al(5, ''), al(6, '', {type: 'MAIL', head: '[외부] 안내'})]);
  assert.deepEqual(chips(c.view()), [], '다른 유형에서는 보이지 않는다');
  c.act('notificationsType', 'EAPPROVAL');
  assert.deepEqual(chips(c.view()), ['모든 단계 4', '결재종결 2', '과접수도착 1']);
  c.NTF.items = Array.from({length: 12}, (_, i) => al(i, '단계' + i));
  assert.equal(chips(c.view()).length, 9, '모든 단계와 여덟 개');
  c.act('notificationsTag', '단계11');
  assert.ok(chips(c.view()).includes('단계11 1')); assert.equal(chips(c.view()).length, 9);
});

test('고른 단계의 숫자·확인 문구·실제 읽음 처리 건수가 같고 유형을 바꾸면 풀린다', async () => {
  const c = ntf([al(1, '결재종결'), al(2, '결재종결'), al(3, '과접수도착'), al(4, '결재종결', {read: true}), al(5, '결재종결', {id: ''})]);
  c.act('notificationsType', 'EAPPROVAL'); c.act('notificationsTag', '결재종결');
  const html = c.view();
  assert.ok(chips(html).includes('결재종결 2')); assert.match(html, /안 읽음 2건 읽음 처리/); assert.doesNotMatch(html, /문서 3/);
  await c.act('notificationsReadAll'); await new Promise(r => setImmediate(r));
  assert.match(c.asked[0], /'결재종결' 단계에서 .*2건을/);
  assert.deepEqual([...c.marked].sort(), ['1', '2']);
  assert.ok(chips(c.view()).includes('결재종결 0'), '고른 단계는 남아 되돌릴 수 있다');
  c.act('notificationsType', 'all');
  assert.equal(c.NTF.tag, ''); assert.match(c.view(), /문서 3/);
});

test('검색을 함께 쓰면 단계 숫자도 검색 범위로 줄고, 새로 읽어 없어진 단계는 풀린다', async () => {
  const c = ntf([al(1, '결재종결'), al(2, '결재종결'), al(3, '과접수도착')]);
  c.NTF.type = 'EAPPROVAL'; c.NTF.search = '문서 1';
  assert.deepEqual(chips(c.view()), ['모든 단계 1', '결재종결 1']); assert.match(c.view(), /안 읽음 1건 읽음 처리/);
  c.NTF.search = ''; c.NTF.tag = '결재종결'; c.next = [al(9, '과접수도착')];
  await c.load();
  assert.equal(c.NTF.tag, ''); assert.match(c.view(), /문서 9/);
});

test('기한: 달 범위와 주차는 날짜로 읽지 않고, 서류·원서 접수일은 그대로 읽는다', async () => {
  const {extractDeadline, extractAllDeadlines} = await import('../src/live/briefing.mjs'), now = new Date('2026-12-26T03:00:00Z');
  for (const s of ['1~3월 2회 교육 참가 신청 안내', '사업 기간 ~ 12월 3주', '자료 제출(10~12월 3개월분)']) { assert.equal(extractDeadline(s, now), '', s); assert.equal(extractAllDeadlines(s, now).length, 0, s); }
  for (const s of ['제출(~12월 30일)', '제출(~12월 30일까지)', '제출(~12.30.)', '기한: 12월 30일', '12월 30일(수)까지 제출']) assert.equal(extractDeadline(s, now), '2026-12-30', s);
  for (const s of ['서류 접수일: 1. 4.(월)', '원서 접수일 1. 4.', '신청서 접수일시: 2027. 1. 4.(월) 18:00']) assert.deepEqual(extractAllDeadlines(s, now).map(x => x.date), ['2027-01-04'], s);
  assert.equal(extractAllDeadlines('접수일자: 2026. 12. 26.', now).length, 0);
});
