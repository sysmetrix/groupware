// GW 비서 · 첫 화면 "홈" (v1.23: 왼쪽 먼저 할 일 한 건 → 오늘 현황(핵심 4 줄), 오른쪽 오늘 일정·챙겨 둘 것, 맨 아래 비서 대화)
// 같은 내용은 한 곳에만 둔다: 건수는 핵심 4 줄, 먼저 할 일은 맨 위 카드, 일정 목록은 오른쪽 '오늘' 카드, 결재·메일은 '챙겨 둘 것'.
// 읽기 전용 요약. 숫자는 '오늘 할 일'과 같은 기준(mineVisible, stateOf)을 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 홈·채팅 화면의 data-act 처리기 등록소. core/events.js의 default 분기가 HOME_ACTS[act](el, v, e)를 부른다.
  const HOME_ACTS = {};
  // 왼쪽 메뉴 보기 전환: 펴기(open) · 작게 접기(mini) · 위로 접기/호버(hide). v 지정 시 바로 전환, 'key'([ 단축키)는 작게↔위로 2단 전환, 없으면 3단 순환.
  HOME_ACTS.navMini = (_el, v) => {
    const cur = ['open', 'mini', 'hide'].includes(S.settings.navMode) ? S.settings.navMode : (S.settings.navMini ? 'mini' : 'open');
    const next = ['open', 'mini', 'hide'].includes(v) ? v : v === 'key' ? (cur === 'mini' ? 'hide' : 'mini') : (cur === 'open' ? 'mini' : cur === 'mini' ? 'hide' : 'open');
    S.settings.navMode = next;
    S.settings.navMini = next !== 'open';
    saveLocal();
    applyLook();
  };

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
    out.budgetProjects = typeof budgetPinned === 'function' ? budgetPinned(S.a.budget && S.a.budget.projects) : (S.a.budget && S.a.budget.projects) || []; // 별을 바꾸면 새로고침 전에도 바로 보인다
    out.elapsedPct = S.a.budget ? S.a.budget.elapsedPct : null;
    try { out.cardOpen = typeof CDU === 'object' && CDU && CDU.data && CDU.period === 'month' && Array.isArray(CDU.data.rows) ? CDU.data.rows.filter(r => r.status === 'open').length : null; } catch { out.cardOpen = null; }
    out.leave = Number.isFinite(lv?.remaining) && !(typeof R.leaveUngranted === 'function' && R.leaveUngranted(lv)) ? fmtDays(lv.remaining) : '';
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
      if (s.slice(0, 8) <= t8 && z.slice(0, 8) >= t8) out.timeline.push({from: e.allDay ? '' : s.slice(8, 10) + ':' + s.slice(10, 12), to: e.allDay || z.length < 12 ? '' : z.slice(8, 10) + ':' + z.slice(10, 12), label: e.title, allDay: !!e.allDay, kind: 'etc', url: e.url || ''});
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
      if (typeof teamDeptMatch === 'function') { const dm = teamDeptMatch(team.cal.depts); aw = aw.filter(x => dm.match(x.dept)); }
      else { const dp = typeof effDept === 'function' ? effDept(team.cal.depts) : ''; if (dp) aw = aw.filter(x => x.dept === dp); }
      out.away = aw;
      out.teamDepts = team.cal.depts || [];
    } else for (const x of homeMineFromApps(t8)) out.timeline.push(homeMineRow(x)); // v1.152 부서 자료를 못 받아도(권한·오류·로딩) 내 휴가·출장·교육은 내 신청 현황에서 직접 보인다
    try { if (typeof homeResEnsure === 'function') homeResEnsure(); } catch (e) { logError('home.res', e.message); }
    const res = S.homeRes;
    out.resLoading = !!(res && res.busy);
    out.resError = !!(res && res.err);
    out.resUnknown = !res || out.resLoading || out.resError || res.day !== t8 || !Array.isArray(res.items);
    out.resPartial = !!(res && res.partial);
    const hmOf = x => (x.length >= 12 ? x.slice(8, 10) + ':' + x.slice(10, 12) : '');
    const dayRel = (d8, suf) => { const df = R.dayNumber(`${d8.slice(0, 4)}-${d8.slice(4, 6)}-${d8.slice(6)}`) - R.dayNumber(p.date); return df === -1 ? '어제' + suf : df === 1 ? '내일' + suf : `${+d8.slice(4, 6)}/${+d8.slice(6)}${suf}`; };
    for (const b of (!out.resUnknown && res.items) || []) {
      const s = String(b.start || ''), z = String(b.end || s), sd = s.slice(0, 8), ed = z.slice(0, 8);
      if (!sd || !ed || sd > t8 || ed < t8) continue;
      const sh = hmOf(s), zh = hmOf(z);
      if (sd < t8 && ed === t8 && zh === '00:00') continue;
      const from = sd < t8 ? '00:00' : sh || '00:00', to = ed > t8 ? '24:00' : zh;
      const when = sd < t8 && ed > t8 ? `${dayRel(sd, '부터')} ~ ${dayRel(ed, '까지')}` : sd < t8 ? `${dayRel(sd, '부터')} ~ ${zh || '24:00'}` : ed > t8 ? `${sh || '00:00'} ~ ${dayRel(ed, '까지')}` : sh + (zh ? '~' + zh : '');
      out.resources.push({from, to, when, label: b.label, kind: 'car', res: b.res || '', who: b.who || '', title: b.title || '', mark: sd < t8 && ed > t8 ? `${+sd.slice(4, 6)}/${+sd.slice(6)}~${+ed.slice(4, 6)}/${+ed.slice(6)}` : sd < t8 ? dayRel(sd, '부터') : ed > t8 ? dayRel(ed, '까지') : ''});
    }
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
    if (!d.loaded && S.error) g.sub = '그룹웨어 자료를 조회하지 못했습니다';
    if (d.loaded && d.taskGaps) { g.sub = '일부 자료를 조회하지 못해 할 일 현황이 불완전할 수 있습니다'; g.tone = 'warn'; }
    // v1.81: 제목은 늘 같은 '오늘의 업무'가 아니라 지금 상황 한 문장(디자인 원칙 '홈에 적용한 모습'). 날짜와 인사는 그 위 작은 글씨.
    const p = homePersonal();
    const h = typeof R.homeHeadline === 'function' ? R.homeHeadline({loading: !d.loaded && !S.error, error: !d.loaded && !!S.error, overdue: d.mine.filter(x => stateOf(x) === 'overdue').length, urgent: d.urgent, total: d.urgent + d.todo + d.check, personalLate: p && p.late ? p.late.length : 0, personalToday: p && p.today ? p.today.length : 0, taskGaps: d.loaded && d.taskGaps, weekend: day.weekend, nextLabel: day.nextLabel}) : {text: g.sub || '오늘의 업무', tone: g.tone};
    const editBtn = typeof R.homeLayoutClean === 'function' && !homeEditMode ? '<button type="button" class="btn sm ghost hm-edit-btn" data-act="homeEditToggle">화면 배치</button>' : ''; // 편집 중에는 배치판의 [완료] 하나만 둔다
    const headActs = [d.loaded ? `<button type="button" class="btn sm ghost hm-brief-btn" data-act="homeBriefOpen">${typeof ic === 'function' ? ic('n-report') : ''}브리핑 출력</button>` : '', editBtn, typeof nameBlindBtn === 'function' ? nameBlindBtn() : ''].filter(Boolean).join('');
    return `<div class="hm-head"><div class="hm-head-row"><div class="hm-eyebrow">${esc(day.label)}${day.weekend ? ' · 주말' : ''}${g.title ? ' · ' + esc(g.title) : ''}</div>${headActs ? `<div class="hm-head-acts">${headActs}</div>` : ''}</div><h1 class="hm-headline hm-tone-${esc(h.tone)}">${esc(h.text)}</h1></div>`;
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
      if (S.view === 'home' && box && homeRailLast && homeRailSt.at == null && !homeRailSt.drag && !(a && box.contains(a))) htmlSet(box, homeRailHtml(homeRailLast.d, homeRailLast.day)); // 바뀐 게 없으면 다시 그리지 않는다
      const att = $('[data-live="att"]');
      if (att && homeAttLast && typeof R.homeAttendanceLine === 'function') { const x = R.homeAttendanceLine({...homeAttLast, nowMin}); if (att.textContent !== x.text) { att.textContent = x.text; const b = att.closest('button'); if (b) b.setAttribute('aria-label', '근태·연차, ' + x.text); } }
      const at = $('[data-live="att-today"]');
      if (at && typeof attTodayText === 'function') { const x = attTodayText(); if (x && at.textContent !== x) at.textContent = x; }
    } catch (e) { logError('home.live', e.message); }
  }
  const homeDur = m => (m >= 60 ? Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + (m % 60) + '분' : '') : m + '분');
  // v1.25: 하루 띠와 '다음 일정 N분 뒤 · 퇴근까지' 글자, 근태 줄의 '출근 후 N시간'은 homeLiveTick이 30초마다 다시 센다(홈 전체를 다시 그리지 않는다).
  let homeRailLast = null, homeAttLast = null;

  // v1.23 인사 바로 아래: 먼저 할 일 한 건(그룹웨어·개인 ToDo 중 더 급한 것)과 '핵심 4' 줄(할 일 · 일정·예약 · 근태·연차 · 예산 집행).
  // 숫자는 홈에서 한 번만 나온다: 할 일 건수는 할 일 줄, 일정 수·자리 비움 수는 일정 줄, 남은 연차는 근태 줄, 결재·메일은 오른쪽 '챙겨 둘 것'.
  function homeTopHtml(d) {
    if (!d.loaded && S.error) return `<section class="hm-card hm-next" role="status">그룹웨어 자료 조회 실패 · 새로 고침 후 재확인</section>`;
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
    const reason = next && (next.state === 'overdue' ? '기한이 경과했습니다' : picked?.deadline?.date === day ? '오늘 마감입니다' : next.state === 'urgent' && picked?.deadline?.dday === 1 ? '내일 마감입니다' : ({pending: '내 결재가 대기 중입니다', rejected: '내 문서가 반려되었습니다', conflict: '기한과 일정이 겹칩니다'}[picked?.base] || ({urgent: '우선 확인이 필요한 업무입니다', todo: '내가 처리할 그룹웨어 업무입니다', check: '확인이 필요합니다', confirm: '처리 여부를 확인해야 합니다'}[next.state])));
    const fu = skip => {
      const f = typeof R.homeFollowUps === 'function' ? R.homeFollowUps({gw: gwRows, late: p ? p.late : [], today: p ? p.today : [], skip}) : {rows: [], more: 0};
      if (!f.rows.length) return '';
      const md = s => String(s).replace(/^0?(\d+)-0?(\d+)/, '$1/$2');
      const li = f.rows.map(x => {
        const tag = x.state === 'late' ? `${md(x.due)} 기한 경과` : x.state === 'today' ? '오늘 마감' : x.due ? `기한 ${md(x.due)}` : x.state === 'urgent' ? '' : STATE_NAME[x.state] || ''; // '긴급'은 묶음 머리에 한 번만 쓴다
        return `<li><button type="button" class="hm-next-r" ${x.src === 'gw' ? `data-act="homeNext" data-v="${esc(x.id)}"` : `data-act="tdSel" data-id="${esc(x.id)}"`}><span class="hm-next-rk">${x.src === 'gw' ? '그룹웨어' : '개인'}</span><span class="hm-next-rt" title="${esc(x.title)}">${esc(x.title)}</span><span class="hm-next-rs${['late', 'overdue', 'urgent'].includes(x.state) ? ' hot' : ''}">${esc(tag)}</span></button></li>`;
      }).join('');
      return `<div class="hm-next-more"><span class="hm-next-mk">후속 업무(긴급순)${f.more ? ` · 외 ${f.more}건은 할 일 목록에` : ''}</span><ul class="hm-next-l">${li}</ul></div>`;
    };
    const pick = next && ['overdue', 'urgent'].includes(next.state) ? 'gw' : p && p.late.length ? 'late' : p && p.today.length ? 'today' : next ? 'gw' : '';
    if (pick === 'late' || pick === 'today') {
      const t = pick === 'late' ? p.late[0] : p.today[0], laterTo = typeof todoLaterDay === 'function' ? todoLaterDay().label : '익일로';
      return `<section class="hm-card hm-next hm-next-p" aria-label="우선 처리"><div class="hm-card-h"><h2 class="hm-card-k">우선 처리 업무 · 개인 할 일</h2><span class="hm-badge hm-tone-urgent">${pick === 'late' ? '기한 경과' : '오늘 마감'}</span></div><div class="hm-next-b"><div class="hm-next-t" title="${esc(t.title)}">${typeof todoTitleHtml === 'function' ? todoTitleHtml(t) : esc(t.title)}</div><div class="hm-next-s">${esc(typeof R.homeDueText === 'function' ? R.homeDueText(t.due, day) : t.due || '')}</div></div><div class="hm-next-a"><button class="ch-btn ch-btn-primary" data-act="tdSel" data-id="${esc(t.id)}">개인 할 일 열기</button>${t.canProgress ? `<button type="button" class="hm-link" data-act="homeTd" data-v="done" data-id="${esc(t.id)}"${homeTdBusy ? ' disabled' : ''} aria-label="완료 처리: ${esc(t.title)}">${homeTdBusy === 'done:' + t.id ? '저장 중…' : '완료'}</button>` : ''}${t.readonly ? '' : `<button type="button" class="hm-link" data-act="homeTd" data-v="later" data-id="${esc(t.id)}"${homeTdBusy ? ' disabled' : ''} aria-label="기한을 ${esc(laterTo)} 연기: ${esc(t.title)}">${homeTdBusy === 'later:' + t.id ? '저장 중…' : esc(laterTo) + ' 연기'}</button>`}<button class="hm-link" data-act="homeOpenToday">할 일 목록 보기</button></div>${fu('my:' + t.id)}</section>`;
    }
    const emptyTail = d.taskGaps ? '일부 자료 미조회 (전체 확인 불가)' : d.refN ? `부서 참고 공문 ${d.refN}건` : p && p.known ? '오늘 마감 개인 할 일 없음' : '개인 할 일은 목록에서 확인';
    return pick === 'gw'
      ? `<section class="hm-card hm-next" aria-label="우선 처리"><div class="hm-card-h"><h2 class="hm-card-k">우선 처리 업무 · 그룹웨어</h2><span class="hm-badge hm-tone-${tone(next.state)}">${esc(STATE_NAME[next.state] || '')}</span></div><div class="hm-next-b"><div class="hm-next-t">${esc(next.title)}</div><div class="hm-next-s">${esc(reason)} · ${esc(next.deadline ? '기한 ' + next.deadline : '확인된 기한 없음')}<br>다음: ${esc(next.sub || '업무 상세 확인')}</div></div><div class="hm-next-a"><button class="ch-btn ch-btn-primary" data-act="homeNext" data-v="${esc(next.key)}">${nextLabel}</button><button class="hm-link" data-act="homeOpenToday">할 일 목록 보기</button></div>${fu('gw:' + next.key)}</section>`
      : `<section class="hm-card hm-next hm-next-ok" aria-label="우선 처리"><div class="hm-card-h"><h2 class="hm-card-k">${d.taskGaps ? '그룹웨어 업무를 모두 확인할 수 없습니다' : '현재 확인된 내 일 없음'}</h2></div><div class="hm-next-s">${S.lastRefresh ? esc(hhmm(S.lastRefresh)) + ' 기준 · ' : ''}${emptyTail}</div></section>`;
  }
  // 핵심 4: 할 일·일정·근태는 줄로, 예산 집행(집행률 막대)과 연차(고리)는 home/home-cards.js의 카드로 보여 준다. 줄마다 요약 한 줄 + 주 동작 하나. 줄을 누르면 그 메뉴로 간다. 예산은 수집기가 이미 읽은 값만 쓴다(홈에서 새로 조회하지 않는다).
  function homeCoreHtml(d) {
    const p = homePersonal();
    const gap = d.taskGaps ? '확인된 ' : '';
    const todoTxt = [`그룹웨어 ${gap}처리·확인 ${d.mine.length}건${d.urgent ? `(즉시 처리 ${d.urgent})` : ''}`, d.wait ? `대기 중 ${d.wait}건` : '', p ? p.text : ''].filter(Boolean).join(' · ') + (d.taskGaps ? ' (일부 자료 누락 가능)' : '');
    const teamGap = d.teamLoading || d.teamError || d.teamUnknown;
    const {away: awayPeople, duty: dutyPeople} = R.homeAwayCount(d.away);
    const gwN = Number.isFinite(d.gwN) ? d.gwN : d.events.length, mineN = Math.max(0, d.events.length - gwN); // 내 외출·휴가를 '그룹웨어 일정'으로 세지 않는다
    const schedTxt = [d.scheduleUnknown ? '오늘 일정 일부 미확인' : `오늘 그룹웨어 일정 ${gwN}건`, mineN || teamGap || d.otUnknown ? `내 근태 ${mineN}건${teamGap || d.otUnknown ? ' (일부 미확인)' : ''}` : '', d.teamError ? '부재 조회 실패' : d.teamLoading ? '부재 확인 중' : d.teamUnknown ? '부재 확인 불가' : `부재 ${awayPeople}명`, dutyPeople ? `휴일·시간외 근무 ${dutyPeople}명` : '', d.resUnknown ? '' : `자원 예약 ${d.resources.length}건${d.resPartial ? '(일부 자원)' : ''}`].filter(Boolean).join(' · ');
    homeAttLast = {come: homeHm(d.attToday && d.attToday.come), leave: homeHm(d.attToday && d.attToday.leave), error: !d.attToday || !!d.attToday.error, workday: d.workday, remaining: null, check: d.attCheck, overtime: d.overtime || []};
    // v1.81: 출근 전에는 근태 줄이 비어 '근태 근태 열기'만 보였다. 근무 시간을 보이고, 연차 카드를 끈 경우에만 남은 연차를 함께 보인다.
    const whx = typeof hmWh === 'function' ? hmWh() : {start: '09:00', end: '18:00'};
    homeAttLast.hours = `${whx.start}~${whx.end}`;
    homeAttLast.remaining = hmOff('leave') ? (d.leave || '') : null;
    const att = typeof R.homeAttendanceLine === 'function' ? R.homeAttendanceLine({...homeAttLast, nowMin: homeNowMin()}) : {text: '', tone: 'info'};
    const bud = typeof R.homeBudgetLine === 'function' && typeof R.homeBudgetCards === 'function' ? R.homeBudgetLine({deadline: typeof R.budgetDeadline === 'function' && typeof R.kstNow === 'function' ? (p => R.budgetDeadline(p, typeof R.workHoursKrHolidays === 'function' ? R.workHoursKrHolidays(`${p.y}0101`, `${p.y}1231`) : []))(R.kstNow(new Date())) : null, unknown: d.budgetUnknown, why: d.dataWhy, cards: d.budgetUnknown ? null : R.homeBudgetCards(d.budgetProjects, d.elapsedPct, p2 => (typeof bmName === 'function' ? bmName(p2) : '')), money: typeof R.homeMoneyShort === 'function' ? R.homeMoneyShort : String, pct: typeof pct === 'function' ? pct : x => Number(x).toFixed(2) + '%'}) : null;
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
    const sig = (id, icon, k, v, note = '') => `<button class="hm-sig" data-act="homeTile" data-v="${id}" aria-label="${esc(k + ' ' + v + (note ? ', ' + note : ''))}">${typeof ic === 'function' ? ic(icon) : ''}<span class="hm-sig-k">${esc(k)}</span><b class="hm-sig-v">${esc(v)}</b>${note ? `<small class="muted">${esc(note)}</small>` : ''}</button>`;
    const mq = typeof R.mailQuotaView === 'function' && !S.error && !(S.raw && S.raw.sessionExpired) ? R.mailQuotaView(S.raw && S.raw.data && S.raw.data.mail && S.raw.data.mail.quota) : null; // 85%부터만 알린다
    // 결과보고는 이 PC에 저장된 문서로, 멈춘 문서는 불러온 상신문서로만 센다. 목록은 펼치지 않고 해당 화면을 연다.
    const rp = typeof todoReportNow === 'function' ? todoReportNow() : null, rpTxt = rp ? [rp.create ? `신규 작성 ${rp.create}건` : '', rp.finish ? `완료 처리 ${rp.finish}건` : ''].filter(Boolean).join(' · ') : '';
    const subs = S.a && S.a.approval && S.a.approval.lists && S.a.approval.lists.submitted, stN = subs && !subs.error && typeof R.stalledSubmitted === 'function' ? R.stalledSubmitted(subs.docs, new Date(), {holidays: S.raw?.data?.schedule?.holidays}).length : 0;
    // v1.81: 0건인 신호는 숨긴다(빈 칸 세 개가 같은 모양으로 늘어서지 않게). 모두 0건이면 구역을 그리지 않는다.
    // KPI 마감: 마지막으로 그 화면에서 센 결과다(홈에서는 새로 조회하지 않는다). 볼 것이 없거나 마감이 지났으면 보이지 않는다.
    const ks = typeof kpiOn === 'function' && kpiOn() ? store.get('kpiSum', null) : null, kd = ks && ks.n > 0 && ks.deadline >= today() ? Math.round((Date.parse(ks.deadline) - Date.parse(today())) / 864e5) : -1;
    const items = [homeRiskSig(), kd >= 0 ? sig('kpi', 'doc', `KPI ${+String(ks.ym).slice(5)}월분`, `볼 것 ${ks.n}건`, `마감 ${kd ? kd + '일 남음' : '오늘'} · ${new Date(ks.at + 324e5).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ')} 확인`) : '', d.unread === 0 ? '' : sig('mail', 'mail', '미확인 메일', d.unread == null ? '확인 불가' : '최근 메일 중 ' + d.unread + '건'), mq && mq.level ? sig('mailbox', 'mail', '메일 용량', `${mq.pct}% 사용`) : '', sum.pending !== undefined && sum.pending !== 0 ? sig('approval', 'doc', '내가 결재할 문서', sum.pending == null ? '확인 불가' : sum.pending + '건') : '', stN ? sig('stalled', 'clock', '지연 중인 내 문서', stN + '건') : '', rpTxt ? sig('reports', 'doc', '결과보고 확인', rpTxt, '이 PC에 저장된 문서 기준') : ''].filter(Boolean);
    if (!items.length) return '';
    return `<section class="hm-card hm-sigs" aria-label="업무 참고 현황"><div class="hm-card-h"><h3 class="hm-card-k hm-today-k">유의 사항</h3></div><div class="hm-sig-l">${items.join('')}</div>${homeRiskOpen ? homeRiskListHtml() : ''}</section>`;
  }

  // 그룹웨어 일정은 그 일정의 원래 화면을 연다(달력·검색과 같은 openUrl 처리기, 주소 확인도 거기서 한다). 주소가 없거나 내 근태·자원이면 누를 수 없는 글이다.
  // data-v는 다시 그린 뒤 초점을 같은 일정으로 돌려주기 위한 값이다(homeReplaceHtml).
  const homeEvOpen = (x, when) => (x.kind === 'etc' && x.url ? `data-act="openUrl" data-v="${esc(x.url)}" data-url="${esc(x.url)}" data-title="${esc(x.label)}" title="그룹웨어에서 이 일정 열기" aria-label="${esc(`${when} ${x.label} 일정, 그룹웨어에서 열기`)}"` : '');
  function homeTlRow(x) {
    const when = x.allDay ? '종일' : x.from + (x.to ? '~' + x.to : ''), open = homeEvOpen(x, when);
    return `<li class="hm-tl-${esc(x.kind)}"><span class="hm-tl-t">${esc(when)}</span>${open ? `<button type="button" class="hm-tl-l hm-tl-open" ${open}>${esc(x.label)}</button>` : `<span class="hm-tl-l">${esc(x.label)}</span>`}</li>`;
  }

  function homeTeamScopeHtml(d) {
    return typeof teamScopeControlsHtml === 'function' ? teamScopeControlsHtml((d && d.teamDepts) || [], {compact: true}) : '';
  }
  // 자원 예약을 다 읽지 못했을 때의 말. 없다고 하지 않는다.
  const homeResGap = d => d.resLoading ? '자원 예약 확인 중' : d.resError ? '자원 예약 조회 실패' : d.resUnknown ? '오늘 자원 예약 미확인' : d.resPartial ? '자원 예약 일부만 조회' : '';
  const homeResSort = d => [...(d.resources || [])].sort((a, b) => String(a.from || '').localeCompare(String(b.from || '')));
  const homeResList = rows => `<ul class="hm-tl">${rows.map(r => `<li class="hm-tl-car"><span class="hm-tl-t">${esc(r.when || (r.from + (r.to ? '~' + r.to : '')))}</span><span class="hm-tl-l">${esc(r.label)}</span></li>`).join('')}</ul>`;
  // 오른쪽: 오늘 일정(하루 띠 + 목록 + 자리 비움), 자원 예약, 잔여 연차. (자동화는 설정에서 관리, 챙겨 둘 것은 왼쪽)
  function homeTodayOnlyHtml(d) {
    if (!d.loaded) return '';
    const tl = R.homeTimelineCompact(d.timeline, 30);
    const awayLine = R.homeAwayLine(d.away.map(x => ({name: x.name, label: x.label})), 3);
    const gaps = [];
    if (d.scheduleUnknown) gaps.push('그룹웨어 일정 범위 미확인');
    const holiday = (d.holidays || []).map(h => h.title || '휴일').join(' · ');
    const dayInfo = typeof R.homeDayInfo === 'function' ? R.homeDayInfo({date: R.kstNow(new Date()).date, holidays: d.holidays || []}) : null;
    const railOff = homeRailOff(), laneAway = d.away.some(x => x && !x.mine);
    const tlHtml = `<section class="hm-card hm-today" aria-label="${railOff ? '다른 날 일정' : '오늘 일정'}"><div class="hm-card-h"><h3 class="hm-card-k hm-today-k">${railOff ? '그룹웨어 일정' : '근태 · 자원 일정'}</h3>${homeTeamScopeHtml(d)}</div><div id="hmRailBox">${homeRailHtml(d, dayInfo)}</div>${railOff ? '' : `${holiday ? `<div class="hm-empty">그룹웨어 휴일 정보: ${esc(holiday)} (근무 여부는 별도 확인)</div>` : ''}${tl.rows.length ? `<ul class="hm-tl">${tl.rows.map(homeTlRow).join('')}</ul>${tl.more ? `<div class="hm-more">외 ${tl.more}건 · <button class="hm-link" data-act="homeTile" data-v="schedule">일정 달력에서 보기</button></div>` : ''}` : d.scheduleUnknown || d.teamLoading || d.teamError || d.teamUnknown ? '<div class="hm-empty">일정 일부 미확인</div>' : `<div class="hm-empty">${(d.away && d.away.length) || (d.overtime && d.overtime.length) ? '그룹웨어 일정 없음 (막대는 근태 기준 · 구글 별도 확인)' : '그룹웨어 일정 없음 (구글 별도 확인)'}${typeof allowed === 'function' && allowed('googleCalendar') ? ' <button type="button" class="hm-link" data-act="homeTile" data-v="gcal">구글 캘린더 보기</button>' : ''}</div>`}${awayLine && !laneAway ? `<div class="hm-away"><span class="hm-away-k">부재</span> ${esc(awayLine)}</div>` : ''}${d.teamError ? '<div class="hm-empty">직원 근태 조회 실패 (부재 미확인)</div>' : d.teamLoading ? '<div class="hm-empty">직원 근태 확인 중</div>' : d.teamUnknown ? '<div class="hm-empty">직원 근태 미확인</div>' : ''}${gaps.map(x => `<div class="hm-empty">${esc(x)}</div>`).join('')}`}</section>`;
    const homeResSection = () => { const rows = homeResSort(d), gap = homeResGap(d); return hmOff('resources') || (!rows.length && !gap) ? '' : `<section class="hm-card hm-today hm-res" aria-label="오늘 자원 예약"><div class="hm-card-h"><h3 class="hm-card-k hm-today-k">오늘 자원 예약 (직원 전체)</h3></div>${rows.length ? homeResList(rows) : ''}${gap ? `<div class="hm-empty">${gap}</div>` : ''}</section>`; };
    return hmOff('today') ? homeResSection() : tlHtml + (d.loaded ? '' : homeResSection());
  }
  function homeDashHtml(d) {
    if (!d.loaded) return '';
    return homeTodayOnlyHtml(d) + (typeof homeLeaveHtml === 'function' && !hmOff('leave') ? homeLeaveHtml(d) : '');
  }

  // v0.94.0: "놓치기 쉬운 일"을 묻지 않아도 보이게(지난·임박 기한, 하루 넘게 안 읽은 요청 메일, 오래된 답장 확인, 근태 확인, 반려). 누르면 바로 아래에 이유를 펼친다.
  // v1.204: 예전에는 비서 대화로 답했는데, 대화창이 기본으로 꺼진 뒤(v1.193.6)에는 눌러도 아무것도 보이지 않았다. 대화창과 상관없이 홈에서 바로 보인다.
  let homeRiskOpen = false, homeRiskLast = [];
  function homeRiskListHtml() {
    const rows = homeRiskLast.slice(0, 5), more = homeRiskLast.length - rows.length;
    const gap = groupwareTaskGaps() ? '<p class="hm-risk-n">일부 자료 미조회 (누락 가능)</p>' : '';
    return `<div class="hm-risk" id="hmRisk">${rows.length ? `<ul class="hm-next-l">${rows.map(r => `<li><button type="button" class="hm-next-r" data-act="homeNext" data-v="${esc(r.key)}"><span class="hm-next-rt" title="${esc(r.title)}">${esc(r.title)}</span><span class="hm-next-rs${r.level === 0 ? ' hot' : ''}">${esc(r.why.join(' · '))}</span></button></li>`).join('')}</ul>` : ''}${more > 0 ? `<p class="hm-risk-n">외 ${more}건 (할 일 목록)</p>` : ''}${gap}</div>`;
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

  // ---- v1.288.0 홈 화면 배치: 카드 이름만 놓인 작은 배치판에서 끌어 옮긴다(실제 카드를 펼쳐 놓고 옮기던 v1.282 편집 화면은 길고 단추가 많았다) ----
  let homeEditMode = false, homeLayoutUndo = [], homeDndBound = false, homeDragId = '', homeDrawn = '';
  const homeLayoutNow = () => (typeof R.homeLayoutClean === 'function' ? R.homeLayoutClean(typeof store === 'object' && store ? store.get('homeLayout', null) : null) : null);
  const homeLayoutCustom = lay => !!(lay && typeof R.homeLayoutIsDefault === 'function' && !R.homeLayoutIsDefault(lay));
  const homeHidden = () => (Array.isArray(S.settings && S.settings.homeHide) ? S.settings.homeHide : []);
  const homeHideWith = (id, on) => { const rest = homeHidden().filter(x => x !== id); return on ? [...rest, id] : rest; };
  // 구역 배치를 정하는 값. 마지막으로 통째로 그린 때와 다르면 부분 갱신으로는 반영할 수 없다. v1.286.1
  const homeLayoutSig = () => JSON.stringify([homeEditMode, homeLayoutNow(), homeHidden()]);
  // 자리(next)와 숨김(hide)을 한 번에 바꾸고 한 번에 되돌린다.
  function homeLayoutApply(next, hide, pushUndo = true) {
    if (typeof store !== 'object' || !store || typeof R.homeLayoutClean !== 'function') return;
    if (pushUndo) { homeLayoutUndo.push({lay: homeLayoutNow(), hide: [...homeHidden()]}); if (homeLayoutUndo.length > 20) homeLayoutUndo.shift(); }
    if (next) store.set('homeLayout', R.homeLayoutClean(next));
    if (hide) { S.settings.homeHide = hide; saveLocal(); }
    if (S.view === 'home') renderMain();
  }
  function homeWidgetVisible(id) {
    if (id === 'first' || id === 'core') return true;
    if (id === 'chat') return typeof chatOnHome === 'function' ? chatOnHome() : !hmOff('chat');
    return !hmOff(id);
  }
  function homeWidgetBody(id, d) {
    if (id === 'live') return `<div id="hmLive">${typeof homeLiveHtml === 'function' ? homeLiveHtml() : ''}</div>`;
    if (id === 'first') return `<div id="hmWFirst">${d.loaded ? homeFirstHtml(d) : S.error ? '<section class="hm-card hm-next" role="status">그룹웨어 자료 조회 실패 · 새로 고침 후 재확인</section>' : ''}</div>`;
    if (id === 'core') return `<div id="hmWCore">${d.loaded ? homeCoreHtml(d) : '<section class="hm3-core" aria-label="오늘 현황"><ul class="hm3-list">' + '<li class="hm3-row hm-skel" aria-hidden="true"></li>'.repeat(4) + '</ul></section>'}</div>`;
    if (id === 'signals') return `<div id="hmWSignals">${homeSignalsHtml(d)}</div>`;
    if (id === 'budget') return `<div id="hmWBudget">${typeof homeBudgetHtml === 'function' ? homeBudgetHtml(d) : ''}</div>`;
    if (id === 'today') return `<div id="hmDash">${homeTodayOnlyHtml(d)}</div>`;
    if (id === 'leave') return `<div id="hmWLeave">${typeof homeLeaveHtml === 'function' ? homeLeaveHtml(d) : ''}</div>`;
    if (id === 'weather') return `<div id="hmWx">${homeWxHtml()}</div>`;
    if (id === 'news') return `<div id="hmNews">${homeNewsHtml()}</div>`;
    if (id === 'chat') return `<section class="hm3-chat" aria-label="비서에게 묻기">${typeof chatView === 'function' ? chatView() : ''}</section>`;
    if (id === 'policy') return `<div id="hmInfo">${homeInfoHtml()}</div>`;
    return '';
  }
  const homeWidgetMeta = id => (R.HOME_LAYOUT_WIDGETS || []).find(w => w[0] === id) || [id, id, false];
  function homeChipHtml(id, zone) {
    const [wid, label, req] = homeWidgetMeta(id), off = zone === 'hidden';
    const btn = req ? '<span class="hm-req">항상 표시</span>' : `<button type="button" class="hm-sb" data-act="${off ? 'homeWidgetShow' : 'homeWidgetHide'}" data-v="${esc(wid)}" aria-label="${esc(label + (off ? ' 보이기' : ' 숨기기'))}">${off ? '보이기' : '숨기기'}</button>`;
    return `<div class="hm-slot hm-chip" data-w="${esc(wid)}" data-z="${esc(zone)}" draggable="true" tabindex="0" role="group" aria-label="${esc(label + (off ? ', 숨김' : ', 방향키로 옮깁니다'))}"><span class="hm-grip" aria-hidden="true">⠿</span><b>${esc(label)}</b>${btn}</div>`;
  }
  const homeBinHtml = (zone, title, ids, empty) => `<div class="hm-bin hm-bin-${esc(zone)}" data-zone="${esc(zone)}" role="group" aria-label="${esc(title)}"><div class="hm-zone-h">${esc(title)}</div>${ids.map(id => homeChipHtml(id, zone)).join('') || `<div class="hm-zone-empty">${esc(empty)}</div>`}</div>`;
  function homeBoardHtml(lay) {
    const now = JSON.stringify(lay), pick = (act, v, label, on) => `<button type="button" class="btn sm ${on ? 'on' : 'ghost'}" aria-pressed="${on}" data-act="${act}" data-v="${esc(v)}">${esc(label)}</button>`;
    const presets = Object.entries(R.HOME_LAYOUT_PRESETS || {}).map(([k, p]) => pick('homePreset', k, p.label, JSON.stringify(R.homeLayoutPreset(k)) === now)).join('');
    const ratios = (R.HOME_LAYOUT_RATIOS || []).filter(([k]) => k !== 'single').map(([k, lb]) => pick('homeRatio', k, lb, lay.ratio === k)).join('');
    const shown = z => lay[z].filter(homeWidgetVisible), hidden = (R.HOME_LAYOUT_WIDGETS || []).map(w => w[0]).filter(id => !homeWidgetVisible(id));
    const drop = '여기로 끌어 놓기';
    return `<section class="hm-board" tabindex="-1" aria-label="홈 화면 배치 편집"><div class="hm-board-top"><div class="hm-edit-g"><span class="hm-edit-k">추천 배치</span>${presets}</div><div class="hm-edit-g"><span class="hm-edit-k">열 너비</span>${ratios}</div><div class="hm-edit-a">${homeLayoutUndo.length ? '<button type="button" class="btn sm ghost" data-act="homeLayoutUndo">되돌리기</button>' : ''}<button type="button" class="btn sm primary" data-act="homeEditToggle">완료</button></div></div><p class="muted hm-edit-hint">카드를 끌어서 옮기세요. 방향키로도 옮길 수 있고, 바로 저장됩니다.</p>${homeBinHtml('top', '위 (전체 폭)', shown('top'), drop)}<div class="hm-board-cols hm-board-${esc(lay.ratio)}">${homeBinHtml('left', '왼쪽', shown('left'), drop)}${homeBinHtml('right', '오른쪽', shown('right'), drop)}</div>${homeBinHtml('bottom', '아래 (전체 폭)', shown('bottom'), drop)}${homeBinHtml('hidden', '숨긴 카드', hidden, '여기로 끌면 숨겨집니다')}</section>`;
  }
  // 배치를 바꾼 홈. 빈 카드도 감싸 두어야 자료가 늦게 와도 카드 사이 간격이 잡힌다.
  function homeZoneHtml(zone, label, ids, d) {
    const shown = ids.filter(id => homeWidgetVisible(id));
    if (!shown.length) return '';
    const tag = zone === 'right' ? 'aside' : 'div';
    const cls = zone === 'left' ? 'hm-zone hm3-main' : zone === 'right' ? 'hm-zone hm3-rail' : `hm-zone hm-zone-${zone}`;
    return `<${tag} class="${cls}" data-zone="${esc(zone)}" aria-label="${esc(label)}">${shown.map(id => `<div class="hm-slot" data-w="${esc(id)}">${homeWidgetBody(id, d)}</div>`).join('')}</${tag}>`;
  }
  function homeLayoutBindDnd() {
    if (homeDndBound || typeof root !== 'object' || !root || typeof root.addEventListener !== 'function') return;
    homeDndBound = true;
    const clearMarks = () => { for (const el of root.querySelectorAll('.hm-drop-before,.hm-drop-after,.hm-drop-zone,.hm-dragging')) el.classList.remove('hm-drop-before', 'hm-drop-after', 'hm-drop-zone', 'hm-dragging'); };
    root.addEventListener('dragstart', e => {
      const slot = e.target && e.target.closest && e.target.closest('#hm.hm-edit .hm-slot[data-w]');
      if (!slot) return;
      homeDragId = slot.dataset.w || '';
      slot.classList.add('hm-dragging');
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', homeDragId); } catch {}
    });
    root.addEventListener('dragover', e => {
      if (!homeDragId || !$('#hm.hm-edit')) return;
      const slot = e.target && e.target.closest && e.target.closest('#hm.hm-edit .hm-slot[data-w]');
      const zone = e.target && e.target.closest && e.target.closest('#hm.hm-edit [data-zone]');
      if (!slot && !zone) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch {}
      for (const el of root.querySelectorAll('.hm-drop-before,.hm-drop-after,.hm-drop-zone')) el.classList.remove('hm-drop-before', 'hm-drop-after', 'hm-drop-zone');
      if (slot && slot.dataset.w !== homeDragId) {
        const r = slot.getBoundingClientRect();
        slot.classList.add(e.clientY < r.top + r.height / 2 ? 'hm-drop-before' : 'hm-drop-after');
      } else if (zone) zone.classList.add('hm-drop-zone');
    });
    root.addEventListener('drop', e => {
      if (!homeDragId || !$('#hm.hm-edit')) return;
      const slot = e.target && e.target.closest && e.target.closest('#hm.hm-edit .hm-slot[data-w]');
      const zoneEl = e.target && e.target.closest && e.target.closest('#hm.hm-edit [data-zone]');
      const id = homeDragId; homeDragId = ''; clearMarks();
      if (!zoneEl) return;
      e.preventDefault();
      const toZone = zoneEl.dataset.zone, cur = homeLayoutNow();
      if (!cur || !toZone) return;
      if (toZone === 'hidden') {
        if (homeWidgetMeta(id)[2]) toast('이 카드는 숨길 수 없습니다.');
        else homeLayoutApply(null, homeHideWith(id, true));
        return;
      }
      let toIdx = null;
      if (slot && slot.dataset.w !== id) {
        const targetIdx = (cur[toZone] || []).indexOf(slot.dataset.w);
        if (targetIdx >= 0) { const r = slot.getBoundingClientRect(); toIdx = targetIdx + (e.clientY < r.top + r.height / 2 ? 0 : 1); }
      }
      homeLayoutApply(R.homeLayoutMove(cur, id, toZone, toIdx), homeHideWith(id, false));
    });
    root.addEventListener('dragend', () => { homeDragId = ''; clearMarks(); });
  }
  // 편집 중 키: 방향키 위·아래는 한 칸(끝이면 옆 구역), 왼쪽·오른쪽은 그 열로, Esc는 편집 끝. 앱 단축키 통로(handleKey)가 먼저 부른다. 처리했으면 true.
  function homeEditKey(e) {
    if (!homeEditMode || S.view !== 'home') return false;
    const t = e.composedPath()[0], inBoard = !!(t && t.closest && t.closest('#hm.hm-edit'));
    if (e.key === 'Escape') {
      if (!inBoard && (S.menuOpen || $('#overlay > *') || $('#pane:not([hidden]):not([inert])'))) return false; // 위에 열린 창이 먼저 닫힌다
      e.preventDefault(); HOME_ACTS.homeEditToggle(); return true;
    }
    if (!inBoard || !t.classList.contains('hm-chip') || t.dataset.z === 'hidden' || e.altKey || e.ctrlKey || e.metaKey) return false;
    const id = t.dataset.w, cur = homeLayoutNow(), side = {ArrowLeft: 'left', ArrowRight: 'right'}[e.key], step = {ArrowUp: -1, ArrowDown: 1}[e.key];
    if (!side && !step) return false;
    e.preventDefault();
    const next = step ? R.homeLayoutNudge(cur, id, step, (R.HOME_LAYOUT_WIDGETS || []).map(w => w[0]).filter(x => !homeWidgetVisible(x))) : t.dataset.z === side ? cur : R.homeLayoutMove(cur, id, side);
    if (JSON.stringify(next) !== JSON.stringify(cur)) {
      homeLayoutApply(next);
      const again = $(`#hm .hm-chip[data-w="${id}"]`);
      if (again) again.focus();
    }
    return true;
  }
  HOME_ACTS.homeEditToggle = () => {
    homeEditMode = !homeEditMode; homeLayoutUndo = [];
    if (S.view !== 'home') return;
    renderMain();
    const main = $('#main'), back = $('.hm-edit-btn');
    if (homeEditMode) { if (main) main.scrollTop = 0; $('.hm-board')?.focus({preventScroll: true}); }
    else if (back) back.focus({preventScroll: true});
  };
  HOME_ACTS.homePreset = (_el, v) => { if (typeof R.homeLayoutPreset === 'function') homeLayoutApply(R.homeLayoutPreset(v)); };
  HOME_ACTS.homeRatio = (_el, v) => { const cur = homeLayoutNow(); if (cur && v) homeLayoutApply({...cur, ratio: v}); };
  HOME_ACTS.homeLayoutUndo = () => { const prev = homeLayoutUndo.pop(); if (prev) homeLayoutApply(prev.lay, prev.hide, false); };
  HOME_ACTS.homeWidgetHide = (_el, v) => { if (v && !homeWidgetMeta(v)[2]) homeLayoutApply(null, homeHideWith(v, true)); };
  HOME_ACTS.homeWidgetShow = (_el, v) => { if (v) homeLayoutApply(null, homeHideWith(v, false)); };

  // 넓은 화면: 왼쪽은 인사 → 지금 할 일 → 숫자 줄 → 대화, 오른쪽은 오늘 일정과 참고. 좁은 화면에서는 같은 순서로 한 줄로 쌓인다(순서는 CSS order).
  function vHome() {
    const d = homeData();
    if (typeof nameBlindKick === 'function') nameBlindKick();
    homeInfoKick();
    homeLayoutBindDnd();
    const lay = homeLayoutNow();
    homeDrawn = homeLayoutSig();
    if (homeEditMode) return `<div class="hm desk hm3 hm-custom hm-edit" id="hm"><div id="hmHead">${homeHeadHtml(d)}</div>${homeBoardHtml(lay)}</div>`;
    if (!homeLayoutCustom(lay)) {
      const railOffAll = ['today', 'resources', 'leave', 'weather', 'news'].every(x => hmOff(x));
      const chatOff = typeof chatOnHome === 'function' ? !chatOnHome() : hmOff('chat');
      const infoOff = hmOff('policy');
      const gridCls = ['hm3-grid', railOffAll ? 'solo' : '', chatOff ? 'no-chat' : '', infoOff ? 'no-info' : ''].filter(Boolean).join(' ');
      return `<div class="hm desk hm3" id="hm"><div id="hmHead">${homeHeadHtml(d)}</div><div id="hmLive">${typeof homeLiveHtml === 'function' ? homeLiveHtml() : ''}</div><div class="${gridCls}"><div class="hm3-main"><div id="hmTop">${homeTopHtml(d)}</div></div><aside class="hm3-rail" aria-label="오늘 일정과 참고"><h2 class="desk-ref vh">일정과 참고</h2><div id="hmDash">${homeDashHtml(d)}</div><div id="hmWx">${homeWxHtml()}</div><div id="hmNews">${homeNewsHtml()}</div></aside>${chatOff ? '' : `<section class="hm3-chat" aria-label="비서에게 묻기">${typeof chatView === 'function' ? chatView() : ''}</section>`}${infoOff ? '' : `<div class="hm3-info" id="hmInfo">${homeInfoHtml()}</div>`}</div></div>`;
    }
    const leftShown = lay.left.some(id => homeWidgetVisible(id)), rightShown = lay.right.some(id => homeWidgetVisible(id));
    const single = lay.ratio === 'single' || !leftShown || !rightShown;
    const gridCls = ['hm3-grid', 'hm-custom-grid', 'hm-ratio-' + lay.ratio, single ? 'solo' : ''].filter(Boolean).join(' ');
    const cols = leftShown || rightShown ? `<div class="${gridCls}">${homeZoneHtml('left', '왼쪽 열', lay.left, d)}${homeZoneHtml('right', '오른쪽 열', lay.right, d)}</div>` : '';
    return `<div class="hm desk hm3 hm-custom" id="hm"><div id="hmHead">${homeHeadHtml(d)}</div>${homeZoneHtml('top', '상단 전체', lay.top, d)}${cols}${homeZoneHtml('bottom', '하단 전체', lay.bottom, d)}</div>`;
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
    if (info) homeMorph('.hmp-track i', 'height', '--h', () => homeReplaceHtml(info, homeInfoHtml()));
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
  // 사용자가 보기·주제를 바꿔 다시 그릴 때 막대를 앞 값에서 새 값으로 옮긴다. 같은 값으로 다시 그린 막대는 움직이지 않는다.
  function homeMorph(sel, dim, key, run) {
    const now = () => [...root.querySelectorAll(sel)].map(el => [el, getComputedStyle(el).getPropertyValue(key).trim()]), was = now().map(x => x[1]);
    run();
    if (!motionOff()) now().forEach(([el, to], i) => { const from = was.length ? was[i] : '0%'; if (from && to && from !== to) el.animate([{[dim]: from}, {[dim]: to}], {duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)'}); });
  }
  function homePartialRefresh() {
    if (S.view === 'home' && typeof nameBlindKick === 'function') nameBlindKick();
    const head = $('#hmHead'), hm = $('#hm');
    if (S.view !== 'home' || !head || !hm) return false;
    if (homeDrawn && homeDrawn !== homeLayoutSig()) return false; // 편집 켬·끔, 위젯 이동·숨김은 홈을 통째로 다시 그린다
    if (!homeEditMode && typeof chatOnHome === 'function' && !!$('.hm3-chat') !== chatOnHome()) return false; // 대화창이 새로 보이거나 닫힐 때는 자리부터 다시 만들어야 하므로 홈을 통째로 그린다
    const d = homeData();
    if (!hm.classList.contains('hmx-still')) hm.classList.add('hmx-still');
    homeReplaceHtml(head, homeHeadHtml(d));
    if (typeof homeLiveRefresh === 'function') homeLiveRefresh();
    if (hm.classList.contains('hm-custom')) {
      const map = {hmWFirst: () => d.loaded ? homeFirstHtml(d) : '', hmWCore: () => d.loaded ? homeCoreHtml(d) : '', hmWSignals: () => homeSignalsHtml(d), hmWBudget: () => typeof homeBudgetHtml === 'function' ? homeBudgetHtml(d) : '', hmDash: () => homeTodayOnlyHtml(d), hmWLeave: () => typeof homeLeaveHtml === 'function' ? homeLeaveHtml(d) : ''};
      for (const [id, fn] of Object.entries(map)) { const el = $('#' + id); if (el) homeReplaceHtml(el, fn()); }
    } else {
      const dash = $('#hmDash'); if (!dash) return false;
      homeReplaceHtml(dash, homeDashHtml(d));
      const top = $('#hmTop'); if (top) homeReplaceHtml(top, homeTopHtml(d));
    }
    try { if (typeof chatRefresh === 'function' && typeof chatState === 'function' && !chatState().busy && !chatState().msgs.some(m => !m.restored)) chatRefresh(); } catch (e) { logError('home.brief', e.message); }
    return true;
  }

  HOME_ACTS.homeTile = (el, v) => {
    if (['urgent', 'todo', 'wait'].includes(v)) { S.filter = {...S.filter, level: v === 'urgent' ? 'urgent' : v === 'wait' ? 'wait' : 'all', area: 'all', q: '', onlyNew: false, showHidden: false}; S.todayTab = 'mine'; S.todoSrc = 'all'; go('today'); }
    else if (v === 'schedule' || v === 'away') { calendarResetOffset(); if (v === 'away') calendarSetDay(today().replace(/-/g, '')); go('calendar'); }
    else if (v === 'mail') openUnreadMail();
    else if (v === 'mailbox') go('mail');
    else if (v === 'approval') { if (go('approval')) { approvalSetTab('pending'); renderMain(); } } // 이동한 뒤 고정해야 빈 목록이어도 '결재 대기'가 열린다
    else if (v === 'stalled') { if (go('approval')) { approvalSetTab('submitted'); renderMain(); } }
    else if (v === 'reports') HOME_ACTS.tdReportOpen();
    else if (v === 'leave') go('attendance');
    else if (v === 'budget') go('budget');
    else if (v === 'kpi') go('kpi');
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
