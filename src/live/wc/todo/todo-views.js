// GW 비서 · 내 할 일 보기 더하기 (v1.20): 그룹웨어 ToDo 화면과 같은 칸반·일정표(간트)·진행률·여러 개 추가.
// todo/todo.js의 TD·todo* 함수를 쓴다. 쓰기는 모두 그룹웨어 ToDo로 가며, 결과를 그대로 알린다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const personalTodoIncomplete = () => TD.complete === false || TD.cached || !!TD.err;
  // v1.23 홈 '핵심 4'의 할 일 줄과 '먼저 할 일'이 쓰는 개인 ToDo 오늘까지 현황. 건수 문구는 예전 홈 카드와 같다.
  function personalHomeDue() {
    const known = Array.isArray(TD.list), incomplete = personalTodoIncomplete();
    const due = known ? todoNavDue() : [];
    const t0 = today(), dueToday = due.filter(t => t.due === t0), late = due.filter(t => t.due && t.due < t0).sort((a, b) => String(a.due).localeCompare(String(b.due)));
    // v1.81.2: 전체 목록을 확인했으면 0건은 쓰지 않는다(홈 줄이 '0건'으로 길어지지 않게). 일부만 읽었을 때는 0건도 '확인된'과 함께 그대로 쓴다(없다고 단정하지 않게).
    const lateN = due.length - dueToday.length;
    const text = !known ? (TD.err ? '개인 할 일을 읽지 못했습니다' : '개인 할 일 확인 중') : incomplete ? `개인 확인된 오늘 마감 ${dueToday.length}건 · 기한 지남 ${lateN}건 · 전체 목록 확인 불가` : [dueToday.length ? `개인 오늘 마감 ${dueToday.length}건` : '', lateN ? `개인 기한 지남 ${lateN}건` : ''].filter(Boolean).join(' · ') || '개인 마감 없음';
    return {known, incomplete, text, late, today: dueToday, n: due.length};
  }

  // v1.23 할 일 한 목록: 출처 눌림 버튼(전체 · 그룹웨어 · 개인). 버튼은 home/today.js todoSrcSeg가 그린다.
  // 전체로 돌아올 때는 그룹웨어 전용 거르기(영역·부서 참고)를 푼다. 그 거르기는 전체 보기에 보이지 않아 숨은 조건이 되기 때문이다.
  HOME_ACTS.todoSrc = (el, v) => {
    if (v === 'mine') { go('mytodo'); return; }
    todaySetSource(v === 'gw' ? 'gw' : 'all');
    if (S.view !== 'today') go('today'); else renderMain();
  };

  const TODO_VIEWS = [['list', '목록'], ['chain', '이어보기'], ['route', '결재 진행'], ['timeline', '일정표']]; // 진행률 보드는 위쪽 [보드] 탭 하나로 모았다(보드 안에서 '계획/진행률'을 고른다)
  function todoViewSeg() {
    return `${segBar('개인 ToDo 보기 방식', 'tdView', TODO_VIEWS, TD.view)}`;
  }
  // 일정표는 찾기·중요도와 화면에 보이는 종류·사업 거르기를 적용한다. 보드에는 거르기 단추가 없으므로 모두 보인다(안 보이는 거르기로 빠지지 않게).
  function todoBaseFiltered() {
    if (S.view === 'board') return TD.list || [];
    const q = TD.q.trim().toLowerCase();
    return (TD.list || []).filter(t => (!q || `${t.title} ${t.memo} ${t.creatorName || ''} ${t.projectName || ''}`.toLowerCase().includes(q)) && (TD.imp === 'all' || t.imp === TD.imp) && (!TD.kind || (TD.kind === '-' ? !t.kind : t.kind === TD.kind)) && (!TD.biz || R.tdBizKey(t.biz) === TD.biz));
  }

  // ---------- 진행률 ----------
  async function todoSetRate(id, rate) {
    const t = todoFind(id);
    if (!t) return {ok: false, text: '목록에서 이 할 일을 찾지 못했습니다.'};
    if (!t.canProgress) return {ok: false, text: '내가 담당자인 ToDo만 진행률을 바꿀 수 있습니다.'};
    const n = Math.max(0, Math.min(100, Math.round(Number(rate) || 0)));
    if (n >= 100) return todoToggle(id, true); // 반복 할 일의 다음 회차 만들기와 같은 길로
    t.rate = n; t.done = false; t.doneDate = ''; todoMirror(); todoRerender(); // 먼저 화면에 반영하고 그룹웨어 결과로 다시 맞춘다
    try { await GW.todoSetProgress(id, n); await todoLoad({force: true}); return {ok: true, rate: n}; }
    catch (e) { logError('todo.rate', e.message); await todoLoad({force: true}); return {ok: false, text: typeof todoFail === 'function' ? todoFail(e, '진행률을 저장하지 못했습니다') : '진행률을 저장하지 못했습니다: ' + todoErr(e)}; }
  }

  // ---------- 칸반(예정·진행·완료) ----------
  const TODO_KAN = [['todo', '예정'], ['doing', '진행'], ['done', '완료']];
  const todoKanCol = t => { const s = R.tdState(t); return s === 'late' ? (t.rate > 0 ? 'doing' : 'todo') : s; }; // 기한이 지나도 진행률이 있으면 '진행'
  function todoKanCard(t) {
    const st = R.tdState(t), i = TODO_KAN.findIndex(c => c[0] === todoKanCol(t));
    const mv = t.canProgress ? `<span class="td-kmv">${i > 0 ? `<button class="btn sm ghost" data-act="tdKanMove" data-id="${esc(t.id)}" data-v="${TODO_KAN[i - 1][0]}" aria-label="${esc(t.title)}을(를) ${TODO_KAN[i - 1][1]}(으)로">← ${esc(TODO_KAN[i - 1][1])}</button>` : ''}${i < 2 ? `<button class="btn sm ghost" data-act="tdKanMove" data-id="${esc(t.id)}" data-v="${TODO_KAN[i + 1][0]}" aria-label="${esc(t.title)}을(를) ${TODO_KAN[i + 1][1]}(으)로">${esc(TODO_KAN[i + 1][1])} →</button>` : ''}</span>` : '';
    return `<div class="td-kc ${st === 'late' ? 'late' : ''}" ${t.canProgress ? `draggable="true" data-drag="todo:${esc(t.id)}"` : ''} role="listitem"><button class="td-main" data-act="tdSel" data-id="${esc(t.id)}"><span class="td-t" title="${esc(t.title)}">${todoImpBadge(t)}${typeof todoTitleHtml === 'function' ? todoTitleHtml(t) : esc(t.title)}</span><span class="td-sub">${t.due ? `<span class="${st === 'late' ? 'td-late' : ''}">${esc(todoPeriod(t))} · ${esc(st === 'late' ? '지연' : todoDdayText(t.due))}</span>` : ''}${st === 'doing' ? todoProg(t) : ''}${t.readonly ? `<span>${esc(t.creatorName || '다른 사람')}님이 준 ToDo</span>` : ''}${(t.checklist || []).length ? `<span>체크 ${t.checklist.filter(c => c.done).length}/${t.checklist.length}</span>` : ''}</span></button>${typeof todoQuickLinksHtml === 'function' ? todoQuickLinksHtml(t) : ''}${mv}</div>`;
  }
  function todoKanbanHtml() {
    if (!TD.list) return '';
    const all = R.tdSortBy(todoBaseFiltered(), TD.sort);
    const cols = TODO_KAN.map(([k, n]) => [k, n, all.filter(t => todoKanCol(t) === k && (k !== 'done' || R.tdDoneWithin(t, TD.doneSpan)))]);
    return `<p class="muted td-hint">카드를 끌어 옮기거나 [→] 버튼을 누르면 그룹웨어 ToDo의 진행률이 바뀝니다(예정 0% · 진행 10% 이상 · 완료 100%). 완료 칸은 '끝낸 일' 기간(${TD.doneSpan === 'week' ? '최근 1주' : TD.doneSpan === 'month' ? '최근 1달' : '전체'})만 보입니다.</p><div class="td-kan">${cols.map(([k, n, l]) => `<section class="td-kcol" data-drop="tdk:${k}" aria-label="${esc(n)} ${l.length}건"><h3 class="td-gh">${esc(n)} <span class="muted">${l.length}</span></h3><div class="td-klist" role="list">${l.slice(0, 60).map(todoKanCard).join('') || `<p class="muted">${personalTodoIncomplete() ? '전체 목록 확인 불가' : '없음'}</p>`}${l.length > 60 ? `<p class="muted">외 ${l.length - 60}건은 목록 보기에서 보세요.</p>` : ''}</div></section>`).join('')}</div>`;
  }
  async function todoKanbanDrop(dragId, col) {
    const id = String(dragId || '').replace(/^todo:/, '');
    const t = todoFind(id);
    if (!t || !TODO_KAN.some(c => c[0] === col) || todoKanCol(t) === col) return;
    const rate = col === 'todo' ? 0 : col === 'done' ? 100 : (t.rate > 0 && t.rate < 100 ? t.rate : 10);
    const owner = currentKey, r = await todoSetRate(id, rate);
    if (currentKey !== owner) return;
    toast(r.ok ? `“${t.title}”을(를) ${TODO_KAN.find(c => c[0] === col)[1]}(으)로 옮겼습니다(진행률 ${rate}%).` : r.text);
  }

  // ---------- 일정표(그룹웨어 간트 보기) ----------
  const todoMonday = iso => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const todoAddDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function todoTimelineHtml() {
    if (!TD.list) return '';
    const days = 28, from = TD.tlFrom || todoMonday(today()), t0 = today();
    const src = todoBaseFiltered().filter(t => !t.done || R.tdDoneWithin(t, TD.doneSpan));
    const bars = R.tdTimeline(src, from, days);
    const noDate = src.filter(t => !t.done && !t.due).length;
    const head = Array.from({length: days}, (_, i) => { const d = todoAddDays(from, i), w = new Date(d + 'T00:00:00Z').getUTCDay(); return `<span class="tl-d ${w === 0 || w === 6 ? 'off' : ''} ${d === t0 ? 'now' : ''}" title="${esc(d)}">${i === 0 || d.endsWith('-01') ? `${Number(d.slice(5, 7))}/` : ''}${Number(d.slice(8, 10))}</span>`; }).join('');
    const tcol = (Date.parse(t0) - Date.parse(from)) / 86400000;
    const now = tcol >= 0 && tcol < days ? `<span class="tl-now" style="left:calc(${tcol} * 100% / ${days})" aria-hidden="true"></span>` : '';
    const rows = bars.map(({t, col, span, cutL, cutR}) => { const st = R.tdState(t); return `<div class="tl-row"><button class="tl-lab" data-act="tdSel" data-id="${esc(t.id)}" title="${esc(t.title)}">${todoImpBadge(t)}${typeof todoTitleHtml === 'function' ? todoTitleHtml(t) : esc(t.title)}</button><div class="tl-track" style="--tl-days:${days}">${now}<button class="tl-bar st-${st} ${cutL ? 'cut-l' : ''} ${cutR ? 'cut-r' : ''}" style="grid-column:${col + 1} / span ${span}" data-act="tdSel" data-id="${esc(t.id)}" aria-label="${esc(`${t.title} ${todoPeriod(t)} ${R.TD_STATES.find(s => s[0] === st)[1]}${st === 'doing' ? ' ' + t.rate + '%' : ''}`)}">${st === 'doing' ? `${t.rate}%` : st === 'late' ? '지연' : st === 'done' ? '완료' : ''}</button></div></div>`; }).join('');
    return `<div class="bar tl-nav"><button class="btn sm" data-act="tdTl" data-v="-14" aria-label="2주 전">${ic('back')}2주 전</button><b>${esc(todoMd(from))} ~ ${esc(todoMd(todoAddDays(from, days - 1)))}</b><button class="btn sm" data-act="tdTl" data-v="0">이번 주</button><button class="btn sm" data-act="tdTl" data-v="14" aria-label="2주 뒤">2주 뒤</button><span class="muted">막대를 누르면 자세히 봅니다.${noDate ? ` 기한 없는 할 일 ${noDate}건은 목록 보기에서 보세요.` : ''}</span></div>
<div class="tl" role="list" aria-label="할 일 일정표"><div class="tl-row tl-h"><span class="tl-lab">할 일</span><div class="tl-track" style="--tl-days:${days}">${head}</div></div>${rows || `<p class="muted" style="padding:10px">${personalTodoIncomplete() ? '전체 목록을 확인할 수 없습니다.' : '이 기간에 걸친 할 일이 없습니다.'}</p>`}</div>`;
  }

  // ---------- 댓글(읽기). 쓰기는 그룹웨어 ToDo 화면에서 한다(받은 ToDo는 준 사람에게 알림이 간다) ----------
  const TD_CM = {};
  async function todoCommentsLoad(id, force = false) {
    if (!GW.todoComments) return;
    const c = TD_CM[id];
    if (c && (c.busy || (!force && Date.now() - c.at < 60000))) return;
    TD_CM[id] = {...(c || {}), busy: true, at: Date.now()};
    try { const r = await GW.todoComments(id); TD_CM[id] = {at: Date.now(), list: r.comments, more: r.more}; }
    catch (e) { TD_CM[id] = {at: Date.now(), err: todoErr(e), list: c && c.list}; logError('todo.comments', e.message); }
    const box = $('#tdeCm'); if (box && TD.sel === id) box.innerHTML = todoCommentsInner(todoFind(id));
  }
  function todoCommentsInner(t) {
    if (!t) return '';
    const c = TD_CM[t.id];
    const n = c && c.list ? c.list.filter(x => !x.deleted).length : t.replies;
    const head = `<h3>댓글 <span class="muted">${n || 0}</span></h3>`;
    const write = `<button class="btn sm ghost" data-act="openUrl" data-url="${esc(GW.todoLink ? GW.todoLink(t.id) : '')}" data-title="그룹웨어 ToDo">${ic('ext')}그룹웨어에서 댓글 쓰기</button>`;
    if (!t.replies && !(c && c.list && c.list.length)) return `${head}<p class="muted">없음</p>${write}`;
    if (!c || (c.busy && !c.list)) return `${head}<p class="muted"><span class="spin"></span> 댓글을 읽는 중…</p>`;
    const rows = (c.list || []).map(x => `<div class="td-cm ${x.reply ? 're' : ''}"><div class="td-cm-h"><b>${esc(x.who || '(이름 없음)')}</b><span class="muted">${esc(x.dept || '')} · ${esc(String(x.at || '').slice(5, 16).replace('-', '/'))}</span></div>${x.deleted ? '<p class="muted">지운 댓글입니다.</p>' : `<p>${esc(x.text).replace(/\n/g, '<br>')}${x.files ? ` <span class="muted">${ic('clip')}파일 ${x.files}</span>` : ''}</p>`}</div>`).join('');
    return `${head}${c.err ? `<p class="err">댓글을 읽지 못했습니다: ${esc(c.err)}</p>` : ''}${rows}${c.more ? '<p class="muted">더 있는 댓글은 그룹웨어에서 보세요.</p>' : ''}${write}`;
  }
  function todoCommentsHtml(t) {
    if (!t || !GW.todoComments) return '';
    if (t.replies && !TD_CM[t.id]) setTimeout(() => todoCommentsLoad(t.id), 0);
    return `<div class="td-sec" id="tdeCm" aria-live="polite">${todoCommentsInner(t)}</div>`;
  }

  // ---------- 편집기 덧붙임 ----------
  function todoEditorInfoHtml(t) {
    const st = R.tdState(t), sn = R.TD_STATES.find(s => s[0] === st)[1];
    const bits = [`<span class="td-stb td-st-${st}">${esc(sn)}${st === 'doing' ? ' ' + t.rate + '%' : ''}</span>`, t.creatorName && t.readonly ? `준 사람 ${esc(t.creatorName)}` : '', t.projectName ? `프로젝트 ${esc(t.projectName)}` : '', t.created ? `등록 ${esc(todoMd(t.created))}` : '', t.modified ? `수정 ${esc(todoMd(t.modified))}` : '', t.files ? `${ic('clip')}첨부 ${t.files}` : '', t.replies ? `댓글 ${t.replies}` : ''].filter(Boolean);
    return `<p class="td-info">${bits.join(' · ')}${t.files || t.replies ? ` <button class="btn sm ghost" data-act="openUrl" data-url="${esc(GW.todoLink ? GW.todoLink(t.id) : '')}" data-title="그룹웨어 ToDo">${ic('ext')}첨부·댓글 보기</button>` : ''}</p>`;
  }
  // 다른 사람이 준 ToDo·프로젝트 ToDo: 그룹웨어처럼 담당자는 진행률·완료만 바꾼다
  function todoEditorReadonlyHtml(t) {
    return `<div class="td-ed-h"><h2>받은 할 일</h2><div class="acts">${t.canProgress ? `<button class="btn sm primary" data-act="tdRoSave" data-id="${esc(t.id)}">진행률 저장</button>` : ''}<button class="btn sm ghost" data-act="tdClose" aria-label="닫기">${ic('x')}닫기</button></div></div>
<h3 class="td-ro-t" title="${esc(t.title)}">${todoImpBadge(t)}${typeof todoTitleHtml === 'function' ? todoTitleHtml(t) : esc(t.title)}</h3>${todoEditorInfoHtml(t)}
<p class="muted">${t.due ? `기간 ${esc(todoPeriod(t))} · ${esc(todoDdayText(t.due))}` : '기한 없음'}</p>
${t.memo ? `<div class="td-ro-memo">${esc(t.memo).replace(/\n/g, '<br>')}</div>` : ''}
${typeof todoLinksHtml === 'function' ? `<div class="td-lk-sec">${todoLinksHtml(t, {ro: true})}</div>` : ''}${typeof todoPeopleHtml === 'function' && R.tdPeople(t.meta).length ? `<div class="td-lk-sec">${todoPeopleHtml(t, {ro: true})}</div>` : ''}
${(t.checklist || []).length ? `<div class="td-sec"><h3>하위 ToDo <span class="muted">${t.checklist.filter(c => c.done).length}/${t.checklist.length}</span></h3>${t.checklist.map(c => `<div class="td-cl ${c.done ? 'done' : ''}"><span>${c.done ? '✓ ' : ''}${esc(c.title)}</span></div>`).join('')}</div>` : ''}
<div class="td-sec td-attachments"><h3>첨부파일</h3><div id="tdeExistingFiles" aria-live="polite">${todoExistingFilesHtml(t)}</div></div>
${todoCommentsHtml(t)}
${t.canProgress ? `<div class="td-sec"><label class="td-f">진행률 <b id="tdeRateV">${Number(t.rate) || 0}%</b><input class="td-range" type="range" id="tdeRate" min="0" max="100" step="10" value="${Number(t.rate) || 0}"></label><div class="acts td-ed-acts"><button class="btn done-btn line${t.done ? ' on' : ''}" data-act="tdToggle" data-id="${esc(t.id)}">${ic('check')}${t.done ? '완료 취소' : '완료'}</button></div></div>` : '<p class="muted">내가 담당자가 아니어서 여기서는 바꿀 수 없습니다.</p>'}
<div class="acts td-ed-acts"><button class="btn" data-act="openUrl" data-url="${esc(GW.todoLink ? GW.todoLink(t.id) : '')}" data-title="그룹웨어 ToDo">${ic('ext')}그룹웨어에서 보기</button><button class="btn" data-act="tdCopyLink" data-id="${esc(t.id)}">링크 복사</button></div>
<p class="muted td-hint">제목·기간·내용은 준 사람이 그룹웨어에서 고칩니다.</p>`;
  }

  // ---------- 여러 개 추가(그룹웨어 '일괄등록'을 엑셀 없이) ----------
  function todoBulkOpen() {
    closeOverlay(); S.paletteOpen = true;
    const dueNow = (($('#tdQuickDue') || {}).value) || today(), impNow = (($('#tdQuickImp') || {}).value) || '0';
    TD.bulkKind = typeof todoQKind === 'function' ? todoQKind() : '';
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg td-bulk-dlg" data-stop="1" role="dialog" aria-label="할 일 여러 개 추가"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
<h2>할 일 여러 개 추가</h2>
<p class="muted td-bulk-help">한 줄에 하나씩 쓰거나, 메모·메일의 목록을 붙여 넣으세요. 오른쪽에서 어떻게 읽었는지 바로 확인합니다.</p>
<div class="td-bulk-grid">
<div class="td-bulk-in"><div class="td-bulk-lh"><label for="tdeBulk">할 일 목록</label><span id="tdBulkCnt" class="muted">0/30줄</span></div>
<textarea class="inp td-bulk" id="tdeBulk" rows="9" placeholder="자문회의 자료 준비 금요일&#10;결과보고서 초안 11/24~11/28 !긴급&#10;다과 견적 받기"></textarea>
<div class="td-bulk-tips">줄 끝에 쓰면 자동으로 읽습니다 <code>금요일</code><code>11/28</code><code>11/24~11/28</code><code>!중요</code><code>!긴급</code><code>!즉시</code> 글머리(-, 1.)는 떼어 냅니다.</div>
<div class="td-bulk-def"><b>쓰지 않은 줄은</b>${todoDateField('tdeBulkDue', dueNow, '기본 기한')}<label for="tdeBulkImp" class="vh">기본 중요도</label><select class="inp" id="tdeBulkImp" aria-label="기본 중요도">${R.TD_IMPS.slice().reverse().map(([v, n]) => `<option value="${v}"${v === impNow ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><span class="muted">로 추가</span></div>
<div class="td-bulk-def td-bulk-kd" id="tdBulkKinds"><b>종류</b>${todoBulkKindsHtml()}</div></div>
<div class="td-bulk-out"><div class="td-bulk-lh"><b>추가될 할 일</b><span id="tdBulkSum" class="muted"></span></div><div id="tdBulkPrev" class="td-bulk-prev" aria-live="polite"></div></div>
</div>
<div class="acts td-bulk-acts"><span class="muted">Ctrl+Enter로 바로 추가</span><span class="sp"></span><button class="btn" data-act="closeOverlay">취소</button><button class="btn primary" data-act="tdBulkSave" id="tdBulkGo" disabled>추가</button></div></div></div>`;
    todoBulkPreview();
    setTimeout(() => $('#tdeBulk')?.focus(), 30);
  }
  const todoBulkKindsHtml = () => R.TD_KINDS.map(k => `<button type="button" class="td-kt sm${TD.bulkKind === k ? ' on' : ''}" data-k="${esc(k)}" data-act="tdBulkKind" data-v="${esc(k)}" aria-pressed="${TD.bulkKind === k}" title="${esc(R.TD_KIND_HINT[k])}">${esc(k)}</button>`).join('') + '<span class="muted">줄에 이미 종류가 있으면 그대로 둡니다</span>';
  function todoBulkPreview() {
    const box = $('#tdBulkPrev'), go = $('#tdBulkGo'); if (!box) return;
    const {rows, more} = todoBulkRows();
    const wd = iso => '일월화수목금토'[new Date(iso + 'T00:00:00Z').getUTCDay()] || '';
    const when = r => (r.start !== r.due ? todoMd(r.start) + '~' : '') + todoMd(r.due) + ' (' + wd(r.due) + ')';
    const row = (r, i) => `<li class="td-bp-row"><span class="td-bp-n">${i + 1}</span><div class="td-bp-m"><span class="td-bp-t">${esc(r.title)}</span><span class="td-bp-s">${r.imp !== '0' ? `<span class="td-imp-b td-imp-${esc(r.imp)}">${esc(R.tdImpLabel(r.imp))}</span>` : ''}<span class="td-bp-d${r.own ? '' : ' def'}">${esc(when(r))}${r.own ? '' : ' · 기본'}</span>${r.due < today() ? '<span class="td-bp-past">지난 날짜</span>' : ''}</span></div><button type="button" class="btn icon ghost sm td-bp-x" data-act="tdBulkDrop" data-v="${+r.line}" aria-label="${esc(r.title)} 빼기" title="이 줄 빼기">${ic('x')}</button></li>`;
    box.innerHTML = rows.length ? `<ol class="td-bp">${rows.map(row).join('')}</ol>${more ? `<p class="td-bp-warn">31번째 줄부터 ${more}건은 한 번에 추가되지 않습니다. 나눠서 추가하세요.</p>` : ''}` : '<div class="td-bp-empty"><b>아직 읽은 줄이 없습니다</b><span>왼쪽에 쓰거나 붙여 넣으면 여기에 한 건씩 나타납니다.</span></div>';
    const cnt = $('#tdBulkCnt'), sum = $('#tdBulkSum');
    if (cnt) cnt.textContent = `${rows.length + more}/30줄`;
    if (sum) sum.textContent = rows.length ? `${rows.length}건` : '';
    if (go) { go.disabled = !rows.length; go.textContent = rows.length ? `${rows.length}건 추가` : '추가'; }
  }
  async function todoBulkSave(el) {
    if (TD.bulkBusy) return;
    const rows = todoBulkRows().rows;
    if (!rows.length) return;
    if (!todoGwOk()) { toast('그룹웨어 ToDo에 연결하지 못했습니다. 그룹웨어를 새로고침한 뒤 다시 시도하세요.'); return; }
    TD.bulkBusy = true; if (el) { el.disabled = true; el.innerHTML = '<span class="spin"></span> 저장 중…'; }
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const failed = [], uncertain = [], sent = [];
    let ok = 0;
    try {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const end = typeof todoTask === 'function' ? todoTask() : () => {};
        try { const x = await GW.todoCreate({title: r.title, due: todoYmd(r.due), start: todoYmd(r.start), importance: r.imp, dday: true}); ok++; sent.push([end, x && x.id, {title: r.title, due: r.due, start: r.start, imp: r.imp, dday: !!r.due}]); }
        catch (e) { end(e && e.code === 'UNKNOWN' ? 'unsure' : 'fail'); if (e && e.code === 'UNKNOWN') uncertain.push(r.title); else failed.push(r.title); logError('todo.bulk', e.message); if (e && e.code === 'RATE') { failed.push(...rows.slice(i + 1).map(x => x.title)); break; } }
      }
    } finally { TD.bulkBusy = false; }
    const read = await todoLoad({force: true});
    for (const [end, id, want] of sent) end(typeof todoReadBack === 'function' ? todoReadBack(read, id, want) : 'unsure');
    const live = typeof overlayLive !== 'function' || overlayLive(mark);
    const unkNote = uncertain.length ? `반영 여부 미확인 ${uncertain.length}건(목록에서 먼저 확인): ${uncertain.join(', ').slice(0, 90)}` : '';
    if ((failed.length || uncertain.length) && !live) {
      toast([`${ok}건 추가`, failed.length && `저장 못 한 ${failed.length}건: ${failed.join(', ').slice(0, 90)}`, unkNote].filter(Boolean).join(', '));
      return;
    }
    if (failed.length) { const ta = $('#tdeBulk'); if (ta) { ta.value = failed.join('\n'); todoBulkPreview(); } if (el) el.disabled = false; toast(`${ok}건을 추가했습니다. ${failed.length}건은 저장하지 못해 입력칸에 남겼습니다.${unkNote ? ' ' + unkNote : ''}`); return; }
    if (live) closeOverlay();
    toast(unkNote ? `${ok}건 추가 완료 · ${unkNote}` : `그룹웨어 ToDo에 ${ok}건을 추가했습니다.`);
  }

  // 줄을 읽은 결과에 '쓰지 않은 줄' 기본 기한·중요도를 채운다(own: 줄에 직접 쓴 날짜). 미리보기와 저장이 같은 계산을 쓴다.
  function todoBulkRows() {
    const dv = (($('#tdeBulkDue') || {}).value) || '', df = {due: /^\d{4}-\d{2}-\d{2}$/.test(dv) ? dv : today(), imp: (($('#tdeBulkImp') || {}).value) || '0'};
    const p = R.tdParseBulk((($('#tdeBulk') || {}).value) || '');
    const kd = TD.bulkKind || '', ttl = r => kd && typeof R.tdTitleParse === 'function' && !R.tdTitleParse(r.title).kind ? R.tdTitleCompose({kind: kd, name: r.title}) : r.title;
    return {more: p.more || 0, rows: p.rows.map(r => { const due = r.due || df.due; return {...r, title: ttl(r), own: !!r.due, due, start: r.start || due, imp: r.imp && r.imp !== '0' ? r.imp : df.imp}; })};
  }

  // ---------- 처리기 ----------
  HOME_ACTS.tdView = (el, v) => { if (typeof todoCanChangeView === 'function' && !todoCanChangeView()) return; if (!TODO_VIEWS.some(x => x[0] === v)) return; TD.view = v; S.multi?.clear(); todoPrefsSave(); renderMain(); root.querySelector(`[data-act="tdView"][data-v="${v}"]`)?.focus(); };
  HOME_ACTS.tdTl = (el, v) => { const n = Number(v) || 0; TD.tlFrom = n ? todoAddDays(TD.tlFrom || todoMonday(today()), n) : ''; todoRefreshList(); root.querySelector(`[data-act=tdTl][data-v="${n}"]`)?.focus(); };
  HOME_ACTS.tdKanMove = async el => { await todoKanbanDrop(el.dataset.id, el.dataset.v); };
  HOME_ACTS.tdRoSave = async el => { const v = Number((($('#tdeRate') || {}).value) || 0); el.disabled = true; const r = await todoSetRate(el.dataset.id, v); toast(r.ok ? `진행률 ${v}%를 그룹웨어에 저장했습니다.` : r.text); if (S.view === 'mytodo') renderMain(); };
  HOME_ACTS.tdCopyLink = el => { const u = GW.todoLink ? GW.todoLink(el.dataset.id) : ''; if (!u) return; if (typeof copyText === 'function') copyText(u); else { try { navigator.clipboard.writeText(u); toast('링크를 복사했습니다.'); } catch { toast(u); } } };
  HOME_ACTS.tdBulk = () => todoBulkOpen();
  HOME_ACTS.tdBulkSave = el => todoBulkSave(el);
  HOME_ACTS.tdBulkKind = (el, v) => { TD.bulkKind = TD.bulkKind === v ? '' : v; const b = $('#tdBulkKinds'); if (b) b.innerHTML = '<b>종류</b>' + todoBulkKindsHtml(); todoBulkPreview(); };
  // 미리보기에서 ✕: 그 줄을 입력칸에서 지운다
  HOME_ACTS.tdBulkDrop = (el, v) => { const ta = $('#tdeBulk'); if (!ta) return; const n = Number(v); ta.value = ta.value.replace(/\r\n/g, '\n').split('\n').filter((_, i) => i !== n).join('\n'); todoBulkPreview(); ta.focus(); };

  // ---------- 퇴근 전 마무리·예전 할 일 옮기기 (todo/todo.js에서 옮김) ----------
  // 미룰 날(다음 근무일)과 버튼 글자. 그룹웨어 휴일 목록에는 대체공휴일이 없어 법정 공휴일 계산과 합친다. 줄마다 부르므로 그날 값은 한 번만 셈한다.
  function todoLaterDay() {
    const g = todoLaterDay, t0 = today(), hol = S.raw?.data?.schedule?.holidays, y = Number(t0.slice(0, 4));
    if (!g.v || g.t0 !== t0 || g.hol !== hol) { g.t0 = t0; g.hol = hol; g.v = R.tdLaterDay(t0, [...(Array.isArray(hol) ? hol : []), ...(typeof R.workHoursKrHolidays === 'function' ? R.workHoursKrHolidays(`${y}0101`, `${y + 1}0131`) : [])]); }
    return g.v;
  }
  // 퇴근 전 마무리 창: 오늘까지인데 끝내지 않은 일을 끝냄·다음 근무일로·날짜 지정으로 정리. 받은 할 일은 기한을 바꿀 수 없어 옮기기에서 뺀다.
  function todoWrapHtml() {
    const list = TD.list ? R.tdWrapUp(TD.list) : [];
    const nx = todoLaterDay(), mv = list.filter(todoCanLater);
    return `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" role="dialog" aria-label="퇴근 전 마무리" style="width:min(640px,94vw)"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2 class="u-mt-0">퇴근 전 마무리</h2>
${list.length ? `<p class="muted">${personalTodoIncomplete() ? '확인된 ' : ''}오늘까지인데 끝내지 않은 할 일 ${list.length}건입니다. 다음 근무일은 ${esc(todoMd(nx.due))}입니다.${mv.length < list.length ? ` 받은 할 일 ${list.length - mv.length}건은 기한을 옮길 수 없습니다.` : ''}</p><div class="td-list" role="list">${list.map(t => `<div class="td-row" role="listitem"><span class="td-main"><span class="td-t">${t.important ? `<span class="td-star">${ic('star')}</span>` : ''}${esc(t.title)}</span><span class="td-sub"><span class="${R.dday(t.due) < 0 ? 'td-late' : ''}">${esc(t.due.slice(5).replace('-', '/'))} · ${esc(todoDdayText(t.due))}</span></span></span><span class="acts">${t.canProgress ? `<button class="btn sm done-btn" data-act="tdWrapDone" data-id="${esc(t.id)}">${ic('check')}완료</button>` : ''}${todoCanLater(t) ? `<button class="btn sm" data-act="tdWrapNext" data-id="${esc(t.id)}">${esc(nx.label)}</button><button class="btn sm ghost" data-act="tdWrapPick" data-id="${esc(t.id)}">날짜</button>` : ''}</span></div>`).join('')}</div><div class="acts u-jc-flex-end u-mt-14px"><button class="btn" data-act="closeOverlay">닫기</button>${mv.length ? `<button class="btn primary" data-act="tdWrapAll">확인한 ${mv.length}건을 ${esc(nx.label)}</button>` : ''}</div>` : `<p>${!TD.list || personalTodoIncomplete() ? '오늘까지 남은 개인 ToDo를 모두 확인할 수 없습니다.' : '오늘까지 남은 할 일이 없습니다. 수고하셨습니다.'}</p><div class="acts u-jc-flex-end"><button class="btn primary" data-act="closeOverlay">닫기</button></div>`}</div></div>`;
  }
  function todoWrapOpen() { if (!TD.list && !TD.err && todoGwOk()) { const mark = typeof overlayMark === 'function' ? overlayMark() : 0; todoLoad({force: true}).then(() => { if ((TD.list || TD.err) && (typeof overlayLive !== 'function' || overlayLive(mark))) todoWrapOpen(); }); return; } closeOverlay(); S.paletteOpen = true; $('#overlay').innerHTML = todoWrapHtml(); setTimeout(() => $('#overlay button.primary')?.focus(), 30); }
  const todoWrapRefresh = () => { if ($('#overlay .dlg[aria-label="퇴근 전 마무리"]')) $('#overlay').innerHTML = todoWrapHtml(); };

  HOME_ACTS.tdWrap = () => todoWrapOpen();
  HOME_ACTS.tdWrapDone = async el => { await tdToggleRun(el.dataset.id, true); todoWrapRefresh(); };
  HOME_ACTS.tdWrapNext = async el => { const t = todoFind(el.dataset.id); if (todoCanLater(t)) await todoLaterRun([t]); todoWrapRefresh(); };
  HOME_ACTS.tdWrapPick = async el => {
    const id = el.dataset.id;
    const v = await askForm({title: '기한 바꾸기', fields: [{label: '새 기한 (예: 11/28, 다음주 월요일)', value: ''}]});
    if (!v) { todoWrapOpen(); return; }
    const due = R.tdParseDue(v[0]);
    if (!due) { toast('날짜를 알아보지 못했습니다.'); todoWrapOpen(); return; }
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const r = await todoSave(id, {due}); if (!r.ok) toast(r.text);
    if (typeof overlayLive !== 'function' || overlayLive(mark)) todoWrapOpen();
  };
  HOME_ACTS.tdWrapAll = async () => {
    const list = TD.list ? R.tdWrapUp(TD.list).filter(todoCanLater) : [];
    if (list.length) await todoLaterRun(list);
    todoWrapRefresh();
  };
  HOME_ACTS.tdMigrate = async el => {
    const legacy = todoLegacy(); if (!legacy.length || TD.migrating) return;
    TD.migrating = true; if (el) el.disabled = true;
    let ok = 0;
    try {
      for (const t of legacy) {
        const r = await todoCreate({title: t.title, due: t.due || '', meta: {src: t.source || undefined, u: t.url || undefined, k: t.key || undefined}});
        if (r.ok) { ok++; store.set('todosLegacy', todoLegacy().filter(x => x.id !== t.id)); } // 옮긴 것은 바로 빼서 다시 눌러도 겹치지 않게
      }
    } finally { TD.migrating = false; }
    toast(`예전 할 일 ${ok}건을 그룹웨어 ToDo로 옮겼습니다${ok < legacy.length ? ` (${legacy.length - ok}건 실패, 다시 눌러 주세요)` : ''}.`);
    renderMain();
  };
  HOME_ACTS.tdMigrateSkip = async () => { const msg = '이 PC에만 있던 예전 할 일을 옮기지 않고 지울까요?'; const ok = typeof askConfirm === 'function' ? await askConfirm('예전 할 일 지우기', msg, '지우기', true) : confirm(msg); if (!ok) return; store.set('todosLegacy', []); renderMain(); };
  HOME_ACTS.tdLinkClose = () => { TD.linkOpen = false; TD.linkQ = ''; todoRefreshSections(); $('#tdeLn [data-act=tdLinkFind]')?.focus(); };
  HOME_ACTS.tdLinkFind = () => { TD.linkQ = ($('#tdeLinkQ') || {}).value || ''; TD.linkOpen = true; todoRefreshSections(); const q = $('#tdeLinkQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } };
  HOME_ACTS.tdLinkAdd = el => {
    const c = todoLinkCandidates(TD.linkQ)[Number(el.dataset.i)]; if (!c) return;
    todoAttachSource(c);
  };
  function todoAttachSource(c) {
    const link = {t: c.t === 'mail' ? 'mail' : 'doc', k: c.k, ti: c.ti, u: c.u || undefined, no: c.no || undefined, mb: c.mb || undefined, uid: c.uid || undefined};
    const max = R.TD_MAX_LN, cur = TD.sel === 'new' ? ((TD.draft && TD.draft.meta && TD.draft.meta.ln) || []) : (() => { const t = todoFind(TD.sel); return t ? ((TD.edMeta || t.meta || {}).ln || []) : null; })();
    if (!cur) return;
    if (cur.some(x => x.k === link.k || (link.u && x.u === link.u))) { TD.linkOpen = false; todoRefreshSections(); toast('이미 연결된 문서입니다.'); return; }
    if (cur.length >= max) { toast('연결은 ' + max + '개까지 둘 수 있습니다. 쓰지 않는 연결을 끊고 다시 연결하세요.'); return false; }
    if (TD.sel === 'new') { const d = {...(TD.draft || {meta: {}}), ...todoDraftFromEditor()}; d.meta = {...(d.meta || {}), ln: [...cur, link]}; TD.draft = d; }
    else { const t = todoFind(TD.sel); const m = TD.edMeta || t.meta || {}; TD.edMeta = {...m, ln: [...cur, link]}; }
    TD.linkOpen = false; TD.dirty = true; todoRefreshSections(); toast('연결했습니다. [저장]을 누르면 그룹웨어에 남습니다.'); return true;
  };
  // 고치는 중인 연결 목록을 바꾼다(저장 전까지 그룹웨어에는 반영되지 않는다)
  function todoSetLinks(fn) {
    if (TD.sel === 'new') { const d = {...(TD.draft || {meta: {}}), ...todoDraftFromEditor()}; d.meta = {...(d.meta || {}), ln: fn((d.meta && d.meta.ln) || [])}; TD.draft = d; }
    else { const t = todoFind(TD.sel); if (!t) return false; const m = TD.edMeta || t.meta || {}; TD.edMeta = {...m, ln: fn(m.ln || [])}; }
    TD.dirty = true; return true;
  }
  HOME_ACTS.tdLinkDel = el => {
    const i = Number(el.dataset.i); let l = null;
    if (!todoSetLinks(ln => { l = ln[i]; return ln.filter((_, k) => k !== i); }) || !l) return;
    TD.lnDrop = {sel: TD.sel, i, l}; todoRefreshSections(); $('#tdeLn [data-act=tdLinkUndo]')?.focus();
  };
  HOME_ACTS.tdLinkUndo = () => {
    const d = TD.lnDrop; if (!d || d.sel !== TD.sel) return;
    TD.lnDrop = null; todoSetLinks(ln => ln.some(x => x.k === d.l.k) || ln.length >= R.TD_MAX_LN ? ln : [...ln.slice(0, d.i), d.l, ...ln.slice(d.i)]);
    todoRefreshSections(); $('#tdeLn .td-lk-go')?.focus();
  };
  // 메모의 긴 기안문 주소를 연결 문서로 옮긴다. 연결 자리가 없으면 메모를 건드리지 않는다.
  HOME_ACTS.tdMemoToLink = el => {
    const memo = $('#tdeMemo'), link = memo && R.tdMemoLinks(memo.value, location.origin).find(l => l.url === el.dataset.url), item = R.tdMemoToLn(link);
    if (!item) { toast('메모에서 이 주소를 찾지 못했습니다.'); return; }
    const before = memo.value; memo.value = R.tdMemoDropUrl(before, link.url);
    if (todoAttachSource(item) !== true) { memo.value = before; todoRefreshSections(); return; }
    $('#tdeLn .td-lk-go')?.focus();
  };
  // 연결한 문서를 새 탭으로 연다(같은 출처 주소만). 고치던 내용은 그대로 남는다. 메일은 처리 창에서 연다.
  function todoLinkGo(l) {
    if (l && l.t === 'mail' && l.uid && typeof openItem === 'function') openItem({type: 'mail', ref: {box: l.mb || 'INBOX', uid: l.uid}, title: l.ti, url: S.a && S.a.mail && S.a.mail.url});
    else if (l && l.u && typeof HOME_ACTS.tdMemoLinkTab === 'function') HOME_ACTS.tdMemoLinkTab({dataset: {url: l.u}});
    else toast('이 항목은 열 수 있는 주소가 없습니다. 그룹웨어에서 찾아 주세요.');
  }
  HOME_ACTS.tdLinkTab = el => {
    const t = TD.sel === 'new' ? TD.draft : todoFind(TD.sel);
    todoLinkGo((((TD.sel !== 'new' && TD.edMeta) || (t && t.meta) || {}).ln || [])[Number(el.dataset.i)]);
  };
  // 목록 줄에서 바로 열기(자세히 창을 열지 않는다)
  HOME_ACTS.tdLinkQuick = el => { const t = todoFind(el.dataset.id); todoLinkGo(((t && t.meta && t.meta.ln) || [])[Number(el.dataset.i)]); };
  HOME_ACTS.tdLinkOpen = el => {
    const t = TD.sel === 'new' ? TD.draft : todoFind(TD.sel);
    const lm = (TD.sel !== 'new' && TD.edMeta) || (t && t.meta) || {}; const l = (lm.ln || [])[Number(el.dataset.i)]; if (!l) return;
    const act = S.a && S.a.actions.find(x => x.key === l.k);
    if (act) { if (TD.dirty && !confirm('고치던 내용이 저장되지 않았습니다. 문서를 열면 이 화면을 떠납니다. 계속할까요?')) return; TD.dirty = false; if (go('today')) selectAction(act.key, {openDocument: true}); return; }
    if (l.t === 'mail' && l.uid && typeof openItem === 'function') { openItem({type: 'mail', ref: {box: l.mb || 'INBOX', uid: l.uid}, title: l.ti, url: S.a && S.a.mail && S.a.mail.url}); return; }
    if (l.u) openUrl(l.u, {title: l.ti || '연결 문서'});
    else toast('이 항목은 지금 목록에 없어 열 수 없습니다. 그룹웨어에서 찾아 주세요.');
  };

