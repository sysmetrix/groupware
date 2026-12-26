// GW 비서 · 업무 흐름의 부서 전체(v1.255): 부서문서함의 끝난 문서로 부서가 무슨 업무를, 어느 기관과, 누가 맡아 돌리는지 한 그물로 본다.
// 가운데 원이 업무(기록물철)이고 크기는 문서 수, 테두리는 받음·만듦·돈의 비중이다. 최근 7일에 문서가 오간 길에는 빛이 계속 흐른다(받은 것은 안으로, 보낸 것은 밖으로).
// 새 조회는 부서문서함 목록 하나(GW.deptDocs)이고 저장하지 않는다. 근태 신청은 넣지 않고, 사람마다의 처리 건수는 보이지 않는다. 계산은 route-model.mjs.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const DP = {owner: '', docs: null, total: 0, at: 0, busy: false, err: '', span: 92, week: '', sel: '', hot: '', play: 0, memo: null, size: null};
  /** 로그인한 사람과 그 부서. 부서를 옮기거나 겸직 부서로 바꾸면 앞 부서의 자료를 버리고 다시 읽는다. */
  const deptOwner = () => { const p = (S.raw && S.raw.principal) || {}; return [currentKey, p.compSeq, p.deptSeq].join('|'); };
  function deptState() { const who = deptOwner(); if (DP.owner !== who) { clearTimeout(DP.play); Object.assign(DP, {owner: who, docs: null, total: 0, at: 0, busy: false, err: '', week: '', sel: '', hot: '', play: 0, memo: null}); } return DP; }
  const deptDay = off => new Date(Date.parse(today() + 'T00:00:00Z') + off * 864e5).toISOString().slice(0, 10);
  async function deptLoad() {
    const p = deptState(), owner = deptOwner(); if (p.busy) return; p.busy = true; p.at = Date.now(); p.err = '';
    try {
      const [tree, first] = await Promise.all([typeof GW.binderTree === 'function' ? GW.binderTree().catch(() => []) : [], GW.deptDocs({from: deptDay(-91), to: today(), page: 1})]), docs = [...first.docs], pages = Math.min(8, Math.ceil((first.total || 0) / first.size)); if (deptOwner() !== owner) return;
      for (let i = 2; i <= pages; i++) { docs.push(...(await GW.deptDocs({from: deptDay(-91), to: today(), page: i})).docs); if (deptOwner() !== owner) return; }
      const group = new Map(tree.map(b => [b.key, b.group])), seen = new Set(); p.docs = docs.filter(d => !seen.has(d.id) && seen.add(d.id)).map(d => ({...d, group: group.get(d.key) || '그 밖'})); p.total = first.total || p.docs.length; p.memo = null;
    } catch (e) { if (deptOwner() === owner) { p.err = '부서문서함을 읽지 못했습니다.'; p.at = 0; logError('dept', e.message); } }
    finally { if (DP.owner === owner) { p.busy = false; if (S.view === 'monitor' && monState().mode === 'dept' && S.open) renderMain(); } }
  }
  function deptEnsure() { const p = deptState(); if (typeof GW.deptDocs !== 'function') return; if (!p.docs || Date.now() - p.at > 30 * 60000) { if (!p.err) deptLoad(); } deptDraw(); }
  /** 고른 기간의 그물(all)과, 고른 주만의 그물(cur). */
  function deptGraphs() {
    const p = DP, key = [p.span, p.week, p.docs.length, p.at].join('|'); if (p.memo && p.memo.key === key) return p.memo;
    const from = deptDay(1 - p.span), docs = p.docs.filter(d => d.date.slice(0, 10) >= from), opt = {today: today(), comp: GW.context().compName || ''}, all = R.deptGraph(docs, opt), few = new Map(); for (const t of all.tasks) if (t.few) few.set(t.group, t.key);
    const known = new Set(all.tasks.map(t => t.key)), orgs = new Set(all.orgs.map(o => o.id)), put = d => ({...d, key: known.has(d.key) ? d.key : few.get(d.group) || d.key}), part = p.week ? docs.filter(d => R.deptWeek(d.date) === p.week).map(put) : null, cur = part ? R.deptGraph(part, {...opt, small: 0, orgMax: 999}) : all;
    if (part) cur.links = [...cur.links.map(l => (l.a.startsWith('o:') && !orgs.has(l.a.slice(2)) ? {...l, a: 'o:그 밖 기관'} : l)).reduce((m, l) => { const k = l.a + '\n' + l.b, x = m.get(k); if (x) { x.n += l.n; x.in += l.in; x.out += l.out; } else m.set(k, {...l}); return m; }, new Map()).values()];
    return (p.memo = {key, docs, all, cur, put});
  }
  function vDept() {
    const p = deptState(), head = pgh('업무 흐름') + monModeHtml(); if (typeof GW.deptDocs !== 'function') return head + '<div class="box warn">이 화면의 그룹웨어 연결에 부서문서함 조회가 없습니다. 그룹웨어를 새로고침한 뒤 다시 열어 주세요.</div>';
    if (p.err) return `${head}<div class="empty" role="alert"><b>${esc(p.err)}</b><div class="acts"><button type="button" class="btn primary" data-act="dpReload">다시 읽기</button></div></div>`; if (!p.docs) return `${head}<div class="list" aria-busy="true" aria-label="부서문서함 불러오는 중">${'<div class="sk row"></div>'.repeat(6)}</div>`;
    const {all} = deptGraphs(); if (!all.n) return `${head}<p class="muted">이 기간의 부서문서함에 문서가 없습니다.</p>`;
    const note = [(S.raw && S.raw.principal && S.raw.principal.deptName) || '', `끝난 문서 ${all.n.toLocaleString('ko-KR')}건`, all.skipped ? `근태 신청 ${all.skipped.toLocaleString('ko-KR')}건은 개인 사정이라 뺐습니다` : '', p.docs.length < p.total ? `전체 ${p.total.toLocaleString('ko-KR')}건 가운데 최근 것만 읽었습니다` : ''].filter(Boolean).join(' · ');
    return `${head}<div class="mon-lens">${segBar('기간', 'dpSpan', [['28', '최근 4주'], ['92', '최근 3개월']], String(p.span))}<p>${esc(note)}</p><p class="dp-key" aria-hidden="true"><i class="a"></i>받음 <i class="b"></i>만들고 보냄 <i class="c"></i>품의·지출</p></div><div class="dp" id="dpMap" role="group" aria-label="부서가 돌아가는 그물. 기관, 업무, 담당을 누르면 이어진 것만 남습니다"><svg id="dpWire" aria-hidden="true"></svg><div id="dpNodes"></div></div><div class="dp-w" id="dpWeeks">${deptWeeksHtml(all)}</div><div class="dp-i" id="dpInfo">${deptInfoHtml()}</div><p class="vh" id="dpSay" role="status"></p>`;
  }
  const deptMd = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  function deptWeeksHtml(all) {
    const p = DP, max = Math.max(...all.weeks.map(w => w.n)); return `<button type="button" class="btn sm" data-act="dpPlay" aria-pressed="${!!p.play}">${p.play ? '멈춤' : '주별로 돌려 보기'}</button><div class="dp-b" role="group" aria-label="주별 문서 수">${all.weeks.map(w => `<button type="button" data-act="dpWeek" data-v="${w.id}" aria-pressed="${p.week === w.id}" aria-label="${deptMd(w.id)} 주 ${w.n}건"><i style="height:${Math.max(3, Math.round(w.n / max * 40))}px"></i><small>${deptMd(w.id)}</small></button>`).join('')}</div>${p.week ? '<button type="button" class="btn sm ghost" data-act="dpWeek" data-v="">전체 기간</button>' : ''}`;
  }
  const deptNodeName = id => (id.startsWith('t:') ? (deptGraphs().all.tasks.find(t => 't:' + t.key === id) || {name: ''}).name : id.slice(2));
  function deptInfoHtml() {
    const p = DP, {all, cur, docs, put} = deptGraphs(), chip = (id, name) => `<button type="button" class="btn sm" data-act="dpSel" data-v="${esc(id)}">${esc(name)}</button>`, chipOf = t => chip('t:' + t.key, t.name), box = (t, body) => `<section><h2>${esc(t)}</h2>${body}</section>`, none = '<p class="muted">없습니다.</p>';
    const steps = k => `<ol class="dp-s">${R.DEPT_KIND.map(x => `<li class="${k[x.id] ? '' : 'no'}"><b>${esc((k[x.id] || 0).toLocaleString('ko-KR'))}</b><span>${esc(x.label)}</span></li>`).join('')}</ol>`, sum = l => l.reduce((m, t) => { for (const [k, n] of Object.entries(t.kinds)) m[k] = (m[k] || 0) + n; return m; }, {}), when = p.week ? `${deptMd(p.week)} 주` : '이 기간';
    const recent = f => { const l = docs.map(put).filter(d => !R.deptPrivate(d) && (!p.week || R.deptWeek(d.date) === p.week) && f(d)).slice(0, 8); return l.length ? `<ul class="dp-d">${l.map(d => `<li><button type="button" ${d.secret ? 'disabled' : `data-act="chatOpenUrl" data-v="${esc(d.url)}"`}><b class="ch-li-t">${esc(d.secret ? '비공개 문서' : d.title)}</b><small>${esc([deptMd(d.date), R.DEPT_KIND.find(k => k.id === R.deptKind(d)).label, d.in ? d.from.replace('/', ' ') : d.no].filter(Boolean).join(' · '))}</small></button></li>`).join('')}</ul>` : none; };
    if (!p.sel) {
      const s = R.deptSigns(all, today()), row = (t, say) => `<li><button type="button" data-act="dpSel" data-v="${esc('t:' + t.key)}"><b>${esc(t.name)}</b><small>${esc(say)}</small></button></li>`, ul = (l, f) => (l.length ? `<ul class="dp-d">${l.slice(0, 6).map(t => row(t, f(t))).join('')}</ul>${l.length > 6 ? `<p class="muted">외 ${l.length - 6}개</p>` : ''}` : none);
      return box(`${when}에 부서를 지나간 문서`, steps(sum(cur.tasks))) + `<div class="dp-3">${box('평소보다 바쁜 업무', ul(s.busy, t => `최근 7일 ${t.recent}건, 평소 한 주 ${t.usual}건`))}${box('한동안 조용한 업무', ul(s.quiet, t => `${t.days}일째 새 문서 없음`))}${box('한 사람만 문서를 쓴 업무', ul(s.solo, t => `${t.who[0]} · 자리를 비우면 이어받을 분이 기록에 없음`))}</div>`;
    }
    const back = '<button type="button" class="btn sm ghost" data-act="dpSel" data-v="">전체 보기</button>', title = (n, extra = '') => `<div class="dp-h"><h2>${esc(n)}</h2><span class="muted">${esc(extra)}</span>${back}</div>`, id = p.sel.slice(2);
    if (p.sel.startsWith('t:')) { const t = all.tasks.find(x => x.key === id), c = cur.tasks.find(x => x.key === id) || {kinds: {}}; if (!t) return back; return title(t.name, t.group) + steps(c.kinds) + `<div class="dp-3">${box('맡은 분', `<p class="dp-c">${t.who.map(w => chip('p:' + w, w)).join('')}</p>`)}${box('주고받는 곳', t.orgs.length ? `<p class="dp-c">${t.orgs.map(o => chip('o:' + o, o)).join('')}</p>` : none)}${box(`${when}의 문서`, recent(d => d.key === id))}</div>`; }
    const mine = all.tasks.filter(t => (p.sel.startsWith('p:') ? t.who : t.orgs).includes(id)), chips = `<p class="dp-c">${mine.map(t => chipOf(t)).join('')}</p>`;
    return title(id, p.sel.startsWith('p:') ? (all.people.find(x => x.id === id) || {duty: ''}).duty : (all.orgs.find(x => x.id === id) || {}).more ? `${all.orgs.find(x => x.id === id).more}곳` : '') + box(p.sel.startsWith('p:') ? '맡은 업무' : '이어진 업무', chips);
  }
  /** 자리는 고른 기간으로 정해 두고, 주를 바꾸면 원의 크기와 선만 바뀐다. */
  function deptDraw() {
    const box = $('#dpMap'), p = DP; if (!box || !p.docs) return; if (!box.dpOn) { box.dpOn = true; deptListen(box); if (typeof ResizeObserver === 'function') { if (p.size) p.size.disconnect(); p.size = new ResizeObserver(() => deptDraw()); p.size.observe(box); } }
    const w = box.clientWidth; if (!w) return; const {all, cur} = deptGraphs(), lay = R.deptLayout(all, Math.max(w, 700)), nodes = $('#dpNodes'), svg = $('#dpWire'), key = [w, p.span, p.at].join('|'), now = new Map(cur.tasks.map(t => [t.key, t])), max = p.week ? Math.max(1, ...cur.tasks.map(t => t.n)) : lay.max;
    if (nodes.dpKey !== key) {
      nodes.dpKey = key; box.style.setProperty('--h', lay.height + 'px'); const side = (id, name, sub, c) => `<button type="button" class="dp-e ${c}" style="top:${lay.at[id].y}px" data-act="dpSel" data-v="${esc(id)}">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
      htmlSet(nodes, lay.bands.map(b => `<h3 class="dp-g" style="top:${b.y}px;height:${b.h}px">${esc(b.name)}</h3>`).join('') + all.orgs.map(o => side('o:' + o.id, o.id, o.more ? `${o.more}곳` : '', 'o')).join('') + all.tasks.map(t => { const a = lay.at['t:' + t.key]; return `<button type="button" class="dp-n" style="left:${a.x}px;top:${a.y}px" data-act="dpSel" data-v="${esc('t:' + t.key)}"><i><em></em></i><b>${esc(t.name)}</b></button>`; }).join('') + all.people.map(x => side('p:' + x.id, x.id, x.duty, 'p')).join(''));
    }
    for (const b of nodes.querySelectorAll('.dp-n')) { const t = now.get(b.dataset.v.slice(2)), n = t ? t.n : 0, d = R.deptSize(n, max), k = (t && t.kinds) || {}, a = (k.in || 0) / (n || 1) * 100, c = a + ((k.make || 0) + (k.out || 0)) / (n || 1) * 100, i = b.firstChild; i.style.width = i.style.height = d + 'px'; b.style.setProperty('--r', d / 2 + 'px'); i.style.background = n ? `conic-gradient(var(--line2) 0 ${a.toFixed(1)}%,var(--fg) 0 ${c.toFixed(1)}%,var(--accent) 0)` : 'var(--line)'; i.firstChild.textContent = d >= 34 ? n.toLocaleString('ko-KR') : ''; b.setAttribute('aria-label', `${b.lastChild.textContent} ${n}건`); b.classList.toggle('zero', !n); }
    svg.setAttribute('width', w); svg.setAttribute('height', lay.height); const top = Math.max(1, ...cur.links.map(l => l.n)), out = [], lit = cur.links.filter(l => p.week || l.recent).sort((a, b) => (p.week ? b.n - a.n : b.recent - a.recent)).slice(0, 60);
    const path = l => { const a = lay.at[l.a], b = lay.at[l.b]; if (!a || !b) return ''; const x1 = l.a.startsWith('o:') ? a.x : a.x + 6, x2 = l.b.startsWith('p:') ? b.x : b.x - 6, m = (x1 + x2) / 2; return `M${x1} ${a.y}C${m} ${a.y} ${m} ${b.y} ${x2} ${b.y}`; };
    for (const l of cur.links) { const d = path(l); if (d) out.push(`<path class="w" data-a="${esc(l.a)}" data-b="${esc(l.b)}" style="stroke-width:${(1 + 5 * Math.sqrt(l.n / top)).toFixed(1)}" d="${d}"/>`); }
    lit.forEach((l, i) => { const d = path(l); if (d) out.push(`<path class="f${l.a.startsWith('o:') && l.out > l.in ? ' back' : ''}" pathLength="1" data-a="${esc(l.a)}" data-b="${esc(l.b)}" style="--d:-${(i * .37 % 4).toFixed(2)}s" d="${d}"/>`); });
    svg.innerHTML = out.join(''); deptLight();
  }
  /** 가리킨 것(없으면 고른 것)에 이어진 것만 남긴다. 업무를 짚으면 기관과 사람, 기관이나 사람을 짚으면 업무까지. */
  function deptLight() {
    const box = $('#dpMap'), p = DP, id = p.hot || p.sel; if (!box) return; const near = new Set([id]); box.classList.toggle('lit', !!id);
    for (const e of box.querySelectorAll('#dpWire path')) { const on = !!id && (e.dataset.a === id || e.dataset.b === id); e.classList.toggle('on', on); if (on) { near.add(e.dataset.a); near.add(e.dataset.b); } }
    for (const b of box.querySelectorAll('[data-act="dpSel"]')) { b.classList.toggle('on', !!id && near.has(b.dataset.v)); b.classList.toggle('pick', b.dataset.v === p.sel); b.setAttribute('aria-pressed', String(b.dataset.v === p.sel)); }
  }
  function deptListen(box) {
    const set = e => { const b = e.target.closest('[data-act="dpSel"]'), v = b ? b.dataset.v : ''; if (v !== DP.hot) { DP.hot = v; deptLight(); } }, off = () => { DP.hot = ''; deptLight(); };
    box.addEventListener('pointerover', set); box.addEventListener('pointerleave', off); box.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) set(e); }); box.addEventListener('focusout', off);
  }
  const deptPaint = () => { if (!$('#dpMap')) return; htmlSet($('#dpWeeks'), deptWeeksHtml(deptGraphs().all)); htmlSet($('#dpInfo'), deptInfoHtml()); deptDraw(); };
  HOME_ACTS.dpSel = (el, v) => { const p = deptState(), low = el.closest('#dpInfo'); if (typeof navNote === 'function') navNote(); p.sel = p.sel === v ? '' : v || ''; p.hot = ''; deptPaint(); if (typeof navNote === 'function') navNote(); $('#dpSay').textContent = p.sel ? deptNodeName(p.sel) + '에 이어진 것만 보입니다' : '부서 전체를 보입니다'; if (low) { const h = $('#dpInfo h2'); if (h) { h.tabIndex = -1; h.focus({preventScroll: true}); } } };
  HOME_ACTS.dpWeek = (el, v) => { const p = deptState(); clearTimeout(p.play); p.play = 0; p.week = p.week === v ? '' : v; deptPaint(); $(`#dpWeeks [data-v="${p.week}"]`)?.focus({preventScroll: true}); };
  HOME_ACTS.dpSpan = (el, v) => { const p = deptState(); clearTimeout(p.play); Object.assign(p, {span: Number(v), week: '', play: 0, memo: null}); if (p.sel && !deptGraphs().all.links.some(l => l.a === p.sel || l.b === p.sel)) p.sel = ''; renderMain(); $(`[data-act="dpSpan"][data-v="${v}"]`)?.focus(); };
  HOME_ACTS.dpReload = () => { deptState().err = ''; deptLoad(); renderMain(); };
  /** 첫 주부터 한 주씩 넘긴다. 끝나거나 화면을 떠나면 멈춘다. */
  HOME_ACTS.dpPlay = () => { const p = deptState(); if (p.play) { clearTimeout(p.play); p.play = 0; deptPaint(); } else { const ids = deptGraphs().all.weeks.map(w => w.id); let i = 0; const step = () => { if (!$('#dpMap') || S.view !== 'monitor' || !S.open) { p.play = 0; p.week = ''; return; } if (i >= ids.length) { p.play = 0; p.week = ''; deptPaint(); return; } p.week = ids[i++]; p.play = setTimeout(step, 1500); deptPaint(); }; step(); } $('[data-act="dpPlay"]')?.focus({preventScroll: true}); };
