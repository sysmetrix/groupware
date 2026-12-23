// GW 비서 · 달력에 싣는 달별 자료: 그룹웨어 일정·휴일(보는 달 전체), 구글 일정 겹쳐 보기, 일정 등록 준비
// 처음 수집한 일정은 오늘부터 며칠뿐이라, 그 밖의 날은 '없음'이 아니라 '아직 읽지 않음'이다. 보는 달을 한 번 더 읽어 채운다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const CAL_SCHED = {owner: '', m: {}}, CAL_TTL = 5 * 60000;
  const calSlot = mk => (CAL_SCHED.owner === currentKey ? CAL_SCHED.m[mk] : null) || null;
  const calMonthEnd = mk => mk + String(new Date(Date.UTC(+mk.slice(0, 4), +mk.slice(4, 6), 0)).getUTCDate()).padStart(2, '0');
  function calSchedEnsure(mk, force = false) {
    if (CAL_SCHED.owner !== currentKey) { CAL_SCHED.owner = currentKey; CAL_SCHED.m = {}; }
    const c = CAL_SCHED.m[mk];
    const fresh = Date.parse((S.raw && S.raw.collectedAt) || '') || 0; // 전체 새로고침 뒤에는 달 자료도 새로 읽는다
    if (c && (c.busy || !force && Date.now() - c.at < (c.err ? 60000 : CAL_TTL) && c.at >= fresh)) return c;
    if (typeof GW !== 'object' || !GW || typeof GW.scheduleRange !== 'function') return CAL_SCHED.m[mk] = {busy: false, err: '일정 조회 기능을 쓸 수 없습니다', at: Date.now(), data: null};
    const owner = currentKey, slot = CAL_SCHED.m[mk] = {busy: true, err: '', at: 0, data: c ? c.data : null};
    slot.p = GW.scheduleRange({from: mk + '01', to: calMonthEnd(mk)}).then(r => {
      if (!r || !Array.isArray(r.events) || !Array.isArray(r.holidays)) throw new Error('일정 형식을 확인할 수 없습니다');
      slot.data = {events: r.events, holidays: r.holidays, holidaysOk: r.holidaysOk !== false};
    }).catch(e => { slot.err = String((e && e.message) || e).slice(0, 80); logError('calendar.month', slot.err); }).finally(() => {
      slot.busy = false; slot.at = Date.now();
      if (owner === currentKey && S.view === 'calendar') renderMain();
    });
    return slot;
  }
  const calSchedKnown = mk => { const c = calSlot(mk); return !!(c && c.data); };
  const calSchedBusy = mk => { const c = calSlot(mk); return !c || c.busy; };
  // 보는 달은 달 전체 자료, 그 밖의 날은 처음 수집한 자료(오늘부터 며칠). 같은 일정은 한 번만 싣는다.
  function calSchedData(mk) {
    const base = (S.raw && S.raw.data && S.raw.data.schedule) || {}, c = calSlot(mk), seen = new Set(), events = [];
    const key = e => (e.id ? 'i' + e.id : 't' + e.title) + '|' + e.start;
    const full = !!(c && c.data), inMonth = e => { const f = mk + '01', t = calMonthEnd(mk), s = String(e.start).slice(0, 8), n = String(e.end || e.start).slice(0, 8); return s <= t && (n > s ? n : s) >= f; };
    // 달 전체를 읽었으면 그 달은 그것만 쓴다(취소·이동한 일정이 처음 수집본에서 되살아나지 않게)
    for (const e of [...((c && c.data && c.data.events) || []), ...(base.events || []).filter(e => e && e.start && !(full && inMonth(e)))]) { if (!e || !e.start || seen.has(key(e))) continue; seen.add(key(e)); events.push(e); }
    const hol = new Map();
    for (const h of [...((c && c.data && c.data.holidays) || []), ...(base.holidays || [])]) if (h && h.date && !hol.has(h.date)) hol.set(h.date, h);
    // 그룹웨어 휴일을 못 읽은 달은 법정 공휴일이라도 보인다
    if (!(c && c.data && c.data.holidaysOk) && typeof R.workHoursKrHolidays === 'function') for (const h of R.workHoursKrHolidays(mk + '01', calMonthEnd(mk))) if (!hol.has(h.date)) hol.set(h.date, h);
    return {events, holidays: [...hol.values()]};
  }
  // 일정이 걸친 날(YYYY-MM-DD). 다음 날 00:00에 끝나는 일정은 그 전날까지다. 비정상으로 긴 일정은 62일까지만 싣는다.
  function calEventDays(e) {
    const s = String(e.start || '').slice(0, 8), e0 = String(e.end || e.start || '').slice(0, 8);
    const at = d => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8));
    if (!/^\d{8}$/.test(s)) return [];
    let last = /^\d{8}$/.test(e0) && e0 > s ? at(e0) : at(s);
    if (last > at(s) && !e.allDay && /^\d{8}0000/.test(String(e.end))) last -= 86400000;
    const out = [];
    for (let t = at(s); t <= last && out.length < 62; t += 86400000) out.push(new Date(t).toISOString().slice(0, 10));
    return out;
  }
  function calStatusHtml(mk, c) {
    const g = calGoogleBar(mk);
    const s = c.busy && !c.data ? '<span class="muted" role="status"><span class="spin"></span> 이 달의 그룹웨어 일정을 읽는 중…</span>'
      : c.err ? `<span class="err" role="status">이 달의 그룹웨어 일정을 읽지 못했습니다. 비어 있는 날도 일정이 있을 수 있습니다. <button type="button" class="btn sm" data-act="calSchedReload">다시 읽기</button></span>`
        : c.data && !c.data.holidaysOk ? '<span class="muted" role="status">재단 휴일 목록을 읽지 못해 법정 공휴일만 표시했습니다. <button type="button" class="btn sm" data-act="calSchedReload">다시 읽기</button></span>' : '';
    return s || g ? `<div class="bar cal-src">${s}${g}</div>` : '';
  }

  // ---------- 구글 일정 겹쳐 보기(읽기만) ----------
  // 확장 프로그램이 보이지 않는 탭에서 날짜별로 읽어 온다(구글 연동의 대조와 같은 길). 읽은 내용은 저장하지 않고 이 탭이 열려 있는 동안만 쓴다.
  const CAL_G = {owner: '', on: false, m: {}, busy: null, err: ''};
  const calGoogleUsable = () => typeof gsyncHasBridge === 'function' && gsyncHasBridge() && allowed('googleCalendar') && !!String(gsyncCfg().email || '').trim();
  // 그룹웨어 사용자뿐 아니라 설정한 구글 계정·캘린더가 바뀌어도 앞 자료를 버린다(다른 계정 일정이 남지 않게)
  const calGoogleOwner = () => currentKey + '|' + gsyncScope(gsyncCfg());
  function calGoogleOn() { const o = calGoogleUsable() ? calGoogleOwner() : ''; if (CAL_G.owner !== o) Object.assign(CAL_G, {owner: o, on: false, m: {}, busy: null, err: ''}); return !!o && CAL_G.on; }
  // 그룹웨어 근태를 올려 둔 캘린더는 달력의 직원 근태와 겹치므로 뺀다
  function calGoogleItems(mk) {
    if (!calGoogleOn() || !CAL_G.m[mk]) return [];
    const skip = gsyncCals().filter(c => c.layer === 'attend').map(c => String(c.name || '').trim()).filter(Boolean);
    return CAL_G.m[mk].records.filter(r => !skip.includes(String(r.cal).trim())).map(r => ({date: ymd8(r.date), text: `${r.from ? r.from + ' ' : ''}${r.title}`, title: r.title, when: r.from ? `${r.from}${r.to ? ' ~ ' + r.to : ''}` : '종일', tag: `구글 · ${r.cal}`, cls: 'g'}));
  }
  function calGoogleBar(mk) {
    if (!calGoogleUsable()) return '';
    const on = calGoogleOn(), d = CAL_G.m[mk], miss = d ? d.unknownDates.length : 0;
    const note = !on ? '' : CAL_G.busy ? `<span class="muted" role="status"><span class="spin"></span> 구글 일정 ${CAL_G.busy.done}/${CAL_G.busy.total}일 읽는 중…</span>`
      : CAL_G.err ? `<span class="err" role="status">${esc(CAL_G.err)}</span><button type="button" class="btn sm" data-act="calGoogleReload">다시 읽기</button>`
        : d ? `<span class="muted" role="status">구글 일정 ${hhmm(new Date(d.at))} 읽음${miss ? ` · 읽지 못한 날 ${miss}일(${esc(gsyncDatesText(d.unknownDates.slice(0, 6)))}${miss > 6 ? ' 등' : ''})` : ''}</span><button type="button" class="btn sm ghost" data-act="calGoogleReload">다시 읽기</button>`
          : '<button type="button" class="btn sm" data-act="calGoogleReload">이 달 구글 일정 읽기</button>';
    return `<button type="button" class="btn sm ${on ? 'on' : ''}" data-act="calGoogle" aria-pressed="${on}">${ic('gcal')}구글 일정 함께 보기</button>${note}`;
  }
  async function calGoogleLoad(mk) {
    if (!calGoogleOn() || CAL_G.busy) return;
    const owner = calGoogleOwner(), same = () => calGoogleUsable() && calGoogleOwner() === owner && CAL_G.owner === owner, want = String(gsyncCfg().email || '').trim().toLowerCase(), dates = [];
    for (let d = 1, n = +calMonthEnd(mk).slice(6); d <= n; d++) dates.push(mk + String(d).padStart(2, '0'));
    CAL_G.err = ''; CAL_G.busy = {done: 0, total: dates.length}; renderMain();
    const step = m => { if (!same()) return; CAL_G.busy = {done: m.done, total: m.total || dates.length}; if (S.view === 'calendar' && m.done % 5 === 0) renderMain(); };
    const ask = (list, careful, on) => gsyncRead(list, careful, on, want).catch(() => ({ok: false, error: 'failed'}));
    const r = await ask(dates, false, step);
    if (!same()) return;
    // 늦게 떠서 못 읽은 날만 천천히 한 번 더 읽는다(다시 실패하면 '읽지 못한 날'로 남는다)
    const miss = r.ok ? dates.filter(d => !Array.isArray((r.days || {})[d])) : [];
    if (miss.length && miss.length <= 8) {
      const again = await ask(miss, true, () => {});
      if (!same()) return;
      if (again.ok && (!again.account || again.account === r.account)) for (const d of miss) if (Array.isArray((again.days || {})[d])) r.days[d] = again.days[d];
    }
    CAL_G.busy = null;
    const found = String(r.account || '').trim().toLowerCase();
    if (!r.ok) CAL_G.err = r.error === 'account' ? gsyncAcctMsg(r.account, want) : GSYNC_ERR[r.error] || GSYNC_ERR.failed;
    // 하루라도 다른 계정이 보이면 확장이 오류로 알린다. 계정 표시가 늦게 떠서 못 본 날이 섞였다고 이미 확인한 계정의 일정까지 버리지는 않는다(보기만 하는 화면).
    else if (!found) CAL_G.err = GSYNC_ERR['account-unknown'];
    else if (found !== want) CAL_G.err = gsyncAcctMsg(found, want);
    else CAL_G.m[mk] = R.gsyncNormalizeExisting({at: Date.now(), days: r.days || {}});
    if (S.view === 'calendar') renderMain();
  }

  // ---------- 일정 등록: 그룹웨어 등록 창을 열어 채운다. [등록]은 사용자가 누른다 ----------
  async function calNewEvent(d8, seed = {}) {
    const t0 = today(), iso = /^\d{8}$/.test(d8 || '') ? ymd8(d8) : t0;
    const v = await askForm({title: '그룹웨어 일정 등록', desc: '내용을 채운 그룹웨어 등록 창을 엽니다. 마지막 [등록]은 직접 누릅니다. 참여자는 초대 알림이 가므로 그 창에서 직접 넣어 주세요.', okLabel: '등록 창 열기',
      fields: [{label: '제목', value: seed.title || '', placeholder: '예) 운영회의'}, {label: '날짜', value: iso, placeholder: '2027-01-05'}, {label: '시작', value: '10:00', placeholder: '10:00'}, {label: '끝', value: '11:00', placeholder: '11:00'}, {label: '메모 (선택)', value: seed.memo || ''}]});
    if (!v) return;
    const [title, date0, start, end, memo] = v, date = typeof R.tdParseDue === 'function' ? R.tdParseDue(date0) : date0;
    const hm = x => /^([01]?\d|2[0-3]):[0-5]\d$/.test(x) ? x.padStart(5, '0') : '';
    if (!title) { toast('일정 제목을 적어 주세요.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { toast('날짜를 알아보지 못했습니다. 예) 2027-01-05'); return; }
    if (!hm(start) || !hm(end) || hm(end) <= hm(start)) { toast('시작·끝 시각을 확인해 주세요. 예) 10:00, 11:00'); return; }
    const clash = (myAppInfos(date.replace(/-/g, '')) || []).filter(x => x && x.item && !/시간외|연장|휴일근무|조기/.test(x.item)).map(x => `${x.item}${x.time ? ' ' + x.time : ''}`);
    if (clash.length) toast(`그날 내 신청이 있습니다: ${clash.slice(0, 2).join(', ')}. 시간이 겹치지 않는지 확인하세요.`);
    if (typeof fillScheduleForm !== 'function') { openUrl(GW.links.route(GW.routes.schedule), {title: '일정'}); return; }
    const r = await fillScheduleForm({date, start: hm(start), end: hm(end), title: title.slice(0, 60), memo: String(memo || '').slice(0, 200)});
    if (r && r.text) toast(r.text);
    CAL_SCHED.m[date.slice(0, 7).replace('-', '')] = undefined; // 등록한 뒤 달력으로 돌아오면 새로 읽는다
  }
