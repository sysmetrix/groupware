// 결과보고 누락 점검 현황 갱신·3시트 엑셀 내보내기 단위 테스트(v1.273).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reportPlanAudit, reportPlanAuditXlsxSheets} from '../src/live/report-model.mjs';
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
  assert.match(chk, /data-act="rpAuditRefresh"/);
  assert.match(chk, /data-act="rpAuditXlsx"/);
  assert.match(act, /HOME_ACTS\.rpAuditRefresh\s*=/);
  assert.match(act, /HOME_ACTS\.rpAuditXlsx\s*=/);
  assert.match(eng, /includeEmptyBody\s*=\s*false/);
  assert.match(eng, /docNoFixed/);
});
