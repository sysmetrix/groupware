// GW 비서 · AI 도우미 (Google Gemini · OpenAI ChatGPT · Anthropic Claude — 여러 회사를 함께 연결할 수 있다, v1.79.0)
// 내 업무 요약(제목, 상태, 마감)만 보내 우선순위 정리와 질문 답변을 받는다. 메일·문서 본문과 계좌번호는 보내지 않는다.
// API 키는 이 PC의 이 브라우저에만 저장한다. 키 발급은 화면 안내를 따라 3분이면 된다(Gemini는 무료 사용량 있음, Claude는 사용한 만큼 요금).
// Claude 키(sk-ant-)·ChatGPT 키(sk-)를 넣으면 요청은 Gemini 형식으로 만든 뒤 보내기 직전에 그 회사 형식으로 바꾼다(R.claudeFromGemini / R.openaiFromGemini).
// 키 하나는 '기본 AI'(일반 대화)이고, 나머지는 에이전트 팀이 역할별로 쓰거나 한도·장애 때 대신 쓴다(chat/team.js).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const AI_HOST = (typeof POLICY !== 'undefined' && POLICY.aiEndpoint) || 'https://generativelanguage.googleapis.com/v1beta';
  const CLAUDE_HOST = 'https://api.anthropic.com/v1';
  const OPENAI_HOST = 'https://api.openai.com/v1';
  const aiSessKey = () => getPrefix() + 'aiSession';
  // 관리자가 AI 주소(POLICY.aiEndpoint)를 정했으면 그 주소만 쓴다. 이때는 Claude로 바로 나가지 않는다.
  const aiPolicyHost = () => typeof POLICY !== 'undefined' && !!POLICY.aiEndpoint;
  const aiKeyOk = k => R.isGeminiKey(k) || ((R.isClaudeKey(k) || (typeof R.isOpenAiKey === 'function' && R.isOpenAiKey(k))) && !aiPolicyHost());
  // 키나 모델 이름으로 회사를 알아낸다(확장 저장소는 키를 화면에 주지 않으므로 모델 이름이 단서다).
  const aiProviderOf = c => { if (!c) return ''; const f = n => typeof R[n] === 'function'; return (f('aiProviderOfKey') && R.aiProviderOfKey(c.key)) || (f('isClaudeKey') && R.isClaudeKey(c.key) ? 'claude' : '') || (f('aiProviderOfModel') && R.aiProviderOfModel(c.model)) || (f('isClaudeModel') && R.isClaudeModel(c.model) ? 'claude' : '') || (c.key ? 'gemini' : ''); };
  // 확장 저장소에 키를 두면 화면은 키를 모르므로 모델 이름(claude-…)으로 구분한다. Claude 키를 저장할 때는 모델을 늘 함께 저장한다.
  const aiIsClaude = c => !!c && (R.isClaudeKey(c.key) || R.isClaudeModel(c.model));
  // 확장 프로그램 브리지가 있고 기본 Gemini 엔드포인트를 쓰면 API 키와 호출을 Service Worker로 격리한다(MAIN world 노출 차단).
  const aiUseSw = () => !(typeof POLICY !== 'undefined' && POLICY.aiEndpoint) && typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-bwyfgw-ai') === '1';
  const AI_SW_EMPTY = () => ({synced: false, hasKey: false, model: '', sessionOnly: false, perOwner: false, legacy: false, lastError: '', providers: null, primary: ''});
  let aiSwState = AI_SW_EMPTY();
  // 확장 상태 확인이 실패하면 화면을 그릴 때마다 다시 묻지 않고 15초→30초→… 최대 10분 간격으로만 다시 묻는다.
  let aiSwRetryAt = 0, aiSwFails = 0;
  function aiSwFailed(err) {
    aiSwFails++;
    aiSwRetryAt = Date.now() + Math.min(600000, 15000 * 2 ** Math.min(6, aiSwFails - 1));
    aiSwState = {...aiSwState, synced: false, lastError: String(err || 'error').slice(0, 40)};
    aiSwInitStarted = false;
    aiStatusPaint();
  }
  // 설정의 'AI 연결' 한 줄. 확장 답이 화면을 그린 뒤에 오면 그 줄만 고친다(입력 중인 설정을 다시 그리지 않게).
  function aiStatusLine() {
    const m = typeof chatMode === 'function' ? chatMode() : {ready: false, model: ''};
    const more = m.ready && typeof aiConnected === 'function' ? aiConnected().filter(x => !x.primary).map(x => (R.AI_PROVIDER_SHORT && R.AI_PROVIDER_SHORT[x.id]) || x.id) : [];
    return m.ready ? `AI 연결됨${m.model ? ' · ' + m.model : ''}${more.length ? ' · 추가 연결: ' + more.join(', ') : ''}.` : (aiUseSw() && aiSwErrMsg()) || 'AI가 연결되어 있지 않아 정해진 문장 위주로 답합니다.';
  }
  function aiStatusPaint() { try { const el = typeof $ === 'function' ? $('[data-live="ai-line"]') : null; if (el) el.textContent = aiStatusLine(); if (typeof settingsRailPaint === 'function') settingsRailPaint(); } catch {} }
  // 확장 프로그램 판: bridge.js가 data-bwyfgw-ext에 적는다(v1.68.0부터). 다리는 있는데 판 표시가 없으면 그보다 옛 확장이다.
  // 화면(핵심 번들)은 스스로 최신이 되지만 압축해제로 설치한 확장 파일은 바뀌지 않으므로, 확장과 주고받는 방식이 바뀔 때만 아래 최소 판을 올린다.
  function extInfo() {
    const de = typeof document !== 'undefined' && document.documentElement;
    if (!de || de.getAttribute('data-bwyfgw-gcal') !== '1') return {present: false, version: '', outdated: false};
    const v = de.getAttribute('data-bwyfgw-ext') || '';
    // openai: ChatGPT 키를 확장 보안 저장소에 둘 수 있는 판(v1.79.0부터, api.openai.com 권한).
    return {present: true, version: v, outdated: !v || R.compareVersions(v, '1.68.0') < 0, openai: !!v && R.compareVersions(v, '1.79.0') >= 0};
  }
  function extOldMsg(v) { return `확장 프로그램이 예전 판(${v ? 'v' + v : 'v1.67 이하'})입니다. 최신 확장 파일로 바꾸고 확장 페이지에서 새로고침하세요.`; }
  function aiSwErrMsg() { return aiSwState.lastError ? `확장 프로그램이 AI 상태 확인에 응답하지 않았습니다(${aiSwState.lastError}). 확장을 새로고침하거나 최신 판으로 바꾼 뒤 그룹웨어를 새로고침하세요.` : ''; }
  const aiLegacyAsked = new Set();
  function aiSwCall(payload, opts = {}) {
    return new Promise((resolve, reject) => {
      const id = 'ai' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      let settled = false, tentative = null;
      const done = (ok, val) => {
        if (settled) return; settled = true;
        clearTimeout(tm);
        window.removeEventListener('message', onMsg);
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        ok ? resolve(val) : reject(val);
      };
      const onAbort = () => {
        try { window.postMessage({bwyfgw: 'ai-proxy', id, op: 'abort'}, location.origin); } catch {}
        done(false, Object.assign(new Error('abort'), {name: 'AbortError', aborted: true}));
      };
      const onMsg = ev => {
        if (ev.source !== window || ev.origin !== location.origin) return;
        const m = ev.data;
        if (!m || m.bwyfgw !== 'ai-reply' || m.id !== id) return;
        if (m.type === 'chunk') { if (typeof opts.onChunk === 'function') opts.onChunk(m.text || ''); return; }
        // 연결이 끊긴 옛 다리가 남아 있으면 새 다리보다 먼저 'no-extension'으로 답할 수 있다. 잠시 기다려 다른 답이 오면 그것을 쓴다.
        if (m.type === 'result') {
          if (m.error === 'no-extension' && !tentative) { tentative = m; setTimeout(() => done(true, tentative), 600); return; }
          done(true, m);
        }
      };
      const tm = setTimeout(() => { onAbort(); }, opts.timeoutMs || 32000);
      window.addEventListener('message', onMsg);
      if (opts.signal) { if (opts.signal.aborted) { onAbort(); return; } opts.signal.addEventListener('abort', onAbort, {once: true}); }
      try { window.postMessage(Object.assign({bwyfgw: 'ai-proxy', id, owner: currentKey}, payload), location.origin); } catch (e) { done(false, e); }
    });
  }
  const aiLocalCfg = () => {
    try { const s = sessionStorage.getItem(aiSessKey()); if (s) { const j = JSON.parse(s); if (j && j.key) return j; } } catch {}
    return store.get('ai', {key: '', model: ''});
  };
  let aiSwInitStarted = false;
  async function aiSwSync() {
    if (!aiUseSw()) return;
    const owner = currentKey;
    try {
      const st = await aiSwCall({op: 'status'}, {timeoutMs: 5000});
      if (owner !== currentKey) return; // 그 사이 계정이 바뀌었으면 이 답은 버린다(새 계정은 aiOnUserSwitch가 다시 묻는다).
      if (st && st.ok) {
        aiSwFails = 0; aiSwRetryAt = 0;
        aiSwState = {synced: true, hasKey: !!st.hasKey, model: st.model || '', sessionOnly: !!st.sessionOnly, perOwner: !!st.perOwner, legacy: !!st.legacy, lastError: '', providers: st.providers && typeof st.providers === 'object' ? st.providers : null, primary: st.primary || ''};
        // 기존 MAIN world 평문 키가 남아 있으면 Service Worker로 자동 이관하고 즉시 삭제한다.
        const leg = aiLocalCfg();
        if (leg && leg.key && aiKeyOk(leg.key)) {
          if (!aiSwState.hasKey) {
            const sv = await aiSwCall({op: 'save', key: leg.key, model: leg.model || '', sessionOnly: !!leg.sessionOnly}, {timeoutMs: 5000});
            if (owner !== currentKey) return;
            if (sv && sv.ok) aiSwState = {...aiSwState, synced: true, hasKey: true, model: sv.model || '', sessionOnly: !!sv.sessionOnly};
          }
          if (aiSwState.hasKey) { store.del('ai'); try { sessionStorage.removeItem(aiSessKey()); } catch {} }
        }
        // 화면 저장소에 남은 다른 회사 키도 확장 보안 저장소로 옮긴다(확장이 회사별 칸을 알 때만, 옮긴 키만 지운다).
        const more = aiSwState.providers && aiSwState.hasKey ? aiLocalMore() : {};
        if (Object.keys(more).length) {
          const left = {...more};
          for (const [p, v] of Object.entries(more)) {
            if (aiSwState.providers[p] && aiSwState.providers[p].hasKey) { delete left[p]; continue; }
            if (!aiKeyOk(v.key)) continue;
            const sv = await aiSwCall({op: 'save', key: v.key, model: v.model || '', sessionOnly: !!v.s, extra: true}, {timeoutMs: 5000}).catch(() => null);
            if (owner !== currentKey) return;
            if (sv && sv.ok && sv.providers) { delete left[p]; aiSwState = {...aiSwState, providers: sv.providers, primary: sv.primary || aiSwState.primary}; }
          }
          aiLocalMoreSet(left);
        }
        if (typeof chatRefresh === 'function') chatRefresh();
        aiStatusPaint();
        if (aiSwState.perOwner && aiSwState.legacy && !aiSwState.hasKey) aiLegacyOffer(owner);
      } else { if (owner === currentKey) aiSwFailed(st && st.error); else aiSwInitStarted = false; }
    } catch (e) { if (owner === currentKey) aiSwFailed(e && e.aborted ? 'timeout' : 'error'); else aiSwInitStarted = false; }
  }
  // 계정 구분 없이 저장돼 있던 옛 키: 누구 것인지 알 수 없으므로 자동으로 쓰지 않고, 이 계정이 원할 때만 가져온다.
  async function aiLegacyOffer(owner) {
    if (aiLegacyAsked.has(owner) || typeof askConfirm !== 'function') return;
    aiLegacyAsked.add(owner);
    const take = await askConfirm('이전에 저장된 AI 키', '계정 구분 없이 저장된 Gemini API 키가 있습니다. 이 계정의 키로 가져올까요? 다른 사람의 키라면 가져오지 마세요.', '내 키로 가져오기');
    if (owner !== currentKey) return;
    if (take) {
      const r = await aiSwCall({op: 'claimLegacy'}).catch(() => null);
      if (owner !== currentKey) return;
      if (r && r.ok) { aiSwState = {synced: true, hasKey: !!r.hasKey, model: r.model || '', sessionOnly: !!r.sessionOnly, perOwner: true, legacy: false}; toast('이전 AI 키를 이 계정으로 가져왔습니다.'); if (typeof chatRefresh === 'function') chatRefresh(); }
      else toast('이전 키를 가져오지 못했습니다.');
      return;
    }
    const drop = await askConfirm('이전 키 지우기', '가져오지 않은 이전 키를 지울까요? 되돌릴 수 없습니다.', '지우기', true);
    if (drop && owner === currentKey) { const r = await aiSwCall({op: 'dropLegacy'}).catch(() => null); if (r && r.ok) { aiSwState.legacy = false; toast('이전 키를 지웠습니다.'); } }
  }
  // 계정이 바뀌면 앞 계정의 키 상태를 비우고 새 계정으로 다시 묻는다.
  function aiOnUserSwitch() { aiSwState = AI_SW_EMPTY(); aiSwInitStarted = false; aiSwFails = 0; aiSwRetryAt = 0; if (typeof chatRefresh === 'function') chatRefresh(); }
  const aiEnsureSync = () => { if (!aiSwInitStarted && aiUseSw() && Date.now() >= aiSwRetryAt) { aiSwInitStarted = true; aiSwSync(); } };
  // ---------- 여러 회사 연결 ----------
  // 화면 저장(확장 없음): 기본 키는 'ai', 다른 회사 키는 'aiMore'({openai:{key, model}, ...}). 세션 전용이면 sessionStorage에 같은 모양으로 둔다.
  const aiMoreKey = () => getPrefix() + 'aiMore';
  // 회사마다 보관 기간이 다르다: s(세션 전용)면 sessionStorage, 아니면 이 브라우저 저장소.
  function aiLocalMore() {
    const out = {};
    const v = store.get('aiMore', {}); if (v && typeof v === 'object') for (const [p, x] of Object.entries(v)) if (x && x.key) out[p] = {key: x.key, model: x.model || '', s: false};
    try { const s = sessionStorage.getItem(aiMoreKey()); const j = s ? JSON.parse(s) : null; if (j && typeof j === 'object') for (const [p, x] of Object.entries(j)) if (x && x.key) out[p] = {key: x.key, model: x.model || '', s: true}; } catch {}
    return out;
  }
  function aiLocalMoreSet(more) {
    const keep = {}, sess = {};
    for (const [p, v] of Object.entries(more || {})) if (v && v.key && aiProviderOf(v) === p) (v.s ? sess : keep)[p] = {key: v.key, model: String(v.model || '').slice(0, 80)};
    try { sessionStorage.removeItem(aiMoreKey()); if (Object.keys(sess).length) sessionStorage.setItem(aiMoreKey(), JSON.stringify(sess)); } catch {}
    store.del('aiMore'); if (Object.keys(keep).length) store.set('aiMore', keep);
  }
  /** 동의 카드의 '받는 곳': 실제로 본문이 갈 기본 AI. short면 회사 짧은 이름. */
  // ids: 동의를 받는 순간의 회사 목록(aiConsentIds). 없으면 지금 연결된 목록. 맨 앞이 기본 AI, 나머지는 한도·장애 때만.
  function aiRecipient(short = false, ids = null) {
    const list = Array.isArray(ids) && ids.length ? ids : aiConnected().map(x => x.id);
    const p = list[0] || 'gemini';
    const lab = id => (R.AI_PROVIDER_LABEL && R.AI_PROVIDER_LABEL[id]) || id, sh = id => (R.AI_PROVIDER_SHORT && R.AI_PROVIDER_SHORT[id]) || id;
    if (short) return list.map(sh).join('·') || 'Gemini';
    const more = list.slice(1).map(lab);
    return lab(p) + (more.length ? ` (외부, 한도·장애 시 ${more.join('·')})` : ' (외부)');
  }
  /** 동의를 받는 순간의 회사 목록(본문 전송은 이 목록 밖으로 넘기지 않는다). */
  const aiConsentIds = () => aiConnected().map(x => x.id);
  // 오류 문구에 키 모양이 섞여 화면·기록으로 가지 않게 가린다.
  const aiScrub = s => String(s || '').replace(/\b(?:AIza|AQ\.)[A-Za-z0-9_.-]{10,}/g, '[가림]').replace(/\bsk-[A-Za-z0-9_*-]{6,}/g, '[가림]');
  /** 연결된 회사 목록 [{id, model, primary}] — 기본 AI가 맨 앞. 관리자 AI 주소를 쓰면 Gemini만. */
  function aiConnected() {
    const out = [];
    if (aiUseSw()) {
      if (!aiSwState.hasKey) return out;
      const pv = aiSwState.providers;
      if (pv) { for (const id of ['gemini', 'openai', 'claude']) if (pv[id] && pv[id].hasKey) out.push({id, model: pv[id].model || '', primary: !!pv[id].primary}); }
      else out.push({id: aiProviderOf({model: aiSwState.model}) || 'gemini', model: aiSwState.model || '', primary: true});
    } else {
      const c = aiLocalCfg();
      if (c.key && aiKeyOk(c.key)) out.push({id: aiProviderOf(c), model: c.model || '', primary: true});
      if (c.key) for (const [id, v] of Object.entries(aiLocalMore())) if (v && v.key && aiKeyOk(v.key) && aiProviderOf(v) === id && !out.some(x => x.id === id)) out.push({id, model: v.model || '', primary: false});
    }
    out.sort((a, b) => b.primary - a.primary);
    return aiPolicyHost() ? out.filter(x => x.id === 'gemini') : out;
  }
  /** 그 회사의 키(확장 저장소면 '__SW__'). 없으면 ''. */
  function aiKeyOf(provider) {
    if (aiUseSw()) return aiConnected().some(x => x.id === provider) ? '__SW__' : '';
    const c = aiLocalCfg();
    if (c.key && aiProviderOf(c) === provider) return c.key;
    const m = aiLocalMore()[provider];
    return m && m.key ? m.key : '';
  }
  /** 회사를 골라 Gemini 형식 본문으로 한 번 답을 받는다. 답은 늘 Gemini 모양이다. */
  async function aiCall(provider, model, body, opts = {}) {
    const key = aiKeyOf(provider);
    if (!key) throw Object.assign(new Error((R.AI_PROVIDER_SHORT ? R.AI_PROVIDER_SHORT[provider] : provider) + ' 키가 연결되어 있지 않습니다'), {status: 401, kind: 'key'});
    if (provider === 'claude') return R.claudeToGemini(await aiRequest('claude/messages', R.claudeFromGemini(body, model || R.CLAUDE_DEFAULT_MODEL), key, opts));
    if (provider === 'openai') return R.openaiToGemini(await aiRequest('openai/chat/completions', R.openaiFromGemini(body, model || R.OPENAI_DEFAULT_MODEL), key, opts));
    return aiRequest(`models/${model || 'gemini-flash-latest'}:generateContent`, body, key, opts);
  }
  const aiCfg = () => {
    aiEnsureSync();
    if (aiUseSw()) return {key: aiSwState.hasKey ? '__SW__' : '', model: aiSwState.model || '', sessionOnly: !!aiSwState.sessionOnly, viaSw: true};
    return aiLocalCfg();
  };
  // 채팅 엔진이 쓰는 연결 상태: 키가 형식에 맞고 관리자 정책이 허용할 때만 AI 모드
  const aiReady = () => {
    aiEnsureSync();
    if (aiUseSw()) return !!aiSwState.hasKey && allowed('aiAssistant');
    const k = aiLocalCfg().key; return !!k && aiKeyOk(k) && allowed('aiAssistant');
  };
  const aiShell = (body, label = 'AI 도우미') => `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(780px,96vw);padding:24px 26px;max-height:90vh;overflow:auto" role="dialog" aria-label="${esc(label)}"><button class="btn icon ghost x" data-act="aiClose" aria-label="닫기">${ic('x')}</button>${body}</div></div>`;
  const aiRich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^[ \t]*[*-] /gm, '• ').replace(/\n/g, '<br>');

  function aiContext() {
    const mine = mineVisible().map(x => ({state: STATE_LABEL_OF(x), title: x.title, headline: x.headline, deadline: x.deadline && x.deadline.date ? (x.deadline.date.slice(5) + (x.deadline.time ? ' ' + x.deadline.time : '')) : ''}));
    const p = R.kstNow(new Date()), mk = p.date.slice(0, 7).replace('-', '');
    const team = (S.team || {})[mk];
    const sum = team && team.cal ? R.teamHomeSummary(team.cal, new Date()) : {leave: [], trip: [], problems: []};
    const awayList = [...sum.leave, ...sum.trip].map((x, i) => ({name: `직원${i + 1}`, label: x.label}));
    return R.buildAiContext({mine, deadlines: S.a.deadlines || [], todayAway: awayList, ownProblems: sum.problems, leave: S.raw && S.raw.data && S.raw.data.leave});
  }
  const STATE_LABEL_OF = x => ({overdue: '기한 지남', urgent: '급함', todo: '할 일', check: '확인', confirm: '제출 확인', wait: '기다리는 중', verify: '확인'}[stateOf(x)] || stateOf(x));

  function openAi(settingsOnly = false) {
    if (gated('aiAssistant')) return;
    S.paletteOpen = true;
    S.aiSettingsOnly = !!settingsOnly;
    const c = aiCfg();
    // v1.82.1: 키가 없어도 [AI 설정]은 같은 'AI 설정' 화면(회사별 연결 상태 + 키 넣기)을 연다. 예전에는 처음 연결 안내만 떠서, 키가 있는 PC와 화면이 달랐다(사용자 지적 2026-12-07).
    if (!c.key) { if (settingsOnly) aiSettingsEmpty(); else aiSetup(); return; }
    const ctxHtml = `<details class="u-mt-10px"><summary class="muted u-cursor-pointer">AI에게 보내는 내용 보기</summary><pre style="white-space:pre-wrap;font:inherit;font-size:13px;margin:6px 0 0">${esc(typeof R.chatSanitizeText === 'function' ? R.chatSanitizeText(aiContext(), 3500) : aiContext())}</pre><div class="muted u-fs-12px">업무 제목·상태·마감, 직원 부재 구분, 내 연차·근태 점검 요약을 보냅니다. 계정의 이름·기관·부서 항목은 보내지 않으며 연락처·계좌성 숫자는 가립니다. 메일 본문은 대화에서 메일 정리·AI 답장 초안을 고를 때 그 한 통만 가려서 보내며, 계좌번호·비밀번호는 보내지 않습니다.</div></details>`;
    if (settingsOnly) {
      $('#overlay').innerHTML = aiShell(`<div id="aiSettingsBox"><h2 class="u-m-0-0-4px u-fs-18px">AI 설정</h2><div class="muted">${c.sessionOnly ? '세션 전용 · ' : ''}${c.viaSw ? '키는 확장 보안 저장소에 격리' : '키는 이 브라우저에만 저장'}</div>${aiProviderRowsHtml()}${typeof teamSettingsNote === 'function' ? teamSettingsNote() : ''}${cuBodyModeHtml()}${ctxHtml}<div class="acts"><button class="btn sm" data-act="aiSetup">${ic('plus')}다른 AI 연결·키 바꾸기</button><button class="btn sm ghost danger" data-act="aiForget">모든 키 지우기</button><button class="btn sm ghost" data-act="aiClose">닫기</button></div></div>`, 'AI 설정');
      return;
    }
    $('#overlay').innerHTML = aiShell(`
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px"><div class="cmd-logo">${ic('doc')}</div><div><h2 class="u-m-0 u-fs-18px">AI 도우미</h2><div class="muted">내 업무 요약을 보고 답합니다(실행 없이 제안만). 일정·예약·근태·예산 조회와 신청 준비는 홈의 ‘GW 비서에게 묻기’에서 바로 할 수 있습니다.</div></div></div>
      <div class="acts u-mt-0">
        <button class="btn" data-act="aiAsk" data-q="오늘 무엇부터 처리해야 하는지 우선순위를 정하고 이유를 한 줄씩 설명해 주세요.">오늘 우선순위 정리</button>
        <button class="btn" data-act="aiAsk" data-q="마감이 가까운 일과 놓치기 쉬운 일을 짚어 주세요.">마감·놓친 일 점검</button>
        <button class="btn" data-act="aiAsk" data-q="오늘 업무를 아침 브리핑처럼 5줄 이내로 요약해 주세요.">아침 브리핑</button>
        <button class="btn" data-act="aiAsk" data-q="오늘 직원 부재와 내 일정을 고려해 협조 요청이 필요한 일이 있는지 알려 주세요.">협조·부재 확인</button>
      </div>
      <div class="u-d-flex u-gap-8px u-mt-12px"><input id="aiQ" class="inp" style="flex:1;height:40px" placeholder="무엇이든 물어보세요 (Enter로 보내기 · 앞 대화를 이어서 답합니다)" aria-label="AI에게 질문"><button class="btn primary" data-act="aiAsk">물어보기</button></div>
      <div id="aiOut" class="box" style="margin-top:14px;min-height:80px;line-height:1.8"><span class="muted">질문을 고르거나 입력하세요.</span></div>
      ${ctxHtml}
      ${cuBodyModeHtml()}
      <div class="acts"><button class="btn sm ghost" data-act="aiSetup">AI 연결 관리</button><button class="btn sm ghost danger" data-act="aiForget">모든 키 지우기</button></div>`);
  }
  // 회사별 연결 상태 줄: 연결됨·모델·기본 표시와 '기본으로'·'지우기' 단추
  function aiProviderRowsHtml() {
    const con = aiConnected(), by = Object.fromEntries(con.map(x => [x.id, x]));
    const ids = aiPolicyHost() ? ['gemini'] : ['gemini', 'openai', 'claude'];
    const lab = p => (R.AI_PROVIDER_LABEL && R.AI_PROVIDER_LABEL[p]) || p;
    const def = p => p === 'gemini' ? '자동 선택' : (typeof R.aiDefaultModel === 'function' ? R.aiDefaultModel(p) : '');
    return `<div class="ai-provs" role="list" aria-label="연결한 AI">${ids.map(p => { const x = by[p]; return `<div class="ai-prov${x ? ' on' : ''}" role="listitem"><b>${esc(lab(p))}</b><span class="muted">${x ? '연결됨 · ' + esc(x.model || def(p)) : '연결 안 됨'}</span>${x ? (x.primary ? '<span class="chip">기본 AI</span>' : `<button class="btn sm ghost" data-act="aiPrimary" data-v="${p}">기본으로</button>`) + `<button class="btn sm ghost danger" data-act="aiForgetOne" data-v="${p}" aria-label="${esc(lab(p))} 키 지우기">지우기</button>` : `<button class="btn sm" data-act="aiGuide" data-v="${p}" aria-label="${esc(lab(p))} 연결하기">연결하기</button>`}</div>`; }).join('')}</div><div class="muted u-fs-12px u-mt-4px">기본 AI는 일반 대화에 씁니다. 여러 곳을 연결하면 에이전트 팀이 역할별로 나눠 쓰고, 한 곳이 한도에 닿으면 다른 곳으로 이어서 답합니다.</div>`;
  }

  function aiSetup(msg = '') {
    if (S.aiSettingsOnly && !aiCfg().key && $('#aiSettingsBox')) { aiSettingsEmpty(msg); return; }
    S.paletteOpen = true;
    $('#overlay').innerHTML = aiShell(`
      <h2 class="u-m-0-0-4px u-fs-18px">AI 연결 (처음 한 번, 약 3분)</h2>
      <div class="muted u-mb-12px">Google Gemini(무료 사용량 있음), OpenAI ChatGPT(사용한 만큼 요금), Anthropic Claude(사용한 만큼 요금)를 하나 이상 연결할 수 있습니다. 어느 쪽이든 직원 이름과 연락처·계좌 등은 가리고 보냅니다(첨부 그림은 가릴 수 없습니다). 개인 구글 계정 무료 등급은 서비스 개선에 활용될 수 있습니다.</div>
      ${aiConnected().length ? aiProviderRowsHtml() + '<div style="height:10px"></div>' : ''}
      ${aiConnectHtml(msg)}`);
  }
  // 키 넣기 안내와 입력칸: 처음 연결 창(aiSetup)과 키 없는 'AI 설정' 화면(aiSettingsEmpty)이 같이 쓴다.
  // 세 회사(Gemini·ChatGPT·Claude)가 같은 네 단계(열기 → 만들기 → 복사 → 붙여넣기)를 쓰고, 위 탭으로 회사만 바꾼다(v1.98.3).
  let aiGuideSel = 'gemini';
  function aiGuideSteps(p) {
    const ex = typeof extInfo === 'function' ? extInfo() : {present: false};
    const open = (label, href) => `<a class="btn" ${href} target="_blank" rel="noopener">${ic('ext')}${label}</a>`;
    if (p === 'openai') return [
      ['발급 페이지 열기', 'OpenAI 플랫폼에 로그인하고 결제 수단(크레딧)을 등록해 둡니다. ChatGPT 유료 구독과 API 요금은 따로입니다.', open('ChatGPT 키 발급 페이지 열기', 'href="https://platform.openai.com/api-keys"')],
      ['키 만들기', '<b>“Create new secret key”</b>를 누릅니다.' + (ex.present && !ex.openai ? `<div class="box warn u-mt-6px u-p-8px-10px">지금 확장 프로그램(${esc(ex.version ? 'v' + ex.version : '예전 판')})은 ChatGPT 키를 저장하지 못합니다. 시작 페이지에서 새 확장 파일을 받아 바꾼 뒤 확장 페이지에서 새로고침하세요.</div>` : ''), ''],
      ['키 복사', `<b>sk-</b>로 시작하는 긴 글자를 복사합니다. 모델은 ${esc(R.OPENAI_DEFAULT_MODEL || '')}부터 씁니다.`, ''],
    ];
    if (p === 'claude') return [
      ['발급 페이지 열기', 'Anthropic 콘솔에 로그인하고 결제 수단을 등록해 둡니다.', open('Claude 키 발급 페이지 열기', 'href="https://console.anthropic.com/settings/keys"')],
      ['키 만들기', '<b>“Create Key”</b>를 누릅니다.', ''],
      ['키 복사', `<b>sk-ant-</b>로 시작하는 긴 글자를 복사합니다. 모델은 ${esc(R.CLAUDE_DEFAULT_MODEL)}을 씁니다.`, ''],
    ];
    return [
      ['발급 페이지 열기', '구글 AI 스튜디오가 열립니다. 구글 로그인이 되어 있어야 합니다.', open('API 키 발급 페이지 열기', 'href="https://aistudio.google.com/apikey"')],
      ['키 만들기', '<b>“API 키 만들기(Create API key)”</b>를 누릅니다. 프로젝트를 고르라고 하면 <b>“새 프로젝트에서 API 키 만들기”</b>를 선택합니다.', ''],
      ['키 복사', '<b>AIza</b> 또는 <b>AQ.</b>로 시작하는 긴 글자 옆의 <b>복사</b> 아이콘을 누릅니다.', ''],
    ];
  }
  function aiConnectHtml(msg = '') {
    const only = aiPolicyHost();
    const tabs = [['gemini', 'Gemini', '무료 사용량 있음'], ['openai', 'ChatGPT', '사용한 만큼 요금'], ['claude', 'Claude', '사용한 만큼 요금']].filter(t => !only || t[0] === 'gemini');
    const sel = tabs.some(t => t[0] === aiGuideSel) ? aiGuideSel : 'gemini';
    const stepLi = (n, t, d, a) => `<li class="ai-st"><span class="ai-n">${n}</span><div><div class="ai-t">${t}</div>${d ? `<p>${d}</p>` : ''}${a}</div></li>`;
    return `<div class="ai-conn">
      ${only ? '' : `<div class="ai-tabs" role="tablist" aria-label="연결할 AI 고르기">${tabs.map(t => `<button type="button" class="ai-tab" role="tab" id="aiTab-${t[0]}" aria-selected="${t[0] === sel}" aria-controls="aiPane-${t[0]}" data-act="aiGuide" data-v="${t[0]}">${t[1]}<small>${t[2]}</small></button>`).join('')}</div>`}
      ${tabs.map(t => `<ol class="ai-steps ai-pane" role="tabpanel" id="aiPane-${t[0]}" aria-label="${t[1]} 키 만들기"${t[0] === sel ? '' : ' hidden'}>${aiGuideSteps(t[0]).map((s, i) => stepLi(i + 1, s[0], s[1], s[2])).join('')}</ol>`).join('')}
      <div class="ai-steps"><div class="ai-st last"><span class="ai-n">4</span><div><div class="ai-t">붙여넣고 연결 시험</div>
        <div class="ai-keyrow"><input id="aiKey" class="inp" type="password" placeholder="${only ? 'AIza 또는 AQ. 로 시작하는 키 붙여넣기' : 'Gemini(AIza·AQ.), ChatGPT(sk-), Claude(sk-ant-) 키 붙여넣기'}" autocomplete="off" aria-label="AI API 키"><button class="btn primary" data-act="aiSaveKey">연결 시험</button></div>
        <label class="ai-sess"><input type="checkbox" id="aiSessionOnly"> 공용 PC 보호: 브라우저를 닫으면 키 자동 삭제 (세션 전용)</label>
        ${msg ? `<div class="box warn u-mt-10px">${esc(msg)}</div>` : ''}
        <div class="muted ai-note">${aiConnected().length ? '이미 연결한 회사와 다른 회사의 키를 넣으면 추가로 연결되고 기본 AI는 그대로입니다. 같은 회사의 키를 넣으면 그 키로 바뀝니다. ' : ''}기본 설정은 이 PC의 브라우저에만 저장되며, 위 체크를 켜면 이번 세션에만 임시 보관됩니다. 키가 새어 나갔다고 느끼면 즉시 폐기하고 새로 만드세요.</div>
      </div></div></div>
    </div>`;
  }
  // 위 탭을 바꾼다(화면을 다시 그리지 않아 이미 붙여넣은 키는 그대로). 연결 화면이 없으면 먼저 연다(회사별 연결 줄의 [연결하기]).
  function aiGuideTab(p) {
    if (!['gemini', 'openai', 'claude'].includes(p) || (p !== 'gemini' && aiPolicyHost())) return;
    aiGuideSel = p;
    if (!$('.ai-conn')) { aiSetup(); }
    const root = $('.ai-conn');
    if (!root) return;
    root.querySelectorAll('.ai-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === p)));
    root.querySelectorAll('.ai-pane').forEach(o => { o.hidden = o.id !== 'aiPane-' + p; });
    if (typeof root.scrollIntoView === 'function') root.scrollIntoView({block: 'nearest'});
  }

  // 키가 하나도 없을 때의 'AI 설정' 화면: 연결된 PC와 같은 틀(제목·회사별 연결 상태·메일 본문 허용)에 키 넣기 칸을 붙인다.
  function aiSettingsEmpty(msg = '') {
    S.paletteOpen = true;
    S.aiSettingsOnly = true;
    $('#overlay').innerHTML = aiShell(`<div id="aiSettingsBox"><h2 class="u-m-0-0-4px u-fs-18px">AI 설정</h2><div class="muted">아직 연결한 AI가 없어 정해진 문장 위주로 답합니다. 아래에서 키를 넣으면 바로 연결됩니다.</div>${aiProviderRowsHtml()}${typeof teamSettingsNote === 'function' ? teamSettingsNote() : ''}<h3 style="margin:18px 0 6px;font-size:14px">AI 연결하기</h3>${aiConnectHtml(msg)}${cuBodyModeHtml()}<div class="acts"><button class="btn sm ghost" data-act="aiClose">닫기</button></div></div>`, 'AI 설정');
  }

  // 외부 AI로 나가는 것은 모두 aiOutbound를 거친다: 관리자 정책이 끄면 보내지 않고, 이름은 표시로 바꿔 보낸 뒤 답에서 되돌린다(R.createNameMask).
  let aiNames = null, aiNamesOwner = '';
  function aiNameMask() {
    const owner = typeof currentKey !== 'undefined' ? currentKey : '';
    if (aiNames && aiNamesOwner === owner) return aiNames;
    aiNamesOwner = owner;
    const loading = aiNames = (async () => {
      if (typeof GW === 'undefined' || !GW || typeof GW.organizationTree !== 'function') return R.createNameMask();
      const keys = (await GW.organizationTree()).map(x => x.key).filter(k => /^[dcb][0-9]+$/.test(k)), names = [];
      for (let i = 0; i < keys.length; i += 6) for (const list of await Promise.all(keys.slice(i, i + 6).map(k => GW.organizationMembers(k)))) for (const m of list) names.push(m.name);
      if (!names.length) throw new Error('empty');
      return R.createNameMask(names);
    })().catch(() => { if (aiNames === loading) aiNames = null; throw Object.assign(new Error('직원 명단을 읽지 못해 AI로 보내지 않았습니다. 잠시 뒤 다시 해 주세요.'), {status: 0, kind: 'roster'}); });
    return loading;
  }
  async function aiOutbound(body) {
    if (typeof allowed === 'function' && !allowed('aiAssistant')) throw Object.assign(new Error('관리자 설정으로 AI 기능이 꺼져 있습니다.'), {status: 403});
    if (!body) return {body, back: j => j, text: s => s};
    const names = await aiNameMask();
    return {body: names.maskDeep(body), back: names.restoreDeep, text: names.restore};
  }

  // path가 'claude/'로 시작하면 Anthropic, 'openai/'로 시작하면 OpenAI로 보낸다(예: 'claude/messages', 'openai/chat/completions'). opts.signal로 중단, opts.timeoutMs로 시간 제한.
  async function aiRequest(path, body, key, opts = {}) {
    const claude = /^claude\//.test(path), openai = /^openai\//.test(path);
    if ((claude || openai) && aiPolicyHost()) { const err = new Error(`관리자가 정한 AI 주소만 쓸 수 있어 ${claude ? 'Claude' : 'ChatGPT'}로 보내지 않았습니다`); err.status = 403; throw err; }
    const out = await aiOutbound(body);
    if (typeof aiUseSw === 'function' && aiUseSw()) {
      const res = await aiSwCall({op: 'request', path, body: out.body || undefined, key: key && key !== '__SW__' ? key : undefined}, {signal: opts.signal, timeoutMs: opts.timeoutMs});
      if (res && res.aborted) throw Object.assign(new Error('abort'), {name: 'AbortError', aborted: true});
      if (!res || !res.ok) {
        // 옛 확장은 Claude 주소와 키를 모른다.
        const old = (claude || openai) && res && /^(bad-path|bad-key)$/.test(res.error || '');
        const err = new Error(old ? `확장 프로그램이 ${claude ? 'Claude' : 'ChatGPT'}를 지원하지 않는 예전 판입니다. 최신 확장 파일로 바꾸고 확장 페이지에서 새로고침하세요.` : (res && res.error) || 'AI 요청 실패');
        err.status = old ? 0 : (res && res.status) || 0; err.details = res && res.details; err.extOld = old; throw err;
      }
      return out.back(res.data || {});
    }
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), opts.timeoutMs || 30000);
    const onStop = () => ctl.abort();
    if (opts.signal) { if (opts.signal.aborted) ctl.abort(); else opts.signal.addEventListener('abort', onStop, {once: true}); }
    try {
      const url = claude ? `${CLAUDE_HOST}/${path.slice(7)}` : openai ? `${OPENAI_HOST}/${path.slice(7)}` : `${AI_HOST}/${path}`;
      const headers = claude ? {'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true'} : openai ? {'Authorization': 'Bearer ' + key} : {'x-goog-api-key': key};
      const r = await fetch(url, {method: body ? 'POST' : 'GET', headers: {...headers, ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(out.body) : undefined, signal: ctl.signal});
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const m = aiScrub((j.error && j.error.message) || ('HTTP ' + r.status)); const err = new Error(m); err.status = r.status; throw err; }
      return out.back(j);
    } finally { clearTimeout(tm); if (opts.signal) opts.signal.removeEventListener('abort', onStop); }
  }
  // Gemini 형식 본문으로 한 번 답을 받는다. Claude면 오가는 형식을 바꾼다. 답은 늘 Gemini 모양이다.
  async function aiGenerate(c, model, body, opts = {}) {
    const p = aiProviderOf(c);
    if (p === 'claude' || aiIsClaude(c)) return R.claudeToGemini(await aiRequest('claude/messages', R.claudeFromGemini(body, model), c.key, opts));
    if (p === 'openai') return R.openaiToGemini(await aiRequest('openai/chat/completions', R.openaiFromGemini(body, model), c.key, opts));
    return aiRequest(`models/${model}:generateContent`, body, c.key, opts);
  }
  async function aiSaveKey() {
    const key = (($('#aiKey') || {}).value || '').trim();
    const sessionOnly = !!($('#aiSessionOnly') && $('#aiSessionOnly').checked);
    if ((R.isClaudeKey(key) || (typeof R.isOpenAiKey === 'function' && R.isOpenAiKey(key))) && aiPolicyHost()) { aiSetup('관리자가 정한 AI 주소를 쓰고 있어 Claude·ChatGPT 키는 쓸 수 없습니다. Gemini 키를 넣어 주세요.'); return; }
    if (!aiKeyOk(key)) { aiSetup('키 형식이 맞지 않습니다. AIza·AQ.(Gemini), sk-(ChatGPT), sk-ant-(Claude)로 시작하는 긴 글자를 그대로 붙여넣으세요(앞뒤 공백, 줄바꿈 없이).'); return; }
    const claude = R.isClaudeKey(key), openai = !claude && typeof R.isOpenAiKey === 'function' && R.isOpenAiKey(key);
    const prov = claude ? 'claude' : openai ? 'openai' : 'gemini';
    // 이미 다른 회사가 기본 AI로 연결돼 있으면 이 키는 추가로 연결한다(기본 AI는 그대로).
    const before = typeof aiConnected === 'function' ? aiConnected() : [], extra = before.length > 0 && !before.some(x => x.primary && x.id === prov);
    let extraOk = extra;
    const keyOwner = typeof currentKey !== 'undefined' ? currentKey : '';
    const sameOwner = () => typeof currentKey === 'undefined' || currentKey === keyOwner;
    // 옛 확장(회사별 칸 없음)은 키를 하나만 둔다. 추가 연결이 기본 AI를 바꾸게 되므로 먼저 묻는다.
    if (extra && typeof aiUseSw === 'function' && aiUseSw() && !aiSwState.providers && typeof askConfirm === 'function') {
      const go = await askConfirm('기본 AI가 바뀝니다', '지금 확장 프로그램은 예전 판이라 AI 키를 하나만 둘 수 있습니다. 이 키를 저장하면 지금 기본 AI 키를 대신합니다. 여러 회사를 함께 쓰려면 새 확장 파일로 바꿔 주세요.', '이 키로 바꾸기');
      if (!go || !sameOwner()) return;
    }
    $('#overlay').innerHTML = aiShell('<div class="muted"><span class="spin"></span> 연결을 시험하고 있습니다…</div>');
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0, live = () => typeof overlayLive !== 'function' || overlayLive(mark);
    try {
      let pick = '';
      if (claude) {
        // Claude는 정해 둔 모델 하나로, 대화와 같은 형식으로 짧게 시험한다(요금이 아주 조금 든다).
        const tj = R.claudeToGemini(await aiRequest('claude/messages', R.claudeFromGemini({contents: [{role: 'user', parts: [{text: '연결 시험입니다. "연결됨" 세 글자만 답하세요.'}]}], generationConfig: {temperature: 0.2, maxOutputTokens: 16}}, R.CLAUDE_DEFAULT_MODEL), key));
        if (tj.error) throw new Error(tj.error.message);
        pick = R.CLAUDE_DEFAULT_MODEL;
      } else if (openai) {
        // ChatGPT는 빠른 모델부터 짧게 시험한다(요금이 아주 조금 든다). 없는 모델(404)이면 다음 후보.
        let lastErr = null;
        for (const m of [...new Set([R.OPENAI_DEFAULT_MODEL, ...(R.OPENAI_FALLBACK_MODELS || [])])]) {
          try { const tj = R.openaiToGemini(await aiRequest('openai/chat/completions', R.openaiFromGemini({contents: [{role: 'user', parts: [{text: '연결 시험입니다. "연결됨" 세 글자만 답하세요.'}]}], generationConfig: {maxOutputTokens: 16}}, m), key)); if (tj.error) throw new Error(tj.error.message); pick = m; break; }
          catch (e) { lastErr = e; if (e.extOld || e.status === 401 || e.status === 403 || e.status === 429) throw e; }
        }
        if (!pick) throw lastErr || new Error('ChatGPT 모델 연결에 실패했습니다');
      } else {
      const list = await aiRequest('models?pageSize=100', null, key);
      const names = (list.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
      // 최신 flash 모델부터 차례로 시험한다(구형은 신규 사용자에게 막혀 있을 수 있음)
      const ver = n => (n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1] * 1;
      const cands = [...new Set(names.filter(n => /^gemini-[\d.]+-flash$/.test(n)).sort((a, b) => ver(b) - ver(a)).concat(names.filter(n => /flash/.test(n) && !/(preview|exp|thinking|image|tts|live|audio)/.test(n))))].slice(0, 6);
      if (!cands.length) throw new Error('사용할 수 있는 모델이 없습니다');
      let lastErr = null;
      for (const m of cands) {
        try { await aiRequest(`models/${m}:generateContent`, {contents: [{parts: [{text: '연결 시험입니다. "연결됨" 두 글자만 답하세요.'}]}]}, key); pick = m; break; }
        catch (e) { lastErr = e; if (e.status === 400 && /API key|key not valid/i.test(e.message) || e.status === 403) throw e; }
      }
      if (!pick) throw lastErr || new Error('모델 연결에 실패했습니다');
      }
      if (!sameOwner()) { toast('계정이 바뀌어 AI 키를 저장하지 않았습니다.'); return; }
      if (typeof aiUseSw === 'function' && aiUseSw()) {
        const sv = await aiSwCall({op: 'save', key, model: pick, sessionOnly, extra});
        if (!sameOwner()) return;
        if (!sv || !sv.ok) throw Object.assign(new Error(sv && sv.error === 'bad-key' && (openai || claude) ? `확장 프로그램이 ${openai ? 'ChatGPT' : 'Claude'}를 지원하지 않는 예전 판입니다. 최신 확장 파일로 바꾸고 확장 페이지에서 새로고침하세요.` : (sv && sv.error) || '확장 저장소에 키를 저장하지 못했습니다'), {extOld: !!(sv && sv.error === 'bad-key')});
        // 여러 회사를 아는 확장(v1.79.0 이상)은 연결 목록을 함께 돌려준다. 옛 확장은 기본 칸 하나만 바꾼다.
        if (sv.providers) { const pp = sv.providers[sv.primary] || {}; aiSwState = {...aiSwState, synced: true, hasKey: true, model: pp.model || '', sessionOnly: !!pp.sessionOnly, legacy: false, providers: sv.providers, primary: sv.primary || ''}; }
        else { aiSwState = {...aiSwState, synced: true, hasKey: true, model: pick, sessionOnly, legacy: false, providers: null}; extraOk = false; }
        store.del('ai'); try { sessionStorage.removeItem(aiSessKey()); } catch {}
      } else if (extra) {
        // 화면 저장: 기본 키는 그대로 두고 이 회사 칸에만 넣는다.
        const more = aiLocalMore(); more[prov] = {key, model: pick, s: sessionOnly}; aiLocalMoreSet(more);
      } else {
        // 기본 AI로 저장. 다른 회사였던 이전 기본 키는 그 회사 칸으로 옮긴다.
        const prev = typeof aiLocalCfg === 'function' ? aiLocalCfg() : {key: ''}, more = typeof aiLocalMore === 'function' ? aiLocalMore() : {}, pp = prev.key && typeof aiProviderOf === 'function' ? aiProviderOf(prev) : '';
        if (prev.key && pp && pp !== prov) more[pp] = {key: prev.key, model: prev.model || '', s: !!prev.sessionOnly};
        delete more[prov];
        if (sessionOnly) { store.del('ai'); try { sessionStorage.setItem(aiSessKey(), JSON.stringify({key, model: pick, sessionOnly: true})); } catch {} }
        else { try { sessionStorage.removeItem(aiSessKey()); } catch {} store.set('ai', {key, model: pick}); }
        if (typeof aiLocalMoreSet === 'function') aiLocalMoreSet(more);
      }
      if (!extraOk) { store.del('chatModels'); store.del('chatCool'); } // 다른 회사 모델 목록·쉬는 시간이 남지 않게
      const plab = (R.AI_PROVIDER_SHORT && R.AI_PROVIDER_SHORT[prov]) || prov;
      toast(extraOk ? `${plab}를 추가로 연결했습니다 (${pick}). 기본 AI는 그대로입니다.` : `AI 도우미가 연결되었습니다 (${plab} · ${pick}${sessionOnly ? ' · 세션 전용' : ''})`);
      if (live()) closeOverlay();
      if (typeof chatRefresh === 'function') chatRefresh();
    } catch (e) {
      const em = typeof aiScrub === 'function' ? aiScrub(e.message) : String(e.message || '');
      logError('aiSaveKey', em);
      const kind = R.chatErrorKind(e.status || 0, em), msg = e.extOld ? e.message : kind === 'other' || !e.status && kind === 'net' ? '연결하지 못했습니다: ' + em.slice(0, 120) : (kind === 'key' ? '키가 거절되었습니다. 키를 다시 복사해 붙여넣거나 새 키를 만들어 보세요.' : R.chatErrorHint(e.status || 0, em)) + (/^(?:key|format|billing)$/.test(kind) ? ' (' + em.slice(0, 80) + ')' : '');
      aiGuideSel = prov;
      if (live()) aiSetup(msg); else toast('AI 연결 시험 실패: ' + msg);
    }
  }
  async function aiAsk(q) {
    const c = aiCfg();
    q = (q || (($('#aiQ') || {}).value || '')).trim();
    if (!q) { toast('질문을 입력하세요.'); return; }
    const out = $('#aiOut');
    if (out) out.innerHTML = '<span class="muted"><span class="spin"></span> 생각하는 중…</span>';
    try {
      const ctxSafe = R.chatSanitizeText(aiContext(), 3500);
      const qSafe = R.chatSanitizeText(q, 500);
      const recent = (S.aiHist || []).slice(-4).map(h => ({질문: R.chatSanitizeText(h.q, 400), 답변: R.chatSanitizeText(h.a, 1500)}));
      const contents = [{role: 'user', parts: [{text: JSON.stringify({'질문': qSafe, '업무 요약': ctxSafe, '이전 대화': recent})}]}];
      const j = await aiGenerate(c, c.model || (aiIsClaude(c) ? R.CLAUDE_DEFAULT_MODEL : 'gemini-flash-latest'), {systemInstruction: {parts: [{text: R.AI_SYSTEM}]}, contents, generationConfig: {temperature: 0.3, maxOutputTokens: 2048}});
      const text = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map(p => p.text || '').join('').trim();
      if (!text) throw Object.assign(new Error('답변이 비어 있습니다(안전 필터 또는 사용량 제한일 수 있습니다)'), {empty: true});
      S.aiHist = [...(S.aiHist || []), {q, a: text.slice(0, 1500)}].slice(-4); const qi = $('#aiQ'); if (qi) qi.value = '';
      if ($('#aiOut')) $('#aiOut').innerHTML = `<div class="muted u-fs-12px u-mb-6px">질문: ${esc(q.slice(0, 80))}</div>` + aiRich(text) + '<div class="muted u-fs-12px u-mt-8px">AI 답변은 참고용입니다. 마감·금액은 원문으로 확인하세요.</div>';
      logActionRecord({command: 'AI 질문: ' + q.slice(0, 60), type: 'AI', target: '', summary: 'AI 도우미 답변을 받았습니다(실행 없음).', steps: [], verified: true});
    } catch (e) {
      logError('aiAsk', e.message);
      if (/no longer available|not found/i.test(e.message) && !aiIsClaude(c)) {
        if (typeof aiUseSw === 'function' && aiUseSw()) { aiSwState.model = ''; aiSwCall({op: 'setModel', model: ''}).catch(() => {}); }
        else if (c.sessionOnly) { try { sessionStorage.setItem(aiSessKey(), JSON.stringify({key: c.key, model: '', sessionOnly: true})); } catch {} }
        else store.set('ai', {key: c.key, model: ''});
      }
      const msg = e.extOld || e.empty ? e.message : R.chatErrorHint(e.status || 0, e.message);
      if ($('#aiOut')) $('#aiOut').innerHTML = `<span class="u-c-var-hi">${esc(msg)}</span>`;
    }
  }
  async function aiForget() { const ok = typeof askConfirm === 'function' ? await askConfirm('API 키 지우기', '저장된 모든 AI 키(Gemini·ChatGPT·Claude)를 지울까요?', '지우기', true) : confirm('저장된 API 키를 지울까요?'); if (ok) { if (typeof aiUseSw === 'function' && aiUseSw()) { await aiSwCall({op: 'clear'}).catch(() => {}); aiSwState = {...aiSwState, synced: true, hasKey: false, model: '', sessionOnly: false, providers: null, primary: ''}; } store.del('ai'); aiLocalMoreSet({}); try { sessionStorage.removeItem(aiSessKey()); } catch {} toast('키를 지웠습니다.'); aiSetup(); } }
  // 회사 하나만 지운다. 기본 AI를 지우면 남은 회사 하나가 기본이 된다.
  async function aiForgetOne(p) {
    if (!['gemini', 'openai', 'claude'].includes(p)) return;
    const lab = (R.AI_PROVIDER_SHORT && R.AI_PROVIDER_SHORT[p]) || p;
    const owner = currentKey;
    const ok = typeof askConfirm === 'function' ? await askConfirm(lab + ' 키 지우기', lab + ' 키만 지울까요? 다른 회사 키는 그대로 둡니다.', '지우기', true) : confirm(lab + ' 키를 지울까요?');
    if (!ok || owner !== currentKey) return;
    if (aiUseSw()) {
      if (!aiSwState.providers) { toast('지금 확장 프로그램은 예전 판이라 회사별로 지울 수 없습니다. "모든 키 지우기"를 쓰거나 새 확장 파일로 바꿔 주세요.'); return; }
      const r = await aiSwCall({op: 'clear', provider: p}).catch(() => null);
      if (r && r.ok && r.providers) aiSwState = {...aiSwState, synced: true, hasKey: !!r.hasKey, model: r.model || '', sessionOnly: !!r.sessionOnly, providers: r.providers, primary: r.primary || ''};
      else if (r && r.ok) aiSwState = {...aiSwState, synced: true, hasKey: !!r.hasKey, model: r.model || '', providers: null};
    } else {
      const c = aiLocalCfg(), more = aiLocalMore();
      if (c.key && aiProviderOf(c) === p) {
        const next = ['gemini', 'openai', 'claude'].find(id => more[id] && more[id].key);
        store.del('ai'); try { sessionStorage.removeItem(aiSessKey()); } catch {}
        if (next) { const n = more[next]; delete more[next]; if (n.s) { try { sessionStorage.setItem(aiSessKey(), JSON.stringify({key: n.key, model: n.model || '', sessionOnly: true})); } catch {} } else store.set('ai', {key: n.key, model: n.model || ''}); }
        aiLocalMoreSet(more);
      } else { delete more[p]; aiLocalMoreSet(more); }
    }
    store.del('chatModels'); store.del('chatCool');
    toast(lab + ' 키를 지웠습니다.');
    if (typeof chatRefresh === 'function') chatRefresh();
    openAi(true);
  }
  // 다른 회사를 기본 AI로 바꾼다(키는 그대로, 칸만 바꾼다).
  async function aiSetPrimary(p) {
    if (!aiConnected().some(x => x.id === p && !x.primary)) return;
    const owner = currentKey;
    if (aiUseSw()) {
      const r = await aiSwCall({op: 'setPrimary', provider: p}).catch(() => null);
      if (owner !== currentKey) return;
      if (!r || !r.ok) { toast('기본 AI를 바꾸지 못했습니다. 확장 프로그램을 최신 판으로 바꿔 주세요.'); return; }
      aiSwState = {...aiSwState, synced: true, hasKey: !!r.hasKey, model: r.model || '', sessionOnly: !!r.sessionOnly, providers: r.providers || null, primary: r.primary || ''};
    } else {
      const c = aiLocalCfg(), more = aiLocalMore(), n = more[p], cp = aiProviderOf(c);
      if (!n || !n.key) return;
      delete more[p]; if (c.key && cp) more[cp] = {key: c.key, model: c.model || '', s: !!c.sessionOnly};
      store.del('ai'); try { sessionStorage.removeItem(aiSessKey()); } catch {}
      if (n.s) { try { sessionStorage.setItem(aiSessKey(), JSON.stringify({key: n.key, model: n.model || '', sessionOnly: true})); } catch {} }
      else store.set('ai', {key: n.key, model: n.model || ''});
      aiLocalMoreSet(more);
    }
    store.del('chatModels'); store.del('chatCool');
    toast(`기본 AI를 ${(R.AI_PROVIDER_SHORT && R.AI_PROVIDER_SHORT[p]) || p}(으)로 바꿨습니다.`);
    if (typeof chatRefresh === 'function') chatRefresh();
    openAi(true);
  }
  function aiClose() { closeOverlay(); }
