// GW 비서 · 흐름·보고 > 실적·현황 탭 (v1.269): 기간·범위(내 업무/우리 부서) 연동 인터랙티브 분석 + 검색 + 즉시 엑셀 + 보고서 담기.
// 홈·근태·결재와 중복되던 정적 카드 4종을 없애고, 기간별 추진 추이·사업/기록물철 비중·예산 요약만 검정+청록 톤으로 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  function reportDashFiltered(sum, w) {
    const f = w.filter || {};
    const bucketSet = f.bucket ? new Set((sum.buckets.find(b => b.id === f.bucket) || {}).itemIds || []) : null;
    if (typeof R.reportFilterItems === 'function') return R.reportFilterItems(sum.items, {bucketSet, project: f.project, kind: f.kind, q: f.q});
    const kw = String(f.q || '').trim().toLowerCase();
    return sum.items.filter(it => (!bucketSet || bucketSet.has(it.id)) && (!f.project || it.project === f.project) && (!f.kind || it.kind === f.kind) && (!kw || `${it.title} ${it.project} ${it.kind} ${it.docNo} ${it.from}`.toLowerCase().includes(kw)));
  }

  function reportDashListInner(sum, w) {
    const filtered = reportDashFiltered(sum, w);
    w.lastFiltered = filtered;
    const limit = w.showAll ? filtered.length : 40;
    const shown = filtered.slice(0, limit);
    if (!shown.length) return '<p class="muted">조건에 맞는 항목이 없습니다.</p>';
    const rows = shown.map(it => {
      const pinned = w.basket.has(it.id);
      return `<li class="rp-li">
        <div class="rp-li-main">${it.url ? `<button type="button" class="rp-li-link" data-act="rpOpenDoc" data-url="${esc(it.url)}" data-title="${esc(it.title)}"><b>${esc(it.title)}</b></button>` : `<b class="rp-li-t">${esc(it.title)}</b>`}
          <span class="rp-li-sub">${esc([it.date, it.kind, it.project !== it.kind ? it.project : '', it.docNo, it.from, it.status].filter(Boolean).join(' · '))}</span>
        </div>
        <button type="button" class="btn sm ${pinned ? 'primary' : ''}" data-act="rpBasketToggle" data-k="${esc(it.id)}" aria-pressed="${pinned}">${pinned ? '담김' : '담기'}</button>
      </li>`;
    }).join('');
    const more = filtered.length > 40
      ? `<div class="rp-more-bar"><span class="muted">${w.showAll ? `전체 ${filtered.length}건 표시 중` : `최근 40건만 표시합니다(전체 ${filtered.length}건)`}</span><button type="button" class="btn sm ghost" data-act="rpListMore">${w.showAll ? '40건만 보기' : `전체 ${filtered.length}건 보기`}</button></div>`
      : '';
    return `<ul class="rp-list">${rows}</ul>${more}`;
  }

  function reportDashSyncList() {
    const box = $('#rpListBody');
    if (!box || S.view !== 'overview') return false;
    const w = reportState(), {from, to} = w.range, c = w.cache;
    const todos = typeof TD === 'object' && TD && Array.isArray(TD.list) ? TD.list : [];
    const compName = typeof GW.context === 'function' ? (GW.context().compName || '') : '';
    const sum = R.reportPeriodSummary({docs: c.docs || [], receipts: c.receipts || [], todos, deptDocs: c.dept || [], scope: w.scope, from, to, compName});
    box.innerHTML = reportDashListInner(sum, w);
    const cnt = $('#rpListCnt'), n = (w.lastFiltered || []).length;
    if (cnt) cnt.textContent = `${n}건`;
    const clr = $('[data-act="rpFilterClear"]');
    const f = w.filter || {}, hasFilter = !!(f.bucket || f.project || f.kind || String(f.q || '').trim());
    if (clr) clr.hidden = !hasFilter;
    const xl = $('[data-act="rpDashXlsx"]'), addAll = $('[data-act="rpBasketAddShown"]');
    if (xl) xl.disabled = !n;
    if (addAll) { addAll.disabled = !n; addAll.textContent = `보이는 ${Math.min(n, 100)}건 담기`; }
    return true;
  }

  function vOverview() {
    const w = reportState(), {from, to} = w.range, c = w.cache, isDept = w.scope === 'dept';
    const yr = typeof R.kstNow === 'function' && R.kstNow(new Date()).m <= 2 ? ['lastyear', '지난해'] : ['year', '올해'];
    const presets = [['week', '이번 주'], ['last', '지난주'], ['month', '이번 달'], ['lastmonth', '지난달'], ['quarter', '이번 분기'], yr];
    const presetBar = typeof segBar === 'function' ? segBar('조회 기간', 'wkPreset', presets, w.preset) : `<div class="acts">${presets.map(([v, t]) => `<button type="button" class="btn sm" data-act="wkPreset" data-v="${v}" aria-pressed="${w.preset === v}">${t}</button>`).join('')}</div>`;
    const head = pgh('흐름·보고');
    const toolbar = `<div class="rp-bar">
      <div class="rp-bar-top">${segBar('보는 범위', 'rpScope', [['mine', '내 업무'], ['dept', '우리 부서']], w.scope)}${presetBar}</div>
      <div class="rp-dates">
        <div class="rp-date"><span class="muted">시작일</span>${typeof dateField === 'function' ? dateField('wkFrom', from, '시작일', {maxOf: 'wkTo'}) : `<input type="date" id="wkFrom" value="${esc(from)}" aria-label="시작일">`}</div>
        <div class="rp-date"><span class="muted">종료일</span>${typeof dateField === 'function' ? dateField('wkTo', to, '종료일', {minOf: 'wkFrom'}) : `<input type="date" id="wkTo" value="${esc(to)}" aria-label="종료일">`}</div>
        <button type="button" class="btn sm primary" data-act="rpReload" ${w.busy ? 'disabled' : ''}>${w.busy ? '읽는 중…' : '기간 조회'}</button>
        ${w.basket.size ? `<button type="button" class="btn sm primary" data-act="rpMakeFromBasket">담은 ${w.basket.size}건으로 보고서 만들기</button><button type="button" class="btn sm ghost" data-act="rpBasketClear">선택 비우기</button>` : `<button type="button" class="btn sm" data-act="rpToEditor">이 기간 보고서 작성</button>`}
      </div>
    </div>`;

    if (w.busy && !(isDept ? c.dept : c.docs)) {
      return `${head}${toolbar}<div class="list" aria-busy="true" aria-label="기간 실적 불러오는 중">${'<div class="sk row"></div>'.repeat(5)}</div>`;
    }
    const err = isDept ? c.deptErr : c.err;
    if (err && !(isDept ? c.dept : c.docs)) {
      return `${head}${toolbar}<div class="empty" role="alert"><b>${esc(err)}</b><div class="acts"><button type="button" class="btn primary" data-act="rpReload">다시 조회</button></div></div>`;
    }

    const todos = typeof TD === 'object' && TD && Array.isArray(TD.list) ? TD.list : [];
    const compName = typeof GW.context === 'function' ? (GW.context().compName || '') : '';
    const sum = R.reportPeriodSummary({docs: c.docs || [], receipts: c.receipts || [], todos, deptDocs: c.dept || [], scope: w.scope, from, to, compName});
    const budgetRows = isDept ? [] : reportCurrentBudgetRows();
    const notes = [
      `${from} ~ ${to}`,
      isDept ? `부서문서함 완료 ${sum.total}건` : `기안 ${sum.total}건 (결재완료 ${sum.done} · 진행 ${sum.going})`,
      isDept && sum.skippedPrivate ? `근태 신청 ${sum.skippedPrivate}건 제외(개인 사정)` : '',
      !isDept && sum.personalN ? `근태 신청 ${sum.personalN}건 제외` : '',
      !isDept && sum.receiptN ? `접수 처리 ${sum.receiptN}건` : '',
      !isDept && sum.todoDoneN ? `완료 할 일 ${sum.todoDoneN}건` : '',
      !isDept && c.partial ? '상신 1,000건 상한 도달(일부 누락 가능)' : '',
      isDept && c.deptPartial ? '부서문서 최근 일부만 읽음' : '',
    ].filter(Boolean).join(' · ');

    // ① 기간별 추진 추이 막대 (클릭 시 해당 주/월로 목록 필터)
    const maxB = Math.max(1, ...sum.buckets.map(b => b.count));
    const granLabel = sum.gran === 'day' ? '일별' : sum.gran === 'week' ? '주별(월요일 시작)' : '월별';
    const trendHtml = sum.buckets.length
      ? `<section class="rp-panel" aria-labelledby="rpTrH"><div class="rp-ph"><h2 id="rpTrH">${isDept ? '기간별 부서 문서 추이' : '기간별 상신 추이'}</h2><span class="muted">${esc(granLabel)} · 막대를 누르면 아래 목록이 걸러집니다</span></div>
          <div class="rp-bars" role="group" aria-label="${esc(granLabel)} 건수">${sum.buckets.map(b => `<button type="button" class="rp-b${w.filter.bucket === b.id ? ' on' : ''}" data-act="rpFilterBucket" data-v="${esc(b.id)}" aria-pressed="${w.filter.bucket === b.id}" title="${esc(b.label + ' ' + b.count + '건')}"><b>${b.count || ''}</b><i style="height:${b.count ? Math.max(4, Math.round(52 * b.count / maxB)) : 2}px"></i><em>${esc(b.label)}</em></button>`).join('')}</div>
        </section>` : '';

    // ② 사업별·기록물철별 비중 가로 막대 (클릭 시 해당 사업 필터)
    const topProj = sum.projects.slice(0, 8), maxP = Math.max(1, ...topProj.map(p => p.count));
    const projHtml = `<section class="rp-panel" aria-labelledby="rpPrH"><div class="rp-ph"><h2 id="rpPrH">${isDept ? '기록물철·업무별 비중' : '사업별 추진 비중'}</h2><span class="muted">${sum.projects.length}개 · 누르면 해당 문서만 보기</span></div>
      ${topProj.length ? `<div class="rp-hbars">${topProj.map(p => `<button type="button" class="rp-hb${w.filter.project === p.key ? ' on' : ''}" data-act="rpFilterProj" data-v="${esc(p.key)}" aria-pressed="${w.filter.project === p.key}"><span class="rp-hbl" title="${esc(p.name)}">${esc(p.name)}</span><span class="rp-hbt" aria-hidden="true"><i style="width:${Math.round(100 * p.count / maxP)}%"></i></span><b>${p.count}건</b></button>`).join('')}</div>` : '<p class="muted">이 기간에 집계된 문서가 없습니다.</p>'}
      ${sum.kinds.length ? `<div class="rp-kinds" role="group" aria-label="문서 유형 필터">${sum.kinds.map(k => `<button type="button" class="chip${w.filter.kind === k.id ? ' on' : ''}" data-act="rpFilterKind" data-v="${esc(k.id)}" aria-pressed="${w.filter.kind === k.id}">${esc(k.label)} <b>${k.count}</b></button>`).join('')}</div>` : ''}
      ${isDept && sum.orgs.length ? `<div class="rp-orgs"><span class="muted">주요 관계 기관</span> ${sum.orgs.slice(0, 6).map(o => `<span class="rp-org-tag">${esc(o.name)} <b>${o.count}</b></span>`).join('')}</div>` : ''}
    </section>`;

    // ③ 관심 사업 예산 요약 (내 업무 모드 전용, 중복 차트 대신 간결한 한 줄 막대)
    const budgetHtml = !isDept && budgetRows.length
      ? `<section class="rp-panel rp-panel-wide" aria-labelledby="rpBgH"><div class="rp-ph"><h2 id="rpBgH">관심 사업 예산 집행</h2><span class="muted">예산·집행·잔액·집행률 · 누르면 예산 화면</span></div>
          <div class="rp-bgt-list">${budgetRows.slice(0, 6).map(b => `<button type="button" class="rp-bgt-row" data-act="goBudgetCode" data-v="${esc(b.code)}" data-p="${esc(b.project)}"><span class="rp-bgt-n">${esc(b.name)}</span><span class="rp-hbt" aria-hidden="true"><i class="${b.status === '예산 초과' ? 'over' : ''}" style="width:${Math.min(100, Math.max(0, b.rate))}%"></i></span><span class="rp-bgt-v"><b>${esc(b.rateText)}</b><small>잔액 ${won(b.balance)}원</small></span></button>`).join('')}</div>
        </section>` : '';

    // ④ 드릴다운 목록 + 키워드 검색 + 즉시 엑셀 + 보고서 담기
    const f = w.filter || {}, listBody = reportDashListInner(sum, w), filtered = w.lastFiltered || [];
    const hasFilter = !!(f.bucket || f.project || f.kind || String(f.q || '').trim());
    const activeLabel = [f.bucket && (sum.buckets.find(b => b.id === f.bucket) || {}).label, f.project, f.kind].filter(Boolean).join(' · ');
    const listHtml = `<section class="rp-panel rp-panel-wide" aria-labelledby="rpLsH">
      <div class="rp-ph"><h2 id="rpLsH">${activeLabel ? `${esc(activeLabel)} 목록` : '기간 실적 목록'} <span class="muted" id="rpListCnt">${filtered.length}건</span></h2>
        <div class="rp-list-ctl">
          <input type="search" id="rpSearch" class="inp rp-search" value="${esc(f.q || '')}" placeholder="제목·사업·문서번호 검색" aria-label="기간 실적 목록 검색" autocomplete="off">
          <button type="button" class="btn sm ghost" data-act="rpFilterClear"${hasFilter ? '' : ' hidden'}>필터 초기화</button>
          ${filtered.length ? `<button type="button" class="btn sm" data-act="rpDashXlsx">${typeof ic === 'function' ? ic('down') : ''}엑셀(XLSX)</button><button type="button" class="btn sm" data-act="rpBasketAddShown">보이는 ${Math.min(filtered.length, 100)}건 담기</button>` : ''}
        </div>
      </div>
      <div id="rpListBody">${listBody}</div>
    </section>`;

    return `${head}${toolbar}<p class="ov-line" role="status">${esc(notes)}${isDept ? ' · 직원별 처리 건수는 비교하지 않습니다.' : ''}</p><div class="rp-grid">${trendHtml}${projHtml}${budgetHtml}${listHtml}</div>`;
  }
