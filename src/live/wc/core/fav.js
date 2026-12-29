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
    return `<a role="button" tabindex="0" class="fav-star" data-act="${n ? 'favMenu' : 'favManage'}" data-v="fav" data-name="즐겨찾기" data-note="${n ? `${n}개` : '자주 쓰는 웹서비스를 추가합니다'}" aria-haspopup="${n ? 'menu' : 'dialog'}" aria-label="${n ? `즐겨찾기 ${n}개` : '즐겨찾기 추가'}">${ic('star')}<span class="lb">즐겨찾기</span></a>`;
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
  // 확장이 있으면 확장이 열고 기억해 두었다가 다시 누를 때 그 탭을 앞으로 가져온다(ext/background.js favTabOpen). 없거나 옛 판이면 늘 새 탭.
  function favGo(id) {
    const f = favList().find(x => x.id === id);
    if (!f) return;
    const plain = () => { window.open(f.url, '_blank', 'noopener,noreferrer'); };
    if (document.documentElement.getAttribute('data-bwyfgw-favtab') !== '1') { plain(); return; }
    const ask = 'fav' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let late = 0;
    const got = ev => {
      if (ev.source !== window || ev.origin !== location.origin || !ev.data || ev.data.bwyfgw !== 'fav-reply' || ev.data.id !== ask) return;
      end(); if (!ev.data.ok) plain();
    };
    const end = () => { clearTimeout(late); window.removeEventListener('message', got); };
    window.addEventListener('message', got);
    late = setTimeout(() => toast('즐겨찾기를 여는 중입니다. 열리지 않으면 Ctrl 키를 누른 채 다시 누르세요.'), 4000); // 늦을 뿐일 수 있어 여기서 또 열지 않는다(탭이 두 개 열린다)
    window.postMessage({bwyfgw: 'fav-open', id: ask, url: f.url}, location.origin);
  }
  function favMenuHtml() {
    return `<div class="menu fav-menu" role="menu" data-stop="1" aria-label="즐겨찾기"><div class="mh">즐겨찾기</div>${favList().map(f => favLink(f, 'mi', ic('ext'), `role="menuitem" title="${esc(R.favHost(f.url))}"`)).join('')}<div class="mi" role="menuitem" data-act="favManage">${ic('gear')}추가·관리</div></div>`;
  }
  // ---- 관리 창 ----
  const favField = (id, label, value, holder, max) => `<label class="fav-f">${esc(label)}<input class="inp" id="${esc(id)}" value="${esc(value)}" placeholder="${esc(holder)}" ${max ? `maxlength="${Number(max)}"` : 'inputmode="url"'} autocomplete="off" spellcheck="false"></label>`;
  function favRowsHtml() {
    const list = favList(), st = favState(), gone = R.favMissing(list);
    const more = gone.length && list.length < R.FAV_MAX ? `<li class="fav-more"><span class="muted">기본 즐겨찾기 중 빠진 것: ${esc(gone.map(f => f.name).join(', '))}</span><button type="button" class="btn sm" data-act="favDefault">다시 넣기</button></li>` : '';
    if (!list.length) return '<li class="fav-empty muted">아직 담은 즐겨찾기가 없습니다. 위에 주소를 적고 추가하세요.</li>' + more;
    return list.map((f, i) => {
      if (st.edit === f.id) return `<li class="fav-edit">${favField('favEUrl', '주소', f.url, 'https://')}${favField('favEName', '이름', f.name, '비우면 주소에서 가져옵니다', R.FAV_NAME)}${favField('favEMark', '표시 글자', f.mark || '', '비우면 아이콘', 1)}<div class="acts"><button type="button" class="btn sm" data-act="favCancel">취소</button><button type="button" class="btn sm primary" data-act="favSave">저장</button></div></li>`;
      const b = (act, label, text, more = '', cls = '') => `<button type="button" class="btn sm ghost ${cls}" data-act="${act}" data-v="${esc(f.id)}" ${more} aria-label="${esc(f.name + ' ' + label)}">${text}</button>`;
      return `<li>${favGlyph(f)}<span class="fav-t"><b>${esc(f.name)}</b><small class="muted">${esc(R.favHost(f.url))}</small></span><span class="fav-b">${b('favMove', '위로', '↑', `data-d="-1" ${i ? '' : 'aria-disabled="true"'}`, 'fav-mv')}${b('favMove', '아래로', '↓', `data-d="1" ${i < list.length - 1 ? '' : 'aria-disabled="true"'}`, 'fav-mv')}${b('favEdit', '수정', '수정')}${b('favDel', '삭제', '삭제')}</span></li>`;
    }).join('') + more;
  }
  function favManage() {
    if (!lastOverlayFocus) lastOverlayFocus = root.activeElement;
    favState().edit = '';
    S.paletteOpen = true; S.menuOpen = ''; S.helpOpen = false;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg fav-dlg" data-stop="1" role="dialog" aria-label="즐겨찾기 관리"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2>즐겨찾기 관리</h2>
<p class="muted">왼쪽 메뉴의 즐겨찾기를 누르면 아래 순서로 표시됩니다. 처음 보는 사이트는 아이콘을 가져오려고 뒤에서 잠깐 열었다 닫습니다.</p>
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
  const favSayErr = (text, id) => { const line = $('#favSay'); if (line) { line.classList.add('err'); line.textContent = text; } $(id)?.focus(); };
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
    const r = R.favAdd(favList(), {url: $('#favUrl').value, name: $('#favName').value});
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