// GW 비서 · timers & keys
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- timers & keys ----------
  // v1.264: 그룹웨어가 바뀌면 먼저 알려 주는 길이 없어 우리가 물어본다. 1분마다 가벼운 알림 조회 1건만 하고, 새 알림이 있으면 그때 전체를 읽는다.
  // 전체 새로 읽기(설정의 주기)는 알림이 오지 않는 변화를 위해 그대로 둔다. 한 탭이 읽은 자료는 같은 계정의 다른 탭에 메모리로만 건넨다(저장하지 않는다).
  const LIVE_TICK = 15_000, LIVE_PULSE = 60_000, LIVE_GAP = 30_000, LIVE_ALERTS = 20;
  let timer = null, liveKnown = null, liveAt = 0, liveFail = 0, liveTried = 0;
  const liveIds = list => (list || []).slice(0, LIVE_ALERTS).map(x => String(x.id));
  const liveAge = () => Date.now() - Math.max(liveTried, S.lastRefresh ? S.lastRefresh.getTime() : 0);
  const liveOn = () => Number(S.settings.refreshMin || 0) > 0 && (document.visibilityState !== 'hidden' || !!S.settings.notify); // 보이지 않는 탭은 알림을 켠 경우에만 조회
  const liveBc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('bwyfgw-wc-live') : null;
  const liveSay = msg => { if (liveBc) try { liveBc.postMessage({...msg, v: GW.version, user: currentKey}); } catch { /* 건네지 못하면 다른 탭이 제 주기에 읽는다 */ } };
  /** 전체를 새로 읽은 탭이 부른다(core/data.js). prev: 새 항목을 가린 지난번 기준. */
  const liveSend = (raw, prev) => { if (!raw.sessionExpired) liveSay({type: 'raw', raw, prev, known: liveKnown}); };
  if (liveBc) liveBc.onmessage = ev => {
    const m = ev && ev.data;
    if (!m || m.v !== GW.version || currentKey === 'default' || m.user !== currentKey || getUserKey() !== currentKey) return;
    if (m.type === 'fail') liveFail = m.n;
    else if (m.type === 'alerts') { liveAt = Date.now(); liveFail = 0; if (typeof ntfTake === 'function') ntfTake(m.list, m.at, m.from); }
    else if (m.type === 'raw' && !S.loading && R.liveUsable(S.raw, m.raw, S.settings)) { liveKnown = m.known; liveStale(m.raw.data.alerts); applyFresh(m.raw, {silent: true, shared: {prev: m.prev || null}}); }
  };
  // 새 결재·예약 알림이 있으면 업무 흐름이 따로 읽어 둔 자료(10분)도 다시 읽게 한다.
  function liveStale(a) {
    const had = new Set(liveIds(S.raw && S.raw.data && S.raw.data.alerts && S.raw.data.alerts.alerts));
    if (had.size && a && (a.alerts || []).slice(0, LIVE_ALERTS).some(x => !had.has(String(x.id)) && ['EAPPROVAL', 'RESOURCE'].includes(x.type)) && typeof monStale === 'function') monStale();
  }
  async function livePulse() {
    const owner = currentKey, from = liveAt = Date.now(), failed = liveFail;
    try {
      const r = await GW.collect({modules: ['alerts'], alertCount: 100}), list = r.data && r.data.alerts && r.data.alerts.alerts;
      if (owner !== currentKey || owner !== getUserKey()) return;
      if (!r.status?.alerts?.ok || !Array.isArray(list)) { liveFail++; return; }
      liveFail = 0; liveSay({type: 'alerts', list, at: r.collectedAt, from}); if (typeof ntfTake === 'function') ntfTake(list, r.collectedAt, from);
      const ids = liveIds(list), base = liveKnown || (S.raw?.status?.alerts?.ok ? liveIds(S.raw.data.alerts.alerts) : ids);
      if (!ids.some(id => !base.includes(id))) { liveKnown = ids; return; }
      if (S.loading || liveAge() < LIVE_GAP) return; // 기준을 그대로 두어 다음 확인 때 읽는다
      // 읽는 사이에 온 알림은 ids에 없으므로 다음 확인에서 다시 잡힌다. 읽지 못했으면 기준을 되돌리고, 거듭 실패하면 간격을 늘린다.
      // 잘 읽히던 영역만 빠졌으면(결재함 일시 오류 등) 한 번만 더 읽는다. 계속 막힌 영역 하나 때문에 알림 확인까지 늦추지 않는다.
      const before = liveKnown, had = S.raw; liveKnown = ids; liveStale(r.data.alerts); liveTried = Date.now(); await refresh({silent: true}); if (owner === currentKey && (S.error || (!failed && had && S.raw !== had && !R.liveUsable(had, S.raw, S.raw.options)))) { liveKnown = before || base; liveFail = failed + 1; liveSay({type: 'fail', n: liveFail}); }
    } catch { liveFail++; }
  }
  async function liveStep() {
    if (!liveOn() || S.loading) return;
    if (liveAge() >= Number(S.settings.refreshMin) * 60_000) { liveTried = Date.now(); await refresh({silent: true}); }
    else if (S.raw && Date.now() - liveAt >= Math.min(LIVE_PULSE * 2 ** liveFail, 600_000)) await livePulse(); // 실패하면 간격을 늘린다(최대 10분)
  }
  const liveTick = () => navigator.locks && typeof navigator.locks.request === 'function'
    ? navigator.locks.request('bwyfgw-wc-refresh', {ifAvailable: true}, lock => lock ? liveStep() : undefined).catch(() => {}) : liveStep(); // 멀티탭 중복 수집 방지
  function schedule() { clearInterval(timer); liveTried = Date.now(); timer = Number(S.settings.refreshMin || 0) > 0 ? setInterval(liveTick, LIVE_TICK) : null; }
  const onLiveBack = () => { if (document.hidden || !timer) return; if (!liveFail && Date.now() - liveAt >= 20_000) liveAt = 0; liveTick(); }; // 돌아온 탭은 기다리지 않고 확인한다
  document.addEventListener('visibilitychange', onLiveBack);
  function liveStop() { clearInterval(timer); timer = null; document.removeEventListener('visibilitychange', onLiveBack); if (liveBc) liveBc.close(); }
  // v1.19.2: 작업 중이라 미뤄 둔 새 자료는 입력 칸·처리 창·명령창에서 손을 뗀 뒤 잠깐(약 2초) 조용하면 알아서 반영한다.
  // 전에는 "지금 반영"을 직접 눌러야만 띠가 사라졌다. 버튼은 바로 보고 싶을 때만 쓰면 된다.
  let pendingIdleAt = 0;
  function applyPendingRefresh({auto = false} = {}) {
    if (!auto || S.view !== 'budget' || S.budget?.mode !== 'detail') applyDeferredBudgetInvalidation(); // 자동 반영은 보고 있는 사업 상세를 닫지 않는다(떠날 때 비운다)
    if (S.pendingReanalyze && S.raw) reanalyze(); // 다른 탭에서 바뀐 숨김·미루기·할 일을 반영
    S.pendingRefresh = false; S.pendingReanalyze = false; pendingIdleAt = 0;
    render();
  }
  function autoApplyPending() {
    if (!S.open || !S.pendingRefresh || S.loading || isUserBusy()) { pendingIdleAt = 0; return; }
    if (!pendingIdleAt) { pendingIdleAt = Date.now(); return; }
    if (Date.now() - pendingIdleAt >= 1500) applyPendingRefresh({auto: true});
  }
  // 새로 읽지 못하고 있어도 갱신 단추의 '○분 전'은 분이 바뀔 때마다 다시 쓴다(자동 새로고침을 껐거나 조회가 막힌 때, v1.271).
  let ageSeen = 0;
  function ageTick() {
    const m = S.lastRefresh ? Math.floor((Date.now() - S.lastRefresh.getTime()) / 60_000) : 0;
    if (!S.open || S.loading || m === ageSeen) return;
    ageSeen = m;
    if (m >= 10) { const b = $('#meta'); if (b) renderMeta(b); renderBand(); } // 알림 조회까지 부르는 renderHead 는 쓰지 않는다
  }
  const pendingTimer = setInterval(() => { autoApplyPending(); ageTick(); }, 1000);
  const onDocKey = e => {
    if (e.altKey && e.code === 'Backquote') { e.preventDefault(); e.stopPropagation(); if (!S.open) open(); else closeAsk(); return; }
    if (S.open) handleKey(e);
  };
  document.addEventListener('keydown', onDocKey, true);
  // 창 크기를 끄는 동안 쏟아지는 resize 를 한 화면 그리기에 한 번으로 줄인다.
  let lookRaf = 0;
  const onResize = () => { if (lookRaf) return; lookRaf = requestAnimationFrame(() => { lookRaf = 0; applyLook(); if (S.open) renderBand(); keepPaneContext(); if (typeof homeRailFit === 'function') homeRailFit($('#hmRailBox')); }); };
  window.addEventListener('resize', onResize);
  // 할 일 밖의 목록(결재·메일·알림·검색 결과 등): J/K는 다음·이전 줄로 초점을 옮기고, 줄에 초점이 있을 때는 방향키도 같다. 열기는 Enter(줄의 기본 동작).
  function listNav(c, e) {
    const dir = c === 'KeyJ' || c === 'ArrowDown' ? 1 : c === 'KeyK' || c === 'ArrowUp' ? -1 : 0;
    if (!dir) return false;
    const rows = [...root.querySelectorAll('main .row[tabindex="0"], main [role="listitem"][tabindex="0"]')].filter(r => r.getClientRects().length);
    const i = rows.indexOf(root.activeElement && root.activeElement.closest && root.activeElement.closest('.row, [role="listitem"]'));
    if (!rows.length || (i < 0 && c.startsWith('Arrow'))) return false;
    e.preventDefault();
    const n = rows[Math.max(0, Math.min(rows.length - 1, i < 0 ? 0 : i + dir))];
    n.focus({preventScroll: true}); n.scrollIntoView({block: 'nearest'});
    return true;
  }
  // G 다음 글자: 번호 없는 화면으로 바로 간다. G 를 누르면 고를 수 있는 글자를 잠깐 보인다(4초, 다른 글자·Esc·클릭이면 닫힌다).
  let goUntil = 0, goTimer = 0;
  function goClose() { goUntil = 0; clearTimeout(goTimer); $('#goHint')?.remove(); }
  const goPending = () => goUntil > 0;
  function goStart() {
    goClose(); closeOverlay();
    const rows = Object.entries(R.NAV_GO).filter(([, id]) => viewAvailable(id)).map(([code, id]) => { const v = VIEWS.find(x => x.id === id); return v ? `<button type="button" data-act="view" data-v="${esc(id)}"><kbd>${esc(code.slice(3))}</kbd><span>${esc(v.label)}</span></button>` : ''; }).join('');
    const box = document.createElement('div');
    box.id = 'goHint'; box.className = 'go-hint'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'G 다음에 누를 글자');
    box.innerHTML = `<b><kbd>G</kbd> 다음 글자를 누르세요</b><div>${rows}</div>`;
    box.addEventListener('click', () => setTimeout(goClose, 0));
    wcEl.append(box);
    goUntil = Date.now() + 4000; goTimer = setTimeout(goClose, 4000);
  }
  function goFinish(code) {
    const id = R.NAV_GO[code];
    goClose();
    if (!id || !viewAvailable(id)) return;
    if (typeof usageNote === 'function') usageNote('act', 'keyGo');
    go(id);
  }
  // 메뉴 숫자: 1~9는 왼쪽 메뉴에 보이는 순서(바꾼 순서·숨김 반영), 0은 즐겨찾기. 즐겨찾기 목록이 열려 있으면 1~9는 그 목록의 순서다.
  function menuDigit(n) {
    if (S.menuOpen === 'fav') {
      const f = n && favList()[n - 1];
      if (!n || f) closeOverlay();
      if (f) favGo(f.id);
      return;
    }
    if (!n) { if (typeof favList === 'function') HOME_ACTS.favMenu([...root.querySelectorAll('header .fav-hb, #nav .fav-star')].find(x => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden')); return; }
    const id = R.navMenuModel(S.settings).ids[n - 1];
    if (!id) return;
    if (typeof usageNote === 'function') usageNote('act', 'keyNum');
    go(id);
  }
  function handleKey(e) {
    const t = e.composedPath()[0] || {};
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName || '') || t.isContentEditable;
    // A dialog above result review must receive its own Escape before the global overlay handler.
    if (e.key === 'Escape' && $('#overlay .rpt-review')) { const top = t.closest?.('[role="dialog"], dialog[open]'); if (top && !top.classList.contains('rpt-review') && !(typeof dpIsOpen === 'function' && dpIsOpen())) return; }
    e.stopPropagation(); // keep groupware shortcuts from firing behind the work center
    if (e.isComposing || e.keyCode === 229) return;
    const going = typeof goPending === 'function' && goPending(); // G 를 누르고 다음 글자를 기다리는 중
    if (going && e.key === 'Escape') { e.preventDefault(); goClose(); return; }
    if (going && (typing || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab' || e.key === 'Enter')) goClose();
    if (typeof dpIsOpen === 'function' && dpIsOpen()) { dpKey(e); return; } // 날짜 달력이 열려 있으면 달력이 키를 먼저 받는다(57번 조각)
    if (typeof homeEditKey === 'function' && homeEditKey(e)) return; // 홈 화면 배치 편집 중의 방향키·Esc
    if (e.key === 'Tab') {
      const dialog = $('#overlay .modal .dlg, #overlay .menu') || $('#pane:not([hidden]):not([inert])');
      if (dialog) {
        const candidates = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], iframe, summary, [tabindex]:not([tabindex="-1"])')].filter(x => x.getClientRects().length && !(x.closest('details:not([open])') && !(x.tagName === 'SUMMARY' && x.parentElement.tagName === 'DETAILS' && x.closest('details:not([open])') === x.parentElement))); // 접힌 details 안쪽은 초점을 받지 못하므로 뺀다(업데이트 내역에서 Tab이 창 밖으로 나가던 문제)
        // 라디오 그룹은 브라우저에서 선택된 항목 하나만 Tab 순서에 들어간다.
        const els = candidates.filter(x => x.type !== 'radio' || !x.name || x === (candidates.find(y => y.type === 'radio' && y.name === x.name && y.form === x.form && y.checked) || candidates.find(y => y.type === 'radio' && y.name === x.name && y.form === x.form)));
        if (els.length) { const i = els.indexOf(root.activeElement); if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === els.length - 1)) { e.preventDefault(); els[e.shiftKey ? els.length - 1 : 0].focus(); } }
      }
    }
    if (S.menuOpen === 'bell' && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
      const items = [...root.querySelectorAll('#overlay .ntf-pop .ntf-pi')];
      if (items.length) { e.preventDefault(); const i = items.indexOf(root.activeElement); const n = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : i < 0 ? (e.key === 'ArrowDown' ? 0 : items.length - 1) : Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))); items[n].focus(); return; }
    }
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) && t.getAttribute && t.getAttribute('role') === 'tab' && t.closest && t.closest('[data-pubtabs]')) { // v1.179 공개 자료 탭: 좌우 방향키로 옮기며 바로 고른다
      const tabs = [...t.closest('[data-pubtabs]').querySelectorAll('[role=tab]')], i = tabs.indexOf(t), n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : Math.max(0, Math.min(tabs.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1)));
      e.preventDefault(); if (tabs[n]) { tabs[n].click(); } return;
    }
    if (S.menuOpen === 'acct' && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { // v1.177 내 카드: 위아래는 줄 단위(고르는 칸 묶음은 한 곳으로 센다), 좌우는 고르는 칸 안에서 옮기며 바로 고른다
      const pop = $('#overlay .acct-pop'), cur = root.activeElement;
      if (pop && cur && pop.contains(cur)) {
        const grp = cur.closest('.acct-seg');
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          if (grp) { e.preventDefault(); const bs = [...grp.querySelectorAll('.acct-opt')], n = bs.indexOf(cur) + (e.key === 'ArrowRight' ? 1 : -1); if (bs[n]) { bs[n].focus(); bs[n].click(); } }
          return;
        }
        const stops = [...pop.querySelectorAll('button:not([disabled])')].filter(b => !b.closest('.acct-seg') || b.getAttribute('aria-pressed') === 'true');
        const at = stops.indexOf(grp ? grp.querySelector('[aria-pressed="true"]') : cur), last = stops.length - 1;
        if (stops.length) { e.preventDefault(); stops[e.key === 'Home' ? 0 : e.key === 'End' ? last : at < 0 ? 0 : (at + (e.key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length].focus(); return; }
      }
    }
    if ((S.menuOpen === 'new' || S.menuOpen === 'fav') && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) { // 빠른 작업 메뉴: 방향키로 항목 이동(가장자리에서 처음↔끝으로 돈다)
      const items = [...root.querySelectorAll('#overlay .menu [role=menuitem]')].filter(x => x.getClientRects().length);
      if (items.length) { e.preventDefault(); const i = items.indexOf(root.activeElement), last = items.length - 1; items[e.key === 'Home' ? 0 : e.key === 'End' ? last : i < 0 ? (e.key === 'ArrowDown' ? 0 : last) : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); return; }
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); if (typeof usageNote === 'function') usageNote('act', 'keyPal'); if (typeof srchFocus !== 'function' || !srchFocus()) openPalette(''); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !typing) { e.preventDefault(); undo(); return; }
    if (t.id === 'gsearch' && typeof srchKey === 'function' && srchKey(e, t)) return;
    if (!typing && !S.paletteOpen && !S.helpOpen && !S.menuOpen && typeof homeKey === 'function' && homeKey(e, t)) return; // 홈의 시각 눈금·날씨·막대
    if (typeof navKey === 'function' && navKey(e, t)) return; // 왼쪽 메뉴: ↑↓ 이동, →로 결재·메일 하위 메뉴
    if (t.id === 'tdeSubEdit' && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); HOME_ACTS[e.key === 'Enter' ? 'tdSubEditSave' : 'tdSubEditCancel'](); return; }
    if (e.key === 'Escape') {
      if (AUTO.running && $('#recplay')) { e.preventDefault(); recAbort(); toast('재생 중지를 요청했습니다.'); return; }
      if (S.paletteOpen || S.helpOpen || S.menuOpen) { if (typeof overlayEscAsk === 'function' && overlayEscAsk()) { e.preventDefault(); return; } closeOverlay(); return; } // 적던 내용이 있으면 바깥을 눌렀을 때처럼 먼저 묻는다
      if (typing) { t.blur(); return; }
      if (typeof favBoxHide === 'function' && favBoxHide(true)) { e.preventDefault(); return; } // 비서 안에서 연 즐겨찾기
      if (S.pane.previewBack) { e.preventDefault(); returnFromOriginalScreen(); return; }
      if (S.focus) { stopFocus(); return; }
      if (S.pane.url) { e.preventDefault(); returnFromOriginalScreen(); return; }
      if (S.sel) { S.sel = null; render(); return; }
      close(); return;
    }
    // 팔레트 키 처리는 진짜 명령 팔레트(#palq)가 열려 있을 때만. 다른 대화상자(AI·지급·기록기 등)도 paletteOpen을 쓰므로
    // 거기서 Enter를 누르면 팔레트 항목이 실행되던 문제를 막는다.
    if (S.paletteOpen && $('#palq')) { paletteKey(e); return; }
    if (!typing && typeof gridKeyNav === 'function' && gridKeyNav(e, t)) return; // 근태·일정 달력 날짜 칸 방향키
    if (!typing && (e.key === 'Enter' || e.key === ' ') && t.dataset && t.dataset.act && t.tagName !== 'BUTTON' && t.tagName !== 'A' || (!typing && (e.key === 'Enter' || e.key === ' ') && t.tagName === 'A' && !t.href)) { e.preventDefault(); t.click(); return; }
    if (typing && t.id === 'chInput') { chatKey(e, t); return; } // AI 채팅 입력창: Enter 전송, Shift+Enter 줄바꿈, 위 화살표로 직전 질문
    if (t.id === 'tdeBulk' && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && typeof HOME_ACTS.tdBulkSave === 'function') { e.preventDefault(); const go = $('#tdBulkGo'); if (go && !go.disabled) HOME_ACTS.tdBulkSave(go); return; }
    if (typing) {
      if (e.key !== 'Enter') return;
      if (t.id === 'notificationsQuery') { e.preventDefault(); notificationsSearch(); return; }
      if (t.id === 'urgentAdd') { e.preventDefault(); urgentWordAdd(); return; }
      if ((t.id === 'polAgeFrom' || t.id === 'polAgeTo') && typeof HOME_ACTS.polAgeApply === 'function') { e.preventDefault(); HOME_ACTS.polAgeApply(); return; } // 정책 동향 인구 연령 직접 지정: Enter로 적용
      if (t.classList && t.classList.contains('apf-in') && typeof apFGo === 'function') { e.preventDefault(); apFGo(); return; } // 결재 목록 상세검색 칸: Enter로 조회
      if (t.id === 'polPastQ' && e.key === 'Enter' && !e.isComposing && typeof HOME_ACTS.polPastFind === 'function') { e.preventDefault(); HOME_ACTS.polPastFind(t, '', e); return; } // 분석 모음의 지난 자료 찾기
      if (t.id === 'polCustom' && e.key === 'Enter' && typeof HOME_ACTS.polCustomApply === 'function') { e.preventDefault(); HOME_ACTS.polCustomApply(t, '', e); return; } // 정책 동향 직접 입력칸: Enter로 찾기
      if (t.id === 'peopleQuery') { e.preventDefault(); PEOPLE.query = t.value; peopleSearch(); return; }
      if (t.id === 'bq') { e.preventDefault(); S.budget.q = t.value; budgetQuery(); return; }
      if (t.id === 'ledgerQuery') { e.preventDefault(); S.budget.ledgerQuery = t.value; S.budget.ledgerPage = 1; renderMain(); return; }
      if (t.id === 'cmdPrompt') { e.preventDefault(); executeCommandWorkflow(t.value); return; }
      if (t.id === 'aiQ') { e.preventDefault(); aiAsk(); return; }
      if (/^(tdQuick|tdeSub|tdeLinkQ)$/.test(t.id || '') && typeof todoEnter === 'function') { e.preventDefault(); todoEnter(t); return; }
      if (/^ask_\d+$/.test(t.id || '')) { e.preventDefault(); const nx = $('#ask_' + (Number(t.id.slice(4)) + 1)); if (nx) nx.focus(); else $('#askOk')?.click(); return; }
      if (t.id === 'evTitle' || t.id === 'evPlace') { e.preventDefault(); $('#askOk')?.click(); return; } // 새 일정 창(schedule/new-event.js)
      if (t.id === 'aiKey') { e.preventDefault(); aiSaveKey(); return; }
      if (/^fav(E?Url|E?Name|EMark)$/.test(t.id || '') && typeof favEnter === 'function') { e.preventDefault(); favEnter(t); return; } // 즐겨찾기 관리 창
      else if (t.id === 'sq') { e.preventDefault(); searchFromInputs(); }
      else if (t.id === 'mailq') runMailSearch(t.value.trim());
      else if (t.id === 'dfq') dfRun(t.value);
      else if (t.id === 'tdTitle') addTodoFromInput();
      else if (t.id === 'bAllFilter') { if (typeof bmFilterRows === 'function') bmFilterRows(t.value); }
      else if (t.id === 'bcode' || t.id === 'bfilter') { S.budget.mode = 'detail'; S.budget.project = $('#bcode').value.trim(); S.budget.filter = $('#bfilter').value.trim(); loadBudget(); }
      return;
    }
    if (!e.altKey && !e.ctrlKey && !e.metaKey && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) && t.getAttribute?.('role') === 'tab') {
      const group = t.closest('[role=tablist]');
      const tabs = group ? [...group.querySelectorAll('[role=tab]')].filter(x => !x.disabled && x.getClientRects().length) : [];
      const i = tabs.indexOf(t);
      if (i >= 0) {
        e.preventDefault();
        const next = tabs[e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        next.focus(); if (next !== t) next.click(); return;
      }
    }
    if (!typing && t.closest?.('#nav a[href], .fav-menu a[href], .vtabs a[href], [role=tab]') && (e.key === 'Enter' || e.key === ' ')) {
      if (e.key === ' ' && t.tagName === 'A') { e.preventDefault(); t.click(); }
      return;
    }
    if (S.paletteOpen || S.helpOpen || (!S.focus && (S.sel || S.pane.url))) return; // 대화상자와 상세 창 위에서는 전역 단축키를 쓰지 않는다
    const c = e.code;
    // 숫자 패드는 NumLock이 켜져 있을 때만, Alt 없이(Alt+숫자 패드는 특수 문자 입력이다).
    const num = /^Digit\d$/.test(c) || (!e.altKey && /^Numpad\d$/.test(c) && /^\d$/.test(e.key)) ? Number(c.slice(-1)) : -1;
    if (going && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== 'Tab' && e.key !== 'Enter' && e.key !== 'Shift') { e.preventDefault(); goFinish(c); return; }
    if (typeof favBoxOn === 'function' && favBoxOn() && num < 0 && !/^(KeyH|KeyD|KeyG|Slash|BracketLeft)$/.test(c)) return; // 덮인 화면의 목록을 보지 못한 채 처리하지 않게
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      if (c === 'KeyH') { e.preventDefault(); goHome(); return; }
      if (num >= 0) { e.preventDefault(); if (!e.repeat) menuDigit(num); return; }
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (S.settings.singleKeyShortcuts === false) return; // 글자·숫자·기호 하나로 되는 단축키는 설정에서 모두 끌 수 있다(Shift+D, ? 포함)
    if (c === 'KeyD' && e.shiftKey) { e.preventDefault(); toggleTheme(); toast(S.settings.theme === 'dark' ? '다크 모드' : '라이트 모드'); return; }
    if (c === 'Slash' && e.shiftKey) { toggleHelp(); return; }
    if (c === 'KeyG' && !e.shiftKey && !S.focus && !S.menuOpen) { e.preventDefault(); if (!e.repeat) goStart(); return; }
    if (c === 'Slash') { e.preventDefault(); const ci = S.view === 'home' && !(typeof favBoxOn === 'function' && favBoxOn()) && $('#chInput'); (ci || $('#gsearch')).focus(); return; }
    if (c === 'KeyH') { goHome(); return; }
    if (c === 'KeyR') { refresh(); return; }
    if (c === 'BracketLeft' && window.innerWidth > 900) { HOME_ACTS.navMini(null, 'key'); return; }
    if (c === 'KeyF') { startFocus(); return; }
    if (num >= 0) { e.preventDefault(); if (!e.repeat) menuDigit(num); return; }
    if (S.focus) { if (c === 'KeyN') focusNext(true); else if (c === 'KeyB') focusPrev(); return; }
    if (c === 'KeyN' && S.view === 'home' && !e.shiftKey && !S.menuOpen && typeof nameBlindToggle === 'function') { if (!e.repeat) nameBlindToggle(); return; } // 홈에서만: 이름 가리기·보이기(연속 처리 중의 N은 위에서 다음 건)
    if (S.view === 'today' && ['KeyJ', 'KeyK', 'ArrowDown', 'ArrowUp'].includes(c)) { e.preventDefault(); moveSel(c === 'KeyJ' || c === 'ArrowDown' ? 1 : -1); return; }
    if (S.view !== 'today') { listNav(c, e); return; }
    // 처리 키는 초점이 있는 그룹웨어 업무 줄에 한다(상세 창이 열려 있으면 위에서 이미 멈춘다).
    const row = root.activeElement?.closest?.('#qlist .row[data-k]');
    const x = row ? S.a?.actions.find(a => a.key === row.dataset.k) : selectedAction();
    if (!x) return;
    // 줄이 목록에서 빠지면 그 자리에 온 줄로 초점을 옮겨 이어서 누를 수 있게 한다.
    const lines = () => [...root.querySelectorAll('#qlist .row[data-k], #qlist .td-row')], at = row ? lines().indexOf(row) : -1;
    if (at >= 0 && /^Key[EXS]$/.test(c)) setTimeout(() => { const l = lines(), n = l[Math.min(at, l.length - 1)]; (n?.classList.contains('td-row') ? n.querySelector('.td-main') : n)?.focus({preventScroll: true}); }, 0);
    if (/^Key[EXST]$/.test(c) && typeof usageNote === 'function') usageNote('act', 'keyTodo');
    if (c === 'Enter') openItem(x);
    else if (c === 'KeyO') openWindow(x.url, x);
    else if (c === 'KeyE') { e.preventDefault(); markDoneKeys([x.key]); }
    else if (c === 'KeyX') hide([x.key]);
    else if (c === 'KeyS') snooze([x.key]);
    else if (c === 'KeyT') addTodo(x.title, x.deadline && x.deadline.date || '', x.kind, x.url, x.key);
  }
  root.addEventListener('keyup', e => e.stopPropagation());

