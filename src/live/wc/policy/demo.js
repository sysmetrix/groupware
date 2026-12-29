// GW 비서 · 정책 동향 둘러보기용 지어낸 자료(polDemoPopg, polDemo). window.BWYFGW_DEMO 일 때만 불린다.
// policy/policy.js 에서 옮겼다(v1.175, 파일 길이 기준 600줄). 함수 선언만 있어 순서와 무관하게 쓸 수 있다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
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
    // 공공·경영 둘러보기 자료(지어낸 값, 모양은 R.policyPmTrim 의 결과와 같다)
    if (!p.cache['public-management']) { const f = (name, goal, ratio, k) => ({name, year: '2025', goalYear: goal, assets: 9000000 * k, debt: 900000 * k, capital: 8100000 * k, ratio, sales: 4000000 * k, opProfit: -90000 * k, netIncome: 30000 * k}), m = (name, regular, fixed) => ({name, year: '2025', regular, fixed}); p.cache['public-management'] = {ok: true, at: Date.now(), sig: 'demo', finYear: '2025', memYear: '2025', nFin: 4, nMem: 5, capped: false, fin: [f(R.POLICY_PM_SELF, '2025', 11.1, 1), f('예시도 여성재단', '2025', 8.4, 1.6), f('예시시 청소년재단', '2026', 15.2, 1.3)], mem: [m(R.POLICY_PM_SELF, 31, 5), m('예시도 여성재단', 62, 8), m('예시시 청소년재단', 74, 16), m('예시시 여성재단', 26, 3), m('예시시 시설공단', 880, 120)]}; }
    if (p.cache.demo && p.cache['bill:' + polCk(cur)]) return;
    const end = polPrevYm(), months = R.policyMonths(end, 12), mk = (n, f) => Array.from({length: n}, (_, i) => f(i));
    const day = (i, k) => months[(i * 7 + k) % 12] + String(1 + (i * 5) % 27).padStart(2, '0');
    const topics = [...polLoadTopics(cur)];
    if (!topics.some(t => t.id === polTopicBase().id)) topics.push(polTopicBase()); // 공공·경영 관점이어도 홈 카드는 고른 주제를 보여 준다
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
      p.cache['mnotice:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [4, 11, 27].map((k, i) => ({id: 'M' + i, name: `${t.words[0]} 예시법 ${i % 2 ? '시행규칙' : '시행령'} 일부개정령안`, date: dayN(k), due: dayN(k), from: dayN(k - 40), sub: '예시부 · ' + (i % 2 ? '부령' : '대통령령'), url: ''}))};
      p.cache['petition:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [3, 20, 41].map((k, i) => ({id: 'P' + i, name: `${t.words[0]} 예시 보호 강화에 관한 청원`, date: dayN(-k), sub: '예시위원회 · 예시의원 소개', url: ''}))};
      p.cache['report:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [8, 40, 95].map((k, i) => ({id: 'R' + i, name: `${t.words[0]} 정책의 쟁점과 개선 과제 예시`, date: dayN(-k), sub: '국회입법조사처 · 이슈와 논점', url: ''}))};
    }
    p.cache.council = {ok: true, at: Date.now(), sig: 'demo', rows: [['예시청소년센터 위탁 동의안', '동의안(승인안)', '원안가결'], ['예시시 여성청소년재단 출연안', '기타', '']].concat(topics.map(t => [`부천시 ${t.words[0]} 예시 조례안`, '조례안(제정)', '원안가결'])).map(([name, kind, plenR], i) => ({th: '10', no: String(90 - i), name, kind, by: '시장', date: dayN(-20 - i * 9), com: '예시위원회', comR: plenR && '원안의결', plen: plenR && dayN(-6 - i), plenR}))};
    p.cache.grantall = {ok: true, at: Date.now(), sig: 'demo', rows: topics.map(t => `${t.words[0]} 예시 지원사업 수행기관 공모`).concat('예시 문화 행사 지원 공모').map((name, i) => ({id: 'GR' + i, name, org: i % 2 ? '예시진흥원' : '예시부', from: dayN(i === 1 ? 5 : -3), due: i === 2 ? '' : dayN(6 + i * 7), time: '18:00', date: dayN(-3), url: ''}))};
    p.cache.cityall = {ok: true, at: Date.now(), sig: 'demo', tips: [], rows: R.POLICY_TOPICS.concat(R.POLICY_TOPICS_MORE).slice(0, 14).flatMap((t, i) => [{id: String(9000 + i), no: '예시시 공고 제0000-' + i + '호', name: `${t.words[0]} 예시 활동 지원사업 참여 단체 모집 공고`, org: '부천시 예시과', date: dayN(-1 - i % 5), from: dayN(-1 - i % 5), due: dayN(5 + i * 2), kind: 'call', by: i % 3 === 2 ? 'post' : 'doc', time: i % 2 ? '18:00' : '', who: i % 3 === 2 ? '' : '예시시에 있는 비영리 단체와 기관', money: i % 2 ? '총 1,000만원(예시)' : ''}, ...(i < 3 ? [{id: String(9100 + i), no: '예시시 공고 제0000-1' + i + '호', name: `예시시 ${t.words[0]} 예시 조례 일부개정조례안 입법예고`, org: '부천시 예시과', date: dayN(-2), from: dayN(-2), due: dayN(15), kind: 'law'}] : [])])};
    for (const t of topics) p.cache['benefit:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: [2, 9, 30].map((k, i) => ({id: 'B' + i, name: `${t.words[0]} 예시 지원금`, sum: `${t.words[0]} 예시 대상 · 소득 기준 예시`, date: dayN(-k), sub: i === 0 ? '경기도 부천시 예시과 · 청소년 · 현금지급 1회성 · 복지로' : '예시부 · 현금 · 상시신청', url: '', rank: i}))};
    p.cache.ythall = {ok: true, at: Date.now(), sig: 'demo', rows: [['소사청년공간 소사로움 운영', 0, '경기도 부천시'], ['경기 청년 사다리 프로그램', 1, '경기도 청년기회과'], ['청년도약계좌', 2, '금융위원회'], ['청년 면접수당', 2, '고용노동부']].map(([name, rank, org], i) => ({id: 'Y' + i, name, sum: '예시 청년정책 설명', kw: topics.map(x => x.words[0]).join(','), org, rank, due: i === 1 ? dayN(12) : '', date: dayN(-i - 1), sub: `${org} · 일자리 · 만 19~34세 · ${i === 1 ? '신청 ~' + R.policyDateText(dayN(12)) : '상시·기간 별도'}`, url: ''}))};
    p.cache.cmpall = {ok: true, at: Date.now(), t: Object.fromEntries(R.POLICY_TOPICS_MORE.map((t, i) => [t.id, {at: Date.now(), sig: t.words.join(','), n: 60 + i, m: Object.fromEntries(months.map((ym, k) => [ym, 2 + (i * 5 + k * 3) % 7 + (i % 5 === 0 && k > 8 ? 6 : 0)]))}]))}; // 비교용 달별 건수(지어낸 것)
    p.past = topics.flatMap((t, ti) => [['notice', `D${ti}-0`, `${t.words[0]} 예시 지원법 일부개정법률안`, -4, '예시위원회'], ['mnotice', '9' + ti, `${t.words[0]} 예시법 시행령 일부개정령안`, -9, '예시부'], ['gov', 'X' + ti, `${t.words[0]} 지난 예시 발표`, -45, '예시부']].map(([k, id, n, d, s]) => ({k, id, n, d: dayN(d), u: '', s, t: [polCk(t)]}))); // 지난 자료(지어낸 것)
    for (const t of topics) p.cache['press:' + polCk(t)] = {ok: true, at: Date.now(), sig: 'demo', rows: ['사업 성과보고대회 개최', '지원 우수 지방정부 포상', '시행령 제정안 국무회의 의결', '실태조사 결과 발표', '안전망 구축 토론회 개최', '참여활동 성과 공유', '상담복지 협력 강화', '정책 참여단 모집'].map((n, i) => ({id: 'PR' + i, name: `${R.policyGovWords(t).flat()[0]} ${n} 예시`, sum: '예시 요지', date: dayN(-i * 2), org: i % 2 ? '예시부' : '예시위원회', sub: (i % 2 ? '예시부' : '예시위원회') + ' · 보도자료', url: 'https://sysmetrix.github.io/groupware/?press=' + i}))};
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
  // v1.138 주제(대상)마다 알맞은 나이·성별 무리(R.policyPopProfile). 예전에는 청소년·청년만 달랐고 나머지는 모두 '전체'였다.
