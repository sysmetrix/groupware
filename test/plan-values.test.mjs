// v1.52: AI 업무 지시창의 운영계획 지시에서 일시·장소·대상·인원·참가비·예산을 읽어 계획서 칸에 넣는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as B from '../src/live/briefing.mjs';

const read = f => readFileSync(new URL('../src/live/' + f, import.meta.url), 'utf8');

test('지시문에서 확실한 값만 읽는다', () => {
  assert.deepEqual(B.planValuesFromText('12월 10일 오후 2시~4시 청소년센터 강당에서 『겨울 진로캠프』 운영계획 기안해 줘. 대상 중학생 30명, 참가비 무료'),
    {name: '겨울 진로캠프', when: '12월 10일 오후 2시~4시', place: '청소년센터 강당', target: '중학생', people: '30명', fee: '무료'});
  assert.deepEqual(B.planValuesFromText('2026.12.15(화) 10시부터 12시까지 발대식 운영계획 작성, 장소는 본관 3층 회의실, 예산 130만원'),
    {when: '2026.12.15(화) 10시~12시', place: '본관 3층 회의실', budget: '130만원'});
  assert.deepEqual(B.planValuesFromText('「동아리 발표회」 운영계획 써줘 일시: 12/20 14:00~17:00, 참가비 5,000원'),
    {name: '동아리 발표회', when: '12/20 14:00~17:00', fee: '5,000원'});
  assert.deepEqual(B.planValuesFromText('운영계획 만들어줘'), {}, '값이 없으면 아무것도 채우지 않는다');
  assert.deepEqual(B.planValuesFromText(''), {});
  assert.equal(B.planValuesFromText('참가비 없이 진행').fee, '없음');
  assert.equal(B.planValuesFromText('2026-12-15 10시 발대식').when, '2026-12-15 10시');
});

test('검토 지적: 날짜·장소·인원을 엉뚱한 칸에 넣지 않고, 낱말 첫머리를 지우지 않는다', () => {
  assert.deepEqual(B.planValuesFromText('대상 3-5학년 30명 운영계획'), {target: '3-5학년', people: '30명'}, '3-5학년은 날짜가 아니다');
  assert.deepEqual(B.planValuesFromText('문의 010-1234-5678 운영계획'), {}, '전화번호는 날짜가 아니다');
  assert.deepEqual(B.planValuesFromText('13월 40일 행사'), {}, '없는 날짜');
  assert.deepEqual(B.planValuesFromText('장소를 알려 줘'), {});
  assert.deepEqual(B.planValuesFromText('장소: 해운대 문화센터 강당, 대상 해양 종사자 20명'), {place: '해운대 문화센터 강당', target: '해양 종사자', people: '20명'});
  assert.equal(B.planValuesFromText('2명의 강사가 12월 3일 진행').people, undefined);
  assert.equal(B.planValuesFromText('장소 강당으로 운영합니다').place, '강당');
  assert.equal(B.planValuesFromText('장소 섭외해 줘').place, undefined);
  assert.equal(B.planValuesFromText('대상 2명의 강사').people, undefined);
  assert.equal(B.planValuesFromText('1.2차 회의 운영계획').when, undefined);
  assert.equal(B.planValuesFromText('12.10(수) 운영').when, '12.10(수)');
});

const SK = () => ({lines: ['1. 관련입니다.', '2. 캠프를 다음과 같이 운영하고자 합니다.', '  가. 사 업 명: 캠프', '  나. 운영일시: ', '  다. 운영장소: 지난 장소', '  라. 참여대상: ', '  마. 주요내용: ', '  바. 소요예산: ', '', '붙임  운영계획서 1부.  끝.'], text: '', hang: []});

test('빈 칸은 채우고, 지난 값은 지시 값으로 바꾸며 알린다', () => {
  const r = B.applyPlanValues(SK(), {when: '12월 10일 오후 2시~4시', place: '청소년센터 강당', target: '중학생', people: '30명', budget: '130만원'});
  assert.equal(r.lines[3], '  나. 운영일시: 12월 10일 오후 2시~4시');
  assert.equal(r.lines[4], '  다. 운영장소: 청소년센터 강당');
  assert.equal(r.lines[5], '  라. 참여대상: 중학생 30명', '인원 칸이 없으면 대상 칸에 붙인다');
  assert.equal(r.lines[7], '  바. 소요예산: 130만원');
  assert.deepEqual(r.replaced, ['장소']);
  assert.ok(r.notes.some(n => /지난 계획서의 장소 값을 지시한 값으로/.test(n)));
  assert.equal(r.text, r.lines.join('\r\n'));
  assert.equal(r.hang.length, r.lines.length);
});

test('참가비 칸이 없으면 대상 뒤에 새 칸을 넣고 가나다를 다시 매긴다', () => {
  const r = B.applyPlanValues(SK(), {fee: '무료'});
  assert.deepEqual(r.lines.slice(2, 9), ['  가. 사 업 명: 캠프', '  나. 운영일시: ', '  다. 운영장소: 지난 장소', '  라. 참여대상: ', '  마. 참 가 비: 무료', '  바. 주요내용: ', '  사. 소요예산: ']);
  assert.ok(r.filled.includes('참가비'));
  assert.equal(r.lines[0], '1. 관련입니다.', '관련 문서 줄은 그대로');
  assert.equal(r.lines.at(-1), '붙임  운영계획서 1부.  끝.');
});

test('넣을 칸이 없는 값은 버리지 않고 알린다, 값이 없으면 뼈대를 그대로 둔다', () => {
  const sk = {lines: ['1. 관련입니다.', '2. 본문입니다.'], text: '', hang: []};
  const r = B.applyPlanValues(sk, {place: '강당', fee: '무료'});
  assert.deepEqual(r.lines, sk.lines);
  assert.ok(r.notes.some(n => /장소 강당/.test(n)));
  assert.ok(r.notes.some(n => /참가비 무료/.test(n)));
  assert.deepEqual(B.applyPlanValues(SK(), {}).lines, SK().lines);
  assert.equal(B.applyPlanValues(null, {place: '강당'}), null);
});

test('지시창 → 계획서 창 연결: 지시문을 1분만 들고 가 한 번 쓰고 지운다', () => {
  const con = read('wc/chat/command-console.js');
  assert.match(con, /case 'plan': S\.planHint = \{text: q, at: Date\.now\(\)\}; closeOverlay\(\); autoStartDraft\('plan'\)/);
  const pd = read('wc/drafting/plan-draft.js');
  assert.match(pd, /Date\.now\(\) - S\.planHint\.at < 60000/);
  assert.match(pd, /S\.planHint = null;/);
  assert.match(pd, /R\.applyPlanValues\(sk, hintVals\)/);
  assert.match(pd, /id="plHint" role="status"/, '넣은 값을 창 위에 알린다');
});
