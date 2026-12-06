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
  HOME_ACTS.selectPlanForResult = (el, v, e) => { startResultFromPlan(el.dataset.id); };
