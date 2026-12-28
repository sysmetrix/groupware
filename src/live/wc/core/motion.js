// GW 비서 · 움직임(v0.69). 화면 코드(다른 조각)를 고치지 않고, 그려진 결과를 지켜보다가 .m-* 클래스만 붙인다. 모양은 wc-studio.css.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
// 규칙: ① 화면을 바꿨을 때(또는 자료가 처음 도착했을 때) 한 번만 등장 연출 ② 그 밖에는 사용자가 한 일이나 바뀐 값에만 반응
//       ③ 자동 새로고침으로 같은 화면이 다시 그려질 때는 아무것도 움직이지 않는다 ④ '움직임 줄이기'(OS 설정)면 전부 끈다.
  const motionOff = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const motionFlags = {};
  function motionFlag(cls, ms) {
    wcEl.classList.add(cls);
    clearTimeout(motionFlags[cls]);
    motionFlags[cls] = setTimeout(() => wcEl.classList.remove(cls), ms);
  }
  let motionKey = '', motionQueued = false, motionHadPane = false, motionWasDark = wcEl.classList.contains('dark');
  const motionSeen = new Map(); // 숫자 위치 -> 마지막으로 보여 준 값
  const motionNav = new Map(); // 메뉴 -> 마지막 건수

  // 숫자 올리기: 0에서 값까지 0.6초. 화면에 처음 들어올 때만 쓴다.
  function motionCount(el, to) {
    const t0 = performance.now(), dur = 600;
    const step = now => {
      if (!el.isConnected) return;
      const p = Math.min(1, (now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - p, 3)));
      el.textContent = String(v);
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = '0';
    requestAnimationFrame(step);
  }
  function motionNumbers(entering) {
    root.querySelectorAll('#main .hm-tile-v').forEach((el, i) => {
      const text = el.textContent.trim(), key = (el.closest('[data-v]') || {dataset: {}}).dataset.v || 'n' + i;
      const had = motionSeen.has(key), prev = motionSeen.get(key);
      motionSeen.set(key, text);
      if (!/^\d{1,4}$/.test(text)) return;
      if (entering) { if (+text > 0) motionCount(el, +text); }
      else if (had && prev !== text) { el.classList.remove('m-tick'); void el.offsetWidth; el.classList.add('m-tick'); }
    });
  }
  // 등장 순서: 줄·카드·도장에 차례 번호(--i)를 준다. 앞의 12개까지만 차례로, 나머지는 함께.
  function motionOrder() {
    const give = sel => root.querySelectorAll(sel).forEach((el, i) => el.style.setProperty('--i', Math.min(i, 12)));
    give('#main .row'); give('#main .hm-card,#main .box,#main .card2');
    give('#main .bdg.urgent,#main .bdg.overdue,#main .hm-badge.hm-tone-urgent');
  }
  // 같은 화면을 다시 그리면(자동 새로 읽기·탭 복귀·대화상자 갱신) 새로 만든 요소의 등장 연출이 투명한 상태부터 다시 돌아 깜빡인다.
  // 내용을 바꿔 끼운 자리의 등장 연출만 끝 모습으로 넘긴다. 새로 나타난 것, 화면을 바꾼 본문, 진행 표시는 그대로 움직인다.
  const MOTION_ENTRY = new Set(['stIn', 'stRise', 'stDrop', 'stDraw', 'setIn', 'drPickIn', 'acctPop', 'acctRise', 'hmxGrow', 'hmxArc', 'hmpUp']);
  const motionViewKey = () => S.view + '|' + (S.a ? 'data' : 'wait');
  function motionSettle(records) {
    const swapped = new Set(records.filter(r => [...r.removedNodes].some(n => n.nodeType === 1)).map(r => r.target));
    if (!swapped.size) return;
    const main = $('#main'), entering = motionKey !== motionViewKey();
    for (const r of records) {
      if (!swapped.has(r.target) || entering && main.contains(r.target)) continue;
      r.addedNodes.forEach(n => n.getAnimations?.({subtree: true}).forEach(a => { if (MOTION_ENTRY.has(a.animationName)) a.finish(); }));
    }
  }
  function motionSync() {
    motionQueued = false;
    if (!S.open) return;
    const off = motionOff();
    wcEl.classList.toggle('m-off', off);
    const head = $('header'); if (head) head.classList.toggle('m-loading', !!S.loading && !off && !(typeof refreshQuiet === 'boolean' && refreshQuiet));
    // 메뉴 건수: 바뀐 것만 한 번 튄다
    root.querySelectorAll('#nav a[data-v]').forEach(a => {
      const n = a.querySelector('.n'), v = a.dataset.v, cur = n ? n.textContent.trim() : '';
      if (n && !off && motionNav.has(v) && motionNav.get(v) !== cur && motionNav.get(v) !== '') n.classList.add('m-bump');
      motionNav.set(v, cur);
    });
    const key = motionViewKey();
    const entering = key !== motionKey;
    motionKey = key;
    if (off) { motionNumbers(false); return; }
    if (entering) { motionOrder(); motionFlag('m-view', 1100); }
    motionNumbers(entering && !!S.a);
  }
  const motionQueue = () => { if (!motionQueued) { motionQueued = true; requestAnimationFrame(motionSync); } };
  const motionMainObs = new MutationObserver(motionQueue);
  motionMainObs.observe($('#main'), {childList: true, subtree: true});
  motionMainObs.observe($('#nav'), {childList: true});
  { const meta = $('#meta'); if (meta) motionMainObs.observe(meta, {childList: true}); }
  const motionRedrawObs = new MutationObserver(motionSettle); // 그려지기 전에(마이크로태스크) 넘긴다
  motionRedrawObs.observe(root, {childList: true, subtree: true});

  // 처리 창이 열릴 때와 밝게·어둡게를 바꿀 때 (wc의 class만 본다. 내가 붙이는 m-* 는 상태 비교에 걸리지 않는다)
  const motionShellObs = new MutationObserver(() => {
    const pane = !wcEl.classList.contains('nopane'), dark = wcEl.classList.contains('dark');
    if (motionOff()) { motionHadPane = pane; motionWasDark = dark; return; }
    if (pane && !motionHadPane) motionFlag('m-pane', 600);
    if (dark !== motionWasDark) motionFlag('m-theme', 450);
    motionHadPane = pane; motionWasDark = dark;
  });
  motionShellObs.observe(wcEl, {attributes: true, attributeFilter: ['class']});

  // 하루 띠의 바늘: 30초마다 지금 시각으로 옮긴다(홈을 다시 그리지 않는다). 글자 시각은 homeLiveTick이 맡는다.
  // v1.84: 바늘은 1초마다 초까지 움직인다(HH:MM:SS). 다음 일정·퇴근까지·출근 후 시간 글자는 지금처럼 30초마다 homeLiveTick이 센다.
  let motionTicks = 0;
  function motionNeedle() {
    if (++motionTicks % 30 === 0 && typeof homeLiveTick === 'function') homeLiveTick();
    if (document.hidden) return;
    if (typeof riverTick === 'function') riverTick();
    const now = $('#drNow'), past = $('#drPast');
    if (!now || typeof R.homeDayRail !== 'function' || typeof homeNowMin !== 'function') return;
    const rail = $('#dayRail'), sh = rail ? Number(rail.dataset.sh) : NaN, eh = rail ? Number(rail.dataset.eh) : NaN;
    const n = R.homeDayRail([], Number.isFinite(sh) && Number.isFinite(eh) ? {nowMin: homeNowMin(), startH: sh, endH: eh} : {nowMin: homeNowMin()}).now;
    if (!n.inRange) { now.remove(); return; }
    const k = new Date(Date.now() + 9 * 3600000), sec = k.getUTCSeconds();
    // 초까지 반영한 자리(분 단위 계산에 초만큼 더한다). 띠 끝을 넘지 않게 자른다.
    const span = Number.isFinite(sh) && Number.isFinite(eh) && eh > sh ? (eh - sh) * 60 : 660;
    const left = Math.min(100, n.left + (sec / 60) / span * 100).toFixed(3) + '%';
    now.style.left = left;
    now.className = 'dr-now' + (n.edge ? ' dr-edge-' + n.edge : '');
    const hm = now.querySelector('.dr-hm'), ss = now.querySelector('.dr-ss'), b = now.querySelector('b');
    if (hm && ss) { if (hm.textContent !== n.label) hm.textContent = n.label; ss.textContent = ':' + String(sec).padStart(2, '0'); }
    else if (b && b.textContent !== n.label) b.textContent = n.label;
    if (past) past.style.width = left;
  }
  const motionTimer = setInterval(motionNeedle, 1000);
  function motionStop() { clearInterval(motionTimer); motionMainObs.disconnect(); motionShellObs.disconnect(); motionRedrawObs.disconnect(); Object.values(motionFlags).forEach(clearTimeout); }
