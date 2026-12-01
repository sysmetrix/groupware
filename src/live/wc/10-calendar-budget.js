// GW 비서 · 일정 달력 (month grid, drag to change to-do due)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 일정 달력 (month grid, drag to change to-do due) -----
  function vCalendar() {
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + S.cal.offset);
    const y = base.getFullYear(), mo = base.getMonth();
    ensureTeam(`${y}${String(mo + 1).padStart(2, '0')}`);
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
      cells.push(`<div class="c ${iso === t0 ? 'today' : ''} ${S.cal.day === d8 ? 'picked' : ''} ${dow === 0 || its.some(x => x.cls === 'h') ? 'sun' : dow === 6 ? 'sat' : ''}" data-drop-date="${iso}" data-act="calDay" data-v="${d8}"><div class="dn"><button type="button" class="btn sm ghost" data-cal-date="${iso}" data-act="calDay" data-v="${d8}" aria-label="${iso} 상세 내역 보기, 직원 근태 ${tm.length}건, 일정·기한 ${its.length}건" aria-expanded="${S.cal.day === d8}" ${iso === t0 ? 'aria-current="date"' : ''}>${dnum}</button>${iso === t0 ? '<span class="vh">오늘</span>' : ''}</div>${tm.slice(0, its.length ? 2 : 3).map(teamChip).join('')}${its.slice(0, tm.length ? 1 : 3).map(it => `<button type="button" class="ev ${it.cls}" ${it.todo ? `draggable="true" data-drag="todo:${esc(it.todo)}"` : ''} data-act="${hasTarget(it) ? 'calItem' : 'calDay'}" data-v="${d8}" data-k="${esc(it.key || '')}" data-url="${esc(it.url || '')}" title="${esc(it.tag + ' · ' + it.text)}">${esc(it.text)}</button>`).join('')}${(() => { const tMore = tm.length - (its.length ? 2 : 3), eMore = its.length - (tm.length ? 1 : 3); return tMore > 0 || eMore > 0 ? `<span class="muted cal-more">${[tMore > 0 ? `직원 +${tMore}명` : '', eMore > 0 ? `일정 외 ${eMore}건` : ''].filter(Boolean).join(' · ')}</span>` : ''; })()}</div>`);
    }
    const upcoming = items.filter(x => x.date >= t0 && x.cls !== 'h').sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12);
    // v1.9.0: 달력에 보이는 직원 휴가·출장도 앞으로 7일은 날짜별 한 줄로 보탠다(달력과 목록이 서로 다른 말을 하지 않게).
    const teamSoon = [];
    for (let i = 0; i < 7; i++) { const dt = new Date(Date.parse(t0 + 'T00:00:00Z') + i * 86400000).toISOString().slice(0, 10), d8 = dt.replace(/-/g, ''); const l = (teamEntries(d8.slice(0, 6)).byDate[d8] || []).filter(x => x.kind === 'leave' || x.kind === 'trip'); if (l.length) teamSoon.push({date: dt, d8, l: l.sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0))}); }
    const teamRows = teamSoon.map(g => ({date: g.date, html: `<div class="row" role="button" tabindex="0" data-act="calDay" data-v="${g.d8}" style="grid-template-columns:110px 1fr auto"><span class="bdg tag">직원 근태</span><div class="mn"><div class="t">${esc(g.l.slice(0, 3).map(x => `${x.name}${x.mine ? '(나)' : ''} ${x.label}`).join(' · '))}${g.l.length > 3 ? ` 외 ${g.l.length - 3}명` : ''}</div></div><div class="w">${esc(g.date.slice(5).replace('-', '/'))} · ${ddayText(R.dday(g.date))}</div></div>`}));
    const legend = [['e', '일정'], ['l', '내 휴가'], ['d', '기한'], ['a', '근태 확인·출장'], ['t', '내 할 일(끌어서 날짜 변경)'], ['h', '휴일'], ['tl', '직원 휴가'], ['tt', '직원 출장·교육'], ['to', '내 시간외 퇴근 확인됨'], ['tw', '내 시간외·휴일근무 지문 확인 필요'], ['n', '칩 기호: ✓ 퇴근 지문 확인 · ✗ 지문 없음 · 예정 확인 전']];
    return `${pgh('일정·예약', '', `<span class="cal-nav" role="group" aria-label="보는 달"><button class="btn sm icon" data-act="calPrev" aria-label="이전 달">${ic('back')}</button><b class="cal-month" aria-live="polite">${y}년 ${mo + 1}월</b><button class="btn sm icon" data-act="calNext" aria-label="다음 달" style="transform:scaleX(-1)">${ic('back')}</button><button class="btn sm" data-act="calToday">이번 달</button></span><button class="btn sm ${S.cal.opts ? 'on' : ''}" data-act="calOpts" aria-expanded="${!!S.cal.opts}" title="표시할 종류·부서와 색 설명">${ic('eye')}보기 설정</button><button class="btn sm" data-act="openUrl" data-url="${esc(S.raw.data.schedule?.url || '')}" data-title="그룹웨어 일정">${ic('ext')}그룹웨어 일정</button>`)}
${teamBar(y, mo)}
${S.cal.opts ? `<div class="legend">${legend.map(([c, n]) => `<span><i class="ev ${c}" style="display:inline-block;margin:0;padding:0;width:12px;height:12px"></i>${n}</span>`).join('')}</div>` : ''}
<div class="cal-layout ${S.cal.day ? 'has-day' : ''}"><div class="cal">${WD.map(w => `<div class="h">${w}</div>`).join('')}${cells.join('')}</div>${teamDayPanel(items)}</div>
<h2>다가오는 일정·기한</h2>${upcoming.length || teamRows.length ? `<div class="list" role="list">${[...teamRows, ...upcoming.map(it => ({date: it.date, html: `<div class="row" role="button" tabindex="0" data-act="${hasTarget(it) ? 'calItem' : 'calDay'}" data-v="${it.date.replace(/-/g, '')}" data-k="${esc(it.key || '')}" data-url="${esc(it.url || '')}" style="grid-template-columns:110px 1fr auto"><span class="bdg ${it.cls === 'd' && R.dday(it.date) <= 1 ? 'urgent' : it.cls === 'd' ? 'todo' : 'tag'}">${esc(it.tag.split(' · ')[0])}</span><div class="mn"><div class="t">${esc(it.text)}</div></div><div class="w">${esc(it.date.slice(5).replace('-', '/'))} · ${ddayText(R.dday(it.date))}</div></div>`}))].sort((a, b) => a.date.localeCompare(b.date)).map(r => r.html).join('')}</div>` : '<div class="list"><div class="empty"><b>앞으로 조회된 일정·기한이 없습니다</b></div></div>'}`;
  }
  const hasTarget = it => !!((it.key && S.a.actions.some(x => x.key === it.key)) || it.url);
  function calendarItems() {
    const out = [];
    const sc = S.raw.data.schedule;
    for (const e of sc?.events || []) { const sameDay = String(e.end || '').slice(0, 8) === String(e.start || '').slice(0, 8), st = dtm12(e.start).slice(11), en = e.end ? (sameDay ? dtm12(e.end).slice(11) : dtm12(e.end).slice(5)) : ''; out.push({date: ymd8(e.start), text: `${e.allDay ? '' : st + ' '}${e.title}`, title: e.title, when: e.allDay ? (sameDay || !e.end ? '종일' : `종일 · ${ymd8(e.start).slice(5)} ~ ${ymd8(e.end).slice(5)}`) : `${st}${en ? ' ~ ' + en : ''}`, place: e.place || '', people: e.people || '', tag: e.calendar || '일정', cls: 'e'}); }
    for (const h of sc?.holidays || []) out.push({date: ymd8(h.date), text: h.title, tag: '휴일', cls: 'h'});
    const teamOn = !!(S.team && S.team[monthKey()] && S.team[monthKey()].cal);
    if (!teamOn) for (const u of S.raw.data.leave?.history || S.raw.data.leave?.upcoming || []) out.push({date: ymd8(u.start), text: `${u.kind}${u.days ? ' ' + fmtDays(u.days) : ''}`, tag: '내 휴가', cls: 'l'});
    for (const d of S.a.deadlines) { const ow = d.key && S.a.actions.find(a => a.key === d.key); const hot = !ow || (isMine(ow) && ['overdue', 'urgent', 'todo'].includes(stateOf(ow))); out.push({date: d.date, text: `${d.time ? d.time + ' ' : ''}${d.title}`, tag: hot ? `기한 · ${d.source}` : `기한(확인용) · ${d.source}`, cls: hot ? 'd' : 'h', key: d.key, url: d.url}); }
    for (const x of S.a.actions.filter(x => x.type === 'attendance')) out.push({date: String(x.when).slice(0, 10), text: x.headline || x.title, tag: '근태 확인', cls: 'a', key: x.key});
    if (!teamOn) for (const r of S.raw.data.attendance?.days || []) if (/출장/.test(r.item || '')) out.push({date: ymd8(r.date), text: r.item, tag: '출장', cls: 'a'});
    if (S.pane.extract) for (const x of S.pane.extract.deadlines) out.push({date: x.date, text: x.context, tag: '본문 기한', cls: 'd'});
    for (const t of S.todos.filter(t => t.due && t.status !== 'done')) out.push({date: t.due, text: t.title, tag: '내 할 일', cls: 't', todo: t.id, url: t.url});
    return out;
  }

  // ----- 직원 근태 레이어 (휴가·출장·시간외 퇴근 지문) -----
  const TEAM_STATE = {ok: ['✓', '퇴근 지문 확인'], miss: ['✗', '지문 없음'], short: ['!', '신청 종료 전 퇴근'], wait: ['예정', '아직 진행 전'], info: ['', '']};
  function teamCfg() { const cs = S.cal; cs.layers = cs.layers || {leave: true, trip: true, ot: true}; cs.day = cs.day || ''; return cs; }
  function monthKey() { const b = new Date(); b.setDate(1); b.setMonth(b.getMonth() + S.cal.offset); return `${b.getFullYear()}${String(b.getMonth() + 1).padStart(2, '0')}`; }
  // 근태·출장 신청 내역(시간·장소·사유)을 한 번만 읽어 10분 동안 모든 화면이 같이 쓴다.
  function loadApps() {
    const c = S.appsC;
    if (c && c.user === currentKey && Date.now() - c.at < 10 * 60000) return c.p;
    const owner = currentKey;
    const p = GW.teamPlanned().then(r => { const out = {apps: r.apps, me: r.me, idx: R.appInfoIndex(r.apps)}; if (S.appsC && S.appsC.p === p) S.appsC.data = out; return out; });
    S.appsC = {at: Date.now(), user: owner, p, data: null};
    p.then(() => { if (owner === currentKey && S.open && ['attendance', 'calendar', 'today', 'home', 'gsync'].includes(S.view) && !S.focus) render(); }, e => logError('apps', e.message));
    return p;
  }
  const myAppInfos = d8 => { const dt = S.appsC && S.appsC.user === currentKey && S.appsC.data; return dt ? (dt.idx[`${dt.me}|${d8}`] || []) : null; };
  const appsReady = () => !!(S.appsC && S.appsC.data);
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
    S.team[mk] = {busy: true, rows: null, err: ''};
    // 지문이 있는 과거·오늘은 근태 기록, 아직 오지 않은 날은 신청 현황(결재 중 포함)으로 채운다
    const yest = R.kstNow(new Date(Date.now() - 86400000)).date.replace(/-/g, ''); // 근태 기록 조회는 오늘을 포함하면 빈 결과가 나와 어제까지만 읽는다
    const past = mk + '01' <= yest ? GW.teamAttendance({from: mk + '01', to: monthEnd < yest ? monthEnd : yest}) : Promise.resolve([]);
    const appsP = GW.teamPlanned ? loadApps() : Promise.reject(new Error('직원 근태 신청 조회 기능을 사용할 수 없습니다'));
    const planned = appsP.then(p => (p && monthEnd >= todayY ? R.expandPlanned(p.apps, {fromYmd: mk + '01', toYmd: monthEnd, todayYmd: todayY, meCd: p.me}) : []));
    Promise.all([past, planned, appsP])
      .then(([rows, fut, ap]) => { if (owner !== currentKey) return; const all = [...rows, ...fut]; S.team[mk] = {busy: false, rows: all, err: '', cal: R.buildTeamCalendar(all, new Date(), ap && ap.idx), at: Date.now(), asOf: todayY === R.kstNow(new Date()).date.replace(/-/g, '') ? R.kstNow(new Date()).date : todayY, user: currentKey, planned: fut.length}; })
      .catch(e => { if (owner !== currentKey) return; S.team[mk] = {busy: false, rows: null, err: String(e.message || e).slice(0, 80), at: Date.now(), user: currentKey}; logError('team', e.message); })
      .finally(() => { if (S.view === 'calendar' || S.view === 'today' || S.view === 'home') renderMain(); });
  }
  // 부서 필터 기본값은 내 부서(전략경영실). 사용자가 '전체 부서'나 다른 부서를 고르면 그 선택을 따른다.
  const myDept = () => (S.raw && S.raw.principal && S.raw.principal.deptName) || '전략경영실';
  const effDept = depts => { const cfg = teamCfg(); if (cfg.dept !== undefined) return cfg.dept; return depts.includes(myDept()) ? myDept() : (depts.includes('전략경영실') ? '전략경영실' : ''); };
  function teamEntries(mk) {
    const cfg = teamCfg(), t = (S.team || {})[mk];
    if (!t || !t.cal) return {byDate: {}, problems: [], depts: []};
    const dp = effDept(t.cal.depts);
    const keep = x => cfg.layers[x.kind] && (!dp || x.dept === dp) && (!cfg.mine || x.mine);
    const byDate = {};
    for (const [d, l] of Object.entries(t.cal.byDate)) { const f = l.filter(keep); if (f.length) byDate[d] = f; }
    return {byDate, problems: t.cal.problems.filter(keep), depts: t.cal.depts};
  }
  const teamOf = d8 => (teamEntries(monthKey()).byDate[d8] || []);
  function teamChip(x) {
    const st = TEAM_STATE[x.state] || TEAM_STATE.info;
    const cls = x.kind === 'leave' ? 'tl' : x.kind === 'trip' ? 'tt' : x.state === 'ok' ? 'to' : x.state === 'wait' ? 'tn' : 'tw';
    const txt = x.kind === 'ot' ? `${x.name} 시간외 ${st[0]}` : `${x.name} ${x.label.replace(/^(관내|관외)/, '$1 ')}`;
    return `<span class="ev ${cls} ${x.mine ? 'me' : ''}" title="${esc(x.name + ' · ' + x.dept + ' · ' + x.label + (x.detail ? ' · ' + x.detail : ''))}">${esc(txt)}</span>`;
  }
  function teamBar(y, mo) {
    const cfg = teamCfg(), mk = monthKey(), t = (S.team || {})[mk] || {};
    const te = teamEntries(mk);
    const lay = [['leave', '휴가'], ['trip', '출장·교육'], ['ot', '내 시간외 퇴근']];
    const quiet = !t.busy && !t.err;
    const status = t.busy ? '<span class="muted"><span class="spin"></span> 직원 근태를 불러오는 중…</span>' : t.err ? `<span class="muted">직원 근태를 읽지 못했습니다(${esc(t.err)}) <button class="btn sm" data-act="calTeamReload">다시</button></span>` : t.rows ? `<span class="muted">직원 ${new Set(t.rows.map(r => r.emp)).size}명 · 읽기 전용 · 휴가·출장·시간외만 표시</span>` : '';
    const pr = te.problems;
    return `${S.cal.opts || !quiet ? `<div class="teambar">${S.cal.opts ? `<div class="seg">${lay.map(([k, n]) => `<button class="${cfg.layers[k] ? 'on' : ''}" data-act="calLayer" data-v="${k}">${n}</button>`).join('')}</div>
      <div class="seg"><button class="${!effDept(te.depts) ? 'on' : ''}" data-act="calDept" data-v="">전체 부서</button>${te.depts.map(d => `<button class="${effDept(te.depts) === d ? 'on' : ''}" data-act="calDept" data-v="${esc(d)}">${esc(d.replace(/청소년센터|여성청소년센터/, m => m))}</button>`).join('')}</div>
      <label class="chk"><input type="checkbox" data-act="calMine" ${cfg.mine ? 'checked' : ''}> 내 것만</label>` : ''}${status}</div>` : ''}
      ${cfg.layers.ot && t.rows ? (pr.length ? `<div class="box warn tprob"><b>내 시간외·휴일근무 지문 확인 필요 ${pr.length}건</b> <span class="muted">(연장근무는 퇴근 지문, 근무일이 아닌 날의 휴일근무·그 밖의 시간외는 출근·퇴근 지문 확인)</span>${pr.slice(0, 4).map(p => `<div class="tp ${p.mine ? 'me' : ''}" role="button" tabindex="0" data-act="calDay" data-v="${p.date}"><span class="bdg ${p.state === 'miss' ? 'urgent' : 'check'}">${p.state === 'miss' ? '지문 없음' : '일찍 퇴근'}</span> <b>${esc(p.name)}</b>${p.mine ? ' (나)' : ''} <span class="muted">${esc(p.date.slice(4, 6))}/${esc(p.date.slice(6))} · ${esc(p.detail)}</span></div>`).join('')}${pr.length > 4 ? `<div class="muted">외 ${pr.length - 4}건은 날짜를 눌러 확인하세요</div>` : ''}</div>` : (S.cal.opts ? `<div class="muted tprob">조회된 내 시간외 신청일에 퇴근 지문 누락이 없습니다.</div>` : '')) : ''}`;
  }
  function teamDayPanel(items) {
    const cfg = teamCfg(), d8 = cfg.day;
    if (!d8) return '';
    const iso = d8.slice(0, 4) + '-' + d8.slice(4, 6) + '-' + d8.slice(6, 8);
    const day = new Date(Number(d8.slice(0, 4)), Number(d8.slice(4, 6)) - 1, Number(d8.slice(6, 8)));
    const l = teamOf(d8), its = (items || []).filter(x => x.date === iso), t = (S.team || {})[d8.slice(0, 6)] || {};
    const status = t.busy ? '직원 근태를 불러오는 중입니다.' : t.err ? '직원 근태를 읽지 못했습니다. 보기 설정에서 다시 조회해 주세요.' : !t.cal ? '직원 근태를 확인하지 못했습니다.' : '';
    const grp = [['ot', '시간외 근무'], ['leave', '휴가'], ['trip', '출장·교육']];
    const row = it => `<div class="cal-day-item"><span class="bdg tag">${esc(it.tag)}</span> ${hasTarget(it) ? `<button type="button" class="cal-day-link" data-act="calItem" data-k="${esc(it.key || '')}" data-url="${esc(it.url || '')}">${esc(it.title || it.text)}</button>` : `<b>${esc(it.title || it.text)}</b>`}${it.when ? `<div class="muted">${esc(it.when)}</div>` : ''}${it.place ? `<div><span class="muted">장소</span> ${esc(it.place)}</div>` : ''}${it.people ? `<div><span class="muted">참석자</span> ${esc(it.people)}</div>` : ''}</div>`;
    return `<aside class="box cal-day" aria-label="${esc(iso)} 상세 내역"><div class="cal-day-head"><div><h2>${esc(iso)} (${WD[day.getDay()]})</h2><span class="muted">표시 중인 내역 ${its.length + l.length}건</span></div>${typeof allowed === 'function' && allowed('resource') ? `<button type="button" class="btn sm" data-act="calReserve" data-v="${esc(String(iso).replace(/-/g, ''))}">이 날 자원 예약</button>` : ''}<button type="button" class="btn sm ghost" data-act="calDay" data-v="" aria-label="날짜 상세 닫기">닫기</button></div>
      ${status ? `<p class="muted" role="status">${esc(status)}</p>` : ''}
      ${!l.length && !its.length && !status ? '<p class="muted">표시할 내역이 없습니다.</p>' : ''}
      ${its.length ? `<h3>일정·기한 ${its.length}건</h3>${its.map(row).join('')}` : ''}
      ${grp.map(([k, n]) => { const g = l.filter(x => x.kind === k); return g.length ? `<h3>${n} ${g.length}건</h3>${g.map(x => { const st = TEAM_STATE[x.state] || TEAM_STATE.info; return `<div class="cal-day-item ${x.mine ? 'me' : ''}"><b>${esc(x.name)}</b> <span class="muted">${esc(x.dept)}</span> · ${esc(x.label)}${x.kind === 'ot' ? ` <span class="bdg ${x.state === 'ok' ? 'confirm' : x.state === 'miss' ? 'urgent' : x.state === 'wait' ? 'info' : 'check'}">${st[0]} ${st[1]}</span>` : ''}${x.detail ? `<div class="muted">${esc(x.detail)}</div>` : ''}</div>`; }).join('')}` : ''; }).join('')}</aside>`;
  }

  // ----- 예산 집행 (customizable: pick any foundation project & subject, pin to my list) -----
  const bKey = (p, f) => `${p}|${f || ''}`;
  const isPinned = (p, f) => S.settings.budget.some(x => x && x.project === p && (x.filter || '') === (f || ''));
  function ledgerView(b) {
    const query = (b.ledgerQuery || '').trim().toLocaleLowerCase();
    const rows = (b.ledger?.rows || []).map((row, index) => ({row, index})).filter(({row}) =>
      (!b.month || String(row.date || '').slice(4, 6) === b.month) &&
      (!query || [row.name, row.desc, row.docNo, row.writer, row.slip, row.amount].some(v => String(v ?? '').toLocaleLowerCase().includes(query))));
    const sort = b.ledgerSort || 'dateDesc';
    rows.sort((a, c) => {
      const av = sort.startsWith('amount') ? Number(a.row.amount) || 0 : String(a.row.date || '');
      const cv = sort.startsWith('amount') ? Number(c.row.amount) || 0 : String(c.row.date || '');
      return (av < cv ? -1 : av > cv ? 1 : 0) * (sort.endsWith('Desc') ? -1 : 1) || a.index - c.index;
    });
    return rows;
  }
  function vBudget() {
    // v1.18: 하위 탭 [내 사업 한눈에] [사업 상세] [재단 전체]. 이 함수는 '사업 상세'를 그린다(54번 조각).
    if (typeof budgetMode === 'function') { const m = budgetMode(); if (m === 'mine') return vBudgetMine(); if (m === 'all') return vBudgetAll(); if (m === 'card' && typeof vBudgetCard === 'function') return vBudgetCard(); if (m === 'etax' && typeof vBudgetEtax === 'function') return vBudgetEtax(); }
    const b = S.budget, t = b.table, full = b.full, el = S.a.budget.elapsedPct;
    const pinned = S.settings.budget;
    const curPin = pinned.find(p => p && p.project === b.project && (p.filter || '') === (b.filter || ''));
    const curCat = (b.catalog || []).find(p => p.project === b.project);
    const subjRow = full && full.rows && full.rows.find(r => r.code === b.filter);
    const curName = (subjRow && subjRow.name) || (curPin && curPin.label) || (curCat && curCat.name) || b.project;
    // v1.25.1: 잔액 0은 '다 씀'(보통 도장). 판정은 R.budgetFlag 한 곳(54번 조각 재단 전체 표와 같은 기준).
    const flag = r => { const f = typeof R === 'object' && R && typeof R.budgetFlag === 'function' ? R.budgetFlag(r, el) : null; return f ? `<span class="bdg ${f.tone}">${esc(f.label)}</span>` : ''; };
    const rows = t && !t.error ? t.rows : [];
    const searching = typeof budgetMode === 'function' ? false : !!(b.q || '').trim(); // v1.18: 과목 검색은 '재단 전체' 탭으로 옮김
    const head = b.filter ? rows.find(r => r.code === b.filter) : (t && t.total ? {...t.total, code: rows[0]?.code, name: (curCat && curCat.name) || t.label || t.project} : null);
    const fc = r => { const f = Math.max(0.05, el / 100); const proj = Math.min(r.budget * 1.5, r.executed / f); return {proj, rate: r.budget ? proj / r.budget * 100 : 0, unused: Math.max(0, r.budget - proj)}; };
    const summary = head ? (() => { const f = fc(head); return `<section class="box budget-summary" aria-label="그룹웨어 실집행 요약"><b>${esc(head.name)}</b><div class="budget-metrics"><div><span>총예산</span><strong>${won(head.budget)}원</strong></div><div><span>실집행액</span><strong>${won(head.executed)}원</strong></div><div><span>실제 잔액</span><strong>${won(head.balance)}원</strong></div><div><span>집행률</span><strong>${pct(head.rate)}</strong></div></div><details><summary>연말 단순 추정 보기 (계획 미반영)</summary><p>예상 집행률 약 <b>${pct(f.rate)}</b> · 예상 잔액 약 <b>${won(f.unused)}원</b></p><p class="budget-chart-note">연간 경과 ${el}% 기준, 현재 집행액을 연간으로 단순 환산합니다. 최소 경과율 5%, 추정 집행액은 예산의 150%로 제한합니다. 예정 지출과 행사 일정은 반영하지 않아 확정 금액이 아닙니다.</p></details></section>`; })() : '';
    const leaves = rows.filter(r => r.level === '세');
    const leafShort = shortLabels(leaves.map(r => r.name));
    const ledger = b.ledger;
    const monthly = b.filter && b.monthly && b.monthly.code === b.filter ? b.monthly : null;
    const monthChart = !b.filter ? '<div class="card2 budget-chart bm-empty"><div class="ct">월별 집행</div><p class="budget-chart-note">사업 전체 월별 합계는 확인할 수 없어 조회하지 않습니다. 단위사업을 선택해 주세요.</p></div>' : monthly ? (() => {
      const vals = monthly.months.map(m => { if (m.error) return null; const r = (m.rows || []).find(x => x.code === monthly.code); return r && Number.isFinite(r.executed) ? r.executed : null; });
      const max = Math.max(1, ...vals.filter(v => v !== null && Number.isFinite(v)).map(Math.abs));
      const failed = vals.filter(v => v === null).length;
      return `<div class="card2 budget-chart"><div class="ct"><span>월별 집행</span></div><p class="budget-chart-note">월별 집행액 · 절댓값 기준 막대 높이, 음수는 환입·취소로 별도 표시. 선택하면 해당 월의 전체 결의 내역을 봅니다.${failed ? ` · ${failed}개월 조회 실패 또는 선택 사업 합계 확인 불가` : ''}</p><div class="budget-months">${vals.map((v, i) => { const month = String(i + 1).padStart(2, '0'); return v === null ? `<div class="budget-month failed" aria-label="${i + 1}월 조회 실패 또는 선택 사업 합계 확인 불가"><span class="budget-month-plot"><span>?</span></span><span>${i + 1}월</span></div>` : `<button type="button" class="budget-month" data-act="budgetMonth" data-v="${month}" aria-pressed="${b.month === month}" title="${i + 1}월 집행 ${won(v)}원" aria-label="${i + 1}월 집행 ${won(v)}원, 결의 내역 보기"><span class="budget-month-plot" aria-hidden="true"><span class="budget-month-bar" style="height:${Math.min(100, Math.abs(Number(v) || 0) / max * 100)}%;${v < 0 ? 'background:var(--hi);border:2px dashed currentColor' : ''}"></span></span><span>${i + 1}월</span><span class="budget-month-value">${won(v)}원${v < 0 ? ' (환입·취소)' : ''}</span></button>`; }).join('')}</div></div>`;
    })() : (b.monthlyBusy ? '<div class="card2 budget-chart bm-empty"><div class="ct">월별 집행</div><p class="muted"><span class="spin"></span> 월별 집행을 읽는 중…</p></div>' : `<div class="card2 budget-chart bm-empty"><div class="ct">월별 집행</div><p class="budget-chart-note">1~12월 집행액을 확인합니다.</p><div class="acts"><button class="btn sm" data-act="loadMonthly">${ic('chart')}월별 집행 불러오기</button></div></div>`);
    const barChart = leaves.length ? (() => {
      const sort = ['executed', 'rate', 'balance', 'name'].includes(b.chartSort) ? b.chartSort : 'executed';
      const ranked = leaves.map((r, i) => ({r, i})).sort((a, c) => (sort === 'name' ? String(a.r.name).localeCompare(String(c.r.name), 'ko') : (Number(c.r[sort]) || 0) - (Number(a.r[sort]) || 0)) || a.i - c.i);
      const bars = items => items.map(({r, i}) => `<button type="button" class="budget-bar-row" data-act="ledger" data-code="${esc(r.code)}" aria-label="${esc(r.name)} (${esc(r.code)} · ${i + 1}), 집행률 ${pct(r.rate)}, 집행 ${won(r.executed)}원, 잔액 ${won(r.balance)}원, 결의 내역 보기"><span class="budget-bar-label">${esc(leafShort[i])} <span class="muted">(${esc(r.code)} · ${i + 1})</span> <span class="budget-detail-link">결의 내역 보기 ›</span></span><span class="budget-bar-track" aria-hidden="true"><span class="budget-bar-fill ${r.balance < 0 ? 'over' : r.rate < el - 35 ? 'low' : ''}" style="width:${Math.min(100, Math.max(0, Number(r.rate) || 0))}%"></span><span class="budget-bar-marker" style="left:${Math.min(100, Math.max(0, Number(el) || 0))}%"></span></span><span class="budget-bar-rate">${pct(r.rate)}</span><span class="budget-bar-amount">집행 ${won(r.executed)}원 · 잔액 ${won(r.balance)}원</span></button>`).join('');
      const all = ranked.length > 12;
      return `<div class="card2 budget-chart"><div class="ct"><span>세목별 집행률</span></div><label for="budgetChartSort">세목 정렬</label> <select id="budgetChartSort" class="f">${[['executed', '집행액 높은 순'], ['rate', '집행률 높은 순'], ['balance', '잔액 높은 순'], ['name', '세목명 순']].map(([value, label]) => `<option value="${value}" ${sort === value ? 'selected' : ''}>${label}</option>`).join('')}</select><p class="budget-chart-note">막대: 예산 대비 집행률(100%까지 표시) · 세로선: 연간 경과 ${el}%. 경과율과의 차이가 곧 지연을 뜻하지는 않습니다.</p>${all ? `<p class="budget-chart-note">상위 12개 / 전체 ${ranked.length}개</p><div class="budget-bars-top">${bars(ranked.slice(0, 12))}</div><details class="budget-bars"><summary>나머지 ${ranked.length - 12}개 보기 / 접기</summary><div class="budget-bars-all">${bars(ranked.slice(12))}</div></details>` : `<p class="budget-chart-note">전체 ${ranked.length}개</p>${bars(ranked)}`}</div>`;
    })() : '';
    const lrows = ledgerView(b);
    const ledgerPages = Math.max(1, Math.ceil(lrows.length / 50));
    const ledgerPage = Math.min(ledgerPages, Math.max(1, Number(b.ledgerPage) || 1));
    const multiLedger = ledger && ledger.bgtCd === '__ALL';
    // Subject tree of the chosen project (관·항·목) so the user can pick by name without knowing codes.
    const subjs = full && full.rows ? full.rows.filter(r => ['관', '항'].includes(r.level) && r.budget > 0) : [];
    const pinChips = pinned.map((p, i) => {
      if (!p || typeof p.project !== 'string' || !p.project.trim()) return '';
      const on = p.project === b.project && (p.filter || '') === (b.filter || '');
      return `<span class="chip ${on ? 'on' : ''}"><button type="button" class="btn sm ghost" data-act="bPick" data-p="${esc(p.project)}" data-f="${esc(p.filter || '')}" title="${esc(p.project + (p.filter ? ' · ' + p.filter : ''))}">${ic('star')}${esc(p.filter && p.label === '전략경영실운영' && p.filter === '노121' ? '젠더유스 거버넌스운영' : (p.label || p.filter || p.project))}</button><button class="btn sm ghost icon" style="height:24px;width:24px;margin-left:2px" data-act="bUnpin" data-i="${i}" title="내 관심 사업에서 빼기" aria-label="${esc((p.label || p.filter || p.project) + ' 관심 사업에서 빼기')}">${ic('x')}</button></span>`;
    }).join('');
    const picker = b.pickOpen && !searching ? `<div class="card2" style="margin-bottom:14px"><div class="ct"><span>사업·단위사업 고르기</span><button class="btn sm ghost" data-act="bTogglePick">${ic('x')}닫기</button></div>
<div class="bar"><label class="muted">기관·부서 사업</label><select class="f" id="bCatProj" aria-label="기관·부서 사업">${(b.catalog || [{project: b.project, name: curName}]).map(p => `<option value="${esc(p.project)}" ${p.project === b.project ? 'selected' : ''}>${esc(p.name)} (${esc(p.project)})</option>`).join('')}</select>
<button class="btn sm ${!b.filter ? 'primary' : ''}" data-act="bPick" data-p="${esc(b.project)}" data-f="">이 사업 전체 보기</button>
${isPinned(b.project, '') ? '' : `<button class="btn sm" data-act="bPin" data-p="${esc(b.project)}" data-f="" data-l="${esc((curCat && curCat.name) || b.project)}">${ic('plus')}사업 전체를 내 목록에 추가</button>`}</div>
<div class="bar"><label for="bPickFilter">단위사업 찾기</label><input class="inp grow" id="bPickFilter" placeholder="사업명 또는 코드로 찾기" autocomplete="off"></div><div class="muted" style="margin-bottom:6px">단위사업 이름을 누르면 조회하고, 별 버튼으로 관심 사업에 저장합니다.</div>
${subjs.length ? `<table><caption>예산 사업 및 집행 현황</caption><tr><th scope="col">단위사업</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">잔액</th><th scope="col" class="num">집행률</th><th scope="col"></th></tr>${subjs.map(r => { const pin = isPinned(b.project, r.code); return `<tr data-budget-picker-row data-search="${esc((r.name + ' ' + r.code).toLowerCase())}" class="${r.level === '관' ? 'lv-관' : 'click'} ${b.filter === r.code ? 'sel' : ''}" ><td>${r.level === '항' ? `<button class="btn sm ghost" data-act="bPick" data-p="${esc(b.project)}" data-f="${esc(r.code)}">↳ ${esc(r.name)} <span class="muted">${esc(r.code)}</span></button>` : `${esc(r.name)} <span class="muted">${esc(r.code)}</span>`}</td><td class="num">${won(r.budget)}</td><td class="num">${won(r.executed)}</td><td class="num">${won(r.balance)}</td><td class="num">${pct(r.rate)}</td><td class="nowrap">${r.level === '항' ? `<button class="btn sm ${pin ? 'on' : 'ghost'}" data-act="bPin" data-p="${esc(b.project)}" data-f="${esc(r.code)}" data-l="${esc(r.name)}" aria-label="${esc(r.name)} ${pin ? '관심 사업에서 빼기' : '관심 사업에 추가'}">${ic('star')}${pin ? '저장됨' : '저장'}</button>` : ''}</td></tr>`; }).join('')}</table>` : '<p><span class="spin"></span> 과목 목록을 불러오는 중…</p>'}</div>` : '';
    return `${pgh('예산 집행', '', `<button class="btn sm" data-act="openUrl" data-url="${esc(S.a.budget.url)}" data-title="예실대비현황">${ic('ext')}예실대비현황</button>${t && !t.error ? `<button class="btn sm" data-act="richBudget">한글용 복사</button><button class="btn sm" data-act="csvBudget">${ic('down')}엑셀(CSV)</button>` : ''}`)}${typeof budgetModeTabs === 'function' ? budgetModeTabs() + budgetDetailHead(curName) : `<div class="bar"><span class="muted">내 관심 사업</span>${pinChips}</div>`}
${!searching ? `<div class="bar" role="group" aria-label="예산 화면"><div class="seg"><button class="${!['ledger', 'plan'].includes(b.budgetTab) ? 'on' : ''}" aria-pressed="${String(!['ledger', 'plan'].includes(b.budgetTab))}" data-act="budgetTab" data-v="subjects">예산 과목</button><button class="${b.budgetTab === 'ledger' ? 'on' : ''}" aria-pressed="${String(b.budgetTab === 'ledger')}" data-act="budgetTab" data-v="ledger">결의 내역</button><button class="${b.budgetTab === 'plan' ? 'on' : ''}" aria-pressed="${String(b.budgetTab === 'plan')}" data-act="budgetTab" data-v="plan">집행 계획·예상</button></div></div>` : ''}
${t && t.error ? `<div class="box errb">${esc(t.message)}</div>` : ''}
<p class="muted" role="status" title="자료 세대 ${esc(t && t.generation != null ? t.generation : b.generation || 0)} · 전체 새로고침 시 예산도 다시 조회합니다">회계연도 ${esc(t && t.year || '확인 전')} · ${t && t.asOf ? esc((d => isNaN(d) ? String(t.asOf) : d.toLocaleString('ko-KR', {timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}) + ' 조회')(new Date(t.asOf))) : '아직 조회하지 않음'}</p>
${searching ? budgetHitsHtml(b, flag) : ''}
${!searching && b.budgetTab === 'plan' ? (typeof bpView === 'function' ? bpView(b) : '') : ''}
${t && !t.error && !searching && !['ledger', 'plan'].includes(b.budgetTab) ? `${summary}${leaves.length || !b.filter ? `<div class="cards budget-cards" style="margin-top:12px">${barChart}${monthChart}</div>` : ''}
<details class="budget-subjects"><summary>예산 과목표 전체 보기 / 접기 (${rows.length}개)</summary><table><tr><th scope="col">과목</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">잔액</th><th scope="col" class="num">집행률</th><th scope="col"></th></tr>${rows.map(r => `<tr class="lv-${esc(r.level)} ${r.level === '세' || (!b.filter && r.level === '항') ? 'click' : ''} ${ledger && ledger.bgtCd === r.code ? 'sel' : ''}" ${r.level === '세' ? `tabindex="0" role="button" data-budget-key data-act="ledger" data-code="${esc(r.code)}"` : !b.filter && r.level === '항' ? `tabindex="0" role="button" data-budget-key data-act="bPick" data-p="${esc(b.project)}" data-f="${esc(r.code)}"` : ''}><td title="과목 코드 ${esc(r.code)}">${esc(String(r.name).replace(/^[○●·\s]+/, ''))} ${flag(r)}</td><td class="num">${won(r.budget)}</td><td class="num">${won(r.executed)}</td><td class="num">${won(r.balance)}</td><td class="num">${pct(r.rate)}<div class="rate"><i class="${r.balance < 0 ? 'over' : r.rate < el - 35 ? 'low' : ''}" style="width:${Math.min(100, Math.max(0, r.rate))}%"></i><b style="left:${el}%"></b></div></td><td class="nowrap">${!b.filter && r.level === '항' ? `<button class="btn sm ghost" data-act="bPin" data-p="${esc(b.project)}" data-f="${esc(r.code)}" data-l="${esc(r.name)}" title="내 관심 사업에 추가">${ic('star')}</button>` : ''}</td></tr>`).join('')}</table></details>
${leaves.length > 1 ? `<p><button class="btn" data-act="ledgerAll">${esc(head ? head.name : '')} 전체 결의 내역 보기 (세목 ${leaves.length}개)</button></p>` : ''}
${t.total ? `<p class="muted">참고: ${esc((curCat && curCat.name) || t.project)} 전체(인건비 포함) 예산 ${won(t.total.budget)}원 · 집행 ${won(t.total.executed)}원 · ${pct(t.total.rate)}</p>` : ''}` : (b.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(5)}</div>` : '')}
${!searching && b.budgetTab === 'ledger' ? (ledger ? `<h3>결의 내역 · ${esc(ledger.name || ledger.bgtCd)} <span class="muted">${ledger.rows ? `${lrows.length}건 / 전체 ${ledger.rows.length}건` : ''}</span>${ledger.rows ? ` <button class="btn sm" data-act="csvLedger">${ic('down')}필터 결과 CSV</button>` : ''}</h3>${ledger.error ? `<p class="err">${esc(ledger.error)}</p>` : ledger.rows ? `<div class="bar" role="group" aria-label="결의 월 선택">${[['', '전체'], ...Array.from({length: 12}, (_, i) => [String(i + 1).padStart(2, '0'), `${i + 1}월`])].map(([value, label]) => `<button class="btn sm ${b.month === value || (!b.month && !value) ? 'primary' : ''}" data-act="ledgerMonth" data-v="${value}" aria-pressed="${String((b.month || '') === value)}">${label}</button>`).join('')}</div>
<div class="bar"><label for="ledgerQuery">결의 검색</label><input class="inp grow" id="ledgerQuery" value="${esc(b.ledgerQuery || '')}" placeholder="적요, 세목, 문서번호, 작성자, 전표, 금액"><button class="btn sm" data-act="ledgerSearch">검색</button><button class="btn sm" data-act="ledgerSearchClear">지우기</button><span class="muted">정렬</span>${[['dateDesc', '최신순'], ['dateAsc', '오래된순'], ['amountDesc', '금액 높은순'], ['amountAsc', '금액 낮은순']].map(([value, label]) => `<button class="btn sm ${(b.ledgerSort || 'dateDesc') === value ? 'primary' : ''}" data-act="ledgerSort" data-v="${value}" aria-pressed="${String((b.ledgerSort || 'dateDesc') === value)}">${label}</button>`).join('')}</div>
<div class="ledger-scroll" role="region" aria-label="결의 내역 표" tabindex="0"><table class="ledger-table"><tr><th scope="col">결의일</th>${multiLedger ? '<th scope="col" class="ledger-subject">세목</th>' : ''}<th scope="col">적요</th><th scope="col" class="num">금액</th><th scope="col">문서번호</th><th scope="col">작성</th><th scope="col">전표</th></tr>${lrows.slice((ledgerPage - 1) * 50, ledgerPage * 50).map(({row: r, index}) => `<tr><td class="nowrap">${esc(ymd8(r.date))}</td>${multiLedger ? `<td class="muted">${esc(String(r.name || '').replace(/^○\s*/, '').slice(0, 18))}</td>` : ''}<td><button class="btn sm ghost" data-act="ledgerRow" data-i="${index}" aria-label="${esc(r.desc || '결의')} 상세 보기">${esc(r.desc || '결의 상세 보기')}</button></td><td class="num">${won(r.amount)}</td><td class="nowrap">${r.docNo ? `<button class="btn sm ghost" data-act="findDocNo" data-no="${esc(r.docNo)}" data-t="${esc(r.desc || '')}" data-date="${esc(r.date || '')}" title="결재문서 바로 찾아 열기">${esc(r.docNo)}</button>` : ''}</td><td class="nowrap">${esc(r.writer)}</td><td class="nowrap muted">${esc(r.slip)}</td></tr>`).join('')}<tr class="lv-관"><td colspan="${multiLedger ? 3 : 2}">필터 결과 합계 <span class="muted">(연간 ${esc(ledger.check)})</span></td><td class="num">${won(lrows.reduce((s, {row}) => s + (Number(row.amount) || 0), 0))}</td><td colspan="3"></td></tr></table></div>${!lrows.length ? '<p class="muted">조건에 맞는 결의가 없습니다.</p>' : ''}<div class="bar" aria-label="결의 페이지"><button class="btn sm" data-act="ledgerPage" data-v="${ledgerPage - 1}" ${ledgerPage <= 1 ? 'disabled' : ''}>이전</button><span>${ledgerPage} / ${ledgerPages}쪽 · 페이지당 50건</span><button class="btn sm" data-act="ledgerPage" data-v="${ledgerPage + 1}" ${ledgerPage >= ledgerPages ? 'disabled' : ''}>다음</button></div>` : '<p><span class="spin"></span></p>'}` : '<p class="muted">예산 과목에서 세목을 선택하거나 전체 결의를 불러오세요.</p><button class="btn sm" data-act="ledgerAll">전체 결의 불러오기</button>') : ''}`;
  }
  // 모든 사업에서 찾은 과목 결과(검색어가 있을 때 현재 사업 표 대신 보여 준다)
  function budgetHitsHtml(b, flag) {
    if (b.allBusy || (!b.all && !b.allErr)) return '<p><span class="spin"></span> 모든 사업의 과목을 읽는 중… (처음 한 번만 오래 걸립니다)</p>';
    if (b.allErr) return '<div class="box errb">과목 목록을 읽지 못했습니다: ' + esc(b.allErr) + ' <button class="btn sm" data-act="bSearchRetry">다시 시도</button></div>';
    const res = R.searchBudget(b.allRecs || [], b.q);
    const fails = (b.all.projects || []).filter(p => p.error).map(p => p.name || p.project);
    const warn = (fails.length ? '<div class="box warn">일부 사업을 읽지 못했습니다: ' + esc(fails.join(', ')) + ' <button class="btn sm" data-act="bSearchRetry">다시 시도</button></div>' : '') + (b.all.emptyError ? '<div class="box warn">예산 배정이 없는 과목은 읽지 못했습니다. <button class="btn sm" data-act="bSearchRetry">다시 시도</button></div>' : '');
    if (!res.rows.length) return warn + '<div class="box">“' + esc(b.q) + '” 과 맞는 과목이 없습니다. 단어를 줄여 보세요(예: 여비, 시간외, 회의).</div>';
    const note = res.mode === 'any' ? '입력한 단어를 모두 가진 과목이 없어, 일부 단어만 맞는 과목을 보여 줍니다.' : res.literal < res.total ? '입력한 말과 비슷한 과목(예: 출장 → 여비)도 함께 찾았습니다.' : '';
    const live = res.rows.filter(r => !r.empty), idle = res.rows.filter(r => r.empty);
    const tr = r => '<tr class="click" tabindex="0" role="button" data-budget-key data-act="bHit" data-p="' + esc(r.project) + '" data-h="' + esc(r.hang) + '" data-code="' + esc(r.code) + '" data-lv="' + esc(r.level) + '" data-x="' + r.executed + '"' + (r.empty ? ' data-empty="1"' : '') + '><td>' + (r.projectName ? esc(r.projectName) : '<span class="muted">공통 과목표</span>') + '</td><td><div class="muted" style="font-size:12.5px">' + esc(r.trail.join(' › ')) + '</div>' + esc(r.name) + ' <span class="muted">' + esc(r.level) + ' ' + esc(r.code) + '</span> ' + (r.empty ? '' : flag(r)) + '</td><td class="num">' + (r.empty ? '-' : won(r.budget)) + '</td><td class="num">' + (r.empty ? '-' : won(r.executed)) + '</td><td class="num">' + (r.empty ? '-' : won(r.balance)) + '</td><td class="num">' + (r.empty ? '-' : pct(r.rate)) + '</td></tr>';
    const head = '<tr><th scope="col">사업</th><th scope="col">과목</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">잔액</th><th scope="col" class="num">집행률</th></tr>';
    return warn + '<h3>모든 사업에서 찾은 과목 <span class="muted">“' + esc(b.q) + '” ' + res.total + '건' + (res.total > res.rows.length ? ' (위 ' + res.rows.length + '건만 표시)' : '') + ' · 누르면 그 사업의 결의 내역으로 이동</span></h3>' + (note ? '<p class="muted">' + esc(note) + '</p>' : '')
      + (live.length ? '<table>' + head + live.map(tr).join('') + '</table>' : '<p class="muted">예산이나 집행이 있는 과목은 없습니다.</p>')
      + (idle.length ? '<h3>예산 배정 없음 <span class="muted">올해 예산·집행이 모두 0원인 과목 ' + idle.length + '건 (공통 과목표)</span></h3><table>' + head + idle.map(tr).join('') + '</table>' : '');
  }
  async function loadBudgetAll(force) {
    const b = S.budget;
    if (b.allBusy || (b.all && !force)) return;
    force = !!force || !!b.forceAll;
    const req = b.allReq = (b.allReq || 0) + 1, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = () => S.budget === b && req === b.allReq && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    b.allBusy = true; b.allErr = ''; if (force) b.all = null;
    if (S.view === 'budget') renderMain();
    try { const all = await GW.budgetAll({year: b.table && b.table.year, force: !!force}); if (!valid()) return; b.all = all; b.allRecs = R.budgetRecords(all); b.forceAll = false; b.allAsOf = new Date().toISOString(); }
    catch (e) { if (!valid()) return; b.allErr = e.message; }
    if (!valid()) return;
    b.allBusy = false; if (S.view === 'budget') renderMain();
  }
  function budgetQuery() { const b = S.budget; if ((b.q || '').trim() && !b.all && !b.allBusy && GW.budgetAll) loadBudgetAll(); renderMain(); }
  async function loadBudget() {
    const b = S.budget, seq = ++b.seq, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = () => S.budget === b && seq === b.seq && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    b.busy = true; b.table = null;
    if (b.full && b.full.project !== b.project) b.full = null;
    b.q = ''; b.ledgerQuery = ''; b.ledgerPage = 1; b.budgetTab = b.budgetTab === 'plan' ? 'plan' : 'subjects';
    b.ledger = null; b.monthly = null; b.month = ''; b.monthlyBusy = false; b.mreq = (b.mreq || 0) + 1;
    if (S.view === 'budget') renderMain();
    if (!b.catalog) {
      try { const catalog = await GW.budgetCatalog(); if (!valid()) return; b.catalog = catalog; } catch {}
      if (!valid()) return;
    }
    if (!b.project) {
      const p = (S.settings.budget || []).find(x => x && typeof x.project === 'string' && x.project.trim());
      if (p && p.project) {
        b.project = p.project; b.filter = p.filter || '';
      } else if (b.catalog && b.catalog.length) {
        // Find best match for user dept if available
        const myDept = (S.raw && S.raw.principal && S.raw.principal.deptName) || '';
        const match = myDept ? b.catalog.find(c => c.name.includes(myDept) || myDept.includes(c.name.replace(/운영$/, ''))) : null;
        const target = match || b.catalog[0];
        b.project = target.project; b.filter = '';
      } else {
        b.project = 'A201'; b.filter = '';
      }
    }
    const requestedProject = b.project;
    let full = b.full && b.full.project === b.project ? b.full : null;
    if (!full) { if (!valid()) return; try { full = await GW.budgetProject({project: b.project, filter: ''}); } catch (e) { full = {error: true, message: e.message}; } }
    if (!valid() || b.project !== requestedProject) return;
    if (!full.error) full = {...full, asOf: full.asOf || new Date().toISOString(), generation: b.generation || 0};
    b.full = full;
    if (full.error) b.table = full;
    else {
      const rows = b.filter ? full.rows.filter(r => r.path.split('|').includes(b.filter)) : full.rows;
      b.table = {...full, filter: b.filter, rows};
    }
    b.busy = false; if (S.view === 'budget') renderMain();
    if (b.pendingLedger) { const pc = b.pendingLedger; b.pendingLedger = ''; if (b.table && !b.table.error) loadLedger(pc); }
    if (b.filter && b.table && !b.table.error && !b.monthly && !b.monthlyBusy && typeof loadMonthly === 'function') loadMonthly();
  }
  async function loadLedger(code) {
    const b = S.budget, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = () => S.budget === b && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    const row = b.table && b.table.rows.find(r => r.code === code);
    const seq = ++b.seq;
    b.ledger = {bgtCd: code, name: row ? row.name : code, rows: null}; b.month = ''; b.ledgerQuery = ''; b.ledgerPage = 1; b.budgetTab = 'ledger';
    renderMain();
    let res;
    try { res = await GW.budgetLedger({project: b.project, bgtCd: code, year: b.table && b.table.year, gisu: b.table && b.table.gisu}); } catch (e) { res = {error: e.message}; }
    if (!valid() || seq !== b.seq || !b.ledger || b.ledger.bgtCd !== code) return;
    if (res.error) b.ledger.error = res.error;
    else { const ok = row ? res.checkSum === row.executed : null; Object.assign(b.ledger, {rows: res.rows, checkSum: res.checkSum, check: ok === null ? '합계' : ok ? `합계 ✓ 집행액 ${won(row.executed)}원과 일치` : `합계 ⚠ 집행액 ${won(row.executed)}원과 ${won(row.executed - res.checkSum)}원 차이`}); }
    if (S.view === 'budget') renderMain();
  }
  // All subjects under the selected 항 at once (예: 노121 → 26건), checked against the 항 total.
  async function loadLedgerAll() {
    const b = S.budget, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const validOwner = () => S.budget === b && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!validOwner()) return;
    const t = b.table;
    if (!t || t.error) return;
    const head = b.filter ? t.rows.find(r => r.code === b.filter) : t.total;
    const leaves = t.rows.filter(r => r.level === '세');
    const seq = ++b.seq;
    b.ledger = {bgtCd: '__ALL', name: `${b.filter ? (head ? head.name : b.filter) : ((b.catalog || []).find(p => p.project === b.project)?.name || t.label || t.project)} 전체`, rows: null}; b.month = ''; b.ledgerQuery = ''; b.ledgerPage = 1; b.budgetTab = 'ledger';
    renderMain();
    try {
      // 한 세목이 실패해도 나머지는 보여 주고, 실패한 세목은 따로 알린다
      const settled = await Promise.allSettled(leaves.map(async r => ({r, l: await GW.budgetLedger({project: b.project, bgtCd: r.code, year: t.year, gisu: t.gisu})})));
      if (!validOwner() || seq !== b.seq) return;
      const valid = s => s.status === 'fulfilled' && s.value.l && !s.value.l.error && Array.isArray(s.value.l.rows) && Number.isFinite(s.value.l.checkSum);
      const parts = settled.filter(valid).map(s => s.value);
      const failed = leaves.filter((r, i) => !valid(settled[i])).map(r => r.code);
      const rows = parts.flatMap(p => p.l.rows).sort((x, y) => x.date.localeCompare(y.date));
      const sum = rows.reduce((s, r) => s + r.amount, 0);
      const bad = parts.filter(p => p.l.checkSum !== p.r.executed);
      const target = head && Number.isFinite(head.executed) ? head.executed : null;
      Object.assign(b.ledger, {rows, checkSum: sum, check: !leaves.length ? '⚠ 조회할 세목이 없어 대조할 수 없습니다' : failed.length ? `⚠ 일부만 읽음: 세목 ${failed.join(', ')} 조회 실패 · 읽은 합계 ${won(sum)}원${target === null ? ' (대조 기준 없음)' : ` (전체 ${won(target)}원)`}` : target === null ? `⚠ 대조 기준 없음 · 읽은 합계 ${won(sum)}원${bad.length ? ` · 확인 필요 세목 ${bad.map(p => p.r.code).join(', ')}` : ''}` : sum === target && !bad.length ? `합계 ✓ ${won(target)}원과 일치 (세목 ${parts.length}개, ${rows.length}건)` : `합계 ⚠ ${won(target)}원과 ${won(target - sum)}원 차이${bad.length ? ` · 확인 필요 세목 ${bad.map(p => p.r.code).join(', ')}` : ''}`});
    } catch (e) { if (validOwner() && seq === b.seq) b.ledger.error = e.message; }
    if (validOwner() && S.view === 'budget') renderMain();
  }
  async function loadMonthly() {
    const b = S.budget;
    if (!b.filter) { toast('사업 전체 월별 합계는 확인할 수 없어 조회하지 않습니다. 단위사업을 선택해 주세요.'); return; }
    const code = b.filter, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = () => S.budget === b && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    const req = (b.mreq = (b.mreq || 0) + 1), project = b.project;
    b.monthlyBusy = true; renderMain();
    let res = null;
    try { res = await GW.budgetMonthly({project, code, year: b.table && b.table.year, gisu: b.table && b.table.gisu}); res.code = code; } catch (e) { if (valid() && req === b.mreq) toast('월별 집행을 읽지 못했습니다: ' + e.message); }
    if (!valid() || req !== b.mreq) return; // 더 새 요청이 있으면 그쪽이 화면을 맡는다
    if (project !== b.project) { b.monthlyBusy = false; if (S.view === 'budget') renderMain(); return; } // 조회 중 사업을 바꾸면 이전 결과는 버린다
    if (res) b.monthly = res;
    b.monthlyBusy = false; if (S.view === 'budget') renderMain();
  }

