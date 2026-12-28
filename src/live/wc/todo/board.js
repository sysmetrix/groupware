// GW 비서 · 할 일 보드(끌어 놓기)와 할 일 입력 날짜 읽기. work/search-board.js 에서 옮김(R2, 2026-12-06).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 할 일 보드 (drag & drop) -----
  const BUCKETS = [['late', '지연 업무'], ['today', '오늘'], ['tomorrow', '내일'], ['week', '이번 주'], ['later', '나중에'], ['wait', '결재 대기'], ['done', '완료·숨김']];
  const BUCKET_NAME = Object.fromEntries(BUCKETS);
  const onBoard = x => x.scope !== 'ref' || !!S.plan[x.key];
  // 옮겨 둔 칸은 날이 지나면 뜻이 달라진다: 어제 '내일'은 오늘이고, 지난날의 '오늘'·지난주의 '이번 주'는 버리고 기한을 따른다.
  const planAtAll = () => (typeof store === 'object' && store && typeof store.get === 'function' && store.get('planAt', {})) || {};
  function planOf(id) {
    const b = S.plan[id];
    if (!BUCKET_NAME[b]) return '';
    const at = planAtAll()[id];
    if (!at || !['today', 'tomorrow', 'week'].includes(b)) return b;
    const n = Math.round((Date.parse(today() + 'T00:00:00Z') - Date.parse(at + 'T00:00:00Z')) / 86400000);
    if (!(n > 0)) return b;
    const mon = d => { const t = new Date(d + 'T00:00:00Z'); return t.getTime() - ((t.getUTCDay() + 6) % 7) * 86400000; };
    return b === 'tomorrow' && n === 1 ? 'today' : b === 'week' && mon(at) === mon(today()) ? b : '';
  }
  function planMark(id) {
    if (typeof store !== 'object' || !store || typeof store.set !== 'function') return;
    const m = {...planAtAll()};
    for (const k of Object.keys(m)) if (!S.plan[k]) delete m[k];
    if (S.plan[id]) m[id] = today(); else delete m[id];
    store.set('planAt', m);
  }
  // 날짜 없이 옮겨 둔 예전 칸은 처음 볼 때 오늘 날짜를 적어, 다음 날부터 같은 규칙으로 풀리게 한다
  function planStampOld() {
    if (typeof store !== 'object' || !store || typeof store.set !== 'function' || store.get('planAt', null)) return;
    store.set('planAt', Object.fromEntries(Object.keys(S.plan).map(k => [k, today()])));
  }
  function planForget(id) { if (S.plan[id]) { delete S.plan[id]; planMark(id); saveLocal(); } }
  const boardLinked = x => S.todos.some(t => t.key === x.key && t.status !== 'done');
  const endOfWeek = () => { const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return R.kstNow(d).date; };
  function bucketOfTodo(t) {
    if (t.status === 'done') return 'done';
    const pl = typeof planOf === 'function' ? planOf(`todo:${t.id}`) : BUCKET_NAME[S.plan[`todo:${t.id}`]] ? S.plan[`todo:${t.id}`] : ''; if (pl) return pl;
    if (!t.due) return 'later';
    const n = R.dday(t.due);
    return n < 0 ? 'late' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : t.due <= endOfWeek() ? 'week' : 'later';
  }
  function bucketOfAction(x) {
    if (isHidden(x.key) && !resurfaced(x.key)) return 'done';
    const st = stateOf(x);
    if (st === 'wait') return 'wait';
    const pl = typeof planOf === 'function' ? planOf(x.key) : BUCKET_NAME[S.plan[x.key]] ? S.plan[x.key] : ''; if (pl) return pl;
    if (isSnoozed(x.key)) return 'tomorrow';
    if (st === 'overdue') return 'late';
    if (st === 'urgent' || (x.deadline && x.deadline.dday <= 0)) return 'today';
    if (x.deadline && x.deadline.dday === 1) return 'tomorrow';
    if (x.type === 'attendance' && String(x.when).slice(0, 10) < today()) return 'late';
    return 'week';
  }
  const boardGwTodo = id => /^todo:td\d+$/.test(id);
  const boardKind = id => boardGwTodo(id) ? '그룹웨어 개인 ToDo' : id.startsWith('todo:') ? '이 PC의 개인 할 일' : '그룹웨어 업무';
  const boardLocked = x => stateOf(x) === 'wait' || (typeof doneHas === 'function' && doneHas(x.key));
  function boardCardHtml(c) {
    const k = esc(c.id), title = esc(c.title), kind = boardKind(c.id), todo = c.kind === 'todo';
    return `<div class="card ${c.kind} ${esc(c.pri || '')}" ${c.open ? `data-act="boardCard" data-k="${k}"` : ''} ${c.locked ? '' : `draggable="true" data-drag="${k}"`}>
<div class="d">${kind}${c.b === 'done' ? (todo ? ' · 완료' : ' · 숨김') : ''}</div>
<div ${c.open ? `role="button" tabindex="0" data-act="boardCard" data-k="${k}" aria-label="${title} 내용 보기"` : ''}>${title}</div><div class="d">${esc(c.sub)}</div>
${c.locked ? '' : `<button class="btn sm" data-act="boardMove" data-k="${k}" aria-haspopup="dialog" aria-label="${title} 계획 이동">계획 이동</button>`}
${todo ? `<div class="acts u-mt-6px"><button class="btn sm" data-act="todoEdit" data-id="${esc(c.id.slice(5))}" aria-label="${title} 수정">수정</button><button class="btn sm danger" data-act="todoDel" data-id="${esc(c.id.slice(5))}" aria-label="${title} 삭제">삭제</button></div>` : ''}</div>`;
  }
  // 보드는 한 곳에 두고 나누는 기준만 고른다. 계획 = 이 PC에서 언제 할지, 진행률 = 그룹웨어 ToDo 진행률.
  const boardBy = () => (typeof TD === 'object' && TD && TD.boardBy === 'rate' && typeof todoKanbanHtml === 'function' ? 'rate' : 'plan');
  const boardBySeg = () => typeof todoKanbanHtml === 'function' ? `<div class="bar bd-by"><span class="muted">분류 기준</span>${segBar('분류 기준', 'boardBy', [['plan', '처리 예정일'], ['rate', '진행률']], boardBy())}</div>` : '';
  function boardRefresh() { const el = $('#bdCols'); if (el) el.innerHTML = boardBy() === 'rate' ? (TD.list ? todoKanbanHtml() : todoListHtml()) : boardColsHtml(); }
  const BOARD_DONE_MAX = 8; // 끝낸 카드가 쌓여 보드가 끝없이 길어지지 않게 먼저 이만큼만 보인다
  let boardDoneAll = false;
  function boardColsHtml() {
    if (typeof planStampOld === 'function') planStampOld();
    const cards = [];
    for (const x of S.a.actions) if (onBoard(x) && !boardLinked(x)) cards.push({id: x.key, kind: 'act', b: bucketOfAction(x), title: x.title, sub: x.headline || x.kind, pri: x.priority, open: true, locked: boardLocked(x)});
    for (const t of S.todos) cards.push({id: `todo:${t.id}`, kind: 'todo', b: bucketOfTodo(t), title: t.title, open: boardGwTodo(`todo:${t.id}`) || !!t.url, sub: `${t.due ? `기한 ${t.due.slice(5).replace('-', '/')} (${ddayText(R.dday(t.due))})` : '기한 없음'}${t.source ? ' · ' + t.source : ''}`});
    return `<div class="board">${BUCKETS.map(([b, n]) => { const cs = cards.filter(c => c.b === b); return `<section class="col" aria-label="${n}, ${cs.length}건" ${b === 'wait' ? '' : `data-drop="${b}"`}><div class="col-h"><span>${n}</span><span class="muted">${cs.length}</span></div>${(b === 'done' && !boardDoneAll ? cs.slice(0, BOARD_DONE_MAX) : cs).map(boardCardHtml).join('') + (b === 'done' && cs.length > BOARD_DONE_MAX ? `<button type="button" class="btn sm ghost" data-act="boardDoneAll" aria-expanded="${!!boardDoneAll}">${boardDoneAll ? '접기' : `${cs.length - BOARD_DONE_MAX}건 더 보기`}</button>` : '') || `<div class="hint">${b === 'wait' ? '결재 대기 항목이 없습니다' : '계획된 항목이 없습니다'}</div>`}</section>`; }).join('')}</div>`;
  }
  function vBoard() {
    const rate = boardBy() === 'rate', bad = typeof TD === 'object' && TD && typeof todoGwOk === 'function' && todoGwOk() && !TD.list && TD.err;
    return `${pgh('할 일', rate ? '' : '카드를 끌거나 계획 이동으로 칸을 바꿉니다. 실제 기한은 바뀌지 않습니다.')}
${boardBySeg()}<div class="bar"><input class="inp grow" id="tdTitle" placeholder="새 할 일을 쓰고 Enter (예: 보고서 금요일 !중요)" aria-label="새 할 일"><input class="inp" id="tdDue" placeholder="기한 (예: 11/12)" style="width:140px" aria-label="기한"><button class="btn primary" data-act="addTodo">${ic('plus')}추가</button></div>
<p class="muted">새 할 일은 ${typeof todoGwOk === 'function' && todoGwOk() ? '그룹웨어 개인 ToDo' : '이 PC'}에 저장됩니다. 결재·접수는 처리되지 않습니다.</p>${bad ? '<div class="box warn" role="status">그룹웨어 개인 ToDo를 조회하지 못해 아래 보드에 개인 할 일이 빠져 있을 수 있습니다. <button type="button" class="btn sm" data-act="tdReload">다시 조회</button></div>' : ''}
<div id="bdCols">${rate ? (TD.list ? todoKanbanHtml() : todoListHtml()) : boardColsHtml()}</div>`;
  }
  function boardMove(id) {
    const todo = id.startsWith('todo:'), item = todo ? S.todos.find(x => 'todo:' + x.id === id) : S.a.actions.find(x => x.key === id);
    if (!item || (!todo && boardLocked(item))) return;
    const current = todo ? bucketOfTodo(item) : bucketOfAction(item);
    const effect = todo ? `완료는 그룹웨어 개인 ToDo 완료, 다른 칸은 완료 해제입니다.` : '숨김은 이 PC에서만 적용되며 그룹웨어 업무는 처리되지 않습니다.';
    S.menuOpen = 'boardMove'; S.paletteOpen = false; S.helpOpen = false;
    lastOverlayFocus = root.activeElement;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" role="dialog" aria-modal="true" aria-labelledby="boardMoveTitle" aria-describedby="boardMoveHint"><h2 id="boardMoveTitle">${esc(item.title)} 계획 이동</h2><p id="boardMoveHint">현재 칸: ${BUCKET_NAME[current]}. 실제 기한은 바뀌지 않습니다. ${effect}</p><div class="acts">${BUCKETS.filter(([b]) => b !== 'wait').map(([b, n]) => `<button class="btn" data-act="boardMoveTo" data-k="${esc(id)}" data-v="${b}" ${b === current ? 'disabled' : ''}>${b === 'done' ? (todo ? '개인 할 일 완료' : '이 PC에서 숨기기') : n}</button>`).join('')}</div><button class="btn ghost" data-act="closeOverlay">취소</button></div></div>`;
    $('#overlay button:not(:disabled)')?.focus();
  }
  const boardPending = new Set();
  async function dropTo(id, bucket) {
    if (!Object.hasOwn(BUCKET_NAME, bucket) || bucket === 'wait' || typeof id !== 'string') return;
    const t = id.startsWith('todo:') ? S.todos.find(x => 'todo:' + x.id === id) : null;
    const x = t ? null : S.a.actions.find(x => x.key === id);
    if ((!t && !x) || (x && boardLocked(x))) return;
    const owner = S.userKey, pending = `${owner}:${id}`, done = bucket === 'done', gw = !!t && boardGwTodo(id);
    if (boardPending.has(pending) || (t ? bucketOfTodo(t) : bucketOfAction(x)) === bucket) return;
    const wasDone = t ? t.status === 'done' : isHidden(id) && !resurfaced(id);
    const remote = gw && done !== wasDone;
    const focusMove = () => [...root.querySelectorAll('[data-act="boardMove"]')].find(el => el.dataset.k === id)?.focus();
    if (remote) {
      boardPending.add(pending);
      try {
        const r = typeof todoToggle === 'function' && await todoToggle(t.id, done);
        if (S.userKey !== owner) return;
        if (!r || !r.ok) { toast(r?.text || '그룹웨어 완료 상태를 저장하지 못했습니다.'); focusMove(); return; }
      } catch { if (S.userKey === owner) { toast('그룹웨어 완료 상태를 확인하지 못했습니다. 목록을 다시 확인하세요.'); focusMove(); } return; }
      finally { boardPending.delete(pending); }
    } else pushUndo('보드 이동');
    if (t && !gw) t.status = done ? 'done' : 'todo';
    if (x) {
      if (done) S.hidden[id] = Date.now();
      else { delete S.hidden[id]; delete S.snooze[id]; }
    }
    if (!done) S.plan[id] = bucket;
    else if (x?.scope !== 'ref') delete S.plan[id]; // 참고 업무는 기존 계획이 있어야 숨김 칸에도 남는다.
    planMark(id);
    const saved = saveLocal(); render(); focusMove();
    const effect = remote ? `그룹웨어 개인 ToDo 완료를 ${done ? '저장' : '해제'}했습니다.` : '';
    if (!saved) { toast(`${effect ? effect + ' ' : ''}이 PC의 변경은 저장하지 못했습니다. 현재 화면에만 반영되어 있습니다.`); return; }
    const moved = `이 PC의 “${BUCKET_NAME[bucket]}” 칸으로 옮겼습니다.`;
    if (remote) toast(done ? effect : `${effect} ${moved}`);
    else toastUndo(done ? (t ? '이 PC의 개인 할 일을 완료했습니다.' : '이 PC에서 숨겼습니다. 그룹웨어 업무는 처리되지 않았습니다.') : `${wasDone ? (t ? '완료를 해제했습니다. ' : '숨김을 해제했습니다. ') : ''}${moved}`);
  }
  // 빈 값은 기한 없음, null은 잘못된 입력을 뜻한다.
  const parseDue = v => {
    const s = String(v ?? '').trim();
    if (!s) return '';
    const full = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const short = s.match(/^(\d{1,2})[./-](\d{1,2})$/);
    if (!full && !short) return null;
    const now = R.kstNow(new Date());
    let y = full ? Number(full[1]) : Number(now.y);
    const m = Number(full ? full[2] : short[1]);
    const d = Number(full ? full[3] : short[2]);
    // 연도를 쓰지 않은 날짜가 두 달 넘게 지난 날이면 내년으로 본다(빠른 추가와 같은 기준). 12월에 '1/5'를 쓰면 내년 1월이다.
    if (short && now.m && Date.UTC(y, m - 1, d) < Date.UTC(y, now.m - 1, now.d) - 60 * 86400000) y += 1;
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (y < 1 || m < 1 || m > 12 || d < 1 || d > days[m - 1]) return null;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  const dueError = '올바른 날짜를 입력하세요. 예: 11/20 또는 2026-11-20';
  // 클릭과 Enter가 모두 호출하는 기존 입력 함수를 대체한다.
  // 목록의 빠른 추가와 같이 제목 끝의 날짜 말('금요일', '11/28', '내일')과 '!긴급'을 읽는다. 기한 칸에 쓴 날짜가 우선한다.
  addTodoFromInput = async function () {
    const titleIn = $('#tdTitle'), title = (titleIn || {}).value?.trim();
    const input = $('#tdDue'), dueRaw = (input || {}).value;
    const due = parseDue(input?.value);
    if (due === null) { toast(dueError); input?.focus(); return; }
    if (title && typeof R.tdParseQuick === 'function' && typeof todoCreate === 'function' && typeof todoGwOk === 'function' && todoGwOk()) {
      const sp = R.tdParseQuick(title), d = due || sp.due || '', start = !due && sp.due === d && sp.start ? sp.start : d;
      if (!sp.title) { toast('할 일 제목을 입력하세요.'); $('#tdTitle')?.focus(); return; }
      const r = await todoCreate({title: sp.title, due: d, start, importance: sp.imp || '0'});
      // 저장을 기다리는 동안 새로 쓴 글은 지우지 않는다(낸 글이 그대로 남아 있을 때만 비운다)
      if (r.ok) { const i = $('#tdTitle'), d2 = $('#tdDue'); if (i && String(i.value || '').trim() === title) { i.value = ''; if (d2 && d2.value === dueRaw) d2.value = ''; } }
      toast(r.ok ? `그룹웨어 ToDo에 추가했습니다${d ? ` (기한 ${d.slice(5).replace('-', '/')})` : ''}.` : r.text);
      return;
    }
    addTodo(title, due, '직접 추가');
  };

