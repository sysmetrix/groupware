// GW 비서 · 기안 준비 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.quickDraft = (el, v, e) => { {
        if (el.dataset.t === 'result' && !el.dataset.custom) {
          openResultPlanPicker();
        } else {
          autoStartDraft(el.dataset.t);
        }
        return;
      }
  };
  HOME_ACTS.openPay = (el, v, e) => { S.expSelectedCard = null; openPaymentHub(); };
  HOME_ACTS.payHubRefresh = (el, v, e) => { openPaymentHub(true, S.expSelectedCard); };
  HOME_ACTS.payPickBase = (el, v, e) => { payForm(el.dataset.id); };
  HOME_ACTS.payRun = (el, v, e) => { payRun(); };
  HOME_ACTS.goodsPickPlan = (el, v, e) => { goodsPickPlan(); };
  HOME_ACTS.goodsRun = (el, v, e) => { goodsRun(el.dataset.id); };
  HOME_ACTS.goodsSubmit = (el, v, e) => { goodsSubmit(); };
  HOME_ACTS.fillBinder = (el, v, e) => { const b = draftPick; closeOverlay(); if (b && b === draftBinderBtn()) b.click(); else toast('기안 화면이 바뀌어 기록물철 찾기를 열지 못했습니다. 기안 창에서 직접 골라 주세요.'); };
  HOME_ACTS.selectPlanForResult = (el, v, e) => { startResultFromPlan(el.dataset.id); };
  // v1.76.1 임시저장한 문서 열기: 그 사이 결재·삭제되어 임시보관함에 없으면 그룹웨어의 '열람 권한이 없습니다' 창 대신 이유를 알린다
  // (2026-12-06 시험 문서를 지운 뒤 남아 있던 결과 창의 버튼을 눌러 권한 오류가 난 일).
  HOME_ACTS.openTempDoc = async (el, v, e) => {
    const id = el.dataset.id, url = el.dataset.url, title = el.dataset.title || '임시저장 문서';
    if (!id || !url) return;
    let list = null;
    try { list = typeof GW.tempDocs === 'function' ? await GW.tempDocs({days: 30, size: 100}) : null; } catch { list = null; }
    if (list && !list.some(x => x.docId === id)) { toast('이 문서는 임시보관문서에 없습니다. 이미 결재(상신)했거나 삭제한 문서입니다. 전자결재 문서함에서 확인하세요.'); return; }
    openUrl(url, {title});
  };
