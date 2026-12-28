// GW 비서 · 흐름·보고 > 보고서 작성 탭 (v1.258): 프리셋 4종 · 출처 토글 · 구조/원문 이중 편집 · 실시간 미리보기 · 선택적 AI 다듬기 · 고도화 HWPX/XLSX.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  function vReport() {
    const w = reportState(), range = w.range;
    const draft = !!S.weekly.trim();
    const saved = S.storageError ? '저장 실패 · 내용을 복사하세요' : draft ? '이 브라우저에 저장됨' : '작성 전';
    const yr = typeof R.kstNow === 'function' && R.kstNow(new Date()).m <= 2 ? ['lastyear', '지난해'] : ['year', '올해'];
    const btn = (act, label, disabled = false, cls = '') => `<button type="button" class="btn sm ${cls}" data-act="${act}" ${disabled ? 'disabled' : ''}>${label}</button>`;
    const templates = typeof R.REPORT_TEMPLATES === 'object' ? R.REPORT_TEMPLATES : [{id: 'personal', label: '개인 업무실적'}];
    const sources = typeof R.REPORT_SOURCES === 'object' ? R.REPORT_SOURCES : [];
    const polN = typeof reportPolicyBasket === 'function' ? reportPolicyBasket().length : 0;
    const hasAi = typeof aiReady === 'function' ? aiReady() : (typeof aiConnected === 'function' && aiConnected().length > 0 && (typeof allowed !== 'function' || allowed('aiAssistant')));
    const periodNote = typeof reportPeriodNote === 'function' ? reportPeriodNote(S.weekly, range) : '';
    const stale = /조회 기간과 다름|지난 초안/.test(periodNote);

    const tplBar = `<div class="rp-tpl-bar">${typeof segBar === 'function' ? segBar('보고서 유형', 'rpTemplate', templates.map(t => [t.id, t.label]), w.template) : ''}
      ${w.basket && w.basket.size ? `<span class="rp-bask-pill">실적·현황에서 선택한 ${w.basket.size}건 반영 중 <button type="button" class="btn sm ghost" data-act="rpBasketClear">해제</button></span>` : ''}
    </div>`;

    const srcBar = (w.template || 'personal') === 'personal' && sources.length
      ? `<div class="rp-srcs" role="group" aria-label="포함할 자료 출처"><span class="muted">자료 출처</span>${sources.map(s => {
          const on = !!(w.sources && w.sources[s.id]), extra = s.id === 'policy' && polN ? ` (${polN})` : '';
          return `<button type="button" class="chip${on ? ' on' : ''}" data-act="rpSourceToggle" data-k="${esc(s.id)}" aria-pressed="${on}">${esc(s.label + extra)}</button>`;
        }).join('')}</div>` : '';

    const manualBar = `<div class="rp-manual-add"><input id="rpManualIn" class="inp" type="text" maxlength="160" placeholder="그룹웨어에 없는 실적 추가 (예: 유관기관 실무협의회 참석)" value="${esc(w.manualDraft || '')}" aria-label="직접 추가할 실적 내용"><button type="button" class="btn sm" data-act="rpManualAdd">${ic('plus')}항목 추가</button></div>`;

    const structBody = w.built && w.built.sections && w.built.sections.length
      ? `<div class="rp-struct">${w.built.sections.map(s => {
          const incN = s.items.filter(x => x.included).length, allOn = incN === s.items.length;
          return `<div class="rp-sgrp"><div class="rp-sgh"><b>${esc(s.title)}</b><div class="rp-sgh-r"><span class="muted">${incN}/${s.items.length}건 포함</span><button type="button" class="btn sm ghost" data-act="rpSecToggle" data-k="${esc(s.id)}">${allOn ? '모두 해제' : '모두 선택'}</button></div></div>
          <ul class="rp-slist">${s.items.map(it => `<li class="rp-sit"><label><input type="checkbox" data-act="rpItemToggle" data-k="${esc(it.id)}" ${it.included ? 'checked' : ''}><span>${esc(it.text)}</span></label>${it.id.startsWith('man:') ? `<button type="button" class="btn sm ghost" data-act="rpManualDel" data-k="${esc(it.id)}" aria-label="삭제">${ic('x')}</button>` : ''}</li>`).join('')}</ul>
        </div>`;
        }).join('')}</div>`
      : '<p class="muted">먼저 [이 기간으로 초안 만들기]를 누르면 항목별 체크 편집을 쓸 수 있습니다.</p>';

    const aiBar = hasAi && draft
      ? `<div class="rp-ai-bar"><span class="muted">AI 다듬기</span>${(R.REPORT_AI_MODES || []).map(m => `<button type="button" class="btn sm" data-act="rpAiPolish" data-v="${esc(m.id)}" ${w.aiBusy ? 'disabled' : ''}>${w.aiBusy ? '정리 중…' : esc(m.label)}</button>`).join('')}<span class="muted">적용 전 변경 내용을 비교한 뒤 직접 반영합니다.</span></div>` : '';

    const aiDiffHtml = w.aiErr
      ? `<div class="box warn" role="status">${esc(w.aiErr)}</div>`
      : w.aiDiff
        ? `<div class="rp-diff box" role="region" aria-label="AI 다듬기 비교">
            <div class="rp-ph"><b>AI 다듬기 제안</b><span class="muted">+${w.aiDiff.diff.added}줄 / -${w.aiDiff.diff.removed}줄${w.aiDiff.clipped ? ' · 앞 6,000자까지만 다듬었습니다' : ''}${w.aiDiff.unknown.length ? ` · 원문에 없는 숫자 확인 필요(${esc(w.aiDiff.unknown.join(', '))})` : ''}</span>
              <div class="acts"><button type="button" class="btn sm primary" data-act="rpAiApply">이 내용 적용</button><button type="button" class="btn sm" data-act="rpAiCancel">취소</button></div>
            </div>
            <div class="rp-diff-body">${w.aiDiff.diff.rows.slice(0, 80).map(r => `<div class="rp-df-${r.type}">${r.type === 'add' ? '+ ' : r.type === 'del' ? '- ' : '  '}${esc(r.text)}</div>`).join('')}</div>
          </div>` : '';

    const presets = [['week', '이번 주'], ['last', '지난주'], ['recent', '최근 7일'], ['month', '이번 달'], ['lastmonth', '지난달'], ['quarter', '이번 분기'], yr];
    const presetBar = typeof segBar === 'function' ? segBar('조회 기간', 'wkPreset', presets, w.preset) : `<div class="acts">${presets.map(([v, t]) => `<button type="button" class="btn sm" data-act="wkPreset" data-v="${v}" aria-pressed="${w.preset === v}">${t}</button>`).join('')}</div>`;
    return `${pgh('흐름·보고')}
<div class="rp-work">
  <section class="rp-sec" aria-labelledby="rpWeeklyTitle">
    <div class="rp-h"><h2 id="rpWeeklyTitle">보고서 작성</h2><p>그룹웨어 상신·접수·부서문서·할 일·예산 자료 기준입니다. 그룹웨어에는 제출되지 않습니다.</p></div>
    ${tplBar}
    <div class="rp-range">
      <div class="rp-row"><h3>조회 기간</h3>${presetBar}</div>
      <div class="rp-dates">${[['wkFrom', range.from, '시작일', {maxOf: 'wkTo'}], ['wkTo', range.to, '종료일', {minOf: 'wkFrom'}]].map(([id, d, label, opt]) => `<div class="rp-date"><span class="muted">${label}</span>${typeof dateField === 'function' ? dateField(id, d, label, opt) : `<input type="date" id="${id}" value="${esc(d)}" aria-label="${label}">`}</div>`).join('')}<button type="button" class="btn primary" data-act="mkWeekly" ${w.busy ? 'disabled' : ''}>${w.busy ? '조회 중…' : '이 기간으로 초안 만들기'}</button></div>
      ${srcBar}
      <p id="wkStatus" class="muted" role="status">${esc(w.note)}</p>
    </div>
    ${manualBar}
    <div class="rp-split">
      <div class="rp-editor">
        <div class="rp-row">
          <div class="rp-ed-tabs"><h3><label for="weekly">초안 편집</label></h3>
            ${typeof segBar === 'function' ? segBar('편집 방식', 'rpEdMode', [['text', '원문 편집'], ['struct', '항목 체크']], w.editorMode === 'struct' ? 'struct' : 'text') : ''}
          </div>
          <span class="rp-save" id="wkSaved" role="status" data-error="${!!S.storageError}">${saved}</span>
        </div>
        <p id="wkPeriod" class="rp-period${stale ? ' stale' : ''}" role="status">${esc(periodNote)}</p>
        ${w.editorMode === 'struct'
          ? structBody
          : `<textarea id="weekly" aria-label="업무 실적 초안 편집" aria-describedby="wkPeriod" rows="16" spellcheck="false" placeholder="기간과 유형을 골라 초안을 만들거나 직접 작성하세요.">${esc(S.weekly)}</textarea>`}
        ${aiBar}${aiDiffHtml}
        <div class="acts rp-dl-bar">
          ${btn('richWeekly', '초안 복사', !draft, 'primary')}
          ${btn('dlWeeklyHwpx', `${ic('down')}한글(HWPX)`, !draft)}
          ${btn('dlWeeklyXlsx', `${ic('down')}엑셀(XLSX)`, !draft)}
          ${btn('dlWeeklyHtml', `${ic('down')}HTML 저장`, !draft)}
          ${btn('dlWeekly', 'TXT 저장', !draft)}
          ${btn('printWeekly', '인쇄·PDF', !draft)}
          ${store.get('weeklyRecovery', null)?.text?.trim() ? btn('recoverWeekly', '이전 초안 복구') : ''}
        </div>
      </div>
      <aside class="rp-prev-pane" aria-label="보고서 미리보기">
        <div class="rp-row"><h3>미리보기 (개조식)</h3><span class="muted" id="rpLen">${draft ? `${S.weekly.trim().length.toLocaleString('ko-KR')}자 · 한글·인쇄 모양` : '한글·인쇄 모양'}</span></div>
        <div id="rpPreview" class="rp-prev-box">${draft ? weeklyHtml(S.weekly) : '<p class="muted">초안을 만들거나 입력하면 여기에 보고서 서식으로 보입니다.</p>'}</div>
      </aside>
    </div>
  </section>
</div>`;
  }
