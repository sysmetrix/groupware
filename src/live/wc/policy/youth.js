// GW 비서 · 정책 동향의 청소년 시설·인증프로그램·실태조사 통계·본회의 표결 (v1.116~v1.117, v1.118에서 policy.js 에서 분리)
// 로더(인증키로 공공데이터포털 호출)와 목록 그리기가 한 덩어리다. 받기·거르기·그리기 도우미(polFetch, polQs, polFilterRows, polNum …)는 policy.js 에 있다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_FAC = 'https://apis.data.go.kr/1383000/gmis/teenTrftServiceV2/getTeenTrftListV2'; // 성평등가족부 청소년수련시설(15109777)
  const POL_ACT = 'https://apis.data.go.kr/B552713/svc002/getYthActvtyRprtPrgmTrFcltyInfo'; // 한국청소년활동진흥원 수련활동 신고·시설 평가(15156313)
  const POL_CERT = 'https://apis.data.go.kr/1383000/YouthActivInfoCertiSrvc2/getCertiProgrmList'; // 성평등가족부 청소년 활동 인증프로그램(15069276, XML)
  const POL_STAT = 'https://apis.data.go.kr/1383000/cois/MogefSurvYouthTotStatsDataService/getMogefSurvYouthTotStatsDataList'; // 성평등가족부 청소년 종합 실태조사 통계(15125173)
  // v1.116 청소년 시설: 경기도 수련시설 전부(2쪽, 200곳 안팎)와 부천시 수련활동 신고에 붙은 시설 평가·활동 수(16쪽 안팎, 4쪽씩 동시에, 약 6초). 시설 목록이 되면 활동 집계가 실패해도 시설은 보인다.
  const polKeyMsg = e => (/401|403/.test(e) ? "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인)." : e);
  async function polFacilityLoad(key) {
    const one = pg => polFetch(POL_FAC + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 100, type: 'json', ctpvNm: '경기'}), 'json', 20000);
    const a = await one(1);
    if (a.error) return {ok: false, msg: polKeyMsg(a.error)};
    const p1 = R.policyFacilityParse(a.body);
    if (!p1.ok) return p1;
    const rows = p1.rows.slice();
    for (let pg = 2; pg <= Math.min(5, Math.ceil(p1.total / 100)); pg++) { const b = await one(pg); if (b.error) return {ok: false, msg: polKeyMsg(b.error)}; const q = R.policyFacilityParse(b.body); if (!q.ok) return q; rows.push(...q.rows); }
    const notes = [];
    let act = {};
    const act1 = pg => polFetch(POL_ACT + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 100, returnType: 'JSON', ctpvNm: '경기도', sggNm: '부천시'}), 'json', 25000);
    const first = await act1(1);
    if (first.error || !R.policyActOk(first.body)) notes.push('수련활동 신고·안전 평가: ' + (first.error ? polKeyMsg(first.error) : (first.body && first.body.header && first.body.header.resultMsg) || '읽지 못했습니다.'));
    else {
      const pages = [first.body], total = Number(first.body.body && first.body.body.totalCount) || 0, last = Math.min(40, Math.ceil(total / 100));
      for (let pg = 2; pg <= last; pg += 4) { const got = await Promise.all([pg, pg + 1, pg + 2, pg + 3].filter(x => x <= last).map(act1)); for (const g of got) if (!g.error && R.policyActOk(g.body)) pages.push(g.body); }
      act = R.policyActAgg(pages);
      if (pages.length < last) notes.push('수련활동 신고 자료 일부를 받지 못해 활동 수가 적게 보일 수 있습니다.');
    }
    return {ok: true, rows, act, notes};
  }
  // v1.117 청소년 활동 인증프로그램: 부천시(15개 안팎)와 경기도(900여 개, 최근 등록 400개까지만 보관). 100건씩 5쪽 동시에.
  async function polCertLoad(key) {
    const one = async (q, pg) => { const r = await polFetch(POL_CERT + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 100, ...q}), 'text', 20000); return r.error ? {ok: false, rows: [], total: 0, msg: polKeyMsg(r.error)} : R.policyCertParse(r.body); };
    const region = async q => {
      const a = await one(q, 1);
      if (!a.ok) return a;
      const rows = a.rows.slice(), last = Math.min(10, Math.ceil(a.total / 100));
      for (let pg = 2; pg <= last; pg += 5) { const got = await Promise.all([0, 1, 2, 3, 4].map(i => pg + i).filter(x => x <= last).map(x => one(q, x))); for (const g of got) { if (!g.ok) return g; rows.push(...g.rows); } }
      return {ok: true, rows, total: a.total};
    };
    const [b, g] = await Promise.all([region({sido: '경기도', sigungu: '부천시'}), region({sido: '경기도'})]);
    if (!b.ok) return b;
    const gg = g.ok ? g.rows.slice().sort((x, y) => (y.date || '').localeCompare(x.date || '')).slice(0, 400) : [];
    return {ok: true, bucheon: b.rows, gyeonggi: gg, total: {bucheon: b.total, gyeonggi: g.ok ? g.total : 0}, notes: g.ok ? [] : ['경기도 전체: ' + g.msg]};
  }
  // v1.117 실태조사 통계: 처음 한 번 통계 이름 목록(111개, 33쪽 약 20초)을 만들어 30일 보관하고, 고른 통계 한 개의 줄만 그때 받는다(저장하지 않음). 조사는 2020년 한 해뿐이다.
  async function polStatIndexLoad(key) {
    const one = pg => polFetch(POL_STAT + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 1000, type: 'json'}), 'json', 30000);
    const a = await one(1);
    if (a.error) return {ok: false, msg: polKeyMsg(a.error)};
    const p1 = R.policyStatParse(a.body);
    if (!p1.ok) return p1;
    const acc = R.policyStatIndexAdd({}, p1.rows), last = Math.min(40, Math.ceil(p1.total / 1000));
    for (let pg = 2; pg <= last; pg += 5) {
      const got = await Promise.all([0, 1, 2, 3, 4].map(i => pg + i).filter(x => x <= last).map(one));
      for (const g of got) { if (g.error) return {ok: false, msg: polKeyMsg(g.error)}; const q = R.policyStatParse(g.body); if (!q.ok) return q; R.policyStatIndexAdd(acc, q.rows); }
    }
    return {ok: true, list: R.policyStatIndexList(acc), year: (p1.rows[0] && p1.rows[0].y) || ''};
  }
  async function polStatEnsure(force) {
    const p = policyState(), key = polKeys().dataGo;
    if (!key || p.tab !== 'stat' || p.statBusy || window.BWYFGW_DEMO) return;
    if (!force && (!polStatStale() || p.err.statidx)) return;
    p.statBusy = 1; p.err.statidx = '';
    if (S.view === 'policy') renderMain();
    try { await polLoadOne('statidx', 'si1', true, () => polStatIndexLoad(key)); } finally { p.statBusy = 0; }
    if (S.view === 'policy') renderMain();
  }
  async function polStatLoad(i) {
    const p = policyState(), c = p.cache.statidx, ent = c && c.list && c.list[i];
    if (!ent) return;
    p.stx = {i, name: ent[0], busy: true, rows: null, err: '', g: ''};
    p.more = 20;
    if (S.view === 'policy') renderMain();
    const rows = [];
    let err = '';
    if (window.BWYFGW_DEMO) rows.push(...['전체', '성별'].flatMap(c1 => (c1 === '전체' ? ['소계'] : ['남', '여']).flatMap(m => ['①', '②', '③'].map((q, k) => ({n: ent[0], y: '2020', c: c1, m, s1: '예시', s2: '', q: q + ' 예시 문항', v: String(20 + k * 5 + (m === '여' ? 3 : 0))})))));
    else {
      const key = polKeys().dataGo;
      let total = 0;
      for (let pg = 1; pg <= 4; pg++) {
        const r = await polFetch(POL_STAT + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 1000, type: 'json', statsNm: ent[0]}), 'json', 30000);
        if (r.error) { err = polKeyMsg(r.error); break; }
        const q = R.policyStatParse(r.body);
        if (!q.ok) { err = q.msg; break; }
        total = q.total; rows.push(...q.rows);
        if (rows.length >= total || !q.rows.length) break;
      }
    }
    if (p.stx && p.stx.i === i) p.stx = {i, name: ent[0], busy: false, rows: err ? null : rows, err, g: ''};
    if (S.view === 'policy') renderMain();
  }
  // 열린국회 의안별 표결현황(22대 전체, 1,000건씩). 법률안 목록의 본회의 표결 줄에 쓰고 저장하지 않는다(이 화면에서만 들고 있음).
  async function polVoteLoad(key) {
    const rows = [];
    let total = 0;
    for (let pg = 1; pg <= 5; pg++) {
      const r = await polFetch(POL_ASM_BASE + 'ncocpgfiaoituanbr?' + polQs({KEY: key, Type: 'json', pIndex: pg, pSize: 1000, AGE: 22}), 'json', 20000);
      if (r.error) return {ok: false, msg: r.error};
      const p = R.policyAsmParse(r.body, 'ncocpgfiaoituanbr');
      if (!p.ok) return p;
      total = p.total; rows.push(...p.rows);
      if (rows.length >= total || !p.rows.length) break;
    }
    return {ok: true, map: R.policyVoteMap(rows)};
  }
  // v1.117 청소년 활동 인증프로그램 목록(성평등가족부 인증): 부천시 또는 경기도 최근 등록 400개. 재단이 운영하는 시설(청소년 시설 탭 기준)이 연 프로그램에는 '재단 운영'.
  // v1.140 인증 프로그램 상세: 공공데이터에 상세 주소가 없어서 제목을 눌러도 확인할 수 없던 것을, 받은 항목을 모두 펼치고 같은 기관의 시설 정보·다른 프로그램·검색 바로가기를 붙인다.
  function polCertDetail(r, all) {
    const p = policyState(), kv = (k, v) => (v ? `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>` : '');
    const f = p.cache.facility, fac = f && f.rows ? R.policyFacilityView(f.rows, f.act, 'gyeonggi').find(x => x.name === r.org) : null;
    const others = (all || []).filter(x => x.org === r.org && x.id !== r.id), srch = R.policySearchUrl(r.name, r.org), srch2 = R.policySearchUrl(r.org);
    const home = fac ? R.policySafeUrl(fac.url) : '', map = fac ? R.policyMapUrl(fac.name, fac.lat, fac.lon, fac.addr) : '';
    const ol = others.length ? `<div><dt>같은 기관의 다른 인증 프로그램</dt><dd><ul class="pol-fl">${others.slice(0, 5).map(x => `<li>${esc(x.name)}<span class="muted">${esc(' · ' + [R.policyCertPrice(x.price), x.target].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul>${others.length > 5 ? `<span class="muted">${esc(polNum(others.length - 5))}개 더</span>` : ''}</dd></div>` : '';
    const pin = typeof polPin === 'function' ? polPin('인증프로그램', '성평등가족부', r.name + '(' + r.org + ')', r.date, '', [R.policyCertPrice(r.price), r.target].filter(Boolean).join(' · ')) : '';
    return `<div class="pol-fdet" role="region" aria-label="${esc(r.name + ' 상세')}"><dl>${kv('프로그램', r.name)}${kv('운영 기관', r.org)}${r.ours ? kv('재단', '재단 운영 시설의 프로그램입니다') : ''}${kv('참가비', R.policyCertPrice(r.price))}${kv('참가 대상', r.target)}${kv('인증 번호', r.id)}${kv('인증 등록일', r.date ? R.policyDateText(r.date) : '')}${fac ? kv('기관 주소', fac.addr) + kv('기관 전화', R.policyTelText(fac.tel)) + kv('운영시간', fac.hours) + kv('휴관', fac.hol) : ''}${ol}</dl><p class="muted pol-note">공공데이터(성평등가족부)가 주는 항목은 여기까지입니다. 프로그램 내용과 신청은 아래 [이름으로 검색]이나 기관 홈페이지에서 확인하세요.</p><div class="acts"><a class="btn sm primary" href="${esc(srch)}" target="_blank" rel="noopener noreferrer">이름으로 검색${ic('ext')}</a><a class="btn sm" href="${esc(srch2)}" target="_blank" rel="noopener noreferrer">기관 검색${ic('ext')}</a>${home ? `<a class="btn sm" href="${esc(home)}" target="_blank" rel="noopener noreferrer">기관 홈페이지${ic('ext')}</a>` : ''}${map ? `<a class="btn sm" href="${esc(map)}" target="_blank" rel="noopener noreferrer">지도${ic('ext')}</a>` : ''}${pin}<button type="button" class="btn sm ghost" data-act="polCertOpen" data-v="${esc(r.id)}">접기</button></div></div>`;
  }
  HOME_ACTS.polCertOpen = (el, v) => { const p = policyState(); p.cx = p.cx === v ? '' : String(v || ''); polListPaint(); };
  function polCertList() {
    const p = policyState(), keys = polKeys(), c = p.cache.cert, err = p.err.cert, demo = !!window.BWYFGW_DEMO;
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    if (!keys.dataGo && !demo) return empty('공공데이터 연결이 필요합니다', '키를 연결하면 청소년 활동 인증프로그램을 볼 수 있습니다.', '<button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button>');
    if (err || !c || !c.bucheon) return !err && p.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>` : empty(err ? '조회 못 함' : '아직 받지 않았습니다', err || '', `<button class="btn sm" data-act="polRefresh">${err ? '다시 받기' : '받기'}</button>`);
    const f = p.cache.facility, ours = f && f.rows ? R.policyFacilityView(f.rows, f.act, 'bucheon').filter(r => r.ours).map(r => r.name) : [], wide = p.region === 'gyeonggi';
    const all = R.policyCertView(wide ? c.gyeonggi : c.bucheon, ours), rows = polFilterRows(all, 'cert');
    if (all.length && !rows.length) return polNoMatch();
    if (!rows.length) return empty('해당하는 프로그램이 없습니다', '이 지역의 인증프로그램 자료가 없습니다.');
    const shown = rows.slice(0, p.more);
    const li = shown.map(r => {
      const open = p.cx === r.id, srch = R.policySearchUrl(r.name, r.org), extra = [R.policyCertPrice(r.price), r.target].filter(Boolean).join(' · ');
      return `<li class="pol-li pol-fli ${open ? 'open' : ''}"><div class="pol-row pol-frow"><span class="pol-d">${esc(R.policyDateText(r.date))}</span><span class="pol-t">${r.ours ? '<span class="bdg check">재단 운영</span> ' : ''}<button type="button" class="pol-nm-btn" data-act="polCertOpen" data-v="${esc(r.id)}" aria-expanded="${open}" title="눌러서 내용 보기">${esc(r.name)}</button></span><span class="pol-sub">${esc([r.org, extra].filter(Boolean).join(' · '))}</span><span class="pol-fa"><a class="btn sm ghost" href="${esc(srch)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.name + ' 검색(새 창)')}">검색${ic('ext')}</a><button type="button" class="btn sm ghost" data-act="polCertOpen" data-v="${esc(r.id)}" aria-expanded="${open}">${open ? '접기' : '상세'}</button>${typeof polPin === 'function' ? polPin('인증프로그램', '성평등가족부', r.name + '(' + r.org + ')', r.date, '', extra) : ''}</span></div>${open ? polCertDetail(r, all) : ''}</li>`;
    }).join('');
    const warn = (c.notes || []).map(n => `<span class="pol-warn">${esc(n)}</span> `).join('');
    return `<p class="muted pol-note">${esc(wide ? '경기도 최근 등록 인증프로그램(' + polNum(c.total.gyeonggi) + '개 중 최근 ' + polNum(c.gyeonggi.length) + '개)' : '부천시 청소년 활동 인증프로그램 ' + polNum(c.total.bucheon) + '개')} · 성평등가족부 · 날짜는 인증 등록일. ${warn}${polFiltered('cert') ? `${esc(polNum(rows.length))}개 표시(전체 ${esc(polNum(all.length))}개). ` : ''}${esc(polAt(c.at))} 기준.</p><ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}개 남음)</button></div>` : ''}`;
  }
  // v1.117 청소년 종합 실태조사 통계(성평등가족부, 2020년 조사): 통계 이름 목록에서 고르면 그 통계의 표(대분류별 열)를 보인다. 값은 원자료 그대로이며 대부분 %.
  const POL_STAT_KW = ['학업중단', '스트레스', '안녕감', '정책 사업', '시설 이용', '진로', '참여', '코로나'];
  function polStatView() {
    const p = policyState(), keys = polKeys(), c = p.cache.statidx, err = p.err.statidx, demo = !!window.BWYFGW_DEMO;
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    if (!keys.dataGo && !demo) return empty('공공데이터 연결이 필요합니다', '키를 연결하면 청소년 종합 실태조사 통계를 볼 수 있습니다.', '<button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button>');
    if (p.stx) return polStatDetail();
    if (err) return empty('조회 못 함', err, '<button class="btn sm" data-act="polStatRetry">다시 받기</button>');
    if (!c || !Array.isArray(c.list)) return p.statBusy || p.busy ? `<div class="empty pol-empty"><span class="spin"></span> 통계 목록을 만드는 중입니다(처음 한 번만, 20초쯤).</div>` : empty('아직 받지 않았습니다', '', '<button class="btn sm" data-act="polStatRetry">받기</button>');
    const q = polQNorm(p.q), list = c.list.map(([n, k], i) => [n, k, i]).filter(([n]) => !q || polQNorm(n).includes(q));
    const chips = `<div class="pol-chips" style="margin:0 0 10px">${POL_STAT_KW.map(w => `<button class="chip ${p.q === w ? 'on' : ''}" data-act="polStatKw" data-v="${esc(w)}">${esc(w)}</button>`).join('')}</div>`;
    if (!list.length) return `${chips}<div class="empty pol-empty"><b>해당하는 통계가 없습니다</b>'${esc(p.q)}'이(가) 들어간 통계 이름이 없습니다. 더 짧은 낱말로 찾아 보세요.</div>`;
    const shown = list.slice(0, p.more + 20);
    return `${chips}<p class="muted pol-note">청소년 종합 실태조사(${esc(c.year || '2020')}년, 성평등가족부) 통계 ${esc(polNum(c.list.length))}개${q ? ' 중 ' + esc(polNum(list.length)) + '개' : ''}. 하나를 누르면 성별·연령별·지역규모별·가구소득별 표를 보여 드립니다.</p><ul class="pol-list">${shown.map(([n, k, i]) => `<li><button type="button" class="pol-row pol-btn" data-act="polStatPick" data-v="${i}"><span class="pol-d">${esc(polNum(k))}줄</span><span class="pol-t">${esc(n)}</span></button></li>`).join('')}</ul>${list.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(list.length - shown.length)}개 남음)</button></div>` : ''}`;
  }
  function polStatDetail() {
    const p = policyState(), x = p.stx, back = '<div class="acts" style="margin:0 0 8px"><button class="btn sm" data-act="polStatBack">← 통계 목록</button></div>';
    if (x.busy) return `${back}<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>`;
    if (x.err || !x.rows) return `${back}<div class="empty pol-empty"><b>조회 못 함</b>${esc(x.err || '통계를 읽지 못했습니다.')}</div>`;
    const t = R.policyStatTable(x.rows, x.g);
    if (!t.lines.length) return `${back}<div class="empty pol-empty"><b>표시할 값이 없습니다</b>${esc(x.name)}</div>`;
    const g = `<div class="seg" role="group" aria-label="나누는 기준">${t.groups.map((n, i) => `<button class="${t.group === n ? 'on' : ''}" aria-pressed="${t.group === n}" data-act="polStatGroup" data-v="${i}">${esc(n)}</button>`).join('')}</div>`;
    const shown = t.lines.slice(0, p.more + 20);
    const th = t.cols.map(c1 => `<th scope="col">${esc(c1)}</th>`).join('');
    const tr = shown.map(l => `<tr><th scope="row">${esc(l.label)}</th>${l.vals.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('');
    return `${back}<h3 class="pol-sth">${esc(x.name)}</h3><p class="muted pol-note">청소년 종합 실태조사 ${esc(t.year || '2020')}년 · 성평등가족부 · 값은 원자료 그대로(대부분 %). 비어 있는 값은 –.</p>${g}<div class="pol-tbl-w"><table class="pol-tbl" aria-label="${esc(x.name)}"><thead><tr><th scope="col">항목</th>${th}</tr></thead><tbody>${tr}</tbody></table></div>${t.lines.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(t.lines.length - shown.length)}줄 남음)</button></div>` : ''}`;
  }
  // v1.116 청소년 시설 목록: 부천시(재단 운영 시설이 먼저) 또는 경기도 전체. 부천시 시설에는 안전 종합평가 등급과 신고된 수련활동 수(이름 기준, 처리 단계별 중복 제외)가 붙는다.
  // v1.119: 이름을 누르면 시설 홈페이지(새 창), [지도]는 카카오맵, [상세]는 그 자리에서 펼쳐 운영·연락·시간·안전평가 분야별 등급·신고 활동·인증 프로그램을 본다.
  // 링크 단추 묶음(홈페이지·지도). 주소는 R.policySafeUrl(http/https만)·R.policyMapUrl(카카오맵 고정 주소)이 만든 값이다. 재단·지역 모드의 시설 표도 쓴다.
  function polFacLinks(r) {
    const home = r.url, map = R.policyMapUrl(r.name, r.lat, r.lon, r.addr);
    return (home ? `<a class="btn sm ghost" href="${esc(home)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.name + ' 홈페이지(새 창)')}">홈페이지${ic('ext')}</a>` : '') + (map ? `<a class="btn sm ghost" href="${esc(map)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.name + ' 지도(새 창)')}">지도${ic('ext')}</a>` : '');
  }
  function polFacDetail(r) {
    const p = policyState(), a = r.act, kv = (k, v) => (v ? `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>` : '');
    const det = a && a.det ? Object.entries(a.det).map(([k, v]) => k + ' ' + v).join(' · ') : '';
    const cr = p.cache.cert, certs = cr ? (cr.bucheon || []).concat(cr.gyeonggi || []).filter(x => x.org === r.name).filter((x, i, l) => l.findIndex(y => y.id === x.id) === i) : [];
    const acts = a && a.names && a.names.length ? `<div><dt>신고된 수련활동</dt><dd>${esc(polNum(a.n))}개${a.cert ? esc(' · 인증 ' + a.cert + '개') : ''}<ul class="pol-fl">${a.names.slice(0, 6).map(n => `<li>${esc(n)}</li>`).join('')}</ul>${a.n > 6 ? '<span class="muted">처음 6개만 보입니다</span>' : ''}</dd></div>` : '';
    const cl = certs.length ? `<div><dt>인증 프로그램</dt><dd><ul class="pol-fl">${certs.slice(0, 5).map(x => `<li>${esc(x.name)}<span class="muted">${esc(' · ' + [R.policyCertPrice(x.price), x.target].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul>${certs.length > 5 ? `<span class="muted">${esc(polNum(certs.length - 5))}개 더 · 자료실 인증 프로그램에서 봅니다</span>` : ''}</dd></div>` : '';
    const pin = typeof polPin === 'function' ? polPin('청소년수련시설', '성평등가족부', r.name + ' 청소년수련시설', '', r.url) : '';
    return `<div class="pol-fdet" role="region" aria-label="${esc(r.name + ' 상세')}"><dl>${kv('운영', [r.mode, r.op].filter(Boolean).join(' '))}${kv('설치', [r.own, r.pub].filter(Boolean).join(' · '))}${kv('주소', r.addr)}${kv('전화', R.policyTelText(r.tel))}${kv('팩스', R.policyTelText(r.fax))}${kv('운영시간', r.hours)}${kv('휴관', r.hol)}${kv('주차', r.park)}${kv('정원', r.cap ? polNum(r.cap) + '명' + (r.stay ? ' (숙박 ' + polNum(r.stay) + '명)' : '') : '')}${kv('최초 등록', r.since ? R.policyDateText(r.since) : '')}${kv('안전 종합평가', a && a.grade ? a.grade + '(' + a.yr + '년)' + (det ? ' · 분야별 ' + det : '') : '')}${acts}${cl}</dl><div class="acts">${polFacLinks(r)}${pin}<button type="button" class="btn sm ghost" data-act="polFacOpen" data-v="${esc(r.id)}">접기</button></div></div>`;
  }
  function polFacilityList() {
    const p = policyState(), keys = polKeys(), c = p.cache.facility, err = p.err.facility, demo = !!window.BWYFGW_DEMO;
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    if (!keys.dataGo && !demo) return empty('공공데이터 연결이 필요합니다', '키를 연결하면 청소년 수련시설을 볼 수 있습니다.', '<button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button>');
    if (err || !c) return !err && p.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>` : empty(err ? '조회 못 함' : '아직 받지 않았습니다', err || '', `<button class="btn sm" data-act="polRefresh">${err ? '다시 받기' : '받기'}</button>`);
    const all = R.policyFacilityView(c.rows, c.act, p.region), rows = polFilterRows(all, 'facility'), wide = p.region === 'gyeonggi';
    if (all.length && !rows.length) return polNoMatch();
    if (!rows.length) return empty('해당하는 시설이 없습니다', '이 지역의 수련시설 자료가 없습니다.');
    const shown = rows.slice(0, p.more);
    const li = shown.map(r => {
      const a = r.act, open = p.fx === r.id, sub = [r.own, r.op ? (r.mode ? r.mode + ' ' : '') + r.op : '', r.cap ? `정원 ${polNum(r.cap)}명` : '', wide ? r.sgg : '', r.addr, R.policyTelText(r.tel), a && a.grade ? `안전 종합평가 ${a.grade}(${a.yr}년)` : '', a ? `신고된 수련활동 ${polNum(a.n)}개(이름 기준)${a.cert ? ' · 인증 ' + a.cert + '개' : ''}` : ''].filter(Boolean).join(' · ');
      const nm = r.url ? `<a class="pol-nm" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" title="홈페이지 열기(새 창)">${esc(r.name)}${ic('ext')}</a>` : esc(r.name);
      return `<li class="pol-li pol-fli ${open ? 'open' : ''}"><div class="pol-row pol-frow"><span class="pol-d">${esc(r.type)}</span><span class="pol-t">${r.ours ? '<span class="bdg check">재단 운영</span> ' : ''}${nm}</span><span class="pol-sub">${esc(sub)}</span><span class="pol-fa">${polFacLinks({...r, url: ''})}<button type="button" class="btn sm ghost" data-act="polFacOpen" data-v="${esc(r.id)}" aria-expanded="${open}">${open ? '접기' : '상세'}</button></span></div>${open ? polFacDetail(r) : ''}</li>`;
    }).join('');
    const warn = (c.notes || []).map(n => `<span class="pol-warn">${esc(n)}</span> `).join('');
    return `<p class="muted pol-note">${esc(wide ? '경기도 청소년수련시설 전체' : '부천시 청소년수련시설')}(성평등가족부) · 이름을 누르면 시설 홈페이지, [상세]에서 운영·연락·안전 평가·신고 활동을 봅니다. 안전 평가와 수련활동 신고는 한국청소년활동진흥원 자료. ${warn}${polFiltered('facility') ? `${esc(polNum(rows.length))}곳 표시(전체 ${esc(polNum(all.length))}곳). ` : ''}${esc(polAt(c.at))} 기준.</p><ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}곳 남음)</button></div>` : ''}`;
  }
  HOME_ACTS.polFacOpen = (el, v) => { const p = policyState(); p.fx = p.fx === v ? '' : String(v || ''); polListPaint(); };
  // 재단·지역의 시설 표에서 [상세]: 자료실 청소년 시설 탭을 부천시로 열고 그 시설을 펼친다.
  HOME_ACTS.polFacGo = (el, v) => { const p = policyState(), g = POL_GROUPS.find(x => x[1].includes('facility')); p.mode = 'library'; p.tab = 'facility'; if (g) p.gt[g[0]] = 'facility'; p.region = 'bucheon'; p.q = ''; p.fx = String(v || ''); p.more = 20; renderMain(); setTimeout(() => { const e = root.querySelector('.pol-fli.open'); if (e) e.scrollIntoView({block: 'center'}); }, 0); };

  let polKyci;
  function polKyciList() {
    if (!polKyci) { polKyci = {}; setTimeout(polKyciLoad, 0); }
    if (polKyci.error) return '<p class="pol-note">상담·복지 자료를 받지 못했습니다. <button class="btn sm" data-act="polKyciRetry">다시 받기</button></p>';
    if (!polKyci.catalog) return '<p role="status" class="pol-note">상담·복지 자료를 읽는 중입니다.</p>';
    const {catalog, biblio, stats, asOf} = polKyci, p = policyState(), q = polQNorm(p.q);
    const org = '한국청소년상담복지개발원';
    const official = id => /^\d{8}$/.test(id) ? 'https://www.data.go.kr/data/' + id + '/fileData.do' : '';
    const row = (name, sub, kyUrl, type) => `<li class="pol-li"><div class="pol-row"><span class="pol-t">${kyUrl ? `<a href="${esc(kyUrl)}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>` : esc(name)}</span><span class="pol-sub">${esc(sub)}</span>${typeof polPin === 'function' ? polPin(type, org, name, '', kyUrl || official('15009633'), sub) : ''}</div></li>`;
    const match = x => !q || polQNorm(x.join(' ')).includes(q);
    const bib = biblio.filter(match), cats = catalog.filter(match), ss = stats.filter(([id, title]) => match(catalog.find(r => r[0] === id) || [title]));
    const cells = (r, tag) => r.map(x => `<${tag}>${esc(x)}</${tag}>`).join('');
    const tables = ss.map(([, title, [head, ...body]]) => `<details class="pol-src"><summary>${esc(title)}</summary><div class="pol-popscroll"><table aria-label="${esc(title)}"><thead><tr>${cells(head, 'th')}</tr></thead><tbody>${body.map(r => `<tr>${cells(r, 'td')}</tr>`).join('')}</tbody></table></div></details>`).join('');
    const list = (label, rows) => `<h3>${esc(label)}</h3><ul class="pol-list">${rows.join('')}</ul>`;
    return `<p class="muted pol-note">${org} · ${esc(asOf)} 수집. 전국·지역 집계의 범위는 원본을 확인하세요.</p>${!cats.length && !bib.length && !ss.length ? polNoMatch() : ''}${tables}${cats.length ? list('공개 자료 목록 ' + cats.length + '종', cats.map(([id, name, group]) => row(name, group + ' · 공공데이터포털 원본', official(id), '상담·복지 자료'))) : ''}${bib.length ? list('전문자료 ' + polNum(bib.length) + '건', bib.slice(0, p.more).map(([name, sub, u]) => row(name, sub, /^https:\/\/www\.kyci\.or\.kr\//i.test(u) ? u : '', '연구·전문자료'))) : ''}${bib.length > p.more ? '<button class="btn sm" data-act="polMore">전문자료 더 보기</button>' : ''}`;
  }
  async function polKyciLoad() {
    const r = await polFetch(window.BWYFGW_DEMO ? './policy-kyci.json' : 'https://sysmetrix.github.io/groupware/policy-kyci.json', 'json');
    const d = r.body;
    polKyci = d && Array.isArray(d.catalog) && Array.isArray(d.biblio) && Array.isArray(d.stats) ? d : {error: true};
    if (S.view === 'policy' && policyState().tab === 'kyci') polListPaint();
  }
  HOME_ACTS.polKyciRetry = () => { polKyci = null; polListPaint(); };
