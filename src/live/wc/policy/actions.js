// GW 비서 · 정책 동향(왼쪽 메뉴) 화면의 처리기 (v1.91, v1.95 다른 PC와 맞추기).
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // 주제 줄 펼치기·접기. 고르거나 찾아서 접히면 누르던 칩이 사라지므로 초점을 펼치기 단추로 옮긴다.
  const polPickFocus = () => setTimeout(() => root.getElementById('polPickBtn')?.focus({preventScroll: true}), 0);
  const polPickClose = p => { const was = !!p.pickOpen; p.pickOpen = false; return () => { if (was) polPickFocus(); }; };
  // 주제가 바뀌면 앞 주제에서 걸어 둔 낱말·거르기와 나이 무리를 푼다(남아 있으면 있는 자료도 0건으로 보인다).
  const polTopicReset = p => { p.popAge = ''; p.popRangeDraft = null; p.q = ''; p.mon = ''; p.st = ''; p.gs = ''; p.ga = ''; p.more = 20; };
  HOME_ACTS.polPickToggle = () => { const p = policyState(); p.pickOpen = !p.pickOpen; renderMain(); };
  // 접힌 자료 현황 표: 여닫는 것은 브라우저가 하고, 다시 그려도 그대로이게 상태만 적어 둔다(누르는 순간의 open 은 바뀌기 전 값).
  HOME_ACTS.polFieldBoard = el => { const d = el.closest('details'); if (d) policyState().fieldBoard = !d.open; };
  // 첫 화면의 [부천시 자치법규]: 화면만 부천시로 연다. 고른 지역은 다른 PC와 맞추는 값이라 저장(policyLocalChange)하지 않는다.
  HOME_ACTS.polOrdinCity = (el, v) => { policyState().region = 'bucheon'; HOME_ACTS.polNarrGo(el, v); };
  HOME_ACTS.polTopic = (el, v, e) => { const p = policyState(); if (!R.policyTopic(v, p.custom)) return; const focusPick = polPickClose(p); p.topic = v; polTopicReset(p); polViewSave(); renderMain(); focusPick(); };
  // v1.127 직접 입력칸은 주제 줄을 펼치면 보인다. 쓰던 글자는 화면이 다시 그려져도 남도록 customDraft 에 둔다.
  function polCustomInput(t) { policyState().customDraft = t.value; }
  // 저장해 둔 직접 입력 주제를 지운다(다른 PC에도 반영). 지금 그 주제를 보고 있었다면 청소년으로 돌아간다.
  HOME_ACTS.polCustomClear = () => { const p = policyState(); p.custom = null; p.customDraft = ''; if (p.topic === 'custom') { p.topic = 'youth'; polTopicReset(p); } polViewSave(); if (typeof policyLocalChange === 'function') policyLocalChange({custom: []}); renderMain(); polPickFocus(); };
  HOME_ACTS.polCustomApply = (el, v, e) => {
    const p = policyState(), {dropped, ...t} = R.policyCustomTopic(($('#polCustom') || {}).value) || {};
    if (!t.words) { toast('두 글자 이상 낱말을 넣어 주세요.'); const i = $('#polCustom'); if (i) i.focus(); return; }
    const focusPick = polPickClose(p);
    p.custom = t; p.topic = 'custom'; p.customDraft = ''; polTopicReset(p); polViewSave(); // 적용하면 칸은 다시 빈 칸(찾은 주제는 칩으로 남는다)
    if (typeof policyLocalChange === 'function') policyLocalChange({custom: t.words}); // 다른 PC에도 같은 주제
    renderMain(); focusPick();
    if (dropped && dropped.length) toast(`'${dropped.join("', '")}'은(는) 빼고 찾습니다. 낱말은 최대 3개입니다.`);
  };
  // v1.114: 'benefit'(지원 서비스)가 빠져 있어 이 탭을 눌러도 아무 일도 일어나지 않던 것을 고침. 탭 목록은 POL_TABS 한 곣에서 만든다.
  HOME_ACTS.polLocalSub = (el, v) => { const p = policyState(); p.localSub = v === 'found' ? 'found' : 'pop'; p.mode = 'local'; polViewSave(); renderMain(); };
  HOME_ACTS.polTab = (el, v, e) => { const p = policyState(), g = POL_GROUPS.find(x => x[1].includes(v)); if (!g || !R.policyTabOk(polTopicNow(), v)) return; p.tab = v; p.gt[g[0]] = v; p.more = 20; renderMain(); if (v === 'stat' && typeof polStatEnsure === 'function') polStatEnsure(false); };
  // v1.117 실태조사 통계: 통계 고르기·목록으로·나누는 기준·추천 낱말·다시 받기
  HOME_ACTS.polStatPick = (el, v) => { const i = Number(v); if (Number.isInteger(i) && typeof polStatLoad === 'function') polStatLoad(i); };
  HOME_ACTS.polStatBack = () => { const p = policyState(); p.stx = null; p.more = 20; renderMain(); };
  HOME_ACTS.polStatGroup = (el, v) => { const p = policyState(); if (!p.stx || !p.stx.rows) return; const g = R.policyStatTable(p.stx.rows, '').groups[Number(v)]; if (g) { p.stx.g = g; p.more = 20; renderMain(); } };
  HOME_ACTS.polStatKw = (el, v) => { const p = policyState(); p.q = p.q === v ? '' : String(v || ''); p.more = 20; renderMain(); };
  HOME_ACTS.polStatRetry = () => { const p = policyState(); p.err.statidx = ''; if (typeof polStatEnsure === 'function') polStatEnsure(true); };
  // 핵심 한눈에 카드·달 막대·처리 현황이 자료 목록을 여는 길: 탭을 고르고 목록 제목으로 초점을 옮긴다.
  const polOpenList = (tab, keep) => { const p = policyState(), g = POL_GROUPS.find(x => x[1].includes(tab)); if (!g) return; p.mode = 'library'; p.tab = tab; p.gt[g[0]] = tab; p.more = 20; if (!keep) { p.q = ''; p.mon = ''; p.st = ''; } renderMain(); setTimeout(() => root.getElementById('pol-list-title')?.focus(), 0); };
  // 그림에서 누른 조건 하나만 건다. 앞서 누른 달·처리 결과나 낱말이 남아 있으면 있는 자료도 0건으로 보인다.
  HOME_ACTS.polMon = (el, v) => { const p = policyState(); if (!/^\d{6}$/.test(v || '')) return; p.mon = v; p.st = ''; p.q = ''; polOpenList('bill', true); };
  HOME_ACTS.polSt = (el, v) => { const p = policyState(); if (!v) return; p.st = v; p.mon = ''; p.q = ''; polOpenList('bill', true); };
  HOME_ACTS.polMonClear = () => { const p = policyState(); p.mon = ''; p.more = 20; renderMain(); };
  HOME_ACTS.polStClear = () => { const p = policyState(); p.st = ''; p.more = 20; renderMain(); };
  HOME_ACTS.polFilterClear = () => { const p = policyState(); p.q = ''; p.mon = ''; p.st = ''; p.more = 20; renderMain(); };
  // 공모를 볼 주제(주제 id | 'all' | 그 밖은 위에서 고른 주제)와 지역. 목록 안에서 누르면 초점을 그대로 둔다.
  const polGrantOpen = () => { const p = policyState(); if (p.mode === 'library' && p.tab === 'grant') { p.more = 20; renderMain(); return; } polOpenList('grant', false); setTimeout(() => { const g = $('.pol-gp'), b = g && g.querySelector('.chip.on'); if (!g) return; g.scrollIntoView({block: 'start'}); if (b) b.focus({preventScroll: true}); }, 0); /* 밖에서 들어오면 주제·지역 단추부터 보이게 */ };
  HOME_ACTS.polGrant = (el, v) => { const p = policyState(), t = polTopicNow(); p.gs = v === 'all' ? v : v !== t.id && R.policyTopic(v, null) ? v : ''; if (p.tab !== 'grant' || p.mode !== 'library') p.ga = ''; polGrantOpen(); };
  HOME_ACTS.polGrantArea = (el, v) => { policyState().ga = R.POLICY_GRANT_AREAS.some(a => a[0] === v) ? v : ''; polGrantOpen(); };
  // 줄을 눌러 그 자리에서 자격·기한·출처를 펼치고, 첫 화면 구역을 모두 보거나 그 구역으로 간다.
  HOME_ACTS.polItem = (el, v) => { const p = policyState(); if (!v) return; if (!p.items) p.items = new Set(); if (p.items.has(v)) p.items.delete(v); else p.items.add(v); renderMain(); };
  HOME_ACTS.polFfMore = (el, v) => { const p = policyState(); p.ffAll = {...p.ffAll, [v]: !(p.ffAll && p.ffAll[v])}; renderMain(); };
  HOME_ACTS.polFfGo = (el, v) => { const h = root.getElementById('polFf-' + v); if (h) { h.scrollIntoView({block: 'nearest', behavior: 'smooth'}); h.focus({preventScroll: true}); } };
  HOME_ACTS.polRegion = (el, v, e) => { const p = policyState(); if (!R.POLICY_REGIONS.some(r => r.id === v)) return; p.region = v; p.more = 20; if (typeof policyLocalChange === 'function') policyLocalChange({region: v}); renderMain(); };
  HOME_ACTS.polMore = (el, v, e) => { const p = policyState(); p.more += 30; renderMain(); };
  HOME_ACTS.polRefresh = (el, v, e) => { const p = policyState(); policyLoad(true); if (p.mode === 'insight' && polAnNow({p}) === 'cmp') polCmpLoad(true); };
  HOME_ACTS.polKeySave = (el, v, e) => { if (v === 'dataGo' || v === 'assembly' || v === 'youth') policyKeySave(v); };
  HOME_ACTS.polKeyClear = (el, v, e) => { if (v === 'dataGo' || v === 'assembly' || v === 'youth') policyKeyClear(v); };
  HOME_ACTS.polConnOpen = (el, v, e) => { openPolicyConnect(v === 'dataGo' || v === 'assembly' || v === 'youth' ? v : ''); };
  HOME_ACTS.polConnEdit = (el, v, e) => { if (v !== 'dataGo' && v !== 'assembly' && v !== 'youth') return; const c = polConn(); c.edit = v; c.msg = {}; polConnRender(polKeyInput(v)); };
  HOME_ACTS.polConnCancel = (el, v, e) => { const c = polConn(); c.edit = ''; c.msg = {}; polConnRender(); };
  HOME_ACTS.polSyncNow = async (el, v, e) => { const s = polSyncState(); s.last = 0; await policySyncPull(); await polSyncPush(); polConnRender(); };
  HOME_ACTS.polSurveyGo = (el, v) => { const kw = v || ($('#polSv') || {}).value; if (!String(kw || '').trim()) { toast('찾을 낱말을 넣어 주세요.'); return; } policyState().more = 20; polSurveyLoad(kw); };
  // 뒤로·앞으로(NAV_AT, core/views.js): 관점·주제·보기·탭·분석 갈래·지역 칸·연 통계
  if (typeof NAV_AT === 'object') NAV_AT.policy = {
    at: () => { const p = S.policy; return p && p.mode ? [p.role || '', p.topic || '', p.mode, p.tab || '', p.an || '', p.localSub || '', p.stx ? p.stx.i : -1] : undefined; },
    put: ([role, topic, mode, tab, an, sub, i]) => {
      const p = policyState();
      if (R.policyRoleOk(role)) p.role = role;
      if (p.topic !== topic && R.policyTopic(topic, p.custom)) { p.topic = topic; polTopicReset(p); }
      if (R.policyModeFit(p.role, mode) === mode) p.mode = mode;
      if (tab) { const t = R.policyTabFit(polTopicNow(), tab), g = POL_GROUPS.find(x => x[1].includes(t)); p.tab = t; if (g) p.gt[g[0]] = t; } // 그 사이 주제가 바뀌어 없어진 탭이면 전체 최신으로
      if (an) p.an = an;
      p.localSub = sub; if (i < 0) p.stx = null; p.more = 20; // 지나가기만 해도 저장된 보기가 바뀌지 않게 polViewSave는 부르지 않는다
    },
    then: a => { const p = policyState(), i = a[6]; if (p.mode === 'library' && p.tab === 'stat' && typeof polStatEnsure === 'function') polStatEnsure(false); if (i >= 0 && !(p.stx && p.stx.i === i) && typeof polStatLoad === 'function') polStatLoad(i); },
  };
