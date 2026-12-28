// GW 비서 · 메일 처리 창의 기능 줄: 그룹웨어 원래 메일 화면 위쪽에 있는 버튼을 같은 묶음으로 보인다.
// 읽음·안읽음, 중요, 이동, 인쇄, PC에 저장, 주고받은메일은 여기서 처리한다. 삭제·스팸신고·수신차단·내보내기·부가기능은
// 원래 메일 창을 처리 창에 열고 그 버튼을 눌러 준다(지울지 정하는 확인창은 그룹웨어 것이고, 비서는 답하지 않는다).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // 이전·다음의 기준이 되는 목록. '안 읽음'만 볼 때 열어 본 메일이 목록에서 빠져도 차례를 잃지 않게, 메일을 연 때의 순서를 들고 있는다.
  const MAIL_NAV = {sel: null, list: [], keep: false};
  const mailRowOf = el => ({act: el.dataset.act, box: el.dataset.box || '', uid: el.dataset.uid});
  function mailNavAt(uid) {
    if (MAIL_NAV.sel !== S.sel) {
      MAIL_NAV.sel = S.sel;
      if (!MAIL_NAV.keep) MAIL_NAV.list = S.view === 'mail' ? [...$('#main').querySelectorAll('[data-act="selMail"],[data-act="selMailSearch"]')].map(mailRowOf) : [];
      MAIL_NAV.keep = false;
    }
    const i = MAIL_NAV.list.findIndex(x => x.uid === String(uid));
    return i < 0 ? null : {prev: MAIL_NAV.list[i - 1] || null, next: MAIL_NAV.list[i + 1] || null};
  }
  const MAIL_ORIG = {del: '삭제', spam: '스팸신고', block: '수신차단', exp: '내보내기', etc: '부가기능'};
  function mailToolsHtml(m, c) {
    const u = esc(m.uid), b = esc(c.box || m.box || 'INBOX'), flagged = c.flagged === true;
    const btn = (act, label, icon, title, extra = '') => `<button type="button" class="btn sm" data-act="${act}" data-uid="${u}" data-box="${b}" title="${esc(title)}" ${extra}>${icon ? ic(icon) : ''}${esc(label)}</button>`;
    // 원래 메일 창 주소를 만들지 못한 메일은 그 창에서 하는 버튼을 누를 수 없다. 감추지 않고 까닭을 적는다.
    const full = /callComp=UDAP006/.test(c.readUrl || '');
    const orig = (k, icon, title) => btn('mailOrig', MAIL_ORIG[k], icon, full ? title : '이 메일은 원래 메일 창을 바로 열 수 없습니다. 받은메일함에서 처리하세요.', `data-v="${k}"${full ? '' : ' disabled'}`);
    const grp = (label, ...items) => `<span class="mt-g" role="group" aria-label="${label}">${items.join('')}</span>`;
    const nav = mailNavAt(m.uid), step = (k, label) => btn('mailStep', label, '', k === 'prev' ? '목록에서 바로 위 메일을 엽니다' : '목록에서 바로 아래 메일을 엽니다', `data-v="${k}"${nav && nav[k] ? '' : ' disabled'}`);
    return `<div class="acts mail-tools" role="toolbar" aria-label="그룹웨어 메일 기능">${
      grp('읽음 표시', btn('mailSeen', '읽음', '', '그룹웨어에 읽음으로 표시합니다', `data-v="seen"${m.seen ? ' disabled' : ''}`), btn('mailSeen', '안읽음', '', '그룹웨어에 미확인 상태로 되돌립니다', `data-v="unseen"${m.seen ? '' : ' disabled'}`))}${
      grp('지우기와 차단', orig('del', '', '그룹웨어의 삭제 확인창을 엽니다. 거기서 고르기 전에는 지워지지 않습니다'), orig('spam', '', '그룹웨어의 스팸신고 확인창을 엽니다'), orig('block', '', '보낸 사람을 수신차단할지 묻는 그룹웨어 확인창을 엽니다'))}${
      grp('정리', `<button type="button" class="btn sm" data-act="mailMove" data-uid="${u}" data-box="${b}" title="다른 메일함으로 옮깁니다" aria-haspopup="menu">이동${ic('chev')}</button>`, btn('mailFlag', flagged ? '중요 해제' : '중요', 'star', flagged ? '중요 표시를 지웁니다' : '중요 메일로 표시합니다', `data-v="${flagged ? 'unflag' : 'flag'}" aria-pressed="${flagged}"`))}${
      grp('내보내기', btn('mailPrint', '인쇄', '', '이 메일을 인쇄합니다'), btn('mailSave', 'PC에 저장', '', '메일 원본을 파일로 내려받습니다'), orig('exp', '', '그룹웨어의 내보내기 창을 엽니다'))}${
      grp('더 보기', btn('mailThread', '주고받은메일', '', '이 메일과 주고받은 메일을 모아 봅니다'), orig('etc', '', '원래 메일 창의 부가기능(외국어 보기 등)을 엽니다'))}${
      nav ? `<span class="mt-g mt-nav" role="group" aria-label="메일 넘기기">${step('prev', '이전')}${step('next', '다음')}<button type="button" class="btn sm" data-act="closePane" title="메일 목록으로 돌아갑니다">목록</button></span>` : ''}</div>`;
  }
  // 누른 메일이 아직 그 창에 있는지. 기다리는 사이 다른 메일을 열었으면 그 화면을 건드리지 않는다.
  const mailToolNow = uid => { const m = paneMailRef(); return m && String(m.uid) === String(uid) ? m : null; };
  async function mailToolRun(el, fn) {
    if (el.disabled) return;
    el.disabled = true;
    try { await fn(); } catch (e) { toast(String((e && e.message) || e).slice(0, 160)); } finally { el.disabled = false; }
  }
  HOME_ACTS.mailSeen = (el, v) => mailToolRun(el, async () => {
    const uid = el.dataset.uid, sel = S.sel, owner = currentKey, seen = v === 'seen';
    await GW.mailMark({uid, op: v, box: el.dataset.box});
    if (owner !== currentKey) return;
    const m = findMail('', uid), c = S.mailDet && S.mailDet[uid];
    if (m) m.seen = seen;
    // 안 읽음으로 되돌린 메일은 이 창을 벗어났다가 다시 열 때 본문을 새로 읽어, 그룹웨어에도 다시 읽음으로 남게 한다.
    if (c) { c.wasUnread = false; c.unreadSel = seen ? null : mailToolNow(uid) ? S.sel : sel; } // 기다리는 사이 다시 열었으면 지금 연 것을 기준으로
    if (S.view === 'mail') renderMain();
    if (mailToolNow(uid)) { renderPane(); $(`#ph [data-act="mailSeen"][data-v="${seen ? 'unseen' : 'seen'}"]`)?.focus(); }
    toast(seen ? '읽음으로 표시했습니다.' : '미확인 상태로 되돌렸습니다.');
  });
  HOME_ACTS.mailFlag = (el, v) => mailToolRun(el, async () => {
    const uid = el.dataset.uid, owner = currentKey, on = v === 'flag';
    await GW.mailMark({uid, op: v});
    if (owner !== currentKey) return;
    const m = findMail('', uid), c = S.mailDet && S.mailDet[uid];
    if (m) m.flagged = on;
    if (c) c.flagged = on;
    if (mailToolNow(uid)) { renderPane(); $('#ph [data-act="mailFlag"]')?.focus(); }
    toast(on ? '중요 메일로 표시했습니다.' : '중요 표시를 지웠습니다.');
  });
  // 이동: 받은메일함과 내가 만든 메일함만 보인다. 휴지통·스팸메일함은 [삭제]·[스팸신고]로 보낸다.
  function mailMoveMenuHtml(pos, el) {
    const boxes = ((S.raw && S.raw.data && S.raw.data.mail && S.raw.data.mail.boxes) || []).filter(b => b && b.seq && !['SENT', 'DRAFTS', 'TRASH', 'SPAM'].includes(b.name) && b.name !== el.dataset.box);
    return `<div class="menu" data-stop="1" role="menu" aria-label="옮길 메일함" style="${esc(pos)}"><div class="mh">옮길 메일함</div>${boxes.map(b => `<div class="mi" role="menuitem" tabindex="-1" data-act="mailMoveTo" data-uid="${esc(el.dataset.uid)}" data-v="${esc(b.seq)}">${ic('inbox')}${esc(b.name === 'INBOX' ? '받은메일함' : b.name)}</div>`).join('') || '<div class="mh">옮길 수 있는 다른 메일함이 없습니다. 메일함은 그룹웨어 메일에서 만들 수 있습니다.</div>'}</div>`;
  }
  HOME_ACTS.mailMove = (el, v, e) => { e.stopPropagation(); if (S.menuOpen === 'mailMove') closeOverlay(); else { closeOverlay(); openMenu('mailMove', el); } };
  HOME_ACTS.mailMoveTo = async (el, v) => {
    const uids = el.dataset.uid.split(','), uid = uids[0], owner = currentKey;
    closeOverlay();
    try {
      const r = await GW.mailMark({uids, op: 'move', seq: v});
      if (owner !== currentKey) return;
      for (const id of uids) { const m = findMail('', id); if (m) m.gone = true; if (S.mailDet) delete S.mailDet[id]; if (typeof NAT === 'object') NAT.ids.delete(id); } // 새로 읽을 때까지 예전 자리에 남아 있지 않게
      // 옮기면 그룹웨어가 메일 번호를 새로 매긴다. 예전 번호를 든 검색 결과와 이전·다음 차례에서도 뺀다.
      const found = S.mailSearch && S.mailSearch.res && S.mailSearch.res.groups && S.mailSearch.res.groups.mail;
      if (found && Array.isArray(found.items)) found.items = found.items.filter(x => !uids.includes(x.uid));
      MAIL_NAV.list = MAIL_NAV.list.filter(x => !uids.includes(x.uid));
      if (mailToolNow(uid)) HOME_ACTS.closePane(); else if (S.view === 'mail') renderMain();
      toast(`메일${uids.length > 1 ? ` ${uids.length}통` : ''}을 '${r.to === 'INBOX' ? '받은메일함' : r.to}'(으)로 옮겼습니다.`);
      refresh({silent: true});
    } catch (err) { toast(String(err.message || err).slice(0, 160)); }
  };
  HOME_ACTS.mailSave = el => mailToolRun(el, async () => {
    const uid = el.dataset.uid, c = S.mailDet && S.mailDet[uid], m = mailToolNow(uid);
    const name = String((m && m.subject) || (c && c.subject) || '메일').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '메일';
    GW.saveBlob(await GW.mailFile({uid, box: el.dataset.box}), name + '.zip');
    toast('메일 원본을 내려받았습니다. 압축을 풀면 메일 파일(.eml)이 있습니다.');
  });
  // 인쇄: 본문은 화면에 보인 그대로(스크립트가 막힌 문서) 쓰고, 위에 제목과 주고받은 사람을 붙인다.
  function mailPrintDoc(m, c) {
    const row = (k, t) => t ? `<p style="margin:2px 0"><b>${k}</b> ${t}</p>` : '';
    const head = `<div style="margin:0 0 16px;padding:0 0 12px;border-bottom:1px solid #999"><h1 style="font-size:20px;margin:0 0 8px">${esc(m.subject || c.subject || '(제목 없음)')}</h1>${row('보낸 사람', esc(c.from || m.from))}${row('받는 사람', esc(c.to))}${row('참조', esc(c.cc))}${row('받은 시각', esc(String(m.date || c.date || '').slice(0, 16)))}${row('첨부', esc([...c.files, ...c.bigFiles].map(f => f.name).join(', ')))}</div>`;
    return c.view.doc.replace('</head><body>', () => '</head><body>' + head);
  }
  HOME_ACTS.mailPrint = el => {
    const c = S.mailDet && S.mailDet[el.dataset.uid], m = mailToolNow(el.dataset.uid);
    if (!c || !c.view || !m) { toast('본문을 읽은 뒤에 인쇄할 수 있습니다.'); return; }
    document.getElementById('bwyfgw-mail-print')?.remove();
    const f = document.createElement('iframe');
    f.id = 'bwyfgw-mail-print'; f.title = '메일 인쇄'; f.setAttribute('sandbox', 'allow-same-origin allow-modals'); f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:600px;border:0';
    f.addEventListener('load', () => { try { f.contentWindow.addEventListener('afterprint', () => setTimeout(() => f.remove(), 0)); f.contentWindow.focus(); f.contentWindow.print(); } catch { f.remove(); toast('인쇄 창을 열지 못했습니다. [원문 화면]의 인쇄 버튼을 쓰세요.'); } }, {once: true});
    f.srcdoc = mailPrintDoc(m, c); document.body.append(f);
  };
  HOME_ACTS.mailThread = el => mailToolRun(el, async () => {
    const uid = el.dataset.uid, box = $('#caseFlow');
    if (!box) return;
    box.innerHTML = '<div class="box"><span class="spin"></span> 주고받은 메일을 읽는 중…</div>';
    let html;
    try {
      const list = (await GW.mailThread(uid)).filter(x => x.uid !== String(uid)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
      html = `<div class="box tip"><b>주고받은 메일</b> <span class="muted">${list.length}건</span>${list.map(x => `<div class="trow"><span><span class="bdg tag">${x.box === 'SENT' ? '발신' : '수신'}</span> ${esc(x.subject || '(제목 없음)')} <span class="muted">(${esc(x.box === 'SENT' ? x.to : x.from)})</span></span><span class="muted nowrap">${esc(x.date.slice(0, 16))} <button class="btn sm ghost" data-act="selMail" data-uid="${esc(x.uid)}" data-box="${esc(x.box)}">열기</button></span></div>`).join('') || '<div class="muted u-mt-4px">이 메일 말고는 주고받은 메일이 없습니다.</div>'}</div>`;
    } catch (e) { html = `<div class="box warn" role="alert">주고받은 메일을 읽지 못했습니다: ${esc(e.message)}</div>`; }
    if (!mailToolNow(uid)) return;
    const now = $('#caseFlow'); if (now) { now.innerHTML = html; now.scrollIntoView({block: 'nearest'}); }
  });
  HOME_ACTS.mailStep = (el, v) => {
    const nav = mailNavAt(el.dataset.uid), to = nav && nav[v];
    if (!to || !leavePane()) return;
    MAIL_NAV.keep = true;
    HOME_ACTS[to.act === 'selMailSearch' ? 'selMailSearch' : 'selMail']({dataset: {box: to.box, uid: to.uid}});
    const again = $(`#ph [data-act="mailStep"][data-v="${v}"]`); (again && !again.disabled ? again : $('#ph [data-act="closePane"]'))?.focus();
  };
  // 원래 메일 창을 열고, 그 창의 도구줄이 뜨면 같은 버튼을 한 번 눌러 준다. 찾지 못하면 어디를 누를지 알린다.
  let mailOrigRun = 0;
  HOME_ACTS.mailOrig = async (el, v) => {
    const c = S.mailDet && S.mailDet[el.dataset.uid], label = MAIL_ORIG[v];
    if (!label || !c || !/callComp=UDAP006/.test(c.readUrl || '')) return;
    if (!openUrl(c.readUrl, {title: '메일 원문', fresh: true})) return;
    const run = ++mailOrigRun, url = S.pane.url, frame = $('#frame iframe'), shown = n => n && n.getClientRects().length > 0 && !n.disabled;
    const find = d => v === 'etc' ? d.querySelector('.etcOption button') : v === 'exp' ? d.querySelector('button img[src*="ic_export_m"]')?.closest('button') : [...d.querySelectorAll('button')].find(b => (b.textContent || '').trim() === label);
    for (let i = 0; i < 60; i++) {
      await wait(250);
      // 그 사이 창을 닫았거나 다시 열었으면 그만둔다(나중에 연 창의 삭제 버튼을 누르지 않게).
      if (run !== mailOrigRun || !frame || !frame.isConnected || S.pane.url !== url || $('#frame iframe') !== frame) return;
      let b = null; try { b = find(frame.contentDocument); } catch {}
      if (shown(b)) { b.click(); return; }
    }
    toast(`원래 메일 창 위쪽의 [${label}] 버튼을 눌러 주세요.`);
  };
