// GW 비서 · lifecycle
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- lifecycle ----------
  let prevTitle = document.title;
  let brandFavicon = null;
  const showBrandFavicon = () => { if (brandFavicon) return; brandFavicon = document.createElement('link'); brandFavicon.rel = 'icon'; brandFavicon.type = 'image/png'; brandFavicon.href = BRAND_ICON; document.head.append(brandFavicon); };
  const hideBrandFavicon = () => { if (brandFavicon) brandFavicon.remove(); brandFavicon = null; };
  // 뒤로·앞으로: 화면마다 브라우저 기록을 한 칸씩 남기고(메뉴, 메뉴 안의 탭·달·고른 게시판 같은 자리 NAV_AT, 오른쪽에 연 상세·원본), 어느 쪽으로 가든 그 칸의 화면을 되살린다.
  // 기록 칸(history.state.bwyfgwNav)에는 자리(place)와 그룹웨어 화면(0)에서 몇 칸 들어왔는지(i)를 두고, 스크롤·펼침·찾던 말은 navMem에만 둔다.
  let navBackTo = 0; // 비서가 스스로 되돌아갈 칸 번호
  let navCur = null, navPend = null, navAct = false, navStay = false, navBack = false, navClosing = false, navTop = null, navSeq = 0, navLate = null, navTip = 0, navFloor = 0;
  const navMem = new Map();
  // 새 탭에서 주소로 바로 열면 사람이 아무것도 누르기 전에 쌓은 칸이 그룹웨어 칸을 덮어쓴다(2026-12-26 실화면 확인). 처음 누를 때부터 쌓는다.
  const navReady = () => navAct || navigator.userActivation?.hasBeenActive !== false;
  const navHere = () => (history.state && history.state.bwyfgwNav) || null;
  const navPlace = () => ({v: S.view, ...(S.view === 'budget' && typeof budgetPlace === 'function' ? {b: budgetPlace()} : navX()), ...navO()});
  const navTry = (f, d) => { try { return f(); } catch (e) { if (typeof logError === 'function') logError('nav', e.message); return d; } }; // 자리를 적거나 되살리지 못해도 화면은 그대로 쓴다
  const navX = () => { const x = NAV_AT[S.view] && navTry(() => NAV_AT[S.view].at()); return x === undefined ? {} : {x}; };
  // 다시 열어도 되는 읽기 화면인가. 메일 쓰기·새 기안·신청서 같은 입력 화면과 그룹웨어 메뉴 화면은 앞으로 가기로 새로 열지 않는다(빈 작성 화면이 뜨지 않게).
  const navReopen = url => !!url && !/callComp=UDAP001|mailKind=/.test(url) && !(/callComp=UCAP001/.test(url) && !/diKeyCode=\w/.test(url)) && !/#\/(?!popup)/.test(url);
  // 오른쪽에 연 것: [무엇, 원본까지 열었는지]. 이어서 처리 중(S.focus)과 결의 내역의 원본(place.b.r)은 따로 다룬다.
  function navPane() {
    if (S.focus || !(S.sel || S.pane.url) || (S.view === 'budget' && S.sel && S.sel.type === 'ledger')) return null;
    const s = S.sel || {}, it = s.item || {}, at = S.pane.previewBack ? S.pane.previewBack.url : S.pane.url, url = navReopen(at) ? at : '';
    if (!url && (!S.sel || s.type === 'frame')) return null;
    return {o: [`${s.type || ''}:${s.key || s.uid || s.docId || it.docId || it.uid || it.id || it.fileId || s.url || ''}`, url ? 1 : 0], keep: {sel: s.type === 'frame' ? null : S.sel, url, title: s.title || it.title || $('#paneName')?.textContent || ''}};
  }
  const navO = () => { const p = navPane(); return p ? {o: p.o} : {}; };
  const navBase = p => { const {o, ...rest} = p; return navSig(rest); };
  // 같은 탭에서 계정이 바뀌었으면 앞 계정이 보던 사업·문서는 되살리지 않고 메뉴만 연다.
  const navOwn = n => !n.u || n.u === 'default' || currentKey === 'default' || n.u === currentKey ? n : {...n, place: {v: n.place.v}};
  // 자리를 상태에 넣는다(그리기 전, 들어올 때의 기본값을 정한 뒤).
  const navSet = (n, m) => {
    const p = n.place, r = NAV_AT[p.v];
    if (p.b && typeof budgetPlaceSet === 'function') budgetPlaceSet(p.b, m.b, m.open);
    if (p.x !== undefined && r && r.put) navTry(() => r.put(p.x, m.x));
    if (p.o && m.pane && m.pane.sel) S.sel = m.pane.sel;
  };
  // 그린 뒤에 되살린다: 다시 읽을 것과 오른쪽에 열려 있던 원본. 정책 동향 묶음을 아직 받지 못했으면 받은 뒤 첫 그리기에서 한다(navCommit).
  const navAfter = (n, m = {}) => {
    const p = n.place, r = NAV_AT[p.v];
    navLate = p.x !== undefined && ['policy', 'overview', 'report'].includes(p.v) && !r ? n : null; // 화면 묶음을 아직 받지 못한 화면
    if (p.b && typeof budgetPlaceShow === 'function') budgetPlaceShow();
    if (p.x !== undefined && r && r.then) navTry(() => r.then(p.x, m.x));
    if (p.o && p.o[1] && m.pane && m.pane.url) openUrl(m.pane.url, {title: m.pane.title});
  };
  // 화면 묶음을 막 받았을 때: 첫 그리기 전에 자리를 넣어 기본 기간으로 먼저 조회하지 않게 한다.
  function navLateSet() { const n = navLate; if (!n || S.view !== n.place.v || !NAV_AT[n.place.v]) return null; navLate = null; if (navOwn(n) !== n) return null; /* 받는 사이 계정이 바뀌었다 */ navSet(n, {}); return n; }
  const navIndex = () => (navCur ? navCur.i : 0);
  const navSig = p => JSON.stringify(p);
  const navNow = () => ({top: $('#main')?.scrollTop || 0, open: typeof BM === 'object' && BM.open ? [...BM.open] : []});
  const navSave = (n, more) => { navMem.set(n.id, {...navMem.get(n.id), ...more}); if (navMem.size > 100) navMem.delete(navMem.keys().next().value); };
  // Query goes before the groupware hash, so its router and the original pane URLs stay untouched.
  // l: 오른쪽 상세를 열기 전 목록 칸 [번호, 자리]. 원본까지 들어갔다가 한 번에 닫아도 목록 칸으로 돌아가게 한다.
  function navWrite(place, i, replace) {
    const l = !place.o ? undefined : navCur.place.o || replace ? navCur.l : navCur.place.v === place.v ? [navCur.i, navSig(navCur.place)] : undefined;
    const n = {id: replace ? navCur.id : Date.now().toString(36) + '-' + ++navSeq, u: currentKey, i, place, prev: replace ? navCur.prev : navSig(navCur.place), ...(l ? {l} : {})};
    try { history[replace ? 'replaceState' : 'pushState']({...history.state, bwyfgwWc: 1, bwyfgwNav: n}, '', viewUrl(place.v)); navCur = n; if (!replace) navTip = i; } catch {}
  }
  // 비서를 열 때: 새로고침했거나 '앞으로'로 돌아온 칸이면 그 칸을 이어 쓰고, 아니면 홈을 맨 아래에 깔고 지금 화면을 얹는다.
  function navStart() {
    if (navCur || navClosing) return;
    const h = navHere();
    if (h && h.place) {
      const n = navCur = navOwn(h), m = (n === h && navMem.get(n.id)) || {};
      navTop = m.top || 0;
      if (n.place.v === S.view) navSet(n, m);
      return;
    }
    if (!navReady()) return;
    navCur = {id: '', i: 0, place: {}};
    if (S.view !== 'home' && viewAvailable('home')) navWrite({v: 'home'}, 1);
    navWrite(navPlace(), navCur.i + 1);
  }
  // 화면을 다시 그리기 직전에 부른다. 한 번 누른 일이 여러 번 그려도 끝난 자리 하나만 남도록 처리기가 끝난 뒤에 적는다.
  function navNote() {
    if (navPend || !navCur) return;
    navPend = navNow();
    queueMicrotask(navCommit);
  }
  function navSoft(n, v) { const r = NAV_AT[v], x = r && r.soft && navTry(() => r.soft(), null); if (x) navSave(n, {x}); }
  function navCommit() {
    const left = navPend, act = navAct;
    navPend = null; navAct = false;
    if (!left || !navCur || !S.open || navBack) return;
    if (navLate) { const n = navLate, v = n.place.v; if ((act && NAV_AT[v]) || S.view !== v) navLate = null; /* 받지 못해 [다시 시도]를 누른 것은 자리를 바꾼 일이 아니다 */ else { if (NAV_AT[v]) { navLate = null; navSet(n, {}); renderMain(); navAfter(n); } return; } }
    if (navOwn(navCur) !== navCur) { navMem.clear(); navWrite(navPlace(), navCur.i, true); return; } // 계정이 바뀌었다: 앞 계정에서 본 것을 모두 버린다
    const place = navPlace(), was = navCur.place, same = navSig(place) === navSig(was), sameView = place.v === was.v, pane = navPane();
    const soft = place.b && typeof budgetPlaceSoft === 'function' ? budgetPlaceSoft() : undefined; // null: 되살리는 자료를 읽는 중
    const goBack = (d = 1) => { navBack = true; navBackTo = navCur.i - d; setTimeout(() => { navBack = false; }, 1000); history.go(-d); };
    if (!same) {
      if (!sameView) navSoft(navCur, was.v); // 떠나는 화면의 검색칸에 적던 말까지 남긴다
      if ((place.o || was.o) && navBase(place) === navBase(was)) { // 오른쪽 상세만 바뀜
        const same2 = place.o && was.o && place.o[0] === was.o[0], deeper = !was.o || (same2 && place.o[1] > was.o[1] && act);
        if (deeper) { navSave(navCur, left); navTop = null; navWrite(place, navCur.i + 1); } // 열기·원본까지 들어가기
        else if (!place.o && navCur.l && navCur.l[1] === navSig(place) && navCur.l[0] < navCur.i && navMem.get(navCur.id)?.pane) { goBack(navCur.i - navCur.l[0]); return; } // 닫으면 목록 칸으로
        else if (same2 && navCur.prev === navSig(place)) { goBack(); return; } // 원본만 닫으면 상세 칸으로
        else navWrite(place, navCur.i, true); // 다른 항목으로 넘어가면 그 칸을 바꾼다(다음 건마다 칸이 쌓이지 않게)
      } else if (sameView && !act) { if (soft === null) return; navWrite(place, navCur.i, true); } // 누른 일 없이 바뀐 것(첫 사업 고르기, 새로고침)은 칸을 늘리지 않는다
      else if (sameView && navCur.place.b?.r && !place.b?.r && navCur.prev === navSig(place)) { goBack(); return; } // 원본 문서를 닫으면 목록 칸으로 돌아간다
      else { navSave(navCur, left); navTop = null; navWrite(place, navCur.i + 1); }
    }
    if (soft) navSave(navCur, {b: soft});
    navSoft(navCur, place.v);
    if (pane) navSave(navCur, {pane: pane.keep});
    if (navTop !== null) { const m = $('#main'); if (m) { m.scrollTop = navTop; if (Math.abs(m.scrollTop - navTop) < 2) navTop = null; } }
  }
  const navTouch = e => { navTop = null; if (e.type === 'wheel') return; navAct = true; setTimeout(() => { navAct = false; }, 0); if (S.open && !navCur) navStart(); };
  const NAV_TOUCH = ['click', 'change', 'keydown', 'wheel'];
  NAV_TOUCH.forEach(t => window.addEventListener(t, navTouch, {capture: true, passive: true}));
  // 기록 칸 n의 화면으로. 적던 내용이 있어 떠나지 않기로 했으면 false.
  function navShow(at) {
    const n = navOwn(at), from = navCur, m = (n === at && navMem.get(n.id)) || {}, sameView = S.view === n.place.v;
    const set = () => navSet(n, m);
    if (sameView && (S.sel || S.pane.url)) { if (!leavePane()) return false; S.sel = null; S.pane.url = ''; S.pane.finding = null; S.pane.expanded = false; S.pane.tall = false; }
    navSave(from, navNow()); navSoft(from, from.place.v);
    navCur = n;
    if (sameView) { set(); render(); } else if (!go(n.place.v, {before: set})) { navCur = from; return false; }
    navAfter(n, m);
    navTop = m.top || 0;
    return true;
  }
  const onPop = () => {
    const n = navHere();
    if (navClosing) { if (n && n.i > navFloor) history.go(navFloor - n.i); else { navClosing = false; if (S.open) navStart(); else navPlain(); } return; }
    if (!S.open) { if (n && n.place && POLICY.enabled && viewAvailable(n.place.v)) { S.view = n.place.v; S.sel = null; S.pane.url = ''; open(); } return; } // 닫은 뒤 '앞으로'. 닫을 때 열려 있던 상세는 그 칸에 온 때만 다시 연다
    if (!navCur) return;
    if (navStay) { if (n && n.id === navCur.id) navStay = false; return; }
    if (navBack) {
      navBack = false;
      if (n) { navCur = n; return; }
      // 비서가 스스로 되돌아온 칸인데 표시가 없다: 뒤에 있는 그룹웨어 화면(메일 메뉴)이 기록을 고쳐 쓴 것이다. 닫지 않고 이 칸에 자리를 다시 적는다(2026-12-28 실화면 확인).
      if (navBackTo > 0) { navWrite(navPlace(), navBackTo, true); return; }
    }
    if (n && n.id === navCur.id) return; // 원본 창 안에서만 움직인 기록
    const step = (n ? n.i : 0) - navCur.i;
    // 열린 창·상세를 먼저 닫을 때는 보던 칸으로 되돌려 놓는다. 새로 쌓지 않으므로 '앞으로' 기록이 남는다.
    const stay = () => { if (!step) return; navStay = true; setTimeout(() => { navStay = false; }, 1000); history.go(-step); };
    if (typeof dpIsOpen === 'function' && dpIsOpen()) { dpClose(); stay(); return; } // 날짜 달력이 위에 있으면 달력부터 닫는다
    if (S.helpOpen || S.paletteOpen || S.menuOpen) { if (!(typeof overlayDiscardAsk === 'function' && overlayDiscardAsk())) closeOverlay(); stay(); return; } // 뒤로 가기(휴대폰)도 적던 내용이 있으면 묻는다
    if (typeof favBoxHide === 'function' && favBoxHide(true)) { stay(); return; } // 비서 안에서 연 즐겨찾기를 먼저 닫는다
    if (typeof TD === 'object' && TD && TD.sel && (TD.over || S.view === 'mytodo') && HOME_ACTS.tdClose) { HOME_ACTS.tdClose(); stay(); return; } // 할 일 편집창도 창이다(적던 내용이 있으면 묻는다)
    const doc = !!(navCur.place.b?.r || (navCur.place.o && (!S.pane.url || navReopen(S.pane.url)))); // 오른쪽에 연 상세·원본은 제 칸이 있다(입력 화면은 창처럼 닫는다)
    if (S.pane.previewBack || (!S.focus && S.pane.url && !doc)) { returnFromOriginalScreen(); stay(); return; }
    if (S.focus || (S.sel && !doc)) { if (S.focus) stopFocus(); else { S.sel = null; render(); } stay(); return; }
    if (n) {
      if (!viewAvailable(n.place.v)) { if (step > 0) stay(); else if (step) history.go(-1); return; } // 관리자가 끈 화면: 뒤로는 건너뛰고, 앞으로는 보던 칸에 남는다
      if (!navShow(n)) stay();
      return;
    }
    if (S.pane.dirty && !leavePane()) { stay(); return; }
    close({popped: true});
  };
  window.addEventListener('popstate', onPop);
  // 휴대폰: 그룹웨어 문서는 화면 폭을 1280으로 고정해 두어 글자가 깨알같이 보인다. 비서가 열려 있는 동안만 기기 폭에 맞추고,
  // 닫으면 원래 값으로 돌려 그룹웨어 화면은 그대로 둔다. 닫혀 있을 때는 여는 단추를 줄어든 만큼 키운다.
  const PHONE_VIEW = 'width=device-width,initial-scale=1,minimum-scale=1,viewport-fit=cover,interactive-widget=resizes-content';
  let phoneBack = null;
  const phoneIs = () => { try { return Math.min(screen.width, screen.height) <= 540 && matchMedia('(pointer:coarse)').matches; } catch { return false; } };
  function phoneFit(on) {
    if (on && !phoneBack && phoneIs()) {
      const old = document.querySelector('meta[name="viewport"]'), meta = old || document.createElement('meta'), was = old && old.getAttribute('content');
      const boxes = [document.documentElement, document.body].flatMap(el => ['overflow-x', 'overflow-y'].map(k => [el.style, k, el.style.getPropertyValue(k), el.style.getPropertyPriority(k)]));
      if (!old) { meta.name = 'viewport'; document.head.append(meta); }
      meta.setAttribute('content', PHONE_VIEW);
      for (const [st, k] of boxes) st.setProperty(k, 'hidden', 'important'); // 뒤에 있는 1280 폭 화면이 비서 화면까지 넓히지 않게
      phoneBack = () => { if (old) { if (was === null) old.removeAttribute('content'); else old.setAttribute('content', was); } else { meta.setAttribute('content', 'width=1280'); meta.remove(); } for (const [st, k, v, p] of boxes) st.setProperty(k, v, p); };
    } else if (!on && phoneBack) { phoneBack(); phoneBack = null; }
    if (!on) phoneFab();
  }
  function phoneFab() {
    const k = phoneIs() ? Math.min(3, innerWidth / screen.width) : 1;
    fab.style.scale = k > 1.2 ? k.toFixed(2) : '';
    fab.style.transformOrigin = k > 1.2 ? (fab.dataset.side === 'left' ? 'left' : 'right') + ' bottom' : '';
  }
  window.addEventListener('resize', phoneFab);
  phoneFab(); // 닫힌 채 새 판으로 바뀌어도 단추 크기가 유지되게
  let gwReturnField = null;
  function rememberGwField() {
    const el = document.activeElement;
    if (el === fab || quickPanel.contains(el)) return;
    gwReturnField = el?.matches('textarea, input:not([type=password]):not([type=hidden]), [contenteditable=true]') ? el : null;
  }
  function open(quickView) {
    if (!POLICY.enabled) { toast('관리자 설정으로 GW 비서가 꺼져 있습니다.' + (POLICY.message ? ' ' + POLICY.message : '')); return; }
    if (S.updReady && autoUpdateApply(true)) return;
    if (typeof startOpen === 'function') startOpen();
    govPurge();
    tipBubble.style.display = 'none';
    rememberGwField();
    quickHide();
    // 첫 진입만 주소를 따른다. 닫을 때 history.back으로 되돌아간 주소는 진입 요청이 아니다.
    const target = !S.started && !S.open && linkedView();
    if (target && viewAvailable(target)) { S.view = target; if (target === 'mail') { S.mailFilter = 'unread'; S.mailFilterAuto = true; } if (typeof viewDefaults === 'function') viewDefaults(target); }
    if (!S.started) { S.started = true; const sv = !target && startViewPick(); if (sv) { S.view = sv; if (typeof viewDefaults === 'function') viewDefaults(sv); } }
    phoneFit(true);
    S.open = true; host.style.display = 'block'; fab.hidden = true; prevTitle = document.title;
    navStart();
    showBrandFavicon();
    applyLook(); render();
    if (navCur) navAfter(navCur, navMem.get(navCur.id));
    if (document.activeElement && document.activeElement !== document.body) { try { document.activeElement.blur(); } catch {} }
    if (!S.a || !S.lastRefresh || Date.now() - S.lastRefresh.getTime() > 60_000) refresh();
    if (typeof quickView === 'string' && VIEWS.some(v => v.id === quickView)) go(quickView);
    flowReload();
    const noticed = showNoticeIfNeeded();
    const day = R.usageDay(), news = noticed ? {} : R.changelogPlan(S.settings, VERSION, day);
    if (S.settings.verOf !== VERSION) { S.settings.verFrom = S.settings.verOf || (S.settings.seenVersion !== VERSION ? S.settings.seenVersion : '') || ''; S.settings.verOf = VERSION; S.settings.verAt = Date.now(); if (!S.settings.firstUse) S.settings.firstUse = R.firstUseAt(store.get('usage', null)); saveLocal(); renderHead(); renderNav(); if (S.settings.verFrom && !news.show) toast(R.compareVersions(S.settings.verFrom, VERSION) > 0 ? `GW 비서가 v${S.settings.verFrom}에서 이전 버전(v${VERSION})으로 돌아왔습니다.` : `GW 비서가 v${S.settings.verFrom} → v${VERSION} 으로 갱신되었습니다.`); }
    // 창을 실제로 띄운 때에만 본 것으로 적는다. 다른 창이 열려 있어 띄우지 못했으면 다음에 다시 띄운다.
    if (news.show) setTimeout(() => { if (S.open && !S.paletteOpen && R.changelogPlan(store.get('settings', null) || S.settings, VERSION, day).show) openChangelog(news.from); }, 1500); // 그 사이 다른 탭에서 봤으면 띄우지 않는다(저장된 값을 바로 읽는다)
    else if (news.seen) { S.settings.seenVersion = VERSION; saveLocal(); }
    checkUpdate(false).then(i => { renderHead(); renderNav(); if (i && i.latest && R.compareVersions(i.latest, VERSION) > 0) { if (S.settings.autoUpdate === false || window.BWYFGW_DEMO) { if (!S.updToast) { S.updToast = true; toast(`새 버전 v${i.latest} 이 있습니다. 왼쪽 아래 버전 표시를 누르면 바로 바꿀 수 있습니다.`); } } else autoUpdate().catch(() => {}); } }).catch(() => {});
  }
  // 닫으면 비서가 쌓은 칸을 모두 지나 그룹웨어 화면의 칸으로 돌아간다('앞으로'를 누르면 다시 열린다).
  function navEnd(popped) {
    const n = navHere();
    navCur = null; navPend = null; navStay = false; navBack = false; navTop = null;
    if (popped || !n || !(n.i > 0)) return;
    // 브라우저는 50칸까지만 두고 오래된 칸부터 버린다. 그룹웨어 칸이 이미 버려졌으면 남은 맨 앞 칸을 그룹웨어 칸으로 삼는다(닫은 뒤 '뒤로'로 비서가 다시 열리지 않게).
    navFloor = history.length < 50 ? 0 : Math.max(0, navTip - history.length + 1);
    if (n.i <= navFloor) { navPlain(); return; }
    navClosing = true;
    setTimeout(() => { if (navClosing) { navClosing = false; if (S.open) navStart(); else navPlain(); } }, 1000); // 돌아갈 칸이 없었으면 이 칸을 그룹웨어 칸으로 삼는다
    history.go(navFloor - n.i);
  }
  function navPlain() { if (navHere()) { const {bwyfgwNav, ...rest} = history.state; history.replaceState(rest, ''); } }
  // 사람이 닫을 때: 창에 적던 내용이 있으면 먼저 묻는다(닫으면 창이 비워진다).
  function closeAsk() { if (S.paletteOpen && typeof overlayDiscardAsk === 'function' && overlayDiscardAsk()) return; if (leavePane()) close(); }
  function close(opts) { if (typeof startStop === 'function') startStop(); if (typeof favBoxHide === 'function') favBoxHide(); navEnd(opts?.popped); S.open = false; host.style.display = 'none'; fab.hidden = false; phoneFit(false);
    const field = gwReturnField;
    gwReturnField = null;
    if (field?.isConnected && field.getClientRects().length) field.focus({preventScroll: true});
    if (document.activeElement !== field || !field) fab.focus({preventScroll: true});
    if (!S.settings.fabTipShown || (S.settings.fabTipCount || 0) < 3) { S.settings.fabTipCount = (S.settings.fabTipCount || 0) + 1; S.settings.fabTipShown = true; saveLocal(); tipBubble.style.display = 'block'; clearTimeout(tipTimer); tipTimer = setTimeout(() => { tipBubble.style.display = 'none'; }, 6000); } document.title = prevTitle; hideBrandFavicon(); closeOverlay(); if (S.updReady) setTimeout(() => { if (!S.open) autoUpdateApply(); }, 400); }
  // 홈 D-day 카드의 연결 문서·메일과 메모 속 주소. 여는 규칙은 할 일 창의 '문서·링크'와 같다.
  // 저장된 임의 주소(meta.ln)는 열지 않는다. 숫자 키와 동일한 현재 호스트 결재 주소만 허용한다.
  function ddayLinks(meta, memo) {
    const out = new Map(), origin = location.origin;
    const tab = url => () => { window.open(url, '_blank', 'noopener,noreferrer'); };
    const full = l => typeof todoLinkFull === 'function' ? todoLinkFull(l) : '';
    const doc = (id, l) => {
      const url = `${origin}/#/popup?MicroModuleCode=ea&diKeyCode=${id}&callComp=UCAP001`;
      if (!out.has(url)) out.set(url, {type: 'doc', icon: 'doc', cue: '새 탭', info: () => R.tdLinkInfo(l, full(l)), load: () => typeof docTitleLoad === 'function' ? docTitleLoad(l) : Promise.resolve(''), run: tab(url)});
    };
    for (const l of Array.isArray(meta.ln) ? meta.ln : []) {
      if (l?.t === 'mail' && /^\d+$/.test(l.uid)) {
        out.set('mail:' + (l.mb || 'INBOX') + ':' + l.uid, {type: 'mail', icon: 'mail', cue: '비서에서', info: () => R.tdLinkInfo(l), run: () => {
          open('mail');
          if (S.open && S.view === 'mail') return openItem({type: 'mail', ref: {box: l.mb || 'INBOX', uid: l.uid}, title: l.ti, url: S.a?.mail?.url});
        }});
        continue;
      }
      const key = /^(?:u|sub):(\d+)$/.exec(l?.k)?.[1];
      const parsed = l?.u && typeof flowSource === 'function' ? flowSource(l.u, '', origin) : null;
      const id = l?.t === 'doc' && (key || parsed?.k?.match(/^u:(\d+)$/)?.[1]);
      if (id && (!l.u || parsed?.k === 'u:' + id)) doc(id, l);
    }
    for (const m of R.tdMemoLinks(memo, origin, {web: true})) {
      const l = R.tdMemoToLn(m);
      if (l) { doc(l.k.slice(2), l); continue; }
      const web = m.kind === 'web';
      if (!out.has(m.url)) out.set(m.url, {type: web ? 'web' : 'gw', icon: 'ext', cue: '새 탭', info: () => ({kind: web ? '웹' : m.kind === 'todo' ? '할 일' : '그룹웨어', no: web ? m.label : '', title: m.hint}), run: tab(m.url)});
    }
    return [...out.values()];
  }
  // 카드의 연결 정보 글자와 긴 주소를 감추고, 메모 아래 한 줄에 단추를 모은다.
  // 단추 줄은 글(dl) 밖에 둔다. 원본이 메모 칸을 반투명하게 그려서 안에 넣으면 단추까지 흐려지고 카드 클릭과도 겹친다.
  function cleanDdayMemos() {
    for (const el of document.querySelectorAll('.dDayList .ddayBox.type-kiss dl > dd:last-child')) {
      const old = ddayTools.get(el);
      if (old) {
        if (old.live()) continue;
        old.bar.bwyfgwUndo(); // 원본이 제목만 바꿨으면 메모 칸에는 감춘 글이 남아 있다. 되살린 뒤 다시 읽는다
        ddayTools.delete(el);
      }
      const raw = el.textContent;
      if (el.childElementCount) continue;
      const {memo, meta, hasBlock, broken} = R.tdMetaParse(raw);
      if (broken) continue;
      if (!document.createElement) { if (hasBlock) el.textContent = memo; continue; }
      const dl = el.parentElement, body = hasBlock ? memo : raw, links = ddayLinks(meta, body);
      // 주소가 없는 메모는 글을 건드리지 않는다. 단추가 된 주소만 뺀다.
      const shown = R.tdMemoLinks(body, location.origin, {web: true}).reduce((s, l) => R.tdMemoDropUrl(s, l.url), body);
      if (shown !== raw) el.textContent = shown;
      // 제목 앞의 D-day 표시(span.dday)는 할 일 이름이 아니다. 글자 노드만 읽는다.
      const title = () => Array.from(dl.querySelector('dt')?.childNodes || []).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
      const name = title(), owner = currentKey, bar = document.createElement('div');
      const live = () => el.isConnected && dl.nextElementSibling === bar && (owner === 'default' || owner === currentKey) && title() === name && el.textContent === shown;
      const button = (parent, icon, label, run) => {
        const b = document.createElement('button'), t = document.createElement('span');
        b.type = 'button'; b.innerHTML = icon; t.textContent = label; b.append(t);
        b.onclick = e => { e.stopPropagation(); if (live()) return run?.(); };
        parent.append(b);
        return b;
      };
      const named = i => [i.no, i.title].filter(Boolean).join(' ');
      if (links.length === 1) {
        const [x] = links, i = x.info(), label = x.type === 'web' ? i.no : i.kind === '문서' ? '문서 보기' : i.kind;
        const b = button(bar, ic(x.icon), label, x.run), where = x.type === 'mail' ? 'GW 비서에서 엽니다' : '새 탭에서 엽니다';
        b.setAttribute('aria-label', [label, named(i), where].filter(Boolean).join(', '));
        // 잘린 제목은 결재 목록을 읽은 뒤에야 되살릴 수 있어, 볼 때 다시 만든다.
        const hint = t => { const j = x.info(); b.title = [t ? [j.no, t].filter(Boolean).join(' ') : named(j), where].filter(Boolean).join(' · '); };
        b.onpointerenter = b.onfocus = () => { hint(); x.load?.().then(t => { if (t) hint(t); }); };
      } else if (links.length) {
        const docs = links.filter(x => x.type === 'doc').length;
        const list = document.createElement('div');
        list.popover = 'auto';
        const label = docs === links.length ? '문서 ' + docs + '건' : '자료 ' + links.length + '개';
        const b = button(bar, ic('doc'), label);
        b.insertAdjacentHTML('beforeend', ic('chev'));
        b.popoverTargetElement = list;
        list.setAttribute('role', 'group');
        list.setAttribute('aria-label', name + ' ' + label);
        const hide = e => { if (!list.isConnected) return window.removeEventListener('scroll', hide, true); if (!list.contains(e.target)) list.hidePopover(); };
        list.addEventListener('beforetoggle', e => {
          if (e.newState !== 'open') return window.removeEventListener('scroll', hide, true);
          list.replaceChildren();
          for (const x of links) {
            const i = x.info(), row = button(list, ic(x.icon), '', () => { list.hidePopover(); return x.run(); }), text = row.lastChild;
            for (const [tag, s] of [['b', i.kind], ['i', i.no], ['small', i.title]]) if (s) { const n = document.createElement(tag); n.textContent = s; text.append(n, ' '); }
            x.load?.().then(t => { if (!t || !row.isConnected) return; let n = text.querySelector('small'); if (!n) { n = document.createElement('small'); text.append(n); } n.textContent = t; });
            const cue = document.createElement('em'); cue.textContent = x.cue; row.append(cue);
          }
          const r = b.getBoundingClientRect(), below = innerHeight - r.bottom, up = below < 240 && r.top > below, css = list.style;
          css.left = Math.max(8, Math.min(r.left, innerWidth - Math.min(340, innerWidth - 16) - 8)) + 'px';
          css.top = up ? 'auto' : r.bottom + 6 + 'px';
          css.bottom = up ? innerHeight - r.top + 6 + 'px' : 'auto';
          css.maxHeight = (up ? r.top : below) - 14 + 'px';
          window.addEventListener('scroll', hide, typeof bootListenerOptions === 'function' ? bootListenerOptions(true) : true); // 카드 목록을 넘기면 창만 남지 않게 닫는다
        });
        bar.append(list);
      }
      if (name) {
        const dates = el.previousElementSibling?.textContent.match(/\d{4}\.\d{2}\.\d{2}/g);
        const b = button(bar, brandImage, '할 일 열기', async () => {
          // 먼저 연다. 비서가 닫혀 있으면 안내 문구가 화면에 보이지 않아 눌러도 반응이 없는 것처럼 된다.
          open('mytodo');
          if (!S.open || S.view !== 'mytodo') return;
          if (!todoGwOk()) return toast('그룹웨어 연결을 확인해 주세요.');
          toast('카드의 할 일을 찾는 중입니다…');
          await todoLoad({sweep: false}); // 여는 순간 이미 읽고 있으면 그 결과를 같이 쓴다
          if (!S.open || S.view !== 'mytodo' || TD.sel) return;
          let hit = !TD.err && !TD.cached && TD.complete ? (TD.list || []).filter(t => t.title === name) : [];
          // 이름이 같은 할 일이 여럿이면 내용, 기한, 진행 중인지 차례로 좁힌다. 그래도 여럿이면 고르지 않는다.
          for (const by of [t => same(t.contents) === same(raw), t => t.due === dates?.at(-1).replaceAll('.', '-'), t => !t.done]) if (hit.length > 1) { const next = hit.filter(by); if (next.length) hit = next; }
          if (hit.length !== 1 || !hit[0].id) return toast('같은 할 일을 하나로 확인하지 못했습니다. 목록에서 골라 주세요.');
          todoOpen(hit[0].id);
        });
        b.title = 'GW 비서에서 이 할 일을 엽니다';
        b.setAttribute('aria-label', '할 일 열기, ' + name + ', GW 비서에서 엽니다');
      }
      if (!bar.childElementCount) continue;
      bar.dataset.bwyfgwBar = '';
      // 칸을 다른 할 일이 다시 쓰고 있으면 앞 할 일의 연결을 옮겨 붙이지 않는다(제목이 다르면 메모와 날짜가 모두 같을 때만 같은 할 일로 본다).
      const day = () => el.previousElementSibling?.textContent || '', dayAt = day();
      bar.bwyfgwUndo = () => { if (el.textContent === shown && (title() === name || (shown && day() === dayAt))) el.textContent = raw; bar.remove(); };
      // 원본이 글 묶음을 새로 그렸으면 예전 단추 줄이 남아 있을 수 있다.
      for (const n of Array.from(dl.parentElement.children)) if (n.dataset?.bwyfgwBar === '') n.remove();
      dl.after(bar);
      ddayTools.set(el, {bar, live});
    }
  }
  const ddayTools = new WeakMap();
  const same = s => String(s || '').replace(/\r\n/g, '\n').trim();
  // 늦게 도착한 목록과 React의 텍스트 교체도 표시 전에 처리한다.
  const ddayObserver = typeof MutationObserver === 'function' && typeof R.tdMetaParse === 'function' && new MutationObserver(records => {
    if (records.some(r => r.target?.parentElement?.closest('.ddayBox.type-kiss') || (r.type === 'characterData' ? r.target.data.includes('⟦gwb:') :
      Array.from(r.addedNodes).some(n => n.textContent?.includes('⟦gwb:') || n.matches?.('.ddayBox.type-kiss') || n.querySelector?.('.ddayBox.type-kiss'))))) cleanDdayMemos();
  });
  if (ddayObserver) {
    cleanDdayMemos();
    ddayObserver.observe(document.body, {subtree: true, childList: true, characterData: true});
  }

  let flowLast = 0;
  function flowReload() {
    if (!S.open || document.hidden || !S.a || S.loading || S.sel || S.pane.url || isUserBusy() || TD.dirty || TD.saving || TD.sel || $('#overlay')?.childElementCount || currentKey !== getUserKey()) return;
    const now = Date.now();
    if (now - flowLast < 10000) return;
    flowLast = now;
    if (['today','mytodo','board'].includes(S.view)) {
      if (todoGwOk() && now - TD.lastLoad >= 10000 && !TD.busy) todoLoad({force:true, sweep:false});
    } else if (S.view === 'calendar') HOME_ACTS.calSchedReload();
    else if (['approval','mail','home','monitor','attendance'].includes(S.view) && now - S.lastRefresh?.getTime() > 15000) refresh({silent:true});
  }
  document.addEventListener('visibilitychange', flowReload);
  window.addEventListener('focus', flowReload);
  function destroy() { if (typeof stopBootListeners === 'function') stopBootListeners(); if (typeof todoCleanupWorkspace === 'function') todoCleanupWorkspace(); if (typeof startStop === 'function') startStop(); phoneFit(false); window.removeEventListener('resize', phoneFab); window.removeEventListener('focus', flowReload); document.removeEventListener('visibilitychange', flowReload); if (ddayObserver) ddayObserver.disconnect();
    // 새 판이 다시 붙일 수 있게 카드를 원래 글로 돌려 둔다.
    for (const bar of document.querySelectorAll?.('[data-bwyfgw-bar]') || []) bar.bwyfgwUndo?.(); hideBrandFavicon(); if (typeof motionStop === 'function') motionStop(); if (typeof liveStop === 'function') liveStop(); clearInterval(pendingTimer); clearInterval(fabKeepTimer); clearInterval(fabLiftTimer); clearInterval(usageTimer); clearInterval(todoSyncTimer); clearInterval(exaTimer); if (onTodoVisible) document.removeEventListener('visibilitychange', onTodoVisible); window.removeEventListener('resize', onFabResize); updateStop(); clearInterval(chatDayTimer); clearInterval(autoTimer); clearTimeout(autoStartTimer); document.removeEventListener('keydown', onDocKey, true); window.removeEventListener('resize', onResize); window.removeEventListener('popstate', onPop); NAV_TOUCH.forEach(t => window.removeEventListener(t, navTouch, {capture: true})); window.removeEventListener('storage', onStorage); if (bc) { try { bc.onmessage = null; bc.close(); } catch {} } quickHide(); quickPanel.remove(); host.remove(); fab.remove(); tipBubble.remove(); }

