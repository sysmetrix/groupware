// GW 비서 · 설정·보고서·자동화 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.recoverWeekly = async (el, v, e) => { const r = store.get('weeklyRecovery', null); if (r?.text?.trim() && await cAct(el, '이전 초안으로 바꾸기', '보관된 이전 초안으로 바꿀까요? 현재 초안도 복구본으로 보관합니다.', '바꾸기')) { const old = S.weekly; if (!store.set('weeklyRecovery', {at: Date.now(), text: old})) { toast('현재 초안을 보관할 수 없어 복구하지 않았습니다.'); return; } S.weekly = r.text; if (!saveLocal()) { S.weekly = old; store.set('weeklyRecovery', r); toast('저장하지 못해 복구하지 않았습니다.'); return; } renderMain(); toast('복구본을 불러왔습니다.'); } };
  HOME_ACTS.setExport = (el, v, e) => { settingsExport(); };
  HOME_ACTS.setJump = (el, v, e) => { settingsJump(v); };
  HOME_ACTS.extConnFold = (el, v, e) => { extConnFold(el); };
  HOME_ACTS.extConnNew = (el, v, e) => { extConnNew(); };
  HOME_ACTS.extConnEdit = (el, v, e) => { extConnEdit(v); };
  HOME_ACTS.extConnKind = (el, v, e) => { extConnKind(v); };
  HOME_ACTS.extConnCancel = (el, v, e) => { extConnCancel(); };
  HOME_ACTS.extConnSave = (el, v, e) => { extConnSave(); };
  HOME_ACTS.extConnDel = (el, v, e) => { extConnDel(v, el); };
  HOME_ACTS.extConnTest = (el, v, e) => { extConnTest(v); };
  HOME_ACTS.extConnAllow = (el, v, e) => { extConnAllow(v); };
  HOME_ACTS.extConnPubTab = (el, v, e) => { extConnPubTab(v); };
  HOME_ACTS.extConnShow = (el, v, e) => { extConnShow(v); };
  HOME_ACTS.extConnReload = (el, v, e) => { extConnLoad(); };
  HOME_ACTS.urgentAdd = (el, v, e) => { urgentWordAdd(); };
  HOME_ACTS.urgentDel = (el, v, e) => { urgentWordDel(Number(el.dataset.i)); };
  HOME_ACTS.notifyTest = (el, v, e) => { notifyTest(); };
  HOME_ACTS.setTitle = (el, v, e) => { settingsTitleClick(); };
  HOME_ACTS.setAdvClose = (el, v, e) => { settingsAdvSet(false); };
  HOME_ACTS.setDeptToggle = el => {
    const d = String((el && el.dataset && el.dataset.v) || '').trim();
    if (!d) return;
    const cur = typeof R.attTeamDeptScope === 'function' ? R.attTeamDeptScope(S.settings && S.settings.teamDeptScope).depts : [];
    setDeptPickApply(cur.includes(d) ? cur.filter(x => x !== d) : [...cur, d]);
  };
  HOME_ACTS.setDeptAll = () => { setDeptPickApply(typeof teamKnownDepts === 'function' ? teamKnownDepts() : []); };
  HOME_ACTS.setDeptClear = () => { setDeptPickApply([]); };
  // 다른 화면·창에서 설정의 한 구역을 바로 연다.
  HOME_ACTS.setOpen = (el, v, e) => { closeOverlay(); if (go('settings') !== false) settingsJump(v); };
  HOME_ACTS.setSecReset = (el, v, e) => { settingsSecDefaults(v); };
  HOME_ACTS.setImport = (el, v, e) => { const fi = $('#setImportFile'); if (fi) fi.click(); };
  HOME_ACTS.dlBrief = (el, v, e) => { download(`그룹웨어_브리핑_${today()}.html`, briefExportHtml(), 'text/html;charset=utf-8'); };
  HOME_ACTS.dlBriefHwpx = (el, v, e) => {
    try {
      const t = briefExportTable(), bytes = R.docExportHwpx(t), name = `그룹웨어_브리핑_${today()}.hwpx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/hwp+zip'}), name);
      toast(`한글(HWPX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('한글 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.dlBriefXlsx = (el, v, e) => {
    try {
      const t = briefExportTable(), bytes = R.docExportXlsx(t), name = `그룹웨어_브리핑_${today()}.xlsx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name);
      toast(`엑셀(XLSX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('엑셀 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.printBrief = (el, v, e) => { const w = window.open('', '_blank'); if (w) { w.document.write(briefExportHtml()); w.document.close(); setTimeout(() => w.print(), 400); } };
  HOME_ACTS.richBrief = (el, v, e) => { copyRich(briefHtml(), briefExportText()); };
  HOME_ACTS.mkWeekly = (el, v, e) => { makeWeekly(); };
  HOME_ACTS.wkPreset = (el, v, e) => { reportPreset(v); };
  HOME_ACTS.richWeekly = (el, v, e) => { if (!S.weekly.trim()) { toast('복사할 초안이 없습니다.'); return; } const text = weeklyExportText(); copyRich(weeklyHtml(text), text); };
  HOME_ACTS.dlWeekly = (el, v, e) => { if (S.weekly.trim()) download(`업무실적보고서_${today()}.txt`, weeklyExportText()); else toast('저장할 초안이 없습니다.'); };
  HOME_ACTS.dlWeeklyHtml = (el, v, e) => { if (S.weekly.trim()) download(`업무실적보고서_${today()}.html`, weeklyExportDocumentHtml(weeklyExportText()), 'text/html;charset=utf-8'); else toast('저장할 초안이 없습니다.'); };
  HOME_ACTS.dlWeeklyHwpx = (el, v, e) => {
    if (!S.weekly.trim()) { toast('저장할 초안이 없습니다.'); return; }
    try {
      const t = weeklyExportTable(), bytes = R.docExportHwpx(t), name = `업무실적보고서_${today()}.hwpx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/hwp+zip'}), name);
      toast(`한글(HWPX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('한글 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.dlWeeklyXlsx = (el, v, e) => {
    if (!S.weekly.trim()) { toast('저장할 초안이 없습니다.'); return; }
    try {
      const t = weeklyExportTable(), bytes = R.docExportXlsx(t), name = `업무실적보고서_${today()}.xlsx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name);
      toast(`엑셀(XLSX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('엑셀 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.budgetRowAdd = (el, v, e) => { budgetRowAdd(); };
  HOME_ACTS.budgetRowDel = (el, v, e) => { budgetRowDel(Number(el.dataset.i)); };
  HOME_ACTS.resetDone = (el, v, e) => { resetDoneMarks(); };
  HOME_ACTS.resetAll = async (el, v, e) => { {
        const owner = currentKey;
        if (!(await cAct(el, '내 자료 모두 지우기', '이 PC에 저장된 내 GW 비서 설정과 비서 대화 기록, 이 PC에만 있는 할 일, 숨기기·미루기 표시를 모두 지웁니다. 되돌릴 수 없습니다. 그룹웨어 원본과 다른 계정의 자료는 바뀌지 않습니다. 계속할까요?', '모두 지우기', true))) return;
        if (typeof autoChange !== 'function') { toast('동시 저장 방지 기능을 사용할 수 없어 삭제하지 않았습니다.'); return; }
        const result = await autoChange(owner, () => {
          const p = getPrefix(); for (const k of IDB_KEYS) store.del(k); try { sessionStorage.removeItem(aiSessKey()); } catch {} for (const k of LS.keys()) if (k.startsWith(p)) LS.del(k); for (const k of LS.keys()) if (k.startsWith('bwyfgw:wc:migrated:') && LS.get(k) === currentKey) LS.del('bwyfgw:wc:' + k.slice('bwyfgw:wc:migrated:'.length)); reloadUserState(); clearUserViews(); localBaseline = localValues(); schedule(); applyLook(); refresh();
          return {ok: true};
        });
        if (!result.ok) toast(result.text);
        return;
      }
  };
  // 뒤로·앞으로(NAV_AT, core/views.js): 설정 구역. 상세 구역은 단추로 열 때처럼 이번 방문 동안만 연다.
  if (typeof NAV_AT === 'object') NAV_AT.settings = {at: () => (settingsAdv() ? settingsPane : 'set-basic'), put: v => { settingsPane = v; if (v !== 'set-basic' && !settingsAdv()) settingsAdvOnce = currentKey; }};
