// GW 비서 · events
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- events ----------
  let attachmentPreviewRequest = 0;
  // v1.64: 창 안에서 글을 끌어 고르다 바깥에서 손을 떼도 창이 닫히지 않게, 누르기 시작한 곳을 기억한다.
  let downInDialog = false;
  root.addEventListener('mousedown', e => { downInDialog = e.composedPath().some(n => n && n.dataset && n.dataset.stop); }, true);
  // 누르고 있는 동안에는 정책 동향의 다시 그리기를 미루고(core/views.js renderMain), 떼면 클릭이 처리된 뒤 밀린 것을 그린다.
  root.addEventListener('pointerdown', e => { if (e.button === 0) renderMain.press = Date.now(); }, true);
  // 단추 위의 스페이스도 떼는 순간 클릭이 되므로 똑같이 미룬다. 글을 쓰는 칸은 해당하지 않는다.
  root.addEventListener("keydown", e => { if (e.key === ' ' && !e.repeat && e.composedPath()[0].matches?.('button, summary, [type=checkbox], [type=radio]')) renderMain.press = Date.now(); }, true);
  const pressEnd = e => { if (e.type === 'keyup' && e.key !== ' ') return; renderMain.press = 0; if (renderMain.late) { clearTimeout(renderMain.late); renderMain.late = 0; setTimeout(renderMain, 50); } };
  ['pointerup', 'pointercancel', 'keyup'].forEach(n => document.addEventListener(n, pressEnd, typeof bootListenerOptions === 'function' ? bootListenerOptions(true) : true));
  // 창에 직접 입력한 흔적(검색·명령 입력창은 제외). 바깥을 눌러 닫을 때 입력하던 내용이 있으면 한 번 묻는다.
  root.addEventListener("input", e => {
    if (!e.isTrusted) return;
    const t = e.composedPath()[0], first = $('#overlay') && $('#overlay').firstElementChild;
    if (first && t && first.contains(t) && t.id !== 'palq' && t.id !== 'cmdPrompt' && t.type !== 'search') first.dataset.touched = '1';
  }, true);
  let ovDiscardBack = null; // [계속 입력]을 고르면 적던 칸으로 돌아간다
  function overlayDiscardAsk() {
    const first = $('#overlay') && $('#overlay').firstElementChild, dlg = first && first.querySelector('.dlg');
    if (!first || !dlg || first.dataset.touched !== '1' || dlg.querySelector('.pal, .cmd-console') || first.querySelector('.pal, .cmd-console')) return false;
    if (!dlg.querySelector('.ov-discard')) { ovDiscardBack = dlg.contains(root.activeElement) ? root.activeElement : null; dlg.insertAdjacentHTML('beforeend', '<div class="ov-discard" role="alert"><span>입력하던 내용이 있습니다. 닫으면 사라집니다.</span><button class="btn sm danger" data-act="ovDiscardYes">닫기</button><button class="btn sm" data-act="ovDiscardNo">계속 입력</button></div>'); const b = dlg.querySelector('[data-act="ovDiscardNo"]'); if (b) b.focus(); const bar = dlg.querySelector('.ov-discard'); if (bar && bar.scrollIntoView) bar.scrollIntoView({block: 'nearest'}); }
    return true;
  }
  // Esc: 처음이면 묻고, 묻는 중에 다시 누르면 [계속 입력]과 같다. 닫지 않았으면 true.
  function overlayEscAsk() {
    if ($('#overlay .ov-discard')) { overlayDiscardKeep(); return true; }
    return overlayDiscardAsk();
  }
  function overlayDiscardKeep() {
    $('#overlay .ov-discard')?.remove();
    const back = ovDiscardBack && ovDiscardBack.isConnected ? ovDiscardBack : $('#overlay .dlg input, #overlay .dlg textarea');
    ovDiscardBack = null; back?.focus();
  }
  root.addEventListener('click', async e => {
    const path = e.composedPath();
    const hasStop = path.some(n => n && n.dataset && n.dataset.stop);
    if (typeof downInDialog !== 'undefined') { const dragged = downInDialog && !hasStop; downInDialog = false; if (dragged && S.paletteOpen) return; }
    const actEl = path.find(n => n && n.dataset && n.dataset.act);
    const act = actEl ? actEl.dataset.act : '';
    const v = actEl ? actEl.dataset.v : '';

    if (AUTO.running && $('#recplay') && !hasStop) { e.preventDefault(); recAbort(); toast('재생 중지를 요청했습니다.'); return; }
    // 1. If any overlay, dropdown menu, modal, or modal is open, clicking outside it closes it IMMEDIATELY
    if ((S.menuOpen || S.paletteOpen || S.helpOpen) && !hasStop) {
      if (!['menuNew', 'menuBell', 'menuAcct', 'help', 'rowMenu', 'teamDeptPop', 'mailMove', 'favMenu'].includes(act) && !(S.menuOpen === 'mailMove' && act === 'natRun')) {
        if (S.paletteOpen && typeof overlayDiscardAsk === 'function' && overlayDiscardAsk()) return;
        closeOverlay();
      }
    }
    // v1.111.2: 처리 창(aria-modal)이 열리면 뒤 화면은 inert 라 클릭이 막힌다. 창 바깥 빈 배경을 누르면 창을 닫는다(입력 중이면 leavePane 이 묻는다).
    if (!actEl && e.button === 0 && path[0] === wcEl) {
      const pn = $('#pane');
      if (pn && !pn.hidden && !pn.inert && !S.focus && !S.menuOpen && !S.paletteOpen && !S.helpOpen && !$('#overlay .modal, #overlay .menu') && !$('#wc > .td-workspace')) { HOME_ACTS.closePane(pn, '', e); return; }
    }
    if (!actEl) return;
    if (act === 'view' && actEl.matches('a[href]')) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
    }
    if (typeof usageNote === 'function') { usageNote('act', act); setTimeout(usageViewCheck, 0); } // 이름과 횟수만 센다(core/usage.js)
    const el = actEl;
    if (el.classList && el.classList.contains('new-action') && act !== 'openCmd' && typeof quickUsed === 'function') quickUsed(el);
    if (act === 'closeOverlay' && hasStop && !actEl.closest('[data-stop]')) return;
    if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();
    switch (act) {
      case 'skipMain': (typeof favBoxOn === 'function' && favBoxOn() ? $('#favBox') : $('#main'))?.focus(); break;
      case 'refresh': refresh({announce: true}); break;
      case 'applyRefresh': applyPendingRefresh(); break;
      case 'relogin': if (!S.pane.dirty || confirm('처리 창에 입력 중인 내용이 있습니다. 그룹웨어를 새로 고치면 사라집니다. 계속할까요?')) location.reload(); break;
      case 'close': closeAsk(); break;
      case 'home': goHome(); break;
      case 'copyErrors': copyText((S.errors || []).map(x => `${new Date(x.at).toISOString()} ${x.where}: ${x.msg}`).join('\n')); break;
      case 'rowMenu': e.stopPropagation(); if (S.menuOpen === 'row:' + el.dataset.k) closeOverlay(); else { closeOverlay(); openMenu('row:' + el.dataset.k, el); } break;
    case 'openChangelog': openChangelog(); break;
      case 'view': closeOverlay(); if (v === 'mail') openUnreadMail(); else go(v); break;
      case 'help': toggleHelp(); break;
      case 'ovDiscardNo': overlayDiscardKeep(); break;
      case 'ovDiscardYes': closeOverlay(); break;
      case 'closeHelp': case 'closeOverlay': closeOverlay(); break;
      case 'menuNew': openMenu('new'); break;
      case 'openKpiReview': window.postMessage({bwyfgw: 'kpi-review-open', id: 'kpi-review'}, location.origin); break;
      case 'menuBell': if (S.menuOpen === 'bell') closeOverlay(); else { closeOverlay(); openMenu('bell', el); } break;
      case 'theme': toggleTheme(); toast(S.settings.theme === 'dark' ? '다크 모드' : '라이트 모드'); break;
      case 'palRun': palExec(palItems[Number(el.dataset.i)]); break;
      case 'srchRun': srchExec(srchItems[Number(el.dataset.i)]); break;
      case 'srchForget': srchForget(el.dataset.i); break;
      case 'area': S.filter.area = v; renderMain(); break;
      case 'showHidden': S.filter.showHidden = v === 'done' ? (S.filter.showHidden === 'done' ? false : 'done') : (S.filter.showHidden === true ? false : true); renderMain(); break;
      case 'menuAcct': if (S.menuOpen === 'acct') closeOverlay(); else { closeOverlay(); openMenu('acct', el); } break;
      case 'copy': copyText(v); break;
      case 'acctTheme': if (v === 'light' || v === 'dark') { if (S.settings.theme !== v) { S.settings.theme = v; saveLocal(); applyLook(); } acctSegSync(); } break;
      case 'acctFs': if (['s', 'm', 'l', 'xl'].includes(v)) { if (S.settings.fontSize !== v) { S.settings.fontSize = v; saveLocal(); applyLook(); } acctSegSync(); } break;
      case 'toastUndo': undo(); { const t = root.querySelector('.toast'); if (t?.querySelector('[data-keep]')) t.querySelector('[data-act="toastUndo"]')?.remove(); else t?.remove(); } break;
      case 'toastClose': root.querySelector('.toast')?.remove(); break;
      default: { const h = Object.hasOwn(HOME_ACTS, act) ? HOME_ACTS[act] : null; if (typeof h === 'function') return h(actEl, v, e); break; } // 영역 처리기(<영역>/actions.js 와 각 조각의 HOME_ACTS 등록). 자기 속성인 함수만 부르고, 비동기 처리기의 약속을 돌려준다
    }
  });
  const csvCols = [{label: '우선순위', value: x => PRI[x.priority]}, {label: '점수', key: 'score'}, {label: '영역', key: 'area'}, {label: '구분', key: 'kind'}, {label: '제목', key: 'title'}, {label: '내용', key: 'detail'}, {label: '기한', value: x => x.deadline ? x.deadline.date : ''}, {label: '일시', key: 'when'}];

  // IME-safe inputs: update only the list, never rebuild the input while typing.
  root.addEventListener('input', e => {
    const t = e.composedPath()[0];
    if ((/^auto(Name|Prompt|Time)$/.test(t.id || '') || t.name === 'autoDay') && typeof autoFormInput === 'function') autoFormInput(t);
    else if (t.id === 'setFind') settingsFind(t.value);
    else if (t.id === 'qfilter') { S.filter.q = t.value; if (!e.isComposing) refreshQueue(); }
    else if (t.id === 'dfIn') { dfState().filter.q = t.value; if (!e.isComposing) dfRefreshList(); }
    else if (t.id === 'polQ' && typeof polFilterInput === 'function') polFilterInput(t, !!e.isComposing);
    else if (t.id === 'polCustom' && typeof polCustomInput === 'function') polCustomInput(t);
    else if (t.classList && t.classList.contains('pol-memo') && typeof polMemoInput === 'function') polMemoInput(t);
    else if (t.id === 'polInsight' && typeof polInsightInput === 'function') polInsightInput(t);
    else if (t.id === 'gcalH' && typeof gcalHInput === 'function') gcalHInput(t, false);
    else if (t.id === 'gcalQ' && typeof gcalFindInput === 'function') gcalFindInput(t, !!e.isComposing);
    else if ((t.id === 'polAgeFrom' || t.id === 'polAgeTo') && typeof polAgeInput === 'function') polAgeInput(t);
    else if (t.id === 'bq') { S.budget.q = t.value; }
    else if (t.id === 'bAllFilter' && typeof bmFilterRows === 'function') { if (!e.isComposing) bmFilterRows(t.value); else BM.q = t.value; }
    else if (t.id === 'cduQ' && typeof cduInput === 'function') cduInput(t, !!e.isComposing);
    else if (t.id === 'etxQ' && typeof etxInput === 'function') etxInput(t, !!e.isComposing);
    else if ((t.id === 'tdQ' || /^tde/.test(t.id || '')) && typeof todoInput === 'function') todoInput(t, !!e.isComposing);
    else if (t.id === 'ledgerQuery') { S.budget.ledgerQuery = t.value; }
    else if (t.id === 'bPickFilter') { const q = t.value.trim().toLowerCase(); root.querySelectorAll('[data-budget-picker-row]').forEach(row => { row.hidden = !!q && !row.dataset.search.includes(q); }); }
    else if (t.id === 'peopleFilter') { PEOPLE.localFilter = t.value; if (!e.isComposing) peopleFilterRows(); }
    else if (t.id === 'peopleQuery') { PEOPLE.query = t.value; }
    else if (t.id === 'notificationsQuery') { NTF.query = t.value; }
    else if (t.id === 'sq') { S.search.kw = t.value; }
    else if (t.id === 'dfq') { dfState().kw = t.value; }
    else if (t.id === 'wkFrom' || t.id === 'wkTo') { if (typeof reportState === 'function') { const w = reportState(); w.range[t.id === 'wkFrom' ? 'from' : 'to'] = t.value; w.preset = ''; if (typeof reportStatus === 'function') reportStatus(w, w.busy ? w.note : ''); } }
    else if (t.id === 'rpManualIn') { if (typeof reportState === 'function') reportState().manualDraft = t.value; }
    else if (t.id === 'rpSearch') { if (!e.isComposing && typeof HOME_ACTS === 'object' && typeof HOME_ACTS.rpSearch === 'function') HOME_ACTS.rpSearch(t, t.value); }
    else if (t.id === 'weekly') { const shown = t.dataset.prev ?? t.defaultValue; if (S.weekly && S.weekly !== shown) store.set('weeklyRecovery', {at: Date.now(), text: S.weekly}); /* 다른 탭에서 바뀐 초안을 덮기 전에 보관 */ S.weekly = t.value; t.dataset.prev = t.value; if (typeof reportState === 'function') reportState().built = null; const saved = saveLocal(); const w = $('#wkSaved'); if (w) { w.dataset.error = String(!saved); const label = !saved ? '저장 실패 · 내용을 복사하세요' : t.value.trim() ? '이 브라우저에 저장됨' : '작성 전'; if (w.textContent !== label) w.textContent = label; } if (typeof reportEditorSync === 'function' && typeof reportState === 'function') reportEditorSync(reportState().range); }
    else if (t.id === 'deptPopQ' && typeof teamDeptPopFilter === 'function') { if (!e.isComposing) teamDeptPopFilter(t.value); }
    else if (t.id === 'setDeptQ' && typeof setDeptFilter === 'function') { if (!e.isComposing) setDeptFilter(t.value); }
    else if (t.id === 'palq') palRender(t.value);
  });
  root.addEventListener('compositionend', e => { const t = e.composedPath()[0]; if (t.id === 'deptPopQ' && typeof teamDeptPopFilter === 'function') { teamDeptPopFilter(t.value); return; } if (t.id === 'setDeptQ' && typeof setDeptFilter === 'function') { setDeptFilter(t.value); return; } if (t.id === 'polQ' && typeof polFilterInput === 'function') { polFilterInput(t, false); return; } if (t.id === 'gcalQ' && typeof gcalFindInput === 'function') { gcalFindInput(t, false); return; } if (t.id === 'peopleFilter') { PEOPLE.localFilter = t.value; peopleFilterRows(); return; } if (t.id === 'cduQ' && typeof cduInput === 'function') { cduInput(t, false); return; } if (t.id === 'etxQ' && typeof etxInput === 'function') { etxInput(t, false); return; } if (t.id === 'qfilter') { S.filter.q = t.value; refreshQueue(); } else if (t.id === 'dfIn') { dfState().filter.q = t.value; dfRefreshList(); } });
  root.addEventListener('change', e => {
    const t = e.composedPath()[0];
    if ((/^auto(Name|Prompt|Time)$/.test(t.id || '') || t.name === 'autoDay') && typeof autoFormInput === 'function') { autoFormInput(t); return; }
    if (t.id && t.id.startsWith('df') && dfChange(t)) return;
    if (t.id && /^(tde\w*|tdQ|tdQuickDue|tdSort|tdImpF|tdDoneSpan|bpTarget|bpClose)$/.test(t.id) && typeof todoChange === 'function') { todoChange(t); return; }
    if (t.classList && t.classList.contains('pol-sec-sel') && typeof polSecChange === 'function') { polSecChange(t); return; }
    if (t.id === 'gcalH' && typeof gcalHInput === 'function') { gcalHInput(t, true); return; }
    if (t.id === 'speriod') S.search.period = t.value;
    if ((t.id === 'bSel' || t.id === 'bAllSort' || (t.classList && t.classList.contains('bm-grp-sel'))) && typeof bmChange === 'function') { bmChange(t); return; }
    if (t.id === 'bproj' && t.value === '__custom') { S.budget.custom = true; renderMain(); }
    if (t.id === 'bproj' && t.value !== '__custom') { S.budget.custom = false; S.budget.mode = 'detail'; const [p, f] = t.value.split('|'); S.budget.project = p; S.budget.filter = f; loadBudget(); }
    if (t.id === 'bCatProj') { S.budget.mode = 'detail'; S.budget.project = t.value; S.budget.filter = ''; loadBudget(); }
    if (t.id === 'budgetChartSort' && ['executed', 'rate', 'balance', 'name'].includes(t.value)) { S.budget.chartSort = t.value; renderMain(); root.querySelector('#budgetChartSort')?.focus(); }
    if (t.id === 'resDate') resGo();
    if (/^resP(SD|ED|ST|ET)$/.test(t.id || '')) resPChange(t.id);
    if (t.id === 'payPlan') { payPlanChanged(); if (typeof payRowsFollowPlan === 'function') payRowsFollowPlan(); }
    if (t.id === 'resTitle') { resSyncForm(); const rs = resState(); if (rs.confirm) rs.rev++; } // 저장 중 새 입력은 이전 요청 완료로 지우지 않는다
    if (t.id === 'resStart' || t.id === 'resEnd' || t.id === 'resDesc') { const rs = resState(); if (t.id !== 'resDesc') rs.form.auto = false; resSyncForm(); if (rs.check) { rs.check = null; renderMain(); } else if (typeof resPaintStatus === 'function') resPaintStatus(); }
    if (t.id === 'setImportFile') settingsImport(t);
    if (t.id === 'gcalEmail' && typeof gcalEmailChanged === 'function') { gcalEmailChanged(t); return; }
    if (t.id === 'apQuery' && typeof apSearch === 'function') { apSearch(t.value); return; }
    if (t.classList && t.classList.contains('setc')) saveSettingField(t);
    if (t.dataset && t.dataset.b) saveBudgetRows();
    if (t.dataset && t.dataset.gsl) gsyncPick(t.dataset.gsl, t.value);
  });
  root.addEventListener('keydown', e => {
    const t = e.composedPath()[0];
    if (e.isComposing) return;
    if (e.key === 'Enter' && t.id === 'peopleQuery') { e.preventDefault(); PEOPLE.query = t.value; peopleSearch(); return; }
    if (e.key === 'Enter' && t.id === 'bq') { e.preventDefault(); S.budget.q = t.value; budgetQuery(); return; }
    if (e.key === 'Enter' && t.id === 'ledgerQuery') { e.preventDefault(); S.budget.ledgerQuery = t.value; S.budget.ledgerPage = 1; renderMain(); return; }
    if (e.key === 'Enter' && t.id === 'rpManualIn') { e.preventDefault(); if (typeof HOME_ACTS === 'object' && typeof HOME_ACTS.rpManualAdd === 'function') HOME_ACTS.rpManualAdd(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t.hasAttribute?.('data-budget-key')) { e.preventDefault(); t.click(); }
  });
  // v1.110.0 머리줄: 본문을 내리면 머리줄 아래에 옅은 그림자가 생겨 위계가 보인다(맨 위에서는 없음).
  root.addEventListener('scroll', e => { const m = e.target; if (!m || m.id !== 'main') return; const h = root.querySelector('header'), on = m.scrollTop > 4; if (h && h.classList.contains('scrolled') !== on) h.classList.toggle('scrolled', on); if (typeof sideFit === 'function') sideFit(); }, true);
  // Drag & drop: board columns and calendar dates.
  root.addEventListener('dragstart', e => { const n = e.composedPath().find(x => x && x.dataset && x.dataset.drag); if (n) { e.dataTransfer.setData('text/plain', n.dataset.drag); e.dataTransfer.effectAllowed = 'move'; } });
  root.addEventListener('dragover', e => { const z = e.composedPath().find(x => x && x.dataset && (x.dataset.drop || x.dataset.dropDate)); if (z) { e.preventDefault(); z.classList.add('drop'); } });
  root.addEventListener('dragleave', e => { const z = e.composedPath().find(x => x && x.dataset && (x.dataset.drop || x.dataset.dropDate)); if (z) z.classList.remove('drop'); });
  root.addEventListener('drop', e => {
    const z = e.composedPath().find(x => x && x.dataset && (x.dataset.drop || x.dataset.dropDate));
    if (!z) return;
    e.preventDefault(); z.classList.remove('drop');
    const id = e.dataTransfer.getData('text/plain');
    if (!id) return;
    if (z.dataset.drop && z.dataset.drop.startsWith('tdk:')) { if (typeof todoKanbanDrop === 'function') todoKanbanDrop(id, z.dataset.drop.slice(4)); }
    else if (z.dataset.drop) dropTo(id, z.dataset.drop);
    else if (z.dataset.dropDate && id.startsWith('todo:') && /^td\d+$/.test(id.slice(5)) && typeof todoSave === 'function') { const due = z.dataset.dropDate; delete S.plan[id]; todoSave(id.slice(5), {due}).then(r => toast(r.ok ? `기한을 ${due.slice(5)}로 바꿨습니다(그룹웨어 ToDo).` : r.text)); }
    else if (z.dataset.dropDate && id.startsWith('todo:')) { const t = S.todos.find(x => `todo:${x.id}` === id); if (t) { pushUndo('기한 변경'); t.due = z.dataset.dropDate; delete S.plan[id]; saveLocal(); renderMain(); toastUndo(`기한을 ${t.due.slice(5)}로 바꿨습니다.`); } }
  });

  let toastTimer = null;
  // v1.50: 실패·중단을 알리는 문구(R.toastKind)는 오래 남기고(10초, 닫기 버튼) 색을 달리하며 화면 읽기 프로그램에 바로 알린다.
  // 앱 확인창(confirmAct, 15번 조각)을 쓰되, 조각만 따로 돌 때는 브라우저 확인창으로 대신한다
  const cAct = (el, title, message, okLabel, danger) => (typeof confirmAct === 'function' ? confirmAct(el, title, message, okLabel, danger) : confirm(message));
  function toast(msg, withUndo = false) {
    let t = root.querySelector('.toast');
    if (!t) { t = document.createElement('div'); wcEl.append(t); }
    const keep = t.querySelector('[data-keep]'); // 남겨야 하는 단추는 다음 알림에도 이어 붙인다
    const err = !withUndo && typeof R === 'object' && R && typeof R.toastKind === 'function' && R.toastKind(msg) === 'error';
    t.className = err ? 'toast err' : 'toast';
    t.setAttribute('role', err ? 'alert' : 'status');
    t.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button data-act="toastUndo">되돌리기</button>' : err ? '<button data-act="toastClose" aria-label="알림 닫기">닫기</button>' : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), withUndo ? 9000 : err ? 12000 : 6000);
    if (keep) { t.append(keep); toastHold(); }
  }
  // 지금 알림을 저절로 사라지지 않게 하고 맨 끝에 닫기 단추를 하나 둔다.
  function toastHold() {
    const t = root.querySelector('.toast'); if (!t) return;
    clearTimeout(toastTimer);
    t.querySelector('[data-act="toastClose"]')?.remove();
    t.insertAdjacentHTML('beforeend', '<button data-act="toastClose" aria-label="알림 닫기">닫기</button>');
  }
  const toastUndo = msg => toast(msg, true);

