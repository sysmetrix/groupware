// GW 비서 · 다른 AI 도구에서 쓰기 (v1.241). BWYFGW_WC.tools()·tool()로 비서 대화의 도구를 묶음(R.SHARE_BUNDLES)으로 내보낸다.
// 부르는 쪽은 MCP 서버(scripts/gw-mcp.mjs)와 스킬(bwyf-groupware)이다. 설정 ‘다른 AI 도구에서 쓰기’가 꺼져 있으면(기본) 아무 자료도 주지 않는다.
// 준비 도구는 확인 카드만 띄운다. 카드의 단추는 chatConfirm 이 사람의 클릭인지 확인하므로 밖에서 누를 수 없다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const SHARE = {n: 0, last: ''};
  const shareLevel = () => (S.settings && R.SHARE_LEVELS.includes(S.settings.toolShare) ? S.settings.toolShare : 'off');
  const shareGate = () => (!allowed('aiAssistant') || !allowed('externalConn') ? '기관 정책으로 꺼져 있습니다.' : shareLevel() === 'off' ? '꺼져 있습니다. GW 비서 설정 > 비서·AI > ‘다른 AI 도구에서 쓰기’에서 사용자가 직접 켜야 합니다.' : '');
  function shareList() {
    return {version: VERSION, level: shareLevel(), off: shareGate(), dataAt: S.lastRefresh ? S.lastRefresh.getTime() : 0,
      bundles: R.SHARE_BUNDLES.map(b => ({id: b.id, label: b.label, kind: b.kind, tools: Object.keys(b.tools).filter(n => CHAT_TOOLS.has(n)).map(n => { const d = CHAT_TOOLS.get(n); return {name: n, label: d.label, hint: b.tools[n], description: d.description || '', params: d.params || {type: 'object', properties: {}}}; })}))};
  }
  async function shareCall(name, raw, {app = ''} = {}) {
    const b = R.shareBundleOf(name), def = b && CHAT_TOOLS.get(name), no = text => ({ok: false, text});
    const off = shareGate(); if (off) return no('GW 비서의 ‘다른 AI 도구에서 쓰기’가 ' + off);
    if (!def) return no('밖에서 쓸 수 없는 기능입니다.');
    const {args, dropped, missing} = R.shareArgs(def.params, raw);
    if (missing.length) return no(`필요한 값이 없습니다: ${missing.join(', ')}`);
    if (!await chatWait(() => S.a, 15000)) return no('그룹웨어 자료를 아직 읽지 못했습니다. 로그인 상태를 확인하고 잠시 뒤 다시 시도하세요.');
    const st = chatState(), owner = S.userKey, level = shareLevel(), who = String(app || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 30) || '다른 AI 도구'; let res, timer;
    st.autoTool = (st.autoTool || 0) + 1; // 본문을 외부 AI로 보내지 않는 자동화와 같은 자리(understand.js cuMode)
    try { res = await Promise.race([def.run(args, {S, now: new Date(), userText: '', viaAi: false, auto: true}), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('시간이 너무 오래 걸립니다')), 25000); })]); }
    catch (e) { logError('share.' + name, e.message); res = no('처리하지 못했습니다: ' + String(e.message || e).slice(0, 100)); }
    finally { clearTimeout(timer); st.autoTool = Math.max(0, (st.autoTool || 1) - 1); }
    if (S.userKey !== owner || S.chat !== st) return no('사용자가 바뀌어 결과를 버렸습니다.');
    if (shareLevel() !== level) return no('조회하는 동안 설정이 바뀌어 결과를 버렸습니다.');
    if (!res || typeof res !== 'object') res = no('결과를 받지 못했습니다.');
    SHARE.n++; SHARE.last = `${who} · ${def.label}`;
    if (typeof usageNote === 'function') usageNote('tool', name + (res.ok ? '' : ':err'));
    const act = b.kind === 'act', cards = (res.cards || []).filter(c => c && c.type === 'confirm');
    let text = R.shareAnswer({level, label: def.label, res, act, safe: CHAT_LLM_SUMMARY.has(name), mask: R.maskPersonal});
    if (act && res.ok && cards.length) {
      const msg = chatPush('ai', `${who}에서 ‘${def.label}’ 요청이 왔습니다. 내용이 맞는지 확인한 뒤 직접 눌러야 진행됩니다.`);
      chatAddCards(st, msg, cards); st.homeAsk = true;
      const busy = !!(S.pane && S.pane.dirty); if (!busy) { if (!S.open) open(); if (S.view !== 'home') go('home'); } chatRefresh(true);
      if (!busy) { const log = $('#chLog'), sec = log && log.closest('.hm3-chat'); if (sec) { sec.scrollIntoView({block: 'end'}); log.scrollTop = log.scrollHeight; } }
      text += `\n${busy ? '작성 중인 화면이 있어 옮기지 않았습니다. GW 비서 홈의 대화에' : 'GW 비서 화면에'} 확인 카드를 띄웠습니다. 사용자가 카드의 단추를 직접 눌러야 진행되며, 아직 아무것도 제출하지 않았습니다.`;
    }
    if (dropped.length) text += `\n(쓰지 않은 값: ${dropped.join(', ')})`;
    return {ok: !!res.ok, text, waiting: act && cards.length > 0, level, dataAt: S.lastRefresh ? S.lastRefresh.getTime() : 0};
  }
  const shareNote = () => (SHARE.n ? `그룹웨어를 연 뒤 ${SHARE.n}번 썼습니다. 마지막: ${SHARE.last}` : '그룹웨어를 연 뒤 아직 쓰지 않았습니다.');
