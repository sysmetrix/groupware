// GW 비서 · 업무 흐름의 부서 전체(v1.255): 부서문서함의 끝난 문서로 부서가 무슨 업무를, 어느 기관과, 누가 맡아 돌리는지 한 그물로 본다.
// 가운데 원이 업무(기록물철)이고 크기는 문서 수, 테두리는 받음·만듦·돈의 비중이다. 최근 7일에 문서가 오간 길에는 빛이 계속 흐른다(받은 것은 안으로, 보낸 것은 밖으로).
// 새 조회는 부서문서함 목록 하나(GW.deptDocs)이고 저장하지 않는다. 기관·업무·담당·선·문서를 누르면 오른쪽 읽는 칸(monitor.js)에 문서와 본문이 보인다(v1.264). 근태 신청은 넣지 않고, 사람마다의 처리 건수는 보이지 않는다. 계산은 route-model.mjs.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const DP = {owner: '', docs: null, total: 0, at: 0, busy: false, err: '', span: 92, week: '', sel: '', doc: '', kind: '', q: '', more: false, hot: '', play: 0, wait: 0, memo: null, size: null, lines: null};
  /** 로그인한 사람과 그 부서. 부서를 옮기거나 겸직 부서로 바꾸면 앞 부서의 자료를 버리고 다시 읽는다. */
  const deptOwner = () => { const p = (S.raw && S.raw.principal) || {}; return [currentKey, p.compSeq, p.deptSeq].join('|'); };
  function deptState() { const who = deptOwner(); if (DP.owner !== who) { clearTimeout(DP.play); Object.assign(DP, {owner: who, docs: null, total: 0, at: 0, busy: false, err: '', week: '', sel: '', doc: '', kind: '', q: '', more: false, hot: '', play: 0, memo: null, lines: null}); } return DP; }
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
    const from = deptDay(1 - p.span), docs = p.docs.filter(d => d.date.slice(0, 10) >= from), opt = {today: today(), comp: deptComp()}, all = R.deptGraph(docs, opt), few = new Map(); for (const t of all.tasks) if (t.few) few.set(t.group, t.key);
    const known = new Set(all.tasks.map(t => t.key)), orgs = new Set(all.orgs.map(o => o.id)), put = d => ({...d, key: known.has(d.key) ? d.key : few.get(d.group) || d.key}), part = p.week ? docs.filter(d => R.deptWeek(d.date) === p.week).map(put) : null, cur = part ? R.deptGraph(part, {...opt, small: 0, orgMax: 999}) : all;
    if (part) cur.links = [...cur.links.map(l => (l.a.startsWith('o:') && !orgs.has(l.a.slice(2)) ? {...l, a: 'o:그 밖 기관'} : l)).reduce((m, l) => { const k = l.a + '\n' + l.b, x = m.get(k); if (x) { x.n += l.n; x.in += l.in; x.out += l.out; } else m.set(k, {...l}); return m; }, new Map()).values()];
    return (p.memo = {key, docs, all, cur, put});
  }
  function vDept() {
    const p = deptState(), head = pgh('흐름·보고') + monModeHtml(); if (typeof GW.deptDocs !== 'function') return head + '<div class="box warn">이 화면의 그룹웨어 연결에 부서문서함 조회가 없습니다. 그룹웨어를 새로고침한 뒤 다시 열어 주세요.</div>';
    if (p.err) return `${head}<div class="empty" role="alert"><b>${esc(p.err)}</b><div class="acts"><button type="button" class="btn primary" data-act="dpReload">다시 읽기</button></div></div>`; if (!p.docs) return `${head}<div class="list" aria-busy="true" aria-label="부서문서함 불러오는 중">${'<div class="sk row"></div>'.repeat(6)}</div>`;
    const {all} = deptGraphs(); if (!all.n) return `${head}<p class="muted">이 기간의 부서문서함에 문서가 없습니다.</p>`;
    const note = [(S.raw && S.raw.principal && S.raw.principal.deptName) || '', `끝난 문서 ${all.n.toLocaleString('ko-KR')}건`, all.skipped ? `근태 신청 ${all.skipped.toLocaleString('ko-KR')}건은 개인 사정이라 뺐습니다` : '', p.docs.length < p.total ? `전체 ${p.total.toLocaleString('ko-KR')}건 가운데 최근 것만 읽었습니다` : ''].filter(Boolean).join(' · ');
    return `${head}<div class="mon-lens">${segBar('기간', 'dpSpan', [['28', '최근 4주'], ['92', '최근 3개월']], String(p.span))}<input type="search" id="dpQ" class="dp-q" placeholder="업무·문서 찾기" aria-label="부서 전체에서 업무·문서 찾기" autocomplete="off" value="${esc(p.q)}"><p>${esc(note)}</p><p class="dp-key" aria-hidden="true"><i class="a"></i>받음 <i class="b"></i>만들고 보냄 <i class="c"></i>품의·지출</p></div><div class="dp-w" id="dpWeeks">${deptWeeksHtml(all)}</div><p class="vh" id="dpSay" role="status"></p><div class="fl"><div class="dp" id="dpMap" role="group" aria-label="부서가 돌아가는 그물. 기관, 업무, 담당과 그 사이의 선을 누르면 옆 칸에 내용이 보입니다"><div class="mon-hit dp-hit" id="dpHit"><svg id="dpWire" aria-hidden="true"></svg></div><div id="dpNodes"></div><div class="mon-tip" id="dpTip" aria-hidden="true" hidden><b></b><span></span></div></div><div class="fl-p dp-i" id="dpInfo" role="region" aria-label="고른 것의 내용">${deptInfoHtml()}</div></div>`;
  }
  const deptMd = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const deptComp = () => GW.context().compName || '';
  /** 사람(그리고 사람에게 가는 선)을 고른 것인지. 이때는 건수를 말하지 않는다. */
  const deptSolo = sel => /^p:|^l:.*\tp:/s.test(sel);
  const deptWords = q => q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  /** 고른 것·주·종류·찾는 말에 맞는 문서(새것부터). 비공개 문서는 제목으로 찾아지지 않는다. */
  function deptDocsOf({week = DP.week, kind = DP.kind} = {}) {
    const p = DP, memo = deptGraphs(), {docs, all, put} = memo, comp = deptComp(), q = deptWords(p.q); if (deptSolo(p.sel)) week = kind = ''; // 사람은 주나 종류로 좁혀 건수를 셀 수 없게 한다
    const key = JSON.stringify([p.sel, week, kind, q]), got = memo.got || (memo.got = new Map()), was = got.get(key); if (was) return was; if (got.size > 12) got.clear();
    const l = docs.map(put).filter(d => !R.deptPrivate(d) && d.task && (!week || R.deptWeek(d.date) === week) && (!kind || R.deptKind(d) === kind) && R.deptIn(d, p.sel, all, comp) && (!q.length || (t => q.every(w => t.includes(w)))([d.secret ? '' : d.title, d.no, d.task].join(' ').toLowerCase()))); got.set(key, l); return l;
  }
  function deptWeeksHtml(all) {
    const p = DP, max = Math.max(...all.weeks.map(w => w.n)), part = (p.sel || p.q || p.kind) && !deptSolo(p.sel) ? deptDocsOf({week: ''}).reduce((m, d) => { const w = R.deptWeek(d.date); return m.set(w, (m.get(w) || 0) + 1); }, new Map()) : null, h = n => Math.max(3, Math.round(n / max * 40));
    return `<button type="button" class="btn sm" data-act="dpPlay" aria-pressed="${!!p.play}">${p.play ? '멈춤' : '주별로 돌려 보기'}</button><div class="dp-b" role="group" aria-label="주별 문서 수">${all.weeks.map(w => { const n = part ? part.get(w.id) || 0 : w.n; return `<button type="button" data-act="dpWeek" data-v="${w.id}" aria-pressed="${p.week === w.id}" aria-label="${deptMd(w.id)} 주 ${n}건"><i class="${part ? 'of' : ''}" style="height:${h(w.n)}px">${part && n ? `<em style="height:${h(n)}px"></em>` : ''}</i><small>${deptMd(w.id)}</small></button>`; }).join('')}</div>${p.week ? '<button type="button" class="btn sm ghost" data-act="dpWeek" data-v="">전체 기간</button>' : ''}`;
  }
  const deptNodeName = id => (id.startsWith('l:') ? id.slice(2).split('\t').map(deptNodeName).join(' → ') : id.startsWith('t:') ? (deptGraphs().all.tasks.find(t => 't:' + t.key === id) || {name: ''}).name : id.slice(2));
  const deptChip = (id, name) => `<button type="button" class="btn sm" data-act="dpSel" data-v="${esc(id)}">${esc(name)}</button>`;
  /** 문서 하나의 내용. 어디서 와서 어느 업무로, 누가 맡았는지와 본문. */
  function deptDocHtml(d, list) {
    const {all} = deptGraphs(), org = all.orgs.find(o => R.deptIn(d, 'o:' + o.id, all, deptComp())), way = [org && ['o:' + org.id, org.id], ['t:' + d.key, deptNodeName('t:' + d.key)], d.who && ['p:' + d.who, d.who]].filter(Boolean); if (org && d.sent) way.push(way.shift());
    return peekHead(d.title, 'dpDoc', d.id, list.filter(x => !x.secret).map(x => x.id), [`${deptMd(d.date)} ${R.DEPT_KIND.find(k => k.id === R.deptKind(d)).label}`, d.form, d.no].filter(Boolean).join(' · ')) + `<p class="fp-c">${way.map(([id, n]) => deptChip(id, n)).join('<i aria-hidden="true"></i>')}</p>${d.url ? `<p class="fp-go"><button type="button" class="btn primary" data-act="chatOpenUrl" data-v="${esc(d.url)}"><span class="vh ch-li-t">${esc(d.title)}</span>원문 열기</button></p>` : ''}${peekDoc(d)}`;
  }
  function deptInfoHtml() {
    const p = DP, {all, cur, docs, put} = deptGraphs(), box = (t, body) => `<section><h2>${esc(t)}</h2>${body}</section>`, none = '<p class="muted">없습니다.</p>', list = deptDocsOf(), solo = deptSolo(p.sel), any = p.sel || p.kind || p.week || p.q;
    if (p.doc) { const d = docs.find(x => x.id === p.doc); if (d && !d.secret && !R.deptPrivate(d)) return deptDocHtml(put(d), solo ? list.slice(0, 8) : list); p.doc = ''; }
    const kinds = solo ? null : p.sel || p.q ? deptDocsOf({kind: ''}).reduce((m, d) => { const k = R.deptKind(d); m[k] = (m[k] || 0) + 1; return m; }, {}) : cur.tasks.reduce((m, t) => { for (const [k, n] of Object.entries(t.kinds)) m[k] = (m[k] || 0) + n; return m; }, {});
    const steps = kinds ? `<div class="dp-s" role="group" aria-label="문서 종류">${R.DEPT_KIND.map(x => `<button type="button" class="${kinds[x.id] ? '' : 'no'}" data-act="dpKind" data-v="${x.id}" aria-pressed="${p.kind === x.id}" ${kinds[x.id] || p.kind === x.id ? '' : 'disabled'}><b>${esc((kinds[x.id] || 0).toLocaleString('ko-KR'))}</b><span>${esc(x.label)}</span></button>`).join('')}</div>` : '', when = p.week ? `${deptMd(p.week)} 주` : '이 기간';
    // 사람을 고르면 최근 여덟 건만 보이고 건수를 말하지 않는다(실적 비교가 아니다)
    const lim = solo ? 8 : p.more ? 200 : 12, row = d => `<li><button type="button" ${d.secret ? 'disabled' : `data-act="dpDoc" data-v="${esc(d.id)}"`}><b class="ch-li-t">${esc(d.secret ? '비공개 문서' : d.title)}</b><small>${esc([deptMd(d.date), R.DEPT_KIND.find(k => k.id === R.deptKind(d)).label, d.in ? d.from.replace('/', ' ') : d.sent && !d.inside ? d.to : d.no].filter(Boolean).join(' · '))}</small></button></li>`;
    const papers = box(`${solo ? '최근 문서' : `${when}의 ${p.kind ? R.DEPT_KIND.find(k => k.id === p.kind).label + ' ' : ''}문서 ${list.length.toLocaleString('ko-KR')}건`}`, list.length ? `<ul class="dp-d">${list.slice(0, lim).map(row).join('')}</ul>${!solo && list.length > lim ? (p.more ? `<p class="muted">최근 ${lim}건까지만 보입니다. 기간이나 업무를 골라 좁혀 주세요.</p>` : `<button type="button" class="btn sm" data-act="dpMore">${(list.length - lim).toLocaleString('ko-KR')}건 더 보기</button>`) : ''}` : none);
    const title = (n, extra = '') => `<div class="dp-h"><h2 tabindex="-1">${esc(n)}</h2><span class="muted">${esc(extra)}</span><button type="button" class="btn sm ghost" data-act="dpSel" data-v="">전체 보기</button></div>`;
    if (p.q) return title(`'${p.q.trim()}' 찾은 문서`) + steps + papers;
    if (!p.sel) {
      const s = R.deptSigns(all, today()), line = (t, say) => `<li><button type="button" data-act="dpSel" data-v="${esc('t:' + t.key)}"><b>${esc(t.name)}</b><small>${esc(say)}</small></button></li>`, ul = (l, f) => (l.length ? `<ul class="dp-d">${l.slice(0, 6).map(t => line(t, f(t))).join('')}</ul>${l.length > 6 ? `<p class="muted">외 ${l.length - 6}개</p>` : ''}` : none);
      return (any ? title(`${when}에 부서를 지나간 문서`) : `<h2 tabindex="-1">${when}에 부서를 지나간 문서</h2>`) + steps + (any ? papers : `${box('평소보다 바쁜 업무', ul(s.busy, t => `최근 7일 ${t.recent}건, 평소 한 주 ${t.usual}건`))}${box('한동안 조용한 업무', ul(s.quiet, t => `${t.days}일째 새 문서 없음`))}${box('한 사람만 문서를 쓴 업무', ul(s.solo, t => `${t.who[0]} · 자리를 비우면 이어받을 분이 기록에 없음`))}`);
    }
    const id = p.sel.slice(2), chips = l => (l.length ? `<p class="dp-c">${l.join('')}</p>` : none);
    if (p.sel.startsWith('l:')) return title(deptNodeName(p.sel)) + chips(id.split('\t').map(x => deptChip(x, deptNodeName(x)))) + steps + papers;
    if (p.sel.startsWith('t:')) { const t = all.tasks.find(x => x.key === id); if (!t) return title('이 기간에 없는 업무'); return title(t.name, t.group) + steps + papers + box('맡은 분', chips(t.who.map(w => deptChip('p:' + w, w)))) + box('주고받는 곳', chips(t.orgs.map(o => deptChip('o:' + o, o)))); }
    const mine = all.tasks.filter(t => (p.sel.startsWith('p:') ? t.who : t.orgs).includes(id)), org = all.orgs.find(x => x.id === id);
    return title(id, solo ? (all.people.find(x => x.id === id) || {duty: ''}).duty : org && org.more ? `${org.more}곳` : '') + steps + box(solo ? '맡은 업무' : '이어진 업무', chips(mine.map(t => deptChip('t:' + t.key, t.name)))) + papers;
  }
  /** 자리는 고른 기간으로 정해 두고, 주를 바꾸면 원의 크기와 선만 바뀐다. */
  function deptDraw() {
    const box = $('#dpMap'), p = DP; if (!box || !p.docs) return; if (!box.dpOn) { box.dpOn = true; deptListen(box); peekKeep($('#dpInfo'), () => ['dept', p.sel, p.doc, p.kind, p.week, p.q].join('|')); if (typeof ResizeObserver === 'function') { if (p.size) p.size.disconnect(); p.size = new ResizeObserver(() => deptDraw()); p.size.observe(box); p.size.observe($('#main')); } } // 창 높이만 바뀌어도 다시 맞춘다
    const w = box.clientWidth; if (!w) return; const main = $('#main'), fit = Math.floor(main.clientHeight - (box.getBoundingClientRect().top - main.getBoundingClientRect().top) / uiZoom() - main.scrollTop - 16); // 본문 아래 여백 16px
    const {all, cur} = deptGraphs(), lay = R.deptLayout(all, Math.max(w, 700), fit), nodes = $('#dpNodes'), svg = $('#dpWire'), key = [w, lay.height, p.span, p.at].join('|'), now = new Map(cur.tasks.map(t => [t.key, t])), max = p.week ? Math.max(1, ...cur.tasks.map(t => t.n)) : lay.max;
    if (nodes.dpKey !== key) {
      nodes.dpKey = key; box.style.setProperty('--h', lay.height + 'px'); const side = (id, name, sub, c) => `<button type="button" class="dp-e ${c}" style="top:${lay.at[id].y}px" data-act="dpSel" data-v="${esc(id)}">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
      htmlSet(nodes, lay.bands.map(b => `<h3 class="dp-g" style="top:${b.y}px;height:${b.h}px">${esc(b.name)}</h3>`).join('') + all.orgs.map(o => side('o:' + o.id, o.id, o.more ? `${o.more}곳` : '', 'o')).join('') + all.tasks.map(t => { const a = lay.at['t:' + t.key]; return `<button type="button" class="dp-n" style="left:${a.x}px;top:${a.y}px" data-act="dpSel" data-v="${esc('t:' + t.key)}"><i><em></em></i><b>${esc(t.name)}</b></button>`; }).join('') + all.people.map(x => side('p:' + x.id, x.id, x.duty, 'p')).join(''));
    }
    for (const b of nodes.querySelectorAll('.dp-n')) { const t = now.get(b.dataset.v.slice(2)), n = t ? t.n : 0, d = R.deptSize(n, max), k = (t && t.kinds) || {}, a = (k.in || 0) / (n || 1) * 100, c = a + ((k.make || 0) + (k.out || 0)) / (n || 1) * 100, i = b.firstChild; i.style.width = i.style.height = d + 'px'; b.style.setProperty('--r', d / 2 + 'px'); i.style.background = n ? `conic-gradient(var(--line2) 0 ${a.toFixed(1)}%,var(--fg) 0 ${c.toFixed(1)}%,var(--accent) 0)` : 'var(--line)'; i.firstChild.textContent = d >= 34 ? n.toLocaleString('ko-KR') : ''; b.setAttribute('aria-label', `${b.lastChild.textContent} ${n}건`); b.classList.toggle('zero', !n); }
    svg.setAttribute('width', w); svg.setAttribute('height', lay.height); const top = Math.max(1, ...cur.links.map(l => l.n)), out = [], lit = cur.links.filter(l => p.week || l.recent).sort((a, b) => (p.week ? b.n - a.n : b.recent - a.recent)).slice(0, 60);
    const seg = l => { const a = lay.at[l.a], b = lay.at[l.b]; return a && b ? [[l.a.startsWith('o:') ? a.x : a.x + 6, a.y, l.b.startsWith('p:') ? b.x : b.x - 6, b.y]] : null; }, path = l => { const g = seg(l); return g ? R.netPath(g) : ''; }; p.lines = cur.links.map(l => ({...l, seg: seg(l)})).filter(l => l.seg);
    for (const l of cur.links) { const d = path(l); if (d) out.push(`<path class="w" data-a="${esc(l.a)}" data-b="${esc(l.b)}" style="stroke-width:${(1 + 5 * Math.sqrt(l.n / top)).toFixed(1)}" d="${d}"/>`); }
    lit.forEach((l, i) => { const d = path(l); if (d) out.push(`<path class="f${l.a.startsWith('o:') && l.out > l.in ? ' back' : ''}" pathLength="1" data-a="${esc(l.a)}" data-b="${esc(l.b)}" style="--d:-${(i * .37 % 4).toFixed(2)}s" d="${d}"/>`); });
    svg.innerHTML = out.join(''); deptLight();
  }
  /** 가리킨 것(없으면 보고 있는 문서나 고른 것)에 이어진 것만 남긴다. 업무를 짚으면 기관과 사람, 기관이나 사람을 짚으면 업무까지. */
  function deptLight() {
    const box = $('#dpMap'), p = DP; if (!box || !p.docs) return; const g = deptGraphs(), doc = !p.hot && p.doc && g.docs.find(d => d.id === p.doc), q = !p.hot && !doc && (p.q || (!p.sel && p.kind)), id = p.hot || (doc ? 't:' + g.put(doc).key : p.sel), ends = id.startsWith('l:') ? id.slice(2).split('\t') : null, near = new Set(ends || [id]); box.classList.toggle('lit', !!(id || q));
    if (doc) { const d = g.put(doc); if (d.who) near.add('p:' + d.who); for (const o of g.all.orgs) if (R.deptIn(d, 'o:' + o.id, g.all, deptComp())) near.add('o:' + o.id); }
    else if (q) for (const d of deptDocsOf()) { near.add('t:' + d.key); if (d.who) near.add('p:' + d.who); }
    for (const e of box.querySelectorAll('#dpWire path')) { const {a, b} = e.dataset, on = doc || q ? near.has(a) && near.has(b) : ends ? a === ends[0] && b === ends[1] : !!id && (a === id || b === id); e.classList.toggle('on', on); if (on && !ends && !doc && !q) { near.add(a); near.add(b); } }
    for (const b of box.querySelectorAll('[data-act="dpSel"][data-v]:not(.dp-hit)')) { b.classList.toggle('on', !!(id || q) && near.has(b.dataset.v)); b.classList.toggle('pick', b.dataset.v === p.sel); b.setAttribute('aria-pressed', String(b.dataset.v === p.sel)); }
  }
  /** 원과 이름뿐 아니라 선도 반응한다. 선을 가리키면 무엇이 오갔는지, 누르면 그 문서들이 보인다. */
  function deptListen(box) {
    const tip = $('#dpTip'), hit = $('#dpHit'), paint = v => { if (v !== DP.hot) { DP.hot = v; deptLight(); } }, off = () => { tip.hidden = true; delete hit.dataset.act; delete hit.dataset.v; hit.classList.remove('can'); };
    box.addEventListener('pointermove', e => {
      const n = e.target.closest('.dp-n,.dp-e'); if (n) { off(); return paint(n.dataset.v); }
      const at = uiRect(box), px = e.clientX / uiZoom() - at.left, py = e.clientY / uiZoom() - at.top, l = e.pointerType === 'touch' || $('#dpWire').getClientRects().length === 0 ? null : R.netAt(DP.lines || [], px, py); if (!l) { off(); return paint(''); }
      const id = `l:${l.a}\t${l.b}`; tip.firstChild.textContent = deptNodeName(id); tip.lastChild.textContent = l.b.startsWith('p:') ? '누르면 최근 문서가 보입니다' : [l.in && `받음 ${l.in}건`, l.out && `보냄 ${l.out}건`].filter(Boolean).join(' · '); tip.hidden = false; hit.classList.add('can'); hit.dataset.act = 'dpSel'; hit.dataset.v = id; netTip(tip, at.width, px, py); paint(id);
    });
    const leave = () => { off(); paint(''); }; box.addEventListener('pointerleave', leave); box.addEventListener('focusin', e => { const b = e.target.closest('.dp-n,.dp-e'); if (b && b.matches(':focus-visible')) paint(b.dataset.v); }); box.addEventListener('focusout', leave);
    const q = $('#dpQ'); if (q) q.addEventListener('input', () => { const p = deptState(); Object.assign(p, {q: q.value, sel: '', doc: '', kind: '', more: false}); clearTimeout(p.wait); p.wait = setTimeout(() => { if (!$('#dpMap') || !p.docs || S.view !== 'monitor') return; deptPaint(); $('#dpSay').textContent = p.q.trim() ? `찾은 문서 ${deptDocsOf().length}건` : '부서 전체를 보입니다'; }, 160); });
  }
  /** 바뀐 구역만 다시 그린다. 누른 단추가 사라졌으면 내용의 제목으로 초점을 옮긴다. */
  const deptPaint = () => {
    if (!$('#dpMap') || !DP.docs) return; const f = root.activeElement, zone = f && f.closest && f.closest('#dpInfo,#dpWeeks'), back = !zone ? '' : f.dataset.act ? `#${zone.id} [data-act="${f.dataset.act}"][data-v="${CSS.escape(f.dataset.v || '')}"]` : `#${zone.id} h2`;
    htmlSet($('#dpWeeks'), deptWeeksHtml(deptGraphs().all)); htmlSet($('#dpInfo'), deptInfoHtml()); deptDraw(); if (back && !f.isConnected) (root.querySelector(back) || $('#dpInfo h2'))?.focus({preventScroll: true});
  };
  const deptGo = (set, say, show = true) => { const p = deptState(); if (typeof navNote === 'function') navNote(); Object.assign(p, set, {hot: ''}); deptPaint(); if (typeof navNote === 'function') navNote(); $('#dpSay').textContent = say(p); if (show) peekShow($('#dpInfo')); };
  const deptStop = () => { clearTimeout(DP.play); DP.play = 0; }; // 읽는 동안 주별 보기가 화면을 넘기지 않게 한다
  const deptQOff = () => { const q = $('#dpQ'); if (q) q.value = ''; };
  HOME_ACTS.dpSel = (el, v) => { const p = deptState(); if (!p.docs) return; deptStop(); const sel = p.sel === v && !p.doc ? '' : v || ''; deptQOff(); deptGo({sel, doc: '', kind: '', q: '', more: false, ...(sel ? {} : {week: ''})}, () => (sel ? deptNodeName(sel) + '에 이어진 것만 보입니다' : '부서 전체를 보입니다'), !!sel); };
  HOME_ACTS.dpDoc = (el, v) => { if (!deptState().docs) return; deptStop(); deptGo({doc: v || ''}, p => (p.doc ? $('#dpInfo h2').textContent + ' 내용을 보였습니다' : '문서 목록을 보입니다'), !(el && el.dataset.step)); };
  HOME_ACTS.dpKind = (el, v) => { const p = deptState(); if (!p.docs) return; deptGo({kind: p.kind === v ? '' : v, doc: '', more: false}, () => $('#dpInfo h2').textContent, false); };
  HOME_ACTS.dpMore = () => { deptState().more = true; deptPaint(); };
  HOME_ACTS.dpWeek = (el, v) => { const p = deptState(); clearTimeout(p.play); Object.assign(p, {play: 0, week: p.week === v ? '' : v, doc: '', more: false}); deptPaint(); $(`#dpWeeks [data-v="${p.week}"]`)?.focus({preventScroll: true}); };
  HOME_ACTS.dpSpan = (el, v) => { const p = deptState(); clearTimeout(p.play); Object.assign(p, {span: Number(v), week: '', play: 0, memo: null, doc: '', more: false}); if (p.sel && !deptGraphs().all.links.some(l => l.a === p.sel || l.b === p.sel || `l:${l.a}\t${l.b}` === p.sel)) p.sel = ''; renderMain(); $(`[data-act="dpSpan"][data-v="${v}"]`)?.focus(); };
  HOME_ACTS.dpReload = () => { deptState().err = ''; deptLoad(); renderMain(); };
  /** 첫 주부터 한 주씩 넘긴다. 끝나거나 화면을 떠나면 멈춘다. */
  HOME_ACTS.dpPlay = () => { const p = deptState(); if (p.play) { clearTimeout(p.play); p.play = 0; deptPaint(); } else { const ids = deptGraphs().all.weeks.map(w => w.id); let i = 0; const step = () => { if (!$('#dpMap') || S.view !== 'monitor' || !S.open) { p.play = 0; p.week = ''; return; } if (i >= ids.length) { p.play = 0; p.week = ''; deptPaint(); return; } p.doc = ''; p.week = ids[i++]; p.play = setTimeout(step, 1500); deptPaint(); }; step(); } $('[data-act="dpPlay"]')?.focus({preventScroll: true}); };
