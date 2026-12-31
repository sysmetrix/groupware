// GW 비서 · 오늘 할 일
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 오늘 할 일 -----
  // 한 줄 요약 + 필터 + 한 줄 목록. 자세한 내용과 처리 버튼은 줄을 골랐을 때 상세 창에만 나온다.
  // v1.23: 할 일은 한 목록이다. 출처(전체 · 그룹웨어 · 개인)는 목록 위 눌림 버튼으로 거른다. '개인'은 개인 ToDo 화면(mytodo)을 연다.
  // 건수는 출처별로 따로 쓴다(그룹웨어는 mineVisible, 개인은 TD.list). 조회 범위가 달라 한 숫자로 합치지 않는다.
  const todoSrcNow = () => { if (S.todoSrc === undefined && typeof TD === 'object' && TD) S.todoSrc = TD.src === 'gw' ? 'gw' : 'all'; return S.view === 'mytodo' ? 'mine' : S.todoSrc === 'gw' ? 'gw' : 'all'; };
  function todoSrcSeg() {
    const cur = todoSrcNow();
    return `${segBar('할 일 출처', 'todoSrc', [['all', '전체'], ['gw', '그룹웨어'], ['mine', '개인']], cur)}`;
  }
  // 전체 보기에 넣을 개인 ToDo: 오늘까지(기한 지남 포함)와 그 뒤. 목록 검색어를 같이 적용한다.
  function todayPersonal() {
    if (typeof TD !== 'object' || !TD || typeof todoRow !== 'function') return {state: 'none', due: [], later: []};
    if (!Array.isArray(TD.list)) return {state: TD.err ? 'err' : 'loading', due: [], later: []};
    const q = String(S.filter.q || '').trim().toLowerCase(), t0 = today();
    const open = TD.list.filter(t => !t.done && (!q || `${t.title} ${t.memo || ''} ${t.projectName || ''}`.toLowerCase().includes(q)));
    const byDue = (a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')) || R.tdImpRank(b.imp) - R.tdImpRank(a.imp); // 같은 기한이면 즉시·긴급·중요가 먼저
    const incomplete = typeof personalTodoIncomplete === 'function' && personalTodoIncomplete();
    return {state: incomplete ? 'partial' : 'ok', due: open.filter(t => t.due && t.due <= t0).sort(byDue), later: open.filter(t => !t.due || t.due > t0).sort(byDue), open: TD.list.filter(t => !t.done).length};
  }
  const todayPersonalLabel = pt => pt.state === 'loading' ? ' · 개인 ToDo 확인 중' : pt.state === 'err' || pt.state === 'none' ? ' · 개인 ToDo 확인 불가' : ` · 개인 ToDo ${pt.state === 'partial' ? '확인된 ' : ''}미완료 ${pt.open}건`;
  function vToday() {
    const src = todoSrcNow();
    if (src === 'all' && typeof TD === 'object' && TD && !TD.list && !TD.busy && !TD.err && typeof todoLoad === 'function') todoLoad({sweep: false});
    const mine = mineVisible();
    const urgent = mine.filter(x => ['overdue', 'urgent'].includes(stateOf(x))).length;
    const refN = visibleActions().filter(x => !isMine(x)).length;
    const f = S.filter;
    const tab = src === 'gw' ? S.todayTab || 'mine' : 'mine';
    const doneN = S.a.actions.filter(x => isCompleted(x.key)).length, hiddenN = S.a.actions.filter(x => (isHidden(x.key) || isSnoozed(x.key)) && !isCompleted(x.key)).length;
    const curList = tab === 'mine' ? (f.level === 'wait' ? visibleActions().filter(x => isMine(x) && stateOf(x) === 'wait') : mine) : visibleActions().filter(x => !isMine(x));
    const areas = [['all', '전체'], ['메일', '메일'], ['결재', '결재'], ['근태', '근태'], ['공지', '공지']].filter(([a]) => a === 'all' || curList.some(x => x.area === a));
    const acnt = a => a === 'all' ? curList.length : curList.filter(x => x.area === a).length;
    const gaps = groupwareTaskGaps();
    const pt = src === 'all' ? todayPersonal() : null;
    // v1.189: 왼쪽 메뉴 숫자(그룹웨어 처리·확인 + 오늘까지인 개인 할 일)가 제목 숫자와 달라 보이던 것을 풀어 쓴다.
    const navSum = gw => { const td = typeof todoNavDue === 'function' ? todoNavDue() : []; return td.length ? `<span class="muted"> · 메뉴 숫자 ${gw + td.length}건 = 그룹웨어 ${gw} + 오늘까지 개인 ${td.length}</span>` : ''; };
    const sub = `${gaps ? '확인된 ' : ''}그룹웨어 처리·확인 ${mine.length}건${urgent ? ` · <b class="u-c-var-hi">긴급 업무 ${urgent}건</b>` : ''}${pt ? `<span id="todayPersonalCount">${esc(todayPersonalLabel(pt))}</span>` : ' · 개인 ToDo 제외'}${navSum(mine.length)}`;

    const addOpen = typeof TD === 'object' && TD && TD.addOpen;
    return `${pgh('할 일', sub, typeof todoGwOk === 'function' && todoGwOk() && typeof getPendingPlansList === 'function' ? `<button class="btn sm btn-tool-rpt" data-act="tdReportOpen" title="내 계획서 중 결과보고가 없는 것을 찾아 보고서 할 일로 만듭니다">${ic('doc')}결과보고 찾기</button>` : '')}
${gaps ? '<p class="muted lean-note" role="status">일부 그룹웨어 자료를 조회하지 못해 확인된 항목만 표시합니다.</p>' : ''}
<div class="bar today-controls">
  ${todoSrcSeg()}
  ${src === 'gw' ? `<div class="seg" role="tablist" aria-label="그룹웨어 업무 구분">
    <button role="tab" aria-selected="${tab === 'mine'}" class="${tab === 'mine' ? 'on' : ''}" data-act="setTodayTab" data-v="mine">처리·확인<span class="c">${mine.length}</span></button>
    <button role="tab" aria-selected="${tab === 'ref'}" class="${tab === 'ref' ? 'on' : ''}" data-act="setTodayTab" data-v="ref" title="부서 접수·배부 등 부서 문서담당자가 처리하는 공문">부서 참고<span class="c">${refN}</span></button>
  </div>` : ''}
  ${src === 'gw' && areas.length > 1 ? segBar('그룹웨어 업무 영역', 'area', areas.map(([a, n]) => [a, n, acnt(a)]), f.area, {tabs: true}) : ''}
  <label class="srch-in"><input type="search" class="inp grow" id="qfilter" placeholder="목록에서 검색" value="${esc(f.q)}" aria-label="목록에서 검색"></label>
  ${tab === 'mine' && (f.level === 'all' || f.level === 'urgent') && !f.showHidden ? `<button class="btn sm ${f.level === 'urgent' ? 'on' : ''}" aria-pressed="${f.level === 'urgent'}" data-act="stateFilter" data-v="urgent">${src === 'all' ? '긴급·오늘 마감' : '긴급 업무만'}</button>` : ''}
  ${f.level !== 'all' && (f.level !== 'urgent' || f.showHidden) ? `<button class="btn sm on" data-act="stateFilter" data-v="all" title="이 조건 해제">${esc(STATE_GROUP[f.level] || '')}만 ${ic('x')}</button>` : ''}
  ${doneN || f.showHidden === 'done' ? `<button class="btn sm ${f.showHidden === 'done' ? 'on' : ''}" aria-pressed="${f.showHidden === 'done'}" data-act="showHidden" data-v="done" title="완료로 표시한 항목">${ic('check')}완료 ${doneN}</button>` : ''}${hiddenN || f.showHidden === true ? `<button class="btn sm ${f.showHidden === true ? 'on' : ''}" aria-pressed="${f.showHidden === true}" data-act="showHidden" data-v="hide" title="이 화면에서 숨기거나 익일로 보류한 항목">${ic('eye')}숨긴 항목 ${hiddenN}</button>` : ''}
  <span id="focusSlot" class="today-focus">${focusBtnHtml()}</span>
</div>
${src === 'all' && typeof todoGwOk === 'function' && todoGwOk() ? `<div class="bar td-add today-add${addOpen ? ' open' : ''}"><input class="inp grow" id="tdQuick" aria-label="새 개인 할 일" placeholder="개인 할 일을 쓰고 Enter (예: 보고서 금요일 !중요)" autocomplete="off"><button class="btn primary" data-act="tdAdd">${ic('plus')}추가</button><button type="button" class="btn td-add-more" data-act="tdAddMore" aria-expanded="${!!addOpen}">${addOpen ? '접기' : '더 보기'}</button><button class="btn td-add-x" data-act="tdNew">${ic('plus')}자세히</button></div>` : ''}

${typeof natLine === 'function' ? natLine('mytodo') : ''}
<div id="batch">${batchBar()}</div>
<div id="qlist">${queueRows()}</div>${S.settings?.singleKeyShortcuts !== false && src !== 'mine' && mine.length ? '<p class="keyline muted" aria-label="할 일 단축키">그룹웨어 업무 줄에서 <kbd>J</kbd><kbd>K</kbd> 이동 · <kbd>Enter</kbd> 열기 · <kbd>E</kbd> 완료 · <kbd>S</kbd> 익일 재표시 · <kbd>X</kbd> 숨기기 · <kbd>T</kbd> 내 할 일 추가</p>' : ''}`;
  }

  // 렌더링과 방향키·범위 선택이 같은 순서와 조건을 사용한다.
  function todayQueue() {
    const all = queue(), lvl = S.filter.level;
    if (S.todoSrc === 'gw' && (S.todayTab || 'mine') === 'ref') return all.filter(x => !isMine(x));
    const mine = all.filter(x => isMine(x) && (lvl === 'wait' ? stateOf(x) === 'wait' : stateOf(x) !== 'wait')).filter(x => lvl === 'all' || (lvl === 'urgent' ? ['overdue', 'urgent'].includes(stateOf(x)) : stateOf(x) === lvl));
    return ['urgent', 'todo', 'check', 'confirm', 'wait'].flatMap(st => mine.filter(x => STATE_GROUP[stateOf(x)] === STATE_GROUP[st]));
  }
  // v1.106.11: '하나씩 처리'는 필터줄 오른쪽 끝에 둔다(예전엔 목록 위에 혼자 한 줄을 차지했다). 필터가 바뀌면 refreshQueue가 이 자리만 다시 그린다.
  const focusBtnHtml = () => {
    const f = S.filter, can = !f.showHidden && todayQueue().some(x => isMine(x) && ['doc', 'mail', 'attendance', 'conflict', 'notice'].includes(x.type));
    return can ? `<button class="btn sm" data-act="focusStart" title="차례로 처리 (F)">${ic('play')}그룹웨어 하나씩 처리</button>` : '';
  };
  const queueRows = () => {
    const all = todayQueue();
    const f = S.filter, filtered = f.q.trim() || f.level !== 'all' || f.area !== 'all' || f.showHidden || f.onlyNew;
    const shown = all.length + (todoSrcNow() === 'all' && !f.showHidden ? (p => p.late.length + p.due.length + p.later.length)(todayPersonalShown(f.level)) : 0);
    const tools = filtered ? `<div class="today-results"><span class="muted" role="status">조건에 맞는 ${shown}건</span><button class="linkbtn" data-act="todayReset">검색·필터 초기화</button></div>` : '';
    return tools + todayResults(all);
  };
  function todayResults(all) {
    const lvl = S.filter.level;
    const tab = S.todoSrc === 'gw' ? S.todayTab || 'mine' : 'mine';

    const gaps = groupwareTaskGaps();
    if (todoSrcNow() === 'all') return todayAllRows(all, lvl, gaps);
    if (tab === 'ref') {
      const refs = all.filter(x => !isMine(x));
      if (!refs.length) {
        return `<div class="list"><div class="empty"><div class="ill u-w-36px u-h-36px u-c-var-ok">${ic('check', '')}</div><b>${gaps ? '부서 참고 공문을 모두 확인할 수 없습니다' : '조건에 맞는 부서 참고 공문이 없습니다'}</b></div></div>`;
      }
      return `<p class="muted lean-note">부서 문서담당자가 처리하는 공문입니다. 내 업무라면 줄 끝의 ⋯에서 “내 일로 지정”을 누르세요.</p><div class="list" role="list">${refs.map(x => actionRow(x, true)).join('')}</div>`;
    }

    const mine = all;
    const groups = [];
    for (const st of ['urgent', 'todo', 'check', 'confirm', 'wait']) {
      const xs = mine.filter(x => STATE_GROUP[stateOf(x)] === STATE_GROUP[st]);
      if (xs.length && !groups.some(g => g.name === STATE_GROUP[st])) groups.push({name: STATE_GROUP[st], xs});
    }
    const body = groups.map(g => `<div class="grp">${esc(g.name)}<span class="c">${g.xs.length}</span></div><div class="list" role="list">${g.xs.map(x => actionRow(x)).join('')}</div>`).join('');
    const empty = !mine.length ? (gaps ? todayEmpty('gap', '일부 자료를 조회하지 못했습니다', '전체 목록을 확인할 수 없습니다. 새로 조회한 뒤 다시 확인해 주세요.') : S.filter.showHidden === 'done' ? todayEmpty('done', '완료한 항목이 없습니다', '항목을 완료로 표시하면 여기에 모입니다.') : S.filter.showHidden ? todayEmpty('filter', '숨긴 항목이 없습니다', '숨기거나 익일로 보류한 항목이 여기에 모입니다.') : S.filter.q || lvl !== 'all' || S.filter.area !== 'all' ? todayEmpty('filter', '조건에 맞는 항목이 없습니다', '조건을 풀면 전체 목록을 볼 수 있습니다.') : todayEmpty('none', '지금 처리할 그룹웨어 항목이 없습니다', '결재·메일·공지에서 확인할 일이 생기면 여기에 모입니다.')) : '';
    return empty + body;
  }

  // 빈 목록 안내: 원형 아이콘 + 제목 + 한 줄 설명 + 알맞은 단추(고정 문구만 쓰므로 esc로 한 번 거른다).
  function todayEmpty(kind, title, hint) {
    const ico = {none: 'inbox', filter: 'search', gap: 'alert', done: 'check'}[kind] || 'inbox';
    const act = kind === 'filter' ? '<button class="btn sm" data-act="todayReset">조건 해제</button>' : kind === 'gap' || kind === 'none' ? `<button class="btn sm" data-act="refresh">${ic('refresh')}새로 고침</button>` : '';
    return `<div class="list"><div class="empty empty-card ${kind}" role="status"><span class="empty-ic" aria-hidden="true">${ic(ico)}</span><b>${esc(title)}</b>${hint ? `<p>${esc(hint)}</p>` : ''}${act}</div></div>`;
  }

  // 전체 보기: 출처를 구별하고 기한이 지난 일과 오늘 마감을 먼저 보여 준다.
  // 상태 거르기(급한 일만 등)나 숨긴 항목 보기는 그룹웨어 기준이므로, 급한 일만 볼 때는 오늘까지인 개인 ToDo만 함께 둔다.
  const TODAY_LATER_MAX = 20;
  // 전체 보기에 나올 개인 ToDo: 기한 지남·오늘 마감·그 뒤(최대 TODAY_LATER_MAX건). 상태 거르기나 숨긴 항목 보기에서는 오늘까지인 것만 함께 둔다.
  function todayPersonalShown(lvl) {
    const pt = S.filter.showHidden ? {state: 'ok', due: [], later: []} : todayPersonal();
    const day = today(), pDue = lvl === 'all' || lvl === 'urgent' ? pt.due : [], later = lvl === 'all' ? pt.later : [];
    return {pt, late: pDue.filter(t => t.due < day), due: pDue.filter(t => t.due === day), later, laterShown: later.slice(0, TODAY_LATER_MAX)};
  }
  function todayAllRows(all, lvl, gaps) {
    const {pt, late, due, later: pLater, laterShown} = todayPersonalShown(lvl);
    const tdList = ts => ts.length ? `<div class="td-list today-td" role="list" aria-label="개인 ToDo">${ts.map(t => todoRow(t, {pick: true})).join('')}</div>` : '';
    const group = (label, count, content) => count ? `<h2 class="grp">${esc(label)}<span class="c">${count}</span></h2>${content}` : '';
    const gwGroup = st => { const xs = all.filter(x => STATE_GROUP[stateOf(x)] === STATE_GROUP[st]); return group('그룹웨어 · ' + STATE_GROUP[st], xs.length, `<div class="list" role="list">${xs.map(x => actionRow(x)).join('')}</div>`); };
    const body = gwGroup('urgent') + group('개인 · 기한 경과', late.length, tdList(late)) + group('개인 · 오늘 마감', due.length, tdList(due)) + ['todo', 'check', 'confirm', 'wait'].map(gwGroup).join('');
    const later = pLater.length ? `<h2 class="grp">개인 ToDo · 내일 이후·기한 없음<span class="c">${pLater.length}</span></h2>${tdList(laterShown)}${pLater.length > TODAY_LATER_MAX ? `<p class="muted lean-note">외 ${pLater.length - TODAY_LATER_MAX}건 · <button class="linkbtn" data-act="todoSrc" data-v="mine">개인 ToDo 전체 보기</button></p>` : ''}` : '';
    const pNote = pt.state === 'loading' ? '<p class="muted lean-note" role="status">개인 ToDo를 조회 중입니다.</p>' : pt.state === 'err' ? '<p class="muted lean-note" role="status">개인 ToDo를 조회하지 못해 그룹웨어 업무만 보여 드립니다.</p>' : pt.state === 'partial' ? '<p class="muted lean-note" role="status">개인 ToDo는 확인된 목록만 보입니다.</p>' : '';
    if (!body && !later && pNote && !gaps) return pNote;
    if (!body && !later) return pNote + (gaps ? todayEmpty('gap', '일부 자료를 조회하지 못했습니다', '전체 목록을 확인할 수 없습니다. 새로 조회한 뒤 다시 확인해 주세요.') : S.filter.q || lvl !== 'all' ? todayEmpty('filter', '조건에 맞는 할 일이 없습니다', '조건을 풀면 전체 목록을 볼 수 있습니다.') : todayEmpty('none', '지금 할 일이 없습니다', '그룹웨어 업무와 개인 ToDo에 처리할 일이 생기면 여기에 모입니다.'));
    return pNote + body + later;
  }

  // 그룹웨어 문서에서 처리해야 끝나는 업무의 동사. 이 줄은 처리 단추가 먼저이고, [완료]는 테두리만 둔다(누르면 목록에서만 빠져 처리한 것으로 착각하기 쉽다).
  const DOC_VERB = {pending: '결재하기', rejected: '수정 재상신', myReceipt: '접수하기', deptWaiting: '접수하기', distWaiting: '배부하기', sendWaiting: '발송하기'};
  // 한 건 = 한 줄: 상태 · 제목 · 할 일 한마디 · 기한 · 일시. 담당·문서번호·미리보기·처리 버튼은 상세 창에서 본다.
  function actionRow(x, ref = false) {
    const st = stateOf(x);
    const k = esc(x.key);
    const hot = x.deadline && x.deadline.dday <= 1 && ['overdue', 'urgent'].includes(st);
    const dl = x.deadline && x.deadline.date && !ref ? `<span class="bdg date ${hot ? 'hot' : ''}" title="기한">${ic('clock')}${esc(x.deadline.date.slice(5).replace('-', '/'))}${x.deadline.time ? ' ' + esc(x.deadline.time) : ''}</span>` : '';
    const stale = isHidden(x.key) && Date.now() - S.hidden[x.key] > 86400_000;
    const facts = (x.facts && x.facts.length ? x.facts : [x.kind, x.detail]).filter(Boolean).slice(0, 4);
    const head = ref ? (x.refReason || x.kind) : (x.headline || x.kind);
    const typeIcon = {doc: 'doc', mail: 'mail', notice: 'bell', attendance: 'clock', leave: 'cal', conflict: 'alert'}[x.type] || 'doc';
    const doneMk = typeof doneHas === 'function' && doneHas(x.key);
    const note = isSnoozed(x.key) ? '익일 재표시' : isCompleted(x.key) ? (stale ? '완료(목록 잔존)' : '완료') : isHidden(x.key) ? (stale ? '숨김(목록 잔존)' : '숨김') : S.plan[x.key] ? (BUCKET_NAME[S.plan[x.key]] || '') : '';
    const done = !ref && !doneMk && !isCompleted(x.key) && (typeof doneOffered === 'function' ? doneOffered(x) : st === 'confirm');
    const verb = !ref && x.type === 'doc' && !doneMk && !isCompleted(x.key) && !isHidden(x.key) ? DOC_VERB[x.base] || '' : '';
    const tip = [x.title, head, ...facts].filter(Boolean).join(' · ');
    return `<div class="row lean ${ref ? 'ref' : ''} ${S.sel && S.sel.key === x.key ? 'sel' : ''} ${isHidden(x.key) || isSnoozed(x.key) ? 'hid' : ''} ${S.multi.has(x.key) ? 'multi' : ''}" role="listitem" tabindex="0" data-act="selAction" data-k="${k}" title="${esc(tip)}">
      ${ref ? `<span class="type-icon">${ic(typeIcon)}</span>` : `<label class="task-pick"><input class="ck" type="checkbox" data-act="multi" data-k="${k}" ${S.multi.has(x.key) ? 'checked' : ''} aria-label="선택: ${esc(x.title)} (여러 건 처리용)"></label>`}
      <span class="bdg ${ref ? 'info' : st}">${ref ? '참고' : STATE_NAME[st]}</span>
      <div class="mn"><span class="t">${S.newKeys.has(x.key) ? '<span class="bdg new">새</span> ' : ''}${esc(x.title)}</span>${verb && x.base !== 'rejected' ? '' : `<span class="what ${ref ? '' : st}">${esc(head)}</span>`}</div>
      ${dl}${note ? `<span class="bdg tag">${esc(note)}</span>` : ''}
      <span class="w">${esc(shortWhen(x.when))}</span>
      <span class="qa">${!ref && (isHidden(x.key) || isSnoozed(x.key)) ? `<button type="button" class="btn sm" data-act="unhide" data-k="${k}" title="${isCompleted(x.key) ? '완료 취소(다른 PC에서도 다시 보입니다)' : '다시 목록에 표시'}" aria-label="${isCompleted(x.key) ? '완료 취소' : '다시 표시'}: ${esc(x.title)}">${isCompleted(x.key) ? '완료 취소' : '다시 표시'}</button>` : ''}<button class="btn sm ghost icon" data-act="rowMenu" data-k="${k}" title="보류·숨기기·할 일에 추가" aria-label="${esc(x.title)} 더 보기">${ic('more')}</button>${verb ? `<button type="button" class="btn sm primary go-btn" data-act="actGo" data-k="${k}" title="그룹웨어 문서를 엽니다. 처리는 문서에서 직접 합니다" aria-label="${verb}: ${esc(x.title)}">${verb}</button>` : ''}${done ? `<button type="button" class="btn sm done-btn${verb ? ' line' : ''}" data-act="markDone" data-k="${k}" title="처리했으면 완료로 표시합니다(그룹웨어 기록은 바뀌지 않습니다)" aria-label="완료 처리: ${esc(x.title)}">${ic('check')}완료</button>` : ''}</span>
    </div>`;
  }

  const shortWhen = w => { const s = String(w || ''); if (!s) return ''; const d = s.slice(0, 10); if (d === today()) return s.slice(11, 16) || '오늘'; return s.slice(5, 10).replace('-', '/'); };
  // 선택은 그룹웨어 업무(업무 키)와 개인 ToDo('td:<id>')가 섞일 수 있다. 화면에서 사라진 선택은 일괄 처리 대상에서 뺀다.
  function batchBar() {
    if (S.multi.size) {
      const shown = new Set(todayQueue().filter(isMine).map(x => x.key));
      if (todoSrcNow() === 'all') { const p = todayPersonalShown(S.filter.level); for (const t of [...p.late, ...p.due, ...p.laterShown]) shown.add('td:' + t.id); }
      for (const k of S.multi) if (!shown.has(k)) S.multi.delete(k);
    }
    if (!S.multi.size) return '';
    const td = [...S.multi].filter(k => String(k).startsWith('td:')).length, gw = S.multi.size - td;
    const gwTip = td ? ' title="선택한 그룹웨어 업무에만 적용됩니다"' : '';
    return `<div class="batch"><b>${S.multi.size}건 선택됨${gw && td ? ` (그룹웨어 ${gw} · 개인 ${td})` : ''}</b>${gw ? `<button class="btn sm done-btn" data-act="batchDone"${gwTip}>${ic('check')}${td ? '그룹웨어 완료' : '완료'}</button><button class="btn sm" data-act="batchFocus"${gwTip}>${ic('play')}선택한 것 하나씩 처리</button><button class="btn sm" data-act="batchSnooze"${gwTip}>익일 재표시</button><button class="btn sm" data-act="batchTodo"${gwTip}>할 일에 추가</button><button class="btn sm" data-act="batchHide"${gwTip}>숨기기</button><button class="btn sm" data-act="batchCsv"${gwTip}>엑셀로 저장</button>` : ''}${td ? `<button class="btn sm done-btn" data-act="batchTdDone">${ic('check')}${gw ? '개인 완료' : '완료'}</button><button class="btn sm" data-act="batchTdLater" title="오늘까지인 개인 할 일을 다음 근무일로 연기합니다">개인 할 일 기한을 ${esc(typeof todoLaterDay === 'function' ? todoLaterDay().label : '익일로')} 연기</button>` : ''}<button class="btn sm ghost" data-act="batchClear">선택 해제</button></div>`;
  }
  const refreshQueue = () => {
    const count = $('#todayPersonalCount'); if (count) count.textContent = todayPersonalLabel(todayPersonal());
    const l = $('#qlist'), active = root.activeElement, id = active?.dataset.id, act = active?.dataset.act;
    const restore = l?.contains(active) && id && ['tdSel', 'tdToggle', 'tdLater'].includes(act);
    const rowK = l?.contains(active) ? active.closest?.('.row[data-k]')?.dataset.k : '';
    if (l) l.innerHTML = queueRows();
    if (rowK && !restore) [...l.querySelectorAll('.row[data-k]')].find(r => r.dataset.k === rowK)?.focus({preventScroll: true});
    { const fs = $('#focusSlot'); if (fs) htmlSet(fs, focusBtnHtml()); }
    const b = $('#batch'); if (b) b.innerHTML = batchBar();
    if (restore) {
      const row = [...l.querySelectorAll('.td-main[data-id]')].find(el => el.dataset.id === id);
      const same = row?.parentElement.querySelector('[data-act="' + act + '"]');
      (same || row || l.querySelector('.td-main, .row[tabindex]') || $('#qfilter'))?.focus({preventScroll: true});
    }
    renderNav(); renderHead();
  };
  // ---------- 다른 영역이 할 일 목록의 출처·탭을 바꿀 때 쓰는 창구(R2: S.todoSrc·S.todayTab·S.filter 는 홈 영역만 바꾼다) ----------
  function todaySetSource(src) { S.todoSrc = src; if (typeof todoSrcRemember === 'function') todoSrcRemember(src); if (src === 'all') { S.filter = {...S.filter, area: 'all'}; S.todayTab = 'mine'; } }
  function todayShowReference() { S.filter = {...S.filter, level: 'all', area: 'all', q: '', onlyNew: false, showHidden: false}; S.todoSrc = 'gw'; S.todayTab = 'ref'; }
