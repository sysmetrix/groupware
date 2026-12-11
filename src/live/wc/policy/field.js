// GW 비서 · 정책 동향의 현장 탭: 청소년이 아닌 대상·분야의 시설·기관 (v1.144, 2026-12-11 사용자 요청 '대상·분야에 따라 하위 탭을 실제 구현 가능한 수준으로')
// 설계: D:\Coding\Aside\2026-12-11_정책동향_대상별탭_설계\설계.md. 순수 계산(탭 구성·응답 해석·지역 거르기)은 policy-model.mjs(policyTabsFor·policyFieldFor·policyFieldParse·policyFieldView).
// 여기는 받기와 그리기만 한다. 활용신청이 된 공공데이터는 표로, 안 된 것은 신청 방법을, 공식 누리집은 확인된 주소만 바로가기로 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_FIELD_SIG = 'fd1';
  // 경기도 자료만 받아 보관한다(저장 공간). 시도 조건이 있는 자료(std)는 서버가 거르고, 없는 자료(hp)는 전국을 받아 주소로 거른다.
  // 시도 조건을 줬는데 한 건도 없으면 이름이 다른 것일 수 있어 조건 없이 한 번 더 받아 본다.
  async function polFieldLoad(srcId, key) {
    const src = R.POLICY_LIVE[srcId];
    if (!src) return {ok: false, msg: '알 수 없는 자료입니다.'};
    const one = (pg, extra) => polFetch(src.api + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 1000, type: 'json', ...extra}), 'json', 25000);
    const pull = async extra => {
      const a = await one(1, extra);
      if (a.error) return {ok: false, msg: polKeyMsg(a.error)};
      const p1 = R.policyFieldParse(a.body, srcId);
      if (!p1.ok) return p1;
      const rows = p1.rows.slice(), last = Math.min(src.style === 'hp' ? 8 : 4, Math.ceil(p1.total / 1000));
      for (let pg = 2; pg <= last; pg++) { const b = await one(pg, extra); if (b.error) return {ok: false, msg: polKeyMsg(b.error)}; const q = R.policyFieldParse(b.body, srcId); if (!q.ok) return q; rows.push(...q.rows); }
      return {ok: true, total: p1.total, rows, cut: p1.total > last * 1000};
    };
    let r = await pull(src.style === 'std' ? {CTPV_NM: '경기도'} : {});
    if (r.ok && src.style === 'std' && !r.rows.length) r = await pull({});
    if (!r.ok) return r;
    return {ok: true, total: r.total, cut: r.cut, rows: r.rows.filter(x => /^경기/.test(x.ctpv || x.addr)), notes: r.cut ? ['자료가 많아 앞부분만 받았습니다.'] : []};
  }
  const polFieldKey = id => 'field:' + id;
  // 이 주제의 현장 공공데이터 가운데 아직 안 받았거나 오래된 것이 있나(활용신청 전이라 오류가 있으면 자동으로 다시 묻지 않는다: [다시 받기]로만)
  const polFieldStale = (topic, p) => { const f = R.policyFieldFor(topic.id, topic.words); return !!(f && f.live.some(id => !p.err[polFieldKey(id)] && polStale(polFieldKey(id), POL_FIELD_SIG + '|' + id))); };
  const polFieldRegionLabel = p => (p.region === 'gyeonggi' ? '경기도 전체' : '부천시');
  // 한 자료(지역아동센터 등)의 표. 상태에 따라 연결 안내·신청 안내·받는 중·표를 보인다.
  function polFieldSection(id) {
    const p = policyState(), keys = polKeys(), src = R.POLICY_LIVE[id], key = polFieldKey(id), c = p.cache[key], err = p.err[key], demo = !!window.BWYFGW_DEMO;
    const head = `<div class="pol-sec-h"><b>${esc(src.name)}</b><span class="muted">${esc(src.org)} · 공공데이터포털</span></div>`;
    const note = html => `<div class="empty pol-empty">${html}</div>`;
    if (!keys.dataGo && !demo) return head + note('<b>공공데이터 연결이 필요합니다</b>키를 연결하면 부천시 자료를 표로 볼 수 있습니다.<div class="acts" style="justify-content:center"><button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button></div>');
    if (err) {
      const apply = /활용신청/.test(err);
      return head + note(`<b>${apply ? '활용신청이 필요합니다' : '조회 못 함'}</b>${esc(err)}<div class="acts" style="justify-content:center">${apply ? `<a class="btn sm primary" href="${esc(src.page)}" target="_blank" rel="noopener noreferrer">활용신청 열기${ic('ext')}</a>` : ''}<button class="btn sm" data-act="polRefresh">다시 받기</button></div>${apply ? '<p class="muted pol-note">공공데이터포털에서 [활용신청]을 누르면 자동 승인되고, 같은 인증키로 바로 읽어 옵니다.</p>' : ''}`);
    }
    if (!c) return head + (p.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(3)}</div>` : note(`<b>아직 받지 않았습니다</b><div class="acts" style="justify-content:center"><button class="btn sm" data-act="polRefresh">받기</button></div>`));
    const all = R.policyFieldView(c.rows, p.region), rows = polFilterRows(all, 'field');
    if (all.length && !rows.length) return head + polNoMatch();
    if (!rows.length) return head + note(`<b>${esc(polFieldRegionLabel(p))}에는 자료가 없습니다</b>${src.cover ? esc(src.cover) + ' ' : ''}${p.region === 'bucheon' ? '경기도 전체로 바꿔 보세요.' : ''}`);
    const wide = p.region === 'gyeonggi', shown = rows.slice(0, p.more);
    const li = shown.map(r => {
      const sub = [r.note, r.cap !== null && r.cap !== undefined ? `정원 ${polNum(r.cap)}명${r.now !== null && r.now !== undefined ? ` · 현원 ${polNum(r.now)}명` : ''}` : '', r.staff !== null && r.staff !== undefined ? `종사자 ${polNum(r.staff)}명` : '', wide ? r.sgg : '', r.addr, R.policyTelText(r.tel)].filter(Boolean).join(' · ');
      const map = R.policyMapUrl(r.name, r.lat, r.lon, r.addr);
      return `<li class="pol-li"><div class="pol-row pol-frow"><span class="pol-d">${esc(r.type || src.unit)}</span><span class="pol-t">${esc(r.name)}</span><span class="pol-sub">${esc(sub)}</span>${map ? `<span class="pol-fa"><a class="btn sm ghost" href="${esc(map)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.name + ' 지도(새 창)')}">지도${ic('ext')}</a></span>` : ''}</div></li>`;
    }).join('');
    const warn = (c.notes || []).map(n => `<span class="pol-warn">${esc(n)}</span> `).join('');
    return `${head}<p class="muted pol-note">${esc(polFieldRegionLabel(p))} ${esc(polNum(rows.length))}${esc(src.unit)}${polFiltered('field') ? `(전체 ${esc(polNum(all.length))}${esc(src.unit)})` : ''} · ${warn}${esc(polAt(c.at))} 기준.</p><ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn" data-act="polMore">더 보기 (${esc(polNum(shown.length))}/${esc(polNum(rows.length))})</button></div>` : ''}`;
  }
  // 현장 탭 본문. 청소년 주제는 기존 시설·인증 탭을 쓰므로 여기 오지 않는다.
  function polFieldList() {
    const topic = polTopicNow(), f = R.policyFieldFor(topic.id, topic.words);
    if (!f) return '';
    const card = l => `<a class="pol-fl" href="${esc(l.u)}" target="_blank" rel="noopener noreferrer"><b>${esc(l.n)}${ic('ext')}</b><span>${esc(l.d)}</span></a>`;
    const live = f.live.map(polFieldSection).join('');
    const links = f.links.length ? `<div class="pol-sec-h"><b>공식 누리집 바로가기</b><span class="muted">확인된 주소만 둡니다 · 새 창</span></div><div class="pol-fls">${f.links.map(card).join('')}</div>` : '';
    const stat = f.statUrl ? `<div class="pol-sec-h"><b>관련 통계</b><span class="muted">국가통계포털 KOSIS에서 '${esc(f.statLabel)}' 검색</span></div><div class="pol-fls">${card({u: f.statUrl, n: 'KOSIS에서 통계 찾기', d: `'${f.statLabel}' 관련 통계표를 검색합니다.`})}</div>` : '';
    return `<p class="muted pol-note">${esc(f.intro)}</p>${live}${links}${stat}`;
  }
