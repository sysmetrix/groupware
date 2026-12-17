// GW 비서 · 정책 동향의 '청소년 시설' 탭 (v1.160): 상담복지센터·꿈드림센터·쉼터·자립지원·수련시설을 한 곳에서 유형별·지역별로 본다.
// 자료는 src/pages/kyci/fac.json.gz(scripts/kyci-data.mjs가 성평등가족부·한국청소년상담복지개발원·한국청소년활동진흥원 파일데이터를 합친 것)를 한 번 받아 쓰므로 키가 필요 없다.
// 경기도 수련시설은 공공데이터 키가 연결돼 있으면 기존 조회(운영 주체·정원·신고 활동·안전 평가)를 상세에 덧붙인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const polFx = {type: 'all', reg: 'bucheon', etc: false};
  const POL_FX_MAIN = [['bucheon', '부천시'], ['경기', '경기도'], ['서울', '서울시'], ['인천', '인천시']];
  const POL_FX_ETC = ['부산', '대구', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '경북', '경남', '제주', '전남광주'];
  // 시설 정렬: 수련관 → 문화의집 → 기타 수련시설 → 상담복지센터 → 학교밖(꿈드림)센터 → 쉼터 → 자립지원 (재단 운영 시설이 먼저)
  const POL_FX_ORDER = ['trn', 'cnsl', 'drm', 'shl', 'ind'];
  const polFxRank = r => r[0] === 'trn' ? (/수련관/.test(r[1]) ? 0 : /문화의집/.test(r[1]) ? 1 : 2) : 3 + POL_FX_ORDER.indexOf(r[0]);
  const polFxTypeList = types => POL_FX_ORDER.filter(k => types[k]).map(k => [k, types[k]]).concat(Object.entries(types).filter(([k]) => !POL_FX_ORDER.includes(k)));
  const polFxTotal = () => { const c = polKy.c['kyci/fac.json.gz']; return c && c.d ? c.d.rows.length : null; };
  const polFxIn = (r, reg) => reg === 'nation' || (reg === 'bucheon' ? r[3] === '경기' && /^부천/.test(r[4]) : r[3] === reg);
  const polFxName = reg => (POL_FX_MAIN.find(x => x[0] === reg) || [0, reg === 'nation' ? '전국' : reg])[1];
  function polFacilityList() {
    const c = polKyGet('kyci/fac.json.gz');
    if (!c.d) return polKyWait(c);
    const f = c.d, p = policyState(), q = polQNorm(p.q);
    const base = f.rows.filter(r => polFxIn(r, polFx.reg) && (!q || polQNorm(r[1] + r[2] + r[4] + r[5]).includes(q)));
    const is = (r, k) => k === 'all' || (k === 'ours' ? r[10] : r[0] === k);
    const tabs = `<div class="pol-tabbar" role="tablist" aria-label="시설 유형">${[['all', '전체'], ['ours', '재단 운영'], ...polFxTypeList(f.types)].map(([k, nm]) => `<button role="tab" aria-selected="${polFx.type === k}" class="${polFx.type === k ? 'on' : ''}" data-act="polFxType" data-v="${esc(k)}">${esc(nm)}<span class="c">${polNum(base.filter(r => is(r, k)).length)}</span></button>`).join('')}</div>`;
    const seg = ([id, nm]) => `<button class="${polFx.reg === id ? 'on' : ''}" aria-pressed="${polFx.reg === id}" data-act="polFxReg" data-v="${esc(id)}">${esc(nm)}<span class="c">${polNum(f.rows.filter(r => polFxIn(r, id)).length)}</span></button>`;
    const etcOn = polFx.etc;
    const regs = `<div class="seg" role="group" aria-label="지역">${POL_FX_MAIN.map(seg).join('')}<button class="${POL_FX_ETC.includes(polFx.reg) ? 'on' : ''}" aria-expanded="${etcOn}" data-act="polFxEtc">다른 광역 지자체</button>${seg(['nation', '전국'])}</div>${etcOn ? `<div class="seg" role="group" aria-label="다른 광역 지자체">${POL_FX_ETC.map(x => seg([x, x])).join('')}</div>` : ''}`;
    const rows = base.filter(r => is(r, polFx.type)).sort((a, b) => (b[10] - a[10]) || (polFxRank(a) - polFxRank(b)) || String(a[2]).localeCompare(String(b[2]), 'ko'));
    const head = `<p class="muted pol-note">${esc(polFxName(polFx.reg))} ${polNum(rows.length)}곳${q ? ' (낱말로 거른 결과)' : ''} · 성평등가족부·한국청소년상담복지개발원·한국청소년활동진흥원 공공데이터(${esc(f.asOf)} 수집) · 지도는 카카오맵, [상세]에서 운영·안전 평가·인력을 봅니다.</p>`;
    if (!rows.length) return `${tabs}${regs}${head}${q ? polNoMatch() : `<div class="empty pol-empty"><b>${esc(polFxName(polFx.reg))}에는 이 유형의 시설이 없습니다</b>다른 유형이나 지역을 골라 보세요.<div class="acts u-jc-center"><button class="btn sm" data-act="polFxReg" data-v="nation">전국 보기</button></div></div>`}`;
    const shown = rows.slice(0, p.more);
    const kv = (k, v) => (v ? `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>` : '');
    const go = (u, t, nm) => (u ? `<a class="btn sm ghost" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(nm + ' ' + t + '(새 창)')}">${t}${ic('ext')}</a>` : '');
    const li = r => {
      const id = r[3] + '|' + r[2] + '|' + r[4], open = p.fx === id, kyUrl = R.policySafeUrl(r[7]), kyMap = R.policyMapUrl(r[2], r[8], r[9], r[5]);
      const live = open && r[0] === 'trn' && r[3] === '경기' && p.cache.facility && p.cache.facility.rows ? R.policyFacilityView(p.cache.facility.rows, p.cache.facility.act, 'gyeonggi').find(x => x.name === r[2] || x.name === r[2].replace(/^\S+[시군구] /, '')) : null;
      const det = open ? `<div class="pol-fdet" role="region" aria-label="${esc(r[2] + ' 상세')}"><dl>${kv('주소', r[5])}${kv('전화', R.policyTelText(r[6]))}${r[11].map(([k, v]) => kv(k, v)).join('')}${live ? kv('운영(성평등가족부)', [live.mode, live.op].filter(Boolean).join(' ')) + kv('정원', live.cap ? polNum(live.cap) + '명' : '') + (live.act ? kv('신고된 수련활동', polNum(live.act.n) + '개(이름 기준)') + kv('최근 안전 종합평가', live.act.grade ? live.act.grade + '(' + live.act.yr + '년)' : '') : '') : ''}</dl></div>` : '';
      return `<li class="pol-li pol-fli ${open ? 'open' : ''}"><div class="pol-row pol-frow"><span class="pol-d">${esc(r[1])}</span><span class="pol-t">${r[10] ? '<span class="bdg check">재단 운영</span> ' : ''}${esc(r[2])}</span><span class="pol-sub">${esc([polFx.reg === 'nation' || polFx.reg !== 'bucheon' ? r[3] + ' ' + r[4] : '', r[5], R.policyTelText(r[6])].filter(Boolean).join(' · '))}</span><span class="pol-fa">${go(kyMap, '지도', r[2])}${go(kyUrl, '누리집', r[2])}<button type="button" class="btn sm ghost" data-act="polFacOpen" data-v="${esc(id)}" aria-expanded="${open}">${open ? '접기' : '상세'}</button>${polPin('청소년 시설', '공공데이터포털', r[2], '', kyUrl || kyMap, r[5])}</span></div>${det}</li>`;
    };
    return `${tabs}${regs}${head}<ul class="pol-list">${shown.map(li).join('')}</ul>${rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}곳 남음)</button></div>` : ''}`;
  }
  HOME_ACTS.polFxType = (el, v) => { if (!/^(all|ours|cnsl|drm|shl|ind|trn)$/.test(String(v))) return; polFx.type = v; policyState().more = 20; renderMain(); };
  HOME_ACTS.polFxReg = (el, v) => { if (!(v === 'nation' || POL_FX_MAIN.some(x => x[0] === v) || POL_FX_ETC.includes(v))) return; polFx.reg = v; polFx.etc = POL_FX_ETC.includes(v); policyState().more = 20; renderMain(); };
  HOME_ACTS.polFxEtc = () => { polFx.etc = !polFx.etc; renderMain(); };
  HOME_ACTS.polFacOpen = (el, v) => { const p = policyState(); p.fx = p.fx === v ? '' : String(v || ''); polListPaint(); };
  // 재단·지역 모드의 시설 표에서 [상세]: 자료실 청소년 시설 탭을 부천시로 열고 그 시설을 펼친다.
  HOME_ACTS.polFacGo = (el, v) => { const p = policyState(), g = POL_GROUPS.find(x => x[1].includes('facility')); p.mode = 'library'; p.tab = 'facility'; if (g) p.gt[g[0]] = 'facility'; polFx.reg = 'bucheon'; polFx.type = 'all'; p.q = ''; p.fx = '경기|' + String(v || ''); p.more = 20; renderMain(); setTimeout(() => { const e = root.querySelector('.pol-fli.open'); if (e) e.scrollIntoView({block: 'center'}); }, 0); };
