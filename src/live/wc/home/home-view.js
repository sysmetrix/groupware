// GW 비서 · 첫 화면 "홈" (v1.23: 왼쪽 먼저 할 일 한 건 → 오늘 현황(핵심 4 줄), 오른쪽 오늘 일정·챙겨 둘 것, 맨 아래 비서 대화)
// 같은 내용은 한 곳에만 둔다: 건수는 핵심 4 줄, 먼저 할 일은 맨 위 카드, 일정 목록은 오른쪽 '오늘' 카드, 결재·메일은 '챙겨 둘 것'.
// 읽기 전용 요약. 숫자는 '오늘 할 일'과 같은 기준(mineVisible, stateOf)을 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 홈·채팅 화면의 data-act 처리기 등록소. core/events.js의 default 분기가 HOME_ACTS[act](el, v, e)를 부른다.
  const HOME_ACTS = {};
  // 왼쪽 메뉴 접기·펴기(아이콘만 남긴다). 고른 상태는 이 브라우저에 남는다.
  HOME_ACTS.navMini = () => { S.settings.navMini = !S.settings.navMini; saveLocal(); applyLook(); };

  function groupwareTaskGaps() {
    const sources = ['approval', 'mail', 'attendance', 'leave', 'notice', '시간외 지문 확인'];
    return !!(S.error || S.raw?.sessionExpired || S.raw?.data?.mail?.partial || S.a?.failed?.some(x => sources.includes(x.name)) || sources.some(k => S.raw?.status?.[k]?.ok === false || S.raw?.status?.[k]?.error) || Object.values(S.a?.approval?.lists || {}).some(x => x?.error));
  }

  // 개인화 설정 읽기(core/storage.js의 workHours·homeOff). 조각만 따로 불러 쓰는 검사에서도 기본값으로 동작하게 둔다.
  const hmOff = id => typeof homeOff === 'function' && homeOff(id), hmWh = () => typeof workHours === 'function' ? workHours() : {start: '09:00', end: '18:00', startMin: 540, endMin: 1080, custom: false};
  function homeData() {
    const loaded = !!(S.a && S.raw);
    const out = {loaded, mine: [], urgent: 0, todo: 0, check: 0, wait: 0, refN: 0, events: [], away: [], timeline: [], resources: []};
    if (!loaded) return out;
    const mine = mineVisible();
    const cnt = st => mine.filter(x => st.includes(stateOf(x))).length;
    out.mine = mine; out.urgent = cnt(['overdue', 'urgent']); out.todo = cnt(['todo']); out.check = cnt(['check', 'confirm']);
    out.wait = visibleActions().filter(x => isMine(x) && stateOf(x) === 'wait').length;
    out.taskGaps = groupwareTaskGaps();
    out.refN = visibleActions().filter(x => !isMine(x)).length;
    const status = S.raw.status?.leave;
    const lv = !S.error && !S.raw.sessionExpired && status?.ok !== false && !status?.error && S.raw.data?.leave;
    out.unread = mailSnapshot().unread;
    // 핵심 4의 근태·예산 줄: 수집기가 이미 읽은 오늘 출퇴근·관심 사업 예산만 쓴다. 카드 사용내역은 예산 화면에서 이미 읽었을 때만 보탠다.
    out.attToday = !S.error && !S.raw.sessionExpired && S.raw.data && S.raw.data.attendance ? S.raw.data.attendance.today || null : null;
    out.workday = S.a.today ? S.a.today.isWorkday !== false : true;
    out.attCheck = mine.filter(x => x.area === '근태').length;
    out.budgetUnknown = !!(S.error || S.raw.sessionExpired || S.a.unknown?.budget || !Array.isArray(S.raw.data?.budget?.projects));
    out.dataWhy = S.error ? 'error' : S.raw.sessionExpired ? 'expired' : ''; // 예산·연차를 '확인 못 함'으로만 두지 않고 이유를 알린다(연결 오류 / 로그인 끝남)
    out.budgetProjects = (S.a.budget && S.a.budget.projects) || [];
    out.elapsedPct = S.a.budget ? S.a.budget.elapsedPct : null;
    try { out.cardOpen = typeof CDU === 'object' && CDU && CDU.data && CDU.period === 'month' && Array.isArray(CDU.data.rows) ? CDU.data.rows.filter(r => r.status === 'open').length : null; } catch { out.cardOpen = null; }
    out.leave = Number.isFinite(lv?.remaining) ? fmtDays(lv.remaining) : '';
    out.leaveInfo = lv && typeof lv === 'object' ? lv : null;
    const p = R.kstNow(new Date()), t8 = p.date.replace(/-/g, ''), mk = t8.slice(0, 6);
    // 오늘 일정은 그룹웨어 일정과 내 휴가·출장만 포함한다. 자원 예약은 별도 섹션이다.
    const schedule = S.raw.data && S.raw.data.schedule;
    const scheduleStatus = S.raw.status && S.raw.status.schedule;
    const start = String(schedule && schedule.start || '').replace(/-/g, '').slice(0, 8), end = String(schedule && schedule.end || '').replace(/-/g, '').slice(0, 8);
    out.scheduleUnknown = !!(S.error || S.raw.sessionExpired || !schedule || !Array.isArray(schedule.events) || (scheduleStatus && (scheduleStatus.ok === false || scheduleStatus.error)) || !start || !end || t8 < start || t8 > end);
    out.holidays = !out.scheduleUnknown && schedule && Array.isArray(schedule.holidays) ? schedule.holidays.filter(h => String(h.date || '').replace(/-/g, '').slice(0, 8) === t8) : [];
    const sched = !out.scheduleUnknown ? schedule.events : [];
    for (const e of sched) {
      const s = String(e.start || ''), z = String(e.end || e.start || '');
      if (s.slice(0, 8) <= t8 && z.slice(0, 8) >= t8) out.timeline.push({from: e.allDay ? '' : s.slice(8, 10) + ':' + s.slice(10, 12), to: e.allDay || z.length < 12 ? '' : z.slice(8, 10) + ':' + z.slice(10, 12), label: e.title, allDay: !!e.allDay, kind: 'etc'});
    }
    out.gwN = out.timeline.length; // 여기까지가 그룹웨어 일정, 아래부터는 내 근태(시간외·휴가·출장). 홈 줄에서 둘을 섞어 세지 않는다.
    try { if (typeof ensureTeam === 'function') ensureTeam(mk); } catch (e) { logError('home.team', e.message); }
    const apps = S.appsC && S.appsC.user === currentKey && S.appsC.data;
    out.otUnknown = !apps || !apps.me || !Array.isArray(apps.apps);
    out.overtime = !out.otUnknown && typeof R.homeOvertime === 'function' ? R.homeOvertime(apps.apps, {date: t8, me: apps.me}) : [];
    for (const ot of out.overtime) {
      const fmt = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
      out.timeline.push({from: fmt(ot.from), to: fmt(Math.min(ot.end, 1440)), label: ot.label + (ot.end > 1440 ? ' (다음 날 종료)' : ''), allDay: false, kind: 'ot'});
    }
    // v1.148 결재 중인 내 시간외·휴일근무도 '(결재 중)'으로 띠에 보인다(승인 전이라 근무 종료 시각 계산에는 넣지 않는다).
    out.overtimePending = !out.otUnknown && typeof R.homeOvertimePending === 'function' ? R.homeOvertimePending(apps.apps, {date: t8, me: apps.me}) : [];
    for (const ot of out.overtimePending) out.timeline.push({from: homeMinHm(ot.from), to: homeMinHm(Math.min(ot.end, 1440)), label: ot.label + ' (결재 중)' + (ot.end > 1440 ? ' (다음 날 종료)' : ''), allDay: false, kind: 'otp'});
    const team = (S.team || {})[mk];
    if (team && !team.busy && !team.err && team.cal && team.cal.byDate) {
      const day = team.cal.byDate[t8] || [];
      for (const x of day) if (x.mine && x.kind !== 'ot') out.timeline.push(homeMineRow(x));
      const sum = R.teamHomeSummary(team.cal, new Date());
      let aw = [...sum.leave, ...sum.trip, ...(sum.ot || []).filter(x => !x.mine), ...(sum.swap || []).filter(x => !x.mine)]; // v1.153 주말·휴일에 일하는 직원(휴일근무·근무일대체)도 줄로 보인다
      const dp = typeof effDept === 'function' ? effDept(team.cal.depts) : '';
      if (dp) aw = aw.filter(x => x.dept === dp);
      out.away = aw;
    } else for (const x of homeMineFromApps(t8)) out.timeline.push(homeMineRow(x)); // v1.152 부서 자료를 못 받아도(권한·오류·로딩) 내 휴가·출장·교육은 내 신청 현황에서 직접 보인다
    try { if (typeof homeResEnsure === 'function') homeResEnsure(); } catch (e) { logError('home.res', e.message); }
    const res = S.homeRes;
    out.resLoading = !!(res && res.busy);
    out.resError = !!(res && res.err);
    out.resUnknown = !res || out.resLoading || out.resError || res.day !== t8 || !Array.isArray(res.items);
    out.resPartial = !!(res && res.partial);
    for (const b of (!out.resUnknown && res.items) || []) { const s = String(b.start || ''), z = String(b.end || ''); if (s.slice(0, 8) === t8) out.resources.push({from: s.slice(8, 10) + ':' + s.slice(10, 12), to: z.slice(8, 10) + ':' + z.slice(10, 12), label: b.label, kind: 'car'}); }
    out.events = out.timeline;
    out.teamError = team && team.err ? team.err : '';
    out.teamLoading = !!(team && team.busy);
    out.teamUnknown = !team || (!team.busy && !team.err && !(team.cal && team.cal.byDate));
    return out;
  }
  // 머리말: 날짜와 요일, 인사, 한 줄 상황. 주말에는 다음 평일에 이어 봐도 된다고만 알리고 근무 여부는 단정하지 않는다.
  function homeHeadHtml(d) {
    const hour = R.kstNow(new Date()).hh;
    const name = (S.raw && S.raw.principal && S.raw.principal.name) || '';
    const day = typeof R.homeDayInfo === 'function' ? R.homeDayInfo({date: R.kstNow(new Date()).date, holidays: d.holidays || []}) : {label: '', weekend: false, holiday: '', nextLabel: ''};
    const nowM = R.kstNow(new Date()), nowMin = nowM.hh * 60 + nowM.mm;
    const g = R.homeGreeting({hour, name, urgent: d.urgent, total: d.urgent + d.todo + d.check, loading: !d.loaded, weekend: day.weekend, nextLabel: day.nextLabel, overtime: (d.overtime || []).some(o => o.from <= nowMin && nowMin < o.end)});
    if (d.loaded) g.sub = '';
    if (!d.loaded && S.error) g.sub = '그룹웨어 자료를 읽지 못했습니다';
    if (d.loaded && d.taskGaps) { g.sub = '일부 자료를 읽지 못해 할 일 현황이 불완전할 수 있습니다'; g.tone = 'warn'; }
    // v1.81: 제목은 늘 같은 '오늘의 업무'가 아니라 지금 상황 한 문장(디자인 원칙 '홈에 적용한 모습'). 날짜와 인사는 그 위 작은 글씨.
    const p = homePersonal();
    const h = typeof R.homeHeadline === 'function' ? R.homeHeadline({loading: !d.loaded && !S.error, error: !d.loaded && !!S.error, overdue: d.mine.filter(x => stateOf(x) === 'overdue').length, urgent: d.urgent, total: d.urgent + d.todo + d.check, personalLate: p && p.late ? p.late.length : 0, personalToday: p && p.today ? p.today.length : 0, taskGaps: d.loaded && d.taskGaps, weekend: day.weekend, nextLabel: day.nextLabel}) : {text: g.sub || '오늘의 업무', tone: g.tone};
    return `<div class="hm-head"><div class="hm-eyebrow">${esc(day.label)}${day.weekend ? ' · 주말' : ''}${g.title ? ' · ' + esc(g.title) : ''}</div><h1 class="hm-headline hm-tone-${esc(h.tone)}">${esc(h.text)}</h1></div>`;
  }

  // 하루 띠: 08~19시를 한 줄로 놓고 오늘 일정과 내 부재를 칸으로, 지금 시각을 바늘로 보여 준다(계산은 R.homeDayRail).
  // 칸을 누르면 일정 달력으로 간다. 바늘은 wc/core/motion.js가 1분마다 옮긴다.
  const homeNowMin = () => { const k = R.kstNow(new Date()); return k.hh * 60 + k.mm; };
  // 지문 시각 HH:MM. 수집기는 HHMM·HHMMSS·YYYYMMDDHHMM 중 하나로 줄 수 있어 숫자만 보고 고른다.
  const homeHm = s => { const n = String(s || '').replace(/\D/g, ''), x = n.length >= 12 ? n.slice(8, 12) : n.length >= 4 ? n.slice(0, 4) : ''; return /^([01]\d|2[0-3])[0-5]\d$/.test(x) ? x.slice(0, 2) + ':' + x.slice(2) : ''; };
  function homeLiveTick() {
    try {
      if (!S.open) return;
      const nowMin = homeNowMin();
      const box = $('#hmRailBox'), a = root.activeElement;
      if (S.view === 'home' && box && homeRailLast && !(a && box.contains(a))) htmlSet(box, homeRailHtml(homeRailLast.d, homeRailLast.day)); // 바뀐 게 없으면 다시 그리지 않는다
      const att = $('[data-live="att"]');
      if (att && homeAttLast && typeof R.homeAttendanceLine === 'function') { const x = R.homeAttendanceLine({...homeAttLast, nowMin}); if (att.textContent !== x.text) { att.textContent = x.text; const b = att.closest('button'); if (b) b.setAttribute('aria-label', '근태·연차, ' + x.text); } }
      const at = $('[data-live="att-today"]');
      if (at && typeof attTodayText === 'function') { const x = attTodayText(); if (x && at.textContent !== x) at.textContent = x; }
    } catch (e) { logError('home.live', e.message); }
  }
  const homeDur = m => (m >= 60 ? Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + (m % 60) + '분' : '') : m + '분');
  // v1.25: 하루 띠와 '다음 일정 N분 뒤 · 퇴근까지' 글자, 근태 줄의 '출근 후 N시간'은 homeLiveTick이 30초마다 다시 센다(홈 전체를 다시 그리지 않는다).
  let homeRailLast = null, homeAttLast = null;
  // v1.82 하루 띠(일정 그래프) 상태: 보는 날(오늘에서 며칠 뒤)과 고른 칸. 홈 안에서만 쓰는 화면 상태라 S에 두지 않는다.
  const homeRailSt = {off: 0, sel: ''};
  const homeD8 = (base, n) => new Date(Date.UTC(+base.slice(0, 4), +base.slice(4, 6) - 1, +base.slice(6, 8)) + n * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
  const homeMinHm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  const homeHmMin = s => { const m = /^(\d{2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
  // v1.84: 날짜는 앞뒤로 자유롭게(1년 안) 넘긴다. 처음 읽어 둔 범위(오늘~14일 뒤) 밖의 날은 그 달의 그룹웨어 일정을 한 번 읽어 10분 동안 쓴다.
  const HOME_RAIL_SPAN = 366;
  function homeRailMax() { return HOME_RAIL_SPAN; }
  const homeRailOff = () => Math.min(Math.max(-HOME_RAIL_SPAN, homeRailSt.off | 0), HOME_RAIL_SPAN);
  const homeRailSched = {};
  function homeRailFetch(mk) {
    const c = homeRailSched[mk];
    if (c && (c.busy || Date.now() - c.at < 10 * 60000)) return c;
    if (typeof GW === 'undefined' || !GW || typeof GW.scheduleRange !== 'function') { homeRailSched[mk] = {busy: false, err: '일정 조회 기능을 쓸 수 없습니다', at: Date.now(), events: [], holidays: []}; return homeRailSched[mk]; }
    const last = new Date(Date.UTC(+mk.slice(0, 4), +mk.slice(4, 6), 0)).getUTCDate();
    const owner = currentKey, slot = homeRailSched[mk] = {busy: true, err: '', at: 0, events: [], holidays: []};
    GW.scheduleRange({from: mk + '01', to: mk + String(last).padStart(2, '0')}).then(r => { slot.events = Array.isArray(r && r.events) ? r.events : []; slot.holidays = Array.isArray(r && r.holidays) ? r.holidays : []; }, e => { slot.err = '이 달의 그룹웨어 일정을 읽지 못했습니다'; logError('home.railSched', e && e.message); }).finally(() => {
      slot.busy = false; slot.at = Date.now();
      if (owner === currentKey && S.view === 'home' && typeof homeRailPaint === 'function') homeRailPaint();
    });
    return slot;
  }
  // v1.152 홈의 내 근태 칸. 예전에는 휴가·출장·교육이 '부서 근태 달력' 자료(S.team)에만 의존해, 그 조회가 실패·지연·권한 없음이면 내 근태도 같이 사라졌다.
  const homeMineRow = x => x.kind === 'swap' ? {from: '', to: '', label: x.label, allDay: true, kind: 'etc'} : {from: x.time ? x.time.slice(0, 5) : '', to: x.time ? x.time.slice(6) : '', label: x.label + (x.place ? ' · ' + x.place : ''), allDay: !x.time, kind: 'away', ...(x.place ? {place: x.place} : {}), ...(x.reason ? {reason: x.reason} : {})};
  function homeMineFromApps(d8) {
    try {
      const apps = S.appsC && S.appsC.user === currentKey && S.appsC.data;
      if (!apps || !apps.me || !Array.isArray(apps.apps) || typeof R.expandPlanned !== 'function') return [];
      const rows = R.expandPlanned(apps.apps, {fromYmd: d8, toYmd: d8, todayYmd: R.kstNow(new Date()).date.replace(/-/g, ''), meCd: apps.me, includePast: true}).filter(r => r.mine);
      const cal = R.buildTeamCalendar(rows, new Date(), apps.idx);
      return (cal.byDate[d8] || []).filter(x => x.mine && x.kind !== 'ot');
    } catch (e) { logError('home.mine', e.message); return []; }
  }
  // 다른 날 보기: 그날의 내 그룹웨어 일정·승인 시간외·내 휴가·출장과 부서 자리 비움(오늘 카드와 같은 기준). 자원 예약은 오늘만 읽는다.
  function homeRailOtherDay(d8) {
    const out = {timeline: [], away: [], overtime: [], holidays: [], otUnknown: true, teamUnknown: true, unknown: true};
    const schedule = S.raw && S.raw.data && S.raw.data.schedule;
    const start = String(schedule && schedule.start || '').replace(/-/g, '').slice(0, 8), end = String(schedule && schedule.end || '').replace(/-/g, '').slice(0, 8);
    const inRange = !!(schedule && Array.isArray(schedule.events) && start && end && d8 >= start && d8 <= end);
    const month = inRange ? null : homeRailFetch(d8.slice(0, 6));
    const src = inRange ? schedule : month && !month.busy && !month.err ? month : null;
    out.loading = !!(month && month.busy); out.loadErr = month && month.err ? month.err : '';
    out.unknown = !src;
    if (!out.unknown) {
      out.holidays = (Array.isArray(src.holidays) ? src.holidays : []).filter(h => String(h.date || '').replace(/-/g, '').slice(0, 8) === d8);
      for (const e of src.events) {
        const s = String(e.start || ''), z = String(e.end || e.start || '');
        if (s.slice(0, 8) <= d8 && z.slice(0, 8) >= d8) {
          const first = s.slice(0, 8) === d8, last = z.slice(0, 8) === d8, all = !!e.allDay || (!first && !last);
          out.timeline.push({from: all ? '' : first ? s.slice(8, 10) + ':' + s.slice(10, 12) : '00:00', to: all || z.length < 12 ? '' : last ? z.slice(8, 10) + ':' + z.slice(10, 12) : '24:00', label: e.title, allDay: all, kind: 'etc'});
        }
      }
    }
    out.gwN = out.timeline.length;
    const apps = S.appsC && S.appsC.user === currentKey && S.appsC.data;
    out.otUnknown = !apps || !apps.me || !Array.isArray(apps.apps);
    out.overtime = !out.otUnknown && typeof R.homeOvertime === 'function' ? R.homeOvertime(apps.apps, {date: d8, me: apps.me}) : [];
    for (const ot of out.overtime) out.timeline.push({from: homeMinHm(ot.from), to: homeMinHm(Math.min(ot.end, 1440)), label: ot.label + (ot.end > 1440 ? ' (다음 날 종료)' : ''), allDay: false, kind: 'ot'});
    for (const ot of (!out.otUnknown && typeof R.homeOvertimePending === 'function' ? R.homeOvertimePending(apps.apps, {date: d8, me: apps.me}) : [])) out.timeline.push({from: homeMinHm(ot.from), to: homeMinHm(Math.min(ot.end, 1440)), label: ot.label + ' (결재 중)' + (ot.end > 1440 ? ' (다음 날 종료)' : ''), allDay: false, kind: 'otp'});
    const team = (S.team || {})[d8.slice(0, 6)];
    out.teamUnknown = !(team && !team.busy && !team.err && team.cal && team.cal.byDate);
    if (!out.teamUnknown) {
      const day = team.cal.byDate[d8] || [];
      for (const x of day) if (x.mine && x.kind !== 'ot') out.timeline.push(homeMineRow(x));
      let aw = day.filter(x => x.kind === 'leave' || x.kind === 'trip' || ((x.kind === 'ot' || x.kind === 'swap') && !x.mine));
      const dp = typeof effDept === 'function' ? effDept(team.cal.depts) : '';
      if (dp) aw = aw.filter(x => x.dept === dp);
      out.away = aw;
    } else for (const x of homeMineFromApps(d8)) out.timeline.push(homeMineRow(x));
    return out;
  }
  // v1.204 근무가 끝났거나 쉬는 날이면 오늘 띠 아래에 다음 근무일을 한 줄로 미리 알린다. 이미 읽어 둔 일정·근태만 쓰고, 모르는 값은 모른다고 적는다.
  function homeNextDayNote() {
    if (typeof R.homeNextWorkday !== 'function') return '';
    const t = R.kstNow(new Date()).date, y = +t.slice(0, 4);
    const nx = R.homeNextWorkday(t, typeof R.workHoursKrHolidays === 'function' ? R.workHoursKrHolidays(`${y}0101`, `${y + 1}0131`) : []);
    if (!nx) return '';
    if (nx.d8.slice(0, 6) !== t.replace(/-/g, '').slice(0, 6)) try { if (typeof ensureTeam === 'function') ensureTeam(nx.d8.slice(0, 6)); } catch (e) { logError('home.next', e.message); } // 월말에는 다음 달 직원 근태도 읽어 둔다
    const v = homeRailOtherDay(nx.d8), mine = v.timeline.length - (v.gwN || 0);
    const away = new Set(v.away.filter(x => x && !x.mine && x.kind !== 'ot' && x.kind !== 'swap').map(x => x.emp || x.name)).size;
    const txt = [v.unknown ? '그룹웨어 일정 확인 전' : `그룹웨어 일정 ${v.gwN}건`, mine ? `내 근태 ${mine}건` : '', v.teamUnknown ? '자리 비움 확인 전' : `자리 비움 ${away}명`].filter(Boolean).join(' · ');
    return `<span class="hm-nextday">다음 근무일 <b>${esc(nx.label)}</b> ${esc(txt)} <button type="button" class="hm-link" data-act="homeRailTo" data-v="${nx.off}">미리 보기</button></span>`;
  }
  // 하루 띠(v1.82 일정 그래프): 줄마다 '내 일정 · 자원 · 부서 사람'을 같은 시간 눈금 위에 놓는다. 칸을 누르면 아래에 자세히와 다음 동작,
  // 내 일정 줄의 빈 곳이나 '빈 시간'을 누르면 그 시각으로 자원 예약을 준비한다. ‹ › 로 앞으로 6일까지 넘겨 본다.
  // 마우스를 올린 자리의 시각·일정은 home/home-rail.js가 띠 위에 보여 준다. 일정이 0건이어도 띠는 그린다(지금 시각과 빈 시간이 보이게).
  function homeRailHtml(d, day) {
    homeRailLast = {d, day, gaps: []};
    if (!d.loaded || typeof R.homeDayRail !== 'function') return ''; // v1.152 그룹웨어 일정(회의·행사) 조회가 안 돼도 내 시간외·근태 띠는 그린다
    const t8 = R.kstNow(new Date()).date.replace(/-/g, ''), max = homeRailMax(), off = homeRailOff(), today = !off, d8 = today ? t8 : homeD8(t8, off);
    const v = today ? {timeline: d.timeline || [], away: d.away || [], overtime: d.overtime || [], otUnknown: !!d.otUnknown, teamUnknown: !!(d.teamUnknown || d.teamLoading || d.teamError), unknown: !!d.scheduleUnknown} : homeRailOtherDay(d8);
    const di = today && day ? day : typeof R.homeDayInfo === 'function' ? R.homeDayInfo({date: `${d8.slice(0, 4)}-${d8.slice(4, 6)}-${d8.slice(6)}`, holidays: v.holidays || []}) : null;
    const restDay = !!(di && (di.weekend || di.holiday));
    const nowMin = today ? homeNowMin() : -1;
    const overtime = v.overtime;
    const activeOt = overtime.filter(x => x.end > Math.max(0, nowMin));
    const otEnd = activeOt.length ? Math.max(...activeOt.map(x => x.end)) : 0;
    const wh = hmWh(), useOtEnd = activeOt.length > 0 && (restDay || otEnd >= wh.endMin);
    const end = useOtEnd ? otEnd : wh.endMin;
    // v1.147: 늦어도 22시까지 보이고(그 뒤 일정·시간외·지금 시각이 있으면 24시까지), 퇴근 뒤 일정도 칸으로 보인다.
    const {startH, endH} = R.homeRailHours(v.timeline, {startMin: wh.startMin, workEndMin: end, nowMin});
    const opt = {nowMin, startH, endH, workEndMin: useOtEnd || wh.custom ? end : null};
    const r = R.homeDayRail(v.timeline, opt);
    const S0 = startH * 60, span = (endH - startH) * 60, P = m => +(((Math.min(endH * 60, Math.max(S0, m)) - S0) / span) * 100).toFixed(2);
    // 줄: 내 일정(늘) · 자원(오늘, 예약이 있을 때) · 부서 사람(자리 비움, 4명까지)
    const lanes = [{k: 'm', name: '내 일정', kind: '그룹웨어 일정', r, main: true}];
    if (today && (d.resources || []).length) lanes.push({k: 'r', name: '자원', kind: '자원 예약 (직원 전체)', r: R.homeDayRail(d.resources, opt)});
    // 직원 번호가 있으면 번호로 묶고, 없을 때만 이름·부서로 묶는다. 서로 다른 동명이인은 합치지 않는다.
    const people = [];
    for (const x of (v.away || []).filter(x => x && !x.mine)) {
      const key = x.emp ? 'id:' + String(x.emp) : 'name:' + String(x.name || '') + '\u0000' + String(x.dept || '');
      let person = people.find(p => p.key === key);
      if (!person) { person = {key, name: String(x.name || ''), items: []}; people.push(person); }
      person.items.push(x);
    }
    const shown = homeRailSt.allPeople ? people : people.slice(0, 4); // v1.153 4명에서 말없이 잘리던 것: '외 N명'을 눌러 모두 펼친다
    shown.forEach((person, i) => {
      const entries = person.items.map(x => {
        const t = String(x.time || ''), label = String(x.label || '').replace(/^(관내|관외)/, '').trim() || '자리 비움';
        return {from: t.slice(0, 5), to: t.slice(6, 11), label, allDay: !t, kind: x.kind === 'ot' || x.kind === 'swap' ? 'car' : 'away', place: x.place || '', reason: x.reason || ''}; // 근무하는 사람은 부재가 아니라 근무(초록)로
      });
      const rr = R.homeDayRail(entries, opt);
      for (const it of entries.filter(x => x.allDay)) rr.blocks.push({left: 0, width: 100, label: it.label, time: '종일', kind: it.kind, done: false, ...(it.place ? {place: it.place} : {}), ...(it.reason ? {reason: it.reason} : {})});
      // 같은 시간대의 항목은 한 칸으로 묶되, 부재와 근무가 함께 있으면 둘 다 알린다.
      const merged = [];
      for (const b of rr.blocks.sort((a, z) => a.left - z.left || z.width - a.width)) {
        const prev = merged[merged.length - 1];
        if (!prev || b.left >= prev.left + prev.width - 0.001) { merged.push({...b, labels: [b.label], times: [b.time], details: [b.label + ' ' + b.time], places: b.place ? [b.place] : [], reasons: b.reason ? [b.reason] : []}); continue; }
        if (prev.kind !== b.kind) prev.mixed = true;
        prev.width = Math.max(prev.left + prev.width, b.left + b.width) - prev.left;
        if (!prev.labels.includes(b.label)) prev.labels.push(b.label);
        prev.times.push(b.time);
        if (!prev.details.includes(b.label + ' ' + b.time)) prev.details.push(b.label + ' ' + b.time);
        if (b.place && !prev.places.includes(b.place)) prev.places.push(b.place);
        if (b.reason && !prev.reasons.includes(b.reason)) prev.reasons.push(b.reason);
        prev.done = prev.done && b.done;
      }
      rr.blocks = merged.map(b => {
        const timed = b.times.filter(t => t !== '종일').map(t => t.split('~').map(homeHmMin));
        const time = b.times.includes('종일') ? '종일' : homeMinHm(Math.min(...timed.map(t => t[0]))) + '~' + homeMinHm(Math.max(...timed.map(t => t[1])));
        return {...b, time, label: b.labels.join(' · '), detail: b.details.join(' · '), place: b.places.join(' · '), reason: b.reasons.join(' · ')};
      });
      lanes.push({k: 'a' + i, name: person.name, r: rr, person: true});
    });
    const schedKnown = !(v.unknown || v.loading || v.loadErr); // 일정을 못 읽었는데 빈 시간을 계산하면 하루가 통째로 비어 보인다
    const gaps = schedKnown && !restDay && off >= 0 && typeof R.homeFreeGaps === 'function' ? R.homeFreeGaps(v.timeline, {startMin: wh.startMin, endMin: wh.endMin, nowMin: today ? nowMin : null}).slice(0, 6) : [];
    homeRailLast.gaps = gaps;
    const sel = homeRailSt.sel, canRes = typeof allowed !== 'function' || allowed('resource');
    const state = (from, to) => !today ? '' : to <= nowMin ? '지남' : from <= nowMin ? '진행 중' : homeDur(from - nowMin) + ' 뒤';
    // v1.148 겹치는 칸(예: 11~21시 출장과 18~21시 연장근무)은 한 줄에 겹쳐 그리면 아래 것이 가려졌다. 겹치면 줄을 나눠 위아래로 쌓는다(칸 순번·누르기는 그대로).
    const stackRows = bl => { const idx = bl.map((b, i) => i).sort((x, y) => bl[x].left - bl[y].left || bl[y].width - bl[x].width), ends = [], row = new Array(bl.length).fill(0); for (const i of idx) { const b = bl[i]; let k = ends.findIndex(e => e <= b.left + 0.001); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = b.left + b.width; row[i] = k; } return {row, rows: Math.max(1, ends.length)}; };
    const blockKind = (L, b) => L.person ? (b.mixed ? '자리 비움·근무' : b.kind === 'car' ? '근무' : '자리 비움') : L.main ? (b.kind === 'ot' ? '승인된 시간외·휴일근무' : b.kind === 'otp' ? '결재 중인 시간외·휴일근무' : b.kind === 'away' ? '내 휴가·출장' : L.kind) : L.kind;
    const blockHtml = (L, b, i) => {
      const st = L.stack, rowStyle = st && st.rows > 1 ? `;top:calc(${(st.row[i] * 100 / st.rows).toFixed(2)}% + 2px);bottom:calc(${(100 - (st.row[i] + 1) * 100 / st.rows).toFixed(2)}% + 2px)` : '';
      const id = L.k + '.' + i, on = sel === id, tip = (b.time === '종일' ? '종일 ' : b.time + ' ') + (L.person ? L.name + ' ' : '') + b.label;
      const hoverRows = [['이름', L.person ? L.name : ''], ['근태명', b.label], ['장소', b.place || ''], ['내용', b.reason || '']].filter(([, val]) => val);
      const hover = hoverRows.length ? `<span class="dr-hover-card" role="tooltip">${hoverRows.map(([k, val]) => `<span><b>${esc(k)}</b>${esc(val)}</span>`).join('')}</span>` : '';
      return `<button type="button" class="dr-b dr-${b.kind}${b.done ? ' dr-done' : ''}${b.width >= 24 ? ' dr-wide' : ''}${on ? ' on' : ''}" style="left:${b.left}%;width:${b.width}%;--i:${i}${rowStyle}" data-act="homeRailSel" data-v="${esc(id)}" data-tip="${esc(tip)}" aria-pressed="${on}" aria-label="${esc(blockKind(L, b) + ', ' + tip + (b.done ? ' (지남)' : ''))}"><span class="dr-bt">${esc(b.label)}</span>${hover}</button>`;
    };
    // v1.83 다듬기: 줄마다 둥근 자기 띠(시간 눈금 선 포함). 내 일정 줄에만 점심 빗금과 빈 시간(누를 수 있는 점선 칸)을 놓는다.
    const gapHtml = (g, i) => { const a = P(homeHmMin(g.from)), w = +(P(homeHmMin(g.to)) - a).toFixed(2), on = sel === 'g.' + i; return `<button type="button" class="dr-gap${on ? ' on' : ''}${w >= 14 ? ' dr-wide' : ''}" style="left:${a}%;width:${w}%" data-act="homeRailSel" data-v="g.${i}" data-tip="${esc(g.from + '~' + g.to + ' 빈 시간')}" aria-label="${esc('빈 시간 ' + g.from + '~' + g.to)}"></button>`; };
    // 좁은 칸(너비 24% 미만)은 칸 안에 글자가 들어가지 않으므로, 이웃 칸과 겹치지 않는 쪽 빈자리에 이름을 옆에 적는다. 이웃도 좁은 칸이면 사이 빈자리를 반씩 나눈다(서로 겹치지 않게).
    // 자리가 10% 미만이면 생략한다(칸을 누르면 자세히가 나온다).
    const narrowCaps = L => {
      const idOf = i => L.k + '.' + i;
      const bs = L.r.blocks.map(b => ({b, l: Math.max(0, Math.min(100, b.left)), e: Math.max(0, Math.min(100, b.left + b.width)), narrow: b.width < 24 && !!String(b.label || '').trim()}));
      return bs.map((x, i) => {
        if (!x.narrow) return '';
        const others = bs.filter((_, j) => j !== i && (!L.stack || L.stack.row[j] === L.stack.row[i])); // 줄이 다른 칸은 이웃이 아니다
        const pv = others.filter(o => o.e <= x.l + 0.01).sort((p, q) => q.e - p.e)[0], nx = others.filter(o => o.l >= x.e - 0.01).sort((p, q) => p.l - q.l)[0];
        const lr = +((x.l - (pv ? pv.e : 0)) / (pv && pv.narrow ? 2 : 1)).toFixed(2), rr = +(((nx ? nx.l : 100) - x.e) / (nx && nx.narrow ? 2 : 1)).toFixed(2);
        if (Math.max(rr, lr) < 10) return '';
        const k = `dr-cap dr-cap-${rr >= lr ? 'r' : 'l'} dr-cap-${esc(x.b.kind)}" data-for="${idOf(i)}`;
        return rr >= lr ? `<span class="${k}" style="left:${x.e}%;max-width:${rr}%" aria-hidden="true">${esc(x.b.label)}</span>` : `<span class="${k}" style="right:${+(100 - x.l).toFixed(2)}%;max-width:${lr}%" aria-hidden="true">${esc(x.b.label)}</span>`;
      }).join('');
    };
    const laneHtml = L => { L.stack = stackRows(L.r.blocks); return `<div class="dr-lane${L.main ? ' dr-lane-m' : ''}"><span class="dr-lk"${L.person ? ` title="${esc(L.name)}"` : ''}>${esc(L.person ? L.name.slice(0, 4) : L.name)}</span><div class="dr-track" style="${L.stack.rows > 1 ? `height:${(L.main ? 38 : 26) + (L.stack.rows - 1) * 24}px` : ''}"${L.main ? ` data-act="homeRailAt" data-v="${esc(d8)}" title="빈 곳을 누르면 그 시각을 고릅니다"` : ''}>${L.main ? `<i class="dr-lunch" style="left:${r.lunch.left}%;width:${r.lunch.width}%" aria-hidden="true"></i>${gaps.map(gapHtml).join('')}` : ''}${L.r.blocks.map((b, i) => blockHtml(L, b, i)).join('')}${narrowCaps(L)}</div></div>`; };
    // 고른 것: 칸(줄.순번) · 빈 시간(g.순번) · 내 일정 줄의 한 시각(t.분)
    const [sk, si] = String(sel || '').split('.');
    let pick = '', band = null;
    const resBtn = (a, z) => canRes ? `<button type="button" class="hm-link" data-act="homeRailRes" data-v="${esc(d8)}" data-s="${esc(a)}" data-e="${esc(z)}">이 시간 자원 예약</button>` : '';
    const calBtn = () => ''; // v1.188: 달력에서 보기 버튼 삭제(사용자 요청)
    const pickBox = (kind, title, sub, acts) => `<div class="dr-pick" role="status"><div class="dr-pick-b"><span class="dr-pick-k">${esc(kind)}</span><b>${esc(title)}</b>${sub ? `<span class="dr-pick-s">${esc(sub)}</span>` : ''}</div><div class="dr-pick-a">${acts}<button type="button" class="dr-pick-x" data-act="homeRailSel" data-v="" aria-label="자세히 닫기">닫기</button></div></div>`;
    if (sk === 'g' && gaps[+si]) {
      const g = gaps[+si], a = homeHmMin(g.from), z = Math.min(homeHmMin(g.to), a + 60);
      band = [a, homeHmMin(g.to)];
      pick = pickBox('빈 시간', `${g.from}~${g.to} 비어 있음`, `${homeDur(g.min)} · 그룹웨어 일정 기준${today ? '' : ' · ' + (di ? di.label : '')}`, resBtn(g.from, homeMinHm(z)) + calBtn('달력에서 보기'));
    } else if (sk === 't' && /^\d+$/.test(si || '')) {
      const m = +si, z = m + 30, past = today && z <= nowMin, lunch = m >= 720 && m < 780, outWork = m < wh.startMin || m >= wh.endMin;
      band = [m, z];
      pick = pickBox('고른 시각', `${homeMinHm(m)}~${homeMinHm(z)}`, past ? '지난 시각입니다' : lunch ? '점심시간입니다' : outWork ? `기본 근무 시간(${wh.start}~${wh.end}) 밖입니다` : '이 시각에는 그룹웨어 일정이 없습니다', (past ? '' : resBtn(homeMinHm(m), homeMinHm(z))) + calBtn('달력에서 보기'));
    } else if (sk) {
      const L = lanes.find(x => x.k === sk), b = L && L.r.blocks[+si];
      if (b) {
        const [fa, za] = b.time === '종일' ? [S0, endH * 60] : b.time.split('~').map(homeHmMin);
        band = [fa, za];
        const meta = [b.time === '종일' ? '종일' : b.time, b.time === '종일' ? '' : state(fa, za)].filter(Boolean);
        const details = L.person && b.details && b.details.length > 1 ? b.details : [b.time === '종일' ? b.label + ' 종일' : b.label + ' ' + b.time];
        const detailRows = [
          L.person ? ['이름', L.name] : [],
          ['구분', blockKind(L, b)],
          ['근태명', b.label],
          ['시간', details.join(' · ')],
          b.place ? ['장소', b.place] : [],
          b.reason ? ['내용', b.reason] : []
        ].filter(x => x.length);
        pick = pickBox(blockKind(L, b), b.label, '', L.k === 'r' ? (canRes ? `<button type="button" class="hm-link" data-act="homeRailRes" data-v="${esc(d8)}" data-s="" data-e="">자원 예약 보기</button>` : '') : calBtn(L.person ? '근태 달력에서 보기' : '달력에서 보기'));
        pick = pick.replace('</div><div class="dr-pick-a">', `<dl class="dr-pick-details">${detailRows.map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl></div><div class="dr-pick-a">`);
      }
    }
    const dayName = today ? '오늘' : off === 1 ? '내일' : off === 2 ? '모레' : off === -1 ? '어제' : off === -2 ? '그제' : off > 0 ? `${off}일 뒤` : `${-off}일 전`;
    const dl = `${+d8.slice(4, 6)}/${+d8.slice(6)}${di && di.dow ? `(${di.dow})` : ''}`;
    const iso = `${d8.slice(0, 4)}-${d8.slice(4, 6)}-${d8.slice(6)}`;
    const pickDay = typeof dateField === 'function' ? dateField('hmRailDate', iso, '볼 날', {cls: 'dr-date'}) : `<b class="dr-day">${esc(dl)}</b>`;
    const nav = `<div class="dr-top"><div class="dr-nav" role="group" aria-label="볼 날 고르기"><button type="button" class="dr-nb" data-act="homeRailDay" data-v="-1" aria-label="전날 보기"${off > -HOME_RAIL_SPAN ? '' : ' disabled'}>‹</button>${pickDay}<button type="button" class="dr-nb" data-act="homeRailDay" data-v="1" aria-label="다음 날 보기"${off < HOME_RAIL_SPAN ? '' : ' disabled'}>›</button><span class="dr-rel${today ? ' on' : ''}" aria-live="polite">${esc(dayName)}</span>${off ? '<button type="button" class="hm-link dr-back" data-act="homeRailDay" data-v="0">오늘로</button>' : ''}</div><div class="dr-lg" aria-hidden="true"><span><i class="dr-lg-e"></i>일정</span><span><i class="dr-lg-a"></i>부재·시간외</span>${lanes.some(x => x.k === 'r') ? '<span><i class="dr-lg-c"></i>자원</span>' : ''}${gaps.length ? '<span><i class="dr-lg-f"></i>빈 시간</span>' : ''}</div></div>`;
    const notes = [];
    if (r.allDay.length) notes.push(`<span class="dr-allday"><i aria-hidden="true"></i>종일 <b>${esc(r.allDay.slice(0, 2).join(', '))}</b>${r.allDay.length > 2 ? ` 외 ${r.allDay.length - 2}건` : ''}</span>`);
    if (today) {
      if (r.next) notes.push(`<span>다음 일정 <b>${esc(r.next.label)}</b> ${homeDur(r.next.inMin)} 뒤</span>`);
      if (!d.otUnknown && (!restDay || overtime.length) && r.leftMin) notes.push(`<span>${useOtEnd ? '승인 시간외 종료' : '기본 근무 종료'}까지 <b>${homeDur(r.leftMin)}</b>${useOtEnd ? ` (예정 ${esc(String(Math.floor(end / 60) % 24).padStart(2, '0') + ':' + String(end % 60).padStart(2, '0'))}${end >= 1440 ? ' 다음 날' : ''})` : ` (${wh.end} 기준)`}</span>`);
      if (d.otUnknown) notes.push('<span>시간외 신청 확인 중 또는 조회 불가</span>');
      if (restDay || nowMin >= end) notes.push(homeNextDayNote());
    } else {
      if (v.loading) notes.push('<span>이 날의 그룹웨어 일정을 불러오는 중입니다</span>');
      else if (v.loadErr) notes.push(`<span>${esc(v.loadErr)}</span>`);
      else if (v.unknown) notes.push('<span>이 날의 그룹웨어 일정은 아직 읽지 않았습니다</span>');
      else if (!r.blocks.length && !r.allDay.length) notes.push('<span>시간이 정해진 일정이 없습니다</span>');
      if (restDay) notes.push(`<span>${di.weekend ? '주말입니다' : `그룹웨어 휴일 기록: ${esc(di.holiday)}`}</span>`);
      if (v.teamUnknown) notes.push('<span>부서 자리 비움은 아직 확인하지 못했습니다</span>');
      notes.push('<span>자원 예약은 오늘만 보여 드립니다</span>');
    }
    if (people.length > 4) notes.push(`<button type="button" class="hm-link hm-btn" data-act="homeRailPeople" aria-expanded="${!!homeRailSt.allPeople}">${homeRailSt.allPeople ? '4명만 보기' : `외 ${people.length - 4}명 모두 보기`}</button>`);
    if (r.outside) notes.push(`<span>이 시간대 밖 일정 ${r.outside}건</span>`);
    const free = gaps.length ? `<div class="dr-free"><span class="dr-free-k">${today ? '남은 빈 시간' : '빈 시간'}</span>${gaps.slice(0, 3).map((g, i) => `<button type="button" class="dr-fc${sel === 'g.' + i ? ' on' : ''}" data-act="homeRailSel" data-v="g.${i}" aria-pressed="${sel === 'g.' + i}">${esc(g.from)}~${esc(g.to)}</button>`).join('')}${gaps.length > 3 ? `<span class="dr-free-m">외 ${gaps.length - 3}곳</span>` : ''}</div>` : restDay || (today && nowMin >= wh.endMin) ? '' : `<div class="dr-free"><span class="dr-free-k">빈 시간</span><span class="dr-free-m">${schedKnown ? '근무 시간 안에 30분 넘게 빈 곳이 없습니다' : '일정을 확인하지 못해 빈 시간을 계산하지 않았습니다'}</span></div>`;
    const tl = !today && typeof R.homeTimelineCompact === 'function' ? R.homeTimelineCompact(v.timeline, 30) : null;
    const list = tl && tl.rows.length ? `<ul class="hm-tl">${tl.rows.map(x => `<li class="hm-tl-${esc(x.kind)}"><span class="hm-tl-t">${x.allDay ? '종일' : esc(x.from) + (x.to ? '~' + esc(x.to) : '')}</span><span class="hm-tl-l">${esc(x.label)}</span></li>`).join('')}</ul>${tl.more ? `<div class="hm-more">외 ${tl.more}건</div>` : ''}` : '';
    const over = `<div class="dr-over" aria-hidden="true">${today ? `<i class="dr-veil" id="drPast" style="width:${r.now.left}%"></i>` : ''}${band ? `<i class="dr-band" style="left:${P(band[0])}%;width:${Math.max(0.6, +(P(band[1]) - P(band[0])).toFixed(2))}%"></i>` : ''}${today && r.now.inRange ? `<div class="dr-now${r.now.edge ? ' dr-edge-' + r.now.edge : ''}" id="drNow" style="left:${r.now.left}%"><b><span class="dr-hm">${esc(r.now.label)}</span><span class="dr-ss"></span></b></div>` : ''}<div class="dr-hover" id="drHover" hidden><b></b></div></div>`;
    return `<div class="dr dr2" id="dayRail" role="group" aria-label="${esc(`${dayName} ${dl} 시간표 (${startH}시부터 ${endH}시)`)}" data-sh="${startH}" data-eh="${endH}" style="--hrs:${endH - startH}">${nav}<div class="dr-body"><div class="dr-lanes">${lanes.map(laneHtml).join('')}</div>${over}<div class="dr-ticks" aria-hidden="true">${r.ticks.map((t, ti, all) => `<span class="dr-tick${t.h % 2 && ti && ti < all.length - 1 ? ' dr-odd' : ''}" style="left:${t.left}%">${t.h}</span>`).join('')}</div></div>${pick}${free}${notes.length ? `<div class="dr-note">${notes.join('')}</div>` : ''}${list}</div>`;
  }
  // 고른 칸만 바뀌면 하루 띠만 다시 그리고, 누른 단추로 초점을 돌려준다(홈 전체를 다시 그리지 않는다).
  // 좁은 칸 안에 글자가 실제로 들어가면(글자 너비 + 여백이 칸 너비 이하) 칸 안에 쓰고 옆 이름은 숨긴다. 너비는 화면에서 재야 하므로 그릴 때마다·창 크기가 바뀔 때 부른다.
  function homeRailFit(scope) {
    const rail = scope && (scope.id === 'dayRail' ? scope : scope.querySelector && scope.querySelector('#dayRail'));
    if (!rail) return;
    const caps = [...rail.querySelectorAll('.dr-cap')];
    rail.querySelectorAll('.dr-b:not(.dr-wide)').forEach(b => {
      const t = b.querySelector('.dr-bt');
      if (!t) return;
      const fit = t.scrollWidth + 8 <= b.clientWidth;
      b.classList.toggle('dr-fit', fit);
      caps.forEach(c => { if (c.dataset.for === b.dataset.v) c.hidden = fit; });
    });
  }
  function homeRailPaint(focusAct, focusV) {
    const box = $('#hmRailBox');
    if (!box || !homeRailLast) return;
    const html = homeRailHtml(homeRailLast.d, homeRailLast.day);
    if (typeof htmlSet === 'function') htmlSet(box, html); else box.innerHTML = html;
    const t = focusAct && [...box.querySelectorAll('[data-act]')].find(el => el.dataset.act === focusAct && (el.dataset.v || '') === (focusV || ''));
    if (t) t.focus({preventScroll: true});
  }
  HOME_ACTS.homeRailPeople = () => { homeRailSt.allPeople = !homeRailSt.allPeople; if (homeRailLast) { const box = $('#hmRailBox'); if (box) htmlSet(box, homeRailHtml(homeRailLast.d, homeRailLast.day)); } };
  HOME_ACTS.homeRailSel = (el, v) => {
    const id = String(v || '');
    const prev = homeRailSt.sel;
    homeRailSt.sel = !id || prev === id ? '' : id;
    homeRailPaint('homeRailSel', homeRailSt.sel || prev);
  };
  // 내 일정 줄의 빈 곳을 누르면: 그 시각이 빈 시간 안이면 그 빈 시간을, 아니면 30분 한 칸을 고른다.
  HOME_ACTS.homeRailAt = (el, v, e) => {
    if (!el || !e || typeof R.homeRailMinute !== 'function') return;
    const rail = el.closest('#dayRail'), box = el.getBoundingClientRect();
    if (!rail || !box.width) return;
    const sh = +rail.dataset.sh, eh = +rail.dataset.eh;
    const m = R.homeRailMinute(((e.clientX - box.left) / box.width) * 100, {startMin: sh * 60, endMin: eh * 60});
    const gi = ((homeRailLast && homeRailLast.gaps) || []).findIndex(g => m >= homeHmMin(g.from) && m < homeHmMin(g.to));
    homeRailSt.sel = gi >= 0 ? 'g.' + gi : 't.' + m;
    homeRailPaint('homeRailSel', '');
  };
  // 볼 날 바꾸기(‹ › 단추·날짜 고르기 공용). 그 달의 직원 근태와 그룹웨어 일정을 읽기 시작하고 띠만 다시 그린다.
  function homeRailGo(off, focusV) {
    homeRailSt.off = Math.min(Math.max(-HOME_RAIL_SPAN, off | 0), HOME_RAIL_SPAN);
    homeRailSt.sel = '';
    const d8 = homeD8(R.kstNow(new Date()).date.replace(/-/g, ''), homeRailSt.off);
    try { if (typeof ensureTeam === 'function') ensureTeam(d8.slice(0, 6)); } catch (err) { logError('home.rail', err.message); }
    if (typeof homePartialRefresh === 'function' && homePartialRefresh() && focusV !== undefined) {
      const nbs = [...root.querySelectorAll('#dayRail [data-act="homeRailDay"]')].filter(b => !b.disabled);
      const nb = nbs.find(b => b.dataset.v === String(focusV)) || nbs[0];
      if (nb) nb.focus({preventScroll: true});
    }
  }
  HOME_ACTS.homeRailDay = (el, v) => { const n = Number(v); homeRailGo(n === 0 ? 0 : homeRailOff() + (n < 0 ? -1 : 1), v); };
  HOME_ACTS.homeRailTo = (el, v) => { const n = Number(v); if (Number.isInteger(n)) homeRailGo(n, -1); };
  // 날짜 고르기(core/date-picker.js)가 숨은 칸 #hmRailDate에 값을 넣고 change를 보낸다. home/home-rail.js가 받아 여기로 넘긴다.
  function homeRailPickDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return;
    const t0 = Date.parse(R.kstNow(new Date()).date + 'T00:00:00Z'), t1 = Date.parse(iso + 'T00:00:00Z');
    if (Number.isFinite(t1)) homeRailGo(Math.round((t1 - t0) / 86400000));
  }
  HOME_ACTS.homeRailRes = (el, v) => {
    const d8 = String(v || ''), s = el && el.dataset ? el.dataset.s : '', e = el && el.dataset ? el.dataset.e : '';
    if (!/^\d{8}$/.test(d8)) return;
    if (typeof resPreset === 'function') resPreset(null, d8, /^\d{2}:\d{2}$/.test(s) ? s : '', /^\d{2}:\d{2}$/.test(e) ? e : '');
    if (go('resource') === false) { if (typeof calendarResetOffset === 'function') calendarResetOffset(); go('calendar'); }
  };

  // v1.23 인사 바로 아래: 먼저 할 일 한 건(그룹웨어·개인 ToDo 중 더 급한 것)과 '핵심 4' 줄(할 일 · 일정·예약 · 근태·연차 · 예산 집행).
  // 숫자는 홈에서 한 번만 나온다: 할 일 건수는 할 일 줄, 일정 수·자리 비움 수는 일정 줄, 남은 연차는 근태 줄, 결재·메일은 오른쪽 '챙겨 둘 것'.
  function homeTopHtml(d) {
    if (!d.loaded && S.error) return `<section class="hm-card hm-next" role="status">그룹웨어 자료를 읽지 못했습니다. 새로 고침 후 다시 확인하세요.</section>`;
    if (!d.loaded) return `<section class="hm3-core" aria-label="오늘 현황"><ul class="hm3-list">${'<li class="hm3-row hm-skel" aria-hidden="true"></li>'.repeat(4)}</ul></section>`;
    return homeFirstHtml(d) + homeCoreHtml(d) + (hmOff('signals') ? '' : homeSignalsHtml(d)) + (typeof homeBudgetHtml === 'function' && !hmOff('budget') ? homeBudgetHtml(d) : '');
  }
  const homePersonal = () => (typeof personalHomeDue === 'function' && typeof TD === 'object' && TD ? personalHomeDue() : null);
  // v1.210.3 홈의 [완료]·[내일로]: 저장이 끝나면 다음 할 일이 같은 자리로 올라오므로, 저장하는 동안과 그 직후(0.6초)에는 두 단추를 잠가 연달아 누른 것이 다음 할 일에 닿지 않게 한다. 저장은 할 일 화면과 같은 처리기(tdToggle·tdLater)가 한다.
  let homeTdBusy = '';
  HOME_ACTS.homeTd = async (el, v, e) => {
    const id = el && el.dataset && el.dataset.id, kind = v === 'later' ? 'later' : 'done';
    if (!id || homeTdBusy) return;
    const inside = !!(typeof root === 'object' && root && root.activeElement && root.activeElement.closest && root.activeElement.closest('.hm-next'));
    const pause = ms => new Promise(r => setTimeout(r, ms));
    homeTdBusy = kind + ':' + id; homePartialRefresh();
    try {
      await HOME_ACTS[kind === 'later' ? 'tdLater' : 'tdToggle'](el, '', e);
      for (let i = 0; i < 300 && typeof TD === 'object' && TD && TD.laterBusy; i++) await pause(100);
      await pause(600);
    } catch (err) { logError('home.td', err.message); }
    finally { homeTdBusy = ''; homePartialRefresh(); if (inside) { const b = $('.hm-next [data-act="tdSel"], .hm-next [data-act="homeNext"]'); if (b) b.focus({preventScroll: true}); } }
  };
  // 먼저 할 일 한 건: 그룹웨어 기한 지남·급함(다른 사람이 기다리는 일) → 개인 기한 지남 → 개인 오늘 마감 → 그룹웨어 나머지 순서.
  function homeFirstHtml(d) {
    const day = R.kstNow(new Date()).date;
    const p = homePersonal();
    const gwRows = d.mine.map(x => ({key: x.key, title: x.title, headline: x.headline, area: x.area, state: stateOf(x), deadline: x.deadline && x.deadline.date ? x.deadline.date.slice(5) + (x.deadline.time ? ' ' + x.deadline.time : '') : ''}));
    const next = R.homeNextAction(gwRows);
    const tone = s => (s === 'overdue' || s === 'urgent' ? 'urgent' : 'todo');
    const picked = next && d.mine.find(x => x.key === next.key);
    const nextLabel = picked?.type === 'mail' ? '메일 읽기' : picked?.area === '결재' ? '결재 문서 열기' : picked?.area === '근태' ? '근태 기록 확인' : '업무 상세 보기';
    const reason = next && (next.state === 'overdue' ? '기한이 지났습니다' : picked?.deadline?.date === day ? '오늘 마감입니다' : next.state === 'urgent' && picked?.deadline?.dday === 1 ? '내일 마감입니다' : ({pending: '내 결재가 대기 중입니다', rejected: '내 문서가 반려되었습니다', conflict: '기한과 일정이 겹칩니다'}[picked?.base] || ({urgent: '우선 확인이 필요한 업무입니다', todo: '내가 처리할 그룹웨어 업무입니다', check: '확인이 필요합니다', confirm: '처리 여부를 확인해야 합니다'}[next.state])));
    const fu = skip => {
      const f = typeof R.homeFollowUps === 'function' ? R.homeFollowUps({gw: gwRows, late: p ? p.late : [], today: p ? p.today : [], skip}) : {rows: [], more: 0};
      if (!f.rows.length) return '';
      const md = s => String(s).replace(/^0?(\d+)-0?(\d+)/, '$1/$2');
      const li = f.rows.map(x => {
        const tag = x.state === 'late' ? `${md(x.due)} 기한 지남` : x.state === 'today' ? '오늘 마감' : x.due ? `기한 ${md(x.due)}` : x.state === 'urgent' ? '' : STATE_NAME[x.state] || ''; // '급함'은 묶음 머리에 한 번만 쓴다
        return `<li><button type="button" class="hm-next-r" ${x.src === 'gw' ? `data-act="homeNext" data-v="${esc(x.id)}"` : `data-act="tdSel" data-id="${esc(x.id)}"`}><span class="hm-next-rk">${x.src === 'gw' ? '그룹웨어' : '개인'}</span><span class="hm-next-rt" title="${esc(x.title)}">${esc(x.title)}</span><span class="hm-next-rs${['late', 'overdue', 'urgent'].includes(x.state) ? ' hot' : ''}">${esc(tag)}</span></button></li>`;
      }).join('');
      return `<div class="hm-next-more"><span class="hm-next-mk">이어서 볼 일(급한 것부터)${f.more ? ` · 외 ${f.more}건은 할 일 목록에` : ''}</span><ul class="hm-next-l">${li}</ul></div>`;
    };
    const pick = next && ['overdue', 'urgent'].includes(next.state) ? 'gw' : p && p.late.length ? 'late' : p && p.today.length ? 'today' : next ? 'gw' : '';
    if (pick === 'late' || pick === 'today') {
      const t = pick === 'late' ? p.late[0] : p.today[0];
      return `<section class="hm-card hm-next hm-next-p" aria-label="먼저 할 일"><div class="hm-card-h"><h2 class="hm-card-k">먼저 할 일 · 개인 할 일</h2><span class="hm-badge hm-tone-urgent">${pick === 'late' ? '기한 지남' : '오늘 마감'}</span></div><div class="hm-next-b"><div class="hm-next-t" title="${esc(t.title)}">${typeof todoTitleHtml === 'function' ? todoTitleHtml(t) : esc(t.title)}</div><div class="hm-next-s">${esc(typeof R.homeDueText === 'function' ? R.homeDueText(t.due, day) : t.due || '')}</div></div><div class="hm-next-a"><button class="ch-btn ch-btn-primary" data-act="tdSel" data-id="${esc(t.id)}">개인 할 일 열기</button>${t.canProgress ? `<button type="button" class="hm-link" data-act="homeTd" data-v="done" data-id="${esc(t.id)}"${homeTdBusy ? ' disabled' : ''} aria-label="완료 처리: ${esc(t.title)}">${homeTdBusy === 'done:' + t.id ? '저장 중…' : '완료'}</button>` : ''}${t.readonly ? '' : `<button type="button" class="hm-link" data-act="homeTd" data-v="later" data-id="${esc(t.id)}"${homeTdBusy ? ' disabled' : ''} aria-label="기한을 내일로: ${esc(t.title)}">${homeTdBusy === 'later:' + t.id ? '저장 중…' : '내일로'}</button>`}<button class="hm-link" data-act="homeOpenToday">할 일 목록 보기</button></div>${fu('my:' + t.id)}</section>`;
    }
    const emptyTail = d.taskGaps ? '일부 자료를 읽지 못해 전체 할 일을 확인할 수 없습니다.' : d.refN ? `부서 참고 공문 ${d.refN}건이 등록되어 있습니다.` : p && p.known ? '오늘까지인 개인 ToDo도 없습니다.' : '개인 ToDo는 할 일 목록에서 확인하세요.';
    return pick === 'gw'
      ? `<section class="hm-card hm-next" aria-label="먼저 할 일"><div class="hm-card-h"><h2 class="hm-card-k">먼저 할 일 · 그룹웨어</h2><span class="hm-badge hm-tone-${tone(next.state)}">${esc(STATE_NAME[next.state] || '')}</span></div><div class="hm-next-b"><div class="hm-next-t">${esc(next.title)}</div><div class="hm-next-s">${esc(reason)} · ${esc(next.deadline ? '기한 ' + next.deadline : '확인된 기한 없음')}<br>다음: ${esc(next.sub || '업무 상세 확인')}</div></div><div class="hm-next-a"><button class="ch-btn ch-btn-primary" data-act="homeNext" data-v="${esc(next.key)}">${nextLabel}</button><button class="hm-link" data-act="homeOpenToday">할 일 목록 보기</button></div>${fu('gw:' + next.key)}</section>`
      : `<section class="hm-card hm-next hm-next-ok" aria-label="먼저 할 일"><div class="hm-card-h"><h2 class="hm-card-k">${d.taskGaps ? '그룹웨어 업무를 모두 확인할 수 없습니다' : '현재 확인된 내 일 없음'}</h2></div><div class="hm-next-s">${S.lastRefresh ? esc(hhmm(S.lastRefresh)) + ' 조회 기준 · ' : ''}${emptyTail}</div></section>`;
  }
  // 핵심 4: 할 일·일정·근태는 줄로, 예산 집행(집행률 막대)과 연차(고리)는 home/home-cards.js의 카드로 보여 준다. 줄마다 요약 한 줄 + 주 동작 하나. 줄을 누르면 그 메뉴로 간다. 예산은 수집기가 이미 읽은 값만 쓴다(홈에서 새로 조회하지 않는다).
  function homeCoreHtml(d) {
    const p = homePersonal();
    const gap = d.taskGaps ? '확인된 ' : '';
    const todoTxt = [`그룹웨어 ${gap}처리·확인 ${d.mine.length}건${d.urgent ? `(바로 처리 ${d.urgent})` : ''}`, d.wait ? `기다리는 중 ${d.wait}건` : '', p ? p.text : ''].filter(Boolean).join(' · ') + (d.taskGaps ? ' (일부 자료 누락 가능)' : '');
    const teamGap = d.teamLoading || d.teamError || d.teamUnknown;
    const awayPeople = new Set(d.away.filter(x => x && !x.mine && x.kind !== 'ot' && x.kind !== 'swap').map(x => x.emp ? 'id:' + String(x.emp) : 'name:' + String(x.name || '') + '\u0000' + String(x.dept || ''))).size;
    const dutyPeople = new Set((d.away || []).filter(x => x && !x.mine && (x.kind === 'ot' || x.kind === 'swap')).map(x => x.emp ? 'id:' + String(x.emp) : 'name:' + String(x.name || ''))).size;
    const gwN = Number.isFinite(d.gwN) ? d.gwN : d.events.length, mineN = Math.max(0, d.events.length - gwN); // 내 외출·휴가를 '그룹웨어 일정'으로 세지 않는다
    const schedTxt = [d.scheduleUnknown ? '오늘 일정 일부 미확인' : `오늘 그룹웨어 일정 ${gwN}건`, mineN || teamGap || d.otUnknown ? `내 근태 ${mineN}건${teamGap || d.otUnknown ? ' (일부 미확인)' : ''}` : '', d.teamError ? '자리 비움 조회 실패' : d.teamLoading ? '자리 비움 확인 중' : d.teamUnknown ? '자리 비움 확인 불가' : `자리 비움 ${awayPeople}명`, dutyPeople ? `휴일·시간외 근무 ${dutyPeople}명` : '', d.resUnknown ? '' : `자원 예약 ${d.resources.length}건${d.resPartial ? '(일부 자원)' : ''}`].filter(Boolean).join(' · ');
    homeAttLast = {come: homeHm(d.attToday && d.attToday.come), leave: homeHm(d.attToday && d.attToday.leave), error: !d.attToday || !!d.attToday.error, workday: d.workday, remaining: null, check: d.attCheck, overtime: d.overtime || []};
    // v1.81: 출근 전에는 근태 줄이 비어 '근태 근태 열기'만 보였다. 근무 시간을 보이고, 연차 카드를 끈 경우에만 남은 연차를 함께 보인다.
    const whx = typeof hmWh === 'function' ? hmWh() : {start: '09:00', end: '18:00'};
    homeAttLast.hours = `${whx.start}~${whx.end}`;
    homeAttLast.remaining = hmOff('leave') ? (d.leave || '') : null;
    const att = typeof R.homeAttendanceLine === 'function' ? R.homeAttendanceLine({...homeAttLast, nowMin: homeNowMin()}) : {text: '', tone: 'info'};
    const bud = typeof R.homeBudgetLine === 'function' && typeof R.homeBudgetCards === 'function' ? R.homeBudgetLine({deadline: typeof R.budgetDeadline === 'function' && typeof R.kstNow === 'function' ? (p => R.budgetDeadline(p, typeof R.workHoursKrHolidays === 'function' ? R.workHoursKrHolidays(`${p.y}0101`, `${p.y}1231`) : []))(R.kstNow(new Date())) : null, unknown: d.budgetUnknown, why: d.dataWhy, cards: d.budgetUnknown ? null : R.homeBudgetCards(d.budgetProjects, d.elapsedPct, p2 => (typeof bmName === 'function' ? bmName(p2) : '')), money: typeof R.homeMoneyShort === 'function' ? R.homeMoneyShort : String, pct: typeof pct === 'function' ? pct : x => x + '%'}) : null;
    const row = (v, key, text, tone, act) => `<li class="hm3-row hm3-tone-${tone}"><button class="hm3-go" data-act="homeTile" data-v="${v}" aria-label="${esc(key + ', ' + text)}"><span class="hm3-k">${esc(key)}</span><span class="hm3-v"${v === 'leave' ? ' data-live="att"' : ''}>${esc(text)}</span></button>${act}</li>`;
    const btn = (attrs, label) => `<button class="ch-btn ch-btn-ghost hm3-act" ${attrs}>${label}</button>`;
    return `<section class="hm3-core" aria-label="오늘 현황"><h2 class="hm-card-k hm3-h">오늘 현황</h2><ul class="hm3-list">
      ${row('todo', '할 일', todoTxt, d.urgent ? 'urgent' : d.taskGaps ? 'warn' : 'info', btn('data-act="homeOpenToday"', '할 일 열기'))}
      ${row('schedule', '일정·예약', schedTxt, d.scheduleUnknown || teamGap ? 'warn' : 'info', typeof allowed === 'function' && allowed('resource') ? btn('data-act="homeTile" data-v="reserve"', '예약하기') : '')}
      ${row('leave', '근태', att.text, att.tone, btn('data-act="quickAtt" data-t="leave"', '휴가 신청'))}
      ${bud && !hmOff('budget') ? row('budget', '예산 집행', bud.text, bud.tone, btn('data-act="openPay"', '지출결의 준비')) : ''}
    </ul></section>`;
  }

  // v1.47: '챙겨 둘 것'은 왼쪽(먼저 할 일 · 오늘 현황 바로 아래)으로 옮겼다. 할 일 성격의 신호라 같은 쪽에 모은다.
  function homeSignalsHtml(d) {
    if (!d.loaded) return '';
    const sum = (S.a && S.a.summary) || {};
    const sig = (id, icon, k, v) => `<button class="hm-sig" data-act="homeTile" data-v="${id}" aria-label="${esc(k + ' ' + v)}">${typeof ic === 'function' ? ic(icon) : ''}<span class="hm-sig-k">${esc(k)}</span><b class="hm-sig-v">${esc(v)}</b></button>`;
    // v1.81: 0건인 신호는 숨긴다(빈 칸 세 개가 같은 모양으로 늘어서지 않게). 모두 0건이면 구역을 그리지 않는다.
    const items = [homeRiskSig(), d.unread === 0 ? '' : sig('mail', 'mail', '안 읽은 메일', d.unread == null ? '확인 불가' : '최근 메일 중 ' + d.unread + '건'), sum.pending !== undefined && sum.pending !== 0 ? sig('approval', 'doc', '내가 결재할 문서', sum.pending == null ? '확인 불가' : sum.pending + '건') : ''].filter(Boolean);
    if (!items.length) return '';
    return `<section class="hm-card hm-sigs" aria-label="업무 참고 현황"><div class="hm-card-h"><h3 class="hm-card-k hm-today-k">챙겨 둘 것</h3></div><div class="hm-sig-l">${items.join('')}</div>${homeRiskOpen ? homeRiskListHtml() : ''}</section>`;
  }

  // 오른쪽: 오늘 일정(하루 띠 + 목록 + 자리 비움), 자원 예약, 잔여 연차. (자동화는 설정에서 관리, 챙겨 둘 것은 왼쪽)
  function homeDashHtml(d) {
    if (!d.loaded) return '';
    const tl = R.homeTimelineCompact(d.timeline, 30);
    const awayLine = R.homeAwayLine(d.away.map(x => ({name: x.name, label: x.label})), 3);
    const gaps = [];
    if (d.scheduleUnknown) gaps.push('그룹웨어 일정 조회 또는 오늘 날짜 범위를 확인할 수 없습니다.');
    const resourceGaps = [];
    if (d.resLoading) resourceGaps.push('자원 예약을 확인하는 중입니다.');
    else if (d.resError) resourceGaps.push('자원 예약을 조회하지 못했습니다.');
    else if (d.resUnknown) resourceGaps.push('오늘 자원 예약 조회 여부를 확인할 수 없습니다.');
    else if (d.resPartial) resourceGaps.push('자원 예약은 일부 자원만 조회했습니다.');
    const holiday = (d.holidays || []).map(h => h.title || '휴일').join(' · ');
    const dayInfo = typeof R.homeDayInfo === 'function' ? R.homeDayInfo({date: R.kstNow(new Date()).date, holidays: d.holidays || []}) : null;
    const rowHtml = r => `<li class="hm-tl-${esc(r.kind)}"><span class="hm-tl-t">${r.allDay ? '종일' : esc(r.from) + (r.to ? '~' + esc(r.to) : '')}</span><span class="hm-tl-l">${esc(r.label)}</span></li>`;
    // v1.82: 하루 띠(일정 그래프)는 일정이 0건이어도 그린다. 다른 날을 보는 중이면 그날 목록은 띠 안에서 보이고, 아래 오늘 목록·안내는 감춘다.
    // 부서 사람이 띠의 줄로 보이면 '자리 비움' 글 줄은 겹치므로 뺀다.
    const railOff = homeRailOff(), laneAway = d.away.some(x => x && !x.mine);
    const tlHtml = `<section class="hm-card hm-today" aria-label="${railOff ? '다른 날 일정' : '오늘 일정'}"><div class="hm-card-h"><h3 class="hm-card-k hm-today-k">${railOff ? '그룹웨어 일정' : '근태 · 자원 일정'}</h3></div><div id="hmRailBox">${homeRailHtml(d, dayInfo)}</div>${railOff ? '' : `${holiday ? `<div class="hm-empty">그룹웨어 휴일 정보: ${esc(holiday)} (근무 여부는 별도 확인)</div>` : ''}${tl.rows.length ? `<ul class="hm-tl">${tl.rows.map(rowHtml).join('')}</ul>${tl.more ? `<div class="hm-more">외 ${tl.more}건 · <button class="hm-link" data-act="homeTile" data-v="schedule">일정 달력에서 보기</button></div>` : ''}` : d.scheduleUnknown || d.teamLoading || d.teamError || d.teamUnknown ? '<div class="hm-empty">일정 일부가 미확인입니다. 확인 후 다시 안내합니다.</div>' : `<div class="hm-empty">${(d.away && d.away.length) || (d.overtime && d.overtime.length) ? '조회된 그룹웨어 일정은 없고, 띠의 부재·근무는 직원 근태 기준입니다. 구글 일정은 별도로 확인하세요.' : '조회된 그룹웨어 일정이 없습니다. 구글 일정은 별도로 확인하세요.'}${typeof allowed === 'function' && allowed('googleCalendar') ? ' <button type="button" class="hm-link" data-act="homeTile" data-v="gcal">구글 캘린더 보기</button>' : ''}</div>`}${awayLine && !laneAway ? `<div class="hm-away"><span class="hm-away-k">자리 비움</span> ${esc(awayLine)}</div>` : ''}${d.teamError ? '<div class="hm-empty">직원 근태를 조회하지 못해 자리 비움 현황을 확인할 수 없습니다.</div>' : d.teamLoading ? '<div class="hm-empty">직원 근태를 확인하는 중입니다.</div>' : d.teamUnknown ? '<div class="hm-empty">직원 근태 조회 여부를 확인할 수 없습니다.</div>' : ''}${gaps.map(x => `<div class="hm-empty">${esc(x)}</div>`).join('')}`}</section>`;
    const resources = R.homeTimelineCompact(d.resources, 5);
    function homeResSection() { return hmOff('resources') || (!resources.rows.length && !resourceGaps.length) ? '' : resourceHtml; }
    const resourceHtml = `<section class="hm-card hm-today hm-res" aria-label="오늘 자원 예약"><div class="hm-card-h"><h3 class="hm-card-k hm-today-k">오늘 자원 예약 (직원 전체)</h3></div>${resources.rows.length ? `<ul class="hm-tl">${resources.rows.map(r => `<li class="hm-tl-car"><span class="hm-tl-t">${esc(r.from)}${r.to ? '~' + esc(r.to) : ''}</span><span class="hm-tl-l">${esc(r.label)}</span></li>`).join('')}</ul>${resources.more ? `<div class="hm-more">외 ${resources.more}건</div>` : ''}` : resourceGaps.length ? '' : '<div class="hm-empty">조회된 자원 예약이 없습니다.</div>'}${resourceGaps.map(x => `<div class="hm-empty">${esc(x)}</div>`).join('')}</section>`;
    // v1.23: 남은 연차는 핵심 4의 근태 줄, 부서 참고는 할 일(그룹웨어 › 부서 참고)으로 옮겼다. 자동화는 만든 것이 있을 때만 보이고 관리는 설정에서 한다.
    // v1.47: 홈에서 자동화 카드를 뺐다(관리는 설정). 오른쪽은 일정 → 자원 예약 → 잔여 연차.
    // v1.81에서는 일정 0건이면 띠 대신 한 줄로 줄였으나, v1.82에서 띠를 다시 늘 그린다(지금 시각·빈 시간·부서 자리 비움을 한눈에, 사용자 요청 2026-12-07).
    return (hmOff('today') ? '' : tlHtml) + homeResSection() + (typeof homeLeaveHtml === 'function' && !hmOff('leave') ? homeLeaveHtml(d) : '');
  }

  // v0.94.0: "놓치기 쉬운 일"을 묻지 않아도 보이게(지난·임박 기한, 하루 넘게 안 읽은 요청 메일, 오래된 답장 확인, 근태 확인, 반려). 누르면 바로 아래에 이유를 펼친다.
  // v1.204: 예전에는 비서 대화로 답했는데, 대화창이 기본으로 꺼진 뒤(v1.193.6)에는 눌러도 아무것도 보이지 않았다. 대화창과 상관없이 홈에서 바로 보인다.
  let homeRiskOpen = false, homeRiskLast = [];
  function homeRiskListHtml() {
    const rows = homeRiskLast.slice(0, 5), more = homeRiskLast.length - rows.length;
    const gap = groupwareTaskGaps() ? '<p class="hm-risk-n">일부 자료를 읽지 못해 빠진 일이 있을 수 있습니다.</p>' : '';
    return `<div class="hm-risk" id="hmRisk">${rows.length ? `<ul class="hm-next-l">${rows.map(r => `<li><button type="button" class="hm-next-r" data-act="homeNext" data-v="${esc(r.key)}"><span class="hm-next-rt" title="${esc(r.title)}">${esc(r.title)}</span><span class="hm-next-rs${r.level === 0 ? ' hot' : ''}">${esc(r.why.join(' · '))}</span></button></li>`).join('')}</ul>` : ''}${more > 0 ? `<p class="hm-risk-n">외 ${more}건은 할 일 목록에서 볼 수 있습니다.</p>` : ''}${gap}</div>`;
  }
  HOME_ACTS.homeRisks = () => { homeRiskOpen = !homeRiskOpen; homePartialRefresh(); };
  function homeRiskSig() {
    if (!S.a || typeof R.cuRisks !== 'function') return '';
    const taskGaps = groupwareTaskGaps();
    // 이미 읽어 둔 메일 본문의 기한까지 반영(새로 열지는 않음 — 홈을 그릴 때마다 요청을 보내지 않는다)
    const items = typeof cuRiskItemsCached === 'function' ? cuRiskItemsCached() : mineVisible().map(x => ({key: x.key, title: x.title, state: stateOf(x), base: x.base, type: x.type, deadline: x.deadline && x.deadline.date || '', when: x.when || ''}));
    homeRiskLast = R.cuRisks(items, {today: today()});
    const n = homeRiskLast.length;
    if (!n && !taskGaps) { homeRiskOpen = false; return ''; }
    return `<button class="hm-sig" data-act="homeRisks" aria-expanded="${homeRiskOpen}" aria-label="${esc('놓치기 쉬운 일 ' + (taskGaps && !n ? '전체 확인 불가' : (taskGaps ? '확인된 ' : '') + n + '건') + ', 이유 ' + (homeRiskOpen ? '접기' : '보기'))}">${typeof ic === 'function' ? ic('alert') : ''}<span class="hm-sig-k">놓치기 쉬운 일</span><b class="hm-sig-v">${n ? (taskGaps ? '확인된 ' : '') + n + '건 · 이유 ' + (homeRiskOpen ? '접기' : '보기') : taskGaps ? '전체 확인 불가' : '없음'}</b></button>`;
  }

  // 넓은 화면: 왼쪽은 인사 → 지금 할 일 → 숫자 줄 → 대화, 오른쪽은 오늘 일정과 참고. 좁은 화면에서는 같은 순서로 한 줄로 쌓인다(순서는 CSS order).
  function vHome() {
    const d = homeData();
    homeInfoKick();
    // v1.23: 왼쪽은 먼저 할 일 → 오늘 현황(핵심 4), 오른쪽은 오늘 일정과 참고. 비서 대화는 아직 기능이 부족해 맨 아래에 둔다.
    // '바로 시작' 버튼은 핵심 4 줄의 주 동작(휴가 신청 준비 등)과 머리줄 '새로 만들기'(결과보고·출장)가 맡는다.
    const railOffAll = ['today', 'resources', 'leave', 'weather', 'news'].every(x => hmOff(x));
    // v1.204: 대화창을 꺼 두었어도 머리줄 검색·AI 지시에서 비서에게 물은 답은 보여야 한다(chatOnHome: 이번에 물은 말이 있으면 잠시 보인다).
    const chatOff = typeof chatOnHome === 'function' ? !chatOnHome() : hmOff('chat');
    const infoOff = hmOff('policy');
    const gridCls = ['hm3-grid', railOffAll ? 'solo' : '', chatOff ? 'no-chat' : '', infoOff ? 'no-info' : ''].filter(Boolean).join(' ');
    return `<div class="hm desk hm3" id="hm"><div id="hmHead">${homeHeadHtml(d)}</div><div class="${gridCls}"><div class="hm3-main"><div id="hmTop">${homeTopHtml(d)}</div></div><aside class="hm3-rail" aria-label="오늘 일정과 참고"><h2 class="desk-ref vh">일정과 참고</h2><div id="hmDash">${homeDashHtml(d)}</div><div id="hmWx">${homeWxHtml()}</div><div id="hmNews">${homeNewsHtml()}</div></aside>${chatOff ? '' : `<section class="hm3-chat" aria-label="비서에게 묻기">${typeof chatView === 'function' ? chatView() : ''}</section>`}${infoOff ? '' : `<div class="hm3-info" id="hmInfo">${homeInfoHtml()}</div>`}</div></div>`;
    // v1.81: 비서 대화는 왼쪽 단 맨 아래(두 단일 때 오른쪽 단 길이와 상관없이 현황 바로 밑). 한 단이면 일정·참고 다음 맨 아래.
  }
  // v1.107: 정책 동향(왼쪽 열 #hmInfo)과 날씨·관련 뉴스(오른쪽 열 #hmWx·#hmNews). 자료는 outlook/·policy/policy-home.js 가 받아 두고, 도착하면 homeInfoRefresh 로 이 세 구역만 다시 그린다.
  // 그룹웨어 자료(homeData)와 무관해 homePartialRefresh 는 건드리지 않는다. 숨긴 구역은 그리지도, 받지도 않는다.
  const homeInfoHtml = () => (hmOff('policy') || typeof policyHomeHtml !== 'function' ? '' : policyHomeHtml());
  // v1.204: 관련 뉴스는 오른쪽 열 날씨 아래로 옮겼다(정책 동향과 한 열에 쌓여 오른쪽이 1,200px쯤 비던 것).
  const homeNewsHtml = () => (hmOff('news') || typeof outlookNewsHtml !== 'function' ? '' : outlookNewsHtml());
  const homeWxHtml = () => (hmOff('weather') || typeof weatherHomeHtml !== 'function' ? '' : weatherHomeHtml());
  function homeInfoRefresh() {
    if (S.view !== 'home') return;
    const info = $('#hmInfo'), wx = $('#hmWx'), news = $('#hmNews');
    if (info) homeReplaceHtml(info, homeInfoHtml());
    if (wx) homeReplaceHtml(wx, homeWxHtml());
    if (news) homeReplaceHtml(news, homeNewsHtml());
  }
  // 홈에 들어온 뒤 한 번 받기를 시작한다(화면을 먼저 그리고 1초 뒤). 같은 조건에서 이미 받아 둔 자료는 각 조각이 다시 받지 않는다.
  let homeInfoTimer = 0, homeInfoFull = false;
  // light: 홈을 열어 둔 채 자동 새로고침이 돌 때. 날씨·뉴스만 보고(각자 20분·1시간이 지났을 때만 받는다) 정책 자료 전체는 건드리지 않는다. v1.212
  function homeInfoKick(light = false) {
    clearTimeout(homeInfoTimer);
    homeInfoFull = homeInfoFull || !light; // 가벼운 갱신이 겹쳐도 처음 받기(전체) 예약을 잃지 않는다
    homeInfoTimer = setTimeout(() => {
      const full = homeInfoFull; homeInfoFull = false;
      if (S.view !== 'home') return;
      if (full && !hmOff('policy') && typeof policyHomeKick === 'function') policyHomeKick();
      if ((!hmOff('weather') || !hmOff('news')) && typeof outlookKick === 'function') outlookKick();
    }, 1000);
  }
  // 홈이 이미 그려져 있으면 입력창을 건드리지 않고 머리말과 요약만 새로 그린다(비동기 자료가 도착할 때 입력 중 포커스를 잃지 않게). 그렸으면 true.
  // Replacing summary regions must not discard the keyboard user's current control.
  // v1.78.1: 내용이 같으면 그대로 둔다(자동 새로고침·탭 복귀 때 카드가 통째로 다시 그려져 깜빡이던 것). 초점·펼친 항목도 그대로 남는다.
  function homeReplaceHtml(region, html) {
    if (!region) return;
    if (typeof htmlLast === 'object' && htmlLast.get(region) === html) return;
    const active = root.activeElement;
    const owned = !!(active && region.contains(active));
    const controls = owned ? [...region.querySelectorAll('[data-act], summary, [tabindex]')] : [];
    const peers = owned ? controls.filter(el => el.tagName === active.tagName && el.dataset.act === active.dataset.act && el.dataset.v === active.dataset.v) : [];
    const occurrence = peers.indexOf(active);
    const opened = [...region.querySelectorAll('details[open]')].map(el => el.className).filter(Boolean);
    if (typeof htmlSet === 'function') htmlSet(region, html); else region.innerHTML = html;
    if (opened.length) region.querySelectorAll('details').forEach(el => { if (opened.includes(el.className)) el.open = true; });
    if (!owned) return;
    const candidates = [...region.querySelectorAll('[data-act], summary, [tabindex]')].filter(el => el.tagName === active.tagName && el.dataset.act === active.dataset.act && el.dataset.v === active.dataset.v);
    const target = candidates[occurrence] || $('#chInput');
    if (target) target.focus({preventScroll: true});
  }
  function homePartialRefresh() {
    const head = $('#hmHead'), dash = $('#hmDash');
    if (S.view !== 'home' || !head || !dash) return false;
    if (typeof chatOnHome === 'function' && !!$('.hm3-chat') !== chatOnHome()) return false; // 대화창이 새로 보이거나 닫힐 때는 자리부터 다시 만들어야 하므로 홈을 통째로 그린다
    const d = homeData();
    // 이미 그려진 홈을 고칠 때는 막대가 0에서 다시 자라나지 않게 한다(등장 연출은 홈에 들어올 때 한 번만).
    const hm = $('#hm'); if (hm && !hm.classList.contains('hmx-still')) hm.classList.add('hmx-still');
    homeReplaceHtml(head, homeHeadHtml(d)); homeReplaceHtml(dash, homeDashHtml(d));
    const top = $('#hmTop'); if (top) homeReplaceHtml(top, homeTopHtml(d));
    // 새 대화가 없을 때 보이는 첫 브리핑도 같은 자료로 맞춘다(입력창은 그대로 둔다).
    try { if (typeof chatRefresh === 'function' && typeof chatState === 'function' && !chatState().busy && !chatState().msgs.some(m => !m.restored)) chatRefresh(); } catch (e) { logError('home.brief', e.message); }
    return true;
  }

  HOME_ACTS.homeTile = (el, v) => {
    if (['urgent', 'todo', 'wait'].includes(v)) { S.filter = {...S.filter, level: v === 'urgent' ? 'urgent' : v === 'wait' ? 'wait' : 'all', area: 'all', q: '', onlyNew: false, showHidden: false}; S.todayTab = 'mine'; S.todoSrc = 'all'; go('today'); }
    else if (v === 'schedule' || v === 'away') { calendarResetOffset(); if (v === 'away') calendarSetDay(today().replace(/-/g, '')); go('calendar'); }
    else if (v === 'mail') openUnreadMail();
    else if (v === 'approval') { if (go('approval')) { approvalSetTab('pending'); renderMain(); } } // 이동한 뒤 고정해야 빈 목록이어도 '결재 대기'가 열린다
    else if (v === 'leave') go('attendance');
    else if (v === 'budget') go('budget');
    else if (v === 'gcal') go('gcal');
    else if (v === 'reserve') { if (go('resource') === false) { calendarResetOffset(); go('calendar'); } }
    else if (v === 'mytodo') go('mytodo');
    else if (v === 'ref') { S.filter = {...S.filter, level: 'all', area: 'all', q: '', onlyNew: false, showHidden: false}; S.todoSrc = 'gw'; S.todayTab = 'ref'; go('today'); }
  };
  // v1.23 일정·예약: 달력에서 고른 날의 자원 예약 탭을 연다(예약 자체는 자원 예약 화면의 확인 카드를 눌러야 한다).
  HOME_ACTS.calReserve = (el, v) => {
    if (!/^\d{8}$/.test(String(v || '')) || typeof resSetDate !== 'function') return;
    resSetDate(v);
    go('resource');
  };
  HOME_ACTS.homeNext = (el, v) => { if (!v) return; el.focus({preventScroll:true}); selectAction(v, {openDocument: true}); };
  HOME_ACTS.homeOpenToday = () => { S.filter = {...S.filter, level: 'all', area: 'all', q: '', onlyNew: false, showHidden: false}; S.todayTab = 'mine'; S.todoSrc = 'all'; go('today'); };
