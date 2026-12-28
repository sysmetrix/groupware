// GW 비서 · 할 일 이어보기: 할 일마다 연결해 둔 문서·메일을 지나온 순서로 잇고, 오른쪽 끝에 지금 할 것을 둔다.
// 잇는 근거는 사용자가 할 일에 연결한 것뿐이다. 계산은 route-model.mjs 의 flowCases, 문서 날짜는 결재 진행(todo-route.js)이 읽는 내 상신문서를 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const todoChainMd = d => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');
  function todoChainNow(x) {
    if (x.src !== 'todo') return [`${x.who || '나'}${/담당|보류|불가/.test(x.who) ? '' : ' 차례'}`, x.what.replace(/^(?:내가 (?:올린|접수한)|상신|접수) 문서 /, '')];
    return [x.left === null ? '기한 없음' : x.left < 0 ? `${-x.left}일 경과` : x.left === 0 ? '오늘까지' : `${x.left}일 남음`, [x.kind, x.due ? todoChainMd(x.due) + '까지' : ''].filter(Boolean).join(' · ')];
  }
  /** 그 줄의 할 일에 넣은 관계자. */
  const todoChainWho = c => { const x = c.nows.find(n => n.src === 'todo'), id = x ? x.open.v : (c.keys.find(k => k.startsWith('todo:')) || '').slice(5), t = id && todoFind(id); return t ? {id, ro: !!t.readonly, l: R.tdPeople(t.meta)} : {id: '', ro: true, l: []}; };
  function todoChainRow(c, i) {
    const show = c.nodes.slice(-4), hid = c.nodes.length - show.length, n = c.nows.find(x => x.src === 'todo') || c.nows[0], open = x => (x.url ? `data-act="chatOpenUrl" data-v="${esc(x.url)}"` : x.open ? `data-act="${esc(x.open.act)}" data-v="${esc(x.open.v)}"` : 'disabled');
    const dot = x => `<button type="button" class="mf-n" ${open(x)} data-tip="${esc([x.title, x.no].filter(Boolean).join(' · '))}" aria-label="${esc(`${x.kind} ${x.title} ${x.date}`)}"><b class="vh ch-li-t">${esc(x.title)}</b><span>${esc(x.kind)}</span><small>${esc(todoChainMd(x.date))}</small></button>`;
    const w = todoChainWho(c), cur = w.l.findIndex(p => !p.at), line = cls => `<i class="mf-w${cls}" style="--d:-${(i * 0.73 % 3).toFixed(2)}s"></i>`;
    const ppl = w.l.map((p, k) => { const st = p.at ? 'ok' : k === cur ? 'cur' : 'next', who = `${p.name}${p.duty ? ' ' + p.duty : ''}`; return `${k || show.length ? line(st === 'cur' && n ? ' go' : st === 'next' ? ' next' : '') : ''}<button type="button" class="mf-n ${st}" data-act="tdPpQuick" data-id="${esc(w.id)}" data-i="${k}" aria-pressed="${!!p.at}" ${w.ro ? 'disabled' : ''} data-tip="${esc(p.at ? '누르면 확인 표시를 풉니다' : '누르면 확인한 것으로 표시합니다')}" aria-label="${esc(`${who} ${p.at ? '확인함' : '아직 확인 전'}`)}"><span>${esc(who)}</span><small>${esc(p.at ? todoPpAt(p.at) + ' 확인' : st === 'cur' ? '차례' : '')}</small></button>`; }).join('') + (n && (show.length || w.l.length) ? line(cur >= 0 ? ' next' : ' go') : '');
    const chain = (hid ? `<span class="mf-hid">앞 ${hid}건</span><i class="mf-w"></i>` : '') + show.map((x, k) => (k ? '<i class="mf-w"></i>' : '') + dot(x)).join('') + ppl;
    const [big, sub] = n ? todoChainNow(n) : ['완료', ''], also = cur >= 0 && n ? ['차례', `${w.l[cur].name} 확인`] : c.nows.filter(x => x !== n).map(todoChainNow)[0];
    return `<li class="mf-r ${c.state}${c.late ? ' late' : ''}"><div class="mf-t"><b>${esc(c.name)}</b></div><div class="mf-c">${chain}</div>${n ? `<button type="button" class="mf-now" ${n.src === 'todo' ? `data-act="tdSel" data-id="${esc(n.open.v)}"` : open(n)}><b>${esc(big)}</b><small>${esc(sub)}</small>${also ? `<small>${esc(also[1])} ${esc(also[0])}</small>` : ''}</button>` : `<span class="mf-now"><b>${esc(big)}</b></span>`}</li>`;
  }
  function todoChainHtml() {
    queueMicrotask(() => todoRouteEnsure(false));
    const docs = todoRouteOwn().docs || [], me = String((S.raw && S.raw.principal && S.raw.principal.empSeq) || ''), ids = new Set(todoBaseFiltered().map(t => 'todo:' + t.id));
    const link = l => { const i = R.tdLinkInfo(l, todoLinkFull(l)), id = l.t === 'mail' ? (/^mail:/.test(String(l.k || '')) ? String(l.k) : `mail:${l.mb || 'INBOX'}:${l.uid || ''}`) : (/^(?:u|sub):(\d+)$/.exec(String(l.k || '')) || [])[1], tag = String(l.ti || '').match(/^\[([^\]]{2,8})\]/); return id ? {t: l.t, id, kind: l.t === 'mail' ? '받은 메일' : tag ? tag[1] : '', no: i.no, title: i.title, url: l.u || ''} : null; };
    const todos = (TD.list || []).map(t => ({id: t.id, title: t.title, biz: t.biz, kind: t.kind, due: t.due, done: !!t.done, links: [...((t.meta && t.meta.ln) || []), ...todoMemoLinkList(t.memo).map(R.tdMemoToLn)].filter(Boolean).map(link).filter(Boolean)}));
    const items = R.monItems({today: today(), me: (S.raw && S.raw.principal && S.raw.principal.name) || '', actions: ((S.a && S.a.actions) || []).filter(a => a.type === 'doc' && a.scope !== 'ref'), going: R.stalledSubmitted(docs, new Date(), {days: 0, receipts: true}), submitted: docs, todos: (TD.list || []).map(t => (t.done || t.mine || !t.owner || !me || t.owner === me ? t : {...t, away: t.ownerName || '다른 담당자'}))});
    const all = R.flowCases({items, todos, docs, today: today()}).filter(c => c.keys.some(k => ids.has(k)) && c.keys.some(k => k.startsWith('todo:')));
    const tied = c => c.nodes.length > 0 || todoChainWho(c).l.length > 0, live = all.filter(c => c.state !== 'done'), part = (t, l, note = '') => (l.length ? `<section class="mf-s"><h2>${esc(t)} <span class="muted">${l.length}</span>${note ? `<span class="muted">${esc(note)}</span>` : ''}</h2><ul class="mf-l">${l.map(todoChainRow).join('')}</ul></section>` : '');
    return `<div class="mf">${part('이어진 할 일', live.filter(tied)) || '<p class="muted">문서나 관계자를 넣은 할 일이 없습니다. 할 일을 열어 넣으면 여기에 순서대로 이어집니다.</p>'}${part('아직 이어진 것이 없는 할 일', live.filter(c => !tied(c)), '할 일을 열어 문서나 관계자를 넣으면 위로 올라갑니다')}${part('최근 7일에 완료한 할 일', all.filter(c => c.state === 'done' && tied(c)))}</div>`;
  }
