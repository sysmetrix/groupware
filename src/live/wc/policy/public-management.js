// GW 비서 · 정책 동향 '공공·경영' 관점: 지방출자·출연기관 재무관리목표·인원현황 (행정안전부 한국지역정보개발원, 공공데이터포털 15162416·15156857)
// 기관 단위 공시 자료만 쓴다(개인별 인사 자료 없음). 읽는 곳은 공공데이터포털 한 곳이며 공공데이터 인증키를 그대로 쓴다. 두 API 모두 [활용신청]이 따로 필요하다.
// 항목 이름·응답 모양은 포털 Swagger 명세를 따른다. 읽기·집계는 R.policyPm*(policy-model.mjs, 시험 있음)에 있고 여기서는 받기와 그리기만 한다.
// 받지 못한 자료는 0이 아니라 이유와 함께 '조회 못 함'으로 보인다. 받은 글자는 esc() 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_PM = [
    ['재무관리목표', 'https://apis.data.go.kr/B551982/openApiIptFincMngGoal/openXmlIptFincMngGoal'],
    ['인원현황', 'https://apis.data.go.kr/B551982/openApiIptMemberStatus/openXmlIptMemberStatus'],
  ];
  const POL_PM_PER = 1000, POL_PM_PAGES = 10; // 인원현황은 한 번(870곳), 재무관리목표는 286줄이라 한 쪽에 다 온다. 응답의 totalCount 는 실제 건수와 어긋나므로 믿지 않고 '꽉 차지 않은 쪽'에서 끝낸다.
  // 한 API 의 한 회계연도를 모두 받는다. 쪽 수는 응답의 totalCount 로 정하고, 한도에 걸리면 capped 로 알린다.
  async function polPmYear(url, key, year) {
    const rows = []; let capped = false;
    for (let pageNo = 1; pageNo <= POL_PM_PAGES; pageNo++) {
      const res = await polFetch(url + '?' + polQs({serviceKey: key, pageNo, numOfRows: POL_PM_PER, type: 'xml', ac_year: year}), 'text', 25000);
      if (res.error) return {ok: false, msg: res.error};
      const pg = R.policyPmParse(res.body);
      if (!pg.ok) return pg;
      rows.push(...pg.rows);
      if (pg.rows.length < POL_PM_PER) break;
      if (pageNo === POL_PM_PAGES) capped = true;
    }
    return {ok: true, rows, capped};
  }
  // 지난해 자료가 아직 공시되지 않았으면 그 전 해로 한 번 물러선다.
  async function polPmApi(url, key) {
    const y0 = new Date().getFullYear() - 1;
    let last = null;
    for (const year of [y0, y0 - 1]) {
      const r = await polPmYear(url, key, String(year));
      if (!r.ok) return r;
      last = {...r, year: String(year)};
      if (r.rows.length) return last;
    }
    return last;
  }
  async function polPublicManagementLoad(key) {
    const [fin, mem] = await Promise.all(POL_PM.map(([, url]) => polPmApi(url, key)));
    const bad = [['재무관리목표', fin], ['인원현황', mem]].filter(([, r]) => !r.ok);
    if (bad.length) return {ok: false, msg: bad.map(([n, r]) => `${n}: ${r.msg}`).join(' / ')};
    const t = R.policyPmTrim(fin.rows, mem.rows);
    return {ok: true, fin: t.fin, mem: t.mem, nFin: t.nFin, nMem: t.nMem, finYear: fin.year, memYear: mem.year, capped: !!(fin.capped || mem.capped)};
  }
  // 경영 비교 해석 문장(화면과 보고서 초안이 같은 문장을 쓴다). 자료를 받기 전이면 빈 목록.
  function polPmNarrOf(c) {
    const cache = c.p.cache['public-management'];
    return cache ? R.policyPmNarr(R.policyPmView(cache.fin, cache.mem, 'peer', R.POLICY_PM_SELF), {memYear: cache.memYear, nFin: cache.nFin}) : [];
  }
  const polPmLines = c => polPmNarrOf(c).map(x => x.text);
  HOME_ACTS.polPmScope = (el, v) => { const p = policyState(); p.pmScope = v === 'top' ? 'top' : 'peer'; renderMain(); };
  function polPublicManagementView(c) {
    const p = c.p, cache = p.cache['public-management'], err = p.err['public-management'], key = polKeys().dataGo, self = R.POLICY_PM_SELF;
    const apply = `<div class="acts u-jc-center"><a class="btn sm" href="https://www.data.go.kr/data/15162416/openapi.do" target="_blank" rel="noopener noreferrer">재무관리목표 활용신청${ic('ext')}</a><a class="btn sm" href="https://www.data.go.kr/data/15156857/openapi.do" target="_blank" rel="noopener noreferrer">인원현황 활용신청${ic('ext')}</a></div>`;
    const links = `<p class="muted pol-note">원자료: <a href="https://www.cleaneye.go.kr/user/iptItemGongsi.do" target="_blank" rel="noopener noreferrer">클린아이 지방출자·출연기관 공시</a> · <a href="https://www.alio.go.kr/guide/managementDisclosure.do" target="_blank" rel="noopener noreferrer">ALIO 공시항목 안내</a> (중앙 공공기관)</p>`;
    if (!key && !c.demo) return `<div class="empty pol-empty"><b>공공데이터포털 연결이 필요합니다</b>인증키를 연결하면 지방 출자·출연기관의 재무관리목표와 인원현황을 우리 재단과 견주어 볼 수 있습니다.<div class="acts u-jc-center"><button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button></div>${links}</div>`;
    if (err) return `<div class="empty pol-empty"><b>조회하지 못했습니다</b>${esc(err)}<div class="acts u-jc-center"><button class="btn sm" data-act="polRefresh">다시 조회</button></div>${apply}${links}</div>`;
    if (!cache && !c.demo && !p.busy && !p.pmTried) { p.pmTried = true; setTimeout(() => policyLoad(false), 0); }
    if (!cache) return `<p class="muted pol-note" role="status">지방 출자·출연기관 자료를 조회하고 있습니다.</p>${links}`;
    const scope = p.pmScope === 'top' ? 'top' : 'peer', v = R.policyPmView(cache.fin, cache.mem, scope, self), n = x => (Number.isFinite(x) ? polNum(x) : '–');
    const sm = v.selfMem, sf = v.selfFin;
    const cards = [
      sm ? polStat('우리 재단 정원', n(sm.total) + '명', `일반정규직 ${n(sm.regular)} · 무기계약직 ${n(sm.fixed)} · ${cache.memYear}년`) : polStat('우리 재단 정원', '–', `${cache.memYear}년 인원현황에 '${self}'가 없습니다`, 'err'),
      polStat('비교 기관 정원(중앙값)', v.peerHeadMedian === null ? '–' : n(Math.round(v.peerHeadMedian)) + '명', `이름에 여성·청소년이 든 ${n(v.peerN)}곳`),
      sf && sf.ratio !== null ? polStat('우리 재단 부채비율', String(sf.ratio), `재무관리목표 · 목표 연도 ${sf.goalYear || '–'}`) : polStat('우리 재단 부채비율', '–', `재무관리목표는 전국 ${n(cache.nFin)}개 기관만 공시합니다(우리 재단은 대상이 아닙니다)`),
      polStat('비교 기관 부채비율(중앙값)', v.peerRatioMedian === null ? '–' : String(Math.round(v.peerRatioMedian * 10) / 10), v.peerRatioMedian === null ? (v.peerRatioN ? `재무관리목표를 공시한 비교 기관이 ${n(v.peerRatioN)}곳뿐이라 중앙값은 내지 않습니다(3곳 이상 필요)` : '재무관리목표를 공시한 비교 기관이 없습니다') : `재무관리목표를 공시한 여성·청소년 기관 ${n(v.peerRatioN)}곳`),
    ].join('');
    const chip = (id, label) => `<button type="button" class="chip ${scope === id ? 'on' : ''}" aria-pressed="${scope === id}" data-act="polPmScope" data-v="${id}">${esc(label)}</button>`;
    const row = (cells, mine) => `<tr${mine ? ' class="on"' : ''}>${cells}</tr>`;
    const isMe = name => R.policyPmIsSelf(name, self), th = name => `<th scope="row">${isMe(name) ? '<span class="bdg check">우리 재단</span> ' : ''}${esc(name)}</th>`;
    const memTbl = v.memRows.length ? `<div class="pol-tbl-w"><table class="pol-tbl"><caption class="pol-sr">인원현황(정원)</caption><thead><tr><th scope="col">기관</th><th scope="col">일반정규직 정원</th><th scope="col">무기계약직 정원</th><th scope="col">합계</th></tr></thead><tbody>${v.memRows.map(r => row(th(r.name) + `<td>${n(r.regular)}</td><td>${n(r.fixed)}</td><td><b>${n(r.total)}</b></td>`, isMe(r.name))).join('')}</tbody></table></div>` : '<p class="muted pol-note">이 범위에 해당하는 기관의 인원현황이 없습니다.</p>';
    const finTbl = v.finRows.length ? `<div class="pol-tbl-w"><table class="pol-tbl"><caption class="pol-sr">재무관리목표</caption><thead><tr><th scope="col">기관</th><th scope="col">목표 연도</th><th scope="col">자산</th><th scope="col">부채</th><th scope="col">자본</th><th scope="col">부채비율</th><th scope="col">매출</th><th scope="col">영업손익</th><th scope="col">당기순손익</th></tr></thead><tbody>${v.finRows.map(r => row(th(r.name) + `<td>${esc(r.goalYear || '–')}</td><td>${n(r.assets)}</td><td>${n(r.debt)}</td><td>${n(r.capital)}</td><td>${r.ratio === null ? '–' : esc(r.ratio)}</td><td>${n(r.sales)}</td><td>${n(r.opProfit)}</td><td>${n(r.netIncome)}</td>`, isMe(r.name))).join('')}</tbody></table></div>` : '<p class="muted pol-note">이 범위에 해당하는 기관의 재무관리목표가 없습니다.</p>';
    const capNote = cache.capped ? '<p class="muted pol-note">받을 수 있는 쪽 수의 한도에 걸려 일부 기관이 빠졌을 수 있습니다.</p>' : '';
    const read = polPmNarrOf(c), readCard = read.length ? `<div class="card2"><div class="ct"><span>이렇게 읽습니다</span><span class="muted">공시 숫자로 만든 설명 · 기준을 문장에 적었습니다 · 보고서 초안에 들어갑니다</span></div><ul class="pol-narr">${read.map(x => `<li class="${esc(x.tone)}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(x.text)}</span></li>`).join('')}</ul></div>` : '';
    return `${readCard}<div class="pol-stats">${cards}</div><div class="seg" role="group" aria-label="비교 범위">${chip('peer', '우리 재단 + 여성·청소년 기관')}${chip('top', '정원 큰 50곳')}</div>
      <section class="card2 pol-wide"><div class="ct"><span>인원현황(정원)</span><span class="muted">${esc(cache.memYear)}년 · 전국 ${n(cache.nMem)}개 기관 중</span></div>${memTbl}</section>
      <section class="card2 pol-wide"><div class="ct"><span>재무관리목표</span><span class="muted">${esc(cache.finYear)}년 · 전국 ${n(cache.nFin)}개 기관 중</span></div>${finTbl}<p class="muted pol-note">금액 단위와 목표 연도의 뜻은 공시 원자료(클린아이)를 확인해 주세요. 한 기관에 목표 연도가 여럿이면 회계연도와 같은 줄을, 없으면 가장 이른 줄을 보입니다.</p></section>
      ${capNote}<p class="muted pol-note">지방출자·출연기관 경영공시(행정안전부·한국지역정보개발원). 비교 기관은 기관 이름에 '여성' 또는 '청소년'이 든 곳이며 사업 성격이 같다는 뜻은 아닙니다. 인원현황은 정원이며 실제 현원과 다를 수 있습니다.</p>${links}`;
  }
