// GW 비서 · 흐름·보고 > 점검·브리핑 탭 (v1.258) + 홈 브리핑 출력 창.
// 구버전 iframe(renderHtml) 대신 GW 비서 네이티브 컴포넌트와 결과보고 미상신·지출 점검 원클릭 연결을 제공한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  function reportMissingPlansBlock() {
    if (typeof getPendingPlansList !== 'function') return '';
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
    const note = !learned ? '아직 본문을 읽은 결재문서가 없어 결과보고 누락 여부를 확인하지 못했습니다. [할 일로 만들기]에서 계획서를 불러와 점검할 수 있습니다.' : `최근 1년 내 읽은 문서 기준 · 결과보고 미확인 ${rows.length}건(일정 종료 ${ended.length}건). 동료가 상신한 결과보고는 알 수 없습니다.`;
    return `<section class="rp-panel rp-panel-wide" aria-labelledby="rpMissH">
      <div class="rp-ph"><h2 id="rpMissH">결과보고 누락 점검</h2>
        <div class="acts"><button type="button" class="btn sm primary" data-act="quickDraft" data-t="result">결과보고 기안 준비</button><button type="button" class="btn sm" data-act="tdReportOpen">할 일로 만들기</button></div>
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
