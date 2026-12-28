// GW 비서 · 홈 카드 2종 (v1.47): 내 담당사업 예산 집행률(왼쪽), 잔여 연차 현황(오른쪽)
// 계산은 R.homeBudgetCards · R.homeLeaveRing · R.homeLeaveMonths(home-model.mjs)에 있고 여기서는 그리기만 한다.
// 홈은 새로 조회하지 않는다: 수집기가 이미 읽은 관심 사업 예산과 개인연차현황만 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 예산 카드의 보기 방식: 'rate' = 집행률, 'left' = 잔액. 홈을 다시 그려도 유지한다(이 화면 안에서만).
  let homeBudView = 'rate';
  function homeBudgetHtml(d) {
    if (!d.loaded || typeof R.homeBudgetCards !== 'function') return '';
    // 합계는 '오늘 현황' 예산 줄에 보이고, 이 카드는 관심 사업이 하나여도 사업별 내역을 보인다.
    if (d.budgetUnknown) return '';
    const nameOf = p => (typeof bmName === 'function' ? bmName(p) : '');
    const v = R.homeBudgetCards(d.budgetProjects, d.elapsedPct, nameOf);
    const money = typeof R.homeMoneyShort === 'function' ? R.homeMoneyShort : x => String(x);
    const head = `<div class="hm-card-h"><h3 class="hm-card-k hm-today-k">사업별 예산 집행률</h3>${v.empty ? '' : `<div class="hmx-seg" role="group" aria-label="보기 방식">${[['rate', '집행률'], ['left', '잔액']].map(([k, n]) => `<button type="button" class="${homeBudView === k ? 'on' : ''}" aria-pressed="${homeBudView === k}" data-act="homeBudView" data-v="${k}">${n}</button>`).join('')}</div>`}</div>`;
    if (v.empty || !v.items.length) return '';
    const unit = x => { const p = ((typeof S === 'object' && S && S.settings && S.settings.budget) || []).find(b => b && b.h && b.project === x.project && b.filter === x.filter); return p ? `<small class="muted"> ${esc(p.hn ? p.hn + ' 세목' : '세목')}</small>` : ''; };
    const row = x => {
      if (x.state === 'error') return `<li><button type="button" class="hmx-bi hmx-s-error" data-act="homeBudOpen" data-p="${esc(x.project)}" data-f="${esc(x.filter)}" aria-label="${esc(x.name + ', ' + x.label)}"><span class="hmx-bn">${esc(x.name)}</span><span class="hmx-bv">${esc(x.label)}</span><span class="hmx-bs">${esc(x.tip)}</span></button></li>`;
      const showLeft = homeBudView === 'left';
      const val = showLeft ? money(x.left) : pct(x.rate);
      const won = n => Math.round(Number(n) || 0).toLocaleString('ko-KR') + '원', ex = x.left !== 0 && money(x.executed) === money(x.budget) ? won(x.executed) : money(x.executed); // 반올림하면 예산과 같아 보이는데 잔액이 있으면 원 단위로
      const w = showLeft ? Math.min(100, Math.max(0, 100 - x.rate)) : Math.min(100, Math.max(0, x.rate));
      const sub = showLeft ? `예산 ${money(x.budget)} · 집행 ${ex} (${pct(x.rate)})` : `집행 ${ex} / 예산 ${money(x.budget)} · 잔액 ${money(x.left)}`;
      const all = `집행 ${won(x.executed)} / 예산 ${won(x.budget)} · 잔액 ${won(x.left)}`; // 가리키거나 초점이 가면 같은 자리에 원 단위로
      const aria = `${x.name}, 집행률 ${pct(x.rate)}, 예산 ${money(x.budget)} 중 ${ex} 집행, 잔액 ${money(x.left)}${x.tip ? ', ' + x.tip : ''}, ${x.label}. 누르면 사업 상세`;
      return `<li><button type="button" class="hmx-bi hmx-s-${x.state}" data-act="homeBudOpen" data-p="${esc(x.project)}" data-f="${esc(x.filter)}" title="${esc(x.tip)}" aria-label="${esc(aria)}"><span class="hmx-bn">${esc(x.name)}${unit(x)}</span><span class="hmx-bv">${esc(val)}</span><span class="hmx-bar" aria-hidden="true"><i style="--w:${w}%"></i></span><span class="hmx-bs"><span class="hmx-sw"><span>${esc(sub)}</span><span aria-hidden="true">${esc(all)}</span></span>${x.state === 'ok' ? '' : `<em class="hmx-tag">${esc(x.label)}</em>`}</span></button></li>`;
    };
    const ea = typeof exaHomeCount === 'function' ? exaHomeCount() : null;
    const card = ea && (ea.decide || ea.todo || ea.err) ? `<div class="hmx-note">지출 점검: 우선 검토할 일 ${ea.decide}건 · 즉시 처리 가능 ${ea.todo}건${esc(ea.note || '')} <button type="button" class="hm-link" data-act="expAudit">보기</button></div>` : d.cardOpen > 0 ? `<div class="hmx-note">이번 달 결의 전 카드 사용 ${d.cardOpen}건이 있습니다.</div>` : '';
    const fail = v.failed ? `<div class="hmx-note hmx-warn">${v.failed}개 사업은 조회하지 못했거나 예산이 0원이라 합계에서 제외했습니다.</div>` : '';
    return `<section class="hm-card hmx-card hmx-budget" aria-label="내 담당사업 예산 집행률">${head}<ul class="hmx-bl">${v.items.map(row).join('')}</ul>${fail}${card}<div class="hmx-foot"><button type="button" class="hm-link" data-act="homeTile" data-v="budget">예산 집행 전체 보기</button><button type="button" class="hm-link" data-act="expAudit">지출 점검</button></div></section>`;
  }
  HOME_ACTS.homeBudView = (el, v) => { homeBudView = v === 'left' ? 'left' : 'rate'; if (typeof homePartialRefresh === 'function') homeMorph('.hmx-bar i', 'width', '--w', homePartialRefresh); };
  HOME_ACTS.homeBudOpen = el => {
    const p = el && el.dataset && el.dataset.p; if (!p) return;
    budgetSetMode('detail');
    if (go('budget') === false) return;
    HOME_ACTS.bOpen({dataset: {p, f: el.dataset.f || ''}});
  };

  // 잔여 연차: 남은 연차를 고리 한가운데에, 유형별 남은 날과 사용을 고리 조각과 범례로, 월별 사용을 막대로 보여 준다.
  const LV_COLOR = {basic: 'var(--accent)', reward: 'var(--ok)', change: 'var(--lv-change)', used: 'var(--line2)'};
  function homeLeaveHtml(d) {
    if (!d.loaded || typeof R.homeLeaveRing !== 'function') return '';
    const lv = d.leaveInfo, ring = R.homeLeaveRing(lv);
    const head = `<div class="hm-card-h"><h3 class="hm-card-k hm-today-k">잔여 연차 현황</h3><button type="button" class="hm-link" data-act="homeTile" data-v="leave">근태·연차 열기</button></div>`;
    if (!lv || !ring.ok) return `<section class="hm-card hmx-card hmx-leave" aria-label="잔여 연차 현황">${head}<div class="hm-empty">${d.dataWhy === 'expired' ? '로그인이 끝나 연차 현황을 확인할 수 없습니다. 다시 로그인한 뒤 확인하세요.' : typeof R.leaveUngranted === 'function' && R.leaveUngranted(lv) ? `${esc(lv.year || '')}년 연차가 그룹웨어에 아직 부여되지 않았습니다. 잔여 연차가 0일이라는 뜻이 아닙니다.` : `${d.dataWhy === 'error' ? '그룹웨어에서 자료를 받지 못해 ' : ''}연차 현황을 확인할 수 없습니다. 그룹웨어를 새로 고친 뒤 다시 확인하세요.`}</div></section>`;
    const C = 2 * Math.PI * 48;
    const arcs = ring.segs.map(s => { const len = Math.max(0, s.pct / 100 * C - (ring.segs.length > 1 ? 2 : 0)); return `<circle class="hmx-arc" data-k="${s.key}" cx="60" cy="60" r="48" fill="none" stroke="${LV_COLOR[s.key]}" stroke-width="12" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-(s.from / 100 * C) - 1).toFixed(2)}" transform="rotate(-90 60 60)"><title>${esc(s.label + ' ' + fmtDays(s.days))}</title></circle>`; }).join('');
    const legend = ring.segs.map(s => `<li><button type="button" class="hmx-lg" data-k="${s.key}" data-act="homeTile" data-v="leave" aria-label="${esc(s.label + ' ' + fmtDays(s.days))}"><i style="background:${LV_COLOR[s.key]}" aria-hidden="true"></i><span>${esc(s.label)}</span><b>${esc(fmtDays(s.days))}</b></button></li>`).join('');
    const mo = typeof R.homeLeaveMonths === 'function' ? R.homeLeaveMonths(lv.history, lv.year, today(), (typeof R.kstNow === 'function' ? (k => String(k.hh).padStart(2, '0') + String(k.mm).padStart(2, '0'))(R.kstNow(new Date())) : '')) : {months: [], any: false, next: null, max: 1};
    if (!mo.next && typeof attUpcoming === 'function') mo.next = attUpcoming(lv).find(u => u && u.approved && u.days != null && String(u.start) >= today().replace(/-/g, '')) || null; // 올해 원장에 없는 다음 해 휴가
    const nx = mo.next ? (() => { const s = mo.next.start, dt = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))); return `다음 휴가 <b>${+s.slice(4, 6)}/${+s.slice(6, 8)}(${WD[dt.getUTCDay()]})</b> ${esc(mo.next.kind)} ${esc(fmtDays(mo.next.days))}`; })() : '';
    const notes = [nx, ring.pending > 0 ? `결재 중 <b>${esc(fmtDays(ring.pending))}</b> · 승인되면 잔여 연차에서 빠집니다` : '', ring.typed ? '' : '유형별 잔여는 확인하지 못해 합계만 보여 드립니다', typeof welfareText === 'function' && welfareText(lv) ? `${welfareText(lv) === '복지휴가 확인 불가' ? '' : '연차와 별도 '}<b>${esc(welfareText(lv))}</b>` : ''].filter(Boolean);
    return `<section class="hm-card hmx-card hmx-leave" aria-label="잔여 연차 현황">${head}<div class="hmx-lv"><div class="hmx-ring" role="img" aria-label="${esc(`잔여 연차 ${fmtDays(ring.remaining)}, 올해 부여 ${fmtDays(ring.granted)} 중 ${ring.usedRate}% 사용`)}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="48" fill="none" stroke="var(--soft)" stroke-width="12"/>${arcs}</svg><div class="hmx-ring-c"><b>${esc(fmtDays(ring.remaining))}</b><span>잔여 연차</span></div></div><ul class="hmx-lgl">${legend}<li class="hmx-lg-t"><span>올해 부여</span><b>${esc(fmtDays(ring.granted))}</b></li></ul></div>${notes.length ? `<div class="hmx-notes">${notes.map(n => `<span>${n}</span>`).join('')}</div>` : ''}</section>`;
  }
