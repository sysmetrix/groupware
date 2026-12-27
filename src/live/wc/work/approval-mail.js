// GW 비서 · 결재·문서유통
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 결재·문서유통 -----
  const AP_VERB = {myReceipt: '접수하기', distWaiting: '배부하기', deptWaiting: '접수하기', pending: '결재하기', sendWaiting: '발송하기', viewing: '열람하기', submitted: '열기', departmentDocs: '열기'};
  const AP_STATUS = {myReceipt: '접수 전', distWaiting: '배부 전', deptWaiting: '접수 전'};
  const AP_DATES = {pending: '작성일', sendWaiting: '작성일', submitted: '작성일', departmentDocs: '작성일'};
  // v1.139: 기안 찾기. 상신문서·부서문서함은 그룹웨어 화면의 조회 조건(기간·제목·문서번호·양식·발송처·결재상태 등)을 서버에 그대로 넘겨 찾는다.
  // 서버가 거르고 한 쪽(30건)씩만 받으므로 수천 건이어도 빠르고, 아래로 내리면 이어서 불러온다. 같은 조건은 5분 동안 다시 묻지 않는다.
  // 나머지 목록(대기·열람 등)은 불러온 문서 안에서 거른다.
  const AP_SERVER = ['submitted', 'departmentDocs'];
  const AP_SPAN = 1095, AP_CACHE_MS = 300000;
  const AP_FIELDS = {
    submitted: [['title', '제목'], ['docNo', '문서번호'], ['form', '문서양식'], ['sender', '발송처']],
    departmentDocs: [['title', '제목'], ['docNo', '문서번호'], ['sendDocNo', '발신문서번호'], ['form', '문서양식'], ['drafter', '기안자'], ['owner', '담당자'], ['last', '최종결재자'], ['sender', '발송처']],
  };
  const AP_STATE_OPTS = [['', '전체'], ['going', '결재중'], ['hold', '결재보류'], ['done', '결재완료'], ['deleted', '삭제']];
  const AP_FLAG_OPTS = {submitted: [['', '모든문서'], ['make', '생산문서'], ['recv', '접수문서']], departmentDocs: [['', '모든문서'], ['inner', '내부문서'], ['send', '발송문서'], ['recv', '접수문서']]};
  const apCache = new Map();
  const apQueryOf = tab => String((S.apQ || {})[tab] || '').trim();
  const apIsoDay = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const apDefRange = () => { const n = new Date(); return {from: apIsoDay(new Date(n.getFullYear(), n.getMonth(), n.getDate() - AP_SPAN)), to: apIsoDay(n)}; };
  // 지금 걸린 조건(빈 값은 뺀 것). 기간은 기본값(최근 3년)과 같으면 조건으로 세지 않는다.
  function apConds(tab) {
    const f = (S.apF || {})[tab] || {}, out = {};
    for (const [k] of (AP_FIELDS[tab] || [])) if (String(f[k] || '').trim()) out[k] = String(f[k]).trim();
    if (f.status) out.status = f.status;
    if (f.flag) out.flag = f.flag;
    const d = apDefRange();
    if (f.from && f.from > d.from) out.from = f.from;
    if (f.to && f.to < d.to) out.to = f.to;
    return out;
  }
  const apActive = tab => AP_SERVER.includes(tab) && !!(apQueryOf(tab) || Object.keys(apConds(tab)).length);
  const apList = tab => (apActive(tab) && (S.apSrch || {})[tab]) || S.a?.approval?.lists?.[tab];
  const apRequestLive = (owner, epoch) => owner === currentKey && epoch === S.apEpoch && (typeof getUserKey !== 'function' || getUserKey() === owner);
  const apMatch = (d, q) => { const w = q.toLowerCase().split(/\s+/).filter(Boolean), hay = [d.title, d.docNo, d.drafter, d.drafterDept, d.sender, d.form, d.approver].join(' ').toLowerCase(); return w.every(x => hay.includes(x)); };
  const apOpts = tab => { const c = apConds(tab), {from, to, ...filters} = c; return {query: apQueryOf(tab), filters, from: from || '', to: to || '', days: AP_SPAN}; };
  // 조건 요약 글자(결과 줄에 보인다)
  function apCondText(tab) {
    const c = apConds(tab), q = apQueryOf(tab), out = [];
    if (q) out.push('키워드 “' + q + '”');
    if (c.from || c.to) out.push('기간 ' + (c.from || apDefRange().from) + ' ~ ' + (c.to || apDefRange().to));
    for (const [k, n] of (AP_FIELDS[tab] || [])) if (c[k]) out.push(n + ' “' + c[k] + '”');
    if (c.status) out.push((AP_STATE_OPTS.find(o => o[0] === c.status) || [])[1] || '');
    if (c.flag) out.push(((AP_FLAG_OPTS[tab] || []).find(o => o[0] === c.flag) || [])[1] || '');
    return out.filter(Boolean).join(' · ');
  }
  // 조건이 바뀌었을 때 서버에 묻는다. 조건이 모두 비었으면 원래 목록으로 돌아간다.
  async function apRun(tab, quiet = false) {
    const owner = currentKey, epoch = S.apEpoch;
    const draw = () => { if (!quiet) renderMain(); else if (typeof renderApprovalRefresh === 'function') renderApprovalRefresh(tab); };
    S.apMore[tab] = []; S.apPages[tab] = 1; S.apBusy[tab] = false; S.apFail = {...S.apFail, [tab]: false};
    if (!apActive(tab)) { const s = {...S.apSrch}; delete s[tab]; S.apSrch = s; draw(); return; }
    const opts = apOpts(tab), key = JSON.stringify([owner, tab, opts]), hit = apCache.get(key), base = S.a?.approval?.lists?.[tab] || {};
    if (!quiet && hit && Date.now() - hit.at < AP_CACHE_MS) { S.apSrch = {...S.apSrch, [tab]: {...hit.res, key, opts}}; draw(); return; }
    const pending = {label: base.label || '', url: base.url || '', key, opts, docs: [], total: null, loading: true};
    S.apSrch = {...S.apSrch, [tab]: pending};
    if (!quiet) draw();
    const mine = () => apRequestLive(owner, epoch) && S.apSrch[tab] === pending;
    try {
      const r = await GW.approvalPage(tab, 1, opts);
      if (!mine()) return;
      const res = {label: base.label || '', url: base.url || '', docs: r.docs, total: r.total ?? r.docs.length, from: r.from, to: r.to};
      apCache.set(key, {at: Date.now(), res}); if (apCache.size > 16) apCache.delete(apCache.keys().next().value);
      S.apSrch = {...S.apSrch, [tab]: {...res, key, opts}};
    } catch (err) {
      if (!mine()) return;
      S.apSrch = {...S.apSrch, [tab]: {label: base.label || '', url: base.url || '', key, opts, docs: [], total: 0, error: 'SEARCH', message: err.message || '검색하지 못했습니다.'}};
    }
    draw();
  }
  // 위쪽 한 줄 검색 칸(키워드). 상신문서·부서문서함은 서버 검색, 그 밖은 불러온 목록 안에서 거른다.
  async function apSearch(text) {
    const tab = S.apTab, q = String(text || '').trim().slice(0, 100);
    S.apQ = {...S.apQ, [tab]: q};
    if (!AP_SERVER.includes(tab)) { S.apMore[tab] = []; S.apPages[tab] = 1; S.apBusy[tab] = false; renderMain(); return; }
    await apRun(tab);
  }
  // 상세검색 칸: 입력한 값을 초안(S.apFD)에 읽어 둔다. 화면을 다시 그리기 전에 부르면 쓰던 글자가 사라지지 않는다.
  function apFRead() {
    const tab = S.apTab; if (!S.apFOpen || !AP_SERVER.includes(tab)) return;
    const d = {...((S.apFD || {})[tab] || {})};
    for (const [k] of AP_FIELDS[tab]) { const el = $('#apf_' + k); if (el) d[k] = el.value.trim().slice(0, 80); }
    const fr = $('#apfFrom'), to = $('#apfTo'); if (fr) d.from = fr.value; if (to) d.to = to.value;
    S.apFD = {...S.apFD, [tab]: d};
  }
  function apFToggle() {
    const tab = S.apTab; if (!AP_SERVER.includes(tab)) return;
    if (S.apFOpen) apFRead(); else S.apFD = {...S.apFD, [tab]: {...((S.apF || {})[tab] || {})}};
    S.apFOpen = !S.apFOpen; renderMain();
    if (S.apFOpen) $('#apf_title')?.focus();
  }
  function apFSeg(k, v) { apFRead(); const tab = S.apTab; S.apFD = {...S.apFD, [tab]: {...((S.apFD || {})[tab] || {}), [k]: v}}; renderMain(); }
  async function apFGo() {
    const tab = S.apTab; if (!AP_SERVER.includes(tab)) return;
    apFRead();
    const d = {...((S.apFD || {})[tab] || {})};
    if (d.from && d.to && d.from > d.to) { toast('기간의 시작일이 끝날보다 뒤입니다.'); return; }
    S.apF = {...S.apF, [tab]: d}; S.apFOpen = false;
    await apRun(tab);
  }
  async function apFReset() {
    const tab = S.apTab;
    S.apF = {...S.apF, [tab]: {}}; S.apFD = {...S.apFD, [tab]: {}}; S.apQ = {...S.apQ, [tab]: ''}; S.apFOpen = false;
    await apRun(tab);
  }
  // 상세검색 칸 그리기(상신문서·부서문서함)
  function apFPanel(tab) {
    const d = (S.apFD || {})[tab] || {}, def = apDefRange(), segs = (k, opts) => '<div class="seg" role="radiogroup" aria-label="' + (k === 'status' ? '결재상태' : '문서 구분') + '">' + opts.map(([v, n]) => '<button type="button" role="radio" aria-checked="' + ((d[k] || '') === v) + '" class="' + ((d[k] || '') === v ? 'on' : '') + '" data-act="apFSeg" data-k="' + k + '" data-v="' + v + '">' + n + '</button>').join('') + '</div>';
    const field = ([k, n]) => '<label class="apf-f"><span>' + n + '</span><input class="inp apf-in" id="apf_' + k + '" type="text" maxlength="80" autocomplete="off" value="' + esc(d[k] || '') + '"></label>';
    const lo = apIsoDay(new Date(Date.now() - AP_SPAN * 86400000)), hi = def.to;
    return '<div class="apf box" id="apFPanel" role="search" aria-label="기안 상세검색">'
      + '<div class="apf-row"><span class="apf-l">기간</span>' + dateField('apfFrom', d.from || def.from, '검색 시작일', {min: lo, max: hi, maxOf: 'apfTo'}) + '<span class="muted">~</span>' + dateField('apfTo', d.to || def.to, '검색 종료일', {min: lo, max: hi, minOf: 'apfFrom'}) + '<span class="muted apf-note">최대 3년</span></div>'
      + '<div class="apf-grid">' + AP_FIELDS[tab].map(field).join('') + '</div>'
      + (tab === 'submitted' ? '<div class="apf-row"><span class="apf-l">결재상태</span>' + segs('status', AP_STATE_OPTS) + '</div>' : '')
      + '<div class="apf-row"><span class="apf-l">문서 구분</span>' + segs('flag', AP_FLAG_OPTS[tab]) + '</div>'
      + '<div class="acts"><button type="button" class="btn primary" data-act="apFGo">' + ic('search') + '조회</button><button type="button" class="btn" data-act="apFReset">조건 지우기</button><button type="button" class="btn" data-act="apFToggle">닫기</button><span class="muted">Enter로도 조회합니다</span></div></div>';
  }
  const approvalDate = value => String(value || '').replace(/^(\d{4})[-./]?(\d{2})[-./]?(\d{2})(?:[ T].*|\d{4,6})?$/, '$1-$2-$3') || '–';
  function loadApprovalMore() { return apReadMore(S.apTab); }
  async function apReadMore(tab, through, previousMore) {
    const owner = currentKey, epoch = S.apEpoch;
    const l = apList(tab);
    if (!l || l.error || l.loading || S.apBusy[tab]) return;
    let page = through ? 1 : S.apPages[tab] || 1;
    const request = {through, previousMore};
    const mine = () => apRequestLive(owner, epoch) && S.apBusy[tab] === request && apList(tab) === l;
    S.apBusy[tab] = request; S.apFail = {...S.apFail, [tab]: false};
    if (!through) renderMain();
    try {
      const first = new Set(l.docs.map(d => d.docId));
      const kept = (previousMore || S.apMore[tab] || []).filter(d => !first.has(d.docId));
      if (through) S.apMore[tab] = kept;
      const docs = new Map(through ? [] : kept.map(d => [d.docId, d]));
      let end;
      do {
        const r = await GW.approvalPage(tab, ++page, l.opts);
        if (!mine()) return;
        const before = docs.size;
        for (const d of r.docs) if (!first.has(d.docId) && !docs.has(d.docId)) docs.set(d.docId, d);
        end = !r.docs.length || (!through && docs.size === before);
      } while (!end && page < through && (l.total == null || first.size + docs.size < l.total));
      S.apMore[tab] = [...docs.values()]; S.apPages[tab] = page;
      if (end) S.apFail = {...S.apFail, [tab]: 'end'};
    } catch (err) {
      if (mine()) {
        S.apFail = {...S.apFail, [tab]: true};
        if (through) { delete S.apMore[tab]; S.apPages[tab] = 1; }
        else toast(err.message);
      }
    } finally {
      if (mine()) {
        S.apBusy[tab] = false;
        if (!through) renderMain();
        else if (typeof renderApprovalRefresh === 'function') renderApprovalRefresh(tab);
      }
    }
  }
  if (typeof approvalRefresh === 'object') approvalRefresh.reconcile = previous => {
    const busy = S.apBusy;
    S.apBusy = {};
    const tabs = new Set([S.apPages, S.apFail, S.apSrch, busy].flatMap(state => Object.keys(state)));
    for (const tab of tabs) {
      const l = apList(tab), search = S.apSrch?.[tab];
      if (search?.loading) { apRun(tab, true); continue; }
      const through = Math.min(busy[tab]?.through || S.apPages[tab] || 1, 6); // 첫 쪽 뒤 최대 5쪽
      const before = search === l ? search : previous?.[tab];
      const hasMore = l && !l.error && (l.total == null || l.total > l.docs.length);
      if (hasMore && through === 1 && R.sameApprovalFirstPage(before, l)) continue; // 이어 읽은 뒤쪽은 첫 쪽이 같아도 결재 상태가 바뀔 수 있어 늘 다시 읽는다
      if (hasMore && through > 1) apReadMore(tab, through, busy[tab]?.previousMore || S.apMore[tab]);
      else {
        delete S.apMore[tab]; delete S.apPages[tab];
        if (!hasMore || l.total != null || S.apFail[tab] !== true) delete S.apFail[tab];
      }
    }
  };
  // v1.134: 목록 끝(#apMoreEnd[data-auto])이 보이면 다음 쪽을 자동으로 불러온다. 화면을 다시 그릴 때마다 새로 걸고, 실패한 탭은 걸지 않는다(무한 재시도 방지).
  let apWatch = null;
  function apMoreWatch() {
    if (apWatch) { apWatch.disconnect(); apWatch = null; }
    const end = S.view === 'approval' ? $('#apMoreEnd[data-auto]') : null;
    if (!end || typeof IntersectionObserver !== 'function') return;
    apWatch = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting) && !S.apBusy[S.apTab] && !(S.apFail || {})[S.apTab]) loadApprovalMore(); }, {root: $('#main'), rootMargin: '0px 0px 360px 0px'});
    apWatch.observe(end);
  }
  // v1.151 범용 이어 불러오기: 목록 끝에 <button data-act="행동" data-auto-more> 줄을 두면 그 줄이 화면에 들어올 때 한 번 눌러 준다(사용자가 누른 것과 같다).
  // 결재 목록(v1.134)에만 있던 '아래로 내리면 자동으로 이어서'를 찾기·문서 찾기·할 일·메일 검색에도 같게 쓴다. 불러오기가 실패하면 줄은 data-auto-more 없이 그려 무한 재시도를 막는다.
  let autoWatch = null;
  function autoMoreWatch() {
    if (autoWatch) { autoWatch.disconnect(); autoWatch = null; }
    const ends = typeof IntersectionObserver === 'function' ? [...document.querySelectorAll('#main [data-auto-more]')] : [];
    if (!ends.length) return;
    autoWatch = new IntersectionObserver(es => { for (const x of es) { if (!x.isIntersecting) continue; const el = x.target; if (autoWatch) autoWatch.unobserve(el); if (!el.disabled) el.click(); } }, {root: $('#main'), rootMargin: '0px 0px 360px 0px'});
    ends.forEach(e => autoWatch.observe(e));
  }
  // v1.111: 결재 상태를 색만이 아니라 모양(아이콘)과 글자로도 구분하는 칩. 괄호 안 이름은 그룹웨어가 붙인 값을 그대로 보인다.
  const AP_ST_ICON = {going: 'clock', done: 'check', rejected: 'x', draft: 'doc'};
  function apStatusChip(info) {
    const k = R.AP_STATUS_KINDS.includes(info.kind) ? info.kind : 'wait';
    if (!info.label) return '<span class="muted" title="이 목록은 결재 상태를 알려 주지 않습니다">–</span>'; // 부서문서함처럼 상태 글자가 없으면 빈 칩 대신 대시
    return `<span class="ap-chip ap-c-${k}">${AP_ST_ICON[k] ? ic(AP_ST_ICON[k]) : ''}${esc(info.label)}</span>${info.who ? `<span class="ap-who muted">${esc(info.who)}</span>` : ''}`;
  }
  // 위젯 왼쪽 탭에 이미 건수가 보이는 메뉴는 빼고, 그 밖 그룹웨어 메뉴(임시보관·반려/회수 등) 건수만 작은 칩으로 보인다. 0건은 숨긴다.
  const AP_MENU_IN_TABS = new Set(['상신문서', '열람문서', '대기문서', '내접수문서', '부서대기문서', '배부대기문서', '발송대기문서']);
  const AP_MENU_PAGE = {'임시보관문서': 'UCA1010', '반려/회수문서': 'UCA1030', '예결문서': 'UCA2020', '완료문서': 'UCA2030', '발송진행문서': 'UCA3012', '부서진행문서': 'UCA3023', '배부진행문서': 'UCA3032'};
  function apMenuChips(counts) {
    const items = (counts || []).filter(c => c && c.count > 0 && !AP_MENU_IN_TABS.has(c.name) && !/^\d+$/.test(String(c.name)));
    return items.length ? `<span class="ap-mc" role="group" aria-label="그룹웨어 메뉴별 건수"><span class="ap-mcl">그룹웨어 현황</span>${items.map(c => { const t = `${esc(String(c.name).replace(/문서$/, ''))} <b>${c.count}</b>`, p = typeof natAp === 'function' && AP_MENU_PAGE[c.name]; return p ? `<button type="button" data-act="openUrl" data-url="${esc(GW.links.route(natAp(p)))}" data-title="${esc(c.name)}" title="${esc(`그룹웨어 ${c.name} ${c.count}건을 엽니다`)}">${t}</button>` : `<span title="${esc('그룹웨어 ' + c.name + ' ' + c.count + '건')}">${t}</span>`; }).join('')}</span>` : '';
  }
  function apStatusStrip(sum, pick, partial, extra = '') {
    const total = sum.total || 1;
    const seg = R.AP_STATUS_KINDS.filter(k => sum.count[k]).map(k => `<i class="ap-c-${k}" style="flex:${sum.count[k]} 1 0" title="${R.AP_STATUS_NAME[k]} ${sum.count[k]}건"></i>`).join('') + (sum.count.other ? `<i class="ap-c-wait" style="flex:${sum.count.other} 1 0"></i>` : '');
    const label = R.AP_STATUS_KINDS.filter(k => sum.count[k]).map(k => `${R.AP_STATUS_NAME[k]} ${sum.count[k]}건`).join(', ');
    const it = (k, n, c) => [k, n, c, {pre: k !== 'all' && AP_ST_ICON[k] ? `<span class="ap-dot ap-c-${k}"></span>` : ''}];
    return `<div class="ap-sum"><div class="ap-bar" role="img" aria-label="${esc('불러온 ' + sum.total + '건 중 ' + label)}">${seg}</div>${segBar('결재 상태로 거르기', 'apStatus', [it('all', '전체', sum.total), ...R.AP_STATUS_KINDS.filter(k => sum.count[k]).map(k => it(k, R.AP_STATUS_NAME[k], sum.count[k]))], pick, {tabs: true})}${partial ? '<span class="muted ap-part">불러온 문서 기준 · 스크롤하면 이어서 불러옵니다</span>' : ''}${extra}</div>`;
  }
  // 부서문서함에는 결재 상태가 하나뿐이라 진행 막대는 생산문서·접수문서 비율으로 보인다(거르기 값은 prod·recv).
  const AP_FLAGS = [['prod', '생산문서', 'done'], ['recv', '접수문서', 'going']];
  const apFlagOf = d => d.flag === '접수문서' ? 'recv' : 'prod';
  function apFlagStrip(docs, pick, partial, extra = '') {
    const count = {prod: 0, recv: 0};
    for (const d of docs) count[apFlagOf(d)]++;
    const kinds = AP_FLAGS.filter(([k]) => count[k]);
    const seg = kinds.map(([k, n, c]) => `<i class="ap-c-${c}" style="flex:${count[k]} 1 0" title="${n} ${count[k]}건"></i>`).join('');
    const it = (k, n, c, cls) => [k, n, c, {pre: cls ? `<span class="ap-dot ap-c-${cls}"></span>` : ''}];
    return `<div class="ap-sum"><div class="ap-bar" role="img" aria-label="${esc('불러온 ' + docs.length + '건 중 ' + kinds.map(([k, n]) => n + ' ' + count[k] + '건').join(', '))}">${seg}</div>${segBar('문서 구분으로 거르기', 'apStatus', [it('all', '전체', docs.length), ...kinds.map(([k, n, c]) => it(k, n, count[k], c))], pick, {tabs: true})}${partial ? '<span class="muted ap-part">불러온 문서 기준 · 스크롤하면 이어서 불러옵니다</span>' : ''}${extra}</div>`;
  }
  const srchPeriod = l => l && l.from && l.to ? `조회 기간 ${approvalDate(l.from)} ~ ${approvalDate(l.to)}` : '';
  function vApproval() {
    const lists = S.a.approval.lists, counts = S.a.approval.counts;
    const workflow = [['pending', '결재 대기'], ['myReceipt', '내 접수 대기'], ['deptWaiting', '부서 접수 대기'], ['distWaiting', '배부 대기'], ['sendWaiting', '발송 대기']];
    const history = [['submitted', '내 상신문서'], ['viewing', '열람문서'], ['departmentDocs', '부서문서함']];
    const tabs = [...workflow, ...history];
    const isWorkflow = workflow.some(([k]) => k === S.apTab);
    // Automatically select the first tab that has documents if the active tab is empty
    // (사용자가 탭을 직접 고른 뒤에는 0건이어도 그 탭을 그대로 보여 준다)
    if (!S.apTabPinned && isWorkflow && lists[S.apTab] && !lists[S.apTab].error && !lists[S.apTab].docs.length) {
      const firstWithDocs = workflow.find(([k]) => lists[k] && !lists[k].error && lists[k].docs.length > 0);
      if (firstWithDocs) S.apTab = firstWithDocs[0];
      // 처리할 문서가 하나도 없다고 확인됐을 때만 내 상신문서로 연다(못 읽은 목록이 있으면 대기 탭에 남아 오류를 보여 준다)
      else if (workflow.every(([k]) => !lists[k] || (!lists[k].error && !lists[k].docs.length))) S.apTab = 'submitted';
    }
    const isDept = S.apTab === 'departmentDocs', q = apQueryOf(S.apTab), serverTab = AP_SERVER.includes(S.apTab), searching = apActive(S.apTab);
    const l = apList(S.apTab);
    const more = S.apMore[S.apTab] || [];
    const allDocs = l && !l.error ? [...l.docs, ...more] : [];
    // v1.111: 상태가 둘 이상 섞인 목록(내 상신문서 등)은 결재중·결재완료·반려 건수를 막대와 거르기 단추로 보인다. 접수·배부 대기 목록은 단계 글자 그대로 둔다.
    const stView = !AP_STATUS[S.apTab];
    const stSum = stView ? R.approvalStatusSummary(allDocs) : null;
    const stPick = stSum && stSum.multi && (S.apStatus || {})[S.apTab] && stSum.count[(S.apStatus || {})[S.apTab]] ? (S.apStatus || {})[S.apTab] : 'all';
    const flagSum = isDept && allDocs.some(d => apFlagOf(d) === 'recv') && allDocs.some(d => apFlagOf(d) === 'prod');
    const flagPick = isDept && flagSum && ['prod', 'recv'].includes((S.apStatus || {})[S.apTab]) ? S.apStatus[S.apTab] : 'all';
    let docs = isDept ? (flagPick === 'all' ? allDocs : allDocs.filter(d => apFlagOf(d) === flagPick)) : stPick === 'all' ? allDocs : allDocs.filter(d => R.approvalStatus(d).kind === stPick);
    if (q && !serverTab) docs = docs.filter(d => apMatch(d, q));
    const otherQueueUnknown = workflow.some(([k]) => !lists[k] || lists[k].error);
    const withRec = ['distWaiting', 'deptWaiting'].includes(S.apTab);
    const side = S.apTab === 'distWaiting' ? 'dist' : 'dept';
    const hist = S.routing?.[side] || [], failed = S.routing?.failed?.includes(side);
    const target = S.apTab === 'distWaiting' ? 'toDept' : 'toEmp';
    const roleMine = {distWaiting: S.settings.roles?.distributor, deptWaiting: S.settings.roles?.deptReceiver, sendWaiting: S.settings.roles?.sender}[S.apTab];
    const stalled = S.apTab === 'submitted' && typeof R.stalledSubmitted === 'function' ? new Map(R.stalledSubmitted(docs, new Date(), {holidays: S.raw?.data?.schedule?.holidays}).map(x => [x.docId, x.age])) : null;
    if (typeof natPicks === 'function') natPicks(S.apTab, docs.map(d => d.docId));
    const rows = docs.map(d => {
      const title = (R.cleanTitle ? R.cleanTitle(d.title) : d.title) || '(제목 없음)';
      const verb = roleMine === false ? '원래 화면 보기' : AP_VERB[S.apTab];
      const rec = withRec && !failed && hist.length ? R.recommendRouting(d, hist, {target, limit: 2}) : Object.assign([], {group: null});
      const recHtml = !withRec ? '' : !S.routing || failed ? (failed || routingFailedRecently() ? '<span class="muted">이력을 읽지 못함</span>' : '<span class="spin"></span>') : rec.group && rec.group.targets.length >= 2 ? `<b>${rec.group.targets.length}곳 함께</b><div class="muted">${esc(rec.group.targets.slice(0, 3).join(', '))}${rec.group.targets.length > 3 ? ' 외' : ''}</div>` : rec.length ? rec.map(r => `<div class="nowrap">${esc(r.name)} <span class="muted" title="비슷한 문서 ${r.of}건 가운데 ${r.count}건을 이곳에 배부·접수">· ${r.of}건 중 ${r.count}건</span></div>`).join('') : '<span class="muted">비슷한 이력 없음</span>';
      const docPrefix = (String(d.docNo || '').match(/^([가-힣A-Za-z0-9()]+?)-\d+/) || [])[1] || '';
      const senderDisp = isDept ? (d.flag === '접수문서' && d.sender ? `${d.sender} → ${d.drafter || d.drafterDept || ''}` : [d.drafter, d.drafterDept].filter(Boolean).join(' · ')) : [d.sendDept, d.sender && d.sender !== d.sendDept ? d.sender : '', docPrefix && docPrefix !== d.sender && docPrefix !== d.sendDept ? docPrefix : ''].filter(Boolean).join(' · ') || d.drafter || d.drafterDept || '';
      const stI = stView ? R.approvalDisplayStatus(d) : null;
      const age = stalled && stI && stI.kind === 'going' ? stalled.get(d.docId) : 0;
      const stHtml = (stI ? apStatusChip(stI) : esc(AP_STATUS[S.apTab] || d.status)) + (age ? `<span class="ap-who muted" title="근무일 기준">올린 지 ${+age}일</span>` : '');
      return `<tr class="click ${stI ? 'ap-k-' + stI.kind : ''} ${S.sel && S.sel.type === 'doc' && S.sel.docId === d.docId ? 'sel' : ''}" data-act="selDoc" data-kind="${S.apTab}" data-id="${esc(d.docId)}" tabindex="0"><td class="nat-td">${typeof natPickHtml === 'function' ? natPickHtml(d.docId, title) : ''}</td><td><div style="font-weight:700">${esc(title)}</div><div class="muted">${d.unread ? '<span class="unseen">아직 안 봄</span>' : ''}${esc(d.docNo) || '문서번호 없음'}${S.apTab === 'submitted' && d.form === '접수문서' ? ' · 내가 접수한 문서' : ''}${d.attachments ? ` · 첨부 ${d.attachments}` : ''}</div><div class="muted ap-narrow">${senderDisp ? esc(senderDisp) + ' · ' : ''}${stHtml}</div></td><td class="ap-from">${esc(senderDisp) || '–'}</td><td class="nowrap ap-st">${stHtml}</td>${withRec ? `<td class="ap-rec">${recHtml}</td>` : ''}<td class="nowrap">${esc(approvalDate(d.date))}</td><td class="nowrap ap-go${roleMine === false || !isWorkflow ? ' quiet' : ''}"><button class="btn sm ${roleMine === false || ['submitted', 'viewing', 'departmentDocs'].includes(S.apTab) ? '' : 'primary'}" data-act="apOpen" data-kind="${S.apTab}" data-id="${esc(d.docId)}" aria-label="${esc(`${verb}: ${title}${d.docNo ? ' · ' + d.docNo : ''}`)}">${verb}</button></td></tr>`;
    }).join('');
    const total = l ? (l.total ?? l.docs.length) : 0;
    const moreFail = S.apFail?.[S.apTab];
    const note = roleMine === false ? `<div class="box" style="margin:0 0 12px">이 목록은 설정상 <b>참고</b>(부서 담당자가 처리)로 분류되어 그룹웨어 처리·확인 목록에는 나오지 않습니다. 내 업무라면 <a class="btn sm" data-act="view" data-v="settings">설정에서 바꾸기</a></div>` : '';
    const tabGroup = (label, items) => `<div class="tg"><b>${label}</b>${segBar(label, 'apTab', items.map(([k, n]) => { const c = lists[k], cnt = c && !c.error ? c.total ?? c.docs.length : '?', hot = k === 'myReceipt' && Number(cnt) > 0; return [k, n, cnt, hot ? {cls: 'hot', title: '내 접수 대기 ' + cnt + '건'} : {}]; }), S.apTab, {tabs: true})}</div>`;
    // 건수는 조회 기간 안의 값이다(기본 최근 92일). 기간을 밝혀 두어 부서문서함 같은 큰 목록의 총건수를 전체로 오해하지 않게 한다.
    const period = srchPeriod(l);
    const condN = Object.keys(apConds(S.apTab)).length;
    const searchTools = `<label class="ap-q"><input class="inp" id="apQuery" aria-label="문서 찾기" type="search" value="${esc(q)}" maxlength="100" autocomplete="off" placeholder="${serverTab ? '키워드로 찾기 (제목·내용, Enter)' : '불러온 문서에서 찾기 (제목·번호·기안자)'}"></label>${serverTab ? `<button class="btn sm ${S.apFOpen || condN ? 'on' : ''}" data-act="apFToggle" aria-expanded="${!!S.apFOpen}" aria-controls="apFPanel">${ic('search')}상세검색${condN ? ` <span class="c">${condN}</span>` : ''}</button>` : ''}`;
    const found = l && l.loading ? '찾는 중…' : `${(serverTab ? (l && l.total != null ? l.total : docs.length) : docs.length)}건`;
    const qNote = searching || (q && !serverTab) ? `<div class="muted ap-qnote" role="status"><span class="ap-qc">${serverTab ? esc(apCondText(S.apTab)) + ' · 그룹웨어 ' + (isDept ? '부서문서함' : '상신문서') + ' 전체에서' : '“' + esc(q) + '” 불러온 문서 중'}</span> <b>${found}</b>${serverTab ? '<button class="btn sm" data-act="apFToggle">조건 바꾸기</button><button class="btn sm" data-act="apFReset">검색 지우기</button>' : '<button class="btn sm" data-act="apQClear">검색 지우기</button>'}</div>` : '';
    const emptyMsg = searching || q ? (q && !serverTab && allDocs.length < total ? `불러온 ${allDocs.length}건 중에는 없습니다 · 나머지 ${total - allDocs.length}건을 이어서 불러오며 찾습니다` : '검색 결과가 없습니다') : allDocs.length && !isDept && stPick !== 'all' ? `불러온 목록에 ${esc(R.AP_STATUS_NAME[stPick])} 문서가 없습니다` : allDocs.length && isDept && flagPick !== 'all' ? '불러온 목록에 이 구분의 문서가 없습니다' : total ? '문서를 아직 표시하지 못했습니다' : '조회 범위에 문서가 없습니다';
    return `${pgh('결재·메일', period, `${searchTools}${docs.length && isWorkflow && roleMine !== false ? `<button class="btn sm primary" data-act="focusList">${ic('play')}이 목록 하나씩 처리</button>` : ''}`)}
<div class="ap-head"><div class="bar">${tabGroup('처리 대기', workflow)}${tabGroup('상신·열람 내역', history)}</div>
${isDept && flagSum ? apFlagStrip(allDocs, flagPick, allDocs.length < total, apMenuChips(counts)) : stSum && stSum.multi && !isDept ? apStatusStrip(stSum, stPick, allDocs.length < total, apMenuChips(counts)) : apMenuChips(counts) ? `<div class="ap-sum">${apMenuChips(counts)}</div>` : ''}</div>
${serverTab && S.apFOpen ? apFPanel(S.apTab) : ''}
${note}
${qNote}
${typeof natLine === 'function' ? natLine(S.apTab) : ''}
${l && l.loading ? `<div class="list"><div class="empty" role="status"><span class="spin"></span> ${isDept ? '부서문서함' : '상신문서'}에서 찾는 중…</div></div>` : !l || l.error ? `<div class="box errb" role="status">${esc(l?.message || '이 결재 목록을 읽지 못했습니다.')} <button class="btn sm" data-act="${searching ? 'apFToggle' : 'refresh'}">${searching ? '조건 바꾸기' : '다시 시도'}</button></div>` : docs.length ? `<table class="apt"><tr><th class="nat-td">${typeof natBox === 'function' ? natBox('', docs.every(d => NAT.ids.has(d.docId)), '보이는 문서 모두 고르기') : ''}</th><th>제목</th><th class="ap-from">보낸 곳·기안</th><th class="ap-st">상태</th>${withRec ? `<th class="ap-rec" title="최근 180일 동안 제목 주제가 비슷한 문서가 어디로 갔는지 센 값">비슷한 문서 배부처</th>` : ''}<th>${AP_DATES[S.apTab] || '문서 일자'}</th><th><span class="vh">열기</span></th></tr>${rows}</table>` : `<div class="list"><div class="empty"><b>${esc((tabs.find(t => t[0] === S.apTab) || [])[1] || '')} ${emptyMsg}</b>${isWorkflow && otherQueueUnknown ? '<p>다른 처리 목록 중 일부를 확인할 수 없습니다.</p>' : ''}</div></div>`}
${l && !l.error && (allDocs.length < total || (l.total == null && moreFail === true)) ? moreFail === 'end' ? `<div class="acts ap-end muted" id="apMoreEnd">더 불러올 문서가 없습니다 · ${allDocs.length}/${total}건</div>` : moreFail ? `<div class="acts ap-end" id="apMoreEnd"><button class="btn" data-act="apMore">다시 불러오기${l.total == null ? '' : ` (${allDocs.length}/${total})`}</button></div>` : `<div class="acts ap-end muted" id="apMoreEnd" data-auto="1" role="status">${S.apBusy[S.apTab] ? '<span class="spin"></span> 이어서 읽는 중… ' : '아래로 내리면 이어서 불러옵니다 · '}${allDocs.length}/${total}건</div>` : ''}`;
  }

  // ----- 메일 -----
  const mailRefKey = (box, uid) => JSON.stringify([String(box || ''), String(uid || '')]);
  // The legacy event handler selects by uid only. Fail closed on conflicting boxes
  // until the detail/event pipeline accepts a full MailRef.
  function mailSearchSelectable(x, items) {
    return !!x.uid && !items.some(y => y.uid === x.uid && mailRefKey(y.box, y.uid) !== mailRefKey(x.box, x.uid));
  }
  const cleanPreview = p => String(p || '').replace(/대용량 파일첨부[\s\S]*?보관\)/, '').replace(/\s+/g, ' ').trim().replace(/(?<!\d)(01[016789]|0[2-6]\d?|070)[-. ]?(\d{3,4})[-. ]?(\d{4})(?!\d)/g, (m, a, b, c) => a + '-' + '*'.repeat(b.length) + '-' + c);
  function mailDateValue(value) {
    const s = String(value || '').trim();
    const m = s.match(/^(\d{4})\s*(?:[-./]|년)\s*(\d{1,2})\s*(?:[-./]|월)\s*(\d{1,2})(?:\s*일)?(?:[ T,]+(?:(오전|오후|AM|PM)\s*)?(\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*$/i);
    if (m) {
      const [, ys, ms, ds, meridiem, hs = '0', mins = '0', ss = '0'] = m;
      const y = Number(ys), month = Number(ms), day = Number(ds), minute = Number(mins), second = Number(ss);
      let hour = Number(hs);
      if (meridiem) { if (hour < 1 || hour > 12) return null; hour = (hour % 12) + (/오후|PM/i.test(meridiem) ? 12 : 0); }
      if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return null;
      const at = Date.UTC(y, month - 1, day, hour, minute, second), d = new Date(at);
      return d.getUTCFullYear() === y && d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? at : null;
    }
    const rfc = s.match(/^(?:[A-Za-z]{3},\s*)?(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([+-])(\d{2})(\d{2})|GMT|UTC)?$/i);
    if (!rfc) return null;
    const months = {jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11};
    const [, ds, mon, ys, hs, mins, ss = '0', sign, zhs = '0', zms = '0'] = rfc, y = Number(ys), month = months[mon.toLowerCase()], day = Number(ds), hour = Number(hs), minute = Number(mins), second = Number(ss), zoneHour = Number(zhs), zoneMinute = Number(zms);
    if (month === undefined || day < 1 || hour > 23 || minute > 59 || second > 59 || zoneHour > 23 || zoneMinute > 59) return null;
    const local = Date.UTC(y, month, day, hour, minute, second), d = new Date(local);
    if (d.getUTCFullYear() !== y || d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
    const offset = (zoneHour * 60 + zoneMinute) * 60000;
    return local + (sign === '+' ? -offset : sign === '-' ? offset : 0);
  }
  function sortMailNewest(records) {
    return records.map((mail, index) => ({mail, index, at: mailDateValue(mail.date)})).sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity) || a.index - b.index).map(x => x.mail);
  }
  function mailWhen(value) { return mailDateValue(value) === null ? '날짜 확인 불가' : shortWhen(value); }
  function mailSnapshot() {
    const raw = S.raw, m = raw?.data?.mail, st = raw?.status?.mail, keys = new Set();
    const valid = !S.error && !raw?.sessionExpired && st?.ok !== false && !st?.error && Array.isArray(m?.inbox?.records) && Array.isArray(m?.otherUnseen);
    const rows = valid ? [...m.inbox.records, ...m.otherUnseen].filter(x => {
      if (!x || x.gone) return false;
      if (!x.uid || !x.box) return true;
      const key = JSON.stringify([x.box, x.uid]);
      if (keys.has(key)) return false;
      keys.add(key); return true;
    }) : [];
    return {rows, unread: valid && !m.partial ? rows.filter(x => !x.seen).length : null};
  }
  function openUnreadMail() {
    S.mailFilter = 'unread'; S.mailFilterAuto = true; S.mailSearch.seq = (S.mailSearch.seq || 0) + 1;
    Object.assign(S.mailSearch, {kw: '', res: null, err: '', busy: false}); go('mail');
  }
  function vMail() {
    const m = S.a.mail;
    const snapshot = mailSnapshot(), all = sortMailNewest(snapshot.rows);
    const actKeys = new Map(S.a.actions.filter(x => x.type === 'mail').map(x => [mailRefKey(x.ref.box, x.ref.uid), x]));
    // v1.65: 메일 화면은 안 읽은 메일이 있으면 '안 읽음'으로, 없으면 '최근 전체'로 시작한다(자료가 읽힌 첫 화면에서 정하고, 그 뒤 읽어도 목록이 갑자기 바뀌지 않게 고정).
    if (S.mailFilterAuto && (snapshot.rows.length || snapshot.unread != null)) { S.mailFilter = snapshot.rows.some(x => !x.seen) ? 'unread' : 'all'; S.mailFilterAuto = false; }
    const f = S.mailFilter;
    const isAd = x => typeof R.isNoiseMail === 'function' && R.isNoiseMail(x);
    const adUnread = all.filter(x => !x.seen && isAd(x)).length;
    const rows = all.filter(x => f === 'all' || (f === 'unread' && !x.seen) || (f === 'todo' && actKeys.has(mailRefKey(x.box, x.uid)) && isMine(actKeys.get(mailRefKey(x.box, x.uid)))) || (f === 'attach' && (x.attach || /대용량 파일첨부/.test(x.preview))) || (f === 'other' && x.box !== 'INBOX') || (f === 'ads' && isAd(x)));
    const sr = S.mailSearch.res;
    if (f !== 'receipt' && typeof natPicks === 'function') { natPicks('mail', rows.map(x => x.uid)); NAT.away = [...NAT.ids].some(id => (findMail('', id) || {}).box !== 'INBOX'); }
    const rowHtml = x => { const a = actKeys.get(mailRefKey(x.box, x.uid)); const st = a ? stateOf(a) : ''; const att = x.attach || /대용량 파일첨부/.test(x.preview); return `<div class="row ${S.sel && S.sel.type === 'mail' && S.sel.box === x.box && S.sel.uid === x.uid ? 'sel' : ''}" role="listitem" tabindex="0" data-act="selMail" data-box="${esc(x.box)}" data-uid="${esc(x.uid)}" style="grid-template-columns:auto minmax(112px,160px) minmax(0,1fr) auto">${typeof natPickHtml === 'function' ? natPickHtml(x.uid, x.subject || '제목 없음') : ''}<div style="${x.seen ? '' : 'font-weight:800'}">${x.seen ? '' : '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--accent);margin-right:6px"></span>'}${esc(x.from)}</div><div class="mn"><div class="t" style="${x.seen ? 'font-weight:600' : ''}">${esc(x.subject || '(제목 없음)')}</div><div class="hl">${a && st !== 'info' ? `<span class="bdg ${st}">${STATE_NAME[st]}</span>` : ''}${att ? `<span class="bdg tag">${ic('clip')}첨부</span>` : ''}${x.box !== 'INBOX' ? `<span class="bdg tag">${esc(x.box)}</span>` : ''}<span class="muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1 1 auto">${esc(cleanPreview(x.preview).slice(0, 140))}</span></div></div><div class="w">${esc(mailWhen(x.date))}</div></div>`; };
    // v1.9.0: 광고·뉴스레터로 보이는 메일은 맨 아래 접힌 묶음으로(안 읽음이어도 업무 메일보다 위에 오지 않게).
    const work = f === 'ads' ? rows : rows.filter(x => !isAd(x)), ads = f === 'ads' ? [] : rows.filter(isAd);
    const listHtml = rows.length ? `${work.length ? `<div class="list" role="list">${work.map(rowHtml).join('')}</div>` : ''}${ads.length ? `<details class="mail-ads"${work.length ? '' : ' open'}><summary>광고·소식으로 보이는 메일 ${ads.length}통${ads.some(x => !x.seen) ? ` (안 읽음 ${ads.filter(x => !x.seen).length})` : ''}</summary><div class="list" role="list">${ads.map(rowHtml).join('')}</div></details>` : ''}` : `<div class="list"><div class="empty"><b>최근 조회 범위에 조건에 맞는 메일이 없습니다</b></div></div>`;
    return `${pgh('결재·메일', `${snapshot.unread == null ? '확인된 ' : ''}처리할 메일 ${S.a.actions.filter(x => x.type === 'mail' && isMine(x)).length}통 · 최근 조회분 안 읽음 ${snapshot.unread == null ? '확인 불가' : snapshot.unread + '통' + (adUnread ? `(광고성 ${adUnread})` : '')}`, `<button class="btn sm primary" data-act="openUrl" data-url="${esc(GW.links.compose('plain'))}" data-title="새 메일 쓰기">${ic('plus')}새 메일</button>`)}
<p class="muted lean-note">최근 조회 범위: 받은메일함의 최근 메일${snapshot.unread == null && !all.length ? '' : ` ${all.filter(x => x.box === 'INBOX').length}통`}과 다른 메일함의 조회된 안 읽은 메일을 합칩니다. 전체 보관 메일은 그룹웨어 또는 검색에서 확인하세요.</p>
${typeof mailQuotaHtml === 'function' ? mailQuotaHtml() : ''}
<div class="bar">${segBar('최근 조회 메일 거르기', 'mailFilter', [['all', '최근 전체'], ['todo', '처리할 메일'], ['unread', '안 읽음'], ['attach', '첨부 있음'], ['other', '다른 메일함'], ['ads', '광고·소식만'], ['receipt', '수신확인']], f, {tabs: true})}
<input class="inp grow" id="mailq" placeholder="메일 본문까지 검색 후 Enter" value="${esc(S.mailSearch.kw)}" aria-label="메일 검색">${S.mailSearch.busy ? '<span class="spin"></span><button class="btn sm" data-act="clearMailSearch">검색 취소</button>' : ''}</div>
${S.mailSearch.err ? `<div class="box errb" role="alert">${esc(S.mailSearch.err)}</div>` : ''}
${sr ? `<h2>"${esc(sr.keyword)}" 검색 결과 ${sr.groups.mail?.total ?? 0}건 · ${(sr.groups.mail?.items || []).length}건 표시 <button class="btn sm ghost" data-act="clearMailSearch">${ic('x')}지우기</button></h2><div class="list">${(sr.groups.mail?.items || []).map(x => `<div class="row" ${mailSearchSelectable(x, sr.groups.mail.items) ? 'tabindex="0" data-act="selMailSearch"' : 'aria-disabled="true" title="메일 식별자가 불명확합니다. 그룹웨어 메일함에서 확인하세요."'} data-uid="${esc(x.uid)}" style="grid-template-columns:minmax(112px,160px) minmax(0,1fr) auto"><div>${esc(x.from)}</div><div class="mn"><div class="t">${hl(x.subject || '(제목 없음)', sr.keyword)}${mailSearchSelectable(x, sr.groups.mail.items) ? '' : ' · 식별 확인 필요'}</div><div class="fx">${hl(x.snippet, sr.keyword)}</div></div><div class="w">${esc(shortWhen(x.date))}</div></div>`).join('') || '<div class="empty"><b>결과가 없습니다</b>다른 단어로 찾아보세요.</div>'}</div>${mailSearchMoreHtml(sr)}` : ''}
${f === 'receipt' && typeof mailReceiptHtml === 'function' ? `<div id="mailRc">${mailReceiptHtml()}</div>` : `<h2>최근 메일 · 최신순 <span class="muted u-fs-12px">조회된 ${rows.length}건</span></h2>
${snapshot.unread == null ? '<p role="status">메일함 일부를 확인할 수 없습니다. 새로 고침 후 다시 확인하세요.</p>' : ''}
${rows.length && typeof natLine === 'function' ? `<div class="nat-row">${natBox('', rows.every(x => NAT.ids.has(x.uid)), '보이는 메일 모두 고르기')}${natLine('mail')}</div>` : ''}
${snapshot.unread == null && !rows.length ? '' : listHtml}
<p class="muted u-mt-12px">메일 목록을 보는 것만으로는 읽음 처리되지 않습니다.</p>`}`;
  }
  async function runMailSearch(kw) {
    const st = S.mailSearch, owner = currentKey;
    const seq = st.seq = (st.seq || 0) + 1;
    const valid = () => owner === currentKey && S.mailSearch === st && st.seq === seq && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    kw = String(kw ?? '').trim();
    st.kw = kw; st.res = null; st.err = ''; st.busy = false; st.page = 1; st.exhausted = false; st.moreErr = false; st.moreBusy = false;
    if (kw.length < 2) { toast('검색어를 두 글자 이상 입력하세요.'); if (S.view === 'mail') renderMain(); return; }
    st.busy = true; if (S.view === 'mail') renderMain();
    try {
      const r = await GW.search(kw, {types: ['mail'], pageSize: 20});
      if (!valid()) return;
      const g = r?.groups?.mail;
      if (g?.error) throw new Error(g.message || '메일 검색에 실패했습니다.');
      if (!g || !Array.isArray(g.items)) throw new Error('메일 검색 응답을 확인하지 못했습니다.');
      st.res = {...r, keyword: kw};
    } catch (e) { if (valid()) { st.err = String(e.message || e).slice(0, 160); toast('메일을 검색하지 못했습니다: ' + st.err); } }
    finally { if (valid()) { st.busy = false; if (S.view === 'mail') renderMain(); } }
  }
  // v1.151 메일 검색은 20건에서 끝났다('N건 중 20건 표시'인데 더 볼 길이 없음). 찾기 화면처럼 아래로 내리면 20건씩 이어서 불러온다.
  function mailSearchMoreHtml(sr) {
    const st = S.mailSearch, g = sr && sr.groups && sr.groups.mail; if (!g || !Array.isArray(g.items)) return '';
    const can = !st.exhausted && (g.total == null ? g.items.length >= 20 : g.total > g.items.length);
    if (!can) return '';
    return `<div class="acts ap-end"><button class="btn sm ghost" data-act="mailSearchMore" ${st.moreErr ? '' : 'data-auto-more="1" '}${st.moreBusy ? 'disabled' : ''}>${st.moreBusy ? '<span class="spin"></span> 불러오는 중…' : st.moreErr ? '다시 불러오기' : '아래로 내리면 이어서 불러옵니다'}</button></div>`;
  }
  async function mailSearchMore() {
    const st = S.mailSearch, owner = currentKey, sr = st.res, g = sr && sr.groups && sr.groups.mail, seq = st.seq;
    if (!g || st.busy || st.moreBusy || st.exhausted) return;
    const valid = () => owner === currentKey && S.mailSearch === st && st.seq === seq && (typeof getUserKey !== 'function' || getUserKey() === owner);
    const page = (st.page || 1) + 1;
    st.moreBusy = true; st.moreErr = false;
    const mb = $('[data-act="mailSearchMore"]'); if (mb) { mb.disabled = true; mb.innerHTML = '<span class="spin"></span> 불러오는 중…'; }
    try {
      const r = await GW.search(sr.keyword, {types: ['mail'], pageSize: 20, page});
      if (!valid()) return;
      const n = r && r.groups && r.groups.mail;
      if (!n || n.error || !Array.isArray(n.items)) throw new Error((n && n.message) || '다음 메일을 불러오지 못했습니다.');
      const seen = new Set(g.items.map(x => x.uid + '|' + x.subject)), add = n.items.filter(x => !seen.has(x.uid + '|' + x.subject));
      if (!add.length) st.exhausted = true;
      g.items = [...g.items, ...add]; st.page = page;
    } catch (e) { if (valid()) { st.moreErr = true; toast(String(e.message || e).slice(0, 100)); } }
    finally { if (owner === currentKey && S.mailSearch === st) { st.moreBusy = false; if (valid() && S.view === 'mail') renderMain(); } }
  }
  // 다른 영역이 결재함 탭을 고를 때 쓰는 창구(R2: S.apTab 은 결재·메일 영역만 바꾼다). 고른 탭은 빈 목록이어도 유지한다.
  function approvalSetTab(tab) { S.apTab = tab; S.apTabPinned = true; S.apFOpen = false; }
