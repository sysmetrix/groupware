// GW 비서 · 할 일 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 는 이 이름들을 HOME_ACTS 로 넘기기만 한다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // 메모 속 그룹웨어 주소를 새 탭으로 연다. 같은 출처의 주소만 열고, 막히면 알린다. 고치던 내용은 그대로 남는다.
  HOME_ACTS.tdMemoLinkTab = (el) => {
    const link = R.tdMemoLinks(el.dataset.url || '', location.origin)[0];
    if (!link) { toast('허용되지 않은 주소는 열지 않습니다.'); return; }
    const w = window.open(link.url, '_blank');
    if (!w) { toast('새 탭이 막혔습니다. 팝업 허용 후 다시 눌러 주세요.'); return; }
    try { w.opener = null; } catch {}
  };
  // 메모 속 바깥 웹사이트 주소. 그룹웨어 화면을 넘겨주지 않도록 opener·참조 주소 없이 연다(그래서 막혔는지는 알 수 없다).
  HOME_ACTS.tdMemoWebTab = (el) => {
    const link = R.tdMemoLinks(el.dataset.url || '', location.origin, {web: true})[0];
    if (!link || link.kind !== 'web') { toast('열 수 없는 주소입니다.'); return; }
    window.open(link.url, '_blank', 'noopener,noreferrer');
  };
  HOME_ACTS.boardDoneAll = () => { boardDoneAll = !boardDoneAll; boardRefresh(); $('[data-act="boardDoneAll"]')?.focus({preventScroll: true}); };
  HOME_ACTS.markDone = (el, v, e) => { e.stopPropagation(); const k = el.dataset.k; return donePress(el, e, () => markDoneKeys([k])); };
  HOME_ACTS.rmSnooze = (el) => { snooze([el.dataset.k]); closeOverlay(); };
  HOME_ACTS.rmTodo = (el) => { const x = S.a.actions.find(a => a.key === el.dataset.k); closeOverlay(); if (x) addTodo(x.title, x.deadline && x.deadline.date || '', x.kind, x.url, x.key); };
  HOME_ACTS.rmHide = (el) => { hide([el.dataset.k]); closeOverlay(); };
  HOME_ACTS.unhide = (el, v, e) => { e.stopPropagation(); unhideKeys([el.dataset.k]); };
  HOME_ACTS.rmDone = (el) => { closeOverlay(); markDoneKeys([el.dataset.k]); };
  // 선택 키: 그룹웨어 업무는 업무 키, 개인 ToDo는 'td:<id>'. 그룹웨어용 일괄 처리는 앞의 것만 쓴다.
  const multiGwKeys = () => [...S.multi].filter(k => !String(k).startsWith('td:'));
  const multiTdIds = () => [...S.multi].filter(k => String(k).startsWith('td:')).map(k => String(k).slice(3));
  HOME_ACTS.batchDone = (el) => { markDoneKeys(multiGwKeys()); };
  HOME_ACTS.batchHide = (el) => { hide(multiGwKeys()); };
  HOME_ACTS.batchSnooze = (el) => { snooze(multiGwKeys()); };
  HOME_ACTS.batchTodo = (el) => { if (typeof todoGwOk === 'function' && todoGwOk() && typeof todoAddFrom === 'function') { const keys = multiGwKeys(); S.multi.clear(); (async () => { let ok = 0; for (const k of keys) { const x = S.a.actions.find(a => a.key === k); if (!x) continue; const r = await todoAddFrom({title: x.title, due: x.deadline && x.deadline.date || '', source: x.kind, url: x.url, key: k, link: {t: x.type === 'mail' ? 'mail' : 'doc', k, ti: String(x.title || '').slice(0, 80), u: x.url || undefined}}); if (r.ok) { ok++; S.plan[k] = S.plan[k] || 'today'; } } saveLocal(); refreshQueue(); toast(`${ok}건을 그룹웨어 ToDo에 넣었습니다${ok < keys.length ? ` (${keys.length - ok}건 실패)` : ''}.`); })(); return; } else { const keys = multiGwKeys(); pushUndo(`${keys.length}건 할 일로`); for (const k of keys) { const x = S.a.actions.find(a => a.key === k); if (x) { if (!S.todos.some(t => t.key === k && t.status !== 'done')) S.todos.unshift({id: uid(), title: x.title, due: x.deadline && x.deadline.date || '', status: 'todo', source: x.kind, url: x.url, key: k, at: Date.now()}); S.plan[k] = S.plan[k] || 'today'; } } S.multi.clear(); saveLocal(); refreshQueue(); toastUndo(`${keys.length}건을 할 일에 넣었습니다.`); return; } };
  HOME_ACTS.batchFocus = (el) => { startFocus(multiGwKeys()); S.multi.clear(); };
  // 개인 ToDo: 끝냄·다음 근무일로(기한이 오늘이거나 경과한 것만). 건마다 결과를 세어 알리고, 성공한 것은 되돌릴 수 있다. 반복 ToDo의 끝냄은 다음 회차가 만들어지므로 되돌리지 않는다.
  HOME_ACTS.batchTdDone = async () => {
    const ts = multiTdIds().map(todoFind).filter(t => t && t.canProgress && !t.done);
    if (!ts.length) { toast('완료 처리할 수 있는 개인 할 일이 없습니다.'); return; }
    S.multi.clear(); refreshQueue(); if (typeof todoRefreshList === 'function') todoRefreshList();
    const ok = [], owner = currentKey; let text = '';
    for (const t of ts) { const rate = Number(t.rate) || 0, r = await todoToggle(t.id, true); if (currentKey !== owner) return; if (r.ok) ok.push({id: t.id, rate, src: r.src || [], rep: !!(t.meta && t.meta.rp)}); else text = r.text; }
    if (!ok.length) { toast(text); return; }
    const back = ok.filter(x => !x.rep), msg = `개인 ${ok.length}건을 완료했습니다${ok.length < ts.length ? ` (${ts.length - ok.length}건 실패)` : ''}.`;
    if (!back.length) { toast(msg); return; }
    pushUndo(`개인 ${back.length}건 완료`);
    const u = S.undo.at(-1), keys = back.flatMap(x => x.src); if (keys.length) u.dmAdd = keys;
    u.after = async () => { let bad = 0; for (const x of back) { const r = await todoToggle(x.id, false, x.rate); if (currentKey !== owner) return r; if (!r.ok) bad++; } return bad ? {ok: false, text: `${bad}건은 완료를 해제하지 못했습니다.`} : {ok: true}; };
    toastUndo(msg);
  };
  async function todoLaterRun(ts, skipped = 0) {
    if (TD.laterBusy) { toast('앞의 할 일을 저장하는 중입니다. 저장이 완료된 뒤 다시 눌러 주세요.'); return; } TD.laterBusy = true;
    try {
      const tm = typeof todoLaterDay === 'function' ? todoLaterDay().due : todoAddDays(today(), 1), ok = [], owner = currentKey; let text = '';
      for (const t of ts) { const was = {id: t.id, due: t.due, start: t.start || ''}, r = await todoSave(t.id, todoLaterPatch(t, tm)); if (currentKey !== owner) return; if (r.ok) ok.push(was); else text = r.text; }
      if (!ok.length) { toast(text || '기한을 바꾸지 못했습니다.'); return; }
      pushUndo(`개인 ${ok.length}건 기한 연기`);
      S.undo.at(-1).after = async () => { let bad = 0; for (const w of ok) { const r = await todoSave(w.id, {due: w.due, start: w.start}); if (currentKey !== owner) return {ok: false, text: '계정이 바뀌어 뒤이은 처리를 멈췄습니다.'}; if (!r.ok) bad++; } if (typeof todoWrapRefresh === 'function') todoWrapRefresh(); return bad ? {ok: false, text: `${bad}건은 기한을 되돌리지 못했습니다.`} : {ok: true}; };
      toastUndo(`개인 ${ok.length}건의 기한을 ${tm.slice(5).replace('-', '/')}로 미뤘습니다${ok.length < ts.length ? ` (${ts.length - ok.length}건 실패)` : ''}${skipped ? ` (${skipped}건은 기한이 내일 이후라 제외)` : ''}.`);
    } finally { TD.laterBusy = false; }
  }
  HOME_ACTS.tdLater = (el, v, e) => { e.stopPropagation(); const t = todoFind(el.dataset.id); if (t && todoCanLater(t)) todoLaterRun([t]); else toast('기한이 오늘이거나 경과한 할 일만 연기할 수 있습니다.'); };
  HOME_ACTS.batchTdLater = () => {
    const all = multiTdIds().map(todoFind).filter(Boolean), ts = all.filter(todoCanLater);
    if (!ts.length) { toast('기한을 연기할 수 있는 할 일이 없습니다(기한이 오늘이거나 경과한 것만).'); return; }
    S.multi.clear(); refreshQueue(); if (typeof todoRefreshList === 'function') todoRefreshList(); todoLaterRun(ts, all.length - ts.length);
  };
  HOME_ACTS.focusStart = (el) => { startFocus(); };
  HOME_ACTS.focusList = (el) => { const l = S.a.approval.lists[S.apTab]; const ks = [...((l && l.docs) || []), ...(S.apMore[S.apTab] || [])].map(d => `doc:${S.apTab}:${d.docId}`).filter(k => S.a.actions.some(a => a.key === k)); if (!ks.length) { toast('이 목록의 문서는 처리할 일로 분류되지 않았습니다. 행의 버튼으로 하나씩 여세요.'); return; } startFocus(ks); };
  HOME_ACTS.focusNext = (el) => { focusNext(true); };
  HOME_ACTS.focusSkip = (el) => { if (S.focus && !S.focus.busy && leavePane()) { S.focus.results[S.focus.keys[S.focus.i]] = 'skip'; if (S.focus.i >= S.focus.keys.length - 1) finishFocus(); else { S.focus.i++; focusOpen(); } } };
  HOME_ACTS.focusPrev = (el) => { focusPrev(); };
  HOME_ACTS.focusStop = (el) => { stopFocus(); };
  HOME_ACTS.todoFromSel = (el) => { const t = selInfo(); const x = selectedAction(); addTodo(t.title, x && x.deadline && x.deadline.date || '', x ? x.kind : 'GW 비서 항목', t.url, x ? x.key : ''); };
  HOME_ACTS.todoFromExtract = (el) => { const nx = S.pane.extract && R.nextDeadline(S.pane.extract.deadlines); const t = selInfo(); if (nx) addTodo(t.title, nx.date, '원문 기한 자동 추출', t.url); };
  HOME_ACTS.boardCard = (el, v, e) => { const path = e.composedPath(); const k = el.dataset.k; if (path.some(n => n && n.tagName === 'BUTTON')) return; if (k.startsWith('todo:') && /^td\d+$/.test(k.slice(5)) && typeof todoOpen === 'function') { todoOpen(k.slice(5)); return; } if (k.startsWith('todo:')) { const t = S.todos.find(x => `todo:${x.id}` === k); if (t && t.url) { S.sel = {type: 'frame', title: t.title, url: t.url}; openUrl(t.url, {title: t.title}); } } else { if (go('today')) selectAction(k, {openDocument: true}); } };
  HOME_ACTS.addTodo = (el) => { addTodoFromInput(); };
  HOME_ACTS.todoDel = (el) => { if (/^td\d+$/.test(el.dataset.id || '') && HOME_ACTS.tdDel) { HOME_ACTS.tdDel(el); return; } const t = S.todos.find(x => x.id === el.dataset.id); if (!t) return; pushUndo('할 일 삭제'); S.todos = S.todos.filter(x => x.id !== t.id); delete S.plan[`todo:${t.id}`]; saveLocal(); renderMain(); renderNav(); toastUndo(`"${t.title.slice(0, 20)}" 할 일을 지웠습니다.`); };
  HOME_ACTS.boardBy = (el, v) => { TD.boardBy = v === 'rate' ? 'rate' : 'plan'; todoPrefsSave(); renderMain(); root.querySelector(`[data-act="boardBy"][data-v="${TD.boardBy}"]`)?.focus(); };
  HOME_ACTS.todoEdit = (el) => { if (/^td\d+$/.test(el.dataset.id || '') && typeof todoOpen === 'function') { todoOpen(el.dataset.id); return; } const t = S.todos.find(x => x.id === el.dataset.id); if (!t) return; (async () => { let values = [t.title, t.due || '']; while (true) { const v = await askForm({title: '할 일 수정', fields: [{label: '할 일 내용', value: values[0]}, {label: '기한 (예: 11/20 또는 2026-11-20, 비우면 없음)', value: values[1]}]}); if (!v || !v[0]) return; const cur = S.todos.find(x => x.id === t.id); if (!cur) { toast('다른 탭에서 지워진 할 일입니다.'); return; } const due = parseDue(v[1]); if (due === null) { toast(dueError); values = v; continue; } pushUndo('할 일 수정'); cur.title = v[0]; cur.due = due; saveLocal(); renderMain(); renderNav(); toastUndo('할 일을 고쳤습니다.'); return; } })(); };
  HOME_ACTS.focusOpenGate = (el, v, e) => { if (S.focus) { const x = S.a.actions.find(a => a.key === S.focus.keys[S.focus.i]); S.focus.gate = false; if (x) { S.pane.url = x.url; renderPane(); } } };
  // 뒤로·앞으로(NAV_AT, core/views.js): 개인 ToDo의 목록·일정표, 보드를 나누는 기준. 되살릴 때는 저장해 둔 기본 보기를 바꾸지 않는다.
  if (typeof NAV_AT === 'object') Object.assign(NAV_AT, {mytodo: {at: () => TD.view || 'list', put: v => { TD.view = v; }}, board: {at: () => boardBy(), put: v => { TD.boardBy = v; }}});
