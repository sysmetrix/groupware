import test from 'node:test';
import assert from 'node:assert/strict';
import {kpiIsReport, kpiEvidenceNos, kpiDocMonths, kpiSuggest, kpiCandidates, kpiCloseQueue, kpiFillUrl, kpiEvidenceOdd, kpiSavedCheck, kpiRelatedNos, kpiPlanMatches, kpiPlanRecord, kpiLearnedPlans} from '../src/live/kpi-close-model.mjs';

const item = (id, over = {}) => ({id, dept: 'A', deptName: '예시기획실', name: '예시 사업 ' + id, indicator: '2-2-3', unit: '건', status: '미입력', notApplicable: false, value: null, evidenceNumber: '', submittedAt: null, href: '/kpi?highlight=' + id + '&month=12', ...over});
const doc = (id, title, over = {}) => ({id, no: '예시기획실-' + id, title, date: '2026-12-20', in: false, secret: false, ...over});
const kinds = q => q.rows.map(r => r.kind + ':' + (r.item?.id || r.doc?.id || r.dept));
const run = o => kpiCloseQueue({myDept: '예시기획실', today: '2026-12-30', deadline: '2027-01-23', docs: [], ...o});

test('결과보고만 증빙 후보로 본다', () => {
  assert.equal(kpiIsReport(doc('1', '청소년 정책 워크숍 결과보고')), true);
  assert.equal(kpiIsReport(doc('1', '12월 실적 보고')), true);
  assert.equal(kpiIsReport(doc('1', '워크숍 운영 계획(안) 보고')), false);
  assert.equal(kpiIsReport(doc('1', '워크숍 결과보고', {in: true})), false, '받은 문서');
  assert.equal(kpiIsReport(doc('1', '워크숍 결과보고', {secret: true})), false);
  assert.equal(kpiIsReport(doc('1', '워크숍 결과보고', {no: ''})), false, '번호가 없으면 증빙으로 적을 수 없다');
});

test('실적월은 일시·기간·대상월 줄에서만 읽는다', () => {
  assert.deepEqual(kpiDocMonths('1. 관련: 예시기획실-3(2026. 11. 2.)\n  가. 일시: 2026. 12. 5.(금) 14:00', 2026).months, ['2026-12']);
  assert.deepEqual(kpiDocMonths('○ 기간: 2026. 11. 28. ~ 12. 2.', 2026).months, ['2026-11', '2026-12']);
  assert.deepEqual(kpiDocMonths('기간: 2026. 12. 28. ~ 1. 5.', 2026).months, ['2026-12', '2027-01']);
  assert.deepEqual(kpiDocMonths('보고 대상월: 2026년 12월', 2026).months, ['2026-12']);
  assert.deepEqual(kpiDocMonths('일시: 12. 5. 14:00 ~ 16:00', 2026).months, ['2026-12']);
  assert.deepEqual(kpiDocMonths('기간: 2026. 12. 3. ~ 5.(총 4.5시간)', 2026).months, ['2026-12']);
  assert.deepEqual(kpiDocMonths('기간: 2026.12.01 ~ 2026.12.31', 2026).months, ['2026-12']);
  assert.deepEqual(kpiDocMonths('회신 기한: 12. 5.까지\n시행일자: 없음', 2026).months, [], '근거가 없으면 짐작하지 않는다');
});

test('등록된 증빙 번호를 읽는다', () => {
  assert.deepEqual(kpiEvidenceNos('예시기획실-12, 15 (2026.12.01.)'), ['예시기획실-12', '예시기획실-15']);
  assert.deepEqual(kpiEvidenceNos('추후 등록'), []);
});

test('값은 건 단위만 문서 수로 제안한다', () => {
  assert.equal(kpiSuggest(item('1'), 2).value, 2);
  for (const unit of ['%', '점', '명', '원', '회', 'KWH']) assert.equal(kpiSuggest(item('1', {unit}), 2).value, null, unit);
  assert.equal(kpiSuggest(item('1', {inputType: 'boolean_applied'}), 1).value, null);
});

test('비슷한 제목은 순서에만 쓰고 저절로 잇지 않는다', () => {
  const items = [item('1', {name: '직원 역량 교육'}), item('2', {name: '청소년 정책 워크숍'})];
  const docs = [doc('9', '청소년 정책 워크숍 결과보고')];
  assert.equal(kpiCandidates(docs[0], items)[0].item.id, '2');
  assert.deepEqual(kinds(run({items, docs})), ['link:9']);
});

test('사람이 이은 문서만 KPI에 넣을 것으로 옮기고, KPI에 저장되면 사라진다', () => {
  const docs = [doc('9', '워크숍 결과보고')], links = {1: ['예시기획실-9']};
  const q = run({items: [item('1')], docs, links});
  assert.deepEqual(kinds(q), ['fill:1']);
  assert.deepEqual(q.rows[0].nos, ['예시기획실-9']);
  assert.deepEqual(kinds(run({items: [item('1', {status: '입력', value: 1, evidenceNumber: '예시기획실-9'})], docs, links})), []);
  assert.deepEqual(kinds(run({items: [item('1', {status: '입력', value: 1, evidenceNumber: '예시기획실-3'})], docs, links})), ['fill:1'], '두 번째 문서를 더 이으면 다시 넣는다');
  assert.deepEqual(kinds(run({items: [item('1', {status: '확인완료', value: 1})], docs, links})), [], '확인완료 칸은 건드리지 않는다');
  assert.deepEqual(kinds(run({items: [item('1')], docs, skips: ['9']})), []);
});

test('반려·계획서 증빙·증빙 없음·확인 대기를 가르고 다른 부서는 반려와 확인 대기만 본다', () => {
  const other = {dept: 'B', deptName: '예시운영팀'};
  const q = run({
    docs: [doc('3', '워크숍 운영 계획')],
    items: [item('1', {status: '반려', value: 1, evidenceNumber: '예시기획실-7'}), item('2', {status: '입력', value: 1, evidenceNumber: '예시기획실-3'}), item('3', {status: '입력', value: 1}),
      item('4', {...other, status: '입력', value: 1}), item('5', {...other, status: '반려', value: 1}),
      item('6', {...other, status: '확인요청', value: 1, submittedAt: '2026-12-20T01:00:00Z'}), item('7', {...other, status: '확인요청', value: 1, submittedAt: '2026-12-28T01:00:00Z'}), item('8', {notApplicable: true, status: '입력'})],
  });
  assert.deepEqual(kinds(q), ['reject:1', 'reject:5', 'plan:2', 'noev:3', 'wait:B']);
  assert.deepEqual([q.rows.at(-1).n, q.rows.at(-1).days], [2, 10]);
  assert.equal(q.left, 24);
  assert.deepEqual(q.depts.map(d => [d.name, d.total, d.empty, d.entered, d.wait, d.done, d.reject]), [['예시기획실', 4, 0, 2, 0, 1, 1], ['예시운영팀', 4, 0, 1, 2, 0, 1]]);
});

test('결과보고를 읽지 못했거나 부서 이름이 KPI에 없으면 0건이라고 하지 않는다', () => {
  assert.equal(run({items: [item('1')], docs: null}).docsRead, false);
  assert.equal(run({items: [item('1')], myDept: '다른 이름'}).known, false);
});

test('KPI로 넘기는 주소는 KPI 입력 화면이고 문서 번호가 있을 때만 만든다', () => {
  const base = 'https://kpi.example', url = new URL(kpiFillUrl(base, '/kpi?highlight=1&month=12', {value: 2, nos: ['예시기획실-9', '예시기획실-10']}));
  assert.deepEqual(Object.fromEntries(url.searchParams), {highlight: '1', month: '12', gwfill: '1', gwvalue: '2', gwdoc: '예시기획실-9, 예시기획실-10'});
  assert.equal(new URL(kpiFillUrl(base, '/kpi?highlight=1&month=12', {nos: ['가-1']})).searchParams.has('gwvalue'), false);
  for (const href of ['https://evil.example/kpi', '/opinion?highlight=1', '/settings']) assert.equal(kpiFillUrl(base, href, {nos: ['가-1']}), '', href);
  assert.equal(kpiFillUrl(base, '/kpi?highlight=1', {nos: []}), '');
});

test('읽지 못한 증빙 표기가 있으면 채우지 않게 알리고, 계획서는 세지도 넘기지도 않는다', () => {
  for (const ok of ['', '예시팀-12', '예시팀-12, 15', '예시팀-12(12.5), 예시팀-13']) assert.equal(kpiEvidenceOdd(ok), false, ok);
  for (const odd of ['예시팀-12~14', '예시팀-12, 외 2건', '붙임 참조', '15']) assert.equal(kpiEvidenceOdd(odd), true, odd);
  const x = {id: 'a', dept: 'A', deptName: '예시팀', name: '예시 사업', unit: '건', status: '입력', value: 1, evidenceNumber: '예시팀-5'};
  const docs = [{id: '5', no: '예시팀-5', title: '예시 사업 운영 계획'}, {id: '9', no: '예시팀-9', title: '예시 사업 결과보고'}];
  const row = kpiCloseQueue({items: [x], docs, links: {a: ['예시팀-9']}, myDept: '예시팀', today: '2026-12-30'}).rows.find(r => r.kind === 'fill');
  assert.deepEqual([row.nos, row.drop, row.odd], [['예시팀-9'], ['예시팀-5'], false]);
});

test('해를 쓰지 않은 날짜는 결재한 달보다 뒤면 전년이다', () => {
  assert.deepEqual(kpiDocMonths('일시: 12. 20. 14:00', 2027, 1).months, ['2026-12']);
  assert.deepEqual(kpiDocMonths('기간: 12. 28. ~ 1. 5.', 2027, 1).months, ['2026-12', '2027-01']);
  assert.deepEqual(kpiDocMonths('일시: 2027. 3. 2.', 2027, 1).months, ['2027-03'], '쓴 해는 그대로 읽는다');
  assert.deepEqual(kpiDocMonths('일시: 12. 20.', 2026, 12).months, ['2026-12']);
});

test('가기 전과 달라진 것만 저장됐다고 본다', () => {
  const item = (evidenceNumber, value) => ({evidenceNumber, value});
  const was = {nos: ['예시팀-9'], hadNos: ['예시팀-9'], value: null};
  assert.deepEqual(kpiSavedCheck(was, item('예시팀-9', null)), {evidence: false, value: false, all: true}, '원래 있던 번호는 저장의 근거가 아니다');
  assert.equal(kpiSavedCheck(was, item('예시팀-9', 1)).value, true);
  const add = {nos: ['예시팀-9'], hadNos: [], value: null};
  assert.deepEqual(kpiSavedCheck(add, item('예시팀-9', 1)), {evidence: true, value: true, all: true});
  assert.deepEqual(kpiSavedCheck(add, item('', 1)), {evidence: false, value: true, all: false});
});

test('관련 문서 번호는 본문 첫머리의 관련 줄에서만 읽는다', () => {
  assert.deepEqual(kpiRelatedNos('1. 예시기획실-12(2026. 2. 19.)호와 관련입니다.\n2. 결과를 보고합니다.\n  가. 문의: 예시팀-99'), ['예시기획실-12']);
  assert.deepEqual(kpiRelatedNos('1. 관련: 예시기획실-12(2026. 2. 19.), 예시(운영)팀-3'), ['예시기획실-12', '예시(운영)팀-3']);
  assert.deepEqual(kpiRelatedNos('1. 관련\n  가. 예시기획실-12(2026. 2. 19.)\n  나. 예시팀-7\n2. 예시팀-99 결과'), ['예시기획실-12', '예시팀-7']);
  assert.deepEqual(kpiRelatedNos('안전 관련 교육 결과보고\n1. 관련(예시팀-7)'), ['예시팀-7']);
  assert.deepEqual(kpiRelatedNos('1. 결과를 보고합니다.\n2. 예시팀-9와 관련하여'), [], '첫머리가 아니다');
  for (const none of ['', '1. 관련: 내부 계획', '1. 관련: 2026-12-01 회의, 032-123-4567']) assert.deepEqual(kpiRelatedNos(none), [], none);
});

test('계획서 번호로 찾은 사업은 근거를 함께 말하고, 근거가 없으면 돌려주지 않는다', () => {
  const items = [item('1', {evidenceNumber: '예시팀-5'}), item('2', {planNumber: '예시팀-5호'}), item('3'), item('4', {planNumber: '예시팀-55'}), item('5', {planNumber: '추후'})];
  const got = kpiPlanMatches(['예시팀-5'], items, {'예시팀-5': ['3', '2'], '예시팀-6': ['4']});
  assert.deepEqual(Object.fromEntries([...got].map(([id, w]) => [id, w.by])), {2: 'plan', 1: 'evidence', 3: 'mine'});
  assert.equal(kpiPlanMatches([], items, {}).size, 0);
  assert.equal(kpiPlanMatches(['예시팀-5'], [item('3')], {'예시팀-5': '3'}).size, 0, '깨진 보관 값은 무시한다');
});

test('관련 번호는 부서명 전체를 읽고 다른 연도와 뒤 단락의 번호를 거른다', () => {
  assert.deepEqual(kpiRelatedNos('1. 관련: 예시 청소년센터-12'), ['예시 청소년센터-12']);
  assert.deepEqual(kpiRelatedNos('1. 예시팀-12(2026. 2. 19.)호와 관련입니다.', 2027), []);
  assert.deepEqual(kpiRelatedNos('1. 관련: 예시팀-12호(2026. 2. 19.)', 2027), []);
  assert.deepEqual(kpiRelatedNos('1. 관련: 예시팀-12호(2027. 2. 19.)', 2027), ['예시팀-12']);
  assert.deepEqual(kpiRelatedNos('관련 교육 결과보고\n1. 관련: 예시팀-12', 2027), ['예시팀-12']);
  assert.deepEqual(kpiRelatedNos('1. 예시팀-12(2027. 2. 19.)호와 관련입니다.', 2027), ['예시팀-12']);
  assert.deepEqual(kpiRelatedNos('1. 예시팀-12(2027-02-19)호와 관련입니다.', 2027), ['예시팀-12']);
  assert.deepEqual(kpiRelatedNos('1. 결과를 보고합니다.\n2. 관련 안내\n1. 예시팀-7호와 관련입니다.'), []);
});

test('연결 해제·새로고침·연도 변경에도 실제 이은 보고만 계획서 학습에 쓴다', () => {
  const a = {ym: '2026-12', itemId: '1', docNo: '예시팀-10', refs: ['예시팀-5']};
  const b = {...a, docNo: '예시팀-11'};
  let records = kpiPlanRecord(kpiPlanRecord([], a, true), b, true);
  const links = {'2026-12': {'1': ['예시팀-10', '예시팀-11']}};
  assert.deepEqual({...kpiLearnedPlans(records, links, 2026)}, {'예시팀-5': ['1']});
  assert.deepEqual({...kpiLearnedPlans(records, links, 2027)}, {});
  // 실제 연결이 지워졌는데 학습 보관 실패가 있었어도 근거에 남지 않아야 한다.
  assert.deepEqual({...kpiLearnedPlans(records, {}, 2026)}, {});
  records = kpiPlanRecord(records, {...a, refs: []}, false);
  assert.equal(records.length, 1);
  assert.deepEqual({...kpiLearnedPlans(records, {'2026-12': {'1': ['예시팀-11']}}, 2026)}, {'예시팀-5': ['1']});
  records = kpiPlanRecord(records, {...b, refs: []}, false);
  assert.deepEqual({...kpiLearnedPlans(records, links, 2026)}, {});
});
