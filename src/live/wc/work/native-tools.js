// GW 비서 · 그룹웨어 기능 줄: 목록 화면마다 그룹웨어 원래 화면에 있는 버튼을 같은 자리, 같은 모양으로 한 줄에 보인다.
// 누르면 원래 화면을 처리 창에 열고, 고른 문서·메일을 번호로 찾아 똑같이 고른 뒤 그 화면의 버튼을 한 번 눌러 준다.
// 뒤에 뜨는 확인창·입력창은 그룹웨어 것이고 비서는 답하지 않는다. 고른 것이 정확히 맞지 않으면 누르지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const NAT = {key: '', ids: new Set(), run: 0};
  const natAp = page => `#/UC/UCA/UCA0000?specialLnb=Y&moduleCode=UC&menuCode=UCA&pageCode=${page}`;
  // 버튼: l 이름, b 원래 화면의 글자(다를 때), img 글자 없는 버튼의 그림, r 다른 화면, one 하나만, any 고르지 않아도 됨, win 새 창을 띄움, d 되돌리기 어려운 것
  const NAT_XLS = {l: '엑셀', img: 'ic_excel_save', any: 1};
  const NAT_BARS = {
    pending: {r: natAp('UCA2010'), g: [[{l: '일괄결재'}, {l: '연속결재', win: 1}]]},
    myReceipt: {r: natAp('UCA3021'), g: [[{l: '편철접수'}, {l: '재지정요청'}]]},
    deptWaiting: {r: natAp('UCA3022'), g: [[{l: '편철접수'}, {l: '담당자지정'}, {l: '재배부요청'}], [{l: '관내반송', d: 1}, {l: '문서폐기', d: 1}]]},
    distWaiting: {r: natAp('UCA3031'), g: [[{l: '배부처리'}, {l: '담당자지정'}, {l: '재발송요구', one: 1}], [{l: '문서폐기', d: 1}]]},
    sendWaiting: {r: natAp('UCA3011'), g: [[{l: '발송', one: 1}], [{l: '발송취소', one: 1, d: 1}]]},
    submitted: {r: natAp('UCA1020'), g: [[{l: '열람지정'}, {l: '재기안', one: 1}], [{l: '회수', one: 1, d: 1}]]},
    viewing: {r: natAp('UCA1040'), g: [[{l: '일괄열람'}]]},
    departmentDocs: {r: natAp('UCA4020'), g: [[{l: '추가재발송', one: 1}, {l: '재기안', one: 1}]]},
    mail: {r: '#/UD/UDA/UDA0000?specialLnb=Y&moduleCode=UD&menuCode=UDA&pageCode=UDA0020', g: [[{l: '읽음', op: 'seen'}, {l: '안읽음', op: 'unseen'}], [{l: '이동', op: 'move'}, {l: '중요', op: 'flag'}], [{l: '삭제', d: 1}, {l: '스팸신고', d: 1}, {l: '수신차단', d: 1}]]},
    bbs: {r: '', g: [[{l: '글쓰기', any: 1}, {l: '전체 읽음', b: '전체읽음', any: 1}]]},
    calendar: {r: '#/UE/UEA/UEA0000?specialLnb=Y&moduleCode=UE&menuCode=UEA&pageCode=UEA0000', g: [[{l: '주간', any: 1}, {l: '일간', any: 1}, {l: '목록', any: 1}, {l: '개인별주간', any: 1}], [{l: 'ToDo', any: 1}]], x: 1},
    resource: {r: '#/UK/UKA/UKA0000?specialLnb=Y&moduleCode=UK&menuCode=UKA&pageCode=UKA0000', g: [[{l: '월간', any: 1}, {l: '주간', any: 1}, {l: '목록', any: 1}], [{l: '필터', any: 1}]], x: 1},
    attendance: {r: '#/HP/HPD0220/HPD0220', name: '근무시간 현황', g: [[{l: '근태신청', r: '#/HP/HPD0110/HPD0110', b: ''}, {l: '대리신청', r: '#/HP/HPD0110/HPD0110', any: 1}], [{l: '연차 현황', r: '#/HP/HPD0550/HPD0550', b: ''}, {l: '연차변경이력', r: '#/HP/HPD0550/HPD0550', any: 1}]]},
    budget: {r: '#/HP/NPC2040/NCC0610', name: '예실대비현황', g: [[{l: '인쇄', img: 'icon-func-print', any: 1}, {l: '금액단위', b: '금액단위 처리설정', any: 1}], [{l: '결의서입력', r: '#/HP/NPC1030/NCA0020', b: ''}]]},
    people: {r: '#/UY/UYA/UYA0000?specialLnb=Y&moduleCode=UY&menuCode=UYA&pageCode=UYA1000', name: '내 연락처', g: [[{l: '연락처 추가', any: 1}]]},
    mytodo: {r: '#/UG/UGA/UGA0000', name: '업무관리', g: [[{l: 'ToDo 달력', r: '#/UE/UEA/UEA0000?specialLnb=Y&moduleCode=UE&menuCode=UEA&pageCode=UEA0000', b: ''}], [{l: '나의업무 이력', any: 1}, {l: '프로젝트별 업무', any: 1}]]},
  };
  const natName = bar => ({mail: '받은메일함', bbs: '그룹웨어 게시판', calendar: '그룹웨어 일정', resource: '그룹웨어 자원'}[bar] || NAT_BARS[bar].name || '그룹웨어 목록');
  // 화면이나 계정이 바뀌면 고른 것을 비운다. 목록에서 사라진 문서는 고른 것으로 세지 않는다.
  function natPicks(bar, all) {
    const key = currentKey + '|' + bar;
    if (NAT.key !== key) { NAT.key = key; NAT.ids.clear(); }
    if (all) for (const id of NAT.ids) if (!all.includes(id)) NAT.ids.delete(id);
    return [...NAT.ids];
  }
  function natLeave() { if (NAT.ids.size && !(S.view === 'mail' ? NAT.key.endsWith('|mail') : S.view === 'approval' && NAT.key.endsWith('|' + S.apTab))) NAT.ids.clear(); }
  const natBox = (id, on, label) => `<label class="task-pick nat-pick" data-act="${id ? 'natPick' : 'natAll'}" data-id="${esc(id)}"><input class="ck" type="checkbox" ${on ? 'checked' : ''} aria-label="${esc(label)}"></label>`;
  const natPickHtml = (id, title) => natBox(id, NAT.ids.has(id), '선택: ' + title);
  const natOneBox = () => { const s = new Set([...NAT.ids].map(id => (findMail('', id) || {}).box || '')); return s.size === 1 ? [...s][0] : ''; }; // 옮길 곳 목록에서 지금 메일함을 뺀다
  function natBtn(bar, g, i, b, n) {
    const free = b.any || b.r, only = bar === 'mail' && !b.op && NAT.away, off = !free && (!n || (b.one && n > 1) || only);
    const what = bar === 'mail' ? '메일' : '문서';
    const why = only && n ? '받은메일함의 메일만 고르면 쓸 수 있습니다' : free ? (b.r && b.b === '' ? '그룹웨어 화면을 엽니다' : '그룹웨어 원래 화면에서 이 기능을 엽니다') : b.op ? '고른 메일에 바로 반영합니다' : '그룹웨어 화면에서 고른 것에 이 버튼을 눌러 줍니다. 마지막 확인은 직접 합니다';
    return `<button type="button" class="btn sm" data-act="natRun" data-v="${bar}:${g}:${i}" title="${esc(off && !(only && n) ? `${what}${b.one ? '를 하나만' : '를'} 고르면 쓸 수 있습니다`.replace('메일를', '메일을').replace('문서를', '문서를') : why)}" ${b.op === 'move' ? `aria-haspopup="menu" data-uid="${esc([...NAT.ids].join(','))}" data-box="${esc(natOneBox())}"` : ''} ${off ? 'disabled' : ''}>${esc(b.l)}${b.op === 'move' ? ic('chev') : ''}</button>`;
  }
  function natInner(bar) {
    const c = NAT_BARS[bar], pick = c.g.flat().some(b => !b.any && !b.r), n = pick ? NAT.ids.size : 0;
    const groups = c.g.map((g, gi) => `<span class="mt-g" role="group">${g.map((b, i) => natBtn(bar, gi, i, b, n)).join('')}</span>`).join('');
    return `${pick ? `<span class="nat-n${n ? ' on' : ''}" aria-live="polite">${n ? `${n}건 고름` : '고르고 누르기'}</span>` : '<span class="nat-n">그룹웨어</span>'}${groups}<span class="mt-g mt-nav" role="group">${c.x || AP_VERB[bar] ? `<button type="button" class="btn sm ghost" data-act="natRun" data-v="${bar}:x" title="그룹웨어 화면의 엑셀 내려받기를 누릅니다">${ic('down')}엑셀</button>` : ''}<button type="button" class="btn sm ghost" data-act="natRun" data-v="${bar}:o" title="그룹웨어 원래 화면을 처리 창에 엽니다">${ic('ext')}${natName(bar)}</button></span>`;
  }
  const natLine = bar => NAT_BARS[bar] ? `<div class="nat" id="natLine" data-bar="${bar}" role="toolbar" aria-label="그룹웨어 기능">${natInner(bar)}</div>` : '';
  // 고를 때마다 화면 전체를 다시 그리지 않고 줄과 표시만 맞춘다.
  function natPaint() {
    const box = $('#natLine'); if (!box) return;
    const picks = [...root.querySelectorAll('#main [data-act="natPick"]')];
    if (box.dataset.bar === 'mail') NAT.away = [...NAT.ids].some(id => (findMail('', id) || {}).box !== 'INBOX');
    for (const l of picks) { const on = NAT.ids.has(l.dataset.id); l.firstElementChild.checked = on; l.closest('tr,.row')?.classList.toggle('nat-on', on); }
    const all = root.querySelector('#main [data-act="natAll"] input');
    if (all) { const n = picks.filter(l => NAT.ids.has(l.dataset.id)).length; all.checked = !!n && n === picks.length; all.indeterminate = !!n && n < picks.length; }
    const cur = root.activeElement?.closest?.('#natLine button')?.dataset.v;
    box.innerHTML = natInner(box.dataset.bar);
    if (cur) box.querySelector(`[data-v="${cur}"]`)?.focus();
  }
  // 이름표를 누르면 click 이 두 번 온다(이름표, 그 안의 칸). 칸에서 온 것만 센다.
  const natBoxClick = e => (e.composedPath()[0] || {}).tagName === 'INPUT';
  HOME_ACTS.natPick = (el, v, e) => { if (!natBoxClick(e)) return; NAT.ids[el.firstElementChild.checked ? 'add' : 'delete'](el.dataset.id); natPaint(); };
  HOME_ACTS.natAll = (el, v, e) => { if (!natBoxClick(e)) return; const on = el.firstElementChild.checked; for (const l of root.querySelectorAll('#main [data-act="natPick"]')) NAT.ids[on ? 'add' : 'delete'](l.dataset.id); natPaint(); };

  // ---------- 원래 화면에서 똑같이 고르기 ----------
  // 원래 목록은 줄마다 문서 번호를 화면에 적지 않는다. 그 줄을 그린 자료(목록의 같은 순서)에서 번호를 읽는다. 읽지 못하면 고르지 않는다.
  function natList(d, mail) {
    const rows = mail ? [...(d.querySelector('[aria-label="메일 목록"], .listGridWrap')?.children || [])] : [...d.querySelectorAll('li.listChk')];
    let n = rows[0]; n = n && n[Object.keys(n).find(k => k.startsWith('__reactFiber') || k.startsWith('__reactInternalInstance'))];
    for (let i = 0; n && i < 30; i++, n = n.return) {
      const p = n.memoizedProps, list = p && (mail ? p.mailList : p.listSet), items = list && typeof list === 'object' ? Object.values(list) : [];
      if (!items.length || items.length !== rows.length || !((mail ? 'muid' : 'diKeyCode') in items[0])) continue;
      return {rows, ids: items.map(x => String(mail ? x.muid : x.diKeyCode))};
    }
    return null;
  }
  const natOn = row => !!row.querySelector('label svg polygon'); // 고른 줄에만 체크 표시(다각형)가 그려진다
  // 지금 원래 목록에 골라진 것이 고른 것과 정확히 같은가
  function natSame(d, ids, mail) { const now = natList(d, mail), on = now ? now.ids.filter((id, i) => natOn(now.rows[i])) : []; return !!now && on.length === ids.length && ids.every(id => on.includes(id)); }
  async function natTick(d, ids, mail, live) {
    let list = null;
    for (let i = 0; i < 40; i++) {
      list = natList(d, mail);
      if (list && ids.every(id => list.ids.includes(id))) break;
      if (list && i > 2) { let s = list.rows[0]; while (s && !(s.scrollHeight > s.clientHeight + 40 && /auto|scroll/.test(d.defaultView.getComputedStyle(s).overflowY))) s = s.parentElement; if (s) s.scrollTop = s.scrollHeight; } // 아래로 내려 이어 읽게 한다
      await wait(300);
      if (!live()) return false;
    }
    if (!list || !ids.every(id => list.ids.includes(id))) return false;
    for (const id of ids) { const row = list.rows[list.ids.indexOf(id)]; if (!natOn(row)) row.querySelector('label')?.click(); await wait(60); }
    await wait(200);
    if (!live()) return false;
    return natSame(d, ids, mail);
  }
  const natFind = (d, b) => b.img ? d.querySelector(`button img[src*="${b.img}"]`)?.closest('button') : ['button', 'span'].flatMap(q => [...d.querySelectorAll(q)]).find(x => (x.textContent || '').trim() === (b.b || b.l) && x.getClientRects().length); // 연락처 화면은 단추를 글자(span)로 그린다
  async function natOpen(bar, b, ids) {
    const c = NAT_BARS[bar], route = b.r || c.r || (bar === 'bbs' && typeof bbsRoute === 'function' ? bbsRoute() : '');
    if (!route || !openUrl(GW.links.route(route), {title: b.l && b.b !== '' ? `${natName(bar)} · ${b.l}` : b.l || natName(bar), fresh: true})) return;
    const run = ++NAT.run, url = S.pane.url, frame = $('#frame iframe');
    const owner = currentKey, want = (route.match(/pageCode=\w+|^#\/[\w/]+/g) || [route]).pop();
    let d = null, btn = null;
    // 창을 닫거나, 계정이 바뀌거나, 창 안에서 다른 메뉴로 옮기면 그만둔다.
    const live = () => { if (run !== NAT.run || owner !== currentKey || !frame || !frame.isConnected || S.pane.url !== url || $('#frame iframe') !== frame) return false; try { const now = frame.contentDocument; return !d || (now === d && String(d.location.hash).includes(want)); } catch { return false; } };
    natAfter(url, frame);
    if (!b.l || b.b === '') return;
    for (let i = 0; i < 60 && !btn; i++) { await wait(250); if (!live()) return; try { const x = frame.contentDocument; btn = natFind(x, b); if (btn) d = x; } catch {} }
    if (!btn) { toast(`이 화면에서 [${b.l}] 버튼을 찾지 못했습니다. 권한이 없는 기능일 수 있습니다.`); return; }
    if (ids.length) {
      const ok = await natTick(d, ids, bar === 'mail', live);
      if (!live()) return;
      if (!ok) { toast(`원래 목록에서 고른 ${bar === 'mail' ? '메일' : '문서'}을(를) 똑같이 고르지 못해 [${b.l}]을(를) 누르지 않았습니다. 이 화면에서 직접 고른 뒤 눌러 주세요.${bar === 'mail' ? '' : ' 원래 목록은 최근 3개월만 보이므로, 더 오래된 문서는 그 화면에서 기간을 넓혀야 합니다.'}`.replace('메일을(를)', '메일을').replace('문서을(를)', '문서를')); return; }
    } else await wait(600);
    for (let i = 0; i < 20; i++) { btn = natFind(d, b); if (btn && !btn.disabled) break; await wait(150); if (!live()) return; }
    if (!btn || btn.disabled) { toast(`고른 문서에는 [${b.l}]을(를) 쓸 수 없습니다.`); return; }
    // 새 창을 띄우는 버튼은 사람이 막 누른 때가 아니면 브라우저가 막는다. 그때는 어디를 누를지 짚어 준다.
    if (b.win && !(navigator.userActivation && navigator.userActivation.isActive)) { btn.style.outline = '3px solid #16667c'; btn.style.outlineOffset = '2px'; btn.scrollIntoView({block: 'nearest'}); toast(`고른 문서를 표시했습니다. 위쪽의 [${b.l}]을(를) 눌러 주세요.`); return; }
    if (!live() || (ids.length && !natSame(d, ids, bar === 'mail'))) { toast(`고른 것이 바뀌어 [${b.l}]을(를) 누르지 않았습니다.`); return; }
    btn.click();
  }
  // 원래 화면을 닫고 돌아오면 바뀐 것이 있을 수 있어 고른 것을 비우고 목록을 새로 읽는다.
  function natAfter(url, frame) {
    const key = NAT.key; // 그 사이 다른 목록으로 옮겨 새로 고른 것은 지우지 않는다
    let n = 0;
    const tick = () => { if (frame && frame.isConnected && S.pane.url === url && ++n < 3600) { setTimeout(tick, 500); return; } if (!S.open) return; if (NAT.key === key) { NAT.ids.clear(); natPaint(); } refresh({silent: true}); };
    setTimeout(tick, 500);
  }
  async function natMail(el, op, ids) {
    if (op === 'move') { if (S.menuOpen === 'mailMove') closeOverlay(); else { closeOverlay(); openMenu('mailMove', el); } return; }
    const owner = currentKey, by = new Map();
    for (const id of ids) { const box = (findMail('', id) || {}).box || 'INBOX'; by.set(box, [...(by.get(box) || []), id]); }
    el.disabled = true;
    let done = 0;
    try {
      for (const [box, uids] of by) {
        await GW.mailMark({uids, op, box});
        if (owner !== currentKey) return;
        for (const id of uids) { const m = findMail('', id), c = S.mailDet && S.mailDet[id]; if (m) { if (op === 'flag') m.flagged = true; else m.seen = op === 'seen'; } if (c && op === 'flag') c.flagged = true; else if (c && op === 'unseen') delete S.mailDet[id]; }
        done += uids.length;
      }
      NAT.ids.clear(); renderMain(); toast(`메일 ${done}통을 ${{seen: '읽음으로 표시했습니다', unseen: '미확인 상태로 되돌렸습니다', flag: '중요 메일로 표시했습니다'}[op]}.`);
    } catch (e) { if (done) renderMain(); toast(`${done ? `${done}통은 처리했고 나머지는 하지 못했습니다: ` : ''}${String(e.message || e).slice(0, 140)}`); }
    finally { el.disabled = false; }
  }
  HOME_ACTS.natRun = (el, v, e) => {
    const [bar, g, i] = String(v).split(':'), c = NAT_BARS[bar]; if (!c) return;
    if (g === 'o') { natOpen(bar, {l: '', b: ''}, []); return; }
    if (g === 'x') { natOpen(bar, NAT_XLS, []); return; }
    const b = c.g[g] && c.g[g][i]; if (!b) return;
    const ids = b.any || b.r ? [] : [...NAT.ids];
    if (!b.any && !b.r && (!ids.length || (b.one && ids.length > 1))) return;
    if (b.op) { e.stopPropagation(); natMail(el, b.op, ids); return; }
    natOpen(bar, b, ids);
  };
