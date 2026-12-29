// GW 비서 · 정책 동향의 부천 지역 지표와 예산(v1.279, 2026-12-30 사용자 요청 '필요한 공공데이터를 충분히 확보')
// 값은 공개 원문을 읽어 대조한 집계표(R.POLICY_BC_STATS·R.POLICY_BC_BUDGET)이고 실시간 조회가 아니다. 기준 시점·모집단·출처를 값 옆에 늘 함께 보인다.
// 계산은 R.policyBcStats·R.policyBcBudget(policy-model.mjs). 새 자료가 나올 때가 지나면 '새 자료 확인 필요'를 붙인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const polLsOld = on => (on ? ' <span class="bdg todo">새 자료 확인 필요</span>' : '');
  const polLsVal = (v, x) => v.toLocaleString('ko-KR', {minimumFractionDigits: x.dec, maximumFractionDigits: x.dec}) + x.unit;
  function polLsCard(x) {
    const max = x.unit === '%' ? 100 : Math.max(x.f || 0, x.m || 0, 1), bar = (name, v, cls) => `<span class="pol-ls-b"><span>${esc(name)}</span><span class="pol-ls-t" aria-hidden="true"><i class="${esc(cls)}" style="--w:${esc((v / max * 100).toFixed(1))}%"></i></span><b>${esc(polLsVal(v, x))}</b></span>`;
    const say = `부천시 ${x.label} ${polLsVal(x.val, x)}${x.f ? `(여성 ${polLsVal(x.f, x)}, 남성 ${polLsVal(x.m, x)})` : ''}, ${x.at}`;
    return `<li class="pol-ls-c"><h4>${esc(x.label)}${polLsOld(x.stale)}</h4><p class="pol-ls-v"><b>${esc(polLsVal(x.val, x))}</b> <span class="muted">${esc(x.at)} · ${esc(x.prevAt)}보다 ${esc(x.diffText)}</span></p>${x.f ? `<div class="pol-ls-bs">${bar('여성', x.f, 'f')}${bar('남성', x.m, 'm')}</div>` : ''}<p class="muted pol-ls-n">${esc(x.pop)}. ${esc(x.note)}.</p><div class="acts"><a class="pol-link" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.src)}${ic('ext')}</a>${polPin('통계', x.src, say, '', x.url, x.pop)}</div></li>`;
  }
  function polLsBudget(c, b, own) {
    const won = v => Math.round(v / 1000).toLocaleString('ko-KR'), sgn = v => (v > 0 ? '+' : v < 0 ? '-' : '') + won(Math.abs(v));
    const row = r => `<tr class="${r.ours ? 'on' : ''}"><th scope="row">${r.ours ? '<span class="bdg check">재단</span> ' : ''}${esc(r.n)}${r.old ? `<span class="muted pol-st-why">${esc(b.prev)}년 이름 '${esc(r.old)}' · 범위가 달라 증감을 적지 않습니다</span>` : ''}</th><td>${esc(r.d)}</td><td class="num">${esc(won(r.now))}</td><td class="num">${esc(won(r.was))}</td><td class="num">${r.diff === null ? '–' : `${esc(sgn(r.diff))}<span class="muted"> (${r.pct > 0 ? '+' : ''}${esc(r.pct.toFixed(1))}%)</span>`}</td><td class="num">${esc(r.pg)}쪽</td></tr>`;
    return `<details class="pol-ff-b" ${c.p.budOpen ? 'open' : ''}><summary data-act="polBudOpen">부천시 ${esc(b.year)}년 ${esc(b.stage)} <span class="muted">재단 출연금 ${esc(won(b.sum.now))}백만원(두 항목 합)${own ? ' · 이 주제의 주요 사업' : ''}</span>${polLsOld(b.stale)}</summary><div class="pol-tbl-w"><table class="pol-tbl pol-bud" aria-label="${esc(`부천시 ${b.year}년 ${b.stage} 주요 사업`)}"><thead><tr><th scope="col">사업</th><th scope="col">부서</th><th scope="col" class="num">${esc(b.year)}년(백만원)</th><th scope="col" class="num">${esc(b.prev)}년(백만원)</th><th scope="col" class="num">증감</th><th scope="col" class="num">원문</th></tr></thead><tbody>${b.rows.map(row).join('')}</tbody></table></div><p class="muted pol-note">두 해 모두 ${esc(b.stage)}(당초) 일반회계 기준이며 추경·결산은 섞지 않았습니다. <a class="pol-link" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">세출예산사업명세서 원문${ic('ext')}</a> · ${esc(R.policyDateText(b.at))} 확인</p></details>`;
  }
  // 이 주제에 맞는 지표도 주요 사업도 없으면 구역을 만들지 않는다.
  function polLocalStat(c) {
    const id = c.topic.id, stats = R.policyBcStats(id, c.t8), b = R.policyBcBudget(id, c.t8), own = b.rows.some(r => !r.ours);
    if (!stats.length && !own) return '';
    return `<section class="pol-ls" aria-labelledby="polLsH"><h3 class="pol-ff-s" id="polLsH">부천 지표 <span>공개 통계를 옮긴 집계표 · 값마다 기준 시점이 다릅니다</span></h3>${stats.length ? `<ul class="pol-ls-g">${stats.map(polLsCard).join('')}</ul>` : ''}${polLsBudget(c, b, own)}</section>`;
  }
  HOME_ACTS.polBudOpen = el => { const d = el.closest('details'); if (d) policyState().budOpen = !d.open; };
