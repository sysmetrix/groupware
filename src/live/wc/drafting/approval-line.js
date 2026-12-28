// GW 비서 · 기안 결재라인 고르기와 결재자 부재 알림 (v1.234)
// 기안을 자동으로 채우기 직전에 한 번만 묻는다. 쓸 수 있는 내 결재라인이 하나면 묻지 않고, 목록을 읽지 못하면 지금까지처럼 '기본'을 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const DLN = {owner: '', lines: null, at: 0};
  async function draftLinesLoad() {
    if (typeof GW.approvalLines !== 'function') return null;
    const owner = currentKey;
    if (DLN.owner === owner && DLN.lines && Date.now() - DLN.at < 120000) return DLN.lines; // 부재 설정이 바뀔 수 있어 오래 두지 않는다
    const lines = await Promise.race([GW.approvalLines().catch(() => null), wait(7000).then(() => null)]);
    if (owner !== currentKey || owner !== getUserKey()) return null;
    if (Array.isArray(lines)) Object.assign(DLN, {owner, lines, at: Date.now()});
    return Array.isArray(lines) ? lines : null;
  }
  function draftLineStatus(line) {
    const c = S.appsC && S.appsC.user === currentKey && S.appsC.data;
    return R.approverStatus(line.members, {apps: c ? c.apps : null, idx: c ? c.idx : null, me: c ? c.me : (S.raw && S.raw.principal && S.raw.principal.loginId) || '', today: today()});
  }
  const draftLineNote = st => st.filter(x => x.state === 'away' || x.state === 'unknown').map(x => `${x.who}: ${x.text}`).join(' · ');
  /**
   * 고른 결재라인 {name, members, note}. 취소했거나 still()이 거짓이 되면 null.
   * members가 null이면 목록을 읽지 못해 결재자를 대조할 수 없다는 뜻이고, applyMyApprovalLine이 '확인 필요'로 남긴다.
   */
  async function askDraftLine(title = '', still = () => true) {
    const lines = await draftLinesLoad(); if (!still()) return null;
    const all = (lines || []).filter(l => l && l.name), usable = all.filter(l => Array.isArray(l.members) && l.members.length), unknown = {name: '기본', members: null, note: ''};
    if (!usable.length) return unknown;
    if (typeof loadApps === 'function' && GW.teamPlanned) { await Promise.race([loadApps().catch(() => null), wait(1500)]); if (!still()) return null; }
    const pick = l => ({name: l.name, members: l.members, note: draftLineNote(draftLineStatus(l))});
    if (all.length === 1) return pick(all[0]);
    const cur = usable.findIndex(l => l.name === '기본'); // '기본'을 읽지 못했으면 아무것도 미리 고르지 않는다
    return new Promise(res => {
      closeOverlay(); S.paletteOpen = true; // 열려 있던 메뉴·도움말을 닫고 시작한다
      const ov = $('#overlay');
      ov.innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(560px,94vw);padding:22px 24px;max-height:88vh;overflow:auto" role="dialog" aria-label="결재라인 고르기"><h2 class="u-m-0-0-4px u-fs-16px">어느 결재라인으로 올릴 문서인가요?</h2>${title ? `<div class="muted u-mb-8px">${esc(title)}</div>` : ''}
        <div role="radiogroup" aria-label="내 결재라인">${all.map(l => { const i = usable.indexOf(l); if (i < 0) return `<label class="box dln-opt"><input type="radio" name="dlnPick" disabled><span><b>${esc(l.name)}</b><span class="dln-note">결재자를 조회하지 못해 고를 수 없습니다</span></span></label>`; const st = draftLineStatus(l), note = draftLineNote(st); return `<label class="box dln-opt"><input type="radio" name="dlnPick" value="${i}" ${i === cur ? 'checked' : ''}><span><b>${esc(l.name)}</b><span class="dln-seq">${l.members.map(m => `${esc(m.role)} ${esc(m.name)} ${esc(m.duty || m.position)}`).join(' → ')}</span>${note ? `<span class="dln-note${st.some(x => x.state === 'away') ? ' away' : ''}">${esc(note)}</span>` : ''}</span></label>`; }).join('')}</div>
        <div class="acts u-mt-12px u-jc-flex-end"><button class="btn" id="dlnNo">취소</button><button class="btn primary" id="dlnOk">이 결재라인으로 작성</button></div></div></div>`;
      let settled = false;
      const box = ov.firstElementChild, obs = new MutationObserver(() => { if (ov.firstElementChild !== box && !settled) { settled = true; obs.disconnect(); res(null); } });
      const done = v => { if (settled) return; settled = true; obs.disconnect(); closeOverlay(); res(v); };
      $('#dlnNo')?.addEventListener('click', () => done(null));
      $('#dlnOk')?.addEventListener('click', () => { const c = ov.querySelector('input[name="dlnPick"]:checked'); if (!c) { toast('결재라인을 고르세요.'); return; } done(pick(usable[Number(c.value)])); });
      obs.observe(ov, {childList: true});
      setTimeout(() => (ov.querySelector('input[name="dlnPick"]:checked') || $('#dlnNo'))?.focus(), 20);
    });
  }
  // 내결재라인 탭에서 라인 적용. 같은 글자가 조직도 탭의 부서에도 있어(예: 대표이사) 지금 고른 탭의 트리에서 하나뿐일 때만 누른다.
  // 접힌 라인은 첫 두 번 누르기가 펼치기만 하므로, 결재선 표의 [직위]이름이 그 라인과 같아질 때까지 최대 세 번 한다(2026-12-25 실제 화면 확인). 다르면 반영하지 않는다.
  // 목록을 읽지 못해 members가 없으면 표에 기안자 말고 결재자가 들어왔는지까지만 본다(결과는 '확인 필요'로 남는다).
  async function pickNamedLine(f, dlg, line, guard, lineNow) {
    const seen = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const find = () => { const hit = [...dlg.querySelectorAll('[class*="OBTTabs_templateSelected"] [class*="OBTTreeView_treeLabelText"]')].filter(el => seen(el) && (el.textContent || '').trim() === line.name); return hit.length === 1 ? hit[0] : null; };
    const good = () => (line.members ? R.approvalSeqMatches(line.members, lineNow()) : lineNow().length > 1);
    // 이미 결재선이 있으면 "추가된 결재자 제거 후 … 추가하시겠습니까?"를 묻는다. 보통 창과 종류가 달라 [확인] 단추에서 거슬러 올라가 찾고, 결재라인 창 전체는 빼낸다.
    const ask = () => [...f.contentDocument.querySelectorAll('button')].find(b => {
      if (!/^확인$/.test((b.textContent || '').trim()) || !seen(b)) return false;
      for (let p = b.parentElement, i = 0; p && i < 8; p = p.parentElement, i++) { const t = p.textContent || ''; if (/조직도/.test(t)) return false; if (/결재자/.test(t)) return true; }
      return false;
    });
    if (!await waitFor(find, 2500, 60)) return `내결재라인에서 “${line.name}”을(를) 하나로 찾지 못했습니다(직접 지정 필요).`;
    if (line.members && good()) return ''; // 이미 그 결재선이면 다시 누르지 않는다(바꾸는 도중의 표를 맞다고 읽지 않게)
    for (let i = 0; i < 3; i++) {
      if (!guardLive(guard)) return guardStopped().detail;
      const el = find(); if (!el) break;
      el.click(); el.dispatchEvent(new f.contentWindow.MouseEvent('dblclick', {bubbles: true}));
      if (!line.members) await wait(900); // 예전 결재선만 보고 넘어가지 않게, 바꿀지 묻는 창이 뜰 틈을 준다
      await waitFor(() => ask() || good(), 2000, 80);
      if (!guardLive(guard)) return guardStopped().detail;
      const conf = ask();
      if (conf) { conf.click(); await waitFor(good, 2000, 80); }
      if (!guardLive(guard)) return guardStopped().detail;
      if (good()) return '';
    }
    return `“${line.name}” 결재선이 내 결재라인과 같게 불러와지지 않아 반영하지 않았습니다(직접 지정 필요).`;
  }
