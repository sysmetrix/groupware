// GW 비서 · 대화 도구: 내 비는 시간 찾기 (v1.58). 읽기 전용.
// 내 그룹웨어 일정(시간이 있는 것)과 내 휴가·출장·시간외를 빼고, 근무시간 안에서 점심(12~13시)을 제외한 30분 이상 구간을 알려 준다.
// 구글 캘린더·자원 예약·다른 직원 일정은 반영하지 않는다(답에 밝힌다).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  chatRegisterTool({
    name: 'find_free_time', label: '비는 시간 찾기', kind: 'read',
    description: '내 일정(그룹웨어 일정·내 휴가·출장·시간외)을 빼고 근무시간 안에서 비는 시간대를 날짜별로 알려 준다(점심 12~13시 제외, 기본 30분 이상). 회의·면담 시간 잡기에 쓴다. date는 YYYY-MM-DD 또는 today/tomorrow, days는 1~5(평일만 셈).',
    params: {type: 'object', properties: {date: {type: 'string'}, days: {type: 'number'}, min_minutes: {type: 'number'}, part: {type: 'string', enum: ['am', 'pm']}, at: {type: 'string', description: 'HH:MM, 그 시각부터 min_minutes 동안 비는지 확인'}}},
    run: async a => {
      if (!S.a || !S.raw) return chatNotReady();
      const d0 = chatDateArg(a.date);
      if (!d0) return {ok: false, text: '날짜를 알아보지 못했습니다. 예) 내일, 12/7, 다음 주 월요일'};
      const want = Math.min(Math.max(Number(a.days) || 1, 1), 5), minMin = Math.min(Math.max(Number(a.min_minutes) || 30, 15), 240), td = today();
      if (want === 1 && [0, 6].includes(new Date(d0 + 'T00:00:00Z').getUTCDay())) return {ok: true, text: `${chatMd(d0)}은 주말이라 근무시간 기준 비는 시간을 따지지 않습니다. 평일 날짜로 물어봐 주세요.`, data: {count: 0}};
      const isos = []; for (let k = 0; isos.length < want && k < 21; k++) { const iso = chatAddDays(d0, k), w = new Date(iso + 'T00:00:00Z').getUTCDay(); if (w !== 0 && w !== 6) isos.push(iso); }
      if (!isos.length) return {ok: true, text: `${chatMd(d0)}은 주말이라 근무시간 기준 비는 시간을 따지지 않습니다. 평일 날짜로 물어봐 주세요.`, data: {count: 0}};
      const teamOk = await chatLoadTeam(isos);
      const sd = S.raw.data && S.raw.data.schedule, scheduleOk = !!(sd && Array.isArray(sd.events) && (!S.raw.status || !S.raw.status.schedule || S.raw.status.schedule.ok !== false));
      const from = String(sd && sd.start || '').replace(/-/g, '').slice(0, 8), to = String(sd && sd.end || '').replace(/-/g, '').slice(0, 8);
      const inRange = !!(from && to && isos[0].replace(/-/g, '') >= from && isos[isos.length - 1].replace(/-/g, '') <= to);
      const wh0 = typeof workHours === 'function' ? workHours() : {startMin: 540, endMin: 1080}, part = a.part === 'am' || a.part === 'pm' ? a.part : '', wh = part === 'am' ? {startMin: wh0.startMin, endMin: Math.min(wh0.endMin, 720)} : part === 'pm' ? {startMin: Math.max(wh0.startMin, 780), endMin: wh0.endMin} : wh0, hm = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
      const now = R.kstNow(new Date()), nowMin = now.hh * 60 + now.mm, hols = (sd && Array.isArray(sd.holidays) ? sd.holidays : []);
      const days = isos.map(iso => {
        const d8 = iso.replace(/-/g, ''), busy = [], notes = []; let off = '';
        const hol = R.homeDayInfo({date: iso, holidays: hols}).holiday; if (hol) off = `공휴일(${hol})`;
        if (iso < td) off = off || '이미 지난 날';
        let allDay = 0;
        for (const e of scheduleOk ? sd.events : []) { const s = String(e.start || ''), z = String(e.end || e.start || ''); if (s.slice(0, 8) > d8 || z.slice(0, 8) < d8) continue; if (e.allDay || s.length < 12) { allDay++; continue; } busy.push({from: s.slice(0, 8) === d8 ? s.slice(8, 10) + ':' + s.slice(10, 12) : '00:00', to: z.slice(0, 8) === d8 && z.length >= 12 ? z.slice(8, 10) + ':' + z.slice(10, 12) : '23:59', label: e.title}); }
        const tm = S.team && S.team[d8.slice(0, 6)];
        for (const x of (tm && tm.cal && tm.cal.byDate[d8]) || []) { if (!x.mine) continue; if (x.time && /^\d{2}:\d{2}~\d{2}:\d{2}/.test(x.time)) busy.push({from: x.time.slice(0, 5), to: x.time.slice(6, 11), label: x.label || ''}); else if (x.kind !== 'ot') off = off || `내 ${x.label || '휴가·출장'}(종일)`; }
        if (iso === td) busy.push({from: '00:00', to: hm(Math.min(Math.ceil(nowMin / 15) * 15, 24 * 60 - 1)), label: '지난 시각'});
        const r = off ? {slots: [], assumed: 0} : R.chatFreeSlots(busy, {start: hm(wh.startMin), end: hm(wh.endMin), minMin});
        if (allDay) notes.push(`종일 일정 ${allDay}건은 시간 미정이라 뺐습니다`);
        if (r.assumed) notes.push(`끝 시각이 없는 일정 ${r.assumed}건은 1시간으로 봤습니다`);
        const atStart = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(a.at || '')) ? a.at : '', toMin = s => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
        let atRes = null;
        if (atStart && !off) { const s0 = toMin(atStart), e0 = s0 + minMin, clash = busy.filter(b => b.label !== '지난 시각').map(b => ({...b, f: toMin(b.from), t: b.to ? toMin(b.to) : toMin(b.from) + 60})).filter(b => b.f < e0 && b.t > s0); atRes = {from: atStart, to: hm(e0), outside: s0 < wh.startMin || e0 > wh.endMin, lunch: s0 < 780 && e0 > 720, past: iso === td && s0 < nowMin, clash: clash.map(b => `${b.from}~${b.to || '?'} ${String(b.label || '일정').slice(0, 24)}`)}; }
        return {atRes, iso, off, slots: r.slots, busyN: busy.filter(b => b.label !== '지난 시각').length, notes};
      });
      const fmt = s => `${s.start}~${s.end}`, longest = days.flatMap(d => d.slots.map(s => ({...s, iso: d.iso}))).sort((x, y) => y.min - x.min || x.iso.localeCompare(y.iso))[0];
      const gaps = [];
      if (!scheduleOk) gaps.push('그룹웨어 일정을 불러오지 못했습니다');
      else if (!inRange) gaps.push('요청 날짜가 그룹웨어 일정 수집 범위 밖이거나 범위가 확인되지 않습니다');
      if (!teamOk) gaps.push('근태 자료를 불러오지 못해 휴가·출장이 빠졌을 수 있습니다');
      const lines = days.map(d => `• ${chatMd(d.iso)}: ${d.off ? `${d.off}라 비는 시간을 따지지 않습니다` : d.slots.length ? `${d.slots.map(fmt).join(', ')}${d.busyN ? ` (일정 ${d.busyN}건 제외)` : ''}` : `${minMin}분 이상 비는 시간이 없습니다${d.busyN ? ` (일정 ${d.busyN}건)` : ''}`}`);
      const notes = [...new Set(days.flatMap(d => d.notes))];
      const ar = days.length === 1 ? days[0].atRes : null, atHead = ar ? `${chatMd(days[0].iso)} ${ar.from}~${ar.to}은 ${ar.past ? '이미 경과한 시각입니다' : ar.clash.length ? `겹치는 일정이 있어 어렵습니다(${ar.clash.join(', ')})` : ar.outside ? `근무시간(${hm(wh.startMin)}~${hm(wh.endMin)}) 밖입니다` : ar.lunch ? '점심시간(12:00~13:00)과 겹칩니다' : '내 일정상 비어 있어 잡을 수 있습니다'}.` : '';
      const head0 = days.length === 1 ? (days[0].off ? `${chatMd(days[0].iso)}은 ${days[0].off}라 비는 시간을 따지지 않습니다.` : days[0].slots.length ? `${chatMd(days[0].iso)} 내 일정 기준 비는 시간은 ${days[0].slots.map(fmt).join(', ')}입니다.` : `${chatMd(days[0].iso)}은 ${minMin}분 이상 비는 시간이 없습니다.`) : `${chatMd(days[0].iso)}부터 평일 ${days.length}일의 비는 시간입니다.${longest ? ` 가장 긴 것은 ${chatMd(longest.iso)} ${fmt(longest)}(${longest.min >= 60 ? Math.floor(longest.min / 60) + '시간' + (longest.min % 60 ? ' ' + longest.min % 60 + '분' : '') : longest.min + '분'})입니다.` : ''}`;
      const head = atHead ? atHead + (days[0].slots.length && (ar.clash.length || ar.outside || ar.lunch || ar.past) ? '\n' + head0 : '') : head0;
      const text = `${head ? head + '\n' : ''}${days.length === 1 && days[0].off ? '' : lines.join('\n') + '\n'}기준: ${part === 'am' ? '오전 ' : part === 'pm' ? '오후 ' : '근무시간 '}${hm(wh.startMin)}~${hm(wh.endMin)}${part ? '' : ', 점심 12:00~13:00 제외'}, ${minMin}분 이상. 내 그룹웨어 일정·휴가·출장만 반영했고 구글 캘린더·자원 예약·다른 직원 일정은 반영하지 않았습니다.${notes.length ? '\n' + notes.join('. ') + '.' : ''}${gaps.length ? `\n확인 제한: ${gaps.join('; ')}.` : ''}`.replace(/\n{2,}/g, '\n');
      const total = days.reduce((s, d) => s + d.slots.length, 0);
      return {ok: !gaps.length || total > 0, text, llm: `${lines.join(' / ')}`, data: {count: total, days: days.map(d => ({date: d.iso, slots: d.slots.map(fmt), off: d.off}))}, cards: [{type: 'nav', label: '일정 달력 열기', view: 'calendar'}]};
    },
  });