// GW 비서 · 결과보고 할 일 만들기(v1.100): 내 계획서 중 결과보고가 없는 것을 `보고서(사업명)` 할 일로 제안하고,
// 결과보고가 이미 올라간 할 일은 끝내자고 제안한다. 고르고 눌러야만 쓴다(미리보기 → 확인).
// 판정은 todo-plan.mjs 의 tdReportSync(순수 함수)가 하고, 이 조각은 화면과 쓰기만 맡는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const RPS = {run: 0, busy: false, loading: false, sug: null, pickC: new Set(), pickF: new Set(), pickR: new Set(), seen: new Set(), msg: '', note: '', stats: null};
  const RPS_LABEL = 'aria-label="결과보고 할 일 찾기"';
  const rpsAlive = () => !!$('#overlay .dlg[' + RPS_LABEL + ']');
  function rpsCompute() {
    if (typeof getPendingPlansList !== 'function' || !TD.list) return null;
    const from = todoAddDays(today(), -365); // 새해 첫날에도 지난해 계획서가 남아 있도록 달력 연도가 아니라 최근 1년을 본다
    const pend = getPendingPlansList({});
    const plans = (pend.allPlans || []).filter(p => String(p.date || '').slice(0, 10) >= from);
    return {plans: plans.map(p => ({id: p.id, docNo: p.docNo, date: p.date, reported: !!R.tdFinalReport(p, pend.reportDocs, pend.allPlans)})), sug: R.tdReportSync({plans, known: pend.allPlans || [], reports: pend.reportDocs || [], todos: TD.list, today: today(), origin: location.origin}), total: plans.length, learned: pend.learnedCount || 0};
  }
  // 홈의 '결과보고 확인'과 할 일 줄의 '결과보고 쓰기'가 쓰는 값. 학습 문서를 읽는 일이라 그릴 때마다가 아니라 자료나 할 일을 새로 읽었을 때 한 번만 셈한다.
  function todoReportNow() {
    const g = todoReportNow;
    if (g.v !== undefined && g.owner === currentKey && g.at === S.lastRefresh && g.list === TD.list) return g.v;
    let c = null; try { c = rpsCompute(); } catch (e) { logError('todo.report.count', e.message); }
    g.owner = currentKey; g.at = S.lastRefresh; g.list = TD.list;
    return (g.v = c ? {create: c.sug.create.length, finish: c.sug.finish.length, plans: c.plans} : null);
  }
  function rpsRefresh() {
    todoReportNow.v = undefined;
    const c = rpsCompute();
    RPS.sug = c ? c.sug : null; RPS.stats = c ? {total: c.total, learned: c.learned} : null;
    for (const x of RPS.sug ? RPS.sug.create : []) { const k = 'c' + x.planId; if (!RPS.seen.has(k)) { RPS.seen.add(k); RPS.pickC.add(x.planId); } }
    for (const x of RPS.sug ? RPS.sug.finish : []) { const k = 'f' + x.todoId; if (!RPS.seen.has(k)) { RPS.seen.add(k); RPS.pickF.add(x.todoId); } }
    for (const x of RPS.sug ? RPS.sug.refresh : []) { const k = 'r' + x.todoId; if (!RPS.seen.has(k)) { RPS.seen.add(k); RPS.pickR.add(x.todoId); } }
    rpsRender();
  }
  const rpsDue = x => `${x.late ? '일정 종료' : x.end ? '일정 ' + x.end.slice(5).replace('-', '/') + '까지' : '일정 미확인'} · 기한 ${x.due.slice(5).replace('-', '/')}`;
  function rpsBody() {
    const s = RPS.sug;
    if (!s) return `<p class="muted">${RPS.loading ? '내 할 일을 불러오는 중입니다…' : '할 일 또는 계획서 목록을 읽지 못했습니다. 그룹웨어를 새로고침한 뒤 다시 열어 주세요.'}</p>`;
    const create = s.create.length ? `<h3>새로 만들 할 일 <span class="muted">${s.create.length}건</span></h3><div class="rs-list" role="group" aria-label="새로 만들 할 일">${s.create.map(x => `<label class="rs-row"><input type="checkbox" data-act="rsPickC" data-k="${esc(x.planId)}" ${RPS.pickC.has(x.planId) ? 'checked' : ''} ${RPS.busy ? 'disabled' : ''}><span class="rs-main"><b>${esc(x.title)}</b><span class="rs-sub">${esc(x.planNo || '문서번호 없음')} · ${esc(rpsDue(x))}</span></span></label>`).join('')}</div>` : `<p class="muted">${RPS.loading ? '계획서를 확인하는 중입니다…' : '새로 만들 할 일이 없습니다.'}</p>`;
    const fin = s.finish.length ? `<h3>끝낼 할 일 <span class="muted">${s.finish.length}건 · 결과보고가 올라갔습니다</span></h3><div class="rs-list" role="group" aria-label="끝낼 할 일">${s.finish.map(x => `<label class="rs-row"><input type="checkbox" data-act="rsPickF" data-k="${esc(x.todoId)}" ${RPS.pickF.has(x.todoId) ? 'checked' : ''} ${RPS.busy ? 'disabled' : ''}><span class="rs-main"><b>${esc(x.title)}</b><span class="rs-sub">결과보고 ${esc(x.report.docNo || '')} (${esc(x.report.date.slice(5).replace('-', '/'))}) 연결 후 완료 처리</span></span></label>`).join('')}</div>` : '';
    const ref = s.refresh.length ? `<h3>메모 첫 줄을 고칠 할 일 <span class="muted">${s.refresh.length}건 · 일정이 바뀌었습니다</span></h3><div class="rs-list" role="group" aria-label="메모를 고칠 할 일">${s.refresh.map(x => `<label class="rs-row"><input type="checkbox" data-act="rsPickR" data-k="${esc(x.todoId)}" ${RPS.pickR.has(x.todoId) ? 'checked' : ''} ${RPS.busy ? 'disabled' : ''}><span class="rs-main"><b>${esc(x.title)}</b><span class="rs-sub">${esc(x.from)} → ${esc(x.to)}</span></span></label>`).join('')}</div>` : '';
    const sk = s.skipped.existing || s.skipped.similar ? `<p class="muted rs-note">이미 할 일이 있어 건너뜀 ${s.skipped.existing}건${s.skipped.similar ? ` · 비슷한 결과보고가 있어 제외 ${s.skipped.similar}건` : ''}</p>` : '';
    return create + fin + ref + sk;
  }
  function rpsFootHtml() {
    const n = RPS.pickC.size + RPS.pickF.size + RPS.pickR.size, avail = (RPS.sug ? RPS.sug.create.length + RPS.sug.finish.length + RPS.sug.refresh.length : 0);
    return `<button class="btn" data-act="closeOverlay">닫기</button><button class="btn primary" data-act="rsApply" id="rsGo" ${RPS.busy || !n || !avail ? 'disabled' : ''}>${RPS.busy ? '처리 중…' : `선택한 ${n}건 처리`}</button>`;
  }
  function rpsHtml() {
    const st = RPS.stats ? `일반기안문 계획서 ${RPS.stats.total}건을 확인했습니다(최근 1년 기안분).` : '';
    return `<div class="modal" data-act="closeOverlay"><div class="dlg rs-dlg" data-stop="1" role="dialog" ${RPS_LABEL} style="width:min(680px,94vw)"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2 class="u-mt-0">결과보고 할 일 찾기</h2>
<p class="muted">내가 상신한 계획서 중 결과보고가 없는 것을 <b>보고서(사업명)</b> 할 일로 만듭니다. 계획서 링크가 함께 연결되고, 기한은 일정이 끝난 뒤 7일입니다(이미 지났으면 오늘).</p>
${RPS.loading ? `<p class="rs-prog" role="status">계획서와 결과보고를 확인하는 중입니다. 최대 1분 걸립니다. 저장된 결과를 먼저 보여 드립니다.</p>` : `<p class="muted" role="status">${esc(st)}${RPS.note ? ' ' + esc(RPS.note) : ''}</p>`}
<div id="rsBody" aria-live="polite">${rpsBody()}</div>
${RPS.msg ? `<p class="rs-msg" role="status">${esc(RPS.msg)}</p>` : ''}
<div class="acts rs-foot u-jc-flex-end u-mt-12px" id="rsFoot">${rpsFootHtml()}</div></div></div>`;
  }
  function rpsRender() {
    if (!rpsAlive()) return;
    const body = $('#rsBody'), foot = $('#rsFoot');
    const scroll = $('#overlay .rs-list')?.scrollTop || 0;
    const wrap = $('#overlay .rs-dlg');
    if (!body || !wrap) return;
    $('#overlay').innerHTML = rpsHtml();
    const list = $('#overlay .rs-list'); if (list) list.scrollTop = scroll;
  }
  async function todoReportOpen() {
    if (!todoGwOk()) { toast('그룹웨어 ToDo에 연결하지 못했습니다. 그룹웨어를 새로고침한 뒤 다시 시도하세요.'); return; }
    if (typeof getPendingPlansList !== 'function' || typeof learnPatterns !== 'function') { toast('이 화면에서는 계획서를 찾을 수 없습니다.'); return; }
    closeOverlay(); S.paletteOpen = true;
    const run = ++RPS.run;
    Object.assign(RPS, {busy: false, loading: true, sug: null, msg: '', note: '', stats: null}); RPS.pickC.clear(); RPS.pickF.clear(); RPS.pickR.clear(); RPS.seen.clear();
    $('#overlay').innerHTML = rpsHtml();
    try { await todoLoad({force: true}); } catch (e) { logError('todo.report.load', e.message); }
    if (run !== RPS.run || !rpsAlive()) return;
    rpsRefresh();
    let lr = {};
    try { lr = await learnPatterns({limit: 12, budgetMs: 60000, quiet: true, onlyPlanReport: true}); } catch (e) { lr = {errMsg: e.message}; }
    if (run !== RPS.run || !rpsAlive()) return;
    RPS.loading = false;
    RPS.note = lr.errMsg ? '문서 목록을 확인하지 못해 저장된 결과로 보여 드립니다.' : lr.left ? `본문을 아직 확인하지 못한 문서 ${lr.left}건이 있습니다. 다시 열면 이어서 확인합니다.` : '';
    rpsRefresh();
  }
  async function rpsApply() {
    if (RPS.busy) return;
    RPS.busy = true; RPS.msg = ''; rpsRender();
    const out = {made: 0, done: 0, memo: 0, fail: []}, owner = currentKey;
    try {
      await todoLoad({force: true});
      const c = rpsCompute(), s = c ? c.sug : {create: [], finish: [], refresh: []};
      for (const x of s.create.filter(x => RPS.pickC.has(x.planId))) {
        const r = await todoCreate({title: x.title, start: x.start, due: x.due, memo: x.memo, meta: x.meta, dday: true});
        if (r.ok) out.made++; else { out.fail.push(`${x.title}: ${r.text || '저장하지 못했습니다'}`); if (r.uncertain) break; }
      }
      for (const f of s.finish.filter(f => RPS.pickF.has(f.todoId))) {
        const t = todoFind(f.todoId);
        if (!t) { out.fail.push(`${f.title}: 목록에서 찾지 못했습니다`); continue; }
        const sv = await todoSave(f.todoId, {meta: R.tdReportLink(t.meta, f.report)});
        if (!sv.ok) { out.fail.push(`${f.title}: ${sv.text || '연결을 저장하지 못했습니다'}`); continue; }
        try { await GW.todoSetDone(f.todoId, true); out.done++; if (typeof todoDoneSource === 'function') todoDoneSource(t, owner); } catch (e) { out.fail.push(`${f.title}: 연결은 했지만 완료 처리에 실패했습니다`); }
      }
      for (const x of s.refresh.filter(x => RPS.pickR.has(x.todoId))) {
        const sv = await todoSave(x.todoId, {memo: x.memo});
        if (sv.ok) out.memo++; else out.fail.push(`${x.title}: ${sv.text || '메모를 저장하지 못했습니다'}`);
      }
      await todoLoad({force: true});
    } catch (e) { logError('todo.report.apply', e.message); out.fail.push(todoErr(e)); }
    finally { RPS.busy = false; }
    RPS.msg = [out.made && `할 일 ${out.made}건을 만들었습니다.`, out.done && `${out.done}건을 완료 처리했습니다.`, out.memo && `메모 ${out.memo}건을 고쳤습니다.`, out.fail.length && `실패 ${out.fail.length}건: ${out.fail.join(' / ')}`].filter(Boolean).join(' ') || '처리한 것이 없습니다.';
    RPS.pickC.clear(); RPS.pickF.clear(); RPS.pickR.clear(); RPS.seen.clear();
    rpsRefresh();
    if (typeof renderMain === 'function' && S.view === 'mytodo') renderMain();
    else if (S.view === 'home' && typeof homePartialRefresh === 'function') homePartialRefresh();
  }
  HOME_ACTS.tdReportOpen = () => { todoReportOpen(); };
  HOME_ACTS.rsPickC = el => { if (el.checked) RPS.pickC.add(el.dataset.k); else RPS.pickC.delete(el.dataset.k); const f = $('#rsFoot'); if (f) f.innerHTML = rpsFootHtml(); };
  HOME_ACTS.rsPickF = el => { if (el.checked) RPS.pickF.add(el.dataset.k); else RPS.pickF.delete(el.dataset.k); const f = $('#rsFoot'); if (f) f.innerHTML = rpsFootHtml(); };
  HOME_ACTS.rsPickR = el => { if (el.checked) RPS.pickR.add(el.dataset.k); else RPS.pickR.delete(el.dataset.k); const f = $('#rsFoot'); if (f) f.innerHTML = rpsFootHtml(); };
  HOME_ACTS.rsApply = () => { rpsApply(); };