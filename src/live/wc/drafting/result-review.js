  // Evidence and unsubmitted edits stay in the dialog, not in storage. External AI is used only when the user presses
  // 'AI 팀으로 문장 쓰기' and then confirms the inline consent (v1.80.0): plan title + the 5 typed fact fields, masked.
  function reviewResultDraft(plan, evidence, template) {
    const labels = ['실제 추진 일시', '실제 장소', '실제 참여 인원', '실제 집행 금액', '주요 성과·특이사항'];
    // evidence.later: 창을 먼저 열고 나중에 채울 것. plan = 계획서 본문 읽기({plan, template}), evidence = 실적 자료 찾기.
    const ov = $('#overlay'), later = evidence.later || {}, won = n => Number(n).toLocaleString('ko-KR') + '원';
    let reading = !!later.plan, finding = !!later.evidence, planReady = null, sources = evidence.sources || [], sug = evidence.suggestions || [], pf = [], spent = null, spentText = '';
    const takeFacts = () => {
      pf = typeof R === 'object' && typeof R.planFacts === 'function' ? R.planFacts(plan.body).map(v => (typeof R.planEstimateBlank === 'function' ? R.planEstimateBlank(v) : v)) : [];
      spent = evidence.spent && evidence.spent.n > 0 ? evidence.spent : null; spentText = spent ? R.moneyKo(spent.sum) + (((pf[3] || '').match(/\s*\[[^\]]{1,12}\]\s*$/) || [''])[0].trimEnd()) : '';
    };
    takeFacts();
    const budHtml = () => (spentText ? `<div class="rpt-bud"><button type="button" class="rpt-sug-chip" data-bud="spent">결재된 지출결의서 ${spent.n}건 합계 ${won(spent.sum)}으로 적기</button></div>` : '')
      + (spent ? `<details class="rpt-det"><summary>합계에 넣은 지출결의서 ${spent.n}건${spent.wait ? ` · 결재 중 제외 ${spent.wait}건` : ''}</summary>${spent.items.map(x => `<p>${esc(x.title)} <span class="rpt-det-meta">${esc([x.docNo, won(x.amount)].filter(Boolean).join(' · '))}</span></p>`).join('')}</details>` : '');
    // 계획의 확정된 인원·예산도 실적과 달라지는 일이 많다(올린 문서: 예산 8쌍 중 6쌍, 인원 11쌍 중 9쌍). 그래서 처음에는 비우고 계획서 값은 단추로 적는다. 설정에서 계획서 값으로 채우게 바꿀 수 있다.
    const fillPlan = !!(S.settings && S.settings.resultPlanValues === 'plan'), holdBack = (i, v) => !fillPlan && (i === 2 || i === 3) && !!v && !v.includes('○') && !/^(?:비예산|(?:해당\s*)?없음)/.test(v);
    const planBtn = i => (holdBack(i, pf[i]) ? `<div class="rpt-bud"><button type="button" class="rpt-sug-chip" data-bud="plan${i}">계획서 값 쓰기: ${esc(pf[i].slice(0, 60))}${pf[i].length > 60 ? '…' : ''}</button></div>` : '');
    const chipsHtml = i => sug.filter(x => x.index === i && sources[x.sourceIndex]).map(x => `<button type="button" class="rpt-sug-chip" data-suggestion="${sug.indexOf(x)}">[${x.sourceIndex + 1}] ${esc(x.value)} 반영</button>`).join('') + planBtn(i) + (i === 3 ? budHtml() : '');
    const fromNote = () => (reading ? '계획서를 조회 중입니다' : !String(plan.body || '').trim() ? '계획서 본문을 조회하지 못했습니다. 실제 값을 입력해 주세요' : [2, 3].some(i => holdBack(i, pf[i])) ? '인원·예산은 실제 값을 입력해 주세요' : '계획서 값으로 먼저 채웠습니다');
    const evidHtml = () => {
      const extra = sources.filter(x => x.kind !== '선택한 계획서');
      return `<div class="rpt-sec-head"><h3>3. 확인한 자료</h3><span class="rpt-chip-note">${finding ? '<span class="spin"></span> 찾는 중' : extra.length ? `연결 자료 ${extra.length}건` : '계획서 기준'}</span></div>`
        + `<p class="rpt-scope">${esc(finding ? '결재문서·메일·지출결의서에서 실적 자료를 찾고 있습니다. 기다리지 않고 바로 적어도 됩니다.' : evidence.scope)}</p>`
        + `<details class="rpt-det" open><summary>기준 계획서 · ${esc(plan.docNo || '번호 없음')}</summary><p>${esc(reading ? '연결한 계획서 본문을 조회 중입니다…' : String(plan.body || '조회된 본문 없음').slice(0, 700))}</p></details>`
        + sources.map((x, i) => x.kind === '선택한 계획서' ? '' : `<details class="rpt-det"><summary>[${i + 1}] ${esc(x.title)}</summary><p class="rpt-det-meta">${esc([x.kind, x.docNo, x.match].filter(Boolean).join(' · '))}</p><p>${esc(x.excerpt || '확인 가능한 발췌 없음')}</p></details>`).join('')
        + (!finding && extra.length === 0 ? '<p class="rpt-empty-note">계획서 밖의 실적 자료는 더 없었습니다. 실제 값을 직접 입력해 주세요.</p>' : '');
    };
    S.paletteOpen = true;
    ov.innerHTML = `<div class="modal" data-act="closeOverlay"><section class="dlg rpt-review" data-stop="1" role="dialog" aria-label="결과보고 검토">`
      + `<div class="rpt-head"><div class="rpt-head-main"><span class="rpt-eyebrow">결과보고 작성</span><h2>근거 확인 및 초안 검토</h2><p class="rpt-sub">${esc(plan.title)} · ${esc(plan.docNo || '문서번호 미확인')}</p></div><button type="button" class="btn icon ghost rpt-x" id="rptCloseX" aria-label="닫기">×</button></div>`
      + `<div class="rpt-grid">`
      + `<div class="rpt-col rpt-evidence">`
      + `<div class="rpt-sec" id="rptFileBox"><div class="rpt-sec-head"><h3>1. 완성한 결과보고서</h3><span class="rpt-chip-note">기안보다 보고서를 먼저</span></div><p class="rpt-scope">붙임으로 올릴 결과보고서(HWPX)를 넣으면 개요에 적힌 인원과 예산으로 기안을 채우고, 계획과 달라진 값은 골라 넣을 수 있습니다. 넣은 파일은 기안의 붙임으로도 올립니다. 여러 파일을 한꺼번에 끌어다 놓아도 됩니다.</p><div class="rpt-files"><input type="file" id="rptFile" class="vh" accept=".hwpx"><label class="btn sm" for="rptFile">보고서 파일 고르기</label><input type="file" id="rptMore" class="vh" multiple><label class="btn sm" for="rptMore">다른 붙임 추가(PDF 등)</label></div><div id="rptFileNote" role="status"></div><div id="rptAttachBox"></div></div>`
      + `<div class="rpt-sec"><div class="rpt-sec-head"><h3>2. 실제 실적</h3><span class="rpt-chip-note" id="rptFrom">${fromNote()}</span></div>`
      + `<div class="rpt-facts">${labels.map((l, i) => `<div class="rpt-fact-item"><label class="rpt-lbl"><span>${l}</span><input class="inp rpt-inp" maxlength="600" data-fact="${i}" placeholder="${holdBack(i, pf[i]) ? '계획: ' + esc(pf[i]) : '미확인'}"></label>${chipsHtml(i)}</div>`).join('')}</div></div>`
      + (typeof teamDraftResult === 'function' && typeof aiReady === 'function' && aiReady() ? `<div class="rpt-ai" id="rptAi"><button type="button" class="btn sm" id="rptAiGo">AI 팀으로 '주요 성과' 문장 쓰기</button><span class="muted">정리 담당이 위 실적으로 문장을 쓰고 검토 담당이 실적과 대조합니다.</span></div>` : '')
      + `<div class="rpt-sec" id="rptEvid">${evidHtml()}</div></div>`
      + `<div class="rpt-col rpt-preview">`
      + `<div class="rpt-sec-head"><h3>4. 기안 초안</h3><button class="btn sm ghost" type="button" id="rptRebuild">실적으로 본문 재생성</button></div>`
      + `<label class="rpt-lbl"><span>기안 제목</span><input class="inp rpt-inp rpt-title-inp" id="rptTitle" maxlength="250" value="${esc(R.planToResultTitle(plan.title))}"></label>`
      + `<label class="rpt-lbl rpt-body-lbl"><span>기안 본문</span><textarea class="inp rpt-body-inp" id="rptBody" maxlength="14000"></textarea></label>`
      + `<label class="rpt-meta-chk"><input type="checkbox" id="rptMeta"><span>지난 문서의 분류(공개·보안 등)도 확인 후 적용 · 기록물철은 계획서와 같게 이어받음</span></label>`
      + `</div></div>`
      + `<div class="rpt-foot"><div class="rpt-foot-msg"><p id="rptStatus" role="status"></p><small>다 채우면 임시저장까지 합니다(상신 안 함) · Ctrl+Enter로 반영</small></div><div class="acts"><button class="btn" type="button" id="rptCancel">취소</button><button class="btn primary" id="rptApply">기안 화면에 반영</button></div></div>`
      + `</section></div>`;
    const dlg = ov.querySelector('.rpt-review'), inputs = [...dlg.querySelectorAll('[data-fact]')], body = dlg.querySelector('#rptBody'), title = dlg.querySelector('#rptTitle'), status = dlg.querySelector('#rptStatus');
    if (plan.docNo && dlg.ownerDocument?.documentElement.getAttribute('data-bwyfgw-kpi-review') === '1') {
      const reference = document.createElement('button');
      reference.type = 'button';
      reference.className = 'btn sm';
      reference.textContent = 'KPI 측정 항목 보기';
      reference.addEventListener('click', () => window.postMessage({
        bwyfgw: 'kpi-review-open', id: 'kpi-draft-context', planNumber: plan.docNo,
      }, location.origin));
      dlg.querySelector('.rpt-head-main').append(reference);
    }
    let manual = false, changed = false;
    const fillFromPlan = () => inputs.forEach((x, i) => { if (!x.value && !x.dataset.typed && pf[i] && !holdBack(i, pf[i])) { x.value = pf[i]; x.dataset.fromPlan = '1'; x.classList.add('from-plan'); x.title = '계획서 값입니다. 실제와 다르면 수정하세요.'; } });
    fillFromPlan();
    body.readOnly = reading; // 읽기 전 본문을 고치면 늦게 온 값과 어긋나므로, 다 읽을 때까지 본문은 잠근다
    let planNow = plan;
    // 붙임으로 올릴 파일들 {file, on, report}. 본문의 붙임 줄은 켜 둔 파일에 맞춘다.
    let attach = []; const attached = () => attach.filter(x => x.on);
    const laid = m => { if (typeof draftLay !== 'function') return m; const text = draftLay(m.text); return {...m, text, lines: text.split('\n')}; }; // 지난 문서처럼 줄을 나눈다
    const model = () => {
      const m = resultReviewedBody(planNow, inputs.map(x => x.value.trim()), template), at = m.lines ? m.lines.findIndex(l => /^붙임\s/.test(l)) : -1; if (at < 0 || !attached().length) return laid(m);
      const lines = [...m.lines.slice(0, at), ...R.reportAttachLines(attached().map(x => ({name: x.file.name, report: x.report})))]; return laid({...m, lines, text: lines.join('\n')});
    };
    const show = () => {
      if (!manual) body.value = model().text;
      const fromPlan = inputs.filter(x => x.dataset.fromPlan === '1').length;
      status.textContent = (reading ? '계획서를 조회 중 · ' : '') + (manual ? '직접 편집 중 · ' : '') + (manual && attached().length > 1 ? '붙임 줄은 직접 맞추세요 · ' : '') + (changed ? '실적 변경을 본문에 다시 반영하세요.' : ((fromPlan ? '계획서 값 그대로인 칸 '+fromPlan+'개 · ' : '') + '미입력 ' + inputs.filter(x => !x.value.trim()).length + '개 · 원문 대조 필요'));
      const blanks = typeof R.draftBlankCount === 'function' ? R.draftBlankCount(body.value) : 0; if (blanks) status.textContent += ` · ○ ${blanks}곳을 실제 값으로 수정하세요`;
    };
    // 단추([반영], AI 초안)로 채운 값도 적던 내용으로 본다: 뒤로 가기가 묻지 않고 닫지 않게(core/events.js overlayDiscardAsk)
    const markTyped = () => { if (dlg.parentElement?.dataset) dlg.parentElement.dataset.touched = '1'; };
    const update = e => { markTyped(); if (e && e.target && e.target.dataset) { e.target.dataset.typed = '1'; delete e.target.dataset.fromPlan; e.target.classList.remove('from-plan'); e.target.title = ''; } if (manual) changed = true; show(); };
    inputs.forEach(x => x.addEventListener('input', update));
    const bindChips = () => {
      for (const btn of dlg.querySelectorAll('[data-suggestion]')) btn.onclick = () => { const x = sug[Number(btn.dataset.suggestion)]; inputs[x.index].value = x.value; update({target: inputs[x.index]}); };
      for (const b of dlg.querySelectorAll('[data-bud]')) b.onclick = () => { const k = /^plan(\d)$/.exec(b.dataset.bud || ''), i = k ? Number(k[1]) : 3; inputs[i].value = k ? pf[i] : spentText; update({target: inputs[i]}); if (k) { inputs[i].dataset.fromPlan = '1'; inputs[i].classList.add('from-plan'); inputs[i].title = '계획서 값입니다. 실제와 다르면 수정하세요.'; show(); } };
    };
    bindChips();
    // 늦게 온 계획서 본문·실적 자료는 적던 칸을 건드리지 않고 빈 칸·단추·자료 목록만 다시 채운다.
    const redraw = () => {
      takeFacts();
      inputs.forEach((x, i) => {
        x.placeholder = holdBack(i, pf[i]) ? '계획: ' + pf[i] : '미확인';
        const item = x.closest('.rpt-fact-item'); item.querySelectorAll(':scope > .rpt-sug-chip, :scope > .rpt-bud, :scope > details').forEach(n => n.remove()); item.insertAdjacentHTML('beforeend', chipsHtml(i));
      });
      bindChips();
      dlg.querySelector('#rptFrom').textContent = fromNote(); dlg.querySelector('#rptEvid').innerHTML = evidHtml();
    };
    // 완성한 결과보고서: 개요의 값으로 칸과 본문을 다시 채운다. 보고서와 다르게 둔 칸(장소·주요내용 등)에는 보고서 값을 단추로 보여 준다.
    const fileIn = dlg.querySelector('#rptFile'), fileBox = dlg.querySelector('#rptFileBox'), fileNote = dlg.querySelector('#rptFileNote');
    // 붙임으로 올릴 파일. 읽지 못했거나 다른 사업의 보고서로 보여 멈춘 파일은 붙이지 않는다.
    const attachBox = dlg.querySelector('#rptAttachBox'), moreIn = dlg.querySelector('#rptMore');
    const drawAttach = (say = '') => {
      if (!attachBox) return;
      attachBox.innerHTML = (attach.length ? `<p class="rpt-scope">기안에 붙임으로 올릴 파일 ${attached().length}개</p>` : '') + attach.map((x, i) => `<label class="rpt-meta-chk"><input type="checkbox" data-att="${i}"${x.on ? ' checked' : ''}><span>${esc(x.file.name)} (${draftFileSize(x.file.size)})${x.report ? ' · 확인한 보고서' : ''}</span></label>`).join('') + (say ? `<p class="rpt-ai-err">${esc(say)}</p>` : '');
      for (const c of attachBox.querySelectorAll('[data-att]')) c.onchange = () => { attach[Number(c.dataset.att)].on = c.checked; markTyped(); drawAttach(); show(); attachBox.querySelector(`[data-att="${c.dataset.att}"]`)?.focus(); };
    };
    const sameFile = (x, y) => x.name.normalize('NFC') === y.name.normalize('NFC');
    const setAttach = file => { attach = attach.filter(x => !x.report && !(file && sameFile(x.file, file))); if (file) attach.unshift({file, on: true, report: true}); drawAttach(); };
    // 보고서가 아닌 붙임. 같은 이름은 새 파일로 바꾸고, 빈 파일(폴더 포함)은 넣지 않는다.
    const addMore = files => {
      const bad = [];
      for (const file of files) { if (!file.size) { bad.push(file.name); continue; } const i = attach.findIndex(x => sameFile(x.file, file)); if (i >= 0) attach[i] = {...attach[i], file, on: true}; else attach.push({file, on: true, report: false}); }
      drawAttach(bad.length ? `빈 파일이거나 폴더라서 넣지 않았습니다: ${bad.join(', ')}` : ''); markTyped(); show();
    };
    const useReport = async (file, force = false) => {
      if (!file || !fileNote) return;
      if (!force && manual && !confirm('직접 편집한 본문을 보고서 값으로 다시 만들까요?')) return;
      setAttach(null); fileNote.innerHTML = '<p class="muted"><span class="spin"></span> 보고서를 확인 중…</p>';
      if (reading) await planReady;
      let lines, ov2; try { lines = await reportFileLines(file); ov2 = R.reportOverview(lines); } catch (e) { if (dlg.isConnected) fileNote.innerHTML = `<p class="rpt-ai-err">${esc(e.message || '보고서를 확인하지 못했습니다.')} 지금 값은 그대로 두었습니다.</p>`; return; }
      if (!dlg.isConnected) return;
      if (ov2.items.length < 3) { setAttach(file); fileNote.innerHTML = '<p class="rpt-ai-err">보고서에서 ‘사업 개요’의 항목을 찾지 못했습니다. 지금 값은 그대로 두었으니 직접 입력해 주세요.</p>'; return; }
      // 다른 사업의 보고서로 채우면 사실과 다른 기안이 되므로, 채우기 전에 묻는다.
      const alien = !R.reportMatchesPlan(plan.title, lines);
      if (alien && !force) {
        fileNote.innerHTML = `<p class="rpt-ai-err">이 계획서와 다른 사업의 보고서로 보여 채우지 않았습니다(${esc(file.name)}). 지금 값은 그대로입니다.</p><button type="button" class="btn sm" data-alien="1">그래도 이 보고서로 채우기</button>`;
        const go = fileNote.querySelector('[data-alien]'); if (go) go.onclick = () => useReport(file, true); return;
      }
      setAttach(file); planNow = {...plan, body: R.applyReport(plan.body, ov2.items)};
      const next = R.planFacts(planNow.body), warn = [];
      const given = inputs.map((x, i) => (ov2.items.find(o => R.planFactIndex(o.label) === i) || {}).value || '');
      inputs.forEach((x, i) => { const keep = !given[i] && holdBack(i, next[i]); x.value = next[i] && !keep ? R.planEstimateBlank(next[i]) : ''; const same = !keep && next[i] && next[i] === (R.planFacts(plan.body)[i] || ''); if (same) x.dataset.fromPlan = '1'; else delete x.dataset.fromPlan; x.classList[same ? 'add' : 'remove']('from-plan'); x.title = same ? '계획서와 같은 값입니다.' : '보고서에서 확인한 값입니다.'; });
      const amt = R.wonIn(given[3]);
      if (amt !== null && ov2.totals.length && !ov2.totals.includes(amt)) warn.push(`개요의 예산 ${won(amt)}이 보고서 표의 합계(${ov2.totals.slice(0, 3).map(won).join(', ')})와 다릅니다.`);
      if (amt !== null && spent && amt !== spent.sum) warn.push(`개요의 예산 ${won(amt)}이 결재된 지출결의서 합계 ${won(spent.sum)}과 다릅니다.${spent.wait ? ` 결재 중 ${spent.wait}건이 있습니다.` : ''}`);
      if (alien) warn.unshift('이 계획서와 다른 사업의 보고서일 수 있습니다. 파일을 확인하세요.');
      const other = inputs.map((x, i) => [i, given[i]]).filter(([i, v]) => v && v.replace(/\s/g, '') !== inputs[i].value.replace(/\s/g, '') && !(i === 2 && v.replace(/\s*\(?※.*$/, '') === inputs[i].value));
      fileNote.innerHTML = `<p class="rpt-ai-ok">${esc(file.name)}의 개요에서 ${ov2.items.length}개 항목을 확인해 채웠습니다.${amt !== null && !warn.length && (ov2.totals.length || spent) ? ' 예산은 합계와 맞습니다.' : ''}</p>`
        + (warn.length ? `<ul class="rpt-ai-notes">${warn.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '') + other.map(([i, v]) => `<button type="button" class="rpt-sug-chip" data-rep="${i}">보고서의 ${labels[i].replace(/^실제\s*/, '')} 쓰기: ${esc(v.slice(0, 60))}${v.length > 60 ? '…' : ''}</button>`).join('');
      for (const b of fileNote.querySelectorAll('[data-rep]')) b.onclick = () => { const i = Number(b.dataset.rep); inputs[i].value = given[i]; update({target: inputs[i]}); b.remove(); };
      const from = dlg.querySelector('#rptFrom'); if (from) from.textContent = given[2] && given[3] ? '보고서의 인원·예산을 넣었습니다' : `보고서에서 ${[!given[2] && '인원', !given[3] && '예산'].filter(Boolean).join('·')}을 찾지 못했습니다`;
      manual = changed = false; markTyped(); show();
    };
    // 한꺼번에 놓은 파일: 아직 확인한 보고서가 없으면 이름에 '결과보고'가 든 HWPX(없으면 첫 HWPX)를 보고서로 읽고, 나머지는 붙임으로만 둔다.
    const takeFiles = l => {
      const hw = l.filter(x => /\.hwpx$/i.test(x.name)), main = attach.some(x => x.report) ? null : hw.find(x => /결과\s*보고/.test(x.name)) || hw[0] || (l.length === 1 && /\.hwp$/i.test(l[0].name) ? l[0] : null);
      const rest = l.filter(x => x !== main); if (rest.length) addMore(rest); if (main) return useReport(main);
    };
    if (fileIn) fileIn.onchange = () => { const x = fileIn.files && fileIn.files[0]; fileIn.value = ''; useReport(x); };
    if (fileBox) { fileBox.ondragover = e => { e.preventDefault(); }; fileBox.ondrop = e => { e.preventDefault(); takeFiles([...((e.dataTransfer && e.dataTransfer.files) || [])]); }; }
    if (moreIn) moreIn.onchange = () => { const l = [...(moreIn.files || [])]; moreIn.value = ''; addMore(l); };
    body.oninput = () => { manual = true; show(); };
    // v1.80.0 AI 팀 문장 초안: 창 안에서 동의를 받고, 결과는 '주요 성과·특이사항' 칸에 제안으로만 넣는다.
    const aiBox = dlg.querySelector('#rptAi');
    if (aiBox) {
      const factsNow = () => labels.map((l, i) => [l, inputs[i].value.trim()]);
      let consent = null;
      const ask = () => {
        consent = {allow: typeof aiConsentIds === 'function' ? aiConsentIds() : null, owner: S.userKey};
        aiBox.innerHTML = `<div class="rpt-ai-ask"><p>${esc(typeof teamDraftConsentText === 'function' ? teamDraftConsentText('계획서 제목과 위에 입력한 실적 5칸(검토 담당에게는 정리 담당의 초안도 함께)', consent.allow) : '계획서 제목과 입력한 실적을 외부 AI로 보냅니다.')}</p><div class="acts"><button type="button" class="btn sm primary" id="rptAiSend">보내고 쓰기</button><button type="button" class="btn sm ghost" id="rptAiNo">취소</button></div></div>`;
        aiBox.querySelector('#rptAiNo').onclick = reset;
        aiBox.querySelector('#rptAiSend').onclick = run;
      };
      const reset = () => { aiBox.innerHTML = `<button type="button" class="btn sm" id="rptAiGo">AI 팀으로 '주요 성과' 문장 쓰기</button><span class="muted">정리 담당이 위 실적으로 문장을 쓰고 검토 담당이 실적과 대조합니다.</span>`; aiBox.querySelector('#rptAiGo').onclick = ask; };
      const run = async () => {
        aiBox.innerHTML = '<p class="muted"><span class="spin"></span> 정리 담당이 쓰고 검토 담당이 대조하는 중…</p>';
        const t = inputs[4], before = inputs.map(input => input.value);
        const r = await teamDraftResult(plan.title, factsNow(), consent || {});
        if (!dlg.isConnected || (consent && consent.owner !== S.userKey)) return;
        if (!r.ok) { aiBox.innerHTML = `<p class="rpt-ai-err">${esc(r.text || '초안을 만들지 못했습니다.')}</p>`; setTimeout(() => { if (dlg.isConnected) reset(); }, 4000); return; }
        // 기다리는 동안 실적이 바뀌었으면 이전 실적으로 만든 초안은 '칸에 넣기' 단추로만 보여 준다.
        const put = () => { t.value = r.text; update({target: t}); t.classList.add('from-plan'); t.title = 'AI 팀 초안입니다. 실제와 다르면 수정하세요.'; };
        const edited = inputs.some((input, i) => input.value !== before[i]);
        if (!edited) put();
        const notes = [...(r.issues || []).map(x => '검토: ' + x), ...((r.unknown || []).length ? ['실적에서 찾지 못한 숫자: ' + r.unknown.join(', ')] : [])];
        aiBox.innerHTML = (edited ? `<p class="rpt-ai-ok">입력한 실적이 변경되어 자동으로 넣지 않았습니다. 다시 만들거나 확인 후 넣으세요</p><pre class="rpt-ai-pre">${esc(r.text)}</pre><button type="button" class="btn sm" id="rptAiPut">칸에 넣기</button> ` : `<p class="rpt-ai-ok">'주요 성과·특이사항' 칸에 AI 팀 초안을 넣었습니다. 실제와 맞는지 확인하고 고쳐 주세요.${r.trace ? ' · ' + esc(R.teamTraceSummary(r.trace)) : ''}</p>`) + `${notes.length ? `<ul class="rpt-ai-notes">${notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<button type="button" class="btn sm ghost" id="rptAiGo">다시 쓰기</button>`;
        aiBox.querySelector('#rptAiGo').onclick = ask;
        const pb = aiBox.querySelector('#rptAiPut'); if (pb) pb.onclick = () => { put(); pb.remove(); };
      };
      aiBox.querySelector('#rptAiGo').onclick = ask;
    }
    dlg.querySelector('#rptRebuild').onclick = () => { if (manual && !confirm('직접 편집한 본문을 입력한 실적으로 다시 만들까요?')) return; manual = changed = false; show(); };
    show(); title.focus();
    return new Promise(resolve => {
      let done = false;
      const meta = dlg.querySelector('#rptMeta');
      const state = () => JSON.stringify([title.value, body.value, meta.checked, attach.map(x => [x.file.name, x.on]), ...inputs.map(x => x.value)]);
      let initial = state();
      const cleanup = () => { window.removeEventListener('keydown', onKey, true); ov.removeEventListener('click', onOutside, true); };
      const finish = v => { if (done) return; done = true; cleanup(); observer.disconnect(); if (dlg.isConnected) closeOverlay(); resolve(v); };
      const asking = () => !!dlg.querySelector('.ov-discard'); // 뒤로 가기로 뜬 물음 줄이 있으면 공통 처리에 맡겨 두 번 묻지 않는다
      const requestClose = () => { if (asking()) { dlg.querySelector('.ov-discard [data-act="ovDiscardNo"]')?.focus(); return; } if (state() !== initial && !confirm('작성 중인 검토 내용이 사라집니다. 닫을까요?')) return; finish(null); };
      const submit = () => {
        if (reading) { status.textContent = '연결한 계획서를 조회 중입니다. 조회가 끝나면 반영할 수 있습니다.'; return; }
        if (changed) { status.textContent = '본문을 재생성한 뒤 다시 검토하세요.'; return; }
        if (!title.value.trim() || !body.value.trim()) { status.textContent = '제목과 본문을 입력하세요.'; return; }
        const text = body.value.trim(), lines = text.split(/\r?\n/);
        finish({title: title.value.trim(), body: {...model(), text, lines}, useMeta: dlg.querySelector('#rptMeta').checked, attach: attached().map(x => x.file), reportIn: attached().some(x => x.report || /결과\s*보고/.test(x.file.name))});
      };
      const onKey = e => {
        if (!dlg.isConnected || e.isComposing || e.keyCode === 229) return;
        const target = e.composedPath?.()[0], top = target?.closest?.('[role="dialog"], dialog[open]');
        if (e.altKey && e.code === 'Backquote') { e.preventDefault(); e.stopPropagation(); status.textContent = '검토를 마치거나 취소한 뒤 다른 화면을 여세요.'; return; }
        if (typeof dpIsOpen === 'function' && dpIsOpen() || top && top !== dlg) return;
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); e.stopPropagation(); status.textContent = '검토를 마치거나 취소한 뒤 다른 화면을 여세요.'; return; }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); return; }
        if (e.key !== 'Escape' || asking()) return;
        e.preventDefault(); e.stopPropagation(); requestClose();
      };
      const onOutside = e => { if (!dlg.isConnected || e.target !== dlg.parentElement || asking()) return; e.preventDefault(); e.stopPropagation(); requestClose(); };
      window.addEventListener('keydown', onKey, true); ov.addEventListener('click', onOutside, true);
      dlg.querySelector('#rptCancel').onclick = requestClose;
      const closeX = dlg.querySelector('#rptCloseX'); if (closeX) closeX.onclick = requestClose;
      const observer = new MutationObserver(() => { if (!dlg.isConnected) finish(null); });
      observer.observe(ov, {childList: true});
      dlg.querySelector('#rptApply').onclick = submit;
      if (later.plan) planReady = later.plan.then(r => {
        if (!dlg.isConnected) return;
        const clean = state() === initial;
        reading = false; body.readOnly = false; plan = r.plan; planNow = r.plan; template = r.template;
        redraw(); fillFromPlan(); show();
        if (clean) initial = state();
      });
      if (later.evidence) later.evidence.then(found => {
        if (!dlg.isConnected) return;
        evidence = found; finding = false; sources = found.sources || []; sug = found.suggestions || [];
        redraw();
      });
    });
  }
