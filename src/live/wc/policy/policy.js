// GW 비서 · 정책 동향(왼쪽 메뉴) (v1.91, 2026-12-08 사용자 요청 '공공데이터·법제처로 지역·청소년·청년 정책 동향을 보는 페이지')
// 국가 공공데이터(열린국회 법률안, 법제처 법령·자치법규, 행안부 주민등록 인구)를 그룹웨어 화면에서 바로 읽어 주제별 흐름을 보여 준다.
// 계산(달별 묶기, 늘어남 판단, 지역 거르기, 인구 집계, 보고서 문단)은 R.policyXxx(policy-model.mjs)에 있고 여기서는 받기·그리기만 한다.
// 그룹웨어 자료를 쓰지 않으며 외부로 보내는 것은 검색어와 사용자가 넣은 공공데이터 인증키뿐이다. 받은 글자는 신뢰하지 않고 esc() 한다.
// 확인하지 못한 범위(키 없음, 호출 실패, 한도 초과)는 0건으로 보이지 않고 '조회 못 함'으로 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const POL_TTL = 6 * 3600_000; // 같은 조건은 6시간 동안 다시 받지 않는다(호출 한도 보호)
  const POL_PAGE_CAP = 10; // 한 낱말당 최대 10쪽(1,000건)
  const POL_ASSEMBLY = 'https://open.assembly.go.kr/portal/openapi/nzmimeepazxkubdpn';
  const POL_LAW = 'https://apis.data.go.kr/1170000/law/';
  const POL_OD = 'https://api.odcloud.kr/api'; // 행안부 1세 단위 인구(자동변환 API)
  const POL_OD_DOC = 'https://infuser.odcloud.kr/oas/docs?namespace=15097972/v1'; // 달별 주소 목록(명세)
  const POL_POP_CODE = '4119'; // 부천시 행정기관코드 앞자리
  const POL_ASM_BASE = 'https://open.assembly.go.kr/portal/openapi/'; // 입법예고·청원·입법조사처 보고서(같은 열린국회 키)
  const POL_TABS = [['all', '전체 최신'], ['bill', '법률안'], ['law', '법령'], ['ordin', '자치법규'], ['rule', '행정규칙'], ['expc', '법령해석'], ['notice', '입법예고'], ['petition', '청원'], ['report', '연구보고서'], ['gov', '정부 발표'], ['benefit', '지원 서비스'], ['ythp', '온통청년'], ['facility', '청소년 시설'], ['cert', '인증 프로그램'], ['field', '현장'], ['stat', '실태조사 통계'], ['survey', '조사 문항'], ['kyci', '상담·활동 통계']];
  const POL_GROUPS = [['모아보기', ['all']], ['국회', ['bill', 'notice', 'petition', 'report']], ['법령', ['law', 'ordin', 'rule', 'expc']], ['정부·지원', ['gov', 'benefit', 'ythp', 'facility', 'cert', 'field']], ['조사', ['survey', 'stat', 'kyci']]];
  const POL_GOV = 'https://apis.data.go.kr/1371000/policyNewsService2/policyNewsList2'; // 정책브리핑 정책뉴스(공공데이터포털 키, 활용신청 자동 승인)
  // 캐시 식별자: 조회 방식을 바꾸면 올려서 다른 PC도 다시 받게 한다. 지원 서비스 b4(v1.114 복지로 추가), 규칙·해석 r1, 인구 od2(v1.114 두 달 → 두 달 간격 7개 달과 행정동).
  const polSigBenefit = t => t.words.concat(t.news || []).join(',') + '|b4';
  const polSigRule = t => t.words.join(',') + '|r1';
  const polSigFac = 'fa2';
  const polSigCert = 'ce1';
  const polStatStale = () => { const c = S.policy && S.policy.cache.statidx; return !c || c.sig !== 'si1' || !Array.isArray(c.list) || Date.now() - (c.at || 0) > 30 * 86400_000; };
  const polSigPop = () => 'od2|' + polPrevYm();
  const polSigPopg = () => 'pg2|' + polPrevYm();
  function policyState() {
    if (!S.policy) {
      const visit = R.policyVisitNext(store.get('policyVisit', null), polYmd8()); // 지난 방문일: 같은 날 다시 열어도 이전 날을 유지한다(새 자료 표시용)
      store.set('policyVisit', visit);
      const last = store.get('policyView', null) || {}; // v1.115: 마지막으로 보던 주제·탭을 이 PC에서 이어 연다(직접 입력 주제는 아래 polApplyView 뒤에 확인)
      S.policy = {topic: R.policyTopic(last.topic, null) ? last.topic : last.topic === 'custom' ? 'custom' : 'youth', custom: null, customOpen: false, tab: POL_TABS.some(t => t[0] === last.tab) ? last.tab : 'all', mode: R.policyModeNorm(last.mode), sort: 'new', popu: last.popu === 'y' ? 'y' : 'm', popAge: last.pa === 'rng' || (typeof last.pa === 'string' && Object.hasOwn(R.POLICY_POP_GROUPS, last.pa)) ? last.pa : '', popSex: last.sx === 'f' || last.sx === 'm' ? last.sx : 'a', popReg: R.policyPopRegionNorm(last.pr), popRange: last.pg && R.policyPopRangeNorm(last.pg.from, last.pg.to) || {from: 10, to: 19}, popCmp: R.policyPopCmpNorm(last.pc, R.policyPopRegionNorm(last.pr)), popSort: 'n', localSub: last.ls === 'found' ? 'found' : 'pop', popg: (g => (R.policyPopGOk(g) ? g : null))(store.get('policyPopG', null)), basket: R.policyBasketClean(store.get('policyBasket', [])), snap: store.get('policySnap', null), region: 'bucheon', more: 20, busy: 0, cache: store.get('policyCache', {}) || {}, err: {}, tried: new Set(), prev: visit.prev, q: '', mon: '', st: '', gt: {}};
      if (typeof polLocal === 'function' && typeof polApplyView === 'function') polApplyView(polLocal()); // 지역·직접 입력 주제는 다른 PC와 맞춘 값으로 시작
      if (S.policy.topic === 'custom' && !(S.policy.custom && S.policy.custom.words)) S.policy.topic = 'youth';
    }
    return S.policy;
  }
  // 캐시 이름: 직접 입력 주제는 기본 주제와 이름이 같아도 섞이지 않게 앞에 '직접:'을 붙인다.
  const polCk = t => (t && t.custom ? '직접:' : '') + (t ? t.label : '');
  // v1.115 마지막으로 본 주제·탭 기억(바뀌었을 때만 쓴다). 주제·탭을 바꾸는 곳(정책 동향 화면, 홈 카드)이 부른다.
  function polViewSave() { const p = S.policy; if (!p) return; const v = {topic: p.topic, tab: p.tab, mode: p.mode, popu: p.popu, pa: p.popAge, sx: p.popSex, pr: p.popReg, pg: p.popRange, pc: p.popCmp, ls: p.localSub}, s = JSON.stringify(v); if (s !== polViewSave.last) { polViewSave.last = s; store.set('policyView', v); } }
  // v1.115 왼쪽 메뉴 숫자: 관심 주제 전체에서 의견 제출이 7일 안에 끝나는 입법예고(같은 법안은 한 번). 받아 둔 목록만 쓰고, 아직 받은 것이 없으면 숫자를 보이지 않는다.
  function policyNavCount() {
    const p = S.policy;
    if (!p) return null;
    const t8 = polYmd8(), seen = new Map();
    for (const [k, c] of Object.entries(p.cache)) if (k.startsWith('notice:') && c && Array.isArray(c.rows)) for (const r of c.rows) if (r.due && R.policyDday(r.due, t8) >= 0 && R.policyDday(r.due, t8) <= 7) seen.set(r.id, R.policyDday(r.due, t8));
    if (!seen.size) return null;
    const soon = Math.min(...seen.values());
    return {n: seen.size, cls: 'ref', tip: `의견 제출이 7일 안에 끝나는 입법예고 ${seen.size}건 (가장 빠른 것 ${R.policyDdayText(soon)})`};
  }
  const polKeys = () => { const k = store.get('policyKeys', {}) || {}; return {dataGo: R.policyKeyClean(k.dataGo), assembly: R.policyKeyClean(k.assembly), youth: R.policyKeyClean(k.youth)}; };
  const polTopicNow = () => { const p = policyState(); return R.policyTopic(p.topic, p.custom) || R.POLICY_TOPICS[0]; };
  const polYmd8 = () => today().replace(/-/g, '');
  const polPrevYm = () => { const t = polYmd8(), y = +t.slice(0, 4), m = +t.slice(4, 6); return m === 1 ? `${y - 1}12` : `${y}${String(m - 1).padStart(2, '0')}`; };

  // v1.123 받을 주제: 기본 여섯은 늘어남 비교의 기준이라 늘 받고, 넓힌 주제·직접 입력은 고른 주제 하나만 더 받는다.
  const polLoadTopics = topic => (R.POLICY_TOPICS.some(t => t.id === topic.id) ? R.POLICY_TOPICS : [...R.POLICY_TOPICS, topic]);
  // 비교표·막대에 올릴 주제(기본 여섯 + 고른 주제 + 이미 받아 둔 넓힌 주제 + 직접 입력)
  const polCompareTopics = p => R.policyCompareTopics(p.topic, p.custom, t => !!p.cache['bill:' + polCk(t)]);
  // v1.123 받기 진행 표시: 처음 여는 사람이 멈춘 것으로 오해하지 않도록 무엇을 받는 중인지, 몇 개 중 몇 개를 받았는지 보인다.
  // 묶음은 캐시 이름 앞부분으로 정한다. 인구 더 받기·표결은 뒤에서 천천히 받는 것이라 세지 않는다.
  const POL_STEPS = [['bill', '국회 법률안'], ['asm', '입법예고·청원·보고서'], ['law', '법령·자치법규'], ['gov', '정부 발표·지원 서비스'], ['fac', '시설·기관'], ['pop', '부천시 인구']];
  const POL_STEP_OF = {bill: 'bill', notice: 'asm', petition: 'asm', report: 'asm', law: 'law', ordin: 'law', ordinAll: 'law', rule: 'law', expc: 'law', benefit: 'gov', govall: 'gov', ythall: 'gov', cert: 'fac', facility: 'fac', 'field:localChild': 'fac', 'field:disabProg': 'fac', 'field:hpCenter': 'fac', pop: 'pop'};
  const polJob = (name, sig, force, job, ttl) => ({name, run: () => polLoadOne(name, sig, force, job, ttl)});
  function polProgInit(jobs) {
    const steps = {}; let n = 0;
    for (const j of jobs) {
      if (typeof j === 'function') continue;
      const id = POL_STEP_OF[String(j.name).split(':')[0]];
      if (!id) continue;
      j.step = id; n++;
      steps[id] = steps[id] || {label: POL_STEPS.find(s => s[0] === id)[1], n: 0, done: 0, fail: 0, run: 0};
      steps[id].n++;
    }
    return {t0: Date.now(), end: 0, n, done: 0, steps, order: POL_STEPS.map(s => s[0]).filter(id => steps[id])};
  }
  function polProgMark(j, phase) {
    const pg = policyState().prog, s = pg && j.step ? pg.steps[j.step] : null;
    if (!s) return;
    if (phase === 'run') { s.run++; return; }
    s.run--; s.done++; pg.done++;
    if (policyState().err[j.name]) s.fail++;
  }
  // 진행 표시 안쪽 글: 화면 전체를 다시 그리지 않고 이 칸만 고친다(글쓰는 중에도 안전).
  function polProgInner(p, big) {
    const pg = p.prog;
    if (!pg || !pg.n) return '';
    const pct = Math.min(100, Math.round(pg.done / pg.n * 100)), sec = Math.max(0, Math.round(((pg.end || Date.now()) - pg.t0) / 1000));
    const track = `<div class="pol-track" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
    if (!big) { const cur = pg.order.map(id => pg.steps[id]).find(s => s.done < s.n); return `<span class="spin" aria-hidden="true"></span><span class="pol-prog-t"><b>최신 자료를 확인하는 중</b>${cur ? ` · ${esc(cur.label)}` : ''} <span class="muted">${esc(pg.done)}/${esc(pg.n)}</span></span>${track}`; }
    const rows = pg.order.map(id => { const s = pg.steps[id], st = s.done >= s.n ? (s.fail ? 'fail' : 'ok') : s.run || s.done ? 'run' : 'wait', tx = {ok: '받음', fail: '일부 못 받음', run: '받는 중', wait: '기다리는 중'}[st]; return `<li class="${st}"><span class="pol-ic" aria-hidden="true">${st === 'ok' ? ic('check') : st === 'fail' ? ic('alert') : st === 'run' ? '<span class="spin"></span>' : ''}</span><span class="pol-st-n">${esc(s.label)}</span><span class="muted">${tx}${st === 'run' && s.n > 1 ? ` ${s.done}/${s.n}` : ''}</span></li>`; }).join('');
    return `<div class="pol-ld-top"><span class="pol-ld-pct">${esc(pct)}%</span><div class="pol-ld-t"><b>'${esc(polTopicNow().label)}' 자료를 받는 중입니다</b><span class="muted">${esc(pg.done)}/${esc(pg.n)}개 받음 · ${esc(sec)}초 지남</span></div></div>${track}<ul class="pol-steps2">${rows}</ul>`;
  }
  function polProgPaint() {
    const el = root.getElementById && root.getElementById('polProg');
    if (!el) return;
    const p = policyState(), html = polProgInner(p, el.classList.contains('big'));
    if (html && el._polH !== html) { el._polH = html; el.innerHTML = html; }
  }

  // 받기: 15초 제한. 실패는 {error} 로 돌려준다(던지지 않음).
  async function polFetch(url, as, ms = 15000) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ac ? setTimeout(() => ac.abort(), ms) : 0;
    try {
      const r = await fetch(url, {signal: ac ? ac.signal : undefined, credentials: 'omit'});
      const body = as === 'json' ? await r.json().catch(() => null) : await r.text();
      if (!r.ok && !(as === 'text' && body)) return {error: `응답 ${r.status}`};
      return {body};
    } catch (e) { return {error: e && e.name === 'AbortError' ? '응답이 늦어 멈췄습니다.' : '연결하지 못했습니다.'}; }
    finally { if (t) clearTimeout(t); }
  }
  const polQs = o => Object.entries(o).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');

  // 열린국회 법률안(22대). 키가 없으면 낱말마다 건수와 최근 5건만 받는다.
  async function polBillsWord(word, key) {
    const size = key ? 100 : 5, rows = [];
    let total = 0;
    for (let page = 1; page <= (key ? POL_PAGE_CAP : 1); page++) {
      const q = {Type: 'json', pIndex: page, pSize: size, AGE: 22, BILL_NAME: word};
      if (key) q.KEY = key;
      const r = await polFetch(POL_ASSEMBLY + '?' + polQs(q), 'json');
      if (r.error) return {ok: false, total: 0, rows: [], msg: r.error};
      const p = R.policyBillsParse(r.body);
      if (!p.ok) return p;
      total = p.total; rows.push(...p.rows);
      if (rows.length >= total || !p.rows.length) break;
    }
    return {ok: true, total, rows, msg: '', capped: !!key && rows.length < total};
  }
  // 법제처 목록(data.go.kr). kind: 'law' | 'ordin'. maxPages 가 0 이면 건수만(1건 호출).
  async function polLawWord(kind, query, key, maxPages) {
    const rows = [];
    let total = 0;
    for (let page = 1; page <= Math.max(1, maxPages); page++) {
      const url = POL_LAW + (kind === 'ordin' ? 'ordinSearchList.do' : 'lawSearchList.do') + '?' + polQs({serviceKey: key, target: kind, query, numOfRows: maxPages ? 100 : 1, pageNo: page});
      const r = await polFetch(url, 'text');
      if (r.error) return {ok: false, total: 0, rows: [], msg: r.error};
      const p = R.policyLawParse(r.body, kind);
      if (!p.ok) return p;
      total = p.total; rows.push(...p.rows);
      if (rows.length >= total || !p.rows.length) break;
    }
    return {ok: true, total, rows, msg: '', capped: rows.length < total};
  }
  // 행안부 1세 단위 인구(data.go.kr 15097972): 한 달 자료가 전국 행정동 약 3,600행이고 거르기 조건이 없어, 행정기관코드 오름차순인 점을 써서
  // 100행씩 나눈 쪽 가운데 부천시(4119) 행이 든 쪽만 반으로 좁혀 찾는다(한 달에 6~8번, 2026-12-08 재어 봄: 한 번 0.1~0.3초).
  async function polOdPage(key, path, page) {
    const r = await polFetch(POL_OD + path + '?' + polQs({page, perPage: 100, returnType: 'JSON', serviceKey: key}), 'json', 20000);
    if (r.error) return {ok: false, msg: /401|403/.test(r.error) ? "1세 단위 인구 자료 활용신청이 필요합니다(공공데이터포털 '행정안전부_지역별(행정동) 성별 연령별 주민등록 인구수' 오픈 API)." : r.error};
    const body = r.body || {};
    if (!Array.isArray(body.data)) return {ok: false, msg: body.msg || '인구 자료를 읽지 못했습니다.'};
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
    if (d.error) return {ok: false, msg: '인구 자료 목록을 읽지 못했습니다: ' + d.error};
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
      if (d.error) throw new Error('인구 자료 목록을 읽지 못했습니다: ' + d.error);
      const months = R.policyOdMonths(d.body);
      if (!months.length) throw new Error('인구 자료 목록이 비어 있습니다.');
      const yms = R.policyMonths(months[months.length - 1].ym, 13), list = [0, 2, 4, 6, 8, 10, 12].map(i => months.find(m => m.ym === yms[i])).filter(Boolean);
      p.popgProg.n = list.length; polPopgProgPaint();
      const got = [];
      for (let i = 0; i < list.length; i += 3) {
        const batch = list.slice(i, i + 3), rs = await Promise.all(batch.map(m => polOdRegion(key, m.path, '41', 10)));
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
  // v1.108 정책 피드. 낱말마다 받아 합친다(같은 id 한 번). 입법예고·청원은 열린국회 키가 있어야 전체가 온다(키 없이는 5건뿐이라 받지 않는다).
  async function polAsmFeed(kind, word, key) {
    const f = R.POLICY_FEEDS[kind], q = {KEY: key, Type: 'json', pIndex: 1, pSize: 100};
    if (kind === 'report') q.BOOKNM = word; else { q.BILL_NAME = word; if (kind === 'petition') q.AGE = 22; }
    const r = await polFetch(POL_ASM_BASE + f.code + '?' + polQs(q), 'json');
    if (r.error) return {ok: false, rows: [], msg: r.error};
    const p = R.policyAsmParse(r.body, f.code);
    return p.ok ? {ok: true, total: p.total, rows: R.policyFeedRows(kind, p.rows), capped: p.total > p.rows.length} : p;
  }
  // 정책브리핑 정책뉴스는 한 번에 3일까지만 받을 수 있다(THREE_DAYS_OVER_ERROR). 최근 30일을 3일씩 10번 받아 주제와 상관없이 한 묶음('govall')으로 두고, 주제는 보일 때 거른다.
  async function polGovAll(key) {
    const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, ''), end = Date.now() + 9 * 3600_000, parts = [];
    for (let k = 0; k < 10; k++) { const e = new Date(end - k * 3 * 86400_000), s = new Date(e.getTime() - 2 * 86400_000); parts.push(polFetch(POL_GOV + '?' + polQs({serviceKey: key, startDate: ymd(s), endDate: ymd(e)}), 'text', 20000)); }
    const got = await Promise.all(parts), bad = got.find(x => x.error);
    if (bad) return {ok: false, rows: [], msg: bad.error};
    const lists = got.map(g => R.policyGovParse(g.body, [])), fail = lists.find(x => !x.ok);
    return fail ? {ok: false, rows: [], msg: fail.msg} : {ok: true, rows: R.policyMerge(lists.map(x => x.rows)).slice(0, 900).map(r => ({id: r.id, name: r.name, sum: r.sum, date: r.date, sub: r.sub, url: r.url}))};
  }
  // 정부24 공공서비스(혜택): 서비스 이름에 주제 낱말이 든 것. 낱말마다 한 번(100건)씩 받아 합친다. 온통청년은 그룹웨어 출처에서 직접 호출이 막혀 있어(CORS 403) 청년 정책은 이 목록으로 본다.
  async function polGov24Feed(topic, key) {
    const one = async (word, page) => {
      const r = await polFetch(POL_OD + '/gov24/v3/serviceList?' + polQs({page, perPage: 100, returnType: 'JSON', serviceKey: key, 'cond[서비스명::LIKE]': word}), 'json', 20000);
      return r.error ? {ok: false, rows: [], msg: /401|403/.test(r.error) ? "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인)." : r.error} : R.policyBenefitParse(r.body);
    };
    // 낱말마다 첫 쪽을 받고, 더 있으면 최대 5쪽(500건)까지. 전국 지자체 것이 많이 섞여 오므로 부천시·경기도·중앙행정기관만 남긴다.
    const words = topic.words.concat(topic.news || []).slice(0, 4);
    const firsts = await Promise.all([...words, '부천'].map(w => one(w, 1))), bad = firsts.find(x => !x.ok);
    if (bad) return bad;
    const more = [];
    firsts.slice(0, -1).forEach((f, i) => { for (let pg = 2; pg <= Math.min(5, Math.ceil(f.total / 100)); pg++) more.push(one(words[i], pg)); });
    const rest = await Promise.all(more), lists = firsts.slice(0, -1).concat(rest).filter(x => x.ok).map(x => x.rows);
    const local = R.policyBenefitScope(firsts[firsts.length - 1].rows, words);
    return {ok: true, rows: R.policyBenefitScope(lists.flat().concat(local), [])};
  }
  // 복지로 복지서비스(한국사회보장정보원 15108347 지자체·15090532 중앙부처, 같은 공공데이터 키): 부천시 지자체복지서비스 전부(sggNm 거르기, 2026-12-10 실측 14건) + 경기도 제목 검색 + 중앙부처 낱말 검색. 쪽당 100건.
  // 경기도 검색에는 시·군 것이 섞여 오므로 범위 거르기(policyBenefitScope)에서 도 단위만 남는다. 한 곳이 막혀도 나머지는 쓴다.
  async function polWelfareFeed(topic, key) {
    const B = 'https://apis.data.go.kr/B554287/', L = B + 'LocalGovernmentWelfareInformations/LcgvWelfarelist', C = B + 'NationalWelfareInformationsV001/NationalWelfarelistV001';
    const one = async (kind, q) => { const r = await polFetch((kind === 'central' ? C : L) + '?' + polQs({serviceKey: key, pageNo: 1, numOfRows: 100, ...(kind === 'central' ? {callTp: 'L'} : {}), ...q}), 'text', 20000); return r.error ? {ok: false, total: 0, rows: [], msg: r.error} : R.policyWelfareParse(r.body, kind); };
    const words = topic.words.concat(topic.news || []).slice(0, 4);
    const got = await Promise.all([one('local', {sggNm: '부천시'}), ...words.map(w => one('local', {ctpvNm: '경기도', srchKeyCode: '001', searchWrd: w})), ...words.map(w => one('central', {srchKeyCode: '003', searchWrd: w}))]);
    const good = got.filter(x => x.ok), bad = got.find(x => !x.ok);
    return {fail: !good.length, msg: bad ? bad.msg : '', rows: good.flatMap(x => x.rows)};
  }
  // v1.171 온통청년 청년정책: 그룹웨어 화면에서는 CORS 로 막혀 확장(GW 비서 도우미)이 대신 받아 부천 거주자용만 돌려준다. 확장이 예전 판이면(data-bwyfgw-youth 표시 없음) 받지 않고 안내한다.
  const polYouthExtOk = () => window.document.documentElement.getAttribute('data-bwyfgw-youth') === '1';
  function polYouthExt(key, test, ms = 60000) {
    return new Promise(resolve => {
      const id = 'yt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      let timer, finished = false, tentative = null;
      const done = r => { if (finished) return; finished = true; clearTimeout(timer); window.removeEventListener('message', on); resolve(r); };
      const on = ev => {
        const m = ev.data;
        if (ev.source !== window || !m || m.bwyfgw !== 'youth-reply' || m.id !== id || m.type !== 'result') return;
        if (m.error === 'no-extension' && !tentative) { tentative = m; setTimeout(() => done(tentative), 600); return; }
        done(m);
      };
      window.addEventListener('message', on);
      timer = setTimeout(() => done({ok: false, error: 'timeout'}), ms);
      window.postMessage({bwyfgw: 'youth-read', id, key, test: !!test}, window.location.origin);
    });
  }
  async function polYouthAll(key, test = false) {
    if (!polYouthExtOk()) return {ok: false, rows: [], msg: '확장 프로그램이 예전 판이라 온통청년을 받을 수 없습니다. GW 비서 확장을 최신 판으로 바꿔 주세요.'};
    const r = R.policyYouthParse(await polYouthExt(key, test));
    if (!r.ok || test) return r;
    const t8 = polYmd8();
    return {ok: true, total: r.total, rows: R.policyFeedSort('ythp', r.rows, t8).map(x => ({id: x.id, name: x.name, sum: x.sum, kw: x.kw, org: x.org, rank: x.rank, due: x.due, date: x.date, sub: x.sub, url: x.url}))};
  }
  async function polBenefitFeed(topic, key) {
    const [g, w] = await Promise.all([polGov24Feed(topic, key), polWelfareFeed(topic, key)]);
    if (!g.ok && w.fail) return g;
    const words = topic.words.concat(topic.news || []).slice(0, 4);
    const rows = R.policyBenefitScope((g.ok ? g.rows : []).concat(R.policyBenefitScope(w.rows, words)), []);
    const notes = [!g.ok && '정부24 공공서비스: ' + g.msg, w.fail && '복지로 복지서비스: ' + w.msg].filter(Boolean);
    return {ok: true, capped: false, notes, rows: rows.slice(0, 300).map(r => ({id: r.id, name: r.name, org: r.org, orgType: r.orgType, due: r.due, sum: r.sum, date: r.date, sub: r.sub, url: r.url, rank: r.rank}))};
  }
  // 법제처 행정규칙(고시·훈령·예규)·법령해석례: 낱말마다 최대 3쪽(300건). 이름·안건명 검색이라 주제 낱말이 든 것만 온다.
  async function polRuleFeed(kind, words, key) {
    const parts = await Promise.all(words.map(async w => {
      const rows = [];
      let total = 0;
      for (let page = 1; page <= 3; page++) {
        const r = await polFetch(POL_LAW + (kind === 'expc' ? 'expcSearchList.do' : 'admrulSearchList.do') + '?' + polQs({serviceKey: key, target: kind, query: w, numOfRows: 100, pageNo: page}), 'text');
        if (r.error) return {ok: false, rows: [], msg: r.error};
        const p = R.policyRuleParse(r.body, kind);
        if (!p.ok) return p;
        total = p.total; rows.push(...p.rows);
        if (rows.length >= total || !p.rows.length) break;
      }
      return {ok: true, rows, capped: rows.length < total};
    }));
    const bad = parts.find(x => !x.ok);
    return bad || {ok: true, capped: parts.some(x => x.capped), rows: R.policyMerge(parts.map(x => x.rows))};
  }
  // 청소년정책연구원 조사 문항 검색(공공데이터포털 15154907). 결과는 이 화면에서만 들고 있고 저장하지 않는다.
  async function polSurveyLoad(kw) {
    const p = policyState(), key = polKeys().dataGo, word = String(kw || '').replace(/[<>"'\x60&;]/g, ' ').trim().slice(0, 30);
    if (!word) return;
    p.sv = {kw: word, busy: true, rows: null, total: 0, err: '', at: 0};
    if (S.view === 'policy') renderMain();
    if (window.BWYFGW_DEMO) { p.sv = {kw: word, busy: false, rows: [2020, 2018, 2011].map((y, i) => ({id: 'S' + i, name: word + ' 예시 문항 ' + (i + 1), year: y, sub: '한국아동·청소년패널조사 · 중1 · 예시-분류', url: ''})), total: 3, err: '', at: Date.now()}; if (S.view === 'policy') renderMain(); return; }
    const r = await polFetch('https://apis.data.go.kr/B551923/apiAoePlcyRscrWholInfo/AoePlcyRscrWholInfo?' + polQs({serviceKey: key, pageNo: 1, numOfRows: 100, _type: 'json', searchKeyword: word}), 'json', 20000);
    const q = r.error ? {ok: false, msg: r.error} : R.policySurveyParse(r.body);
    if (p.sv && p.sv.kw === word) p.sv = {kw: word, busy: false, rows: q.ok ? q.rows : null, total: q.total || 0, err: q.ok ? '' : q.msg, at: Date.now()};
    if (S.view === 'policy') renderMain();
  }
  // 피드 묶음 읽기: 정부 발표는 'govall' 에서 주제로 거른다.
  const polFeedCache = (kind, topic) => { const p = policyState(), c = kind === 'gov' ? p.cache.govall : kind === 'ythp' ? p.cache.ythall : p.cache[kind + ':' + polCk(topic)]; return c ? (kind === 'gov' ? {...c, rows: R.policyGovFilter(c.rows, topic.news || topic.words)} : kind === 'ythp' ? {...c, rows: R.policyYouthScope(c.rows, topic.words.concat(topic.news || []), topic.id === 'young')} : c) : null; };
  // 홈 뉴스 카드용: 받아 둔 정책브리핑 발표를 주제로 거른 뉴스 줄(받아 둔 것이 없으면 null). v1.143
  function policyGovNews(topic) {
    const c = policyState().cache.govall;
    if (!c || !Array.isArray(c.rows) || !topic) return null;
    return R.outlookNewsFromGov(R.policyGovFilter(c.rows, topic.news || topic.words), 10);
  }
  const polFeedErr = (kind, topic) => policyState().err[kind === 'gov' ? 'govall' : kind === 'ythp' ? 'ythall' : kind + ':' + polCk(topic)];
  const polTrimBill = r => ({id: r.id, name: r.name, date: r.date, committee: r.committee, result: r.result});
  const polTrimLaw = r => ({id: r.id, name: r.name, date: r.date, change: r.change, org: r.org, type: r.type});
  function polCacheSave() {
    const p = policyState();
    // 저장 공간이 모자라면 목록을 자르지 않는다(자르면 건수·달별 추이·늘어남이 틀어진다). 작은 인구만 남기고 나머지는 이 화면에서만 쓴다.
    if (!store.set('policyCache', p.cache)) store.set('policyCache', p.cache.pop ? {pop: p.cache.pop} : {});
  }
  // 한 묶음 받기: sig 가 같고 6시간 안이면 건너뛴다. force 면 다시 받는다.
  async function polLoadOne(name, sig, force, job, ttl = POL_TTL) {
    const p = policyState(), now = Date.now();
    if (!force && R.policyFresh(p.cache[name], sig, now, ttl)) return;
    p.err[name] = '';
    const r = await job();
    if (r && r.ok) { p.cache[name] = {...r, sig, at: Date.now()}; polCacheSave(); }
    else p.err[name] = (r && r.msg) || '읽지 못했습니다.';
  }
  async function policyLoad(force = false) {
    const p = policyState();
    if (p.busy) { if (force) p.again = true; return; }
    if (window.BWYFGW_DEMO) { p.tried.add(polTrySig()); polDemo(); if (S.view === 'policy') renderMain(); else if (S.view === 'home' && typeof homeInfoRefresh === 'function') homeInfoRefresh(); if (typeof renderNav === 'function') renderNav(); return; }
    const keys = polKeys(), topic = polTopicNow(), region = R.POLICY_REGIONS.find(r => r.id === p.region) || R.POLICY_REGIONS[0];
    p.tried.add(polTrySig());
    p.busy = 1;
    const jobs = [];
    // 법률안: 늘어난 주제를 고르려면 기본 주제 모두가 필요하다(+ 직접 입력 주제)
    for (const t of polLoadTopics(topic)) {
      jobs.push(polJob('bill:' + polCk(t), `${t.words.join(',')}|${keys.assembly ? 'k' : '-'}`, force, async () => {
        const parts = await Promise.all(t.words.map(w => polBillsWord(w, keys.assembly)));
        const bad = parts.find(x => !x.ok);
        if (bad) return bad;
        const rows = R.policyMerge(parts.map(x => x.rows)).map(polTrimBill);
        return {ok: true, full: !!keys.assembly, total: keys.assembly ? rows.length : parts.reduce((a, x) => a + x.total, 0), approx: !keys.assembly && t.words.length > 1, capped: parts.some(x => x.capped), rows};
      }));
    }
    // v1.108 정책 피드(현재 주제만): 입법예고·청원·입법조사처 보고서는 열린국회 키, 정부 발표(정책뉴스)는 공공데이터 키
    if (keys.assembly) for (const kind of ['notice', 'petition', 'report']) jobs.push(polJob(kind + ':' + polCk(topic), topic.words.join(',') + '|f1', force, async () => {
      const parts = await Promise.all(topic.words.map(w => polAsmFeed(kind, w, keys.assembly))), bad = parts.find(x => !x.ok);
      return bad || {ok: true, capped: parts.some(x => x.capped), rows: R.policyMerge(parts.map(x => x.rows))};
    }, kind === 'notice' ? 3600_000 : POL_TTL));
    if (keys.dataGo) jobs.push(polJob('benefit:' + polCk(topic), polSigBenefit(topic), force, () => polBenefitFeed(topic, keys.dataGo), POL_TTL));
    if (keys.youth) jobs.push(polJob('ythall', 'y1|' + polYmd8(), force, () => polYouthAll(keys.youth), POL_TTL));
    // v1.144 대상별 탭: 청소년 시설·인증은 청소년 주제에서만 받는다(다른 주제는 약 30쪽 호출을 아낀다). 다른 주제는 그 주제의 현장 공공데이터만 받는다.
    if (keys.dataGo && topic.id === 'youth' && typeof polCertLoad === 'function') jobs.push(polJob('cert', polSigCert, force, () => polCertLoad(keys.dataGo), 6 * 3600_000));
    if (keys.dataGo && topic.id === 'youth' && typeof polFacilityLoad === 'function') jobs.push(polJob('facility', polSigFac, force, () => polFacilityLoad(keys.dataGo), 24 * 3600_000));
    if (keys.dataGo && typeof polFieldLoad === 'function') { const ff = R.policyFieldFor(topic.id, topic.words); for (const id of (ff && ff.live) || []) jobs.push(polJob('field:' + id, POL_FIELD_SIG + '|' + id, force, () => polFieldLoad(id, keys.dataGo), 12 * 3600_000)); }
    if (keys.assembly && typeof polVoteLoad === 'function') jobs.push(async () => { if (p.vote && !force) return; const r = await polVoteLoad(keys.assembly); if (r.ok) p.vote = r.map; });
    if (keys.dataGo) for (const kind of ['rule', 'expc']) jobs.push(polJob(kind + ':' + polCk(topic), polSigRule(topic), force, () => polRuleFeed(kind === 'expc' ? 'expc' : 'admrul', topic.words, keys.dataGo), POL_TTL));
    if (keys.dataGo) jobs.push(polJob('govall', 'f2', force, () => polGovAll(keys.dataGo), 3600_000));
    if (keys.dataGo) {
      jobs.push(polJob('law:' + polCk(topic), topic.words.join(','), force, async () => {
        const parts = await Promise.all(topic.words.map(w => polLawWord('law', w, keys.dataGo, 5)));
        const bad = parts.find(x => !x.ok);
        return bad || {ok: true, rows: R.policyMerge(parts.map(x => x.rows)).map(polTrimLaw), capped: parts.some(x => x.capped)};
      }));
      jobs.push(polJob('ordin:' + region.id + ':' + polCk(topic), topic.words.join(','), force, async () => {
        const parts = await Promise.all(topic.words.map(w => polLawWord('ordin', region.prefix + ' ' + w, keys.dataGo, 5)));
        const bad = parts.find(x => !x.ok);
        return bad || {ok: true, rows: R.policyRegionRows(R.policyMerge(parts.map(x => x.rows)), region.id).map(polTrimLaw), capped: parts.some(x => x.capped)};
      }));
      jobs.push(polJob('ordinAll:' + polCk(topic), topic.words.join(','), force, async () => {
        const parts = await Promise.all(topic.words.map(w => polLawWord('ordin', w, keys.dataGo, 0)));
        const bad = parts.find(x => !x.ok);
        return bad || {ok: true, total: parts.reduce((a, x) => a + x.total, 0), approx: topic.words.length > 1, rows: []};
      }));
      jobs.push(polJob('pop', polSigPop(), force, () => polPopLoad(keys.dataGo), 7 * 86400_000)); // 인구는 달마다 바뀌므로(sig = 지난달) 일주일 동안 다시 받지 않는다
    }
    if (keys.dataGo && typeof polPopxLoad === 'function') jobs.push(() => polPopxLoad(keys.dataGo, force)); // 인구 더 받기(월별 24개 달·연도별)는 가장 마지막에, 뒤에서 천천히
    // v1.123 지금 보는 주제의 법률안·입법예고·정부 발표·법령을 먼저 받는다(첫 화면이 빨리 채워지도록). 받기 순서만 바뀌고 받는 것은 같다.
    const prio = j => { const n = typeof j === 'function' ? '' : j.name, ck = polCk(topic); return n === 'bill:' + ck ? 0 : n === 'notice:' + ck || n === 'govall' || n === 'law:' + ck ? 1 : typeof j === 'function' ? 3 : 2; };
    jobs.sort((a, b) => prio(a) - prio(b));
    p.prog = polProgInit(jobs);
    p.progTimer = setInterval(polProgPaint, 1000);
    // 동시에 3개까지
    let i = 0, lastPaint = Date.now();
    const policyPaint = () => { if (S.view === 'policy') renderMain(); else if (S.view === 'home' && typeof homeInfoRefresh === 'function') homeInfoRefresh(); if (typeof renderNav === 'function') renderNav(); /* 왼쪽 메뉴의 마감 임박 숫자 */ };
    const typing = () => { const a = root.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
    try {
      policyPaint();
      await Promise.all(Array.from({length: 3}, async () => {
        while (i < jobs.length) {
          const j = jobs[i++];
          try { if (typeof j === 'function') await j(); else { polProgMark(j, 'run'); polProgPaint(); await j.run(); } } catch { /* 한 묶음 실패는 그 칸에만 보인다 */ }
          if (typeof j !== 'function') {
            polProgMark(j, 'done');
            // 화면 전체는 3초에 한 번까지만 다시 그린다. 글을 쓰는 중이면 건너뛰고 진행 표시만 고친다.
            if (S.view === 'policy' && !typing() && Date.now() - lastPaint > 3000) { lastPaint = Date.now(); policyPaint(); } else polProgPaint();
          }
        }
      }));
    }
    finally { p.busy = 0; clearInterval(p.progTimer); p.progTimer = 0; if (p.prog) p.prog.end = Date.now(); }
    if (p.again) { p.again = false; policyLoad(true); return; }
    policyPaint();
  }
  // 자동으로 받기는 같은 조건(주제·지역·키 유무)에서 한 번만 한다. 실패해도 되풀이하지 않고 [새로 받기]를 기다린다.
  const polTrySig = () => { const p = policyState(), k = polKeys(), t = polTopicNow(); return [t.label, t.words.join(','), p.region, k.dataGo ? 'd' : '-', k.assembly ? 'a' : '-'].join('|'); };
  // 둘러보기용 지어낸 경기도 시·군 인구(결정된 값이라 시험이 같은 값을 본다)
  function polDemoPopg() {
    const yms = R.policyMonths(polPrevYm(), 13), picks = [0, 2, 4, 6, 8, 10, 12].map(i => yms[i]), shape = a => Math.round(900 * Math.exp(-(((a - 40) / 24) ** 2)) + 120 + (a < 20 ? 150 : 0));
    const cities = {}, dongs = {};
    R.POLICY_POP_REGIONS.forEach((r, i) => {
      const scale = 0.6 + ((i * 7) % 11) / 8, trend = (((i * 5) % 9) - 4) / 400;
      const rows = picks.map((ym, k) => { const ages = Array.from({length: 111}, (_, a) => Math.round(shape(a) * scale * (1 + trend * (k - 6)))); const fem = ages.map((n, a) => Math.round(n * (a < 60 ? 0.49 : a < 80 ? 0.56 : 0.68))); return {ym, total: ages.reduce((x, y) => x + y, 0), a: R.policyPopAgesPack(ages), f: R.policyPopAgesPack(fem)}; });
      cities[r.name] = {code: r.code, rows};
      const base = R.policyPopAgesUnpack(rows[rows.length - 1].a), nd = 6 + (i % 5), w = Array.from({length: nd}, (_, j) => 1 + ((j * 3) % nd) / nd), W = w.reduce((x, y) => x + y, 0);
      dongs[r.name] = w.map((wj, j) => { const ages = base.map(n => Math.round(n * wj / W)), fem = ages.map((n, a) => Math.round(n * (a < 60 ? 0.49 : a < 80 ? 0.56 : 0.68))); return {f: R.policyPopAgesPack(fem), n: `${r.name === '부천시' ? '' : r.name + ' '}예시${j + 1}동`, t: ages.reduce((x, y) => x + y, 0), a: R.policyPopAgesPack(ages)}; });
    });
    return {v: 2, yms: picks, cities, dongs, sig: polSigPopg(), at: Date.now()};
  }
  // 둘러보기(데모): 지어낸 자료만 쓴다. 바깥에 호출하지 않는다.
  function polDemo() {
    const p = policyState(), cur = polTopicNow();
    // v1.144 현장 탭 둘러보기 자료: 이 주제의 공공데이터 표(지어낸 것)와, 마지막 자료는 '활용신청 필요' 상태를 보인다.
    { const ff = R.policyFieldFor(cur.id, cur.words), mkRow = (name, type, sgg, extra) => ({name, type, ctpv: '경기도', sgg, addr: '경기도 ' + sgg + ' 예시로 ' + (name.length + 3), tel: '0320000000', cap: null, now: null, staff: null, date: '20261101', lat: null, lon: null, note: '', ...extra});
      ((ff && ff.live) || []).forEach((id, i, a) => { if (id === 'hpCenter') { p.err['field:' + id] = "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인)."; return; } if (!p.cache['field:' + id]) p.cache['field:' + id] = {ok: true, at: Date.now(), sig: 'demo', notes: [], total: 3, rows: [mkRow('예시 ' + R.POLICY_LIVE[id].name + ' 가', '법인', '부천시', {cap: 29, now: 25, staff: 3}), mkRow('예시 ' + R.POLICY_LIVE[id].name + ' 나', '개인', '부천시', {cap: 30, now: 30, staff: 4}), mkRow('예시 ' + R.POLICY_LIVE[id].name + ' 다', '법인', '시흥시', {cap: 20, now: 18, staff: 2})]}; }); }
    if (p.cache.demo && p.cache['bill:' + polCk(cur)]) return;
    const end = polPrevYm(), months = R.policyMonths(end, 12), mk = (n, f) => Array.from({length: n}, (_, i) => f(i));
    const day = (i, k) => months[(i * 7 + k) % 12] + String(1 + (i * 5) % 27).padStart(2, '0');
    const topics = polLoadTopics(cur);
    for (const [ti, t] of topics.entries()) {
      const n = [42, 30, 24, 60, 18][ti] || 12;
      p.cache['bill:' + polCk(t)] = {ok: true, full: true, total: n, at: Date.now(), sig: 'demo', rows: R.policyMerge([mk(n, i => ({id: `D${ti}-${i}`, name: `${t.words[0]} 예시 지원법 일부개정법률안`, date: ti === 4 && i < 9 ? months[11 - (i % 3)] + '10' : day(i, ti), committee: i % 3 ? '예시위원회' : '다른예시위원회', result: i % 7 === 0 ? '수정가결' : i % 4 === 0 ? '대안반영폐기' : ''}))])};
    }
    for (const t of topics) {
      p.cache['law:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: mk(6, i => ({id: 'L' + i, name: `${t.words[0]} 예시 기본법${i ? ' 시행령' : ''}`, date: day(i, 3), change: i % 2 ? '일부개정' : '타법개정', org: '예시부', type: i ? '대통령령' : '법률'}))};
      for (const r of R.POLICY_REGIONS) p.cache['ordin:' + r.id + ':' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: mk(5, i => ({id: 'O' + i, name: `${r.prefix} ${t.words[0]} 예시 조례`, date: day(i, 5), change: '일부개정', org: r.id === 'gyeonggi' ? '경기도' : '경기도 부천시', type: '조례'}))};
      p.cache['ordinAll:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', total: 1234, rows: []};
    }
    p.cache.facility = {ok: true, at: Date.now(), sig: 'demo', notes: [], rows: [['예시청소년센터', '수련관', true, 300], ['예시문화의집', '문화의집', true, 200], ['예시청소년수련원', '수련원', false, 120]].map(([name, type, ours, cap]) => ({id: name + '|부천시', name, type, own: '시립', pub: '공공', op: ours ? '(재)부천여성청소년재단' : '예시단체', mode: '위탁', sgg: '부천시', ctpv: '경기', addr: '경기도 부천시 예시로 1', tel: '0320000000', fax: '0320000001', hours: '화-토 09:00~21:00', hol: '월/공휴일', park: '가능', lat: 37.49, lon: 126.76, url: ours ? 'https://www.w3.org/youth' : '', cap, stay: 0, since: '20100101', ours})).concat([{id: '예시경기시설|수원시', name: '예시경기시설', type: '수련관', own: '시립', pub: '공공', op: '예시단체', mode: '위탁', sgg: '수원시', ctpv: '경기', addr: '경기도 수원시 예시로 2', tel: '', cap: 100, stay: 0, since: '', ours: false}]), act: {'예시청소년센터': {n: 22, cert: 2, grade: '우수', yr: '2025', det: {건축: 'A', 소방: '적합'}, names: ['예시 체험 활동 가', '예시 체험 활동 나']}, '예시문화의집': {n: 11, cert: 0, grade: '우수', yr: '2025', det: {}, names: []}}};
    p.cache.cert = {ok: true, at: Date.now(), sig: 'ce1', notes: [], total: {bucheon: 3, gyeonggi: 4}, bucheon: [['예시청소년센터', '예시 업사이클링 체험', 0], ['예시문화의집', '예시 코딩 캠프', 10000], ['예시청소년센터', '예시 기후 행동 프로젝트', 0]].map(([org, name, price], i) => ({id: 'C' + i, name, org, price, target: '초(15명)중(10명)', date: R.policyMonths(polPrevYm(), 2)[1] + String(10 + i)})), gyeonggi: ['가', '나', '다', '라'].map((o, i) => ({id: 'G' + i, name: `예시 경기 프로그램 ${o}`, org: `예시${o}수련관`, price: 5000 * i, target: '중(20명)', date: R.policyMonths(polPrevYm(), 2)[1] + String(20 + i)}))};
    p.cache.statidx = {ok: true, at: Date.now(), sig: 'si1', year: '2020', list: [['예시 만족도', 60], ['예시 스트레스', 40], ['예시 학업중단 사유', 80]]};
    const dayN = k => new Date(Date.now() + 9 * 3600_000 + k * 86400_000).toISOString().slice(0, 10).replace(/-/g, '');
    for (const t of topics) {
      p.cache['notice:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [2, 6, 13, 20].map((k, i) => ({id: 'N' + i, name: `${t.words[0]} 예시 지원에 관한 법률안`, date: dayN(k), due: dayN(k), sub: '예시위원회 · 예시의원 등 10인 · 의원', url: ''}))};
      p.cache['petition:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [3, 20, 41].map((k, i) => ({id: 'P' + i, name: `${t.words[0]} 예시 보호 강화에 관한 청원`, date: dayN(-k), sub: '예시위원회 · 예시의원 소개', url: ''}))};
      p.cache['report:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [8, 40, 95].map((k, i) => ({id: 'R' + i, name: `${t.words[0]} 정책의 쟁점과 개선 과제 예시`, date: dayN(-k), sub: '국회입법조사처 · 이슈와 논점', url: ''}))};
    }
    for (const t of topics) p.cache['benefit:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [2, 9, 30].map((k, i) => ({id: 'B' + i, name: `${t.words[0]} 예시 지원금`, sum: `${t.words[0]} 예시 대상 · 소득 기준 예시`, date: dayN(-k), sub: i === 0 ? '경기도 부천시 예시과 · 청소년 · 현금지급 1회성 · 복지로' : '예시부 · 현금 · 상시신청', url: '', rank: i}))};
    p.cache.ythall = {ok: true, at: Date.now(), sig: 'demo', rows: [['소사청년공간 소사로움 운영', 0, '경기도 부천시'], ['경기 청년 사다리 프로그램', 1, '경기도 청년기회과'], ['청년도약계좌', 2, '금융위원회'], ['청년 면접수당', 2, '고용노동부']].map(([name, rank, org], i) => ({id: 'Y' + i, name, sum: '예시 청년정책 설명', kw: topics.map(x => x.words[0]).join(','), org, rank, due: i === 1 ? dayN(12) : '', date: dayN(-i - 1), sub: `${org} · 일자리 · 만 19~34세 · ${i === 1 ? '신청 ~' + R.policyDateText(dayN(12)) : '상시·기간 별도'}`, url: ''}))};
    p.cache.govall = {ok: true, at: Date.now(), sig: 'demo', rows: topics.flatMap((t, ti) => [1, 3, 6].map((k, i) => ({id: 'G' + ti + i, name: `${(t.news || t.words)[0]} 지원 확대 예시 발표`, date: dayN(-k - ti), sub: '예시부', url: 'https://sysmetrix.github.io/groupware/'})))};
    for (const t of topics) for (const [kind, nm, sub] of [['rule', '예시 운영 고시', '예시부고시 · 예시부 · 일부개정'], ['expc', '예시 시설 위탁 여부 질의', '경기도 예시시 질의 · 법제처 회신 · 26-0001']]) p.cache[kind + ':' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [5, 40, 120, 300].map((k, i) => ({id: kind + i, name: `${t.words[0]} ${nm} ${i + 1}`, date: dayN(-k), sub, url: ''}))};
    const m26 = R.policyMonths(polPrevYm(), 26), fx = k => ({total: 765000 + (25 - k) * 500, youth: 118000 + (25 - k) * 230, young: 171000 + (25 - k) * 280}), dongNames = ['예시1동', '예시2동', '예시3동', '예시4동', '예시5동', '예시6동', '예시7동', '예시8동', '예시9동'];
    p.cache.pop = {ok: true, at: Date.now(), sig: 'demo', bucheon: [13, 15, 17, 19, 21, 23, 25].map(k => ({ym: m26[k], ...fx(k), dongs: 37, ...(k === 25 ? {dl: dongNames.map((n, j) => ({n, y: 5200 - j * 380, g: 7400 - j * 520, t: 30000 - j * 1800}))} : {})}))};
    { const ms = {}; m26.forEach((ym, k) => { ms[ym] = fx(k); }); for (const y of [2022, 2023]) ms[y + '12'] = {total: 790000 - (2025 - y) * 6000, youth: 128000 - (2025 - y) * 5200, young: 180000 - (2025 - y) * 4300}; p.cache.popx = {ok: true, at: Date.now(), sig: 'px1|' + polPrevYm(), months: ms, total: 0, done: 0, fail: 0}; }
    if (!p.popg) p.popg = polDemoPopg();
    p.cache.demo = {at: Date.now()};
  }

  // ---------- 그리기 ----------
  // 인구 카드: 청소년은 10대, 청년은 20대, 그 밖의 주제는 전체 인구.
  // 인구 캐시는 1세 단위 자료(청소년·청년 칸이 있는 것)만 쓴다. v1.91~1.93의 10세 단위 캐시가 남아 있으면 없는 것으로 보고 다시 받는다.
  const polPopOk = c => c && c.ok && Array.isArray(c.bucheon) && c.bucheon.length && c.bucheon.every(r => r && Number.isFinite(r.youth) && Number.isFinite(r.young)) ? c : null;
  // v1.138 주제(대상)마다 알맞은 나이·성별 무리(R.policyPopProfile). 예전에는 청소년·청년만 달랐고 나머지는 모두 '전체'였다.
  const polTopicGroup = t => R.policyPopProfile(t && t.id).main;
  const polAge = t => { const g = polTopicGroup(t); return [g.id, g.label]; };
  // 대시보드·홈의 부천시 인구 변화(1년 전 대비). 청소년·청년·전체는 부천시 자료로 바로, 그 밖의 무리(여성·65세 이상·아동 등)는 경기도 자료가 있어야 보인다.
  function polPopSeriesFor(topic) {
    const p = policyState(), grp = polTopicGroup(topic), pop = polPopOk(p.cache.pop), g = R.policyPopGOk(p.popg) ? p.popg : null;
    if (R.policyPopGroupIsLegacy(grp) && pop && typeof polPopAll === 'function') return R.policyPopSeries(polPopAll(pop), 'm', grp.id, 24);
    if (g) return R.policyPopSeries(R.policyPopGMonths(g, '부천시', grp), 'm', 'rng', 24);
    return null;
  }
  function polPopChangeFor(topic) {
    const p = policyState(), grp = polTopicGroup(topic), pop = polPopOk(p.cache.pop);
    if (R.policyPopGroupIsLegacy(grp) && pop) return R.policyPopChange(pop.bucheon, grp.id); // 부천시 기본 자료: 1년 전과 최근
    const g = R.policyPopGOk(p.popg) ? p.popg : null;
    if (!g) return null;
    const m = R.policyPopGMonths(g, '부천시', grp), yms = Object.keys(m).sort();
    if (yms.length < 2) return null;
    const a = m[yms[0]].rng, b = m[yms[yms.length - 1]].rng;
    return {from: yms[0], to: yms[yms.length - 1], a, b, diff: b - a, pct: a ? (b - a) / a * 100 : null};
  }
  // 인구 카드 아래 줄에 함께 보일 다른 연령 무리
  const polAgeOthers = (key, row) => [['youth', '청소년(9~24세)'], ['young', '청년(19~34세)']].filter(([k]) => k !== key).map(([k, n]) => `${n} ${polNum(row[k])}명`).join(' · ');
  const polNum = n => (Number(n) || 0).toLocaleString('ko-KR');
  const polYmText = ym => `${String(ym).slice(2, 4)}.${String(ym).slice(4, 6)}`;
  const polAt = at => { const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  // 목록만 다시 그린다(검색칸 글자를 치는 동안 칸 자체는 건드리지 않는다).
  function polListPaint() {
    const b = $('#polListBody');
    if (!b) return;
    const p = policyState();
    b.innerHTML = polList(p.tab, polTopicNow(), R.POLICY_REGIONS.find(r => r.id === p.region) || R.POLICY_REGIONS[0]);
  }
  function polFilterInput(t, composing) { const p = policyState(); p.q = String(t.value || '').slice(0, 30); p.more = 20; if (!composing) polListPaint(); }
  const polStale = (name, sig) => { const c = policyState().cache[name]; return !c || c.sig !== sig; };
  // v1.114 거르기: 달(법률안 막대를 누른 달)·처리 결과(처리 현황을 누른 값)·낱말(검색칸). 낱말은 이름·부가 설명·위원회·기관에서 띄어쓰기 무시하고 찾는다.
  const polQNorm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  const polFiltered = tab => { const p = policyState(); return !!(p.q.trim() || (tab === 'bill' && (p.mon || p.st))); };
  function polFilterRows(rows, tab) {
    const p = policyState(), q = polQNorm(p.q);
    let list = rows || [];
    if (tab === 'bill' && p.mon) list = list.filter(x => String(x.date || '').startsWith(p.mon));
    if (tab === 'bill' && p.st) list = list.filter(x => (x.result || '계류 중') === p.st);
    if (q) list = list.filter(x => polQNorm([x.name, x.sub, x.sum, x.committee, x.org, x.result, x.op, x.addr, x.type, x.target, x.note].join(' ')).includes(q));
    return polSortRows(list, tab);
  }
  // v1.121 정렬: 날짜가 있는 목록(전체·법률안·법령·자치법규·행정규칙·법령해석·청원·보고서·정부 발표·인증)만 최신순(기본)·오래된순·이름순. 입법예고(마감 임박순)·지원 서비스(부천→경기→중앙)·시설은 제 순서를 지킨다.
  const POL_SORTABLE = ['all', 'bill', 'law', 'ordin', 'rule', 'expc', 'petition', 'report', 'gov', 'cert'];
  function polSortRows(rows, tab) {
    const p = policyState();
    if (!POL_SORTABLE.includes(tab) || p.sort === 'new' || !p.sort) return rows;
    return rows.slice().sort(p.sort === 'old' ? (a, b) => (a.date || '9').localeCompare(b.date || '9') || a.name.localeCompare(b.name, 'ko') : (a, b) => a.name.localeCompare(b.name, 'ko') || (b.date || '').localeCompare(a.date || ''));
  }
  const polFilterText = () => { const p = policyState(); return [p.mon ? `${polYmText(p.mon)} 발의` : '', p.st ? `처리 결과 '${p.st}'` : '', p.q.trim() ? `낱말 '${p.q.trim()}'` : ''].filter(Boolean).join(' · '); };
  const polNoMatch = () => `<div class="empty pol-empty"><b>조건에 맞는 자료가 없습니다</b>${esc(polFilterText())}<div class="acts" style="justify-content:center"><button class="btn sm" data-act="polFilterClear">거르기 풀기</button></div></div>`;
  // 지난 방문 뒤에 나온 자료에 '새' 표시(입법예고·지원 서비스·조사 문항의 날짜는 마감·등록일이라 제외)
  const polNew = (r, kind) => { const p = policyState(); return !!(p.prev && r.date && r.date > p.prev && !['notice', 'benefit', 'survey'].includes(kind)); };
  const polNewBadge = (r, kind) => (polNew(r, kind) ? '<span class="bdg info pol-new">새</span> ' : '');
  // v1.108 피드 목록(입법예고·청원·연구보고서·정부 발표): 한 줄 모양이 같다. 입법예고는 마감 임박 순에 D-일수를 보인다.
  function polFeedLi(r, kind, t8, cls = 'pol-row') {
    const dd = kind === 'notice' ? R.policyDday(r.due, t8) : null, href = r.url;
    const home = cls !== 'pol-row', cd = home ? 'hmp-d' : 'pol-d', ct = home ? 'hmp-t2' : 'pol-t', cs = home ? 'hmp-c' : 'pol-sub';
    const left = kind === 'notice' ? `<span class="${cd} pol-dd ${dd !== null && dd <= 3 ? 'hot' : ''}">${esc(R.policyDdayText(dd))}</span>` : `<span class="${cd}">${esc(R.policyDateText(r.date))}</span>`;
    const body = `${left}<span class="${ct}">${home ? '' : polNewBadge(r, kind)}${esc(r.name)}</span><span class="${cs}">${esc(kind === 'notice' && r.due ? '의견 제출 ~' + R.policyDateText(r.due) + ' · ' + r.sub : (kind === 'gov' || kind === 'benefit') && r.sum ? r.sub + ' · ' + r.sum : r.sub)}</span>${href && !home ? ic('ext') : ''}`;
    const pin = !home && typeof polPin === 'function' ? polPin(R.POLICY_FEEDS[kind] ? R.POLICY_FEEDS[kind].label : kind, {notice: '열린국회정보', petition: '열린국회정보', report: '국회입법조사처', gov: '정책브리핑', benefit: '정부24·복지로'}[kind] || '', r.name, r.date, href) : '';
    return href ? `<li class="pol-li"><a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${body}</a>${pin}</li>` : `<li class="pol-li"><div class="${cls}">${body}</div>${pin}</li>`;
  }
  function polFeedList(tab, topic) {
    const p = policyState(), f = R.POLICY_FEEDS[tab], keys = polKeys(), c = polFeedCache(tab, topic), err = polFeedErr(tab, topic), t8 = polYmd8(), demo = !!window.BWYFGW_DEMO;
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    const need = f.key === 'asm' ? !keys.assembly : f.key === 'youth' ? !keys.youth : !keys.dataGo, want = f.key === 'asm' ? 'assembly' : f.key === 'youth' ? 'youth' : 'dataGo';
    if (need && !demo) return empty(f.key === 'asm' ? '열린국회 연결이 필요합니다' : f.key === 'youth' ? '온통청년 연결이 필요합니다' : '공공데이터 연결이 필요합니다', f.key === 'asm' ? '열린국회 키를 연결하면 입법예고·청원·연구보고서를 볼 수 있습니다.' : f.key === 'youth' ? '온통청년 청년정책 인증키를 연결하면 부천 거주자가 신청할 수 있는 청년정책을 볼 수 있습니다.' : '공공데이터 키를 연결하면 정책브리핑 정책뉴스를 볼 수 있습니다.', `<button class="btn sm primary" data-act="polConnOpen" data-v="${want}">데이터 연결하기</button>`);
    if (err || !c) return !err && p.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>` : empty(err ? '조회 못 함' : '아직 받지 않았습니다', err || '', `<button class="btn sm" data-act="polRefresh">${err ? '다시 받기' : '받기'}</button>`);
    const all = R.policyFeedSort(tab, c.rows, t8), rows = polFilterRows(all, tab);
    if (all.length && !rows.length) return polNoMatch();
    if (!rows.length) return empty('해당하는 자료가 없습니다', tab === 'notice' ? `의견을 받고 있는 '${topic.words.join("', '")}' 입법예고가 없습니다.` : `'${(tab === 'gov' ? topic.news || topic.words : topic.words).join("', '")}'이(가) 들어간 자료가 없습니다.`);
    const shown = rows.slice(0, p.more);
    const warn = (c.notes || []).map(n => `<span class="pol-warn">${esc(n)} (이 자료는 빼고 보여 드립니다)</span> `).join('');
    return `<p class="muted pol-note">${esc(f.hint)}. ${warn}${c.capped ? '자료가 많아 낱말마다 앞쪽 일부만 받았습니다. ' : ''}${polFiltered(tab) ? `${esc(polNum(rows.length))}건 표시(전체 ${esc(polNum(all.length))}건). ` : ''}${esc(polAt(c.at))} 기준.</p><ul class="pol-list">${shown.map(r => polFeedLi(r, tab, t8)).join('')}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}건 남음)</button></div>` : ''}`;
  }
  // v1.108 조사 문항 검색: 청소년정책연구원 아동·청소년·청년 조사 7종의 문항을 낱말로 찾는다(예: 우울, 스마트폰, 학교폭력). 보고서·계획서의 근거 조사를 찾을 때 쓴다.
  function polSurveyList() {
    const p = policyState(), sv = p.sv, keys = polKeys(), demo = !!window.BWYFGW_DEMO;
    if (!keys.dataGo && !demo) return `<div class="empty pol-empty"><b>공공데이터 연결이 필요합니다</b>키를 연결하면 청소년정책연구원 조사 문항을 찾을 수 있습니다.<div class="acts" style="justify-content:center"><button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button></div></div>`;
    const box = `<div class="pol-custom"><input id="polSv" class="inp grow" maxlength="30" placeholder="찾을 낱말 한 개 (예: 우울, 스마트폰, 학교폭력)" value="${esc(sv ? sv.kw : '')}" aria-label="조사 문항 검색어"><button class="btn sm primary" data-act="polSurveyGo">찾기</button></div><div class="pol-chips" style="margin:0 0 10px">${['우울', '스마트폰', '학교폭력', '진로', '고립', '자살', '성평등', '일자리'].map(w => `<button class="chip ${sv && sv.kw === w ? 'on' : ''}" data-act="polSurveyGo" data-v="${esc(w)}">${esc(w)}</button>`).join('')}</div>`;
    if (!sv) return `${box}<p class="muted pol-note">${esc(R.POLICY_FEEDS.survey.hint)}. 낱말을 하나 넣으면 그 낱말이 들어간 조사 문항을 연도 최신순으로 보여 줍니다.</p>`;
    if (sv.busy) return `${box}<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>`;
    if (sv.err) return `${box}<div class="empty pol-empty"><b>조회 못 함</b>${esc(sv.err)}</div>`;
    if (!sv.rows || !sv.rows.length) return `${box}<div class="empty pol-empty"><b>해당하는 문항이 없습니다</b>'${esc(sv.kw)}'이(가) 들어간 조사 문항이 없습니다. 더 짧은 낱말로 찾아 보세요.</div>`;
    const shown = sv.rows.slice(0, p.more);
    const li = shown.map(r => `<li><a class="pol-row" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><span class="pol-d">${esc(r.year || '')}년</span><span class="pol-t">${esc(r.name)}</span><span class="pol-sub">${esc(r.sub)}</span>${ic('ext')}</a></li>`).join('');
    return `${box}<p class="muted pol-note">'${esc(sv.kw)}' 조사 문항 전체 ${polNum(sv.total)}건 중 ${polNum(sv.rows.length)}건을 받았습니다. 원자료는 한국 아동·청소년·청년 데이터 아카이브(링크)에서 신청합니다. ${esc(polAt(sv.at))} 기준.</p><ul class="pol-list">${li}</ul>${sv.rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(sv.rows.length - shown.length)}건 남음)</button></div>` : ''}`;
  }
  function polList(tab, topic, region) {
    const p = policyState(), key = (tab === 'ordin' ? 'ordin:' + region.id : tab) + ':' + polCk(topic), c = p.cache[key], err = p.err[key];
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    if (tab === 'all' && typeof polAllView === 'function') return polAllView();
    if (tab === 'survey') return polSurveyList();
    if (tab === 'kyci' && typeof polKyciList === 'function') return polKyciList();
    if (tab === 'facility' && typeof polFacilityList === 'function') return polFacilityList();
    if (tab === 'cert' && typeof polCertList === 'function') return polCertList();
    if (tab === 'field' && typeof polFieldList === 'function') return polFieldList();
    if (tab === 'stat' && typeof polStatView === 'function') return polStatView();
    if (R.POLICY_FEEDS[tab]) return polFeedList(tab, topic);
    if (tab !== 'bill' && !polKeys().dataGo && !window.BWYFGW_DEMO) return empty('공공데이터 연결이 필요합니다', '키를 연결하면 법령·자치법규를 볼 수 있습니다.', '<button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button>');
    if (err || !c) return !err && p.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>` : empty(err ? '조회 못 함' : '아직 받지 않았습니다', err || '', `<button class="btn sm" data-act="polRefresh">${err ? '다시 받기' : '받기'}</button>`);
    const all = (c.rows || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')), rows = polFilterRows(all, tab);
    if (all.length && !rows.length) return polNoMatch();
    if (!rows.length) return empty('해당하는 자료가 없습니다', `${tab === 'ordin' ? region.label + ' 자치법규 ' : ''}이름에 '${topic.words.join("', '")}'이(가) 들어간 것이 없습니다.`);
    const shown = rows.slice(0, p.more);
    const li = shown.map(r => {
      const href = tab === 'bill' ? R.policyBillUrl(r.id) : R.policyLawUrl(tab, r.name);
      const sub = tab === 'bill' ? [r.committee || '소관위 미정', r.result, R.policyVoteText(p.vote && p.vote[r.id])].filter(Boolean).join(' · ') : [r.type, r.change, r.org].filter(Boolean).join(' · ');
      const pin = typeof polPin === 'function' ? polPin(tab === 'bill' ? '법률안' : tab === 'law' ? '법령' : '자치법규', tab === 'bill' ? '열린국회정보' : '법제처', r.name, r.date, href) : '';
      return `<li class="pol-li"><a class="pol-row" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><span class="pol-d">${esc(R.policyDateText(r.date))}</span><span class="pol-t">${polNewBadge(r, tab)}${esc(r.name)}</span><span class="pol-sub">${esc(sub)}</span>${ic('ext')}</a>${pin}</li>`;
    }).join('');
    const partial = tab === 'bill' && !c.full ? `<p class="muted pol-note">인증키 없이 받아 낱말마다 최근 5건만 보입니다. 전체 ${polNum(c.total)}건${c.approx ? '(낱말별 합)' : ''}.</p>` : '';
    const capped = c.capped ? `<p class="muted pol-note">자료가 많아 낱말마다 최근 일부만 받았습니다.</p>` : '';
    return `${partial}${capped}<ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}건 남음)</button></div>` : ''}`;
  }
