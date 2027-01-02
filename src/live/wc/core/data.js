// GW 비서 · data
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- data ----------
  // v1.78.1: 자동(조용한) 새로고침 동안에는 머리줄 로딩 띠를 돌리지 않는다(core/motion.js가 본다). 직접 누른 새로고침만 보인다.
  let refreshQuiet = false;
  const approvalRefresh = {};
  /** 다른 탭이 읽어 건넨 자료를 이 탭에 넣는다. shared.prev: 읽은 탭이 새 항목을 가린 기준(저장된 기준은 그 탭이 이미 옮겼다). 작업 중이면 스스로 읽었을 때와 똑같이 화면을 미룬다. */
  function applyFresh(raw, {silent, shared}) {
    const deferRender = isUserBusy();
    ingest(raw, {silent, shared, deferBudgetInvalidation: deferRender || (!!S.open && S.view === 'budget' && S.budget?.mode === 'detail')}); S.error = '';
    if (deferRender) { S.pendingRefresh = true; renderHead(); renderBand(); renderNav(); } else { render(); renderHead(); }
  }
  async function refresh({silent = false, announce = false} = {}) {
    // 새 탭은 대개 1~2초 안에 준비되므로 처음 4초는 0.5초마다 본다(전에는 처음부터 2.5초를 쉬어 첫 자료가 그만큼 늦었다). 이 확인은 서버에 요청을 보내지 않는다.
    const notReadyWait = n => (n <= 8 ? 500 : Math.min(2500 * (n - 8), 8000));
    if (S.loading) { if (announce) toast('이미 읽는 중입니다…'); return; }
    S.loading = true; S.error = ''; refreshQuiet = !!silent;
    // 새 탭에서는 그룹웨어가 로그인 정보를 늦게 적어 비서가 'default'(빈 설정)로 켜진다. 그 설정으로 읽으면 관심 사업이 빠지므로
    // 로그인 정보가 생겼으면 읽기 전에 그 사용자의 저장소로 바꾼다. 다른 계정으로 바뀐 경우는 아래 ingest 가 그대로 처리한다.
    const liveKey = getUserKey();
    if (S.userKey === 'default' && liveKey !== 'default' && typeof switchUserStorage === 'function') switchUserStorage(liveKey);
    const refreshOwner = liveKey, refreshAt = Date.now();
    let deferRender = false, discarded = false;
    if (!silent) renderHead();
    try {
      const raw = await GW.collect({budget: S.settings.budget, mailCount: S.settings.mailCount, days: S.settings.days});
      try { if (typeof R.perfEntry === 'function' && typeof usagePerfOk === 'function' && usagePerfOk(refreshAt)) store.set('perf', R.perfAdd(store.get('perf', []), R.perfEntry(raw))); } catch {}
      const returnedOwner = raw?.principal && String(raw.principal.empSeq || raw.principal.loginId || '').replace(/[^0-9A-Za-z_-]/g, '');
      if (getUserKey() !== refreshOwner || (returnedOwner && refreshOwner !== 'default' && returnedOwner !== refreshOwner)) {
        S.error = '계정이 변경되어 이전 조회 결과를 폐기했습니다. 다시 새로고침해 주세요.';
        discardOldAccount(); discarded = true;
      }
      else {
        const sameAccount = !S.userKey || (returnedOwner || refreshOwner) === S.userKey;
        deferRender = silent && sameAccount && isUserBusy();
        // 보고 있는 사업 상세와 결의 내역은 화면을 떠날 때 갱신한다.
        const prev = ingest(raw, {silent: silent && sameAccount, deferBudgetInvalidation: deferRender || (silent && !!S.open && S.view === 'budget' && S.budget?.mode === 'detail')});
        if (typeof liveSend === 'function') liveSend(raw, prev); // 같은 계정의 다른 탭도 같은 자료를 보게 한다
        loadForms();
      }
      S.notLoadedTries = 0; S.notLoadedLogged = false;
      // 로그인 전이라 기다린 기록은 읽기에 성공하면 해결된 것이다. 설정에 '오류 1건'으로 남지 않게 지운다.
      const loginWait = x => !!x && (x.where === '로그인 대기' || (x.where === '자료 읽기' && /아직 로드되지 않았습니다/.test(x.msg || ''))); // 뒤쪽은 예전 판이 남긴 기록
      const errs = errorList();
      if (errs.some(loginWait)) { S.errors = errs.filter(x => !loginWait(x)); store.set('errors', S.errors); }
      if (S.bootErr && !discarded && currentKey !== 'default') { logError('시작', S.bootErr); S.bootErr = ''; } // 로그인한 사람을 안 뒤에 적어야 그 사람의 기록에 남는다
      // 첫 로그인처럼 화면이 늦게 떠서 처음 읽기가 비었던 영역은, 자료 읽기가 성공한 바로 이때 다시 읽는다(직접 누르지 않아도 되게).
      if (!discarded && typeof todoAfterRefresh === 'function') todoAfterRefresh();
    } catch (e) {
      S.error = e && e.message || String(e);
      const live = getUserKey();
      if (live !== refreshOwner || (S.userKey && live !== S.userKey)) { discardOldAccount(); discarded = true; }
      // 그룹웨어 화면이 아직 다 뜨지 않았거나(APP_NOT_LOADED) 로그인 정보를 아직 적지 않았을 때(NOT_LOGGED_IN, 새 탭 직후)는
      // 오류로 남기지 않고 잠시 뒤 조용히 다시 읽는다(최대 20번, 약 1분 반; 로그인 직후 화면이 늦게 뜨는 PC가 있다). 처음에 로그인 정보가 없었으면('default') 그 사이 생긴 사용자로 다시 읽는다.
      const waiting = !!(e && (e.code === 'APP_NOT_LOADED' || e.code === 'NOT_LOGGED_IN'));
      if (waiting && (S.notLoadedTries || 0) < 20) {
        S.notLoadedTries = (S.notLoadedTries || 0) + 1;
        S.error = '그룹웨어 화면이 열리기를 기다리는 중입니다. 잠시 뒤 다시 조회합니다.';
        setTimeout(() => { const k = getUserKey(); if (k === refreshOwner || refreshOwner === 'default') refresh({silent: true}); }, notReadyWait(S.notLoadedTries));
      } else if (!(waiting && S.notLoadedLogged)) {
        // 로그인이 풀려 화면이 안 뜨는 동안 자동 새로고침마다 같은 오류가 쌓이지 않게, 다시 읽기에 성공할 때까지 한 번만 남긴다.
        if (waiting) S.notLoadedLogged = true;
        logError(waiting ? '로그인 대기' : '자료 읽기', S.error);
        if (typeof hookFailed === 'function') hookFailed('error');
      }
    }
    finally { S.loading = false; refreshQuiet = false; }
    if (typeof startData === 'function') startData(deferRender); // 첫 자료가 보인 때(core/usage.js)
    if (discarded) { render(); renderHead(); return; }
    if (announce) {
      const bad = S.raw && S.raw.status ? Object.entries(S.raw.status).filter(([, s]) => s && s.error).map(([k]) => k) : [];
      toast(S.error ? '새로 고치지 못했습니다: ' + S.error : `최신 자료로 새로 고쳤습니다 · 내 할 일 ${mineVisible().length}건${bad.length ? ` · 조회하지 못한 영역: ${bad.join(', ')}` : ''}`);
    }
    if (deferRender) { S.pendingRefresh = true; renderHead(); renderBand(); renderNav(); return; }
    render(); renderHead();
  }
  // 자주 쓰는 결재 양식(팔레트의 "새 기안: 양식")을 하루 한 번 읽는다.
  let formsRetry = null;
  function loadForms() {
    if (S.forms && S.forms.list && Date.now() - (S.forms.at || 0) < 864e5) return;
    if (typeof GW.frequentForms !== 'function') return;
    const owner = currentKey;
    if (formsRetry?.owner === owner && Date.now() < formsRetry.at) return;
    const retry = formsRetry = {owner, at: Infinity};
    return GW.frequentForms().then(l => {
      if (owner !== currentKey || retry !== formsRetry) { retry.at = 0; return; }
      const list = Array.isArray(l) ? l : l?.list;
      if (!Array.isArray(list)) return;
      if (l.partial || list.partial) {
        if (!S.forms?.list && list.length) S.forms = {list, partial: true};
        return;
      }
      S.forms = {list, at: Date.now()};
      if (!store.set('forms', S.forms)) S.storageError = true;
      retry.at = 0;
    }).catch(() => {}).finally(() => { if (retry.at) retry.at = Date.now() + 600_000; });
  }
  // 새로고침·페이지 이동 때 진행 중이던 요청이 끊기는 것은 오류가 아니다. 떠나는 중에 나온 '연결 끊김' 메시지는 기록하지 않는다(설정의 '확인이 필요합니다'가 거짓으로 뜨지 않게).
  let leavingAt = 0;
  const bootListeners = typeof AbortController === 'function' ? new AbortController() : null;
  function bootListenerOptions(capture = false) { return {capture, signal: bootListeners?.signal}; }
  function stopBootListeners() { bootListeners?.abort(); }
  if (typeof window === 'object' && window && typeof window.addEventListener === 'function') { const leave = () => { leavingAt = Date.now(); }; window.addEventListener('beforeunload', leave, bootListenerOptions()); window.addEventListener('pagehide', leave, bootListenerOptions()); }
  const leaveNoise = msg => leavingAt > 0 && Date.now() - leavingAt < 3000 && /Failed to fetch|NetworkError|Load failed|aborted|Failed to execute 'fetch'/i.test(String(msg));
  // 다른 탭이 적은 기록을 덮지 않게 보관된 것에 이어 적는다. 1분 안에 되풀이된 같은 오류는 한 줄에 횟수(n)만 센다(30칸을 혼자 채우지 않게).
  // 보관된 오류 목록. 아직 보관할 수 없을 때(로그인 전·저장 막힘)는 이 화면이 들고 있는 것을 쓴다.
  const errorList = () => (currentKey === 'default' || S.storageError ? S.errors : store.get('errors', [])) || [];
  function logError(where, msg) { if (leaveNoise(msg)) return; const l = [...errorList()], e = {at: Date.now(), where, msg: String(msg).slice(0, 300)}, p = l[l.length - 1]; if (p && p.where === where && p.msg === e.msg && e.at - p.at < 60000) { e.n = (p.n || 1) + 1; l.pop(); } S.errors = [...l, e].slice(-30); store.set('errors', S.errors); }
  // 화면을 열 때 따로 읽는 자료(카드·세금계산서·자원·ToDo·원장)의 모양을 검사하고 결과를 진단에 남긴다. 검사 함수가 없으면 문제없음으로 본다.
  function contractNote(kind, payload) {
    const ck = typeof R.contractCheckOnDemand === 'function' ? R.contractCheckOnDemand(kind, payload) : {ok: true, issues: []};
    const prev = S.contractOd && S.contractOd[kind], sig = ck.ok ? '' : ck.issues.map(i => i.where + '/' + (i.field || i.kind)).join('|');
    S.contractOd = {...(S.contractOd || {}), [kind]: {ok: ck.ok, at: Date.now(), sig, issues: ck.issues.slice(0, 3).map(i => ({where: i.where, detail: i.detail}))}};
    if (sig && (!prev || prev.sig !== sig)) logError('자료 모양', ck.issues.slice(0, 3).map(i => `${i.area} ${i.field || i.kind}: ${i.detail}`).join(' / '));
    return ck;
  }
  function resetApproval() {
    S.apMore = {}; S.apPages = {}; S.apBusy = {}; S.apFail = {}; S.apQ = {}; S.apSrch = {}; S.apF = {}; S.apFD = {}; S.apFOpen = false;
  }
  function discardOldAccount() {
    if (typeof progEnd === 'function') progEnd();
    if (typeof clearUserViews === 'function') clearUserViews();
    else { S.raw = null; S.a = null; resetApproval(); S.ovSub = null; S.apEpoch++; }
  }
  function renderApprovalRefresh(tab) {
    if (!S.open || S.view !== 'approval' || S.apTab !== tab || S.pendingRefresh) return;
    if (isUserBusy()) { S.pendingRefresh = true; renderBand(); }
    else render();
  }
  function ingest(raw, options = {}) {
    const previousApproval = S.a?.approval?.lists;
    let preserveApproval = options.silent;
    if (raw && raw.principal && (raw.principal.empSeq || raw.principal.loginId)) {
      const pKey = String(raw.principal.empSeq || raw.principal.loginId).replace(/[^0-9A-Za-z_-]/g, '');
      const switched = switchUserStorage(pKey);
      if (typeof touchAccountMeta === 'function') touchAccountMeta(raw.principal.name);
      if (switched) {
        preserveApproval = false;
        // user switched, clear current view state
        S.sel = null; S.pane.url = ''; S.pane.expanded = false; S.multi.clear();
        NTF.seq++; NTF.items = null; NTF.at = ''; NTF.error = ''; NTF.loading = false; NTF.query = ''; NTF.search = ''; NTF.page = 1;
        PEOPLE.seq++; PEOPLE.orgSeq++; PEOPLE.items = null; PEOPLE.tree = null; PEOPLE.query = ''; PEOPLE.org = ''; PEOPLE.error = ''; PEOPLE.treeError = ''; PEOPLE.loading = false; PEOPLE.orgLoading = false;
      }
    }
    // A newly collected snapshot invalidates every independently loaded budget dataset.
    // During a silent refresh, keep the currently rendered ledger intact until the deferred
    // refresh is applied; otherwise its still-visible controls could dereference null.
    if (S.budget) {
      const keep = !!(options.silent && preserveApproval && !raw.sessionExpired);
      if (keep && options.deferBudgetInvalidation) S.budget.refreshInvalidationPending = S.budget.forceAll = true;
      else invalidateBudgetRefresh(keep);
    }
    syncLocal();
    if (!preserveApproval) resetApproval();
    S.ovSub = null; S.apEpoch++;
    const prev = store.get('state', null);
    const shape = R.contractCheck(raw), guard = typeof R.contractGuard === 'function' ? R.contractGuard(raw, shape) : {raw, stopped: []};
    raw = guard.raw; // 어긋난 영역만 '읽지 못함'으로 바꾼 자료로 계산한다
    const usablePrev = options.shared ? options.shared.prev : prev && prev.at && Date.parse(prev.at) < Date.parse(raw.collectedAt) ? prev : null;
    const a = R.analyze(raw, usablePrev, new Date(), {roles: S.settings.roles, otMarks: S.settings.whMarks});
    // 그룹웨어 응답 모양이 바뀐 흔적(조회는 성공인데 제목·날짜가 빈 줄)을 찾는다. 같은 내용은 한 번만 오류 기록에 남긴다.
    { const prevSig = S.contract && !S.contract.ok ? S.contract.issues.map(i => i.area + '/' + i.where + '/' + (i.field || i.kind)).join('|') : '';
      S.contract = {...shape, stopped: guard.stopped};
      const sig = S.contract.ok ? '' : S.contract.issues.map(i => i.area + '/' + i.where + '/' + (i.field || i.kind)).join('|');
      if (sig && sig !== prevSig) logError('자료 모양', S.contract.issues.slice(0, 5).map(i => `${i.area} ${i.field || i.kind}: ${i.detail}`).join(' / ')); }
    applyUrgentWords(a);
    const fresh = a.actions.filter(x => x.isNew);
    for (const x of fresh) { S.newKeys.add(x.key); if (!options.shared) S.activity.push({at: Date.now(), key: x.key, title: x.title, kind: x.kind, area: x.area, priority: x.priority}); }
    if (!raw.sessionExpired && !options.shared) { if (!store.set('state', R.nextState(raw, usablePrev))) S.storageError = true; }
    // Clean local marks only for areas that were read successfully this time.
    const okAreas = new Set(a.status.filter(s => s.ok && !guard.stopped.includes(s.name) && !(s.name === 'approval' && Object.values(raw.data?.approval?.lists || {}).some(l => l?.error))).map(s => s.name)); // 일부만 멈춘 영역도 표시를 지우지 않는다
    const areaOf = k => k.startsWith('doc:') ? 'approval' : k.startsWith('mail:') ? 'mail' : k.startsWith('notice:') ? 'notice' : k.startsWith('att:') ? 'attendance' : k.startsWith('leave:') ? 'leave' : '';
    const live = new Set(a.actions.map(x => x.key));
    for (const k of Object.keys(S.snooze)) if (S.snooze[k] < Date.now() || (okAreas.has(areaOf(k)) && !live.has(k))) delete S.snooze[k];
    for (const k of Object.keys(S.hidden)) if (okAreas.has(areaOf(k)) && !live.has(k)) delete S.hidden[k];
    for (const k of Object.keys(S.plan)) if (k.startsWith('todo:') ? !S.todos.some(t => `todo:${t.id}` === k) : (okAreas.has(areaOf(k)) && !live.has(k))) delete S.plan[k];
    const d = today();
    const h = S.history.find(x => x.date === d);
    const entry = {date: d, total: a.actions.length, high: a.summary.high, approval: a.summary.approvalAction, mail: a.summary.mailUnread};
    if (h) Object.assign(h, entry); else S.history.push(entry);
    S.raw = raw; S.a = a; S.lastRefresh = new Date(); S.pendingRefresh = false;
    if (preserveApproval && typeof approvalRefresh.reconcile === 'function') approvalRefresh.reconcile(previousApproval);
    if (raw.sessionExpired) S.error = 'SESSION';
    saveLocal();
    if (!options.shared) { // 알림과 이벤트는 읽은 탭이 한 번만 낸다
      if (typeof hookIngest === 'function') hookIngest(raw, a, fresh);
      notifyNew(fresh.filter(x => x.priority === 'high'));
    }
    return usablePrev; // 다른 탭이 같은 기준으로 새 항목을 가리게 건넨다
  }
  function budgetWithinRefreshWindow(at) { const age = Date.now() - new Date(at).getTime(); return age >= 0 && age < 600000; }
  function invalidateBudgetRefresh(keep = false) {
    const b = S.budget;
    if (!b) return;
    b.refreshInvalidationPending = false;
    if (typeof budgetPlanForget === 'function') budgetPlanForget(keep);
    // 결의 내역을 보던 중이면 새 자료로 같은 과목·달·찾던 말을 다시 연다
    if (S.view === 'budget' && b.mode === 'detail' && b.budgetTab === 'ledger' && b.ledger && !b.pendingLedger) { b.pendingLedger = b.ledger.bgtCd; b.keep = {l: b.ledger.bgtCd, r: '', month: b.month || '', ledgerQuery: b.ledgerQuery || '', ledgerPage: b.ledgerPage || 1}; }
    b.generation = (b.generation || 0) + 1; b.seq++; b.mreq = (b.mreq || 0) + 1; b.allReq = (b.allReq || 0) + 1;
    b.full = null; b.table = null; b.ledger = null; b.monthly = null;
    if (!keep || !budgetWithinRefreshWindow(b.all?.at || b.allAsOf)) { b.all = null; b.allRecs = null; b.allAsOf = ''; }
    b.busy = false; b.monthlyBusy = false; b.allBusy = false; b.allErr = ''; b.forceAll = true;
  }
  function applyDeferredBudgetInvalidation() {
    if (S.budget && S.budget.refreshInvalidationPending) invalidateBudgetRefresh(true);
  }
  // ----- 내 일 / 참고 구분 (user rules on top of the analyzer's defaults) -----
  const RULE_KIND = {myReceipt: '내 접수 대기', deptWaiting: '부서 접수 대기', distWaiting: '배부 대기', sendWaiting: '발송 대기', viewing: '열람문서', notice: '공지', mailShared: '받은 자료 메일', mailUnread: '미확인 메일', mailReply: '답장 확인 메일', mailAsk: '답장 기록이 없는 요청 메일', leave: '휴가 안내'};
  function senderOf(x) {
    if (x.type === 'mail') { const m = findMail(x.ref.box, x.ref.uid); return m ? m.from : ''; }
    if (x.type === 'doc') { const d = findDoc(x.ref.kind, x.ref.docId); return d ? (d.sendOrg || d.sender || d.drafter || '') : ''; }
    if (x.type === 'notice') return (x.detail || '').split(' ')[0] || '';
    return '';
  }
  const rel = () => { const r = S.settings.rel = S.settings.rel || {}; r.mute = r.mute || []; r.mine = r.mine || []; return r; };
  const ruleMatch = (r, x) => r.t === 'key' ? x.key === r.v : r.t === 'kind' ? x.base === r.v : r.t === 'sender' ? senderOf(x) === r.v : false;
  function applyRelevance(a) {
    const r = rel();
    a.muted = a.actions.filter(x => r.mute.some(q => ruleMatch(q, x)));
    a.actions = a.actions.filter(x => !a.muted.includes(x));
    for (const x of a.actions) if (x.scope === 'ref' && r.mine.some(q => ruleMatch(q, x))) { x.scope = 'mine'; x.refReason = ''; x.state = x.deadline && x.deadline.dday <= 1 ? 'urgent' : 'todo'; x.priority = x.state === 'urgent' ? 'high' : 'medium'; x.why = [...(x.why || []), '내 일로 지정']; }
    sortActions(a);
  }
  function reanalyze() { const a = R.analyze(S.raw, store.get('state', null), new Date(), {roles: S.settings.roles, otMarks: S.settings.whMarks}); applyUrgentWords(a); S.a = a; }
  function addRule(list, t, v, label) {
    const r = rel();
    pushUndo('관련성 규칙');
    r[list] = r[list].filter(q => !(q.t === t && q.v === v));
    r[list].push({t, v, label, at: Date.now()});
    saveLocal(); if (S.raw) reanalyze(); closeOverlay(); render();
  }
  function applyUrgentWords(a) {
    applyRelevance(a);
    const words = (S.settings.urgentWords || []).filter(Boolean);
    if (!words.length) return;
    const re = new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
    for (const x of a.actions) if (re.test(x.title)) { x.score += 30; x.why = [...(x.why || []), '내 긴급 키워드']; if (x.scope !== 'ref' && ['todo', 'check'].includes(x.state) && x.base !== 'mailAsk') { x.state = 'urgent'; x.priority = 'high'; } }
    sortActions(a);
  }
  const ST_RANK = {overdue: 0, urgent: 1, todo: 2, check: 3, confirm: 4, wait: 5, info: 6};
  function sortActions(a) { a.actions.sort((p, q) => (ST_RANK[p.state] ?? 2) - (ST_RANK[q.state] ?? 2) || q.score - p.score); }
  function notifyNew(items) {
    if (!items.length) return;
    toast(`새 긴급 항목 ${items.length}건: ${items[0].title.slice(0, 40)}`);
    if (S.settings.notify && notifyOk('urgent') && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('GW 비서 · 새 긴급 항목 ' + items.length + '건', {body: items.slice(0, 3).map(x => `[${x.kind}] ${x.title}`).join('\n'), tag: 'bwyfgw-wc'}); } catch {}
    }
  }
  // 배부·접수 이력: 진행 중 요청은 하나만, 실패하면 1분 동안 자동 재시도하지 않는다(무한 재조회·재렌더링 방지).
  let routingP = null, routingFailAt = 0;
  // 처음이거나 그 탭의 근거(배부·접수)를 읽지 못했으면 다시 읽어야 한다.
  const routingNeeds = tab => !S.routing || !!S.routing.failed?.includes(tab === 'distWaiting' ? 'dist' : 'dept');
  const routingBusy = () => !!routingP;
  const routingFailedRecently = () => routingFailAt && Date.now() - routingFailAt < 60_000;
  async function loadRouting(force = false) {
    const fresh = S.routing?.fetchedAt && !S.routing.failed?.length && Date.now() - Date.parse(S.routing.fetchedAt) < 12 * 3600_000;
    if (fresh && !force) return S.routing;
    if (routingP) return routingP;
    if (!force && routingFailedRecently()) return S.routing;
    const owner = currentKey;
    routingP = (async () => {
      try {
        const rows = await GW.routingHistory({days: 180, size: 500});
        if (owner !== currentKey) return null;
        const slim = r => ({title: String(r.title || '').slice(0, 100), sendOrg: r.sendOrg || '', sendDept: r.sendDept || '', sendDeptCode: r.sendDeptCode || '', toDept: r.toDept || '', toEmp: r.toEmp || '', date: String(r.date || '').slice(0, 16)});
        const failed = rows.failed || [];
        const side = k => failed.includes(k) ? S.routing?.[k] || [] : (rows[k] || []).map(slim);
        S.routing = {from: rows.from, to: rows.to, fetchedAt: rows.fetchedAt, failed, capped: rows.capped || [], dist: side('dist'), dept: side('dept')};
        if (failed.length) { routingFailAt = Date.now(); return S.routing; }
        if (!store.set('routing', S.routing)) S.storageError = true;
        routingFailAt = 0;
      } catch (e) {
        if (owner !== currentKey) return null;
        routingFailAt = Date.now();
        if (S.routing) S.routing = {...S.routing, failed: ['dist', 'dept']};
        toast('배부·접수 이력을 조회하지 못했습니다: ' + e.message);
      }
      return S.routing;
    })();
    try { return await routingP; } finally { routingP = null; }
  }
  const previewCache = new Map(); // 계정 전환 코드에서 참조한다.
  const isUserBusy = () => {
    const ae = root.activeElement;
    if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName) && ae.id !== 'gsearch' && !(ae.id === 'chInput' && S.view === 'home')) return true; // 홈의 채팅 입력은 부분 갱신으로 지켜지므로 바쁜 것으로 보지 않는다
    return !!S.focus || S.paletteOpen;
  };

