// GW 비서 · 일정·예약 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.goResource = (el, v, e) => { closeOverlay(); go('resource'); };
  HOME_ACTS.gcalSize = (el, v) => { const c = gcalCfg(); if (v === 'auto') delete c.h; else { const n = Number(v); if (!(n >= 1)) return; c.h = gcalHForPerCell(n); } gcalApplyH(true); };
  HOME_ACTS.gcalMode = (el, v, e) => { delete gvState().mode; gcalCfg().mode = v; saveLocal(); renderMain(); };
  HOME_ACTS.gcalSave = (el, v, e) => { gcalSave(); };
  HOME_ACTS.gcalCancel = (el, v, e) => { S.gcalEdit = false; S.gcalPick = null; renderMain(); };
  HOME_ACTS.gcalEdit = (el, v, e) => { S.gcalEdit = true; S.gcalPick = null; renderMain(); if (gcalHasListBridge() && gcalCfg().email) gcalLoad(gcalCfg().email); };
  HOME_ACTS.gcalLoad = (el, v, e) => { gcalLoad(); };
  HOME_ACTS.gcalPickTog = (el, v, e) => { gcalPickToggle(el); };
  HOME_ACTS.gcalPickClear = (el, v, e) => { gcalPickClear(); };
  HOME_ACTS.gcalNew = (el, v) => { evOpen({to: 'google', date: v, from: el.dataset.s, till: el.dataset.s && el.dataset.e ? (evAdd(el.dataset.s, 60) < el.dataset.e ? evAdd(el.dataset.s, 60) : el.dataset.e) : ''}); };
  HOME_ACTS.gcalOpen = (el, v, e) => { gvOpenTab('https://calendar.google.com/calendar/u/0/r/' + ({WEEK: 'week', AGENDA: 'agenda'}[gcalModeOf(gcalCfg())] || 'month')); };
  HOME_ACTS.resSel = (el, v, e) => { resSel(el.dataset.v); };
  HOME_ACTS.resDay = (el, v, e) => { resDay(el.dataset.v); };
  HOME_ACTS.resFree = (el, v, e) => { resFree(el.dataset.s, el.dataset.e); };
  HOME_ACTS.resBook = (el, v, e) => { resBook(e); };
  HOME_ACTS.resDur = (el, v, e) => { resDur(el.dataset.v); };
  HOME_ACTS.resPDur = (el, v, e) => { resPDur(el.dataset.v); };
  HOME_ACTS.resReload = (el, v, e) => { resReload(); };
  HOME_ACTS.resHistory = (el, v, e) => { resHistory(); };
  HOME_ACTS.resMineGo = () => { const h = $('#resMine'); if (h) { h.scrollIntoView({block: 'start', behavior: motionOff() ? 'auto' : 'smooth'}); h.focus({preventScroll: true}); } };
  HOME_ACTS.resMineMore = (el, v, e) => { resMineMore(); };
  HOME_ACTS.calLayer = (el, v, e) => { const cf = teamCfg(); cf.layers[el.dataset.v] = !cf.layers[el.dataset.v]; renderMain(); };
  const teamScopeRepaint = () => { if (S.view === 'home' && typeof homePartialRefresh === 'function') homePartialRefresh(); else renderMain(); };
  HOME_ACTS.calDeptMode = (el, v) => { if (!['mine', 'all'].includes(v)) return; teamSetDeptScope({mode: v}); renderMain(); };
  HOME_ACTS.teamDeptPop = el => { if (typeof openMenu === 'function') openMenu('teamDept', el); };
  HOME_ACTS.teamDeptQuick = (el, v) => { if (!['mine', 'all'].includes(v)) return; teamSetDeptScope({mode: v}); if (typeof closeOverlay === 'function') closeOverlay(); teamScopeRepaint(); };
  HOME_ACTS.teamDeptToggle = el => {
    const d = String((el && el.dataset && el.dataset.v) || '').trim();
    if (!d) return;
    const sc = teamDeptScope();
    const cur = sc.mode === 'pick' ? [...sc.depts] : [];
    const next = cur.includes(d) ? cur.filter(x => x !== d) : [...cur, d];
    if (!next.length) teamSetDeptScope({mode: 'mine'});
    else teamSetDeptScope({mode: 'pick', depts: next});
    teamScopeRepaint();
    teamDeptPopSync();
  };
  HOME_ACTS.teamDeptReset = () => { teamSetDeptScope({mode: 'mine'}); teamScopeRepaint(); teamDeptPopSync(); };
  HOME_ACTS.calOpts = (el, v, e) => { S.cal.opts = !S.cal.opts; renderMain(); };
  HOME_ACTS.calFull = (el, v, e) => { const cf = teamCfg(); cf.full = !cf.full; renderMain(); };
  HOME_ACTS.calMine = (el, v, e) => { const cf = teamCfg(); cf.mine = !cf.mine; renderMain(); };
  HOME_ACTS.calDay = (el, v, e) => { const cf = teamCfg(), d8 = el.dataset.v || '', prev = cf.day; cf.day = d8 === cf.day ? '' : d8; if (cf.day) { const n = new Date(); S.cal.offset = (Number(d8.slice(0, 4)) - n.getFullYear()) * 12 + Number(d8.slice(4, 6)) - 1 - n.getMonth(); } renderMain(); if (cf.day) { const p = $('.cal-day'); if (p && p.scrollIntoView) p.scrollIntoView({block: 'nearest'}); } else if (/^\d{8}$/.test(prev || '')) { const b = $(`[data-cal-date][data-v="${prev}"]`); if (b) b.focus({preventScroll: true}); } };
  // 근태·연차에서 고른 날로 일정 달력을 연다(calDay 는 같은 날을 다시 누르면 닫으므로 따로 둔다)
  HOME_ACTS.goCalendarDay = (el, v) => {
    if (!/^\d{8}$/.test(v || '') || go('calendar') === false) return;
    const n = new Date(); S.cal.offset = (Number(v.slice(0, 4)) - n.getFullYear()) * 12 + Number(v.slice(4, 6)) - 1 - n.getMonth();
    calendarSetDay(v); renderMain(); $('.cal-day')?.scrollIntoView({block: 'nearest'});
  };
  HOME_ACTS.calTeamReload = (el, v, e) => { delete (S.team || {})[monthKey()]; if (appsError()) S.appsC = null; renderMain(); };
  HOME_ACTS.calPrev = (el, v, e) => { S.cal.offset--; teamCfg().day = ''; renderMain(); if (typeof motionSlide === 'function') motionSlide('#main .cal-layout', -1); };
  HOME_ACTS.calNext = (el, v, e) => { S.cal.offset++; teamCfg().day = ''; renderMain(); if (typeof motionSlide === 'function') motionSlide('#main .cal-layout', 1); };
  HOME_ACTS.calToday = (el, v, e, n = -S.cal.offset) => { S.cal.offset = 0; teamCfg().day = today().replace(/-/g, ''); renderMain(); if (typeof motionSlide === 'function') motionSlide('#main .cal-layout', n); };
  HOME_ACTS.calItem = (el, v, e) => { if (el.dataset.k && S.a.actions.some(x => x.key === el.dataset.k)) { if (go('today')) selectAction(el.dataset.k, {openDocument: true}); } else if (el.dataset.url) openUrl(el.dataset.url, {title: el.dataset.title || el.textContent.trim()}); };
  // 달력의 달별 일정·구글 겹쳐 보기·일정 등록(calendar-month.js)
  HOME_ACTS.calNew = (el, v) => { calNewEvent(v); };
  HOME_ACTS.calTodo = el => { const id = el.dataset.id || ''; if (/^td\d+$/.test(id) && typeof todoOpen === 'function') todoOpen(id); else go('today'); };
  HOME_ACTS.calSchedReload = () => { calSchedEnsure(monthKey(), true); renderMain(); };
  HOME_ACTS.calGoogle = () => { const on = !calGoogleOn(); CAL_G.on = on; CAL_G.err = ''; gcalCfg().together = on; saveLocal(); if (on && !gvUsable() && !CAL_G.m[monthKey()]) calGoogleLoad(monthKey()); else renderMain(); };
  HOME_ACTS.calGoogleReload = () => { calGoogleLoad(monthKey()); };
  // 구글 캘린더 달력 화면(gcal-view.js)과 일정 등록 창(new-event.js)
  HOME_ACTS.gvMove = (el, v) => { const at = () => gcalModeOf(gcalCfg()) === 'WEEK' ? R.gviewWeekStart(gvState().date) : gvMk(), was = at(); gvMove(Number(v)); if (typeof motionSlide === 'function') motionSlide('#gvBody', at() - was); };
  HOME_ACTS.gvDay = (el, v) => { gvPick(v); };
  HOME_ACTS.gvEv = (el, v) => { gvPick(v, el.dataset.k); };
  HOME_ACTS.gvReload = () => { gvLoad(gvMk(), true); renderMain(); };
  HOME_ACTS.gvEarly = () => { const st = gvState(); st.early = !st.early; renderMain(); };
  HOME_ACTS.gvWrap = el => { gcalCfg().wrap = !!el.checked; saveLocal(); renderMain(); };
  HOME_ACTS.gvEmbed = (el, v) => { const c = gcalCfg(); if (v) c.embed = true; else delete c.embed; saveLocal(); renderMain(); };
  HOME_ACTS.gvCal = (el, v) => { const c = gcalCfg(), off = gvOff(); c.off = !v ? [] : off.includes(v) ? off.filter(x => x !== v) : [...off, v]; saveLocal(); renderMain(); };
  HOME_ACTS.gvEdit = (el, v) => { if (/^[A-Za-z0-9_-]{8,600}={0,2}$/.test(v || '')) gvOpenTab('https://calendar.google.com/calendar/u/0/r/eventedit/' + v); };
  HOME_ACTS.gvFindAll = () => { gvOpenTab('https://calendar.google.com/calendar/u/0/r/search?q=' + encodeURIComponent(gvState().q.trim())); };
  HOME_ACTS.gvTodo = async el => { const x = gvFind(el.dataset.k); if (!x) return; el.disabled = true; const r = await todoAddFrom({title: x.title.replace(/^\[마감\]\s*/, ''), due: ymd8(R.gviewLastDay(x)), source: '구글 캘린더'}); toast((r && r.text) || (r && r.ok ? `할 일에 추가했습니다(기한 ${gvMd(R.gviewLastDay(x))}).` : '할 일을 저장하지 못했습니다.')); el.disabled = false; };
  HOME_ACTS.gvToGw = el => { const x = gvFind(el.dataset.k); if (x) evOpen({to: 'gw', title: x.title, date: x.start, from: x.from, till: x.end === x.start ? x.to : '', place: x.place}); };
  // 주 보기의 빈 곳: 누른 높이로 시각을 정한다(30분 단위). 키보드로는 하루 상세의 '새 일정'과 빈 시간 단추를 쓴다.
  HOME_ACTS.gvSlot = (el, v, e) => { const m = Math.max(0, Math.min(1380, Number(el.dataset.h) * 60 + Math.floor((e.clientY / uiZoom() - uiRect(el).top) / GV_HOUR * 2) * 30)), a = evAdd('00:00', m); evOpen({to: 'google', date: v, from: a, till: evAdd(a, 60)}); };
  HOME_ACTS.evTo = (el, v) => { EVF.to = v === 'google' ? 'google' : 'gw'; evTouched(); evSync(); };
  HOME_ACTS.evCal = (el, v) => { EVF.cal = v; evTouched(); evSync(); };
  HOME_ACTS.evSave = () => evSave();
  HOME_ACTS.evTab = () => evSave(true);
  HOME_ACTS.evBack = () => evBack();
  HOME_ACTS.gvChange = el => { const x = gvFind(el.dataset.k); if (x) evEdit(x); };
  HOME_ACTS.gvDelete = el => { const x = gvFind(el.dataset.k); if (x) gvDelete(x); };
  HOME_ACTS.resSlot = (el, v, e) => { resSlot(v, e.clientX / uiZoom(), {left: uiRect(el).left + el.clientLeft, width: el.clientWidth}); }; // 눈금과 같게 테두리 안쪽을 기준으로
  // 뒤로·앞으로(NAV_AT, core/views.js): 달력의 달, 구글 캘린더의 보기와 주·달, 자원 예약의 자원과 날짜. 고른 날은 칸을 늘리지 않고 이어 준다.
  if (typeof NAV_AT === 'object') Object.assign(NAV_AT, {
    calendar: {
      at: () => monthKey(), soft: () => ({day: S.cal.day || ''}),
      put: (m, s) => { const n = new Date(); S.cal.offset = (Number(m.slice(0, 4)) - n.getFullYear()) * 12 + Number(m.slice(4, 6)) - 1 - n.getMonth(); teamCfg().day = s ? s.day : S.cal.offset ? '' : today().replace(/-/g, ''); },
    },
    gcal: {
      at: () => { const st = gvState(), m = gcalModeOf(gcalCfg()); return [m, m === 'WEEK' ? R.gviewWeekStart(st.date) : st.date.slice(0, 6)]; }, soft: () => { const {date, day, ev} = gvState(); return {date, day, ev}; },
      fresh: () => { delete gvState().mode; },
      put: ([m, d], s) => { Object.assign(gvState(), {mode: m}, s || {date: d.length === 8 ? d : d === gvToday().slice(0, 6) ? gvToday() : d + '01', day: '', ev: ''}); },
    },
    resource: {
      at: () => { const s = resState(); return [s.date || '', s.sel || '']; },
      then: ([d, sel]) => { const s = resState(); if (!d || s.confirm || (s.date === d && s.sel === sel)) return; resSyncForm(); s.date = d; s.sel = sel; resInvalidate(); resLoad(true); },
    },
  });
