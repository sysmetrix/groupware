// GW 비서 · 문서 찾기 (부서원이 기안한 문서·부서로 접수된 문서·부서가 발송한 문서·재단 전체 문서를 한 번에 검색)
// 그룹웨어 통합검색(결재문서)만 쓴다. 한 번 찾은 결과를 구분·부서·양식·낱말로 이 화면에서 거르므로 거를 때는 그룹웨어에 다시 묻지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const DF_PAGE = 50;
  function dfState() {
    if (!S.docs) S.docs = {kw: '', period: '12', items: [], total: 0, page: 0, busy: false, err: '', searched: '', filter: {kind: 'all', dept: 'mine', form: '', q: '', sort: 'new'}, seq: 0};
    return S.docs;
  }
  const dfMyDept = () => (S.raw && S.raw.principal && S.raw.principal.deptName) || '';
  const dfSaved = () => R.dfKeywords(store.get('dfSaved', []), 12);
  const dfRecent = () => R.dfKeywords(store.get('dfRecent', []), 6);

  async function dfRun(kw, more = false) {
    const st = dfState();
    const k = String(kw ?? st.kw).trim();
    if (k.length < 2) { toast('검색어를 두 글자 이상 입력하세요.'); return; }
    if (more && (st.busy || !st.query || st.done)) return;
    const owner = typeof currentKey === 'undefined' ? S.userKey : currentKey;
    const valid = () => S.docs === st && seq === st.seq && owner === (typeof currentKey === 'undefined' ? S.userKey : currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (typeof getUserKey === 'function' && getUserKey() !== owner) return;
    const from = more ? st.query.from : periodFrom(st.period);
    const query = more ? st.query : Object.freeze({kw: k, from, to: from ? new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '') : '', dept: dfMyDept()});
    const page = more ? st.page + 1 : 1, seq = ++st.seq;
    if (!more) st.query = query;
    if (!more) st.kw = k;
    st.busy = true; st.err = '';
    if (!more) { st.items = []; st.total = 0; st.page = 0; st.totalUnknown = false; st.incomplete = false; st.searched = ''; st.done = false; st.widened = false; st.filter.form = ''; st.filter.q = ''; if (!['all', 'mine'].includes(st.filter.dept)) st.filter.dept = 'all'; }
    if (S.view !== 'docs') go('docs'); else if (more) { const mb = $('[data-act="dfMore"]'); if (mb) { mb.disabled = true; mb.innerHTML = '<span class="spin"></span> 불러오는 중'; } } else renderMain();
    try {
      const r = await GW.search(query.kw, {types: ['doc'], pageSize: DF_PAGE, page, from: query.from, to: query.to});
      if (!valid()) return;
      const g = r?.groups?.doc;
      if (g?.error) throw new Error(g.message || '검색하지 못했습니다.');
      if (!g || !Array.isArray(g.items)) throw new Error('문서 검색 응답을 확인하지 못했습니다.');
      st.items = R.dfPrepare([...st.items, ...g.items], query.dept);
      const total = g.reliableTotal === undefined ? g.total : g.reliableTotal;
      st.totalUnknown = total == null;
      st.total = Math.max(total || 0, st.items.length); st.page = page; st.searched = query.kw;
      st.done = !g.items.length || (!st.totalUnknown && st.items.length >= st.total);
      st.incomplete = !g.items.length && st.items.length < st.total;
      // 내 부서 문서가 한 건도 없으면 '내 부서' 필터 때문에 빈 화면이 되지 않게 전체로 넓힌다.
      if (!more && st.filter.dept === 'mine' && !st.items.some(d => d.mine)) { st.filter.dept = 'all'; st.widened = true; } else if (!more) st.widened = false;
      if (!more) store.set('dfRecent', R.dfKeywords([query.kw, ...dfRecent()], 6));
    } catch (e) { if (valid()) st.err = String(e.message || e).slice(0, 160); }
    if (!valid()) return;
    st.busy = false;
    if (S.view === 'docs') renderMain();
  }

  function dfRow(d, kw) {
    const sel = S.sel && S.sel.type === 'search' && S.sel.item && S.sel.item.docId === d.docId;
    const when = d.ymd ? `${d.ymd.slice(4, 6)}/${d.ymd.slice(6, 8)}` : '';
    const who = [d.kind === 'send' && d.to ? `→ ${d.to}` : '', d.drafter, d.docNo].filter(Boolean).map(esc).join(' · ');
    return `<div class="row lean df-row df-${d.kind} ${sel ? 'sel' : ''}" role="listitem" tabindex="0" data-act="dfSel" data-id="${esc(d.docId)}" title="${esc([d.title, d.form, d.dept, d.drafter, d.docNo].filter(Boolean).join(' · '))}">
      <span class="bdg df-b df-${d.kind}">${R.DF_KIND_NAME[d.kind]}</span>
      <div class="mn"><span class="t">${hl(d.title, kw)}</span><span class="what"><span class="df-dept ${d.mine ? 'me' : ''}">${esc(d.dept)}</span>${who ? ' · ' + who : ''}</span></div>
      ${d.files && d.files.length ? `<span class="bdg tag" title="${esc(d.files.map(f => f.name).join(', '))}">${ic('clip')}${d.files.length}</span>` : ''}
      <span class="w">${esc(when)}</span>
    </div>`;
  }

  function dfListHtml() {
    const st = dfState(), f = st.filter;
    const list = R.dfApply(st.items, f);
    if (!list.length) return `<div class="list"><div class="empty"><b>${st.items.length ? '불러온 결과 중 조건에 맞는 문서 0건' : st.totalUnknown || st.incomplete ? '이 범위의 결과 유무를 확인하지 못했습니다' : '이 검색 범위에서 결과 0건'}</b>${st.items.length ? '구분·부서·양식 조건을 풀어 보세요.' : '검색어나 기간을 바꿔 보세요.'}${st.items.length ? '<div class="acts u-jc-center"><button class="btn sm" data-act="dfReset">조건 전체 해제</button></div>' : ''}</div></div>`;
    const groups = f.sort === 'rel' ? [{label: '', items: list}] : R.dfMonths(list);
    return groups.map(g => `${g.label ? `<div class="grp">${esc(g.label)}<span class="c">${g.items.length}</span></div>` : ''}<div class="list" role="list">${g.items.map(d => dfRow(d, st.searched)).join('')}</div>`).join('');
  }

  function dfFiltersHtml() {
    const st = dfState(), f = st.filter, c = R.dfCounts(st.items, f), my = dfMyDept();
    const kindBtn = (k, n) => `<button role="tab" aria-selected="${f.kind === k}" class="${f.kind === k ? 'on' : ''} ${k !== 'all' ? 'df-k df-' + k : ''}" data-act="dfKind" data-v="${k}">${k !== 'all' ? '<i></i>' : ''}${n}<span class="c">${c.kinds[k] || 0}</span></button>`;
    const others = c.depts.filter(([d]) => !R.dfSameDept(d, my));
    const deptSel = !['all', 'mine'].includes(f.dept);
    return `<div class="bar df-filters">
  <div class="seg" role="tablist" aria-label="문서 구분">${kindBtn('all', '전체')}${R.DF_KINDS.map(([k, n]) => kindBtn(k, n)).join('')}</div>
  <div class="seg" role="tablist" aria-label="부서">
    ${my ? `<button role="tab" aria-selected="${f.dept === 'mine'}" class="${f.dept === 'mine' ? 'on' : ''}" data-act="dfDept" data-v="mine" title="${esc(my)}">내 부서<span class="c">${c.mine}</span></button>` : ''}
    <button role="tab" aria-selected="${f.dept === 'all'}" class="${f.dept === 'all' ? 'on' : ''}" data-act="dfDept" data-v="all">재단 전체<span class="c">${c.deptAll}</span></button>
  </div>
  ${others.length || deptSel ? `<select class="f ${deptSel ? 'on' : ''}" id="dfDeptSel" aria-label="다른 부서 고르기"><option value="">다른 부서…</option>${others.map(([d, n]) => `<option value="${esc(d)}" ${f.dept === d ? 'selected' : ''}>${esc(d)} (${n})</option>`).join('')}</select>` : ''}
  ${c.forms.length > 1 || f.form ? `<select class="f ${f.form ? 'on' : ''}" id="dfFormSel" aria-label="양식"><option value="">모든 양식</option>${c.forms.map(([n, k]) => `<option value="${esc(n)}" ${f.form === n ? 'selected' : ''}>${esc(n)} (${k})</option>`).join('')}</select>` : ''}
  <label class="srch-in" style="flex:1;min-width:150px;display:flex"><input class="inp grow" id="dfIn" placeholder="결과 안에서 찾기 (제목·문서번호·기안자)" value="${esc(f.q)}" aria-label="결과 안에서 찾기"></label>
  <select class="f" id="dfSortSel" aria-label="정렬">${[['new', '최신순'], ['old', '오래된순'], ['rel', '관련도순']].map(([v, n]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
</div>`;
  }

  function vDocs() {
    const st = dfState(), my = dfMyDept();
    const saved = dfSaved(), recent = dfRecent().filter(k => !saved.includes(k));
    const isSaved = st.searched && saved.includes(st.searched);
    const shown = st.items.length ? R.dfApply(st.items, st.filter).length : 0;
    const sub = st.busy && !st.items.length ? '' : st.searched ? `“${esc(st.searched)}” ${st.totalUnknown ? `${st.items.length}건 확인 · 전체 건수 미확인` : `${st.total}건${st.items.length < st.total ? ` 중 ${st.items.length}건 불러옴` : ''}`} · ${st.query?.from ? `${searchDateText(st.query.from)} ~ ${searchDateText(st.query.to)}` : '전체 기간'}${shown !== st.items.length ? ` · 조건에 맞는 문서 ${shown}건` : ''}` : '결재문서만 찾고, 기안·접수·발송과 부서로 걸러 봅니다';
    const chips = (list, cls, del) => list.map(k => `<span class="df-chipw"><button class="chip ${cls}" data-act="dfChip" data-v="${esc(k)}">${ic(del ? 'star' : 'search')}${esc(k)}</button>${del ? `<button class="df-x" data-act="dfUnsave" data-v="${esc(k)}" title="저장한 검색에서 삭제" aria-label="${esc(k)} 저장 해제">${ic('x')}</button>` : ''}</span>`).join('');
    const quick = `<div class="bar df-quick">${my ? `<button class="chip df-mine" data-act="dfChip" data-v="${esc(my)}" title="문서번호에 부서 이름이 들어간 문서를 찾습니다">${ic('doc')}${esc(my)} 문서 찾기</button>` : ''}${chips(saved, 'on', true)}${chips(recent, '', false)}</div>`;
    const body = st.err && !st.searched ? `<div class="box errb">${esc(st.err)} <button class="btn sm" data-act="dfSearch">다시 시도</button></div>`
      : st.busy && !st.items.length ? `<div class="list">${'<div class="sk row"></div>'.repeat(6)}</div><p class="muted"><span class="spin"></span> “${esc(st.kw)}” 문서를 찾는 중입니다…</p>`
      : !st.searched ? `<div class="card2"><div class="ct">이렇게 씁니다</div><ul class="df-help"><li>검색어 하나로 <b>기안·접수·발송 문서를 한 번에</b> 찾습니다. 줄 앞의 유형 이름으로 구분합니다: <span class="bdg df-b df-draft">기안</span> <span class="bdg df-b df-recv">접수</span> <span class="bdg df-b df-send">발송</span></li><li>찾은 뒤 <b>구분·내 부서/재단 전체·양식</b>으로 거릅니다. 거를 때는 그룹웨어에 다시 묻지 않아 바로 바뀝니다.</li><li>줄을 누르면 그룹웨어 원본이 열립니다. 문서 열람 기록이 남을 수 있습니다.</li><li>자주 찾는 말은 검색 뒤 <b>☆ 저장</b>을 눌러 두면 위에 버튼으로 남습니다.</li></ul></div>`
      : `${st.widened ? `<p class="muted lean-note">첫 페이지에서 내 부서 문서를 찾지 못해 부서 필터를 풀었습니다.</p>` : ''}${st.err ? `<p class="err" role="status">추가 조회 실패: ${esc(st.err)} · 불러온 결과만 표시합니다.</p>` : ''}${st.incomplete ? '<p class="muted">추가 응답이 없어 전체 결과를 확인하지 못했습니다.</p>' : ''}${dfFiltersHtml()}<div id="dfList">${dfListHtml()}</div>${!st.done ? `<div class="acts ap-end"><button class="btn" data-act="dfMore" ${st.err ? '' : 'data-auto-more="1" '}${st.busy ? 'disabled' : ''}>${st.busy ? '<span class="spin"></span> 불러오는 중' : `${ic('down')}${st.totalUnknown ? '문서 더 불러오기' : `다음 ${Math.min(DF_PAGE, st.total - st.items.length)}건 더 불러오기`}`}</button></div>` : ''}<p class="muted df-foot">구분은 양식 이름과 수신자 줄에 근거한 추정이며 실제 발송 완료를 뜻하지 않습니다. 근거가 없거나 상충하면 확인 불가로 표시합니다.</p>`;
    const modes = segBar('문서 찾는 방법', 'dfMode', [['find', '검색'], ['resources', '자료 통합'], ['binder', '기록물철별']], ['binder', 'resources'].includes(st.mode) ? st.mode : 'find', {tabs: true});
    if (st.mode === 'resources') return `${pgh('결재·메일', '문서함·공유철·게시판·메일을 현재 계정으로 찾습니다')}<div class="bar">${modes}</div>${dfResourcesHtml()}`;
    if (st.mode === 'binder' && typeof bndHtml === 'function') return `${pgh('결재·메일', '우리 부서와 공유받은 문서를 기록물철별로 모아 봅니다')}<div class="bar">${modes}</div>${bndHtml()}`;
    return `${pgh('결재·메일', sub, st.searched && !st.busy ? `<button class="btn sm ${isSaved ? 'on' : ''}" data-act="${isSaved ? 'dfUnsave' : 'dfSave'}" data-v="${esc(st.searched)}" title="${isSaved ? '저장한 검색에서 삭제' : '이 검색어를 버튼으로 저장'}">${ic('star')}${isSaved ? '저장됨' : '저장'}</button>` : '')}
<div class="bar">${modes}</div>
<section class="card2 ap-search-box" aria-label="결재문서 찾기">
<div class="bar"><input class="inp grow" id="dfq" placeholder="검색어 (예: 월간업무보고, 문서번호, 기안자 이름)" value="${esc(st.kw)}" aria-label="문서 검색어"><select class="f" id="dfPeriod" aria-label="기간">${[['1', '최근 1개월'], ['3', '최근 3개월'], ['12', '최근 1년'], ['', '전체 기간']].map(([v, n]) => `<option value="${v}" ${st.period === v ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn primary" data-act="dfSearch" ${st.busy ? 'disabled' : ''}>${ic('search')}찾기</button></div>
${quick}
</section>
<p class="muted">계정에 보이는 그룹웨어 결재문서 색인 기준입니다. 부서·구분은 불러온 문서에만 적용되며, 권한 밖이거나 색인에 없는 문서는 확인할 수 없습니다.</p>
${body}`;
  }
  // 목록만 다시 그린다(결과 안에서 찾기 입력 중에 입력창을 건드리지 않도록).
  function dfRefreshList() { const l = $('#dfList'); if (l) l.innerHTML = dfListHtml(); }
  function dfChange(t) {
    const st = dfState();
    if (t.id === 'dfRsPeriod') dfResources().period = t.value;
    else if (t.id === 'dfRsBinder') { const rs = dfResources(); rs.binder = (rs.catalog?.binders || []).find(x => `${x.scope || 'dept'}:${x.key}` === t.value) || null; }
    else if (t.id === 'dfRsBoard') { const rs = dfResources(); rs.board = (rs.catalog?.boards || []).find(x => x.no === t.value) || null; }
    else if (t.id === 'dfBndYear') bndYear(t.value);
    else if (t.id === 'dfDeptSel') { st.filter.dept = t.value || 'all'; renderMain(); }
    else if (t.id === 'dfFormSel') { st.filter.form = t.value; renderMain(); }
    else if (t.id === 'dfSortSel') { st.filter.sort = t.value; dfRefreshList(); }
    else if (t.id === 'dfPeriod') { st.period = t.value; }
    else return false;
    return true;
  }
  function dfAct(act, el, v) {
    const st = dfState();
    switch (act) {
      case 'dfSearch': { const i = $('#dfq'); dfRun(i ? i.value : st.kw); break; }
      case 'dfChip': dfRun(v); break;
      case 'dfMore': dfRun(st.searched, true); break;
      case 'dfKind': st.filter.kind = v; renderMain(); break;
      case 'dfDept': st.filter.dept = v; st.widened = false; renderMain(); break;
      case 'dfReset': st.filter = {...st.filter, kind: 'all', dept: 'all', form: '', q: ''}; renderMain(); break;
      case 'dfSave': store.set('dfSaved', R.dfKeywords([v, ...dfSaved()], 12)); renderMain(); toast('저장했습니다. 위의 버튼으로 바로 찾을 수 있습니다.'); break;
      case 'dfUnsave': store.set('dfSaved', dfSaved().filter(k => k !== v)); renderMain(); break;
      case 'dfSel': { if (!leavePane()) break; const it = st.items.find(d => d.docId === el.dataset.id); if (it) { if (!it.url) { toast('문서 원본 주소를 확인하지 못했습니다.'); break; } S.sel = {type: 'search', item: it, kw: st.searched}; S.pane.url = ''; S.pane.extract = null; renderMain(); openUrl(it.url, {title: it.title}); } break; }
      default: break;
    }
  }

  // 자료 통합은 화면 메모리만 사용한다. 계정 변경·다시 검색 시 이전 결과를 버린다.
  function dfResources() {
    const st = dfState();
    if (!st.resources) st.resources = {kw: st.kw || '', period: '', selected: ['indexDoc', 'departmentDocs', 'submitted', 'viewing', 'indexBoard', 'indexFile', 'indexMail'], groups: [], seq: 0, busy: false, catalogSeq: 0};
    return st.resources;
  }
  const dfRsLive = (st, rs, owner) => S.docs === st && st.resources === rs && owner === (typeof currentKey === 'undefined' ? S.userKey : currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
  async function dfResourcesCatalog() {
    const st = dfState(), rs = dfResources(), owner = typeof currentKey === 'undefined' ? S.userKey : currentKey, seq = ++rs.catalogSeq;
    if (!dfRsLive(st, rs, owner)) return;
    if (S.sel?.resourceSearch && !leavePane()) return;
    if (S.sel?.resourceSearch) { S.sel = null; S.pane.url = ''; S.pane.extract = null; if (typeof renderPane === 'function') renderPane(); }
    rs.kw = $('#dfRsQ')?.value ?? rs.kw;
    rs.catalogBusy = true; rs.catalog = null; rs.binder = null; rs.board = null; rs.groups = []; rs.query = null; rs.seq++; rs.busy = false; renderMain();
    const read = fn => Promise.resolve().then(fn).then(items => ({items}), e => ({error: String(e.message || e).slice(0, 120)}));
    const [dept, share, boards] = await Promise.all([read(() => GW.binderTree()), read(() => GW.binderTree({scope: 'share'})), read(() => GW.boardList())]);
    if (!dfRsLive(st, rs, owner) || seq !== rs.catalogSeq) return;
    rs.catalog = {binders: [...(dept.items || []).map(x => ({...x, scope: 'dept'})), ...(share.items || []).map(x => ({...x, scope: 'share'}))], boards: boards.items || [], errors: [dept.error && `우리 부서 철: ${dept.error}`, share.error && `공유철: ${share.error}`, boards.error && `게시판: ${boards.error}`].filter(Boolean)};
    rs.catalogBusy = false; renderMain();
  }
  async function dfResourcesRun(moreId = '') {
    const st = dfState(), rs = dfResources(), owner = typeof currentKey === 'undefined' ? S.userKey : currentKey;
    if (!dfRsLive(st, rs, owner) || rs.busy || rs.catalogBusy) return;
    let query, sources;
    if (moreId) {
      const g = rs.groups.find(x => x.id === moreId); if (!g || (!g.more && !g.error) || !rs.query) return;
      if (g.error) { dfResourcesRun(); return; }
      query = {...rs.query, page: g.page + 1}; sources = [g.source];
    } else {
      rs.kw = $('#dfRsQ')?.value ?? rs.kw;
      const kw = rs.kw.trim(); if (kw.length < 2) { toast('검색어를 두 글자 이상 입력하세요.'); return; }
      if (S.sel?.resourceSearch && !leavePane()) return;
      if (S.sel?.resourceSearch) { S.sel = null; S.pane.url = ''; S.pane.extract = null; if (typeof renderPane === 'function') renderPane(); }
      sources = rs.selected.map(id => ({id}));
      if (rs.binder) sources.push({id: 'binder', key: rs.binder.key, scope: rs.binder.scope, label: `${rs.binder.scope === 'share' ? '공유철' : '기록물철'} · ${rs.binder.name}`});
      if (rs.board) sources.push({id: 'board', no: rs.board.no, label: `게시판 · ${rs.board.name}`});
      if (!sources.length) { toast('찾을 곳을 하나 이상 선택하세요.'); return; }
      const from = periodFrom(rs.period); query = {kw, from, to: from ? new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '') : '', page: 1};
      rs.query = Object.freeze({...query}); rs.groups = sources.map(source => ({id: source.id, label: source.label || R.dfSourceName(source.id), source, items: [], page: 0, scanned: 0, busy: true}));
    }
    const seq = ++rs.seq; rs.busy = true;
    const valid = () => dfRsLive(st, rs, owner) && seq === rs.seq;
    const indexTypes = sources.map(s => ({indexDoc: 'doc', indexBoard: 'board', indexFile: 'file', indexMail: 'mail'}[s.id])).filter(Boolean);
    const indexResult = indexTypes.length ? Promise.resolve().then(() => GW.search(query.kw, {types: indexTypes, pageSize: 50, page: query.page, from: query.from, to: query.to})).then(r => r.groups || {}, e => Object.fromEntries(indexTypes.map(t => [t, {error: true, message: String(e.message || e)}]))) : Promise.resolve({});
    const tasks = sources.map(async source => {
      const g = rs.groups.find(x => x.id === source.id); g.busy = true; g.error = '';
      try {
        const type = {indexDoc: 'doc', indexBoard: 'board', indexFile: 'file', indexMail: 'mail'}[source.id];
        const indexGroups = type ? await indexResult : null;
        if (!valid()) return;
        const next = await R.dfFetchSource(GW, source, type ? {...query, indexGroups: {[type]: indexGroups[type] || {error: true, message: '검색 응답이 없습니다.'}}} : query);
        if (!valid()) return;
        const repeated = !!moreId && !!next.fingerprint && next.fingerprint === g.fingerprint;
        const items = R.dfMergeResources([{label: g.label, items: [...g.items, ...next.items]}]);
        Object.assign(g, next, {items, scanned: g.scanned + next.scanned, source, busy: false, more: next.more && !repeated, partial: !!g.partial || next.partial || repeated});
      } catch (e) { if (valid()) { Object.assign(g, {busy: false, items: [], scanned: 0, page: 0, more: false, partial: true, error: String(e.message || e).slice(0, 160)}); if (S.sel?.resourceSearch && !S.pane?.dirty) { S.sel = null; S.pane.url = ''; S.pane.extract = null; if (typeof renderPane === 'function') renderPane(); } } }
    });
    renderMain(); await Promise.all(tasks);
    if (!valid()) return;
    rs.busy = false; rs.at = new Date().toISOString(); renderMain();
  }
  function dfResourcesHtml() {
    const rs = dfResources(), entries = R.dfMergeResources(rs.groups), catalog = rs.catalog;
    const chips = R.DF_SOURCES.filter(([id]) => !['binder', 'board'].includes(id)).map(([id, name]) => `<button class="chip ${rs.selected.includes(id) ? 'on' : ''}" data-act="dfRsSource" data-v="${id}" aria-pressed="${rs.selected.includes(id)}" ${rs.busy ? 'disabled' : ''}>${esc(name)}</button>`).join('');
    const pick = catalog ? `<label>철 <select class="f" id="dfRsBinder" aria-label="검색할 기록물철·공유철" ${rs.busy ? 'disabled' : ''}><option value="">철 추가 안 함</option>${catalog.binders.map(b => `<option value="${esc(`${b.scope || 'dept'}:${b.key}`)}" ${rs.binder?.key === b.key && rs.binder?.scope === b.scope ? 'selected' : ''}>${esc([b.scope === 'share' ? '공유철' : '우리 부서', b.dept, b.year, b.group, b.name].filter(Boolean).join(' · '))}</option>`).join('')}</select></label><label>게시판 <select class="f" id="dfRsBoard" aria-label="검색할 게시판·자료실" ${rs.busy ? 'disabled' : ''}><option value="">게시판 추가 안 함</option>${catalog.boards.map(b => `<option value="${esc(b.no)}" ${rs.board?.no === b.no ? 'selected' : ''}>${esc([b.group, b.name].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>` : '';
    const progress = rs.groups.map(g => `<div class="box"><b>${esc(g.label)}</b> · ${g.busy ? '조회 중' : g.error ? '조회 실패' : `${g.items.length}건 확인`}${g.scope ? `<p class="muted">${esc(g.scope)}</p>` : ''}${g.page ? `<p class="muted">${g.local ? '목록 ' : ''}${g.scanned}건 조회${g.total == null ? ' · 전체 건수 미확인' : ` / ${g.total}건`}${g.local ? ' · 그중 검색어 일치 ' + g.items.length + '건' : ''}${g.more ? ' · 나머지 미조회' : g.partial ? ' · 전체 확인 못 함' : ' · 이 목록 끝까지 확인'}</p>` : ''}${g.error ? `<p class="err" role="status">${esc(g.error)} · 권한과 연결 상태를 원본에서 확인하세요.</p>` : ''}${!g.busy && (g.error || g.more) ? `<button class="btn sm" data-act="dfRsMore" data-v="${esc(g.id)}" ${rs.busy ? 'disabled' : ''}>${g.error ? '이 출처 다시 시도' : '이 출처 50건 더 조회'}</button>` : ''}</div>`).join('');
    const rows = entries.map(x => `<div class="row lean" role="listitem" tabindex="0" data-act="dfRsOpen" data-v="${esc(x.resourceKey)}"><span class="bdg tag">${esc(x.type === 'doc' ? '결재' : x.type === 'board' ? '게시글' : x.type === 'mail' ? '메일' : '파일')}</span><div class="mn"><span class="t">${hl(x.title || x.name || x.subject || '(제목 없음)', rs.query?.kw || '')}</span><span class="what">${esc([x.docNo, x.dept, x.drafter || x.writer || x.owner || x.from, x.parent].filter(Boolean).join(' · '))}</span><span class="what">${esc(x.sources.join(' · '))}</span></div><span class="w">${esc(String(x.date || '').slice(0, 10))}</span></div>`).join('');
    return `<section class="card2 ap-search-box" aria-label="자료 통합조회"><div class="bar"><input class="inp grow" id="dfRsQ" aria-label="통합조회 검색어" placeholder="제목·문서번호·작성자 또는 색인 본문" value="${esc(rs.kw)}"><select class="f" id="dfRsPeriod" aria-label="통합조회 기간" ${rs.busy ? 'disabled' : ''}>${[['', '전체 기간'], ['1', '최근 1개월'], ['3', '최근 3개월'], ['12', '최근 1년']].map(([v, name]) => `<option value="${v}" ${rs.period === v ? 'selected' : ''}>${name}</option>`).join('')}</select><button class="btn primary" data-act="dfRsRun" ${rs.busy ? 'disabled' : ''}>${rs.busy ? '찾는 중' : '함께 찾기'}</button></div><div class="bar" role="group" aria-label="자료 출처">${chips}</div><div class="bar"><button class="btn sm" data-act="dfRsCatalog" ${rs.catalogBusy || rs.busy ? 'disabled' : ''}>${rs.catalogBusy ? '철·게시판 목록 조회 중' : '기록물철·공유철·게시판 고르기'}</button>${pick}</div>${catalog?.errors?.length ? `<p class="err" role="status">${esc(catalog.errors.join(' · '))}</p>` : ''}</section><p class="muted">현재 계정에 서버가 허용한 목록만 검색합니다. 선택한 철·게시판은 불러온 목록의 제목 등으로 찾으며, 본문·첨부를 자동으로 열거나 저장하지 않습니다. 문서함과 색인의 날짜 기준은 서로 다릅니다.</p>${rs.query ? `<p role="status">“${esc(rs.query.kw)}” · 중복을 제외한 자료 ${entries.length}건 · ${rs.busy ? '조회 중' : rs.groups.some(g => g.error || g.more || g.partial) ? '일부 미조회 또는 실패' : '선택한 출처 조회 끝'}${rs.at && !rs.busy ? ` · ${esc(R.kstNow(new Date(rs.at)).date)} ${esc(String(R.kstNow(new Date(rs.at)).hh).padStart(2, '0'))}:${esc(String(R.kstNow(new Date(rs.at)).mm).padStart(2, '0'))} 기준` : ''}</p>${progress}${rows ? `<div class="list" role="list">${rows}</div>` : !rs.busy ? '<div class="box">조회한 범위에서 일치 자료가 확인되지 않았습니다. 출처별 미조회·실패 여부를 확인하세요.</div>' : ''}` : '<div class="box tip">찾을 곳을 고른 뒤 함께 찾기를 누르세요. 공유철이 필요하면 먼저 목록을 조회하고 철을 하나 고르세요.</div>'}<p class="muted">원본을 누르면 열람 기록이 남을 수 있습니다. 계정이나 공유 권한이 바뀌면 다시 검색하세요.</p>`;
  }
  function dfRsOpen(el, v) {
    const st = dfState(), rs = dfResources(), owner = typeof currentKey === 'undefined' ? S.userKey : currentKey;
    if (!dfRsLive(st, rs, owner) || !leavePane()) return;
    const item = R.dfMergeResources(rs.groups).find(x => x.resourceKey === v);
    if (item?.type === 'mail') { S.sel = {type: 'search', item, resourceSearch: true}; S.pane.url = ''; S.pane.extract = null; renderMain(); renderPane(); return; }
    if (!item?.url) { toast('자료 원본 주소를 확인하지 못했습니다.'); return; }
    if (item.type === 'board' && item.read === undefined) { S.sel = {type: 'search', item, resourceSearch: true}; S.pane.url = ''; S.pane.extract = null; renderMain(); renderPane(); return; }
    S.sel = {type: 'search', item, resourceSearch: true}; S.pane.url = ''; S.pane.extract = null; renderMain();
    openUrl(item.url, {title: item.title || item.name, unread: (item.type === 'board' && item.read !== true) || (item.type === 'doc' && item.unread === true), what: item.type === 'board' ? '게시글' : '문서'});
  }
