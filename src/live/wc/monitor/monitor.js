// GW 비서 · 업무 흐름(v1.250, 가닥 지도 v1.252): 그룹웨어의 일이 어디서 들어와 누가 살피고, 지금 어떤 상태이며, 누구 차례인지를 한 지도로 보인다.
// 새 조회 주소는 없다. 비서가 이미 읽는 자료(결재·메일·공지·근태·할 일·예약·지출 점검)를 모으고, 화면을 열 때 비어 있는 것만 10분에 한 번 읽는다. 계산은 monitor-model.mjs.
// '바뀐 일'(v1.254): 지난번 본 모습(일마다의 상태와 쥔 사람만, 이 브라우저의 계정별 자료 flowSeen)과 지금을 견준다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const MON_FRESH = 10 * 60000;
  const monRuns = []; // 이번에 연 동안의 도구 실행(이름·성공 여부만, 저장하지 않음)
  const monOut = new Set(); // 비서 대화 밖(명령줄·다른 AI 도구)에서 시킨 조회 가운데 지금 도는 것
  const monDoneAt = {}; // 담당마다 조회가 막 끝난 때. 짧은 조회도 빛이 한 번은 지나가게 한다
  const monState = () => { if (!S.mon || S.mon.owner !== currentKey) { S.mon = {owner: currentKey, sel: '', all: false, res: null, resErr: false, sub: null, at: 0, busy: false, fresh: false}; monRuns.length = 0; monOut.clear(); for (const k of Object.keys(monDoneAt)) delete monDoneAt[k]; } return S.mon; };
  /** 도구 하나가 끝났다(core/usage.js가 알린다). */
  function monNote(kind, key) { const ok = !String(key).endsWith(':err'), m = monState(); monRuns.push({at: Date.now(), name: String(key).replace(/:err$/, ''), ok, by: kind === 'toolAi' ? 'AI' : '조회'}); if (monRuns.length > 60) monRuns.shift(); const who = R.monAgentOfTool(monRuns[monRuns.length - 1].name); if (who) monDoneAt[who] = Date.now(); if (m) monLive(); }
  /** 대화 밖에서 시킨 조회가 시작됐다(chat/share.js). 돌려주는 함수를 끝날 때 부른다. */
  function monBegin(name) { monState(); const run = {name, state: 'run'}; monOut.add(run); monLive(); return () => { monOut.delete(run); monLive(); }; }

  function monGather() {
    const m = monState(), d = (S.raw && S.raw.data) || {}, un = S.a.unknown || {}, lists = (S.a.approval && S.a.approval.lists) || {}, sub = lists.submitted, unknown = {}, no = '읽지 못했습니다';
    const mark = x => (isCompleted(x.key) && !resurfaced(x.key) ? 'done' : isSnoozed(x.key) ? 'later' : isHidden(x.key) && !resurfaced(x.key) ? 'hide' : '');
    const markAt = k => { const t = Number((typeof doneState === 'function' && doneState().map[k]) || S.hidden[k]) || 0; return t > 1e12 ? new Date(t + 9 * 3600000).toISOString().slice(0, 10) : ''; };
    const kept = new Map([...((sub && !sub.error && sub.docs) || []), ...(m.sub || [])].reverse().map(x => [x.title + '|' + (x.date || x.docId), x])), docs = [...kept.values()], cut = Object.entries(lists).filter(([k, l]) => l && !l.error && (k === 'submitted' ? !m.sub : ['pending', 'myReceipt', 'deptWaiting', 'distWaiting', 'sendWaiting'].includes(k)) && l.total > l.fetched).map(([, l]) => l.label);
    const bad = Object.values(lists).filter(l => l && l.error).map(l => l.label);
    if (un.approval) unknown.doc = no; else if (bad.length) unknown.doc = `${bad.join(', ')} 목록을 ${no}`; else if (cut.length) unknown.doc = `${cut.join(', ')} 최근 것만 읽었습니다`;
    if (un.mail) unknown.mail = no;
    const apps = S.appsC && S.appsC.user === currentKey && S.appsC.data;
    if (un.attendance || un.leave) unknown.att = no; else if (!apps) unknown.att = appsError() ? no : '신청 내역을 읽는 중입니다';
    if (!allowed('resource')) unknown.res = '관리자 설정으로 꺼져 있습니다'; else if (!m.res) unknown.res = m.resErr || typeof GW.myReservations !== 'function' ? no : '읽는 중입니다';
    const ev = typeof exaHomeCount === 'function' ? exaHomeCount() : null; if (!ev) unknown.money = '오늘 지출 점검을 아직 하지 않았습니다'; else if (ev.err) unknown.money = `자료 ${ev.err}개를 ${no}`;
    const todos = TD.list && (!TD.who || TD.who === currentKey) ? TD.list : null, me = String((S.raw.principal && S.raw.principal.empSeq) || '');
    if (!todos) unknown.todo = TD.err ? no : '읽는 중입니다'; else if (TD.cached || TD.err) unknown.todo = '지난번에 읽은 목록입니다'; else if (TD.complete === false) unknown.todo = '일부만 읽었습니다';
    const mine = apps ? (apps.apps || []).filter(x => String(x.empCd) === String(apps.me) && x.deleteReqYn !== 'Y' && x.docdelYn !== 'N') : [];
    // 내가 할 일에 연결해 둔 문서(연결 항목과 메모 속 기안문 주소)
    const tied = t => [...((t.meta && t.meta.ln) || []), ...R.tdMemoLinks(t.memo || '', location.origin, {web: true}).map(R.tdMemoToLn)].filter(l => l && l.t === 'doc').map(l => (/^(?:u|sub):(\d+)$/.exec(String(l.k || '')) || [])[1]).filter(Boolean);
    const work = (todos || []).map(t => ({...t, links: t.done ? [] : [...new Set(tied(t))]})), from = {actions: S.a.actions.map(x => ({...x, mark: mark(x), markAt: markAt(x.key)})), links: work.flatMap(t => t.links)};
    const items = R.monItems({today: today(), me: (S.raw.principal && S.raw.principal.name) || '', ...from,
      going: R.stalledSubmitted(docs, new Date(), {days: 0, receipts: true, holidays: (d.schedule && d.schedule.holidays) || []}), submitted: docs, mails: (d.mail && d.mail.inbox && d.mail.inbox.records) || [],
      todos: work.map(t => ({...t, links: t.links.length, ...(t.done || t.mine || !t.owner || !me || t.owner === me ? {} : {away: t.ownerName || '다른 담당자'})})), apps: mine.map(x => ({id: [x.appDt, x.appSq, x.startDt].join('-'), title: `${ymd8(x.startDt).slice(5).replace('-', '/')} ${x.atNm || '근태 신청'}`, pending: String(x.approState) === '0', asked: x.appDt || '', start: x.startDt, doc: x.title || ''})), reservations: m.res || [], evidence: ev});
    const mailKey = l => (/^mail:/.test(String(l.k || '')) ? String(l.k) : `mail:${l.mb || 'INBOX'}:${l.uid || ''}`), full = l => (typeof todoLinkFull === 'function' ? todoLinkFull(l) : '');
    const linkOf = l => { const i = R.tdLinkInfo(l, full(l)), id = l.t === 'mail' ? mailKey(l) : (/^(?:u|sub):(\d+)$/.exec(String(l.k || '')) || [])[1]; const tag = String(l.ti || '').match(/^\[([^\]]{2,8})\]/); return id ? {t: l.t, id, kind: l.t === 'mail' ? '받은 메일' : tag ? tag[1] : '', no: i.no, title: i.title, url: l.u || ''} : null; };
    const all = (todos || []).map(t => ({id: t.id, title: t.title, biz: t.biz, kind: t.kind, due: t.due, done: !!t.done, links: [...((t.meta && t.meta.ln) || []), ...R.tdMemoLinks(t.memo || '', location.origin, {web: true}).map(R.tdMemoToLn)].filter(Boolean).map(linkOf).filter(Boolean)}));
    return {items, unknown, left: R.monLeft(from), todos: all, docs};
  }
  /** 지난번 본 모습과 견준다. save: 화면을 실제로 보고 있을 때만 지금 모습을 적어 둔다. */
  function monSince(items, unknown, save) {
    const now = Date.now(), opt = {unknown, at: now}, s = R.monSeen(store.get('flowSeen', null), now), base = R.monFill(s.base, items, opt);
    if (save && !document.hidden) store.set('flowSeen', {base, last: R.monShot(s.last, items, opt)});
    return {at: s.base ? base.at : 0, chg: R.monChanges(base, items, opt)};
  }
  /** 자료를 새로 읽었을 때(core/hooks.js, 밖에 알리기를 켠 경우만): 결재·근태·예약의 차례가 넘어가거나 끝난 것을 이벤트로 알린다. */
  function monHook() {
    const {items, unknown} = monGather(), opt = {unknown, at: Date.now()}, prev = R.monSeen({base: store.get('hookFlow', null)}, opt.at).base, chg = R.monChanges(prev, items, opt), name = Object.fromEntries(R.MON_CHG.map(x => [x.id, x.label]));
    store.set('hookFlow', R.monShot(prev, items, opt));
    const l = items.filter(x => ['doc', 'att', 'res'].includes(x.src) && ['me', 'moved', 'done'].includes((chg.get(x.key) || {}).kind));
    if (l.length) hookEmit('flow.moved', {count: l.length, items: l.map(x => ({title: x.title, sub: `${name[chg.get(x.key).kind]} · ${chg.get(x.key).text}`}))});
  }
  const monLabels = () => Object.fromEntries([...CHAT_TOOLS.values()].map(t => [t.name, t.label || t.name]));
  const monMsg = () => { const st = S.chat, m = st && st.busy ? st.activeReply || st.msgs[st.msgs.length - 1] || null : null; return monOut.size ? {tools: [...((m && m.tools) || []), ...monOut], team: m && m.team} : m; };
  const monHm = at => { const k = new Date(at + 9 * 3600000).toISOString(); return k.slice(0, 10) === today() ? k.slice(11, 16) : `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))} ${k.slice(11, 16)}`; };

  // ---------- 화면: 일 한 건이 한 줄, 지나온 문서에서 '지금'까지 ----------
  // 지나온 구간은 멈춘 선, 지금으로 오는 마지막 구간에는 빛이 계속 흐른다. 오래 멈춘 일은 느리게 흐르고 끝난 일은 흐르지 않는다.
  let monView = null;
  const monTies = () => { const t = store.get('flowTies', null); return {yes: (t && Array.isArray(t.yes) && t.yes) || [], no: (t && Array.isArray(t.no) && t.no) || []}; };
  const monOpenAttr = x => (!x ? '' : x.act === 'todo' ? `data-act="monTodo" data-v="${esc(x.v)}"` : `data-act="${esc(x.act)}" data-v="${esc(x.v)}"`);
  const monMd = d => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');
  /** 지금 칸: 큰 글자는 언제까지(또는 누구 차례), 작은 글자는 무엇을. */
  function monNowText(x) {
    if (x.stage === 'other') return [`${x.who}${/담당|미룸|불가/.test(x.who) ? '' : ' 차례'}`, [x.what.replace(/^내가 (올린|접수한) 문서 /, ''), x.days ? `${x.days}일째` : x.days === 0 ? '오늘 올림' : ''].filter(Boolean).join(' · ')];
    if (x.src === 'todo') return [x.left === null ? '기한 없음' : x.left < 0 ? `${-x.left}일 지남` : x.left === 0 ? '오늘까지' : `${x.left}일 남음`, [x.kind, x.due ? monMd(x.due) + '까지' : ''].filter(Boolean).join(' · ')];
    return [x.stage === 'now' ? '바로 처리' : x.stage === 'check' ? '확인할 것' : '처리할 것', x.what];
  }
  function monRowHtml(c, i = 0) {
    const show = c.nodes.slice(-4), hid = c.nodes.length - show.length, n = c.nows[0], chg = c.keys.filter(k => monView.chg.has(k)), dot = x => `<button type="button" class="mf-n" ${x.url ? `data-act="chatOpenUrl" data-v="${esc(x.url)}"` : x.open ? monOpenAttr(x.open) : 'disabled'} data-tip="${esc(x.title)}" data-sub="${esc([x.no, x.date].filter(Boolean).join(' · '))}" aria-label="${esc(`${x.kind} ${x.title} ${x.date}`)}"><b class="vh ch-li-t">${esc(x.title)}</b><span>${esc(x.kind)}</span><small>${esc(monMd(x.date))}</small></button>`;
    const chain = (hid ? `<span class="mf-hid">앞 ${hid}건</span><i class="mf-w"></i>` : '') + show.map((x, i) => (i ? '<i class="mf-w"></i>' : '') + dot(x)).join('') + (n && show.length ? `<i class="mf-w go" style="--d:-${(i * 0.73 % 3).toFixed(2)}s"></i>` : '');
    const [big, sub] = n ? monNowText(n) : ['끝남', ''], rest = c.nows.slice(1).map(x => monNowText(x)).map(([p, q]) => `${q.split(' · ')[0]} ${p}`);
    return `<li class="mf-r ${c.state}${c.late ? ' late' : ''}${c.slow ? ' slow' : ''}" data-k="${esc(c.id)}"><div class="mf-t"><b>${esc(c.name)}</b>${chg.length ? `<small>${esc(monView.chg.get(chg[0]).text)}</small>` : ''}</div><div class="mf-c">${chain}</div>${n ? `<button type="button" class="mf-now" ${monOpenAttr(n.open)}><b>${esc(big)}</b><small>${esc(sub)}</small>${rest.length ? `<small>${esc(rest[0])}${rest.length > 1 ? ` 외 ${rest.length - 1}` : ''}</small>` : ''}</button>` : `<span class="mf-now"><b>${esc(big)}</b></span>`}</li>`;
  }
  function monListHtml(cases, alike) {
    const m = monState(), hit = c => c.keys.some(k => monView.chg.has(k)), of = {me: c => c.state === 'me' && !c.bare, other: c => c.state === 'other', bare: c => c.state === 'me' && c.bare, done: c => c.state === 'done'};
    const part = (id, title, l, fold) => { if (!l.length) return ''; const open = !fold || m.sel === id || (m.open || {})[id]; return `<section class="mf-s"><h2>${fold && m.sel !== id ? `<button type="button" class="mf-f" data-act="monFold" data-v="${id}" aria-expanded="${!!open}">${esc(title)} <span class="muted">${l.length}</span></button>` : `${esc(title)} <span class="muted">${l.length}</span>`}</h2>${open ? `<ul class="mf-l">${l.map(monRowHtml).join('')}</ul>` : ''}</section>`; };
    const pick = m.sel === 'moved' ? cases.filter(hit) : cases, want = id => !['me', 'other', 'done'].includes(m.sel) || m.sel === id || (m.sel === 'me' && id === 'bare');
    const ask = !m.sel && alike.length ? `<div class="mf-ask">${alike.slice(0, 2).map(g => `<p><b>「${esc(g.name)}」</b> 이름이 같은 일이 ${g.cases.length}건 있습니다. 한 줄로 이을까요? <button type="button" class="btn sm" data-act="monTie" data-v="${esc(g.key)}">같은 일</button><button type="button" class="btn sm ghost" data-act="monUntie" data-v="${esc(g.key)}">아님</button></p>`).join('')}</div>` : '';
    const body = ask + [want('me') ? part('me', '내가 할 것', pick.filter(of.me)) : '', want('other') ? part('other', '다른 사람 차례', pick.filter(of.other)) : '', want('bare') ? part('bare', '문서가 연결되지 않은 할 일', pick.filter(of.bare), true) : '', want('done') ? part('done', '최근 7일에 끝난 일', pick.filter(of.done), true) : ''].join('');
    return body || `<p class="muted">${m.sel === 'moved' ? `${esc(monHm(monView.at || Date.now()))}에 본 뒤로 바뀐 일이 없습니다.` : '지금 진행 중인 일이 없습니다.'}</p>`;
  }
  function monParts() {
    const {items, unknown, left, todos, docs} = monGather(), {at, chg} = monSince(items, unknown, true), m = monState(), tie = monTies(), cases = R.monCases({items, todos, docs, ties: tie.yes, today: today()}), alike = R.monAlike(cases, {no: tie.no});
    monView = {items, cases, alike, chg, at, left}; const n = f => cases.filter(f).length, ag = Object.values(R.monAgents({msg: monMsg()})).filter(x => x.live).map(x => x.text);
    const lens = segBar('볼 일', 'monPick', [['', '전체', n(c => c.state !== 'done')], ['moved', '바뀐 일', n(c => c.keys.some(k => chg.has(k)))], ['me', '내가 할 것', n(c => c.state === 'me')], ['other', '다른 사람 차례', n(c => c.state === 'other')], ['done', '끝난 일', n(c => c.state === 'done')]], v => v === m.sel);
    const miss = Object.keys(unknown).filter(k => k !== 'money').map(k => (R.MON_SRC.find(x => x.id === k) || {}).label), note = [ag.length ? `비서가 ${ag.join(', ')} 중` : '', chg.size ? `바뀐 일은 ${monHm(at)}에 본 뒤의 것` : '', miss.length ? `모두 읽지 못한 곳: ${miss.join(', ')}` : ''].filter(Boolean).join(' · ');
    return {lens: lens + (m.sel === 'moved' && chg.size ? '<button type="button" class="btn sm" data-act="monSeenAll">모두 확인함</button>' : '') + `<p>${esc(note)}</p>`, list: monListHtml(cases, alike)};
  }
  function vMonitor() {
    const p = monParts();
    return `${pgh('업무 흐름')}<div class="mon-lens" id="monLens">${p.lens}</div><p class="vh" id="monSay" role="status"></p><div class="mf" id="monMap"><div id="monList">${p.list}</div><div class="mon-tip" id="monTip" aria-hidden="true" hidden><b></b><span></span></div></div>`;
  }
  /** 지나온 문서를 가리키면 제목과 번호가 뜬다. */
  function monDraw() {
    const map = $('#monMap'), tip = $('#monTip'); if (!map || map.monOn) return; map.monOn = true;
    const show = e => { const n = e.target.closest('.mf-n'); if (!n) { tip.hidden = true; return; } tip.firstChild.textContent = n.dataset.tip; tip.lastChild.textContent = n.dataset.sub; tip.hidden = false; const a = map.getBoundingClientRect(), b = n.getBoundingClientRect(); tip.style.transform = `translate(${Math.round(Math.max(0, Math.min(a.width - tip.offsetWidth, b.left - a.left - 12)))}px,${Math.round(b.top - a.top - tip.offsetHeight - 6)}px)`; };
    map.addEventListener('pointerover', show); map.addEventListener('focusin', show); map.addEventListener('pointerleave', () => { tip.hidden = true; }); map.addEventListener('focusout', () => { tip.hidden = true; });
  }
  /** 이 화면을 보고 있을 때만, 바뀐 구역만 다시 그린다(초점은 그대로). 여러 번 불려도 0.2초에 한 번이다. */
  let monTimer = 0;
  function monLive() {
    if (S.view !== 'monitor' || !S.open || monTimer) return;
    monTimer = setTimeout(() => { monTimer = 0; monPaint(); }, 200);
  }
  function monPaint() {
    if (S.view !== 'monitor' || !S.a || !$('#monMap')) return;
    if (typeof navNote === 'function') navNote();
    const p = monParts(), f = root.activeElement, back = f && f.closest && f.closest('#monMap,#monList,#monLens') && f.dataset.act ? `#${f.closest('#monMap,#monList,#monLens').id} [data-act="${f.dataset.act}"][data-v="${CSS.escape(f.dataset.v || '')}"]` : '';
    for (const [id, k] of [['#monLens', 'lens'], ['#monList', 'list']]) htmlSet($(id), p[k]);
    monDraw();
    if (back && root.activeElement !== f) ($('#main').querySelector(back) || $('#monList h2'))?.focus({preventScroll: true}); // 누른 단추가 사라졌으면(전체 보기·더 보기) 목록 제목으로
  }
  /** 화면을 열 때 비어 있는 자료만 읽는다. */
  function monEnsure() {
    monDraw();
    const m = monState(), owner = currentKey, done = () => { if (currentKey === owner) monLive(); };
    if (GW.teamPlanned) loadApps().catch(() => {}).finally(done);
    if (!TD.list && !TD.busy && !TD.err && typeof todoGwOk === 'function' && todoGwOk()) Promise.resolve(todoLoad({sweep: false})).catch(() => {}).finally(done);
    if (m.busy || Date.now() - m.at < MON_FRESH) return;
    m.busy = true; m.at = Date.now();
    const jobs = [], keep = (p, ok, bad) => jobs.push(p.then(v => { if (currentKey === owner) ok(v); }, e => { if (currentKey === owner) { bad(); logError('monitor', e.message); } }));
    const day = off => new Date(Date.parse(today() + 'T00:00:00Z') + off * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
    if (typeof GW.myReservations === 'function' && allowed('resource')) keep(GW.myReservations({from: day(-7), to: day(60)}), l => { m.res = l; m.resErr = false; }, () => { m.resErr = true; });
    // 결재 목록은 30건까지만 와서, 오래 멈춘 내 상신문서가 빠질 수 있다. 석 달 치를 한 번 더 읽는다.
    if (typeof GW.submittedRange === 'function') keep(GW.submittedRange({days: 400, size: 1000}), r => { m.sub = r.docs; }, () => {});
    Promise.all(jobs).finally(() => { m.busy = false; done(); });
  }
  chatRegisterTool({
    name: 'get_workflow', label: '업무 흐름 확인', kind: 'read',
    description: '그룹웨어의 일이 지금 어떤 상태이고 누구 차례인지(내 차례, 기다리는 일, 멈춘 일, 최근 7일에 끝난 일). changed: true면 사용자가 지난번 업무 흐름을 본 뒤 바뀐 일(새로 생김·차례가 넘어감·끝남)만. stage: now(바로 처리)|mine(처리할 일)|check(확인할 일)|other(기다리는 일)|done(끝난 일), who: 기다리는 일을 쥔 사람.',
    params: {type: 'object', properties: {stage: {type: 'string', enum: ['now', 'mine', 'check', 'other', 'done']}, who: {type: 'string'}, changed: {type: 'boolean'}, limit: {type: 'number'}}},
    run: async a => {
      if (!S.a) return chatNotReady();
      if (GW.teamPlanned) { try { await loadApps(); } catch { /* 읽지 못한 곳으로 적힌다 */ } }
      const {items, unknown} = monGather(), {at, chg} = monSince(items, unknown, false), g = R.monGraph(items, {unknown, changes: chg}), s = g.summary, stage = Object.fromEntries(R.MON_STAGE.map(x => [x.id, x.label])), miss = Object.keys(unknown).map(k => R.MON_SRC.find(x => x.id === k).label);
      const open = {type: 'nav', label: '업무 흐름 화면 열기', view: 'monitor'}, card = (title, l, row) => (l.length ? [{type: 'list', title, items: l.slice(0, chatLim(a.limit, 10, 30)).map(x => ({title: x.title, ...row(x), ...(x.open && x.open.act.startsWith('chatOpen') ? {act: x.open} : {})})), more: Math.max(0, l.length - chatLim(a.limit, 10, 30))}] : []);
      if (a.changed) {
        if (!at) return {ok: true, text: '업무 흐름을 아직 연 적이 없어 견줄 지난번 모습이 없습니다. 한 번 열어 두면 다음부터 그 사이 바뀐 일을 알려 드립니다.', data: {count: 0, first: true}, cards: [open]};
        const kind = x => chg.get(x.key).kind, n = R.MON_CHG.map(k => [k, items.filter(x => chg.has(x.key) && kind(x) === k.id)]).filter(x => x[1].length), l = n.flatMap(x => x[1]);
        return {ok: true, text: `${monHm(at)}에 업무 흐름을 본 뒤로 바뀐 일은 ${l.length ? `${l.length}건입니다(${n.map(([k, v]) => `${k.label} ${v.length}건`).join(', ')}).` : '없습니다.'}${miss.length ? ` 모두 확인하지 못한 곳: ${miss.join(', ')}.` : ''}`, data: {count: l.length, since: new Date(at).toISOString(), ...Object.fromEntries(n.map(([k, v]) => [k.id, v.length])), partial: miss.length > 0},
          cards: [...card('바뀐 일', l, x => ({sub: chg.get(x.key).text, badge: R.MON_CHG.find(k => k.id === kind(x)).label, tone: kind(x) === 'me' ? 'urgent' : 'info'})), open]};
      }
      const rows = R.monSort(a.stage || a.who ? items.filter(x => (!a.stage || x.stage === a.stage) && (!a.who || x.who.includes(String(a.who).trim()))) : [...items.filter(x => x.stage === 'now'), ...R.monStuck(items)]);
      return {ok: true, text: `지금 내 차례는 ${s.me}건(바로 처리 ${s.now}건), 다른 사람을 기다리는 일은 ${s.other - s.later}건입니다.${s.later ? ` 내가 미룬 일이 ${s.later}건 더 있습니다.` : ''} 그 가운데 ${R.MON_STUCK_DAYS}일 이상 지난 것은 ${s.stuck}건, 최근 ${R.MON_DONE_DAYS}일 일 가운데 끝난 것은 ${s.done}건입니다.${miss.length ? ` 모두 확인하지 못한 곳: ${miss.join(', ')}.` : ''}`, data: {count: rows.length, me: s.me, now: s.now, other: s.other, stuck: s.stuck, done: s.done, partial: miss.length > 0},
        cards: [...card(a.stage ? stage[a.stage] : a.who ? '차례인 일' : '먼저 볼 것', rows, x => ({sub: [x.who, x.what, x.days ? `${x.days}일${x.stage === 'done' ? ' 전' : '째'}` : ''].filter(Boolean).join(' · '), badge: stage[x.stage], tone: x.stage === 'now' ? 'urgent' : 'info'})), open]};
    },
  });
  HOME_ACTS.monPick = (el, v) => { const m = monState(); m.sel = m.sel === v ? '' : v || ''; monPaint(); $('#monSay').textContent = text1($('#monLens .on')) + '건을 보입니다'; };
  const text1 = e => (e ? e.textContent.trim() : '');
  HOME_ACTS.monFold = (el, v) => { const m = monState(); m.open = {...(m.open || {}), [v]: !(m.open || {})[v]}; monPaint(); };
  /** 같은 일이라고 고른 것. 이 브라우저의 계정별 자료에만 적고 그룹웨어의 할 일은 바꾸지 않는다. */
  HOME_ACTS.monTie = (el, v) => { const g = monView && monView.alike.find(x => x.key === v), t = monTies(); if (!g) return; const k = g.cases.map(c => c.keys[0]); store.set('flowTies', {...t, yes: [...t.yes, ...k.slice(1).map(x => [k[0], x])].slice(-200)}); monPaint(); toast(`「${g.name}」 ${k.length}건을 한 줄로 이었습니다.`); };
  HOME_ACTS.monUntie = (el, v) => { const t = monTies(); store.set('flowTies', {...t, no: [...t.no, v].slice(-100)}); monPaint(); };
  /** 바뀐 일을 모두 봤다: 지금 모습을 새 기준으로 삼는다. */
  HOME_ACTS.monSeenAll = () => { const {items, unknown} = monGather(), shot = R.monShot(R.monSeen(store.get('flowSeen', null), Date.now()).last, items, {unknown, at: Date.now()}); store.set('flowSeen', {base: shot, last: shot}); monState().sel = ''; monPaint(); $('#monSay').textContent = '바뀐 일을 모두 확인한 것으로 했습니다'; };
  HOME_ACTS.monTodo = (el, v) => { if (go('mytodo')) todoOpen(v); };
  // 뒤로·앞으로(NAV_AT, core/views.js): 고른 칸
  if (typeof NAV_AT === 'object') NAV_AT.monitor = {at: () => monState().sel || '', put: v => { Object.assign(monState(), {sel: v, all: false}); }};
