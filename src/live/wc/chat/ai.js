// GW 비서 · AI 도우미 (Google Gemini 또는 Anthropic Claude)
// 내 업무 요약(제목, 상태, 마감)만 보내 우선순위 정리와 질문 답변을 받는다. 메일·문서 본문과 계좌번호는 보내지 않는다.
// API 키는 이 PC의 이 브라우저에만 저장한다. 키 발급은 화면 안내를 따라 3분이면 된다(Gemini는 무료 사용량 있음, Claude는 사용한 만큼 요금).
// Claude 키(sk-ant-)를 넣으면 요청은 Gemini 형식으로 만든 뒤 보내기 직전에 Claude 형식으로 바꾼다(R.claudeFromGemini / R.claudeToGemini).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const AI_HOST = (typeof POLICY !== 'undefined' && POLICY.aiEndpoint) || 'https://generativelanguage.googleapis.com/v1beta';
  const CLAUDE_HOST = 'https://api.anthropic.com/v1';
  const aiSessKey = () => getPrefix() + 'aiSession';
  // 관리자가 AI 주소(POLICY.aiEndpoint)를 정했으면 그 주소만 쓴다. 이때는 Claude로 바로 나가지 않는다.
  const aiPolicyHost = () => typeof POLICY !== 'undefined' && !!POLICY.aiEndpoint;
  const aiKeyOk = k => R.isGeminiKey(k) || (R.isClaudeKey(k) && !aiPolicyHost());
  // 확장 저장소에 키를 두면 화면은 키를 모르므로 모델 이름(claude-…)으로 구분한다. Claude 키를 저장할 때는 모델을 늘 함께 저장한다.
  const aiIsClaude = c => !!c && (R.isClaudeKey(c.key) || R.isClaudeModel(c.model));
  // 확장 프로그램 브리지가 있고 기본 Gemini 엔드포인트를 쓰면 API 키와 호출을 Service Worker로 격리한다(MAIN world 노출 차단).
  const aiUseSw = () => !(typeof POLICY !== 'undefined' && POLICY.aiEndpoint) && typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-bwyfgw-ai') === '1';
  const AI_SW_EMPTY = () => ({synced: false, hasKey: false, model: '', sessionOnly: false, perOwner: false, legacy: false, lastError: ''});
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
    return m.ready ? `AI 연결됨${m.model ? ' · ' + m.model : ''}.` : (aiUseSw() && aiSwErrMsg()) || 'AI가 연결되어 있지 않아 정해진 문장 위주로 답합니다.';
  }
  function aiStatusPaint() { try { const el = typeof $ === 'function' ? $('[data-live="ai-line"]') : null; if (el) el.textContent = aiStatusLine(); } catch {} }
  // 확장 프로그램 판: bridge.js가 data-bwyfgw-ext에 적는다(v1.68.0부터). 다리는 있는데 판 표시가 없으면 그보다 옛 확장이다.
  // 화면(핵심 번들)은 스스로 최신이 되지만 압축해제로 설치한 확장 파일은 바뀌지 않으므로, 확장과 주고받는 방식이 바뀔 때만 아래 최소 판을 올린다.
  function extInfo() {
    const de = typeof document !== 'undefined' && document.documentElement;
    if (!de || de.getAttribute('data-bwyfgw-gcal') !== '1') return {present: false, version: '', outdated: false};
    const v = de.getAttribute('data-bwyfgw-ext') || '';
    return {present: true, version: v, outdated: !v || R.compareVersions(v, '1.68.0') < 0};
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
        aiSwState = {synced: true, hasKey: !!st.hasKey, model: st.model || '', sessionOnly: !!st.sessionOnly, perOwner: !!st.perOwner, legacy: !!st.legacy, lastError: ''};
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
    const pr = S.raw && S.raw.principal;
    const isExtPublic = !(typeof POLICY !== 'undefined' && POLICY.aiEndpoint);
    const awayList = [...sum.leave, ...sum.trip].map((x, i) => isExtPublic ? {...x, name: `직원${i + 1}`} : x);
    return R.buildAiContext({name: (pr && pr.name) || '', orgName: (pr && pr.compName) || '', deptName: (pr && pr.deptName) || '', mine, deadlines: S.a.deadlines || [], todayAway: awayList, ownProblems: sum.problems, leave: S.raw && S.raw.data && S.raw.data.leave});
  }
  const STATE_LABEL_OF = x => ({overdue: '기한 지남', urgent: '급함', todo: '할 일', check: '확인', confirm: '제출 확인', wait: '기다리는 중', verify: '확인'}[stateOf(x)] || stateOf(x));

  function openAi(settingsOnly = false) {
    if (gated('aiAssistant')) return;
    S.paletteOpen = true;
    S.aiSettingsOnly = !!settingsOnly;
    const c = aiCfg();
    if (!c.key) { aiSetup(); return; }
    const ctxHtml = `<details style="margin-top:10px"><summary class="muted" style="cursor:pointer">AI에게 보내는 내용 보기</summary><pre style="white-space:pre-wrap;font:inherit;font-size:12.5px;margin:6px 0 0">${esc(typeof R.chatSanitizeText === 'function' ? R.chatSanitizeText(aiContext(), 3500) : aiContext())}</pre><div class="muted" style="font-size:12px">업무 제목·상태·마감과 직원 휴가 구분만 보냅니다(연락처·계좌성 숫자는 가림 처리). 메일 본문은 대화에서 메일 정리·AI 답장 초안을 고를 때 그 한 통만 가려서 보내며, 계좌번호·비밀번호는 보내지 않습니다.</div></details>`;
    if (settingsOnly) {
      $('#overlay').innerHTML = aiShell(`<div id="aiSettingsBox"><h2 style="margin:0 0 4px;font-size:18px">AI 설정</h2><div class="muted">AI 연결됨 · 모델: <b>${esc(c.model || (aiIsClaude(c) ? R.CLAUDE_DEFAULT_MODEL : 'gemini-flash-latest'))}</b>${c.sessionOnly ? ' · 세션 전용' : ''}${c.viaSw ? ' · 확장 보안 저장소 격리' : ''}</div>${cuBodyModeHtml()}${ctxHtml}<div class="acts"><button class="btn sm ghost" data-act="aiSetup">키 바꾸기</button><button class="btn sm ghost danger" data-act="aiForget">키 지우기</button><button class="btn sm ghost" data-act="aiClose">닫기</button></div></div>`, 'AI 설정');
      return;
    }
    $('#overlay').innerHTML = aiShell(`
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px"><div class="cmd-logo">${ic('doc')}</div><div><h2 style="margin:0;font-size:18px">AI 도우미</h2><div class="muted">내 업무 요약을 보고 답합니다(실행 없이 제안만). 일정·예약·근태·예산 조회와 신청 준비는 홈의 ‘GW 비서에게 묻기’에서 바로 할 수 있습니다.</div></div></div>
      <div class="acts" style="margin-top:0">
        <button class="btn" data-act="aiAsk" data-q="오늘 무엇부터 처리해야 하는지 우선순위를 정하고 이유를 한 줄씩 설명해 주세요.">오늘 우선순위 정리</button>
        <button class="btn" data-act="aiAsk" data-q="마감이 가까운 일과 놓치기 쉬운 일을 짚어 주세요.">마감·놓친 일 점검</button>
        <button class="btn" data-act="aiAsk" data-q="오늘 업무를 아침 브리핑처럼 5줄 이내로 요약해 주세요.">아침 브리핑</button>
        <button class="btn" data-act="aiAsk" data-q="오늘 직원 부재와 내 일정을 고려해 협조 요청이 필요한 일이 있는지 알려 주세요.">협조·부재 확인</button>
      </div>
      <div style="display:flex;gap:8px;margin-top:12px"><input id="aiQ" class="inp" style="flex:1;height:40px" placeholder="무엇이든 물어보세요 (Enter로 보내기 · 앞 대화를 이어서 답합니다)" aria-label="AI에게 질문"><button class="btn primary" data-act="aiAsk">물어보기</button></div>
      <div id="aiOut" class="box" style="margin-top:14px;min-height:80px;line-height:1.8"><span class="muted">질문을 고르거나 입력하세요.</span></div>
      ${ctxHtml}
      ${cuBodyModeHtml()}
      <div class="acts"><button class="btn sm ghost" data-act="aiSetup">키 바꾸기</button><button class="btn sm ghost danger" data-act="aiForget">키 지우기</button></div>`);
  }

  function aiSetup(msg = '') {
    S.paletteOpen = true;
    $('#overlay').innerHTML = aiShell(`
      <h2 style="margin:0 0 4px;font-size:18px">AI 도우미 연결 (처음 한 번, 약 3분)</h2>
      <div class="muted" style="margin-bottom:12px">Google의 Gemini(무료 사용량 있음) 또는 Anthropic의 Claude(사용한 만큼 요금)를 쓸 수 있습니다. 어느 쪽이든 민감한 내부 본문은 보내지 않도록 가림 처리됩니다. 개인 구글 계정 무료 등급은 서비스 개선에 활용될 수 있습니다.</div>
      <div style="font-weight:600;margin-bottom:2px">Gemini 키 만들기</div>
      <ol style="line-height:2;padding-left:20px;margin:0 0 10px">
        <li>아래 버튼을 눌러 구글 AI 스튜디오를 엽니다. 구글 로그인이 되어 있어야 합니다.<br><a class="btn primary" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">${ic('ext')}API 키 발급 페이지 열기</a></li>
        <li>화면의 <b>“API 키 만들기(Create API key)”</b> 버튼을 누릅니다. 프로젝트를 고르라고 하면 <b>“새 프로젝트에서 API 키 만들기”</b>를 선택합니다.</li>
        <li>만들어진 키(<b>AIza</b> 또는 <b>AQ.</b>로 시작하는 긴 글자) 옆의 <b>복사</b> 아이콘을 누릅니다.</li>
        <li>여기에 붙여넣고 <b>연결 시험</b>을 누릅니다.</li>
      </ol>
      ${aiPolicyHost() ? '' : `<details style="margin:0 0 10px"><summary style="cursor:pointer;font-weight:600">Claude 키를 쓰려면</summary><ol style="line-height:2;padding-left:20px;margin:6px 0 0">
        <li>Anthropic 콘솔에 로그인하고 결제 수단을 등록합니다.<br><a class="btn" href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">${ic('ext')}Claude 키 발급 페이지 열기</a></li>
        <li><b>“Create Key”</b>를 눌러 키를 만들고, <b>sk-ant-</b>로 시작하는 키를 복사합니다.</li>
        <li>아래 칸에 붙여넣고 <b>연결 시험</b>을 누릅니다. 모델은 ${esc(R.CLAUDE_DEFAULT_MODEL)}을 씁니다.</li>
      </ol></details>`}
      <div style="display:flex;gap:8px"><input id="aiKey" class="inp" style="flex:1;height:40px" type="password" placeholder="${aiPolicyHost() ? 'AIza 또는 AQ. 로 시작하는 키 붙여넣기' : 'Gemini(AIza·AQ.) 또는 Claude(sk-ant-) 키 붙여넣기'}" autocomplete="off" aria-label="AI API 키"><button class="btn primary" data-act="aiSaveKey">연결 시험</button></div>
      <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px;color:var(--fg)"><input type="checkbox" id="aiSessionOnly"> 공용 PC 보호: 브라우저를 닫으면 키 자동 삭제 (세션 전용)</label>
      ${msg ? `<div class="box warn" style="margin-top:10px">${esc(msg)}</div>` : ''}
      <div class="muted" style="font-size:12px;margin-top:10px">기본 설정은 이 PC의 브라우저에만 저장되며, 위 체크를 켜면 이번 세션에만 임시 보관됩니다. 키가 새어 나갔다고 느끼면 즉시 폐기하고 새로 만드세요.</div>`);
  }

  // path가 'claude/'로 시작하면 Anthropic으로 보낸다(예: 'claude/messages'). opts.signal로 중단, opts.timeoutMs로 시간 제한.
  async function aiRequest(path, body, key, opts = {}) {
    const claude = /^claude\//.test(path);
    if (claude && aiPolicyHost()) { const err = new Error('관리자가 정한 AI 주소만 쓸 수 있어 Claude로 보내지 않았습니다'); err.status = 403; throw err; }
    if (typeof aiUseSw === 'function' && aiUseSw()) {
      const res = await aiSwCall({op: 'request', path, body: body || undefined, key: key && key !== '__SW__' ? key : undefined}, {signal: opts.signal, timeoutMs: opts.timeoutMs});
      if (res && res.aborted) throw Object.assign(new Error('abort'), {name: 'AbortError', aborted: true});
      if (!res || !res.ok) {
        // 옛 확장은 Claude 주소와 키를 모른다.
        const old = claude && res && /^(bad-path|bad-key)$/.test(res.error || '');
        const err = new Error(old ? '확장 프로그램이 Claude를 지원하지 않는 예전 판입니다. 최신 확장 파일로 바꾸고 확장 페이지에서 새로고침하세요.' : (res && res.error) || 'AI 요청 실패');
        err.status = old ? 0 : (res && res.status) || 0; err.details = res && res.details; err.extOld = old; throw err;
      }
      return res.data || {};
    }
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), opts.timeoutMs || 30000);
    const onStop = () => ctl.abort();
    if (opts.signal) { if (opts.signal.aborted) ctl.abort(); else opts.signal.addEventListener('abort', onStop, {once: true}); }
    try {
      const url = claude ? `${CLAUDE_HOST}/${path.slice(7)}` : `${AI_HOST}/${path}`;
      const headers = claude ? {'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true'} : {'x-goog-api-key': key};
      const r = await fetch(url, {method: body ? 'POST' : 'GET', headers: {...headers, ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal});
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const m = (j.error && j.error.message) || ('HTTP ' + r.status); const err = new Error(m); err.status = r.status; throw err; }
      return j;
    } finally { clearTimeout(tm); if (opts.signal) opts.signal.removeEventListener('abort', onStop); }
  }
  // Gemini 형식 본문으로 한 번 답을 받는다. Claude면 오가는 형식을 바꾼다. 답은 늘 Gemini 모양이다.
  async function aiGenerate(c, model, body, opts = {}) {
    if (aiIsClaude(c)) return R.claudeToGemini(await aiRequest('claude/messages', R.claudeFromGemini(body, model), c.key, opts));
    return aiRequest(`models/${model}:generateContent`, body, c.key, opts);
  }
  async function aiSaveKey() {
    const key = (($('#aiKey') || {}).value || '').trim();
    const sessionOnly = !!($('#aiSessionOnly') && $('#aiSessionOnly').checked);
    if (R.isClaudeKey(key) && aiPolicyHost()) { aiSetup('관리자가 정한 AI 주소를 쓰고 있어 Claude 키는 쓸 수 없습니다. Gemini 키를 넣어 주세요.'); return; }
    if (!aiKeyOk(key)) { aiSetup('키 형식이 맞지 않습니다. AIza·AQ.(Gemini) 또는 sk-ant-(Claude)로 시작하는 긴 글자를 그대로 붙여넣으세요(앞뒤 공백, 줄바꿈 없이).'); return; }
    const claude = R.isClaudeKey(key);
    $('#overlay').innerHTML = aiShell('<div class="muted"><span class="spin"></span> 연결을 시험하고 있습니다…</div>');
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0, live = () => typeof overlayLive !== 'function' || overlayLive(mark);
    try {
      let pick = '';
      if (claude) {
        // Claude는 정해 둔 모델 하나로 짧게 시험한다(요금이 아주 조금 든다).
        const tj = R.claudeToGemini(await aiRequest('claude/messages', {model: R.CLAUDE_DEFAULT_MODEL, max_tokens: 16, messages: [{role: 'user', content: '연결 시험입니다. "연결됨" 세 글자만 답하세요.'}]}, key));
        if (tj.error) throw new Error(tj.error.message);
        pick = R.CLAUDE_DEFAULT_MODEL;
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
      if (typeof aiUseSw === 'function' && aiUseSw()) {
        const sv = await aiSwCall({op: 'save', key, model: pick, sessionOnly});
        if (!sv || !sv.ok) throw new Error((sv && sv.error) || '확장 저장소에 키를 저장하지 못했습니다');
        aiSwState = {...aiSwState, synced: true, hasKey: true, model: pick, sessionOnly, legacy: false};
        store.del('ai'); try { sessionStorage.removeItem(aiSessKey()); } catch {}
        store.del('chatModels'); store.del('chatCool');
      } else if (sessionOnly) { store.del('ai'); try { sessionStorage.setItem(aiSessKey(), JSON.stringify({key, model: pick, sessionOnly: true})); } catch {} }
      else { try { sessionStorage.removeItem(aiSessKey()); } catch {} store.set('ai', {key, model: pick}); }
      store.del('chatModels'); store.del('chatCool'); // 다른 회사 모델 목록·쉬는 시간이 남지 않게
      toast(`AI 도우미가 연결되었습니다 (${pick}${sessionOnly ? ' · 세션 전용' : ''})`);
      if (live()) closeOverlay();
      if (typeof chatRefresh === 'function') chatRefresh();
    } catch (e) {
      logError('aiSaveKey', e.message);
      const msg = e.extOld ? e.message : e.status === 400 || e.status === 401 || e.status === 403 ? '키가 거절되었습니다. 키를 다시 복사해 붙여넣거나 새 키를 만들어 보세요. (' + e.message.slice(0, 80) + ')' : '연결하지 못했습니다: ' + e.message.slice(0, 120);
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
      const j = await aiGenerate(c, c.model || (aiIsClaude(c) ? R.CLAUDE_DEFAULT_MODEL : 'gemini-flash-latest'), {systemInstruction: {parts: [{text: R.AI_SYSTEM}]}, contents: [...(S.aiHist || []).slice(-4).flatMap(h => [{role: 'user', parts: [{text: R.chatSanitizeText(h.q, 400)}]}, {role: 'model', parts: [{text: R.chatSanitizeText(h.a, 1500)}]}]), {role: 'user', parts: [{text: `[내 업무 요약]\n${ctxSafe}\n\n[질문]\n${qSafe}`}]}], generationConfig: {temperature: 0.3, maxOutputTokens: 2048}});
      const text = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map(p => p.text || '').join('').trim();
      if (!text) throw new Error('답변이 비어 있습니다(안전 필터 또는 사용량 제한일 수 있습니다)');
      S.aiHist = [...(S.aiHist || []), {q, a: text.slice(0, 1500)}].slice(-4); const qi = $('#aiQ'); if (qi) qi.value = '';
      if ($('#aiOut')) $('#aiOut').innerHTML = `<div class="muted" style="font-size:12px;margin-bottom:6px">질문: ${esc(q.slice(0, 80))}</div>` + aiRich(text) + '<div class="muted" style="font-size:12px;margin-top:8px">AI 답변은 참고용입니다. 마감·금액은 원문으로 확인하세요.</div>';
      logActionRecord({command: 'AI 질문: ' + q.slice(0, 60), type: 'AI', target: '', summary: 'AI 도우미 답변을 받았습니다(실행 없음).', steps: [], verified: true});
    } catch (e) {
      logError('aiAsk', e.message);
      if (/no longer available|not found/i.test(e.message) && !aiIsClaude(c)) {
        if (typeof aiUseSw === 'function' && aiUseSw()) { aiSwState.model = ''; aiSwCall({op: 'setModel', model: ''}).catch(() => {}); }
        else if (c.sessionOnly) { try { sessionStorage.setItem(aiSessKey(), JSON.stringify({key: c.key, model: '', sessionOnly: true})); } catch {} }
        else store.set('ai', {key: c.key, model: ''});
      }
      const msg = e.extOld ? e.message : e.status === 429 ? '사용량 한도에 잠시 닿았습니다. 1분 뒤 다시 시도하세요.' : (e.status === 400 && !aiIsClaude(c)) || e.status === 401 || e.status === 403 ? '키가 거절되었습니다. "키 바꾸기"로 다시 연결하세요.' : e.name === 'AbortError' ? '응답이 늦습니다. 잠시 뒤 다시 시도하세요.' : '답을 받지 못했습니다: ' + e.message.slice(0, 120);
      if ($('#aiOut')) $('#aiOut').innerHTML = `<span style="color:var(--hi)">${esc(msg)}</span>`;
    }
  }
  async function aiForget() { const ok = typeof askConfirm === 'function' ? await askConfirm('API 키 지우기', '저장된 API 키를 지울까요?', '지우기', true) : confirm('저장된 API 키를 지울까요?'); if (ok) { if (typeof aiUseSw === 'function' && aiUseSw()) { await aiSwCall({op: 'clear'}).catch(() => {}); aiSwState = {...aiSwState, synced: true, hasKey: false, model: '', sessionOnly: false}; } store.del('ai'); try { sessionStorage.removeItem(aiSessKey()); } catch {} toast('키를 지웠습니다.'); aiSetup(); } }
  function aiClose() { closeOverlay(); }
