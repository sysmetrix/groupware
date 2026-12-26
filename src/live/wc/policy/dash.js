// GW 비서 · 정책 동향 대시보드(첫 화면) (v1.122, 2026-12-11 사용자 요청 '줄글은 안 읽게 된다, 시각화해서 한눈에 보는 대시보드로, 자세한 것은 탭에서')
// 줄글(해석 문장)을 첫 화면에서 빼고 눈으로 읽는 것만 둔다: 지표 카드(큰 숫자·작은 그림), 마감 띠, 처리 도넛, 주제 비교 막대, 새 자료, 자료 현황 한 표.
// 카드와 그림은 모두 눌러서 자세한 탭으로 간다. 해석 문장은 보고서·근거 탭으로 옮겼다. 계산은 R.policyKpis·R.policyDueStrip·R.policyTopicMatrix(policy-model.mjs).
// 받지 못한 자료는 카드를 만들지 않는다(0이라고 말하지 않는다). 받은 글자는 esc() 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_SEG = {pend: '계류', ok: '가결', off: '폐기', oth: '기타'};
  const polGoV = g => g.mode + '|' + (g.tab || '') + '|' + (g.at || '') + (g.st ? '|' + g.st : ''); // st: 법률안을 그 처리 결과만 거른다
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
  // [보기] 단추: 여는 곳이 둘이면(국회·부처 입법예고) 각각 둔다.
  const polSee = x => { const l = x.goes && x.goes.length ? x.goes : x.go ? [x.go] : [], b = l.map(g => `<button type="button" class="btn sm ghost" data-act="polNarrGo" data-v="${esc(polGoV(g))}">${esc(g.label ? g.label + ' ' : '')}보기</button>`).join(''); return l.length > 1 ? `<span>${b}</span>` : b; };
  // 입법예고 마감 띠 카드(국회·부처를 합친 큰 띠 + 가까운 4건). 종류마다 건수가 적힌 단추가 그 목록을 연다.
  function polDueCard(c) {
    const nt = R.policyNotices(c.rows('notice'), c.rows('mnotice'), c.t8);
    if (!nt) return '';
    const live = nt.rows, v = R.policyDueStrip(live, c.t8, 30), two = nt.feeds.length > 1;
    const near = live.slice(0, 4).map(r => { const d = R.policyDday(r.due, c.t8); return `<li><span class="pol-dd ${d <= 3 ? 'hot' : ''}">${esc(R.policyDdayText(d))}</span>${two ? `<span class="muted">${esc(r.kind.slice(0, 2))}</span>` : ''}${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.name)}</a>` : esc(r.name)}</li>`; }).join('');
    return `<div class="card2"><div class="ct"><span>${esc(nt.name)} 마감 띠</span><span>${nt.feeds.map(f => `<button type="button" class="btn sm ghost" data-act="polNarrGo" data-v="library|${esc(f.k)}|">${two ? esc(f.kind.slice(0, 2)) : '전체'} ${esc(polNum(f.rows.length))}건</button>`).join('')}</span></div>${live.length ? polDueStrip(v, true) + `<ul class="pol-duel">${near}</ul>` : '<p class="muted pol-note">의견을 받고 있는 ' + esc(nt.name) + '가 없습니다.</p>'}</div>`;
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
    const m = R.policyTopicMatrix(ts.map(t => ({id: t.id, label: t.label, bills: polCmpBills(p, t), notices: (p.cache['notice:' + polCk(t)] || {}).rows || null})), c.ym, c.t8, p.snap && p.snap.prev), full = m.filter(r => r.trend && r.trend.full);
    if (!full.length) return '';
    const max = Math.max(1, ...full.map(r => r.trend.recent3)), LV = {up: ['늘어남', 'check'], down: ['줄어듦', 'info'], flat: ['', '']};
    return `<div class="card2"><div class="ct"><span>주제별 최근 3개월 발의</span><button type="button" class="btn sm ghost" data-act="polCompareOpen">비교표</button></div><ul class="pol-tb">${full.map(r => { const t = r.trend, lv = LV[t.level] || LV.flat; return `<li class="${p.topic === r.id ? 'on' : ''}"><button type="button" class="pol-tb-n" data-act="polTopic" data-v="${esc(r.id)}" aria-pressed="${p.topic === r.id}">${esc(r.label)}</button><span class="pol-tb-bar"><i style="--w:${Math.max(2, Math.round(t.recent3 / max * 100))}%"></i></span><b>${esc(t.recent3)}건</b>${lv[0] ? `<span class="bdg ${esc(lv[1])}">${esc(lv[0])}</span>` : '<span class="pol-tb-sp"></span>'}${r.notice && r.notice.soon ? `<span class="pol-soon" title="7일 안 마감 국회 입법예고">⚠ ${esc(r.notice.soon)}</span>` : ''}</li>`; }).join('')}</ul></div>`;
  }
  // 새 자료 계산의 입력(정책·기획의 새 자료 카드와 시설·현장 첫 목록이 함께 쓴다)
  function polNewInput(c) {
    const p = c.p, was = p.snap && p.snap.prev && p.snap.prev.t && p.snap.prev.t[c.topic.id], ord = p.cache['ordin:bucheon:' + polCk(c.topic)];
    return {t8: c.t8, prevVisit: p.prev, notices: c.rows('notice'), mnotices: c.rows('mnotice'), council: c.rows('council'), grants: c.rows('grant'), noticePrev: was && was.nt, bills: c.bill && c.bill.rows, petitions: c.rows('petition'), reports: c.rows('report'), gov: c.rows('gov'), laws: c.law && c.law.rows, ordins: ord && ord.rows, rules: c.rows('rule'), expcs: c.rows('expc')};
  }
  // 새 자료 종류 이름 → 자료 탭 id(출처는 POL_SRC, 오류 이름은 polFailKey 로 찾는다)
  const POL_NEW_ID = {'국회 입법예고': 'notice', '부처 입법예고': 'mnotice', '법률안': 'bill', '청원': 'petition', '연구보고서': 'report', '정부 발표': 'gov', '법령': 'law', '자치법규': 'ordin', '행정규칙': 'rule', '법령해석': 'expc', '부천시의회': 'council', '공모사업': 'grant'};
  const polNewPin = x => polPin(x.kind, POL_SRC[POL_NEW_ID[x.kind]] || '', x.name, x.date, x.url, polRcv(x.sub)), polNewTag = x => (x.tag ? `<span class="bdg check">${esc(x.tag)}</span> ` : '');
  // 새 자료(최대 5건): 지난 방문 이후 나온 것. 지원 서비스는 날짜가 수정일이라 새 자료로 세지 않는다.
  function polNewCard(c) {
    const p = c.p, inp = polNewInput(c), f = R.policyFieldFeed(inp), found = R.policyNewItems(inp, 99), items = found.slice(0, 5), got = Object.keys(POL_NEW_ID).filter(k => !f.miss.includes(k) && !(f.blind && k === '국회 입법예고'));
    const li = items.map(x => `<li class="pol-li">${x.url ? `<a class="pol-row" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">` : '<div class="pol-row">'}<span class="pol-d">${esc(x.when || R.policyDateText(x.date))}</span><span class="pol-t"><span class="bdg info">${esc(x.kind)}</span> ${polNewTag(x)}${esc(x.name)}</span>${x.sub ? `<span class="pol-sub">${esc(x.sub)}</span>` : ''}${x.url ? ic('ext') + '</a>' : '</div>'}${polNewPin(x)}</li>`).join('');
    return `<div class="card2"><div class="ct"><span>지난 방문 이후 새 자료</span><span class="muted">${p.prev ? esc(R.policyDateText(p.prev)) + ' 이후' + (found.length ? ` · ${esc(found.length)}건${found.length > items.length ? ` 중 ${esc(items.length)}건` : ''}` : '') : ''}</span></div>${!p.prev ? '<p class="muted pol-note">처음 열어서 비교할 기준이 없습니다. 다음에 열 때부터 새로 나온 자료를 보여 드립니다.</p>' : items.length ? `<ul class="pol-list">${li}</ul>` : `<p class="muted pol-note">${got.length ? `받은 자료(${esc(got.join('·'))})에는 새로 나온 것이 없습니다.` : '아직 받은 자료가 없습니다.'}</p>`}${p.prev && got.length && f.miss.length ? `<p class="muted pol-note">아직 받지 못해 세지 않은 자료: ${esc(f.miss.join(', '))}</p>` : ''}${f.blind ? '<p class="muted pol-note">새 국회 입법예고는 비교할 지난 목록이 없어 가려내지 못했습니다.</p>' : ''}</div>`;
  }
  // ---- 시설·현장 첫 화면: 한 문장 → 챙길 목록 → 시설 막대 → 지원 서비스·인구 → 바로가기 한 줄 → 접힌 현황 표 ----
  const POL_FF_WAIT = {'연결 필요': '데이터를 연결하면 보입니다', '조회 못 함': '조회하지 못했습니다', '받는 중': '받는 중입니다', '아직 받지 않음': '아직 받지 않았습니다'};
  function polFieldTodo(c, state, m) {
    const p = c.p, errs = Object.keys(POL_NEW_ID).filter(k => p.err[polFailKey(POL_NEW_ID[k], {topic: c.topic, region: {id: 'bucheon'}})]); // 이 화면은 늘 부천시 자치법규를 쓴다
    const f = R.policyFieldFeed(polNewInput(c)), lead = R.policyFieldLead(f, state, {m, busy: !!p.busy, errs});
    const li = f.items.map(x => `<li class="pol-li">${x.url ? `<a class="pol-row" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">` : '<div class="pol-row">'}<span class="pol-d"><b class="${x.hot ? 'hot' : ''}">${esc(x.when)}</b> ${esc(x.kind)}</span><span class="pol-t">${polNewTag(x)}${esc(x.name)}</span>${x.sub ? `<span class="pol-sub">${esc(x.sub)}</span>` : ''}${x.url ? ic('ext') + '</a>' : '</div>'}${polNewPin(x)}</li>`).join('');
    const acts = [
      ...f.more.map(([tab, kind, n]) => `<button type="button" class="btn sm" data-act="${tab === 'grant' ? 'polGrant' : 'polNarrGo'}" data-v="${tab === 'grant' ? 'all' : `library|${esc(tab)}|`}">${esc(kind)} 전체 ${esc(polNum(n))}건</button>`),
      f.moreNews ? '<button type="button" class="btn sm" data-act="polNarrGo" data-v="library|all|">새 자료 더 보기</button>' : '',
      f.miss.includes('국회 입법예고') && state === '연결 필요' ? '<button type="button" class="btn sm" data-act="polConnOpen" data-v="assembly">열린국회 연결</button>' : '',
      !f.kinds.length && !p.busy && [state, m].some(s => s === '조회 못 함' || s === '아직 받지 않음') ? `<button type="button" class="btn sm" data-act="polRefresh">${[state, m].includes('조회 못 함') ? '다시 받기' : '받기'}</button>` : '',
    ].join('');
    return `<section class="pol-ff-todo" aria-labelledby="polFfH"><h2 class="pol-ff-h" id="polFfH">${esc(lead.text)}</h2>${li ? `<ul class="pol-list">${li}</ul>` : ''}${acts ? `<div class="acts">${acts}</div>` : ''}${lead.notes.length ? `<p class="muted pol-note">${esc(lead.notes.join(' '))}</p>` : ''}</section>`;
  }
  // 시설 막대: 줄 전체가 단추라 키보드로도 닿고, 재단 운영은 진한 막대와 '재단' 글자로 함께 알린다. 자료가 없으면 구역을 만들지 않는다.
  function polFieldFac(c) {
    const f = R.policyFieldFacilities(c.youth ? c.fview : null);
    if (!f.rows.length) return '';
    const li = f.rows.map(r => `<li><button type="button" class="${r.ours ? 'me' : ''}" data-act="polFacGo" data-v="${esc(r.id)}" aria-label="${esc(`${r.name}${r.ours ? ', 재단 운영' : ''}, 신고된 수련활동 ${polNum(r.n)}개, 시설 상세 보기`)}"><span class="pol-ff-n">${r.ours ? '<span class="bdg check">재단</span> ' : ''}${esc(r.name)}</span><span class="pol-ff-bar" aria-hidden="true"><i style="--w:${esc(r.w)}%"></i></span><b>${esc(polNum(r.n))}개</b></button></li>`).join('');
    return `<section aria-labelledby="polFfFac"><h3 class="pol-ff-s" id="polFfFac">시설별 신고된 수련활동 <span>${f.ours ? '진한 막대가 재단 운영' : '부천시 수련시설'}</span></h3><ul class="pol-ff-f">${li}</ul>${f.miss ? `<p class="muted pol-note">신고 자료를 확인하지 못한 시설 ${esc(polNum(f.miss))}곳은 뺐습니다.</p>` : ''}</section>`;
  }
  // 지원 서비스 띠와 인구 선은 누르면 자세한 곳으로 가는 단추다. 못 받았으면 숫자 대신 까닭을 적는다.
  const polFieldGo = (v, label, title, note, inner) => `<button type="button" class="pol-ff-c" data-act="polNarrGo" data-v="${esc(v)}" aria-label="${esc(label)}"><span class="pol-ff-s">${esc(title)} <span>${esc(note)}</span></span>${inner}</button>`;
  function polFieldSupport(c, state) {
    const s = R.policyFieldSupport(c.rows('benefit'), c.t8), t = '관련 지원 서비스';
    if (!s) return polFieldGo('library|benefit|', `${t}: ${POL_FF_WAIT[state]}`, t, POL_FF_WAIT[state], '');
    const said = s.segs.map(x => `${x.label} ${polNum(x.n)}건`).join(', '), segs = s.segs.map((x, i) => (x.n ? `<i class="s${i}" style="flex:${esc(x.n)}"></i>` : '')).join('');
    return polFieldGo('library|benefit|', `${t} ${polNum(s.total)}건: ${said}. 목록 보기`, t, polNum(s.total) + '건', `${segs ? `<span class="pol-ff-st" role="img" aria-label="${esc(said)}">${segs}</span>` : ''}<span class="pol-ff-l">${s.segs.map((x, i) => `<span><i class="s${i}" aria-hidden="true"></i>${esc(x.label)} <b>${esc(polNum(x.n))}</b></span>`).join('')}</span>`);
  }
  function polFieldPop(c) {
    const d = R.policyFieldPop(polPopSeriesFor(c.topic), c.pc), grp = c.age[1] || '전체', t = `부천시 ${grp} 인구`, state = c.noKey ? '연결 필요' : c.p.err[R.policyPopGroupIsLegacy(polTopicGroup(c.topic)) ? 'pop' : 'popg'] ? '조회 못 함' : '받는 중'; // 청소년·청년·전체가 아닌 무리는 경기도 자료(popg)로 본다
    if (!d) return polFieldGo('local||pop', `${t}: ${POL_FF_WAIT[state]}`, t, POL_FF_WAIT[state], '');
    const a = d.pts[0], b = d.pts[d.pts.length - 1], said = a ? `${a.label} ${polNum(a.v)}명에서 ${b.label} ${polNum(b.v)}명` : `${polNum(d.now)}명`;
    return polFieldGo('local||pop', `${t}: ${said}${d.change ? ', ' + d.change : ''}. 지역 인구 보기`, t, d.change, a ? `${polLine(d.pts.map(x => x.v), `${t} 추이: ${said}`)}<span class="pol-ff-ax"><span>${esc(a.label)} <b>${esc(polNum(a.v))}</b></span><span>${esc(b.label)} <b>${esc(polNum(b.v))}</b></span></span>` : `<span class="pol-ff-l"><b>${esc(polNum(d.now))}명</b></span>`);
  }
  // 바로가기 한 줄. 받지 못한 종류는 건수를 적지 않는다(지원 서비스는 바로 위 띠가 같은 곳을 연다).
  function polFieldLinks(c) {
    const yth = c.rows('ythp'), cou = c.rows('council'), us = cou && cou.filter(r => r.tag).length, gr = c.rows('grant'), ord = c.p.cache['ordin:bucheon:' + polCk(c.topic)];
    const go = (tab, label, n) => `<button type="button" class="btn sm ghost" data-act="polNarrGo" data-v="library|${esc(tab)}|">${esc(label)}${Number.isFinite(n) ? ` <b>${esc(polNum(n))}</b>` : ''}</button>`;
    const items = [
      go('council', '부천시의회' + (us ? `(재단 관련 ${us}건 포함)` : ''), cou && cou.length),
      go('grant', '공모사업' + (gr ? `(주제 관련 ${gr.filter(r => r.tag).length || '없음'})` : ''), gr && gr.length),
      yth || c.topic.id === 'young' || c.topic.id === 'youth' ? go('ythp', '온통청년 정책', yth ? R.policyFeedSort('ythp', yth, c.t8).length : null) : '',
      c.youth ? go('facility', '부천 수련시설', c.fview ? c.fview.length : null) : '',
      c.youth ? go('cert', '인증 프로그램', c.cert ? c.cert.n : null) : '',
      go('ordin', '부천시 자치법규', ord && ord.rows ? ord.rows.length : null).replace('polNarrGo', 'polOrdinCity'),
      '<button type="button" class="btn sm ghost" data-act="polMode" data-v="local">부천 현장·인구 자세히</button>',
      '<button type="button" class="btn sm ghost" data-act="polMode" data-v="insight">분석 모음</button>',
    ].join('');
    return `<div class="pol-qk" role="group" aria-label="바로가기">${items}</div>`;
  }
  // 자료 현황 표는 길어서 접어 둔다(시설·현장, 정책·기획 공통).
  const polBoardFold = c => `<details class="pol-ff-b" ${c.p.fieldBoard ? 'open' : ''}><summary data-act="polFieldBoard">자료 현황 표 <span class="muted">종류별 건수와 가장 최근 자료</span></summary>${typeof polBoardHtml === 'function' ? polBoardHtml(c) : ''}</details>`;
  function polFieldDash(c) {
    const miss = typeof polBoardInput === 'function' ? polBoardInput(c).miss : {}, st = id => miss[id] || '받는 중', p = c.p;
    // 고른 지역이 경기도여도 이 화면은 부천시 자치법규를 쓴다. 없거나 오래됐으면 같은 조건에서 한 번만 받는다(polTrySig).
    if (c.keys.dataGo && !p.busy && !p.tried.has(polTrySig()) && !R.policyFresh(p.cache['ordin:bucheon:' + polCk(c.topic)], c.topic.words.join(','), Date.now(), POL_TTL)) setTimeout(() => policyLoad(false), 0);
    return `<div class="pol-ff">${polFieldTodo(c, st('notice'), st('mnotice'))}${polFieldFac(c)}<div class="pol-ff-two">${polFieldSupport(c, st('benefit'))}${polFieldPop(c)}</div>${polFieldLinks(c)}${polBoardFold(c)}</div>`;
  }
  // 지표 카드 계산. 정책·기획 첫 화면과 분석 모음(시설·현장)이 함께 쓴다.
  const polKpisOf = c => R.policyKpis({t8: c.t8, trend: c.trend, bills: c.bill && c.bill.full ? c.bill.rows : null, notices: c.rows('notice'), mnotices: c.rows('mnotice'), gov: 'govStat' in c ? c.govStat : c.rows('gov'), govNews: !!c.govCapped, benefits: c.rows('benefit'), popPts: polPopSeriesFor(c.topic), popChange: c.pc, ageLabel: c.age[1], facility: c.fac, certN: c.cert ? c.cert.n : 0});
  function polDashMode(c) {
    if (c.p.role === 'public-management' && typeof polPublicManagementView === 'function') return polPublicManagementView(c);
    if (c.p.role !== 'plan') return polFieldDash(c);
    const p = c.p, topic = c.topic, parts = R.policyHeadParts(topic.label, c.narr);
    const due = polDueCard(c), kpis = polKpisOf(c).filter(k => !(due && k.id === 'notice')); // 입법예고는 바로 아래 마감 띠가 이름까지 보인다
    const full = c.bill && c.bill.full, left = full ? polTrendChart(topic, c.bill, {table: false}) : polTotalsChart();
    const grid = (a, b) => (a || b ? `<div class="pol-grid2">${a}${b}</div>` : '');
    const kp = kpis.length ? `<div class="pol-kpis">${kpis.map(polKpiHtml).join('')}</div>` : `<div class="empty pol-empty"><b>${p.busy ? '자료를 받는 중입니다' : p.err['bill:' + polCk(topic)] ? '이 주제의 법률안을 받지 못했습니다' : '받은 자료가 아직 없습니다'}</b>${p.busy ? '' : esc(p.err['bill:' + polCk(topic)] || '다시 받거나 데이터 연결을 확인해 보세요.')}${p.busy ? '' : '<div class="acts"><button class="btn primary" data-act="polRefresh">다시 받기</button></div>'}</div>`;
    const lead = parts.length ? `<section class="pol-lead2" aria-label="${esc('‘' + topic.label + '’ 핵심')}"><div class="pol-lead2-h"><span class="pol-lead2-t">‘${esc(topic.label)}’ 지금 볼 것</span><span class="muted">기획·정책 추이 기준 요약</span></div><ul>${parts.slice(0, 3).map(x => `<li class="${esc(x.tone || '')}${x.calm ? ' calm' : ''}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(x.text)}.</span>${polSee(x)}</li>`).join('')}</ul></section>` : '';
    return `${lead}${kp}${grid(left, due)}${grid(polDonutCard(c), polTopicBars(c))}${polNewCard(c)}${polBoardFold(c)}`;
  }
