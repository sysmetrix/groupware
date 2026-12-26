// GW 비서 · 결재·메일·문서 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.apOpen = (el, v, e) => { e.stopPropagation(); const d = findDoc(el.dataset.kind, el.dataset.id) || (S.apMore[el.dataset.kind] || []).find(x => x.docId === el.dataset.id); if (!d || !leavePane()) return; if (!d.url) { toast('문서 원본 주소를 확인하지 못했습니다.'); return; } S.sel = {type: 'doc', kind: el.dataset.kind, docId: d.docId}; S.pane.url = ''; renderMain(); if (openUrl(d.url, {title: d.title}) && el.dataset.kind === 'myReceipt') prepareMyReceipt(S.pane.url, d.docId); };
  HOME_ACTS.mailToDraft = (el, v, e) => { mailToDraft(el.dataset.uid); };
  HOME_ACTS.expBarClear = (el, v, e) => { S.expBar = null; renderPane(); toast('지출 값 복사 막대를 지웠습니다.'); };
  HOME_ACTS.autoFillMail = (el, v, e) => { autoFillMail(v, null, el); };
  HOME_ACTS.autoFillAtt = (el, v, e) => { autoFillAtt(); };
  HOME_ACTS.paneOpenMain = (el, v, e) => { {
        const x = selectedAction();
        if (x) openItem(x);
        else if (S.sel && S.sel.type === 'mail') {
          const m = findMail(S.sel.box, S.sel.uid);
          if (m) openItem({ type: 'mail', ref: { box: m.box, uid: m.uid }, title: m.subject, url: S.a?.mail?.url });
        } else {
          const info = paneInfo();
          if (info.url) openUrl(info.url, {title: info.title});
        }
        return;
      }
  };
  HOME_ACTS.mailOpenItem = (el, v, e) => { {
        const m = findMail(el.dataset.box, el.dataset.uid);
        if (m) openItem({ type: 'mail', ref: { box: m.box, uid: m.uid }, title: m.subject, url: S.a?.mail?.url });
        return;
      }
  };
  HOME_ACTS.pvFile = async (el, v, e) => { const c = S.mailDet && S.mailDet[el.dataset.uid]; const f = c && c.files[Number(el.dataset.i)]; if (!f || el.disabled) return; const source = {sel: S.sel, url: S.pane.url}; const request = ++attachmentPreviewRequest; const current = () => request === attachmentPreviewRequest && S.sel === source.sel && S.pane.url === source.url; el.disabled = true; try { const u = await GW.mailAttachmentPreview({uid: el.dataset.uid, sn: f.sn, account: c.account}); if (current()) enterAttachmentPreview(u); } catch (err) { if (current()) toast('미리보기를 열지 못했습니다: ' + err.message); } finally { el.disabled = false; } };
  HOME_ACTS.returnAttachmentPreview = (el, v, e) => { returnFromAttachmentPreview(); };
  HOME_ACTS.returnOriginalScreen = (el, v, e) => { returnFromOriginalScreen(); };
  HOME_ACTS.retryOriginal = () => { if (!S.pane.url || !leavePane()) return; S.pane.mounted = ''; renderPane(); };
  HOME_ACTS.dlFile = (el, v, e) => { downloadMailFile(el.dataset.uid, Number(el.dataset.i), el); };
  HOME_ACTS.dlAll = async (el, v, e) => { const c = S.mailDet[el.dataset.uid]; el.disabled = true; let ok = 0; for (let i = 0; i < c.files.length; i++) { if (await downloadMailFile(el.dataset.uid, i, root.querySelector('[data-act="dlFile"][data-uid="' + CSS.escape(el.dataset.uid) + '"][data-i="' + i + '"]'))) ok++; } el.disabled = false; toast('첨부 ' + ok + '/' + c.files.length + '개를 받았습니다. 브라우저 다운로드 폴더를 확인하세요.'); };
  HOME_ACTS.mailDetailRetry = (el, v, e) => { const m = findMail(el.dataset.box, el.dataset.uid) || (el.dataset.uid ? {uid: el.dataset.uid, box: el.dataset.box || 'INBOX'} : null); if (m) { delete S.mailDet[m.uid]; loadMailDetail(m, !m.seen); renderPane(); } };
  HOME_ACTS.rmMute = (el, v, e) => { openMenu('mute:' + el.dataset.k); };
  HOME_ACTS.rmMine = (el, v, e) => { openMenu('mine:' + el.dataset.k); };
  HOME_ACTS.rmWindow = (el, v, e) => { const x = S.a.actions.find(a => a.key === el.dataset.k); closeOverlay(); if (x) openWindow(x.url, x); };
  HOME_ACTS.relAdd = (el, v, e) => { {
        if (el.dataset.l === 'mine' && el.dataset.t === 'kind' && ['deptWaiting', 'distWaiting', 'sendWaiting'].includes(el.dataset.v)) { const ro = S.settings.roles = {...(S.settings.roles || {})}; ro[{deptWaiting: 'deptReceiver', distWaiting: 'distributor', sendWaiting: 'sender'}[el.dataset.v]] = true; saveLocal(); reanalyze(); closeOverlay(); render(); toast('설정의 “내가 맡은 문서 업무”에 반영했습니다.'); return; }
        addRule(el.dataset.l, el.dataset.t, el.dataset.v, el.dataset.label);
        toast(el.dataset.l === 'mute' ? '목록에서 뺐습니다. Ctrl+Z 또는 설정에서 되돌릴 수 있습니다.' : '내 처리할 일로 옮겼습니다.');
        return;
      }
  };
  HOME_ACTS.delRule = (el, v, e) => { const r = rel(); r[el.dataset.l].splice(Number(el.dataset.i), 1); saveLocal(); if (S.raw) reanalyze(); render(); };
  HOME_ACTS.searchExample = (el, v, e) => { S.search.kw = el.dataset.v; runSearch(); };
  HOME_ACTS.toggleApprovalNav = (el, v, e) => { approvalNavOpen = !approvalNavOpen; renderNav(); };
  HOME_ACTS.bellOpen = (el, v, e) => { const i = Number(el.dataset.i); closeOverlay(); openNotification(i); };
  HOME_ACTS.bellAll = (el, v, e) => { closeOverlay(); if (go('notifications')) { NTF.filter = el.dataset.v === 'unread' ? 'unread' : 'all'; NTF.page = 1; loadNotifications(); } };
  HOME_ACTS.bellRefresh = (el, v, e) => { ntfPopRefresh(true); };
  // v1.110.4: 읽음 처리(원문을 열지 않는다). 하나는 바로, 여럿은 확인 줄을 한 번 거친다.
  HOME_ACTS.bellRead = (el, v, e) => { const x = NTF.items && NTF.items[Number(el.dataset.i)]; if (x) ntfMarkRead([x]); };
  HOME_ACTS.bellType = (el, v, e) => { NTF.popType = v || 'all'; NTF.popConfirm = false; ntfPopDraw(); $('#overlay .ntf-tc.on')?.focus(); };
  HOME_ACTS.bellReadAll = (el, v, e) => { const n = ntfUnreadIn(ntfPopType()).filter(x => x.id).length; if (!n) return; if (n === 1) { ntfMarkRead(ntfUnreadIn(ntfPopType())); return; } NTF.popConfirm = true; ntfPopDraw(); $('#overlay [data-act="bellReadAllYes"]')?.focus(); };
  HOME_ACTS.bellReadAllNo = (el, v, e) => { NTF.popConfirm = false; ntfPopDraw(); $('#overlay [data-act="bellReadAll"]')?.focus(); };
  HOME_ACTS.bellReadAllYes = async (el, v, e) => { const items = ntfUnreadIn(ntfPopType()).filter(x => x.id); NTF.popConfirm = false; await ntfMarkRead(items); $('#overlay [data-act="bellReadAll"], #overlay .ntf-pl button')?.focus(); };
  HOME_ACTS.notificationRead = (el, v, e) => { const x = NTF.items && NTF.items[Number(el.dataset.i)]; if (x) ntfMarkRead([x]); };
  HOME_ACTS.notificationsReadAll = async (el, v, e) => {
    const items = ntfScopeUnread(); if (!items.length) return;
    const ok = typeof askConfirm === 'function' ? await askConfirm('안 읽음 알림을 읽음으로 바꿉니다', `${NTF.type === 'EAPPROVAL' && NTF.tag ? `전자결재 '${NTF.tag}' 단계에서 ` : ''}지금 조건에 맞는 안 읽음 알림 ${items.length}건을 읽음으로 바꿉니다. 원문은 열지 않으며, 그룹웨어 알림 목록에도 읽음으로 남습니다.`, '읽음 처리') : true;
    if (ok) ntfMarkRead(items);
  };
  HOME_ACTS.notificationsLoad = (el, v, e) => { loadNotifications(); };
  HOME_ACTS.notificationsFilter = (el, v, e) => { NTF.filter = v; NTF.page = 1; renderMain(); };
  HOME_ACTS.notificationsType = (el, v, e) => { NTF.type = v; NTF.tag = ''; NTF.page = 1; renderMain(); };
  HOME_ACTS.notificationsTag = (el, v, e) => { NTF.tag = v || ''; NTF.page = 1; renderMain(); };
  HOME_ACTS.notificationsPage = (el, v, e) => { notificationsPage(v); };
  HOME_ACTS.notificationsSearch = (el, v, e) => { notificationsSearch(); };
  HOME_ACTS.notificationOpen = (el, v, e) => { openNotification(Number(el.dataset.i)); };
  HOME_ACTS.peopleSearch = (el, v, e) => { peopleSearch(); };
  HOME_ACTS.peopleTree = (el, v, e) => { peopleLoadTree(); };
  HOME_ACTS.peopleDept = (el, v, e) => { peopleDept(v); };
  HOME_ACTS.personMail = (el, v, e) => { personMail(Number(el.dataset.i)); };
  HOME_ACTS.nativeNotifications = (el, v, e) => { {
        const target = document.querySelector('#intergratedNotificationBtn .btn.alert');
        if (!target) { toast('그룹웨어 메뉴를 찾을 수 없습니다. 그룹웨어 상단에서 직접 열어 주세요.'); return; }
        if (!leavePane()) return;
        closeOverlay(); close(); target.click(); return;
      }
  };
  HOME_ACTS.goApproval = (el, v, e) => { if (go('approval') && v) { S.apTab = v; S.apTabPinned = true; S.apFOpen = false; renderMain(); } };
  HOME_ACTS.selDeadline = (el, v, e) => { if (el.dataset.k && S.a.actions.some(x => x.key === el.dataset.k)) { if (go('today')) selectAction(el.dataset.k, {openDocument: true}); } else { S.search.kw = relatedQ(el.dataset.title); runSearch(['doc', 'mail', 'board', 'file']); } };
  // 할 일 줄의 [결재하기] 등: 문서를 연다. 이미 그 문서를 보고 있으면 닫지 않고 처리 창으로 초점을 옮긴다.
  HOME_ACTS.actGo = (el, v, e) => { e.stopPropagation(); if (S.sel && S.sel.key === el.dataset.k && S.pane.url) { $('#pane')?.querySelector('button')?.focus(); return; } if (S.sel && S.sel.key === el.dataset.k) S.sel = null; selectAction(el.dataset.k, {openDocument: true}); };
  HOME_ACTS.selAction = (el, v, e) => { const path = e.composedPath(); if (path.some(n => n && (n.tagName === 'INPUT' || n.classList?.contains('task-pick')))) return; selectAction(el.dataset.k, {openDocument: true}); };
  HOME_ACTS.boardMove = (el, v, e) => { boardMove(el.dataset.k); };
  HOME_ACTS.boardMoveTo = (el, v, e) => { closeOverlay(); dropTo(el.dataset.k, v); };
  HOME_ACTS.apTab = (el, v, e) => { S.apTab = v; S.apTabPinned = true; S.apFOpen = false; renderMain(); };
  HOME_ACTS.apQClear = (el, v, e) => { apSearch(''); };
  HOME_ACTS.apFToggle = (el, v, e) => { apFToggle(); };
  HOME_ACTS.apFSeg = (el, v, e) => { apFSeg(el.dataset.k, el.dataset.v); };
  HOME_ACTS.apFGo = (el, v, e) => { apFGo(); };
  HOME_ACTS.apFReset = (el, v, e) => { apFReset(); };
  HOME_ACTS.apStatus = (el, v, e) => { S.apStatus = {...S.apStatus, [S.apTab]: v === 'all' ? '' : v}; renderMain(); };
  HOME_ACTS.apMore = async (el, v, e) => { S.apFail = {...S.apFail, [S.apTab]: false}; await loadApprovalMore(); };
  HOME_ACTS.selDoc = (el, v, e) => { HOME_ACTS.apOpen(el, v, e); };
  HOME_ACTS.reloadRouting = async (el, v, e) => { toast('배부·접수 이력을 읽는 중…'); await loadRouting(true); render(); };
  HOME_ACTS.mailFilter = (el, v, e) => { S.mailFilter = v; S.mailFilterAuto = false; renderMain(); if (v === 'receipt' && typeof mailReceiptOpen === 'function') mailReceiptOpen(); };
  HOME_ACTS.dfMode = (el, v) => { dfState().mode = v === 'binder' ? 'binder' : 'find'; renderMain(); };
  HOME_ACTS.bbsReload = () => { bbsLoad(); };
  HOME_ACTS.bbsPick = (el, v) => { bbsPick(v); };
  HOME_ACTS.bbsMore = () => { bbsPosts(); };
  HOME_ACTS.bbsUnread = (el, v) => { BBS.unread = v === 'unread'; renderMain(); };
  HOME_ACTS.bndReload = () => { bndLoad(); };
  HOME_ACTS.bndPick = (el, v) => { bndPick(v); };
  HOME_ACTS.bndMore = () => { bndDocs(); };
  HOME_ACTS.bndCsv = () => { bndCsv(); };
  HOME_ACTS.mailReceiptReload = () => { mailReceiptLoad(); };
  HOME_ACTS.mailReceiptAll = (el, v) => { MRC.all = v === 'all'; mailReceiptDraw(); root.querySelector(`[data-act="mailReceiptAll"][data-v="${MRC.all ? 'all' : 'left'}"]`)?.focus(); };
  HOME_ACTS.selMail = (el, v, e) => { if (!leavePane()) return; S.sel = {type: 'mail', box: el.dataset.box, uid: el.dataset.uid}; S.pane.url = ''; renderMain(); renderPane(); };
  HOME_ACTS.selMailSearch = (el, v, e) => { if (!leavePane()) return; const it = (S.mailSearch.res && S.mailSearch.res.groups.mail.items || []).find(x => x.uid === el.dataset.uid); if (it) { S.sel = {type: 'search', item: it}; S.pane.url = ''; renderPane(); } };
  HOME_ACTS.mailSearchMore = () => { mailSearchMore(); };
  HOME_ACTS.clearMailSearch = (el, v, e) => { S.mailSearch = {kw: '', res: null}; renderMain(); };
  HOME_ACTS.stype = (el, v, e) => { if (v === 'mine') S.search.noMine = !S.search.noMine; else S.search.types = S.search.types.includes(v) ? S.search.types.filter(t => t !== v) : [...S.search.types, v]; renderMain(); };
  HOME_ACTS.mineOpen = (el, v, e) => { if (!leavePane()) return; if (typeof todoOpen === 'function') todoOpen(el.dataset.id); };
  HOME_ACTS.mineMore = (el, v, e) => { S.search.mineShow = (S.search.mineShow || 8) + 20; renderMain(); };
  HOME_ACTS.doSearch = (el, v, e) => { searchFromInputs(); };
  HOME_ACTS.searchMore = (el, v, e) => { searchMore(el.dataset.t); };
  HOME_ACTS.selSearch = (el, v, e) => { if (!leavePane()) return; const g = S.search.res && S.search.res.groups[el.dataset.t]; const it = g && g.items.find(x => (x.docId || x.uid || x.id || x.fileId) === el.dataset.id); if (it) { if (it.type === 'doc' && !it.url) { toast('문서 원본 주소를 확인하지 못했습니다.'); return; } S.sel = {type: 'search', item: it}; S.pane.url = ''; S.pane.extract = null; renderMain(); if (it.type === 'doc') openUrl(it.url, {title: it.title}); else renderPane(); } };
  HOME_ACTS.related = (el, v, e) => { S.search.kw = el.dataset.q; runSearch(['doc', 'board', 'mail', 'file']); };
  HOME_ACTS.paneCaseFlow = (el, v, e) => { loadCaseFlow(el.dataset.q || ''); };
  HOME_ACTS.openUrl = (el, v, e) => { closeOverlay(); openUrl(el.dataset.url, {title: el.dataset.title || el.textContent.trim(), unread: (el.dataset.unread ?? '') === '1', what: el.dataset.what || '문서'}); };
  HOME_ACTS.paneTall = () => { S.pane.tall = !S.pane.tall; renderPane(); if (!S.pane.tall) keepPaneContext(); root.querySelector('#ph [data-act="paneTall"]')?.focus({preventScroll: true}); };
  HOME_ACTS.closePane = (el, v, e) => { if (S.focus) { stopFocus(); return; } if (!leavePane()) return; S.pane.dirty = false; S.sel = null; S.pane.url = ''; S.pane.expanded = false; S.pane.tall = false; render(); };
  HOME_ACTS.findDocNo = (el, v, e) => { const row = el.closest?.('tr[data-act="ledgerRow"]'); if (row) { if (!leavePane()) return; const r = S.budget.ledger?.rows?.[Number(row.dataset.i)]; if (!r) { toast('결의 내역을 찾지 못했습니다. 다시 조회하세요.'); return; } S.sel = {type: 'ledger', row: r}; S.pane.url = ''; renderPane(); } if ('date' in el.dataset) findAndOpenDocNo(el.dataset.no, el.dataset.t, el.dataset.date); else findAndOpenDocNo(el.dataset.no, el.dataset.t); };
  HOME_ACTS.findDocTitle = (el, v, e) => { if (typeof findAndOpenDocByTitle === 'function') findAndOpenDocByTitle(el.dataset.t, el.dataset.date || ''); };
  HOME_ACTS.resetRouting = (el, v, e) => { S.routing = null; store.del('routing'); toast('추천 이력을 지웠습니다.'); };
  HOME_ACTS.dfSearch = HOME_ACTS.dfChip = HOME_ACTS.dfMore = HOME_ACTS.dfKind = HOME_ACTS.dfDept = HOME_ACTS.dfReset = HOME_ACTS.dfSave = HOME_ACTS.dfUnsave = HOME_ACTS.dfSel = (el, v, e) => { const act = el.dataset.act; const actEl = el;
        dfAct(act, actEl, v); return; // 문서 찾기(35번 조각)
  };
