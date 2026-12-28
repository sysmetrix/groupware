// 흐름·보고 통합 및 보고서 고도화(v1.258) 순수 모델·내보내기(HWPX/XLSX) 단위 테스트.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reportRangeCalc, reportPeriodSummary, reportFilterItems, reportBudgetRows, reportNextItems, reportPolicyItems,
  reportBuildStructured, reportParseForHwpx, reportBuildXlsxSheets, reportDiffLines, reportNativeBriefing,
} from '../src/live/report-model.mjs';
import {docExportReportHwpx, docExportXlsxSheets} from '../src/live/doc-export.mjs';
import {teamAreaOfTitle, TEAM_AREAS, reportAiPrompts} from '../src/live/agent-team.mjs';

const NOW = new Date('2026-12-28T01:00:00Z'); // KST 2026-12-28 10:00

test('reportRangeCalc: 분기·월·주·연간 기간을 KST 기준으로 계산한다', () => {
  assert.deepEqual(reportRangeCalc('quarter', NOW), {from: '2026-10-01', to: '2026-12-28'});
  assert.deepEqual(reportRangeCalc('month', NOW), {from: '2026-12-01', to: '2026-12-28'});
  assert.deepEqual(reportRangeCalc('lastmonth', NOW), {from: '2026-11-01', to: '2026-11-30'});
  assert.deepEqual(reportRangeCalc('year', NOW), {from: '2026-01-01', to: '2026-12-28'});
  assert.deepEqual(reportRangeCalc('lastyear', NOW), {from: '2025-01-01', to: '2025-12-31'});
});

test('reportPeriodSummary: 내 업무와 우리 부서 집계(근태 제외·비공개 제목 숨김·직원 건수 미노출)', () => {
  const mine = reportPeriodSummary({
    docs: [
      {docId: '1', title: '『청소년 사업』 운영계획', date: '2026-12-02', form: '일반기안문', status: '결재완료', docNo: '부서-1'},
      {docId: '2', title: '『청소년 사업』 물품 구입', date: '2026-12-10', form: '지출결의서', status: '결재중', docNo: '부서-2'},
      {docId: '3', title: '연차 신청', date: '2026-12-11', form: '연차휴가신청서', status: '결재완료'},
    ],
    receipts: [{docId: 'r1', title: '협조 공문', date: '2026-12-04', sendOrg: '예시시청'}],
    todos: [{id: 't1', title: '행사 점검', done: true, doneDate: '2026-12-08', biz: '청소년 사업'}],
    scope: 'mine', from: '2026-12-01', to: '2026-12-28',
  });
  assert.equal(mine.total, 2);
  assert.equal(mine.done, 1);
  assert.equal(mine.going, 1);
  assert.equal(mine.personalN, 1);
  assert.equal(mine.receiptN, 1);
  assert.equal(mine.todoDoneN, 1);
  assert.equal(mine.gran, 'week');
  assert.equal(mine.projects[0].name, '청소년 사업');
  assert.equal(mine.projects[0].count, 2);

  const dept = reportPeriodSummary({
    deptDocs: [
      {id: 'd1', title: '예산 편성안', date: '2026-12-05', task: '예산 관리', group: '기획', form: '일반기안문', who: '예시담당'},
      {id: 'd2', title: '비공개 인사', date: '2026-12-06', task: '인사', group: '경영', form: '일반기안문', who: '예시담당', secret: true},
      {id: 'd3', title: '출장 신청', date: '2026-12-07', task: '근무상황부(기획)', group: '근무상황부', form: '출장신청서', who: '예시담당'},
    ],
    scope: 'dept', from: '2026-12-01', to: '2026-12-28', compName: '예시재단',
  });
  assert.equal(dept.total, 2);
  assert.equal(dept.skippedPrivate, 1);
  assert.equal(dept.items.find(x => x.id === 'dept:d2').title, '비공개 문서');
  assert.ok(!JSON.stringify(dept).includes('예시담당'), '부서 집계 결과에는 직원별 건수나 이름을 넣지 않는다');
});

test('reportBuildStructured: 프리셋·출처·바구니·제외·수기 항목이 개조식 본문과 세부 표로 조립된다', () => {
  const budgetRows = reportBudgetRows([{project: 'A201', label: '청소년 사업', total: {budget: 1000000, executed: 750000, balance: 250000}, rows: [{code: '노121', budget: 1000000, executed: 750000, balance: 250000}]}]);
  assert.equal(budgetRows[0].rateText, '75.00%');

  const built = reportBuildStructured({
    template: 'personal', from: '2026-12-01', to: '2026-12-28', me: '기획팀 홍길동',
    submitted: [
      {docId: '1', title: '『청소년 사업』 운영계획', date: '2026-12-02', form: '일반기안문', status: '결재완료', docNo: '기획-1'},
      {docId: '2', title: '안내 공문', date: '2026-12-05', form: '일반기안문', status: '결재완료', docNo: '기획-2'},
    ],
    budgetRows,
    policyBasket: [{t: '청소년기본법 개정안', s: '국회', m: '사업 근거 반영', d: '20261215'}],
    manualItems: [{id: 'man:1', text: '유관기관 실무협의회 참석', date: '2026-12-20'}],
    excludedIds: ['sub:2'],
    sources: {submitted: true, receipts: true, todos: true, budget: true, next: true, policy: true},
    deadlines: [{date: '2026-12-30', title: '연말 정산 마감'}],
    now: NOW,
  });
  assert.match(built.text, /^□ 월간 업무 실적/);
  assert.match(built.text, /『청소년 사업』 운영계획 \(기획-1\)/);
  assert.doesNotMatch(built.text, /안내 공문/, '체크 해제한 항목은 본문에서 빠진다');
  assert.match(built.text, /집행률 75\.00%/);
  assert.match(built.text, /정책·제도 참고 근거/);
  assert.match(built.text, /유관기관 실무협의회 참석/);
  assert.match(built.text, /향후 7일 추진 예정/);
});

test('docExportReportHwpx & docExportXlsxSheets: 개조식 HWPX와 다중 시트 XLSX를 생성한다', () => {
  const text = '[보고 기간: 20261201 ~ 20261228]\n\n□ 월간 업무 실적 (12.1. ~ 12.28.)\n\n○ 기안·보고 1건\n  - 『모의』 계획 수립 (부서-1)\n\n※ 참고 안내';
  const parsed = reportParseForHwpx(text, {summary: [['기안·보고', '1건']], detailHead: ['일자', '제목'], detailRows: [['2026-12-02', '『모의』 계획 수립']]});
  const hwpxBytes = docExportReportHwpx(parsed);
  const hwpxStr = Buffer.from(hwpxBytes).toString('utf8');
  assert.ok(hwpxStr.includes('application/hwp+zip'));
  assert.ok(hwpxStr.includes('붙임. 세부 실적 목록'));
  assert.ok(hwpxStr.includes('paraPrIDRef="3"') && hwpxStr.includes('paraPrIDRef="4"'), '중항목·소항목 들여쓰기 문단 스타일 적용');

  const sheets = reportBuildXlsxSheets({
    title: '월간 보고서', meta: ['기간 12/1~12/28'], text,
    detailHead: ['일자', '제목'], detailRows: [['2026-12-02', '『모의』 계획 수립']],
    budgetRows: [{name: '청소년 사업', budget: 1000000, executed: 750000, balance: 250000, rateText: '75.00%', status: '집행 중'}],
  });
  assert.equal(sheets.length, 3);
  const xlsxBytes = docExportXlsxSheets(sheets);
  const xlsxStr = Buffer.from(xlsxBytes).toString('utf8');
  assert.ok(xlsxStr.includes('xl/worksheets/sheet1.xml'));
  assert.ok(xlsxStr.includes('xl/worksheets/sheet2.xml'));
  assert.ok(xlsxStr.includes('xl/worksheets/sheet3.xml'));
  assert.ok(xlsxStr.includes('보고서 요약') && xlsxStr.includes('세부 실적 목록') && xlsxStr.includes('예산 집행'));
});

test('reportAiPrompts, reportDiffLines, reportNativeBriefing, teamAreaOfTitle 호환성', () => {
  const pr = reportAiPrompts('summary', '□ 실적\n  - 항목 1');
  assert.match(pr.user, /핵심 요약/);
  assert.match(pr.user, /지어내지 마세요/);
  const diff = reportDiffLines('줄1\n줄2', '줄1\n줄2 수정\n줄3');
  assert.equal(diff.same, false);
  assert.equal(diff.removed, 1);
  assert.equal(diff.added, 2);
  const nb = reportNativeBriefing({summary: {mine: {total: 3, urgent: 1, todo: 2, check: 0, confirm: 0}, ref: 1}, deadlines: [{dday: 2, date: '2026-12-30', title: '마감'}]}, {mine: [{key: 'k1', state: 'urgent', title: '급한 일'}], today: '2026-12-28'});
  assert.match(nb.headline, /처리·확인 3건/);
  assert.equal(nb.deadlines.length, 1);
  assert.equal(TEAM_AREAS.monitor.label, '흐름·보고');
  assert.equal(teamAreaOfTitle('흐름·보고'), 'monitor');
  assert.equal(teamAreaOfTitle('업무 흐름'), 'monitor', '예전 제목도 호환');
});

test('L4 검토 회귀 방지: 제외 항목은 세부 표에서도 빠지고, 기간 설정 시 날짜 없는 항목 제외·비공개 기관명 마스킹', () => {
  const built = reportBuildStructured({
    template: 'personal', from: '2026-12-01', to: '2026-12-28', me: '기획팀 홍길동',
    submitted: [
      {docId: '1', title: '포함 문서', date: '2026-12-02', form: '일반기안문', status: '결재완료', docNo: '기획-1'},
      {docId: '2', title: '제외 문서', date: '2026-12-05', form: '일반기안문', status: '결재완료', docNo: '기획-2'},
      {docId: '3', title: '날짜 없는 문서', date: '', form: '일반기안문', status: '결재완료', docNo: '기획-3'},
    ],
    excludedIds: ['sub:2'],
    sources: {submitted: true, receipts: false, todos: false, budget: false, next: false, policy: false},
    now: NOW,
  });
  assert.ok(!built.detailRows.some(r => r.join(' ').includes('제외 문서')), '체크 해제한 문서는 세부 표에도 남지 않는다');
  assert.ok(!built.detailRows.some(r => r.join(' ').includes('날짜 없는 문서')), '기간 조회 시 날짜 없는 문서는 포함하지 않는다');
  assert.equal(built.detailRows.length, 1);

  const dept = reportPeriodSummary({
    deptDocs: [
      {id: 's1', title: '비공개 감사', date: '2026-12-06', task: '감사', group: '감사', form: '접수문서', in: true, from: '예시감사원/감사팀', secret: true},
    ],
    scope: 'dept', from: '2026-12-01', to: '2026-12-28', compName: '예시재단',
  });
  assert.equal(dept.items[0].title, '비공개 문서');
  assert.equal(dept.items[0].from, '');
  assert.ok(!JSON.stringify(dept).includes('예시감사원'), '비공개 문서의 발송 기관명도 집계에 노출되지 않는다');

  const sheets = reportBuildXlsxSheets({
    title: '시트 이름 확인', meta: [], text: '본문',
    detailHead: ['일자', '제목'], detailRows: [['2026-12-01', '세부 항목']],
  });
  sheets[0].name = "부서'2026년_아주긴시트이름_31자를넘겨도안전하게잘림";
  const xlsxStr = Buffer.from(docExportXlsxSheets(sheets)).toString('utf8');
  assert.ok(xlsxStr.includes("''2026년"), '엑셀 definedName 시트 이름의 작은따옴표를 안전하게 이스케이프한다');
});

test('v1.269 개선: 개인 근태 문서(연가 신청 등) 제외 및 업무 계획서 보존 + 키워드 필터', () => {
  const sum = reportPeriodSummary({
    docs: [
      {docId: '1', title: '연가 신청', date: '2026-12-03', form: '일반기안문', status: '결재완료'},
      {docId: '2', title: '외출 신청', date: '2026-12-04', form: '외출신청서', status: '결재완료'},
      {docId: '3', title: '직원 출장 관리 계획', date: '2026-12-05', form: '일반기안문', status: '결재완료', docNo: '기획-10'},
      {docId: '4', title: '『청소년 동아리』 결과 보고', date: '2026-12-06', form: '일반기안문', status: '결재완료', docNo: '청사-22'},
    ],
    scope: 'mine', from: '2026-12-01', to: '2026-12-28',
  });
  assert.equal(sum.personalN, 2, '연가 신청·외출신청서는 개인 근태로 제외된다');
  assert.equal(sum.total, 2, '실제 업무 문서(출장 관리 계획·결과 보고)만 집계된다');
  assert.equal(reportFilterItems(sum.items, {q: '청사-22'}).length, 1);
  assert.equal(reportFilterItems(sum.items, {q: '출장 관리'}).length, 1);
  assert.equal(reportFilterItems(sum.items, {q: '없는단어'}).length, 0);
});
