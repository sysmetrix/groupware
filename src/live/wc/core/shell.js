// GW 비서 · shell
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- shell ----------
  const BRAND_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(/*@WC_TEXT@*/`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#447f91"/><stop offset=".53" stop-color="#24596d"/><stop offset="1" stop-color="#173e54"/></linearGradient><linearGradient id="b" x1=".1" y1="0" x2=".9" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#ccdee3"/></linearGradient></defs><rect x="7" y="10" width="114" height="112" rx="29" fill="#102d40" opacity=".2"/><rect x="7" y="5" width="114" height="114" rx="29" fill="url(#a)"/><path d="M20 36C20 22 29 15 43 15h42c12 0 20 6 24 16-18-10-70-11-89 5Z" fill="#fff" opacity=".12"/><rect x="28" y="26" width="72" height="71" rx="13" fill="#12384a" opacity=".36"/><rect x="28" y="23" width="72" height="71" rx="13" fill="url(#b)"/><path d="M44 44h39M44 57h26" fill="none" stroke="#477482" stroke-width="7" stroke-linecap="round"/><circle cx="79" cy="75" r="18" fill="#d8ae66"/><circle cx="79" cy="72" r="18" fill="#e9c98c"/><path d="m71 72 6 6 11-13" fill="none" stroke="#234d5a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
  const brandImage = '<img src="' + BRAND_ICON + '" alt="" aria-hidden="true">';
  // A friendly assistant character, kept separate from the established in-app brand.
  const mascotImage = /*@WC_TEXT@*/`<svg viewBox="0 0 64 64" width="36" height="36" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="30" fill="#d9f1ed"/><path d="M20 26c0-11 5-17 12-17s12 6 12 17" fill="#255c70"/><rect x="15" y="21" width="34" height="28" rx="13" fill="#fff" stroke="#255c70" stroke-width="2.5"/><circle cx="26" cy="32" r="2.5" fill="#255c70"/><circle cx="38" cy="32" r="2.5" fill="#255c70"/><path d="M27 39q5 4 10 0" fill="none" stroke="#255c70" stroke-width="2.5" stroke-linecap="round"/><circle cx="20" cy="38" r="2.5" fill="#f5b9a8"/><circle cx="44" cy="38" r="2.5" fill="#f5b9a8"/><path d="M30 12h4M32 9v6" stroke="#f0bd68" stroke-width="2.5" stroke-linecap="round"/></svg>`;
  const host = document.createElement('div');
  host.id = 'bwyfgw-workcenter';
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:none';
  const root = host.attachShadow({mode: 'open'});
  const fab = document.createElement('div');
  fab.id = 'bwyfgw-wc-fab';
  fab.setAttribute('role', 'button'); fab.tabIndex = 0; fab.style.touchAction = 'none';
  fab.setAttribute('aria-label', 'GW 비서 열기');
  fab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  fab.title = 'GW 비서 열기 (Alt+G)';
  // Register in the document font set: the work center itself lives in Shadow DOM.
  // The official OFL 1.1 font is optional; blocked networks retain system-font fallback.
  try {
    if (typeof FontFace === 'function' && document.fonts && ![...document.fonts].some(f => f.family.replace(/["']/g, '') === 'Pretendard Variable')) {
      const face = new FontFace('Pretendard Variable', "url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2')", {style:'normal', weight:'45 920', display:'swap'});
      document.fonts.add(face); face.load().catch(() => { document.fonts.delete(face); });
    }
  } catch {}
  // 런처 스타일: 어두운 유리 질감의 상단 "아일랜드". 마우스를 올리면 오늘 요약이 펼쳐지고 커서를 따라 빛이 움직인다.
  function fabStyle() {
    if (document.getElementById('bwyfgw-wc-fab-style')) return;
    const st = document.createElement('style');
    st.id = 'bwyfgw-wc-fab-style';
    st.textContent = /*@WC_TEXT@*/`
#bwyfgw-wc-fab{position:fixed;right:22px;bottom:150px;z-index:2147483500;display:flex!important;align-items:center;gap:9px;height:38px;padding:0 9px 0 6px;border-radius:999px;cursor:pointer;user-select:none;color:#f1f7f9;
 font:600 14px/1 "Pretendard Variable","Pretendard","Malgun Gothic",system-ui,sans-serif;letter-spacing:-.01em;
 background:rgba(20,52,66,.95);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);
 box-shadow:0 0 0 1px rgba(255,255,255,.12) inset,0 1px 2px rgba(0,0,0,.18),0 8px 24px -10px rgba(15,35,45,.5);
 transition:box-shadow .25s,transform .2s,padding .25s;animation:bwFabIn .5s cubic-bezier(.2,.9,.3,1.2) both}
#bwyfgw-wc-fab[style*="display: none"]{display:none!important}
#bwyfgw-wc-fab::before{content:"";position:absolute;inset:0;border-radius:inherit;overflow:hidden;background:radial-gradient(120px 60px at var(--mx,50%) var(--my,0%),rgba(143,211,230,.28),transparent 70%);opacity:0;transition:opacity .25s;pointer-events:none}
#bwyfgw-wc-fab:hover::before{opacity:1}
#bwyfgw-wc-fab:hover{box-shadow:0 0 0 1px rgba(143,211,230,.55) inset,0 1px 2px rgba(0,0,0,.2),0 10px 28px -10px rgba(15,35,45,.6);padding-right:9px}
#bwyfgw-wc-fab:active{transform:scale(.97)}
#bwyfgw-wc-fab:focus-visible{outline:2px solid #8fd3e6;outline-offset:3px}
#bwyfgw-wc-fab .lg{width:36px;height:36px;border-radius:50%;flex:0 0 auto;display:grid;place-items:center;background:transparent;box-shadow:none;position:relative}
#bwyfgw-wc-fab .lg svg{width:36px;height:36px;display:block}
#bwyfgw-wc-fab .lg img{width:100%;height:100%;display:block;border-radius:6px}
#bwyfgw-wc-fab .t{position:relative;white-space:nowrap}
#bwyfgw-wc-fab .v{position:relative;white-space:nowrap;font-size:12px;font-weight:600;color:#b2d7e2;font-variant-numeric:tabular-nums}
#bwyfgw-wc-fab{overflow:visible}
#bwyfgw-wc-fab .sm{position:absolute;bottom:calc(100% + 8px);right:0;white-space:nowrap;color:#fff;font-weight:500;font-size:13px;background:rgba(16,42,54,.96);padding:7px 11px;border-radius:10px;box-shadow:0 8px 24px -8px rgba(0,0,0,.5),0 0 0 1px rgba(255,255,255,.12) inset;opacity:0;transform:translateY(4px);pointer-events:none;transition:opacity .2s,transform .2s}
#bwyfgw-wc-fab:hover .sm,#bwyfgw-wc-fab:focus-visible .sm{opacity:1;transform:none}
#bwyfgw-wc-fab.drag{cursor:grabbing;transition:none}#bwyfgw-wc-fab.drag .sm{display:none}
#bwyfgw-wc-fab .b{position:relative;min-width:20px;height:20px;padding:0 6px;border-radius:999px;display:inline-grid;place-items:center;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;background:#16667c;color:#fff}
#bwyfgw-wc-fab:hover:not([data-st="urgent"]) .b{display:none}
#bwyfgw-wc-fab[data-st="urgent"] .b{background:#ff4d5a;color:#fff;box-shadow:0 0 0 0 rgba(255,77,90,.6);animation:bwFabPulse 2s infinite}
#bwyfgw-wc-fab[data-st="ok"] .b{background:transparent;color:#4ade9f;min-width:auto;padding:0 2px;font-size:14px}
#bwyfgw-wc-fab kbd{position:relative;font:600 12px/1 system-ui,sans-serif;color:rgba(255,255,255,.82);border:1px solid rgba(255,255,255,.2);border-radius:5px;padding:3px 5px;background:rgba(255,255,255,.08);max-width:0;opacity:0;overflow:hidden;padding-left:0;padding-right:0;border-width:0;transition:max-width .3s,opacity .25s,padding .25s}
#bwyfgw-wc-fab:hover kbd{max-width:48px;opacity:1;padding:4px 5px;border-width:1px}
@keyframes bwFabPulse{0%{box-shadow:0 0 0 0 rgba(255,77,90,.55)}70%{box-shadow:0 0 0 8px rgba(255,77,90,0)}100%{box-shadow:0 0 0 0 rgba(255,77,90,0)}}
@keyframes bwFabIn{from{opacity:0;transform:translateY(12px) scale(.92)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#bwyfgw-wc-fab,#bwyfgw-wc-fab *{animation:none!important;transition:none!important}}
`;
    (document.head || document.documentElement).appendChild(st);
  }
  fabStyle();
  // 끌어서 옮기기: 다른 화면 요소와 겹치면 원하는 곳으로 옮긴다. 놓으면 가까운 좌우 끝에 붙고, 위치는 기억한다.
  try { const p = JSON.parse(LS.get('bwyfgw:fabpos') || 'null'); if (p && Number.isFinite(p.top)) { fab.style.top = Math.max(8, Math.min(p.top, innerHeight - 56)) + 'px'; fab.style.bottom = 'auto'; if (p.side === 'left') { fab.style.left = '22px'; fab.style.right = 'auto'; } } } catch {}
  let dragSt = null, wasDrag = false;
  fab.addEventListener('pointerdown', e => { if (e.button !== 0) return; const r = fab.getBoundingClientRect(); dragSt = {x: e.clientX, y: e.clientY, l: r.left, t: r.top, moved: false}; try { fab.setPointerCapture(e.pointerId); } catch {} });
  fab.addEventListener('pointermove', e => { if (!dragSt) return; const dx = e.clientX - dragSt.x, dy = e.clientY - dragSt.y; if (!dragSt.moved && Math.hypot(dx, dy) < 6) return; dragSt.moved = true; fab.classList.add('drag'); fab.style.left = Math.max(4, Math.min(innerWidth - fab.offsetWidth - 4, dragSt.l + dx)) + 'px'; fab.style.top = Math.max(4, Math.min(innerHeight - fab.offsetHeight - 4, dragSt.t + dy)) + 'px'; fab.style.right = 'auto'; fab.style.bottom = 'auto'; });
  const endDrag = () => { if (!dragSt) return; const m = dragSt.moved; dragSt = null; fab.classList.remove('drag'); if (!m) return; wasDrag = true; setTimeout(() => { wasDrag = false; }, 50); const r = fab.getBoundingClientRect(); const side = (r.left + r.width / 2) < innerWidth / 2 ? 'left' : 'right'; fab.style.transition = 'left .25s,right .25s'; if (side === 'left') { fab.style.left = '22px'; fab.style.right = 'auto'; } else { fab.style.left = 'auto'; fab.style.right = '22px'; } setTimeout(() => { fab.style.transition = ''; }, 300); try { LS.set('bwyfgw:fabpos', JSON.stringify({top: Math.round(r.top), side})); } catch {} };
  fab.addEventListener('pointerup', endDrag); fab.addEventListener('pointercancel', endDrag);
  fab.addEventListener('dblclick', e => { if (!e.altKey) return; e.stopPropagation(); try { LS.del('bwyfgw:fabpos'); } catch {} fab.style.top = ''; fab.style.left = ''; fab.style.right = ''; fab.style.bottom = ''; });
  window.addEventListener('resize', () => { const r = fab.getBoundingClientRect(); if (r.bottom > innerHeight - 4) fab.style.top = Math.max(4, innerHeight - r.height - 8) + 'px'; });
  fab.addEventListener('mousemove', e => { const r = fab.getBoundingClientRect(); fab.style.setProperty('--mx', (e.clientX - r.left) + 'px'); fab.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
  fab.innerHTML = '<span class="lg">' + mascotImage + '</span><span class="t">GW 비서</span>';
  // One-time bubble after closing: tells where the work center went.
  const tipBubble = document.createElement('div');
  tipBubble.style.cssText = 'position:fixed;right:22px;bottom:70px;z-index:2147483500;background:#202124;color:#fff;font:13px "Malgun Gothic",sans-serif;padding:9px 13px;border-radius:9px;box-shadow:0 4px 14px rgba(0,0,0,.3);display:none;max-width:280px;line-height:1.5';
  tipBubble.textContent = 'GW 비서는 화면 오른쪽 아래의 "GW 비서" 버튼(또는 Alt+G)으로 다시 엽니다.';
  let tipTimer = 0;
  fab.addEventListener('click', () => { if (wasDrag) return; open(); });
  document.body.append(host, fab, tipBubble);
  // 그룹웨어가 화면을 통째로 다시 그리면(로그인 직후, 세션 만료 뒤 등) 버튼과 스타일이 문서에서 떨어져 나가 버튼이 보이지 않게 된다.
  // 2초마다 붙어 있는지 보고, 떨어졌으면 다시 붙인다. 창 크기가 달라 화면 밖으로 나간 버튼도 안으로 들인다.
  function fabKeep() {
    if (!document.body) return;
    fabStyle();
    if (!host.isConnected) document.body.append(host);
    if (!fab.isConnected) document.body.append(fab);
    if (!tipBubble.isConnected) document.body.append(tipBubble);
    if (fab.style.display !== 'none') { const r = fab.getBoundingClientRect(); if (r.width && (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)) { fab.style.top = ''; fab.style.left = ''; fab.style.right = ''; fab.style.bottom = ''; } }
  }
  const fabKeepTimer = setInterval(fabKeep, 2000);
  // 그룹웨어 화면 아래쪽 선택 막대(삭제·결재상신 단추가 있는 OBT 서랍)와 겹치면 그동안만 위로 비켜 선다.
  // 2026-12-06 결의서입력에서 아래로 옮겨 둔 버튼이 [삭제] 단추를 가려 눌러도 반응이 없던 일을 고쳤다(v1.76).
  let fabLift = 0;
  setInterval(() => {
    if (fab.style.display === 'none' || dragSt) return;
    let top = Infinity;
    for (const el of document.querySelectorAll('[class*="OBTPageContainer_drawer__"]')) { const r = el.getBoundingClientRect(); if (r.height > 8 && r.top < innerHeight) top = Math.min(top, r.top); }
    const r = fab.getBoundingClientRect(), bottom = r.bottom + fabLift, lift = top < Infinity && bottom > top - 6 ? Math.round(bottom - top + 12) : 0;
    if (lift !== fabLift) { fabLift = lift; fab.style.translate = lift ? `0 -${lift}px` : ''; }
  }, 500);

  const WC_CSS = '/*@WC_CSS@*/';
  // One small line-icon set (stroke icons, 24px grid) so every screen uses the same visual language.
  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    car: '<path d="M5 17h14M5 17a2 2 0 1 1-4 0m22 0a2 2 0 1 1-4 0M3 17v-5l2-5h14l2 5v5"/><path d="M3 12h18"/>',
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    inbox: '<path d="M4 13h4l2 3h4l2-3h4"/><path d="M5 5h14l1 8v6H4v-6z"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.3-4.3"/>',
    board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="8" rx="1.5"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  gcal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4m-7 8 2 2 4-4"/>',
    wallet: '<path d="M4 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11"/><path d="M16 13h2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    report: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M9 8h3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5"/><path d="M12 17h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    down: '<path d="M12 4v12M6 11l6 6 6-6"/><path d="M5 20h14"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    play: '<path d="M7 5v14l11-7z"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
    clip: '<path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17.5a2 2 0 0 1-3-3L14.5 7"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    snooze: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    side: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9 4.5v15"/>',
    spark: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M19 15.5v4M17 17.5h4"/>',
  };
  // 설명 글줄 대신 ⓘ에 둔다: 마우스를 올리거나 키보드 초점을 주면 말풍선이 뜬다(CSS만으로 그린다). cls: 'l' 왼쪽 정렬, 'r' 오른쪽 정렬
  const tip = (text, cls = '') => `<span class="tip ${cls}" tabindex="0" role="note" aria-label="${esc(text)}" data-tip="${esc(text)}">i</span>`;
  const ic = (n, extra = '') => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${ICONS[n] || ''}</svg>`;
  root.innerHTML = `<style>${WC_CSS}</style><div class="wc nopane" id="wc" role="region" aria-label="GW 비서"><header role="banner">
<button class="skip-main" data-act="skipMain">본문으로 건너뛰기</button><button class="home" data-act="home" title="처음 화면(오늘 할 일)으로 · H" aria-label="GW 비서 처음 화면"><span class="logo">${brandImage}</span><span class="brand-name"><b>GW 비서</b><small id="orgName">부천여성청소년재단</small></span></button>
<button class="hb icon navtg" data-act="navMini" id="navTg" title="왼쪽 메뉴 접기·펴기" aria-label="왼쪽 메뉴 접기·펴기" aria-expanded="true" aria-controls="nav" aria-pressed="false">${ic('side')}</button>
<label class="srch" title="통합검색 또는 명령 (Ctrl+K)">${ic('search')}<input id="gsearch" placeholder="메일·문서·사람 검색 또는 명령" autocomplete="off" aria-label="통합검색"><kbd>Ctrl K</kbd></label>
<span class="sp"></span>${window.BWYFGW_DEMO ? '<span class="demo-pill" title="로그인 없이 살펴보는 화면입니다. 보이는 기관·사람·문서·금액은 모두 지어낸 것이며 그룹웨어에는 아무 요청도 보내지 않습니다.">둘러보기 · 지어낸 자료</span>' : ''}
<button class="stat" id="meta" data-act="refresh" title="지금 다시 읽기 (R)"></button>
<button class="hb" data-act="openCmd" title="AI 업무 지시창: 기안·회신·신청을 자연어로 맡기기 (질문은 홈의 비서에게 묻기)">${ic('spark')}AI 지시</button>
<button class="hb" data-act="menuNew" title="새 메일·새 기안·근태신청">${ic('plus')}새로 만들기</button>
<button class="hb icon" data-act="menuBell" id="bell" title="통합알림" aria-label="통합알림" aria-haspopup="dialog" aria-expanded="false">${ic('bell')}</button>
<button class="hb icon" data-act="menuView" title="더 보기: 화면 모드·글자 크기·사용법·작업 내역·업데이트 내역" aria-label="더 보기" aria-haspopup="menu">${ic('more')}</button>
<button class="hb back" data-act="close" aria-label="그룹웨어로 돌아가기" title="GW 비서를 접고 원래 그룹웨어 화면으로 (화면 오른쪽 아래 'GW 비서' 버튼이나 Alt+G로 다시 열기)">${ic('back')}그룹웨어로 돌아가기</button></header>
<div class="band" id="band" role="status" aria-live="polite"></div><div class="vh" id="srAnnounce" role="status" aria-live="polite"></div><nav id="nav" aria-label="GW 비서 메뉴"></nav><main id="main" tabindex="-1"></main><div class="split" id="split" role="separator" tabindex="0" aria-orientation="vertical" aria-label="화면 분할 너비 조절" aria-valuemin="360" aria-valuemax="1200" aria-valuenow="560" title="끌거나 좌우 방향키로 오른쪽 창 너비 조절"></div><aside id="pane" aria-label="선택한 항목"></aside><div id="overlay"></div><div id="dpLayer"></div></div>`;
  const $ = sel => root.querySelector(sel);
  const wcEl = $('#wc');
  // v1.78.1: 같은 내용이면 다시 그리지 않는다. 자동 새로고침·탭 복귀·창 크기 변경 때 화면 전체가 깜빡이던 것을 막는다. 새로 그렸으면 true.
  // 이 함수로 그린 영역을 다른 곳에서 innerHTML 로 직접 바꾸면 기억한 내용과 어긋나므로, 그런 영역은 이 함수만 쓴다.
  const htmlLast = new WeakMap();
  function htmlSet(el, html) {
    if (!el) return false;
    if (htmlLast.get(el) === html) return false;
    el.innerHTML = html; htmlLast.set(el, html);
    return true;
  }
  const attrSet = (el, k, v) => { if (el && el.getAttribute(k) !== v) el.setAttribute(k, v); };
  // 값이 바뀐 것만 고친다(창 크기를 끄는 동안 같은 값을 계속 다시 써서 화면이 움찔하지 않게).
  const applyLook = () => {
    if (wcEl.dataset.fs !== String(S.settings.fontSize)) wcEl.dataset.fs = S.settings.fontSize;
    wcEl.classList.toggle('dark', S.settings.theme === 'dark');
    wcEl.classList.toggle('navmini', !!S.settings.navMini);
    { const dn = S.settings.density === 'compact' ? 'c' : ''; if (wcEl.dataset.dn !== dn) wcEl.dataset.dn = dn; }
    { const nt = wcEl.querySelector('#navTg'); if (nt) { attrSet(nt, 'aria-pressed', String(!!S.settings.navMini)); attrSet(nt, 'aria-expanded', String(!S.settings.navMini && window.innerWidth > 640)); } }
    { const tb = wcEl.querySelector('#themeBtn'); if (tb) { htmlSet(tb, ic(S.settings.theme === 'dark' ? 'sun' : 'moon')); const tt = (S.settings.theme === 'dark' ? '라이트 모드로' : '다크 모드로') + ' 전환 (Shift+D)'; if (tb.title !== tt) tb.title = tt; } }
    const pw = Math.max(360, Math.min(window.innerWidth * 0.75, S.settings.paneWidth));
    if (wcEl.style.getPropertyValue('--paneW') !== `${pw}px`) wcEl.style.setProperty('--paneW', `${pw}px`);
    attrSet($('#split'), 'aria-valuenow', String(Math.round(pw)));
  };
  applyLook();

