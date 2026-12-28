// GW 비서 · 통합검색
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  async function loadCaseFlow(q) {
    const box = $('#caseFlow');
    if (!q || !box) { if (q) { S.search.kw = q; runSearch(['doc', 'mail']); } return; }
    box.innerHTML = '<div class="box"><span class="spin"></span> 관련 사안(결재문서·메일) 흐름을 묶는 중…</div>';
    try {
      const r = await GW.search(q, {types: ['doc', 'mail'], pageSize: 6});
      const items = [
        ...(r.groups?.doc?.items || []).map(x => ({kind: '결재', title: x.title, sub: x.docNo || x.drafter || '', date: String(x.date || '').slice(0, 10), url: x.url || ''})),
        ...(r.groups?.mail?.items || []).map(x => ({kind: '메일', title: x.subject, sub: x.from || '', date: String(x.date || '').slice(0, 10), url: '', uid: x.uid || '', box: x.box || ''})),
      ].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8);
      // 못 읽은 쪽은 '없음'으로 보이지 않게 따로 알린다.
      const failed = [r.groups?.doc?.error && '결재문서를', r.groups?.mail?.error && '메일을'].filter(Boolean);
      const warn = failed.map(t => `<div class="box warn" role="alert">${t} 읽지 못했습니다. 잠시 뒤 다시 눌러 주세요.</div>`).join('');
      const none = failed.length > 1 ? '' : `<div class="muted u-mt-4px">${failed.length ? (r.groups?.doc?.error ? '메일에서는 ' : '결재문서에서는 ') : ''}연결된 사안 문서를 찾지 못했습니다.</div>`;
      box.innerHTML = `<div class="box tip"><b>관련 사안 흐름</b> <span class="muted">“${esc(q)}” 기준 ${items.length}건</span>${items.length ? items.map(it => `<div class="trow"><span><span class="bdg tag">${esc(it.kind)}</span> ${esc(it.title)}${it.sub ? ` <span class="muted">(${esc(it.sub)})</span>` : ''}</span><span class="muted nowrap">${esc(it.date)}${it.url ? ` <button class="btn sm ghost" data-act="openUrl" data-url="${esc(it.url)}" data-title="${esc(it.title)}">열기</button>` : it.uid ? ` <button class="btn sm ghost" data-act="selMail" data-uid="${esc(it.uid)}" data-box="${esc(it.box || 'INBOX')}">열기</button>` : ''}</span></div>`).join('') : none}${warn}</div>`;
    } catch (e) { box.innerHTML = `<div class="box warn">사안 흐름을 읽지 못했습니다: ${esc(e.message)}</div>`; }
  }

  // ----- 통합검색 -----
  const cleanSnip = t => String(t || '').replace(/^[\s\S]{0,80}?수신자[\s\S]{0,160}?제목\s*/, '').replace(/\s+/g, ' ').trim();
  const periodFrom = (p, now = new Date()) => { const n = Number(p); if (!p || !Number.isFinite(n)) return ''; const [ky, km, kd] = R.kstNow(now).date.split('-').map(Number), t = new Date(Date.UTC(ky, km - 1 - n, 1)), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1; return `${y}${String(m).padStart(2, '0')}${String(Math.min(kd, new Date(Date.UTC(y, m, 0)).getUTCDate())).padStart(2, '0')}`; };
  let searchSeq = 0;
  const searchDateText = d => String(d).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  const searchTypeLabel = type => type === 'doc' ? '결재문서' : type === 'mine' ? '내 할 일' : GW.searchLabels[type] || type;
  // 일정은 처음부터 찾을 곳에 넣는다(그룹웨어 색인에서 지난 일정까지 찾는다). 검색 상태는 계정마다 새로 만들어지므로 한 번만 보정한다.
  const searchInit = s => { if (!s.init) { s.init = true; if (!s.types.includes('schedule')) s.types = [...s.types, 'schedule']; } return s; };
  // 내 할 일: 그룹웨어 색인에 없는, GW 비서가 읽어 둔 ToDo(끝낸 일 전부 포함). 끄려면 '내 할 일' 칩을 누른다.
  const mineOn = s => !s.noMine;
  function mineFind(kw, limit = 200) {
    if (typeof TD !== 'object' || !Array.isArray(TD.list)) return null;
    const m = R.localFind({todos: TD.list, q: kw, limit});
    return {...m, stale: !!TD.err || !!TD.cached, partial: TD.complete === false};
  }
  async function mineSearchRun(kw) {
    try {
      if (typeof todoGwOk === 'function' && typeof todoLoad === 'function' && typeof TD === 'object' && !TD.list && todoGwOk()) await todoLoad();
      return mineFind(kw) || {error: '할 일 목록을 아직 조회하지 못해 찾지 못했습니다. 할 일 화면에서 새로 조회한 뒤 다시 찾아 주세요.'};
    } catch (e) { return {error: '할 일을 찾지 못했습니다: ' + String(e && e.message || e).slice(0, 80)}; }
  }
  const searchTotal = g => (g.reliableTotal === undefined ? g.total : g.reliableTotal) ?? null;
  const searchCanPage = g => !g.error && !g.exhausted && (searchTotal(g) == null ? g.items.length > 0 : searchTotal(g) > g.items.length);
  function carrySearchInputs(from, to) {
    if (!(from === 'search' && to === 'docs' || from === 'docs' && to === 'search')) return;
    const src = from === 'search' ? S.search : dfState(), dst = to === 'search' ? S.search : dfState();
    src.kw = $(from === 'search' ? '#sq' : '#dfq')?.value ?? src.kw;
    src.period = $(from === 'search' ? '#speriod' : '#dfPeriod')?.value ?? src.period;
    dst.kw = src.kw; dst.period = src.period;
  }
  function searchFromInputs() {
    const q = $('#sq'), p = $('#speriod');
    if (q) S.search.kw = q.value.trim();
    if (p) S.search.period = p.value;
    return runSearch();
  }
  function vSearch() {
    const s = searchInit(S.search), res = s.res;
    const types = Object.keys(GW.searchLabels).filter(k => k !== 'note');
    const group = (type, render) => {
      const g = res?.groups?.[type]; if (!g) return '';
      const n = searchTotal(g), count = g.items.length;
      return `<h2>${esc(searchTypeLabel(type))} <span class="muted">${g.error ? '조회 실패' : n == null ? `${count}건 확인 · 전체 건수 미확인` : n > count ? `${n}건 중 ${count}건 확인` : `${n}건`}</span></h2>${g.error ? `<div class="box errb">${esc(g.message)}</div>` : count ? `<div class="list" role="list">${g.items.map(render).join('')}</div>${searchCanPage(g) ? `<div class="acts ap-end"><button class="btn sm ghost" data-act="searchMore" data-t="${type}" ${g.pageError ? '' : 'data-auto-more="1" '}${s.moreBusy?.[type] ? 'disabled' : ''}>${s.moreBusy?.[type] ? '<span class="spin"></span> 불러오는 중…' : g.pageError ? '다시 불러오기' : '아래로 내리면 이어서 불러옵니다'}</button></div>` : ''}` : n === 0 ? '<div class="muted">이 검색 범위에서 결과 0건</div>' : '<div class="muted">결과 유무를 확인하지 못했습니다.</div>'}${g.exhausted && n > count ? '<p class="muted">추가 응답이 없어 전체 결과를 확인하지 못했습니다.</p>' : ''}`;
    };
    const k1 = String(res?.keyword || s.kw || '').trim().split(/\s+/)[0] || '', md = d => String(d || '').slice(5, 10).replace('-', '/');
    const mineRow = x => {
      const late = !x.done && x.due && R.dday(x.due) < 0;
      const bits = [x.done ? '완료' + (x.doneDate ? ' ' + md(x.doneDate) : '') : x.due ? '기한 ' + md(x.due) + (late ? ` · ${-R.dday(x.due)}일 경과` : '') : '기한 없음', x.readonly && x.by ? esc(x.by) + '님이 준 할 일' : '', x.plan ? '예산 계획' : '', x.snippet ? `${esc(x.hit)} · ${hl(x.snippet, k1)}` : ''].filter(Boolean);
      return `<div class="row u-grid-template-columns-90px-1fr-auto" role="listitem" tabindex="0" data-act="mineOpen" data-id="${esc(x.id)}"><span class="bdg tag">${x.done ? '완료 업무' : '할 일'}</span><div class="mn"><div class="t">${hl(x.title, k1)}</div><div class="fx">${bits.join(' · ')}</div></div><div class="w">${esc(md(x.done ? x.doneDate || x.due : x.due))}</div></div>`;
    };
    const mineGroup = () => {
      const m = s.mineRes; if (!m) return '';
      const head = extra => `<h2>내 할 일 <span class="muted">${extra}</span></h2>`;
      if (m.error) return head('조회 실패') + `<div class="box errb">${esc(m.error)}</div>`;
      const shown = Math.min(m.items.length, s.mineShow || 8), more = shown < m.items.length;
      const note = [m.stale ? '그룹웨어에서 새로 조회하지 못해 저장해 둔 목록으로 찾았습니다.' : '', m.partial ? '그룹웨어 ToDo를 끝까지 읽지 못해 일부만 찾았을 수 있습니다.' : '', s.searchQuery?.from ? '내 할 일은 기간과 관계없이 찾습니다.' : ''].filter(Boolean).join(' ');
      return head(m.total > shown ? `${m.total}건 중 ${shown}건 표시` : `${m.total}건`) + (m.total ? `<div class="list" role="list">${m.items.slice(0, shown).map(mineRow).join('')}</div>` + (more ? '<div class="acts ap-end"><button class="btn sm ghost" data-act="mineMore" data-auto-more="1">아래로 내리면 이어서 보입니다</button></div>' : '') : '<div class="muted">내 할 일(완료 업무 포함)에서 결과 0건</div>') + (note ? `<p class="muted">${esc(note)}</p>` : '');
    };
    // 일정은 그 일정의 주소가 있으면 원래 화면을 바로 연다(없으면 예전처럼 내용만 보인다).
    const row = (t, id, pill, title, desc, when, act = '') => `<div class="row ${S.sel && S.sel.type === 'search' && S.sel.item && (S.sel.item.docId || S.sel.item.uid || S.sel.item.id || S.sel.item.fileId) === id ? 'sel' : ''} u-grid-template-columns-90px-1fr-auto" role="listitem" tabindex="0" ${act || `data-act="selSearch" data-t="${t}" data-id="${esc(id)}"`}><span class="bdg tag">${esc(pill)}</span><div class="mn"><div class="t">${title}</div><div class="fx">${desc}</div></div><div class="w">${esc(when)}</div></div>`;
    const byType = res?.groups || {}, groups = Object.values(byType), query = s.searchQuery;
    const gwOn = !!(query && query.types.length), mineN = s.mineRes && !s.mineRes.error ? s.mineRes.total : 0;
    const missing = !!res && ((gwOn && (query.types.some(t => !byType[t]) || !groups.length || groups.some(g => g.error || g.pageError || searchTotal(g) == null || ((g.exhausted || !g.items.length) && searchTotal(g) > g.items.length)))) || !!(s.mineRes && s.mineRes.error));
    const count = groups.reduce((n, g) => n + (g.error ? 0 : g.items.length), 0) + mineN;
    const zero = !!res && !missing && !mineN && groups.every(g => searchTotal(g) === 0);
    const busy = s.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div><p class="muted"><span class="spin"></span> “${esc(s.kw)}” 검색 중입니다…</p>` : '';
    return `${pgh('결재·메일', '결재문서·메일·할 일·일정을 한 번에 찾습니다')}
<section class="card2 ap-search-box" aria-label="통합검색">
<div class="bar"><input class="inp grow" id="sq" placeholder="검색어 (예: 월간업무보고, 문서번호, 사람 이름)" value="${esc(s.kw)}" aria-label="검색어"><select class="f" id="speriod" aria-label="기간">${[['', '전체 기간'], ['1', '최근 1개월'], ['3', '최근 3개월'], ['12', '최근 1년']].map(([v, n]) => `<option value="${v}" ${s.period === v ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn primary" data-act="doSearch" ${s.busy ? 'disabled' : ''}>${ic('search')}검색</button></div>
<div class="bar u-mb-0"><span class="muted">찾을 곳</span><button class="chip ${mineOn(s) ? 'on' : ''}" data-act="stype" data-v="mine" aria-pressed="${mineOn(s)}">${mineOn(s) ? ic('check') : ''}내 할 일(완료 업무 포함)</button>${types.map(k => `<button class="chip ${s.types.includes(k) ? 'on' : ''}" data-act="stype" data-v="${k}" aria-pressed="${s.types.includes(k)}">${s.types.includes(k) ? ic('check') : ''}${esc(searchTypeLabel(k))}</button>`).join('')}</div>
</section>
${busy}
<p class="muted">계정에 보이는 그룹웨어 검색 색인 기준입니다. 결과가 없어도 권한 밖이거나 색인에 없는 자료의 존재 여부는 확인할 수 없습니다. 내 할 일은 이 비서가 읽어 둔 그룹웨어 ToDo에서 찾습니다.</p>
${!res && !s.busy ? `<div class="card2"><div class="ct">이렇게 찾아보세요</div><div class="bar u-m-0">${['월간업무보고', '시간외근무', '노동이사제', '일상감사', ...(S.searchRecent || [])].filter((v, i, a) => a.indexOf(v) === i).slice(0, 8).map(k => `<button class="chip" data-act="searchExample" data-v="${esc(k)}">${ic('search')}${esc(k)}</button>`).join('')}</div><p class="muted" style="margin:10px 0 0">결재문서를 누르면 원본이 열리며 열람 기록이 남을 수 있습니다. 검색 자체는 열람 기록을 남기지 않습니다.</p></div>` : ''}
${res && !s.busy ? `<p role="status">“${esc(res.keyword)}” · ${query?.from ? `${searchDateText(query.from)} ~ ${searchDateText(query.to || '')}` : '전체 기간'}${zero ? ' · 이 범위에서 결과 0건' : count ? ` · ${count}건 확인` : ''}${missing ? ' · 일부 조회 실패 또는 범위 미확인' : ''}</p>` + [
      mineGroup(),
      group('doc', x => row('doc', x.docId, '결재문서', hl(x.title, res.keyword), `${x.form ? esc(x.form) + ' · ' : ''}${esc(x.docNo)} · ${esc(x.dept)} ${esc(x.drafter)} · ${hl(cleanSnip(x.snippet), res.keyword)}`, ymd8(x.date))),
      group('mail', x => row('mail', x.uid, '메일', hl(x.subject || '(제목 없음)', res.keyword), `${esc(x.from)} → ${esc(x.to)} · ${hl(x.snippet, res.keyword)}`, shortWhen(x.date))),
      group('board', x => row('board', x.id, '게시판', hl(x.title, res.keyword), `${x.catTitle ? esc(x.catTitle) + ' · ' : ''}${esc(x.writer)} · ${hl(x.snippet, res.keyword)}`, String(x.date).slice(0, 10))),
      group('file', x => row('file', x.fileId, '첨부파일', hl(x.name, res.keyword), `${x.ext ? esc(x.ext.toUpperCase()) + ' · ' : ''}${esc(x.parent)} · ${esc(x.owner)}`, String(x.date).slice(0, 10))),
      group('schedule', x => row('schedule', x.id, '일정', hl(x.title, res.keyword), hl(x.snippet, res.keyword), String(x.start).slice(0, 10), x.url ? `data-act="openUrl" data-url="${esc(x.url)}" data-title="${esc(x.title)}" title="그룹웨어에서 이 일정 열기" aria-label="${esc(`${String(x.start).slice(0, 10)} ${x.title} 일정, 그룹웨어에서 열기`)}"` : '')),
      group('person', x => `<div class="row u-grid-template-columns-90px-1fr-auto" role="listitem"><span class="bdg tag">사람</span><div class="mn"><div class="t">${esc(x.name)} ${esc(x.duty || x.position)}</div><div class="fx">${esc(x.dept)}${x.tel ? ' · ☎ ' + esc(x.tel) : ''}${x.email ? ' · ' + esc(x.email) : ''}</div></div><div>${x.email ? `<button class="btn sm" data-act="copy" data-v="${esc(x.email)}">메일 주소 복사</button>` : ''}</div></div>`),
      group('contact', x => `<div class="row u-grid-template-columns-90px-1fr-auto" role="listitem"><span class="bdg tag">연락처</span><div class="mn"><div class="t">${esc(x.name)} ${esc(x.rank)}</div><div class="fx">${esc(x.company)} ${esc(x.dept)}${x.tel ? ' · ☎ ' + esc(x.tel) : ''}${x.email ? ' · ' + esc(x.email) : ''}</div></div><div></div></div>`),
    ].join('') : ''}`;
  }
  async function runSearch(types) {
    const s = searchInit(S.search), kw = s.kw.trim();
    if (kw.length < 2) { toast('검색어를 두 글자 이상 입력하세요.'); return; }
    // types 를 넘기면 그 종류만(내 할 일은 'mine' 을 넣었을 때만), 아니면 칩으로 고른 것과 '내 할 일' 스위치를 따른다.
    const mine = types ? types.includes('mine') : mineOn(s), selected = (types || s.types).filter(t => t !== 'mine');
    if (!selected.length && !mine) { toast('찾을 곳을 하나 이상 선택하세요.'); return; }
    const from = periodFrom(s.period);
    const seq = ++searchSeq, query = {kw, from, to: from ? R.kstNow(new Date()).date.replace(/-/g, '') : '', types: [...selected]};
    s.asked = kw; s.busy = true; s.res = null; s.mineRes = null; s.mineShow = 8; s.moreBusy = {}; S.view = 'search'; render();
    try {
      const mineP = mine ? mineSearchRun(kw) : Promise.resolve(null);
      const res = selected.length ? await GW.search(query.kw, {types: query.types, pageSize: 10, from: query.from, to: query.to}) : {keyword: kw, groups: {}};
      const mineRes = await mineP;
      if (seq !== searchSeq || S.search !== s) return;
      s.res = res; s.mineRes = mineRes; s.searchQuery = query; s.more = {};
      S.searchRecent = [kw, ...(S.searchRecent || []).filter(k => k !== kw)].slice(0, 5);
    } catch (e) { if (seq === searchSeq && S.search === s) toast('검색하지 못했습니다: ' + e.message); }
    finally { if (seq === searchSeq && S.search === s) { s.busy = false; render(); } }
  }
  async function searchMore(type) {
    const s = S.search, res = s.res, query = s.searchQuery, g = res?.groups?.[type];
    if (s.busy || !query || !g || !searchCanPage(g)) return;
    const locks = s.moreBusy || (s.moreBusy = {});
    if (locks[type]) return;
    locks[type] = true;
    const seq = searchSeq, page = (s.more[type] || 1) + 1;
    renderMain();
    try {
      const r = await GW.search(query.kw, {types: [type], pageSize: 10, page, from: query.from, to: query.to});
      if (seq !== searchSeq || S.search !== s || s.res !== res || s.searchQuery !== query) return;
      const next = r.groups[type];
      if (!next || next.error) throw new Error(next?.message || '결과를 불러오지 못했습니다.');
      if (!next.items.length) g.exhausted = true;
      g.items = [...g.items, ...next.items]; s.more[type] = page; g.pageError = false;
    } catch (err) { if (seq === searchSeq && S.search === s && s.res === res) { g.pageError = true; toast(err.message); } }
    finally {
      delete locks[type];
      if (seq === searchSeq && S.search === s && s.res === res) renderMain();
    }
  }
  // 다른 영역이 찾기 낱말을 넣을 때 쓰는 창구(R2: S.search 는 결재·메일·문서 영역만 바꾼다).
  function searchSetKeyword(q) { S.search.kw = q; }
