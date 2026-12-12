// GW 비서 · 정책 동향의 '상담·활동 통계' 탭 (v1.160): 한국청소년상담복지개발원·한국청소년활동진흥원 공공데이터포털 파일데이터를 영역 4개로 나눠 표로 본다.
// 자료는 src/pages/policy-kyci.json(목록)과 src/pages/kyci/<id>.json.gz(표)로 게시되고(scripts/kyci-data.mjs), 고른 자료 하나씩 받는다. 시설·기관은 kyci/fac.json.gz 로 '청소년 시설' 탭(facility.js)이 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const polKy = {sec: 'crisis', ds: '', reg: 'bucheon', c: {}};
  const POL_KY_BASE = window.BWYFGW_DEMO ? './' : 'https://sysmetrix.github.io/groupware/';
  const POL_KY_REG = [['bucheon', '부천시'], ['gyeonggi', '경기도'], ['nation', '전국']];
  const POL_KY_ORG = '공공데이터포털';
  // 받기: .json.gz 는 풀어서 읽는다. 서버가 이미 풀어 보냈거나 일반 JSON이면 그대로 읽는다(앞 두 바이트로 구분).
  async function polKyRead(file) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 30000);
    try {
      const r = await fetch(POL_KY_BASE + file, {signal: ac.signal, credentials: 'omit'});
      if (!r.ok) return {error: '응답 ' + r.status};
      const b = new Uint8Array(await r.arrayBuffer());
      const txt = b[0] === 0x1f && b[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(b);
      return {body: JSON.parse(txt)};
    } catch (e) { return {error: e && e.name === 'AbortError' ? '응답이 늦어 멈췄습니다.' : '자료를 받지 못했습니다.'}; } finally { clearTimeout(t); }
  }
  function polKyGet(file) {
    if (polKy.c[file]) return polKy.c[file];
    const e = polKy.c[file] = {file};
    polKyRead(file).then(r => {
      if (r.body && (Array.isArray(r.body.sets) || Array.isArray(r.body.rows))) e.d = r.body; else e.err = r.error || '자료 모양이 올바르지 않습니다.';
      if (S.view === 'policy') { const tb = policyState().tab; if (tb === 'facility') renderMain(); else if (tb === 'kyci') polListPaint(); } // 시설은 탭 숫자도 바뀌어 화면 전체를 다시 그린다
    });
    return e;
  }
  const polKyWait = e => (e.err ? `<div class="empty pol-empty"><b>자료를 받지 못했습니다</b>${esc(e.err)}<div class="acts" style="justify-content:center"><button class="btn sm" data-act="polKyciRetry" data-v="${esc(e.file)}">다시 받기</button></div></div>` : '<p role="status" class="muted pol-note">자료를 읽는 중입니다.</p>');
  // 경기도·부천시 거르기: 시도 열이 있으면 그 열을 본다. 시·군 열이 없는 자료는 부천시를 고르면 경기도 전체다.
  const polKyIn = (f, r, reg) => {
    const g = f.region;
    if (!g || reg === 'nation') return true;
    if (!/^경기/.test(r[g.sido])) return false;
    return reg === 'gyeonggi' || g.sg === undefined || /부천/.test(r[g.sg]);
  };
  function polKyciList() {
    const ix = polKyGet('policy-kyci.json');
    if (!ix.d) return polKyWait(ix);
    const {secs, sets, docs} = ix.d, all = secs.concat([{id: 'docs', name: '자료실', desc: '영상·사진·문서 형식이라 표로 만들 수 없는 자료는 원본 링크로 둡니다.'}]);
    const sec = all.find(s => s.id === polKy.sec) || all[0], n = id => (id === 'docs' ? docs.length : sets.filter(s => s.sec === id).length);
    const bar = `<div class="pol-tabbar" role="tablist" aria-label="상담·활동 통계 영역">${all.map(s => `<button role="tab" aria-selected="${s.id === sec.id}" class="${s.id === sec.id ? 'on' : ''}" data-act="polKyciSec" data-v="${esc(s.id)}">${esc(s.name)}<span class="c">${n(s.id)}</span></button>`).join('')}</div><p class="muted pol-note">${esc(sec.desc)} · 한국청소년상담복지개발원·한국청소년활동진흥원·성평등가족부 · ${esc(POL_KY_ORG)} · ${esc(ix.d.asOf)} 수집</p>`;
    if (sec.id === 'docs') return bar + `<ul class="pol-list">${docs.map(([id, name, ext, mb]) => { const kyDoc = 'https://www.data.go.kr/data/' + String(id).replace(/\D/g, '') + '/fileData.do'; return `<li class="pol-li"><div class="pol-row pol-frow"><span class="pol-d">${esc(ext)}</span><span class="pol-t">${esc(name)}</span><span class="pol-sub">${mb ? esc(mb + 'MB') : '외부 사이트·API'}</span><span class="pol-fa"><a class="btn sm ghost" href="${esc(kyDoc)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(name + ' 원본(새 창)')}">원본 열기${ic('ext')}</a></span></div></li>`; }).join('')}</ul>`;
    const mine = sets.filter(s => s.sec === sec.id), cur = mine.find(s => s.id === polKy.ds) || mine[0];
    const grp = s => (s.name.includes(' · ') ? s.name.split(' · ')[0] : '');
    const chip = s => `<button role="tab" aria-selected="${s.id === cur.id}" class="${s.id === cur.id ? 'on' : ''}" data-act="polKyciDs" data-v="${esc(s.id)}">${esc(grp(s) ? s.name.split(' · ').slice(1).join(' · ') : s.name)}<span class="c">${polNum(s.n)}</span></button>`;
    const pick = `<div class="pol-tabbar" role="tablist" aria-label="자료 고르기">${[...new Set(mine.map(grp))].map(g => `<span class="pol-tg">${g ? `<span class="pol-tgl">${esc(g)}</span>` : ''}${mine.filter(s => grp(s) === g).map(chip).join('')}</span>`).join('')}</div>`;
    return bar + pick + polKyBody(cur);
  }
  function polKyBody(cur) {
    const c = polKyGet('kyci/' + cur.id + '.json.gz');
    if (!c.d) return polKyWait(c);
    const f = c.d, p = policyState(), q = polQNorm(p.q), reg = f.region ? polKy.reg : 'nation';
    const tx = f.tx || (f.tx = f.rows.map(r => polQNorm(r.join(' '))));
    const rows = f.rows.filter((r, i) => polKyIn(f, r, reg) && (!q || tx[i].includes(q)));
    const kyDoc = 'https://www.data.go.kr/data/' + String(f.pk).replace(/\D/g, '') + '/fileData.do';
    const head = `<div class="pol-sec-h"><b>${esc(f.name)}</b><span class="muted">원본 ${polNum(f.rows.length)}행</span><a class="btn sm ghost" href="${esc(kyDoc)}" target="_blank" rel="noopener noreferrer">원본 열기${ic('ext')}</a><span class="pol-fa">${polPin('상담·활동 통계', POL_KY_ORG, f.name, '', kyDoc, '공공데이터포털 파일데이터')}</span></div>`;
    const seg = f.region ? `<div class="seg" role="group" aria-label="지역">${POL_KY_REG.map(([id, nm]) => `<button class="${polKy.reg === id ? 'on' : ''}" aria-pressed="${polKy.reg === id}" data-act="polKyciRg" data-v="${id}">${esc(nm)}</button>`).join('')}</div>` : '';
    const sgNote = f.region && reg === 'bucheon' && f.region.sg === undefined ? '이 자료는 시·군 구분이 없어 경기도 전체를 보입니다. ' : '';
    const note = `<p class="muted pol-note">${esc(sgNote + (f.note || ''))}${polNum(rows.length)}건${rows.length !== f.rows.length ? ` (전체 ${polNum(f.rows.length)}건)` : ''}</p>`;
    if (!rows.length) return head + seg + (q ? polNoMatch() : `<div class="empty pol-empty"><b>${esc((POL_KY_REG.find(x => x[0] === reg) || [0, ''])[1])}에는 자료가 없습니다</b>경기도나 전국으로 바꿔 보세요.</div>`);
    const shown = rows.slice(0, rows.length <= 80 ? 80 : p.more);
    const more = rows.length > shown.length ? `<div class="acts"><button class="btn sm ghost" data-act="polMore">더 보기 (${polNum(rows.length - shown.length)}건 남음)</button></div>` : '';
    const lk = f.link;
    const tr = r => `<tr>${r.map((v, i) => { const kyUrl = lk && i === lk.t ? R.policySafeUrl(r[lk.u]) : ''; return lk && i === lk.u ? '' : `<td${/^-?[\d,.]+$/.test(v) ? ' class="n"' : ''}>${kyUrl ? `<a href="${esc(kyUrl)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>` : esc(v)}</td>`; }).join('')}</tr>`;
    return `${head}${seg}${note}<div class="pol-tbl-w"><table class="pol-tbl pol-ky" aria-label="${esc(f.name)}"><thead><tr>${f.cols.map((nm, i) => (lk && i === lk.u ? '' : `<th scope="col">${esc(nm)}</th>`)).join('')}</tr></thead><tbody>${shown.map(tr).join('')}</tbody></table></div>${more}`;
  }
  HOME_ACTS.polKyciSec = (el, v) => { const p = policyState(); polKy.sec = String(v); polKy.ds = ''; p.more = 20; p.q = ''; renderMain(); };
  HOME_ACTS.polKyciDs = (el, v) => { const p = policyState(); if (!/^[\d-]+$/.test(String(v))) return; polKy.ds = v; p.more = 20; p.q = ''; renderMain(); };
  HOME_ACTS.polKyciRg = (el, v) => { const p = policyState(); if (!POL_KY_REG.some(x => x[0] === v)) return; polKy.reg = v; p.more = 20; renderMain(); };
  HOME_ACTS.polKyciRetry = (el, v) => { if (!polKy.c[v]) return; delete polKy.c[v]; polListPaint(); };
