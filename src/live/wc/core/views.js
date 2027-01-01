// GW 비서 · views
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- views ----------
  // 뒤로·앞으로(core/lifecycle.js): 메뉴 안에서 바뀌는 화면을 그 영역이 여기에 등록한다. 새 탭·보기를 만들면 함께 등록한다.
  // at() = 지금 자리(JSON으로 비교, 바뀌면 기록 한 칸) · put(자리, 곁들임) = 그리기 전에 상태에 넣기 · then(자리, 곁들임) = 그린 뒤 다시 읽을 것 · soft() = 자리는 아니지만 돌아왔을 때 이어질 것(읽는 중이면 null) · fresh() = 메뉴로 새로 들어올 때 풀 것.
  const NAV_AT = {};
  const VIEWS = [
    // 앞 9개는 왼쪽 메뉴에 보이는 순서 그대로이며 숫자 단축키 1~9가 된다(v1.287). 순서를 바꾸면 renderNav의 NAV_GROUPS도 함께 바꾼다(test/menu-smoke).
    {id: 'home', label: '홈'}, {id: 'monitor', label: '흐름·보고'}, {id: 'today', label: '할 일'}, {id: 'calendar', label: '일정·예약'}, {id: 'attendance', label: '근태·연차'},
    {id: 'budget', label: '예산 집행'}, {id: 'approval', label: '결재·메일'}, {id: 'policy', label: '정책 동향'}, {id: 'settings', label: '설정'},
    {id: 'mail', label: '메일'}, {id: 'notifications', label: '알림'}, {id: 'bbs', label: '게시판'}, {id: 'search', label: '통합검색'}, {id: 'docs', label: '결재문서 찾기'}, {id: 'people', label: '사람·조직'},
    {id: 'mytodo', label: '개인 ToDo'}, {id: 'board', label: '보드'}, {id: 'resource', label: '자원 예약'}, {id: 'gcal', label: '구글 캘린더'},
    {id: 'gsync', label: '구글 연동'}, {id: 'overview', label: '실적·현황'}, {id: 'report', label: '보고서 작성'}, {id: 'briefing', label: '점검·브리핑'}, {id: 'kpi', label: 'KPI 마감'},
  ];
  // 메뉴에 따로 두지 않고 상위 화면 안의 탭으로 들어가는 화면(기능과 화면 id는 그대로, 메뉴만 합침). 옛 주소(gw-view)·비서 open_view도 이 표로 새 메뉴 안에서 열린다.
  const VIEW_PARENT = {mail: 'approval', notifications: 'approval', bbs: 'approval', search: 'approval', docs: 'approval', people: 'approval', mytodo: 'today', board: 'today', resource: 'calendar', gcal: 'calendar', gsync: 'settings', overview: 'monitor', report: 'monitor', briefing: 'monitor', kpi: 'monitor'};
  // 시작 화면: 이 페이지에서 처음 열 때만 적용한다(이미 열어 쓰던 화면은 그대로). 고른 화면이 없어졌거나 막혔으면 홈.
  function startViewPick() {
    let v = S.settings.startView; if (v === 'last') v = store.get('lastView', 'home');
    return v && v !== 'home' && VIEWS.some(x => x.id === v) && viewAvailable(v) ? v : '';
  }
  const navView = () => VIEW_PARENT[S.view] || S.view;
  const viewUrl = v => { const url = new URL(location.href); url.searchParams.set('gw-view', v); return url.href; };
  const linkedView = () => VIEWS.find(v => v.id === new URLSearchParams(location.search).get('gw-view'))?.id;
  const kpiOn = () => document.documentElement?.getAttribute?.('data-bwyfgw-kpi-review') === '1'; // 개인 전체판 확장이 켠 것만
  function viewAvailable(v) {
    if (v === 'kpi') return kpiOn();
    return v !== 'resource' ? !['gcal', 'gsync'].includes(v) || allowed('googleCalendar') : allowed('resource');
  }
  function normalizeTabs(el) {
    for (const group of el.querySelectorAll('[role="tablist"]')) {
      const tabs = [...group.querySelectorAll('[role="tab"]')];
      const first = tabs.find(t => t.getAttribute('aria-selected') === 'true' && !t.disabled) || tabs.find(t => !t.disabled);
      for (const t of tabs) t.tabIndex = t === first ? 0 : -1;
    }
  }
  // v1.106.6 키보드 사용: 날짜 격자(근태·일정 달력)는 탭 정지점이 한 칸이고 방향키로 옮긴다(core/events.js). 고른 날, 없으면 오늘, 없으면 첫 날이 정지점이다.
  const gridStop = c => (c.hasAttribute('tabindex') ? c : c.querySelector('.dn button'));
  function normalizeGrids(el) {
    for (const grid of el.querySelectorAll('.att, .cal, .gv-m')) {
      const cells = [...grid.querySelectorAll(':scope > .c[data-v], :scope > .gv-w > .c[data-v]')].filter(c => /^\d{8}$/.test(c.dataset.v) && gridStop(c));
      const first = cells.find(c => c.matches('.sel, .picked')) || cells.find(c => c.matches('.today')) || cells[0];
      for (const c of cells) gridStop(c).tabIndex = c === first ? 0 : -1;
    }
  }
  // 방향키: 좌우 하루, 위아래 한 주, Home·End는 그 달의 처음·끝. 처리했으면 true(handleKey가 호출한다).
  function gridKeyNav(e, t) {
    const gc = t.closest && t.closest('.att > .c[data-v], .cal > .c[data-v], .gv-w > .c[data-v]');
    if (!gc || !/^\d{8}$/.test(gc.dataset.v) || gridStop(gc) !== t || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return false;
    e.preventDefault();
    const box = gc.parentElement, cells = [...(box.matches?.('.gv-w') ? box.parentElement : box).querySelectorAll('.c[data-v]')].filter(c => /^\d{8}$/.test(c.dataset.v) && gridStop(c)), v = gc.dataset.v;
    let to = e.key === 'Home' ? cells[0] : e.key === 'End' ? cells[cells.length - 1] : null;
    if (!to) {
      const d = new Date(Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8) + {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[e.key]));
      const k = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
      to = cells.find(c => c.dataset.v === k);
    }
    if (to && to !== gc) { gridStop(gc).tabIndex = -1; const s = gridStop(to); s.tabIndex = 0; s.focus(); }
    return true;
  }
  // 다시 그린 뒤에도 키보드 초점을 같은 단추에 둔다(필터 칩·월 이동·날짜 칸·선택 상자). 탭은 renderMain에서 따로 되돌린다.
  const focusSig = e => Object.entries(e.dataset).map(([k, v]) => k + '=' + v).join('|');
  const focusLabel = e => e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40);
  function focusKeep(el) {
    const f = root.activeElement;
    // v1.127: 정책 동향 입력칸은 글을 쓰는 중에 화면이 다시 그려져도 초점과 커서 자리를 지킨다. 조사 문항 검색칸(polSv)은 쓰던 글자가 상태에 없어 글자도 옮긴다.
    const at = !f ? '' : /^(pol(Custom|AgeFrom|AgeTo|PastQ|Q|Sv|Insight)|gcalQ|bAllFilter|bq|dpQ)$/.test(f.id || '') ? '#' + f.id : f.classList?.contains('pol-memo') ? `.pol-memo[data-i="${f.dataset.i}"]` : '';
    if (at && el.contains(f)) return {input: at, s: f.selectionStart, e: f.selectionEnd, v: f.id === 'polSv' ? f.value : undefined};
    if (!f || !el.contains(f) || f.closest('[role=tab]') || !f.dataset || !f.dataset.act) return null;
    const ok = f.tagName === 'BUTTON' || f.tagName === 'A' || f.getAttribute('role') === 'button' || (f.tagName === 'INPUT' && /^(checkbox|radio)$/.test(f.type)) || (f.dataset.act === 'selAction' && !!f.dataset.k); // 업무 줄: J/K로 옮긴 자리를 다시 그려도 지킨다
    return ok ? {sig: focusSig(f), label: focusLabel(f), tag: f.tagName} : null;
  }
  function focusBack(el, k) {
    if (k && k.input) { const i = el.querySelector(k.input); if (i && root.activeElement !== i) { if (k.v !== undefined) i.value = k.v; i.focus({preventScroll: true}); try { if (k.s !== null && k.s !== undefined) i.setSelectionRange(k.s, k.e); } catch { /* 입력칸이 아니면 건너뜀 */ } } return; }
    if (!k || (root.activeElement && el.contains(root.activeElement))) return;
    const same = [...el.querySelectorAll('[data-act]')].filter(e => e.tagName === k.tag && focusSig(e) === k.sig);
    const act = (k.sig.match(/^act=([^|]*)/) || [])[1], alt = () => [...el.querySelectorAll('[data-act]')].filter(e => e.tagName === k.tag && e.dataset.act === act && focusLabel(e) === k.label); // 값이 바뀐 같은 단추(이전·다음 달)
    (same.find(e => focusLabel(e) === k.label) || same[0] || alt()[0])?.focus({preventScroll: true});
  }
  function viewTabs() {
    const tab = (id, label, n) => `<button role="tab" aria-selected="${S.view === id}" class="${S.view === id ? 'on' : ''}" data-act="view" data-v="${id}">${label}${n ? `<span class="c">${n}</span>` : ''}</button>`;
    // 같은 탭 안에서 출처만 바꾸는 화면(할 일의 개인 ToDo, 달력의 구글 캘린더)은 탭을 나누지 않고 하나의 탭을 고른 것으로 본다.
    const tabOf = (ids, label, n) => { const on = ids.includes(S.view); return `<button role="tab" aria-selected="${on}" class="${on ? 'on' : ''}" data-act="view" data-v="${ids[0]}">${label}${n ? `<span class="c">${n}</span>` : ''}</button>`; };
    const p = navView();
    if (p === 'today') return `<div class="vtabs"><div class="seg" role="tablist" aria-label="할 일 보기 방식">${(() => { const v = S.view === 'mytodo' && typeof TD === 'object' ? TD.view || 'list' : S.view === 'board' ? '' : 'list', on = v === 'list'; return `<button role="tab" aria-selected="${on}" class="${on ? 'on' : ''}" data-act="view" data-v="today">목록</button>${(typeof TODO_VIEWS === 'object' ? TODO_VIEWS : []).slice(1).map(([id, n]) => `<button role="tab" aria-selected="${v === id}" class="${v === id ? 'on' : ''}" data-act="tdView" data-v="${id}">${n}</button>`).join('')}`; })()}${tab('board', '보드')}</div></div>`;
    if (p === 'calendar') return `<div class="vtabs"><div class="seg" role="tablist" aria-label="일정 및 예약">${tabOf(typeof calSources === 'function' ? calSources() : ['calendar', 'gcal'], '달력')}${allowed('resource') ? tab('resource', '자원 예약') : ''}</div>${allowed('googleCalendar') && ['calendar', 'gcal'].includes(S.view) ? `<div class="seg" role="group" aria-label="달력 출처">${[['calendar', '그룹웨어'], ['gcal', '구글 캘린더']].map(([id, n]) => `<button class="${S.view === id ? 'on' : ''}" aria-pressed="${S.view === id}" data-act="view" data-v="${id}">${n}</button>`).join('')}</div>` : ''}</div>`;
    if (p === 'approval') return `<div class="vtabs ap-vtabs"><div class="seg" role="tablist" aria-label="결재 메일 알림">${tab('approval', '결재·문서유통')}${tab('mail', '메일')}${tab('notifications', '알림')}${tab('bbs', '게시판')}</div><div class="seg" role="tablist" aria-label="찾는 자료">${tab('search', '통합검색')}${tab('docs', '결재문서 찾기')}${tab('people', '사람·조직')}</div></div>`;
    if (p === 'monitor') return `<div class="vtabs"><div class="seg" role="tablist" aria-label="흐름 및 보고">${tab('monitor', '업무 흐름')}${tab('overview', '실적·현황')}${tab('report', '보고서 작성')}${tab('briefing', '점검·브리핑')}${kpiOn() ? tab('kpi', 'KPI 마감') : ''}</div></div>`;
    if (p === 'settings' && allowed('googleCalendar') && (S.view === 'gsync' || (typeof settingsAdv === 'function' && settingsAdv()))) return `<div class="vtabs"><div class="seg" role="tablist" aria-label="설정 구분">${tab('settings', '설정')}${tab('gsync', '구글 연동')}</div></div>`;
    return '';
  }
  // Charts: shown on big screens, folded on laptops unless the user chose otherwise.
  // v1.10.0: 메뉴를 다시 그리면 키보드 포커스가 사라져 화면낭독기 사용자가 위치를 잃었다. 같은 메뉴로 포커스를 돌려 주고, 바뀐 화면 이름을 읽어 준다.
  // v1.21.1: 화면에 새로 들어올 때의 기본값. 일정·예약은 이번 달과 오늘 날짜를 고른 상태로 연다.
  // v1.126(사용자 요청 2026-12-11): 결재·문서유통은 늘 '내 상신문서'부터 연다(v1.50의 '처리할 문서가 있는 대기 탭부터'를 되돌림).
  // 다른 탭이 필요한 곳(홈의 '결재 대기' 등)은 go() 뒤에 S.apTab을 다시 정한다.
  function viewDefaults(v) {
    if (typeof applyDeferredBudgetInvalidation === 'function') applyDeferredBudgetInvalidation(); // 예산 화면을 드나들 때 새로 읽게 한다
    if (v === 'approval') { S.apTab = 'submitted'; S.apTabPinned = false; } // v1.126: 들어오면 내 상신문서부터(처리 대기 탭은 오른쪽, 내 접수 대기가 있으면 탭만 강조)
    if (v === 'settings' && S.view !== 'gsync' && typeof settingsEnter === 'function') settingsEnter();
    // v1.219: 일정·예약과 근태·연차 사이를 오갈 때는 보던 달과 날짜를 둔다. 홈 등 다른 화면을 거쳐 들어오면 오늘부터.
    const calLinked = ['calendar', 'gcal', 'resource', 'attendance'].includes(v);
    if (v === 'calendar' && S.cal && !S.cal.keep) { S.cal.offset = 0; S.cal.day = today().replace(/-/g, ''); }
    if (S.cal) S.cal.keep = calLinked && (v === 'calendar' || !!S.cal.keep);
    if (v === 'budget' && typeof BM === 'object' && BM && BM.open) { BM.open.clear(); BM.ret = null; } // v1.25.2: 재단 전체 사업은 모두 접힌 채로 시작
  }
  const go = (v, opts) => {
    if (!viewAvailable(v)) return false;
    const prevView = S.view;
    const changed = prevView !== v;
    if (changed && typeof TD === 'object' && TD && (S.view === 'mytodo' || TD.over) && (TD.saving || TD.subAdding || Object.values(TD.subBusy || {}).some(Boolean) || TD.dirty)) { if (TD.saving || TD.subAdding || Object.values(TD.subBusy || {}).some(Boolean)) { toast('할 일을 저장 중입니다. 잠시 기다려 주세요.'); return false; } if ((typeof todoHasChanges !== 'function' || todoHasChanges()) && !confirm('할 일에 저장하지 않은 내용이 있습니다. 버리고 이동할까요?')) return false; if (typeof todoTaskQuit === 'function' && typeof todoHasChanges === 'function' && todoHasChanges()) todoTaskQuit(); TD.dirty = false; TD.sel = ''; TD.edFiles = null; TD.edAdd = null; TD.edDrop = null; if (TD.over && typeof todoCleanupWorkspace === 'function') todoCleanupWorkspace(); }
    if (changed && !S.focus) { if (!leavePane()) return false; S.sel = null; S.pane.url = ''; }
    if (typeof favBoxHide === 'function') favBoxHide();
    const active = root.activeElement;
    const fromNav = active?.closest('#nav a');
    const fromViewTabs = active?.closest('.vtabs');
    if (changed) {
      if (S.view === 'home' && typeof chatNoteFromView === 'function') chatNoteFromView('');
      S.apTabPinned = false;
      viewDefaults(v);
      if (typeof carrySearchInputs === 'function') carrySearchInputs(S.view, v);
      if (!(opts && opts.before)) NAV_AT[v]?.fresh?.();
      if (opts && opts.before) opts.before(); // 뒤로·앞으로: 기본값을 정한 뒤 그 칸의 자리를 넣는다
    }
    S.view = v; S.multi.clear(); S.pane.expanded = false; S.pane.tall = false;
    if (S.settings.startView === 'last' && changed) store.set('lastView', v);
    render();
    const mm = $('#main'); if (mm) mm.scrollTop = 0;
    if (fromNav) root.querySelector(`#nav a[data-v="${navView()}"]`)?.focus({preventScroll: true});
    else if (fromViewTabs) (mm?.querySelector('.vtabs [aria-current="page"]') || mm?.querySelector('.vtabs [aria-selected="true"]'))?.focus({preventScroll: true});
    else if (changed) mm?.focus({preventScroll: true});
    if (changed && $('#srAnnounce')) $('#srAnnounce').textContent = (mm?.querySelector('h1')?.textContent.trim() || VIEWS.find(x => x.id === v)?.label || '') + ' 화면';
    return true;
  };
  // Home: back to a clean "오늘 할 일" (asks first if something is being typed in the pane).
  function goHome() {
    if (S.focus) { stopFocus(); if (S.focus) return; }
    if (!leavePane()) return;
    closeOverlay();
    S.sel = null; S.pane.url = ''; S.pane.expanded = false; S.pane.tall = false; S.multi.clear();
    if (typeof chatNoteFromView === 'function') chatNoteFromView('');
    S.filter = {...S.filter, area: 'all', level: 'all', onlyNew: false, q: '', showHidden: false};
    go('home');
    const mm = $('#main'); if (mm) mm.scrollTop = 0;
  }
  // Hidden items come back after 24h if the groupware still lists them (숨겼지만 아직 남음).
  // 확인 기록에 있는 업무(doneHas)는 다시 나오지 않는다.
  const resurfaced = k => isHidden(k) && !(typeof doneHas === 'function' && doneHas(k)) && S.hidden[k] > 0 && Date.now() - S.hidden[k] > (k.startsWith('att:') ? 3 : 1) * 86400_000;
  const visibleActions = () => S.a ? S.a.actions.filter(x => S.filter.showHidden === 'done' ? isCompleted(x.key) : S.filter.showHidden ? ((isHidden(x.key) || isSnoozed(x.key)) && !isCompleted(x.key)) : ((!isHidden(x.key) || resurfaced(x.key)) && !isSnoozed(x.key))) : [];
  const queue = () => {
    const f = S.filter, q = f.q.trim().toLowerCase();
    return visibleActions().filter(x => (f.area === 'all' || x.area === f.area) && (!f.onlyNew || S.newKeys.has(x.key))
      && (!q || [x.title, x.detail, x.kind, x.headline, x.area].join(' ').toLowerCase().includes(q)));
  };
  const selectedAction = () => S.sel && S.sel.type === 'action' ? S.a && S.a.actions.find(x => x.key === S.sel.key) : null;
  // 화면에 보이는 순서(그룹웨어 업무와 개인 ToDo가 섞인 목록)대로 옮긴다. 업무 줄은 선택(상세 열기), 개인 줄은 제목 버튼에 초점을 둔다.
  let moveSelLast = ''; // 초점이 줄 밖으로 나갔다 와도 마지막으로 옮긴 업무 줄에서 J/K가 이어지게 기억한다
  function moveSel(step) {
    const rows = [...root.querySelectorAll('#qlist .row[data-k], #qlist .td-row')];
    if (!rows.length) return;
    const at = root.activeElement && root.activeElement.closest ? root.activeElement.closest('#qlist .row[data-k], #qlist .td-row') : null;
    let i = at ? rows.indexOf(at) : rows.findIndex(r => r.dataset.k && r.dataset.k === (S.sel ? S.sel.key : moveSelLast));
    i = Math.max(0, Math.min(rows.length - 1, i + step));
    let row = rows[i];
    if (row.classList.contains('td-row')) row.querySelector('.td-main')?.focus();
    else { moveSelLast = row.dataset.k; row.focus({preventScroll: true}); } // 옮기기만 하고 Enter 로 연다(열면 상세 창이 다음 키를 막는다)
    row.scrollIntoView({block: 'nearest'});
  }

  function render() {
    if (!S.open) return;
    renderHead(); renderBand(); renderNav(); renderMain(); renderPane();
  }
  const STATE_ORDER = ['overdue', 'urgent', 'todo', 'check', 'confirm', 'wait', 'info'];
  const STATE_NAME = {overdue: '기한 경과', urgent: '긴급', todo: '할 일', check: '확인 필요', confirm: '종결 여부 확인', wait: '대기 중', info: '참고'};
  const STATE_GROUP = {overdue: '긴급 업무', urgent: '긴급 업무', todo: '할 일', check: '확인이 필요한 일', confirm: '종결 여부만 확인', wait: '대기 중', info: '참고'};
  const stateOf = x => x.state || (x.scope === 'ref' ? 'info' : x.priority === 'high' ? 'urgent' : 'todo');
  const isMine = x => x.scope !== 'ref';
  const mineVisible = () => visibleActions().filter(x => isMine(x) && stateOf(x) !== 'wait');
  /** 갱신 시각 단추만 다시 쓴다. 읽는 중인지 돌려준다. */
  function renderMeta(m) {
    const age = S.lastRefresh ? Math.floor((Date.now() - S.lastRefresh.getTime()) / 60000) : null;
    const reading = S.loading && !(typeof refreshQuiet === 'boolean' && refreshQuiet); // 자동 새로 읽기는 머리줄을 깜빡이지 않는다
    { const mc = 'stat' + (age !== null && age >= 10 ? ' stale' : ''); if (m.className !== mc) m.className = mc; }
    attrSet(m, 'data-tip', reading ? '자료를 조회 중입니다' : S.lastRefresh ? `${hhmm(S.lastRefresh)} 기준${age >= 10 ? ` · ${R.agoText(age)} 자료입니다` : age ? ` · ${R.agoText(age)}` : ''} · 누르면 지금 다시 조회합니다 (R)` : '지금 새로 고침 (R)');
    htmlSet(m, reading ? '<span class="spin"></span> 읽는 중' : S.lastRefresh ? `${ic('refresh')}${age >= 10 ? `${R.agoText(age)}<span class="st-w"> 자료</span>` : `${hhmm(S.lastRefresh)} 기준`}` : `${ic('refresh')}새로고침`);
    return reading;
  }
  function renderHead() {
    const m = $('#meta');
    if (!m) return;
    const reading = renderMeta(m);
    if (typeof srchOwner === 'string' && srchOwner && srchOwner !== currentKey) { srchClose(); srchOwner = ''; const g = $('#gsearch'); if (g) g.value = ''; } // 앞 계정의 검색 후보와 쓰던 말을 남기지 않는다
    // v1.110.1 계정 칩: 지금 어느 계정으로 읽고 있는지 머리줄에서 바로 확인한다(이름·부서). 누르면 설정. 이름을 모르면 숨긴다.
    { const ac = $('#acct'), pr = S.raw && S.raw.principal, nm = pr && String(pr.name || '').trim(), dp = pr && String(pr.deptName || '').trim();
      if (ac) { if (!nm) { if (!ac.hidden) ac.hidden = true; } else { ac.hidden = false; const cst = S.error === 'SESSION' || (S.raw && S.raw.sessionExpired) ? 'err' : S.error ? 'warn' : ''; htmlSet(ac, `<span class="av"${cst ? ` data-st="${cst}"` : ''} aria-hidden="true">${esc(nm.slice(0, 1))}</span><span class="an">${esc(nm)}</span>`); attrSet(ac, 'aria-label', `${nm}${dp ? ', ' + dp : ''}, 내 정보·접속 상태 보기`); attrSet(ac, 'data-tip', `${nm}${dp ? ' · ' + dp : ''} · 내 정보·작업 내역·사용법`); } } }
    // 읽는 중이면 로고 둘레가 돈다. 오래된 자료는 갱신 단추 한 곳에서만 알린다(v1.271).
    { const hb = $('header .home'), st = reading ? 'loading' : ''; if (hb && (hb.dataset.st || '') !== st) { if (st) hb.dataset.st = st; else delete hb.dataset.st; } }
    helpBtnPaint();
    // v1.9.1: 종은 통합알림 화면을 연다. 숫자도 통합알림의 안 읽음 수(조회한 최근 100건 기준)로 맞춘다.
    { const unread = typeof ntfUnread === 'function' ? ntfUnread() : null, bl = $('#bell'); htmlSet(bl, `${ic('bell')}${unread ? `<span class="dot" aria-hidden="true">${unread > 99 ? '99+' : unread}</span>` : ''}`); attrSet(bl, 'aria-label', unread ? `통합알림, 최근 조회분에서 미확인 ${unread}건` : '통합알림'); attrSet(bl, 'data-tip', unread ? `통합알림 · 최근 100건 중 미확인 ${unread}건` : '통합알림'); if (S.a && typeof notificationsBackground === 'function') notificationsBackground(); if (bl.dataset.unread !== String(unread)) { bl.dataset.unread = String(unread); renderNav(); } }
    const items = S.a ? mineVisible() : [];
    // 개인 할 일 중 오늘 마감·기한 지남도 같이 센다(홈 제목과 같은 기준). 개인 목록을 못 읽었으면 그룹웨어 건수만 쓴다.
    const pd = typeof personalHomeDue === 'function' && typeof TD === 'object' && TD ? personalHomeDue() : null, pn = pd && pd.known ? pd.n : 0, pdUnsure = !!(pd && !pd.known);
    const urgent = items.filter(x => ['overdue', 'urgent'].includes(stateOf(x))).length + pn, total = items.length + pn;
    const incomplete = S.error || S.a?.failed?.length;
    const st = incomplete ? 'unknown' : !S.a || !total && pdUnsure ? 'idle' : urgent ? 'urgent' : total ? 'todo' : 'ok', count = urgent || total;
    const sum = incomplete ? (S.error ? '처리할 일의 최신 건수를 확인하지 못했습니다' : '일부 업무를 조회하지 못해 전체 건수를 확인하지 못했습니다') : !S.a ? (S.loading ? '처리할 일을 불러오는 중입니다' : '처리할 일을 아직 불러오지 않았습니다') : urgent ? '긴급 업무 ' + urgent + '건 · 전체 ' + total + '건' : total ? '처리할 일 ' + total + '건' : pdUnsure ? '개인 할 일을 아직 확인하지 못했습니다' : '오늘 처리할 일 없음';
    if (fab.dataset.st !== st) fab.dataset.st = st;
    const badge = incomplete ? '!' : count ? (count > 99 ? '99+' : String(count)) : S.a && !pdUnsure ? '✓' : '…';
    if (fabBadge.textContent !== badge) fabBadge.textContent = badge;
    if (fabSummary.textContent !== sum) fabSummary.textContent = sum;
  }
  // 도움말 단추는 처음 2주만 머리줄에 둔다. 그 뒤에는 계정 메뉴의 '사용법·단축키'와 Shift+/ 로 연다(v1.271).
  function helpBtnPaint() {
    const b = $('#helpBtn');
    if (!b) return;
    const ac = $('#acct'), off = !R.helpButtonOn(S.settings.firstUse) && !!ac && !ac.hidden; // 계정 메뉴를 열 수 없을 때는 남겨 둔다
    if (b.hidden !== off) b.hidden = off;
  }
  // 설치된 버전과 갱신 상태(왼쪽 메뉴 아래 · 접힌 런처 버튼).
  function versionInfo() {
    const up = store.get('updateInfo', null);
    const known = !!(up && /^\d+\.\d+\.\d+$/.test(up.latest || ''));
    const newer = known && R.compareVersions(up.latest, VERSION) > 0, back = typeof updBack === 'function' && updBack(up);
    const state = !allowed('updateCheck') ? 'off' : newer || back ? 'new' : known ? 'ok' : 'unknown';
    const label = back && state === 'new' ? '이전 버전으로 바꾸기 필요' : {new: `새 버전 v${up && up.latest} 있음`, ok: '최신', unknown: '최신 여부 확인 전', off: ''}[state];
    const at = S.settings.verAt && S.settings.verOf === VERSION ? new Date(S.settings.verAt) : null;
    const pad = n => String(n).padStart(2, '0');
    const applied = at ? `${at.getMonth() + 1}/${at.getDate()} ${pad(at.getHours())}:${pad(at.getMinutes())}` : '';
    const checked = up && up.at ? hhmm(new Date(up.at)) : '';
    const from = S.settings.verFrom && S.settings.verOf === VERSION ? S.settings.verFrom : '';
    return {state, label, applied, checked, from, latest: known ? up.latest : ''};
  }
  function renderBand() {
    const b = $('#band');
    const parts = [];
    if (S.error === 'SESSION') parts.push(`<div class="b err">${ic('alert')}<b>그룹웨어 로그인이 끊겼습니다.</b> 지금 보이는 숫자는 최신이 아닙니다. <button class="btn sm" data-act="relogin">다시 로그인</button></div>`);
    else if (S.error) parts.push(`<div class="b err">${ic('alert')}자료를 조회하지 못했습니다: ${esc(S.error)} <button class="btn sm" data-act="refresh">다시 시도</button></div>`);
    const failed = S.a ? S.a.failed.filter(f => f.error !== 'SHAPE_CHANGED') : []; // 모양이 바뀐 영역은 아래 줄에서 따로 알린다
    if (failed.length) parts.push(`<div class="b warn">${ic('alert')}${failed.map(f => esc(MODNAME[f.name] || f.name)).join(', ')} 자료를 지금 확인할 수 없습니다. 해당 숫자는 "확인 불가"로 표시합니다. <button class="btn sm" data-act="refresh">다시 시도</button></div>`);
    { const cm = R.contractMessage(S.contract, S.contract?.stopped); if (cm) parts.push(`<div class="b warn">${ic('alert')}${esc(cm)} <button class="btn sm" data-act="openDiag">자세히</button></div>`); }
    if (S.pendingRefresh) parts.push(`<div class="b info">새 자료가 도착했습니다. 작업 중이라 화면은 그대로 두었고, 작업을 마치면 자동 반영합니다. <button class="btn sm primary" data-act="applyRefresh">지금 반영</button></div>`);
    const age = S.lastRefresh ? (Date.now() - S.lastRefresh.getTime()) / 60000 : 0;
    // 갱신 단추가 보이면 그 단추만 알린다. 단추가 없는 휴대폰 폭에서만 띠로 알린다(한 화면에 한 곳).
    if (age >= 10 && !S.loading && !$('#meta')?.getClientRects().length) parts.push(`<div class="b warn">${R.agoText(age)} 자료입니다. <button class="btn sm" data-act="refresh">새로고침</button></div>`);
    htmlSet(b, parts.join(''));
  }
  const MODNAME = {mail: '메일', approval: '전자결재', notice: '공지', schedule: '일정', attendance: '근태', leave: '연차', budget: '예산', alerts: '알림'};
  const VIEW_ICON = {notifications: 'bell', bbs: 'board', people: 'user', docs: 'search', home: 'n-home', today: 'n-todo', briefing: 'n-report', overview: 'chart', approval: 'n-doc', mail: 'mail', search: 'n-find', board: 'board', mytodo: 'check', calendar: 'n-cal', gcal: 'gcal', gsync: 'gcal', budget: 'n-wallet', attendance: 'n-clock', resource: 'car', report: 'n-report', settings: 'n-gear', policy: 'spark', monitor: 'n-flow'};
  let approvalNavOpen = false;
  // v1.214 메뉴 안내: 올리거나 키보드로 가면 옆에 이름·단축키·건수의 뜻을 보인다. 접은 메뉴의 결재·메일은 여기서 하위 메뉴를 바로 연다.
  let navFlyTimer = 0, navFlyId = '', navFlyMute = '';
  const navFlyKey = a => a.dataset.v || a.dataset.act;
  const navSubHere = a => a.dataset.v === 'approval' && !root.querySelector('.nav-ap-toggle')?.getClientRects().length; // 펼침 단추가 숨은 접은 메뉴
  function navFlyHide() {
    clearTimeout(navFlyTimer); navFlyId = '';
    const f = $('#navFly'); if (f && !f.hidden) f.hidden = true;
  }
  function navFlyShow(a) {
    clearTimeout(navFlyTimer);
    const f = $('#navFly');
    if (!f || !a || !a.isConnected || !a.getClientRects().length || a.closest('[inert]')) { navFlyHide(); return; }
    const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text; return n; };
    const head = make('div', 'nf-h', ''), sub = navSubHere(a);
    head.append(make('b', '', a.dataset.name || ''));
    if (a.dataset.key) head.append(make('kbd', '', 'Alt ' + a.dataset.key));
    const body = sub ? [...$('#navApprovalLinks').children].map(n => n.cloneNode(true)) : (a.dataset.note || '').split(' · ').filter(Boolean).map(t => make('div', 'nf-n', t));
    f.replaceChildren(head, ...body);
    f.classList.toggle('has-sub', sub);
    f.hidden = false; navFlyId = navFlyKey(a);
    const hr = uiRect(wcEl), r = uiRect(a), nr = uiRect($('#nav'));
    f.style.left = nr.right - hr.left + 4 + 'px';
    f.style.top = Math.max(8, Math.min(hr.height - f.offsetHeight - 8, r.top - hr.top + (sub ? 0 : (r.height - f.offsetHeight) / 2))) + 'px';
  }
  // 메뉴 안에서 누른 키. 처리했으면 true.
  function navKey(e, t) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !t.closest) return false;
    const f = $('#navFly'), open = !!f && !f.hidden, inFly = open && f.contains(t), here = t.closest('#nav a, #nav button');
    if (e.key === 'Escape' && open) { e.preventDefault(); const back = inFly && root.querySelector(`#nav a[data-v="${navFlyId}"]`); if (back) back.focus({preventScroll: true}); navFlyHide(); return true; }
    if (e.key === 'Escape' && here && typeof wcEl !== 'undefined' && wcEl.classList.contains('nav-peek')) { e.preventDefault(); wcEl.classList.remove('nav-peek'); const nt = root.querySelector('#navTg'); if (nt) { nt.setAttribute('aria-expanded', 'false'); nt.focus({preventScroll: true}); } return true; }
    const step = {ArrowDown: 1, ArrowUp: -1}[e.key];
    if (inFly) {
      const bs = [...f.querySelectorAll('button')];
      if (step) { e.preventDefault(); bs[(bs.indexOf(t) + step + bs.length) % bs.length]?.focus(); return true; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); root.querySelector(`#nav a[data-v="${navFlyId}"]`)?.focus({preventScroll: true}); return true; }
      return false;
    }
    if (!here) return false;
    if (step || e.key === 'Home' || e.key === 'End') {
      const els = [...root.querySelectorAll('#nav a, #nav .nav-ap-sub button')].filter(x => x.getClientRects().length), last = els.length - 1;
      const i = els.indexOf(here.matches('.nav-ap-toggle') ? here.previousElementSibling : here);
      e.preventDefault(); els[e.key === 'Home' ? 0 : e.key === 'End' ? last : (i + step + els.length) % els.length]?.focus(); return true;
    }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && here.closest('.nav-ap-row')) {
      const a = here.closest('.nav-ap-row').querySelector('a');
      e.preventDefault();
      if (navSubHere(a)) { if (e.key === 'ArrowRight') { navFlyShow(a); f.querySelector('button')?.focus(); } }
      else if (approvalNavOpen !== (e.key === 'ArrowRight')) HOME_ACTS.toggleApprovalNav();
      return true;
    }
    return false;
  }
  { const nv = $('#nav'), f = $('#navFly'), edge = $('#navEdge'), tg = $('#navTg');
    const later = (fn, ms) => { clearTimeout(navFlyTimer); navFlyTimer = setTimeout(fn, ms); };
    const leave = () => later(() => { if (!f.contains(root.activeElement)) navFlyHide(); }, 220);
    // 노션 스타일 위로 접힘 호버 드로어(901px 이상에서 navhide일 때): 토글 버튼·왼쪽 가장자리 호버로 펼쳐지고 벗어나면 다시 위로 접힌다.
    let navPeekTimer = 0;
    const canPeek = () => wcEl.classList.contains('navhide') && window.innerWidth > 900;
    const navPeekSet = on => {
      wcEl.classList.toggle('nav-peek', on);
      if (tg && wcEl.classList.contains('navhide')) attrSet(tg, 'aria-expanded', String(on));
    };
    const navPeekShow = (ms = 80) => {
      if (!canPeek()) return;
      clearTimeout(navPeekTimer);
      navPeekTimer = setTimeout(() => { if (canPeek()) navPeekSet(true); }, ms);
    };
    const navPeekHide = (ms = 240) => {
      clearTimeout(navPeekTimer);
      navPeekTimer = setTimeout(() => {
        if (!wcEl.classList.contains('nav-peek')) return;
        if (nv.contains(root.activeElement) || f.contains(root.activeElement) || S.menuOpen === 'fav' || (root.querySelector('.fav-dlg') && typeof lastOverlayFocus !== 'undefined' && lastOverlayFocus && nv.contains(lastOverlayFocus))) return;
        navPeekSet(false);
      }, ms);
    };
    if (edge) {
      edge.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; delete wcEl.dataset.navMute; navPeekShow(60); });
      edge.addEventListener('pointerleave', () => navPeekHide(240));
    }
    if (tg) {
      tg.addEventListener('pointerenter', e => { if (e.pointerType === 'touch' || wcEl.dataset.navMute) return; navPeekShow(90); });
      tg.addEventListener('pointerleave', () => { delete wcEl.dataset.navMute; navPeekHide(240); });
    }
    nv.addEventListener('pointerenter', e => { if (e.pointerType === 'touch' || !canPeek()) return; clearTimeout(navPeekTimer); navPeekSet(true); });
    nv.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch') return;
      const a = e.target.closest('a'), k = a && navFlyKey(a);
      if (!a) { leave(); return; }
      if (navFlyMute === k) return;
      navFlyMute = '';
      if (navFlyId === k) { clearTimeout(navFlyTimer); return; }
      later(() => navFlyShow(a), f.hidden ? 320 : 90);
    });
    nv.addEventListener('pointerleave', () => { navFlyMute = ''; leave(); navPeekHide(240); });
    f.addEventListener('pointerenter', () => { clearTimeout(navFlyTimer); if (canPeek()) clearTimeout(navPeekTimer); });
    f.addEventListener('pointerleave', () => { leave(); navPeekHide(240); });
    nv.addEventListener('focusin', e => { const a = e.target.closest('a'); if (a && navFlyMute !== navFlyKey(a)) navFlyMute = ''; if (a && a.matches(':focus-visible') && !navFlyMute) later(() => navFlyShow(a), 320); else if (!a) navFlyHide(); });
    [nv, f].forEach(n => n.addEventListener('focusout', e => { const to = e.relatedTarget; if (!to || !(f.contains(to) || nv.contains(to))) { leave(); navPeekHide(120); } }));
    nv.addEventListener('scroll', navFlyHide);
    nv.addEventListener('contextmenu', e => { if (e.target.closest('a, button')) return; e.preventDefault(); navFlyHide(); navEditOpen(); });
    // 누르면 화면이 바뀌므로 안내는 닫고, 호버 드로어 상태였다면 본문을 가리지 않게 접는다.
    nv.addEventListener('click', e => {
      const a = e.target.closest('a');
      navFlyHide();
      navFlyMute = a ? navFlyKey(a) : '';
      if (a && canPeek() && !['favMenu', 'favManage'].includes(a.dataset.act)) { clearTimeout(navPeekTimer); navPeekSet(false); }
    });
    f.addEventListener('click', e => { if (e.target.closest('button')) { navFlyHide(); if (canPeek()) { clearTimeout(navPeekTimer); navPeekSet(false); } } }); }
  // 휴대폰 폭에서는 메뉴가 아래 한 줄이라 뒤쪽 메뉴가 가려진다. 메뉴가 바뀌면 지금 메뉴를 가운데로, 아니면 밀어 둔 자리 그대로.
  function navRow(nav, left) {
    if (!(nav.scrollWidth > nav.clientWidth + 1)) { delete nav.dataset.at; return; }
    const on = nav.querySelector('[aria-current="page"]');
    nav.scrollLeft = left;
    if (on && nav.dataset.at !== on.dataset.v) { const a = uiRect(on), b = uiRect(nav); nav.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; nav.dataset.at = on.dataset.v; }
  }
  function renderNav() {
    const u = S.a ? S.a.unknown : {};
    const mine = S.a ? mineVisible() : [];
    const urgent = mine.filter(x => ['overdue', 'urgent'].includes(stateOf(x))).length;
    const byArea = a => mine.filter(x => x.area === a).length;
    const counts = {
      today: S.a ? (() => { const td = typeof todoNavDue === 'function' ? todoNavDue() : []; const late = td.some(t => R.dday(t.due) < 0); const tdUnsure = typeof TD === 'object' && TD && (!TD.list || TD.complete === false || !!TD.err); const nAll = mine.length + td.length; return {n: tdUnsure ? (nAll ? nAll + '+' : '?') : nAll, cls: urgent || late ? 'hot' : 'mine', tip: '그룹웨어 처리·확인 ' + mine.length + '건 · 오늘까지인 개인 할 일 ' + td.length + '건' + (typeof TD === 'object' && (!TD.list || TD.cached || TD.complete === false || TD.err) ? ' (개인 목록 전체 확인 전)' : '')}; })() : null,
      // 결재·메일: 결재 대기와 안 읽은 메일(조회분)을 따로 쓴다. 조회 범위가 달라 한 숫자로 합치지 않는다.
      approval: S.a ? (() => {
        const lists = S.a.approval?.lists || {}, pending = lists.pending, receipt = lists.myReceipt;
        const ap = u.approval || !pending || pending.error ? null : (pending.total ?? pending.docs?.length ?? null);
        const rec = u.approval || !receipt || receipt.error ? null : (receipt.total ?? receipt.docs?.length ?? null);
        const ml = mailSnapshot().unread;
        // 메뉴에는 합계 한 숫자만 둔다(종류별 건수는 말풍선과 펼침 목록). 하나라도 확인하지 못했으면 '+'를 붙여 최소 건수임을 알린다.
        const unknown = ap == null || rec == null || ml == null, sum = (ap || 0) + (rec || 0) + (ml || 0);
        return {n: sum || unknown ? (sum || '?') + (sum && unknown ? '+' : '') : 0, parts: {ap, rec, ml}, cls: ap || rec || ml ? 'mine' : '', tip: (ap == null ? '결재 대기 확인 불가' : '결재 대기 ' + ap + '건') + ' · ' + (rec == null ? '내 접수 대기 확인 불가' : '내 접수 대기 ' + rec + '건') + ' · ' + (ml == null ? '미확인 메일 확인 불가' : '미확인 메일 조회분 ' + ml + '건')};
      })() : null,
      attendance: S.a ? {n: byArea('근태'), cls: byArea('근태') ? 'mine' : '', tip: '지문 확인 ' + byArea('근태') + '건'} : null,
      calendar: S.a ? (() => { const n = mine.filter(x => x.deadline && x.deadline.dday >= 0 && x.deadline.dday <= 7).length; return {n, cls: n ? 'mine' : '', tip: '7일 안 기한 ' + n + '건'}; })() : null,
      policy: typeof policyNavCount === 'function' ? policyNavCount() : null, // v1.115: 받아 둔 자료로만 센다(메뉴를 그리려고 바깥에 호출하지 않는다)
    };
    // 읽히는 이름은 보이는 메뉴 이름으로 시작한다(WCAG 2.5.3). 숫자 뜻은 뒤에 붙인다.
    // 결재·메일 펼침 목록의 한 줄: 건수는 있으면(0 포함) 오른쪽에, 읽지 못했으면 '?'로 보인다(null이면 건수 없는 줄).
    const subLink = (label, act, v, n) => `<button type="button" data-act="${act}" data-v="${v}"${n === undefined ? '' : ` aria-label="${esc(label + ', ' + (n === null ? '확인 불가' : n + '건'))}"`}>${esc(label)}${n === undefined ? '' : `<b${n ? ' class="has"' : ''}>${n === null ? '?' : n}</b>`}</button>`;
    const item = v => {
      const i = navM.ids.indexOf(v.id), c = counts[v.id], shown = c && c.n !== '' && c.n !== 0;
      const active = navView() === v.id && !(typeof favBoxOn === 'function' && favBoxOn()); // 즐겨찾기를 비서 안에서 연 동안에는 즐겨찾기 단추가 켜진다
      const tip = shown ? c.tip || (c.n === '?' ? '확인 불가' : c.n + '건') : '';
      const badge = shown ? `<span class="n ${c.cls || ''}" aria-hidden="true">${esc(c.n)}</span>` : '';
      const link = `<a href="${esc(viewUrl(v.id))}" data-act="view" data-v="${v.id}" class="${active ? 'on' : ''}" ${active ? 'aria-current="page"' : ''} aria-label="${esc(v.label + (tip ? ', ' + tip : ''))}" data-name="${esc(v.label)}" data-note="${esc(tip)}"${i >= 0 && i < 9 ? ` data-key="${i + 1}" aria-keyshortcuts="Alt+${i + 1}"` : ''}>${ic(VIEW_ICON[v.id])}<span class="lb">${esc(v.label)}</span>${badge}${keysOn && i >= 0 && i < 9 ? `<span class="hk" aria-hidden="true">${i + 1}</span>` : ''}</a>`;
      if (v.id !== 'approval') return link;
      return `<div class="nav-ap-row">${link}<button class="nav-ap-toggle" type="button" data-act="toggleApprovalNav" aria-expanded="${approvalNavOpen}" aria-controls="navApprovalLinks" aria-label="결재·메일 바로가기 ${approvalNavOpen ? '접기' : '펼치기'}">${ic('chev')}</button></div><div id="navApprovalLinks" class="nav-ap-sub" ${approvalNavOpen ? '' : 'hidden'}>${subLink('결재 대기', 'goApproval', 'pending', c && c.parts && c.parts.ap)}${subLink('내 접수 대기', 'goApproval', 'myReceipt', c && c.parts && c.parts.rec)}${subLink('내 상신문서', 'goApproval', 'submitted')}${subLink('메일', 'view', 'mail', c && c.parts && c.parts.ml)}</div>`;
    };
    // 순서를 바꾸거나 숨겼으면 묶음 이름 없이 고른 순서대로 한 줄로 보인다(묶음을 지키면 번호가 뒤섞인다).
    const navM = R.navMenuModel(S.settings), keysOn = S.settings.singleKeyShortcuts !== false;
    const topViews = VIEWS.filter(v => !VIEW_PARENT[v.id] && v.id !== 'settings');
    const settingsView = VIEWS.find(v => v.id === 'settings');
    // 메뉴 묶음: 매일 보는 것 → 처리하는 업무 → 찾아보는 자료 → 사람. 어디에도 없는 화면은 마지막 묶음에 붙는다.
    const NAV_GROUPS = [['', ['home', 'monitor']], ['핵심', ['today', 'calendar', 'attendance', 'budget']], ['문서·소통', ['approval', 'policy']]];
    const grouped = new Set(NAV_GROUPS.flatMap(g => g[1]));
    const curMode = ['open', 'mini', 'hide'].includes(S.settings.navMode) ? S.settings.navMode : (S.settings.navMini ? 'mini' : 'open');
    const NAV_MODE_IC = {
      open: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M7 2.5v11"/><rect x="2.8" y="3.3" width="3.8" height="9.4" rx="1" fill="currentColor" fill-opacity=".35" stroke="none"/></svg>',
      mini: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M5 2.5v11"/></svg>',
      hide: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M5 10.5l3-3 3 3"/></svg>',
    };
    const navModes = `<div class="nav-modes" role="group" aria-label="사이드바 보기 방식"><button type="button" class="nve-go" data-act="navEdit" aria-label="메뉴 순서·숨기기" data-tip="메뉴 순서·숨기기"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3v10M5 3 3 5M5 3l2 2M11 13V3M11 13l-2-2M11 13l2-2"/></svg></button>${[['open', '고정 펴기'], ['mini', '작게 접기'], ['hide', '위로 접기(호버)']].map(([k, lb]) => `<button type="button" data-act="navMini" data-v="${k}" class="${curMode === k ? 'on' : ''}" aria-pressed="${curMode === k}" aria-label="${lb}" data-tip="${lb}">${NAV_MODE_IC[k]}</button>`).join('')}</div>`;
    const groups = navM.custom ? [['', navM.ids.slice(0, -1)]] : NAV_GROUPS;
    const navGroups = navModes + groups.map(([label, ids], gi) => {
      const vs = navM.custom ? ids.map(id => topViews.find(v => v.id === id)).filter(Boolean) : topViews.filter(v => ids.includes(v.id) || (gi === groups.length - 1 && !grouped.has(v.id)));
      return vs.length ? `<div class="nav-g" role="group"${label ? ` aria-label="${label}"` : ''}>${label ? `<div class="nav-label">${label}</div>` : ''}${vs.map(item).join('')}</div>` : '';
    }).join('');
    const nav = $('#nav'), focused = root.activeElement?.closest('#nav a'), toggleFocused = root.activeElement?.dataset.act === 'toggleApprovalNav', modeFocused = root.activeElement?.closest('#nav .nav-modes button');
    const top = nav.scrollTop, left = nav.scrollLeft;
    // 같은 메뉴면 다시 그리지 않는다(자동 새로고침·탭 복귀 때 메뉴 깜빡임 방지). 초점과 스크롤도 그대로 남는다.
    if (!htmlSet(nav, navGroups + '<div class="nav-end">' + (settingsView ? item(settingsView) : '') + (typeof favNavHtml === 'function' ? favNavHtml() : '') + (() => { const v = versionInfo(); return `<div class="foot"><a data-act="openChangelog" role="button" tabindex="0" class="navver ${v.state}" data-name="업데이트 내역" data-note="${esc(['v' + VERSION + (v.label ? ' ' + v.label : ''), v.applied && v.applied + ' 적용'].filter(Boolean).join(' · '))}" aria-label="${esc('설치된 버전 v' + VERSION + (v.label ? ', ' + v.label : '') + (v.applied ? ', ' + v.applied + ' 적용' : '') + '. 업데이트 내역 열기')}"><span class="lb"><span class="vl"><i class="vdot" aria-hidden="true"></i><b><span class="vv">v</span>${esc(VERSION)}</b>${v.label ? `<span class="vs"> · ${esc(v.label)}</span>` : ''}</span>${v.applied ? `<small>${esc(v.applied)} 적용</small>` : ''}</span></a></div>`; })() + '</div>')) return;
    if (typeof favFit === 'function') favFit();
    if (typeof favBack === 'function') favBack();
    nav.scrollTop = top; navRow(nav, left);
    if (navFlyId && !$('#navFly').contains(root.activeElement)) { const a = [...nav.querySelectorAll('a')].find(x => navFlyKey(x) === navFlyId); if (a) navFlyShow(a); else navFlyHide(); } // 건수가 바뀌면 열린 안내도 맞춘다
    if (modeFocused) nav.querySelector(`.nav-modes button[data-act="${modeFocused.dataset.act}"]${modeFocused.dataset.v ? `[data-v="${modeFocused.dataset.v}"]` : ''}`)?.focus({preventScroll: true}); // 초점을 잃으면 호버 메뉴가 닫힌다
    else if (toggleFocused) nav.querySelector('[data-act="toggleApprovalNav"]')?.focus({preventScroll: true});
    else if (focused) nav.querySelector(focused.dataset.v ? `a[data-v="${focused.dataset.v}"]` : '.navver')?.focus({preventScroll: true});
  }
  // 붙박이 옆 칸은 본 칸 끝까지, 본 칸이 더 길면 화면에 보이는 데까지만 키운다(맨 위에서 아래가 잘리지 않고, 내려가면 따라 늘어난다).
  const SIDE_PANES = '.fl-p,.rp-prev-pane,.cal-day,.bbs-nav', sideMain = p => [...p.parentElement.children].find(c => c !== p) || p; // 게시판은 옆 칸이 앞에 있다
  function sideFit() {
    const m = $('#main'); if (!m) return;
    for (const p of m.querySelectorAll(SIDE_PANES)) {
      const cs = getComputedStyle(p); let h = '';
      if (cs.position === 'sticky') {
        const z = uiZoom(), box = m.getBoundingClientRect(), left = sideMain(p).getBoundingClientRect(), stuck = box.top + (parseFloat(getComputedStyle(m).paddingTop) + (parseFloat(cs.top) || 0)) * z, top = Math.max(left.top, stuck);
        h = Math.floor(Math.max(240, Math.min((box.bottom - top) / z - 12, Math.max(320, (left.bottom - top) / z)))) + 'px'; // 왼쪽이 아주 짧아도 320은 준다(게시판 목록)
      }
      if (p.style.maxHeight !== h) p.style.minHeight = p.style.maxHeight = h;
    }
  }
  let sideSize = null;
  /** 다시 그릴 때마다 왼쪽 칸과 본문 크기를 지켜본다(자료가 늦게 와 그림이 커져도 맞춘다). */
  function sideWatch() {
    const m = $('#main'); if (!m || typeof ResizeObserver !== 'function') return;
    if (sideSize) sideSize.disconnect(); else sideSize = new ResizeObserver(() => sideFit());
    const panes = m.querySelectorAll(SIDE_PANES); if (!panes.length) return;
    sideSize.observe(m); for (const p of panes) sideSize.observe(sideMain(p));
  }
  function renderMain() {
    // 정책 동향은 자료를 받을 때마다 다시 그린다. 누르는 중에 버튼이 새것으로 바뀌면 클릭이 사라지므로 손을 뗀 뒤로 미룬다(core/events.js). 뗀 신호를 놓쳐도 3초 뒤에는 그린다(late = 그 예약).
    if (S.view === 'policy' && renderMain.press && Date.now() - renderMain.press < 3000) { renderMain.late ||= setTimeout(() => { renderMain.late = 0; renderMain(); }, 3000); return; }
    if (S.view === 'mytodo' && typeof riverWait === 'function' && riverWait()) return; // 일정표의 막대를 끄는 중
    if (renderMain.late) { clearTimeout(renderMain.late); renderMain.late = 0; }
    if (typeof navNote === 'function') navNote();
    if (typeof natLeave === 'function') natLeave(); // 다른 화면으로 가면 골라 둔 문서·메일을 비운다
    rememberPaneOpener();
    const el = $('#main');
    if (!S.a) { el.innerHTML = S.error && S.error !== 'SESSION' ? `<div class="empty"><div class="ill">${ic('alert')}</div><b>자료를 조회하지 못했습니다</b>${esc(S.error)}<div class="acts u-jc-center"><button class="btn primary" data-act="refresh">다시 시도</button></div></div>` : `<div class="pgh"><h1>그룹웨어 자료를 조회 중입니다</h1><span class="spin"></span></div><div class="list">${'<div class="sk row"></div>'.repeat(6)}</div>`; return; }
    const scroll = el.scrollTop, boards = el.querySelector('.bbs-nav')?.scrollTop;
    if (S.view === 'home' && typeof homePartialRefresh === 'function' && homePartialRefresh()) { if (typeof homeInfoKick === 'function') homeInfoKick(true); return; } // 홈이 이미 그려져 있으면 입력창을 건드리지 않고 요약만 갱신
    const fn = {notifications: vNotifications, bbs: vBbs, people: vPeople, docs: vDocs, home: vHome, today: vToday, briefing: typeof vBriefing === 'function' ? vBriefing : vReport, overview: vOverview, kpi: vKpi, monitor: vMonitor, approval: vApproval, mail: vMail, search: vSearch, board: vBoard, mytodo: vMyTodo, calendar: vCalendar, gcal: vGcal, gsync: vGsync, budget: vBudget, attendance: vAttendance, resource: vResource, report: vReport, settings: vSettings, policy: typeof vPolicy === 'function' ? vPolicy : vToday}[S.view] || vToday;
    const keptFocus = focusKeep(el);
    const focusedTab = root.activeElement?.closest('[role=tab]');
    const tabGroup = focusedTab?.closest('[role=tablist]');
    const tabGroupIndex = [...el.querySelectorAll('[role=tablist]')].indexOf(tabGroup);
    const draft = typeof todoDraftKeep === 'function' ? todoDraftKeep() : null; // 쓰던 새 할 일은 다시 그려도 남긴다
    el.innerHTML = fn();
    { const vt = viewTabs(); if (vt) { const ph = el.querySelector(':scope > .pgh'); if (ph) ph.insertAdjacentHTML('afterend', vt); else el.insertAdjacentHTML('afterbegin', vt); } }
    normalizeTabs(el);
    normalizeGrids(el);
    if (tabGroupIndex >= 0) {
      const tabs = el.querySelectorAll('[role=tablist]')[tabGroupIndex]?.querySelectorAll('[role=tab]');
      if (tabs) ([...tabs].find(t => t.dataset.act === focusedTab.dataset.act && t.dataset.v === focusedTab.dataset.v && t.tabIndex === 0) || [...tabs].find(t => t.tabIndex === 0))?.focus({preventScroll: true});
    }
    focusBack(el, keptFocus);
    if (draft && typeof todoDraftPut === 'function') todoDraftPut(draft);
    el.scrollTop = scroll;
    if (boards) { const nav = el.querySelector('.bbs-nav'); if (nav) nav.scrollTop = boards; } // 게시판 목록은 따로 스크롤한다
    if (S.view === 'home' && typeof homeRailFit === 'function') homeRailFit(el); // 다른 메뉴에서 넘어올 때도 하루 띠의 이름이 들어가는지 잰다
    if (S.view === 'notifications' && NTF.items === null && !NTF.loading && !NTF.error) { loadNotifications(); return; }
    if (S.view === 'settings' && typeof settingsPaneApply === 'function') settingsPaneApply();
    if (S.view === 'budget' && !S.budget.table && !S.budget.busy) loadBudget();
    if (S.view === 'attendance' && !S.att.rows && !S.att.busy && !S.att.error) loadAttendance();
    if (S.view === 'attendance' && GW.teamPlanned) loadApps().catch(() => {});
    if (S.view === 'gsync' && GW.teamPlanned) loadApps().catch(() => {});
    if (S.view === 'resource') resEnsure();
    if (S.view === 'bbs' && typeof bbsEnsure === 'function') bbsEnsure();
    if (S.view === 'docs' && typeof bndEnsure === 'function') bndEnsure();
    if (S.view === 'gcal' && typeof gvEnsure === 'function') gvEnsure();
    if (S.view === 'monitor' && typeof monEnsure === 'function') monEnsure();
    if (S.view === 'kpi' && typeof kpiEnsure === 'function') kpiEnsure();
    if (S.view === 'overview' && typeof reportEnsure === 'function') reportEnsure(); // 실적·현황: 기간 자료를 읽는다
    if (typeof autoMoreWatch === 'function') autoMoreWatch(); // 찾기·문서 찾기·할 일 등 data-auto-more 줄이 보이면 이어서 불러온다
    if (typeof sideWatch === 'function') sideWatch();
    if (typeof apMoreWatch === 'function') apMoreWatch(); // 결재 목록 끝에 닿으면 다음 쪽을 자동으로 이어 불러온다(없으면 해제)
    if (S.view === 'approval' && ['distWaiting', 'deptWaiting'].includes(S.apTab) && routingNeeds(S.apTab) && !routingBusy() && !routingFailedRecently()) loadRouting().then(() => { if (S.view === 'approval') renderMain(); });
  }
  // v1.80.0: 핵심 화면(할 일·일정·근태·예산·결재메일) 머리에 'AI 팀 점검' 단추를 붙인다(AI 연결·에이전트 팀 켬일 때만, chat/team.js).
  const pgh = (title, sub = '', tools = '') => { const tb = typeof teamAreaBtn === 'function' && typeof R.teamAreaOfTitle === 'function' ? teamAreaBtn(R.teamAreaOfTitle(title)) : ''; const all = tb + tools; return `<div class="pgh"><h1>${title}</h1>${sub ? `<span class="sub">${sub}</span>` : ''}${all ? `<div class="tools">${all}</div>` : ''}</div>`; };


  // 원본 주소는 읽기 창만 허용하고 새 결재 주소는 숫자 키로 재구성한다.
  function flowSource(href, title, origin) {
    let u;
    try { u = new URL(href, origin); } catch { return null; }
    if (u.origin !== origin || !/^#\/?popup\?/i.test(u.hash)) return null;
    const p = new URLSearchParams(u.hash.slice(u.hash.indexOf('?') + 1));
    const id = p.get('diKeyCode'), uid = p.get('muid'), mb = p.get('boxName') || p.get('mbox') || 'INBOX';
    if (p.get('callComp') === 'UCAP001' && /^\d+$/.test(id)) return {t:'doc', k:`u:${id}`, ti:title || `결재문서 ${id}`, u:`${origin}/#/popup?MicroModuleCode=ea&diKeyCode=${id}&callComp=UCAP001`};
    if (/^\d+$/.test(uid) && !p.has('mailKind') && (p.get('MicroModuleCode') === 'mail' || p.has('boxName'))) return {t:'mail', k:`mail:${mb}:${uid}`, ti:title || '메일', mb, uid};
    return null;
  }
  // 제목이 먼저, 본문은 '까지·기한'처럼 분명한 말만 본다. 지난 날짜는 채우지 않고 알리기만 한다.
  // src: {body 읽어 둔 본문, dues 이미 뽑아 둔 기한, at 받은 때}
  function flowDue(title, src, event) {
    const w = R.flowWhenFrom([{text: title, from: '제목', at: src.at}, {text: src.body || '', from: '본문', body: true, at: src.at, dues: src.dues}], new Date(), {event});
    if (!w) return {date: today(), time: '', memo: '', say: ''};
    const what = w.deadline ? '기한' : '날짜';
    if (w.past) return {date: today(), time: '', memo: '', say: `${w.from}의 ${what} ${w.label}은 지났습니다. 날짜를 확인해 주세요.`};
    return {date: w.date, time: w.time, memo: w.time && w.deadline ? '기한 ' + w.label : '', say: `${w.from}에서 ${what} ${w.label}을 읽었습니다. 맞는지 확인해 주세요.`};
  }
  // src.body는 기한만 찾는 데 쓰고 저장하지 않는다.
  async function flowPrepare(link, text, mode, src = {}) {
    const owner = currentKey;
    // 닫힌 상태의 안내 문구는 보이지 않으므로 먼저 연다.
    const say = m => { if (!S.open) open(); toast(m); };
    if (getUserKey() !== owner || owner === 'default') return say('로그인 정보를 읽는 중이었습니다. 다시 눌러 주세요.');
    const title = String(text || link?.ti || '').trim().split('\n')[0].slice(0, 100);
    if (!title || TD.dirty || TD.saving || S.pane.dirty || S.focus) return say('진행 중인 작업을 먼저 마쳐 주세요.');
    // 비서가 열려 있으면 할 일·일정 창은 보고 있던 화면 위에 띄운다(읽던 문서·메일을 닫지 않는다).
    const v = mode === 'search' ? 'search' : mode === 'calendar' ? 'calendar' : 'today', stay = S.open && mode !== 'search';
    if (!S.open) open(v); else if (!stay && !go(v)) return;
    if (!S.open || (!stay && S.view !== v) || currentKey !== owner) return;
    if ($('#overlay')?.childElementCount) return toast('열려 있는 창을 먼저 확인한 뒤 다시 눌러 주세요.');
    if (mode === 'search') { searchSetKeyword(title); renderMain(); runSearch(); return; }
    if (mode === 'attach') return link && flowAttachDlg(link);
    const when = flowDue(text || link?.ti, src, mode === 'calendar'), who = link?.from || src.from;
    // 원문 주소는 연결(meta.ln)에 담긴다. 메모에 넣으면 그룹웨어 D-day 카드가 긴 주소로 지저분해진다.
    const notes = [who ? '보낸 사람: ' + who : '', when.memo, text && text !== title ? text.slice(0, 600) : ''];
    if (mode === 'calendar') {
      // 그룹웨어 등록 창에는 메모가 200자까지만 들어간다. 잘려도 원문 주소가 남게 맨 앞에 둔다.
      calNewEvent('', {title, date: when.date, from: when.time, memo: [link?.u, ...notes].filter(Boolean).join('\n')});
    } else {
      TD.pendingDraft = {title, memo: notes.filter(Boolean).join('\n'), start: when.date, due: when.date, imp: '0', meta: link ? {ln: [link]} : {}, checklist: []};
      todoOpen('new'); TD.pendingDraft = null;
    }
    const dup = mode === 'todo' && link ? R.flowLinked(TD.list || [], link).filter(t => !t.done).length : 0;
    const lost = src.lost ? '메일을 하나로 확인하지 못해 원문 연결 없이 채웠습니다.' : '';
    if (dup || lost || when.say) toast([lost, dup ? `이 자료에 연결된 진행 중인 할 일이 이미 ${dup}건 있습니다.` : '', when.say].filter(Boolean).join(' '));
  }
  // 연결할 할 일 고르기. 다른 PC에서 끝냈거나 새로 만든 것이 있을 수 있어 열 때마다 목록을 다시 확인한다.
  async function flowAttachDlg(link) {
    const owner = currentKey, ov = $('#overlay');
    lastOverlayFocus = root.activeElement;
    S.paletteOpen = true; // Esc·뒤로 가기가 뒤의 문서가 아니라 이 창을 닫게 한다
    ov.innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg flow-pick" data-stop="1" role="dialog" aria-modal="true" aria-labelledby="flowPickT"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2 id="flowPickT">어느 할 일에 연결할까요?</h2><p class="muted flow-pick-src">${esc([link.no, link.ti].filter(Boolean).join(' '))}</p><input class="inp" type="search" id="flowPickQ" placeholder="할 일 제목·메모로 찾기" aria-label="할 일 찾기" autocomplete="off"><div id="flowPickL" class="flow-pick-l"><p class="muted" role="status">할 일을 불러오는 중입니다…</p></div></div></div>`;
    const box = ov.querySelector('.flow-pick'), list = $('#flowPickL'), q = $('#flowPickQ');
    q.focus();
    const live = () => box.isConnected && owner === currentKey && owner === getUserKey();
    await todoLoad({force: true, sweep: false});
    if (!live()) return;
    if (!TD.list || TD.err || TD.cached) { list.innerHTML = '<p class="muted" role="alert">할 일 목록을 조회하지 못했습니다. 창을 닫고 다시 눌러 주세요.</p>'; return; }
    const had = R.flowLinked(TD.list, link), linked = new Set(had.map(t => t.id));
    const pick = id => {
      if (!live() || !todoFind(id) || TD.dirty || TD.saving) return;
      closeOverlay(); todoOpen(id);
      if (TD.sel === id && !linked.has(id)) todoAttachSource(link);
    };
    const draw = () => {
      // 이미 연결된 할 일은 끝난 것까지 맨 위에 둔다. 받은 할 일(읽기 전용)은 연결을 저장할 수 없어 뺀다.
      const found = R.flowFind(TD.list.filter(t => !t.readonly), q.value, {link});
      const rows = q.value.trim() ? found : [...had, ...found.filter(t => !linked.has(t.id))];
      list.innerHTML = rows.map(t => `<button type="button" class="td-lk-go" data-flow-id="${esc(t.id)}"><span class="td-lk-t on">${esc(t.title)}</span><span class="td-lk-no">${esc(t.due ? `${Number(t.due.slice(5, 7))}/${Number(t.due.slice(8, 10))}` : '기한 없음')}</span><span class="td-lk-cue">${linked.has(t.id) ? (t.done ? '완료 · 열기' : '연결됨 · 열기') : '연결'}</span></button>`).join('') || `<p class="muted" role="status">${q.value.trim() ? '찾은 할 일이 없습니다.' : '진행 중인 할 일이 없습니다.'}</p>`;
      for (const b of list.querySelectorAll('button')) b.onclick = () => pick(b.dataset.flowId);
    };
    q.oninput = draw;
    // 위아래 방향키로 목록을 오가고, 찾기 칸의 Enter는 첫 줄을 고른다.
    box.onkeydown = e => {
      const all = [q, ...list.querySelectorAll('button')], i = all.indexOf(root.activeElement);
      if (e.key === 'Enter' && i === 0 && !e.isComposing) { e.preventDefault(); all[1]?.click(); }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && i >= 0) { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus(); }
    };
    draw();
  }
  // 처리 창에 읽어 둔 본문. 새로 조회하지 않는다(안 읽은 메일이 읽음으로 바뀌지 않게).
  function flowPaneSrc(mail) {
    const at = mail?.date || null; // 언제 쓴 글인지 모르면 '내일' 같은 말은 읽지 않는다
    if (S.pane.url) return {at, dues: S.pane.extract?.url === S.pane.url ? S.pane.extract.deadlines : []};
    return {at, body: (mail?.uid && S.mailDet?.[mail.uid]?.text) || ''};
  }
  // 할 일을 저장하거나 목록이 늦게 와도 '연결된 할 일'이 맞게, 마지막에 그린 처리 창의 단추만 다시 맞춘다.
  let flowPaneLast = null;
  function flowPaneSync() { if (flowPaneLast && flowPaneLast.url === S.pane.url && flowPaneLast.sel === S.sel && flowPaneLast.args[0].isConnected) flowPaneActions(...flowPaneLast.args); }
  function flowPaneActions(ph, info, x, href, mail) {
    flowPaneLast = {url: S.pane.url, sel: S.sel, args: [ph, info, x, href, mail]};
    const group = ph.querySelector('.pane-actions'), old = group?.querySelector('.flow-acts');
    const sel = S.sel || {}, uid = mail?.uid || '';
    const mb = mail?.box || sel.box || x?.ref?.box || x?.box || 'INBOX';
    const link = flowSource(href || info.url, info.title, location.origin) || (!href && /^\d+$/.test(uid) ? {t:'mail', k:`mail:${mb}:${uid}`, uid:String(uid), mb, ti:mail?.subject || info.title || '메일', from:mail?.from || x?.from} : null);
    if (!group || !link || S.focus) { old?.remove(); return; }
    if (link.t === 'doc') link.no = x?.docNo || x?.ref?.docNo || '';
    const acts = document.createElement('span');
    acts.className = 'flow-acts';
    const add = (icon, label, run) => { const b = document.createElement('button'); b.className = 'btn sm'; b.innerHTML = ic(icon) + esc(label); b.onclick = run; acts.append(b); return b; };
    const linked = R.flowLinked(TD.list || [], link);
    // 같은 내용이면 그대로 둔다(누르려던 단추의 초점이 사라지지 않게). 다르면 앞의 단추를 바꾼다.
    acts.dataset.key = [link.k, ...linked.map(t => t.id + t.title)].join('|');
    if (old?.dataset.key === acts.dataset.key) return;
    old?.remove();
    if (linked.length) add('check', '연결된 할 일' + (linked.length > 1 ? ' ' + linked.length : ''), () => linked.length > 1 ? flowPrepare(link, '', 'attach') : todoOpen(linked[0].id)).title = linked[0].title;
    for (const [icon, label, mode] of [['plus','할 일 작성','todo'], ['clip','기존 할 일 연결','attach'], ['cal','일정 작성','calendar']]) add(icon, label, () => flowPrepare(link, '', mode, flowPaneSrc(mail)));
    group.prepend(acts);
  }
  // 그룹웨어 원본 메일 화면에서 읽고 있는 메일. 화면에는 메일 번호가 없어, 읽어 둔 목록에서 제목·받은 시각이 꼭 하나 맞을 때만 연결한다.
  function flowNativeMail() {
    const view = location.hash.startsWith('#/UD/') && document.querySelector('#mailContents .mailViewHead');
    if (!view || !view.getClientRects().length) return null;
    const own = e => Array.from(e?.childNodes || []).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    const subject = own(view.querySelector('.mailTitle .txt')), from = own(view.querySelector('.sender .addr'));
    if (!subject) return null;
    const mail = S.raw?.data?.mail, m = R.flowMailMatch([...(mail?.inbox?.records || []), ...(mail?.otherUnseen || [])], {subject, from, at: own(view.querySelector('.columDateTime'))});
    const name = from.replace(/<.*/, '').replace(/"/g, '').trim(), mb = m?.box || 'INBOX';
    return {subject, src: {body: document.querySelector('#mailContents').innerText.slice(0, 6000), at: own(view.querySelector('.columDateTime')), from: name, lost: !m}, link: m ? {t:'mail', k:`mail:${mb}:${m.uid}`, uid:String(m.uid), mb, ti:subject, from:name} : null};
  }
  function flowSourceActions() {
    const selection = window.getSelection();
    const node = selection?.anchorNode?.parentElement;
    const text = !selection?.isCollapsed && node && !node.closest('input,textarea,[contenteditable],#bwyfgw-quick') && node.getRootNode() === document ? String(selection).trim().slice(0,600) : '';
    const mail = flowNativeMail(), actions = [];
    if (text || mail) {
      const name = text ? '선택문' : '이 메일로', link = mail?.link || null;
      for (const [label, mode] of [['할 일','todo'],['일정','calendar'],['검색','search']]) actions.push([`${name} ${label}`, () => flowPrepare(link, text || mail.subject, mode, mail?.src)]);
      if (link) actions.push(['기존 할 일 연결', () => flowPrepare(link, text, 'attach')]);
    } else {
      const hit = [['#/UC/','관련 결재 찾기','docs'],['#/UD/','메일 보기','mail'],['#/UE/','회의실 예약','resource'],['#/HP/HPD','근태·연차 확인','attendance'],['#/HP/NPC','사업별 예산 보기','budget']].find(([prefix]) => location.hash.startsWith(prefix));
      if (hit && viewAvailable(hit[2])) actions.push([hit[1], () => open(hit[2])]);
    }
    return actions;
  }
