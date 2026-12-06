// GW 비서 · 임시저장 (v1.75)
// 자동 기입이 다 맞으면 결재 대신 임시저장까지 한다(사용자 결정 2026-12-06: "결재 대신 임시저장으로"). 상신·결재는 하지 않는다.
// 그룹웨어는 임시저장하면 기안 창(처리 창의 iframe 또는 근태 신청의 전자결재 팝업)을 닫는다(2026-12-06 실제 화면 확인).
// 성공은 창이 닫힌 뒤 임시보관문서 목록(GW.tempDocs, 읽기 전용)에 새 문서가 생겼는지로 판단한다. 경고창이 뜨면 그 글을 그대로 알린다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const draftTempUrl = id => `${location.origin}/#/popup?MicroModuleCode=ea&diKeyCode=${encodeURIComponent(id)}&callComp=UCAP001`;
  // d: 기안 화면 문서, closed(): 그 창이 닫혔는지, title: 같은 제목을 찾을 때(없으면 새로 생긴 문서 아무거나), guard: 화면·계정이 그대로인지
  async function tempSaveDoc(d, closed, title, guard) {
    const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const btns = [...d.querySelectorAll('.topBtn, button')].filter(b => vis(b) && (b.innerText || '').trim() === '임시저장');
    if (btns.length !== 1) return {ok: false, keep: 1, detail: '임시저장 버튼을 하나로 찾지 못했습니다. 기안 창에서 직접 임시저장하세요.'};
    if (typeof GW.tempDocs !== 'function') return {ok: false, keep: 1, detail: '임시보관문서를 확인할 수 없는 버전입니다. 직접 임시저장하세요.'};
    const before = await GW.tempDocs({days: 1}).catch(() => null);
    if (guard && !guard()) return {ok: false, keep: 1, detail: '기안 화면 또는 계정이 변경되어 중단했습니다'};
    const known = new Set((before || []).map(x => x.docId));
    try { AUTO.allow = true; btns[0].click(); } finally { AUTO.allow = false; }
    const warnText = () => { try { return [...d.querySelectorAll(`${GW_SEL.dialog}, [class*="OBTAlert"], [class*="OBTConfirm"]`)].filter(vis).map(x => (x.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ').slice(0, 160); } catch { return ''; } };
    const isClosed = () => { try { return !!closed(); } catch { return true; } };
    await waitFor(() => isClosed() || warnText(), 10000, 150);
    if (!isClosed()) return {ok: false, keep: 1, detail: `임시저장되지 않았습니다${warnText() ? ': ' + warnText() : ''}. 기안 창에서 확인하세요.`};
    const want = String(title || '').trim();
    let hit = null;
    for (let i = 0; i < 8 && !hit; i++) { const l = await GW.tempDocs({days: 1}).catch(() => []); hit = l.find(x => !known.has(x.docId) && (!want || x.title.trim() === want)); if (!hit) await wait(600); }
    return hit ? {ok: true, keep: 1, docId: hit.docId, savedTitle: hit.title, detail: `임시보관문서에 저장했습니다(${hit.at.slice(5, 16)}). 열어서 확인한 뒤 결재하세요.`} : {ok: false, keep: 1, detail: '기안 창은 닫혔지만 임시보관문서에서 찾지 못했습니다. 전자결재 > 임시보관문서를 확인하세요.'};
  }
