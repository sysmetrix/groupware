// GW 비서 · 홈의 현위치 날씨와 관련 뉴스 (v1.107, 2026-12-10 사용자 요청 '관련 뉴스, 현위치 날씨를 볼 수 있는 API 연결').
// 날씨: Open-Meteo 예보·공기질(키 없음)을 브라우저에서 바로 받는다. 현재 위치는 사용자가 허락했을 때만 쓰고, 좌표는 소수 둘째 자리로 줄여 이 PC에만 저장한다.
//   지역 이름만 BigDataCloud 역지오코딩으로 찾는다(좌표만 보냄). 허락하지 않으면 재단이 있는 부천시를 본다.
// 뉴스: 정책 동향 주제(청소년·청년 …)의 Google 뉴스 검색을 rss2json 으로 받는다(검색어만 보냄, 그룹웨어 자료 없음). 한 시간 동안 다시 받지 않는다.
// 계산(날씨 부호·조언·미세먼지 등급·뉴스 거르기)은 R.outlookXxx(outlook-model.mjs)에 있고 여기서는 받기·그리기만 한다.
// 받은 글자(기사 제목·언론사)는 신뢰하지 않고 esc() 한다. 확인하지 못한 값은 0이 아니라 '받지 못함'으로 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const OL_SCOPES = [['nation', '정책 뉴스'], ['local', '부천 소식'], ['gov', '정부 발표']];
  const OL_WX_TTL = 20 * 60_000, OL_NEWS_TTL = 60 * 60_000, OL_NEWS_KEEP = 12;
  function outlookState() {
    if (!S.outlook) {
      const c = store.get('outlookCache', {}) || {};
      S.outlook = {newsOpen: true, wx: c.wx || null, wxBusy: false, wxErr: '', wxTab: 'days', loc: R.outlookLocClean(store.get('outlookLoc', null)) || {...R.OUTLOOK_DEFAULT_LOC}, locBusy: false, locNote: '', news: c.news || {}, newsBusy: false, newsErr: '', scope: OL_SCOPES.some(x => x[0] === c.scope) ? c.scope : 'nation', kicked: 0}; // v1.212: 마지막으로 고른 뉴스 범위를 이 PC에서 이어 쓴다 // v1.188: 관련 뉴스는 기본 10건(newsOpen: true)
    }
    return S.outlook;
  }
  // v1.179 설정 > 외부 연결의 '공개 자료' 탭이 쓰는 값: 날씨·뉴스의 마지막 결과
  function outlookStatusInput() { const o = outlookState(); return {wx: o.wx ? {at: o.wx.at} : null, wxErr: o.wxErr || '', news: o.news || {}, newsErr: o.newsErr || ''}; }
  const olSave = () => { const o = outlookState(), keys = Object.keys(o.news).sort((a, b) => (o.news[b].at || 0) - (o.news[a].at || 0)).slice(0, OL_NEWS_KEEP); const news = {}; keys.forEach(k => { news[k] = o.news[k]; }); o.news = news; store.set('outlookCache', {wx: o.wx, news, scope: o.scope}); };
  const olRepaint = () => { if (S.view === 'home' && typeof homeInfoRefresh === 'function') homeInfoRefresh(); };
  // 원문 글자로 받는다(RSS XML 용). 실패는 {error} 로 돌려준다(던지지 않음).
  async function olGetText(url, ms = 12000) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ac ? setTimeout(() => ac.abort(), ms) : 0;
    try {
      const r = await fetch(url, {signal: ac ? ac.signal : undefined, credentials: 'omit'});
      if (!r.ok) return {error: `응답 ${r.status}`};
      return {text: await r.text()};
    } catch (e) { return {error: e && e.name === 'AbortError' ? '응답이 늦어 멈췄습니다.' : '연결하지 못했습니다.'}; }
    finally { if (t) clearTimeout(t); }
  }
  async function olGet(url, ms = 12000) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ac ? setTimeout(() => ac.abort(), ms) : 0;
    try {
      const r = await fetch(url, {signal: ac ? ac.signal : undefined, credentials: 'omit'});
      if (!r.ok) return {error: `응답 ${r.status}`};
      return {body: await r.json().catch(() => null)};
    } catch (e) { return {error: e && e.name === 'AbortError' ? '응답이 늦어 멈췄습니다.' : '연결하지 못했습니다.'}; }
    finally { if (t) clearTimeout(t); }
  }

  // ---------- 날씨: 받기 ----------
  const olWxKey = l => l.lat + ',' + l.lon;
  async function weatherLoad(force = false) {
    const o = outlookState(), loc = o.loc;
    if (o.wxBusy) return;
    if (window.BWYFGW_DEMO) { o.wx = {key: olWxKey(loc), at: Date.now(), data: olDemoWeather()}; olRepaint(); return; }
    if (!force && o.wx && o.wx.key === olWxKey(loc) && Date.now() - o.wx.at < OL_WX_TTL) return;
    o.wxBusy = true; o.wxErr = ''; olRepaint();
    try {
      const q = `latitude=${loc.lat}&longitude=${loc.lon}&timezone=auto`;
      const [f, a] = await Promise.all([
        olGet(`https://api.open-meteo.com/v1/forecast?${q}&forecast_days=3&wind_speed_unit=ms&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,precipitation,is_day&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset`),
        olGet(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm10,pm2_5`),
      ]);
      if (olWxKey(o.loc) !== olWxKey(loc)) return; // 받는 사이 위치가 바뀌었으면 버리고 새 위치로 다시 받는다
      const data = f.error ? null : R.outlookWeatherParse(f.body, a.error ? null : a.body);
      if (data) { o.wx = {key: olWxKey(loc), at: Date.now(), data}; olSave(); } else o.wxErr = f.error || '날씨 자료를 조회하지 못했습니다.';
    } catch (e) { o.wxErr = '날씨 자료를 조회하지 못했습니다.'; logError('outlook.wx', e.message); }
    finally { o.wxBusy = false; if (olWxKey(o.loc) !== olWxKey(loc)) weatherLoad(true); else olRepaint(); }
  }
  // 현재 위치 찾기. auto 이면 조용히(실패해도 안내만), 아니면 눌러서 한 것이라 실패 이유를 알린다.
  async function weatherLocate(auto = false) {
    const o = outlookState();
    if (o.locBusy) return;
    if (window.BWYFGW_DEMO) { o.loc = {lat: 37.5, lon: 126.77, name: '부천시 예시동', src: 'gps'}; o.wx = null; weatherLoad(true); return; }
    if (!navigator.geolocation) { o.locNote = '이 브라우저는 위치를 지원하지 않습니다.'; olRepaint(); return; }
    o.locBusy = true; o.locNote = ''; olRepaint();
    const stamp = store.get('outlookLocAsked', 0); store.set('outlookLocAsked', Date.now());
    try {
      const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, {timeout: 12000, maximumAge: 10 * 60_000, enableHighAccuracy: false}));
      const raw = R.outlookLocClean({lat: pos.coords.latitude, lon: pos.coords.longitude, src: 'gps'});
      const g = await olGet(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${raw.lat}&longitude=${raw.lon}&localityLanguage=ko`, 8000);
      o.loc = {...raw, name: (!g.error && R.outlookPlaceName(g.body)) || '현재 위치'};
      store.set('outlookLoc', {...o.loc, at: Date.now()});
      o.wx = null;
    } catch (e) {
      const denied = e && e.code === 1;
      if (denied) { o.loc = {...R.OUTLOOK_DEFAULT_LOC}; store.set('outlookLoc', null); if (o.wx && o.wx.key !== olWxKey(o.loc)) { o.wx = null; olSave(); } }
      const place = (o.loc && o.loc.name) || R.OUTLOOK_DEFAULT_LOC.name;
      o.locNote = denied ? `위치 사용이 허용되지 않아 ${place} 날씨를 보여 드립니다. 주소창 왼쪽 자물쇠에서 허용할 수 있습니다.` : auto && !stamp ? '' : `현재 위치를 확인하지 못해 ${place} 날씨를 보여 드립니다.`;
    } finally { o.locBusy = false; }
    weatherLoad(true);
  }
  // 홈에 들어왔을 때: 허락돼 있으면 조용히 현재 위치를 갱신하고, 한 번도 묻지 않았으면 한 번만 묻는다.
  async function weatherKick() {
    const o = outlookState();
    if (window.BWYFGW_DEMO) { weatherLoad(); return; }
    const saved = store.get('outlookLoc', null), asked = store.get('outlookLocAsked', 0);
    let perm = '';
    try { if (navigator.permissions && navigator.permissions.query) perm = (await navigator.permissions.query({name: 'geolocation'})).state; } catch { perm = ''; }
    const stale = !saved || Date.now() - (saved.at || 0) > 30 * 60_000;
    if (perm === 'granted' && stale) { await weatherLocate(true); return; }
    if (perm !== 'denied' && !asked && !saved) { await weatherLocate(true); return; }
    if (perm === 'denied' && o.loc.src === 'gps') { o.loc = {...R.OUTLOOK_DEFAULT_LOC}; store.set('outlookLoc', null); if (o.wx && o.wx.key !== olWxKey(o.loc)) { o.wx = null; olSave(); } }
    weatherLoad();
  }

  // ---------- 날씨: 그리기 ----------
  // 날씨 그림: 24칸 안에 직접 그린다(구름·해·달·비·눈·번개·안개). 색은 --wx-* 변수(밝게·어둡게 모두).
  const OL_CLOUD = 'M7 19h10.2a4 4 0 0 0 .8-7.92A5.6 5.6 0 0 0 7.2 9.6 4.7 4.7 0 0 0 7 19z';
  const OL_RAYS = [[12, 2.5, 12, 4.5], [12, 19.5, 12, 21.5], [2.5, 12, 4.5, 12], [19.5, 12, 21.5, 12], [5.3, 5.3, 6.7, 6.7], [17.3, 17.3, 18.7, 18.7], [18.7, 5.3, 17.3, 6.7], [6.7, 17.3, 5.3, 18.7]];
  function olIcon(kind, cls = '') {
    const sun = (cx, cy, r, rays) => `<circle class="wx-sun" cx="${cx}" cy="${cy}" r="${r}"/>${rays ? `<g class="wx-ray">${OL_RAYS.map(([a, b, c, d]) => `<path d="M${a} ${b}L${c} ${d}"/>`).join('')}</g>` : ''}`;
    const cloud = (tf = '') => `<path class="wx-cloud" d="${OL_CLOUD}"${tf ? ` transform="${tf}"` : ''}/>`;
    const moon = '<path class="wx-moon" d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>';
    const body = {
      sun: sun(12, 12, 4.4, true), moon,
      partly: `<g transform="translate(-1.6 -1.6) scale(.8)">${sun(12, 12, 4.4, true)}</g>${cloud('translate(1.4 1.2)')}`,
      partlyNight: `<g transform="translate(-2 -2.4) scale(.74)">${moon}</g>${cloud('translate(1.4 1.2)')}`,
      cloud: cloud(),
      fog: `${cloud('translate(0 -2.4)')}<g class="wx-line"><path d="M5 20.2h14M7.5 22.4h9"/></g>`,
      rain: `${cloud('translate(0 -2.6)')}<g class="wx-rain"><path d="M8.4 18.6l-1 2.6M12.4 18.6l-1 2.6M16.4 18.6l-1 2.6"/></g>`,
      snow: `${cloud('translate(0 -2.6)')}<g class="wx-snow"><circle cx="8.2" cy="19.6" r="1"/><circle cx="12" cy="21" r="1"/><circle cx="15.8" cy="19.6" r="1"/></g>`,
      thunder: `${cloud('translate(0 -2.6)')}<path class="wx-bolt" d="M12.8 15.6l-3 4.4h2.7l-1 3 3.8-5h-2.7z"/>`,
    }[kind] || cloud();
    return `<svg class="wx-ic ${esc(cls)}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
  }
  const OL_LOCATE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3.4M12 17.8v3.4M2.8 12h3.4M17.8 12h3.4"/><circle cx="12" cy="12" r="7.4"/></svg>';
  const olDeg = v => (v === null || v === undefined ? '–' : Math.round(v) + '°');
  const olDow = d => '일월화수목금토'[new Date(d + 'T12:00:00Z').getUTCDay()];
  function wxChip(label, grade) { return `<span class="wx-chip wx-g${grade >= 0 ? grade : 'n'}"><i></i>${esc(label)}</span>`; }
  function weatherHomeHtml() {
    const o = outlookState(), loc = o.loc, w = o.wx && o.wx.key === olWxKey(loc) ? o.wx.data : null, gps = loc.src === 'gps';
    const tools = `<div class="hm-wx-tools"><button class="wx-btn" data-act="wxLocate" aria-label="현재 위치로 다시 찾기" title="현재 위치로 다시 찾기" ${o.locBusy ? 'disabled' : ''}>${OL_LOCATE}</button><button class="wx-btn" data-act="wxRefresh" aria-label="날씨 새로 받기" title="날씨 새로 받기" ${o.wxBusy ? 'disabled' : ''}>${ic('refresh')}</button></div>`;
    const head = `<div class="hm-card-h"><h3 class="hm-card-k">날씨</h3>${tools}</div>`;
    if (!w) {
      const body = o.wxErr ? `<div class="hm-empty">${esc(o.wxErr)} <button class="hm-link" data-act="wxRefresh">다시 받기</button></div>` : `<div class="wx-skel" aria-busy="true"><i></i><i></i><i></i></div>`;
      return `<section class="hm-card hm-wx" aria-label="날씨">${head}${body}${o.locNote ? `<p class="wx-note" role="status">${esc(o.locNote)}</p>` : ''}</section>`;
    }
    const n = w.now, wx = R.outlookWx(n.code, n.isDay), td = w.days[0] || {};
    const d0 = String(n.time || '').slice(0, 10), hm = String(n.time || '').slice(11, 16);
    const stamp = d0 && typeof today === 'function' && d0 !== today() ? `${Number(d0.slice(5, 7))}/${Number(d0.slice(8, 10))} ${hm}` : hm;
    const place = `<div class="wx-place"><b>${esc(loc.name)}</b><span class="wx-src ${gps ? 'gps' : ''}">${gps ? '현재 위치' : '기본 위치'}</span><span class="muted">${esc(stamp)} 기준${o.wxBusy ? ' · 갱신 중' : ''}</span></div>`;
    const hero = `<div class="wx-hero">${olIcon(wx.kind, 'big')}<div class="wx-temp">${esc(olDeg(n.temp))}</div><div class="wx-desc"><b>${esc(wx.label)}</b><span>체감 ${esc(olDeg(n.feels))} · 최고 ${esc(olDeg(td.max))} / 최저 ${esc(olDeg(td.min))}</span></div></div>`;
    const air = w.air ? `${w.air.pm10 !== null ? wxChip('미세먼지 ' + w.air.pm10Label, w.air.pm10) : ''}${w.air.pm25 !== null ? wxChip('초미세 ' + w.air.pm25Label, w.air.pm25) : ''}` : '';
    const facts = `<div class="wx-facts"><span>강수확률 <b>${esc(td.pop === null || td.pop === undefined ? '–' : td.pop + '%')}</b></span><span>습도 <b>${esc(n.hum === null ? '–' : n.hum + '%')}</b></span><span>바람 <b>${esc(n.wind === null ? '–' : n.wind + 'm/s')}</b></span>${td.sunrise ? `<span>일출 <b>${esc(td.sunrise)}</b> · 일몰 <b>${esc(td.sunset)}</b></span>` : ''}</div>`;
    const tip = R.outlookAdvice(w);
    const fcOpen = !!o.wxFcOpen; const tab = o.wxTab === 'hours' ? 'hours' : 'days'; // v1.111.1: 3일이 기본, 시간별은 오른쪽 탭
    const seg = `<div class="wx-seg" role="group" aria-label="예보 보기"><button class="${tab === 'days' ? 'on' : ''}" aria-pressed="${tab === 'days'}" data-act="wxTab" data-v="days">3일</button><button class="${tab === 'hours' ? 'on' : ''}" aria-pressed="${tab === 'hours'}" data-act="wxTab" data-v="hours">시간별</button></div>`;
    const hrs = w.hours.slice(0, 12);
    const hourly = `<div class="wx-scrub" tabindex="0" role="slider" aria-label="시간별 예보 보기" aria-valuemin="0" aria-valuemax="${hrs.length - 1}" aria-valuenow="0" aria-valuetext="지금"><ul class="wx-hours" aria-label="시간별 예보">${hrs.map((h, i) => { return `<li data-a="${i === 0 ? '지금' : h.hh + '시'} ${esc(R.outlookWx(h.code, h.day).label)}" data-b="강수확률 ${h.pop === null ? '확인 안 됨' : h.pop + '%'}"><span class="wx-h">${i === 0 ? '지금' : h.hh + '시'}</span>${olIcon(R.outlookWx(h.code, h.day).kind)}<b class="wx-t">${esc(olDeg(h.temp))}</b><span class="wx-bar" style="--p:${h.pop || 0}%" aria-hidden="true"><i></i></span><span class="wx-pop ${h.pop >= 50 ? 'hi' : ''}">${h.pop === null ? '–' : h.pop + '%'}</span></li>`; }).join('')}</ul></div>`;
    const daily = `<ul class="wx-days" aria-label="3일 예보">${w.days.map((d, i) => { const dw = R.outlookWx(d.code, true); return `<li><span class="wx-dn">${i === 0 ? '오늘' : i === 1 ? '내일' : esc(olDow(d.date) + '요일')}</span>${olIcon(dw.kind)}<span class="wx-dl">${esc(dw.label)}</span><span class="wx-pop ${d.pop >= 50 ? 'hi' : ''}">${d.pop === null ? '–' : d.pop + '%'}</span><b>${esc(olDeg(d.min))} <em>/</em> ${esc(olDeg(d.max))}</b></li>`; }).join('')}</ul>`;
    const errNote = o.wxErr && !o.wxBusy ? `<p class="wx-note" role="status">새로 받지 못했습니다${o.wxErr ? `(${esc(o.wxErr)})` : ''}</p>` : '';
    const note = errNote + (o.locNote ? `<p class="wx-note" role="status">${esc(o.locNote)}</p>` : !gps ? `<p class="wx-note">현재 위치를 허용하면 지금 계신 곳의 날씨를 보여 드립니다. <button class="hm-link" data-act="wxLocate">현재 위치로 보기</button></p>` : '');
    return `<section class="hm-card hm-wx" aria-label="날씨">${head}${place}${hero}${air ? `<div class="wx-air">${air}</div>` : ''}${tip ? `<p class="wx-tip">${esc(tip)}</p>` : ''}${facts}<button type="button" class="hm-link hm-btn wx-fc-t" data-act="wxFc" aria-expanded="${fcOpen}">${fcOpen ? '예보 접기' : '3일·시간별 예보 보기'}</button>${fcOpen ? `<div class="wx-sub">${seg}</div>${tab === 'hours' ? hourly : daily}` : ''}${note}<p class="wx-src-line muted">자료: Open-Meteo(예보·공기질)</p></section>`;
  }
  HOME_ACTS.wxLocate = () => { weatherLocate(false); };
  HOME_ACTS.wxRefresh = () => { weatherLoad(true); };
  HOME_ACTS.wxFc = () => { const o = outlookState(); o.wxFcOpen = !o.wxFcOpen; olRepaint(); };
  HOME_ACTS.wxTab = (el, v) => { if (!['hours', 'days'].includes(v)) return; outlookState().wxTab = v; olRepaint(); };

  // ---------- 뉴스 ----------
  // 어떤 주제·범위의 검색인지: 정책 동향의 지금 주제(없으면 청소년)를 따른다. scope 'local' 이면 지역 이름(부천)을 앞에 붙인다.
  function newsQueryNow() {
    const o = outlookState(), topic = typeof policyHomeTopic === 'function' ? policyHomeTopic() : R.OUTLOOK_DEFAULT_TOPIC;
    return {topic, query: R.outlookNewsQuery(topic.nq || topic.news || topic.words, o.scope === 'local' ? '부천' : ''), label: topic.label};
  }
  // v1.143 뉴스 받기: 같은 Google 뉴스 RSS 를 서로 다른 두 경로로 동시에 받아 먼저 온 쪽을 쓴다. 한 경로가 하루 한도(429)·접속 거부로 막혀도 다른 쪽이 받는다.
  //  allorigins: RSS 원문(XML, 느릴 수 있어 20초), rss2json: JSON(빠르지만 하루 한도가 있다). 기사가 0건이면 실패로 보고 다른 경로를 기다린다(모두 0건이면 '기사 없음').
  //  모두 안 되면 40초 뒤 자동으로 다시(최대 3번), 받아 둔 목록이 있으면 그것을 그대로 두고, 없으면 정책브리핑 공식 발표(공공데이터 키가 있을 때)로 대신한다.
  const OL_NEWS_SRC = [
    {id: 'ao', name: '경로 1(allorigins)', kind: 'xml', ms: 20000, url: q => R.outlookNewsUrlAo(q)},
    {id: 'r2j', name: '경로 2(rss2json)', kind: 'json', ms: 9000, url: q => R.outlookNewsUrl(q)},
  ];
  function olNewsAttempt(src, query) {
    return (async () => {
      const r = src.kind === 'xml' ? await olGetText(src.url(query), src.ms) : await olGet(src.url(query), src.ms);
      if (r.error) return {ok: false, id: src.id, name: src.name, why: r.error};
      const rows = src.kind === 'xml' ? R.outlookNewsParseRss(r.text) : R.outlookNewsParse(r.body);
      if (!rows) return {ok: false, id: src.id, name: src.name, why: src.kind === 'json' && r.body && r.body.message ? (/limit/i.test(String(r.body.message)) ? '하루 한도 초과' : '응답 형식 오류') : '응답 형식 오류'};
      return rows.length ? {ok: true, id: src.id, name: src.name, rows} : {ok: false, empty: true, id: src.id, name: src.name, why: '기사 없음'};
    })();
  }
  // v1.150 확장 직접 받기: 확장(GW 비서 도우미)이 Google 뉴스 RSS 를 직접 받아 준다. 무료 중계 사이트 두 곳이 모두 막혀 뉴스가 계속 안 받아지던 것(2026-12-12 실측: allorigins 응답 없음, rss2json 하루 한도)을 피한다.
  // 확장이 예전 판이면(data-bwyfgw-news 표시가 없으면) 쓰지 않고 중계 사이트로만 받는다.
  const olExtNewsOk = () => document.documentElement.getAttribute('data-bwyfgw-news') === '1';
  const OL_EXT_ERR = {'no-extension': '확장이 응답하지 않음', disconnected: '확장 연결이 끊김', timeout: '확장이 받는 데 시간이 소요됨', failed: '확장이 받지 못함', 'bad-query': '검색어 오류'};
  function olExtText(query, ms = 18000) {
    return new Promise(resolve => {
      const id = 'nw' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      let timer, finished = false, tentative = null;
      const done = r => { if (finished) return; finished = true; clearTimeout(timer); window.removeEventListener('message', on); resolve(r); };
      const on = ev => {
        const m = ev.data;
        if (ev.source !== window || !m || m.bwyfgw !== 'news-reply' || m.id !== id || m.type !== 'result') return;
        if (m.error === 'no-extension' && !tentative) { tentative = m; setTimeout(() => done(tentative), 600); return; } // 끊긴 옛 다리의 답은 잠시 미룬다
        done(m);
      };
      window.addEventListener('message', on);
      timer = setTimeout(() => done({ok: false, error: 'timeout'}), ms);
      window.postMessage({bwyfgw: 'news-read', id, query}, location.origin);
    });
  }
  async function olNewsExt(query) {
    const name = '경로 0(확장 직접)';
    const r = await olExtText(query);
    if (!r.ok) return {ok: false, id: 'ext', name, why: /^http-(\d+)$/.test(r.error || '') ? '응답 ' + r.error.slice(5) : (OL_EXT_ERR[r.error] || '확장이 받지 못함')};
    const rows = R.outlookNewsParseRss(r.text);
    if (!rows) return {ok: false, id: 'ext', name, why: '응답 형식 오류'};
    return rows.length ? {ok: true, id: 'ext', name, rows} : {ok: false, empty: true, id: 'ext', name, why: '기사 없음'};
  }
  async function olNewsRace(query) {
    let extFail = null;
    if (olExtNewsOk()) { const x = await olNewsExt(query); if (x.ok) return x; if (x.empty) return {ok: false, fails: [x]}; extFail = x; }
    const res = await olNewsRaceProxy(query);
    return res.ok || !extFail ? res : {ok: false, fails: [extFail, ...res.fails]};
  }
  function olNewsRaceProxy(query) {
    const ps = OL_NEWS_SRC.map(s => olNewsAttempt(s, query));
    return new Promise(res => { const fails = []; ps.forEach(p => p.then(x => { if (x.ok) res(x); else { fails.push(x); if (fails.length === ps.length) res({ok: false, fails}); } })); });
  }
  async function newsLoad(force = false) {
    const o = outlookState(), q = newsQueryNow();
    if (o.scope === 'gov') { olRepaint(); if (typeof policyGovRefresh === 'function') await policyGovRefresh(force); return; } // v1.212: 정부 발표도 새로 받는다(부처 보도자료·정책뉴스, 1시간 안에 받은 것은 새로고침을 누를 때만)
    if (!q.query || o.newsBusy) return;
    if (window.BWYFGW_DEMO) { o.news[q.query] = {at: Date.now(), rows: olDemoNews(q.label), via: '둘러보기'}; olRepaint(); return; }
    const c = o.news[q.query];
    if (!force && c && Date.now() - c.at < OL_NEWS_TTL) return;
    o.newsBusy = true; o.newsErr = ''; olRepaint();
    try {
      let res = await olNewsRace(q.query);
      if (!res.ok && !res.fails.every(f => f.empty)) { await new Promise(r => setTimeout(r, 2500)); res = await olNewsRace(q.query); } // 한 번 더(일시 오류)
      if (res.ok) { o.news[q.query] = {at: Date.now(), rows: res.rows, via: res.name}; olSave(); o.newsRetryN = 0; }
      else if (res.fails.every(f => f.empty)) { o.news[q.query] = {at: Date.now(), rows: [], via: ''}; olSave(); }
      else {
        o.newsErr = '뉴스를 받는 ' + res.fails.length + '개 경로가 모두 응답하지 않았습니다(' + res.fails.map(f => f.name + ': ' + f.why).join(', ') + ').' + (olExtNewsOk() ? '' : ' 확장 프로그램을 최신으로 바꾸면(chrome://extensions 에서 GW 비서 새로고침) 확장이 직접 받아 훨씬 안정적입니다.');
        // 자동으로 다시 시도: 홈을 보고 있고 아직 3번 미만이면 40초 뒤(받아 둔 목록이 있어도 새 것을 얻으려고)
        if ((o.newsRetryN || 0) < 3) { o.newsRetryN = (o.newsRetryN || 0) + 1; clearTimeout(o.newsRetryT); o.newsRetryT = setTimeout(() => { if (S.view === 'home') newsLoad(true); }, 40_000); }
      }
    } catch (e) { o.newsErr = '뉴스를 읽지 못했습니다.'; logError('outlook.news', e.message); }
    finally {
      o.newsBusy = false; olRepaint();
      // 받는 동안 범위(정책 뉴스·부천 소식)나 주제를 바꿨으면 지금 보는 것을 이어서 받는다(예전에는 바쁘다고 건너뛴 뒤 다시 받지 않아 옛 목록이나 빈칸이 남았다).
      const nq = newsQueryNow(); if (nq.query && nq.query !== q.query) { o.newsErr = ''; newsLoad(false); }
    }
  }
  function outlookNewsHtml() {
    const o = outlookState(), q = newsQueryNow(), c = o.news[q.query], now = Date.now(), gi = typeof policyGovNews === 'function' ? policyGovNews(q.topic) : null, gov = gi && gi.rows, isGov = o.scope === 'gov', busy = isGov ? !!(gi && gi.busy) : o.newsBusy;
    const seg = `<div class="wx-seg" role="group" aria-label="뉴스 범위">${OL_SCOPES.map(([k, n]) => `<button class="${o.scope === k ? 'on' : ''}" aria-pressed="${o.scope === k}" data-act="newsScope" data-v="${k}">${n}</button>`).join('')}</div>`;
    const refresh = `<button type="button" class="hm-link" data-act="newsRefresh" ${busy ? 'disabled' : ''}>${busy ? '받는 중' : '새로고침'}</button>`;
    const head = `<div class="hm-card-h"><h3 class="hm-card-k">관련 뉴스 <span class="hm-sub">· ${esc(q.label)}</span></h3><span class="hmp-hl">${refresh}${seg}</span></div>`;
    // 묶인 기사도 열어 볼 수 있게 펼친다(v1.210.3). 줄마다 class가 달라야 다시 그려도 펼친 줄만 열려 있다(homeReplaceHtml).
    const also = (x, i) => (x.more > 0 && Array.isArray(x.also) && x.also.length ? `<details class="nw-also nw-also-${i}"><summary>비슷한 기사 ${Math.trunc(x.more)}건</summary><ul>${x.also.map(r => `<li><a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}<span class="nw-m">${esc(r.source || '언론사 미상')}${r.at ? ' · ' + esc(R.outlookAgo(r.at, now)) : ''}</span></a></li>`).join('')}</ul></details>` : '');
    const when = r => (r.day ? R.outlookDay(r.day, now) : r.at ? R.outlookAgo(r.at, now) : '');
    const list = (rows, max = 8) => { const shown = rows.slice(0, max); return `<ul class="nw-list">${shown.map((r, i) => `<li><a class="nw-row" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer"><span class="nw-t">${esc(r.title)}</span><span class="nw-m">${esc(r.source || '언론사 미상')}${when(r) ? ' · ' + esc(when(r)) : ''}${r.more > 0 && !(r.also && r.also.length) ? ` · 비슷한 기사 ${Math.trunc(r.more)}건 묶음` : ''}</span></a>${also(r, i)}</li>`).join('')}</ul>`; };
    let body = '', foot = '', note = '';
    if (isGov) {
      // v1.212 정부 발표: 부처 보도자료(확장)와 정책뉴스(공공데이터 키)를 합친 것. 정책 동향의 '정부 발표'와 같은 자료다.
      const again = busy ? '' : ' <button class="hm-link" data-act="newsRefresh">다시 받기</button>';
      if (gov && gov.length) {
        const rest = gov.length - 8;
        body = list(gov, o.govMore ? gov.length : 8) + (rest > 0 ? `<button type="button" class="hm-link hm-btn" data-act="newsGovMore" aria-expanded="${!!o.govMore}">${o.govMore ? '접기' : `${Math.trunc(rest)}건 더 보기`}</button>` : '');
      } else if (gov) body = `<div class="hm-empty">최근 30일 안에 '${esc(q.label)}' 관련 정부 발표가 없습니다.</div>`;
      else if (gi && gi.err && !busy) body = `<div class="hm-empty">정부 발표를 받지 못했습니다(${esc(gi.err)}).${again}</div>`;
      else if (gi && !gi.key && !gi.press) body = `<div class="hm-empty">공공데이터를 연결하거나 GW 비서 확장을 최신으로 바꾸면 정부 공식 발표(정책브리핑)를 볼 수 있습니다. <button class="hm-link" data-act="polConnOpen" data-v="dataGo">연결하기</button></div>`;
      else body = `<ul class="nw-list" aria-busy="true">${'<li class="nw-skel"><i></i><i></i></li>'.repeat(4)}</ul><p class="wx-note" role="status">정부 발표를 받는 중입니다.</p>`;
      if (gov && gi.err) note = `<p class="wx-note" role="status">일부를 새로 받지 못했습니다(${esc(gi.err)}).${again}</p>`;
      else if (gov && !gi.press) note = '<p class="wx-note">GW 비서 확장을 최신으로 바꾸면 부처 보도자료도 함께 보입니다.</p>';
      foot = `<span>${gov ? esc(polAtShort(gi.at)) + ' 기준 · ' : ''}정책브리핑 ${gi && gi.press ? '보도자료·' : ''}정책뉴스(최근 30일)${gov && gov.length ? ` ${Math.trunc(gi.total)}건${gi.capped ? ' 이상' : ''}` : ''}</span>${gov && gov.length ? '<button type="button" class="hm-link" data-act="hmPolOpen" data-v="gov">정책 동향에서 모두 보기</button>' : ''}`;
    } else {
      const rows = c ? c.rows : null;
      if (!rows) {
        if (o.newsErr) {
          const alt = o.scope === 'nation' && gov && gov.length ? gov : null;
          body = alt ? `<p class="wx-note" role="status">언론 뉴스를 지금 받지 못해 정부 공식 발표(정책브리핑)를 대신 보여 드립니다.</p>${list(alt)}` : `<div class="hm-empty">${esc(o.newsErr)}${o.newsBusy ? '' : ` ${(o.newsRetryN || 0) < 3 ? '40초 뒤 자동으로 다시 받습니다. ' : ''}<button class="hm-link" data-act="newsRefresh">지금 다시 받기</button> <button class="hm-link" data-act="newsScope" data-v="gov">정부 발표 보기</button>`}</div>`;
        } else body = `<ul class="nw-list" aria-busy="true">${'<li class="nw-skel"><i></i><i></i></li>'.repeat(4)}</ul><p class="wx-note" role="status">${o.newsBusy ? '뉴스를 두 경로로 동시에 받는 중입니다(처음에는 10초쯤 걸릴 수 있습니다).' : '뉴스를 준비하는 중입니다.'}</p>`;
      } else if (!rows.length) body = `<div class="hm-empty">최근 2주 안에 '${esc(q.label)}' 관련 기사가 없습니다.</div>`;
      else body = list(rows);
      if (rows && o.newsErr) note = `<p class="wx-note" role="status">새로 받지 못해 ${esc(polAtShort(c.at))} 자료를 보여 드립니다. ${esc(o.newsErr)}</p>`;
      const onAlt = !rows && o.newsErr && o.scope === 'nation' && gov && gov.length;
      foot = onAlt ? `<span>정책브리핑 정책뉴스(공식 발표)로 대신 보이는 중${o.newsBusy ? ' · 언론 뉴스 받는 중' : ''}</span>` : `<span>${c ? esc(polAtShort(c.at)) + ' 기준 · ' : ''}Google 뉴스 검색(최근 2주)${o.newsBusy ? ' · 받는 중' : ''}</span>`;
    }
    return `<section class="hm-card hm-news" aria-label="관련 뉴스">${head}${body}${note}<div class="nw-foot muted">${foot}</div></section>`;
  }
  const polAtShort = at => { const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  HOME_ACTS.newsScope = (el, v) => { if (!['nation', 'local', 'gov'].includes(v)) return; const o = outlookState(); if (o.scope !== v) { o.newsErr = ''; o.govMore = false; } o.scope = v; olSave(); olRepaint(); newsLoad(false); }; // 오류 문구는 그 범위의 것이라 다른 범위로 끌고 가지 않는다
  HOME_ACTS.newsGovMore = () => { const o = outlookState(); o.govMore = !o.govMore; olRepaint(); };
  HOME_ACTS.newsRefresh = () => { outlookState().newsRetryN = 0; newsLoad(true); };

  // 홈이 그려진 뒤 한 번(또는 주제를 바꿀 때) 부른다. 이미 받아 둔 자료는 다시 받지 않는다.
  function outlookKick() { weatherKick(); newsLoad(false); }
  const outlookNewsKick = () => { newsLoad(false); };

  // ---------- 둘러보기(데모): 지어낸 자료만, 바깥에 호출하지 않는다 ----------
  function olDemoWeather() {
    const base = new Date(Date.now() + 9 * 3600_000), ymd = d => d.toISOString().slice(0, 10), hh = k => String((base.getUTCHours() + k) % 24).padStart(2, '0');
    const time = [], t2 = [], pop = [], code = [], isd = [];
    for (let k = 0; k < 72; k++) { const d = new Date(base.getTime() + k * 3600_000); time.push(ymd(d) + 'T' + String(d.getUTCHours()).padStart(2, '0') + ':00'); t2.push(Math.round((4 + 5 * Math.sin((d.getUTCHours() - 9) / 24 * 2 * Math.PI)) * 10) / 10); pop.push(k > 5 && k < 11 ? 70 : 10); code.push(k > 5 && k < 11 ? 61 : k % 7 === 0 ? 2 : 3); isd.push(d.getUTCHours() >= 7 && d.getUTCHours() < 18 ? 1 : 0); }
    const days = [0, 1, 2].map(k => ymd(new Date(base.getTime() + k * 86400_000)));
    return R.outlookWeatherParse({current: {time: time[0].slice(0, 13) + ':30', temperature_2m: t2[0], apparent_temperature: t2[0] - 2.6, weather_code: code[0], wind_speed_10m: 3.1, relative_humidity_2m: 64, precipitation: 0, is_day: isd[0]}, hourly: {time, temperature_2m: t2, precipitation_probability: pop, weather_code: code, is_day: isd}, daily: {time: days, weather_code: [61, 3, 2], temperature_2m_max: [8.1, 6.4, 7.7], temperature_2m_min: [1.2, -1.1, 0.3], precipitation_probability_max: [70, 20, 10], sunrise: days.map(d => d + 'T07:36'), sunset: days.map(d => d + 'T17:14')}}, {current: {pm10: 42, pm2_5: 18}});
  }
  function olDemoNews(label) {
    const now = Date.now();
    return [['지자체, ' + label + ' 지원 사업 확대 예시', '예시일보', 2], [label + ' 관련 법안 국회 상임위 논의 예시', '예시뉴스', 9], [label + ' 정책 현장 간담회 열려 예시', '예시신문', 26], ['교육청·지자체 협력 ' + label + ' 지원체계 예시', '예시방송', 50], [label + ' 실태조사 결과 발표 예시', '예시타임스', 74], [label + ' 통계 한눈에 보기 예시', '예시경제', 100]].map(([title, source, h], i) => ({title, source, at: now - h * 3600_000, link: 'https://sysmetrix.github.io/groupware/', ...(i === 1 ? {more: 2, also: ['예시통신', '예시저널'].map((s, j) => ({title: label + ' 관련 법안 상임위 논의 이어져 예시 ' + (j + 1), source: s, at: now - (10 + j) * 3600_000, link: 'https://sysmetrix.github.io/groupware/'}))} : {})}));
  }

