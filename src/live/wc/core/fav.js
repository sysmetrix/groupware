// GW 비서 · 왼쪽 메뉴 즐겨찾기(자주 쓰는 웹서비스 바로가기)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- 즐겨찾기 (v1.268) ----------
  // 주소는 R.favClean 이 http·https 만 남긴다. renderNav 가 먼저 부를 수 있어 상태는 함수 안에서 만든다.
  // favOwn: 목록을 바꾼 적이 있음(1 기본 목록에서 시작, 2 내 목록). 없으면 기본 즐겨찾기를 보이고 아무것도 저장하지 않는다(v1.280).
  function favList() { return R.favShown(S.settings.favLinks, S.settings.favOwn); }
  function favState() { return favState.st ||= {edit: ''}; } // edit: 고치는 중인 항목 id
  function favLink(f, cls, body, extra = '') { return `<a class="${cls}" href="${esc(f.url)}" target="_blank" rel="noopener noreferrer" data-act="favOpen" data-v="${esc(f.id)}" ${extra}>${favGlyph(f)}<span class="lb">${esc(f.name)}</span>${body}</a>`; }
  // 메뉴 맨 아래(설정 밑)에 단추 하나만 둔다(2026-12-29 사용자 결정: 링크를 늘어놓지 않는다). 목록은 누르면 옆에 뜬다.
  function favNavHtml() {
    const n = favList().length;
    return `<a role="button" tabindex="0" class="fav-star${typeof favBoxOn === 'function' && favBoxOn() ? ' on' : ''}" data-act="${n ? 'favMenu' : 'favManage'}" data-v="fav" data-name="즐겨찾기" data-key="0" aria-keyshortcuts="Alt+0" data-note="${n ? `${n}개` : '자주 쓰는 웹서비스를 추가합니다'}" aria-haspopup="${n ? 'menu' : 'dialog'}" aria-label="${n ? `즐겨찾기 ${n}개` : '즐겨찾기 추가'}">${ic('star')}<span class="lb">즐겨찾기</span>${(typeof S !== 'object' || S.settings?.singleKeyShortcuts !== false) ? '<span class="hk" aria-hidden="true">0</span>' : ''}</a>`;
  }
  // 단추 한 칸도 들어가지 않는 낮은 화면과 휴대폰에서는 머리줄의 별로 옮긴다(fav-head). 메뉴에 스크롤을 만들지 않는다.
  function favFit() {
    const nav = $('#nav'), c = wcEl.classList;
    if (!nav || !nav.querySelector('.fav-star')) return;
    if (window.matchMedia('(max-width:480px)').matches) { c.add('fav-head'); return; }
    if (!nav.getClientRects().length) return;
    const sub = $('#navApprovalLinks'), top = nav.scrollTop;
    c.remove('fav-head');
    c.toggle('fav-head', nav.scrollHeight - nav.clientHeight > (sub ? sub.offsetHeight : 0)); // 펼친 결재 하위 메뉴는 세지 않는다(펼칠 때 단추가 옮겨 가지 않게)
    if (nav.scrollTop !== top) nav.scrollTop = top;
  }
  if (typeof ResizeObserver === 'function' && $('#nav')) new ResizeObserver(favFit).observe($('#nav')); // 창 크기·글자 크기·메뉴 접기·위쪽 알림 줄
  // 여는 방식은 즐겨찾기마다 정한다(R.favOpenAs). '비서 안'은 core/fav-box.js. as: 이번만 다른 방식으로.
  // 확장이 있으면 확장이 열고 기억해 두었다가 다시 누를 때 그 탭을 앞으로 가져온다(ext/background.js favTabOpen). 없거나 옛 판이면 늘 새 탭.
  function favGo(id, as = '') {
    const f = favList().find(x => x.id === id);
    if (!f) return;
    const how = as || R.favOpenAs(f), win = how === 'win', w = Math.min(1280, screen.availWidth - 60), h = Math.min(900, screen.availHeight - 60);
    if (how === 'in' && typeof favBoxShow === 'function' && !favBoxBusy()) { favBoxShow(f); return; } // 처리 창·편집 창에서 부르면 그 창을 건드리지 않고 새 탭으로
    const plain = () => { if (win) window.open(f.url, '_blank', `popup,noopener,noreferrer,width=${w},height=${h}`); else window.open(f.url, '_blank', 'noopener,noreferrer'); };
    if (document.documentElement.getAttribute(win ? 'data-bwyfgw-favwin' : 'data-bwyfgw-favtab') !== '1') { plain(); return; }
    const ask = 'fav' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let late = 0;
    const got = ev => {
      if (ev.source !== window || ev.origin !== location.origin || !ev.data || ev.data.bwyfgw !== 'fav-reply' || ev.data.id !== ask) return;
      end(); if (!ev.data.ok) plain();
    };
    const end = () => { clearTimeout(late); window.removeEventListener('message', got); };
    window.addEventListener('message', got);
    late = setTimeout(() => toast('즐겨찾기를 여는 중입니다. 열리지 않으면 Ctrl 키를 누른 채 다시 누르세요.'), 4000); // 늦을 뿐일 수 있어 여기서 또 열지 않는다(탭이 두 개 열린다)
    window.postMessage({bwyfgw: 'fav-open', id: ask, url: f.url, ...(win ? {win: true, w, h} : {})}, location.origin);
  }
  const FAV_HOW_IC = {tab: 'ext', win: 'expand', in: 'side'}, favHowName = how => R.FAV_HOWS.find(x => x[0] === how)[1];
  function favMenuHtml() {
    return `<div class="menu fav-menu" role="menu" data-stop="1" aria-label="즐겨찾기"><div class="mh">즐겨찾기</div>${favList().map((f, i) => favLink(f, 'mi', (i < 9 && (typeof S !== 'object' || S.settings?.singleKeyShortcuts !== false) ? `<kbd class="fav-k" aria-hidden="true">${i + 1}</kbd>` : '') + ic(FAV_HOW_IC[R.favOpenAs(f)]), `role="menuitem" ${i < 9 && (typeof S !== 'object' || S.settings?.singleKeyShortcuts !== false) ? `aria-keyshortcuts="${i + 1}"` : ''} title="${esc(`${R.favHost(f.url)} · ${favHowName(R.favOpenAs(f))}에서 열기`)}"`)).join('')}<div class="mi" role="menuitem" data-act="favManage">${ic('gear')}추가·관리</div></div>`;
  }
  // ---- 관리 창 ----
  const favField = (id, label, value, holder, max) => `<label class="fav-f">${esc(label)}<input class="inp" id="${esc(id)}" value="${esc(value)}" placeholder="${esc(holder)}" ${max ? `maxlength="${Number(max)}"` : 'inputmode="url"'} autocomplete="off" spellcheck="false"></label>`;
  function favRowsHtml() {
    const list = favList(), st = favState(), gone = R.favMissing(list);
    const more = gone.length && list.length < R.FAV_MAX ? `<li class="fav-more"><span class="muted">기본 즐겨찾기 중 빠진 것: ${esc(gone.map(f => f.name).join(', '))}</span><button type="button" class="btn sm" data-act="favDefault">다시 넣기</button></li>` : '';
    if (!list.length) return '<li class="fav-empty muted">아직 담은 즐겨찾기가 없습니다. 위에 주소를 적고 추가하세요.</li>' + more;
    // 줄마다 여는 방식을 고르고, 맨 윗줄은 한꺼번에 바꾼다. 비서 안에서 열 수 없는 사이트는 그 칸을 흐리게 두고 누르면 까닭을 알린다.
    const all = `<li class="fav-all"><span class="fav-t"><b>모두 여는 방식</b><small class="muted">${R.favHowOf(list) ? '새로 추가하는 것도 같은 방식입니다' : '지금은 사이트마다 다릅니다'}</small></span>${segBar('모두 여는 방식', 'favHowAll', R.FAV_HOWS, R.favHowOf(list))}</li>`;
    const hows = f => { const no = R.favNoFrame(f.url); return segBar(f.name + ' 여는 방식', 'favHow', R.FAV_HOWS.map(([k, n]) => [`${f.id}:${k}`, n, undefined, k === 'in' && no ? {cls: 'off', title: no} : {}]), `${f.id}:${R.favOpenAs(f)}`); };
    return all + list.map((f, i) => {
      if (st.edit === f.id) return `<li class="fav-edit">${favField('favEUrl', '주소', f.url, 'https://')}${favField('favEName', '이름', f.name, '비우면 주소에서 가져옵니다', R.FAV_NAME)}${favField('favEMark', '표시 글자', f.mark || '', '비우면 아이콘', 1)}<div class="acts"><button type="button" class="btn sm" data-act="favCancel">취소</button><button type="button" class="btn sm primary" data-act="favSave">저장</button></div></li>`;
      const b = (act, label, text, more = '', cls = '') => `<button type="button" class="btn sm ghost ${cls}" data-act="${act}" data-v="${esc(f.id)}" ${more} aria-label="${esc(f.name + ' ' + label)}">${text}</button>`;
      return `<li>${favGlyph(f)}<span class="fav-t"><b>${esc(f.name)}</b><small class="muted">${esc(R.favHost(f.url))}</small></span>${hows(f)}<span class="fav-b">${b('favMove', '위로', '↑', `data-d="-1" ${i ? '' : 'aria-disabled="true"'}`, 'fav-mv')}${b('favMove', '아래로', '↓', `data-d="1" ${i < list.length - 1 ? '' : 'aria-disabled="true"'}`, 'fav-mv')}${b('favEdit', '수정', '수정')}${b('favDel', '삭제', '삭제')}</span></li>`;
    }).join('') + more;
  }
  function favManage() {
    if (!lastOverlayFocus) lastOverlayFocus = root.activeElement;
    favState().edit = '';
    S.paletteOpen = true; S.menuOpen = ''; S.helpOpen = false;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg fav-dlg" data-stop="1" role="dialog" aria-label="즐겨찾기 관리"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2>즐겨찾기 관리</h2>
<p class="muted">왼쪽 메뉴의 즐겨찾기를 누르면 아래 순서로 표시됩니다. 비서 안에서 열면 보던 화면 위에 뜨고, 닫으면 보던 자리로 돌아옵니다. 처음 보는 사이트는 아이콘을 가져오려고 뒤에서 잠깐 열었다 닫습니다.</p>
<div class="fav-add">${favField('favUrl', '주소', '', 'https://')}${favField('favName', '이름', '', '비우면 주소에서 가져옵니다', R.FAV_NAME)}<button type="button" class="btn primary" data-act="favAdd">추가</button></div>
<p id="favSay" class="fav-say" role="status"></p><ul id="favRows" class="fav-rows">${favRowsHtml()}</ul>
<div id="favSync" class="fav-sync"></div></div></div>`;
    if (typeof favSyncPaint === 'function') favSyncPaint();
    favIcoLoad();
    setTimeout(() => $('#favUrl')?.focus(), 30);
  }
  // 창 전체를 다시 그리지 않고 목록만 바꾼다(적던 칸과 스크롤이 남고 창이 깜빡이지 않는다).
  function favPaint(say = '', {err = false, undo: back = false, focus = ''} = {}) {
    const rows = $('#favRows'), line = $('#favSay');
    if (!rows || !line) return;
    rows.innerHTML = favRowsHtml();
    line.classList.toggle('err', err);
    line.innerHTML = `${esc(say)}${back ? ' <button type="button" class="btn sm" data-act="favUndo">되돌리기</button>' : ''}`;
    const md = rows.closest('.modal');
    if (md && !favState().edit && !$('#favUrl').value && !$('#favName').value) delete md.dataset.touched; // 적던 내용이 없으면 닫을 때 묻지 않는다
    if (focus) (rows.querySelector(focus) || $('#favUrl')).focus();
  }
  // 다른 PC·탭의 변경을 들일 때: 고치는 중이면 그대로 두고, 아니면 목록만 바꾸며 누르고 있던 단추의 초점과 알림 문구를 지킨다.
  function favRowsKeep() {
    const rows = $('#favRows');
    if (!rows || favState().edit) return;
    const d = rows.contains(root.activeElement) ? root.activeElement.dataset : null;
    rows.innerHTML = favRowsHtml();
    if (d) (rows.querySelector(`[data-act="${d.act}"][data-v="${d.v}"]${d.d ? `[data-d="${d.d}"]` : ''}`) || $('#favUrl'))?.focus();
  }
  const favSayErr = (text, id) => { const line = $('#favSay'); if (line) { line.classList.add('err'); line.textContent = text; } if (id) $(id)?.focus(); };
  // 관리 창이 열린 채 메뉴를 다시 그리면(renderNav) 창을 연 단추가 새것으로 바뀐다. 닫을 때 돌아갈 곳을 새 단추로 맞춘다.
  function favBack() {
    if (!$('.fav-dlg') || !lastOverlayFocus || lastOverlayFocus.isConnected) return;
    lastOverlayFocus = [...root.querySelectorAll('header .fav-hb, #nav .fav-star')].find(x => x.getClientRects().length) || null;
  }
  function favStore(list) {
    S.settings.favOwn ||= R.favClean(S.settings.favLinks).length ? 2 : 1;
    S.settings.favLinks = list;
    const ok = saveLocal(); renderNav(); favIcoLoad();
    if (ok && typeof favSyncSchedule === 'function') favSyncSchedule();
    return ok ? '' : ' 이 브라우저에 저장하지 못했습니다. 저장 공간을 확인하세요.';
  }
  // Enter: 추가 칸이면 추가, 고치는 칸이면 저장
  function favEnter(t) { HOME_ACTS[t.id.startsWith('favE') ? 'favSave' : 'favAdd'](); }
  HOME_ACTS.favMenu = el => { if (S.menuOpen === 'fav') { closeOverlay(); return; } closeOverlay(); if (!favList().length) { favManage(); return; } openMenu('fav', el); favIcoLoad(); };
  HOME_ACTS.favOpen = (el, v, e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); if (S.menuOpen === 'fav') closeOverlay(); favGo(v); };
  HOME_ACTS.favManage = () => favManage();
  HOME_ACTS.favAdd = () => {
    const r = R.favAdd(favList(), {url: $('#favUrl').value, name: $('#favName').value, open: R.favHowOf(favList())});
    if (!r.ok) { favSayErr(r.error, '#favUrl'); return; }
    const bad = favStore(r.list); favIcoVisit(r.item);
    $('#favUrl').value = ''; $('#favName').value = '';
    favPaint(`추가했습니다: ${r.item.name}.${bad}`, {err: !!bad}); $('#favUrl').focus();
  };
  HOME_ACTS.favEdit = (el, v) => { favState().edit = v; favPaint(); $('#favEName')?.select(); };
  HOME_ACTS.favCancel = () => { const id = favState().edit; favState().edit = ''; favPaint('', {focus: `[data-act="favEdit"][data-v="${id}"]`}); };
  HOME_ACTS.favSave = () => {
    const id = favState().edit, r = R.favEdit(favList(), id, {url: $('#favEUrl').value, name: $('#favEName').value, mark: $('#favEMark').value});
    if (!r.ok) { favSayErr(r.error, '#favEUrl'); return; }
    const bad = favStore(r.list); favState().edit = ''; favIcoVisit(r.item);
    favPaint(`저장했습니다: ${r.item.name}.${bad}`, {err: !!bad, focus: `[data-act="favEdit"][data-v="${id}"]`});
  };
  HOME_ACTS.favHow = (el, v) => {
    const [id, how] = v.split(':'), f = favList().find(x => x.id === id), no = f && how === 'in' ? R.favNoFrame(f.url) : '';
    if (!f) { favPaint('다른 탭에서 지운 즐겨찾기입니다.', {err: true}); return; }
    if (no) { favSayErr(`${f.name}: ${no}. 새 탭이나 새 창에서 여세요.`, ''); return; }
    const bad = favStore(R.favHow(favList(), id, how));
    favPaint(`${f.name}: ${favHowName(how)}에서 엽니다.${bad}`, {err: !!bad, focus: `[data-act="favHow"][data-v="${v}"]`});
  };
  HOME_ACTS.favHowAll = (el, how) => {
    const list = R.favHowAll(favList(), how), out = how === 'in' ? list.filter(f => R.favNoFrame(f.url)) : [];
    if (out.length === list.length) { favSayErr('지금 목록에는 비서 안에서 열 수 있는 사이트가 없습니다.', ''); return; }
    const bad = favStore(list);
    favPaint(`${out.length ? `${list.length - out.length}개를 비서 안에서 엽니다. 비서 안에서 열 수 없는 것은 그대로 둡니다: ${out.map(f => f.name).join(', ')}.` : `모두 ${favHowName(how)}에서 엽니다.`}${bad}`, {err: !!bad, focus: `[data-act="favHowAll"][data-v="${how}"]`});
  };
  HOME_ACTS.favMove = (el, v) => {
    const d = Number(el.dataset.d);
    if (el.getAttribute('aria-disabled') === 'true') { $('#favSay').classList.remove('err'); $('#favSay').textContent = d < 0 ? '맨 위에 있습니다.' : '맨 아래에 있습니다.'; return; } // 초점을 다른 단추로 옮기지 않는다(연달아 누르면 도로 내려가지 않게)
    const list = R.favMove(favList(), v, d), at = list.findIndex(f => f.id === v), bad = favStore(list);
    if (at < 0) { favPaint('다른 탭에서 지운 즐겨찾기입니다.', {err: true}); return; }
    favPaint(`${list[at].name}: ${at + 1}번째로 옮겼습니다.${bad}`, {err: !!bad, focus: `[data-act="favMove"][data-v="${v}"][data-d="${d}"]`});
  };
  HOME_ACTS.favDel = (el, v) => {
    const list = favList(), at = list.findIndex(f => f.id === v), f = list[at];
    if (!f) { favPaint(); return; }
    let full = false;
    const text = `${R.FAV_MAX}개가 모두 차 있어 되돌리지 못했습니다. 하나를 삭제한 뒤 다시 추가하세요.`;
    pushUndo('즐겨찾기 삭제', undefined, () => { S.settings.favLinks = R.favPut(S.settings.favLinks, f, at); full = !S.settings.favLinks.some(x => x.url === f.url); if (typeof favSyncSchedule === 'function') favSyncSchedule(); favPaint(full ? text : `되돌렸습니다: ${f.name}`, {err: full}); });
    S.undo[S.undo.length - 1].after = async () => ({ok: !full, text});
    const bad = favStore(R.favDrop(list, v));
    favPaint(`삭제했습니다: ${f.name}.${bad}`, {err: !!bad, undo: true}); $('#favSay [data-act="favUndo"]')?.focus();
  };
  HOME_ACTS.favDefault = () => {
    const add = R.favMissing(favList()), list = R.favMerge(favList(), add), n = list.length - favList().length, bad = favStore(list);
    favPaint(`기본 즐겨찾기 ${n}개를 넣었습니다.${n < add.length ? ` ${R.FAV_MAX}개까지만 담을 수 있습니다.` : ''}${bad}`, {err: !!bad, focus: '[data-act="favEdit"]'});
  };
  HOME_ACTS.favUndo = () => { undo(); $('#favUrl')?.focus(); };
  // ---------- 왼쪽 메뉴 순서·숨기기 ----------
  function navEditRows() {
    const nm = R.navMenuModel(S.settings), label = id => (VIEWS.find(v => v.id === id) || {label: id}).label;
    const no = id => { const i = nm.ids.indexOf(id); return i >= 0 && i < 9 ? `<kbd class="fav-k">${i + 1}</kbd>` : '<kbd class="fav-k off">–</kbd>'; };
    const fixed = id => `<li class="nve-fix">${no(id)}<b>${esc(label(id))}</b><small class="muted">고정</small></li>`;
    const row = (id, i) => {
      const off = nm.hidden.includes(id), b = (d, text, name, stop) => `<button type="button" class="btn sm ghost" data-act="navMove" data-v="${esc(id)}" data-d="${d}" ${stop ? 'aria-disabled="true"' : ''} aria-label="${esc(label(id) + ' ' + name)}">${text}</button>`;
      return `<li class="${off ? 'off' : ''}">${no(id)}<b>${esc(label(id))}</b><span class="nve-b">${b(-1, '↑', '위로', !i)}${b(1, '↓', '아래로', i === nm.order.length - 1)}<button type="button" class="btn sm${off ? '' : ' on'}" data-act="navShow" data-v="${esc(id)}" aria-pressed="${!off}" aria-label="${esc(label(id) + ' 메뉴에 보이기')}">${off ? '숨김' : '보임'}</button></span></li>`;
    };
    return fixed('home') + nm.order.map(row).join('') + fixed('settings');
  }
  function navEditOpen() {
    closeOverlay();
    // 검색·명령에서 연 경우 닫은 뒤 초점이 검색칸으로 돌아가면 숫자 키가 글자로 들어간다. 그때는 돌려보내지 않는다.
    if (root.activeElement?.id === 'gsearch') root.activeElement.blur();
    lastOverlayFocus = root.activeElement;
    S.paletteOpen = true; S.menuOpen = ''; S.helpOpen = false;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg nve-dlg" data-stop="1" role="dialog" aria-label="왼쪽 메뉴 순서·숨기기"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2>왼쪽 메뉴 순서·숨기기</h2>
<p class="muted">숫자 단축키는 여기 순서를 따라갑니다. 숨긴 화면은 검색·명령(Ctrl+K)으로 열 수 있습니다.</p>
<ul id="navRows" class="nve-rows">${navEditRows()}</ul>
<div class="acts"><button type="button" class="btn sm ghost" data-act="navDefault">처음 순서로</button><button type="button" class="btn sm primary" data-act="closeHelp">닫기</button></div></div></div>`;
    setTimeout(() => $('#navRows button:not([aria-disabled="true"])')?.focus(), 30);
  }
  function navEditSave(order, hidden, focus) {
    // 처음 순서와 같으면 저장하지 않는다(설정의 '변경됨' 표시가 남지 않게).
    if (order.join() === R.NAV_MOVABLE.join()) delete S.settings.navOrder; else S.settings.navOrder = order;
    if (hidden.length) S.settings.navHidden = hidden; else delete S.settings.navHidden;
    if (!saveLocal()) toast('이 브라우저에 저장하지 못했습니다. 저장 공간을 확인하세요.');
    renderNav();
    const rows = $('#navRows');
    if (rows) { rows.innerHTML = navEditRows(); (rows.querySelector(focus) || rows.querySelector('button'))?.focus({preventScroll: true}); }
    if (S.view === 'settings') renderMain(); // 설정의 '바꾼 설정' 표시를 맞춘다
  }
  HOME_ACTS.navEdit = () => navEditOpen();
  HOME_ACTS.navMove = (el, v) => {
    if (el.getAttribute('aria-disabled') === 'true') return;
    const nm = R.navMenuModel(S.settings), d = Number(el.dataset.d), at = nm.order.indexOf(v), to = at + d;
    if (at < 0 || to < 0 || to >= nm.order.length) return;
    const order = [...nm.order]; [order[at], order[to]] = [order[to], order[at]];
    navEditSave(order, nm.hidden, `[data-act="navMove"][data-v="${v}"][data-d="${d}"]`);
  };
  HOME_ACTS.navShow = (el, v) => {
    const nm = R.navMenuModel(S.settings); if (!R.NAV_MOVABLE.includes(v)) return;
    navEditSave(nm.order, nm.hidden.includes(v) ? nm.hidden.filter(x => x !== v) : [...nm.hidden, v], `[data-act="navShow"][data-v="${v}"]`);
  };
  HOME_ACTS.navDefault = () => navEditSave([...R.NAV_MOVABLE], [], '[data-act="navShow"]');
