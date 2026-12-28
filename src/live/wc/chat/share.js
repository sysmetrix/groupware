// GW 비서 · 밖에서 쓰는 API (v1.241, v1.248에서 이벤트까지). BWYFGW_WC.tools()·tool()·events()로 비서 대화의 도구를 묶음(R.SHARE_BUNDLES)으로 내보낸다.
// 부르는 쪽은 명령줄(scripts/gw.mjs), MCP 서버(scripts/gw-mcp.mjs), 스킬(bwyf-groupware)이다. 답의 code는 부르는 프로그램이 이유를 가르는 값이다. 설정 ‘다른 AI 도구에서 쓰기’가 꺼져 있으면(기본) 아무 자료도 주지 않는다.
// 준비 도구는 확인 카드만 띄운다. 카드의 단추는 chatConfirm 이 사람의 클릭인지 확인하므로 밖에서 누를 수 없다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const SHARE = {n: 0, last: ''};
  const shareLevel = () => (S.settings && R.SHARE_LEVELS.includes(S.settings.toolShare) ? S.settings.toolShare : 'off');
  const shareGate = () => (!allowed('aiAssistant') || !allowed('externalConn') ? '기관 정책으로 꺼져 있습니다.' : shareLevel() === 'off' ? '꺼져 있습니다. 사용자가 직접 켜야 합니다. GW 비서 설정 화면의 제목 ‘설정’을 연달아 5번 누르면 상세 설정이 열리고, 비서·AI에 ‘다른 AI 도구에서 쓰기’가 있습니다.' : '');
  // 새 탭은 로그인 정보가 늦게 생겨 잠깐 빈 설정(default)으로 켜진다. 그때는 꺼진 것이 아니라 아직 모르는 것이다.
  const shareEarly = () => (S.userKey === 'default' ? '그룹웨어 로그인 정보를 아직 조회하지 못했습니다. 로그인 상태를 확인하고 잠시 뒤 다시 시도하세요.' : '');
  function shareList() {
    return {version: VERSION, api: 2, code: shareEarly() ? 'NOT_READY' : shareGate() ? 'OFF' : 'OK', events: Object.entries(R.HOOK_EVENTS).map(([type, e]) => ({type, label: e.label})), blocked: Object.entries(R.SHARE_BLOCKED).filter(([n]) => CHAT_TOOLS.has(n)).map(([name, why]) => ({name, label: CHAT_TOOLS.get(name).label, why})), level: shareLevel(), off: shareEarly() || shareGate(), dataAt: S.lastRefresh ? S.lastRefresh.getTime() : 0,
      bundles: R.SHARE_BUNDLES.map(b => ({id: b.id, label: b.label, kind: b.kind, tools: Object.keys(b.tools).filter(n => CHAT_TOOLS.has(n)).map(n => { const d = CHAT_TOOLS.get(n); return {name: n, label: d.label, hint: b.tools[n], description: d.description || '', params: d.params || {type: 'object', properties: {}}}; })}))};
  }
  // 카드 없이 바로 저장하는 도구는 밖에서 부르면 확인 카드로 바꾼다. 저장은 사용자가 카드의 단추를 눌렀을 때만 한다.
  const SHARE_CARD = {add_todo: (a, run) => { const due = a.due ? chatDateArg(a.due) : ''; if (String(a.title || '').trim().length < 2) return {ok: false, text: '추가할 할 일의 내용을 알려 주세요.'}; if (a.due && !due) return {ok: false, text: '기한 날짜를 알아보지 못했습니다.'};
    return {ok: true, text: '할 일 추가를 준비했습니다.', cards: [{type: 'confirm', title: '할 일 추가', risk: 'low', rows: [['할 일', a.title], ...(a.kind ? [['종류', a.kind]] : []), ...(a.biz ? [['사업', a.biz]] : []), ['기한', due || '없음']], confirmLabel: '추가', cancelLabel: '취소', onConfirm: () => run({...a, ...(due ? {due} : {})})}]}; }};
  async function shareCall(name, raw, {app = ''} = {}) {
    const b = R.shareBundleOf(name), def = b && CHAT_TOOLS.get(name), no = (text, code = 'FAILED') => ({ok: false, code, text});
    if (shareEarly() && !await chatWait(() => !shareEarly(), 15000)) return no(shareEarly(), 'NOT_READY');
    const off = shareGate(); if (off) return no('GW 비서의 ‘다른 AI 도구에서 쓰기’가 ' + off, 'OFF');
    if (!def) return no(R.shareWhyBlocked(name) ? '밖에서 쓸 수 없는 기능입니다. ' + R.shareWhyBlocked(name) : '밖에서 쓸 수 없는 기능입니다.', 'BLOCKED');
    const {args, dropped, missing} = R.shareArgs(def.params, raw);
    if (missing.length) return no(`필요한 값이 없습니다: ${missing.join(', ')}`, 'BAD_ARGS');
    if (!await chatWait(() => S.a, 15000)) return no('그룹웨어 자료를 아직 조회하지 못했습니다. 로그인 상태를 확인하고 잠시 뒤 다시 시도하세요.', 'NOT_READY');
    const st = chatState(), owner = S.userKey, level = shareLevel(), lit = typeof monBegin === 'function' ? monBegin(name) : null, who = String(app || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 30) || '다른 AI 도구'; let res, timer;
    st.autoTool = (st.autoTool || 0) + 1; // 본문을 외부 AI로 보내지 않는 자동화와 같은 자리(understand.js cuMode)
    try { res = await Promise.race([Object.prototype.hasOwnProperty.call(SHARE_CARD, name) ? SHARE_CARD[name](args, a => def.run(a, {S, now: new Date(), userText: '', viaAi: false})) : def.run(args, {S, now: new Date(), userText: '', viaAi: false, auto: true}), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('시간이 너무 오래 걸립니다')), 25000); })]); }
    catch (e) { logError('share.' + name, e.message); res = no('처리하지 못했습니다: ' + String(e.message || e).slice(0, 100)); }
    finally { if (lit) lit(); clearTimeout(timer); st.autoTool = Math.max(0, (st.autoTool || 1) - 1); }
    if (S.userKey !== owner || S.chat !== st) return no('사용자가 바뀌어 결과를 버렸습니다.', 'CHANGED');
    if (shareLevel() !== level) return no('조회하는 동안 설정이 바뀌어 결과를 버렸습니다.', 'CHANGED');
    if (!res || typeof res !== 'object') res = no('결과를 받지 못했습니다.');
    SHARE.n++; SHARE.last = `${who} · ${def.label}`;
    if (typeof usageNote === 'function') usageNote('tool', name + (res.ok ? '' : ':err'));
    const act = b.kind === 'act', cards = (res.cards || []).filter(c => c && c.type === 'confirm');
    let ids = [], text = R.shareAnswer({level, label: def.label, res, act, safe: CHAT_LLM_SUMMARY.has(name), mask: R.maskPersonal});
    if (act && res.ok && cards.length) {
      const msg = chatPush('ai', `${who}에서 ‘${def.label}’ 요청이 왔습니다. 내용이 맞는지 확인한 뒤 직접 눌러야 진행됩니다.`);
      chatAddCards(st, msg, cards); st.homeAsk = true; ids = msg.cards.filter(c => c && c.type === 'confirm' && c.id).map(c => c.id);
      const busy = !!(S.pane && S.pane.dirty); if (!busy) { if (!S.open) open(); if (S.view !== 'home') go('home'); } chatRefresh(true);
      if (!busy) { const log = $('#chLog'), sec = log && log.closest('.hm3-chat'); if (sec) { sec.scrollIntoView({block: 'end'}); log.scrollTop = log.scrollHeight; } }
      text += `\n${busy ? '작성 중인 화면이 있어 옮기지 않았습니다. GW 비서 홈의 대화에' : 'GW 비서 화면에'} 확인 카드를 띄웠습니다. 사용자가 카드의 단추를 직접 눌러야 진행되며, 아직 아무것도 제출하지 않았습니다.`;
    }
    if (dropped.length) text += `\n(쓰지 않은 값: ${dropped.join(', ')})`;
    return {ok: !!res.ok, code: res.ok ? 'OK' : 'FAILED', text, waiting: act && cards.length > 0, cards: ids, ...(level === 'full' && !act ? {rows: R.shareRows(res.cards, R.maskPersonal)} : {}), level, dataAt: S.lastRefresh ? S.lastRefresh.getTime() : 0};
  }
  // 이벤트(core/hooks.js) 읽기. since: 지난번에 받은 last. 처음에는 since 없이 불러 last만 받아 두면 그 뒤에 난 것만 온다.
  // fresh: 새 일을 기다리는 쪽(명령줄 watch, MCP)이 켠다. 탭이 가려지면 자동 새로고침이 쉬므로, 자료가 새로고침 간격보다 오래됐으면 여기서 읽기를 시작한다(결과는 다음 번에 온다).
  let shareAsk = 0;
  function shareEvents({since = 0, types = [], limit = 50, fresh = false} = {}) {
    if (shareEarly()) return {ok: false, code: 'NOT_READY', text: shareEarly(), last: 0, events: []};
    const off = shareGate(), log = store.get('hookLog', null); if (off) { if (typeof hookForget === 'function') hookForget(); return {ok: false, code: 'OFF', text: 'GW 비서의 ‘다른 AI 도구에서 쓰기’가 ' + off, last: 0, events: []}; }
    const at = S.lastRefresh ? S.lastRefresh.getTime() : 0, gap = Math.max(5, Number(S.settings.refreshMin) || 5) * 60000;
    if (fresh && !S.loading && Date.now() - Math.max(at, shareAsk) > gap) { shareAsk = Date.now(); refresh({silent: true}).catch(() => {}); }
    const level = shareLevel(), r = R.hookPick(log, {since, types: Array.isArray(types) ? types.map(String) : [], limit});
    return {ok: true, code: 'OK', level, dataAt: at, last: r.last, more: r.more, events: r.events.map(e => R.hookView(e, level, R.maskPersonal))};
  }
  const shareNote = () => (SHARE.n ? `그룹웨어를 연 뒤 ${SHARE.n}번 썼습니다. 마지막: ${SHARE.last}` : '그룹웨어를 연 뒤 아직 쓰지 않았습니다.');
