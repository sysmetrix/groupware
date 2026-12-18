// 지방출자·출연기관 재무관리목표·인원현황 (행정안전부 한국지역정보개발원).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const POL_PM = [['재무관리목표', 'https://apis.data.go.kr/B551982/openApiIptFincMngGoal', 'https://www.data.go.kr/data/15162416/openapi.do'], ['인원현황', 'https://apis.data.go.kr/B551982/openApiIptMemberStatus', 'https://www.data.go.kr/data/15156857/openapi.do']];
  const polPmParse = text => {
    const xml = new DOMParser().parseFromString(String(text || ''), 'application/xml');
    if (xml.querySelector('parsererror')) return {ok: false, msg: '자료 형식을 읽지 못했습니다.'};
    const code = xml.querySelector('resultCode')?.textContent?.trim();
    if (code && code !== '00' && code !== '0' && code !== '0000') return {ok: false, msg: xml.querySelector('resultMsg')?.textContent?.trim() || `자료 응답 오류(${code})`};
    const body = xml.querySelector('body');
    if (!body) return {ok: false, msg: xml.querySelector('resultMsg')?.textContent?.trim() || '자료 응답에 본문이 없습니다.'};
    const entries = [...body.querySelectorAll('item')];
    const rows = (entries.length ? entries : [...body.children].filter(x => x.children.length)).map(row => Object.fromEntries([...row.children].map(x => [x.tagName.toUpperCase(), x.textContent.trim()])));
    const total = Number(xml.querySelector('totalCount')?.textContent || rows.length);
    return {ok: true, total, rows: rows.map(r => ({name: r.ENT_NAME || r.ENT_NM || r.INST_NM || r.기관명 || '', year: r.AC_YEAR || r.ac_year || '', fields: r}))};
  };
  async function polPublicManagementLoad(key) {
    const year = String(new Date().getFullYear() - 1), results = await Promise.all(POL_PM.map(async ([name, api]) => {
      const rows = []; let total = 0;
      for (let pageNo = 1; pageNo <= 10 && (pageNo === 1 || rows.length < total); pageNo++) {
        const url = api + '?' + polQs({serviceKey: key, pageNo, numOfRows: 300, type: 'xml', ac_year: year});
        const res = await polFetch(url, 'text', 25000);
        if (res.error) return {ok: false, msg: res.error};
        const page = polPmParse(res.body);
        if (!page.ok) return page;
        total = page.total; rows.push(...page.rows);
        if (!page.rows.length) break;
      }
      return {ok: true, total, rows};
    }));
    const failed = results.findIndex(x => !x.ok);
    if (failed >= 0) return {ok: false, msg: `${POL_PM[failed][0]}: ${results[failed].msg} (공공데이터포털에서 해당 API 활용신청 여부를 확인해 주세요)`};
    return {ok: true, year, items: results.map((r, i) => ({name: POL_PM[i][0], total: r.total, rows: r.rows})), at: Date.now()};
  }
  function polPublicManagementView(c) {
    const cache = c.p.cache['public-management'], err = c.p.err['public-management'], key = polKeys().dataGo;
    const links = `<p class="muted pol-note">원자료: <a href="https://www.cleaneye.go.kr/user/iptItemGongsi.do" target="_blank" rel="noopener noreferrer">클린아이 지방출자·출연기관 공시</a> · <a href="https://www.alio.go.kr/guide/managementDisclosure.do" target="_blank" rel="noopener noreferrer">ALIO 공시항목 안내</a></p><p class="muted pol-note">재무관리목표는 당해연도 기준 자료이며 재무제표 확정 결산값과 다를 수 있습니다. 인원현황은 정원 지표로 실제 현원과 구분됩니다.</p>`;
    if (!key) return `<div class="empty pol-empty"><b>공공데이터포털 연결이 필요합니다</b>인증키를 연결하면 지방 출자·출연기관의 재무관리목표와 인원현황을 조회합니다.<div class="acts u-jc-center"><button class="btn sm primary" data-act="polConnOpen" data-v="dataGo">데이터 연결하기</button></div>${links}</div>`;
    if (err) return `<div class="empty pol-empty"><b>조회하지 못했습니다</b>${esc(err)}<div class="acts u-jc-center"><button class="btn sm" data-act="polRefresh">다시 조회</button></div>${links}</div>`;
    if (!cache && c.p.busy) return `<p class="muted pol-note" role="status">지방 출자·출연기관 자료를 조회하고 있습니다. 페이지 이동을 제한해 호출 수를 줄였습니다.</p>${links}`;
    if (!cache) return `<p class="muted pol-note" role="status">${c.p.busy ? '지방 출자·출연기관 자료를 조회하고 있습니다.' : '자료가 아직 없습니다. 새로 받기를 눌러 주세요.'}</p>${links}`;
    const cards = cache.items.map(item => `<section class="card2 pol-wide"><div class="ct"><span>${esc(item.name)}</span><span class="muted">${esc(cache.year)}년 · ${polNum(item.total)}건</span></div>${item.rows.length ? `<div class="pol-tbl-w"><table class="pol-tbl"><thead><tr>${Object.keys(item.rows[0].fields).filter(k => !/^기관명$|^AC_YEAR$|^ac_year$/.test(k)).map(k => `<th scope="col">${esc(k)}</th>`).join('')}</tr></thead><tbody>${item.rows.slice(0, 100).map(row => `<tr>${Object.entries(row.fields).filter(([k]) => !/^기관명$|^AC_YEAR$|^ac_year$/.test(k)).map(([, v]) => `<td>${esc(v || '–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${item.total > 100 ? `<p class="muted pol-note">화면에는 첫 100건만 표시합니다.</p>` : ''}` : '<p class="muted pol-note">해당 연도에 공개된 행이 없습니다.</p>'}</section>`).join('');
    return `<p class="muted pol-note">행정안전부 한국지역정보개발원 공개자료 · ${esc(cache.year)}년 기준 · 기관명·재무관리 목표와 인력 정원을 확인합니다.</p>${cards}${links}`;
  }
