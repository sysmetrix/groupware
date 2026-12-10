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
  const POL_TABS = [['bill', '법률안'], ['law', '법령'], ['ordin', '자치법규'], ['rule', '행정규칙'], ['expc', '법령해석'], ['notice', '입법예고'], ['petition', '청원'], ['report', '연구보고서'], ['gov', '정부 발표'], ['benefit', '지원 서비스'], ['facility', '청소년 시설'], ['cert', '인증 프로그램'], ['stat', '실태조사 통계'], ['survey', '조사 문항']];
  const POL_GROUPS = [['국회', ['bill', 'notice', 'petition', 'report']], ['법령', ['law', 'ordin', 'rule', 'expc']], ['정부·지원', ['gov', 'benefit', 'facility', 'cert']], ['조사', ['survey', 'stat']]];
  const POL_FAC = 'https://apis.data.go.kr/1383000/gmis/teenTrftServiceV2/getTeenTrftListV2'; // 성평등가족부 청소년수련시설(15109777)
  const POL_ACT = 'https://apis.data.go.kr/B552713/svc002/getYthActvtyRprtPrgmTrFcltyInfo'; // 한국청소년활동진흥원 수련활동 신고·시설 평가(15156313)
  const POL_CERT = 'https://apis.data.go.kr/1383000/YouthActivInfoCertiSrvc2/getCertiProgrmList'; // 성평등가족부 청소년 활동 인증프로그램(15069276, XML)
  const POL_STAT = 'https://apis.data.go.kr/1383000/cois/MogefSurvYouthTotStatsDataService/getMogefSurvYouthTotStatsDataList'; // 성평등가족부 청소년 종합 실태조사 통계(15125173)
  const POL_GOV = 'https://apis.data.go.kr/1371000/policyNewsService2/policyNewsList2'; // 정책브리핑 정책뉴스(공공데이터포털 키, 활용신청 자동 승인)
  // 캐시 식별자: 조회 방식을 바꾸면 올려서 다른 PC도 다시 받게 한다. 지원 서비스 b4(v1.114 복지로 추가), 규칙·해석 r1, 인구 od2(v1.114 두 달 → 두 달 간격 7개 달과 행정동).
  const polSigBenefit = t => t.words.concat(t.news || []).join(',') + '|b4';
  const polSigRule = t => t.words.join(',') + '|r1';
  const polSigFac = 'fa1';
  const polSigCert = 'ce1';
  const polStatStale = () => { const c = S.policy && S.policy.cache.statidx; return !c || c.sig !== 'si1' || !Array.isArray(c.list) || Date.now() - (c.at || 0) > 30 * 86400_000; };
  const polSigPop = () => 'od2|' + polPrevYm();
  function policyState() {
    if (!S.policy) {
      const visit = R.policyVisitNext(store.get('policyVisit', null), polYmd8()); // 지난 방문일: 같은 날 다시 열어도 이전 날을 유지한다(새 자료 표시용)
      store.set('policyVisit', visit);
      const last = store.get('policyView', null) || {}; // v1.115: 마지막으로 보던 주제·탭을 이 PC에서 이어 연다(직접 입력 주제는 아래 polApplyView 뒤에 확인)
      S.policy = {topic: R.policyTopic(last.topic, null) ? last.topic : last.topic === 'custom' ? 'custom' : 'youth', custom: null, customOpen: false, tab: POL_TABS.some(t => t[0] === last.tab) ? last.tab : 'bill', region: 'bucheon', more: 20, busy: 0, cache: store.get('policyCache', {}) || {}, err: {}, tried: new Set(), prev: visit.prev, q: '', mon: '', st: '', gt: {}};
      if (typeof polLocal === 'function' && typeof polApplyView === 'function') polApplyView(polLocal()); // 지역·직접 입력 주제는 다른 PC와 맞춘 값으로 시작
      if (S.policy.topic === 'custom' && !(S.policy.custom && S.policy.custom.words)) S.policy.topic = 'youth';
    }
    return S.policy;
  }
  // 캐시 이름: 직접 입력 주제는 기본 주제와 이름이 같아도 섞이지 않게 앞에 '직접:'을 붙인다.
  const polCk = t => (t && t.custom ? '직접:' : '') + (t ? t.label : '');
  // v1.115 마지막으로 본 주제·탭 기억(바뀌었을 때만 쓴다). 주제·탭을 바꾸는 곳(정책 동향 화면, 홈 카드)이 부른다.
  function polViewSave() { const p = S.policy; if (!p) return; const v = {topic: p.topic, tab: p.tab}, s = JSON.stringify(v); if (s !== polViewSave.last) { polViewSave.last = s; store.set('policyView', v); } }
  // v1.115 왼쪽 메뉴 숫자: 관심 주제 전체에서 의견 제출이 7일 안에 끝나는 입법예고(같은 법안은 한 번). 받아 둔 목록만 쓰고, 아직 받은 것이 없으면 숫자를 보이지 않는다.
  function policyNavCount() {
    const p = S.policy;
    if (!p) return null;
    const t8 = polYmd8(), seen = new Map();
    for (const [k, c] of Object.entries(p.cache)) if (k.startsWith('notice:') && c && Array.isArray(c.rows)) for (const r of c.rows) if (r.due && R.policyDday(r.due, t8) >= 0 && R.policyDday(r.due, t8) <= 7) seen.set(r.id, R.policyDday(r.due, t8));
    if (!seen.size) return null;
    const soon = Math.min(...seen.values());
    return {n: seen.size, cls: soon <= 3 ? 'hot' : 'mine', tip: `의견 제출이 7일 안에 끝나는 입법예고 ${seen.size}건 (가장 빠른 것 ${R.policyDdayText(soon)})`};
  }
  const polKeys = () => { const k = store.get('policyKeys', {}) || {}; return {dataGo: R.policyKeyClean(k.dataGo), assembly: R.policyKeyClean(k.assembly)}; };
  const polTopicNow = () => { const p = policyState(); return R.policyTopic(p.topic, p.custom) || R.POLICY_TOPICS[0]; };
  const polYmd8 = () => today().replace(/-/g, '');
  const polPrevYm = () => { const t = polYmd8(), y = +t.slice(0, 4), m = +t.slice(4, 6); return m === 1 ? `${y - 1}12` : `${y}${String(m - 1).padStart(2, '0')}`; };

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
  async function polOdRegion(key, path, prefix) {
    const lo = prefix.padEnd(10, '0'), hi = String(Number(prefix) + 1).padEnd(10, '0'), got = new Map();
    const get = async pg => { if (!got.has(pg)) got.set(pg, await polOdPage(key, path, pg)); return got.get(pg); };
    const first = await get(1);
    if (!first.ok) return first;
    const pages = Math.max(1, Math.ceil(first.total / 100));
    let lo2 = 1, hi2 = pages; // 마지막 행 코드가 lo 이상인 첫 쪽
    while (lo2 < hi2) { const m = (lo2 + hi2) >> 1, r = await get(m); if (!r.ok) return r; if (polCode(r.rows[r.rows.length - 1]) >= lo) hi2 = m; else lo2 = m + 1; }
    const rows = [];
    for (let pg = lo2; pg <= pages && pg < lo2 + 5; pg++) { const r = await get(pg); if (!r.ok) return r; rows.push(...r.rows); if (polCode(r.rows[r.rows.length - 1]) >= hi) break; }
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
  // v1.116 청소년 시설: 경기도 수련시설 전부(2쪽, 200곳 안팎)와 부천시 수련활동 신고에 붙은 시설 평가·활동 수(16쪽 안팎, 4쪽씩 동시에, 약 6초). 시설 목록이 되면 활동 집계가 실패해도 시설은 보인다.
  const polKeyMsg = e => (/401|403/.test(e) ? "이 자료의 활용신청이 필요합니다(공공데이터포털 '활용신청', 자동 승인)." : e);
  async function polFacilityLoad(key) {
    const one = pg => polFetch(POL_FAC + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 100, type: 'json', ctpvNm: '경기'}), 'json', 20000);
    const a = await one(1);
    if (a.error) return {ok: false, msg: polKeyMsg(a.error)};
    const p1 = R.policyFacilityParse(a.body);
    if (!p1.ok) return p1;
    const rows = p1.rows.slice();
    for (let pg = 2; pg <= Math.min(5, Math.ceil(p1.total / 100)); pg++) { const b = await one(pg); if (b.error) return {ok: false, msg: polKeyMsg(b.error)}; const q = R.policyFacilityParse(b.body); if (!q.ok) return q; rows.push(...q.rows); }
    const notes = [];
    let act = {};
    const act1 = pg => polFetch(POL_ACT + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 100, returnType: 'JSON', ctpvNm: '경기도', sggNm: '부천시'}), 'json', 25000);
    const first = await act1(1);
    if (first.error || !R.policyActOk(first.body)) notes.push('수련활동 신고·안전 평가: ' + (first.error ? polKeyMsg(first.error) : (first.body && first.body.header && first.body.header.resultMsg) || '읽지 못했습니다.'));
    else {
      const pages = [first.body], total = Number(first.body.body && first.body.body.totalCount) || 0, last = Math.min(40, Math.ceil(total / 100));
      for (let pg = 2; pg <= last; pg += 4) { const got = await Promise.all([pg, pg + 1, pg + 2, pg + 3].filter(x => x <= last).map(act1)); for (const g of got) if (!g.error && R.policyActOk(g.body)) pages.push(g.body); }
      act = R.policyActAgg(pages);
      if (pages.length < last) notes.push('수련활동 신고 자료 일부를 받지 못해 활동 수가 적게 보일 수 있습니다.');
    }
    return {ok: true, rows, act, notes};
  }
  // v1.117 청소년 활동 인증프로그램: 부천시(15개 안팎)와 경기도(900여 개, 최근 등록 400개까지만 보관). 100건씩 5쪽 동시에.
  async function polCertLoad(key) {
    const one = async (q, pg) => { const r = await polFetch(POL_CERT + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 100, ...q}), 'text', 20000); return r.error ? {ok: false, rows: [], total: 0, msg: polKeyMsg(r.error)} : R.policyCertParse(r.body); };
    const region = async q => {
      const a = await one(q, 1);
      if (!a.ok) return a;
      const rows = a.rows.slice(), last = Math.min(10, Math.ceil(a.total / 100));
      for (let pg = 2; pg <= last; pg += 5) { const got = await Promise.all([0, 1, 2, 3, 4].map(i => pg + i).filter(x => x <= last).map(x => one(q, x))); for (const g of got) { if (!g.ok) return g; rows.push(...g.rows); } }
      return {ok: true, rows, total: a.total};
    };
    const [b, g] = await Promise.all([region({sido: '경기도', sigungu: '부천시'}), region({sido: '경기도'})]);
    if (!b.ok) return b;
    const gg = g.ok ? g.rows.slice().sort((x, y) => (y.date || '').localeCompare(x.date || '')).slice(0, 400) : [];
    return {ok: true, bucheon: b.rows, gyeonggi: gg, total: {bucheon: b.total, gyeonggi: g.ok ? g.total : 0}, notes: g.ok ? [] : ['경기도 전체: ' + g.msg]};
  }
  // v1.117 실태조사 통계: 처음 한 번 통계 이름 목록(111개, 33쪽 약 20초)을 만들어 30일 보관하고, 고른 통계 한 개의 줄만 그때 받는다(저장하지 않음). 조사는 2020년 한 해뿐이다.
  async function polStatIndexLoad(key) {
    const one = pg => polFetch(POL_STAT + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 1000, type: 'json'}), 'json', 30000);
    const a = await one(1);
    if (a.error) return {ok: false, msg: polKeyMsg(a.error)};
    const p1 = R.policyStatParse(a.body);
    if (!p1.ok) return p1;
    const acc = R.policyStatIndexAdd({}, p1.rows), last = Math.min(40, Math.ceil(p1.total / 1000));
    for (let pg = 2; pg <= last; pg += 5) {
      const got = await Promise.all([0, 1, 2, 3, 4].map(i => pg + i).filter(x => x <= last).map(one));
      for (const g of got) { if (g.error) return {ok: false, msg: polKeyMsg(g.error)}; const q = R.policyStatParse(g.body); if (!q.ok) return q; R.policyStatIndexAdd(acc, q.rows); }
    }
    return {ok: true, list: R.policyStatIndexList(acc), year: (p1.rows[0] && p1.rows[0].y) || ''};
  }
  async function polStatEnsure(force) {
    const p = policyState(), key = polKeys().dataGo;
    if (!key || p.tab !== 'stat' || p.statBusy || window.BWYFGW_DEMO) return;
    if (!force && (!polStatStale() || p.err.statidx)) return;
    p.statBusy = 1; p.err.statidx = '';
    if (S.view === 'policy') renderMain();
    try { await polLoadOne('statidx', 'si1', true, () => polStatIndexLoad(key)); } finally { p.statBusy = 0; }
    if (S.view === 'policy') renderMain();
  }
  async function polStatLoad(i) {
    const p = policyState(), c = p.cache.statidx, ent = c && c.list && c.list[i];
    if (!ent) return;
    p.stx = {i, name: ent[0], busy: true, rows: null, err: '', g: ''};
    p.more = 20;
    if (S.view === 'policy') renderMain();
    const rows = [];
    let err = '';
    if (window.BWYFGW_DEMO) rows.push(...['전체', '성별'].flatMap(c1 => (c1 === '전체' ? ['소계'] : ['남', '여']).flatMap(m => ['①', '②', '③'].map((q, k) => ({n: ent[0], y: '2020', c: c1, m, s1: '예시', s2: '', q: q + ' 예시 문항', v: String(20 + k * 5 + (m === '여' ? 3 : 0))})))));
    else {
      const key = polKeys().dataGo;
      let total = 0;
      for (let pg = 1; pg <= 4; pg++) {
        const r = await polFetch(POL_STAT + '?' + polQs({serviceKey: key, pageNo: pg, numOfRows: 1000, type: 'json', statsNm: ent[0]}), 'json', 30000);
        if (r.error) { err = polKeyMsg(r.error); break; }
        const q = R.policyStatParse(r.body);
        if (!q.ok) { err = q.msg; break; }
        total = q.total; rows.push(...q.rows);
        if (rows.length >= total || !q.rows.length) break;
      }
    }
    if (p.stx && p.stx.i === i) p.stx = {i, name: ent[0], busy: false, rows: err ? null : rows, err, g: ''};
    if (S.view === 'policy') renderMain();
  }
  // 열린국회 의안별 표결현황(22대 전체, 1,000건씩). 법률안 목록의 본회의 표결 줄에 쓰고 저장하지 않는다(이 화면에서만 들고 있음).
  async function polVoteLoad(key) {
    const rows = [];
    let total = 0;
    for (let pg = 1; pg <= 5; pg++) {
      const r = await polFetch(POL_ASM_BASE + 'ncocpgfiaoituanbr?' + polQs({KEY: key, Type: 'json', pIndex: pg, pSize: 1000, AGE: 22}), 'json', 20000);
      if (r.error) return {ok: false, msg: r.error};
      const p = R.policyAsmParse(r.body, 'ncocpgfiaoituanbr');
      if (!p.ok) return p;
      total = p.total; rows.push(...p.rows);
      if (rows.length >= total || !p.rows.length) break;
    }
    return {ok: true, map: R.policyVoteMap(rows)};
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
  const polFeedCache = (kind, topic) => { const p = policyState(), c = kind === 'gov' ? p.cache.govall : p.cache[kind + ':' + polCk(topic)]; return c ? (kind === 'gov' ? {...c, rows: R.policyGovFilter(c.rows, topic.news || topic.words)} : c) : null; };
  const polFeedErr = (kind, topic) => policyState().err[kind === 'gov' ? 'govall' : kind + ':' + polCk(topic)];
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
    for (const t of [...R.POLICY_TOPICS, ...(topic.custom ? [topic] : [])]) {
      jobs.push(() => polLoadOne('bill:' + polCk(t), `${t.words.join(',')}|${keys.assembly ? 'k' : '-'}`, force, async () => {
        const parts = await Promise.all(t.words.map(w => polBillsWord(w, keys.assembly)));
        const bad = parts.find(x => !x.ok);
        if (bad) return bad;
        const rows = R.policyMerge(parts.map(x => x.rows)).map(polTrimBill);
        return {ok: true, full: !!keys.assembly, total: keys.assembly ? rows.length : parts.reduce((a, x) => a + x.total, 0), approx: !keys.assembly && t.words.length > 1, capped: parts.some(x => x.capped), rows};
      }));
    }
    // v1.108 정책 피드(현재 주제만): 입법예고·청원·입법조사처 보고서는 열린국회 키, 정부 발표(정책뉴스)는 공공데이터 키
    if (keys.assembly) for (const kind of ['notice', 'petition', 'report']) jobs.push(() => polLoadOne(kind + ':' + polCk(topic), topic.words.join(',') + '|f1', force, async () => {
      const parts = await Promise.all(topic.words.map(w => polAsmFeed(kind, w, keys.assembly))), bad = parts.find(x => !x.ok);
      return bad || {ok: true, capped: parts.some(x => x.capped), rows: R.policyMerge(parts.map(x => x.rows))};
    }, kind === 'notice' ? 3600_000 : POL_TTL));
    if (keys.dataGo) jobs.push(() => polLoadOne('benefit:' + polCk(topic), polSigBenefit(topic), force, () => polBenefitFeed(topic, keys.dataGo), POL_TTL));
    if (keys.dataGo) jobs.push(() => polLoadOne('cert', polSigCert, force, () => polCertLoad(keys.dataGo), 6 * 3600_000));
    if (keys.dataGo) jobs.push(() => polLoadOne('facility', polSigFac, force, () => polFacilityLoad(keys.dataGo), 24 * 3600_000));
    if (keys.assembly) jobs.push(async () => { if (p.vote && !force) return; const r = await polVoteLoad(keys.assembly); if (r.ok) p.vote = r.map; });
    if (keys.dataGo) for (const kind of ['rule', 'expc']) jobs.push(() => polLoadOne(kind + ':' + polCk(topic), polSigRule(topic), force, () => polRuleFeed(kind === 'expc' ? 'expc' : 'admrul', topic.words, keys.dataGo), POL_TTL));
    if (keys.dataGo) jobs.push(() => polLoadOne('govall', 'f2', force, () => polGovAll(keys.dataGo), 3600_000));
    if (keys.dataGo) {
      jobs.push(() => polLoadOne('law:' + polCk(topic), topic.words.join(','), force, async () => {
        const parts = await Promise.all(topic.words.map(w => polLawWord('law', w, keys.dataGo, 5)));
        const bad = parts.find(x => !x.ok);
        return bad || {ok: true, rows: R.policyMerge(parts.map(x => x.rows)).map(polTrimLaw), capped: parts.some(x => x.capped)};
      }));
      jobs.push(() => polLoadOne('ordin:' + region.id + ':' + polCk(topic), topic.words.join(','), force, async () => {
        const parts = await Promise.all(topic.words.map(w => polLawWord('ordin', region.prefix + ' ' + w, keys.dataGo, 5)));
        const bad = parts.find(x => !x.ok);
        return bad || {ok: true, rows: R.policyRegionRows(R.policyMerge(parts.map(x => x.rows)), region.id).map(polTrimLaw), capped: parts.some(x => x.capped)};
      }));
      jobs.push(() => polLoadOne('ordinAll:' + polCk(topic), topic.words.join(','), force, async () => {
        const parts = await Promise.all(topic.words.map(w => polLawWord('ordin', w, keys.dataGo, 0)));
        const bad = parts.find(x => !x.ok);
        return bad || {ok: true, total: parts.reduce((a, x) => a + x.total, 0), approx: topic.words.length > 1, rows: []};
      }));
      jobs.push(() => polLoadOne('pop', polSigPop(), force, () => polPopLoad(keys.dataGo), 7 * 86400_000)); // 인구는 달마다 바뀌므로(sig = 지난달) 일주일 동안 다시 받지 않는다
    }
    // 동시에 3개까지
    let i = 0;
    const policyPaint = () => { if (S.view === 'policy') renderMain(); else if (S.view === 'home' && typeof homeInfoRefresh === 'function') homeInfoRefresh(); if (typeof renderNav === 'function') renderNav(); /* 왼쪽 메뉴의 마감 임박 숫자 */ };
    try { policyPaint(); await Promise.all(Array.from({length: 3}, async () => { while (i < jobs.length) { const j = jobs[i++]; try { await j(); } catch { /* 한 묶음 실패는 그 칸에만 보인다 */ } } })); }
    finally { p.busy = 0; }
    if (p.again) { p.again = false; policyLoad(true); return; }
    policyPaint();
  }
  // 자동으로 받기는 같은 조건(주제·지역·키 유무)에서 한 번만 한다. 실패해도 되풀이하지 않고 [새로 받기]를 기다린다.
  const polTrySig = () => { const p = policyState(), k = polKeys(), t = polTopicNow(); return [t.label, t.words.join(','), p.region, k.dataGo ? 'd' : '-', k.assembly ? 'a' : '-'].join('|'); };
  // 둘러보기(데모): 지어낸 자료만 쓴다. 바깥에 호출하지 않는다.
  function polDemo() {
    const p = policyState(), cur = polTopicNow();
    if (p.cache.demo && p.cache['bill:' + polCk(cur)]) return;
    const end = polPrevYm(), months = R.policyMonths(end, 12), mk = (n, f) => Array.from({length: n}, (_, i) => f(i));
    const day = (i, k) => months[(i * 7 + k) % 12] + String(1 + (i * 5) % 27).padStart(2, '0');
    const topics = [...R.POLICY_TOPICS, ...(cur.custom ? [cur] : [])];
    for (const [ti, t] of topics.entries()) {
      const n = [42, 30, 24, 60, 18][ti] || 12;
      p.cache['bill:' + polCk(t)] = {ok: true, full: true, total: n, at: Date.now(), sig: 'demo', rows: R.policyMerge([mk(n, i => ({id: `D${ti}-${i}`, name: `${t.words[0]} 예시 지원법 일부개정법률안`, date: ti === 4 && i < 9 ? months[11 - (i % 3)] + '10' : day(i, ti), committee: i % 3 ? '예시위원회' : '다른예시위원회', result: i % 7 === 0 ? '수정가결' : i % 4 === 0 ? '대안반영폐기' : ''}))])};
    }
    for (const t of topics) {
      p.cache['law:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: mk(6, i => ({id: 'L' + i, name: `${t.words[0]} 예시 기본법${i ? ' 시행령' : ''}`, date: day(i, 3), change: i % 2 ? '일부개정' : '타법개정', org: '예시부', type: i ? '대통령령' : '법률'}))};
      for (const r of R.POLICY_REGIONS) p.cache['ordin:' + r.id + ':' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: mk(5, i => ({id: 'O' + i, name: `${r.prefix} ${t.words[0]} 예시 조례`, date: day(i, 5), change: '일부개정', org: r.id === 'gyeonggi' ? '경기도' : '경기도 부천시', type: '조례'}))};
      p.cache['ordinAll:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', total: 1234, rows: []};
    }
    p.cache.facility = {ok: true, at: Date.now(), sig: 'demo', notes: [], rows: [['예시청소년센터', '수련관', true, 300], ['예시문화의집', '문화의집', true, 200], ['예시청소년수련원', '수련원', false, 120]].map(([name, type, ours, cap]) => ({id: name + '|부천시', name, type, own: '시립', pub: '공공', op: ours ? '(재)부천여성청소년재단' : '예시단체', mode: '위탁', sgg: '부천시', ctpv: '경기', addr: '경기도 부천시 예시로 1', tel: '0320000000', cap, stay: 0, since: '20100101', ours})).concat([{id: '예시경기시설|수원시', name: '예시경기시설', type: '수련관', own: '시립', pub: '공공', op: '예시단체', mode: '위탁', sgg: '수원시', ctpv: '경기', addr: '경기도 수원시 예시로 2', tel: '', cap: 100, stay: 0, since: '', ours: false}]), act: {'예시청소년센터': {n: 22, cert: 2, grade: '우수', yr: '2025'}, '예시문화의집': {n: 11, cert: 0, grade: '우수', yr: '2025'}}};
    p.cache.cert = {ok: true, at: Date.now(), sig: 'ce1', notes: [], total: {bucheon: 3, gyeonggi: 4}, bucheon: [['예시청소년센터', '예시 업사이클링 체험', 0], ['예시문화의집', '예시 코딩 캠프', 10000], ['예시청소년센터', '예시 기후 행동 프로젝트', 0]].map(([org, name, price], i) => ({id: 'C' + i, name, org, price, target: '초(15명)중(10명)', date: R.policyMonths(polPrevYm(), 2)[1] + String(10 + i)})), gyeonggi: ['가', '나', '다', '라'].map((o, i) => ({id: 'G' + i, name: `예시 경기 프로그램 ${o}`, org: `예시${o}수련관`, price: 5000 * i, target: '중(20명)', date: R.policyMonths(polPrevYm(), 2)[1] + String(20 + i)}))};
    p.cache.statidx = {ok: true, at: Date.now(), sig: 'si1', year: '2020', list: [['예시 만족도', 60], ['예시 스트레스', 40], ['예시 학업중단 사유', 80]]};
    const dayN = k => new Date(Date.now() + 9 * 3600_000 + k * 86400_000).toISOString().slice(0, 10).replace(/-/g, '');
    for (const t of topics) {
      p.cache['notice:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [2, 6, 13, 20].map((k, i) => ({id: 'N' + i, name: `${t.words[0]} 예시 지원에 관한 법률안`, date: dayN(k), due: dayN(k), sub: '예시위원회 · 예시의원 등 10인 · 의원', url: ''}))};
      p.cache['petition:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [3, 20, 41].map((k, i) => ({id: 'P' + i, name: `${t.words[0]} 예시 보호 강화에 관한 청원`, date: dayN(-k), sub: '예시위원회 · 예시의원 소개', url: ''}))};
      p.cache['report:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [8, 40, 95].map((k, i) => ({id: 'R' + i, name: `${t.words[0]} 정책의 쟁점과 개선 과제 예시`, date: dayN(-k), sub: '국회입법조사처 · 이슈와 논점', url: ''}))};
    }
    for (const t of topics) p.cache['benefit:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [2, 9, 30].map((k, i) => ({id: 'B' + i, name: `${t.words[0]} 예시 지원금`, sum: `${t.words[0]} 예시 대상 · 소득 기준 예시`, date: dayN(-k), sub: i === 0 ? '경기도 부천시 예시과 · 청소년 · 현금지급 1회성 · 복지로' : '예시부 · 현금 · 상시신청', url: '', rank: i}))};
    p.cache.govall = {ok: true, at: Date.now(), sig: 'demo', rows: topics.flatMap((t, ti) => [1, 3, 6].map((k, i) => ({id: 'G' + ti + i, name: `${(t.news || t.words)[0]} 지원 확대 예시 발표`, date: dayN(-k - ti), sub: '예시부', url: ''})))};
    for (const t of topics) for (const [kind, nm, sub] of [['rule', '예시 운영 고시', '예시부고시 · 예시부 · 일부개정'], ['expc', '예시 시설 위탁 여부 질의', '경기도 예시시 질의 · 법제처 회신 · 26-0001']]) p.cache[kind + ':' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [5, 40, 120, 300].map((k, i) => ({id: kind + i, name: `${t.words[0]} ${nm} ${i + 1}`, date: dayN(-k), sub, url: ''}))};
    const popMonths = [0, 2, 4, 6, 8, 10, 12].map(i => R.policyMonths(polPrevYm(), 13)[i]), dongNames = ['예시1동', '예시2동', '예시3동', '예시4동', '예시5동', '예시6동', '예시7동', '예시8동', '예시9동'];
    p.cache.pop = {ok: true, at: Date.now(), sig: 'demo', bucheon: popMonths.map((ym, i) => ({ym, total: 765000 - i * 1100, youth: 118000 - i * 450, young: 171000 - i * 560, dongs: 37, ...(i === popMonths.length - 1 ? {dl: dongNames.map((n, k) => ({n, y: 5200 - k * 380, g: 7400 - k * 520, t: 30000 - k * 1800}))} : {})}))};
    p.cache.demo = {at: Date.now()};
  }

  // ---------- 그리기 ----------
  // 인구 카드: 청소년은 10대, 청년은 20대, 그 밖의 주제는 전체 인구.
  // 인구 캐시는 1세 단위 자료(청소년·청년 칸이 있는 것)만 쓴다. v1.91~1.93의 10세 단위 캐시가 남아 있으면 없는 것으로 보고 다시 받는다.
  const polPopOk = c => c && c.ok && Array.isArray(c.bucheon) && c.bucheon.length && c.bucheon.every(r => r && Number.isFinite(r.youth) && Number.isFinite(r.young)) ? c : null;
  const polAge = t => t.id === 'youth' ? ['youth', '청소년(9~24세)'] : t.id === 'young' ? ['young', '청년(19~34세)'] : ['total', '전체'];
  // 인구 카드 아래 줄에 함께 보일 다른 연령 무리
  const polAgeOthers = (key, row) => [['youth', '청소년(9~24세)'], ['young', '청년(19~34세)']].filter(([k]) => k !== key).map(([k, n]) => `${n} ${polNum(row[k])}명`).join(' · ');
  const polNum = n => (Number(n) || 0).toLocaleString('ko-KR');
  const polYmText = ym => `${String(ym).slice(2, 4)}.${String(ym).slice(4, 6)}`;
  const polAt = at => { const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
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
  // 늘어난 주제(키가 있을 때만 판단)
  function polRiseCard() {
    const p = policyState(), ym = polYmd8().slice(0, 6);
    const rows = R.POLICY_TOPICS.map(t => { const c = p.cache['bill:' + polCk(t)]; if (!c || !c.full) return {t, r: null}; return {t, r: R.policyRise(R.policyMonthly(c.rows, ym, 13), {partial: true})}; });
    if (!rows.some(x => x.r)) return '';
    const li = rows.map(({t, r}) => `<li><button type="button" class="pol-rise ${p.topic === t.id ? 'on' : ''}" data-act="polTopic" data-v="${esc(t.id)}"><b>${esc(t.label)}</b><span>${r ? `최근 3개월 ${r.recentSum}건 · 월 ${r.recentAvg.toFixed(1)}건 (앞선 9개월 월 ${r.baseAvg.toFixed(1)}건)` : '조회 못 함'}</span>${r && r.rising ? '<span class="bdg check">늘어남</span>' : ''}</button></li>`).join('');
    return `<div class="card2"><div class="ct"><span>늘어난 주제</span><span class="muted">지난달까지 기준</span></div><ul class="pol-rises">${li}</ul><p class="muted pol-note">최근 3개월 월평균이 앞선 9개월의 1.5배 이상이고 5건 이상이면 '늘어남'으로 봅니다.</p></div>`;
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
    if (q) list = list.filter(x => polQNorm([x.name, x.sub, x.sum, x.committee, x.org, x.result, x.op, x.addr, x.type, x.target].join(' ')).includes(q));
    return list;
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
    return href ? `<li><a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${body}</a></li>` : `<li><div class="${cls}">${body}</div></li>`;
  }
  function polFeedList(tab, topic) {
    const p = policyState(), f = R.POLICY_FEEDS[tab], keys = polKeys(), c = polFeedCache(tab, topic), err = polFeedErr(tab, topic), t8 = polYmd8(), demo = !!window.BWYFGW_DEMO;
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    const need = f.key === 'asm' ? !keys.assembly : !keys.dataGo;
    if (need && !demo) return empty(f.key === 'asm' ? '열린국회 연결이 필요합니다' : '공공데이터 연결이 필요합니다', f.key === 'asm' ? '열린국회 키를 연결하면 입법예고·청원·연구보고서를 볼 수 있습니다.' : '공공데이터 키를 연결하면 정책브리핑 정책뉴스를 볼 수 있습니다.', `<button class="btn sm primary" data-act="polConnOpen" data-v="${f.key === 'asm' ? 'assembly' : 'dataGo'}">데이터 연결하기</button>`);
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
  // v1.117 청소년 활동 인증프로그램 목록(성평등가족부 인증): 부천시 또는 경기도 최근 등록 400개. 재단이 운영하는 시설(청소년 시설 탭 기준)이 연 프로그램에는 '재단 운영'.
  function polCertList() {
    const p = policyState(), keys = polKeys(), c = p.cache.cert, err = p.err.cert, demo = !!window.BWYFGW_DEMO;
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    if (!keys.dataGo && !demo) return empty('공공데이터 연결이 필요합니다', '키를 연결하면 청소년 활동 인증프로그램을 볼 수 있습니다.', '<button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button>');
    if (err || !c || !c.bucheon) return !err && p.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>` : empty(err ? '조회 못 함' : '아직 받지 않았습니다', err || '', `<button class="btn sm" data-act="polRefresh">${err ? '다시 받기' : '받기'}</button>`);
    const f = p.cache.facility, ours = f && f.rows ? R.policyFacilityView(f.rows, f.act, 'bucheon').filter(r => r.ours).map(r => r.name) : [], wide = p.region === 'gyeonggi';
    const all = R.policyCertView(wide ? c.gyeonggi : c.bucheon, ours), rows = polFilterRows(all, 'cert');
    if (all.length && !rows.length) return polNoMatch();
    if (!rows.length) return empty('해당하는 프로그램이 없습니다', '이 지역의 인증프로그램 자료가 없습니다.');
    const shown = rows.slice(0, p.more);
    const li = shown.map(r => `<li><div class="pol-row"><span class="pol-d">${esc(R.policyDateText(r.date))}</span><span class="pol-t">${r.ours ? '<span class="bdg check">재단 운영</span> ' : ''}${esc(r.name)}</span><span class="pol-sub">${esc([r.org, R.policyCertPrice(r.price), r.target].filter(Boolean).join(' · '))}</span></div></li>`).join('');
    const warn = (c.notes || []).map(n => `<span class="pol-warn">${esc(n)}</span> `).join('');
    return `<p class="muted pol-note">${esc(wide ? '경기도 최근 등록 인증프로그램(' + polNum(c.total.gyeonggi) + '개 중 최근 ' + polNum(c.gyeonggi.length) + '개)' : '부천시 청소년 활동 인증프로그램 ' + polNum(c.total.bucheon) + '개')} · 성평등가족부 · 날짜는 인증 등록일. ${warn}${polFiltered('cert') ? `${esc(polNum(rows.length))}개 표시(전체 ${esc(polNum(all.length))}개). ` : ''}${esc(polAt(c.at))} 기준.</p><ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}개 남음)</button></div>` : ''}`;
  }
  // v1.117 청소년 종합 실태조사 통계(성평등가족부, 2020년 조사): 통계 이름 목록에서 고르면 그 통계의 표(대분류별 열)를 보인다. 값은 원자료 그대로이며 대부분 %.
  const POL_STAT_KW = ['학업중단', '스트레스', '안녕감', '정책 사업', '시설 이용', '진로', '참여', '코로나'];
  function polStatView() {
    const p = policyState(), keys = polKeys(), c = p.cache.statidx, err = p.err.statidx, demo = !!window.BWYFGW_DEMO;
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    if (!keys.dataGo && !demo) return empty('공공데이터 연결이 필요합니다', '키를 연결하면 청소년 종합 실태조사 통계를 볼 수 있습니다.', '<button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button>');
    if (p.stx) return polStatDetail();
    if (err) return empty('조회 못 함', err, '<button class="btn sm" data-act="polStatRetry">다시 받기</button>');
    if (!c || !Array.isArray(c.list)) return p.statBusy || p.busy ? `<div class="empty pol-empty"><span class="spin"></span> 통계 목록을 만드는 중입니다(처음 한 번만, 20초쯤).</div>` : empty('아직 받지 않았습니다', '', '<button class="btn sm" data-act="polStatRetry">받기</button>');
    const q = polQNorm(p.q), list = c.list.map(([n, k], i) => [n, k, i]).filter(([n]) => !q || polQNorm(n).includes(q));
    const chips = `<div class="pol-chips" style="margin:0 0 10px">${POL_STAT_KW.map(w => `<button class="chip ${p.q === w ? 'on' : ''}" data-act="polStatKw" data-v="${esc(w)}">${esc(w)}</button>`).join('')}</div>`;
    if (!list.length) return `${chips}<div class="empty pol-empty"><b>해당하는 통계가 없습니다</b>'${esc(p.q)}'이(가) 들어간 통계 이름이 없습니다. 더 짧은 낱말로 찾아 보세요.</div>`;
    const shown = list.slice(0, p.more + 20);
    return `${chips}<p class="muted pol-note">청소년 종합 실태조사(${esc(c.year || '2020')}년, 성평등가족부) 통계 ${esc(polNum(c.list.length))}개${q ? ' 중 ' + esc(polNum(list.length)) + '개' : ''}. 하나를 누르면 성별·연령별·지역규모별·가구소득별 표를 보여 드립니다.</p><ul class="pol-list">${shown.map(([n, k, i]) => `<li><button type="button" class="pol-row pol-btn" data-act="polStatPick" data-v="${i}"><span class="pol-d">${esc(polNum(k))}줄</span><span class="pol-t">${esc(n)}</span></button></li>`).join('')}</ul>${list.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(list.length - shown.length)}개 남음)</button></div>` : ''}`;
  }
  function polStatDetail() {
    const p = policyState(), x = p.stx, back = '<div class="acts" style="margin:0 0 8px"><button class="btn sm" data-act="polStatBack">← 통계 목록</button></div>';
    if (x.busy) return `${back}<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>`;
    if (x.err || !x.rows) return `${back}<div class="empty pol-empty"><b>조회 못 함</b>${esc(x.err || '통계를 읽지 못했습니다.')}</div>`;
    const t = R.policyStatTable(x.rows, x.g);
    if (!t.lines.length) return `${back}<div class="empty pol-empty"><b>표시할 값이 없습니다</b>${esc(x.name)}</div>`;
    const g = `<div class="seg" role="group" aria-label="나누는 기준">${t.groups.map((n, i) => `<button class="${t.group === n ? 'on' : ''}" aria-pressed="${t.group === n}" data-act="polStatGroup" data-v="${i}">${esc(n)}</button>`).join('')}</div>`;
    const shown = t.lines.slice(0, p.more + 20);
    const th = t.cols.map(c1 => `<th scope="col">${esc(c1)}</th>`).join('');
    const tr = shown.map(l => `<tr><th scope="row">${esc(l.label)}</th>${l.vals.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('');
    return `${back}<h3 class="pol-sth">${esc(x.name)}</h3><p class="muted pol-note">청소년 종합 실태조사 ${esc(t.year || '2020')}년 · 성평등가족부 · 값은 원자료 그대로(대부분 %). 비어 있는 값은 –.</p>${g}<div class="pol-tbl-w"><table class="pol-tbl" aria-label="${esc(x.name)}"><thead><tr><th scope="col">항목</th>${th}</tr></thead><tbody>${tr}</tbody></table></div>${t.lines.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(t.lines.length - shown.length)}줄 남음)</button></div>` : ''}`;
  }
  // v1.116 청소년 시설 목록: 부천시(재단 운영 시설이 먼저) 또는 경기도 전체. 부천시 시설에는 안전 종합평가 등급과 신고된 수련활동 수(이름 기준, 처리 단계별 중복 제외)가 붙는다.
  function polFacilityList() {
    const p = policyState(), keys = polKeys(), c = p.cache.facility, err = p.err.facility, demo = !!window.BWYFGW_DEMO;
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    if (!keys.dataGo && !demo) return empty('공공데이터 연결이 필요합니다', '키를 연결하면 청소년 수련시설을 볼 수 있습니다.', '<button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button>');
    if (err || !c) return !err && p.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>` : empty(err ? '조회 못 함' : '아직 받지 않았습니다', err || '', `<button class="btn sm" data-act="polRefresh">${err ? '다시 받기' : '받기'}</button>`);
    const all = R.policyFacilityView(c.rows, c.act, p.region), rows = polFilterRows(all, 'facility'), wide = p.region === 'gyeonggi';
    if (all.length && !rows.length) return polNoMatch();
    if (!rows.length) return empty('해당하는 시설이 없습니다', '이 지역의 수련시설 자료가 없습니다.');
    const shown = rows.slice(0, p.more);
    const li = shown.map(r => {
      const a = r.act, sub = [r.own, r.op ? (r.mode ? r.mode + ' ' : '') + r.op : '', r.cap ? `정원 ${polNum(r.cap)}명` : '', wide ? r.sgg : '', r.addr, r.tel, a && a.grade ? `안전 종합평가 ${a.grade}(${a.yr}년)` : '', a ? `신고된 수련활동 ${polNum(a.n)}개(이름 기준)${a.cert ? ' · 인증 ' + a.cert + '개' : ''}` : ''].filter(Boolean).join(' · ');
      return `<li><div class="pol-row"><span class="pol-d">${esc(r.type)}</span><span class="pol-t">${r.ours ? '<span class="bdg check">재단 운영</span> ' : ''}${esc(r.name)}</span><span class="pol-sub">${esc(sub)}</span></div></li>`;
    }).join('');
    const warn = (c.notes || []).map(n => `<span class="pol-warn">${esc(n)}</span> `).join('');
    return `<p class="muted pol-note">${esc(wide ? '경기도 청소년수련시설 전체' : '부천시 청소년수련시설')}(성평등가족부) · 안전 평가와 수련활동 신고는 한국청소년활동진흥원 자료. ${warn}${polFiltered('facility') ? `${esc(polNum(rows.length))}곳 표시(전체 ${esc(polNum(all.length))}곳). ` : ''}${esc(polAt(c.at))} 기준.</p><ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}곳 남음)</button></div>` : ''}`;
  }
  function polList(tab, topic, region) {
    const p = policyState(), key = (tab === 'ordin' ? 'ordin:' + region.id : tab) + ':' + polCk(topic), c = p.cache[key], err = p.err[key];
    const empty = (title, detail, button = '') => `<div class="empty pol-empty"><b>${esc(title)}</b>${esc(detail)}${button && `<div class="acts" style="justify-content:center">${button}</div>`}</div>`;
    if (tab === 'survey') return polSurveyList();
    if (tab === 'facility') return polFacilityList();
    if (tab === 'cert') return polCertList();
    if (tab === 'stat') return polStatView();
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
      return `<li><a class="pol-row" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><span class="pol-d">${esc(R.policyDateText(r.date))}</span><span class="pol-t">${polNewBadge(r, tab)}${esc(r.name)}</span><span class="pol-sub">${esc(sub)}</span>${ic('ext')}</a></li>`;
    }).join('');
    const partial = tab === 'bill' && !c.full ? `<p class="muted pol-note">인증키 없이 받아 낱말마다 최근 5건만 보입니다. 전체 ${polNum(c.total)}건${c.approx ? '(낱말별 합)' : ''}.</p>` : '';
    const capped = c.capped ? `<p class="muted pol-note">자료가 많아 낱말마다 최근 일부만 받았습니다.</p>` : '';
    return `${partial}${capped}<ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}건 남음)</button></div>` : ''}`;
  }
  function vPolicy() {
    const p = policyState(), keys = polKeys(), topic = polTopicNow(), region = R.POLICY_REGIONS.find(r => r.id === p.region) || R.POLICY_REGIONS[0];
    const cacheBill = p.cache['bill:' + polCk(topic)], cacheLaw = p.cache['law:' + polCk(topic)], cacheOrd = p.cache['ordin:' + region.id + ':' + polCk(topic)], cacheAll = p.cache['ordinAll:' + polCk(topic)], pop = polPopOk(p.cache.pop);
    const needLoad = !p.busy && !p.tried.has(polTrySig()) && (!cacheBill || window.BWYFGW_DEMO || (keys.dataGo && (!cacheLaw || !cacheOrd || polStale('pop', polSigPop()) || !p.cache.govall || polStale('benefit:' + polCk(topic), polSigBenefit(topic)) || polStale('rule:' + polCk(topic), polSigRule(topic)) || polStale('expc:' + polCk(topic), polSigRule(topic)) || polStale('facility', polSigFac) || polStale('cert', polSigCert))) || (keys.assembly && !p.cache['notice:' + polCk(topic)]) || Date.now() - Math.min(...[cacheBill, cacheLaw, cacheOrd].filter(Boolean).map(c => c.at || 0)) > POL_TTL);
    if (needLoad) setTimeout(() => policyLoad(false), 0);
    polViewSave();
    if (p.tab === 'stat' && typeof polStatEnsure === 'function') setTimeout(() => polStatEnsure(false), 0); // 마지막에 보던 탭이 실태조사 통계면 목록을 이어서 준비
    { const b = policyNavCount(), sig = b ? b.n + b.cls : ''; if (sig !== vPolicy.nav) { vPolicy.nav = sig; setTimeout(() => { if (typeof renderNav === 'function') renderNav(); }, 0); } } // 이 화면을 열면서 메뉴 숫자가 달라졌으면 메뉴만 다시 그린다
    if (typeof policySyncPull === 'function') setTimeout(() => policySyncPull(), 0); // 다른 PC에서 넣은 키 따라잡기(10분에 한 번)
    const ats = [cacheBill, cacheLaw, cacheOrd].filter(Boolean).map(c => c.at);
    const t8 = polYmd8(), demo = !!window.BWYFGW_DEMO, noKey = !keys.dataGo && !demo;
    const missing = (title, err, locked = false) => polStat(title, '–', locked ? '데이터를 연결하면 보입니다' : err ? '조회 못 함: ' + err : '받는 중', locked || err ? 'err' : 'busy');
    // 요약 카드 4개
    const bErr = p.err['bill:' + polCk(topic)];
    const bills = cacheBill ? polStat('국회 법률안 (22대)', polNum(cacheBill.total) + '건', cacheBill.full ? `최근 3개월 ${R.policyRecentCount(cacheBill.rows, t8, 91)}건` : `이름 기준${cacheBill.approx ? ' · 낱말별 합' : ''} · 인증키 없이 받은 건수`) : missing('국회 법률안 (22대)', bErr);
    const lawErr = p.err['law:' + polCk(topic)];
    const laws = !noKey && cacheLaw ? polStat('현행 법령', polNum(cacheLaw.rows.length) + '개', `최근 1년 제·개정 ${R.policyRecentCount(cacheLaw.rows, t8, 365)}개`) : missing('현행 법령', lawErr, noKey);
    const oErr = p.err['ordin:' + region.id + ':' + polCk(topic)];
    const ordTitle = region.label + ' 자치법규';
    const ords = !noKey && cacheOrd ? polStat(ordTitle, polNum(cacheOrd.rows.length) + '건', `최근 1년 제·개정 ${R.policyRecentCount(cacheOrd.rows, t8, 365)}건${cacheAll ? ` · 전국 ${polNum(cacheAll.total)}건${cacheAll.approx ? '(낱말별 합)' : ''}` : ''}`) : missing(ordTitle, oErr, noKey);
    const age = polAge(topic);
    const pr = pop && pop.bucheon, ch = pr ? R.policyPopChange(pr, age[0]) : null, pErr = p.err.pop;
    const people = !noKey && ch ? polStat(`부천시 ${age[1]} 인구`, polNum(ch.b) + '명', `${polYmText(ch.from)} 대비 ${ch.diff >= 0 ? '+' : ''}${polNum(ch.diff)}명${ch.pct !== null ? ` (${ch.pct >= 0 ? '+' : ''}${ch.pct.toFixed(1)}%)` : ''} · ${polYmText(ch.to)} 기준 · ${polAgeOthers(age[0], pr[pr.length - 1])}`) : !noKey && pr && !pErr ? polStat('부천시 인구', '–', '비교할 달의 자료가 아직 없습니다') : missing('부천시 인구', pErr, noKey);
    // 머리줄: 주제 · 새로 받기
    const chips = R.POLICY_TOPICS.map(t => `<button class="chip ${p.topic === t.id ? 'on' : ''}" aria-pressed="${p.topic === t.id}" data-act="polTopic" data-v="${esc(t.id)}">${esc(t.label)}</button>`).join('') + `<button class="chip ${p.topic === 'custom' ? 'on' : ''}" aria-pressed="${p.topic === 'custom'}" data-act="polCustomOpen">${p.custom ? esc(p.custom.label) : '직접 입력'}</button>`;
    const custom = p.customOpen ? `<div class="pol-custom"><input id="polCustom" class="inp grow" maxlength="60" placeholder="낱말을 띄어 쓰면 함께 찾습니다 (최대 3개, 예: 디지털 성범죄)" value="${esc(p.custom ? p.custom.words.join(' ') : '')}" aria-label="직접 입력할 주제"><button class="btn sm primary" data-act="polCustomApply">찾기</button><button class="btn sm ghost" data-act="polCustomClose">닫기</button></div>` : '';
    const head = `<div class="pol-bar"><div class="pol-chips" role="group" aria-label="주제">${chips}</div><div class="pol-tools"><span class="muted">${p.busy ? '<span class="spin"></span> 받는 중' : ats.length ? esc(polAt(Math.min(...ats))) + ' 기준' : ''}</span><button class="btn sm" data-act="polRefresh" ${p.busy ? 'disabled' : ''}>${ic('refresh')}새로 받기</button><button class="btn sm ghost" data-act="polCopy">보고서 문단 복사</button>${typeof polConnButton === 'function' ? polConnButton() : ''}</div></div>${custom}`;
    const keyBox = noKey ? `<div class="pol-connect-cta" role="note"><div class="pol-cta-ic" aria-hidden="true">${ic('spark')}</div><div class="pol-cta-b"><b>공공데이터를 연결하면 법령·자치법규·인구도 볼 수 있습니다</b><span class="muted">지금은 법률안만 표시합니다. 연결한 키는 다른 PC에서도 함께 씁니다.</span></div><button class="btn primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button></div>` : '';
    // 예전 자료가 있는데 새로 받기에 실패한 칸: 숫자는 예전 것이라는 사실을 숨기지 않는다.
    const fails = [['법률안', bErr, cacheBill], ['법령', lawErr, cacheLaw], ['자치법규', oErr, cacheOrd], ['인구', pErr, pop]].filter(([, e, c]) => e && c);
    const failBox = fails.length ? `<div class="box pol-keybox">${ic('alert')}<div><b>새로 받지 못한 자료가 있습니다.</b> ${fails.map(([n, e, c]) => esc(`${n}: ${e} (보이는 숫자는 ${polAt(c.at)} 자료)`)).join(' · ')} <button class="btn sm" data-act="polRefresh">다시 받기</button></div></div>` : '';
    const trend = cacheBill && cacheBill.full ? polTrendChart(topic, cacheBill) : polTotalsChart();
    const counts = {bill: cacheBill ? (cacheBill.full ? cacheBill.rows.length : cacheBill.total) : null, law: cacheLaw ? cacheLaw.rows.length : null, ordin: cacheOrd ? cacheOrd.rows.length : null};
    const counts2 = k => { const c = polFeedCache(k, topic); return c && c.rows ? (k === 'notice' ? R.policyFeedSort('notice', c.rows, t8).length : c.rows.length) : null; };
    Object.assign(counts, {notice: counts2('notice'), petition: counts2('petition'), report: counts2('report'), gov: counts2('gov'), benefit: counts2('benefit'), rule: counts2('rule'), expc: counts2('expc'), cert: p.cache.cert && p.cache.cert.bucheon ? (p.region === 'gyeonggi' ? p.cache.cert.gyeonggi : p.cache.cert.bucheon).length : null, stat: p.cache.statidx && p.cache.statidx.list ? p.cache.statidx.list.length : null, facility: p.cache.facility && p.cache.facility.rows ? R.policyFacilityView(p.cache.facility.rows, p.cache.facility.act, p.region).length : null, survey: p.sv && p.sv.rows ? p.sv.rows.length : null});
    // v1.114 자료 목록을 네 묶음(국회·법령·정부·지원·조사)으로 나눠 보인다. 묶음 단추는 그 묶음에서 마지막으로 본 탭으로 간다.
    const tabName = Object.fromEntries(POL_TABS), grp = POL_GROUPS.find(g => g[1].includes(p.tab)) || POL_GROUPS[0];
    const groups = `<div class="seg" role="group" aria-label="자료 묶음">${POL_GROUPS.map(([n, ids]) => `<button class="${grp[0] === n ? 'on' : ''}" aria-pressed="${grp[0] === n}" data-act="polTab" data-v="${esc(grp[0] === n ? p.tab : (p.gt[n] || ids[0]))}">${esc(n)}</button>`).join('')}</div>`;
    const tabs = grp[1].map(id => `<button role="tab" aria-selected="${p.tab === id}" class="${p.tab === id ? 'on' : ''}" data-act="polTab" data-v="${id}">${tabName[id]}${counts[id] !== null ? `<span class="c">${polNum(counts[id])}</span>` : ''}</button>`).join('');
    const chip = (act, label) => `<button type="button" class="chip on" data-act="${act}">${esc(label)}${ic('x')}</button>`;
    const fchips = (p.tab === 'bill' && p.mon ? chip('polMonClear', polYmText(p.mon) + ' 발의') : '') + (p.tab === 'bill' && p.st ? chip('polStClear', p.st) : '');
    const filterBar = p.tab === 'survey' || (p.tab === 'stat' && p.stx) ? '' : `<div class="pol-filter"><input id="polQ" class="inp" type="search" maxlength="30" autocomplete="off" placeholder="목록에서 낟말로 거르기 (이름·위원회·기관)" value="${esc(p.q)}" aria-label="목록 거르기">${fchips}</div>`;
    const regions = ['ordin', 'facility', 'cert'].includes(p.tab) ? `<div class="seg" role="group" aria-label="${p.tab === 'ordin' ? '자치법규 지역' : '시설·프로그램 지역'}">${R.POLICY_REGIONS.map(r => `<button class="${p.region === r.id ? 'on' : ''}" aria-pressed="${p.region === r.id}" data-act="polRegion" data-v="${esc(r.id)}">${esc(p.tab !== 'ordin' && r.id === 'gyeonggi' ? '경기도 전체' : r.label)}</button>`).join('')}</div>` : '';
    const scope = `<div class="card2"><ul><li>열린국회정보: 22대 의원 발의 법률안. 달별 추이는 이번 달까지, 늘어난 주제는 지난달까지. 처리 현황(계류·가결·폐기)과 소관 위원회는 그 법률안의 결과 칸을 셋니다.</li><li>성평등가족부 청소년 활동 인증프로그램(부천시·경기도 최근 등록)과 청소년 종합 실태조사 통계(2020년 한 해, 통계 111개): 통계는 처음 열 때 이름 목록을 만들고(20초쯤) 30일 보관하며, 고른 통계의 표만 그때 받습니다.</li><li>성평등가족부 청소년수련시설(공공데이터포털)과 한국청소년활동진흥원 수련활동 신고·시설 평가: 부천시·경기도 시설 목록, 재단 운영 시설 표시, 안전 종합평가 등급과 신고된 수련활동 수(같은 활동이 처리 단계마다 여러 줄로 와서 이름 기준으로 셉니다). 열린국회 표결현황은 법률안 목록에 본회의 찬성·반대·기권을 붙입니다.</li><li>법제처 국가법령정보 공유서비스: 현행 법령·자치법규·행정규칙(고시·훈령·예규)·법령해석례. 공포·발령·회신일은 마지막 일자입니다.</li><li>복지로(한국사회보장정보원) 복지서비스: 부천시 지자체 서비스 전부와 경기도·중앙부처 서비스 중 주제 낟말이 든 것. 정부24 공공서비스와 같은 이름은 한 번만 보입니다(등록일은 처음 등록한 날).</li><li>행정안전부 주민등록 인구: 부천시 행정동별 1세 단위 합계. 청소년 9~24세(청소년기본법), 청년 19~34세(청년기본법).</li><li>열린국회정보(키 필요): 진행 중 입법예고(의견 제출 마감일 기준 D-일수), 계류 청원, 국회입법조사처 이슈와 논점. 주제 낱말이 이름에 든 것만 보입니다.</li><li>정책브리핑 정책뉴스: 최근 30일 정부 발표 가운데 주제 낱말(AI·AX는 '공공 AX' 등 별도 낱말)이 제목·요약·부처에 든 것.</li><li>한국청소년정책연구원 조사 문항: 아동·청소년·청년 패널·실태조사 7종의 문항을 낱말로 검색. 원자료는 한국 아동·청소년·청년 데이터 아카이브에서 신청합니다.</li></ul><p class="muted pol-note">법률안·법령·자치법규는 이름 기준입니다. 같은 조회 결과는 6시간(인구는 최대 1주일) 재사용합니다.</p><p class="muted pol-note">바로가기(원문 사이트): <a href="https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyList" target="_blank" rel="noopener noreferrer">온통청년 청년정책</a> · <a href="https://www.nypi.re.kr/archive/mps" target="_blank" rel="noopener noreferrer">청소년 데이터 아카이브</a> · <a href="https://www.korea.kr/briefing/policyBriefingList.do" target="_blank" rel="noopener noreferrer">정책브리핑</a> · <a href="https://pal.assembly.go.kr/napal/main/main.do" target="_blank" rel="noopener noreferrer">국회 입법예고</a></p></div>`;
    const sections = [
      ['pol-summary', '주제 요약', `${head}${keyBox}${failBox}${polHighlightsHtml(topic)}<div class="pol-stats">${bills}${laws}${ords}${people}</div>`],
      ['pol-scope', '출처와 분석 범위', scope],
      ['pol-compare', '주제별 비교', (() => { const left = trend + (pop ? polPopCard(topic, pop) : ''), right = polRiseCard() + (cacheBill && cacheBill.full ? polStatusCard(topic, cacheBill) : ''); return `<div class="pol-grid"><div class="pol-col">${left}</div>${right ? `<div class="pol-col">${right}</div>` : ''}</div>`; })()],
      ['pol-list', '자료 목록', `<div class="pol-sec-h">${groups}<div class="seg" role="tablist" aria-label="자료 종류">${tabs}</div>${regions}</div>${filterBar}<div id="polListBody">${polList(p.tab, topic, region)}</div>`],
    ];
    const jump = sections.map(([id, label]) => `<button type="button" class="chip" data-act="polJump" data-v="${id}">${label}</button>`).join('');
    return `${pgh('정책 동향', esc(topic.label))}<div class="pol-jump acts" role="navigation" aria-label="정책 동향 바로가기">${jump}</div>${sections.map(([id, label, body]) => `<section class="pol-sec" id="${id}" aria-labelledby="${id}-title"><h2 tabindex="-1" id="${id}-title">${label}</h2>${body}</section>`).join('')}`;
  }
  function policyBrief() {
    const p = policyState(), topic = polTopicNow(), region = R.POLICY_REGIONS.find(r => r.id === p.region) || R.POLICY_REGIONS[0], t8 = polYmd8();
    const b = p.cache['bill:' + polCk(topic)], l = p.cache['law:' + polCk(topic)], o = p.cache['ordin:' + region.id + ':' + polCk(topic)], pop = polPopOk(p.cache.pop);
    const age = polAge(topic);
    const rise = b && b.full ? R.policyRise(R.policyMonthly(b.rows, t8.slice(0, 6), 13), {partial: true}) : null;
    const ats = [b, l, o].filter(Boolean).map(c => c.at);
    const nc = polFeedCache('notice', topic), bc = polFeedCache('benefit', topic), nrows = nc && nc.rows ? R.policyFeedSort('notice', nc.rows, t8) : null, brows = bc && bc.rows ? R.policyFeedSort('benefit', bc.rows, t8) : null;
    return R.policyBriefText({notices: nrows && nrows.length ? {n: nrows.length, soon: nrows.filter(r => R.policyDday(r.due, t8) <= 7).length} : null, benefits: brows && brows.length ? {n: brows.length, local: brows.filter(r => r.rank === 0).length} : null, label: topic.label, at: ats.length ? polAt(Math.min(...ats)) : '', bills: b ? {ok: true, total: b.total, recent3: b.full ? R.policyRecentCount(b.rows, t8, 91) : null} : null, rise, laws: l ? {ok: true, total: l.rows.length, recent1y: R.policyRecentCount(l.rows, t8, 365)} : null, ordins: o ? {ok: true, region: region.label, count: o.rows.length, recent1y: R.policyRecentCount(o.rows, t8, 365)} : null, pop: pop && pop.bucheon ? {region: '부천시', ageLabel: age[1], change: R.policyPopChange(pop.bucheon, age[0])} : null});
  }
