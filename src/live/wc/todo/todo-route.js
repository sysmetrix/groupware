// GW 비서 · 할 일 결재 진행: 내가 올린 문서가 결재선을 어디까지 지나갔고, 지금 누가 쥐고 있으며, 보통 얼마나 걸리는지.
// 사람이 점, 문서가 선이다. 지금 쥔 분에게 가는 구간에는 빛이 계속 흐르고, 지나온 구간은 멈춘 선, 남은 구간은 점선이다.
// 내 상신문서와 그 결재선만 읽는다(GW.submittedRange, GW.docLine). 끝난 문서의 결재선은 바뀌지 않으므로 이 브라우저(docLines)에 적어 두고 다시 읽지 않는다. 계산은 route-model.mjs.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const TDR = {owner: '', docs: null, at: 0, okAt: 0, busy: false, err: '', sel: '', lines: null, reading: false, failed: 0, lineFail: [], view: null, home: null, homeKey: '', homeAt: 0, homeBusy: false, homeFail: [], doneBusy: false, doneTried: {}, timer: 0};
  const todoRouteOwn = () => { if (TDR.owner !== currentKey) Object.assign(TDR, {owner: currentKey, docs: null, at: 0, okAt: 0, busy: false, err: '', sel: '', lines: null, reading: false, failed: 0, lineFail: [], view: null, home: null, homeKey: '', homeAt: 0, homeBusy: false, homeFail: [], doneBusy: false, doneTried: {}}); return TDR; };
  const todoRouteHm = ms => new Date(ms + 9 * 36e5).toISOString().slice(11, 16);
  const todoRouteLines = () => { const v = store.get('docLines', null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  /** 이 보기를 보고 있을 때만 다시 그린다. */
  function todoRouteLive() {
    if (TDR.timer) return;
    TDR.timer = setTimeout(() => { TDR.timer = 0; const l = S.open && S.view === 'mytodo' && ['chain', 'route'].includes(TD.view) && $('#tdList'); if (!l) return; const f = root.activeElement, back = f && f.closest && f.closest('#tdList') && f.dataset.act ? `[data-act="${f.dataset.act}"][data-v="${CSS.escape(f.dataset.v || '')}"]` : ''; htmlSet(l, todoListHtml()); if (back && root.activeElement !== f) l.querySelector(back)?.focus({preventScroll: true}); }, 150);
  }
  /** 내 상신문서를 10분에 한 번 읽는다. lines 면 결재선까지. */
  function todoRouteEnsure(lines) {
    const t = todoRouteOwn(), owner = currentKey; if (typeof GW.submittedRange !== 'function') { t.err = '이 화면의 그룹웨어 연결에 상신문서 조회가 없습니다.'; return; }
    if (t.docs && lines && !t.lines && !t.reading) todoRouteRead(t.docs);
    if (t.busy || Date.now() - t.at < 10 * 60000) return;
    t.busy = true; t.at = Date.now();
    GW.submittedRange({days: 400, size: 1000}).then(r => { if (currentKey !== owner) return; t.docs = r.docs; t.okAt = Date.now(); t.err = ''; if (lines) todoRouteRead(r.docs); }, e => { if (currentKey !== owner) return; t.err = '내 상신문서를 조회하지 못했습니다.'; logError('todo.route', e.message); }).finally(() => { if (TDR.owner === owner) { t.busy = false; todoRouteLive(); } });
  }
  async function todoRouteRead(docs) {
    const t = TDR, owner = currentKey; if (t.reading || typeof GW.docLine !== 'function') return; t.reading = true;
    const kind = d => R.approvalStatus(d).kind, have = todoRouteLines(), going = docs.filter(d => kind(d) === 'going').slice(0, 30), done = docs.filter(d => d.end && kind(d) === 'done').slice(0, 40), want = [...going, ...done.filter(d => !(have[d.docId] && have[d.docId].f))], got = {}, fail = []; let i = 0, bad = 0;
    try { await Promise.all([0, 1, 2].map(async () => { while (i < want.length && currentKey === owner && bad < 4) { const d = want[i++]; try { const r = await GW.docLine(d.docId); got[d.docId] = {f: d.end ? 1 : 0, a: Date.now(), s: r.steps.map(x => [x.name, x.duty, x.role, x.at, x.read ? 1 : 0, x.seq, x.by])}; } catch (e) { bad++; fail.push(d.docId); logError('todo.line', e.message); } if (i === going.length || i % 12 === 0) { t.lines = {...have, ...got}; todoRouteLive(); } } })); if (currentKey === owner && i < want.length) for (let k = i; k < want.length; k++) fail.push(want[k].docId); }
    finally { if (TDR.owner === owner) { t.reading = false; t.failed = bad; t.lineFail = fail; t.lines = {...have, ...got}; const keep = new Set([...going, ...docs.filter(d => d.end).slice(0, 120)].map(d => d.docId)); store.set('docLines', Object.fromEntries(Object.entries(t.lines).filter(([k]) => keep.has(k)))); todoRouteLive(); } }
  }
  const todoRouteH = h => (h === null ? '' : h < 1 ? `${Math.max(1, Math.round(h * 60))}분` : h < 24 ? `${Math.round(h * 10) / 10}시간` : `${Math.round(h / 2.4) / 10}일`);
  const todoRouteClock = v => (v ? (v.slice(0, 10) === today() ? v.slice(11, 16) : `${Number(v.slice(5, 7))}/${Number(v.slice(8, 10))} ${v.slice(11, 16)}`) : '');
  function todoRouteRow(f, i) {
    const me = (S.raw.principal && S.raw.principal.name) || '', nm = s => (s.name === me ? '나' : `${s.name} ${s.duty}`.trim()), dots = f.steps.map((s, k) => { const st = s.state; return `${k ? `<i class="mf-w${st === 'cur' ? ' go' : st === 'next' ? ' next' : ''}" style="--d:-${(i * 0.73 % 3).toFixed(2)}s"></i>` : ''}<span class="mf-n ${st}"><span>${esc(nm(s))}</span><small>${esc(st === 'ok' ? todoRouteClock(s.at) + (s.by ? ` ${s.by} 대신` : '') : st === 'cur' ? (s.read ? '확인' : '미확인') : s.role)}</small></span>`; }).join('');
    const c = f.cur[0], big = !f.going ? `${todoRouteH(f.took)} 소요` : c ? `${nm(c)}${f.cur.length > 1 ? ` 외 ${f.cur.length - 1}명` : ''} 차례` : '결재 중', sub = !f.going ? todoRouteClock(f.end) + ' 종결' : [f.wait === null || f.wait < 0.02 ? '' : `${todoRouteH(f.wait)}째`, f.typ ? `통상 ${todoRouteH(f.typ.mid)}이면 종결` : ''].filter(Boolean).join(' · ');
    return `<li class="mf-r ${f.going ? 'other' : 'done'}${f.slow ? ' late slow' : ''}" data-k="${esc(f.docId)}"><div class="mf-t"><b>${esc(f.title)}</b><small class="muted">${esc(f.form)}</small></div><div class="mf-c">${dots}</div><button type="button" class="mf-now" data-act="chatOpenUrl" data-v="${esc(f.url)}"><b class="vh ch-li-t">${esc(f.title)}</b><b>${esc(f.slow ? '통상 대비 지연' : big)}</b><small>${esc(f.slow ? big + ' · ' + sub : sub)}</small></button></li>`;
  }

  /** 문서와 결재선으로 사람·문서의 흐름을 계산한다. */
  function todoRouteGraph(docs, raw) {
    const y = Number(today().slice(0, 4)), off = new Set([...R.workHoursKrHolidays(`${y - 1}0101`, `${y}1231`), ...((S.raw && S.raw.data.schedule && S.raw.data.schedule.holidays) || [])].map(h => String(h && h.date ? h.date : h).replace(/\D/g, '').replace(/^(\d{4})(\d\d)(\d\d).*$/, '$1-$2-$3')));
    const lines = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.s.map(([name, duty, role, at, read, seq, by]) => ({name, duty, role, at, read: !!read, seq, by}))]));
    return R.flowRoute({docs, lines, now: new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' '), off});
  }
  /** 최근 종결됐는데 끝까지의 결재선을 아직 읽지 못한 문서. 이 수가 있으면 '종결' 수를 0처럼 단정하지 않는다. */
  const todoRoutePending = (docs, lines) => docs.filter(d => R.flowRecentDone(d, today()) && !lines[d.docId]?.f);
  /** 사람의 자리. gap: 같은 순서의 사람 사이 높이. */
  function todoRoutePlace(r, gap = 84) {
    const max = Math.max(1, ...r.people.map(p => p.rank)) + 1, pos = {end: {x: max, y: 0}};
    for (let k = 0; k < max; k++) r.people.filter(p => p.rank === k).forEach((p, i) => { pos[p.id] = {x: k, y: i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) : k && r.flows.length - p.pass > p.pass ? -1 : 0}; });
    return {...r, pos, max, gap, high: 132 + Math.max(0, ...Object.values(pos).map(p => Math.abs(p.y))) * gap * 2};
  }
  function todoRouteMap(v, {id, act, sel = ''}) {
    const me = (S.raw && S.raw.principal && S.raw.principal.name) || '', going = v.flows.filter(f => f.going).length, top = y => v.high / 2 + y * v.gap;
    const node = p => { const at = v.pos[p.id], i = p.name === me && !p.rank; return `<button type="button" class="mr-p${p.hold ? ' on' : ''}${sel === 'p:' + p.id ? ' pick' : ''}" style="--x:${(at.x / v.max).toFixed(4)};top:${top(at.y)}px" data-act="${act}" data-v="${esc('p:' + p.id)}" aria-pressed="${sel === 'p:' + p.id}"><i>${i ? '나' : p.hold || ''}</i><b>${esc(i ? '상신' : `${p.name} ${p.duty}`)}</b><small>${(i ? [`결재 중 ${going}건`] : [p.unread ? `미확인 ${p.unread}` : '', p.mid === null ? '' : `통상 ${todoRouteH(p.mid)}`]).filter(Boolean).map(t => `<span>${esc(t)}</span>`).join(' · ')}</small></button>`; };
    return `<div id="${id}" role="group" aria-label="결재 경로"><div class="mr-b" style="height:${v.high}px;--n:${v.max}"><svg aria-hidden="true"></svg>${v.people.map(node).join('')}<button type="button" class="mr-p end${sel === 'done' ? ' pick' : ''}" style="--x:1;top:${v.high / 2}px" data-act="${act}" data-v="done" aria-pressed="${sel === 'done'}"><i>${v.donePending ? (v.doneLoading ? '…' : v.flows.length - going || '?') : v.flows.length - going}</i><b>종결</b><small>${v.donePending ? (v.doneLoading ? '확인 중' : `${v.donePending}건 확인 못 함`) : '최근 7일'}</small></button></div></div>`;
  }
  function todoRouteHtml() {
    const t = todoRouteOwn(); queueMicrotask(() => { todoRouteEnsure(true); todoRouteDraw(); });
    if (!t.docs) return t.err ? `<div class="empty" role="alert"><b>${esc(t.err)}</b></div>` : `<div class="list" aria-busy="true" aria-label="내 상신문서 불러오는 중">${'<div class="sk row"></div>'.repeat(4)}</div>`;
    const merged = {...todoRouteLines(), ...(t.lines || {})}, r = todoRouteGraph(t.docs, merged), q = TD.q.trim().toLowerCase();
    if (t.sel.startsWith('p:') && !r.people.some(p => 'p:' + p.id === t.sel)) t.sel = '';
    const going = r.flows.filter(f => f.going), done = r.flows.filter(f => !f.going), slow = going.filter(f => f.slow), all = t.docs.filter(d => R.approvalStatus(d).kind === 'going').length; TDR.view = {...todoRoutePlace(r), donePending: todoRoutePending(t.docs, merged).length, doneLoading: !!(t.reading || !t.lines)};
    const pass = f => (!q || f.title.toLowerCase().includes(q)) && todoRouteOn(f, t.sel);
    const part = (name, l) => (l.length ? `<section class="mf-s"><h2>${esc(name)} <span class="muted">${l.length}</span></h2><ul class="mf-l">${l.map(todoRouteRow).join('')}</ul></section>` : '');
    const staleIds = t.reading ? [] : (t.lineFail || []).filter(id => merged[id] && r.flows.some(f => f.docId === id));
    const staleAts = staleIds.map(id => merged[id].a).filter(Number.isFinite);
    const staleNote = staleIds.length ? `결재선 ${staleIds.length}건은 새로 조회하지 못했습니다${staleAts.length ? ` · ${todoRouteHm(Math.min(...staleAts))} 기준` : ''}` : '';
    const note = [t.err ? (t.okAt ? `새로 조회하지 못했습니다 · ${todoRouteHm(t.okAt)} 기준` : '새로 조회하지 못했습니다') : '', t.reading ? '결재선을 조회 중' : '', staleNote, all > going.length && !t.reading ? `결재선을 조회하지 못한 문서 ${all - going.length}건` : '', '소요 시간은 주말·휴일을 제외한 값입니다'].filter(Boolean).join(' · ');
    return `<div class="mon-lens">${segBar('대상 문서', 'trSel', [['', '전체', r.flows.length], ['going', '결재 중', going.length], ['slow', '통상 대비 지연', slow.length], ['done', '최근 7일 종결', done.length]], v => v === t.sel)}<p>${esc(note)}</p></div>${r.flows.length ? todoRouteMap(TDR.view, {id: 'trMap', act: 'trSel', sel: t.sel}) : ''}<div class="mf mf-route">${part('결재 중', going.filter(pass)) + part('최근 7일 종결 문서', done.filter(pass)) || `<p class="muted">${t.reading || !t.lines ? '결재선을 조회 중입니다.' : '여기에 해당하는 문서가 없습니다.'}</p>`}</div>`;
  }
  const todoRouteOn = (f, sel) => !sel || (sel === 'going' ? f.going : sel === 'slow' ? f.slow : sel === 'done' ? !f.going : f.steps.some(s => 'p:' + s.id === sel));
  /** 문서마다 한 줄을 사람 사이에 그린다. 폭이 바뀌면 다시 그린다. */
  function todoRoutePaint(map, view, sel = '') {
    if (!map || !view) return; map.trView = view; map.trSel = sel;
    if (!map.monOn) { map.monOn = true; if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (map.isConnected) todoRoutePaint(map, map.trView, map.trSel); }).observe(map); }
    const svg = map.querySelector('svg'), w = svg.parentNode.clientWidth, {pos, max, high, gap} = view, seen = new Set(),
      // 결재 중은 한 건에 한 줄, 종결 문서는 같은 길을 한 줄로 합친다. 건수만큼 겹치면 진행 중인 결재선이 여러 개인 것처럼 보인다(v1.287).
      flows = view.flows.filter(f => f.going || (!seen.has(f.path.join()) && seen.add(f.path.join()))), key = [w, high, sel, flows.map(f => f.docId + f.at + f.path.join()).join()].join('|'); if (!w || svg.monKey === key) return; svg.monKey = key;
    svg.setAttribute('width', w); svg.setAttribute('height', high); const n = flows.length, X = p => 60 + (w - 120) * pos[p].x / max, Y = (p, i) => high / 2 - 22 + pos[p].y * gap + (i - (n - 1) / 2) * Math.min(5, 44 / n), out = [];
    [...flows].reverse().forEach((f, r) => { const i = n - 1 - r, ids = [...f.path, 'end'], cut = f.going ? f.at : ids.length; for (let k = 1; k < ids.length; k++) { const a = X(ids[k - 1]), b = X(ids[k]), c = Y(ids[k - 1], i), e = Y(ids[k], i), d = `M${a} ${c}C${(a + b) / 2} ${c} ${(a + b) / 2} ${e} ${b} ${e}`, cls = !f.going ? 'was' : k < cut ? 'ok' : k === cut ? 'cur' : 'next', dim = todoRouteOn(f, sel) ? '' : ' dim'; out.push(`<path class="${cls}${dim}" d="${d}"/>`); if (cls === 'cur' && !dim) out.push(`<path class="lit${f.slow ? ' slow' : ''}" pathLength="1" style="--d:-${(i * 0.61 % 3).toFixed(2)}s" d="${d}"/>`); } });
    svg.innerHTML = out.join('');
  }
  const todoRouteDraw = () => todoRoutePaint($('#trMap'), TDR.view, TDR.sel);
  // 홈의 결재 진행: 이미 읽어 둔 내 상신문서(최근 것)를 쓰고, 결재 중인 문서의 결재선만 10분에 한 번 새로 읽는다.
  const todoRouteHomeList = () => { const l = S.a && S.a.approval && S.a.approval.lists && S.a.approval.lists.submitted; return l && !l.error && Array.isArray(l.docs) ? l : null; };
  const todoRouteHomeDocs = () => { const l = todoRouteHomeList(); return l ? l.docs : []; };
  function todoRouteHomeView() {
    const t = todoRouteOwn(), l = todoRouteHomeList(), docs = l ? l.docs : [], fetched = docs.length;
    const total = docs.filter(d => R.approvalStatus(d).kind === 'going').length;
    const hasMore = !!(l && (l.more === true || (Number.isFinite(l.total) && l.total > fetched)));
    const knownAll = !!(l && (l.more === false || (Number.isFinite(l.total) && l.total <= fetched)));
    const unknownMore = !hasMore && !knownAll;
    // 결재 중이 없어도 최근 종결 문서가 있으면 지나간 길을 그린다.
    if (!total && !hasMore && !docs.some(d => R.flowRecentDone(d, today()))) return null;
    const lines = {...todoRouteLines(), ...(t.home || {})}, going = docs.filter(d => R.approvalStatus(d).kind === 'going').map(d => d.docId);
    // 이번에 읽는 앞 8건 밖의 결재선은 방금 읽은 것만 쓴다(옛 결재자를 지금 차례처럼 보이지 않게).
    const old = new Set(going.slice(8).filter(id => !(Date.now() - lines[id]?.a < 10 * 60000)));
    const merged = Object.fromEntries(Object.entries(lines).filter(([id]) => !old.has(id))), r = todoRouteGraph(docs, merged), drawn = r.flows.filter(f => f.going).length, missing = Math.max(0, total - drawn);
    const loading = !!(total && (t.homeBusy || (!t.homeAt && typeof GW.docLine === 'function')));
    const staleIds = loading ? [] : (t.homeFail || []).filter(id => merged[id] && r.flows.some(f => f.going && f.docId === id));
    const staleAts = staleIds.map(id => merged[id].a).filter(Number.isFinite);
    const stale = staleIds.length, staleAt = staleAts.length ? Math.min(...staleAts) : 0;
    const pending = todoRoutePending(docs, merged), doneLoading = !!(typeof GW.docLine === 'function' && (t.doneBusy || pending.some(d => !t.doneTried[d.docId])));
    // 결재 중이 있는데 그 길을 하나도 못 그렸으면 종결 길만으로 그리지 않는다('나'의 점이 결재 중 0건으로 보인다).
    const info = {donePending: pending.length, doneLoading, total, fetched, hasMore, unknownMore: !!total && unknownMore, missing, loading, stale, staleAt};
    return (total ? drawn : r.flows.length) ? {...todoRoutePlace(r, 44), ...info} : {flows: [], ...info};
  }
  // 홈의 종결 문서 결재선: 저장해 둔 것이 없는 것만 한 번 읽어 적어 둔다. 없으면 이 브라우저에서는 '종결' 수와 통상 시간이 비어 다른 브라우저와 다르게 보인다.
  // 실패한 문서는 10분 뒤에 다시 읽는다. 최근 종결을 먼저 읽는다.
  async function todoRouteHomeDone(done) {
    const t = todoRouteOwn(), owner = currentKey; if (t.doneBusy || typeof GW.docLine !== 'function') return;
    const have = todoRouteLines(), want = todoRouteHomeDocs().filter(d => d.end && R.approvalStatus(d).kind === 'done' && !have[d.docId]?.f && !(Date.now() - t.doneTried[d.docId] < 10 * 60000))
      .sort((a, b) => String(b.end).localeCompare(String(a.end))).slice(0, 30);
    if (!want.length) return; t.doneBusy = true; const got = {}; let bad = 0;
    try { for (const d of want) { if (bad >= 4) break; t.doneTried[d.docId] = Date.now(); try { const r = await GW.docLine(d.docId); got[d.docId] = {f: 1, a: Date.now(), s: r.steps.map(x => [x.name, x.duty, x.role, x.at, x.read ? 1 : 0, x.seq, x.by])}; } catch (e) { bad++; logError('home.route', e.message); } if (currentKey !== owner) return; } }
    finally { if (TDR.owner === owner) t.doneBusy = false; }
    // 연달아 실패해 멈췄으면 남은 것도 이번에는 '확인 못 함'으로 둔다.
    for (const d of want) t.doneTried[d.docId] ||= Date.now();
    t.home = {...(t.home || {}), ...got}; // 저장이 안 돼도 이번 화면에는 남고, 결재 중일 때 읽은 옛 줄을 덮는다
    if (Object.keys(got).length) store.set('docLines', Object.fromEntries(Object.entries({...todoRouteLines(), ...got}).sort((a, b) => (b[1].a || 0) - (a[1].a || 0)).slice(0, 200)));
    done();
  }
  async function todoRouteHomeLoad(done) {
    const t = todoRouteOwn(), owner = currentKey, docs = todoRouteHomeDocs().filter(d => R.approvalStatus(d).kind === 'going').slice(0, 8); if (typeof GW.docLine !== 'function') return;
    const fin = todoRouteHomeDone(done); if (!docs.length) return fin;
    const key = docs.map(d => d.docId + d.approver).join(); if (t.homeBusy || (t.homeKey === key && Date.now() - t.homeAt < 10 * 60000)) return fin; Object.assign(t, {homeBusy: true, homeKey: key, homeAt: Date.now()});
    const got = {}, fail = []; try { for (const d of docs) { try { const r = await GW.docLine(d.docId); got[d.docId] = {a: Date.now(), s: r.steps.map(x => [x.name, x.duty, x.role, x.at, x.read ? 1 : 0, x.seq, x.by])}; } catch (e) { fail.push(d.docId); logError('home.route', e.message); } if (currentKey !== owner) return; } t.home = {...(t.home || {}), ...got}; t.homeFail = fail; } finally { if (TDR.owner === owner) t.homeBusy = false; }
    done();
    return fin;
  }
  HOME_ACTS.trSel = (el, v) => { const t = todoRouteOwn(); t.sel = t.sel === v ? '' : v || ''; const l = $('#tdList'); if (l) { htmlSet(l, todoListHtml()); (l.querySelector(`[data-act="trSel"][data-v="${CSS.escape(t.sel)}"]`) || l.querySelector('[data-act="trSel"]'))?.focus({preventScroll: true}); } };
