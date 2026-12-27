// GW 비서 · 에이전트 팀 실행(v1.79.0). 한 AI가 61개 도구를 다 들고 답하던 것을, 역할을 나눈 여러 담당이 함께 처리한다.
// 흐름(microsoft/ai-agents-for-beginners 7·8·9강): ① 조정 담당이 요청을 나눠 계획(JSON) → ② 전문 담당 1~3명이 자기 도구만으로 동시에 조회
//   → ③ 정리 담당이 보고를 엮어 하나의 답 → ④ 검토 담당이 근거와 맞는지 확인하고 고침(빠진 분야가 있으면 한 번 더 조회) → ⑤ AI 없이 숫자 근거 확인.
// 역할마다 연결된 AI 회사(Gemini·ChatGPT·Claude)를 고르고, 한 곳이 한도·장애면 다음 곳으로 넘어간다(R.teamAssign).
// 지키는 약속: 도구 실행은 chatExec 한 곳(쓰기는 확인 카드만·현재 요청과 맞는 실행만), 외부 AI에는 검토된 요약(res.llm)만, 질문당 AI 호출 수 한도, 진행 단계는 화면에 보이고 감사 기록에 남긴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. engine.js가 typeof 가드로 teamWanted·chatRunTeam을 부른다.

  const TEAM_MODES = ['auto', 'always', 'off'];
  const TEAM_PICKS = ['auto', 'gemini', 'openai', 'claude'];
  const TEAM_MAX = [4, 6, 8, 12];
  /** 설정 '비서·AI'의 에이전트 팀 값(없으면 기본값). */
  function agentTeamCfg() {
    const s = (S && S.settings) || {};
    return {
      mode: TEAM_MODES.includes(s.aiTeam) ? s.aiTeam : 'auto',
      review: s.aiTeamReview !== false,
      lead: TEAM_PICKS.includes(s.aiLead) ? s.aiLead : 'auto',
      worker: TEAM_PICKS.includes(s.aiWorker) ? s.aiWorker : 'auto',
      leadTier: s.aiLeadTier === 'fast' ? 'fast' : 'smart',
      maxCalls: TEAM_MAX.includes(Number(s.aiTeamMax)) ? Number(s.aiTeamMax) : 8,
    };
  }
  // 팀으로 처리할지. 로컬 규칙이 확실히 아는 한 가지 조회와 한 가지 신청·예약은 기존 길(빠르고 AI 호출이 적음)로 둔다.
  function teamWanted(text, it, localSure) {
    if (typeof allowed === 'function' && !allowed('aiAssistant')) return false;
    const c = agentTeamCfg();
    if (c.mode === 'off') return false;
    if (typeof R.chatScreenDirect === 'function' && R.chatScreenDirect(it, text)) return false; // 게시판·수신확인 등은 바로 조회한다
    const domains = R.teamDomainsOf(text).length;
    const def = it && it.tool ? CHAT_TOOLS.get(it.tool) : null;
    if (def && def.kind === 'act' && it.confidence >= 0.9 && domains < 2) return false;
    if (c.mode === 'always') return !localSure;
    if (localSure && domains < 2) return false;
    return R.teamShouldUse(text, 'auto');
  }
  const teamLabel = p => (R.AI_PROVIDER_SHORT && R.AI_PROVIDER_SHORT[p]) || p;
  /** AI 설정 창에 보이는 팀 설정 요약. */
  function teamSettingsNote() {
    const c = agentTeamCfg(), con = typeof aiConnected === 'function' ? aiConnected() : [];
    const mode = {auto: '여러 분야·계획 질문에만', always: 'AI로 넘어가는 모든 질문에', off: '쓰지 않음'}[c.mode];
    return `<div class="box u-mt-10px"><b>에이전트 팀</b> · ${esc(mode)}${c.mode === 'off' ? '' : ` · 답 검토 ${c.review ? '켬' : '끔'} · 질문당 AI 호출 최대 ${c.maxCalls}회`}<div class="muted u-fs-12px u-mt-4px">조정·전문(일정·근태·메일·예산·업무)·정리·검토 담당이 나눠 처리합니다. ${con.length > 1 ? `연결한 ${esc(con.map(x => teamLabel(x.id)).join('·'))}를 역할별로 나눠 쓰고, 한 곳이 한도에 닿으면 다른 곳으로 이어 갑니다.` : '다른 회사 AI를 더 연결하면 역할별로 나눠 쓰고 한도에 닿을 때 서로 대신합니다.'} </div><button class="btn sm u-mt-8px" data-act="setOpen" data-v="set-ai">에이전트 팀 설정 바꾸기</button></div>`;
  }

  // ---------- 회사·모델 고르기 ----------
  async function teamGeminiModels(deadline = 0) {
    const prim = typeof aiConnected === 'function' ? (aiConnected()[0] || {}).id : 'gemini';
    if (prim === 'gemini') return chatModelList(deadline);
    const cached = store.get('teamGemModels', null);
    if (cached && Array.isArray(cached.list) && cached.list.length && Date.now() - cached.at < 12 * 3600000) return cached.list;
    const list = await chatListOnce('teamGemModels', aiKeyOf('gemini'), deadline);
    if (list) return list;
    return ['gemini-flash-lite-latest', 'gemini-flash-latest'];
  }
  /** 회사와 등급(fast·smart)에 맞는 모델 후보(쉬는 중인 모델 제외). */
  async function teamModels(provider, tier, deadline = 0) {
    const saved = ((typeof aiConnected === 'function' ? aiConnected() : []).find(x => x.id === provider) || {}).model || '';
    let list;
    // Gemini 상위 등급: 가장 좋은 flash 하나를 먼저 시도하고, 안 되면 바로 전문 담당이 쓰던 빠른 모델로(최신 flash가 붐비거나 무료 한도가 없을 수 있다, v1.79.2 실화면).
    if (provider === 'gemini') { const g = chatAvailable(await teamGeminiModels(deadline)); const top = g.filter(m => !/lite/.test(m)); list = tier === 'smart' ? [top[0], g[0], ...g] : g; }
    else if (provider === 'openai') list = tier === 'smart' ? [R.OPENAI_SMART_MODEL, saved || R.OPENAI_DEFAULT_MODEL] : [saved || R.OPENAI_DEFAULT_MODEL, ...(R.OPENAI_FALLBACK_MODELS || [])];
    else list = tier === 'smart' ? [R.CLAUDE_SMART_MODEL, saved || R.CLAUDE_DEFAULT_MODEL] : [saved || R.CLAUDE_DEFAULT_MODEL];
    return chatAvailable([...new Set(list.filter(Boolean))]);
  }
  /** 역할에 맞는 AI로 한 번 답을 받는다. 한도(429)·없음(404)·장애(5xx)·시간 초과면 다음 모델·다음 회사로 넘어간다. 질문 전체 마감(run.deadline)까지 남은 시간이 없으면 넘어가지 않고 멈춘다(run.cut). */
  async function teamLlm(role, body, run, step) {
    if (typeof aiCall !== 'function') throw Object.assign(new Error('AI 연결 도구가 없습니다'), {status: 0, kind: 'net'});
    const cands = R.teamAssign(role, run.connected, run.cfg);
    // 뒤에 꼭 남겨야 할 호출 수(역할별): 조정 뒤에는 전문 1·정리 1·검토, 전문 뒤에는 정리·검토. 정리 담당은 한도가 남아 있으면 늘 일한다(모자라면 검토를 건너뛴다, v1.79.1).
    const reserve = {plan: 2 + (run.cfg.review ? 1 : 0), work: 1 + (run.cfg.review ? 1 : 0)}[role] || 0;
    let last = null;
    for (const cand of cands) {
      const models = (await teamModels(cand.provider, cand.tier, run.deadline)).slice(0, 2);
      for (const model of models) {
        if (run.stopped()) throw Object.assign(new Error('abort'), {name: 'AbortError', aborted: true});
        const ms = chatLeft(run.deadline, 25000);
        if (!ms) throw teamCut(run);
        // 한도 확인과 차감은 같은 자리에서(동시에 도는 담당이 남겨 둔 몫을 쓰지 않게).
        if (run.calls + reserve >= run.cfg.maxCalls) throw Object.assign(new Error('budget'), {kind: 'budget'});
        run.calls++; run.trace.calls = run.calls;
        const t = chatCallTimer(run.ctl, ms, 25000, run.deadline);
        try {
          const j = await aiCall(cand.provider, model, body, {signal: t.signal, timeoutMs: t.ms + 1000});
          if (t.timedOut) throw Object.assign(new Error('abort'), {name: 'AbortError'}); // 받는 도중 끊긴 빈 답을 성공으로 보지 않는다
          if (step) { step.provider = cand.provider; step.model = model; }
          return j;
        } catch (e) {
          if (run.stopped() || (e && (e.name === 'AbortError' || e.aborted) && !t.timedOut)) throw Object.assign(new Error('abort'), {name: 'AbortError', aborted: true});
          if (t.timedOut && t.cut) { if (!t.short) chatSetCool(model, 60000); throw teamCut(run); } // 남은 시간이 짧아 끊긴 모델은 느린 모델로 쉬게 하지 않는다
          const status = (e && e.status) || 0;
          const why = t.timedOut ? 'timeout' : String((e && e.message) || e);
          last = Object.assign(new Error(why), {status, kind: t.timedOut || !status ? 'net' : R.chatErrorKind(status, why)});
          if (t.timedOut) { chatSetCool(model, 60000); continue; }
          chatSetCool(model, cand.provider !== 'gemini' && status === 429 ? 60000 : R.chatCooldownFor(status, last.message));
          if (step) step.note = `${teamLabel(cand.provider)} ${status === 429 ? '한도' : status === 401 || status === 403 ? '키 거절' : '오류'} → 다음`;
          if (status === 429 || status === 404 || status >= 500 || !status) continue;
          break; // 키·형식 오류는 이 회사의 다른 모델도 같으므로 다음 회사로
        } finally { t.end(); }
      }
    }
    throw last || Object.assign(new Error('쓸 수 있는 AI가 없습니다'), {status: 429, kind: 'quota', cooled: true});
  }
  /** 질문 시간 한도로 멈췄음을 남기고 한도 오류를 돌려준다. */
  const teamCut = run => { run.cut = true; if (run.trace) run.trace.cut = true; return chatLimitErr(); };
  const teamJsonBody = (system, user, maxTokens) => { const b = R.chatBuildRequest({system, contents: [{role: 'user', parts: [{text: user}]}], maxTokens}); b.generationConfig.responseMimeType = 'application/json'; return b; };
  const teamText = j => R.chatParseResponse(j).text || '';

  // ---------- 전문 담당 ----------
  async function teamWorker(step, text, ai, run) {
    const agent = R.teamAgent(step.agent);
    const tr = {role: 'work', agent: step.agent, label: agent ? agent.name : step.agent, task: step.task, state: 'run', note: '', t0: Date.now()};
    run.trace.steps.push(tr); chatRefresh();
    const f = {agent: step.agent, ok: false, facts: [], failed: [], shown: false, local: []};
    const names = R.teamToolsFor(step.agent, [...CHAT_TOOLS.keys()]);
    if (!names.length) { tr.state = 'skip'; tr.note = '쓸 도구 없음'; return f; }
    try {
      const tools = R.chatToGeminiTools(names.map(n => CHAT_TOOLS.get(n)));
      const system = R.teamWorkerSystem(step.agent, chatNowStr());
      const contents = [{role: 'user', parts: [{text: R.teamWorkerUser(step.task, text)}]}];
      let ran = 0;
      for (let round = 0; round < 2; round++) {
        if (run.stopped()) return f;
        if (round > 0 && run.calls >= run.cfg.maxCalls - (run.cfg.review ? 2 : 1)) break; // 정리·검토 몫을 남긴다
        const r = R.chatParseResponse(await teamLlm('work', R.chatBuildRequest({system, contents, tools, maxTokens: 700, toolMode: round === 0 ? 'ANY' : 'AUTO'}), run, tr));
        if (r.blocked) { tr.note = '안전 필터로 막힘'; break; }
        if (!r.calls.length) break; // 모델의 자유 서술은 조회 근거가 아니다.
        let fc = 0;
        contents.push({role: 'model', parts: r.parts.filter(p => !p.functionCall || (++fc <= 3))});
        const resp = [];
        for (const call of r.calls.slice(0, 3)) {
          if (run.stopped()) return f;
          if (!names.includes(call.name)) { resp.push({functionResponse: {name: call.name, response: {result: {ok: false, text: '이 담당이 쓸 수 없는 도구입니다.'}}}}); continue; }
          const ck = R.chatCallKey(call.name, call.args), dup = run.done.get(ck);
          // 시작한 조회는 끝까지 두되, 남은 시간이 없으면 다음 조회를 새로 시작하지 않고 확인하지 못했다고 남긴다.
          if (!dup && ran && !chatLeft(run.deadline, 25000)) { if (!f.failed.includes(call.name)) f.failed.push(call.name); f.err = teamCut(run); continue; }
          ran++;
          // 완료 결과가 아니라 진행 중인 Promise를 먼저 등록한다. 병렬 담당이 같은 도구를 동시에 골라도 한 번만 실행한다.
          const pending = dup || chatExec(call.name, call.args, ai, {userText: text, viaAi: true, auto: !!run.auto});
          if (!dup) run.done.set(ck, pending);
          const res = await pending;
          if (run.stopped()) return f;
          const safe = res.ok && CHAT_LLM_SUMMARY.has(call.name) && typeof res.llm === 'string' && !!res.llm.trim();
          if (res.ok) f.ok = true;
          else if (!f.failed.includes(call.name)) f.failed.push(call.name);
          if (safe) f.facts.push(`${(CHAT_TOOLS.get(call.name) || {}).label || call.name}: ${R.chatSanitizeText(res.llm, 500)}`);
          else if (res.ok) f.shown = true;
          if (res.text && !dup && !f.local.includes(res.text)) f.local.push(res.text);
          const safeText = res.ok ? (safe ? res.llm : '도구 실행 결과는 화면에 표시됩니다. 상세 자료는 외부 AI에 전달하지 않았습니다.') : (/자동 저장하지 않았습니다|현재 요청에 없는 직원을 추정|특정 행사나 사업|행사·사업 일정인지 직원 근태|현재 요청에서 해당 작업을 확인하지 못해/.test(res.text || '') ? res.text : '도구 실행에 실패하거나 차단되었습니다.');
          resp.push({functionResponse: {name: call.name, response: {result: {ok: !!res.ok, text: R.chatSanitizeText(safeText, 600)}}}});
        }
        if (f.err) break;
        contents.push({role: 'user', parts: resp});
      }
      tr.state = f.ok ? 'ok' : 'err';
      tr.note = f.facts.length ? `근거 ${f.facts.length}건` : f.shown ? '결과는 화면 카드로' : f.ok ? '' : (tr.note || '확인하지 못함');
      if (f.err) tr.note = [tr.note, '시간 한도로 멈춤'].filter(Boolean).join(' · ');
    } catch (e) {
      if (e && (e.aborted || e.name === 'AbortError')) throw e;
      const limit = !!e && e.kind === 'limit';
      tr.state = limit || (e && e.kind === 'budget') ? 'skip' : 'err';
      tr.note = limit ? [f.facts.length ? `근거 ${f.facts.length}건` : f.shown ? '결과는 화면 카드로' : '', '시간 한도로 멈춤'].filter(Boolean).join(' · ') : e && e.kind === 'budget' ? '호출 한도로 멈춤' : R.chatErrorMessage(e.status || 0, e.message, e.kind || '').split('.')[0];
      f.err = e;
    } finally { tr.ms = Date.now() - tr.t0; chatRefresh(); }
    return f;
  }

  // ---------- 팀 실행 ----------
  // 어떻게 끝나든(답·되묻기·중지·오류) 진행 기록을 닫고, 동시에 돈 담당들이 남긴 대화 맥락(순번 목록·이어 말 슬롯)을 비운다(끝난 순서에 따라 엉뚱한 항목을 가리키지 않게).
  // opts.plan: 정해 둔 계획(화면별 점검, 조정 담당 생략). opts.auto: 자동화가 부른 실행(조회만, 실행·화면 이동 도구 막음).
  // opts.deadline: 질문 전체의 마감 시각(없으면 지금부터 팀 한도). 넘으면 AI를 더 부르지 않고 그때까지의 담당별 결과를 보여 준다.
  async function chatRunTeam(text, ai, runSeq, opts = {}) {
    try { await teamRun(text, ai, runSeq, opts || {}); }
    finally {
      const t = ai.team;
      if (t) { if (!t.endedAt) t.endedAt = Date.now(); for (const s of t.steps) if (s.state === 'run') { s.state = 'skip'; s.note = s.note || '중지됨'; } }
      const st = chatState();
      if (st.ctx && st.seq === runSeq) { st.ctx.pendingSlot = null; st.ctx.lastItems = []; }
      chatRefresh();
    }
  }
  async function teamRun(text, ai, runSeq, opts = {}) {
    const st = chatState(), owner = S.userKey, ctl = new AbortController();
    st.abort = ctl;
    const cfg = agentTeamCfg(), connected = (typeof aiConnected === 'function' ? aiConnected() : []).map(x => x.id);
    if (!connected.length) throw Object.assign(new Error('no-ai'), {status: 401, kind: 'key'});
    const trace = {steps: [], calls: 0, startedAt: Date.now(), endedAt: 0, goal: ''};
    ai.team = trace;
    const run = {cfg, connected, ctl, trace, calls: 0, done: new Map(), auto: !!opts.auto, deadline: opts.deadline || chatDeadline('team'), cut: false, stopped: () => S.chat !== st || st.stopped || st.seq !== runSeq || S.userKey !== owner};
    const finish = () => { trace.endedAt = Date.now(); chatRefresh(); };
    // ① 조정 담당: 계획
    const plan0 = {role: 'plan', label: '조정 담당', state: 'run', note: '', t0: Date.now()};
    trace.steps.push(plan0); chatRefresh();
    const prev = [...st.msgs].reverse().find(m => m !== ai && m.role === 'ai' && m.state === 'done' && m.historySafe === true && m.text && typeof chatHistoryCurrent === 'function' && chatHistoryCurrent(m.at));
    let plan = opts.plan && Array.isArray(opts.plan.steps) && opts.plan.steps.length ? opts.plan : null, lastErr = null;
    if (plan) plan0.note = '정해 둔 계획';
    else try { plan = R.teamParsePlan(teamText(await teamLlm('plan', teamJsonBody(R.teamPlannerSystem(chatNowStr()), R.teamPlannerUser(text, prev ? (prev.historyText || prev.text) : ''), 500), run, plan0))); }
    catch (e) { if (e && (e.aborted || e.name === 'AbortError')) throw e; lastErr = e; }
    if (run.stopped()) return;
    if (!plan) { plan = R.teamFallbackPlan(text); plan0.note = lastErr ? 'AI 계획 실패 → 낱말로 담당 선택' : '계획을 읽지 못해 낱말로 담당 선택'; }
    plan0.state = 'ok'; plan0.ms = Date.now() - plan0.t0;
    trace.goal = plan.goal || '';
    if (plan.ask) { ai.text = plan.ask; ai.historySafe = false; finish(); return; }
    if (!plan.fallback && !plan.fixed) plan0.note = [plan0.note, plan.steps.map(s => (R.teamAgent(s.agent) || {}).name || s.agent).join(' · ')].filter(Boolean).join(' · ');
    chatRefresh();
    // ② 전문 담당: 동시에 조회
    const findings = await Promise.all(plan.steps.map(s => teamWorker(s, text, ai, run)));
    if (run.stopped()) return;
    // 모두 AI 연결 문제로 실패했으면 엔진의 오류 안내로 넘긴다(아무것도 확인하지 못한 답을 만들지 않는다).
    // 시간 한도로 멈췄어도 도구가 돌려준 말(실패 까닭 등)이 있으면 버리지 않고 아래에서 보여 준다.
    if (findings.every(f => !f.ok) && findings.some(f => f.err && f.err.kind !== 'budget') && !(run.cut && findings.some(f => f.local.length))) { finish(); throw (findings.find(f => f.err) || {}).err || lastErr; }
    const hasFacts = findings.some(f => f.facts.length);
    // ③ 정리 담당
    let answer = '', written = false;
    const write = async (label) => {
      const ws = {role: 'write', label, state: 'run', note: '', t0: Date.now()};
      trace.steps.push(ws); chatRefresh();
      try {
        const body = R.chatBuildRequest({system: R.TEAM_WRITER_SYSTEM, contents: [{role: 'user', parts: [{text: R.teamWriterPrompt(text, findings)}]}], maxTokens: 900});
        const t = teamText(await teamLlm('write', body, run, ws));
        if (t) { answer = t; written = true; ws.state = 'ok'; } else { ws.state = 'err'; ws.note = '빈 답'; }
      } catch (e) { if (e && (e.aborted || e.name === 'AbortError')) throw e; ws.state = e && ['budget', 'limit'].includes(e.kind) ? 'skip' : 'err'; ws.note = e && e.kind === 'budget' ? '호출 한도' : e && e.kind === 'limit' ? '시간 한도로 멈춤 → 담당별 결과를 그대로' : '정리 실패 → 담당별 결과를 그대로'; }
      ws.ms = Date.now() - ws.t0; chatRefresh();
      return ws.state === 'ok';
    };
    if (hasFacts) await write('정리 담당');
    if (run.stopped()) return;
    // ④ 검토 담당(메타인지): 근거와 맞는지 보고 고친다. 빠진 분야가 있으면 한 번만 더 조회·정리한다.
    if (written && cfg.review) {
      const cs = {role: 'check', label: '검토 담당', state: 'run', note: '', t0: Date.now()};
      trace.steps.push(cs); chatRefresh();
      let rv = null;
      try { rv = R.teamParseReview(teamText(await teamLlm('check', teamJsonBody(R.TEAM_REVIEW_SYSTEM, R.teamReviewPrompt(text, findings, answer), 900), run, cs))); }
      catch (e) { if (e && (e.aborted || e.name === 'AbortError')) throw e; cs.note = e && e.kind === 'budget' ? '호출 한도로 검토 생략' : e && e.kind === 'limit' ? '시간 한도로 검토하지 못함' : '검토 실패 → 정리 답 그대로'; }
      if (run.stopped()) return;
      if (rv && rv.verdict === 'fix' && rv.answer) { answer = rv.answer; cs.note = '고침' + (rv.issues[0] ? ': ' + rv.issues[0] : ''); }
      else if (rv) cs.note = rv.issues.length ? '확인 필요: ' + rv.issues[0] : '근거와 맞음';
      cs.state = rv ? 'ok' : (cs.note.includes('한도') ? 'skip' : 'err'); cs.ms = Date.now() - cs.t0;
      if (rv) ai.review = {verdict: rv.verdict, issues: rv.issues};
      const more = rv ? rv.missing.filter(a => !plan.steps.some(s => s.agent === a)).slice(0, 1) : [];
      if (more.length && run.calls <= cfg.maxCalls - 3 && !run.stopped()) {
        const rp = {role: 'plan', label: '조정 담당(다시 계획)', state: 'ok', note: '검토 요청: ' + more.map(a => (R.teamAgent(a) || {}).name || a).join(', '), t0: Date.now(), ms: 0};
        trace.steps.push(rp);
        const extra = await Promise.all(more.map(a => teamWorker({agent: a, task: `요청 중 ${(R.teamAgent(a) || {}).focus || a}에 해당하는 부분을 확인: ${R.chatSanitizeText(text, 160)}`}, text, ai, run)));
        if (run.stopped()) return;
        findings.push(...extra);
        // 보완 정리를 하지 못하면 새로 조회한 결과가 답에 없으므로 담당별 결과로 보여 준다.
        if (extra.some(f => f.facts.length) && !(await write('정리 담당(보완)'))) for (const f of extra) f.unwritten = true;
      }
    }
    if (run.stopped()) return;
    // ⑤ AI 없이 숫자 근거 확인: 조회 근거·질문·현재 시각에 없는 숫자가 답에 있으면 알린다.
    if (written) {
      const unknown = R.teamGroundCheck(answer, [text, chatNowStr(), ...findings.flatMap(f => f.facts)]);
      if (unknown.length) ai.cards.push({type: 'note', tone: 'warn', text: `근거에서 찾지 못한 숫자가 있습니다(${unknown.join(', ')}). 원문으로 확인해 주세요.`});
    }
    const incomplete = findings.filter(f => f.failed.length || f.err);
    if (incomplete.length) ai.cards.push({type: 'note', tone: 'warn', text: `일부 확인 실패: ${incomplete.map(f => (R.teamAgent(f.agent) || {}).name || f.agent).join(', ')}`});
    if (run.cut) ai.cards.push({type: 'note', tone: 'warn', text: `${R.chatErrorHint(0, '', 'limit')} ${!written ? '담당별로 확인한 결과만 보여 드립니다.' : cfg.review && !ai.review ? '이 답은 검토 담당의 확인을 거치지 않았습니다.' : '추가로 확인하던 내용은 답에 넣지 못했습니다.'}`});
    const shown = findings.filter(f => (f.shown || f.unwritten) && f.local.length);
    if (written) {
      // v1.81: 담당별 원래 결과는 답 글에 이어 붙이지 않고 '자세히 보기'로 접는다(정리 답과 같은 말이 두 번 보이지 않게). 화면 전용이며 대화 기록에도 저장하지 않는다.
      ai.text = answer;
      if (shown.length) ai.cards.push({type: 'list', sensitive: true, title: '담당별 조회 결과', items: shown.map(f => ({title: (R.teamAgent(f.agent) || {}).name || f.agent, sub: f.local.join(' / ').slice(0, 600)}))});
      ai.composed = true; ai.historySafe = true; ai.historyText = R.teamEvidenceText(findings, 400);
    } else {
      ai.text = R.chatJoinTexts(findings.flatMap(f => f.local)) || '요청에 맞는 자료를 확인하지 못했습니다. 조금 더 구체적으로 말씀해 주세요.';
      ai.historySafe = false;
    }
    finish();
    if (typeof logActionRecord === 'function') { try { logActionRecord({command: 'AI 팀: ' + R.chatSanitizeText(text, 60), type: 'AI', target: '', summary: 'AI 에이전트 팀이 답했습니다(실행 없음, 신청·예약은 확인 카드). ' + R.teamTraceSummary(trace), steps: R.teamTraceSteps(trace), verified: !run.cut}); } catch (e) { logError('teamLog', e.message); } }
  }

  // ---------- 진행 기록 화면(ui.js의 chatMsgHtml이 부른다) ----------
  function teamTraceHtml(m) {
    const t = m && m.team;
    if (!t || !Array.isArray(t.steps) || !t.steps.length) return '';
    const run = !t.endedAt;
    const icon = s => s.state === 'run' ? '<span class="spin"></span>' : s.state === 'ok' ? '✓' : s.state === 'skip' ? '–' : '!';
    const rows = t.steps.map(s => `<li class="ch-team-s ch-tool-${esc(s.state)}">${icon(s)} <b>${esc(s.label || '')}</b>${s.provider ? ` <span class="ch-team-p">${esc(teamLabel(s.provider))}${s.model ? ' · ' + esc(s.model) : ''}</span>` : ''}${s.note ? ` <span class="muted">${esc(s.note)}</span>` : ''}${s.task && s.role === 'work' ? `<div class="muted ch-team-task">${esc(String(s.task).slice(0, 120))}</div>` : ''}</li>`).join('');
    const head = run ? `에이전트 팀이 일하는 중 · AI 호출 ${t.calls || 0}회` : `에이전트 팀 · ${R.teamTraceSummary(t)}`;
    return `<details class="ch-team"${run ? ' open' : ''}><summary>${esc(head)}</summary>${t.goal ? `<div class="muted ch-team-goal">목표: ${esc(t.goal)}</div>` : ''}<ol>${rows}</ol></details>`;
  }

  // ---------- v1.80.0 화면별 'AI 팀 점검' ----------
  // 핵심 화면 머리(pgh)에 붙는 단추. AI가 연결돼 있고 에이전트 팀을 끄지 않았을 때만 보인다.
  function teamAreaBtn(area) {
    if (!area || !R.TEAM_AREAS || !R.TEAM_AREAS[area]) return '';
    if (typeof aiReady !== 'function' || !aiReady() || agentTeamCfg().mode === 'off') return '';
    return `<button class="btn sm btn-tool-ai" data-act="teamArea" data-v="${esc(area)}" title="${esc(R.TEAM_AREAS[area].label)} 화면을 AI 에이전트 팀이 점검합니다(조회만, 외부 AI 사용)">${ic('spark')}AI 팀 점검</button>`;
  }
  // 점검은 비서 대화 기록에 남기고(이어 묻기 가능), 진행과 답은 덮개 창에서 바로 보인다.
  let teamAreaAgreed = '';
  async function teamAreaCheck(area) {
    const a = R.TEAM_AREAS && R.TEAM_AREAS[area];
    if (!a) return;
    if (typeof aiReady !== 'function' || !aiReady()) { if (typeof aiSetup === 'function') aiSetup('AI 팀 점검은 AI를 연결해야 쓸 수 있습니다.'); return; }
    if (agentTeamCfg().mode === 'off') { toast('에이전트 팀이 꺼져 있습니다. AI 설정의 ‘에이전트 팀 설정 바꾸기’에서 켤 수 있습니다.'); return; }
    const st = chatState();
    if (st.busy) { toast('비서가 다른 답을 만드는 중입니다. 끝난 뒤 다시 눌러 주세요.'); return; }
    const owner = S.userKey;
    // 처음 한 번(이 화면을 연 동안) 무엇을 어디로 보내는지 묻는다. 메일·문서 본문은 보내지 않는다(본문 전송 도구는 팀에 없음).
    if (teamAreaAgreed !== owner) {
      const go = typeof askConfirm === 'function' ? await askConfirm('AI 팀 점검', `${a.label} 화면 점검 질문과 담당들이 조회한 요약을 ${typeof aiRecipient === 'function' ? aiRecipient() : '연결한 AI'}로 보냅니다. 메일·문서 본문은 보내지 않고, 신청·예약은 하지 않습니다. 이 창을 연 동안 다시 묻지 않습니다.`, '점검 시작') : true;
      if (!go || S.userKey !== owner) return;
      if (chatState().busy) { toast('비서가 다른 답을 만드는 중입니다. 끝난 뒤 다시 눌러 주세요.'); return; }
      teamAreaAgreed = owner;
    }
    st.busy = true; st.stopped = false;
    const runSeq = ++st.seq;
    chatPush('user', a.question, {area: a.label});
    const ai = chatPush('ai', '', {state: 'pending'});
    st.activeReply = ai;
    S.paletteOpen = true;
    const shell = body => `<div class="modal" data-act="closeOverlay"><div class="dlg team-area u-w-min-820px-96vw u-p-22px-24px u-max-height-90vh u-overflow-auto" data-stop="1" role="dialog" aria-label="AI 팀 점검 · ${esc(a.label)}"><button class="btn icon ghost x" data-act="closeOverlay" aria-label="닫기">${typeof ic === 'function' ? ic('x') : '×'}</button><h2 class="u-m-0-0-4px u-fs-18px">AI 팀 점검 · ${esc(a.label)}</h2><div class="muted u-fs-12px u-mb-10px">조회만 합니다. 신청·예약은 확인 카드를 눌러야 진행됩니다. 질문과 조회 요약이 연결한 AI로 갑니다.</div><div class="ch team-area-body">${body}</div><div class="acts"><button class="btn sm" data-act="openChatHome">대화창에서 이어 묻기</button><button class="btn sm ghost" data-act="closeOverlay">닫기</button></div></div></div>`;
    const ov = () => (typeof $ === 'function' ? $('#overlay') : null);
    // 덮개는 내용이 바뀔 때만 다시 그린다(확인 카드를 누르는 중에 단추가 바뀌지 않게). 사용자가 닫거나 다른 창을 열면 그리지 않는다.
    // 끝난 뒤에도 덮개가 열려 있는 동안은 확인 카드 결과를 반영한다.
    let ours = true, last = '';
    const paint = () => {
      const o = ov(); if (!o || !ours) return;
      if (last && !o.querySelector('.team-area')) { ours = false; clearInterval(tick); return; }
      const html = shell(typeof chatMsgHtml === 'function' ? chatMsgHtml(ai) : esc(ai.text || ''));
      if (html !== last) { last = html; o.innerHTML = html; }
    };
    const tick = setInterval(paint, 600);
    paint();
    try { await chatRunTeam(a.question, ai, runSeq, {plan: R.teamAreaPlan(area)}); }
    catch (e) {
      if (!(e && (e.aborted || e.name === 'AbortError')) && S.userKey === owner) { logError('teamArea', String(e && e.message || e)); ai.text = ai.text || R.chatErrorHint(e.status || 0, e.message || '', e.kind || ''); ai.state = 'error'; }
    } finally {
      if (S.userKey !== owner) { ours = false; clearInterval(tick); }
      if (S.userKey === owner && S.chat === st) {
        if (ai.state === 'pending') ai.state = 'done';
        if (!ai.text && !ai.cards.length) ai.text = '결과가 없습니다.';
        if (st.seq === runSeq) { st.busy = false; st.abort = null; st.activeReply = null; }
        chatSave(); chatRefresh(true);
        paint();
      }
    }
  }

  // ---------- v1.80.0 메일·첨부 AI 정리: 기본 AI가 한도·장애면 다른 연결 회사로 ----------
  // allow: 사용자가 동의 카드를 본 순간의 회사 목록(aiConsentIds). 그 목록 안에서만, 지금도 연결된 곳으로만 넘긴다.
  // allow가 없으면(설정 '항상 허용' 등 새 회사에 대한 동의가 없는 경로) 넘기지 않는다. 키 거절·안전 필터·중지도 넘기지 않는다.
  // 단추 한 번이 질문 하나와 같으므로 일반 대화와 같은 시간 한도를 부른 때부터 잰다. 한도에 닿으면 다른 회사로도 넘기지 않는다.
  async function chatGeminiAny(body, ctl, allow = null) {
    const deadline = chatDeadline('chat');
    try { return await chatGemini(body, ctl, deadline); }
    catch (e) {
      if (!e || e.aborted || e.name === 'AbortError' || ctl.signal.aborted || !['quota', 'billing', 'server', 'net', 'model', 'timeout'].includes(e.kind)) throw e;
      const ok = Array.isArray(allow) ? allow : [];
      const con = (typeof aiConnected === 'function' ? aiConnected() : []).filter((x, i) => i === 0 || ok.includes(x.id));
      if (con.length < 2 || typeof aiCall !== 'function') throw e;
      let last = e;
      for (const x of con.slice(1)) {
        for (const model of (await teamModels(x.id, 'fast', deadline)).slice(0, 2)) {
          if (ctl.signal.aborted) throw Object.assign(new Error('abort'), {name: 'AbortError', aborted: true});
          const ms = chatLeft(deadline, 30000);
          if (!ms) throw chatLimitErr();
          const t = chatCallTimer(ctl, ms, 30000, deadline);
          try {
            const j = await aiCall(x.id, model, body, {signal: t.signal, timeoutMs: t.ms + 1000});
            if (t.timedOut) throw Object.assign(new Error('abort'), {name: 'AbortError'});
            chatState().model = model; return j;
          } catch (e2) {
            if (ctl.signal.aborted) throw Object.assign(new Error('abort'), {name: 'AbortError', aborted: true});
            if (t.timedOut) { if (t.cut) throw chatLimitErr(); last = Object.assign(new Error('timeout'), {status: 0, kind: 'net'}); continue; } // 사용자의 중지가 아니다
            last = Object.assign(e2 || new Error('error'), {kind: (e2 && e2.status === 429) ? 'quota' : (e2 && e2.status >= 500) ? 'server' : (e2 && e2.kind) || 'net'}); chatSetCool(model, x.id !== 'gemini' && e2 && e2.status === 429 ? 60000 : R.chatCooldownFor((e2 && e2.status) || 0, (e2 && e2.message) || '')); if (e2 && (e2.status === 401 || e2.status === 403)) break;
          } finally { t.end(); }
        }
      }
      throw last;
    }
  }

  // ---------- v1.80.0 기안 문장 작성·검토 ----------
  // 기안 창(결과보고·운영계획)에서 사용자가 '보내고 쓰기/검토'를 누른 뒤에만 부른다. 결과는 창 안에 제안으로만 넣고, 기안 반영·임시저장 규칙은 그대로다.
  // opts.allow: 창 안 동의를 본 순간의 회사 목록, opts.owner: 그때의 계정. 계정이 바뀌면 다음 호출을 보내지 않는다.
  // 여러 담당·회사를 차례로 부르므로 팀과 같은 시간 한도를 쓴다.
  function teamDraftRunCtx(maxCalls = 4, opts = {}) {
    const now = (typeof aiConnected === 'function' ? aiConnected() : []).map(x => x.id);
    const connected = Array.isArray(opts.allow) ? now.filter(id => opts.allow.includes(id)) : now;
    const cfg = {...agentTeamCfg(), maxCalls}, owner = opts.owner !== undefined ? opts.owner : S.userKey;
    const ctl = new AbortController(), trace = {steps: [], calls: 0, startedAt: Date.now(), endedAt: 0};
    return {cfg, connected, ctl, trace, calls: 0, done: new Map(), deadline: chatDeadline('team'), cut: false, stopped: () => S.userKey !== owner};
  }
  /** 결과보고 '주요 성과·특이사항' 초안: 정리 담당이 쓰고 검토 담당이 실적과 대조한다. facts: [[항목, 값], ...] */
  async function teamDraftResult(title, facts, opts = {}) {
    const run = teamDraftRunCtx(4, opts);
    if (!run.connected.length) return {ok: false, text: 'AI가 연결되어 있지 않습니다.'};
    const ws = {role: 'write', label: '정리 담당', state: 'run'}, cs = {role: 'check', label: '검토 담당', state: 'run'};
    run.trace.steps.push(ws);
    let draft = '', issues = [];
    try {
      draft = R.teamDraftLines(teamText(await teamLlm('write', R.chatBuildRequest({system: R.TEAM_DRAFT_WRITER_SYSTEM, contents: [{role: 'user', parts: [{text: R.teamDraftResultPrompt(title, facts)}]}], maxTokens: 600}), run, ws)));
      ws.state = draft ? 'ok' : 'err';
    } catch (e) { ws.state = 'err'; logError('teamDraft', String(e && e.message || e)); return {ok: false, text: R.chatErrorHint(e.status || 0, e.message || '', e.kind || ''), trace: run.trace}; }
    if (!draft) return {ok: false, text: '초안을 만들지 못했습니다.', trace: run.trace};
    if (run.stopped()) return {ok: false, text: '계정이 바뀌어 멈췄습니다.', trace: run.trace};
    run.trace.steps.push(cs);
    try {
      const rv = R.teamParseReview(teamText(await teamLlm('check', teamJsonBody(R.TEAM_DRAFT_CHECK_SYSTEM, R.teamDraftCheckPrompt(title, facts, draft), 700), run, cs)));
      if (rv && rv.verdict === 'fix' && rv.answer) draft = R.teamDraftLines(rv.answer);
      issues = rv ? rv.issues : [];
      cs.state = rv ? 'ok' : 'err'; cs.note = rv ? (rv.verdict === 'fix' ? '고침' : '실적과 맞음') : '검토 답을 읽지 못함';
    } catch (e) { const limit = !!e && e.kind === 'limit'; cs.state = limit ? 'skip' : 'err'; cs.note = limit ? '시간 한도로 검토하지 못함' : '검토 실패'; if (limit) issues = ['시간이 길어져 하지 못했습니다. 실적과 맞는지 직접 확인해 주세요.']; }
    const unknown = R.teamGroundCheck(draft, [title, ...facts.map(([k, v]) => k + ' ' + v)]);
    run.trace.endedAt = Date.now();
    if (typeof logActionRecord === 'function') { try { logActionRecord({command: 'AI 팀: 결과보고 문장 초안', type: 'AI', target: '', summary: `${run.cut ? '정리 담당이 검토 없이' : '정리·검토 담당이'} 주요 성과 문장 초안을 만들었습니다(기안 반영은 사용자가 직접). ` + R.teamTraceSummary(run.trace), steps: R.teamTraceSteps(run.trace), verified: !run.cut}); } catch (e) { if (typeof logError === 'function') logError('AI 팀 기록', String((e && e.message) || e)); } }
    return {ok: true, text: draft, issues, unknown, trace: run.trace};
  }
  /** 운영·참가계획 본문 검토: 검토 담당이 고칠 점 목록만 돌려준다(본문은 바꾸지 않는다). */
  async function teamDraftPlanReview(title, body, opts = {}) {
    const run = teamDraftRunCtx(3, opts);
    if (!run.connected.length) return {ok: false, text: 'AI가 연결되어 있지 않습니다.'};
    const cs = {role: 'check', label: '검토 담당', state: 'run'};
    run.trace.steps.push(cs);
    const masked = typeof R.cuMaskBody === 'function' ? R.cuMaskBody(body, 6000) : R.chatSanitizeText(body, 6000);
    try {
      const rv = R.teamParsePlanReview(teamText(await teamLlm('check', teamJsonBody(R.TEAM_PLAN_REVIEW_SYSTEM, R.teamPlanReviewPrompt(title, masked, chatNowStr()), 1200), run, cs)));
      cs.state = rv ? 'ok' : 'err'; run.trace.endedAt = Date.now();
      if (!rv) return {ok: false, text: '검토 답을 읽지 못했습니다. 다시 시도해 주세요.', trace: run.trace};
      if (typeof logActionRecord === 'function') { try { logActionRecord({command: 'AI 팀: 계획서 검토', type: 'AI', target: '', summary: `검토 담당이 고칠 점 ${rv.items.length}개를 제안했습니다(본문은 바꾸지 않음). ` + R.teamTraceSummary(run.trace), steps: R.teamTraceSteps(run.trace), verified: true}); } catch (e) { if (typeof logError === 'function') logError('AI 팀 기록', String((e && e.message) || e)); } }
      return {ok: true, items: rv.items, summary: rv.summary, trace: run.trace};
    } catch (e) { cs.state = 'err'; logError('teamPlanReview', String(e && e.message || e)); return {ok: false, text: R.chatErrorHint(e.status || 0, e.message || '', e.kind || ''), trace: run.trace}; }
  }
  /** 보고서 초안 AI 다듬기(v1.258): 관리자 정책 확인·개인정보 가림·원문 숫자 대조를 거쳐 제안 텍스트만 돌려준다(자동 덮어쓰기 금지). */
  async function teamReportPolish(mode, text, opts = {}) {
    if (typeof allowed === 'function' && !allowed('aiAssistant')) return {ok: false, text: '관리자 정책으로 AI 기능이 꺼져 있습니다.'};
    const run = teamDraftRunCtx(2, opts);
    if (!run.connected.length) return {ok: false, text: 'AI가 연결되어 있지 않습니다.'};
    const ws = {role: 'write', label: '정리 담당', state: 'run'};
    run.trace.steps.push(ws);
    const clipped = String(text || '').length > 6000;
    const masked = typeof R.cuMaskBody === 'function' ? R.cuMaskBody(text, 6000) : R.chatSanitizeText(text, 6000);
    const pr = R.reportAiPrompts(mode, masked);
    try {
      const out = teamText(await teamLlm('write', R.chatBuildRequest({system: pr.system, contents: [{role: 'user', parts: [{text: pr.user}]}], maxTokens: 1600}), run, ws));
      ws.state = out ? 'ok' : 'err'; run.trace.endedAt = Date.now();
      if (!out || run.stopped()) return {ok: false, text: run.stopped() ? '계정이 바뀌어 멈췄습니다.' : '제안을 만들지 못했습니다.'};
      const unknown = R.teamGroundCheck(out, [masked]);
      if (typeof logActionRecord === 'function') { try { logActionRecord({command: 'AI 팀: 보고서 다듬기', type: 'AI', target: '', summary: '보고서 초안 다듬기 제안을 만들었습니다(적용은 사용자가 직접). ' + R.teamTraceSummary(run.trace), steps: R.teamTraceSteps(run.trace), verified: true}); } catch (e) { if (typeof logError === 'function') logError('AI 팀 기록', String((e && e.message) || e)); } }
      return {ok: true, text: out.trim(), unknown, clipped, trace: run.trace};
    } catch (e) { ws.state = 'err'; logError('teamReportPolish', String(e && e.message || e)); return {ok: false, text: R.chatErrorHint(e.status || 0, e.message || '', e.kind || ''), trace: run.trace}; }
  }
  /** 기안 창 안의 동의 문구: 무엇을 어디로 보내는지. */
  const teamDraftConsentText = (what, allow = null) => `${what}을(를) ${typeof aiRecipient === 'function' ? aiRecipient(false, allow) : '외부 AI'}로 보냅니다. 직원 이름·이메일·전화·계좌·주민번호는 가리지만 완전하지 않습니다. 개인정보가 많으면 보내지 마세요.`;
