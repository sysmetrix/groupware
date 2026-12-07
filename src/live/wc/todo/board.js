// GW 비서 · 할 일 보드(끌어 놓기)와 할 일 입력 날짜 읽기. work/search-board.js 에서 옮김(R2, 2026-12-06).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 할 일 보드 (drag & drop) -----
  const BUCKETS = [['late', '밀린 일'], ['today', '오늘'], ['tomorrow', '내일'], ['week', '이번 주'], ['later', '나중에'], ['wait', '결재 대기'], ['done', '끝냄·숨김']];
  const BUCKET_NAME = Object.fromEntries(BUCKETS);
  const onBoard = x => x.scope !== 'ref' || !!S.plan[x.key];
  const boardLinked = x => S.todos.some(t => t.key === x.key && t.status !== 'done');
  const endOfWeek = () => { const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return R.kstNow(d).date; };
  function bucketOfTodo(t) {
    if (t.status === 'done') return 'done';
    if (BUCKET_NAME[S.plan[`todo:${t.id}`]]) return S.plan[`todo:${t.id}`];
    if (!t.due) return 'later';
    const n = R.dday(t.due);
    return n < 0 ? 'late' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : t.due <= endOfWeek() ? 'week' : 'later';
  }
  function bucketOfAction(x) {
    if (isHidden(x.key) && !resurfaced(x.key)) return 'done';
    const st = stateOf(x);
    if (st === 'wait') return 'wait';
    if (BUCKET_NAME[S.plan[x.key]]) return S.plan[x.key];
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
${todo ? `<div class="acts" style="margin-top:6px"><button class="btn sm" data-act="todoEdit" data-id="${esc(c.id.slice(5))}" aria-label="${title} 고치기">고치기</button><button class="btn sm danger" data-act="todoDel" data-id="${esc(c.id.slice(5))}" aria-label="${title} 지우기">지우기</button></div>` : ''}</div>`;
  }
  function vBoard() {
    const cards = [];
    for (const x of S.a.actions) if (onBoard(x) && !boardLinked(x)) cards.push({id: x.key, kind: 'act', b: bucketOfAction(x), title: x.title, sub: x.headline || x.kind, pri: x.priority, open: true, locked: boardLocked(x)});
    for (const t of S.todos) cards.push({id: `todo:${t.id}`, kind: 'todo', b: bucketOfTodo(t), title: t.title, open: boardGwTodo(`todo:${t.id}`) || !!t.url, sub: `${t.due ? `기한 ${t.due.slice(5).replace('-', '/')} (${ddayText(R.dday(t.due))})` : '기한 없음'}${t.source ? ' · ' + t.source : ''}`});
    return `${pgh('할 일', '카드를 끌거나 계획 이동으로 칸을 바꿉니다. 실제 기한은 바뀌지 않습니다.')}
<div class="bar"><input class="inp grow" id="tdTitle" placeholder="새 할 일을 쓰고 Enter (예: 보고서 금요일 !중요)" aria-label="새 할 일"><input class="inp" id="tdDue" placeholder="기한 (예: 11/12)" style="width:140px" aria-label="기한"><button class="btn primary" data-act="addTodo">${ic('plus')}추가</button></div>
<p class="muted">새 할 일은 ${typeof todoGwOk === 'function' && todoGwOk() ? '그룹웨어 개인 ToDo' : '이 PC'}에 저장됩니다. 결재·접수는 처리되지 않습니다.</p>
<div class="board">${BUCKETS.map(([b, n]) => { const cs = cards.filter(c => c.b === b); return `<section class="col" aria-label="${n}, ${cs.length}건" ${b === 'wait' ? '' : `data-drop="${b}"`}><div class="col-h"><span>${n}</span><span class="muted">${cs.length}</span></div>${cs.map(boardCardHtml).join('') || `<div class="hint">${b === 'wait' ? '결재 대기 항목이 없습니다' : '계획된 항목이 없습니다'}</div>`}</section>`; }).join('')}</div>`;
  }
  function boardMove(id) {
    const todo = id.startsWith('todo:'), item = todo ? S.todos.find(x => 'todo:' + x.id === id) : S.a.actions.find(x => x.key === id);
    if (!item || (!todo && boardLocked(item))) return;
    const current = todo ? bucketOfTodo(item) : bucketOfAction(item);
    const effect = todo ? `끝냄은 그룹웨어 개인 ToDo 완료, 다른 칸은 완료 해제입니다.` : '숨김은 이 PC에서만 적용되며 그룹웨어 업무는 처리되지 않습니다.';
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
    const y = full ? Number(full[1]) : Number(R.kstNow(new Date()).y);
    const m = Number(full ? full[2] : short[1]);
    const d = Number(full ? full[3] : short[2]);
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (y < 1 || m < 1 || m > 12 || d < 1 || d > days[m - 1]) return null;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  const dueError = '올바른 날짜를 입력하세요. 예: 11/20 또는 2026-11-20';
  // 클릭과 Enter가 모두 호출하는 기존 입력 함수를 대체한다.
  // 목록의 빠른 추가와 같이 제목 끝의 날짜 말('금요일', '11/28', '내일')과 '!긴급'을 읽는다. 기한 칸에 쓴 날짜가 우선한다.
  addTodoFromInput = async function () {
    const title = ($('#tdTitle') || {}).value?.trim();
    const input = $('#tdDue');
    const due = parseDue(input?.value);
    if (due === null) { toast(dueError); input?.focus(); return; }
    if (title && typeof R.tdParseQuick === 'function' && typeof todoCreate === 'function' && typeof todoGwOk === 'function' && todoGwOk()) {
      const sp = R.tdParseQuick(title), d = due || sp.due || '', start = !due && sp.due === d && sp.start ? sp.start : d;
      if (!sp.title) { toast('할 일 제목을 입력하세요.'); $('#tdTitle')?.focus(); return; }
      const r = await todoCreate({title: sp.title, due: d, start, importance: sp.imp || '0'});
      toast(r.ok ? `그룹웨어 ToDo에 추가했습니다${d ? ` (기한 ${d.slice(5).replace('-', '/')})` : ''}.` : r.text);
      return;
    }
    addTodo(title, due, '직접 추가');
  };

