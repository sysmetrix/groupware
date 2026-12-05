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
  function vBoard() {
    const cards = [];
    for (const x of S.a.actions) if (onBoard(x) && !boardLinked(x)) cards.push({id: x.key, kind: 'act', b: bucketOfAction(x), title: x.title, sub: x.headline || x.kind, pri: x.priority});
    for (const t of S.todos) cards.push({id: `todo:${t.id}`, kind: 'todo', b: bucketOfTodo(t), title: t.title, sub: `${t.due ? `기한 ${t.due.slice(5).replace('-', '/')} (${ddayText(R.dday(t.due))})` : '기한 없음'}${t.source ? ' · ' + t.source : ''}`});
    return `${pgh('할 일', '카드를 끌어 계획 칸을 옮깁니다 · 실제 기한은 그대로')}
<div class="bar"><input class="inp grow" id="tdTitle" placeholder="새 할 일을 쓰고 Enter" aria-label="새 할 일"><input class="inp" id="tdDue" placeholder="기한 (예: 11/12)" style="width:140px" aria-label="기한"><button class="btn primary" data-act="addTodo">${ic('plus')}추가</button></div>
<div class="board">${BUCKETS.map(([b, n]) => { const cs = cards.filter(c => c.b === b); return `<div class="col" ${b === 'wait' ? '' : `data-drop="${b}"`}><div class="col-h"><span>${n}</span><span class="muted">${cs.length}</span></div>${cs.map(c => `<div class="card ${c.kind} ${c.pri || ''}" draggable="${c.b !== 'wait'}" data-drag="${esc(c.id)}" data-act="boardCard" data-k="${esc(c.id)}" tabindex="0" title="누르면 내용 보기 · 계획 이동 버튼으로 칸 변경"><div>${esc(c.title)}</div><div class="d">${esc(c.sub)}</div>${c.b !== 'wait' ? `<button class="btn sm" data-act="boardMove" data-k="${esc(c.id)}" aria-label="${esc(c.title)} 계획 이동">계획 이동</button>` : ''}${c.kind === 'todo' ? `<div class="acts" style="margin-top:6px"><button class="btn sm" data-act="todoEdit" data-id="${esc(c.id.slice(5))}">고치기</button><button class="btn sm danger" data-act="todoDel" data-id="${esc(c.id.slice(5))}">지우기</button></div>` : ''}</div>`).join('') || `<div class="hint">${b === 'wait' ? '결재 대기 항목이 없습니다' : '여기로 끌어다 놓으세요'}</div>`}</div>`; }).join('')}</div>
<p class="muted" style="margin-top:12px">파란 줄 카드는 그룹웨어 업무라 그룹웨어에서 처리해야 사라집니다. 노란 줄 카드는 내가 적은 할 일입니다${S.todosGw ? '(그룹웨어 개인 ToDo에 저장, 칸 이동은 이 PC의 계획 표시)' : '(이 PC에만 저장)'}.</p>`;
  }
  function boardMove(id) {
    const t = id.startsWith('todo:') ? S.todos.find(x => 'todo:' + x.id === id) : S.a.actions.find(x => x.key === id);
    if (!t || (!id.startsWith('todo:') && bucketOfAction(t) === 'wait')) return;
    S.menuOpen = 'boardMove'; S.paletteOpen = false; S.helpOpen = false;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" role="dialog" aria-label="계획 이동"><h2>계획 이동</h2><p>실제 기한은 바꾸지 않습니다.</p><div class="acts">${BUCKETS.filter(([b]) => b !== 'wait').map(([b, n]) => `<button class="btn" data-act="boardMoveTo" data-k="${esc(id)}" data-v="${b}">${n}</button>`).join('')}</div><button class="btn ghost" data-act="closeOverlay">취소</button></div></div>`;
    $('#overlay button')?.focus();
  }
  function dropTo(id, bucket) {
    if (!BUCKET_NAME[bucket] || bucket === 'wait' || typeof id !== 'string') return;
    const t = id.startsWith('todo:') ? S.todos.find(x => 'todo:' + x.id === id) : null;
    const x = t ? null : S.a.actions.find(x => x.key === id);
    if ((!t && !x) || (x && bucketOfAction(x) === 'wait')) return;
    if (t && /^td\d+$/.test(t.id) && typeof todoToggle === 'function') {
      // 그룹웨어 ToDo: '끝냄' 칸은 완료로 저장, 다른 칸은 이 PC의 계획 표시만 바꾼다(기한은 그대로)
      if (bucket === 'done') { delete S.plan[id]; saveLocal(); todoToggle(t.id, true).then(r => toast(r.ok ? '끝냄으로 표시했습니다(그룹웨어 ToDo 완료).' : r.text)); return; }
      if (t.status === 'done') todoToggle(t.id, false);
      S.plan[id] = bucket; saveLocal(); render(); toast(`"${BUCKET_NAME[bucket]}" 칸으로 옮겼습니다. 실제 기한은 유지됩니다.`); return;
    }
    pushUndo('보드 이동');
    if (t) {
      t.status = bucket === 'done' ? 'done' : 'todo';
      if (bucket === 'done') delete S.plan[id]; else S.plan[id] = bucket;
    } else {
      if (bucket === 'done') { S.hidden[id] = Date.now(); delete S.plan[id]; }
      else { delete S.hidden[id]; delete S.snooze[id]; S.plan[id] = bucket; }
    }
    const saved = saveLocal(); render();
    [...root.querySelectorAll('[data-act="boardMove"]')].find(el => el.dataset.k === id)?.focus();
    if (!saved) { toast('계획을 저장하지 못했습니다. 현재 화면에만 반영되어 있습니다. 저장 공간을 확인하세요.'); return; }
    toastUndo(`"${BUCKET_NAME[bucket]}" 칸으로 옮겼습니다. 실제 기한은 유지됩니다.`);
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
  addTodoFromInput = function () {
    const title = ($('#tdTitle') || {}).value?.trim();
    const input = $('#tdDue');
    const due = parseDue(input?.value);
    if (due === null) { toast(dueError); input?.focus(); return; }
    addTodo(title, due, '직접 추가');
  };

