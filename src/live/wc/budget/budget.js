// GW 비서 · 예산 집행 (재단 사업·과목 조회, 관심 사업, 결의 내역, 월별 집행)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. schedule/calendar-budget.js에서 나눔(R1, 2026-12-05).
  // ----- 예산 집행 (customizable: pick any foundation project & subject, pin to my list) -----
const bRateBudget = (executed, budget) => typeof R === 'object' && R && typeof R.budgetRate === 'function' ? R.budgetRate(executed, budget) : (budget > 0 ? executed / budget * 100 : 0); // 집행률 표시(모델이 없는 조각 시험에서는 원래 계산)
  // 보고 있는 회계연도. 0이면 올해(그룹웨어 기본). 예산 화면을 떠나면 늘 올해로 읽는다(할 일의 예산 연결이 지난해 과목을 잡지 않게).
  const budgetYear = () => (typeof S === 'object' && S && S.view === 'budget' && S.budget && Number(S.budget.year)) || 0;
  const budgetYearArg = () => (budgetYear() ? {year: budgetYear()} : {});
  const budgetThisYear = () => Number(R.kstNow(new Date()).y);
  function budgetYearHtml() {
    if (typeof R !== 'object' || !R || typeof R.kstNow !== 'function') return '';
    const y = budgetThisYear(), cur = budgetYear() || y;
    return `<span class="seg bd-year" role="group" aria-label="회계연도">${[y, y - 1, y - 2].map(v => `<button type="button" class="${v === cur ? 'on' : ''}" data-act="bYearGo" data-v="${v}" aria-pressed="${v === cur}">${v}년</button>`).join('')}</span>`;
  }
  function budgetYearSet(v) {
    const b = S.budget, y = Number(v), now = budgetThisYear();
    if (!Number.isInteger(y) || y < now - 2 || y > now) return;
    budgetYearReset(y === now ? 0 : y);
    renderMain(); root.querySelector(`.bd-year [data-v="${y}"]`)?.focus();
  }
  function budgetYearReset(y) {
    const b = S.budget;
    if (typeof budgetPlanForget === 'function') budgetPlanForget();
    b.forceAll = true; b.allAsOf = ''; b.refreshInvalidationPending = false;
    b.year = y; b.seq = (b.seq || 0) + 1; b.allReq = (b.allReq || 0) + 1; b.mreq = (b.mreq || 0) + 1;
    Object.assign(b, {table: null, full: null, ledger: null, monthly: null, prevAll: null, prevErr: '', prevBusy: 0, prevReq: (b.prevReq || 0) + 1, pendingLedger: '', all: null, allRecs: null, allErr: '', allBusy: false, monthlyBusy: false, busy: false, month: '', budgetTab: 'subjects'});
  }
  const budgetNoData = y => `<div class="empty" role="status"><div class="ill">${ic('alert')}</div><b>${esc(y)}년 예산 자료가 아직 그룹웨어에 없습니다</b>0원이라는 뜻이 아닙니다. 예산이 등록되면 여기에 보입니다.<div class="acts u-jc-center">${(go => `<button type="button" class="btn primary" data-act="bYearGo" data-v="${go}">${go}년 보기</button>`)(Number(y) === budgetThisYear() ? Number(y) - 1 : budgetThisYear())}</div></div>`;
  const bKey = (p, f) => `${p}|${f || ''}`;
  const isPinned = (p, f) => S.settings.budget.some(x => x && x.project === p && (x.filter || '') === (f || ''));
  // 별 단추: 단위사업·세목을 내 사업에 넣고 뺀다. h·hn은 세목이 든 단위사업의 코드와 이름(세목일 때만).
  function budgetPinBtn({project, code, name, h = '', hn = ''}, text = false) {
    const on = isPinned(project, code), nm = String(name || code).replace(/^[○●·\s]+/, ''), tip = on ? '내 사업에서 제외' : '내 사업에 추가';
    return `<button type="button" class="btn sm bd-pin ${on ? 'on' : 'ghost'}" data-act="bPin" data-p="${esc(project)}" data-f="${esc(code)}" data-l="${esc(nm)}"${h ? ` data-h="${esc(h)}" data-hn="${esc(String(hn).replace(/^[○●·\s]+/, ''))}"` : ''} aria-pressed="${on}" title="${tip}" aria-label="${esc(nm)} ${tip}">${ic('star')}${text ? (on ? '내 사업' : '내 사업에 추가') : ''}</button>`;
  }
  // 예실대비 줄 하나의 별. 세목이면 어느 단위사업의 것인지 함께 담는다.
  function budgetRowPin(project, r, rows, text) {
    const h = typeof R === 'object' && R && typeof R.budgetHangOf === 'function' ? R.budgetHangOf(r) : '';
    return budgetPinBtn({project, code: r.code, name: r.name, h, hn: h ? ((rows || []).find(x => x.code === h) || {}).name || '' : ''}, text);
  }
  function ledgerView(b) {
    const query = (b.ledgerQuery || '').trim().toLocaleLowerCase();
    const rows = (b.ledger?.rows || []).map((row, index) => ({row, index})).filter(({row}) =>
      (!b.month || String(row.date || '').slice(4, 6) === b.month) &&
      (!query || [row.name, row.desc, row.docNo, row.writer, row.slip, row.amount].some(v => String(v ?? '').toLocaleLowerCase().includes(query))));
    const sort = b.ledgerSort || 'dateDesc';
    rows.sort((a, c) => {
      const av = sort.startsWith('amount') ? Number(a.row.amount) || 0 : String(a.row.date || '');
      const cv = sort.startsWith('amount') ? Number(c.row.amount) || 0 : String(c.row.date || '');
      return (av < cv ? -1 : av > cv ? 1 : 0) * (sort.endsWith('Desc') ? -1 : 1) || a.index - c.index;
    });
    return rows;
  }
  // 집행 계획을 세울 수 있는 때: 올해 자료를 보고 있고 회계마감 전. 마감일을 셈하지 못하면 예전처럼 열어 둔다.
  const budgetPlanOpen = () => { if (typeof budgetYear === 'function' && budgetYear()) return false; const d = typeof bmDeadline === 'function' ? bmDeadline() : null; return !d || d.phase !== 'past'; };
  function vBudget() {
    // v1.18: 하위 탭 [내 사업 한눈에] [사업 상세] [재단 전체]. 이 함수는 '사업 상세'를 그린다(54번 조각).
    if (typeof budgetMode === 'function') { const m = budgetMode(); if (m === 'mine') return vBudgetMine(); if (m === 'all') return vBudgetAll(); if (m === 'card' && typeof vBudgetCard === 'function') return vBudgetCard(); if (m === 'etax' && typeof vBudgetEtax === 'function') return vBudgetEtax(); }
    const b = S.budget, t = b.table, full = b.full, el = S.a.budget.elapsedPct;
    const pinned = S.settings.budget;
    const curPin = pinned.find(p => p && p.project === b.project && (p.filter || '') === (b.filter || ''));
    const curCat = (b.catalog || []).find(p => p.project === b.project);
    const subjRow = full && full.rows && full.rows.find(r => r.code === b.filter);
    const curName = (subjRow && subjRow.name) || (curPin && curPin.label) || (curCat && curCat.name) || b.project;
    // v1.25.1: 잔액 0은 '전액 집행'(보통 도장). 판정은 R.budgetFlag 한 곳(54번 조각 재단 전체 표와 같은 기준).
    const flag = r => { const f = typeof R === 'object' && R && typeof R.budgetFlag === 'function' ? R.budgetFlag(r, el) : null; return f ? `<span class="bdg ${f.tone}">${esc(f.label)}</span>` : ''; };
    const rows = t && !t.error ? t.rows : [];
    const searching = typeof budgetMode === 'function' ? false : !!(b.q || '').trim(); // v1.18: 과목 검색은 '재단 전체' 탭으로 옮김
    const head = b.filter ? rows.find(r => r.code === b.filter) : (t && t.total ? {...t.total, code: rows[0]?.code, name: (curCat && curCat.name) || t.label || t.project} : null);
    const summary = head ? (() => { return `<section class="box budget-summary" aria-label="집행 현황 요약"><b>${esc(head.name)}</b><div class="budget-metrics"><div><span>총예산</span><strong>${won(head.budget)}원</strong></div><div><span>집행액</span><strong>${won(head.executed)}원</strong></div><div><span>잔액</span><strong>${won(head.balance)}원</strong></div><div><span>집행률</span><strong>${budgetRowPct(head)}</strong></div></div>${typeof bmDeadlineHtml === 'function' && typeof bmDeadline === 'function' ? typeof budgetYear === 'function' && budgetYear() ? '' : bmDeadlineHtml(bmDeadline()) : ''}${typeof budgetPlanOpen !== 'function' || budgetPlanOpen() ? '<p class="budget-chart-note">연말까지의 집행 계획은 [집행 계획·예상]에서 확인합니다.</p>' : ''}</section>`; })() : '';
    const leaves = rows.filter(r => r.level === '세');
    const leafShort = shortLabels(leaves.map(r => r.name));
    const ledger = b.ledger;
    const monthly = b.filter && b.monthly && b.monthly.code === b.filter ? b.monthly : null;
    const monthChart = !b.filter ? '<div class="card2 budget-chart bm-empty"><div class="ct">월별 집행</div><p class="budget-chart-note">사업 전체 월별 합계는 확인할 수 없어 조회하지 않습니다. 단위사업을 선택해 주세요.</p></div>' : monthly ? (() => {
      // 집행이 없는 달은 그룹웨어가 그 과목 줄을 아예 주지 않는다. 다른 과목 줄은 왔으면(read > 0) 조회 실패가 아니라 0원이다.
      const monthVal = m => { if (m.error) return null; const r = (m.rows || []).find(x => x.code === monthly.code); return r && Number.isFinite(r.executed) ? r.executed : !r && m.read > 0 ? 0 : null; };
      const vals = monthly.months.map(monthVal);
      const max = Math.max(1, ...vals.filter(v => v !== null && Number.isFinite(v)).map(Math.abs));
      const failed = vals.filter(v => v === null).length;
      // 작년 같은 달: 막대 위에 점선 눈금, 아래 한 줄에 끝난 달까지의 누계 비교
      const pv = monthly.prev && Array.isArray(monthly.prev.months) ? monthly.prev.months.map(monthVal) : null;
      const maxAll = pv ? Math.max(max, ...pv.filter(v => v !== null && Number.isFinite(v)).map(Math.abs)) : max;
      const nowP = typeof R === 'object' && R && typeof R.kstNow === 'function' ? R.kstNow(new Date()) : null;
      const upTo = nowP && String(b.table && b.table.year) === String(nowP.y) ? nowP.m - 1 : 12;
      const yoy = pv && upTo >= 1 && typeof R.budgetYoY === 'function' ? R.budgetYoY(vals, pv, upTo) : null;
      const pastY = typeof budgetYear === 'function' ? budgetYear() : 0, curL = pastY ? `${pastY}년` : '올해', prevL = pastY ? `${pastY - 1}년` : '작년'; // 지난 회계연도를 볼 때는 연도로 적는다
      const yoyNote = yoy ? ` · ${yoy.upTo}월 말 누계 ${curL} ${won(yoy.cur)}원 · ${prevL} ${won(yoy.prev)}원(${prevL}의 ${Math.round(yoy.ratio * 100)}%)` : pv && upTo >= 1 ? ` · ${prevL} 같은 달 비교는 일부 달을 읽지 못해 생략` : '';
      return `<div class="card2 budget-chart"><div class="ct"><span>월별 집행</span></div><p class="budget-chart-note">월별 집행액 · 절댓값 기준 막대 높이, 음수는 환입·취소로 별도 표시. 점선은 ${prevL} 같은 달입니다. 선택하면 해당 월의 전체 결의 내역을 봅니다.${yoyNote}${failed ? ` · ${failed}개월 조회 실패 또는 선택 사업 합계 확인 불가` : ''}</p><div class="budget-months">${vals.map((v, i) => { const month = String(i + 1).padStart(2, '0'); return v === null ? `<div class="budget-month failed" aria-label="${i + 1}월 조회 실패 또는 선택 사업 합계 확인 불가"><span class="budget-month-plot"><span>?</span></span><span>${i + 1}월</span></div>` : `<button type="button" class="budget-month" data-act="budgetMonth" data-v="${month}" aria-pressed="${b.month === month}" title="${i + 1}월 집행 ${won(v)}원${pv && pv[i] !== null ? ` · ${prevL} ${won(pv[i])}원` : ''}" aria-label="${i + 1}월 집행 ${won(v)}원${pv && pv[i] !== null ? `, ${prevL} 같은 달 ${won(pv[i])}원` : ''}, 결의 내역 보기"><span class="budget-month-plot" aria-hidden="true"><span class="budget-month-bar" style="height:${Math.min(100, Math.abs(Number(v) || 0) / maxAll * 100)}%;${v < 0 ? 'background:var(--hi);border:2px dashed currentColor' : ''}"></span>${pv && pv[i] !== null && pv[i] > 0 ? `<span class="budget-month-prev" style="bottom:${Math.min(100, pv[i] / maxAll * 100)}%"></span>` : ''}</span><span>${i + 1}월</span><span class="budget-month-value">${won(v)}원${v < 0 ? ' (환입·취소)' : ''}</span></button>`; }).join('')}</div></div>`;
    })() : (b.monthlyBusy ? '<div class="card2 budget-chart bm-empty"><div class="ct">월별 집행</div><p class="muted"><span class="spin"></span> 월별 집행을 조회 중…</p></div>' : `<div class="card2 budget-chart bm-empty"><div class="ct">월별 집행</div><p class="budget-chart-note">1~12월 집행액을 확인합니다.</p><div class="acts"><button class="btn sm" data-act="loadMonthly">${ic('chart')}월별 집행 불러오기</button></div></div>`);
    function hasRate() { return typeof R === 'object' && R && typeof R.budgetRate === 'function'; } // 모델이 없는 조각 시험에서는 받은 rate를 쓴다
    function budgetRowPct(r) {
      return !hasRate() ? pct(r.rate) : r.budget > 0 ? pct(bRateBudget(r.executed, r.budget)) : '-'; // 예산이 0원이면 비율을 낼 수 없다
    }
    // 정렬용은 반올림 전 값. 예산 없이 집행만 있으면 맨 위.
    const rawRate = r => !hasRate() ? Number(r.rate) || 0 : r.budget > 0 ? r.executed / r.budget : r.executed > 0 ? Number.MAX_VALUE : 0;
    const barW = r => !hasRate() || r.budget > 0 ? Math.min(100, Math.max(0, hasRate() ? bRateBudget(r.executed, r.budget) : Number(r.rate) || 0)) : r.executed > 0 ? 100 : 0;
    const barChart = leaves.length ? (() => {
      const sort = ['executed', 'rate', 'balance', 'name'].includes(b.chartSort) ? b.chartSort : 'executed';
      const ranked = leaves.map((r, i) => ({r, i})).sort((a, c) => (sort === 'name' ? String(a.r.name).localeCompare(String(c.r.name), 'ko') : (sort === 'rate' ? rawRate(c.r) - rawRate(a.r) : (Number(c.r[sort]) || 0) - (Number(a.r[sort]) || 0))) || a.i - c.i);
      const bars = items => items.map(({r, i}) => `<div class="budget-bar-item"><button type="button" class="budget-bar-row" data-act="ledger" data-code="${esc(r.code)}" aria-label="${esc(r.name)} (${esc(r.code)} · ${i + 1}), 집행률 ${budgetRowPct(r)}, 집행 ${won(r.executed)}원, 잔액 ${won(r.balance)}원, 결의 내역 보기"><span class="budget-bar-label">${esc(leafShort[i])} <span class="muted">(${esc(r.code)} · ${i + 1})</span> <span class="budget-detail-link">결의 내역 보기 ›</span></span><span class="budget-bar-track" aria-hidden="true"><span class="budget-bar-fill ${r.balance < 0 ? 'over' : ''}" style="width:${barW(r)}%"></span></span><span class="budget-bar-rate">${budgetRowPct(r)}</span><span class="budget-bar-amount">집행 ${won(r.executed)}원 · 잔액 ${won(r.balance)}원</span></button>${typeof budgetRowPin === 'function' ? budgetRowPin(b.project, r, full && full.rows) : ''}</div>`).join('');
      const all = ranked.length > 12;
      return `<div class="card2 budget-chart"><div class="ct"><span>세목별 집행률</span></div><label for="budgetChartSort">세목 정렬</label> <select id="budgetChartSort" class="f">${[['executed', '집행액 높은 순'], ['rate', '집행률 높은 순'], ['balance', '잔액 높은 순'], ['name', '세목명 순']].map(([value, label]) => `<option value="${value}" ${sort === value ? 'selected' : ''}>${label}</option>`).join('')}</select><p class="budget-chart-note">막대: 예산 대비 집행률(100%까지 표시). 연말에 몰아 집행하는 사업이 많아 집행률이 낮다고 지연은 아닙니다.</p>${all ? `<p class="budget-chart-note">상위 12개 / 전체 ${ranked.length}개</p><div class="budget-bars-top">${bars(ranked.slice(0, 12))}</div><details class="budget-bars"><summary>나머지 ${ranked.length - 12}개 보기 / 접기</summary><div class="budget-bars-all">${bars(ranked.slice(12))}</div></details>` : `<p class="budget-chart-note">전체 ${ranked.length}개</p>${bars(ranked)}`}</div>`;
    })() : '';
    const lrows = ledgerView(b);
    const ledgerPages = Math.max(1, Math.ceil(lrows.length / 50));
    const ledgerPage = Math.min(ledgerPages, Math.max(1, Number(b.ledgerPage) || 1));
    const multiLedger = ledger && ledger.bgtCd === '__ALL';
    // Subject tree of the chosen project (관·항·목) so the user can pick by name without knowing codes.
    const subjs = full && full.rows ? full.rows.filter(r => ['관', '항'].includes(r.level) && r.budget > 0) : [];
    const pinChips = pinned.map((p, i) => {
      if (!p || typeof p.project !== 'string' || !p.project.trim()) return '';
      const on = p.project === b.project && (p.filter || '') === (b.filter || '');
      return `<span class="chip ${on ? 'on' : ''}"><button type="button" class="btn sm ghost" data-act="bPick" data-p="${esc(p.project)}" data-f="${esc(p.filter || '')}" title="${esc(p.project + (p.filter ? ' · ' + p.filter : ''))}">${ic('star')}${esc(p.filter && p.label === '전략경영실운영' && p.filter === '노121' ? '젠더유스 거버넌스운영' : (p.label || p.filter || p.project))}</button><button class="btn sm ghost icon" style="height:24px;width:24px;margin-left:2px" data-act="bUnpin" data-i="${i}" title="내 관심 사업에서 제외" aria-label="${esc((p.label || p.filter || p.project) + ' 관심 사업에서 제외')}">${ic('x')}</button></span>`;
    }).join('');
    const picker = b.pickOpen && !searching ? `<div class="card2" style="margin-bottom:14px"><div class="ct"><span>사업·단위사업 고르기</span><button class="btn sm ghost" data-act="bTogglePick">${ic('x')}닫기</button></div>
<div class="bar"><label class="muted">기관·부서 사업</label><select class="f" id="bCatProj" aria-label="기관·부서 사업">${(b.catalog || [{project: b.project, name: curName}]).map(p => `<option value="${esc(p.project)}" ${p.project === b.project ? 'selected' : ''}>${esc(p.name)} (${esc(p.project)})</option>`).join('')}</select>${b.catalogErr && !b.catalog ? '<span class="muted" role="status">사업 목록을 불러오지 못해 지금 사업만 보입니다. 새로고침하면 다시 시도합니다.</span>' : ''}
<button class="btn sm ${!b.filter ? 'primary' : ''}" data-act="bPick" data-p="${esc(b.project)}" data-f="">이 사업 전체 보기</button>
${isPinned(b.project, '') ? '' : `<button class="btn sm" data-act="bPin" data-p="${esc(b.project)}" data-f="" data-l="${esc((curCat && curCat.name) || b.project)}">${ic('plus')}사업 전체를 내 목록에 추가</button>`}</div>
<div class="bar"><label for="bPickFilter">단위사업 찾기</label><input class="inp grow" id="bPickFilter" placeholder="사업명 또는 코드로 찾기" autocomplete="off"></div><div class="muted u-mb-6px">단위사업 이름을 누르면 조회하고, 별 버튼으로 관심 사업에 저장합니다.</div>
${subjs.length ? `<table><caption>예산 사업 및 집행 현황</caption><tr><th scope="col">단위사업</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">잔액</th><th scope="col" class="num">집행률</th><th scope="col"></th></tr>${subjs.map(r => { const pin = isPinned(b.project, r.code); return `<tr data-budget-picker-row data-search="${esc((r.name + ' ' + r.code).toLowerCase())}" class="${r.level === '관' ? 'lv-관' : 'click'} ${b.filter === r.code ? 'sel' : ''}" ><td>${r.level === '항' ? `<button class="btn sm ghost" data-act="bPick" data-p="${esc(b.project)}" data-f="${esc(r.code)}">↳ ${esc(r.name)} <span class="muted">${esc(r.code)}</span></button>` : `${esc(r.name)} <span class="muted">${esc(r.code)}</span>`}</td><td class="num">${won(r.budget)}</td><td class="num">${won(r.executed)}</td><td class="num">${won(r.balance)}</td><td class="num">${budgetRowPct(r)}</td><td class="nowrap">${r.level === '항' ? `<button class="btn sm ${pin ? 'on' : 'ghost'}" data-act="bPin" data-p="${esc(b.project)}" data-f="${esc(r.code)}" data-l="${esc(r.name)}" aria-label="${esc(r.name)} ${pin ? '관심 사업에서 제외' : '관심 사업에 추가'}">${ic('star')}${pin ? '저장됨' : '저장'}</button>` : ''}</td></tr>`; }).join('')}</table>` : '<p><span class="spin"></span> 과목 목록을 불러오는 중…</p>'}</div>` : '';
    return `${pgh('예산 집행', '', `${typeof budgetYearHtml === 'function' ? budgetYearHtml() : ''}${t && !t.error && (t.rows || []).length && !['ledger', 'plan'].includes(b.budgetTab) && typeof bmExportBtns === 'function' ? bmExportBtns() : ''}<button class="btn sm" data-act="bDetailReload" ${b.busy ? 'disabled' : ''}>${ic('refresh')}다시 조회</button>`)}${typeof budgetModeTabs === 'function' ? budgetModeTabs() + budgetDetailHead(curName) : `<div class="bar"><span class="muted">내 관심 사업</span>${pinChips}</div>`}
${!searching ? `<div class="bar" role="group" aria-label="예산 화면">${segBar('보기', 'budgetTab', [['subjects', '예산 과목'], ['ledger', '결의 내역'], ...(typeof budgetYear === 'function' && budgetYear() ? [] : [['plan', '집행 계획·예상']])], ['ledger', 'plan'].includes(b.budgetTab) ? b.budgetTab : 'subjects')}</div>` : ''}
${t && t.error ? `<div class="box errb">${esc(t.message)}</div>` : ''}${t && !t.error && !b.busy && !(t.rows || []).length && !t.total && typeof budgetNoData === 'function' ? budgetNoData(t.year || budgetYear() || budgetThisYear()) : ''}${t && !t.error && !b.busy && b.filter && !(t.rows || []).length && (t.rowCount > 0 || t.total) ? `<div class="box warn" role="status">${esc(t.year || '')}년 예산에 이 ${curPin && curPin.h ? '세목' : '단위사업'}(${esc(b.filter)})이 없습니다. 위 사업 칸의 ‘재단 전체에서 고르기’에서 다시 골라 주세요.</div>` : ''}
<p class="muted" role="status" title="자료 세대 ${esc(t && t.generation != null ? t.generation : b.generation || 0)} · 전체 새로고침 시 예산도 다시 조회합니다">회계연도 ${esc(t && t.year || '확인 전')} · ${t && t.asOf ? esc((d => isNaN(d) ? String(t.asOf) : d.toLocaleString('ko-KR', {timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}) + ' 조회')(new Date(t.asOf))) : '아직 조회하지 않음'}</p>
${searching ? (b.all && (b.forceAll || b.allBusy) && typeof budgetRefreshStatus === 'function' ? `<p>${budgetRefreshStatus(b.all.at || b.allAsOf, b.allErr)}</p>` : '') + budgetHitsHtml(b, flag) : ''}
${!searching && b.budgetTab === 'plan' ? (typeof bpView === 'function' ? bpView(b) : '') : ''}
${t && !t.error && !searching && (t.total || (t.rows || []).length) && !['ledger', 'plan'].includes(b.budgetTab) ? `${summary}${leaves.length || !b.filter ? `<div class="cards budget-cards u-mt-12px">${barChart}${monthChart}</div>` : ''}
<details class="budget-subjects"><summary>예산 과목표 전체 보기 / 접기 (${rows.length}개)</summary><p class="bm-unit">(단위: 원)</p><table><tr><th scope="col">과목</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">잔액</th><th scope="col" class="num">집행률</th><th scope="col"></th></tr>${rows.map(r => `<tr class="lv-${esc(r.level)} ${r.level === '세' || (!b.filter && r.level === '항') ? 'click' : ''} ${ledger && ledger.bgtCd === r.code ? 'sel' : ''}" ${r.level === '세' ? `tabindex="0" role="button" data-budget-key data-act="ledger" data-code="${esc(r.code)}"` : !b.filter && r.level === '항' ? `tabindex="0" role="button" data-budget-key data-act="bPick" data-p="${esc(b.project)}" data-f="${esc(r.code)}"` : ''}><td title="과목 코드 ${esc(r.code)}">${esc(String(r.name).replace(/^[○●·\s]+/, ''))} ${flag(r)}</td><td class="num">${won(r.budget)}</td><td class="num">${won(r.executed)}</td><td class="num">${won(r.balance)}</td><td class="num">${budgetRowPct(r)}<div class="rate"><i class="${r.balance < 0 ? 'over' : ''}" style="width:${barW(r)}%"></i></div></td><td class="nowrap">${r.level === '세' || (!b.filter && r.level === '항') ? budgetRowPin(b.project, r, full && full.rows) : ''}</td></tr>`).join('')}</table></details>
${leaves.length > 1 ? `<p><button class="btn" data-act="ledgerAll">${esc(head ? head.name : '')} 전체 결의 내역 보기 (세목 ${leaves.length}개)</button></p>` : ''}
${t.total ? `<p class="muted">참고: ${esc((curCat && curCat.name) || t.project)} 전체(인건비 포함) 예산 ${won(t.total.budget)}원 · 집행 ${won(t.total.executed)}원 · ${budgetRowPct(t.total)}</p>` : t.totalError ? '<p class="err">사업 전체 금액은 조회하지 못했습니다.</p>' : ''}` : (b.busy ? `<div class="list">${'<div class="sk row"></div>'.repeat(5)}</div>` : '')}
${!searching && b.budgetTab === 'ledger' ? (ledger ? `<h3>결의 내역 · ${esc(ledger.name || ledger.bgtCd)} <span class="muted">${ledger.rows ? `${lrows.length}건 / 전체 ${ledger.rows.length}건` : ''}</span>${ledger.rows ? ` <button class="btn sm" data-act="csvLedger">${ic('down')}필터 결과 CSV</button>` : ''}${(r => r ? ' ' + budgetRowPin(b.project, r, full && full.rows, true) : '')(!multiLedger && ledger.bgtCd !== b.filter && leaves.find(r => r.code === ledger.bgtCd))}</h3>${ledger.error ? `<p class="err">${esc(ledger.error)}</p>` : ledger.rows ? `<div class="bar" role="group" aria-label="결의 월 선택">${[['', '전체'], ...Array.from({length: 12}, (_, i) => [String(i + 1).padStart(2, '0'), `${i + 1}월`])].map(([value, label]) => `<button class="btn sm ${b.month === value || (!b.month && !value) ? 'primary' : ''}" data-act="ledgerMonth" data-v="${value}" aria-pressed="${String((b.month || '') === value)}">${label}</button>`).join('')}</div>
<div class="bar"><label for="ledgerQuery">결의 검색</label><input class="inp grow" id="ledgerQuery" value="${esc(b.ledgerQuery || '')}" placeholder="적요, 세목, 문서번호, 작성자, 전표, 금액"><button class="btn sm" data-act="ledgerSearch">검색</button><button class="btn sm" data-act="ledgerSearchClear">지우기</button><span class="muted">정렬</span>${[['dateDesc', '최신순'], ['dateAsc', '오래된순'], ['amountDesc', '금액 높은순'], ['amountAsc', '금액 낮은순']].map(([value, label]) => `<button class="btn sm ${(b.ledgerSort || 'dateDesc') === value ? 'primary' : ''}" data-act="ledgerSort" data-v="${value}" aria-pressed="${String((b.ledgerSort || 'dateDesc') === value)}">${label}</button>`).join('')}</div>
<div class="ledger-scroll" role="region" aria-label="결의 내역 표" tabindex="0"><table class="ledger-table"><tr><th scope="col">결의일</th>${multiLedger ? '<th scope="col" class="ledger-subject">세목</th>' : ''}<th scope="col">적요</th><th scope="col" class="num">금액(원)</th><th scope="col">문서번호</th><th scope="col">작성</th><th scope="col">전표</th></tr>${lrows.slice((ledgerPage - 1) * 50, ledgerPage * 50).map(({row: r, index}) => `<tr><td class="nowrap">${esc(ymd8(r.date))}</td>${multiLedger ? `<td class="muted">${esc(String(r.name || '').replace(/^○\s*/, '').slice(0, 18))}</td>` : ''}<td><button class="btn sm ghost" data-act="ledgerRow" data-i="${index}" aria-label="${esc(r.desc || '결의')} 상세 보기">${esc(r.desc || '결의 상세 보기')}</button></td><td class="num">${won(r.amount)}</td><td class="nowrap">${r.docNo ? `<button class="btn sm ghost" data-act="findDocNo" data-no="${esc(r.docNo)}" data-t="${esc(r.desc || '')}" data-date="${esc(r.date || '')}" title="결재문서 바로 찾아 열기">${esc(r.docNo)}</button>` : ''}</td><td class="nowrap">${esc(r.writer)}</td><td class="nowrap muted">${esc(r.slip)}</td></tr>`).join('')}<tr class="lv-관"><td colspan="${multiLedger ? 3 : 2}">필터 결과 합계 <span class="muted">(연간 ${esc(ledger.check)})</span></td><td class="num">${won(lrows.reduce((s, {row}) => s + (Number(row.amount) || 0), 0))}</td><td colspan="3"></td></tr></table></div>${!lrows.length ? '<p class="muted">조건에 맞는 결의가 없습니다.</p>' : ''}<div class="bar" aria-label="결의 페이지"><button class="btn sm" data-act="ledgerPage" data-v="${ledgerPage - 1}" ${ledgerPage <= 1 ? 'disabled' : ''}>이전</button><span>${ledgerPage} / ${ledgerPages}쪽 · 페이지당 50건</span><button class="btn sm" data-act="ledgerPage" data-v="${ledgerPage + 1}" ${ledgerPage >= ledgerPages ? 'disabled' : ''}>다음</button></div>` : '<p><span class="spin"></span></p>'}` : '<p class="muted">예산 과목에서 세목을 선택하거나 전체 결의를 불러오세요.</p><button class="btn sm" data-act="ledgerAll">전체 결의 불러오기</button>') : ''}`;
  }
  // 모든 사업에서 찾은 과목 결과(검색어가 있을 때 현재 사업 표 대신 보여 준다)
  function budgetHitsHtml(b, flag) {
    if (!b.all && !b.allErr) return '<p><span class="spin"></span> 모든 사업의 과목을 조회 중… (처음 한 번만 오래 걸립니다)</p>';
    if (!b.all) return '<div class="box errb">과목 목록을 조회하지 못했습니다: ' + esc(b.allErr) + ' <button class="btn sm" data-act="bSearchRetry">다시 시도</button></div>';
    const res = R.searchBudget(b.allRecs || [], b.q);
    const fails = (b.all.projects || []).filter(p => p.error).map(p => p.name || p.project);
    const warn = (fails.length ? '<div class="box warn">일부 사업을 조회하지 못했습니다: ' + esc(fails.join(', ')) + ' <button class="btn sm" data-act="bSearchRetry">다시 시도</button></div>' : '') + (b.all.emptyError ? '<div class="box warn">예산 배정이 없는 과목은 조회하지 못했습니다. <button class="btn sm" data-act="bSearchRetry">다시 시도</button></div>' : '');
    if (!res.rows.length) return warn + '<div class="box">“' + esc(b.q) + '” 과 맞는 과목이 없습니다. 단어를 줄여 보세요(예: 여비, 시간외, 회의).</div>';
    const note = res.mode === 'any' ? '입력한 단어를 모두 가진 과목이 없어, 일부 단어만 맞는 과목을 보여 줍니다.' : res.literal < res.total ? '입력한 말과 비슷한 과목(예: 출장 → 여비)도 함께 찾았습니다.' : '';
    const live = res.rows.filter(r => !r.empty), idle = res.rows.filter(r => r.empty);
    const tr = r => '<tr class="click" tabindex="0" role="button" data-budget-key data-act="bHit" data-p="' + esc(r.project) + '" data-h="' + esc(r.hang) + '" data-code="' + esc(r.code) + '" data-lv="' + esc(r.level) + '" data-x="' + r.executed + '"' + (r.empty ? ' data-empty="1"' : '') + '><td>' + (r.projectName ? esc(r.projectName) : '<span class="muted">공통 과목표</span>') + '</td><td><div class="muted u-fs-13px">' + esc(r.trail.join(' › ')) + '</div>' + esc(r.name) + ' <span class="muted">' + esc(r.level) + ' ' + esc(r.code) + '</span> ' + (r.empty ? '' : flag(r)) + '</td><td class="num">' + (r.empty ? '-' : won(r.budget)) + '</td><td class="num">' + (r.empty ? '-' : won(r.executed)) + '</td><td class="num">' + (r.empty ? '-' : won(r.balance)) + '</td><td class="num">' + (r.empty || !(r.budget > 0) ? '-' : pct(bRateBudget(r.executed, r.budget))) + '</td><td class="nowrap">' + (!r.empty && ['항', '세'].includes(r.level) ? budgetPinBtn({project: r.project, code: r.code, name: r.name, h: r.level === '세' ? r.hang : '', hn: r.trail[1] || ''}) : '') + '</td></tr>';
    const head = '<tr><th scope="col">사업</th><th scope="col">과목</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">잔액</th><th scope="col" class="num">집행률</th><th scope="col"></th></tr>';
    return warn + '<h3>모든 사업에서 찾은 과목 <span class="muted">“' + esc(b.q) + '” ' + res.total + '건' + (res.total > res.rows.length ? ' (위 ' + res.rows.length + '건만 표시)' : '') + ' · 누르면 그 사업의 결의 내역으로 이동</span></h3>' + (note ? '<p class="muted">' + esc(note) + '</p>' : '')
      + (live.length ? '<p class="bm-unit">(단위: 원)</p><table>' + head + live.map(tr).join('') + '</table>' : '<p class="muted">예산이나 집행이 있는 과목은 없습니다.</p>')
      + (idle.length ? '<h3>예산 배정 없음 <span class="muted">' + (typeof budgetYear === 'function' && budgetYear() ? budgetYear() + '년' : '올해') + ' 예산·집행이 모두 0원인 과목 ' + idle.length + '건 (공통 과목표)</span></h3><table>' + head + idle.map(tr).join('') + '</table>' : '');
  }
  async function loadBudgetAll(force) {
    const b = S.budget;
    if (!force && (b.allBusy || (b.all && !b.forceAll))) return;
    const keep = !force && !!b.all && (typeof budgetWithinRefreshWindow !== 'function' || budgetWithinRefreshWindow(b.all.at || b.allAsOf));
    force = !!force || !!b.forceAll;
    const req = b.allReq = (b.allReq || 0) + 1, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = () => S.budget === b && req === b.allReq && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    b.allBusy = true; b.allErr = ''; if (force && !keep) { b.all = null; b.allRecs = null; b.allAsOf = ''; }
    const showing = () => S.view === 'budget' && (b.mode === 'all' || !!b.q?.trim());
    if (!keep && showing()) renderMain();
    try {
      const all = await GW.budgetAll({year: (typeof budgetYear === 'function' && budgetYear()) || b.table?.year, force});
      if (!valid()) return;
      if (keep && b.all && (all.emptyError || all.projects?.some(p => p.error))) throw new Error('일부 과목 미조회');
      b.allRecs = R.budgetRecords(all); b.all = all; b.forceAll = false; b.allAsOf = new Date().toISOString();
    } catch (e) { if (!valid()) return; b.allErr = String(e.message || e); }
    if (!valid()) return;
    b.allBusy = false; if (showing()) renderMain();
  }
  function budgetQuery() { const b = S.budget; if ((b.q || '').trim() && (!b.all || b.forceAll) && !b.allBusy && GW.budgetAll) loadBudgetAll(); renderMain(); }
  // 빠른 메뉴의 '최근'에서 다시 열기. 그때 보던 회계연도로 맞춘다.
  function budgetRecall(p, f, y) {
    open('budget');
    if (!S.open || S.view !== 'budget') return;
    Object.assign(S.budget, {mode: 'detail', project: p, filter: f || '', pendingLedger: ''}); // 연도를 바꾸면 화면을 다시 그리므로 사업을 먼저 정한다
    const year = y || budgetThisYear();
    if ((Number(S.budget.year) || budgetThisYear()) !== year) budgetYearSet(year);
    loadBudget();
  }
  async function loadBudget() {
    if (typeof flowRemember === 'function' && S.budget.project) {
      const {project:p,filter:f} = S.budget, y = budgetYear() || budgetThisYear(); // 해가 바뀐 뒤에도 그때 보던 연도를 연다
      const label = S.settings.budget?.find(r => r.project === p && (r.filter || '') === (f || ''))?.label;
      flowRemember('budget:' + p + ':' + (f || '') + '#' + y, y + '년 예산 · ' + (label || f || p), () => budgetRecall(p, f, y));
    }
    const b = S.budget, seq = ++b.seq, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = () => S.budget === b && seq === b.seq && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    b.busy = true; b.table = null;
    const yearArg = typeof budgetYearArg === 'function' ? budgetYearArg() : {}; // 읽는 사이 화면을 떠나도 고른 회계연도로 읽는다
    if (b.full && b.full.project !== b.project) b.full = null;
    if (b.mode !== 'all') b.q = ''; // 재단 전체에서 찾던 말은 뒤에서 자료를 읽는 동안에도 둔다
    if (b.keep && b.keep.l !== b.pendingLedger) b.keep = null;
    b.ledgerQuery = ''; b.ledgerPage = 1; b.budgetTab = b.budgetTab === 'plan' ? 'plan' : 'subjects';
    b.ledger = null; b.monthly = null; b.month = ''; b.monthlyBusy = false; b.mreq = (b.mreq || 0) + 1;
    if (S.view === 'budget') renderMain();
    if (!b.catalog) {
      try { const catalog = await GW.budgetCatalog(); if (!valid()) return; b.catalog = catalog; b.catalogErr = false; } catch { if (valid()) b.catalogErr = true; }
      if (!valid()) return;
    }
    if (!b.project) {
      const p = (S.settings.budget || []).find(x => x && typeof x.project === 'string' && x.project.trim());
      if (p && p.project) {
        b.project = p.project; b.filter = p.filter || '';
      } else if (b.catalog && b.catalog.length) {
        // Find best match for user dept if available
        const myDept = (S.raw && S.raw.principal && S.raw.principal.deptName) || '';
        const match = myDept ? b.catalog.find(c => c.name.includes(myDept) || myDept.includes(c.name.replace(/운영$/, ''))) : null;
        const target = match || b.catalog[0];
        b.project = target.project; b.filter = '';
      } else {
        b.project = 'A201'; b.filter = '';
      }
    }
    const requestedProject = b.project;
    let full = b.full && b.full.project === b.project ? b.full : null;
    if (!full) { if (!valid()) return; try { full = await GW.budgetProject({project: b.project, filter: '', ...yearArg}); } catch (e) { full = {error: true, message: e.message}; } }
    if (!valid()) return;
    if (b.project !== requestedProject) { b.busy = false; loadBudget(); return; } // 읽는 사이 사업만 바뀌었으면 그 사업으로 다시 읽는다
    if (!full.error) full = {...full, asOf: full.asOf || new Date().toISOString(), generation: b.generation || 0};
    b.full = full;
    if (full.error) b.table = full;
    else {
      const rows = b.filter ? full.rows.filter(r => r.path.split('|').includes(b.filter)) : full.rows;
      b.table = {...full, filter: b.filter, rows};
    }
    b.busy = false; if (S.view === 'budget') renderMain();
    if (b.pendingLedger) { const pc = b.pendingLedger; b.pendingLedger = ''; if (!b.table || b.table.error) b.keep = null; else if (pc === '__ALL') loadLedgerAll(); else loadLedger(pc); }
    if (b.filter && b.table && !b.table.error && !b.monthly && !b.monthlyBusy && typeof loadMonthly === 'function') loadMonthly();
  }
  async function loadLedger(code) {
    const b = S.budget, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = () => S.budget === b && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    const row = b.table && b.table.rows.find(r => r.code === code);
    const seq = ++b.seq, end = typeof usageTask === 'function' ? usageTask('budget') : () => {};
    b.ledger = {bgtCd: code, name: row ? row.name : code, rows: null}; b.month = ''; b.ledgerQuery = ''; b.ledgerPage = 1; b.budgetTab = 'ledger';
    if (b.keep) budgetKeepApply(code);
    renderMain();
    let res;
    try { res = await GW.budgetLedger({project: b.project, bgtCd: code, year: b.table && b.table.year, gisu: b.table && b.table.gisu}); } catch (e) { res = {error: e.message}; }
    if (!valid() || seq !== b.seq || !b.ledger || b.ledger.bgtCd !== code) { end('quit'); return; }
    end(res.error ? 'fail' : row && res.checkSum !== row.executed ? 'unsure' : 'done'); // 집행액과 합계가 다르면 완료로 세지 않는다
    if (res.error) b.ledger.error = res.error;
    else { if (typeof contractNote === 'function') contractNote('budgetLedger', res); const ok = row ? res.checkSum === row.executed : null; Object.assign(b.ledger, {rows: res.rows, checkSum: res.checkSum, check: ok === null ? '합계' : ok ? `합계 ✓ 집행액 ${won(row.executed)}원과 일치` : `합계 ⚠ 집행액 ${won(row.executed)}원과 ${won(row.executed - res.checkSum)}원 차이`}); }
    if (S.view === 'budget') renderMain();
    if (b.keep) budgetKeepDone();
  }
  // All subjects under the selected 항 at once (예: 노121 → 26건), checked against the 항 total.
  async function loadLedgerAll() {
    const b = S.budget, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const validOwner = () => S.budget === b && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!validOwner()) return;
    const t = b.table;
    if (!t || t.error) return;
    const head = b.filter ? t.rows.find(r => r.code === b.filter) : t.total;
    const leaves = t.rows.filter(r => r.level === '세');
    const seq = ++b.seq, end = typeof usageTask === 'function' ? usageTask('budget') : () => {};
    b.ledger = {bgtCd: '__ALL', name: `${b.filter ? (head ? head.name : b.filter) : ((b.catalog || []).find(p => p.project === b.project)?.name || t.label || t.project)} 전체`, rows: null}; b.month = ''; b.ledgerQuery = ''; b.ledgerPage = 1; b.budgetTab = 'ledger';
    if (b.keep) budgetKeepApply('__ALL');
    renderMain();
    try {
      // 한 세목이 실패해도 나머지는 보여 주고, 실패한 세목은 따로 알린다
      const settled = await Promise.allSettled(leaves.map(async r => ({r, l: await GW.budgetLedger({project: b.project, bgtCd: r.code, year: t.year, gisu: t.gisu})})));
      if (!validOwner() || seq !== b.seq) { end('quit'); return; }
      const valid = s => s.status === 'fulfilled' && s.value.l && !s.value.l.error && Array.isArray(s.value.l.rows) && Number.isFinite(s.value.l.checkSum);
      const parts = settled.filter(valid).map(s => s.value);
      const failed = leaves.filter((r, i) => !valid(settled[i])).map(r => r.code);
      const rows = parts.flatMap(p => p.l.rows).sort((x, y) => x.date.localeCompare(y.date));
      const sum = rows.reduce((s, r) => s + r.amount, 0);
      const bad = parts.filter(p => p.l.checkSum !== p.r.executed);
      const target = head && Number.isFinite(head.executed) ? head.executed : null;
      end(!parts.length ? 'fail' : failed.length || bad.length || sum !== target ? 'unsure' : 'done');
      Object.assign(b.ledger, {rows, checkSum: sum, check: !leaves.length ? '⚠ 조회할 세목이 없어 대조할 수 없습니다' : failed.length ? `⚠ 일부만 읽음: 세목 ${failed.join(', ')} 조회 실패 · 읽은 합계 ${won(sum)}원${target === null ? ' (대조 기준 없음)' : ` (전체 ${won(target)}원)`}` : target === null ? `⚠ 대조 기준 없음 · 읽은 합계 ${won(sum)}원${bad.length ? ` · 확인 필요 세목 ${bad.map(p => p.r.code).join(', ')}` : ''}` : sum === target && !bad.length ? `합계 ✓ ${won(target)}원과 일치 (세목 ${parts.length}개, ${rows.length}건)` : `합계 ⚠ ${won(target)}원과 ${won(target - sum)}원 차이${bad.length ? ` · 확인 필요 세목 ${bad.map(p => p.r.code).join(', ')}` : ''}`});
    } catch (e) { end('fail'); if (validOwner() && seq === b.seq) b.ledger.error = e.message; }
    if (validOwner() && S.view === 'budget') renderMain();
    if (validOwner() && seq === b.seq && b.keep) budgetKeepDone();
  }
  async function loadMonthly() {
    const b = S.budget;
    if (!b.filter) { toast('사업 전체 월별 합계는 확인할 수 없어 조회하지 않습니다. 단위사업을 선택해 주세요.'); return; }
    const code = b.filter, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = () => S.budget === b && (typeof currentKey === 'undefined' || owner === currentKey) && (typeof getUserKey !== 'function' || getUserKey() === owner);
    if (!valid()) return;
    const req = (b.mreq = (b.mreq || 0) + 1), project = b.project;
    b.monthlyBusy = true; renderMain();
    let res = null;
    // v1.108.2: 작년 같은 달 곡선도 함께 읽는다(못 읽어도 올해 차트는 그대로, 기수는 collector가 해에서 계산).
    const yr = Number(b.table && b.table.year), prevP = Number.isFinite(yr) && yr > 2000 ? GW.budgetMonthly({project, code, year: yr - 1}).catch(() => null) : Promise.resolve(null);
    try { res = await GW.budgetMonthly({project, code, year: b.table && b.table.year, gisu: b.table && b.table.gisu}); res.code = code; res.prev = await prevP; } catch (e) { if (valid() && req === b.mreq) toast('월별 집행을 읽지 못했습니다: ' + e.message); }
    if (!valid() || req !== b.mreq) return; // 더 새 요청이 있으면 그쪽이 화면을 맡는다
    if (project !== b.project) { b.monthlyBusy = false; if (S.view === 'budget') renderMain(); return; } // 조회 중 사업을 바꾸면 이전 결과는 버린다
    if (res) b.monthly = res;
    b.monthlyBusy = false; if (S.view === 'budget') renderMain();
  }

