// GW 비서 · 예산 집행 메뉴 재설계 (v1.18): 하위 탭 [내 사업 한눈에] [사업 상세] [재단 전체]
// - 내 사업 한눈에: 내 관심 사업(항)을 한 표로. 예산·집행·집행률(경과선)·남은 계획·계획 반영 예상·계획 없는 잔액과 합계.
// - 사업 상세: 기존 예산 과목·결의 내역·집행 계획·예상(10·52번 조각). 위에는 사업 선택 칸 하나와 별(내 사업 추가·빼기)만 둔다.
// - 재단 전체: 모든 사업을 사업별로 접고 펴서 본다. 찾기·정렬·과목 검색, 단위사업마다 별·상세.
// - 카드 사용내역(v1.21): 결의 전 법인카드 사용을 미리 본다(56번 조각).
// - 세금계산서(v1.22): 결의 전 전자세금계산서를 미리 본다(58번 조각).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
const bRateHome = (executed, budget) => typeof R === 'object' && R && typeof R.budgetRate === 'function' ? R.budgetRate(executed, budget) : (budget > 0 ? executed / budget * 100 : 0); // 집행률 표시(모델이 없는 조각 시험에서는 원래 계산)

  // v1.25.2: open = 재단 전체에서 사용자가 펼친 사업(그 탭에 있는 동안만 기억, 다시 들어오면 모두 접힘)
  const BM = {loading: new Set(), sort: 'order', q: '', open: new Set(), ret: null, group: ''}; // ret: 목록에서 상세로 들어갈 때 기억하는 {mode, scroll, p}(돌아올 때 복원)
  const bmGroups = () => (Array.isArray(S.settings.budgetGroups) ? S.settings.budgetGroups : []).map(g => String(g || '').trim()).filter((g, i, a) => g && a.indexOf(g) === i);
  // 관심 사업 목록 정리: 사업 코드가 빈 항목·같은 항목 겹침을 없앤다(예전 설정 가져오기 등으로 빈 항목이 남아 있었음).
  function bmCleanPins() {
    try {
      const list = Array.isArray(S.settings.budget) ? S.settings.budget : [];
      const seen = new Set(), out = [];
      for (const p of list) {
        if (!p || typeof p.project !== 'string' || !/^[A-Za-z0-9가-힣]+$/.test(p.project.trim())) continue;
        const k = p.project.trim() + '|' + String(p.filter || '').trim();
        if (seen.has(k)) continue;
        seen.add(k); out.push({project: p.project.trim(), filter: String(p.filter || '').trim(), label: String(p.label || '').trim(), ...(p.group ? {group: String(p.group).trim()} : {})});
      }
      if (out.length !== list.length || out.some((p, i) => p.project !== list[i].project || p.filter !== (list[i].filter || '') || p.label !== (list[i].label || '') || (p.group || '') !== (list[i].group || ''))) { S.settings.budget = out; saveLocal(); }
    } catch (e) { logError('budget.pins', e.message); }
  }
  if (typeof S === 'object' && S && S.settings) bmCleanPins();
  const bmPins = () => (S.settings.budget || []).filter(p => p && p.project);
  const bmName = p => { const rows = typeof bpRows === 'function' ? bpRows(p.project, p.filter) : null; const r = rows && rows.find(x => x.code === p.filter); return (r && String(r.name).replace(/^[○●·\s]+/, '')) || p.label || p.filter || p.project; };
  function budgetMode() {
    const b = S.budget;
    if (!['mine', 'detail', 'all', 'card', 'etax'].includes(b.mode)) b.mode = bmPins().length ? 'mine' : 'all';
    return b.mode;
  }
  // v1.23: 탭 5개 → 3개. 사업 상세는 내 사업(또는 재단 전체)에서 사업을 눌러 들어가는 상세로, 카드 사용내역과 세금계산서는
  // '카드·세금계산서' 한 탭 안의 증빙 종류 눌림 버튼으로 합쳤다. 화면 모드 값(mine·detail·all·card·etax)과 처리기는 그대로다.
  function budgetModeTabs() {
    const m = budgetMode(), on = ids => ids.includes(m);
    const tab = (ids, label) => `<button role="tab" aria-selected="${on(ids)}" class="${on(ids) ? 'on' : ''}" data-act="bMode" data-v="${ids[0]}">${label}</button>`;
    const backTo = BM.ret ? BM.ret.mode : (bmPins().length ? 'mine' : 'all');
    const back = m === 'detail' ? `<button class="btn sm ghost" data-act="bMode" data-v="${backTo}">${ic('back')}${backTo === 'mine' ? '내 사업으로' : '재단 전체로'}</button><span class="muted bm-crumb">사업 상세</span>` : '';
    const evid = on(['card', 'etax']) ? `${segBar('증빙 종류', 'bMode', [['card', '카드 사용내역'], ['etax', '세금계산서']], m)}` : '';
    return `<div class="vtabs"><div class="seg" role="tablist" aria-label="예산 집행 보기">${tab(['mine', 'detail'], '내 사업')}${tab(['card', 'etax'], '카드·세금계산서')}${tab(['all'], '재단 전체')}</div>${evid}${back}</div>`;
  }
  const bmBar = (rate, plan, el) => `<span class="bm-bar" aria-hidden="true"><i class="ex" style="width:${Math.min(100, Math.max(0, rate))}%"></i>${plan > 0 ? `<i class="pl" style="width:${Math.min(100 - Math.min(100, Math.max(0, rate)), plan)}%"></i>` : ''}</span>`;
  // v1.107.1 회계마감(해마다 12/15): 올해 경과율 빨간 선 대신 마감까지 남은 영업일과 불용 위험을 보인다(판정은 budget-model.mjs).
  const bmDeadline = () => { if (typeof R !== 'object' || !R || typeof R.budgetDeadline !== 'function') return null; const p = R.kstNow(new Date()); return R.budgetDeadline(p, typeof R.workHoursKrHolidays === 'function' ? R.workHoursKrHolidays(`${p.y}0101`, `${p.y}1231`) : []); };
  const bmDeadlineHtml = dl => dl ? `<p class="bm-dl bm-dl-${dl.phase}" role="status"><b>${esc(dl.label)}</b>${dl.phase === 'inner' ? ' · 결재 중인 지출결의는 마감 전에 끝나야 합니다' : dl.phase === 'risk' ? ' · 계획 없는 잔액은 마감 뒤 불용됩니다' : dl.phase === 'past' ? ' · 이월 대상이 아닌 집행 잔액은 불용 처리됩니다' : ''}</p>` : '';
  // 사업 상세 위쪽: 사업 선택 칸과 별
  function budgetDetailHead(curName) {
    const b = S.budget, pins = bmPins();
    const cur = `${b.project}|${b.filter || ''}`, pinned = pins.some(p => `${p.project}|${p.filter || ''}` === cur);
    const opts = pins.map(p => `<option value="${esc(p.project + '|' + (p.filter || ''))}" ${`${p.project}|${p.filter || ''}` === cur ? 'selected' : ''}>${esc(bmName(p))}${p.filter ? '' : ' (사업 전체)'}</option>`).join('');
    return `<div class="bar bd-head"><label for="bSel" class="muted">사업</label><select class="inp bd-sel" id="bSel">${pinned ? '' : `<option value="${esc(cur)}" selected>${esc(curName || b.project)}</option>`}${opts}<option value="__all">재단 전체에서 고르기…</option></select><button class="btn sm ${pinned ? 'on' : ''}" data-act="bPin" data-p="${esc(b.project)}" data-f="${esc(b.filter || '')}" data-l="${esc(curName || '')}" aria-pressed="${pinned}">${ic('star')}${pinned ? '내 사업' : '내 사업에 추가'}</button>${b.busy ? '<span class="spin"></span>' : ''}</div>`;
  }

  // ---------- 내 사업 한눈에 ----------
  function bmEnsure() {
    const need = bmPins().filter(p => !BM.loading.has(bpKey(p.project, p.filter)) && !BP.err[bpKey(p.project, p.filter)] && (!BP.rows[bpKey(p.project, p.filter)] || !BP.ledger[bpKey(p.project, p.filter)]));
    if (!need.length) return;
    const keys = need.map(p => bpKey(p.project, p.filter)); // 읽는 동안 회계연도를 바꿔도 시작한 자료의 표시를 지운다
    for (const k of keys) BM.loading.add(k);
    Promise.all(need.map(p => bpLoadLedger(p.project, p.filter).catch(e => logError('bm.load', e.message)))).finally(() => {
      for (const k of keys) BM.loading.delete(k);
      if (S.view === 'budget' && budgetMode() === 'mine') renderMain();
    });
  }
  function vBudgetMine() {
    const allPins = bmPins(), groups = bmGroups(), el = S.a && S.a.budget ? S.a.budget.elapsedPct : null;
    if (BM.group && BM.group !== '__none' && !groups.includes(BM.group)) BM.group = '';
    const pins = !BM.group ? allPins : BM.group === '__none' ? allPins.filter(p => !p.group) : allPins.filter(p => p.group === BM.group);
    if (typeof TD === 'object' && !TD.list && !TD.busy && typeof todoLoad === 'function') todoLoad();
    bmEnsure();
    const rows = pins.map(p => { const k = bpKey(p.project, p.filter), loaded = !!BP.rows[k]; const c = loaded ? bpCompute(p.project, p.filter) : null; return {p, k, c, loading: BM.loading.has(k), err: BP.err[k]}; });
    const ready = bpPlansReady();
    // 자료가 없는 해(새해 초 등)는 0원이 아니라 '없음'이다. 사업 전체와 그 안의 단위사업을 함께 담았으면 합계에는 사업 전체만 넣는다(두 번 더하지 않게).
    for (const r of rows) r.none = !!r.c && Array.isArray(BP.rows[r.k]) && !BP.rows[r.k].length;
    const whole = new Set(pins.filter(p => !p.filter).map(p => p.project)), inWhole = r => !!r.p.filter && whole.has(r.p.project);
    const ok = rows.filter(r => r.c && r.c.f.budget && !inWhole(r)), dupN = rows.filter(r => r.c && r.c.f.budget && inWhole(r)).length;
    const sum = key => ok.reduce((s, r) => s + (r.c.f[key] || 0), 0);
    const T = {budget: sum('budget'), executed: sum('executed'), planned: sum('planned'), forecast: sum('forecast'), goal: sum('goal')};
    const rate = bRateHome(T.executed, T.budget), frate = bRateHome(T.forecast, T.budget);
    const head = pgh('예산 집행', allPins.length ? `내 사업 ${allPins.length}개` : '', `${budgetYearHtml()}<button class="btn sm" data-act="expAudit" title="결의할 카드·건의·품의를 모아 봅니다">${ic('wallet')}지출 점검</button><button class="btn sm" data-act="bMineReload">${ic('refresh')}다시 읽기</button><button class="btn sm" data-act="openUrl" data-url="${esc(S.a.budget.url)}" data-title="예실대비현황">${ic('ext')}예실대비현황</button>`);
    if (!allPins.length) return `${head}${budgetModeTabs()}<div class="empty"><div class="ill">${ic('star')}</div><b>아직 내 사업이 없습니다</b>재단 전체에서 맡은 단위사업에 별을 누르면 여기서 한눈에 봅니다.<div class="acts u-jc-center"><button class="btn primary" data-act="bMode" data-v="all">재단 전체 열기</button></div></div>`;
    const grpBar = `<div class="bar bm-grp-bar" role="group" aria-label="사업 그룹">${[['', '전체', allPins.length], ...(groups.length ? [['__none', '기본', allPins.filter(p => !p.group).length]] : []), ...groups.map(g => [g, g, allPins.filter(p => p.group === g).length])].map(([v, n, c]) => `<button type="button" class="chip ${BM.group === v ? 'on' : ''}" aria-pressed="${BM.group === v}" data-act="bmGrp" data-v="${esc(v)}">${esc(n)} <b>${c}</b></button>`).join('')}<button type="button" class="btn sm ghost" data-act="bmGrpAdd">${ic('plus')}그룹 추가</button>${BM.group && BM.group !== '__none' ? `<button type="button" class="btn sm ghost" data-act="bmGrpRename" data-v="${esc(BM.group)}">이름 변경</button><button type="button" class="btn sm ghost danger" data-act="bmGrpDel" data-v="${esc(BM.group)}">그룹 삭제</button>` : ''}</div>`;
    const grpSel = r => groups.length ? `<select class="inp bm-grp-sel" data-p="${esc(r.p.project)}" data-f="${esc(r.p.filter || '')}" aria-label="${esc(bmName(r.p))} 그룹"><option value="">기본</option>${groups.map(g => `<option value="${esc(g)}" ${r.p.group === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>` : '';
    const tr = r => {
      const name = bmName(r.p);
      if (!r.c) return `<tr><td><button class="bm-name" data-act="bOpen" data-p="${esc(r.p.project)}" data-f="${esc(r.p.filter || '')}">${esc(name)}</button><div class="muted">${esc(r.p.project)}${r.p.filter ? ' · ' + esc(r.p.filter) : ''}</div></td><td colspan="7" class="muted">${r.err ? `<span class="err">읽지 못했습니다: ${esc(r.err)}</span>` : '<span class="spin"></span> 읽는 중…'}</td></tr>`;
      if (r.none) return `<tr><td><button class="bm-name" data-act="bOpen" data-p="${esc(r.p.project)}" data-f="${esc(r.p.filter || '')}">${esc(name)}</button><div class="muted">${esc(r.p.project)}${r.p.filter ? ' · ' + esc(r.p.filter) : ''}</div></td><td colspan="7" class="muted">${esc(BP.basis[r.k]?.year || '')}년 예산 자료가 아직 그룹웨어에 없습니다.</td></tr>`;
      const f = r.c.f, warn = f.warnings.length, sug = Object.keys(r.c.sug || {}).length;
      const planPct = f.budget ? f.planned / f.budget * 100 : 0;
      return `<tr class="bm-row"><td><button class="bm-name" data-act="bOpen" data-p="${esc(r.p.project)}" data-f="${esc(r.p.filter || '')}">${esc(name)}</button><div class="muted">${esc(r.p.project)}${r.p.filter ? ' · ' + esc(r.p.filter) : ' · 사업 전체'}${sug ? ` · <span class="bm-flag">결의 연결 확인 ${sug}건</span>` : ''}${warn ? ` · <span class="err">확인할 것 ${warn}건</span>` : ''}</div><div class="muted">${budgetBasis(BP.basis[r.k]?.year, BP.basis[r.k]?.asOf)}</div>${r.err || r.c.led?.fails.length ? '<div class="err">일부 결의 자료 미확인</div>' : ''}</td><td class="num">${won(f.budget)}</td><td class="num">${won(f.executed)}</td><td class="bm-rate">${bmBar(f.rate, ready ? planPct : 0, el)}<span>${f.budget > 0 ? pct(f.rate) : '-'}</span></td>${!planCols ? `<td class="num">${won(f.budget - f.executed)}</td>` : `<td class="num">${ready ? won(f.planned) : '미확인'}</td><td class="num ${f.forecast > f.budget ? 'err' : ''}">${ready ? pct(bRateHome(f.forecast, f.budget)) : '미확인'}</td><td class="num">${ready ? won(Math.max(0, f.budget - f.forecast)) : '미확인'}${ready && typeof R.budgetUnusedRisk === 'function' ? (rk => rk ? ` <span class="bdg ${esc(rk.tone)}">${esc(rk.label)}</span>` : '')(R.budgetUnusedRisk(Math.max(0, f.budget - f.forecast), dl)) : ''}</td>`}<td class="nowrap">${grpSel(r)}${planCols ? `<button class="btn sm ghost" data-act="bOpen" data-p="${esc(r.p.project)}" data-f="${esc(r.p.filter || '')}" data-t="plan">계획</button>` : ''}<button class="btn sm ghost" data-act="bOpen" data-p="${esc(r.p.project)}" data-f="${esc(r.p.filter || '')}">상세 ›</button></td></tr>`;
    };
    const left = Math.max(0, T.budget - T.forecast), dl = budgetYear() ? null : bmDeadline(), planOpen = budgetPlanOpen(), planCols = planOpen || T.planned > 0; // 마감 뒤·지난해에는 계획 칸 대신 잔액만
    if (rows.length && rows.every(r => r.none)) return `${head}${budgetModeTabs()}${grpBar}${budgetNoData(BP.basis[rows[0].k]?.year || budgetYear() || budgetThisYear())}`;
    const sumTitle = !BM.group ? '내 사업 합계' : BM.group === '__none' ? '기본 사업 합계' : `${BM.group} 합계`;
    return `${head}${budgetModeTabs()}${bmDeadlineHtml(dl)}${grpBar}
${!pins.length ? `<div class="empty"><b>이 그룹에 등록된 사업이 없습니다</b>“전체”에서 사업 오른쪽의 그룹 선택으로 이 그룹에 담거나, “재단 전체”에서 TF·부서 사업을 추가하세요.</div>` : `<section class="bm-sum" aria-label="${esc(sumTitle)}"><div class="bm-big">${esc(sumTitle)}</div>
<p><b>집행 현황</b> · ${ok.length ? `예산 ${won(T.budget)}원 · 집행 ${won(T.executed)}원 (${pct(rate)}) · 잔액 ${won(T.budget - T.executed)}원` : '합계에 포함할 예산 자료 미확인'}</p>
${ready && ok.length && !T.planned ? (planOpen ? '<p class="muted">남은 집행 계획을 넣으면 연말 예상이 여기에 보입니다.</p>' : budgetYear() ? '' : `<p class="muted">회계마감이 지나 새 집행 계획은 받지 않습니다. 아직 결의하지 않은 카드·건의는 [지출 점검]에서 확인하세요.</p>`) : `<p><b>연말 예상 집행액</b> · ${ready && ok.length ? `${won(T.forecast)}원 (${pct(frate)}) · 집행 예정액 ${won(T.planned)}원 · 계획 없는 잔액 ${won(left)}원` : '예상에 필요한 자료 미확인'}</p>`}
${bmBar(rate, ready && T.budget ? T.planned / T.budget * 100 : 0, el)}
<p class="muted">예실대비 세목 누계 · 사업별 자료 조회 기준은 아래 표에 표시합니다. ${planOpen ? bpPlanPurpose : ''}${dupN ? ` 사업 전체에 이미 들어 있는 단위사업 ${dupN}개는 합계에 다시 더하지 않았습니다.` : ''}${bpPlansPartial() ? ' 계획 자료가 이전 저장본이거나 일부만 확인되었습니다.' : ''}${ok.length + dupN < rows.length ? ` (${rows.length - ok.length - dupN}개 사업은 확인된 예산이 없어 합계에서 제외)` : ''}</p></section>
<p class="bm-unit">(단위: 원)</p>
<div class="bm-scroll"><table class="bm-tbl bm-mine-tbl${planCols ? ' has-plan' : ''}"><tr><th scope="col">사업</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">집행률</th>${planCols ? '<th scope="col" class="num">집행 예정액</th><th scope="col" class="num">예상 집행률</th><th scope="col" class="num">계획 없는 잔액</th>' : '<th scope="col" class="num">잔액</th>'}<th scope="col"></th></tr>${rows.map(tr).join('')}${ok.length > 1 ? `<tr class="sum"><td>합계</td><td class="num">${won(T.budget)}</td><td class="num">${won(T.executed)}</td><td class="bm-rate">${bmBar(rate, ready && T.budget ? T.planned / T.budget * 100 : 0, el)}<span>${pct(rate)}</span></td>${planCols ? `<td class="num">${ready ? won(T.planned) : '미확인'}</td><td class="num">${ready ? pct(frate) : '미확인'}</td><td class="num">${ready ? won(left) : '미확인'}</td>` : `<td class="num">${won(T.budget - T.executed)}</td>`}<td></td></tr>` : ''}</table></div>`}`;
  }

  // ---------- 재단 전체 ----------
  function vBudgetAll() {
    const b = S.budget, el = S.a && S.a.budget ? S.a.budget.elapsedPct : null;
    if (!b.all && !b.allBusy && !b.allErr && GW.budgetAll) loadBudgetAll();
    const pinSet = new Set(bmPins().map(p => `${p.project}|${p.filter || ''}`));
    // v1.25.1: 잔액 0은 '전액 집행'(보통 도장). 판정은 R.budgetFlag 한 곳(10번 조각 사업 상세 표와 같은 기준).
    const flag = r => { const f = typeof R === 'object' && R && typeof R.budgetFlag === 'function' ? R.budgetFlag(r, el) : null; return f ? `<span class="bdg ${f.tone}">${esc(f.label)}</span>` : ''; };
    const searching = !!(b.q || '').trim();
    const head = pgh('예산 집행', b.all ? `재단 사업 ${(b.all.projects || []).filter(p => (p.rows || []).length && !/세입/.test(p.name || '')).length}개${` · ${budgetBasis(b.all.year, b.all.at || b.allAsOf)}`}` : '', `${budgetYearHtml()}<button class="btn sm" data-act="bAllReload">${ic('refresh')}다시 읽기</button><button class="btn sm" data-act="openUrl" data-url="${esc(S.a.budget.url)}" data-title="예실대비현황">${ic('ext')}예실대비현황</button>`);
    const tools = `<div class="bar"><label for="bAllFilter" class="vh">사업·단위사업 찾기</label><input class="inp" id="bAllFilter" placeholder="사업·단위사업 이름이나 코드" value="${esc(BM.q)}" autocomplete="off" style="width:240px"><label for="bAllSort" class="muted">정렬</label><select class="inp" id="bAllSort">${[['order', '사업 순서'], ['low', '집행률 낮은 순'], ['high', '집행률 높은 순'], ['left', '잔액 많은 순']].map(([v, l]) => `<option value="${v}" ${BM.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="bm-sep" aria-hidden="true"></span><label for="bq" class="vh">세목까지 과목 검색</label><input class="inp grow" id="bq" placeholder="세목까지 찾기 (예: 출장 여비, 시간외)" value="${esc(b.q || '')}"><button class="btn sm" data-act="bSearch">과목 검색</button>${b.q ? '<button class="btn sm" data-act="bSearchClear">지우기</button>' : ''}</div>`;
    if (searching) return `${head}${budgetModeTabs()}${tools}${budgetHitsHtml(b, flag)}`;
    if (b.allErr) return `${head}${budgetModeTabs()}${tools}<div class="box errb">재단 전체 사업을 읽지 못했습니다: ${esc(b.allErr)} <button class="btn sm" data-act="bAllReload">다시 시도</button></div>`;
    if (!b.all) return `${head}${budgetModeTabs()}${tools}<p class="muted"><span class="spin"></span> 재단 전체 사업을 읽는 중입니다(사업 15개 내외, 몇 초 걸립니다)…</p><div class="list">${'<div class="sk row"></div>'.repeat(5)}</div>`;
    const projs = (b.all.projects || []).map((p, i) => {
      const rows = (p.rows || []).filter(r => ['관', '항'].includes(r.level) && (r.budget || r.executed));
      const gw = rows.filter(r => r.level === '관');
      const budget = gw.reduce((s, r) => s + (Number(r.budget) || 0), 0), executed = gw.reduce((s, r) => s + (Number(r.executed) || 0), 0);
      // 세입(수입) 사업은 예산이 0이고 '집행'이 수입액이라 지출 합계에 넣지 않는다(2026-11-22 A001에서 확인)
      const income = /세입/.test(p.name || '') || (!budget && executed > 0);
      return {p, i, rows, budget, executed, income: income && !p.error /* 읽지 못한 세입은 '수입 0원'이 아니라 미확인 줄로 */, empty: !rows.length && !p.error, rate: budget ? executed / budget * 100 : 0, left: budget - executed, mine: rows.filter(r => pinSet.has(`${p.project}|${r.code}`)).length + (pinSet.has(`${p.project}|`) ? 1 : 0)};
    });
    const sorted = [...projs].sort((a, c) => (BM.sort !== 'order' && !!a.p.error - !!c.p.error) /* 읽지 못한 사업은 맨 뒤로 */ || (BM.sort === 'low' ? a.rate - c.rate : BM.sort === 'high' ? c.rate - a.rate : BM.sort === 'left' ? c.left - a.left : (c.mine > 0) - (a.mine > 0)) || a.i - c.i);
    const spend = projs.filter(x => !x.income && !x.empty), incomes = projs.filter(x => x.income), empties = projs.filter(x => x.empty);
    const TB = spend.reduce((s, x) => s + x.budget, 0), TE = spend.reduce((s, x) => s + x.executed, 0);
    const totalRate = bRateHome(TE, TB), known = spend.some(x => !x.p.error); // 읽은 지출 사업이 하나도 없으면 0원이 아니라 미확인
    const fails = (b.all.projects || []).filter(p => p.error).map(p => p.name || p.project);
    const proj = x => `<details class="bm-proj" data-bm-proj data-p="${esc(x.p.project)}" data-search="${esc((x.p.name + ' ' + x.p.project + ' ' + x.rows.map(r => r.name + ' ' + r.code).join(' ')).toLowerCase())}" ${BM.q || BM.open.has(x.p.project) ? 'open' : ''}><summary><span class="bm-pn">${esc(x.p.name || x.p.project)} <span class="muted">${esc(x.p.project)}</span>${x.mine ? ` <span class="bm-mine">${ic('star')}내 사업 ${x.mine}</span>` : ''}</span>${x.p.error ? '<span class="num" data-l="예산">미확인</span><span class="num" data-l="집행">미확인</span><span class="bm-rate" data-l="집행률">미확인</span><span class="num" data-l="잔액">미확인</span>' : `<span class="num" data-l="예산">${won(x.budget)}</span><span class="num" data-l="집행">${won(x.executed)}</span><span class="bm-rate" data-l="집행률">${bmBar(x.rate, 0, el)}<span>${pct(bRateHome(x.executed, x.budget))}</span></span><span class="num" data-l="잔액">${won(x.left)}</span>`}</summary>${x.p.error ? `<p class="err">이 사업을 읽지 못했습니다.</p>` : `<div class="bm-scroll"><table class="bm-tbl bm-all-tbl"><tr><th scope="col">과목</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">집행률</th><th scope="col" class="num">잔액</th><th scope="col"></th></tr>${x.rows.map(r => { const k = `${x.p.project}|${r.code}`, on = pinSet.has(k); return `<tr data-bm-row data-search="${esc((r.name + ' ' + r.code).toLowerCase())}" class="${r.level === '관' ? 'lv-관' : ''}"><td>${r.level === '항' ? `<button class="bm-name" data-act="bOpen" data-p="${esc(x.p.project)}" data-f="${esc(r.code)}">${esc(String(r.name).replace(/^[○●·\s]+/, ''))}</button>` : `<b>${esc(r.name)}</b>`} <span class="muted">${esc(r.code)}</span> ${flag(r)}</td><td class="num">${won(r.budget)}</td><td class="num">${won(r.executed)}</td><td class="bm-rate">${bmBar(bRateHome(r.executed, r.budget), 0, el)}<span>${r.budget > 0 ? pct(bRateHome(r.executed, r.budget)) : '-'}</span></td><td class="num">${won(r.balance)}</td><td class="nowrap">${r.level === '항' ? `<button class="btn sm ${on ? 'on' : 'ghost'}" data-act="bPin" data-p="${esc(x.p.project)}" data-f="${esc(r.code)}" data-l="${esc(String(r.name).replace(/^[○●·\s]+/, ''))}" aria-pressed="${on}" aria-label="${esc(r.name)} ${on ? '내 사업에서 빼기' : '내 사업에 추가'}">${ic('star')}${on ? '내 사업' : '추가'}</button><button class="btn sm ghost" data-act="bOpen" data-p="${esc(x.p.project)}" data-f="${esc(r.code)}">상세 ›</button>` : ''}</td></tr>`; }).join('')}</table></div><p class="bm-pfoot"><button class="btn sm ghost" data-act="bOpen" data-p="${esc(x.p.project)}" data-f="">${esc(x.p.name || x.p.project)} 사업 전체 상세 ›</button></p>`}</details>`;
    if (!spend.length && !fails.length) return `${head}${budgetModeTabs()}${budgetNoData(b.all.year)}`;
    return `${head}${budgetModeTabs()}${budgetYear() ? '' : bmDeadlineHtml(bmDeadline())}${tools}
<section class="bm-sum" aria-label="재단 전체 합계"><div class="bm-big">재단 전체 · 집행률 <b>${known ? pct(totalRate) : '미확인'}</b></div>${known ? `${bmBar(totalRate, 0, el)}<p>예산 ${won(TB)}원 · 집행 ${won(TE)}원 · 잔액 ${won(TB - TE)}원</p>` : ''}${fails.length ? `<p class="err">일부 사업 미조회 · 합계는 확인된 자료만 포함: ${esc(fails.join(', '))}</p>` : ''}</section>
<p class="bm-unit">(단위: 원)</p>
<div class="bm-phead" aria-hidden="true"><span>사업</span><span class="num">예산</span><span class="num">집행</span><span class="num">집행률</span><span class="num">잔액</span></div>
<div id="bmProjects">${sorted.filter(x => !x.income && !x.empty).map(proj).join('')}</div>
${incomes.length ? `<p class="muted bm-note">세입(수입) 사업 ${incomes.map(x => esc(x.p.name || x.p.project) + ' 수입 ' + won(x.executed) + '원').join(', ')}은 지출 집행이 아니라서 위 합계에서 뺐습니다.</p>` : ''}${empties.length ? `<p class="muted bm-note">${budgetYear() ? budgetYear() + '년' : '올해'} 예산 자료가 없는 사업 ${empties.length}개: ${empties.map(x => esc(x.p.name || x.p.project)).join(', ')}</p>` : ''}
<p class="muted" id="bmNoHit" hidden>찾는 사업이 없습니다. 세목 이름이면 오른쪽 '과목 검색'을 써 보세요.</p>
<p class="muted td-hint">인건비 등 모든 관을 합친 금액입니다.</p>`;
  }
  // 찾기: 다시 그리지 않고 줄만 숨긴다(입력 중 글자가 끊기지 않게)
  function bmFilterRows(q) {
    BM.q = String(q || '');
    const s = BM.q.trim().toLowerCase();
    let any = false;
    root.querySelectorAll('[data-bm-proj]').forEach(d => {
      const hit = !s || d.dataset.search.includes(s);
      d.hidden = !hit; if (hit) any = true;
      if (s && hit) d.open = true; else if (!s) d.open = BM.open.has(d.dataset.p); // 찾기를 지우면 사용자가 펼쳐 둔 사업만 펼친다
      d.querySelectorAll('[data-bm-row]').forEach(r => { r.hidden = !!s && !r.dataset.search.includes(s) && !(d.querySelector('summary').textContent || '').toLowerCase().includes(s); });
    });
    const n = $('#bmNoHit'); if (n) n.hidden = any;
  }

  // ---------- 처리기 ----------
  HOME_ACTS.bMode = (el, v) => {
    if (!['mine', 'detail', 'all', 'card', 'etax'].includes(v)) return;
    const back = S.budget.mode === 'detail' && BM.ret && BM.ret.mode === v; // 상세에서 온 곳으로 돌아오는 길
    const ret = back ? BM.ret : null;
    if (v === 'all' && S.budget.mode !== 'all' && !back) BM.open.clear(); // 재단 전체에 새로 들어오면 내 사업이 있는 사업(전략경영실운영 등)도 접힌 채로 시작(상세에서 돌아올 때는 펼침을 그대로)
    BM.ret = null;
    S.budget.mode = v;
    if (v !== 'all') { S.budget.q = ''; }
    renderMain();
    if (back) {
      // 눌렀던 사업 행으로 포커스와 스크롤을 되돌린다. 행이 없으면(검색·정렬로 사라짐) 탭에 둔다.
      const q = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(ret.p) : ret.p.replace(/"/g, '');
      const target = root.querySelector(`details[data-bm-proj][data-p="${q}"] summary`) || root.querySelector(`button[data-act="bOpen"][data-p="${q}"]`);
      const m = $('#main');
      if (target) target.focus({preventScroll: true}); else root.querySelector(`[data-act="bMode"][data-v="${v}"]`)?.focus();
      if (m) m.scrollTop = ret.scroll;
      return;
    }
    root.querySelector(`[data-act="bMode"][data-v="${v}"]`)?.focus();
  };
  HOME_ACTS.bOpen = el => {
    const b = S.budget, p = el.dataset.p, f = el.dataset.f || '';
    if (!p) return;
    const from = budgetMode(); // 목록(재단 전체·내 사업)에서 들어올 때만 돌아갈 곳을 기억한다
    if (from !== 'detail' && (from === 'all' || from === 'mine')) { const mm = $('#main'); BM.ret = {mode: from, scroll: mm ? mm.scrollTop : 0, p}; }
    b.mode = 'detail'; b.q = '';
    if (el.dataset.t === 'plan') b.budgetTab = 'plan';
    else if (b.budgetTab === 'plan' && (b.project !== p || (b.filter || '') !== f)) b.budgetTab = 'subjects';
    if (b.project === p && (b.filter || '') === f && b.table && !b.table.error) { renderMain(); return; }
    b.project = p; b.filter = f; loadBudget();
    const m = $('#main'); if (m) m.scrollTop = 0;
  };
  HOME_ACTS.bMineReload = () => { for (const p of bmPins()) { const k = bpKey(p.project, p.filter); BP.rows[k] = null; BP.ledger[k] = null; BP.err[k] = ''; } if (typeof todoLoad === 'function') todoLoad({force: true, sweep: false}); renderMain(); };
  HOME_ACTS.bAllReload = () => { loadBudgetAll(true); };
  HOME_ACTS.bmGrp = (el, v) => { BM.group = String(v || ''); renderMain(); };
  HOME_ACTS.bmGrpAdd = async () => {
    const raw = await askText('사업 그룹 추가', '그룹 이름 (예: TF 사업단, 참여기구, 청년사업)', '', 'TF 사업단');
    const name = String(raw || '').trim().slice(0, 24);
    if (!name) return;
    const gs = bmGroups();
    if (gs.includes(name)) { BM.group = name; renderMain(); return; }
    S.settings.budgetGroups = [...gs, name]; saveLocal(); BM.group = name; renderMain(); toast(`‘${name}’ 그룹을 추가했습니다.`);
  };
  HOME_ACTS.bmGrpRename = async (el, v) => {
    const old = String(v || '').trim(); if (!old) return;
    const raw = await askText('그룹 이름 변경', '새 그룹 이름', old);
    const name = String(raw || '').trim().slice(0, 24);
    if (!name || name === old) return;
    const gs = bmGroups(); if (gs.includes(name)) { toast('같은 이름의 그룹이 이미 있습니다.'); return; }
    S.settings.budgetGroups = gs.map(g => g === old ? name : g);
    for (const p of S.settings.budget || []) if (p && p.group === old) p.group = name;
    BM.group = name; saveLocal(); renderMain();
  };
  HOME_ACTS.bmGrpDel = async (el, v) => {
    const old = String(v || '').trim(); if (!old) return;
    if (!(await confirmAct(el, '그룹 삭제', `‘${old}’ 그룹을 삭제할까요?\n이 그룹에 담긴 사업은 삭제되지 않고 ‘기본’으로 옮겨집니다.`, '삭제', true))) return;
    S.settings.budgetGroups = bmGroups().filter(g => g !== old);
    for (const p of S.settings.budget || []) if (p && p.group === old) delete p.group;
    BM.group = ''; saveLocal(); renderMain(); toast(`‘${old}’ 그룹을 삭제했습니다.`);
  };
  function bmChange(t) {
    if (t.classList && t.classList.contains('bm-grp-sel')) {
      const p = t.dataset.p, f = t.dataset.f || '', g = String(t.value || '').trim();
      const item = (S.settings.budget || []).find(x => x && x.project === p && (x.filter || '') === f);
      if (item) { if (g) item.group = g; else delete item.group; saveLocal(); renderMain(); }
      return;
    }
    if (t.id === 'bSel') {
      if (t.value === '__all') { S.budget.mode = 'all'; renderMain(); return; }
      const [p, f] = t.value.split('|'); HOME_ACTS.bOpen({dataset: {p, f: f || ''}});
      return;
    }
    if (t.id === 'bAllSort') { BM.sort = t.value; renderMain(); root.querySelector('#bAllSort')?.focus(); }
  }
  // 펼치고 접은 것을 기억해 정렬·다시 읽기로 표를 다시 그려도 그대로 둔다.
  root.addEventListener('toggle', e => { const d = e.target; if (!d || !d.matches || !d.matches('[data-bm-proj]') || !d.dataset.p || BM.q) return; if (d.open) BM.open.add(d.dataset.p); else BM.open.delete(d.dataset.p); }, true);
  // ---------- 다른 영역이 예산 화면 상태를 바꿀 때 쓰는 창구(R2: S.budget 은 예산 영역만 바꾼다) ----------
  function budgetSetMode(mode, tab) { S.budget.mode = mode; if (tab) S.budget.budgetTab = tab; }
  function budgetForgetTable() { S.budget.table = null; }
