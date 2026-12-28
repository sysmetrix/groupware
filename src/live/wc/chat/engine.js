// GW 비서 · 채팅 엔진(도구 등록소, 로컬 의도 라우터, AI 호출(Gemini·ChatGPT·Claude), 확인 카드)
// 흐름: ① 말을 먼저 로컬 라우터로 알아듣고 도구를 바로 실행해 결과를 보여 준다(AI가 없어도·느려도 즉시 답이 보임).
//       ② AI가 연결돼 있으면 그 결과를 근거로 한 번만 더 "정리"를 요청해 답을 다듬는다(실패해도 ①의 답이 그대로 남는다).
//       ③ 로컬 라우터가 못 알아들은 말은 AI가 도구를 골라 부르는 함수 호출(최대 3단계)로 처리한다.
//       ④ (v1.79.0) 여러 분야에 걸치거나 계획·점검이 필요한 말은 에이전트 팀(chat/team.js: 조정→전문 담당→정리→검토)이 나눠 처리한다.
// 원칙: 쓰기(신청·발송·예약)는 도구가 확인 카드만 만들고 사용자가 직접 눌러야 실행된다. 외부 AI에는 chatSanitizeText로 가린 최소 정보만 보낸다.
// Gemini 무료 사용량은 모델마다 따로 세므로, lite 계열부터 쓰고 한도(429)·없음(404)·과부하(503)가 나면 그 모델을 쉬게 하고 다음 모델로 넘어간다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. 32·33 조각이 로드될 때 chatRegisterTool을 부른다.

  const CHAT_TOOLS = new Map();
  function chatRegisterTool(def) { if (def && def.name && typeof def.run === 'function') CHAT_TOOLS.set(def.name, def); }
  // 외부 AI에 보낼 수 있다고 검토된 도구별 요약만 허용한다. 원본 data, 제목, 식별자, URL은 보내지 않는다.
  const CHAT_LLM_SUMMARY = new Set(['list_mail', 'list_approvals', 'list_notices', 'list_deadlines', 'get_capabilities', 'plan_priorities', 'read_mail', 'read_doc', 'digest_mail', 'read_attachment', 'check_risks', 'write_text', 'get_budget', 'get_work_hours', 'get_resource_status', 'get_unresolved_evidence', 'list_missing_reports']);
  // 로컬 규칙이 확실히 알아들은 이 도구들은 '정리·요약' 같은 말투 때문에 AI로 돌리지 않는다(v0.86.0: AI 경로가 같은 도구를 여러 번 부르고 답을 이어 붙이던 문제).
  const CHAT_LOCAL_FIRST = new Set(['get_overview', 'list_automations', 'refresh_data', 'mark_task', 'small_talk', 'multi_read', 'write_text', 'plan_priorities', 'read_mail', 'read_doc', 'digest_mail', 'read_attachment', 'check_risks', 'list_my_requests', 'get_budget', 'list_deadlines', 'list_tasks', 'list_mail', 'list_approvals', 'get_weekly_summary', 'draft_mail_reply', 'get_leave_status', 'get_staff_status', 'find_free_time', 'list_missing_reports']);
  const CHAT_COMPOSE = new Set(); // 검토되지 않은 원문·구조화 데이터는 정리에 보내지 않는다
  // 자동 실행(37번 조각)에서는 조회만 한다. 실행(act) 도구와 화면을 바꾸는 도구는 막는다.
  const CHAT_AUTO_BLOCK = new Set(['open_view', 'open_item', 'refresh_data']);
  const CHAT_HIST_VER = 3; // 올리면 예전 대화 기록을 한 번 비운다(형식이 바뀌었을 때)

  function chatState() {
    if (!S.chat) {
      let h = [];
      try {
        if (store.get('chatHistV', 0) !== CHAT_HIST_VER) { store.del('chatHist'); store.set('chatHistV', CHAT_HIST_VER); }
        h = S.settings.chatSave === false ? [] : store.get('chatHist', []);
      } catch { h = []; }
      S.chat = {msgs: (Array.isArray(h) ? h : []).slice(-30).filter(m => m && (m.text || (m.cards && m.cards.length))).map(m => ({id: m.id || 'm' + Math.random().toString(36).slice(2), role: m.role === 'user' ? 'user' : 'ai', text: String(m.text || '').slice(0, 2000), at: m.at || 0, state: 'done', restored: true, ...(m.auto ? {auto: String(m.auto).slice(0, 24)} : {}), cards: Array.isArray(m.cards) ? m.cards.slice(0, 4) : [], tools: []})), busy: false, pending: {}, draft: '', abort: null, stopped: false, seq: 0, announced: '', model: '', ctx: {lastItems: [], pendingSlot: null}};
    }
    if (!S.chat.ctx) S.chat.ctx = {lastItems: [], pendingSlot: null};
    return S.chat;
  }
  function chatSave() {
    try {
      if (S.settings.chatSave === false) { store.del('chatHist'); return; }
      // 문서·메일 본문은 화면에만 표시하고 대화 기록에는 저장하지 않는다.
      const keep = c => c && !c.sensitive && !['confirm', 'setup'].includes(c.type);
      store.set('chatHist', chatState().msgs.filter(m => m.state === 'done' && (m.text || m.cards.length)).slice(-24).map((m, i, a) => ({id: m.id, role: m.role, text: m.text.slice(0, 2000), at: m.at, ...(m.auto ? {auto: m.auto} : {}), cards: i >= a.length - 8 ? m.cards.filter(keep).slice(0, 3) : []})));
    } catch (e) { logError('chatSave', e.message); }
  }
  function chatPush(role, text, extra = {}) {
    const st = chatState();
    const m = {id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), role, text: text || '', at: Date.now(), state: 'done', cards: [], tools: [], ...(role === 'ai' && S.lastRefresh ? {dataAt: S.lastRefresh.getTime()} : {}), ...extra};
    st.msgs.push(m);
    if (st.msgs.length > 60) st.msgs.splice(0, st.msgs.length - 60);
    return m;
  }
  function chatClear() { const st = chatState(); st.seq++; st.stopped = true; const ctl = st.abort; st.abort = null; st.activeReply = null; if (ctl) ctl.abort(); st.msgs = []; st.pending = {}; st.busy = false; st.draft = ''; st.ctx = {lastItems: [], pendingSlot: null}; try { store.del('chatHist'); store.del('chatFocus'); } catch {} }
  function chatStop() {
    const st = chatState(), ai = st.activeReply, ctl = st.abort;
    st.stopped = true; st.seq++; st.busy = false; st.abort = null; st.activeReply = null;
    if (ctl) ctl.abort();
    if (ai) {
      ai.state = 'done'; ai.text = ai.text || '중지했습니다. 새 질문을 보낼 수 있습니다.';
      for (const t of ai.tools || []) if (t.state === 'run') t.state = 'err';
    }
    chatSave(); chatRefresh();
  }

  // ---------- 질문 하나의 시간 한도 ----------
  // 마감 시각(deadline)은 질문을 보낸 때 정해 AI 호출마다 넘긴다. 도구 실행(chatExec)과 확인 카드는 이 한도로 끊지 않는다.
  const chatDeadline = (kind, from = Date.now()) => from + ((R.CHAT_LIMIT_MS || {})[kind] || 45000);
  const chatLeft = (deadline, cap) => (typeof R.chatTimeLeft === 'function' ? R.chatTimeLeft(deadline, Date.now(), cap) : cap);
  // 한도로 멈춘 것은 사용자의 [중지](aborted)와 다른 오류로 알린다.
  const chatLimitErr = () => Object.assign(new Error('time limit'), {status: 0, kind: 'limit'});
  /** AI 호출 하나의 중단 신호. ms: chatLeft로 구한 이번 제한, cap: 호출별 제한. cut: 질문 한도 때문에 줄었거나, 끊긴 때가 마침 질문 한도인 것. short: 줄어든 제한(모델이 느린 탓이 아니다). */
  function chatCallTimer(ctl, ms, cap, deadline = 0) {
    // 호출마다 새 중단 신호를 쓴다. 같은 신호를 다시 쓰면 한 모델이 시간 초과된 뒤 다음 모델 요청도 즉시 끊긴다.
    const mc = new AbortController();
    const onStop = () => mc.abort();
    if (ctl.signal.aborted) mc.abort(); else ctl.signal.addEventListener('abort', onStop, {once: true});
    const t = {signal: mc.signal, ms, cut: ms < cap, short: ms < cap, timedOut: false};
    const tm = setTimeout(() => { t.timedOut = true; if (!chatLeft(deadline, cap)) t.cut = true; mc.abort(); }, ms);
    t.end = () => { clearTimeout(tm); ctl.signal.removeEventListener('abort', onStop); };
    return t;
  }

  // ---------- 모델 선택과 한도 ----------
  const chatCool = () => store.get('chatCool', {});
  function chatSetCool(model, ms) { if (!ms) return; const c = chatCool(), now = Date.now(); for (const k of Object.keys(c)) if (c[k] <= now) delete c[k]; c[model] = now + ms; store.set('chatCool', c); }
  const chatAvailable = list => { const c = chatCool(), now = Date.now(); return list.filter(m => !(c[m] > now)); };
  // 기본 AI가 Claude·ChatGPT면 정해 둔 모델 하나만 쓴다(목록을 묻지 않는다). Gemini면 ''.
  const chatFixed = () => {
    const c = aiCfg(), p = typeof aiProviderOf === 'function' ? aiProviderOf(c) : (typeof aiIsClaude === 'function' && aiIsClaude(c) ? 'claude' : 'gemini');
    if (p === 'claude' || (typeof aiIsClaude === 'function' && aiIsClaude(c))) return c.model || R.CLAUDE_DEFAULT_MODEL;
    if (p === 'openai') return c.model || R.OPENAI_DEFAULT_MODEL;
    return '';
  };
  // 모델 목록이 늦어 답할 시간을 다 쓰지 않게 10초만 기다린다. 같은 계정이 동시에 물으면 한 번만 묻고(기다리는 것은 저마다 남은 시간까지), 못 읽었거나 비었으면 1분 동안 다시 묻지 않는다(null → 기본 후보).
  const CHAT_LIST_MS = 10000, chatListState = new Map();
  function chatListOnce(slot, key, deadline) {
    const owner = S.userKey, id = slot + '|' + owner, was = chatListState.get(id), ms = chatLeft(deadline, CHAT_LIST_MS);
    if (!ms || (was && !was.run && Date.now() - was.failAt < 60000)) return Promise.resolve(null);
    const within = run => new Promise(done => { const tm = setTimeout(() => done(null), ms); run.then(list => { clearTimeout(tm); done(list); }); });
    if (was && was.run) return within(was.run);
    const it = {failAt: 0, run: null};
    chatListState.set(id, it);
    it.run = (async () => {
      try {
        const j = await aiRequest('models?pageSize=200', null, key, {timeoutMs: CHAT_LIST_MS});
        const list = R.chatRankModels((j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name));
        if (list.length) { if (S.userKey === owner) store.set(slot, {at: Date.now(), list}); return list; }
        it.failAt = Date.now();
      } catch (e) { it.failAt = Date.now(); if (S.userKey === owner && (typeof getUserKey !== 'function' || getUserKey() === owner)) logError(slot, e.message); } finally { it.run = null; }
      return null;
    })();
    return within(it.run);
  }
  async function chatModelList(deadline = 0) {
    const cm = chatFixed();
    if (cm) return [cm];
    const cached = store.get('chatModels', null);
    if (cached && Array.isArray(cached.list) && cached.list.length && Date.now() - cached.at < 12 * 3600000) return cached.list;
    const list = await chatListOnce('chatModels', aiCfg().key, deadline);
    if (list) return list;
    return (cached && cached.list) || ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  }
  function chatMode() {
    const ready = typeof aiReady === 'function' && aiReady();
    const cm = ready ? chatFixed() : '';
    const cached = cm ? {list: [cm]} : store.get('chatModels', null);
    const limited = ready && !!cached && Array.isArray(cached.list) && cached.list.length > 0 && chatAvailable(cached.list).length === 0;
    return {mode: ready ? 'ai' : 'local', model: ready ? (chatState().model || (cached && chatAvailable(cached.list || [])[0]) || '') : '', ready, limited};
  }
  function chatSuggestions() {
    const out = [];
    const urgent = S.a ? mineVisible().filter(x => ['overdue', 'urgent'].includes(stateOf(x))).length : 0;
    // 지금 상황에 맞는 것부터: 급한 일, 안 읽은 메일, 결재할 문서가 있으면 앞에 둔다.
    let unread = 0, pending = 0;
    try { unread = mailSnapshot().unread ?? 0; pending = Number(S.a && S.a.summary && S.a.summary.pending) || 0; } catch {}
    // 근무시간 기준 시간대 질문(출근 직후 브리핑, 퇴근 1시간 전 점검)을 맨 앞에 둔다. 근무일이 아니면 넣지 않는다.
    const timed = typeof homeNowMin === 'function' && typeof workHours === 'function' ? R.homeTimedQuestion(homeNowMin(), workHours(), S.a && S.a.today ? S.a.today.isWorkday !== false : false) : ''; if (timed) out.push(timed);
    if (urgent) out.push('긴급 업무 알려줘');
    if (unread) out.push('미확인 메일 보여줘');
    if (pending) out.push('결재할 문서 있어?');
    out.push('오늘 뭐부터 해야 해?', '오늘 요약해줘', '앞으로 2주 마감 기한 알려줘', '내일 일정 알려줘', '연차 현황 알려줘', '오늘 누가 출장이야?', '답장 필요한 메일 있어?', '뭘 할 수 있어?');
    return [...new Set(out)];
  }
  const chatNowStr = () => { const p = R.kstNow(new Date()); return `${p.date} (${R.chatDowName(p.date)}) ${new Date(Date.now() + 9 * 3600000).toISOString().slice(11, 16)}`; };

  // ---------- 도구 실행 ----------
  async function chatExec(name, args, msg, ctx) {
    const def = CHAT_TOOLS.get(name);
    if (!def) return {ok: false, text: '지원하지 않는 기능입니다.'};
    // 모델이 생성한 인자로 로컬 메모를 즉시 저장하지 않는다. 명시적 사용자의 원문으로 다시 요청한다.
    if (ctx.viaAi && name === 'add_todo') return {ok: false, text: 'AI가 선택한 내용은 자동 저장하지 않았습니다. “할 일 추가: 내용”처럼 다시 요청해 주세요.'};
    // 이전 대화나 도구 결과만으로 새 쓰기 작업을 준비하지 않는다. 현재 요청의 명시적 의도와 일치해야 한다.
    if (ctx.viaAi && def.kind === 'act' && R.chatIntent(ctx.userText || '', new Date()).tool !== name) return {ok: false, text: '현재 요청에서 해당 작업을 확인하지 못해 실행하지 않았습니다. 원하는 작업을 직접 말씀해 주세요.'};
    // 대화 이력이나 외부 자료의 문구만으로 직원 개인을 새로 지정하지 않는다.
    if (ctx.viaAi && name === 'get_staff_status' && args && typeof args.name === 'string' && args.name.trim() && !(ctx.userText || '').replace(/\s/g, '').includes(args.name.replace(/\s/g, ''))) return {ok: false, text: '현재 요청에 없는 직원을 추정해 조회하지 않았습니다. 직원 이름을 직접 알려 주세요.'};
    // 특정 행사 조건을 지원하지 않는 일반 일정 도구가 조건을 버리고 '없음'이라고 답하지 않도록 한다.
    if (ctx.viaAi && name === 'get_schedule' && /(일정|스케줄|약속|회의)/.test(ctx.userText || '') && !R.chatIntent(ctx.userText, new Date()).tool && R.chatScheduleSubject(ctx.userText) && !(args && typeof args.query === 'string' && args.query.trim().length >= 2)) return {ok: false, text: '특정 행사나 사업을 일반 일정 조회만으로 확인할 수 없습니다. 일정의 출처와 날짜를 확인해 주세요. 구글 캘린더는 직접 읽지 않습니다.'};
    // AI가 사업·행사명을 직원으로 추정한 경우에도 실제 직원 근태를 조회하지 않는다.
    if (ctx.viaAi && name === 'get_staff_status' && /(일정|스케줄|약속|회의)/.test(ctx.userText || '') && (/(사업|행사|프로그램|프로젝트)/.test(ctx.userText || '') || !/(님|씨|팀장|실장|과장|대리|주임|센터장|선생님|직원|출장|휴가|연차|교육|근태|자리|부재|어디|계셔|누가)/.test(ctx.userText || ''))) return {ok: false, text: '행사·사업 일정인지 직원 근태 일정인지 명확하지 않아 직원 근태를 조회하지 않았습니다. 대상을 확인해 주세요.'};
    const chip = {name, label: def.label || name, state: 'run'};
    msg.tools.push(chip); chatRefresh();
    if (ctx.auto && (def.kind === 'act' || CHAT_AUTO_BLOCK.has(name))) { chip.state = 'err'; return {ok: false, text: '자동 실행에서는 조회만 합니다. 신청·예약·작성·화면 이동은 직접 요청해 주세요.'}; }
    const st = chatState(), owner = S.userKey, seq = st.seq;
    const runArgs = args && typeof args === 'object' ? {...args} : {};
    if (runArgs.index && !runArgs.itemId && !runArgs.key && st.ctx && Array.isArray(st.ctx.lastItems)) {
      // v1.4.0: 메일 도구는 메일 목록, 문서 도구는 문서 목록의 순번을 쓴다(방금 본 목록이 다른 종류여도)
      const want = {read_mail: 'mail', draft_mail_reply: 'mail', check_sent_reply: 'mail', read_doc: 'doc'}[name], by = st.ctx.byType || {};
      const src = !want || st.ctx.lastItems.every(i => !i.type || i.type === want) ? st.ctx.lastItems : by[want] || [];
      const hit = src[Number(runArgs.index) - 1];
      if (hit) {
        if (hit.itemId) runArgs.itemId = hit.itemId;
        if (hit.title && !runArgs.query) runArgs.query = hit.title;
        if (hit.uid && !runArgs.mail_key) runArgs.mail_key = hit.itemId || '';
        if (hit.uid && !runArgs.uid) runArgs.uid = hit.uid;
        if (hit.docNo && !runArgs.docNo) { runArgs.docNo = hit.docNo; runArgs.year = String(hit.date || '').slice(0, 4); } // 검색 결과의 문서번호를 넘겨 다시 찾지 않는다(v1.5.0)
      }
    }
    let res;
    if (ctx.auto) st.autoTool = (st.autoTool || 0) + 1; // 자동화 조회 중: 본문 '항상 허용'도 묻는 카드로만(understand.js cuMode)
    try {
      res = await Promise.race([def.run(runArgs, {S, now: new Date(), userText: ctx.userText || '', viaAi: !!ctx.viaAi, auto: !!ctx.auto}), new Promise((_, rej) => setTimeout(() => rej(new Error('시간이 너무 오래 걸립니다')), 25000))]);
      if (!res || typeof res !== 'object') res = {ok: false, text: '결과를 받지 못했습니다.'};
    } catch (e) { logError('chatTool.' + name, e.message); res = {ok: false, text: '처리하지 못했습니다: ' + String(e.message || e).slice(0, 100)}; }
    finally { if (ctx.auto) st.autoTool = Math.max(0, (st.autoTool || 1) - 1); }
    if (S.userKey !== owner || S.chat !== st || st.seq !== seq || st.stopped) return {ok: false, text: '사용자가 바뀌어 이전 조회 결과를 버렸습니다.'};
    chip.state = res.ok ? 'ok' : 'err';
    if (typeof usageNote === 'function') usageNote(ctx.viaAi ? 'toolAi' : 'tool', name + (res.ok ? '' : ':err')); // 도구 이름과 성공 여부만 센다(core/usage.js)
    if (res.ok && res.data && Array.isArray(res.data.items) && res.data.items.length) {
      st.ctx.lastItems = res.data.items.map(it => ({itemId: it.itemId || '', title: it.title || '', uid: it.uid || '', url: it.url || '', type: it.type || (it.uid ? 'mail' : ''), docNo: it.docNo || '', date: it.date || ''}));
      { const ty = st.ctx.lastItems[0].type; if (ty && st.ctx.lastItems.every(i => i.type === ty)) st.ctx.byType = {...(st.ctx.byType || {}), [ty]: st.ctx.lastItems}; }
      st.ctx.pendingSlot = null;
    } else if (!res.ok && /^prepare_|^reserve_/.test(name) && /날짜|시간/.test(res.text || '')) {
      st.ctx.pendingSlot = {tool: name, args: runArgs, text: String(ctx.userText || '').slice(0, 300)};
    } else if (res.ok || (st.ctx.pendingSlot && st.ctx.pendingSlot.tool === name)) {
      // v1.28: 날짜·시간을 묻지 않은 실패(예: 그 자원이 없음)에서도 이어 말 슬롯을 지운다. 다음 말에 앞의 자원이 남지 않게.
      st.ctx.pendingSlot = null;
    }
    // 한 통만 찾은 메일 목록이면 다음 말("그거 답장 써줘")의 대상으로 기억한다.
    if (res.ok && res.data && Array.isArray(res.data.items) && res.data.items.length === 1 && res.data.items[0].uid && typeof cuSetFocus === 'function') { const it = res.data.items[0]; cuSetFocus({key: it.itemId || '', title: it.title || '', ref: {box: it.box || 'INBOX', uid: it.uid}}); }
    chatAddCards(st, msg, res.cards);
    return res;
  }
  function chatAddCards(st, msg, cards) {
    for (const c of cards || []) {
      if (c && c.type === 'confirm') {
        const id = 'cf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const card = {...c, id, fresh: true, state: '', result: ''}; const fn = c.onConfirm; delete card.onConfirm;
        st.pending[id] = {fn, at: Date.now(), card, msg};
        msg.cards.push(card);
      } else if (c) msg.cards.push(c);
    }
    // '이어서' 버튼 묶음은 늘 맨 아래에 둔다(확인 카드의 결과 카드가 뒤에 붙어도)
    const chips = msg.cards.filter(c => c && c.type === 'chips');
    if (chips.length && msg.cards[msg.cards.length - 1] !== chips[chips.length - 1]) msg.cards = [...msg.cards.filter(c => !(c && c.type === 'chips')), chips[chips.length - 1]];
  }

  // ---------- 확인 카드 ----------
  const chatCardHook = (id, card, status) => { if (typeof hookEmit === 'function') hookEmit('card.closed', {card: id, status, items: [{title: card.title, sub: card.result}]}); };
  function chatCancel(id) {
    const st = chatState(), p = st.pending[id];
    if (!p) return;
    delete st.pending[id]; p.card.state = 'cancel'; chatCardHook(id, p.card, 'cancel'); chatRefresh();
  }
  async function chatConfirm(id, ev) {
    const st = chatState(), p = st.pending[id], owner = S.userKey;
    if (!p) { toast('이 확인 카드는 더 이상 유효하지 않습니다. 다시 요청해 주세요.'); return; }
    if (ev && ev.isTrusted === false) return;
    if (Date.now() - p.at > 10 * 60000) { delete st.pending[id]; p.card.state = 'cancel'; p.card.result = ''; chatCardHook(id, p.card, 'expired'); chatRefresh(); toast('시간이 지나 취소되었습니다. 다시 요청해 주세요.'); return; }
    if (!(navigator.userActivation && navigator.userActivation.isActive)) { toast('화면의 버튼을 직접 눌러 주세요.'); return; }
    delete st.pending[id]; p.card.state = 'running'; p.card.result = '진행 중…'; chatRefresh();
    try {
      const r = await p.fn();
      if (S.userKey !== owner || S.chat !== st) return;
      p.card.state = r && r.ok === false ? 'err' : 'done';
      p.card.result = (r && r.text) || '처리했습니다.';
      chatAddCards(st, p.msg, (r && r.cards) || []);
    } catch (e) { if (S.userKey !== owner || S.chat !== st) return; logError('chatConfirm', e.message); p.card.state = 'err'; p.card.result = '처리하지 못했습니다: ' + String(e.message || e).slice(0, 100); }
    if (S.userKey !== owner || S.chat !== st) return;
    chatCardHook(id, p.card, p.card.state); chatRefresh(true); chatSave();
  }

  const CHAT_HELP = '아직 이해하지 못했습니다. 이렇게 말씀해 보세요.\n• 오늘 요약해줘 · 긴급 업무 알려줘\n• 미확인 메일 보여줘 · 결재할 문서 있어?\n• 오늘 뭐부터 해야 해? · ○○ 메일 무슨 내용이야?\n• 내일 일정 알려줘 · 연차 현황 알려줘\n• 11/12 연차 신청해줘 · 차량 예약 가능한 시간\n• 매일 9시에 아침 브리핑 해줘\n전체 목록은 “뭘 할 수 있어?”라고 물어보세요.';

  // ---------- Gemini 호출 (모델 자동 전환) ----------
  // deadline: 질문 전체의 마감 시각. 남은 시간이 없으면 다음 모델로 넘어가지 않고 한도 오류(kind 'limit')로 끝낸다.
  async function chatGemini(body, ctl, deadline = 0) {
    const st = chatState(), owner = S.userKey;
    const c = aiCfg();
    const avail = chatAvailable(await chatModelList(deadline));
    if (ctl.signal.aborted || S.chat !== st || S.userKey !== owner) throw Object.assign(new Error('abort'), {aborted: true});
    if (!avail.length) throw Object.assign(new Error('quota'), {status: 429, kind: 'quota', cooled: true});
    let last = null;
    for (const model of avail.slice(0, 3)) {
      const ms = chatLeft(deadline, 25000);
      if (!ms) throw chatLimitErr();
      const t = chatCallTimer(ctl, ms, 25000, deadline);
      try {
        let ok = false, status = 0, j = {}, errMsg = '', errDetails = null;
        if (chatFixed()) {
          try {
            j = await aiGenerate(c, model, body, {signal: t.signal, timeoutMs: t.ms + 1000});
            ok = true; status = 200;
          } catch (e) {
            if (e.name === 'AbortError' || e.aborted) throw Object.assign(new Error('abort'), {name: 'AbortError'});
            if (!e.status) throw Object.assign(new Error(String(e.message || e)), {status: 0, kind: e.kind === 'roster' ? 'roster' : e.extOld ? 'key' : 'net'});
            status = e.status; errMsg = String(e.message || ''); if (status === 401) errMsg = errMsg || 'API key';
          }
          if (ctl.signal.aborted || S.chat !== st || S.userKey !== owner) throw Object.assign(new Error('abort'), {name: 'AbortError'});
        } else if (typeof aiUseSw === 'function' && aiUseSw()) {
          const out = typeof aiOutbound === 'function' ? await aiOutbound(body) : {body, back: x => x};
          const sw = await aiSwCall({op: 'request', path: `models/${model}:generateContent`, body: out.body}, {signal: t.signal, timeoutMs: t.ms + 1000});
          if (ctl.signal.aborted || S.chat !== st || S.userKey !== owner) throw Object.assign(new Error('abort'), {name: 'AbortError'});
          ok = !!(sw && sw.ok); status = (sw && sw.status) || 0; j = out.back((sw && sw.data) || {}); errMsg = (sw && sw.error) || ('HTTP ' + status); errDetails = sw && sw.details;
          if (!ok && sw && sw.aborted) throw Object.assign(new Error('abort'), {name: 'AbortError'});
        } else {
          const out = typeof aiOutbound === 'function' ? await aiOutbound(body) : {body, back: x => x};
          const r = await fetch(`${AI_HOST}/models/${model}:generateContent`, {method: 'POST', headers: {'x-goog-api-key': c.key, 'Content-Type': 'application/json'}, body: JSON.stringify(out.body), signal: t.signal});
          j = out.back(await r.json().catch(() => ({})));
          if (ctl.signal.aborted || S.chat !== st || S.userKey !== owner) throw Object.assign(new Error('abort'), {name: 'AbortError'});
          ok = r.ok; status = r.status; errMsg = (j.error && j.error.message) || 'HTTP ' + r.status; errDetails = j.error && j.error.details;
        }
        // 답을 받는 도중에 끊기면 빈 답이 성공처럼 돌아올 수 있다. 시간 초과로 다룬다.
        if (ok && t.timedOut) throw Object.assign(new Error('abort'), {name: 'AbortError'});
        if (ok) { st.model = model; return j; }
        const ri = (errDetails || []).find(d => /RetryInfo/.test(d['@type'] || ''));
        // Claude·ChatGPT의 429는 분 단위 한도다. 모델이 하나뿐이라 Gemini처럼 30분 쉬면 그동안 AI를 못 쓴다.
        chatSetCool(model, chatFixed() && status === 429 ? 60000 : R.chatCooldownFor(status, errMsg, ri && ri.retryDelay));
        last = Object.assign(new Error(errMsg), {status, kind: R.chatErrorKind(status, errMsg)});
        if (status === 429 || status === 404 || status >= 500) continue; // 다음 모델로
        throw last;
      } catch (e) {
        if (e === last) throw e;
        if (e.name === 'AbortError') { if (ctl.signal.aborted || chatState().stopped || !t.timedOut) throw Object.assign(new Error('abort'), {status: 0, kind: 'net', aborted: true}); if (!t.short) chatSetCool(model, 60000); /* 남은 시간이 짧아 끊긴 모델은 느린 모델로 쉬게 하지 않는다 */ if (t.cut) throw chatLimitErr(); last = Object.assign(new Error('timeout'), {status: 0, kind: 'net'}); continue; }
        throw Object.assign(new Error(String(e.message || e)), {status: 0, kind: e.kind === 'roster' ? 'roster' : 'net'});
      } finally { t.end(); }
    }
    throw last || Object.assign(new Error('retry'), {status: 503, kind: 'server'});
  }

  // ② 조회 결과를 근거로 답을 다듬는다(가능하면 SSE 스트리밍, 실패해도 로컬 답이 남는다).
  async function chatCompose(text, res, ai, runSeq, deadline = chatDeadline('chat')) {
    if (typeof res.llm !== 'string' || !res.llm.trim()) return;
    const local = ai.text;
    const chip = {name: 'compose', label: 'AI 정리', state: 'run'};
    ai.tools.push(chip); chatRefresh();
    const st = chatState(), ctl = new AbortController();
    st.abort = ctl;
    try {
      const body = R.chatBuildRequest({system: R.CHAT_COMPOSE_SYSTEM, contents: [{role: 'user', parts: [{text: R.chatComposePrompt(text, res.llm)}]}], maxTokens: 500});
      const c = aiCfg();
      const avail = chatAvailable(await chatModelList(deadline));
      if (S.chat !== st || st.stopped || st.seq !== runSeq) return;
      let streamed = '';
      const out = typeof aiOutbound === 'function' ? await aiOutbound(body) : {body, text: x => x};
      // Claude·ChatGPT는 아직 나눠 받기(스트리밍)를 쓰지 않고 아래에서 한 번에 받는다.
      if (avail.length && !chatFixed()) {
        const model = avail[0];
        const ms = chatLeft(deadline, 20000);
        if (!ms) throw chatLimitErr();
        const t = chatCallTimer(ctl, ms, 20000, deadline);
        try {
          if (typeof aiUseSw === 'function' && aiUseSw()) {
            await aiSwCall({op: 'request', path: `models/${model}:streamGenerateContent?alt=sse`, body: out.body, stream: true}, {
              signal: t.signal, timeoutMs: t.ms + 1000,
              onChunk: chunk => { if (S.chat === st && !st.stopped && st.seq === runSeq && chunk) { streamed += chunk; ai.text = out.text(streamed, true); ai.composed = true; if (typeof chatRefreshSoon === 'function') chatRefreshSoon(); else chatRefresh(); } },
            });
            if (streamed.trim() && !st.stopped && st.seq === runSeq) { ai.text = out.text(streamed); st.model = model; chip.state = 'ok'; return; }
          } else {
            const resp = await fetch(`${AI_HOST}/models/${model}:streamGenerateContent?alt=sse`, {method: 'POST', headers: {'x-goog-api-key': c.key, 'Content-Type': 'application/json'}, body: JSON.stringify(out.body), signal: t.signal});
            if (resp.ok && resp.body && typeof resp.body.getReader === 'function') {
              const reader = resp.body.getReader(), dec = new TextDecoder();
              let buf = '';
              while (true) {
                const {done, value} = await reader.read();
                if (done || S.chat !== st || st.stopped || st.seq !== runSeq) break;
                buf += dec.decode(value, {stream: true});
                const lines = buf.split('\n'); buf = lines.pop() || '';
                for (const ln of lines) {
                  if (!ln.startsWith('data:')) continue;
                  try {
                    const j = JSON.parse(ln.slice(5));
                    const chunk = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
                    if (chunk) { streamed += chunk; ai.text = out.text(streamed, true); ai.composed = true; if (typeof chatRefreshSoon === 'function') chatRefreshSoon(); else chatRefresh(); }
                  } catch {}
                }
              }
              if (streamed.trim() && !st.stopped && st.seq === runSeq) { ai.text = out.text(streamed); st.model = model; chip.state = 'ok'; return; }
            }
          }
        } catch {} finally { t.end(); }
      }
      if (S.chat !== st || st.stopped || st.seq !== runSeq) return;
      const r = R.chatParseResponse(await chatGemini(body, ctl, deadline));
      if (S.chat !== st || st.stopped || st.seq !== runSeq) return;
      if (r.text) { ai.text = r.text; ai.composed = true; chip.state = 'ok'; return; }
    } catch (e) {
      if (!st.stopped && st.seq === runSeq) logError('chatCompose', e.message);
      // 쓰다 만 문장 대신 먼저 보여 준 조회 결과로 되돌리고, 정리를 마치지 못했다고 알린다.
      if (e.kind === 'limit' && !st.stopped && st.seq === runSeq) { ai.text = local; ai.composed = false; ai.cards.push({type: 'note', tone: 'warn', text: `${R.chatErrorHint(0, '', 'limit')} AI 정리 없이 조회 결과만 보여 드립니다.`}); }
      if (e.kind === 'roster' && !st.stopped && st.seq === runSeq) { ai.text = local; ai.composed = false; ai.cards.push({type: 'note', tone: 'warn', text: `${R.chatErrorHint(0, '', 'roster')} AI 정리 없이 조회 결과만 보여 드립니다.`}); }
      if (e.kind === 'key' && st.seq === runSeq && !ai.cards.some(c => c.type === 'setup')) ai.cards.push({type: 'setup', reason: '저장된 AI 키가 거절되었습니다. 다시 연결해 주세요.'});
    }
    ai.tools = ai.tools.filter(t => t !== chip);
  }

  // ③ 로컬이 못 알아들은 말: AI가 도구를 골라 부른다.
  // 시간 한도에 닿으면 그때까지 조회한 결과를 보여 주고 멈췄다고 알린다. 조회한 것이 없으면 한도 오류를 그대로 올린다.
  async function chatRunAi(text, ai, runSeq, deadline = chatDeadline('chat')) {
    const st = chatState(), ctl = new AbortController();
    st.abort = ctl;
    const rephrase = /(?:방금|직전|앞서|위에|그것|그거)/.test(text) && /(?:다시|문장|요약|정리|간결|설명|표현)/.test(text);
    const recent = st.msgs.slice(rephrase ? -3 : -9, -2).filter(m => m.text && m.state === 'done' && chatHistoryCurrent(m.at) && m.role === 'ai' && m.historySafe === true)
      // 팀의 화면 답변은 이미 AI에 공개된 요약으로 작성됐다. 로컬 답변은 검토된 요약만 넘긴다.
      .map(m => R.chatSanitizeText(rephrase && m.team && m.composed ? m.text : m.historyText || m.text, 400));
    if (rephrase && !recent.length) { ai.text = '직전 답변을 안전하게 이어받을 수 없습니다. 바꾸고 싶은 문장을 직접 알려 주세요.'; return; }
    const contents = [{role: 'user', parts: [{text: JSON.stringify({'요청': R.chatSanitizeText(text, 600), '직전 답변': recent})}]}];
    const tools = rephrase ? [] : R.chatToGeminiTools([...CHAT_TOOLS.values()]);
    const system = rephrase ? R.CHAT_REPHRASE_SYSTEM : R.chatSystemPrompt(chatNowStr());
    const texts = [], calls = new Map(); let anySuccess = false, scheduleVerified = false, relevantSuccess = false, privateResult = false;
    const expectedTool = R.chatIntent(text, new Date()).tool;
    // 행사·사업 같은 대상 낱말이 있을 때만 모호하다고 본다(날짜만 있는 비교 질문은 일반 일정 조회로 답한다, v0.86.0).
    const ambiguousSchedule = /(일정|스케줄|약속|회의)/.test(text) && !R.chatIntent(text, new Date()).tool && !!R.chatScheduleSubject(text);
    // 대상이 모호할 때는 도구 호출을 강제하지 않아 확인 질문을 할 수 있어야 한다.
    const needTool = !ambiguousSchedule && /일정|할\s*일|연차|근태|근무|출장|휴가|예산|결재|상신|메일|공지|알림|공문|차량|예약|지문|실적|기한|마감|신청|자동화|브리핑/.test(text);
    let cut = false; const skipped = [];
    for (let round = 0; round < 3 && !cut; round++) {
      if (S.chat !== st || st.stopped || st.seq !== runSeq) return;
      const mode = round === 0 && needTool ? 'ANY' : 'AUTO';
      let j;
      try { j = await chatGemini(R.chatBuildRequest({system, contents, tools, maxTokens: 1024, toolMode: mode}), ctl, deadline); }
      catch (e) { if (!e || e.kind !== 'limit' || !calls.size) throw e; cut = true; break; }
      if (S.chat !== st || st.stopped || st.seq !== runSeq) return;
      const r = R.chatParseResponse(j);
      if (r.blocked) throw Object.assign(new Error('blocked'), {status: 200, kind: 'blocked'});
      if (r.error && !r.calls.length) throw Object.assign(new Error(r.error), {status: 200, kind: 'server'});
      if (rephrase) { ai.text = r.calls.length ? '문장 편집만 할 수 있어 새 조회나 실행은 하지 않았습니다.' : r.text; ai.historySafe = false; return; }
      if (!r.calls.length) {
        if (ambiguousSchedule && !scheduleVerified) { ai.text = '일정 대상을 확인하지 못했습니다. 행사·사업명과 날짜, 그룹웨어 또는 구글 캘린더 중 확인할 곳을 알려 주세요. 아직 일정을 조회하지 않았습니다.'; return; }
        if (round === 0 && needTool && !texts.length) { ai.text = '그룹웨어 자료를 조회할 도구가 호출되지 않아 단정적으로 답할 수 없습니다. 구체적으로 다시 질문해 주세요.'; return; }
        if (texts.length && !anySuccess) { ai.text = R.chatJoinTexts(texts); return; }
        if (needTool && expectedTool && !relevantSuccess) { ai.text = '요청에 맞는 자료를 확인하지 못했습니다. 해당 자료는 아직 조회하지 않았습니다.'; return; }
        if (needTool && !expectedTool && texts.length) { ai.text = R.chatJoinTexts(texts); return; }
        ai.text = privateResult ? (R.chatJoinTexts(texts) || '조회 결과는 화면의 카드에서 확인해 주세요.') : (r.text || R.chatJoinTexts(texts)); ai.historySafe = false; return;
      }
      let fc = 0;
      const keptParts = r.parts.filter(p => !p.functionCall || (++fc <= 4));
      contents.push({role: 'model', parts: keptParts});
      const resp = [];
      for (const call of r.calls.slice(0, 4)) {
        if (S.chat !== st || st.stopped || st.seq !== runSeq) return;
        const ck = R.chatCallKey(call.name, call.args), dup = calls.get(ck);
        // 시작한 조회는 끝까지 두되, 남은 시간이 없으면 다음 조회를 새로 시작하지 않는다.
        if (!dup && calls.size && !chatLeft(deadline, 25000)) { cut = true; skipped.push((CHAT_TOOLS.get(call.name) || {}).label || '다른 조회'); continue; }
        const res = dup || await chatExec(call.name, call.args, ai, {userText: text, viaAi: true});
        if (!dup) calls.set(ck, res);
        if (S.chat !== st || st.stopped || st.seq !== runSeq) return;
        if (res.ok) { anySuccess = true; if (call.name === expectedTool) relevantSuccess = true; if (call.name === 'get_schedule' && call.args && typeof call.args.query === 'string' && call.args.query.trim().length >= 2) scheduleVerified = true; }
        if (res.text && !dup) texts.push(res.text);
        if (res.ok && (!CHAT_LLM_SUMMARY.has(call.name) || typeof res.llm !== 'string')) privateResult = true;
        const safeText = res.ok ? (CHAT_LLM_SUMMARY.has(call.name) && typeof res.llm === 'string' ? res.llm : '도구 실행 결과는 화면에 표시됩니다. 상세 자료는 외부 AI에 전달하지 않았습니다.') : (/자동 저장하지 않았습니다|현재 요청에 없는 직원을 추정|특정 행사나 사업|행사·사업 일정인지 직원 근태/.test(res.text || '') ? res.text : '도구 실행에 실패하거나 차단되었습니다.');
        resp.push({functionResponse: {name: call.name, response: {result: {ok: !!res.ok, text: R.chatSanitizeText(safeText, 600)}}}});
      }
      contents.push({role: 'user', parts: resp});
    }
    if (S.chat !== st || st.stopped || st.seq !== runSeq) return;
    if (calls.size && !chatLeft(deadline, 25000)) cut = true; // 마지막 조회가 한도를 넘겨 끝났으면 정리까지 마친 답처럼 보이지 않게 한다
    const joined = R.chatJoinTexts(texts);
    const missed = ambiguousSchedule && !scheduleVerified ? '일정 대상을 확인하지 못했습니다. 아직 일정을 조회하지 않았습니다.' : needTool && expectedTool && !relevantSuccess && anySuccess ? '요청에 맞는 자료를 확인하지 못했습니다. 해당 자료는 아직 조회하지 않았습니다.' : '';
    if (cut) {
      ai.text = [missed, joined].filter(Boolean).join('\n\n') || (anySuccess ? '조회 결과는 화면의 카드에서 확인해 주세요.' : '요청한 자료를 확인하지 못했습니다.');
      ai.historySafe = false;
      ai.cards.push({type: 'note', tone: 'warn', text: `${R.chatErrorHint(0, '', 'limit')} 그때까지 조회한 결과만 보여 드립니다.${skipped.length ? ` 조회하지 못한 것: ${[...new Set(skipped)].join(', ')}` : ''}`});
      return;
    }
    ai.text = missed || joined || '요청을 정리하지 못했습니다. 조금 더 구체적으로 말씀해 주세요.';
  }

  async function chatSend(text, opt = {}) {
    const st = chatState();
    text = String(text || '').trim().slice(0, 1000);
    if (!text || st.busy) return;
    // opt.auto: 자동화가 대신 보낸 문장. 로컬 라우터의 조회 도구만 쓰고 외부 AI는 부르지 않는다.
    const auto = opt && opt.auto ? String(opt.auto).slice(0, 24) : '';
    // v1.80.0: 자동화마다 켠 경우에만 에이전트 팀이 정리한다(외부 AI 사용, 조회만). AI 연결·팀 설정이 꺼져 있으면 지금처럼 로컬 조회.
    const autoTeam = !!auto && opt.team === true && typeof chatRunTeam === 'function' && typeof agentTeamCfg === 'function' && agentTeamCfg().mode !== 'off' && chatMode().ready && allowed('aiAssistant');
    st.busy = true; st.stopped = false;
    const runSeq = ++st.seq, owner = S.userKey, askedAt = Date.now();
    chatPush('user', text, auto ? {auto} : {});
    const ai = chatPush('ai', '', {state: 'pending'});
    st.activeReply = ai;
    chatRefresh();
    try {
      const ready = !auto && chatMode().ready && allowed('aiAssistant');
      const weekday = /^(?:(?:오늘|내일|모레|어제|그제|그저께|\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}[/.]\d{1,2})\s*)?(?:은|는|이|가)?\s*(?:무슨|몇)\s*요일(?:이야|인가요|이에요|입니까|인지|이니|이죠|일까|알려줘|인가)?[?？!\s]*$/.test(text);
      let it = weekday ? {tool: 'get_weekday', args: {date: (R.chatParseDate(text, new Date()) || {}).date || (/\d/.test(text) ? 'invalid' : 'today')}, confidence: 1} : R.chatScheduleFollowup(text, st.ctx.lastRead) || R.chatFollowupIntent(text, st.ctx.lastRead, new Date()) || R.chatIntent(text, new Date());
      // v0.96.0 대화 이어가기: 고쳐 말하기("아니 두 번째 거") → 방금 도구를 그 순번으로, 말투만 바꾸기("더 짧게") → 직전 답의 첫 문장, "그날" → 앞 날짜
      { const ci = typeof R.chatCorrectIndex === 'function' ? R.chatCorrectIndex(text) : 0, la = st.ctx.lastIndexed;
        if (ci && la && Date.now() - la.at < 30 * 60000 && CHAT_TOOLS.has(la.tool)) it = {tool: la.tool, args: {...la.args, index: ci}, confidence: 1}; }
      { const rf = typeof R.chatRefine === 'function' ? R.chatRefine(text) : null, ll = st.ctx.lastList; // v0.99.0 "그중에 안 읽은 거만"
        if (rf && ll && Date.now() - ll.at < 30 * 60000 && ((ll.tool === 'list_mail' && (rf.filter || rf.important)) || (ll.tool === 'get_staff_status' && rf.kind) || (ll.tool === 'list_approvals' && rf.status))) it = {tool: ll.tool, args: {...ll.args, ...rf}, confidence: 1}; }
      if (!it.tool && typeof R.chatStyleOnly === 'function' && R.chatStyleOnly(text)) {
        const prev = [...st.msgs].reverse().find(m => m.role === 'ai' && m !== ai && m.text && m.state === 'done');
        const first = prev ? String(prev.text).replace(/\s+/g, ' ').split(/(?<=[.!?。])\s+|\s\/\s/)[0] : '';
        ai.text = first ? first.slice(0, 160) : '줄일 앞 답변이 없습니다. 무엇을 짧게 정리할지 말씀해 주세요.'; ai.state = 'done';
        if (st.seq === runSeq) { st.busy = false; st.abort = null; st.activeReply = null; }
        chatSave(); chatRefresh(true); return;
      }
      if (typeof R.chatRefersDay === 'function' && R.chatRefersDay(text) && st.ctx.lastRead && st.ctx.lastRead.args && /^\d{4}-\d{2}-\d{2}$/.test(String(st.ctx.lastRead.args.date || '')) && ['get_schedule', 'get_staff_status', 'get_resource_status'].includes(it.tool) && !R.chatParseDate(text, new Date())) it = {...it, args: {...it.args, date: st.ctx.lastRead.args.date}};
      // 우선순위 질문에만 표시 개수를 좁힌다. 목록 순서는 기존 홈 기준을 유지한다.
      if (it.tool === 'list_tasks' && /(?:제일|가장)\s*(?:먼저|우선)|맨\s*먼저/.test(text) && !/(신청|등록|삭제|변경|보내|예약)/.test(text)) {
        const target = R.chatParseDate(text, new Date());
        it = {...it, args: {...it.args, limit: 1, ...(target ? {requested_date: target.date} : {})}};
      }
      // v1.28: 예약 되묻기 뒤 "하지 마"·"아니 예약하지 마"(날짜가 없어도)는 슬롯을 지우고 그만뒀다고만 답한다. 다음 말에 취소한 예약이 이어지지 않게.
      if ((!it.tool || it.confidence < 0.9) && st.ctx && st.ctx.pendingSlot && /^reserve_/.test(st.ctx.pendingSlot.tool) && typeof R.chatResourceAsk === 'function' && (R.chatResourceAsk(text) || {}).stop) {
        st.ctx.pendingSlot = null;
        ai.text = '알겠습니다. 준비하던 예약은 그만뒀습니다. 아무것도 예약하지 않았습니다.'; ai.state = 'done';
        if (st.seq === runSeq) { st.busy = false; st.abort = null; st.activeReply = null; }
        chatSave(); chatRefresh(true); return;
      }
      if ((!it.tool || it.confidence < 0.9) && st.ctx && st.ctx.pendingSlot) {
        const dt = R.chatParseDate(text, new Date()), rg = R.chatParseRange(text);
        if (dt || rg.start) {
          const merged = {...st.ctx.pendingSlot.args, ...(dt ? {date: dt.date, ...(dt.end ? {end_date: dt.end} : {})} : {}), ...(rg.start ? {start: rg.start} : {}), ...(rg.end ? {end: rg.end} : {})};
          if (st.ctx.pendingSlot.tool === 'prepare_schedule' && typeof R.chatScheduleRequest === 'function') { const sr = R.chatScheduleRequest(text, new Date()); Object.assign(merged, sr.date ? {date: sr.date} : {}, sr.start ? {start: sr.start, end: sr.end} : {}); delete merged.end_date; }
          // v1.28 자원 예약: 앞 문장과 이어 말을 함께 도구에 넘긴다(앞 문장의 승용차·"말고"가 사라지지 않게).
          // 이어 말에 자원 이름이 있으면 그 자원으로, 종류 말만 있으면 앞에서 정한 자원은 두고 종류만 따른다(그 종류에 없으면 도구가 묻는다).
          // 앞에 이름 없이 종류만 있었고 이어 말의 종류가 다르면 이어 말의 종류로. 빼거나 부정하는 말이 있으면 바꾸지 않는다(도구가 묻는다).
          let slotText = `${st.ctx.pendingSlot.text || ''} ${text}`.trim();
          const ra = st.ctx.pendingSlot.tool === 'reserve_vehicle' && typeof R.chatResourceAsk === 'function' ? R.chatResourceAsk(text) : null;
          if (ra && ra.found && !ra.stop && !ra.neg) {
            const pk = typeof R.resKindOfText === 'function' ? R.resKindOfText(merged.kind || '') : merged.kind || '';
            if (ra.resource) { delete merged.kind; delete merged.resource; Object.assign(merged, ra.kind ? {kind: ra.kind} : {}, {resource: ra.resource}); slotText = text; }
            else if (merged.resource) { if (ra.kind) merged.kind = ra.kind; }
            else if (ra.kind && ra.kind !== pk) { merged.kind = ra.kind; slotText = text; }
          }
          it = ra && ra.stop ? (st.ctx.pendingSlot = null, it) : {tool: st.ctx.pendingSlot.tool, args: merged, confidence: 1, userText: slotText};
        }
      }
      // "그거/그 메일"은 앞에서 다룬 메일(대화 초점)로 채운다(v0.86.0).
      const fx = !weekday && typeof cuFocus === 'function' && R.chatRefersBack(text) ? cuFocus() : null;
      if (fx) {
        const ref = {mail_key: fx.key || '', uid: fx.uid, box: fx.box};
        if (['draft_mail_reply', 'read_mail', 'check_sent_reply'].includes(it.tool)) it = {...it, args: {...it.args, ...ref, query: ''}, confidence: 1};
        else if (it.tool === 'add_todo') it = {...it, args: {title: `메일 처리: ${fx.title}`.slice(0, 80), due: it.args.due || (fx.local && fx.local.deadlines && fx.local.deadlines[0]) || ''}, confidence: 1};
        else if ((!it.tool || it.tool === 'list_tasks') && /(내용|요약|요점|핵심|뭐래|해야|필요|기한|언제까지|첨부)/.test(text)) it = {tool: 'read_mail', args: ref, confidence: 1};
      }
      // 기능 안내를 문장으로 요청한 경우에는 버튼 목록을 재출력하지 않는다. AI 연결 없이도 형식을 지킨다.
      const proseCaps = it.tool === 'get_capabilities' && /(?:문장|서술)(?:으로|형태|식)?/.test(text);
      const localSure = !!fx || it.tool === 'small_talk' || ((['plan_priorities', 'check_risks'].includes(it.tool) || (['get_weekly_summary', 'get_overview'].includes(it.tool) && /(문단|줄글)/.test(text))) && !/(문장|서술|표로|비교)/.test(text)) || (CHAT_LOCAL_FIRST.has(it.tool) && it.confidence >= 1 && ((it.args && it.args.compare) || it.tool === 'multi_read' || !/(?:그리고|그다음|동시에|함께|각각|비교|차이|이유|왜|설명|자세히|서술|문장으로|표로|문단|줄글)/.test(text)) && !/(?:방금|직전|앞서|위에)\s*(?:답|말|내용)?/.test(text));
      const preferAi = ready && it.tool !== 'get_leave_status' && !auto && !weekday && !proseCaps && !localSure && !(st.ctx && st.ctx.pendingSlot) && R.chatPreferGemini(text);
      // v1.79.0 에이전트 팀: 여러 분야·계획 질문은 팀이 나눠 처리한다(설정 '에이전트 팀'). 이어 말·지시어·두 가지 한 번에(multi_read)는 기존 길로.
      const useTeam = autoTeam || ready && !auto && !weekday && !proseCaps && !fx && !(st.ctx && st.ctx.pendingSlot) && it.tool !== 'multi_read' && it.tool !== 'small_talk' && typeof chatRunTeam === 'function' && typeof teamWanted === 'function' && teamWanted(text, it, localSure);
      const known = !useTeam && !preferAi && it.tool && it.confidence >= (ready ? 0.9 : 0.6) && CHAT_TOOLS.has(it.tool);
      if (known) {
        const res = await chatExec(it.tool, it.args, ai, {userText: it.userText || text, viaAi: false, auto: !!auto});
        if (S.userKey !== owner || S.chat !== st || st.seq !== runSeq) return;
        st.ctx.lastRead = res.ok && ['get_schedule', 'get_staff_status', 'get_resource_status'].includes(it.tool) ? {tool: it.tool, args: it.args} : null;
        // 순번으로 고른 도구는 고쳐 말하기에 쓰려고 기억한다(메모리에만)
        if (it.args && it.args.index && ['read_mail', 'read_doc', 'open_item', 'draft_mail_reply', 'check_sent_reply'].includes(it.tool)) st.ctx.lastIndexed = {tool: it.tool, args: {...it.args}, at: Date.now()};
        if (res.ok && ['list_mail', 'get_staff_status', 'list_approvals'].includes(it.tool)) st.ctx.lastList = {tool: it.tool, args: {...it.args}, at: Date.now()};
        if (S.chat !== st || st.stopped || st.seq !== runSeq) { ai.text = ai.text || '중지했습니다.'; }
        else {
          if (auto) ai.autoCount = res.ok && res.data && Number.isInteger(res.data.count) ? res.data.count : -1; // 자동화 '알릴 내용 없을 때만' 판단용(저장하지 않음)
          if (proseCaps && res.ok) { ai.cards = []; ai.text = res.text || res.llm || ''; }
          else ai.text = res.text || '';
          if (res.ok && (it.tool === 'get_capabilities' || (CHAT_LLM_SUMMARY.has(it.tool) && typeof res.llm === 'string'))) { ai.historySafe = true; ai.historyText = typeof res.llm === 'string' ? res.llm : ai.text; }
          ai.state = 'done'; chatRefresh();   // ① 로컬 답을 먼저 보여 준다
          const def = CHAT_TOOLS.get(it.tool);
          if (ready && res.ok && def.kind !== 'act' && CHAT_COMPOSE.has(it.tool) && !st.stopped && (res.cards || []).length + (res.text || '').length > 30 && chatAvailable(await chatModelList(chatDeadline('chat', askedAt))).length && st.seq === runSeq) await chatCompose(text, res, ai, runSeq, chatDeadline('chat', askedAt));
        }
      } else if (!auto && !autoTeam && R.chatNotDoing(text)) {
        // 대신 하지 않는 일(상신·결재 승인·삭제, 남의 근무시간)은 AI에 넘기지 않고 그 자리에서 알린다.
        st.ctx.lastRead = null;
        ai.text = R.chatNotDoing(text);
      } else if ((ready || autoTeam) && (useTeam || chatAvailable(await chatModelList(chatDeadline('chat', askedAt))).length) && st.seq === runSeq) {
        st.ctx.lastRead = null;
        try { if (useTeam) await chatRunTeam(text, ai, runSeq, {deadline: chatDeadline('team', askedAt), ...(autoTeam ? {auto: true} : {})}); else await chatRunAi(text, ai, runSeq, chatDeadline('chat', askedAt)); if (autoTeam) ai.autoOutcome = ai.text ? 'result' : 'failed'; }
        catch (e) {
          if (S.chat !== st || st.stopped || st.seq !== runSeq) ai.text = ai.text || '중지했습니다.';
          else if (autoTeam && it.tool && CHAT_TOOLS.has(it.tool)) {
            // 자동화 팀 정리가 실패하면(한도 등) 예전처럼 로컬 조회 결과를 남긴다.
            logError('autoTeam', String(e && e.message || e));
            const res = await chatExec(it.tool, it.args, ai, {userText: text, viaAi: false, auto: true});
            ai.text = (res.text || '') + `\n\n(${e && e.kind === 'limit' ? '시간이 길어져 ' : ''}AI 팀 정리를 하지 못해 기본 조회 결과만 보여 드립니다.)`;
            if (res.ok && res.data && Number.isInteger(res.data.count)) ai.autoCount = res.data.count;
            ai.autoOutcome = res.ok ? 'result' : 'failed';
          } else {
            logError('chatAi', e.message);
            if (!ai.text && e.kind === 'limit') ai.text = R.chatErrorHint(0, '', 'limit'); // 알아듣지 못한 것이 아니라 시간이 다 된 것이다
            else if (!ai.text) { ai.text = CHAT_HELP; if (e.kind === 'key') ai.cards.push({type: 'setup', reason: '저장된 AI 키가 거절되었습니다. 다시 연결해 주세요.'}); else if (!e.cooled) ai.cards.push({type: 'note', tone: 'warn', text: R.chatErrorMessage(e.status || 0, e.message, e.kind || '')}); }
          }
        }
      } else if (S.chat !== st || S.userKey !== owner || st.seq !== runSeq) {
        return;
      } else if (auto) {
        st.ctx.lastRead = null;
        ai.text = '이 자동화 문장은 정해진 조회로 알아듣지 못해 실행하지 않았습니다. 자동화를 지우고 다시 등록해 주세요.';
      } else {
        st.ctx.lastRead = null;
        ai.text = /(일정|스케줄|약속|회의)/.test(text) ? '어떤 일정인지 확인이 필요합니다. 행사·사업 일정인지 직원의 근태 일정인지, 그리고 그룹웨어 일정인지 구글 캘린더인지 알려 주세요.' : CHAT_HELP;
        if (!chatMode().ready) ai.cards.push({type: 'setup', reason: 'AI를 연결하면 이렇게 정해진 문장이 아니어도 자유롭게 시킬 수 있습니다.'});
      }
    } catch (e) { if (S.userKey !== owner || S.chat !== st || st.seq !== runSeq) return; logError('chatSend', e.message); ai.text = '처리하지 못했습니다: ' + String(e.message || e).slice(0, 100); ai.state = 'error'; }
    if (S.userKey !== owner || S.chat !== st || st.seq !== runSeq) return; // 이전 계정의 결과를 새 계정에 저장·표시하지 않는다.
    if (ai.state === 'pending') ai.state = 'done';
    if (!ai.text && !ai.cards.length) ai.text = '결과가 없습니다.';
      else ai.text = String(ai.text || '').replace(/`?\b([a-z]+(?:_[a-z]+)+)\b`?/g, (m, n) => CHAT_TOOLS.has(n) ? '“' + CHAT_TOOLS.get(n).label + '”' : m); // v1.3.0
    if (st.seq === runSeq) { st.busy = false; st.abort = null; st.activeReply = null; }
    chatSave(); chatRefresh(true); // 답이 끝나면 맨 아래(확인 카드 포함)가 보이게
  }
