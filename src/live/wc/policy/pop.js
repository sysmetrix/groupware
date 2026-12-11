// GW 비서 · 정책 동향의 지역 인구 (v1.120 월별·연도별 표, v1.133 경기도 시·군 선택·연령 직접 지정·행정동 표·시·군 비교)
// 기본 지역은 부천시. 부천시 기본 보기는 policy.js 의 polPopLoad(7개 달)와 polPopxLoad(24개 달)로 보이고, 다른 시·군·경기도 전체·연령 직접 지정·행정동 표·비교는
// 경기도 행정동 자료(polPopgLoad, 두 달 간격 7개 달, policy.js)가 있어야 한다. 받는 동안은 받는 중 표시가 보이고, 받은 뒤 같은 자리에 그려진다.
// 계산은 R.policyPop*(policy-model.mjs). 그룹웨어 자료는 쓰지 않으며 받은 글자는 esc() 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_POP_AGES = [['youth', '청소년(9~24세)'], ['young', '청년(19~34세)'], ['total', '전체'], ['rng', '직접 지정']];
  const polSigPopx = () => 'px1|' + polPrevYm();
  // 더 받기: 최근 24개 달과 해마다 마지막 달 가운데 없는 것을 4개 달씩 동시에 받아, 한 묶음마다 저장하고 다시 그린다. 이미 받은 달은 다시 받지 않는다.
  async function polPopxLoad(key, force) {
    const p = policyState();
    if (p.popxBusy || window.BWYFGW_DEMO) return;
    if (!force && !polStale('popx', polSigPopx())) return;
    p.popxBusy = 1; p.err.popx = '';
    const paint = () => { if (S.view === 'policy') renderMain(); };
    try {
      const d = await polFetch(POL_OD_DOC, 'json', 20000);
      if (d.error) throw new Error('인구 자료 목록을 읽지 못했습니다: ' + d.error);
      const list = R.policyOdMonths(d.body), prev = (p.cache.popx && p.cache.popx.months) || {}, have = R.policyPopMonths((polPopOk(p.cache.pop) || {}).bucheon, prev), want = R.policyPopWanted(list, have, 24), months = {...prev};
      let done = 0, fail = 0;
      p.cache.popx = {ok: true, months, sig: 'px0', at: Date.now(), total: want.length, done: 0, fail: 0}; // sig 가 다르면 중간에 끊겨도 다음에 이어 받는다
      paint();
      for (let i = 0; i < want.length; i += 4) {
        const batch = want.slice(i, i + 4), got = await Promise.all(batch.map(m => polOdRegion(key, m.path, POL_POP_CODE)));
        got.forEach((g, k) => { const r = g.ok ? R.policyPopLegal(g.rows, POL_POP_CODE, false) : null; if (r) months[batch[k].ym] = {total: r.total, youth: r.youth, young: r.young}; else fail++; done++; });
        p.cache.popx = {ok: true, months, sig: 'px0', at: Date.now(), total: want.length, done, fail};
        polCacheSave(); paint();
      }
      p.cache.popx = {ok: true, months, sig: polSigPopx(), at: Date.now(), total: want.length, done, fail};
      polCacheSave();
    } catch (e) { p.err.popx = String((e && e.message) || e); }
    finally { p.popxBusy = 0; paint(); }
  }
  // 표시할 달 모음(부천시 기본 7개 달 + 더 받은 달)
  const polPopAll = pop => R.policyPopMonths(pop && pop.bucheon, (policyState().cache.popx || {}).months);
  const polPopUnitNow = () => (policyState().popu === 'y' ? 'y' : 'm');
  const polPopRegNow = () => R.policyPopRegion(policyState().popReg) || R.policyPopRegion(R.POLICY_POP_DEFAULT);
  const polPopgOk = () => { const g = policyState().popg; return R.policyPopGOk(g) ? g : null; };
  // v1.138 주제(대상)에 맞는 무리: 주제마다 기본 무리(청소년·청년·아동·여성·65세 이상 등)와 함께 고를 수 있는 무리가 다르다(R.policyPopProfile). 직접 지정은 나이 구간과 성별.
  const polPopProfileOf = topic => R.policyPopProfile(topic && topic.id);
  function polPopGroupNow(topic) {
    const p = policyState(), prof = polPopProfileOf(topic);
    if (p.popAge === 'rng') return R.policyPopCustomGroup(p.popRange, p.popSex);
    return prof.groups.find(g => g.id === p.popAge) || prof.main;
  }
  // 지역·무리에 맞는 달별 값. 부천시 기본 보기에서 청소년·청년·전체는 더 긴 부천시 자료(legacy)를, 그 밖의 무리·지역은 경기도 자료를 쓴다. 쓸 자료가 아직 없으면 null.
  function polPopMonthsFor(reg, grp) {
    const p = policyState(), pop = polPopOk(p.cache.pop), g = polPopgOk();
    if (reg.id === R.POLICY_POP_DEFAULT && R.policyPopGroupIsLegacy(grp) && pop) return {months: polPopAll(pop), legacy: true, key: grp.id};
    if (g) return {months: R.policyPopGMonths(g, reg.name, grp), legacy: false, key: 'rng'};
    return null;
  }
  function polPopData(topic) {
    const reg = polPopRegNow(), grp = polPopGroupNow(topic), src = polPopMonthsFor(reg, grp);
    if (!src || Object.keys(src.months).length < 2) return null;
    const unit = src.legacy ? polPopUnitNow() : 'm', pts = R.policyPopSeries(src.months, unit, src.key, 24);
    return {reg, grp, key: src.key, unit, legacy: src.legacy, months: src.months, pts, table: R.policyPopTable(pts, unit, src.months, src.key), sum: R.policyPopSummary(pts), age: grp.label};
  }
  // 선 그래프: 세로 눈금은 0이 아니라 이 기간의 최저~최고 범위를 확대한 것이라 그 사실을 적는다. 값 글자는 처음·끝·최고·최저에만 단다.
  function polPopSvg(d) {
    const pts = d.pts, W = 960, H = 190, px = 36, top = 28, bot = 30, vals = pts.map(x => x.v), lo = Math.min(...vals), hi = Math.max(...vals), pad = Math.max(1, (hi - lo) * 0.12), y0 = lo - pad, y1 = hi + pad;
    const X = i => px + i * ((W - 2 * px) / (pts.length - 1)), Y = v => top + (1 - (v - y0) / (y1 - y0)) * (H - top - bot);
    const line = pts.map((x, i) => `${X(i).toFixed(1)},${Y(x.v).toFixed(1)}`).join(' '), area = `${X(0).toFixed(1)},${H - bot} ${line} ${X(pts.length - 1).toFixed(1)},${H - bot}`;
    const iMax = vals.indexOf(hi), iMin = vals.indexOf(lo), mark = new Set([0, pts.length - 1, iMax, iMin]), step = Math.max(1, Math.ceil(pts.length / 8));
    const dots = pts.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.v).toFixed(1)}" r="${i === pts.length - 1 ? 5 : 3.2}" fill="var(--accent)"><title>${esc(x.label)} ${esc(polNum(x.v))}명</title></circle>`).join('');
    const vl = [...mark].map(i => `<text x="${X(i).toFixed(1)}" y="${(Y(vals[i]) + (i === iMin && i !== iMax ? 16 : -9)).toFixed(1)}" font-size="12" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}" fill="var(--fg)">${esc(polNum(vals[i]))}</text>`).join('');
    const xl = pts.map((x, i) => ((i % step === 0 && pts.length - 1 - i >= step) || i === pts.length - 1 ? `<text x="${X(i).toFixed(1)}" y="${H - 8}" font-size="12" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}" fill="var(--muted)">${esc(x.label)}</text>` : '')).join('');
    return `<svg class="pol-popsvg" role="img" aria-label="${esc(`${d.reg.label} ${d.age} 인구 ${d.unit === 'y' ? '연도별' : '월별'} 추이, 아래 표에 같은 값이 있습니다`)}" viewBox="0 0 ${W} ${H}" width="100%" style="height:auto;display:block"><polygon points="${area}" fill="var(--accent-soft)"/><polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>${dots}${vl}${xl}</svg>`;
  }
  const polSigned = n => (n === null || n === undefined ? '–' : n === 0 ? '0' : `${n > 0 ? '▲' : '▼'} ${polNum(Math.abs(n))}`);
  const polPctText = n => (n === null || n === undefined ? '–' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`);
  const polDiffCls = n => (n === null || n === undefined || n === 0 ? '' : n > 0 ? 'up' : 'down');
  const polAgeShort = n => String(n).replace(/\(.*\)/, '');
  // ---- 지역 고르기: 현재 지역과 [지역 바꾸기]. 열면 경기도 전체와 권역별 시·군 ----
  function polPopPicker(p, reg) {
    const chip = r => { const on = reg.id === r.id; return `<button type="button" class="chip pol-chip ${on ? 'on' : ''}" aria-pressed="${on}" data-act="polPopReg" data-v="${esc(r.id)}">${on ? ic('check') : ''}${esc(r.label)}</button>`; };
    const open = !!p.popPickOpen;
    const panel = open ? `<div class="pol-rpanel"><div class="pol-pg"><span class="pol-pgl">전체</span><div class="pol-chips">${chip(R.POLICY_POP_GG)}</div></div>${R.POLICY_POP_AREAS.map(a => `<div class="pol-pg"><span class="pol-pgl">${esc(a)}</span><div class="pol-chips">${R.POLICY_POP_REGIONS.filter(r => r.area === a).map(chip).join('')}</div></div>`).join('')}</div>` : '';
    return `<div class="pol-rbar"><div class="pol-rcur"><span class="muted">지역</span><b>${esc(reg.label)}</b>${reg.id === R.POLICY_POP_DEFAULT ? '<span class="bdg info">기본</span>' : `<button type="button" class="btn sm ghost" data-act="polPopReg" data-v="${R.POLICY_POP_DEFAULT}">부천시로</button>`}</div><button type="button" class="btn sm" data-act="polPopRegOpen" aria-expanded="${open}">${open ? '닫기' : '지역 바꾸기 · 경기도 31개 시·군'}</button></div>${panel}`;
  }
  // ---- 대상(나이·성별 무리)과 직접 지정 ----
  function polPopAgeCtl(p, d, topic) {
    const prof = polPopProfileOf(topic);
    const seg = (label, act, items, cur) => `<div class="seg" role="group" aria-label="${esc(label)}">${items.map(([v, n]) => `<button class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}" data-act="${act}" data-v="${esc(v)}">${esc(n)}</button>`).join('')}</div>`;
    const dr = p.popRangeDraft || p.popRange, custom = d.grp.id === 'rng';
    const rng = custom ? `<span class="pol-rng"><label class="muted" for="polAgeFrom">나이</label><input id="polAgeFrom" class="inp" type="number" inputmode="numeric" min="0" max="110" value="${esc(dr.from)}" aria-label="시작 나이"><span aria-hidden="true">~</span><input id="polAgeTo" class="inp" type="number" inputmode="numeric" min="0" max="110" value="${esc(dr.to)}" aria-label="끝 나이"><span class="muted">세</span><button type="button" class="btn sm primary" data-act="polAgeApply">적용</button></span>${seg('성별', 'polPopSex', [['a', '전체'], ['f', '여성'], ['m', '남성']], p.popSex || 'a')}` : '';
    const items = [...prof.groups.map(x => [x.id, x.label + (x.id === prof.main.id && prof.main.id !== 'total' ? ' · 기본' : '')]), ['rng', '직접 지정']];
    const why = `<p class="muted pol-why pol-popwhy">‘${esc(topic.label)}’ 주제의 기본 무리: <b>${esc(prof.main.label)}</b>. ${esc(prof.why)}.${prof.note ? ` <span class="pol-warn">알아 둘 점: ${esc(prof.note)}.</span>` : ''}</p>`;
    return `<div class="pol-popctl">${d.legacy ? seg('기간 단위', 'polPopUnit', [['m', '월별'], ['y', '연도별']], d.unit) : ''}${seg('대상 나이·성별', 'polPopAge', items, d.grp.id)}${rng}<button type="button" class="btn sm ghost" data-act="polPopCopy">표 복사</button></div>${why}`;
  }
  // ---- 연령대별 인구(5살 묶음, 무리의 성별). 누르면 그 묶음으로 직접 지정 ----
  function polPopBandsCard(g, d) {
    const sx = d.grp.sex, ages = R.policyPopGAges(g, d.reg.name, sx);
    if (!ages.length) return '';
    const bands = R.policyPopBands(ages), max = Math.max(1, ...bands.map(b => b.n)), inRg = b => d.grp.ranges.some(([a, z]) => b.from >= a && b.to <= z), who = sx === 'f' ? '여성 ' : sx === 'm' ? '남성 ' : '';
    const bars = bands.map(b => `<button type="button" class="pol-band ${inRg(b) ? 'in' : ''}" data-act="polPopBand" data-v="${b.from}-${b.to}" style="--h:${Math.max(3, Math.round(b.n / max * 100))}%" title="${esc(`${b.from}~${b.to >= 110 ? '110+' : b.to}세 ${polNum(b.n)}명`)}" aria-label="${esc(`${b.from}세부터 ${b.to >= 110 ? '110세 이상' : b.to + '세'} ${polNum(b.n)}명, 누르면 이 나이로 직접 지정`)}"><i></i><em>${esc(b.label)}</em></button>`).join('');
    return `<div class="card2"><div class="ct"><span>${esc(d.reg.label)} ${esc(who)}연령대별 인구</span><span class="muted">${esc(polYmText(Object.keys(R.policyPopGMonths(g, d.reg.name, null)).sort().pop()))} 기준 · 5살 묶음 · 누르면 그 나이로 직접 지정</span></div><div class="pol-bands" role="group" aria-label="연령대별 인구">${bars}</div><p class="muted pol-note">진하게 칠한 막대가 지금 고른 대상(${esc(d.age)})입니다. 아래 숫자는 나이(세)의 시작, 100+는 100세 이상입니다.</p></div>`;
  }
  // ---- 행정동 표(시·군) / 시·군 표(경기도 전체) ----
  const polSortBar = (act, items, cur) => `<div class="seg" role="group" aria-label="정렬">${items.map(([v, n]) => `<button class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}" data-act="${act}" data-v="${v}">${esc(n)}</button>`).join('')}</div>`;
  function polPopDongCard(g, d, p) {
    const reg = d.reg, ymL = polYmText(Object.keys(R.policyPopGMonths(g, reg.name, null)).sort().pop());
    if (reg.id === 'gg') {
      const sort = ['n', 'pct', 'name'].includes(p.popSort) ? p.popSort : 'n', rows = R.policyPopCityTable(g, d.grp, sort), max = Math.max(1, ...rows.map(r => r.v));
      const body = rows.map(r => { const rid = (R.POLICY_POP_REGIONS.find(x => x.name === r.name) || {}).id; return `<tr><th scope="row">${rid ? `<button type="button" class="pol-bn" data-act="polPopReg" data-v="${esc(rid)}" title="이 시·군 보기">${esc(r.name)}</button>` : esc(r.name)}</th><td><span class="pol-hbar"><i style="--w:${Math.max(1, Math.round(r.v / max * 100))}%"></i></span><b>${esc(polNum(r.v))}</b></td><td class="${esc(polDiffCls(r.diff))}">${esc(polSigned(r.diff))}</td><td class="${esc(polDiffCls(r.pct))}">${esc(polPctText(r.pct))}</td><td class="muted">${esc(polNum(r.t))}</td></tr>`; }).join('');
      return `<div class="card2 pol-wide"><div class="ct"><span>시·군별 ${esc(polAgeShort(d.age))} 인구</span><span class="muted">${esc(ymL)} 기준 · 1년 전과 비교 · 이름을 누르면 그 시·군</span></div><div class="pol-popctl">${polSortBar('polPopSort', [['n', '인구 많은 순'], ['pct', '증감률 높은 순'], ['name', '이름순']], sort)}</div><div class="pol-tbl-w pol-popw"><table class="pol-tbl pol-popt" aria-label="경기도 시·군별 인구 표"><thead><tr><th scope="col">시·군</th><th scope="col">${esc(polAgeShort(d.age))} 인구(명)</th><th scope="col">1년 전 대비</th><th scope="col">증감률</th><th scope="col" class="muted">전체 인구</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
    }
    const dl = g.dongs && g.dongs[reg.name];
    if (!dl || !dl.length) return '';
    const sort = ['n', 'r', 'name'].includes(p.popSort) ? p.popSort : 'n', t = R.policyPopDongTable(dl, d.grp, sort), max = Math.max(1, ...t.rows.map(r => r.v));
    const body = t.rows.map(r => `<tr><th scope="row">${esc(r.n)}</th><td><span class="pol-hbar"><i style="--w:${Math.max(1, Math.round(r.v / max * 100))}%"></i></span><b>${esc(polNum(r.v))}</b></td><td>${esc(r.share.toFixed(1))}%</td><td>${esc(r.ratio.toFixed(1))}%</td><td class="muted">${esc(polNum(r.t))}</td></tr>`).join('');
    return `<div class="card2 pol-wide"><div class="ct"><span>${esc(reg.label)} 행정동별 ${esc(polAgeShort(d.age))} 인구</span><span class="muted">${esc(ymL)} 기준 · 동 ${esc(t.rows.length)}곳 · 합계 ${esc(polNum(t.sum))}명</span></div><div class="pol-popctl">${polSortBar('polPopSort', [['n', '인구 많은 순'], ['r', '그 동 안 비율 높은 순'], ['name', '이름순']], sort)}</div><div class="pol-tbl-w pol-popw"><table class="pol-tbl pol-popt" aria-label="${esc(reg.label)} 행정동별 인구 표"><thead><tr><th scope="col">행정동</th><th scope="col">${esc(polAgeShort(d.age))} 인구(명)</th><th scope="col">${esc(reg.label)} 안 비중</th><th scope="col">그 동 안 비율</th><th scope="col" class="muted">전체 인구</th></tr></thead><tbody>${body}</tbody></table></div><p class="muted pol-note">비중은 ${esc(reg.label)} 전체 ${esc(polAgeShort(d.age))} 인구 중 그 동의 몫, 비율은 그 동 주민 중 ${esc(polAgeShort(d.age))}의 몫입니다.</p></div>`;
  }
  // ---- 시·군 비교: 지금 지역과 고른 시·군, 경기도 합계를 첫 시점 100으로 맞춰 겹쳐 본다 ----
  function polPopCmpSvg(cmp) {
    const W = 960, H = 210, px = 40, top = 14, bot = 28, all = cmp.lines.flatMap(l => l.idx), lo = Math.min(100, ...all), hi = Math.max(100, ...all), pad = Math.max(0.3, (hi - lo) * 0.15), y0 = lo - pad, y1 = hi + pad, n = cmp.yms.length;
    const X = i => px + i * ((W - 2 * px) / (n - 1)), Y = v => top + (1 - (v - y0) / (y1 - y0)) * (H - top - bot);
    const lines = cmp.lines.map((l, k) => `<polyline class="pol-cl l${k % 6}" points="${l.idx.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ')}" fill="none" stroke-width="${k === 0 ? 3 : 2}" stroke-linejoin="round"><title>${esc(l.label)}</title></polyline>`).join('');
    const ends = cmp.lines.map((l, k) => `<circle class="pol-cd l${k % 6}" cx="${X(n - 1).toFixed(1)}" cy="${Y(l.idx[n - 1]).toFixed(1)}" r="4"/>`).join('');
    const xl = cmp.yms.map((ym, i) => (i === 0 || i === n - 1 || i === Math.floor((n - 1) / 2) ? `<text x="${X(i).toFixed(1)}" y="${H - 8}" font-size="12" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" fill="var(--muted)">${esc(polYmText(ym))}</text>` : '')).join('');
    return `<svg class="pol-popsvg" role="img" aria-label="${esc('인구 지수 비교(첫 시점=100): ' + cmp.lines.map(l => l.label + ' ' + l.idx[n - 1].toFixed(1)).join(', ') + '. 아래 표에 같은 값이 있습니다')}" viewBox="0 0 ${W} ${H}" width="100%" style="height:auto;display:block"><line x1="${px}" x2="${W - px}" y1="${Y(100).toFixed(1)}" y2="${Y(100).toFixed(1)}" stroke="var(--line2)" stroke-dasharray="4 4"/><text x="${px - 6}" y="${(Y(100) + 4).toFixed(1)}" font-size="12" text-anchor="end" fill="var(--muted)">100</text>${lines}${ends}${xl}</svg>`;
  }
  function polPopCompareCard(g, d, p) {
    const reg = d.reg;
    if (reg.id === 'gg') return '';
    const cmpIds = R.policyPopCmpNorm(p.popCmp, reg.id), chip = r => { const on = cmpIds.includes(r.id), self = r.id === reg.id; return `<button type="button" class="chip pol-chip ${on ? 'on' : ''}" aria-pressed="${on}" data-act="polPopCmp" data-v="${esc(r.id)}" ${self ? 'disabled' : ''}>${on ? ic('check') : ''}${esc(r.label)}</button>`; };
    const rows = R.POLICY_POP_AREAS.map(a => `<div class="pol-pg"><span class="pol-pgl">${esc(a)}</span><div class="pol-chips">${R.POLICY_POP_REGIONS.filter(r => r.area === a).map(chip).join('')}</div></div>`).join('');
    const ser = (name, id, label) => ({id, label, pts: R.policyPopSeries(R.policyPopGMonths(g, name, d.grp), 'm', 'rng', 24).map(x => ({ym: x.ym, v: x.v}))});
    const items = [ser(reg.name, reg.id, reg.label), ...cmpIds.map(id => { const r = R.policyPopRegion(id); return ser(r.name, id, r.label); }), ser('경기도', 'gg', '경기도 합계')];
    const cmp = R.policyPopCompare(items);
    const tbl = cmp ? `<div class="pol-tbl-w pol-popw"><table class="pol-tbl pol-popt" aria-label="시·군 비교 표"><thead><tr><th scope="col">지역</th><th scope="col">${esc(polAgeShort(d.age))} 인구(명)</th><th scope="col">${esc(polYmText(cmp.yms[0]))} 대비</th><th scope="col">증감률</th><th scope="col">순위</th></tr></thead><tbody>${cmp.lines.map((l, k) => { const rk = cmp.ranked.find(x => x.id === l.id).rank; return `<tr class="${l.id === reg.id ? 'on' : ''}"><th scope="row"><i class="pol-cd l${k % 6}" aria-hidden="true"></i>${esc(l.label)}</th><td><b>${esc(polNum(l.last))}</b></td><td class="${esc(polDiffCls(l.diff))}">${esc(polSigned(l.diff))}</td><td class="${esc(polDiffCls(l.pct))}">${esc(polPctText(l.pct))}</td><td>${esc(rk)}/${esc(cmp.lines.length)}</td></tr>`; }).join('')}</tbody></table></div>` : '';
    const same = R.policyPopSameArea(reg.id).length;
    return `<div class="card2 pol-wide"><div class="ct"><span>다른 시·군과 비교</span><span class="muted">첫 시점을 100으로 맞춘 지수 · 경기도 합계가 기준선 · 최대 4곳</span></div><div class="pol-popctl">${same ? `<button type="button" class="btn sm" data-act="polPopCmpArea">같은 권역(${esc(reg.area)}) 담기</button>` : ''}<button type="button" class="btn sm ghost" data-act="polPopCmpClear" ${cmpIds.length ? '' : 'disabled'}>비우기</button><span class="muted">${cmpIds.length ? esc(cmpIds.length) + '곳 고름' : '아직 고른 시·군이 없어 경기도 합계와만 비교합니다'}</span></div><div class="pol-rpanel">${rows}</div>${cmp ? polPopCmpSvg(cmp) + tbl : '<p class="muted pol-note">비교할 달이 모자랍니다.</p>'}</div>`;
  }
  // ---- 화면 ----
  function polPopView(c) {
    const p = c.p, reg = polPopRegNow(), g = polPopgOk(), grp = polPopGroupNow(c.topic), pop = polPopOk(p.cache.pop);
    const needG = reg.id !== R.POLICY_POP_DEFAULT || !R.policyPopGroupIsLegacy(grp);
    const pick = polPopPicker(p, reg);
    const gLoading = p.popgBusy || (!p.err.popg && !g && !p.popgTried && !window.BWYFGW_DEMO);
    const gState = !g && (needG || !pop) ? (p.err.popg ? `<div class="box pol-keybox">${ic('alert')}<div><b>경기도 인구를 받지 못했습니다.</b> ${esc(p.err.popg)} <button class="btn sm" data-act="polPopgRetry">다시 받기</button></div></div>` : c.noKey ? `<div class="empty pol-empty"><b>인구는 공공데이터 연결 뒤에 볼 수 있습니다</b>행정안전부 주민등록 인구(행정동별 1세 단위)를 받습니다.<div class="acts"><button class="btn primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button></div></div>` : `<div id="polGProg" class="pol-prog">${gLoading ? '<span class="spin"></span> <b>경기도 시·군 인구를 받는 중</b> <span class="muted">처음에는 20초쯤 걸립니다</span>' : ''}</div>`) : '';
    const d = polPopData(c.topic);
    if (!d) {
      if (c.noKey) return pick + gState;
      return `<div class="pol-pophead">${pick}</div>${gState || `<div class="empty pol-empty"><b>${p.err.pop ? '부천시 인구를 받지 못했습니다' : p.busy ? '부천시 인구를 받는 중입니다' : '아직 받은 인구 자료가 없습니다'}</b>${esc(p.err.pop || (p.busy ? '행정동별 1세 단위 자료라 처음에는 시간이 걸립니다.' : '새로 받아 보세요.'))}${p.busy ? '' : '<div class="acts"><button class="btn primary" data-act="polRefresh">다시 받기</button></div>'}</div>`}`;
    }
    const s = d.sum, m = d.unit === 'm';
    // 한 줄 읽기: 지역·나이·사람 수·기간 변화, 경기도에서의 증감률 순위
    let rank = '';
    if (g && d.reg.id !== 'gg') { const ct = R.policyPopCityTable(g, d.grp, 'pct'), i = ct.findIndex(r => r.name === d.reg.name); if (i >= 0) rank = ` 경기도 ${ct.length}개 시·군 중 증감률 ${i + 1}위입니다(1년 전 대비).`; }
    const lead = s ? `<p class="pol-pop-lead"><b>${esc(d.reg.label)} ${esc(polAgeShort(d.age))} 인구는 ${esc(polNum(s.last.v))}명</b>으로 ${esc(s.first.label)}보다 ${esc(polNum(Math.abs(s.diff)))}명${s.pct !== null ? `(${esc(Math.abs(s.pct).toFixed(1))}%)` : ''} ${s.diff < 0 ? '줄었습니다' : s.diff > 0 ? '늘었습니다' : '그대로입니다'}.${esc(rank)}</p>` : '';
    const chip = (k, v, sub = '') => `<span class="pol-popk"><span class="muted">${esc(k)}</span> <b>${esc(v)}</b>${sub ? ` <span class="${esc(sub[0])}">${esc(sub[1])}</span>` : ''}</span>`;
    const summary = s ? `<div class="pol-popsum">${chip('최근', `${polNum(s.last.v)}명`, ['', s.last.label])}${chip(`${s.first.label} 대비`, `${polSigned(s.diff)}명`, [polDiffCls(s.diff), polPctText(s.pct)])}${chip('최고', `${polNum(s.hi.v)}명`, ['', s.hi.label])}${chip('최저', `${polNum(s.lo.v)}명`, ['', s.lo.label])}</div>` : '';
    const showTot = d.grp.id !== 'total'; // 전체가 아닌 무리는 전체 인구와 그 안의 비율을 함께 보인다
    const head = `<tr><th scope="col">${m ? '달' : '연도'}</th><th scope="col">${esc(polAgeShort(d.age))} 인구(명)</th><th scope="col">${m ? '전 달' : '전년'} 대비</th><th scope="col">증감률</th>${m && d.legacy ? '<th scope="col">전년 같은 달 대비</th>' : ''}${showTot ? '<th scope="col" class="muted">전체 인구</th><th scope="col" class="muted">전체 중 비율</th>' : ''}</tr>`;
    const body = d.table.map(r => `<tr><th scope="row">${esc(r.label)}</th><td><b>${esc(polNum(r.v))}</b></td><td class="${esc(polDiffCls(r.diff))}">${esc(polSigned(r.diff))}</td><td class="${esc(polDiffCls(r.pct))}">${esc(polPctText(r.pct))}</td>${m && d.legacy ? `<td class="${esc(polDiffCls(r.yoy))}">${r.yoy === null ? '–' : `${esc(polSigned(r.yoy))} <span class="muted">${esc(polPctText(r.yoyPct))}</span>`}</td>` : ''}${showTot ? `<td class="muted">${esc(polNum(r.total))}</td><td class="muted">${esc(r.total ? (r.v / r.total * 100).toFixed(1) : '–')}%</td>` : ''}</tr>`).join('');
    const px = p.cache.popx, loading = d.legacy && (p.popxBusy || (px && px.sig === 'px0'));
    const note = loading ? `<span class="pol-warn"><span class="spin"></span> 더 많은 달을 받는 중입니다${px && px.total ? ` (${esc(px.done || 0)}/${esc(px.total)})` : ''}. 받는 대로 그래프와 표가 늘어납니다.</span>` : d.legacy && p.err.popx ? `<span class="pol-warn">${esc('더 많은 달을 받지 못했습니다: ' + p.err.popx)} <button class="btn sm" data-act="polRefresh">다시 받기</button></span>` : d.legacy && px && px.fail ? `<span class="pol-warn">${esc(px.fail)}개 달은 읽지 못해 빠져 있습니다.</span>` : !d.legacy ? '<span class="muted">경기도 자료는 두 달 간격 7개 시점(최근 1년)입니다. 부천시 기본 보기는 24개 달까지 봅니다.</span>' : '';
    const sub = d.legacy ? (m ? '월별 · 최근 24개 달까지' : '연도별 · 해마다 마지막 달') : '두 달 간격 · 최근 1년';
    const main = `<div class="card2 pol-wide"><div class="ct"><span>${esc(d.reg.label)} ${esc(polAgeShort(d.age))} 인구 추이</span><span class="muted">${esc(sub)} · 행정안전부 주민등록</span></div>${polPopAgeCtl(p, d, c.topic)}${lead}${summary}<div class="pol-popbody"><div class="pol-popviz">${polPopSvg(d)}<p class="muted pol-note pol-axis">세로 눈금은 0부터가 아니라 이 기간의 최저~최고 범위를 넓혀 그린 것이라 작은 변화도 크게 보입니다. 표의 값을 함께 보세요.</p></div><div class="pol-popdata"><div class="pol-tbl-w pol-popw"><table class="pol-tbl pol-popt" aria-label="${esc(`${d.reg.label} ${d.age} 인구 ${m ? '월별' : '연도별'} 표`)}"><thead>${head}</thead><tbody>${body}</tbody></table></div><div class="pol-popfoot">${note}<span class="muted">▲ 늘어남 · ▼ 줄어듦 · 최신이 위</span></div></div></div></div>`;
    // 부천시 기본 보기에서 경기도 자료가 아직 없으면 예전의 행정동 상위 목록을 보인다
    let dong = '';
    if (!g && d.reg.id === R.POLICY_POP_DEFAULT && pop) {
      const last = pop.bucheon[pop.bucheon.length - 1], dt = last && last.dl ? R.policyDongTop(last.dl, {youth: 'y', young: 'g', total: 't'}[d.key], 8) : null;
      dong = dt && dt.top.length ? `<div class="card2"><div class="ct"><span>행정동별 ${esc(polAgeShort(d.age))} 상위 ${esc(dt.top.length)}</span><span class="muted">${esc(polYmText(last.ym))} 기준</span></div><ul class="pol-cm">${dt.top.map(x => `<li><span class="pol-cm-n">${esc(x.n)}</span><i style="--w:${Math.max(3, Math.round(x.v / dt.top[0].v * 100))}%"></i><b>${esc(polNum(x.v))}명</b><span class="muted">${esc(x.pct.toFixed(1))}%</span></li>`).join('')}</ul></div>` : '';
    }
    const more = g ? polPopBandsCard(g, d) + polPopDongCard(g, d, p) + polPopCompareCard(g, d, p) : (!window.BWYFGW_DEMO && !c.noKey ? `<div id="polGProg" class="pol-prog">${p.err.popg ? `<span>${ic('alert')}</span> 시·군 자료를 받지 못했습니다: ${esc(p.err.popg)} <button class="btn sm" data-act="polPopgRetry">다시 받기</button>` : '<span class="spin"></span> <b>행정동·시·군 비교 자료를 받는 중</b> <span class="muted">처음에는 20초쯤 걸립니다</span>'}</div>` : '');
    return `<div class="pol-pophead">${pick}</div>${main}${more ? `<div class="pol-popgrid">${more}</div>` : ''}${dong}`;
  }
  // ---- 처리기 ----
  const polPopSave = () => { if (typeof polViewSave === 'function') polViewSave(); };
  HOME_ACTS.polPopUnit = (el, v) => { const p = policyState(); p.popu = v === 'y' ? 'y' : 'm'; polPopSave(); renderMain(); };
  HOME_ACTS.polPopAge = (el, v) => { const p = policyState(), prof = polPopProfileOf(polTopicNow()); p.popAge = v === 'rng' || prof.groups.some(g => g.id === v) ? v : ''; p.popRangeDraft = null; polPopSave(); renderMain(); if (typeof polPopgEnsure === 'function') polPopgEnsure(); };
  HOME_ACTS.polPopSex = (el, v) => { const p = policyState(); p.popSex = v === 'f' || v === 'm' ? v : 'a'; polPopSave(); renderMain(); };
  HOME_ACTS.polPopReg = (el, v) => { const p = policyState(); if (!R.policyPopRegion(v)) return; p.popReg = v; p.popCmp = R.policyPopCmpNorm(p.popCmp, v); p.popPickOpen = false; p.popSort = 'n'; polPopSave(); renderMain(); if (typeof polPopgEnsure === 'function') polPopgEnsure(); };
  HOME_ACTS.polPopRegOpen = () => { const p = policyState(); p.popPickOpen = !p.popPickOpen; renderMain(); };
  HOME_ACTS.polPopBand = (el, v) => { const p = policyState(), m = /^(\d+)-(\d+)$/.exec(v || ''), r = m && R.policyPopRangeNorm(m[1], m[2]); if (!r) return; p.popSex = polPopGroupNow(polTopicNow()).sex; p.popRange = r; p.popRangeDraft = null; p.popAge = 'rng'; polPopSave(); renderMain(); };
  HOME_ACTS.polAgeApply = () => { const p = policyState(), r = R.policyPopRangeNorm(($('#polAgeFrom') || {}).value, ($('#polAgeTo') || {}).value); if (!r) { toast('0~110 사이의 나이 두 개를 넣어 주세요.'); const i = $('#polAgeFrom'); if (i) i.focus(); return; } p.popRange = r; p.popRangeDraft = null; p.popAge = 'rng'; polPopSave(); renderMain(); };
  function polAgeInput(t) { const p = policyState(); p.popRangeDraft = {...(p.popRangeDraft || p.popRange), [t.id === 'polAgeFrom' ? 'from' : 'to']: t.value}; }
  HOME_ACTS.polPopSort = (el, v) => { const p = policyState(); if (!['n', 'r', 'pct', 'name'].includes(v)) return; p.popSort = v; renderMain(); };
  HOME_ACTS.polPopCmp = (el, v) => { const p = policyState(), cur = R.policyPopCmpNorm(p.popCmp, p.popReg, 99); if (!R.policyPopRegion(v) || v === p.popReg) return; if (cur.includes(v)) p.popCmp = cur.filter(x => x !== v); else if (cur.length >= 4) { toast('비교는 최대 4곳까지입니다.'); return; } else p.popCmp = [...cur, v]; polPopSave(); renderMain(); };
  HOME_ACTS.polPopCmpArea = () => { const p = policyState(); p.popCmp = R.policyPopCmpNorm(R.policyPopSameArea(p.popReg), p.popReg); polPopSave(); renderMain(); };
  HOME_ACTS.polPopCmpClear = () => { const p = policyState(); p.popCmp = []; polPopSave(); renderMain(); };
  HOME_ACTS.polPopgRetry = () => { const p = policyState(), k = polKeys().dataGo; p.err.popg = ''; p.popgTried = true; if (k) polPopgLoad(k, true); };
  HOME_ACTS.polPopCopy = () => { const d = polPopData(polTopicNow()); if (!d) { toast('받은 인구 자료가 없습니다.'); return; } copyText(R.policyPopTsv(d.table, d.unit, d.reg.label + ' ' + polAgeShort(d.age))); };
