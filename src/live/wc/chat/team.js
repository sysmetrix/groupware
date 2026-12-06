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
    return `<div class="box" style="margin-top:10px"><b>에이전트 팀</b> · ${esc(mode)}${c.mode === 'off' ? '' : ` · 답 검토 ${c.review ? '켬' : '끔'} · 질문당 AI 호출 최대 ${c.maxCalls}회`}<div class="muted" style="font-size:12px;margin-top:4px">조정·전문(일정·근태·메일·예산·업무)·정리·검토 담당이 나눠 처리합니다. ${con.length > 1 ? `연결한 ${esc(con.map(x => teamLabel(x.id)).join('·'))}를 역할별로 나눠 쓰고, 한 곳이 한도에 닿으면 다른 곳으로 이어 갑니다.` : '다른 회사 AI를 더 연결하면 역할별로 나눠 쓰고 한도에 닿을 때 서로 대신합니다.'} 바꾸기: 설정 → 비서·AI.</div></div>`;
  }

  // ---------- 회사·모델 고르기 ----------
  async function teamGeminiModels() {
    const prim = typeof aiConnected === 'function' ? (aiConnected()[0] || {}).id : 'gemini';
    if (prim === 'gemini') return chatModelList();
    const cached = store.get('teamGemModels', null);
    if (cached && Array.isArray(cached.list) && cached.list.length && Date.now() - cached.at < 12 * 3600000) return cached.list;
    try {
      const j = await aiRequest('models?pageSize=200', null, aiKeyOf('gemini'));
      const list = R.chatRankModels((j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name));
      if (list.length) { store.set('teamGemModels', {at: Date.now(), list}); return list; }
    } catch (e) { logError('teamGemModels', e.message); }
    return ['gemini-flash-lite-latest', 'gemini-flash-latest'];
  }
  /** 회사와 등급(fast·smart)에 맞는 모델 후보(쉬는 중인 모델 제외). */
  async function teamModels(provider, tier) {
    const saved = ((typeof aiConnected === 'function' ? aiConnected() : []).find(x => x.id === provider) || {}).model || '';
    let list;
    // Gemini 상위 등급: 가장 좋은 flash 하나를 먼저 시도하고, 안 되면 바로 전문 담당이 쓰던 빠른 모델로(최신 flash가 붐비거나 무료 한도가 없을 수 있다, v1.79.2 실화면).
    if (provider === 'gemini') { const g = chatAvailable(await teamGeminiModels()); const top = g.filter(m => !/lite/.test(m)); list = tier === 'smart' ? [top[0], g[0], ...g] : g; }
    else if (provider === 'openai') list = tier === 'smart' ? [R.OPENAI_SMART_MODEL, saved || R.OPENAI_DEFAULT_MODEL] : [saved || R.OPENAI_DEFAULT_MODEL, ...(R.OPENAI_FALLBACK_MODELS || [])];
    else list = tier === 'smart' ? [R.CLAUDE_SMART_MODEL, saved || R.CLAUDE_DEFAULT_MODEL] : [saved || R.CLAUDE_DEFAULT_MODEL];
    return chatAvailable([...new Set(list.filter(Boolean))]);
  }
  /** 역할에 맞는 AI로 한 번 답을 받는다. 한도(429)·없음(404)·장애(5xx)·시간 초과면 다음 모델·다음 회사로 넘어간다. */
  async function teamLlm(role, body, run, step) {
    if (typeof aiCall !== 'function') throw Object.assign(new Error('AI 연결 도구가 없습니다'), {status: 0, kind: 'net'});
    const cands = R.teamAssign(role, run.connected, run.cfg);
    // 뒤에 꼭 남겨야 할 호출 수(역할별): 조정 뒤에는 전문 1·정리 1·검토, 전문 뒤에는 정리·검토. 정리 담당은 한도가 남아 있으면 늘 일한다(모자라면 검토를 건너뛴다, v1.79.1).
    const reserve = {plan: 2 + (run.cfg.review ? 1 : 0), work: 1 + (run.cfg.review ? 1 : 0)}[role] || 0;
    let last = null;
    for (const cand of cands) {
      const models = (await teamModels(cand.provider, cand.tier)).slice(0, 2);
      for (const model of models) {
        if (run.stopped()) throw Object.assign(new Error('abort'), {name: 'AbortError', aborted: true});
        // 한도 확인과 차감은 같은 자리에서(동시에 도는 담당이 남겨 둔 몫을 쓰지 않게).
        if (run.calls + reserve >= run.cfg.maxCalls) throw Object.assign(new Error('budget'), {kind: 'budget'});
        run.calls++; run.trace.calls = run.calls;
        const mc = new AbortController(), onStop = () => mc.abort();
        if (run.ctl.signal.aborted) mc.abort(); else run.ctl.signal.addEventListener('abort', onStop, {once: true});
        let timedOut = false;
        const tm = setTimeout(() => { timedOut = true; mc.abort(); }, 25000);
        try {
          const j = await aiCall(cand.provider, model, body, {signal: mc.signal, timeoutMs: 26000});
          if (step) { step.provider = cand.provider; step.model = model; }
          return j;
        } catch (e) {
          if (run.stopped() || (e && (e.name === 'AbortError' || e.aborted) && !timedOut)) throw Object.assign(new Error('abort'), {name: 'AbortError', aborted: true});
          const status = (e && e.status) || 0;
          last = Object.assign(new Error(String((e && e.message) || e)), {status, kind: status === 429 ? 'quota' : status === 404 ? 'model' : status >= 500 ? 'server' : status === 401 || status === 403 ? 'key' : timedOut || !status ? 'net' : ''});
          if (timedOut) { chatSetCool(model, 60000); continue; }
          chatSetCool(model, cand.provider !== 'gemini' && status === 429 ? 60000 : R.chatCooldownFor(status, last.message));
          if (step) step.note = `${teamLabel(cand.provider)} ${status === 429 ? '한도' : status === 401 || status === 403 ? '키 거절' : '오류'} → 다음`;
          if (status === 429 || status === 404 || status >= 500 || !status) continue;
          break; // 키·형식 오류는 이 회사의 다른 모델도 같으므로 다음 회사로
        } finally { clearTimeout(tm); run.ctl.signal.removeEventListener('abort', onStop); }
      }
    }
    throw last || Object.assign(new Error('쓸 수 있는 AI가 없습니다'), {status: 429, kind: 'quota', cooled: true});
  }
  const teamJsonBody = (system, user, maxTokens) => { const b = R.chatBuildRequest({system, contents: [{role: 'user', parts: [{text: user}]}], maxTokens}); b.generationConfig.responseMimeType = 'application/json'; return b; };
  const teamText = j => R.chatParseResponse(j).text || '';

  // ---------- 전문 담당 ----------
  async function teamWorker(step, text, ai, run) {
    const agent = R.teamAgent(step.agent);
    const tr = {role: 'work', agent: step.agent, label: agent ? agent.name : step.agent, task: step.task, state: 'run', note: '', t0: Date.now()};
    run.trace.steps.push(tr); chatRefresh();
    const f = {agent: step.agent, ok: false, facts: [], report: '', shown: false, local: []};
    const names = R.teamToolsFor(step.agent, [...CHAT_TOOLS.keys()]);
    if (!names.length) { tr.state = 'skip'; tr.note = '쓸 도구 없음'; return f; }
    try {
      const tools = R.chatToGeminiTools(names.map(n => CHAT_TOOLS.get(n)));
      const system = R.teamWorkerSystem(step.agent, chatNowStr());
      const contents = [{role: 'user', parts: [{text: R.teamWorkerUser(step.task, text)}]}];
      for (let round = 0; round < 2; round++) {
        if (run.stopped()) return f;
        if (round > 0 && run.calls >= run.cfg.maxCalls - (run.cfg.review ? 2 : 1)) break; // 정리·검토 몫을 남긴다
        const r = R.chatParseResponse(await teamLlm('work', R.chatBuildRequest({system, contents, tools, maxTokens: 700, toolMode: round === 0 ? 'ANY' : 'AUTO'}), run, tr));
        if (r.blocked) { tr.note = '안전 필터로 막힘'; break; }
        if (!r.calls.length) { f.report = R.chatSanitizeText(r.text, 400); break; }
        let fc = 0;
        contents.push({role: 'model', parts: r.parts.filter(p => !p.functionCall || (++fc <= 3))});
        const resp = [];
        for (const call of r.calls.slice(0, 3)) {
          if (run.stopped()) return f;
          if (!names.includes(call.name)) { resp.push({functionResponse: {name: call.name, response: {result: {ok: false, text: '이 담당이 쓸 수 없는 도구입니다.'}}}}); continue; }
          const ck = R.chatCallKey(call.name, call.args), dup = run.done.get(ck);
          const res = dup || await chatExec(call.name, call.args, ai, {userText: text, viaAi: true});
          if (!dup) run.done.set(ck, res);
          if (run.stopped()) return f;
          const safe = res.ok && CHAT_LLM_SUMMARY.has(call.name) && typeof res.llm === 'string';
          if (res.ok) f.ok = true;
          if (safe) f.facts.push(`${(CHAT_TOOLS.get(call.name) || {}).label || call.name}: ${R.chatSanitizeText(res.llm, 500)}`);
          else if (res.ok) f.shown = true;
          if (res.text && !dup && !f.local.includes(res.text)) f.local.push(res.text);
          const safeText = res.ok ? (safe ? res.llm : '도구 실행 결과는 화면에 표시됩니다. 상세 자료는 외부 AI에 전달하지 않았습니다.') : (/자동 저장하지 않았습니다|현재 요청에 없는 직원을 추정|특정 행사나 사업|행사·사업 일정인지 직원 근태|현재 요청에서 해당 작업을 확인하지 못해/.test(res.text || '') ? res.text : '도구 실행에 실패하거나 차단되었습니다.');
          resp.push({functionResponse: {name: call.name, response: {result: {ok: !!res.ok, text: R.chatSanitizeText(safeText, 600)}}}});
        }
        contents.push({role: 'user', parts: resp});
      }
      tr.state = f.ok || f.report ? 'ok' : 'err';
      tr.note = f.facts.length ? `근거 ${f.facts.length}건` : f.shown ? '결과는 화면 카드로' : f.ok ? '' : (tr.note || '확인하지 못함');
    } catch (e) {
      if (e && (e.aborted || e.name === 'AbortError')) throw e;
      tr.state = e && e.kind === 'budget' ? 'skip' : 'err';
      tr.note = e && e.kind === 'budget' ? '호출 한도로 멈춤' : R.chatErrorMessage(e.status || 0, e.message, e.kind || '').split('.')[0];
      f.err = e;
    } finally { tr.ms = Date.now() - tr.t0; chatRefresh(); }
    return f;
  }

  // ---------- 팀 실행 ----------
  // 어떻게 끝나든(답·되묻기·중지·오류) 진행 기록을 닫고, 동시에 돈 담당들이 남긴 대화 맥락(순번 목록·이어 말 슬롯)을 비운다(끝난 순서에 따라 엉뚱한 항목을 가리키지 않게).
  async function chatRunTeam(text, ai, runSeq) {
    try { await teamRun(text, ai, runSeq); }
    finally {
      const t = ai.team;
      if (t) { if (!t.endedAt) t.endedAt = Date.now(); for (const s of t.steps) if (s.state === 'run') { s.state = 'skip'; s.note = s.note || '중지됨'; } }
      const st = chatState();
      if (st.ctx && st.seq === runSeq) { st.ctx.pendingSlot = null; st.ctx.lastItems = []; }
      chatRefresh();
    }
  }
  async function teamRun(text, ai, runSeq) {
    const st = chatState(), owner = S.userKey, ctl = new AbortController();
    st.abort = ctl;
    const cfg = agentTeamCfg(), connected = (typeof aiConnected === 'function' ? aiConnected() : []).map(x => x.id);
    if (!connected.length) throw Object.assign(new Error('no-ai'), {status: 401, kind: 'key'});
    const trace = {steps: [], calls: 0, startedAt: Date.now(), endedAt: 0, goal: ''};
    ai.team = trace;
    const run = {cfg, connected, ctl, trace, calls: 0, done: new Map(), stopped: () => S.chat !== st || st.stopped || st.seq !== runSeq || S.userKey !== owner};
    const finish = () => { trace.endedAt = Date.now(); chatRefresh(); };
    // ① 조정 담당: 계획
    const plan0 = {role: 'plan', label: '조정 담당', state: 'run', note: '', t0: Date.now()};
    trace.steps.push(plan0); chatRefresh();
    const prev = [...st.msgs].reverse().find(m => m !== ai && m.role === 'ai' && m.state === 'done' && m.historySafe === true && m.text && typeof chatHistoryCurrent === 'function' && chatHistoryCurrent(m.at));
    let plan = null, lastErr = null;
    try { plan = R.teamParsePlan(teamText(await teamLlm('plan', teamJsonBody(R.teamPlannerSystem(chatNowStr()), R.teamPlannerUser(text, prev ? (prev.historyText || prev.text) : ''), 500), run, plan0))); }
    catch (e) { if (e && (e.aborted || e.name === 'AbortError')) throw e; lastErr = e; }
    if (run.stopped()) return;
    if (!plan) { plan = R.teamFallbackPlan(text); plan0.note = lastErr ? 'AI 계획 실패 → 낱말로 담당 선택' : '계획을 읽지 못해 낱말로 담당 선택'; }
    plan0.state = 'ok'; plan0.ms = Date.now() - plan0.t0;
    trace.goal = plan.goal || '';
    if (plan.ask) { ai.text = plan.ask; ai.historySafe = false; finish(); return; }
    if (!plan.fallback) plan0.note = [plan0.note, plan.steps.map(s => (R.teamAgent(s.agent) || {}).name || s.agent).join(' · ')].filter(Boolean).join(' · ');
    chatRefresh();
    // ② 전문 담당: 동시에 조회
    const findings = await Promise.all(plan.steps.map(s => teamWorker(s, text, ai, run)));
    if (run.stopped()) return;
    // 모두 AI 연결 문제로 실패했으면 엔진의 오류 안내로 넘긴다(아무것도 확인하지 못한 답을 만들지 않는다).
    if (findings.every(f => !f.ok && !f.report) && findings.some(f => f.err && f.err.kind !== 'budget')) { finish(); throw (findings.find(f => f.err) || {}).err || lastErr; }
    const local = R.chatJoinTexts(findings.flatMap(f => f.local));
    const hasFacts = findings.some(f => f.facts.length || f.report);
    // ③ 정리 담당
    let answer = '', written = false;
    const write = async (label) => {
      const ws = {role: 'write', label, state: 'run', note: '', t0: Date.now()};
      trace.steps.push(ws); chatRefresh();
      try {
        const body = R.chatBuildRequest({system: R.chatSystemPrompt(chatNowStr(), '', ''), contents: [{role: 'user', parts: [{text: R.teamWriterPrompt(text, findings)}]}], maxTokens: 900});
        const t = teamText(await teamLlm('write', body, run, ws));
        if (t) { answer = t; written = true; ws.state = 'ok'; } else { ws.state = 'err'; ws.note = '빈 답'; }
      } catch (e) { if (e && (e.aborted || e.name === 'AbortError')) throw e; ws.state = e && e.kind === 'budget' ? 'skip' : 'err'; ws.note = e && e.kind === 'budget' ? '호출 한도' : '정리 실패 → 담당별 결과를 그대로'; }
      ws.ms = Date.now() - ws.t0; chatRefresh();
    };
    if (hasFacts) await write('정리 담당');
    if (run.stopped()) return;
    // ④ 검토 담당(메타인지): 근거와 맞는지 보고 고친다. 빠진 분야가 있으면 한 번만 더 조회·정리한다.
    if (written && cfg.review) {
      const cs = {role: 'check', label: '검토 담당', state: 'run', note: '', t0: Date.now()};
      trace.steps.push(cs); chatRefresh();
      let rv = null;
      try { rv = R.teamParseReview(teamText(await teamLlm('check', teamJsonBody(R.TEAM_REVIEW_SYSTEM, R.teamReviewPrompt(text, findings, answer), 900), run, cs))); }
      catch (e) { if (e && (e.aborted || e.name === 'AbortError')) throw e; cs.note = e && e.kind === 'budget' ? '호출 한도로 검토 생략' : '검토 실패 → 정리 답 그대로'; }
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
        if (extra.some(f => f.facts.length || f.report)) await write('정리 담당(보완)');
      }
    }
    if (run.stopped()) return;
    // ⑤ AI 없이 숫자 근거 확인: 근거(보고·질문·현재 시각)에 없는 숫자가 답에 있으면 알린다.
    if (written) {
      const unknown = R.teamGroundCheck(answer, [text, chatNowStr(), ...findings.flatMap(f => [...f.facts, f.report])]);
      if (unknown.length) ai.cards.push({type: 'note', tone: 'warn', text: `근거에서 찾지 못한 숫자가 있습니다(${unknown.join(', ')}). 원문으로 확인해 주세요.`});
    }
    const shown = findings.filter(f => f.shown && f.local.length);
    if (written) {
      ai.text = answer + (shown.length ? '\n\n[담당별 조회 결과]\n' + shown.map(f => `• ${(R.teamAgent(f.agent) || {}).name || f.agent}: ${f.local.join(' / ').slice(0, 600)}`).join('\n') : '');
      ai.composed = true; ai.historySafe = true; ai.historyText = answer;
    } else {
      ai.text = local || findings.map(f => f.report).filter(Boolean).join('\n') || '요청에 맞는 자료를 확인하지 못했습니다. 조금 더 구체적으로 말씀해 주세요.';
      ai.historySafe = false;
    }
    finish();
    if (typeof logActionRecord === 'function') { try { logActionRecord({command: 'AI 팀: ' + R.chatSanitizeText(text, 60), type: 'AI', target: '', summary: 'AI 에이전트 팀이 답했습니다(실행 없음, 신청·예약은 확인 카드). ' + R.teamTraceSummary(trace), steps: R.teamTraceSteps(trace), verified: true}); } catch (e) { logError('teamLog', e.message); } }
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
