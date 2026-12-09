// GW 비서 · 보고 > 정책 동향 화면의 처리기 (v1.91, v1.95 다른 PC와 맞추기).
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.polTopic = (el, v, e) => { const p = policyState(); if (!R.policyTopic(v, p.custom)) return; p.topic = v; p.more = 20; p.customOpen = false; renderMain(); };
  HOME_ACTS.polCustomOpen = (el, v, e) => { const p = policyState(); p.customOpen = true; renderMain(); setTimeout(() => { const i = $('#polCustom'); if (i) i.focus(); }, 0); };
  HOME_ACTS.polCustomClose = (el, v, e) => { const p = policyState(); p.customOpen = false; renderMain(); };
  HOME_ACTS.polCustomApply = (el, v, e) => {
    const p = policyState(), t = R.policyCustomTopic(($('#polCustom') || {}).value);
    if (!t) { toast('두 글자 이상 낱말을 넣어 주세요.'); return; }
    p.custom = t; p.topic = 'custom'; p.more = 20; p.customOpen = false;
    if (typeof policyLocalChange === 'function') policyLocalChange({custom: t.words}); // 다른 PC에도 같은 주제
    renderMain();
  };
  HOME_ACTS.polTab = (el, v, e) => { const p = policyState(); if (!['bill', 'law', 'ordin', 'notice', 'petition', 'report', 'gov', 'survey'].includes(v)) return; p.tab = v; p.more = 20; renderMain(); };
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
