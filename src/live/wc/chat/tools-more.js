// GW 비서 · 채팅 도구(조회 확대, v0.65): 연차 현황, 근무시간, 메일 목록, 결재함 내용, 공지, 알림, 부서 참고, 내 신청 현황, 예산 과목 검색, 자료 상태·새로 고침, 브리핑, 기능 안내
// 원칙은 32번 조각과 같다. 이미 읽어 둔 자료(S.raw, S.a)를 쓰고, 읽지 못한 자료는 0건으로 단정하지 않고 "확인 불가"로 답한다.
// 메일 제목·발신자·직원 이름은 화면(text, cards)에만 쓰고 외부 AI용 `llm`에는 건수만 넣는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const chatModuleOk = k => !!(S.raw && !S.error && !S.raw.sessionExpired && S.raw.data && S.raw.data[k] && !(S.raw.status && S.raw.status[k] && (S.raw.status[k].ok === false || S.raw.status[k].error)));
  const chatMd8 = d8 => (/^\d{8}/.test(String(d8 || '')) ? chatMd(ymd8(String(d8).slice(0, 8))) : '');
  const chatSpan8 = (a, b) => chatMd8(a) + (b && b !== a ? '~' + chatMd8(b) : '');
  const chatHm4 = v => { const g = String(v || '').replace(/\D/g, ''), s = g.length >= 12 ? g.slice(8, 12) : g.slice(0, 4); return s.length === 4 && s !== '0000' ? `${s.slice(0, 2)}:${s.slice(2)}` : ''; };
  const chatMin = n => { const m = Math.max(0, Math.round(Number(n) || 0)); return `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}`; };
  const chatCut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const chatLim = (v, d, max) => Math.min(Math.max(Math.floor(Number(v)) || d, 1), max);

  chatRegisterTool({
    name: 'get_leave_status', label: '연차 현황 확인', kind: 'read',
    description: '내 연차·휴가 현황: 올해 받은 일수, 쓴 일수, 유형별 잔여, 결재 중인 일수, 앞으로 예정된 휴가, 최근 사용 내역. 다른 직원의 연차는 다루지 않는다.',
    params: {type: 'object', properties: {history: {type: 'number'}, year: {type: 'string', enum: ['this', 'last']}}},
    run: async a => {
      if (!S.raw) return chatNotReady();
      if (a.year === 'last') return chatLastLeave();
      const lv = S.raw.data && S.raw.data.leave, nav = {type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'};
      if (!chatModuleOk('leave') || !Number.isFinite(lv.remaining)) return {ok: false, text: '연차 자료를 조회하지 못해 현황을 확인할 수 없습니다. “새로 고침해줘”라고 한 뒤 다시 물어봐 주세요.', cards: [nav]};
      if (typeof R.leaveUngranted === 'function' && R.leaveUngranted(lv)) return {ok: true, text: `${lv.year ? lv.year + "년" : "올해"} 연차가 그룹웨어에 아직 부여되지 않아 잔여 연차를 알 수 없습니다. 0일이라는 뜻이 아닙니다. 부여된 뒤 다시 물어봐 주세요.`, data: {year: lv.year, granted: '', remaining: ''}, cards: [nav]};
      const b = lv.breakdown || {}, t8 = today().replace(/-/g, ''), n = chatLim(a.history, 5, 12);
      const row = u => ({title: `${chatSpan8(u.start, u.end)} ${u.kind || '휴가'}`, sub: [fmtDays(u.days), chatHm4(u.startTime) && chatHm4(u.endTime) ? `${chatHm4(u.startTime)}~${chatHm4(u.endTime)}` : ''].filter(Boolean).join(' · '), badge: u.approved ? '승인' : '결재 중', tone: u.approved ? 'ok' : 'todo'});
      const up = typeof attUpcoming === 'function' ? attUpcoming(lv) : (Array.isArray(lv.upcoming) ? lv.upcoming : []), past = (Array.isArray(lv.history) ? lv.history : []).filter(u => String(u.end || '') < t8).slice(0, n);
      const text = `${lv.year || ''}년 잔여 연차는 ${fmtDays(lv.remaining)}입니다. 받은 ${fmtDays(lv.granted)} 가운데 ${fmtDays(lv.used)}을 썼습니다${Number(b.inApproval) > 0 ? `(결재 중 ${fmtDays(b.inApproval)} 포함)` : ''}.\n${leaveTypesText(lv)}${typeof welfareText === 'function' && welfareText(lv) ? `\n연차와 별도: ${welfareText(lv)}` : ''}\n${lv.history === null ? '예정된 휴가와 사용 내역은 조회하지 못해 확인할 수 없습니다.' : up.length ? `앞으로 예정된 휴가는 ${up.length}건입니다.` : '앞으로 예정된 휴가 신청은 없습니다.'}`;
      return {ok: true, text, data: {year: lv.year, remaining: fmtDays(lv.remaining), granted: fmtDays(lv.granted), used: fmtDays(lv.used), in_approval: fmtDays(b.inApproval || 0), upcoming: lv.history === null ? null : up.length, used_count: lv.history === null ? null : lv.usedCount || 0},
        cards: [{type: 'kpi', items: [{label: '잔여 연차', value: fmtDays(lv.remaining), tone: 'todo'}, {label: '받은 연차', value: fmtDays(lv.granted), tone: 'info'}, {label: '사용 연차', value: fmtDays(lv.used), tone: 'info'}]},
          ...(up.length ? [{type: 'list', title: '예정된 휴가', items: up.slice(0, 8).map(row), more: Math.max(0, up.length - 8)}] : []),
          ...(past.length ? [{type: 'list', title: `최근 사용 ${past.length}건`, items: past.map(row), more: Math.max(0, (lv.usedCount || past.length) - past.length)}] : []), nav]};
    },
  });

  /** 이번 주(월~오늘) 답: 확정(승인)되고 인정 시간이 있는 날만 더하고, 빠진 날은 이유별 일수를 밝힌다. 월 집계로 대신하지 않는다. 확정이 늦어 빠진 날이 있으면 근태 화면의 주차별 근무시간과 같은 계산을 확정 전 값이라고 밝히고 함께 말한다. */
  async function chatWeekHours(at, nav, last) {
    const no = why => ({ok: false, text: (last ? '지난주' : '이번 주') + ' 합계는 계산할 수 없습니다. ' + why, cards: [nav]});
    if (!at || !chatModuleOk('attendance')) return no('근태 자료를 조회하지 못했습니다.');
    const bad = !!at.daysError || !Array.isArray(at.days), days = bad ? [] : at.days;
    const t0 = today(), mon0 = chatAddDays(t0, -((new Date(t0 + 'T00:00:00Z').getUTCDay() + 6) % 7)), mon = last ? chatAddDays(mon0, -7) : mon0, t = last ? chatAddDays(mon0, -1) : t0;
    const mm = s => (/^\d{4}$/.test(s || '') ? +s.slice(0, 2) * 60 + +s.slice(2) : null);
    let sum = 0, n = 0, pend = 0, none = 0, before = 0, stay = 0, both = 0;
    const lines = [];
    for (let iso = mon; iso <= t; iso = chatAddDays(iso, 1)) {
      const d = days.find(x => x && x.date === iso.replace(/-/g, '')), weekend = new Date(iso + 'T00:00:00Z').getUTCDay() % 6 === 0;
      if (!d) { if (!weekend) { if (iso.slice(0, 7) !== t0.slice(0, 7)) before++; else none++; } continue; }
      const off = d.holiday || /휴일/.test(d.result || ''), has = Number.isFinite(d.recognizedMin);
      if (String(d.status || '') === '승인' && has) { sum += d.recognizedMin; if (!off || d.recognizedMin > 0) n++; }
      else if (!off || d.recognizedMin > 0) { if (String(d.status || '') === '승인') none++; else pend++; }
      const c = mm(d.come), l = mm(d.leave), s = c != null && l != null && l > c ? l - c : 0;
      if (s) { stay += s; both++; }
      if (c != null || l != null || d.item) lines.push(`• ${chatMd(iso)} ${chatHm4(d.come) || '–'}~${chatHm4(d.leave) || '–'}${has ? ` · 인정 ${chatMin(d.recognizedMin)}${String(d.status || '') === '승인' ? '' : '(미확정)'}` : ''}${d.item ? ' · ' + d.item : ''}`);
    }
    const out = [pend && `미확정 ${pend}일`, none && `인정 시간 없음 ${none}일`, before && `지난달이라 조회되지 않은 ${before}일`].filter(Boolean).join(', ');
    const span = `${last ? '지난주' : '이번 주'}(${chatMd(mon)}~${chatMd(t)})`, now = !last && typeof attTodayText === 'function' ? attTodayText() : '';
    const est = typeof workHoursWeek === 'function' ? await workHoursWeek(mon, last, !!n && !(pend || none || before)).catch(() => null) : null, has = !!est && !est.none, more1 = pend || none || before || (has && est.miss); // miss: 평일이 모두 확정돼도 기록이 아직 없는 주말 신청이 있다
    const calc = has ? `${chatMd(mon)}~${chatMd(est.end)} 근무시간은 ${est.total}시간${est.ot ? `(초과근무 ${est.ot}시간 포함)` : ''}입니다. 근태 화면의 주차별 근무시간과 같은 계산(신청서와 지문 기준)이며 확정 전 값입니다${est.unsure ? `. 지문을 확인하지 못한 ${est.unsure}일은 신청대로 넣었습니다` : ''}${est.noHol ? '. 재단 휴일 목록을 조회하지 못해 재단 휴일이 근무일로 들어갔을 수 있습니다' : ''}.` : '';
    if (bad) return calc ? {ok: true, text: `${last ? '지난주' : '이번 주'} ${calc} 날짜별 확정 기록은 조회하지 못했습니다.`, data: {week_recognized: '', week_estimated: `${est.total}시간(확정 전)`}, cards: [nav]} : no('날짜별 근태 기록을 조회하지 못했습니다.');
    const idle = est && est.none ? `${span}에는 아직 마친 근무일이 없어 합계가 없습니다.` : '';
    const head = !n && calc ? `${last ? '지난주' : '이번 주'} ${calc} 인정 시간이 확정된 날은 아직 없습니다${out ? `(${out})` : ''}.` : !n && idle ? idle : n ? `${span} 인정 근무시간 합계는 ${chatMin(sum)}입니다(확정된 ${n}일).${out ? ` 합계에서 빠진 날: ${out}.` : ''}` : `${last ? '지난주' : '이번 주'} 합계는 계산할 수 없습니다. ${span}에 확정되고 인정 시간이 있는 날이 없습니다${out ? `(${out})` : ''}.`;
    const more = [n && more1 && calc && `확정 전까지 넣으면 ${calc}`, both ? `출근·퇴근 기록이 모두 있는 ${both}일의 머문 시간은 ${chatMin(stay)}입니다(점심시간 포함).` : '출근·퇴근 지문이 함께 남은 날이 없어 머문 시간은 계산하지 않았습니다.', now && `오늘: ${now}`].filter(Boolean);
    return {ok: n > 0 || !!calc || !!idle, text: [head, ...more, ...lines].join('\n'), data: {week_recognized: n ? chatMin(sum) : '', week_estimated: has ? `${est.total}시간(확정 전)` : '', counted_days: n, pending_days: pend, no_record_days: none + before}, cards: [nav]};
  }

  chatRegisterTool({
    name: 'get_work_hours', label: '근무시간 확인', kind: 'read',
    description: '오늘 내 출근·퇴근 지문 시각과 이번 달 인정 근무시간(기본·시간외·야간)을 알려준다. week=true면 이번 주(월~오늘) 합계, last=true를 함께 주면 지난주 합계. 다른 직원의 기록은 다루지 않는다.',
    params: {type: 'object', properties: {}},
    run: async a => {
      if (!S.raw) return chatNotReady();
      const at = S.raw.data && S.raw.data.attendance, nav = {type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'};
      if (a.week || a.last) return chatWeekHours(at, nav, !!a.last);
      if (!chatModuleOk('attendance')) return {ok: false, text: '근태 자료를 조회하지 못해 근무시간을 확인할 수 없습니다.', cards: [nav]};
      const td = at.today || {}, mo = at.month || {}, bits = [];
      if (td.error) bits.push('오늘 출퇴근 기록은 조회하지 못했습니다.');
      else bits.push(`오늘 출근 ${chatHm4(td.come) || '기록 없음'}, 퇴근 ${chatHm4(td.leave) || '기록 없음'}입니다.`);
      const monthOk = !mo.error && mo.recognizedMin !== null && mo.recognizedMin !== undefined;
      const mLabel = /^\d{6}/.test(String(mo.from || '')) ? `${Number(String(mo.from).slice(4, 6))}월` : '이번 달';
      // 그룹웨어 월 집계는 확정('승인')된 날만 더한다. 미확정 일수와 승인된 시간외 신청 시간을 함께 보여 준다(v0.87.0).
      const pend = R.cuWorkPending(Array.isArray(at.days) ? at.days : [], {until: R.kstNow(new Date()).date.replace(/-/g, '')});
      const ot = at.overtime, otSum = ot && !ot.appsError && Array.isArray(ot.apps) ? R.cuOvertimeSum(ot.apps, {me: ot.me, month: String(mo.from || '').slice(0, 6)}) : null;
      // 그룹웨어 월 집계는 응답하지 않는 때가 있다(2026-12 현재 404). 그때는 근태 화면의 주차별 근무시간과 같은 값을 말한다.
      const whd = typeof workHoursToDate === 'function' ? workHoursToDate() : null;
      bits.push(monthOk ? `${mLabel} 그룹웨어 근무시간 집계는 ${chatMin(mo.recognizedMin)}입니다(기본 ${chatMin(mo.basicMin)}, 시간외 ${chatMin(mo.overtimeMin)}, 야간 ${chatMin(mo.nightMin)}).` : whd ? `${mLabel} 근무시간은 ${whd.upTo || '오늘'}까지 ${whd.total}시간입니다(근태 화면의 주차별 근무시간과 같은 계산: 신청서와 지문 기준). 그룹웨어의 확정 집계는 조회하지 못했습니다.` : `${mLabel} 근무시간 집계는 조회하지 못했습니다.`);
      if (monthOk && pend.pending) bits.push(`다만 지금까지 근무일 ${pend.workdays}일 중 ${pend.pending}일은 아직 집계가 확정되지 않아(대기·이상근태 등) 이 값에 빠져 있습니다. 실제 근무시간보다 적게 보일 수 있습니다.`);
      // v1.61: 주차별 근무시간 표와 같은 인정 시간(신청 시간 안에서 지문만큼)을 먼저 말하고 신청 시간을 함께 적는다. 계산하지 못했으면 그렇다고 밝힌다.
      if (whd) bits.push(`이번 달 초과근무는 ${whd.upTo || '오늘'}까지 ${whd.ot}시간입니다(주차별 근무시간 기준: 신청 시간 안에서 지문만큼 인정${whd.unsure ? `, 지문이 빠진 ${whd.unsure}일은 신청대로 임시 포함` : ''}).`);
      if (otSum) bits.push(otSum.count ? `승인된 시간외 신청은 ${otSum.count}건, 신청 시간 합계 ${chatMin(otSum.minutes)}입니다${otSum.pending ? `(결재 중 ${otSum.pending}건 별도)` : ''}.${whd ? '' : ' 지문 반영 시간은 아직 계산하지 못했습니다.'}` : `이번 달 승인된 시간외 신청은 없습니다${otSum.pending ? `(결재 중 ${otSum.pending}건)` : ''}.`);
      bits.push('기록 없음은 지문 기록이 조회되지 않았다는 뜻이며 근태 이상 판정이 아닙니다.');
      const llm = `${mLabel} 근무시간 ${monthOk ? `확정 집계 ${chatMin(mo.recognizedMin)}` : whd ? `${whd.upTo || '오늘'}까지 ${whd.total}시간(신청서·지문 계산, 그룹웨어 확정 집계는 확인 불가)` : '확정 집계 확인 불가'}${monthOk && pend.pending ? ` (미확정 ${pend.pending}일)` : ''}${whd ? `, 초과근무(지문 반영) ${whd.ot}시간` : ''}${otSum ? `, 승인된 시간외 신청 ${otSum.count}건(${chatMin(otSum.minutes)})` : ''}.`;
      return {ok: true, text: bits.join('\n'), llm, data: {month_recognized: monthOk ? chatMin(mo.recognizedMin) : '', month_overtime: monthOk ? chatMin(mo.overtimeMin) : '', pending_days: pend.pending, overtime_applied: otSum ? chatMin(otSum.minutes) : '', overtime_recognized: whd ? `${whd.ot}시간` : '', today_recorded: !!(chatHm4(td.come) || chatHm4(td.leave))},
        cards: [...(!monthOk && whd ? [{type: 'kpi', items: [{label: `${mLabel} 근무시간(${whd.upTo || '오늘'}까지)`, value: `${whd.total}시간`, tone: 'info'}, {label: '초과근무(지문 반영)', value: `${whd.ot}시간`, tone: whd.ot ? 'todo' : 'info'}]}] : []), ...(monthOk ? [{type: 'kpi', items: [{label: `${mLabel} 집계(확정분)`, value: chatMin(mo.recognizedMin), tone: 'info'}, ...(whd ? [{label: '초과근무(지문 반영)', value: `${whd.ot}시간`, tone: whd.ot ? 'todo' : 'info'}] : []), ...(otSum ? [{label: '시간외 신청(승인)', value: chatMin(otSum.minutes), tone: otSum.minutes ? 'todo' : 'info'}] : [{label: '시간외', value: chatMin(mo.overtimeMin), tone: Number(mo.overtimeMin) ? 'todo' : 'info'}]), ...(pend.pending ? [{label: '집계 미확정', value: `${pend.pending}일`, tone: 'todo'}] : []), {label: '오늘 출근', value: td.error ? '확인 불가' : chatHm4(td.come) || '기록 없음', tone: 'info'}, {label: '오늘 퇴근', value: td.error ? '확인 불가' : chatHm4(td.leave) || '기록 없음', tone: 'info'}]}] : []), nav]};
    },
  });

  chatRegisterTool({
    name: 'list_mail', label: '메일 목록 확인', kind: 'read',
    description: '받은 메일 목록(제목·보낸 사람·받은 시각). filter: unread(미확인) | today(오늘 받은) | attach(첨부 있음) | recent(최근). from으로 보낸 사람 이름을 좁힐 수 있다. 본문은 보여주지 않는다.',
    params: {type: 'object', properties: {filter: {type: 'string', enum: ['unread', 'today', 'attach', 'recent']}, from: {type: 'string'}, date: {type: 'string', description: 'YYYY-MM-DD, 그날 받은 메일만'}, important: {type: 'boolean', description: '요청·회신 요구·할 일로 잡힌·미확인 메일만(광고성 제외)'}, limit: {type: 'number'}}},
    run: async a => {
      if (!S.raw) return chatNotReady();
      const md = S.raw.data && S.raw.data.mail, nav = {type: 'nav', label: '메일 화면 열기', view: 'mail'};
      if (!chatModuleOk('mail') || !md?.inbox || !Array.isArray(md.inbox.records)) return {ok: false, text: '메일 자료를 조회하지 못해 목록을 확인할 수 없습니다.', cards: [nav]};
      const filter = ['unread', 'today', 'attach', 'recent'].includes(a.filter) ? a.filter : 'recent', lim = chatLim(a.limit, 8, 15), t = today();
      const snapshot = mailSnapshot();
      if (filter !== 'recent' && snapshot.unread == null) return {ok: false, text: '메일함 일부를 확인할 수 없습니다. 새로 고침 후 다시 확인하세요.', cards: [nav]};
      let list = snapshot.rows;
      if (filter === 'unread') list = list.filter(m => !m.seen);
      else if (filter === 'today') list = list.filter(m => String(m.date || '').startsWith(t));
      else if (filter === 'attach') list = list.filter(m => m.attach);
      else list = list.filter(m => m.box === 'INBOX');
      const who = String(a.from || '').replace(/\s+/g, ''), acts = new Map(((S.a && S.a.actions) || []).filter(x => x.ref && x.ref.uid).map(x => [String(x.ref.uid), x.key]));
      // v0.98.0: 특정 날 받은 메일, 챙길 만한 메일
      const dd = /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : '', all0 = dd ? list.filter(m => String(m.date || '').startsWith(dd)).length : 0;
      if (dd) list = list.filter(m => String(m.date || '').startsWith(dd));
      if (a.important) list = list.filter(m => !R.isNoiseMail(m) && (acts.has(String(m.uid)) || !m.seen || /요청|협조|제출|회신|긴급|마감|기한|검토|조사|확인\s*바랍/.test(m.subject || '')));
      if (who) list = list.filter(m => String(m.from || '').replace(/\s+/g, '').includes(who) || String(m.fromEmail || '').includes(who));
      const qk = String(a.query || '').split(/\s+/).filter(x => x.length >= 2); if (qk.length) list = list.filter(m => qk.every(k => String(m.subject || '').replace(/\s+/g, '').includes(k.replace(/\s+/g, ''))));
      list.sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));
      const label = (dd ? `${chatMd(dd)}에 받은 ` : '') + (a.important ? '주요 메일' : {unread: '미확인 메일', today: '오늘 받은 메일', attach: '첨부가 있는 메일', recent: dd ? '메일' : '최근 받은 메일'}[filter]);
      const scope = `받은편지함 최근 ${md.inbox.fetched}통${filter === 'unread' ? '과 다른 편지함의 미확인 메일' : ''} 안에서 확인했습니다.${filter === 'unread' && Number.isFinite(Number(md.inbox.unseen)) ? ` 받은편지함 전체의 미확인은 ${md.inbox.unseen}통으로 집계됩니다.` : ''}`;
      if (a.important) list.sort((x, y) => (acts.has(String(y.uid)) - acts.has(String(x.uid))) || (!y.seen - !x.seen));
      const why = a.important ? `\n${dd ? `그날 받은 ${all0}통 가운데 ` : ''}요청·회신 요구 제목이거나, 할 일로 잡혔거나, 미확인 메일입니다(광고성 제외).` : '';
      if (a.when && list.length) { list.sort((x, y) => String(y.date || '').localeCompare(String(x.date || ''))); const m = list[0]; return {ok: true, text: `“${chatCut(m.subject, 50)}” 메일은 ${chatMd(String(m.date).slice(0, 10))} ${String(m.date).slice(11, 16)}에 받았습니다(보낸 사람 ${String(m.from || '').replace(/["']/g, '')}).${list.length > 1 ? ` 제목이 비슷한 메일이 ${list.length - 1}통 더 있습니다.` : ''}`, data: {count: list.length, items: list.slice(0, 5).map(x => ({itemId: acts.get(String(x.uid)) || '', title: x.subject || '', uid: x.uid, type: 'mail'}))}, cards: [nav]}; }
      if (!list.length) return {ok: true, text: `${qk.length ? `제목에 “${qk.join(' ')}”이 들어간 ` : ''}${who ? `“${who}” ` : ''}${label}이 없습니다.${dd && a.important ? ` 그날 받은 메일은 ${all0}통입니다.` : ''}\n${scope}`, llm: `${label} 0건. ${scope}`, data: {count: 0, filter}, cards: [nav]};
      const items = list.slice(0, lim).map(m => ({title: m.subject || '(제목 없음)', sub: [m.from, m.shortDate || String(m.date || '').slice(5, 16), m.attach ? '첨부' : '', m.box && m.box !== 'INBOX' ? m.box : ''].filter(Boolean).join(' · '), badge: m.seen ? (R.isNoiseMail(m) ? '광고성' : '') : '미확인', tone: m.seen ? 'info' : 'todo', ...(acts.has(String(m.uid)) ? {act: {act: 'chatOpenItem', v: acts.get(String(m.uid))}} : m.uid ? {act: {act: 'chatOpenMailPane', v: `${m.box || 'INBOX'}|${m.uid}|`}} : {})}));
      // 목록의 읽음 상태가 오래되었을 수 있으므로 명시적으로 확인하되, 과한 경고 없이 담백하게 표시한다.
      const fmtSz = n => { const b = Number(n) || 0; return b >= 1048576 ? (b / 1048576).toFixed(1) + 'MB' : b >= 1024 ? Math.round(b / 1024) + 'KB' : b ? b + 'B' : ''; };
      const previews = list.slice(0, Math.min(lim, 3)).filter(m => m.uid).map(m => {
        const uid = String(m.uid), box = String(m.box || 'INBOX'), subject = String(m.subject || '(제목 없음)'), from = String(m.from || ''), received = m.shortDate || String(m.date || '').slice(5, 16);
        const unread = m.seen !== true, cached = !!(S.mailDet && S.mailDet[uid] && !S.mailDet[uid].error);
        return {
          type: 'confirm', variant: 'mail', risk: 'low',
          title: subject,
          meta: [from, received, m.attach ? '첨부' : ''].filter(Boolean).join(' · '),
          badge: cached ? '열람됨' : unread ? '미확인' : '확인',
          badgeTone: cached ? 'ok' : unread ? 'todo' : 'info',
          warn: unread ? '열면 읽음 처리 · 외부 AI 미전송' : '열람 시 읽음 상태 갱신 · 외부 AI 미전송',
          confirmLabel: cached ? '다시 보기' : '본문 보기', cancelLabel: '닫기',
          onConfirm: async () => {
            try {
              const r = await GW.mailDetail({uid, seen: false, allowMarkRead: true});
              if (r && !r.error) mailDetRemember(uid, r);
              const body = String((r && r.text) || '').trim();
              if (typeof cuSetFocus === 'function') cuSetFocus({key: acts.get(uid) || '', title: (r && r.subject) || subject, ref: {box, uid}});
              if (m && typeof m === 'object') m.seen = true;
              const files = [...(Array.isArray(r && r.files) ? r.files : []).map((f, i) => ({name: String(f.name || ''), size: fmtSz(f.size), big: false, idx: i})), ...(Array.isArray(r && r.bigFiles) ? r.bigFiles : []).map(f => ({name: String(f.name || ''), size: String(f.size || ''), big: true, href: typeof paneUrlSafe === 'function' ? paneUrlSafe(f.href) : '' /* 처리 창·메일 첨부와 같은 주소 기준(work/detail-pane.js) */}))].filter(f => f.name);
              const highlights = body && typeof R.mailHighlights === 'function' ? R.mailHighlights(body).slice(0, 3) : [];
              const deadlines = body && typeof R.extractAllDeadlines === 'function' ? R.extractAllDeadlines(body, new Date()).slice(0, 3).map(d => ({date: d.date, dday: d.dday})) : [];
              const amounts = body && typeof R.cuAmounts === 'function' ? R.cuAmounts(body).slice(0, 2).map(a => ({won: a.won, label: a.label || ''})) : [];
              const replyNeed = body && typeof R.cuReplyNeed === 'function' ? R.cuReplyNeed({subject: (r && r.subject) || subject, text: body}) : null;
              if (!body && !files.length) return {ok: true, text: '표시할 텍스트 본문이 없습니다. 원문 창에서 확인해 주세요.'};
              return {
                ok: true,
                text: '본문 열람 완료 (읽음 처리됨)',
                cards: [{
                  type: 'mailBody', sensitive: true, cid: 'mail:' + uid,
                  uid, box, itemKey: acts.get(uid) || '', hasAccount: !!(r && r.account),
                  subject: (r && r.subject) || subject,
                  from: (r && r.from) || from,
                  to: String((r && r.to) || ''),
                  cc: String((r && r.cc) || ''),
                  date: String((r && r.date) || received),
                  text: body || '(텍스트 본문 없음 — 첨부 또는 HTML 원문 메일)',
                  files, bigUntil: String((r && r.bigUntil) || ''),
                  highlights, deadlines, amounts,
                  replyNeed: replyNeed ? {need: replyNeed.need, reason: replyNeed.reason} : null,
                }],
              };
            } catch { return {ok: false, text: '메일 본문을 불러오지 못했습니다. 메일 화면에서 직접 확인해 주세요.'}; }
          },
        };
      });

      return {ok: true, text: `${who ? `“${who}” ` : ''}${label}은 ${list.length}통입니다.${list.length > lim ? ` 최근 ${lim}통만 보여 드립니다.` : ''}${why}\n${scope}`, llm: `${label} ${list.length}통. ${scope}`,
        data: {count: list.length, filter, items: list.slice(0, lim).map(m => ({itemId: acts.get(String(m.uid)) || '', title: m.subject || '', uid: m.uid, type: 'mail'}))},
        cards: [{type: 'list', title: label, items, more: Math.max(0, list.length - lim)}, ...previews, nav]};
    },
  });

  const CHAT_AP_LABEL = {pending: '내가 결재할 문서', myReceipt: '내 접수 대기', deptWaiting: '부서 접수 대기', distWaiting: '배부 대기', sendWaiting: '발송 대기', submitted: '내 상신문서', viewing: '열람문서'};
  chatRegisterTool({
    name: 'list_approvals', label: '결재함 확인', kind: 'read',
    description: '결재·문서유통 목록의 내용을 대화로 보여준다. queue: pending(내가 결재할 문서) | myReceipt(내가 담당자로 지정된 접수) | deptWaiting(부서 접수 대기) | distWaiting(배부 대기) | sendWaiting(발송 대기) | submitted(내가 상신한 문서와 진행 상태) | viewing(열람문서) | all(전체 건수). 결재·접수·배부는 하지 않는다.',
    params: {type: 'object', properties: {queue: {type: 'string', enum: ['pending', 'myReceipt', 'deptWaiting', 'distWaiting', 'sendWaiting', 'submitted', 'viewing', 'all']}, status: {type: 'string', description: '상태 낱말로 좁히기(예: 반려)'}, limit: {type: 'number'}}},
    run: async (a, ctx) => {
      if (!S.a || !S.raw) return chatNotReady();
      const lists = (S.a.approval && S.a.approval.lists) || {};
      if (!chatModuleOk('approval')) return {ok: false, text: '결재 자료를 조회하지 못해 결재함을 확인할 수 없습니다.', cards: [{type: 'nav', label: '결재·문서유통 화면 열기', view: 'approval'}]};
      const queue = a.queue === 'all' || CHAT_AP_LABEL[a.queue] ? a.queue : 'pending', lim = chatLim(a.limit, 8, 15);
      const cnt = k => { const l = lists[k]; return !l || l.error ? null : (Number.isFinite(Number(l.total)) ? Number(l.total) : (l.docs || []).length); };
      const inProg = Array.isArray(S.a.approval.inProgress) ? S.a.approval.inProgress : [];
      if (queue === 'all') {
        const keys = Object.keys(CHAT_AP_LABEL), failed = keys.filter(k => cnt(k) === null);
        const text = `내가 결재할 문서 ${cnt('pending') ?? '확인 불가'}건, 내가 올려 결재 진행 중인 문서 ${lists.submitted && !lists.submitted.error ? '조회분 ' + inProg.length : '확인 불가'}건입니다.\n내 앞으로 온 접수 ${cnt('myReceipt') ?? '확인 불가'}건입니다.\n부서 전체 기준으로 접수 대기 ${cnt('deptWaiting') ?? '확인 불가'}건, 배부 대기 ${cnt('distWaiting') ?? '확인 불가'}건, 발송 대기 ${cnt('sendWaiting') ?? '확인 불가'}건입니다.${failed.length ? `\n확인 제한: ${failed.map(k => CHAT_AP_LABEL[k]).join(', ')} 목록을 조회하지 못했습니다.` : ''}`;
        return {ok: true, text, data: Object.fromEntries(keys.map(k => [k, cnt(k)])), cards: [{type: 'kpi', items: [{label: '내가 결재할 문서', value: cnt('pending') ?? '–', tone: cnt('pending') ? 'urgent' : 'ok'}, {label: '내 상신 진행 중', value: lists.submitted && !lists.submitted.error ? inProg.length : '–', tone: 'info'}, {label: '부서 접수 대기', value: cnt('deptWaiting') ?? '–', tone: 'info'}, {label: '배부 대기', value: cnt('distWaiting') ?? '–', tone: 'info'}]}, {type: 'nav', label: '결재·문서유통 화면 열기', view: 'approval'}]};
      }
      const l = lists[queue], label = CHAT_AP_LABEL[queue], nav = {type: 'nav', label: `${label} 목록 화면 열기`, view: 'approval', v: queue};
      if (!l || l.error) return {ok: false, text: `${label} 목록을 조회하지 못했습니다. 0건이라는 뜻이 아니니 결재 화면에서 확인해 주세요.`, cards: [nav]};
      const read = (l.docs || []).length, recvN = queue === 'submitted' ? (l.docs || []).filter(d => d.form === '접수문서').length : 0; // 상신문서함에는 내가 접수한 문서도 함께 온다
      let docs = recvN ? l.docs.filter(d => d.form !== '접수문서') : l.docs || [], head;
      const total = cnt(queue), partial = total > read ? ` 최근 ${read}건만 읽었습니다.` : '';
      if (queue === 'submitted') {
        const stalled = R.stalledSubmitted(inProg, new Date());
        head = `조회된 내가 상신한 문서 가운데 결재가 진행 중인 것은 ${inProg.length}건입니다${stalled.length ? `(이 중 ${stalled.length}건은 이틀 넘게 멈춰 있습니다)` : ''}. 조회 기간의 상신문서는 ${recvN ? '내가 접수한 문서를 포함해 ' : ''}모두 ${total}건입니다.${partial}`;
        const ids = new Set(inProg.map(d => d.docId)); docs = [...inProg, ...docs.filter(d => !ids.has(d.docId))];
        if (a.status) { const n0 = docs.length, w = String(a.status).slice(0, 10); docs = docs.filter(d => String(d.status || '').includes(w)); const rc = /반려|회수/.test(w) && (S.a.approval.counts || []).find(c => c.name === '반려/회수문서'); head = `내가 상신한 문서 최근 ${n0}건 가운데 ${w} 상태는 ${docs.length ? docs.length + '건입니다.' : '없습니다.'}${rc ? (+(rc.total ?? rc.count) ? ` 그룹웨어 반려/회수 문서함에는 ${rc.total ?? rc.count}건이 있습니다.` : ' 그룹웨어 반려/회수 문서함도 비어 있습니다.') : total > read ? ` 그 이전 ${total - read}건은 읽지 않았습니다.` : ''}`; }
      } else if (queue === 'pending') head = total ? `내가 결재할 문서는 ${total}건입니다.${partial}` : `내가 결재할 문서는 없습니다. 내가 올려 결재를 기다리는 문서는 ${lists.submitted && !lists.submitted.error ? inProg.length + '건' : '확인 불가'}입니다.`;
      else if (queue === 'viewing') { const un = docs.filter(d => d.unread).length; head = `열람문서는 ${total}건이고, 읽은 범위에서 미확인 건은 ${un}건입니다.${partial}`; docs = [...docs.filter(d => d.unread), ...docs.filter(d => !d.unread)]; }
      else head = `${label}는 부서 전체 기준 ${total}건입니다.${partial}`;
      let scope = l.from && l.to ? `\n조회 기간: ${ymd8(String(l.from))} ~ ${ymd8(String(l.to))}` : '';
      // v1.11.0: "이번 주 내가 올린 문서", "접수 대기 중 급한 거"처럼 물은 범위에 맞춰 답한다(전체 목록부터 늘어놓지 않음).
      { const ut = String((ctx && ctx.userText) || ''), td = R.kstNow(new Date()).date, d8 = d => String(d.date || '').replace(/\D/g, '').slice(0, 8);
        const explicit = /(이번|금|지난|저번)\s*주|(이번|지난|저번)\s*달|\d{1,2}\s*월|오늘|어제/.test(ut);
        if (explicit && typeof R.cuPeriod === 'function') {
          const t8 = td.replace(/-/g, ''), y8 = new Date(Date.parse(td + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10).replace(/-/g, '');
          const p = /오늘/.test(ut) ? {from: t8, to: t8, label: '오늘'} : /어제/.test(ut) ? {from: y8, to: y8, label: '어제'} : R.cuPeriod(ut, td);
          docs = docs.filter(d => d8(d) && d8(d) >= p.from && d8(d) <= p.to);
          const prog = docs.filter(d => inProg.some(x => x.docId === d.docId)).length;
          head = `${p.label} ${queue === 'submitted' ? '내가 상신한 문서' : label}는 ${docs.length}건입니다${queue === 'submitted' && docs.length ? (prog ? `(결재 진행 중 ${prog}건)` : docs.every(d => /완료|종결/.test(d.status || '')) ? '(모두 결재 완료)' : '(결재 진행 중인 건은 없음)') : ''}.${total > read ? ` 최근 ${read}건 범위에서 찾았습니다.` : ''}`;
          scope = `\n기간: ${ymd8(p.from)} ~ ${ymd8(p.to)}`;
        }
        if (/급한|급해|긴급|시급|마감|기한/.test(ut) && queue !== 'submitted') {
          const now = new Date(), urgentOf = d => { const t = String(d.title || ''); if (/긴급|시급|즉시|오늘\s*까지/.test(t)) return '긴급 표시'; const dl = R.extractDeadline(t, now); if (dl) { const dd = R.dday(dl); if (dd != null && dd <= 3) return dd < 0 ? '기한 경과 ' + dl.slice(5) : '기한 ' + dl.slice(5); } return ''; };
          const hot = docs.map(d => ({d, why: urgentOf(d)})).filter(x => x.why);
          head = (hot.length ? `${label} ${total}건 가운데 제목에 긴급 표시나 3일 안 기한이 있는 것은 ${hot.length}건입니다: ${hot.slice(0, 5).map(x => `${chatCut(x.d.title, 30)}(${x.why})`).join(', ')}.` : `${label} ${total}건 가운데 제목에 긴급 표시나 3일 안 기한이 적힌 문서는 없습니다.`) + ' 본문의 기한은 문서를 열어야 알 수 있습니다.' + partial;
          docs = [...hot.map(x => x.d), ...docs.filter(d => !hot.some(x => x.d === d))];
        } }
      if (!docs.length) return {ok: true, text: head + scope, data: {queue, count: total, items: []}, cards: [nav]};
      const items = docs.slice(0, lim).map(d => ({title: d.title || '(제목 없음)', sub: [d.sender || d.drafterDept || d.drafter, d.docNo, String(d.date || '').slice(0, 10)].filter(Boolean).join(' · '), badge: chatCut(d.status, 14), tone: /반려/.test(d.status || '') ? 'urgent' : inProg.some(p => p.docId === d.docId) ? 'todo' : 'info', ...(d.url ? {act: {act: 'chatOpenUrl', v: d.url}} : {})}));
      return {ok: true, text: head + scope, llm: head, data: {queue, count: total, shown: items.length, items: docs.slice(0, lim).map(d => ({itemId: '', title: d.title || '', url: d.url || '', type: 'doc'}))}, cards: [{type: 'list', title: label, items, more: Math.max(0, total - items.length)}, nav]};
    },
  });

  chatRegisterTool({
    name: 'list_notices', label: '공지 확인', kind: 'read',
    description: '공지사항 게시판의 최근 글(다른 게시판은 list_board_posts) 또는 미확인 게시글 제목을 보여준다. unread=true면 미확인 글만.',
    params: {type: 'object', properties: {unread: {type: 'boolean'}, limit: {type: 'number'}}},
    run: async a => {
      if (!S.a || !S.raw) return chatNotReady();
      const nt = S.a.notice || {}, raw = S.raw.data && S.raw.data.notice, nav = {type: 'nav', label: '할 일 목록에서 공지 보기', view: 'today'};
      if (!chatModuleOk('notice')) return {ok: false, text: '공지 자료를 조회하지 못해 확인할 수 없습니다.', cards: [nav]};
      const lim = chatLim(a.limit, 8, 12), unreadList = Array.isArray(nt.unread) ? nt.unread : [];
      const list = a.unread === true ? unreadList : (Array.isArray(nt.recent) ? nt.recent : []);
      const unreadN = Number.isFinite(Number(raw.unread)) ? Number(raw.unread) : unreadList.length;
      const head = a.unread === true ? `미확인 공지는 ${unreadN}건입니다.${unreadN > list.length ? ` 최근 ${raw.fetched}건 안에서는 ${list.length}건이 보입니다.` : ''}` : `최근 공지 ${list.length}건입니다. 미확인 공지는 ${unreadN}건입니다.`;
      if (!list.length) return {ok: true, text: head, data: {count: 0, unread: unreadN}, cards: []};
      return {ok: true, text: head + '\n제목을 누르거나 “2번 열어줘”라고 하면 원문을 엽니다(열면 확인 처리됩니다).', llm: head, data: {count: list.length, unread: unreadN, items: list.slice(0, lim).map(x => ({itemId: '', title: x.title || '', url: x.url || '', type: 'board'}))},
        cards: [{type: 'list', title: a.unread === true ? '미확인 공지' : '최근 공지', items: list.slice(0, lim).map((x, i) => ({title: `${i + 1}. ${x.title || '(제목 없음)'}`, sub: [x.writer, x.dept, String(x.date || '').slice(0, 10), x.files ? `첨부 ${x.files}` : ''].filter(Boolean).join(' · '), badge: x.read ? (x.top ? '상단 고정' : '') : '미확인', tone: x.read ? 'info' : 'todo', ...(x.url ? {act: {act: 'chatOpenUrl', v: x.url}} : {})})), more: Math.max(0, list.length - lim)}]};
    },
  });

  chatRegisterTool({
    name: 'list_alerts', label: '알림 확인', kind: 'read',
    description: '그룹웨어 알림(결재·게시판·메일 등 종 모양 알림)의 최근 내역. unread=true면 미확인 알림만.',
    params: {type: 'object', properties: {unread: {type: 'boolean'}, limit: {type: 'number'}}},
    run: async a => {
      if (!S.a || !S.raw) return chatNotReady();
      if (!chatModuleOk('alerts')) return {ok: false, text: '알림 자료를 조회하지 못해 확인할 수 없습니다.'};
      const all = Array.isArray(S.a.alerts) ? S.a.alerts : [], un = all.filter(x => !x.read), lim = chatLim(a.limit, 8, 15);
      const list = a.unread === true ? un : [...un, ...all.filter(x => x.read)];
      const tm = s => { const g = String(s || '').replace(/\D/g, ''); return g.length >= 12 ? `${Number(g.slice(4, 6))}/${Number(g.slice(6, 8))} ${g.slice(8, 10)}:${g.slice(10, 12)}` : ''; };
      const head = `최근 알림 ${all.length}건 가운데 미확인 건은 ${un.length}건입니다.`;
      if (!list.length) return {ok: true, text: head, data: {count: all.length, unread: un.length}};
      return {ok: true, text: head, data: {count: all.length, unread: un.length}, cards: [{type: 'list', title: a.unread === true ? '미확인 알림' : '최근 알림', items: list.slice(0, lim).map(x => ({title: x.title || x.head || '(내용 없음)', sub: [chatCut(x.head, 40), x.dept, tm(x.time)].filter(Boolean).join(' · '), badge: x.read ? '' : '새 알림', tone: x.read ? 'info' : 'todo'})), more: Math.max(0, list.length - lim)}]};
    },
  });

  chatRegisterTool({
    name: 'list_reference', label: '부서 참고 확인', kind: 'read',
    description: '내 담당은 아니지만 부서에 도착한 참고 공문·문서 목록(부서 참고).',
    params: {type: 'object', properties: {limit: {type: 'number'}}},
    run: async a => {
      if (!S.a) return chatNotReady();
      const list = visibleActions().filter(x => !isMine(x)), lim = chatLim(a.limit, 8, 15), nav = {type: 'nav', label: '부서 참고 목록 열기', view: 'today', v: 'ref'};
      if (!list.length) return {ok: true, text: '부서 참고 문서가 없습니다.', data: {count: 0, items: []}, cards: []};
      return {ok: true, text: `부서 참고 문서는 ${list.length}건입니다. 내가 처리할 일로 분류되지 않은 참고용입니다.`, data: {count: list.length, items: list.slice(0, lim).map(x => ({itemId: x.key, title: x.title, area: x.area}))}, cards: [{type: 'list', title: '부서 참고', items: list.slice(0, lim).map(chatTaskItem), more: Math.max(0, list.length - lim)}, nav]};
    },
  });

  chatRegisterTool({
    name: 'list_my_requests', label: '내 신청 현황 확인', kind: 'read',
    description: '내가 신청한 휴가·출장·교육·시간외 근무 신청과 승인 상태(신청일 기준 최근 150일). 다른 직원의 신청은 다루지 않는다.',
    params: {type: 'object', properties: {limit: {type: 'number'}}},
    run: async (a, ctx) => {
      if (!S.raw) return chatNotReady();
      let dt; try { dt = await loadApps(); } catch (e) { return {ok: false, text: '근태 신청 내역을 조회하지 못했습니다: ' + String(e.message || e).slice(0, 80)}; }
      const lim = chatLim(a.limit, 8, 15), t8 = today().replace(/-/g, '');
      const mine = (dt.apps || []).filter(x => String(x.empCd) === String(dt.me) && x.deleteReqYn !== 'Y').sort((x, y) => String(y.startDt).localeCompare(String(x.startDt)));
      const up = mine.filter(x => String(x.endDt || x.startDt) >= t8).reverse(), pend = mine.filter(x => String(x.approState) !== '1');
      const row = x => { const i = R.appInfo(x); return {title: `${chatSpan8(x.startDt, x.endDt)} ${x.atNm || '신청'}`, sub: [i.time, chatCut(i.place, 24), chatCut(i.reason, 32)].filter(Boolean).join(' · '), badge: i.pending ? '승인 전' : '승인', tone: i.pending ? 'todo' : 'ok'}; };
      let head = `최근 150일 동안 제출한 근태 신청은 ${mine.length}건이고, 오늘 이후 일정은 ${up.length}건, 아직 승인 전인 신청은 ${pend.length}건입니다.`;
      const cards = [];
      { const ut = String((ctx && ctx.userText) || ''), pdo = typeof R.chatParseDate === 'function' ? R.chatParseDate(ut, new Date()) : null, pd = pdo && pdo.date || '';
        if (pd && /^\d{4}-\d{2}-\d{2}$/.test(pd)) { const d8 = pd.replace(/-/g, ''), on = mine.filter(x => String(x.startDt) <= d8 && String(x.endDt || x.startDt) >= d8), lab = `${Number(pd.slice(5, 7))}/${Number(pd.slice(8))}`;
          head = (on.length ? `${lab}에 제출한 내 근태 신청은 ${on.length}건입니다: ${on.slice(0, 3).map(x => { const i = R.appInfo(x); return `${x.atNm || '신청'}${i.time ? ' ' + i.time : ''}(${i.pending ? '승인 전' : '승인'})`; }).join(', ')}.` : `${lab}에 제출한 내 근태 신청은 없습니다.`) + ' ' + head;
          if (on.length) cards.push({type: 'list', title: `${lab} 신청`, items: on.slice(0, lim).map(row)}); } }
      if (up.length) cards.push({type: 'list', title: '오늘 이후 일정', items: up.slice(0, lim).map(row), more: Math.max(0, up.length - lim)});
      const past = mine.filter(x => String(x.endDt || x.startDt) < t8);
      if (past.length) cards.push({type: 'list', title: '지난 신청', items: past.slice(0, 5).map(row), more: Math.max(0, past.length - 5)});
      cards.push({type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'});
      return {ok: true, text: head + '\n신청서를 준비만 하고 제출하지 않은 것은 그룹웨어에 기록이 없어 여기에 나오지 않습니다.', llm: head, data: {count: mine.length, upcoming: up.length, pending: pend.length}, cards};
    },
  });

  chatRegisterTool({
    name: 'search_budget', label: '예산 과목 찾기', kind: 'read',
    description: '재단 전체 사업에서 예산 과목을 이름으로 찾아 예산·집행·잔액·집행률을 알려준다. 예) 출장비, 사무용품, A201 홍보. 지난해 자료는 “작년 출장비”처럼 작년을 붙인다.',
    params: {type: 'object', properties: {query: {type: 'string'}}, required: ['query']},
    run: async a => {
      // '작년'을 붙여 물으면 지난해 자료를 읽는다(올해 숫자로 답하지 않는다). 답 앞에 어느 해인지 늘 적는다.
      const last = /(작년|지난\s*해)/.test(String(a.query || '')), yr = Number(R.kstNow(new Date()).y) - (last ? 1 : 0), tell = r => (last && r.ok ? {...r, text: `${yr}년 자료입니다. ${r.text}`} : r);
      return tell(await chatSearchBudget(last ? {query: String(a.query).replace(/작년(?:에|의|도)?|지난\s*해(?:에|의|도)?|얼마|썼[가-힣]*/g, ' ')} : a, last ? yr : 0));
    },
  });
  // year 0은 올해. 이름 없이 지난해만 물으면 재단 전체 합계를 답한다.
  async function chatSearchBudget(a, year) {
      const q = String(a.query || '').replace(/(예산|집행률?|잔액|현황|얼마나?|남았어?|남은|어때|썼어|썼나|썼지|쓴|사용했어|사용액|집행했어|집행액|알려\s*줘|보여\s*줘|확인|해\s*줘|좀|[?？])/g, ' ').replace(/\s+/g, ' ').trim();
      const nav = {type: 'nav', label: '예산 집행 화면 열기', view: 'budget'};
      if (q.length < 2 && !year) return {ok: false, text: '찾을 사업이나 예산 과목 이름을 알려 주세요. 예) 출장비 잔액 알려줘', cards: [nav]};
      if (!GW.budgetAll) return {ok: false, text: '전체 사업 예산 조회를 쓸 수 없습니다.', cards: [nav]};
      let all; try { all = await GW.budgetAll(year ? {year} : {}); } catch (e) { return {ok: false, text: '전체 사업 예산을 조회하지 못했습니다: ' + String(e.message || e).slice(0, 80), cards: [nav]}; }
      const recs = R.budgetRecords(all), failed = (all.projects || []).filter(p => p.error).length;
      if (!failed && !(all.projects || []).some(p => (p.rows || []).length)) return {ok: true, text: `${all.year ? all.year + '년' : '올해'} 예산 자료가 ${year ? '지금 쓰는 사업 목록에는 없습니다. 0원이라는 뜻이 아니며, 작년에 종료된 사업은 그룹웨어에서 확인해 주세요.' : '아직 그룹웨어에 없습니다. 0원이라는 뜻이 아니며, 예산이 등록되면 보입니다. 지난해 자료는 예산 화면에서 연도를 골라 볼 수 있습니다.'}`, data: {count: 0, noData: true}, cards: [nav]};
      if (q.length < 2) { // 지난해 전체
        const l = R.budgetProjects(all).filter(x => !x.income && !x.empty && !x.error), sum = k => l.reduce((n, x) => n + (Number(x[k]) || 0), 0), b = sum('budget'), e = sum('executed');
        if (!l.length) return {ok: false, text: '지난해 예산을 조회하지 못했습니다. 예산 화면에서 확인해 주세요.', cards: [nav]};
        return {ok: true, text: `조회된 사업 ${l.length}개 합계: 예산 ${won(b)}원 · 집행 ${won(e)}원(${pct(R.budgetRate(e, b))}) · 잔액 ${won(b - e)}원입니다.${failed ? ` 사업 ${failed}개는 읽지 못해 빠졌습니다.` : ''} 지금 쓰는 사업 목록으로 조회해, 작년에 종료된 사업은 빠졌을 수 있습니다. 사업이나 과목 이름을 붙이면 그것만 찾아 드립니다.`, data: {count: l.length, year, budget: b, executed: e, partial: failed > 0}, cards: [nav]};
      }
      // v1.24: 사업 이름이나 코드(전략경영실운영, A201)를 물으면 과목을 나열하지 않고 사업 전체 합계(재단 전체 화면과 같은 계산)를 먼저 답한다.
      const proj = typeof R.budgetPickProject === 'function' ? R.budgetPickProject(R.budgetProjectTotals(all), q) : null;
      if (proj) {
        const dl = !year && typeof chatBudgetDeadline === 'function' ? chatBudgetDeadline() : null;
        return {ok: true, text: `${proj.name}(${proj.project}) 사업 전체: 예산 ${won(proj.budget)}원 · 집행 ${won(proj.executed)}원(${pct(proj.rate)}) · 잔액 ${won(proj.balance)}원입니다.${dl ? ` ${dl.label}.` : ''}
과목별 잔액은 “${proj.name} 출장비 잔액”처럼 과목 이름을 붙여 물어봐 주세요.`,
          data: {project: proj.project, name: proj.name, budget: proj.budget, executed: proj.executed, balance: proj.balance, rate: proj.rate},
          cards: [{type: 'list', title: `${proj.name} · 관별`, items: proj.top.map(r => ({title: r.name, sub: `예산 ${won(r.budget)}원 · 집행 ${won(r.executed)}원 / 잔액 ${won(r.balance)}원`, badge: pct(r.rate), tone: 'info'}))}, nav]};
      }
      let res = R.searchBudget(recs, q, {max: 8});
      // v0.93.0: 여러 사업에 같은 과목이 있으면 내 부서 사업을 먼저(나머지는 개수만)
      const dept = String((S.raw && S.raw.principal && S.raw.principal.deptName) || '').replace(/\s+/g, '');
      let deptNote = '';
      if (dept && res.total > 1) {
        const allRows = R.searchBudget(recs, q, {max: 300}).rows, mineRows = allRows.filter(r => (r.projectName + r.trail.join('')).replace(/\s+/g, '').includes(dept));
        if (mineRows.length && mineRows.length < allRows.length) { deptNote = ` 내 부서(${dept}) 사업에서는 ${mineRows.length}건이고, 아래는 내 부서 것만 보여 드립니다(전체 ${allRows.length}건).`; res = {...res, rows: mineRows.slice(0, 8), total: mineRows.length}; }
      }
      // 사업(단위사업·항/관) 이름 자체를 물었으면 그 사업 전체 합계를 먼저 답한다(v0.86.0: 세목만 나열하던 문제).
      const qn = q.replace(/\s+/g, ''), units = qn.length >= 3 ? recs.filter(r => !r.empty && (r.level === '항' || r.level === '관') && r.name.replace(/\s+/g, '').includes(qn)) : [];
      const unit = units.length === 1 ? units[0] : null;
      const unitTxt = unit ? `${unit.name}(${unit.projectName || unit.project}) ${unit.level} 과목: 예산 ${won(unit.budget)}원 · 집행 ${won(unit.executed)}원(${pct(unit.rate)}) · 잔액 ${won(unit.balance)}원입니다.\n` : '';
      const sn = qn.replace(/재단|전체|통계목|합계/g, ''), st = !unit && sn.length >= 2 && typeof R.budgetByStat === 'function' ? R.budgetByStat(all).find(g => g.code && (g.name.replace(/\s+/g, '') === sn || g.code === sn)) : null;
      const statTxt = st ? `재단 전체 ${st.name}(${st.code}): 예산 ${won(st.budget)}원 · 집행 ${won(st.executed)}원(${pct(typeof R.budgetRate === 'function' ? R.budgetRate(st.executed, st.budget) : 0)}) · 잔액 ${won(st.left)}원, 사업 ${st.rows.length}개입니다.\n` : '';
      const limit = failed ? `\n확인 제한: 사업 ${failed}개는 읽지 못해 결과에서 빠졌을 수 있습니다.` : '';
      if (!res.rows.length && st) return {ok: true, text: statTxt.trim() + limit, data: {count: 1}, cards: [nav]};
      if (!res.rows.length) return {ok: true, text: `“${q}”에 해당하는 예산 과목을 찾지 못했습니다. 과목 이름의 일부나 사업 코드로 다시 물어봐 주세요.${limit}`, data: {count: 0}, cards: [nav]};
      { const seen = new Map(); for (const r of res.rows) { const k = `${r.project}|${r.budget}|${r.executed}|${r.balance}`, p = seen.get(k); if (!p || (({세: 3, 목: 2, 항: 1, 관: 0})[r.level] || 0) > (({세: 3, 목: 2, 항: 1, 관: 0})[p.level] || 0)) seen.set(k, r); } const kept = [...seen.values()]; if (kept.length < res.rows.length) { res = {...res, rows: kept, total: res.total - (res.rows.length - kept.length)}; if (deptNote) deptNote = deptNote.replace(/에서는 \d+건/, `에서는 ${res.total}건`); } }
      const top = res.rows[0];
      const line = r => `${r.name}: 예산 ${won(r.budget)}원 · 집행 ${won(r.executed)}원(${pct(r.rate)}) · 잔액 ${won(r.balance)}원`;
      return {ok: true, text: `${unitTxt}${statTxt}“${q}” 과목은 ${res.total}건 찾았습니다${res.mode === 'any' ? '(일부 단어만 일치)' : ''}.${deptNote}${res.total === 1 ? ` ${(top.projectName || top.project) ? (top.projectName || top.project) + '의 ' : ''}${line(top)}입니다.` : res.total <= 4 ? '\n' + res.rows.slice(0, 4).map(r => '• ' + line(r)).join('\n') : ' 여러 사업이 일치합니다. 아래 목록에서 사업과 과목을 확인해 주세요.'}${limit}`,
        data: {count: res.total, ...(unit ? {unit: {name: unit.name, budget: unit.budget, executed: unit.executed, balance: unit.balance, rate: unit.rate}} : {}), items: res.rows.map(r => ({project: r.projectName || r.project, name: r.name, level: r.level, budget: r.budget, executed: r.executed, balance: r.balance, rate: r.rate}))},
        cards: [{type: 'list', title: '예산 과목', items: res.rows.map(r => ({title: `${r.name} (${r.level})`, sub: [r.projectName || r.project, ...r.trail.slice(-2)].filter(Boolean).join(' › ') + ` · 집행 ${won(r.executed)}원 / 잔액 ${won(r.balance)}원`, badge: r.empty ? '예산 배정 없음' : pct(r.rate), tone: 'info'})), more: Math.max(0, res.total - res.rows.length)}, nav]};
  }
  // 지난해 연차. 근태 화면의 '작년 보기'와 같은 원장을 따로 읽고, 올해 자료와 섞지 않는다.
  async function chatLastLeave() {
    const y = String(R.kstNow(new Date()).y - 1), nav = {type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'}, same = chatSameUser();
    let r = null; try { r = await GW.collect({modules: ['leave'], leaveYear: y}); } catch {}
    const lv = r && r.status && r.status.leave && r.status.leave.ok && r.data && r.data.leave;
    if (!same()) return {ok: false, text: '계정이 바뀌어 조회 결과를 버렸습니다. 다시 말씀해 주세요.'};
    if (!lv || String(lv.year) !== y || !Number.isFinite(lv.remaining)) return {ok: false, text: `${y}년 연차를 조회하지 못했습니다. 그룹웨어의 개인연차현황에서 확인해 주세요.`, cards: [nav]};
    if (typeof R.leaveUngranted === 'function' && R.leaveUngranted(lv)) return lv.history && lv.history.length ? {ok: false, text: `${y}년 사용 내역은 있지만 부여된 연차를 확인하지 못했습니다. 그룹웨어의 개인연차현황에서 확인해 주세요.`, cards: [nav]} : {ok: true, text: `그룹웨어에 ${y}년 연차 기록이 없습니다.`, data: {year: y, granted: '', remaining: ''}, cards: [nav]};
    return {ok: true, text: `${y}년 연차는 받은 ${fmtDays(lv.granted)} 가운데 ${fmtDays(lv.used)}을 써서 ${fmtDays(lv.remaining)}이 남았습니다.\n${leaveTypesText(lv)}\n남은 날이 올해로 넘어왔는지는 이 자료로 알 수 없습니다.`, data: {year: y, granted: fmtDays(lv.granted), used: fmtDays(lv.used), remaining: fmtDays(lv.remaining)}, cards: [nav]};
  }

  const CHAT_SRC_NAME = {mail: '메일', approval: '결재·문서유통', notice: '공지', schedule: '일정', attendance: '근태', leave: '연차', budget: '예산', alerts: '알림'};
  function chatDataStatus(prefix = '') {
    if (!S.raw) return chatNotReady();
    const d = S.raw.data || {}, ms = Date.parse(S.raw.collectedAt || ''), at = Number.isFinite(ms) ? new Date(ms + 9 * 3600000).toISOString().slice(11, 16) : '';
    const scopeOf = {mail: () => d.mail && d.mail.inbox ? `받은편지함 최근 ${d.mail.inbox.fetched}통 / 전체 ${d.mail.inbox.total}통` : '', approval: () => d.approval ? Object.values(d.approval.lists || {}).filter(l => l && !l.error).map(l => `${l.label} ${l.fetched}/${l.total ?? l.fetched}`).join(', ') : '', notice: () => d.notice ? `최근 ${d.notice.fetched}건 / 전체 ${d.notice.total}건` : '', schedule: () => d.schedule ? `${ymd8(String(d.schedule.start))} ~ ${ymd8(String(d.schedule.end))}` : '', attendance: () => d.attendance ? '이번 달과 최근 30일 지문, 신청 150일' : '', leave: () => d.leave ? `${d.leave.year}년` : '', budget: () => d.budget ? (d.budget.skipped ? '관심 사업 없음' : `관심 사업 ${(d.budget.projects || []).length}개`) : '', alerts: () => d.alerts ? `최근 ${(d.alerts.alerts || []).length}건` : ''};
    const rows = Object.keys(CHAT_SRC_NAME).map(k => { const ok = chatModuleOk(k), listErr = k === 'approval' && ok ? Object.values(d.approval.lists || {}).filter(l => l && l.error).map(l => l.label) : []; return {k, ok, part: listErr.length > 0, sub: !ok ? '읽지 못했습니다' : (scopeOf[k]() || '') + (listErr.length ? ` · 조회하지 못한 목록: ${listErr.join(', ')}` : '')}; });
    const bad = rows.filter(r => !r.ok), part = rows.filter(r => r.ok && r.part);
    const text = `${prefix}자료는 ${at ? at + ' 기준' : '수집 시각 확인 불가'}입니다. ${rows.length}개 영역 가운데 ${rows.length - bad.length}개를 읽었습니다${bad.length ? `. 조회하지 못한 영역: ${bad.map(r => CHAT_SRC_NAME[r.k]).join(', ')}` : ''}${part.length ? `. 일부만 읽은 영역: ${part.map(r => CHAT_SRC_NAME[r.k]).join(', ')}` : ''}.${S.raw.sessionExpired ? '\n그룹웨어 로그인이 만료된 것으로 보입니다. 그룹웨어에 다시 로그인해 주세요.' : ''}\n구글 캘린더 일정과 메일·문서 본문은 수집 대상이 아닙니다.`;
    return {ok: true, text, data: {collected_at: at, ok: rows.length - bad.length, failed: bad.map(r => r.k)}, cards: [{type: 'list', title: '영역별 수집 범위', items: rows.map(r => ({title: CHAT_SRC_NAME[r.k], sub: r.sub, badge: !r.ok ? '실패' : r.part ? '일부' : '정상', tone: !r.ok ? 'urgent' : r.part ? 'todo' : 'ok'}))}]};
  }
  chatRegisterTool({name: 'get_data_status', label: '자료 상태 확인', kind: 'read', description: '비서가 그룹웨어에서 읽어 둔 자료의 기준 시각, 영역별 수집 범위, 조회하지 못한 영역을 알려준다.', params: {type: 'object', properties: {}}, run: async () => chatDataStatus()});
  chatRegisterTool({
    name: 'refresh_data', label: '자료 새로 고침', kind: 'read',
    description: '그룹웨어 자료를 지금 다시 조회한다(읽기 전용). 끝나면 기준 시각과 수집 상태를 알려준다.',
    params: {type: 'object', properties: {}},
    run: async () => {
      if (S.loading) await chatWait(() => !S.loading, 20000);
      else await refresh({silent: true});
      if (S.error) return {ok: false, text: '자료를 다시 조회하지 못했습니다: ' + String(S.error).slice(0, 100)};
      return chatDataStatus('새로 조회했습니다. ');
    },
  });

  // 브리핑: 다른 조회 도구의 결과를 한 번에 묶는다(새 자료를 만들지 않는다).
  const chatRunTool = async (name, args) => { try { const t = CHAT_TOOLS.get(name); return t ? await t.run(args || {}, {S, now: new Date(), userText: '', viaAi: false}) : null; } catch (e) { logError('brief.' + name, e.message); return null; } };
  chatRegisterTool({
    name: 'run_briefing', label: '브리핑 준비', kind: 'read',
    description: '여러 자료를 한 번에 묶은 브리핑. kind: morning(오늘 할 일·기한·일정·부재·메일·결재) | evening(퇴근 전 점검: 남은 일, 시간외 지문 알림, 다음 평일 일정) | week(7일간 일정과 기한).',
    params: {type: 'object', properties: {kind: {type: 'string', enum: ['morning', 'evening', 'week']}}},
    run: async a => {
      const d = homeData();
      if (!d.loaded) return chatNotReady();
      const kind = ['morning', 'evening', 'week'].includes(a.kind) ? a.kind : 'morning', t = today();
      const day = R.homeDayInfo({date: t, holidays: (S.raw.data.schedule && S.raw.data.schedule.holidays) || []});
      const total = d.urgent + d.todo + d.check, teamGap = !!(d.teamLoading || d.teamError || d.teamUnknown), lines = [], cards = [];
      const top = d.mine.slice(0, 3), sum = (S.a && S.a.summary) || {};
      const dl = (await chatRunTool('list_deadlines', {days: 7})) || {}, dlN = dl.data ? dl.data.count : null;
      if (kind === 'week') {
        const sc = await chatRunTool('get_schedule', {date: t, days: 7});
        lines.push(`${chatMd(t)}부터 7일간 브리핑입니다.`, `• 처리·확인할 일 ${total}건(긴급 업무 ${d.urgent}건)`, `• 7일 안에 닿는 기한 ${dlN ?? '확인 불가'}건`, sc ? '• ' + String(sc.text || '').split('\n')[0] : '• 일정은 확인하지 못했습니다');
        cards.push(...((dl.cards) || []), ...((sc && sc.cards) || []));
      } else if (kind === 'evening') {
        const t8 = t.replace(/-/g, ''), tm = (S.team || {})[t8.slice(0, 6)];
        const ot = !teamGap && tm && tm.cal ? (tm.cal.byDate[t8] || []).find(x => x.mine && x.kind === 'ot') : null;
        lines.push(`${day.label} 퇴근 전 점검입니다.`, total ? `• 아직 남은 처리·확인할 일 ${total}건${d.urgent ? `(긴급 업무 ${d.urgent}건)` : ''}` : '• 남은 처리·확인할 일이 없습니다');
        lines.push(teamGap ? '• 시간외 근무 신청 여부는 근태 자료를 조회하지 못해 확인할 수 없습니다' : ot ? `• 오늘 시간외 근무 신청${ot.time ? `(${ot.time})` : ''}이 있습니다. 퇴근 전 지문을 찍어 주세요` : '• 오늘 시간외 근무 신청은 조회되지 않습니다');
        if (day.next) { const sc = await chatRunTool('get_schedule', {date: day.next, days: 1}); lines.push(sc ? `• 다음 평일 ${String(sc.text || '').split('\n')[0]}` : `• 다음 평일 ${day.nextLabel} 일정은 확인하지 못했습니다`); cards.push(...((sc && sc.cards) || [])); }
        if (top.length) cards.unshift({type: 'list', title: '남은 일', items: top.map(chatTaskItem), more: Math.max(0, total - top.length)});
      } else {
        const b = R.homeBriefing({urgent: d.urgent, total, weekend: day.weekend, nextLabel: day.nextLabel, gaps: d.taskGaps});
        lines.push(`${day.label} 브리핑입니다. ${b.lead}`);
        lines.push(`• 7일 안에 닿는 기한 ${dlN ?? '확인 불가'}건`, `• 오늘 일정 ${d.scheduleUnknown ? '확인 불가' : d.events.length + '건'}, 부서 부재 ${teamGap ? '확인 불가' : R.homeAwayCount(d.away).away + '명'}`);
        lines.push(`• 미확인 메일 ${d.unread == null ? '확인 불가' : '조회분 ' + d.unread + '건'}, 내가 결재할 문서 ${sum.pending ?? '확인 불가'}건, 대기 중 ${d.wait}건`);
        if (d.leave) lines.push(`• 잔여 연차 ${d.leave}`);
        { const ea = typeof exaHomeCount === 'function' ? exaHomeCount() : null; if (ea && (ea.decide || ea.todo || ea.err)) { lines.push(`• 지출 점검: 우선 검토할 일 ${ea.decide}건, 바로 결의서를 쓸 수 있는 일 ${ea.todo}건${ea.note || ''}`); cards.push({type: 'nav', label: '지출 점검 열기', view: 'budget', v: 'audit'}); } }
        if (top.length) cards.push({type: 'list', title: '먼저 볼 일', items: top.map(chatTaskItem), more: Math.max(0, total - top.length)});
        if (d.timeline.length) cards.push({type: 'timeline', title: '오늘 일정', items: R.homeTimelineCompact(d.timeline, 6).rows});
        cards.push(...((dl.cards) || []));
      }
      // v1.17: 내 할 일(그룹웨어 ToDo) 줄과 카드
      try { const tb = typeof todoBriefLines === 'function' ? await todoBriefLines(kind) : null; if (tb) { lines.splice(1, 0, ...tb.lines); if (tb.card) cards.unshift(tb.card); } } catch (e) { logError('brief.todo', e.message); }
      if (d.taskGaps) lines.push('확인 제한: 일부 자료를 조회하지 못해 확인된 범위만 알려 드립니다.');
      return {ok: true, text: lines.join('\n'), llm: lines.join(' '), data: {kind, urgent: d.urgent, total, deadlines_7d: dlN, events_today: d.scheduleUnknown ? null : d.events.length, items: top.map(x => ({itemId: x.key, title: x.title, area: x.area}))}, cards: cards.slice(0, 4)};
    },
  });

  const CHAT_CAPS = [
    ['오늘·할 일', ['오늘 요약해줘', '아침 브리핑 해줘', '긴급 업무 알려줘', '앞으로 2주 마감 기한 알려줘', '퇴근 전 점검해줘']],
    ['메일·결재·공지', ['미확인 메일 보여줘', '답장 필요한 메일 있어?', '결재할 문서 있어?', '내가 상신한 문서 진행 상황', '새 공지 있어?', '게시판 새 글 있어?', '보낸 메일 누가 안 읽었어?', '알림 보여줘', '부서 참고 공문 보여줘']],
    ['일정·근태', ['내일 일정 알려줘', '오늘 누가 출장이야?', '연차 현황 알려줘', '장기근속휴가 며칠 남았어?', '내 신청 현황 알려줘', '이번 달 근무시간 알려줘', '차량 예약 가능한 시간']],
    ['예산·문서', ['지출 점검해줘', '예산 집행 현황 알려줘', '출장비 잔액 알려줘', '월간업무보고 찾아줘', '기록물철별 문서 열어줘', '이번 주 실적 정리해줘']],
    ['준비해 드리는 일 (제출은 직접)', ['다음 주 월요일 연차 신청해줘', '내일 14시부터 16시까지 차량 예약해줘', '결과보고 작성해줘', '새 메일 쓰기', '첫 번째 완료 표시해줘']],
    ['자동화', ['매일 9시에 아침 브리핑 해줘', '평일 17시 30분에 퇴근 전 점검해줘', '자동화 목록 보여줘', '자료 상태 알려줘']],
  ];
  chatRegisterTool({
    name: 'get_capabilities', label: '기능 안내', kind: 'read',
    description: '비서가 할 수 있는 일(조회, 신청·예약 준비, 자동화)과 예시 문장을 안내한다.',
    params: {type: 'object', properties: {}},
    run: async (_a, ctx) => {
      const prose = /문장|글로|줄글|서술|목록\s*(말고|없이)|버튼\s*(말고|없이)/.test((ctx && ctx.userText) || '');
      const text = '저는 수집된 그룹웨어 자료를 바탕으로 할 일, 메일 목록, 결재함, 공지, 일정, 근태, 연차와 예산 현황을 확인하고 문서를 검색할 수 있습니다. 우선 처리 업무를 이유와 함께 고르고, 고른 메일 한 통과 그 첨부(한글·PDF), 공문을 읽어 요청·기한·답장 필요 여부를 정리하며, 동의하시면 AI 요약과 맞춤 답장 초안까지 만듭니다. 휴가·출장·시간외 신청서, 차량 예약, 기안과 메일 작성은 확인할 수 있도록 준비해 드립니다. 정해진 시각에 조회와 브리핑을 실행하는 자동화도 지원합니다. 구글 캘린더 일정은 직접 읽지 못하며, 자료가 누락되었거나 확인하지 못한 내용은 알 수 없다고 안내합니다. 신청·발송은 확인 카드와 원래 화면의 안내에 따라 사용자가 직접 진행해야 합니다.';
      return {ok: true, text: prose ? text : text + '\n아래 예시를 누르면 바로 실행합니다.', llm: text, cards: prose ? [] : CHAT_CAPS.map(([title, qs]) => ({type: 'chips', title, items: qs}))};
    },
  });

  // ---------- 실행(확인 카드) ----------
  chatRegisterTool({
    name: 'mark_task', label: '할 일 표시 준비', kind: 'act',
    description: '할 일 항목을 완료로 표시(done)하거나 익일 오전 8시까지 보류한다(snooze). GW 비서 목록에서만 바뀌고 그룹웨어 자료는 바꾸지 않는다. 확인 카드에서 눌러야 적용된다. index는 직전 목록의 순서, query는 제목 일부.',
    params: {type: 'object', properties: {action: {type: 'string', enum: ['done', 'snooze']}, index: {type: 'number'}, itemId: {type: 'string'}, query: {type: 'string'}}, required: ['action']},
    run: async a => {
      if (!S.a) return chatNotReady();
      const action = a.action === 'snooze' ? 'snooze' : 'done', list = mineVisible();
      const q = String(a.query || '').replace(/\s+/g, '').toLocaleLowerCase();
      let hit = a.itemId ? list.filter(x => x.key === a.itemId) : a.index ? [list[Number(a.index) - 1]].filter(Boolean) : q.length >= 2 ? list.filter(x => String(x.title || '').replace(/\s+/g, '').toLocaleLowerCase().includes(q)) : [];
      if (!hit.length) return {ok: false, text: '어느 항목인지 찾지 못했습니다. “할 일 보여줘”로 목록을 본 뒤 “2번 완료 표시해줘”처럼 말씀해 주세요.', cards: list.length ? [{type: 'list', title: '처리할 일', items: list.slice(0, 6).map((x, i) => ({...chatTaskItem(x), title: `${i + 1}. ${x.title}`}))}] : []};
      if (hit.length > 1) return {ok: false, text: `일치하는 항목이 ${hit.length}건입니다. 더 구체적인 제목이나 번호로 알려 주세요.`, cards: [{type: 'list', title: '일치하는 항목', items: hit.slice(0, 8).map(chatTaskItem)}]};
      const x = hit[0], key = x.key, title = x.title || '(제목 없음)', what = action === 'done' ? '완료 표시' : '익일 오전 8시까지 보류';
      return {ok: true, text: `“${chatCut(title, 40)}”${typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(chatCut(title, 40)), '을를').slice(-1) : '을(를)'} ${what} 할 준비를 했습니다. 그룹웨어 자료는 바뀌지 않습니다.`, cards: [{type: 'confirm', title: what, risk: 'low', rows: [['항목', title], ['적용 범위', 'GW 비서 목록에서만'], ['되돌리기', '적용 뒤 알림의 [되돌리기] 또는 Ctrl+Z']], confirmLabel: action === 'done' ? '완료로 표시' : '익일로 보류', cancelLabel: '취소', onConfirm: async () => {
        if (!S.a || !visibleActions().some(t => t.key === key)) return {ok: false, text: '항목이 이미 목록에서 사라졌습니다.'};
        if (action === 'done') markDoneKeys([key]); else snooze([key]);
        return {ok: true, text: action === 'done' ? '완료로 표시했습니다. 그룹웨어에 아직 남아 있으면 다시 보여 드립니다.' : '익일 오전 8시까지 보류했습니다.'};
      }}]};
    },
  });

  chatRegisterTool({
    name: 'compose_mail', label: '새 메일 작성 준비', kind: 'act',
    description: '새 메일 작성 창을 열 준비를 한다. 내용은 직접 쓰고 [보내기]도 직접 누른다. 받는 사람이나 본문을 대신 채우거나 보내지 않는다.',
    params: {type: 'object', properties: {}},
    run: async () => ({ok: true, text: '새 메일 작성 창을 열 준비를 했습니다. 받는 사람과 내용은 직접 입력하고, 보내기도 직접 눌러야 합니다.', cards: [{type: 'confirm', title: '새 메일 작성 창 열기', risk: 'low', rows: [['동작', '그룹웨어 메일 쓰기 창 열기'], ['보내기', '직접 눌러야 합니다']], confirmLabel: '작성 창 열기', cancelLabel: '취소', onConfirm: async () => (openUrl(GW.links.compose('plain'), {title: '새 메일 쓰기'}) === false ? {ok: false, text: '작성 중인 화면이 있어 열지 않았습니다.'} : {ok: true, text: '메일 작성 창을 열었습니다. 보내기는 직접 눌러 주세요.'})}]}),
  });
