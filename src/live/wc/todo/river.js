// GW 비서 · 시간 띠(v1.256): 할 일 일정표와 홈의 '지금 흐름'이 함께 쓰는, 끌어서 넘기고 확대하는 일정.
// 할 일이 날짜 위의 막대이고 이름은 막대 옆에 붙는다. 지금 선은 초마다 움직이고, 진행 중인 막대와 밀린 길·다가오는 길에는 빛이 흐른다.
// 일정표에서는 막대를 끌어 기한을 옮길 수 있다. 놓은 뒤 [바꾸기]를 직접 눌러야 그룹웨어 ToDo에 저장된다. 자리 계산은 route-model.mjs의 riverLay.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const RV = {todo: {pan: 0, own: false, zoom: 'm', done: false, items: []}, home: {pan: 0, own: false, zoom: 'm', items: []}, seen: ''}; // own: 사용자가 직접 넘겼다(아니면 폭이 바뀌어도 오늘을 제자리에 둔다)
  const riverHomeAt = (w, home) => w * (home ? .16 : w < 640 ? .14 : .24);
  const RV_ZOOM = [['w', '2주'], ['m', '한 달'], ['q', '석 달']], RV_ROW = 34, RV_TOP = 38;
  const riverNow = () => { const k = new Date(Date.now() + 9 * 36e5); return (k.getUTCHours() * 60 + k.getUTCMinutes()) / 1440; };
  const riverDay = iso => R.dayNumber(iso) - R.dayNumber(today()), riverIso = n => todoAddDays(today(), n);
  const riverSay = n => `${todoMd(riverIso(n))}(${TODO_WD[new Date(riverIso(n) + 'T00:00:00Z').getUTCDay()]})`;
  /** 할 일 → 띠에 놓을 것. tail: 얼마나 남았는지. */
  function riverItems(list) {
    return list.filter(t => t.due || t.start).map(t => {
      const state = R.tdState(t), left = riverDay(t.due || t.start), when = state === 'done' ? '완료' : left < 0 ? `${-left}일 경과` : left === 0 ? '오늘까지' : left === 1 ? '내일까지' : `${left}일 남음`, tail = [state === 'doing' || (state === 'late' && t.rate > 0) ? t.rate + '%' : '', when].filter(Boolean).join(' · '), name = String(t.biz || t.title).replace(new RegExp('^' + today().slice(0, 4) + '년\\s*'), '');
      const kw = t.kind ? R.riverText(t.kind) * .92 + 6 : 0, nw = R.riverText(name), tw = tail ? R.riverText(tail) * .92 + 6 : 0;
      return {id: t.id, start: t.start, due: t.due, state, rate: Number(t.rate) || 0, kind: t.kind || '', name, title: t.title, tail, move: !t.done && !t.readonly && !!t.due, kw, nw, tw, w: Math.min(330, 12 + nw + kw + tw + 14)};
    });
  }
  function riverHtml(id, items) {
    const st = RV[id]; st.items = items; if (st.ask && !root.querySelector(`.rv[data-rv="${id}"] .rv-ask:not([hidden])`)) st.ask = null; queueMicrotask(riverDraw); const days = items.flatMap(t => [riverDay(t.due || t.start), riverDay(t.start || t.due)]), lo = st.lo = Math.max(-150, Math.min(-28, ...days) - 14), hi = st.hi = Math.min(420, Math.max(56, ...days) + 21);
    const head = Array.from({length: hi - lo}, (_, i) => { const n = lo + i, iso = riverIso(n), w = new Date(iso + 'T00:00:00Z').getUTCDay(); return `<span class="rv-d${w === 0 || w === 6 ? ' off' : ''}${w === 1 ? ' mon' : ''}${n === 0 ? ' now' : ''}" style="--d:${n}"><b>${i === 0 || w === 1 || iso.endsWith('-01') ? Number(iso.slice(5, 7)) + '/' : ''}${Number(iso.slice(8))}</b><small>${TODO_WD[w]}</small></span>`; }).join('');
    const bar = t => `<div class="rv-i st-${t.state}" data-id="${esc(t.id)}"><i class="rv-t"></i><i class="rv-bar${t.move && id === 'todo' ? ' can' : ''}" style="--p:${t.state === 'done' ? 100 : t.rate}%"></i><button type="button" class="rv-l" data-act="tdSel" data-id="${esc(t.id)}" aria-label="${esc(`${t.title}, ${t.tail}`)}">${t.kind ? `<em>${esc(t.kind)}</em>` : ''}<b>${esc(t.name)}</b><small>${esc(t.tail)}</small></button></div>`;
    return `<div class="rv${id === 'home' ? ' mini' : ''}" data-rv="${id}" tabindex="0" role="group" aria-label="할 일 시간표. 왼쪽·오른쪽 화살표로 넘깁니다"><div class="rv-in">${head}<div class="rv-now" aria-hidden="true"><b></b></div>${items.map(bar).join('')}</div><button type="button" class="rv-e l" data-act="rvEdge" data-v="-1" hidden></button><button type="button" class="rv-e r" data-act="rvEdge" data-v="1" hidden></button><div class="rv-ask" role="alertdialog" aria-label="기한 변경" hidden></div></div>`;
  }
  function todoTimelineHtml() {
    if (!TD.list) return '';
    const all = todoBaseFiltered().filter(t => !t.done || R.tdDoneWithin(t, TD.doneSpan)), doneN = all.filter(t => t.done && (t.due || t.start)).length, src = RV.todo.done ? all : all.filter(t => !t.done), items = riverItems(src), noDate = src.filter(t => !t.done && !t.due).length;
    const doneBtn = doneN ? `<button type="button" class="btn sm${RV.todo.done ? ' on' : ''}" data-act="rvDone" aria-pressed="${RV.todo.done}">완료 업무 ${doneN}</button>` : '';
    if (!items.length) return `${doneBtn}<p class="muted">${personalTodoIncomplete() ? '전체 목록을 확인할 수 없습니다.' : '날짜가 있는 할 일이 없습니다.'}</p>`;
    return `<div class="mon-lens">${segBar('배율', 'rvZoom', RV_ZOOM, RV.todo.zoom)}<button type="button" class="btn sm" data-act="rvToday">오늘로</button>${doneBtn}<p>${esc([personalTodoIncomplete() ? '전체 목록을 확인할 수 없습니다' : '', noDate ? `기한 없는 할 일 ${noDate}건은 목록에 있습니다` : ''].filter(Boolean).join(' · '))}</p></div>${riverHtml('todo', items)}`;
  }
  /** 폭·배율·자리에 맞춰 놓는다. 글자와 막대는 그대로 두고 자리만 바꾸므로 확대할 때 이어서 움직인다. */
  function riverDraw() {
    for (const el of root.querySelectorAll('.rv')) {
      const id = el.dataset.rv, st = RV[id], w = el.clientWidth; if (!w) continue; const home = id === 'home', first = !el.rvOn, now = riverNow();
      if (first) { riverListen(el, st); el.classList.add('still'); const key = S.view + '|' + id; if (RV.seen !== key && !(typeof motionOff === 'function' && motionOff()) && !$('#hm.hmx-still')) { el.classList.add('in'); setTimeout(() => el.classList.remove('in'), 1500); } RV.seen = key; }
      const px = st.px = home ? Math.max(34, w / 17) : Math.max(st.zoom === 'w' ? 44 : st.zoom === 'm' ? 20 : 7, w / {w: 16, m: 32, q: 92}[st.zoom]); if (!st.own) st.pan = riverHomeAt(w, home);
      const lay = R.riverLay(st.items, {today: today(), px, now}), at = new Map(lay.items.map(x => [String(x.id), x])), max = home ? 4 : 999, rows = Math.max(home ? 2 : 6, Math.min(max, lay.lanes)); st.lay = lay;
      el.dataset.z = px < 15 ? 's' : px < 34 ? 'm' : 'l'; el.style.setProperty('--px', px); el.style.setProperty('--now', now); el.style.setProperty('--w', w); if (first && st.ask) riverAskBack(el, st); el.style.height = RV_TOP + rows * RV_ROW + 12 + (st.ask ? 64 : 0) + 'px';
      el.querySelectorAll('.rv-i').forEach((b, i) => { const x = at.get(b.dataset.id); b.hidden = !x || x.lane >= max; if (b.hidden) return; b.style.top = RV_TOP + x.lane * RV_ROW + 'px'; for (const [k, v] of [['--d', x.d], ['--n', x.n], ['--e', x.end], ['--a', x.trail ? x.trail[0] : 0], ['--b', x.trail ? x.trail[1] - x.trail[0] : 0], ['--i', Math.min(i, 16)]]) b.style.setProperty(k, v); b.classList.toggle('late', x.late); b.classList.toggle('soon', x.soon); b.classList.toggle('far', !!x.trail && !x.late && !x.soon); });
      riverPan(el, st, st.pan); if (first) { void el.offsetWidth; requestAnimationFrame(() => el.classList.remove('still')); }
    }
    riverTick();
  }
  /** 띠를 pan(오늘 0시가 놓일 자리, px)으로 옮기고, 가려진 할 일이 몇 건인지 양쪽에 적는다. */
  const riverMove = (el, st, pan) => { st.own = true; riverPan(el, st, pan); };
  function riverPan(el, st, pan) {
    const w = el.clientWidth, {px} = st; st.pan = Math.max(w * .6 - st.hi * px, Math.min(w * .4 - st.lo * px, pan)); el.style.setProperty('--pan', st.pan.toFixed(1)); el.querySelector('.rv-in').style.transform = `translateX(${st.pan.toFixed(1)}px)`;
    const max = el.classList.contains('mini') ? 4 : 999, l = st.lay.items, off = {l: l.filter(x => x.lane < max && x.end * px + x.w + st.pan < 24), r: l.filter(x => x.lane >= max || x.d * px + st.pan > w - 30)};
    const byId = new Map(l.map(x => [String(x.id), x])), meta = new Map(st.items.map(x => [String(x.id), x]));
    el.querySelectorAll('.rv-i').forEach(b => {
      if (b.hidden) return;
      const x = byId.get(b.dataset.id), m = meta.get(b.dataset.id); if (!x || !m) return;
      const endX = x.end * px + st.pan, barL = x.d * px + st.pan, rightRem = w - (endX + 8) - 8;
      const kw = m.kw || 0, nw = m.nw || 0, tw = m.tw || 0, needMin = Math.min(nw, 54) + tw + 12, needFull = kw + nw + tw + 12;
      const edge = Math.max(8, x.free + st.pan), anchor = barL - 8 - edge >= needMin ? Math.min(barL - 8, w - 8) : Math.min(endX, w - 8);
      const flip = barL < w - 16 && rightRem < needMin && anchor - edge > rightRem, avail = flip ? anchor - edge : rightRem;
      if (flip) b.style.setProperty('--lx', (anchor - st.pan).toFixed(1));
      b.classList.toggle('flip', flip); b.classList.toggle('no-k', kw > 0 && avail < needFull); b.style.setProperty('--lw', Math.max(40, Math.min(330, Math.floor(avail))));
    });
    for (const k of ['l', 'r']) { const b = el.querySelector('.rv-e.' + k), n = off[k].length; b.hidden = !n; b.textContent = k === 'l' ? `← ${n}` : `${n} →`; b.setAttribute('aria-label', `${k === 'l' ? '이전' : '이후'} 할 일 ${n}건 보기`); }
  }
  /** 초마다: 지금 시각. 분이 바뀌면 지금 선과 밀린 길도 함께 옮긴다. */
  let riverMin = '';
  function riverTick() {
    const l = root.querySelectorAll('.rv-now b'); if (!l.length) return; const k = new Date(Date.now() + 9 * 36e5).toISOString().slice(11, 19); l.forEach(b => { b.textContent = k; });
    if (k.slice(0, 5) !== riverMin) { const again = !!riverMin; riverMin = k.slice(0, 5); if (again) riverDraw(); }
  }
  // 누르고 있는 동안 뒤에서 자료를 읽어 화면을 다시 그리면 끌던 막대가 사라진다. 손을 뗄 때까지(길어도 15초) 미룬다.
  let riverHold = 0, riverLate = false;
  function riverWait() { if (!riverHold || Date.now() - riverHold > 15000) return false; riverLate = true; return true; }
  function riverFree() { setTimeout(() => { riverHold = 0; if (riverLate) { riverLate = false; todoRerender(); } }, 80); }
  function riverListen(el, st) {
    el.rvOn = true; let g = null; const stop = () => { g = null; el.classList.remove('drag'); };
    if (typeof ResizeObserver === 'function') { let w0 = el.clientWidth; new ResizeObserver(() => { if (el.isConnected && Math.abs(el.clientWidth - w0) > 1) { w0 = el.clientWidth; riverDraw(); } }).observe(el); }
    el.addEventListener('pointerdown', e => { riverHold = Date.now(); for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, riverFree, {once: true, capture: true}); if (e.button || e.target.closest('.rv-e,.rv-ask')) return; st.moved = false; const bar = e.target.closest('.rv-bar.can'); g = {x: e.clientX, y: e.clientY, pan: st.pan, t: e.timeStamp, lx: e.clientX, v: 0, id: e.pointerId, item: bar && e.pointerType !== 'touch' ? bar.parentNode : null, n: 0}; });
    el.addEventListener('pointermove', e => {
      if (!g || e.pointerId !== g.id) return; const z = typeof uiZoom === 'function' ? uiZoom() : 1, dx = (e.clientX - g.x) / z; if (!st.moved) { if (Math.abs(dx) < 5) return; st.moved = true; el.setPointerCapture(e.pointerId); el.classList.add('drag'); riverAskEnd(el); }
      const dt = Math.max(1, e.timeStamp - g.t); g.v = .7 * g.v + .3 * (e.clientX - g.lx) / z / dt; g.lx = e.clientX; g.t = e.timeStamp;
      if (g.item) { const n = Math.round(dx / st.px); if (n !== g.n) { g.n = n; g.item.style.setProperty('--m', n); const t = st.items.find(x => x.id === g.item.dataset.id); g.item.querySelector('small').textContent = n ? riverSay(riverDay(t.due) + n) + '로' : t.tail; } } else riverMove(el, st, g.pan + dx);
    });
    el.addEventListener('pointerup', () => { if (!g) return; const {item, n, v} = g; stop(); if (!st.moved) return; setTimeout(() => { st.moved = false; }, 50); /* 놓을 때 따라오는 누름만 막는다 */ if (item) { if (n) riverAsk(el, st, item, n); } else if (Math.abs(v) > .15) riverMove(el, st, st.pan + v * 260); });
    el.addEventListener('pointercancel', () => { if (g && g.item) riverAskEnd(el); stop(); });
    el.addEventListener('click', e => { if (st.moved && !e.target.closest('.rv-ask')) { st.moved = false; e.preventDefault(); e.stopPropagation(); } }, true);
    el.addEventListener('wheel', e => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0; if (!d) return; e.preventDefault(); riverMove(el, st, st.pan - d); }, {passive: false});
    el.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.querySelector('.rv-ask').hidden) { e.stopPropagation(); riverAskEnd(el); el.focus(); return; } if (e.target !== el || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); riverMove(el, st, st.pan + (e.key === 'ArrowLeft' ? 3 : -3) * st.px); });
    const lit = e => { const b = e.target.closest && e.target.closest('.rv-i'); el.querySelectorAll('.rv-i.hot').forEach(x => x.classList.toggle('hot', x === b)); if (b) b.classList.add('hot'); el.classList.toggle('lit', !!b); }, dark = () => { el.classList.remove('lit'); el.querySelectorAll('.rv-i.hot').forEach(x => x.classList.remove('hot')); };
    el.addEventListener('pointerover', lit); el.addEventListener('pointerleave', dark); el.addEventListener('focusout', dark);
    el.addEventListener('focusin', e => { if (!e.target.matches(':focus-visible') || !e.target.matches('.rv-l')) return; lit(e); el.scrollLeft = 0; const x = st.lay.items.find(i => String(i.id) === e.target.dataset.id); if (x && (x.end * st.px + st.pan > el.clientWidth - 160 || x.end * st.px + st.pan < 40)) riverMove(el, st, el.clientWidth * .3 - x.end * st.px); });
    el.addEventListener('scroll', () => { el.scrollLeft = 0; });
  }
  // 막대를 놓은 뒤: 직접 [바꾸기]를 눌러야 저장한다
  function riverAsk(el, st, item, n, back) { const t = st.items.find(x => x.id === item.dataset.id), a = el.querySelector('.rv-ask'); st.ask = {id: t.id, n, due: t.due}; a.innerHTML = `<span><b>${esc(t.name)}</b> 기한을 ${esc(riverSay(riverDay(t.due) + n))}로 변경할까요?</span><button type="button" class="btn sm primary" data-act="rvYes">변경</button><button type="button" class="btn sm" data-act="rvNo">그대로</button>`; a.hidden = false; riverDraw(); if (!back || !root.activeElement) a.querySelector('[data-act="rvNo"]').focus({preventScroll: true}); }
  /** 다시 그린 띠에 떠 있던 물음과 옮긴 막대를 되살린다. 그 사이 기한이 바뀌었으면 묻지 않는다. */
  function riverAskBack(el, st) {
    const {id, n, due} = st.ask, item = [...el.querySelectorAll('.rv-i')].find(b => b.dataset.id === id), t = st.items.find(x => x.id === id); st.ask = null; if (!item || !t || t.due !== due) return;
    item.style.setProperty('--m', n); item.querySelector('small').textContent = riverSay(riverDay(due) + n) + '로'; riverAsk(el, st, item, n, true); if (TD.rvBusy) { const b = el.querySelector('[data-act="rvYes"]'); b.disabled = true; b.textContent = '저장 중…'; }
  }
  function riverAskEnd(el) { const st = RV[el.dataset.rv]; if (!st.ask && !el.querySelector('.rv-i[style*="--m"]')) return; st.ask = null; el.querySelector('.rv-ask').hidden = true; el.querySelectorAll('.rv-i').forEach(b => { if (!b.style.getPropertyValue('--m')) return; b.style.removeProperty('--m'); const t = st.items.find(x => x.id === b.dataset.id); if (t) b.querySelector('small').textContent = t.tail; }); riverDraw(); }
  HOME_ACTS.rvNo = el => { const r = el.closest('.rv'); riverAskEnd(r); r.focus({preventScroll: true}); };
  HOME_ACTS.rvYes = async el => {
    const box = el.closest('.rv'), ask = RV.todo.ask, t = ask && todoFind(ask.id), owner = currentKey; if (!t || t.readonly || t.done || !t.due || TD.rvBusy) { riverAskEnd(box); return; }
    const was = {due: t.due, start: t.start || ''}, due = todoAddDays(t.due, ask.n), start = t.start && t.start !== t.due ? todoAddDays(t.start, ask.n) : due; TD.rvBusy = true; el.disabled = true; el.textContent = '저장 중…'; let r;
    try { r = await todoSave(t.id, {due, start}); } finally { TD.rvBusy = false; } if (currentKey !== owner) return;
    const cur = todoFind(t.id), kept = !!cur && cur.due === due; if (box.isConnected) riverAskEnd(box); RV.todo.ask = null; if (S.view === 'mytodo') todoRefreshList();
    if (!r.ok || !kept) { toast(r.ok ? '저장했지만 바뀐 기한을 확인하지 못했습니다. 할 일을 새로 조회해 확인해 주세요.' : r.text || '기한을 바꾸지 못했습니다.'); return; }
    pushUndo('기한 옮기기'); S.undo.at(-1).after = async () => todoSave(t.id, was); toastUndo(`“${t.title.slice(0, 20)}” 기한을 ${todoMd(due)}로 옮겼습니다.`);
  };
  HOME_ACTS.rvZoom = (el, v) => { const st = RV.todo, box = $('.rv[data-rv="todo"]'); if (!box || !RV_ZOOM.some(z => z[0] === v)) return; const w = box.clientWidth, mid = (w * .3 - st.pan) / st.px; st.zoom = v; el.parentNode.querySelectorAll('button').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); const px = Math.max({w: 44, m: 20, q: 7}[v], w / {w: 16, m: 32, q: 92}[v]); if (st.own) st.pan = w * .3 - mid * px; riverDraw(); };
  HOME_ACTS.rvDone = () => { RV.todo.done = !RV.todo.done; todoRefreshList(); $('[data-act="rvDone"]')?.focus({preventScroll: true}); };
  HOME_ACTS.rvToday = () => { RV.todo.own = false; riverDraw(); };
  HOME_ACTS.rvEdge = (el, v) => { const box = el.closest('.rv'), st = RV[box.dataset.rv], w = box.clientWidth, l = st.lay.items; if (box.classList.contains('mini') && v === '1' && !l.some(x => x.lane < 4 && x.d * st.px + st.pan > w - 30)) { HOME_ACTS.tdView(el, 'timeline'); return; } const x = v === '1' ? l.filter(i => i.d * st.px + st.pan > w - 30).sort((a, b) => a.d - b.d)[0] : l.filter(i => i.end * st.px + i.w + st.pan < 24).sort((a, b) => b.end - a.end)[0]; if (x) riverMove(box, st, w * .3 - x.d * st.px); };

  // ---------- 홈의 지금 흐름: 들어가지 않아도 보이는 다가오는 일과 결재 진행 ----------
  function homeLiveHtml() {
    if (homeOff('live')) return ''; const list = (TD.list || []).filter(t => { const n = t.due || t.start ? riverDay(t.due || t.start) : 999; return !t.done && n >= -60 && n <= 60; }), items = riverItems(list), v = todoRouteHomeView(); RV.homeRoute = v && v.flows.length ? v : null;
    queueMicrotask(() => { todoRoutePaint($('#hmRoute'), RV.homeRoute); todoRouteHomeLoad(homeLiveRefresh); }); if (!items.length && !v) return '';
    const head = (t, act, val, go) => `<h2>${t}<button type="button" class="btn sm ghost" data-act="${act}" data-v="${val}">${go}</button></h2>`;
    const routeTitle = v ? (v.hasMore ? `내 문서 결재 중 · 최근 상신 문서 ${v.fetched}건 중 ${v.total}건` : v.unknownMore ? `내 문서 결재 중 ${v.total}건 · 최근 상신 문서 기준` : `내 문서 결재 중 ${v.total}건`) : '';
    const staleTxt = v && v.stale && !v.loading ? `결재선 ${v.stale}건 미갱신${v.staleAt && typeof todoRouteHm === 'function' ? ` (${todoRouteHm(v.staleAt)} 기준)` : ''}` : '';
    const older = v && !v.total && v.hasMore ? `최근 상신 ${v.fetched}건 중 결재 중 없음 (이전 문서 제외)` : '';
    const trace = v && !v.total && v.flows.length ? '점선은 최근 7일 종결 문서의 결재 경로' : '';
    const routeNote = v ? [older, trace, v.missing ? (v.loading ? '결재선 조회 중' : `그림에 없는 문서 ${v.missing}건`) : '', staleTxt].filter(Boolean).join(' · ') : '';
    // 그림이 없을 때의 한 줄
    const routeWait = v ? (v.total ? (v.loading ? '결재선 조회 중' : '결재선 조회 실패') : v.doneLoading ? '결재선 조회 중' : v.donePending ? `종결 ${v.donePending}건 결재선 미확인` : older || '결재 중 문서 없음') : '';
    const routeBody = v ? (v.flows.length ? `${todoRouteMap(v, {id: 'hmRoute', act: 'hmRoute'})}${routeNote ? `<p class="muted">${esc(routeNote)}</p>` : ''}` : `<p class="muted" role="status">${esc(routeWait)}</p>`) : '';
    return `<section class="hm-live${items.length && v ? ' two' : ''}" aria-label="업무 현황">${items.length ? `<div>${head('예정 일정', 'tdView', 'timeline', '일정표')}${riverHtml('home', items)}</div>` : ''}${v ? `<div>${head(routeTitle, 'hmRoute', '', '결재 진행')}${routeBody}</div>` : ''}</section>`;
  }
  function homeLiveRefresh() { const el = S.view === 'home' && $('#hmLive'); if (el && !riverWait()) homeReplaceHtml(el, homeLiveHtml()); }
  HOME_ACTS.hmRoute = (el, v) => { todoRouteOwn().sel = v || ''; HOME_ACTS.tdView(el, 'route'); };
