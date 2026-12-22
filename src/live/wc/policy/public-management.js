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
  // 접힌 영역의 열림은 policyState() 에 둔다. 누르는 순간에는 아직 바뀌기 전이라 지금 상태의 반대가 새 상태다(펼치고 접는 일은 브라우저가 한다).
  HOME_ACTS.polPmFold = (el, v) => { const p = policyState(), d = el.closest('details'); p.pmFold = {...p.pmFold, [v]: !(d && d.open)}; };
  function polPmFold(id, title, sub, body) {
    const open = !!(policyState().pmFold || {})[id];
    return `<details class="pol-pm-fold"${open ? ' open' : ''}><summary data-act="polPmFold" data-v="${esc(id)}"><b>${esc(title)}</b> <span class="muted">${esc(sub)}</span></summary>${body}</details>`;
  }
  // 점그림 한 장. 가로 자리는 퍼센트, 점 크기와 글자는 px 라 폭이 달라져도 찌그러지지 않는다. 좁은 폭용은 쌓는 간격이 넓어 따로 그린다.
  function polPmDots(first, width, cls) {
    const g = R.policyPmPlot(first, width), top = 40, base = top + g.h, end = g.ticks.length - 1, at = s => (s === 'end' ? -6 : 6);
    const tick = (t, i) => `<text x="${t.x}%" y="${base + 18}" text-anchor="${i === 0 ? 'start' : i === end ? 'end' : 'middle'}">${polNum(t.v)}명</text>`;
    const dot = d => `<circle class="${d.me ? 'me' : 'pt'}" cx="${d.x}%" cy="${base - d.up}" r="${d.me ? 7 : 4.5}"><title>${esc((d.me ? '우리 재단 · ' : '') + d.name)} 정원 ${polNum(d.total)}명</title></circle>`;
    const m = g.median, s = g.self;
    return `<svg class="pol-pm-plot ${cls}" role="img" aria-label="${esc(first.label)}" width="100%" height="${base + 24}"><line class="ax" x1="0" x2="100%" y1="${base}" y2="${base}"/>${m ? `<line class="md" x1="${m.x}%" x2="${m.x}%" y1="4" y2="${base}"/>` : ''}${s ? `<line class="ld" x1="${s.x}%" x2="${s.x}%" y1="22" y2="${base - s.up}"/>` : ''}${g.dots.map(dot).join('')}${g.ticks.map(tick).join('')}${m ? `<text x="${m.x}%" dx="${at(m.side)}" y="13" text-anchor="${m.side}">비교 기관 중앙값 ${polNum(Math.round(first.median))}명</text>` : ''}${s ? `<text class="me" x="${s.x}%" dx="${at(s.side)}" y="32" text-anchor="${s.side}">우리 재단 ${polNum(first.me)}명</text>` : ''}</svg>`;
  }
  // 이름은 부르는 쪽에서 esc() 해서 넘긴다.
  const polPmBar = (nameHtml, val, unit, max, me) => `<li${me ? ' class="me"' : ''}><span>${nameHtml}</span><i aria-hidden="true"><u style="width:${Math.max(val > 0 ? 1 : 0, Math.round(val / max * 1000) / 10)}%"></u></i><b>${polNum(val)}${unit}</b></li>`;
  function polPmFirstHtml(cache, v) {
    const f = R.policyPmFirst(cache.mem, R.POLICY_PM_SELF, {memYear: cache.memYear}), sh = f.share, big = Math.max(sh.self || 0, sh.peer || 0) > 50 ? 100 : 50;
    const plot = f.peerN ? `<h4>기관별 정원 분포 <span>점 하나가 기관 하나 · ${esc(cache.memYear)}년 공시</span></h4>${polPmDots(f, 700, 'w')}${polPmDots(f, 250, 'n')}${f.blank ? `<p class="muted pol-note">정원 값이 비어 있는 ${polNum(f.blank)}곳은 점으로 그리지 않았습니다.</p>` : ''}` : '';
    const rows = [sh.self === null ? '' : polPmBar('우리 재단', sh.self, '%', big, true), sh.peer === null ? '' : polPmBar('비교 기관 중앙값', sh.peer, '%', big, false)].join('');
    const share = rows ? `<h4>무기계약직 비중 <span>정원 기준</span></h4><ul class="pol-pm-bars">${rows}</ul>${sh.peer === null ? '<p class="muted pol-note">비중을 아는 비교 기관이 3곳보다 적어 중앙값은 내지 않습니다.</p>' : ''}` : '';
    const max = Math.max(1, ...f.near.map(r => r.total));
    const near = f.near.length ? `<h4>정원이 비슷한 기관</h4><ul class="pol-pm-bars">${f.near.map(r => polPmBar(esc(r.me ? '우리 재단' : R.policyPmShort(r.name)), r.total, '명', max, r.me)).join('')}</ul>` : '';
    return `<section class="pol-pm" aria-label="경영 비교 요약"><h3>${esc(f.head)}</h3>${plot}${share}${near}<p class="pol-pm-fin">${esc(R.policyPmFinLine(v, {nFin: cache.nFin}))}</p></section>`;
  }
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
    const chip = (id, label) => `<button type="button" class="chip ${scope === id ? 'on' : ''}" aria-pressed="${scope === id}" data-act="polPmScope" data-v="${id}">${esc(label)}</button>`;
    const row = (cells, mine) => `<tr${mine ? ' class="on"' : ''}>${cells}</tr>`;
    const isMe = name => R.policyPmIsSelf(name, self), th = name => `<th scope="row">${isMe(name) ? '<span class="bdg check">우리 재단</span> ' : ''}${esc(name)}</th>`;
    const memTbl = v.memRows.length ? `<div class="pol-tbl-w"><table class="pol-tbl"><caption class="pol-sr">인원현황(정원)</caption><thead><tr><th scope="col">기관</th><th scope="col">일반정규직 정원</th><th scope="col">무기계약직 정원</th><th scope="col">합계</th></tr></thead><tbody>${v.memRows.map(r => row(th(r.name) + `<td>${n(r.regular)}</td><td>${n(r.fixed)}</td><td><b>${n(r.total)}</b></td>`, isMe(r.name))).join('')}</tbody></table></div>` : '<p class="muted pol-note">이 범위에 해당하는 기관의 인원현황이 없습니다.</p>';
    const finTbl = v.finRows.length ? `<div class="pol-tbl-w"><table class="pol-tbl"><caption class="pol-sr">재무관리목표</caption><thead><tr><th scope="col">기관</th><th scope="col">목표 연도</th><th scope="col">자산</th><th scope="col">부채</th><th scope="col">자본</th><th scope="col">부채비율</th><th scope="col">매출</th><th scope="col">영업손익</th><th scope="col">당기순손익</th></tr></thead><tbody>${v.finRows.map(r => row(th(r.name) + `<td>${esc(r.goalYear || '–')}</td><td>${n(r.assets)}</td><td>${n(r.debt)}</td><td>${n(r.capital)}</td><td>${r.ratio === null ? '–' : esc(r.ratio)}</td><td>${n(r.sales)}</td><td>${n(r.opProfit)}</td><td>${n(r.netIncome)}</td>`, isMe(r.name))).join('')}</tbody></table></div>` : '<p class="muted pol-note">이 범위에 해당하는 기관의 재무관리목표가 없습니다.</p>';
    const capNote = cache.capped ? '<p class="muted pol-note">받을 수 있는 쪽 수의 한도에 걸려 일부 기관이 빠졌을 수 있습니다.</p>' : '';
    const read = polPmNarrOf(c);
    const tables = `<div class="seg" role="group" aria-label="비교 범위">${chip('peer', '우리 재단 + 여성·청소년 기관')}${chip('top', '정원 큰 50곳')}</div>
      <section><h4>인원현황(정원) <span>${esc(cache.memYear)}년 · 전국 ${n(cache.nMem)}개 기관 중</span></h4>${memTbl}</section>
      <section><h4>재무관리목표 <span>${esc(cache.finYear)}년 · 전국 ${n(cache.nFin)}개 기관 중</span></h4>${finTbl}<p class="muted pol-note">금액 단위와 목표 연도의 뜻은 공시 원자료(클린아이)를 확인해 주세요. 한 기관에 목표 연도가 여럿이면 회계연도와 같은 줄을, 없으면 가장 이른 줄을 보입니다.</p></section>`;
    const narr = `<ul class="pol-narr">${read.map(x => `<li class="${esc(x.tone)}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(x.text)}</span></li>`).join('')}</ul>`;
    return `${polPmFirstHtml(cache, R.policyPmView(cache.fin, cache.mem, 'peer', self))}${polPmFold('table', '기관 전체 표', `인원현황 ${n(v.memRows.length)}곳 · 재무관리목표 ${n(v.finRows.length)}곳`, tables)}${read.length ? polPmFold('read', '이렇게 읽습니다', '보고서 초안에 들어가는 문장', narr) : ''}
      ${capNote}<p class="muted pol-note">지방출자·출연기관 경영공시(행정안전부·한국지역정보개발원). 비교 기관은 기관 이름에 '여성' 또는 '청소년'이 든 곳이며 사업 성격이 같다는 뜻은 아닙니다. 인원현황은 정원이며 실제 현원과 다를 수 있습니다.</p>${links}`;
  }
