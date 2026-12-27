// GW 비서 · 홈 하루 띠(일정 그래프) 그리기와 누름 처리: 보는 날 바꾸기, 줄·칸·빈 시간, 자세히, 다음 근무일 한 줄
// home/home-view.js에서 나눈 조각. 띠가 다시 그려질 때 쓰는 homeRailLast와 시각 도우미(homeNowMin·homeHm·homeDur)는 home-view.js에, 마우스·화살표 움직임은 home/home-rail.js에 있다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // v1.82 하루 띠(일정 그래프) 상태: 보는 날(오늘에서 며칠 뒤)과 고른 칸. 홈 안에서만 쓰는 화면 상태라 S에 두지 않는다.
  // at: 훑어보는 시각(분), pos: 눈금 손잡이가 마지막에 있던 시각, drag: 날을 넘기려고 끄는 중.
  const homeRailSt = {off: 0, sel: '', at: null, pos: null, drag: false};
  const homeRailSay = (m, now) => { const x = R.homeRailAtMin(m, homeRailLast.sc); return [(now ? '지금 ' : '') + x.time, x.text]; }; // [시각, 그 시각에 걸린 것]
  const homeRailRest = () => (homeRailLast.sc.now >= 0 ? homeRailSay(homeRailLast.sc.now, true) : ['', '아래 눈금을 끌거나 ←→로 훑으면 그 시각의 일정과 자리 비움이 보입니다']);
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
          out.timeline.push({from: all ? '' : first ? s.slice(8, 10) + ':' + s.slice(10, 12) : '00:00', to: all || z.length < 12 ? '' : last ? z.slice(8, 10) + ':' + z.slice(10, 12) : '24:00', label: e.title, allDay: all, kind: 'etc', url: e.url || ''});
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
      if (typeof teamDeptMatch === 'function') { const dm = teamDeptMatch(team.cal.depts); aw = aw.filter(x => dm.match(x.dept)); }
      else { const dp = typeof effDept === 'function' ? effDept(team.cal.depts) : ''; if (dp) aw = aw.filter(x => x.dept === dp); }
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
    // 자원 예약은 이 줄 하나에만 둔다: 네 건까지 막대로, 띠에 못 담은 것이 있거나 좁은 화면이면 목록 단추로 모두 본다.
    const resOn = today && !hmOff('resources'), res = resOn ? homeResSort(d) : [], resGap = resOn ? homeResGap(d) : '';
    const rl = R.homeDayRail(res.map((x, ref) => ({...x, ref})), opt); rl.blocks.splice(4);
    if (rl.blocks.length) lanes.push({k: 'r', name: '자원', kind: '자원 예약 (직원 전체)', r: rl});
    // 직원 번호가 있으면 번호로 묶고, 없을 때만 이름·부서로 묶는다. 서로 다른 동명이인은 합치지 않는다.
    const people = [];
    for (const x of (v.away || []).filter(x => x && !x.mine)) {
      const key = x.emp ? 'id:' + String(x.emp) : 'name:' + String(x.name || '') + '\u0000' + String(x.dept || '');
      let person = people.find(p => p.key === key);
      if (!person) { person = {key, name: String(x.name || ''), dept: String(x.dept || ''), items: []}; people.push(person); }
      person.items.push(x);
    }
    const shown = homeRailSt.fewPeople ? people.slice(0, 4) : people; // v1.256 처음부터 모두 보인다(사용자 요청). 많으면 '4명만 보기'로 줄인다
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
      lanes.push({k: 'a' + i, name: person.name, dept: person.dept, r: rr, person: true});
    });
    const schedKnown = !(v.unknown || v.loading || v.loadErr); // 일정을 못 읽었는데 빈 시간을 계산하면 하루가 통째로 비어 보인다
    const gaps = schedKnown && !restDay && off >= 0 && typeof R.homeFreeGaps === 'function' ? R.homeFreeGaps(v.timeline, {startMin: wh.startMin, endMin: wh.endMin, nowMin: today ? nowMin : null}).slice(0, 6) : [];
    homeRailLast.gaps = gaps;
    // 내 일정 칸의 id는 순번이라, 새로 고쳐 앞에 일정이 끼면 다른 일정을 가리킨다. 고를 때 적어 둔 일정(key)을 다시 찾고, 없어졌으면 닫는다.
    const mainL = lanes.find(L => L.main), keys = mainL ? mainL.r.blocks.map(b => b.url || b.time + ' ' + b.label) : [];
    homeRailLast.keys = keys;
    if (homeRailSt.key && /^m\./.test(homeRailSt.sel) && keys[+homeRailSt.sel.slice(2)] !== homeRailSt.key) { const i = keys.indexOf(homeRailSt.key); homeRailSt.sel = i < 0 ? '' : 'm.' + i; }
    const sel = homeRailSt.sel, canRes = typeof allowed !== 'function' || allowed('resource');
    const state = (from, to) => !today ? '' : to <= nowMin ? '지남' : from <= nowMin ? '진행 중' : homeDur(from - nowMin) + ' 뒤';
    // v1.148 겹치는 칸(예: 11~21시 출장과 18~21시 연장근무)은 한 줄에 겹쳐 그리면 아래 것이 가려졌다. 겹치면 줄을 나눠 위아래로 쌓는다(칸 순번·누르기는 그대로).
    const stackRows = bl => { const idx = bl.map((b, i) => i).sort((x, y) => bl[x].left - bl[y].left || bl[y].width - bl[x].width), ends = [], row = new Array(bl.length).fill(0); for (const i of idx) { const b = bl[i]; let k = ends.findIndex(e => e <= b.left + 0.001); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = b.left + b.width; row[i] = k; } return {row, rows: Math.max(1, ends.length)}; };
    const blockKind = (L, b) => L.person ? (b.mixed ? '자리 비움·근무' : b.kind === 'car' ? '근무' : '자리 비움') : L.main ? (b.kind === 'ot' ? '승인된 시간외·휴일근무' : b.kind === 'otp' ? '결재 중인 시간외·휴일근무' : b.kind === 'away' ? '내 휴가·출장' : L.kind) : L.kind;
    const showDept = typeof teamDeptScope === 'function' && teamDeptScope().mode !== 'mine';
    const resInfo = x => (x.who ? [['자원', x.res], ['사용자', x.who], ['목적', x.title]] : [['예약', x.label]]).concat([['기간', x.when]]);
    const blockHtml = (L, b, i) => {
      const st = L.stack, pad = L.main ? 2 : 0, rowStyle = st && st.rows > 1 ? `;top:calc(${(st.row[i] * 100 / st.rows).toFixed(2)}% + ${pad}px);bottom:calc(${(100 - (st.row[i] + 1) * 100 / st.rows).toFixed(2)}% + ${pad}px)` : '';
      const id = L.k + '.' + i, on = sel === id, rs = res[b.ref], tip = rs ? rs.when + ' ' + rs.label : (b.time === '종일' ? '종일 ' : b.time + ' ') + (L.person ? L.name + ' ' : '') + b.label;
      const hoverRows = (rs ? [] : [['이름', L.person ? L.name : ''], ['부서', L.person && L.dept ? L.dept : ''], ['근태명', b.label], ['장소', b.place || ''], ['내용', b.reason || '']]).filter(([, val]) => val);
      const hover = hoverRows.length ? `<span class="dr-hover-card" role="tooltip">${hoverRows.map(([k, val]) => `<span><b>${esc(k)}</b>${esc(val)}</span>`).join('')}</span>` : '';
      return `<button type="button" class="dr-b dr-${b.kind}${b.done ? ' dr-done' : ''}${b.width >= 24 ? ' dr-wide' : ''}${on ? ' on' : ''}" style="left:${b.left}%;width:${b.width}%;--i:${i}${rowStyle}" data-act="homeRailSel" data-v="${esc(id)}" data-row="${st ? st.row[i] : 0}" data-tip="${esc(tip)}" title="${esc(tip)}" aria-pressed="${on}" aria-label="${esc(blockKind(L, b) + ', ' + tip + (b.done ? ' (지남)' : ''))}"><span class="dr-bt">${esc(b.label)}</span>${rs && rs.mark ? `<small class="dr-w">${esc(rs.mark)}</small>` : ''}${hover}</button>`;
    };
    // v1.83 다듬기: 줄마다 둥근 자기 띠(시간 눈금 선 포함). 내 일정 줄에만 점심 빗금과 빈 시간(누를 수 있는 점선 칸)을 놓는다.
    const gapHtml = (g, i) => { const a = P(homeHmMin(g.from)), w = +(P(homeHmMin(g.to)) - a).toFixed(2), on = sel === 'g.' + i; return `<button type="button" class="dr-gap${on ? ' on' : ''}${w >= 14 ? ' dr-wide' : ''}" style="left:${a}%;width:${w}%" data-act="homeRailSel" data-v="g.${i}" data-tip="${esc(g.from + '~' + g.to + ' 빈 시간')}" aria-label="${esc('빈 시간 ' + g.from + '~' + g.to)}"></button>`; };
    // 좁은 칸(너비 24% 미만)은 칸 안에 들어가지 않으면 오른쪽 빈자리에만 적는다(칸 왼쪽 다른 시간대에는 놓지 않는다).
    // 자리가 10% 미만이거나 오른쪽 빈자리에 다 들어가지 않으면 생략한다(아래 목록과 title/aria-label에 전체 이름이 있다).
    const narrowCaps = L => {
      const idOf = i => L.k + '.' + i;
      const bs = L.r.blocks.map(b => ({b, l: Math.max(0, Math.min(100, b.left)), e: Math.max(0, Math.min(100, b.left + b.width)), narrow: b.width < 24 && !!String(b.label || '').trim()}));
      return bs.map((x, i) => {
        if (!x.narrow) return '';
        const others = bs.filter((_, j) => j !== i && (!L.stack || L.stack.row[j] === L.stack.row[i])); // 줄이 다른 칸은 이웃이 아니다
        const nx = others.filter(o => o.l >= x.e - 0.01).sort((p, q) => p.l - q.l)[0];
        const rr = +((nx ? nx.l : 100) - x.e).toFixed(2);
        if (rr < 10) return '';
        const row = L.stack ? L.stack.row[i] : 0;
        const rowTop = L.stack && L.stack.rows > 1 ? `;top:${((row + 0.5) * 100 / L.stack.rows).toFixed(2)}%` : '';
        return `<span class="dr-cap dr-cap-r dr-cap-${esc(x.b.kind)}" data-for="${idOf(i)}" data-row="${row}" style="left:${x.e}%;max-width:${rr}%${rowTop}" aria-hidden="true">${esc(x.b.label)}</span>`;
      }).join('');
    };
    const laneHtml = L => { L.stack = stackRows(L.r.blocks); return `<div class="dr-lane${L.main ? ' dr-lane-m' : ''}"><span class="dr-lk"${L.person ? ` title="${esc(L.name + (showDept && L.dept ? ' · ' + L.dept : ''))}"` : ''}>${esc(L.person ? L.name.slice(0, 4) : L.name)}</span><div class="dr-track" style="${L.stack.rows > 1 ? `height:${(L.main ? 38 : 26) + (L.stack.rows - 1) * 24}px` : ''}"${L.main ? ` data-act="homeRailAt" data-v="${esc(d8)}" title="빈 곳을 누르면 그 시각을 고릅니다"` : ''}>${L.main ? `<i class="dr-lunch" style="left:${r.lunch.left}%;width:${r.lunch.width}%" aria-hidden="true"></i>${gaps.map(gapHtml).join('')}` : ''}${L.r.blocks.map((b, i) => blockHtml(L, b, i)).join('')}${narrowCaps(L)}</div></div>`; };
    // 고른 것: 칸(줄.순번) · 빈 시간(g.순번) · 내 일정 줄의 한 시각(t.분)
    const [sk, si] = String(sel || '').split('.');
    let pick = '', band = null;
    const resBtn = (a, z) => canRes ? `<button type="button" class="hm-link" data-act="homeRailRes" data-v="${esc(d8)}" data-s="${esc(a)}" data-e="${esc(z)}">이 시간 자원 예약</button>` : '';
    const calBtn = () => ''; // v1.188: 달력에서 보기 버튼 삭제(사용자 요청)
    const evBtn = (L, b) => { const open = L.main ? homeEvOpen(b, b.time) : ''; return open ? `<button type="button" class="hm-link" ${open}>그룹웨어에서 열기</button>` : ''; }; // 칸을 누르면 지금처럼 자세히가 열리고, 여는 것은 그 안에서 한다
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
        band = b.width >= 100 ? null : [fa, za]; // 온종일이면 띠 전체를 두르지 않는다
        const meta = [b.time === '종일' ? '종일' : b.time, b.time === '종일' ? '' : state(fa, za)].filter(Boolean);
        const details = L.person && b.details && b.details.length > 1 ? b.details : [b.time === '종일' ? b.label + ' 종일' : b.label + ' ' + b.time];
        const detailRows = res[b.ref] ? resInfo(res[b.ref]).filter(x => x[1]) : [
          L.person ? ['이름', L.name] : [],
          L.person && L.dept ? ['부서', L.dept] : [],
          ['구분', blockKind(L, b)],
          ['근태명', b.label],
          ['시간', details.join(' · ')],
          b.place ? ['장소', b.place] : [],
          b.reason ? ['내용', b.reason] : []
        ].filter(x => x.length);
        pick = pickBox(blockKind(L, b), res[b.ref] ? res[b.ref].label : b.label, '', L.k === 'r' ? (canRes ? `<button type="button" class="hm-link" data-act="homeRailRes" data-v="${esc(d8)}" data-s="" data-e="">자원 예약 보기</button>` : '') : evBtn(L, b) + calBtn(L.person ? '근태 달력에서 보기' : '달력에서 보기'));
        pick = pick.replace('</div><div class="dr-pick-a">', `<dl class="dr-pick-details">${detailRows.map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl></div><div class="dr-pick-a">`);
      }
    }
    const dayName = today ? '오늘' : off === 1 ? '내일' : off === 2 ? '모레' : off === -1 ? '어제' : off === -2 ? '그제' : off > 0 ? `${off}일 뒤` : `${-off}일 전`;
    const dl = `${+d8.slice(4, 6)}/${+d8.slice(6)}${di && di.dow ? `(${di.dow})` : ''}`;
    const iso = `${d8.slice(0, 4)}-${d8.slice(4, 6)}-${d8.slice(6)}`;
    const pickDay = typeof dateField === 'function' ? dateField('hmRailDate', iso, '볼 날', {cls: 'dr-date'}) : `<b class="dr-day">${esc(dl)}</b>`;
    const nav = `<div class="dr-top"><div class="dr-nav" role="group" aria-label="볼 날 고르기"><button type="button" class="dr-nb" data-act="homeRailDay" data-v="-1" aria-label="전날 보기"${off > -HOME_RAIL_SPAN ? '' : ' disabled'}>‹</button>${pickDay}<button type="button" class="dr-nb" data-act="homeRailDay" data-v="1" aria-label="다음 날 보기"${off < HOME_RAIL_SPAN ? '' : ' disabled'}>›</button><span class="dr-rel${today ? ' on' : ''}" aria-live="polite">${esc(dayName)}</span>${off ? '<button type="button" class="hm-link dr-back" data-act="homeRailDay" data-v="0">오늘로</button>' : ''}</div><div class="dr-lg" aria-hidden="true"><span><i class="dr-lg-e"></i>일정</span><span><i class="dr-lg-a"></i>부재·시간외</span>${lanes.some(x => x.k === 'r') ? '<span><i class="dr-lg-c"></i>자원</span>' : ''}${gaps.length ? '<span><i class="dr-lg-f"></i>빈 시간</span>' : ''}</div></div>`;
    const notes = [];
    if (r.allDay.length) notes.push(`<span class="dr-allday"><i aria-hidden="true"></i>종일 <b>${esc(r.allDay.join(', '))}</b></span>`);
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
    if (resGap) notes.push(`<span>${resGap}${canRes && !d.resLoading ? ' <button type="button" class="hm-link" data-act="homeTile" data-v="reserve">자원 예약 화면 열기</button>' : ''}</span>`);
    if (res.length) notes.push(`<button type="button" class="hm-link hm-btn dr-rmore${homeRailSt.allRes || rl.blocks.length < res.length ? ' must' : ''}" data-act="homeRailResAll" aria-expanded="${!!homeRailSt.allRes}">자원 예약 ${res.length}건 ${homeRailSt.allRes ? '목록 접기' : '모두 보기'}</button>`);
    if (people.length > 4) notes.push(`<button type="button" class="hm-link hm-btn" data-act="homeRailPeople" aria-expanded="${!homeRailSt.fewPeople}">${!homeRailSt.fewPeople ? '4명만 보기' : `외 ${people.length - 4}명 모두 보기`}</button>`);
    if (d8 >= t8 && typeof teamPlannedGapNote === 'function') { const gapNote = teamPlannedGapNote(d8.slice(0, 6)); if (gapNote) notes.push(`<span>${esc(gapNote)}</span>`); }
    if (r.outside) notes.push(`<span>이 시간대 밖 일정 ${r.outside}건</span>`);
    const free = gaps.length ? `<div class="dr-free"><span class="dr-free-k">${today ? '남은 빈 시간' : '빈 시간'}</span>${gaps.slice(0, 3).map((g, i) => `<button type="button" class="dr-fc${sel === 'g.' + i ? ' on' : ''}" data-act="homeRailSel" data-v="g.${i}" aria-pressed="${sel === 'g.' + i}">${esc(g.from)}~${esc(g.to)}</button>`).join('')}${gaps.length > 3 ? `<span class="dr-free-m">외 ${gaps.length - 3}곳</span>` : ''}</div>` : restDay || (today && nowMin >= wh.endMin) ? '' : `<div class="dr-free"><span class="dr-free-k">빈 시간</span><span class="dr-free-m">${schedKnown ? '근무 시간 안에 30분 넘게 빈 곳이 없습니다' : '일정을 확인하지 못해 빈 시간을 계산하지 않았습니다'}</span></div>`;
    const tl = !today && typeof R.homeTimelineCompact === 'function' ? R.homeTimelineCompact(v.timeline, 30) : null;
    const list = res.length && homeRailSt.allRes ? homeResList(res) : tl && tl.rows.length ? `<ul class="hm-tl">${tl.rows.map(homeTlRow).join('')}</ul>${tl.more ? `<div class="hm-more">외 ${tl.more}건</div>` : ''}` : '';
    const spans = lanes.flatMap(L => L.r.blocks.map((b, i) => { const t = b.time === '종일' ? [0, 1440] : b.time.split('~').map(homeHmMin); return {id: L.k + '.' + i, k: L.person ? (b.kind === 'car' && !b.mixed ? 'w' : 'a') : L.k, who: L.k, name: L.person ? L.name : b.label, f: t[0], t: t[1]}; }));
    homeRailLast.sc = {spans: spans.concat(r.allDay.map(name => ({id: '', k: 'm', name, f: 0, t: 1440}))), free: gaps.map(g => [homeHmMin(g.from), homeHmMin(g.to)]), sched: schedKnown, team: !v.teamUnknown, now: today && r.now.inRange ? nowMin : -1};
    const pos = homeRailSt.pos = Math.min(endH * 60, Math.max(S0, homeRailSt.pos ?? (today ? nowMin : wh.startMin)));
    const past = today ? `<div class="dr-past" aria-hidden="true"><i class="dr-veil" id="drPast" style="width:${r.now.left}%"></i></div>` : '';
    const over = `<div class="dr-over" aria-hidden="true">${band ? `<i class="dr-band" style="left:${P(band[0])}%;width:${Math.max(0.6, +(P(band[1]) - P(band[0])).toFixed(2))}%"></i>` : ''}${today && r.now.inRange ? `<div class="dr-now${r.now.edge ? ' dr-edge-' + r.now.edge : ''}" id="drNow" style="left:${r.now.left}%"><b><span class="dr-hm">${esc(r.now.label)}</span><span class="dr-ss"></span></b></div>` : ''}<div class="dr-hover" id="drHover" hidden><b></b></div></div>`;
    return `<div class="dr dr2" id="dayRail" role="group" aria-label="${esc(`${dayName} ${dl} 시간표 (${startH}시부터 ${endH}시)`)}" data-sh="${startH}" data-eh="${endH}" style="--hrs:${endH - startH}">${nav}<div class="dr-body">${past}<div class="dr-lanes">${lanes.map(laneHtml).join('')}</div>${over}<div class="dr-ticks" aria-hidden="true">${r.ticks.map((t, ti, all) => `<span class="dr-tick${t.h % 2 && ti && ti < all.length - 1 ? ' dr-odd' : ''}" style="left:${t.left}%">${t.h}</span>`).join('')}</div><div class="dr-scrub" tabindex="0" role="slider" aria-label="시각 훑어보기" aria-valuemin="${S0}" aria-valuemax="${endH * 60}" aria-valuenow="${pos}" aria-valuetext="${homeMinHm(pos)}"></div></div><p class="dr-say" id="drSay">${homeRailRest().map((x, i) => (i ? `<span>${esc(x)}</span>` : `<b>${esc(x)}</b>`)).join(' ')}</p>${pick}${free}${notes.length ? `<div class="dr-note">${notes.join('')}</div>` : ''}${list}</div>`;
  }
  // 고른 칸만 바뀌면 하루 띠만 다시 그리고, 누른 단추로 초점을 돌려준다(홈 전체를 다시 그리지 않는다).
  // 좁은 칸 안에 글자가 실제로 들어가면(글자 너비 + 여백이 칸 너비 이하) 칸 안에 쓰고 옆 이름은 숨긴다. 오른쪽 빈자리에도 다 들어가지 않으면 생략한다.
  function homeRailFit(scope) {
    const rail = scope && (scope.id === 'dayRail' ? scope : scope.querySelector && scope.querySelector('#dayRail'));
    if (!rail) return;
    const caps = [...rail.querySelectorAll('.dr-cap')], blks = [...rail.querySelectorAll('.dr-b')];
    rail.querySelectorAll('.dr-b:not(.dr-wide)').forEach(b => {
      const t = b.querySelector('.dr-bt');
      if (!t) return;
      const fit = t.scrollWidth + 8 <= b.clientWidth;
      b.classList.toggle('dr-fit', fit);
      caps.forEach(c => {
        if (c.dataset.for !== b.dataset.v) return;
        c.hidden = fit;
        if (!fit && c.scrollWidth > c.clientWidth + 1) c.hidden = true;
      });
    });
    for (const c of caps) {
      if (c.hidden || !(c.offsetWidth > 0)) continue;
      const rEnd = c.offsetLeft + c.offsetWidth, row = c.dataset.row, lane = c.parentNode;
      const hit = el => el !== c && !el.hidden && el.parentNode === lane && el.dataset && el.dataset.row === row && el.dataset.v !== c.dataset.for && el.offsetWidth > 0 && el.offsetLeft >= c.offsetLeft - 1 && rEnd > el.offsetLeft - 2;
      if (blks.some(hit) || caps.some(hit)) c.hidden = true;
    }
  }
  function homeRailPaint(focusAct, focusV) {
    const box = $('#hmRailBox');
    if (!box || !homeRailLast) return;
    const html = homeRailHtml(homeRailLast.d, homeRailLast.day);
    if (typeof htmlSet === 'function') htmlSet(box, html); else box.innerHTML = html;
    const t = focusAct && [...box.querySelectorAll('[data-act]')].find(el => el.dataset.act === focusAct && (el.dataset.v || '') === (focusV || ''));
    if (t) t.focus({preventScroll: true});
  }
  HOME_ACTS.homeRailPeople = () => { homeRailSt.fewPeople = !homeRailSt.fewPeople; if (homeRailLast) { const box = $('#hmRailBox'); if (box) htmlSet(box, homeRailHtml(homeRailLast.d, homeRailLast.day)); } };
  HOME_ACTS.homeRailResAll = () => { homeRailSt.allRes = !homeRailSt.allRes; homeRailPaint('homeRailResAll'); };
  HOME_ACTS.homeRailSel = (el, v) => {
    const id = String(v || '');
    const prev = homeRailSt.sel;
    homeRailSt.sel = !id || prev === id ? '' : id;
    homeRailSt.key = /^m\./.test(homeRailSt.sel) && homeRailLast && homeRailLast.keys ? homeRailLast.keys[+homeRailSt.sel.slice(2)] || '' : '';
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
    const dir = Math.sign(off - homeRailOff());
    homeRailSt.at = homeRailSt.pos = null;
    homeRailSt.off = Math.min(Math.max(-HOME_RAIL_SPAN, off | 0), HOME_RAIL_SPAN);
    homeRailSt.sel = '';
    const d8 = homeD8(R.kstNow(new Date()).date.replace(/-/g, ''), homeRailSt.off);
    try { if (typeof ensureTeam === 'function') ensureTeam(d8.slice(0, 6)); } catch (err) { logError('home.rail', err.message); }
    if (typeof homePartialRefresh === 'function' && homePartialRefresh() && focusV !== undefined) {
      const nbs = [...root.querySelectorAll('#dayRail [data-act="homeRailDay"]')].filter(b => !b.disabled);
      const nb = nbs.find(b => b.dataset.v === String(focusV)) || nbs[0];
      if (nb) nb.focus({preventScroll: true});
    }
    const L = dir && $('#dayRail .dr-lanes'); if (L) L.classList.add(dir > 0 ? 'in-r' : 'in-l'); // 넘긴 쪽에서 들어온다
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
