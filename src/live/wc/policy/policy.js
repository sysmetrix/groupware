// GW 비서 · 보고 > 정책 동향 (v1.91, 2026-12-08 사용자 요청 '공공데이터·법제처로 지역·청소년·청년 정책 동향을 보는 페이지')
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
  function policyState() {
    if (!S.policy) {
      S.policy = {topic: 'youth', custom: null, customOpen: false, tab: 'bill', region: 'bucheon', more: 20, busy: 0, cache: store.get('policyCache', {}) || {}, err: {}, tried: new Set()};
      if (typeof polLocal === 'function' && typeof polApplyView === 'function') polApplyView(polLocal()); // 지역·직접 입력 주제는 다른 PC와 맞춘 값으로 시작
    }
    return S.policy;
  }
  // 캐시 이름: 직접 입력 주제는 기본 주제와 이름이 같아도 섞이지 않게 앞에 '직접:'을 붙인다.
  const polCk = t => (t && t.custom ? '직접:' : '') + (t ? t.label : '');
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
    const last = months[months.length - 1], before = months.find(m => m.ym === R.policyMonths(last.ym, 13)[0]);
    const got = await Promise.all([before, last].filter(Boolean).map(m => polOdRegion(key, m.path, POL_POP_CODE)));
    const bad = got.find(x => !x.ok);
    if (bad) return bad;
    const rows = got.map(g => R.policyPopLegal(g.rows, POL_POP_CODE)).filter(Boolean);
    return rows.length ? {ok: true, bucheon: rows} : {ok: false, msg: '부천시 인구 자료를 찾지 못했습니다.'};
  }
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
    if (window.BWYFGW_DEMO) { p.tried.add(polTrySig()); polDemo(); if (S.view === 'policy') renderMain(); return; }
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
      jobs.push(() => polLoadOne('pop', 'od1|' + polPrevYm(), force, () => polPopLoad(keys.dataGo), 7 * 86400_000)); // 인구는 달마다 바뀌므로(sig = 지난달) 일주일 동안 다시 받지 않는다
    }
    // 동시에 3개까지
    let i = 0;
    try { if (S.view === 'policy') renderMain(); await Promise.all(Array.from({length: 3}, async () => { while (i < jobs.length) { const j = jobs[i++]; try { await j(); } catch { /* 한 묶음 실패는 그 칸에만 보인다 */ } } })); }
    finally { p.busy = 0; }
    if (p.again) { p.again = false; policyLoad(true); return; }
    if (S.view === 'policy') renderMain();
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
      p.cache['bill:' + polCk(t)] = {ok: true, full: true, total: n, at: Date.now(), sig: 'demo', rows: R.policyMerge([mk(n, i => ({id: `D${ti}-${i}`, name: `${t.words[0]} 예시 지원법 일부개정법률안`, date: ti === 4 && i < 9 ? months[11 - (i % 3)] + '10' : day(i, ti), committee: '예시위원회'}))])};
    }
    for (const t of topics) {
      p.cache['law:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: mk(6, i => ({id: 'L' + i, name: `${t.words[0]} 예시 기본법${i ? ' 시행령' : ''}`, date: day(i, 3), change: i % 2 ? '일부개정' : '타법개정', org: '예시부', type: i ? '대통령령' : '법률'}))};
      for (const r of R.POLICY_REGIONS) p.cache['ordin:' + r.id + ':' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: mk(5, i => ({id: 'O' + i, name: `${r.prefix} ${t.words[0]} 예시 조례`, date: day(i, 5), change: '일부개정', org: r.id === 'gyeonggi' ? '경기도' : '경기도 부천시', type: '조례'}))};
      p.cache['ordinAll:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', total: 1234, rows: []};
    }
    p.cache.pop = {ok: true, at: Date.now(), sig: 'demo', bucheon: [{ym: months[0], total: 765000, youth: 118000, young: 171000, dongs: 37}, {ym: months[11], total: 758000, youth: 115500, young: 168200, dongs: 37}]};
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
  // 달별 막대(법률안 발의). 이번 달은 아직 끝나지 않아 옅게 칠한다.
  function polTrendChart(topic, bills) {
    const ym = polYmd8().slice(0, 6), s = R.policyMonthly(bills.rows, ym, 12), max = Math.max(1, ...s.map(x => x.n));
    const W = 600, H = 150, bw = 36, gap = (W - 24 - bw * 12) / 11;
    const bars = s.map((x, i) => { const h = Math.round(x.n / max * 100), xx = 12 + i * (bw + gap), part = x.ym === ym; return `<g><rect x="${xx}" y="${118 - h}" width="${bw}" height="${Math.max(h, 1)}" rx="4" fill="${part ? 'var(--accent-soft)' : 'var(--accent)'}"><title>${esc(polYmText(x.ym))} ${x.n}건${part ? ' (이번 달, 집계 중)' : ''}</title></rect><text x="${xx + bw / 2}" y="${112 - h}" font-size="12" text-anchor="middle" fill="var(--fg)">${x.n}</text><text x="${xx + bw / 2}" y="${138}" font-size="12" text-anchor="middle" fill="var(--muted)">${esc(polYmText(x.ym))}</text></g>`; }).join('');
    return `<div class="card2 pol-wide"><div class="ct"><span>'${esc(topic.label)}' 법률안 달별 발의</span><span class="muted">제22대 국회 · 이름 기준 · 이번 달은 옅게</span></div><svg role="img" aria-label="달별 발의 건수, 상세 수치는 아래 데이터 표" viewBox="0 0 ${W} ${H}" width="100%" height="${H}">${bars}</svg>${chartTable('달별 발의 건수', ['달', '건수'], s.map(x => [esc(polYmText(x.ym)), esc(x.n)]))}</div>`;
  }
  // 키 없는 국회 자료: 주제별 전체 건수 막대
  function polTotalsChart() {
    const p = policyState(), rows = R.POLICY_TOPICS.map(t => [t, p.cache['bill:' + polCk(t)]]), max = Math.max(1, ...rows.map(([, c]) => (c && c.total) || 0));
    const svg = rows.map(([t, c], i) => { const v = c ? c.total : null, w = v ? Math.max(2, v / max * 380) : 2; return `<g><text x="0" y="${i * 26 + 16}" font-size="12" fill="var(--fg)">${esc(t.label)}</text><rect x="110" y="${i * 26 + 5}" width="${w}" height="14" rx="3" fill="${v ? 'var(--accent)' : 'var(--line)'}"/><text x="${116 + w}" y="${i * 26 + 16}" font-size="12" fill="var(--fg)">${v === null ? '조회 못 함' : polNum(v) + '건' + (c.approx ? '(낱말별 합)' : '')}</text></g>`; }).join('');
    return `<div class="card2 pol-wide"><div class="ct"><span>주제별 법률안 수</span><span class="muted">제22대 국회 전체 · 이름 기준</span></div><svg role="img" aria-label="주제별 법률안 수" viewBox="0 0 600 ${rows.length * 26}" width="100%" height="${rows.length * 26}">${svg}</svg><p class="muted pol-note">열린국회 인증키를 넣으면 달별 추이와 늘어난 주제를 보여 드립니다. 아래 '연결 설정'에서 넣을 수 있습니다.</p></div>`;
  }
  // 늘어난 주제(키가 있을 때만 판단)
  function polRiseCard() {
    const p = policyState(), ym = polYmd8().slice(0, 6);
    const rows = R.POLICY_TOPICS.map(t => { const c = p.cache['bill:' + polCk(t)]; if (!c || !c.full) return {t, r: null}; return {t, r: R.policyRise(R.policyMonthly(c.rows, ym, 13), {partial: true})}; });
    if (!rows.some(x => x.r)) return '';
    const li = rows.map(({t, r}) => `<li><button type="button" class="pol-rise ${p.topic === t.id ? 'on' : ''}" data-act="polTopic" data-v="${esc(t.id)}"><b>${esc(t.label)}</b><span>${r ? `최근 3개월 ${r.recentSum}건 · 월 ${r.recentAvg.toFixed(1)}건 (앞선 9개월 월 ${r.baseAvg.toFixed(1)}건)` : '조회 못 함'}</span>${r && r.rising ? '<span class="bdg check">늘어남</span>' : ''}</button></li>`).join('');
    return `<div class="card2"><div class="ct"><span>늘어난 주제</span><span class="muted">지난달까지 기준</span></div><ul class="pol-rises">${li}</ul><p class="muted pol-note">최근 3개월 월평균이 앞선 9개월의 1.5배 이상이고 5건 이상이면 '늘어남'으로 봅니다.</p></div>`;
  }
  function polList(tab, topic, region) {
    const p = policyState(), keys = polKeys(), c = tab === 'bill' ? p.cache['bill:' + polCk(topic)] : tab === 'law' ? p.cache['law:' + polCk(topic)] : p.cache['ordin:' + region.id + ':' + polCk(topic)];
    const errKey = tab === 'bill' ? 'bill:' + polCk(topic) : tab === 'law' ? 'law:' + polCk(topic) : 'ordin:' + region.id + ':' + polCk(topic);
    if (tab !== 'bill' && !keys.dataGo && !window.BWYFGW_DEMO) return `<div class="empty pol-empty"><b>공공데이터 인증키가 필요합니다</b>아래 '연결 설정'에 공공데이터포털 인증키를 넣으면 법령·자치법규를 볼 수 있습니다.</div>`;
    if (p.err[errKey]) return `<div class="empty pol-empty"><b>조회 못 함</b>${esc(p.err[errKey])}<div class="acts" style="justify-content:center"><button class="btn sm" data-act="polRefresh">다시 받기</button></div></div>`;
    if (!c) return p.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>` : `<div class="empty pol-empty"><b>아직 받지 않았습니다</b><div class="acts" style="justify-content:center"><button class="btn sm" data-act="polRefresh">받기</button></div></div>`;
    const rows = (c.rows || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!rows.length) return `<div class="empty pol-empty"><b>해당하는 자료가 없습니다</b>${tab === 'ordin' ? esc(region.label) + ' 자치법규 가운데 이름에 ' : '이름에 '}'${esc(topic.words.join("', '"))}'이(가) 들어간 것이 없습니다.</div>`;
    const shown = rows.slice(0, p.more);
    const li = shown.map(r => {
      const href = tab === 'bill' ? R.policyBillUrl(r.id) : R.policyLawUrl(tab, r.name);
      const sub = tab === 'bill' ? [r.committee || '소관위 미정', r.result].filter(Boolean).join(' · ') : [r.type, r.change, r.org].filter(Boolean).join(' · ');
      return `<li><a class="pol-row" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><span class="pol-d">${esc(R.policyDateText(r.date))}</span><span class="pol-t">${esc(r.name)}</span><span class="pol-sub">${esc(sub)}</span>${ic('ext')}</a></li>`;
    }).join('');
    const partial = tab === 'bill' && !c.full ? `<p class="muted pol-note">인증키 없이 받아 낱말마다 최근 5건만 보입니다. 전체 ${polNum(c.total)}건${c.approx ? '(낱말별 합)' : ''}.</p>` : '';
    const capped = c.capped ? `<p class="muted pol-note">자료가 많아 낱말마다 최근 일부만 받았습니다.</p>` : '';
    return `${partial}${capped}<ul class="pol-list">${li}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}건 남음)</button></div>` : ''}`;
  }
  function polSettings() {
    const k = polKeys();
    const st = (v, what) => v ? `<span class="bdg confirm">넣음 · ${esc(R.policyKeyMask(v))}</span> <button class="btn sm ghost" data-act="polKeyClear" data-v="${what}">빼기</button>` : '<span class="bdg info">없음</span>';
    return `<details class="pol-set" ${!k.dataGo && !window.BWYFGW_DEMO ? 'open' : ''}><summary>연결 설정 (공공데이터 인증키)</summary>
      <div class="pol-set-row"><label for="polKeyDataGo"><b>공공데이터포털 인증키</b> ${st(k.dataGo, 'dataGo')}<span class="muted">법령·자치법규·인구. 법제처 국가법령정보 공유서비스와 행정안전부_지역별(행정동) 성별 연령별 주민등록 인구수 활용신청 뒤 마이페이지의 '일반 인증키(Decoding)'를 넣습니다.</span></label><div class="pol-set-in"><input id="polKeyDataGo" aria-label="공공데이터포털 인증키" class="inp grow" type="password" autocomplete="off" placeholder="일반 인증키 붙여넣기"><button class="btn sm primary" data-act="polKeySave" data-v="dataGo">넣고 시험</button></div></div>
      <div class="pol-set-row"><label for="polKeyAssembly"><b>열린국회정보 인증키 (선택)</b> ${st(k.assembly, 'assembly')}<span class="muted">없으면 법률안은 건수와 최근 5건만 보입니다. open.assembly.go.kr 마이페이지에서 무료로 받습니다.</span></label><div class="pol-set-in"><input id="polKeyAssembly" aria-label="열린국회정보 인증키" class="inp grow" type="password" autocomplete="off" placeholder="인증키 붙여넣기"><button class="btn sm primary" data-act="polKeySave" data-v="assembly">넣고 시험</button></div></div>
      <p class="muted pol-note">키와 직접 입력 주제·자치법규 지역은 그룹웨어 개인 ToDo의 '[GW 비서] 정책 동향 설정' 기록(완료 상태)에 그대로(암호화하지 않은 글자로) 저장되어 집·사무실·노트북의 GW 비서가 함께 씁니다. 그 ToDo를 여는 사람은 키를 볼 수 있습니다. 그 기록을 지우면 각 PC에서 키를 다시 넣어야 합니다. 설정 옮기기 파일에는 담지 않습니다. 바깥으로 보내는 것은 검색어와 이 키뿐이며 그룹웨어 자료는 보내지 않습니다.</p><p class="muted pol-note">${esc(typeof policySyncLine === 'function' ? policySyncLine() : '')}</p></details>`;
  }
  function vPolicy() {
    const p = policyState(), keys = polKeys(), topic = polTopicNow(), region = R.POLICY_REGIONS.find(r => r.id === p.region) || R.POLICY_REGIONS[0];
    const cacheBill = p.cache['bill:' + polCk(topic)], cacheLaw = p.cache['law:' + polCk(topic)], cacheOrd = p.cache['ordin:' + region.id + ':' + polCk(topic)], cacheAll = p.cache['ordinAll:' + polCk(topic)], pop = polPopOk(p.cache.pop);
    const needLoad = !p.busy && !p.tried.has(polTrySig()) && (!cacheBill || window.BWYFGW_DEMO || (keys.dataGo && (!cacheLaw || !cacheOrd || !pop)) || Date.now() - Math.min(...[cacheBill, cacheLaw, cacheOrd].filter(Boolean).map(c => c.at || 0)) > POL_TTL);
    if (needLoad) setTimeout(() => policyLoad(false), 0);
    if (typeof policySyncPull === 'function') setTimeout(() => policySyncPull(), 0); // 다른 PC에서 넣은 키 따라잡기(10분에 한 번)
    const ats = [cacheBill, cacheLaw, cacheOrd].filter(Boolean).map(c => c.at);
    const t8 = polYmd8(), demo = !!window.BWYFGW_DEMO, noKey = !keys.dataGo && !demo;
    const busy = c => (!c && p.busy ? 'busy' : '');
    // 요약 카드 4개
    const bErr = p.err['bill:' + polCk(topic)];
    const bills = cacheBill ? polStat('국회 법률안 (22대)', polNum(cacheBill.total) + '건', cacheBill.full ? `최근 3개월 ${R.policyRecentCount(cacheBill.rows, t8, 91)}건` : `이름 기준${cacheBill.approx ? ' · 낱말별 합' : ''} · 인증키 없이 받은 건수`) : polStat('국회 법률안 (22대)', '–', bErr ? '조회 못 함: ' + bErr : '받는 중', bErr ? 'err' : busy(cacheBill) || 'busy');
    const lawErr = p.err['law:' + polCk(topic)];
    const laws = noKey ? polStat('현행 법령', '–', '인증키를 넣으면 보입니다', 'err') : cacheLaw ? polStat('현행 법령', polNum(cacheLaw.rows.length) + '개', `최근 1년 제·개정 ${R.policyRecentCount(cacheLaw.rows, t8, 365)}개`) : polStat('현행 법령', '–', lawErr ? '조회 못 함: ' + lawErr : '받는 중', lawErr ? 'err' : 'busy');
    const oErr = p.err['ordin:' + region.id + ':' + polCk(topic)];
    const ords = noKey ? polStat(region.label + ' 자치법규', '–', '인증키를 넣으면 보입니다', 'err') : cacheOrd ? polStat(region.label + ' 자치법규', polNum(cacheOrd.rows.length) + '건', `최근 1년 제·개정 ${R.policyRecentCount(cacheOrd.rows, t8, 365)}건${cacheAll ? ` · 전국 ${polNum(cacheAll.total)}건${cacheAll.approx ? '(낱말별 합)' : ''}` : ''}`) : polStat(region.label + ' 자치법규', '–', oErr ? '조회 못 함: ' + oErr : '받는 중', oErr ? 'err' : 'busy');
    const age = polAge(topic);
    const pr = pop && pop.bucheon, ch = pr ? R.policyPopChange(pr, age[0]) : null, pErr = p.err.pop;
    const people = noKey ? polStat('부천시 인구', '–', '인증키를 넣으면 보입니다', 'err') : ch ? polStat(`부천시 ${age[1]} 인구`, polNum(ch.b) + '명', `${polYmText(ch.from)} 대비 ${ch.diff >= 0 ? '+' : ''}${polNum(ch.diff)}명${ch.pct !== null ? ` (${ch.pct >= 0 ? '+' : ''}${ch.pct.toFixed(1)}%)` : ''} · ${polYmText(ch.to)} 기준 · ${polAgeOthers(age[0], pr[pr.length - 1])}`) : pr && !pErr ? polStat('부천시 인구', '–', '비교할 달의 자료가 아직 없습니다') : polStat('부천시 인구', '–', pErr ? '조회 못 함: ' + pErr : '받는 중', pErr ? 'err' : 'busy');
    // 머리줄: 주제 · 새로 받기
    const chips = R.POLICY_TOPICS.map(t => `<button class="chip ${p.topic === t.id ? 'on' : ''}" aria-pressed="${p.topic === t.id}" data-act="polTopic" data-v="${esc(t.id)}">${esc(t.label)}</button>`).join('') + `<button class="chip ${p.topic === 'custom' ? 'on' : ''}" aria-pressed="${p.topic === 'custom'}" data-act="polCustomOpen">${p.custom ? esc(p.custom.label) : '직접 입력'}</button>`;
    const custom = p.customOpen ? `<div class="pol-custom"><input id="polCustom" class="inp grow" maxlength="60" placeholder="낱말을 띄어 쓰면 함께 찾습니다 (최대 3개, 예: 디지털 성범죄)" value="${esc(p.custom ? p.custom.words.join(' ') : '')}" aria-label="직접 입력할 주제"><button class="btn sm primary" data-act="polCustomApply">찾기</button><button class="btn sm ghost" data-act="polCustomClose">닫기</button></div>` : '';
    const head = `<div class="pol-bar"><div class="pol-chips" role="group" aria-label="주제">${chips}</div><div class="pol-tools"><span class="muted">${p.busy ? '<span class="spin"></span> 받는 중' : ats.length ? esc(polAt(Math.min(...ats))) + ' 기준' : ''}</span><button class="btn sm" data-act="polRefresh" ${p.busy ? 'disabled' : ''}>${ic('refresh')}새로 받기</button><button class="btn sm ghost" data-act="polCopy">보고서 문단 복사</button></div></div>${custom}`;
    const keyBox = noKey ? `<div class="box pol-keybox">${ic('alert')}<div><b>공공데이터 인증키를 넣으면 법령·자치법규·인구까지 보입니다.</b> 지금은 국회 법률안만 인증키 없이 받은 건수로 보입니다. <button class="btn sm" data-act="polKeyFocus">인증키 넣기</button></div></div>` : '';
    // 예전 자료가 있는데 새로 받기에 실패한 칸: 숫자는 예전 것이라는 사실을 숨기지 않는다.
    const fails = [['법률안', p.err['bill:' + polCk(topic)], cacheBill], ['법령', p.err['law:' + polCk(topic)], cacheLaw], ['자치법규', p.err['ordin:' + region.id + ':' + polCk(topic)], cacheOrd], ['인구', p.err.pop, pop]].filter(([, e, c]) => e && c);
    const failBox = fails.length ? `<div class="box pol-keybox">${ic('alert')}<div><b>새로 받지 못한 자료가 있습니다.</b> ${fails.map(([n, e, c]) => esc(`${n}: ${e} (보이는 숫자는 ${polAt(c.at)} 자료)`)).join(' · ')} <button class="btn sm" data-act="polRefresh">다시 받기</button></div></div>` : '';
    const trend = cacheBill && cacheBill.full ? polTrendChart(topic, cacheBill) : polTotalsChart();
    const counts = {bill: cacheBill ? (cacheBill.full ? cacheBill.rows.length : cacheBill.total) : null, law: cacheLaw ? cacheLaw.rows.length : null, ordin: cacheOrd ? cacheOrd.rows.length : null};
    const tabs = [['bill', '법률안'], ['law', '법령'], ['ordin', '자치법규']].map(([id, n]) => `<button role="tab" aria-selected="${p.tab === id}" class="${p.tab === id ? 'on' : ''}" data-act="polTab" data-v="${id}">${n}${counts[id] !== null ? `<span class="c">${polNum(counts[id])}</span>` : ''}</button>`).join('');
    const regions = p.tab === 'ordin' ? `<div class="seg" role="group" aria-label="자치법규 지역">${R.POLICY_REGIONS.map(r => `<button class="${p.region === r.id ? 'on' : ''}" aria-pressed="${p.region === r.id}" data-act="polRegion" data-v="${esc(r.id)}">${esc(r.label)}</button>`).join('')}</div>` : '';
    const foot = `<p class="muted pol-note">출처: 열린국회정보(의원 발의 법률안), 법제처 국가법령정보 공유서비스(현행 법령·자치법규, 공포일은 마지막 제·개정일), 행정안전부 지역별(행정동) 성별 연령별 주민등록 인구(1세 단위 행정동 자료를 부천시로 더함, 청소년 9~24세는 청소년기본법·청년 19~34세는 청년기본법 기준). 이름에 낱말이 들어간 것만 셉니다. 같은 조건은 6시간 동안 다시 받지 않습니다.</p>`;
    return `${pgh('보고', '')}${head}${keyBox}${failBox}<div class="pol-stats">${bills}${laws}${ords}${people}</div><div class="pol-grid">${trend}${polRiseCard()}</div><section class="pol-sec" aria-label="자료 목록"><div class="pol-sec-h"><div class="seg" role="tablist" aria-label="자료 종류">${tabs}</div>${regions}</div>${polList(p.tab, topic, region)}</section>${polSettings()}${foot}`;
  }
  function policyBrief() {
    const p = policyState(), topic = polTopicNow(), region = R.POLICY_REGIONS.find(r => r.id === p.region) || R.POLICY_REGIONS[0], t8 = polYmd8();
    const b = p.cache['bill:' + polCk(topic)], l = p.cache['law:' + polCk(topic)], o = p.cache['ordin:' + region.id + ':' + polCk(topic)], pop = polPopOk(p.cache.pop);
    const age = polAge(topic);
    const rise = b && b.full ? R.policyRise(R.policyMonthly(b.rows, t8.slice(0, 6), 13), {partial: true}) : null;
    const ats = [b, l, o].filter(Boolean).map(c => c.at);
    return R.policyBriefText({label: topic.label, at: ats.length ? polAt(Math.min(...ats)) : '', bills: b ? {ok: true, total: b.total, recent3: b.full ? R.policyRecentCount(b.rows, t8, 91) : null} : null, rise, laws: l ? {ok: true, total: l.rows.length, recent1y: R.policyRecentCount(l.rows, t8, 365)} : null, ordins: o ? {ok: true, region: region.label, count: o.rows.length, recent1y: R.policyRecentCount(o.rows, t8, 365)} : null, pop: pop && pop.bucheon ? {region: '부천시', ageLabel: age[1], change: R.policyPopChange(pop.bucheon, age[0])} : null});
  }
  // 인증키 넣고 시험: 시험이 실패하면 저장하지 않는다.
  async function policyKeySave(which) {
    const el = $(which === 'assembly' ? '#polKeyAssembly' : '#polKeyDataGo'), key = R.policyKeyClean(el && el.value);
    if (!key) { toast('인증키 모양이 아닙니다. 공백 없이 다시 붙여 넣어 주세요.'); return; }
    toast('인증키를 시험하는 중입니다.');
    // 열린국회는 키가 없거나 틀려도 시험용 5건을 줄 수 있어, 5건보다 많이 오는지로 확인한다.
    const r = which === 'assembly' ? await polBillsWord('청소년', key).then(x => (x.ok && (x.rows.length > 5 || x.total <= 5)) ? x : {ok: false, msg: x.msg || '인증키가 맞지 않습니다.'}) : await polLawWord('law', '청소년', key, 1);
    if (!r.ok) { toast('저장하지 않았습니다: ' + (r.msg || '시험 호출이 실패했습니다.') + (which === 'dataGo' ? ' 활용신청 직후라면 잠시 뒤 다시 해 주세요.' : '')); return; }
    if (!(typeof policyLocalChange === 'function' && policyLocalChange({[which]: key}))) { toast('저장 공간이 모자라 저장하지 못했습니다.'); return; }
    if (el) el.value = '';
    toast('인증키를 넣었습니다. 자료를 다시 받고, 다른 PC의 GW 비서에도 같은 키를 맞춥니다.');
    policyLoad(true);
  }
  function policyKeyClear(which) {
    if (typeof policyLocalChange === 'function') policyLocalChange({[which]: ''});
    toast('인증키를 뺐습니다. 다른 PC에서도 빠집니다.');
    renderMain();
  }
