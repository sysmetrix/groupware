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
  // 그룹웨어 홈은 ToDo 내용을 그대로 그린다. 편집 화면과 원본은 건드리지 않고 카드의 텍스트만 정리한다.
  function cleanDdayMemos() {
    for (const el of document.querySelectorAll('.dDayList .ddayBox.type-kiss dl > dd:last-child')) {
      if (el.childElementCount || !el.textContent.includes('⟦gwb:')) continue;
      const {memo, hasBlock, broken} = R.tdMetaParse(el.textContent);
      if (hasBlock && !broken) el.textContent = memo;
    }
  }
  // 늦게 도착한 목록과 React의 텍스트 교체도 표시 전에 처리한다.
  const ddayObserver = typeof MutationObserver === 'function' && typeof R.tdMetaParse === 'function' && new MutationObserver(records => {
    if (records.some(r => r.type === 'characterData' ? r.target.data.includes('⟦gwb:') :
      Array.from(r.addedNodes).some(n => n.textContent?.includes('⟦gwb:')))) cleanDdayMemos();
  });
  if (ddayObserver) {
    cleanDdayMemos();
    ddayObserver.observe(document.body, {subtree: true, childList: true, characterData: true});
  }

  function destroy() { if (ddayObserver) ddayObserver.disconnect(); hideBrandFavicon(); if (typeof motionStop === 'function') motionStop(); clearInterval(timer); clearInterval(pendingTimer); clearInterval(fabKeepTimer); clearInterval(fabLiftTimer); window.removeEventListener('resize', onFabResize); updateStop(); clearInterval(chatDayTimer); clearInterval(autoTimer); clearTimeout(autoStartTimer); document.removeEventListener('keydown', onDocKey, true); window.removeEventListener('resize', onResize); window.removeEventListener('popstate', onPop); window.removeEventListener('storage', onStorage); quickHide(); quickPanel.remove(); host.remove(); fab.remove(); tipBubble.remove(); }

