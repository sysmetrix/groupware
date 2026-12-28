// GW 비서 · 지급 문서 허브와 물품매입 품의
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. drafting/draft-engine.js에서 나눔(v1.16.0).
  // ---------- 지급 문서: 계획서 -> 지급 건의(일반기안문) -> 지출결의서 / 계획서 -> 물품매입품의서 -> 지출결의서 ----------
  const ownDocs = () => Object.values(patLoad().docs).filter(d => d.binder && !/^접수문서/.test(d.binder));
  // 계획서 목록(v1.240): 비서가 읽어 둔 문서는 최근 것 위주라 연초 계획서가 빠진다. 최근 1년 상신 문서 목록을 더해 문서번호로 찾고, 본문·기록물철은 고를 때 읽는다.
  const draftPlanKey = () => (typeof currentKey !== 'undefined' ? currentKey : '');
  let draftPlanList = {key: null, at: 0, docs: {}};
  const draftPlanListDocs = () => (draftPlanList.key === draftPlanKey() ? draftPlanList.docs : {});
  const draftPlanOf = id => (id ? patLoad().docs[id] || draftPlanListDocs()[id] || null : null);
  async function draftPlanListLoad() {
    const key = draftPlanKey();
    if (draftPlanList.key === key && Date.now() - draftPlanList.at < 300000) return true;
    if (typeof GW !== 'object' || !GW || typeof GW.submittedRange !== 'function') return false;
    let list; try { list = (await GW.submittedRange({days: 365, size: 1000})).docs; } catch (e) { if (typeof logError === 'function') logError('draftPlanListLoad', e.message); return false; }
    if (key !== draftPlanKey() || !Array.isArray(list)) return false;
    const docs = {};
    for (const d of list) if (d.docNo && /^일반기안문/.test(d.form || '') && /계획/.test(d.title || '') && !/반려|회수|삭제|취소/.test(d.status || '')) docs[d.docId] = {id: d.docId, ti: d.tiKeyCode, title: d.title, form: d.form, docNo: d.docNo, date: d.date, unlearned: true};
    draftPlanList = {key, at: Date.now(), docs};
    // 번호가 붙기 전에 읽어 둔 계획서에 문서번호를 채운다(번호로 기록물철과 참조를 잇는다)
    const p = patLoad(); let put = 0; for (const [id, d] of Object.entries(docs)) if (p.docs[id] && !p.docs[id].docNo) { p.docs[id] = {...p.docs[id], docNo: d.docNo}; put++; }
    if (put) store.set(PAT_KEY, p);
    return true;
  }
  // 고른 계획서의 본문·시행일·기록물철을 읽는다. 이미 읽었으면 그대로, 끝내 읽지 못하면 null.
  async function draftPlanRead(plan) {
    if (!plan || (plan.body && plan.runday && plan.lay)) return plan;
    const key = draftPlanKey(), r = await readDocPattern({id: plan.id, ti: plan.ti || 'mg_20160303185413307', title: plan.title, form: plan.form, docNo: plan.docNo, date: plan.date});
    if (key !== draftPlanKey()) return null;
    if (r.err) return plan.binder ? plan : null;
    patSaveDoc(r); return patLoad().docs[plan.id] || {...plan, ...r};
  }
  const planDocs = () => [...ownDocs(), ...Object.values(draftPlanListDocs()).filter(d => !patLoad().docs[d.id])].filter(d => /계획(\(안\)|\(변경\))?$/.test(String(d.title).trim()) && !/결과/.test(d.title) && /^일반기안문/.test(d.form || '일반기안문')).sort((a, b) => String(b.date).localeCompare(String(a.date)));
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
    // 본문 짜임이 달라 틀로 쓸 수 없는 건의(업무추진비 등)는 고르게 하지 않는다: 다 적은 뒤에야 실패하지 않게
    const props = R.listProposals(all).filter(p => typeof R.buildPaymentProposalBody !== 'function' || !!R.buildPaymentProposalBody(p.body || '', {ref: '확인', title: p.title, amount: 1000, table: true})).slice(0, 8);
    const pend = R.pendingPayments(all);
    const miss = !!res && !!(res.errMsg || res.errors || res.left);
    const note = !res ? '<div class="muted" role="status"><span class="spin"></span> 새 문서 확인 중…</div>'
      : miss ? `<div class="box warn" role="status">${res.errMsg ? `문서 목록을 조회하지 못했습니다(${esc(res.errMsg)}). 전에 읽어 둔 ${all.length}건만 보입니다.` : `확인하지 못한 문서 ${(res.errors || 0) + (res.left || 0)}건이 있어 빠진 것이 있을 수 있습니다.`}</div>`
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
  // 작성 창을 버리지 않고 치워 둔다. 기안이 열리지 않거나 결재라인 고르기를 취소하면 적은 내용과 파일을 그대로 되살린다.
  function draftHold() {
    const nodes = [...($('#overlay').childNodes || [])], pay = S.pay, goods = S.goods; closeOverlay();
    return why => { closeOverlay(); const ov = $('#overlay'); if (!nodes.length || !ov.append) { toast(why); return; } ov.append(...nodes); S.pay = pay; S.goods = goods; S.paletteOpen = true; toast(why + ' 적은 내용은 그대로입니다.'); };
  }
  const draftStopped = steps => (steps.length === 1 && !steps[0].ok && steps[0].name === '사전점검' ? steps[0].detail : '');
  // 금액 칸과 지출내역 합계를 늘 같게 한다: 내역이 한 줄이면 금액을 고칠 때 단가가 따라가고, 내역을 고치면 금액이 합계가 된다.
  const payCell = (i, k) => $(`[data-pay-row="${i}"][data-pay-k="${k}"]`);
  function payAmountLink() {
    const amt = $('#payAmt'); if (!amt || !amt.addEventListener) return;
    amt.addEventListener('input', () => {
      const n = R.parseWon(amt.value) || 0, u = payCell(0, 'unit'), c = payCell(0, 'count'), k = R.payCount(c?.value).n || 1; if (!n || !u || n % k || payRowsRead().length > 1) return;
      u.value = String(n / k); if (!c.value.trim()) c.value = '1';
    });
    for (const i of [0, 1, 2]) for (const k of ['unit', 'count']) payCell(i, k)?.addEventListener('input', () => { const s = payRowsRead().reduce((a, r) => a + R.paymentRowAmount(r), 0); if (s) amt.value = String(s); });
  }
  // 예산과목: 틀 문서의 과목과 계획서의 과목 가운데 이번 비목을 고른다. 고를 것이 하나뿐이면 보이지 않는다.
  function payBudgetSync(plan) {
    const box = $('#payBudBox'), el = $('#payBud'), pay = S.pay; if (!box || !el || !pay) return;
    const base = patLoad().docs[pay.baseId], mine = R.goodsBudget(base.body || ''), same = !!payPlanHit(base, [plan]) && !!mine.stat, g = (R.goodsBudget(plan.body || '').groups || []).filter(x => x.stat), name = x => x.stat + (x.note ? ' · ' + x.note : '');
    const opts = [...(same ? [['base', '틀 문서와 같게: ' + name(mine)]] : []), ...g.map((x, i) => ['g' + i, name(x)]), ...(g.length > 1 ? [['plan', '계획서에 적힌 과목 전부']] : [])], first = same ? 'base' : g.length ? 'g' + Math.max(0, g.findIndex(x => x.stat === mine.stat)) : '';
    el.innerHTML = opts.map(([v, n]) => `<option value="${v}"${v === first ? ' selected' : ''}>${esc(n)}</option>`).join(''); el.value = first; pay.budgets = g; box.hidden = opts.length < 2;
  }
  const payPlanHit = (base, plans) => R.proposalPlanNos(base).map(n => plans.find(p => p.docNo === n)).find(Boolean) || null;
  const payPlanOptions = (plans, id) => (id ? '' : '<option value="" selected>근거 계획서를 고르세요</option>') + plans.map(p => `<option value="${esc(p.id)}"${p.id === id ? ' selected' : ''}>${esc(p.title)} (${esc(p.docNo)})</option>`).join('');
  const payPlanSay = t => { const n = $('#payPlanNote'); if (n) n.textContent = t; };
  // 창을 연 뒤 1년치 목록에서 틀 건의가 참조한 계획서를 찾는다. 그사이 직접 골랐으면 바꾸지 않는다.
  async function payPlanFind() {
    const pay = S.pay, base = pay && patLoad().docs[pay.baseId]; if (!base || !$('#payPlan')) return;
    if (!$('#payPlan').value) payPlanSay('틀 건의가 참조한 계획서를 찾는 중…');
    const ok = await draftPlanListLoad(), el = $('#payPlan'); if (S.pay !== pay || !el) return;
    const plans = planDocs(), hit = payPlanHit(base, plans), id = pay.planTouched ? el.value : (hit && hit.id) || '', nos = R.proposalPlanNos(base);
    el.innerHTML = payPlanOptions(plans, id); el.value = id;
    if (id) return payPlanRead();
    payPlanSay(!ok ? '상신 문서 목록을 조회하지 못했습니다. 근거 계획서를 직접 골라 주세요.' : nos.length ? `틀 건의가 참조한 문서(${nos.join(', ')})를 최근 1년 계획서에서 찾지 못했습니다. 직접 골라 주세요.` : '틀 건의에 참조한 계획서 번호가 없습니다. 직접 골라 주세요.');
  }
  // 고른 계획서를 읽어 지출내역 칸을 맞춘다. 읽는 동안 다른 계획서로 바꿨으면 버린다.
  async function payPlanRead() {
    const pay = S.pay, el = $('#payPlan'), id = el && el.value, plan = draftPlanOf(id); if (!pay || !plan) return null;
    const mine = () => S.pay === pay && ($('#payPlan') || {}).value === id;
    if (!plan.body || !plan.runday || !plan.lay) payPlanSay('계획서를 조회 중…');
    if (!pay.reading || pay.reading.id !== id) pay.reading = {id, p: draftPlanRead(plan)};
    const got = await pay.reading.p.catch(() => null); if (!got) pay.reading = null;
    if (!mine()) return null;
    if (got) { payRowsFollowPlan(); payBudgetSync(got); }
    const hit = payPlanHit(patLoad().docs[pay.baseId], [plan]);
    payPlanSay(!got ? '계획서를 조회하지 못했습니다. 다른 계획서를 고르거나 작성 시작을 눌러 다시 조회하세요.' : hit ? '틀 건의가 참조한 계획서입니다. 다른 사업이면 바꿔 주세요.' : '');
    return got;
  }
  function payForm(baseId) {
    const base = patLoad().docs[baseId];
    if (!base) { toast('기준 건의를 찾지 못했습니다.'); return; }
    S.pay = {baseId, files: []};
    const plans = planDocs(), plan0 = payPlanHit(base, plans); // 못 찾으면 다른 계획서를 대신 고르지 않는다
    const rows0 = R.paymentRowsFromPlan((plan0 && patLoad().docs[plan0.id]?.body) || '', R.proposalAmount(base) || 0);
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(760px,96vw);padding:22px 24px;max-height:92vh;overflow:auto" role="dialog" aria-label="지급 건의 작성">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-m-0-0-4px u-fs-18px">지급 건의 작성</h2><div class="muted u-mb-12px">틀: ${esc(base.title)} (${esc(base.docNo)})</div>
      <div class="kv" style="display:grid;grid-template-columns:90px minmax(0,1fr);gap:10px;align-items:center"><b>제목</b><input id="payTitle" class="cmd-inp u-w-100p u-minw-0 u-box-sizing-border-box u-background-transparent u-c-inherit u-border-1px-solid-var-line2 u-border-radius-8px u-p-8px-10px u-fs-14px" value="${esc(base.title)}">
      <b>금액(원)</b><input id="payAmt" class="cmd-inp u-w-100p u-minw-0 u-box-sizing-border-box u-background-transparent u-c-inherit u-border-1px-solid-var-line2 u-border-radius-8px u-p-8px-10px u-fs-14px" value="${R.proposalAmount(base) || ''}" inputmode="numeric">
      <b>근거 계획서</b><select id="payPlan" style="width:100%;min-width:0;box-sizing:border-box;background:var(--card);color:var(--fg);border:1px solid var(--line2);border-radius:8px;padding:8px 10px;font-size:14px">${payPlanOptions(plans, plan0 && plan0.id)}</select><span></span><div class="muted u-fs-13px" id="payPlanNote" role="status"></div></div>
      <div class="sh u-mt-14px">지출내역 표 <span class="muted u-fw-400">빈 줄은 넣지 않습니다 · 줄 금액(단가×횟수)의 합계가 지급예정금액이 됩니다</span></div>
      <div id="payRows">${payRowsHtml(rows0)}</div>
      <div id="payBudBox" hidden style="margin-top:14px"><label class="sh" for="payBud">예산과목 <span class="muted u-fw-400">이번에 쓰는 과목을 고르세요</span></label><select id="payBud" style="width:100%;min-width:0;box-sizing:border-box;background:var(--card);color:var(--fg);border:1px solid var(--line2);border-radius:8px;padding:8px 10px;font-size:14px;margin-top:6px"></select></div>
      <div class="sh u-mt-14px">붙임 파일 <span class="muted u-fw-400">청구서·견적서 등 · 없으면 그대로 두세요</span></div>
      <div class="dfp" id="payFiles"></div>
      <div id="payAttBox" hidden><label class="muted u-fs-13px" for="payAttText">본문에 적을 붙임 줄(고칠 수 있습니다)</label><textarea class="inp" id="payAttText" rows="2" spellcheck="false" style="width:100%;box-sizing:border-box;margin-top:4px;font-size:13px;line-height:1.6;white-space:pre-wrap"></textarea></div>
      <div class="muted u-fs-13px u-mt-6px">제목은 “… 지급 건의”로 끝나야 합니다. 결제방법·예산과목은 틀 문서·근거 계획서 값을 이어받고, 다 채우면 임시저장까지 합니다(상신은 하지 않습니다).</div>
      <div class="acts u-mt-14px u-jc-flex-end"><button class="btn sm ghost" data-act="openPay">뒤로</button><button class="btn sm primary" data-act="payRun">작성 시작</button></div></div></div>`;
    if (typeof draftFilePicker === 'function') draftFilePicker($('#payFiles'), S.pay.files, {id: 'payFile', change: payAttSync});
    S.pay.tbl = payTableLoad(base).catch(() => null); payTableHint(S.pay); payAmountLink();
    return payPlanFind();
  }
  // 지출내역 표는 흉내 내 그리지 않고 틀 건의의 실제 표를 가져와 글자만 바꾼다(v1.240). 틀에 표가 없으면 최근 다른 건의에서 한 번 더 찾는다.
  async function payTableLoad(base) {
    const others = R.listProposals(Object.values(patLoad().docs)).filter(d => d.id !== base.id && /지급계획|지출내역|지출계획|지급내역/.test(d.body || ''));
    for (const d of [base, ...others.slice(0, 1)]) {
      const r = await readDocPattern({id: d.id, ti: 'mg_20160303185413307', title: d.title, form: d.form, docNo: d.docNo, date: d.date}, {xml: true}), info = r.xml && R.payTableBase(r.xml);
      if (info) return {xml: r.xml, info, title: d.title};
    }
    return null;
  }
  // 틀 표의 첫 줄에 적었던 말(운영물품 등)을 비고 칸에 미리 적어 둔다. 사용자가 적은 칸은 두고, 다른 창으로 바뀌었으면 하지 않는다.
  async function payTableHint(pay) {
    const note = () => $('[data-pay-row="0"][data-pay-k="note"]'); note()?.addEventListener?.('input', () => { pay.noteTyped = true; });
    const t = await pay.tbl, el = note(); if (t && t.info.note && el && S.pay === pay && !pay.noteTyped && !el.value) { el.value = t.info.note; el.dataset.auto = el.value; }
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
    const plan = draftPlanOf(($('#payPlan') || {}).value);
    const t = $('#payTitle');
    if (S.pay) { S.pay.planTouched = true; payPlanSay(''); payPlanRead(); }
    if (!base || !plan || !t) return;
    if (t.dataset.auto !== undefined ? t.value !== t.dataset.auto : t.value !== base.title) return;
    const bt = String(base.title);
    const suffix = (bt.match(/\s(\S*(?:비|료|금|예산|수당)(?:\([^)]*\))?)\s*지급\s*건의$/) || bt.match(/\s(\S+)\s*지급\s*건의$/) || [])[1] || '운영비';
    const name = R.planProject(plan.title);
    t.value = `${name} ${suffix} 지급 건의`; t.dataset.auto = t.value;
  }
  function payRowsFollowPlan() {
    const plan = draftPlanOf(($('#payPlan') || {}).value);
    if (!plan) return;
    const r = R.paymentRowsFromPlan(plan.body || '', R.parseWon(($('#payAmt') || {}).value) || 0)[0];
    for (const k of ['when', 'place', 'who']) { const el = $(`[data-pay-row="0"][data-pay-k="${k}"]`); if (el && el.value === el.dataset.auto) { el.value = r[k] || ''; el.dataset.auto = el.value; } }
  }
  async function payRun() {
    if (gated('draftPay')) return;
    const pay = S.pay, base = pay && patLoad().docs[pay.baseId], first = draftPlanOf(($('#payPlan') || {}).value);
    if (!base || !($('#payTitle') || {}).value?.trim()) { toast('제목을 확인하세요.'); return; }
    if (!first) { toast('근거 계획서를 골라 주세요.'); $('#payPlan')?.focus(); return; }
    if (pay.running) return;
    // 읽을 것을 먼저 다 읽고, 그다음에 창의 값을 한꺼번에 읽는다(기다리는 동안 고친 값이 섞이지 않게).
    let src = first, tbl = null; pay.running = true;
    try {
      if (!src.runday || !src.body) { toast('근거 계획서를 조회 중입니다…'); src = await payPlanRead(); }
      if (pay.tbl) { toast('틀 건의의 표를 읽는 중입니다…'); tbl = await pay.tbl; }
    } finally { pay.running = false; }
    if (S.pay !== pay || !$('#payPlan')) return; // 그사이 창을 닫았다
    const plan = draftPlanOf($('#payPlan').value);
    if (!plan || plan.id !== first.id) { toast('기다리는 동안 근거 계획서가 바뀌었습니다. 확인하고 작성 시작을 다시 누르세요.'); return; }
    if (!src) { toast('근거 계획서를 조회하지 못해 작성하지 않았습니다. 적은 내용은 그대로입니다.'); return; }
    let title = $('#payTitle').value.trim(); const amount = R.parseWon(($('#payAmt') || {}).value);
    if (!title) { toast('제목을 확인하세요.'); return; }
    if (!/지급\s*건의$/.test(title)) title += ' 지급 건의';
    const files = draftFilesOn(S.pay.files), attText = files.length ? String(($('#payAttText') || {}).value || '').trim() : '';
    let rows = payRowsRead();
    if (!amount && !rows.length) { toast('금액이나 지출내역을 입력하세요.'); return; }
    if (!rows.length) rows = R.paymentRowsFromPlan(src.body || '', amount);
    if (rows.length === 1 && amount && !R.paymentRowAmount(rows[0])) rows[0] = {...rows[0], unit: String(amount), count: '1'};
    const none = rows.findIndex(r => !R.paymentRowAmount(r)); if (none >= 0) { toast(`지출내역 ${none + 1}번째 줄의 단가와 횟수를 입력해 주세요.`); return; }
    const sum = rows.reduce((s, r) => s + R.paymentRowAmount(r), 0); if (amount && sum !== amount) { toast(`금액 ${R.moneyKo(amount)}과 지출내역 합계 ${R.moneyKo(sum)}이 다릅니다. 하나로 맞춰 주세요.`); return; }
    const pick = String(($('#payBud') || {}).value || ''), grp = /^g\d+$/.test(pick) ? (pay.budgets || [])[Number(pick.slice(1))] : null;
    const table = R.paymentTableHtml(rows), real = tbl ? R.payTableXml(tbl.xml, rows) : null;
    const total = table.total || amount;
    let body = R.buildPaymentProposalBody(base.body || '', {ref: R.formatRunRef(src.runday) || plan.docNo, title, amount: total, planBody: src.body || '', table: true, samePlan: !!payPlanHit(base, [plan]) && pick !== 'plan', budgetLine: grp ? R.budgetLineOf(grp) : ''});
    if (!body) { toast('틀 문서의 본문을 조회하지 못했습니다. 다른 건의를 선택하세요.'); return; }
    if (attText) body = {...body, text: R.withAttachBlock(body.text, attText)};
    const back = draftHold();
    { const text = draftLay(body.text); body = {...body, text, lines: text.split('\n')}; }
    const meta = R.predictDraftMeta(patModel(), {title, sourceDocNo: plan.docNo, sourceTitle: plan.title});
    const f = await openDraftFrame('mg_20160303185413307', '일반기안문', `지급 건의: ${title}`);
    if (!f) { back('기안 화면을 열지 못했습니다.'); return; }
    const steps = await fillDraft(f, {title, meta, body, table: {name: '지출내역 표', anchor: R.PAY_TABLE_ANCHOR, html: table.html, ...(real ? {hwpml: real.xml, from: tbl.title} : {}), data: rows, rows: table.rows, total}, ref: {title: plan.title, docNo: plan.docNo}, attach: files});
    if (draftStopped(steps)) { back(draftStopped(steps).replace(/\.?$/, '.')); return; }
    const left = !files.length && R.attachBlockOf(body.text) ? ['틀 문서의 붙임 줄이 남아 있지만 파일은 넣지 않았습니다. 맞는지 확인하고 첨부하세요.'] : [];
    showDraftReport(title, steps, [...left, ...body.notes, `금액 ${R.moneyKo(total)}`, '결제방법(카드·계좌이체)은 틀 문서 값입니다. 맞는지 확인하세요.']);
  }

  // ---------- 물품매입 품의 (계획서를 참조문서로 지정) ----------
  function goodsPickPlan(again = false) {
    if (gated('draftGoods')) return;
    const plans = planDocs();
    S.paletteOpen = true; // Esc·바깥 클릭으로 닫히게
    const list = plans.length
      ? plans.map(p => `<div class="cmd-preset" role="button" tabindex="0" data-act="goodsRun" data-id="${esc(p.id)}"><b>${esc(p.title)}</b><div class="muted u-fs-12px">${esc(p.docNo)} · ${p.binder ? `기록물철 ${esc(p.binder)}` : '고르면 본문과 기록물철을 읽습니다'}</div></div>`).join('')
      : `<div class="empty"><div class="ill">${ic('doc')}</div><b>학습된 계획서가 없습니다</b>내 결재문서에서 계획서를 아직 조회하지 못했습니다. 계획서 없이 작성하면 기록물철·참조문서는 직접 지정해야 합니다.</div>`;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(700px,95vw);padding:22px 24px;max-height:86vh;overflow:auto" role="dialog" aria-label="물품매입 품의 계획서 선택">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-m-0-0-4px u-fs-18px">어느 사업의 물품매입 품의인가요?</h2><div class="muted u-mb-10px">선택한 계획서의 기록물철을 쓰고, 계획서를 참조문서로 지정합니다.</div>
      ${list}
      <div class="acts" style="margin-top:12px;justify-content:flex-end;border-top:1px solid var(--line);padding-top:10px"><button class="btn sm" data-act="goodsRun" data-id="">계획서 없이 작성</button><button class="btn sm ghost" data-act="closeHelp">닫기 (Esc)</button></div></div></div>`;
    if (again === true) return;
    // 1년치 목록에서 더 찾은 계획서가 있으면 같은 창이 열려 있을 때만 목록을 늘린다.
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0, n = plans.length;
    draftPlanListLoad().then(ok => { if (ok && planDocs().length > n && (typeof overlayLive !== 'function' || overlayLive(mark))) { const top = $('#overlay .dlg')?.scrollTop || 0; goodsPickPlan(true); const dlg = $('#overlay .dlg'); if (dlg) dlg.scrollTop = top; } });
  }
  // v1.75: 물품매입 품의는 칸을 다 채워 임시저장까지 한다. 제목·집행목적·예산과목(근거 계획서 값)·물품 명세·납품기한을 먼저 받는다.
  const GOODS_IDX = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; // 처음에는 6줄, [줄 추가]로 10줄까지
  const GOODS_KEYS = [['name', '품명'], ['spec', '규격'], ['unit', '단위'], ['price', '단가(원)'], ['qty', '수량'], ['note', '비고']];
  const BUDGET_KEYS = [['policy', '정책사업'], ['unit', '단위사업'], ['detail', '세부사업'], ['kind', '편성목'], ['stat', '통계목']];
  async function goodsRun(planId) {
    if (gated('draftGoods')) return;
    let plan = draftPlanOf(planId);
    if (planId && !plan) { toast('선택한 계획서 정보를 찾지 못했습니다.'); return; }
    if (plan && (!plan.body || !plan.lay)) {
      const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
      toast('계획서를 조회 중입니다…'); plan = await draftPlanRead(plan);
      if (typeof overlayLive === 'function' && !overlayLive(mark)) return; // 그사이 창을 닫았거나 다른 계획서를 골랐다
      if (!plan) { toast('계획서를 조회하지 못했습니다. 잠시 뒤 다시 고르거나 계획서 없이 작성하세요.'); return; }
    }
    const base = plan ? R.planProject(plan.title) : '', bud = plan ? R.goodsBudget(plan.body || '') : {}, groups = (bud.groups || []).filter(g => g.stat);
    const due = new Date(Date.now() + 7 * 864e5 + 9 * 36e5);
    S.goods = {planId: plan ? plan.id : '', files: [], groups, group: groups.findIndex(g => g.stat === bud.stat && g.note === bud.note)};
    const inp = (id, v, label, extra = '') => `<input id="${id}" value="${esc(String(v ?? ''))}" aria-label="${esc(label)}" style="width:100%;min-width:0;box-sizing:border-box;background:transparent;color:inherit;border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:13px"${extra}>`;
    S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(820px,96vw);padding:22px 24px;max-height:92vh;overflow:auto" role="dialog" aria-label="물품매입 품의 작성">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-m-0-0-4px u-fs-18px">물품매입 품의 작성</h2><div class="muted u-mb-10px">${plan ? `근거 계획서: ${esc(plan.title)} (${esc(plan.docNo)}) · 기록물철과 참조문서를 이어받습니다.` : '계획서 없이 작성 · 참조문서는 직접 지정하세요.'}</div>
      <div style="display:grid;grid-template-columns:92px minmax(0,1fr);gap:8px;align-items:center"><b>품의 제목</b>${inp('gdTitle', base ? base + ' 운영물품 구입' : '', '품의 제목', ' placeholder="예) 2026년 OOO 운영물품 구입"')}
      <b>집행목적</b>${inp('gdPurpose', base ? `${base} 운영에 필요한 물품을 구입하고자 함.${bud.note ? ` [◎${bud.note}]` : ''}` : '', '집행목적')}
      <b>납품기한</b><div class="u-d-flex u-gap-6px u-ai-center"><div style="width:64px">${inp('gdDueM', due.getUTCMonth() + 1, '납품 월', ' inputmode="numeric"')}</div><span>월</span><div style="width:64px">${inp('gdDueD', due.getUTCDate(), '납품 일', ' inputmode="numeric"')}</div><span>일까지</span></div></div>
      <div class="sh u-mt-12px">예산과목 <span class="muted u-fw-400">${groups.length > 1 ? '계획서에 과목이 여럿입니다. 이번에 쓰는 것을 고르세요' : bud.stat ? '근거 계획서의 예산과목에서 가져왔습니다' : '직접 입력해 주세요'}</span></div>
      ${groups.length > 1 ? `<div class="att-choices" role="radiogroup" aria-label="예산과목 고르기" style="margin-bottom:8px">${groups.map((g, i) => `<label class="att-choice"><input type="radio" name="gdGroup" id="gdG${i}" value="${i}"${i === S.goods.group ? ' checked' : ''}><span>${esc(g.stat)}${g.note ? ' · ' + esc(g.note) : ''}</span></label>`).join('')}</div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px">${BUDGET_KEYS.map(([k, n]) => `<label class="u-fs-12px">${n}${inp('gdB_' + k, k === 'policy' ? String(bud[k] || '').replace(/\s+운영$/, '') : bud[k] || '', n)}</label>`).join('')}</div>
      <div class="sh u-mt-12px">물품 명세 <span class="muted u-fw-400">품명이 있는 줄만 넣습니다 · 금액은 단가×수량, 합계 줄과 '-이하 빈칸-'은 자동</span></div>
      <table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px"><tr>${GOODS_KEYS.map(([k, n]) => `<th style="text-align:left;font-weight:600;padding:2px 3px;${k === 'qty' ? 'width:56px' : k === 'unit' ? 'width:56px' : k === 'price' ? 'width:96px' : ''}">${n}</th>`).join('')}</tr>${GOODS_IDX.map(i => `<tr id="gdTr${i}"${i > 5 ? ' hidden' : ''}>${GOODS_KEYS.map(([k, n]) => `<td style="padding:2px 3px">${inp(`gdR${i}_${k}`, k === 'unit' && i === 0 ? '개' : '', `${i + 1}번째 줄 ${n}`, k === 'price' || k === 'qty' ? ' inputmode="numeric"' : '')}</td>`).join('')}</tr>`).join('')}</table>
      <div class="u-d-flex u-gap-8px u-ai-center u-mt-8px"><button type="button" class="btn sm" id="gdMore">줄 추가</button><span class="u-flex-1"></span><b class="u-fs-13px">합계 비고</b><div style="width:160px">${inp('gdTotalNote', 'VAT 포함', '합계 비고')}</div></div>
      <div class="sh u-mt-12px">붙임 파일 <span class="muted u-fw-400">견적서·시안·사업자등록증 등 · 품의서 양식에는 붙임 줄이 없어 파일만 첨부합니다</span></div>
      <div class="dfp" id="gdFiles"></div>
      <div class="muted u-fs-13px u-mt-8px">다 채우고 다시 읽어 맞으면 임시저장까지 합니다(상신은 하지 않습니다).</div>
      <div class="acts u-mt-12px u-jc-flex-end"><button class="btn sm ghost" data-act="goodsPickPlan">뒤로</button><button class="btn sm primary" data-act="goodsSubmit">작성 시작</button></div></div></div>`;
    if (typeof draftFilePicker === 'function') draftFilePicker($('#gdFiles'), S.goods.files, {id: 'gdFile', change: () => { const m = $('#overlay').firstElementChild; if (m && m.dataset) m.dataset.touched = '1'; }});
    groups.forEach((g, i) => { const r = $('#gdG' + i); if (r) r.onchange = () => { const mine = pp && pp.value !== auto; goodsPickGroup(i, true); if (pp && !mine) auto = pp.value; }; }); // 과목만 고른 것은 집행목적을 직접 고친 것이 아니다
    // 쿠폰·상품권·보상 구입은 보상금 과목으로 올리셨다. 직접 고르기 전까지만 제목을 따라간다.
    const tt = $('#gdTitle'), gift = groups.findIndex(g => /보상/.test(g.stat)), usual = S.goods.group, pp = $('#gdPurpose'); let auto = pp ? pp.value : '';
    // 집행목적도 직접 고치기 전까지 제목을 따라간다.
    if (tt) tt.oninput = () => {
      const mine = pp && pp.value !== auto; if (gift >= 0 && !S.goods.picked) goodsPickGroup(/쿠폰|상품권|기프트|보상/.test(tt.value) ? gift : usual);
      const g = S.goods.groups[S.goods.group], next = R.goodsPurpose(tt.value, g ? g.note : bud.note); if (pp && !mine) { if (next) pp.value = next; auto = pp.value; }
    };
    const more = $('#gdMore'); if (more) more.onclick = () => { const i = GOODS_IDX.find(n => $('#gdTr' + n)?.hidden); if (i !== undefined) { $('#gdTr' + i).hidden = false; $(`#gdR${i}_name`)?.focus(); } if (i === undefined || i === 9) more.disabled = true; };
    setTimeout(() => $('#gdR0_name')?.focus(), 30);
  }
  // 과목을 고르면 다섯 칸과 집행목적 끝의 [◎부기]를 함께 바꾼다. 집행목적의 나머지 글은 그대로 둔다.
  function goodsPickGroup(i, byHand = false) {
    const g = S.goods && S.goods.groups[i], old = S.goods && S.goods.groups[S.goods.group]; if (byHand && S.goods) S.goods.picked = true; if (!g || g === old) return;
    for (const [k] of BUDGET_KEYS) { const el = $('#gdB_' + k); if (el) el.value = k === 'policy' ? String(g[k] || '').replace(/\s+운영$/, '') : g[k] || ''; }
    const p = $('#gdPurpose'), r = $('#gdG' + i); if (r) r.checked = true; if (p && old && old.note && g.note) p.value = p.value.split(`[◎${old.note}]`).join(`[◎${g.note}]`);
    S.goods.group = i;
  }
  async function goodsSubmit() {
    if (gated('draftGoods')) return;
    const v = id => String(($('#' + id) || {}).value || '').trim();
    const title = v('gdTitle');
    if (!title) { toast('품의 제목을 입력하세요.'); return; }
    const typed = GOODS_IDX.map(i => Object.fromEntries(GOODS_KEYS.map(([k]) => [k, v(`gdR${i}_${k}`)]))), items = typed.filter(r => r.name);
    if (!items.length && typed.some(r => r.price || r.qty)) { toast('품명을 입력해 주세요.'); return; }
    if (!items.length) { toast('물품 명세를 한 줄 이상 입력하세요(품명·단가·수량).'); return; }
    const plan = S.goods ? draftPlanOf(S.goods.planId) : null, files = draftFilesOn(S.goods && S.goods.files);
    const budget = Object.fromEntries(BUDGET_KEYS.map(([k]) => [k, v('gdB_' + k)]));
    const chk = R.goodsCheck({rows: typed, due: {month: v('gdDueM'), day: v('gdDueD')}, purpose: v('gdPurpose'), budget, today: new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10)});
    if (chk.stop.length) { toast(chk.stop.slice(0, 2).join(' · ') + '.'); return; }
    const g = R.goodsCells({items, purpose: v('gdPurpose'), budget, due: {month: v('gdDueM'), day: v('gdDueD')}, totalNote: v('gdTotalNote'), title});
    const back = draftHold();
    const meta = R.predictDraftMeta(patModel(), plan ? {title, sourceDocNo: plan.docNo, sourceTitle: plan.title} : {title});
    const f = await openDraftFrame('mg_20160313172845987', '물품매입(수리제조)품의 및 요구서', `물품매입: ${title}`);
    if (!f) { back('기안 화면을 열지 못했습니다.'); return; }
    const steps = await fillDraft(f, {title, meta, cells: g.cells, cellsName: '예산과목·집행목적·물품 명세·납품기한', tidy: g.tidy, ...(plan ? {ref: {title: plan.title, docNo: plan.docNo}} : {}), attach: files});
    if (draftStopped(steps)) { back(draftStopped(steps).replace(/\.?$/, '.')); return; }
    showDraftReport(title, steps, [`물품 ${g.rows}종 · 합계 ${R.moneyKo(g.total)}`, ...(chk.blank.length ? [`비어 있는 칸: ${chk.blank.join(', ')}. 상신 전에 채우세요.`] : []), ...(files.length ? [] : ['견적서 등 붙임 파일은 넣지 않았습니다. 필요하면 상신 전에 기안 창에서 첨부하세요.']), ...(plan ? [] : ['계획서 없이 작성했습니다. 참조문서는 직접 지정하고, 기록물철은 지난 문서로 추정한 값이니 확인하세요.'])]);
  }

  // 메뉴/콘솔/버튼에서 부르는 진입점
  function autoStartDraft(type) {
    if (type === 'result') return openResultPlanPicker();
    if (type === 'plan') return startPlanDraft();
    if (type === 'pay' || type === 'budget') return openPaymentHub(); // 예산 집행·지급 품의는 지급 문서 화면에서 시작
    closeOverlay();
    return goodsPickPlan();
  }