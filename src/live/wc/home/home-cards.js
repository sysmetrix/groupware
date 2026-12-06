// GW 비서 · 홈 카드 2종 (v1.47): 내 담당사업 예산 집행률(왼쪽), 잔여 연차 현황(오른쪽)
// 계산은 R.homeBudgetCards · R.homeLeaveRing · R.homeLeaveMonths(home-model.mjs)에 있고 여기서는 그리기만 한다.
// 홈은 새로 조회하지 않는다: 수집기가 이미 읽은 관심 사업 예산과 개인연차현황만 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 예산 카드의 보기 방식: 'rate' = 집행률, 'left' = 남은 예산. 홈을 다시 그려도 유지한다(이 화면 안에서만).
  let homeBudView = 'rate';
  function homeBudgetHtml(d) {
    if (!d.loaded || typeof R.homeBudgetCards !== 'function') return '';
    if (d.budgetUnknown) return `<section class="hm-card hmx-card hmx-budget" aria-label="내 담당사업 예산 집행률"><h3 class="hm-card-k">내 담당사업 예산 집행률</h3><p class="hmx-note">예산 자료를 확인하지 못했습니다. 담당사업 유무와 집행률은 미확인입니다.</p><button type="button" class="hm-link" data-act="homeTile" data-v="budget">예산 집행 열기</button></section>`;
    const nameOf = p => (typeof bmName === 'function' ? bmName(p) : '');
    const v = R.homeBudgetCards(d.budgetProjects, d.elapsedPct, nameOf);
    const money = typeof R.homeMoneyShort === 'function' ? R.homeMoneyShort : x => String(x);
    const head = `<div class="hm-card-h"><h3 class="hm-card-k hm-today-k">내 담당사업 예산 집행률</h3>${v.empty ? '' : `<div class="hmx-seg" role="group" aria-label="보기 방식">${[['rate', '집행률'], ['left', '남은 예산']].map(([k, n]) => `<button type="button" class="${homeBudView === k ? 'on' : ''}" aria-pressed="${homeBudView === k}" data-act="homeBudView" data-v="${k}">${n}</button>`).join('')}</div>`}</div>`;
    if (v.empty) return `<section class="hm-card hmx-card hmx-budget" aria-label="내 담당사업 예산 집행률">${head}<div class="hmx-empty"><p>아직 내 담당사업이 없습니다. 예산 집행의 재단 전체에서 맡은 사업에 별을 누르면 여기서 집행률을 바로 봅니다.</p><div class="hmx-foot"><button type="button" class="ch-btn ch-btn-ghost" data-act="homeTile" data-v="budget">예산 집행 열기</button><button type="button" class="ch-btn ch-btn-ghost" data-act="openPay">지출결의 준비</button></div></div></section>`;
    const el = v.elapsed;
    const leftView = homeBudView === 'left', base = el === null ? null : leftView ? +(100 - el).toFixed(1) : el, basis = leftView ? '올해 남은 기간' : '올해 경과';
    const mark = el === null ? '' : `<b class="hmx-el" style="left:${Math.min(100, Math.max(0, base))}%" title="${basis} ${base}%"></b>`;
    const t = v.total;
    const sum = t ? `<div class="hmx-sum hmx-s-${t.gap !== null && t.gap >= 10 ? 'fast' : t.gap !== null && t.gap <= (v.slowGap ?? -35) ? 'slow' : 'ok'}"><div class="hmx-big"><b>${homeBudView === 'left' ? esc(money(t.left)) : esc(pct(t.rate).replace('%', '')) + '<small>%</small>'}</b><span>${homeBudView === 'left' ? `남은 예산 · 합계 ${esc(money(t.budget))} 중` : `합계 집행률 · ${esc(money(t.executed))} / ${esc(money(t.budget))}`}</span></div><span class="hmx-bar hmx-bar-lg" aria-hidden="true"><i style="--w:${homeBudView === 'left' ? Math.max(0, 100 - t.rate) : Math.min(100, t.rate)}%"></i>${mark}</span>${el === null ? '' : `<div class="hmx-note">${basis} ${esc(String(base))}%${t.gap === null ? '' : ` · ${Math.abs(t.gap)}%p ${leftView ? (t.gap >= 0 ? '잔액 비율 낮음' : '잔액 비율 높음') : t.gap >= 0 ? '앞서 집행' : '덜 집행'}`}</div>`}</div>` : '<div class="hmx-note">읽힌 사업 예산이 없어 합계를 낼 수 없습니다.</div>';
    const row = x => {
      if (x.state === 'error') return `<li><button type="button" class="hmx-bi hmx-s-error" data-act="homeBudOpen" data-p="${esc(x.project)}" data-f="${esc(x.filter)}" aria-label="${esc(x.name + ', ' + x.label)}"><span class="hmx-bn">${esc(x.name)}</span><span class="hmx-bv">${esc(x.label)}</span><span class="hmx-bs">${esc(x.tip)}</span></button></li>`;
      const showLeft = homeBudView === 'left';
      const val = showLeft ? money(x.left) : pct(x.rate);
      const w = showLeft ? Math.max(0, 100 - x.rate) : Math.min(100, x.rate);
      const sub = showLeft ? `예산 ${money(x.budget)} · 집행 ${money(x.executed)} (${pct(x.rate)})` : `집행 ${money(x.executed)} / 예산 ${money(x.budget)} · 남은 ${money(x.left)}`;
      const aria = `${x.name}, 집행률 ${pct(x.rate)}, 예산 ${money(x.budget)} 중 ${money(x.executed)} 집행, 남은 예산 ${money(x.left)}${x.tip ? ', ' + x.tip : ''}, ${x.label}. 누르면 사업 상세`;
      return `<li><button type="button" class="hmx-bi hmx-s-${x.state}" data-act="homeBudOpen" data-p="${esc(x.project)}" data-f="${esc(x.filter)}" title="${esc(x.tip)}" aria-label="${esc(aria)}"><span class="hmx-bn">${esc(x.name)}</span><span class="hmx-bv">${esc(val)}</span><span class="hmx-bar" aria-hidden="true"><i style="--w:${w}%"></i>${mark}</span><span class="hmx-bs">${esc(sub)}${x.state === 'ok' ? '' : `<em class="hmx-tag">${esc(x.label)}</em>`}</span></button></li>`;
    };
    const ea = typeof exaHomeCount === 'function' ? exaHomeCount() : null;
    const card = ea && (ea.decide || ea.todo) ? `<div class="hmx-note">지출 점검: 먼저 판단할 일 ${ea.decide}건 · 바로 할 수 있는 일 ${ea.todo}건 <button type="button" class="hm-link" data-act="expAudit">보기</button></div>` : d.cardOpen > 0 ? `<div class="hmx-note">이번 달 결의 전 카드 사용 ${d.cardOpen}건이 있습니다.</div>` : '';
    const fail = v.failed ? `<div class="hmx-note hmx-warn">${v.failed}개 사업은 읽지 못했거나 예산이 0원이라 합계에서 뺐습니다.</div>` : '';
    return `<section class="hm-card hmx-card hmx-budget" aria-label="내 담당사업 예산 집행률">${head}${sum}<ul class="hmx-bl">${v.items.map(row).join('')}</ul>${fail}${card}<div class="hmx-foot"><button type="button" class="hm-link" data-act="homeTile" data-v="budget">예산 집행 전체 보기</button><button type="button" class="hm-link" data-act="openPay">지출결의 준비</button><button type="button" class="hm-link" data-act="expAudit">지출 점검</button></div></section>`;
  }
  HOME_ACTS.homeBudView = (el, v) => { homeBudView = v === 'left' ? 'left' : 'rate'; if (typeof homePartialRefresh === 'function') homePartialRefresh(); };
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
    if (!lv || !ring.ok) return `<section class="hm-card hmx-card hmx-leave" aria-label="잔여 연차 현황">${head}<div class="hm-empty">연차 현황을 확인할 수 없습니다. 그룹웨어를 새로 고친 뒤 다시 확인하세요.</div></section>`;
    const C = 2 * Math.PI * 48;
    const arcs = ring.segs.map(s => { const len = Math.max(0, s.pct / 100 * C - (ring.segs.length > 1 ? 2 : 0)); return `<circle class="hmx-arc" data-k="${s.key}" cx="60" cy="60" r="48" fill="none" stroke="${LV_COLOR[s.key]}" stroke-width="12" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-(s.from / 100 * C) - 1).toFixed(2)}" transform="rotate(-90 60 60)"><title>${esc(s.label + ' ' + fmtDays(s.days))}</title></circle>`; }).join('');
    const legend = ring.segs.map(s => `<li><button type="button" class="hmx-lg" data-k="${s.key}" data-act="homeTile" data-v="leave" aria-label="${esc(s.label + ' ' + fmtDays(s.days))}"><i style="background:${LV_COLOR[s.key]}" aria-hidden="true"></i><span>${esc(s.label)}</span><b>${esc(fmtDays(s.days))}</b></button></li>`).join('');
    const mo = typeof R.homeLeaveMonths === 'function' ? R.homeLeaveMonths(lv.history, lv.year, today()) : {months: [], any: false, next: null, max: 1};
    const curM = Number(today().slice(5, 7));
    const bars = mo.any ? `<div class="hmx-mo" role="group" aria-label="월별 휴가 사용"><div class="hmx-mo-b">${mo.months.map(x => {
      const tot = x.done + x.planned + x.pending, tip = `${x.m}월 ` + (tot ? [x.done && `사용 ${fmtDays(x.done)}`, x.planned && `예정 ${fmtDays(x.planned)}`, x.pending && `결재 중 ${fmtDays(x.pending)}`].filter(Boolean).join(' · ') : '사용 없음');
      const h = v => (v / mo.max * 100).toFixed(1);
      return `<button type="button" class="hmx-m${x.m === curM ? ' now' : ''}" data-act="homeTile" data-v="leave" title="${esc(tip)}" aria-label="${esc(tip)}"><span class="hmx-m-c">${x.pending ? `<i class="p" style="height:${h(x.pending)}%"></i>` : ''}${x.planned ? `<i class="f" style="height:${h(x.planned)}%"></i>` : ''}${x.done ? `<i class="d" style="height:${h(x.done)}%"></i>` : ''}</span><span class="hmx-m-n">${x.m}</span></button>`;
    }).join('')}</div></div>` : '';
    const nx = mo.next ? (() => { const s = mo.next.start, dt = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))); return `다음 휴가 <b>${+s.slice(4, 6)}/${+s.slice(6, 8)}(${WD[dt.getUTCDay()]})</b> ${esc(mo.next.kind)} ${esc(fmtDays(mo.next.days))}`; })() : '';
    const notes = [nx, ring.pending > 0 ? `결재 중 <b>${esc(fmtDays(ring.pending))}</b>는 승인되면 남은 연차에서 빠집니다` : '', ring.typed ? '' : '유형별 잔여는 확인하지 못해 합계만 보여 드립니다'].filter(Boolean);
    return `<section class="hm-card hmx-card hmx-leave" aria-label="잔여 연차 현황">${head}<div class="hmx-lv"><div class="hmx-ring" role="img" aria-label="${esc(`남은 연차 ${fmtDays(ring.remaining)}, 올해 부여 ${fmtDays(ring.granted)} 중 ${ring.usedRate}% 사용`)}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="48" fill="none" stroke="var(--soft)" stroke-width="12"/>${arcs}</svg><div class="hmx-ring-c"><b>${esc(fmtDays(ring.remaining))}</b><span>남은 연차</span></div></div><ul class="hmx-lgl">${legend}<li class="hmx-lg-t"><span>올해 부여</span><b>${esc(fmtDays(ring.granted))}</b></li></ul></div>${bars}${notes.length ? `<div class="hmx-notes">${notes.map(n => `<span>${n}</span>`).join('')}</div>` : ''}<div class="hmx-foot"><button type="button" class="ch-btn ch-btn-ghost" data-act="quickAtt" data-t="leave">휴가 신청 준비</button></div></section>`;
  }
