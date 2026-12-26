// GW 비서 · 그룹웨어 화면(DOM) 셀렉터 모음 (R1 6단계, 2026-12-05).
// 그룹웨어(더존 Amaranth 10) 화면 구조에 기대는 셀렉터 가운데 여러 곳에서 같이 쓰는 것을 여기 모은다.
// 그룹웨어가 바뀌어 화면을 못 찾으면 이 파일부터 고친다. 그룹웨어 자료 조회(API 주소)는 src/live/collector.browser.js 한 곳에 있다.
// 비가역 버튼 차단 목록(drafting/draft-engine.js 의 DENY_BTN, safety/recorder.js 의 REC_DANGER)은 안전 규칙이라 여기로 옮기지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const GW_SEL = Object.freeze({
    hwpFrame: 'iframe[src*="hwpBuild"], #formCtrl_1', // 기안기(WebHWP) 본문 틀
    draftTitle: 'input[placeholder="제목을 입력해주세요"]', // 기안 제목 칸
    dialog: '.obtdialog.open, ._isDialog', // 그룹웨어 팝업 창(OBT 대화상자)
    fileInput: 'input.btn_fileAdd[type=file]', // 기안 창 첨부파일의 숨은 파일 고르기 칸
    fileNames: '.fileNameBox p[title]', // 첨부 목록의 파일 이름(title: "이름.확장자(크기)")
    binderInput: 'input[placeholder*="기록물철"]', // 기록물철 고르기 칸
    dialogContent: '.dialog_content', // 그룹웨어 대화상자 본문
    clickable: 'button,a,[role=button],.topBtn,.OBTButton,input[type=button],input[type=submit]', // 누를 수 있는 그룹웨어 요소
  });
