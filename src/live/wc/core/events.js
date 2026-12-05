// GW 비서 · events
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- events ----------
  let attachmentPreviewRequest = 0;
  // v1.64: 창 안에서 글을 끌어 고르다 바깥에서 손을 떼도 창이 닫히지 않게, 누르기 시작한 곳을 기억한다.
  let downInDialog = false;
  root.addEventListener('mousedown', e => { downInDialog = e.composedPath().some(n => n && n.dataset && n.dataset.stop); }, true);
  // 창에 직접 입력한 흔적(검색·명령 입력창은 제외). 바깥을 눌러 닫을 때 입력하던 내용이 있으면 한 번 묻는다.
  root.addEventListener("input", e => {
    if (!e.isTrusted) return;
    const t = e.composedPath()[0], first = $('#overlay') && $('#overlay').firstElementChild;
    if (first && t && first.contains(t) && t.id !== 'palq' && t.id !== 'cmdPrompt' && t.type !== 'search') first.dataset.touched = '1';
  }, true);
  function overlayDiscardAsk() {
    const first = $('#overlay') && $('#overlay').firstElementChild, dlg = first && first.querySelector('.dlg');
    if (!first || !dlg || first.dataset.touched !== '1' || dlg.querySelector('.pal, .cmd-console') || first.querySelector('.pal, .cmd-console')) return false;
    if (!dlg.querySelector('.ov-discard')) { dlg.insertAdjacentHTML('beforeend', '<div class="ov-discard" role="alert"><span>입력하던 내용이 있습니다. 닫으면 사라집니다.</span><button class="btn sm danger" data-act="ovDiscardYes">닫기</button><button class="btn sm" data-act="ovDiscardNo">계속 입력</button></div>'); const b = dlg.querySelector('[data-act="ovDiscardNo"]'); if (b) b.focus(); const bar = dlg.querySelector('.ov-discard'); if (bar && bar.scrollIntoView) bar.scrollIntoView({block: 'nearest'}); }
    return true;
  }
  root.addEventListener('click', async e => {
    const path = e.composedPath();
    const hasStop = path.some(n => n && n.dataset && n.dataset.stop);
    if (typeof downInDialog !== 'undefined') { const dragged = downInDialog && !hasStop; downInDialog = false; if (dragged && S.paletteOpen) return; }
    const actEl = path.find(n => n && n.dataset && n.dataset.act);
    const act = actEl ? actEl.dataset.act : '';
    const v = actEl ? actEl.dataset.v : '';

    if (AUTO.running && $('#recplay') && !hasStop) { recAbort(); toast('재생 중지를 요청했습니다.'); return; }
    // 1. If any overlay, dropdown menu, modal, or coachmark is open, clicking outside it closes it IMMEDIATELY
    if ((S.menuOpen || S.paletteOpen || S.helpOpen || S.coach) && !hasStop) {
      if (!['menuNew', 'menuBell', 'menuView', 'help', 'openPalette', 'rowMenu'].includes(act)) {
        if (S.paletteOpen && typeof overlayDiscardAsk === 'function' && overlayDiscardAsk()) return;
        closeOverlay();
      }
    }
    if (!actEl) return;
    if (act === 'view' && actEl.matches('a[href]')) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
    }
    if (typeof usageNote === 'function') { usageNote('act', act); setTimeout(usageViewCheck, 0); } // 이름과 횟수만 센다(core/usage.js)
    const el = actEl;
    if (act === 'closeOverlay' && hasStop && !actEl.closest('[data-stop]')) return;
    if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();
    switch (act) {
      case 'skipMain': $('#main')?.focus(); break;
      case 'refresh': refresh({announce: true}); break;
      case 'applyRefresh': applyPendingRefresh(); break;
      case 'relogin': if (!S.pane.dirty || confirm('처리 창에 입력 중인 내용이 있습니다. 그룹웨어를 새로 고치면 사라집니다. 계속할까요?')) location.reload(); break;
      case 'close': if (leavePane()) close(); break;
      case 'home': goHome(); break;
      case 'apOpen': { e.stopPropagation(); const d = findDoc(el.dataset.kind, el.dataset.id) || (S.apMore[el.dataset.kind] || []).find(x => x.docId === el.dataset.id); if (!d || !leavePane()) break; S.sel = {type: 'doc', kind: el.dataset.kind, docId: d.docId}; S.pane.url = ''; renderMain(); if (openUrl(d.url, {title: d.title, unread: d.unread}) && el.dataset.kind === 'myReceipt') prepareMyReceipt(S.pane.url, d.docId); break; }
      case 'copyErrors': copyText((S.errors || []).map(x => `${new Date(x.at).toISOString()} ${x.where}: ${x.msg}`).join('\n')); break;
      case 'setTodayTab': S.todayTab = v; S.filter.level = 'all'; renderMain(); break;
      case 'stateFilter': S.filter.level = S.filter.level === v || v === 'all' ? 'all' : v; renderMain(); break;
      case 'rowMenu': e.stopPropagation(); if (S.menuOpen === 'row:' + el.dataset.k) closeOverlay(); else { closeOverlay(); openMenu('row:' + el.dataset.k, el); } break;
      case 'markDone': e.stopPropagation(); markDoneKeys([el.dataset.k]); break;
      case 'coach': startCoach(); break;
      case 'coachNext': coachNext(); break;
      case 'coachEnd': endCoach(); break;
      case 'openCmd': openCommandConsole(); break;
      case 'openChatHome': closeOverlay(); if (go('home')) setTimeout(chatFocusInput, 80); break;
      case 'openHistory': openActionHistory(); break;
      case 'submitCmd': { const q = ($('#cmdPrompt') || {}).value; executeCommandWorkflow(q); break; }
      case 'runPreset': { const pr = COMMAND_PRESETS.find(x => x.id === el.dataset.id); if (pr) executeCommandWorkflow(pr.query); break; }
      case 'recoverWeekly': { const r = store.get('weeklyRecovery', null); if (r?.text?.trim() && await cAct(el, '이전 초안으로 바꾸기', '보관된 이전 초안으로 바꿀까요? 현재 초안도 복구본으로 보관합니다.', '바꾸기')) { const old = S.weekly; if (!store.set('weeklyRecovery', {at: Date.now(), text: old})) { toast('현재 초안을 보관할 수 없어 복구하지 않았습니다.'); break; } S.weekly = r.text; if (!saveLocal()) { S.weekly = old; store.set('weeklyRecovery', r); toast('저장하지 못해 복구하지 않았습니다.'); break; } renderMain(); toast('복구본을 불러왔습니다.'); } break; }
      case 'clearHistory': if (await cAct(el, '작업 기록 지우기', '자동 작업 감사 기록을 모두 지울까요? 되돌릴 수 없습니다.', '지우기', true)) { store.del('actionHistory'); logActionRecord({command: '작업 내역 초기화', type: '관리', summary: '사용자가 이전 감사 기록을 삭제했습니다.', status: 'cleared', verified: true}); openActionHistory(); toast('이전 기록을 지우고 초기화 이력을 남겼습니다.'); } break;
      case 'mailToDraft': mailToDraft(el.dataset.uid); break;
      case 'quickDraft': {
        if (el.dataset.t === 'result' && !el.dataset.custom) {
          openResultPlanPicker();
        } else {
          autoStartDraft(el.dataset.t);
        }
        break;
      }
      case 'openPay': S.expSelectedCard = null; openPaymentHub(); break;
    case 'openChangelog': openChangelog(); break;
    case 'goResource': closeOverlay(); go('resource'); break;
    case 'gcalMode': { gcalCfg().mode = v; saveLocal(); renderMain(); break; }
    case 'gcalSave': gcalSave(); break;
    case 'gcalCancel': S.gcalEdit = false; renderMain(); break;
    case 'gcalEdit': S.gcalEdit = true; renderMain(); break;
    case 'gcalNew': gcalOpenTab('https://calendar.google.com/calendar/u/0/r/eventedit'); break;
    case 'gcalOpen': gcalOpenTab('https://calendar.google.com/calendar/u/0/r/' + ({MONTH: 'month', AGENDA: 'agenda'}[gcalCfg().mode] || 'week')); break;
    case 'resSel': resSel(el.dataset.v); break;
    case 'resDay': resDay(el.dataset.v); break;
    case 'resFree': resFree(el.dataset.s, el.dataset.e); break;
    case 'resBook': resBook(e); break;
    case 'resDur': resDur(el.dataset.v); break;
        case 'resPDur': resPDur(el.dataset.v); break;
    case 'resReload': resReload(); break;
    case 'resHistory': resHistory(); break;
    case 'resMineMore': resMineMore(); break;
    case 'openAi': openAi(); break;
    case 'aiSetup': aiSetup(); break;
    case 'aiSaveKey': aiSaveKey(); break;
    case 'aiAsk': aiAsk(el.dataset.q || ''); break;
    case 'aiForget': aiForget(); break;
    case 'aiClose': aiClose(); break;
    case 'expOpen': expOpen(el.dataset.id); break;
    case 'expAdd': expAdd(el.dataset.kind); break;
    case 'expDel': expDel(el.dataset.kind, +el.dataset.i); break;
    case 'expImportCard': expImportCard(+el.dataset.i); break;
    case 'expImportEtax': expImportEtax(+el.dataset.i); break;
    case 'expLoadEvidence': expLoadEvidence(el.dataset.kind); break;
    case 'expCheck': expCheck(); break;
    case 'expGo': expGo(); break;
    case 'expClose': expClose(); break;
    case 'expBarClear': S.expBar = null; renderPane(); toast('지출 값 복사 막대를 지웠습니다.'); break;
    case 'payHubRefresh': openPaymentHub(true, S.expSelectedCard); break;
    case 'openData': openDataCenter(); break;
      case 'setExport': settingsExport(); break;
      case 'setJump': settingsJump(v); break;
      case 'urgentAdd': urgentWordAdd(); break;
      case 'urgentDel': urgentWordDel(Number(el.dataset.i)); break;
      case 'notifyTest': notifyTest(); break;
      case 'settingsDefaults': settingsDefaults(); break;
      case 'setSecReset': settingsSecDefaults(v); break;
      case 'setImport': { const fi = $('#setImportFile'); if (fi) fi.click(); break; }
    case 'openDiag': openDiag(); break;
    case 'govDel': govDel(el.dataset.k); break;
    case 'govExportAudit': govExportAudit(); break;
    case 'govCopyDiag': copyText(diagText(diagChecks())); toast('진단 보고서를 복사했습니다.'); break;
    case 'govUpdate': govUpdate(); break;
    case 'updateNow': updateNow(); break;
    case 'govAck': govAck(); break;
    case 'payPickBase': payForm(el.dataset.id); break;
    case 'payRun': payRun(); break;
    case 'goodsPickPlan': goodsPickPlan(); break;
    case 'goodsRun': goodsRun(el.dataset.id); break;
    case 'openRec': openRecorder(); break;
    case 'recStart': recStart(); break;
    case 'recSavePending': savePendingRecording(); break;
    case 'recStop': recStop(); break;
    case 'recPlay': recPlay(+el.dataset.i, el.dataset.mode); break;
    case 'recDetail': recDetail(+el.dataset.i); break;
    case 'recVar': recVar(+el.dataset.i, +el.dataset.s); break;
    case 'recStepDel': recStepDel(+el.dataset.i, +el.dataset.s); break;
    case 'recDel': recDel(+el.dataset.i); break;
    case 'recExport': recExport(+el.dataset.i); break;
    case 'recImport': recImport(); break;
    case 'recAbort': recAbort(); break;
    case 'selectPlanForResult': { startResultFromPlan(el.dataset.id); break; }
      case 'quickAtt': quickAttendanceApplication(el.dataset.t); break;
      case 'autoFillMail': autoFillMail(v); break;
      case 'autoFillAtt': autoFillAtt(); break;
      case 'paneOpenMain': {
        const x = selectedAction();
        if (x) openItem(x);
        else if (S.sel && S.sel.type === 'mail') {
          const m = findMail(S.sel.box, S.sel.uid);
          if (m) openItem({ type: 'mail', ref: { box: m.box, uid: m.uid }, title: m.subject, url: S.a?.mail?.url });
        } else {
          const info = paneInfo();
          if (info.url) openUrl(info.url, {title: info.title});
        }
        break;
      }
      case 'mailOpenItem': {
        const m = findMail(el.dataset.box, el.dataset.uid);
        if (m) openItem({ type: 'mail', ref: { box: m.box, uid: m.uid }, title: m.subject, url: S.a?.mail?.url });
        break;
      }
      case 'pvFile': { const c = S.mailDet && S.mailDet[el.dataset.uid]; const f = c && c.files[Number(el.dataset.i)]; if (!f || el.disabled) break; const source = {sel: S.sel, url: S.pane.url}; const request = ++attachmentPreviewRequest; const current = () => request === attachmentPreviewRequest && S.sel === source.sel && S.pane.url === source.url; el.disabled = true; try { const u = await GW.mailAttachmentPreview({uid: el.dataset.uid, sn: f.sn, account: c.account}); if (current()) enterAttachmentPreview(u); } catch (err) { if (current()) toast('미리보기를 열지 못했습니다: ' + err.message); } finally { el.disabled = false; } break; }
      case 'returnAttachmentPreview': returnFromAttachmentPreview(); break;
      case 'returnOriginalScreen': returnFromOriginalScreen(); break;
      case 'dlFile': downloadMailFile(el.dataset.uid, Number(el.dataset.i), el); break;
      case 'dlAll': { const c = S.mailDet[el.dataset.uid]; el.disabled = true; let ok = 0; for (let i = 0; i < c.files.length; i++) { if (await downloadMailFile(el.dataset.uid, i, root.querySelector('[data-act="dlFile"][data-uid="' + CSS.escape(el.dataset.uid) + '"][data-i="' + i + '"]'))) ok++; } el.disabled = false; toast('첨부 ' + ok + '/' + c.files.length + '개를 받았습니다. 브라우저 다운로드 폴더를 확인하세요.'); break; }
      case 'docPreviewRetry': { if (S.pane.preview) previewCache.delete(S.pane.preview.key); S.pane.preview = null; renderPane(); break; }
      case 'mailDetailRetry': { const m = findMail(el.dataset.box, el.dataset.uid); if (m) { delete S.mailDet[m.uid]; loadMailDetail(m); renderPane(); } break; }
      case 'rmSnooze': snooze([el.dataset.k]); closeOverlay(); break;
      case 'rmTodo': { const x = S.a.actions.find(a => a.key === el.dataset.k); closeOverlay(); if (x) addTodo(x.title, x.deadline && x.deadline.date || '', x.kind, x.url, x.key); break; }
      case 'rmHide': hide([el.dataset.k]); closeOverlay(); break;
      case 'rmMute': openMenu('mute:' + el.dataset.k); break;
      case 'rmMine': openMenu('mine:' + el.dataset.k); break;
      case 'rmWindow': { const x = S.a.actions.find(a => a.key === el.dataset.k); closeOverlay(); if (x) openWindow(x.url, x); break; }
      case 'relAdd': {
        if (el.dataset.l === 'mine' && el.dataset.t === 'kind' && ['deptWaiting', 'distWaiting', 'sendWaiting'].includes(el.dataset.v)) { const ro = S.settings.roles = {...(S.settings.roles || {})}; ro[{deptWaiting: 'deptReceiver', distWaiting: 'distributor', sendWaiting: 'sender'}[el.dataset.v]] = true; saveLocal(); reanalyze(); closeOverlay(); render(); toast('설정의 “문서 처리 담당”에 반영했습니다.'); break; }
        addRule(el.dataset.l, el.dataset.t, el.dataset.v, el.dataset.label);
        toast(el.dataset.l === 'mute' ? '목록에서 뺐습니다. Ctrl+Z 또는 설정에서 되돌릴 수 있습니다.' : '내 처리할 일로 옮겼습니다.');
        break;
      }
      case 'delRule': { const r = rel(); r[el.dataset.l].splice(Number(el.dataset.i), 1); saveLocal(); if (S.raw) reanalyze(); render(); break; }
      case 'mailDetail': { const m = findMail(el.dataset.box, el.dataset.uid); if (m) loadMailDetail(m, true); break; }
      case 'searchExample': S.search.kw = el.dataset.v; runSearch(); break;
      case 'view': closeOverlay(); if (v === 'mail') openUnreadMail(); else go(v); break;
      case 'toggleApprovalNav': approvalNavOpen = !approvalNavOpen; renderNav(); break;
      case 'help': toggleHelp(); break;
      case 'ovDiscardNo': { const b = el.closest('.ov-discard'); if (b) b.remove(); const first = $('#overlay') && $('#overlay').firstElementChild; if (first) first.dataset.touched = '1'; ($('#overlay .dlg input, #overlay .dlg textarea') || {focus() {}}).focus(); break; }
      case 'ovDiscardYes': closeOverlay(); break;
      case 'closeHelp': case 'closeOverlay': closeOverlay(); break;
      case 'menuNew': openMenu('new'); break;
      case 'menuBell': if (S.menuOpen === 'bell') closeOverlay(); else { closeOverlay(); openMenu('bell', el); } break;
      case 'bellOpen': { const i = Number(el.dataset.i); closeOverlay(); openNotification(i); break; }
      case 'bellAll': closeOverlay(); if (go('notifications')) { NTF.filter = el.dataset.v === 'unread' ? 'unread' : 'all'; NTF.page = 1; loadNotifications(); } break;
      case 'bellRefresh': ntfPopRefresh(true); break;
      case 'notificationsLoad': loadNotifications(); break;
      case 'notificationsFilter': NTF.filter = v; NTF.page = 1; renderMain(); break;
      case 'notificationsType': NTF.type = v; NTF.page = 1; renderMain(); break;
      case 'notificationsPage': notificationsPage(v); break;
      case 'notificationsSearch': notificationsSearch(); break;
      case 'notificationOpen': openNotification(Number(el.dataset.i)); break;
      case 'peopleSearch': peopleSearch(); break;
      case 'peopleTree': peopleLoadTree(); break;
      case 'peopleDept': peopleDept(v); break;
      case 'personMail': personMail(Number(el.dataset.i)); break;
      case 'nativeNotifications': {
        const target = document.querySelector('#intergratedNotificationBtn .btn.alert');
        if (!target) { toast('그룹웨어 메뉴를 찾을 수 없습니다. 그룹웨어 상단에서 직접 열어 주세요.'); break; }
        if (!leavePane()) break;
        closeOverlay(); close(); target.click(); break;
      }
      case 'fsUp': fontStep(1); if (S.menuOpen === 'view') { S.menuOpen = ''; openMenu('view'); } break;
      case 'fsDown': fontStep(-1); if (S.menuOpen === 'view') { S.menuOpen = ''; openMenu('view'); } break;
      case 'theme': toggleTheme(); toast(S.settings.theme === 'dark' ? '다크 모드' : '라이트 모드'); if (S.menuOpen === 'view') { S.menuOpen = ''; openMenu('view'); } break;
      case 'openPalette': closeOverlay(); openPalette(''); break;
      case 'palRun': palExec(palItems[Number(el.dataset.i)]); break;
      case 'goApproval': if (go('approval') && v) { S.apTab = v; S.apTabPinned = true; renderMain(); } break;
      case 'goBudgetCode': { const b = S.budget, pj = el.dataset.p || ''; b.mode = 'detail'; if (S.view !== 'budget' && !S.focus && !leavePane()) break; if (pj && pj !== b.project) { b.seq++; b.busy = false; b.project = pj; b.filter = ''; b.table = null; b.full = null; } if (v && !(b.table && !b.table.error && !b.busy && (!pj || b.table.project === pj))) b.pendingLedger = v; if (!go('budget')) break; if (v && b.table && !b.table.error && !b.busy && (!pj || b.table.project === pj)) { b.pendingLedger = ''; loadLedger(v); } else renderMain(); break; }
      case 'goAttendanceDay': if (!go('attendance')) break; S.att.day = v; if (S.att.month !== v.slice(0, 6)) { S.att.rows = null; S.att.month = v.slice(0, 6); loadAttendance(v.slice(0, 6)); } else renderMain(); break;
      case 'selDeadline': if (el.dataset.k && S.a.actions.some(x => x.key === el.dataset.k)) { if (go('today')) selectAction(el.dataset.k); } else { S.search.kw = relatedQ(el.dataset.title); runSearch(['doc', 'mail', 'board', 'file']); } break;
      case 'area': S.filter.area = v; renderMain(); break;
      case 'showHidden': S.filter.showHidden = !S.filter.showHidden; renderMain(); break;
      case 'multi': {
        e.stopPropagation();
        const k = el.dataset.k;
        if (e.shiftKey && S.lastClickKey) { const q = todayQueue().map(x => x.key); const a = q.indexOf(S.lastClickKey), b = q.indexOf(k); if (a >= 0 && b >= 0) for (const kk of q.slice(Math.min(a, b), Math.max(a, b) + 1)) S.multi.add(kk); }
        else if (S.multi.has(k)) S.multi.delete(k); else S.multi.add(k);
        S.lastClickKey = k; refreshQueue(); return;
      }
      case 'selAction': if (path.some(n => n && n.tagName === 'INPUT')) return; selectAction(el.dataset.k); break;
      case 'boardMove': boardMove(el.dataset.k); break;
      case 'boardMoveTo': closeOverlay(); dropTo(el.dataset.k, v); break;
      case 'batchHide': hide([...S.multi]); break;
      case 'batchSnooze': snooze([...S.multi]); break;
      case 'batchTodo': if (typeof todoGwOk === 'function' && todoGwOk() && typeof todoAddFrom === 'function') { const keys = [...S.multi]; S.multi.clear(); (async () => { let ok = 0; for (const k of keys) { const x = S.a.actions.find(a => a.key === k); if (!x) continue; const r = await todoAddFrom({title: x.title, due: x.deadline && x.deadline.date || '', source: x.kind, url: x.url, key: k, link: {t: x.type === 'mail' ? 'mail' : 'doc', k, ti: String(x.title || '').slice(0, 80), u: x.url || undefined}}); if (r.ok) { ok++; S.plan[k] = S.plan[k] || 'today'; } } saveLocal(); refreshQueue(); toast(`${ok}건을 그룹웨어 ToDo에 넣었습니다${ok < keys.length ? ` (${keys.length - ok}건 실패)` : ''}.`); })(); break; } else { const keys = [...S.multi]; pushUndo(`${keys.length}건 할 일로`); for (const k of keys) { const x = S.a.actions.find(a => a.key === k); if (x) { if (!S.todos.some(t => t.key === k && t.status !== 'done')) S.todos.unshift({id: uid(), title: x.title, due: x.deadline && x.deadline.date || '', status: 'todo', source: x.kind, url: x.url, key: k, at: Date.now()}); S.plan[k] = S.plan[k] || 'today'; } } S.multi.clear(); saveLocal(); refreshQueue(); toastUndo(`${keys.length}건을 할 일에 넣었습니다.`); break; }
      case 'batchCsv': { const rows = S.a.actions.filter(x => S.multi.has(x.key)); download(`선택항목_${today()}.csv`, R.toCsv(rows, csvCols), 'text/csv;charset=utf-8'); break; }
      case 'batchFocus': startFocus([...S.multi]); S.multi.clear(); break;
      case 'batchClear': S.multi.clear(); refreshQueue(); break;
      case 'focusStart': startFocus(); break;
      case 'focusList': { const l = S.a.approval.lists[S.apTab]; const ks = [...((l && l.docs) || []), ...(S.apMore[S.apTab] || [])].map(d => `doc:${S.apTab}:${d.docId}`).filter(k => S.a.actions.some(a => a.key === k)); if (!ks.length) { toast('이 목록의 문서는 처리할 일로 분류되지 않았습니다. 행의 버튼으로 하나씩 여세요.'); break; } startFocus(ks); break; }
      case 'focusNext': focusNext(true); break;
      case 'focusSkip': if (S.focus && !S.focus.busy && leavePane()) { S.focus.results[S.focus.keys[S.focus.i]] = 'skip'; if (S.focus.i >= S.focus.keys.length - 1) finishFocus(); else { S.focus.i++; focusOpen(); } } break;
      case 'focusOpenGate': if (S.focus) { const x = S.a.actions.find(a => a.key === S.focus.keys[S.focus.i]); S.focus.gate = false; if (x) { S.pane.url = x.url; renderPane(); } } break;
      case 'menuView': openMenu('view'); break;
      case 'focusPrev': focusPrev(); break;
      case 'focusStop': stopFocus(); break;
      case 'apTab': S.apTab = v; S.apTabPinned = true; renderMain(); break;
      case 'apMore': await loadApprovalMore(); break;
      case 'selDoc': if (!leavePane()) break; S.sel = {type: 'doc', kind: el.dataset.kind, docId: el.dataset.id}; S.pane.url = ''; S.pane.extract = null; S.pane.preview = null; renderMain(); renderPane(); break;
      case 'reloadRouting': toast('배부·접수 이력을 읽는 중…'); await loadRouting(true); render(); break;
      case 'mailFilter': S.mailFilter = v; S.mailFilterAuto = false; renderMain(); break;
      case 'selMail': if (!leavePane()) break; S.sel = {type: 'mail', box: el.dataset.box, uid: el.dataset.uid}; S.pane.url = ''; renderMain(); renderPane(); break;
      case 'selMailSearch': { if (!leavePane()) break; const it = (S.mailSearch.res && S.mailSearch.res.groups.mail.items || []).find(x => x.uid === el.dataset.uid); if (it) { S.sel = {type: 'search', item: it}; S.pane.url = ''; renderPane(); } break; }
      case 'clearMailSearch': S.mailSearch = {kw: '', res: null}; renderMain(); break;
      case 'stype': S.search.types = S.search.types.includes(v) ? S.search.types.filter(t => t !== v) : [...S.search.types, v]; renderMain(); break;
      case 'doSearch': searchFromInputs(); break;
      case 'searchMore': searchMore(el.dataset.t); break;
      case 'selSearch': { if (!leavePane()) break; const g = S.search.res && S.search.res.groups[el.dataset.t]; const it = g && g.items.find(x => (x.docId || x.uid || x.id || x.fileId) === el.dataset.id); if (it) { S.sel = {type: 'search', item: it}; S.pane.url = ''; S.pane.extract = null; renderMain(); renderPane(); } break; }
      case 'related': S.search.kw = el.dataset.q; runSearch(['doc', 'board', 'mail', 'file']); break;
      case 'paneCaseFlow': loadCaseFlow(el.dataset.q || ''); break;
      case 'openUrl': closeOverlay(); openUrl(el.dataset.url, {title: el.dataset.title || el.textContent.trim(), unread: (el.dataset.unread ?? '') === '1', what: el.dataset.what || '문서'}); break;
      case 'copy': copyText(v); break;
      case 'paneExpand': S.pane.expanded = !S.pane.expanded; renderPane(); break;
      case 'closePane': if (S.focus) { stopFocus(); break; } if (!leavePane()) break; S.pane.dirty = false; S.sel = null; S.pane.url = ''; S.pane.expanded = false; render(); break;
      case 'todoFromSel': { const t = selInfo(); const x = selectedAction(); addTodo(t.title, x && x.deadline && x.deadline.date || '', x ? x.kind : 'GW 비서 항목', t.url, x ? x.key : ''); break; }
      case 'todoFromExtract': { const nx = S.pane.extract && R.nextDeadline(S.pane.extract.deadlines); const t = selInfo(); if (nx) addTodo(t.title, nx.date, '원문 기한 자동 추출', t.url); break; }
      case 'boardCard': { const k = el.dataset.k; if (path.some(n => n && n.tagName === 'BUTTON')) break; if (k.startsWith('todo:') && /^td\d+$/.test(k.slice(5)) && typeof todoOpen === 'function') { todoOpen(k.slice(5)); break; } if (k.startsWith('todo:')) { const t = S.todos.find(x => `todo:${x.id}` === k); if (t && t.url) { S.sel = {type: 'frame', title: t.title, url: t.url}; openUrl(t.url, {title: t.title}); } } else { if (go('today')) selectAction(k); } break; }
      case 'addTodo': addTodoFromInput(); break;
      case 'todoDel': { if (/^td\d+$/.test(el.dataset.id || '') && HOME_ACTS.tdDel) { HOME_ACTS.tdDel(el); break; } const t = S.todos.find(x => x.id === el.dataset.id); if (!t) break; pushUndo('할 일 삭제'); S.todos = S.todos.filter(x => x.id !== t.id); delete S.plan[`todo:${t.id}`]; saveLocal(); renderMain(); renderNav(); toastUndo(`"${t.title.slice(0, 20)}" 할 일을 지웠습니다.`); break; }
      case 'todoEdit': { if (/^td\d+$/.test(el.dataset.id || '') && typeof todoOpen === 'function') { todoOpen(el.dataset.id); break; } const t = S.todos.find(x => x.id === el.dataset.id); if (!t) break; (async () => { let values = [t.title, t.due || '']; while (true) { const v = await askForm({title: '할 일 고치기', fields: [{label: '할 일 내용', value: values[0]}, {label: '기한 (예: 11/20 또는 2026-11-20, 비우면 없음)', value: values[1]}]}); if (!v || !v[0]) return; const cur = S.todos.find(x => x.id === t.id); if (!cur) { toast('다른 탭에서 지워진 할 일입니다.'); return; } const due = parseDue(v[1]); if (due === null) { toast(dueError); values = v; continue; } pushUndo('할 일 수정'); cur.title = v[0]; cur.due = due; saveLocal(); renderMain(); renderNav(); toastUndo('할 일을 고쳤습니다.'); return; } })(); break; }
      case 'calLayer': { const cf = teamCfg(); cf.layers[el.dataset.v] = !cf.layers[el.dataset.v]; renderMain(); break; }
    case 'calDept': teamCfg().dept = el.dataset.v; renderMain(); break;
    case 'calOpts': S.cal.opts = !S.cal.opts; renderMain(); break;
    case 'calMine': { const cf = teamCfg(); cf.mine = !cf.mine; renderMain(); break; }
    case 'calDay': { const cf = teamCfg(), d8 = el.dataset.v || ''; cf.day = d8 === cf.day ? '' : d8; if (cf.day) { const n = new Date(); S.cal.offset = (Number(d8.slice(0, 4)) - n.getFullYear()) * 12 + Number(d8.slice(4, 6)) - 1 - n.getMonth(); } renderMain(); if (cf.day) { const p = $('.cal-day'); if (p && p.scrollIntoView) p.scrollIntoView({block: 'nearest'}); } break; }
    case 'calTeamReload': delete (S.team || {})[monthKey()]; renderMain(); break;
    case 'calPrev': S.cal.offset--; teamCfg().day = ''; renderMain(); break;
      case 'calNext': S.cal.offset++; teamCfg().day = ''; renderMain(); break;
      case 'calToday': S.cal.offset = 0; teamCfg().day = today().replace(/-/g, ''); renderMain(); break;
      case 'calItem': if (el.dataset.k && S.a.actions.some(x => x.key === el.dataset.k)) { if (go('today')) selectAction(el.dataset.k); } else if (el.dataset.url) openUrl(el.dataset.url, {title: el.textContent.trim()}); break;
      case 'goBudgetPick': S.budget.mode = 'all'; go('budget'); break;
      case 'bTogglePick': S.budget.mode = 'all'; renderMain(); break;
      case 'bPick': e.stopPropagation(); S.budget.pickOpen = false; S.budget.mode = 'detail'; S.budget.project = el.dataset.p; S.budget.filter = el.dataset.f || ''; loadBudget(); break;
      case 'bPin': { e.stopPropagation(); const p = el.dataset.p, f = el.dataset.f || '', l = el.dataset.l || f || p; const list = S.settings.budget, before = list.slice(); const i = list.findIndex(x => x && x.project === p && (x.filter || '') === f); if (i >= 0) list.splice(i, 1); else list.push({project: p, filter: f, label: l}); if (!saveLocal()) { list.splice(0, list.length, ...before); toast('저장하지 못했습니다. 관심 사업 변경을 취소했습니다.'); } else toast(i >= 0 ? '내 사업에서 뺐습니다.' : '내 사업에 추가했습니다. “내 사업 한눈에”에서 함께 봅니다.'); renderMain(); break; }
      case 'bUnpin': { e.stopPropagation(); const list = S.settings.budget, i = Number(el.dataset.i); if (!Number.isInteger(i) || i < 0 || i >= list.length) break; const before = list.slice(); list.splice(i, 1); if (!saveLocal()) { list.splice(0, list.length, ...before); toast('저장하지 못했습니다. 관심 사업 변경을 취소했습니다.'); } else toast('내 관심 사업에서 뺐습니다.'); renderMain(); break; }
      case 'budgetTab': if (['subjects', 'ledger', 'plan'].includes(v)) { S.budget.budgetTab = v; if (v === 'ledger' && S.budget.table && !S.budget.table.error && !S.budget.ledger && typeof loadLedgerAll === 'function') loadLedgerAll(); else renderMain(); } break;
      case 'ledger': { const b = S.budget, code = el.dataset.code; if (!b || b.busy || !b.table || b.table.error || !b.table.rows?.some(r => r.code === code)) { toast('예산 자료가 바뀌었습니다. 다시 조회해 주세요.'); break; } loadLedger(code); break; }
      case 'bSearchRetry': loadBudgetAll(true); break;
      case 'bSearch': { const input = root.querySelector('#bq'); if (input) S.budget.q = input.value; S.budget.pickOpen = false; budgetQuery(); break; }
      case 'bSearchClear': S.budget.q = ''; budgetQuery(); root.querySelector('#bq')?.focus(); break;
      case 'bHit': { const d = el.dataset; if (d.empty) { toast('이 과목은 올해 예산·집행이 없습니다(공통 과목표에만 있는 과목).'); break; } const b = S.budget; b.mode = 'detail'; b.project = d.p; b.filter = d.h || ''; b.q = ''; b.pendingLedger = d.lv === '세' ? d.code : ''; loadBudget(); break; }
      case 'loadMonthly': loadMonthly(); break;
      case 'budgetMonth': { const b = S.budget, m = b.month === v ? '' : v; if (!b.ledger || b.ledger.bgtCd !== '__ALL') loadLedgerAll(); b.budgetTab = 'ledger'; b.month = m; b.ledgerPage = 1; renderMain(); break; }
      case 'ledgerAll': loadLedgerAll(); break;
      case 'ledgerMonth': S.budget.month = v; S.budget.ledgerPage = 1; renderMain(); break;
      case 'ledgerSort': if (['dateDesc', 'dateAsc', 'amountDesc', 'amountAsc'].includes(v)) { S.budget.ledgerSort = v; S.budget.ledgerPage = 1; renderMain(); } break;
      case 'ledgerPage': S.budget.ledgerPage = Math.max(1, Number(v) || 1); renderMain(); break;
      case 'ledgerSearch': S.budget.ledgerQuery = root.querySelector('#ledgerQuery')?.value || ''; S.budget.ledgerPage = 1; renderMain(); break;
      case 'ledgerSearchClear': S.budget.ledgerQuery = ''; S.budget.ledgerPage = 1; renderMain(); root.querySelector('#ledgerQuery')?.focus(); break;
      case 'ledgerRow': { const r = S.budget?.ledger?.rows?.[Number(el.dataset.i)]; if (!r) { toast('결의 내역이 새로 고쳐졌습니다. 다시 조회해 주세요.'); break; } if (!leavePane()) break; S.sel = {type: 'ledger', row: r}; S.pane.url = ''; renderPane(); break; }
      case 'findDocNo': { const row = el.closest?.('tr[data-act="ledgerRow"]'); if (row) { if (!leavePane()) break; const r = S.budget.ledger?.rows?.[Number(row.dataset.i)]; if (!r) { toast('결의 내역을 찾지 못했습니다. 다시 조회하세요.'); break; } S.sel = {type: 'ledger', row: r}; S.pane.url = ''; renderPane(); } if ('date' in el.dataset) findAndOpenDocNo(el.dataset.no, el.dataset.t, el.dataset.date); else findAndOpenDocNo(el.dataset.no, el.dataset.t); break; }
      case 'csvBudget': { const t = S.budget.table; if (S.budget.busy || !t || t.error) break; download(`예산_${t.project}_${today()}.csv`, R.toCsv(t.rows, [{label: '구분', key: 'level'}, {label: '코드', key: 'code'}, {label: '과목', key: 'name'}, {label: '예산', key: 'budget'}, {label: '집행', key: 'executed'}, {label: '잔액', key: 'balance'}, {label: '집행률(%)', key: 'rate'}]), 'text/csv;charset=utf-8'); break; }
      case 'richBudget': { const t = S.budget.table; if (S.budget.busy || !t || t.error) break; const html = `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;font-size:10pt"><tr><th>과목</th><th>예산</th><th>집행</th><th>잔액</th><th>집행률</th></tr>${t.rows.map(r => `<tr><td>${esc(r.level)} ${esc(r.name)}</td><td align="right">${won(r.budget)}</td><td align="right">${won(r.executed)}</td><td align="right">${won(r.balance)}</td><td align="right">${pct(r.rate)}</td></tr>`).join('')}</table>`; copyRich(html, t.rows.map(r => `${r.level} ${r.name}\t${won(r.budget)}\t${won(r.executed)}\t${won(r.balance)}\t${pct(r.rate)}`).join('\n')); break; }
      case 'csvLedger': { const b = S.budget, l = b?.ledger; if (!l || !Array.isArray(l.rows)) { toast('결의 내역이 새로 고쳐졌습니다. 다시 조회해 주세요.'); break; } const month = b.month, rows = ledgerView(S.budget).map(({row}) => row); download(`결의내역_${l.bgtCd}${month ? '_' + month + '월' : ''}_${today()}.csv`, R.toCsv(rows, [{label: '결의일', value: r => ymd8(r.date)}, ...(l.bgtCd === '__ALL' ? [{label: '세목', key: 'name'}] : []), {label: '적요', key: 'desc'}, {label: '금액', key: 'amount'}, {label: '문서번호', key: 'docNo'}, {label: '작성', key: 'writer'}, {label: '전표', key: 'slip'}]), 'text/csv;charset=utf-8'); break; }
      case 'attMonth': loadAttendance(v); break;
      case 'attHistKind': S.att.histKind = v; renderMain(); [...root.querySelectorAll('[data-act=attHistKind]')].find(button => button.dataset.v === v)?.focus(); break;
      case 'attHistToggle': S.att.histAll = !S.att.histAll; renderMain(); root.querySelector('[data-act=attHistToggle]')?.focus(); break;
      case 'attDay': S.att.day = S.att.day === v ? '' : v; renderMain(); break;
      case 'csvAtt': download(`근태_${S.att.month}.csv`, R.toCsv(S.att.rows, [{label: '날짜', value: r => ymd8(r.date)}, {label: '근무유형', key: 'workType'}, {label: '출결', key: 'result'}, {label: '근태항목', key: 'item'}, {label: '상태', key: 'status'}, {label: '출근', value: r => hm4(r.come)}, {label: '퇴근', value: r => hm4(r.leave)}, {label: '인정(분)', key: 'recognizedMin'}]), 'text/csv;charset=utf-8'); break;
      case 'dlBrief': download(`그룹웨어_브리핑_${today()}.html`, briefExportHtml(), 'text/html;charset=utf-8'); break;
      case 'printBrief': { const w = window.open('', '_blank'); if (w) { w.document.write(briefExportHtml()); w.document.close(); setTimeout(() => w.print(), 400); } break; }
      case 'richBrief': copyRich(briefHtml(), briefExportText()); break;
      case 'csvQueue': download(`할일목록_${today()}.csv`, R.toCsv(queue(), csvCols), 'text/csv;charset=utf-8'); break;
      case 'mkWeekly': makeWeekly(); break;
      case 'wkPreset': reportPreset(v); break;
      case 'richWeekly': { if (!S.weekly.trim()) { toast('복사할 초안이 없습니다.'); break; } const text = weeklyExportText(); copyRich(weeklyHtml(text), text); break; }
      case 'dlWeekly': if (S.weekly.trim()) download(`주간업무실적_${today()}.txt`, weeklyExportText()); else toast('저장할 초안이 없습니다.'); break;
      case 'budgetRowAdd': budgetRowAdd(); break;
      case 'budgetRowDel': budgetRowDel(Number(el.dataset.i)); break;
      case 'cleanSynap': {
        const keys = Object.keys(localStorage).filter(k => k.startsWith('synap_'));
        if (!keys.length) { toast('정리할 그룹웨어 미리보기 캐시가 없습니다.'); break; }
        if (!(await cAct(el, '미리보기 캐시 지우기', `그룹웨어 문서 미리보기 캐시 ${keys.length}건을 이 브라우저에서 지울까요? (그룹웨어 원본 문서는 바뀌지 않으며, 다시 미리보기할 때 재로드됩니다)`, '지우기', true))) break;
        for (const k of keys) try { localStorage.removeItem(k); } catch {}
        toast(`문서 미리보기 캐시 ${keys.length}건을 정리했습니다.`);
        if ($('#overlay [aria-label="데이터 관리"]')) openDataCenter(); else if (S.view === 'settings') renderMain();
        break;
      }
      case 'clearOtherAcct': {
        const k = el.dataset.k || '';
        if (!(await cAct(el, '다른 계정 자료 지우기', '이 PC에 남아 있는 다른 계정의 GW 비서 자료(설정·할 일·표시)를 지울까요? 그 계정의 그룹웨어 자료는 바뀌지 않습니다.', '지우기', true))) break;
        const n = clearAccountData(k);
        if (typeof aiUseSw === 'function' && aiUseSw() && typeof aiSwCall === 'function') aiSwCall({op: 'clear', owner: k}).catch(() => {});
        toast(n ? '다른 계정의 자료를 지웠습니다.' : '지울 자료가 없습니다.'); renderMain();
        break;
      }
      case 'resetDone': resetDoneMarks(); break;
      case 'resetRouting': S.routing = null; store.del('routing'); toast('추천 이력을 지웠습니다.'); break;
      case 'resetAll': {
        const owner = currentKey;
        if (!(await cAct(el, '내 자료 모두 지우기', '이 브라우저의 내 GW 비서 설정, 로컬 할 일, 숨기기·미루기 표시와 로컬 기록을 모두 지웁니다. 되돌릴 수 없습니다. 그룹웨어 원본과 다른 계정의 자료는 바뀌지 않습니다. 계속할까요?', '모두 지우기', true))) break;
        if (typeof autoChange !== 'function') { toast('동시 저장 방지 기능을 사용할 수 없어 삭제하지 않았습니다.'); break; }
        const result = await autoChange(owner, () => {
          const p = getPrefix(); for (const k of IDB_KEYS) store.del(k); try { sessionStorage.removeItem(aiSessKey()); } catch {} for (const k of Object.keys(localStorage)) if (k.startsWith(p)) localStorage.removeItem(k); for (const k of Object.keys(localStorage)) if (k.startsWith('bwyfgw:wc:migrated:') && localStorage.getItem(k) === currentKey) localStorage.removeItem('bwyfgw:wc:' + k.slice('bwyfgw:wc:migrated:'.length)); reloadUserState(); clearUserViews(); localBaseline = localValues(); schedule(); applyLook(); refresh();
          return {ok: true};
        });
        if (!result.ok) toast(result.text);
        break;
      }
      case 'toastUndo': undo(); root.querySelector('.toast')?.remove(); break;
      case 'toastClose': root.querySelector('.toast')?.remove(); break;
      case 'dfSearch': case 'dfChip': case 'dfMore': case 'dfKind': case 'dfDept': case 'dfReset': case 'dfSave': case 'dfUnsave': case 'dfSel':
        dfAct(act, actEl, v); break; // 문서 찾기(35번 조각)
      case 'homeTile':
      case 'homeNext':
      case 'homeOpenToday':
      case 'chatChip':
      case 'chatSend':
      case 'chatStop':
      case 'chatClear':
      case 'chatConfirm':
      case 'chatCancel':
      case 'chatSetupAi':
      case 'aiBodyMode':
      case 'chatFocus':
      case 'chatOpenItem':
      case 'chatNav':
      case 'chatOpenUrl':
      case 'chatMailCopy': case 'chatMailBriefCopy': case 'chatOpenMailPane': case 'chatMailAct': case 'chatMailFind': case 'chatMailZoom': case 'chatCopyLine':
      case 'autoPreset':
      case 'autoToggle':
      case 'autoManageToggle':
      case 'autoRun':
      case 'autoDel':
      case 'autoNew':
      case 'autoEdit':
      case 'autoDup': case 'autoToggleAll': case 'autoFillPreset': case 'autoDaysPreset':
      case 'autoFormSave':
      case 'autoFormCancel':
      case 'gsyncOpen':
      case 'gsyncStatus':
      case 'gsyncLayer':
      case 'gsyncUp':
      case 'gsyncNext':
      case 'gsyncFind':
      case 'gsyncMark':
      case 'gsyncCompare':
      case 'navMini':
      case 'openUsage':
      case 'usageExport':
      case 'usageExportJson':
      case 'usageCopy':
      case 'usageToggle':
      case 'usageClear': case 'whXlsx': case 'whTsv': case 'whMark': case 'whHl': case 'whWeek': case 'whView': case 'whRich':
      case 'bMode': case 'bOpen': case 'bMineReload': case 'bAllReload':

      case 'tdReload': case 'tdFilter': case 'tdAdd': case 'tdNew': case 'tdFileOpen': case 'tdSel': case 'tdExpand': case 'tdClose': case 'tdAskStay': case 'tdAskDiscard': case 'tdAskSave': case 'tdSave': case 'tdToggle': case 'tdDel': case 'tdDelYes':
      case 'tdView': case 'tdTl': case 'tdKanMove': case 'tdRoSave': case 'tdCopyLink': case 'tdBulk': case 'tdBulkSave':
      case 'tdSubAdd': case 'tdSubToggle': case 'tdSubDel': case 'tdSubEdit': case 'tdSubEditSave': case 'tdSubEditCancel': case 'tdLinkFind': case 'tdLinkAdd': case 'tdLinkDel': case 'tdLinkOpen':
      case 'tdWrap': case 'tdWrapDone': case 'tdWrapNext': case 'tdWrapPick': case 'tdWrapAll': case 'tdMigrate': case 'tdMigrateSkip':
      case 'bpAdd': case 'bpImport': case 'bpImportAdd': case 'bpConfirm': case 'bpReject': case 'bpEdit': case 'bpReload': case 'bpDropRest':
      case 'dpOpen': case 'dpMonth': case 'dpPick': case 'dpClose':
      case 'todoSrc': case 'calReserve': case 'homeBudView': case 'homeBudOpen':
      case 'etxPeriod': case 'etxCustom': case 'etxState': case 'etxReload': case 'etxCsv':
      case 'cduPeriod': case 'cduCustom': case 'cduState': case 'cduCard': case 'cduReload': case 'cduCsv': case 'cduSlip': case 'cduPrepare':
        if (HOME_ACTS[act]) HOME_ACTS[act](actEl, v, e); break; // 홈·채팅 화면의 처리기 등록소(29~30번 조각)
      default: break;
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
    else if (t.id === 'wkFrom' || t.id === 'wkTo') { const w = reportState(); w.range[t.id === 'wkFrom' ? 'from' : 'to'] = t.value; if (!w.busy) reportStatus(w, ''); }
    else if (t.id === 'weekly') { const shown = t.dataset.prev ?? t.defaultValue; if (S.weekly && S.weekly !== shown) store.set('weeklyRecovery', {at: Date.now(), text: S.weekly}); /* 다른 탭에서 바뀐 초안을 덮기 전에 보관 */ S.weekly = t.value; t.dataset.prev = t.value; const saved = saveLocal(); const w = $('#wkSaved'); if (w) { w.classList.toggle('on', saved); w.textContent = saved ? '이 브라우저에 저장됨' : '저장 실패 · 내용을 복사하세요'; } }
    else if (t.id === 'palq') palRender(t.value);
  });
  root.addEventListener('compositionend', e => { const t = e.composedPath()[0]; if (t.id === 'peopleFilter') { PEOPLE.localFilter = t.value; peopleFilterRows(); return; } if (t.id === 'cduQ' && typeof cduInput === 'function') { cduInput(t, false); return; } if (t.id === 'etxQ' && typeof etxInput === 'function') { etxInput(t, false); return; } if (t.id === 'qfilter') { S.filter.q = t.value; refreshQueue(); } else if (t.id === 'dfIn') { dfState().filter.q = t.value; dfRefreshList(); } });
  root.addEventListener('toggle', e => {
    const d = e.target;
    if (d.id !== 'briefDetails' || !d.isConnected) return;
    reportState().details = d.open;
    if (d.open && !$('#briefFrame')) { d.lastElementChild.innerHTML = briefFrame(); renderBriefFrame(); }
  }, true);
  root.addEventListener('change', e => {
    const t = e.composedPath()[0];
    if ((/^auto(Name|Prompt|Time)$/.test(t.id || '') || t.name === 'autoDay') && typeof autoFormInput === 'function') { autoFormInput(t); return; }
    if (t.id && t.id.startsWith('df') && dfChange(t)) return;
    if (t.id && /^(tde\w*|tdQ|tdQuickDue|tdSort|tdImpF|tdDoneSpan|bpTarget|bpClose)$/.test(t.id) && typeof todoChange === 'function') { todoChange(t); return; }
    if (t.id === 'speriod') S.search.period = t.value;
    if ((t.id === 'bSel' || t.id === 'bAllSort') && typeof bmChange === 'function') { bmChange(t); return; }
    if (t.id === 'bproj' && t.value === '__custom') { S.budget.custom = true; renderMain(); }
    if (t.id === 'bproj' && t.value !== '__custom') { S.budget.custom = false; S.budget.mode = 'detail'; const [p, f] = t.value.split('|'); S.budget.project = p; S.budget.filter = f; loadBudget(); }
    if (t.id === 'bCatProj') { S.budget.mode = 'detail'; S.budget.project = t.value; S.budget.filter = ''; loadBudget(); }
    if (t.id === 'budgetChartSort' && ['executed', 'rate', 'balance', 'name'].includes(t.value)) { S.budget.chartSort = t.value; renderMain(); root.querySelector('#budgetChartSort')?.focus(); }
    if (t.id === 'resDate') resGo();
    if (/^resP(SD|ED|ST|ET)$/.test(t.id || '')) resPChange(t.id);
    if (t.id === 'payPlan') payPlanChanged();
    if (t.id === 'resTitle') { resSyncForm(); const rs = resState(); if (rs.confirm) rs.rev++; } // 저장 중 새 입력은 이전 요청 완료로 지우지 않는다
    if (t.id === 'resStart' || t.id === 'resEnd' || t.id === 'resDesc') { const rs = resState(); if (t.id !== 'resDesc') rs.form.auto = false; resSyncForm(); if (rs.check) { rs.check = null; renderMain(); } else if (typeof resPaintStatus === 'function') resPaintStatus(); }
    if (t.id === 'setImportFile') settingsImport(t);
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
    if ((e.key === 'Enter' || e.key === ' ') && t.hasAttribute?.('data-budget-key')) { e.preventDefault(); t.click(); }
  });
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
  // Resizable pane (pointer + keyboard).
  const split = $('#split');
  split.addEventListener('pointerdown', e => {
    e.preventDefault(); split.classList.add('drag');
    try { split.setPointerCapture(e.pointerId); } catch {}
    const shield = document.createElement('div'); shield.style.cssText = 'position:fixed;inset:0;z-index:2147483647;cursor:col-resize'; document.body.append(shield);
    const move = ev => { const z = parseFloat(getComputedStyle(wcEl).zoom) || 1; S.settings.paneWidth = Math.round(Math.max(360, Math.min(window.innerWidth * 0.75, window.innerWidth - ev.clientX) / z)); applyLook(); };
    const up = () => { split.classList.remove('drag'); shield.remove(); document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', up, true); saveLocal(); };
    document.addEventListener('pointermove', move, true); document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true);
  });
  split.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const cur = S.settings.paneWidth || 560, max = Math.max(360, Math.round(window.innerWidth * 0.75));
    if (e.key === 'ArrowLeft') S.settings.paneWidth = Math.min(max, cur + 24);
    else if (e.key === 'ArrowRight') S.settings.paneWidth = Math.max(360, cur - 24);
    else if (e.key === 'Home') S.settings.paneWidth = 360;
    else if (e.key === 'End') S.settings.paneWidth = max;
    applyLook(); saveLocal();
  });

  let toastTimer = null;
  // v1.50: 실패·중단을 알리는 문구(R.toastKind)는 오래 남기고(10초, 닫기 버튼) 색을 달리하며 화면 읽기 프로그램에 바로 알린다.
  // 앱 확인창(confirmAct, 15번 조각)을 쓰되, 조각만 따로 돌 때는 브라우저 확인창으로 대신한다
  const cAct = (el, title, message, okLabel, danger) => (typeof confirmAct === 'function' ? confirmAct(el, title, message, okLabel, danger) : confirm(message));
  function toast(msg, withUndo = false) {
    let t = root.querySelector('.toast');
    if (!t) { t = document.createElement('div'); wcEl.append(t); }
    const err = !withUndo && typeof R === 'object' && R && typeof R.toastKind === 'function' && R.toastKind(msg) === 'error';
    t.className = err ? 'toast err' : 'toast';
    t.setAttribute('role', err ? 'alert' : 'status');
    t.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button data-act="toastUndo">되돌리기</button>' : err ? '<button data-act="toastClose" aria-label="알림 닫기">닫기</button>' : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), withUndo ? 6000 : err ? 10000 : 3800);
  }
  const toastUndo = msg => toast(msg, true);

