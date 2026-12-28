// GW 비서 · 업무 흐름(v1.250, 가닥 v1.252, 일마다 원인 그물과 읽는 칸 v1.264): 그룹웨어의 일이 어디서 들어와 누가 살피고, 지금 어떤 상태이며, 누구 차례인지를 한 지도로 보인다.
// 새 조회 주소는 없다. 비서가 이미 읽는 자료(결재·메일·공지·근태·할 일·예약·지출 점검)를 모으고, 화면을 열 때 비어 있는 것만 10분에 한 번 읽는다. 계산은 monitor-model.mjs.
// '바뀐 일'(v1.254): 지난번 본 모습(일마다의 상태와 쥔 사람만, 이 브라우저의 계정별 자료 flowSeen)과 지금을 견준다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const MON_FRESH = 10 * 60000;
  const monRuns = []; // 이번에 연 동안의 도구 실행(이름·성공 여부만, 저장하지 않음)
  const monOut = new Set(); // 비서 대화 밖(명령줄·다른 AI 도구)에서 시킨 조회 가운데 지금 도는 것
  const monDoneAt = {}; // 담당마다 조회가 막 끝난 때. 짧은 조회도 빛이 한 번은 지나가게 한다
  const monState = () => { if (!S.mon || S.mon.owner !== currentKey) { S.mon = {owner: currentKey, sel: '', peek: '', all: false, res: null, resErr: false, sub: null, at: 0, busy: false, fresh: false}; monRuns.length = 0; monOut.clear(); for (const k of Object.keys(monDoneAt)) delete monDoneAt[k]; } return S.mon; };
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
    if (un.attendance || un.leave) unknown.att = no; else if (!apps) unknown.att = appsError() ? no : '신청 내역을 조회 중입니다';
    if (!allowed('resource')) unknown.res = '관리자 설정으로 꺼져 있습니다'; else if (!m.res) unknown.res = m.resErr || typeof GW.myReservations !== 'function' ? no : '읽는 중입니다';
    else if (m.resErr) unknown.res = no;
    else if (m.res.more) unknown.res = '예약이 더 있을 수 있습니다';
    const ev = typeof exaHomeCount === 'function' ? exaHomeCount() : null; if (!ev) unknown.money = '오늘 지출 점검을 아직 하지 않았습니다'; else if (ev.err) unknown.money = `자료 ${ev.err}개를 ${no}`;
    const todos = TD.list && (!TD.who || TD.who === currentKey) ? TD.list : null, me = String((S.raw.principal && S.raw.principal.empSeq) || '');
    if (!todos) unknown.todo = TD.err ? no : '읽는 중입니다'; else if (TD.cached || TD.err) unknown.todo = '이전 조회 목록입니다'; else if (TD.complete === false) unknown.todo = '일부만 읽었습니다';
    const mine = apps ? (apps.apps || []).filter(x => String(x.empCd) === String(apps.me) && x.deleteReqYn !== 'Y' && x.docdelYn !== 'N') : [];
    // 내가 할 일에 연결해 둔 문서(연결 항목과 메모 속 기안문 주소)
    const tied = t => [...((t.meta && t.meta.ln) || []), ...R.tdMemoLinks(t.memo || '', location.origin, {web: true}).map(R.tdMemoToLn)].filter(l => l && l.t === 'doc').map(l => (/^(?:u|sub):(\d+)$/.exec(String(l.k || '')) || [])[1]).filter(Boolean);
    const work = (todos || []).map(t => ({...t, links: t.done ? [] : [...new Set(tied(t))]})), from = {actions: S.a.actions.map(x => ({...x, mark: mark(x), markAt: markAt(x.key)})), links: work.flatMap(t => t.links)};
    const items = R.monItems({today: today(), me: (S.raw.principal && S.raw.principal.name) || '', ...from,
      going: R.stalledSubmitted(docs, new Date(), {days: 0, receipts: true, holidays: (d.schedule && d.schedule.holidays) || []}), submitted: docs, mails: (d.mail && d.mail.inbox && d.mail.inbox.records) || [],
      todos: work.map(t => ({...t, links: t.links.length, ...(t.done || t.mine || !t.owner || !me || t.owner === me ? {} : {away: t.ownerName || '다른 담당자'})})), apps: mine.map(x => ({id: [x.appDt, x.appSq, x.startDt].join('-'), title: `${ymd8(x.startDt).slice(5).replace('-', '/')} ${x.atNm || '근태 신청'}`, pending: String(x.approState) === '0', asked: x.appDt || '', start: x.startDt, doc: x.title || ''})), reservations: m.res || [], evidence: ev});
    return {items, unknown, left: R.monLeft(from), ties: R.monTies(items, work)};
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

  // ---------- 지도: 일 한 건이 원 하나, 가닥 하나 ----------
  // 가운데에 상태마다 한 띠로 일을 원으로 놓고, 들어온 곳(왼쪽)과 누구 차례(오른쪽)를 가닥으로 잇는다. 부서 전체(monitor/dept.js)와 같은 그물이다.
  // 자료가 바뀌면 원과 가닥을 새로 만들지 않고 같은 일을 새 자리로 옮긴다. 색은 검정과 청록뿐이다.
  const MON_LENS = [['', '전체', 'total'], ['moved', '변동 사항', 'moved'], ['stage:now', '즉시 처리', 'now'], ['hold:me', '내 처리 대상', 'me'], ['stage:other', '대기 업무', 'other'], ['stuck', `${R.MON_STUCK_DAYS}일 이상`, 'stuck'], ['stage:done', '종결 업무', 'done']];
  let monHot = null, monView = null, monSize = null; // 가리킨 것 {id}|{key}, 마지막으로 그린 것 {items, g, lay, …}, 폭을 지켜보는 관찰자
  function monColsHtml(g, lay) {
    const m = monState(), ag = R.monAgents({msg: monMsg(), runs: monRuns, labels: monLabels()});
    const node = (c, n) => {
      const cnt = n.unknown && !n.n ? '?' : n.n, sub = n.unknown || (n.stuck ? `${n.stuck}건이 ${R.MON_STUCK_DAYS}일 이상 지남` : ''), b = lay.box[n.id];
      return `<button type="button" class="mon-n${n.n ? '' : ' none'}${n.id === 'stage:now' && n.n ? ' key' : ''}" style="top:${b.y}px;height:${c.id === 'stage' ? 26 : b.h}px" data-act="monPick" data-v="${esc(n.id)}" aria-pressed="${m.sel === n.id}" aria-label="${esc(`${c.label} ${n.label}, ${cnt === '?' ? '확인 불가' : cnt + '건'}${sub ? ', ' + sub : ''}`)}"${sub ? ` title="${esc(sub)}"` : ''}><b>${esc(n.label)}</b><i data-n="${esc(cnt)}">${esc(cnt)}</i>${n.stuck ? `<small>${R.MON_STUCK_DAYS}일 이상 ${esc(n.stuck)}건</small>` : ''}</button>`;
    };
    // 담당은 자기가 살피는 칸들 위의 이름표다. 쉬는 중이면 빈 점만, 일하면 하는 일을 적는다.
    const agent = a => {
      const y = lay.box[g.cols[0].nodes.find(n => 'agent:' + n.agent === a.id).id].y - 20, s = ag[a.id.slice(6)], say = s.live ? s.text : Date.now() - s.at < MON_FRESH ? `${monHm(s.at)} ${s.text}${s.state === 'err' ? ' 실패' : ''}` : '';
      return `<button type="button" class="mon-a${s.live ? ' live' : ''}" style="top:${y}px" data-act="monPick" data-v="${esc(a.id)}" aria-pressed="${m.sel === a.id}" title="${esc(`${a.label}${say ? ' · ' + say : ''}`)}" aria-label="${esc(`${a.label}, 점검 대상 ${a.n}건, ${s.live ? '작동 중 ' + say : say || '대기 중'}`)}"><b>${esc(a.label.replace(/ 담당$/, ''))}</b><small>${esc(say)}</small></button>`;
    };
    const byY = l => [...l].sort((a, b) => lay.box[a.id].y - lay.box[b.id].y); // 화면에 보이는 순서로 옮겨 다니게 한다
    const col = (id, label, html) => `<section class="mon-c mon-c-${id}" aria-label="${esc(label)}"><h2>${esc(label)}</h2><div class="mon-b">${html}</div></section>`;
    return col('agent', '점검 비서', g.agents.map(agent).join('')) + g.cols.map(c => col(c.id, c.label, byY(c.nodes).map(n => node(c, n)).join(''))).join('');
  }
  /** 일마다 원 하나. 있던 원은 그대로 두고 자리만 옮긴다. 넘치는 일은 '외 n건' 원이 그 상태를 고른다. */
  function monDots() {
    const box = $('#monNodes'), {items, lay, chg} = monView, by = new Map(items.map(x => [x.key, x])), had = box.monHad || (box.monHad = new Map()), seen = new Set(), stage = Object.fromEntries(R.MON_STAGE.map(s => [s.id, s.label]));
    let last = null;
    for (const n of lay.nodes) {
      const id = n.rest ? 'rest:' + n.id : n.key, x = by.get(n.key), mark = n.rest ? `${n.rest}건` : R.monMark(x), name = n.rest ? '그 밖의 일' : x.title; seen.add(id);
      let b = had.get(id); if (!b) { b = document.createElement('button'); b.type = 'button'; b.append(document.createElement('i'), document.createElement('b')); b.firstChild.append(document.createElement('em')); had.set(id, b); }
      b.className = `dp-n mon-i ${n.rest ? 'rest' : `${x.stage}${x.stage === 'other' && x.days >= R.MON_STUCK_DAYS && x.who !== '내가 보류' ? ' old' : ''}${chg.has(x.key) ? ' new' : ''}`}`;
      b.dataset.act = n.rest ? 'monPick' : 'monPeek'; b.dataset.v = n.rest ? n.id : n.key; b.style.left = n.x + 'px'; b.style.top = n.y + 'px'; b.style.setProperty('--r', n.d / 2 + 'px'); b.firstChild.style.width = b.firstChild.style.height = n.d + 'px';
      const em = b.firstChild.firstChild; if (em.textContent !== mark) em.textContent = mark; if (b.lastChild.textContent !== name) b.lastChild.textContent = name;
      b.setAttribute('aria-label', n.rest ? `${stage[n.id.slice(6)]} 그 밖의 일 ${n.rest}건` : [x.title, stage[x.stage], x.who && x.who + ' 차례', x.what, chg.has(x.key) && '변동 사항'].filter(Boolean).join(', '));
      // 순서가 달라진 것만 옮긴다(옮기면 초점을 잃는다)
      const want = last ? last.nextSibling : box.firstChild; if (want !== b) box.insertBefore(b, want); last = b;
    }
    for (const [k, b] of had) if (!seen.has(k)) { b.remove(); had.delete(k); }
  }
  /** 폭에 맞춰 자리를 정하고 원과 가닥을 그린다. 화면에 처음 들어올 때와 새로 생긴 일만 왼쪽에서 흘러 들어온다. */
  function monDraw() {
    const map = $('#monMap'), svg = $('#monWire'); if (!map || !svg || !monView) return;
    if (!map.monOn) { map.monOn = true; monListen(map); peekKeep($('#monList'), () => 'my|' + monState().sel + '|' + monState().peek); if (typeof ResizeObserver === 'function') { if (monSize) monSize.disconnect(); monSize = new ResizeObserver(() => monDraw()); monSize.observe(map); } }
    const w = map.clientWidth || 820, {items, g, ties} = monView, lay = monView.lay = R.monLayout(g, items, w), {strands, height} = lay, NS = 'http://www.w3.org/2000/svg';
    map.style.setProperty('--h', height + 'px'); map.style.setProperty('--s', lay.side + 'px'); htmlSet($('#monCols'), monColsHtml(g, lay)); monDots();
    if (getComputedStyle(svg).display === 'none') return monLight();
    svg.setAttribute('width', w); svg.setAttribute('height', height);
    const had = svg.monKeys || (svg.monKeys = new Map()), again = typeof motionKey === 'string' && motionKey === 'monitor|data' && !had.size, seen = new Set(); // again: 자동 새로고침이 화면을 다시 만든 것뿐이라 연출하지 않는다
    strands.forEach((s, i) => {
      let p = had.get(s.id); seen.add(s.id);
      if (!p) { p = document.createElementNS(NS, 'path'); p.setAttribute('pathLength', '1'); p.dataset.k = s.key; p.classList.add('w'); if (!again) { p.classList.add('in'); p.style.setProperty('--i', Math.min(i, 40)); p.addEventListener('animationend', () => p.classList.remove('in'), {once: true}); } had.set(s.id, p); svg.append(p); }
      p.setAttribute('d', R.netPath(s.seg)); p.classList.toggle('key', s.tone === 'key'); p.classList.toggle('faint', s.tone === 'faint');
    });
    for (const [k, p] of had) if (!seen.has(k)) { p.remove(); had.delete(k); }
    // 다시 만드는 줄: 바뀐 일이 지난번에 지나던 길(점선, 고를 때만), 할 일과 연결한 문서를 잇는 줄, 내가 움직여야 하는 길의 빛
    svg.querySelectorAll('path.was,path.tie,path.amb').forEach(p => p.remove());
    const add = (cls, k, d, top) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls); p.dataset.k = k; p.setAttribute('d', d); if (top) svg.append(p); else svg.prepend(p); return p; }, at = new Map(lay.nodes.filter(n => n.key).map(n => [n.key, n]));
    for (const s of strands) { const old = R.monWas(lay, s, monView.chg.get(s.key), w); if (old) add('was', s.key, R.netPath(old.seg)); }
    for (const [a, b] of ties) { const p = at.get(a), q = at.get(b); if (!p || !q) continue; const bow = Math.max(30, Math.abs(p.y - q.y) / 3) * (p.x + q.x > w ? 1 : -1); add('tie', a, `M${p.x} ${p.y}C${p.x + bow} ${p.y} ${q.x + bow} ${q.y} ${q.x} ${q.y}`, true).dataset.b = b; }
    strands.filter(s => s.g === 'stage:now').slice(0, 24).forEach((s, i) => { const p = add('amb', s.key, R.netPath(s.seg), true); p.setAttribute('pathLength', '1'); p.style.setProperty('--d', `-${(i * .37 % 4).toFixed(2)}s`); });
    monLight(); monFlow();
    const m = monState(); if (g.summary.moved && m.told !== monView.at) { m.told = monView.at; if (!m.sel && !m.peek) monFlow(true, 'moved'); } // 열면 바뀐 일에 빛이 한 번 지나간다
  }
  /** 가리킨 것(없으면 보고 있는 일이나 고른 칸)에 이어진 칸과 가닥만 남긴다. 다시 그리지 않고 표시만 바꾼다. */
  function monLight() {
    const map = $('#monMap'); if (!map || !monView) return;
    const {items, g, ties} = monView, m = monState(), sel = m.sel, id = monHot ? monHot.id : m.peek ? '' : sel, key = monHot ? monHot.key : m.peek, on = key ? items.filter(x => x.key === key) : id ? items.filter(x => g.of(x, id)) : null, keys = on && new Set(on.map(x => x.key)), near = new Set(keys || []);
    if (keys) for (const [a, b] of ties) { if (keys.has(a)) near.add(b); if (keys.has(b)) near.add(a); }
    map.classList.toggle('lit', !!on);
    for (const p of map.querySelectorAll('#monWire > path:not(.run)')) p.classList.toggle('on', !!on && (keys.has(p.dataset.k) || keys.has(p.dataset.b)));
    for (const b of map.querySelectorAll('.mon-i')) { const v = b.dataset.v, rest = b.dataset.act === 'monPick'; b.classList.toggle('on', !!on && (rest ? on.some(x => g.of(x, v)) && !on.every(x => map.querySelector(`.mon-i[data-act="monPeek"][data-v="${CSS.escape(x.key)}"]`)) : near.has(v))); b.classList.toggle('pick', !rest && v === m.peek); if (!rest) attrSet(b, 'aria-pressed', String(v === m.peek)); }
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
  function monFlow(once = false, id = monState().sel, key = '') {
    const svg = $('#monWire'); if (!svg || !svg.monKeys || !monView || (typeof motionOff === 'function' && motionOff())) return;
    const {items, g, lay} = monView, whose = new Map(items.map(x => [x.key, x]));
    const run = (want, cls, who = '') => lay.strands.filter(s => want(whose.get(s.key))).slice(0, 80).forEach((s, i) => { const p = svg.monKeys.get(s.id); if (!p) return; const c = p.cloneNode(); c.removeAttribute('style'); c.setAttribute('class', 'run ' + cls); c.dataset.who = who; c.style.setProperty('--i', i % 12); if (cls === 'once') c.addEventListener('animationend', () => c.remove(), {once: true}); svg.append(c); });
    if (once) { svg.querySelectorAll('.run.once').forEach(p => p.remove()); if (key || id) run(x => (key ? x.key === key : g.of(x, id)), 'once'); return; }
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
  /** 가리키면 이어진 길이 켜지고, 가닥 위에서는 그 일이 무엇인지 보인다. 누르면 오른쪽에 내용이 보인다(#monHit의 data-act). */
  function monListen(map) {
    const hit = $('#monHit'), tip = $('#monTip'), set = h => { if ((h && (h.id || h.key)) === (monHot && (monHot.id || monHot.key))) return; monHot = h; monLight(); };
    const off = () => { tip.hidden = true; delete hit.dataset.act; delete hit.dataset.v; hit.classList.remove('can'); }, of = n => (n.dataset.act === 'monPeek' ? {key: n.dataset.v} : {id: n.dataset.v});
    const label = x => { tip.firstChild.textContent = x.title; const c = monView.chg.get(x.key); tip.lastChild.textContent = [monNodeOf(monView.g, monView.g.at.src(x)).label, monNodeOf(monView.g, monView.g.at.stage(x)).label, x.stage === 'other' ? x.who : x.stage === 'done' ? '' : '나'].filter(Boolean).join(' → ') + (x.days ? ` · ${x.days}일${x.stage === 'done' ? ' 전' : '째'}` : '') + (c ? (c.from ? ` (이전: ${c.text.split(' → ')[0]})` : ' (신규)') : ''); };
    map.addEventListener('pointermove', e => {
      const n = e.target.closest('.mon-n,.mon-a,.mon-i'), at = uiRect(map), px = e.clientX / uiZoom() - at.left, py = e.clientY / uiZoom() - at.top, s = n || !monView ? null : R.netAt(monView.lay.strands, px, py), x = monView && monView.items.find(i => i.key === (n ? n.dataset.act === 'monPeek' && n.dataset.v : s && s.key));
      if (n) { off(); set(of(n)); } if (!x) { if (!n) { off(); set(null); } return; }
      label(x); tip.hidden = false; if (!n) { const can = e.pointerType !== 'touch'; hit.classList.toggle('can', can); if (can) { hit.dataset.act = 'monPeek'; hit.dataset.v = x.key; } set({key: x.key}); }
      netTip(tip, at.width, px, py);
    });
    map.addEventListener('pointerleave', () => { off(); set(null); });
    const focus = e => { const n = e.target.closest('.mon-n,.mon-a,.mon-r,.mon-i'); if (n && n.matches(':focus-visible')) set(n.dataset.k ? {key: n.dataset.k} : of(n)); }, list = $('#monList');
    map.addEventListener('focusin', focus); map.addEventListener('focusout', () => set(null)); list.addEventListener('focusin', focus); list.addEventListener('focusout', () => set(null));
    list.addEventListener('pointerover', e => { const r = e.target.closest('.mon-r'); set(r ? {key: r.dataset.k} : null); }); list.addEventListener('pointerleave', () => set(null));
  }
  const netTip = (tip, wide, px, py) => { const w = tip.offsetWidth; tip.style.transform = `translate(${Math.round(Math.max(0, Math.min(wide - w, px - w / 2)))}px,${Math.round(py > tip.offsetHeight + 22 ? py - tip.offsetHeight - 14 : py + 20)}px)`; };

  // ---------- 읽는 칸: 누른 일의 내용을 옮겨 가지 않고 그 자리에서 읽는다(내 업무·부서 전체 함께 씀) ----------
  // 본문은 통합검색 색인에 있는 글이라 그룹웨어에 열람 기록이 남지 않는다. 안 읽은 메일은 읽음으로 바뀌므로 목록에 온 앞부분만 보인다. 저장하지 않는다.
  const FP = {owner: '', got: new Map(), top: 0, at: ''};
  const peekOwner = () => { const p = (S.raw && S.raw.principal) || {}, who = [currentKey, p.compSeq, p.deptSeq].join('|'); if (FP.owner !== who) { FP.owner = who; FP.got.clear(); FP.at = ''; } return who; };
  const peekPaint = () => { if (S.view === 'monitor' && S.open) (monState().mode === 'dept' ? deptPaint : monPaint)(); };
  /** 읽은 것은 잠깐만 기억한다: 본문은 30분, 결재선과 찾지 못한 것은 3분. 실패는 다시 읽기를 누를 때까지 되풀이하지 않는다. */
  function peekRead(key, job) {
    const who = peekOwner(), was = FP.got.get(key), old = was && !was.busy && !was.err && Date.now() - was.at > (key.startsWith('line:') || was.v.found === false ? 3 : 30) * 60000; if (was && !old) return was.busy || was.err ? was : was.v; FP.got.delete(key); const box = {busy: true}; FP.got.set(key, box); if (FP.got.size > 40) FP.got.delete(FP.got.keys().next().value);
    const end = v => { if (peekOwner() !== who || FP.got.get(key) !== box) return; FP.got.set(key, v.err ? v : {at: Date.now(), v}); peekPaint(); };
    Promise.resolve().then(job).then(v => end(v || {}), e => { logError('monitor.peek', e.message); end({err: true}); }); return box;
  }
  const peekText = t => (t ? `<div class="fp-t" tabindex="0" role="region" aria-label="본문">${esc(t)}</div>` : '');
  const peekBusy = '<div class="fp-w" aria-busy="true" aria-label="본문 불러오는 중"><div class="sk row"></div><div class="sk row"></div><div class="sk row"></div></div>';
  /** 자동 새로고침이 화면을 다시 만들어도 읽던 자리를 지킨다. name: 지금 무엇을 읽는지 */
  function peekKeep(panel, name) { if (!panel) return; if (FP.at === name()) panel.scrollTop = FP.top; panel.addEventListener('scroll', () => { FP.at = name(); FP.top = panel.scrollTop; }, {passive: true}); }
  /** 찾은 글이 바로 그 문서인지: 문서 번호가 같거나, 문서번호와 제목이 모두 같을 때만. 제목만 같은 다른 문서의 본문을 보이지 않는다. */
  const peekSame = (r, d) => { const flat = s => String(s || '').replace(/\s/g, '').slice(0, 150); return String(r.docId || '') === String(d.id) || (!!d.no && String(r.docNo || '').trim() === String(d.no).trim() && flat(r.title) === flat(d.title)); };
  /** 문서 본문. d: {id, no, title, date} */
  function peekDoc(d) {
    if (typeof GW.docPreview !== 'function' || !(d.no || d.title)) return '';
    const year = (/^\d{4}/.exec(d.date || '') || [''])[0], r = peekRead('doc:' + d.id, async () => { const a = d.no ? await GW.docPreview({docNo: d.no, title: d.title, year}) : {found: false}; const b = a.found || !d.title || a.reason ? a : await GW.docPreview({title: d.title, year}); return b.found && !peekSame(b, d) ? {found: false} : b; });
    if (r.busy) return peekBusy; if (r.err) return `<p class="muted">본문을 조회하지 못했습니다. <button type="button" class="btn sm" data-act="fpRetry" data-v="${esc('doc:' + d.id)}">다시 조회</button></p>`;
    if (r.reason === 'incomplete') return `<p class="muted">검색 결과를 끝까지 확인하지 못해 본문을 보이지 않습니다. <button type="button" class="btn sm" data-act="fpRetry" data-v="${esc('doc:' + d.id)}">다시 조회</button></p>`;
    if (!r.found || !r.text) return `<p class="muted">${esc(r.reason === 'ambiguous' ? '제목이 같은 문서가 여러 건이라 본문을 보이지 않습니다. 원문을 열어 확인해 주세요.' : r.found ? '통합검색에 본문이 없는 문서입니다. 원문을 열어 확인해 주세요.' : '통합검색에서 이 문서를 찾지 못했습니다(결재 중이거나 막 종결된 문서일 수 있습니다). 원문을 열어 확인해 주세요.')}</p>`;
    const files = (r.files || []).map(f => f.name).filter(Boolean); return `<h3>본문</h3>${peekText(r.text)}${files.length ? `<h3>붙임 ${files.length}개</h3><ul class="fp-f">${files.slice(0, 8).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`;
  }
  /** 내가 올린 문서가 결재선을 어디까지 지나갔는지. done: 끝난 문서면 전결로 지나가지 않은 줄을 뺀다. */
  function peekLine(id, done) {
    if (typeof GW.docLine !== 'function') return ''; const r = peekRead('line:' + id, () => GW.docLine(id)); if (r.busy) return peekBusy; if (r.err) return '<p class="muted">결재선을 조회하지 못했습니다.</p>'; const l = (r.steps || []).filter(s => s.name && (!done || s.at)), cur = l.findIndex(s => !s.at); if (!l.length) return '';
    return `<h3>결재선</h3><ol class="fp-l">${l.map((s, i) => { const now = !s.at && s.seq === l[cur].seq; return `<li class="${s.at ? 'ok' : now ? 'cur' : ''}"><b>${esc([s.name, s.duty].filter(Boolean).join(' '))}</b><small>${esc([s.role, s.at ? `${Number(s.at.slice(5, 7))}/${Number(s.at.slice(8, 10))} ${s.at.slice(11, 16)}` : now ? (s.read ? '현재 결재 · 확인' : '현재 결재 · 미확인') : ''].filter(Boolean).join(' · '))}</small></li>`; }).join('')}</ol>`;
  }
  /** 칸의 머리: 목록으로, 앞뒤 일로. keys: 지금 목록의 순서 */
  function peekHead(title, act, key, keys, sub) {
    const i = keys.indexOf(key), step = (to, name) => `<button type="button" class="btn sm ghost" data-act="${act}" data-v="${esc(to || '')}" data-step="1" ${to ? '' : 'disabled'}>${name}</button>`;
    return `<div class="fp-n"><button type="button" class="btn sm" data-act="${act}" data-v="">목록으로</button><span>${i >= 0 && keys.length > 1 ? step(keys[i - 1], '이전') + step(keys[i + 1], '다음') : ''}</span></div><h2 tabindex="-1">${esc(title)}</h2>${sub ? `<p class="muted fp-s">${esc(sub)}</p>` : ''}`;
  }
  /** 오른쪽 칸이 지도 옆에 있으면 맨 위로, 좁은 화면이라 아래에 있으면 그리로 내려간다. */
  function peekShow(panel) { if (!panel) return; panel.scrollTop = 0; const map = panel.parentElement.firstElementChild; if (panel.getBoundingClientRect().top >= map.getBoundingClientRect().bottom - 4) panel.scrollIntoView({block: 'start', behavior: typeof motionOff === 'function' && motionOff() ? 'auto' : 'smooth'}); }
  HOME_ACTS.fpRetry = (el, v) => { FP.got.delete(v); peekPaint(); };

  const monOpenLabel = o => ({chatOpenItem: '처리 창에서 열기', chatOpenUrl: '원문 열기', todo: '할 일 열기', expAudit: '지출 점검 열기'}[o.act] || {mail: '메일 열기', attendance: '근태·연차 열기', resource: '자원 예약 열기'}[o.v] || '해당 화면 열기');
  /** 결재 목록과 내 상신문서에서 그 문서의 번호·날짜·제목 */
  function monDocOf(id) { const lists = (S.a.approval && S.a.approval.lists) || {}; return [...Object.values(lists).flatMap(l => (l && l.docs) || []), ...(monState().sub || [])].find(d => String(d.docId) === id) || null; }
  function monPeekHtml(x, order) {
    const {g, ties, items, chg} = monView, chip = (act, id, name) => `<button type="button" class="btn sm" data-act="${act}" data-v="${esc(id)}">${esc(name)}</button>`, way = [g.at.src(x), g.at.stage(x), g.at.hold(x)].map(id => id && monNodeOf(g, id)).filter(Boolean), id = x.key.replace(/^[a-z]+:/, ''), kind = x.key.split(':')[0], c = chg.get(x.key);
    const near = ties.filter(t => t.includes(x.key)).map(t => items.find(i => i.key === (t[0] === x.key ? t[1] : t[0]))).filter(Boolean), days = x.days ? (x.stage === 'done' ? `${x.days}일 전` : `${x.days}일째`) : x.days === 0 && x.stage !== 'done' ? '오늘' : '';
    let body = '';
    if (kind === 'doc') { const d = monDocOf(id) || {}; body = (/^(?:내가 (?:올린|접수한)|(?:상신|접수) 문서)/.test(x.what) || (x.stage === 'done' && !x.self) ? peekLine(id, x.stage === 'done') : '') + peekDoc({id, no: d.docNo, title: d.title || x.title, date: d.date}); }
    else if (kind === 'mail') {
      const [box, uid] = [id.slice(0, id.lastIndexOf(':')), id.slice(id.lastIndexOf(':') + 1)], r = (((S.raw.data || {}).mail || {}).inbox || {}).records || [], m = r.find(v => String(v.uid) === uid && String(v.box || 'INBOX') === box);
      if (m) { const full = m.seen === true && typeof GW.mailDetail === 'function' ? peekRead(x.key, () => GW.mailDetail({uid, seen: true})) : null; body = `<p class="muted fp-s">${esc([m.from, String(m.date || '').slice(0, 16)].filter(Boolean).join(' · '))}</p>` + (full && full.busy ? peekBusy : full && !full.err && (full.plain || full.text) ? peekText(String(full.plain || full.text).slice(0, 6000)) : peekText(m.preview) + `<p class="muted">${full ? '본문을 조회하지 못해 앞부분만 보입니다.' : '미확인 메일이라 앞부분만 보입니다. 열면 확인 처리됩니다.'}</p>`); }
    } else if (kind === 'todo') { const t = (TD.list || []).find(v => String(v.id) === id); if (t) body = `${t.due ? `<p class="fp-s">기한 ${esc(t.due)}</p>` : ''}${t.memo ? `<h3>메모</h3>${peekText(t.memo)}` : '<p class="muted">작성한 메모가 없습니다.</p>'}`; }
    return peekHead(x.title, 'monPeek', x.key, order, [x.what, days].filter(Boolean).join(' · ')) + `<p class="fp-c">${way.map(n => chip('monPick', n.id, n.id === 'hold:me' ? '내 처리 대상' : n.col.id === 'hold' ? n.label + ' 차례' : n.label)).join('<i aria-hidden="true"></i>')}</p>${c ? `<p class="muted">이전 확인 이후: ${esc(c.text)}</p>` : ''}${x.open ? `<p class="fp-go"><button type="button" class="btn primary" ${x.open.act === 'todo' ? 'data-act="monTodo"' : `data-act="${esc(x.open.act)}"`} data-v="${esc(x.open.v)}"><span class="vh ch-li-t">${esc(x.title)}</span>${esc(monOpenLabel(x.open))}</button></p>` : ''}${near.length ? `<h3>연계 업무</h3><p class="dp-c">${near.map(n => chip('monPeek', n.key, n.title)).join('')}</p>` : ''}${body}`;
  }
  const monNodeOf = (g, id) => { if (id === 'stuck') return {id, label: `${R.MON_STUCK_DAYS}일 이상 경과 업무`, n: g.summary.stuck, col: {id: 'lens'}}; if (id === 'moved') return {id, label: '변동 사항', n: g.summary.moved, col: {id: 'lens'}}; const a = g.agents.find(x => x.id === id); if (a) return {...a, col: {id: 'agent'}}; for (const c of g.cols) { const n = c.nodes.find(x => x.id === id); if (n) return {...n, col: c}; } return null; };
  /** 지금 고른 칸(없으면 먼저 볼 것)의 일, 보이는 순서로. */
  function monListOf(g, items) {
    const n = monNodeOf(g, monState().sel), kinds = R.MON_CHG.map(x => x.id), at = x => kinds.indexOf((monView.chg.get(x.key) || {}).kind);
    return n ? R.monSort(items.filter(x => g.of(x, n.id))).sort((a, b) => (n.id === 'moved' ? at(a) - at(b) : 0)) : [...items.filter(x => x.stage === 'now'), ...R.monStuck(items)];
  }
  function monListHtml(g, items, unknown) {
    const m = monState(), look = m.peek && items.find(x => x.key === m.peek); if (look) { const l = monListOf(g, items).map(x => x.key); return monPeekHtml(look, l.includes(look.key) ? l : R.monSort(items).map(x => x.key)); }
    const n = monNodeOf(g, m.sel), stage = Object.fromEntries(R.MON_STAGE.map(s => [s.id, s.label])), src = Object.fromEntries(R.MON_SRC.map(s => [s.id, s.label])), diff = m.sel === 'moved', {chg, at} = monView, kinds = R.MON_CHG.map(x => x.id), kind = x => chg.get(x.key).kind;
    const list = monListOf(g, items), lim = m.all ? 200 : 8, flat = n && n.col.id === 'stage';
    const word = x => (diff ? R.MON_CHG[kinds.indexOf(kind(x))].label : !n && x.stage === 'other' ? `${R.MON_STUCK_DAYS}일 이상 대기 업무` : stage[x.stage]);
    const row = (x, i, l) => `${flat || (i && word(l[i - 1]) === word(x)) ? '' : `<li class="mon-s${x.stage === 'now' ? ' key' : ''}">${esc(word(x))}</li>`}<li style="--i:${Math.min(i, 12)}"><button type="button" class="mon-r" data-k="${esc(x.key)}" data-act="monPeek" data-v="${esc(x.key)}"><span class="mon-x"><b class="ch-li-t">${esc(x.title)}</b><small>${esc((diff ? [src[x.src], chg.get(x.key).text] : [src[x.src], x.who, x.what]).filter(Boolean).join(' · '))}</small></span><span class="mon-d">${x.days === null || x.n > 1 ? '' : x.stage === 'done' ? (x.days ? `${x.days}일 전` : '금일 완료') : x.days ? `${x.days}일째` : '오늘'}</span></button></li>`;
    const rule = n && ['src:doc', 'agent:docs'].includes(n.id) ? `<p class="muted">결재·공문은 내 결재 차례, 나를 지정한 접수, 내가 올리거나 접수한 문서, 내 할 일에 연결한 문서만 셉니다.${monView.left ? ` 나머지 ${esc(monView.left)}건은 넣지 않았습니다. <button type="button" class="btn sm" data-act="view" data-v="approval">결재·메일에서 보기</button>` : ''}</p>` : '';
    const why = rule + (n && n.unknown ? `<p class="muted">${esc(n.label)}: ${esc(n.unknown)}${n.id === 'src:money' ? ' <button type="button" class="btn sm" data-act="expAudit">지출 점검 열기</button>' : ''}</p>` : '');
    return `<h2 tabindex="-1">${n ? `${esc(n.id === 'hold:me' ? '내 처리 대상' : n.col.id === 'hold' ? n.label + ' 차례' : n.label)} <span class="muted">${n.unknown && !n.n ? '미확인' : esc(n.n) + '건'}</span>` : '우선 확인 대상'}${n ? `${diff && list.length ? '<button type="button" class="btn sm" data-act="monSeenAll">전체 확인</button>' : ''}<button type="button" class="btn sm ghost" data-act="monPick" data-v="">전체 보기</button>` : ''}</h2>${diff ? list.length ? '' : `<p class="muted">${esc(at ? `${monHm(at)}에 본 뒤로 변동 사항이 없습니다.` : '지금 모습을 기억해 두었습니다. 다음에 열면 그 사이 변동 사항이 여기에 보입니다.')}</p>` : why}${list.length ? `<ul class="mon-l${m.fresh ? ' fresh' : ''}">${list.slice(0, lim).map(row).join('')}</ul>${list.length > lim ? `<button type="button" class="btn sm" data-act="monMore">${list.length - lim}줄 더 보기</button>` : ''}` : (n && n.unknown) || diff ? '' : `<p class="muted">${n ? '여기에는 지금 일이 없습니다.' : '즉시 처리 업무와 오래 기다린 일이 없습니다.'}</p>`}`;
  }
  function monParts() {
    const {items, unknown, left, ties} = monGather(), {at, chg} = monSince(items, unknown, true), g = R.monGraph(items, {unknown, changes: chg}), m = monState(), s = g.summary, miss = Object.keys(unknown).length;
    if (m.sel && !monNodeOf(g, m.sel)) m.sel = ''; // 고른 사람이 목록에서 빠졌다
    if (m.peek && !items.some(x => x.key === m.peek)) m.peek = ''; // 보던 일이 목록에서 빠졌다
    monView = {items, g, lay: monView && monView.lay, chg, at, left, ties};
    const note = [s.moved ? `변동 사항은 ${monHm(at)}에 본 뒤의 것` : '', s.nowTodo ? `즉시 처리에 개인 할 일 ${s.nowTodo}건 포함` : '', s.todo ? `내 처리 대상에 개인 할 일 ${s.todo}건 포함` : '', s.later ? `대기 업무에 내가 보류한 ${s.later}건 포함` : '', s.oldest ? `가장 오래된 일은 ${s.oldest.days}일째, 지금 ${s.oldest.who} 차례` : '', miss ? `일부 조회 실패 ${miss}곳` : ''].filter(Boolean).join(' · ');
    const lens = segBar('확인 대상', 'monPick', MON_LENS.map(([id, name, k]) => [id, name, k === 'total' ? g.total : s[k]]), id => id === m.sel) + `<p>${esc(note)}</p><p class="dp-key" aria-hidden="true"><i class="b"></i>즉시 처리 <i class="a"></i>처리·확인할 일 <i class="o"></i>타 담당 대기</p>`;
    return {lens, list: monListHtml(g, items, unknown)};
  }
  /** 보는 범위: 내 업무 지도(이 파일)와 부서 전체(monitor/dept.js). */
  const monModeHtml = () => `<div class="bar mon-mode">${segBar('보는 범위', 'monMode', [['', '내 업무'], ['dept', '부서 전체']], monState().mode || '')}</div>`;
  function vMonitor() {
    if (monState().mode === 'dept') return vDept();
    const p = monParts();
    return `${pgh('흐름·보고')}${monModeHtml()}<div class="mon-lens" id="monLens">${p.lens}</div><p class="vh" id="monSay" role="status"></p><div class="fl"><div class="mon-map" id="monMap" role="group" aria-label="업무 흐름 그물. 일이나 칸을 누르면 옆 칸에 내용이 보입니다"><div class="mon-hit" id="monHit"><svg id="monWire" aria-hidden="true"></svg></div><div class="mon-cols" id="monCols"></div><div id="monNodes"></div><div class="mon-tip" id="monTip" aria-hidden="true" hidden><b class="ch-li-t"></b><span></span></div></div><section class="fl-p" id="monList" aria-label="일 내용">${p.list}</section></div>`;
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
    const p = monParts(), f = root.activeElement, zone = f && f.closest && f.closest('#monMap,#monList,#monLens'), back = !zone ? '' : f.dataset.act ? `#${zone.id} [data-act="${f.dataset.act}"][data-v="${CSS.escape(f.dataset.v || '')}"]` : `#${zone.id} h2`; // 본문이 늦게 와서 다시 그려도 보던 자리를 잃지 않는다
    for (const [id, k] of [['#monLens', 'lens'], ['#monList', 'list']]) htmlSet($(id), p[k]);
    monDraw();
    if (back && root.activeElement !== f) ($('#main').querySelector(back) || $('#monList h2'))?.focus({preventScroll: true}); // 누른 단추가 사라졌으면(전체 보기·더 보기) 목록 제목으로
  }
  /** 새 결재·예약 알림이 왔다. 10분을 기다리지 않고 다음에 그릴 때 다시 읽는다. */
  function monStale() { if (S.mon) S.mon.at = 0; }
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
    description: '그룹웨어의 일이 지금 어떤 상태이고 처리 주체가 누구인지(내 처리 대상, 대기 업무, 멈춘 일, 최근 7일에 종결된 업무). changed: true면 사용자가 지난번 업무 흐름을 본 뒤 변동 사항(신규·처리자 변경·종결)만. stage: now(즉시 처리)|mine(처리할 일)|check(확인할 일)|other(대기 업무)|done(종결 업무), who: 대기 업무를 쥔 사람.',
    params: {type: 'object', properties: {stage: {type: 'string', enum: ['now', 'mine', 'check', 'other', 'done']}, who: {type: 'string'}, changed: {type: 'boolean'}, limit: {type: 'number'}}},
    run: async a => {
      if (!S.a) return chatNotReady();
      if (GW.teamPlanned) { try { await loadApps(); } catch { /* 읽지 못한 곳으로 적힌다 */ } }
      const {items, unknown} = monGather(), {at, chg} = monSince(items, unknown, false), g = R.monGraph(items, {unknown, changes: chg}), s = g.summary, stage = Object.fromEntries(R.MON_STAGE.map(x => [x.id, x.label])), miss = Object.keys(unknown).map(k => R.MON_SRC.find(x => x.id === k).label);
      const open = {type: 'nav', label: '업무 흐름 화면 열기', view: 'monitor'}, card = (title, l, row) => (l.length ? [{type: 'list', title, items: l.slice(0, chatLim(a.limit, 10, 30)).map(x => ({title: x.title, ...row(x), ...(x.open && x.open.act.startsWith('chatOpen') ? {act: x.open} : {})})), more: Math.max(0, l.length - chatLim(a.limit, 10, 30))}] : []);
      if (a.changed) {
        if (!at) return {ok: true, text: '업무 흐름을 아직 연 적이 없어 견줄 지난번 모습이 없습니다. 한 번 열어 두면 다음부터 그 사이 변동 사항을 알려 드립니다.', data: {count: 0, first: true}, cards: [open]};
        const kind = x => chg.get(x.key).kind, n = R.MON_CHG.map(k => [k, items.filter(x => chg.has(x.key) && kind(x) === k.id)]).filter(x => x[1].length), l = n.flatMap(x => x[1]);
        return {ok: true, text: `${monHm(at)}에 업무 흐름을 본 뒤로 변동 사항은 ${l.length ? `${l.length}건입니다(${n.map(([k, v]) => `${k.label} ${v.length}건`).join(', ')}).` : '없습니다.'}${miss.length ? ` 모두 확인하지 못한 곳: ${miss.join(', ')}.` : ''}`, data: {count: l.length, since: new Date(at).toISOString(), ...Object.fromEntries(n.map(([k, v]) => [k.id, v.length])), partial: miss.length > 0},
          cards: [...card('변동 사항', l, x => ({sub: chg.get(x.key).text, badge: R.MON_CHG.find(k => k.id === kind(x)).label, tone: kind(x) === 'me' ? 'urgent' : 'info'})), open]};
      }
      const rows = R.monSort(a.stage || a.who ? items.filter(x => (!a.stage || x.stage === a.stage) && (!a.who || x.who.includes(String(a.who).trim()))) : [...items.filter(x => x.stage === 'now'), ...R.monStuck(items)]);
      return {ok: true, text: `현재 내 처리 대상은 ${s.me}건(즉시 처리 ${s.now}건), 타인 처리 대기 업무는 ${s.other - s.later}건입니다.${s.later ? ` 내가 보류한 업무가 ${s.later}건 더 있습니다.` : ''} 그 가운데 ${R.MON_STUCK_DAYS}일 이상 지난 것은 ${s.stuck}건, 최근 ${R.MON_DONE_DAYS}일 일 가운데 종결된 것은 ${s.done}건입니다.${miss.length ? ` 모두 확인하지 못한 곳: ${miss.join(', ')}.` : ''}`, data: {count: rows.length, me: s.me, now: s.now, other: s.other, stuck: s.stuck, done: s.done, partial: miss.length > 0},
        cards: [...card(a.stage ? stage[a.stage] : a.who ? '처리 대상' : '우선 확인 대상', rows, x => ({sub: [x.who, x.what, x.days ? `${x.days}일${x.stage === 'done' ? ' 전' : '째'}` : ''].filter(Boolean).join(' · '), badge: stage[x.stage], tone: x.stage === 'now' ? 'urgent' : 'info'})), open]};
    },
  });
  HOME_ACTS.monPick = (el, v) => { const m = monState(); m.sel = m.sel === v && !m.peek ? '' : v || ''; m.all = false; m.fresh = true; m.peek = ''; monHot = null; monPaint(); m.fresh = false; monFlow(true); monShow(); };
  /** 일 하나의 내용을 오른쪽 칸에 보인다. 다시 누르거나 [목록으로]면 목록으로. */
  HOME_ACTS.monPeek = (el, v) => { const m = monState(); if (typeof navNote === 'function') navNote(); m.peek = m.peek === v ? '' : v || ''; monHot = null; monPaint(); if (typeof navNote === 'function') navNote(); if (m.peek) { const svg = $('#monWire'), p = svg && svg.monKeys && svg.monKeys.get(m.peek); if (p) monFlow(true, '', m.peek); } monShow(el && el.dataset.step); };
  /** 고른 결과를 읽어 주고, 칸이 지도 아래에 있는 좁은 화면에서는 거기까지 내려간다. step: 앞뒤 단추로 넘겼으면 초점을 그대로 둔다 */
  function monShow(step) {
    const h = $('#monList h2'), say = $('#monSay'), m = monState(); if (!h || !say) return;
    say.textContent = m.peek ? h.textContent.trim() + ' 내용을 보였습니다' : m.sel ? h.firstChild.textContent.trim() + ' ' + (h.querySelector('.muted')?.textContent || '') + '을 보였습니다' : '전체를 보입니다';
    if ((m.sel || m.peek) && !step) peekShow($('#monList'));
  }
  /** 바뀐 일을 모두 봤다: 지금 모습을 새 기준으로 삼는다. */
  HOME_ACTS.monSeenAll = () => { const {items, unknown} = monGather(), shot = R.monShot(R.monSeen(store.get('flowSeen', null), Date.now()).last, items, {unknown, at: Date.now()}); store.set('flowSeen', {base: shot, last: shot}); monState().sel = ''; monPaint(); $('#monSay').textContent = '변동 사항을 모두 확인 처리했습니다'; };
  HOME_ACTS.monMore = () => { monState().all = true; monPaint(); };
  HOME_ACTS.monTodo = (el, v) => { if (go('mytodo')) todoOpen(v); };
  // 뒤로·앞으로(NAV_AT, core/views.js): 고른 칸과 보던 일
  if (typeof NAV_AT === 'object') NAV_AT.monitor = {at: () => { const m = monState(), d = m.mode === 'dept' && deptState(), a = d ? 'dept/' + d.sel : m.sel, b = d ? d.doc : m.peek; return a + (b ? '\n' + b : ''); }, put: v => { const [a, b = ''] = String(v).split('\n'); if (a.startsWith('dept/')) { monState().mode = 'dept'; Object.assign(deptState(), {sel: a.slice(5), doc: b, kind: '', q: '', more: false}); } else Object.assign(monState(), {mode: '', sel: a, peek: b, all: false}); }};
  HOME_ACTS.monMode = (el, v) => { monState().mode = v; renderMain(); $(`[data-act="monMode"][data-v="${v}"]`)?.focus(); };
