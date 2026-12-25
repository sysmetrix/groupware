import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../src/live/wc/drafting/result-body.js', import.meta.url), 'utf8');
const build = vm.runInNewContext(`${src}\nresultReviewedBody`);
const plan = {title:'모의 행사 운영계획', docNo:'모의-1', body:'계획인원 200명, 예산 9,999,999원'};

test('결과보고는 허용한 서식의 순서만 재사용하고 과거 값과 계획값을 복사하지 않는다', () => {
  const past = {title:'다른 행사 결과보고', body:'2. 아래와 같이 보고합니다.\r\n  가. 장 소： 과거의 회의실\r\n  나. 참석 인원: 777명\r\n  다. 임의 담당자: 이전직원\r\n  라. 참석 인원: 888명\r\n  마. 예산: 777,000원\r\n붙임 옛 파일 1부. 끝.'};
  const out = build(plan, ['','신청자가 확인한 장소',0,'0원',''], past);
  assert.match(out.text,/^1\. 모의-1호와 관련입니다\.\n2\. 모의 행사 운영 결과를 다음과 같이 보고합니다\./);
  // 과거 문서의 순서(장소→참석 인원)는 지키고, 그 문서에 없던 일시는 표준 자리(맨 앞)에
  assert.match(out.text,/가\. 일시: \[실적 확인 필요\]\n  나\. 장소: 신청자가 확인한 장소\n  다\. 참석 인원: 0/);
  assert.match(out.text,/라\. 집행 금액: 0원/);
  assert.doesNotMatch(out.text,/777|888|이전직원|옛 파일|200명|9,999,999원|과거의 회의실/);
  assert.equal(out.text.match(/확인 필요\]/g)?.length,2);
  assert.equal(out.lines.length,out.hang.length); assert.equal(out.lines.join('\n'),out.text);
  assert.match(out.notes[0],/항목명과 순서 2개/);
});

test('결과보고가 아닌 이전 문서는 형식 근거가 아니며, 미확인 실적·참조번호를 명시한다', () => {
  const out = build({}, [undefined, null, NaN, {}, false], {title:'행사 계획',body:'가. 장소: 앞으로 갈 장소'});
  assert.match(out.lines[0],/근거 문서번호 확인 필요/);
  assert.match(out.lines[2],/가\. 일시:/);
  assert.equal(out.text.match(/\[실적 확인 필요\]/g).length,5);
  assert.match(out.notes[0],/표준/);
  assert.doesNotMatch(out.text,/앞으로 갈 장소|\[object Object\]|undefined|NaN|false/);
});

test('참가 계획의 결과보고는 시행일 관례와 참가 항목명을 쓴다', () => {
  const out = build({title:'2026년「모의 포럼」참가계획', docNo:'모의-7', runday:'모의-7(2026.10.21)'}, ['10. 27.','도서관','9명','0원','공유'], {title:'다른 행사 결과보고', body:'  가. 운영 장소: 옛 장소\r\n  나. 참가 인원: 1명'});
  assert.match(out.lines[1], /^2\. 2026년「모의 포럼」 참가 결과를 다음과 같이 보고합니다\.$/);
  assert.match(out.text, /가\. 일시: 10\. 27\.\n  나\. 참가 장소: 도서관\n  다\. 참가 인원: 9명\n  라\. 집행 금액: 0원/);
  assert.doesNotMatch(out.text, /실제/);
  assert.doesNotMatch(out.text, /운영 장소|옛 장소|「.*「/);
  assert.equal(out.lines.at(-1), '붙임  결과보고서 1부.  끝.');
});

test('운영계획서에 가·나·다 항목이 있으면 그대로 이어받고 붙임 문구를 붙인다', () => {
  const planWithItems = {
    title: '2026년『청년 포럼』 운영계획',
    docNo: '전략경영실-100',
    body: '1. 전략경영실-10(2026. 1. 2.)호와 관련입니다.\r\n2. 다음과 같이 운영하고자 합니다.\r\n  가. 사 업 명: 2026년『청년 포럼』\r\n  나. 운영일정: 2026. 11. 1.(일) 14:00~16:00\r\n  다. 운영장소: 대강당\r\n  라. 참가인원: 50명 ※ 선착순\r\n  마. 소요예산: 비예산\r\n\r\n붙임  운영계획서 1부.  끝.',
  };
  const out = build(planWithItems, ['', '소강당', '48명', '', ''], null);
  assert.equal(out.lines[2], '  가. 사 업 명: 2026년『청년 포럼』');
  assert.equal(out.lines[3], '  나. 운영일정: 2026. 11. 1.(일) 14:00~16:00');
  assert.equal(out.lines[4], '  다. 운영장소: 소강당');
  assert.equal(out.lines[5], '  라. 참가인원: 48명');
  assert.equal(out.lines[6], '  마. 소요예산: 비예산');
  assert.equal(out.lines[7], '');
  assert.equal(out.lines[8], '붙임  결과보고서 1부.  끝.');
});

test('실제 참여 인원은 인원 줄에만 들어가고 대상은 계획서 그대로 남는다', () => {
  const body = '  1. 기    간: 2026. 7. 1. ~ 12. 1.\n  2. 대    상: 직원 15명 내외, 수강생\n  3. 인    원: 연 300명 내외 ※ 예정\n  4. 소요예산: 금100원', out = build({title: '모의 사업 운영계획', docNo: '모의-1', body}, ['', '', '연 280명(실 31명)', '', '']);
  assert.match(out.text, /나\. 대    상: 직원 15명 내외, 수강생\n  다\. 인    원: 연 280명\(실 31명\)\n  라\. 소요예산/); assert.doesNotMatch(out.text, /300명/);
});
test('계획서에 자리가 없는 실적도 버리지 않고, 인원은 대상 아래에 넣는다', () => {
  const body = '  가. 교육명: 모의 교육\n  나. 참가대상: 신규 직원\n     - 1년 미만\n  다. 주요내용: 실습', out = build({title: '모의 교육 참가계획', docNo: '모의-2', body}, ['', '도서관', '9명', '', '']);
  assert.deepEqual([...out.lines.slice(2, 8)], ['  가. 교육명: 모의 교육', '  나. 참가대상: 신규 직원', '     - 1년 미만', '  다. 참가인원: 9명', '  라. 주요내용: 실습', '  마. 장소: 도서관']);
  assert.equal(out.lines.length, out.hang.length);
});
test('미리 채운 칸은 모두 같은 줄로 돌아간다(참가일시·참가장소·운영예산을 고쳐도 사라지지 않음)', async () => {
  const {planFacts, planFactIndex} = await import('../src/live/briefing.mjs'), withR = vm.runInNewContext(src + '\nresultReviewedBody', {R: {planFactIndex}});
  const body = '  가. 참가일시: 10. 1.\n  나. 참가장소: 계획 장소\n  다. 참가인원: 5명\n  라. 운영예산: 금100원\n  마. 주요내용: 계획 내용', facts = planFacts(body);
  assert.deepEqual(facts, ['10. 1.', '계획 장소', '5명', '금100원', '계획 내용']);
  const out = withR({title: '모의 포럼 참가계획', docNo: '모의-3', body}, facts.map(v => '고침 ' + v));
  assert.deepEqual([...out.lines.slice(2, 7)], ['  가. 참가일시: 고침 10. 1.', '  나. 참가장소: 고침 계획 장소', '  다. 참가인원: 고침 5명', '  라. 운영예산: 고침 금100원', '  마. 주요내용: 고침 계획 내용']);
});
