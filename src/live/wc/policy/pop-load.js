// GW 비서 · 정책 동향의 인구 받기(행안부 1세 단위 주민등록 인구: 부천시 추이, 경기도 시·군)
// policy/policy.js 에서 옮겼다(파일 길이 기준 600줄). 맨 바깥에서 바로 실행하는 것은 없다. 주소 상수·polFetch·polQs·policyState 는 policy.js 에, 그리기는 pop.js 에 있다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // 행안부 1세 단위 인구(data.go.kr 15097972): 한 달 자료가 전국 행정동 약 3,600행이고 거르기 조건이 없어, 행정기관코드 오름차순인 점을 써서
  // 100행씩 나눈 쪽 가운데 부천시(4119) 행이 든 쪽만 반으로 좁혀 찾는다(한 달에 6~8번, 2026-12-08 재어 봄: 한 번 0.1~0.3초).
  async function polOdPage(key, path, page) {
    const r = await polFetch(POL_OD + path + '?' + polQs({page, perPage: 100, returnType: 'JSON', serviceKey: key}), 'json', 20000);
    if (r.error) return {ok: false, msg: /401|403/.test(r.error) ? "1세 단위 인구 자료 활용신청이 필요합니다(공공데이터포털 '행정안전부_지역별(행정동) 성별 연령별 주민등록 인구수' 오픈 API)." : r.error};
    const body = r.body || {};
    if (!Array.isArray(body.data)) return {ok: false, msg: body.msg || '인구 자료를 조회하지 못했습니다.'};
    return {ok: true, rows: body.data, total: Number(body.totalCount) || 0};
  }
  const polCode = r => String((r && r['행정기관코드']) || '');
  async function polOdRegion(key, path, prefix, maxPages = 5) {
    const lo = prefix.padEnd(10, '0'), hi = String(Number(prefix) + 1).padEnd(10, '0'), got = new Map();
    const get = async pg => { if (!got.has(pg)) got.set(pg, await polOdPage(key, path, pg)); return got.get(pg); };
    const first = await get(1);
    if (!first.ok) return first;
    const pages = Math.max(1, Math.ceil(first.total / 100));
    let lo2 = 1, hi2 = pages; // 마지막 행 코드가 lo 이상인 첫 쪽
    while (lo2 < hi2) { const m = (lo2 + hi2) >> 1, r = await get(m); if (!r.ok) return r; if (polCode(r.rows[r.rows.length - 1]) >= lo) hi2 = m; else lo2 = m + 1; }
    const rows = [];
    for (let pg = lo2; pg <= pages && pg < lo2 + maxPages; pg++) { const r = await get(pg); if (!r.ok) return r; rows.push(...r.rows); if (polCode(r.rows[r.rows.length - 1]) >= hi) break; }
    return {ok: true, rows};
  }
  // 가장 최근 달과 1년 전 같은 달. 결과는 [{ym, total, youth(9~24세), young(19~34세), dongs}] (오래된 달 먼저).
  async function polPopLoad(key) {
    const d = await polFetch(POL_OD_DOC, 'json', 20000);
    if (d.error) return {ok: false, msg: '인구 자료 목록을 조회하지 못했습니다: ' + d.error};
    const months = R.policyOdMonths(d.body);
    if (!months.length) return {ok: false, msg: '인구 자료 목록이 비어 있습니다.'};
    // v1.114: 1년 전 같은 달부터 두 달 간격 7개 달(추이 그림)과 가장 최근 달의 행정동별 인구. 처음·마지막 달이 안 읽히면 실패, 중간 달은 빠져도 된다. 달 4개씩 나눠 받는다.
    const last = months[months.length - 1], yms = R.policyMonths(last.ym, 13), list = [0, 2, 4, 6, 8, 10, 12].map(i => months.find(m => m.ym === yms[i])).filter(Boolean), got = [];
    for (let i = 0; i < list.length; i += 4) got.push(...await Promise.all(list.slice(i, i + 4).map(m => polOdRegion(key, m.path, POL_POP_CODE))));
    const bad = got[0] && !got[0].ok ? got[0] : got[got.length - 1] && !got[got.length - 1].ok ? got[got.length - 1] : null;
    if (bad) return bad;
    const rows = got.map((g, i) => (g.ok ? R.policyPopLegal(g.rows, POL_POP_CODE, i === got.length - 1) : null)).filter(Boolean);
    return rows.length ? {ok: true, bucheon: rows} : {ok: false, msg: '부천시 인구 자료를 찾지 못했습니다.'};
  }
  // v1.133 경기도 시·군 인구: 경기도(코드 41) 행정동 전체를 두 달 간격 7개 달 받아 시·군별로 묶는다(달마다 약 13번 호출). 지역을 바꾸거나 시·군을 비교하거나
  // 연령을 직접 정할 때만 받고(지역 탭의 인구 화면이 열릴 때), 부천시 기본 보기는 이것 없이도 보인다. 7일 동안 다시 받지 않는다. 이 PC에만 저장한다(policyPopG).
  const polPopgFresh = () => { const g = policyState().popg; return !!(g && R.policyPopGOk(g) && g.sig === polSigPopg() && Date.now() - (g.at || 0) < 7 * 86400_000); };
  function polPopgSave() { const g = policyState().popg; try { if (!store.set('policyPopG', g)) store.set('policyPopG', null); } catch { /* 저장 공간이 모자라면 이 화면을 닫을 때까지만 쓴다 */ } }
  function polPopgProgPaint() {
    const el = root.getElementById && root.getElementById('polGProg'), pg = policyState().popgProg;
    if (!el || !pg) return;
    const pct = pg.n ? Math.round(pg.done / pg.n * 100) : 0, html = `<span class="spin" aria-hidden="true"></span><b>경기도 시·군 인구를 받는 중</b> <span class="muted">${esc(pg.done)}/${esc(pg.n || '?')}개 달 · 처음에는 20초쯤 걸립니다</span><span class="pol-track" aria-hidden="true"><i style="width:${pct}%"></i></span>`;
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
  }
  async function polPopgLoad(key, force) {
    const p = policyState();
    if (p.popgBusy) return;
    if (window.BWYFGW_DEMO) { if (!p.popg) { p.popg = polDemoPopg(); } return; }
    if (!key || (!force && polPopgFresh())) return;
    p.popgBusy = 1; p.err.popg = ''; p.popgProg = {done: 0, n: 0};
    const paint = () => { if (S.view === 'policy') renderMain(); };
    try {
      paint();
      const d = await polFetch(POL_OD_DOC, 'json', 20000);
      if (d.error) throw new Error('인구 자료 목록을 조회하지 못했습니다: ' + d.error);
      const months = R.policyOdMonths(d.body);
      if (!months.length) throw new Error('인구 자료 목록이 비어 있습니다.');
      const yms = R.policyMonths(months[months.length - 1].ym, 13), list = [0, 2, 4, 6, 8, 10, 12].map(i => months.find(m => m.ym === yms[i])).filter(Boolean);
      p.popgProg.n = list.length; polPopgProgPaint();
      const got = [];
      for (let i = 0; i < list.length; i += 3) {
        const batch = list.slice(i, i + 3), rs = await Promise.all(batch.map(m => polOdRegion(key, m.path, '41', 10)));
        if (policyState() !== p) return; // 받는 사이 계정이 바뀌었으면 그만둔다
        rs.forEach((g, k) => { got.push({ym: batch[k].ym, g, last: i + k === list.length - 1}); p.popgProg.done++; });
        polPopgProgPaint();
      }
      const first = got[0], lastg = got[got.length - 1], bad = !first.g.ok ? first.g : !lastg.g.ok ? lastg.g : null;
      if (bad) throw new Error(bad.msg || '경기도 인구를 읽지 못했습니다.');
      const parsed = got.filter(x => x.g.ok).map(x => R.policyPopCities(x.g.rows, x.last)), g = R.policyPopGBuild(parsed);
      if (!g.cities['부천시']) throw new Error('경기도 자료에서 부천시를 찾지 못했습니다.');
      p.popg = {...g, sig: polSigPopg(), at: Date.now()};
      polPopgSave();
    } catch (e) { p.err.popg = String((e && e.message) || e); }
    finally { p.popgBusy = 0; paint(); }
  }
  // 지역 탭의 인구 화면이 열렸을 때 필요하면 받는다(경기도 자료가 없거나 오래됐을 때, 부천시 기본 보기 외의 것을 쓸 때).
  function polPopgEnsure() {
    const p = policyState(), k = polKeys().dataGo;
    if (p.popgBusy || p.popgTried || !k || polPopgFresh()) return;
    p.popgTried = true; polPopgLoad(k, false);
  }
