// GW 비서 · 예산 집행 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.expOpen = (el, v, e) => { expOpen(el.dataset.id); };
  HOME_ACTS.expAdd = (el, v, e) => { expAdd(el.dataset.kind); };
  HOME_ACTS.expDel = (el, v, e) => { expDel(el.dataset.kind, +el.dataset.i); };
  HOME_ACTS.expImportCard = (el, v, e) => { expImportCard(+el.dataset.i); };
  HOME_ACTS.expImportEtax = (el, v, e) => { expImportEtax(+el.dataset.i); };
  HOME_ACTS.expLoadEvidence = (el, v, e) => { expLoadEvidence(el.dataset.kind); };
  HOME_ACTS.expMore = (el, v, e) => { expMore(el.dataset.kind); };
  HOME_ACTS.expCheck = (el, v, e) => { expCheck(); };
  HOME_ACTS.expGo = (el, v, e) => { expGo(); };
  HOME_ACTS.expClose = (el, v, e) => { expClose(); };
  HOME_ACTS.expAutoStart = (el, v, e) => { expAutoStart(); };
  HOME_ACTS.expAutoPick = (el, v, e) => { const a = S.exp && S.exp.auto, i = Number(el.dataset.i); if (a && Number.isInteger(i) && a.cands[i]) a.pick = i; };
  HOME_ACTS.expAutoRun = (el, v, e) => { expAutoRun(); };
  HOME_ACTS.goBudgetCode = (el, v, e) => { if (S.view !== 'budget' && typeof applyDeferredBudgetInvalidation === 'function') applyDeferredBudgetInvalidation(); const b = S.budget, pj = el.dataset.p || ''; if (S.view !== 'budget' && !S.focus && !leavePane()) return; if (S.view !== 'budget' && Number(b.year) && typeof budgetYearReset === 'function') budgetYearReset(0); b.mode = 'detail'; /* 다른 화면의 숫자는 올해 것이다 */ const off = !!b.filter && (!v || !((b.table && b.table.rows) || []).some(r => r.code === v)); if (pj && (pj !== b.project || off)) { b.seq++; b.busy = false; if (pj !== b.project) b.full = null; b.project = pj; b.filter = ''; b.table = null; b.pendingLedger = ''; } if (v && !(b.table && !b.table.error && !b.busy && (!pj || b.table.project === pj))) b.pendingLedger = v; if (!go('budget')) return; if (v && b.table && !b.table.error && !b.busy && (!pj || b.table.project === pj)) { b.pendingLedger = ''; loadLedger(v); } else renderMain(); };
  HOME_ACTS.goBudgetPick = (el, v, e) => { S.budget.mode = 'all'; go('budget'); };
  HOME_ACTS.bTogglePick = (el, v, e) => { S.budget.mode = 'all'; renderMain(); };
  HOME_ACTS.bPick = (el, v, e) => { e.stopPropagation(); S.budget.pickOpen = false; S.budget.mode = 'detail'; S.budget.pendingLedger = ''; S.budget.project = el.dataset.p; S.budget.filter = el.dataset.f || ''; loadBudget(); };
  // 별: 담거나 뺀다. 그룹을 보던 중이면 그 그룹에 담고, 뺀 것은 [되돌리기]로 자리와 그룹까지 돌아온다.
  HOME_ACTS.bPin = (el, v, e) => {
    e.stopPropagation();
    const d = el.dataset, p = d.p, f = d.f || '', h = d.h || '', list = S.settings.budget, before = list.slice(), i = list.findIndex(x => x && x.project === p && (x.filter || '') === f);
    const g = typeof BM === 'object' && BM && BM.group && BM.group !== '__none' && bmGroups().includes(BM.group) ? BM.group : '';
    S.settings.budget = i >= 0 ? list.filter((x, k) => k !== i) : [...list, {project: p, filter: f, label: d.l || f || p, ...(g ? {group: g} : {}), ...(h ? {h, hn: d.hn || ''} : {})}];
    if (!saveLocal()) { S.settings.budget = before; toast('저장하지 못했습니다. 관심 사업 변경을 취소했습니다.'); } // 저장이 설정 객체를 새로 만들 수 있어 목록째 되돌린다
    else if (i >= 0) { if (typeof pushUndo === 'function') { pushUndo('내 사업에서 제외', undefined, () => { const now = S.settings.budget; if (!now.some(x => x && x.project === p && (x.filter || '') === f)) S.settings.budget = [...now.slice(0, i), before[i], ...now.slice(i)]; }); toastUndo('내 사업에서 뺐습니다.'); } else toast('내 사업에서 뺐습니다.'); }
    else toast(`${h ? '세목을 ' : ''}내 사업${g ? ' ‘' + g + '’ 그룹' : ''}에 추가했습니다.${g ? '' : ' “내 사업”에서 함께 봅니다.'}`);
    renderMain();
  };
  HOME_ACTS.bUnpin = (el, v, e) => { e.stopPropagation(); const list = S.settings.budget, i = Number(el.dataset.i); if (!Number.isInteger(i) || i < 0 || i >= list.length) return; S.settings.budget = list.filter((x, k) => k !== i); if (!saveLocal()) { S.settings.budget = list; toast('저장하지 못했습니다. 관심 사업 변경을 취소했습니다.'); } else toast('내 관심 사업에서 뺐습니다.'); renderMain(); };
  HOME_ACTS.budgetTab = (el, v, e) => { if (['subjects', 'ledger', 'plan'].includes(v)) { S.budget.budgetTab = v; if (v === 'ledger' && S.budget.table && !S.budget.table.error && !S.budget.ledger && typeof loadLedgerAll === 'function') loadLedgerAll(); else renderMain(); } };
  HOME_ACTS.ledger = (el, v, e) => { const b = S.budget, code = el.dataset.code; if (!b || b.busy || !b.table || b.table.error || !b.table.rows?.some(r => r.code === code)) { toast('예산 자료가 바뀌었습니다. 다시 조회해 주세요.'); return; } loadLedger(code); };
  HOME_ACTS.bSearchRetry = (el, v, e) => { loadBudgetAll(true); };
  HOME_ACTS.bSearch = (el, v, e) => { const input = root.querySelector('#bq'); if (input) S.budget.q = input.value; S.budget.pickOpen = false; budgetQuery(); };
  HOME_ACTS.bSearchClear = (el, v, e) => { S.budget.q = ''; budgetQuery(); root.querySelector('#bq')?.focus(); };
  HOME_ACTS.bHit = (el, v, e) => { const d = el.dataset; if (d.empty) { toast(`이 과목은 ${typeof budgetYear === 'function' && budgetYear() ? budgetYear() + '년' : '올해'} 예산·집행이 없습니다(공통 과목표에만 있는 과목).`); return; } const b = S.budget; if (b.mode === 'all' && typeof BM === 'object') { const m = typeof $ === 'function' ? $('#main') : null; BM.ret = {mode: 'all', scroll: m ? m.scrollTop : 0, p: d.p}; } b.mode = 'detail'; b.project = d.p; b.filter = d.h || ''; b.q = ''; b.pendingLedger = d.lv === '세' ? d.code : ''; loadBudget(); };
  HOME_ACTS.loadMonthly = (el, v, e) => { loadMonthly(); };
  HOME_ACTS.budgetMonth = (el, v, e) => { const b = S.budget, m = b.month === v ? '' : v; if (!b.ledger || b.ledger.bgtCd !== '__ALL') loadLedgerAll(); b.budgetTab = 'ledger'; b.month = m; b.ledgerPage = 1; renderMain(); };
  HOME_ACTS.ledgerAll = (el, v, e) => { loadLedgerAll(); };
  HOME_ACTS.ledgerMonth = (el, v, e) => { S.budget.month = v; S.budget.ledgerPage = 1; renderMain(); };
  HOME_ACTS.ledgerSort = (el, v, e) => { if (['dateDesc', 'dateAsc', 'amountDesc', 'amountAsc'].includes(v)) { S.budget.ledgerSort = v; S.budget.ledgerPage = 1; renderMain(); } };
  HOME_ACTS.ledgerPage = (el, v, e) => { S.budget.ledgerPage = Math.max(1, Number(v) || 1); renderMain(); };
  HOME_ACTS.ledgerSearch = (el, v, e) => { S.budget.ledgerQuery = root.querySelector('#ledgerQuery')?.value || ''; S.budget.ledgerPage = 1; renderMain(); };
  HOME_ACTS.ledgerSearchClear = (el, v, e) => { S.budget.ledgerQuery = ''; S.budget.ledgerPage = 1; renderMain(); root.querySelector('#ledgerQuery')?.focus(); };
  // 결의 줄을 누르면 정보 화면을 거치지 않고 "원본 문서를 찾는 중"만 보이다가 원본이 열린다. 못 찾았을 때만 정보와 이유를 보인다.
  HOME_ACTS.ledgerRow = (el, v, e) => {
    const r = S.budget?.ledger?.rows?.[Number(el.dataset.i)]; if (!r) { toast('결의 내역이 새로 고쳐졌습니다. 다시 조회해 주세요.'); return; } if (!leavePane()) return;
    const sel = S.sel = {type: 'ledger', row: r}; S.pane.url = '';
    const find = r.docNo && typeof findAndOpenDocNo === 'function' ? () => findAndOpenDocNo(r.docNo, r.desc, r.date) : !r.docNo && typeof findAndOpenDocByTitle === 'function' ? () => findAndOpenDocByTitle(r.desc, r.date) : null;
    S.pane.finding = find ? sel : null; renderPane();
    if (!find) return;
    Promise.resolve(find()).catch(() => {}).then(() => {
      if (S.pane.finding !== sel) return; S.pane.finding = null;
      if (S.sel !== sel || S.pane.url) return;
      const msg = $('#docNoResult') ? $('#docNoResult').innerHTML : ''; renderPane();
      const out = $('#docNoResult'); if (out && msg && !/찾는 중/.test(msg)) out.innerHTML = msg;
    });
  };
  // 지금 보는 예산 표(내 사업·재단 전체·사업 상세)를 엑셀 파일이나 한글용 표로. 무엇을 담는지는 budgetExportNow(budget-home.js)가 정한다.
  HOME_ACTS.bExport = (el, v) => {
    const x = budgetExportNow(); if (!x) { toast('내보낼 예산 자료가 없습니다. 자료를 조회한 뒤 다시 눌러 주세요.'); return; }
    if (v === 'rich') { const c = R.budgetSheetRich(x.table); copyRich(c.html, c.text); if (BM.q.trim() && budgetMode() === 'all') toast('찾기와 관계없이 전체 자료를 복사했습니다. 한글에 붙여 넣으세요.'); return; }
    try {
      const name = `${x.file}_${today()}.xlsx`.replace(/[\\/:*?"<>|]/g, '');
      GW.saveBlob(new Blob([R.docExportXlsx(x.table)], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name);
      toast(`엑셀 파일로 저장했습니다${BM.q.trim() && budgetMode() === 'all' ? '(찾기와 관계없이 전체 자료)' : ''}: ${name}`);
    } catch (e) { toast('파일을 만들지 못했습니다: ' + String((e && e.message) || e).slice(0, 80)); }
  };
  // 사업 상세 다시 읽기: 보던 탭(결의 내역의 세목·전체)을 그대로 둔다.
  HOME_ACTS.bDetailReload = async () => {
    const b = S.budget, led = b.budgetTab === 'ledger' && b.ledger ? b.ledger.bgtCd : '';
    if (b.busy) return; if (typeof BP === 'object') for (const m of [BP.rows, BP.ledger, BP.err]) delete m[bpKey(b.project, b.filter)];
    b.full = null; if (led) b.pendingLedger = led;
    await loadBudget();
  };
  HOME_ACTS.csvLedger = (el, v, e) => { const b = S.budget, l = b?.ledger; if (!l || !Array.isArray(l.rows)) { toast('결의 내역이 새로 고쳐졌습니다. 다시 조회해 주세요.'); return; } const month = b.month, rows = ledgerView(S.budget).map(({row}) => row); download(`결의내역_${l.bgtCd}${month ? '_' + month + '월' : ''}_${today()}.csv`, R.toCsv(rows, [{label: '결의일', value: r => ymd8(r.date)}, ...(l.bgtCd === '__ALL' ? [{label: '세목', key: 'name'}] : []), {label: '적요', key: 'desc'}, {label: '금액', key: 'amount'}, {label: '문서번호', key: 'docNo'}, {label: '작성', key: 'writer'}, {label: '전표', key: 'slip'}]), 'text/csv;charset=utf-8'); };
  HOME_ACTS.bYearGo = (el, v) => { budgetYearSet(v); };
  HOME_ACTS.expAudit = (el, v, e) => { expAuditOpen(); };
  HOME_ACTS.exaWrite = (el, v, e) => { exaWrite(el.dataset.k); };
  HOME_ACTS.exaPick = (el, v, e) => { exaPick(el.dataset.k); };
  HOME_ACTS.exaHide = (el, v, e) => { exaHide(el.dataset.k); };
  HOME_ACTS.exaUnhide = (el, v, e) => { exaUnhide(); };
  HOME_ACTS.exaRefresh = (el, v, e) => { if (typeof EVL === 'object') EVL.at = 0; exaCur = null; expAuditOpen(); };
