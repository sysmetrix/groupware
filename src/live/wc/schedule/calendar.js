// GW 비서 · 일정 달력 (month grid, drag to change to-do due)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 일정 달력 (month grid, drag to change to-do due) -----
  function vCalendar() {
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + S.cal.offset);
    const y = base.getFullYear(), mo = base.getMonth();
    ensureTeam(`${y}${String(mo + 1).padStart(2, '0')}`);
    const mkNow = `${y}${String(mo + 1).padStart(2, '0')}`, sched = calSchedEnsure(mkNow), schedKnown = calSchedKnown(mkNow);
    const first = new Date(y, mo, 1), startDow = first.getDay(), last = new Date(y, mo + 1, 0).getDate();
    const items = calendarItems();
    const t0 = today();
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push('<div class="c out"></div>');
    for (let dnum = 1; dnum <= last; dnum++) {
      const iso = `${y}-${String(mo + 1).padStart(2, '0')}-${String(dnum).padStart(2, '0')}`;
      const dow = (startDow + dnum - 1) % 7;
      const its = items.filter(x => x.date === iso);
      const d8 = iso.replace(/-/g, ''), tm = teamOf(d8);
      cells.push(`<div class="c ${iso === t0 ? 'today' : ''} ${S.cal.day === d8 ? 'picked' : ''} ${dow === 0 || its.some(x => x.cls === 'h') ? 'sun' : dow === 6 ? 'sat' : ''}" data-drop-date="${iso}" data-act="calDay" data-v="${d8}"><div class="dn"><button type="button" class="btn sm ghost" data-cal-date="${iso}" data-act="calDay" data-v="${d8}" aria-label="${iso} 상세 내역 보기, 직원 근태 ${tm.length}건, 일정·기한 ${its.length}건${schedKnown ? '' : '(그룹웨어 일정 확인 전)'}" aria-expanded="${S.cal.day === d8}" ${iso === t0 ? 'aria-current="date"' : ''}>${dnum}</button>${iso === t0 ? '<span class="vh">오늘</span>' : ''}</div>${calCellHtml(tm, d8, its.map(it => `<button type="button" class="ev ${it.cls}"${it.gc ? ` style="--gc:${it.gc}"` : ''} ${it.todo && !it.cont ? `draggable="true" data-drag="todo:${esc(it.todo)}"` : ''} data-act="${it.cls !== 'e' && hasTarget(it) ? 'calItem' : 'calDay'}" data-v="${d8}" data-k="${esc(it.key || '')}" data-url="${esc(it.url || '')}" title="${esc(it.tag + ' · ' + it.text)}">${esc(it.text)}</button>`))}</div>`);
    }
    // 여러 날 일정은 첫날(이미 시작했으면 오늘) 한 번만 싣는다. 달력에 직원 근태가 보이면 내 휴가는 앞으로 7일만 그쪽에 나오므로 그 뒤의 것은 여기서 보탠다.
    const later = new Date(Date.parse(t0 + 'T00:00:00Z') + 6 * 86400000).toISOString().slice(0, 10);
    const myLater = S.team && S.team[monthKey()] && S.team[monthKey()].cal ? calLeaveItems().filter(x => x.date > later) : [];
    const upAll = [...items, ...myLater].filter(x => x.date >= t0 && x.cls !== 'h' && (!x.cont || x.date === t0)).sort((a, b) => a.date.localeCompare(b.date));
    const upcoming = upAll.slice(0, 30), upMore = upAll.length - upcoming.length;
    // v1.9.0: 달력에 보이는 직원 휴가·출장도 앞으로 7일은 날짜별 한 줄로 보탠다(달력과 목록이 서로 다른 말을 하지 않게).
    const teamSoon = [], showDept = teamDeptScope().mode !== 'mine';
    for (let i = 0; i < 7; i++) { const dt = new Date(Date.parse(t0 + 'T00:00:00Z') + i * 86400000).toISOString().slice(0, 10), d8 = dt.replace(/-/g, ''); const l = (teamEntries(d8.slice(0, 6)).byDate[d8] || []).filter(x => x.kind); if (l.length) teamSoon.push({date: dt, d8, l: l.sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0))}); }
    const teamRows = teamSoon.map(g => ({date: g.date, pri: 1, html: `<div class="ag-row ag-team" role="button" tabindex="0" data-act="calDay" data-v="${g.d8}"><span class="ag-tag">직원 근태</span><span class="ag-chips">${g.l.map(x => `<span class="ag-chip${x.mine ? ' me' : ''}">${esc(x.name)}${x.mine ? '(나)' : showDept && x.dept ? `(${esc(x.dept)})` : ''} · ${esc(x.kind === 'ot' ? x.label + (x.state === 'miss' ? ' ✗' : x.state === 'ok' ? ' ✓' : '') : x.label)}${x.time ? ' ' + esc(x.time) : ''}</span>`).join('')}</span></div>`}));
    // 색 안내는 이 달 달력에 실제로 나온 것만 한 줄로 보인다. 쓰이지 않은 색까지 늘어놓으면 두 줄이 되고 읽지 않게 된다.
    const shownCls = new Set([...cells.join('').matchAll(/class="ev ([^"]*)"/g)].flatMap(m => { const c = m[1].trim().split(/\s+/); return c.includes('me') ? [c[0], c[0] + ' me'] : [c[0], c[0] + ' other']; }));
    const inMonth = c => (c === 'tm-l' ? ['tm-l', 'tm-t', 'tm-p', 'tm-s'].some(k => shownCls.has(k + ' other')) : c === 'l' ? shownCls.has('l') || shownCls.has('tm-l me') : c === 'n' ? ['tm-o', 'tm-w', 'tm-n'].some(k => shownCls.has(k)) : shownCls.has(c));
    const legend = [['e', '일정'], ...(calGoogleOn() ? [['g', calGoogleFast() ? '구글 일정(바탕은 캘린더 색)' : '구글 일정(읽기만)']] : []), ['l', '내 휴가'], ['d', '기한'], ['a', '근태 확인·출장'], ['tm-t me', '내 출장'], ['tm-s me', '내 근무일대체'], ['t', '내 할 일(끌어 옮기기)'], ['h', '휴일'], ['tm-l', '직원 근태'], ['tm-o', '내 시간외 퇴근 확인됨'], ['tm-w', '내 시간외·휴일근무 지문 확인 필요'], ['n', '✓ 지문 확인 · ✗ 지문 없음']].filter(([c]) => inMonth(c));
    // v1.106.9: 날짜별로 묶은 아젠다. 왼쪽에 날짜·남은 날, 오른쪽에 그날의 일정·기한·할 일·직원 근태(내 것 먼저).
    const DOW = ['일', '월', '화', '수', '목', '금', '토'];
    const agRows = [...teamRows, ...upcoming.map(it => ({date: it.date, pri: 0, html: `<div class="ag-row ag-${it.cls === 'd' ? (R.dday(it.date) <= 1 ? 'urgent' : 'due') : it.cls === 't' ? 'todo' : it.cls === 'a' ? 'att' : it.cls === 'h' ? 'ref' : 'ev'}" role="button" tabindex="0" data-act="${hasTarget(it) ? 'calItem' : it.todo ? 'calTodo' : 'calDay'}" data-v="${it.date.replace(/-/g, '')}" data-k="${esc(it.key || '')}" data-id="${esc(it.todo || '')}" data-url="${esc(it.url || '')}" data-title="${esc(it.title || it.text)}"${gwOpenAttrs(it)}><span class="ag-tag">${esc(it.tag.split(' · ')[0])}</span><span class="ag-t">${esc(it.text)}</span></div>`}))].sort((a, b) => a.date.localeCompare(b.date) || a.pri - b.pri);
    const agDays = [];
    for (const r of agRows) { const g = agDays[agDays.length - 1]; if (g && g.date === r.date) g.rows.push(r.html); else agDays.push({date: r.date, rows: [r.html]}); }
    const agenda = agDays.length ? `<div class="ag" role="list">${agDays.map(g => { const n = R.dday(g.date), dow = DOW[new Date(g.date + 'T00:00:00Z').getUTCDay()]; return `<section class="ag-day${n === 0 ? ' today' : n === 1 ? ' soon' : ''}" role="listitem" aria-label="${esc(`${+g.date.slice(5, 7)}월 ${+g.date.slice(8)}일 ${dow}요일 ${n === 0 ? '오늘' : ddayText(n)}`)}"><div class="ag-date"><b>${+g.date.slice(8)}</b><span>${+g.date.slice(5, 7)}월 · ${dow}</span><em>${n === 0 ? '오늘' : n === 1 ? '내일' : ddayText(n)}</em></div><div class="ag-items">${g.rows.join('')}</div></section>`; }).join('')}</div>` : '<div class="list"><div class="empty"><b>앞으로 조회된 일정·기한이 없습니다</b></div></div>';

    return `${pgh('일정·예약', '', `<span class="cal-nav" role="group" aria-label="보는 달"><button class="btn sm icon" data-act="calPrev" aria-label="이전 달">${ic('back')}</button><b class="cal-month" aria-live="polite">${y}년 ${mo + 1}월</b><button class="btn sm icon u-transform-scalex-1" data-act="calNext" aria-label="다음 달">${ic('back')}</button><button class="btn sm" data-act="calToday">이번 달</button></span><button class="btn sm primary" data-act="calNew" data-v="${S.cal.day || ''}">${ic('plus')}일정 등록</button><button class="btn sm ${S.cal.opts ? 'on' : ''}" data-act="calOpts" aria-expanded="${!!S.cal.opts}" title="표시할 종류·부서와 색 설명">${ic('eye')}보기 설정</button><button class="btn sm" data-act="openUrl" data-url="${esc(S.raw.data.schedule?.url || '')}" data-title="그룹웨어 일정">${ic('ext')}그룹웨어 일정</button>`)}
${teamBar(y, mo)}${calStatusHtml(mkNow, sched)}
${legend.length ? `<div class="legend cal-legend">${legend.map(([c, n]) => `<span><i class="ev ${c}" style="display:inline-block;margin:0;padding:0;width:12px;height:12px"></i>${n}</span>`).join('')}</div>` : ''}
<div class="cal-layout ${S.cal.day ? 'has-day' : ''}"><div class="cal">${WD.map(w => `<div class="h">${w}</div>`).join('')}${cells.join('')}</div>${teamDayPanel(items)}</div>
<h2>다가오는 일정·기한</h2>${agenda}${upMore > 0 ? `<p class="muted">외 ${upMore}건은 달력에서 날짜를 눌러 확인하세요.</p>` : ''}`;
  }
  const hasTarget = it => !!((it.key && S.a.actions.some(x => x.key === it.key)) || it.url);
  // 그룹웨어 일정(cls 'e')은 그 일정의 원래 화면을 연다. 달력 칸 안의 일정은 예전처럼 날짜를 고르고, 여는 것은 날짜 상세와 '다가오는 일정·기한'에서 한다.
  const gwOpenAttrs = it => (it.cls === 'e' && it.url ? ` title="그룹웨어에서 이 일정 열기" aria-label="${esc(`${it.date} ${it.title || it.text} 일정, 그룹웨어에서 열기`)}"` : '');
  const calLeaveItems = () => (S.raw.data.leave?.history || S.raw.data.leave?.upcoming || []).filter(u => u && u.start).map(u => ({date: ymd8(u.start), text: `${u.kind}${u.days ? ' ' + fmtDays(u.days) : ''}`, tag: '내 휴가', cls: 'l'}));
  function calendarItems() {
    const out = [];
    const sc = calSchedData(monthKey());
    for (const e of sc.events) { const sameDay = String(e.end || '').slice(0, 8) === String(e.start || '').slice(0, 8), st = dtm12(e.start).slice(11), en = e.end ? (sameDay ? dtm12(e.end).slice(11) : dtm12(e.end).slice(5)) : ''; const days = calEventDays(e); days.forEach((day, di) => out.push({date: day, cont: di > 0, text: `${e.allDay || di ? '' : st + ' '}${e.title}${days.length > 1 ? ` (${di + 1}/${days.length}일)` : ''}`, title: e.title, when: e.allDay ? (sameDay || !e.end ? '종일' : `종일 · ${ymd8(e.start).slice(5)} ~ ${ymd8(e.end).slice(5)}`) : `${st}${en ? ' ~ ' + en : ''}`, place: e.place || '', people: e.people || '', tag: e.calendar || '일정', cls: 'e', url: e.url || ''})); }
    for (const h of sc.holidays) out.push({date: ymd8(h.date), text: h.title, tag: '휴일', cls: 'h'});
    out.push(...calGoogleItems(monthKey()));
    const teamOn = !!(S.team && S.team[monthKey()] && S.team[monthKey()].cal);
    if (!teamOn) out.push(...calLeaveItems());
    for (const d of S.a.deadlines) { const ow = d.key && S.a.actions.find(a => a.key === d.key); const hot = !ow || (isMine(ow) && ['overdue', 'urgent', 'todo'].includes(stateOf(ow))); out.push({date: d.date, text: `${d.time ? d.time + ' ' : ''}${d.title}`, tag: hot ? `기한 · ${d.source}` : `기한(확인용) · ${d.source}`, cls: hot ? 'd' : 'h', key: d.key, url: d.url}); }
    for (const x of S.a.actions.filter(x => x.type === 'attendance')) out.push({date: String(x.when).slice(0, 10), text: x.headline || x.title, tag: '근태 확인', cls: 'a', key: x.key});
    if (!teamOn) for (const r of S.raw.data.attendance?.days || []) if (/출장/.test(r.item || '')) out.push({date: ymd8(r.date), text: r.item, tag: '출장', cls: 'a'});
    if (S.pane.extract) for (const x of S.pane.extract.deadlines) out.push({date: x.date, text: x.context, tag: '본문 기한', cls: 'd'});
    for (const t of S.todos.filter(t => t.due && t.status !== 'done')) out.push({date: t.due, text: t.title, tag: '내 할 일', cls: 't', todo: t.id, url: t.url});
    return out;
  }

  // ----- 직원 근태 레이어 (휴가·출장·시간외 퇴근 지문) -----
  const TEAM_STATE = {ok: ['✓', '퇴근 지문 확인'], miss: ['✗', '지문 없음'], short: ['!', '신청 종료 전 퇴근'], wait: ['예정', '아직 진행 전'], info: ['', '']};
  function teamCfg() { const cs = S.cal; cs.layers = cs.layers || {leave: true, trip: true, ot: true, swap: true}; if (cs.layers.swap === undefined) cs.layers.swap = true; cs.day = cs.day || ''; return cs; }
  // R2: 다른 영역(홈)이 달력에서 고를 날을 정할 때 부르는 주인 함수(YYYYMMDD, 빈 값이면 고르지 않음).
  function calendarSetDay(d8) { teamCfg().day = d8; }
  function monthKey() { const b = new Date(); b.setDate(1); b.setMonth(b.getMonth() + S.cal.offset); return `${b.getFullYear()}${String(b.getMonth() + 1).padStart(2, '0')}`; }
  // 근태·출장 신청 내역(시간·장소·사유)을 한 번만 읽어 10분 동안 모든 화면이 같이 쓴다.
  function loadApps() {
    const c = S.appsC;
    if (c && c.user === currentKey && Date.now() - c.at < (c.err ? 60000 : 10 * 60000)) return c.p; // 실패한 결과는 1분만 쓰고 다시 읽는다
    const owner = currentKey;
    const p = GW.teamPlanned().then(r => { const out = {apps: r.apps, me: r.me, idx: R.appInfoIndex(r.apps)}; if (S.appsC && S.appsC.p === p) S.appsC.data = out; return out; });
    S.appsC = {at: Date.now(), user: owner, p, data: null, err: ''};
    p.catch(e => { if (S.appsC && S.appsC.p === p) S.appsC.err = String((e && e.message) || e || '조회 실패').slice(0, 80); });
    p.then(() => { if (owner === currentKey && S.open && ['attendance', 'calendar', 'today', 'home', 'gsync'].includes(S.view) && !S.focus) render(); }, e => { logError('apps', e.message); if (owner === currentKey && S.open && ['attendance', 'gsync'].includes(S.view)) renderMain(); });
    return p;
  }
  const myAppInfos = d8 => { const dt = S.appsC && S.appsC.user === currentKey && S.appsC.data; return dt ? (dt.idx[`${dt.me}|${d8}`] || []) : null; };
  const appsReady = () => !!(S.appsC && S.appsC.data);
  const appsError = () => (S.appsC && S.appsC.user === currentKey && !S.appsC.data && S.appsC.err) || '';
  function appsReload() { S.appsC = null; loadApps().catch(() => {}); }
  function appInfoHtml(list) {
    return list.map(i => `<div style="line-height:1.75;margin-top:4px"><b>${esc(i.item)}</b>${i.pending ? ' <span class="bdg info">신청 상태 확인 필요</span>' : ' <span class="bdg info">승인 완료</span>'}${i.time ? ` · ${esc(i.time)}` : ''}${i.place ? `<br><span class="muted">장소</span> ${esc(i.place)}` : ''}${i.route ? `<br><span class="muted">경로</span> ${esc(i.route)}` : ''}${i.reason ? `<br><span class="muted">사유·목적</span> ${esc(i.reason)}` : ''}${i.transport ? `<br><span class="muted">교통</span> ${esc(i.transport)}` : ''}${i.noDoc ? ` <span class="muted">(${esc(i.noDoc)})</span>` : ''}</div>`).join('');
  }
  function ensureTeam(mk) {
    S.team = S.team || {};
    const cur = S.team[mk], todayKey = R.kstNow(new Date()).date;
    if (cur && (cur.busy || (cur.asOf === todayKey && Date.now() - (cur.at || 0) < 10 * 60000 && cur.user === currentKey) || (cur.err && Date.now() - (cur.at || 0) < 10 * 60000))) return; // 실패도 10분 동안은 자동 재조회하지 않는다(새로 읽기 버튼으로 재시도) // 같은 날 10분 이내 자료만 재사용
    if (!GW.teamAttendance || !allowed('teamAttendance')) return;
    const lastD = new Date(Number(mk.slice(0, 4)), Number(mk.slice(4)), 0).getDate();
    const todayY = R.kstNow(new Date()).date.replace(/-/g, '');
    const monthEnd = mk + String(lastD).padStart(2, '0');
    const owner = currentKey;
    ensureTeamOrg();
    S.team[mk] = {busy: true, rows: null, err: ''};
    // 지문이 있는 과거·오늘은 근태 기록, 아직 오지 않은 날은 신청 현황(결재 중 포함)으로 채운다
    const yest = R.kstNow(new Date(Date.now() - 86400000)).date.replace(/-/g, ''); // 근태 기록 조회는 오늘을 포함하면 빈 결과가 나와 어제까지만 읽는다
    const past = mk + '01' <= yest ? GW.teamAttendance({from: mk + '01', to: monthEnd < yest ? monthEnd : yest}) : Promise.resolve([]);
    const appsP = GW.teamPlanned ? loadApps() : Promise.reject(new Error('직원 근태 신청 조회 기능을 사용할 수 없습니다'));
    // v1.148 지난 날도 신청 현황(includePast)으로 채우고, 일별 기록은 지문과 신청 없는 날의 기록으로 합친다(R.mergeAttendanceRows). 근태가 둘 이상인 날 하나만 보이던 것을 고쳤다.
    const planned = appsP.then(p => (p ? R.expandPlanned(p.apps, {fromYmd: mk + '01', toYmd: monthEnd, todayYmd: todayY, meCd: p.me, includePast: true}) : []));
    Promise.all([past, planned, appsP])
      .then(([rows, fut, ap]) => { if (owner !== currentKey) return; const all = R.mergeAttendanceRows(rows, fut, {todayYmd: todayY}); const plannedDepts = [...new Set(((ap && ap.apps) || []).map(a => String(a && a.deptNm || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')); S.team[mk] = {busy: false, rows: all, err: '', cal: R.buildTeamCalendar(all, new Date(), ap && ap.idx), plannedDepts, at: Date.now(), asOf: todayY === R.kstNow(new Date()).date.replace(/-/g, '') ? R.kstNow(new Date()).date : todayY, user: currentKey, planned: fut.length}; })
      .catch(e => { if (owner !== currentKey) return; S.team[mk] = {busy: false, rows: null, err: String(e.message || e).slice(0, 80), at: Date.now(), user: currentKey}; logError('team', e.message); })
      .finally(() => { if (S.view === 'calendar' || S.view === 'today' || S.view === 'home' || (S.view === 'settings' && typeof $ === 'function' && $('#teamDeptPickBox'))) renderMain(); });
  }
  // 부서 필터 기본값은 내 부서(전략경영실). 사용자가 '전체 부서'나 다른 부서를 고르면 설정(S.settings.teamDeptScope)에 저장해 달력·홈·비서가 함께 따른다.
  const TEAM_ORG_ORDER = ['전략경영실', '윤리감사', '부천시여성회관', '부천여성청소년센터', '부천시청소년센터', '산울림청소년센터', '소사청소년센터', '부천시청소년상담복지센터', '부천시건강가정지원센터', '고리울청소년센터', '부천시일쉼지원센터', '대표이사'];
  const TEAM_ORG_HIDDEN = ['이사회', '이사장', '전략기획부', '경영지원부'];
  const TEAM_ORG = {busy: false, tree: null, at: 0, user: '', err: ''};
  function teamDeptOrgBusy() { return !!(TEAM_ORG.busy && TEAM_ORG.user === (typeof currentKey !== 'undefined' ? currentKey : '')); }
  function ensureTeamOrg() {
    const owner = typeof currentKey !== 'undefined' ? currentKey : '';
    const fresh = TEAM_ORG.user === owner && (TEAM_ORG.busy || (TEAM_ORG.tree && Date.now() - TEAM_ORG.at < 30 * 60000) || (TEAM_ORG.err && Date.now() - TEAM_ORG.at < 60000));
    if (fresh) return;
    if (typeof GW !== 'object' || !GW || typeof GW.organizationTree !== 'function') return;
    TEAM_ORG.busy = true; TEAM_ORG.user = owner; TEAM_ORG.err = '';
    Promise.resolve(GW.organizationTree())
      .then(tree => {
        if (TEAM_ORG.user !== owner || (typeof currentKey !== 'undefined' && currentKey !== owner)) return;
        TEAM_ORG.tree = Array.isArray(tree) ? tree : [];
        TEAM_ORG.at = Date.now(); TEAM_ORG.err = '';
      })
      .catch(e => {
        if (TEAM_ORG.user !== owner) return;
        TEAM_ORG.err = String((e && e.message) || e || '조직도 조회 실패').slice(0, 80);
        TEAM_ORG.at = Date.now();
        if (typeof logError === 'function') logError('team.org', TEAM_ORG.err);
      })
      .finally(() => {
        if (TEAM_ORG.user !== owner) return;
        TEAM_ORG.busy = false;
        if (S.menuOpen === 'teamDept') teamDeptPopSync();
        if (S.view === 'settings' && typeof $ === 'function' && $('#teamDeptPickBox')) renderMain();
        else if (S.view === 'calendar') renderMain();
        else if (S.view === 'home' && typeof homePartialRefresh === 'function') homePartialRefresh();
      });
  }
  const teamDeptNorm = d => (typeof R === 'object' && R && typeof R.attDeptBase === 'function' ? R.attDeptBase(d) : String(d || '').trim());
  const myDept = () => teamDeptNorm((S.raw && S.raw.principal && S.raw.principal.deptName) || '전략경영실');
  const myDeptReal = () => teamDeptNorm((S.raw && S.raw.principal && S.raw.principal.deptName) || '');
  function teamDeptScope() {
    return typeof R === 'object' && R && typeof R.attTeamDeptScope === 'function' ? R.attTeamDeptScope(S.settings && S.settings.teamDeptScope) : {mode: 'mine', depts: []};
  }
  function teamSetDeptScope(next) {
    const sc = typeof R === 'object' && R && typeof R.attTeamDeptScope === 'function' ? R.attTeamDeptScope(next) : {mode: 'mine', depts: []};
    S.settings = S.settings || {};
    if (sc.mode === 'mine') delete S.settings.teamDeptScope; else S.settings.teamDeptScope = sc;
    if (S.cal && S.cal.dept !== undefined) delete S.cal.dept;
    return typeof saveLocal === 'function' ? saveLocal() : true;
  }
  function teamKnownDepts(extra = []) {
    const owner = typeof currentKey !== 'undefined' ? currentKey : '';
    const tree = TEAM_ORG.user === owner && Array.isArray(TEAM_ORG.tree) ? TEAM_ORG.tree : [];
    const seen = [...(Array.isArray(extra) ? extra : []), ...(teamDeptScope().depts || [])];
    for (const t of Object.values(S.team || {})) {
      for (const d of (t && t.cal && t.cal.depts) || []) if (d) seen.push(d);
      for (const d of (t && t.plannedDepts) || []) if (d) seen.push(d);
    }
    if (typeof R === 'object' && R && typeof R.attOrgDepts === 'function') {
      return R.attOrgDepts(tree, {myDept: myDept(), extra: seen, official: TEAM_ORG_ORDER, hidden: TEAM_ORG_HIDDEN});
    }
    const me = myDept(), set = new Set([me, ...seen.map(teamDeptNorm)].filter(Boolean));
    return [...set].sort((a, b) => (a === me ? -1 : b === me ? 1 : a.localeCompare(b, 'ko')));
  }
  function teamDeptMatch(availableDepts = []) {
    const cfg = teamCfg();
    if (cfg.dept !== undefined) {
      const dp = teamDeptNorm(cfg.dept);
      return {mode: dp ? 'pick' : 'all', depts: dp ? [dp] : [], all: !dp, empty: false, label: dp || '전체 부서', match: d => !dp || teamDeptNorm(d) === dp};
    }
    const sc = teamDeptScope();
    if (typeof R === 'object' && R && typeof R.attDeptFilter === 'function') return R.attDeptFilter(sc, {myDept: myDeptReal(), availableDepts, fallbackDept: '전략경영실'});
    const dp = availableDepts.includes(myDept()) ? myDept() : (availableDepts.includes('전략경영실') ? '전략경영실' : '');
    return {mode: 'mine', depts: dp ? [dp] : [], all: !dp, empty: false, label: dp || '우리 부서', match: d => !dp || teamDeptNorm(d) === dp};
  }
  const effDept = depts => { const dm = teamDeptMatch(depts); return dm.all ? '' : dm.depts.length === 1 ? dm.depts[0] : ''; };
  function teamPlannedGapNote(mk, availableDepts = []) {
    const t = (S.team || {})[mk];
    if (!t || !t.cal || typeof R !== 'object' || !R || typeof R.attScopeMissingPlanned !== 'function') return '';
    const sc = teamDeptScope();
    const known = teamKnownDepts(availableDepts.length ? availableDepts : (t.cal.depts || []));
    return R.attScopeMissingPlanned(sc, {myDept: myDept(), plannedDepts: t.plannedDepts || [], allDepts: known})
      ? '오늘·예정 근태 신청은 그룹웨어 조회 권한에 따라 우리 부서만 보일 수 있습니다(지난 날 기록은 선택한 부서 포함).' : '';
  }
  function teamDeptCounts(mk) {
    const t = (S.team || {})[mk], counts = new Map();
    if (!t || !t.cal || !t.cal.byDate) return counts;
    for (const list of Object.values(t.cal.byDate)) {
      for (const x of list || []) {
        const d = teamDeptNorm(x && x.dept);
        if (d) counts.set(d, (counts.get(d) || 0) + 1);
      }
    }
    return counts;
  }
  function teamScopeLabel(sc, compact = false) {
    if (sc.mode === 'all') return compact ? '전체 부서' : '부서 선택';
    if (sc.mode === 'pick') {
      if (!sc.depts.length) return '부서 선택';
      return sc.depts.length === 1 ? sc.depts[0] : `${sc.depts[0]} 외 ${sc.depts.length - 1}${compact ? '' : '곳'}`;
    }
    return compact ? '우리 부서' : '부서 선택';
  }
  function teamScopeControlsHtml(depts = [], {modeAct = 'calDeptMode', compact = false} = {}) {
    ensureTeamOrg();
    const sc = teamDeptScope(), open = S.menuOpen === 'teamDept';
    const trigLabel = teamScopeLabel(sc, compact);
    const active = compact ? sc.mode !== 'mine' : sc.mode === 'pick';
    const chev = typeof ic === 'function' ? ic('chev') : '';
    const trig = `<button type="button" class="dept-trig${compact ? ' is-compact' : ''}${active ? ' is-custom' : ''}" data-act="teamDeptPop" aria-haspopup="dialog" aria-expanded="${open}" aria-label="${esc('근태 일정 표시 부서 선택, 현재 ' + (sc.mode === 'all' ? '전체 부서' : sc.mode === 'pick' && sc.depts.length ? sc.depts.join(', ') : myDept()))}">${active ? '<i class="dept-dot" aria-hidden="true"></i>' : ''}<span class="dept-trig-lbl">${esc(trigLabel)}</span>${chev}</button>`;
    if (compact) return `<div class="hm-dept-ctrl is-compact">${trig}</div>`;
    const curMode = sc.mode === 'all' ? 'all' : sc.mode === 'mine' ? 'mine' : '';
    const seg = typeof segBar === 'function' ? segBar('근태 일정 표시 부서', modeAct, [['mine', '우리 부서'], ['all', '전체 부서']], curMode) : '';
    return `<div class="hm-dept-ctrl">${seg}${trig}</div>`;
  }
  function teamDeptGridHtml(depts, selected, {act = 'teamDeptToggle', counts = null, mine = ''} = {}) {
    const sel = new Set(selected || []), checkIco = typeof ic === 'function' ? ic('check') : '✓';
    return depts.map(d => {
      const on = sel.has(d), cnt = counts && counts.get(d);
      const badge = d === mine ? '<span class="dept-tag">내 부서</span>' : cnt ? `<span class="dept-cnt">${cnt}건</span>` : '';
      return `<button type="button" class="dept-opt${on ? ' on' : ''}" data-act="${esc(act)}" data-v="${esc(d)}" data-dept-item="${esc(d.toLowerCase())}" aria-pressed="${on}"><span class="dept-chk" aria-hidden="true">${on ? checkIco : ''}</span><span class="dept-name">${esc(d)}</span>${badge}</button>`;
    }).join('');
  }
  function teamDeptPopBodyHtml(q = '') {
    const sc = teamDeptScope(), me = myDept(), depts = teamKnownDepts();
    const mk = S.view === 'calendar' ? monthKey() : (typeof R === 'object' && R && typeof R.kstNow === 'function' ? R.kstNow(new Date()).date.slice(0, 7).replace('-', '') : monthKey());
    const counts = teamDeptCounts(mk), gapNote = teamPlannedGapNote(mk, depts);
    const stat = sc.mode === 'all' ? `전체 ${depts.length}개 부서` : sc.mode === 'pick' ? `${sc.depts.length}개 선택 · 전체 ${depts.length}개` : `우리 부서 · 전체 ${depts.length}개`;
    const closeIco = typeof ic === 'function' ? ic('x') : '×';
    const srchIco = typeof ic === 'function' ? ic('search') : '';
    const grid = teamDeptGridHtml(depts, sc.mode === 'pick' ? sc.depts : [], {act: 'teamDeptToggle', counts, mine: me});
    const busy = teamDeptOrgBusy();
    return `<div class="dept-pop-h"><div><b>근태 일정 표시 부서</b><span class="dept-pop-stat">${esc(stat)}</span></div><button type="button" class="btn sm icon ghost" data-act="closeOverlay" aria-label="닫기">${closeIco}</button></div>
      <div class="dept-pop-quick" role="group" aria-label="빠른 범위 선택">
        <button type="button" class="dept-qbtn${sc.mode === 'mine' ? ' on' : ''}" data-act="teamDeptQuick" data-v="mine" aria-pressed="${sc.mode === 'mine'}"><b>우리 부서만</b><span>${esc(me)}</span></button>
        <button type="button" class="dept-qbtn${sc.mode === 'all' ? ' on' : ''}" data-act="teamDeptQuick" data-v="all" aria-pressed="${sc.mode === 'all'}"><b>전체 부서</b><span>${depts.length}개 부서 모두</span></button>
      </div>
      <div class="dept-pop-sec"><div class="dept-pop-sub"><span>부서 직접 선택</span>${busy ? '<span class="muted"><span class="spin"></span> 조직도 불러오는 중…</span>' : '<span class="muted">여러 부서를 함께 고를 수 있습니다</span>'}</div>${depts.length >= 5 ? `<label class="dept-srch">${srchIco}<input type="search" id="deptPopQ" placeholder="부서 이름 찾기" aria-label="부서 이름 찾기" value="${esc(q)}" autocomplete="off"></label>` : ''}</div>
      <div class="dept-grid" id="deptPopGrid" role="group" aria-label="부서 목록">${grid}<div class="dept-empty muted" id="deptPopEmpty" hidden>찾은 부서가 없습니다.</div></div>
      ${gapNote ? `<div class="dept-pop-note" role="status">${esc(gapNote)}</div>` : ''}
      <div class="dept-pop-f"><button type="button" class="btn sm ghost" data-act="teamDeptReset"${sc.mode === 'mine' ? ' disabled' : ''}>우리 부서로 초기화</button><button type="button" class="btn sm primary" data-act="closeOverlay">완료</button></div>`;
  }
  function teamDeptPopHtml(pos = '') {
    ensureTeamOrg();
    return `<div class="menu dept-pop" role="dialog" aria-modal="true" aria-label="근태 일정 표시 부서" data-stop="1"${pos ? ` style="${esc(pos)}"` : ''}>${teamDeptPopBodyHtml('')}</div>`;
  }
  function teamDeptPopFilter(val = '') {
    const grid = typeof $ === 'function' ? $('#deptPopGrid') : null;
    if (!grid) return;
    const kw = String(val || '').trim().toLowerCase();
    let shown = 0;
    for (const el of grid.querySelectorAll('[data-dept-item]')) {
      const hit = !kw || (el.dataset.deptItem || '').includes(kw);
      el.hidden = !hit;
      if (hit) shown++;
    }
    const empty = typeof $ === 'function' ? $('#deptPopEmpty') : null;
    if (empty) empty.hidden = shown > 0;
  }
  function teamDeptPopSync() {
    const pop = typeof $ === 'function' ? $('#overlay .dept-pop') : null;
    if (!pop) return;
    const qEl = pop.querySelector('#deptPopQ'), q = qEl ? qEl.value : '', hadQ = !!(qEl && typeof root !== 'undefined' && root.activeElement === qEl);
    const gridOld = pop.querySelector('#deptPopGrid'), scrollTop = gridOld ? gridOld.scrollTop : 0;
    pop.innerHTML = teamDeptPopBodyHtml(q);
    if (q) teamDeptPopFilter(q);
    const gridNew = pop.querySelector('#deptPopGrid');
    if (gridNew) gridNew.scrollTop = scrollTop;
    if (hadQ) { const nq = pop.querySelector('#deptPopQ'); if (nq) { nq.focus({preventScroll: true}); nq.setSelectionRange(q.length, q.length); } }
  }
  function teamEntries(mk) {
    const cfg = teamCfg(), t = (S.team || {})[mk];
    if (!t || !t.cal) return {byDate: {}, problems: [], depts: []};
    const dm = teamDeptMatch(t.cal.depts);
    const keep = x => cfg.layers[x.kind] && dm.match(x.dept) && (!cfg.mine || x.mine);
    const byDate = {};
    for (const [d, l] of Object.entries(t.cal.byDate)) { const f = l.filter(keep); if (f.length) byDate[d] = f; }
    return {byDate, problems: t.cal.problems.filter(keep), depts: t.cal.depts};
  }
  const teamOf = d8 => (teamEntries(monthKey()).byDate[d8] || []);
  function teamChip(x) {
    const st = TEAM_STATE[x.state] || TEAM_STATE.info;
    const cls = x.kind === 'leave' ? 'tm-l' : x.kind === 'trip' ? 'tm-t' : x.kind === 'swap' ? 'tm-s' : x.kind === 'ot' && !x.mine ? 'tm-p' : x.state === 'ok' ? 'tm-o' : x.state === 'wait' ? 'tm-n' : 'tm-w';
    const txt = x.kind === 'ot' && x.mine ? `${x.name} 시간외 ${st[0]}` : `${x.name} ${x.label.replace(/^(관내|관외)/, '$1 ')}`;
    return `<span class="ev ${cls} ${x.mine ? 'me' : ''}" title="${esc(x.name + ' · ' + x.dept + ' · ' + x.label + (x.detail ? ' · ' + x.detail : ''))}">${esc(txt)}</span>`;
  }
  // 날짜 칸이 길어져 달력이 세로로 끝없이 늘어나지 않게 한다: 같은 종류의 직원 근태는 한 칩('연장근무 6명')으로 묶고, 한 칸에 보이는 줄은 최대 5줄이며 나머지는 '+N건'을 눌러 하루 상세에서 본다.
  // 내 일정·기한·내 근태가 먼저, 다른 직원은 그다음이다. '칸마다 모두 펼치기'를 켜면 예전처럼 전부 보인다.
  const CAL_CELL_ROWS = 5;
  function teamGroupChip(l, d8) {
    const x = l[0], cls = x.kind === 'leave' ? 'tm-l' : x.kind === 'trip' ? 'tm-t' : x.kind === 'swap' ? 'tm-s' : 'tm-p', showDept = typeof teamDeptScope === 'function' && teamDeptScope().mode !== 'mine';
    return `<button type="button" class="ev ${cls}" data-act="calDay" data-v="${d8}" title="${esc(l.map(y => (showDept && y.dept ? `${y.name}(${y.dept})` : y.name)).join(', '))}">${esc(x.label.replace(/^(관내|관외)/, '$1 '))} ${l.length}명</button>`;
  }
  function calCellHtml(tm, d8, itemChips) {
    const rows = itemChips.map(html => ({n: 1, html}));
    for (const x of tm.filter(y => y.mine)) rows.push({n: 1, html: teamChip(x)});
    const groups = new Map();
    for (const x of tm.filter(y => !y.mine)) { const k = x.kind + '|' + x.label; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
    for (const l of [...groups.values()].sort((a, b) => b.length - a.length)) rows.push(l.length > 1 ? {n: l.length, html: teamGroupChip(l, d8)} : {n: 1, html: teamChip(l[0])});
    if (teamCfg().full || rows.length <= CAL_CELL_ROWS) return rows.map(r => r.html).join('');
    const hidden = rows.slice(CAL_CELL_ROWS - 1).reduce((n, r) => n + r.n, 0);
    return rows.slice(0, CAL_CELL_ROWS - 1).map(r => r.html).join('') + `<button type="button" class="ev more" data-act="calDay" data-v="${d8}">+${hidden}건 더 보기</button>`;
  }
  function teamBar(y, mo) {
    const cfg = teamCfg(), mk = Number.isInteger(y) && Number.isInteger(mo) ? `${y}${String(mo + 1).padStart(2, '0')}` : monthKey(), t = (S.team || {})[mk] || {};
    const te = teamEntries(mk);
    const lay = [['leave', '휴가'], ['trip', '출장·교육'], ['ot', '시간외·휴일근무'], ['swap', '근무일대체']];
    const quiet = !t.busy && !t.err;
    const status = t.busy ? '<span class="muted"><span class="spin"></span> 직원 근태를 불러오는 중…</span>' : t.err ? `<span class="muted">직원 근태를 읽지 못했습니다(${esc(t.err)}) <button class="btn sm" data-act="calTeamReload">다시</button></span>` : t.rows ? `<span class="muted">직원 ${new Set(t.rows.map(r => r.emp)).size}명 · 읽기 전용 · 휴가·출장·교육·시간외·휴일근무·근무일대체를 신청 현황대로 모두 표시</span>` : '';
    const gapNote = teamPlannedGapNote(mk, te.depts);
    const pr = te.problems;
    return `<div class="teambar teambar-scope"><span class="teambar-lbl">근태 부서</span>${teamScopeControlsHtml(te.depts, {modeAct: 'calDeptMode'})}${gapNote ? `<span class="muted teambar-note" role="status">${esc(gapNote)}</span>` : ''}${!quiet ? status : ''}</div>${S.cal.opts ? `<div class="teambar">${segBar('표시할 근태', 'calLayer', lay, k => !!cfg.layers[k])}
      <label class="chk"><input type="checkbox" data-act="calMine" ${cfg.mine ? 'checked' : ''}> 내 것만</label> <label class="chk"><input type="checkbox" data-act="calFull" ${cfg.full ? 'checked' : ''}> 칸마다 모두 펼치기</label>${quiet ? status : ''}</div>` : ''}
      ${cfg.layers.ot && t.rows ? (pr.length ? `<div class="box warn tprob"><b>내 시간외·휴일근무 지문 확인 필요 ${pr.length}건</b> <span class="muted">(평일 시간외는 퇴근 지문, 근무일이 아닌 날의 시간외는 출근·퇴근 지문 확인)</span>${pr.slice(0, 4).map(p => `<div class="tp ${p.mine ? 'me' : ''}" role="button" tabindex="0" data-act="calDay" data-v="${p.date}"><span class="bdg ${p.state === 'miss' ? 'urgent' : 'check'}">${p.state === 'miss' ? '지문 없음' : '일찍 퇴근'}</span> <b>${esc(p.name)}</b>${p.mine ? ' (나)' : ''} <span class="muted">${esc(p.date.slice(4, 6))}/${esc(p.date.slice(6))} · ${esc(p.detail)}</span></div>`).join('')}${pr.length > 4 ? `<div class="muted">외 ${pr.length - 4}건은 날짜를 눌러 확인하세요</div>` : ''}</div>` : (S.cal.opts ? `<div class="muted tprob">조회된 내 시간외 신청일에 퇴근 지문 누락이 없습니다.</div>` : '')) : ''}`;
  }
  function teamDayPanel(items) {
    const cfg = teamCfg(), d8 = cfg.day;
    if (!d8) return '';
    const iso = d8.slice(0, 4) + '-' + d8.slice(4, 6) + '-' + d8.slice(6, 8);
    const day = new Date(Number(d8.slice(0, 4)), Number(d8.slice(4, 6)) - 1, Number(d8.slice(6, 8)));
    const l = teamOf(d8), its = (items || []).filter(x => x.date === iso), t = (S.team || {})[d8.slice(0, 6)] || {};
    const known = typeof calSchedKnown !== 'function' || calSchedKnown(d8.slice(0, 6));
    const status = !known ? (calSchedBusy(d8.slice(0, 6)) ? '그룹웨어 일정을 읽는 중입니다.' : '그룹웨어 일정을 읽지 못했습니다. 이 날 일정이 더 있을 수 있습니다.') : t.busy ? '직원 근태를 불러오는 중입니다.' : t.err ? '직원 근태를 읽지 못했습니다. 보기 설정에서 다시 조회해 주세요.' : !t.cal ? '직원 근태를 확인하지 못했습니다.' : '';
    const grp = [['ot', '시간외·휴일근무'], ['leave', '휴가'], ['trip', '출장·교육'], ['swap', '근무일대체']];
    const todoIts = its.filter(x => x.cls === 't');
    const schedIts = its.filter(x => x.cls !== 't');
    const row = it => `<div class="cal-day-item"><div class="cal-day-item-top"><span class="bdg tag">${esc(it.tag)}</span>${hasTarget(it) ? `<button type="button" class="cal-day-link" data-act="calItem" data-k="${esc(it.key || '')}" data-url="${esc(it.url || '')}"${gwOpenAttrs(it)}>${esc(it.title || it.text)}</button>` : it.todo ? `<button type="button" class="cal-day-link" data-act="calTodo" data-id="${esc(it.todo)}">${esc(it.title || it.text)}</button>` : `<b>${esc(it.title || it.text)}</b>`}</div>${it.when ? `<div class="muted cal-day-meta">${esc(it.when)}</div>` : ''}${it.place ? `<div class="cal-day-meta"><span class="muted">장소</span> ${esc(it.place)}</div>` : ''}${it.people ? `<div class="cal-day-meta"><span class="muted">참석자</span> ${esc(it.people)}</div>` : ''}${it.eid ? `<button type="button" class="btn sm" data-act="gvEdit" data-v="${esc(it.eid)}">구글에서 열어 수정</button>` : ''}</div>`;
    const sec = (cls, title, count, body) => `<section class="cal-sec cal-sec-${cls}" aria-label="${esc(title)}"><div class="cal-sec-h"><span class="cal-sec-dot" aria-hidden="true"></span><h3>${esc(title)}</h3><span class="cal-sec-c">${count}건</span></div><div class="cal-sec-b">${body}</div></section>`;
    return `<aside class="box cal-day" aria-label="${esc(iso)} 상세 내역"><div class="cal-day-head"><div><h2>${esc(iso)} (${WD[day.getDay()]})</h2><span class="muted">표시 중인 내역 ${its.length + l.length}건</span></div>${typeof allowed === 'function' && allowed('resource') ? `<button type="button" class="btn sm" data-act="calReserve" data-v="${esc(String(iso).replace(/-/g, ''))}">이 날 자원 예약</button>` : ''}<button type="button" class="btn sm" data-act="calNew" data-v="${esc(d8)}">이 날 일정 등록</button><button type="button" class="btn sm ghost" data-act="calDay" data-v="" aria-label="날짜 상세 닫기">닫기</button><div class="cal-day-att" role="group" aria-label="이 날 내 근태"><span class="muted">내 근태</span><button type="button" class="btn sm" data-act="quickAtt" data-t="leave" data-v="${esc(d8)}">휴가 신청 준비</button><button type="button" class="btn sm" data-act="quickAtt" data-t="trip" data-v="${esc(d8)}">출장 신청 준비</button><button type="button" class="btn sm" data-act="goAttendanceDay" data-v="${esc(d8)}">내 근태 보기</button></div></div>
      ${status ? `<p class="muted" role="status">${esc(status)}</p>` : ''}
      ${!l.length && !its.length && !status ? '<p class="muted">표시할 내역이 없습니다.</p>' : ''}
      <div class="cal-secs">${todoIts.length ? sec('todo', '내 할 일', todoIts.length, todoIts.map(row).join('')) : ''}${schedIts.length ? sec('sched', '일정·기한', schedIts.length, schedIts.map(row).join('')) : ''}${grp.map(([k, n]) => { const g = l.filter(x => x.kind === k); return g.length ? sec(k, n, g.length, g.map(x => { const st = TEAM_STATE[x.state] || TEAM_STATE.info; return `<div class="cal-day-item ${x.mine ? 'me' : ''}"><div class="cal-day-item-top"><b>${esc(x.name)}</b><span class="muted">${esc(x.dept)}</span><span class="cal-day-lbl">${esc(x.label)}</span>${x.kind === 'ot' ? `<span class="bdg ${x.state === 'ok' ? 'confirm' : x.state === 'miss' ? 'urgent' : x.state === 'wait' ? 'info' : 'check'}">${st[0]} ${st[1]}</span>` : ''}</div>${x.detail ? `<div class="muted cal-day-meta">${esc(x.detail)}</div>` : ''}</div>`; }).join('')) : ''; }).join('')}</div></aside>`;
  }
  // 다른 영역이 달력을 이번 달로 돌릴 때 쓰는 창구(R2: S.cal 은 일정·예약 영역만 바꾼다).
  function calendarResetOffset() { S.cal.offset = 0; }
