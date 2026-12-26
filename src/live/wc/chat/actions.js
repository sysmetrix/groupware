// GW 비서 · 비서 대화·AI 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.openCmd = (el, v, e) => { openCommandConsole(); };
  HOME_ACTS.openChatHome = (el, v, e) => { const from = S.view && S.view !== 'home' ? S.view : ''; closeOverlay(); chatState().homeAsk = true; if (go('home')) { if (!$('#chInput')) chatRefresh(); if (from && typeof chatNoteFromView === 'function') { chatNoteFromView(from); if (typeof chatRefresh === 'function') chatRefresh(); } setTimeout(chatFocusInput, 80); } };
  HOME_ACTS.openHistory = (el, v, e) => { openActionHistory(); };
  HOME_ACTS.submitCmd = (el, v, e) => { const q = ($('#cmdPrompt') || {}).value; executeCommandWorkflow(q); };
  HOME_ACTS.runPreset = (el, v, e) => { const pr = COMMAND_PRESETS.find(x => x.id === el.dataset.id); if (pr) executeCommandWorkflow(pr.query); };
  HOME_ACTS.clearHistory = async (el, v, e) => { if (await cAct(el, '작업 기록 지우기', '자동 작업 감사 기록을 모두 지울까요? 되돌릴 수 없습니다.', '지우기', true)) { store.del('actionHistory'); logActionRecord({command: '작업 내역 초기화', type: '관리', summary: '사용자가 이전 감사 기록을 삭제했습니다.', status: 'cleared', verified: true}); openActionHistory(); toast('이전 기록을 지우고 초기화 이력을 남겼습니다.'); } };
  HOME_ACTS.aiSetup = (el, v, e) => { aiSetup(); };
  HOME_ACTS.aiGuide = (el, v, e) => { if (typeof aiGuideTab === 'function') aiGuideTab(v); };
  HOME_ACTS.aiSaveKey = (el, v, e) => { aiSaveKey(); };
  HOME_ACTS.aiAsk = (el, v, e) => { aiAsk(el.dataset.q || ''); };
  HOME_ACTS.aiForget = (el, v, e) => { aiForget(); };
  HOME_ACTS.aiForgetOne = (el, v, e) => { if (typeof aiForgetOne === 'function') aiForgetOne(v); };
  HOME_ACTS.teamArea = (el, v, e) => { if (typeof teamAreaCheck === 'function') teamAreaCheck(v); };
  HOME_ACTS.aiPrimary = (el, v, e) => { if (typeof aiSetPrimary === 'function') aiSetPrimary(v); };
  HOME_ACTS.aiClose = (el, v, e) => { aiClose(); };
  HOME_ACTS.clearOtherAcct = async (el, v, e) => { {
        const k = el.dataset.k || '';
        if (!(await cAct(el, '다른 계정 자료 지우기', '이 PC에 남아 있는 다른 계정의 GW 비서 자료(설정·할 일·표시)를 지울까요? 그 계정의 그룹웨어 자료는 바뀌지 않습니다.', '지우기', true))) return;
        const n = clearAccountData(k);
        if (typeof aiUseSw === 'function' && aiUseSw() && typeof aiSwCall === 'function') aiSwCall({op: 'clear', owner: k}).catch(() => {});
        toast(n ? '다른 계정의 자료를 지웠습니다.' : '지울 자료가 없습니다.'); renderMain();
        return;
      }
  };
