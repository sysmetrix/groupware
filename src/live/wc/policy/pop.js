// GW 비서 · 정책 동향의 부천시 인구 추이 (v1.120, 2026-12-11 사용자 요청 '인구 추이 그래프를 월별·연도별로 고르고, 토글 말고 잘 정리된 표로')
// 그래프(월별 최근 24개 달 / 연도별 해마다 마지막 달)와 표를 함께 항상 펼쳐 둔다(접는 토글 없음). 나이 무리도 고른다. 표는 탭 구분 글로 복사해 엑셀·보고서에 붙인다.
// 달을 더 받는 일(polPopxLoad)은 기본 7개 달(policy.js polPopLoad)과 따로 뒤에서 돈다: 받는 동안 이미 받은 달로 먼저 그리고, 끝나면 다시 그린다.
// 계산은 R.policyPop*(policy-model.mjs). 그룹웨어 자료는 쓰지 않으며 받은 글자는 esc() 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_POP_AGES = [['youth', '청소년(9~24세)'], ['young', '청년(19~34세)'], ['total', '전체']];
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
  // 표시할 달 모음(기본 7개 달 + 더 받은 달)
  const polPopAll = pop => R.policyPopMonths(pop && pop.bucheon, (policyState().cache.popx || {}).months);
  const polPopUnitNow = () => (policyState().popu === 'y' ? 'y' : 'm');
  function polPopData(topic, pop) {
    const p = policyState(), key = p.popAge && POL_POP_AGES.some(a => a[0] === p.popAge) ? p.popAge : polAge(topic)[0], unit = polPopUnitNow(), months = polPopAll(pop), pts = R.policyPopSeries(months, unit, key, 24);
    return {key, unit, months, pts, table: R.policyPopTable(pts, unit, months, key), sum: R.policyPopSummary(pts), age: POL_POP_AGES.find(a => a[0] === key)[1]};
  }
  // 선 그래프: 세로 눈금은 0이 아니라 이 기간의 최저~최고 범위를 확대한 것이라 그 사실을 적는다. 값 글자는 처음·끝·최고·최저에만 단다.
  function polPopSvg(d) {
    const pts = d.pts, W = 640, H = 176, px = 36, top = 28, bot = 30, vals = pts.map(x => x.v), lo = Math.min(...vals), hi = Math.max(...vals), pad = Math.max(1, (hi - lo) * 0.12), y0 = lo - pad, y1 = hi + pad;
    const X = i => px + i * ((W - 2 * px) / (pts.length - 1)), Y = v => top + (1 - (v - y0) / (y1 - y0)) * (H - top - bot);
    const line = pts.map((x, i) => `${X(i).toFixed(1)},${Y(x.v).toFixed(1)}`).join(' '), area = `${X(0).toFixed(1)},${H - bot} ${line} ${X(pts.length - 1).toFixed(1)},${H - bot}`;
    const iMax = vals.indexOf(hi), iMin = vals.indexOf(lo), mark = new Set([0, pts.length - 1, iMax, iMin]), step = Math.max(1, Math.ceil(pts.length / 8));
    const dots = pts.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.v).toFixed(1)}" r="${i === pts.length - 1 ? 5 : 3.2}" fill="var(--accent)"><title>${esc(x.label)} ${esc(polNum(x.v))}명</title></circle>`).join('');
    const vl = [...mark].map(i => `<text x="${X(i).toFixed(1)}" y="${(Y(vals[i]) + (i === iMin && i !== iMax ? 16 : -9)).toFixed(1)}" font-size="12" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}" fill="var(--fg)">${esc(polNum(vals[i]))}</text>`).join('');
    const xl = pts.map((x, i) => ((i % step === 0 && pts.length - 1 - i >= step) || i === pts.length - 1 ? `<text x="${X(i).toFixed(1)}" y="${H - 8}" font-size="12" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}" fill="var(--muted)">${esc(x.label)}</text>` : '')).join('');
    return `<svg class="pol-popsvg" role="img" aria-label="${esc(`부천시 ${d.age} 인구 ${d.unit === 'y' ? '연도별' : '월별'} 추이, 아래 표에 같은 값이 있습니다`)}" viewBox="0 0 ${W} ${H}" width="100%" height="${H}"><polygon points="${area}" fill="var(--accent-soft)"/><polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>${dots}${vl}${xl}</svg>`;
  }
  const polSigned = n => (n === null || n === undefined ? '–' : n === 0 ? '0' : `${n > 0 ? '▲' : '▼'} ${polNum(Math.abs(n))}`);
  const polPctText = n => (n === null || n === undefined ? '–' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`);
  const polDiffCls = n => (n === null || n === undefined || n === 0 ? '' : n > 0 ? 'up' : 'down');
  function polPopCard(topic, pop) {
    const p = policyState(), rows0 = pop && pop.bucheon;
    if (!rows0 || rows0.length < 2) return '';
    const d = polPopData(topic, pop), px = p.cache.popx, loading = p.popxBusy || (px && px.sig === 'px0');
    if (d.pts.length < 2) return '';
    const seg = (label, act, items, cur) => `<div class="seg" role="group" aria-label="${esc(label)}">${items.map(([v, n]) => `<button class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}" data-act="${act}" data-v="${esc(v)}">${esc(n)}</button>`).join('')}</div>`;
    const ctl = `<div class="pol-popctl">${seg('기간 단위', 'polPopUnit', [['m', '월별'], ['y', '연도별']], d.unit)}${seg('나이 무리', 'polPopAge', POL_POP_AGES.map(([v, n]) => [v, n.replace(/\(.*\)/, '')]), d.key)}<button type="button" class="btn sm ghost" data-act="polPopCopy">표 복사</button></div>`;
    const s = d.sum, chip = (k, v, sub = '') => `<span class="pol-popk"><span class="muted">${esc(k)}</span> <b>${esc(v)}</b>${sub ? ` <span class="${esc(sub[0])}">${esc(sub[1])}</span>` : ''}</span>`;
    const summary = s ? `<div class="pol-popsum">${chip('최근', `${polNum(s.last.v)}명`, ['', s.last.label])}${chip(`${s.first.label} 대비`, `${polSigned(s.diff)}명`, [polDiffCls(s.diff), polPctText(s.pct)])}${chip('최고', `${polNum(s.hi.v)}명`, ['', s.hi.label])}${chip('최저', `${polNum(s.lo.v)}명`, ['', s.lo.label])}</div>` : '';
    const other = POL_POP_AGES.filter(a => a[0] !== d.key), m = d.unit === 'm';
    const head = `<tr><th scope="col">${m ? '달' : '연도'}</th><th scope="col">${esc(d.age.replace(/\(.*\)/, ''))} 인구(명)</th><th scope="col">${m ? '전 달' : '전년'} 대비</th><th scope="col">증감률</th>${m ? '<th scope="col">전년 같은 달 대비</th>' : ''}${other.map(([, n]) => `<th scope="col" class="muted">${esc(n.replace(/\(.*\)/, ''))}</th>`).join('')}</tr>`;
    const body = d.table.map(r => `<tr><th scope="row">${esc(r.label)}</th><td><b>${esc(polNum(r.v))}</b></td><td class="${esc(polDiffCls(r.diff))}">${esc(polSigned(r.diff))}</td><td class="${esc(polDiffCls(r.pct))}">${esc(polPctText(r.pct))}</td>${m ? `<td class="${esc(polDiffCls(r.yoy))}">${r.yoy === null ? '–' : `${esc(polSigned(r.yoy))} <span class="muted">${esc(polPctText(r.yoyPct))}</span>`}</td>` : ''}${other.map(([k]) => `<td class="muted">${esc(polNum(r[k]))}</td>`).join('')}</tr>`).join('');
    const note = loading ? `<span class="pol-warn"><span class="spin"></span> 더 많은 달을 받는 중입니다${px && px.total ? ` (${esc(px.done || 0)}/${esc(px.total)})` : ''}. 받는 대로 그래프와 표가 늘어납니다.</span>` : p.err.popx ? `<span class="pol-warn">${esc('더 많은 달을 받지 못했습니다: ' + p.err.popx)} <button class="btn sm" data-act="polRefresh">다시 받기</button></span>` : px && px.fail ? `<span class="pol-warn">${esc(px.fail)}개 달은 읽지 못해 빠져 있습니다.</span>` : '';
    const last = rows0[rows0.length - 1], dt = last.dl ? R.policyDongTop(last.dl, {youth: 'y', young: 'g', total: 't'}[d.key], 8) : null;
    const dong = dt && dt.top.length ? `<div class="pol-k pol-cmh">행정동별 ${esc(d.age)} 상위 ${esc(dt.top.length)} · ${esc(polYmText(last.ym))} 기준</div><ul class="pol-cm">${dt.top.map(x => `<li><span class="pol-cm-n">${esc(x.n)}</span><i style="--w:${Math.max(3, Math.round(x.v / dt.top[0].v * 100))}%"></i><b>${esc(polNum(x.v))}명</b><span class="muted">${esc(x.pct.toFixed(1))}%</span></li>`).join('')}</ul>` : '';
    return `<div class="card2 pol-wide"><div class="ct"><span>부천시 ${esc(d.age)} 인구 추이</span><span class="muted">${m ? '월별 · 최근 24개 달까지' : '연도별 · 해마다 마지막 달'} · 행정안전부 주민등록</span></div>${ctl}${summary}${polPopSvg(d)}<p class="muted pol-note pol-axis">세로 눈금은 0부터가 아니라 이 기간의 최저~최고 범위를 넓혀 그린 것이라 작은 변화도 크게 보입니다. 표의 값을 함께 보세요.</p><div class="pol-tbl-w pol-popw"><table class="pol-tbl pol-popt" aria-label="${esc(`부천시 ${d.age} 인구 ${m ? '월별' : '연도별'} 표`)}"><thead>${head}</thead><tbody>${body}</tbody></table></div><div class="pol-popfoot">${note}<span class="muted">▲ 늘어남 · ▼ 줄어듦 · 최신이 위</span></div>${dong}</div>`;
  }
  HOME_ACTS.polPopUnit = (el, v) => { const p = policyState(); p.popu = v === 'y' ? 'y' : 'm'; if (typeof polViewSave === 'function') polViewSave(); renderMain(); };
  HOME_ACTS.polPopAge = (el, v) => { const p = policyState(); p.popAge = POL_POP_AGES.some(a => a[0] === v) ? v : ''; renderMain(); };
  HOME_ACTS.polPopCopy = () => { const p = policyState(), pop = polPopOk(p.cache.pop); if (!pop) { toast('받은 인구 자료가 없습니다.'); return; } const d = polPopData(polTopicNow(), pop); copyText(R.policyPopTsv(d.table, d.unit, d.age.replace(/\(.*\)/, ''))); };
