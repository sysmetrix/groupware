// 원래 화면의 문서·메일에서 할 일로 잇는 순수 계산(src/live/flow-model.mjs). 자료는 모두 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {flowWhen, flowWhenFrom, flowSameLink, flowLinked, flowFind, flowMailMatch} from '../src/live/flow-model.mjs';

const NOW = new Date('2026-12-26T10:00:00+09:00'); // 토요일
const when = (text, now = NOW) => { const r = flowWhen(text, now); return r && [r.date, r.time, r.deadline]; };

test('제목의 마감 날짜를 읽는다', () => {
  assert.deepEqual(flowWhen('(전략실)12월 1차 시간외근무 확인 및 주당근무시간 작성 요청(~12/16(수) 11:00)', NOW),
    {date: '2026-12-16', time: '11:00', deadline: true, past: true, label: '12/16(수) 11:00'});
  assert.deepEqual(flowWhen('2027년 상반기 부천 청년정책체험단 세부 운영계획 회신 및 홍보 협조 요청(~1.11.)', NOW),
    {date: '2027-01-11', time: '', deadline: true, past: false, label: '2027. 1/11(월)'});
  assert.deepEqual(when('12월 30일(수)까지 제출'), ['2026-12-30', '', true]);
  assert.deepEqual(when('12. 30.(수) 18시까지'), ['2026-12-30', '18:00', true]);
  assert.deepEqual(when('제출: 1월 5일 오후 2시'), ['2027-01-05', '14:00', true]);
  assert.equal(flowWhen('12/30 18:00까지', NOW).label, '12/30(수) 18:00');
});

test('마감이 아닌 날짜와 말로 쓴 날짜', () => {
  assert.deepEqual(when('1. 5.(화) 14:00 회의'), ['2027-01-05', '14:00', false]);
  assert.deepEqual(when('2027.1.5.'), ['2027-01-05', '', false]);
  assert.deepEqual(when('다음주 금요일 오후 2시 회의'), ['2027-01-01', '14:00', false]);
  assert.deepEqual(when('2026-12-28 간담회'), ['2026-12-28', '', false]);
  assert.deepEqual(when('내일 점검'), ['2026-12-27', '', false]);
});

test('날짜처럼 보이기만 하는 글은 읽지 않는다', () => {
  for (const text of ['12월 1차 시간외근무', '2026년 3분기 KPI', '2027년 주요업무계획', '제3회 1.5배 확대', 'v1.12.3 배포', '전략경영실-9664',
    '문서번호 2026-12', '3/4분기 실적', '실적 제출 3/4분기', '12월 실적', '1,500,000원', '2.(전략경영실)2026.12.(12월 1차 실적)', '리빙랩 5일차', '일정 안내', '내일배움카드 안내', '', null]) {
    assert.equal(flowWhen(text, NOW), null, String(text));
  }
});

test('연도 넘김: 넉 달 전까지는 지난 날짜, 그보다 오래면 다음 해', () => {
  assert.equal(flowWhen('11/1까지', NOW).date, '2026-11-01');
  assert.equal(flowWhen('9. 30.자 공문', NOW).date, '2026-09-30');
  assert.equal(flowWhen('(~6. 30.)', NOW).date, '2027-06-30');
  const jan = new Date('2027-01-03T09:00:00+09:00');
  assert.deepEqual([flowWhen('12/30까지', jan).date, flowWhen('12/30까지', jan).past, flowWhen('12/30까지', jan).label], ['2026-12-30', true, '2026. 12/30(수)']);
  assert.equal(flowWhen('12/26 09:00까지', NOW).past, true);
  assert.equal(flowWhen('12/26 11:00까지', NOW).past, false);
  assert.equal(flowWhen('12/26까지', NOW).past, false);
});

test('여러 마감 가운데 지나지 않은 가장 가까운 것', () => {
  assert.equal(flowWhen('접수 ~12/1, 보완 ~1/8, 최종 ~12/31', NOW).date, '2026-12-31');
  assert.equal(flowWhen('교육 12/28~12/30', NOW).date, '2026-12-30');
});

test('출처 순서: 지나지 않은 마감, 첫 출처의 날짜, 지난 날짜', () => {
  const title = text => ({text, from: '제목'}), body = text => ({text, from: '본문', body: true});
  assert.equal(flowWhenFrom([title('12/28 간담회'), body('참가 신청서는 12/30까지 보내 주세요')], NOW).from, '본문');
  assert.equal(flowWhenFrom([title('12/28 간담회'), body('지난 1/5 회의 결과입니다')], NOW).date, '2026-12-28');
  assert.equal(flowWhenFrom([title('간담회 안내'), body('행사는 1. 5.(화)에 엽니다')], NOW), null);
  assert.equal(flowWhenFrom([title('간담회 안내'), body('~1/15 1차, ~1/8 2차')], NOW).date, '2027-01-08');
  const old = flowWhenFrom([title('제출 요청(~12/16)'), body('행사는 1/5입니다')], NOW);
  assert.deepEqual([old.date, old.past, old.from], ['2026-12-16', true, '제목']);
  assert.equal(flowWhenFrom([], NOW), null);
});

const docUrl = id => `https://gw.bwyf.or.kr/#/popup?MicroModuleCode=ea&diKeyCode=${id}&callComp=UCAP001`;

test('같은 문서·메일 판정', () => {
  assert.equal(flowSameLink({t: 'doc', k: 'u:12'}, {t: 'doc', k: 'sub:12'}), true);
  assert.equal(flowSameLink({t: 'doc', k: 'pending:x', u: docUrl(12)}, {t: 'doc', k: 'u:12'}), true);
  assert.equal(flowSameLink({t: 'doc', k: 'u:12'}, {t: 'doc', u: docUrl(123)}), false);
  assert.equal(flowSameLink({t: 'mail', uid: '7'}, {t: 'mail', uid: 7, mb: 'INBOX'}), true);
  assert.equal(flowSameLink({t: 'mail', k: 'mail:INBOX:7'}, {t: 'mail', uid: '7'}), true);
  assert.equal(flowSameLink({t: 'mail', uid: '7', mb: '보관'}, {t: 'mail', uid: '7'}), false);
  assert.equal(flowSameLink({t: 'mail', uid: '12'}, {t: 'doc', k: 'u:12'}), false);
  assert.equal(flowSameLink({t: 'doc', ti: '가'}, {t: 'doc', ti: '가'}), false);
});

const todo = (id, extra = {}) => ({id, title: id, due: '', done: false, broken: false, memo: '', meta: {}, ...extra});

test('이어진 할 일: 연결·키·메모 주소, 열린 것과 빠른 기한 먼저', () => {
  const link = {t: 'doc', k: 'u:55'};
  const list = [
    todo('done', {done: true, due: '2026-12-01', meta: {ln: [{t: 'doc', k: 'u:55'}]}}),
    todo('nodue', {meta: {k: 'u:55'}}),
    todo('memo', {due: '2027-01-02', memo: `원문 ${docUrl(55)}`}),
    todo('other', {memo: docUrl(555)}),
    todo('broken', {broken: true, meta: {k: 'u:55'}}),
    todo('ln', {due: '2026-12-29', meta: {ln: [{t: 'doc', k: 'sub:55'}]}}),
  ];
  const before = JSON.stringify(list);
  assert.deepEqual(flowLinked(list, link).map(t => t.id), ['ln', 'memo', 'nodue', 'done']);
  assert.equal(JSON.stringify(list), before);
});

test('할 일 고르기: 낱말 모두 일치, 빈 검색은 제목이 겹치는 것 먼저', () => {
  const list = [
    todo('a', {title: '물품 구입', due: '2026-12-27'}),
    todo('b', {title: '청년 정책 체험단 모집', due: '2027-01-30', memo: '홍보문 초안'}),
    todo('c', {title: '2027년 협조 요청 정리'}),
    todo('d', {title: '체험단 홍보', done: true}),
    todo('e', {title: '체험단 설정', meta: {pol: {}}}),
  ];
  const before = JSON.stringify(list);
  assert.deepEqual(flowFind(list, '체험단홍보문').map(t => t.id), []);
  assert.deepEqual(flowFind(list, '체험 단 홍보문').map(t => t.id), ['b']);
  assert.deepEqual(flowFind(list, '청년정책').map(t => t.id), ['b']);
  assert.deepEqual(flowFind(list, '', {link: {ti: '2027년 청년 정책 체험단 협조 요청 안내'}}).map(t => t.id), ['b', 'a', 'c']);
  assert.deepEqual(flowFind(list, '', {limit: 1}).map(t => t.id), ['a']);
  assert.equal(JSON.stringify(list), before);
});

test('원래 메일 화면의 메일 찾기', () => {
  const rec = (uid, extra = {}) => ({uid, box: 'INBOX', subject: '자료 요청', from: '김시험', fromEmail: 'test1@example.org', date: '2026-12-14 18:13:40', ...extra});
  const ask = {subject: ' 자료  요청 ', from: '김시험 <test1@example.org>', at: '2026-12-14 18:13'};
  const one = [rec('1'), rec('2', {date: '2026-12-14 18:14:00'}), rec('3', {subject: '다른 제목'})];
  assert.equal(flowMailMatch(one, ask).uid, '1');
  assert.equal(flowMailMatch([rec('1'), rec('1')], ask).uid, '1');
  assert.equal(flowMailMatch([rec('1'), rec('4', {fromEmail: 'test2@example.org'})], ask).uid, '1');
  assert.equal(flowMailMatch([rec('1'), rec('5')], ask), null);
  assert.equal(flowMailMatch(one, {...ask, at: ''}), null);
  assert.equal(flowMailMatch([rec('6', {subject: '', date: '2026-12-14 (월) 오후 6:13'})], {...ask, subject: '(제목없음)'}).uid, '6');
  assert.equal(flowMailMatch([rec('7', {subject: '(제목 없음)'})], {...ask, subject: ''}).uid, '7');
});

test('날짜 뒤의 요일, 기간의 끝날, 다음 달을 바르게 읽는다', () => {
  assert.deepEqual(when('1월 8일 금요일까지 제출'), ['2027-01-08', '', true]);
  assert.deepEqual(when('제출기한 2027-01-15 금요일까지'), ['2027-01-15', '', true]);
  assert.deepEqual(when('1월 28일부터 30일까지 휴관'), ['2027-01-30', '', true]);
  assert.deepEqual(when('다음달 5일까지'), ['2027-01-05', '', true]);
  assert.deepEqual(when('익월 10일까지', new Date('2027-01-04T09:00:00+09:00')), ['2027-02-10', '', true]);
  assert.equal(when('매월 5일까지 납부'), null);
});

test('마감이라고 분명히 적은 날짜를 앞세우고, 분수는 날짜로 보지 않는다', () => {
  assert.deepEqual(when('1월 8일까지 제출(1월 5일 설명회)'), ['2027-01-08', '', true]);
  assert.deepEqual(when('성과공유회에 초대합니다 (1/27, 예시홀)'), ['2027-01-27', '', false]);
  assert.deepEqual(when('26. 12. 31.까지'), ['2026-12-31', '', true]);
  for (const s of ['대금 1/3 지급', 'A동 1/2층 안내']) assert.equal(when(s), null, s);
});

test('오래된 글의 상대 날짜는 쓴 날에서 세고, 쓴 날을 모르면 읽지 않는다', () => {
  assert.deepEqual([flowWhen('내일까지 회신', NOW, '2026-12-22 18:00').date, flowWhen('내일까지 회신', NOW, '2026-12-22 18:00').past], ['2026-12-23', true]);
  assert.equal(flowWhen('4/10까지 제출', NOW, '2026-03-20').date, '2026-04-10');
  assert.equal(flowWhen('내일까지 회신', NOW, null), null);
  assert.equal(flowWhen('1/8까지 회신', NOW, null).date, '2027-01-08');
});

test('이미 뽑아 둔 마감은 문장을 다시 읽지 않고 쓴다', () => {
  const w = flowWhenFrom([{text: '협조 요청', from: '제목'}, {from: '본문', body: true, dues: [{date: '2026-11-25', time: ''}, {date: '2027-02-26', time: '18:00'}]}], NOW);
  assert.deepEqual([w.date, w.time, w.from], ['2027-02-26', '18:00', '본문']);
});

test('연초 짧은 날짜, 지난 마감 뒤의 새 마감, 일요일, 달을 넘는 기간', () => {
  assert.deepEqual(when('제출기한: 1/4'), ['2027-01-04', '', true]);
  assert.deepEqual(when('회신 기한 1/3'), ['2027-01-03', '', true]);
  assert.deepEqual(when('1/4 오전 10시 회의'), ['2027-01-04', '10:00', false]);
  assert.deepEqual(when('12.24.까지 미제출 자료 제출 요청(1. 8.)'), ['2027-01-08', '', true]);
  assert.deepEqual(when('1월 10일 일요일 18시까지 제출'), ['2027-01-10', '18:00', true]);
  assert.deepEqual(when('12월 30일~2일까지 접수'), ['2027-01-02', '', true]);
});

test('일정으로 만들 때는 신청 마감이 아니라 행사 날을 쓴다', () => {
  const src = [{text: '예시 인증 세미나(2/3) 신청 안내', from: '제목'}, {text: '1/27까지 신청해 주세요. 일시: 2027년 2월 3일(수) 14:00', from: '본문', body: true}];
  const todo = flowWhenFrom(src, NOW), event = flowWhenFrom(src, NOW, {event: true});
  assert.deepEqual([todo.date, todo.deadline], ['2027-01-27', true]);
  assert.deepEqual([event.date, event.time, event.deadline, event.from], ['2027-02-03', '14:00', false, '제목']);
  const body = flowWhenFrom([{text: '설명회 안내', from: '제목'}, src[1]], NOW, {event: true});
  assert.deepEqual([body.date, body.time, body.from], ['2027-02-03', '14:00', '본문']);
  assert.equal(flowWhenFrom([{text: '자료 제출(~1/8)', from: '제목'}], NOW, {event: true}).date, '2027-01-08', '행사 날이 없으면 마감');
});
