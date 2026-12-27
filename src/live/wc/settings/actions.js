// GW 비서 · 설정·자동화 영역의 화면 처리기 (v1.258: 보고 처리기는 wc/report/actions.js 로 분리).
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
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
