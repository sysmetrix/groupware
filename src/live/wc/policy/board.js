// GW 비서 · 정책 동향의 '자료 현황판'과 '전체 모아보기' (v1.121, 2026-12-11 사용자 지적 '클릭해서 찾아가 보기가 더 어려워졌다, 정렬되고 한눈에 파악되게 재구조화')
// 현황판: 자료 종류를 중요한 순서로 한 표에 늘어놓고, 줄마다 건수·가장 최근·한 줄 요약을 보인다. 줄을 누르면 그 자리에서 최근 3건을 펼쳐 바로 열거나 근거에 담고, [전체]로 자료 목록에 간다(화면 이동 없이 훑는다).
// 전체 모아보기: 여러 종류를 한 목록으로 합쳐 최신순·오래된순·이름순으로 보고 낱말로 거른다(종류를 먼저 고르지 않아도 된다).
// 계산은 R.policyBoard·R.policyAllFeed(policy-model.mjs). 받지 못한 종류는 0건이 아니라 상태('연결 필요'·'받는 중'·'조회 못 함')로 보인다. 받은 글자는 esc() 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_SRC = {bill: '열린국회정보', notice: '열린국회정보', mnotice: '국민참여입법센터', council: '부천시의회', grant: '보조금통합포털', city: '부천시 누리집 고시·공고', petition: '열린국회정보', report: '국회입법조사처', law: '법제처', ordin: '법제처', rule: '법제처', expc: '법제처', gov: '정책브리핑', benefit: '정부24·복지로', ythp: '온통청년', facility: '성평등가족부', cert: '성평등가족부'};
  // 근거에 담을 때의 종류 이름. 현황판의 줄 이름('입법예고(의견 제출 중)', '현행 법령')은 길거나 달라서 그대로 쓰면 보고서에서 다른 자리로 간다.
  const POL_KIND = {bill: '법률안', notice: '국회 입법예고', mnotice: '부처 입법예고', council: '부천시의회', grant: '공모사업', city: '부천시 공고', petition: '청원', report: '연구보고서', law: '법령', ordin: '자치법규', rule: '행정규칙', expc: '법령해석', gov: '정부 발표', benefit: '지원 서비스', facility: '청소년수련시설', cert: '인증프로그램'};
  // 현황판과 모아보기가 쓰는 입력: 주제 하나의 받아 둔 목록들(부천시 기준). 키가 없거나 못 받은 종류는 miss 에 이유를 적는다.
  function polBoardInput(c) {
    const p = c.p, k = polCk(c.topic), noAsm = !c.keys.assembly && !c.demo, miss = {}, why = (id, needKey, key) => { miss[id] = needKey ? '연결 필요' : p.err[key] ? (/확장.*최신/.test(p.err[key]) ? '확장 확인 필요' : '조회 못 함') : p.busy ? '받는 중' : '아직 받지 않음'; };
    const feed = (id, needAsm) => { const r = c.rows(id); if (!r) why(id, needAsm ? noAsm : c.noKey, id + ':' + k); return r; };
    const fc = c.youth ? p.cache.facility : null, ce = c.youth ? p.cache.cert : null, f = fc && fc.rows ? c.fview : null, cr = ce && ce.bucheon ? ce.bucheon : null; // v1.144: 청소년 자료는 청소년 주제에서만(이전에 받아 둔 저장본이 다른 주제의 '전체 최신'에 섞이지 않게)
    if (c.youth) { if (!f) why('facility', c.noKey, 'facility'); if (!cr) why('cert', c.noKey, 'cert'); }
    const law = c.law && c.law.rows ? c.law.rows : null, ordin = p.cache['ordin:bucheon:' + k], ord = ordin && ordin.rows ? ordin.rows : null;
    if (!law) why('law', c.noKey, 'law:' + k); if (!ord) why('ordin', c.noKey, 'ordin:bucheon:' + k);
    if (!c.bill) why('bill', false, 'bill:' + k);
    const [mnotice, council, grant, city] = [['mnotice', 'mnotice:' + k], ['council', 'council'], ['grant', 'grantall'], ['city', 'cityall']].map(([id, key]) => c.rows(id) || (why(id, false, key), null));
    const gv = c.rows('gov'); if (!gv) why('gov', c.noKey, 'govall');
    return {mnotice, council, grant, city, t8: c.t8, youth: c.youth, bills: c.bill || null, law, ordin: ord, rule: feed('rule', false), expc: feed('expc', false), notice: feed('notice', true), petition: feed('petition', true), report: feed('report', true), gov: gv, govCapped: !!c.govCapped, benefit: feed('benefit', false), facility: f, cert: cr, statN: p.cache.statidx && p.cache.statidx.list ? p.cache.statidx.list.length : null, miss};
  }
  // 현황판 한 줄 미리보기(최근 3건): 링크·근거 담기 단추가 있는 한 줄 모양.
  const polPre = (tab, label, x) => `<li class="pol-li">${x.url ? `<a class="pol-row" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">` : '<div class="pol-row">'}<span class="pol-d">${esc(x.when)}</span><span class="pol-t">${esc(x.name)}</span>${x.sub ? `<span class="pol-sub">${esc(x.sub)}</span>` : ''}${x.url ? ic('ext') + '</a>' : '</div>'}${typeof polPin === 'function' && !/^\[재단\]/.test(x.name) ? polPin(POL_KIND[tab] || label, POL_SRC[tab] || '', x.name, x.date || '', x.url, polRcv(x.sub)) : ''}</li>`;
  // v1.279 종류마다 '정말 받았는지'를 건수와 따로 말한다. 인증키가 있는 것과 자료를 받은 것은 다르다.
  function polSrcStates(c, input) {
    const p = c.p, k = polCk(c.topic), key = id => ({ordin: 'ordin:bucheon:' + k, council: 'council', city: 'cityall', facility: 'facility', cert: 'cert'})[id] || id + ':' + k, hour = {facility: 48, council: 48}, out = {};
    const got = id => (['gov', 'grant'].includes(id) && typeof polFeedCache === 'function' ? polFeedCache(id, c.topic) : p.cache[key(id)]) || null, err = id => (id === 'gov' && typeof polGovErr === 'function' ? polGovErr(c.topic) : id === 'grant' ? p.err.grantall : p.err[key(id)]);
    for (const r of R.policyBoard(input).flatMap(g => g.rows)) if (r.id !== 'stat' && r.id !== 'survey') { const x = got(r.id) || {}; out[r.id] = {...R.policySrcState(input[r.id === 'bill' ? 'bills' : r.id] ? x : null, err(r.id), input.miss[r.id], Date.now(), (hour[r.id] || 26) * 3600_000), at: x.at || 0}; }
    return out;
  }
  function polSrcSummary(c) {
    const by = {};
    for (const x of Object.values(polSrcStates(c, polBoardInput(c)))) by[x.label] = (by[x.label] || 0) + 1;
    return Object.entries(by).map(([n, k]) => n + ' ' + k).join(' · ');
  }
  const polSrcCell = s => (s ? `<span class="pol-st ${esc(s.k)}">${esc(s.label)}</span>${s.at ? ` <span class="muted pol-st-at">${esc(polAt(s.at))}</span>` : ''}${s.why ? `<span class="muted pol-st-why">${esc(s.why)}</span>` : ''}` : '<span class="muted">열 때 조회</span>');
  function polBoardHtml(c) {
    const p = c.p, input = polBoardInput(c), groups = R.policyBoard(input), sts = polSrcStates(c, input), open = p.bopen || (p.bopen = new Set(['notice']));
    const body = groups.map(g => `<tbody><tr class="pol-bg"><th colspan="6" scope="colgroup">${esc(g.label)}</th></tr>${g.rows.map(r => {
      const has = r.n !== null && r.top && r.top.length, on = has && open.has(r.id), go = `<button type="button" class="btn sm ghost" data-act="${r.id === 'ordin' ? 'polOrdinCity' : r.id === 'grant' ? 'polGrant' : 'polNarrGo'}" data-v="${r.id === 'grant' ? 'all' : 'library|' + esc(r.id)}">${r.id === 'stat' || r.id === 'survey' ? '열기' : '전체'}</button>`;
      const name = has ? `<button type="button" class="pol-bn" data-act="polBoardOpen" data-v="${esc(r.id)}" aria-expanded="${on}"><span class="pol-bc" aria-hidden="true">${on ? '▾' : '▸'}</span>${esc(r.label)}</button>` : `<span class="pol-bn pol-bn0">${esc(r.label)}</span>`;
      const main = `<tr class="pol-br ${esc(r.tone)} ${on ? 'on' : ''}"><th scope="row">${name}</th><td class="pol-bnum">${r.n === null ? `<span class="muted">${esc(r.state)}</span>` : `<b>${esc(polNum(r.n))}</b>`}</td><td class="pol-bd">${r.latest ? esc(R.policyDateText(r.latest)) : '–'}</td><td class="pol-bg2">${esc(r.gist || (r.n === null ? '' : '–'))}</td><td class="pol-bst">${polSrcCell(sts[r.id])}</td><td class="pol-bact">${go}</td></tr>`;
      return main + (on ? `<tr class="pol-bpre"><td colspan="6"><ul class="pol-list">${r.top.map(x => polPre(r.id, r.label, x)).join('')}</ul></td></tr>` : '');
    }).join('')}</tbody>`).join('');
    return `<div class="pol-tbl-w pol-boardw"><table class="pol-tbl pol-board" aria-label="자료 현황판"><thead><tr><th scope="col">자료</th><th scope="col">건수</th><th scope="col">가장 최근</th><th scope="col">한눈에</th><th scope="col">수집 상태</th><th scope="col"><span class="sr">바로가기</span></th></tr></thead>${body}</table></div><p class="muted pol-note">바로가기만 두는 자료: ${esc(R.POLICY_SRC_OUT.link.join(', '))}. 아직 연결하지 않은 자료: ${esc(R.POLICY_SRC_OUT.none.join(', '))}.</p>`;
  }
  // ---- 전체 모아보기('전체' 탭) ----
  function polAllView() {
    const p = policyState(), c = polCtx(), all = R.policyAllFeed(polBoardInput(c)), q = polQNorm(p.q);
    const rows = polSortRows(all.filter(x => !q || polQNorm([x.name, x.sub, x.label].join(' ')).includes(q)), 'all');
    if (!all.length) return `<div class="empty pol-empty"><b>${p.busy ? '자료를 받는 중입니다' : '아직 받은 자료가 없습니다'}</b>${p.busy ? '' : '데이터 연결 상태를 확인하거나 새로 받아 보세요.'}</div>`;
    if (!rows.length) return polNoMatch();
    const shown = rows.slice(0, p.more), due = x => x.due || ''; // 입법예고만 마감일이 있다. 국회 것은 자료 날짜가 비어 온다
    const li = shown.map(x => `<li class="pol-li">${x.url ? `<a class="pol-row" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">` : '<div class="pol-row">'}<span class="pol-d">${esc(x.date ? R.policyDateText(x.date) : R.policyDdayText(R.policyDday(due(x), c.t8)))}</span><span class="pol-t"><span class="bdg info">${esc(x.label)}</span> ${esc(x.name)}</span>${x.sub ? `<span class="pol-sub">${esc(x.sub)}</span>` : ''}${x.url ? ic('ext') + '</a>' : '</div>'}${typeof polPin === 'function' ? polPin(x.label, POL_SRC[x.tab] || '', x.name, due(x) || x.date, x.url, polRcv(x.sub)) : ''}</li>`).join('');
    return `<p class="muted pol-note">받아 둔 ${esc(polNum(all.length))}건을 한 목록으로 모았습니다${polFiltered('all') ? ` · ${esc(polNum(rows.length))}건 표시` : ''}. 종류를 고르지 않고 낱말로 바로 찾을 수 있고, 위 종류 탭을 누르면 그 종류만 봅니다.</p><ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}건 남음)</button></div>` : ''}`;
  }
  HOME_ACTS.polBoardOpen = (el, v) => { const p = policyState(); if (!p.bopen) p.bopen = new Set(['notice']); if (p.bopen.has(v)) p.bopen.delete(v); else p.bopen.add(v); renderMain(); };
  const polJumpTo = id => { const e = root.getElementById(String(id || '')); if (e) { e.scrollIntoView({block: 'start', behavior: 'smooth'}); const h = e.querySelector('h3'); if (h) h.focus({preventScroll: true}); } };
  HOME_ACTS.polSort = (el, v) => { const p = policyState(); p.sort = ['new', 'old', 'name'].includes(v) ? v : 'new'; p.more = 20; renderMain(); };
