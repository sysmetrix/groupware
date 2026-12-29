// 결과보고 누락 점검 현황 갱신·고도화 5종·3시트 엑셀 내보내기 단위 테스트(v1.273~v1.274).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  reportPlanAudit, reportPlanAuditXlsxSheets, rpBodyRefs,
  reportAuditRange, reportAuditAiPayload, reportAuditParseAi,
} from '../src/live/report-model.mjs';
import {reportAiPrompts} from '../src/live/agent-team.mjs';
import {docExportXlsxSheets} from '../src/live/doc-export.mjs';

function unzip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = [];
  let p = 0;
  while (dv.getUint32(p, true) === 0x04034b50) {
    const n = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 30, p + 30 + nl)), data = bytes.subarray(p + 30 + nl + xl, p + 30 + nl + xl + n);
    out.push([name, new TextDecoder().decode(data)]); p += 30 + nl + xl + n;
  }
  return Object.fromEntries(out);
}

const ORIGIN = 'https://gw.example.invalid';
const TODAY = '2026-12-29';

test('reportPlanAudit: 상태 판정·연간 계획 종료일·결재중 결과보고·세부 사업 오매칭 방지·제외문서 분류', () => {
  const docs = [
    // 1) 미상신(종료) 교육참가
    {id: '101', docNo: '기획부-101', title: '2026년 「예시 포럼」 참가 계획', form: '일반기안문', date: '2026-07-10', binder: '기획 > 교육', body: '  가. 일시: 2026. 7. 21.(화) 14:00~17:00'},
    // 2) 진행 중 연간 계획 + 세부 사업 연간 결과보고(오매칭 방지 대상)
    {id: '102', docNo: '기획부-102', title: '2026년 예시 네트워크 연간 운영계획', form: '일반기안문', date: '2026-02-15', binder: '연대 > 네트워크', body: '  나. 기간: 2026. 1. ~ 12. (연중)'},
    {id: '202', docNo: '', title: '2026년 재단 설문 효과성 조사 연간 결과보고', form: '일반기안문', date: '2026-12-28', binder: '연대 > 네트워크', refs: ['기획부-102(2026. 2. 15., "2026년 예시 네트워크 연간 운영계획")'], body: '1. 기획부-102호와 관련입니다.'},
    // 3) 진행 중 + 분기 중간보고(완료로 치지 않음)
    {id: '103', docNo: '기획부-103', title: '2026년 예시 성과관리 시스템 운영계획', form: '일반기안문', date: '2026-07-01', binder: '기획 > 성과', body: '  나. 기간: 2026. 1. ~ 12. (연중)'},
    {id: '203', docNo: '기획부-203', title: '2026년 예시 성과관리 3분기 추진 현황 결과보고', form: '일반기안문', date: '2026-12-22', binder: '기획 > 성과', refs: ['기획부-103(2026. 7. 1., "2026년 예시 성과관리 시스템 운영계획")'], body: '1. 기획부-103호와 관련입니다.'},
    // 4) 결과보고 완료 (결재중 미채번 포함) + 변경계획
    {id: '104', docNo: '기획부-104', title: '2026년「예시 리빙랩」운영계획', form: '일반기안문', date: '2026-08-10', binder: '기획 > ESG', body: '  가. 기간: 2026. 8. 10. ~ 12. 15.'},
    {id: '104b', docNo: '기획부-140', title: '2026년「예시 리빙랩」운영 변경 계획', form: '일반기안문', date: '2026-10-01', binder: '기획 > ESG', refs: ['기획부-104(2026. 8. 10., "2026년「예시 리빙랩」운영계획")'], body: '  가. 기간: 2026. 8. 10. ~ 12. 21.'},
    {id: '204', docNo: '', title: '2026년「예시 리빙랩」운영 결과보고', form: '일반기안문', date: '2026-12-28', binder: '기획 > ESG', refs: ['기획부-104(2026. 8. 10., "2026년「예시 리빙랩」운영계획")'], body: '1. 기획부-104호와 관련입니다.'},
    // 5) 일정 미확인 -> 확인 필요
    {id: '105', docNo: '기획부-105', title: '2026년 예시 특화 프로젝트 운영계획', form: '일반기안문', date: '2026-09-01', binder: '기획 > 특화', body: ''},
    // 6) 근무상황부 출장 결과보고 + 외부 추진실적 제출 -> 제외문서
    {id: '206', docNo: '', title: '2026년 하반기 해피데이 결과보고(홍길동)', form: '일반기안문', date: '2026-12-28', binder: '근무상황부 > 근무상황부(기획부)', body: '출장보고서'},
    {id: '207', docNo: '기획부-207', title: '2026년 예시시청 시행계획 3분기 추진실적 제출', form: '일반기안문', date: '2026-10-07', binder: '기획 > 대외', body: '추진실적 제출'},
    // 7) 접수문서는 제외
    {id: '999', docNo: '외부-1', title: '2026년 외부기관 운영계획', form: '일반기안문', date: '2026-11-01', binder: '일반행정 > 접수문서(외부)', body: '외부 문서'},
  ];

  const audit = reportPlanAudit({docs, today: TODAY, origin: ORIGIN, days: 365});
  assert.deepEqual(audit.counts, {overdue: 1, ongoing: 2, check: 1, done: 1, total: 5});

  // 정렬: 미상신(종료) -> 진행 중 -> 확인 필요 -> 결과보고 완료
  assert.deepEqual(audit.rows.map(r => r.status), ['미상신(종료)', '진행 중', '진행 중', '확인 필요', '결과보고 완료']);

  const r101 = audit.rows.find(r => r.id === '101');
  assert.equal(r101.kind, '교육참가');
  assert.equal(r101.overdueDays, 161);

  const r102 = audit.rows.find(r => r.id === '102');
  assert.equal(r102.status, '진행 중', '연간 계획은 세부 사업 결과보고로 완료 처리하지 않는다');
  assert.equal(r102.end, '2026-12-31');
  assert.match(r102.note, /세부 사업 결과보고/);

  const r103 = audit.rows.find(r => r.id === '103');
  assert.equal(r103.status, '진행 중', '분기 보고만으로는 완료 처리하지 않는다');
  assert.match(r103.note, /중간·분기 보고/);

  const r104 = audit.rows.find(r => r.id === '104');
  assert.equal(r104.status, '결과보고 완료');
  assert.equal(r104.end, '2026-12-21', '변경 계획의 종료일을 반영한다');
  assert.equal(r104.changes.length, 1);
  assert.equal(r104.reportDocNo, '(결재중)');
  assert.equal(r104.leadDays, 7);
  assert.match(r104.note, /결재중/);

  assert.equal(audit.rows.some(r => r.id === '999'), false, '접수문서는 점검 대상에서 빠진다');
  assert.equal(audit.excluded.length, 4);
});

test('reportPlanAuditXlsxSheets & docExportXlsxSheets: 3시트 엑셀과 안전한 외부 하이퍼링크를 생성한다', () => {
  const audit = reportPlanAudit({
    docs: [
      {id: '101', docNo: '기획부-101', title: '2026년 「예시 포럼」 참가 계획', form: '일반기안문', date: '2026-07-10', binder: '기획 > 교육', body: '  가. 일시: 2026. 7. 21.(화)'},
      {id: '207', docNo: '기획부-207', title: '2026년 예시시청 시행계획 3분기 추진실적 제출', form: '일반기안문', date: '2026-10-07', binder: '기획 > 대외', body: ''},
    ],
    today: TODAY,
    origin: ORIGIN,
  });
  const sheets = reportPlanAuditXlsxSheets(audit, {totalSubmitted: 120});
  assert.deepEqual(sheets.map(s => s.name), ['요약', '점검표', '제외문서']);

  // 비안전 URL(javascript:, 제어문자 포함)은 무시되는지 검증
  sheets[0].links.push({row: 0, col: 0, url: 'javascript:alert(1)'});
  sheets[0].links.push({row: 1, col: 0, url: 'https://gw.example.invalid/\nmalicious'});
  const files = unzip(docExportXlsxSheets(sheets));
  assert.ok(files['xl/worksheets/sheet1.xml'].includes('<hyperlinks>'));
  assert.ok(files['xl/worksheets/_rels/sheet1.xml.rels'].includes('diKeyCode=101'));
  assert.ok(!files['xl/worksheets/_rels/sheet1.xml.rels'].includes('javascript:'), 'http/https 외 링크는 차단한다');
  assert.ok(!files['xl/worksheets/_rels/sheet1.xml.rels'].includes('malicious'), '제어문자 포함 URL은 차단한다');
  assert.ok(files['xl/worksheets/_rels/sheet2.xml.rels'].includes('diKeyCode=101'));
  assert.ok(files['xl/worksheets/_rels/sheet3.xml.rels'].includes('diKeyCode=207'));
  assert.ok(files['xl/styles.xml'].includes('FF1155CC'), '하이퍼링크 파란 밑줄 스타일 포함');

  // 1,000건 상한 경고 표시 검증
  const capped = reportPlanAuditXlsxSheets(audit, {totalSubmitted: 1000});
  assert.match(capped[0].sub[0], /1,000건 상한 도달/);
});

test('L4 교차 검토 회귀: 중복 id·공백 결과 보고·연말 기안 다음 해 연간 계획·공통 도메인 낱말·다건 변경계획', () => {
  const docs = [
    // 중복 id (본문 있는 항목 우선)
    {id: '301', docNo: '기획부-301', title: '2026년 예시 동아리 운영계획', form: '일반기안문', date: '2026-08-01', body: ''},
    {id: '301', docNo: '기획부-301', title: '2026년 예시 동아리 운영계획', form: '일반기안문', date: '2026-08-01', binder: '기획 > 일반', body: '  가. 기간: 2026. 8. 1. ~ 10. 1.'},
    // 공백 있는 "결과 보고" 매칭
    {id: '401', docNo: '기획부-401', title: '2026년 예시 동아리 결과 보고', form: '일반기안문', date: '2026-10-10', binder: '기획 > 일반', refs: ['기획부-301(2026. 8. 1., "2026년 예시 동아리 운영계획")']},
    // 연말(2026-12-20)에 기안한 2027년 연간 계획(본문 비어 있음) -> 2027-12-31
    {id: '302', docNo: '기획부-302', title: '2027년 예시 혁신단 연간 운영계획', form: '일반기안문', date: '2026-12-20', binder: '기획 > 일반', body: ''},
    // 공통 도메인 낱말("청소년")만 겹치는 세부 사업 결과보고는 연간 계획 완료로 오판하지 않음
    {id: '303', docNo: '기획부-303', title: '2026년 청소년 참여거버넌스 연간 운영계획', form: '일반기안문', date: '2026-02-01', binder: '연대 > 일반', body: '  나. 기간: 2026. 1. ~ 12. (연중)'},
    {id: '403', docNo: '기획부-403', title: '2026년 청소년 동아리 페스티벌 결과보고', form: '일반기안문', date: '2026-11-15', binder: '연대 > 일반', refs: ['기획부-303(2026. 2. 1., "2026년 청소년 참여거버넌스 연간 운영계획")']},
    // 변경계획 2건: 1차는 일정 변경, 2차는 예산만 변경 -> 1차 변경 종료일 유지
    {id: '304', docNo: '기획부-304', title: '2026년 예시 포럼 운영계획', form: '일반기안문', date: '2026-06-01', binder: '기획 > 일반', body: '  가. 기간: 2026. 6. 1. ~ 2026. 9. 1.'},
    {id: '304a', docNo: '기획부-341', title: '2026년 예시 포럼 운영 변경 계획', form: '일반기안문', date: '2026-07-01', binder: '기획 > 일반', refs: ['기획부-304(2026. 6. 1., "x")'], body: '  가. 기    간: 2026. 6. 1. ~ 2026. 12. 30.'},
    {id: '304b', docNo: '기획부-342', title: '2026년 예시 포럼 운영계획(2차 변경)', form: '일반기안문', date: '2026-08-01', binder: '기획 > 일반', refs: ['기획부-304(2026. 6. 1., "x")'], body: '  나. 소요예산 변경: 1,000,000원'},
    // 한글 자간 공백("기    간:")이 있는 연중 계획서도 종료일 인식
    {id: '305', docNo: '기획부-305', title: '2026년 예시 시스템 구축·운영 계획', form: '일반기안문', date: '2026-07-15', binder: '기획 > 일반', body: '  나. 기    간: 2026. 1. ~ 12. (연중)'},
  ];
  const audit = reportPlanAudit({docs, today: '2027-01-02', origin: ORIGIN, days: 400});
  assert.equal(audit.rows.filter(r => r.id === '301').length, 1, '중복 id 제거');
  assert.equal(audit.rows.find(r => r.id === '301').status, '결과보고 완료', '공백 있는 결과 보고도 매칭');
  const r302 = audit.rows.find(r => r.id === '302');
  assert.equal(r302.end, '2027-12-31', '연말 기안 다음 해 연간 계획은 제목 연도(2027-12-31) 사용');
  assert.equal(r302.status, '진행 중');
  const r303 = audit.rows.find(r => r.id === '303');
  assert.equal(r303.status, '미상신(종료)', '공통어(청소년)만 겹치는 세부 사업 보고는 연간 계획 완료로 오판하지 않는다');
  const r304 = audit.rows.find(r => r.id === '304');
  assert.equal(r304.end, '2026-12-30', '최신 변경계획에 일정이 없으면 직전 변경계획 종료일을 유지한다');
  assert.equal(r304.changes.length, 2);
  const r305 = audit.rows.find(r => r.id === '305');
  assert.equal(r305.end, '2026-12-31', '공백이 들어간 "기    간:" 줄의 연중 기간도 종료일을 읽는다');
});

test('화면·처리기·학습 엔진 연결 검증', () => {
  const rd = f => readFileSync(new URL('../src/live/wc/' + f, import.meta.url), 'utf8');
  const chk = rd('report/report-check.js');
  const act = rd('report/actions.js');
  const eng = rd('drafting/draft-engine.js');
  const st = rd('report/report-state.js');
  for (const name of ['rpAuditRefresh', 'rpAuditXlsx', 'rpAuditDept', 'rpAuditAi', 'rpAuditAiClear', 'rpAuditMark', 'rpAuditOverrides', 'rpAuditSaveMatch', 'rpAuditSaveExclude', 'rpAuditQuickMatch', 'rpAuditClearOv']) {
    assert.match(chk, new RegExp(`data-act="${name}"`), `report-check.js에 data-act="${name}" 포함`);
    assert.match(act, new RegExp(`HOME_ACTS\\.${name}\\s*=`), `actions.js에 HOME_ACTS.${name} 등록`);
  }
  assert.match(chk, /segBar\([^)]*'rpAuditRange'/);
  assert.match(act, /HOME_ACTS\.rpAuditRange\s*=/);
  assert.match(st, /range:\s*'recent'/);
  assert.match(eng, /includeEmptyBody\s*=\s*false/);
  assert.match(eng, /docNoFixed/);
});

test('rpBodyRefs & 부서명 오타 보정: 본문 첫 줄 관련문서번호·연결 번호·부서명 오타를 안전하게 대조하고 날짜·전화·금액은 거른다', () => {
  const refs = rpBodyRefs('1. 기획부-2042(2026. 4. 2.)호, 2056(2026. 4. 6.)호와 관련입니다.\n2. 문의: 032-1234, 일자 2026-06-10, 소요예산 1,500,000원, 붙임 1, 2부.');
  assert.deepEqual(refs, ['기획부-2042(2026. 4. 2.)', '기획부-2056(2026. 4. 6.)']);

  const docs = [
    // 기본항목 refs는 비어 있고 본문 첫 줄에만 관련문서번호 + 부서명 오타(예시 구 부서명) + 날짜 일치
    {id: '501', docNo: '기획부-4168', title: '2026년 예시 워크숍 운영계획', form: '일반기안문', date: '2026-06-10', binder: '기획 > 일반', body: '  가. 일시: 2026. 6. 20.'},
    {id: '601', docNo: '기획부-4500', title: '2026년 예시 워크숍 결과보고', form: '일반기안문', date: '2026-06-25', binder: '기획 > 일반', refs: [], body: '1. 옛기획부-4168(2026. 6. 10.)호와 관련입니다.\n2. 결과를 보고합니다.'},
    // 끝번호(4169)가 타 부서 문서에도 중복되거나 날짜가 다른 경우 오매칭 차단
    {id: '502', docNo: '기획부-4169', title: '2026년 예시 간담회 운영계획', form: '일반기안문', date: '2026-06-10', binder: '기획 > 일반', body: '  가. 일시: 2026. 6. 20.'},
    {id: '602', docNo: '기획부-4501', title: '2026년 예시 간담회 결과보고', form: '일반기안문', date: '2026-06-25', binder: '기획 > 일반', refs: [], body: '1. 타부서-4169(2026. 5. 1.)호와 관련입니다.'},
  ];
  const audit = reportPlanAudit({docs, today: TODAY, origin: ORIGIN});
  const r501 = audit.rows.find(r => r.id === '501');
  assert.equal(r501.status, '결과보고 완료', '본문 관련번호 + 유일 숫자·날짜 일치 시 부서명 오타도 완료 대조');
  assert.equal(r501.reportDocNo, '기획부-4500');
  assert.equal(audit.rows.find(r => r.id === '502').status, '미상신(종료)', '날짜가 다른 타 부서 번호는 오매칭하지 않는다');
});

test('동일 제목 7일 이내 재기안 계획서는 원 계획서에 자동 묶고 어느 번호를 인용해도 완료로 판정한다', () => {
  const docs = [
    {id: '701', docNo: '기획부-2042', title: '2026년 예시 교류회 운영계획', form: '일반기안문', date: '2026-04-02', binder: '기획 > 일반', body: '  가. 일시: 2026. 4. 10.'},
    {id: '702', docNo: '기획부-2056', title: '2026년 예시 교류회 운영계획', form: '일반기안문', date: '2026-04-06', binder: '기획 > 일반', body: '  가. 일시: 2026. 4. 12.'},
    {id: '801', docNo: '기획부-2150', title: '2026년 예시 교류회 결과보고', form: '일반기안문', date: '2026-04-15', binder: '기획 > 일반', refs: [], body: '1. 기획부-2056(2026. 4. 6.)호와 관련입니다.'},
  ];
  const audit = reportPlanAudit({docs, today: TODAY, origin: ORIGIN});
  assert.equal(audit.rows.length, 1, '7일 이내 동일 제목 재기안은 1건으로 묶는다');
  assert.equal(audit.rows[0].docNo, '기획부-2042');
  assert.equal(audit.rows[0].changes.length, 1);
  assert.match(audit.rows[0].changes[0], /기획부-2056/);
  assert.equal(audit.rows[0].end, '2026-04-12', '재기안 계획서 일정을 최신 종료일로 반영한다');
  assert.equal(audit.rows[0].status, '결과보고 완료', '재기안 번호(2056)를 인용한 결과보고도 원 계획서 완료로 판정');
});

test('비정형 월 단위 일정 파싱(월말 추정)과 점검 기간 프리셋(최근 1년·올해·지난해)', () => {
  const rRecent = reportAuditRange('recent', '2026-06-15');
  const rYear = reportAuditRange('year', '2026-06-15');
  const rLast = reportAuditRange('lastyear', '2026-06-15');
  assert.equal(rYear.from, '2026-01-01');
  assert.equal(rYear.to, '2026-06-15');
  assert.equal(rLast.from, '2025-01-01');
  assert.equal(rLast.to, '2025-12-31');
  assert.equal(rRecent.to, '2026-06-15');

  const docs = [
    // 월 단위 범위(2026. 4. ~ 11.) -> 2026-11-30 월말 추정
    {id: '901', docNo: '기획부-901', title: '2026년 예시 아카데미 운영계획', form: '일반기안문', date: '2026-03-20', binder: '기획 > 교육', body: '  가. 기간: 2026. 4. ~ 11.'},
    // 해를 넘기는 월 단위 범위(2026. 11. ~ 2.) -> 2027-02-28 월말 추정
    {id: '902', docNo: '기획부-902', title: '2026년 예시 동계 캠프 운영계획', form: '일반기안문', date: '2026-10-15', binder: '기획 > 교육', body: '  가. 기간: 2026. 11. ~ 2.'},
    // 마침표 없는 일 단위 범위 + 복수 월 범위: 끝 일자(12. 15) 정확 인식 및 복수 범위 최대치 선택
    {id: '905', docNo: '기획부-905', title: '2026년 예시 강좌 운영계획', form: '일반기안문', date: '2026-03-01', binder: '기획 > 교육', body: '  가. 기간: 2026. 4. ~ 12. 15'},
    {id: '906', docNo: '기획부-906', title: '2026년 예시 분할 워크숍 운영계획', form: '일반기안문', date: '2026-01-05', binder: '기획 > 교육', body: '  가. 기간: 2026. 1. ~ 3., 2026. 10. ~ 12.'},
    // 지난해 계획서 + 올해 1월 결과보고 -> 지난해 프리셋 조회 시에도 완료 매칭 유지
    {id: '903', docNo: '기획부-50', title: '2025년 예시 연말 포럼 운영계획', form: '일반기안문', date: '2025-11-10', binder: '기획 > 일반', body: '  가. 일시: 2025. 12. 20.'},
    {id: '904', docNo: '기획부-10', title: '2025년 예시 연말 포럼 결과보고', form: '일반기안문', date: '2026-01-05', binder: '기획 > 일반', refs: ['기획부-50(2025. 11. 10., "x")']},
  ];
  const aYear = reportPlanAudit({docs, today: '2026-12-10', origin: ORIGIN, from: '2026-01-01', to: '2026-12-10'});
  assert.equal(aYear.rows.find(r => r.id === '901').end, '2026-11-30');
  assert.equal(aYear.rows.find(r => r.id === '901').status, '미상신(종료)');
  assert.match(aYear.rows.find(r => r.id === '901').note, /종료일 월말 추정/);
  assert.equal(aYear.rows.find(r => r.id === '902').end, '2027-02-28');
  assert.equal(aYear.rows.find(r => r.id === '902').status, '진행 중');
  assert.equal(aYear.rows.find(r => r.id === '905').end, '2026-12-15', '끝 마침표 없는 일 단위 종료일도 정확히 파싱');
  assert.equal(aYear.rows.find(r => r.id === '906').end, '2026-12-31', '복수 월 범위는 가장 늦은 종료월을 선택');
  assert.equal(aYear.rows.some(r => r.id === '903'), false, '올해 기간에는 지난해 계획서를 포함하지 않는다');

  const aLast = reportPlanAudit({docs, today: '2026-12-10', origin: ORIGIN, from: rLast.from, to: rLast.to});
  assert.equal(aLast.rows.length, 1);
  assert.equal(aLast.rows[0].status, '결과보고 완료', '지난해 계획서도 이듬해 1월 결과보고와 정상 대조');
});

test('수동 판정(갈음 연결·직접 완료 처리·점검 제외)과 부서문서함 후보 대조(자동 완료 금지·비공개 제외·직원명 미노출)', () => {
  const docs = [
    {id: 'p1', docNo: '기획부-10', title: '2026년 「예시 해커톤」 운영계획', form: '일반기안문', date: '2026-05-01', binder: '기획 > 일반', body: '  가. 일시: 2026. 5. 15.'},
    {id: 'p2', docNo: '기획부-11', title: '2026년 자체 점검 계획', form: '일반기안문', date: '2026-05-02', binder: '기획 > 일반', body: '  가. 일시: 2026. 5. 10.'},
    {id: 'p3', docNo: '기획부-12', title: '2026년 「예시 간담회」 운영계획', form: '일반기안문', date: '2026-06-01', binder: '기획 > 일반', body: '  가. 일시: 2026. 6. 10.'},
    {id: 'p4', docNo: '기획부-13', title: '2026년 예시 타시스템 교육 참가 계획', form: '일반기안문', date: '2026-06-05', binder: '기획 > 교육', body: '  가. 일시: 2026. 6. 12.'},
    {id: 'r1', docNo: '기획부-99', title: '2026년 연간 사업 통합 결과보고', form: '일반기안문', date: '2026-12-20', binder: '기획 > 일반', body: '통합 결과'},
    {id: 'r2', docNo: '기획부-95', title: '2026년 상반기 추진실적 제출', form: '일반기안문', date: '2026-07-05', binder: '기획 > 대외', body: '실적 제출'},
  ];
  const deptReports = [
    {id: 'd1', docNo: '기획부-200', title: '2026년 「예시 간담회」 운영 결과보고', date: '2026-06-15', writer: '비노출이름', secret: false},
    {id: 'd2', docNo: '기획부-201', title: '2026년 「예시 간담회」 비밀 결과보고', date: '2026-06-16', writer: '비노출이름', secret: true},
  ];
  const overrides = {
    p1: {type: 'match', reportId: 'r1', reportTitle: '2026년 연간 사업 통합 결과보고', reportDocNo: '기획부-99', reportDate: '2026-12-20', note: '연간 통합 갈음'},
    p2: {type: 'exclude', reason: '자체 계획으로 결과보고 불필요'},
    p4: {type: 'match', reportId: '', reportDocNo: '(수동 완료)', reportTitle: '이수증 제출 완료', reportDate: '2026-12-29', note: '이수증 제출 완료'},
  };
  const audit = reportPlanAudit({docs, today: TODAY, origin: ORIGIN, overrides, deptReports});
  assert.equal(audit.manualCount, 3);
  assert.equal(audit.rows.find(r => r.id === 'p1').status, '결과보고 완료');
  assert.match(audit.rows.find(r => r.id === 'p1').note, /수동 갈음 연결\(연간 통합 갈음\)/);
  assert.equal(audit.excluded.some(x => x.id === 'r1'), false, '수동 갈음 연결된 결과보고는 제외문서에 중복 기록하지 않는다');
  const rp4 = audit.rows.find(r => r.id === 'p4');
  assert.equal(rp4.status, '결과보고 완료', '문서 없이 직접 완료 처리한 계획서도 완료 상태로 반영한다');
  assert.equal(rp4.reportDocNo, '(수동 완료)');
  assert.match(rp4.note, /수동 완료 처리\(이수증 제출 완료\)/);
  assert.equal(audit.rows.some(r => r.id === 'p2'), false, '수동 제외 계획서는 점검표에서 제외문서로 이동');
  assert.ok(audit.excluded.some(x => x.id === 'p2' && /\[수동 제외\]/.test(x.reason)));
  assert.ok(audit.reportOptions.some(o => o.id === 'r2' && o.scope === '참고 문서'), '추진실적·정산 등 참고 문서도 선택 후보에 포함');

  const rp3 = audit.rows.find(r => r.id === 'p3');
  assert.equal(rp3.status, '미상신(종료)', '부서 후보만으로는 자동 완료 처리하지 않는다');
  assert.equal(rp3.deptCandidates.length, 1, '비공개 부서문서는 후보에서 제외한다');
  assert.equal(rp3.deptCandidates[0].id, 'd1');
  assert.equal('writer' in rp3.deptCandidates[0], false, '부서 후보에 직원 이름은 담지 않는다');

  const sheets = reportPlanAuditXlsxSheets(audit);
  assert.match(sheets[0].sub[0], /수동 판정 3건 반영/);
});

test('AI 후보 추천: 입력 조립(근무상황부·보안문서·본문 제외)·화이트리스트 파싱(허위 ID 차단)·audit 프롬프트 검증', () => {
  const docs = [
    {id: 'p1', docNo: '기획부-10', title: '2026년 예시 포럼 참가 계획', form: '일반기안문', date: '2026-07-01', binder: '기획 > 교육', sec: '일반문서', open: '공개', body: '  가. 일시: 2026. 7. 10.'},
    {id: 'p_sec', docNo: '기획부-11', title: '2026년 보안 점검 계획', form: '일반기안문', date: '2026-07-02', binder: '기획 > 일반', sec: '보안문서', body: '  가. 일시: 2026. 7. 11.'},
    {id: 'r1', docNo: '기획부-80', title: '2026년 하계 역량강화 결과보고', form: '일반기안문', date: '2026-07-20', binder: '기획 > 교육', sec: '일반문서', open: '공개', body: '민감본문내용포함'},
    {id: 'r_trip', docNo: '기획부-81', title: '2026년 출장 결과보고(홍길동)', form: '일반기안문', date: '2026-07-21', binder: '근무상황부 > 기획부', body: '출장'},
    {id: 'r_sec', docNo: '기획부-82', title: '2026년 비공개 감사 결과보고', form: '일반기안문', date: '2026-07-22', binder: '기획 > 일반', sec: '일반문서', open: '비공개(5호)', body: '비밀'},
  ];
  const audit = reportPlanAudit({docs, today: TODAY, origin: ORIGIN});
  assert.ok(audit.reportOptions.some(o => o.id === 'r1'), '일반문서 결과보고는 선택 후보에 포함된다');
  assert.ok(audit.reportOptions.some(o => o.id === 'r_sec'), '본인 비공개(5호) 결과보고도 수동 갈음 드롭다운에서는 선택할 수 있다');
  assert.equal(audit.reportOptions.some(o => o.id === 'r_trip'), false, '근무상황부 출장 결과보고는 선택 후보에서 제외한다');
  const payload = reportAuditAiPayload(audit);
  assert.equal(payload.targetCount, 1);
  assert.equal(payload.candCount, 1);
  assert.ok(payload.text.includes('id:p1') && payload.text.includes('id:r1'));
  assert.equal(payload.text.includes('p_sec'), false, '보안 계획서는 AI 페이로드에서 제외한다');
  assert.equal(payload.text.includes('r_trip'), false, '근무상황부·출장 결과보고는 AI 페이로드에서 제외한다');
  assert.equal(payload.text.includes('r_sec'), false, '비공개·보안 문서는 AI 페이로드에서 제외한다');
  assert.equal(payload.text.includes('민감본문내용포함'), false, 'AI 페이로드에는 본문 원문을 보내지 않는다');

  const raw = '```json\n[{"planId":"p1","reportId":"r1","reason":"포럼 참가 내용 포함"},{"planId":"fake","reportId":"r1","reason":"허위"},{"planId":"p1","reportId":"fake2","reason":"허위2"}]\n```';
  const parsed = reportAuditParseAi(raw, payload.planIds, payload.reportIds);
  assert.deepEqual(parsed, [{planId: 'p1', reportId: 'r1', reason: '포럼 참가 내용 포함'}]);
  assert.deepEqual(reportAuditParseAi('JSON 아님', payload.planIds, payload.reportIds), []);

  const prompt = reportAiPrompts('audit', payload.text);
  assert.match(prompt.system, /planId/);
  assert.match(prompt.user, /id:p1/);
});
