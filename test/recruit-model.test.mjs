import test from 'node:test';
import assert from 'node:assert/strict';
import {rcTable, rcTime, rcApplicants, rcSelect, rcMatch, rcLetter} from '../src/live/recruit-model.mjs';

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
