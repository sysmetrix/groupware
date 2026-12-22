// GW 비서 · 정책 동향의 '분석 모음' 보기 (v1.208, 2026-12-22 사용자 요청 '이전에 있던 카테고리와 자료를 버리기 아깝다, 따로 정리해 활용도를 높여라')
// 첫 화면을 간추리며 뺀 분석(달별 흐름 표, 주별 정부 발표, 처리 단계와 소관 위원회, 마감 분포)과 주제 비교를 '답하려는 질문'별 칸으로 모은다. 첫 화면에는 되돌리지 않는다.
// 모든 분석은 문장 하나와 표 하나를 함께 가진다. [담기]는 그 문장을 메모로 넣어 보고서 근거에 담고, [표 복사]는 한글·엑셀에 붙일 표를 복사한다.
// '쓰임별 찾기'는 흩어진 자료 종류를 보고서에서 쓰는 자리로 묶고, '지난 자료'는 마감이 지났거나 30일이 지나 목록에서 사라진 자료를 이 PC에 남겨 다시 찾게 한다.
// 계산은 R.policyInsights·R.policyUses·R.policyPast*(policy-model.mjs). 받은 글자는 esc() 한다. 받지 못한 자료는 0건이라고 하지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_AN = [['flow', '흐름', '이 주제가 늘고 있는지'], ['stage', '처리 단계', '법률안이 어디까지 갔는지'], ['due', '마감', '의견을 언제까지 낼 수 있는지'], ['cmp', '주제 비교', '어떤 주제가 움직이는지'], ['use', '쓰임별 찾기', '보고서의 어느 자리에 쓸 자료인지'], ['past', '지난 자료', '마감됐거나 목록에서 내려간 자료']];
  const polAnTabs = c => POL_AN.filter(([id]) => id !== 'cmp' || c.p.role !== 'public-management'); // 공공·경영은 주제가 하나로 정해져 견줄 것이 없다
  const polAnNow = c => (polAnTabs(c).some(x => x[0] === c.p.an) ? c.p.an : 'flow');
  function polAnData(c) {
    const p = c.p, full = c.bill && c.bill.full;
    const m = polAnNow(c) === 'cmp' ? R.policyTopicMatrix(polCompareTopics(p).map(t => ({id: t.id, label: t.label, bills: p.cache['bill:' + polCk(t)] || null, notices: null})), c.ym, c.t8, null) : null;
    return R.policyInsights({label: c.topic.label, t8: c.t8, trend: c.trend, bills: full ? c.bill.rows : null, capped: !!(c.bill && c.bill.capped), gov: c.rows('gov'), govCapped: ((p.cache.govall || {}).rows || []).length >= 900, notices: c.rows('notice'), mnotices: c.rows('mnotice'), matrix: m});
  }
  // 분석 카드의 아래쪽: 문장(그대로 보고서에 들어갈 말)과 [담기]·[표 복사]
  const polAnFoot = (c, x) => { const on = polPinned(x.title, c.t8); return `<p class="pol-an-say">${esc(x.say)}</p><div class="acts"><button type="button" class="pol-pin ${on ? 'on' : ''}" aria-pressed="${on}" data-act="polPin" data-k="분석" data-s="${esc(x.src)}" data-t="${esc(x.title)}" data-d="${esc(c.t8)}" data-u="" data-x="" data-m="${esc(x.say)}" title="위 문장을 메모로 넣어 보고서 근거에 담습니다" aria-label="${esc((on ? '근거에서 빼기: ' : '보고서 근거에 담기: ') + x.title)}">${polPinInner(on)}</button><button type="button" class="btn sm ghost" data-act="polAnCopy" data-v="${esc(x.id)}" aria-label="${esc('표 복사: ' + x.title)}">표 복사</button></div><p class="muted pol-why">읽는 법 · ${esc(x.how)}</p>`; };
  const polAnTable = x => `<div class="pol-tbl-w"><table class="pol-tbl"><thead><tr>${x.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${x.rows.map(r => `<tr>${r.map((v, i) => (i ? `<td>${esc(v)}</td>` : `<th scope="row">${esc(v)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  const polAnBars = x => { const max = Math.max(1, ...x.rows.map(r => r[1])); return `<ul class="pol-cm">${x.rows.map(r => `<li><span class="pol-cm-n" title="${esc(r[0])}">${esc(r[0])}</span><i style="--w:${esc(r[1] ? Math.max(2, Math.round(r[1] / max * 100)) : 0)}%"></i><b>${esc(polNum(r[1]))}건</b>${r.length > 2 ? `<span class="muted">${esc(r[2])}</span>` : ''}</li>`).join('')}</ul>`; };
  const polAnCard = (c, x, note, body) => (x ? `<div class="card2"><div class="ct"><h3 class="u-m-0">${esc(x.name)}</h3><span class="muted">${esc(note)}</span></div>${body}${polAnFoot(c, x)}</div>` : '');
  // 없는 까닭을 말한다(키 없음·받는 중·못 받음). 0건이라고 하지 않는다.
  function polAnWait(c, what, id, asm) {
    const p = c.p, err = p.err[polFailKey(id, c)], need = asm && !c.keys.assembly && !c.demo;
    return `<div class="card2"><p class="muted pol-note">${esc(need ? `열린국회정보 키를 연결하면 ${what}도 볼 수 있습니다.` : p.busy ? `${what}에 쓸 자료를 받는 중입니다.` : `${what}에 쓸 자료를 받지 못했습니다.${err ? ' 까닭: ' + err : ''}`)}</p>${need ? '<button type="button" class="btn sm" data-act="polConnOpen" data-v="assembly">열린국회 연결</button>' : p.busy ? '' : '<button type="button" class="btn sm" data-act="polRefresh">다시 받기</button>'}</div>`;
  }
  const polAnGrid = l => { const b = l.filter(Boolean); return b.length > 1 ? `<div class="pol-grid2">${b.join('')}</div>` : b.join(''); };
  const polAnRow = (when, hot, kind, x, sub, pin) => `<li class="pol-li">${x.url ? `<a class="pol-row" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">` : '<div class="pol-row">'}<span class="pol-d">${hot ? `<b class="hot">${esc(when)}</b>` : esc(when)}</span><span class="pol-t"><span class="bdg info">${esc(kind)}</span> ${esc(x.name)}</span>${sub ? `<span class="pol-sub">${esc(sub)}</span>` : ''}${x.url ? ic('ext') + '</a>' : '</div>'}${polPin(kind, POL_SRC[pin] || '', x.name, x.date, x.url)}</li>`;
  const polPastAll = c => R.policyPastRows(c.p.past, {topic: polCk(c.topic), t8: c.t8, gov: ((c.p.cache.govall || {}).rows || null), bills: c.bill && c.bill.full ? c.bill.rows : null});
  const polPastHit = (c, all) => { const q = polQNorm(c.p.pastQ || ''); return all.filter(r => !q || polQNorm([r.name, r.sub, r.kind, r.now].join(' ')).includes(q)); };
  const POL_AN_VIEW = {
    flow(c, d) {
      const month = d.month ? polAnCard(c, d.month, '의원 발의 · 막대를 누르면 그 달 법률안', polTrendChart(c.topic, c.bill, {bare: true})) : polAnWait(c, '달별 발의 흐름', 'bill', true);
      const kp = c.p.role === 'field' ? polKpisOf(c).filter(k => k.id !== 'bill' || (c.bill && c.bill.full)) : []; // 정책·기획은 첫 화면에 같은 카드가 있다
      return `${kp.length ? `<div class="pol-kpis">${kp.map(polKpiHtml).join('')}</div>` : ''}${polAnGrid([month, d.gov ? polAnCard(c, d.gov, '정책브리핑 · 최근 4주', polAnBars(d.gov)) : polAnWait(c, '정부 발표 추이', 'gov')])}`;
    },
    stage(c, d) {
      if (!d.status) return c.bill && c.bill.full ? '<div class="card2"><p class="muted pol-note">제22대 국회에서 의원이 낸 이 주제의 법률안이 없습니다.</p></div>' : polAnWait(c, '법률안 처리 단계', 'bill', true);
      const done = d.passed.slice(0, 10).map(r => polAnRow(R.policyDateText(r.date), false, '법률안', {...r, url: R.policyBillUrl(r.id)}, [R.policyCommittee(r.committee), r.result].filter(Boolean).join(' · '), 'bill')).join('');
      const legs = `<div class="acts">${d.status.rows.map(r => `<button type="button" class="btn sm ghost" data-act="polSt" data-v="${esc(r[0])}">${esc(r[0])} 목록</button>`).join('')}</div>`;
      return `${polAnGrid([polAnCard(c, d.status, '제22대 국회 · 의원 발의', polAnBars(d.status) + legs), polAnCard(c, d.committee, '많은 순 최대 10곳', polAnBars(d.committee))])}<div class="card2"><div class="ct"><h3 class="u-m-0">가결된 법률안</h3><span class="muted">${esc(polNum(d.passed.length))}건${d.passed.length > 10 ? ' 중 최근 발의 10건' : ''} · 날짜는 발의일</span></div>${done ? `<ul class="pol-list">${done}</ul>` : `<p class="muted pol-note">의원이 낸 이 주제의 법률안 가운데 가결된 것이 아직 없습니다.${d.status.rows.some(r => r[0] === '대안반영폐기') ? ' 위원회 대안에 담겨 처리된 것은 위의 ‘대안반영폐기’에서 볼 수 있습니다.' : ''}</p>`}</div>`;
    },
    due(c, d) {
      if (!d.due) return polAnWait(c, '입법예고 마감', 'notice');
      const lack = [c.rows('notice') ? '' : '국회 입법예고', c.rows('mnotice') ? '' : '부처 입법예고'].filter(Boolean);
      const list = d.dueRows.map(g => `<h4 class="pol-an-h">${esc(g.label)} <span class="muted">${esc(polNum(g.rows.length))}건</span></h4><ul class="pol-list">${g.rows.map(r => polAnRow(R.policyDdayText(R.policyDday(r.due, c.t8)), g.hot, r.kind, r, r.sub, r.k)).join('')}</ul>`).join('');
      return `${polAnCard(c, d.due, '남은 날 기준', polAnTable(d.due))}${lack.length ? `<p class="muted pol-note">${esc(lack.join('·'))}는 받지 못해 세지 않았습니다.</p>` : ''}${list ? `<div class="card2"><div class="ct"><h3 class="u-m-0">마감이 가까운 순서</h3><span class="muted">의견을 받고 있는 예고 모두</span></div>${list}</div>` : ''}`;
    },
    cmp: (c, d) => `${polMatrixCard(c)}${d.compare ? `<div class="card2"><div class="ct"><h3 class="u-m-0">${esc(d.compare.name)}</h3><span class="muted">보고서에 쓸 문장</span></div>${polAnFoot(c, d.compare)}</div>` : ''}`,
    use(c) {
      const n = Object.fromEntries(R.policyBoard(polBoardInput(c)).flatMap(g => g.rows).map(r => [r.id, r.n])), nm = Object.fromEntries(POL_TABS), f = R.policyFieldFor(c.topic.id, c.topic.words);
      if (f) nm.field = f.label;
      n.grant = (c.rows('grant') || []).filter(r => r.tag).length || null; // 공모는 자료 찾기 탭과 같이 주제 낱말이 든 것만 센다(없으면 숫자를 두지 않는다)
      return `<div class="pol-an-u">${R.policyUses(c.topic.id).map(u => `<section class="card2"><h3 class="u-m-0">${esc(u.q)}</h3><p class="muted pol-note">${esc(u.how)} 초안의 ‘${esc(u.sec)}’에 들어갑니다.</p><div class="acts">${u.tabs.map(t => `<button type="button" class="btn sm" data-act="${t === 'ordin' ? 'polOrdinCity' : 'polNarrGo'}" data-v="library|${esc(t)}|">${esc(nm[t] || t)}${Number.isFinite(n[t]) ? ` <b>${esc(polNum(n[t]))}</b>` : ''}</button>`).join('')}${u.pop && c.p.role !== 'public-management' ? '<button type="button" class="btn sm" data-act="polNarrGo" data-v="local||pop">지역 인구</button>' : ''}</div></section>`).join('')}</div>`;
    },
    past(c) {
      const p = c.p, all = polPastAll(c), rows = polPastHit(c, all), more = p.more || 20;
      const li = rows.slice(0, more).map(r => polAnRow((r.k === 'gov' ? '' : '~') + R.policyDateText(r.date), false, r.kind, r, [r.sub, r.now && '지금 ' + r.now].filter(Boolean).join(' · '), r.k)).join('');
      const note = `이 PC에서 본 입법예고·주제 관련 공모·정부 발표를 최대 ${R.POLICY_PAST_MAX}건까지 남깁니다. 마감이 지났거나 발표한 지 30일이 지나면 여기에 나타납니다. 국회 예고는 그 법률안의 지금 처리 결과를 함께 보입니다.`;
      return `<div class="card2"><div class="ct"><h3 class="u-m-0">지난 자료</h3><span class="muted">‘${esc(c.topic.label)}’ ${esc(polNum(all.length))}건</span></div><p class="muted pol-note">${esc(note)}</p>${all.length ? `<div class="pol-filter"><input id="polPastQ" class="inp" type="search" maxlength="30" autocomplete="off" placeholder="이름·기관·처리 결과로 찾기" value="${esc(p.pastQ || '')}" aria-label="지난 자료에서 찾기"><button type="button" class="btn sm" data-act="polPastFind">찾기</button></div>` : ''}${li ? `<ul class="pol-list">${li}</ul>${rows.length > more ? `<div class="acts"><button type="button" class="btn sm ghost" data-act="polMore">더 보기 (${esc(polNum(rows.length - more))}건 남음)</button></div>` : ''}<div class="acts"><button type="button" class="btn sm ghost" data-act="polAnCopy" data-v="past">표 복사</button></div>` : `<p class="muted pol-note">${all.length ? '찾는 낱말이 든 자료가 없습니다.' : '아직 지난 자료가 없습니다. 지금 보고 있는 자료의 마감이 지나면 이곳에 쌓입니다.'}</p>`}</div>`;
    },
  };
  function polInsightMode(c) {
    const now = polAnNow(c), tabs = polAnTabs(c);
    return `<div class="seg pol-subtabs" role="tablist" aria-label="분석 종류">${tabs.map(([id, n, why]) => `<button type="button" role="tab" aria-selected="${now === id}" class="${now === id ? 'on' : ''}" data-act="polAnTab" data-v="${id}" id="polan-${id}" aria-controls="polAnBody" title="${esc(why)}">${esc(n)}</button>`).join('')}</div><div class="pol-an" id="polAnBody" role="tabpanel" aria-labelledby="polan-${now}">${POL_AN_VIEW[now](c, polAnData(c))}</div>`;
  }
  // 화면을 그릴 때마다 부르지만, 받은 자료(받은 시각)나 날짜가 바뀌었을 때만 더한다. 저장 공간이 모자라면 이 화면에서만 쓴다.
  function polPastTick(c) {
    const p = c.p, k = polCk(c.topic), sig = [k, c.t8, ...['notice:' + k, 'mnotice:' + k, 'grantall', 'govall'].map(n => (p.cache[n] || {}).at || 0)].join('|');
    if (p.pastSig === sig) return;
    p.pastSig = sig;
    // 다른 탭이 더한 것을 지우지 않게 저장된 것에 이어 붙인다.
    const prev = (!p.pastBad && store.get('policyPast', null)) || p.past, next = R.policyPastMerge(prev, k, {notice: c.rows('notice'), mnotice: c.rows('mnotice'), grant: (c.rows('grant') || []).filter(r => r.tag), gov: c.rows('gov')}, c.t8);
    p.past = next;
    if (next !== prev) p.pastBad = !store.set('policyPast', next); // 저장하지 못한 동안에는 화면이 가진 것에 이어 붙인다
  }
  HOME_ACTS.polAnTab = (el, v) => { const p = policyState(); if (!POL_AN.some(x => x[0] === v)) return; p.an = v; p.mode = 'insight'; p.more = 20; polViewSave(); renderMain(); };
  HOME_ACTS.polPastFind = () => { const p = policyState(); p.pastQ = ($('#polPastQ') || {}).value || ''; p.more = 20; renderMain(); };
  HOME_ACTS.polAnCopy = (el, v) => {
    const c = polCtx(), x = v === 'past' ? R.policyPastTable(polPastHit(c, polPastAll(c))) : polAnData(c)[v]; // 지난 자료는 찾은 것만 복사한다
    if (x && x.rows) copyText(R.policyTsv(x)); else toast('복사할 표가 없습니다.');
  };
