// GW 비서 · 홈의 '정책 동향' 카드 (v1.107, 2026-12-10 사용자 요청 '정책 동향을 홈 화면에서 핵심만 인터랙티브하게').
// 정책 동향(왼쪽 메뉴)(policy.js)이 받아 둔 자료(S.policy.cache)를 그대로 쓴다: 같은 주제·같은 6시간 보관·같은 키. 홈에서 새로 만든 자료는 없다.
// 주제 칩을 누르면 그 주제로 바뀌고(정책 동향 화면과 뉴스 카드도 같이), 달별 막대를 누르면 그 달에 발의된 법률안만 아래에 모아 본다.
// 계산은 R.policyHomeSummary(policy-model.mjs). 인증키가 없으면 열린국회 건수(주제별 막대)만 보이고 키를 연결하는 길을 알린다.
// 확인하지 못한 값은 0이 아니라 '받지 못함'으로 보인다. 받은 글자는 신뢰하지 않고 esc() 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const policyHomeTopic = () => polTopicBase();
  const hmpMon = ym => `${+String(ym).slice(4, 6)}월`;
  const hmpDay = d => `${String(d).slice(4, 6)}.${String(d).slice(6, 8)}`;
  function policyHomeHtml() {
    const p = policyState(), keys = polKeys(), topic = polTopicBase(), cache = p.cache['bill:' + polCk(topic)], err = p.err['bill:' + polCk(topic)], t8 = polYmd8(), demo = !!window.BWYFGW_DEMO;
    const pop = polPopOk(p.cache.pop), age = polAge(topic), ch = polPopChangeFor(topic);
    const sum = R.policyHomeSummary(cache, t8, ch);
    const chips = polCompareTopics(p).map(t => `<button class="chip ${p.topic === t.id ? 'on' : ''}" aria-pressed="${p.topic === t.id}" data-act="hmPolTopic" data-v="${esc(t.id)}">${esc(t.label)}</button>`).join('');
    // v1.151 홈에서도 정책 동향의 18개 주제를 모두 고를 수 있게: 칩에 없는 주제는 '다른 주제'를 눌러 대상·분야별로 고른다(예전에는 정책 동향 화면에서 한 번 골라야만 칩에 나타났다).
    const shownIds = new Set(polCompareTopics(p).map(t => t.id));
    const rest = R.POLICY_TOPIC_GROUPS.map(([name, ids]) => [name, ids.filter(id => !shownIds.has(id)).map(id => R.policyTopic(id, null)).filter(Boolean)]).filter(([, ts]) => ts.length);
    const moreOn = !!p.homeMore && rest.length;
    const moreChip = rest.length ? `<button class="chip hmp-morec ${moreOn ? 'on' : ''}" aria-expanded="${!!moreOn}" aria-controls="hmpMore" data-act="hmPolMore">다른 주제 ${moreOn ? '접기' : rest.reduce((n, [, ts]) => n + ts.length, 0) + '개'}</button>` : '';
    const morePanel = moreOn ? `<div class="hmp-more" id="hmpMore" role="group" aria-label="다른 정책 주제">${rest.map(([name, ts]) => `<div class="pol-pg"><span class="pol-pgl">${esc(name)}</span><div class="hmp-chips">${ts.map(t => `<button class="chip" aria-pressed="false" data-act="hmPolTopic" data-v="${esc(t.id)}">${esc(t.label)}</button>`).join('')}</div></div>`).join('')}</div>` : '';
    // v1.151 정책 동향의 대상별 '현장' 탭(청소년은 시설·인증)을 홈에서도 바로 연다(예전에는 홈에 길이 없었다).
    const fieldTab = topic.id === 'youth' ? 'facility' : 'field', fieldF = topic.id === 'youth' ? {label: '시설·인증'} : R.policyFieldFor(topic.id, topic.words);
    const fieldBtn = fieldF && R.policyTabOk(topic, fieldTab) ? `<button class="hm-link" data-act="hmPolOpen" data-v="${fieldTab}">${esc(fieldF.label)} →</button>` : '';
    const src = R.POLICY_FEEDS[p.homeSrc] && R.policyTabOk(topic, p.homeSrc) ? p.homeSrc : 'bill'; // 고른 종류가 이 주제에 없으면 법률안을 보인다(고른 값은 남겨 그 주제로 돌아오면 이어진다)
    const seg = `<div class="wx-seg hmp-src" role="group" aria-label="자료 종류">${[['bill', '법률안'], ['notice', '입법예고'], ['petition', '청원'], ['report', '연구'], ['gov', '정부 발표'], ['benefit', '지원'], ['ythp', '온통청년']].filter(([id]) => R.policyTabOk(topic, id)).map(([id, n]) => `<button class="${src === id ? 'on' : ''}" aria-pressed="${src === id}" data-act="hmPolSrc" data-v="${id}">${n}</button>`).join('')}</div>`;
    const head = `<div class="hm-card-h"><h3 class="hm-card-k">정책 동향 <span class="hm-sub">· ${src === 'bill' ? '제22대 국회 법률안' : src === 'notice' ? '의견을 받고 있는 입법예고(마감 순)' : esc(R.POLICY_FEEDS[src].hint)}</span></h3><span class="hmp-hl">${fieldBtn}<button type="button" class="hm-link" data-act="hmPolRefresh" ${p.busy ? 'disabled' : ''}>새로고침</button></span></div><div class="hmp-chips" role="group" aria-label="정책 주제">${chips}${moreChip}</div>${morePanel}${seg}`;
    const wrap = body => `<section class="hm-card hm-pol" aria-label="정책 동향">${head}${body}</section>`;
    if (src !== 'bill') return wrap(homeFeedHtml(src, topic, p, keys, t8, demo));
    if (!sum) {
      if (err) return wrap(`<div class="hm-empty">${esc(err)} <button class="hm-link" data-act="hmPolRefresh">다시 받기</button></div>`);
      return wrap(`<div class="hmp-skel" aria-busy="true"><i></i><i></i><i></i></div>`);
    }
    const sel = p.homeSel && sum.series.some(x => x.ym === p.homeSel) ? p.homeSel : '';
    const rise = sum.rise && sum.rise.rising ? '<span class="hmp-up">늘어남</span>' : '';
    const kpi = (k, v, s, cls = '') => `<div class="hmp-kpi ${cls}"><span class="hmp-k">${esc(k)}</span><b class="hmp-v">${esc(v)}</b><span class="hmp-s">${s}</span></div>`;
    const k1 = kpi('발의 법률안', polNum(sum.total) + '건', sum.full ? `최근 3개월 ${esc(polNum(sum.recent3))}건 ${rise}` : R.policyBillNear(topic, cache) ? '낱말이 이어진 이름만 센 건수' : '이름 기준 · 키 없이 받은 건수');
    const k2 = sum.full && sum.rise && sum.rise.enough ? kpi('월평균 발의', sum.rise.recentAvg.toFixed(1) + '건', esc(`최근 3개월 · 앞선 9개월 ${sum.rise.baseAvg.toFixed(1)}건`)) : kpi('월평균 발의', '–', sum.full ? '비교할 달이 부족합니다' : '열린국회 키를 연결하면 보입니다');
    const pc = sum.pop;
    const k3 = pc ? kpi(`부천시 ${age[1]}`, polNum(pc.b) + '명', esc(`${pc.diff >= 0 ? '+' : ''}${polNum(pc.diff)}명${pc.pct !== null ? ` (${pc.pct >= 0 ? '+' : ''}${pc.pct.toFixed(1)}%)` : ''} · ${polYmText(pc.from)} 대비`), pc.diff < 0 ? 'down' : '') : kpi('부천시 인구', '–', !keys.dataGo && !demo ? '공공데이터를 연결하면 보입니다' : p.err.pop ? '조회 못 함' : '받는 중');
    // 차트: 키가 있으면 달별 막대(누르면 그 달 보기), 없으면 주제별 건수 막대(누르면 그 주제로)
    let chart;
    if (sum.full) {
      const bars = sum.series.map(x => { const h = Math.max(4, Math.round(x.n / sum.max * 100)), part = x.ym === sum.ym, on = sel === x.ym; return `<button type="button" class="hmp-b ${on ? 'on' : ''} ${part ? 'part' : ''}" style="--h:${h}%" aria-pressed="${on}" data-act="hmPolBar" data-v="${esc(x.ym)}" title="${esc(polYmText(x.ym))} ${x.n}건${part ? ' (이번 달, 집계 중)' : ''}" aria-label="${esc(`${polYmText(x.ym)} ${x.n}건${part ? ' 집계 중' : ''}, 누르면 그 달 법률안 보기`)}"><span class="hmp-track"><i><em>${x.n}</em></i></span><span class="hmp-m">${esc(hmpMon(x.ym))}</span></button>`; }).join('');
      chart = `<div class="hmp-chart" role="group" aria-label="달별 법률안 발의 건수">${bars}</div>`;
    } else {
      const rows = polCompareTopics(p).map(t => [t, p.cache['bill:' + polCk(t)]]), max = Math.max(1, ...rows.map(([, c]) => (c && c.total) || 0));
      chart = `<div class="hmp-tot" role="group" aria-label="주제별 법률안 수">${rows.map(([t, c]) => `<button type="button" class="hmp-t ${p.topic === t.id ? 'on' : ''}" data-act="hmPolTopic" data-v="${esc(t.id)}" aria-label="${esc(t.label + ' ' + (c ? polNum(c.total) + '건' : '조회 못 함'))}"><span>${esc(t.label)}</span><i style="--w:${c ? Math.max(2, Math.round(c.total / max * 100)) : 2}%"></i><b>${c ? polNum(c.total) : '–'}</b></button>`).join('')}</div><p class="hmp-cta">열린국회 키를 연결하면 달별 추이와 늘어난 주제를 볼 수 있습니다. <button class="hm-link" data-act="polConnOpen" data-v="assembly">열린국회 연결</button></p>`;
    }
    // 목록: 달을 골랐으면 그 달 법률안, 아니면 최근 발의 3건
    const rowsAll = cache.rows.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const list = sel ? rowsAll.filter(r => String(r.date || '').startsWith(sel)) : rowsAll;
    const shown = list.slice(0, sel ? 5 : 3);
    const listH = sel ? `<div class="hmp-lh"><b>${esc(polYmText(sel))} 발의 법률안 ${esc(polNum(list.length))}건</b><button class="hm-link" data-act="hmPolBar" data-v="${esc(sel)}">선택 해제</button></div>` : `<div class="hmp-lh"><b>최근 발의</b></div>`;
    const li = shown.length ? `<ul class="hmp-list">${shown.map(r => { const href = R.policyBillUrl(r.id); return `<li><a class="hmp-row" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><span class="hmp-d">${esc(hmpDay(r.date))}</span><span class="hmp-t2">${esc(r.name)}</span><span class="hmp-c">${esc(r.committee || '소관위 미정')}</span></a></li>`; }).join('')}</ul>` : `<div class="hm-empty">${sel ? '그 달에 발의된 법률안이 없습니다.' : '받은 법률안이 없습니다.'}</div>`;
    const fail = err ? `<p class="wx-note" role="status">${esc(err)} (보이는 숫자는 ${esc(polAt(cache.at))} 자료)</p>` : '';
    const foot = `<div class="nw-foot muted"><span>${esc(polAt(cache.at))} 기준 · 열린국회정보${pop ? '·행정안전부' : ''}${p.busy ? ' · 받는 중' : ''}</span></div>`;
    return wrap(`<div class="hmp-kpis">${k1}${k2}${k3}</div>${chart}${listH}${li}${fail}${foot}`);
  }
  // 입법예고·청원·연구·정부 발표: 위쪽 5건. 입법예고는 국회·부처를 합쳐(정책 동향 첫 화면과 같은 기준) 마감 임박 순에 D-일수, 3일 이내는 붉게. 목록 줄은 정책 동향 화면과 같은 polFeedLi.
  function homeFeedHtml(src, topic, p, keys, t8, demo) {
    const f = R.POLICY_FEEDS[src], own = polFeedCache(src, topic), mc = src === 'notice' ? polFeedCache('mnotice', topic) : null, c = own || mc, err = own || !mc ? polFeedErr(src, topic) : '';
    const nt = src === 'notice' ? R.policyNotices(own && own.rows, mc && mc.rows, t8) : null;
    const need = f.key === 'asm' ? !keys.assembly : f.key === 'youth' ? !keys.youth : !keys.dataGo, want = f.key === 'asm' ? 'assembly' : f.key === 'youth' ? 'youth' : 'dataGo';
    const cta = need && !demo ? `<div class="hmp-cta">${f.key === 'asm' ? '열린국회 키를 연결하면' : f.key === 'youth' ? '온통청년 인증키를 연결하면' : '공공데이터 키를 연결하면'} ${esc(f.label)}을(를) 볼 수 있습니다. <button class="hm-link" data-act="polConnOpen" data-v="${want}">데이터 연결하기</button></div>` : '';
    if (cta && !mc && !(src === 'gov' && (own || polExtHas('press')))) return cta; // 열린국회 키가 없어도 부처 입법예고를, 공공데이터 키가 없어도 부처 보도자료를 받았으면 보인다
    if (!c) return err ? `<div class="hm-empty">${esc(err)} <button class="hm-link" data-act="hmPolRefresh">다시 받기</button></div>` : `<div class="hmp-skel" aria-busy="true"><i></i><i></i><i></i></div>`;
    const rows = nt ? nt.rows.map(r => ({...r, sub: r.kind.slice(0, 2) + ' · ' + r.sub})) : R.policyFeedSort(src, c.rows, t8);
    const sum = nt ? `<div class="hmp-lh"><b>의견 받는 ${esc(nt.name)} ${esc(polNum(rows.length))}건${nt.split ? ` (${esc(nt.split)})` : ''}${nt.soon.length ? ` · 7일 안 마감 ${esc(polNum(nt.soon.length))}건` : ''}</b></div>` : `<div class="hmp-lh"><b>${esc(f.label)} ${esc(polNum(rows.length))}건</b></div>`;
    const li = rows.length ? `<ul class="hmp-list hmp-feed">${rows.slice(0, 5).map(r => polFeedLi(r, src, t8, 'hmp-row')).join('')}</ul>` : `<div class="hm-empty">${nt ? `지금 의견을 받는 ${esc(nt.name)}가 없습니다.` : '해당하는 자료가 없습니다.'}</div>`;
    const fail = err ? `<p class="wx-note" role="status">${esc(err)} (보이는 목록은 ${esc(polAt(c.at))} 자료)</p>` : '';
    // 국회·부처 가운데 한쪽만 받지 못했으면 그 사실을 알린다. 확장이 예전 판인 것은 고장이 아니라 여기서 말하지 않는다.
    const lack = !nt ? '' : [['notice', own], ['mnotice', mc]].filter(([k, x]) => k !== 'notice' || !(x || cta)).map(([k, x]) => [R.POLICY_FEEDS[k].label, polFeedErr(k, topic), x]).filter(([, e]) => e && !/예전 판/.test(e)).map(([n, e, x]) => `<p class="wx-note" role="status">${esc(n)}는 ${x ? '새로 받지 못해 ' + esc(polAt(x.at)) + ' 자료를 보여 드립니다' : '받지 못해 세지 않았습니다'}. 까닭: ${esc(e)} <button class="hm-link" data-act="hmPolRefresh">다시 받기</button></p>`).join('');
    return `${sum}${li}${lack}${fail}${cta}<div class="nw-foot muted"><span>${esc(polAt(own && mc ? Math.min(own.at, mc.at) : c.at))} 기준 · ${nt ? [own && '열린국회정보', mc && '국민참여입법센터'].filter(Boolean).join('·') : f.key === 'asm' ? '열린국회정보' : f.key === 'youth' ? '온통청년' : src === 'benefit' ? '정부24·복지로' : '정책브리핑'}${p.busy ? ' · 받는 중' : ''}</span></div>`;
  }
  // 홈이 그려진 뒤 부른다: 다른 PC에서 넣은 키를 먼저 따라잡고, 이 주제의 자료가 없거나 오래됐을 때만 받는다(같은 조건에서는 한 번만).
  async function policyHomeKick() {
    try { if (typeof policySyncPull === 'function') await policySyncPull(); } catch { /* 동기화 실패는 받기를 막지 않는다 */ }
    const p = policyState(), keys = polKeys(), topic = polTopicBase(), c = p.cache['bill:' + polCk(topic)];
    if (p.busy || (!window.BWYFGW_DEMO && p.tried.has(polTrySig()))) return;
    const stale = !c || (keys.dataGo && (!polPopOk(p.cache.pop) || !p.cache.govall || !p.cache['benefit:' + polCk(topic)])) || (keys.assembly && !p.cache['notice:' + polCk(topic)]) || polSrcStale(topic) || Date.now() - (c.at || 0) > POL_TTL;
    if (window.BWYFGW_DEMO ? !c : stale) policyLoad(false);
    // v1.151 경기도 시·군 인구 자료(popg)는 지역 탭을 열어야만 받았다. 홈 인구 카드가 그 자료를 쓰는 주제(여성·아동·노인 등)면 홈에서도 받는다.
    if (!window.BWYFGW_DEMO && keys.dataGo && !R.policyPopGroupIsLegacy(polTopicGroup(topic)) && typeof polPopgEnsure === 'function') polPopgEnsure();
  }
  const hmpRepaint = () => { if (S.view === 'home' && typeof homeInfoRefresh === 'function') homeInfoRefresh(); };
  HOME_ACTS.hmPolTopic = (el, v) => {
    const p = policyState();
    if (v === 'custom' ? !p.custom : !R.policyTopic(v, p.custom)) return;
    p.topic = v; p.homeMore = false; p.popRangeDraft = null; p.tab = R.policyTabFit(policyHomeTopic(), p.tab); p.popAge = ''; p.more = 20; p.homeSel = ''; p.customOpen = false; p.q = ''; p.gs = ''; p.ga = ''; p.mon = ''; p.st = '';
    if (typeof polViewSave === 'function') polViewSave();
    hmpRepaint(); policyHomeKick(); if (typeof outlookNewsKick === 'function') outlookNewsKick();
  };
  HOME_ACTS.hmPolMore = () => { const p = policyState(); p.homeMore = !p.homeMore; hmpRepaint(); };
  HOME_ACTS.hmPolBar = (el, v) => { const p = policyState(); p.homeSel = p.homeSel === v ? '' : v; hmpRepaint(); };
  HOME_ACTS.hmPolRefresh = () => { policyLoad(true); };
  HOME_ACTS.hmPolSrc = (el, v) => { const p = policyState(); if ((v !== 'bill' && !R.POLICY_FEEDS[v]) || !R.policyTabOk(policyHomeTopic(), v)) return; p.homeSrc = v; hmpRepaint(); policyHomeKick(); };
  HOME_ACTS.hmPolOpen = (el, v) => { const p = policyState(); if (R.POLICY_FEEDS[v]) { p.tab = R.policyTabFit(policyHomeTopic(), v); p.more = 20; } else if (v === 'bill' || !v) { p.tab = 'bill'; p.more = 20; } else if ((v === 'field' || v === 'facility') && R.policyTabOk(policyHomeTopic(), v)) { p.tab = v; p.more = 20; const g = typeof POL_GROUPS !== 'undefined' ? POL_GROUPS.find(x => x[1].includes(v)) : null; if (g && p.gt) p.gt[g[0]] = v; } p.q = ''; p.mon = ''; p.st = ''; p.mode = 'library'; go('policy'); };
