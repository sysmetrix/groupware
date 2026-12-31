// GW 비서 · 게시판(공지 말고 자료실·회의록·부서게시판까지)과 기록물철별 문서 (v1.234)
// 읽기만 한다. 글과 문서는 그룹웨어 원래 화면을 처리 창에 연다. 안 읽은 글은 열기 전에 읽음 기록을 알린다(openUrl).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const wbLive = () => currentKey === getUserKey();
  // 서버 건수(null = 모름)와 받은 줄을 견줘 더 불러올 것이 있는지
  const wbMore = (total, got, last) => last > 0 && (total == null || got < total);
  const wbErr = e => String((e && e.message) || e || '조회 실패').slice(0, 160);

  // ----- 게시판 -----
  const BBS = {owner: '', list: null, busy: false, err: '', at: 0, no: '', posts: null, pBusy: false, pErr: '', page: 0, total: 0, unread: false, seq: 0, pseq: 0};
  function bbsEnsure() { if (!wbLive() || BBS.busy) return; if (BBS.owner !== currentKey || (!BBS.list && !BBS.err) || (!BBS.err && Date.now() - BBS.at > 600000)) bbsLoad(); }
  async function bbsLoad() {
    if (!wbLive()) return;
    const owner = currentKey, seq = ++BBS.seq, keep = BBS.owner === owner ? BBS.no : '';
    BBS.pseq++;
    Object.assign(BBS, {owner, list: null, busy: true, err: '', at: Date.now(), no: keep, posts: null, pBusy: false, pErr: '', page: 0, total: 0});
    if (S.view === 'bbs') renderMain();
    const ok = () => seq === BBS.seq && owner === currentKey && wbLive();
    try { const list = await GW.boardList(); if (ok()) BBS.list = list; } catch (e) { if (ok()) BBS.err = wbErr(e); }
    if (seq !== BBS.seq) return;
    BBS.busy = false;
    if (BBS.list && BBS.list.length) {
      const dept = typeof myDept === 'function' ? myDept() : '';
      const first = BBS.list.find(b => b.no === BBS.no) || BBS.list.find(b => dept && b.name === dept) || BBS.list.find(b => b.total) || BBS.list[0];
      bbsPick(first.no); return;
    }
    if (S.view === 'bbs') renderMain();
  }
  // 대화 카드에서 게시판 하나를 바로 연다. 목록을 아직 읽지 않았으면 읽은 뒤 그 게시판을 고른다(bbsLoad의 keep).
  function bbsOpen(no) {
    if (!wbLive()) return false;
    if (S.view !== 'bbs' && go('bbs') === false) return false; // 옮기지 못했으면 보던 게시판을 그대로 둔다
    BBS.unread = false;
    if (BBS.owner === currentKey && BBS.list && !BBS.busy) { bbsPick(no); return; }
    if (!(BBS.busy && BBS.owner === currentKey)) Object.assign(BBS, {owner: currentKey, list: null, busy: false, err: ''});
    BBS.no = String(no); bbsEnsure();
  }
  function bbsPick(no) { Object.assign(BBS, {no: String(no), posts: null, pErr: '', page: 0, total: 0}); bbsPosts(); }
  async function bbsPosts() {
    if (!wbLive() || !BBS.no) return;
    const owner = currentKey, seq = ++BBS.pseq, no = BBS.no, page = BBS.page + 1;
    BBS.pBusy = true; BBS.pErr = '';
    if (S.view === 'bbs') renderMain();
    const ok = () => seq === BBS.pseq && owner === currentKey && wbLive();
    try {
      const r = await GW.boardPosts({no, page});
      if (ok()) { const had = new Set((BBS.posts || []).map(p => p.id)); BBS.posts = [...(BBS.posts || []), ...r.posts.filter(p => !had.has(p.id))]; BBS.page = page; BBS.total = r.total; BBS.more = wbMore(r.total, BBS.posts.length, r.posts.length); }
    } catch (e) { if (ok()) BBS.pErr = wbErr(e); }
    if (seq !== BBS.pseq) return;
    BBS.pBusy = false;
    if (S.view === 'bbs') renderMain();
  }
  function bbsPostRow(p) {
    const day = String(p.date || '').slice(0, 10);
    return `<div class="row lean bbs-row" role="listitem" tabindex="0" data-act="openUrl" data-url="${esc(p.url)}" data-title="${esc(p.title)}" data-what="게시글" data-unread="${p.read ? '' : '1'}"><div class="mn"><span class="t">${p.read ? '' : '<span class="unseen">미확인</span>'}${esc(p.title || '(제목 없음)')}</span><span class="what">${esc([p.writer, p.dept].filter(Boolean).join(' · '))}</span></div>${p.files ? `<span class="bdg tag">${ic('clip')}${esc(p.files)}</span>` : ''}<span class="w">${esc(day ? day.slice(2).replace(/-/g, '.') : '날짜 확인 불가')}</span></div>`;
  }
  // 지금 고른 게시판의 원래 화면. 메뉴 번호를 모르면 게시판 첫 화면을 연다.
  const bbsRoute = () => { const b = (BBS.list || []).find(x => x.no === BBS.no) || (BBS.list || [])[0]; return b && /^\w{4,40}$/.test(b.menu || '') ? `#/UF/UFA/UFA0000?specialLnb=Y&moduleCode=UF&menuCode=${b.menu}&pageCode=UFA3000` : GW.routes.board || GW.routes.notice; };
  function vBbs() {
    const tools = `<button class="btn sm" data-act="rcOpen" title="신청 명단에서 선정·대기를 정하고 안내 메일을 채웁니다">${ic('mail')}모집 선정 안내</button><button class="btn sm" data-act="bbsReload" ${BBS.busy ? 'disabled' : ''}>${ic('refresh')}다시 조회</button>`;
    if (!wbLive()) return pgh('결재·메일') + '<div class="box warn">계정이 변경되었습니다. 새로고침 후 확인하세요.</div>';
    if (typeof GW.boardList !== 'function') return pgh('결재·메일') + '<div class="box warn">이 화면의 그룹웨어 연결에 게시판 조회가 없습니다. 그룹웨어를 새로고침한 뒤 다시 열어 주세요.</div>';
    const mine = BBS.owner === currentKey;
    if (mine && BBS.err) return pgh('결재·메일', '게시판', tools) + `<div class="box errb" role="alert">게시판 목록을 조회하지 못했습니다: ${esc(BBS.err)}</div>`;
    if (!mine || !BBS.list) return pgh('결재·메일', '게시판', tools) + '<p class="muted" role="status"><span class="spin"></span> 게시판 목록을 조회 중입니다…</p>';
    if (!BBS.list.length) return pgh('결재·메일', '게시판', tools) + '<div class="list"><div class="empty"><b>볼 수 있는 게시판이 없습니다</b></div></div>';
    const groups = new Map(); for (const b of BBS.list) groups.set(b.group || '전체', [...(groups.get(b.group || '전체') || []), b]);
    const cur = BBS.list.find(b => b.no === BBS.no) || BBS.list[0], posts = BBS.posts || [], rows = BBS.unread ? posts.filter(p => !p.read) : posts;
    const nav = [...groups].map(([g, l]) => `<div class="bbs-g"><div class="bbs-gt">${esc(g)}</div>${l.map(b => `<button type="button" class="bbs-b${b.no === cur.no ? ' on' : ''}" aria-pressed="${b.no === cur.no}" data-act="bbsPick" data-v="${esc(b.no)}"><span>${esc(b.name)}</span><span class="c">${b.unread == null ? '확인 불가' : b.unread ? `미확인 ${esc(b.unread)}` : ''}</span></button>`).join('')}</div>`).join('');
    const lack = !!BBS.posts && !BBS.pBusy && !BBS.pErr && !BBS.more && (BBS.total == null ? !posts.length : posts.length < BBS.total);
    const more = lack && posts.length ? `<p class="muted" role="status">전체 ${esc(BBS.total)}건 중 ${posts.length}건만 확인했습니다. 나머지는 그룹웨어 게시판에서 확인하세요.</p>` : BBS.posts && BBS.more ? `<div class="acts ap-end"><button class="btn sm" data-act="bbsMore" ${BBS.pBusy ? 'disabled' : ''}>${BBS.pBusy ? '<span class="spin"></span> 불러오는 중' : `더 불러오기 (${posts.length}/${BBS.total == null ? '전체 확인 불가' : esc(BBS.total)})`}</button></div>` : '';
    const body = !BBS.posts && BBS.pBusy ? '<p class="muted" role="status"><span class="spin"></span> 글을 읽는 중입니다…</p>'
      : `${BBS.pErr ? `<div class="box errb" role="alert">글 목록을 조회하지 못했습니다: ${esc(BBS.pErr)} <button class="btn sm" data-act="bbsMore">다시 시도</button></div>` : ''}${rows.length ? `<div class="list" role="list">${rows.map(bbsPostRow).join('')}</div>` : BBS.pErr ? '' : `<div class="list"><div class="empty"><b>${BBS.unread && posts.length ? `불러온 ${posts.length}건 중에는 미확인 게시글이 없습니다` : lack ? '글을 확인하지 못했습니다' : '글이 없습니다'}</b></div></div>`}${more}`;
    return `${pgh('결재·메일', '게시판', tools)}<div class="bbs"><div class="bbs-nav" role="navigation" aria-label="게시판 고르기">${nav}</div><section class="bbs-main" aria-label="${esc(cur.name)}"><div class="bar"><h2 class="u-m-0">${esc(cur.name)} <span class="muted u-fs-12px">${cur.total == null ? '전체 건수 확인 불가' : `전체 ${esc(cur.total)}건`}</span></h2>${segBar('게시글 필터', 'bbsUnread', [['all', '전체'], ['unread', '미확인']], BBS.unread ? 'unread' : 'all')}</div>${typeof natLine === 'function' ? natLine('bbs') : ''}${body}</section></div>`;
  }

  // ----- 기록물철별 문서 (결재문서 찾기 화면 안) -----
  const BND = {scope: 'dept', owner: '', tree: null, busy: false, err: '', year: '', key: '', docs: [], loaded: false, total: 0, page: 0, dBusy: false, dErr: '', seq: 0, dseq: 0};
  function bndEnsure() { if (S.view === 'docs' && dfState().mode === 'binder' && wbLive() && (BND.owner !== currentKey || (!BND.busy && !BND.tree && !BND.err))) bndLoad(); }
  async function bndLoad() {
    if (!wbLive()) return;
    const owner = currentKey, scope = BND.scope || 'dept', seq = ++BND.seq;
    BND.dseq++;
    Object.assign(BND, {owner, scope, tree: null, busy: true, err: '', year: '', key: '', docs: [], loaded: false, total: 0, page: 0, more: false, dBusy: false, dErr: ''});
    if (S.view === 'docs') renderMain();
    const ok = () => seq === BND.seq && owner === currentKey && scope === BND.scope && wbLive();
    try { const t = await GW.binderTree({scope: BND.scope || 'dept'}); if (ok()) { BND.tree = t; const ys = [...new Set(t.map(b => b.year))].sort().reverse(), now = today().slice(0, 4); BND.year = ys.includes(now) ? now : ys[0] || ''; } } catch (e) { if (ok()) BND.err = wbErr(e); }
    if (seq !== BND.seq) return;
    BND.busy = false;
    if (S.view === 'docs') renderMain();
    bndWant();
  }
  // 범위는 문서 목록 거르기다. 명시적으로 바꿀 때만 이전 철과 대화의 예약 선택을 버린다.
  function bndScope(scope) {
    if (!wbLive() || !['dept', 'share'].includes(scope) || scope === (BND.scope || 'dept')) return;
    BND.scope = scope; BND.want = '';
    return bndLoad();
  }
  function bndPick(key) { BND.dseq++; Object.assign(BND, {key: String(key || ''), docs: [], loaded: false, total: 0, page: 0, dBusy: false, dErr: ''}); if (BND.key) bndDocs(); else renderMain(); }
  // 대화에서 기록물철 화면(key가 있으면 그 철)을 연다. 목록을 읽는 중이면 다 읽은 뒤 고른다.
  function bndOpen(key) {
    if (!wbLive()) return false;
    const st = dfState(), old = st.mode; st.mode = 'binder'; BND.want = String(key || ''); if (!BND.tree) BND.err = ''; // 앞서 실패했으면 다시 읽는다
    if (S.view === 'docs') renderMain(); else if (go('docs') === false) { st.mode = old; BND.want = ''; return false; }
    if (BND.scope === 'share') { BND.scope = 'dept'; bndLoad(); return; }
    bndWant();
  }
  function bndWant() {
    if (!wbLive() || !BND.want || BND.owner !== currentKey || !BND.tree) return;
    const b = BND.tree.find(x => x.key === BND.want); BND.want = '';
    if (!b) { toast('그 기록물철을 목록에서 찾지 못했습니다.'); return; }
    BND.year = b.year; bndPick(b.key);
  }
  function bndYear(y) { BND.year = y; bndPick(''); $('#dfBndYear')?.focus(); }
  async function bndDocs() {
    if (!wbLive() || !BND.key) return;
    const owner = currentKey, scope = BND.scope || 'dept', seq = ++BND.dseq, key = BND.key, page = BND.page + 1;
    BND.dBusy = true; BND.dErr = '';
    if (S.view === 'docs') renderMain();
    const ok = () => seq === BND.dseq && owner === currentKey && scope === (BND.scope || 'dept') && key === BND.key && wbLive();
    try {
      const r = await GW.binderDocs({key, page, scope});
      if (ok()) { const had = new Set(BND.docs.map(d => d.docId)); BND.docs = [...BND.docs, ...r.docs.filter(d => !had.has(d.docId))]; BND.page = page; BND.loaded = true; BND.total = r.total; BND.more = wbMore(r.total, BND.docs.length, r.docs.length); }
    } catch (e) { if (ok()) BND.dErr = wbErr(e); }
    if (seq !== BND.dseq) return;
    BND.dBusy = false;
    if (S.view === 'docs') renderMain();
  }
  const bndDay = d => String(d.reg || d.date || '').slice(0, 10);
  function bndCsv() {
    const b = (BND.tree || []).find(x => x.key === BND.key); if (!wbLive() || BND.owner !== currentKey || !b || !BND.docs.length) return;
    download(`기록물철_${b.year}_${b.name.replace(/[\\/:*?"<>|]/g, ' ')}.csv`, R.toCsv(BND.docs, [{label: '등록일', value: bndDay}, {label: '구분', key: 'flag'}, {label: '문서번호', key: 'docNo'}, {label: '제목', key: 'title'}, {label: '기안자', key: 'drafter'}, {label: '보낸 곳', key: 'sender'}]));
    toast(BND.total == null || BND.docs.length < BND.total ? `불러온 ${BND.docs.length}건만 저장했습니다(전체 ${BND.total == null ? '건수 확인 불가' : BND.total + '건'}).` : `${BND.docs.length}건을 저장했습니다.`);
  }
  function bndHtml() {
    if (!wbLive()) return '<div class="box warn">계정이 변경되었습니다. 새로고침 후 확인하세요.</div>';
    if (typeof GW.binderTree !== 'function') return '<div class="box warn">이 화면의 그룹웨어 연결에 기록물철 조회가 없습니다. 그룹웨어를 새로고침한 뒤 다시 열어 주세요.</div>';
    const scope = BND.scope || 'dept', scopes = `<div class="bar" role="group" aria-label="기록물철 조회 범위">${[['dept', '우리 부서'], ['share', '공유받은 철']].map(([k, label]) => `<button type="button" class="chip${scope === k ? ' on' : ''}" aria-pressed="${scope === k}" data-act="bndScope" data-v="${esc(k)}">${esc(label)}</button>`).join('')}</div>`;
    if (BND.owner === currentKey && BND.err) return `${scopes}<div class="box errb" role="alert">기록물철 목록을 조회하지 못했습니다: ${esc(BND.err)} <button class="btn sm" data-act="bndReload">다시 시도</button></div>`;
    if (BND.owner !== currentKey || !BND.tree) return `${scopes}<p class="muted" role="status"><span class="spin"></span> 기록물철 목록을 조회 중입니다…</p>`;
    if (!BND.tree.length) return `${scopes}<div class="list"><div class="empty"><b>${scope === 'share' ? '공유받은 기록물철이 없습니다' : '우리 부서 기록물철이 없습니다'}</b></div></div>`;
    const years = [...new Set(BND.tree.map(b => b.year))].sort().reverse(), list = BND.tree.filter(b => b.year === BND.year), cur = list.find(b => b.key === BND.key), groups = new Map();
    for (const b of list) {
      const group = b.group || '기타', g = scope === 'share' && b.dept && !group.includes(b.dept) ? `${b.dept} · ${group}` : group;
      groups.set(g, [...(groups.get(g) || []), b]);
    }
    const pick = [...groups].map(([g, l]) => `<div class="bnd-g"><span class="bbs-gt">${esc(g)}</span><span class="bnd-l">${l.map(b => `<button type="button" class="chip${b.key === BND.key ? ' on' : ''}" aria-pressed="${b.key === BND.key}" data-act="bndPick" data-v="${esc(b.key)}">${esc(b.name)}</button>`).join('')}</span></div>`).join('');
    const row = d => `<div class="row lean" role="listitem" tabindex="0" data-act="openUrl" data-url="${esc(d.url)}" data-title="${esc(d.title)}"><span class="bdg tag">${esc(d.flag === '접수문서' ? '접수' : d.flag === '생산문서' ? '생산' : '확인 불가')}</span><div class="mn"><span class="t">${esc(d.title || '(제목 없음)')}</span><span class="what">${esc([d.docNo, d.flag === '접수문서' ? d.sender : d.drafter].filter(Boolean).join(' · '))}</span></div>${d.attachments ? `<span class="bdg tag">${ic('clip')}${esc(d.attachments)}</span>` : ''}<span class="w">${esc(bndDay(d).slice(2).replace(/-/g, '.'))}</span></div>`;
    const docs = !cur ? '<p class="muted">기록물철을 고르면 그 철의 문서가 최신순으로 나옵니다.</p>' : `<div class="bar u-mt-12px"><h2 class="u-m-0">${esc(cur.name)} <span class="muted u-fs-12px">${!BND.loaded ? '' : BND.total == null ? `${BND.docs.length}건 확인 · 전체 건수 확인 불가` : `${esc(BND.total)}건${BND.docs.length < BND.total ? ` 중 ${BND.docs.length}건` : ''}`}</span></h2>${BND.docs.length ? `<button class="btn sm" data-act="bndCsv">${ic('down')}목록 CSV 저장</button>` : ''}</div>${BND.dErr ? `<div class="box errb" role="alert">문서를 조회하지 못했습니다: ${esc(BND.dErr)} <button class="btn sm" data-act="bndMore">다시 시도</button></div>` : ''}${BND.docs.length ? `<div class="list" role="list">${BND.docs.map(row).join('')}</div>` : BND.dBusy ? '<p class="muted" role="status"><span class="spin"></span> 문서를 읽는 중입니다…</p>' : BND.loaded ? `<div class="list"><div class="empty"><b>${BND.total === 0 ? '이 철에 등록된 문서가 없습니다' : '문서를 확인하지 못했습니다'}</b></div></div>` : ''}${BND.loaded && BND.more ? `<div class="acts ap-end"><button class="btn sm" data-act="bndMore" ${BND.dBusy ? 'disabled' : ''}>${BND.dBusy ? '<span class="spin"></span> 불러오는 중' : `더 불러오기 (${BND.docs.length}/${BND.total == null ? '전체 확인 불가' : esc(BND.total)})`}</button></div>` : ''}`;
    return `<section class="card2 bnd-pick" aria-label="기록물철 고르기">${scopes}<div class="bar"><select class="f" id="dfBndYear" aria-label="연도">${years.map(y => `<option value="${esc(y)}" ${y === BND.year ? 'selected' : ''}>${esc(y || '연도 없음')}${y ? '년' : ''}</option>`).join('')}</select><span class="muted">${esc(scope === 'share' ? '공유받은' : typeof myDept === 'function' ? myDept() : '')} 기록물철 ${list.length}개</span></div>${pick}</section>${docs}<p class="muted">줄을 누르면 그룹웨어 원본이 열립니다. 문서 열람 기록이 남을 수 있습니다.</p>`;
  }
