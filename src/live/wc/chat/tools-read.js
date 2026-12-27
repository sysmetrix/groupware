// GW 비서 · 채팅 도구(읽기 전용): 요약, 할 일, 일정, 직원 근태, 내 근태, 검색, 자원, 화면 이동
// 모든 숫자는 '오늘 할 일'과 같은 기준(mineVisible, stateOf). 아직 읽지 못한 자료는 빈 결과로 단정하지 않고 "불러오는 중"이라고 답한다.
// `llm` 필드는 외부 AI에 돌려줄 짧은 문장(개인정보 최소화)이고, `text`는 화면에 보이는 답이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
const bRateRead = (executed, budget) => typeof R === 'object' && R && typeof R.budgetRate === 'function' ? R.budgetRate(executed, budget) : (budget > 0 ? executed / budget * 100 : 0); // 집행률 표시(모델이 없는 조각 시험에서는 원래 계산)

  const chatSleep = ms => new Promise(r => setTimeout(r, ms));
  async function chatWait(cond, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (cond()) return true; await chatSleep(200); } return !!cond(); }
  const chatAddDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const chatMd = iso => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}(${R.chatDowName(iso)})`;
  function chatDateArg(v) {
    const s = String(v || '').trim(), t = today();
    if (!s || s === 'today') return t;
    if (s === 'tomorrow') return chatAddDays(t, 1);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return R.chatParseDate(s, new Date()) ? s : '';
    const p = R.chatParseDate(s, new Date());
    return p ? p.date : '';
  }
  const chatNotReady = () => ({ok: false, text: '아직 그룹웨어 자료를 읽는 중입니다. 잠시 뒤 다시 물어봐 주세요.'});
  const chatToneOf = x => { const s = stateOf(x); return s === 'overdue' || s === 'urgent' ? 'urgent' : s === 'todo' ? 'todo' : 'info'; };
  const chatTaskItem = x => ({title: x.title, sub: [x.area, x.headline].filter(Boolean).join(' · '), badge: STATE_NAME[stateOf(x)] || '', tone: chatToneOf(x), act: {act: 'chatOpenItem', v: x.key}});
  async function chatLoadTeam(isos) {
    const mks = [...new Set(isos.map(i => i.slice(0, 7).replace('-', '')))];
    for (const mk of mks) { try { ensureTeam(mk); } catch (e) { logError('chat.team', e.message); } }
    await chatWait(() => mks.every(mk => S.team && S.team[mk] && !S.team[mk].busy), 9000);
    return mks.every(mk => S.team && S.team[mk] && S.team[mk].cal);
  }

  chatRegisterTool({
    name: 'get_weekday', label: '요일 확인', kind: 'read',
    description: '지정 날짜의 요일을 한국 시간 기준으로 확인한다.',
    params: {type: 'object', properties: {date: {type: 'string'}}},
    run: async a => {
      const iso = chatDateArg(a.date);
      const dd = iso ? Math.round((Date.parse(iso) - Date.parse(today())) / 864e5) : 0, rel = {0: '오늘', 1: '내일', 2: '모레', '-1': '어제', '-2': '그제'}[dd] || (dd > 0 ? dd + '일 뒤' : -dd + '일 전');
      return iso ? {ok: true, text: `${iso}(${R.chatDowName(iso)}), ${rel}입니다.`, data: {date: iso, weekday: R.chatDowName(iso)}, cards: []} : {ok: false, text: '날짜를 알아보지 못했습니다.'};
    },
  });

  chatRegisterTool({
    name: 'get_overview', label: '오늘 요약 확인', kind: 'read',
    description: '오늘의 전체 요약(급한 일, 할 일, 기다리는 중인 일, 오늘 일정 수, 오늘 자리 비운 직원 수)을 돌려준다.',
    params: {type: 'object', properties: {}},
    run: async () => {
      const d = homeData();
      if (!d.loaded) return chatNotReady();
      const total = d.urgent + d.todo + d.check;
      const top = d.mine.slice(0, 3);
      const teamGap = !!(d.teamLoading || d.teamError || d.teamUnknown), scheduleGap = !!(d.scheduleUnknown || teamGap);
      const gaps = [d.taskGaps ? '할 일 일부 자료' : '', scheduleGap ? '일정·근태 자료' : ''].filter(Boolean);
      const {away: awayN, duty: dutyN} = R.homeAwayCount(d.away);
      const extra = [d.unread != null ? `안 읽은 메일 조회분 ${d.unread}건` : '', d.leave ? `남은 연차 ${d.leave}` : '', d.refN ? `부서 참고 ${d.refN}건` : ''].filter(Boolean);
      const text = `확인된 처리·확인할 일 ${total}건(급한 일 ${d.urgent}건), 기다리는 중 ${d.wait}건, 확인된 오늘 일정 ${d.events.length}건${teamGap ? ', 자리 비움 확인 불가' : `, 확인된 자리 비움 ${awayN}명${dutyN ? `, 휴일·시간외 근무 ${dutyN}명` : ''}`}입니다.${extra.length ? `\n${extra.join(', ')}입니다.` : ''}${gaps.length ? `\n확인 제한: ${gaps.join(' 및 ')}를 모두 확인하지 못했습니다.` : ''}`;
      return {ok: true, text, data: {urgent: d.urgent, todo: d.todo, check: d.check, waiting: d.wait, events_today: d.events.length, away_today: teamGap ? null : awayN, task_complete: !d.taskGaps, schedule_complete: !scheduleGap, unread_mail: d.unread ?? null, remaining_leave: d.leave || '', reference_docs: d.refN, top_tasks: top.map(x => ({title: x.title, state: stateOf(x)}))},
        cards: [{type: 'kpi', items: [{label: d.taskGaps ? '급한 일(확인분)' : '급한 일', value: d.urgent, tone: d.urgent ? 'urgent' : 'ok'}, {label: d.taskGaps ? '할 일(확인분)' : '할 일', value: total, tone: 'todo'}, {label: '기다리는 중', value: d.wait, tone: 'info'}, {label: scheduleGap ? '일정(확인분)' : '오늘 일정', value: d.events.length, tone: 'info'}]}, ...(top.length ? [{type: 'list', title: '먼저 볼 일', items: top.map(chatTaskItem)}] : [])]};
    },
  });

  chatRegisterTool({
    name: 'list_tasks', label: '할 일 확인', kind: 'read',
    description: '내가 처리할 일 목록. state: urgent(급함·기한 지남) | todo | check(확인 필요) | wait(기다리는 중) | all. area로 결재/메일/근태/공지를 좁힐 수 있다. need=reply는 답장(회신·제출)이 필요한 메일만.',
    params: {type: 'object', properties: {state: {type: 'string', enum: ['urgent', 'todo', 'check', 'wait', 'all']}, area: {type: 'string', enum: ['결재', '메일', '근태', '공지']}, need: {type: 'string', enum: ['reply']}, limit: {type: 'number'}}},
    run: async a => {
      if (!S.a) return chatNotReady();
      const st = a.state || 'all', lim = Math.min(Math.max(Number(a.limit) || 8, 1), 15);
      let list = st === 'wait' ? visibleActions().filter(x => isMine(x) && stateOf(x) === 'wait') : mineVisible();
      if (st === 'urgent') list = list.filter(x => ['overdue', 'urgent'].includes(stateOf(x)));
      else if (st === 'todo') list = list.filter(x => stateOf(x) === 'todo');
      else if (st === 'check') list = list.filter(x => ['check', 'confirm'].includes(stateOf(x)));
      if (a.area) list = list.filter(x => x.area === a.area);
      // 답장 후보: 요청 메일·답장 확인 메일, 또는 기한이 붙은 메일(이미 답장한 것은 '끝났는지 확인'으로 따로 빠진다)
      if (a.need === 'reply') list = list.filter(x => x.type === 'mail' && (['mailUnreadAsk', 'mailReply'].includes(x.base) || !!(x.deadline && x.deadline.date)));
      const label = a.need === 'reply' ? '답장이 필요할 수 있는 메일' : {urgent: '급한 일', todo: '할 일', check: '확인이 필요한 일', wait: '기다리는 중인 일', all: '처리할 일'}[st] || '처리할 일';
      const dateNote = a.requested_date && a.requested_date !== today() ? `\n${a.requested_date}의 업무를 예측한 결과가 아니라 현재 수집된 목록의 우선순위입니다. 그날 다시 확인해 주세요.` : '';
      if (!list.length && a.need === 'reply') return {ok: true, text: '답장(회신·제출)이 필요해 보이는 메일이 없습니다. 메일 할 일은 “메일 처리할 일 보여줘”로 볼 수 있습니다.' + dateNote, data: {count: 0, items: []}};
      if (!list.length) return {ok: true, text: (a.area ? `${a.area}: 지금 ${st === 'all' ? '처리하거나 답할' : label} 것이 없습니다.` : `${label}이 없습니다.`) + dateNote, data: {count: 0, items: []}};
      return {ok: true, text: `${a.area && a.need !== 'reply' ? a.area + ' ' : ''}${label} ${list.length}건입니다.${list.length > lim ? ` 위에서 ${lim}건만 보여 드립니다.` : ''}${a.need === 'reply' ? ' 메일을 고르면 “1번 메일 요약해줘”, “1번 메일 답장 써줘”로 이어서 처리할 수 있습니다.' : ''}${dateNote}`, data: {count: list.length, items: list.slice(0, lim).map(x => ({itemId: x.key, title: x.title, area: x.area, state: stateOf(x), deadline: x.deadline && x.deadline.date || '', ...(x.type === 'mail' && x.ref ? {uid: x.ref.uid, box: x.ref.box} : {})}))},
        cards: [{type: 'list', title: label, items: list.slice(0, lim).map(chatTaskItem), more: Math.max(0, list.length - lim)}]};
    },
  });

  chatRegisterTool({
    name: 'list_deadlines', label: '마감 기한 확인', kind: 'read',
    description: '수집된 내 처리 업무에 연결된 마감 기한을 날짜순으로 보여준다. days는 오늘부터 1~90일, include_overdue는 지난 기한 포함 여부다. 제목 등에서 추출된 기한이므로 원문 확인이 필요하다.',
    params: {type: 'object', properties: {days: {type: 'number'}, include_overdue: {type: 'boolean'}, limit: {type: 'number'}}},
    run: async a => {
      if (!S.a || !Array.isArray(S.a.deadlines) || !Array.isArray(S.a.actions)) return chatNotReady();
      const bounded = (value, fallback, max) => Number.isFinite(Number(value)) && Number(value) > 0 ? Math.min(max, Math.floor(Number(value))) : fallback;
      const days = Math.max(1, bounded(a.days, 14, 90)), limit = Math.max(1, bounded(a.limit, 10, 30));
      const start = today(), end = chatAddDays(start, days - 1);
      const actions = new Map(S.a.actions.map(x => [x.key, x]));
      const items = S.a.deadlines.filter(d => {
        const owner = d.key && actions.get(d.key);
        return owner && isMine(owner) && ['overdue', 'urgent', 'todo', 'check', 'confirm'].includes(stateOf(owner)) &&
          /^\d{4}-\d{2}-\d{2}$/.test(String(d.date || '')) && d.date <= end && (a.include_overdue === true || d.date >= start);
      }).sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')));
      const scope = `오늘부터 ${days}일${a.include_overdue === true ? '과 지난 기한' : ''}`;
      const note = '수집된 내 처리 업무에 연결된 기한만 확인했습니다. 제목이나 수집된 발췌에서 자동 추출한 값으로, 빠진 기한이 있을 수 있으니 원문에서 확인하세요.';
      const text = `${scope} 중 확인된 기한은 ${items.length}건입니다.${items.length > limit ? ` ${limit}건만 표시합니다.` : ''}\n${note}`;
      return {ok: true, text, llm: `${scope} 중 확인된 기한 ${items.length}건. ${note}`, data: {count: items.length, shown: Math.min(items.length, limit), days, include_overdue: a.include_overdue === true},
        cards: items.length ? [{type: 'list', title: '내 업무 기한', more: Math.max(0, items.length - limit), items: items.slice(0, limit).map(d => ({title: d.title || '(제목 없음)', sub: [d.date + (d.time ? ' ' + d.time : ''), d.source].filter(Boolean).join(' · '), tone: d.date < start ? 'urgent' : 'info', act: {act: 'chatOpenItem', v: d.key}}))}] : []};
    },
  });

  chatRegisterTool({
    name: 'get_schedule', label: '일정 확인', kind: 'read',
    description: '내 일정(그룹웨어 일정, 내 휴가·출장·교육, 시간외 근무 신청, 기한). date는 YYYY-MM-DD 또는 today/tomorrow, days는 1~7.',
    params: {type: 'object', properties: {date: {type: 'string'}, days: {type: 'number'}, query: {type: 'string', description: '그룹웨어 일정 제목의 검색어. 구글 캘린더는 검색하지 않음'}, kind: {type: 'string', description: '출장·교육·회의·면담·행사 중 하나면 그 종류의 일정만(기한 제외)'}}},
    run: async a => {
      if (!S.a || !S.raw) return chatNotReady();
      const kind = ['출장', '교육', '회의', '면담', '미팅', '행사'].includes(a.kind) ? a.kind : '';
      let d0 = chatDateArg(a.date);
      if (!d0) return {ok: false, text: '날짜를 알아보지 못했습니다. 예) 내일, 11/20, 다음 주 수요일'};
      let n = Math.min(Math.max(Number(a.days) || 1, 1), 7);
      { const t = today(), endIso = chatAddDays(d0, n - 1); if (d0 < t && endIso >= t) { n = Math.round((Date.parse(endIso) - Date.parse(t)) / 86400000) + 1; d0 = t; } } // "이번 주"는 지난 요일을 빼고 오늘부터
      const isos = Array.from({length: n}, (_, i) => chatAddDays(d0, i));
      const query = typeof a.query === 'string' ? a.query.trim().slice(0, 50) : '';
      const teamOk = query ? true : await chatLoadTeam(isos);
      const scheduleData = S.raw.data && S.raw.data.schedule;
      const scheduleOk = !!(scheduleData && Array.isArray(scheduleData.events) && (!S.raw.status || !S.raw.status.schedule || S.raw.status.schedule.ok !== false));
      const from = String(scheduleData && scheduleData.start || '').replace(/-/g, '').slice(0, 8);
      const to = String(scheduleData && scheduleData.end || '').replace(/-/g, '').slice(0, 8);
      const inRange = !!(from && to && d0.replace(/-/g, '') >= from && isos[isos.length - 1].replace(/-/g, '') <= to);
      const sched = scheduleOk ? scheduleData.events : [];
      const days = isos.map(iso => {
        const d8 = iso.replace(/-/g, ''), rows = [];
        for (const e of sched) { const s = String(e.start || ''), z = String(e.end || e.start || ''); if ((!query || String(e.title || '').replace(/\s/g, '').toLowerCase().includes(query.replace(/\s/g, '').toLowerCase())) && s.slice(0, 8) <= d8 && z.slice(0, 8) >= d8) rows.push({from: e.allDay ? '' : s.slice(8, 10) + ':' + s.slice(10, 12), to: e.allDay || z.length < 12 || z.slice(0, 8) !== d8 ? '' : z.slice(8, 10) + ':' + z.slice(10, 12), label: e.title}); }
        const tm = S.team && S.team[d8.slice(0, 6)];
        for (const x of (tm && tm.cal && tm.cal.byDate[d8]) || []) if (!query && x.mine) rows.push({from: x.time ? x.time.slice(0, 5) : '', to: x.time ? x.time.slice(6) : '', label: x.kind === 'ot' ? '시간외 근무 신청' : x.label + (x.place ? ' · ' + x.place : '')});
        for (const dl of S.a.deadlines || []) if (!query && dl.date === iso) rows.push({from: dl.time || '', to: '', label: '기한: ' + dl.title});
        if (kind) for (let k = rows.length - 1; k >= 0; k--) if (!rows[k].label.includes(kind) || /^기한:/.test(rows[k].label)) rows.splice(k, 1);
        rows.sort((x, y) => (x.from || '').localeCompare(y.from || ''));
        return {iso, rows};
      });
      const total = days.reduce((s, d) => s + d.rows.length, 0);
      const lead = (n === 1 ? `${chatMd(d0)} 일정` : `${chatMd(d0)}부터 ${n}일간 일정`) + (query ? ` 중 제목에 “${query}”가 포함된 항목` : kind ? ` 중 ${kind}` : '');
      const gaps = [];
      if (!scheduleOk) gaps.push('그룹웨어 일정을 불러오지 못했습니다');
      else if (!inRange) gaps.push('요청 날짜가 그룹웨어 일정 수집 범위 밖이거나 범위가 확인되지 않습니다');
      if (query && scheduleOk && sched.some(e => !String(e.title || '').trim())) gaps.push('제목이 없는 일정은 검색 결과에서 빠졌을 수 있습니다');
      if (!teamOk) gaps.push('근태 자료를 불러오지 못해 휴가·출장이 빠졌을 수 있습니다');
      const source = query ? '출처: 수집된 그룹웨어 일정 제목만 검색했습니다. 구글 캘린더·근태·기한·자원 예약은 포함되지 않습니다.' : '출처: 그룹웨어 일정·내 근태·기한. 구글 캘린더와 자원 예약은 포함되지 않습니다.';
      const warn = gaps.length ? `\n확인 제한: ${gaps.join('; ')}.` : '';
      if (!total) return {ok: !gaps.length, text: `${lead}${gaps.length ? '은 확인된 항목이 없지만 전체 여부는 알 수 없습니다' : query ? '은 수집된 제목에서 찾지 못했습니다. 다른 출처나 제목에 검색어가 없는 일정은 확인하지 못했습니다' : `${kind && typeof R.cuJosa === 'function' ? R.cuJosa(kind, '은는').slice(-1) : '은'} 없습니다`}.\n${source}${warn}`, data: {days: [], complete: !gaps.length}, cards: []};
      const text = `${lead}에서 확인된 항목 ${total}건입니다.\n${source}${warn}`;
      const cards = n === 1 ? [{type: 'timeline', title: chatMd(d0), items: days[0].rows}] : days.filter(d => d.rows.length).map(d => ({type: 'timeline', title: chatMd(d.iso), items: d.rows}));
      return {ok: true, text, data: {days: days.filter(d => d.rows.length).map(d => ({date: d.iso, items: d.rows.map(r => ({time: r.from, label: r.label}))}))}, cards};
    },
  });

  chatRegisterTool({
    name: 'get_staff_status', label: '직원 근태 확인', kind: 'read',
    description: '직원의 휴가·출장·교육 일정(시간, 장소, 사유 포함). name을 주면 그 직원의 앞으로 일정을, 안 주면 지정 부서(dept: 부서명 또는 all)나 설정된 근태 일정 표시 부서(기본 우리 부서)의 해당 날짜 부재 현황을 돌려준다. 시간외 근무·지문은 다루지 않는다.',
    params: {type: 'object', properties: {name: {type: 'string'}, dept: {type: 'string', description: '조회할 부서 이름 또는 all(전체 부서). 비우면 근태 일정 표시 부서 설정을 따른다'}, date: {type: 'string'}, days: {type: 'number'}, kind: {type: 'string', enum: ['trip', 'leave', 'edu'], description: '출장·휴가·교육만'}}},
    run: async (a, ctx) => {
      if (!S.a || !S.raw) return chatNotReady();
      const maskExtNames = !!(ctx && ctx.viaAi && !(typeof POLICY !== 'undefined' && POLICY.aiEndpoint));
      const d0 = chatDateArg(a.date);
      if (!d0) return {ok: false, text: '날짜를 알아보지 못했습니다. 예) 내일, 11/20, 다음 주'};
      const name = String(a.name || '').trim().replace(/\s+/g, '');
      const n = Math.min(Math.max(Number(a.days) || 1, 1), name ? 31 : 14) || 1, nn = name && !a.exact ? Math.max(n, 14) : n;
      const isos = Array.from({length: nn}, (_, i) => chatAddDays(d0, i));
      const ok = await chatLoadTeam(isos);
      if (!ok) return {ok: false, text: '직원 근태 자료를 읽지 못했습니다. 잠시 뒤 다시 시도하거나 일정 달력에서 확인해 주세요.'};
      const mks = [...new Set(isos.map(i => i.slice(0, 7).replace('-', '')))];
      const known = new Set(), allDeptsSet = new Set();
      for (const mk of mks) {
        const tm = S.team[mk];
        for (const r of (tm && tm.rows) || []) { known.add(r.name); if (r.dept) allDeptsSet.add(r.dept); }
        for (const d of (tm && tm.cal && tm.cal.depts) || []) if (d) allDeptsSet.add(d);
      }
      if (name && ![...known].some(k => k.includes(name))) return {ok: true, text: `“${name}” 님을 직원 근태 자료에서 찾지 못했습니다. 이름을 확인해 주세요.`, data: {found: false}};
      const allDepts = [...allDeptsSet].sort((x, y) => x.localeCompare(y, 'ko'));
      const mineDept = (typeof myDept === 'function' && myDept()) || '';
      const reqDept = String(a.dept || '').trim();
      let dm;
      if (!name && reqDept) {
        if (/^(all|전체|전체\s*부서|전\s*부서|전\s*직원|재단\s*전체)$/i.test(reqDept)) {
          dm = {mode: 'all', depts: [], all: true, label: '전체 부서', match: () => true};
        } else {
          const exact = allDepts.find(d => d === reqDept);
          const sub = exact ? [exact] : allDepts.filter(d => d.includes(reqDept));
          if (sub.length > 1) return {ok: true, text: `“${reqDept}”에 해당하는 부서가 여러 곳입니다: ${sub.slice(0, 6).join(', ')}. 부서 이름을 정확히 알려 주세요.`, data: {count: 0, depts: sub}};
          const picked = sub[0] || reqDept;
          dm = {mode: 'pick', depts: [picked], all: false, label: picked, match: d => d === picked};
        }
      } else if (!name) {
        dm = typeof teamDeptMatch === 'function'
          ? teamDeptMatch(allDepts)
          : {mode: 'mine', depts: mineDept ? [mineDept] : [], all: !mineDept, label: mineDept || '우리 부서', match: d => !mineDept || d === mineDept};
      }
      const hits = [], seenHit = new Set();
      for (const iso of isos) {
        const d8 = iso.replace(/-/g, ''), tm = S.team[d8.slice(0, 6)];
        for (const x of (tm && tm.cal && tm.cal.byDate[d8]) || []) {
          if (x.kind === 'ot') continue;
          if (name ? !String(x.name).includes(name) : !dm.match(x.dept)) continue;
          const hk = [iso, x.name, x.dept, x.label, x.time].join('|'); if (seenHit.has(hk)) continue; seenHit.add(hk);
          hits.push({iso, name: x.name, dept: x.dept, kind: x.kind === 'leave' ? '휴가' : x.kind === 'trip' ? '출장·교육' : '', label: x.label, time: x.time || '', place: x.place || '', reason: x.reason || '', pending: !!(x.info && x.info.pending)});
        }
      }
      const KW = {trip: /출장|외근/, leave: /휴가|연차|반차|보상|대체|병가|공가|경조/, edu: /교육|연수|훈련/}[a.kind], kName = {trip: '출장', leave: '휴가', edu: '교육'}[a.kind] || '';
      if (KW) for (let i = hits.length - 1; i >= 0; i--) if (!KW.test(hits[i].label)) hits.splice(i, 1);
      const span = nn === 1 ? chatMd(d0) : `${chatMd(d0)}~${chatMd(isos[isos.length - 1])}`;
      const short = (x, n) => { x = String(x || ''); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
      const plannedGap = !name && isos.some(iso => iso >= today()) && typeof R.attScopeMissingPlanned === 'function' && mks.some(mk => {
        const tm = S.team[mk];
        return tm && tm.cal && R.attScopeMissingPlanned({mode: dm.all ? 'all' : dm.mode, depts: dm.depts}, {myDept: mineDept, plannedDepts: tm.plannedDepts || [], allDepts});
      });
      const gapTail = plannedGap ? '\n참고: 오늘·예정 근태 신청은 그룹웨어 조회 권한에 따라 우리 부서만 보일 수 있습니다(지난 날 기록은 선택한 부서 포함).' : '';
      if (!hits.length) return {ok: true, text: (name ? `${span}${nn === 1 ? '에' : ' 사이에'} “${name}” 님의 휴가·출장·교육 일정이 없습니다.${a.exact ? ' (그룹웨어에 공유된 근태만 볼 수 있어, 개인 일정은 알 수 없습니다)' : ''}` : `${span}에 ${dm.label || '우리 부서'}에서 ${kName ? kName + ' 일정이 있는' : '휴가·출장·교육으로 자리를 비우는'} 직원이 없습니다.`) + gapTail, data: {count: 0}};
      if (name) {
        const first = hits[0];
        const head = hits.length === 1 ? `${name} 님은 ${chatMd(first.iso)} ${first.label}${first.time ? ' ' + first.time : ''}${first.place ? ', ' + short(first.place, 30) : ''} 일정이 있습니다.` : `${name} 님의 일정은 ${hits.length}건이고, 가장 가까운 것은 ${chatMd(first.iso)} ${first.label}${first.time ? ' ' + first.time : ''}입니다.`;
        const items = hits.slice(0, 20).map(h => ({title: `${chatMd(h.iso)} ${h.label}${h.time ? ' ' + h.time : ''}`, sub: [h.place, short(h.reason, 40)].filter(Boolean).join(' · '), badge: h.pending ? '결재 중' : '', tone: 'info'}));
        const llmHead = maskExtNames ? head.replaceAll(name, '대상 직원') : head;
        return {ok: true, text: head, llm: `${llmHead} ${hits.slice(0, 12).map(h => `${chatMd(h.iso)} ${h.label}${h.time ? ' ' + h.time : ''}`).join('; ')}`, data: {count: hits.length},
          cards: [{type: 'list', title: `${name} 님 일정`, items, more: Math.max(0, hits.length - 20)}, {type: 'nav', label: '일정 달력에서 크게 보기', view: 'calendar'}]};
      }
      // 이름이 없으면 같은 일정(날짜·종류·시간·장소·사유)을 한 줄로 묶는다
      const showDept = dm.all || dm.depts.length > 1 || (dm.depts.length === 1 && dm.depts[0] !== mineDept);
      const groups = new Map();
      for (const h of hits) { const k = [h.iso, h.kind, h.label, h.time, h.place, h.reason].join('|'); const g = groups.get(k) || {...h, people: []}; g.people.push({name: h.name, dept: h.dept}); groups.set(k, g); }
      const gl = [...groups.values()], multiDay = nn > 1;
      const head = `${span} ${dm.label || '우리 부서'} ${kName ? kName + (kName === '휴가' ? '는' : '은') : '자리 비움은'} ${new Set(hits.map(h => `${h.name}|${h.dept}`)).size}명, ${gl.length}개 일정입니다.`;
      const whoOf = g => g.people.map(p => (showDept && p.dept ? `${p.name}(${p.dept})` : p.name)).join('·');
      const line = g => `${whoOf(g)} — ${multiDay ? chatMd(g.iso) + ' ' : ''}${g.label}${g.time ? ' ' + g.time : ''}${g.place ? ' · ' + short(g.place, 24) : ''}`;
      const pMap = new Map();
      const alias = nm => { if (!maskExtNames) return nm; if (!pMap.has(nm)) pMap.set(nm, `직원${pMap.size + 1}`); return pMap.get(nm); };
      return {ok: true, text: head + '\n' + gl.slice(0, 8).map(g => '• ' + line(g)).join('\n') + (gl.length > 8 ? `\n외 ${gl.length - 8}개 일정` : '') + gapTail, llm: `${head} ${gl.slice(0, 10).map(g => `${g.people.map(p => alias(p.name)).join('·')} ${multiDay ? chatMd(g.iso) + ' ' : ''}${g.label}${g.time ? ' ' + g.time : ''}`).join('; ')}`, data: {scope: dm.label, people: new Set(hits.map(h => `${h.name}|${h.dept}`)).size, events: gl.length},
        cards: [{type: 'list', title: '자세한 내용', items: gl.slice(0, 20).map(g => ({title: `${whoOf(g)} ${g.label}`, sub: [multiDay ? chatMd(g.iso) : '', g.time, short(g.place, 30), short(g.reason, 36)].filter(Boolean).join(' · '), badge: g.pending ? '결재 중' : '', tone: 'info'})), more: Math.max(0, gl.length - 20)}, {type: 'nav', label: '일정 달력에서 크게 보기', view: 'calendar'}]};
    },
  });

  chatRegisterTool({
    name: 'lookup_person', label: '직원 찾기', kind: 'read',
    description: '직원의 부서·직급·전화·이메일을 찾는다(조직도 검색). name은 한글 이름.',
    params: {type: 'object', properties: {name: {type: 'string'}}, required: ['name']},
    run: async a => {
      const q = String(a.name || '').trim();
      if (q.length < 2) return {ok: false, text: '찾을 직원 이름을 알려 주세요. 예) 직원 이름 + 전화번호'};
      let res; try { res = await GW.search(q, {types: ['person'], pageSize: 5}); } catch (e) { return {ok: false, text: '직원 검색에 실패했습니다: ' + String(e.message || e).slice(0, 80)}; }
      const g = res.groups.person, list = (g && g.items) || [];
      if (!list.length) return {ok: true, text: `“${q}” 님을 조직도에서 찾지 못했습니다. 이름을 확인해 주세요.`, data: {count: 0}};
      const one = x => `${x.name} ${x.duty || x.position || ''} · ${x.dept || ''}`.replace(/\s+/g, ' ').trim();
      const text = list.length === 1 ? `${one(list[0])}${list[0].tel ? ' · 전화 ' + list[0].tel : ''}${list[0].email ? ' · ' + list[0].email : ''}` : `“${q}”로 ${list.length}명이 검색됩니다.\n` + list.slice(0, 4).map(x => '• ' + one(x) + (x.tel ? ' · ' + x.tel : '')).join('\n');
      return {ok: true, text, llm: `조직도에서 ${list.length}명 찾음: ${list.slice(0, 4).map(one).join('; ')}`, data: {count: list.length},
        cards: [{type: 'list', title: '조직도 검색 결과', items: list.slice(0, 5).map(x => ({title: `${x.name} ${x.duty || x.position || ''}`.trim(), sub: [x.dept, x.tel, x.email].filter(Boolean).join(' · '), tone: 'info'}))}]};
    },
  });

  // "12월 30일에 몇 시에 퇴근했어?" → 그날의 출퇴근 기록. 읽지 못했으면 오늘 기록으로 대신하지 않는다.
  async function chatDayRecord(iso) {
    const nav = [{type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'}], same = chatSameUser(), d8 = iso.replace(/-/g, '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso)) || iso > today()) return {ok: false, text: '출퇴근 기록은 오늘까지의 날짜만 확인할 수 있습니다.', cards: nav};
    const day = `${iso.slice(0, 4) === today().slice(0, 4) ? '' : iso.slice(0, 4) + '년 '}${chatMd(iso)}`, hm = v => (/^\d{4}$/.test(v || '') && v !== '0000' ? v.slice(0, 2) + ':' + v.slice(2) : '');
    let rows; try { rows = await GW.attendanceDays({from: d8, to: d8}); } catch (e) { return {ok: false, text: `${day} 출퇴근 기록을 읽지 못해 확인할 수 없습니다.`, cards: nav}; }
    if (!same()) return {ok: false, text: CHAT_SWITCHED};
    const r = (Array.isArray(rows) ? rows : []).find(x => x && x.date === d8), c = r && hm(r.come), l = r && hm(r.leave);
    if (!c && !l) return {ok: !!r, text: `${day} 출근·퇴근 기록은 확인되지 않습니다.${r && r.item ? ` 그날 근태는 ${r.item}입니다.` : ''}`, data: {count: 0}, cards: nav};
    return {ok: true, text: `${day} 기록은 출근 ${c || '확인되지 않음'}, 퇴근 ${l || '확인되지 않음'}입니다.${r.item ? ` 그날 근태는 ${r.item}입니다.` : ''}`, data: {count: 1}, cards: nav};
  }
  chatRegisterTool({
    name: 'get_my_attendance', label: '내 근태 확인', kind: 'read',
    description: '내 남은 연차와 이번 달(또는 month=YYYY-MM) 시간외·휴일근무 신청일 중 지문 확인이 필요한 날짜(평일 시간외는 퇴근 지문, 근무일이 아닌 날의 시간외는 출근·퇴근 지문). 그 밖의 날 출근 지문 누락은 판정하지 않는다. date(YYYY-MM-DD, 오늘 이전)를 주면 그날의 출근·퇴근 시각만 답한다.',
    params: {type: 'object', properties: {month: {type: 'string'}, date: {type: 'string'}}},
    run: async (a, ctx) => {
      if (!S.a || !S.raw) return chatNotReady();
      if (a.date) return chatDayRecord(String(a.date));
      const p = R.kstNow(new Date()), thisM = p.date.slice(0, 7);
      const m = /^\d{4}-\d{2}$/.test(String(a.month || '')) ? a.month : thisM, mm = m.replace('-', '');
      const last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(), t8 = p.date.replace(/-/g, '');
      const to = `${mm}${String(last).padStart(2, '0')}`;
      let rows = [];
      try { rows = await GW.attendanceDays({from: mm + '01', to: to > t8 ? t8 : to}); } catch (e) { return {ok: false, text: '근태 자료를 읽지 못했습니다: ' + String(e.message || e).slice(0, 80)}; }
      const lv0 = S.raw.data?.leave && chatModuleOk('leave') && S.raw.data.leave, lv = lv0 && !(typeof R.leaveUngranted === 'function' && R.leaveUngranted(lv0)) ? lv0 : null, at = S.raw.data?.attendance;
      const ot = at && at.overtime;
      const cutoff = new Date(Date.UTC(+p.date.slice(0, 4), +p.date.slice(5, 7) - 1, +p.date.slice(8, 10) - 150)).toISOString().slice(0, 10).replace(/-/g, '');
      if (!ot || !ot.me || !Array.isArray(ot.apps) || ot.appsError || (m === thisM && (!Array.isArray(ot.days) || ot.daysError)) || mm + '01' < cutoff || m > thisM) return {ok: false, text: '시간외·휴일근무 신청 또는 지문 자료를 확인할 수 없어 누락 여부를 판단할 수 없습니다.'};
      const an = R.attendanceAnomalies(m === thisM ? ot.days : rows, {apps: ot.apps, me: ot.me, daysError: m === thisM ? ot.daysError : '', appsError: ot.appsError, resolved: (S.settings && S.settings.whMarks) || {}}).filter(x => x.date.startsWith(mm));
      const bits = [];
      if (lv) bits.push(`남은 연차는 ${fmtDays(lv.remaining)}입니다(받은 ${fmtDays(lv.granted)}, 쓴 ${fmtDays(lv.used)}) · ${leaveTypesText(lv)}`);
      bits.push(m === thisM ? '시간외·휴일근무 지문 확인은 신청일 기준 최근 150일 내 신청과 어제까지의 자료 기준입니다' : '시간외 신청은 신청일 기준 최근 150일 이내 자료입니다');
      bits.push(an.length ? `${Number(m.slice(5))}월에 시간외·휴일근무 신청일 중 지문 확인이 필요한 날이 ${an.length}일 있습니다` : `${Number(m.slice(5))}월에 조회된 시간외·휴일근무 신청일 중 지문 확인이 필요한 날은 없습니다`);
      if (/(지문|안\s*찍|누락|빠진)/.test((ctx && ctx.userText) || '') && !R.chatParseDate((ctx && ctx.userText) || '', new Date())) { const md8 = d => `${+d.slice(4, 6)}/${+d.slice(6, 8)}`; return {ok: true, text: an.length ? `${Number(m.slice(5))}월에 지문 확인이 필요한 날은 ${an.length}일입니다: ${an.map(x => `${md8(x.date)}(${x.item || '시간외'})`).join(', ')}.\n승인된 시간외 신청이 있는데 신청 종료 뒤의 퇴근 지문이 조회되지 않은 날입니다. 출근 지문 누락은 판정하지 않습니다.` : `${Number(m.slice(5))}월에 시간외 신청일 중 퇴근 지문 확인이 필요한 날은 없습니다. 출근 지문 누락은 판정하지 않습니다.`, data: {count: an.length}, cards: [{type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'}]}; } // v1.7.0
      // 특정 날짜를 물었으면 그날이 확인 대상인지 먼저 답한다(v0.86.0)
      const asked = /지문|퇴근|출근|근태/.test((ctx && ctx.userText) || '') ? R.chatParseDate(ctx.userText, new Date()) : null;
      if (asked && asked.date && asked.date.slice(0, 7) === m) {
        const d8 = asked.date.replace(/-/g, ''), hit = an.find(x => x.date === d8), md = `${+asked.date.slice(5, 7)}월 ${+asked.date.slice(8, 10)}일`; // '일은'으로 끝나 조사가 맞는다
        const applied = (ot.apps || []).some(x => x && String(x.startDt || '') === d8 && String(x.empCd || '') === String(ot.me) && String(x.approState) === '1' && /연장근무|휴일근무|조기근무|시간외/.test([x.atNm, x.atItemNm].join(' ')));
        bits.unshift(hit ? `${md}은 승인된 시간외(${hit.item || '연장근무'}) 신청이 있는데 ${(hit.missing || ['퇴근']).join('·')} 지문이 조회되지 않아 확인 대상입니다${hit.nonWork && !/연장근무/.test(hit.item || '') ? '(근무일이 아닌 날이라 출근·퇴근 지문을 모두 봅니다)' : ''}` : asked.date >= p.date ? `${md}은 아직 지나지 않아 퇴근 지문을 판단하지 않습니다` : `${md}은 현재 확인 대상이 아닙니다(${applied ? '퇴근 지문 기록이 있거나 판정 기준을 충족합니다' : '그날의 승인된 시간외 신청이 조회되지 않았습니다'})`);
      }
      return {ok: true, text: bits.join('. ') + '.', data: {remaining_leave: lv ? fmtDays(lv.remaining) : '', anomalies: an.length},
        cards: [{type: 'kpi', items: [{label: '남은 연차', value: lv ? fmtDays(lv.remaining) : '-', tone: 'info'}, {label: '지문 확인 필요한 날', value: an.length, tone: an.length ? 'urgent' : 'ok'}]}, ...(an.length ? [{type: 'list', title: '시간외·휴일근무 지문 확인', items: an.slice(0, 8).map(x => ({title: `${ymd8(x.date).slice(5).replace('-', '/')} ${x.item || ''}`.trim(), sub: '시간외 신청일의 퇴근 지문 기록을 확인해 주세요', tone: 'urgent'}))}] : []), {type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'}]};
    },
  });

  chatRegisterTool({
    name: 'search_documents', label: '문서·메일 검색', kind: 'read',
    description: '결재문서·메일·게시판을 제목 중심으로 검색한다(본문은 보여주지 않는다). scope: all | approval | mail | notice.',
    params: {type: 'object', properties: {query: {type: 'string'}, scope: {type: 'string', enum: ['all', 'approval', 'mail', 'notice']}}, required: ['query']},
    run: async a => {
      // v1.5.0: "지난달·이번 주·올해" 같은 기간 낱말은 검색어에서 빼고 날짜 범위로 건다
      const PER = /(지난\s*달|저번\s*달|이번\s*달|지난\s*주|저번\s*주|이번\s*주|올해|작년|지난해|\d{1,2}\s*월(?!\s*\d)|상반기|하반기)(?:에|의)?/g, per = (String(a.query || '').match(PER) || [])[0] || '';
      const pr = per && typeof R.cuPeriod === 'function' ? R.cuPeriod(per.replace(/(에|의)$/, ''), today()) : null;
      const q = String(a.query || '').replace(PER, ' ').replace(/(어디\s*있[가-힣]*|어딨[가-힣]*|\?)/g, ' ').replace(/\s+/g, ' ').trim();
      if (q.length < 2) return {ok: false, text: '검색어를 두 글자 이상 알려 주세요. 예) 월간업무보고 검색'};
      const types = {approval: ['doc'], mail: ['mail'], notice: ['board']}[a.scope] || (/(건의|결의|기안|보고|계획|공문|협조|알림)/.test(q) ? ['doc'] : ['doc', 'mail', 'board']);
      let res; try { res = await GW.search(q, {types, pageSize: 5, ...(pr && pr.from ? {from: pr.from, to: pr.to} : {})}); } catch (e) { return {ok: false, text: '검색하지 못했습니다: ' + String(e.message || e).slice(0, 80)}; }
      const cards = [], data = {}, listItems = [];
      const add = (key, title, f) => { const g = res.groups[key]; if (!g || !g.items.length) return; data[key] = g.items.slice(0, 5).map(x => f(x).title); for (const x of g.items.slice(0, 5)) listItems.push({itemId: x.docId ? `doc:search:${x.docId}` : x.uid ? `mail:search:${x.uid}` : '', title: f(x).title, uid: x.uid || '', url: x.url || '', type: key, docNo: x.docNo || '', date: String(x.date || '').slice(0, 10)}); cards.push({type: 'list', title: `${title} ${g.total}건`, items: g.items.slice(0, 5).map(f), more: Math.max(0, g.total - 5)}); };
      add('doc', '결재문서', x => ({title: x.title || '(제목 없음)', sub: [x.docNo, ymd8(x.date)].filter(Boolean).join(' · ')}));
      add('mail', '메일', x => ({title: x.subject || '(제목 없음)', sub: x.from || ''}));
      add('board', '게시판', x => ({title: x.title || '(제목 없음)', sub: String(x.date || '').slice(0, 10)}));
      if (!cards.length) return {ok: true, text: `“${q}”${pr && pr.label ? `(${pr.label})` : ''}에 해당하는 결과가 없습니다. 검색어나 범위를 바꿔 보세요.`, data: {count: 0}};
      // 본문은 일반 답변이나 AI 도구 응답이 아닌 확인 후 카드에만 표시한다.
      const docRows = (res.groups.doc && res.groups.doc.items || []).slice(0, 3);
      for (const x of docRows) {
        const docNo = String(x.docNo || '').trim(), title = String(x.title || '').trim(), dt = ymd8(x.date);
        if (!docNo && !title) continue;
        cards.push({type: 'confirm', variant: 'mail', risk: 'low', title: title || '(제목 없음)',
          meta: [docNo || '문서번호 미상', dt].filter(Boolean).join(' · '), badge: '색인 미리보기', badgeTone: 'info',
          warn: '열람 기록 없음 · 외부 AI 미전송', confirmLabel: '본문 보기', cancelLabel: '닫기',
          onConfirm: async () => {
            try {
              const r = await GW.docPreview({docNo, title});
              if (!r || !r.found) return {ok: false, text: r && r.reason === 'ambiguous' ? '동일한 문서를 하나로 특정할 수 없습니다. 문서번호로 다시 검색해 주세요.' : r && r.reason === 'incomplete' ? '검색 범위를 완전히 확인하지 못해 본문을 표시하지 않았습니다.' : '검색 색인에서 문서 본문을 찾지 못했습니다. 권한이나 색인 범위를 확인해 주세요.'};
              const body = String(r.text || '').trim();
              if (!body) return {ok: false, text: '검색 색인에 표시할 본문이 없습니다. 원문 전체가 없다는 뜻은 아닙니다.'};
              const highlights = typeof R !== 'undefined' && R && typeof R.mailHighlights === 'function' ? R.mailHighlights(body).slice(0, 3) : [];
              const deadlines = typeof R !== 'undefined' && R && typeof R.extractAllDeadlines === 'function' ? R.extractAllDeadlines(body, new Date()).slice(0, 3).map(d => ({date: d.date, dday: d.dday})) : [];
              const amounts = typeof R !== 'undefined' && R && typeof R.cuAmounts === 'function' ? R.cuAmounts(body).slice(0, 2).map(a => ({won: a.won, label: a.label || ''})) : [];
              return {ok: true, text: '색인 본문 열람 완료', cards: [{type: 'mailBody', kind: 'doc', sensitive: true, cid: 'doc:' + (docNo || title.slice(0, 24)), subject: title || '(제목 없음)', docNo, date: dt, url: String(x.url || ''), text: body, highlights, deadlines, amounts}]};
            } catch { return {ok: false, text: '문서 색인을 조회하지 못했습니다. 권한과 연결 상태를 확인해 주세요.'}; }
          }});
      }
      cards.push({type: 'nav', label: '통합검색에서 더 보기', view: 'search', v: q});
      const total = Object.values(res.groups).reduce((s, g) => s + (g.total || 0), 0);
      return {ok: true, text: `“${q}” 검색 결과는 모두 ${total}건입니다. 제목과 문서별 본문 확인 카드를 보여 드립니다.`, data: {total, titles: data, items: listItems}, cards};
    },
  });

  function chatBudgetDeadline() {
    if (typeof R.budgetDeadline !== 'function' || typeof R.kstNow !== 'function') return null;
    const p = R.kstNow(new Date());
    return R.budgetDeadline(p, typeof R.workHoursKrHolidays === 'function' ? R.workHoursKrHolidays(`${p.y}0101`, `${p.y}1231`) : []);
  }
  chatRegisterTool({
    name: 'get_budget', label: '예산 확인', kind: 'read',
    description: '예산 집행 현황(지정 사업 또는 관심 사업의 예산·집행·잔액·집행률)을 알려주고 예산 화면으로 안내한다.',
    params: {type: 'object', properties: {project: {type: 'string'}}},
    run: async a => {
      if (!S.a) return chatNotReady();
      const dl = typeof chatBudgetDeadline === 'function' ? chatBudgetDeadline() : null, projects = (typeof budgetPinned === 'function' ? budgetPinned(S.a.budget && S.a.budget.projects) : S.a.budget && S.a.budget.projects || []).filter(p => !p.wait);
      const flat = s => String(s || '').replace(/\s+/g, '').toLowerCase(), q = flat(a.project);
      // 세목은 이름만으로 겹칠 수 있어 '단위사업 이름 + 세목 이름'으로도 찾는다. 사업 코드를 그대로 말하면 그 사업 전체를 답한다.
      const fits = p => flat(p.project).includes(q) || flat(p.label).includes(q) || (!!p.hn && (flat(p.hn + p.label).includes(q) || (q.includes(flat(p.hn)) && q.includes(flat(p.label)))));
      const code = q && projects.find(p => !p.error && flat(p.project) === q && p.total);
      let matches = code ? [code.filter ? {...code, filter: '', label: '사업 전체', rows: []} : code] : q ? projects.filter(p => !p.error && fits(p)) : projects.filter(p => !p.error);
      if (q && matches.length > 1 && typeof R.budgetInside === 'function') { const inside = R.budgetInside(matches); matches = matches.filter((p, i) => !inside[i]); } // 단위사업과 그 세목이 함께 맞으면 단위사업으로 답한다
      if (q && matches.length > 1) return {ok: false, text: `일치하는 관심 사업이 여러 개입니다: ${matches.slice(0, 5).map(p => (p.label || p.filter || p.project) + (p.hn ? ` (${p.hn})` : '')).join(', ')}. ${matches.some(p => p.hn) ? '단위사업 이름과 함께' : '구분되는 이름으로'} 알려 주세요.`};
      const hit = matches.length === 1 ? matches[0] : null;
      const top = hit && (hit.filter ? (hit.rows || []).find(r => r.code === hit.filter) : hit.total);
      if (hit && top) {
        const nm = hit.label || hit.filter || hit.project;
        const subs = hit.rows.filter(r => r.level === '세' && r.code !== hit.filter).slice(0, 5);
        const topRate = bRateRead(top.executed, top.budget);
        const subTxt = subs.length ? '\n' + subs.map(r => `• ${r.name}: 집행 ${won(r.executed)}원 (${pct(bRateRead(r.executed, r.budget))}) / 잔액 ${won(r.balance)}원`).join('\n') : '';
        return {ok: true, text: `${nm}(${hit.project}) 예산 ${won(top.budget)}원 · 집행 ${won(top.executed)}원(${pct(topRate)}) · 잔액 ${won(top.balance)}원입니다.${dl ? ` ${dl.label}.` : ''}${subTxt}`, llm: `예산 ${won(top.budget)}원 · 집행 ${won(top.executed)}원(${pct(topRate)}) · 잔액 ${won(top.balance)}원. ${dl ? dl.label + '.' : '회계마감 미확인.'} 계획 없는 잔액은 별도 확인 필요.`, data: {project: hit.project, name: nm, budget: top.budget, executed: top.executed, balance: top.balance, rate: topRate, details: subs.map(r => ({code: r.code, name: r.name, executed: r.executed, balance: r.balance, rate: bRateRead(r.executed, r.budget)}))}, cards: [{type: 'nav', label: '예산 집행 화면 열기', view: 'budget'}]};
      }
      // 관심 사업에서 못 찾은 이름은 재단 전체 사업의 예산 과목에서 찾는다.
      const qq = String(a.project || '').replace(/(예산|집행률?|잔액|현황|얼마나?|남았어?|남은|어때|알려\s*줘|보여\s*줘|확인|해\s*줘|좀|[?？])/g, ' ').replace(/\s+/g, ' ').trim();
      if (qq.length >= 2 && CHAT_TOOLS.has('search_budget')) return CHAT_TOOLS.get('search_budget').run({query: qq});
      const pinned = (S.settings.budget || []).map(b => b.label || b.project).filter(Boolean);
      return {ok: true, text: `${dl ? dl.label + '. ' : ''}${pinned.length ? `관심 사업: ${pinned.slice(0, 5).join(', ')}. ` : ''}사업별 집행액과 계획 없는 잔액은 예산 집행 화면에서 확인하세요.`, llm: `${dl ? dl.label : '회계마감 미확인'}, 관심 사업 ${pinned.length}개. 계획 없는 잔액 미확인.`, data: {pinned}, cards: [{type: 'nav', label: '예산 집행 화면 열기', view: 'budget'}]};
    },
  });

  chatRegisterTool({
    name: 'get_resource_status', label: '자원 예약 현황', kind: 'read',
    description: '공용차량(자원)의 해당 날짜 예약 현황과 09~18시 빈 시간.',
    params: {type: 'object', properties: {date: {type: 'string'}, kind: {type: 'string', enum: ['car', 'room', 'led']}, resource: {type: 'string'}}},
    run: async (a, ctx) => {
      if (typeof allowed === 'function' && !allowed('resource')) return {ok: false, text: '자원 예약 기능이 관리자 설정으로 꺼져 있습니다.'};
      // v1.28 축소: 차량이 아닌 자원의 예약 말(reserve_ask)은 그 종류 현황만 보이고, 대화에서 예약을 준비하지 않았다고 사실대로 덧붙인다.
      const r0 = await chatResStatus(a, ctx);
      if (!a.reserve_ask) return r0;
      const dIso = a.date && typeof chatDateArg === 'function' ? chatDateArg(a.date) : '';
      const nav = {type: 'nav', label: '자원 예약 화면 열기', view: 'resource', ...(dIso ? {v: `,${dIso.replace(/-/g, '')}`} : {})}, cards = r0.cards || [];
      return {...r0, text: `회의실 등 차량이 아닌 자원은 여기서 예약을 준비하지 않습니다. 자원 예약 화면에서 예약해 주세요. ${r0.text || ''}`.trim(), cards: cards.some(c => c && c.type === 'nav') ? cards : [...cards, nav]};
    },
  });
  async function chatResStatus(a, ctx) {
      const iso = chatDateArg(a.date);
      if (!iso) return {ok: false, text: '날짜를 알아보지 못했습니다. 예) 내일, 11/20'};
      const d8 = iso.replace(/-/g, '');
      try {
        const list = ((resState().list) || await GW.resourceList()).filter(r => r.useYn !== 'N');
        const kindArg = a.kind === 'room' || a.kind === 'led' ? a.kind : 'car', pk0 = R.resPick(list, kindArg);
        if (pk0.kind !== 'car' && !pk0.of.length) return {ok: true, text: `그룹웨어 자원 예약에는 ${pk0.label}이 등록되어 있지 않아 비어 있는지 확인할 수 없습니다. 등록된 자원: ${list.map(r => r.name).join(', ') || '없음'}.`, data: {count: 0, resources: list.map(r => r.name)}, cards: [{type: 'nav', label: '자원 예약 화면 열기', view: 'resource'}]};
        if (!pk0.of[0]) return {ok: false, text: '자원 목록에서 차량을 찾지 못했습니다. 자원 예약 화면에서 직접 확인해 주세요.', cards: [{type: 'nav', label: '자원 예약 화면 열기', view: 'resource'}]};
        const ut = String((ctx && ctx.userText) || ''), fl = s => String(s || '').replace(/\s+/g, '').toLowerCase();
        const exact = ut ? pk0.of.filter(r => fl(ut).includes(fl(r.name))) : [];
        const rx = !a.resource && exact.length !== 1 && ut && R.chatResourceAsk ? R.chatResourceAsk(ut) : null;
        const hint = a.resource || (exact.length === 1 ? exact[0].name : rx && !rx.neg && (!rx.kind || rx.kind === kindArg) ? rx.resource : '');
        const pk = hint || ut ? R.resPick(list, kindArg, hint, rx ? rx.keep : ut, rx && rx.drop) : pk0;
        const one = pk.pool.length === 1 && pk.pool.length < pk0.of.length, car = one ? pk.pool[0] : pk0.of[0], targets = one ? [car] : pk0.of.slice(0, 6);
        let all = await GW.resourceBookings({from: d8, to: d8, resSeqs: targets.map(r => r.resSeq)}), noSeq = false;
        if (targets.length > 1 && all.some(b => !b.resSeq && R.bookingSpanOnDay(b, d8))) { all = await GW.resourceBookings({from: d8, to: d8, resSeqs: [car.resSeq]}); noSeq = true; }
        const shown = noSeq ? [car] : targets;
        const ofRes = r => all.filter(b => (!b.resSeq ? shown.length === 1 : String(b.resSeq) === String(r.resSeq)) && R.bookingSpanOnDay(b, d8)).sort((x, y) => x.start.localeCompare(y.start));
        const fmt = (r, d, head) => { const f = R.freeSlots(d, d8); return `${head ? `${r.name} ${chatMd(iso)}` : `• ${r.name}`}: 예약 ${d.length}건${d.length ? '(' + d.map(b => `${b.start.slice(8, 10)}:${b.start.slice(10)}~${b.end.slice(8, 10)}:${b.end.slice(10)}`).join(', ') + ')' : ''}. 비어 있는 시간은 ${f.length ? f.map(x => `${x.start}~${x.end}`).join(', ') + '입니다' : '없습니다'}.`; };
        const day = ofRes(car), free = R.freeSlots(day, d8), nm = car.name, rest = !one ? pk0.of.length - shown.length : 0;
        const tail = noSeq ? [`나머지 ${rest}개 ${pk0.label}(${pk0.of.slice(1, 6).map(r => r.name).join(', ')})은 예약 구분 정보가 없어 자원 예약 화면에서 확인해 주세요.`] : rest > 0 ? [`외 ${rest}개 ${pk0.label}은 자원 예약 화면에서 확인해 주세요.`] : [];
        const text = [fmt(car, day, true), ...shown.slice(1).map(r => fmt(r, ofRes(r), false)), ...tail].join('\n');
        const llm = `${pk0.label} ${shown.length}곳(${iso}): 첫 자원 예약 ${day.length}건, 빈 시간 ${free.length ? free.map(f => `${f.start}~${f.end}`).join(', ') : '없음'}.`;
        return {ok: true, text, llm, data: {resource: nm, date: iso, bookings: day.length, free: free.map(f => `${f.start}~${f.end}`)}, cards: [{type: 'timeline', title: `${nm} ${chatMd(iso)} 예약`, items: day.map(b => ({from: b.start.slice(8, 10) + ':' + b.start.slice(10), to: b.end.slice(8, 10) + ':' + b.end.slice(10), label: (b.title || '예약') + (b.who ? ' · ' + b.who : '')}))}, {type: 'nav', label: '자원 예약 화면 열기', view: 'resource', v: `${car.resSeq},${d8}`}]};
      } catch (e) { return {ok: false, text: '자원 현황을 읽지 못했습니다: ' + String(e.message || e).slice(0, 80)}; }
  }

  chatRegisterTool({
    name: 'open_view', label: '화면 열기', kind: 'read',
    description: 'GW 비서의 화면을 연다. view: home, today(할 일 목록), approval, mail, docs(문서 찾기), search(통합검색), board, calendar, gcal, gsync(구글 동기화), budget, attendance, resource, overview, report, settings.',
    params: {type: 'object', properties: {view: {type: 'string'}}, required: ['view']},
    run: async a => {
      const v = VIEWS.find(x => x.id === a.view);
      if (!v) return {ok: false, text: '열 수 있는 화면 이름이 아닙니다.'};
      if (go(v.id) === false) return {ok: false, text: '작성 중인 화면이 있어 이동하지 않았습니다.'};
      return {ok: true, text: `“${v.label}” 화면을 열었습니다.`};
    },
  });

  chatRegisterTool({
    name: 'open_item', label: '항목 열기', kind: 'read',
    description: '할 일 목록 또는 직전 검색 결과 항목(itemId, key 또는 index)을 열어 상세를 보여준다.',
    params: {type: 'object', properties: {itemId: {type: 'string'}, key: {type: 'string'}, index: {type: 'number'}}},
    run: async a => {
      const id = a.itemId || a.key || '';
      // 번호는 직전에 보여 준 목록(검색·공지·메일 등)을 먼저 가리킨다. 목록이 없을 때만 할 일 순서로 본다.
      const last = (chatState().ctx && chatState().ctx.lastItems) || [];
      const byIndex = a.index ? last[Number(a.index) - 1] : null;
      const x = (id && S.a && S.a.actions.find(t => t.key === id)) || (!byIndex && a.index && S.a && mineVisible()[Number(a.index) - 1]);
      if (x) {
        if (go('today') === false) return {ok: false, text: '작성 중인 화면이 있어 이동하지 않았습니다.'};
        selectAction(x.key);
        return {ok: true, text: `“${x.title}” 항목을 열었습니다.`};
      }
      const sHit = (id && last.find(t => t.itemId === id)) || byIndex;
      if (sHit && sHit.url) {
        if (!String(sHit.url).startsWith(location.origin + '/')) return {ok: false, text: '안전하지 않은 원문 주소라 열지 않았습니다.'};
        if (openUrl(sHit.url, {title: sHit.title}) === false) return {ok: false, text: '작성 중인 화면이 있어 열지 않았습니다.'};
        return {ok: true, text: `“${sHit.title}” 화면을 열었습니다.`};
      }
      if (sHit) { const view = sHit.type === 'mail' ? 'mail' : sHit.type === 'doc' ? 'approval' : ''; return {ok: false, text: `“${sHit.title}”은(는) 대화에서 바로 열 수 없는 항목입니다. 해당 화면에서 확인해 주세요.`, cards: view ? [{type: 'nav', label: view === 'mail' ? '메일 화면 열기' : '결재·문서유통 화면 열기', view}] : []}; }
      return {ok: false, text: '해당 항목을 찾지 못했습니다. 먼저 "할 일 보여줘"로 목록을 확인해 보세요.'};
    },
  });

  chatRegisterTool({
    name: 'check_sent_reply', label: '보낸메일 답장 확인', kind: 'read',
    description: '받은 메일에 대해 보낸메일함에 같은 제목의 답장 후보가 있는지 확인한다.',
    params: {type: 'object', properties: {query: {type: 'string'}, index: {type: 'number'}}},
    run: async a => {
      if (!S.a) return chatNotReady();
      const mails = mailActions();
      const q = String(a.query || '').trim();
      const toks = cmdKeywords(q);
      const x = (a.index && mails[Number(a.index) - 1]) || (toks.length ? mails.find(m => toks.every(k => String(m.title || '').replace(/\s+/g, '').includes(k))) || mails.find(m => toks.some(k => String(m.title || '').replace(/\s+/g, '').includes(k))) : null) || cmdSelectedMail() || mails[0];
      if (!x) return {ok: false, text: '확인할 메일을 찾지 못했습니다.'};
      const {subject, since} = mailRefOf(x);
      try {
        const r = await GW.findReply({subject, since});
        const cand = r && r.candidate;
        if (cand) return {ok: true, text: `보낸메일함에서 비슷한 제목의 메일을 찾았습니다: “${cand.subject}” (${cand.date || ''}${cand.to ? ' → ' + cand.to : ''}). 같은 스레드인지는 원문을 확인하세요.`, data: {found_candidate: true, subject: cand.subject, date: cand.date}};
        return {ok: true, text: `보낸메일함 최근 50건에서 “${subject}”와 같은 제목의 답장 후보를 찾지 못했습니다.`, data: {found_candidate: false}};
      } catch (e) { return {ok: false, text: '보낸메일함을 확인하지 못했습니다: ' + String(e.message || e).slice(0, 80)}; }
    },
  });

  // 조회를 시작한 계정이 그대로인지. 결과를 보이거나 복사하기 직전에 다시 본다.
  function chatSameUser() {
    const owner = typeof currentKey === 'undefined' ? '' : currentKey;
    return () => (typeof currentKey === 'undefined' || currentKey === owner) && (typeof getUserKey !== 'function' || getUserKey() === owner);
  }
  const CHAT_SWITCHED = '계정이 바뀌어 조회 결과를 버렸습니다. 다시 말씀해 주세요.';
  // '올해'·'작년 12월'·'작년 1월부터 3월' 같은 말 → 조회 기간. 오늘 뒤는 잘라 낸다. 다 알아듣지 못했거나 아직 오지 않은 기간은 null(일부만 답하지 않는다).
  function chatReportPeriod(raw) {
    const td = today(), t8 = td.replace(/-/g, ''), y0 = +td.slice(0, 4), m0 = +td.slice(5, 7), text = raw.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
    const yearOf = s => { const m = s.match(/(\d{4}) ?년/); return m ? +m[1] : /작년|지난 ?해/.test(s) ? y0 - 1 : /올해|금년|올 ?한 ?해/.test(s) ? y0 : 0; };
    const rg = text.match(/^((?:(?:작년|지난 ?해|올해|금년|\d{4} ?년) ?)?\d{1,2}|(?:이번|지난|저번) ?달) ?월? ?(?:부터|에서|[~∼–-]) ?(.*?) ?(?:까지)?$/);
    if (rg) {
      const end = /^(?:지금|오늘|현재|이제)?$/.test(rg[2]) ? '이번 달' : rg[2];
      if (!/^(?:(?:(?:작년|지난 ?해|올해|금년|\d{4} ?년) ?)?\d{1,2} ?월|(?:이번|지난|저번) ?달)$/.test(end)) return null;
      const at = s => (/달/.test(s) ? (/이번/.test(s) ? [y0, m0] : m0 === 1 ? [y0 - 1, 12] : [y0, m0 - 1]) : [yearOf(s), +s.match(/(\d{1,2})(?: ?월)?$/)[1]]);
      let [ya, ma] = at(rg[1]), [yb, mb] = at(end);
      if (ma < 1 || ma > 12 || mb < 1 || mb > 12) return null;
      if (!ya && !yb) { ya = ma > m0 || (ma <= mb && mb > m0) ? y0 - 1 : y0; yb = mb < ma ? ya + 1 : ya; } // 연도를 말하지 않으면 가장 가까운 지난 기간
      else if (!yb) yb = mb < ma ? ya + 1 : ya; else if (!ya) ya = ma > mb ? yb - 1 : yb;
      const from = R.cuPeriod(ma + '월', ya + '-12-31').from, to = R.cuPeriod(mb + '월', yb + '-12-31').to;
      if (from > to || from > t8) return null;
      return {from, to: to > t8 ? t8 : to, label: `${ya}년 ${ma}월~${yb === ya ? '' : yb + '년 '}${mb}월`, clip: to > t8};
    }
    const half = text.match(/^(?:(?:작년|지난 ?해|올해|금년|\d{4} ?년) ?)?(?:[1-4] ?분기|[상하]반기)(?: (?:전체|동안|업무|실적))*$/);
    if (half) {
      const yy = (text.match(/^(\d{4}) ?년/) || [])[1], p = yy ? R.cuPeriod('올해 ' + text.replace(/^\d{4} ?년 ?/, ''), yy + '-12-31') : R.cuPeriod(text, td);
      return p.from > t8 ? null : {from: p.from, to: p.to > t8 ? t8 : p.to, label: (yy && +yy !== y0 ? yy + '년 ' : '') + p.label, clip: p.to > t8};
    }
    const one = text.match(/^(?:(?:작년|지난 ?해|올해|금년|올 ?한 ?해|\d{4} ?년)(?: ?(\d{1,2}) ?월)?|(\d{1,2}) ?월|(?:이번|지난|저번) ?달|(?:이번|지난|저번) ?주)(?: (?:전체|동안|업무|실적))*$/);
    if (!one) return null;
    const mo = +(one[1] || one[2] || 0), y = yearOf(text);
    if ((one[1] || one[2]) && (mo < 1 || mo > 12)) return null;
    const p = y ? R.cuPeriod(mo ? mo + '월' : '올해', y === y0 && !mo ? td : y + '-12-31') : R.cuPeriod(text, td);
    if (p.from > t8) return null;
    return {from: p.from, to: p.to > t8 ? t8 : p.to, label: y && (mo || y !== y0) ? `${y}년${mo ? ` ${mo}월` : ''}` : p.label.replace(/\(.*\)/, '')};
  }
  chatRegisterTool({
    name: 'get_weekly_summary', label: '주간 실적 정리', kind: 'read',
    description: '이번 주(월~오늘) 또는 지난주(월~일)에 내가 상신한 결재문서로 주간 업무 실적을 정리한다. week: this | last, draft=true면 보고용 초안 문장을 함께 보여 준다. 달이나 해 단위는 period(올해·작년·지난달·이번 달·12월·2025년·작년 1월부터 3월)를 준다. KPI·예산 실적에는 쓰지 않는다.',
    params: {type: 'object', properties: {week: {type: 'string', enum: ['this', 'last']}, period: {type: 'string'}, draft: {type: 'boolean'}}},
    run: async a => {
      if (!S.raw) return chatNotReady();
      const per = a.period ? chatReportPeriod(String(a.period)) : null;
      if (a.period && !per) return {ok: false, text: '그 기간은 알아듣지 못해 정리하지 않았습니다. 올해, 지난달, 1월부터 3월처럼 말씀하시거나 보고 화면에서 시작일과 종료일을 골라 주세요.', cards: [{type: 'nav', label: '보고서 화면 열기', view: 'report'}]};
      const same = chatSameUser(), me = `${S.raw.principal?.deptName || ''} ${S.raw.principal?.name || ''}`.trim();
      try {
        // KST 기준 월요일부터. 지난주는 월~일 7일.
        const t0 = today(), dow = (new Date(t0 + 'T00:00:00Z').getUTCDay() + 6) % 7;
        const iso8 = s => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
        const mon = per ? iso8(per.from) : chatAddDays(t0, -dow - (a.week === 'last' ? 7 : 0)), end = per ? iso8(per.to) : a.week === 'last' ? chatAddDays(mon, 6) : t0;
        const sub = await GW.submittedRange({size: per ? 1000 : 100, from: mon.replace(/-/g, ''), to: end.replace(/-/g, '')});
        if (!same()) return {ok: false, text: CHAT_SWITCHED};
        const all = sub.docs || [], docs = all.filter(d => d.form !== '접수문서'), recvN = all.length - docs.length;
        const txt = R.weeklyReport({submitted: all, receipts: [], me, from: sub.from, to: sub.to, extraLines: typeof todoWeeklyFor === 'function' ? todoWeeklyFor(sub.from, sub.to) : []});
        const cut = (per && per.clip ? ' 아직 끝나지 않은 기간이라 오늘까지의 자료입니다.' : '') + (per && all.length >= 1000 ? ' 자료가 1,000건에서 잘려 앞부분이 빠졌을 수 있습니다.' : ''), long = /^□ .*(?:연간|기간) 업무 실적 \(\d{4}\./.test(txt), show = (a.draft || long) && docs.length;
        const span = `${per ? per.label : a.week === 'last' ? '지난주' : '이번 주'}(${+mon.slice(5, 7)}/${+mon.slice(8, 10)}~${+end.slice(5, 7)}/${+end.slice(8, 10)})`;
        const cards = [...(show ? [{type: 'note', tone: 'info', text: txt}] : []), {type: 'nav', label: '보고서 화면에서 초안 편집', view: 'report'}];
        if (a.draft && docs.length) { if (!same()) return {ok: false, text: CHAT_SWITCHED}; copyText(txt); }
        return {ok: true, text: `${span} 상신 문서는 ${docs.length}건${recvN ? `, 접수한 문서는 ${recvN}건` : ''}입니다.${cut}${a.draft && docs.length ? (/○ 처리한 할 일/.test(txt) ? ' 아래 초안을 복사해 두었습니다. 상신 문서와 끝낸 내 할 일로 만든 초안이라 회의·외부 활동 같은 실적은 직접 보태야 합니다.' : ' 아래 초안을 복사해 두었습니다. 상신 문서 목록만으로 만든 초안이라 회의·외부 활동 같은 실적은 직접 보태야 합니다.') : ''}\n` + (a.draft || long ? '' : docs.slice(0, 6).map(d => `• ${d.title} (${d.status || ''})`).join('\n')), llm: txt.slice(0, 1200), data: {count: docs.length, personal: +(txt.match(/^○ 복무 신청 (\d+)건/m) || [])[1] || 0, from: mon, to: end}, cards};
      } catch (e) { return {ok: false, text: (per ? '업무' : '주간') + ' 실적을 읽지 못했습니다: ' + String(e.message || e).slice(0, 80)}; }
    },
  });

  // 결과보고가 확인되지 않은 내 계획서. 외부 AI에는 건수만 준다(제목·번호는 화면 카드에만).
  chatRegisterTool({
    name: 'list_missing_reports', label: '결과보고 없는 계획서', kind: 'read',
    description: '최근 1년 내 계획서 가운데 결과보고가 확인되지 않은 것과 일정이 끝난 것을 센다. 조회만 한다. 결과보고를 쓰는 일은 prepare_draft(kind=result)가 맡는다.',
    params: {type: 'object', properties: {}},
    run: async (a, ctx) => {
      if (!S.raw) return chatNotReady();
      if (typeof getPendingPlansList !== 'function') return {ok: false, text: '이 화면에서는 계획서를 확인할 수 없습니다.'};
      // 새 문서를 잠깐 읽고(15초), 다 읽지 못했으면 그렇다고 답한다. 자동 실행에서는 저장된 것만 본다.
      const same = chatSameUser(); let lr = {late: true};
      if (typeof learnPatterns === 'function' && !(ctx && ctx.auto)) { try { lr = await Promise.race([learnPatterns({limit: 12, budgetMs: 12000, quiet: true, onlyPlanReport: true}), chatSleep(15000).then(() => ({late: true}))]) || lr; } catch (e) { lr = {errMsg: String(e.message || e)}; } }
      if (!same()) return {ok: false, text: CHAT_SWITCHED};
      const pend = getPendingPlansList(lr), start = [];
      if (!pend.learnedCount) return {ok: false, text: '결과보고가 없는 계획서가 있는지는 확인 불가입니다. 아직 본문을 읽은 결재문서가 없어 결과보고와 계획서를 맞춰 볼 수 없습니다.', llm: '확인 불가: 읽은 결재문서 0건.', cards: start};
      const t0 = today(), since = chatAddDays(t0, -365), day = p => String(p.date || '').replace(/\D/g, '').slice(0, 8);
      const recent = pend.filter(p => !day(p) || day(p) >= since.replace(/-/g, '')), alike = recent.filter(p => p.similarReport).length;
      const rows = recent.filter(p => !p.similarReport).map(p => ({p, end: p.body && typeof R.tdPlanEnd === 'function' ? R.tdPlanEnd(p.body, day(p).replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3')) : ''})).sort((x, y) => (x.end || '9999').localeCompare(y.end || '9999'));
      const ended = rows.filter(x => x.end && x.end < t0).length, unknown = rows.filter(x => !x.end).length, bad = +lr.errors || 0, left = +lr.left || 0;
      const unread = lr.errMsg ? '문서 목록을 새로 읽지 못해 저장된 자료만 보았습니다.' : lr.late ? '새 문서를 다 확인하지 못했습니다. 읽지 못한 문서 수는 확인 불가입니다.' : bad + left ? `본문을 읽지 못한 문서가 ${bad + left}건 있어 결과가 바뀔 수 있습니다.` : '본문을 읽지 못한 문서는 없습니다.';
      if (rows.length && CHAT_TOOLS.has('prepare_draft') && !(ctx && ctx.auto)) start.push(...((await CHAT_TOOLS.get('prepare_draft').run({kind: 'result'}, ctx)).cards || []));
      const text = [`${rows.length ? `결과보고가 확인되지 않은 계획서는 ${rows.length}건입니다.${ended ? ` 일정이 끝난 것이 ${ended}건입니다.` : ''}${unknown ? ` 일정을 알 수 없는 것이 ${unknown}건입니다.` : ''}` : '확인한 문서에서는 결과보고가 없는 계획서를 찾지 못했습니다.'}${alike ? ` 제목이 비슷한 결과보고가 있는 ${alike}건은 뺐습니다.` : ''}`,
        `최근 1년 내 문서 기준입니다. 동료가 올린 결과보고는 알 수 없습니다. ${unread}`].join('\n');
      return {ok: true, text, llm: `결과보고가 확인되지 않은 계획서 ${rows.length}건, 일정이 끝난 것 ${ended}건, 일정 미확인 ${unknown}건, 비슷한 결과보고가 있어 뺀 것 ${alike}건, 읽지 못한 문서 ${lr.errMsg || lr.late ? '확인 불가' : bad + left + '건'}. 동료가 올린 결과보고는 알 수 없음.`, data: {count: rows.length, ended, unread: lr.errMsg || lr.late ? null : bad + left},
        cards: rows.length ? [{type: 'list', title: '결과보고가 확인되지 않은 계획서', items: rows.slice(0, 10).map(x => ({title: x.p.title, sub: `${x.p.docNo || '문서번호 없음'} · ${x.end ? '일정 ~' + chatMd(x.end) : '일정 확인 불가'}`, ...(x.end && x.end < t0 ? {badge: '일정 종료', tone: 'todo'} : {})})), more: Math.max(0, rows.length - 10)}, ...start] : []};
    },
  });

  chatRegisterTool({
    name: 'get_gcal_access', label: '구글 일정 조회 범위 안내', kind: 'read',
    description: '구글 캘린더 일정의 직접 조회 가능 여부를 안내한다. 실제 일정은 조회하지 않는다.',
    params: {type: 'object', properties: {}},
    run: async () => ({ok: true, text: '이 비서의 일정 답변은 그룹웨어 일정과 근태를 기준으로 하며 구글 캘린더의 일정을 직접 읽지 않습니다. 구글 동기화 화면의 대조 결과는 별도이며, 구글 일정 전체를 조회한 결과가 아닙니다. 구글 캘린더에서 직접 확인하거나 Aside에게 조회를 요청해 주세요.', cards: [{type: 'nav', label: '구글 동기화 화면 열기', view: 'gsync'}]}),
  });

  chatRegisterTool({
    name: 'get_gcal_sync', label: '구글 캘린더 동기화 확인', kind: 'read',
    description: '그룹웨어의 내 결재완료 근태·기한 중 아직 구글 캘린더에 올리지 않은 것을 알려준다. 등록 자체는 하지 않고 동기화 화면으로 안내한다.',
    params: {type: 'object', properties: {}},
    run: async () => {
      if (!allowed('googleCalendar')) return {ok: false, text: '구글 캘린더 기능이 관리자 설정으로 꺼져 있습니다.'};
      if (!S.a) return chatNotReady();
      try { if (typeof loadApps === 'function') await loadApps(); } catch (e) { return {ok: false, text: '근태 신청 내역을 읽지 못했습니다: ' + String(e.message || e).slice(0, 80)}; }
      const p = gsyncGet();
      if (!p) return chatNotReady();
      const todo = p.items.filter(i => i.state === 'ready');
      const text = !p.compared ? `아직 구글 캘린더와 대조하지 않아 올렸는지 알 수 없습니다. 후보는 ${p.items.length - p.counts.hold}건입니다. Aside에게 “구글 캘린더와 대조해줘”라고 하면 읽어서 알려 드립니다.` : todo.length ? `대조 결과 구글 캘린더에 없는 일정이 ${todo.length}건 있습니다(비슷한 일정 ${p.counts.similar}건, 대조 전 ${p.counts.unverified}건 별도). 올리기 화면에서 하나씩 확인하고 저장하세요.` : `대조한 날짜 안에서는 구글에 없는 일정이 없습니다(등록됨 ${p.counts.synced}건, 비슷한 일정 ${p.counts.similar}건, 대조 전 ${p.counts.unverified}건).`;
      return {ok: true, text, data: {compared: p.compared, missing_in_google: todo.length, similar: p.counts.similar, unverified: p.counts.unverified, on_hold: p.counts.hold, registered: p.counts.synced}, cards: [...(todo.length ? [{type: 'list', title: '구글에 없는 일정', items: todo.slice(0, 6).map(i => ({title: i.title, sub: gsyncMd(i) + (i.time ? ' ' + i.time : ''), badge: i.source === 'deadline' ? '기한' : '근태', tone: 'info'})), more: Math.max(0, todo.length - 6)}] : []), {type: 'nav', label: '구글 동기화 화면 열기', view: 'gsync'}]};
    },
  });
