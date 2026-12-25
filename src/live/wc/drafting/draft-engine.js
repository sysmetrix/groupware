// GW 비서 · 기안 패턴 학습 및 풀 자동 기입 엔진
// 사용자 본인의 지난 결재문서(제목·기록물철·기본항목·참조문서·본문 문단 서식)를 읽어 조직 서식 그대로 새 기안을 채운다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- 학습 데이터 저장소 ----------
  const PAT_KEY = 'patterns';
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const patTtlMs = () => ((typeof POLICY !== 'undefined' && POLICY && Number(POLICY.retentionDays)) || 90) * 86400000;
  const patLoad = () => {
    const p = store.get(PAT_KEY, null);
    if (!p || !p.docs) return {v: 1, docs: {}};
    const cut = Date.now() - patTtlMs(), docs = {};
    for (const [k, d] of Object.entries(p.docs)) if (d && (!d.learnedAt || d.learnedAt >= cut)) docs[k] = d;
    return {...p, docs};
  };
  const patSaveDoc = doc => { try { const p = patLoad(); const d = {...doc, body: doc.body ? String(doc.body).slice(0, 4000) : '', learnedAt: Date.now()}; p.docs[d.id] = d; p.at = Date.now(); if (!store.set(PAT_KEY, p)) S.storageError = true; } catch (e) { logError('patSaveDoc', e.message); } };
  const patModel = () => R.buildPatternModel(Object.values(patLoad().docs));
  const HR_FORMS = /^(36|40|43|1012|1021)$/;
  let learning = null, learningOwner = null, learningEpoch = null, patternOwner = null, patternEpoch = null;
  const learningListeners = new Set();
  let learningProgress = null;
  function syncPatternSession() { if (patternOwner !== currentKey || patternEpoch !== S.apEpoch) { patternOwner = currentKey; patternEpoch = S.apEpoch; learningProgress = null; getPendingPlansList.sub = {}; } }
  function reportLearning(progress) {
    learningProgress = progress;
    for (const listener of learningListeners) { try { listener(progress); } catch {} }
  }
  // 결재 완료 문서 한 건을 보이지 않는 창에서 열어 기본항목과 본문을 읽는다 (조회만, 저장·상신 없음)
  async function readDocPattern(it) {
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;left:-3000px;top:0;width:1300px;height:800px;opacity:0;pointer-events:none';
    fr.src = `${location.origin}/#popup?MicroModuleCode=ea&callComp=UCAP001&diKeyCode=${encodeURIComponent(it.id)}&tiKeyCode=${encodeURIComponent(it.ti || 'mg_20160303185413307')}`;
    document.body.appendChild(fr);
    const out = {id: it.id, docNo: it.docNo || '', title: it.title || '', form: it.form || '', date: it.date || '', at: Date.now()};
    try {
      let d, t0 = Date.now(), tab = null;
      while (Date.now() - t0 < 25000) {
        try { d = fr.contentDocument; } catch { await wait(150); continue; }
        if (d && d.body) {
          tab = [...d.querySelectorAll('*')].find(e => e.children.length <= 1 && (e.innerText || '').trim() === '기본항목');
          if (tab) break;
        }
        await wait(150);
      }
      try { if (fr.contentWindow) installGuard(fr.contentWindow); } catch {}
      if (!tab) throw new Error('기본항목 탭을 찾지 못했습니다');
      tab.click();
      let txt = '';
      t0 = Date.now();
      while (Date.now() - t0 < 12000) { txt = d.body.innerText; if (/기록물철\t/.test(txt)) break; await wait(150); }
      const g = k => { const m = txt.match(new RegExp(k + '\\t([^\\n]*)')); return m ? m[1].trim() : ''; };
      out.binder = g('기록물철'); out.open = g('공개여부'); out.urgent = g('긴급여부'); out.sec = g('보안여부'); out.docKind = g('문서구분'); out.sender = g('발신인명');
      const refm = txt.slice(txt.lastIndexOf('참조문서')).match(/\S+-\d+\([^\n]*/g);
      out.refs = refm ? refm.slice(0, 3) : [];
      try {
        t0 = Date.now();
        while (Date.now() - t0 < 8000) {
          const ctrl = d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl;
          if (ctrl) { const s = String(ctrl.GetFieldText('_F_CONTENTS_') || ''); if (s.trim()) { out.body = s; out.runday = String(ctrl.GetFieldText('doc_runday') || ''); break; } }
          await wait(150);
        }
      } catch {}
    } catch (e) { out.err = e.message; }
    try { fr.src = 'about:blank'; } catch {}
    fr.remove();
    return out;
  }
  // 아직 학습하지 않은 내 결재문서를 읽어 패턴을 보강한다 (onlyPlanReport=true면 일반기안문 계획·결과보고만 우선 대상)
  async function learnPatterns({limit = 30, budgetMs = 100000, conc = 4, quiet = true, onlyPlanReport = false} = {}) {
    syncPatternSession();
    const owner = currentKey, epoch = S.apEpoch, live = () => currentKey === owner && S.apEpoch === epoch && getUserKey() === owner;
    const stopped = () => ({done: 0, errors: 1, errMsg: '계정 또는 세션이 변경되어 학습을 중단했습니다'});
    if (!live() || owner === 'default') return stopped();
    if (learning && learningOwner === owner && learningEpoch === epoch) return learning;
    learningOwner = owner; learningEpoch = epoch;
    const task = (async () => {
      let done = 0;
      try {
        reportLearning({phase: 'listing', done: 0, errors: 0, total: null});
        const sub = await GW.submittedRange({days: 365, size: 400});
        if (!live()) return stopped();
        const have = patLoad().docs;
        const planReports = sub.docs.filter(d => /^일반기안문/.test(d.form || '') && /(계획|결과보고)/.test(d.title || ''));
        const subMap = {}; for (const d of planReports) subMap[d.docId] = {id: d.docId, ti: d.tiKeyCode, title: d.title, form: d.form, docNo: d.docNo, date: d.date, unlearned: true};
        if (typeof getPendingPlansList === 'function') getPendingPlansList.sub = subMap;
        const base = onlyPlanReport ? [...planReports.filter(d => /결과보고/.test(d.title || '')), ...planReports.filter(d => !/결과보고/.test(d.title || ''))] : sub.docs.filter(d => !HR_FORMS.test(d.tiKeyCode));
        const fresh = base.filter(d => !have[d.docId]);
        const todo = fresh.slice(0, limit).map(d => ({id: d.docId, ti: d.tiKeyCode, title: d.title, form: d.form, docNo: d.docNo, date: d.date}));
        const total = todo.length;
        reportLearning({phase: 'reading', done: 0, errors: 0, total});
        if (!todo.length) return {done: 0, errors: 0, left: 0};
        if (!quiet) toast(`내 기안 패턴을 학습하는 중입니다 (${todo.length}건)…`);
        const t0 = Date.now(); let errors = 0;
        const worker = async () => { while (live() && todo.length && Date.now() - t0 < budgetMs) { const r = await readDocPattern(todo.shift()); if (!live()) return; if (!r.err) { patSaveDoc(r); done++; } else errors++; reportLearning({phase: 'reading', done, errors, total}); } };
        await Promise.all(Array.from({length: conc}, worker));
        if (!live()) return stopped();
        return {done, errors, left: fresh.length - done - errors};
      } catch (e) { if (!live()) return stopped(); logError('learnPatterns', e.message); return {done, errors: 1, errMsg: e.message}; }
    })();
    learning = task; task.finally(() => { if (learning === task) { learning = null; learningOwner = null; learningEpoch = null; } });
    return task;
  }
  // ---------- 결과보고 대상(미작성 계획서) 선별 ----------
  function getPendingPlansList(lr = {}) {
    syncPatternSession();
    const learnedMap = patLoad().docs, allLearned = Object.values(learnedMap), mergedMap = {...(getPendingPlansList.sub || {}), ...learnedMap};
    const docs = Object.values(mergedMap).filter(d => /^일반기안문/.test(d.form || '') && (!d.binder || !/^접수문서/.test(d.binder)));
    const plans = docs.filter(d => /계획(\(안\)|\(변경\))?$/.test(String(d.title).trim()) && !/결과/.test(d.title) && !/변경\s*(\(\d+차\))?\s*계획|계획\s*\(변경\)|계획\s*변경/.test(d.title));
    const reportedNos = new Set(), reportedCores = new Set();
    const core = t => R.patternTokens(R.planToResultTitle(t).replace(/\s*(운영|참가)?\s*결과보고.*$/, '')).join(' ');
    for (const d of docs) { if (!/결과보고/.test(d.title)) continue; for (const r of d.refs || []) { const m = String(r).match(/^(\S+?)\(/); if (m) reportedNos.add(m[1]); } reportedCores.add(core(d.title)); }
    const pending = plans.filter(p => !p.docNo || !reportedNos.has(p.docNo)).map(p => ({...p, similarReport: !!core(p.title) && reportedCores.has(core(p.title))})).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    // 할 일 영역(결과보고 할 일 만들기)이 쓴다: 결과보고 연결 여부를 가린 전체 계획서와 결과보고 문서(참조 번호 포함)
    pending.allPlans = plans.map(p => ({...p, reported: !!(p.docNo && reportedNos.has(p.docNo)), similarReport: !!core(p.title) && reportedCores.has(core(p.title))}));
    pending.reportDocs = docs.filter(d => /결과보고/.test(d.title || ''));
    pending.totalPlans = plans.length; pending.excludedCount = plans.length - pending.length; pending.learnedCount = allLearned.length;
    pending.learnErrors = (lr && lr.errors) || 0; pending.learnLeft = (lr && lr.left) || 0;
    return pending;
  }
  async function openResultPlanPicker() {
    if (gated('draftResult')) return;
    closeOverlay(); S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg rpt-pick-dlg" data-stop="1" role="dialog" aria-label="결과보고 대상 계획서 선택">`
      + `<div class="rpt-pick-head"><div><h2>결과보고 대상 계획서 선택</h2><div class="muted">최근 1년 일반기안문 계획서를 바로 조회·검색합니다. 선택 시 기록물철·본문·참조문서를 이어받습니다.</div></div><button class="btn icon ghost" data-act="closeHelp" aria-label="닫기">${ic('x')}</button></div>`
      + `<div class="rpt-pick-body"><div class="rpt-pick-tools"><input class="inp" id="planSearch" type="search" placeholder="계획서 제목·문서번호·기록물철 검색…" autocomplete="off"><label class="rpt-pick-toggle"><input type="checkbox" id="planHideSimilar"><span>유사 보고 제외</span></label></div>`
      + `<div id="planProgress" class="plan-progress" role="status" aria-live="polite"><div class="plan-progress-head"><span class="plan-progress-icon">${ic('doc')}</span><div><b id="planProgressTitle">일반기안문 목록을 확인하고 있습니다</b><div id="planProgressDetail">저장된 결과를 먼저 보여 드리고 최근 1년 일반기안문을 조회합니다.</div></div><span id="planElapsed" class="plan-elapsed">0초 경과</span></div><div class="plan-progress-track" role="progressbar" aria-label="문서 분석 진행 상태"><div id="planProgressFill" class="plan-progress-fill indeterminate"></div></div><div class="plan-progress-foot"><span id="planProgressCount">대상 문서 확인 중</span><span>일반기안문 계획·결과보고만 분석합니다</span></div></div>`
      + `<div id="planPickerList" class="rpt-plan-list"></div></div>`
      + `<div class="rpt-pick-foot"><span class="muted">결과보고 참조번호가 일치한 계획서는 자동 제외</span><button class="btn sm" data-act="closeHelp">닫기 (Esc)</button></div></div></div>`;
    const el = $('#planPickerList'), progressEl = $('#planProgress'), searchEl = $('#planSearch'), hideSimEl = $('#planHideSimilar'), started = Date.now();
    const current = () => $('#planPickerList') === el && $('#planProgress') === progressEl;
    let lastLr = {}, lastLoading = true;
    function renderPlans(lr = {}, loading = false) {
      if (!current()) return;
      lastLr = lr; lastLoading = loading;
      const pending = getPendingPlansList(lr);
      const q = String(searchEl?.value || '').trim().toLowerCase();
      const hideSim = !!(hideSimEl && hideSimEl.checked);
      const filtered = pending.filter(p => (!hideSim || !p.similarReport) && (!q || `${p.title || ''} ${p.docNo || ''} ${p.binder || ''}`.toLowerCase().includes(q)));
      if (!pending.length) { el.innerHTML = loading ? '<div class="plan-empty">저장된 대상이 없습니다. 새 문서를 확인하고 있습니다.</div>' : lr.errMsg ? `<div class="plan-empty">문서 목록을 확인하지 못해 저장된 ${pending.learnedCount || 0}건만 살펴보았습니다.</div>` : `<div class="empty"><div class="ill">${ic('check')}</div><b>현재 확인한 문서에서 대상을 찾지 못했습니다</b>일반기안문 계획서 ${pending.totalPlans || 0}건(학습 ${pending.learnedCount || 0}건) 기준입니다.${pending.learnErrors ? ` 일부 문서 ${pending.learnErrors}건은 읽지 못했습니다.` : ''}${pending.learnLeft ? ` 아직 본문 미확인 문서 ${pending.learnLeft}건이 있습니다.` : ''}</div>`; return; }
      if (!filtered.length) { el.innerHTML = `<div class="plan-empty">검색 조건과 일치하는 계획서가 없습니다 (전체 후보 ${pending.length}건).</div>`; return; }
      const scrollTop = el.scrollTop, active = el.getRootNode().activeElement;
      const focusedPlan = el.contains(active) ? active.closest('[data-id]')?.dataset.id : null;
      const scopeNote = loading ? '저장된 결과를 먼저 표시합니다. 추가 분석 중 결과가 바뀔 수 있으니 선택 전 확인하세요.' : `일반기안문 계획서 ${pending.totalPlans}건 중 후보 ${pending.length}건${pending.excludedCount ? ` (참조 연결 ${pending.excludedCount}건 제외)` : ''}${q || hideSim ? ` · 표시 ${filtered.length}건` : ''}`;
      el.innerHTML = `<p class="plan-list-note">${scopeNote}</p>` + (pending.learnErrors ? `<p role="status">일부 문서를 조회하지 못했습니다. 결과보고 유무를 원문에서 확인하세요.</p>` : '') + filtered.map(p => `<div class="rpt-plan-row" role="button" tabindex="0" data-act="selectPlanForResult" data-id="${esc(p.id)}"><div class="rpt-plan-main"><div class="rpt-plan-title">${esc(p.title)}${p.similarReport ? ' <span class="rpt-plan-warn">유사 보고 있음</span>' : ''}${p.unlearned ? ' <span class="rpt-plan-tag">선택 시 본문 읽음</span>' : ''}</div><div class="rpt-plan-meta"><span>${esc(p.docNo || '-')}</span><span>시행 ${esc((p.runday || '').replace(/^.*\((.*)\)$/, '$1') || String(p.date || '').slice(0, 10))}</span><span>${esc(p.binder || '기록물철 선택 시 확인')}</span></div></div><span class="btn sm primary">작성</span></div>`).join('');
      el.scrollTop = scrollTop;
      if (focusedPlan) [...el.querySelectorAll('[data-id]')].find(item => item.dataset.id === focusedPlan)?.focus({preventScroll: true});
    }
    if (searchEl) searchEl.addEventListener('input', () => renderPlans(lastLr, lastLoading));
    if (hideSimEl) hideSimEl.addEventListener('change', () => renderPlans(lastLr, lastLoading));
    function updateProgress(p) {
      if (!current() || !p || p.phase === 'listing') return;
      const completed = p.done + p.errors, elapsed = (Date.now() - started) / 1000, remaining = p.total - completed;
      const estimate = completed >= 3 && remaining > 0 ? ` · 약 ${Math.max(1, Math.ceil(elapsed * remaining / completed))}초 남음 (추정)` : '';
      progressEl.querySelector('#planProgressTitle').textContent = '일반기안문 계획·결과보고를 확인하고 있습니다';
      progressEl.querySelector('#planProgressDetail').textContent = p.errors ? `읽지 못한 문서 ${p.errors}건은 제외하고 계속 확인합니다.` : '목록에 표시된 계획서는 지금 바로 선택할 수 있습니다.';
      progressEl.querySelector('#planProgressCount').textContent = `${completed} / ${p.total}건 처리${p.errors ? ` · 실패 ${p.errors}건` : ''}${estimate}`;
      const fill = progressEl.querySelector('#planProgressFill'), track = progressEl.querySelector('[role="progressbar"]');
      fill.classList.remove('indeterminate'); fill.style.width = `${p.total ? Math.round(completed / p.total * 100) : 100}%`;
      track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', String(p.total || 1)); track.setAttribute('aria-valuenow', String(completed));
      renderPlans(p, true);
    }
    renderPlans({}, true);
    learningListeners.add(updateProgress);
    syncPatternSession();
    if (learning && learningOwner === currentKey && learningEpoch === S.apEpoch && learningProgress) updateProgress(learningProgress);
    const timer = setInterval(() => {
      if (!current()) { clearInterval(timer); learningListeners.delete(updateProgress); return; }
      progressEl.querySelector('#planElapsed').textContent = `${Math.floor((Date.now() - started) / 1000)}초 경과`;
    }, 1000);
    let result;
    try { result = await learnPatterns({limit: 12, budgetMs: 60000, quiet: true, onlyPlanReport: true}); }
    catch (e) { result = {errors: 1, errMsg: e.message}; }
    clearInterval(timer); learningListeners.delete(updateProgress);
    if (!current()) return;
    progressEl.classList.add('complete');
    progressEl.querySelector('#planElapsed').textContent = `${Math.floor((Date.now() - started) / 1000)}초 경과`;
    progressEl.querySelector('#planProgressTitle').textContent = result.errMsg ? '문서 목록을 확인하지 못했습니다' : result.errors ? '문서 확인을 마쳤습니다 · 일부 실패' : '문서 확인을 마쳤습니다';
    progressEl.querySelector('#planProgressDetail').textContent = result.errMsg ? '문서 목록을 불러오지 못했습니다. 저장된 결과만 표시합니다.' : '확인 범위와 결과보고 연결 여부를 확인한 뒤 선택하세요.';
    progressEl.querySelector('#planProgressCount').textContent = `${result.done || 0}건 확인${result.errors ? ` · 실패 ${result.errors}건` : ''}${result.left ? ` · 미분석 ${result.left}건` : ''}`;
    const fill = progressEl.querySelector('#planProgressFill'), track = progressEl.querySelector('[role="progressbar"]');
    fill.classList.remove('indeterminate');
    if (result.errMsg) { fill.style.width = '0%'; track.removeAttribute('aria-valuenow'); }
    track.setAttribute('aria-label', result.errMsg ? '문서 확인 실패' : '이번 문서 확인 종료');
    renderPlans(result, false);
  }
  const isGwUpdateScreen = d => !!(d && d.body && /Amaranth\s*10\s*업데이트|새로고침\(F5\)/.test(d.body.innerText || ''));
  // ---------- 새 기안 창 열기 / 채우기 ----------
  async function openDraftFrame(formKey, formName, title) {
    const url = GW.links.draft(formKey, formName); let prevWin = null; try { prevWin = $('#frame iframe')?.contentWindow || null; } catch {}
    if (!openUrl(url, {title})) return null; // 사용자가 이동을 취소함(같은 화면이어도): 입력 중인 화면에 값을 넣지 않는다
    S.pane.expanded = true; renderPane();
    const msgUpd = '더존 Amaranth 10 그룹웨어가 업데이트되어 새로고침(F5)이 필요합니다. 먼저 브라우저를 새로고침(F5)한 뒤 다시 실행하세요.';
    for (let i = 0; i < 120 && S.pane.url === url; i++) {
      const f = $('#frame iframe'); let d = null; try { d = f && f.contentDocument; } catch {}
      if (isGwUpdateScreen(d)) { toast(msgUpd); return null; }
      const ctrl = d && d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl; let hwpDoc = null; try { hwpDoc = d && d.querySelector(GW_SEL.hwpFrame)?.contentDocument; } catch {} draftWatchHuman(d); draftWatchHuman(hwpDoc);
      let hwpReady = false; try { hwpReady = !!(ctrl && (typeof ctrl.FieldExist === 'function' ? (ctrl.FieldExist('_F_CONTENTS_') || ctrl.FieldExist('doc_name')) : typeof ctrl.GetFieldText === 'function')); } catch {}
      if (d && d.querySelector(GW_SEL.draftTitle) && hwpReady) { const snap0 = draftSnap(d, ctrl); await wait(700); if (isGwUpdateScreen(d)) { toast(msgUpd); return null; } draftNoteBase(f, d, hwpDoc, prevWin, snap0, draftSnap(d, ctrl)); return f; }
      await wait(200);
    }
    return null;
  }
  const draftWatchHuman = doc => { try { if (!doc || doc.__wcHumanWatch) return; doc.__wcHumanWatch = 1; for (const ev of ['input', 'keydown', 'paste', 'drop']) doc.addEventListener(ev, e => { if (e.isTrusted) doc.__wcHuman = 1; }, true); } catch {} };
  const draftSnap = (d, ctrl) => { try { return JSON.stringify([String(d.querySelector(GW_SEL.draftTitle)?.value || ''), String(ctrl.GetFieldText('_F_CONTENTS_') || '')]); } catch { return null; } };
  const draftNoteBase = (f, d, hwpDoc, prevWin, snap0, snap1) => { try { const w = f.contentWindow; if (w && w !== prevWin && !w.__wcFilled && !w.__wcBase && !S.pane.dirty && !d.__wcHuman && !(hwpDoc && hwpDoc.__wcHuman) && snap0 && snap0 === snap1) { const [title, body] = JSON.parse(snap1); w.__wcBase = {title, body}; } } catch {} }; // 비서가 새로 연 기안 창의 양식 예시 글(제목·본문)을 __wcBase에 적어 둔다. preflight는 그대로인 예시 글을 '입력한 내용'으로 묻지 않는다. 다시 쓰인 창·비서가 채운 창·사람 입력(isTrusted·S.pane.dirty)이 있었던 창·700ms 사이 바뀐 창에는 적지 않는다(그러면 예전처럼 묻는다).
  const setNative = (w, el, v) => { Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new w.Event('input', {bubbles: true})); el.dispatchEvent(new w.Event('change', {bubbles: true})); };
  const dlgOf = d => [...d.querySelectorAll(GW_SEL.dialog)].pop();
  const allDlgs = d => [...d.querySelectorAll(GW_SEL.dialog)];
  const waitFor = async (pred, ms = 8000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let r; try { r = pred(); } catch {} if (r) return r; await wait(step); } return null; };
  // 자동 기입 중에는 상신·결재·임시저장·보내기·삭제 같은 비가역 버튼을 코드 레벨에서 막는다
  const DENY_BTN = /^(?:(?:결재\s*상신|결재상신|상신하기|상신|결재|결재요청|승인요청|일괄결재|임시저장|저장|보관|보내기|발송|전송|회수|삭제|삭제하기|폐기|기안|승인|반려|전결|대결|접수|배부|제출|확정|신청완료|추가신청|신청취소|신청|등록)(?:\(\w+\))?|(?:.*(?:결재\s*상신|결재상신|상신하기|임시저장|일괄결재|승인요청|결재요청|신청완료|신청취소|삭제하기|문서발송|전체삭제|최종승인|최종결재|폐기하기|회수하기|반려하기|발송하기|전송하기|제출하기|저장하기).*)|(?:상신|발송|삭제|폐기|회수|반려|제출|승인)\(\d+건?\))$/;
  const AUTO = {running: false, allow: false, blocked: []};
  const denyTextOf = el => {
    const b = el && el.closest ? (el.closest(GW_SEL.clickable) || el) : el;
    if (!b) return '';
    return [b.innerText, b.value, b.getAttribute && b.getAttribute('aria-label'), b.title].map(x => String(x || '').replace(/\s+/g, '')).find(x => x && DENY_BTN.test(x)) || '';
  };
  function installGuard(win) {
    if (!win) return;
    if (!win.__wcGuard) {
      win.__wcGuard = true;
      const block = e => {
        if (e.isTrusted || !AUTO.running || AUTO.allow) return; // 사람이 직접 누른 클릭은 막지 않는다(자동 동작만 차단)
        const t = denyTextOf(e.target);
        if (t) { e.stopImmediatePropagation(); e.preventDefault(); AUTO.blocked.push(t); }
      };
      ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick'].forEach(n => win.addEventListener(n, block, true));
      win.addEventListener('keydown', e => { if (!e.isTrusted && AUTO.running && !AUTO.allow && (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar')) block(e); }, true);
      win.addEventListener('submit', e => { if (!e.isTrusted && AUTO.running && !AUTO.allow) { e.stopImmediatePropagation(); e.preventDefault(); AUTO.blocked.push('submit'); } }, true);
      const oc = win.HTMLElement.prototype.click;
      win.HTMLElement.prototype.click = function () { const t = AUTO.running && !AUTO.allow ? denyTextOf(this) : ''; if (t) { AUTO.blocked.push(t); return; } return oc.call(this); };
    }
    try { [...win.document.querySelectorAll('iframe')].forEach(ifr => { try { if (ifr.contentWindow) installGuard(ifr.contentWindow); } catch {} }); } catch {}
  }
  const btnIn = (root, re) => [...root.querySelectorAll('button, [role=button]')].find(b => re.test((b.innerText || '').trim()));
  // 라디오는 value가 아니라 화면에 보이는 이름(공개/일반문서/내부결재...)으로 고른다
  function setRadioByLabel(d, label) {
    const hit = [...d.querySelectorAll('input[type="radio"]')].find(r => ((r.closest('label') || r.parentElement)?.innerText || '').trim() === label);
    if (!hit) return false;
    if (!hit.checked) hit.click();
    return hit.checked;
  }
  const guardStopped = () => ({ok: false, detail: '기안 화면 또는 계정이 변경되어 중단했습니다'});
  const guardLive = guard => !guard || guard();
  async function pickBinder(f, name, guard) {
    const d = f.contentDocument;
    const inp = d.querySelector(GW_SEL.binderInput);
    const btn = inp?.parentElement?.querySelector('button');
    if (!inp || !btn) return {ok: false, detail: '기록물철 입력칸을 찾지 못했습니다'};
    if (!guardLive(guard)) return guardStopped();
    btn.click();
    await wait(900);
    if (!guardLive(guard)) return guardStopped();
    const dlg = dlgOf(d);
    if (!dlg) return {ok: false, detail: '기록물철 선택창이 열리지 않았습니다'};
    // 지난 문서의 기록물철은 "상위 > 이름"이나 "이름(5년)"으로 남아 있다. 마지막 이름으로 맞추고, 같은 이름이 여럿이면 고르지 않는다(R.binderMatch).
    const hasMatch = typeof R === 'object' && R && typeof R.binderMatch === 'function';
    // 접힌 트리의 숨은 복사본은 두 번 눌러도 반응이 없으므로 화면에 보이는 항목만 후보로 삼는다
    const leaves = [...dlg.querySelectorAll('*')].filter(el => el.children.length === 0 && (el.innerText || '').trim() && (typeof el.getClientRects !== 'function' || el.getClientRects().length > 0));
    const hit = hasMatch ? R.binderMatch(name, leaves.map(el => el.innerText)) : {index: leaves.findIndex(el => el.innerText.trim() === name), why: ''};
    const leaf = hit.index >= 0 ? leaves[hit.index] : null;
    if (!leaf) {
      if (!guardLive(guard)) return guardStopped();
      [...dlg.querySelectorAll('button')].find(b => /닫기|취소/.test(b.innerText))?.click();
      const nm = hasMatch ? R.binderKey(name) || String(name) : String(name);
      if (hit.why === 'ambiguous') return {ok: false, detail: `같은 이름의 기록물철(“${nm}”)이 여럿 있어 고르지 않았습니다(직접 선택)`};
      return {ok: false, detail: `기록물철 “${nm}”${typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(nm, '을를').slice(-1) : '을(를)'} 목록에서 찾지 못했습니다`};
    }
    if (!guardLive(guard)) return guardStopped();
    leaf.dispatchEvent(new f.contentWindow.MouseEvent('dblclick', {bubbles: true}));
    await waitFor(() => !dlgOf(d), 3000);
    if (!guardLive(guard)) return guardStopped();
    // 선택창이 그대로면 고르기가 반영되지 않은 것이다. 칸에 남은 예전 값을 성공으로 읽지 않는다.
    if (dlgOf(d)) return {ok: false, detail: '기록물철 선택이 반영되지 않았습니다(선택창이 닫히지 않음, 직접 선택)'};
    const val = (inp.value || '').trim();
    const same = hasMatch ? !!val && R.binderKey(val) === R.binderKey(name) : val === name || val.replace(/\(\d+년\)$/, '') === name;
    // 선택창 항목에는 상위 분류가 보이지 않아 이름으로만 골랐다. 지난 문서에 상위 분류가 있었으면 함께 알린다.
    const parent = String(name).includes('>') ? String(name).split(/\s*>\s*/).slice(0, -1).join(' > ') : '';
    return {ok: same, detail: (val || '(비어 있음)') + (same && parent && hit.why !== 'exact' ? ` · 지난 문서의 상위 분류 “${parent}”와 같은지 화면에서 확인하세요` : '')};
  }
  // 사용자가 고른 내 결재라인(없으면 '기본')을 그대로 적용 (임의로 결재자를 고르지 않는다)
  // 반영하기 전에 결재선 표의 [직위]이름이 그 라인의 구성원과 순서까지 같은지 대조한다. 다르거나 대조할 수 없으면 됐다고 하지 않는다.
  async function applyMyApprovalLine(f, guard, line = null) {
    const d = f.contentDocument, name = (line && line.name) || '기본', members = line && Array.isArray(line.members) && line.members.length ? line.members : null;
    const lineBtn = [...d.querySelectorAll('.topBtn, button')].find(b => b.innerText.trim() === '결재라인지정');
    if (!lineBtn) return {ok: false, detail: '결재라인지정 버튼을 찾지 못했습니다'};
    if (!guardLive(guard)) return guardStopped();
    lineBtn.click();
    await wait(450);
    if (!guardLive(guard)) return guardStopped();
    const dlg = dlgOf(d) || await waitFor(() => dlgOf(d), 2500, 60);
    if (!guardLive(guard)) return guardStopped();
    if (!dlg) return {ok: false, detail: '결재라인 창이 열리지 않았습니다'};
    // 창을 [취소]로 닫고 까닭을 돌려준다. 닫히지 않으면 그것도 알린다(뒤 단계가 이 창을 다른 창으로 잘못 읽지 않게).
    const giveUp = async why => {
      for (const x of allDlgs(d)) { if (!guardLive(guard)) return guardStopped(); btnIn(x, /^(취소|닫기)$/)?.click(); }
      await waitFor(() => !dlgOf(d), 3000, 60);
      return {ok: false, detail: why + (dlgOf(d) ? ' 열려 있는 결재라인 창을 직접 닫아 주세요.' : '')};
    };
    const tab = [...dlg.querySelectorAll('*')].find(el => el.children.length === 0 && (el.innerText || '').trim() === '내결재라인');
    if (tab) { if (!guardLive(guard)) return guardStopped(); tab.click(); }
    await wait(450);
    if (!guardLive(guard)) return guardStopped();
    // 결재선 표(내 결재선 줄, '[직위]이름'). 한글 결재란에는 직위만 있어 사람까지 대조할 수 있는 곳은 여기뿐이다.
    const lineNow = () => { try { const p = [...dlg.querySelectorAll('*')].find(e => e.gridView).gridView.getDataSource(); return Array.from({length: p.getRowCount()}, (_, i) => String(p.getJsonRow(i).text || '').trim()).filter(Boolean); } catch { return []; } };
    const bad = await pickNamedLine(f, dlg, {name, members}, guard, lineNow);
    if (!guardLive(guard)) return guardStopped();
    if (bad) return giveUp(bad);
    const gridSeq = lineNow();
    btnIn(dlg, /^반영$/)?.click();
    const closed = !!(await waitFor(() => !dlgOf(d), 5000, 60));
    if (!guardLive(guard)) return guardStopped();
    if (!closed) return giveUp('결재라인 창이 닫히지 않아 반영을 확인하지 못했습니다(직접 지정 필요).');
    if (!members) return {ok: false, detail: `“${name}” 결재선을 넣었지만 내 결재라인 목록을 읽지 못해 결재자를 대조하지 못했습니다. 결재란을 직접 확인하세요`};
    // 결재란(본문 서식의 approver1~8 칸)에 실제로 들어간 직위도 다시 읽는다. 지출결의서 결재 창(ERP 연동)처럼 한글 결재란이 없으면 대조를 마친 결재선 표를 보여 준다(v1.76)
    const hasHwp = (() => { try { return !!d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl; } catch { return false; } })();
    const readSeq = () => { const out = []; try { const H = d.querySelector(GW_SEL.hwpFrame).contentWindow.HwpCtrl; for (let i = 1; i <= 8; i++) { const v = String(H.GetFieldText('approver' + i) || '').trim(); if (v) out.push(v); } } catch {} return out; };
    let seq = gridSeq;
    if (hasHwp) {
      await waitFor(() => !guardLive(guard) || readSeq().length >= members.length, 2500, 80);
      if (!guardLive(guard)) return guardStopped();
      seq = readSeq();
      if (!seq.length) return {ok: false, detail: '결재선을 불러왔으나 결재란을 다시 읽지 못했습니다(화면에서 직접 확인 필요)'};
      // 협조·합의가 섞인 라인은 결재란 칸이 따로 나뉘어 개수로 대조하지 않는다(결재자는 위 표에서 이미 대조했다)
      if (members.every(m => /^(기안|검토|결재)$/.test(m.role)) && !R.approvalDutiesMatch(members, seq)) return {ok: false, detail: `결재란(${seq.join(' → ')})이 “${name}” 결재라인(${members.map(m => m.duty || m.position).join(' → ')})과 다릅니다. 결재라인을 직접 확인하세요`};
    }
    return {ok: true, detail: `${name} 결재선 반영: ${seq.join(' → ')} (결재자와 결재란 다시 읽음)${line.note ? ` · ${line.note}` : ''}`};
  }
  // 참조문서 고르기(pickRefDoc)는 drafting/result-evidence.js 에 있다(결과보고의 근거 계획서를 참조문서로 담는 일).
  // 본문: 조직 서식 그대로 줄바꿈하고, 번호·항목 줄마다 결재문서와 같은 문단 모양을 준다.
  // 둘째 줄은 값이 시작하는 자리에 맞추고(내어쓰기), 왼쪽 정렬에 낱말 단위로 줄을 넘긴다(BreakNonLatinWord 0). 양쪽 정렬·글자 단위인 기본값은 "편/성목"처럼 낱말을 자른다.
  function putBody(f, body) {
    const d = f.contentDocument;
    const ctrl = d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl;
    if (!ctrl) return {ok: false, detail: '한글 에디터를 찾지 못했습니다'};
    // HwpCtrl drops bare LF on input. Its CRLF readback is compared as logical paragraphs.
    ctrl.PutFieldText('_F_CONTENTS_', String(body.text).replace(/\r\n?|\n/g, '\r\n'));
    ctrl.MoveToField('_F_CONTENTS_', true, true, true);
    const st = ctrl.GetPos();
    const want = String(body.text).split(/\r\n?|\n/).map((l, i) => [i, Math.round(R.draftIndentPt(l) * 200)]).filter(([, pt]) => pt); // 1pt = 200
    const shape = i => { ctrl.SetPos(st.list, st.para + i, 0); const act = ctrl.CreateAction('ParagraphShape'), set = act.CreateSet(); act.GetDefault(set); return [act, set]; };
    for (const [i, pt] of want) {
      const [act, set] = shape(i);
      set.SetItem('LeftMargin', 0); set.SetItem('Indentation', -pt); set.SetItem('AlignType', 1); set.SetItem('BreakNonLatinWord', 0);
      act.Execute(set);
    }
    const shaped = want.filter(([i, pt]) => { const set = shape(i)[1]; return Number(set.Item('Indentation')) === -pt && Number(set.Item('AlignType')) === 1 && Number(set.Item('BreakNonLatinWord')) === 0; }).length;
    ctrl.MoveToField('_F_CONTENTS_', true, true, true);
    const text = String(ctrl.GetFieldText('_F_CONTENTS_') || '').replace(/\r?\n/g, '\n');
    const same = text === body.text.replace(/\r?\n/g, '\n');
    try { ctrl.Run('ViewZoomFitWidth'); } catch {}
    try { ctrl.MoveToField('_F_CONTENTS_', true, true, true); ctrl.Run('MoveDocBegin'); } catch {}
    return {ok: same && shaped === want.length, detail: `${body.lines.length}줄 기입${want.length ? ` · 줄 맞춤 ${shaped}/${want.length}` : ''}${same ? '' : ' · 본문 불일치'}`};
  }

  // v1.75: 본문의 표 자리(예: '  나. 지출내역')에 표를 HTML로 넣고, 문서 전체 글자를 다시 읽어 표의 값이 모두 들어갔는지 확인한다.
  async function putTable(f, table) {
    const d = f.contentDocument, ctrl = d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl;
    if (!ctrl) return {ok: false, detail: '한글 편집기를 찾지 못했습니다'};
    let pos = null;
    try {
      ctrl.InitScan(0x07, 0x0077, 0, 0, 0, 0);
      for (let i = 0; i < 3000; i++) { const r = ctrl.GetText(); if (!r || r.result <= 1) break; if (table.anchor.test(String(r.text || '').replace(/[\r\n]+$/, ''))) { ctrl.MovePos(201, 0, 0); pos = ctrl.GetPos(); break; } }
    } finally { try { ctrl.ReleaseScan(); } catch {} }
    if (!pos) return {ok: false, detail: '본문에서 표를 넣을 줄(지출내역·지급계획)을 찾지 못했습니다. 표는 직접 넣으세요.'};
    ctrl.SetPos(pos.list, pos.para, pos.pos); ctrl.Run('MoveParaEnd'); ctrl.Run('BreakPara');
    await ctrl.SetTextFile(table.html, 'HTML', 'insertfile');
    await wait(300);
    const chk = R.paymentTableCheck(String(ctrl.GetTextFile('TEXT', '') || ''), table.data);
    return {ok: chk.ok, detail: chk.ok ? `${table.rows}줄 · 합계 ${Number(table.total).toLocaleString('ko-KR')}원` : `표에 들어가지 않은 값: ${chk.missing.slice(0, 4).join(', ')}`};
  }
  // v1.75: 본문 필드가 없는 표 양식(물품매입품의 등)은 머리글 칸을 찾아 아래·오른쪽 칸으로 옮겨 가며 채운다(칸에 있던 글은 지우고 넣는다).
  // 다 넣은 뒤 문서 전체 글자를 다시 읽어 넣은 값이 모두 있는지 확인한다.
  async function putCells(f, cells) {
    const d = f.contentDocument, ctrl = d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl;
    if (!ctrl) return {ok: false, detail: '한글 편집기를 찾지 못했습니다'};
    const posOf = new Map();
    const find = src => {
      if (posOf.has(src)) return posOf.get(src);
      const re = new RegExp(src); let pos = null;
      try { ctrl.InitScan(0x07, 0x0077, 0, 0, 0, 0); for (let i = 0; i < 4000; i++) { const r = ctrl.GetText(); if (!r || r.result <= 1) break; if (re.test(String(r.text || '').replace(/[\r\n]+$/, ''))) { ctrl.MovePos(201, 0, 0); pos = ctrl.GetPos(); break; } } } finally { try { ctrl.ReleaseScan(); } catch {} }
      posOf.set(src, pos); return pos;
    };
    const missingAnchor = [];
    for (const c of cells) {
      const pos = find(c.anchor);
      if (!pos) { missingAnchor.push(c.anchor); continue; }
      ctrl.SetPos(pos.list, pos.para, pos.pos);
      for (const m of c.moves) ctrl.Run(m);
      try { ctrl.Run('TableCellBlock'); ctrl.Run('Delete'); } catch {}
      const a = ctrl.CreateAction('InsertText'), s = a.CreateSet(); a.GetDefault(s); s.SetItem('Text', c.text); a.Execute(s);
      await wait(20);
    }
    const text = String(ctrl.GetTextFile('TEXT', '') || '').replace(/\s+/g, ' ');
    const missing = cells.map(c => c.text).filter(v => !text.includes(String(v).replace(/\s+/g, ' ')));
    const ok = !missingAnchor.length && !missing.length;
    return {ok, isBody: 1, detail: ok ? `${cells.length}칸 기입` : `확인 필요: ${[...new Set(missingAnchor)].map(a => a.replace(/[\^$\\s+]/g, '')).join(', ')}${missing.length ? ' 칸에 들어가지 않은 값 ' + missing.slice(0, 4).join(', ') : ''}`};
  }
  // 본문 필드(_F_CONTENTS_)가 있는지. 확인하지 못하면(FieldExist 가 없거나 예외) 있다고 본다(읽지 못한 것을 안전한 쪽으로 처리).
  function bodyFieldPresent(ctrl) { try { return typeof ctrl.FieldExist === 'function' ? !!ctrl.FieldExist('_F_CONTENTS_') : true; } catch { return true; } }
  async function preflight(f, spec) {
    const d = f.contentDocument;
    if (!d) return '기안 화면이 열려 있지 않습니다.';
    if (typeof isGwUpdateScreen === 'function' && isGwUpdateScreen(d)) return '더존 Amaranth 10 그룹웨어가 업데이트되어 새로고침(F5)이 필요합니다. 먼저 브라우저를 새로고침(F5)한 뒤 다시 실행하세요.';
    if (allDlgs(d).length) return '열려 있는 팝업이 있습니다. 먼저 닫은 뒤 다시 실행하세요.';
    const ctrl = d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl;
    if (!ctrl) return '한글 편집기가 아직 준비되지 않았습니다. 잠시 후 다시 시도하세요.';
    const t = d.querySelector(GW_SEL.draftTitle); let body = '', bodyReadFail = false; try { body = String(ctrl.GetFieldText('_F_CONTENTS_') || '').trim(); } catch { bodyReadFail = bodyFieldPresent(ctrl); }
    // v1.173: 본문 필드가 있는데 읽지 못한 것을 '비어 있음'으로 보면 이미 쓴 내용을 확인 없이 덮어쓸 수 있다. 읽지 못하면 멈춘다.
    // 본문 필드가 없는 표 양식(물품매입품의 등)은 읽을 것이 없으므로 비어 있는 것으로 보고 그대로 진행한다.
    if (bodyReadFail) return '한글 편집기의 본문을 읽지 못했습니다. 기존 내용을 덮어쓰지 않으려고 멈췄습니다. 잠시 후 다시 시도하세요.';
    const want = String((spec.body && spec.body.text) || '').replace(/\r\n?/g, '\n').trim();
    // 본문이 이미 있으면 바꿔 넣을 본문이 있든 없든 앱 확인창으로 묻는다(같은 본문을 다시 넣는 경우와 비서가 막 연 양식의 예시 글은 제외, 판단: R.draftOverwriteCheck). 확인창을 보는 동안 내용이 바뀌면 덮어쓰지 않는다.
    const w0 = f.contentWindow || {}, t0 = t ? t.value : '', chk = R.draftOverwriteCheck({curTitle: t0, curBody: body, newTitle: spec.title, newBody: want, filled: !!w0.__wcFilled, base: S.pane && S.pane.dirty ? null : (w0.__wcBase || null)}); if (!chk.ask) return '';
    const q = R.draftOverwriteMessage({curTitle: t0, curBody: body, newTitle: spec.title, reason: chk.reason}); let ok = false; try { ok = typeof askConfirm === 'function' ? await askConfirm(q.title, q.message, q.okLabel, true) : confirm(q.message); } catch { ok = false; } if (!ok) return R.DRAFT_OVERWRITE_CANCELLED;
    let body2 = ''; try { body2 = String(ctrl.GetFieldText('_F_CONTENTS_') || '').trim(); } catch { if (bodyFieldPresent(ctrl)) return R.DRAFT_OVERWRITE_CHANGED; } return f.contentDocument !== d || (t ? t.value : '') !== t0 || body2 !== body ? R.DRAFT_OVERWRITE_CHANGED : '';
  }
  async function fillDraft(f, spec) {
    const d = f.contentDocument, w = f.contentWindow;
    const steps = [];
    // 결재라인을 먼저 묻는다. 아래 preflight가 그 뒤에 기존 내용을 확인하므로, 묻는 동안 적은 글도 덮어쓰기 확인을 거친다.
    const owner = currentKey, paneUrl = S.pane.url, still = () => owner === currentKey && owner === getUserKey() && paneUrl === S.pane.url && f.contentDocument === d;
    const line = typeof askDraftLine === 'function' ? await askDraftLine(spec.title, still) : undefined;
    if (!still()) return [{name: '사전점검', keep: 1, ok: false, detail: '기안 화면 또는 계정이 변경되어 중단했습니다'}];
    if (line === null) return [{name: '사전점검', keep: 1, ok: false, detail: '결재라인 고르기를 취소해 아무것도 넣지 않았습니다'}];
    const bad0 = await preflight(f, spec); // 계정·화면은 확인창 전에 적는다(기다리는 동안 바뀌면 아래 live()가 멈춘다)
    if (bad0) return [{name: '사전점검', keep: 1, ok: false, detail: bad0}];
    const m = spec.meta || {};
    const classification = ['open', 'urgent', 'sec', 'docKind', 'binder'].filter(k => typeof m[k] === 'string' && m[k].trim());
    const labels = {open: '공개여부', urgent: '긴급여부', sec: '보안여부', docKind: '문서구분', binder: '기록물철'};
    const confirmed = classification.length > 0 && confirm('다음 값은 과거 문서에서 추정한 값이며 현재 문서의 분류 근거가 아닙니다.\n각 값을 현재 문서에 적용해도 되는지 직접 확인해 주세요. 확인하지 않으면 기존 값을 유지합니다.\n' + classification.map(k => labels[k] + ': ' + m[k]).join('\n') + '\n이 값들을 확인하고 적용할까요?');
    const live = () => f.isConnected && f.contentDocument === d && f.contentWindow === w && owner === currentKey && owner === getUserKey() && paneUrl === S.pane.url;
    if (!live()) return [{name: '사전점검', keep: 1, ok: false, detail: '기안 화면 또는 계정이 변경되어 중단했습니다'}];
    installGuard(w); AUTO.running = true; AUTO.blocked = []; const tok = AUTO.tok = {};
    window.addEventListener('beforeunload', () => { AUTO.running = false; }, {once: true});
    setTimeout(() => { if (AUTO.tok === tok) AUTO.running = false; }, 180000); // 어떤 이유로든 3분 뒤에는 반드시 풀린다(사람이 직접 상신·저장할 수 있어야 함)
    let halted = false;
    const run = async (name, fn) => {
      if (halted) { steps.push({name, ok: false, detail: '앞 단계가 중단되어 실행하지 않았습니다'}); return; }
      if (!live()) { halted = true; steps.push({name, ok: false, detail: '기안 화면 또는 계정이 변경되어 중단했습니다'}); return; }
      if (typeof isGwUpdateScreen === 'function' && isGwUpdateScreen(d)) { halted = true; steps.push({name, ok: false, detail: 'Amaranth 10 업데이트 안내 화면이 나타나 중단했습니다. 새로고침(F5) 후 다시 시도하세요.'}); return; }
      // Mark before mutation: partial failures must not leave an unprotected draft.
      markPaneDirty(f, paneUrl);
      try { const r = await fn(live); steps.push({name, ok: !!r.ok, detail: r.detail || '', keep: r.keep, docId: r.docId, isBody: r.isBody}); } catch (e) { steps.push({name, ok: false, detail: e.message}); }
      if (!live()) { halted = true; return; }
      if (allDlgs(d).length) { allDlgs(d).forEach(x => btnIn(x, /^(취소|닫기)$/)?.click()); await wait(500); if (allDlgs(d).length) halted = true; }
    };
    try {
    await run('제목', async () => {
      const inp = d.querySelector(GW_SEL.draftTitle);
      try { inp.focus(); } catch {}
      setNative(w, inp, spec.title);
      try { inp.blur(); inp.dispatchEvent(new w.FocusEvent('focusout', {bubbles: true})); } catch {}
      await wait(300);
      if (!live()) return {ok: false, detail: '계정 또는 기안 화면이 변경되어 중단했습니다'};
      let hwpTitle = ''; try { const ctrl = d.querySelector(GW_SEL.hwpFrame).contentWindow.HwpCtrl; ctrl.PutFieldText('doc_name', spec.title); for (let i = 0; i < 10; i++) { hwpTitle = String((await ctrl.GetFieldText('doc_name')) || '').trim(); if (hwpTitle === spec.title) break; await wait(250); } } catch {}
      const ok = inp.value === spec.title && hwpTitle === spec.title;
      return {ok, detail: ok ? '화면 제목과 한글 제목 일치' : '화면 제목 또는 한글 제목 불일치 · 직접 확인 필요'};
    });
    await run('공개·긴급·보안·문서구분', async () => {
      const keys = ['open', 'urgent', 'sec', 'docKind'];
      if (!confirmed) return {ok: true, keep: 1, detail: '그룹웨어 기본값 유지(이어받기 선택 안 함) · 공개·보안은 상신 전에 확인하세요.'};
      const ks = keys.filter(k => classification.includes(k));
      if (!ks.length) return {ok: true, keep: 1, detail: '그룹웨어 기본값 유지 · 공개·보안은 상신 전에 확인하세요.'};
      const r = keys.map(k => classification.includes(k) && setRadioByLabel(d, m[k]));
      return {ok: r.every(Boolean), detail: keys.map(k => m[k] || '확인 불가').join(' · ')};
    });
    if (m.binder && !confirmed) steps.push({name: '기록물철', ok: false, detail: '추정 기록물철을 적용하지 않았습니다. 직접 확인하세요.'});
    if (m.binder && confirmed) await run('기록물철', async guard => { const r = await pickBinder(f, m.binder, guard); return {ok: r.ok, detail: `${r.detail} — ${m.basis}`}; });
    await run('결재라인', guard => applyMyApprovalLine(f, guard, line));
    if (spec.body) await run('본문', async () => putBody(f, spec.body));
    if (spec.table) await run(spec.table.name || '표', async () => putTable(f, spec.table));
    if (spec.cells && spec.cells.length) await run(spec.cellsName || '표 칸', async () => putCells(f, spec.cells));
    if (spec.ref) await run('참조문서', guard => pickRefDoc(f, spec.ref.title, spec.ref.docNo, guard));
    if (spec.attach && spec.attach.length) await run('붙임 파일', guard => attachDraftFiles(f, spec.attach, guard));
    if (live()) w.__wcFilled = Date.now();
    // 모든 칸이 다시 읽어 맞았을 때만 임시저장한다. 하나라도 확인이 필요하면 창을 그대로 두어 고친 뒤 직접 저장하게 한다.
    if (spec.tempSave !== false) {
      if (!halted && !AUTO.blocked.length && steps.every(s => s.ok)) await run('임시저장', guard => tempSaveDoc(d, () => !f.isConnected || f.contentDocument !== d, spec.title, guard, spec.attach ? spec.attach.length : 0));
      else steps.push({name: '임시저장', keep: 1, ok: false, detail: '확인이 필요한 항목이 있어 임시저장하지 않았습니다. 기안 창에서 고친 뒤 직접 임시저장하세요.'});
    }
    } finally { if (AUTO.tok === tok) AUTO.running = false; }
    const saved = steps.some(s => s.name === '임시저장' && s.ok);
    steps.push({name: '안전장치', keep: 1, ok: AUTO.blocked.length === 0, detail: AUTO.blocked.length ? `자동 실행 중 ${AUTO.blocked.join(', ')} 버튼 클릭을 차단했습니다(상신·저장은 하지 않았습니다)` : saved ? '상신·결재는 하지 않았습니다(임시저장까지만)' : '상신·결재·삭제는 하지 않았습니다'});
    return steps;
  }

  function showDraftReport(title, steps, notes = []) {
    if (typeof markPaneDirty === 'function') { const pf = $('#frame iframe'); if (pf) markPaneDirty(pf); }
    const bad = steps.filter(s => !s.ok).length, fill = steps.filter(s => !s.keep), got = fill.filter(s => s.ok).length;
    const bodyStep = steps.find(s => s.name === '본문') || steps.find(s => s.isBody); // 표 양식(물품매입 등)은 칸 채우기가 본문이다
    const bodyFilled = !!(bodyStep && bodyStep.ok); // 본문을 실제로 넣고 다시 읽어 일치한 경우만
    const bodyFailed = !!(bodyStep && !bodyStep.ok);
    const frameOnly = bodyFailed ? '본문을 입력하지 못했습니다. 기안 화면에서 본문을 확인하세요.' : '초안 틀만 입력했습니다. 본문 사실(일시·장소·인원·금액)은 직접 확인하세요.';
    if (!got) notes = []; // 넣은 값이 없으면 본문·틀을 이어받았다는 안내도 보이지 않는다
    else {
      if (bodyFailed) notes = notes.filter(n => !/본문|서식을\s*이어받|서식으로\s*입력|이어받았|그대로\s*가져왔|붙임\s*파일명|항목명과\s*순서|결과보고\s*순서|예산과목은|틀\s*문서\s*값|1번\s*관련\s*문서번호/.test(n));
      if (steps.some(s => s.name === '기록물철' && !s.ok)) notes = notes.filter(n => !/기록물철은/.test(n));
    }
    const saved = steps.find(s => s.name === '임시저장' && s.ok && s.docId);
    const head = !got ? (fill.length ? '자동 기입을 확인하지 못했습니다' : '자동 기입하지 못했습니다') : bad ? '자동 기입 결과 (확인이 필요한 항목이 있습니다)' : saved ? '작성 완료 · 임시저장했습니다 (결재 전 확인)' : bodyFilled ? '자동 기입 완료 · 상신 전 확인 단계' : '초안 틀만 입력했습니다';
    const summary = !got ? (fill.length ? '기안에 채운 칸을 확인하지 못했습니다. 화면을 확인하세요.' : '기안을 채우지 못했습니다.') : bad ? `${got}/${fill.length}개 항목 자동 기입, ${bad}개는 직접 확인이 필요합니다.` : bodyFilled ? `${got}개 항목을 지난 결재문서 패턴대로 기입하고 다시 읽어 확인했습니다.` : `${got}개 항목(본문 제외)을 기입했습니다. ${frameOnly}`;
    const rec = logActionRecord({command: title, type: '기안', target: title, summary, steps: steps.map(s => `${s.ok ? '✓' : '✗'} ${s.name}: ${s.detail}`), status: !got ? 'error' : bad ? 'partial' : 'success', verified: !bad, details: notes.join(' / ')});
    if (typeof overlayYield === 'function' && overlayYield(summary + (got && bad && !bodyFilled ? ' 본문은 직접 확인하세요.' : '') + (saved ? ' 임시저장했습니다. 임시보관문서에서 확인한 뒤 결재하세요.' : ' 상신하지 않았습니다.'), rec)) return;
    S.paletteOpen = true; // Esc·바깥 클릭으로 닫히게
    $('#overlay').innerHTML = `
      <div class="modal peek">
        <div class="dlg" data-stop="1" style="width:min(620px,94vw);padding:20px 24px;position:absolute;right:24px;bottom:24px;top:auto;left:auto;transform:none" role="dialog" aria-label="자동 기입 결과">
          <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
          <h2 class="u-m-0-0-4px u-fs-16px">${esc(head)}</h2>
          <div class="muted u-mb-10px">${esc(title)}<br>${esc(summary)}</div>
          ${steps.map(s => `<div style="display:flex;gap:8px;padding:5px 0;border-top:1px solid var(--line)"><b style="color:${s.ok ? 'var(--ok)' : 'var(--hi)'};width:18px">${s.ok ? '✓' : '✗'}</b><div><b>${esc(s.name)}</b><div class="muted u-fs-13px">${esc(s.detail)}</div></div></div>`).join('')}
          ${got && !bodyFilled ? `<div class="box warn u-mt-10px"><b>${esc(frameOnly)}</b></div>` : ''}
          ${notes.length ? `<div class="box warn u-mt-10px">${notes.map(esc).join('<br>')}</div>` : ''}
          <div class="acts u-mt-12px u-jc-flex-end">${saved ? `<button class="btn sm primary" data-act="openTempDoc" data-id="${esc(saved.docId)}" data-url="${esc(draftTempUrl(saved.docId))}" data-title="임시저장 문서: ${esc(title)}">${ic('ext')}저장한 문서 열어 확인</button><button class="btn sm" data-act="closeHelp">닫기</button>` : '<button class="btn sm primary" data-act="closeHelp">확인하고 계속 작성</button>'}</div>
        </div>
      </div>`;
  }


  // ---------- 결과보고: 계획서를 이어받아 작성 ----------
  async function startResultFromPlan(planDocId) {
    if (gated('draftResult')) return;
    closeOverlay();
    const owner = currentKey, ov = $('#overlay');
    let plan = patLoad().docs[planDocId];
    const subMeta = !plan && getPendingPlansList.sub ? getPendingPlansList.sub[planDocId] : null;
    if (!plan && !subMeta) { toast('선택한 계획서 정보를 찾지 못했습니다.'); return; }
    toast(`“${(plan || subMeta).title.slice(0, 24)}…” 결과보고를 준비하는 중…`);
    S.paletteOpen = true;
    ov.innerHTML = '<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" role="dialog" aria-label="관련 자료 조회"><h2>관련 자료 조회</h2><p>선택한 계획서 본문과 연결된 자료를 찾습니다.</p><button class="btn" data-act="closeHelp">취소</button></div></div>';
    const loading = ov.firstElementChild;
    if (!plan && subMeta) {
      const loaded = await readDocPattern(subMeta);
      if (owner !== currentKey || owner !== getUserKey() || ov.firstElementChild !== loading) return;
      if (loaded && !loaded.err) { patSaveDoc(loaded); plan = loaded; } else plan = subMeta;
    }
    const evidence = await resultEvidence(plan).catch(() => ({scope:'관련 자료 조회 실패. 직접 확인한 실적만 입력하세요.',sources:[],suggestions:[]}));
    if (owner !== currentKey || owner !== getUserKey() || ov.firstElementChild !== loading) return;
    const templates = Object.values(patLoad().docs).filter(x => x.body && /결과보고/.test(x.title) && x.id !== plan.id);
    const kindOf = t => /참가/.test(t || '') ? '참가' : /운영/.test(t || '') ? '운영' : '';
    templates.sort((a,b) => Number(kindOf(b.title) === kindOf(plan.title)) - Number(kindOf(a.title) === kindOf(plan.title)) || Number(b.binder === plan.binder) - Number(a.binder === plan.binder) || String(b.date).localeCompare(String(a.date)));
    const reviewed = await reviewResultDraft(plan,evidence,templates[0]);
    if (!reviewed || owner !== currentKey || owner !== getUserKey()) return;
    const {title,body} = reviewed;
    const meta = reviewed.useMeta ? R.predictDraftMeta(patModel(), {title, sourceDocNo: plan.docNo, sourceTitle: plan.title}) : {};
    if (plan.binder && !/^접수문서/.test(plan.binder)) { meta.binder = plan.binder; meta.basis = `계획서(${plan.docNo || '선택한 계획서'})와 같은 기록물철`; }
    const f = await openDraftFrame('mg_20160303185413307', '일반기안문', `결과보고: ${plan.title}`);
    if (!f) { toast('기안 열기를 취소했거나 화면이 아직 준비되지 않았습니다. 기존 내용은 그대로 두었습니다.'); return; }
    const steps = await fillDraft(f, {title, meta, body, ref: {title: plan.title, docNo: plan.docNo}, attach: reviewed.attach});
    const blanks = R.draftBlankCount(body.text);
    const notes = [...(blanks ? [`계획의 어림수를 ○로 비운 곳이 ${blanks}곳 있습니다. 상신 전에 실제 값으로 바꾸세요.`] : []), ...body.notes, reviewed.reportIn ? '붙임 파일명·개수와 소요예산 문구는 실제 결과에 맞게 확인하세요.' : '결과보고서 파일은 붙이지 않았습니다. 상신 전에 기안 창에서 첨부하세요.'];
    showDraftReport(title, steps, notes);
  }

  // ---------- 운영/참가 계획서: 담당 사업·기존 운영계획서·기록물철을 사전에 확인·선택해 작성 ----------
  async function startPlanDraft() {
    if (gated('draftPlan')) return;
    if (typeof askPlanDraft === 'function') {
      const spec = await askPlanDraft();
      if (!spec) return;
      const meta = spec.binder ? {binder: spec.binder, basis: spec.binderBasis || '사용자가 사전 선택한 기록물철'} : {};
      const f = await openDraftFrame('mg_20160303185413307', '일반기안문', `새 기안: ${spec.title}`);
      if (!f) { toast('기안 열기를 취소했거나 화면이 준비되지 않았습니다. 기존 내용은 그대로 두었습니다.'); return; }
      const steps = await fillDraft(f, {title: spec.title, meta, body: spec.body, attach: spec.attach});
      const bare = !(spec.attach || []).length && spec.body && R.attachBlockOf(spec.body.text) ? ['붙임 파일은 넣지 않았습니다. 상신 전에 기안 창에서 첨부하세요.'] : [];
      showDraftReport(spec.title, steps, [...bare, ...(spec.basis ? [`참고 계획서 “${spec.basis}”의 본문을 바탕으로 입력했습니다. 날짜·금액·붙임을 최종 확인하세요.`] : ['기본 운영계획 서식으로 입력했습니다. 세부 내용을 확인하세요.'])]);
      return;
    }
    const name = ((await askText('운영·참가계획 작성', '계획서 제목(사업명)', '', '예) 2026년『OOO』 운영계획  /  2026년 OOO 참가계획')) || '').trim();
    if (!name) return;
    const title = /계획(\(안\))?$/.test(name) ? name : `${name} 운영계획`;
    closeOverlay();
    const f = await openDraftFrame('mg_20160303185413307', '일반기안문', `새 기안: ${title}`);
    if (!f) { toast('기안 열기를 취소했거나 화면이 준비되지 않았습니다. 기존 내용은 그대로 두었습니다.'); return; }
    const steps = await fillDraft(f, {title, meta: {}, body: null});
    showDraftReport(title, steps, ['기록물철과 본문은 화면에서 직접 확인하세요.']);
  }
