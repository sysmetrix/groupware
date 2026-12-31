import test from 'node:test';
import assert from 'node:assert/strict';
import {rcTable, rcTime, rcApplicants, rcSelect, rcMatch, rcLetter, rcNotice, rcTodos, rcReplies, rcDay, rcMerge} from '../src/live/recruit-model.mjs';

const CSV = `\uFEFFSubmission ID,Submitted at,부서명,이름,연락처,이메일 주소,개인정보 수집·이용 동의
c,2026-12-18 05:00:00,가나센터,다길동,013,c@example.com,"동의합니다, 확인"
a,2026-12-16 05:00:00,가나센터,가길동,011,a@example.com,동의
b,2026-12-17 05:00:00,다라부,나길동,012,b@example.com,동의
a2,2026-12-19 05:00:00,가나센터,가길동,011,a2@example.com,동의`;

test('CSV의 따옴표 칸과 탭 붙여넣기를 읽는다', () => {
  assert.deepEqual(rcTable('이름,비고\n가,"쉼표, 따옴표 ""안"""'), [['이름', '비고'], ['가', '쉼표, 따옴표 "안"']]);
  assert.deepEqual(rcTable('이름\t이메일\r\n가\tg@example.com\r\n'), [['이름', '이메일'], ['가', 'g@example.com']]);
});

test('신청 시각은 여러 표기를 같은 순서로 견준다', () => {
  assert.ok(rcTime('Dec 16, 02:52 PM') < rcTime('Dec 16, 03:14 PM'));
  assert.ok(rcTime('Dec 17, 12:10 AM') < rcTime('Dec 17, 09:11 AM'));
  assert.ok(rcTime('2026. 12. 16. 오전 11:00') < rcTime('2026. 12. 16. 오후 1:00'));
  assert.equal(rcTime('어제'), null);
});

test('명단은 신청 순으로 세우고, 다시 신청한 사람은 처음 순번에 나중 주소를 쓴다', () => {
  const r = rcApplicants(CSV);
  assert.equal(r.error, '');
  assert.deepEqual(r.list.map(p => p.name), ['가길동', '나길동', '다길동']);
  assert.equal(r.list[0].email, 'a2@example.com');
  assert.deepEqual(r.merged, ['가길동']);
});

test('연락처와 메일이 모두 다르면 동명이인으로 따로 둔다', () => {
  const r = rcApplicants('이름,이메일\n가길동,a@example.com\n가길동,b@example.com\n가길동,A@example.com');
  assert.deepEqual(r.list.map(p => p.email), ['A@example.com', 'b@example.com']);
  assert.equal(new Set(r.list.map(p => p.key)).size, 2);
  assert.ok(r.notes.some(n => n.includes('확인하세요')));
});

test('제목 줄이 없으면 이유를 알린다', () => {
  assert.match(rcApplicants('가길동,a@example.com').error, /제목/);
});

test('시각이 없으면 적힌 순서를 쓰고 알린다', () => {
  const r = rcApplicants('이름\t이메일\n나길동\tb@example.com\n가길동\t틀린주소');
  assert.deepEqual(r.list.map(p => p.name), ['나길동', '가길동']);
  assert.equal(r.notes.length, 2);
});

test('정원을 늘리면 대기가 선정으로, 손으로 빼면 다음 사람이 올라온다', () => {
  const {list} = rcApplicants(CSV);
  assert.deepEqual(rcSelect(list, 2).rows.map(r => r.sel), [true, true, false]);
  assert.equal(rcSelect(list, 3).waiting, 0);
  assert.deepEqual(rcSelect(list, 2, {[list[0].key]: 'out'}).rows.map(r => r.sel), [false, true, true]);
  const forced = rcSelect(list, 1, {[list[1].key]: 'in', [list[2].key]: 'in'});
  assert.deepEqual([forced.selected, forced.over], [2, 1]);
  assert.equal(rcSelect(list, '').selected, 3);
  assert.equal(rcSelect(list, '2명').selected, 2);
});

test('직원 메일 대조: 같음, 다름, 동명이인, 없음', () => {
  const p = {name: '가길동', dept: '가나센터', email: 'x@gmail.com'};
  const hit = (dept, email) => ({name: '가길동', dept, email});
  assert.deepEqual(rcMatch(p, [hit('가나센터', 'k@example.com')]), {state: 'differs', email: 'k@example.com'});
  assert.equal(rcMatch(p, [hit('가나센터', 'X@gmail.com')]).state, 'same');
  assert.equal(rcMatch(p, [hit('마바부', 'k@example.com')]).state, 'dept');
  assert.equal(rcMatch(p, [hit('마바부', 'k@example.com'), hit('사아부', 'j@example.com')]).state, 'many');
  assert.equal(rcMatch(p, []).state, 'none');
  assert.equal(rcMatch(p, [hit('가나센터2팀', 'k@example.com')]).state, 'dept');
  assert.equal(rcMatch(p, Array.from({length: 50}, () => hit('가나센터', 'k@example.com'))).state, 'many');
});

test('안내 문안은 적은 항목만 번호를 매기고 행사명을 본문에 되풀이하지 않는다', () => {
  const form = {title: '가나 교육', when: '1. 27.', prep: '- 노트북\n선수과목', ask: '내선 000'};
  const sel = rcLetter(form, 'sel', '가나부 가길동');
  assert.equal(sel.subject, '[안내] 가나 교육 참가자 선정 안내');
  assert.ok(sel.body.includes('1. 일시: 1. 27.\n2. 사전 준비\n - 노트북\n - 선수과목'));
  assert.ok(!sel.body.includes('가나 교육') && !sel.body.includes('장소'));
  const wait = rcLetter(form, 'wait', '가나부 가길동');
  assert.match(wait.subject, /대기 안내$/);
  assert.ok(!wait.body.includes('노트북'));
});

const NOTICE = `가나부 다라팀
2031년『가나 챌린지』 참가 직원 모집 안내
직원 교육 참가자를 모집합니다.
1. 교육 개요
일 정\t
2031. 1. 29.(수) ~ 30.(목), 2일
장 소
가나센터(추후 안내)
대 상
재단 직원 20명 (선착순)
2. 신청 방법
신청 기간 2030. 12. 17.(화) ~ 12. 29.(일)
3. 사전 준비
선행 과제 선수과목을 2031. 1. 26.(일)까지 이수해 주세요. (사전 학습 기간 1. 12.(일) ~ 26.(일))
준비물 노트북
4. 유의사항
- 전체 참석
문의 가나부 (내선 000)
첨부파일 1개
댓글
2032년 모집 안내를 또 합니다 정원 99명`;

test('모집 게시글에서 행사명·일정·정원·준비·마감을 읽고 댓글은 읽지 않는다', () => {
  const n = rcNotice(NOTICE);
  assert.equal(n.title, '2031년 가나 챌린지');
  assert.equal(n.when, '2031. 1. 29.(수) ~ 30.(목), 2일');
  assert.equal(n.where, '가나센터(추후 안내)');
  assert.equal(n.cap, '20');
  assert.equal(n.ask, '가나부 (내선 000)');
  assert.deepEqual([n.start, n.end, n.preDue, n.preStart], ['2031-01-29', '2031-01-30', '2031-01-26', '2031-01-12']);
  assert.match(n.prep, /선수과목.*\n준비물 노트북/s);
  assert.equal(n.care, '전체 참석');
  assert.deepEqual(rcNotice('오늘 점심 안내'), {});
});

test('해를 안 적은 마감이 교육일보다 뒤 달이면 전해로 본다', () => {
  assert.equal(rcNotice('일정 2031. 1. 5.\n3. 사전 준비\n12. 29.까지 이수').preDue, '2030-12-29');
});

test('해를 넘기는 일정, 해를 적은 학습 기간, 안내 문장을 바르게 읽는다', () => {
  const n = rcNotice('일정 확인 후 신청 바랍니다\n문의 사항은 아래를 참고하세요\n일정 2030. 12. 30. ~ 1. 2.\n대상\n직원 30명\n사전 준비\n사전 학습 기간 2030. 12. 1. ~ 20.\n유의사항\n전체 참석\n문의 가나부');
  assert.deepEqual([n.start, n.end, n.preStart, n.cap, n.ask], ['2030-12-30', '2031-01-02', '2030-12-01', '30', '가나부']);
  assert.ok(!n.prep.includes('전체 참석'));
  assert.equal(rcNotice('일정 2031. 2. 30.').start, undefined);
});

test('할 일은 지난 날을 빼고 주말을 피한다', () => {
  const form = {title: '가나 챌린지', preStart: '2031-01-12', preDue: '2031-01-26', start: '2031-01-29', end: '2031-01-30'};
  const list = rcTodos(form, '2031-01-20');
  assert.deepEqual(list.map(x => [x.id, x.due]), [['remind', '2031-01-24'], ['check', '2031-01-27'], ['ready', '2031-01-28'], ['report', '2031-02-06']]);
  assert.equal(new Set(list.map(x => x.key)).size, 4);
  assert.deepEqual(rcTodos({title: ''}, ''), []);
  assert.equal(rcDay('2031-01-26'), '1. 26.(일)');
});

test('회신은 보낸 주소로 맞추고, 주소가 없으면 이름이 하나뿐인 회신 제목만 맞춘다', () => {
  const rows = [{key: 'a', name: '가길동', addrs: ['A@example.com']}, {key: 'b', name: '나길동', addrs: ['b@example.com']}, {key: 'c', name: '다길동', addrs: ['c@example.com']}];
  const sent = '[안내] 가나 챌린지 참가자 선정 안내';
  const got = rcReplies(rows, [
    {uid: '1', box: 'INBOX', fromEmail: 'a@example.com', from: '가길동', subject: `RE: ${sent}`, date: '2031-01-13', attach: false},
    {uid: '6', box: 'INBOX', fromEmail: 'b@example.com', from: '나길동', subject: '다른 교육 선수과목 수료 화면', date: '2031-01-14', attach: true},
    {uid: '7', box: '보낸메일함', from: '다길동', subject: `RE: ${sent}`, date: '2031-01-15'},
    {uid: '2', box: 'INBOX', fromEmail: 'a@example.com', from: '가길동', subject: '가나 챌린지 선수과목 수료 화면', date: '2031-01-14', attach: true},
    {uid: '3', box: 'INBOX', fromEmail: 'x@example.com', from: '나길동', subject: `RE: ${sent}`, date: '2031-01-14', attach: true},
    {uid: '4', box: 'INBOX', from: '다길동', subject: `RE: ${sent}`, date: '2031-01-14'},
    {uid: '5', box: 'SENT', fromEmail: 'b@example.com', from: '나길동', subject: `RE: ${sent}`, date: '2031-01-14'},
  ], '가나 챌린지', sent);
  assert.deepEqual(Object.keys(got), ['a', 'c']);
  assert.deepEqual([got.a.uid, got.a.attach, got.c.attach], ['2', true, null]);
});

test('미이수자 안내는 마감일과 선수과목 줄만 싣는다', () => {
  const r = rcLetter({title: '가나', preDue: '2031-01-26', prep: '선수과목 이수\n노트북'}, 'remind', '가나부');
  assert.match(r.subject, /선수과목 이수 확인 요청$/);
  assert.ok(r.body.includes('1. 26.(일)까지') && r.body.includes(' - 선수과목 이수') && !r.body.includes('노트북'));
});

test('명단이 있는 같은 모집이면 늘린 정원처럼 이미 적은 값을 지키고, 빈 칸만 채운다', () => {
  const info = {title: '가나', cap: '20', where: '가나센터'};
  assert.deepEqual(rcMerge({title: '가나', cap: '24', where: ''}, info, true), {apply: {title: '가나', where: '가나센터'}, held: ['cap']});
  assert.deepEqual(rcMerge({cap: '24'}, info, false), {apply: info, held: []});
});
