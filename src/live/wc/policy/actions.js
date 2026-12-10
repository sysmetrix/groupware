// GW 비서 · 정책 동향(왼쪽 메뉴) 화면의 처리기 (v1.91, v1.95 다른 PC와 맞추기).
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.polTopic = (el, v, e) => { const p = policyState(); if (!R.policyTopic(v, p.custom)) return; p.topic = v; p.more = 20; p.customOpen = false; p.mon = ''; p.st = ''; polViewSave(); renderMain(); };
  HOME_ACTS.polCustomOpen = (el, v, e) => { const p = policyState(); p.customOpen = true; renderMain(); setTimeout(() => { const i = $('#polCustom'); if (i) i.focus(); }, 0); };
  HOME_ACTS.polCustomClose = (el, v, e) => { const p = policyState(); p.customOpen = false; renderMain(); };
  HOME_ACTS.polCustomApply = (el, v, e) => {
    const p = policyState(), t = R.policyCustomTopic(($('#polCustom') || {}).value);
    if (!t) { toast('두 글자 이상 낱말을 넣어 주세요.'); return; }
    p.custom = t; p.topic = 'custom'; p.more = 20; p.customOpen = false;
    if (typeof policyLocalChange === 'function') policyLocalChange({custom: t.words}); // 다른 PC에도 같은 주제
    renderMain();
  };
  // v1.114: 'benefit'(지원 서비스)가 빠져 있어 이 탭을 눌러도 아무 일도 일어나지 않던 것을 고침. 탭 목록은 POL_TABS 한 곣에서 만든다.
  HOME_ACTS.polTab = (el, v, e) => { const p = policyState(), g = POL_GROUPS.find(x => x[1].includes(v)); if (!g) return; p.tab = v; p.gt[g[0]] = v; p.more = 20; renderMain(); if (v === 'stat') polStatEnsure(false); };
  // v1.117 실태조사 통계: 통계 고르기·목록으로·나누는 기준·추천 낱말·다시 받기
  HOME_ACTS.polStatPick = (el, v) => { const i = Number(v); if (Number.isInteger(i)) polStatLoad(i); };
  HOME_ACTS.polStatBack = () => { const p = policyState(); p.stx = null; p.more = 20; renderMain(); };
  HOME_ACTS.polStatGroup = (el, v) => { const p = policyState(); if (!p.stx || !p.stx.rows) return; const g = R.policyStatTable(p.stx.rows, '').groups[Number(v)]; if (g) { p.stx.g = g; p.more = 20; renderMain(); } };
  HOME_ACTS.polStatKw = (el, v) => { const p = policyState(); p.q = p.q === v ? '' : String(v || ''); p.more = 20; renderMain(); };
  HOME_ACTS.polStatRetry = () => { const p = policyState(); p.err.statidx = ''; polStatEnsure(true); };
  // 핵심 한눈에 카드·달 막대·처리 현황이 자료 목록을 여는 길: 탭을 고르고 목록 제목으로 초점을 옮긴다.
  const polOpenList = (tab, keep) => { const p = policyState(), g = POL_GROUPS.find(x => x[1].includes(tab)); if (!g) return; p.tab = tab; p.gt[g[0]] = tab; p.more = 20; if (!keep) { p.q = ''; p.mon = ''; p.st = ''; } renderMain(); setTimeout(() => root.getElementById('pol-list-title')?.focus(), 0); };
  HOME_ACTS.polGo = (el, v) => polOpenList(v, false);
  HOME_ACTS.polMon = (el, v) => { const p = policyState(); if (!/^\d{6}$/.test(v || '')) return; p.mon = p.mon === v ? '' : v; polOpenList('bill', true); };
  HOME_ACTS.polSt = (el, v) => { const p = policyState(); if (!v) return; p.st = p.st === v ? '' : v; polOpenList('bill', true); };
  HOME_ACTS.polMonClear = () => { const p = policyState(); p.mon = ''; p.more = 20; renderMain(); };
  HOME_ACTS.polStClear = () => { const p = policyState(); p.st = ''; p.more = 20; renderMain(); };
  HOME_ACTS.polFilterClear = () => { const p = policyState(); p.q = ''; p.mon = ''; p.st = ''; p.more = 20; renderMain(); };
  HOME_ACTS.polRegion = (el, v, e) => { const p = policyState(); if (!R.POLICY_REGIONS.some(r => r.id === v)) return; p.region = v; p.more = 20; if (typeof policyLocalChange === 'function') policyLocalChange({region: v}); renderMain(); };
  HOME_ACTS.polJump = (el, v) => { root.getElementById(v + '-title')?.focus(); };
  HOME_ACTS.polMore = (el, v, e) => { const p = policyState(); p.more += 30; renderMain(); };
  HOME_ACTS.polRefresh = (el, v, e) => { policyLoad(true); };
  HOME_ACTS.polKeySave = (el, v, e) => { if (v === 'dataGo' || v === 'assembly') policyKeySave(v); };
  HOME_ACTS.polKeyClear = (el, v, e) => { if (v === 'dataGo' || v === 'assembly') policyKeyClear(v); };
  HOME_ACTS.polConnOpen = (el, v, e) => { openPolicyConnect(v === 'dataGo' || v === 'assembly' ? (polKeys()[v] ? '' : v) : ''); };
  HOME_ACTS.polConnEdit = (el, v, e) => { if (v !== 'dataGo' && v !== 'assembly') return; const c = polConn(); c.edit = v; c.msg = {}; polConnRender(v === 'assembly' ? '#polKeyAssembly' : '#polKeyDataGo'); };
  HOME_ACTS.polConnCancel = (el, v, e) => { const c = polConn(); c.edit = ''; c.msg = {}; polConnRender(); };
  HOME_ACTS.polSyncNow = async (el, v, e) => { const s = polSyncState(); s.last = 0; await policySyncPull(); await polSyncPush(); polConnRender(); };
  HOME_ACTS.polCopy = (el, v, e) => { const t = policyBrief(); if (!t) { toast('아직 받은 자료가 없어 복사할 문단이 없습니다.'); return; } copyText(t); };
  HOME_ACTS.polSurveyGo = (el, v) => { const kw = v || ($('#polSv') || {}).value; if (!String(kw || '').trim()) { toast('찾을 낱말을 넣어 주세요.'); return; } policyState().more = 20; polSurveyLoad(kw); };
