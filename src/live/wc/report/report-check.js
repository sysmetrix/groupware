// GW 비서 · 흐름·보고 > 점검·브리핑 탭 (v1.258) + 홈 브리핑 출력 창.
// 구버전 iframe(renderHtml) 대신 GW 비서 네이티브 컴포넌트와 결과보고 미상신·지출 점검 원클릭 연결을 제공한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const RP_AUDIT_OV_KEY = 'reportAuditOverrides';
  function reportAuditOverrides() {
    const v = store.get(RP_AUDIT_OV_KEY, null);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  }
  function reportAuditSaveOverride(planId, entry) {
    const id = String(planId || '').trim();
    if (!id) return false;
    const ov = {...reportAuditOverrides(), [id]: {...entry, at: Date.now()}};
    if (!store.set(RP_AUDIT_OV_KEY, ov)) {
      toast(currentKey === 'default' ? '로그인 사용자 정보가 확인되지 않아 판정을 저장하지 못했습니다.' : '저장 공간이 부족해 판정을 저장하지 못했습니다.');
      return false;
    }
    return true;
  }
  function reportAuditClearOverride(planId) {
    const id = String(planId || '').trim();
    if (!id) return false;
    const ov = {...reportAuditOverrides()};
    delete ov[id];
    if (!store.set(RP_AUDIT_OV_KEY, ov)) {
      toast(currentKey === 'default' ? '로그인 사용자 정보가 확인되지 않아 판정을 해제하지 못했습니다.' : '저장 공간 오류로 판정을 해제하지 못했습니다.');
      return false;
    }
    return true;
  }

  function reportAuditDocs() {
    const learned = typeof patLoad === 'function' ? ((patLoad() || {}).docs || {}) : {};
    const sub = typeof getPendingPlansList === 'function' && getPendingPlansList.sub ? getPendingPlansList.sub : {};
    return Object.values({...sub, ...learned});
  }

  function reportAuditData() {
    if (typeof R.reportPlanAudit === 'function') {
      const w = reportState(), au = w.audit || {};
      const origin = typeof window !== 'undefined' && window.location ? window.location.origin : '';
      const rng = typeof R.reportAuditRange === 'function' ? R.reportAuditRange(au.range || 'recent', today()) : {from: '', to: today()};
      return R.reportPlanAudit({
        docs: reportAuditDocs(), today: today(), origin, from: rng.from, to: rng.to,
        overrides: reportAuditOverrides(), deptReports: Array.isArray(au.deptReports) ? au.deptReports : [],
      });
    }
    return null;
  }

  function reportAuditSetRange(v) {
    const w = reportState(), au = w.audit;
    const next = ['recent', 'year', 'lastyear'].includes(v) ? v : 'recent';
    if (au.range === next) return;
    au.range = next;
    au.reqSeq = (au.reqSeq || 0) + 1;
    au.aiMatches = []; au.aiErr = '';
    if (au.deptRange && au.deptRange !== next) { au.deptReports = []; au.deptAt = 0; au.deptRange = ''; au.deptCapped = false; au.deptErr = ''; }
    if (S.view === 'briefing') renderMain();
  }

  async function reportAuditDeptLoad() {
    const w = reportState(), au = w.audit;
    if (au.deptBusy) return;
    if (typeof GW.deptDocs !== 'function') { toast('부서문서함 조회 기능을 사용할 수 없습니다.'); return; }
    const owner = currentKey, epoch = S.apEpoch, seq = au.reqSeq || 0, reqRange = au.range || 'recent';
    const alive = () => currentKey === owner && S.apEpoch === epoch && (typeof getUserKey !== 'function' || getUserKey() === owner) && reportState() === w && (au.reqSeq || 0) === seq;
    au.deptBusy = true; au.deptErr = ''; au.deptCapped = false;
    if (S.view === 'briefing') renderMain();
    try {
      const rng = typeof R.reportAuditRange === 'function' ? R.reportAuditRange(reqRange, today()) : {from: '', to: today()};
      const first = await GW.deptDocs({from: rng.from, to: today(), page: 1});
      if (!alive()) return;
      const docs = [...(first.docs || [])];
      const totalPages = Math.ceil((first.total || 0) / (first.size || 100));
      const pages = Math.min(5, totalPages);
      for (let i = 2; i <= pages; i++) {
        const next = await GW.deptDocs({from: rng.from, to: today(), page: i});
        if (!alive()) return;
        docs.push(...(next.docs || []));
      }
      const seen = new Set();
      au.deptReports = docs.filter(d => d && d.id && !d.secret && !seen.has(d.id) && seen.add(d.id) && /결과\s*보고/.test(String(d.title || '')));
      au.deptAt = Date.now();
      au.deptRange = reqRange;
      au.deptCapped = totalPages > 5;
      toast(`부서문서함 결과보고 ${au.deptReports.length}건을 대조했습니다.${au.deptCapped ? ' (최대 5쪽까지만 조회)' : ''}`);
    } catch (e) {
      if (alive()) {
        au.deptErr = '부서문서함을 조회하지 못했습니다.';
        toast(au.deptErr);
      }
    } finally {
      if (reportState() === w) {
        au.deptBusy = false;
        if (S.view === 'briefing') renderMain();
      }
    }
  }

  async function reportAuditAiSuggest(el) {
    const w = reportState(), au = w.audit;
    if (au.aiBusy) return;
    if (typeof gated === 'function' && gated('aiAssistant')) return;
    if (typeof teamReportPolish !== 'function' || typeof R.reportAuditAiPayload !== 'function' || typeof R.reportAuditParseAi !== 'function') {
      toast('AI 후보 확인 기능을 사용할 수 없습니다.');
      return;
    }
    const audit = reportAuditData();
    if (!audit) return;
    const payload = R.reportAuditAiPayload(audit);
    if (!payload.targetCount) { toast('AI로 확인할 미상신·확인 필요 계획서가 없습니다.'); return; }
    if (!payload.candCount) { toast('대조할 결과보고 후보가 없습니다. 먼저 [현황 갱신]이나 [부서 후보]를 실행해 주세요.'); return; }
    const allow = typeof aiConsentIds === 'function' ? aiConsentIds() : (typeof aiConnected === 'function' ? aiConnected().map(x => x.id) : []);
    if (!allow.length) { toast('AI가 연결되어 있지 않습니다. 설정에서 먼저 연결해 주세요.'); return; }
    const owner = currentKey, epoch = S.apEpoch, seq = au.reqSeq || 0;
    const alive = () => currentKey === owner && S.apEpoch === epoch && (typeof getUserKey !== 'function' || getUserKey() === owner) && reportState() === w && (au.reqSeq || 0) === seq;
    const consent = typeof teamDraftConsentText === 'function' ? teamDraftConsentText(`미확인 계획서 ${payload.targetCount}건과 결과보고 후보 ${payload.candCount}건 제목·번호`, allow) : '미확인 계획서와 결과보고 제목·번호를 외부 AI로 보냅니다.';
    if (!(await cAct(el, 'AI로 결과보고 후보 찾기', consent + ' 추천 결과는 바로 저장하지 않고 화면에서 확인한 뒤 적용합니다.', '보내고 찾기'))) return;
    if (!alive()) return;
    au.aiBusy = true; au.aiErr = ''; au.aiMatches = [];
    if (S.view === 'briefing') renderMain();
    try {
      const r = await teamReportPolish('audit', payload.text, {allow, owner});
      if (!alive()) return;
      if (!r.ok) { au.aiErr = r.text || 'AI 후보 확인에 실패했습니다.'; }
      else {
        const matches = R.reportAuditParseAi(r.text, payload.planIds, payload.reportIds);
        au.aiMatches = matches;
        toast(matches.length ? `AI가 갈음 후보 ${matches.length}건을 찾았습니다. 확인 후 적용하세요.` : 'AI가 확신하는 갈음 후보를 찾지 못했습니다.');
      }
    } catch (e) {
      if (alive()) au.aiErr = String((e && e.message) || e);
    } finally {
      if (reportState() === w) {
        au.aiBusy = false;
        if (S.view === 'briefing') renderMain();
      }
    }
  }

  function openReportAuditMarkModal(planId) {
    const audit = reportAuditData();
    const row = audit && (audit.rows || []).find(r => String(r.id) === String(planId));
    if (!row) { toast('해당 계획서를 찾지 못했습니다.'); return; }
    const allOpts = audit.reportOptions || [];
    const prefIds = new Set((row.deptCandidates || []).map(c => c.id));
    const ordered = [...allOpts.filter(o => prefIds.has(o.id)), ...allOpts.filter(o => !prefIds.has(o.id))].slice(0, 80);
    const selHtml = '<option value="__direct__">문서 선택 없이 직접 완료 처리</option>'
      + ordered.map(o => `<option value="${esc(o.id)}">${esc(`[${o.scope}] ${o.date || '-'} · ${o.docNo} · ${o.title.slice(0, 50)}`)}</option>`).join('');
    closeOverlay(); S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" role="dialog" aria-modal="true" aria-label="계획서 완료·제외 지정" style="width:min(560px,94vw);max-height:90vh;overflow:auto;padding:22px 24px">
      <button class="btn icon ghost x" data-act="closeOverlay" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-mt-0">계획서 완료·제외 지정</h2>
      <p class="muted u-mb-12px"><b>${esc(row.title)}</b> (${esc(row.docNo)} · ${esc(row.date || '-')})</p>
      <div class="box u-mb-12px">
        <h3 class="u-mt-0">1. 완료 처리 (결과보고 연결 · 직접 완료)</h3>
        <p class="muted">자동으로 연결되지 않은 결과보고·실적 문서를 고르거나, 문서 없이 직접 완료로 지정합니다.</p>
        <label class="vh" for="rpOvSel">연결할 문서 또는 직접 완료</label>
        <select id="rpOvSel" class="inp" style="width:100%;margin-top:6px">${selHtml}</select>
        <label class="vh" for="rpOvDocNo">문서번호 직접 입력</label>
        <input id="rpOvDocNo" class="inp u-mt-8px" style="width:100%" placeholder="문서번호(직접 완료 시 선택, 예: 부서-1234)" maxlength="40" autocomplete="off">
        <label class="vh" for="rpOvNote">완료 사유·메모</label>
        <input id="rpOvNote" class="inp u-mt-8px" style="width:100%" placeholder="사유·메모(선택, 예: 연간 결과보고 갈음, 동료 상신 완료)" maxlength="80" autocomplete="off">
        <div class="acts"><button type="button" class="btn sm primary" data-act="rpAuditSaveMatch" data-id="${esc(row.id)}">완료 처리 저장</button></div>
      </div>
      <div class="box">
        <h3 class="u-mt-0">2. 점검 대상에서 제외</h3>
        <p class="muted">별도 결과보고가 필요 없는 계획서라면 제외문서로 옮깁니다.</p>
        <label class="vh" for="rpOvReason">제외 사유</label>
        <input id="rpOvReason" class="inp" style="width:100%;margin-top:6px" placeholder="제외 사유(예: 자체 계획, 취소 사업)" maxlength="80" autocomplete="off">
        <div class="acts"><button type="button" class="btn sm" data-act="rpAuditSaveExclude" data-id="${esc(row.id)}">점검 제외 저장</button><button type="button" class="btn sm ghost" data-act="closeOverlay">닫기</button></div>
      </div>
    </div></div>`;
  }

  function openReportAuditOverridesModal() {
    const ov = reportAuditOverrides(), entries = Object.entries(ov);
    const docs = reportAuditDocs(), byId = new Map(docs.map(d => [String(d.id), d]));
    const rows = entries.map(([pid, item]) => {
      const p = byId.get(pid);
      const label = item.type === 'match'
        ? (item.reportId
          ? `갈음 연결 → ${item.reportDocNo || '(결재중)'} ${item.reportTitle || ''}${item.note ? ` (${item.note})` : ''}`
          : `직접 완료 처리 · ${item.reportDocNo || '(수동 완료)'}${item.note ? ` (${item.note})` : ''}`)
        : `점검 제외 · ${item.reason || '사유 없음'}`;
      return `<li class="rp-li"><div class="rp-li-main"><b class="rp-li-t">${esc((p && p.title) || `계획서 #${pid}`)}</b><span class="rp-li-sub">${esc(label)}</span></div><button type="button" class="btn sm" data-act="rpAuditClearOv" data-id="${esc(pid)}">해제</button></li>`;
    }).join('');
    closeOverlay(); S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" role="dialog" aria-modal="true" aria-label="수동 판정 관리" style="width:min(580px,94vw);max-height:90vh;overflow:auto;padding:22px 24px">
      <button class="btn icon ghost x" data-act="closeOverlay" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-mt-0">수동 판정 관리 <span class="muted">${entries.length}건</span></h2>
      <p class="muted">해제하면 자동 규칙 판정으로 돌아갑니다.</p>
      ${rows ? `<ul class="rp-list">${rows}</ul>` : '<p class="muted">저장된 수동 판정이 없습니다.</p>'}
      <div class="acts u-jc-flex-end"><button type="button" class="btn sm" data-act="closeOverlay">닫기</button></div>
    </div></div>`;
  }

  function reportAuditDirectComplete(planId, docNo = '', note = '') {
    const dno = String(docNo || '').trim(), memo = String(note || '').trim();
    if (!reportAuditSaveOverride(planId, {type: 'match', reportId: '', reportDocNo: dno || '(수동 완료)', reportTitle: memo || '수동 완료 처리', reportDate: today(), note: memo})) return;
    const w = reportState();
    if (w.audit && Array.isArray(w.audit.aiMatches)) w.audit.aiMatches = w.audit.aiMatches.filter(m => String(m.planId) !== String(planId));
    closeOverlay();
    if (S.view === 'briefing') renderMain();
    toast('결과보고 완료로 지정했습니다.');
  }

  function reportAuditQuickMatch(planId, reportId, note = '', fromModal = false) {
    const audit = reportAuditData();
    const opt = audit && (audit.reportOptions || []).find(o => String(o.id) === String(reportId));
    if (!opt) { toast('연결할 결과보고를 찾지 못했습니다.'); return; }
    if (!reportAuditSaveOverride(planId, {type: 'match', reportId: opt.id, reportTitle: opt.title, reportDocNo: opt.docNo, reportDate: opt.date, note})) return;
    const w = reportState();
    if (w.audit && Array.isArray(w.audit.aiMatches)) w.audit.aiMatches = w.audit.aiMatches.filter(m => String(m.planId) !== String(planId));
    if (fromModal) closeOverlay();
    if (S.view === 'briefing') renderMain();
    toast('결과보고 갈음 연결을 저장했습니다.');
  }

  async function reportAuditRefresh() {
    const w = reportState(), au = w.audit;
    if (au.busy) return;
    if (typeof learnPatterns !== 'function') { toast('이 화면에서는 결재문서를 갱신할 수 없습니다.'); return; }
    const owner = currentKey, epoch = S.apEpoch;
    const alive = () => currentKey === owner && S.apEpoch === epoch && (typeof getUserKey !== 'function' || getUserKey() === owner) && reportState() === w;
    Object.assign(au, {busy: true, prog: '최근 1년 상신문서를 확인하는 중입니다…', note: '', err: ''});
    if (S.view === 'briefing') renderMain();
    try {
      const res = await learnPatterns({
        limit: 20, budgetMs: 45000, quiet: true, onlyPlanReport: true, includeEmptyBody: true, detail: true,
        onProgress: p => {
          if (!alive()) return;
          au.prog = p.phase === 'reading' && p.total
            ? `계획서·결과보고를 읽는 중입니다 (${p.done + p.errors}/${p.total}건)${p.docNoFixed ? ` · 문서번호 ${p.docNoFixed}건 보정` : ''}…`
            : '최근 1년 상신문서를 확인하는 중입니다…';
          const el = $('#rpAuditStatus');
          if (el && S.view === 'briefing') el.textContent = au.prog;
        },
      });
      if (!alive()) {
        if (currentKey === owner && (typeof getUserKey !== 'function' || getUserKey() === owner) && reportState() === w) au.note = '새로고침으로 갱신이 중단되었습니다. 다시 눌러 이어 확인하세요.';
        return;
      }
      au.at = Date.now();
      au.fixed = res.docNoFixed || 0;
      au.learned = res.done || 0;
      au.left = res.left || 0;
      au.totalSubmitted = res.totalSubmitted || 0;
      if (res.errMsg) {
        au.err = res.errMsg;
        au.note = `일부 확인하지 못했습니다(${res.errMsg}). 저장된 결과로 보여 드립니다.`;
      } else {
        const parts = [
          au.fixed ? `문서번호 ${au.fixed}건 보정` : '',
          res.storageFailed ? '저장 공간 부족으로 문서번호 보정을 저장하지 못함' : '',
          au.learned ? `문서 ${au.learned}건 새로 읽음` : '',
          res.errors ? `읽기 실패 ${res.errors}건` : '',
          au.left ? `미확인 ${au.left}건 남음(다시 누르면 이어 읽음)` : '',
          au.totalSubmitted >= 1000 ? '상신문서 1,000건 상한 도달(앞부분 누락 가능)' : '',
        ].filter(Boolean);
        au.note = parts.length ? `${reportCollectedAt(au.at)} 갱신 · ${parts.join(' · ')}` : `${reportCollectedAt(au.at)} 갱신 · 새로 바뀐 문서가 없습니다.`;
      }
      toast(au.err || res.storageFailed ? '일부 문서를 저장·확인하지 못했습니다. 화면 안내를 확인하세요.' : '결과보고 현황을 최신으로 갱신했습니다.');
    } catch (e) {
      if (alive()) {
        au.err = String((e && e.message) || e);
        au.note = '결과보고 현황을 갱신하지 못했습니다. 잠시 후 다시 시도하세요.';
        toast('결과보고 현황 갱신에 실패했습니다.');
      }
    } finally {
      if (reportState() === w) {
        au.busy = false; au.prog = '';
        if (S.view === 'briefing') renderMain();
      }
    }
  }

  function reportAuditExportXlsx() {
    const audit = reportAuditData();
    if (!audit || typeof R.reportPlanAuditXlsxSheets !== 'function' || typeof R.docExportXlsxSheets !== 'function') {
      toast('결과보고 점검표를 만들 수 없습니다.');
      return;
    }
    if (!audit.learnedCount && !audit.rows.length) {
      toast('아직 읽은 결재문서가 없습니다. 먼저 [현황 갱신]을 눌러 주세요.');
      return;
    }
    try {
      const w = reportState(), t0 = audit.today || today();
      const sheets = R.reportPlanAuditXlsxSheets(audit, {totalSubmitted: (w.audit && w.audit.totalSubmitted) || 0});
      const bytes = R.docExportXlsxSheets(sheets);
      const name = `${t0.slice(0, 4)}년_계획서_결과보고_미상신_점검_${t0.replaceAll('-', '')}.xlsx`;
      GW.saveBlob(new Blob([bytes], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name);
      toast(`결과보고 점검표 엑셀을 내려받았습니다: ${name}`);
    } catch (err) {
      toast('점검표 엑셀을 만들지 못했습니다: ' + String((err && err.message) || err).slice(0, 80));
    }
  }

  function reportMissingPlansBlock() {
    if (typeof getPendingPlansList !== 'function') return '';
    const w = reportState(), au = w.audit || {};
    const audit = reportAuditData();
    if (audit) {
      const c = audit.counts, openRows = audit.rows.filter(r => r.status !== '결과보고 완료');
      const rangeBar = typeof segBar === 'function' ? segBar('점검 기간', 'rpAuditRange', [['recent', '최근 1년'], ['year', '올해'], ['lastyear', '지난해']], au.range || 'recent') : '';
      const aiOn = typeof allowed !== 'function' || allowed('aiAssistant');
      const aiTargets = c.overdue + c.check;
      const list = openRows.slice(0, 10).map(r => {
        const isOver = r.status === '미상신(종료)', isChk = r.status === '확인 필요';
        const badge = isOver ? `<span class="ov-dd hi">일정 종료 ${esc(r.overdueDays)}일 경과</span> · ` : isChk ? '<span class="ov-dd md">확인 필요</span> · ' : '';
        const sub = [r.docNo, r.end ? `일정 ~${r.end.slice(5).replace('-', '/')}` : '일정 미확인', r.note].filter(Boolean).join(' · ');
        const titleEl = r.url ? `<button type="button" class="rp-li-link" data-act="rpOpenDoc" data-url="${esc(r.url)}" data-title="${esc(r.title)}"><b>${esc(r.title)}</b></button>` : `<b class="rp-li-t">${esc(r.title)}</b>`;
        const deptCand = (r.deptCandidates || [])[0];
        const candHtml = deptCand ? `<span class="rp-li-sub">부서 후보: ${esc(deptCand.title)} (${esc(deptCand.docNo || deptCand.date)}) <button type="button" class="hm-link" data-act="rpAuditQuickMatch" data-id="${esc(r.id)}" data-rid="${esc(deptCand.id)}" data-note="부서문서함 결과보고 연결">갈음 연결</button></span>` : '';
        return `<li class="rp-li"><div class="rp-li-main">${titleEl}<span class="rp-li-sub">${badge}${esc(sub)}</span>${candHtml}</div><div class="acts" style="margin:0"><button type="button" class="btn sm ghost" data-act="rpAuditMark" data-id="${esc(r.id)}" title="결과보고로 연결하거나 직접 완료·제외 처리합니다">완료·제외</button><button type="button" class="btn sm" data-act="quickDraft" data-t="result">결과보고 준비</button></div></li>`;
      }).join('');
      const validAi = (Array.isArray(au.aiMatches) ? au.aiMatches : []).map(m => ({
        m,
        pl: (audit.rows || []).find(x => String(x.id) === m.planId && x.status !== '결과보고 완료'),
        rp: (audit.reportOptions || []).find(x => String(x.id) === m.reportId),
      })).filter(x => x.pl && x.rp);
      const aiBox = validAi.length ? `<div class="box u-mt-8px"><div class="rp-ph"><h3 class="u-mt-0">AI 추천 갈음 후보 <span class="muted">${validAi.length}건 · 확인 후 적용</span></h3><button type="button" class="btn sm ghost" data-act="rpAuditAiClear">닫기</button></div><ul class="rp-list">${validAi.map(({m, pl, rp}) => `<li class="rp-li"><div class="rp-li-main"><b class="rp-li-t">${esc(pl.title)} → ${esc(rp.title)} (${esc(rp.docNo)})</b><span class="rp-li-sub">${esc(m.reason || 'AI 추천 후보')}</span></div><button type="button" class="btn sm primary" data-act="rpAuditQuickMatch" data-id="${esc(pl.id)}" data-rid="${esc(rp.id)}" data-note="AI 후보 확인 후 갈음">갈음 적용</button></li>`).join('')}</ul></div>` : '';
      const rngLabel = typeof R.reportAuditRange === 'function' ? R.reportAuditRange(au.range || 'recent', today()).label : '최근 1년';
      const ovCnt = Object.keys(reportAuditOverrides()).length;
      const baseNote = !audit.learnedCount
        ? '아직 본문을 읽은 결재문서가 없어 결과보고 누락 여부를 확인하지 못했습니다. [현황 갱신]을 눌러 계획서와 결과보고를 불러오세요.'
        : `${rngLabel} 기준(${audit.since} ~ ${audit.until}) · 계획서 ${c.total}건 (미상신(종료) ${c.overdue} · 진행 중 ${c.ongoing} · 확인 필요 ${c.check} · 완료 ${c.done}) · 읽은 문서 ${audit.learnedCount}건${au.deptAt && (!au.deptRange || au.deptRange === (au.range || 'recent')) ? ` · 부서 결과보고 ${(au.deptReports || []).length}건 대조${au.deptCapped ? '(5쪽 상한)' : ''}` : ''}${audit.manualCount ? ` · 수동 반영 ${audit.manualCount}건` : ''}${au.range === 'lastyear' ? ' · 최근 1년·보관 기간 안의 문서만 반영됩니다' : ''}.`;
      const statusLine = au.busy ? au.prog : au.deptBusy ? '부서문서함 결과보고를 대조하는 중입니다…' : au.aiBusy ? 'AI가 미확인 계획서의 결과보고 후보를 찾는 중입니다…' : au.aiErr || au.deptErr || au.note;
      return `<section class="rp-panel rp-panel-wide" aria-labelledby="rpMissH">
      <div class="rp-ph"><h2 id="rpMissH">결과보고 누락 점검</h2>
        <div class="acts">${rangeBar}<button type="button" class="btn sm primary" data-act="rpAuditRefresh" ${au.busy ? 'disabled' : ''}>${au.busy ? '갱신 중…' : '현황 갱신'}</button><button type="button" class="btn sm" data-act="rpAuditDept" ${au.deptBusy ? 'disabled' : ''} title="동료가 상신한 부서문서함 결과보고 후보를 대조합니다">${au.deptBusy ? '대조 중…' : '부서 후보'}</button>${aiOn ? `<button type="button" class="btn sm" data-act="rpAuditAi" ${au.aiBusy || !aiTargets ? 'disabled' : ''} title="규칙으로 남는 미상신·확인 필요 건만 AI로 갈음 후보를 찾습니다">${au.aiBusy ? '찾는 중…' : 'AI 후보'}</button>` : ''}<button type="button" class="btn sm" data-act="rpAuditXlsx" ${au.busy || (!audit.learnedCount && !c.total) ? 'disabled' : ''}>${ic('down')}점검표 엑셀</button>${ovCnt ? `<button type="button" class="btn sm ghost" data-act="rpAuditOverrides">수동 판정(${ovCnt})</button>` : ''}<button type="button" class="btn sm" data-act="quickDraft" data-t="result">결과보고 기안 준비</button><button type="button" class="btn sm" data-act="tdReportOpen">할 일로 만들기</button></div>
      </div>
      <p class="muted">${esc(baseNote)}</p>
      ${statusLine ? `<p class="muted" id="rpAuditStatus" role="status">${esc(statusLine)}</p>` : ''}
      ${aiBox}
      ${list ? `<ul class="rp-list">${list}</ul>${openRows.length > 10 ? `<p class="muted">외 ${openRows.length - 10}건 · [점검표 엑셀] 또는 [결과보고 기안 준비]에서 모두 볼 수 있습니다.</p>` : ''}` : ''}
    </section>`;
    }
    const pend = getPendingPlansList({});
    const learned = pend.learnedCount || 0;
    const t0 = today(), since = new Date(Date.parse(t0 + 'T00:00:00Z') - 365 * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
    const day = p => String(p.date || '').replace(/\D/g, '').slice(0, 8);
    const rows = (pend || []).filter(p => !p.similarReport && (!day(p) || day(p) >= since)).map(p => ({
      p, end: p.body && typeof R.tdPlanEnd === 'function' ? R.tdPlanEnd(p.body, day(p).replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3')) : '',
    })).sort((a, b) => (a.end || '9999').localeCompare(b.end || '9999'));
    const ended = rows.filter(x => x.end && x.end < t0);
    const list = rows.slice(0, 8).map(x => {
      const late = x.end && x.end < t0;
      const sub = [x.p.docNo, x.end ? `일정 ~${x.end.slice(5).replace('-', '/')}${late ? ' (종료)' : ''}` : '일정 미확인'].filter(Boolean).join(' · ');
      return `<li class="rp-li"><div class="rp-li-main"><b class="rp-li-t">${esc(x.p.title)}</b><span class="rp-li-sub">${late ? '<span class="ov-dd hi">일정 종료</span> · ' : ''}${esc(sub)}</span></div><button type="button" class="btn sm" data-act="quickDraft" data-t="result">결과보고 준비</button></li>`;
    }).join('');
    const note = !learned ? '아직 본문을 읽은 결재문서가 없어 결과보고 누락 여부를 확인하지 못했습니다. [현황 갱신]에서 계획서를 불러와 점검할 수 있습니다.' : `최근 1년 내 읽은 문서 기준 · 결과보고 미확인 ${rows.length}건(일정 종료 ${ended.length}건). 동료가 상신한 결과보고는 알 수 없습니다.`;
    return `<section class="rp-panel rp-panel-wide" aria-labelledby="rpMissH">
      <div class="rp-ph"><h2 id="rpMissH">결과보고 누락 점검</h2>
        <div class="acts"><button type="button" class="btn sm primary" data-act="rpAuditRefresh" ${au.busy ? 'disabled' : ''}>${au.busy ? '갱신 중…' : '현황 갱신'}</button><button type="button" class="btn sm" data-act="quickDraft" data-t="result">결과보고 기안 준비</button><button type="button" class="btn sm" data-act="tdReportOpen">할 일로 만들기</button></div>
      </div>
      <p class="muted">${esc(note)}</p>
      ${list ? `<ul class="rp-list">${list}</ul>${rows.length > 8 ? `<p class="muted">외 ${rows.length - 8}건 · [결과보고 기안 준비]에서 모두 볼 수 있습니다.</p>` : ''}` : ''}
    </section>`;
  }

  function reportExpenseAuditBlock() {
    const ev = typeof exaHomeCount === 'function' ? exaHomeCount() : null;
    const summary = !ev ? '오늘 지출 점검을 아직 실행하지 않았습니다.' : ev.err ? `지출 자료 ${ev.err}개를 읽지 못했습니다.` : ev.total ? `미처리 지출 증빙 ${ev.total}건이 있습니다.` : '확인된 미처리 지출 증빙이 없습니다.';
    return `<section class="rp-panel rp-panel-wide" aria-labelledby="rpExpH">
      <div class="rp-ph"><h2 id="rpExpH">지출 증빙 점검</h2>
        <div class="acts"><button type="button" class="btn sm" data-act="expAudit">지출 점검 열기</button><button type="button" class="btn sm" data-act="openPay">지출결의 준비</button></div>
      </div>
      <p class="muted">${esc(summary)}</p>
    </section>`;
  }

  function vBriefing() {
    const a = briefData(), mine = briefMine(a), budgetRows = reportCurrentBudgetRows();
    const vm = typeof R.reportNativeBriefing === 'function' ? R.reportNativeBriefing(a, {mine, budgetRows, today: today()}) : {headline: '', mine, moreMine: 0, deadlines: [], budgetRows, events: [], leave: a.leave, att: a.attendance, inProgressSubmitted: 0, rejectedSubmitted: 0};
    const btn = (act, label, cls = '') => `<button type="button" class="btn sm ${cls}" data-act="${act}">${label}</button>`;
    const mineRows = vm.mine.map(x => `<li class="rp-li">
      <div class="rp-li-main"><button type="button" class="rp-li-link" data-act="rpBriefItem" data-k="${esc(x.key)}"><span class="bdg ${esc(stateOf(x))}">${esc(STATE_NAME[stateOf(x)] || '확인')}</span> <b>${esc(x.title)}</b></button>
        <span class="rp-li-sub">${esc([x.area, x.headline || x.kind, x.deadline ? `기한 ${x.deadline.date.slice(5)} (${ddayText(x.deadline.dday)})` : ''].filter(Boolean).join(' · '))}</span>
      </div></li>`).join('');
    const dlRows = vm.deadlines.map(x => `<li class="rp-li"><div class="rp-li-main"><button type="button" class="rp-li-link" data-act="selDeadline" data-k="${esc(x.key || '')}" data-title="${esc(x.title)}"><span class="ov-dd ${x.dday <= 1 ? 'hi' : x.dday <= 3 ? 'md' : ''}">${esc(ddayText(x.dday))}</span> <b>${esc(x.title)}</b></button><span class="rp-li-sub">${esc(x.date)} · ${esc(x.source || '')}</span></div></li>`).join('');
    const bgtRows = vm.budgetRows.map(b => `<li class="rp-li"><div class="rp-li-main"><button type="button" class="rp-li-link" data-act="goBudgetCode" data-v="${esc(b.code)}" data-p="${esc(b.project)}"><b>${esc(b.name)}</b></button><span class="rp-li-sub">예산 ${won(b.budget)}원 · 집행 ${won(b.executed)}원 · 잔액 ${won(b.balance)}원 · 집행률 <b>${esc(b.rateText)}</b></span></div></li>`).join('');
    return `${pgh('흐름·보고')}
<div class="rp-check-wrap">
  ${reportMissingPlansBlock()}
  ${reportExpenseAuditBlock()}
  <section class="rp-sec rp-brief-native" aria-labelledby="rpBriefTitle">
    <div class="rp-h"><h2 id="rpBriefTitle">오늘 브리핑</h2><p>${esc(briefCoverage('최근 조회 목록'))}</p></div>
    <div class="acts rp-dl-bar">${btn('richBrief', '브리핑 요약 복사', 'primary')}${btn('dlBriefHwpx', `${ic('down')}한글(HWPX)`)}${btn('dlBriefXlsx', `${ic('down')}엑셀(XLSX)`)}${btn('dlBrief', `${ic('down')}HTML 저장`)}${btn('printBrief', '인쇄·PDF')}${btn('csvQueue', '할 일 목록 CSV')}</div>
    <p class="ov-line">${esc(vm.headline)}</p>
    <div class="rp-grid">
      <section class="rp-panel" aria-labelledby="rpBmH"><div class="rp-ph"><h3 id="rpBmH">내 처리·확인할 일</h3><span class="muted">${mine.length}건 · 누르면 처리 창</span></div>${mineRows ? `<ul class="rp-list">${mineRows}</ul>${vm.moreMine ? `<p class="muted">외 ${vm.moreMine}건</p>` : ''}` : '<p class="muted">오늘 처리할 업무가 없습니다.</p>'}</section>
      <section class="rp-panel" aria-labelledby="rpBdH"><div class="rp-ph"><h3 id="rpBdH">가까운 기한 (2주)</h3><span class="muted">${vm.deadlines.length}건</span></div>${dlRows ? `<ul class="rp-list">${dlRows}</ul>` : '<p class="muted">2주 안에 확인된 기한이 없습니다.</p>'}</section>
      ${bgtRows ? `<section class="rp-panel rp-panel-wide" aria-labelledby="rpBbH"><div class="rp-ph"><h3 id="rpBbH">관심 사업 예산</h3><span class="muted">${vm.budgetRows.length}개</span></div><ul class="rp-list">${bgtRows}</ul></section>` : ''}
    </div>
  </section>
</div>`;
  }

  /** 홈 머리말의 [브리핑 출력] 단추로 여는 1클릭 스냅샷 출력 창. */
  function openHomeBriefModal() {
    const a = briefData(), mine = briefMine(a), m = a.summary?.mine || {};
    closeOverlay(); S.paletteOpen = true;
    const sum = `처리·확인 ${m.total ?? mine.length}건 (급함 ${m.urgent ?? 0} · 할 일 ${m.todo ?? 0} · 확인 ${(m.check ?? 0) + (m.confirm ?? 0)}) · 참고 ${a.summary?.ref ?? 0}건 · 잔여 연차 ${fmtDays(a.summary?.leaveRemaining)}`;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" role="dialog" aria-modal="true" aria-label="오늘 브리핑 출력" style="width:min(520px,94vw);max-height:90vh;overflow:auto;padding:22px 24px"><button class="btn icon ghost x" data-act="closeOverlay" aria-label="닫기">${ic('x')}</button><h2 class="u-mt-0">오늘 브리핑 출력</h2><p class="muted">${esc(briefCoverage('최근 조회 목록'))}</p><p class="ov-line">${esc(sum)}</p><div class="acts rp-dl-bar u-mt-12px"><button type="button" class="btn sm primary" data-act="richBrief">브리핑 요약 복사</button><button type="button" class="btn sm" data-act="dlBriefHwpx">${ic('down')}한글(HWPX)</button><button type="button" class="btn sm" data-act="dlBriefXlsx">${ic('down')}엑셀(XLSX)</button><button type="button" class="btn sm" data-act="printBrief">인쇄·PDF</button><button type="button" class="btn sm ghost" data-act="rpGoBrief">점검·브리핑 화면 열기</button></div></div></div>`;
  }
