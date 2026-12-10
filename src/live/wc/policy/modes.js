// GW 비서 · 정책 동향의 다섯 모드(브리핑·추이·재단·지역·자료실·보고서) 화면 (v1.118, 2026-12-10 사용자 요청 '모드화·재구조화로 논리력·설명력·트렌드성·활용성을 극대화')
// 모드마다 하려는 일이 다르다: 브리핑(지금 무엇이 중요한가를 문장으로), 추이(흐름과 주제 비교), 재단·지역(부천시 현황), 자료실(원자료 찾기), 보고서·근거(문단과 참고 자료 만들기).
// 계산은 R.policyXxx(policy-model.mjs)에 있고 여기서는 그리기와 처리기뿐이다. 받기·거르기 도우미(polFetch, polFilterRows …)와 자료 목록은 policy.js·youth.js 에 있다.
// 받은 글자는 신뢰하지 않고 esc() 한다. 받지 못한 자료는 0이 아니라 '조회 못 함'이나 빈 칸으로 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  function polStat(title, big, sub, state) {
    return `<div class="card2 pol-stat"><div class="pol-k">${esc(title)}</div><div class="pol-v">${state === 'busy' ? '<span class="spin"></span>' : esc(big)}</div><div class="pol-s ${state === 'err' ? 'warn' : ''}">${esc(sub)}</div></div>`;
  }
  // 달별 막대(법률안 발의). 이번 달은 아직 끝나지 않아 옅게 칠한다. 막대를 누르면 그 달에 발의된 법률안만 자료 목록에 거른다(v1.114).
  function polTrendChart(topic, bills) {
    const p = policyState(), ym = polYmd8().slice(0, 6), s = R.policyMonthly(bills.rows, ym, 12), max = Math.max(1, ...s.map(x => x.n));
    const bars = s.map(x => { const h = Math.max(4, Math.round(x.n / max * 100)), part = x.ym === ym, on = p.mon === x.ym; return `<button type="button" class="hmp-b ${on ? 'on' : ''} ${part ? 'part' : ''}" style="--h:${h}%" aria-pressed="${on}" data-act="polMon" data-v="${esc(x.ym)}" title="${esc(polYmText(x.ym))} ${x.n}건${part ? ' (이번 달, 집계 중)' : ''}" aria-label="${esc(`${polYmText(x.ym)} ${x.n}건${part ? ' 집계 중' : ''}, 누르면 그 달 법률안만 보기`)}"><span class="hmp-track"><i><em>${x.n}</em></i></span><span class="hmp-m">${esc(polYmText(x.ym))}</span></button>`; }).join('');
    return `<div class="card2 pol-wide"><div class="ct"><span>'${esc(topic.label)}' 법률안 달별 발의</span><span class="muted">제22대 국회 · 이름 기준 · 막대를 누르면 그 달만 · 이번 달은 옅게</span></div><div class="hmp-chart pol-bars" role="group" aria-label="달별 법률안 발의 건수">${bars}</div>${chartTable('달별 발의 건수', ['달', '건수'], s.map(x => [esc(polYmText(x.ym)), esc(x.n)]))}</div>`;
  }
  // 키 없는 국회 자료: 주제별 전체 건수 막대
  function polTotalsChart() {
    const p = policyState(), rows = R.POLICY_TOPICS.map(t => [t, p.cache['bill:' + polCk(t)]]), max = Math.max(1, ...rows.map(([, c]) => (c && c.total) || 0));
    const svg = rows.map(([t, c], i) => { const v = c ? c.total : null, w = v ? Math.max(2, v / max * 380) : 2; return `<g><text x="0" y="${i * 26 + 16}" font-size="12" fill="var(--fg)">${esc(t.label)}</text><rect x="110" y="${i * 26 + 5}" width="${w}" height="14" rx="3" fill="${v ? 'var(--accent)' : 'var(--line)'}"/><text x="${116 + w}" y="${i * 26 + 16}" font-size="12" fill="var(--fg)">${v === null ? '조회 못 함' : polNum(v) + '건' + (c.approx ? '(낱말별 합)' : '')}</text></g>`; }).join('');
    return `<div class="card2 pol-wide"><div class="ct"><span>주제별 법률안 수</span><span class="muted">제22대 국회 전체 · 이름 기준</span></div><svg role="img" aria-label="주제별 법률안 수" viewBox="0 0 600 ${rows.length * 26}" width="100%" height="${rows.length * 26}">${svg}</svg><p class="muted pol-note">열린국회정보 키를 연결하면 달별 추이와 늘어난 주제를 보여 드립니다. <button class="btn sm ghost" data-act="polConnOpen" data-v="assembly">열린국회 연결</button></p></div>`;
  }
  // v1.114 법률안 처리 현황: 계류·가결·폐기 비율(누르면 목록을 그 결과로 거른다)과 소관 위원회. 키가 있어 전체를 받은 경우에만 그린다.
  const polStKind = l => (/가결/.test(l) ? 'ok' : l === '계류 중' ? 'pend' : /폐기|철회|부결/.test(l) ? 'off' : 'oth');
  function polStatusCard(topic, bills) {
    const p = policyState(), st = R.policyBillStats(bills.rows);
    if (!st.total) return '';
    const bar = st.status.map(x => `<i class="pol-seg ${esc(polStKind(x.label))}" style="flex:${x.n}" title="${esc(x.label)} ${esc(x.n)}건"></i>`).join('');
    const leg = st.status.map(x => `<button type="button" class="pol-leg ${p.st === x.label ? 'on' : ''}" aria-pressed="${p.st === x.label}" data-act="polSt" data-v="${esc(x.label)}"><i class="pol-dot2 ${esc(polStKind(x.label))}" aria-hidden="true"></i>${esc(x.label)} <b>${esc(polNum(x.n))}</b><span class="muted">${esc((x.n / st.total * 100).toFixed(0))}%</span></button>`).join('');
    const top = st.committees.slice(0, 5), max = top[0].n;
    const cm = top.map(x => `<li><span class="pol-cm-n">${esc(x.label)}</span><i style="--w:${Math.max(3, Math.round(x.n / max * 100))}%"></i><b>${esc(polNum(x.n))}건</b></li>`).join('');
    return `<div class="card2"><div class="ct"><span>법률안 처리 현황</span><span class="muted">${esc(polNum(st.total))}건 · 누르면 목록을 거름</span></div><div class="pol-stbar" aria-hidden="true">${bar}</div><div class="pol-stleg">${leg}</div><div class="pol-k pol-cmh">소관 위원회 상위</div><ul class="pol-cm">${cm}</ul></div>`;
  }
  // v1.114 부천시 인구 추이(1년 전부터 두 달 간격 7개 달)와 행정동별 상위. 청소년·청년 주제는 그 연령, 그 밖의 주제는 전체 인구.
  function polPopCard(topic, pop) {
    const age = polAge(topic), key = age[0], rows = pop && pop.bucheon;
    if (!rows || rows.length < 2) return '';
    const vals = rows.map(r => r[key]), lo = Math.min(...vals), hi = Math.max(...vals), W = 600, H = 132, px = 34, span = Math.max(1, hi - lo);
    const pts = rows.map((r, i) => ({x: px + i * ((W - 2 * px) / (rows.length - 1)), y: 34 + (1 - (r[key] - lo) / span) * (H - 74), r}));
    const line = pts.map(q => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
    const dots = pts.map(q => `<g><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="4.5" fill="var(--accent)"><title>${esc(polYmText(q.r.ym))} ${esc(polNum(q.r[key]))}명</title></circle><text x="${q.x.toFixed(1)}" y="${(q.y - 10).toFixed(1)}" font-size="12" text-anchor="middle" fill="var(--fg)">${esc(polNum(q.r[key]))}</text><text x="${q.x.toFixed(1)}" y="${H - 8}" font-size="12" text-anchor="middle" fill="var(--muted)">${esc(polYmText(q.r.ym))}</text></g>`).join('');
    const last = rows[rows.length - 1], dt = last.dl ? R.policyDongTop(last.dl, {youth: 'y', young: 'g', total: 't'}[key], 8) : null;
    const dong = dt && dt.top.length ? `<div class="pol-k pol-cmh">행정동별 ${esc(age[1])} 상위 ${esc(dt.top.length)} · ${esc(polYmText(last.ym))} 기준</div><ul class="pol-cm">${dt.top.map(d => `<li><span class="pol-cm-n">${esc(d.n)}</span><i style="--w:${Math.max(3, Math.round(d.v / dt.top[0].v * 100))}%"></i><b>${esc(polNum(d.v))}명</b><span class="muted">${esc(d.pct.toFixed(1))}%</span></li>`).join('')}</ul>` : '';
    return `<div class="card2 pol-wide"><div class="ct"><span>부천시 ${esc(age[1])} 인구 추이</span><span class="muted">${esc(polYmText(rows[0].ym))}~${esc(polYmText(last.ym))} · 행정안전부 주민등록</span></div><svg role="img" aria-label="부천시 ${esc(age[1])} 인구 추이, 상세 수치는 아래 데이터 표" viewBox="0 0 ${W} ${H}" width="100%" height="${H}"><polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>${dots}</svg>${chartTable('부천시 ' + age[1] + ' 인구', ['달', '인구(명)'], rows.map(r => [esc(polYmText(r.ym)), esc(polNum(r[key]))]))}${dong}</div>`;
  }
  // v1.114 핵심 한눈에: 이 주제에서 눈여겨볼 것(새 자료·법률안 추세·마감 임박 입법예고·지원 서비스·정부 발표·인구). 누르면 그 자료 목록으로 간다. 받지 못한 자료는 항목을 만들지 않는다.
  function polHighlightsHtml(topic) {
    const p = policyState(), pop = polPopOk(p.cache.pop), age = polAge(topic), ch = pop ? R.policyPopChange(pop.bucheon, age[0]) : null, rows = k => { const c = polFeedCache(k, topic); return c && c.rows ? c.rows : null; };
    const list = R.policyHighlights({t8: polYmd8(), bills: p.cache['bill:' + polCk(topic)], notices: rows('notice'), petitions: rows('petition'), reports: rows('report'), gov: rows('gov'), benefits: rows('benefit'), cert: (() => { const c = p.cache.cert; return c && c.bucheon && ['youth', 'young'].includes(topic.id) ? {n: c.bucheon.length, last: c.bucheon.reduce((m, r) => (r.date > m ? r.date : m), '')} : null; })(), facility: (() => { const c = p.cache.facility; return c && c.rows && ['youth', 'young'].includes(topic.id) ? R.policyFacilitySummary(R.policyFacilityView(c.rows, c.act, 'bucheon')) : null; })(), popChange: ch, ageLabel: age[1], prevVisit: p.prev});
    if (!list.length) return '';
    return `<div class="pol-hi" aria-label="핵심 한눈에">${list.map(h => { const inner = `<span class="pol-hi-k">${esc(h.k)}</span><b class="pol-hi-t">${esc(h.t)}</b><span class="pol-hi-s">${esc(h.s)}</span>`; return h.tab ? `<button type="button" class="pol-hi-c ${esc(h.tone)}" data-act="polGo" data-v="${esc(h.tab)}" title="자료 목록에서 보기">${inner}</button>` : `<div class="pol-hi-c ${esc(h.tone)}">${inner}</div>`; }).join('')}</div>`;
  }

  // ---------- v1.118 모드 ----------
  const POL_MODE_HINT = {brief: '지금 무엇이 중요한지 문장으로 읽기', trend: '흐름과 주제 비교로 보기', local: '부천시·재단 현황 보기', library: '원자료 찾기·거르기', report: '보고서에 쓸 문단과 근거 만들기'};
  const POL_WHY = {
    matrix: '주제마다 22대 국회 법률안의 월별 발의 건수를 같은 기준으로 비교합니다. 최근 3개월 월평균이 앞선 9개월의 1.5배 이상이고 5건 이상이면 늘어남, 앞선 9개월 월 2건 이상에서 2/3 이하로 줄면 줄어듦입니다. 법안 이름에 주제 낱말이 든 것만 세므로 내용상 관련 있는 법안이 빠질 수 있습니다.',
    bills: '막대를 누르면 그 달에 발의된 법률안만 자료실에서 봅니다. 이번 달은 아직 끝나지 않아 옅게 칠했고 늘어남 판단에서도 뺍니다.',
    status: '발의된 법안이 어디까지 갔는지 보여 줍니다. 계류 중은 아직 위원회에서 심사 중이라는 뜻이며, 대부분의 법안이 여기에 머뭅니다.',
    gov: '정책브리핑이 낸 보도·정책뉴스 가운데 주제 낱말이 든 것을 7일 단위로 센 것입니다(최근 30일만 받습니다). 정부가 얼마나 자주 이 주제를 다루는지 가늠하는 용도입니다.',
    notice: '입법예고는 의견을 낼 수 있는 기간입니다. 마감이 가까운 것부터 챙기면 됩니다.',
    pop: '행정안전부 주민등록 인구에서 부천시 행정동을 합한 값입니다(청소년 9~24세, 청년 19~34세). 두 달 간격 7개 달로 흐름을 보고, 법안 건수와는 직접 비교하지 않습니다.',
  };
  const polWhy = k => `<p class="muted pol-why">읽는 법 · ${esc(POL_WHY[k])}</p>`;
  const polBasketKey = (t, d) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 160) + '|' + String(d || '').replace(/\D/g, '').slice(0, 8);
  const polPinned = (t, d) => { const k = polBasketKey(t, d); return policyState().basket.some(x => x.t + '|' + x.d === k); };
  // 근거 담기 단추(보고서 근거 바구니). 자료 한 줄 옆에 둔다.
  function polPin(kind, src, name, date, url) {
    const on = polPinned(name, date);
    return `<button type="button" class="pol-pin ${on ? 'on' : ''}" aria-pressed="${on}" data-act="polPin" data-k="${esc(kind)}" data-s="${esc(src)}" data-t="${esc(name)}" data-d="${esc(date || '')}" data-u="${esc(url || '')}" title="보고서 근거에 담기" aria-label="${esc((on ? '근거에서 빼기: ' : '보고서 근거에 담기: ') + name)}">${ic(on ? 'check' : 'plus')}</button>`;
  }
  function polCtx() {
    const p = policyState(), keys = polKeys(), topic = polTopicNow(), region = R.POLICY_REGIONS.find(r => r.id === p.region) || R.POLICY_REGIONS[0], t8 = polYmd8(), ym = t8.slice(0, 6), k = polCk(topic), demo = !!window.BWYFGW_DEMO;
    const c = {p, keys, topic, region, t8, ym, demo, noKey: !keys.dataGo && !demo, bill: p.cache['bill:' + k], law: p.cache['law:' + k], ord: p.cache['ordin:' + region.id + ':' + k], ordAll: p.cache['ordinAll:' + k], pop: polPopOk(p.cache.pop), age: polAge(topic), youth: ['youth', 'young'].includes(topic.id)};
    c.pc = c.pop ? R.policyPopChange(c.pop.bucheon, c.age[0]) : null;
    c.rows = x => { const f = polFeedCache(x, topic); return f && f.rows ? f.rows : null; };
    const fc = p.cache.facility, ce = p.cache.cert;
    c.fview = fc && fc.rows ? R.policyFacilityView(fc.rows, fc.act, 'bucheon') : null;
    c.fac = c.youth && c.fview ? R.policyFacilitySummary(c.fview) : null;
    c.cert = c.youth && ce && ce.bucheon ? {n: ce.bucheon.length, last: ce.bucheon.reduce((m, r) => (r.date > m ? r.date : m), '')} : null;
    c.trend = c.bill ? R.policyTopicTrend(c.bill.rows, ym, !!c.bill.full) : null;
    c.narr = R.policyNarrative({label: topic.label, t8, trend: c.trend, bills: c.bill && c.bill.full ? c.bill.rows : null, notices: c.rows('notice'), petitions: c.rows('petition'), gov: c.rows('gov'), benefits: c.rows('benefit'), popChange: c.pc, ageLabel: c.age[1], facility: c.fac, cert: c.cert});
    return c;
  }
  // 지난 방문 대비 증감을 위해 주제별 법률안 총수를 하루에 한 번 남긴다(이 PC에만).
  function polSnapTick(c) {
    const t = {};
    for (const x of R.POLICY_TOPICS) { const b = c.p.cache['bill:' + polCk(x)]; if (b && b.full) t[x.id] = {n: Number(b.total) || b.rows.length}; }
    if (!Object.keys(t).length) return;
    const next = R.policySnapNext(c.p.snap, c.t8, t), sig = JSON.stringify(next);
    if (sig !== polSnapTick.last) { polSnapTick.last = sig; c.p.snap = next; store.set('policySnap', next); }
  }
  // ---- 머리줄(주제·도구·연결 상태)과 모드 막대 ----
  function polHeadHtml(c) {
    const p = c.p, ats = [c.bill, c.law, c.ord].filter(Boolean).map(x => x.at);
    const chips = R.POLICY_TOPICS.map(t => `<button class="chip ${p.topic === t.id ? 'on' : ''}" aria-pressed="${p.topic === t.id}" data-act="polTopic" data-v="${esc(t.id)}">${esc(t.label)}</button>`).join('') + `<button class="chip ${p.topic === 'custom' ? 'on' : ''}" aria-pressed="${p.topic === 'custom'}" data-act="polCustomOpen">${p.custom ? esc(p.custom.label) : '직접 입력'}</button>`;
    const custom = p.customOpen ? `<div class="pol-custom"><input id="polCustom" class="inp grow" maxlength="60" placeholder="낱말을 띄어 쓰면 함께 찾습니다 (최대 3개, 예: 디지털 성범죄)" value="${esc(p.custom ? p.custom.words.join(' ') : '')}" aria-label="직접 입력할 주제"><button class="btn sm primary" data-act="polCustomApply">찾기</button><button class="btn sm ghost" data-act="polCustomClose">닫기</button></div>` : '';
    const bar = `<div class="pol-bar"><div class="pol-chips" role="group" aria-label="주제">${chips}</div><div class="pol-tools"><span class="muted">${p.busy ? '<span class="spin"></span> 받는 중' : ats.length ? esc(polAt(Math.min(...ats))) + ' 기준' : ''}</span><button class="btn sm" data-act="polRefresh" ${p.busy ? 'disabled' : ''}>${ic('refresh')}새로 받기</button><button class="btn sm ghost" data-act="polCopy">보고서 문단 복사</button>${typeof polConnButton === 'function' ? polConnButton() : ''}</div></div>${custom}`;
    const modes = `<div class="pol-modebar"><div class="seg pol-modes" role="tablist" aria-label="보기 방식">${R.POLICY_MODES.map(([id, n]) => `<button role="tab" id="polmode-${id}" aria-selected="${p.mode === id}" class="${p.mode === id ? 'on' : ''}" data-act="polMode" data-v="${id}" title="${esc(POL_MODE_HINT[id])}">${esc(n)}${id === 'report' && p.basket.length ? `<span class="c">${p.basket.length}</span>` : ''}</button>`).join('')}</div><span class="muted pol-modehint">${esc(POL_MODE_HINT[p.mode])}</span></div>`;
    const keyBox = c.noKey ? `<div class="pol-connect-cta" role="note"><div class="pol-cta-ic" aria-hidden="true">${ic('spark')}</div><div class="pol-cta-b"><b>공공데이터를 연결하면 법령·자치법규·인구도 볼 수 있습니다</b><span class="muted">지금은 법률안만 표시합니다. 연결한 키는 다른 PC에서도 함께 씁니다.</span></div><button class="btn primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button></div>` : '';
    const bErr = p.err['bill:' + polCk(c.topic)], lawErr = p.err['law:' + polCk(c.topic)], oErr = p.err['ordin:' + c.region.id + ':' + polCk(c.topic)], pErr = p.err.pop;
    const fails = [['법률안', bErr, c.bill], ['법령', lawErr, c.law], ['자치법규', oErr, c.ord], ['인구', pErr, c.pop]].filter(([, e, x]) => e && x);
    const failBox = fails.length ? `<div class="box pol-keybox">${ic('alert')}<div><b>새로 받지 못한 자료가 있습니다.</b> ${fails.map(([n, e, x]) => esc(`${n}: ${e} (보이는 숫자는 ${polAt(x.at)} 자료)`)).join(' · ')} <button class="btn sm" data-act="polRefresh">다시 받기</button></div></div>` : '';
    return `${bar}${modes}${keyBox}${failBox}`;
  }
  // ---- 모드 1: 브리핑 ----
  function polBriefMode(c) {
    const p = c.p, t8 = c.t8, noKey = c.noKey, topic = c.topic;
    const missing = (title, err, locked = false) => polStat(title, '–', locked ? '데이터를 연결하면 보입니다' : err ? '조회 못 함: ' + err : '받는 중', locked || err ? 'err' : 'busy');
    const bErr = p.err['bill:' + polCk(topic)], lawErr = p.err['law:' + polCk(topic)], oErr = p.err['ordin:' + c.region.id + ':' + polCk(topic)], pErr = p.err.pop;
    const bills = c.bill ? polStat('국회 법률안 (22대)', polNum(c.bill.total) + '건', c.bill.full ? `최근 3개월 ${R.policyRecentCount(c.bill.rows, t8, 91)}건` : `이름 기준${c.bill.approx ? ' · 낱말별 합' : ''} · 인증키 없이 받은 건수`) : missing('국회 법률안 (22대)', bErr);
    const laws = !noKey && c.law ? polStat('현행 법령', polNum(c.law.rows.length) + '개', `최근 1년 제·개정 ${R.policyRecentCount(c.law.rows, t8, 365)}개`) : missing('현행 법령', lawErr, noKey);
    const ords = !noKey && c.ord ? polStat(c.region.label + ' 자치법규', polNum(c.ord.rows.length) + '건', `최근 1년 제·개정 ${R.policyRecentCount(c.ord.rows, t8, 365)}건${c.ordAll ? ` · 전국 ${polNum(c.ordAll.total)}건${c.ordAll.approx ? '(낱말별 합)' : ''}` : ''}`) : missing(c.region.label + ' 자치법규', oErr, noKey);
    const pr = c.pop && c.pop.bucheon, ch = c.pc;
    const people = !noKey && ch ? polStat(`부천시 ${c.age[1]} 인구`, polNum(ch.b) + '명', `${polYmText(ch.from)} 대비 ${ch.diff >= 0 ? '+' : ''}${polNum(ch.diff)}명${ch.pct !== null ? ` (${ch.pct >= 0 ? '+' : ''}${ch.pct.toFixed(1)}%)` : ''} · ${polYmText(ch.to)} 기준 · ${polAgeOthers(c.age[0], pr[pr.length - 1])}`) : !noKey && pr && !pErr ? polStat('부천시 인구', '–', '비교할 달의 자료가 아직 없습니다') : missing('부천시 인구', pErr, noKey);
    const head = R.policyHeadline(topic.label, c.narr);
    const narr = c.narr.length ? `<div class="card2"><div class="ct"><span>이렇게 읽습니다</span><span class="muted">숫자 규칙으로 만든 설명 · 판단 기준을 문장에 적었습니다</span></div><ul class="pol-narr">${c.narr.map(n => `<li class="${esc(n.tone)}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(n.text)}</span>${n.go ? `<button type="button" class="btn sm ghost" data-act="polNarrGo" data-v="${esc(n.go.mode + '|' + (n.go.tab || ''))}">보기</button>` : ''}</li>`).join('')}</ul></div>` : `<div class="card2"><p class="muted pol-note">${p.busy ? '자료를 받는 중입니다.' : '받은 자료가 아직 없어 해석 문장을 만들지 못했습니다.'}</p></div>`;
    const items = R.policyNewItems({prevVisit: p.prev, bills: c.bill && c.bill.rows, petitions: c.rows('petition'), reports: c.rows('report'), gov: c.rows('gov')});
    const srcOf = {'법률안': '열린국회정보', '청원': '열린국회정보', '연구보고서': '국회입법조사처', '정부 발표': '정책브리핑'};
    const newLi = items.map(x => `<li class="pol-li">${x.url ? `<a class="pol-row" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">` : '<div class="pol-row">'}<span class="pol-d">${esc(R.policyDateText(x.date))}</span><span class="pol-t"><span class="bdg info">${esc(x.kind)}</span> ${esc(x.name)}</span>${x.sub ? `<span class="pol-sub">${esc(x.sub)}</span>` : ''}${x.url ? ic('ext') + '</a>' : '</div>'}${polPin(x.kind, srcOf[x.kind] || '', x.name, x.date, x.url)}</li>`).join('');
    const news = `<div class="card2"><div class="ct"><span>지난 방문 이후 새 자료</span><span class="muted">${p.prev ? esc(R.policyDateText(p.prev)) + ' 이후' : ''}</span></div>${!p.prev ? '<p class="muted pol-note">처음 열어서 비교할 기준이 없습니다. 다음에 열 때부터 새로 나온 자료를 보여 드립니다.</p>' : items.length ? `<ul class="pol-list">${newLi}</ul>` : '<p class="muted pol-note">지난 방문 이후 새로 나온 법률안·청원·보고서·정부 발표가 없습니다.</p>'}</div>`;
    return `${head ? `<p class="pol-lead">${esc(head)}</p>` : ''}${polHighlightsHtml(topic)}${narr}${news}<div class="pol-stats">${bills}${laws}${ords}${people}</div>`;
  }
  // ---- 모드 2: 추이 ----
  const polSpark = (series, label) => { const max = Math.max(1, ...series), w = 7, g = 1; return `<svg class="pol-spark" viewBox="0 0 ${series.length * (w + g)} 24" width="${series.length * (w + g)}" height="24" role="img" aria-label="${esc(label)}">${series.map((n, i) => { const h = Math.round(n / max * 20) + 2; return `<rect class="${i === series.length - 1 ? 'part' : ''}" x="${i * (w + g)}" y="${24 - h}" width="${w}" height="${h}" rx="1.5"><title>${esc(n)}건</title></rect>`; }).join('')}</svg>`; };
  function polMatrixCard(c) {
    const p = c.p, ts = R.POLICY_TOPICS.concat(p.custom ? [{...p.custom, id: 'custom'}] : []);
    const m = R.policyTopicMatrix(ts.map(t => ({id: t.id, label: t.label, bills: p.cache['bill:' + polCk(t)] || null, notices: (p.cache['notice:' + polCk(t)] || {}).rows || null})), c.ym, c.t8, p.snap && p.snap.prev);
    const badge = l => (l === 'up' ? '<span class="bdg check">늘어남</span>' : l === 'down' ? '<span class="bdg info">줄어듦</span>' : l === 'flat' ? '<span class="muted">보통</span>' : '–');
    const tr = m.map(r => { const t = r.trend, full = t && t.full; return `<tr class="${p.topic === r.id ? 'on' : ''}"><th scope="row"><button type="button" class="pol-rise-b" data-act="polTopic" data-v="${esc(r.id)}" aria-pressed="${p.topic === r.id}">${esc(r.label)}</button></th><td>${full ? polSpark(t.series, `${r.label} 최근 12개월 월별 법률안 ${t.series.join(', ')}건`) : '–'}</td><td>${full ? `${esc(polNum(t.recent3))}건<span class="muted"> · 월 ${esc(t.avgRecent.toFixed(1))}</span>` : r.total !== null ? `<span class="muted">총 ${esc(polNum(r.total))}건</span>` : '–'}</td><td>${full && t.ratio !== null ? (Number.isFinite(t.ratio) ? esc(t.ratio.toFixed(1)) + '배' : '신규') : '–'}</td><td>${full ? badge(t.level) : '–'}</td><td>${r.notice ? `${esc(polNum(r.notice.n))}건${r.notice.soon ? `<span class="pol-soon"> · 7일 안 ${esc(r.notice.soon)}</span>` : ''}` : '–'}</td><td>${r.delta === null ? '–' : r.delta === 0 ? '변화 없음' : `${r.delta > 0 ? '+' : ''}${esc(polNum(r.delta))}건`}</td></tr>`; }).join('');
    const any = m.some(r => r.trend && r.trend.full);
    return `<div class="card2"><div class="ct"><span>주제 비교</span><span class="muted">22대 국회 법률안 · 이름 기준</span></div>${any ? `<div class="pol-tbl-w"><table class="pol-tbl pol-matrix"><thead><tr><th scope="col">주제</th><th scope="col">최근 12개월</th><th scope="col">최근 3개월</th><th scope="col">앞선 9개월 대비</th><th scope="col">흐름</th><th scope="col">입법예고</th><th scope="col">지난 방문 대비</th></tr></thead><tbody>${tr}</tbody></table></div>${polWhy('matrix')}` : `<p class="muted pol-note">열린국회정보 키를 연결하면 주제별 흐름을 비교해 보여 드립니다. <button class="btn sm ghost" data-act="polConnOpen" data-v="assembly">열린국회 연결</button></p>`}</div>`;
  }
  function polWeeklyCard(c) {
    const rows = c.rows('gov');
    if (!rows) return '';
    const w = R.policyWeekly(rows, c.t8, 4), max = Math.max(1, ...w.map(x => x.n));
    const bars = w.map(x => `<div class="pol-wk"><i style="--h:${Math.max(3, Math.round(x.n / max * 100))}%"><em>${esc(x.n)}</em></i><span>${esc(x.label)}~</span></div>`).join('');
    return `<div class="card2"><div class="ct"><span>정부 발표 주간 추이</span><span class="muted">정책브리핑 · 최근 4주</span></div><div class="pol-wks" role="img" aria-label="${esc('주별 정부 발표 ' + w.map(x => x.label + ' ' + x.n + '건').join(', '))}">${bars}</div>${polWhy('gov')}</div>`;
  }
  function polNoticeCard(c) {
    const rows = c.rows('notice');
    if (!rows) return '';
    const live = R.policyFeedSort('notice', rows, c.t8), bk = [['3일 안', 0, 3], ['4~7일', 4, 7], ['8~14일', 8, 14], ['15일 이후', 15, 9999]].map(([n, a, b]) => [n, live.filter(r => { const d = R.policyDday(r.due, c.t8); return d >= a && d <= b; }).length, a === 0]);
    return `<div class="card2"><div class="ct"><span>입법예고 마감 분포</span><span class="muted">남은 날 기준 · ${esc(polNum(live.length))}건</span></div><div class="pol-due">${bk.map(([n, k, hot]) => `<button type="button" class="pol-due-c ${hot && k ? 'hot' : ''}" data-act="polGo" data-v="notice"><b>${esc(k)}</b><span>${esc(n)}</span></button>`).join('')}</div>${polWhy('notice')}</div>`;
  }
  function polTrendMode(c) {
    const left = [c.bill && c.bill.full ? polTrendChart(c.topic, c.bill) + polWhy('bills') : polTotalsChart(), c.pop ? polPopCard(c.topic, c.pop) + polWhy('pop') : ''].join('');
    const right = [c.bill && c.bill.full ? polStatusCard(c.topic, c.bill) + polWhy('status') : '', polWeeklyCard(c), polNoticeCard(c)].join('');
    return `${polMatrixCard(c)}<div class="pol-grid"><div class="pol-col">${left}</div>${right.trim() ? `<div class="pol-col">${right}</div>` : ''}</div>`;
  }
  // ---- 모드 3: 재단·지역 ----
  function polLocalMode(c) {
    const p = c.p, t8 = c.t8, noKey = c.noKey, k = polCk(c.topic), go = (tab, label) => `<button type="button" class="btn sm" data-act="polNarrGo" data-v="library|${esc(tab)}">${esc(label)}</button>`;
    const bench = p.cache['benefit:' + k], bRows = bench && bench.rows ? R.policyFeedSort('benefit', bench.rows, t8) : null, ordB = p.cache['ordin:bucheon:' + k];
    const fview = c.fview, ours = fview ? fview.filter(r => r.ours) : [];
    const cards = [
      c.pc ? polStat(`부천시 ${c.age[1]}`, polNum(c.pc.b) + '명', `${polYmText(c.pc.from)} 대비 ${c.pc.diff >= 0 ? '+' : ''}${polNum(c.pc.diff)}명 · ${polYmText(c.pc.to)} 기준`) : polStat('부천시 인구', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
      fview ? polStat('청소년수련시설', polNum(fview.length) + '곳', `재단 운영 ${ours.length}곳${c.fac && c.fac.grade ? ' · 안전 종합평가 ' + c.fac.grade : ''}`) : polStat('청소년수련시설', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
      c.cert || (p.cache.cert && p.cache.cert.bucheon) ? polStat('인증 프로그램', polNum(p.cache.cert.bucheon.length) + '개', '부천시 · 성평등가족부 인증') : polStat('인증 프로그램', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
      bRows ? polStat('관련 지원 서비스', polNum(bRows.filter(r => r.rank === 0).length) + '건', `부천시 서비스 · 경기도 ${bRows.filter(r => r.rank === 1).length}건 · 중앙 ${bRows.filter(r => r.rank === 2).length}건`) : polStat('관련 지원 서비스', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
      ordB ? polStat('부천시 자치법규', polNum(ordB.rows.length) + '건', `최근 1년 제·개정 ${R.policyRecentCount(ordB.rows, t8, 365)}건`) : polStat('부천시 자치법규', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
    ].join('');
    const facTbl = fview && fview.length ? `<div class="card2"><div class="ct"><span>부천시 청소년수련시설</span><span class="muted">성평등가족부 · 안전 평가와 수련활동은 청소년활동진흥원</span></div><div class="pol-tbl-w"><table class="pol-tbl"><thead><tr><th scope="col">시설</th><th scope="col">유형</th><th scope="col">정원</th><th scope="col">안전 종합평가</th><th scope="col">신고된 수련활동</th><th scope="col">인증</th><th scope="col">바로가기</th></tr></thead><tbody>${fview.map(r => `<tr><th scope="row">${r.ours ? '<span class="bdg check">재단</span> ' : ''}${esc(r.name)}</th><td>${esc(r.type)}</td><td>${esc(polNum(r.cap))}명</td><td>${r.act && r.act.grade ? esc(r.act.grade + '(' + r.act.yr + ')') : '–'}</td><td>${r.act ? esc(polNum(r.act.n)) + '개' : '–'}</td><td>${r.act ? esc(polNum(r.act.cert)) + '개' : '–'}</td><td class="pol-fa">${typeof polFacLinks === 'function' ? polFacLinks(r) : ''}<button type="button" class="btn sm ghost" data-act="polFacGo" data-v="${esc(r.id)}">상세</button></td></tr>`).join('')}</tbody></table></div><p class="muted pol-note">신고된 수련활동은 같은 활동이 처리 단계마다 여러 줄로 와서 이름 기준으로 센 값입니다.</p></div>` : '';
    const lt = c.narr.filter(n => n.g === 'local');
    const read = lt.length ? `<div class="card2"><div class="ct"><span>이렇게 읽습니다</span></div><ul class="pol-narr">${lt.map(n => `<li class="${esc(n.tone)}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(n.text)}</span></li>`).join('')}</ul></div>` : '';
    return `${read}<div class="pol-stats pol-stats5">${cards}</div><div class="pol-go acts">${go('facility', '청소년 시설 목록')}${go('cert', '인증 프로그램')}${go('benefit', '지원 서비스')}${go('ordin', '자치법규')}</div><div class="pol-grid"><div class="pol-col">${facTbl}${c.pop ? polPopCard(c.topic, c.pop) + polWhy('pop') : ''}</div></div>`;
  }
  // ---- 모드 4: 자료실 ----
  const POL_SCOPE = `<ul><li>열린국회정보: 22대 의원 발의 법률안. 달별 추이는 이번 달까지, 늘어난 주제는 지난달까지. 처리 현황(계류·가결·폐기)과 소관 위원회는 그 법률안의 결과 칸을 셉니다. 본회의 표결은 의안별 표결현황을 붙입니다.</li><li>법제처 국가법령정보 공유서비스: 현행 법령·자치법규·행정규칙(고시·훈령·예규)·법령해석례. 공포·발령·회신일은 마지막 일자입니다.</li><li>성평등가족부 청소년수련시설·청소년 활동 인증프로그램·청소년 종합 실태조사 통계(2020년 한 해, 통계 111개), 한국청소년활동진흥원 수련활동 신고·시설 평가: 부천시·경기도 시설 목록, 재단 운영 시설 표시, 안전 종합평가 등급, 신고된 수련활동 수(이름 기준).</li><li>복지로(한국사회보장정보원) 복지서비스: 부천시 지자체 서비스 전부와 경기도·중앙부처 서비스 중 주제 낱말이 든 것. 정부24 공공서비스와 같은 이름은 한 번만 보입니다.</li><li>행정안전부 주민등록 인구: 부천시 행정동별 1세 단위 합계. 청소년 9~24세(청소년기본법), 청년 19~34세(청년기본법).</li><li>열린국회정보(키 필요): 진행 중 입법예고(의견 제출 마감일 기준 D-일수), 계류 청원, 국회입법조사처 이슈와 논점. 주제 낱말이 이름에 든 것만 보입니다.</li><li>정책브리핑 정책뉴스: 최근 30일 정부 발표 가운데 주제 낱말(AI·AX는 '공공 AX' 등 별도 낱말)이 제목·요약·부처에 든 것.</li><li>한국청소년정책연구원 조사 문항: 아동·청소년·청년 패널·실태조사 7종의 문항을 낱말로 검색. 원자료는 한국 아동·청소년·청년 데이터 아카이브에서 신청합니다.</li></ul><p class="muted pol-note">법률안·법령·자치법규는 이름 기준입니다. 같은 조회 결과는 6시간(인구는 최대 1주일) 재사용합니다.</p><p class="muted pol-note">바로가기(원문 사이트): <a href="https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyList" target="_blank" rel="noopener noreferrer">온통청년 청년정책</a> · <a href="https://www.nypi.re.kr/archive/mps" target="_blank" rel="noopener noreferrer">청소년 데이터 아카이브</a> · <a href="https://www.korea.kr/briefing/policyBriefingList.do" target="_blank" rel="noopener noreferrer">정책브리핑</a> · <a href="https://pal.assembly.go.kr/napal/main/main.do" target="_blank" rel="noopener noreferrer">국회 입법예고</a></p>`;
  function polLibraryMode(c) {
    const p = c.p, topic = c.topic, t8 = c.t8, region = c.region;
    const counts = {bill: c.bill ? (c.bill.full ? c.bill.rows.length : c.bill.total) : null, law: c.law ? c.law.rows.length : null, ordin: c.ord ? c.ord.rows.length : null};
    const counts2 = k => { const f = polFeedCache(k, topic); return f && f.rows ? (k === 'notice' ? R.policyFeedSort('notice', f.rows, t8).length : f.rows.length) : null; };
    Object.assign(counts, {notice: counts2('notice'), petition: counts2('petition'), report: counts2('report'), gov: counts2('gov'), benefit: counts2('benefit'), rule: counts2('rule'), expc: counts2('expc'), cert: p.cache.cert && p.cache.cert.bucheon ? (p.region === 'gyeonggi' ? p.cache.cert.gyeonggi : p.cache.cert.bucheon).length : null, stat: p.cache.statidx && p.cache.statidx.list ? p.cache.statidx.list.length : null, facility: p.cache.facility && p.cache.facility.rows ? R.policyFacilityView(p.cache.facility.rows, p.cache.facility.act, p.region).length : null, survey: p.sv && p.sv.rows ? p.sv.rows.length : null});
    const tabName = Object.fromEntries(POL_TABS), grp = POL_GROUPS.find(g => g[1].includes(p.tab)) || POL_GROUPS[0];
    const groups = `<div class="seg" role="group" aria-label="자료 묶음">${POL_GROUPS.map(([n, ids]) => `<button class="${grp[0] === n ? 'on' : ''}" aria-pressed="${grp[0] === n}" data-act="polTab" data-v="${esc(grp[0] === n ? p.tab : (p.gt[n] || ids[0]))}">${esc(n)}</button>`).join('')}</div>`;
    const tabs = grp[1].map(id => `<button role="tab" aria-selected="${p.tab === id}" class="${p.tab === id ? 'on' : ''}" data-act="polTab" data-v="${id}">${tabName[id]}${counts[id] !== null ? `<span class="c">${polNum(counts[id])}</span>` : ''}</button>`).join('');
    const chip = (act, label) => `<button type="button" class="chip on" data-act="${act}">${esc(label)}${ic('x')}</button>`;
    const fchips = (p.tab === 'bill' && p.mon ? chip('polMonClear', polYmText(p.mon) + ' 발의') : '') + (p.tab === 'bill' && p.st ? chip('polStClear', p.st) : '');
    const filterBar = p.tab === 'survey' || (p.tab === 'stat' && p.stx) ? '' : `<div class="pol-filter"><input id="polQ" class="inp" type="search" maxlength="30" autocomplete="off" placeholder="목록에서 낱말로 거르기 (이름·위원회·기관)" value="${esc(p.q)}" aria-label="목록 거르기">${fchips}</div>`;
    const regions = ['ordin', 'facility', 'cert'].includes(p.tab) ? `<div class="seg" role="group" aria-label="${p.tab === 'ordin' ? '자치법규 지역' : '시설·프로그램 지역'}">${R.POLICY_REGIONS.map(r => `<button class="${p.region === r.id ? 'on' : ''}" aria-pressed="${p.region === r.id}" data-act="polRegion" data-v="${esc(r.id)}">${esc(p.tab !== 'ordin' && r.id === 'gyeonggi' ? '경기도 전체' : r.label)}</button>`).join('')}</div>` : '';
    return `<div class="pol-sec-h">${groups}<div class="seg" role="tablist" aria-label="자료 종류">${tabs}</div>${regions}</div>${filterBar}<div id="polListBody">${polList(p.tab, topic, region)}</div><details class="pol-src"><summary>출처와 분석 범위</summary><div class="card2">${POL_SCOPE}</div></details>`;
  }
  // ---- 모드 5: 보고서·근거 ----
  function polReportText(c) {
    const t = R.policyReportText(c.topic.label, c.narr, polAt(Date.now()));
    return t;
  }
  function polReportMode(c) {
    const p = c.p, text = polReportText(c), b = p.basket;
    const draft = text ? `<div class="card2"><div class="ct"><span>보고서 문단 초안</span><span class="muted">해석 문장을 묶음별로 옮겼습니다 · 수치는 조회 시점 값</span></div><pre class="pol-draft">${esc(text)}</pre><div class="acts"><button class="btn sm primary" data-act="polCopy">문단 복사${b.length ? '(참고 자료 포함)' : ''}</button><button class="btn sm ghost" data-act="polMode" data-v="brief">브리핑에서 근거 확인</button></div></div>` : '<div class="card2"><p class="muted pol-note">자료를 받으면 보고서 문단 초안이 여기에 생깁니다.</p></div>';
    const li = b.map((x, i) => `<li class="pol-li">${x.u ? `<a class="pol-row" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">` : '<div class="pol-row">'}<span class="pol-d">${esc(x.d ? R.policyDateText(x.d) : '')}</span><span class="pol-t"><span class="bdg info">${esc(x.k || '자료')}</span> ${esc(x.t)}</span><span class="pol-sub">${esc(x.s)}</span>${x.u ? ic('ext') + '</a>' : '</div>'}<button type="button" class="pol-pin on" data-act="polBasketDel" data-v="${i}" aria-label="${esc('근거에서 빼기: ' + x.t)}">${ic('x')}</button></li>`).join('');
    const bask = `<div class="card2"><div class="ct"><span>근거 바구니 <b class="pol-cnt">${b.length}/${R.POLICY_BASKET_MAX}</b></span><span class="muted">이 PC에만 저장 · 다른 PC와 맞추지 않습니다</span></div>${b.length ? `<ul class="pol-list">${li}</ul><div class="acts"><button class="btn sm primary" data-act="polCopyRefs">참고 자료 복사</button><button class="btn sm ghost danger" data-act="polBasketClear">모두 비우기</button></div>` : `<p class="muted pol-note">보고서에 쓸 자료를 모아 두는 곳입니다. 브리핑·자료실의 자료 줄 오른쪽 ${esc('+')} 단추를 누르면 여기에 담기고, 복사하면 번호·출처·날짜·주소가 붙은 참고 자료 글이 됩니다.</p>`}</div>`;
    return `<div class="pol-grid"><div class="pol-col">${draft}</div><div class="pol-col">${bask}</div></div>`;
  }
  // ---- 화면 합치기 ----
  function vPolicy() {
    const c = polCtx(), p = c.p, keys = c.keys, topic = c.topic, region = c.region;
    const needLoad = !p.busy && !p.tried.has(polTrySig()) && (!c.bill || c.demo || (keys.dataGo && (!c.law || !c.ord || polStale('pop', polSigPop()) || !p.cache.govall || polStale('benefit:' + polCk(topic), polSigBenefit(topic)) || polStale('rule:' + polCk(topic), polSigRule(topic)) || polStale('expc:' + polCk(topic), polSigRule(topic)) || polStale('facility', polSigFac) || polStale('cert', polSigCert))) || (keys.assembly && !p.cache['notice:' + polCk(topic)]) || Date.now() - Math.min(...[c.bill, c.law, c.ord].filter(Boolean).map(x => x.at || 0)) > POL_TTL);
    if (needLoad) setTimeout(() => policyLoad(false), 0);
    polViewSave();
    polSnapTick(c);
    if (p.tab === 'stat' && p.mode === 'library' && typeof polStatEnsure === 'function') setTimeout(() => polStatEnsure(false), 0); // 마지막에 보던 탭이 실태조사 통계면 목록을 이어서 준비
    { const b = policyNavCount(), sig = b ? b.n + b.cls : ''; if (sig !== vPolicy.nav) { vPolicy.nav = sig; setTimeout(() => { if (typeof renderNav === 'function') renderNav(); }, 0); } } // 이 화면을 열면서 메뉴 숫자가 달라졌으면 메뉴만 다시 그린다
    if (typeof policySyncPull === 'function') setTimeout(() => policySyncPull(), 0); // 다른 PC에서 넣은 키 따라잡기(10분에 한 번)
    const body = {brief: polBriefMode, trend: polTrendMode, local: polLocalMode, library: polLibraryMode, report: polReportMode}[p.mode](c);
    const id = p.mode === 'library' ? 'pol-list' : 'pol-' + p.mode;
    return `${pgh('정책 동향', esc(topic.label))}${polHeadHtml(c)}<section class="pol-sec" id="${id}" role="tabpanel" aria-labelledby="polmode-${p.mode}">${body}</section>`;
  }
  // ---- 처리기 ----
  const polBasketBadge = () => { const t = root.querySelector('[data-act="polMode"][data-v="report"]'), n = policyState().basket.length; if (t) t.innerHTML = '보고서·근거' + (n ? `<span class="c">${n}</span>` : ''); };
  function polBasketSave() { store.set('policyBasket', policyState().basket); polBasketBadge(); }
  HOME_ACTS.polMode = (el, v) => { const p = policyState(); if (!R.policyModeOk(v)) return; p.mode = v; p.more = 20; renderMain(); if (v === 'library' && p.tab === 'stat' && typeof polStatEnsure === 'function') polStatEnsure(false); };
  HOME_ACTS.polNarrGo = (el, v) => { const p = policyState(), [mode, tab] = String(v || '').split('|'); if (!R.policyModeOk(mode)) return; p.mode = mode; if (tab && POL_TABS.some(t => t[0] === tab)) { const g = POL_GROUPS.find(x => x[1].includes(tab)); p.tab = tab; if (g) p.gt[g[0]] = tab; p.q = ''; p.mon = ''; p.st = ''; } p.more = 20; renderMain(); if (mode === 'library' && tab === 'stat' && typeof polStatEnsure === 'function') polStatEnsure(false); };
  HOME_ACTS.polPin = (el) => {
    const p = policyState(), d = el.dataset, k = polBasketKey(d.t, d.d), i = p.basket.findIndex(x => x.t + '|' + x.d === k);
    if (i >= 0) { p.basket = R.policyBasketRemove(p.basket, i); toast('근거에서 뺐습니다.'); }
    else { const r = R.policyBasketAdd(p.basket, {t: d.t, s: d.s, d: d.d, u: d.u, k: d.k}); if (!r.added) { toast(r.why === 'full' ? `근거는 최대 ${R.POLICY_BASKET_MAX}개까지 담을 수 있습니다.` : r.why === 'dup' ? '이미 담은 자료입니다.' : '담을 수 없는 자료입니다.'); return; } p.basket = r.list; toast('보고서 근거에 담았습니다.'); }
    polBasketSave();
    const on = i < 0;
    el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); el.setAttribute('aria-label', (on ? '근거에서 빼기: ' : '보고서 근거에 담기: ') + (d.t || ''));
    el.innerHTML = ic(on ? 'check' : 'plus');
  };
  HOME_ACTS.polBasketDel = (el, v) => { const p = policyState(), i = Number(v); if (!Number.isInteger(i)) return; p.basket = R.policyBasketRemove(p.basket, i); polBasketSave(); renderMain(); };
  HOME_ACTS.polBasketClear = () => { const p = policyState(); if (!p.basket.length || !confirm(`담아 둔 근거 ${p.basket.length}개를 모두 비울까요?`)) return; p.basket = []; polBasketSave(); renderMain(); };
  HOME_ACTS.polCopyRefs = () => { const t = R.policyBasketText(policyState().basket, polAt(Date.now())); if (!t) { toast('담아 둔 근거가 없습니다.'); return; } copyText(t); };
  HOME_ACTS.polCopy = () => { const c = polCtx(), t = polReportText(c), r = R.policyBasketText(c.p.basket, polAt(Date.now())), all = [t, r].filter(Boolean).join('\n\n'); if (!all) { toast('아직 받은 자료가 없어 복사할 문단이 없습니다.'); return; } copyText(all); };
