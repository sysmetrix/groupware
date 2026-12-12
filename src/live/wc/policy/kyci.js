// GW 비서 · 정책 동향의 '상담·복지' 탭: 한국청소년상담복지개발원이 공공데이터포털에 올린 파일데이터 31종 (v1.159).
// 자료는 src/pages/kyci/<id>.json 으로 게시되고(scripts/kyci-data.mjs 가 변환), 고른 자료 하나씩 받는다. 시설·기관은 목록과 지도로, 나머지는 원본 열 그대로 표로 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const polKy = {ds: '15088388', reg: 'bucheon', c: {}};
  const POL_KY_BASE = window.BWYFGW_DEMO ? './' : 'https://sysmetrix.github.io/groupware/';
  const POL_KY_REG = [['bucheon', '부천시'], ['gyeonggi', '경기도'], ['nation', '전국']];
  const POL_KY_ORG = '한국청소년상담복지개발원';
  function polKyGet(file) {
    if (polKy.c[file]) return polKy.c[file];
    const e = polKy.c[file] = {file};
    polFetch(POL_KY_BASE + file, 'json', 25000).then(r => {
      if (r.body && (Array.isArray(r.body.sets) || Array.isArray(r.body.rows))) e.d = r.body; else e.err = r.error || '자료 모양이 올바르지 않습니다.';
      if (S.view === 'policy' && policyState().tab === 'kyci') polListPaint();
    });
    return e;
  }
  const polKyWait = e => (e.err ? `<div class="empty pol-empty"><b>자료를 받지 못했습니다</b>${esc(e.err)}<div class="acts" style="justify-content:center"><button class="btn sm" data-act="polKyciRetry" data-v="${esc(e.file)}">다시 받기</button></div></div>` : '<p role="status" class="muted pol-note">자료를 읽는 중입니다.</p>');
  // 경기도·부천시 거르기: 시도 열이 있으면 그 열, 주소 열만 있으면 주소로 본다. 시·군 열이 없는 자료는 부천시를 고르면 경기도 전체다.
  const polKyIn = (f, r, reg) => {
    const g = f.region;
    if (!g || reg === 'nation') return true;
    if (!/^경기/.test(r[g.addr === undefined ? g.sido : g.addr])) return false;
    return reg === 'gyeonggi' || (g.sg === undefined && g.addr === undefined) || /부천/.test(r[g.sg === undefined ? g.addr : g.sg]);
  };
  function polKyciList() {
    const ix = polKyGet('policy-kyci.json');
    if (!ix.d) return polKyWait(ix);
    const sets = ix.d.sets, cur = sets.find(s => s.id === polKy.ds) || sets[0];
    const chip = s => `<button role="tab" aria-selected="${s.id === cur.id}" class="${s.id === cur.id ? 'on' : ''}" data-act="polKyciDs" data-v="${esc(s.id)}">${esc(s.name)}<span class="c">${polNum(s.n)}</span></button>`;
    const bar = `<div class="pol-tabbar" role="tablist" aria-label="상담·복지 자료">${[...new Set(sets.map(s => s.group))].map(g => `<span class="pol-tg"><span class="pol-tgl">${esc(g)}</span>${sets.filter(s => s.group === g).map(chip).join('')}</span>`).join('')}</div>`;
    return bar + polKyBody(cur);
  }
  function polKyBody(cur) {
    const c = polKyGet('kyci/' + cur.id + '.json');
    if (!c.d) return polKyWait(c);
    const f = c.d, p = policyState(), q = polQNorm(p.q), reg = f.region ? polKy.reg : 'nation';
    const rows = f.rows.filter(r => polKyIn(f, r, reg) && (!q || polQNorm(r.join(' ')).includes(q)));
    const kyDoc = 'https://www.data.go.kr/data/' + String(f.id).replace(/\D/g, '') + '/fileData.do';
    const head = `<div class="pol-sec-h"><b>${esc(f.name)}</b><span class="muted">${esc(POL_KY_ORG)} · 공공데이터포털 · ${esc(f.asOf)} 수집 · 원본 ${polNum(f.rows.length)}행</span><a class="btn sm ghost" href="${esc(kyDoc)}" target="_blank" rel="noopener noreferrer">원본 열기${ic('ext')}</a><span class="pol-fa">${polPin('상담·복지 자료', POL_KY_ORG, f.name, '', kyDoc, '공공데이터포털 파일데이터')}</span></div>`;
    const seg = f.region ? `<div class="seg" role="group" aria-label="지역">${POL_KY_REG.map(([id, n]) => `<button class="${polKy.reg === id ? 'on' : ''}" aria-pressed="${polKy.reg === id}" data-act="polKyciRg" data-v="${id}">${esc(n)}</button>`).join('')}</div>` : '';
    const sgNote = f.region && reg === 'bucheon' && f.region.sg === undefined && f.region.addr === undefined ? '이 자료는 시·군 구분이 없어 경기도 전체를 보입니다. ' : '';
    const note = `<p class="muted pol-note">${esc(sgNote + (f.note || ''))}${polNum(rows.length)}건${rows.length !== f.rows.length ? ` (전체 ${polNum(f.rows.length)}건)` : ''}</p>`;
    if (!rows.length) return head + seg + (q ? polNoMatch() : `<div class="empty pol-empty"><b>${esc((POL_KY_REG.find(x => x[0] === reg) || [0, ''])[1])}에는 자료가 없습니다</b>경기도나 전국으로 바꿔 보세요.</div>`);
    const shown = rows.slice(0, rows.length <= 80 ? 80 : p.more);
    const more = rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}건 남음)</button></div>` : '';
    const m = f.map;
    if (m) {
      const li = r => {
        const name = r[m.n], addr = m.a.map(i => r[i]).filter(Boolean).join(' '), kyUrl = R.policySafeUrl(r[m.url]), kyMap = R.policyMapUrl(name, m.lat === undefined ? NaN : parseFloat(r[m.lat]), m.lon === undefined ? NaN : parseFloat(r[m.lon]), addr);
        const go = (u, t) => (u ? `<a class="btn sm ghost" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(name + ' ' + t + '(새 창)')}">${t}${ic('ext')}</a>` : '');
        return `<li class="pol-li"><div class="pol-row pol-frow"><span class="pol-d">${esc(m.sub.map(i => r[i]).filter(Boolean).join(' · '))}</span><span class="pol-t">${esc(name)}</span><span class="pol-sub">${esc([addr, R.policyTelText(r[m.tel])].filter(Boolean).join(' · '))}</span><span class="pol-fa">${go(kyMap, '지도')}${go(kyUrl, '누리집')}${polPin('상담·복지 기관', POL_KY_ORG, name, '', kyUrl || kyDoc, addr)}</span></div></li>`;
      };
      return `${head}${seg}${note}<ul class="pol-list">${shown.map(li).join('')}</ul>${more}`;
    }
    const lk = f.link;
    const tr = r => `<tr>${r.map((v, i) => { const kyUrl = lk && i === lk.t ? R.policySafeUrl(r[lk.u]) : ''; return lk && i === lk.u ? '' : `<td${/^-?[\d,.]+$/.test(v) ? ' class="n"' : ''}>${kyUrl ? `<a href="${esc(kyUrl)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>` : esc(v)}</td>`; }).join('')}</tr>`;
    return `${head}${seg}${note}<div class="pol-tbl-w"><table class="pol-tbl pol-ky" aria-label="${esc(f.name)}"><thead><tr>${f.cols.map((n, i) => (lk && i === lk.u ? '' : `<th scope="col">${esc(n)}</th>`)).join('')}</tr></thead><tbody>${shown.map(tr).join('')}</tbody></table></div>${more}`;
  }
  HOME_ACTS.polKyciDs = (el, v) => { const p = policyState(); if (!/^\d{8}$/.test(String(v))) return; polKy.ds = v; p.more = 20; p.q = ''; renderMain(); };
  HOME_ACTS.polKyciRg = (el, v) => { const p = policyState(); if (!POL_KY_REG.some(x => x[0] === v)) return; polKy.reg = v; p.more = 20; renderMain(); };
  HOME_ACTS.polKyciRetry = (el, v) => { if (!polKy.c[v]) return; delete polKy.c[v]; polListPaint(); };
