// GW 비서 · 근태·연차 (calendar heat grid)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 근태·연차 (calendar heat grid) -----
  function leaveTypesText(lv) {
    const b = lv?.balances, pending = lv?.breakdown?.inApproval;
    if (![b?.basic, b?.reward, b?.change].every(Number.isFinite)) return '유형별 잔여 확인 불가';
    return `기본연차 ${fmtDays(b.basic)} · 보상휴가 ${fmtDays(b.reward)} · 대체휴가 ${fmtDays(b.change)}` + (pending > 0 ? ` (잠정: 결재 중 ${fmtDays(pending)} 차감 전)` : '');
  }
  // 복지휴가(장기근속 등)는 연차와 다른 원장이라 남은 연차에 더하지 않고 따로 적는다. null = 읽지 못함, undefined = 아직 읽지 않은 자료.
  const welfareEnd = k => (k.end ? `${ymd8(k.end)}까지${k.endRest < k.rest ? ` ${fmtDays(k.endRest)}` : ''}` : '');
  function welfareText(lv, sep = ' · ') {
    if (!lv || lv.welfare === undefined || typeof R.welfareLeaveView !== 'function') return '';
    const v = R.welfareLeaveView(lv.welfare, today()); if (!v) return '복지휴가 확인 불가';
    return v.filter(k => !k.overlap && k.rest > 0).map(k => `${k.kind} ${fmtDays(k.rest)}${k.end ? `(${welfareEnd(k)})` : ''}`).join(sep);
  }
  function welfareCardHtml(lv) {
    if (!lv || lv.welfare === undefined || typeof R.welfareLeaveView !== 'function') return '';
    const v = R.welfareLeaveView(lv.welfare, today()); if (v && !v.length) return '';
    const link = lv.welfareUrl ? `<button type="button" class="btn sm ghost" data-act="openUrl" data-url="${esc(lv.welfareUrl)}" data-title="개인복지휴가현황">${ic('ext')}그룹웨어 복지휴가</button>` : '';
    const body = !v ? '<p class="muted" role="status">복지휴가를 읽지 못해 남은 날을 확인할 수 없습니다.</p>' : `<div class="att-lv-pills">${v.map(k => `<span${k.daysLeft !== null && k.daysLeft <= 60 ? ' class="wait"' : ''}>${esc(k.kind)} <b>${fmtDays(k.rest)}</b>${k.end ? ` ${esc(welfareEnd(k))}` : ''}${k.future ? ` · 확정 전이거나 시작 전 ${fmtDays(k.future)}` : ''}</span>`).join('')}</div>${v.some(k => k.overlap) ? '<p class="muted">여기의 보상휴가는 연차 잔여의 보상휴가와 겹칠 수 있어 더하지 않습니다. 신청 전에 그룹웨어에서 확인하세요.</p>' : ''}`;
    return `<div class="att-wf"><div class="ct">복지휴가<small class="muted">연차와 별도</small>${link}</div>${body}</div>`;
  }
  function leaveStamp(at = S.raw.collectedAt) {
    const d = new Date(at);
    return at && Number.isFinite(+d) ? `${R.kstNow(d).date} ${hhmm(d)} 수집` : '';
  }
  // 연초(1~3월)에는 '종류별 잔여·월별 사용'을 펼쳐 작년 내역도 본다. 홈의 올해 잔여와 섞이지 않게 S.raw가 아니라 S.att에 따로 둔다.
  const attPrevYear = () => (Number(today().slice(5, 7)) <= 3 ? String(Number(today().slice(0, 4)) - 1) : '');
  const attLvKey = () => (typeof getUserKey === 'function' ? getUserKey() : S.userKey || '');
  function attPrevLeave() {
    const st = S.att || {}, p = st.prevLv;
    return st.lvOpen && st.lvPrev && p && p.data && p.year === attPrevYear() && p.owner === attLvKey() ? p.data : null;
  }
  async function attPrevToggle() {
    const st = S.att, year = attPrevYear(), owner = attLvKey(), paint = () => { if (S.view === 'attendance') { renderMain(); root.querySelector('[data-act="attLvYear"]')?.focus(); } };
    st.histKind = ''; st.histAll = false;
    if (attPrevLeave() || !year) { st.lvPrev = false; paint(); return; }
    if (st.prevLv && st.prevLv.busy && st.prevLv.owner === owner) return;
    st.lvPrev = true;
    if (st.prevLv && st.prevLv.data && st.prevLv.year === year && st.prevLv.owner === owner) { paint(); return; }
    const q = st.prevLv = {year, owner, busy: true, error: false, data: null};
    paint();
    try {
      const r = await GW.collect({modules: ['leave'], leaveYear: year}), lv = r?.data?.leave;
      if (!r?.status?.leave?.ok || String(lv?.year) !== year || !Array.isArray(lv.history) || (typeof attLeaveOwner === 'function' && !attLeaveOwner({owner}, r))) throw new Error('leave');
      if (typeof R.leaveUngranted === 'function' && R.leaveUngranted(lv) && !lv.history.length) q.none = true; else q.data = {...lv, at: r.collectedAt};
    } catch { q.error = true; }
    q.busy = false;
    if (S.att.prevLv === q) paint();
  }
  function attPrevHtml() {
    const y = attPrevYear(), p = S.att.prevLv, mine = p && p.year === y && p.owner === attLvKey();
    return y ? `${mine && p.error ? `<span class="muted" role="status">${esc(y)}년 내역을 읽지 못했습니다.</span>` : mine && p.none ? `<span class="muted" role="status">${esc(y)}년 연차 기록이 없습니다.</span>` : ''}<button type="button" class="btn sm ghost" data-act="attLvYear"${mine && p.busy ? ' disabled' : ''}>${attPrevLeave() ? '올해 보기' : mine && p.busy ? '읽는 중…' : esc(y) + '년 보기'}</button>` : '';
  }
  function attTodayText() {
    const t = S.raw && S.raw.data && S.raw.data.attendance && S.raw.data.attendance.today;
    if (!t || t.error || typeof R.homeAttendanceLine !== 'function' || typeof homeHm !== 'function') return '';
    const come = homeHm(t.come), leave = homeHm(t.leave);
    if (!come && !leave) return '';
    return R.homeAttendanceLine({come, leave, workday: S.a && S.a.today ? S.a.today.isWorkday !== false : true, remaining: null, nowMin: typeof homeNowMin === 'function' ? homeNowMin() : null}).text;
  }
  // 평일(주말·휴일·휴가·외출·조퇴가 아닌 날)은 출퇴근 지문이 없어도 정상 근무다. 지문은 연장·휴일근무 신청일을 확인할 때만 본다.

  // v1.87 올해 연차·휴가 사용 내역: 표 대신 달별로 묶은 목록. 줄을 누르면 위 달력의 그 날로 간다(goAttendanceDay).
  // 종류 색: 휴가·반차(기본), 외출·조퇴(주황), 대체·보상(초록). 유형 카드와 같은 색을 쓴다.
  const attKindCls = k => /외출|조퇴/.test(k) ? 'k-out' : /대체|보상/.test(k) ? 'k-comp' : /미분류/.test(k) ? 'k-etc' : 'k-leave';
  function attHistListHtml(list, total, all) {
    const DOW = ['일', '월', '화', '수', '목', '금', '토'], d8 = v => String(v || '').replace(/\D/g, '').slice(0, 8);
    const kind = u => String(u?.kind || '').trim() || '미분류';
    const days = u => (u.days == null || String(u.days).trim() === '' || !Number.isFinite(Number(u.days)) ? null : Number(u.days));
    const groups = [];
    for (const u of list) { const m = d8(u.start).slice(0, 6) || '?'; let g = groups[groups.length - 1]; if (!g || g.m !== m) groups.push(g = {m, items: []}); g.items.push(u); }
    const row = u => {
      const s = d8(u.start), e = d8(u.end), k = kind(u), dd = days(u);
      const dow = s.length === 8 ? DOW[new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))).getUTCDay()] : '';
      const info = String(R.appInfoLine(((myAppInfos(s) || []).find(i => i.item === u.kind) || (myAppInfos(s) || [])[0]) || null) || '').replace(/ \(결재 중\)$/, '');
      // '(12-07)외출(홍길동)'처럼 자동으로 붙은 제목은 날짜·종류와 같아 숨긴다
      const title = String(u.title || '').trim(), auto = /^\(\d{1,2}-\d{1,2}\)/.test(title) && title.includes(String(u.kind || '').trim());
      const st = u.approved === true ? '<span class="ah-st ok">결재 완료</span>' : u.approved === false ? '<span class="ah-st wait">진행 중</span>' : '<span class="ah-st">확인 불가</span>';
      const label = `${s ? Number(s.slice(4, 6)) + '월 ' + Number(s.slice(6, 8)) + '일' : '날짜 확인 불가'} ${k} ${dd == null ? '' : fmtDays(dd)}`;
      return `<li><button type="button" class="ah-row ${attKindCls(k)}" data-act="goAttendanceDay" data-v="${esc(s)}" ${s.length === 8 ? '' : 'disabled'} aria-label="${esc(label + ', 달력에서 보기')}"><span class="ah-date"><b>${s ? Number(s.slice(6, 8)) : '-'}</b><small>${dow}${e && e !== s ? '~' + Number(e.slice(4, 6)) + '/' + Number(e.slice(6, 8)) : ''}</small></span><span class="ah-kind">${esc(k)}</span><span class="ah-main"><b>${dd == null ? '-' : fmtDays(dd)}</b>${info ? `<small>${esc(info)}</small>` : ''}${title && !auto ? `<small class="ah-title">${esc(title)}</small>` : ''}</span>${st}</button></li>`;
    };
    const body = groups.map(g => {
      const sum = g.items.reduce((a, u) => (days(u) == null ? a : a + days(u)), 0), miss = g.items.some(u => days(u) == null);
      return `<li class="ah-grp"><div class="ah-mh"><b>${g.m === '?' ? '날짜 확인 불가' : Number(g.m.slice(4, 6)) + '월'}</b><span>${g.items.length}건 · ${miss ? '일부 확인 불가' : '합계 ' + fmtDays(sum)}</span></div><ul role="list">${g.items.map(row).join('')}</ul></li>`;
    }).join('');
    const more = total > 5 ? `<button class="btn sm ah-more" data-act="attHistToggle" aria-expanded="${all}" aria-controls="attHistTable">${all ? '최근 5건만 보기' : `전체 ${total}건 보기`}</button>` : '';
    return `<ul class="ah-list" id="attHistTable" role="list" aria-label="연차·휴가 사용 내역">${body}</ul>${more}`;
  }
  // v1.88 사용 내역 내려받기(엑셀·한글): 지금 고른 유형의 전체 내역(5건 줄임과 관계없이)을 같은 열로 만든다. 파일 만들기는 R.docExportXlsx/Hwpx.
  function attHistTable(docs = null) {
    const lv = attPrevLeave() || (S.raw && S.raw.data && S.raw.data.leave), st = S.att || {};
    const kind = u => String(u?.kind || '').trim() || '미분류', d8 = v => String(v || '').replace(/\D/g, '').slice(0, 8);
    const all = Array.isArray(lv?.history) ? lv.history.filter(u => u && typeof u === 'object').sort((a, b) => String(b.start || '').localeCompare(String(a.start || ''))) : [];
    const sel = st.histKind && all.some(u => kind(u) === st.histKind) ? st.histKind : '';
    const list = sel ? all.filter(u => kind(u) === sel) : all;
    const DOW = ['일', '월', '화', '수', '목', '금', '토'], ymd = v => (v.length === 8 ? v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6, 8) : '');
    // 문서번호(일자): 내 상신 문서 가운데 제목이 같은 것(R.leaveDocNos). docs가 null이면 조회하지 못한 것이다
    const nos = Array.isArray(docs) ? R.leaveDocNos(list, docs) : list.map(() => null), dot = v => (v.length === 8 ? `${v.slice(0, 4)}.${v.slice(4, 6)}.${v.slice(6, 8)}.` : '');
    const rows = list.map((u, i) => {
      const s = d8(u.start), e = d8(u.end), dd = u.days == null || String(u.days).trim() === '' || !Number.isFinite(Number(u.days)) ? null : Number(u.days);
      const info = String(R.appInfoLine(((myAppInfos(s) || []).find(i => i.item === u.kind) || (myAppInfos(s) || [])[0]) || null) || '').replace(/ \(결재 중\)$/, '');
      return [ymd(s) + (e && e !== s ? '~' + ymd(e).slice(5) : ''), s.length === 8 ? DOW[new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))).getUTCDay()] : '', kind(u), dd == null ? '확인 불가' : fmtDays(dd), info, nos[i] ? `${nos[i].docNo}\n(${dot(nos[i].date)})` : Array.isArray(docs) ? '' : '확인 불가', String(u.title || '').trim(), u.approved === true ? '결재 완료' : u.approved === false ? '진행 중' : '확인 불가'];
    });
    const who = S.raw?.principal?.name || '', year = lv?.year || String(R.kstNow(new Date()).y), p = R.kstNow(new Date());
    const sum = Number.isFinite(lv?.granted) ? `받은 연차 ${fmtDays(lv.granted)} · ${leaveUsedText(lv)} · 남은 연차 ${fmtDays(lv.remaining)}${leaveTypesText(lv) ? ' (' + leaveTypesText(lv) + ')' : ''}` : '';
    const noDoc = Array.isArray(docs) ? '' : ' · 문서번호는 조회하지 못했습니다';
    const partial = Number.isFinite(lv?.usedCount) && lv.usedCount > all.length ? ` · 전체 ${lv.usedCount}건 중 최근 조회된 ${all.length}건 기준` : '';
    return {sel, count: list.length, who, year, table: {title: `${year}년 연차·휴가 사용 내역${sel ? ' – ' + sel : ''}${who ? ' (' + who + ')' : ''}`, sub: [sum, `${p.y}. ${p.m}. ${p.d}. 기준 · ${list.length}건${partial}${noDoc} · GW 비서에서 내려받음`].filter(Boolean), head: ['날짜', '요일', '구분', '기간', '시간·장소·사유', '문서번호(일자)', '제목', '상태'], widths: [13, 5, 12, 11, 13, 17, 16, 10], center: [0, 1, 2, 3, 5, 7], sheet: '연차 사용 내역', rows}};
  }
  // 하루 판정에 쓸 자료(휴가·공휴일·신청)를 모아 R.attDayState에 넘긴다. 근태 달력과 업무 현황이 같이 쓴다.
  function attDayJudge(month, bad) {
    const st = S.raw?.status?.leave, ok = !S.error && !S.raw?.sessionExpired && st?.ok !== false && !st?.error;
    const leave = R.attLeaveDays(ok ? S.raw?.data?.leave?.history : []), hol = new Map(), t8 = today().replace(/-/g, '');
    for (const h of typeof whHolidays === 'function' ? whHolidays(month) : []) { const k = String(h.date || '').replace(/-/g, '').slice(0, 8); if (!hol.has(k)) hol.set(k, h.title || '휴일'); } // v1.85 공휴일 이름(그룹웨어 휴일 목록 우선, 법정 공휴일 보충)
    return (d8, r) => R.attDayState({d8, r, apps: (typeof myAppInfos === 'function' && myAppInfos(d8)) || [], leave: leave.has(d8) || (!hol.has(d8) && typeof myAppInfos === 'function' && R.attFullDayLeave(myAppInfos(d8))), miss: bad.get(d8) || null, holiday: hol.get(d8) || '', today: t8});
  }
  // 다가오는 휴가: 올해 연차 원장에 내 신청을 더해 연말에도 다음 해 휴가가 보인다.
  function attUpcoming(lv) {
    const dt = typeof myAppInfos === 'function' && myAppInfos('') !== null && S.appsC && S.appsC.data;
    return dt ? R.leaveUpcoming(lv?.upcoming, dt.apps, dt.me, today()) : lv?.upcoming || [];
  }
  const attUpDays = u => (u.days == null ? '' : ' ' + fmtDays(u.days));
  // 원장의 '사용'은 결재 중인 휴가까지 뺀 값이다(홈의 '사용'은 결재 끝난 것만). 포함한 만큼을 함께 적는다.
  const leaveUsedText = lv => `사용 ${fmtDays(lv?.used)}${lv?.breakdown?.inApproval > 0 ? `(결재 중 ${fmtDays(lv.breakdown.inApproval)} 포함)` : ''}`;
  // 연차 요약 한 줄. 종류별 잔여와 월별 사용은 누르면 바로 아래에 펼친다.
  function attLeaveLine(lv, open) {
    const up = attUpcoming(lv), none = typeof R.leaveUngranted === 'function' && R.leaveUngranted(lv);
    const wf = welfareText(lv), bits = [wf === '복지휴가 확인 불가' ? wf : wf ? `별도 ${wf}` : '', Number.isFinite(lv?.granted) && !none ? `부여 ${fmtDays(lv.granted)} · ${leaveUsedText(lv)}` : '', up.length ? `다음 휴가 ${ymd8(up[0].start).slice(5).replace('-', '/')} ${up[0].kind}${attUpDays(up[0])}${up[0].approved ? '' : '(결재 중)'}${up.length > 1 ? ` 외 ${up.length - 1}건` : ''}` : ''].filter(Boolean);
    return `<div class="att-lv-line"><span class="att-today-k">${lv?.year ? esc(lv.year) + '년 ' : ''}연차</span><span><b>${none ? '그룹웨어에 아직 부여되지 않음' : Number.isFinite(lv?.remaining) ? `${fmtDays(lv.remaining)} 남음` : '잔여 확인 불가'}</b>${bits.length ? ` · ${esc(bits.join(' · '))}` : ''}</span><button type="button" class="btn sm ghost" data-act="attLvOpen" aria-expanded="${!!open}" aria-controls="attLvBox">${open ? '접기' : '종류별 잔여·월별 사용'}</button></div>`;
  }
  // v1.192: 월별 사용을 한눈에 읽히는 가로 막대 차트로 개선(사용·예정·결재 중 범례 + 월별 비례 막대).
  function attLeaveMonthsHtml(lv) {
    if (!lv || typeof R.homeLeaveMonths !== 'function') return '';
    if (lv.history === null) return '<h3 class="att-mo-h">월별 사용</h3><p class="muted" role="status">연차 사용 내역을 읽지 못해 월별 사용을 확인할 수 없습니다. <button type="button" class="btn sm" data-act="refresh">다시 읽기</button></p>';
    const mo = R.homeLeaveMonths(lv.history, lv.year, today(), (typeof R.kstNow === 'function' ? (k => String(k.hh).padStart(2, '0') + String(k.mm).padStart(2, '0'))(R.kstNow(new Date())) : ''));
    const curM = String(lv.year) === today().slice(0, 4) ? Number(today().slice(5, 7)) : 0;
    if (!mo.any) return '';
    const used = mo.months.filter(x => x.done + x.planned + x.pending > 0 || x.m === curM);
    const sum = k => mo.months.reduce((a, x) => a + x[k], 0);
    const row = x => {
      const tot = x.done + x.planned + x.pending;
      const pct = v => (v / mo.max * 100).toFixed(1);
      const val = [x.done && fmtDays(x.done), x.planned && `예정 ${fmtDays(x.planned)}`, x.pending && `결재 중 ${fmtDays(x.pending)}`].filter(Boolean).join(' · ') || '0일';
      return `<div class="att-mo-row${x.m === curM ? ' now' : ''}" title="${esc(`${x.m}월 ${val}`)}"><span class="att-mo-m">${x.m}월</span><span class="att-mo-track">${x.done ? `<i class="d" style="width:${pct(x.done)}%"></i>` : ''}${x.planned ? `<i class="f" style="width:${pct(x.planned)}%"></i>` : ''}${x.pending ? `<i class="p" style="width:${pct(x.pending)}%"></i>` : ''}</span><span class="att-mo-v">${esc(val)}</span></div>`;
    };
    return `<div class="att-mo-top"><h3 class="att-mo-h">월별 사용</h3><div class="att-mo-leg" aria-hidden="true"><span><i class="d"></i>사용</span>${sum('planned') ? '<span><i class="f"></i>예정</span>' : ''}${sum('pending') ? '<span><i class="p"></i>결재 중</span>' : ''}</div></div><div class="att-mo-bars" role="group" aria-label="월별 휴가 사용">${used.map(row).join('')}</div><div class="hmx-mo-t">합계 <b>${esc(fmtDays(sum('done')))}</b>${sum('planned') ? ` · 예정 ${esc(fmtDays(sum('planned')))}` : ''}${sum('pending') ? ` · 결재 중 ${esc(fmtDays(sum('pending')))}` : ''}</div>${attLeaveGapHtml(lv)}`;
  }
  // 원장의 '사용'과 월별 합계가 다르면 까닭을 한 줄로 밝힌다(신청일이 없는 내역은 달에 넣을 수 없다)
  function attLeaveGapHtml(lv) {
    const g = typeof R.homeLeaveGap === 'function' ? R.homeLeaveGap(lv, lv.year) : null;
    if (!g) return '';
    const abs = n => fmtDays(Math.abs(n)), parts = [];
    if (g.undated.count) parts.push(`신청일이 없는 내역 ${g.undated.count}건 ${abs(g.undated.days)}${g.undated.titles.length ? `(${g.undated.titles.slice(0, 2).join(', ')})` : ''}`);
    if (g.other) parts.push(`${g.partial ? '조회 범위 밖 내역 등' : '신청 내역에 없는 조정분'} ${g.other < 0 ? '−' : ''}${abs(g.other)}`);
    return `<p class="muted att-mo-gap">연차 사용 ${esc(fmtDays(lv.used))}과 ${esc(abs(g.gap))} 차이: ${esc(parts.join(' · '))}</p>`;
  }
  function vAttendance() {
    const at = S.raw.data.attendance, st = S.att, status = S.raw.status?.leave;
    const lv = !S.error && !S.raw.sessionExpired && status?.ok !== false && !status?.error && S.raw.data.leave;
    const p = R.kstNow(new Date());
    const thisM = `${p.y}${String(p.m).padStart(2, '0')}`;
    const shiftMonth = (ym, delta) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(4, 6) - 1 + delta, 1)); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
    const month = st.month || thisM;
    const prevM = shiftMonth(month, -1), nextM = shiftMonth(month, 1);
    const isFutureMonth = month > thisM;
    const rows = st.rows || [];
    const ot = at?.overtime;
    const cutoff = new Date(Date.UTC(p.y, p.m - 1, p.d - 150)).toISOString().slice(0, 10).replace(/-/g, '');
    const unavailable = !isFutureMonth && (!ot || !ot.me || !Array.isArray(ot.apps) || ot.appsError || (month === thisM && (!Array.isArray(ot.days) || ot.daysError)) || month + '01' < cutoff);
    const anomalies = isFutureMonth || unavailable || st.error ? [] : R.attendanceAnomalies(month === thisM ? ot.days : rows, {apps: ot.apps, me: ot.me, daysError: month === thisM ? ot.daysError : '', appsError: ot.appsError, resolved: (S.settings && S.settings.whMarks) || {}}).filter(x => x.date.startsWith(month));
    const bad = new Map(anomalies.map(x => [x.date, x]));
    const y = Number(month.slice(0, 4)), mo = Number(month.slice(4, 6));
    const startDow = new Date(y, mo - 1, 1).getDay(), last = new Date(y, mo, 0).getDate();
    const byDate = new Map(rows.map(r => [r.date, r]));
    const t8 = today().replace(/-/g, '');
    const selDay = st.day || (month === thisM ? t8 : ''); // 날짜를 고르지 않았으면 이번 달은 오늘을 보여 준다
    let selectedPreview = '';
    const cells = [], judge = attDayJudge(month, bad);
    for (let i = 0; i < startDow; i++) cells.push('<div></div>');
    for (let dnum = 1; dnum <= last; dnum++) {
      const d8 = `${month}${String(dnum).padStart(2, '0')}`;
      const r = byDate.get(d8);
      const appsOnDay = myAppInfos(d8) || [];
      // v1.188: 같은 날 근태는 시작 시각 순으로 늘어놓는다(시간이 없는 종일 신청이 맨 앞, 근태 기록만 있는 것은 맨 뒤). 이름과 시간은 같은 신청에서 가져온다.
      const startMin = x => { const m = String(x.time || '').match(/(\d{1,2}):(\d{2})/); return x.recordOnly ? 99999 : m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
      const shown = appsOnDay.filter(x => x && x.item).map((x, index) => ({...x, index})).sort((a, b) => startMin(a) - startMin(b) || a.index - b.index);
      if (r && r.item && !shown.some(x => x.item === r.item)) shown.push({item: r.item, time: '', recordOnly: true});
      shown.sort((a, b) => startMin(a) - startMin(b) || (a.index ?? 0) - (b.index ?? 0));
      const previewLabel = `${ymd8(d8)} ${shown.map(x => [x.item, x.time].filter(Boolean).join(' ')).join(', ')}`;
      const previewCards = shown.map(x => `<article class="att-preview-item"><div class="att-preview-item-head"><b>${esc(x.item)}</b><span class="att-preview-state">${x.recordOnly ? '근태 기록' : x.pending ? '결재 중' : '승인 완료'}</span></div>${x.time ? `<div class="att-preview-time">${esc(x.time)}</div>` : ''}${x.place ? `<div><span class="muted">장소</span> ${esc(x.place)}</div>` : ''}${x.reason ? `<div><span class="muted">사유</span> ${esc(x.reason)}</div>` : ''}</article>`).join('');
      const preview = `<div class="att-preview-head"><div><span class="att-preview-kicker">날짜별 근태</span><strong>${esc(ymd8(d8))}</strong></div><span class="att-preview-count">${shown.length}건</span></div><div class="att-preview-items">${previewCards || `<p class="muted">${myAppInfos(d8) === null ? (typeof appsError === 'function' && appsError() ? '신청 내역을 읽지 못했습니다.' : '신청 내역을 읽는 중입니다…') : '조회된 신청 내역이 없습니다.'}</p>`}</div>`;
      const day = judge(d8, r), label = day.label;
      const cls = {leave: 'lv', applied: 'lv', missing: 'bad', work: 'okd', part: 'part', off: 'off', none: ''}[day.kind];
      if (selDay === d8) selectedPreview = preview; // v1.25: 출퇴근 기록이 없는 평일은 표시하지 않는다(지문은 시간외·휴일근무 날만 확인)
      cells.push(`<div class="c ${cls} ${st.day === d8 ? 'sel' : ''} ${d8 === t8 ? 'today' : ''}" role="button" tabindex="0" data-act="attDay" data-v="${d8}" data-att-preview="${d8}" aria-label="${esc(`${previewLabel}${d8 === t8 ? ' 오늘' : ''}${label ? ' · ' + label : ''}`)}"><b>${dnum}</b>${d8 === t8 ? ' <span class="muted">오늘</span>' : ''}<div class="${label === '근무' || label === '휴일' ? 'vh' : 'muted'} u-fs-12px">${esc(label)}</div>${shown.map(x => `<div class="att-cell-item"><span class="att-cell-name">${esc(x.item)}</span>${x.time ? '<span class="att-cell-time">' + esc(x.time) + '</span>' : ''}</div>`).join('')}</div>`);
    }
    const selRow = selDay ? byDate.get(selDay) : null;
    const isWork = S.a.today ? S.a.today.isWorkday : true;
    // v1.25: 출근·퇴근 시각과 출근 뒤 지난 시간(30초마다 다시 셈). 출근 지문이 없으면 말하지 않는다.
    const todayTxt = attTodayText();
    const wtd = workHoursToDate();
    const todayBox = !at?.today || at.today.error ? '오늘 근태 자료를 확인할 수 없습니다.' : todayTxt ? `<b data-live="att-today">${esc(todayTxt)}</b>` : `<span class="muted" data-live="att-today">${isWork ? '오늘 지문 기록이 아직 없습니다' : '오늘은 근무일이 아닙니다'}</span>`;
    const has = c => cells.some(x => x.startsWith(`<div class="c ${c} `)); // 이 달에 실제로 나온 색만 안내한다
    const legend = [['okd', 'var(--ok-soft)', '정상 근무'], ['part', 'var(--md-soft)', '일부 근무(외출·조퇴 등)'], ['lv', 'var(--accent-soft)', '휴가·신청'], ['off', 'var(--card)', '휴일'], ['bad', 'var(--hi-soft)', '시간외·휴일근무 지문 확인 필요']].filter(([c]) => has(c));
    const attActs = S.a.actions.filter(x => x.type === 'attendance');
    // v1.23: 신청 준비(휴가·출장·시간외)를 근태 화면에서 바로 연다. 서식 확인 후 신청완료와 결재 팝업 열기까지 진행한다.
    const attReq = `<div class="bar att-req" role="group" aria-label="근태 신청 준비"><b>신청 준비</b>${[['leave', 'cal', '휴가'], ['trip', 'car', '출장'], ['overtime', 'clock', '시간외·휴일근무'], ['swap', 'cal', '근무일대체']].map(([t, i, n]) => `<button class="btn sm" data-act="quickAtt" data-t="${t}">${ic(i)}${n}</button>`).join('')}${tip('서식을 확인한 뒤 신청완료와 결재 팝업 열기까지 진행합니다.\n최종 결재는 직접 합니다.')}<button class="btn sm ghost" data-act="attAbsence" title="내가 자리를 비울 때 대신 결재할 사람을 그룹웨어에서 정합니다">부재설정</button><span class="att-jump" role="group" aria-label="이 화면 바로가기">${[['cal', '달력'], ['wh', '주차별 근무시간'], ['hist', '연차 사용 내역']].map(([k, n]) => `<button type="button" data-act="attJump" data-v="${k}">${n}</button>`).join('')}</span></div>`;
    const pv = attPrevLeave(), lvX = pv || lv, up = pv ? [] : attUpcoming(lv); // 연차 상자와 사용 내역은 고른 해(올해·작년) 자료로 그린다
    const histAll = Array.isArray(lvX?.history) ? lvX.history.filter(u => u && typeof u === 'object').sort((a, b) => String(b.start || '').localeCompare(String(a.start || ''))) : [];
    const histY = pv ? `${esc(pv.year)}년` : '올해';
    const histPartial = Array.isArray(lvX?.history) && Number.isFinite(lvX?.usedCount) && lvX.usedCount > lvX.history.length;
    const kindOf = u => String(u?.kind || '').trim() || '미분류';
    const kindSum = new Map();
    for (const u of histAll) { const k = kindOf(u); const cur = kindSum.get(k) || {days: 0, cnt: 0, missingDays: false}; if (u.days == null || String(u.days).trim() === '' || !Number.isFinite(Number(u.days))) cur.missingDays = true; else cur.days += Number(u.days); cur.cnt += 1; kindSum.set(k, cur); }
    if (Array.isArray(lvX?.history) && st.histKind && !kindSum.has(st.histKind)) st.histKind = '';
    const selectedKind = kindSum.has(st.histKind) ? st.histKind : '';
    const histFiltered = selectedKind ? histAll.filter(u => kindOf(u) === selectedKind) : histAll;
    const histShown = st.histAll ? histFiltered : histFiltered.slice(0, 5);
    const kindCards = histAll.length ? `<div class="att-hist-chips" role="group" aria-label="휴가 유형 필터"><button type="button" class="att-hist-chip ${!selectedKind ? 'on' : ''}" data-act="attHistKind" data-v="" aria-pressed="${!selectedKind}">전체<b>${histAll.length}</b></button>${[...kindSum.entries()].map(([k, v]) => `<button type="button" class="att-hist-chip ${attKindCls(k)} ${selectedKind === k ? 'on' : ''}" data-act="attHistKind" data-v="${esc(k)}" aria-pressed="${selectedKind === k}" title="일수 ${v.missingDays ? '일부 확인 불가' : fmtDays(v.days)}"><i aria-hidden="true"></i>${esc(k)}<b>${v.cnt}</b></button>`).join('')}</div>` : '';
    const dayBox = selDay && !st.busy && !st.error ? (() => {
      const ai = myAppInfos(selDay), miss = bad.get(selDay);
      const day = judge(selDay, selRow);
      const status = selRow ? `${selRow.workType ? esc(selRow.workType) + ' · ' : ''}${day.system ? `정상 근무 (그룹웨어 기록: ${esc(day.system)})` : `그룹웨어 근태 상태 ${esc(selRow.result)}`}${selRow.status ? ` · ${esc(selRow.status)}` : ''}${selRow.leave || selRow.come ? ` · 퇴근 ${esc(hm4(selRow.leave) || '-')}` : ''}` : selDay > t8 ? '예정된 날짜입니다. 근태 신청을 준비할 수 있습니다.' : selDay === t8 ? '오늘 출퇴근 기록은 아직 없습니다.' : '그룹웨어 출퇴근 기록이 없습니다.';
      const appsBad = typeof appsError === 'function' && appsError();
      const note = appsBad ? '<div class="att-preview-miss">근태 신청 내역을 읽지 못했습니다. <button type="button" class="btn sm" data-act="attAppsRetry">다시 읽기</button></div>' : ai && ai.length ? '' : selRow && selRow.item ? `<div class="muted">${appsReady() ? '신청 내용을 찾지 못했습니다(신청일 기준 최근 150일 이내 신청만 읽습니다).' : '신청 내용을 불러오는 중…'}</div>` : '';
      return `<div class="att-preview-foot"><div class="att-preview-status">${status}</div>${miss ? `<div class="att-preview-miss">${esc((miss.missing || ['퇴근']).join('·'))} 지문 확인 필요</div>` : ''}${note}<div class="acts"><button class="btn sm primary" data-act="quickAtt" data-t="leave">${ic('cal')}휴가 신청 준비</button><button class="btn sm" data-act="quickAtt" data-t="trip">${ic('car')}출장 신청 준비</button><button class="btn sm" data-act="quickAtt" data-t="overtime">${ic('clock')}시간외 신청 준비</button><button class="btn sm" data-act="goCalendarDay" data-v="${esc(selDay)}">${ic('cal')}이 날 부서 일정 보기</button><button class="btn sm" data-act="openUrl" data-url="${esc(at?.requestUrl || '')}" data-title="근태신청">그룹웨어에서 직접 신청</button></div></div>`;
    })() : '';
    const lvB = lvX?.balances, lvPending = lvX?.breakdown?.inApproval;
    const lvPct = lvX && Number.isFinite(lvX.granted) && lvX.granted > 0 && Number.isFinite(lvX.remaining) ? Math.max(0, Math.min(100, (lvX.remaining / lvX.granted) * 100)) : 0;
    const lvPills = !(typeof R.leaveUngranted === 'function' && R.leaveUngranted(lvX)) && [lvB?.basic, lvB?.reward, lvB?.change].every(Number.isFinite) ? `<div class="att-lv-pills"><span>기본연차 <b>${fmtDays(lvB.basic)}</b></span><span>보상휴가 <b>${fmtDays(lvB.reward)}</b></span><span>대체휴가 <b>${fmtDays(lvB.change)}</b></span>${lvPending > 0 ? `<span class="wait">결재 중 <b>${fmtDays(lvPending)}</b></span>` : ''}</div>` : `<div class="muted">${esc(leaveTypesText(lvX))}</div>`;
    return `${pgh('근태·연차', '', `<button class="btn sm" data-act="openUrl" data-url="${esc(at?.url || '')}" data-title="근무시간 현황">${ic('ext')}그룹웨어 근무시간 현황</button><button class="btn sm" data-act="openUrl" data-url="${esc(at?.requestUrl || '')}" data-title="근태신청">${ic('ext')}그룹웨어에서 근태신청</button>`)}
${attReq}
<section class="att-today-strip" aria-label="오늘 근태"><span class="att-today-k">오늘 근태</span><span class="att-today-v">${todayBox}</span><span class="att-today-m">${wtd ? `이번 달 근무(${wtd.upTo}까지) <b>${wtd.total}시간</b> · 초과 <b>${wtd.ot}시간</b> ${tip('결재 완료된 신청서 기준입니다. 오늘은 근무 종료 시각이 지나면 셉니다.\n평소 근무하는 평일은 출퇴근 지문이 없어도 정상근무로 셉니다.')}` : `이번 달 인정 <b>${mins(at?.month?.recognizedMin)}</b> · 초과 <b>${mins(at?.month?.overtimeMin)}</b><span class="term" title="기본 ${mins(at?.month?.basicMin)}, 제외 ${mins(at?.month?.exceptMin)}"> (자세히)</span>`}</span></section>
${attLeaveLine(lv, st.lvOpen)}${st.lvOpen ? `<div id="attLvBox"><div class="cards att-sum att-sum2"><section class="card2 att-lv-card" aria-label="연차 잔여"><div class="ct">${lvX?.year ? esc(lvX.year) + '년 ' : ''}연차 잔여<small class="muted">${leaveStamp(pv ? pv.at : undefined)}</small>${attPrevHtml()}</div><div class="att-lv-hero">${typeof R.leaveUngranted === 'function' && R.leaveUngranted(lvX) ? '<span>그룹웨어에 아직 부여되지 않았습니다. 0일이라는 뜻이 아닙니다.</span>' : `<b>${Number.isFinite(lvX?.remaining) ? fmtDays(lvX.remaining) : '확인 불가'}</b><span>남음${Number.isFinite(lvX?.granted) ? ` · 부여 ${fmtDays(lvX.granted)} / 사용 ${fmtDays(lvX?.used)}` : ''}</span>`}</div>${Number.isFinite(lvX?.granted) && lvX.granted > 0 ? `<div class="att-lv-bar" aria-hidden="true"><i style="width:${lvPct.toFixed(1)}%"></i></div>` : ''}${lvPills}${up.length ? `<div class="att-lv-up">${up.map(u => `<span class="att-lv-u">${ic('cal')}${esc(ymd8(u.start).slice(5).replace('-', '/'))} ${esc(u.kind)}${attUpDays(u)} <small>(${u.approved ? '완료' : '결재 중'})</small></span>`).join('')}</div>` : ''}${pv ? '' : welfareCardHtml(lv)}</section>${(() => { const m = attLeaveMonthsHtml(lvX); return m ? `<section class="card2 att-mo-sec" aria-label="월별 연차 사용">${m}</section>` : ''; })()}</div></div>` : ''}
${!attActs.length ? (unavailable ? `<div class="box warn att-fp-gap" role="status" aria-label="시간외·휴일근무 지문 확인">시간외·휴일근무 신청 또는 지문 자료를 읽지 못해 빠진 지문이 있는지 판단할 수 없습니다. <button class="btn sm" data-act="attMonth" data-v="${esc(month)}">다시 읽기</button></div>` : '') : `<section aria-label="시간외·휴일근무 지문 확인"><h2>시간외·휴일근무 지문 확인 ${tip('평일 시간외는 퇴근 지문만 확인합니다.\n주말·공휴일 등 근무일이 아닌 날의 시간외는 출근과 퇴근 지문을 확인합니다.', 'l')}</h2>
${attActs.length && unavailable ? `<div class="box warn" role="status">일부 자료를 읽지 못해 아래 목록이 전부가 아닐 수 있습니다. <button class="btn sm" data-act="attMonth" data-v="${esc(month)}">다시 읽기</button></div>` : ''}${attActs.length ? `<div class="muted">확인 항목 ${attActs.length}건 ${tip('‘완료 처리’는 근무함으로 기록합니다. 그룹웨어 근태 기록은 바뀌지 않습니다.', 'l')}</div><div class="list" role="list">${attActs.map(x => actionRow(x) + (() => { const ai = myAppInfos(String(x.ref.date).replace(/-/g, '')); return ai && ai.length ? `<div class="muted" style="padding:0 16px 10px 52px;font-size:13px">${esc(ai.map(i => `${i.item} ${R.appInfoLine(i)}`).join(' / '))}</div>` : ''; })()).join('')}</div>` : ''}</section>`}
<section aria-label="내 근태 달력" data-att-sec="cal">
<div class="bar att-cal-h"><h2 class="u-m-0">내 근태 달력</h2><span class="cal-nav" role="group" aria-label="근태 달력 월 이동"><button class="btn sm icon" data-act="attMonth" data-v="${prevM}" aria-label="이전 달">${ic('back')}</button><b class="cal-month" aria-live="polite">${y}년 ${mo}월</b><button class="btn sm icon u-transform-scalex-1" data-act="attMonth" data-v="${nextM}" aria-label="다음 달">${ic('back')}</button><button class="btn sm ${month === thisM ? 'on' : ''}" data-act="attMonth" data-v="${thisM}">이번 달</button></span>${st.rows && st.rows.length && !st.busy && !st.error ? `<button class="btn sm" data-act="csvAtt">${ic('down')}이 달 근태 CSV 저장</button>` : ''}</div>
<div class="legend">${legend.map(([, c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}${!attActs.length && !unavailable ? `<div class="att-fp-ok" role="status" aria-label="시간외·휴일근무 지문 확인">확인할 시간외·휴일근무 지문이 없습니다 ${tip('평일 시간외는 퇴근 지문만 확인합니다.\n주말·공휴일 등 근무일이 아닌 날의 시간외는 출근과 퇴근 지문을 확인합니다.', 'l')}</div>` : ''}${month === thisM && !isFutureMonth && (attActs.length || unavailable) ? `<span class="muted">지문 확인 기준 ${tip('시간외·휴일근무 지문 확인은 신청일 기준 최근 150일 내 신청과 어제까지의 자료 기준입니다.', 'l')}</span>` : ''}</div>
${isFutureMonth ? `<div class="muted">예정된 달 ${tip('날짜를 눌러 신청 내역을 확인하거나 근태 신청을 준비할 수 있습니다.', 'l')}</div>` : ''}
<div class="att-workspace"><div class="att-calendar-pane">${st.error ? `<div class="box warn">근태 자료를 읽지 못해 확인할 수 없습니다. <button class="btn sm" data-act="attMonth" data-v="${esc(month)}">다시 조회</button></div>` : st.busy ? `<div class="att">${'<div class="sk" style="height:72px;margin:0"></div>'.repeat(14)}</div>` : `<div class="att">${WD.map(w => `<div class="h">${w}</div>`).join('')}${cells.join('')}</div>`}</div><div class="att-day-preview" role="region" aria-label="날짜별 근태 미리보기" aria-live="polite" data-date="${esc(selectedPreview ? selDay : '')}">${selectedPreview ? selectedPreview + dayBox : '<div class="att-preview-empty"><b>날짜별 근태 미리보기</b><span>날짜를 선택하면 해당 날짜의 모든 근태를 볼 수 있습니다.</span></div>'}</div></div></section>
${workHoursView(month)}
<section aria-label="${histY} 연차·휴가 사용 내역" data-att-sec="hist"><div class="bar u-mb-6px"><h2 class="u-m-0">${histY} 연차·휴가 사용 내역 <span class="muted">${Array.isArray(lvX?.history) ? histAll.length + '건' : '확인 불가'}</span></h2>${histFiltered.length ? `<span class="acts"><button class="btn sm" data-act="attHistFile" data-v="xlsx" title="${selectedKind ? esc(selectedKind) + ' ' : ''}${histFiltered.length}건을 엑셀로">${ic('down')}엑셀</button><button class="btn sm" data-act="attHistFile" data-v="hwpx" title="${selectedKind ? esc(selectedKind) + ' ' : ''}${histFiltered.length}건을 한글 문서로">${ic('down')}한글(hwpx)</button></span>` : ''}</div>${histPartial ? `<p class="muted">전체 ${lvX.usedCount}건 중 최근 조회된 ${lvX.history.length}건 기준입니다. 유형별 건수와 일수도 이 범위 기준입니다.</p>` : ''}${kindCards}${Array.isArray(lvX?.history) && lvX.history.length !== histAll.length ? '<p class="muted">형식이 잘못된 내역은 집계에서 제외했습니다.</p>' : ''}${histAll.length ? `<p class="att-hist-result" aria-live="polite">${selectedKind ? esc(selectedKind) : '전체'} ${histFiltered.length}건 중 ${histShown.length}건 표시${selectedKind ? ` · 일수 ${kindSum.get(selectedKind).missingDays ? '일부 확인 불가' : fmtDays(kindSum.get(selectedKind).days)}` : ''}</p>` : ''}${histShown.length ? attHistListHtml(histShown, histFiltered.length, !!st.histAll) : `<p class="muted">${Array.isArray(lvX?.history) ? histPartial ? '조회된 연차·휴가 내역이 없습니다.' : `${histY} 사용한 연차·휴가 내역이 없습니다.` : '연차 사용 내역을 확인하지 못했습니다.'}</p>`}</section>`;
  }
  async function loadAttendance(month) {
    const p = R.kstNow(new Date());
    const thisM = `${p.y}${String(p.m).padStart(2, '0')}`;
    const m = month || S.att.month || thisM;
    const seq = ++S.att.seq;
    S.att.month = m; S.att.busy = true; S.att.error = false; if (!S.att.day.startsWith(m)) S.att.day = ''; renderMain();
    if (typeof whLoadHolidays === 'function') whLoadHolidays(m); // 주차별 근무시간에 쓸 그 달 공휴일(기다리지 않음)
    const y = Number(m.slice(0, 4)), mo = Number(m.slice(4, 6));
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const t = today().replace(/-/g, '');
    const from = `${m}01`, to = `${m}${String(last).padStart(2, '0')}`;
    if (from > t) {
      S.att.rows = []; S.att.error = false; S.att.busy = false; if (S.view === 'attendance') renderMain();
      return;
    }
    // 월 경계 주(그 주 목요일이 있는 달에 든다)에 섞이는 앞뒤 달 며칠. 읽지 못해도 그 달 표시는 그대로 한다.
    const near = (a, b) => { const d = n => new Date(Date.UTC(y, mo - 1, n)).toISOString().slice(0, 10).replace(/-/g, ''), f = d(a), e = d(b) > t ? t : d(b); return f > e ? [] : GW.attendanceDays({from: f, to: e}).catch(() => []); };
    const edge = Promise.all([near(-2, 0), near(last + 1, last + 3)]);
    let rows, error = false;
    try { rows = await GW.attendanceDays({from, to: to > t ? t : to}); } catch (e) { rows = null; error = true; toast('근태 자료를 읽지 못했습니다: ' + e.message); }
    const around = (await edge).flat();
    if (seq !== S.att.seq) return;
    S.att.edge = around; S.att.rows = rows; S.att.error = error; S.att.busy = false; if (S.view === 'attendance') renderMain();
  }

