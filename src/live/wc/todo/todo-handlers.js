// GW 비서 · 내 할 일: 입력·변경·닫기 처리기. todo/todo.js 에서 나눔(R1, 2026-12-06).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- 처리기 ----------
  HOME_ACTS.tdReload = async () => { if (TD.subAdding || Object.values(TD.subBusy || {}).some(Boolean)) return; const ok = await todoLoad({force: true, sweep: false}); if (ok && TD.complete && !TD.err) { TD.subUnknown = {}; TD.subErrors = {}; TD.subAddUncertain = false; if (TD.subAddError) TD.subAddError = '목록을 확인한 뒤 다시 시도하세요.'; if (TD.sel && TD.sel !== 'new' && !TD.editBase && todoFind(TD.sel)) TD.editBase = {...todoFind(TD.sel)}; todoRefreshList(); const ed = $('#tdEd'); if (ed && !$('#tdeCl') && TD.sel !== 'new') todoRerenderEditor(); else todoRefreshSections(); } };
  HOME_ACTS.tdFilter = (el, v) => { if (!todoCanChangeView()) return; if (TODO_FILTERS.some(f => f[0] === v) || R.TD_STATES.some(f => f[0] === v)) { TD.filter = v; renderMain(); root.querySelector(`[data-act="tdFilter"][data-v="${v}"]`)?.focus(); } };
  HOME_ACTS.tdAdd = () => todoQuickAdd();
  HOME_ACTS.tdNew = () => { const q = ($('#tdQuick') || {}).value || ''; const sp = todoSplitQuick(q); const sel = ($('#tdQuickImp') || {}).value || '0'; const picked = ($('#tdQuickDue') || {}).value || ''; const due = ($('#tdQuickDue') || {}).dataset?.userSet ? picked : sp.due || today(); TD.pendingDraft = {title: typeof todoQuickTitle === 'function' ? todoQuickTitle(sp.title) : sp.title, due, start: sp.due === due && sp.start ? sp.start : due, imp: sel !== '0' ? sel : sp.imp || '0', memo: '', meta: {}, checklist: []}; todoOpen('new'); TD.pendingDraft = null; };
  HOME_ACTS.tdSel = (el) => todoOpen(el.dataset.id);
  HOME_ACTS.tdFileOpen = el => openWindow(el.dataset.url);
  // v1.86 첨부: 미리보기(할 일 창 위)·내려받기(원본 파일)·바꾸기(고친 파일로)·빼기·되돌리기. 빼기·바꾸기는 저장할 때만 그룹웨어에 반영된다.
  HOME_ACTS.tdFileView = el => { if (el.dataset.sn) todoPreviewOpen(el.dataset.sn); };
  HOME_ACTS.tdPvClose = () => todoPreviewClose();
  HOME_ACTS.tdFileDown = async el => {
    const id = TD.sel, sn = el.dataset.sn;
    if (!id || id === 'new' || !sn || el.disabled) return;
    el.disabled = true;
    try { const r = await GW.todoAttachmentFile(id, sn); GW.saveBlob(r.blob, r.name); toast(`내려받았습니다: ${r.name}. 고친 뒤 [바꾸기]로 고친 파일을 고르면 첨부가 바뀝니다.`); }
    catch (e) { toast('첨부를 내려받지 못했습니다: ' + String((e && e.message) || e).slice(0, 100)); }
    finally { el.disabled = false; }
  };
  const todoFileOf = sn => (TD.fileView?.files || []).find(f => f.sn === sn);
  HOME_ACTS.tdFileDrop = el => { const x = todoFileOf(el.dataset.sn); if (!x || TD.saving) return; TD.edDrop = [...(TD.edDrop || []).filter(y => y.sn !== x.sn), {sn: x.sn, name: x.name, swap: null}]; todoFilesSync(); TD.dirty = true; todoFilesRefresh(); $('#tdeExistingFiles [data-act=tdFileKeep][data-sn="' + x.sn.replace(/\D/g, '') + '"]')?.focus(); };
  HOME_ACTS.tdFileKeep = el => { const sn = el.dataset.sn; TD.edDrop = (TD.edDrop || []).filter(y => y.sn !== sn); if (!TD.edDrop.length) TD.edDrop = null; todoFilesSync(); todoFilesRefresh(); $('#tdeExistingFiles [data-act=tdFileSwap][data-sn="' + String(sn).replace(/\D/g, '') + '"]')?.focus(); };
  HOME_ACTS.tdFileSwap = el => { const x = todoFileOf(el.dataset.sn), pick = $('#tdeSwap'); if (!x || !pick || TD.saving) return; pick.dataset.sn = x.sn; pick.value = ''; pick.click(); };
  HOME_ACTS.tdExpand = el => {
    const id = el.dataset.id, item = el.closest('.td-with-tree'), panel = item?.querySelector('.td-tree');
    if (!panel) return;
    const expanded = panel.hidden;
    TD.expanded ||= {}; TD.expanded[id] = expanded;
    el.setAttribute('aria-expanded', String(expanded));
    panel.hidden = !expanded;
    item.classList.toggle('is-open', expanded);
  };
  // v1.64: 바깥 클릭·Esc·닫기 모두 같은 길: 바뀐 게 없으면 바로 닫고, 있으면 저장할지 묻는다(계속 편집/저장 안 함/저장).
  // 새 할 일 창의 지금 상태(모든 입력칸·종류·체크리스트·연결). 창이 없으면 null이고, 그때는 비교하지 않고 묻는다.
  function todoNewSnap() {
    const ed = $('#tdEd'), d = TD.draft || {}; if (!ed || TD.sel !== 'new') return null;
    const f = [...ed.querySelectorAll('input, select, textarea')].filter(x => x.type !== 'file' && x.id !== 'tdeSub' && todoDirtyField(x.id)).map(x => [x.id, x.type === 'checkbox' ? x.checked : x.value]);
    return f.length ? JSON.stringify([f, ($('#tdeKinds') || {dataset: {}}).dataset.kind || '', d.checklist || [], {...d.meta, ln: (d.meta && d.meta.ln) || []}]) : null;
  }
  function todoHasChanges() {
    if (TD.subEdit || (((($('#tdeSub') || {}).value) || '').trim())) return true;
    if ((TD.edFiles && TD.edFiles.length) || (TD.edDrop && TD.edDrop.length)) return true;
    if (TD.uncertain || TD.subRecovery?.length) return true; // 저장하지 못하고 남긴 체크리스트·결과 미확인
    if (!TD.dirty) return false;
    if (TD.sel === 'new') return !!(TD.saveTried || TD.uncertain || !TD.newBase || todoNewSnap() !== TD.newBase); // 저장하다 남은 것은 처음과 같아도 묻는다
    const base = TD.editBase, f = base && $('#tdeTitle') ? todoReadEditor() : null;
    if (!base || !f || f.err) return true;
    return Object.keys(todoEditorDiff(base, f)).length > 0;
  }
  /** 할 일 편집기에 저장하지 않은 것이 있거나 저장하는 중인지. */
  const todoUnsaved = () => !!(TD.sel && (TD.saving || TD.subAdding || Object.values(TD.subBusy || {}).some(Boolean) || todoHasChanges()));
  function todoForceClose() { const wasOver = !!TD.over; todoSubEditEnd(); TD.sel = ''; if (typeof todoFilesReset === 'function') todoFilesReset(); else TD.edFiles = null; TD.dirty = false; TD.draft = null; TD.edMeta = null; todoCleanupWorkspace(); const previous = todoReturnFocus; todoReturnFocus = null; if (!wasOver) renderMain(); if (previous?.element?.isConnected) previous.element.focus(); else { const candidates = [...root.querySelectorAll('[data-act]')]; (candidates.find(x => x.dataset.act === previous?.act && (!previous.id || x.dataset.id === previous.id)) || root.querySelector('[data-act=tdNew]'))?.focus(); } }
  function todoAskClose() {
    closeOverlay(); S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="tdAskStay"><div class="dlg" data-stop="1" role="alertdialog" aria-label="저장하지 않은 변경" style="width:min(440px,94vw)"><h2 class="u-mt-0">저장할까요?</h2><p>고친 내용이 아직 저장되지 않았습니다.</p><div class="acts u-jc-flex-end"><button class="btn" data-act="tdAskStay">계속 편집</button><button class="btn danger" data-act="tdAskDiscard">저장 안 함</button><button class="btn primary" data-act="tdAskSave">저장</button></div></div></div>`;
    setTimeout(() => $('#overlay [data-act="tdAskSave"]')?.focus(), 30);
  }
  HOME_ACTS.tdClose = () => { if (TD.saving || TD.subAdding || Object.values(TD.subBusy || {}).some(Boolean)) return; if (todoHasChanges()) { todoAskClose(); return; } todoForceClose(); };
  HOME_ACTS.tdAskStay = () => { closeOverlay(); setTimeout(() => ($('#tdEd #tdeTitle') || $('#tdEd'))?.focus(), 30); };
  HOME_ACTS.tdAskDiscard = () => { if (typeof todoTaskQuit === 'function') todoTaskQuit(); closeOverlay(); todoForceClose(); };
  HOME_ACTS.tdAskSave = async () => { closeOverlay(); TD.dirty = true; await todoSaveEditor(); if (TD.sel && !TD.saving && !TD.dirty && !TD.uncertain && !TD.subEdit && !TD.subRecovery?.length) todoForceClose(); };
  // 편집창 바깥(어두운 배경)을 누르면 닫기. 글을 끌어 고르다 바깥에서 손을 뗀 경우는 닫지 않는다(누르기 시작도 배경일 때만).
  if (typeof root === 'object' && root && root.addEventListener) {
    let tdDownOnBackdrop = false;
    root.addEventListener('mousedown', e => { const t = e.composedPath()[0]; tdDownOnBackdrop = !!(t && t.classList && t.classList.contains('td-workspace')); }, true);
    root.addEventListener('click', e => {
      const t = e.composedPath()[0], was = tdDownOnBackdrop; tdDownOnBackdrop = false;
      if (!was || !t || !t.classList || !t.classList.contains('td-workspace') || !TD.sel || $('#overlay .modal .dlg, #overlay .menu')) return;
      HOME_ACTS.tdClose();
    });
  }
  HOME_ACTS.tdSave = () => todoSaveEditor();
  // 편집기에서 [완료]를 누른 뒤 [저장]이 '다른 곳에서 바뀌었습니다'로 막히지 않게, 비교 기준과 진행률 칸을 방금 저장된 값으로 맞춘다
  function todoEditorSyncDone(id) {
    const t = todoFind(id);
    if (!t || TD.sel !== id || !TD.editBase) return;
    TD.editBase = {...TD.editBase, rate: t.rate, done: t.done, doneDate: t.doneDate};
    const i = $('#tdeRate'); if (i) { i.value = String(t.rate); const o = $('#tdeRateV'); if (o) o.textContent = `${t.rate}%`; }
  }
  HOME_ACTS.tdToggle = (el, v, e) => {
    const id = el.dataset.id, t = todoFind(id); if (!t) return;
    const want = !t.done, run = () => tdToggleRun(id, want);
    return want && typeof donePress === 'function' ? donePress(el, e, run) : run();
  };
  async function tdToggleRun(id, want) {
    const t = todoFind(id); if (!t || t.done === want) return; // 누른 사이 새로 읽혀 이미 바뀌었으면 거꾸로 되돌리지 않는다
    const owner = currentKey, rate = Number(t.rate) || 0;
    const r = await todoToggle(id, want);
    if (currentKey !== owner) return; // 저장하는 사이 계정이 바뀌었으면 새 계정의 되돌리기·목록에 남기지 않는다
    if (!r.ok) { toast(r.text); return; }
    if (typeof todoEditorSyncDone === 'function') todoEditorSyncDone(id);
    if (r.done && t.meta && t.meta.rp) /* 다음 회차가 이미 만들어져 되돌리지 않는다 */ toast(`완료했습니다. 다음 회차(${R.tdRepeatLabel(t.meta.rp)})를 만듭니다.`);
    else if (r.done) { // 되돌리기는 저장이 끝난 뒤에 만들어 바로 그 항목에 붙인다(두 건을 잇달아 끝내도 서로 섞이지 않게)
      pushUndo('완료 처리');
      const u = S.undo.at(-1), src = !!(r.src && r.src.length);
      if (src) u.dmAdd = r.src;
      u.after = async () => { const x = await todoToggle(id, false, rate); if (typeof todoWrapRefresh === 'function') todoWrapRefresh(); return x; };
      toastUndo(src ? '완료했습니다. 연결된 메일·공지도 완료로 표시했습니다.' : '완료했습니다(그룹웨어 ToDo 완료).');
    }
    else toast('완료를 취소했습니다.');
    { const b = typeof root === 'object' && root ? root.querySelector('#tdEd [data-act=tdToggle]') : null; if (b && b.dataset.id === id) { const d = !!r.done; b.classList.toggle('on', d); b.setAttribute('aria-pressed', String(d)); b.classList.remove('is-on'); b.innerHTML = ic('check') + (d ? '완료 취소' : '완료'); } }
  }
  // 삭제 확인은 화면 안의 창으로 받는다(그 버튼을 누른 동작으로 삭제가 허용된다)
  HOME_ACTS.tdDel = el => {
    const t = todoFind(el.dataset.id); if (!t) return;
    if (t.readonly) { toast('다른 사람이 준 ToDo는 그룹웨어에서 처리해 주세요.'); return; }
    closeOverlay(); S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" role="dialog" aria-label="할 일 삭제" style="width:min(460px,94vw)"><h2 class="u-mt-0">할 일 삭제</h2><p>“${esc(t.title)}”을(를) 그룹웨어 ToDo에서 삭제합니다.${(t.checklist || []).length ? ` 체크리스트 ${t.checklist.length}줄도 함께 삭제됩니다.` : ''}${t.meta && t.meta.b && t.meta.b.c ? ' 예산 집행 계획에서도 빠집니다.' : ''}</p><div class="acts u-jc-flex-end"><button class="btn" data-act="closeOverlay">취소</button><button class="btn danger" data-act="tdDelYes" data-id="${esc(t.id)}">삭제</button></div></div></div>`;
    setTimeout(() => $('#overlay [data-act="tdDelYes"]')?.focus(), 30);
  };
  HOME_ACTS.tdDelYes = async el => {
    const id = el.dataset.id; el.disabled = true;
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const r = await todoRemove(id);
    if (typeof overlayLive !== 'function' || overlayLive(mark)) closeOverlay();
    toast(r.ok ? '삭제했습니다.' : r.text);
  };
  HOME_ACTS.tdSubAdd = async () => {
    const i = $('#tdeSub'); const v = i ? i.value.trim() : '';
    if (!v) { i?.focus(); return; }
    if (TD.sel === 'new') { if ((TD.draft?.checklist || []).length >= 30) { TD.subDraft = v; TD.subAddError = '30개까지 추가할 수 있습니다. 입력한 내용은 보존됩니다.'; todoRefreshSections(); return; } TD.subDraft = ''; TD.subAddError = ''; if (i) i.value = ''; TD.draft = {...(TD.draft || {meta: {}}), ...todoDraftFromEditor(), checklist: [...((TD.draft && TD.draft.checklist) || []), v]}; TD.dirty = true; todoRefreshSections(); $('#tdeSub')?.focus(); return; }
    const parent = todoFind(TD.sel); if (!parent || parent.readonly || TD.err || TD.cached || !TD.complete || TD.subAdding || TD.subAddUncertain || Object.values(TD.subBusy || {}).some(Boolean)) return;
    const parentId = TD.sel; TD.subAdding = true; TD.subDraft = v; TD.subAddError = ''; i.disabled = true;
    try { await GW.todoCreate({title: v, parent: parentId}); TD.subDraft = ''; i.value = ''; const ok = await todoLoad({force: true, sweep: false}); if (!ok || TD.err || !TD.complete) { TD.subAddUncertain = true; TD.subAddError = '저장 후 목록을 확인하지 못했습니다. 다시 읽어 주세요.'; } }
    catch (e) { TD.subAddError = todoFail(e, '체크리스트를 저장하지 못했습니다'); if (e && e.code === 'UNKNOWN') TD.subAddUncertain = true; }
    finally { TD.subAdding = false; }
    if (TD.sel === parentId) { const current = $('#tdeSub'); if (current) current.value = TD.subDraft; todoRefreshSections(); $('#tdeSub')?.focus(); }
  };
  // 새 할 일을 쓰는 중 체크리스트를 더할 때 입력한 값을 잃지 않게 보관한다
  function todoDraftFromEditor() { const v = id => (($('#' + id) || {}).value || ''); return {title: v('tdeTitle'), due: v('tdeDue'), start: v('tdeStart'), imp: v('tdeImp') || '0', dday: !!($('#tdeDday') || {}).checked, memo: v('tdeMemo')}; }
  function todoSubEditEnd() { TD.subEdit = null; }
  HOME_ACTS.tdSubEdit = el => {
    if (TD.subEdit) { $('#tdeSubEdit')?.focus(); return; }
    const id = el.dataset.id, parent = todoFind(TD.sel), c = parent?.checklist?.find(x => x.id === id);
    if (!c || parent.readonly || !c.writable || !todoIsGwId(id) || TD.err || TD.cached || !TD.complete || TD.subAdding || TD.subUnknown?.[id] || Object.values(TD.subBusy || {}).some(Boolean)) return;
    todoSubEditEnd(); TD.subEdit = {id, parent: TD.sel, value: c.title, original: c.title};
    todoRefreshSections(); $('#tdeSubEdit')?.focus(); $('#tdeSubEdit')?.select();
  };
  HOME_ACTS.tdSubEditCancel = () => {
    if (!TD.subEdit || TD.subBusy?.[TD.subEdit.id]) return;
    const id = TD.subEdit.id; if (!TD.subUnknown?.[id] && TD.subErrors) delete TD.subErrors[id]; todoSubEditEnd(); todoRefreshSections();
    const button = Array.from($('#tdeCl')?.querySelectorAll('[data-act="tdSubEdit"]') || []).find(x => x.dataset.id === id); button?.focus();
  };
  HOME_ACTS.tdSubEditSave = async () => {
    const ed = TD.subEdit; if (!ed || ed.parent !== TD.sel) return;
    const id = ed.id, parent = todoFind(ed.parent), c = parent?.checklist?.find(x => x.id === id);
    if (!c || parent.readonly || !c.writable || !todoIsGwId(id) || TD.err || TD.cached || !TD.complete || TD.subAdding || TD.subUnknown?.[id] || Object.values(TD.subBusy || {}).some(Boolean)) return;
    const input = $('#tdeSubEdit'), title = (input ? input.value : ed.value).trim(); ed.value = input ? input.value : ed.value;
    TD.subErrors ||= {};
    if (!title) { TD.subErrors[id] = '제목을 입력해 주세요.'; todoRefreshSections(); $('#tdeSubEdit')?.focus(); return; }
    if (title === c.title) { HOME_ACTS.tdSubEditCancel(); return; }
    TD.subBusy ||= {}; TD.subBusy[id] = true; delete TD.subErrors[id]; todoRefreshSections();
    try {
      const current = await GW.todoDetail(id);
      if (String(current.todoName ?? '') !== ed.original) { const conflict = new Error('다른 곳에서 제목이 바뀌었습니다'); conflict.code = 'CONFLICT'; throw conflict; }
      await GW.todoUpdate(id, {title});
      const ok = await todoLoad({force: true, sweep: false});
      if (!ok || TD.err || !TD.complete) { TD.subUnknown ||= {}; TD.subUnknown[id] = true; TD.subErrors[id] = '저장 후 목록을 확인하지 못했습니다. 다시 읽어 주세요.'; }
      else { todoSubEditEnd(); }
    } catch (e) {
      TD.subErrors[id] = e?.code === 'CONFLICT' ? '다른 곳에서 항목이 바뀌었습니다. 다시 읽고 확인해 주세요.' : todoFail(e, '제목을 저장하지 못했습니다');
      if (e?.code === 'UNKNOWN' || e?.code === 'CONFLICT') { TD.subUnknown ||= {}; TD.subUnknown[id] = true; }
    } finally {
      delete TD.subBusy[id]; todoRefreshList(); todoRefreshSections();
      if (TD.sel === ed.parent) { const focus = TD.subEdit ? $('#tdeSubEdit') : Array.from($('#tdeCl')?.querySelectorAll('[data-act="tdSubEdit"]') || []).find(x => x.dataset.id === id); if (focus && !focus.disabled) focus.focus(); }
    }
  };
  HOME_ACTS.tdSubToggle = async el => {
    const id = el.dataset.id, parentId = el.dataset.parent || TD.sel; if (!todoIsGwId(id)) return;
    const parent = todoFind(parentId), c = parent && (parent.checklist || []).find(x => x.id === id); if (!c || parent.readonly || !c.writable) { el.checked = !!c?.done; return; }
    TD.subBusy ||= {}; TD.subErrors ||= {}; if (TD.err || TD.cached || !TD.complete || TD.subAdding || Object.values(TD.subBusy).some(Boolean) || TD.subUnknown?.[id]) { el.checked = !!c.done; return; }
    const hadFocus = root.activeElement === el, inList = !!el.dataset.parent;
    TD.subBusy[id] = true; delete TD.subErrors[id]; el.disabled = true; todoRefreshList(); todoRefreshSections();
    try { await GW.todoSetDone(id, !c.done); const ok = await todoLoad({force: true, sweep: false}); if (!ok || TD.err || !TD.complete) { TD.subUnknown ||= {}; TD.subUnknown[id] = true; TD.subErrors[id] = '저장 후 목록을 확인하지 못했습니다. 다시 읽어 주세요.'; } } catch (e) { TD.subErrors[id] = todoFail(e, '체크 표시를 저장하지 못했습니다'); if (e && e.code === 'UNKNOWN') { TD.subUnknown ||= {}; TD.subUnknown[id] = true; } }
    finally { delete TD.subBusy[id]; todoRefreshList(); todoRefreshSections(); if (hadFocus) { const box = $(inList ? (S.view === 'today' ? '#qlist' : '#tdList') : '#tdeCl'); const next = box && Array.from(box.querySelectorAll('[data-act="tdSubToggle"]')).find(x => x.dataset.id === id); if (next && !next.disabled) next.focus(); } }
  };
  HOME_ACTS.tdSubDel = async el => {
    const id = el.dataset.id;
    if (TD.sel === 'new') { TD.dirty = true; const i = Number(id.slice(1)); TD.draft = {...(TD.draft || {}), ...todoDraftFromEditor(), checklist: ((TD.draft && TD.draft.checklist) || []).filter((_, k) => k !== i)}; todoRefreshSections(); return; }
    if (!todoIsGwId(id)) return;
    const parent = todoFind(TD.sel), c = parent?.checklist?.find(x => x.id === id); if (!c || parent.readonly || !c.writable) return;
    TD.subBusy ||= {}; TD.subErrors ||= {}; if (TD.err || TD.cached || !TD.complete || TD.subAdding || Object.values(TD.subBusy).some(Boolean) || TD.subUnknown?.[id]) return; TD.subBusy[id] = true; todoRefreshSections();
    try { await GW.todoDelete(id); const ok = await todoLoad({force: true, sweep: false}); if (!ok || TD.err || !TD.complete) { TD.subUnknown ||= {}; TD.subUnknown[id] = true; TD.subErrors[id] = '삭제 후 목록을 확인하지 못했습니다. 다시 읽어 주세요.'; } } catch (e) { TD.subErrors[id] = todoFail(e, '지우지 못했습니다'); if (e && e.code === 'UNKNOWN') { TD.subUnknown ||= {}; TD.subUnknown[id] = true; } }
    finally { delete TD.subBusy[id]; todoRefreshSections(); }
  };
  // 편집기의 선택 칸(반복 방식)과 찾기 입력
  function todoChange(t) {
    if (/^tdeBulk(Due|Imp)$/.test(t.id || '')) { if (typeof todoBulkPreview === 'function') todoBulkPreview(); return; }
    if (t.id === 'tdeFiles') {
      if (TD.saving) return;
      TD.edAdd = Array.from(t.files || []); todoFilesSync(); TD.dirty = true;
      const hint = $('#tdeFilesHint'); if (hint) hint.innerHTML = todoFilesHint(todoFind(TD.sel));
      return;
    }
    if (t.id === 'tdeSwap') {
      const file = t.files && t.files[0], x = (TD.fileView?.files || []).find(f => f.sn === t.dataset.sn);
      if (TD.saving || !file || !x) return;
      TD.edDrop = [...(TD.edDrop || []).filter(y => y.sn !== x.sn), {sn: x.sn, name: x.name, swap: file}]; todoFilesSync(); TD.dirty = true; todoFilesRefresh();
      return;
    }
    if (t.id === 'tdQuickDue') { t.dataset.userSet = '1'; return; }
    if (/^bp/.test(t.id) && typeof bpChange === 'function') { bpChange(t); return; }
    if (t.id === 'tdeDday') { t.dataset.userSet = '1'; if (typeof todoDdaySyncUi === 'function') todoDdaySyncUi(); TD.dirty = true; return; }
    if (t.id === 'tdeDue') { if (typeof todoDdaySyncUi === 'function') todoDdaySyncUi({autoCheck: true}); TD.dirty = true; return; }
    if (t.id === 'tdeRep') { const v = t.value; const w = $('#tdeRepW'), m = $('#tdeRepM'); if (w) w.hidden = v !== 'w'; if (m) m.hidden = v !== 'm'; TD.dirty = true; return; }
    if (t.id === 'tdeBud') { const d = $('#tdeBudDate'); if (d && !d.value) { d.value = (($('#tdeDue') || {}).value || ''); if (typeof dateFieldSync === 'function') dateFieldSync('tdeBudDate'); } TD.dirty = true; return; }
    if (t.id === 'tdeSubEdit') { if (TD.subEdit) TD.subEdit.value = t.value; return; }
    if (t.id === 'tdQ') { TD.q = t.value; todoRefreshList(); return; }
    if (t.id === 'tdSort' && R.TD_SORTS.some(s => s[0] === t.value)) { if (!todoCanChangeView()) { t.value = TD.sort; return; } TD.sort = t.value; todoPrefsSave(); renderMain(); root.querySelector('#tdSort')?.focus(); return; }
    if (t.id === 'tdImpF' && (t.value === 'all' || R.TD_IMPS.some(s => s[0] === t.value))) { if (!todoCanChangeView()) { t.value = TD.imp; return; } TD.imp = t.value; todoPrefsSave(); renderMain(); root.querySelector('#tdImpF')?.focus(); return; }
    if (t.id === 'tdDoneSpan' && ['week', 'month', 'all'].includes(t.value)) { if (!todoCanChangeView()) { t.value = TD.doneSpan; return; } TD.doneSpan = t.value; todoPrefsSave(); renderMain(); root.querySelector('#tdDoneSpan')?.focus(); return; }
    if (todoDirtyField(t.id)) TD.dirty = true;
  }
  function todoInput(t, composing = false) {
    if (t.id === 'tdQ') { if (!composing) { TD.q = t.value; todoRefreshList(); } return; }
    if (/^tdeBulk/.test(t.id || '')) { if (typeof todoBulkPreview === 'function') todoBulkPreview(); return; }
    if (/^tdeFx/.test(t.id || '')) { if (typeof todoFixInput === 'function') todoFixInput(t); return; }
    if ((t.id === 'tdeBiz' || t.id === 'tdeDet') && typeof todoTitleSync === 'function') todoTitleSync();
    if (t.id === 'tdeRate') { const o = $('#tdeRateV'); if (o) o.textContent = t.value + '%'; }
    if (t.id === 'tdeHours') t.dataset.changed = '1';
    if (t.id === 'tdeLinkQ') { TD.linkQ = t.value; const box = $('#tdeLinkC'); if (box && typeof todoLinkFoundHtml === 'function') box.innerHTML = todoLinkFoundHtml(t.value); return; } // 입력칸은 그대로 두고 결과만 바꾼다(한글 조합이 끊기지 않게)
    if (t.id === 'tdeMemo' && !composing && typeof todoMemoLinksRefresh === 'function') todoMemoLinksRefresh();
    if (todoDirtyField(t.id)) TD.dirty = true;
  }
  function todoEnter(t) {
    if (t.id === 'tdQuick') { todoQuickAdd(); return true; }
    if (t.id === 'tdeSub') { HOME_ACTS.tdSubAdd(); return true; }
    if (t.id === 'tdeLinkQ') { HOME_ACTS.tdLinkFind(); return true; }
    if (t.id === 'tdePerson') { HOME_ACTS.tdPpAdd(); return true; }
    return false;
  }
  // 다른 PC·모바일에서 바꾼 것을 따라잡는다: 창으로 돌아올 때(1분 넘게 지났으면)와 5분마다
  // destroy()에서 이 타이머·리스너를 끊어 새 버전으로 바꿔 끼운 뒤 옛 화면이 5분마다 그룹웨어를 다시 읽지 않게 한다.
  let onTodoVisible = null;
  let todoSyncTimer = 0;
  if (typeof document === 'object' && typeof setInterval === 'function' && typeof root === 'object') {
    onTodoVisible = () => { if (document.visibilityState === 'visible' && TD.lastLoad && Date.now() - TD.lastLoad > 60000) todoLoad({force: true}); };
    document.addEventListener('visibilitychange', onTodoVisible);
    todoSyncTimer = setInterval(() => { if (document.visibilityState === 'visible' && todoGwOk() && S.a) todoLoad({force: true}); }, 5 * 60000);
    setTimeout(() => { if (todoGwOk()) todoLoad({force: true}); }, 2500);
  }
  // 첫 로그인처럼 그룹웨어 화면이 늦게 떠서 위의 첫 읽기가 실패했거나 아직 한 번도 읽지 못했으면, 자료 읽기가 성공한 바로 이때 개인 할 일도 읽는다.
  // (예전에는 저장해 둔 목록이 있으면 새로 읽지 않아, 할 일 화면에서 직접 읽기 버튼을 눌러야 했다.)
  function todoAfterRefresh() { if (todoGwOk() && !TD.busy && (!TD.lastLoad || TD.err)) todoLoad({force: true, sweep: false}).catch(() => {}); }
