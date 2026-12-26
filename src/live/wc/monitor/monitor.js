// GW 비서 · 업무 흐름(v1.250): 그룹웨어의 일이 어디서 들어와 누가 살피고, 지금 어떤 상태이며, 누구 차례인지를 한 지도로 보인다.
// 새 조회 주소는 없다. 비서가 이미 읽는 자료(결재·메일·공지·근태·할 일·예약·지출 점검)를 모으고, 화면을 열 때 비어 있는 것만 10분에 한 번 읽는다. 계산은 monitor-model.mjs.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const MON_FRESH = 10 * 60000;
  const monRuns = []; // 이번에 연 동안의 도구 실행(이름·성공 여부만, 저장하지 않음)
  const monState = () => { if (!S.mon || S.mon.owner !== currentKey) { S.mon = {owner: currentKey, sel: '', all: false, res: null, resErr: false, sub: null, at: 0, busy: false, say: ''}; monRuns.length = 0; } return S.mon; };
  /** 도구 하나가 끝났다(core/usage.js가 알린다). */
  function monNote(kind, key) { const ok = !String(key).endsWith(':err'), m = monState(); monRuns.push({at: Date.now(), name: String(key).replace(/:err$/, ''), ok, by: kind === 'toolAi' ? 'AI' : '조회'}); if (monRuns.length > 60) monRuns.shift(); if (m) monLive(); }

  function monGather() {
    const m = monState(), d = (S.raw && S.raw.data) || {}, un = S.a.unknown || {}, lists = (S.a.approval && S.a.approval.lists) || {}, sub = lists.submitted, unknown = {}, no = '읽지 못했습니다';
    const mark = x => (isCompleted(x.key) && !resurfaced(x.key) ? 'done' : isSnoozed(x.key) ? 'later' : isHidden(x.key) && !resurfaced(x.key) ? 'hide' : '');
    const markAt = k => { const t = Number((typeof doneState === 'function' && doneState().map[k]) || S.hidden[k]) || 0; return t > 1e12 ? new Date(t + 9 * 3600000).toISOString().slice(0, 10) : ''; };
    const kept = new Map([...((sub && !sub.error && sub.docs) || []), ...(m.sub || [])].reverse().map(x => [x.title + '|' + (x.date || x.docId), x])), docs = [...kept.values()], cut = Object.entries(lists).filter(([k, l]) => l && !l.error && (k === 'submitted' ? !m.sub : ['pending', 'myReceipt', 'deptWaiting', 'distWaiting', 'sendWaiting'].includes(k)) && l.total > l.fetched).map(([, l]) => l.label);
    const bad = Object.values(lists).filter(l => l && l.error).map(l => l.label);
    if (un.approval) unknown.doc = no; else if (bad.length) unknown.doc = `${bad.join(', ')} 목록을 ${no}`; else if (cut.length) unknown.doc = `${cut.join(', ')} 최근 것만 읽었습니다`;
    if (un.mail) unknown.mail = no; if (un.notice) unknown.notice = no;
    const apps = S.appsC && S.appsC.user === currentKey && S.appsC.data;
    if (un.attendance || un.leave) unknown.att = no; else if (!apps) unknown.att = appsError() ? no : '신청 내역을 읽는 중입니다';
    if (!allowed('resource')) unknown.res = '관리자 설정으로 꺼져 있습니다'; else if (!m.res) unknown.res = m.resErr || typeof GW.myReservations !== 'function' ? no : '읽는 중입니다';
    const ev = typeof exaHomeCount === 'function' ? exaHomeCount() : null; if (!ev) unknown.money = '오늘 지출 점검을 아직 하지 않았습니다'; else if (ev.err) unknown.money = `자료 ${ev.err}개를 ${no}`;
    const todos = TD.list && (!TD.who || TD.who === currentKey) ? TD.list : null, me = String((S.raw.principal && S.raw.principal.empSeq) || '');
    if (!todos) unknown.todo = TD.err ? no : '읽는 중입니다'; else if (TD.cached || TD.err) unknown.todo = '지난번에 읽은 목록입니다'; else if (TD.complete === false) unknown.todo = '일부만 읽었습니다';
    const mine = apps ? (apps.apps || []).filter(x => String(x.empCd) === String(apps.me) && x.deleteReqYn !== 'Y' && x.docdelYn !== 'N') : [];
    const items = R.monItems({today: today(), me: (S.raw.principal && S.raw.principal.name) || '', actions: S.a.actions.map(x => ({...x, mark: mark(x), markAt: markAt(x.key)})),
      going: R.stalledSubmitted(docs, new Date(), {days: 0, receipts: true, holidays: (d.schedule && d.schedule.holidays) || []}), submitted: docs, mails: (d.mail && d.mail.inbox && d.mail.inbox.records) || [],
      todos: (todos || []).map(t => (t.done || t.mine || !t.owner || !me || t.owner === me ? t : {...t, away: t.ownerName || '다른 담당자'})), apps: mine.map(x => ({id: [x.appDt, x.appSq, x.startDt].join('-'), title: `${ymd8(x.startDt).slice(5).replace('-', '/')} ${x.atNm || '근태 신청'}`, pending: String(x.approState) === '0', asked: x.appDt || '', start: x.startDt, doc: x.title || ''})), reservations: m.res || [], evidence: ev});
    return {items, unknown};
  }
  const monLabels = () => Object.fromEntries([...CHAT_TOOLS.values()].map(t => [t.name, t.label || t.name]));
  const monMsg = () => { const st = S.chat; return st && st.busy ? st.activeReply || st.msgs[st.msgs.length - 1] || null : null; };
  const monHm = at => { const k = new Date(at + 9 * 3600000).toISOString(); return k.slice(0, 10) === today() ? k.slice(11, 16) : `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))} ${k.slice(11, 16)}`; };

  /** 지도. 선은 정해진 높이로 계산해 그려 화면 크기를 재지 않는다. 좁은 화면에서는 선을 숨기고 단을 위아래로 쌓는다(wc.css). */
  function monMapHtml(g, items, unknown) {
    const m = monState(), lay = R.monLayout(g, items, m.sel), ag = R.monAgents({msg: monMsg(), runs: monRuns, labels: monLabels()}), dim = id => m.sel && !lay.lit.has(id);
    const node = (c, n) => {
      const a = c.id === 'agent' ? ag[n.id.slice(6)] : null, sub = n.unknown ? n.unknown : a ? (a.live ? `일하는 중 · ${a.text}` : a.at ? `${monHm(a.at)} ${a.text}${a.state === 'err' ? ' 실패' : ''}` : '지금은 쉬는 중') : n.stuck ? `${n.stuck}건이 ${R.MON_STUCK_DAYS}일 이상 지남` : '';
      const cnt = n.unknown && !n.n ? '?' : n.n, part = m.sel && m.sel !== n.id && lay.part[n.id] && lay.part[n.id] !== n.n ? lay.part[n.id] : 0;
      return `<button type="button" class="mon-n${n.tone ? ' t-' + n.tone : ''}${m.sel === n.id ? ' on' : ''}${dim(n.id) ? ' dim' : ''}${a && a.live ? ' live' : ''}" style="top:${lay.y[n.id] - R.MON_NODE_H / 2}px" data-act="monPick" data-v="${esc(n.id)}" aria-pressed="${m.sel === n.id}" aria-label="${esc(`${c.label} ${n.label}, ${cnt === '?' ? '확인 불가' : part ? `${n.n}건 가운데 ${part}건` : cnt + '건'}${sub ? ', ' + sub : ''}`)}"${sub ? ` title="${esc(sub)}"` : ''}><span class="mon-t"><b>${esc(n.label)}</b>${sub ? `<small${n.unknown || n.stuck || (a && a.state === 'err' && !a.live) ? ' class="warn"' : ''}>${esc(sub)}</small>` : ''}</span><i>${part ? `${esc(part)}<s>/${esc(n.n)}</s>` : esc(cnt)}</i></button>`;
    };
    const liveOf = e => (e.from.startsWith('agent:') && ag[e.from.slice(6)].live) || (e.to.startsWith('agent:') && ag[e.to.slice(6)].live);
    const wires = i => `<svg class="mon-w" viewBox="0 0 100 ${lay.height}" preserveAspectRatio="none" height="${lay.height}" aria-hidden="true">${lay.edges.filter(e => e.col === i).sort((a, b) => a.on - b.on).map(e => `<path d="${e.d}" stroke-width="${e.w}" class="${e.on ? (e.to === 'stage:now' ? 'hot' : e.to === 'stage:done' ? 'ok' : '') : 'off'}${liveOf(e) ? ' live' : ''}"/>`).join('')}</svg>`;
    return g.cols.map((c, i) => `<section class="mon-c" aria-label="${esc(c.label)}"><h2>${esc(c.label)}</h2><div class="mon-b" style="height:${lay.height}px">${c.nodes.map(n => node(c, n)).join('')}</div></section>${i < g.cols.length - 1 ? `<div class="mon-g">${wires(i)}</div>` : ''}`).join('');
  }
  const monNodeOf = (g, id) => { for (const c of g.cols) { const n = c.nodes.find(x => x.id === id); if (n) return {...n, col: c}; } return null; };
  function monListHtml(g, items, unknown) {
    const m = monState(), n = monNodeOf(g, m.sel), stage = Object.fromEntries(R.MON_STAGE.map(s => [s.id, s.label])), src = Object.fromEntries(R.MON_SRC.map(s => [s.id, s.label]));
    const first = [...items.filter(x => x.stage === 'now'), ...R.monStuck(items)], list = n ? R.monSort(items.filter(x => g.of(x, n.id))) : first, lim = m.all ? 200 : 8, tone = {now: 'hi', check: 'md', done: 'ok'};
    const word = x => (!n && x.stage === 'other' ? '오래됨' : stage[x.stage]);
    const row = (x, i, l) => `<li><button type="button" class="mon-r" ${!x.open ? 'disabled' : x.open.act === 'todo' ? `data-act="monTodo" data-v="${esc(x.open.v)}"` : `data-act="${esc(x.open.act)}" data-v="${esc(x.open.v)}"`}><span class="mon-s ${tone[x.stage] || ''}"><span${(n && n.col.id === 'stage') || (i && l[i - 1].stage === x.stage) ? ' class="vh"' : ''}>${esc(word(x))}</span></span><span class="mon-x"><b class="ch-li-t">${esc(x.title)}</b><small>${esc([src[x.src], x.who, x.what].filter(Boolean).join(' · '))}</small></span><span class="mon-d">${x.days === null || x.n > 1 ? '' : x.stage === 'done' ? (x.days ? `${x.days}일 전` : '오늘 끝냄') : x.days ? `${x.days}일째` : '오늘'}</span></button></li>`;
    const why = n && n.unknown ? `<p class="muted">${esc(n.label)}: ${esc(n.unknown)}${n.id === 'src:money' ? ' <button type="button" class="btn sm" data-act="expAudit">지출 점검 열기</button>' : ''}</p>` : '';
    return `<h2 tabindex="-1">${n ? `${esc(n.label)} <span class="muted">${esc(n.n)}건</span>` : '먼저 볼 것'}${n ? '<button type="button" class="btn sm ghost" data-act="monPick" data-v="">전체 보기</button>' : ''}</h2>${why}${list.length ? `<ul class="mon-l">${list.slice(0, lim).map(row).join('')}</ul>${list.length > lim ? `<button type="button" class="btn sm" data-act="monMore">${list.length - lim}줄 더 보기</button>` : ''}` : why ? '' : `<p class="muted">${n ? '여기에는 지금 일이 없습니다.' : '바로 처리할 일과 오래 기다린 일이 없습니다.'}</p>`}`;
  }
  function monLogHtml() {
    const m = monState(), agent = m.sel.startsWith('agent:') ? m.sel.slice(6) : '', rows = R.monLog({arrivals: S.activity || [], history: typeof getActionHistory === 'function' ? getActionHistory() : [], runs: monRuns, autos: typeof autoList === 'function' ? autoList() : [], labels: monLabels(), agent});
    return `<h2>최근 기록${agent ? ` <span class="muted">${esc((R.teamAgent(agent) || {}).name || '')}</span>` : ''}</h2>${rows.length ? `<ol class="mon-h">${rows.map(x => `<li${x.ok ? '' : ' class="bad"'}><time>${esc(monHm(x.at))}</time><span><b>${esc(x.kind)}</b> ${esc(x.text)}${x.times > 1 ? ` <em>${esc(x.times)}번</em>` : ''}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span></li>`).join('')}</ol>` : '<p class="muted">비서가 일하거나 새 일이 들어오면 여기에 시간순으로 남습니다.</p>'}`;
  }
  function monParts() {
    const {items, unknown} = monGather(), g = R.monGraph(items, {unknown}), m = monState(), s = g.summary, miss = Object.keys(unknown).length;
    if (m.sel && !monNodeOf(g, m.sel)) m.sel = ''; // 고른 사람이 목록에서 빠졌다
    const line = `내 차례 <b>${esc(s.me)}건</b>${s.todo ? `(개인 할 일 ${esc(s.todo)}건 포함)` : ''}${s.now ? `, 바로 처리 <b class="err">${esc(s.now)}건</b>` : ''} · 기다리는 일 <b>${esc(s.other)}건</b>${s.later ? `(내가 미룬 ${esc(s.later)}건 포함)` : ''}${s.oldest ? ` · <button type="button" class="mon-stuck" data-act="monStuck">${esc(R.MON_STUCK_DAYS)}일 이상 지난 일 ${esc(s.stuck)}건, 가장 오래된 것은 ${esc(s.oldest.days)}일째이고 지금 ${esc(s.oldest.who)} 차례</button>` : ''} · 최근 ${R.MON_DONE_DAYS}일 일 가운데 끝난 것 <b>${esc(s.done)}건</b>${miss ? ` · 확인하지 못한 곳 <b>${esc(miss)}곳</b>` : ''}`;
    return {line, map: monMapHtml(g, items, unknown), list: monListHtml(g, items, unknown), log: monLogHtml()};
  }
  function vMonitor() {
    const p = monParts();
    return `${pgh('업무 흐름')}<p class="ov-line" id="monLine">${p.line}</p><p class="vh" id="monSay" role="status"></p><div class="mon-map" id="monMap" role="group" aria-label="업무 흐름 지도. 칸을 누르면 아래에 그 일만 보입니다">${p.map}</div><div class="mon-under"><section id="monList" aria-label="일 목록">${p.list}</section><section id="monLog" aria-label="최근 기록">${p.log}</section></div>`;
  }
  /** 이 화면을 보고 있을 때만, 바뀐 구역만 다시 그린다(초점은 그대로). 여러 번 불려도 0.2초에 한 번이다. */
  let monTimer = 0;
  function monLive() {
    if (S.view !== 'monitor' || !S.open || monTimer) return;
    monTimer = setTimeout(() => { monTimer = 0; monPaint(); }, 200);
  }
  function monPaint() {
    if (S.view !== 'monitor' || !S.a || !$('#monMap')) return;
    const p = monParts(), f = root.activeElement, back = f && f.closest && f.closest('#monMap,#monList,#monLine') && f.dataset.act ? `[data-act="${f.dataset.act}"][data-v="${CSS.escape(f.dataset.v || '')}"]` : '';
    for (const [id, k] of [['#monLine', 'line'], ['#monMap', 'map'], ['#monList', 'list'], ['#monLog', 'log']]) htmlSet($(id), p[k]);
    if (back && root.activeElement !== f) ($('#main').querySelector(back) || $('#monList h2'))?.focus({preventScroll: true}); // 누른 단추가 사라졌으면(전체 보기·더 보기) 목록 제목으로
  }
  /** 화면을 열 때 비어 있는 자료만 읽는다. */
  function monEnsure() {
    const m = monState(), owner = currentKey, done = () => { if (currentKey === owner) monLive(); };
    if (GW.teamPlanned) loadApps().catch(() => {}).finally(done);
    if (!TD.list && !TD.busy && !TD.err && typeof todoGwOk === 'function' && todoGwOk()) Promise.resolve(todoLoad({sweep: false})).catch(() => {}).finally(done);
    if (m.busy || Date.now() - m.at < MON_FRESH) return;
    m.busy = true; m.at = Date.now();
    const jobs = [], keep = (p, ok, bad) => jobs.push(p.then(v => { if (currentKey === owner) ok(v); }, e => { if (currentKey === owner) { bad(); logError('monitor', e.message); } }));
    const day = off => new Date(Date.parse(today() + 'T00:00:00Z') + off * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
    if (typeof GW.myReservations === 'function' && allowed('resource')) keep(GW.myReservations({from: day(-7), to: day(60)}), l => { m.res = l; m.resErr = false; }, () => { m.resErr = true; });
    // 결재 목록은 30건까지만 와서, 오래 멈춘 내 상신문서가 빠질 수 있다. 석 달 치를 한 번 더 읽는다.
    if (typeof GW.submittedRange === 'function') keep(GW.submittedRange({days: 92, size: 1000}), r => { m.sub = r.docs; }, () => {});
    Promise.all(jobs).finally(() => { m.busy = false; done(); });
  }
  chatRegisterTool({
    name: 'get_workflow', label: '업무 흐름 확인', kind: 'read',
    description: '그룹웨어의 일이 지금 어떤 상태이고 누구 차례인지(내 차례, 기다리는 일, 멈춘 일, 최근 7일에 끝난 일). stage: now(바로 처리)|mine(처리할 일)|check(확인할 일)|other(기다리는 일)|done(끝난 일), who: 기다리는 일을 쥔 사람.',
    params: {type: 'object', properties: {stage: {type: 'string', enum: ['now', 'mine', 'check', 'other', 'done']}, who: {type: 'string'}, limit: {type: 'number'}}},
    run: async a => {
      if (!S.a) return chatNotReady();
      if (GW.teamPlanned) { try { await loadApps(); } catch { /* 읽지 못한 곳으로 적힌다 */ } }
      const {items, unknown} = monGather(), g = R.monGraph(items, {unknown}), s = g.summary, stage = Object.fromEntries(R.MON_STAGE.map(x => [x.id, x.label])), miss = Object.keys(unknown).map(k => R.MON_SRC.find(x => x.id === k).label);
      const rows = R.monSort(a.stage || a.who ? items.filter(x => (!a.stage || x.stage === a.stage) && (!a.who || x.who.includes(String(a.who).trim()))) : [...items.filter(x => x.stage === 'now'), ...R.monStuck(items)]), lim = chatLim(a.limit, 10, 30);
      return {ok: true, text: `지금 내 차례는 ${s.me}건(바로 처리 ${s.now}건), 다른 사람을 기다리는 일은 ${s.other - s.later}건입니다.${s.later ? ` 내가 미룬 일이 ${s.later}건 더 있습니다.` : ''} 그 가운데 ${R.MON_STUCK_DAYS}일 이상 지난 것은 ${s.stuck}건, 최근 ${R.MON_DONE_DAYS}일 일 가운데 끝난 것은 ${s.done}건입니다.${miss.length ? ` 모두 확인하지 못한 곳: ${miss.join(', ')}.` : ''}`, data: {count: rows.length, me: s.me, now: s.now, other: s.other, stuck: s.stuck, done: s.done, partial: miss.length > 0},
        cards: [...(rows.length ? [{type: 'list', title: a.stage ? stage[a.stage] : a.who ? '차례인 일' : '먼저 볼 것', items: rows.slice(0, lim).map(x => ({title: x.title, sub: [x.who, x.what, x.days ? `${x.days}일${x.stage === 'done' ? ' 전' : '째'}` : ''].filter(Boolean).join(' · '), badge: stage[x.stage], tone: x.stage === 'now' ? 'urgent' : 'info', ...(x.open && x.open.act.startsWith('chatOpen') ? {act: x.open} : {})})), more: Math.max(0, rows.length - lim)}] : []), {type: 'nav', label: '업무 흐름 화면 열기', view: 'monitor'}]};
    },
  });
  HOME_ACTS.monPick = (el, v) => { const m = monState(); m.sel = m.sel === v ? '' : v || ''; m.all = false; monPaint(); monShow(); };
  HOME_ACTS.monStuck = () => { const m = monState(), {items, unknown} = monGather(), x = R.monStuck(items)[0], g = R.monGraph(items, {unknown}); if (!x) return; m.sel = g.cols[3].nodes.map(n => n.id).find(id => g.of(x, id)) || 'stage:other'; m.all = false; monPaint(); monShow(); };
  /** 고른 결과를 읽어 주고, 단이 위아래로 쌓인 좁은 화면에서는 목록까지 내려간다. */
  function monShow() {
    const h = $('#monList h2'), say = $('#monSay'); if (!h || !say) return;
    say.textContent = monState().sel ? h.firstChild.textContent.trim() + ' ' + (h.querySelector('.muted')?.textContent || '') + '을 아래에 보였습니다' : '전체를 보입니다';
    if (getComputedStyle($('#monMap .mon-g')).display === 'none' && monState().sel) h.scrollIntoView({block: 'start', behavior: 'smooth'});
  }
  HOME_ACTS.monMore = () => { monState().all = true; monPaint(); };
  HOME_ACTS.monTodo = (el, v) => { if (go('mytodo')) todoOpen(v); };
