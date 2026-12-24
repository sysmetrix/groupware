import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as CU from '../src/live/card-usage.mjs';
import {chatIntent} from '../src/live/chat.mjs';

// v1.77: 지출 점검 보고. 2026-12-06 실제 자료에서 찾은 다섯 경우를 그대로 시험한다(이름·금액은 실제 문서).
const doc = (docNo, title, date, extra = {}) => ({id: docNo || title, docNo, title, date, ...extra});
const pending = [
  {...doc('전략경영실-5615', '2026년 부천시 청년 연합 교류활동 예산 지급 건의', '2026-08-04'), kind: '지급 건의', amount: 700000, expenseTitle: '2026년 부천시 청년 연합 교류활동 예산 지급'},
  {...doc('', '2026년 유스 거버넌스 보상금 지급 건의', '2026-11-27'), kind: '지급 건의', amount: 201800, expenseTitle: '2026년 유스 거버넌스 보상금 지급'},
  {...doc('전략경영실-8457', '2026년 청소년·청년 성장과 참여 자문회의 운영비 지급 건의', '2026-11-20'), kind: '지급 건의', amount: 100000, expenseTitle: '2026년 청소년·청년 성장과 참여 자문회의 운영비 지급'},
  {...doc('전략경영실-8776', '2026년「청년 참여 사회혁신 소셜리빙랩」프로젝트 운영물품3 구입', '2026-12-01'), kind: '물품매입 품의', amount: 0, expenseTitle: '2026년「청년 참여 사회혁신 소셜리빙랩」프로젝트 운영물품3 구입비 지급'},
];
const docs = [
  doc('전략경영실-5809', '2026년 부천시 청년 연합 교류활동 예산 지급 건의(변경)', '2026-08-11'),
  doc('', '2026년「청년 참여 사회혁신 소셜리빙랩」프로젝트 운영물품3 구입비 지급', '2026-12-01', {form: '지출결의서(기안미포함)(A10)', refs: ['전략경영실-8618(2026. 11. 25., "…")']}),
];
const cards = [
  {date: '20261204', place: '금메달', amount: 100000, approvalNo: '76447938', card: '(정책)법인카드3582', status: 'open'},
  {date: '20261130', place: '트레이더스부천점', amount: 201520, approvalNo: '53194352', card: '(정책)법인카드1838', status: 'open'},
  {date: '20261202', place: '우정사업본부(우체국)', amount: 4000, approvalNo: '30983995', card: '(정책)법인카드3582', status: 'open'},
  {date: '20260305', place: '이마트', amount: -106330, approvalNo: '1', card: 'x', status: 'open'},
  {date: '20260115', place: '오래된 카드', amount: 9000, approvalNo: '2', card: 'x', status: 'open'},
  {date: '20261201', place: '끝난 카드', amount: 5000, approvalNo: '3', card: 'x', status: 'done'},
];
const submitted = [
  {docNo: '전략경영실-8693', title: '2026년 유스 거버넌스 보상금 지급 건의', status: '결재완료(이은경)'},
  {docNo: '전략경영실-8784', title: '2026년「청년 참여 사회혁신 소셜리빙랩」프로젝트 운영물품3 구입비 지급', status: '결재완료(이은경)'},
];

test('지출 점검: 대체된 건의·중복 품의·카드 후보·작성 가능·이어지지 않은 카드를 가른다', () => {
  const r = CU.exaReport({pending, docs, cards, submitted, expenses: [{date: '20261206', seq: 3, title: '시험', state: 'waiting'}], today: '20261206'});
  const by = t => r.items.filter(x => x.type === t);
  assert.equal(by('superseded')[0].doc.docNo, '전략경영실-5615');
  assert.match(by('superseded')[0].why, /전략경영실-5809/);
  assert.match(by('duplicate')[0].why, /전략경영실-8784/);
  assert.equal(by('candidate')[0].doc.docNo, '전략경영실-8693'); // 학습 자료에 번호가 없어도 상신 문서에서 채운다
  assert.equal(by('candidate')[0].card.approval, '53194352');
  assert.equal(by('ready')[0].card.approval, '76447938');
  assert.deepEqual(by('card').map(x => x.card.approval), ['30983995']); // 음수·45일 지난·결의 끝난 카드는 빼고, 이어진 카드도 뺀다
  assert.equal(by('stuck').length, 1);
  assert.equal(r.decide, 4); assert.equal(r.todo, 2);
  assert.deepEqual(r.items.slice(0, r.decide).map(x => x.level), Array(r.decide).fill('decide'));
});

test('지출 점검: 숨긴 항목은 빠지고, 결재 중인 건의는 결의 차례가 아니다', () => {
  const r = CU.exaReport({pending, docs, cards, submitted: [...submitted.slice(1), {docNo: '전략경영실-8693', title: '2026년 유스 거버넌스 보상금 지급 건의', status: '진행중'}], ignore: ['card:30983995', 'doc:전략경영실-5615'], today: '20261206'});
  assert.ok(!r.items.some(x => x.key === 'card:30983995' || x.key === 'doc:전략경영실-5615'));
  assert.ok(!r.items.some(x => x.doc && /보상금/.test(x.doc.title)));
  assert.equal(r.hidden, 2);
  assert.ok(r.items.some(x => x.type === 'card' && x.card.approval === '53194352')); // 보상금이 빠지면 그 카드는 이어지지 않은 카드
});

test('대화: "지출 점검해줘"·"결의서 쓸 차례"는 점검 보고, 카드 질문과 작성 요청은 그대로', () => {
  assert.equal(chatIntent('지출 점검해줘').tool, 'get_expense_audit');
  assert.equal(chatIntent('결의서 쓸 차례인 거 있어?').tool, 'get_expense_audit');
  assert.equal(chatIntent('결의 안 한 카드 있어?').tool, 'get_unresolved_evidence');
  assert.notEqual(chatIntent('지출결의서 써줘').tool, 'get_expense_audit');
});

test('지출 점검은 읽기만 하고 홈·브리핑·지급 문서에서 열린다', () => {
  const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
  const src = read('wc/budget/expense-audit.js');
  assert.match(src, /kind: 'read'/);
  assert.doesNotMatch(src, /tempSaveDoc|expAutoRun|AUTO\.allow/);
  assert.match(read('wc/home/home-cards.js'), /data-act="expAudit"/);
  assert.match(read('wc/chat/tools-more.js'), /지출 점검: 먼저 판단할 일/);
  assert.match(read('wc/drafting/payment-goods.js'), /data-act="expAudit"/);
  const m = JSON.parse(read('wc/manifest.json')), list = JSON.stringify(m);
  assert.ok(list.indexOf('budget/etax.js') < list.indexOf('budget/expense-audit.js')); // 대화 도구 등록부(chat) 뒤에 실려야 한다
});

test('카드 자료를 읽지 못했으면 결의서가 없다고 단정하지 않는다', () => {
  const p = [{docNo: '예시부서-1', title: '예시 건의', date: '2026-10-01', amount: 1000, expenseTitle: '예시'}];
  const bad = CU.exaReport({pending: p, today: '20261205', cardsRead: false});
  assert.deepEqual([bad.items[0].type, bad.items[0].level, bad.decide], ['unread', 'wait', 0]); assert.match(bad.items[0].why, /확인하지 못했습니다/);
  assert.equal(CU.exaReport({pending: p, today: '20261205'}).items[0].type, 'pending');
});
