// GW 비서 · 안전·관리 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.openData = (el, v, e) => { openDataCenter(); };
  HOME_ACTS.openDiag = (el, v, e) => { openDiag(); };
  HOME_ACTS.govDel = (el, v, e) => { govDel(el.dataset.k); };
  HOME_ACTS.govExportAudit = (el, v, e) => { govExportAudit(); };
  HOME_ACTS.govCopyDiag = (el, v, e) => { copyText(diagText(diagChecks())); toast('진단 보고서를 복사했습니다.'); };
  HOME_ACTS.govUpdate = (el, v, e) => { govUpdate(); };
  HOME_ACTS.updateNow = (el, v, e) => { updateNow(); };
  HOME_ACTS.govAck = (el, v, e) => { govAck(); };
  HOME_ACTS.openRec = (el, v, e) => { openRecorder(); };
  HOME_ACTS.recStart = (el, v, e) => { recStart(); };
  HOME_ACTS.recSavePending = (el, v, e) => { savePendingRecording(); };
  HOME_ACTS.recStop = (el, v, e) => { recStop(); };
  HOME_ACTS.recPlay = (el, v, e) => { recPlay(+el.dataset.i, el.dataset.mode); };
  HOME_ACTS.recDetail = (el, v, e) => { recDetail(+el.dataset.i); };
  HOME_ACTS.recVar = (el, v, e) => { recVar(+el.dataset.i, +el.dataset.s); };
  HOME_ACTS.recStepDel = (el, v, e) => { recStepDel(+el.dataset.i, +el.dataset.s); };
  HOME_ACTS.recDel = (el, v, e) => { recDel(+el.dataset.i); };
  HOME_ACTS.recExport = (el, v, e) => { recExport(+el.dataset.i); };
  HOME_ACTS.recImport = (el, v, e) => { recImport(); };
  HOME_ACTS.recAbort = (el, v, e) => { recAbort(); };
  HOME_ACTS.cleanSynap = async (el, v, e) => { {
        const keys = Object.keys(localStorage).filter(k => k.startsWith('synap_'));
        if (!keys.length) { toast('정리할 그룹웨어 미리보기 캐시가 없습니다.'); return; }
        if (!(await cAct(el, '미리보기 캐시 지우기', `그룹웨어 문서 미리보기 캐시 ${keys.length}건을 이 브라우저에서 지울까요? (그룹웨어 원본 문서는 바뀌지 않으며, 다시 미리보기할 때 재로드됩니다)`, '지우기', true))) return;
        for (const k of keys) try { localStorage.removeItem(k); } catch {}
        toast(`문서 미리보기 캐시 ${keys.length}건을 정리했습니다.`);
        if ($('#overlay [aria-label="데이터 관리"]')) openDataCenter(); else if (S.view === 'settings') renderMain();
        return;
      }
  };
