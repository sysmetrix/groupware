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
    else if (m.resErr) unknown.res = no;
    else if (m.res.more) unknown.res = '예약이 더 있을 수 있습니다';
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
    return {items, unknown, left: R.monLeft(from)};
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

  // ---------- 지도: 일 한 건이 가닥 하나 ----------
  // 칸은 글자로, 가닥은 뒤에 깔린 그림(#monWire) 하나로 그린다. 자료가 바뀌면 가닥을 새로 만들지 않고 같은 일의 가닥을 새 자리로 옮긴다.
  // 색은 검정과 청록뿐이다. 급한 일과 오래된 일은 색이 아니라 짙은 가닥으로, 지금 가리키거나 고른 것만 청록으로 보인다.
  const MON_LENS = [['', '전체', 'total'], ['moved', '바뀐 일', 'moved'], ['stage:now', '바로 처리', 'now'], ['hold:me', '내 차례', 'me'], ['stage:other', '기다리는 일', 'other'], ['stuck', `${R.MON_STUCK_DAYS}일 이상`, 'stuck'], ['stage:done', '끝난 일', 'done']];
  let monHot = null, monView = null, monSize = null; // 가리킨 것 {id}|{key}, 마지막으로 그린 것 {items, g, lay}, 폭을 지켜보는 관찰자
  function monColsHtml(g, lay) {
    const m = monState(), ag = R.monAgents({msg: monMsg(), runs: monRuns, labels: monLabels()});
    const node = (c, n) => {
      const cnt = n.unknown && !n.n ? '?' : n.n, sub = n.unknown || (n.stuck ? `${n.stuck}건이 ${R.MON_STUCK_DAYS}일 이상 지남` : ''), b = lay.box[n.id];
      return `<button type="button" class="mon-n${n.n ? '' : ' none'}${n.id === 'stage:now' && n.n ? ' key' : ''}" style="top:${b.y}px;height:${b.h}px" data-act="monPick" data-v="${esc(n.id)}" aria-pressed="${m.sel === n.id}" aria-label="${esc(`${c.label} ${n.label}, ${cnt === '?' ? '확인 불가' : cnt + '건'}${sub ? ', ' + sub : ''}`)}"${sub ? ` title="${esc(sub)}"` : ''}><b>${esc(n.label)}</b>${n.stuck ? `<small>${R.MON_STUCK_DAYS}일 이상 ${esc(n.stuck)}건</small>` : ''}<i data-n="${esc(cnt)}">${esc(cnt)}</i></button>`;
    };
    // 담당은 자기가 살피는 칸들 옆에 묶어 둔다. 쉬는 중이면 빈 점만, 일하면 하는 일을 적는다.
    const agent = a => {
      const own = g.cols[0].nodes.filter(n => 'agent:' + n.agent === a.id).map(n => lay.box[n.id]), y = own[0].y, h = own[own.length - 1].y + own[own.length - 1].h - y, s = ag[a.id.slice(6)], say = s.live ? s.text : Date.now() - s.at < MON_FRESH ? `${monHm(s.at)} ${s.text}${s.state === 'err' ? ' 실패' : ''}` : '';
      return `<button type="button" class="mon-a${s.live ? ' live' : ''}" style="top:${y}px;height:${h}px" data-act="monPick" data-v="${esc(a.id)}" aria-pressed="${m.sel === a.id}" aria-label="${esc(`${a.label}, 살피는 일 ${a.n}건, ${s.live ? '일하는 중 ' + say : say || '지금은 쉬는 중'}`)}"><b>${esc(a.label.replace(/ 담당$/, ''))}</b><small>${esc(say)}</small></button>`;
    };
    const col = (id, label, html) => `<section class="mon-c mon-c-${id}" aria-label="${esc(label)}"><h2>${esc(label)}</h2><div class="mon-b" style="height:${lay.height}px">${html}</div></section>`;
    return col('agent', '살피는 비서', g.agents.map(agent).join('')) + g.cols.map(c => col(c.id, c.label, c.nodes.map(n => node(c, n)).join(''))).join('');
  }
  /** 가닥을 그리거나 새 자리로 옮긴다. 화면에 처음 들어올 때와 새로 생긴 일만 왼쪽에서 흘러 들어온다. */
  function monDraw() {
    const map = $('#monMap'), svg = $('#monWire'); if (!map || !svg || !monView) return;
    if (!map.monOn) { map.monOn = true; monListen(map); if (typeof ResizeObserver === 'function') { if (monSize) monSize.disconnect(); monSize = new ResizeObserver(() => monDraw()); monSize.observe(map); } }
    const at = map.getBoundingClientRect(), edge = (id, side) => { const c = map.querySelector('.mon-c-' + id); return c ? Math.round(c.getBoundingClientRect()[side] - at.left) : 0; };
    if (!at.width || getComputedStyle(svg).display === 'none') { map.monX = null; return monLight(); }
    const x = map.monX = [edge('src', 'right'), edge('stage', 'left'), edge('stage', 'right'), edge('hold', 'left')], {strands, height} = monView.lay, NS = 'http://www.w3.org/2000/svg';
    svg.setAttribute('width', at.width); svg.setAttribute('height', height);
    const had = svg.monKeys || (svg.monKeys = new Map()), again = typeof motionKey === 'string' && motionKey === 'monitor|data' && !had.size, seen = new Set(); // again: 자동 새로고침이 화면을 다시 만든 것뿐이라 연출하지 않는다
    strands.forEach((s, i) => {
      let p = had.get(s.id); seen.add(s.id);
      if (!p) { p = document.createElementNS(NS, 'path'); p.setAttribute('pathLength', '1'); p.dataset.k = s.key; if (!again) { p.classList.add('in'); p.style.setProperty('--i', Math.min(i, 40)); p.addEventListener('animationend', () => p.classList.remove('in'), {once: true}); } had.set(s.id, p); svg.append(p); }
      p.setAttribute('d', R.monPath(s, x)); p.classList.toggle('key', s.tone === 'key'); p.classList.toggle('faint', s.tone === 'faint');
    });
    for (const [k, p] of had) if (!seen.has(k)) { p.remove(); had.delete(k); }
    // 바뀐 일이 지난번에 지나던 길. 가리키거나 골랐을 때만 점선으로 보인다
    svg.querySelectorAll('path.was').forEach(p => p.remove());
    for (const s of strands) { const w = R.monWas(monView.lay, s, monView.chg.get(s.key)); if (w) { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', 'was'); p.dataset.k = s.key; p.setAttribute('d', R.monPath(w, x)); svg.prepend(p); } }
    monLight(); monFlow();
    const m = monState(); if (monView.g.summary.moved && m.told !== monView.at) { m.told = monView.at; if (!m.sel) monFlow(true, 'moved'); } // 열면 바뀐 일에 빛이 한 번 지나간다
  }
  /** 가리킨 것(없으면 고른 것)에 이어진 칸과 가닥만 남긴다. 다시 그리지 않고 표시만 바꾼다. */
  function monLight() {
    const map = $('#monMap'); if (!map || !monView) return;
    const {items, g} = monView, sel = monState().sel, id = monHot ? monHot.id : sel, key = monHot && monHot.key, on = key ? items.filter(x => x.key === key) : id ? items.filter(x => g.of(x, id)) : null, keys = on && new Set(on.map(x => x.key));
    map.classList.toggle('lit', !!on);
    for (const p of map.querySelectorAll('#monWire > path:not(.run)')) p.classList.toggle('on', !!on && keys.has(p.dataset.k));
    for (const b of map.querySelectorAll('.mon-n,.mon-a')) {
      const v = b.dataset.v, part = on ? on.filter(x => g.of(x, v)).reduce((s, x) => s + x.n, 0) : 0, i = b.querySelector('i');
      b.classList.toggle('dim', !!on && !part && v !== id); b.classList.toggle('on', !!on && (v === id || !!part)); b.classList.toggle('pick', v === sel);
      if (i) { const all = i.dataset.n, some = part && String(part) !== all; if (i.textContent !== (some ? String(part) : all)) i.textContent = some ? part : all; if (some) i.dataset.of = '/' + all; else delete i.dataset.of; }
    }
    for (const r of root.querySelectorAll('#monList .mon-r')) r.classList.toggle('on', !!key && r.dataset.k === key);
  }
  /**
   * 가닥을 따라 흐르는 빛. once: 방금 고른 일이 어디로 가는지 한 번. 그 밖에는 일하는 담당의 가닥에서 이어진다.
   * 조회는 1초도 안 걸리는 일이 많아, 끝났다고 바로 끄지 않고 가던 빛은 끝까지 보낸다. 3초 안에 끝난 조회는 이 화면을 막 연 때도 한 번 보인다.
   */
  function monFlow(once = false, id = monState().sel) {
    const svg = $('#monWire'); if (!svg || !svg.monKeys || !monView || (typeof motionOff === 'function' && motionOff())) return;
    const {items, g, lay} = monView, whose = new Map(items.map(x => [x.key, x]));
    const run = (want, cls, who = '') => lay.strands.filter(s => want(whose.get(s.key))).slice(0, 80).forEach((s, i) => { const p = svg.monKeys.get(s.id); if (!p) return; const c = p.cloneNode(); c.removeAttribute('style'); c.setAttribute('class', 'run ' + cls); c.dataset.who = who; c.style.setProperty('--i', i % 12); if (cls === 'once') c.addEventListener('animationend', () => c.remove(), {once: true}); svg.append(c); });
    if (once) { svg.querySelectorAll('.run.once').forEach(p => p.remove()); if (id) run(x => g.of(x, id), 'once'); return; }
    const ag = R.monAgents({msg: monMsg()}), shape = lay.height + '/' + svg.getAttribute('width') + '/' + lay.strands.length;
    if (svg.monShape !== shape) { svg.monShape = shape; svg.querySelectorAll('.run.loop').forEach(p => p.remove()); } // 가닥의 자리가 바뀌면 옛 자리의 빛은 지운다
    for (const who of Object.keys(ag)) {
      const lit = [...svg.querySelectorAll(`.run.loop[data-who="${who}"]`)], just = Date.now() - (monDoneAt[who] || 0) < 3000;
      if (ag[who].live) { if (lit.some(p => p.monEnd)) lit.forEach(p => p.remove()); if (!lit.length || lit[0].monEnd) run(x => x.agent === who, 'loop', who); continue; }
      if (!lit.length && just) { run(x => x.agent === who, 'loop', who); lit.push(...svg.querySelectorAll(`.run.loop[data-who="${who}"]`)); }
      delete monDoneAt[who];
      for (const p of lit) if (!p.monEnd) { p.monEnd = true; p.addEventListener('animationiteration', () => p.remove(), {once: true}); }
    }
  }
  /** 가리키면 이어진 길이 켜지고, 가닥 위에서는 그 일이 무엇인지 보인다. 누르면 연다(#monHit의 data-act). */
  function monListen(map) {
    const hit = $('#monHit'), tip = $('#monTip'), set = h => { if ((h && (h.id || h.key)) === (monHot && (monHot.id || monHot.key))) return; monHot = h; monLight(); };
    const off = () => { tip.hidden = true; delete hit.dataset.act; delete hit.dataset.v; hit.classList.remove('can'); };
    map.addEventListener('pointermove', e => {
      const n = e.target.closest('.mon-n,.mon-a'); if (n) { off(); return set({id: n.dataset.v}); }
      const at = map.getBoundingClientRect(), top = hit.getBoundingClientRect().top, s = map.monX && monView && R.monStrandAt(monView.lay.strands, map.monX, e.clientX - at.left, e.clientY - top); if (!s) { off(); return set(null); }
      const x = monView.items.find(i => i.key === s.key), can = x.open && e.pointerType !== 'touch';
      if (!monHot || monHot.key !== s.key) { tip.firstChild.textContent = x.title; tip.lastChild.textContent = [monNodeOf(monView.g, s.s).label, monNodeOf(monView.g, s.g).label, x.who || (s.h ? '나' : ''), x.days ? `${x.days}일${x.stage === 'done' ? ' 전' : '째'}` : ''].filter(Boolean).join(' → ').replace(/ → (\d+일)/, ' · $1'); const c = monView.chg.get(x.key); if (c) tip.lastChild.textContent += c.from ? ` (지난번: ${c.text.split(' → ')[0]})` : ' (새로 생김)'; }
      tip.hidden = false; hit.classList.toggle('can', !!can); if (can) { hit.dataset.act = x.open.act === 'todo' ? 'monTodo' : x.open.act; hit.dataset.v = x.open.v; } else { delete hit.dataset.act; delete hit.dataset.v; }
      const w = tip.offsetWidth, px = e.clientX - at.left, py = e.clientY - top; tip.style.transform = `translate(${Math.round(Math.max(0, Math.min(at.width - w, px - w / 2)))}px,${Math.round(py > tip.offsetHeight + 22 ? py - tip.offsetHeight - 14 : py + 20)}px)`;
      set({key: s.key});
    });
    map.addEventListener('pointerleave', () => { off(); set(null); });
    const focus = e => { const n = e.target.closest('.mon-n,.mon-a,.mon-r'); if (n && n.matches(':focus-visible')) set(n.dataset.k ? {key: n.dataset.k} : {id: n.dataset.v}); }, list = $('#monList');
    map.addEventListener('focusin', focus); map.addEventListener('focusout', () => set(null)); list.addEventListener('focusin', focus); list.addEventListener('focusout', () => set(null));
    list.addEventListener('pointerover', e => { const r = e.target.closest('.mon-r'); set(r ? {key: r.dataset.k} : null); }); list.addEventListener('pointerleave', () => set(null));
  }
  const monNodeOf = (g, id) => { if (id === 'stuck') return {id, label: `${R.MON_STUCK_DAYS}일 이상 지난 일`, n: g.summary.stuck, col: {id: 'lens'}}; if (id === 'moved') return {id, label: '바뀐 일', n: g.summary.moved, col: {id: 'lens'}}; const a = g.agents.find(x => x.id === id); if (a) return {...a, col: {id: 'agent'}}; for (const c of g.cols) { const n = c.nodes.find(x => x.id === id); if (n) return {...n, col: c}; } return null; };
  function monListHtml(g, items, unknown) {
    const m = monState(), n = monNodeOf(g, m.sel), stage = Object.fromEntries(R.MON_STAGE.map(s => [s.id, s.label])), src = Object.fromEntries(R.MON_SRC.map(s => [s.id, s.label])), diff = m.sel === 'moved', {chg, at} = monView, kinds = R.MON_CHG.map(x => x.id), kind = x => chg.get(x.key).kind;
    const first = [...items.filter(x => x.stage === 'now'), ...R.monStuck(items)], list = n ? R.monSort(items.filter(x => g.of(x, n.id))).sort((a, b) => (diff ? kinds.indexOf(kind(a)) - kinds.indexOf(kind(b)) : 0)) : first, lim = m.all ? 200 : 8;
    const word = x => (diff ? R.MON_CHG[kinds.indexOf(kind(x))].label : !n && x.stage === 'other' ? `${R.MON_STUCK_DAYS}일 이상` : stage[x.stage]);
    const row = (x, i, l) => `<li style="--i:${Math.min(i, 12)}"><button type="button" class="mon-r" data-k="${esc(x.key)}" ${!x.open ? 'disabled' : x.open.act === 'todo' ? `data-act="monTodo" data-v="${esc(x.open.v)}"` : `data-act="${esc(x.open.act)}" data-v="${esc(x.open.v)}"`}><span class="mon-s${x.stage === 'now' ? ' key' : ''}"><span${(n && n.col.id === 'stage') || (i && word(l[i - 1]) === word(x)) ? ' class="vh"' : ''}>${esc(word(x))}</span></span><span class="mon-x"><b class="ch-li-t">${esc(x.title)}</b><small>${esc((diff ? [src[x.src], chg.get(x.key).text] : [src[x.src], x.who, x.what]).filter(Boolean).join(' · '))}</small></span><span class="mon-d">${x.days === null || x.n > 1 ? '' : x.stage === 'done' ? (x.days ? `${x.days}일 전` : '오늘 끝냄') : x.days ? `${x.days}일째` : '오늘'}</span></button></li>`;
    const rule = n && ['src:doc', 'agent:docs'].includes(n.id) ? `<p class="muted">결재·공문은 내 결재 차례, 나를 지정한 접수, 내가 올리거나 접수한 문서, 내 할 일에 연결한 문서만 셉니다.${monView.left ? ` 나머지 ${esc(monView.left)}건은 넣지 않았습니다. <button type="button" class="btn sm" data-act="view" data-v="approval">결재·메일에서 보기</button>` : ''}</p>` : '';
    const why = rule + (n && n.unknown ? `<p class="muted">${esc(n.label)}: ${esc(n.unknown)}${n.id === 'src:money' ? ' <button type="button" class="btn sm" data-act="expAudit">지출 점검 열기</button>' : ''}</p>` : '');
    return `<h2 tabindex="-1">${n ? `${esc(n.id === 'hold:me' ? '내 차례' : n.col.id === 'hold' ? n.label + ' 차례' : n.label)} <span class="muted">${n.unknown && !n.n ? '미확인' : esc(n.n) + '건'}</span>` : '먼저 볼 것'}${n ? `${diff && list.length ? '<button type="button" class="btn sm" data-act="monSeenAll">모두 확인함</button>' : ''}<button type="button" class="btn sm ghost" data-act="monPick" data-v="">전체 보기</button>` : ''}</h2>${diff ? list.length ? '' : `<p class="muted">${esc(at ? `${monHm(at)}에 본 뒤로 바뀐 일이 없습니다.` : '지금 모습을 기억해 두었습니다. 다음에 열면 그 사이 바뀐 일이 여기에 보입니다.')}</p>` : why}${list.length ? `<ul class="mon-l${m.fresh ? ' fresh' : ''}${n && n.col.id === 'stage' ? ' flat' : ''}">${list.slice(0, lim).map(row).join('')}</ul>${list.length > lim ? `<button type="button" class="btn sm" data-act="monMore">${list.length - lim}줄 더 보기</button>` : ''}` : (n && n.unknown) || diff ? '' : `<p class="muted">${n ? '여기에는 지금 일이 없습니다.' : '바로 처리할 일과 오래 기다린 일이 없습니다.'}</p>`}`;
  }
  function monParts() {
    const {items, unknown, left} = monGather(), {at, chg} = monSince(items, unknown, true), g = R.monGraph(items, {unknown, changes: chg}), m = monState(), s = g.summary, miss = Object.keys(unknown).length;
    if (m.sel && !monNodeOf(g, m.sel)) m.sel = ''; // 고른 사람이 목록에서 빠졌다
    const lay = R.monLayout(g, items); monView = {items, g, lay, chg, at, left};
    const note = [s.moved ? `바뀐 일은 ${monHm(at)}에 본 뒤의 것` : '', s.nowTodo ? `바로 처리에 개인 할 일 ${s.nowTodo}건 포함` : '', s.todo ? `내 차례에 개인 할 일 ${s.todo}건 포함` : '', s.later ? `기다리는 일에 내가 미룬 ${s.later}건 포함` : '', s.oldest ? `가장 오래된 일은 ${s.oldest.days}일째, 지금 ${s.oldest.who} 차례` : '', miss ? `모두 읽지 못한 곳 ${miss}곳` : ''].filter(Boolean).join(' · ');
    const lens = segBar('볼 일', 'monPick', MON_LENS.map(([id, name, k]) => [id, name, k === 'total' ? g.total : s[k]]), id => id === m.sel) + `<p>${esc(note)}</p>`;
    return {lens, cols: monColsHtml(g, lay), list: monListHtml(g, items, unknown)};
  }
  /** 보는 범위: 내 업무 지도(이 파일)와 부서 전체(monitor/dept.js). */
  const monModeHtml = () => `<div class="bar mon-mode">${segBar('보는 범위', 'monMode', [['', '내 업무'], ['dept', '부서 전체']], monState().mode || '')}</div>`;
  function vMonitor() {
    if (monState().mode === 'dept') return vDept();
    const p = monParts();
    return `${pgh('업무 흐름')}${monModeHtml()}<div class="mon-lens" id="monLens">${p.lens}</div><p class="vh" id="monSay" role="status"></p><div class="mon-map" id="monMap" role="group" aria-label="업무 흐름 지도. 칸을 누르면 아래에 그 일만 보입니다"><div class="mon-hit" id="monHit"><svg id="monWire" aria-hidden="true"></svg><div class="mon-tip" id="monTip" aria-hidden="true" hidden><b class="ch-li-t"></b><span></span></div></div><div class="mon-cols" id="monCols">${p.cols}</div></div><div class="mon-under"><section id="monList" aria-label="일 목록">${p.list}</section></div>`;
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
    for (const [id, k] of [['#monLens', 'lens'], ['#monCols', 'cols'], ['#monList', 'list']]) htmlSet($(id), p[k]);
    monDraw();
    if (back && root.activeElement !== f) ($('#main').querySelector(back) || $('#monList h2'))?.focus({preventScroll: true}); // 누른 단추가 사라졌으면(전체 보기·더 보기) 목록 제목으로
  }
  /** 화면을 열 때 비어 있는 자료만 읽는다. */
  function monEnsure() {
    if (monState().mode === 'dept') return deptEnsure();
    monHot = null; monDraw();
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
  HOME_ACTS.monPick = (el, v) => { const m = monState(); m.sel = m.sel === v ? '' : v || ''; m.all = false; m.fresh = true; monHot = null; monPaint(); m.fresh = false; monFlow(true); monShow(); };
  /** 고른 결과를 읽어 주고, 단이 위아래로 쌓인 좁은 화면에서는 목록까지 내려간다. */
  function monShow() {
    const h = $('#monList h2'), say = $('#monSay'); if (!h || !say) return;
    say.textContent = monState().sel ? h.firstChild.textContent.trim() + ' ' + (h.querySelector('.muted')?.textContent || '') + '을 아래에 보였습니다' : '전체를 보입니다';
    if (getComputedStyle($('#monHit')).display === 'none' && monState().sel) h.scrollIntoView({block: 'start', behavior: 'smooth'});
  }
  /** 바뀐 일을 모두 봤다: 지금 모습을 새 기준으로 삼는다. */
  HOME_ACTS.monSeenAll = () => { const {items, unknown} = monGather(), shot = R.monShot(R.monSeen(store.get('flowSeen', null), Date.now()).last, items, {unknown, at: Date.now()}); store.set('flowSeen', {base: shot, last: shot}); monState().sel = ''; monPaint(); $('#monSay').textContent = '바뀐 일을 모두 확인한 것으로 했습니다'; };
  HOME_ACTS.monMore = () => { monState().all = true; monPaint(); };
  HOME_ACTS.monTodo = (el, v) => { if (go('mytodo')) todoOpen(v); };
  // 뒤로·앞으로(NAV_AT, core/views.js): 고른 칸
  if (typeof NAV_AT === 'object') NAV_AT.monitor = {at: () => (monState().mode === 'dept' ? 'dept/' + deptState().sel : monState().sel || ''), put: v => { const d = /^dept\/(.*)$/s.exec(String(v)); if (d) { monState().mode = 'dept'; deptState().sel = d[1]; } else Object.assign(monState(), {mode: '', sel: v, all: false}); }};
  HOME_ACTS.monMode = (el, v) => { monState().mode = v; renderMain(); $(`[data-act="monMode"][data-v="${v}"]`)?.focus(); };
