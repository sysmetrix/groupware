// GW 비서 · 정책 동향의 다섯 모드(브리핑·추이·재단·지역·자료실·보고서) 화면 (v1.118, 2026-12-10 사용자 요청 '모드화·재구조화로 논리력·설명력·트렌드성·활용성을 극대화')
// 모드마다 하려는 일이 다르다: 브리핑(지금 무엇이 중요한가를 문장으로), 추이(흐름과 주제 비교), 재단·지역(부천시 현황), 자료실(원자료 찾기), 보고서·근거(문단과 참고 자료 만들기).
// 계산은 R.policyXxx(policy-model.mjs)에 있고 여기서는 그리기와 처리기뿐이다. 받기·거르기 도우미(polFetch, polFilterRows …)와 자료 목록은 policy.js·youth.js 에 있다.
// 받은 글자는 신뢰하지 않고 esc() 한다. 받지 못한 자료는 0이 아니라 '조회 못 함'이나 빈 칸으로 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  function polStat(title, big, sub, state) {
    return `<div class="card2 pol-stat"><div class="pol-k">${esc(title)}</div><div class="pol-v">${state === 'busy' ? '<span class="spin"></span>' : esc(big)}</div><div class="pol-s ${state === 'err' ? 'warn' : ''}">${esc(sub)}</div></div>`;
  }
  // 달별 막대(법률안 발의). 이번 달은 아직 끝나지 않아 옅게 칠한다. 막대를 누르면 그 달에 발의된 법률안만 자료 목록에 거른다(v1.114).
  function polTrendChart(topic, bills, opts) {
    const p = policyState(), ym = polYmd8().slice(0, 6), s = R.policyMonthly(bills.rows, ym, 12), max = Math.max(1, ...s.map(x => x.n));
    const bars = s.map(x => { const h = Math.max(4, Math.round(x.n / max * 100)), part = x.ym === ym, on = p.mon === x.ym; return `<button type="button" class="hmp-b ${on ? 'on' : ''} ${part ? 'part' : ''}" style="--h:${h}%" aria-pressed="${on}" data-act="polMon" data-v="${esc(x.ym)}" title="${esc(polYmText(x.ym))} ${x.n}건${part ? ' (이번 달, 집계 중)' : ''}" aria-label="${esc(`${polYmText(x.ym)} ${x.n}건${part ? ' 집계 중' : ''}, 누르면 그 달 법률안만 보기`)}"><span class="hmp-track"><i><em>${x.n}</em></i></span><span class="hmp-m">${esc(polYmText(x.ym))}</span></button>`; }).join('');
    return `<div class="card2 pol-wide"><div class="ct"><span>'${esc(topic.label)}' 법률안 달별 발의</span><span class="muted">제22대 국회 · 이름 기준 · 막대를 누르면 그 달만 · 이번 달은 옅게</span></div><div class="hmp-chart pol-bars" role="group" aria-label="달별 법률안 발의 건수">${bars}</div>${opts && opts.table === false ? '' : chartTable('달별 발의 건수', ['달', '건수'], s.map(x => [esc(polYmText(x.ym)), esc(x.n)]))}</div>`;
  }
  // 키 없는 국회 자료: 주제별 전체 건수 막대
  function polTotalsChart() {
    const p = policyState(), rows = polCompareTopics(p).map(t => [t, p.cache['bill:' + polCk(t)]]), max = Math.max(1, ...rows.map(([, c]) => (c && c.total) || 0));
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

  // ---------- v1.118 모드 ----------
  const POL_WHY = {
    matrix: '주제마다 22대 국회 법률안의 월별 발의 건수를 같은 기준으로 비교합니다. 최근 3개월 월평균이 앞선 9개월의 1.5배 이상이고 5건 이상이면 늘어남, 앞선 9개월 월 2건 이상에서 2/3 이하로 줄면 줄어듦입니다. 법안 이름에 주제 낱말이 든 것만 세므로 내용상 관련 있는 법안이 빠질 수 있습니다.',
    bills: '막대를 누르면 그 달에 발의된 법률안만 자료실에서 봅니다. 이번 달은 아직 끝나지 않아 옅게 칠했고 늘어남 판단에서도 뺍니다.',
    status: '발의된 법안이 어디까지 갔는지 보여 줍니다. 계류 중은 아직 위원회에서 심사 중이라는 뜻이며, 대부분의 법안이 여기에 머뭅니다.',
    gov: '정책브리핑이 낸 보도·정책뉴스 가운데 주제 낱말이 든 것을 7일 단위로 센 것입니다(최근 30일만 받습니다). 정부가 얼마나 자주 이 주제를 다루는지 가늠하는 용도입니다.',
    notice: '입법예고는 의견을 낼 수 있는 기간입니다. 마감이 가까운 것부터 챙기면 됩니다.',
    pop: '행정안전부 주민등록 인구에서 고른 시·군(기본 부천시)의 행정동을 합한 값입니다(청소년 9~24세, 청년 19~34세, 그 밖의 나이는 직접 지정). 부천시 기본 보기는 월별 최근 24개 달·연도별 해마다 마지막 달, 다른 시·군은 두 달 간격 7개 시점입니다. 비교는 첫 시점을 100으로 맞춘 지수이며 법안 건수와는 직접 비교하지 않습니다.',
  };
  const polWhy = k => `<p class="muted pol-why">읽는 법 · ${esc(POL_WHY[k])}</p>`;
  const polBasketKey = (t, d) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 160) + '|' + String(d || '').replace(/\D/g, '').slice(0, 8);
  const polPinned = (t, d) => { const k = polBasketKey(t, d); return policyState().basket.some(x => x.t + '|' + x.d === k); };
  // 근거 담기 단추(보고서 근거 바구니). 자료 한 줄 옆에 둔다.
  const polPinInner = on => `${ic(on ? 'check' : 'plus')}<span>${on ? '담김' : '담기'}</span>`;
  function polPin(kind, src, name, date, url, extra) {
    const on = polPinned(name, date);
    return `<button type="button" class="pol-pin ${on ? 'on' : ''}" aria-pressed="${on}" data-act="polPin" data-k="${esc(kind)}" data-s="${esc(src)}" data-t="${esc(name)}" data-d="${esc(date || '')}" data-u="${esc(url || '')}" data-x="${esc(extra || '')}" title="${on ? '근거에서 빼려면 다시 누르세요' : '보고서 근거에 담기(보고서·근거 탭에서 메모를 달아 초안을 만듭니다)'}" aria-label="${esc((on ? '근거에서 빼기: ' : '보고서 근거에 담기: ') + name)}">${polPinInner(on)}</button>`;
  }
  function polCtx() {
    const p = policyState(), keys = polKeys(), topic = polTopicNow(), region = R.POLICY_REGIONS.find(r => r.id === p.region) || R.POLICY_REGIONS[0], t8 = polYmd8(), ym = t8.slice(0, 6), k = polCk(topic), demo = !!window.BWYFGW_DEMO;
    const c = {p, keys, topic, region, t8, ym, demo, noKey: !keys.dataGo && !demo, bill: p.cache['bill:' + k], law: p.cache['law:' + k], ord: p.cache['ordin:' + region.id + ':' + k], ordAll: p.cache['ordinAll:' + k], pop: polPopOk(p.cache.pop), age: polAge(topic), youth: topic.id === 'youth'}; // v1.144: 청소년 시설·인증은 청소년 자료라 청년 등 다른 주제에는 붙이지 않는다
    c.pc = polPopChangeFor(topic); // 대상에 맞는 나이·성별 무리의 부천시 인구 변화(v1.138)
    c.rows = x => { const f = polFeedCache(x, topic); return f && f.rows ? f.rows : null; };
    const fc = p.cache.facility, ce = p.cache.cert;
    c.fview = fc && fc.rows ? R.policyFacilityView(fc.rows, fc.act, 'bucheon') : null;
    c.fac = c.youth && c.fview ? R.policyFacilitySummary(c.fview) : null;
    c.cert = c.youth && ce && ce.bucheon ? {n: ce.bucheon.length, last: ce.bucheon.reduce((m, r) => (r.date > m ? r.date : m), '')} : null;
    c.trend = c.bill ? R.policyTopicTrend(c.bill.rows, ym, !!c.bill.full) : null;
    c.narr = R.policyNarrative({label: topic.label, t8, trend: c.trend, bills: c.bill && c.bill.full ? c.bill.rows : null, notices: c.rows('notice'), petitions: c.rows('petition'), gov: c.rows('gov'), benefits: c.rows('benefit'), popChange: c.pc, ageLabel: c.age[1], regionLabel: '부천시', popRelevant: polTopicGroup(topic).id !== 'total', facility: c.fac, cert: c.cert});
    const keepNarr = R.policyRole(p.role).narr;
    if (keepNarr) c.narr = c.narr.filter(n => keepNarr.includes(n.id)); // 관점에 맞는 해석 문장만(공공·경영에서 인구·지원 서비스 문장 제외)
    return c;
  }
  // 지난 방문 대비 증감을 위해 주제별 법률안 총수를 하루에 한 번 남긴다(이 PC에만).
  function polSnapTick(c) {
    const t = {};
    for (const x of polCompareTopics(c.p)) { if (x.id === 'custom') continue; const b = c.p.cache['bill:' + polCk(x)]; const nt = c.p.cache['notice:' + polCk(x)]; if (b && b.full) t[x.id] = {n: Number(b.total) || b.rows.length, ...(nt && Array.isArray(nt.rows) ? {nt: nt.rows.map(r => String(r.id))} : {})}; } // nt: 그날 본 입법예고 목록(다음 방문에서 새로 올라온 것을 가린다)
    if (!Object.keys(t).length) return;
    const next = R.policySnapNext(c.p.snap, c.t8, t), sig = JSON.stringify(next);
    if (sig !== polSnapTick.last) { polSnapTick.last = sig; c.p.snap = next; store.set('policySnap', next); }
  }
  // ---- v1.123 주제 고르기·받는 중 화면 ----
  // 주제 고르기: 칩이 눌러서 고르는 것임이 보이도록 '주제 선택' 제목과 고른 주제(✓ + 진한 바탕)를 함께 보인다. 대상·분야·직접 입력 세 줄.
  function polPickHtml(p, topic) {
    const chip = t => { const on = p.topic === t.id; return `<button type="button" class="chip pol-chip ${on ? 'on' : ''}" aria-pressed="${on}" data-act="polTopic" data-v="${esc(t.id)}" title="${esc('찾는 낱말: ' + t.words.join(', '))}">${on ? ic('check') : ''}${esc(t.label)}</button>`; };
    const lastG = R.POLICY_TOPIC_GROUPS.length - 1, on = p.topic === 'custom', cust = p.custom;
    // 직접 입력칸: 늘 보이고 처음엔 늘 비어 있다(안내 글자만 보임). 이전에 찾은 주제는 칩으로 남고 칸에는 채우지 않는다. 쓰는 중인 글자만 화면을 다시 그려도 남는다(customDraft).
    const val = typeof p.customDraft === 'string' ? p.customDraft : '';
    const cchip = cust ? `<button type="button" class="chip pol-chip ${on ? 'on' : ''}" aria-pressed="${on}" data-act="polTopic" data-v="custom" title="${esc('찾는 낱말: ' + cust.words.join(', '))}">${on ? ic('check') : ''}${esc(cust.label)}</button><button type="button" class="pol-chipx" data-act="polCustomClear" aria-label="${esc('직접 입력한 주제 지우기: ' + cust.label)}" title="이 주제 지우기">${ic('x')}</button>` : '';
    const cin = `<div class="pol-cin ${on ? 'on' : ''}"><input id="polCustom" class="inp" type="text" maxlength="60" autocomplete="off" placeholder="직접 입력 (예: 디지털 성범죄)" value="${esc(val)}" aria-label="직접 입력할 주제. 낱말을 띄어 쓰면 함께 찾습니다(최대 3개). Enter로 찾습니다."><button type="button" class="btn sm primary" data-act="polCustomApply">찾기</button></div>`;
    const groups = R.POLICY_TOPIC_GROUPS.map(([name, ids], gi) => `<div class="pol-pg"><span class="pol-pgl">${esc(name)}</span><div class="pol-chips">${ids.map(id => R.policyTopic(id, null)).filter(Boolean).map(chip).join('')}${gi === lastG ? `<span class="pol-sep" aria-hidden="true"></span>${cchip}${cin}` : ''}</div></div>`).join('');
    return `<div class="pol-pick" role="group" aria-label="주제 선택"><div class="pol-pick-h"><b>주제 선택</b><span class="muted">누르면 아래 자료가 모두 그 주제로 바뀝니다. 없는 주제는 분야 줄 끝에서 직접 입력하세요(낱말을 띄어 쓰면 함께 찾습니다)</span><span class="pol-now">${ic('check')}선택됨 <b>${esc(topic.label)}</b></span></div>${groups}</div>`;
  }
  // 받는 중 표시줄(자료가 이미 있을 때 머리줄 아래에 얇게). 대시보드에서 자료가 아직 없으면 아래 큰 화면이 대신한다.
  function polProgBanner(c) {
    const p = c.p, pg = p.prog;
    if (!p.busy || !pg || !pg.n || pg.done >= pg.n || (p.mode === 'brief' && !c.bill)) return '';
    return `<div id="polProg" class="pol-prog">${polProgInner(p, false)}</div><span class="pol-sr" role="status">최신 자료를 확인하는 중입니다</span>`;
  }
  // 처음 열어 자료가 하나도 없을 때: 무엇을 받는 중인지 단계별로 보이고, 카드 자리는 뼈대로 채운다.
  function polLoadingHtml(c) {
    const card = '<div class="pol-kpi pol-sk" aria-hidden="true"><i class="w40"></i><i class="num"></i><i class="w70"></i><i class="bars"></i></div>';
    const inner = polProgInner(c.p, true) || '<div class="pol-ld-top"><span class="spin" aria-hidden="true"></span><div class="pol-ld-t"><b>자료를 받을 준비를 하는 중입니다</b></div></div>';
    return `<div class="pol-ld"><div class="card2 pol-ldc"><div id="polProg" class="pol-prog big">${inner}</div><p class="muted pol-ld-n">처음에는 자료를 모두 받느라 시간이 걸립니다. 받은 자료는 이 PC에 저장해 두어 다음부터는 바로 보입니다.</p><span class="pol-sr" role="status">'${esc(c.topic.label)}' 자료를 받는 중입니다</span></div><div class="pol-kpis">${card.repeat(6)}</div></div>`;
  }
  // ---- 머리줄(주제·도구·연결 상태)과 모드 막대 ----
  function polHeadHtml(c) {
    const p = c.p, ats = [c.bill, c.law, c.ord].filter(Boolean).map(x => x.at);
    const pm = p.role === 'public-management', rl = R.policyRole(p.role), pick = pm ? '' : polPickHtml(p, c.topic); // 공공·경영은 주제가 정해져 있어 고르는 줄이 없다
    const roleSeg = `<div class="pol-role" role="group" aria-label="정책 자료를 볼 관점"><span class="muted">관점</span><div class="seg">${R.POLICY_ROLES.map(({id: v, name: n}) => `<button type="button" class="${p.role === v ? 'on' : ''}" aria-pressed="${p.role === v}" data-act="polRole" data-v="${v}">${n}</button>`).join('')}</div></div>`;
    const bar = `${pick}<div class="pol-bar">${roleSeg}<div class="pol-tools"><span class="muted pol-asof">${p.busy ? '<span class="spin"></span> 받는 중' : ats.length ? esc(polAt(Math.min(...ats))) + ' 기준' : ''}</span><button class="btn sm" data-act="polRefresh" ${p.busy ? 'disabled' : ''}>${ic('refresh')}새로 받기</button>${pm ? '' : `<button type="button" class="btn sm ghost" data-act="polCompareOpen" title="모든 주제의 법률안 추이를 한 표로 비교합니다">${ic('bar')}주제 비교</button>`}<button class="btn sm ${p.basket.length ? 'primary' : 'ghost'}" id="polBaskChip" data-act="polMode" data-v="report" ${p.basket.length ? '' : 'hidden'}>${ic('doc')}근거 ${p.basket.length}건 · 초안 만들기</button><button class="btn sm ghost" data-act="polCopy">보고서 초안 복사</button>${typeof polConnButton === 'function' ? polConnButton() : ''}</div></div>`;
    const modes = `<div class="pol-modebar"><div><span class="muted">보기</span><div class="seg pol-modes" role="tablist" aria-label="${esc(rl.name)} 관점의 보기">${rl.modes.map(([id, n, hint]) => `<button role="tab" id="polmode-${id}" aria-selected="${p.mode === id}" class="${p.mode === id ? 'on' : ''}" data-act="polMode" data-v="${id}" title="${esc(hint)}">${esc(n)}${id === 'report' && p.basket.length ? `<span class="c">${p.basket.length}</span>` : ''}</button>`).join('')}</div></div><span class="muted pol-modehint">${esc(R.policyModeHint(p.role, p.mode))}</span></div>`;
    const keyBox = c.noKey ? `<div class="pol-connect-cta" role="note"><div class="pol-cta-ic" aria-hidden="true">${ic('spark')}</div><div class="pol-cta-b"><b>공공데이터를 연결하면 법령·자치법규·인구도 볼 수 있습니다</b><span class="muted">지금은 법률안만 표시합니다. 연결한 키는 다른 PC에서도 함께 씁니다.</span></div><button class="btn primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button></div>` : '';
    const bErr = p.err['bill:' + polCk(c.topic)], lawErr = p.err['law:' + polCk(c.topic)], oErr = p.err['ordin:' + c.region.id + ':' + polCk(c.topic)], pErr = p.err.pop;
    const fails = [['법률안', bErr, c.bill], ['법령', lawErr, c.law], ['자치법규', oErr, c.ord], ['인구', pErr, c.pop]].filter(([, e, x]) => e && x);
    const failBox = fails.length ? `<div class="box pol-keybox">${ic('alert')}<div><b>새로 받지 못한 자료가 있습니다.</b> ${fails.map(([n, e, x]) => esc(`${n}: ${e} (보이는 숫자는 ${polAt(x.at)} 자료)`)).join(' · ')} <button class="btn sm" data-act="polRefresh">다시 받기</button></div></div>` : '';
    return `${bar}${polProgBanner(c)}${modes}${keyBox}${failBox}`;
  }
  // ---- 추이 구성 요소(한눈에 안에서 쓴다) ----
  const polSpark = (series, label) => { const max = Math.max(1, ...series), w = 7, g = 1; return `<svg class="pol-spark" viewBox="0 0 ${series.length * (w + g)} 24" width="${series.length * (w + g)}" height="24" role="img" aria-label="${esc(label)}">${series.map((n, i) => { const h = Math.round(n / max * 20) + 2; return `<rect class="${i === series.length - 1 ? 'part' : ''}" x="${i * (w + g)}" y="${24 - h}" width="${w}" height="${h}" rx="1.5"><title>${esc(n)}건</title></rect>`; }).join('')}</svg>`; };
  function polMatrixCard(c) {
    const p = c.p, ts = polCompareTopics(p);
    const m = R.policyTopicMatrix(ts.map(t => ({id: t.id, label: t.label, bills: p.cache['bill:' + polCk(t)] || null, notices: (p.cache['notice:' + polCk(t)] || {}).rows || null})), c.ym, c.t8, p.snap && p.snap.prev);
    const badge = l => (l === 'up' ? '<span class="bdg check">늘어남</span>' : l === 'down' ? '<span class="bdg info">줄어듦</span>' : l === 'flat' ? '<span class="muted">보통</span>' : '–');
    const tr = m.map(r => { const t = r.trend, full = t && t.full; return `<tr class="${p.topic === r.id ? 'on' : ''}"><th scope="row"><button type="button" class="pol-rise-b" data-act="polCmpPick" data-v="${esc(r.id)}" aria-pressed="${p.topic === r.id}" title="${esc(r.label)} 추이 보기">${esc(r.label)}</button></th><td>${full ? polSpark(t.series, `${r.label} 최근 12개월 월별 법률안 ${t.series.join(', ')}건`) : '–'}</td><td>${full ? `${esc(polNum(t.recent3))}건<span class="muted"> · 월 ${esc(t.avgRecent.toFixed(1))}</span>` : r.total !== null ? `<span class="muted">총 ${esc(polNum(r.total))}건</span>` : '–'}</td><td>${full && t.ratio !== null ? (Number.isFinite(t.ratio) ? esc(t.ratio.toFixed(1)) + '배' : '신규') : '–'}</td><td>${full ? badge(t.level) : '–'}</td><td>${r.notice ? `${esc(polNum(r.notice.n))}건${r.notice.soon ? `<span class="pol-soon"> · 7일 안 ${esc(r.notice.soon)}</span>` : ''}` : '–'}</td><td>${r.delta === null ? '–' : r.delta === 0 ? '변화 없음' : `${r.delta > 0 ? '+' : ''}${esc(polNum(r.delta))}건`}</td></tr>`; }).join('');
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
  // v1.157: 주제 비교는 모든 주제를 견주는 일이라 '이 주제'를 보는 추이와 따로 둔다(주제 고르기 줄도 숨긴다. 행을 누르면 그 주제의 추이로 간다).
  const polCompareMode = c => polMatrixCard(c);
  function polTrendMode(c) {
    const left = [c.bill && c.bill.full ? polTrendChart(c.topic, c.bill) + polWhy('bills') : polTotalsChart()].join(''), right = [c.bill && c.bill.full ? polStatusCard(c.topic, c.bill) + polWhy('status') : '', polWeeklyCard(c), polNoticeCard(c)].join('');
    return `<div class="pol-grid"><div class="pol-col">${left}</div>${right.trim() ? `<div class="pol-col">${right}</div>` : ''}</div>`;
  }
  // ---- 모드 3: 지역·인구 ----
  // 위쪽 소탭: [인구](지역 고르기·나이·행정동·비교) | [재단 시설·지원](부천시 시설·인증·지원 서비스·자치법규). 인구는 이곳 한 곳에만 있다.
  function polLocalMode(c) {
    const p = c.p, sub = p.localSub === 'pop' || p.localSub === 'found' ? p.localSub : (R.policyRole(p.role).local || 'found');
    const tabs = `<div class="seg pol-subtabs" role="tablist" aria-label="지역 보기">${[['found', c.youth ? '부천 시설·지원' : '부천 현장·지원'], ['pop', '부천시 인구']].map(([id, n]) => `<button role="tab" aria-selected="${sub === id}" class="${sub === id ? 'on' : ''}" data-act="polLocalSub" data-v="${id}">${esc(n)}</button>`).join('')}</div>`;
    return `${tabs}${sub === 'pop' ? `<div id="pol-s-pop">${polPopView(c)}</div>` : polFoundMode(c)}`;
  }
  // v1.144 청소년이 아닌 주제의 '시설·지원': 청소년 시설·인증 카드 대신 그 주제의 현장 자료 요약(활용신청이 된 공공데이터 건수 또는 신청 안내)과 바로가기를 보인다.
  function polFoundOther(c) {
    const p = c.p, t8 = c.t8, noKey = c.noKey, k = polCk(c.topic), f = R.policyFieldFor(c.topic.id, c.topic.words), go = (tab, label) => `<button type="button" class="btn sm" data-act="polNarrGo" data-v="library|${esc(tab)}">${esc(label)}</button>`;
    const bench = p.cache['benefit:' + k], bRows = bench && bench.rows ? R.policyFeedSort('benefit', bench.rows, t8) : null, ordB = p.cache['ordin:bucheon:' + k];
    const wait = (title) => polStat(title, '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy');
    const live = f.live.map(id => { const src = R.POLICY_LIVE[id], cc = p.cache['field:' + id], er = p.err['field:' + id], v = cc && cc.rows ? R.policyFieldView(cc.rows, 'bucheon') : null; return v ? polStat(src.name, polNum(v.length) + src.unit, '부천시 · 공공데이터포털') : er ? polStat(src.name, '–', /활용신청/.test(er) ? '활용신청이 필요합니다' : '조회 못 함', 'err') : wait(src.name); });
    const cards = [...live, f.links.length ? polStat(f.label, polNum(f.links.length) + '곳', '공식 누리집 바로가기') : '', bRows ? polStat('관련 지원 서비스', polNum(bRows.filter(r => r.rank === 0).length) + '건', `부천시 서비스 · 경기도 ${bRows.filter(r => r.rank === 1).length}건 · 중앙 ${bRows.filter(r => r.rank === 2).length}건`) : wait('관련 지원 서비스'), ordB ? polStat('부천시 자치법규', polNum(ordB.rows.length) + '건', `최근 1년 제·개정 ${R.policyRecentCount(ordB.rows, t8, 365)}건`) : wait('부천시 자치법규')].join('');
    const lt = c.narr.filter(n => n.g === 'local' && n.id !== 'pop');
    const read = lt.length ? `<div class="card2"><div class="ct"><span>이렇게 읽습니다</span></div><ul class="pol-narr">${lt.map(n => `<li class="${esc(n.tone)}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(n.text)}</span></li>`).join('')}</ul></div>` : '';
    return `${read}<div class="pol-stats">${cards}</div><div class="pol-go acts">${go('field', f.label)}${go('benefit', '지원 서비스')}${go('ordin', '자치법규')}<button type="button" class="btn sm" data-act="polLocalSub" data-v="pop">지역 인구</button></div>`;
  }
  function polFoundMode(c) {
    if (!c.youth && R.policyFieldFor(c.topic.id, c.topic.words)) return polFoundOther(c);
    const p = c.p, t8 = c.t8, noKey = c.noKey, k = polCk(c.topic), go = (tab, label) => `<button type="button" class="btn sm" data-act="polNarrGo" data-v="library|${esc(tab)}">${esc(label)}</button>`;
    const bench = p.cache['benefit:' + k], bRows = bench && bench.rows ? R.policyFeedSort('benefit', bench.rows, t8) : null, ordB = p.cache['ordin:bucheon:' + k];
    const fview = c.fview, ours = fview ? fview.filter(r => r.ours) : [];
    const cards = [
      fview ? polStat('청소년수련시설', polNum(fview.length) + '곳', `재단 운영 ${ours.length}곳${c.fac && c.fac.grade ? ' · 안전 종합평가 ' + c.fac.grade : ''}`) : polStat('청소년수련시설', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
      c.cert || (p.cache.cert && p.cache.cert.bucheon) ? polStat('인증 프로그램', polNum(p.cache.cert.bucheon.length) + '개', '부천시 · 성평등가족부 인증') : polStat('인증 프로그램', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
      bRows ? polStat('관련 지원 서비스', polNum(bRows.filter(r => r.rank === 0).length) + '건', `부천시 서비스 · 경기도 ${bRows.filter(r => r.rank === 1).length}건 · 중앙 ${bRows.filter(r => r.rank === 2).length}건`) : polStat('관련 지원 서비스', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
      ordB ? polStat('부천시 자치법규', polNum(ordB.rows.length) + '건', `최근 1년 제·개정 ${R.policyRecentCount(ordB.rows, t8, 365)}건`) : polStat('부천시 자치법규', '–', noKey ? '데이터를 연결하면 보입니다' : '받는 중', 'busy'),
    ].join('');
    const facTbl = fview && fview.length ? `<div class="card2"><div class="ct"><span>부천시 청소년수련시설</span><span class="muted">성평등가족부 · 안전 평가와 수련활동은 청소년활동진흥원</span></div><div class="pol-tbl-w"><table class="pol-tbl"><thead><tr><th scope="col">시설</th><th scope="col">유형</th><th scope="col">정원</th><th scope="col">안전 종합평가</th><th scope="col">신고된 수련활동</th><th scope="col">인증</th><th scope="col">바로가기</th></tr></thead><tbody>${fview.map(r => `<tr><th scope="row">${r.ours ? '<span class="bdg check">재단</span> ' : ''}${esc(r.name)}</th><td>${esc(r.type)}</td><td>${esc(polNum(r.cap))}명</td><td>${r.act && r.act.grade ? esc(r.act.grade + '(' + r.act.yr + ')') : '–'}</td><td>${r.act ? esc(polNum(r.act.n)) + '개' : '–'}</td><td>${r.act ? esc(polNum(r.act.cert)) + '개' : '–'}</td><td class="pol-fa">${typeof polFacLinks === 'function' ? polFacLinks(r) : ''}<button type="button" class="btn sm ghost" data-act="polFacGo" data-v="${esc(r.id)}">상세</button></td></tr>`).join('')}</tbody></table></div><p class="muted pol-note">신고된 수련활동은 같은 활동이 처리 단계마다 여러 줄로 와서 이름 기준으로 센 값입니다.</p></div>` : '';
    const lt = c.narr.filter(n => n.g === 'local' && n.id !== 'pop'); // 인구 문장은 [부천시 인구]에서 읽는다
    const read = lt.length ? `<div class="card2"><div class="ct"><span>이렇게 읽습니다</span></div><ul class="pol-narr">${lt.map(n => `<li class="${esc(n.tone)}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(n.text)}</span></li>`).join('')}</ul></div>` : '';
    return `${read}<div class="pol-stats">${cards}</div><div class="pol-go acts">${go('facility', '청소년 시설 목록')}${go('cert', '인증 프로그램')}${go('benefit', '지원 서비스')}${go('ordin', '자치법규')}<button type="button" class="btn sm" data-act="polLocalSub" data-v="pop">지역 인구</button></div><div class="pol-grid"><div class="pol-col">${facTbl}</div></div>`;
  }
  // ---- 모드 4: 자료실 ----
  const POL_SCOPE = `<ul><li>열린국회정보: 22대 의원 발의 법률안. 달별 추이는 이번 달까지, 늘어난 주제는 지난달까지. 처리 현황(계류·가결·폐기)과 소관 위원회는 그 법률안의 결과 칸을 셉니다. 본회의 표결은 의안별 표결현황을 붙입니다.</li><li>법제처 국가법령정보 공유서비스: 현행 법령·자치법규·행정규칙(고시·훈령·예규)·법령해석례. 공포·발령·회신일은 마지막 일자입니다.</li><li>성평등가족부 청소년수련시설·청소년 활동 인증프로그램·청소년 종합 실태조사 통계(2020년 한 해, 통계 111개), 한국청소년활동진흥원 수련활동 신고·시설 평가: 부천시·경기도 시설 목록, 재단 운영 시설 표시, 안전 종합평가 등급, 신고된 수련활동 수(이름 기준).</li><li>복지로(한국사회보장정보원) 복지서비스: 부천시 지자체 서비스 전부와 경기도·중앙부처 서비스 중 주제 낱말이 든 것. 정부24 공공서비스와 같은 이름은 한 번만 보입니다.</li><li>행정안전부 주민등록 인구: 부천시 행정동별 1세 단위 합계. 청소년 9~24세(청소년기본법), 청년 19~34세(청년기본법).</li><li>열린국회정보(키 필요): 진행 중 입법예고(의견 제출 마감일 기준 D-일수), 계류 청원, 국회입법조사처 이슈와 논점. 주제 낱말이 이름에 든 것만 보입니다.</li><li>정책브리핑 정책뉴스: 최근 30일 정부 발표 가운데 주제 낱말(AI·AX는 '공공 AX' 등 별도 낱말)이 제목·요약·부처에 든 것.</li><li>현장 탭(청소년이 아닌 주제): 공공데이터포털 표준데이터(지역아동센터·장애인복지관 프로그램·건강증진센터, 활용신청 필요)와 확인된 공식 누리집 바로가기, KOSIS 통계 검색. 청소년 시설·인증·실태조사 통계는 청소년 주제에서만 보입니다.</li><li>한국청소년정책연구원 조사 문항: 아동·청소년·청년 패널·실태조사 7종의 문항을 낱말로 검색. 원자료는 한국 아동·청소년·청년 데이터 아카이브에서 신청합니다.</li></ul><p class="muted pol-note">법률안·법령·자치법규는 이름 기준입니다. 같은 조회 결과는 6시간(인구는 최대 1주일) 재사용합니다.</p><p class="muted pol-note">바로가기(원문 사이트): <a href="https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyList" target="_blank" rel="noopener noreferrer">온통청년 청년정책</a> · <a href="https://www.nypi.re.kr/archive/mps" target="_blank" rel="noopener noreferrer">청소년 데이터 아카이브</a> · <a href="https://www.korea.kr/briefing/policyBriefingList.do" target="_blank" rel="noopener noreferrer">정책브리핑</a> · <a href="https://pal.assembly.go.kr/napal/main/main.do" target="_blank" rel="noopener noreferrer">국회 입법예고</a></p>`;
  function polLibraryMode(c) {
    const p = c.p, topic = c.topic, t8 = c.t8, region = c.region;
    const counts = {bill: c.bill ? (c.bill.full ? c.bill.rows.length : c.bill.total) : null, law: c.law ? c.law.rows.length : null, ordin: c.ord ? c.ord.rows.length : null};
    const counts2 = k => { const f = polFeedCache(k, topic); return f && f.rows ? (['notice', 'benefit', 'ythp'].includes(k) ? R.policyFeedSort(k, f.rows, t8).length : f.rows.length) : null; }; // 기간이 지난 것은 목록에서 빠지므로 숫자에서도 뺀다
    Object.assign(counts, {notice: counts2('notice'), petition: counts2('petition'), report: counts2('report'), gov: counts2('gov'), benefit: counts2('benefit'), ythp: counts2('ythp'), rule: counts2('rule'), expc: counts2('expc'), cert: p.cache.cert && p.cache.cert.bucheon ? (p.region === 'gyeonggi' ? p.cache.cert.gyeonggi : p.cache.cert.bucheon).length : null, stat: p.cache.statidx && p.cache.statidx.list ? p.cache.statidx.list.length : null, facility: typeof polFxTotal === 'function' ? polFxTotal() : null, survey: p.sv && p.sv.rows ? p.sv.rows.length : null});
    counts.all = R.policyAllFeed(polBoardInput(c)).length;
    const tabName = Object.fromEntries(POL_TABS), fld = R.policyFieldFor(topic.id, topic.words);
    if (fld) tabName.field = fld.label; // 현장 탭 이름은 주제마다 다르다(아동·보육 시설, 노인 일자리·시설 …)
    const tabIds = new Set(R.policyTabsFor(topic.id));
    if (!tabIds.has(p.tab)) { p.tab = 'all'; polViewSave(); } // 주제를 바꿨는데 보던 탭이 이 주제에 없으면 전체 최신으로
    const live0 = fld && fld.live.length ? fld.live.map(id => p.cache['field:' + id]).find(x => x && x.rows) : null;
    if (live0 && fld.live.length === 1) counts.field = R.policyFieldView(live0.rows, p.region).length;
    const LIB_CATS = R.policyLibCats(p.role, [...tabIds]); // 묶음 차례는 관점마다 다르다(시설·현장은 지원 먼저, 정책·기획은 법령·입법 먼저)
    const activeCat = LIB_CATS.find(([, , ids]) => ids.includes(p.tab)) || LIB_CATS[0];
    const catBar = `<div class="seg pol-catbar" role="tablist" aria-label="자료 묶음">${LIB_CATS.map(([id, n, ids]) => { const on = activeCat && activeCat[0] === id, tot = ids.reduce((s, x) => s + (Number.isFinite(counts[x]) ? counts[x] : 0), 0); return `<button role="tab" aria-selected="${on}" class="${on ? 'on' : ''}" data-act="polTab" data-v="${esc(ids[0])}">${esc(n)}${tot ? `<span class="c">${polNum(tot)}</span>` : ''}</button>`; }).join('')}</div>`;
    const subBar = activeCat && activeCat[2].length > 1 ? `<div class="pol-subbar" role="tablist" aria-label="세부 자료">${activeCat[2].map(id => `<button role="tab" aria-selected="${p.tab === id}" class="chip ${p.tab === id ? 'on' : ''}" data-act="polTab" data-v="${id}">${esc(tabName[id])}${counts[id] !== null && counts[id] !== undefined ? ` <b>${polNum(counts[id])}</b>` : ''}</button>`).join('')}</div>` : '';
    const chip = (act, label) => `<button type="button" class="chip on" data-act="${act}">${esc(label)}${ic('x')}</button>`;
    const fchips = (p.tab === 'bill' && p.mon ? chip('polMonClear', polYmText(p.mon) + ' 발의') : '') + (p.tab === 'bill' && p.st ? chip('polStClear', p.st) : '');
    const sortBar = POL_SORTABLE.includes(p.tab) ? `<div class="seg pol-sort" role="group" aria-label="정렬">${[['new', '최신순'], ['old', '오래된순'], ['name', '이름순']].map(([v, n]) => `<button class="${(p.sort || 'new') === v ? 'on' : ''}" aria-pressed="${(p.sort || 'new') === v}" data-act="polSort" data-v="${v}">${n}</button>`).join('')}</div>` : '';
    const filterBar = p.tab === 'survey' || (p.tab === 'stat' && p.stx) ? '' : `<div class="pol-filter"><input id="polQ" class="inp" type="search" maxlength="30" autocomplete="off" placeholder="${p.tab === 'all' ? '모든 자료에서 낱말로 찾기 (이름·위원회·기관)' : '목록에서 낱말로 거르기 (이름·위원회·기관)'}" value="${esc(p.q)}" aria-label="목록 거르기">${sortBar}${fchips}</div>`;
    const regions = ['ordin', 'cert'].includes(p.tab) || (p.tab === 'field' && fld && fld.live.length) ? `<div class="seg" role="group" aria-label="${p.tab === 'ordin' ? '자치법규 지역' : '시설·프로그램 지역'}">${R.POLICY_REGIONS.map(r => `<button class="${p.region === r.id ? 'on' : ''}" aria-pressed="${p.region === r.id}" data-act="polRegion" data-v="${esc(r.id)}">${esc(p.tab !== 'ordin' && r.id === 'gyeonggi' ? '경기도 전체' : r.label)}</button>`).join('')}</div>` : '';
    return `${catBar}${subBar}${regions ? `<div class="pol-sec-h">${regions}</div>` : ''}${filterBar}<div id="polListBody">${polList(p.tab, topic, region)}</div><p class="muted pol-note">열린국회정보 · 법제처 · 성평등가족부 · 복지로 · 온통청년 · 한국청소년정책연구원 공공자료 기준 (6시간 캐시)</p>`;
  }
  // ---- 모드 5: 보고서·근거 (v1.140 근거 노트) ----
  // 흐름: ① 자료·목록에서 [담기] → ② 여기서 자료마다 '이 자료로 말하려는 것'(메모)과 들어갈 자리를 정한다 → ③ 시사점·제안을 직접 쓴다 → ④ 초안을 복사해 한글 문서에 붙인다.
  // 초안은 받은 숫자로 만든 해석 문장 + 담은 근거(메모·번호) + 시사점 + 참고 자료로, 자리(법적 근거·동향·현황·현장·지원)별 개조식이다. 시사점은 사람이 쓴다(판단은 자동으로 만들지 않는다).
  const polInsightAll = () => store.get('policyInsight', {}) || {};
  const polInsightGet = topic => String(polInsightAll()[polCk(topic)] || '');
  const polDraftOf = c => R.policyBriefDraft({label: c.topic.label, role: c.p.role, at: polAt(Date.now()), narr: c.narr, mgmt: typeof polPmLines === 'function' && c.p.role === 'public-management' ? polPmLines(c) : null, basket: c.p.basket, insight: polInsightGet(c.topic)});
  function polReportSteps(b, d) {
    const st = [['자료 담기', b.length > 0, b.length ? `${b.length}건 담음` : '자료·목록의 [담기]'], ['메모·자리', b.length > 0 && d.noMemo === 0, b.length ? (d.noMemo ? `메모 없는 근거 ${d.noMemo}건` : '모두 메모 있음') : '자료를 담은 뒤'], ['시사점 쓰기', !d.noInsight, d.noInsight ? '직접 작성' : '작성함'], ['복사', false, '한글 문서에 붙이기']];
    return `<ol class="pol-wf" aria-label="보고서 작성 순서">${st.map(([n, done, sub], i) => `<li class="${done ? 'done' : ''}"><span class="pol-wf-n" aria-hidden="true">${done ? ic('check') : i + 1}</span><span class="pol-wf-t"><b>${esc(n)}</b><span class="muted">${esc(sub)}</span></span></li>`).join('')}</ol>`;
  }
  function polReportMode(c) {
    const p = c.p, rl = R.policyRole(p.role), pmLines = typeof polPmLines === 'function' && p.role === 'public-management' ? polPmLines(c) : [], b = p.basket, d = polDraftOf(c), secName = id => (R.POLICY_BASKET_SECTIONS.find(x => x[0] === id) || [0, ''])[1];
    const warn = [b.length && d.noMemo ? `메모가 없는 근거 ${d.noMemo}건은 제목이 그대로 들어갑니다.` : '', d.noInsight ? '시사점·제안이 비어 있어 \'(직접 작성)\'으로 남습니다.' : ''].filter(Boolean);
    const draft = `<div class="card2"><div class="ct"><span>보고서 초안 · 개조식</span><span class="muted">수치는 조회 시점 값 · 근거 번호는 아래 참고 자료와 같습니다</span></div><label class="pol-insl" for="polInsight"><b>시사점·제안</b> <span class="muted">(직접 작성 · 한 줄에 하나씩 · 초안에 들어갑니다)</span></label><textarea id="polInsight" class="inp pol-insight" rows="3" maxlength="900" placeholder="이 자료로 말하려는 결론이나 제안을 적으세요. 예) 청소년 참여 기구 운영 근거가 강화되고 있어 내년 계획에 반영 필요">${esc(polInsightGet(c.topic))}</textarea><pre id="polDraft" class="pol-draft" aria-label="보고서 초안 미리보기">${esc(d.text)}</pre><p id="polDraftWarn" class="muted pol-note">${esc(warn.join(' '))}</p><div class="acts"><button class="btn sm primary" data-act="polCopy">초안 복사</button><button class="btn sm" data-act="polCopyRefs" ${b.length ? '' : 'disabled'}>참고 자료만 복사</button></div></div>`;
    const grp = R.POLICY_BASKET_SECTIONS.map(([id, name]) => {
      const items = b.map((x, i) => [x, i]).filter(([x]) => x.g === id);
      if (!items.length) return '';
      const li = items.map(([x, i]) => `<li class="pol-li pol-bi"><div class="pol-bi-h"><span class="bdg info">${esc(x.k || '자료')}</span>${x.u ? `<a class="pol-bt" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer" title="원문 열기(새 창)">${esc(x.t)}${ic('ext')}</a>` : `<span class="pol-bt">${esc(x.t)}</span>`}<span class="muted pol-bs">${esc([x.s, R.policyBasketDate(x), x.x].filter(Boolean).join(' · '))}</span><button type="button" class="pol-pin on pol-pin-x" data-act="polBasketDel" data-v="${i}" aria-label="${esc('근거에서 빼기: ' + x.t)}" title="근거에서 빼기">${ic('x')}</button></div><div class="pol-bi-f"><input class="inp pol-memo" type="text" maxlength="140" data-i="${i}" value="${esc(x.m)}" placeholder="이 자료로 말하려는 것(한 줄)" title="초안에 이 문장이 들어갑니다" aria-label="${esc('메모: ' + x.t)}"><select class="f pol-sec-sel" data-i="${i}" aria-label="${esc('들어갈 자리: ' + x.t)}">${R.POLICY_BASKET_SECTIONS.map(([sid, sn]) => `<option value="${sid}" ${sid === x.g ? 'selected' : ''}>${esc(sn)}</option>`).join('')}</select></div></li>`).join('');
      return `<div class="pol-bg3"><b>${esc(name)}</b><span class="c">${items.length}</span></div><ul class="pol-list">${li}</ul>`;
    }).join('');
    const bask = `<div class="card2"><div class="ct"><span>근거 노트 <b class="pol-cnt">${b.length}/${R.POLICY_BASKET_MAX}</b></span><span class="muted">이 PC에만 저장 · 다른 PC와 맞추지 않습니다</span></div>${b.length ? `${grp}<div class="acts"><button class="btn sm ghost danger" data-act="polBasketClear">모두 비우기</button></div>` : `<p class="muted pol-note">보고서에 쓸 자료를 모으는 곳입니다. 자료·대시보드의 줄 오른쪽 <b>담기</b>를 누르면 이곳에 쌓입니다. 담은 자료마다 <b>이 자료로 말하려는 것</b>을 한 줄 적고 들어갈 자리(법적 근거·동향·현황·현장·지원)를 고르면, 왼쪽 초안이 번호가 붙은 개조식 문서로 만들어집니다.</p>`}</div>`;
    const GO = p.role === 'plan' ? ['law', 'local', 'support'] : ['support', 'local', 'law'], narrAll = [...pmLines.map(text => ({tone: '', text})), ...[...c.narr].sort((x, y) => GO.indexOf(x.g) - GO.indexOf(y.g))]; // 해석 문장도 관점이 앞세우는 묶음부터
    const narr = narrAll.length ? `<div class="card2"><div class="ct"><span>${pmLines.length ? '경영 비교 해석' : '해석 문장'}</span><span class="muted">숫자 규칙으로 만든 설명 · 판단 기준을 문장에 적었습니다 · 초안에 들어갑니다</span></div><ul class="pol-narr">${narrAll.map(n => `<li class="${esc(n.tone)}"><span class="pol-nd" aria-hidden="true"></span><span class="pol-nt">${esc(n.text)}</span>${n.go ? `<button type="button" class="btn sm ghost" data-act="polNarrGo" data-v="${esc(n.go.mode + '|' + (n.go.tab || '') + '|' + (n.go.at || ''))}">보기</button>` : ''}</li>`).join('')}</ul></div>` : '';
    const intro = `<p class="muted pol-note pol-rolehint">${esc(rl.name)} 관점 초안은 <b>${esc(rl.order.slice(0, 2).map(id => id === 'mgmt' ? '경영 비교(공시)' : (R.POLICY_BASKET_SECTIONS.find(x => x[0] === id) || [0, id])[1]).join(' → '))}</b> 순으로 앞세웁니다.</p>`;
    return `${intro}${polReportSteps(b, d)}<div class="pol-grid"><div class="pol-col">${draft}${narr}</div><div class="pol-col">${bask}</div></div>`;
  }
  // ---- 화면 합치기 ----
  function vPolicy() {
    const c = polCtx(), p = c.p, keys = c.keys, topic = c.topic, region = c.region;
    if (R.policyModeFit(p.role, p.mode) !== p.mode) p.mode = R.policyModeFit(p.role, p.mode);
    const needLoad = !p.busy && !p.tried.has(polTrySig()) && (!c.bill || c.demo || (keys.dataGo && (!c.law || !c.ord || polStale('pop', polSigPop()) || !p.cache.govall || polStale('benefit:' + polCk(topic), polSigBenefit(topic)) || polStale('rule:' + polCk(topic), polSigRule(topic)) || polStale('expc:' + polCk(topic), polSigRule(topic)) || (topic.id === 'youth' && (polStale('facility', polSigFac) || polStale('cert', polSigCert))) || polFieldStale(topic, p) || (typeof polSigPopx === 'function' && polStale('popx', polSigPopx())))) || (keys.assembly && !p.cache['notice:' + polCk(topic)]) || Date.now() - Math.min(...[c.bill, c.law, c.ord].filter(Boolean).map(x => x.at || 0)) > POL_TTL);
    if (needLoad) setTimeout(() => policyLoad(false), 0);
    polViewSave();
    polSnapTick(c);
    if (p.tab === 'stat' && p.mode === 'library' && typeof polStatEnsure === 'function') setTimeout(() => polStatEnsure(false), 0); // 마지막에 보던 탭이 실태조사 통계면 목록을 이어서 준비
    { const b = policyNavCount(), sig = b ? b.n + b.cls : ''; if (sig !== vPolicy.nav) { vPolicy.nav = sig; setTimeout(() => { if (typeof renderNav === 'function') renderNav(); }, 0); } } // 이 화면을 열면서 메뉴 숫자가 달라졌으면 메뉴만 다시 그린다
    if (((p.mode === 'local' && p.localSub !== 'found') || !R.policyPopGroupIsLegacy(polTopicGroup(topic))) && typeof polPopgEnsure === 'function') setTimeout(() => polPopgEnsure(), 0); // 지역·인구 화면이 열리면 경기도 시·군 자료를 받는다(부천시 기본 보기는 기다리지 않음)
    if (typeof policySyncPull === 'function') setTimeout(() => policySyncPull(), 0); // 다른 PC에서 넣은 키 따라잡기(10분에 한 번)
    const first = p.mode === 'brief' && p.role !== 'public-management' && !c.bill && !c.demo && (p.busy || needLoad); // 처음 여는 주제: 받는 동안 빈 화면 대신 진행 화면
    const body = first ? polLoadingHtml(c) : {brief: typeof polDashMode === 'function' ? polDashMode : () => '', local: polLocalMode, library: polLibraryMode, report: polReportMode}[p.mode]?.(c) || (typeof polDashMode === 'function' ? polDashMode(c) : '');
    const id = p.mode === 'library' ? 'pol-list' : 'pol-' + p.mode;
    return `${pgh('정책 동향', p.mode === 'compare' ? '모든 주제' : esc(topic.label))}${polHeadHtml(c)}<section class="pol-sec" id="${id}" role="tabpanel" aria-labelledby="polmode-${p.mode}">${body}</section>`;
  }
  // ---- 처리기 ----
  const polBasketBadge = () => { const t = root.querySelector('.pol-modes [data-act="polMode"][data-v="report"]'), n = policyState().basket.length; if (t) t.innerHTML = esc(R.policyModeLabel(policyState().role, 'report')) + (n ? `<span class="c">${n}</span>` : ''); const ch = root.getElementById('polBaskChip'); if (ch) { ch.hidden = !n; ch.className = 'btn sm ' + (n ? 'primary' : 'ghost'); ch.innerHTML = `${ic('doc')}근거 ${n}건 · 초안 만들기`; } };
  function polBasketSave() { store.set('policyBasket', policyState().basket); polBasketBadge(); }
  HOME_ACTS.polMode = (el, v) => { const p = policyState(); if (R.policyModeFit(p.role, v) !== v) return; p.mode = v; p.more = 20; polViewSave(); renderMain(); if (v === 'library' && p.tab === 'stat' && typeof polStatEnsure === 'function') polStatEnsure(false); };
  // 관점을 바꾸면 보던 보기는 그대로 두고(그 관점에 없는 보기만 오늘의 동향으로), 지역 칸·자료 종류·거름은 그 관점의 처음 자리로 돌린다.
  HOME_ACTS.polRole = (el, v) => { const p = policyState(); if (!R.policyRoleOk(v) || v === p.role) return; p.role = v; p.mode = R.policyModeFit(v, p.mode); p.localSub = ''; p.tab = R.policyRoleTab(v, polTopicNow().id); p.q = ''; p.mon = ''; p.st = ''; p.more = 20; polViewSave(); renderMain(); if (v === 'public-management' && typeof policyLoad === 'function') policyLoad(false); };
  HOME_ACTS.polCompareOpen = () => {
    const ov = $('#overlay'); if (!ov) return;
    if (typeof closeOverlay === 'function') closeOverlay();
    S.paletteOpen = true;
    ov.innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg u-w-min-820px-96vw u-p-22px-24px u-max-height-90vh u-overflow-auto" data-stop="1" role="dialog" aria-label="전체 주제 비교"><div class="td-ed-h"><h2>전체 주제 비교</h2><button class="btn sm ghost" data-act="closeHelp" aria-label="닫기">${ic('x')}닫기</button></div>${polMatrixCard(polCtx())}</div></div>`;
  };
  HOME_ACTS.polCmpPick = (el, v) => { const p = policyState(); if (!R.policyTopic(v, p.custom)) return; if (typeof closeOverlay === 'function') closeOverlay(); p.mode = 'brief'; HOME_ACTS.polTopic(el, v); };
  HOME_ACTS.polNarrGo = (el, v) => { const p = policyState(), [mode, tab, at] = String(v || '').split('|'); if (!R.policyModeOk(mode)) return; p.mode = R.policyModeFit(p.role, mode); if (mode === 'local' && (at === 'pop' || at === 'found')) p.localSub = at; if (tab && POL_TABS.some(t => t[0] === tab)) { const g = POL_GROUPS.find(x => x[1].includes(tab)); p.tab = tab; if (g) p.gt[g[0]] = tab; p.q = ''; p.mon = ''; p.st = ''; } p.more = 20; renderMain(); if (at) setTimeout(() => polJumpTo('pol-s-' + at), 0); if (mode === 'library' && tab === 'stat' && typeof polStatEnsure === 'function') polStatEnsure(false); };
  HOME_ACTS.polPin = (el) => {
    const p = policyState(), d = el.dataset, k = polBasketKey(d.t, d.d), i = p.basket.findIndex(x => x.t + '|' + x.d === k);
    if (i >= 0) { p.basket = R.policyBasketRemove(p.basket, i); toast('근거에서 뺐습니다.'); }
    else { const r = R.policyBasketAdd(p.basket, {t: d.t, s: d.s, d: d.d, u: d.u, k: d.k, x: d.x}); if (!r.added) { toast(r.why === 'full' ? `근거는 최대 ${R.POLICY_BASKET_MAX}개까지 담을 수 있습니다.` : r.why === 'dup' ? '이미 담은 자료입니다.' : '담을 수 없는 자료입니다.'); return; } p.basket = r.list; toast(p.basket.length === 1 ? '근거에 담았습니다. 위의 [근거 1건 · 초안 만들기]에서 메모를 달고 초안을 만드세요.' : `근거에 담았습니다(${p.basket.length}건).`); }
    polBasketSave();
    const on = i < 0;
    el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); el.setAttribute('aria-label', (on ? '근거에서 빼기: ' : '보고서 근거에 담기: ') + (d.t || ''));
    el.innerHTML = polPinInner(on);
  };
  // 쓰는 중에는 화면을 다시 그리지 않고 초안 미리보기만 고친다(초점·커서 유지).
  function polDraftPaint() { const c = polCtx(), d = polDraftOf(c), pre = root.getElementById('polDraft'), w = root.getElementById('polDraftWarn'); if (pre) pre.textContent = d.text; if (w) w.textContent = [d.n && d.noMemo ? `메모가 없는 근거 ${d.noMemo}건은 제목이 그대로 들어갑니다.` : '', d.noInsight ? "시사점·제안이 비어 있어 '(직접 작성)'으로 남습니다." : ''].filter(Boolean).join(' '); const li = root.querySelectorAll('.pol-wf li'); if (li.length === 4) { li[1].classList.toggle('done', d.n > 0 && d.noMemo === 0); li[2].classList.toggle('done', !d.noInsight); const sub = li[1].querySelector('.muted'); if (sub) sub.textContent = d.n ? (d.noMemo ? `메모 없는 근거 ${d.noMemo}건` : '모두 메모 있음') : '자료를 담은 뒤'; const s2 = li[2].querySelector('.muted'); if (s2) s2.textContent = d.noInsight ? '직접 작성' : '작성함'; } }
  function polMemoInput(t) { const p = policyState(), i = Number(t.dataset.i); if (!Number.isInteger(i) || !p.basket[i]) return; p.basket = R.policyBasketSet(p.basket, i, {m: t.value}); store.set('policyBasket', p.basket); polDraftPaint(); }
  function polInsightInput(t) { const all = {...polInsightAll(), [polCk(polTopicNow())]: String(t.value || '').slice(0, 900)}; store.set('policyInsight', all); polDraftPaint(); }
  function polSecChange(t) { const p = policyState(), i = Number(t.dataset.i); if (!Number.isInteger(i) || !p.basket[i]) return; p.basket = R.policyBasketSet(p.basket, i, {g: t.value}); polBasketSave(); renderMain(); }
  HOME_ACTS.polBasketDel = (el, v) => { const p = policyState(), i = Number(v); if (!Number.isInteger(i)) return; p.basket = R.policyBasketRemove(p.basket, i); polBasketSave(); renderMain(); };
  HOME_ACTS.polBasketClear = () => { const p = policyState(); if (!p.basket.length || !confirm(`담아 둔 근거 ${p.basket.length}개를 모두 비울까요?`)) return; p.basket = []; polBasketSave(); renderMain(); };
  HOME_ACTS.polCopyRefs = () => { const t = R.policyBasketText(policyState().basket, polAt(Date.now())); if (!t) { toast('담아 둔 근거가 없습니다.'); return; } copyText(t); };
  HOME_ACTS.polCopy = () => { const c = polCtx(), d = polDraftOf(c); if (!d.secs.length) { toast('아직 받은 자료가 없어 복사할 초안이 없습니다. 자료를 받거나 근거를 담아 주세요.'); return; } copyText(d.text); if (d.noInsight || (d.n && d.noMemo)) toast(`초안을 복사했습니다. ${d.noInsight ? '시사점·제안이 비어 있습니다. ' : ''}${d.n && d.noMemo ? `메모 없는 근거 ${d.noMemo}건` : ''}`.trim()); };
