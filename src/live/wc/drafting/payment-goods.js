// GW 비서 · 지급 문서 허브와 물품매입 품의
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. drafting/draft-engine.js에서 나눔(v1.16.0).
  // ---------- 지급 문서: 계획서 -> 지급 건의(일반기안문) -> 지출결의서 / 계획서 -> 물품매입품의서 -> 지출결의서 ----------
  const ownDocs = () => Object.values(patLoad().docs).filter(d => d.binder && !/^접수문서/.test(d.binder));
  const planDocs = () => ownDocs().filter(d => /계획(\(안\)|\(변경\))?$/.test(String(d.title).trim()) && !/결과/.test(d.title) && /^일반기안문/.test(d.form || '일반기안문')).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const won0 = n => (n ? n.toLocaleString('en-US') + '원' : '-');

  let payHubSyncAt = 0, payHubSyncUser = '';
  async function openPaymentHub(force = false, selectedCard = null) {
    if (gated('draftPay')) return;
    closeOverlay();
    S.expSelectedCard = selectedCard && selectedCard.owner === (typeof currentKey !== 'undefined' ? currentKey : '') ? selectedCard : null;
    S.paletteOpen = true;
    const shell = body => `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(760px,95vw);padding:22px 24px;max-height:88vh;overflow:auto" role="dialog" aria-label="지급 문서"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>${body}</div></div>`;
    // 읽어 둔 문서가 있으면 바로 그린다. 최근 5분 내 동일 계정의 정상 동기화가 있으면 40초 재분석을 생략하고 즉시 표시한다.
    const known = Object.keys(patLoad().docs).length, curUser = typeof currentKey !== 'undefined' ? currentKey : '';
    if (!force && known > 0 && payHubSyncUser === curUser && Date.now() - payHubSyncAt < 300000) {
      $('#overlay').innerHTML = shell(payHubBody({done: 0, errors: 0, left: 0, cached: true}));
      return;
    }
    $('#overlay').innerHTML = known ? shell(payHubBody(null)) : shell('<h2 class="u-m-0-0-8px u-fs-18px">지급 문서</h2><div class="mi muted"><span class="spin"></span> 내 지급 문서를 분석하고 있습니다…</div>');
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const res = await learnPatterns({limit: 12, budgetMs: 40000, quiet: true}).catch(() => 0);
    if (res && !res.errMsg && !res.errors && !res.left && (typeof currentKey === 'undefined' || currentKey === curUser)) { payHubSyncAt = Date.now(); payHubSyncUser = curUser; }
    // 분석하는 동안 사용자가 창을 닫았거나 다른 창·다른 지급 문서 창으로 바뀌었으면 다시 그리지 않는다.
    if (typeof overlayLive === 'function' && !overlayLive(mark)) return;
    const top = $('#overlay .dlg')?.scrollTop || 0;
    $('#overlay').innerHTML = shell(payHubBody(res || {errMsg: '오류'}));
    const dlg = $('#overlay .dlg'); if (dlg) dlg.scrollTop = top;
  }
  // res: null이면 확인 중. 조회 실패·못 읽은 범위는 그대로 보인다
  function payHubBody(res) {
    const all = Object.values(patLoad().docs);
    const props = R.listProposals(all).slice(0, 8);
    const pend = R.pendingPayments(all);
    const miss = !!res && !!(res.errMsg || res.errors || res.left);
    const note = !res ? '<div class="muted" role="status"><span class="spin"></span> 새 문서 확인 중…</div>'
      : miss ? `<div class="box warn" role="status">${res.errMsg ? `문서 목록을 읽지 못했습니다(${esc(res.errMsg)}). 전에 읽어 둔 ${all.length}건만 보입니다.` : `확인하지 못한 문서 ${(res.errors || 0) + (res.left || 0)}건이 있어 빠진 것이 있을 수 있습니다.`}</div>`
      : res.cached ? `<div class="muted u-fs-13px u-mb-6px">방금 확인한 문서 ${all.length}건을 바로 보여 드립니다. <button class="btn sm ghost" data-act="payHubRefresh">새 문서 다시 확인</button></div>` : '';
    const none = !res ? '읽어 둔 문서에는 없습니다(확인 중).' : '확인한 문서에서 찾지 못했습니다.';
    return `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><div class="cmd-logo">${ic('doc')}</div><div><h2 class="u-m-0 u-fs-18px">지급 문서</h2><div class="muted">내가 해 온 순서: 계획서 → 지급 건의(또는 물품매입 품의) → 지출결의서. 앞 문서의 기록물철·기본항목을 이어받습니다.</div></div></div>${note}${S.expSelectedCard ? `<div class="box tip">선택한 카드: ${esc(S.expSelectedCard.card.merchant)} · ${esc(won0(Number(S.expSelectedCard.card.amount)))} · ${esc(S.expSelectedCard.card.date)}<br>아래에서 같은 업무의 건의 또는 품의를 직접 선택하세요. 실제 결의서에 자동 등록되지는 않습니다.</div>` : ''}
      <div class="sec"><div class="sh">① 지급 건의 새로 작성 <span class="muted">(지난 건의를 틀로 사용)</span></div>
        ${props.length ? props.map(p => `<div class="cmd-preset" role="button" tabindex="0" data-act="payPickBase" data-id="${esc(p.id)}" style="display:flex;gap:10px;align-items:flex-start"><div class="u-flex-1 u-minw-0"><b>${esc(p.title)}</b><div class="muted u-fs-12px">${esc(p.docNo)} · ${esc(won0(R.proposalAmount(p)))} · 기록물철 ${esc(p.binder)}</div></div><button class="btn sm primary">이 건의처럼 작성</button></div>`).join('') : `<div class="muted">${miss || !res ? none : '학습된 지급 건의가 없습니다.'}</div>`}
      </div>
      <div class="sec"><div class="sh">② 물품매입 품의 새로 작성</div><div class="acts"><button class="btn primary" data-act="goodsPickPlan">${ic('plus')}계획서를 고르고 작성</button></div></div>
      <div class="sec"><div class="sh">③ 지출결의서를 올릴 차례인 문서 <span class="muted">(${pend.length}건)</span> <button class="btn sm" data-act="expAudit">지출 점검(판단할 일 보기)</button></div>
        ${pend.length ? pend.map(p => `<div class="box u-m-6px-0"><b>${esc(p.title)}</b> <span class="bdg tag">${esc(p.kind)}</span><div class="muted" style="font-size:13px;margin:3px 0">${esc(p.docNo)} 참조 · ${esc(p.expenseForm)} · 기록물철 ${esc(p.binder)}${p.amount ? ' · ' + esc(won0(p.amount)) : ''}</div><div class="acts"><button class="btn sm primary" data-act="expOpen" data-id="${esc(p.id)}">지출 내역 입력하고 확인</button><button class="btn sm" data-act="copy" data-v="${esc(p.expenseTitle)}">제목 복사</button><button class="btn sm" data-act="copy" data-v="${esc(p.ref || p.docNo)}">참조문서 복사</button>${p.amount ? `<button class="btn sm" data-act="copy" data-v="${esc(R.moneyKo(p.amount))}">금액(한글) 복사</button>` : ''}</div></div>`).join('') : `<div class="muted">${miss || !res ? none : '지출결의서가 필요한 문서가 없습니다.'}</div>`}
        <div class="acts u-mt-8px"><button class="btn sm" data-act="openUrl" data-url="${esc(GW.links.route(GW.routes.expenseEntry))}" data-title="결의서입력 (예산집행)">${ic('ext')}결의서입력 화면 열기</button><button class="btn sm" data-act="openRec">${ic('play')}기록기로 지출결의 입력 기록·재생</button></div>
        <div class="muted u-fs-12px u-mt-6px">지출결의서는 일반기안문이 아니라 지출 메뉴의 별도 양식입니다. 먼저 법인카드·계좌이체 내역을 입력하면 건의·품의 금액과 대조해 확인한 뒤, 값 복사와 기록기 재생으로 이어집니다(상신·결재는 하지 않습니다).</div>
      </div>`;
  }

  // v1.75: 지출내역 표의 줄(일시·장소·대상 및 인원·단가·횟수·비고). 빈 줄은 넣지 않고, 줄 금액의 합이 지급예정금액이 된다.
  const PAY_ROW_KEYS = [['when', '일시'], ['place', '장소'], ['who', '대상 및 인원'], ['unit', '단가(원)'], ['count', '횟수'], ['note', '비고']];
  function payRowsHtml(rows) {
    const r3 = [0, 1, 2].map(i => rows[i] || {});
    const inp = (i, k, v) => `<input data-pay-row="${i}" data-pay-k="${k}" data-auto="${esc(String(v ?? ''))}" value="${esc(String(v ?? ''))}" aria-label="${i + 1}번째 줄 ${PAY_ROW_KEYS.find(x => x[0] === k)[1]}" style="width:100%;min-width:0;box-sizing:border-box;background:transparent;color:inherit;border:1px solid var(--line2);border-radius:8px;padding:6px 7px;font-size:13px"${k === 'unit' || k === 'count' ? ' inputmode="numeric"' : ''}>`;
    return `<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px"><tr>${PAY_ROW_KEYS.map(([k, n]) => `<th style="text-align:left;font-weight:600;padding:2px 3px;${k === 'count' ? 'width:52px' : k === 'unit' ? 'width:92px' : ''}">${n}</th>`).join('')}</tr>${r3.map((r, i) => `<tr>${PAY_ROW_KEYS.map(([k]) => `<td style="padding:2px 3px">${inp(i, k, r[k])}</td>`).join('')}</tr>`).join('')}</table>`;
  }
  const payRowsRead = () => [0, 1, 2].map(i => Object.fromEntries(PAY_ROW_KEYS.map(([k]) => [k, String(($(`[data-pay-row="${i}"][data-pay-k="${k}"]`) || {}).value || '').trim()]))).filter(r => r.when || r.place || r.who || R.paymentRowAmount(r));
  function payForm(baseId) {
    const base = patLoad().docs[baseId];
    if (!base) { toast('기준 건의를 찾지 못했습니다.'); return; }
    S.pay = {baseId, files: []};
    const refNo = (String((base.refs || [])[0] || '').match(/^(\S+?)\(/) || [])[1] || '';
    const plans = planDocs();
    const plan0 = plans.find(p => p.docNo === refNo) || plans[0];
    const rows0 = R.paymentRowsFromPlan((plan0 && patLoad().docs[plan0.id]?.body) || '', R.proposalAmount(base) || 0);
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(760px,96vw);padding:22px 24px;max-height:92vh;overflow:auto" role="dialog" aria-label="지급 건의 작성">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-m-0-0-4px u-fs-18px">지급 건의 작성</h2><div class="muted u-mb-12px">틀: ${esc(base.title)} (${esc(base.docNo)})</div>
      <div class="kv" style="display:grid;grid-template-columns:90px minmax(0,1fr);gap:10px;align-items:center"><b>제목</b><input id="payTitle" class="cmd-inp u-w-100p u-minw-0 u-box-sizing-border-box u-background-transparent u-c-inherit u-border-1px-solid-var-line2 u-border-radius-8px u-p-8px-10px u-fs-14px" value="${esc(base.title)}">
      <b>금액(원)</b><input id="payAmt" class="cmd-inp u-w-100p u-minw-0 u-box-sizing-border-box u-background-transparent u-c-inherit u-border-1px-solid-var-line2 u-border-radius-8px u-p-8px-10px u-fs-14px" value="${R.proposalAmount(base) || ''}" inputmode="numeric">
      <b>근거 계획서</b><select id="payPlan" style="width:100%;min-width:0;box-sizing:border-box;background:var(--card);color:var(--fg);border:1px solid var(--line2);border-radius:8px;padding:8px 10px;font-size:14px">${plans.map(p => `<option value="${esc(p.id)}" ${p.docNo === refNo ? 'selected' : ''}>${esc(p.title)} (${esc(p.docNo)})</option>`).join('')}</select></div>
      <div class="sh u-mt-14px">지출내역 표 <span class="muted u-fw-400">빈 줄은 넣지 않습니다 · 줄 금액(단가×횟수)의 합계가 지급예정금액이 됩니다</span></div>
      <div id="payRows">${payRowsHtml(rows0)}</div>
      <div class="sh u-mt-14px">붙임 파일 <span class="muted u-fw-400">청구서·견적서 등 · 없으면 그대로 두세요</span></div>
      <div class="dfp" id="payFiles"></div>
      <div id="payAttBox" hidden><label class="muted u-fs-13px" for="payAttText">본문에 적을 붙임 줄(고칠 수 있습니다)</label><textarea class="inp" id="payAttText" rows="2" spellcheck="false" style="width:100%;box-sizing:border-box;margin-top:4px;font-size:13px;line-height:1.6;white-space:pre-wrap"></textarea></div>
      <div class="muted u-fs-13px u-mt-6px">제목은 “… 지급 건의”로 끝나야 합니다. 결제방법·예산과목은 틀 문서·근거 계획서 값을 이어받고, 다 채우면 임시저장까지 합니다(상신은 하지 않습니다).</div>
      <div class="acts u-mt-14px u-jc-flex-end"><button class="btn sm ghost" data-act="openPay">뒤로</button><button class="btn sm primary" data-act="payRun">작성 시작</button></div></div></div>`;
    if (typeof draftFilePicker === 'function') draftFilePicker($('#payFiles'), S.pay.files, {id: 'payFile', change: payAttSync});
  }
  // 붙임 줄 칸을 고른 파일에 맞춘다. 직접 고친 뒤에는 바꾸지 않는다.
  function payAttSync() {
    const box = $('#payAttBox'), el = $('#payAttText'), dlg = $('#overlay').firstElementChild; if (!box || !el || !S.pay) return;
    const lines = R.draftAttachLines(draftFilesOn(S.pay.files).map(f => f.name)); if (dlg && dlg.dataset) dlg.dataset.touched = '1';
    if (!el.value.trim() || el.value === el.dataset.auto) { el.value = lines.join('\n'); el.dataset.auto = el.value; }
    el.rows = Math.min(7, lines.length + 1); box.hidden = !lines.length;
  }

  // 근거 계획서를 바꾸면 제목도 그 사업 이름으로 바꿔 준다(제목을 직접 고쳤으면 그대로 둔다)
  function payPlanChanged() {
    const base = S.pay && patLoad().docs[S.pay.baseId];
    const plan = patLoad().docs[($('#payPlan') || {}).value];
    const t = $('#payTitle');
    if (!base || !plan || !t) return;
    if (t.dataset.auto !== undefined ? t.value !== t.dataset.auto : t.value !== base.title) return;
    const bt = String(base.title);
    const suffix = (bt.match(/\s(\S*(?:비|료|금|예산|수당)(?:\([^)]*\))?)\s*지급\s*건의$/) || bt.match(/\s(\S+)\s*지급\s*건의$/) || [])[1] || '운영비';
    const name = String(plan.title).replace(/\s*(운영|참가)?\s*(예산\s*)?(변경)?\s*(\(\d차\))?\s*계획(\s*변경)?(\(안\)|\(변경\))?\s*$/, '').trim();
    t.value = `${name} ${suffix} 지급 건의`; t.dataset.auto = t.value;
  }
  function payRowsFollowPlan() {
    const plan = patLoad().docs[($('#payPlan') || {}).value];
    if (!plan) return;
    const r = R.paymentRowsFromPlan(plan.body || '', R.parseWon(($('#payAmt') || {}).value) || 0)[0];
    for (const k of ['when', 'place', 'who']) { const el = $(`[data-pay-row="0"][data-pay-k="${k}"]`); if (el && el.value === el.dataset.auto) { el.value = r[k] || ''; el.dataset.auto = el.value; } }
  }
  async function payRun() {
    if (gated('draftPay')) return;
    const base = S.pay && patLoad().docs[S.pay.baseId];
    let title = ($('#payTitle') || {}).value?.trim() || '';
    const amount = R.parseWon(($('#payAmt') || {}).value);
    const plan = patLoad().docs[($('#payPlan') || {}).value];
    if (!base || !plan || !title) { toast('제목과 근거 계획서를 확인하세요.'); return; }
    if (!/지급\s*건의$/.test(title)) title += ' 지급 건의';
    const files = draftFilesOn(S.pay.files), attText = files.length ? String(($('#payAttText') || {}).value || '').trim() : '';
    let rows = payRowsRead();
    if (!amount && !rows.length) { toast('금액이나 지출내역을 입력하세요.'); return; }
    closeOverlay();
    let src = plan;
    if (!src.runday || !src.body) { const r = await readDocPattern({id: plan.id, ti: 'mg_20160303185413307', title: plan.title, form: plan.form, docNo: plan.docNo, date: plan.date}); if (!r.err) { patSaveDoc(r); src = r; } }
    if (!rows.length) rows = R.paymentRowsFromPlan(src.body || '', amount);
    const table = R.paymentTableHtml(rows);
    const total = table.total || amount;
    let body = R.buildPaymentProposalBody(base.body || '', {ref: R.formatRunRef(src.runday) || plan.docNo, title, amount: total, planBody: src.body || '', table: true});
    if (!body) { toast('틀 문서의 본문을 읽지 못했습니다. 다른 건의를 선택하세요.'); return; }
    if (attText) { const text = R.withAttachBlock(body.text, attText); body = {...body, text, lines: text.split('\r\n')}; }
    const meta = R.predictDraftMeta(patModel(), {title, sourceDocNo: plan.docNo, sourceTitle: plan.title});
    const f = await openDraftFrame('mg_20160303185413307', '일반기안문', `지급 건의: ${title}`);
    if (!f) { toast('기안 열기를 취소했거나 화면이 준비되지 않았습니다. 기존 내용은 그대로 두었습니다.'); return; }
    const steps = await fillDraft(f, {title, meta, body, table: {name: '지출내역 표', anchor: R.PAY_TABLE_ANCHOR, html: table.html, data: rows, rows: table.rows, total}, ref: {title: plan.title, docNo: plan.docNo}, attach: files});
    const left = !files.length && R.attachBlockOf(body.text) ? ['틀 문서의 붙임 줄이 남아 있지만 파일은 넣지 않았습니다. 맞는지 확인하고 첨부하세요.'] : [];
    showDraftReport(title, steps, [...left, ...body.notes, `금액 ${R.moneyKo(total)}${amount && total !== amount ? ` (입력한 ${R.moneyKo(amount)} 대신 지출내역 합계)` : ''}`, '결제방법(카드·계좌이체)은 틀 문서 값입니다. 맞는지 확인하세요.']);
  }

  // ---------- 물품매입 품의 (계획서를 참조문서로 지정) ----------
  function goodsPickPlan() {
    if (gated('draftGoods')) return;
    const plans = planDocs().slice(0, 14);
    S.paletteOpen = true; // Esc·바깥 클릭으로 닫히게
    const list = plans.length
      ? plans.map(p => `<div class="cmd-preset" role="button" tabindex="0" data-act="goodsRun" data-id="${esc(p.id)}"><b>${esc(p.title)}</b><div class="muted u-fs-12px">${esc(p.docNo)} · 기록물철 ${esc(p.binder)}</div></div>`).join('')
      : `<div class="empty"><div class="ill">${ic('doc')}</div><b>학습된 계획서가 없습니다</b>내 결재문서에서 계획서를 아직 읽지 못했습니다. 계획서 없이 작성하면 기록물철·참조문서는 직접 지정해야 합니다.</div>`;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(700px,95vw);padding:22px 24px;max-height:86vh;overflow:auto" role="dialog" aria-label="물품매입 품의 계획서 선택">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-m-0-0-4px u-fs-18px">어느 사업의 물품매입 품의인가요?</h2><div class="muted u-mb-10px">선택한 계획서의 기록물철을 쓰고, 계획서를 참조문서로 지정합니다.</div>
      ${list}
      <div class="acts" style="margin-top:12px;justify-content:flex-end;border-top:1px solid var(--line);padding-top:10px"><button class="btn sm" data-act="goodsRun" data-id="">계획서 없이 작성</button><button class="btn sm ghost" data-act="closeHelp">닫기 (Esc)</button></div></div></div>`;
  }
  // v1.75: 물품매입 품의는 칸을 다 채워 임시저장까지 한다. 제목·집행목적·예산과목(근거 계획서 값)·물품 명세·납품기한을 먼저 받는다.
  const GOODS_KEYS = [['name', '품명'], ['spec', '규격'], ['unit', '단위'], ['price', '단가(원)'], ['qty', '수량'], ['note', '비고']];
  const BUDGET_KEYS = [['policy', '정책사업'], ['unit', '단위사업'], ['detail', '세부사업'], ['kind', '편성목'], ['stat', '통계목']];
  async function goodsRun(planId) {
    if (gated('draftGoods')) return;
    let plan = planId ? patLoad().docs[planId] : null;
    if (planId && !plan) { toast('선택한 계획서 정보를 찾지 못했습니다.'); return; }
    if (plan && !plan.body) { const r = await readDocPattern({id: plan.id, ti: 'mg_20160303185413307', title: plan.title, form: plan.form, docNo: plan.docNo, date: plan.date}); if (!r.err) { patSaveDoc(r); plan = {...plan, ...r}; } }
    const base = plan ? String(plan.title).replace(/\s*(운영|참가)\s*계획\s*(\([^)]*\))?\s*$/, '').trim() : '';
    const bud = plan ? R.goodsBudget(plan.body || '') : {};
    const due = new Date(Date.now() + 7 * 864e5 + 9 * 36e5);
    S.goods = {planId: plan ? plan.id : ''};
    const inp = (id, v, label, extra = '') => `<input id="${id}" value="${esc(String(v ?? ''))}" aria-label="${esc(label)}" style="width:100%;min-width:0;box-sizing:border-box;background:transparent;color:inherit;border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:13px"${extra}>`;
    S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(820px,96vw);padding:22px 24px;max-height:92vh;overflow:auto" role="dialog" aria-label="물품매입 품의 작성">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-m-0-0-4px u-fs-18px">물품매입 품의 작성</h2><div class="muted u-mb-10px">${plan ? `근거 계획서: ${esc(plan.title)} (${esc(plan.docNo)}) · 기록물철과 참조문서를 이어받습니다.` : '계획서 없이 작성 · 참조문서는 직접 지정하세요.'}</div>
      <div style="display:grid;grid-template-columns:92px minmax(0,1fr);gap:8px;align-items:center"><b>품의 제목</b>${inp('gdTitle', base ? base + ' 운영물품 구입' : '', '품의 제목', ' placeholder="예) 2026년 OOO 운영물품 구입"')}
      <b>집행목적</b>${inp('gdPurpose', base ? `${base} 운영에 필요한 물품을 구입하고자 함.${bud.note ? ` [◎${bud.note}]` : ''}` : '', '집행목적')}
      <b>납품기한</b><div class="u-d-flex u-gap-6px u-ai-center">${inp('gdDueM', due.getUTCMonth() + 1, '납품 월', ' inputmode="numeric" style="width:64px"')}<span>월</span>${inp('gdDueD', due.getUTCDate(), '납품 일', ' inputmode="numeric" style="width:64px"')}<span>일까지</span></div></div>
      <div class="sh u-mt-12px">예산과목 <span class="muted u-fw-400">근거 계획서의 예산과목에서 가져왔습니다</span></div>
      <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px">${BUDGET_KEYS.map(([k, n]) => `<label class="u-fs-12px">${n}${inp('gdB_' + k, bud[k] || '', n)}</label>`).join('')}</div>
      <div class="sh u-mt-12px">물품 명세 <span class="muted u-fw-400">품명이 있는 줄만 넣습니다 · 금액은 단가×수량, 합계 줄과 '-이하 빈칸-'은 자동</span></div>
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px"><tr>${GOODS_KEYS.map(([k, n]) => `<th style="text-align:left;font-weight:600;padding:2px 3px;${k === 'qty' ? 'width:56px' : k === 'unit' ? 'width:56px' : k === 'price' ? 'width:96px' : ''}">${n}</th>`).join('')}</tr>${[0, 1, 2, 3, 4, 5].map(i => `<tr>${GOODS_KEYS.map(([k, n]) => `<td style="padding:2px 3px">${inp(`gdR${i}_${k}`, k === 'unit' && i === 0 ? '개' : '', `${i + 1}번째 줄 ${n}`, k === 'price' || k === 'qty' ? ' inputmode="numeric"' : '')}</td>`).join('')}</tr>`).join('')}</table>
      <div class="u-d-flex u-gap-8px u-ai-center u-mt-8px"><b class="u-fs-13px">합계 비고</b><div style="width:160px">${inp('gdTotalNote', 'VAT 포함', '합계 비고')}</div></div>
      <div class="muted u-fs-13px u-mt-8px">다 채우고 다시 읽어 맞으면 임시저장까지 합니다(상신은 하지 않습니다).</div>
      <div class="acts u-mt-12px u-jc-flex-end"><button class="btn sm ghost" data-act="goodsPickPlan">뒤로</button><button class="btn sm primary" data-act="goodsSubmit">작성 시작</button></div></div></div>`;
    setTimeout(() => $('#gdR0_name')?.focus(), 30);
  }
  async function goodsSubmit() {
    if (gated('draftGoods')) return;
    const v = id => String(($('#' + id) || {}).value || '').trim();
    const title = v('gdTitle');
    if (!title) { toast('품의 제목을 입력하세요.'); return; }
    const items = [0, 1, 2, 3, 4, 5].map(i => Object.fromEntries(GOODS_KEYS.map(([k]) => [k, v(`gdR${i}_${k}`)]))).filter(r => r.name);
    if (!items.length) { toast('물품 명세를 한 줄 이상 입력하세요(품명·단가·수량).'); return; }
    const bad = items.filter(r => !R.goodsRowAmount(r)).map(r => r.name);
    if (bad.length) { toast(`단가·수량을 확인하세요: ${bad.join(', ')}`); return; }
    const plan = S.goods && S.goods.planId ? patLoad().docs[S.goods.planId] : null;
    const budget = Object.fromEntries(BUDGET_KEYS.map(([k]) => [k, v('gdB_' + k)]));
    const g = R.goodsCells({items, purpose: v('gdPurpose'), budget, due: {month: v('gdDueM'), day: v('gdDueD')}, totalNote: v('gdTotalNote')});
    closeOverlay();
    const meta = R.predictDraftMeta(patModel(), plan ? {title, sourceDocNo: plan.docNo, sourceTitle: plan.title} : {title});
    const f = await openDraftFrame('mg_20160313172845987', '물품매입(수리제조)품의 및 요구서', `물품매입: ${title}`);
    if (!f) { toast('기안 열기를 취소했거나 화면이 준비되지 않았습니다. 기존 내용은 그대로 두었습니다.'); return; }
    const steps = await fillDraft(f, {title, meta, cells: g.cells, cellsName: '예산과목·집행목적·물품 명세·납품기한', ...(plan ? {ref: {title: plan.title, docNo: plan.docNo}} : {})});
    showDraftReport(title, steps, [`물품 ${g.rows}종 · 합계 ${R.moneyKo(g.total)}`, ...(plan ? [] : ['계획서 없이 작성했습니다. 참조문서는 직접 지정하고, 기록물철은 지난 문서로 추정한 값이니 확인하세요.'])]);
  }

  // 메뉴/콘솔/버튼에서 부르는 진입점
  function autoStartDraft(type) {
    if (type === 'result') return openResultPlanPicker();
    if (type === 'plan') return startPlanDraft();
    if (type === 'pay' || type === 'budget') return openPaymentHub(); // 예산 집행·지급 품의는 지급 문서 화면에서 시작
    closeOverlay();
    return goodsPickPlan();
  }