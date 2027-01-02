// Builds the in-browser bundle (collector + analysis + integrated work center) and bookmarklets.
// Usage: node scripts/live-build.mjs [--out-dir <dir>] [--copy-to <dir>]
//   <out>/gw-live.js            bundle (Aside injection / DevTools snippet)
//   <out>/bookmarklet.txt       install bookmark: stores the bundle in this browser and opens the work center
//   <out>/bookmarklet-mini.txt  launch bookmark: opens the stored work center (tiny)
//   <out>/install.html          page with both draggable bookmarks
//   <out>/extension/            Chrome/Edge extension (policy.js is kept when an administrator changed it)
// <out> defaults to build/live. Use --out-dir for isolated builds (tests) so the real build and its policy stay untouched.
// The output is a pure function of the sources: no clock or machine value goes into the bundle, so the SHA-256 is reproducible.
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import crypto from 'node:crypto';
import {gzipSync, deflateRawSync, constants as zc} from 'node:zlib';
import {minifySafely, TERSER_VERSION} from './terser-minify.mjs';
import {wcPartNames} from './lib/wc-parts.mjs';
import {planPolicyChunk, SHA_TOKEN} from './lib/policy-chunk.mjs';
import {foldGuards} from './lib/guards.mjs';
import {parseFragment, walk as walkAst} from './lib/js-ast.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_OUT_DIR = path.join(ROOT, 'build', 'live');
// 1376KB(v1.41.0, 1366KB에서 상향: 설정 화면 개편(스위치·바로가기·긴급 키워드 칩·기본값 복원·요약) 약 +7.4KB. 사람 승인 범위 최대 1380KB 안). 1366KB(v1.39.0, 1360KB에서 상향: 계정별 AI 키 분리·다른 계정 자료 정리·문서 처리 담당 안내 약 +3.3KB, 문구를 먼저 줄였으나 부족. 사람 승인 범위(최대 1380KB) 안이며 승인 확인 필요). 1360KB(v1.28.0, 1340KB에서 상향: 고도화 2차 묶음에서 wc.css 죽은 규칙·덮인 선언을 먼저 덜어 번들 -9.7KB(화면 336장 전후 바이트 동일 확인) 했으나, 덮개 공통 가드·지출결의 준비 창 실패 표시·자원 종류별 예약 준비·주 근무시간·사용 기록 핵심 4 약 +17KB로 초과. 사람 승인: 정리 뒤 모자라는 만큼, 최대 1380KB). 1340KB(v1.24.0, 1320KB에서 상향: v1.23 메뉴 통폐합·홈 리뉴얼로 여유가 약 1.9KB만 남은 뒤 비서 대화의 결의 전 증빙 도구·사업 합계 답·먼저 할 일 개인 ToDo 반영 약 6KB 추가로 초과, 다음 수정 여유 확보). 1320KB(v1.21.1, 1300KB에서 상향: v1.21.0 배포 뒤 여유가 177바이트뿐이라 결재 기본 탭·일정 오늘 선택 추가로 17바이트 초과, 다음 수정 여유 확보). 1300KB(v1.21.0, 1280KB에서 상향: v1.18~v1.20으로 상한에 붙은 뒤 예산 집행 > 카드 사용내역 약 13KB와 모든 날짜 칸의 날짜 고르기 통일 약 7KB 추가로 초과). 1280KB(v1.17.0, 1120KB에서 상향: 그룹웨어 ToDo 연동 할 일 관리와 예산 집행 계획·예상 집행률 화면 약 85KB 추가, 기존 기능에서 덜어 낼 죽은 코드는 v1.16에서 거의 다 정리함). 1120KB(v1.11.0, 1100KB에서 상향: 노트북 실업무 흐름 보강 뒤 0.5KB 초과, 업데이트 내역 문구를 먼저 줄였으나 부족). 1100KB(v1.7.0, 1080KB에서 상향). 그 전에 덜어 낸 것: 죽은 CSS(v0.98), 쓰지 않는 공개 함수(v1.0), 업데이트 내역 축소(v1.1·v1.6), 덮어쓴 CSS(v1.2).
// 남은 큰 몫은 기능 코드와 AI 도구 설명이다. 번들은 브라우저 저장소에 약 1.0M자로 들어가며 한도(약 5.2M자)에 여유가 크다.
// 근태·결과보고·운영계획 인터랙티브 모달과 자동화 개선을 위해 상한을 1400KB로 관리한다.
// 1440KB(v1.49.0, 1432KB에서 상향: 버튼 체계 통일·ⓘ 말풍선·근태 달력 보강이 약 +3KB. 여유 약 8KB를 남긴다).
// 1432KB(v1.48.0, 1404KB에서 상향: 월별 주차 근무시간 카드(막대·일별 펼침)·지문 없는 날 확인·재단 양식 엑셀 내려받기(순수 모듈 2개 + 화면 조각 + 스타일)가 약 +24KB. 1404KB 설명은 아래).
// 1404KB(v1.47.0, 1400KB에서 상향: 홈 개편의 담당사업 예산 집행률·잔여 연차 시각화 카드가 약 +0.8KB로 초과했다. 홈 자동화 카드·죽은 예산 한 줄 코드는 먼저 덜어 냈다. 다음 묶음에서 기능을 더하기 전에 번들을 줄일 것).
// 1518KB(2026-12-05, 사용자 승인, 1512KB에서 상향: Claude API 키 연결(요청·응답 형식 변환, 키 설정 안내, 확장 경유 호출)이 약 +4.4KB).
// 1512KB(v1.70.0, 1506KB에서 상향: LED 패널 기간 예약(기간 검사·겹침·기본 기간 순수 함수, 기간 입력 칸)이 약 +4KB. 업데이트 내역은 한 줄로 줄였다).
// 1506KB(v1.67.0, 1500KB에서 상향: 할 일 첨부 목록 복구·원본 보기 단추·사용성 묶음의 누적분 약 +1KB, 여유 확보).
// 1500KB(v1.63.0, 1496KB에서 상향: 설정 구역별 기본값·변경 개수 표시가 약 +2KB).
// 1496KB(v1.61.0, 1490KB에서 상향: 설정 '비서·AI' 구역·알림 종류·시간 설정이 약 +5KB).
// 1490KB(v1.58.0, 1476KB에서 상향: 자동화 쉬는 날 건너뛰기·조용히·알림·시각 변경과 '비는 시간 찾기' 도구가 약 +12KB. 번들 압축은 이득 대비 위험이 커서 접은 상태(계획서 6절)).
// 1476KB(v1.56.0, 1470KB에서 상향: 비서 대화 라우팅 보강(지난주 근무시간·주당 근무시간 표·월 마감·"몇 시까지" 이름 오인)이 약 +0.9KB. 업데이트 내역 상세는 v1.55.0에서 이미 3→2건으로 줄였다).
// 1470KB(v1.53.0, 2026-12-03, 1460KB에서 상향: 내 화면 설정(시작 화면·화면 밀도·홈 구역 선택·근무시간)·설정 찾기·시간대 추천 질문이 약 +7KB. 죽은 코드 9건을 먼저 덜어 냈다).
// 1460KB(v1.49.0, 2026-12-03, 사용자 승인): #184(1455KB) + v1.49.0 버튼 체계 통일·ⓘ 말풍선·근태 달력 보강(+3KB) 반영.
// 1480KB(R2, 2026-12-06, 내림): typeof 가드 접기·긴 글자 묶어 압축으로 1514KB→1457KB. 기능 추가 여유 약 23KB를 남기고 낮췄다. 올릴 때는 이유와 날짜를 위에 적는다.
// 1520KB(v1.79.0, 2026-12-07, 1480KB에서 상향: 에이전트 팀(조정·전문·정리·검토 담당)과 ChatGPT 연결·여러 AI 회사 관리가 약 +35KB. 채팅 지연 로딩은 r1-chat-lazy-load.md대로 아직 보류).
// 1540KB(v1.80.0, 2026-12-07, 1520KB에서 상향: 사용자가 고른 '다른 영역으로 확장' 4가지 — 화면별 AI 팀 점검, 메일·첨부 AI 정리 회사 넘김, 자동화 팀 정리, 기안 문장 작성·검토 — 약 +15KB).
// 1560KB(v1.82.0, 2026-12-07, 1540KB에서 상향: 사용자 요청 '홈 일정 그래프를 더 인터랙티브하게 살려라' — 하루 띠 줄(내 일정·자원·부서 사람)·빈 시간·고른 칸 자세히·다른 날 보기·마우스 시각 표시 약 +10KB. 옛 한 줄 일정 코드는 지웠다).
// 1570KB(v1.86.0, 2026-12-07, 1560KB에서 상향: 사용자 요청 '할 일 첨부는 보거나 수정할 수 있어야 한다' — 첨부 미리보기 창·원본 내려받기·바꾸기·빼기 약 +6KB. v1.85.0 공휴일 반영으로 남은 여유가 0.4KB였다).
// 1600KB(v1.90.0, 2026-12-08, 1590KB에서 상향: 할 일 목록·보드·개인 편집 사용성 개선(빈 상태, 오류 복구, 구분 표시)으로 약 3KB 늘어 사용자 결정으로 상향. 이전 기록: 1590KB(v1.88.0, 2026-12-08, 1570KB에서 상향: 사용자 요청 '연차·휴가 사용 내역을 엑셀·hwpx로 내려받을 수 있어야 한다' — 표를 엑셀·한글 문서로 만드는 doc-export.mjs(OWPML·SpreadsheetML 뼈대 글자) 약 +18KB. 다른 표 내려받기에도 다시 쓴다).
// 1625KB(v1.91.0, 2026-12-08, 1600KB에서 상향: 사용자 요청 '공공데이터·법제처로 지역·청소년·청년 정책 동향을 보는 페이지' — 보고 > 정책 동향 화면(policy/)·계산(policy-model.mjs)·둘러보기용 지어낸 자료 약 +19KB, 배포 번들 1619KB).
// 1630KB(v1.94.0, 2026-12-08, 1625KB에서 상향: 사용자 요청 '9세~24세 청소년, 19~34세 청년 인구 구분' — 1세 단위 행정동 인구 찾기·더하기 약 +2KB, v1.92.0으로 남은 여유가 없었다).
// 1635KB(v1.95.0, 2026-12-08, 1630KB에서 상향: 사용자 요청 '다른 컴퓨터에서도 정책 동향이 자동으로 동기화' — 인증키·주제를 그룹웨어 개인 ToDo 기록으로 맞추는 policy/sync.js 약 +5KB).
// 1640KB(v1.96.0, 2026-12-08, 1635KB에서 상향: 사용자 지적 '연결 설정을 하단 토글로 허접하게 만들지 말고 제대로' — 자료별 연결 창·발급 안내·맞춤 상태(policy/connect.js) 약 +5KB).
// 1644KB(2026-12-08, 1640KB에서 상향: 신청 창의 휴가 원장 재조회와 유형별 차감 미리보기).
// 1646KB(v1.98.2, 2026-12-08, 1644KB에서 상향: 비서 대화·명령창에서 보상휴가 시간을 신청 창으로 넘기는 검증과 안내 약 +0.4KB, 여유가 없었다).
// 1648KB(2026-12-08, 1646KB에서 상향: 사용자 요청 '기안문 바로 가기 링크를 탭으로' - 할 일 메모 속 그룹웨어 주소를 눌러 새 탭·처리 창으로 여는 바로 가기 칸 약 +0.7KB, 여유가 없었다).
// 1660KB(v1.100.0, 2026-12-08, 1648KB에서 상향: 사용자 요청 '계획서를 찾아 결과보고 할 일을 자동으로 만드는 버튼' - 결과보고 할 일 찾기 창(todo/report-sync.js)과 판정 함수 tdReportSync 약 +9.5KB).
// 1662KB(v1.103.0, 2026-12-08, 1660KB에서 상향: 사용자 요청 '메모 갱신 버튼' - 결과보고 할 일 찾기 창에 메모 첫 줄 갱신 칸(refresh)과 판정 약 +1.1KB, 여유 0.2KB였다).
// 1664KB(v1.104.1, 2026-12-09, 1662KB에서 상향: 설정 화면을 구역별 한 창·상태 메뉴·고급 접기로 재구성하며 설정 화면 CSS와 구역 전환 코드 예산을 약 0.35KB 넘었고, 올린 뒤 여유는 약 1.7KB).
// 1674KB(v1.106.10, 2026-12-10, 1672KB에서 상향: 사용자 요청 '다가오는 일정·기한 표가 허접하다' - 날짜별 아젠다 목록(schedule/calendar.js)과 .ag-* CSS 약 +2.3KB로 예산을 약 0.3KB 넘었고, 올린 뒤 여유는 약 1.7KB).
// 1702KB(v1.107.0, 2026-12-10, 1674KB에서 상향: 사용자 요청 '정책 동향·관련 뉴스·날씨를 홈에서' - 홈 카드 3개(policy/policy-home.js, outlook/outlook.js)·계산(outlook-model.mjs)·CSS 약 +25KB를 설명·주석을 뺀 뒤 배포 번들 1699KB로 맞췄고, 여유는 약 2.5KB).
// 1706KB(v1.107.1, 2026-12-10, 1702KB에서 상향: 사용자 요청 '할 일 여러 개 추가의 사용성과 디자인' - 읽은 결과 미리보기·줄 빼기·기본 기한/중요도·지난 날짜 표시(todo/todo-views.js)와 CSS 약 +4KB로 예산을 약 0.8KB 넘었고, 올린 뒤 여유는 약 3KB).
// 1720KB(v1.108.0, 2026-12-10, 1706KB에서 상향: 사용자 요청 '국회·청소년정책연구원·청년·정부 AI 공공데이터 연결 고도화' - 입법예고·청원·연구보고서·정부 발표(정책브리핑)·조사 문항(청소년정책연구원) 피드와 홈 카드 자료 종류 선택(policy/policy.js·policy-home.js·policy-model.mjs) 약 +13KB, 여유 약 2KB).
// 1740KB(v1.109.0, 2026-12-10, 1720KB에서 상향: 사용자 요청 '할 일 업무 종류 탭·사업별 보기·제목 정리' - 종류·사업 모델(todo-plan.mjs) 약 +5KB, 종류 탭·사업 거르기·진행 단계·제목 정리 창(todo/kinds.js) 약 +11KB와 CSS 약 +5KB로 예산을 약 16KB 넘었고, 올린 뒤 여유는 약 3KB).
// 1746KB(v1.109.1, 2026-12-10, 1740KB에서 상향: 사용자 요청 '온통청년 등 청년 정책 연결 구현' - 온통청년은 CORS 403·심사 승인 키라 직접 호출이 안 되어, 같은 공공데이터 키로 청년·청소년 지원 정책을 주는 정부24 공공서비스 피드(policy/policy.js 로더·탭, policy-model.mjs 파서·범위) 약 +2KB로 예산을 약 0.8KB 넘었고, 올린 뒤 여유는 약 5KB).
// 1756KB(v1.111.0, 2026-12-10, 1752KB에서 상향: 사용자 요청 '결재 상태 탭이 결재중·결재완료 등을 시각화' - 결재 상태 종류 판정(briefing.mjs) 약 +1.5KB, 상태 칩·비율 막대·거르기 단추(work/approval-mail.js)와 CSS 약 +2.5KB로 예산을 5바이트 넘었고, 올린 뒤 여유는 약 4KB).
// 1780KB(v1.114.0, 2026-12-10, 1760KB에서 상향: 사용자 요청 '정책 동향 페이지 고도화와 추가 공공데이터' - 법제처 행정규칙·법령해석례와 복지로 복지서비스 파서·로더(policy-model.mjs·policy/policy.js) 약 +6KB, 핵심 한눈에·달별 막대 거르기·처리 현황·인구 추이·행정동 순위·묶음 탭·거르기 칸(policy/policy.js)과 CSS 약 +12KB로 예산을 약 17KB 넘었고, 올린 뒤 여유는 약 3KB).
// 1790KB(v1.116.0, 2026-12-10, 1780KB에서 상향: 사용자 요청 '다른 출처의 공공데이터 연결' - 성평등가족부 청소년수련시설·청소년활동진흥원 수련활동 신고(시설 안전 평가) 시설 탭(policy/policy.js 로더·목록)과 열린국회 본회의 표결 줄(policy-model.mjs 파서) 약 +6KB로 예산을 약 6KB 넘었고, 올린 뒤 여유는 약 4KB).
// 1802KB(v1.117.0, 2026-12-10, 1790KB에서 상향: 사용자 요청 '청소년 종합 실태조사 통계·인증프로그램 연결' - 인증프로그램 탭·목록(policy/policy.js, policy-model.mjs 파서)과 실태조사 통계 목록·표(policy/policy.js)와 CSS 약 +8KB로 예산을 약 8KB 넘었고, 올린 뒤 여유는 약 4KB).
// 1822KB(v1.118.0, 2026-12-10, 1802KB에서 상향: 사용자 요청 '정책 동향 모드화·재구조화로 논리력·설명력·트렌드성·활용성 극대화' - 다섯 모드 화면(policy/modes.js)과 해석 문장·주제 비교·스냅샷·근거 바구니 계산(policy-model.mjs)과 CSS 약 +17KB로 예산을 약 17KB 넘었고, 올린 뒤 여유는 약 3KB).
// 1828KB(v1.119.0, 2026-12-10, 1822KB에서 상향: 사용자 요청 '시설을 누르면 홈페이지로 가는 등 고도화' - 시설 홈페이지·지도 링크, 펼침 상세(운영·연락·시간·안전평가 분야별·신고 활동·인증 프로그램), 안전한 주소·지도·전화 변환(policy-model.mjs)과 CSS 약 +2.5KB로 예산을 약 2.3KB 넘었고, 올린 뒤 여유는 약 3.5KB).
// 1836KB(v1.120.0, 2026-12-10, 1828KB에서 상향: 사용자 요청 '인구 추이를 월별·연도별로 고르고 토글 없는 정리된 표로' - 인구 추이 그래프·표·달 더 받기(policy/pop.js)와 시계열·표·TSV 계산(policy-model.mjs)과 CSS 약 +8KB로 예산을 약 4.3KB 넘었고, 올린 뒤 여유는 약 3.7KB).
// 1846KB(v1.121.0, 2026-12-10, 1836KB에서 상향: 사용자 지적 '클릭해서 찾아가 보기가 어려워졌다, 정렬되고 한눈에 파악되게' - 한눈에 한 화면(자료 현황판·바로가기·새 자료·해석·주제 비교·추이)과 모아보기·평평한 자료 탭·정렬(policy/board.js·modes.js)과 현황판 계산(policy-model.mjs)과 CSS 약 +14KB(옛 추이 모드·묶음 단계·요약 카드 삭제분 뺌)로 예산을 약 6.5KB 넘었고, 올린 뒤 여유는 약 3.5KB).
// 1853KB(v1.122.0, 2026-12-10, 1846KB에서 상향: 사용자 지적 '줄글은 안 읽게 된다, 시각화해서 한눈에 볼 수 있는 대시보드로, 자세한 것은 탭에서' - 지표 카드·마감 띠·처리 도넛·주제 막대(policy/dash.js)와 지표 계산(policy-model.mjs)과 CSS 약 +9KB(옛 브리핑 화면 삭제분 뺌)로 예산을 약 4KB 넘었고, 올린 뒤 여유는 약 3KB).
// 1858KB(v1.123.0, 2026-12-11, 1853KB에서 상향: 사용자 지적 '구글 계정만 넣으면 캘린더가 하나만 보인다, 이메일을 넣으면 고를 수 있어야 한다' - 구글 캘린더 목록 불러오기·고르기 화면(schedule/gcal.js)과 확장 읽기(ext/background.js·bridge.js) 약 +5KB로 예산을 약 2KB 넘었고, 올린 뒤 여유는 약 2.7KB).
// 1864KB(v1.124.0, 2026-12-11, 1858KB에서 상향: 사용자 지적 '주제가 선택인지 안 보이고 주제가 좁고 처음 받을 때 로딩 화면이 없어 불안하다' - 주제 12개 추가와 고르기 화면, 받는 중 진행 화면(policy/modes.js·policy.js)과 CSS 약 +4KB로 예산을 넘겨 올림, 올린 뒤 여유는 약 3KB).
// 1892KB(v1.133.0, 2026-12-11, 1864KB에서 상향: 사용자 요청 '지역을 넓혀 다른 시·군과 세부 탐색, 인구를 한 곳으로, 핵심 문장 개선, 레이아웃 고도화' - 경기도 시·군 인구 받기·연령 직접 지정·행정동 표·비교(policy/pop.js·policy.js)와 시·군 계산(policy-model.mjs)과 CSS 약 +24KB로 예산을 넘겨 올림, 올린 뒤 여유는 약 3KB).
// 1896KB(v1.137.0, 2026-12-11, 1892KB에서 상향: 사용자 지적 '부서문서함도 내 문서함과 같이, 미흡한 부분도 개선' - 부서문서함 상태·기안자·문서 구분 막대와 결재 목록 찾기(서버 검색 포함)가 약 +1.5KB로 예산을 약 1.4KB 넘었고, 올린 뒤 여유는 약 2.6KB).
// 1900KB(v1.138.0, 2026-12-11, 1892KB에서 상향: 사용자 지적 '지역 인구가 대상별로 적합하게 바뀌지 않고 일률적' - 주제(대상)마다 나이·성별 무리와 근거(policy-model.mjs), 무리 고르기·여성 칸(pop.js·policy.js)으로 약 +5KB, 올린 뒤 여유는 약 3KB).
// 1905KB(v1.139.0, 2026-12-11): 위 두 작업(부서문서함 +1.5KB, 대상별 인구 +5KB)을 함께 합친 값이라 1900KB를 넘어 올림.
// 1909KB(v1.140.0, 2026-12-11, 1905KB에서 상향: 사용자 지적 '그룹웨어에는 기안 검색이 있는데 비서에는 없다' - 상신문서·부서문서함 상세검색(기간·제목·문서번호·양식·발송처·결재상태·기안자 등, 서버 조회·5분 캐시)과 수집기 검색 조건 변환이 약 +5KB로 예산을 약 2.5KB 넘었고, 올린 뒤 여유는 약 1.5KB).
// 1912KB(v1.140.0, 2026-12-11, 1905KB에서 상향: 사용자 지적 '인증 프로그램은 눌러도 내용을 못 보고, 보고서 근거 체크가 무슨 의미인지 모르겠다, 실무에 쓰이게' - 인증 프로그램 상세·검색(policy/youth.js), 근거 노트(자리·메모·시사점)와 번호 붙은 개조식 초안(policy/modes.js, policy-model.mjs)과 CSS로 약 +5KB, 올린 뒤 여유는 약 2KB).
// 1918KB(v1.141.0, 2026-12-11): 결재 상세검색(+5KB)과 정책 동향 근거 노트(+7KB)를 함께 합친 값이라 1912KB를 넘어 올림.
// 1921KB(v1.142.0, 2026-12-11, 1918KB에서 상향: 사용자 요청 '구글 캘린더 월 기본, 더보기가 안 나오게 높이 조절' - 높이 조절 줄(자동·5·8·12·20건·막대)과 처리기(schedule/gcal.js·actions.js) 약 +2KB, 올린 뒤 여유는 약 1.5KB).
// 1924KB(v1.143.0, 2026-12-11, 1921KB에서 상향: 보고 메뉴 점검 - 월간 프리셋·초안 시각 안내와 업무 현황의 8주 상신 막대·양식별 TOP5·기한 목록·근태 요일 머리가 약 +2.5KB, 올린 뒤 여유는 약 0.5KB).
// 1925KB(v1.143.0, 2026-12-11, 1921KB에서 상향: 사용자 지적 '홈 관련 뉴스가 혼잡하다며 계속 안 된다' - 뉴스를 두 경로(allorigins·rss2json)로 동시에 받는 코드, RSS 원문 파서, 정부 발표 범위와 대체 표시(outlook/outlook.js·outlook-model.mjs)로 약 +2KB, 올린 뒤 여유는 약 2KB).
// 1927KB(v1.144.0, 2026-12-11): 보고 메뉴 점검(+2.5KB)과 홈 뉴스(+2KB)를 함께 합친 값이라 1925KB를 넘어 올림.
// 1946KB(v1.145.0, 2026-12-12, 1927KB에서 상향: 사용자 지적 '인증 프로그램·청소년 시설은 청소년에만 해당하는데 모든 주제에 있다, 다른 대상은 상응하는 탭이 필요' - 주제별 탭 구성표와 현장 탭(18개 주제의 이름·소개·확인된 누리집 바로가기 27곳·공공데이터 3종 읽기·표·활용신청 안내), 청소년 자료 불러오기 제한이 약 +17.7KB. 대부분 한글 문구(글자당 3바이트)라 줄이기 어렵다).
// 1950KB(v1.149.0, 2026-12-12, 1946KB에서 상향: 사용자 지적 '홈·일정 근태에 시간외·휴일근무가 빠지고 몇 개만 보인다' - 신청 현황과 일별 기록 합치기(mergeAttendanceRows), 근무일대체, 결재 중 시간외, 겹침 쌓기가 약 +3KB. 올린 뒤 여유는 약 1KB).
// 1958KB(v1.151.0, 2026-12-12, 1950KB에서 상향: 사용자 요청 '오늘 한 개선을 같은 패턴의 다른 화면에도' - 범용 이어 불러오기(찾기·문서 찾기·메일 검색·할 일), 홈 정책 카드의 다른 주제·현장 바로가기·인구 받기, 주제별 뉴스 검색어 15개, 설정의 확장 기능 상태가 약 +6KB. 대부분 한글 문구(글자당 3바이트)라 줄이기 어렵다).
// 1960KB(v1.154.1, 2026-12-12, 1958KB에서 상향: 사용자 요청 '문서 닫을 때 경고가 길고 결재완료 문서에도 뜬다' - 결재완료 판정(paneDocDone)·칸별 기준 비교·원장 원본 열기와 업데이트 내역 문구가 약 +1KB로 예산을 120바이트 넘었고, 올린 뒤 여유는 약 1KB).
// 1964KB(v1.155.0, 2026-12-12, 1960KB에서 상향: 사용자 요청 '일정 달력의 스크롤 압박 해결' - 날짜 칸 묶기·줄 제한(calendar.js)과 모두 펼치기 설정, 하루 상세 고정 CSS 약 +1.5KB와 앞선 결의 원본 열기 수정으로 여유가 바닥나 상향했고, 올린 뒤 여유는 약 2.5KB).
// 1968KB(v1.159.0, 2026-12-12, 1964KB에서 상향: 사용자 요청 '상담복지개발원 공공데이터 전부 반영' - 자료 31종은 번들 밖 정적 파일로 두고, 상담·복지 탭의 표·시설 목록 화면 코드(policy/kyci.js)만 약 +2.4KB라 올렸고, 올린 뒤 여유는 약 1.7KB).
// 1969KB(v1.160.0, 2026-12-13, 1968KB에서 상향: 사용자 요청 '청소년 시설 통합·상담 통계 재구조화' - 시설 탭(facility.js)과 통계 탭(kyci.js) 화면 코드가 앞선 시설 목록 코드를 대체하고도 약 +0.2KB 늘고, 같은 날 들어온 머리줄 개편(v1.159.3)이 약 +0.2KB라 여유가 바닥나 상향했고, 올린 뒤 여유는 약 0.8KB. 자료 자체는 번들 밖 정적 파일).
// 1975KB(v1.161.0, 2026-12-13, 1969KB에서 상향: 사용자 요청 '헤더 빠른 작업·아이콘 인터랙션 개선 및 이름 영역 내 카드 팝오버 교체' - 헤더 아이콘 인터랙션 CSS와 내 카드 팝오버(core/overlays.js·wc.css) 약 +4.5KB로 예산을 넘어 상향했고, 올린 뒤 여유는 약 2.5KB).
// 정책 동향 묶음(gw-policy-<sha>.js)의 크기 상한. 본 번들 상한과 따로 둔다(v1.167: 156KB로 시작해 200KB, v1.174: 정책 계산 모듈 약 75KB를 묶음으로 옮겨 260KB,
// v1.201: 264KB. 사용자 승인 샘플대로 시설·현장·공공·경영 첫 화면을 그림 위주로 바꾸며 약 +13KB. 쓰지 않던 옛 추이 화면·출처 설명·요약 함수 약 10KB를 먼저 지웠고 모자란 만큼만 올렸다). 늘리려면 이유를 적는다.
// v1.206: 280KB. 사용자 지시 '남은 것도 모두 처리' - 부처 입법예고·부천시의회 의안·공모사업 읽기와 첫 화면 연결, 보고서 초안의 법적 근거 자동 문장이 약 +11KB(대부분 한글 문구).
// v1.208: 297KB. 사용자 요청 '이전에 있던 카테고리와 자료를 따로 정리해 활용도를 높여라' - 분석 모음 보기(policy/insight.js)와 문장·표·지난 자료 계산(policy-model.mjs).
// v1.210: 300KB. 사용자 지시 '묻지 말고 완료해' - 주제 비교를 18개 주제로 넓히는 받기·보관·실패 안내.
// v1.212: 304KB. 사용자 요청 '정부 발표에 새로 고침이 없고 뉴스가 별로 없다' - 부처 보도자료 받기·합치기와 정부 발표만 새로 받는 함수(policy.js·policy-model.mjs) 약 +3KB.
// v1.261: 400KB. 반복 작업 기록기(화면 조각 5개와 recorder-model.mjs)를 본 번들에서 이 묶음으로 옮겼다. 본 번들은 그만큼 줄었다.
// v1.267: 460KB. 흐름·보고 화면(조각 5개)과 report-model.mjs를 본 번들에서 옮겨 와 약 +60KB. 본 번들은 그만큼 줄었다.
// v1.279 460→480KB: 부천시 공고 읽기·공모 주제별 보기·지역 지표와 예산 집계표(약 +22KB).
// v1.284: 500KB. KPI 마감 탭(report/kpi-close.js)과 계산(kpi-close-model.mjs) 약 +20KB.
export const MAX_POLICY_CHUNK_BYTES = 500 * 1024;
// 2000KB(2026-12-23, 1975KB에서 상향: v1.218.0 구글 캘린더 화면으로 여유가 거의 없던 뒤 기록기의 표·새 창·고르기 칸 기록과 여러 건 실행이 약 +20KB).
// 2100KB(2026-12-23, 사용자 승인 최적화 1~7번: 2000KB에서 배포 번들이 2,045.8KB(여유 2.2KB, 0.1%)까지 차 기능 한 줄이면 빌드가 멈추는 상태라 다음 수정 여유(약 100KB)를 확보했다. terser passes 3→2로 +44B).
// v1.235.1(2026-12-25): 상한은 그대로 두고 템플릿의 고정 글자까지 묶어 배포 번들을 2,144.7KB에서 약 1,996KB(천 바이트 단위)로 줄였다. 여유 약 154KB.
// 2160KB(2026-12-26, v1.245.0): 같은 날 들어간 네 묶음(예산 집계·비교, 원본 연결, 정책 동향, 연간 실적·새해 준비)으로 2,103.2KB가 되어 3.2KB 넘었다. 내역은 이미 4건만 싣고 안 쓰는 이름도 빼고 있어 덜 자리가 거의 없다. 사용자 지시(고도화 완료, 의사결정은 스스로)에 따라 60KB만 올렸다.
// 2200KB(2026-12-26, v1.250.0): 명령줄·이벤트(v1.248)로 여유가 16KB만 남은 데다 업무 흐름 화면(계산·화면·CSS)이 약 +18KB다. 다음 수정 여유까지 40KB만 올렸다.
// 2240KB(v1.255.0, 2026-12-26, 2200KB에서 상향: 사용자 요청 '부서 전체의 문서함으로 부서가 어떻게 운영되는지 노드로 보이는 화면'과 '만든 화면을 할 일의 기능으로' - 부서 전체(monitor/dept.js), 이어보기·결재 진행(todo/todo-chain.js, todo-route.js), 계산(route-model.mjs)과 CSS 약 +37KB, 올린 뒤 여유는 약 12KB).
// 2264KB(v1.256.0, 2026-12-27, 2240KB에서 상향: 사용자 요청 '일정표를 인터랙티브하게', '움직이는 화면을 초기에', '홈도 움직이게' - 끌어서 넘기고 확대하는 시간 띠와 홈의 지금 흐름(todo/river.js)·자리 계산·CSS 약 +11KB. 옛 일정표 표와 CSS는 지웠다. 올린 뒤 여유는 약 15KB).
// 2272KB(v1.259.0, 2026-12-27, 2264KB에서 상향: 조회 실패·센 범위·기준 시각을 사실대로 보이는 코드와 결재 목록 유지가 약 +13KB. 안 쓰는 CSS와 함수는 먼저 지웠다).
// 2296KB(v1.265.0, 2026-12-28, 2272KB에서 상향: 사용자 지시 '보고 메뉴 전면 재개편 및 업무 흐름 통합' - report-model.mjs, 개조식 HWPX·다중 시트 XLSX(doc-export.mjs), wc/report/* 5조각, AI 다듬기(teamReportPolish), 홈 브리핑 출력·CSS. 옛 정적 차트(core/charts.js)와 iframe 브리핑은 제거했다. v1.263~v1.264 누적 후 2272KB를 약 4KB 초과해 최소 상향, 여유 약 20KB).
// 2320KB(v1.290.0, 2027-01-01, 2296KB에서 상향: 모집 선정 안내(recruit-model.mjs, wc/work/recruit.js — 게시글 채우기·선정·안내 메일·마감 할 일·이수 확인)와 v1.289 메뉴 순서·숨기기. 지연 묶음도 500KB 상한까지 여유가 없어 본 번들에 둔다).
// 2330KB(v1.296.0, 2027-01-02, 2320KB에서 상향: 사용자 승인 시안 '자동 기입 진행이 완료창으로 이어지고 완료한 줄이 접히는 움직임' - 진행 창·결과 목록(core/overlays.js)·줄 이동(todo/hide-snooze-undo.js)과 CSS 약 +4KB. 같은 날 안 쓰는 CSS와 수집기 중복을 먼저 덜어 여유가 0.2KB였다. 올린 뒤 여유 약 6KB).
// v1.297.1(2027-01-03): 상한은 그대로 두고 배포 번들을 약 15KB 줄였다(옛 북마크 실행 코드 삭제, 수집기 글자와 한 번만 만드는 정규식 묶기, 압축 설정). 안 쓰는 함수·CSS는 거의 남지 않았으므로 다음에 모자라면 화면 일부를 지연 묶음으로 옮기는 것을 먼저 검토한다.
export const MAX_SHIPPED_BUNDLE_BYTES = 2330 * 1024;
export const EXTRA_MODULES = ['recruit-model.mjs', 'draft-model.mjs', 'draft-table.mjs', 'tool-share.mjs', 'budget-model.mjs', 'attendance-model.mjs', 'governance-model.mjs', 'recorder-model.mjs', 'resource-model.mjs', 'home-model.mjs', 'outlook-model.mjs', 'chat.mjs', 'chat-auto.mjs', 'chat-llm.mjs', 'chat-flow.mjs', 'chat-understand.mjs', 'gcal-sync.mjs', 'gcal-view.mjs', 'fav-model.mjs', 'settings-transfer.mjs', 'doc-find.mjs', 'usage.mjs', 'contract.mjs', 'todo-plan.mjs', 'flow-model.mjs', 'card-usage.mjs', 'work-hours.mjs', 'work-hours-xlsx.mjs', 'doc-export.mjs', 'agent-team.mjs', 'monitor-model.mjs', 'route-model.mjs', 'report-model.mjs', 'kpi-close-model.mjs', 'policy-model.mjs', 'changelog.mjs'];
const PARTS_MARK = '  /*@WC_PARTS@*/';
const CSS_MARK = "'/*@WC_CSS@*/'";
const lf = s => s.replace(/\r\n?/g, '\n');
// 글자 크기를 키우면 .wc 전체에 zoom이 걸려 vh·vw도 같은 배율로 커지고 창이 화면 밖으로 나간다. 싣기 전에 배율(--vz)로 나눠 새 규칙에도 저절로 적용한다.
export const zoomViewportUnits = css => css.replace(/(?<![\w.-])(\d*\.?\d+)(dvh|dvw|vh|vw)(?![\w-])/g, 'calc($1$2/var(--vz,1))');

// Default administrator policy. Kept byte-identical across versions so an untouched file is recognised as "not configured".
export const DEFAULT_POLICY = `// GW 통합 업무센터 관리자 정책. 이 파일만 수정해 배포하면 조직 전체 설정을 바꿀 수 있습니다.
// 값이 없거나 잘못되면 안전한 기본값이 쓰입니다. (기록기 재생 확인은 끌 수 없습니다.)
window.BWYFGW_POLICY = {
  orgName: '',            // 안내 화면에 표시할 기관명
  enabled: true,          // false: 업무센터 전체 중지(긴급 차단)
  message: '',            // 기능이 꺼졌을 때 사용자에게 보여 줄 문구(예: 문의 부서)
  retentionDays: 90,      // 학습한 결재문서 보관일(7~365)
  aiEndpoint: '',         // 기관 전용 AI 게이트웨이/로컬 프록시 URL (비우면 기본 Gemini)
  features: {             // false로 바꾸면 해당 기능 차단
    briefing: true, teamAttendance: true, aiAssistant: true, resource: true, googleCalendar: true,
    draftResult: true, draftPlan: true, draftPay: true, draftGoods: true,
    recorder: true, aiConsole: true, updateCheck: true
  }
};
`;

// Extension launcher. Runs in every top-level gw.bwyf.or.kr page (all_frames: false keeps it out of iframes).
export const MOUNT_JS = `// GW 비서 확장 프로그램의 시작 스크립트. 한 번 설치하면 다시 설치할 필요가 없도록, 새 버전은 GW 비서가 스스로 받아 온다.
//  1) 자동 업데이트가 이 브라우저에 받아 둔 더 새 묶음이 있으면(SHA-256 확인) 그것으로 시작한다. 없거나 맞지 않으면 함께 설치된 묶음을 쓴다.
//  2) 그룹웨어 화면이 뜨면 "GW 비서" 버튼을 띄운다. 20초 안에 화면을 알아보지 못해도 버튼은 띄운다.
(function () {
  try { if (window.top !== window) return; } catch (e) { return; }
  // The groupware opens its own screens (결재문서, 메일 쓰기, 게시글 등) as top-level popup windows at /#popup?… or /#/popup?….
  // They are not the main app: no launcher, no data read there.
  if (/^#\\/?popup(?:[?/&]|$)/i.test(location.hash || '')) return;
  window.BWYFGW_EXT = 1;
  var started = false, usedStored = false;
  function note(text) {
    var d = document.createElement('div');
    d.textContent = text;
    d.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483500;background:#fff4e0;color:#7a4b00;border:1px solid #f0d68a;border-radius:10px;padding:8px 14px;font:13px "Noto Sans KR","NotoSans","Malgun Gothic",sans-serif';
    if (document.body) { document.body.append(d); setTimeout(function () { d.remove(); }, 12000); }
  }
  function mount() { try { window.BWYFGW_WC.mount(); return ''; } catch (e) { return String((e && e.message) || e) || '알 수 없는 오류'; } }
  // t: 지금까지 기다린 시간(ms). 처음 3초는 0.1초, 그 뒤는 0.5초마다 본다.
  // 띄우다 실패한 뒤에는 처음 3초 안이라도 0.5초마다 다시 한다(실패한 시도가 남긴 것이 예전보다 많이 쌓이지 않게).
  function wait(t, failed) {
    var ready = false;
    try { ready = !!document.body && Object.keys(window).some(function (k) { return k.indexOf('webpackChunk') === 0; }); } catch (e) {}
    if (ready) { if (!mount()) return; failed = true; }
    if (t < 20000) { var step = Math.min(t < 3000 && !failed ? 100 : 500, 20000 - t); setTimeout(function () { wait(t + step, failed); }, step); return; }
    // 그룹웨어 화면을 알아보지 못했어도 버튼은 띄운다(눌렀을 때 자료를 읽지 못하면 그 화면에서 이유를 알려 준다).
    var err = document.body ? mount() : '화면이 아직 준비되지 않았습니다';
    // 받아 둔 묶음으로 시작했다가 실패했다면 그것을 잊는다. 새로고침하면 함께 설치된 묶음으로 돌아간다.
    if (err && usedStored) forget();
    if (err) note('GW 비서를 불러오지 못했습니다(' + err.slice(0, 60) + '). 그룹웨어에 로그인한 뒤 새로고침(F5) 해 주세요.');
  }
  function newer(a, b) { var x = String(a).split('.'), y = String(b).split('.'); for (var i = 0; i < 3; i++) { if (+x[i] !== +y[i]) return +x[i] > +y[i]; } return false; }
  function meta() {
    try {
      var p = window.BWYFGW_POLICY;
      if (p && p.features && p.features.updateCheck === false) return null;
      if (typeof localStorage === 'undefined' || typeof caches === 'undefined') return null;
      var m = JSON.parse(localStorage.getItem('bwyfgw:wc:auto') || 'null');
      if (!m || !/^[a-f0-9]{64}$/.test(m.sha256 || '') || !/^\\d+\\.\\d+\\.\\d+$/.test(m.version || '')) return null;
      // back: 낮은 번호로 돌아갔을 때의 거둬들인 판 목록. 함께 설치된 판이 그 안에 있으면 낮은 번호라도 받아 둔 것을 쓴다.
      return newer(m.version, window.BWYFGW_WC.version) || (Array.isArray(m.back) && m.back.indexOf(window.BWYFGW_WC.version) >= 0) ? m : null;
    } catch (e) { return null; }
  }
  function forget() { try { localStorage.removeItem('bwyfgw:wc:auto'); } catch (e) {} }
  function verifySig(s, sig) {
    var pk = window.BWYFGW_POLICY && window.BWYFGW_POLICY.updatePublicKey;
    if (!pk || typeof pk !== 'object' || !pk.x || !pk.y) return Promise.resolve(true);
    if (typeof sig !== 'string' || !/^[A-Za-z0-9+/=]{80,120}$/.test(sig)) return Promise.resolve(false);
    try {
      var bin = atob(sig), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      if (bytes.length !== 64) return Promise.resolve(false);
      return crypto.subtle.importKey('jwk', {kty: 'EC', crv: 'P-256', x: pk.x, y: pk.y}, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify'])
        .then(function (k) { return crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, k, bytes, new TextEncoder().encode(s)); })
        .catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function useStored(m) {
    return caches.open('bwyfgw-wc').then(function (c) { return c.match('/bwyfgw-wc/' + m.sha256); }).then(function (r) { return r ? r.text() : ''; }).then(function (s) {
      if (!s) { forget(); return; }
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (d) {
        var h = Array.from(new Uint8Array(d), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
        if (h !== m.sha256) { forget(); return; }
        return verifySig(s, m.sig).then(function (ok) {
          if (!ok) { forget(); return; }
          var old = window.BWYFGW_WC;
          try { (0, eval)(s); usedStored = true; } catch (e) { forget(); if (!window.BWYFGW_WC) window.BWYFGW_WC = old; }
        });
      });
    });
  }
  function start() {
    if (started) return; started = true;
    var m = meta();
    if (!m) { wait(0); return; }
    useStored(m).then(function () { wait(0); }, function () { wait(0); });
  }
  // mount() reads the groupware once to fill the launcher badge. A tab opened in the background does not need that
  // until the user actually looks at it, so wait for it to become visible instead of reading in every hidden tab.
  if (document.visibilityState === 'hidden') {
    document.addEventListener('visibilitychange', function onVisible() {
      if (document.visibilityState === 'hidden') return;
      document.removeEventListener('visibilitychange', onVisible);
      start();
    });
  } else start();
})();
`;

/** Reads every source the bundle is made of (line endings normalised, so CRLF checkouts hash the same). */
export async function readSources(root = ROOT) {
  const live = path.join(root, 'src', 'live');
  const read = async f => lf(await fs.readFile(path.join(live, f), 'utf8'));
  const partNames = await wcPartNames(live); // src/live/wc/manifest.json 순서
  return {
    collector: await read('collector.browser.js'),
    css: await read('wc.css'),
    parts: await Promise.all(partNames.map(async file => ({file, src: await read(`wc/${file}`)}))),
    template: await read('workcenter.browser.js'),
    brand: partNames.includes('core/shell.js') ? await fs.readFile(path.join(live, 'ext', 'bwyf-ci-ui.png'), 'base64').catch(e => { if (e.code !== 'ENOENT') throw e; }) : undefined,
    // 순수 로직 모듈: briefing.mjs 뒤에 이어 붙여 한 범위(R.*)로 내보낸다. 이름이 겹치지 않도록 home-model은 hm*, chat은 ch* 접두를 쓴다.
    // 모듈끼리는 Node용으로 "import {이름} from './x.mjs'"만 쓸 수 있고, 번들에서는 그 줄을 지운다(R1 6단계).
    briefing: [await read('briefing.mjs'), ...(await Promise.all(EXTRA_MODULES.map(f => read(f).catch(() => ''))))].join('\n'),
    recorderModel: await read('recorder-model.mjs').catch(() => ''), // v1.261: 기록기 판정도 묶음으로 간다
    kpiModel: await read('kpi-close-model.mjs').catch(() => ''), // v1.284: KPI 마감 계산도 묶음으로 간다
    reportModel: await read('report-model.mjs').catch(() => ''), // v1.267: 흐름·보고 계산도 묶음으로 간다
    policyModel: await read('policy-model.mjs').catch(() => ''), // 묶음 분리(assemble 의 chunk 모드)에서 본 번들 briefing 에서 빼고 정책 묶음에 넣는다
  };
}

/**
 * 한 줄 전체가 // 주석인 줄을 빈 줄로 바꾼다(번들 크기 절감, 줄 번호는 그대로라 오류 위치 표시는 변하지 않는다).
 * 여러 줄 템플릿 문자열 안의 줄은 건드리지 않도록 백틱 짝을 세고, 짝이 맞지 않는 파일은 손대지 않고 그대로 돌려준다.
 */
export function stripCommentLines(src) {
  let inTpl = false;
  const out = src.split('\n').map(line => {
    if (!inTpl && line.trimStart().startsWith('//')) return '';
    if (((line.replace(/\\./g, '').match(/`/g) || []).length) % 2) inTpl = !inTpl;
    return line;
  });
  return inTpl ? src : out.join('\n');
}

/** 줄 번호를 유지한 채 템플릿 문자열 밖의 줄 앞 들여쓰기 공백만 줄여 번들을 경량화한다. */
export function trimIndentLines(src) {
  let inTpl = false;
  const out = src.split('\n').map(line => {
    const next = inTpl ? line : line.trimStart();
    if (((line.replace(/\\./g, '').match(/`/g) || []).length) % 2) inTpl = !inTpl;
    return next;
  });
  return inTpl ? src : out.join('\n');
}

export const CHANGELOG_DETAIL = 2;
/** 번들에 싣는 업데이트 내역 줄 수(v1.1.0). 나머지는 GitHub 릴리스에서 본다. 전체 개수는 CHANGELOG_ALL로 알린다. */
export const CHANGELOG_SHIP = 4;
/** 그룹웨어 탭 밖(Aside 스킬, 시험)에서 window.BWYFGW_REPORT로 부르는 함수. 번들 안에서 안 써도 남긴다. */
export const PUBLIC_REPORT_API = new Set(['analyze', 'renderHtml', 'nextState', 'recommendRouting', 'extractAllDeadlines']);
/**
 * 업데이트 내역 줄이기: 최근 CHANGELOG_DETAIL개 버전만 바뀐 점 목록을 싣고, 그보다 오래된 버전은 제목만 남긴다.
 * (전체 내역은 소스와 GitHub 릴리스에 있다. 89개 버전의 목록이 번들의 60KB를 차지했다.)
 * 한 줄에 한 버전이라는 약속(scripts/bump.mjs가 지킨다)에 기대며, 모양이 다르면 손대지 않는다.
 */
export function trimChangelog(src, keep = CHANGELOG_DETAIL, ship = Infinity) {
  const mark = 'export const CHANGELOG = [\n';
  const a = src.indexOf(mark), b = a < 0 ? -1 : src.indexOf('\n];', a);
  if (a < 0 || b < 0) return src;
  const lines = src.slice(a + mark.length, b).split('\n');
  // 예전 줄은 {"v":…,"items":[…]} 처럼 따옴표가 붙은 것도 있다. 두 모양 모두 다룬다.
  const row = /^(\s*\{"?v"?: ?"\d+\.\d+\.\d+",.*,\s?"?items"?: ?)\[.*\]\},?$/;
  if (!lines.every(l => row.test(l))) return src;
  const kept = lines.slice(0, ship).map((l, i) => (i < keep ? l : l.replace(row, '$1[]},')));
  return src.slice(0, a + mark.length) + kept.join('\n') + src.slice(b).replace('export const CHANGELOG_ALL = CHANGELOG.length;', `export const CHANGELOG_ALL = ${lines.length};`);
}

/**
 * v1.2.0: 맨 바깥 단계에서 같은 선택자(쉼표 없는 하나짜리)를 뒤에서 다시 선언해 덮어쓴 속성은 앞 선언에서 지운다.
 * 같은 선택자·같은 우선순위에서는 늘 뒤 선언이 이기므로 결과 화면은 같다. !important, @규칙 안, 여러 선택자 규칙은 건드리지 않는다.
 * 문자열·괄호 안의 ; { } 는 나누지 않는다.
 */
export function dropShadowedCss(css) {
  const split = (body, sep) => { const out = []; let d = 0, q = '', cur = ''; for (const c of body) { if (q) { cur += c; if (c === q) q = ''; continue; } if (c === '"' || c === "'") { q = c; cur += c; continue; } if (c === '(') d++; else if (c === ')') d--; if (c === sep && !d) { out.push(cur); cur = ''; } else cur += c; } if (cur) out.push(cur); return out; };
  const rules = []; let depth = 0, q = '', start = 0, open = -1;
  for (let k = 0; k < css.length; k++) {
    const c = css[k];
    if (q) { if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '{') { if (!depth) open = k; depth++; }
    else if (c === '}') { depth--; if (!depth) { rules.push({a: start, open, b: k, sel: css.slice(start, open).trim()}); start = k + 1; } }
  }
  if (depth || q) return css; // 짝이 맞지 않으면 손대지 않는다
  const seen = new Map(), edits = new Map();
  for (let i = rules.length - 1; i >= 0; i--) {
    const r = rules[i];
    if (r.sel.startsWith('@') || split(r.sel, ',').length !== 1) continue;
    const decls = split(css.slice(r.open + 1, r.b), ';').map(x => x.trim()).filter(Boolean), later = seen.get(r.sel) || new Set();
    const prop = d => d.slice(0, d.indexOf(':')).trim().toLowerCase();
    const keep = decls.filter(d => d.indexOf(':') < 0 || /!important/i.test(d) || !later.has(prop(d)));
    for (const d of decls) if (d.indexOf(':') > 0) later.add(prop(d));
    seen.set(r.sel, later);
    if (keep.length !== decls.length) edits.set(i, keep);
  }
  let out = '', pos = 0;
  rules.forEach((r, i) => { if (!edits.has(i)) return; const keep = edits.get(i); out += css.slice(pos, r.a) + (keep.length ? css.slice(r.a, r.open + 1) + keep.join(';') + '}' : ''); pos = r.b + 1; });
  return out + css.slice(pos);
}

/** 기존 2단 사전 치환. 원문을 정확히 복원하는 JavaScript 식을 만든다. */
export function packCssDictionary(wcCssSlim) {
  // CSS 사전 치환은 런타임에 원문을 정확히 복원한다. 토큰 충돌은 배포 전에 차단한다.
  const cssDict = [['~{', 'background:var(--bg-subtle)'], ['~}', 'background:var(--hi-soft)'], ['~|', 'background:var(--md-soft)'], ['~:', 'border-color:var(--line2)'], ['~;', 'justify-content:center'], ['~?', 'border:1px solid var(--line2)'], ['~!', 'background:var(--accent-soft)'], ['~@', 'background:var(--accent)'], ['~#', 'font-size:14px'], ['~$', 'border-top:1px solid var(--line)'], ['~%', 'justify-content:space-between'], ['~^', 'border-radius:8px'], ['~&', 'border-color:var(--accent)'], ['~*', 'outline:2px solid var(--accent)'], ['~(', 'font-size:15px'], ['~)', 'border-radius:6px'], ['~_', 'font-size:16px'], ['~+', 'box-sizing:border-box'], ['~=', 'text-decoration:none'], ['~[', 'border-radius:4px'], ['~]', 'line-height:1.4'], ['~a', 'color:var(--muted)'], ['~b', 'background:var(--soft)'], ['~c', 'background:var(--card)'], ['~d', 'color:var(--fg)'], ['~e', 'border-bottom:1px solid var(--line)'], ['~f', 'font-size:13px'], ['~g', 'font-size:12px'], ['~h', 'font-weight:700'], ['~i', 'font-weight:600'], ['~j', 'color:var(--accent)'], ['~k', 'background:transparent'], ['~l', 'position:absolute'], ['~m', 'flex-wrap:wrap'], ['~n', 'min-width:0'], ['~o', 'display:none'], ['~p', 'overflow:hidden'], ['~q', 'display:grid'], ['~A', '.wc '], ['~B', 'var(--'], ['~C', 'background:'], ['~D', 'border:1px solid '], ['~E', 'border-radius:'], ['~F', 'font-size:'], ['~G', 'display:flex;'], ['~H', 'align-items:center'], ['~I', 'padding:'], ['~J', 'margin:'], ['~K', 'color:'], ['~L', 'grid-template-columns:'], ['~M', 'font-weight:'], ['~N', 'white-space:nowrap'], ['~O', 'display:inline-flex;'], ['~P', 'justify-content:'], ['~Q', 'flex-direction:column'], ['~R', 'border-color:'], ['~S', 'cursor:pointer'], ['~T', 'font-variant-numeric:tabular-nums'], ['~U', 'overflow-wrap:anywhere'], ['~V', 'border:0'], ['~W', 'position:relative'], ['~X', 'box-shadow:none'], ['~Y', 'text-overflow:ellipsis'], ['~Z', 'display:block'], ['~0', 'text-align:left'], ['~1', 'font:inherit'], ['~2', 'align-items:flex-start'], ['~3', 'transform:none'], ['~4', 'text-align:center'], ['~5', 'width:100%'], ['~6', 'display:inline-block'], ['~7', 'align-items:start'], ['~8', 'align-items:baseline'], ['~9', 'overflow:auto'], ['~r', 'outline-offset:2px'], ['~s', 'height:auto'], ['~t', 'flex:none']];
  if (cssDict.some(([k]) => wcCssSlim.includes(k))) throw new Error('CSS packing token collision');
  const firstPacked = cssDict.reduce((acc, [k, v]) => acc.split(v).join(k), wcCssSlim);
  const unpackMap = Object.fromEntries(cssDict);
  const tokenPattern = /~[A-Za-t0-9!@#$%^&*()_+={}\|:;?\[\]]/g;
  // 1차 치환 결과에서 반복되는 CSS 선택자와 선언을 수집한다. 2차 사전은
  // 1차 토큰을 포함하지 않으며, 겹치는 후보는 앞선 치환 후 실제 UTF-8 바이트 이득으로 재평가한다.
  const found = new Set([...(firstPacked.match(/\.[\w-]{4,}|[\w-]+:[^;{}\n~^]+(?=[;{}])/g) || []), ...(firstPacked.match(/[^;{}\n]{8,}(?=[;{}])/g) || [])]);
  const candidates = new Set([...found].filter(value => firstPacked.indexOf(value, firstPacked.indexOf(value) + value.length) >= 0));
  let packedCss = firstPacked;
  const extra = {};
  // 2바이트 문자 토큰 중 원문에 없는 것만 사용하고 복원 일치를 검증한다.
  const keys = Array.from({length: 0x700}, (_, i) => String.fromCharCode(0x100 + i));
  // v1.71: 같은 결과를 내는 '게으른 재평가' 탐욕. 치환할수록 후보의 등장 횟수는 줄기만 하므로(새 토큰 기호는 후보에 없다)
  // 예전에 쟰 이득은 상한이다. 상한이 가장 큰 후보만 다시 재서, (이득 큰 순, 같으면 먼저 모인 순)으로 앞서면 고른다.
  // 예전 방식(매번 모든 후보를 200KB에서 다시 세기, 빌드 1회 약 50초)과 고르는 값·순서가 같아 번들이 바이트 단위로 같다.
  const gainOf = value => (packedCss.split(value).length - 1) * (Buffer.byteLength(value) - 2) - Buffer.byteLength(JSON.stringify(value)) - 7;
  const pool = [...candidates].map((v, idx) => ({v, idx, ub: gainOf(v)}));
  const ahead = (a, b) => a.ub > b.ub || (a.ub === b.ub && a.idx < b.idx);
  const pickBest = () => {
    for (;;) {
      let top = null, next = null;
      for (const c of pool) { if (c.gone || c.ub <= 0) continue; if (!top || ahead(c, top)) { next = top; top = c; } else if (!next || ahead(c, next)) next = c; }
      if (!top) return null;
      const g = gainOf(top.v);
      if (g === top.ub) return top; // 이미 최신 값이고 가장 앞선다
      top.ub = g;
      if (g > 0 && (!next || ahead(top, next))) return top;
    }
  };
  for (const ch of keys) {
    const pick = pickBest();
    if (!pick) break;
    const best = pick.v;
    const key = ch;
    if (wcCssSlim.includes(key) || packedCss.includes(key)) continue; // 원문에 있는 기호는 건너뛴다.
    extra[key] = best;
    packedCss = packedCss.split(best).join(key);
    candidates.delete(best);
    pick.gone = true;
  }
  const extraPattern = /[\u0100-\u07ff]/g;
  const restore = s => s.replace(extraPattern, m => extra[m] ?? m).replace(tokenPattern, m => unpackMap[m]);
  if (restore(packedCss) !== wcCssSlim) throw new Error('CSS packing mismatch');
  const cssExpr = `${JSON.stringify(packedCss)}.replace(${extraPattern},m=>(${JSON.stringify(extra)})[m]??m).replace(${tokenPattern},m=>(${JSON.stringify(unpackMap)})[m])`;
  return cssExpr;
}

// 사전 치환 결과보다 작을 때만 쓰는 deflate 포장. 배포 번들 안에 작은 동기 inflate가 같이 들어가므로 브라우저 API(atob·TextDecoder·DecompressionStream)에 기대지 않는다.
// 전달 형식: 원본 UTF-8 → raw deflate → 4바이트를 85진 5글자로(따옴표·역슬래시·<·&·$·백틱 없는 문자만).
const CSS_B85 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#%()*+,-./:;=>?@[]^_|~';
// v1.235.1: 비트를 하나씩 읽고 글자를 하나씩 붙이던 방식을 허프만 표 조회와 고정 길이 배열로 바꿨다(그룹웨어 화면을 열 때마다 도는 코드라 시간을 잰다). 되살린 값은 packCssDeflate 가 빌드마다 원문과 비교한다.
const CSS_INFLATE_SRC = `(S,L,A)=>{
let v,i,j,k=0,p=0,B=0,C=0,q=0,t,u,w,d,l,y,z,h,U=Uint8Array,N=S.length;
const M=new U(128),b=new U(N/5*4),o=new U(L),c=new Uint16Array(L),X=[],Y=[],Z=[],
g=n=>{while(C<n){B|=b[p++]<<C;C+=8}t=B&(1<<n)-1;B>>>=n;C-=n;return t},
H=l=>{let m=1<<Math.max(...l),T=new Uint16Array(m),c=0,n,j,r,x;for(n=1;1<<n<=m;n++){for(j=0;j<l.length;j++)if(l[j]==n){for(r=0,x=0;x<n;x++)r|=(c>>x&1)<<n-1-x;c++;for(;r<m;r+=1<<n)T[r]=j<<4|n}c<<=1}return T},
D=T=>{while(C<15){B|=b[p++]<<C;C+=8}t=T[B&T.length-1];B>>>=t&15;C-=t&15;return t>>4};
for(i=0;i<85;i++)M[A.charCodeAt(i)]=i;
for(i=0;i<N;){for(v=j=0;j<5;j++)v=v*85+M[S.charCodeAt(i++)];b[k++]=v>>>24;b[k++]=v>>>16;b[k++]=v>>>8;b[k++]=v}
for(i=0,t=3;i<29;i++){X[i]=t;Y[i]=i<8||i>27?0:i-4>>2;t+=1<<Y[i]}
for(i=0,t=1;i<30;i++){Z[i]=t;t+=1<<(i<4?0:i-2>>1)}
X[28]=258;
do{u=g(1);w=g(2);
if(!w){p-=C>>3;B=C=0;d=b[p]|b[p+1]<<8;p+=4;while(d--)o[q++]=b[p++]}
else{
if(w==1){l=H(Array(144).fill(8).concat(Array(112).fill(9),Array(24).fill(7),Array(8).fill(8)));y=H(Array(30).fill(5))}
else{z=g(5)+257;h=g(5)+1;d=g(4)+4;l=Array(19).fill(0);for(i=0;i<d;i++)l[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]]=g(3);
d=H(l);l=[];while(l.length<z+h){w=D(d);if(w<16)l.push(w);else{i=w==16?l[l.length-1]:0;w=w==16?3+g(2):w==17?3+g(3):11+g(7);while(w--)l.push(i)}}
y=H(l.slice(z));l=H(l.slice(0,z))}
for(;;){d=D(l);if(d<256)o[q++]=d;else if(d==256)break;else{d-=257;w=X[d]+g(Y[d]);d=D(y);h=Z[d]+g(d<4?0:d-2>>1);while(w--){o[q]=o[q-h];q++}}}
}
}while(!u);
for(i=k=0;i<L;){t=o[i++];if(t>127){if(t<224)t=(t&31)<<6|o[i++]&63;else if(t<240)t=(t&15)<<12|(o[i++]&63)<<6|o[i++]&63;else{t=((t&7)<<18|(o[i++]&63)<<12|(o[i++]&63)<<6|o[i++]&63)-65536;c[k++]=55296|t>>10;t=56320|t&1023}}c[k++]=t}
for(v="",i=0;i<k;i+=8192)v+=String.fromCharCode.apply(null,c.subarray(i,Math.min(k,i+8192)));
return v}`;

/** raw deflate(+85진 문자) 포장 식. 복원은 inflate 식을 실제로 실행해 원문과 비교한다. */
export function packCssDeflate(wcCssSlim) {
  const raw = Buffer.from(wcCssSlim, 'utf8');
  let best = null;
  for (const strategy of [zc.Z_DEFAULT_STRATEGY, zc.Z_FILTERED]) {
    for (const memLevel of [8, 9]) {
      const z = deflateRawSync(raw, {level: 9, memLevel, strategy});
      if (!best || z.length < best.length) best = z;
    }
  }
  const padded = Buffer.concat([best, Buffer.alloc((4 - best.length % 4) % 4)]);
  let text = '';
  for (let i = 0; i < padded.length; i += 4) {
    let v = padded.readUInt32BE(i), group = '';
    for (let j = 0; j < 5; j++) { group = CSS_B85[v % 85] + group; v = Math.floor(v / 85); }
    text += group;
  }
  const expr = `(${CSS_INFLATE_SRC})(${JSON.stringify(text)},${raw.length},${JSON.stringify(CSS_B85)})`;
  if (vm.runInNewContext(expr) !== wcCssSlim) throw new Error('CSS deflate packing mismatch');
  return expr;
}

/** Produces a JavaScript expression that restores the exact input CSS (가장 짧은 무손실 포장을 고른다). */
export function packCss(wcCssSlim) {
  // R2: 화면 글자까지 함께 묶으면 사전 토큰(~{ 등)이 글자에 들어 있을 수 있다. 그때는 사전 방식을 버리고 deflate 만 쓴다(둘 다 되살림을 확인한다).
  let dictionary = null;
  try { dictionary = packCssDictionary(wcCssSlim); } catch (e) { if (!/token collision/.test(e.message)) throw e; }
  let deflated = null;
  try { deflated = packCssDeflate(wcCssSlim); } catch { /* 원문을 바이트로 되살리지 못하는 입력(예: 짝 없는 서로게이트)은 사전 방식만 쓴다. */ }
  if (!dictionary && !deflated) throw new Error('CSS packing token collision');
  if (!dictionary) return deflated;
  return deflated && Buffer.byteLength(deflated) < Buffer.byteLength(dictionary) ? deflated : dictionary;
}

// v1.74.2: 40 → 16. 번들 상한(1480KB)까지 여유가 14KB뿐이라 낮췄다(약 39KB 줄어듦). 바꾸는 자리·값은 그대로라 동작은 같다.
// v1.77.0: 16 → 13. 지출 점검 보고를 넣으니 상한을 2KB 넘어 낮췄다. 12 이하는 CSS 자리표시 '/*@WC_CSS@*/'(12자)까지 묶어 깨지므로 13이 하한이다. 값은 그대로 되살아나 동작은 같다.
export const PACK_MIN_CHARS = 13;
// v1.235.1: ${값}이 섞인 템플릿의 고정된 글자(`<div class="…">${x}</div>`의 태그 부분)도 묶는다. 바꾼 자리(${a[1234]})가 약 10바이트라 짧은 글자는 오히려 커져서 바이트로 하한을 둔다.
export const PACK_SEG_MIN_BYTES = 20;
// v1.267: 따옴표 글자는 13자보다 짧아도 바이트가 이만큼이면 묶는다(한글은 한 자가 3바이트라 5자부터 이득. 15·18·21·24를 재어 가장 작은 15로 정했다). 영문·숫자만 있는 12자 이하는 바이트도 12 이하라 자리표시(CSS_MARK·SHA_TOKEN)는 여전히 안전하다.
export const PACK_MIN_BYTES = 15;
/**
 * 조각 하나에서 긴 글자 상수를 찾아 wcPackedText[i] 로 바꾼다(R2). 구문 트리로 찾으므로 객체 키·지시어·태그 붙은 템플릿은 건드리지 않는다.
 * 같은 글자는 한 번만 넣는다. 바꾼 자리에는 원래 줄바꿈 수만큼 줄을 남겨 오류 줄 번호가 그대로다.
 */
export function packLongStrings(src, texts, file = '', min = PACK_MIN_CHARS, segMin = PACK_SEG_MIN_BYTES, minBytes = min === PACK_MIN_CHARS ? PACK_MIN_BYTES : Infinity) {
  const OFF = '(function boot(){'.length;
  const long = v => v.length >= min || Buffer.byteLength(v) >= minBytes;
  let ast;
  try { ast = parseFragment(src); } catch { return src; } // 구문 오류는 뒤의 검사가 줄 번호와 함께 알린다
  const reps = [];
  const endOf = (pos, q) => { let j = pos + 1; while (j < src.length && src[j] !== q) { if (src[j] === '\\') j++; j++; } return j + 1; };
  walkAst(ast, (n, parent) => {
    // delete '…' 는 값이 아니라 참조가 되면 묶음 칸을 지우므로 건드리지 않는다(R2 독립 검토).
    if (parent && parent.TYPE === 'UnaryPrefix' && parent.operator === 'delete') return;
    let value = null, start, end;
    if (n.TYPE === 'String' && long(n.value)) { start = n.start.pos - OFF; const q = src[start]; if (q !== "'" && q !== '"') return; end = endOf(start, q); value = n.value; }
    else if (n.TYPE === 'TemplateString' && n.segments.length === 1 && !(parent && parent.TYPE === 'PrefixedTemplateString')) {
      const seg = n.segments[0]; if (seg.raw !== seg.value || !long(seg.value)) return;
      start = n.start.pos - OFF; if (src[start] !== '`') return; end = endOf(start, '`'); value = seg.value;
    } else if (n.TYPE === 'TemplateString' && n.segments.length > 1 && !(parent && parent.TYPE === 'PrefixedTemplateString')) {
      for (const g of n.segments) {
        if (g.TYPE !== 'TemplateSegment' || g.raw !== g.value || g.value.includes('\0') || Buffer.byteLength(g.value) < segMin) continue;
        const at = g.start.pos - OFF + 1; // 여는 따옴표(`)나 } 다음 글자
        if (at > 0 && src.slice(at, at + g.raw.length) === g.raw) reps.push({start: at, end: at + g.raw.length, value: g.value, seg: true});
      }
      return;
    } else return;
    if (value.includes('\0') || start < 0 || end > src.length) return;
    reps.push({start, end, value});
  });
  reps.sort((a, b) => b.start - a.start);
  let out = src, last = Infinity;
  for (const r of reps) {
    if (r.end > last) continue; // 겹치면 건너뛴다(안전)
    let i = texts.indexOf(r.value); if (i < 1) i = texts.push(r.value) - 1;
    const nl = (src.slice(r.start, r.end).match(/\n/g) || []).length;
    if (r.seg) { out = out.slice(0, r.start) + `\${wcPackedText[${i}]${'\n'.repeat(nl)}}` + out.slice(r.end); last = r.start; continue; }
    const sp = /[\w$]/.test(src[r.start - 1] || '') ? ' ' : ''; // return'…' 처럼 붙어 있으면 띄운다
    out = out.slice(0, r.start) + sp + `wcPackedText[${i}]` + '\n'.repeat(nl) + out.slice(r.end);
    last = r.start;
  }
  return out;
}

// 정규식을 이만큼(바이트) 넘을 때만 묶는다. 바꾼 자리(new RegExp(a[123],"u"))가 약 20바이트다.
export const PACK_REGEX_MIN_BYTES = 30;
/**
 * v1.297.1: 조각 맨 바깥에서 한 번만 만드는 긴 정규식을 new RegExp(wcPackedText[i], 깃발) 로 바꾼다.
 * 함수 안의 정규식은 부를 때마다 새로 만들어 느려지므로 건드리지 않는다. 바꾼 식이 원래 정규식과 같은지 하나씩 대조하고, 다르면 그대로 둔다.
 */
export function packTopRegex(src, texts, min = PACK_REGEX_MIN_BYTES) {
  const OFF = '(function boot(){'.length, reps = [];
  let ast;
  try { ast = parseFragment(src); } catch { return src; } // 구문 오류는 뒤의 검사가 줄 번호와 함께 알린다
  walkAst(ast, n => {
    if (/^(Defun|Function|Arrow|Accessor|ConciseMethod|Class|ClassExpression|DefClass)$/.test(n.TYPE)) return !(n.TYPE === 'Function' && n.name && n.name.name === 'boot' && n.start.pos < OFF);
    if (n.TYPE !== 'RegExp') return;
    const start = n.start.pos - OFF, {source, flags = ''} = n.value, raw = `/${source}/${flags}`;
    if (Buffer.byteLength(source) < min || source.includes('\0') || src.slice(start, start + raw.length) !== raw) return;
    const same = vm.runInNewContext('(a => { const r = new RegExp(s, f); return a.source === r.source && a.flags === r.flags; })(' + raw + ')', {s: source, f: flags});
    if (same) reps.push({start, end: start + raw.length, source, flags});
  });
  let out = src;
  for (const r of reps.sort((a, b) => b.start - a.start)) {
    let i = texts.indexOf(r.source); if (i < 1) i = texts.push(r.source) - 1;
    out = out.slice(0, r.start) + `new RegExp(wcPackedText[${i}]${r.flags ? `, '${r.flags}'` : ''})` + out.slice(r.end);
  }
  return out;
}

/** Assembles the bundle text from sources. Pure: same input, same output. Returns a line map for error reporting. */
export function assemble({collector, css, parts, template, briefing: briefingSrc, brand, policyModel, recorderModel, reportModel, kpiModel}, {chunk: wantChunk = false} = {}) {
  if (parts.length < 10) throw new Error('work center parts missing');
  collector = trimIndentLines(stripCommentLines(collector));
  // v1.174: 묶음 모드에서는 정책 계산 모듈(policy-model.mjs)을 본 번들 briefing 에서 빼 정책 묶음으로 옮긴다. briefing 안에 원문이 정확히 한 번 있을 때만 한다.
  let model = null;
  if (wantChunk && policyModel && briefingSrc.split(policyModel).length === 2) {
    briefingSrc = briefingSrc.split(policyModel).join('');
    const more = [recorderModel, reportModel, kpiModel].filter(x => x && briefingSrc.split(x).length === 2);
    for (const x of more) briefingSrc = briefingSrc.split(x).join('');
    const m0 = trimIndentLines(stripCommentLines([policyModel, ...more].join('\n'))).replace(/^import[ \t]*\{[^}\n]*\}[ \t]*from[ \t]*'\.\/[\w-]+\.mjs';[ \t]*$/gm, '');
    if (/^\s*import\s/m.test(m0)) throw new Error('policy-model.mjs must stay dependency-free to be bundled.');
    model = {body: m0.replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm, ''), exports: [...m0.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z0-9_]+)/gm)].map(x => x[1])};
    // 모델이 쓰는 본 번들 함수(본 번들 briefing 이 내보내는 이름): 묶음 안에서 R 로 꺼내 쓰고, 본 번들 R 에 강제로 남긴다.
    const free = new Set(parseFragment(model.body).globals.keys());
    model.uses = [...briefingSrc.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z0-9_]+)/gm)].map(x => x[1]).filter(n => free.has(n)).sort();
  }
  const trimmedBriefing = trimChangelog(briefingSrc, CHANGELOG_DETAIL, CHANGELOG_SHIP);
  {
    const mk = 'export const CHANGELOG = [\n', a = trimmedBriefing.indexOf(mk), b = a < 0 ? -1 : trimmedBriefing.indexOf('\n];', a);
    if (a >= 0 && b > a && trimmedBriefing.slice(a + mk.length, b).split('\n').length > CHANGELOG_SHIP) throw new Error(`CHANGELOG 축소 실패: ${CHANGELOG_SHIP}건 이하로 줄이지 못했습니다(항목 형식을 확인하세요)`);
  }
  briefingSrc = trimIndentLines(stripCommentLines(trimmedBriefing));
  parts = parts.map(p => ({...p, src: trimIndentLines(stripCommentLines(p.src))}));
  // v1.167: 정책 동향 조각은 본 번들 밖 묶음(gw-policy-<sha>.js)으로 뺀다(wantChunk 일 때만; 시험·검사는 기본으로 한 덩어리를 본다).
  let policyChunk = null;
  if (wantChunk) { const plan = planPolicyChunk(parts, template, {packLongStrings, packCss}, model); if (plan) { parts = plan.mainParts; policyChunk = plan.chunk; } }
  const halves = template.split(PARTS_MARK);
  if (halves.length !== 2) throw new Error('work center parts were not assembled (workcenter.browser.js needs exactly one /*@WC_PARTS@*/ marker)');
  const wcCss = zoomViewportUnits(css.replace(/\/\*[\s\S]*?\*\//g, '')).replace(/\n+/g, '\n').replace(/^[ \t]+/gm, '').replace(/;\s+/g, ';').replace(/\{\s+/g, '{').replace(/\s+\}/g, '}')
    // 규칙 사이 줄바꿈·마지막 세미콜론·쉼표/선택자 사이 공백은 뜻이 없다(문자열 안에 해당 문자가 없는지 하네스가 아니라 이 주석의 전제로 둔다: wc.css의 content 값에는 쉼표·콜론을 쓰지 않는다).
    .replace(/\}\n/g, '}').replace(/;\}/g, '}').replace(/,\s+/g, ',').replace(/\s*>\s*/g, '>').replace(/\s*\{/g, '{').replace(/:\s+/g, ':');
  const wcCssSlim = dropShadowedCss(wcCss);
  // Only explicitly marked, plain template literals are data. Never evaluate source or pack dynamic HTML.
  const texts = [wcCssSlim];
  // 묶음 배열 이름은 빌드만 쓴다. 조각이 같은 이름을 쓰면(지역 변수로 가리기 등) 바꾼 자리가 엉뚱한 값을 읽으므로 막는다.
  for (const part of parts) {
    if (/(?<![\w$])wcPackedText(?![\w$])/.test(part.src)) throw new Error(`wcPackedText 는 빌드 전용 이름입니다: ${part.file}`);
    // \u 이스케이프로 적은 이름까지 구문 트리의 풀린 이름으로 막는다(구문 오류는 뒤의 검사가 줄 번호와 함께 알린다).
    // 대부분의 조각에는 백슬래시-u 글자가 없으므로 그런 조각만 구문 트리를 만든다(116개를 매번 파싱하던 빌드 시간을 줄인다).
    if (part.src.includes('\\u')) {
      let tree = null; try { tree = parseFragment(part.src); } catch {}
      if (tree) walkAst(tree, n => { if (/^Symbol/.test(n.TYPE) && n.name === 'wcPackedText') throw new Error(`wcPackedText 는 빌드 전용 이름입니다: ${part.file}`); });
    }
  }
  for (const part of parts) {
    part.src = part.src.replace(/\/\*@WC_TEXT@\*\/`([^`\\]*)`/g, (literal, text) => {
      if (text.includes('${')) throw new Error(`dynamic WC_TEXT in ${part.file}`);
      // Keep fragment line numbers for syntax diagnostics.
      return `wcPackedText[${texts.push(text) - 1}]` + '\n'.repeat(literal.split('\n').length - 1);
    });
    if (part.src.includes('/*@WC_TEXT@*/')) throw new Error(`invalid WC_TEXT in ${part.file}`);
  }
  // R2: 화면 조각의 긴 글자(따옴표 문자열·${} 없는 템플릿, PACK_MIN_CHARS자 이상)도 같은 압축 묶음에 넣는다. 값은 그대로 되살아나고(packCss 가 확인), 줄 수도 그대로 둔다.
  const shell = parts.find(p => p.file === 'core/shell.js');
  if (shell?.src.includes('/*@WC_CI@*/')) {
    if (!brand?.startsWith('iVBORw0KGgo')) throw new Error('GW 비서 CI PNG가 없습니다');
    shell.src = shell.src.replace('/*@WC_CI@*/', () => brand);
  }
  for (const part of parts) part.src = packLongStrings(wantChunk ? packTopRegex(part.src, texts) : part.src, texts, part.file);
  let cssExpr;
  if (texts.length === 1) cssExpr = packCss(wcCssSlim);
  else {
    if (texts.some(t => t.includes('\0'))) throw new Error('WC_TEXT separator collision');
    // Share the existing CSS decoder. One split restores the CSS, artwork, launcher style and help text.
    const expr = packCss(texts.join('\0'));
    parts[0].src = `const wcPackedText = (${expr}).split("\\x00");` + parts[0].src;
    cssExpr = 'wcPackedText[0]';
  }
  // The CSS marker is replaced once, in source order (template head, parts, template tail).
  const wcSegs = [{label: 'workcenter.browser.js', text: halves[0]}, ...parts.map((p, i) => ({label: `wc/${p.file}`, text: p.src + (i < parts.length - 1 ? '\n' : '')})), {label: 'workcenter.browser.js', text: halves[1]}];
  const cssAt = wcSegs.findIndex(s => s.text.includes(CSS_MARK));
  if (cssAt >= 0) wcSegs[cssAt] = {...wcSegs[cssAt], text: wcSegs[cssAt].text.replace(CSS_MARK, () => cssExpr)};
  const workcenter = wcSegs.map(s => s.text).join('');
  if (workcenter.includes('/*@WC_PARTS@*/')) throw new Error('work center parts were not assembled');
  if (!wcCssSlim.includes(':host{all:initial}') || workcenter.includes(CSS_MARK)) throw new Error('wc.css was not inlined');
  // R1 6단계: 순수 모듈끼리는 Node(시험·스크립트)용으로 './이름.mjs' 에서 이름을 import 할 수 있다. 번들에서는 모두 한 범위로 이어 붙으므로 그 줄을 지운다.
  // 그 밖의 import(외부 패키지, 기본 내보내기, 다른 폴더)는 여전히 막는다.
  briefingSrc = briefingSrc.replace(/^import[ \t]*\{[^}\n]*\}[ \t]*from[ \t]*'\.\/[\w-]+\.mjs';[ \t]*$/gm, ''); // 한 줄짜리 이름 import 만(독립 검토 반영)
  if (/^\s*import\s/m.test(briefingSrc)) throw new Error('briefing.mjs must stay dependency-free to be bundled.');
  const briefing = briefingSrc.replace(/^export\s+\*\s+from\s+['"][^'"]+['"];?\s*$/gm, '').replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm, '');
  const exported = [...briefingSrc.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z0-9_]+)/gm)].map(m => m[1]);
  const version = (workcenter.match(/const VERSION = '([^']+)'/) || [])[1] || '';
  // v1.0.0: 브라우저 쪽(R.이름)과 공개 API에서 실제로 부르는 것만 내보낸다. 나머지(노드 보고서·시험 전용)는 압축기가 지운다.
  const outside = collector + workcenter + (policyChunk ? policyChunk.src : ''); // 정책 묶음이 R.이름 으로 부르는 순수 함수도 본 번들의 R 에 있어야 한다
  if (model) {
    // 모델이 묶음 안에서 본 번들 R 에서 꺼내 쓰는 이름만 허용한다(그 밖의 자유 변수는 묶음이 실행될 때 ReferenceError 가 되므로 빌드가 멈춘다).
    const t = parseFragment(model.body), free = t.globals ? [...t.globals.keys()] : [], ok = new Set([...model.uses, 'Array', 'Boolean', 'Date', 'Error', 'JSON', 'Map', 'Math', 'Number', 'Object', 'Promise', 'RegExp', 'Set', 'String', 'Symbol', 'URL', 'URLSearchParams', 'Intl', 'isFinite', 'isNaN', 'parseFloat', 'parseInt', 'encodeURIComponent', 'decodeURIComponent', 'encodeURI', 'decodeURI', 'undefined', 'NaN', 'Infinity', 'TextEncoder', 'TextDecoder', 'window', 'console']);
    const extra = free.filter(n => !ok.has(n));
    if (extra.length) throw new Error(`정책 모델이 묶음 안에서 찾을 수 없는 이름을 씁니다: ${extra.slice(0, 8).join(', ')}`);
  }
  const forced = new Set(model ? model.uses : []); // 정책 모델이 묶음 안에서 R 에서 꺼내 쓰는 본 번들 함수
  const shipped = exported.filter(n => PUBLIC_REPORT_API.has(n) || forced.has(n) || new RegExp(`\\b(?:R|BWYFGW_REPORT)\\.${n}\\b`).test(outside));
  if (model) {
    // 옮긴 이름을 본 번들이 아직 부르면 번들이 도는 중에 깨진다: R.이름 참조와 briefing 안의 맨 이름 참조를 모두 막는다.
    const mainText = collector + workcenter, declared = new Set();
    walkAst(parseFragment(model.body), n => { if (/^Symbol(Defun|Const|Let|Var)$/.test(n.TYPE) && n.scope && n.scope.TYPE === 'Toplevel' || (/^Symbol(Defun|Const|Let|Var)$/.test(n.TYPE) && n.scope && n.scope.parent_scope && n.scope.parent_scope.TYPE === 'Toplevel' && n.scope.name && n.scope.name.name === 'boot')) declared.add(n.name); });
    const bad = [...model.exports.filter(n => new RegExp(`\\b(?:R|BWYFGW_REPORT)\\.${n}\\b`).test(mainText)), ...[...declared].filter(n => new RegExp(`(?<![\\w$.])${n}(?![\\w$])`).test(briefing))];
    if (bad.length) { const at = n => { for (const [lab, txt] of [['collector', collector], ['workcenter', workcenter], ['briefing', briefing]]) { const i = txt.search(new RegExp(`(?<![\\w$])${n}(?![\\w$])`)); if (i >= 0) return `${lab}: …${txt.slice(Math.max(0, i - 60), i + 40).replace(/\n/g, ' ')}…`; } return ''; }; throw new Error(`정책 묶음으로 옮긴 정책 모델 이름을 본 번들이 아직 씁니다: ${[...new Set(bad)].slice(0, 8).map(n => n + ' ← ' + at(n)).join(' | ')}`); }
  }
  // v1.267: 계산 모듈의 긴 글자(안내 문장·AI 지침)도 화면 조각처럼 압축 묶음에 넣는다. 화면 조각과 범위가 달라 묶음도 따로 둔다.
  // 이름 참조를 살피는 위 검사가 끝난 뒤에 바꾼다. 배포 조립에서만 하므로 시험·검사가 읽는 기본 조립은 원문 그대로다.
  let briefingBody = briefing;
  if (wantChunk) {
    if (/(?<![\w$])wcPackedText(?![\w$])/.test(briefing)) throw new Error('wcPackedText 는 빌드 전용 이름입니다: briefing');
    const bt = [''], body = packLongStrings(packTopRegex(briefing, bt), bt, 'briefing.mjs');
    if (bt.length > 1) briefingBody = `const wcPackedText = (${packCss(bt.join('\0'))}).split("\\x00");${body}`;
  }
  // v1.297.1: 수집기의 긴 글자(조회 주소·안내 문장)도 같은 방식으로 묶는다. 수집기는 혼자서도 도는 범위라 묶음을 따로 둔다. 안전 검사(읽기 전용 주소)는 소스를 읽으므로 그대로다.
  if (wantChunk) {
    if (/(?<![\w$])wcPackedText(?![\w$])/.test(collector)) throw new Error('wcPackedText 는 빌드 전용 이름입니다: collector');
    const head = /^\(\(\) => \{\n'use strict';\n/m, ct = [''], body = head.test(collector) ? packLongStrings(collector, ct, 'collector.browser.js') : collector;
    if (ct.length > 1) collector = body.replace(head, m => `${m.slice(0, -1)}const wcPackedText = (${packCss(ct.join('\0'))}).split("\\x00");\n`);
  }
  const segs = [
    {label: 'header', text: `/* BWYF groupware live bundle v${version} — generated by scripts/live-build.mjs */\n`},
    {label: 'collector.browser.js', text: `${collector}\n`},
    {label: 'briefing.mjs', text: `(() => {\n${briefingBody}\nwindow.BWYFGW_REPORT = Object.freeze({${shipped.join(', ')}});\n})();\n`},
    ...wcSegs, {label: 'footer', text: '\n'},
  ];
  const bundle = segs.map(s => s.text).join('');
  const lineMap = [];
  let line = 1;
  for (const s of segs) { const n = s.text.split('\n').length - 1; lineMap.push({label: s.label, start: line, end: line + Math.max(n, 1) - 1}); line += n; }
  return {bundle, workcenter, exported, shipped, version, lineMap, policyChunk};
}

/**
 * 정책 묶음을 압축하고 SHA-256 을 붙여 본 번들의 자리(SHA_TOKEN)를 채운다. policyChunk 가 없으면 그대로 돌려준다.
 * minify=false 는 둘러보기(읽기 쉬운 조립본)용이다.
 */
export async function finalizeChunk(asm, {minify = true} = {}) {
  if (!asm.policyChunk) return {bundle: asm.bundle, chunk: null};
  if (asm.bundle.split(SHA_TOKEN).length !== 2) throw new Error('본 번들에서 정책 묶음 해시 자리를 한 곳만 찾지 못했습니다(글자 묶음에 들어갔을 수 있습니다)');
  let text = asm.policyChunk.src;
  if (minify) text = await minifySafely(foldGuards(text).code);
  const hash = sha256(text);
  if (minify && Buffer.byteLength(text, 'utf8') > MAX_POLICY_CHUNK_BYTES) throw new Error(`정책 묶음 ${Buffer.byteLength(text, 'utf8')} bytes > 상한 ${MAX_POLICY_CHUNK_BYTES} bytes`);
  const syntax = syntaxError(text, 'gw-policy.js');
  if (syntax) throw new Error(`정책 묶음 문법 오류: ${syntax.message}`);
  const bad = text.match(/[\uFDD0-\uFDEF\uFFFE\uFFFF]/);
  if (bad) throw new Error(`정책 묶음에 크롬이 거부하는 문자 U+${bad[0].charCodeAt(0).toString(16).toUpperCase()}가 있습니다`);
  return {bundle: asm.bundle.split(SHA_TOKEN).join(hash), chunk: {file: `gw-policy-${hash}.js`, text, sha256: hash, bytes: Buffer.byteLength(text, 'utf8'), exports: asm.policyChunk.exports, acts: asm.policyChunk.acts}};
}

const sha256 = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/** Parses `code` as a classic script without running it. Returns null or {line, message}. */
export function syntaxError(code, filename, lineOffset = 0) {
  try { new vm.Script(code, {filename, lineOffset}); return null; } catch (e) {
    if (!e || e.name !== 'SyntaxError') throw e;
    const m = String(e.stack || '').match(/^[^\n]*:(\d+)\n/);
    return {line: m ? +m[1] : null, message: e.message};
  }
}

/**
 * Syntax CI for the work center: every src/live/wc fragment must parse on its own as the body of boot()
 * (it may call functions defined in other fragments), and the assembled bundle must parse as a whole
 * (catches errors that only appear when fragments are joined, e.g. a name declared twice).
 */
export async function checkLiveSyntax(root = ROOT) {
  const src = await readSources(root);
  const errors = [];
  for (const p of src.parts) {
    // Same shape as the real host: a strict function body inside an IIFE. The wrapper line is offset away.
    const e = syntaxError(`(function boot() { 'use strict';\n${p.src}\n});`, `src/live/wc/${p.file}`, -1);
    if (e) errors.push({file: `src/live/wc/${p.file}`, line: e.line, message: e.message});
  }
  let bundleKB = 0;
  try {
    const {bundle, lineMap} = assemble(src);
    bundleKB = Math.round(Buffer.byteLength(bundle, 'utf8') / 1024);
    // Keep diagnostics against the readable assembled source. Minification deliberately has no source map.
    const e = syntaxError(bundle, 'gw-live.js (assembled)');
    if (e) {
      const seg = lineMap.find(s => e.line >= s.start && e.line <= s.end);
      errors.push({file: 'gw-live.js (assembled)', line: e.line, message: e.message + (seg ? ` (in ${seg.label} near line ${e.line - seg.start + 1})` : '')});
    }
  } catch (e) { errors.push({file: 'gw-live.js (assembled)', line: null, message: e.message}); }
  return {fragments: src.parts.length, bundleKB, errors};
}

/** Runs a policy.js text in an empty sandbox and returns its BWYFGW_POLICY object (or an error). */
export function evaluatePolicy(text) {
  try {
    const sandbox = {window: {}};
    vm.runInNewContext(text, sandbox, {timeout: 200, filename: 'policy.js'});
    const p = sandbox.window.BWYFGW_POLICY;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return {ok: false, error: 'window.BWYFGW_POLICY 객체를 정의하지 않습니다'};
    return {ok: true, value: JSON.parse(JSON.stringify(p))};
  } catch (e) { return {ok: false, error: (e && e.message) || String(e)}; }
}
const canonical = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x);

/**
 * Decides what to do with <ext>/policy.js. An administrator's edited policy is never overwritten:
 *  - missing, or same values as the default -> write the default template
 *  - valid and different from the default    -> keep the file byte-for-byte
 *  - present but broken                      -> stop the build (nothing is written) so the admin's setting is not lost
 */
export async function resolvePolicy(extDir) {
  const file = path.join(extDir, 'policy.js');
  let existing;
  try { existing = await fs.readFile(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {action: 'created', text: DEFAULT_POLICY}; throw e; }
  if (existing === DEFAULT_POLICY) return {action: 'default', text: DEFAULT_POLICY};
  const cur = evaluatePolicy(existing);
  if (!cur.ok) throw new Error(`기존 관리자 정책 파일을 읽을 수 없어 빌드를 멈췄습니다(${file}): ${cur.error}. 파일을 고치거나, 기본값으로 되돌리려면 지운 뒤 다시 빌드하세요.`);
  if (canonical(cur.value) === canonical(evaluatePolicy(DEFAULT_POLICY).value)) return {action: 'default', text: DEFAULT_POLICY};
  return {action: 'preserved', text: existing};
}

export function installPage({install, mini, version, hash}) {
  const attr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>GW 비서 설치</title><link rel="icon" type="image/png" href="data:image/png;base64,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"><style>body{font:15px/1.65 "Noto Sans KR","Malgun Gothic",sans-serif;max-width:760px;margin:40px auto;padding:0 18px;color:#1d2330}a.bm{display:inline-block;padding:10px 18px;border-radius:8px;background:#1a73e8;color:#fff;text-decoration:none;font-weight:700;margin:4px 8px 4px 0}a.bm.alt{background:#1d2b4f}code,kbd{background:#f1f3f4;padding:1px 5px;border-radius:4px}li{margin:4px 0}</style></head><body>
<h1 style="display:flex;align-items:center;gap:12px"><img src="data:image/png;base64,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" alt="" width="48" height="48">GW 비서</h1>
<p>그룹웨어 한 화면에서 결재·문서유통·메일·공지·근태·연차·예산·일정·통합검색을 보고, 오른쪽 처리 창에 그룹웨어 원래 화면을 띄워 그 자리에서 처리합니다.</p>
<h2>설치 (처음 한 번)</h2>
<ol><li>아래 두 버튼을 브라우저 <b>북마크바로 끌어다 놓습니다</b>.</li><li>그룹웨어(gw.bwyf.or.kr)에 로그인한 화면에서 <b>GW 비서 설치</b>를 한 번 누릅니다. GW 비서가 열리고 이 브라우저에 저장됩니다.</li><li>다음부터는 작은 <b>GW 비서</b> 북마크로 엽니다. GW 비서를 한 번 연 탭에서는 오른쪽 아래 버튼이나 <kbd>Alt</kbd>+<kbd>G</kbd>로 열고 닫습니다.</li></ol>
<p><a class="bm" href="${attr(install)}">GW 비서 설치</a><a class="bm alt" href="${attr(mini)}">GW 비서</a></p>
<h2>기능</h2><ul>
<li><b>오늘 할 일</b>: 누르면 걸러지는 카드·그래프와 점수순 처리 목록(기한 임박·오래 기다린 순, 긴급은 최대 6건). 여러 개 선택, 숨기기·미루기와 되돌리기, 휴가일 마감 경고.</li><li><b>연속 처리</b>: 처리할 일을 하나씩 열고, 처리 후 그룹웨어에서 실제로 사라졌는지(문서), 보낸메일함에 답장이 있는지(메일) 확인합니다. Ctrl+K 명령 찾기.</li>
<li><b>처리 창</b>: 항목을 누르면 그룹웨어 원래 결재문서·게시글·근태신청 화면이 같은 페이지에 열립니다. 열린 문서 본문에서 기한·요청 사항·붙임을 자동으로 찾아 할 일로 넣을 수 있습니다.</li>
<li><b>배부·접수 추천</b>: 최근 180일 처리 이력으로 배부 대기 문서의 부서, 부서 접수 문서의 담당자를 추천합니다.</li>
<li><b>통합검색</b>: 결재문서 본문, 메일 본문, 게시판, 첨부파일, 일정, 인물, 연락처를 한 번에.</li>
<li><b>예산 집행</b>: 프로젝트 누계 예실, 세목별 결의 내역(결의일·적요·금액·문서번호)과 집행액 대조, 결재문서 바로 열기, CSV.</li>
<li><b>근태·연차</b>: 일별 근무 기록과 이상 근태, 연차 잔여·사용 내역. <b>일정·기한</b>, <b>내 할 일</b>, <b>보고서</b>(오늘 브리핑, 주간 업무 실적 초안).</li>
<li>자동 새로고침(기본 5분, 입력 중에는 화면 유지)과 새 긴급 항목 알림. 단축키 <kbd>J</kbd>/<kbd>K</kbd> 이동, <kbd>Enter</kbd> 처리 창에 열기, <kbd>X</kbd> 숨기기, <kbd>S</kbd> 미루기, <kbd>F</kbd> 연속 처리, <kbd>Ctrl</kbd>+<kbd>Z</kbd> 되돌리기(한글 입력 상태에서도 동작).</li></ul>
<h2>안전</h2><ul><li>GW 비서가 그룹웨어에 직접 등록하는 것은 자원 예약(회의실·공용차량) 한 가지뿐이며, 중복·한도를 확인하고 사용자가 마지막으로 확인한 뒤에만 등록합니다. 기안 화면에는 값을 채우기만 하고, 결재·상신·접수·배부·발송은 처리 창의 그룹웨어 원래 버튼으로 직접 합니다.</li><li>목록·검색·미리보기만으로는 메일·문서의 읽음 상태가 바뀌지 않습니다. 읽지 않은 문서·메일·게시글을 처리 창에 열 때는 먼저 묻습니다.</li><li>처리 창에 입력하던 내용이 있으면 다른 항목으로 옮기기 전에 확인합니다.</li><li>숨기기·할 일·설정은 이 브라우저에만 저장됩니다. 로그인 정보는 읽지 않습니다.</li></ul>
<p style="color:#6b7280;font-size:13px">설치 북마크 ${Math.round(install.length / 1024)}KB · 실행 북마크 ${Math.round(mini.length / 1024)}KB · 버전 ${version} · SHA-256 ${hash.slice(0, 12)}. 새 버전은 설치 북마크를 다시 끌어다 놓고 한 번 누르면 바뀝니다.</p>
</body></html>`;
}

export function parseArgs(argv) {
  const opts = {outDir: DEFAULT_OUT_DIR, copyTo: null};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const [flag, inline] = a.startsWith('--') && a.includes('=') ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a, undefined];
    const value = () => { const v = inline ?? argv[++i]; if (!v || v.startsWith('--')) throw new Error(`${flag} 다음에 폴더를 지정하세요.`); return path.resolve(v); };
    if (flag === '--out-dir') opts.outDir = value();
    else if (flag === '--copy-to') opts.copyTo = value();
    else if (a === '--personal-kpi') opts.personalKpi = true;
    else throw new Error(`알 수 없는 옵션: ${a} (사용법: node scripts/live-build.mjs [--out-dir <dir>] [--copy-to <dir>] [--personal-kpi])`);
  }
  return opts;
}

export async function build({outDir = DEFAULT_OUT_DIR, copyTo = null, root = ROOT, personalKpi = false} = {}) {
  const asm = assemble(await readSources(root), {chunk: true});
  const {workcenter, exported, version, lineMap} = asm;
  const {bundle: assembledBundle, chunk} = await finalizeChunk(asm);
  // Parse before minifying so source errors retain deterministic, readable source-file line diagnostics.
  const assembledSyntax = syntaxError(assembledBundle, 'gw-live.js (assembled)');
  if (assembledSyntax) {
    const seg = lineMap.find(s => assembledSyntax.line >= s.start && assembledSyntax.line <= s.end);
    throw new Error(`조립 번들 문법 오류: ${assembledSyntax.message}${seg ? ` (${seg.label} ${assembledSyntax.line - seg.start + 1}행 근처)` : ''}`);
  }
  // Retain a stable banner for existing bundle inspectors; all executable code is Terser-minified below.
  // R2: 늘 참인 typeof 가드(선언 함수·함수 const)를 접는다. 조각을 따로 시험하려고 둔 가드라 번들에서는 필요 없다(scripts/lib/guards.mjs).
  const {code: foldedBundle} = foldGuards(assembledBundle);
  const bundle = `/*! BWYF groupware live bundle v${version} compatibility: window.BWYFGW = */\n${await minifySafely(foldedBundle)}`;
  const shippedBytes = Buffer.byteLength(bundle, 'utf8');
  if (shippedBytes > MAX_SHIPPED_BUNDLE_BYTES) throw new Error(`배포 번들 ${shippedBytes} bytes > 예산 ${MAX_SHIPPED_BUNDLE_BYTES} bytes (${MAX_SHIPPED_BUNDLE_BYTES / 1024}KB)`);
  // Chrome refuses extension scripts that contain Unicode noncharacters (U+FFFE/U+FFFF, U+FDD0-FDEF) as "not UTF-8"; terser prints them raw.
  const nonchar = bundle.match(/[\uFDD0-\uFDEF\uFFFE\uFFFF]/);
  if (nonchar) throw new Error(`번들에 크롬이 거부하는 문자 U+${nonchar[0].charCodeAt(0).toString(16).toUpperCase()}가 있습니다. 소스에서 String.fromCharCode로 바꾸세요.`);
  const minifiedSyntax = syntaxError(bundle, 'gw-live.js');
  if (minifiedSyntax) throw new Error(`최소화 번들 문법 오류: ${minifiedSyntax.message}`);
  const extDir = path.join(outDir, 'extension');
  const policy = await resolvePolicy(extDir); // before any write: a broken admin policy stops the build with nothing changed
  const hash = sha256(bundle);
  await fs.mkdir(extDir, {recursive: true});
  await fs.writeFile(path.join(outDir, 'gw-live.js'), bundle);
  // 정책 동향 묶음: 본 번들이 SHA-256 으로 부르는 파일. 배포 사이트에 함께 올린다(scripts/quick-install-page.mjs). 이전 판 파일은 지운다.
  for (const f of await fs.readdir(outDir)) if (/^gw-policy-[a-f0-9]{64}\.js$/.test(f) && (!chunk || f !== chunk.file)) await fs.rm(path.join(outDir, f));
  if (chunk) await fs.writeFile(path.join(outDir, chunk.file), chunk.text);
  // Chrome/Edge extension (Manifest V3): loads the same bundle on gw.bwyf.or.kr and shows the launcher button.
  const verNum = (workcenter.match(/const VERSION = '([\d.]+)'/) || [])[1] || '4.0.0';
  await fs.writeFile(path.join(extDir, 'manifest.json'), JSON.stringify({
    manifest_version: 3, name: 'GW 비서', version: verNum, minimum_chrome_version: '111',
    description: '부천여성청소년재단 그룹웨어 위에서 내 처리할 일을 한 화면에 모아 보여 줍니다(기본 읽기 전용 · 사용자 직접 확인 시 자원 예약 등록 및 AI 연결 지원 · 구글 캘린더 일 보기 읽기 대조).',
    icons: {16: 'icon16.png', 48: 'icon48.png', 128: 'icon128.png'},
    // 구글 캘린더 대조(calendar.google.com 읽기 전용) 및 AI 도우미(generativelanguage.googleapis.com, api.openai.com, api.anthropic.com 중 연결한 곳, API 키를 서비스 워커에 격리).
    // gw.bwyf.or.kr: 확장 새로고침·업데이트 때 이미 열린 그룹웨어 탭에 새 다리(bridge.js)를 다시 넣기 위한 것(콘텐츠 스크립트와 같은 범위).
    // favicon: 즐겨찾기에 그 사이트의 아이콘을 보이려고 브라우저가 이미 가진 아이콘을 읽는다(v1.280). 방문 기록이나 페이지 내용은 읽지 않는다.
    permissions: ['scripting', 'storage', 'favicon'],
    // MCP 연결 점검은 확장 전용 화면에서 사용자가 지정한 HTTPS 호스트만 선택적으로 승인한다.
    optional_host_permissions: ['https://*/*'],
    options_page: 'agent-hub.html',
    host_permissions: ['https://calendar.google.com/*', 'https://news.google.com/*', 'https://www.youthcenter.go.kr/*', 'https://opinion.lawmaking.go.kr/*', 'https://council.bucheon.go.kr/*', 'https://www.bucheon.go.kr/*', 'https://www.bojo.go.kr/*', 'https://www.korea.kr/*', 'https://generativelanguage.googleapis.com/*', 'https://api.anthropic.com/*', 'https://api.openai.com/*', 'https://gw.bwyf.or.kr/*', ...(personalKpi ? ['https://bwyf-kpi.vercel.app/*'] : [])],
    background: {service_worker: 'background.js', ...(personalKpi ? {type: 'module'} : {})},
    ...(personalKpi ? {web_accessible_resources: [{resources: ['panel.html'], matches: ['https://gw.bwyf.or.kr/*']}]} : {}),
    content_scripts: [
      // MAIN world: runs in the page itself (needs the page's own groupware client); no string injection.
      {matches: ['https://gw.bwyf.or.kr/*'], js: ['policy.js', 'gw-live.js', 'mount.js'], run_at: 'document_idle', world: 'MAIN', all_frames: false},
      {matches: ['https://gw.bwyf.or.kr/*'], js: ['bridge.js'], run_at: 'document_start', all_frames: false},
      ...(personalKpi ? [{matches: ['https://bwyf-kpi.vercel.app/*'], js: ['kpi.js'], run_at: 'document_idle', all_frames: false}] : []),
    ],
  }, null, 2));
  if (policy.action !== 'preserved') await fs.writeFile(path.join(extDir, 'policy.js'), policy.text);
  await fs.writeFile(path.join(extDir, 'mount.js'), MOUNT_JS);
  await fs.rm(path.join(extDir, 'loader.js'), {force: true});
  for (const n of [16, 48, 128]) await fs.copyFile(path.join(root, 'src', 'live', 'ext', `icon${n}.png`), path.join(extDir, `icon${n}.png`));
  for (const f of ['background.js', 'bridge.js']) {
    const text = await fs.readFile(path.join(root, 'src', 'live', 'ext', f), 'utf8');
    const err = syntaxError(text, f);
    if (err) throw new Error(`${f} 문법 오류: ${err.message}`);
    const prelude = personalKpi && f === 'background.js' ? "import './worker.mjs';\n" : '';
    await fs.writeFile(path.join(extDir, f), prelude + text.replace(/\r\n/g, '\n'));
  }
  for (const f of ['agent-hub.html', 'agent-hub.js']) await fs.copyFile(path.join(root, 'src', 'live', 'ext', f), path.join(extDir, f));
  await fs.copyFile(path.join(root, 'src', 'live', 'ext', 'skill-review.mjs'), path.join(extDir, 'skill-review.mjs'));
  for (const f of ['worker.mjs', 'kpi.js', 'panel.html', 'panel.css', 'panel.mjs', 'hwpx.mjs', 'report.mjs', 'result-numbers.mjs', 'evidence-numbers.mjs']) {
    const target = path.join(extDir, f);
    if (personalKpi) await fs.copyFile(path.join(root, 'src', 'live', 'personal', 'month-close', f), target);
    else await fs.rm(target, {force: true});
  }
  await fs.writeFile(path.join(extDir, 'gw-live.js'), bundle);

  const guard = `if(location.origin!=='https://gw.bwyf.or.kr'){alert('그룹웨어(gw.bwyf.or.kr)에 로그인한 화면에서 눌러 주세요.');return;}`;
  // Install bookmark: gzip으로 담아 주소 길이를 줄인다. Chrome/Edge 111+의 DecompressionStream으로 원문을 복원하고 해시를 확인한 뒤 설치한다.
  const packed = gzipSync(Buffer.from(bundle, 'utf8'), {level: 9}).toString('base64');
  const install = 'javascript:' + encodeURIComponent(`(async function(){${guard}try{if(typeof DecompressionStream!=='function')throw Error('이 브라우저는 압축 해제를 지원하지 않습니다. Chrome 또는 Edge를 업데이트해 주세요.');var b=Uint8Array.from(atob(${JSON.stringify(packed)}),function(c){return c.charCodeAt(0)});var s=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();var d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));var h=Array.from(new Uint8Array(d)).map(function(x){return x.toString(16).padStart(2,'0')}).join('');if(h!==${JSON.stringify(hash)})throw Error('설치 파일의 무결성 검증에 실패했습니다.');(0,eval)(s);if(!window.BWYFGW_WC.install(s))throw Error('저장 공간이 부족해 설치하지 못했습니다.');window.BWYFGW_WC.open();}catch(e){alert('GW 비서를 설치하지 못했습니다: '+e.message)}})();`);
  // Launch bookmark: tiny; runs the copy stored by the install bookmark only if its SHA-256 matches this build
  // (protects against a changed or outdated copy in localStorage).
  const wcVersion = (workcenter.match(/const VERSION = '([^']+)'/) || [])[1] || '';
  const mini = 'javascript:' + encodeURIComponent(`(function(){${guard}var s=localStorage.getItem('bwyfgw:wc:src');if(!s){if(window.BWYFGW_WC&&window.BWYFGW_WC.version===${JSON.stringify(wcVersion)}){window.BWYFGW_WC.open();return;}alert('먼저 "GW 비서 설치" 북마크를 한 번 눌러 주세요.');return;}crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)).then(function(b){var h=Array.from(new Uint8Array(b)).map(function(x){return x.toString(16).padStart(2,'0');}).join('');if(h!==${JSON.stringify(hash)}){alert('저장된 GW 비서가 이 북마크와 버전이 다르거나 바뀌었습니다. 설치 페이지에서 두 북마크를 다시 끌어다 놓고 "설치"를 한 번 누르세요.');return;}if(window.BWYFGW_WC&&window.BWYFGW_WC.version===${JSON.stringify(wcVersion)}){window.BWYFGW_WC.open();return;}(0,eval)(s);window.BWYFGW_WC.open();});})();`);
  await fs.writeFile(path.join(outDir, 'bookmarklet.txt'), install);
  await fs.writeFile(path.join(outDir, 'bookmarklet-mini.txt'), mini);
  await fs.writeFile(path.join(outDir, 'install.html'), installPage({install, mini, version: wcVersion, hash}));
  if (copyTo) { await fs.mkdir(copyTo, {recursive: true}); await fs.writeFile(path.join(copyTo, 'gw-live.js'), bundle); }
  await fs.writeFile(path.join(outDir, 'gw-live.sha256'), hash);
  return {bundle: path.join(outDir, 'gw-live.js'), bundleBytes: shippedBytes, bundleKB: Math.round(shippedBytes / 1024), installKB: Math.round(install.length / 1024), miniKB: Math.round(mini.length / 1024), sha256: hash.slice(0, 12), version, policy: policy.action, terser: TERSER_VERSION, policyChunk: chunk ? {file: chunk.file, bytes: chunk.bytes, sha256: chunk.sha256.slice(0, 12)} : null, exported};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(JSON.stringify(await build(parseArgs(process.argv.slice(2)))));
  } catch (e) {
    console.error(`live-build: ${e.message}`);
    process.exitCode = 1;
  }
}
