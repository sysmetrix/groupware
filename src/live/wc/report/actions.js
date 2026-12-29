// GW 비서 · 흐름·보고 영역 화면 처리기 및 뒤로·앞으로 자리 등록 (v1.258).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  HOME_ACTS.mkWeekly = () => { makeWeekly(); };
  HOME_ACTS.wkPreset = (el, v) => { reportPreset(v); };
  HOME_ACTS.rpReload = () => { reportLoadDash(true); };
  HOME_ACTS.rpScope = (el, v) => {
    const w = reportState();
    w.scope = v === 'dept' ? 'dept' : 'mine';
    w.filter = {bucket: '', project: '', kind: '', q: ''}; w.showAll = false;
    renderMain();
    reportEnsure();
  };
  HOME_ACTS.rpFilterBucket = (el, v) => { const w = reportState(); w.filter.bucket = w.filter.bucket === v ? '' : v; w.showAll = false; renderMain(); };
  HOME_ACTS.rpFilterProj = (el, v) => { const w = reportState(); w.filter.project = w.filter.project === v ? '' : v; w.showAll = false; renderMain(); };
  HOME_ACTS.rpFilterKind = (el, v) => { const w = reportState(); w.filter.kind = w.filter.kind === v ? '' : v; w.showAll = false; renderMain(); };
  HOME_ACTS.rpFilterClear = () => { const w = reportState(); w.filter = {bucket: '', project: '', kind: '', q: ''}; w.showAll = false; renderMain(); };
  HOME_ACTS.rpSearch = (el, v) => {
    const w = reportState();
    w.filter.q = String(v ?? (el && el.value) ?? '');
    w.showAll = false;
    if (typeof reportDashSyncList !== 'function' || !reportDashSyncList()) renderMain();
  };
  HOME_ACTS.rpListMore = () => { const w = reportState(); w.showAll = !w.showAll; if (typeof reportDashSyncList !== 'function' || !reportDashSyncList()) renderMain(); };
  HOME_ACTS.rpDashXlsx = () => {
    const w = reportState(), rows = Array.isArray(w.lastFiltered) ? w.lastFiltered : [];
    if (!rows.length) { toast('내려받을 실적 항목이 없습니다.'); return; }
    try {
      const {from, to} = w.range, scopeNm = w.scope === 'dept' ? '우리 부서' : '내 업무';
      const bytes = R.docExportXlsx({
        title: `기간 실적 현황 (${scopeNm}, ${from} ~ ${to})`,
        sub: [`총 ${rows.length}건 · 기준 시각 ${reportCollectedAt(new Date())}`],
        head: ['일자', '사업·구분', '유형', '제목 · 내용', '문서번호', '상태 · 발송처'],
        rows: rows.map(it => [it.date || '', it.project || '', it.kind || '', it.title || '', it.docNo || '', [it.status, it.from].filter(Boolean).join(' · ')]),
        widths: [12, 20, 12, 44, 18, 18], center: [0, 2], landscape: true, sheet: '기간 실적',
      });
      const name = `실적현황_${from}_${to}.xlsx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name);
      toast(`엑셀(XLSX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('엑셀 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.rpBasketToggle = el => {
    const k = String(el.dataset.k || ''); if (!k) return;
    const w = reportState();
    if (w.basket.has(k)) w.basket.delete(k); else w.basket.add(k);
    renderMain();
  };
  HOME_ACTS.rpBasketAddShown = () => {
    const w = reportState();
    let n = 0;
    const src = Array.isArray(w.lastFiltered) && w.lastFiltered.length
      ? w.lastFiltered.slice(0, 100).map(it => it.id)
      : [...root.querySelectorAll('#main [data-act="rpBasketToggle"]')].map(b => b.dataset.k);
    for (const k of src) {
      if (k && !w.basket.has(k) && n < 100) { w.basket.add(k); n++; }
    }
    renderMain();
    toast(n ? `${n}건을 보고서 바구니에 담았습니다.` : '보이는 항목이 이미 모두 담겨 있습니다.');
  };
  HOME_ACTS.rpBasketClear = () => {
    const w = reportState(); w.basket.clear();
    if (S.view === 'report' && w.built) reportApplyBuilt(true);
    renderMain();
  };
  HOME_ACTS.rpMakeFromBasket = async () => {
    const w = reportState(), original = S.weekly;
    if (original.trim() && !(typeof askConfirm === 'function' ? await askConfirm('담은 항목으로 초안 만들기', '작성 중인 초안을 담은 항목으로 바꿀까요? 기존 초안은 복구본으로 보관합니다.', '변경') : confirm('작성 중인 초안을 담은 항목으로 바꿀까요? 기존 초안은 복구본으로 보관합니다.'))) return;
    const owner = currentKey;
    w.template = w.scope === 'dept' ? 'dept' : 'personal';
    const key = `${w.range.from.replaceAll('-', '')}:${w.range.to.replaceAll('-', '')}`;
    if (w.cache.key !== key) await reportFetchPeriod({needDept: w.template === 'dept', force: false});
    if (currentKey !== owner || reportState() !== w) return;
    if (original.trim() && !store.set('weeklyRecovery', {at: Date.now(), text: original})) { toast('복구본을 저장할 수 없어 기존 초안을 유지했습니다.'); return; }
    w.excluded.clear(); w.aiDiff = null; w.aiErr = '';
    reportApplyBuilt(true);
    go('report');
    toast(`담은 ${w.basket.size}건으로 초안을 만들었습니다.`);
  };
  HOME_ACTS.rpToEditor = () => {
    const w = reportState();
    w.template = w.scope === 'dept' ? 'dept' : 'personal';
    go('report');
  };
  HOME_ACTS.rpOpenDoc = el => {
    const url = String(el.dataset.url || ''), title = String(el.dataset.title || '문서');
    if (url && typeof openUrl === 'function') openUrl(url, {title});
  };
  HOME_ACTS.rpTemplate = (el, v) => {
    const w = reportState(); w.template = v || 'personal'; w.built = null; w.aiDiff = null; w.aiErr = '';
    renderMain();
  };
  HOME_ACTS.rpSourceToggle = el => {
    const k = String(el.dataset.k || ''); if (!k) return;
    const w = reportState(); w.sources[k] = !w.sources[k];
    if (w.built) reportApplyBuilt(true);
    renderMain();
  };
  HOME_ACTS.rpEdMode = (el, v) => {
    const w = reportState(); w.editorMode = v === 'struct' ? 'struct' : 'text';
    if (w.editorMode === 'struct' && !w.built && (w.cache.docs || w.cache.dept)) reportApplyBuilt(false);
    renderMain();
  };
  HOME_ACTS.rpItemToggle = el => {
    const k = String(el.dataset.k || ''); if (!k) return;
    const w = reportState();
    if (el.checked) w.excluded.delete(k); else w.excluded.add(k);
    reportApplyBuilt(true);
    renderMain();
  };
  HOME_ACTS.rpSecToggle = el => {
    const secId = String(el.dataset.k || ''); if (!secId) return;
    const w = reportState(), sec = w.built && Array.isArray(w.built.sections) ? w.built.sections.find(s => s.id === secId) : null;
    if (!sec || !sec.items.length) return;
    const allOn = sec.items.every(it => !w.excluded.has(it.id));
    for (const it of sec.items) { if (allOn) w.excluded.add(it.id); else w.excluded.delete(it.id); }
    reportApplyBuilt(true);
    renderMain();
  };
  HOME_ACTS.rpManualAdd = () => {
    const w = reportState(), inp = $('#rpManualIn'), txt = String((inp && inp.value) || w.manualDraft || '').trim();
    if (!txt) { toast('추가할 실적 내용을 입력하세요.'); return; }
    w.manual.push({id: 'man:' + Date.now(), text: txt.slice(0, 160), date: today()});
    w.manualDraft = '';
    if (w.built) reportApplyBuilt(true);
    else {
      const addLine = `  - ${txt.slice(0, 160)}`;
      S.weekly = S.weekly.trim() ? S.weekly.trimEnd() + '\n' + addLine : `□ 업무 실적\n\n○ 기타 실적·회의·활동\n${addLine}`;
      saveLocal();
    }
    renderMain();
    $('#rpManualIn')?.focus({preventScroll: true});
    toast('실적 항목을 추가했습니다.');
  };
  HOME_ACTS.rpManualDel = el => {
    const k = String(el.dataset.k || ''); if (!k) return;
    const w = reportState(); w.manual = w.manual.filter(x => x.id !== k);
    if (w.built) reportApplyBuilt(true);
    renderMain();
  };
  HOME_ACTS.rpAiPolish = async (el, v) => {
    const w = reportState();
    if (w.aiBusy || !S.weekly.trim()) return;
    if (typeof gated === 'function' && gated('aiAssistant')) return;
    if (typeof teamReportPolish !== 'function') { toast('AI 다듬기 기능을 사용할 수 없습니다.'); return; }
    const allow = typeof aiConsentIds === 'function' ? aiConsentIds() : (typeof aiConnected === 'function' ? aiConnected().map(x => x.id) : []);
    if (!allow.length) { toast('AI가 연결되어 있지 않습니다. 설정에서 먼저 연결해 주세요.'); return; }
    const consent = typeof teamDraftConsentText === 'function' ? teamDraftConsentText('작성 중인 보고서 초안', allow) : '보고서 초안을 연결된 외부 AI로 보냅니다.';
    if (!(await cAct(el, 'AI로 보고서 다듬기', consent + ' 기존 초안은 바로 덮어쓰지 않고 비교 화면으로 보여 드립니다.', '보내고 다듬기'))) return;
    const owner = currentKey, before = S.weekly;
    w.aiBusy = true; w.aiErr = ''; w.aiDiff = null; renderMain();
    try {
      const r = await teamReportPolish(v || 'formal', before, {allow, owner});
      if (currentKey !== owner || reportState() !== w) return;
      if (!r.ok) { w.aiErr = r.text || 'AI 다듬기에 실패했습니다.'; }
      else { w.aiDiff = {text: r.text, unknown: r.unknown || [], clipped: !!r.clipped, diff: R.reportDiffLines(before, r.text)}; }
    } catch (e) { if (currentKey === owner) w.aiErr = String((e && e.message) || e); }
    finally { if (currentKey === owner && reportState() === w) { w.aiBusy = false; renderMain(); } }
  };
  HOME_ACTS.rpAiApply = () => {
    const w = reportState(); if (!w.aiDiff) return;
    if (S.weekly.trim()) store.set('weeklyRecovery', {at: Date.now(), text: S.weekly});
    S.weekly = w.aiDiff.text; w.built = null; w.aiDiff = null; w.aiErr = '';
    saveLocal(); renderMain(); toast('AI 제안을 적용했습니다. 이전 글은 복구본에 보관했습니다.');
  };
  HOME_ACTS.rpAiCancel = () => { const w = reportState(); w.aiDiff = null; w.aiErr = ''; renderMain(); };

  HOME_ACTS.recoverWeekly = async el => { const r = store.get('weeklyRecovery', null); if (r?.text?.trim() && await cAct(el, '이전 초안으로 바꾸기', '보관된 이전 초안으로 바꿀까요? 현재 초안도 복구본으로 보관합니다.', '변경')) { const old = S.weekly; if (!store.set('weeklyRecovery', {at: Date.now(), text: old})) { toast('현재 초안을 보관할 수 없어 복구하지 않았습니다.'); return; } S.weekly = r.text; if (!saveLocal()) { S.weekly = old; store.set('weeklyRecovery', r); toast('저장하지 못해 복구하지 않았습니다.'); return; } if (typeof reportState === 'function') reportState().built = null; renderMain(); toast('복구본을 불러왔습니다.'); } };
  HOME_ACTS.richWeekly = () => { if (!S.weekly.trim()) { toast('복사할 초안이 없습니다.'); return; } const text = weeklyExportText(); copyRich(weeklyHtml(text), text); };
  HOME_ACTS.dlWeekly = () => { if (S.weekly.trim()) download(`업무실적보고서_${today()}.txt`, weeklyExportText()); else toast('저장할 초안이 없습니다.'); };
  HOME_ACTS.dlWeeklyHtml = () => { if (S.weekly.trim()) download(`업무실적보고서_${today()}.html`, weeklyExportDocumentHtml(weeklyExportText()), 'text/html;charset=utf-8'); else toast('저장할 초안이 없습니다.'); };
  HOME_ACTS.printWeekly = () => { if (!S.weekly.trim()) { toast('인쇄할 초안이 없습니다.'); return; } const w = window.open('', '_blank'); if (w) { w.document.write(weeklyExportDocumentHtml(weeklyExportText())); w.document.close(); setTimeout(() => w.print(), 400); } };
  const reportBuiltIfFresh = () => { const w = reportState(); return w.built && w.built.fullText === S.weekly ? w.built : null; };
  HOME_ACTS.dlWeeklyHwpx = () => {
    if (!S.weekly.trim()) { toast('저장할 초안이 없습니다.'); return; }
    try {
      const b = reportBuiltIfFresh(), text = weeklyExportText();
      const parsed = typeof R.reportParseForHwpx === 'function' ? R.reportParseForHwpx(text, {summary: (b && b.summaryRows) || [], detailHead: (b && b.detailHead) || [], detailRows: (b && b.detailRows) || []}) : null;
      const bytes = parsed && typeof R.docExportReportHwpx === 'function' ? R.docExportReportHwpx(parsed) : R.docExportHwpx(weeklyExportTable());
      const name = `업무실적보고서_${today()}.hwpx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/hwp+zip'}), name);
      toast(`한글(HWPX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('한글 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.dlWeeklyXlsx = () => {
    if (!S.weekly.trim()) { toast('저장할 초안이 없습니다.'); return; }
    try {
      const b = reportBuiltIfFresh(), t = weeklyExportTable();
      const sheets = typeof R.reportBuildXlsxSheets === 'function' ? R.reportBuildXlsxSheets({title: t.title, meta: t.sub, text: weeklyExportText(), detailHead: (b && b.detailHead) || [], detailRows: (b && b.detailRows) || [], budgetRows: (b && b.budgetRows) || []}) : null;
      const bytes = sheets && typeof R.docExportXlsxSheets === 'function' ? R.docExportXlsxSheets(sheets) : R.docExportXlsx(t);
      const name = `업무실적보고서_${today()}.xlsx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name);
      toast(`엑셀(XLSX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('엑셀 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.dlBrief = () => { download(`그룹웨어_브리핑_${today()}.html`, briefExportHtml(), 'text/html;charset=utf-8'); };
  HOME_ACTS.dlBriefHwpx = () => {
    try {
      const t = briefExportTable(), bytes = R.docExportHwpx(t), name = `그룹웨어_브리핑_${today()}.hwpx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/hwp+zip'}), name);
      toast(`한글(HWPX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('한글 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.dlBriefXlsx = () => {
    try {
      const t = briefExportTable(), bytes = R.docExportXlsx(t), name = `그룹웨어_브리핑_${today()}.xlsx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name);
      toast(`엑셀(XLSX) 파일로 내려받았습니다: ${name}`);
    } catch (err) { toast('엑셀 파일을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  };
  HOME_ACTS.printBrief = () => { const w = window.open('', '_blank'); if (w) { w.document.write(briefExportHtml()); w.document.close(); setTimeout(() => w.print(), 400); } };
  HOME_ACTS.richBrief = () => { copyRich(briefHtml(), briefExportText()); };
  HOME_ACTS.rpBriefItem = el => { const k = String(el.dataset.k || ''); if (k && typeof selectAction === 'function') selectAction(k, {openDocument: true}); };
  HOME_ACTS.homeBriefOpen = () => { openHomeBriefModal(); };
  HOME_ACTS.rpGoBrief = () => { closeOverlay(); go('briefing'); };
  HOME_ACTS.rpAuditRefresh = () => { reportAuditRefresh(); };
  HOME_ACTS.rpAuditXlsx = () => { reportAuditExportXlsx(); };
  HOME_ACTS.rpAuditRange = (el, v) => { reportAuditSetRange(v); };
  HOME_ACTS.rpAuditDept = () => { reportAuditDeptLoad(); };
  HOME_ACTS.rpAuditAi = el => { reportAuditAiSuggest(el); };
  HOME_ACTS.rpAuditAiClear = () => { const w = reportState(); w.audit.aiMatches = []; w.audit.aiErr = ''; if (S.view === 'briefing') renderMain(); };
  HOME_ACTS.rpAuditMark = el => { openReportAuditMarkModal(el.dataset.id); };
  HOME_ACTS.rpAuditOverrides = () => { openReportAuditOverridesModal(); };
  HOME_ACTS.rpAuditSaveMatch = el => {
    const pid = el.dataset.id, rid = ($('#rpOvSel') || {}).value || '', docNo = (($('#rpOvDocNo') || {}).value || '').trim(), note = (($('#rpOvNote') || {}).value || '').trim();
    if (!rid || rid === '__direct__') { reportAuditDirectComplete(pid, docNo, note); return; }
    reportAuditQuickMatch(pid, rid, note, true);
  };
  HOME_ACTS.rpAuditSaveExclude = el => {
    const pid = el.dataset.id, reason = (($('#rpOvReason') || {}).value || '').trim() || '점검 대상 제외';
    if (!reportAuditSaveOverride(pid, {type: 'exclude', reason})) return;
    const w = reportState();
    if (w.audit && Array.isArray(w.audit.aiMatches)) w.audit.aiMatches = w.audit.aiMatches.filter(m => String(m.planId) !== String(pid));
    closeOverlay();
    if (S.view === 'briefing') renderMain();
    toast('점검 제외로 저장했습니다.');
  };
  HOME_ACTS.rpAuditQuickMatch = el => { reportAuditQuickMatch(el.dataset.id, el.dataset.rid, el.dataset.note || ''); };
  HOME_ACTS.rpAuditClearOv = el => {
    if (!reportAuditClearOverride(el.dataset.id)) return;
    if (S.view === 'briefing') renderMain();
    openReportAuditOverridesModal();
    toast('수동 판정을 해제했습니다.');
  };

  // 뒤로·앞으로 자리 등록(NAV_AT)
  if (typeof NAV_AT === 'object') {
    NAV_AT.overview = {
      at: () => { const w = reportState(); return [w.scope, w.preset, w.range.from, w.range.to].join('|'); },
      put: v => { const [sc, pr, fr, to] = String(v || '').split('|'); const w = reportState(); w.scope = sc === 'dept' ? 'dept' : 'mine'; w.preset = pr || ''; if (pr) w.range = reportRange(pr); else if (fr && to) w.range = {from: fr, to}; },
      then: () => { reportEnsure(); },
    };
    NAV_AT.report = {at: () => reportState().template + '|' + reportState().editorMode, put: v => { const [tpl, md] = String(v || '').split('|'); const w = reportState(); if (tpl) w.template = tpl; if (md) w.editorMode = md; }};
  }
