  // Evidence and unsubmitted edits stay in the dialog, not in storage or external AI.
  function reviewResultDraft(plan, evidence, template) {
    const labels = ['실제 추진 일시', '실제 장소', '실제 참여 인원', '실제 집행 금액', '주요 성과·특이사항'];
    const ov = $('#overlay'), sources = evidence.sources || [], sug = evidence.suggestions || [];
    const extraSources = sources.filter(x => x.kind !== '선택한 계획서');
    S.paletteOpen = true;
    ov.innerHTML = `<div class="modal" data-act="closeOverlay"><section class="dlg rpt-review" data-stop="1" role="dialog" aria-label="결과보고 검토">`
      + `<div class="rpt-head"><div class="rpt-head-main"><span class="rpt-eyebrow">결과보고 작성</span><h2>근거 확인 및 초안 검토</h2><p class="rpt-sub">${esc(plan.title)} · ${esc(plan.docNo || '문서번호 미확인')}</p></div><button type="button" class="btn icon ghost rpt-x" id="rptCloseX" aria-label="닫기">×</button></div>`
      + `<div class="rpt-grid">`
      + `<div class="rpt-col rpt-evidence">`
      + `<div class="rpt-sec"><div class="rpt-sec-head"><h3>1. 실제 실적</h3><span class="rpt-chip-note">계획서 값으로 먼저 채웠습니다</span></div>`
      + `<div class="rpt-facts">${labels.map((l, i) => `<div class="rpt-fact-item"><label class="rpt-lbl"><span>${l}</span><input class="inp rpt-inp" maxlength="600" data-fact="${i}" placeholder="미확인"></label>${sug.filter(x => x.index === i && sources[x.sourceIndex]).map(x => `<button type="button" class="rpt-sug-chip" data-suggestion="${sug.indexOf(x)}">[${x.sourceIndex + 1}] ${esc(x.value)} 반영</button>`).join('')}</div>`).join('')}</div></div>`
      + `<div class="rpt-sec"><div class="rpt-sec-head"><h3>2. 확인한 자료</h3><span class="rpt-chip-note">${extraSources.length ? `연결 자료 ${extraSources.length}건` : '계획서 기준'}</span></div>`
      + `<p class="rpt-scope">${esc(evidence.scope)}</p>`
      + `<details class="rpt-det" open><summary>기준 계획서 · ${esc(plan.docNo || '번호 없음')}</summary><p>${esc(String(plan.body || '조회된 본문 없음').slice(0, 700))}</p></details>`
      + sources.map((x, i) => x.kind === '선택한 계획서' ? '' : `<details class="rpt-det"><summary>[${i + 1}] ${esc(x.title)}</summary><p class="rpt-det-meta">${esc([x.kind, x.docNo, x.match].filter(Boolean).join(' · '))}</p><p>${esc(x.excerpt || '확인 가능한 발췌 없음')}</p></details>`).join('')
      + (extraSources.length === 0 ? '<p class="rpt-empty-note">연결된 추가 실적 자료를 찾지 못했습니다.</p>' : '')
      + `</div></div>`
      + `<div class="rpt-col rpt-preview">`
      + `<div class="rpt-sec-head"><h3>3. 기안 초안</h3><button class="btn sm ghost" type="button" id="rptRebuild">실적으로 본문 재생성</button></div>`
      + `<label class="rpt-lbl"><span>기안 제목</span><input class="inp rpt-inp rpt-title-inp" id="rptTitle" maxlength="250" value="${esc(R.planToResultTitle(plan.title))}"></label>`
      + `<label class="rpt-lbl rpt-body-lbl"><span>기안 본문</span><textarea class="inp rpt-body-inp" id="rptBody" maxlength="14000"></textarea></label>`
      + `<label class="rpt-meta-chk"><input type="checkbox" id="rptMeta"><span>지난 문서의 분류(공개·보안 등)도 확인 후 적용 · 기록물철은 계획서와 같게 이어받음</span></label>`
      + `</div></div>`
      + `<div class="rpt-foot"><div class="rpt-foot-msg"><p id="rptStatus" role="status"></p><small>다 채우면 임시저장까지 합니다(상신 안 함) · Ctrl+Enter로 반영</small></div><div class="acts"><button class="btn" type="button" id="rptCancel">취소</button><button class="btn primary" id="rptApply">기안 화면에 반영</button></div></div>`
      + `</section></div>`;
    const dlg = ov.querySelector('.rpt-review'), inputs = [...dlg.querySelectorAll('[data-fact]')], body = dlg.querySelector('#rptBody'), title = dlg.querySelector('#rptTitle'), status = dlg.querySelector('#rptStatus');
    let manual = false, changed = false;
    const pf = typeof R === 'object' && typeof R.planFacts === 'function' ? R.planFacts(plan.body) : [];
    inputs.forEach((x, i) => { if (!x.value && pf[i]) { x.value = pf[i]; x.dataset.fromPlan = '1'; x.classList.add('from-plan'); x.title = '계획서 값입니다. 실제와 다르면 고치세요.'; } });
    const model = () => resultReviewedBody(plan, inputs.map(x => x.value.trim()), template);
    const show = () => {
      if (!manual) body.value = model().text;
      const fromPlan = inputs.filter(x => x.dataset.fromPlan === '1').length;
      status.textContent = (manual ? '직접 편집 중 · ' : '') + (changed ? '실적 변경을 본문에 다시 반영하세요.' : ((fromPlan ? '계획서 값 그대로인 칸 '+fromPlan+'개 · ' : '') + '미입력 ' + inputs.filter(x => !x.value.trim()).length + '개 · 원문 대조 필요'));
    };
    const update = e => { if (e && e.target && e.target.dataset) { delete e.target.dataset.fromPlan; e.target.classList.remove('from-plan'); e.target.title = ''; } if (manual) changed = true; show(); };
    inputs.forEach(x => x.addEventListener('input', update));
    for (const btn of dlg.querySelectorAll('[data-suggestion]')) btn.onclick = () => { const x = sug[Number(btn.dataset.suggestion)]; inputs[x.index].value = x.value; update({target: inputs[x.index]}); };
    body.oninput = () => { manual = true; show(); };
    dlg.querySelector('#rptRebuild').onclick = () => { if (manual && !confirm('직접 편집한 본문을 입력한 실적으로 다시 만들까요?')) return; manual = changed = false; show(); };
    show(); title.focus();
    return new Promise(resolve => {
      let done = false;
      const meta = dlg.querySelector('#rptMeta');
      const state = () => JSON.stringify([title.value, body.value, meta.checked, ...inputs.map(x => x.value)]);
      const initial = state();
      const cleanup = () => { window.removeEventListener('keydown', onKey, true); ov.removeEventListener('click', onOutside, true); };
      const finish = v => { if (done) return; done = true; cleanup(); observer.disconnect(); if (dlg.isConnected) closeOverlay(); resolve(v); };
      const requestClose = () => { if (state() !== initial && !confirm('작성 중인 검토 내용이 사라집니다. 닫을까요?')) return; finish(null); };
      const submit = () => {
        if (changed) { status.textContent = '본문을 재생성한 뒤 다시 검토하세요.'; return; }
        if (!title.value.trim() || !body.value.trim()) { status.textContent = '제목과 본문을 입력하세요.'; return; }
        const text = body.value.trim(), lines = text.split(/\r?\n/);
        finish({title: title.value.trim(), body: {...model(), text, lines, hang: lines.map(() => false)}, useMeta: dlg.querySelector('#rptMeta').checked});
      };
      const onKey = e => {
        if (!dlg.isConnected || e.isComposing || e.keyCode === 229) return;
        const target = e.composedPath?.()[0], top = target?.closest?.('[role="dialog"], dialog[open]');
        if (e.altKey && e.code === 'KeyG') { e.preventDefault(); e.stopPropagation(); status.textContent = '검토를 마치거나 취소한 뒤 다른 화면을 여세요.'; return; }
        if (typeof dpIsOpen === 'function' && dpIsOpen() || top && top !== dlg) return;
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); e.stopPropagation(); status.textContent = '검토를 마치거나 취소한 뒤 다른 화면을 여세요.'; return; }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); return; }
        if (e.key !== 'Escape') return;
        e.preventDefault(); e.stopPropagation(); requestClose();
      };
      const onOutside = e => { if (!dlg.isConnected || e.target !== dlg.parentElement) return; e.preventDefault(); e.stopPropagation(); requestClose(); };
      window.addEventListener('keydown', onKey, true); ov.addEventListener('click', onOutside, true);
      dlg.querySelector('#rptCancel').onclick = requestClose;
      const closeX = dlg.querySelector('#rptCloseX'); if (closeX) closeX.onclick = requestClose;
      const observer = new MutationObserver(() => { if (!dlg.isConnected) finish(null); });
      observer.observe(ov, {childList: true});
      dlg.querySelector('#rptApply').onclick = submit;
    });
  }
