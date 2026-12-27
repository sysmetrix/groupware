// GW 비서 · 예산 집행 메뉴 재설계 (v1.18): 하위 탭 [내 사업 한눈에] [사업 상세] [재단 전체]
// - 내 사업 한눈에: 내 관심 사업(항)을 한 표로. 예산·집행·집행률(경과선)·남은 계획·계획 반영 예상·계획 없는 잔액과 합계.
// - 사업 상세: 기존 예산 과목·결의 내역·집행 계획·예상(10·52번 조각). 위에는 사업 선택 칸 하나와 별(내 사업 추가·빼기)만 둔다.
// - 재단 전체: 사업별·통계목별로 접고 펴서 보거나 집행잔액이 남은 세목을 큰 순서로 본다. 찾기·정렬·과목 검색, 전년도 비교, 엑셀·한글 내보내기.
// - 카드 사용내역(v1.21): 결의 전 법인카드 사용을 미리 본다(56번 조각).
// - 세금계산서(v1.22): 결의 전 전자세금계산서를 미리 본다(58번 조각).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
const bRateHome = (executed, budget) => typeof R === 'object' && R && typeof R.budgetRate === 'function' ? R.budgetRate(executed, budget) : (budget > 0 ? executed / budget * 100 : 0); // 집행률 표시(모델이 없는 조각 시험에서는 원래 계산)

  // v1.25.2: open = 재단 전체에서 사용자가 펼친 사업(그 탭에 있는 동안만 기억, 다시 들어오면 모두 접힘)
  const BM = {sort: 'order', q: '', open: new Set(), ret: null, group: '', view: 'proj', cmp: false, leftAll: false, mineSort: 'own', edit: false}; // ret: 목록에서 상세로 들어갈 때 기억하는 {mode, scroll, p}(돌아올 때 복원)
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
        seen.add(k); out.push({project: p.project.trim(), filter: String(p.filter || '').trim(), label: String(p.label || '').trim(), ...(p.group ? {group: String(p.group).trim()} : {}), ...(p.h ? {h: String(p.h), hn: String(p.hn || '')} : {})});
      }
      if (out.length !== list.length || out.some((p, i) => p.project !== list[i].project || p.filter !== (list[i].filter || '') || p.label !== (list[i].label || '') || (p.group || '') !== (list[i].group || ''))) { S.settings.budget = out; saveLocal(); }
    } catch (e) { logError('budget.pins', e.message); }
  }
  if (typeof S === 'object' && S && S.settings) bmCleanPins();
  const bmPins = () => (S.settings.budget || []).filter(p => p && p.project);
  const bmName = p => { const rows = typeof bpRows === 'function' ? bpRows(p.project, p.filter) : null; const r = rows && rows.find(x => x.code === p.filter); return (r && String(r.name).replace(/^[○●·\s]+/, '')) || p.label || p.filter || p.project; };
  // 홈·차트·대화가 쓰는 관심 사업 예산: 지금 담긴 목록과 순서를 따른다. 방금 담아 아직 수집하지 않은 것은 예산 화면이 읽어 둔 올해 자료로 채우고, 그것도 없으면 wait(새로 조회하지 않는다).
  function budgetPinned(projects) {
    if (typeof bpCheckOwner === 'function') bpCheckOwner();
    const b = S.budget || {}, y = budgetThisYear();
    return bmPins().map(p => {
      const f = p.filter || '', more = p.h ? {h: p.h, hn: p.hn || ''} : {}, got = (projects || []).find(x => x && x.project === p.project && (x.filter || '') === f);
      if (got) return {...got, label: p.label || got.label, ...more};
      const full = !b.refreshInvalidationPending && b.full && !b.full.error && b.full.project === p.project && Number(b.full.year) === y ? b.full : null;
      const all = !b.forceAll && !b.refreshInvalidationPending && b.all && Number(b.all.year) === y ? (b.all.projects || []).find(x => x.project === p.project && !x.error) : null;
      const k = `${p.project}|${f}`, own = f && !b.refreshInvalidationPending && !BP.basis[k]?.stale && BP.rows[k];
      const src = (full || all || {}).rows, rows = f ? own || (src && src.filter(r => String(r.path || '').split('|').includes(f))) : full && full.total ? src : null;
      return {project: p.project, filter: f, label: p.label || '', year: y, ...more, ...(rows ? {rows, total: full ? full.total : null, rowCount: (own ? BP.basis[k]?.rowCount : (src || []).length) ?? 1} : {wait: true, rows: []})};
    });
  }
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
    const all = (b.full && b.full.rows) || [], h = typeof R === 'object' && R && typeof R.budgetHangOf === 'function' ? R.budgetHangOf(all.find(r => r.code === b.filter)) : '', hn = h ? (all.find(r => r.code === h) || {}).name || '' : '';
    const opts = pins.map(p => `<option value="${esc(p.project + '|' + (p.filter || ''))}" ${`${p.project}|${p.filter || ''}` === cur ? 'selected' : ''}>${esc(bmName(p))}${p.h ? ' (세목)' : p.filter ? '' : ' (사업 전체)'}</option>`).join('');
    return `<div class="bar bd-head"><label for="bSel" class="muted">사업</label><select class="inp bd-sel" id="bSel">${pinned ? '' : `<option value="${esc(cur)}" selected>${esc(curName || b.project)}</option>`}${opts}<option value="__all">재단 전체에서 고르기…</option></select><button class="btn sm ${pinned ? 'on' : ''}" data-act="bPin" data-p="${esc(b.project)}" data-f="${esc(b.filter || '')}" data-l="${esc(curName || '')}"${h ? ` data-h="${esc(h)}" data-hn="${esc(String(hn).replace(/^[○●·\s]+/, ''))}"` : ''} aria-pressed="${pinned}" ${!pinned && b.filter && !all.some(r => r.code === b.filter) ? 'disabled title="과목을 읽은 뒤에 담을 수 있습니다"' : ''}>${ic('star')}${pinned ? '내 사업' : '내 사업에 추가'}</button>${b.busy ? '<span class="spin"></span>' : ''}</div>`;
  }

  // ---------- 내 사업 한눈에 ----------
  function budgetRefreshStatus(at, failed) {
    const d = new Date(at);
    const basis = Number.isFinite(d.getTime()) ? ` · ${d.toLocaleTimeString('en-GB', {timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit'})} 기준` : '';
    return `<span class="${failed ? 'err' : 'muted'}" role="status">${failed ? '새로 읽지 못했습니다' : '새로 읽는 중…'}${esc(basis)}</span>`;
  }
  function bmEnsure() {
    if (typeof bpCheckOwner === 'function') bpCheckOwner();
    for (const p of bmPins()) {
      const k = bpKey(p.project, p.filter), basis = BP.basis[k];
      if (basis?.stale && typeof budgetWithinRefreshWindow === 'function' && !budgetWithinRefreshWindow(basis.asOf)) { delete BP.rows[k]; delete BP.basis[k]; }
    }
    const need = bmPins().filter(p => { const k = bpKey(p.project, p.filter); return !BP.busy[k] && !BP.err[k] && (!BP.rows[k] || !BP.ledger[k]); });
    if (!need.length) return;
    Promise.all(need.map(p => bpLoadLedger(p.project, p.filter).catch(e => logError('bm.load', e.message)))).finally(() => {
      if (S.view === 'budget' && budgetMode() === 'mine') renderMain();
    });
  }
  function bmMineData() {
    const allPins = bmPins();
    const pins = !BM.group ? allPins : BM.group === '__none' ? allPins.filter(p => !p.group) : allPins.filter(p => p.group === BM.group);
    const rows = pins.map(p => { const k = bpKey(p.project, p.filter), loaded = !!BP.rows[k]; const c = loaded ? bpCompute(p.project, p.filter, true) : null; return {p, k, c, err: BP.err[k]}; });
    // 자료가 없는 해(새해 초 등)는 0원이 아니라 '없음'이다. 사업 전체나 단위사업과 그 안의 것(단위사업·세목)을 함께 담았으면 합계에는 큰 쪽만 넣는다(두 번 더하지 않게).
    for (const r of rows) r.none = !!r.c && Array.isArray(BP.rows[r.k]) && !BP.rows[r.k].length;
    const have = rows.filter(r => r.c && r.c.f.budget), inside = R.budgetInside(have.map(r => ({project: r.p.project, filter: r.p.filter || '', rows: r.c.rows})));
    const ok = have.filter((r, i) => !inside[i]), dupN = have.length - ok.length;
    const sum = key => ok.reduce((s, r) => s + (r.c.f[key] || 0), 0);
    const T = {budget: sum('budget'), executed: sum('executed'), planned: sum('planned'), forecast: sum('forecast'), goal: sum('goal')};
    return {allPins, pins, rows, ok, dupN, T};
  }
  // 줄 순서: 내 순서(담은 차례, [정리]에서 바꿈) · 잔액 많은 순 · 집행률 낮은 순. 읽지 못한 줄은 뒤로 보낸다.
  function bmMineOrder(rows) {
    if (!['left', 'low'].includes(BM.mineSort)) return rows;
    const at = r => (r.c && r.c.f.budget ? (BM.mineSort === 'left' ? r.c.f.executed - r.c.f.budget : r.c.f.executed / r.c.f.budget) : Number.MAX_VALUE);
    return [...rows].sort((a, b) => at(a) - at(b));
  }
  function vBudgetMine() {
    const groups = bmGroups(), el = S.a && S.a.budget ? S.a.budget.elapsedPct : null;
    if (BM.group && BM.group !== '__none' && !groups.includes(BM.group)) BM.group = '';
    if (typeof TD === 'object' && !TD.list && !TD.busy && typeof todoLoad === 'function') todoLoad();
    bmEnsure();
    const ready = bpPlansReady(), {allPins, pins, rows, ok, dupN, T} = bmMineData();
    const rate = bRateHome(T.executed, T.budget), frate = bRateHome(T.forecast, T.budget);
    const head = pgh('예산 집행', allPins.length ? (n => [allPins.length - n ? `내 사업 ${allPins.length - n}개` : '', n ? `세목 ${n}개` : ''].filter(Boolean).join(' · '))(allPins.filter(p => p.h).length) : '', `${budgetYearHtml()}${ok.length ? bmExportBtns() : ''}<button class="btn sm" data-act="expAudit" title="결의할 카드·건의·품의를 모아 봅니다">${ic('wallet')}지출 점검</button><button class="btn sm" data-act="bMineReload">${ic('refresh')}다시 읽기</button><button class="btn sm" data-act="openUrl" data-url="${esc(S.a.budget.url)}" data-title="예실대비현황">${ic('ext')}예실대비현황</button>`);
    if (!allPins.length) return `${head}${budgetModeTabs()}<div class="empty"><div class="ill">${ic('star')}</div><b>아직 내 사업이 없습니다</b>재단 전체에서 맡은 단위사업이나 세목에 별을 누르면 여기서 한눈에 봅니다.<div class="acts u-jc-center"><button class="btn primary" data-act="bMode" data-v="all">재단 전체 열기</button></div></div>`;
    const inGroup = BM.group && BM.group !== '__none', edit = BM.edit && pins.length > 0;
    const grpBar = `<div class="bar bm-grp-bar" role="group" aria-label="사업 그룹">${[['', '전체', allPins.length], ...(groups.length ? [['__none', '기본', allPins.filter(p => !p.group).length]] : []), ...groups.map(g => [g, g, allPins.filter(p => p.group === g).length])].map(([v, n, c]) => `<button type="button" class="chip ${BM.group === v ? 'on' : ''}" aria-pressed="${BM.group === v}" data-act="bmGrp" data-v="${esc(v)}">${esc(n)} <b>${c}</b></button>`).join('')}<button type="button" class="btn sm ghost" data-act="bmGrpAdd">${ic('plus')}그룹 추가</button>${inGroup ? `<button type="button" class="btn sm ghost" data-act="bmGrpRename" data-v="${esc(BM.group)}">이름 변경</button><button type="button" class="btn sm ghost danger" data-act="bmGrpDel" data-v="${esc(BM.group)}">그룹 삭제</button>` : ''}</div>`;
    const tools = pins.length > 1 || groups.length ? `<div class="bar bm-mine-tools">${segBar('정렬', 'bmMineSort', [['own', '내 순서'], ['left', '잔액 많은 순'], ['low', '집행률 낮은 순']], ['left', 'low'].includes(BM.mineSort) ? BM.mineSort : 'own')}<button type="button" class="btn sm ${edit ? 'on' : ''}" data-act="bmEdit" aria-pressed="${!!edit}">${ic('board')}${edit ? '정리 마치기' : '순서·그룹 정리'}</button>${edit ? `<span class="muted">화살표로 순서를, 그룹 이름을 눌러 묶음을 바꿉니다.</span>` : ''}</div>` : '';
    // 그룹에 담기: 이미 담은 항목을 한 번에 하나씩 눌러 옮긴다
    const rest = inGroup && (edit || !pins.length) ? allPins.filter(p => p.group !== BM.group) : [];
    const pick = rest.length ? `<div class="bar bm-pick" role="group" aria-label="이 그룹에 담을 항목"><span class="muted">누르면 ‘${esc(BM.group)}’ 그룹으로 옮깁니다</span>${rest.map(p => `<button type="button" class="chip" data-act="bmGrpSet" data-p="${esc(p.project)}" data-f="${esc(p.filter || '')}" data-v="${esc(BM.group)}">${ic('plus')}${esc(bmName(p))}${p.hn ? ` <span class="muted">${esc(p.hn)}</span>` : ''}</button>`).join('')}</div>` : '';
    const dl = budgetYear() ? null : bmDeadline(), planOpen = budgetPlanOpen(), planCols = !edit && (planOpen || T.planned > 0); // 마감 뒤·지난해, 그리고 순서·그룹을 정리하는 동안에는 계획 칸을 접는다(그룹 단추가 잘리지 않게)
    const basisOf = r => (BP.basis[r.k] ? budgetBasis(BP.basis[r.k].year, BP.basis[r.k].asOf) : ''), basis = rows.map(basisOf).find(Boolean) || ''; // 같은 시각은 위에 한 번만 적는다
    const own = !['left', 'low'].includes(BM.mineSort), list = bmMineOrder(rows);
    const ids = p => `data-p="${esc(p.project)}" data-f="${esc(p.filter || '')}"`;
    const nameCell = r => `<button class="bm-name" data-act="bOpen" ${ids(r.p)}>${esc(bmName(r.p))}</button>${r.p.h ? ' <span class="bdg tag">세목</span>' : ''}`;
    const codeLine = r => `${r.p.h && r.p.hn ? esc(r.p.hn) + ' · ' : ''}${esc(r.p.project)}${r.p.filter ? ' · ' + esc(r.p.filter) : ' · 사업 전체'}`;
    const grpBtns = r => (groups.length ? `<span class="bm-grp-seg" role="group" aria-label="${esc(bmName(r.p))} 그룹">${['', ...groups].map(g => `<button type="button" class="chip ${(r.p.group || '') === g ? 'on' : ''}" aria-pressed="${(r.p.group || '') === g}" data-act="bmGrpSet" ${ids(r.p)} data-v="${esc(g)}">${esc(g || '기본')}</button>`).join('')}</span>` : '');
    const move = (r, i, d, icon, label) => { const on = own && (d < 0 ? i > 0 : i < list.length - 1); return `<button type="button" class="btn sm ghost bm-move" data-act="bmMove" data-p="${esc(r.p.project)}" data-f="${esc(r.p.filter || '')}" data-v="${d}" aria-label="${esc(bmName(r.p))} ${label}" title="${own ? label : '내 순서로 볼 때 옮길 수 있습니다'}" ${on ? '' : 'disabled'}>${icon}</button>`; };
    const acts = (r, i) => `<td class="bm-acts">${edit ? `${move(r, i, -1, '↑', '위로')}${move(r, i, 1, '↓', '아래로')}${grpBtns(r)}` : `${planCols && r.c ? `<button class="btn sm ghost" data-act="bOpen" ${ids(r.p)} data-t="plan">계획</button>` : ''}<button class="btn sm ghost" data-act="bOpen" ${ids(r.p)}>상세 ›</button>`}${budgetPinBtn({project: r.p.project, code: r.p.filter || '', name: bmName(r.p), h: r.p.h || '', hn: r.p.hn || ''})}</td>`;
    const tr = (r, i) => {
      const tag = groups.length && !edit ? ` · <button type="button" class="bm-grp-tag" data-act="bmEdit" title="그룹을 바꾸려면 누릅니다">${esc(r.p.group || '기본')}</button>` : '';
      const status = BP.basis[r.k]?.stale ? `<div>${budgetRefreshStatus(BP.basis[r.k].asOf, r.err)}</div>` : '';
      const span = planCols ? 7 : 4;
      if (!r.c) return `<tr class="bm-row"><td>${nameCell(r)}<div class="muted">${codeLine(r)}${tag}</div></td><td colspan="${span}" class="muted">${r.err ? `<span class="err">읽지 못했습니다: ${esc(r.err)}</span>` : '<span class="spin"></span> 읽는 중…'}</td>${acts(r, i)}</tr>`;
      if (r.none) return `<tr class="bm-row"><td>${nameCell(r)}<div class="muted">${codeLine(r)}${tag}</div>${status}</td><td colspan="${span}" class="muted">${esc(BP.basis[r.k]?.year || '')}년 ${(BP.basis[r.k]?.rowCount || 0) > 0 ? `예산에 이 ${r.p.h ? '세목' : '단위사업'}(${esc(r.p.filter)})이 없습니다. 재단 전체에서 다시 골라 주세요.` : '예산 자료가 아직 그룹웨어에 없습니다.'}</td>${acts(r, i)}</tr>`;
      const f = r.c.f, warn = f.warnings.length, sug = Object.keys(r.c.sug || {}).length, at = basisOf(r), left = f.budget - f.executed;
      const planPct = f.budget ? f.planned / f.budget * 100 : 0;
      return `<tr class="bm-row"><td>${nameCell(r)}<div class="muted">${codeLine(r)}${tag}${sug ? ` · <span class="bm-flag">결의 연결 확인 ${sug}건</span>` : ''}${warn ? ` · <span class="err">확인할 것 ${warn}건</span>` : ''}</div>${at && at !== basis ? `<div class="muted">${at}</div>` : ''}${status}${(!status && r.err) || r.c.led?.fails.length ? '<div class="err">일부 결의 자료 미확인</div>' : ''}</td><td class="num" data-l="예산">${won(f.budget)}</td><td class="num" data-l="집행">${won(f.executed)}</td><td data-l="집행률" class="bm-rate">${bmBar(f.rate, ready ? planPct : 0, el)}<span>${f.budget > 0 ? pct(f.rate) : '-'}</span></td><td class="num bm-left ${left < 0 ? 'err' : ''}" data-l="잔액">${won(left)}</td>${!planCols ? '' : `<td class="num" data-l="집행 예정액">${ready ? won(f.planned) : '미확인'}</td><td class="num ${f.forecast > f.budget ? 'err' : ''}" data-l="예상 집행률">${ready ? pct(bRateHome(f.forecast, f.budget)) : '미확인'}</td><td class="num" data-l="계획 없는 잔액">${ready ? won(Math.max(0, f.budget - f.forecast)) : '미확인'}${ready && typeof R.budgetUnusedRisk === 'function' ? (rk => rk ? ` <span class="bdg ${esc(rk.tone)}">${esc(rk.label)}</span>` : '')(R.budgetUnusedRisk(Math.max(0, f.budget - f.forecast), dl)) : ''}</td>`}${acts(r, i)}</tr>`;
    };
    const left = Math.max(0, T.budget - T.forecast), wait = rows.filter(r => !r.c && !r.err).length, out = rows.length - ok.length - dupN - wait;
    if (rows.length && rows.every(r => r.none && !BP.basis[r.k]?.stale && !((BP.basis[r.k]?.rowCount || 0) > 0))) return `${head}${budgetModeTabs()}${grpBar}${budgetNoData(BP.basis[rows[0].k]?.year || budgetYear() || budgetThisYear())}`;
    const sumTitle = !BM.group ? '내 사업 합계' : BM.group === '__none' ? '기본 사업 합계' : `${BM.group} 합계`;
    return `${head}${budgetModeTabs()}${bmDeadlineHtml(dl)}${grpBar}
${!pins.length ? `<div class="empty"><b>이 그룹에 담은 항목이 없습니다</b>${inGroup ? `${rest.length ? '아래에서 고르거나, ' : ''}이 그룹을 연 채 재단 전체에서 별을 누르면 여기에 담깁니다.` : '모두 다른 그룹에 담겨 있습니다.'}</div>${pick}` : `<section class="bm-sum" aria-label="${esc(sumTitle)}"><div class="bm-big">${esc(sumTitle)}</div>
<p><b>집행 현황</b> · ${ok.length ? `예산 ${won(T.budget)}원 · 집행 ${won(T.executed)}원 (${pct(rate)}) · 잔액 ${won(T.budget - T.executed)}원` : wait ? `${wait}개를 읽는 중입니다…` : '합계에 포함할 예산 자료 미확인'}</p>
${ready && ok.length && !T.planned ? (planOpen ? '<p class="muted">남은 집행 계획을 넣으면 연말 예상이 여기에 보입니다.</p>' : budgetYear() ? '' : `<p class="muted">회계마감이 지나 새 집행 계획은 받지 않습니다. 아직 결의하지 않은 카드·건의는 [지출 점검]에서 확인하세요.</p>`) : ok.length ? `<p><b>연말 예상 집행액</b> · ${ready ? `${won(T.forecast)}원 (${pct(frate)}) · 집행 예정액 ${won(T.planned)}원 · 계획 없는 잔액 ${won(left)}원` : '예상에 필요한 자료 미확인'}</p>` : ''}
${bmBar(rate, ready && T.budget ? T.planned / T.budget * 100 : 0, el)}
<p class="muted">예실대비 세목 누계${basis ? ' · ' + basis : ''}. ${planOpen ? bpPlanPurpose : ''}${wait && ok.length ? ` 나머지 ${wait}개를 읽는 중입니다.` : ''}${dupN ? ` 함께 담은 사업에 이미 들어 있는 ${dupN}개는 합계에 다시 더하지 않았습니다.` : ''}${bpPlansPartial() ? ' 계획 자료가 이전 저장본이거나 일부만 확인되었습니다.' : ''}${out > 0 ? ` (${out}개는 확인된 예산이 없어 합계에서 제외)` : ''}</p></section>
${tools}${pick}<p class="bm-unit">(단위: 원)</p>
<div class="bm-scroll"><table class="bm-tbl bm-mine-tbl${planCols ? ' has-plan' : ''}"><tr><th scope="col">사업·세목</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">집행률</th><th scope="col" class="num">잔액</th>${planCols ? '<th scope="col" class="num">집행 예정액</th><th scope="col" class="num">예상 집행률</th><th scope="col" class="num">계획 없는 잔액</th>' : ''}<th scope="col"></th></tr>${list.map(tr).join('')}${ok.length > 1 ? `<tr class="sum"><td>합계</td><td class="num" data-l="예산">${won(T.budget)}</td><td class="num" data-l="집행">${won(T.executed)}</td><td data-l="집행률" class="bm-rate">${bmBar(rate, ready && T.budget ? T.planned / T.budget * 100 : 0, el)}<span>${pct(rate)}</span></td><td class="num bm-left" data-l="잔액">${won(T.budget - T.executed)}</td>${planCols ? `<td class="num" data-l="집행 예정액">${ready ? won(T.planned) : '미확인'}</td><td class="num" data-l="예상 집행률">${ready ? pct(frate) : '미확인'}</td><td class="num" data-l="계획 없는 잔액">${ready ? won(left) : '미확인'}</td>` : ''}<td class="bm-acts"></td></tr>` : ''}</table></div>`}`;
  }

  // ---------- 재단 전체 ----------
  const bmPrev = () => { const b = S.budget, p = b.prevAll; return p && b.all && p.year === b.all.year - 1 && b.prevOwner === (typeof currentKey === 'undefined' ? '' : currentKey) ? p : null; };
  // 전년도 자료는 [전년도 비교]를 켰을 때만 읽는다(사업마다 한 번씩 조회).
  async function loadBudgetPrev(force) {
    const b = S.budget, y = Number(b.all && b.all.year) - 1, owner = typeof currentKey === 'undefined' ? '' : currentKey;
    if (!y || b.prevBusy === y || (bmPrev() && !force)) return;
    const req = b.prevReq = (b.prevReq || 0) + 1; b.prevBusy = y; b.prevErr = '';
    let d = null, err = '';
    try { d = await GW.budgetAll({year: y, force: !!force}); } catch (e) { err = String(e.message || e); }
    if (S.budget !== b || b.prevReq !== req) return;
    b.prevBusy = 0;
    if ((typeof currentKey !== 'undefined' && owner !== currentKey) || (typeof getUserKey === 'function' && getUserKey() !== owner)) return;
    b.prevErr = err; if (d) { b.prevAll = d; b.prevOwner = owner; }
    if (S.view === 'budget' && budgetMode() === 'all') renderMain();
  }
  const bmRowName = r => esc(String(r.name).replace(/^[○●·\s]+/, ''));
  function bmSort(list) {
    const rate = x => (x.budget ? x.executed / x.budget : 0);
    return [...list].sort((a, c) => (BM.sort !== 'order' && !!a.error - !!c.error) /* 읽지 못한 사업은 맨 뒤로 */ || (BM.sort === 'low' ? rate(a) - rate(c) : BM.sort === 'high' ? rate(c) - rate(a) : BM.sort === 'left' ? c.left - a.left : (c.mine > 0) - (a.mine > 0)) || a.i - c.i);
  }
  // 재단 전체의 지금 자료(사업별·통계목별)와 전년도 짝. 화면과 내보내기가 같은 값을 쓴다.
  function bmAllData() {
    const b = S.budget, prevRaw = BM.cmp ? bmPrev() : null, stat = BM.view === 'stat', pp = prevRaw ? R.budgetProjects(prevRaw).filter(x => !x.income && !x.empty) : [];
    const prev = pp.length ? prevRaw : null; // 지출 예산이 없는 해는 0원이 아니라 '자료 없음'
    const pinSet = new Set(bmPins().map(p => `${p.project}|${p.filter || ''}`)), projs = R.budgetProjects(b.all);
    for (const x of projs) x.mine = x.rows.filter(r => pinSet.has(`${x.code}|${r.code}`)).length + (pinSet.has(`${x.code}|`) ? 1 : 0) + bmPins().filter(p => p.h && p.project === x.code).length;
    const spend = projs.filter(x => !x.income && !x.empty), list = stat ? R.budgetByStat(b.all) : spend;
    let total = {budget: spend.reduce((s, x) => s + x.budget, 0), executed: spend.reduce((s, x) => s + x.executed, 0), prev: null};
    const gap = prev ? [...new Set([...projs, ...pp].filter(x => x.error).map(x => x.name))] : []; // 두 해 가운데 한쪽이라도 읽지 못한 사업
    if (prev) {
      if (!gap.length) total.prev = {budget: pp.reduce((s, x) => s + x.budget, 0), executed: pp.reduce((s, x) => s + x.executed, 0)};
      const top = new Map((stat ? (gap.length ? [] : R.budgetByStat(prev)) : pp.filter(x => !x.error)).map(x => [x.key, x])), miss = new Set(pp.filter(x => x.error).map(x => x.key)), find = R.budgetPrevFinder(prev, b.all);
      for (const x of list) { x.prev = top.get(x.key) || null; x.prevMiss = stat ? !!gap.length : miss.has(x.key); const inner = stat && x.prev ? new Map(x.prev.rows.map(r => [r.code, r])) : null; x.rows = x.rows.map(r => ({...r, prevMiss: x.prevMiss, prev: stat ? (inner && inner.get(r.code)) || null : find(x.code, r)})); }
    }
    return {b, stat, prev, gap, noPrev: !!prevRaw && !prev, projs, spend, list: bmSort(list), total, pinSet};
  }
  function vBudgetAll() {
    const b = S.budget, el = S.a && S.a.budget ? S.a.budget.elapsedPct : null;
    if (b.all && b.forceAll && typeof budgetWithinRefreshWindow === 'function' && !budgetWithinRefreshWindow(b.all.at || b.allAsOf)) { b.all = null; b.allRecs = null; b.allAsOf = ''; }
    if ((!b.all || b.forceAll) && !b.allBusy && !b.allErr && GW.budgetAll) loadBudgetAll();
    // v1.25.1: 잔액 0은 '전액 집행'(보통 도장). 판정은 R.budgetFlag 한 곳(10번 조각 사업 상세 표와 같은 기준).
    const flag = r => { const f = typeof R === 'object' && R && typeof R.budgetFlag === 'function' ? R.budgetFlag(r, el) : null; return f ? `<span class="bdg ${f.tone}">${esc(f.label)}</span>` : ''; };
    const searching = !!(b.q || '').trim(), left = BM.view === 'left';
    const head = pgh('예산 집행', b.all ? `재단 사업 ${(b.all.projects || []).filter(p => (p.rows || []).length && !/세입/.test(p.name || '')).length}개 · ${budgetBasis(b.all.year, b.all.at || b.allAsOf)}${b.forceAll || b.allBusy ? ` · ${budgetRefreshStatus(b.all.at || b.allAsOf, b.allErr)}` : ''}` : '', `${budgetYearHtml()}${b.all && !searching ? bmExportBtns() : ''}<button class="btn sm" data-act="bAllReload">${ic('refresh')}다시 읽기</button><button class="btn sm" data-act="openUrl" data-url="${esc(S.a.budget.url)}" data-title="예실대비현황">${ic('ext')}예실대비현황</button>`);
    const tools = `<div class="bar"><label for="bAllFilter" class="vh">사업·단위사업 찾기</label><input class="inp" id="bAllFilter" placeholder="${BM.view === 'stat' ? '통계목·사업 이름이나 코드' : left ? '사업·세목 이름이나 코드' : '사업·단위사업 이름이나 코드'}" value="${esc(BM.q)}" autocomplete="off" style="width:240px">${left ? '' : `<span class="keep"><label for="bAllSort" class="muted">정렬</label><select class="inp" id="bAllSort">${[['order', BM.view === 'stat' ? '통계목 순서' : '사업 순서'], ['low', '집행률 낮은 순'], ['high', '집행률 높은 순'], ['left', '잔액 많은 순']].map(([v, l]) => `<option value="${v}" ${BM.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></span>`}<span class="bm-sep" aria-hidden="true"></span><label for="bq" class="vh">세목까지 과목 검색</label><input class="inp grow" id="bq" placeholder="세목까지 찾기 (예: 출장 여비, 시간외)" value="${esc(b.q || '')}"><button class="btn sm" data-act="bSearch">과목 검색</button>${b.q ? '<button class="btn sm" data-act="bSearchClear">지우기</button>' : ''}</div>`;
    if (searching) return `${head}${budgetModeTabs()}${tools}${budgetHitsHtml(b, flag)}`;
    if (b.allErr && !b.all) return `${head}${budgetModeTabs()}${tools}<div class="box errb">재단 전체 사업을 읽지 못했습니다: ${esc(b.allErr)} <button class="btn sm" data-act="bAllReload">다시 시도</button></div>`;
    if (!b.all) return `${head}${budgetModeTabs()}${tools}<p class="muted"><span class="spin"></span> 재단 전체 사업을 읽는 중입니다(사업 15개 내외, 몇 초 걸립니다)…</p><div class="list">${'<div class="sk row"></div>'.repeat(5)}</div>`;
    if (BM.cmp && !left && !bmPrev() && !b.prevErr) loadBudgetPrev();
    const {stat, prev, gap, noPrev, projs, spend, list, total, pinSet} = bmAllData();
    const incomes = projs.filter(x => x.income), empties = projs.filter(x => x.empty), fails = projs.filter(x => x.error).map(x => x.name);
    if (!spend.length && !fails.length) return `${head}${budgetModeTabs()}${budgetNoData(b.all.year)}`;
    const known = spend.some(x => !x.error); // 읽은 지출 사업이 하나도 없으면 0원이 아니라 미확인
    const views = `<div class="bar bm-views">${segBar('집계 기준', 'bmView', [['proj', '사업별'], ['stat', '통계목별'], ['left', '집행잔액']], BM.view)}${left ? '' : `<button type="button" class="btn sm ${BM.cmp ? 'on' : ''}" data-act="bmCmp" aria-pressed="${BM.cmp}">전년도 비교</button>${!BM.cmp ? '' : b.prevBusy ? `<span class="muted" role="status"><span class="spin"></span> ${esc(b.all.year - 1)}년 자료를 읽는 중…</span>` : b.prevErr ? `<span class="err" role="status">${esc(b.all.year - 1)}년 자료를 읽지 못했습니다</span> <button type="button" class="btn sm" data-act="bmPrevRetry">다시 시도</button>` : noPrev ? `<span class="muted" role="status">${esc(b.all.year - 1)}년 예산 자료가 그룹웨어에 없습니다.</span>` : prev ? `<span class="${gap.length ? 'err' : 'muted'}">${esc(prev.year)}년은 연간 누계입니다.${gap.length ? ` 읽지 못한 사업(${esc(gap.join(', '))})이 있어 ${stat ? '통계목별 비교와 ' : ''}합계 비교는 생략했습니다.` : ''}</span>` : ''}`}</div>`;
    const lead = `${head}${budgetModeTabs()}${budgetYear() ? '' : bmDeadlineHtml(bmDeadline())}${views}${tools}`;
    const failLine = fails.length ? `<p class="err">일부 사업 미조회 · 합계는 확인된 자료만 포함: ${esc(fails.join(', '))}</p>` : '';
    const off = R.budgetIntegrity(b.all), offLine = off.length ? `<p class="err">과목 단계별 합계가 서로 다릅니다: ${esc(off.slice(0, 3).map(x => x.level === '잔액' ? `${x.name} 잔액 ${x.rows}줄` : `${x.name} ${x.level} 합계(예산 ${won(x.budget)}원, 집행 ${won(x.executed)}원 차이)`).join(', '))}${off.length > 3 ? ` 외 ${off.length - 3}건` : ''}. 예실대비현황에서 확인하세요.</p>` : '';
    const notes = `${incomes.length ? `<p class="muted bm-note">세입(수입) 사업 ${incomes.map(x => esc(x.name) + ' 수입 ' + won(x.executed) + '원').join(', ')}은 지출 집행이 아니라서 위 합계에서 뺐습니다.</p>` : ''}${(l => l.length ? `<p class="muted bm-note">지출 사업 안의 세입 과목 수입도 집행에서 뺐습니다: ${l.map(x => `${esc(x.name)} ${won(x.incomeIn)}원`).join(', ')}</p>` : '')(spend.filter(x => x.incomeIn))}${empties.length && !stat && !left ? `<p class="muted bm-note">${budgetYear() ? budgetYear() + '년' : '올해'} 예산 자료가 없는 사업 ${empties.length}개: ${empties.map(x => esc(x.name)).join(', ')}</p>` : ''}`;
    const foot = `<p class="muted td-hint">인건비 등 모든 관을 합친 금액입니다.${off.length || !known ? '' : ' 관·항·목·세목 합계가 서로 맞는지 확인했습니다.'}</p>`;
    if (left) return `${lead}${bmLeftHtml(b, failLine + offLine, flag, known)}${notes}${foot}`;
    // 전년도 줄: 값 아래에 작은 글씨로. 짝이 없으면 0원이 아니라 '전년도 없음'.
    const pv = (x, k) => prev && !x.error ? `<small class="bm-prev">${x.prev ? '전년 ' + won(k === 'left' ? x.prev.budget - x.prev.executed : x.prev[k]) : x.prevMiss ? '전년도 미확인' : '전년도 없음'}</small>` : '';
    const rateOf = x => bRateHome(x.executed, x.budget);
    const pr = x => { if (!prev || x.error) return ''; if (!x.prev || !(x.prev.budget > 0) || !(x.budget > 0)) return '<small class="bm-prev">-</small>'; const d = Math.round((rateOf(x) - rateOf(x.prev)) * 100) / 100; return `<small class="bm-prev">전년 ${pct(rateOf(x.prev))} (${d > 0 ? '+' : ''}${d.toFixed(2)}%p)</small>`; };
    const rateCell = x => `${bmBar(rateOf(x), 0, el)}<span>${x.budget > 0 ? pct(rateOf(x)) : '-'}</span>${pr(x)}`;
    const q = BM.q.trim().toLowerCase(), searchOf = x => (x.name + ' ' + x.code + ' ' + x.rows.map(r => r.name + ' ' + r.code).join(' ')).toLowerCase(), miss = x => !!q && !searchOf(x).includes(q);
    const inner = (x, r) => {
      const k = `${x.code}|${r.code}`, on = !stat && pinSet.has(k), p = stat ? r.code : x.code, f = stat ? '' : r.code;
      return `<tr data-bm-row ${q && !(r.name + ' ' + r.code).toLowerCase().includes(q) && !(x.name + ' ' + x.code).toLowerCase().includes(q) ? 'hidden' : ''} data-search="${esc((r.name + ' ' + r.code).toLowerCase())}" class="${r.level === '관' ? 'lv-관' : ''}"><td>${r.level !== '관' ? `<button class="bm-name" data-act="bOpen" data-p="${esc(p)}" data-f="${esc(f)}">${bmRowName(r)}</button>` : `<b>${esc(r.name)}</b>`} <span class="muted">${esc(r.code)}</span> ${flag(r)}</td><td class="num">${won(r.budget)}${pv(r, 'budget')}</td><td class="num">${won(r.executed)}${pv(r, 'executed')}</td><td class="bm-rate">${rateCell(r)}</td><td class="num">${won(r.balance)}${pv(r, 'left')}</td><td class="nowrap">${r.level === '항' ? `<button class="btn sm ${on ? 'on' : 'ghost'}" data-act="bPin" data-p="${esc(p)}" data-f="${esc(f)}" data-l="${bmRowName(r)}" aria-pressed="${on}" aria-label="${esc(r.name)} ${on ? '내 사업에서 빼기' : '내 사업에 추가'}">${ic('star')}${on ? '내 사업' : '추가'}</button>` : ''}${r.level !== '관' ? `<button class="btn sm ghost" data-act="bOpen" data-p="${esc(p)}" data-f="${esc(f)}">상세 ›</button>` : ''}</td></tr>`;
    };
    const proj = x => `<details class="bm-proj" data-bm-proj data-p="${esc(x.key)}" data-search="${esc(searchOf(x))}" ${miss(x) ? 'hidden' : ''} ${BM.q || BM.open.has(x.key) ? 'open' : ''}><summary><span class="bm-pn">${esc(x.name)} <span class="muted">${esc(x.code)}${stat ? ` · 사업 ${x.rows.length}개` : ''}</span>${x.mine ? ` <span class="bm-mine">${ic('star')}내 사업 ${x.mine}</span>` : ''}</span>${x.error ? '<span class="num" data-l="예산">미확인</span><span class="num" data-l="집행">미확인</span><span class="bm-rate" data-l="집행률">미확인</span><span class="num" data-l="잔액">미확인</span>' : `<span class="num" data-l="예산">${won(x.budget)}${pv(x, 'budget')}</span><span class="num" data-l="집행">${won(x.executed)}${pv(x, 'executed')}</span><span class="bm-rate" data-l="집행률">${rateCell(x)}</span><span class="num" data-l="잔액">${won(x.left)}${pv(x, 'left')}</span>`}</summary>${x.error ? `<p class="err">이 사업을 읽지 못했습니다.</p>` : `<div class="bm-scroll"><table class="bm-tbl bm-all-tbl"><tr><th scope="col">${stat ? '사업' : '과목'}</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">집행률</th><th scope="col" class="num">잔액</th><th scope="col"></th></tr>${x.rows.map(r => inner(x, r)).join('')}</table></div>${stat ? '' : `<p class="bm-pfoot"><button class="btn sm ghost" data-act="bOpen" data-p="${esc(x.code)}" data-f="">${esc(x.name)} 사업 전체 상세 ›</button></p>`}`}</details>`;
    const gone = prev && !stat ? R.budgetProjects(prev).filter(q => !q.income && !q.empty && !q.error && !spend.some(x => x.key === q.key)) : [];
    return `${lead}
<section class="bm-sum" aria-label="재단 전체 합계"><div class="bm-big">재단 전체 · 집행률 <b>${known ? pct(rateOf(total)) : '미확인'}</b></div>${known ? `${bmBar(rateOf(total), 0, el)}<p>예산 ${won(total.budget)}원 · 집행 ${won(total.executed)}원 · 잔액 ${won(total.budget - total.executed)}원</p>${total.prev ? `<p class="muted">${esc(prev.year)}년 예산 ${won(total.prev.budget)}원 · 집행 ${won(total.prev.executed)}원 · 잔액 ${won(total.prev.budget - total.prev.executed)}원 · 집행률 ${pct(rateOf(total.prev))} · 예산 증감 ${total.budget >= total.prev.budget ? '+' : ''}${won(total.budget - total.prev.budget)}원</p>` : ''}` : ''}${failLine}${offLine}</section>
<p class="bm-unit">(단위: 원)</p>
<div class="bm-phead" aria-hidden="true"><span>${stat ? '통계목' : '사업'}</span><span class="num">예산</span><span class="num">집행</span><span class="num">집행률</span><span class="num">잔액</span></div>
<div id="bmProjects">${list.map(proj).join('')}</div>
${stat && !list.length ? '<p class="muted">통계목(목) 단계의 자료가 없습니다.</p>' : ''}${gone.length ? `<p class="muted bm-note">${esc(prev.year)}년에만 예산이 있던 사업: ${gone.map(x => `${esc(x.name)} 예산 ${won(x.budget)}원 · 집행 ${won(x.executed)}원`).join(', ')}</p>` : ''}${notes}
<p class="muted" id="bmNoHit" ${q && list.every(miss) ? '' : 'hidden'}>찾는 ${stat ? '통계목이' : '사업이'} 없습니다. 세목 이름이면 오른쪽 '과목 검색'을 써 보세요.</p>
${foot}`;
  }
  // 집행잔액: 잔액이 남은 세목을 큰 순서로. 처음에는 30개만 보이고 찾기는 전체에서 한다.
  const BM_LEFT_MAX = 30;
  function bmLeftHtml(b, failLine, flag, known) {
    const rows = R.budgetLeftRows(b.all), sum = rows.reduce((s, r) => s + Math.max(0, r.balance), 0), over = rows.filter(r => r.balance < 0);
    const q = BM.q.trim().toLowerCase();
    const leftText = r => [r.projectName, r.project, r.hangName, r.hang, r.stat, r.name, r.code].join(' ').toLowerCase();
    if (!rows.length) return `<section class="bm-sum" aria-label="집행잔액 합계"><div class="bm-big">${known ? '집행잔액이 남은 세목이 없습니다' : '집행잔액 <b>미확인</b>'}</div>${failLine}</section>`;
    const tr = (r, i) => { const s = leftText(r); return `<tr data-bm-left data-i="${i}" data-search="${esc(s)}" ${(q ? !s.includes(q) : !BM.leftAll && i >= BM_LEFT_MAX) ? 'hidden' : ''}><td><button class="bm-name" data-act="bHit" data-p="${esc(r.project)}" data-h="${esc(r.hang)}" data-code="${esc(r.code)}" data-lv="세">${esc(r.name)}</button> <span class="muted">${esc(r.code)}</span> ${r.balance < 0 ? flag(r) : ''}<div class="muted">${esc([r.projectName, r.hangName, r.stat].filter(Boolean).join(' › '))}</div></td><td class="num">${won(r.budget)}</td><td class="num">${won(r.executed)}</td><td class="num">${r.budget > 0 ? pct(bRateHome(r.executed, r.budget)) : '-'}</td><td class="num"><b>${won(r.balance)}</b></td><td class="nowrap">${budgetPinBtn({project: r.project, code: r.code, name: r.name, h: r.hang, hn: r.hangName})}</td></tr>`; };
    return `<section class="bm-sum" aria-label="집행잔액 합계"><div class="bm-big">집행잔액 <b>${won(sum)}원</b></div><p>잔액이 남은 세목 ${rows.length - over.length}개${over.length ? ` · <span class="err">예산 초과 세목 ${over.length}개(${won(-over.reduce((s, r) => s + r.balance, 0))}원)</span>` : ''}</p>${failLine}</section>
<p class="bm-unit">(단위: 원)</p>
<div class="bm-scroll"><table class="bm-tbl bm-left-tbl"><caption class="vh">집행잔액이 큰 순서의 세목</caption><tr><th scope="col">세목</th><th scope="col" class="num">예산</th><th scope="col" class="num">집행</th><th scope="col" class="num">집행률</th><th scope="col" class="num">집행잔액</th><th scope="col"></th></tr>${rows.map(tr).join('')}</table></div>
${!q && rows.length > BM_LEFT_MAX ? `<p id="bmLeftMore"><button type="button" class="btn sm" data-act="bmLeftAll">${BM.leftAll ? `큰 순서 ${BM_LEFT_MAX}개만 보기` : `전체 ${rows.length}개 보기`}</button></p>` : ''}
<p class="muted" id="bmNoHit" ${q && !rows.some(r => leftText(r).includes(q)) ? '' : 'hidden'}>찾는 세목이 없습니다.</p>
<p class="muted td-hint">집행잔액은 예산에서 집행액을 뺀 금액이고 이월 예정액을 포함합니다. 세목을 누르면 결의 내역이 열립니다.</p>`;
  }
  // ---------- 내보내기: 지금 보는 표를 엑셀 파일이나 한글용 표로 ----------
  const bmExportBtns = () => `<button type="button" class="btn sm" data-act="bExport" data-v="rich">한글용 복사</button><button type="button" class="btn sm" data-act="bExport" data-v="xlsx">${ic('down')}엑셀 저장</button>`;
  function budgetExportNow() {
    const b = S.budget, m = budgetMode(), fix = s => String(s || '').replace(/^[○●·\s]+/, ''), left = '집행잔액 = 예산액 − 집행액(이월 예정액 포함)';
    const plain = s => String(s).replace(/&amp;/g, '&');
    const sub = (year, at, ...more) => [`${plain(budgetBasis(year, at))} · 단위: 원, %`, left, ...more.filter(Boolean)];
    if (m === 'detail') {
      const t = b.table; if (b.busy || !t || t.error || !(t.rows || []).length) return null;
      const cat = (b.catalog || []).find(p => p.project === t.project), top = b.filter ? t.rows.find(r => r.code === b.filter) : null, name = fix((top && top.name) || (cat && cat.name) || t.label || t.project);
      return {file: `예산집행_${name}_${t.year}`, table: R.budgetSheet({title: `${name} 예산 집행 현황`, sub: sub(t.year, t.asOf), labels: ['구분', '과목', '코드'], widths: [7, 40, 13], lines: [...(!b.filter && t.total ? [{cells: ['합계', '사업 전체', t.project], budget: t.total.budget, executed: t.total.executed, total: true}] : []), ...t.rows.map(r => ({cells: [r.level, fix(r.name), r.code], budget: r.budget, executed: r.executed, total: r.level === '관'}))]})};
    }
    if (m === 'mine') {
      const d = bmMineData(), ok = d.rows.filter(r => r.c && r.c.f.budget); if (!ok.length) return null;
      const at = ok.map(r => BP.basis[r.k] || {}), zero = d.rows.filter(r => r.c && !r.none && !r.c.f.budget).length, miss = d.rows.length - ok.length - zero;
      const grp = !BM.group ? '' : BM.group === '__none' ? '기본' : BM.group, who = grp ? `내 사업(${grp})` : '내 사업';
      return {file: `예산집행_내사업${grp ? '_' + grp : ''}_${at[0].year || ''}`, table: R.budgetSheet({title: who + ' 예산 집행 현황', sub: sub(at[0].year, at[0].asOf, miss ? `자료를 확인하지 못한 사업 ${miss}개 제외` : '', zero ? `예산이 0원인 사업 ${zero}개 제외` : '', d.dupN ? `합계에는 함께 담은 사업에 이미 든 ${d.dupN}개를 다시 더하지 않음` : ''), labels: ['사업', '코드'], widths: [40, 16], lines: [...(ok.length > 1 ? [{cells: ['합계', ''], budget: d.T.budget, executed: d.T.executed, total: true}] : []), ...ok.map(r => ({cells: [bmName(r.p), r.p.project + (r.p.filter ? ' · ' + r.p.filter : '')], budget: r.c.f.budget, executed: r.c.f.executed}))]})};
    }
    if (m !== 'all' || !b.all || b.allErr) return null;
    const d = bmAllData(), fails = d.projs.filter(x => x.error).map(x => x.name), inc = d.projs.filter(x => x.income).map(x => x.name);
    const more = [fails.length ? '읽지 못해 제외한 사업: ' + fails.join(', ') : '', inc.length ? '세입 사업 제외: ' + inc.join(', ') : '', (l => l.length ? '지출 사업 안의 세입 과목 수입 제외: ' + l.map(x => `${x.name} ${won(x.incomeIn)}원`).join(', ') : '')(d.projs.filter(x => x.incomeIn))];
    if (BM.view === 'left') {
      const rows = R.budgetLeftRows(b.all); if (!rows.length) return null;
      return {file: `집행잔액_세목별_${b.all.year}`, table: R.budgetSheet({title: `${b.all.year}년 세목별 집행잔액`, sub: sub(b.all.year, b.all.at || b.allAsOf, ...more), sheet: '집행잔액', labels: ['사업', '단위사업', '통계목', '세목', '코드'], widths: [24, 24, 16, 34, 13], lines: rows.map(r => ({cells: [r.projectName, r.hangName, r.stat, r.name, r.code], budget: r.budget, executed: r.executed}))})};
    }
    const list = d.list.filter(x => !x.error); if (!list.length) return null;
    const kind = d.stat ? '통계목별' : '사업별', cmp = !!d.prev;
    // 화면에서 펼쳐 둔 사업(통계목)은 안쪽 줄까지 담는다.
    const lines = [{cells: ['합계', '', ''], budget: d.total.budget, executed: d.total.executed, prev: d.total.prev, total: true}, ...list.flatMap(x => [{cells: [d.stat ? '통계목' : '사업', x.name, x.code], budget: x.budget, executed: x.executed, prev: x.prev, total: BM.open.has(x.key)}, ...(BM.open.has(x.key) ? x.rows.map(r => ({cells: [r.level, '  ' + fix(r.name), r.code], budget: r.budget, executed: r.executed, prev: r.prev})) : [])])];
    return {file: `예산집행_${kind}_${b.all.year}${cmp ? '_전년도비교' : ''}`, table: R.budgetSheet({title: `${b.all.year}년 ${kind} 예산 집행 현황`, sub: sub(b.all.year, b.all.at || b.allAsOf, cmp ? `전년도(${d.prev.year}년)는 연간 누계` + (d.gap.length ? ` · 읽지 못한 사업(${d.gap.join(', ')})이 있어 합계 비교 생략` : '') : '', ...more), labels: ['구분', d.stat ? '통계목·사업' : '사업·과목', '코드'], widths: [8, 38, 11], lines, compare: cmp})};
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
      d.querySelectorAll('[data-bm-row]').forEach(r => { r.hidden = !!s && !r.dataset.search.includes(s) && !(d.querySelector('.bm-pn').textContent || '').toLowerCase().includes(s); });
    });
    root.querySelectorAll('[data-bm-left]').forEach(r => { r.hidden = s ? !r.dataset.search.includes(s) : !BM.leftAll && Number(r.dataset.i) >= BM_LEFT_MAX; if (!r.hidden) any = true; });
    const more = $('#bmLeftMore'); if (more) more.hidden = !!s;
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
    if (v !== 'detail') { if (typeof applyDeferredBudgetInvalidation === 'function') applyDeferredBudgetInvalidation(); }
    if (v !== 'all') { S.budget.q = ''; }
    renderMain();
    if (back) {
      // 눌렀던 사업 행으로 포커스와 스크롤을 되돌린다. 행이 없으면(검색·정렬로 사라짐) 탭에 둔다.
      const q = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(ret.p) : ret.p.replace(/"/g, '');
      const target = root.querySelector(`details[data-bm-proj][data-p="${q}"] summary`) || (ret.f !== undefined && [...root.querySelectorAll(`button[data-act="bOpen"][data-p="${q}"]`)].find(x => x.dataset.f === ret.f)) || root.querySelector(`button[data-act="bOpen"][data-p="${q}"]`);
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
    if (from !== 'detail' && (from === 'all' || from === 'mine')) { const mm = $('#main'); BM.ret = {mode: from, scroll: mm ? mm.scrollTop : 0, p: (el.closest && el.closest('details[data-bm-proj]') || {dataset: {}}).dataset.p || p, f}; }
    b.mode = 'detail'; b.q = ''; b.pendingLedger = '';
    if (el.dataset.t === 'plan') b.budgetTab = 'plan';
    else if (b.budgetTab === 'plan' && (b.project !== p || (b.filter || '') !== f)) b.budgetTab = 'subjects';
    if (b.project === p && (b.filter || '') === f && b.table && !b.table.error) { renderMain(); return; }
    b.project = p; b.filter = f; loadBudget();
    const m = $('#main'); if (m) m.scrollTop = 0;
  };
  HOME_ACTS.bMineReload = () => { if (typeof budgetPlanForget === 'function') budgetPlanForget(); if (typeof todoLoad === 'function') todoLoad({force: true, sweep: false}); renderMain(); };
  HOME_ACTS.bAllReload = () => { Object.assign(S.budget, {prevAll: null, prevErr: '', prevBusy: 0, prevReq: (S.budget.prevReq || 0) + 1}); loadBudgetAll(true); };
  HOME_ACTS.bmView = (el, v) => { if (!['proj', 'stat', 'left'].includes(v)) return; BM.view = v; BM.open.clear(); renderMain(); root.querySelector(`[data-act="bmView"][data-v="${v}"]`)?.focus(); };
  HOME_ACTS.bmCmp = () => { BM.cmp = !BM.cmp; S.budget.prevErr = ''; renderMain(); root.querySelector('[data-act="bmCmp"]')?.focus(); };
  HOME_ACTS.bmPrevRetry = () => { S.budget.prevErr = ''; loadBudgetPrev(true); renderMain(); };
  HOME_ACTS.bmLeftAll = () => { BM.leftAll = !BM.leftAll; renderMain(); root.querySelector('[data-act="bmLeftAll"]')?.focus(); };
  HOME_ACTS.bmGrp = (el, v) => { BM.group = String(v || ''); renderMain(); };
  HOME_ACTS.bmMineSort = (el, v) => { BM.mineSort = ['left', 'low'].includes(v) ? v : 'own'; renderMain(); };
  HOME_ACTS.bmEdit = () => { BM.edit = !BM.edit; renderMain(); root.querySelector('.bm-mine-tools [data-act="bmEdit"]')?.focus(); };
  // 즐겨찾기 목록을 바꿔 저장한다. 저장하지 못하면 화면도 되돌린다.
  function bmPinsSave(next) {
    const before = S.settings.budget;
    S.settings.budget = next;
    if (saveLocal()) return true;
    S.settings.budget = before; toast('저장하지 못했습니다. 변경을 취소했습니다.');
    return false;
  }
  const bmSame = el => x => !!x && x.project === el.dataset.p && (x.filter || '') === (el.dataset.f || '');
  // 지금 보이는 줄(그룹을 골랐으면 그 그룹) 안에서 한 칸 옮긴다. 다른 그룹 항목의 자리는 바뀌지 않는다.
  HOME_ACTS.bmMove = (el, v) => {
    const list = S.settings.budget, shown = list.filter(p => p && p.project && (!BM.group || (BM.group === '__none' ? !p.group : p.group === BM.group)));
    const i = shown.findIndex(bmSame(el)), to = shown[i + Number(v)];
    if (i < 0 || !to) return;
    const next = list.map(x => (x === shown[i] ? to : x === to ? shown[i] : x));
    if (bmPinsSave(next)) { renderMain(); const same = [...root.querySelectorAll('[data-act="bmMove"]')].filter(b => b.dataset.p === el.dataset.p && b.dataset.f === el.dataset.f && !b.disabled); (same.find(b => b.dataset.v === String(v)) || same[0])?.focus(); }
  };
  HOME_ACTS.bmGrpSet = (el, v) => {
    const g = String(v || '');
    if (g && !bmGroups().includes(g)) return;
    if (bmPinsSave(S.settings.budget.map(x => { if (!bmSame(el)(x)) return x; const {group, ...rest} = x; return g ? {...rest, group: g} : rest; }))) renderMain();
  };
  HOME_ACTS.bmGrpAdd = async () => {
    const raw = await askText('사업 그룹 추가', '그룹 이름 (예: TF 사업단, 참여기구, 청년사업)', '', 'TF 사업단');
    const name = String(raw || '').trim().slice(0, 24);
    if (!name) return;
    const gs = bmGroups();
    if (gs.includes(name)) { BM.group = name; renderMain(); return; }
    S.settings.budgetGroups = [...gs, name]; saveLocal(); BM.group = name; BM.edit = true; renderMain(); toast(`‘${name}’ 그룹을 추가했습니다. 항목을 누르면 이 그룹으로 옮겨집니다.`);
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
    if (t.id === 'bSel') {
      if (t.value === '__all') { S.budget.mode = 'all'; if (typeof applyDeferredBudgetInvalidation === 'function') applyDeferredBudgetInvalidation(); renderMain(); return; }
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
  // ---------- 브라우저 뒤로·앞으로(core/lifecycle.js)가 쓰는 자리 ----------
  // 자리: 탭·회계연도·사업·보기·결의 내역 과목·연 원본 문서. 이 가운데 하나라도 바뀌면 기록이 한 칸 늘어난다.
  function budgetPlace() {
    const b = S.budget, m = budgetMode(), y = Number(b.year) || 0;
    if (m !== 'detail') return {m, y, ...(m === 'all' ? {w: BM.view} : {})};
    const t = b.pendingLedger ? 'ledger' : b.budgetTab || 'subjects', l = t === 'ledger' ? b.pendingLedger || (b.ledger && b.ledger.bgtCd) || '' : '';
    const i = l && S.sel && S.sel.type === 'ledger' && b.ledger ? (b.ledger.rows || []).indexOf(S.sel.row) : -1;
    return {m, y, p: b.project, f: b.filter || '', t, ...(l ? {l} : {}), ...(i >= 0 ? {r: i + '|' + (S.sel.row.docNo || '')} : {})};
  }
  // 자리는 같아도 되돌아왔을 때 이어져야 하는 것. 되살리는 자료를 읽는 중이면 null.
  function budgetPlaceSoft() { const b = S.budget; return b.keep ? null : {ret: BM.ret, q: b.q || '', month: b.month || '', ledgerQuery: b.ledgerQuery || '', ledgerPage: b.ledgerPage || 1}; }
  // 자리를 상태에 넣는다(그리기는 부른 쪽). 이미 읽어 둔 표·결의 내역이 같은 것이면 그대로 쓴다.
  function budgetPlaceSet(p, soft, open) {
    const b = S.budget, s = soft || {};
    if ((Number(b.year) || 0) !== p.y) budgetYearReset(p.y);
    b.mode = p.m; b.pendingLedger = ''; b.keep = null; b.q = p.m === 'all' ? s.q || '' : '';
    BM.ret = s.ret || null; if (p.w) BM.view = p.w;
    BM.open.clear(); for (const k of open || []) BM.open.add(k);
    if (p.m !== 'detail') { if (typeof applyDeferredBudgetInvalidation === 'function') applyDeferredBudgetInvalidation(); return; }
    const kept = {month: s.month || '', ledgerQuery: s.ledgerQuery || '', ledgerPage: s.ledgerPage || 1};
    if (p.l) b.keep = {l: p.l, r: p.r || '', ...kept};
    if (b.project !== p.p || (b.filter || '') !== p.f || !b.table || b.table.error) {
      b.seq = (b.seq || 0) + 1; b.busy = false;
      Object.assign(b, {project: p.p, filter: p.f, table: null, ledger: null, pendingLedger: p.l || '', budgetTab: p.t === 'plan' ? 'plan' : 'subjects'});
      return;
    }
    b.budgetTab = p.t;
    if (!p.l) return;
    if (b.ledger && b.ledger.bgtCd === p.l && !b.ledger.error) Object.assign(b, kept); else { b.ledger = null; b.pendingLedger = p.l; }
  }
  // 그린 뒤: 없는 결의 내역은 읽고, 이미 있으면 보던 원본 문서까지 연다(표가 없으면 renderMain이 loadBudget으로 읽는다).
  function budgetPlaceShow() {
    const b = S.budget, l = b.pendingLedger;
    if (!b.keep || b.busy || !b.table || b.table.error) return;
    if (l) { b.pendingLedger = ''; if (l === '__ALL') loadLedgerAll(); else loadLedger(l); }
    else if (b.ledger && b.ledger.rows) budgetKeepDone();
  }
  function budgetKeepApply(code) { const b = S.budget, k = b.keep; if (k.l !== code) b.keep = null; else Object.assign(b, {month: k.month, ledgerQuery: k.ledgerQuery, ledgerPage: k.ledgerPage}); }
  function budgetKeepDone() {
    const b = S.budget, k = b.keep, i = parseInt(k.r, 10), row = b.ledger && (b.ledger.rows || [])[i];
    b.keep = null;
    if (row && k.r === i + '|' + (row.docNo || '') && b.ledger.bgtCd === k.l && S.open && S.view === 'budget' && b.mode === 'detail' && b.budgetTab === 'ledger' && !S.sel) HOME_ACTS.ledgerRow({dataset: {i}});
  }
