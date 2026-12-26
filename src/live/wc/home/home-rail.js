// GW 비서 · 홈 하루 띠(일정 그래프) 움직임 (v1.82)
// 마우스를 띠 위에 올리면 그 자리의 시각(칸 위면 그 일정)을 띠 위에 띄우고, 칸에 초점이 있을 때 ←/→로 옆 칸으로 옮긴다.
// 그리기와 누름 처리는 home/home-rail-view.js(homeRailHtml, HOME_ACTS.homeRail*)가 맡는다. 여기서는 화면을 다시 그리지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  let railHoverEl = null;
  function railHoverHide() { if (railHoverEl) { railHoverEl.hidden = true; railHoverEl = null; } }
  root.addEventListener('pointermove', e => {
    const path = e.composedPath();
    const body = path.find(n => n && n.classList && n.classList.contains('dr-body'));
    if (!body) { railHoverHide(); return; }
    const over = body.querySelector('.dr-over'), tip = body.querySelector('#drHover'), rail = body.closest('#dayRail');
    if (!over || !tip || !rail) return;
    const box = over.getBoundingClientRect(), x = e.clientX - box.left;
    if (!box.width || x < 0 || x > box.width) { railHoverHide(); return; }
    const pct = (x / box.width) * 100, sh = +rail.dataset.sh, eh = +rail.dataset.eh;
    const blk = path.find(n => n && n.classList && (n.classList.contains('dr-b') || n.classList.contains('dr-gap')));
    let text = blk && blk.dataset.tip;
    if (!text) { const m = Math.floor((sh * 60 + ((eh - sh) * 60 * pct) / 100) / 5) * 5; text = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
    const b = tip.querySelector('b');
    if (b && b.textContent !== text) b.textContent = text;
    tip.style.left = pct.toFixed(2) + '%';
    tip.className = 'dr-hover' + (blk ? ' on-b' : '');
    tip.hidden = false; railHoverEl = tip;
    // 글자 상자가 띠 밖으로 잘리지 않게, 실제 폭을 재서 왼쪽·오른쪽 끝에 붙인다.
    const w = b ? b.offsetWidth : 0;
    if (w && x - w / 2 < 0) tip.classList.add('dr-edge-l');
    else if (w && x + w / 2 > box.width) tip.classList.add('dr-edge-r');
  });
  root.addEventListener('pointerout', e => {
    if (!railHoverEl) return;
    const to = e.relatedTarget;
    if (!to || !(to.closest && to.closest('.dr-body'))) railHoverHide();
  });
  root.addEventListener('keydown', e => {
    if (e.isComposing || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const t = e.composedPath()[0];
    if (!t || !t.classList || !t.classList.contains('dr-b')) return;
    const rail = t.closest('#dayRail');
    if (!rail) return;
    const all = [...rail.querySelectorAll('.dr-b')], i = all.indexOf(t), n = all[i + (e.key === 'ArrowLeft' ? -1 : 1)];
    if (n) { e.preventDefault(); n.focus(); }
  });
  // v1.84 날짜 고르기: 하루 띠의 날짜 단추(#hmRailDate)에서 고른 날로 넘긴다.
  root.addEventListener('change', e => {
    const t = e.composedPath()[0];
    if (t && t.id === 'hmRailDate' && typeof homeRailPickDate === 'function') homeRailPickDate(t.value);
    else if (t && t.id === 'hmDeptSel' && typeof homeDeptSelect === 'function') homeDeptSelect(t.value);
  });
