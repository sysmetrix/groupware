// GW 비서 · 반복 작업 기록기의 단추 처리기. 기록기와 함께 처음 쓸 때 받는 묶음에 있다(첫 누름은 본 번들의 자리표시가 묶음을 받은 뒤 여기로 넘긴다).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.openRec = (el, v, e) => { openRecorder(); };
  HOME_ACTS.recStart = (el, v, e) => { recStart(); };
  HOME_ACTS.recOpenStart = (el, v, e) => recOpenStart(el.dataset.url, el.dataset.title);
  HOME_ACTS.recPause = (el, v, e) => { recPause(); };
  HOME_ACTS.recDrop = (el, v, e) => { recDrop(); };
  HOME_ACTS.recStop = (el, v, e) => { recStop(); };
  HOME_ACTS.recSave = (el, v, e) => { recSave(); };
  HOME_ACTS.recDiscard = (el, v, e) => recDiscard();
  HOME_ACTS.recEdit = (el, v, e) => { recEdit(el.dataset.id); };
  HOME_ACTS.recStepDel = (el, v, e) => { recStepDel(+el.dataset.s); };
  HOME_ACTS.recStepBack = (el, v, e) => { recStepBack(); };
  HOME_ACTS.recDel = (el, v, e) => recDel(el.dataset.id);
  HOME_ACTS.recExport = (el, v, e) => { recExport(el.dataset.id); };
  HOME_ACTS.recImport = (el, v, e) => { recImport(); };
  HOME_ACTS.recImportText = (el, v, e) => { recImportDo(($('#recText') || {}).value); };
  HOME_ACTS.recPrep = (el, v, e) => { recPrep(el.dataset.id); };
  HOME_ACTS.recOpenHere = (el, v, e) => recOpenHere(el.dataset.id);
  HOME_ACTS.recMore = (el, v, e) => { recMore(el.dataset.id); };
  HOME_ACTS.recPlay = (el, v, e) => recPlay(el.dataset.id, el.dataset.mode);
  HOME_ACTS.recGo = (el, v, e) => { recGo(v, e); };
