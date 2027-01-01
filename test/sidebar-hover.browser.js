// 실 브라우저의 격리된 둘러보기 자료만 사용한다: node scripts/e2e.mjs --script test/sidebar-hover.browser.js
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 10000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await wait(50); } return null; };
  const steps = [], check = (name, ok, detail = '') => steps.push({journey: '호버 드로어', name, ok: !!ok, detail: ok ? '' : String(detail)});
  const root = await until(() => document.querySelector('#bwyfgw-workcenter')?.shadowRoot);
  if (!root) return {ok: false, steps: [{journey: '시작', name: '둘러보기 열림', ok: false, detail: 'shadowRoot 없음'}]};
  const $ = s => root.querySelector(s), wc = await until(() => $('#wc'));
  await until(() => $('#nav a[data-v="approval"]') && $('#main')?.innerText.length > 80);
  // 처음 자료를 읽어 메뉴를 다시 그리는 동안 오래된 단추를 잡지 않도록, 메뉴가 2초 동안 그대로일 때까지 기다린다.
  { let last = '', since = Date.now(); await until(() => { const h = $('#nav').innerHTML; if (h !== last) { last = h; since = Date.now(); } return Date.now() - since > 2000; }, 20000); }
  await until(() => $('#nav [data-act="navMini"][data-v="hide"]'));
  const hide = $('#nav [data-act="navMini"][data-v="hide"]');
  if (!hide) return {ok: false, steps: [{journey: '시작', name: '모드 단추', ok: false, detail: '단추 없음'}]};
  hide.click(); await wait(300);
  $('#navEdge').dispatchEvent(new PointerEvent('pointerenter', {pointerType: 'touch'})); await wait(160);
  check('터치 포인터는 호버 드로어를 열지 않음', !wc.classList.contains('nav-peek'));
  $('#navEdge').dispatchEvent(new PointerEvent('pointerenter', {pointerType: 'mouse'})); await wait(350);
  const nav = $('#nav');
  check('마우스 가장자리 진입 시 72px 드로어 열림', wc.classList.contains('nav-peek') && Math.abs(nav.getBoundingClientRect().width - 72) < .5, nav.getBoundingClientRect().width);
  const mode = $('#nav .nav-modes button[data-v="open"]'); mode.focus(); await wait(80);
  const pseudo = getComputedStyle(mode, '::after'), modes = $('#nav .nav-modes').getBoundingClientRect(), nr = nav.getBoundingClientRect();
  check('모드 설명이 초점에서 드로어 안에 표시됨', mode.matches(':focus-visible') && pseudo.content !== 'none' && modes.left >= nr.left && modes.right <= nr.right && parseFloat(pseudo.width) <= nav.clientWidth, `${pseudo.content}, width=${pseudo.width}, nav=${nav.clientWidth}`);
  // 자료가 도착해 메뉴를 다시 그려도 보기 방식 단추의 초점이 남아 메뉴가 닫히지 않는다.
  for (let i = 0; i < 2; i++) { $('#nav .nav-ap-toggle').click(); await wait(300); } // 펼침을 바꿨다 되돌리며 메뉴를 두 번 다시 그린다
  check('메뉴를 다시 그려도 보기 방식 단추의 초점과 드로어가 유지됨', !mode.isConnected && root.activeElement?.matches('.nav-modes button[data-v="open"]') && wc.classList.contains('nav-peek'), `redrawn=${!mode.isConnected}, peek=${wc.classList.contains('nav-peek')}, active=${root.activeElement?.outerHTML?.slice(0, 100)}`);
  const a = $('#nav a[data-v="approval"]'), existing = a?.querySelector('.n');
  const badge = existing || document.createElement('span'); if (!existing) { badge.className = 'n mine'; a.append(badge); }
  badge.textContent = '12345+'; await wait(100);
  const hk = a?.querySelector('.hk'), label = a?.querySelector('.lb');
  const rect = e => e?.getBoundingClientRect(), overlap = (x,y) => x && y && x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top;
  check('긴 건수와 단축키가 겹치지 않음', hk && !overlap(rect(badge), rect(hk)), JSON.stringify({badge: rect(badge), shortcut: rect(hk)}));
  check('긴 건수가 메뉴 이름을 가리지 않음', label && !overlap(rect(badge), rect(label)), JSON.stringify({badge: rect(badge), label: rect(label)}));
  check('긴 건수가 드로어 밖으로 나가지 않음', rect(badge).left >= nr.left && rect(badge).right <= nr.right, badge.textContent);
  if (!existing) badge.remove();
  const fav = $('#nav .fav-star');
  check('드로어 즐겨찾기 표시', fav && fav.getClientRects().length && getComputedStyle(fav).visibility === 'visible', wc.className);
  if (fav && fav.getClientRects().length && getComputedStyle(fav).visibility === 'visible') {
    fav.focus(); fav.click(); await wait(350);
    check('즐겨찾기 열 때 드로어 유지', wc.classList.contains('nav-peek') && !!$('#overlay .fav-menu, #overlay .fav-dlg'), wc.className);
    const active = root.activeElement;
    active?.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', bubbles: true, composed: true})); await wait(200);
    check('즐겨찾기 닫을 때 표시된 단추로 초점 복귀', root.activeElement === $('#nav .fav-star') && wc.classList.contains('nav-peek'), `peek=${wc.classList.contains('nav-peek')}, active=${root.activeElement?.outerHTML?.slice(0, 150)}`);
    fav.click(); await wait(100);
    const manage = $('#overlay .fav-menu [data-act="favManage"]');
    if (manage) {
      manage.click(); await wait(350);
      check('즐겨찾기 관리 중 드로어 유지', !!$('#overlay .fav-dlg') && wc.classList.contains('nav-peek'));
      root.activeElement?.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', bubbles: true, composed: true})); await wait(200);
      check('즐겨찾기 관리 닫은 뒤 초점 복귀', root.activeElement === $('#nav .fav-star') && wc.classList.contains('nav-peek'), `peek=${wc.classList.contains('nav-peek')}, active=${root.activeElement?.outerHTML?.slice(0, 150)}`);
    } else check('즐겨찾기 관리 열기', false, '관리 항목 없음');
  }
  // 숨겨진 nav 요소도 getClientRects()는 가질 수 있다. 두 숫자 단축키는 현재 보이는 곳으로 복귀해야 한다.
  root.activeElement?.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', bubbles: true, composed: true})); await wait(250);
  const toggle = $('#navTg'); toggle.focus();
  check('단축키 시험 전 드로어가 닫힘', !wc.classList.contains('nav-peek'), wc.className);
  for (const altKey of [true, false]) {
    toggle.focus();
    toggle.dispatchEvent(new KeyboardEvent('keydown', {key: '0', code: 'Digit0', altKey, bubbles: true, composed: true})); await wait(200);
    check(`${altKey ? 'Alt+0' : '0'}으로 닫힌 드로어에서 즐겨찾기 열림`, !!$('#overlay .fav-menu'));
    root.activeElement?.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', bubbles: true, composed: true})); await wait(200);
    check(`${altKey ? 'Alt+0' : '0'} 즐겨찾기를 닫으면 보이는 원래 위치로 복귀`, root.activeElement === toggle && getComputedStyle(root.activeElement).visibility === 'visible', `active=${root.activeElement?.outerHTML?.slice(0, 150)}`);
  }
  return {ok: steps.every(s => s.ok), steps};
})()
