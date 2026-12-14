// GW 비서 · detail pane
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- detail pane ----------
  let paneOpener90 = null, paneOpenerKey90 = null, paneListPosition = null;
  function keepPaneContext() {
    if ($('#pane').hidden) return;
    const main = $('#main'), row = main.querySelector('.sel[data-act]');
    if (!row) return;
    const item = row.getBoundingClientRect(), list = main.getBoundingClientRect();
    if (item.top < list.top || item.bottom > list.bottom) main.scrollTop += item.top - list.top - 12;
  }
  const paneFocusKeys = ['act', 'k', 'v', 'uid', 'box', 'id', 'kind', 'i', 'url'];
  function rememberPaneOpener() {
    if (!$('#pane').hidden || paneOpener90 || !(S.sel || S.pane.url || S.focus)) return;
    paneOpener90 = root.activeElement;
    const d = paneOpener90?.dataset;
    paneOpenerKey90 = d?.act ? paneFocusKeys.map(k => d[k]) : null;
  }
  function renderPane() {
    const pane = $('#pane');
    const show = !!(S.sel || S.pane.url || S.focus);
    const wasOpen = !pane.hidden;
    if (show) rememberPaneOpener();
    const main = $('#main');
    if (show !== wasOpen) {
      if (show) paneListPosition = {view: S.view, scroll: main.scrollTop};
      for (const el of root.querySelectorAll('#wc > header, #wc > #nav, #wc > #main, #wc > #band')) el.inert = show || !!$('#wc > .td-workspace');
    }
    pane.hidden = !show;
    wcEl.classList.toggle('nopane', !show);
    if (!show) {
      S.pane.tall = false; pane.classList.remove('tall');
      pane.innerHTML = ''; S.pane.mounted = '';
      if (wasOpen) {
        if (paneListPosition?.view === S.view) main.scrollTop = paneListPosition.scroll;
        paneListPosition = null;
        const original = paneOpener90?.isConnected ? paneOpener90 : null;
        const replacement = paneOpenerKey90 && [...root.querySelectorAll('#main [data-act], #nav [data-act], header [data-act]')].find(e => paneFocusKeys.every((k, i) => e.dataset[k] === paneOpenerKey90[i]));
        (original || replacement || $('#main'))?.focus({preventScroll: true});
      }
      paneOpener90 = null; paneOpenerKey90 = null; return;
    }
    if (!pane.querySelector('#ph')) pane.innerHTML = '<div class="ph" id="ph"></div><div id="autofill"></div><div class="mbody" id="mbody" hidden></div><div class="frame" id="frame"></div><div id="fbar"></div>';
    const info = paneInfo();
    const ph = $('#ph');
    const keepScroll = ph.querySelector('.in') ? ph.scrollTop : 0;
    const isViewer = S.pane.url && /ecm001A07|SynapDocViewServer/i.test(S.pane.url);
    const mailBody = !S.pane.url && info.mailBody ? info.mailBody : null;
    const mode = S.pane.url ? (S.pane.expanded || isViewer || S.focus ? 'workspace' : 'reader') : mailBody ? 'reader' : 'summary';
    const previousMode = pane.dataset.mode;
    pane.dataset.mode = mode;
    pane.classList.toggle('tall', !!(S.pane.tall && mode !== 'summary'));
    ph.className = 'ph' + (S.pane.url ? ' original' : mailBody ? ' mhead' : ' min');
    const active = root.activeElement;
    const activeAct = active && ph.contains(active) && active.dataset.act;
    const paneHref = S.pane.url && paneUrlSafe(S.pane.url, paneBase());
    const x = selectedAction();
    const st = x ? stateOf(x) : '';
    htmlSet(ph, `<div class="top"><div class="t" id="paneName">${esc(isViewer ? '문서 미리보기' : info.title || '선택한 항목')}</div>
<div class="pane-actions">${S.pane.url && !S.pane.previewBack ? `<button class="btn sm ghost" data-act="returnOriginalScreen" title="원본 화면을 닫고 이전 목록 또는 상세로 돌아가기">${ic('back')}${S.sel && (S.sel.type === 'doc' || (S.sel.type === 'search' && S.sel.item?.type === 'doc') || (S.sel.type === 'action' && x?.type === 'doc')) ? '문서 정보' : '이전으로'}</button>` : ''}${S.pane.previewBack ? `<button class="btn sm ghost" data-act="returnAttachmentPreview" title="첨부 미리보기 전의 메일 처리 화면으로 돌아가기">${ic('back')}이전 메일 처리 화면으로</button>` : ''}${paneHref ? `<a class="btn sm ghost" href="${esc(paneHref)}" target="_blank"${/^https:\/\/gw\.bwyf\.or\.kr\//i.test(S.pane.url) ? '' : ' rel="noopener"'} title="새 창으로 열기">${ic('ext')}새 창</a>` : ''}${mode !== 'summary' ? `<button class="btn sm ghost" data-act="paneTall" aria-pressed="${!!S.pane.tall}" title="${S.pane.tall ? '기본 높이로' : '전체 높이로'}">${S.pane.tall ? '기본 크기' : '크게 보기'}</button>` : ''}<button class="btn sm ghost" data-act="closePane" title="상세 창 닫기 (Esc) · 창 바깥을 눌러도 닫힙니다">${ic('x')}닫기</button></div></div>
<div class="box warn" id="dirtyNote" style="display:${S.pane.dirty ? 'block' : 'none'}">${ic('alert')} 원래 화면에 입력 중입니다. 보내기·저장·상신 전에 다른 곳으로 옮기면 먼저 여쭤봅니다.</div>
<div class="in"${mode === 'workspace' ? ' hidden' : ''}>${x ? `<div class="state"><span class="bdg ${st}">${STATE_NAME[st]}</span>${x.headline ? `<b class="${['overdue', 'urgent'].includes(st) ? 'err' : ''}">${esc(x.headline)}</b>` : ''}</div>` : ''}${S.pane.finding && S.pane.finding === S.sel && !S.pane.url ? '<div id="docNoResult" role="status"><p><span class="spin"></span> 원본 문서를 찾는 중…</p></div>' : (info.body || '')}</div>`);
    ph.scrollTop = previousMode === mode ? keepScroll : 0;
    if (!wasOpen || previousMode !== mode || (activeAct && !active.isConnected)) {
      const buttons = [...ph.querySelectorAll('button[data-act]')];
      const preferred = activeAct && buttons.find(b => b.dataset.act === activeAct && !b.closest('[hidden]'));
      (preferred || ph.querySelector('[data-act="closePane"]'))?.focus({preventScroll: true});
    }
    const frame = $('#frame');
    if (S.pane.url !== S.pane.mounted) {
      const keepPreview = !!(S.pane.previewBack && S.pane.previewBack.frame);
      if (!keepPreview) frame.innerHTML = '';
      S.pane.dirty = false;
      if (S.pane.url && !paneHref) { if (keepPreview) toast('허용되지 않은 주소는 열지 않습니다.'); else frame.innerHTML = `<div class="fe"><div>${ic('alert', 'style="width:28px;height:28px"')}</div><div>허용되지 않은 주소라 열지 않았습니다.</div></div>`; }
      if (paneHref) {
        const loading = document.createElement('div'); loading.className = 'fe'; loading.style.zIndex = '1'; loading.setAttribute('role', 'status'); loading.textContent = '그룹웨어 화면을 불러오는 중입니다…'; frame.append(loading);
        const f = document.createElement('iframe'); f.src = paneHref; f.title = '그룹웨어 원래 화면'; if (S.pane.previewBack) f.dataset.panePreview = '1'; const u = S.pane.url;
        f.addEventListener('error', () => { if (S.pane.url !== u) return; if (f.dataset.panePreview === '1') { toast('미리보기를 불러오지 못했습니다. 이전 메일 화면으로 돌아가 다시 시도하세요.'); return; } frame.innerHTML = `<div class="fe"><div>${ic('alert', 'style="width:28px;height:28px"')}</div><div>그룹웨어 화면을 불러오지 못했습니다.</div><button class="btn primary" data-act="retryOriginal">다시 시도</button><a class="btn" href="${esc(paneHref)}" target="_blank" rel="noopener">${ic('ext')}새 창으로 열기</a></div>`; });
        f.addEventListener('load', () => { loading.remove(); hookFrameWindow(f, u); scanFrame(f, u); watchDirty(f, u); if (typeof roomyDocFrame === 'function') roomyDocFrame(f, u); if (typeof fitFrameWidth === 'function') fitFrameWidth(f, u); }); frame.append(f);
      }
      S.pane.mounted = S.pane.url;
    }
    frame.classList.toggle('idle', !S.pane.url);
    // 메일 본문: 스크립트·같은 출처 권한이 없는 틀에 한 번만 싣는다(다시 그릴 때마다 새로 실으면 읽던 자리를 잃는다).
    const mbody = $('#mbody');
    if (mbody) {
      if (info.mailBody && mbody.dataset.key !== info.mailBody.key) {
        const bf = document.createElement('iframe');
        bf.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox'); bf.setAttribute('referrerpolicy', 'no-referrer');
        bf.title = '메일 본문'; bf.srcdoc = info.mailBody.doc;
        mbody.replaceChildren(bf); mbody.dataset.key = info.mailBody.key;
      } else if (!info.mailBody && mbody.dataset.key) { mbody.replaceChildren(); mbody.dataset.key = ''; }
      mbody.hidden = !mailBody;
    }
    // Keep the fallback opener only when the detail already has no equivalent opener.
    // Do not mistake reply/forward buttons for the selected item's original screen.
    const hasInlineOpen = !!ph.querySelector('[data-act="mailOpenItem"], .acts .primary[data-act="openUrl"], [data-act="openUrl"][data-title="예실대비현황"]');
    if (!S.pane.url) frame.innerHTML = mailBody ? '' : `<div class="fe">${info.url ? `<div>${ic('ext', 'style="width:30px;height:30px"')}</div><div>그룹웨어 원래 화면을 여기에 열어 그대로 처리할 수 있습니다.<br><span class="muted">원래 화면의 버튼(결재·접수·배부·발송·보내기)은 실제로 처리됩니다.</span></div>${hasInlineOpen ? '<div class="muted">위의 원문 열기 버튼을 이용하세요.</div>' : '<button class="btn primary" data-act="paneOpenMain">원래 화면 열기</button>'}` : '<div class="muted">이 항목은 열 화면이 없습니다.</div>'}</div>`;
    $('#fbar').innerHTML = focusBar();
    const af = $('#autofill'); if (af) af.innerHTML = autoFillBar();
    if (!wasOpen || previousMode !== mode) keepPaneContext();
  }
  // Trusted edits and silent editor/autofill changes must both survive navigation.
  // v1.15.0: 비서가 채운 입력 창이 사라지면(등록·보내기·취소 뒤) '입력 중' 표시를 거둔다. stillOpen()이 거짓이 될 때까지 2초마다 본다(최대 30분).
  function clearDirtyWhenGone(stillOpen) {
    const f = $('#frame iframe'), url = S.pane.url; let n = 0;
    const tick = () => { if (!f || !f.isConnected || S.pane.url !== url || ++n > 900) return; let open = true; try { open = !!stillOpen(f.contentDocument); } catch {} if (open) { setTimeout(tick, 2000); return; } S.pane.dirty = false; const b = $('#dirtyNote'); if (b) b.style.display = 'none'; };
    if (typeof setTimeout === 'function') setTimeout(tick, 2000);
  }
  // v1.16.0: 메일 쓰기 창의 보안메일이 켜져 있는지(켜지면 그룹웨어가 '보안메일은 대용량 첨부만…'을 띄운다).
  const secureMailOn = () => { try { return /보안메일은 대용량 첨부만/.test($('#frame iframe').contentDocument.body.innerText); } catch { return false; } };
  const SECURE_NOTE = ' 보안메일이 켜져 있어 [보내기]를 누르면 비밀번호를 묻습니다. 필요 없으면 위의 보안메일 칸을 끄세요.';
  // 결재가 끝나 고칠 수 없는 문서는 처리 창에서 입력할 것이 없다. 접수·배부·발송처럼 내가 이어서 처리할 문서는 끝난 문서가 아니다.
  const PANE_ACTION_LISTS = ['pending', 'myReceipt', 'deptWaiting', 'distWaiting', 'sendWaiting'];
  function paneDocDone() {
    const keyOf = u => String(String(u || '').match(/diKeyCode=(\d+)/)?.[1] || '');
    const key = keyOf(S.pane.url);
    if (!key) return false;
    const lists = (S.a && S.a.approval && S.a.approval.lists) || {};
    const hit = [];
    for (const [kind, l] of Object.entries(lists)) for (const d of ((l && l.docs) || [])) if (keyOf(d.url) === key) hit.push({kind, d});
    for (const [kind, l] of Object.entries(S.apMore || {})) for (const d of (l || [])) if (keyOf(d.url) === key) hit.push({kind, d});
    if (S.sel && S.sel.item && keyOf(S.sel.item.url) === key) hit.push({kind: 'search', d: S.sel.item});
    return hit.length > 0 && hit.every(h => !PANE_ACTION_LISTS.includes(h.kind)) && hit.some(h => R.approvalStatus(h.d).kind === 'done');
  }
  function markPaneDirty(f, url = S.pane.url) {
    if (!f || !f.isConnected || S.pane.url !== url) return;
    if (typeof paneDocDone === 'function' && paneDocDone()) return;
    S.pane.dirty = true;
    const b = $('#dirtyNote'); if (b) b.style.display = 'block';
  }
  function watchDirty(f, url) {
    const seen = new WeakSet();
    // 그룹웨어 문서 보기 화면(editorView)은 글을 다 그린 뒤 스스로 바뀐다. 사용자가 고친 것이 아니다.
    const viewer = doc => /editorView\.html/.test((doc && doc.location && doc.location.href) || '');
    // 칸마다 처음 본 값을 기준으로 삼는다. 문서 화면은 칸이 늦게 생기므로, 문서 전체를 한 번에 비교하면 늦게 생긴 칸이 고친 것으로 잡힌다.
    const base = new WeakMap();
    const fieldsOf = doc => viewer(doc) ? [] : [...doc.querySelectorAll('input,textarea,select,[contenteditable="true"]')]
      .filter(el => !['hidden', 'password', 'button', 'submit', 'file'].includes(el.type));
    const fieldValue = el => JSON.stringify([el.type, el.value, el.checked, el.isContentEditable ? el.innerHTML : null]);
    const hwpValue = doc => { try { const ctrl = doc.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl; return ctrl ? String(ctrl.GetFieldText('_F_CONTENTS_') || '') : null; } catch { return null; } };
    const hwpBase = new WeakMap();
    // 처음 본 칸은 기준만 적고, compare 일 때 이미 기준이 있는 칸이 달라졌으면 true.
    const changed = (doc, compare) => {
      let diff = false;
      for (const el of fieldsOf(doc)) { const v = fieldValue(el); if (!base.has(el)) base.set(el, v); else if (compare && base.get(el) !== v) diff = true; }
      const h = hwpValue(doc);
      if (h !== null) { if (!hwpBase.has(doc)) hwpBase.set(doc, h); else if (compare && hwpBase.get(doc) !== h) diff = true; }
      return diff;
    };    const attach = doc => {
      if (!doc || seen.has(doc)) return;
      seen.add(doc);
      if (viewer(doc)) return;
      changed(doc, false);
      ['input', 'change', 'keydown', 'paste', 'drop'].forEach(ev => doc.addEventListener(ev, e => {
        if (!e.isTrusted) return;
        if (ev === 'keydown' && !['Backspace', 'Delete', 'Enter'].includes(e.key) && !(e.key?.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey)) return;
        const target = e.target;
        if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || doc.designMode === 'on')) markPaneDirty(f, url);
      }, true));
    };
    const scan = (compare = false) => {
      if (!f.isConnected || S.pane.url !== url) return false;
      try { const walk = doc => {
        if (!doc) return;
        attach(doc);
        if (changed(doc, compare)) markPaneDirty(f, url);
        for (const i of doc.querySelectorAll('iframe')) { try { walk(i.contentDocument); } catch {} }
      }; walk(f.contentDocument); } catch {}
      return true;
    };
    // Compare immediately before leaving too: a native value setter or HWP editor need not emit input.
    f.__wcCheckDirty = () => scan(true);
    scan();
    const t = setInterval(() => { if (!scan()) clearInterval(t); }, 1500);
  }
  // 메일 쓰기(새 메일·답장·전체답장·전달) 화면인가. 메일 읽기 화면(UDAP007)과 구분한다.
  const isMailCompose = u => /MicroModuleCode=mail/.test(u || '') && /callComp=UDAP001(?:&|$)/.test(u || '');
  // 지금 처리 창에서 다루는 메일(목록에서 고른 메일 · 할 일 · 검색 결과).
  function paneMailRef() {
    const sel = S.sel;
    if (!sel) return null;
    if (sel.type === 'mail' && sel.uid) return findMail(sel.box, sel.uid) || {uid: sel.uid, box: sel.box, subject: '', seen: true};
    if (sel.type === 'action') { const x = selectedAction(); return x && x.type === 'mail' && x.ref && x.ref.uid ? (findMail(x.ref.box, x.ref.uid) || {uid: x.ref.uid, box: x.ref.box, subject: x.title || '', seen: true}) : null; }
    if (sel.type === 'search' && sel.item && sel.item.type === 'mail' && sel.item.uid) return {uid: sel.item.uid, box: sel.item.box, subject: sel.item.subject || '', seen: true};
    return null;
  }
  // 처리 창 안의 그룹웨어 화면이 새 창을 띄우려 할 때: 메일 쓰기(답장·전체답장·전달)는 새 창 대신 이 처리 창에 연다.
  // 새 창으로 뜨면 회신 문구를 넣을 수 없고 화면도 흩어진다. 그 밖의 팝업은 그룹웨어가 하던 대로 둔다.
  // 그룹웨어 화면이 스스로 닫으려 하면(보내기·취소 뒤) 처리 창을 닫아 준다. 프레임 안에서는 window.close()가 아무 일도 하지 않기 때문이다.
  function hookFrameWindow(f, url) {
    let w = null;
    try { w = f.contentWindow; if (!w || w.__bwyfgwHooked) return; w.__bwyfgwHooked = true; } catch { return; }
    const nativeOpen = w.open, nativeClose = w.close;
    const live = () => f.isConnected && S.pane.url === url;
    w.open = function (target, ...rest) {
      try {
        const s = String(target || '');
        if (live() && /#\/?popup\?/.test(s) && isMailCompose(s)) {
          const abs = new URL(s, location.origin).href;
          setTimeout(() => { if (live() && openUrl(abs, {title: '메일 쓰기'})) toast('답장·전달 화면을 새 창 대신 이 처리 창에 열었습니다. 위의 회신문 버튼을 쓸 수 있습니다.'); }, 0);
          const noop = () => {}; return {closed: false, focus: noop, blur: noop, close: noop, postMessage: noop};
        }
      } catch {}
      // 기록기는 처리 창 안의 화면만 기록한다. 새 창으로 나가면 알려 준다.
      try { if (live() && recorder) toast('새 창이 열렸습니다. 새 창에서 한 동작은 기록기에 기록되지 않습니다.'); } catch {}
      return nativeOpen.call(w, target, ...rest);
    };
    w.close = function () {
      if (!live()) return nativeClose.call(w);
      S.pane.dirty = false; delete S.pane.previewBack; S.pane.url = ''; S.pane.expanded = false; S.pane.tall = false; render();
      toast('그룹웨어 화면이 닫혔습니다. 처리 결과는 목록을 새로 읽어 확인합니다.');
      setTimeout(() => { try { refresh({silent: true}); } catch {} }, 1200);
    };
  }
  // Ask before throwing away what the user typed in the pane.
  function leavePane() {
    const back = S.pane.previewBack;
    try { $('#frame iframe')?.__wcCheckDirty?.(); back?.frame?.__wcCheckDirty?.(); } catch {}
    const done = typeof paneDocDone === 'function' && paneDocDone();
    const dirty = !done && (S.pane.dirty || !!(back && back.dirty));
    if (done) S.pane.dirty = false;
    if (!S.pane.url || !dirty) { delete S.pane.previewBack; return true; }
    const ok = confirm('입력하던 내용이 있습니다. 저장·상신 전에 닫으면 사라집니다. 닫을까요?');
    if (ok) { S.pane.dirty = false; delete S.pane.previewBack; }
    return ok;
  }
  // v1.170: 원본 화면이 열렸는데 오류 화면이거나 끝까지 빈 화면이면 알리고 진단에 남긴다(그룹웨어 주소·화면 구조가 바뀐 흔적). 권한 없음은 문서 상태라 안내만 한다.
  function paneContractNote(text, tries) {
    if (typeof contractNote !== 'function') return;
    const ck = contractNote('paneOpen', {text, tries, max: 8});
    const b = $('#dirtyNote');
    if (!b) return;
    if (ck.pane === 'denied') { b.style.display = 'block'; b.innerHTML = `${ic('alert')} 이 문서를 열람할 권한이 없거나 이미 삭제된 문서입니다.`; }
    else if (!ck.ok) { b.style.display = 'block'; b.innerHTML = `${ic('alert')} 그룹웨어 원래 화면이 제대로 열리지 않았습니다(${esc(ck.issues[0].detail)}). 그룹웨어가 바뀌었을 수 있습니다. <button class="btn sm" data-act="retryOriginal">다시 시도</button>`; }
  }
  // After the user opens a document, read its text (same origin) and pull out deadlines.
  function scanFrame(f, url, tries = 0) {
    if (!f.isConnected || url !== S.pane.url) return;
    let text = '';
    try {
      const fd = f.contentDocument;
      if (fd && (fd.querySelector('input[type="password"]') || /#\/?login/i.test(fd.location?.hash || ''))) {
        const b = $('#dirtyNote');
        if (b) { b.style.display = 'block'; b.innerHTML = `${ic('alert')} 그룹웨어 세션이 만료되었습니다. <button class="btn sm primary" data-act="relogin">다시 로그인</button>`; }
        return;
      }
      const collect = doc => { if (!doc || !doc.body) return; text += '\n' + doc.body.innerText; for (const ta of doc.querySelectorAll('textarea,input[type=text],input:not([type])')) text += '\n' + (ta.value || ''); for (const inner of doc.querySelectorAll('iframe')) { try { collect(inner.contentDocument); } catch {} } };
      collect(fd);
    } catch { return; }
    // Detect interlocked document error (연동본문 데이터 조회 실패)
    if (text.includes('연동본문 데이터 조회 실패') || (text.includes('연동본문') && text.includes('실패'))) {
      S.pane.dirty = false;
      const b = $('#dirtyNote'); if (b) b.style.display = 'none';
      try {
        const allBtns = [...f.contentDocument.querySelectorAll('button')];
        const ok = allBtns.find(btn => btn.innerText.trim() === '확인');
        if (ok) ok.click();
      } catch {}
      toast('이 양식은 근태관리/회계 화면에서 상신해야 하는 연동 양식입니다. 관련 화면(근태신청/전체양식)을 이용하세요.');
      return;
    }
    if (text.replace(/\s/g, '').length < 80 && tries < 8 && !/권한이 없/.test(text)) { setTimeout(() => scanFrame(f, url, tries + 1), 1200); return; }
    paneContractNote(text, tries);
    const deadlines = R.extractAllDeadlines(text).filter(x => x.dday >= -1 && x.dday <= 120);
    const flat = text.replace(/\s+/g, ' ');
    const asks = (flat.match(/[^.。]*?(?:제출|회신|요청|협조|참석|신청)[^.。]{0,60}(?:바랍니다|주시기|요청드|부탁)/g) || []).slice(0, 3);
    const attach = (text.match(/붙임\s*[^\n]{0,80}/g) || []).slice(0, 4);
    const amounts = [...new Set((flat.match(/\d{1,3}(?:,\d{3})+\s*원/g) || []))].slice(0, 5);
    S.pane.extract = {url, deadlines, asks, attach, amounts};
    const box = $('#extract');
    if (box) box.innerHTML = extractHtml();
  }
  const extractHtml = () => {
    const x = S.pane.extract;
    if (!x || x.url !== S.pane.url) return S.pane.url ? '<span class="muted"><span class="spin"></span> 열린 원문에서 기한·요청을 찾는 중…</span>' : '<span class="muted">원문을 열면 본문에서 기한·요청·금액을 자동으로 찾아 보여 줍니다.</span>';
    const nx = R.nextDeadline(x.deadlines);
    return `<b>원문 자동 추출</b>${x.deadlines.length ? `<div>${x.deadlines.map(d => `<span class="pill ${d.dday <= 1 ? 'solid' : d.dday <= 3 ? 'high' : 'medium'}" title="${esc(d.context)}">${esc(d.date.slice(5))}${d.time ? ' ' + esc(d.time) : ''} ${ddayText(d.dday)}</span>`).join('')}</div><div class="muted">${esc(nx ? nx.context : '')}</div>` : '<div class="muted">기한 표현을 찾지 못했습니다.</div>'}${x.asks.length ? `<div style="margin-top:4px">${x.asks.map(a => `· ${esc(a.trim().slice(0, 140))}`).join('<br>')}</div>` : ''}${x.amounts.length ? `<div class="muted">금액: ${x.amounts.map(esc).join(', ')}</div>` : ''}${x.attach.length ? `<div class="muted" style="margin-top:4px">${x.attach.map(esc).join('<br>')}</div>` : ''}<div class="acts">${nx ? `<button class="btn sm" data-act="todoFromExtract">${esc(nx.date.slice(5))} 기한으로 할 일 추가</button>` : ''}</div>`;
  };
  const relatedQ = t => String(t || '').replace(/\(.*?\)|\[.*?\]|「|」|『|』|20\d{2}년?/g, ' ').split(/\s+/).filter(w => w.length >= 2).slice(0, 3).join(' ');
  function paneInfo() {
    const sel = S.sel;
    if (!sel) return {title: S.focus ? '연속 처리' : '그룹웨어 화면', url: S.pane.url, body: ''};
    if (sel.type === 'action') {
      const x = selectedAction();
      if (!x) return {title: '항목이 목록에서 사라졌습니다', body: '<div class="box okb">그룹웨어에서 처리됐거나 조건이 바뀌었습니다. 새로고침 후 목록에서 다시 선택하세요.</div>'};
      const why = `${x.context && x.type !== 'attendance' ? `<div class="box tip" style="margin-top:8px">${esc(x.context)}</div>` : ''}${x.scope === 'ref' && x.refReason ? `<div class="box" style="margin-top:8px"><b>참고로 분류한 이유</b> ${esc(x.refReason)} <button class="btn sm" data-act="rowMenu" data-k="${esc(x.key)}">내 일로 지정</button></div>` : ''}${x.why && x.why.length ? `<div class="muted" style="margin-top:6px">판단 근거: ${esc(x.why.join(', '))}</div>` : ''}`;
      if (x.type === 'doc') return docPane(findDoc(x.ref.kind, x.ref.docId) || {title: x.title, url: x.url, docId: x.ref.docId}, x.ref.kind, x, why);
      if (x.type === 'mail') return mailPane(findMail(x.ref.box, x.ref.uid) || mailStub(x.ref), x, why);
      if (x.type === 'notice') return {title: x.title, url: x.url, body: `${why}<div class="kv"><b>구분</b><span>${esc(x.kind)}</span><b>작성</b><span>${esc(x.detail)}</span><b>등록</b><span>${esc(x.when)}</span></div><div class="mail-unread-bar" style="margin-top:8px"><span class="mail-unread-t">원문 열람 시 읽음 처리 · 조회수 반영</span></div>${actsFor(x.url, {key: x.key, q: relatedQ(x.title), title: x.title, unread: true, what: '게시글'})}<div class="box" id="extract">${extractHtml()}</div>`};
      if (x.type === 'attendance') return {title: x.title, url: x.url, body: `<div class="kv"><b>그룹웨어 기록</b><span>${esc(x.att ? `${x.att.result}${x.att.status ? `(${x.att.status})` : ''}${x.att.item ? ` · ${x.att.item}` : ''}` : x.detail)}</span>${(() => { if (GW.teamPlanned) loadApps().catch(() => {}); const ai = x.ref && x.ref.date ? myAppInfos(String(x.ref.date).replace(/-/g, '')) : null; return ai && ai.length ? `<b>신청 내용</b><span>${appInfoHtml(ai)}</span>` : ''; })()}<b>알아 둘 것</b><span>${esc(x.context || x.detail)}</span></div><div class="muted">${x.att && x.att.nonWork && !/연장근무/.test(x.att.item || '') ? `근무일이 아닌 날의 휴일근무·시간외 신청일이라 출근·퇴근 지문 기록을 확인해 주세요.` : `시간외 신청일의 퇴근 지문 기록을 확인해 주세요.`} 이 화면의 확인 표시는 그룹웨어 기록을 변경하지 않습니다.</div>${actsFor(x.url, {key: x.key, title: '근태신청', primaryLabel: '근태신청 화면 열기', extra: `<button class="btn" data-act="markDone" data-k="${esc(x.key)}">${ic('check')}확인했습니다</button>`})}<div class="acts" style="margin-top:4px"><button class="btn sm ghost" data-act="goAttendanceDay" data-v="${esc(x.ref.date)}">${ic('cal')}근태 달력에서 이 날 보기</button></div>`};
      if (x.type === 'conflict') return {title: x.title, url: x.url, body: `${why}<div class="box warn"><b>휴가일 마감</b> ${esc(x.detail)}</div>${actsFor(x.url, {key: x.key, title: x.title})}`};
      return {title: x.title, url: x.url, body: `${why}<div class="kv"><b>구분</b><span>${esc(x.area)} · ${esc(x.kind)}</span><b>내용</b><span>${esc(x.detail)}</span></div>${actsFor(x.url, {key: x.key, title: x.title})}`};
    }
    if (sel.type === 'doc') { const d = findDoc(sel.kind, sel.docId) || (S.apMore[sel.kind] || []).find(x => x.docId === sel.docId); return docPane(d || {title: '문서', docId: sel.docId}, sel.kind, null, ''); }
    if (sel.type === 'mail') return mailPane(findMail(sel.box, sel.uid) || mailStub(sel), null, '');
    if (sel.type === 'search') return searchPane(sel.item);
    if (sel.type === 'ledger') {
      const r = sel.row;
      const value = v => v == null || String(v).trim() === '' ? '확인 불가' : String(v);
      const fields = [
        ['결의일', value(r.date ? ymd8(r.date) : '')],
        ['금액', r.amount == null || String(r.amount).trim() === '' || !Number.isFinite(Number(r.amount)) ? '확인 불가' : won(r.amount) + '원'],
        ['문서번호', value(r.docNo)], ['작성자', value(r.writer)], ['부서', value(r.dept)],
        ['전표', value(r.slip)], ['과목 코드', value(r.code)], ['과목명', value(r.name)], ['적요', value(r.desc)]
      ];
      const copy = fields.map(([label, v]) => label + ': ' + v).join('\n');
      const budgetUrl = S.a?.budget?.url || '';
      return {title: value(r.desc), url: budgetUrl, body: `<div class="box tip">원천 원장 내역입니다. 결재문서의 내용이나 열람 권한은 확인되지 않았습니다.</div><div class="kv">${fields.map(([label, v]) => `<b>${esc(label)}</b><span>${esc(v)}</span>`).join('')}</div><div class="acts">${r.docNo ? `<button class="btn primary" data-act="findDocNo" data-no="${esc(r.docNo)}" data-t="${esc(r.desc)}" data-date="${esc(r.date || '')}">결재문서 찾아 열기</button>` : `<button class="btn primary" data-act="findDocTitle" data-t="${esc(r.desc)}" data-date="${esc(r.date || '')}">결재문서 찾아 열기</button>`}${budgetUrl ? `<button class="btn" data-act="openUrl" data-url="${esc(budgetUrl)}" data-title="예실대비현황">예실대비현황 원본 열기</button>` : '<span class="muted">예실대비현황 원본 주소 확인 불가</span>'}<button class="btn" data-act="copy" data-v="${esc(copy).replace(/\n/g, '&#10;')}">원장 내역 복사</button><button class="btn" data-act="todoFromSel">할 일 추가</button></div><div id="docNoResult"></div>`};
    }
    if (sel.type === 'frame') return {title: sel.title, url: sel.url, body: ''};
    return {title: '', url: '', body: ''};
  }
  function docPane(d, kind, action, why) {
    const url = d.url || (action && action.url);
    const hist = S.routing ? (kind === 'distWaiting' ? S.routing.dist : kind === 'deptWaiting' ? S.routing.dept : []) : [];
    const rec = hist.length ? R.recommendRouting(d, hist, {target: kind === 'distWaiting' ? 'toDept' : 'toEmp', limit: 3}) : null;
    let recBox = '';
    if (['distWaiting', 'deptWaiting'].includes(kind)) {
      const label = kind === 'distWaiting' ? '배부 추천' : '접수 추천 담당자';
      if (!S.routing) recBox = `<div class="box tip"><b>${label}</b> <button class="btn sm" data-act="reloadRouting">처리 이력 읽고 추천 받기</button></div>`;
      else {
        const grp = rec && rec.group;
        recBox = `<div class="box tip"><b>${label}</b> <span class="muted">최근 180일 비슷한 문서 ${rec ? rec.similar : 0}건 기준</span>${grp ? `<div style="margin:4px 0">가장 비슷한 지난 문서는 <b>${grp.targets.length}곳</b>에 함께 ${kind === 'distWaiting' ? '배부' : '접수'}: ${esc(grp.targets.join(', '))}<div class="muted">${esc(grp.title)} · ${esc(grp.from)} · ${esc(String(grp.date).slice(0, 10))}</div></div>` : ''}${rec && rec.length ? rec.map(r => `<div>${esc(r.name)} <span class="pill ${r.level === '높음' ? 'ok' : 'low'}">${r.level === '높음' ? '가능성 높음' : '가능성 낮음'}</span><span class="muted">비슷한 ${r.of}건 중 ${r.count}건 · ${esc(r.reasons.join(', '))}</span>${r.examples[0] ? `<div class="muted">예: ${esc(r.examples[0].title)} (${esc(String(r.examples[0].date).slice(0, 10))})</div>` : ''}</div>`).join('') : '<div class="muted">제목 주제가 겹치는 처리 이력이 없습니다.</div>'}</div>`;
      }
    }
    const warn = d.unread ? '<div class="box warn">아직 열람하지 않은 문서입니다. 처리 창에 열면 그룹웨어에 열람으로 기록됩니다.</div>' : '';
    const title = d.title || (action && action.title) || '';
    return {title, url, body: `${why || ''}<div class="kv"><b>구분</b><span>${esc((S.a.approval.lists[kind] || {}).label || kind)}</span><b>문서번호</b><span>${esc(d.docNo || '-')}</span><b>보낸 곳</b><span>${esc(d.sender || '-')}</span><b>기안·담당</b><span>${esc([d.drafterDept, d.drafter, d.toEmp].filter(Boolean).join(' ') || '-')}</span><b>상태</b><span>${esc(d.status || '-')}</span><b>일시</b><span>${esc(d.date || '-')}</span><b>첨부</b><span>${d.attachments || 0}개</span>${action && action.deadline ? `<b>기한</b><span>${esc(action.deadline.date)}${action.deadline.time ? ' ' + esc(action.deadline.time) : ''} (${ddayText(action.deadline.dday)})</span>` : ''}</div>${recBox}${warn}${actsFor(url, {key: action ? action.key : `doc:${kind}:${d.docId}`, q: relatedQ(title), title})}<div id="caseFlow"></div><div class="box" id="extract">${extractHtml()}</div>`};
  }
  function actsFor(url, {key, q, title, unread, what, extra, primaryLabel} = {}) {
    return `<div class="acts">${url ? `<button class="btn primary" data-act="openUrl" data-url="${esc(url)}" data-title="${esc(title || '')}" ${unread ? `data-unread="1" data-what="${esc(what || '문서')}"` : ''}>${ic('ext')}${esc(primaryLabel || '원래 화면 열기')}</button>` : ''}${extra || ''}${key && !/data-act="markDone"/.test(extra || '') && typeof doneBtnHtml === 'function' && S.a ? doneBtnHtml(S.a.actions.find(a => a.key === key)) : ''}<button class="btn" data-act="todoFromSel">${ic('plus')}할 일에 추가</button>${q ? `<button class="btn" data-act="paneCaseFlow" data-q="${esc(q)}">${ic('doc')}사안 흐름</button><button class="btn" data-act="related" data-q="${esc(q)}">${ic('search')}관련 문서</button>` : ''}${key ? `<button class="btn icon" data-act="rowMenu" data-k="${esc(key)}" aria-label="더 보기" title="내일 다시 보기 · 숨기기 · 상관없음">${ic('more')}</button>` : ''}</div>`;
  }
  const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const extOf = name => (String(name).match(/\.([A-Za-z0-9]{1,5})$/) || [])[1]?.toLowerCase() || '';
  // Pictures inside the body (signatures, pasted images) need the login, which the script-less body frame cannot send.
  // Read them once here and hand them over as data. A failure only leaves that picture out.
  async function loadMailInline(html) {
    const urls = R.mailInlineImageUrls(html, location.origin);
    const got = {};
    if (!urls.length) return got;
    let budget = 12 * 1048576, next = 0;
    const until = Date.now() + 6000;
    // 한 번에 네 개씩만 읽고, 정한 시간이나 용량을 넘기면 더 시작하지 않는다.
    const worker = async () => {
      while (next < urls.length && Date.now() < until && budget > 0) {
        const u = urls[next++];
        try { const d = await GW.mailInlineImage(u); if (d.length <= budget) { budget -= d.length; got[u] = d; } } catch {}
      }
    };
    await Promise.race([Promise.all([worker(), worker(), worker(), worker()]), new Promise(done => setTimeout(done, 6500))]);
    return {...got};
  }
  // Attachments: read once for mails already read (no state change); unread mails need consent.
  async function loadMailDetail(m, allowMarkRead = false) {
    S.mailDet = S.mailDet || {}; S.mailDetBusy = S.mailDetBusy || {};
    if (S.mailDet[m.uid] && !S.mailDet[m.uid].error) return S.mailDet[m.uid];
    if (S.mailDetBusy[m.uid]) return S.mailDetBusy[m.uid];
    const owner = currentKey, epoch = S.apEpoch, busy = S.mailDetBusy;
    const request = Promise.resolve().then(async () => {
      try {
        const r = await GW.mailDetail({uid: m.uid, seen: m.seen === true, allowMarkRead});
        if (r && r.html && typeof loadMailInline === 'function') r.inline = await loadMailInline(r.html);
        if (owner !== currentKey || epoch !== S.apEpoch) return r;
        S.mailDet[m.uid] = r;
        // 본문과 그림을 들고 있으므로 오래된 것부터 비운다(다시 고르면 다시 읽는다. 이미 읽은 메일이라 상태는 바뀌지 않는다).
        for (const old of Object.keys(S.mailDet).slice(0, -30)) if (old !== String(m.uid)) delete S.mailDet[old];
        if (allowMarkRead) { m.seen = true; if (typeof renderMain === 'function') renderMain(); } // 목록의 안 읽음 표시와 개수도 바로 맞춘다
        return r;
      } catch (e) {
        if (owner !== currentKey || epoch !== S.apEpoch) return {error: e.message};
        S.mailDet[m.uid] = {error: e.message};
        return S.mailDet[m.uid];
      } finally {
        if (busy[m.uid] === request) delete busy[m.uid];
        if (owner === currentKey && epoch === S.apEpoch && S.sel && (S.sel.uid === m.uid || (S.sel.key || '').endsWith(':' + m.uid))) renderPane();
      }
    });
    busy[m.uid] = request;
    return request;
  }
  // The groupware's own document viewer (HWP·PDF·엑셀 등), same request the mail read view makes.
  async function downloadMailFile(uid, i, btn) {
    const c = S.mailDet && S.mailDet[uid];
    const f = c && c.files[i];
    if (!f) return false;
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span> 받는 중'; }
    try {
      const blob = await GW.mailAttachment({uid, sn: f.sn, account: c.account});
      GW.saveBlob(blob, f.name);
      if (btn) { btn.innerHTML = `${ic('check')}받음`; }
      return true;
    } catch (e) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${ic('down')}다시 받기`; }
      toast(`"${f.name}"${typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(f.name), '을를').slice(-1) : '을(를)'} 받지 못했습니다: ${e.message}. "메일 원문 열기"에서 받을 수 있습니다.`);
      return false;
    }
  }
  function mailFilesBox(m) {
    S.mailDet = S.mailDet || {};
    const c = S.mailDet[m.uid];
    if (!c) {
      // v1.98.4: 안 읽은 메일도 창을 열면 같은 방식으로 본문을 바로 보인다(그룹웨어 원래 화면처럼 이때 읽음으로 바뀐다). 예전에는 버튼을 눌러야 해서 메일마다 모양이 달랐다.
      setTimeout(() => loadMailDetail(m, !m.seen), 0);
      return `<div class="sec"><div class="sh">${ic('mail')}본문·첨부파일</div><div class="sk"></div><div class="sk" style="width:70%"></div></div>`;
    }
    if (c.error) return `<div class="sec"><div class="sh">${ic('clip')}첨부파일</div><div class="box errb" style="margin-top:0">본문과 첨부를 불러오지 못했습니다(${esc(c.error)}). <button class="btn sm" data-act="mailDetailRetry" data-uid="${esc(m.uid)}" data-box="${esc(m.box)}">다시 시도</button></div></div>`;
    const n = c.files.length + c.bigFiles.length;
    const fileRow = (name, size, btn) => `<div class="file"><span class="ext ${esc(extOf(name))}">${esc((extOf(name) || 'file').toUpperCase().slice(0, 4))}</span><div class="nm"><b title="${esc(name)}">${esc(name)}</b><span>${esc(size)}</span></div>${btn}</div>`;
    const rows = [
      ...c.files.map((f, i) => fileRow(f.name, kb(f.size), `${c.account ? `<button class="btn sm ghost" data-act="pvFile" data-uid="${esc(m.uid)}" data-i="${i}" title="내려받지 않고 바로 보기">${ic('eye')}미리보기</button>` : ''}<button class="btn sm" data-act="dlFile" data-uid="${esc(m.uid)}" data-i="${i}">${ic('down')}받기</button>`)),
      ...c.bigFiles.map(f => fileRow(f.name, `${f.size} · 대용량${c.bigUntil ? ` · ${c.bigUntil}까지 받을 수 있음` : ''}`, (paneUrlSafe(f.href) ? `<a class="btn sm" href="${esc(paneUrlSafe(f.href))}" target="_blank" rel="noopener">${ic('down')}받기</a>` : ''))),
    ];
    if (!n) return '';
    return `<div class="sec"><div class="sh">${ic('clip')}첨부파일 ${n}개${c.files.length > 1 ? `<button class="btn sm" data-act="dlAll" data-uid="${esc(m.uid)}" style="margin-left:auto">${ic('down')}모두 받기</button>` : ''}</div><div class="files">${rows.join('')}</div></div>`;
  }
  function mailPane(m, action, why) {
    if (!m) return {title: action ? action.title : '메일', url: S.a.mail.url, body: actsFor(S.a.mail.url, {key: action && action.key, title: '받은메일함', primaryLabel: '받은메일함 열기'})};
    const ur = m.seen ? '' : 'data-unread="1" data-what="메일"';
    const c = S.mailDet && S.mailDet[m.uid];
    const ready = !!(c && !c.error);
    if (m.stub && ready) { m.subject = m.subject || c.subject; m.from = m.from || c.from; m.date = m.date || c.date || ''; m.seen = true; }
    const people = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s*,\s*/g, ', ').trim();
    const clip = s => s.length > 90 ? s.slice(0, 90) + '…' : s;
    const to = ready ? people(c.to) : '', cc = ready ? people(c.cc) : '';
    const mailUrl = (c && c.readUrl) || (action && action.url) || S.a.mail.url;
    // 본문은 처리 창 아래쪽의 스크립트가 막힌 틀에 원래 모양대로 싣는다. 문서는 한 번만 만들어 둔다.
    if (ready && !c.view) c.view = R.mailBodyDoc({html: c.html, plain: c.plain || c.text, inline: c.inline, origin: location.origin});
    const view = ready ? c.view : null;
    const notes = view ? [c.wasUnread && !m.stub ? '안 읽은 메일이라 열면서 그룹웨어에서 읽음으로 바뀌었습니다.' : '', view.tooLong || c.htmlTooLong ? '본문이 너무 길어 글자만 보여 드립니다. 원래 모양은 원문 화면에서 확인하세요.' : '', view.missing ? `본문 그림 ${view.missing}개를 불러오지 못했습니다. 원문 화면에서 확인하세요.` : ''].filter(Boolean) : [];
    const state = [m.stub && !ready ? '' : m.seen ? '읽음' : '안 읽음', m.answered ? '답장함' : '', m.forwarded ? '전달함' : ''].filter(Boolean).join(' · ');
    const kv = `<div class="kv"><b>보낸 사람</b><span>${esc(m.from)} <span class="muted">${esc(m.fromEmail)}</span></span>${to ? `<b>받는 사람</b><span title="${esc(to)}">${esc(clip(to))}</span>` : ''}${cc ? `<b>참조</b><span title="${esc(cc)}">${esc(clip(cc))}</span>` : ''}<b>받은 시각</b><span>${esc(String(m.date || '').slice(0, 16))}${state ? ' · ' + state : ''}</span></div>`;
    const sm = ready ? ' sm' : '';
    const replyBtn = `<button class="btn${sm} ${ready ? 'primary' : ''}" data-act="openUrl" data-url="${esc(GW.links.compose('re', m))}" data-title="답장: ${esc(m.subject)}" ${ur} title="받는 사람·제목이 채워진 답장 창이 열립니다. 실제 발송은 그 창에서 보내기를 눌러야 처리됩니다.">${ic('mail')}답장 쓰기</button>`;
    const reply = `<button class="btn${sm}" data-act="openUrl" data-url="${esc(GW.links.compose('reall', m))}" data-title="전체 답장: ${esc(m.subject)}" ${ur}>전체 답장</button><button class="btn${sm}" data-act="openUrl" data-url="${esc(GW.links.compose('fw', m))}" data-title="전달: ${esc(m.subject)}" ${ur}>전달</button>`;
    const draftBtn = `<button class="btn${sm}" data-act="mailToDraft" data-uid="${esc(m.uid)}" title="메일 내용을 바탕으로 기안문 서식을 결재 직전 상태로 자동 완성합니다">${ic('doc')}${ready ? '메일로 기안' : '이 메일로 기안문 작성'}</button>`;
    const flowBtn = relatedQ(m.subject) ? `<button class="btn${sm}" data-act="paneCaseFlow" data-q="${esc(relatedQ(m.subject))}" title="같은 사안의 문서·메일을 시간순으로 모아 봅니다">${ready ? '' : ic('doc')}사안 흐름</button>` : '';
    const moreBtn = action ? `${typeof doneBtnHtml === 'function' ? doneBtnHtml(action, 'btn' + sm) : ''}<button class="btn${sm} icon" data-act="rowMenu" data-k="${esc(action.key)}" aria-label="더 보기">${ic('more')}</button>` : '';
    const openOrigBtn = c && c.readUrl
      ? `<button class="btn${sm} ${ready || S.pane.url === c.readUrl ? '' : 'primary'}" data-act="openUrl" data-url="${esc(c.readUrl)}" data-title="메일 원문: ${esc(m.subject)}" title="그룹웨어의 메일 화면을 이 창에 엽니다">${ic('ext')}${ready ? '원문 화면' : '원문 화면 열기'}</button>`
      : `<button class="btn${sm} ${ready ? '' : 'primary'}" data-act="mailOpenItem" data-box="${esc(m.box || '')}" data-uid="${esc(m.uid)}">${ic('ext')}${ready ? '원문 화면' : '원문 화면 열기'}</button>`;
    if (ready) return {title: m.subject || '(제목 없음)', url: mailUrl, mailBody: {key: `${m.uid}:${view.kind}:${view.doc.length}`, doc: view.doc}, body: `${why || ''}${kv}
${notes.map(t => `<div class="muted" style="margin-top:6px;font-size:13px">${ic('alert')} ${esc(t)}</div>`).join('')}
<div class="acts">${replyBtn}${reply}${draftBtn}${flowBtn}${openOrigBtn}${moreBtn}</div>
${mailFilesBox(m)}
<div id="caseFlow"></div>`};
    return {title: m.subject || '(제목 없음)', url: mailUrl, body: `${why || ''}${kv}
<div class="body-text open" style="max-height:120px">${esc((m.preview || '').replace(/대용량 파일첨부[\s\S]*?보관\)/, '').trim()) || '미리보기 없음'}</div>
${mailFilesBox(m)}
<div class="acts">${openOrigBtn}${replyBtn}${draftBtn}${reply}${flowBtn}${moreBtn}</div>
<div id="caseFlow"></div>
<p class="muted" style="margin-top:10px">답장 버튼을 누르면 받는 사람·제목이 채워진 채 열리고, 실제 발송은 그룹웨어 화면에서 "보내기"를 눌러야 처리됩니다.${m.seen ? '' : ' 안 읽은 메일은 답장 창을 열 때 읽음으로 바뀔 수 있어 먼저 묻습니다.'}</p>`};
  }
  function searchPane(it) {
    if (!it) return {title: '검색 결과를 찾을 수 없습니다', url: '', body: ''};
    const kw = (S.sel && S.sel.kw) || (S.search.res && S.search.res.keyword);
    if (it.type === 'doc' || it.type === 'board') {
      const dl = R.extractAllDeadlines(it.text || '').filter(x => x.dday >= -1);
      const meta = it.type === 'doc' ? `<b>문서번호</b><span>${esc(it.docNo)}</span><b>양식</b><span>${esc(it.form)}</span><b>기안</b><span>${esc(it.dept)} ${esc(it.drafter)}</span><b>일자</b><span>${esc(ymd8(it.date))}</span>` : `<b>게시판</b><span>${esc(it.catTitle)}</span><b>작성</b><span>${esc(it.writer)}</span><b>등록</b><span>${esc(it.date)}</span>`;
      return {title: it.title, url: it.url, body: `<div class="kv">${meta}<b>첨부</b><span>${it.files.map(f => esc(f.name)).join('<br>') || '-'}</span></div>${it.type === 'board' && dl.length ? `<div class="box tip"><b>본문 기한</b> ${dl.map(d => `<span class="pill ${d.dday <= 1 ? 'solid' : 'medium'}" title="${esc(d.context)}">${esc(d.date.slice(5))} ${ddayText(d.dday)}</span>`).join('')}</div>` : ''}${it.type === 'board' ? `<div class="box"><b>본문 미리보기</b> <span class="muted">열람 기록 없음</span><div class="pv">${hl((it.text || it.snippet || '').slice(0, 4000), kw)}</div></div>` : ''}${actsFor(it.url, {q: relatedQ(it.title), title: it.title})}<div id="caseFlow"></div><div class="box" id="extract">${extractHtml()}</div>`};
    }
    if (it.type === 'file') return {title: it.name, url: it.url, body: `<div class="kv"><b>출처</b><span>${esc(it.parent)}</span><b>올린 사람</b><span>${esc(it.owner)}</span><b>일자</b><span>${esc(it.date)}</span><b>크기</b><span>${won(it.size)} B</span></div>${actsFor(it.url, {q: relatedQ(it.parent), title: it.name})}<div class="box tip">첨부파일 미리보기(그룹웨어 문서 뷰어)가 열립니다.</div>`};
    if (it.type === 'mail') return mailPane({uid: it.uid, box: it.box || 'INBOX', subject: it.subject, from: it.from, fromEmail: '', date: it.date || '', preview: it.snippet || '', stub: true}, null, '');
    return {title: it.title || it.name, url: '', body: `<div class="box">${esc(it.snippet || '')}</div>`};
  }
  // 받은메일함 목록에 없는 메일(다른 메일함·검색 결과)도 본문을 읽어 같은 창으로 보이기 위한 임시 기록. 제목·보낸 사람은 본문을 읽은 뒤 채운다.
  const mailStub = r => r && r.uid ? {uid: String(r.uid), box: r.box || 'INBOX', subject: '', from: '', fromEmail: '', date: '', preview: '', stub: true} : null;
  const findDoc = (kind, id) => ((S.a.approval.lists[kind] || {}).docs || []).find(d => d.docId === id);
  const findMail = (box, uid) => [...(S.raw.data.mail?.inbox.records || []), ...(S.raw.data.mail?.otherUnseen || [])].find(m => (!box || m.box === box) && m.uid === uid);

  function selectAction(key, {keepPane = false, openDocument = false} = {}) {
    if (!keepPane && S.sel && S.sel.key === key) {
      if (!leavePane()) return;
      S.sel = null; S.pane.url = ''; S.pane.expanded = false;
      if (S.view === 'today') {
        root.querySelectorAll('.row.sel').forEach(r => r.classList.remove('sel'));
        renderNav();
      } else renderMain();
      renderPane();
      return;
    }
    if (!keepPane && S.sel && S.sel.key !== key && !leavePane()) return;
    S.sel = {type: 'action', key};
    if (!keepPane) { S.pane.url = ''; S.pane.extract = null; S.pane.preview = null; }
    if (S.newKeys.delete(key)) saveLocal();
    const x = selectedAction();
    if (x && x.type === 'doc' && ['distWaiting', 'deptWaiting'].includes(x.ref.kind) && !S.routing) loadRouting().then(() => renderPane());
    if (!keepPane && openDocument && x && x.type === 'doc') { if (!x.url) { toast('문서 원본 주소를 확인하지 못했습니다.'); renderPane(); return; } if (openUrl(x.url, {title: x.title}) && x.ref?.kind === 'myReceipt') prepareMyReceipt(S.pane.url, x.ref.docId); return; }
    if (S.view === 'today') { root.querySelectorAll('.row.sel').forEach(r => r.classList.remove('sel')); const row = root.querySelector(`.row[data-k="${CSS.escape(key)}"]`); if (row) { row.classList.add('sel'); row.querySelector('.bdg.new')?.remove(); setTimeout(() => row.scrollIntoView({block: 'nearest'}), 50); } renderNav(); }
    else if (S.view !== 'home') renderMain();
    renderPane();
  }
  // 실제로 열었으면 true. 호출하는 쪽은 false면 화면에 아무것도 쓰지 말고 멈춘다.
  // 안 읽은 문서·메일을 열면 그룹웨어에 읽음으로 남는다. 결재를 이어서 처리할 때 매번 묻는 것이 번거로우면 설정에서 끌 수 있다(기본은 묻기).
  function readMarkOk(text) {
    if (S.settings && S.settings.readMarkConfirm === false) return true;
    return confirm(text + '\n\n(이 확인은 설정 > 화면·알림에서 끌 수 있습니다.)');
  }
  // 처리 창·첨부 링크·비서 대화의 대용량 첨부에 넣어도 되는 주소인지 본다: 같은 출처, https 그룹웨어 하위 도메인, 내부 Synap 문서 보기만.
  // 수집기(collector.browser.js 의 첨부 미리보기 주소 검사)와 같은 기준이다. 한쪽을 바꾸면 다른 쪽도 바꾼다(시험 url-rule-parity 가 본다). 통과하면 절대 주소, 아니면 ''.
  // 브라우저 밖(시험)처럼 URL·location 이 없으면 javascript:·data:·vbscript: 만 막고 받은 값을 그대로 돌려준다.
  // 상대 주소는 iframe·링크가 쓰는 문서 기준 주소(baseURI)로 푼다.
  const paneBase = () => (typeof document !== 'undefined' && document.baseURI) || (typeof location !== 'undefined' ? location.href : '');
  function paneUrlSafe(url, base) {
    if (!url) return '';
    const raw = String(url).trim();
    if (/^(?:javascript|data|vbscript):/i.test(raw)) return '';
    if (!(typeof URL === 'function' && typeof location !== 'undefined' && location.origin)) return url;
    try {
      const p = new URL(raw, base || location.origin);
      const ok = /^https?:$/.test(p.protocol) && !p.username && !p.password && (p.origin === location.origin || /^https:\/\/(?:[a-z0-9-]+\.)*amaranth10\.co\.kr$/i.test(p.origin) || (/^http:\/\/10\.\d+\.\d+\.\d+(?::\d+)?$/i.test(p.origin) && /SynapDocViewServer/i.test(p.pathname)));
      return ok ? p.href : '';
    } catch { return ''; }
  }
  function openUrl(url, {title = '', unread = false, what = '문서'} = {}) {
    if (!url) return false;
    const safe = paneUrlSafe(url);
    if (!safe) { if (typeof toast === 'function') toast('허용되지 않은 주소는 열지 않습니다.'); return false; }
    url = safe;
    // 같은 화면이어도 입력 중이면 묻는다. 버리기로 했으면 새로 열어 자동 기입이 사용자의 입력 위에 쓰지 않게 한다.
    const discard = !!(S.pane.dirty && S.pane.url === url);
    if (unread && !(typeof readMarkOk === 'function' ? readMarkOk : confirm)(`아직 읽지 않은 ${what}입니다. 처리 창에 열면 그룹웨어에 읽음(열람)으로 기록될 수 있습니다. 열까요?`)) return false;
    if (!leavePane()) return false;
    if (!S.pane.url || !S.pane.originalBack) S.pane.originalBack = {sel: S.sel, view: S.view};
    if (discard) S.pane.mounted = '';
    if (!S.sel) S.sel = {type: 'frame', title: title || '그룹웨어 화면', url};
    S.pane.url = url; S.pane.extract = null;
    S.pane.expanded = true;
    renderPane();
    return true;
  }
  // Leave the original screen only after protecting unsaved input. Preview has its own non-detaching return.
  function returnFromOriginalScreen() {
    if (!S.pane.url) return false;
    if (S.pane.previewBack) return returnFromAttachmentPreview();
    if (!leavePane()) return false;
    const back = S.pane.originalBack;
    S.sel = back ? back.sel : (S.sel && S.sel.type === 'frame' ? null : S.sel);
    if (back) S.view = back.view;
    delete S.pane.originalBack;
    S.pane.url = ''; S.pane.expanded = false; S.pane.tall = false; S.pane.extract = null;
    render();
    return true;
  }
  // Keep the original mail iframe mounted while an attachment viewer is open: detaching it loses unsaved editor input.
  function enterAttachmentPreview(url) {
    if (!url || S.pane.previewBack) return false;
    // R2: 주소를 먼저 확인한다. 통과 못 하면 원래 화면을 숨기거나 상태를 바꾸지 않고 실패로 돌려준다.
    if (!paneUrlSafe(url, paneBase())) { if (typeof toast === 'function') toast('허용되지 않은 주소는 열지 않습니다.'); return false; }
    const frame = $('#frame');
    const original = frame && frame.querySelector('iframe');
    original?.__wcCheckDirty?.();
    S.pane.previewBack = {url: S.pane.url, mounted: S.pane.mounted, expanded: S.pane.expanded, dirty: S.pane.dirty, frame: original};
    if (original) original.hidden = true;
    S.pane.url = url; S.pane.extract = null; S.pane.expanded = true;
    renderPane();
    return true;
  }
  function returnFromAttachmentPreview() {
    const back = S.pane.previewBack;
    if (!back) return false;
    const frame = $('#frame');
    const preview = frame && frame.querySelector('iframe[data-pane-preview="1"]');
    if (preview) preview.remove();
    if (back.frame) back.frame.hidden = false;
    Object.assign(S.pane, {url: back.url, mounted: back.mounted, expanded: back.expanded, dirty: back.dirty});
    delete S.pane.previewBack;
    renderPane();
    return true;
  }
  // Would opening this item record a read/열람 in the groupware?
  function marksRead(x) {
    if (!x) return false;
    if (x.type === 'doc') { const d = findDoc(x.ref?.kind, x.ref?.docId); return !!(d && d.unread); }
    if (x.type === 'notice') return true;
    if (x.type === 'mail') { const m = findMail(x.ref?.box, x.ref?.uid); return !!(m && !m.seen); }
    return false;
  }
  async function openItem(x) {
    const what = x.type === 'mail' ? '메일' : x.type === 'notice' ? '게시글' : '문서';
    if (x.type === 'mail') {
      const m = findMail(x.ref?.box, x.ref?.uid);
      if (!m) { openUrl(x.url || S.a.mail.url, {title: x.title, unread: marksRead(x), what}); return; }
      const c = S.mailDet && S.mailDet[m.uid];
      if (c && c.readUrl) {
        openUrl(c.readUrl, {title: `메일: ${m.subject}`, unread: marksRead(x), what});
        return;
      }
      if (!m.seen && !(typeof readMarkOk === 'function' ? readMarkOk : confirm)('아직 읽지 않은 메일입니다. 메일을 열면 그룹웨어에 읽음으로 표시됩니다. 열까요?')) return;
      try {
        await loadMailDetail(m, true);
        const det = S.mailDet && S.mailDet[m.uid];
        if (det && det.readUrl) { openUrl(det.readUrl, {title: `메일: ${m.subject}`, unread: false, what}); return; }
        toast(`이 메일의 원문 화면을 열지 못했습니다${det && det.error ? `(${det.error})` : ''}. 받은메일함을 대신 엽니다.`);
      } catch (err) { toast(`메일 원문을 불러오지 못했습니다: ${err.message}`); }
      openUrl(x.url || S.a.mail.url, {title: x.title, what});
      return;
    }
    openUrl(x.url, {title: x.title, unread: marksRead(x), what});
  }
  function openWindow(url, x) {
    let cleanUrl = '';
    try { const p = new URL(String(url || ''), location.origin); if (/^https?:$/.test(p.protocol) && (p.origin === location.origin || /^https:\/\/(?:[a-z0-9-]+\.)*amaranth10\.co\.kr$/i.test(p.origin))) cleanUrl = p.href; } catch {}
    if (!cleanUrl) { toast('허용되지 않은 주소는 열지 않습니다.'); return; }
    const d = x && x.type === 'doc' ? findDoc(x.ref?.kind, x.ref?.docId) : null;
    if (d && d.unread && !(typeof readMarkOk === 'function' ? readMarkOk : confirm)('아직 열람하지 않은 문서입니다. 새 창으로 열면 열람으로 기록됩니다. 열까요?')) return;
    const m = x && x.type === 'mail' ? findMail(x.ref?.box, x.ref?.uid) : null;
    if (m && !m.seen && !(typeof readMarkOk === 'function' ? readMarkOk : confirm)('아직 읽지 않은 메일입니다. 새 창으로 열면 그룹웨어에 읽음으로 표시됩니다. 열까요?')) return;
    window.open(cleanUrl, '_blank', 'noopener');
  }
  // ---------- Smart Auto-Submission & Auto-Fill Service Engine ----------
  // 메일로 기안: 결과보고·계획서와 같은 기안 엔진(제목·기본항목·기록물철·결재선·한글 본문)을 쓴다.
  // 본문 편집기는 한글(HWP) 웹 편집기라 contentEditable로는 들어가지 않으므로 putBody(HwpCtrl)로 넣는다.
  async function mailToDraft(uid) {
    const m = findMail('INBOX', uid) || [...(S.raw.data.mail?.inbox.records || []), ...(S.raw.data.mail?.otherUnseen || [])].find(x => x.uid === uid);
    if (!m) { toast('메일 정보를 찾을 수 없습니다.'); return; }
    const cleanSubj = String(m.subject || '').replace(/^\s*((re|fw|fwd|전달|회신|답장)\s*:\s*)+/i, '').replace(/^\s*\[[^\]]{0,12}\]\s*/, '').trim();
    const title = ((await askText('메일로 기안', '기안 제목 (확인·수정)', cleanSubj)) || '').trim();
    if (!title) return;
    const det = S.mailDet && S.mailDet[uid];
    // 요청 요지: 첨부 파일 이름·인사말·서명·이전 메일 인용을 빼고, 요청 낱말이 있는 문장을 우선 고른다
    const raw = String((det && det.text) || m.preview || '')
      .replace(/대용량 파일첨부[\s\S]*?보관\)/, ' ')
      .split(/보내는\s*사람\s*:|-{3,}\s*Original|From:\s/i)[0]
      .replace(/[^\s()]+\.(hwpx?|pdf|xlsx?|xls|docx?|pptx?|zip|jpe?g|png|hwp)\s*\([\d.,]+\s*[KMG]?B\)/gi, ' ')
      .replace(/\s+/g, ' ').trim();
    const sents = raw.split(/(?<=[.!?。]|니다|세요|드려요|해요)\s+/).map(x => x.trim()).filter(x => x.length > 4 && !/^(안녕|수고|감사|고맙)/.test(x) && !/(T\.|☎|직통|내선|사무실)\s*\d/.test(x));
    const ask = sents.filter(x => /요청|부탁|제출|회신|검토|작성|협조|바랍니다|주시기|주세요|드려요|전달/.test(x));
    const gist = (ask.length ? ask : sents).slice(0, 2).join(' ').slice(0, 140);
    const when = String(m.date || '').slice(0, 10).split('-').map(Number);
    const ymd = when.length === 3 && when[0] ? `${when[0]}. ${when[1]}. ${when[2]}.` : '';
    const lines = [
      `1. ${m.from || '발신자'}${ymd ? `(${ymd})` : ''} 메일(제목: ${cleanSubj})과 관련입니다.`,
      `2. 위 메일과 관련하여 다음과 같이 추진하고자 합니다.`,
      `  가. 요청 내용: ${gist || '(메일의 요청 사항을 적으세요)'}`,
      '  나. 추진 내용: ',
      '  다. 추진 일정: ',
      '  라. 소요 예산: ',
      '',
      '붙임  관련 메일 1부.  끝.',
    ];
    const meta = R.predictDraftMeta(patModel(), {title});
    const fr = await openDraftFrame('mg_20160303185413307', '일반기안문', `새 기안: ${title}`);
    if (!fr) { toast('기안 화면을 열지 못했습니다. 잠시 후 다시 시도하세요.'); return; }
    const steps = await fillDraft(fr, {title, meta, body: {text: lines.join('\r\n'), lines, hang: lines.map(() => false)}});
    showDraftReport(title, steps, ['본문은 메일에서 뼈대만 만들었습니다. 추진 내용·일정·예산은 직접 채우세요.', ...(meta.confidence === 'similar' ? ['기록물철은 제목이 비슷한 과거 문서를 보고 골랐습니다. 맞는지 확인하세요.'] : meta.binder ? [] : ['기록물철을 정하지 못했습니다. 직접 고르세요.']), '메일 원문을 붙임으로 넣으려면 메일을 PDF로 저장해 첨부하세요.']);
  }

  
  // 근태 빠른 신청은 attendance/request.js (값을 먼저 묻고 신청서를 채움)
  // 다른 영역(비서 대화)이 읽어 온 메일 본문을 같은 곳에 남겨 처리 창이 다시 읽지 않게 한다(R2: S.mailDet 은 결재·메일 영역만 바꾼다).
  function mailDetRemember(uid, r) { S.mailDet = S.mailDet || {}; S.mailDet[uid] = r; }
