// GW 비서 · 일정·예약 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.goResource = (el, v, e) => { closeOverlay(); go('resource'); };
  HOME_ACTS.gcalSize = (el, v) => { const c = gcalCfg(); if (v === 'auto') delete c.h; else { const n = Number(v); if (!(n >= 1)) return; c.h = gcalHForPerCell(n); } gcalApplyH(true); };
  HOME_ACTS.gcalMode = (el, v, e) => { gcalCfg().mode = v; saveLocal(); renderMain(); };
  HOME_ACTS.gcalSave = (el, v, e) => { gcalSave(); };
  HOME_ACTS.gcalCancel = (el, v, e) => { S.gcalEdit = false; S.gcalPick = null; renderMain(); };
  HOME_ACTS.gcalEdit = (el, v, e) => { S.gcalEdit = true; S.gcalPick = null; renderMain(); if (gcalHasListBridge() && gcalCfg().email) gcalLoad(gcalCfg().email); };
  HOME_ACTS.gcalLoad = (el, v, e) => { gcalLoad(); };
  HOME_ACTS.gcalPickTog = (el, v, e) => { gcalPickToggle(el); };
  HOME_ACTS.gcalPickClear = (el, v, e) => { gcalPickClear(); };
  HOME_ACTS.gcalNew = (el, v, e) => { gcalOpenTab('https://calendar.google.com/calendar/u/0/r/eventedit'); };
  HOME_ACTS.gcalOpen = (el, v, e) => { gcalOpenTab('https://calendar.google.com/calendar/u/0/r/' + ({WEEK: 'week', AGENDA: 'agenda'}[gcalCfg().mode] || 'month')); };
  HOME_ACTS.resSel = (el, v, e) => { resSel(el.dataset.v); };
  HOME_ACTS.resDay = (el, v, e) => { resDay(el.dataset.v); };
  HOME_ACTS.resFree = (el, v, e) => { resFree(el.dataset.s, el.dataset.e); };
  HOME_ACTS.resBook = (el, v, e) => { resBook(e); };
  HOME_ACTS.resDur = (el, v, e) => { resDur(el.dataset.v); };
  HOME_ACTS.resPDur = (el, v, e) => { resPDur(el.dataset.v); };
  HOME_ACTS.resReload = (el, v, e) => { resReload(); };
  HOME_ACTS.resHistory = (el, v, e) => { resHistory(); };
  HOME_ACTS.resMineMore = (el, v, e) => { resMineMore(); };
  HOME_ACTS.calLayer = (el, v, e) => { const cf = teamCfg(); cf.layers[el.dataset.v] = !cf.layers[el.dataset.v]; renderMain(); };
  HOME_ACTS.calDept = (el, v, e) => { teamCfg().dept = el.dataset.v; renderMain(); };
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
  HOME_ACTS.calPrev = (el, v, e) => { S.cal.offset--; teamCfg().day = ''; renderMain(); };
  HOME_ACTS.calNext = (el, v, e) => { S.cal.offset++; teamCfg().day = ''; renderMain(); };
  HOME_ACTS.calToday = (el, v, e) => { S.cal.offset = 0; teamCfg().day = today().replace(/-/g, ''); renderMain(); };
  HOME_ACTS.calItem = (el, v, e) => { if (el.dataset.k && S.a.actions.some(x => x.key === el.dataset.k)) { if (go('today')) selectAction(el.dataset.k, {openDocument: true}); } else if (el.dataset.url) openUrl(el.dataset.url, {title: el.textContent.trim()}); };
  // 달력의 달별 일정·구글 겹쳐 보기·일정 등록(calendar-month.js)
  HOME_ACTS.calNew = (el, v) => { calNewEvent(v); };
  HOME_ACTS.calTodo = el => { const id = el.dataset.id || ''; if (/^td\d+$/.test(id) && typeof todoOpen === 'function') todoOpen(id); else go('today'); };
  HOME_ACTS.calSchedReload = () => { calSchedEnsure(monthKey(), true); renderMain(); };
  HOME_ACTS.calGoogle = () => { const on = !calGoogleOn(); CAL_G.on = on; CAL_G.err = ''; if (on && !CAL_G.m[monthKey()]) calGoogleLoad(monthKey()); else renderMain(); };
  HOME_ACTS.calGoogleReload = () => { calGoogleLoad(monthKey()); };
