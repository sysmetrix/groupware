// GW 비서 · lifecycle
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- lifecycle ----------
  let prevTitle = document.title;
  let brandFavicon = null;
  const showBrandFavicon = () => { if (brandFavicon) return; brandFavicon = document.createElement('link'); brandFavicon.rel = 'icon'; brandFavicon.type = 'image/png'; brandFavicon.href = BRAND_ICON; document.head.append(brandFavicon); };
  const hideBrandFavicon = () => { if (brandFavicon) brandFavicon.remove(); brandFavicon = null; };
  // Browser Back button: step back inside the work center (overlay → pane → selection → previous view → home → groupware).
  let backArmed = false;
  const viewHistory = [];
  const pushViewHistory = v => {
    if (!v || viewHistory[viewHistory.length - 1] === v) return;
    viewHistory.push(v);
    if (viewHistory.length > 50) viewHistory.shift();
  };
  // Query goes before the groupware hash, so its router and the original pane URLs stay untouched.
  const writeViewUrl = v => {
    if (!backArmed) return;
    const href = viewUrl(v);
    if (href !== location.href) { try { history.replaceState({...history.state, bwyfgwWc: 1}, '', href); } catch {} }
  };
  const armBack = () => { if (!backArmed) { try { history.pushState({...history.state, bwyfgwWc: 1}, '', viewUrl(S.view)); backArmed = true; } catch {} } };
  const onPop = () => {
    if (!backArmed || !S.open) return;
    backArmed = false;
    if (S.helpOpen || S.paletteOpen || S.menuOpen) { closeOverlay(); armBack(); return; }
    if (S.pane.previewBack || (!S.focus && S.pane.url)) { returnFromOriginalScreen(); armBack(); return; }
    if (S.focus || S.sel) { if (S.focus) stopFocus(); else { S.sel = null; render(); } armBack(); return; }
    while (viewHistory.length) {
      const prev = viewHistory.pop();
      if (prev && prev !== S.view && viewAvailable(prev)) {
        armBack();
        if (!go(prev, {fromBack: true})) viewHistory.push(prev);
        return;
      }
    }
    if (S.view !== 'home') { armBack(); go('home', {fromBack: true}); return; }
    if (S.pane.dirty && !leavePane()) { armBack(); return; }
    close();
  };
  window.addEventListener('popstate', onPop);
  let gwReturnField = null;
  function rememberGwField() {
    const el = document.activeElement;
    if (el === fab || quickPanel.contains(el)) return;
    gwReturnField = el?.matches('textarea, input:not([type=password]):not([type=hidden]), [contenteditable=true]') ? el : null;
  }
  function open(quickView) {
    if (!POLICY.enabled) { toast('관리자 설정으로 GW 비서가 꺼져 있습니다.' + (POLICY.message ? ' ' + POLICY.message : '')); return; }
    if (S.updReady && autoUpdateApply(true)) return;
    govPurge();
    tipBubble.style.display = 'none';
    rememberGwField();
    quickHide();
    // 첫 진입만 주소를 따른다. 닫을 때 history.back으로 되돌아간 주소는 진입 요청이 아니다.
    const target = !S.started && !S.open && linkedView();
    if (target && viewAvailable(target)) { S.view = target; if (target === 'mail') { S.mailFilter = 'unread'; S.mailFilterAuto = true; } if (typeof viewDefaults === 'function') viewDefaults(target); }
    if (!S.started) { S.started = true; const sv = !target && startViewPick(); if (sv) { S.view = sv; if (typeof viewDefaults === 'function') viewDefaults(sv); } }
    S.open = true; host.style.display = 'block'; fab.hidden = true; prevTitle = document.title;
    viewHistory.length = 0;
    armBack();
    showBrandFavicon();
    applyLook(); render();
    if (document.activeElement && document.activeElement !== document.body) { try { document.activeElement.blur(); } catch {} }
    if (!S.a || !S.lastRefresh || Date.now() - S.lastRefresh.getTime() > 60_000) refresh();
    if (typeof quickView === 'string' && VIEWS.some(v => v.id === quickView)) go(quickView);
    flowReload();
    const noticed = showNoticeIfNeeded();
    if (S.settings.verOf !== VERSION) { S.settings.verFrom = S.settings.verOf || (S.settings.seenVersion !== VERSION ? S.settings.seenVersion : '') || ''; S.settings.verOf = VERSION; S.settings.verAt = Date.now(); saveLocal(); renderHead(); renderNav(); if (S.settings.verFrom) toast(`GW 비서가 v${S.settings.verFrom} → v${VERSION} 으로 갱신되었습니다.`); }
    if (!noticed && S.settings.seenVersion !== VERSION) { const first = !S.settings.seenVersion; S.settings.seenVersion = VERSION; saveLocal(); if (!first) setTimeout(() => { if (S.open && !S.paletteOpen) openChangelog(); }, 1500); }
    checkUpdate(false).then(i => { renderHead(); renderNav(); if (i && i.latest && R.compareVersions(i.latest, VERSION) > 0) { if (S.settings.autoUpdate === false || window.BWYFGW_DEMO) { if (!S.updToast) { S.updToast = true; toast(`새 버전 v${i.latest} 이 있습니다. 왼쪽 아래 버전 표시를 누르면 바로 바꿀 수 있습니다.`); } } else autoUpdate().catch(() => {}); } }).catch(() => {});
  }
  function close() { viewHistory.length = 0; if (backArmed) { backArmed = false; try { history.back(); } catch {} } S.open = false; host.style.display = 'none'; fab.hidden = false;
    const field = gwReturnField;
    gwReturnField = null;
    if (field?.isConnected && field.getClientRects().length) field.focus({preventScroll: true});
    if (document.activeElement !== field || !field) fab.focus({preventScroll: true});
    if (!S.settings.fabTipShown || (S.settings.fabTipCount || 0) < 3) { S.settings.fabTipCount = (S.settings.fabTipCount || 0) + 1; S.settings.fabTipShown = true; saveLocal(); tipBubble.style.display = 'block'; clearTimeout(tipTimer); tipTimer = setTimeout(() => { tipBubble.style.display = 'none'; }, 6000); } document.title = prevTitle; hideBrandFavicon(); closeOverlay(); if (S.updReady) setTimeout(() => { if (!S.open) autoUpdateApply(); }, 400); }
  // 원본 카드의 클릭과 메모는 유지하고, 직접 만든 버튼에서만 전파를 막는다.
  function cleanDdayMemos() {
    for (const el of document.querySelectorAll('.dDayList .ddayBox.type-kiss dl > dd:last-child')) {
      const old = ddayTools.get(el);
      if (old) {
        if (old.live()) continue;
        old.bar.remove();
        ddayTools.delete(el);
      }
      const raw = el.textContent;
      if (el.childElementCount) continue;
      const {memo, meta, hasBlock, broken} = R.tdMetaParse(raw);
      if (broken) continue;
      // 연결 정보가 없는 카드는 글을 건드리지 않고 단추만 붙인다.
      const shown = hasBlock ? memo : raw;
      if (hasBlock) el.textContent = memo;
      if (!document.createElement) continue;
      // 제목 앞의 D-day 표시(span.dday)는 할 일 이름이 아니다. 글자 노드만 읽는다.
      const title = () => Array.from(el.parentElement.querySelector('dt')?.childNodes || []).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
      const name = title(), owner = currentKey, bar = document.createElement('span');
      const live = () => el.isConnected && bar.parentNode === el && (owner === 'default' || owner === currentKey) && title() === name && el.textContent === shown + bar.textContent;
      const button = (parent, label, run) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = label;
        b.style.cssText = 'margin-left:5px;color:#1756a0;text-decoration:underline;cursor:pointer;font-size:12px';
        b.onclick = e => { e.preventDefault(); e.stopPropagation(); if (live()) return run(b); };
        parent.append(b);
        return b;
      };
      // 저장된 임의 주소는 열지 않는다. 숫자 키와 동일한 현재 호스트 결재 주소만 허용한다.
      const docs = new Map();
      for (const l of Array.isArray(meta.ln) ? meta.ln : []) {
        const key = /^(?:u|sub):(\d+)$/.exec(l?.k)?.[1];
        const parsed = l?.u && typeof flowSource === 'function' ? flowSource(l.u, '', location.origin) : null;
        const id = l?.t === 'doc' && (key || parsed?.k?.match(/^u:(\d+)$/)?.[1]);
        if (!id) continue;
        const url = `${location.origin}/#/popup?MicroModuleCode=ea&diKeyCode=${id}&callComp=UCAP001`;
        if (!l.u || l.u === url || parsed?.k === `u:${id}`) docs.set(url, [l.no, l.ti].filter(s => typeof s === 'string' && s).join(' ') || `문서 ${id}`);
      }
      let list = bar;
      if (docs.size > 1) {
        list = document.createElement('div'); list.popover = 'auto';
        list.style.cssText = 'padding:10px;border:1px solid #ccd6e0;border-radius:8px;max-width:80vw';
        button(bar, `문서 ${docs.size}건`, () => list.togglePopover());
        bar.append(list);
      }
      for (const [url, label] of docs) {
        const b = button(list, list === bar ? '문서 보기' : label, () => {
          if (list !== bar) list.hidePopover();
          window.open(url, '_blank', 'noopener,noreferrer');
        });
        b.title = label;
        if (list !== bar) b.style.display = 'block';
      }
      if (name) button(bar, '비서 할 일', async () => {
        // 먼저 연다. 비서가 닫혀 있으면 안내 문구가 화면에 보이지 않아 눌러도 반응이 없는 것처럼 된다.
        open('mytodo');
        if (!S.open || S.view !== 'mytodo') return;
        if (!todoGwOk()) return toast('그룹웨어 연결을 확인해 주세요.');
        toast('카드의 할 일을 찾는 중입니다…');
        await todoLoad({force: true, sweep: false});
        if (!S.open || S.view !== 'mytodo' || TD.sel) return;
        const matches = !TD.err && !TD.cached && TD.complete ? (TD.list || []).filter(t => t.title === name && same(t.contents) === same(raw)) : [];
        if (matches.length !== 1 || !matches[0].id) return toast('같은 할 일을 하나로 확인하지 못했습니다. 목록에서 골라 주세요.');
        todoOpen(matches[0].id);
      });
      if (!bar.childElementCount) continue;
      bar.dataset.bwyfgwBar = '';
      bar.bwyfgwRaw = raw;
      el.append(bar);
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
    else if (['approval','mail','home'].includes(S.view) && now - S.lastRefresh?.getTime() > 15000) refresh({silent:true});
  }
  document.addEventListener('visibilitychange', flowReload);
  window.addEventListener('focus', flowReload);
  function destroy() { window.removeEventListener('focus', flowReload); document.removeEventListener('visibilitychange', flowReload); if (ddayObserver) ddayObserver.disconnect();
    // 새 판이 다시 붙일 수 있게 카드를 원래 글로 돌려 둔다.
    for (const bar of document.querySelectorAll?.('[data-bwyfgw-bar]') || []) if (bar.parentNode) bar.parentNode.textContent = bar.bwyfgwRaw; hideBrandFavicon(); if (typeof motionStop === 'function') motionStop(); clearInterval(timer); clearInterval(pendingTimer); clearInterval(fabKeepTimer); clearInterval(fabLiftTimer); window.removeEventListener('resize', onFabResize); updateStop(); clearInterval(chatDayTimer); clearInterval(autoTimer); clearTimeout(autoStartTimer); document.removeEventListener('keydown', onDocKey, true); window.removeEventListener('resize', onResize); window.removeEventListener('popstate', onPop); window.removeEventListener('storage', onStorage); quickHide(); quickPanel.remove(); host.remove(); fab.remove(); tipBubble.remove(); }

