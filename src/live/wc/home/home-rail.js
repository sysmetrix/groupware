// GW 비서 · 홈의 직접 만지는 움직임 (하루 띠 v1.82 · 연차 고리·날씨·정책 막대)
// 띠 위를 훑으면 그 시각에 자리를 비운 분·쓰는 자원·빈 시간이 켜지고 띠 아래 한 줄에 적힌다. 눈금은 손가락으로 끌거나 ←/→로, 줄은 옆으로 밀어 날을 넘긴다.
// 그리기와 누름 처리는 home/home-rail-view.js(homeRailHtml, HOME_ACTS.homeRail*)가 맡는다. 여기서는 화면을 다시 그리지 않고, 저절로 도는 것도 두지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 띠를 한 시각에 맞춘다(null이면 지금으로 돌아간다)
  function railAt(m, tip = '') {
    const rail = $('#dayRail'), h = rail && rail.querySelector('#drHover');
    if (!h || !homeRailLast.sc) return;
    const on = m !== null, sh = rail.dataset.sh * 60, eh = rail.dataset.eh * 60, ax = rail.querySelector('.dr-scrub');
    if (on) m = Math.min(eh, Math.max(sh, m));
    if (m !== homeRailSt.at) {
      const at = on ? R.homeRailAtMin(m, homeRailLast.sc).at : [];
      homeRailSt.at = m; rail.classList.toggle('scrub', at.length > 0);
      rail.querySelectorAll('.dr-b,.dr-gap').forEach(b => b.classList.toggle('at', at.includes(b.dataset.v)));
      rail.querySelectorAll('.dr-lane').forEach(l => l.classList.toggle('at', !!l.querySelector('.dr-b.at')));
      (on ? homeRailSay(m) : homeRailRest()).forEach((s, i) => { rail.querySelector('#drSay').children[i].textContent = s; });
      if (on) { homeRailSt.pos = m; ax.setAttribute('aria-valuenow', m); ax.setAttribute('aria-valuetext', homeRailSay(m).join(' ')); }
    }
    h.hidden = !on;
    if (!on) return;
    const pct = (m - sh) / (eh - sh) * 100, b = h.querySelector('b'), text = tip || homeMinHm(m), W = h.parentNode.clientWidth, x = W * pct / 100;
    if (b.textContent !== text) b.textContent = text;
    h.style.left = pct.toFixed(2) + '%';
    const w = b.offsetWidth / 2; // 글자 상자가 띠 밖으로 잘리지 않게 실제 폭을 재서 끝에 붙인다
    h.className = 'dr-hover' + (x < w ? ' dr-edge-l' : x + w > W ? ' dr-edge-r' : '');
  }
  const railOf = e => { const p = e.composedPath(), f = c => p.find(n => n.classList && n.classList.contains(c)); return {body: f('dr-body'), axis: f('dr-scrub'), blk: f('dr-b') || f('dr-gap')}; };
  function railMove(e, blk) {
    const box = $('#dayRail .dr-over').getBoundingClientRect(), p = (e.clientX - box.left) / box.width, sh = $('#dayRail').dataset.sh * 60, eh = $('#dayRail').dataset.eh * 60;
    if (!box.width || (p < 0 && !railDrag)) railAt(null); else railAt(Math.floor((sh + (eh - sh) * p) / 5) * 5, blk ? blk.dataset.tip : '');
  }
  let railDrag = null, railSkip = false; // railSkip: 끌고 놓을 때 따라오는 누름은 버린다
  function railDrop(go) {
    const g = railDrag; railDrag = null; homeRailSt.drag = false;
    if (g && g.axis && homeRailSt.at !== null && g.touch) setTimeout(() => { if (!railDrag) railAt(null); }, 2500); // 손가락을 떼면 잠깐 보인 뒤 지금으로 돌아간다
    if (!g || !g.on) return;
    railSkip = true; setTimeout(() => { railSkip = false; }, 50);
    g.lanes.style.transform = ''; g.body.classList.remove('drag');
    if (go && Math.abs(g.dx) > 56) homeRailGo(homeRailOff() + (g.dx < 0 ? 1 : -1));
  }
  root.addEventListener('pointerdown', e => {
    const {body, axis} = railOf(e);
    if (!body || e.button) return;
    railDrag = {id: e.pointerId, x: e.clientX, dx: 0, touch: e.pointerType === 'touch', axis, body, lanes: body.querySelector('.dr-lanes')};
    if (axis) { axis.setPointerCapture(e.pointerId); railMove(e); }
  });
  root.addEventListener('pointermove', e => {
    const g = railDrag;
    if (g && g.id === e.pointerId) {
      if (!g.body.isConnected) { railDrag = null; homeRailSt.drag = false; return; } // 끄는 사이 띠가 다시 그려졌다
      if (g.axis) { railMove(e); return; }
      g.dx = (e.clientX - g.x) / (typeof uiZoom === 'function' ? uiZoom() : 1);
      if (!g.on && Math.abs(g.dx) > 10) { g.on = homeRailSt.drag = true; g.body.setPointerCapture(e.pointerId); g.body.classList.add('drag'); railAt(null); }
      if (g.on) { g.lanes.style.transform = `translateX(${Math.max(-60, Math.min(60, g.dx * .5))}px)`; return; }
    }
    const {body, blk} = railOf(e);
    if (body && e.pointerType !== 'touch') railMove(e, blk);
    else if (!body && homeRailSt.at !== null && e.pointerType !== 'touch') railAt(null);
  });
  root.addEventListener('pointerup', () => railDrop(true));
  root.addEventListener('pointercancel', () => railDrop());
  root.addEventListener('click', e => { if (railSkip) { railSkip = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  root.addEventListener('focusout', e => { if (homeRailSt.at !== null && railOf(e).axis) railAt(null); });

  // 연차 고리·시간별 날씨·달별 막대: 가리키거나 초점이 가면 정확한 값이 정해진 자리에 뜨고, 짝이 되는 조각이 함께 켜진다. 떼면 돌아온다.
  const swapText = (el, t) => { if (!el) return; if (el._was === undefined) el._was = el.textContent; const v = t || el._was; if (el.textContent !== v) el.textContent = v; };
  function wxAt(i) {
    const box = $('.wx-scrub'), hero = box && box.closest('.hm-wx').querySelector('.wx-hero'); if (!box) return;
    const li = [...box.querySelectorAll('li')], x = li[i], ic0 = hero.querySelector('.wx-ic'), d = hero.querySelectorAll('.wx-desc>*');
    li.forEach(l => l.classList.toggle('on', l === x));
    if (!ic0._was) ic0._was = ic0.cloneNode(true);
    ic0.replaceChildren(...(x ? x.querySelector('.wx-ic') : ic0._was).cloneNode(true).childNodes);
    swapText(hero.querySelector('.wx-temp'), x && x.querySelector('.wx-t').textContent); swapText(d[0], x && x.dataset.a); swapText(d[1], x && x.dataset.b);
    if (x) { box.setAttribute('aria-valuenow', i); box.setAttribute('aria-valuetext', `${x.dataset.a} ${x.querySelector('.wx-t').textContent}, ${x.dataset.b}`); }
  }
  let homeLitEl = null;
  function homeLit(t) {
    const el = t && t.closest ? t.closest('.hmx-leave [data-k],.wx-scrub li,.hm-card .hmp-b') : null;
    if (el === homeLitEl) return;
    const was = homeLitEl; homeLitEl = el;
    for (const x of [was, el]) {
      const on = x === el;
      if (!x || !x.isConnected) continue;
      if (x.dataset.k) {
        const sec = x.closest('.hmx-leave'), lg = on && sec.querySelector(`.hmx-lg[data-k="${x.dataset.k}"]`), c = sec.querySelector('.hmx-ring-c');
        sec.classList.toggle('lit', on); sec.querySelectorAll('[data-k]').forEach(n => n.classList.toggle('on', on && n.dataset.k === x.dataset.k));
        swapText(c.children[0], lg && lg.querySelector('b').textContent); swapText(c.children[1], lg && lg.querySelector('span').textContent);
      } else if (x.closest('.wx-scrub')) wxAt(on ? [...x.parentNode.children].indexOf(x) : -1);
      else { const n = b => +b.querySelector('em').textContent, p = x.previousElementSibling, df = p && n(x) - n(p); swapText(x.closest('.hm-card').querySelector('.hmp-lh b'), on && x.title + (p ? ` · 앞 달${df ? `보다 ${df > 0 ? '+' : ''}${df}건` : '과 같음'}` : '')); }
    }
  }
  root.addEventListener('pointerover', e => homeLit(e.composedPath()[0]));
  wcEl.addEventListener('pointerleave', () => homeLit(null));
  root.addEventListener('focusin', e => { const t = e.composedPath()[0]; if (t.matches(':focus-visible')) homeLit(t); });
  root.addEventListener('focusout', e => { homeLit(null); if (e.composedPath()[0].matches('.wx-scrub')) wxAt(-1); });

  // 화살표: 눈금·시간별 날씨는 값을 옮기고, 띠의 칸과 달별 막대는 옆 칸으로 간다. core/timers-keys.js가 먼저 불러 준다. 들었으면 true.
  function homeKey(e, t) {
    if (S.view !== 'home' || !t.matches || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
    const d = {ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -6, PageUp: 6, Home: -999, End: 999}[e.key];
    if (t.matches('.dr-scrub')) {
      if (e.key === 'Escape' && homeRailSt.at !== null) railAt(null); else if (d) railAt(Math.round(homeRailSt.pos / 10) * 10 + d * 10); else return false;
    } else if (t.matches('.wx-scrub') && d) wxAt(Math.max(0, Math.min(t.querySelectorAll('li').length - 1, +t.getAttribute('aria-valuenow') + d)));
    else if (t.matches('.dr-b,.hmp-b') && /^Arrow[LR]/.test(e.key)) {
      const all = [...t.closest('#dayRail,.hmp-chart').querySelectorAll('.dr-b,.hmp-b')], n = all[all.indexOf(t) + d]; if (n) n.focus();
    } else return false;
    e.preventDefault(); return true;
  }
  // v1.84 날짜 고르기: 하루 띠의 날짜 단추(#hmRailDate)에서 고른 날로 넘긴다.
  root.addEventListener('change', e => {
    const t = e.composedPath()[0];
    if (t && t.id === 'hmRailDate' && typeof homeRailPickDate === 'function') homeRailPickDate(t.value);
  });
