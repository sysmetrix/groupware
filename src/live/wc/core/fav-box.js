// GW 비서 · 즐겨찾기를 비서 화면 안에서 열기 (v1.286, 2026-12-30 사용자 요청)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
// 보던 화면을 지우지 않고 본문 자리 위에 덮는다. 닫으면(닫기·Esc·뒤로·메뉴) 보던 자리와 적던 내용이 그대로 있다.
// 닫아도 최근에 연 3개는 남겨 두어, 다시 열면 그 사이트에서 하던 일이 이어진다.
// 연 사이트는 그룹웨어 탭을 다른 주소로 바꿀 수 없다(sandbox에 allow-top-navigation을 주지 않는다). 주소는 R.favClean 이 https만 남긴 것이다(http는 R.favNoFrame 이 새 탭으로 돌린다).
// 사이트가 안에서 여는 것을 막았는지는 브라우저가 알려 주지 않는다(2026-12-30 확인: 막힌 것도 정상으로 열린 것처럼 보고된다). 그래서 처음 여는 사이트에는 안내 줄을 두고 사람이 고른다.
  const FAV_BOX_MAX = 3;
  function favBox() { return favBox.st ||= {on: '', el: null, frames: [], owner: ''}; } // on: 보이는 즐겨찾기 id, frames: [{id, url, el, at, busy}] 최근 것이 뒤
  function favBoxOn() { return favBox().on; }
  // 처리 창이나 할 일 편집 창이 떠 있는지. 비서 안 화면과 함께 띄우지 않는다(어느 쪽이 위인지, 어디가 잠기는지 헷갈리지 않게).
  function favBoxBusy() { return !!(S.focus || S.sel || S.pane.url || (typeof TD === 'object' && TD && TD.over)); }
  // 새 버전으로 바꾸면 안에서 연 사이트가 닫힌다. 보고 있으면 4시간, 닫아 둔 것은 30분까지 미룬다(safety/governance.js autoUpdateApply). 비서를 닫았으면 미루지 않는다.
  function favBoxHold() { const b = favBox(), now = Date.now(); return S.open && b.frames.some(x => now - x.at < (x.id === b.on ? 240 : 30) * 60e3); }
  function favBoxDrop(x) { const b = favBox(); x.el.remove(); b.frames = b.frames.filter(y => y !== x); }
  function favBoxBar(f) {
    const b = favBox(), x = b.frames.find(y => y.id === f.id), seen = Object.hasOwn(store.get('favSeen', {}), R.favHost(f.url));
    const btn = (act, icon, label, note) => `<button type="button" class="btn sm ghost" data-act="${act}" title="${note}" aria-label="${label}">${ic(icon)}<span>${label}</span></button>`;
    return `<div class="fav-box-h">${favGlyph(f)}<h1>${esc(f.name)}</h1><small class="muted">${esc(R.favHost(f.url))}</small>${x && x.busy ? '<span class="spin" role="status" aria-label="여는 중"></span>' : ''}<span class="fav-box-a">${btn('favBoxReload', 'refresh', '새로고침', '이 사이트를 처음 주소로 다시 엽니다')}${btn('favBoxTab', 'ext', '새 탭', '이번만 새 탭에서 엽니다')}${btn('favBoxClose', 'x', '닫기', '보던 화면으로 돌아갑니다. 이 사이트에서 하던 일은 남습니다')}</span></div>${seen ? '' : `<div class="fav-box-n"><span>화면이 열리지 않거나 로그인이 되지 않으면, 이 사이트가 안에서 여는 것을 막았을 수 있습니다.</span><button type="button" class="btn sm" data-act="favBoxDeny">앞으로 새 탭에서 열기</button><button type="button" class="btn sm ghost" data-act="favBoxOk">잘 보입니다</button></div>`}`;
  }
  function favBoxPaint() { const b = favBox(), f = b.on && favList().find(x => x.id === b.on); if (f && b.el) htmlSet(b.el.firstElementChild, favBoxBar(f)); }
  // 같은 탭에서 계정이 바뀌었으면 앞사람이 연 것을 남기지 않는다.
  function favBoxOwner() { const b = favBox(); if (b.owner === currentKey) return; b.owner = currentKey; [...b.frames].forEach(favBoxDrop); favBoxHide(); }
  function favBoxShow(f) {
    const b = favBox();
    favBoxOwner();
    if (!b.el) {
      b.el = document.createElement('section'); b.el.id = 'favBox'; b.el.tabIndex = -1; b.el.hidden = true;
      b.el.append(document.createElement('div'), document.createElement('div'));
      b.el.lastElementChild.className = 'fav-box-b';
      $('#main').after(b.el);
    }
    const had = favList(); for (const x of [...b.frames]) if (!had.some(y => y.id === x.id && y.url === x.url)) favBoxDrop(x); // 삭제했거나 주소를 고친 것
    let x = b.frames.find(y => y.id === f.id);
    if (x) b.frames = [...b.frames.filter(y => y !== x), x];
    else {
      const el = document.createElement('iframe');
      x = {id: f.id, url: f.url, el, at: 0, busy: true};
      el.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals allow-storage-access-by-user-activation');
      el.allow = 'fullscreen; clipboard-write; local-fonts'; // local-fonts: 한글 변환기의 글꼴 확인(브라우저가 사용자에게 먼저 묻는다)
      el.referrerPolicy = 'no-referrer';
      el.addEventListener('load', () => { x.busy = false; favBoxPaint(); });
      el.src = f.url; b.frames.push(x); b.el.lastElementChild.append(el); // 주소를 정한 뒤에 붙인다(먼저 붙이면 빈 화면이 뒤로 가기 기록에 한 칸 남는다)
      if (b.frames.length > FAV_BOX_MAX) favBoxDrop(b.frames[0]);
    }
    x.el.title = f.name; x.at = Date.now();
    for (const y of b.frames) y.el.classList.toggle('on', y === x);
    b.on = f.id; b.el.hidden = false; b.el.setAttribute('aria-label', f.name + ', 비서 안에서 연 즐겨찾기');
    wcEl.classList.add('fav-in'); $('#main').inert = true;
    favBoxPaint(); renderNav();
    b.el.focus({preventScroll: true});
    if ($('#srAnnounce')) $('#srAnnounce').textContent = f.name + ' 화면';
  }
  // 보던 화면으로. 연 사이트는 남겨 둔다. back: 초점까지 돌려줄지(다른 화면으로 옮길 때는 그쪽이 초점을 정한다).
  function favBoxHide(back = false) {
    const b = favBox(); if (!b.on) return false;
    const x = b.frames.find(y => y.id === b.on); if (x) x.at = Date.now();
    b.on = ''; b.el.hidden = true; wcEl.classList.remove('fav-in'); $('#main').inert = false;
    renderNav();
    if (back) $('#main').focus({preventScroll: true});
    return true;
  }
  // 검색이나 명령으로 문서·메일·쓰기 창을 열면 그것이 보이게 비켜 준다(work/detail-pane.js renderPane).
  function favBoxYield() { favBoxOwner(); if (favBoxOn() && favBoxBusy()) favBoxHide(); }
  HOME_ACTS.favBoxClose = () => { favBoxHide(true); };
  HOME_ACTS.favBoxTab = () => favGo(favBoxOn(), 'tab');
  HOME_ACTS.favBoxReload = () => { const b = favBox(), f = favList().find(x => x.id === b.on), x = b.frames.find(y => y.id === b.on); if (!f) { favBoxHide(true); return; } if (x) favBoxDrop(x); favBoxShow(f); };
  HOME_ACTS.favBoxOk = () => { const f = favList().find(x => x.id === favBoxOn()); if (!f) return; store.set('favSeen', {...store.get('favSeen', {}), [R.favHost(f.url)]: 1}); favBoxPaint(); favBox().el.focus({preventScroll: true}); };
  HOME_ACTS.favBoxDeny = () => {
    const b = favBox(), f = favList().find(x => x.id === b.on), x = b.frames.find(y => y.id === b.on);
    if (!f) { favBoxHide(true); return; }
    const bad = favStore(R.favHow(favList(), f.id, 'tab'));
    favGo(f.id, 'tab'); favBoxHide(true); if (x) favBoxDrop(x);
    toast(`${f.name}: 앞으로 새 탭에서 엽니다. 즐겨찾기의 [추가·관리]에서 바꿀 수 있습니다.${bad}`);
  };
