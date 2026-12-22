// GW 비서 · 정책 동향 대시보드(첫 화면) (v1.122, 2026-12-11 사용자 요청 '줄글은 안 읽게 된다, 시각화해서 한눈에 보는 대시보드로, 자세한 것은 탭에서')
// 줄글(해석 문장)을 첫 화면에서 빼고 눈으로 읽는 것만 둔다: 지표 카드(큰 숫자·작은 그림), 마감 띠, 처리 도넛, 주제 비교 막대, 새 자료, 자료 현황 한 표.
// 카드와 그림은 모두 눌러서 자세한 탭으로 간다. 해석 문장은 보고서·근거 탭으로 옮겼다. 계산은 R.policyKpis·R.policyDueStrip·R.policyTopicMatrix(policy-model.mjs).
// 받지 못한 자료는 카드를 만들지 않는다(0이라고 말하지 않는다). 받은 글자는 esc() 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_SEG = {pend: '계류', ok: '가결', off: '폐기', oth: '기타'};
  const polGoV = g => g.mode + '|' + (g.tab || '') + '|' + (g.at || '');
  // 작은 막대 묶음(최근 12개월·주별). 마지막 막대는 집계 중이라 옅게.
  const polMiniBars = (items, part, label) => { const max = Math.max(1, ...items.map(x => x.n)); return `<div class="pol-mb" role="img" aria-label="${esc(label + ': ' + items.map(x => (x.label ? x.label + ' ' : '') + x.n).join(', '))}">${items.map((x, i) => `<span><i class="${part && i === items.length - 1 ? 'part' : ''}" style="--h:${Math.max(4, Math.round(x.n / max * 100))}%"></i>${x.label ? `<em>${esc(x.label)}</em>` : ''}</span>`).join('')}</div>`; };
  // 선 그림(인구처럼 변화 폭이 작은 값): 가장 낮은~높은 값 범위를 넓혀 그린다.
  const polLine = (series, label) => { const lo = Math.min(...series), hi = Math.max(...series), pad = Math.max(1, (hi - lo) * 0.15), y0 = lo - pad, y1 = hi + pad, W = 120, H = 32, pts = series.map((v, i) => `${(i * (W / (series.length - 1))).toFixed(1)},${(H - (v - y0) / (y1 - y0) * H).toFixed(1)}`).join(' '); return `<svg class="pol-line" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" width="100%" height="${H}" role="img" aria-label="${esc(label)}"><polyline points="${W},${H} 0,${H} ${pts}" fill="var(--accent-soft)" stroke="none"/><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`; };
  const polStack = segs => { const tot = segs.reduce((a, x) => a + x.n, 0) || 1; return `<div class="pol-stk" role="img" aria-label="${esc(segs.map(x => (x.label || POL_SEG[x.k]) + ' ' + x.n).join(', '))}">${segs.map(x => `<i class="pol-seg ${esc(x.k)}" style="flex:${x.n}" title="${esc((x.label || POL_SEG[x.k]) + ' ' + x.n + '건 (' + Math.round(x.n / tot * 100) + '%)')}"></i>`).join('')}</div><div class="pol-stkl">${segs.map(x => `<span><i class="pol-dot2 ${esc(x.k)}" aria-hidden="true"></i>${esc(x.label || POL_SEG[x.k])} ${esc(polNum(x.n))}</span>`).join('')}</div>`; };
  // 마감 띠: 오늘(왼쪽)부터 span 일(오른쪽). 점이 가까울수록 급하다(3일 안 빨강, 7일 안 강조).
  const polDueStrip = (v, big) => `<div class="pol-duebar ${big ? 'big' : ''}" role="img" aria-label="${esc('입법예고 마감: ' + (v.pts.length ? v.pts.map(x => 'D-' + x.d).join(', ') : '없음') + (v.over ? `, ${v.span}일 뒤 ${v.over}건` : ''))}">${v.pts.map(x => `<i class="${x.d <= 3 ? 'hot' : x.d <= 7 ? 'soon' : 'far'}" style="left:${Math.min(100, x.d / v.span * 100).toFixed(1)}%" title="${esc('D-' + x.d + ' ' + x.name)}"></i>`).join('')}</div><div class="pol-dueax"><span>오늘</span><span>7일</span><span>${esc(v.span)}일${v.over ? esc(` (+${v.over}건)`) : ''}</span></div>`;
  function polKpiHtml(k) {
    const v = k.viz;
    const viz = !v ? '' : v.type === 'spark' ? (v.zoom ? polLine(v.series, k.label + ' ' + v.note) : polMiniBars(v.series.map(n => ({n})), true, k.label + ' ' + v.note)) : v.type === 'bars' ? polMiniBars(v.bars, true, k.label + ' ' + v.note) : v.type === 'stack' ? polStack(v.segs) : v.type === 'due' ? polDueStrip(v, false) : '';
    return `<button type="button" class="pol-kpi ${esc(k.tone)}" data-act="polNarrGo" data-v="${esc(polGoV(k.go))}" aria-label="${esc(k.label + ' ' + k.value + ', ' + k.sub + ' (자세히 보기)')}"><span class="pol-kpi-k">${esc(k.label)}${k.badge ? `<span class="pol-kb ${esc(k.tone)}">${esc(k.badge)}</span>` : ''}</span><b class="pol-kpi-v">${esc(k.value)}</b><span class="pol-kpi-s">${esc(k.sub)}</span>${viz ? `<div class="pol-kpi-viz">${viz}</div>` : ''}</button>`;
  }
  // 입법예고 마감 띠 카드(큰 띠 + 가까운 4건)
  function polDueCard(c) {
    const rows = c.rows('notice');
    if (!rows) return '';
    const live = R.policyFeedSort('notice', rows, c.t8), v = R.policyDueStrip(rows, c.t8, 30);
    const near = live.slice(0, 4).map(r => { const d = R.policyDday(r.due, c.t8); return `<li><span class="pol-dd ${d <= 3 ? 'hot' : ''}">${esc(R.policyDdayText(d))}</span>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.name)}</a>` : esc(r.name)}</li>`; }).join('');
    return `<div class="card2"><div class="ct"><span>입법예고 마감 띠</span><button type="button" class="btn sm ghost" data-act="polNarrGo" data-v="library|notice|">전체 ${esc(polNum(live.length))}건</button></div>${live.length ? polDueStrip(v, true) + `<ul class="pol-duel">${near}</ul>` : '<p class="muted pol-note">의견을 받고 있는 입법예고가 없습니다.</p>'}</div>`;
  }
  // 법안 처리 도넛 + 소관 위원회 상위. 범례를 누르면 자료의 법률안을 그 결과로 거른다.
  function polDonutCard(c) {
    if (!c.bill || !c.bill.full) return '';
    const st = R.policyBillStats(c.bill.rows);
    if (!st.total) return '';
    let acc = 0;
    const arcs = st.status.map(x => { const pct = x.n / st.total * 100, a = `<circle class="pol-dn ${esc(polStKind(x.label))}" cx="21" cy="21" r="15.915" fill="none" stroke-width="6" stroke-dasharray="${pct.toFixed(2)} ${(100 - pct).toFixed(2)}" stroke-dashoffset="${(25 - acc).toFixed(2)}"><title>${esc(x.label + ' ' + x.n + '건')}</title></circle>`; acc += pct; return a; }).join('');
    const leg = st.status.map(x => `<button type="button" class="pol-leg" data-act="polSt" data-v="${esc(x.label)}"><i class="pol-dot2 ${esc(polStKind(x.label))}" aria-hidden="true"></i>${esc(x.label)} <b>${esc(polNum(x.n))}</b><span class="muted">${esc((x.n / st.total * 100).toFixed(0))}%</span></button>`).join('');
    const top = st.committees.slice(0, 4), max = top[0].n;
    const cm = top.map(x => `<li><span class="pol-cm-n">${esc(x.label)}</span><i style="--w:${Math.max(3, Math.round(x.n / max * 100))}%"></i><b>${esc(polNum(x.n))}건</b></li>`).join('');
    return `<div class="card2"><div class="ct"><span>법안 처리 현황</span><span class="muted">${esc(polNum(st.total))}건 · 누르면 목록</span></div><div class="pol-donut"><svg viewBox="0 0 42 42" width="120" height="120" role="img" aria-label="${esc('법안 처리 현황: ' + st.status.map(x => x.label + ' ' + x.n).join(', '))}"><circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--soft)" stroke-width="6"/>${arcs}<text x="21" y="22.5" text-anchor="middle" font-size="6.5" font-weight="700" fill="var(--fg)">${esc(polNum(st.total))}</text><text x="21" y="28.3" text-anchor="middle" font-size="4.3" fill="var(--muted)">건</text></svg><div class="pol-donut-l">${leg}</div></div><div class="pol-k pol-cmh">소관 위원회 상위</div><ul class="pol-cm">${cm}</ul></div>`;
  }
  // 주제 비교 막대: 최근 3개월 발의 건수를 주제별 가로 막대로. 이름을 누르면 그 주제로 바꾼다.
  function polTopicBars(c) {
    const p = c.p, ts = polCompareTopics(p);
    const m = R.policyTopicMatrix(ts.map(t => ({id: t.id, label: t.label, bills: p.cache['bill:' + polCk(t)] || null, notices: (p.cache['notice:' + polCk(t)] || {}).rows || null})), c.ym, c.t8, p.snap && p.snap.prev), full = m.filter(r => r.trend && r.trend.full);
    if (!full.length) return '';
    const max = Math.max(1, ...full.map(r => r.trend.recent3)), LV = {up: ['늘어남', 'check'], down: ['줄어듦', 'info'], flat: ['', '']};
    return `<div class="card2"><div class="ct"><span>주제별 최근 3개월 발의</span><button type="button" class="btn sm ghost" data-act="polCompareOpen">비교표</button></div><ul class="pol-tb">${full.map(r => { const t = r.trend, lv = LV[t.level] || LV.flat; return `<li class="${p.topic === r.id ? 'on' : ''}"><button type="button" class="pol-tb-n" data-act="polTopic" data-v="${esc(r.id)}" aria-pressed="${p.topic === r.id}">${esc(r.label)}</button><span class="pol-tb-bar"><i style="--w:${Math.max(2, Math.round(t.recent3 / max * 100))}%"></i></span><b>${esc(t.recent3)}건</b>${lv[0] ? `<span class="bdg ${esc(lv[1])}">${esc(lv[0])}</span>` : '<span class="pol-tb-sp"></span>'}${r.notice && r.notice.soon ? `<span class="pol-soon" title="7일 안 마감 입법예고">⚠ ${esc(r.notice.soon)}</span>` : ''}</li>`; }).join('')}</ul></div>`;
  }
  // 새 자료(최대 5건): 지난 방문 이후 나온 것. 지원 서비스는 날짜가 수정일이라 새 자료로 세지 않는다.
  function polNewCard(c) {
    const p = c.p, was = p.snap && p.snap.prev && p.snap.prev.t && p.snap.prev.t[c.topic.id], ord = p.cache['ordin:bucheon:' + polCk(c.topic)];
    const found = R.policyNewItems({t8: c.t8, prevVisit: p.prev, notices: c.rows('notice'), noticePrev: was && was.nt, bills: c.bill && c.bill.rows, petitions: c.rows('petition'), reports: c.rows('report'), gov: c.rows('gov'), laws: c.law && c.law.rows, ordins: ord && ord.rows, rules: c.rows('rule'), expcs: c.rows('expc')}, 99), items = found.slice(0, 5);
    const srcOf = {'법률안': '열린국회정보', '입법예고': '열린국회정보', '청원': '열린국회정보', '연구보고서': '국회입법조사처', '정부 발표': '정책브리핑', '법령': '법제처', '자치법규': '법제처', '행정규칙': '법제처', '법령해석': '법제처'};
    const li = items.map(x => `<li class="pol-li">${x.url ? `<a class="pol-row" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">` : '<div class="pol-row">'}<span class="pol-d">${esc(x.when || R.policyDateText(x.date))}</span><span class="pol-t"><span class="bdg info">${esc(x.kind)}</span> ${esc(x.name)}</span>${x.sub ? `<span class="pol-sub">${esc(x.sub)}</span>` : ''}${x.url ? ic('ext') + '</a>' : '</div>'}${polPin(x.kind, srcOf[x.kind] || '', x.name, x.date, x.url)}</li>`).join('');
    return `<div class="card2"><div class="ct"><span>지난 방문 이후 새 자료</span><span class="muted">${p.prev ? esc(R.policyDateText(p.prev)) + ' 이후' + (found.length ? ` · ${esc(found.length)}건${found.length > items.length ? ` 중 ${esc(items.length)}건` : ''}` : '') : ''}</span></div>${!p.prev ? '<p class="muted pol-note">처음 열어서 비교할 기준이 없습니다. 다음에 열 때부터 새로 나온 자료를 보여 드립니다.</p>' : items.length ? `<ul class="pol-list">${li}</ul>` : '<p class="muted pol-note">새로 나온 자료가 없습니다(법률안·법령·조례·행정규칙·법령해석·청원·보고서·정부 발표의 날짜 기준).</p>'}</div>`;
  }
  function polFieldQuickCard(c) {
    const ben = c.rows('benefit') || [], yth = c.rows('ythp') || [], ord = c.ord ? c.ord.rows : [];
    const bcB = ben.filter(r => /부천/.test(r.ctpvNm || r.sggNm || r.org || '')).length;
    const go = (tab, label, n) => `<button type="button" class="btn sm" data-act="polNarrGo" data-v="library|${tab}|">${esc(label)}${Number.isFinite(n) ? ` <b>${esc(polNum(n))}</b>` : ''}</button>`;
    const items = [
      go('benefit', '부천 지원 서비스', bcB || ben.length),
      yth.length || c.topic.id === 'young' || c.topic.id === 'youth' ? go('ythp', '온통청년 정책', yth.length) : '',
      c.youth && c.fview ? go('facility', '부천 수련시설', c.fview.length) : '',
      c.youth && c.cert ? go('cert', '인증 프로그램', c.cert.n) : '',
      go('ordin', '부천시 자치법규', ord.length),
      `<button type="button" class="btn sm primary" data-act="polMode" data-v="local">부천 현장·인구 자세히 →</button>`,
    ].filter(Boolean).join('');
    return `<div class="card2"><div class="ct"><span>시설·현장 바로 보기</span><span class="muted">부천시 지원·시설·조례 중심</span></div><div class="acts">${items}</div></div>`;
  }
  function polDashMode(c) {
    if (c.p.role === 'public-management' && typeof polPublicManagementView === 'function') return polPublicManagementView(c);
    const p = c.p, topic = c.topic, parts = R.policyHeadParts(topic.label, c.narr), isField = p.role !== 'plan';
    const popPts = polPopSeriesFor(topic);
    const kpis = R.policyKpis({t8: c.t8, trend: c.trend, bills: c.bill && c.bill.full ? c.bill.rows : null, notices: c.rows('notice'), gov: c.rows('gov'), benefits: c.rows('benefit'), popPts, popChange: c.pc, ageLabel: c.age[1], facility: c.fac, certN: c.cert ? c.cert.n : 0});
    const full = c.bill && c.bill.full, left = full ? polTrendChart(topic, c.bill, {table: false}) : polTotalsChart();
    const grid = (a, b) => (a || b ? `<div class="pol-grid2">${a}${b}</div>` : '');
    const kp = kpis.length ? `<div class="pol-kpis">${kpis.map(polKpiHtml).join('')}</div>` : `<div class="empty pol-empty"><b>${p.busy ? '자료를 받는 중입니다' : p.err['bill:' + polCk(topic)] ? '이 주제의 법률안을 받지 못했습니다' : '받은 자료가 아직 없습니다'}</b>${p.busy ? '' : esc(p.err['bill:' + polCk(topic)] || '다시 받거나 데이터 연결을 확인해 보세요.')}${p.busy ? '' : '<div class="acts"><button class="btn primary" data-act="polRefresh">다시 받기</button></div>'}</div>`;
    const lead = parts.length ? `<section class="pol-lead2" aria-label="${esc('‘' + topic.label + '’ 핵심')}"><div class="pol-lead2-h"><span class="pol-lead2-t">‘${esc(topic.label)}’ 지금 볼 것</span><span class="muted">${isField ? '현장·상담 실무 기준 요약' : '기획·정책 추이 기준 요약'}</span></div><ul>${parts.slice(0, 3).map(x => `<li class="${esc(x.tone || '')}${x.calm ? ' calm' : ''}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(x.text)}.</span>${x.go ? `<button type="button" class="btn sm ghost" data-act="polNarrGo" data-v="${esc(polGoV(x.go))}">보기</button>` : ''}</li>`).join('')}</ul></section>` : '';
    const dashboard = isField
      ? `${lead}${polFieldQuickCard(c)}${grid(polNewCard(c), polDueCard(c))}<h3 class="pol-bh">자료 현황 한 표</h3>${polBoardHtml(c)}`
      : `${lead}${kp}${grid(left, polDueCard(c))}${grid(polDonutCard(c), polTopicBars(c))}${polNewCard(c)}<h3 class="pol-bh">자료 현황 한 표</h3>${polBoardHtml(c)}`;
    const oldCharts = `<details class="card2"><summary><b>이전 차트·분석 모음</b><span class="muted">필요할 때 펼쳐 보기 · 월별 발의, 처리 현황, 주제 비교, 정부 발표, 마감·지표</span></summary><div class="pol-grid">${c.bill && c.bill.full ? polTrendChart(topic, c.bill) + polWhy('bills') + polStatusCard(topic, c.bill) + polWhy('status') : polTotalsChart()}${polDonutCard(c)}${polTopicBars(c)}${polWeeklyCard(c)}${polDueCard(c)}${polNoticeCard(c)}${kpis.length ? `<div class="pol-kpis">${kpis.map(polKpiHtml).join('')}</div>` : ''}</div></details>`;
    return `${dashboard}${oldCharts}`;
  }
