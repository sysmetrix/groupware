// GW 비서 · 흐름·보고 상태·자료 조회·내보내기 공통 (v1.258).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  let rpCtx = null;

  function reportRange(preset, now = new Date()) {
    if (typeof R.reportRangeCalc === 'function') return R.reportRangeCalc(preset, now);
    const k = R.kstNow(now), base = Date.UTC(k.y, k.m - 1, k.d), dow = new Date(base).getUTCDay() || 7;
    const iso = off => new Date(base + off * 86400000).toISOString().slice(0, 10);
    if (preset === 'month') return {from: new Date(Date.UTC(k.y, k.m - 1, 1)).toISOString().slice(0, 10), to: iso(0)};
    if (preset === 'lastmonth') return {from: new Date(Date.UTC(k.y, k.m - 2, 1)).toISOString().slice(0, 10), to: new Date(Date.UTC(k.y, k.m - 1, 0)).toISOString().slice(0, 10)};
    if (preset === 'quarter') { const qm = Math.floor((k.m - 1) / 3) * 3; return {from: new Date(Date.UTC(k.y, qm, 1)).toISOString().slice(0, 10), to: iso(0)}; }
    if (preset === 'year') return {from: `${k.y}-01-01`, to: iso(0)};
    if (preset === 'lastyear') return {from: `${k.y - 1}-01-01`, to: `${k.y - 1}-12-31`};
    return {from: iso(preset === 'last' ? -dow - 6 : preset === 'recent' ? -6 : 1 - dow), to: iso(preset === 'last' ? -dow - 2 : 0)};
  }

  function reportCollectedAt(value) {
    const ms = value ? new Date(value).getTime() : NaN;
    return Number.isFinite(ms) ? new Date(ms + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ') + ' KST' : '확인 불가';
  }

  function reportAgeNote(text) {
    const m = String(text || '').match(/^\[자료 조회 기준: (\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}) KST\]/m);
    if (!m) return '';
    const at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), mins = Math.round((Date.now() + 9 * 3600000 - at) / 60000);
    if (!(mins >= 60)) return '';
    return ' \u00b7 자료는 ' + m[4] + ':' + m[5] + ' 기준(' + (mins >= 1440 ? Math.floor(mins / 1440) + '일' : Math.floor(mins / 60) + '시간') + ' 전)이라 다시 만들면 최신으로 바뀝니다';
  }

  function reportPeriodNote(text, range) {
    if (!text.trim()) return '';
    const m = text.match(/^\[보고 기간: (\d{8}) ~ (\d{8})\]/m);
    if (m) {
      const iso = d => d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
      const from = iso(m[1]), to = iso(m[2]);
      const curFrom = range && range.from, curTo = range && range.to;
      const different = !!(curFrom && curTo && (from !== curFrom || to !== curTo));
      return '초안 기간: ' + from + ' ~ ' + to + (different ? ' · 조회 기간과 다름(지금 ' + curFrom + ' ~ ' + curTo + ')' : '') + reportAgeNote(text) + (different ? ' — [이 기간으로 초안 만들기]를 누르면 새로 만듭니다' : '');
    }
    const p = R.weeklyDraftPeriod(text);
    if (!p) return '초안에 보고 기간이 표시되어 있지 않습니다.';
    const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
    const curLabel = range && range.from && range.to ? md(range.from) + '~' + md(range.to) : '';
    const different = !!curLabel && p.label !== curLabel;
    return '초안 기간: ' + p.label + (p.stale ? ' · 지난 초안' : '') + (different ? ' · 조회 기간과 다름(지금 ' + curLabel + ') — [이 기간으로 초안 만들기]를 누르면 새로 만듭니다' : '');
  }

  function reportEditorSync(range) {
    const p = $('#wkPeriod');
    if (p) { const label = reportPeriodNote(S.weekly, range); if (label !== p.textContent) p.textContent = label; p.classList.toggle('stale', /조회 기간과 다름|지난 초안/.test(label)); }
    const pv = $('#rpPreview');
    if (pv) pv.innerHTML = S.weekly.trim() ? weeklyHtml(S.weekly) : '<p class="muted">초안을 만들거나 입력하면 여기에 보고서 서식으로 보입니다.</p>';
    const ln = $('#rpLen');
    if (ln) ln.textContent = S.weekly.trim() ? `${S.weekly.trim().length.toLocaleString('ko-KR')}자 · 한글·인쇄 모양` : '한글·인쇄 모양';
    for (const el of root.querySelectorAll?.('[data-act="richWeekly"],[data-act="dlWeekly"],[data-act="dlWeeklyHwpx"],[data-act="dlWeeklyXlsx"],[data-act="dlWeeklyHtml"],[data-act="printWeekly"]') || []) el.disabled = !S.weekly.trim();
  }

  function reportState() {
    if (!rpCtx || rpCtx.owner !== currentKey) {
      rpCtx = {
        owner: currentKey, range: reportRange('month'), preset: 'month', note: '', busy: false,
        scope: 'mine', template: 'personal', editorMode: 'text',
        sources: {submitted: true, receipts: true, todos: true, budget: false, next: true, policy: false},
        basket: new Set(), excluded: new Set(), manual: [], manualDraft: '',
        filter: {bucket: '', project: '', kind: '', q: ''}, showAll: false,
        cache: {key: '', docs: null, receipts: null, dept: null, at: 0, partial: false, deptPartial: false, err: '', deptErr: '', routingPartial: false, routingCapped: false},
        audit: {busy: false, prog: '', note: '', at: 0, fixed: 0, learned: 0, left: 0, err: '', totalSubmitted: 0, range: 'recent', reqSeq: 0, deptBusy: false, deptReports: [], deptAt: 0, deptRange: '', deptCapped: false, deptErr: '', aiBusy: false, aiMatches: [], aiErr: ''},
        built: null, aiBusy: false, aiDiff: null, aiErr: '',
      };
    }
    return rpCtx;
  }

  function reportPreset(v) {
    const w = reportState();
    w.range = reportRange(v); w.preset = v;
    w.filter = {bucket: '', project: '', kind: '', q: ''}; w.showAll = false;
    const fr = $('#wkFrom'), to = $('#wkTo');
    if (fr) fr.value = w.range.from;
    if (to) to.value = w.range.to;
    if (typeof dateFieldSync === 'function') { dateFieldSync('wkFrom'); dateFieldSync('wkTo'); }
    if (S.view === 'overview') { reportLoadDash(true); return; }
    reportStatus(w, w.busy ? w.note : '');
  }

  function reportStatus(w, note) {
    w.note = note;
    if (S.view !== 'report') return;
    const status = $('#wkStatus'), b = root.querySelector('[data-act="mkWeekly"]');
    if (status) status.textContent = note;
    for (const el of root.querySelectorAll?.('[data-act="wkPreset"]') || []) { const on = el.dataset.v === w.preset; el.setAttribute('aria-pressed', String(on)); el.classList.toggle('on', on); }
    reportEditorSync(w.range);
    if (b) { b.disabled = w.busy; b.textContent = w.busy ? '조회 중…' : '이 기간으로 초안 만들기'; }
  }

  const reportValidDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

  /** 실적·현황과 보고서 작성실이 함께 쓰는 기간 데이터 읽기(10분 캐시, 계정·기간 검증). */
  async function reportFetchPeriod({needDept = false, force = false} = {}) {
    const w = reportState(), {from, to} = w.range, from8 = from.replaceAll('-', ''), to8 = to.replaceAll('-', '');
    const key = `${from8}:${to8}`, c = w.cache, fresh = !force && c.key === key && Date.now() - c.at < 600000;
    const hasMine = fresh && Array.isArray(c.docs), hasDept = fresh && Array.isArray(c.dept);
    if (hasMine && (!needDept || hasDept)) return c;
    const owner = currentKey, jobs = [];
    if (!hasMine) {
      jobs.push(Promise.all([GW.submittedRange({from: from8, to: to8, size: 1000}), typeof loadRouting === 'function' ? loadRouting() : null]).then(([sub0, hist]) => {
        if (currentKey !== owner || reportState() !== w) return;
        const docs = (sub0.docs || []).filter(dd => { const dt = String(dd.date || '').replace(/\D/g, '').slice(0, 8); return !dt || (dt >= from8 && dt <= to8); });
        const me = (S.raw && S.raw.principal && S.raw.principal.name) || '';
        const receipts = (Array.isArray(hist?.dept) ? hist.dept : []).filter(r => String(r.toEmp).replace(/\s/g, '') === String(me).replace(/\s/g, '') && String(r.date).replace(/-/g, '').slice(0, 8) >= from8 && String(r.date).replace(/-/g, '').slice(0, 8) <= to8);
        const routingPartial = !hist || !Array.isArray(hist.dept) || hist.failed?.includes('dept') || (hist.from && hist.from > from8) || (hist.to && hist.to < to8) || (!hist.failed && typeof routingFailedRecently === 'function' && routingFailedRecently());
        const oldest = hist?.capped?.includes('dept') ? hist.dept.reduce((o, r) => { const d = String(r.date || '').replace(/\D/g, '').slice(0, 8); return d && (!o || d < o) ? d : o; }, '') : '';
        const routingCapped = !routingPartial && !!hist?.capped?.includes('dept') && !(oldest && oldest < from8);
        Object.assign(w.cache, {key, docs, receipts, partial: (sub0.docs || []).length >= 1000, routingPartial, routingCapped, err: '', at: Date.now()});
      }).catch(e => {
        if (currentKey !== owner || reportState() !== w) return;
        Object.assign(w.cache, {key, err: '상신·접수 문서를 조회하지 못했습니다.'});
        logError('report.mine', String((e && e.message) || e));
      }));
    }
    if (needDept && !hasDept && typeof GW.deptDocs === 'function') {
      jobs.push((async () => {
        const [tree, first] = await Promise.all([typeof GW.binderTree === 'function' ? GW.binderTree().catch(() => []) : [], GW.deptDocs({from, to, page: 1})]);
        if (currentKey !== owner || reportState() !== w) return;
        const docs = [...(first.docs || [])], pages = Math.min(8, Math.ceil((first.total || 0) / (first.size || 100)));
        for (let i = 2; i <= pages; i++) {
          docs.push(...((await GW.deptDocs({from, to, page: i})).docs || []));
          if (currentKey !== owner || reportState() !== w) return;
        }
        const group = new Map((tree || []).map(b => [b.key, b.group])), seen = new Set();
        const clean = docs.filter(d => !seen.has(d.id) && seen.add(d.id)).map(d => ({...d, group: group.get(d.key) || '기타'}));
        Object.assign(w.cache, {key, dept: clean, deptPartial: clean.length < (first.total || 0), deptErr: '', at: Date.now()});
      })().catch(e => {
        if (currentKey !== owner || reportState() !== w) return;
        Object.assign(w.cache, {key, deptErr: '부서문서함을 조회하지 못했습니다.'});
        logError('report.dept', String((e && e.message) || e));
      }));
    }
    await Promise.all(jobs);
    return w.cache;
  }

  async function reportLoadDash(force = false) {
    const w = reportState(), {from, to} = w.range;
    if (!reportValidDate(from) || !reportValidDate(to) || from > to) { toast('시작일과 종료일을 날짜 순서에 맞게 입력하세요.'); return; }
    if (w.busy) return;
    const owner = currentKey;
    w.busy = true;
    if (S.view === 'overview') renderMain();
    try {
      await reportFetchPeriod({needDept: w.scope === 'dept', force});
      if (typeof TD === 'object' && TD && !TD.list && !TD.busy && !TD.err && typeof todoGwOk === 'function' && todoGwOk()) {
        Promise.resolve(todoLoad({sweep: false})).catch(() => {}).finally(() => { if (S.view === 'overview' && currentKey === owner) renderMain(); });
      }
    } finally {
      if (currentKey === owner && reportState() === w) {
        w.busy = false;
        if (S.view === 'overview') renderMain();
      }
    }
  }

  function reportEnsure() {
    if (S.view === 'overview') {
      const w = reportState(), key = `${w.range.from.replaceAll('-', '')}:${w.range.to.replaceAll('-', '')}`;
      const ok = w.cache.key === key && Date.now() - w.cache.at < 600000 && (w.scope === 'dept' ? Array.isArray(w.cache.dept) : Array.isArray(w.cache.docs));
      if (!ok && !w.busy && !(w.scope === 'dept' ? w.cache.deptErr : w.cache.err)) reportLoadDash(false);
    }
  }

  function reportCurrentBudgetRows() {
    const projs = typeof budgetPinned === 'function' ? budgetPinned(S.a && S.a.budget && S.a.budget.projects) : (S.a && S.a.budget && S.a.budget.projects) || [];
    return typeof R.reportBudgetRows === 'function' ? R.reportBudgetRows(projs, (S.settings && S.settings.budget) || []) : [];
  }

  function reportPolicyBasket() {
    const b = store.get('policyBasket', []);
    return Array.isArray(b) ? b : [];
  }

  /** 현재 선택된 프리셋·출처·체크 상태로 구조화 초안을 다시 조립해 S.weekly에 반영한다(편집기 구조 모드에서 사용). */
  function reportApplyBuilt(save = true) {
    const w = reportState(), {from, to} = w.range, c = w.cache;
    const pr = (S.raw && S.raw.principal) || {}, me = `${pr.deptName || ''} ${pr.name || ''}`.trim();
    const bd = briefData(), bMine = briefMine(bd);
    const built = R.reportBuildStructured({
      template: w.template, from, to, me, deptName: pr.deptName || '', compName: (typeof GW.context === 'function' && GW.context().compName) || '',
      submitted: c.docs || [], receipts: c.receipts || [], deptDocs: c.dept || [],
      todos: (typeof TD === 'object' && TD && Array.isArray(TD.list)) ? TD.list : [],
      budgetRows: reportCurrentBudgetRows(),
      deadlines: (S.a && S.a.deadlines) || [],
      events: (S.raw && S.raw.data && S.raw.data.schedule && S.raw.data.schedule.events) || [],
      policyBasket: reportPolicyBasket(),
      manualItems: w.manual, basketIds: [...w.basket], excludedIds: [...w.excluded], sources: w.sources,
      briefSummary: bd && bd.summary, briefMineList: bMine,
    });
    w.built = built;
    const notes = [];
    if (w.template === 'dept') {
      notes.push(`부서문서 ${(c.dept || []).length}건(근태 신청 제외)`);
      if (c.deptPartial) notes.push('전체 중 최근 일부만 읽음');
    } else if (w.template === 'briefing') {
      notes.push(`내 업무 ${bMine.length}건 기준`);
    } else {
      const recvN = (c.docs || []).filter(d => d.form === '접수문서').length;
      notes.push(`상신 ${(c.docs || []).length - recvN}건`);
      if (c.partial) notes.push('자료가 1,000건에서 잘려 앞부분이 빠졌을 수 있습니다');
      notes.push(c.routingCapped ? '접수 이력이 최신 500건에서 잘려 접수 실적이 일부일 수 있음' : c.routingPartial ? '접수 이력은 조회되지 않았거나 기간이 일부여서 접수 실적이 일부일 수 있음' : `접수 ${(c.receipts || []).length}건`);
    }
    if (w.basket.size) notes.push(`실적·현황에서 선택한 ${w.basket.size}건 기준`);
    notes.push('원본과 대조 필요');
    const head = `[자료 범위: ${notes.join(' · ')}]\n[자료 조회 기준: ${reportCollectedAt(new Date())}]\n[보고 기간: ${from.replaceAll('-', '')} ~ ${to.replaceAll('-', '')}]\n\n`;
    S.weekly = head + built.text;
    w.built = {...built, fullText: S.weekly};
    if (save) saveLocal();
    return w.built;
  }

  async function makeWeekly() {
    const w = reportState(), {from, to} = w.range;
    if (w.busy) return;
    if (!reportValidDate(from) || !reportValidDate(to) || from > to) { reportStatus(w, '시작일과 종료일을 날짜 순서에 맞게 입력하세요.'); return; }
    if (to > reportRange('week').to) { reportStatus(w, '종료일은 오늘까지 선택할 수 있습니다.'); return; }
    const range = {from: from.replaceAll('-', ''), to: to.replaceAll('-', '')};
    const original = S.weekly;
    if (original.trim() && !(typeof askConfirm === 'function' ? await askConfirm('초안 새로 만들기', '기존 초안을 새로 만들까요? 현재 초안은 조회에 성공한 뒤 복구본으로 보관합니다.', '새로 만들기') : confirm('기존 초안을 새로 만들까요? 현재 초안은 조회에 성공한 뒤 복구본으로 보관합니다.'))) return;
    const current = () => reportState() === w && getUserKey() === w.owner;
    w.busy = true; reportStatus(w, w.template === 'dept' ? '선택한 기간의 부서문서함 자료를 읽고 있습니다.' : '선택한 기간의 상신·접수 자료를 읽고 있습니다.');
    try {
      if (typeof R.reportBuildStructured !== 'function') {
        // 순수 모듈이 없는 레거시 조각 테스트 호환
        const [sub0, hist] = await Promise.all([GW.submittedRange({from: range.from, to: range.to, size: 1000}), loadRouting()]);
        if (!current()) return;
        const sub = {...sub0, docs: sub0.docs.filter(dd => { const dt = String(dd.date || '').replace(/\D/g, '').slice(0, 8); return !dt || (dt >= range.from && dt <= range.to); })};
        const me = S.raw.principal.name;
        const receipts = (Array.isArray(hist?.dept) ? hist.dept : []).filter(r => String(r.toEmp).replace(/\s/g, '') === String(me).replace(/\s/g, '') && String(r.date).replace(/-/g, '').slice(0, 8) >= sub.from && String(r.date).replace(/-/g, '').slice(0, 8) <= sub.to);
        if (S.weekly !== original || w.range.from !== from || w.range.to !== to) { reportStatus(w, '조회 중 기간이나 초안이 바뀌어 기존 글을 유지했습니다.'); return; }
        const draft = R.weeklyReport({submitted: sub.docs, receipts, me: `${S.raw.principal.deptName} ${me}`, from: sub.from, to: sub.to, extraLines: typeof todoWeeklyFor === 'function' ? todoWeeklyFor(sub.from, sub.to) : []});
        const recvN = sub.docs.filter(d => d.form === '접수문서').length, recvAll = +(draft.match(/^○ 접수 처리 (\d+)건/m) || [])[1] || 0;
        const notes = [`상신 ${sub.docs.length - recvN}건`];
        if (sub0.docs.length >= 1000) notes.push('자료가 1,000건에서 잘려 앞부분이 빠졌을 수 있습니다');
        const routingPartial = !hist || !Array.isArray(hist.dept) || hist.failed?.includes('dept') || (hist.from && hist.from > range.from) || (hist.to && hist.to < range.to) || (!hist.failed && typeof routingFailedRecently === 'function' && routingFailedRecently());
        const oldest = hist?.capped?.includes('dept') ? hist.dept.reduce((o, r) => { const d = String(r.date || '').replace(/\D/g, '').slice(0, 8); return d && (!o || d < o) ? d : o; }, '') : '';
        notes.push(!routingPartial && hist?.capped?.includes('dept') && !(oldest && oldest < range.from) ? '접수 이력이 최신 500건에서 잘려 접수 실적이 일부일 수 있음' : routingPartial ? '접수 이력은 조회되지 않았거나 기간이 일부여서 접수 실적이 일부일 수 있음' : `접수 ${recvAll}건`);
        notes.push('원본과 대조 필요');
        if (original.trim() && !store.set('weeklyRecovery', {at: Date.now(), text: original})) { reportStatus(w, '복구본을 저장할 수 없어 기존 초안을 유지했습니다.'); return; }
        S.weekly = `[자료 범위: ${notes.join(' · ')}]\n[자료 조회 기준: ${reportCollectedAt(new Date())}]\n[보고 기간: ${range.from} ~ ${range.to}]\n\n` + draft;
        if (!saveLocal()) { S.weekly = original; reportStatus(w, '저장할 수 없어 기존 초안을 유지했습니다.'); return; }
      } else {
        const needDept = w.template === 'dept';
        if (w.template !== 'briefing') await reportFetchPeriod({needDept, force: true});
        if (!current()) return;
        if (S.weekly !== original || w.range.from !== from || w.range.to !== to) { reportStatus(w, '조회 중 기간이나 초안이 바뀌어 기존 글을 유지했습니다.'); return; }
        if (needDept && w.cache.deptErr) { reportStatus(w, w.cache.deptErr + ' 기존 초안은 그대로입니다.'); return; }
        if (!needDept && w.template !== 'briefing' && w.cache.err) { reportStatus(w, w.cache.err + ' 기존 초안은 그대로입니다.'); return; }
        if (original.trim() && !store.set('weeklyRecovery', {at: Date.now(), text: original})) { reportStatus(w, '복구본을 저장할 수 없어 기존 초안을 유지했습니다.'); return; }
        w.excluded.clear(); w.aiDiff = null; w.aiErr = '';
        reportApplyBuilt(false);
        if (!saveLocal()) { S.weekly = original; reportStatus(w, '저장할 수 없어 기존 초안을 유지했습니다.'); return; }
      }
      w.note = '초안을 만들었습니다. 항목을 고르거나 내용을 편집하세요.';
      if (S.view === 'report') { w.busy = false; const active = root.activeElement?.id; renderMain(); $(active === 'wkFrom' || active === 'wkTo' ? '#' + active : '#weekly')?.focus({preventScroll: true}); }
    } catch (err) { if (current()) reportStatus(w, '자료를 조회하지 못했습니다. 기존 초안은 그대로입니다.'); }
    finally { if (current()) { w.busy = false; reportStatus(w, w.note); } }
  }

  // ----- 내보내기·브리핑 공통 -----
  const weeklyHtml = text => `<div style="font-family:'함초롬바탕','맑은 고딕',serif;font-size:11pt;line-height:1.7">${String(text || '').split('\n').map(l => l.startsWith('□') ? `<p><b>${esc(l)}</b></p>` : l.startsWith('○') ? `<p style="margin-left:10pt"><b>${esc(l)}</b></p>` : l.startsWith('  -') || l.startsWith('- ') ? `<p style="margin-left:24pt">${esc(l.trim())}</p>` : l.startsWith('※') ? `<p style="color:#666;font-size:9pt">${esc(l)}</p>` : /^\[.+\]$/.test(l.trim()) ? `<p style="color:#666;font-size:9pt;margin:2px 0">${esc(l)}</p>` : l ? `<p>${esc(l)}</p>` : '').join('')}</div>`;
  function weeklyExportText() {
    const text = S.weekly;
    const period = typeof R.weeklyDraftPeriod === 'function' ? R.weeklyDraftPeriod(text) : null;
    return [
      !/^\[보고 기간:/m.test(text) && `[보고 기간: ${period?.full || period?.label || '확인 불가'}]`,
      !/^\[자료 조회 기준:/m.test(text) && '[자료 조회 기준: 확인 불가]',
      !/^\[자료 범위:/m.test(text) && '[자료 범위: 확인 불가 · 원본과 대조 필요]',
      text,
    ].filter(Boolean).join('\n');
  }
  const weeklyExportDocumentHtml = text => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>업무 실적 보고서</title><style>body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;max-width:860px;margin:32px auto;padding:0 20px;color:#111;line-height:1.7}h1{font-size:20px;margin:0 0 12px;border-bottom:2px solid #222;padding-bottom:8px}@media print{body{margin:0;padding:0;max-width:none}}</style></head><body><h1>업무 실적 보고서</h1>${weeklyHtml(text)}</body></html>`;
  function weeklyExportTable() {
    const text = weeklyExportText();
    const period = typeof R.weeklyDraftPeriod === 'function' ? R.weeklyDraftPeriod(text) : null;
    const sub = [], rows = [];
    for (const raw of text.split('\n')) {
      const l = raw.trim();
      if (!l) continue;
      if (/^\[.+\]$/.test(l)) { sub.push(l.slice(1, -1)); continue; }
      const kind = l.startsWith('□') ? '주요 영역' : l.startsWith('○') ? '세부 과업' : l.startsWith('-') ? '실적 내용' : l.startsWith('※') ? '참고' : '내용';
      rows.push([kind, l]);
    }
    return {
      title: `업무 실적 보고서${period?.label ? ' (' + (period.full || period.label) + ')' : ''}`,
      sub: sub.length ? sub : ['GW 비서에서 내려받음'],
      head: ['구분', '보고 내용'],
      rows: rows.length ? rows : [['내용', text.trim() || '(내용 없음)']],
      widths: [16, 78], center: [0], sheet: '업무 실적 보고서',
    };
  }
  function briefCoverage(scope) {
    const a = S.a, failed = (a.failed || []).map(f => f.name).filter(Boolean);
    const missing = a.sessionExpired || (a.failed || []).length || a.status?.some(x => !x.ok);
    return `자료 조회 기준: ${reportCollectedAt(a.collectedAt)} · ${scope} · ${missing ? `일부 자료 미조회${failed.length ? ': ' + failed.join(', ') : ''}${a.sessionExpired ? ' (로그인 필요)' : ''} — 미조회는 0건이 아닙니다.` : '그룹웨어에서 수집된 목록 기준이며 원본 전체가 아닙니다.'}`;
  }
  // 브리핑은 홈·할 일과 같은 일만 센다: 완료·숨김·미룬 일은 빼고 건수도 다시 센다.
  function briefData() {
    const a = S.a, st = x => (typeof stateOf === 'function' ? stateOf(x) : x.state);
    if (typeof isHidden !== 'function' || !Array.isArray(a?.actions)) return a;
    const actions = a.actions.filter(x => (!isHidden(x.key) || resurfaced(x.key)) && !isSnoozed(x.key)), mine = actions.filter(x => x.scope !== 'ref'), doing = mine.filter(x => st(x) !== 'wait'), n = (...k) => mine.filter(x => k.includes(st(x))).length;
    const byArea = Object.fromEntries(Object.keys(a.summary?.mine?.byArea || {}).map(k => [k, doing.filter(x => x.area === k).length]));
    const kept = new Set(actions.map(x => x.key)), gone = new Set(a.actions.filter(x => !kept.has(x.key)).map(x => x.key));
    return {...a, actions, deadlines: (a.deadlines || []).filter(x => !gone.has(x.key)), summary: {...a.summary, ref: actions.length - mine.length, mine: {...a.summary?.mine, total: doing.length, urgent: n('overdue', 'urgent'), todo: n('todo'), check: n('check'), confirm: n('confirm'), wait: n('wait'), byArea}}};
  }
  const briefMine = a => (Array.isArray(a?.actions) ? a.actions.filter(x => isMine(x) && stateOf(x) !== 'wait') : []);
  const briefExportHtml = () => R.renderHtml(briefData()).replace('<h1>그룹웨어 업무 브리핑</h1>', title => `${title}<p class="muted">${esc(briefCoverage('브리핑 조회 자료 · 최근 목록 및 표시 한도 적용'))}</p>`);
  const briefExportText = () => briefCoverage('브리핑 조회 자료 · 요약 및 표시 한도 적용') + '\n\n' + R.renderMarkdown(briefData());
  /** 화면의 '가까운 기한'과 '관심 사업 예산'을 내보내는 표의 줄로. 내 할 일 줄에 이미 기한이 보이는 것은 겹쳐 적지 않는다. */
  function briefExtraRows(a, shown) {
    if (typeof R.reportNativeBriefing !== 'function') return {rows: [], note: ''};
    const vm = R.reportNativeBriefing(a, {mine: shown, budgetRows: reportCurrentBudgetRows(), today: today()}), keys = new Set(shown.filter(x => x.deadline).map(x => x.key));
    const near = vm.deadlines.filter(x => !x.key || !keys.has(x.key));
    return {
      rows: [
        ...near.map(x => ['가까운 기한', x.title || '', x.source || '', String(x.date || '').slice(5) + ' ' + ddayText(x.dday)]),
        ...vm.budgetRows.map(b => ['사업 예산', b.name || '', `예산 ${won(b.budget)}원 · 집행 ${won(b.executed)}원 · 잔액 ${won(b.balance)}원 · 집행률 ${b.rateText}`, '']),
      ],
      note: `${near.length ? ` · 가까운 기한 ${near.length}건` : ''}${vm.budgetRows.length ? ` · 관심 사업 예산 ${vm.budgetRows.length}개` : ''}`,
    };
  }
  function briefExportTable() {
    const a = briefData(), m = a.summary?.mine || {}, visible = briefMine(a), extra = briefExtraRows(a, visible);
    const rows = visible.map(x => [
      STATE_NAME[stateOf(x)] || '확인',
      x.title || '',
      x.headline || x.kind || '',
      x.deadline ? x.deadline.date.slice(5) + ' ' + ddayText(x.deadline.dday) : '',
    ]);
    return {
      title: `그룹웨어 업무 브리핑 (${today()})`,
      sub: [
        briefCoverage(`내 업무 ${visible.length}건${extra.note} 기준`),
        `처리·확인 ${m.total ?? visible.length}건 (급함 ${m.urgent ?? 0} · 할 일 ${m.todo ?? 0} · 확인 ${m.check ?? 0}) · 참고 ${a.summary?.ref ?? 0}건 · 잔여 연차 ${fmtDays(a.summary?.leaveRemaining)}`,
      ],
      head: ['구분', '제목 · 내용', '해야 할 일 · 참고', '기한'],
      rows: [...(rows.length ? rows : [['안내', '오늘 처리할 업무가 없습니다.', '', '']]), ...extra.rows],
      widths: [14, 42, 26, 14], center: [0, 3], sheet: '오늘 브리핑',
    };
  }
  const briefHtml = () => {
    const a = briefData(), m = a.summary.mine || {}, visible = briefMine(a), extra = briefExtraRows(a, visible.slice(0, 30));
    const more = extra.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
    const rows = visible.slice(0, 30).map(x => `<tr><td>${STATE_NAME[stateOf(x)]}</td><td>${esc(x.title)}</td><td>${esc(x.headline || x.kind)}</td><td>${esc(x.deadline ? x.deadline.date.slice(5) + ' ' + ddayText(x.deadline.dday) : '')}</td></tr>`).join('');
    return `<p><b>그룹웨어 업무 브리핑 요약</b></p><p>${esc(briefCoverage(`현재 화면의 내 업무 ${visible.length}건 중 ${Math.min(30, visible.length)}건 표시${extra.note}`))}</p><p>내 처리할 일 ${m.total ?? visible.length}건(급함 ${m.urgent ?? 0} · 할 일 ${m.todo ?? 0} · 확인 ${m.check ?? 0}), 참고 ${a.summary.ref ?? 0}건, 잔여 연차 ${fmtDays(a.summary.leaveRemaining)}</p><table border="1" cellspacing="0" cellpadding="4" class="u-border-collapse-collapse u-fs-10pt"><tr><th>구분</th><th>내용</th><th>해야 할 일 · 참고</th><th>기한</th></tr>${rows}${more}</table>`;
  };
