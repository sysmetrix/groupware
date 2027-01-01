// GW 비서 · 월별 주차 근무시간 표 (근태 달력 바로 아래)
// 계산은 R.workHoursMonth(work-hours.mjs), 엑셀은 R.workHoursXlsx(work-hours-xlsx.mjs)에 있고 여기서는 그리기·내려받기만 한다.
// 기준: 결재 완료된 신청서(출장·휴가·외출·연장·휴일근무·근무일대체). 휴일근무 칸은 근무일대체만, 시간외근무신청은 쉬는 날이어도 초과근무 칸.
// 시간외는 지문으로 신청 시간을 줄인다(평일 연장 = 퇴근 지문, 조기 = 출근 지문, 쉬는 날 = 출퇴근 지문). 자세한 식은 work-hours.mjs 머리말.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 공휴일: 그 달 주차 범위의 그룹웨어 휴일 목록(임시공휴일·선거일·재단 휴일 포함) + 일정에서 읽은 휴일 + 법정 공휴일(대체공휴일 포함).
  // 일정 수집은 오늘부터 2주만 읽어, 예전에는 지난 달·월말(12/25 등) 공휴일이 빠져 소정근로가 그대로 8시간으로 잡혔다.
  function whRange(month) {
    const y = +month.slice(0, 4), m = +month.slice(4, 6), d = n => new Date(Date.UTC(y, m - 1, n)).toISOString().slice(0, 10).replace(/-/g, '');
    return {from: d(-6), to: d(new Date(Date.UTC(y, m, 0)).getUTCDate() + 7)};
  }
  function whHolidays(month) {
    const sched = S.raw && S.raw.data && S.raw.data.schedule, {from, to} = whRange(month), h = S.att && S.att.hol && S.att.hol.month === month ? S.att.hol.list : [];
    return [...h, ...((sched && sched.holidays) || []), ...R.workHoursKrHolidays(from, to)];
  }
  // 쉬는 날 판정(YYYY-MM-DD): 주말 + 그룹웨어 휴일 + 법정 공휴일·대체공휴일. 그룹웨어 목록에는 대체공휴일이 없어 늘 함께 본다.
  const attHolidayName = iso => { const d8 = iso.replace(/-/g, ''), h = whHolidays(d8.slice(0, 6)).find(x => String(x.date).replace(/-/g, '').slice(0, 8) === d8); return h ? h.title || '휴일' : ''; };
  const attIsDayOff = iso => [0, 6].includes(new Date(iso + 'T00:00:00Z').getUTCDay()) || !!attHolidayName(iso);
  function attNextWorkday(iso) {
    let d = attShiftIso(iso, 1);
    for (let i = 0; i < 14 && attIsDayOff(d); i++) d = attShiftIso(d, 1);
    return d;
  }
  async function whLoadHolidays(month) {
    if (!/^\d{6}$/.test(String(month || '')) || (S.att.hol && S.att.hol.month === month && !S.att.hol.error) || typeof GW.holidays !== 'function') return;
    const {from, to} = whRange(month);
    const mine = S.att.hol = {month, list: [], error: false, busy: true};
    let list = [], error = false;
    try { list = await GW.holidays({from, to}); } catch { error = true; }
    if (S.att.hol !== mine) return; // 다른 달에 갔다가 돌아온 뒤 늦게 온 첫 답이 새 목록을 덮지 않게 한다
    S.att.hol = {month, list: Array.isArray(list) ? list : [], error, busy: false};
    if (S.view === 'attendance') renderMain();
  }
  // 주차별 계산에 쓸 날짜별 기록. 월 경계 주에는 다른 달 날짜가 섞이므로 받은 기록에 없는 날을 채운다.
  // 같은 날이 여럿이면 나중에 읽은 것을 쓴다(수집본은 몇 분마다, 화면의 기록은 그 달을 열 때 읽는다). 화면의 기록을 읽은 때를 모르면 수집본을 쓴다.
  function whRows(list) {
    const at = (S.raw && S.raw.data && S.raw.data.attendance) || {}, by = new Map(), got = Date.parse(S.raw && S.raw.collectedAt) || 0;
    const screen = [S.att && S.att.edge, list], fresh = [at.overtime && at.overtime.days, at.days];
    for (const l of got && S.att && S.att.readAt > got ? [...fresh, ...screen] : [...screen, ...fresh]) for (const r of Array.isArray(l) ? l : []) if (r && r.date) by.set(r.date, r);
    return [...by.values()];
  }
  /** 근무를 마친 마지막 날(YYYY-MM-DD): 근무 종료 시각이 지났으면 오늘, 아니면 어제 */
  function whDoneDay() {
    const p = R.kstNow(new Date());
    return `${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}` >= ((typeof workHours === 'function' && workHours().end) || '18:00') ? today() : attShiftIso(today(), -1);
  }
  /** from~to(YYYY-MM-DD) 가운데 지문으로 시간을 정하는 신청이 있는데 날짜별 기록이 없는 날. 신청대로 세므로 화면과 비서가 알린다. */
  function whNoRow(rows, from, to) {
    const has = new Set(rows.map(r => r.date)), out = [];
    for (let d = from; d <= to; d = attShiftIso(d, 1)) { const d8 = d.replace(/-/g, ''); if (!has.has(d8) && (myAppInfos(d8) || []).some(x => !x.pending && (!x.start || x.start === d8) && /휴일근무|연장근무|조기근무|시간외|근무일대체|휴일대체/.test(x.item || ''))) out.push(d8); }
    return out;
  }
  // 월 경계 주(그 주 목요일이 있는 달에 든다)에 섞이는 앞뒤 달 며칠의 기록. 화면을 기다리게 하지 않고 따로 읽어 다시 그린다. 읽지 못하면 표에 알린다(whEdgeNote).
  async function whLoadEdge(month) {
    const t = today().replace(/-/g, ''), y = +month.slice(0, 4), mo = +month.slice(4, 6), last = new Date(Date.UTC(y, mo, 0)).getUTCDate(), owner = currentKey, att = S.att, seq = att.seq;
    const d = n => new Date(Date.UTC(y, mo - 1, n)).toISOString().slice(0, 10).replace(/-/g, '');
    const near = (a, b) => { const f = d(a), e = d(b) > t ? t : d(b); return f > e ? [] : Promise.resolve().then(() => GW.attendanceDays({from: f, to: e})).catch(() => []); };
    const list = (await Promise.all([near(-2, 0), near(last + 1, last + 3)])).flat();
    if (S.att !== att || att.seq !== seq || att.month !== month || currentKey !== owner || getUserKey() !== owner) return;
    att.edge = list;
    if (S.view === 'attendance' && !att.busy) renderMain();
  }
  function whEdgeNote(r) {
    const all = r.weeks.flatMap(w => w.days.map(d => d.date)).sort(), iso = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, end = whDoneDay();
    const n = all.length ? whNoRow(whRows(S.att && S.att.rows), iso(all[0]), iso(all[all.length - 1]) < end ? iso(all[all.length - 1]) : end).length : 0;
    return n ? `<div class="muted" role="status">근태 기록을 확인하지 못한 신청일 ${n}일은 신청대로 셌습니다.</div>` : '';
  }
  function workHoursCalc(month, opt = {}) {
    const rows = whRows(opt.rows || (S.att && S.att.rows));
    return R.workHoursMonth({month, infosOf: d8 => myAppInfos(d8), rows, holidays: whHolidays(month), today: today().replace(/-/g, ''), until: opt.until || '', punchOf: d8 => { const row = rows.find(x => x.date === d8); return row ? {come: row.come || '', leave: row.leave || ''} : null; }, marks: (S.settings && S.settings.whMarks) || {}});
  }
  // 시간외 신청 창: 이 신청을 더한 그 주의 근무시간이 52시간을 넘을 때만 한 줄. 신청 자료를 읽지 못했으면 말하지 않는다(겹침 안내가 대신 알린다). 신청을 막지 않는다.
  function attWeekNote(st, kind) {
    const iso = String(st.s || '').slice(0, 10), s = String(st.s || '').slice(11, 16), e = String(st.e || '').slice(11, 16), m = iso.slice(0, 4) + iso.slice(5, 7);
    if (!s || !e || typeof R.workWeekWith !== 'function') return '';
    const rows = whRows(S.att && S.att.rows), row = d8 => rows.find(x => x.date === d8);
    const w = R.workWeekWith({date: iso, item: kind, time: `${s}~${e}`, infosOf: myAppInfos, rows, holidays: whHolidays(m), today: today().replace(/-/g, ''), punchOf: d8 => { const r = row(d8); return r ? {come: r.come || '', leave: r.leave || ''} : null; }, marks: (S.settings && S.settings.whMarks) || {}});
    return w && w.total > 52 ? `이 신청을 더하면 ${w.range} 근무시간이 ${w.total}시간입니다(주 52시간 초과).` : '';
  }
  // 근태 화면 위쪽 카드용: 이번 달 근무·초과 시간(신청서 기준). 읽지 못했으면 null
  // v1.69: 오늘은 근무 종료 시각(설정의 근무 시간)이 지나야 센다. 아침에 오늘 8시간이 미리 들어가지 않게 upTo('오늘'|'어제')를 함께 돌려준다.
  function workHoursToDate() {
    if (!appsReady()) return null;
    const p = R.kstNow(new Date()), m = `${p.y}${String(p.m).padStart(2, '0')}`, ot = S.raw && S.raw.data && S.raw.data.attendance && S.raw.data.attendance.overtime;
    const rows = S.att && S.att.month === m && Array.isArray(S.att.rows) ? S.att.rows : ot && Array.isArray(ot.days) ? ot.days : null;
    if (!rows) return null;
    const end = (typeof workHours === 'function' && workHours().end) || '18:00';
    const done = `${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}` >= end, upTo = done ? '오늘' : '어제';
    if (!done && p.d === 1) return {total: 0, ot: 0, unsure: 0, upTo};
    const until = done ? today().replace(/-/g, '') : new Date(Date.UTC(p.y, p.m - 1, p.d - 1)).toISOString().slice(0, 10).replace(/-/g, '');
    const r = workHoursCalc(m, {rows, until});
    return r.ready && r.weeks.length ? {total: r.total.total, ot: r.total.ot, unsure: r.checks.filter(c => !c.mark).length, upTo} : null;
  }
  // 비서의 '이번 주·지난주' 답용: 월요일부터 어제(근무가 끝났으면 오늘)까지. 신청 내역과 그룹웨어 휴일을 읽은 뒤 계산한다.
  // 신청 내역을 읽지 못했으면 null. 그날 기록이 아직 없는 시간외·근무일대체는 근태 화면처럼 신청대로 세고 unsure(신청대로 넣은 날 수)에 더해 알린다. 아직 마친 날이 없으면 {none: true}
  // onlyMiss: 확정 합계가 이미 있어, 기록이 아직 없는 신청이 있을 때만 계산이 필요하다(없으면 휴일을 읽지 않고 null).
  async function workHoursWeek(mon, last, onlyMiss) {
    if (typeof R.workWeekTo !== 'function' || !GW.teamPlanned) return null;
    const d8 = iso => iso.replace(/-/g, ''), owner = currentKey, end = last ? attShiftIso(mon, 6) : whDoneDay(), month = d8(attShiftIso(mon, 3)).slice(0, 6);
    if (end < mon) return {none: true};
    const apps = await Promise.race([loadApps().catch(() => null), wait(12000).then(() => null)]);
    if (!apps || currentKey !== owner) return null;
    if (onlyMiss && !whNoRow(whRows(S.att && S.att.rows), mon, end).length) return null;
    const hol = typeof GW.holidays === 'function' ? await Promise.race([GW.holidays({from: d8(mon), to: d8(end)}).catch(() => null), wait(8000).then(() => null)]) : null;
    if (currentKey !== owner) return null;
    const rows = new Map(whRows(S.att && S.att.rows).map(r => [r.date, r])), miss = whNoRow([...rows.values()], mon, end).length;
    const w = R.workWeekTo({mon: d8(mon), until: d8(end), infosOf: myAppInfos, rows: [...rows.values()], holidays: [...(Array.isArray(hol) ? hol : []), ...whHolidays(month)], today: d8(attShiftIso(end, 1)), punchOf: d => { const r = rows.get(d); return r ? {come: r.come || '', leave: r.leave || ''} : null; }, marks: (S.settings && S.settings.whMarks) || {}});
    return w && {...w, unsure: w.unsure + miss, miss, end, ...(Array.isArray(hol) ? {} : {noHol: true})}; // noHol: 재단 휴일 목록을 읽지 못해 법정 공휴일만 뺐다
  }
  // 화면 상태(이 브라우저 탭 안에서만): 강조한 항목, 펼친 주차, 막대 애니메이션을 마지막으로 보여 준 달
  const whUi = {hl: '', open: {}, shown: ''};
  const WH_CATS = [['normal', '소정근로'], ['ot', '초과근무'], ['duty', '당직'], ['hol', '휴일근무'], ['etc', '기타']];
  const WH_DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function whSegs(o, extra) {
    return WH_CATS.filter(([k]) => o[k] > 0).map(([k, n]) => `<i class="wh-seg c-${k}" style="flex:${o[k]}" title="${n} ${o[k]}시간${extra || ''}"><em>${o[k]}</em></i>`).join('');
  }
  function whDayHtml(d) {
    const dm = `${Number(d.date.slice(4, 6))}/${Number(d.date.slice(6, 8))}`, hn = d.holiday && d.holiday !== '휴일' ? d.holiday : '';
    return `<div class="wh-day${d.rest ? ' rest' : ''}${d.total ? '' : ' none'}${hn ? ' hd' : ''}"><span class="wh-dd">${WH_DOW[d.dow]} <small>${dm}</small></span>${hn ? `<span class="wh-hn">${esc(hn)}</span>` : ''}${d.rest && !d.total ? '<span class="wh-dh muted">휴일</span>' : `<span class="wh-dh">${d.total ? d.total + '시간' : '-'}</span>`}<span class="wh-mini">${whSegs(d)}</span>${d.tags.length ? `<span class="wh-tags">${d.tags.map(t => `<small>${esc(t)}</small>`).join('')}</span>` : ''}</div>`;
  }
  const whCell = v => (v ? v : '-');
  // 소정근로 및 초과근무·당직·휴일근무·기타 칸에 마우스를 올리면 상세 내역을 띄운다(data-why → whWhyShow).
  const whWhyAttr = w => { const t = R.workHoursNormalWhy(w); return t ? ` data-why="${esc(t)}"` : ''; };
  const whCatWhyAttr = (obj, k, isMonth = false) => {
    if (k === 'normal') return whWhyAttr(isMonth ? whMonthCut(obj) : obj);
    const days = isMonth ? (obj.weeks || []).flatMap(w => w.days || []) : (obj.days || []);
    const hits = days.filter(d => d && d[k] > 0).map(d => `${Number(d.date.slice(4, 6))}/${Number(d.date.slice(6, 8))}(${WH_DOW[d.dow]}) ${d[k]}시간${d.tags?.length ? ' · ' + d.tags.join(', ') : ''}`);
    return hits.length ? ` data-why="${esc(hits.join('\n'))}"` : '';
  };
  const whHolHtml = w => (w.holidays && w.holidays.length ? `<small class="wh-hol">${w.holidays.map(h => esc(`${Number(h.date.slice(4, 6))}/${Number(h.date.slice(6, 8))} ${h.title}`)).join(', ')}</small>` : '');
  // 표는 가로 스크롤 상자, 막대는 overflow 안이라 CSS 말풍선이 잘린다. 말풍선 하나를 section.wh 기준 자리에 띄운다.
  function whWhyHide() { const p = root.querySelector('.wh-why-pop'); if (p) p.hidden = true; }
  function whWhyShow(el) {
    const sec = el.closest('section.wh'), pop = sec && sec.querySelector('.wh-why-pop');
    if (!pop) return;
    if (pop.textContent !== el.dataset.why) pop.textContent = el.dataset.why;
    pop.hidden = false;
    const s = uiRect(sec), r = uiRect(el), w = pop.offsetWidth, h = pop.offsetHeight;
    const left = Math.max(8, Math.min(r.left - s.left + r.width / 2 - w / 2, s.width - w - 8));
    const below = r.bottom - s.top + 8, top = below + h > s.height && r.top - s.top - h - 8 > 0 ? r.top - s.top - h - 8 : below;
    pop.style.left = left.toFixed(0) + 'px'; pop.style.top = top.toFixed(0) + 'px';
  }
  const whWhyAt = e => e.composedPath().find(n => n && n.dataset && n.dataset.why);
  if (typeof root === 'object' && root && root.addEventListener) {
    root.addEventListener('pointerover', e => { const el = whWhyAt(e); if (el) whWhyShow(el); else whWhyHide(); });
    root.addEventListener('focusin', e => { const el = whWhyAt(e); if (el) whWhyShow(el); else whWhyHide(); });
    root.addEventListener('focusout', whWhyHide);
  }
  function whTableHtml(r) {
    const th = (k, n) => `<th scope="col" class="num c-${k}">${n}</th>`;
    const body = r.weeks.map((w, i) => {
      const open = !!whUi.open[w.range];
      const tds = WH_CATS.map(([k]) => `<td class="num c-${k}${w[k] ? '' : ' zero'}${k === 'normal' && w.cuts.length ? ' wh-cut' : ''}"${whCatWhyAttr(w, k)}>${whCell(w[k])}</td>`).join('');
      return `<tr class="wh-tr${open ? ' open' : ''}" data-act="whWeek" data-v="${esc(w.range)}" tabindex="0" role="button" aria-expanded="${open}">${i === 0 ? `<th scope="rowgroup" class="wh-who" rowspan="${r.weeks.length + 1 + r.weeks.filter(x => whUi.open[x.range]).length}">${esc(S.raw?.principal?.name || '')}</th>` : ''}<th scope="row">${w.label}${w.total > 52 ? '<span class="wh-warn" title="주 52시간(소정 40 + 연장 12)을 넘었습니다">52h 초과</span>' : ''}</th><td>${esc(w.range)}${whHolHtml(w)}</td>${tds}<td class="num wh-tot">${whCell(w.total)}</td></tr>${open ? `<tr class="wh-dtr"><td colspan="8"><div class="wh-days">${w.days.map(whDayHtml).join('')}</div></td></tr>` : ''}`;
    }).join('');
    const t = r.total;
    return `<div class="wh-tbl-wrap" role="region" aria-label="주차별 근무시간 표" tabindex="0"><table class="wh-tbl"><thead><tr><th scope="col">이름</th><th scope="col">주차</th><th scope="col">해당일</th>${th('normal', '소정근로시간<br>(정상근무)')}${th('ot', '초과근무<br>(시간)')}${th('duty', '당직<br>(시간)')}${th('hol', '휴일근무<br>(시간)')}${th('etc', '기타(프리데이<br>대체근무 등)')}<th scope="col" class="num wh-tot">근무시간 계</th></tr></thead><tbody>${body}<tr class="wh-sumrow"><th scope="row" colspan="2">합계</th>${WH_CATS.map(([k]) => `<td class="num c-${k}${t[k] ? '' : ' zero'}"${whCatWhyAttr(r, k, true)}>${whCell(t[k])}</td>`).join('')}<td class="num wh-tot">${whCell(t.total)}</td></tr></tbody></table></div>`;
  }
  // 달 합계용: 주마다 빠진 시간을 모아 하나의 주처럼 넘긴다
  function whMonthCut(r) {
    return {normal: r.total.normal, base: r.weeks.reduce((s, w) => s + w.base, 0), cuts: r.weeks.flatMap(w => w.cuts)};
  }
  function workHoursView(month) {
    const p = R.kstNow(new Date()), cutoff = new Date(Date.UTC(p.y, p.m - 1, p.d - 150)).toISOString().slice(0, 10).replace(/-/g, '');
    const head = '<section class="wh" aria-label="주차별 근무시간" data-att-sec="wh">';
    if (S.att && S.att.error) return `${head}<div class="wh-head"><h2>주차별 근무시간</h2></div><div class="box warn" role="status">근태 자료를 조회하지 못해 근무시간을 계산할 수 없습니다. <button class="btn sm" data-act="attMonth" data-v="${esc(month)}">다시 조회</button></div></section>`;
    if (typeof appsError === 'function' && appsError()) return `${head}<div class="wh-head"><h2>주차별 근무시간</h2></div><div class="box warn" role="status">근태 신청 내역을 조회하지 못해 근무시간을 계산할 수 없습니다. <button class="btn sm" data-act="attAppsRetry">다시 조회</button></div></section>`;
    if (!appsReady() || !(S.att && S.att.rows) || S.att.busy) return `${head}<div class="wh-head"><h2>주차별 근무시간</h2></div><div class="muted" role="status">근태 신청 내역을 조회 중입니다…</div></section>`;
    const r = workHoursCalc(month);
    if (!r.ready || !r.weeks.length) return '';
    const t = r.total, scale = Math.max(40, ...r.weeks.map(w => w.total));
    const anim = whUi.shown !== month; whUi.shown = month;
    const mcut = whMonthCut(r);
    const chips = WH_CATS.map(([k, n]) => `<button class="wh-chip c-${k}${t[k] ? '' : ' zero'}${whUi.hl === k ? ' on' : ''}" data-act="whHl" data-v="${k}" aria-pressed="${whUi.hl === k}"${whCatWhyAttr(r, k, true) || ' title="눌러서 이 항목만 강조"'}><i></i><span>${n}</span><b>${t[k] || '-'}</b></button>`).join('');
    const view = S.settings && S.settings.whView === 'table' ? 'table' : 'card';
    if (whUi.hl == null) whUi.hl = ''; // 기본은 전체 보기
    const rows = r.weeks.map(w => {
      const open = !!whUi.open[w.range];
      const nums = WH_CATS.filter(([k]) => w[k] > 0 || (k === 'normal' && w.base)).map(([k, n]) => k === 'normal' ? `<span class="wh-n c-normal${w.cuts.length ? ' wh-cut' : ''}" tabindex="0"${whWhyAttr(w)}><i></i>${n} ${w[k]}${w.cuts.length ? ` <small>(−${w.base - w.normal})</small>` : ''}</span>` : `<span class="wh-n c-${k}" tabindex="0"${whCatWhyAttr(w, k)}><i></i>${n} ${w[k]}</span>`).join('');
      return `<div class="wh-wk${open ? ' open' : ''}"><button class="wh-row" data-act="whWeek" data-v="${esc(w.range)}" aria-expanded="${open}" aria-label="${w.label} ${esc(w.range)} 합계 ${w.total}시간, 눌러서 일별 보기"><span class="wh-name"><b>${w.label}</b><small>${esc(w.range)}</small>${whHolHtml(w)}${w.total > 52 ? '<span class="wh-warn" title="주 52시간(소정 40 + 연장 12)을 넘었습니다">52h 초과</span>' : ''}</span><span class="wh-track"><span class="wh-bar" style="width:${(w.total / scale * 100).toFixed(1)}%">${whSegs(w) || '<span class="muted">-</span>'}</span><span class="wh-ref" style="left:${(40 / scale * 100).toFixed(1)}%"></span></span><span class="wh-sum"><b>${w.total || '-'}</b><small>시간</small>${w.ahead ? `<small class="wh-ahead">예정 ${w.ahead}</small>` : ''}</span><span class="wh-chev" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>${nums ? `<div class="wh-nums">${nums}</div>` : ''}${open ? `<div class="wh-days">${w.days.map(whDayHtml).join('')}</div>` : ''}</div>`;
    }).join('');
    const markBtn = (k, m, n) => `<button class="${k.mark === m ? 'on' : ''}" data-act="whMark" data-d="${k.date}" data-v="${m}" aria-pressed="${k.mark === m}">${n}</button>`;
    const ckOpen = r.checks.filter(k => !k.mark).length, ckDone = r.checks.length - ckOpen;
    const checks = r.checks.length ? `<div class="wh-check" role="group" aria-label="지문이 빠진 신청일"><div class="wh-ck-h"><b>지문이 빠진 신청일 ${ckOpen ? `확인 필요 ${ckOpen}건` : `확인함 ${ckDone}건`}</b>${tip('현지출퇴근으로 근무했으면 ‘근무함’, 근무하지 않았으면 ‘근무 안 함’을 고르세요.\n‘근무 안 함’은 표에서 뺍니다. 고르기 전에는 신청대로 셉니다.', 'l')}</div>${r.checks.map(k => `<div class="wh-ck"><span class="wh-ckd">${Number(k.date.slice(4, 6))}/${Number(k.date.slice(6, 8))}(${WH_DOW[new Date(+k.date.slice(0, 4), +k.date.slice(4, 6) - 1, +k.date.slice(6, 8)).getDay()]})</span><span class="wh-cki">${esc(k.items.join(', '))} · ${k.hours}시간</span><span class="wh-tog">${markBtn(k, 'onsite', '근무함(현지출퇴근)')}${markBtn(k, 'none', '근무 안 함')}</span>${k.mark ? '<small class="muted">확인함</small>' : '<small class="wh-unk">미확인</small>'}</div>`).join('')}</div>` : '';
    const notes = [
      '결재 완료된 신청서 기준입니다. 평일은 지문이 없어도 하루 8시간으로 세며, 출장·교육은 정상근무, 휴가·외출은 그 시간만큼 뺍니다.',
      '공휴일(대체공휴일·선거일·재단 휴일 포함)은 소정근로에서 뺍니다. 소정근로 숫자에 마우스를 올리면 줄어든 까닭이 나옵니다.',
      S.att.hol && S.att.hol.month === month && S.att.hol.error ? '그룹웨어 휴일 목록을 조회하지 못해 법정 공휴일만 반영했습니다(재단 휴일·임시공휴일은 빠질 수 있습니다).' : '',
      '휴일근무는 근무일대체만, 시간외는 주말에도 초과근무로 신청 안에서 지문만큼 셉니다.',
      r.pending ? `결재 전(또는 확인 필요) 신청 ${r.pending}건은 뺐습니다.` : '',
      r.estimated ? '오늘 이후 날짜는 평일·신청 기준 예정치입니다.' : '',
      month + '01' < cutoff ? '신청 조회 범위(최근 150일)를 벗어난 달입니다. 읽지 못한 휴가·시간외가 있으면 실제와 다를 수 있습니다.' : '',
    ].filter(Boolean);
    return `${head.replace('class="wh"', `class="wh${anim ? ' wh-anim' : ''}" data-hl="${whUi.hl}"`)}<div class="wh-head"><div class="wh-ttl"><h2>주차별 근무시간</h2><span class="wh-month">${esc(month.slice(0, 4))}년 ${Number(month.slice(4, 6))}월</span>${tip('주를 누르면 일별로 펼쳐집니다.\n점선은 주 40시간입니다.\n항목 알약을 누르면 그 항목만 강조됩니다.\n\n' + notes.join('\n'), 'l')}</div><div class="wh-acts"><button class="btn sm ${whUi.hl === '' ? 'on' : ''}" data-act="whHl" data-v="all" aria-pressed="${whUi.hl === ''}">전체 보기</button><span class="wh-tog wh-view" role="group" aria-label="보기 방식">${[['card', '카드'], ['table', '표']].map(([m, n]) => `<button class="${view === m ? 'on' : ''}" data-act="whView" data-v="${m}" aria-pressed="${view === m}">${n}</button>`).join('')}</span><button class="btn sm" data-act="whXlsx" data-v="${esc(month)}">${ic('down')}엑셀 내려받기</button><button class="btn sm" data-act="whRich" data-v="${esc(month)}">한글·워드용 복사</button><button class="btn sm" data-act="whTsv" data-v="${esc(month)}">탭으로 복사</button></div></div>
<div class="wh-kpis"><div class="wh-total"><span>주차별 근무시간 합계${r.estimated ? ' (예정 포함)' : ''}</span><b>${t.total || 0}</b><small>시간 · 주평균 ${(t.total / r.weeks.length).toFixed(1).replace(/\.0$/, '')}</small>${r.ahead ? `<em class="wh-ahead">내일 이후 예정 ${r.ahead}시간 포함</em>` : ''}</div><div class="wh-chips" role="group" aria-label="항목별 합계(시간)">${chips}</div></div>
<p class="muted">${r.estimated ? '주차별 합계에는 평일·신청 기준 예정이 포함됩니다. ' : ''}오늘 근무 종료 전에도 오늘 시간이 포함될 수 있습니다. 위의 이번 달 근무 집계와 기간이 다를 수 있습니다.</p>${view === 'table' ? whTableHtml(r) : `<div class="wh-weeks">${rows}</div>`}${whEdgeNote(r)}${checks}<div class="wh-why-pop" role="tooltip" hidden></div></section>`;
  }
  // 내려받기·복사한 표에는 예정 표시가 없으므로 합계에 섞인 예정 시간을 알려 준다
  const whAheadMsg = (r, msg) => r && r.ahead ? `${msg} 내일 이후 예정 ${r.ahead}시간이 들어 있으니 실적으로 낼 때는 다시 확인해 주세요.` : msg;
  HOME_ACTS.whView = (el, v) => { S.settings.whView = v === 'table' ? 'table' : 'card'; saveLocal(); renderMain(); };
  HOME_ACTS.whRich = (el, v) => {
    const r = workHoursCalc(v || S.att.month);
    if (!r.ready) { toast('근태 신청 내역을 아직 조회하지 못했습니다.'); return; }
    const b = 'border:1px solid #000;padding:4px 8px;text-align:center;', f = n => (n ? n : '-');
    const rows = r.weeks.map((w, i) => `<tr>${i === 0 ? `<td rowspan="${r.weeks.length}" style="${b}">${esc(S.raw?.principal?.name || '')}</td>` : ''}<td style="${b}">${w.label}</td><td style="${b}">${esc(w.range)}</td>${['normal', 'ot', 'duty', 'hol', 'etc'].map(k => `<td style="${b}">${w[k] || ''}</td>`).join('')}<td style="${b}">${f(w.total)}</td></tr>`).join('');
    const hd = ['이름', '주차', '해당일', '소정근로시간(정상근무)', '초과근무(시간)', '당직(시간)', '휴일근무(시간)', '기타(프리데이 대체근무 등)', '근무시간 계'].map(x => `<td style="${b}font-weight:bold;background:#ecf5e7">${x}</td>`).join('');
    copyRich(`<table class="u-border-collapse-collapse u-fs-10pt"><tr>${hd}</tr>${rows}</table>`, R.workHoursTsv(r, S.raw?.principal?.name || ''));
  };
  HOME_ACTS.whHl = (el, v) => { whUi.hl = v === 'all' || whUi.hl === v ? '' : v; renderMain(); };
  HOME_ACTS.whWeek = (el, v) => { whUi.open[v] = !whUi.open[v]; renderMain(); };
  HOME_ACTS.whTsv = (el, v) => {
    const r = workHoursCalc(v || S.att.month);
    if (!r.ready) { toast('근태 신청 내역을 아직 조회하지 못했습니다.'); return; }
    copyText(R.workHoursTsv(r, S.raw?.principal?.name || ''));
  };
  HOME_ACTS.whXlsx = (el, v) => {
    const month = v || S.att.month, r = workHoursCalc(month);
    if (!r.ready) { toast('근태 신청 내역을 아직 조회하지 못했습니다.'); return; }
    try {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([R.workHoursXlsx(r, {name: S.raw?.principal?.name || ''})], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      a.href = url; a.download = R.workHoursXlsxName({month, dept: S.raw?.principal?.deptName}); a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast(whAheadMsg(r, '엑셀 파일을 내려받았습니다.'));
    } catch (e) { toast('엑셀 파일을 만들지 못했습니다: ' + e.message); }
  };
  HOME_ACTS.whMark = (el, v) => {
    const d = el.dataset.d || '';
    if (!/^\d{8}$/.test(d) || (v !== 'onsite' && v !== 'none')) return;
    const m = Object.assign({}, S.settings.whMarks || {});
    if (m[d] === v) delete m[d]; else m[d] = v; // 같은 버튼을 다시 누르면 표시를 지운다
    S.settings.whMarks = m;
    // 같은 표시를 ‘시간외·휴일근무 지문 확인’과 할 일도 쓴다. 고르면 그쪽 확인 항목에서도 빠진다.
    if (S.raw && typeof reanalyze === 'function') reanalyze();
    saveLocal(); if (typeof renderNav === 'function') renderNav(); renderMain();
  };
