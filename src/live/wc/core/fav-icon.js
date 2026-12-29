// GW 비서 · 즐겨찾기 사이트 아이콘 (v1.280, 2026-12-30 사용자 요청)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
// 찾는 순서: ① 기본 즐겨찾기는 여기 넣어 둔 그 사이트의 아이콘 ② 확장이 읽어 준, 이 브라우저가 이미 가진 아이콘(ext/background.js favIcons)
// ③ 그 사이트의 /favicon.ico ④ 방금 추가·수정한 처음 보는 사이트는 확장이 뒤에서 잠깐 열어 받는다(favIcoVisit) ⑤ 아이콘이 없는 사이트는 이름 첫 글자. 아이콘을 모아 주는 다른 회사 서버에는 묻지 않는다.
// 결과는 favIco = {주소: {t: 확인한 때, d: PNG 자료, w: 1이면 흰색 계열이라 어두운 바탕에 그림, x: 1이면 /favicon.ico 를 씀}}에 두어 다음에는 바로 보인다.
  const FAV_ART = {
    'youth-survey-tool.vercel.app': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="s-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DCEAF8"/><stop offset="1" stop-color="#A9C6E3"/></linearGradient><linearGradient id="s-left" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#94B6D6"/><stop offset="1" stop-color="#48698D"/></linearGradient><linearGradient id="s-right" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B5A7A"/><stop offset="1" stop-color="#22394F"/></linearGradient><linearGradient id="s-atop" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#B6F0FF"/><stop offset="1" stop-color="#3E9BEA"/></linearGradient></defs><g transform="translate(1 27.32) scale(0.07)"><g><polygon points="236.13,-118.7 329.15,-72.19 329.15,-274.19 236.13,-320.7" fill="url(#s-left)" stroke="url(#s-left)" stroke-width="12" stroke-linejoin="round"/><polygon points="329.15,-72.19 422.17,-118.7 422.17,-320.7 329.15,-274.19" fill="url(#s-right)" stroke="url(#s-right)" stroke-width="12" stroke-linejoin="round"/><polygon points="236.13,-320.7 329.15,-274.19 422.17,-320.7 329.15,-367.21" fill="url(#s-atop)" stroke="url(#s-atop)" stroke-width="12" stroke-linejoin="round"/></g><g><polygon points="123.43,-62.35 216.45,-15.84 216.45,-151.84 123.43,-198.35" fill="url(#s-left)" stroke="url(#s-left)" stroke-width="12" stroke-linejoin="round"/><polygon points="216.45,-15.84 309.47,-62.35 309.47,-198.35 216.45,-151.84" fill="url(#s-right)" stroke="url(#s-right)" stroke-width="12" stroke-linejoin="round"/><polygon points="123.43,-198.35 216.45,-151.84 309.47,-198.35 216.45,-244.86" fill="url(#s-top)" stroke="url(#s-top)" stroke-width="12" stroke-linejoin="round"/></g><g><polygon points="10.73,-6 103.75,40.51 103.75,-31.49 10.73,-78" fill="url(#s-left)" stroke="url(#s-left)" stroke-width="12" stroke-linejoin="round"/><polygon points="103.75,40.51 196.77,-6 196.77,-78 103.75,-31.49" fill="url(#s-right)" stroke="url(#s-right)" stroke-width="12" stroke-linejoin="round"/><polygon points="10.73,-78 103.75,-31.49 196.77,-78 103.75,-124.51" fill="url(#s-top)" stroke="url(#s-top)" stroke-width="12" stroke-linejoin="round"/></g></g></svg>',
    'to-hwpx.vercel.app': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7faf8"/><stop offset="1" stop-color="#dcebe6"/></linearGradient><linearGradient id="back" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a7d2c8"/><stop offset="1" stop-color="#5c9b8f"/></linearGradient><linearGradient id="front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b7b70"/><stop offset="1" stop-color="#0f514b"/></linearGradient><linearGradient id="fold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6c5a9"/><stop offset="1" stop-color="#d36b32"/></linearGradient></defs><rect x="20" y="20" width="472" height="472" rx="112" fill="url(#bg)"/><path d="M88 148h190l64 64v222H88z" fill="url(#back)"/><path d="M120 116h198l64 64v238H120z" fill="#69a99d"/><path d="M154 82h202l68 68v278H154z" fill="url(#front)"/><path d="M356 82v76h76" fill="url(#fold)"/><path d="M206 238h98v-42l82 60-82 60v-42h-98z" fill="#fff"/></svg>',
  };
  function favIcoMap() { const g = favIcoMap; if (g.key !== currentKey) { g.key = currentKey; const v = store.get('favIco', {}); g.map = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; g.asked = 0; } return g.map; }
  const favIcoArt = f => Object.hasOwn(FAV_ART, R.favHost(f.url)) || R.favHost(f.url) === 'bwyf-kpi.vercel.app';
  // 그릴 그림의 주소. 없거나 '표시 글자'를 정했으면 빈 값(글자로 그린다).
  function favIcoSrc(f) {
    if (f.mark) return '';
    const h = R.favHost(f.url), art = Object.hasOwn(FAV_ART, h) ? FAV_ART[h] : '';
    if (h === 'bwyf-kpi.vercel.app') return BRAND_ICON; // KPI 웹의 아이콘은 재단 로고다
    if (art) return 'data:image/svg+xml,' + encodeURIComponent(art);
    const map = favIcoMap(), e = Object.hasOwn(map, f.url) ? map[f.url] : null;
    return !e ? '' : R.favIconOk(e.d) ? e.d : e.x ? R.favIconSite(f.url) : '';
  }
  function favGlyph(f) {
    const src = favIcoSrc(f), map = favIcoMap(), pale = src && Object.hasOwn(map, f.url) && map[f.url].d === src && map[f.url].w === 1;
    return `<span class="fav-g${src ? ' pic' : ''}${pale ? ' pale' : ''}" data-fav-g="${esc(f.id)}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" draggable="false" decoding="async" referrerpolicy="no-referrer">` : esc(R.favMark(f))}</span>`;
  }
  // 이미 그린 자리의 아이콘만 바꾼다(목록을 다시 그리지 않아 초점과 적던 칸이 남는다).
  function favIcoPaint() {
    for (const f of favList()) for (const el of root.querySelectorAll('[data-fav-g]')) if (el.dataset.favG === f.id) { const box = document.createElement('div'); box.innerHTML = favGlyph(f); if (el.outerHTML !== box.innerHTML) el.replaceWith(box.firstElementChild); }
  }
  // 확장에 묻는다. 확장이 없거나 옛 판이면 바로 빈 답. 답이 늦으면 기다리지 않는다.
  function favIcoAsk(urls, visit = false) {
    if (document.documentElement.getAttribute('data-bwyfgw-favicon') !== '1') return Promise.resolve({});
    return new Promise(done => {
      const id = 'ico' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      const end = v => { clearTimeout(late); window.removeEventListener('message', got); done(v); };
      const got = ev => { if (ev.source === window && ev.origin === location.origin && ev.data && ev.data.bwyfgw === 'fav-icons-reply' && ev.data.id === id) end(ev.data.ok && ev.data.icons && typeof ev.data.icons === 'object' ? ev.data.icons : {}); };
      const late = setTimeout(() => end({}), visit ? 90000 : 5000); // 열어 보기는 앞선 것이 끝나기를 기다린다
      window.addEventListener('message', got);
      window.postMessage({bwyfgw: 'fav-icons', id, urls, ...(visit ? {visit: true} : {})}, location.origin);
    });
  }
  // 흰색 아이콘(어두운 화면용으로 주는 사이트가 있다)은 흰 바탕에서 빈칸처럼 보이므로 가려낸다.
  async function favIcoTone(d) {
    try {
      const img = new Image(); img.src = d; await img.decode();
      const c = document.createElement('canvas'), n = 24; c.width = c.height = n;
      const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(img, 0, 0, n, n);
      return R.favIconPale(g.getImageData(0, 0, n, n).data) ? 1 : 0;
    } catch { return 0; }
  }
  function favIcoProbe(src) {
    return new Promise(done => {
      if (!src) { done(false); return; }
      const img = new Image(), late = setTimeout(() => done(false), 8000), end = ok => { clearTimeout(late); done(ok); };
      img.referrerPolicy = 'no-referrer'; img.onload = () => end(img.naturalWidth > 1); img.onerror = () => end(false); img.src = src;
    });
  }
  // 즐겨찾기 목록이나 관리 창을 열 때, 추가·수정했을 때 부른다. 있는 아이콘은 7일, 못 찾은 것은 열 때마다(사이트에는 하루 한 번만) 다시 본다.
  async function favIcoLoad() {
    const map = favIcoMap(), owner = currentKey, now = Date.now(), list = favList(), day = 864e5;
    const due = list.filter(f => !f.mark && !favIcoArt(f)).filter(f => { const e = map[f.url]; return !e || !e.d || e.w === undefined || now - e.t > 7 * day; });
    if (!due.length || now - favIcoMap.asked < 1000 && favIcoMap.last === due.map(f => f.url).join()) return;
    favIcoMap.asked = now; favIcoMap.last = due.map(f => f.url).join();
    const icons = await favIcoAsk(due.map(f => f.url));
    await Promise.all(due.map(async f => {
      const old = map[f.url], d = Object.hasOwn(icons, f.url) ? icons[f.url] : '';
      if (R.favIconOk(d)) { map[f.url] = {t: now, d, w: await favIcoTone(d)}; return; }
      if (old && old.d) { old.t = now; old.w ??= await favIcoTone(old.d); return; } // 방문 기록을 지웠어도 전에 받은 아이콘은 쓴다
      if (old && now - old.t < day) return;
      const x = await favIcoProbe(R.favIconSite(f.url));
      if (!(map[f.url] && map[f.url].d)) map[f.url] = {t: now, ...(x ? {x: 1} : {})}; // 그 사이 확장이 받아 온 아이콘을 지우지 않는다
    }));
    if (owner !== currentKey) return;
    const keep = new Set(favList().map(f => f.url));
    for (const k of Object.keys(map)) if (!keep.has(k)) delete map[k];
    store.set('favIco', map); favIcoPaint();
  }
  // 방금 추가하거나 주소를 고친 것: 이 브라우저가 모르는 사이트면 확장이 뒤쪽 탭으로 잠깐 열어 아이콘을 받아 온다.
  async function favIcoVisit(f) {
    const map = favIcoMap(), owner = currentKey;
    if (f.mark || favIcoArt(f) || (map[f.url] && map[f.url].d)) return;
    const icons = await favIcoAsk([f.url], true), d = Object.hasOwn(icons, f.url) ? icons[f.url] : '';
    if (!R.favIconOk(d)) return;
    const w = await favIcoTone(d);
    if (owner !== currentKey || !favList().some(x => x.url === f.url)) return;
    map[f.url] = {t: Date.now(), d, w};
    store.set('favIco', map); favIcoPaint();
  }
  // 전에 되던 사이트 아이콘이 지금 안 열리면 빈칸 대신 글자로 그린다.
  if (typeof root === 'object' && root && root.addEventListener) root.addEventListener('error', e => {
    const g = e.target && e.target.closest ? e.target.closest('.fav-g') : null, f = g && favList().find(x => x.id === g.dataset.favG);
    if (f) { g.classList.remove('pic', 'pale'); g.textContent = R.favMark(f); }
  }, true);
