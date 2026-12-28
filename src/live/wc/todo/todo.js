// GW 비서 · 내 할 일 (v1.17): 그룹웨어 개인 ToDo와 연동되는 할 일 관리.
// 진실의 원천은 그룹웨어 ToDo다(세 PC·모바일에서 같은 목록). 이 PC에는 화면을 빨리 그리기 위한 캐시만 둔다.
// 기한·중요는 ToDo 칸, 체크리스트는 하위 ToDo, 반복·예산·연결은 '내용' 끝의 GW 비서 정보 묶음(R.tdMetaCompose)에 담는다.
// 설계: docs/design/todo-budget-plan.md
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const TD = {list: null, at: '', busy: null, err: '', sel: '', filter: 'open', q: '', saving: false, seq: 0, lastLoad: 0, dirty: false, complete: true, notice: '', view: 'list', sort: 'smart', imp: 'all', doneSpan: 'month', kind: '', biz: '', bizName: '', bizAll: false};
  // 보기·정렬·중요도 거르기는 이 PC에 기억한다(그룹웨어 화면의 필터 기억과 같은 방식)
  try { const p = typeof store === 'object' ? store.get('tdPrefs', null) : null; if (p && typeof p === 'object') for (const k of ['view', 'sort', 'imp', 'doneSpan', 'src', 'boardBy']) if (typeof p[k] === 'string') TD[k] = p[k]; } catch {}
  const todoPrefsSave = () => { try { store.set('tdPrefs', {view: TD.view, sort: TD.sort, imp: TD.imp, doneSpan: TD.doneSpan, src: TD.src || 'all', boardBy: TD.boardBy || 'plan'}); } catch {} };
  if (TD.view === 'kanban') { TD.view = 'list'; TD.boardBy = 'rate'; } // 예전 '진행률 보드' 선택은 [보드]의 진행률 기준으로 옮긴다
  // 할 일 화면의 '전체·그룹웨어' 선택은 다음에 열 때도 이어 간다(검색어·거르기는 숨은 조건이 되므로 기억하지 않는다).
  function todoSrcRemember(src) { TD.src = src === 'gw' ? 'gw' : 'all'; todoPrefsSave(); }
  const todoGwOk = () => !!(typeof GW === 'object' && GW && typeof GW.todoList === 'function' && typeof R === 'object' && typeof R.tdFromGw === 'function');
  const todoIsGwId = id => /^td\d+$/.test(String(id || ''));
  // 예전 버전에서 이 PC에만 저장한 할 일(그룹웨어 ToDo로 옮기기 전)
  const todoLegacy = () => { try { const l = store.get('todosLegacy', null); return Array.isArray(l) ? l.filter(t => t && t.title && t.status !== 'done') : []; } catch { return []; } };
  (() => {
    try {
      if (typeof store !== 'object' || typeof S !== 'object') return;
      const cur = Array.isArray(S.todos) ? S.todos.filter(t => t && !todoIsGwId(t.id)) : [];
      if (cur.length && !store.get('todosLegacy', null)) store.set('todosLegacy', cur);
      const c = store.get('gwTodoCache', null);
      if (c && Array.isArray(c.items)) { TD.list = c.items.filter(t => !(R && typeof R.tdIsSystemRecord === 'function' && R.tdIsSystemRecord(t))); TD.at = c.at || ''; TD.cached = true; TD.who = currentKey; }
    } catch {}
  })();

  // GW 비서의 다른 화면(보드·달력·할 일 추가)은 S.todos 모양을 쓴다. 그룹웨어 ToDo를 그 모양으로 비춘다.
  function todoMirror() {
    if (!Array.isArray(TD.list)) return;
    // 그룹웨어에 연결되기 전에 이 PC에 넣은 할 일은 버리지 않고 '옮기기' 대상으로 모은다
    try { const local = (S.todos || []).filter(t => t && t.title && !todoIsGwId(t.id) && t.status !== 'done'); if (local.length) { const leg = todoLegacy(), ids = new Set(leg.map(x => x.id)); store.set('todosLegacy', [...leg, ...local.filter(x => !ids.has(x.id))]); } } catch {}
    S.todosGw = true;
    S.todos = TD.list.filter(t => !t.done || !t.doneDate || R.dday(t.doneDate) >= -35).map(t => ({id: t.id, title: t.title, due: t.due || '', status: t.done ? 'done' : 'todo', source: (t.meta && t.meta.src) || '그룹웨어 ToDo', url: (t.meta && t.meta.u) || '', key: (t.meta && t.meta.k) || '', at: Date.parse((t.created || '2000-01-01') + 'T00:00:00+09:00') || 0}));
  }
  const todoCacheSave = () => { try { store.set('gwTodoCache', {at: TD.at, items: (TD.list || []).filter(t => !t.done || (t.doneDate && R.dday(t.doneDate) >= -35)).slice(0, 250).map(t => ({...t, contents: ''}))}); } catch {} }; // 내용 원문은 빼고(메모·정보는 남김) 저장. 캐시 상태에서는 저장하기 전에 새로 읽는다
  // 추가 칸에 쓰던 글이 있으면 화면 전체를 다시 그리지 않는다(5분마다·창으로 돌아올 때 새로 읽으며 글이 지워지던 문제).
  function todoDraftTyped() {
    const ids = S.view === 'mytodo' ? ['tdQuick'] : S.view === 'board' ? ['tdTitle', 'tdDue'] : S.view === 'today' ? ['tdTitle', 'tdQuick'] : [];
    return !TD.adding && (ids.some(id => String(($('#' + id) || {}).value || '').trim()) || (S.view === 'mytodo' && todoQuickHasChoice()));
  }
  function todoQuickHasChoice() { return !!(($('#tdQuickDue') || {}).dataset?.userSet || ((($('#tdQuickImp') || {}).value) || '0') !== '0'); }
  // 화면 전체를 다시 그릴 때 추가 칸의 글·기한·중요도와 커서를 옮겨 준다(core renderMain이 앞뒤로 부른다)
  const TODO_DRAFT_IDS = ['tdQuick', 'tdQuickDue', 'tdQuickImp', 'tdTitle', 'tdDue'];
  function todoDraftKeep() {
    if (TD.adding || (!['tdQuick', 'tdTitle', 'tdDue'].some(id => String(($('#' + id) || {}).value || '').trim()) && !todoQuickHasChoice())) return null;
    const f = root.activeElement, out = {view: S.view, v: {}, focus: f && TODO_DRAFT_IDS.includes(f.id) ? {id: f.id, s: f.selectionStart, e: f.selectionEnd} : null};
    for (const id of TODO_DRAFT_IDS) { const i = $('#' + id); if (i) out.v[id] = {value: i.value, set: i.dataset && i.dataset.userSet}; }
    return out;
  }
  function todoDraftPut(k) {
    if (!k || k.view !== S.view) return;
    for (const [id, x] of Object.entries(k.v)) {
      const i = $('#' + id); if (!i) continue;
      i.value = x.value; if (x.set && i.dataset) i.dataset.userSet = x.set;
      if (id === 'tdQuickDue' && typeof dateFieldSync === 'function') dateFieldSync(id);
    }
    if (typeof todoAddHintSync === 'function') todoAddHintSync();
    const i = k.focus && $('#' + k.focus.id);
    if (i) { i.focus({preventScroll: true}); try { if (k.focus.s !== null && k.focus.s !== undefined) i.setSelectionRange(k.focus.s, k.focus.e); } catch { /* 커서가 없는 칸 */ } }
  }
  function todoRerender() {
    try {
      if (typeof renderNav === 'function') renderNav();
      if (S.view === 'mytodo') { if (TD.sel || todoDraftTyped()) todoRefreshList(); else renderMain(); }
      else if (S.view === 'board' && todoDraftTyped()) { if (typeof boardRefresh === 'function') boardRefresh(); }
      else if (['board', 'calendar'].includes(S.view)) renderMain();
      else if (S.view === 'today' && S.todoSrc !== 'gw' && typeof refreshQueue === 'function') refreshQueue();
      else if (S.view === 'home' && typeof homePartialRefresh === 'function') homePartialRefresh();
      else if (S.view === 'budget' && S.budget && S.budget.budgetTab === 'plan') renderMain();
      if (typeof flowPaneSync === 'function') flowPaneSync();
    } catch (e) { logError('todo.render', e.message); }
  }
  // force: 쓰기 직후처럼 반드시 새 목록이 필요할 때. 읽는 중이면 그 뒤에 한 번 더 읽는다(낡은 목록을 돌려주지 않게).
  // sweep: 반복 다음 회차 만들기. 브리핑·대화 같은 조회 경로는 false로 불러 쓰기를 하지 않는다.
  async function todoLoad({force = false, sweep = true} = {}) {
    if (!todoGwOk()) return;
    if (TD.busy) { if (!force) return TD.busy; if (!TD.next) TD.next = TD.busy.then(() => { TD.next = null; return todoLoad({force: true, sweep}); }); return TD.next; }
    if (!force && TD.lastLoad && Date.now() - TD.lastLoad < 20000) return;
    const owner = currentKey, seq = ++TD.seq;
    TD.busy = (async () => {
      try {
        const t0 = Date.now(), r = await GW.todoList();
        if (owner !== currentKey || seq !== TD.seq) return;
        const all = r.todos.filter(x => Number(x.todoLevel) <= 1).map(todoNorm);
        // v1.74: 확인 기록 ToDo 는 목록·알림·주간 실적에 넣지 않고 확인 표시 맞추기에만 쓴다(v1.95: 정책 동향 설정 기록도 같이 뺀다)
        TD.list = all.filter(t => !R.tdIsSystemRecord(t));
        try { if (typeof doneSyncIngest === 'function') doneSyncIngest(all, r.complete !== false); } catch (e) { logError('done.sync', e.message); }
        try { if (typeof policySyncIngest === 'function') policySyncIngest(all, r.complete !== false); } catch (e) { logError('policy.sync', e.message); }
        try { if (typeof favSyncIngest === 'function') favSyncIngest(all, r.complete !== false, t0); } catch (e) { logError('fav.sync', e.message); }
        const ck = typeof contractNote === 'function' ? contractNote('todoList', r) : typeof R.contractCheckOnDemand === 'function' ? R.contractCheckOnDemand('todoList', r) : {ok: true};
        TD.who = owner; TD.at = r.at; TD.err = ''; TD.complete = r.complete !== false; TD.lastLoad = Date.now(); TD.cached = false; TD.notice = ck.ok ? '' : (typeof R.contractMessage === 'function' ? R.contractMessage(ck) : '');
        todoMirror(); todoCacheSave(); saveLocal();
        if (sweep && TD.complete) { await todoRepeatSweep(); await todoDdayWeekSweep(); }
        if (owner !== currentKey) return;
        todoAlertSweep();
        if (typeof docTitlePrefetch === 'function') docTitlePrefetch(TD.list);
        return true;
      } catch (e) { if (owner === currentKey) { TD.err = String(e.message || e); if (!(e && e.code === 'APP_NOT_LOADED')) logError('todo.load', TD.err); } } // 화면이 덜 뜬 것은 다음 읽기에서 풀린다
      finally { TD.busy = null; todoRerender(); }
    })();
    return TD.busy;
  }
  const todoNorm = x => { const t = R.tdFromGw(x); if (!t.mine || t.project) { t.meta = {}; t.readonly = true; } return t; };
  const todoFind = id => (TD.list || []).find(t => t.id === id);
  const todoErr = e => { const m = String((e && e.message) || e || ''); return m.length > 120 ? m.slice(0, 120) + '…' : m; };
  const todoFail = (e, h) => (e && e.code === 'UNKNOWN' ? '통신 오류 또는 응답 지연으로 반영됐는지 확인하지 못했습니다. 새로 조회한 목록을 먼저 확인해 주세요.' : `${h}: ${todoErr(e)}`);
  const todoYmd = iso => String(iso || '').replace(/-/g, '');

  // 날짜 칸은 모든 화면이 함께 쓰는 날짜 고르기(57번 조각)를 쓴다. 값은 ISO, 버튼에는 날짜와 요일.
  function todoDateField(id, value, label, disabled = '') {
    return typeof dateField === 'function' ? dateField(id, value, label, {clear: true, empty: '날짜 없음', disabled: !!disabled, minOf: id === 'tdeDue' ? 'tdeStart' : '', maxOf: id === 'tdeStart' ? 'tdeDue' : ''}) : '';
  }

  // ---------- 쓰기(모두 그룹웨어 ToDo로) ----------
  // 사용 기록(할 일 저장): 그룹웨어에 보낸 할 일 하나가 시작 한 번이다. 저장 뒤 다시 읽은 목록에 넣은 값이 그대로 있을 때만 완료(done)로 적는다.
  // 입력 안내(글자 수·기한 순서)와 바뀐 것이 없는 저장은 세지 않는다. 체크리스트 한 줄·완료 표시·지우기도 세지 않는다.
  const todoTask = () => (typeof usageTask === 'function' ? usageTask('todo') : () => {});
  const todoTaskErr = e => (e && e.code === 'UNKNOWN' ? 'unsure' : 'fail');
  // 저장하지 않고 버렸을 때. 저장을 눌렀다가 실패한 것을 버리면 이미 실패로 적혔으므로 다시 세지 않는다.
  function todoTaskQuit() { if (!TD.saveTried) todoTask()('quit'); }
  // want 에 있는 칸만 다시 읽은 할 일과 비교한다. 목록에 없는 값(투입공수 등)은 확인하지 못한 것으로 본다.
  function todoReadBack(read, id, want) {
    const t = read === true && !TD.err ? todoFind(id) : null;
    if (!t) return 'unsure';
    const flat = x => String(x || '').replace(/\s+/g, ' ').trim(), text = x => String(x || '').replace(/\r\n/g, '\n').trim();
    const same = {title: v => flat(t.title) === flat(v), due: v => (t.due || '') === (v || ''), start: v => (t.start || '') === (v || ''), contents: v => text(t.contents) === text(v),
      imp: v => String(t.imp) === String(v), rate: v => Number(t.rate) === Number(v), dday: v => !!t.dday === !!v, files: v => Number(t.files) === v,
      manHour: v => t.manHour != null && Number(t.manHour || 0) === Number(v || 0), checklist: v => v.every(x => (t.checklist || []).some(c => flat(c.title) === flat(x)))};
    try { return Object.entries(want).every(([k, v]) => v === undefined || same[k](v)) ? 'done' : 'unsure'; } catch { return 'unsure'; } // 세는 일이 저장 결과를 바꾸면 안 된다
  }
  // 만들기: 체크리스트는 하위 ToDo로 이어서 만든다. 결과를 그대로 돌려준다(하지 않은 일을 했다고 하지 않음).
  async function todoCreate({title, due = '', start = '', important = false, importance, dday = true, manHour = '', memo = '', meta = {}, checklist = [], files} = {}) {
    if (!todoGwOk()) { if (typeof usageTask === 'function') usageTask('todo')('fail'); return {ok: false, text: '그룹웨어 ToDo에 연결하지 못했습니다. 그룹웨어를 새로고침한 뒤 다시 시도하세요.'}; }
    if (checklist.filter(Boolean).length > 30) return {ok: false, text: '체크리스트는 한 번에 30개까지 저장할 수 있습니다. 항목을 줄인 뒤 다시 저장해 주세요.'};
    const c = R.tdMetaCompose(memo, meta);
    if (!c.ok) return {ok: false, text: `메모와 정보가 너무 깁니다(${c.length}자, 1,500자까지).`};
    const end = typeof usageTask === 'function' ? usageTask('todo') : null;
    try {
      const r = await GW.todoCreate({title, due: todoYmd(due), start: todoYmd(start), contents: c.text, important, importance, dday, manHour, files});
      if (!dday && due && r && r.id) todoDdayMarkSeen(r.id, due); // 끈 채로 만든 D-day를 이어지는 자동 켜기가 다시 켜지 않게 먼저 적는다
      let subFail = 0, subUnk = 0;
      const remaining = [];
      for (const s of checklist.filter(Boolean)) { try { await GW.todoCreate({title: s, parent: r.id}); } catch (e) { remaining.push({title: s, uncertain: e && e.code === 'UNKNOWN'}); if (e && e.code === 'UNKNOWN') subUnk++; else subFail++; logError('todo.sub', e.message); } }
      const read = await todoLoad({force: true});
      if (end) end(subFail ? 'fail' : subUnk ? 'unsure' : todoReadBack(read, r.id, {title, due, start: start || due, contents: c.text, imp: importance !== undefined && importance !== null && importance !== '' ? importance : important ? '2' : '0', dday: !!dday && !!due, manHour: manHour || undefined, files: files?.length || undefined, checklist: checklist.filter(Boolean)}));
      const subMsg = [subFail && `체크리스트 ${subFail}줄은 저장하지 못했습니다`, subUnk && `체크리스트 ${subUnk}줄은 반영 여부를 확인하지 못했습니다(목록에서 먼저 확인)`].filter(Boolean);
      return {ok: true, id: r.id, subFail, subUnk, remaining, text: subMsg.length ? `만들었지만 ${subMsg.join(', ')}.` : ''};
    } catch (e) { if (end) end(todoTaskErr(e)); logError('todo.create', e.message); if (e && e.code === 'UNKNOWN') { todoLoad({force: true}); return {ok: false, uncertain: true, text: '저장 여부를 확인하지 못했습니다. 목록에서 확인한 뒤 편집기를 닫고 다시 시도하세요.'}; } return {ok: false, text: '할 일을 그룹웨어에 저장하지 못했습니다: ' + todoErr(e)}; }
  }
  // 고치기. 중요도·진행률은 그룹웨어 화면처럼 전용 호출로 따로 저장한다(첨부가 있는 ToDo·받은 ToDo도 된다).
  async function todoSave(id, {title, due, start, important, importance, rate, dday, manHour, memo, meta, files, removeSns} = {}) {
    if (TD.cached || !TD.lastLoad) await todoLoad({force: true});
    const t = todoFind(id), owner = currentKey;
    if (!t) { if (typeof usageTask === 'function') usageTask('todo')('fail'); return {ok: false, text: '목록에서 이 할 일을 찾지 못했습니다. 새로 고친 뒤 다시 시도하세요.'}; }
    const doneToo = () => { if (rateChg && Number(rate) >= 100 && typeof todoDoneSource === 'function') todoDoneSource(t, owner); };
    const impWant = importance !== undefined ? String(importance) : important !== undefined ? (important ? (t.imp !== '0' ? t.imp : '2') : '0') : undefined;
    const impChg = impWant !== undefined && impWant !== t.imp, rateChg = rate !== undefined && Number(rate) !== Number(t.rate);
    const bodyChg = !!files?.length || !!removeSns?.length || manHour !== undefined || [title, due, start, dday, memo, meta].some(v => v !== undefined) && (title !== undefined && title !== t.title || due !== undefined && due !== (t.due || '') || start !== undefined && start !== (t.start || '') || dday !== undefined && !!dday !== !!t.dday || memo !== undefined || meta !== undefined);
    if (t.readonly && (impChg || bodyChg)) return {ok: false, text: '다른 사람이 준 ToDo나 프로젝트 ToDo는 진행률·완료만 바꿀 수 있습니다. 나머지는 그룹웨어에서 고쳐 주세요.'};

    if (!bodyChg) {
      if (!impChg && !rateChg) return {ok: true};
      const end = typeof usageTask === 'function' ? usageTask('todo') : null;
      try {
        if (impChg) await GW.todoSetImportance(id, impWant);
        if (rateChg) { await GW.todoSetProgress(id, Number(rate)); doneToo(); }
        const read = await todoLoad({force: true});
        if (end) end(todoReadBack(read, id, {imp: impChg ? impWant : undefined, rate: rateChg ? rate : undefined}));
        return {ok: true};
      } catch (e) { if (end) end(todoTaskErr(e)); logError('todo.save', e.message); await todoLoad({force: true}); return {ok: false, text: todoFail(e, '그룹웨어에 저장하지 못했습니다')}; }
    }
    if ((memo !== undefined || meta !== undefined) && t.broken) return {ok: false, text: '그룹웨어에서 GW 비서 정보 줄이 바뀌어 메모·반복·예산을 고칠 수 없습니다. 그룹웨어에서 내용 칸을 확인해 주세요.'};
    const patch = files?.length ? {files} : {};
    if (removeSns?.length) patch.removeSns = removeSns;
    if (title !== undefined) patch.title = title;
    if (due !== undefined) patch.due = todoYmd(due);
    if (start !== undefined) patch.start = todoYmd(start);
    if (dday !== undefined) patch.dday = !!dday;
    if (manHour !== undefined) patch.manHour = manHour;
    if (impChg) patch.importance = impWant;
    if (memo !== undefined || meta !== undefined) {
      const c = R.tdMetaCompose(memo !== undefined ? memo : t.memo, meta !== undefined ? meta : t.meta);
      if (!c.ok) return {ok: false, text: `메모와 정보가 너무 깁니다(${c.length}자, 1,500자까지).`};
      patch.contents = c.text;
    }
    if (dday === false) todoDdayMarkSeen(id, (due !== undefined ? due : t.due) || ''); // 저장 뒤 다시 읽을 때 자동 켜기가 되켜지 않게 먼저 적는다
    const end = typeof usageTask === 'function' ? usageTask('todo') : null, fileCount = files?.length || removeSns?.length ? Number(t.files || 0) - (removeSns?.length || 0) + (files?.length || 0) : undefined;
    try { await GW.todoUpdate(id, patch, patch.contents !== undefined ? {base: t.contents} : {}); if (due !== undefined && due !== (t.due || '') && typeof planForget === 'function') planForget('todo:' + id); /* 저장된 뒤에만: 옮겨 둔 보드 칸보다 새 기한을 따른다 */ if (rateChg) { await GW.todoSetProgress(id, Number(rate)); doneToo(); } const read = await todoLoad({force: true}); if (end) end(todoReadBack(read, id, {title, due, start, contents: patch.contents, imp: impChg ? impWant : undefined, rate: rateChg ? rate : undefined, dday, manHour, files: fileCount})); return {ok: true}; }
    catch (e) { if (end) end(todoTaskErr(e)); logError('todo.save', e.message); await todoLoad({force: true}); return {ok: false, conflict: e && e.code === 'CONFLICT', text: e && e.code === 'CONFLICT' ? '그 사이 다른 PC나 모바일에서 이 할 일이 바뀌었습니다. 새로 조회한 내용을 확인하고 다시 수정해 주세요.' : todoFail(e, '그룹웨어에 저장하지 못했습니다')}; }
  }
  // 완료를 바꾸는 모든 화면(목록·일괄·보드·마무리·대화)이 지나는 길. src: 함께 완료로 표시한 메일·공지 키(되돌리기를 두는 쪽이 자기 항목에 적는다).
  // rate: 완료를 되돌릴 때 돌아갈 진행률(1~99). 저장하는 사이 계정이 바뀌면 stale 을 돌려주고 뒤처리를 하지 않는다.
  async function todoToggle(id, done, rate = 0) {
    const t = todoFind(id), owner = currentKey, stale = {ok: false, stale: true, text: '계정이 바뀌어 뒤이은 처리를 멈췄습니다.'};
    if (!t) return {ok: false, text: '목록에서 이 할 일을 찾지 못했습니다.'};
    if (!t.canProgress) return {ok: false, text: '이 ToDo는 그룹웨어에서 처리해 주세요(내가 담당자가 아닙니다).'};
    const want = done === undefined ? !t.done : !!done;
    const back = !want && rate > 0 && rate < 100 ? Math.round(rate) : 0;
    t.done = want; t.rate = want ? 100 : back; t.doneDate = want ? today() : ''; todoMirror(); todoRerender(); // 먼저 화면에 반영하고 그룹웨어 결과로 다시 맞춘다
    try {
      if (back) await GW.todoSetProgress(id, back); else await GW.todoSetDone(id, want);
      if (currentKey !== owner) return stale;
      const src = want ? todoDoneSource(t, owner) : []; if (!want && typeof todoUndoneSource === 'function') todoUndoneSource(t, owner); // 다시 읽기 전에 적어 두면 읽은 뒤 화면을 그릴 때 함께 반영된다
      await todoLoad({force: true});
      return currentKey === owner ? {ok: true, done: want, src} : stale;
    } catch (e) { if (currentKey !== owner) return stale; logError('todo.toggle', e.message); await todoLoad({force: true}); return {ok: false, text: todoFail(e, '완료 표시를 저장하지 못했습니다')}; }
  }
  // 메일·공지에서 만든 할 일을 끝내면 그 메일·공지 줄도 완료로 표시하고, 새로 표시한 키를 돌려준다. 결재·접수 문서는 그룹웨어에서 처리해야 하므로 건드리지 않는다.
  function todoDoneSource(t, owner) {
    const k = String((t && t.meta && t.meta.k) || '');
    if (currentKey !== owner || !/^(mail|notice):/.test(k) || typeof doneHas !== 'function' || doneHas(k) || !doneSyncAdd([k])) return [];
    if (S.view === 'today' && S.todoSrc === 'gw' && typeof refreshQueue === 'function') refreshQueue(); // 이 화면은 할 일을 다시 읽어도 새로 그리지 않는다
    todoSrcDone.set(owner + '|' + t.id, k);
    return [k];
  }
  // 완료를 취소하면 그때 함께 완료로 표시했던 메일·공지도 되살린다(이 화면에서 끝낸 것만. 따로 완료한 메일은 그대로).
  const todoSrcDone = new Map();
  function todoUndoneSource(t, owner) {
    const id = owner + '|' + t.id, k = todoSrcDone.get(id); if (!k) return;
    todoSrcDone.delete(id); if (typeof doneHas === 'function' && doneHas(k)) doneSyncRemove([k]);
  }
  async function todoRemove(id) {
    const t = todoFind(id);
    if (!t) return {ok: false, text: '목록에서 이 할 일을 찾지 못했습니다.'};
    try {
      await GW.todoDelete(id); // 상위를 지우면 그룹웨어가 하위(체크리스트)도 함께 지운다(2026-11-21 확인)
      if (TD.sel === id) { TD.sel = ''; TD.dirty = false; todoCleanupWorkspace(); }
      await todoLoad({force: true});
      return {ok: true};
    } catch (e) { logError('todo.delete', e.message); await todoLoad({force: true}); return {ok: false, text: todoFail(e, '지우지 못했습니다')}; }
  }
  // 반복: 완료한 회차의 다음 회차를 만든다. 여러 탭·PC가 동시에 만들지 않게 잠그고, 만들기 직전에 목록을 다시 읽는다.
  async function todoSpawnNext(t, holidays) {
    const rp = t.meta && t.meta.rp;
    const base = t.due && t.due > today() ? t.due : today(); // 늦게 끝내도 지난 날짜 회차를 만들지 않는다
    const due = R.tdNextDue(rp, base, holidays);
    if (!due) return null;
    // 다른 PC와 동시에 만들지 않게 먼저 '만드는 중' 표시를 남기고 다시 읽어 내 표시인지 확인한다
    const claim = 'p' + Date.now() + Math.random().toString(36).slice(2, 6);
    await GW.todoUpdate(t.id, {contents: R.tdMetaCompose(t.memo, {...t.meta, nx: claim}).text}, {base: t.contents});
    const chk = await GW.todoDetail(t.id);
    if (R.tdMetaParse(chk.contents).meta.nx !== claim) return null;
    const meta = {...t.meta, nx: undefined, sid: t.meta.sid, pp: (t.meta.pp || []).map(p => [p[0], p[1] || '', ''])}; // 다음 회차의 확인은 다시 받는다
    if (meta.b) meta.b = {...meta.b, m: [], x: [], st: 'plan', d: due};
    const r = await GW.todoCreate({title: t.title, due: todoYmd(due), start: todoYmd(R.tdNextStart(t, due)), contents: R.tdMetaCompose(t.memo, meta).text, important: t.important, importance: t.imp});
    for (const c of (t.checklist || []).slice(0, 30)) await GW.todoCreate({title: c.title, parent: r.id}).catch(e => logError('todo.repeatSub', e.message));
    // 이전 회차에 다음 회차 번호를 적어 다시 만들지 않게 한다(완료 상태는 그대로)
    await GW.todoUpdate(t.id, {contents: R.tdMetaCompose(t.memo, {...t.meta, nx: r.id}).text}).catch(e => logError('todo.repeatMark', e.message));
    return r.id;
  }
  let todoRepeatRunning = false;
  async function todoRepeatSweep() {
    if (todoRepeatRunning || !TD.list || !R.tdRepeatDue(TD.list).length) return;
    if (!navigator.locks || typeof navigator.locks.request !== 'function') return;
    todoRepeatRunning = true;
    try {
      await navigator.locks.request('bwyfgw:todo-repeat:' + currentKey, {ifAvailable: true}, async lock => {
        if (!lock) return;
        const fr = await GW.todoList();
        if (fr.complete === false) return;
        const fresh = fr.todos.filter(x => Number(x.todoLevel) <= 1).map(todoNorm).filter(t => !t.readonly);
        const hol = (S.raw && S.raw.data && S.raw.data.schedule && S.raw.data.schedule.holidays) || [];
        let made = 0;
        for (const t of R.tdRepeatDue(fresh, new Date()).slice(0, 5)) { try { if (await todoSpawnNext(t, hol)) made++; } catch (e) { logError('todo.repeat', e.message); } }
        if (made) { const r = await GW.todoList(); TD.list = r.todos.filter(x => Number(x.todoLevel) <= 1).map(todoNorm).filter(t => !R.tdIsSystemRecord(t)); TD.at = r.at; todoMirror(); todoCacheSave(); TD.notice = `반복 할 일 ${made}건의 다음 회차를 만들었습니다.`; }
      });
    } catch (e) { logError('todo.repeatSweep', e.message); }
    finally { todoRepeatRunning = false; }
  }
  function todoDdayMarkSeen(id, due) {
    if (!id || !due || typeof store !== 'object') return;
    try {
      const seen = store.get('tdDdayAutoSeen', {}) || {};
      seen[`${id}:${due}`] = 1;
      const keys = Object.keys(seen);
      if (keys.length > 300) for (const k of keys.slice(0, keys.length - 300)) delete seen[k];
      store.set('tdDdayAutoSeen', seen);
    } catch {}
  }
  let todoDdayRunning = false;
  async function todoDdayWeekSweep() {
    if (todoDdayRunning || !TD.list || typeof R.tdDdayAutoDue !== 'function') return;
    const seen = (typeof store === 'object' && store.get('tdDdayAutoSeen', {})) || {};
    const dueList = R.tdDdayAutoDue(TD.list, new Date(), seen).slice(0, 10);
    if (!dueList.length) return;
    todoDdayRunning = true;
    let changed = 0;
    try {
      for (const t of dueList) {
        todoDdayMarkSeen(t.id, t.due);
        try {
          await GW.todoUpdate(t.id, {dday: true});
          t.dday = true;
          changed++;
        } catch (e) { logError('todo.ddayAuto', e.message); }
      }
      if (changed) {
        todoCacheSave();
        TD.notice = TD.notice ? `${TD.notice} · 이번 주 할 일 ${changed}건을 D-day에 자동 표시했습니다.` : `이번 주 할 일 ${changed}건을 첫 화면 D-day에 자동 표시했습니다.`;
      }
    } finally { todoDdayRunning = false; }
  }
  // 기한 알림: D-3·D-1·당일·지남을 하루 한 번. 바탕화면 알림은 설정의 '알림'을 켠 경우에만.
  function todoAlertSweep() {
    if (!TD.list) return;
    const alerts = R.tdAlerts(TD.list, new Date());
    const seen = store.get('tdAlertSeen', {}) || {};
    const t0 = today();
    for (const k of Object.keys(seen)) if (!k.endsWith(':' + t0)) delete seen[k];
    const fresh = alerts.filter(a => !seen[a.key]);
    if (!fresh.length) return;
    for (const a of fresh) seen[a.key] = 1;
    store.set('tdAlertSeen', seen);
    if (typeof hookEmit === 'function') hookEmit('todo.due', {count: fresh.length, items: fresh.map(a => ({title: a.title, sub: a.label}))});
    if (S.settings.notify && notifyOk('todo') && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('GW 비서 · 내 할 일 기한 ' + fresh.length + '건', {body: fresh.slice(0, 4).map(a => `[${a.label}] ${a.title}`).join('\n'), tag: 'bwyfgw-todo'}); } catch {}
    }
    const urgent = fresh.filter(a => a.stage === 'late' || a.stage === 'd0');
    if (urgent.length && typeof toast === 'function') toast(`내 할 일: ${urgent.map(a => a.label).filter((v, i, l) => l.indexOf(v) === i).join(', ')} ${urgent.length}건이 있습니다.`);
  }

  // ---------- 화면 ----------
  const TODO_PRIMARY_FILTERS = [['open', '남은 일'], ['due', '오늘·기한 경과'], ['late', '지연'], ['doing', '진행'], ['todo', '예정'], ['done', '완료 업무'], ['all', '전체']];
  const TODO_EXTRA_FILTERS = [['important', '중요도 있음'], ['mine-other', '배정받은 ToDo'], ['plan', '예산 계획'], ['repeat', '반복']];
  const TODO_FILTERS = [...TODO_PRIMARY_FILTERS, ...TODO_EXTRA_FILTERS];
  function todoFiltered(skip = {}) {
    const q = TD.q.trim().toLowerCase(), t0 = today();
    return (TD.list || []).filter(t => {
      if (!skip.kind && TD.kind && (TD.kind === '-' ? !!t.kind : t.kind !== TD.kind)) return false;
      if (!skip.biz && TD.biz && R.tdBizKey(t.biz) !== TD.biz) return false;
      if (q && !(`${t.title} ${t.memo} ${(t.meta && t.meta.b && t.meta.b.n) || ''} ${t.creatorName || ''} ${t.projectName || ''} ${((t.meta && t.meta.ln) || []).map(l => `${l.no || ''} ${l.ti || ''}`).join(' ')}`.toLowerCase().includes(q))) return false;
      if (TD.imp !== 'all' && t.imp !== TD.imp) return false;
      switch (TD.filter) {
        case 'open': return !t.done;
        case 'due': return !t.done && t.due && t.due <= t0;
        case 'doing': return R.tdState(t) === 'doing';
        case 'late': return R.tdState(t) === 'late';
        case 'todo': return R.tdState(t) === 'todo';
        case 'important': return !t.done && t.imp !== '0';
        case 'mine-other': return !t.done && t.readonly;
        case 'plan': return !!(t.meta && t.meta.b && t.meta.b.c);
        case 'repeat': return !t.done && !!(t.meta && t.meta.rp);
        case 'done': return R.tdDoneWithin(t, TD.doneSpan);
        default: return !t.done || R.tdDoneWithin(t, TD.doneSpan);
      }
    });
  }
  const todoDdayText = due => { const n = R.dday(due); return n === 0 ? '오늘' : n < 0 ? `${-n}일 경과` : `D-${n}`; };
  const todoMd = iso => iso ? iso.slice(5).replace('-', '/') : '';
  const todoPeriod = t => t.start && t.due && t.start !== t.due ? `${todoMd(t.start)}~${todoMd(t.due)}` : todoMd(t.due);
  const todoImpBadge = t => t.imp && t.imp !== '0' ? `<span class="td-imp-b td-imp-${esc(t.imp)}">${esc(R.tdImpLabel(t.imp))}</span>` : '';
  const todoProg = t => `<span class="td-prog" aria-label="진행률 ${Number(t.rate) || 0}%"><span class="td-bar"><i style="width:${Math.max(0, Math.min(100, Number(t.rate) || 0))}%"></i></span>${Number(t.rate) || 0}%</span>`;
  function todoChecklistItem(t, c, {isNew = false, inList = false} = {}) {
    const busy = !!TD.subBusy?.[c.id], unknown = !!TD.subUnknown?.[c.id], error = TD.subErrors?.[c.id];
    const unavailable = TD.err || TD.cached || !TD.complete;
    const readonly = t.readonly || !c.writable;
    const locked = busy || unknown || (!isNew && (unavailable || TD.subAdding || Object.values(TD.subBusy || {}).some(Boolean)));
    const state = busy ? '저장 중…' : unknown ? '확인 필요' : isNew ? '' : readonly ? '읽기 전용' : unavailable ? '변경 불가' : '';
    const editing = !inList && !isNew && TD.subEdit?.parent === t.id && TD.subEdit.id === c.id;
    const edit = !inList && !isNew && !readonly && !editing ? `<button type="button" class="btn sm ghost" data-act="tdSubEdit" data-id="${esc(c.id)}" ${locked ? 'disabled' : ''} aria-label="${esc(c.title)} 제목 수정">수정</button>` : '';
    const del = !inList && (isNew || !readonly) ? `<button class="btn sm ghost icon" data-act="tdSubDel" data-id="${esc(c.id)}" ${locked ? 'disabled' : ''} aria-label="${esc(c.title)} 지우기">${ic('x')}</button>` : '';
    const body = editing ? `<input class="inp td-cl-edit" id="tdeSubEdit" aria-label="체크리스트 제목" value="${esc(TD.subEdit.value)}" ${busy || unknown ? 'disabled' : ''}><button type="button" class="btn sm" data-act="tdSubEditSave" ${locked ? 'disabled' : ''}>저장</button><button type="button" class="btn sm ghost" data-act="tdSubEditCancel" ${busy ? 'disabled' : ''}>취소</button>` : `<label class="td-cl-label"><input class="td-chk td-cl-check" type="checkbox" data-act="tdSubToggle" ${inList ? `data-parent="${esc(t.id)}" ` : ''}data-id="${esc(c.id)}" ${c.done ? 'checked' : ''} ${isNew || readonly || locked ? 'disabled' : ''}><span class="td-cl-title">${esc(c.title)}</span></label>`;
    return `<li class="td-cl${c.done && !editing ? ' done' : ''}"><div class="td-cl-row">${body}${state ? `<span class="td-cl-state${unknown ? ' needs-check' : ''}"${busy ? ' role="status"' : ''}>${state}</span>` : ''}${editing ? '' : edit + del}</div>${error ? `<p class="td-cl-error" role="alert">${esc(error)}</p>` : ''}</li>`;
  }
  // 기한이 오늘이거나 지난 내 할 일만 다음 근무일로 미룰 수 있다(앞으로의 기한을 당기거나 줄이지 않는다).
  const todoCanLater = t => !!t && !t.readonly && !t.done && !!t.due && t.due <= today();
  const todoLaterPatch = (t, tm) => ({due: tm, start: t.start && t.start === t.due ? tm : undefined});
  function todoRow(t, opts = {}) {
    const b = t.meta && t.meta.b, rp = t.meta && t.meta.rp;
    const cl = t.checklist || [], cd = cl.filter(c => c.done).length;
    const st = R.tdState(t), late = st === 'late';
    const ddayN = t.due && typeof R.dday === 'function' ? R.dday(t.due) : null;
    const dueTone = !t.due || t.done ? '' : late || (ddayN !== null && ddayN <= 1) ? 'hot' : ddayN !== null && ddayN <= 3 ? 'soon' : '';
    const dueText = t.due ? `${todoPeriod(t)} · ${todoDdayText(t.due)}` : '';
    const duePill = t.due ? `<span class="bdg date td-due-pill ${dueTone}" title="기한">${ic('clock')}${esc(dueText)}</span>` : '';
    const memoLine = t.memo ? (typeof R.tdMemoLine === 'function' ? R.tdMemoLine(t.memo) : t.memo.split('\n')[0].slice(0, 48)) : '';
    const quick = typeof todoQuickLinksHtml === 'function' ? todoQuickLinksHtml(t) : '', pp = typeof R.tdPeople === 'function' ? R.tdPeople(t.meta) : [], ppNow = pp.find(p => !p.at);
    const sub = [
      st === 'doing' ? todoProg(t) : '',
      t.readonly ? `<span class="td-meta-tag">${esc(t.creatorName || '다른 사람')}님이 배정한 ToDo${t.projectName ? ' · ' + esc(t.projectName) : ''}</span>` : '',
      rp ? `<span class="td-meta-tag">${ic('refresh')}${esc(R.tdRepeatLabel(rp))}</span>` : '',
      b && b.c ? `<span class="td-meta-tag">예산 ${esc(b.n || b.c)} ${won(b.a)}원${b.st === 'done' ? ' · 집행 완료' : ''}</span>` : '',
      pp.length ? `<span class="td-meta-tag">관계자 ${pp.filter(p => p.at).length}/${pp.length}${ppNow ? ` · ${esc(ppNow.name)} 차례` : ' 확인'}</span>` : '',
      t.files ? `<span class="td-meta-tag">${ic('clip')}첨부 ${t.files}</span>` : '',
      t.replies ? `<span class="td-meta-tag">댓글 ${t.replies}</span>` : '',
      memoLine ? `<span class="td-memo-snip" title="${esc(t.memo.slice(0, 400))}">${esc(memoLine)}</span>` : '',
    ].filter(Boolean).join('');
    const completion = t.done ? '완료 취소' : '완료 처리';
    const chk = t.canProgress ? `<button type="button" class="btn sm${t.done ? '' : ' done-btn'}" data-act="tdToggle" data-id="${esc(t.id)}" aria-label="${completion}: ${esc(t.title)}">${t.done ? '완료 취소' : `${ic('check')}완료`}</button>` : `<span class="td-fixed">${t.done ? '완료' : '미완료'} · 변경 불가</span>`;
    const pick = opts && opts.pick === true && !t.done && (t.canProgress || (typeof todoCanLater === 'function' && todoCanLater(t))) ? `<label class="task-pick"><input class="ck" type="checkbox" data-act="multi" data-k="td:${esc(t.id)}" ${S.multi?.has('td:' + t.id) ? 'checked' : ''} aria-label="선택: ${esc(t.title)} (여러 건 처리용)"></label>` : '';
    const laterTo = typeof todoLaterDay === 'function' ? todoLaterDay().label : '익일로';
    const later = typeof todoCanLater === 'function' && todoCanLater(t) ? `<button type="button" class="btn sm td-later" data-act="tdLater" data-id="${esc(t.id)}" aria-label="기한을 ${esc(laterTo)} 연기: ${esc(t.title)}" title="기한을 ${esc(laterTo)} 연기">${ic('cal')}${esc(laterTo)} 연기</button>` : '';
    const expanded = !!TD.expanded?.[t.id], panelId = `td-tree-${esc(t.id)}`;
    const toggle = cl.length ? `<button type="button" class="btn sm td-expand" data-act="tdExpand" data-id="${esc(t.id)}" aria-expanded="${expanded}" aria-controls="${panelId}" aria-label="${esc(t.title)} 체크리스트: ${cl.length}개 중 ${cd}개 완료"><span class="td-expand-label">체크리스트</span><span class="td-expand-count">${cd}/${cl.length}</span><span class="td-expand-chevron"></span></button>` : '';
    const items = cl.length ? `<div class="td-tree" id="${panelId}"${expanded ? '' : ' hidden'}><p class="td-tree-hint">체크하면 그룹웨어에 바로 저장됩니다.</p><ul class="td-tree-list" role="list" aria-label="하위 항목">${cl.map(c => todoChecklistItem(t, c, {inList: true})).join('')}</ul></div>` : '';
    return `<div role="listitem" ${cl.length ? `class="td-with-tree${expanded ? ' is-open' : ''}"` : ''}><div class="td-row td-task ${t.done ? 'done' : ''} ${TD.sel === t.id ? 'sel' : ''}">${pick}<div class="td-col"><button type="button" class="td-main" data-act="tdSel" data-id="${esc(t.id)}"><span class="td-t" title="${esc(t.title)}">${todoImpBadge(t)}${typeof todoTitleHtml === 'function' ? todoTitleHtml(t) : esc(t.title)}</span>${sub ? `<span class="td-sub">${sub}</span>` : ''}</button>${quick}</div>${duePill}<div class="td-actions">${toggle}${later}${chk}</div></div>${items}</div>`;
  }
  function todoListHtml() {
    if (!TD.list) {
      const error = TD.err || (!todoGwOk() && '그룹웨어에 연결하지 못했습니다. 화면을 연 뒤 다시 읽어 주세요.');
      return error ? `<div class="empty" role="alert"><div class="ill">${ic('alert')}</div><b>그룹웨어 ToDo를 조회하지 못했습니다</b>${esc(error)}<div class="acts"><button class="btn primary" data-act="tdReload">다시 조회</button></div></div>` : `<div class="list" aria-busy="true" aria-label="개인 할 일 불러오는 중">${'<div class="sk row"></div>'.repeat(4)}</div>`;
    }
    if (TD.view === 'chain' && typeof todoChainHtml === 'function') return todoChainHtml();
    if (TD.view === 'route' && typeof todoRouteHtml === 'function') return todoRouteHtml();
    const list = R.tdSortBy(todoFiltered(), TD.sort);
    if (TD.view === 'timeline' && typeof todoTimelineHtml === 'function') return todoTimelineHtml(list);
    if (!list.length) {
      const incomplete = TD.cached || TD.complete === false || TD.err;
      const title = incomplete ? '전체 목록을 확인할 수 없습니다' : !TD.list.length ? '개인 할 일이 없습니다' : TD.q.trim() || TD.imp !== 'all' || TD.kind || TD.biz ? '조건에 맞는 개인 할 일이 없습니다' : TD.filter === 'open' ? '미완료 개인 할 일이 없습니다' : TD.filter === 'done' ? '선택한 기간에 완료한 개인 할 일이 없습니다' : '현재 조건에 맞는 개인 할 일이 없습니다';
      const hint = incomplete ? '새로 조회해 최신 목록을 확인하세요.' : TD.list.length ? '조건을 바꿔 보세요.' : '위 칸에 쓰고 Enter를 누르세요.';
      return `<div class="empty" role="status"><div class="ill">${ic(incomplete ? 'alert' : 'check')}</div><b>${title}</b>${hint}</div>`;
    }
    // v1.151 100건(묶음별 80건)을 넘으면 말없이 잘리던 것을, 아래로 내리면 100건씩 이어서 보이게 했다(끝낸 일 '전체' 기간 등).
    const lim = TD.limit || 100, tdMore = n => n > lim ? `<div class="acts ap-end"><button class="btn sm ghost" data-act="tdMoreList" data-auto-more="1">${n - lim}건 더 있습니다 · 아래로 내리면 이어서 보입니다</button></div>` : '';
    if (TD.filter === 'done' || TD.sort !== 'smart') return `<div class="td-list" role="list">${list.slice(0, lim).map(t => todoRow(t, {pick: true})).join('')}</div>${tdMore(list.length)}`;
    const groups = R.TD_BUCKETS.map(([k, n]) => [k, n, list.filter(t => R.tdBucketOf(t) === k)]).filter(g => g[2].length);
    return groups.map(([k, n, g]) => `<section class="td-grp" aria-label="${esc(n)}"><h3 class="td-gh ${k === 'late' ? 'td-late' : ''}">${esc(n)} <span class="muted">${g.length}</span></h3><div class="td-list" role="list">${g.slice(0, lim).map(t => todoRow(t, {pick: true})).join('')}</div>${tdMore(g.length)}</section>`).join('');
  }
  function todoBatchHtml() {
    if (TD.view !== 'list' || !TD.list || !S.multi?.size) return '';
    if (S.view === 'mytodo') { const on = new Set(todoFiltered().map(t => 'td:' + t.id)); for (const k of S.multi) if (String(k).startsWith('td:') && !on.has(k)) S.multi.delete(k); }
    const n = [...S.multi].filter(k => String(k).startsWith('td:')).length;
    return n ? `<div class="batch"><b>${n}건 선택됨</b><button class="btn sm done-btn" data-act="batchTdDone">${ic('check')}완료</button><button class="btn sm" data-act="batchTdLater">기한을 ${esc(typeof todoLaterDay === 'function' ? todoLaterDay().label : '익일로')} 연기</button><button class="btn sm ghost" data-act="batchClear">선택 해제</button></div>` : '';
  }
  function todoRefreshList() { if (S.view === 'mytodo' && typeof riverWait === 'function' && riverWait()) return; const el = $('#tdList'); if (el) el.innerHTML = todoListHtml(); else if (S.view === 'today' && S.todoSrc !== 'gw' && typeof refreshQueue === 'function') refreshQueue(); const b = $('#tdBatch'); if (b) b.innerHTML = todoBatchHtml(); const st = $('#tdStatus'); if (st) st.innerHTML = todoStatusHtml(); }
  function todoStatusHtml() {
    const parts = [];
    if (TD.busy) parts.push('<span class="spin"></span> 그룹웨어 ToDo를 조회 중…');
    else if (TD.at) parts.push(`그룹웨어 ToDo ${esc(new Date(TD.at).toLocaleTimeString('ko-KR', {timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}))} 기준${TD.cached ? ' (이전 조회 목록)' : ''}`);
    if (TD.err && TD.list) parts.push(`<span class="err">새로 조회하지 못했습니다: ${esc(TD.err)}</span>`);
    if (!TD.complete) parts.push('<span class="err">그룹웨어가 목록 일부만 돌려줬습니다</span>');
    if (TD.notice) parts.push(esc(TD.notice));
    return parts.join(' · ');
  }
  // v1.222: 상태·종류·사업·정렬을 [거르기] 하나로 모은다. 목록이 화면 위쪽에서 바로 시작하고, 고른 조건은 칩으로 남아 하나씩 풀 수 있다.
  const TODO_SPANS = [['week', '최근 1주'], ['month', '최근 1달'], ['all', '전체']];
  function todoFilterChips() {
    const name = (list, v) => (list.find(x => x[0] === v) || [])[1] || '', out = [];
    if (TD.filter !== 'open') out.push(['filter', name(TODO_FILTERS, TD.filter)]);
    if (TD.kind) out.push(['kind', TD.kind === '-' ? '종류 없음' : TD.kind]);
    if (TD.biz) out.push(['biz', R.tdBizShort(TD.bizName || '고른 사업', 16)]);
    if (TD.imp !== 'all') out.push(['imp', '중요도 ' + name(R.TD_IMPS, TD.imp)]);
    if (TD.sort !== 'smart') out.push(['sort', name(R.TD_SORTS, TD.sort)]);
    if (TD.doneSpan !== 'month') out.push(['doneSpan', '완료 업무 ' + name(TODO_SPANS, TD.doneSpan)]);
    return out;
  }
  function todoFilterBtnHtml() {
    const n = todoFilterChips().length;
    return `<button type="button" class="btn sm${TD.fOpen ? ' on' : ''}" data-act="tdFilterOpen" aria-expanded="${!!TD.fOpen}" aria-controls="tdFilterBox">${ic('sliders')}필터${n ? ` <span class="c">${n}</span>` : ''}</button>`;
  }
  function todoFilterPanelHtml() {
    const chips = todoFilterChips();
    const row = chips.length ? `<div class="bar td-chips" role="group" aria-label="고른 조건">${chips.map(([k, n]) => `<button type="button" class="td-chip" data-act="tdUnfilter" data-v="${k}" aria-label="조건 해제: ${esc(n)}">${esc(n)}${ic('x')}</button>`).join('')}${chips.length > 1 ? '<button type="button" class="linkbtn" data-act="tdUnfilter" data-v="all">전체 해제</button>' : ''}</div>` : '';
    if (!TD.fOpen) return row;
    const s = TD.list ? R.tdSummary(TD.list) : null, sc = TD.list ? R.tdStateCounts(TD.list) : null;
    const filtBtn = ([k, n]) => {
      const c = !TD.list ? '' : k === 'open' ? s.total : k === 'due' ? s.late + s.today : k === 'done' ? TD.list.filter(t => R.tdDoneWithin(t, TD.doneSpan)).length : sc[k] ?? (k === 'mine-other' ? TD.list.filter(t => !t.done && t.readonly).length : k === 'important' ? TD.list.filter(t => !t.done && t.imp !== '0').length : k === 'plan' ? TD.list.filter(t => t.meta?.b?.c && !t.done).length : k === 'repeat' ? TD.list.filter(t => !t.done && t.meta?.rp).length : '');
      return [k, n, c === '' ? undefined : c];
    };
    const filt = TODO_PRIMARY_FILTERS.filter(([k]) => k !== 'late' || sc?.late > 0 || TD.filter === 'late').map(filtBtn);
    return `<div class="td-fbox" id="tdFilterBox" role="group" aria-label="할 일 필터"><div class="td-frow"><span class="td-ql">상태</span>${segBar('상태별 필터', 'tdFilter', filt, TD.filter)}</div>${typeof todoKindBarHtml === 'function' ? todoKindBarHtml() : ''}<div class="td-frow"><span class="td-ql">그 밖</span>${segBar('속성별 필터', 'tdFilter', TODO_EXTRA_FILTERS.map(filtBtn), TD.filter)}<label class="td-sel">정렬 <select class="inp" id="tdSort">${R.TD_SORTS.map(([v, n]) => `<option value="${v}" ${TD.sort === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label><label class="td-sel">중요도 <select class="inp" id="tdImpF"><option value="all">모두</option>${R.TD_IMPS.map(([v, n]) => `<option value="${v}" ${TD.imp === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label><label class="td-sel">완료 업무 <select class="inp" id="tdDoneSpan">${TODO_SPANS.map(([v, n]) => `<option value="${v}"${TD.doneSpan === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div></div>${row}`;
  }
  function todoQuickPlan() {
    const raw = (($('#tdQuick') || {}).value || '').trim();
    const sp = typeof todoSplitQuick === 'function' ? todoSplitQuick(raw) : typeof R.tdParseQuick === 'function' ? R.tdParseQuick(raw) : {title: raw, due: '', start: '', imp: '0'};
    const dEl = $('#tdQuickDue'), picked = (dEl && dEl.value) || '';
    const due = dEl && dEl.dataset && dEl.dataset.userSet ? picked : sp.due || today();
    const start = sp.due === due && sp.start ? sp.start : due;
    const sel = (($('#tdQuickImp') || {}).value) || '0', importance = sel !== '0' ? sel : sp.imp || '0';
    return {raw, sp, due, start, importance};
  }
  const todoAddHintText = (p = todoQuickPlan()) => {
    const when = p.start && p.due && p.start !== p.due ? `기간 ${todoMd(p.start)}~${todoMd(p.due)}` : p.due ? '기한 ' + todoMd(p.due) : '기한 없음';
    const typed = p.sp && p.sp.title && typeof todoQuickTitle === 'function' && typeof R.tdTitleParse === 'function', kind = typed ? R.tdTitleParse(todoQuickTitle(p.sp.title)).kind : TD.kind !== '-' ? TD.kind : '';
    return [when, kind ? '종류 ' + kind : '', p.importance && p.importance !== '0' && typeof R.tdImpLabel === 'function' ? '중요도 ' + R.tdImpLabel(p.importance) : ''].filter(Boolean).join(' · ');
  };
  function todoAddHintSync() { const hint = $('#tdAddHint'); if (hint) hint.textContent = todoAddHintText(); }
  if (typeof root === 'object' && root && typeof root.addEventListener === 'function') {
    root.addEventListener('input', e => { const t = e.composedPath ? e.composedPath()[0] : e.target; if (t && t.id === 'tdQuick') todoAddHintSync(); });
    root.addEventListener('change', e => { const t = e.composedPath ? e.composedPath()[0] : e.target; if (!t) return; if (t.id === 'tdQuickDue' && t.dataset) t.dataset.userSet = '1'; if (t.id === 'tdQuick' || t.id === 'tdQuickDue' || t.id === 'tdQuickImp') todoAddHintSync(); });
  }
  HOME_ACTS.tdAddMore = el => {
    TD.addOpen = !TD.addOpen;
    const bar = el && el.closest ? el.closest('.td-add') : null;
    if (!bar) return;
    bar.classList.toggle('open', !!TD.addOpen);
    el.setAttribute('aria-expanded', String(!!TD.addOpen));
    el.textContent = TD.addOpen ? '접기' : '더 보기';
    todoAddHintSync();
  };
  function vMyTodo() {
    if (!TD.list && !TD.busy && !TD.err) todoLoad();
    const oldWorkspace = root.querySelector('#wc > .td-workspace'); if (oldWorkspace) oldWorkspace.remove();
    if (TD.sel) queueMicrotask(todoMountWorkspace);
    const s = TD.list ? R.tdSummary(TD.list) : null, list = !['chain', 'route', 'timeline'].includes(TD.view); // 움직이는 보기에서는 추가 줄을 접어 그림이 바로 보이게 한다
    const legacy = todoLegacy();
    const wrapN = TD.list ? R.tdWrapUp(TD.list).length : 0;
    return `${pgh('할 일', s ? `${TD.cached || TD.complete === false || TD.err ? '조회된 ' : ''}미완료 ${s.total}건${s.late ? ` · 기한 경과 ${s.late}` : ''}${s.today ? ` · 오늘 ${s.today}` : ''}` : '', `${typeof todoFixBtnHtml === 'function' ? todoFixBtnHtml() : ''}<button class="btn sm ${wrapN ? '' : 'ghost'}" data-act="tdWrap">${ic('clock')}퇴근 전 마무리${wrapN ? ` ${wrapN}` : ''}</button><button class="btn sm" data-act="tdReload" aria-label="그룹웨어 ToDo 새로 고침">${ic('refresh')}새로 고침</button>`)}
<div class="bar td-top">${list && typeof todoSrcSeg === 'function' ? todoSrcSeg() : ''}<label for="tdQ" class="vh">할 일 찾기</label><input class="inp" id="tdQ" placeholder="찾기(제목·메모·배정자)" value="${esc(TD.q)}" style="width:190px">${TD.view === 'route' ? '' : todoFilterBtnHtml()}${list ? '' : `<button class="btn sm" data-act="tdNew">${ic('plus')}새 할 일</button>`}<span class="muted td-status" id="tdStatus" role="status">${todoStatusHtml()}</span></div>
${list ? `<div class="bar td-add${TD.addOpen ? ' open' : ''}"><label for="tdQuick" class="vh">새 할 일</label><input class="inp grow" id="tdQuick" placeholder="${esc(typeof todoQuickPlaceholder === 'function' ? todoQuickPlaceholder() : '할 일을 쓰고 Enter')}" title="날짜를 쓰지 않으면 오늘 기한이며 '11/24~11/28'·'!긴급'을 함께 쓸 수 있습니다." autocomplete="off"><span class="td-add-x">${todoDateField('tdQuickDue', today(), '기한')}</span><label for="tdQuickImp" class="vh">중요도</label><select class="inp td-add-x" id="tdQuickImp" aria-label="중요도">${R.TD_IMPS.slice().reverse().map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select><button class="btn primary" data-act="tdAdd">${ic('plus')}추가</button><button type="button" class="btn td-add-more" data-act="tdAddMore" aria-expanded="${!!TD.addOpen}">${TD.addOpen ? '접기' : '더 보기'}</button><button class="btn td-add-x" data-act="tdNew">자세히</button><button class="btn td-add-x" data-act="tdBulk">여러 개</button>${typeof getPendingPlansList === 'function' ? `<button class="btn td-add-x" data-act="tdReportOpen" title="결과보고가 없는 내 계획서를 찾아 할 일로 만듭니다">${ic('doc')}결과보고 찾기</button>` : ''}<span class="muted td-add-hint" id="tdAddHint">${esc(todoAddHintText())}</span></div>
<div class="bar td-qk" id="tdQuickKind">${typeof todoQuickKindHtml === 'function' ? todoQuickKindHtml() : ''}</div>` : ''}
${legacy.length ? `<div class="box warn td-legacy">이 PC에만 저장된 예전 할 일 ${legacy.length}건이 있습니다. 그룹웨어 ToDo로 옮기면 다른 PC와 모바일에서도 보입니다. <button class="btn sm primary" data-act="tdMigrate">그룹웨어 ToDo로 옮기기</button> <button class="btn sm ghost" data-act="tdMigrateSkip">옮기지 않고 지우기</button></div>` : ''}
${TD.view === 'route' ? '' : todoFilterPanelHtml()}<div id="tdKinds" class="td-kinds">${list && typeof todoFlowHtml === 'function' ? todoFlowHtml() : ''}</div>
${typeof natLine === 'function' ? natLine('mytodo') : ''}
<div id="tdBatch">${todoBatchHtml()}</div>
<div class="td-wrap"><div id="tdList">${todoListHtml()}</div></div>${TD.sel ? todoWorkspaceHtml() : ''}`;
  }
  // 편집창 덮개. 내 할 일 화면과, 다른 화면 위에 그대로 띄울 때(todoOverlayOpen)가 같이 쓴다.
  function todoWorkspaceHtml() { return `<div class="td-workspace"><section class="td-ed" id="tdEd" role="dialog" aria-modal="true" aria-label="할 일 자세히" tabindex="-1">${todoEditorHtml()}</section></div>`; }
