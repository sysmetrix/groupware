// GW 비서 · shell
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- shell ----------
  const BRAND_ICON = 'data:image/png;base64,/*@WC_CI@*/';
  const brandImage = '<img src="' + BRAND_ICON + '" alt="" aria-hidden="true" draggable="false">';
  const host = document.createElement('div');
  host.id = 'bwyfgw-workcenter';
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:none';
  const root = host.attachShadow({mode: 'open'});
  const fab = document.createElement('button');
  fab.id = 'bwyfgw-wc-fab';
  fab.type = 'button';
  fab.setAttribute('aria-label', 'GW 비서 열기');
  fab.setAttribute('aria-keyshortcuts', 'Alt+`');
  fab.setAttribute('aria-describedby', 'bwyfgw-wc-fab-summary');
  // v1.220 글꼴: 설정에서 고른 글꼴 하나만 받는다. 그룹웨어 문서의 글꼴 목록에 등록하고, 이름은 문서 전체의 --bwyfgw-font 로 알려
  // 비서(Shadow DOM)와 그룹웨어 위의 런처·빠른 이동이 함께 쓴다. 받는 동안과 막힌 때에는 그룹웨어가 이미 쓰는 NotoSans로 보인다.
  // KoPub은 프로그램에 넣어 배포하려면 한국출판인회의의 승인이 필요하므로 받지 않고 이 PC에 설치된 것만 쓴다(local).
  const FONTS = {
    noto: {family: 'Noto Sans KR', faces: ['400', '500', '700'].map(w => [w, `url('https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-kr@5.2.8/files/noto-sans-kr-korean-${w}-normal.woff2')`])},
    pretendard: {family: 'Pretendard Variable', faces: [['45 920', "url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2')"]]},
    kopub: {family: 'GW KoPub Dotum', faces: [['400', 'Medium'], ['700', 'Bold']].map(([w, n]) => [w, ['KoPubWorld돋움체 ' + n, 'KoPubWorldDotum' + n, 'KoPub돋움체 ' + n, 'KoPubDotum' + n].map(x => `local('${x}')`).join(',')])},
  };
  const fontMiss = new Set();
  function fontUse(id) {
    const key = Object.hasOwn(FONTS, id) ? id : 'noto', f = FONTS[key], css = document.documentElement && document.documentElement.style;
    const stack = `"${f.family}","NotoSans","Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif`;
    if (css && css.setProperty && css.getPropertyValue('--bwyfgw-font') !== stack) css.setProperty('--bwyfgw-font', stack);
    if (f.asked) return;
    f.asked = true;
    try {
      if (typeof FontFace !== 'function' || !document.fonts || [...document.fonts].some(x => x.family.replace(/["']/g, '') === f.family)) return;
      for (const [weight, src] of f.faces) {
        const face = new FontFace(f.family, src, {style: 'normal', weight, display: 'swap'});
        document.fonts.add(face);
        face.load().catch(() => { document.fonts.delete(face); fontMiss.add(key); fontNotePaint(); });
      }
    } catch {}
  }
  // 설정의 글꼴 항목 아래 안내: 고른 글꼴을 쓸 수 없을 때만 보인다.
  const fontNote = () => !fontMiss.has(S.settings.font) ? '' : S.settings.font === 'kopub'
    ? '이 PC에 KoPub 돋움체가 없어 다른 글꼴로 보입니다. <a href="https://www.kopus.org/biz-electronic-font2" target="_blank" rel="noopener">한국출판인회의에서 내려받아</a> 설치한 뒤 그룹웨어를 새로고침하세요.'
    : '글꼴 파일을 받지 못해 다른 글꼴로 보입니다. 인터넷 연결을 확인하고 그룹웨어를 새로고침하세요.';
  function fontNotePaint() { const n = $('#fontNote'); if (n) htmlSet(n, fontNote()); }
  // 런처는 그룹웨어 문서에 있으므로 비서의 Shadow DOM과 별도로 꾸민다.
  function fabStyle() {
    const old = document.getElementById('bwyfgw-wc-fab-style');
    const css = /*@WC_TEXT@*/`
#bwyfgw-wc-fab{position:fixed;right:22px;bottom:150px;z-index:2147483500;display:flex;align-items:center;gap:8px;box-sizing:border-box;min-height:46px;max-width:calc(100vw - 44px);padding:4px 9px 4px 5px;border:1px solid #ffffff36;border-radius:999px;cursor:pointer;user-select:none;touch-action:none;color:#fff;background:#17344a;font:700 14px/1.15 var(--bwyfgw-font,"Noto Sans KR","NotoSans","Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif);box-shadow:0 4px 14px #102d4059;transition:background .15s,box-shadow .15s}
#bwyfgw-wc-fab[hidden]{display:none}
#bwyfgw-wc-fab:hover{background:#21465d;box-shadow:0 6px 18px #102d4073}
#bwyfgw-wc-fab:active{background:#0e273a}
#bwyfgw-wc-fab:focus-visible{outline:3px solid #ffce35;outline-offset:2px;box-shadow:0 0 0 3px #17344a}
#bwyfgw-wc-fab .lg{width:34px;height:34px;display:grid;place-items:center;flex:none;border-radius:50%;background:#fff}
#bwyfgw-wc-fab[data-st="unknown"] .b{background:#ffefc3;color:#553800}
#bwyfgw-wc-fab .lg img{display:block;width:30px;height:30px;object-fit:contain}
#bwyfgw-wc-fab .t{display:grid;gap:2px;text-align:left;white-space:nowrap}
#bwyfgw-wc-fab .v{font-size:12px;font-weight:600;color:#d1e7ed;font-variant-numeric:tabular-nums}
#bwyfgw-wc-fab .b{min-width:22px;height:22px;box-sizing:border-box;display:grid;place-items:center;padding:0 5px;border-radius:999px;background:#d9f1ed;color:#0d463a;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
#bwyfgw-wc-fab[data-st="urgent"] .b{background:#ffdfda;color:#871e22}
#bwyfgw-wc-fab[data-st="ok"] .b{background:#ddf6e2;color:#14542d}
#bwyfgw-wc-fab .sm{position:absolute;clip-path:inset(50%);bottom:calc(100% + 8px);right:0;width:max-content;max-width:min(260px,calc(100vw - 44px));box-sizing:border-box;padding:8px 11px;border-radius:12px;background:#17344a;color:#fff;box-shadow:0 4px 14px #102d4059;font-size:12px;font-weight:600;line-height:1.4;text-align:left;pointer-events:none}
#bwyfgw-wc-fab[data-side="left"] .sm{left:0;right:auto}
#bwyfgw-wc-fab[data-tip="below"] .sm{top:calc(100% + 8px);bottom:auto}
#bwyfgw-wc-fab .sm small{display:block;color:#d1e7ed;font-size:12px;font-weight:500}
#bwyfgw-wc-fab:not(.drag):is(:hover,:focus-visible) .sm{clip-path:none}
#bwyfgw-wc-fab[aria-expanded=true] .sm{clip-path:inset(50%)}
#bwyfgw-quick:not([hidden]){position:fixed;z-index:2147483501;box-sizing:border-box;width:min(272px,calc(100vw - 16px));padding:10px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;overflow:auto;background:#17344a;color:white;border-radius:12px;box-shadow:0 4px 18px #102d4059;font:600 13px/1.45 var(--bwyfgw-font,"Noto Sans KR","NotoSans","Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif)}
#bwyfgw-quick[hidden]{display:none}
#bwyfgw-quick strong{grid-column:1/-1;color:#fff;padding:0 3px 4px;font:inherit}
#bwyfgw-quick .quick-label{grid-column:1/-1;color:#d1e7ed;padding:4px 3px 0;font-size:12px}
#bwyfgw-quick [role=status]{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#bwyfgw-quick button{border:0;border-radius:8px;background:#294c63;color:white;cursor:pointer;font:inherit;min-height:36px;padding:4px}
#bwyfgw-quick button.quick-wide{grid-column:1/-1;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
#bwyfgw-quick button:is(:hover,:focus-visible){background:#d9f1ed;color:#0d463a;outline-offset:-2px}
[data-bwyfgw-bar]{display:flex;flex-wrap:wrap;gap:4px;margin:7px 0 3px}
[data-bwyfgw-bar] button{appearance:none;box-sizing:border-box;margin:0;border:0;font-family:inherit;font-size:12px;font-weight:600;line-height:1.4;letter-spacing:0;text-align:left;cursor:pointer;transition:background .15s}
[data-bwyfgw-bar]>button{display:inline-flex;align-items:center;gap:4px;max-width:100%;height:24px;padding:0 8px 0 6px;border-radius:8px;background:#e1f0f3;color:#111b20;white-space:nowrap}
[data-bwyfgw-bar]>button>svg{color:#16667c}
[data-bwyfgw-bar]>button:is(:hover,[aria-expanded=true]){background:#c9e4ea}
[data-bwyfgw-bar]>button:has(img){background:#edf1f2;color:#111b20}
[data-bwyfgw-bar]>button:has(img):hover{background:#dde4e7}
[data-bwyfgw-bar] button:focus-visible{outline:2px solid #16667c;outline-offset:1px}
[data-bwyfgw-bar] button>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
[data-bwyfgw-bar] svg{flex:none;width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
[data-bwyfgw-bar] img{flex:none;width:14px;height:14px;object-fit:contain}
[data-bwyfgw-bar]>[popover]{position:fixed;inset:auto;margin:0;box-sizing:border-box;width:min(340px,calc(100vw - 16px));padding:6px;overflow:auto;border:1px solid #cbd4d8;border-radius:12px;background:#fff;color:#111b20;box-shadow:0 8px 24px #102d4033}
[data-bwyfgw-bar]>[popover]>button{display:flex;align-items:flex-start;gap:8px;width:100%;padding:8px;border-radius:8px;background:none;color:#111b20;font-weight:500}
[data-bwyfgw-bar]>[popover]>button:hover{background:#eaf4f6}
[data-bwyfgw-bar]>[popover]>button>span{flex:1}
[data-bwyfgw-bar]>[popover] svg{margin-top:1px;color:#4d5960}
[data-bwyfgw-bar]>[popover] :is(b,i,em){font-style:normal;font-weight:600}
[data-bwyfgw-bar]>[popover] i{color:#4d5960;font-weight:500}
[data-bwyfgw-bar]>[popover] small{display:block;margin-top:1px;color:#3c494f;font-size:12px;word-break:keep-all;overflow-wrap:anywhere}
[data-bwyfgw-bar]>[popover] em{flex:none;color:#111b20}
@media(prefers-reduced-motion:reduce){[data-bwyfgw-bar] button{transition:none}}
@media(forced-colors:active){[data-bwyfgw-bar] button{border:1px solid ButtonText}}
#bwyfgw-wc-fab.drag{cursor:grabbing;transition:none}
@media(max-width:480px){#bwyfgw-wc-fab{gap:5px;padding-right:7px}#bwyfgw-wc-fab .lg{width:32px;height:32px}#bwyfgw-wc-fab .lg img{width:28px;height:28px}}
@media(prefers-reduced-motion:reduce){#bwyfgw-wc-fab{transition:none!important}}
@media(forced-colors:active){#bwyfgw-wc-fab{border-color:ButtonText}#bwyfgw-wc-fab:focus-visible{outline-color:Highlight}}
`;
    // 2초마다 불리므로 내용이 같으면 그대로 둔다(지우고 다시 넣으면 화면이 깜빡인다). 이전 버전 탭에서 갱신할 때는 내용이 달라 새 스타일로 바뀐다.
    // 내용을 먼저 비교해 같으면 <style> 요소를 만들거나 글자를 다시 넣지 않는다.
    if (old && old.textContent === css) return;
    const st = document.createElement('style');
    st.id = 'bwyfgw-wc-fab-style';
    st.textContent = css;
    old?.remove();
    (document.head || document.documentElement).appendChild(st);
  }
  fabStyle();
  // 끌어서 옮기기: 다른 화면 요소와 겹치면 원하는 곳으로 옮긴다. 놓으면 가까운 좌우 끝에 붙고, 위치는 기억한다.
  function fabDock(side, top) {
    fab.dataset.side = side;
    fab.style.left = side === 'left' ? '22px' : '';
    fab.style.right = side === 'left' ? 'auto' : '';
    fab.style.top = Number.isFinite(top) ? Math.max(4, Math.min(top, innerHeight - 54)) + 'px' : '';
    fab.style.bottom = Number.isFinite(top) ? 'auto' : '';
    if (fab.style.scale) fab.style.transformOrigin = side + ' bottom'; // 휴대폰에서 키운 단추(phoneFab)는 붙은 쪽을 기준으로 커진다
    fabTipPosition();
  }
  function fabTipPosition() { fab.dataset.tip = fab.getBoundingClientRect().top < 88 ? 'below' : 'above'; }
  try { const p = JSON.parse(LS.get('bwyfgw:fabpos') || 'null'); fabDock(p?.side === 'left' ? 'left' : 'right', p?.top); } catch { fabDock('right'); }
  let dragSt = null, wasDrag = false;
  fab.addEventListener('pointerdown', e => { if (e.button !== 0 || !e.isPrimary) return; const r = fab.getBoundingClientRect(); dragSt = {id: e.pointerId, x: e.clientX, y: e.clientY, l: r.left, t: r.top, moved: false}; try { fab.setPointerCapture(e.pointerId); } catch {} });
  fab.addEventListener('pointermove', e => { if (dragSt?.id !== e.pointerId) return; const dx = e.clientX - dragSt.x, dy = e.clientY - dragSt.y; if (!dragSt.moved && Math.hypot(dx, dy) < 6) return; dragSt.moved = true; fabLift = 0; fab.style.translate = ''; fab.classList.add('drag'); fab.style.left = Math.max(4, Math.min(innerWidth - fab.offsetWidth - 4, dragSt.l + dx)) + 'px'; fab.style.top = Math.max(4, Math.min(innerHeight - fab.offsetHeight - 4, dragSt.t + dy)) + 'px'; fab.style.right = 'auto'; fab.style.bottom = 'auto'; });
  const endDrag = e => { if (dragSt?.id !== e.pointerId) return; const m = dragSt.moved; dragSt = null; fab.classList.remove('drag'); if (!m) return; wasDrag = true; setTimeout(() => { wasDrag = false; }, 50); const r = fab.getBoundingClientRect(); const side = r.left + r.width / 2 < innerWidth / 2 ? 'left' : 'right'; const top = r.bottom - fab.offsetHeight; fabDock(side, top); try { LS.set('bwyfgw:fabpos', JSON.stringify({top: Math.round(top), side})); } catch {} };
  fab.addEventListener('pointerup', endDrag); fab.addEventListener('pointercancel', endDrag); fab.addEventListener('lostpointercapture', endDrag);
  fab.addEventListener('dblclick', e => { if (!e.altKey) return; try { LS.del('bwyfgw:fabpos'); } catch {} fabDock('right'); });
  const onFabResize = () => { quickHide(); if (fab.hidden && typeof phoneIs === 'function' && phoneIs()) return; /* 휴대폰에서 비서가 열려 폭이 바뀐 동안에는 숨은 단추의 자리를 옮기지 않는다 */ if (!dragSt && fab.style.top) fabDock(fab.dataset.side, parseFloat(fab.style.top)); else fabTipPosition(); };
  window.addEventListener('resize', onFabResize);
  fab.innerHTML = '<span class="lg">' + brandImage + '</span><span class="t">GW 비서<span class="v" title="설치된 버전">v' + esc(VERSION) + '</span></span><span class="b" aria-hidden="true">…</span><span class="sm" id="bwyfgw-wc-fab-summary"><span>처리할 일을 아직 불러오지 않았습니다</span><small>Alt+&#96; 로 열기 · ↓ 빠른 이동</small></span>';
  const fabBadge = fab.querySelector('.b'), fabSummary = fab.querySelector('.sm span');
  // One-time bubble after closing: tells where the work center went.
  const tipBubble = document.createElement('div');
  tipBubble.style.cssText = 'position:fixed;right:22px;bottom:70px;z-index:2147483500;background:#202124;color:#fff;font:13px var(--bwyfgw-font,"Noto Sans KR","NotoSans","Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif);padding:9px 13px;border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.3);display:none;max-width:280px;line-height:1.5';
  tipBubble.textContent = 'GW 비서는 화면 가장자리의 "GW 비서" 버튼(또는 Alt+`, 숫자 1 왼쪽 키)으로 다시 엽니다.';
  let tipTimer = 0;
  fab.addEventListener('click', e => {
    if (e.detail > 0 && (wasDrag || quickPress?.held)) { e.preventDefault(); e.stopPropagation(); return; }
    if (!e.altKey) open();
  });
  const quickPanel = document.createElement('div');
  quickPanel.id = 'bwyfgw-quick';
  quickPanel.hidden = true;
  quickPanel.setAttribute('role', 'group');
  quickPanel.setAttribute('aria-label', '비서 빠른 이동');
  fab.setAttribute('aria-controls', quickPanel.id);
  fab.setAttribute('aria-expanded', 'false');
  const quickTitle = document.createElement('strong'), quickLive = document.createElement('span');
  quickLive.setAttribute('role', 'status');
  quickPanel.append(quickTitle, quickLive);
  let quickTimer, quickPressTimer, quickPress, quickRefreshTimer;
  function quickOutside(e) { if (!fab.contains(e.target) && !quickPanel.contains(e.target)) quickHide(); }
  function quickHide() {
    clearTimeout(quickTimer);
    clearTimeout(quickPressTimer);
    clearTimeout(quickRefreshTimer);
    document.removeEventListener('pointerdown', quickOutside, true);
    if (quickPanel.contains(document.activeElement) && !fab.hidden) fab.focus({preventScroll:true});
    quickPanel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
  }
  function quickShow(edit = false, fromPress = false) {
    clearTimeout(quickTimer);
    if (fab.hidden || (dragSt && !fromPress) || S.open || !POLICY.enabled) return;
    const r = fab.getBoundingClientRect(), above = r.top > innerHeight - r.bottom;
    quickPanel.hidden = false;
    quickFill(edit);
    document.addEventListener('pointerdown', quickOutside, true);
    fab.setAttribute('aria-expanded', 'true');
    const css = quickPanel.style;
    css.maxHeight = Math.max(40, (above ? r.top : innerHeight - r.bottom) - 14) + 'px';
    css.left = Math.max(8, Math.min(innerWidth - quickPanel.offsetWidth - 8, fab.dataset.side === 'left' ? r.left : r.right - quickPanel.offsetWidth)) + 'px';
    css.top = (above ? r.top - quickPanel.offsetHeight - 6 : r.bottom + 6) + 'px';
    quickPanel.scrollTop = 0;
  }
  const flowViews = {today:'할 일', calendar:'일정·예약', attendance:'근태·연차', budget:'예산 집행', approval:'결재·메일', search:'통합검색', mail:'메일', docs:'문서 찾기', resource:'자원 예약', report:'보고', policy:'정책 동향'};
  const flowAccount = owner => owner !== 'default' && owner === currentKey && owner === getUserKey();
  let flowRuns = new Map(), flowOwner = '';
  function flowRecentKey(key, label) {
    if (typeof key !== 'string' || !key || key.trim() !== key) return null;
    const todo = /^todo:([\w-]+)$/.exec(key);
    if (todo && todo[1] !== 'new') return {type:'todo', id:todo[1]};
    const budget = /^budget:([^:\s]+):([^\r\n]*?)(?:#(\d{4}))?$/.exec(key);
    if (budget) return {type:'budget', project:budget[1], filter:budget[2], year:Number(budget[3] || 0)};
    if (!/^(todo|budget):/.test(key) && typeof flowSource === 'function' && flowSource(key, label, location.origin)?.t === 'doc') return {type:'doc'};
    return null;
  }
  function flowRecentClean(list, now = Date.now()) {
    if (!Array.isArray(list)) return [];
    const items = list.filter(x => x && typeof x.label === 'string' && x.label.trim() &&
      Number.isFinite(x.at) && x.at > 0 && x.at <= now && now - x.at <= 7 * 864e5 && flowRecentKey(x.key, x.label));
    const seen = new Set();
    return items.sort((a,b) => b.at - a.at).filter(x => !seen.has(x.key) && seen.add(x.key)).slice(0,5).map(({key,label,at}) => ({key,label,at}));
  }
  function flowRemember(key, label, run) {
    const owner = currentKey, at = Date.now();
    if (!flowAccount(owner) || !flowRecentClean([{key,label,at}], at).length) return;
    const saved = store.get('flowRecent', []);
    const items = flowRecentClean([{key,label,at}, ...(Array.isArray(saved) ? saved : [])], at);
    store.set('flowRecent', items);
    if (flowOwner !== owner) flowRuns.clear();
    flowOwner = owner;
    if (typeof run === 'function') flowRuns.set(key, run);
    flowRuns = new Map(items.filter(x => flowRuns.has(x.key)).map(x => [x.key, flowRuns.get(x.key)]));
  }
  function flowRecentAction({key,label}, owner) {
    const target = flowRecentKey(key, label);
    if (!target || !flowAccount(owner)) return null;
    if (target.type === 'todo') {
      const {id} = target, t = typeof todoFind === 'function' ? todoFind(id) : null;
      if (t?.done || (!t && Array.isArray(TD.list) && TD.complete && !TD.cached && !TD.err)) return null;
      return {label:t?.title || label, run:async () => {
        if (!flowAccount(owner)) return;
        open('today');
        if (!S.open) return;
        if (typeof todoLoad === 'function') await todoLoad({sweep:false});
        if (!flowAccount(owner) || !S.open || S.view !== 'today') return;
        const found = typeof todoFind === 'function' ? todoFind(id) : null;
        if (found && !found.done && typeof todoOpen === 'function') todoOpen(id);
        else if (typeof toast === 'function') toast('할 일을 찾지 못했습니다.');
      }};
    }
    return {label, run:() => {
      if (!flowAccount(owner)) return;
      if (flowOwner === owner && flowRuns.has(key)) { flowRuns.get(key)(); return; }
      if (target.type === 'doc') {
        open('approval');
        if (S.open && typeof openUrl === 'function') openUrl(key, {title:label});
      } else if (typeof budgetRecall === 'function') budgetRecall(target.project, target.filter, target.year);
      else if (!target.year) {
        open('budget');
        if (S.open && S.view === 'budget' && typeof loadBudget === 'function') {
          S.budget.mode = 'detail'; S.budget.project = target.project; S.budget.filter = target.filter;
          loadBudget();
        }
      }
    }};
  }
  function flowRecentItems(owner) {
    if (!flowAccount(owner)) return [];
    return flowRecentClean(store.get('flowRecent', [])).map(item => flowRecentAction(item, owner)).filter(Boolean).slice(0,3);
  }
  function quickNext(rects, i, key) {
    if (key === 'Home') return 0;
    if (key === 'End') return rects.length - 1;
    if (key === 'ArrowLeft') return Math.max(0, i - 1);
    if (key === 'ArrowRight') return Math.min(rects.length - 1, i + 1);
    const up = key === 'ArrowUp', here = rects[i], center = r => (r.left + r.right) / 2;
    let next = up ? -1 : i, row = Infinity, col = Infinity;
    for (const [j,r] of rects.entries()) {
      const dy = up ? here.top - r.top : r.top - here.top, dx = Math.abs(center(r) - center(here));
      if (dy > 0 && (dy < row || (dy === row && dx < col))) { next = j; row = dy; col = dx; }
    }
    return next;
  }
  function quickRefreshPaint(ref, owner, liveKey, failed = false) {
    if (!quickPanel.contains(ref) || quickPanel.hidden) return;
    if (getUserKey() !== liveKey || (owner !== 'default' && currentKey !== owner)) { quickHide(); return; }
    const status = S.loading ? '조회 중' : failed || S.error ? '조회 실패' : !S.lastRefresh ? '조회 필요' : `${S.lastRefresh.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})} 조회${Date.now()-S.lastRefresh.getTime()>300000 ? ' · 갱신 필요' : ''}`;
    if (ref.textContent !== status + ' ↻') { ref.textContent = status + ' ↻'; quickLive.textContent = status; }
    clearTimeout(quickRefreshTimer);
    if (S.loading) quickRefreshTimer = setTimeout(() => quickRefreshPaint(ref, owner, liveKey), 250);
  }
  function quickFill(edit = false) {
    const owner = currentKey, liveKey = getUserKey(), saved = owner === liveKey ? store.get('flowPins', []) : [];
    const order = [...new Set([...(Array.isArray(saved) ? saved : []), ...Object.keys(flowViews)])].filter(id => typeof id === 'string' && Object.hasOwn(flowViews,id) && viewAvailable(id));
    const button = (label, run, wide = false, keep = edit) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      if (wide) { b.className = 'quick-wide'; b.title = label; }
      b.onclick = () => {
        // 새 탭 직후에는 로그인 정보가 늦게 적혀 'default'다. 여는 쪽에서 사용자 저장소로 바꾼다.
        if (owner !== 'default' && !flowAccount(owner)) { quickHide(); return; }
        if (!keep) quickHide();
        run();
      };
      quickPanel.append(b); return b;
    };
    const group = label => { const el = document.createElement('span'); el.className = 'quick-label'; el.textContent = label; quickPanel.append(el); };
    clearTimeout(quickRefreshTimer);
    quickLive.textContent = '';
    quickPanel.replaceChildren(quickTitle, quickLive);
    quickTitle.textContent = edit ? '누른 항목이 맨 앞으로 이동합니다. 앞 6개를 표시합니다.' : fabSummary.textContent;
    if (edit) {
      const editAgain = () => { quickShow(true); quickPanel.querySelector('button')?.focus(); };
      order.forEach((id,i) => button(`${i+1} ${flowViews[id]}`, () => {
        if (!store.set('flowPins', [id,...order.filter(x => x !== id)])) { quickTitle.textContent = '설정을 저장하지 못했습니다.'; return; }
        editAgain();
      }));
      button('초기화', () => {
        if (!store.set('flowPins', [])) { quickTitle.textContent = '설정을 저장하지 못했습니다.'; return; }
        editAgain();
      });
      button('완료', () => { quickShow(); quickPanel.querySelector('.quick-edit')?.focus(); }, true); return;
    }
    const actions = typeof flowSourceActions === 'function' ? flowSourceActions() : [];
    if (actions.length) { group('지금 화면'); for (const [label,run] of actions) button(label, run, true); }
    for (const id of order.slice(0,6)) button(flowViews[id], () => open(id)).dataset.flowView = id;
    const ref = button('', async () => {
      if (S.loading || typeof refresh !== 'function') return;
      try {
        const pending = refresh({silent:true});
        quickRefreshPaint(ref, owner, liveKey);
        await pending;
        quickRefreshPaint(ref, owner, liveKey);
      } catch { quickRefreshPaint(ref, owner, liveKey, true); }
    }, false, true);
    ref.style.gridColumn = 'span 2'; ref.title = '지금 다시 조회';
    quickRefreshPaint(ref, owner, liveKey);
    button('메뉴 편집', () => { quickShow(true); quickPanel.querySelector('button')?.focus(); }, false, true).className = 'quick-edit';
    const recent = flowRecentItems(owner);
    if (recent.length) { group('최근'); for (const {label,run} of recent) button(label, run, true).setAttribute('aria-label', `최근 · ${label}`); }
  }
  for (const node of [fab, quickPanel]) {
    node.addEventListener('pointerdown', rememberGwField, true);
    node.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(quickTimer);
      if (node === fab && quickPanel.hidden) quickTimer = setTimeout(quickShow, 300);
    });
    node.addEventListener('pointerleave', e => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(quickTimer);
      if (!quickPanel.contains(document.activeElement)) quickTimer = setTimeout(quickHide, 240);
    });
    // 메뉴를 다시 그리면 초점 있던 단추가 사라지므로, 한 박자 뒤 초점이 어디에 있는지 보고 닫는다.
    node.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (a !== fab && !quickPanel.contains(a)) quickHide(); }, 0));
    node.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !quickPanel.hidden) { e.preventDefault(); e.stopPropagation(); quickHide(); return; }
      if (node === fab && e.key === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation();
        if (quickPanel.hidden) quickShow();
        if (!quickPanel.hidden) quickPanel.querySelector('button')?.focus();
      } else if (node === quickPanel && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)) {
        const buttons = [...quickPanel.querySelectorAll('button')], i = buttons.indexOf(e.target);
        if (i < 0) return;
        e.preventDefault(); e.stopPropagation();
        const next = quickNext(buttons.map(b => b.getBoundingClientRect()), i, e.key);
        if (next < 0) fab.focus({preventScroll:true});
        else buttons[next].focus();
      }
    });
  }
  fab.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    quickHide();
    quickPress = null;
    if (e.pointerType !== 'touch') return;
    const press = quickPress = {id:e.pointerId, held:false};
    quickPressTimer = setTimeout(() => {
      if (dragSt?.id !== press.id || dragSt.moved) return;
      quickShow(false, true);
      press.held = !quickPanel.hidden;
    }, 500);
  });
  fab.addEventListener('pointermove', e => { if (quickPress?.id === e.pointerId && dragSt?.moved) quickHide(); });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) fab.addEventListener(type, e => {
    if (quickPress?.id === e.pointerId) clearTimeout(quickPressTimer);
  });
  fab.addEventListener('contextmenu', e => {
    if ((e.pointerType === 'touch' || (!e.pointerType && e.sourceCapabilities?.firesTouchEvents)) &&
        quickPress && (quickPress.held || (dragSt?.id === quickPress.id && !dragSt.moved))) e.preventDefault();
  });
  document.body.append(host, fab, quickPanel, tipBubble);
  fabTipPosition();
  // 그룹웨어가 화면을 통째로 다시 그리면(로그인 직후, 세션 만료 뒤 등) 버튼과 스타일이 문서에서 떨어져 나가 버튼이 보이지 않게 된다.
  // 2초마다 붙어 있는지 보고, 떨어졌으면 다시 붙인다. 창 크기가 달라 화면 밖으로 나간 버튼도 안으로 들인다.
  function fabKeep() {
    if (!document.body || document.visibilityState === 'hidden') return;
    fabStyle();
    const reattached = !fab.isConnected;
    if (!host.isConnected) document.body.append(host);
    if (reattached) document.body.append(fab); if (!quickPanel.isConnected) document.body.append(quickPanel);
    if (!tipBubble.isConnected) document.body.append(tipBubble);
    // 창 크기·버튼 위치·붙임 상태가 그대로면 getBoundingClientRect(강제 레이아웃)를 다시 부르지 않는다.
    if (!fab.hidden && !dragSt) {
      const key = (reattached ? 1 : 0) + '|' + innerWidth + 'x' + innerHeight + '|' + fab.style.cssText;
      if (key !== fabKeepKey) { fabKeepKey = key; const r = fab.getBoundingClientRect(); if (r.width && (r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)) onFabResize(); else fabTipPosition(); }
    }
  }
  let fabKeepKey = '';
  const fabKeepTimer = setInterval(fabKeep, 2000);
  // 그룹웨어 화면 아래쪽 선택 막대(삭제·결재상신 단추가 있는 OBT 서랍)와 겹치면 그동안만 위로 비켜 선다.
  // 2026-12-06 결의서입력에서 아래로 옮겨 둔 버튼이 [삭제] 단추를 가려 눌러도 반응이 없던 일을 고쳤다(v1.76).
  // 서랍 요소를 찾는 전체 DOM 스캔은 2초에 한 번만 하고, 그 사이에는 찾아 둔 요소가 그대로 붙어 있는지만 본다. 서랍이 없으면 위치도 재지 않는다.
  let fabLift = 0, fabDrawers = [], fabDrawersAt = 0;
  const FAB_DRAWER_SEL = '[class*="OBTPageContainer_drawer__"]';
  const fabLiftTimer = setInterval(() => {
    if (fab.hidden || dragSt || document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (now - fabDrawersAt >= 2000 || fabDrawers.some(el => !el.isConnected)) { fabDrawers = [...document.querySelectorAll(FAB_DRAWER_SEL)]; fabDrawersAt = now; }
    let top = Infinity;
    for (const el of fabDrawers) { const r = el.getBoundingClientRect(); if (r.height > 8 && r.top < innerHeight) top = Math.min(top, r.top); }
    if (top === Infinity) { if (fabLift) { fabLift = 0; fab.style.translate = ''; fabTipPosition(); } return; }
    const r = fab.getBoundingClientRect(), bottom = r.bottom + fabLift, lift = bottom > top - 6 ? Math.max(0, Math.min(Math.round(bottom - top + 12), r.top + fabLift - 4)) : 0;
    if (lift !== fabLift) { fabLift = lift; fab.style.translate = lift ? `0 -${lift}px` : ''; fabTipPosition(); }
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
    hist: '<path d="M3.6 12a8.4 8.4 0 1 0 2.6-6.1L3.6 8.3"/><path d="M3.6 3.8v4.5h4.5"/><path d="M12 7.8V12l3 1.8"/>',
    play: '<path d="M7 5v14l11-7z"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
    clip: '<path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17.5a2 2 0 0 1-3-3L14.5 7"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    snooze: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    side: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9 4.5v15"/>',
    // v1.106.9 사이드바용 아이콘: 같은 선 굵기에 옅은 면을 깔아 한 벌로 보이게 한다(활성일 때 면이 진해짐, wc.css '[fill-opacity]').
    'n-home': '<path fill="currentColor" fill-opacity=".14" d="M4.5 11.2 12 4.5l7.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19z"/><path d="M3 11.8 12 3.8l9 8"/><path d="M10 20.5v-4.2a2 2 0 0 1 4 0v4.2"/>',
    'n-todo': '<rect fill="currentColor" fill-opacity=".14" x="4" y="3.5" width="16" height="17" rx="3.2"/><path d="m8 9 1.5 1.5L12 7.8M8 15l1.5 1.5L12 13.8M14.5 9.2H17M14.5 15.2H17"/>',
    'n-cal': '<rect fill="currentColor" fill-opacity=".14" x="3.5" y="5" width="17" height="15.5" rx="3.2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" stroke-width="2.4"/>',
    'n-clock': '<circle fill="currentColor" fill-opacity=".14" cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>',
    'n-wallet': '<rect fill="currentColor" fill-opacity=".14" x="3.5" y="7" width="17" height="13" rx="3.2"/><path d="M6.5 7 15 4.2a1.5 1.5 0 0 1 1.9 1V7"/><path d="M20.5 12.5h-4a1.75 1.75 0 0 0 0 3.5h4"/><path d="M16.6 14.25h.01" stroke-width="2.4"/>',
    'n-doc': '<path fill="currentColor" fill-opacity=".14" d="M6.8 3.5h7.7L19 8v11a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 .8-1.5z"/><path d="M14.5 3.5V8H19"/><path d="m9 14.3 2.2 2.2 4-4.4"/>',
    'n-find': '<circle fill="currentColor" fill-opacity=".14" cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 5.1 5.1"/>',
    'n-flow': '<path d="M7.5 6.5c4 0 5 5.5 9 5.5M7.5 17.5c4 0 5-5.5 9-5.5"/><circle fill="currentColor" fill-opacity=".14" cx="5" cy="6.5" r="2.5"/><circle fill="currentColor" fill-opacity=".14" cx="5" cy="17.5" r="2.5"/><circle fill="currentColor" fill-opacity=".14" cx="19" cy="12" r="2.5"/>',
    'n-report': '<rect fill="currentColor" fill-opacity=".14" x="3.5" y="3.5" width="17" height="17" rx="3.2"/><path d="M8 16.5v-4M12 16.5v-9M16 16.5v-6"/>',
    chev: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5"/>',
    spark: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M19 15.5v4M17 17.5h4"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    bolt: '<path d="M13 2 4.5 13.5h6.5L10 22l9.5-11.5H13z"/>',
  };
  ICONS['n-gear'] = ICONS.gear.replace('<path d=', '<path fill="currentColor" fill-opacity=".14" d='); // 같은 톱니 모양을 한 번만 적는다(258자 넘는 되풀이는 CSS 포장의 풀기 식 오류를 건드린다)
  // 설명 글줄 대신 ⓘ에 둔다: 마우스를 올리거나 키보드 초점을 주면 말풍선이 뜬다(CSS만으로 그린다). cls: 'l' 왼쪽 정렬, 'r' 오른쪽 정렬
  const tip = (text, cls = '') => `<span class="infotip ${cls}" tabindex="0" role="note" aria-label="${esc(text)}" data-tip="${esc(text)}">i</span>`;
  // 구획 단추(하나 고르기). 탭은 tabs: true로 role이 tablist가 된다. 이름·값은 여기서 이스케이프한다. 새 화면은 class="seg"를 직접 쓰지 말고 이것을 쓴다(test/ui-parts.test.mjs).
  // items: [값, 이름, 건수(없으면 생략), {cls, title, pre}], cur: 고른 값 또는 골랐는지 묻는 함수(여러 개를 켜고 끄는 단추). pre는 화면 코드가 만든 표시(점 등)만 넣는다.
  const segBar = (label, act, items, cur, {tabs = false} = {}) => { const is = typeof cur === 'function' ? cur : v => cur === v; return `<div class="seg" role="${tabs ? 'tablist' : 'group'}"${label ? ` aria-label="${esc(label)}"` : ''}>${items.map(([v, n, c, x = {}]) => `<button type="button" ${tabs ? `role="tab" aria-selected="${is(v)}"` : `aria-pressed="${is(v)}"`} class="${[is(v) ? 'on' : '', x.cls || ''].filter(Boolean).join(' ')}" data-act="${act}" data-v="${esc(v)}"${x.title ? ` title="${esc(x.title)}"` : ''}>${x.pre || ''}${esc(n)}${c === undefined ? '' : `<span class="c">${esc(c)}</span>`}</button>`).join('')}</div>`; };
  const ic = (n, extra = '') => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${ICONS[n] || ''}</svg>`;
  root.innerHTML = `<style>${WC_CSS}</style><div class="wc nopane" id="wc" role="region" aria-label="GW 비서"><header role="banner">
<button class="skip-main" data-act="skipMain">본문으로 건너뛰기</button><button class="home" data-act="home" aria-label="GW 비서 처음 화면 (H)"><span class="logo">${brandImage}</span><span class="brand-name"><b id="orgName">BWYF</b><small><span class="bn-a">GW 비서</span><span class="bn-b">처음 화면으로 · H</span></small></span></button>
<button class="hb icon navtg" data-act="navMini" id="navTg" data-tip="왼쪽 메뉴 위로 접기 · [" aria-label="왼쪽 메뉴 접기·펴기" aria-expanded="true" aria-controls="nav">${ic('side')}</button>
<label class="srch">${ic('search')}<input id="gsearch" placeholder="메일·문서·할 일·사람 검색 또는 명령" autocomplete="off" aria-label="통합검색 또는 명령" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="srchPop" aria-keyshortcuts="Control+K"><kbd>Ctrl K</kbd></label><div id="srchPop" class="srch-pop" role="listbox" aria-label="검색·명령 후보" hidden></div>
<span class="sp"></span>${window.BWYFGW_DEMO ? '<span class="demo-pill" title="로그인 없이 살펴보는 화면입니다. 보이는 기관·사람·문서·금액은 모두 지어낸 것이며 그룹웨어에는 아무 요청도 보내지 않습니다.">둘러보기 · 지어낸 자료</span>' : ''}
<span class="hg hg-do"><button class="hb" data-act="menuNew" data-tip="근태 등록·자원 예약·결재 기안·AI에게 말로 맡기기" aria-haspopup="menu" aria-expanded="false">${ic('bolt')}빠른 작업</button><button class="hb" id="helpBtn" data-act="help" data-tip="사용법·안내서 (Shift+/)" aria-label="도움말">?</button></span>
<span class="hg hg-st"><button class="stat" id="meta" data-act="refresh" data-tip="지금 새로 고침 (R)"></button>
<button class="hb icon fav-hb" data-act="favMenu" data-tip="즐겨찾기" aria-label="즐겨찾기" aria-haspopup="menu" aria-expanded="false">${ic('star')}</button>
<button class="hb icon" data-act="menuBell" id="bell" data-tip="통합알림" aria-label="통합알림" aria-haspopup="dialog" aria-expanded="false">${ic('bell')}</button>
</span>
<span class="hg hg-me"><button class="hb acct" id="acct" data-act="menuAcct" aria-haspopup="dialog" aria-expanded="false" hidden></button>
<button class="hb back" data-act="close" aria-label="그룹웨어로 돌아가기" data-tip="GW 비서를 접고 원래 그룹웨어 화면으로 (화면 가장자리의 'GW 비서' 버튼이나 Alt+&#96;로 다시 열기)">${ic('back')}그룹웨어</button></span></header>
<div class="band" id="band" role="status" aria-live="polite"></div><div class="vh" id="srAnnounce" role="status" aria-live="polite"></div><div id="navEdge" class="nav-edge" aria-hidden="true"></div><nav id="nav" aria-label="GW 비서 메뉴"></nav><div id="navFly" class="nav-fly" role="group" aria-label="메뉴 안내" hidden></div><main id="main" tabindex="-1"></main><aside id="pane" role="dialog" aria-modal="true" aria-labelledby="paneName" hidden data-stop="1"></aside><div id="overlay"></div><div id="dpLayer"></div></div>`;
  const $ = sel => root.querySelector(sel);
  const wcEl = $('#wc');
  // v1.78.1: 같은 내용이면 다시 그리지 않는다. 자동 새로고침·탭 복귀·창 크기 변경 때 화면 전체가 깜빡이던 것을 막는다. 새로 그렸으면 true.
  // 이 함수로 그린 영역을 다른 곳에서 innerHTML 로 직접 바꾸면 기억한 내용과 어긋나므로, 그런 영역은 이 함수만 쓴다.
  const htmlLast = new WeakMap();
  function htmlSet(el, html) {
    if (!el) return false;
    if (htmlLast.get(el) === html) return false;
    el.innerHTML = html; htmlLast.set(el, html);
    if (typeof homeRailFit === 'function') homeRailFit(el);
    return true;
  }
  const attrSet = (el, k, v) => { if (el && el.getAttribute(k) !== v) el.setAttribute(k, v); };
  // 값이 바뀐 것만 고친다(창 크기를 끄는 동안 같은 값을 계속 다시 써서 화면이 움찔하지 않게).
  const applyLook = () => {
    if (wcEl.dataset.fs !== String(S.settings.fontSize)) { wcEl.dataset.fs = S.settings.fontSize; if (typeof uiReplace === 'function') uiReplace(); }
    fontUse(S.settings.font); fontNotePaint();
    wcEl.classList.toggle('dark', S.settings.theme === 'dark');
    const navMode = ['open', 'mini', 'hide'].includes(S.settings.navMode) ? S.settings.navMode : (S.settings.navMini ? 'mini' : 'open');
    const wasHide = wcEl.classList.contains('navhide'), isMini = navMode === 'mini', isHide = navMode === 'hide';
    wcEl.classList.toggle('navmini', isMini);
    wcEl.classList.toggle('navhide', isHide);
    if (isHide && !wasHide) { wcEl.classList.remove('nav-peek'); wcEl.dataset.navMute = '1'; }
    else if (!isHide) { wcEl.classList.remove('nav-peek'); delete wcEl.dataset.navMute; }
    { const dn = S.settings.density === 'compact' ? 'c' : ''; if (wcEl.dataset.dn !== dn) wcEl.dataset.dn = dn; }
    { const nt = wcEl.querySelector('#navTg'); if (nt) { attrSet(nt, 'data-tip', navMode === 'open' ? '왼쪽 메뉴 작게 접기 ([ 키: 작게↔위로)' : navMode === 'mini' ? '왼쪽 메뉴 위로 접기 ([ 키: 작게↔위로)' : '왼쪽 메뉴 고정으로 펴기 ([ 키: 작게↔위로)'); attrSet(nt, 'aria-expanded', String(navMode === 'open' && window.innerWidth > 900)); } } // 900px 이하는 늘 아이콘 막대다
    for (const b of wcEl.querySelectorAll('#nav .nav-modes button[data-v]')) { const on = b.dataset.v === navMode; b.classList.toggle('on', on); attrSet(b, 'aria-pressed', String(on)); }
    if (typeof srchPlace === 'function') srchPlace();
    { const gs = wcEl.querySelector('#gsearch'); if (gs) attrSet(gs, 'placeholder', window.innerWidth <= 640 ? '검색' : '메일·문서·할 일·사람 검색 또는 명령'); } // 휴대폰 폭에서는 안내가 잘려 짧게
    { const tb = wcEl.querySelector('#themeBtn'); if (tb) { htmlSet(tb, ic(S.settings.theme === 'dark' ? 'sun' : 'moon')); const tt = (S.settings.theme === 'dark' ? '라이트 모드로' : '다크 모드로') + ' 전환 (Shift+D)'; if (tb.title !== tt) tb.title = tt; } }
  };
  applyLook();

