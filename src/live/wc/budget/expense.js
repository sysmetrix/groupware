// GW 비서 · 지출 확인 (건의·품의 -> 실제 지출 내역을 먼저 묻고 대조한 뒤 지출결의서 준비)
// 지출결의서는 일반기안문이 아니라 지출 메뉴의 별도 양식이다. 그래서 내역(법인카드 승인, 계좌이체)을 먼저 입력받아
// 건의·품의 금액과 맞는지 확인하고, 확인이 끝난 값만 복사/기록기로 넘긴다. 계좌번호 전체는 저장하지 않는다(화면 메모리에만 둔다).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const blankCard = () => ({date: '', merchant: '', amount: '', approval: ''});
  const blankTrans = () => ({payee: '', bank: '', account: '', amount: '', date: '', memo: ''});
  const expShell = body => `<div class="modal" data-act="closeOverlay"><div class="dlg u-w-min-820px-96vw u-p-22px-24px u-max-height-90vh u-overflow-auto" data-stop="1" role="dialog" aria-label="지출 내역 확인"><button class="btn icon ghost x" data-act="expClose" aria-label="닫기">${ic('x')}</button>${body}</div></div>`;
  const expWon = n => (n ? n.toLocaleString('en-US') + '원' : '0원');

  function expOpen(id) {
    if (gated('draftPay')) return;
    const p = R.pendingPayments(Object.values(patLoad().docs)).find(x => x.id === id);
    if (!p) { toast('대상 문서를 찾지 못했습니다. 지급 문서 화면을 다시 열어 주세요.'); return; }
    const selected = S.expSelectedCard && S.expSelectedCard.owner === (typeof currentKey !== 'undefined' ? currentKey : '') ? S.expSelectedCard.card : null;
    S.expSelectedCard = null;
    S.exp = {p, planned: p.amount || 0, cards: [selected ? {...selected} : blankCard()], transfers: [], res: null, stage: 'edit', selectedEvidence: !!selected};
    // 창을 닫으면 그만둠. 다만 복사할 값까지 준비했으면 결의서를 실제로 썼는지 알 수 없으므로 미확인. 자동 작성 중(running)에는 그쪽이 결과를 적는다.
    const e = S.exp;
    e.end = typeof usageTask === 'function' ? usageTask('expense', () => (S.exp === e || e.running ? '' : e.ready ? 'unsure' : 'quit')) : () => {};
    S.paletteOpen = true;
    expRender();
  }
  function expSync() {
    const e = S.exp, root_ = $('#expForm');
    if (!e || !root_) return;
    if ($('#overlay')?.firstElementChild?.dataset?.touched === '1') e.touched = true; // 다시 그려도 '적던 내용 있음'을 잇는다
    for (const inp of root_.querySelectorAll('[data-f]')) {
      const [kind, i, k] = inp.dataset.f.split('.');
      if (kind === 'planned') { e.planned = inp.value; continue; }
      if (e[kind] && e[kind][+i]) e[kind][+i][k] = inp.value;
    }
  }
  const expField = (kind, i, k, label, val, ph = '', w = '') => `<label style="display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--muted);${w}">${label}<input class="inp" data-f="${kind}.${i}.${k}" value="${esc(val)}" placeholder="${esc(ph)}" inputmode="${k === 'amount' || k === 'date' || k === 'account' ? 'numeric' : 'text'}" style="height:34px"></label>`;
  // 후보 자료: 이 창에서 읽은 최근 3개월(S.exp.evid)이 먼저, 없으면 카드·세금계산서 화면이 읽어 둔 자료. 화면 자료는 바꾸지 않는다.
  function expSource(kind) {
    const src = kind === 'card' ? (typeof cduSyncOwner === 'function' && cduSyncOwner() && typeof CDU === 'object' ? CDU : null) : (typeof etxSyncOwner === 'function' && etxSyncOwner() && typeof ETX === 'object' ? ETX : null);
    if (!src) return null;
    const own = S.exp && S.exp.evid && S.exp.evid[kind], d = own && own.owner === src.owner ? own.data : src.data;
    return d && Array.isArray(d.rows) ? d : null;
  }
  const expOpenCards = () => { const d = expSource('card'); return d ? R.cduOpenPays(d.rows) : []; };
  const expOpenEtax = () => { const d = expSource('etax'); return d ? R.etxOpenRows(d.rows).filter(r => Number(r.sum) > 0) : []; };
  const expSpan = d => d && d.from && d.to ? `${R.cduDash(d.from)}~${R.cduDash(d.to)}` : '';
  // 후보 목록 앞뒤: 조회 기간을 제목에 보이고, 최근 3개월을 다 읽지 않은 자료면 다시 찾는 단추를 둔다. 0건이면 기간과 함께 알린다.
  function expEvidence(kind, what, rows, chip) {
    const d = expSource(kind), p = R.cduPeriod('m3', new Date()), full = !!d && d.from <= p.from && d.to >= p.to, span = expSpan(d);
    const load = label => `<button class="btn sm ghost" data-act="expLoadEvidence" data-kind="${kind}">${label}</button>`;
    if (rows.length) return expPick(kind, `결의 전 ${what}${span ? `(${span})` : ''}`, rows, chip) + (full ? '' : load('최근 3개월에서 찾기'));
    return full ? `<div class="muted" role="status">결의 전 증빙이 없습니다(${span} 조회). ${load('다시 불러오기')}</div>` : load(`결의 전 ${kind === 'card' ? '카드' : what} 불러오기`);
  }
  // 불러올 증빙은 12건씩 보이고, 남은 건수와 [더 보기]를 함께 둔다.
  const EXP_PAGE = 12;
  const expPick = (kind, title, rows, chip) => {
    const n = Math.min(rows.length, (S.exp.shown && S.exp.shown[kind]) || EXP_PAGE), left = rows.length - n;
    return `<details class="u-m-6px-0" data-exp-pick="${kind}"${n > EXP_PAGE ? ' open' : ''}><summary class="muted u-cursor-pointer u-fs-13px">${title}에서 불러오기 (${rows.length}건${left ? ` 중 ${n}건 표시` : ''})</summary><div class="u-d-flex u-flex-wrap-wrap u-gap-6px u-mt-6px">${rows.slice(0, n).map(chip).join('')}${left ? `<button class="btn sm ghost" data-act="expMore" data-kind="${kind}">더 보기 (${left}건 남음)</button>` : ''}</div></details>`;
  };
  function expMore(kind) {
    expSync();
    const e = S.exp;
    if (!e) return;
    const from = (e.shown && e.shown[kind]) || EXP_PAGE;
    e.shown = {...e.shown, [kind]: from + EXP_PAGE};
    expRender();
    $('#overlay').querySelectorAll(`[data-exp-pick="${kind}"] .chip`)[from]?.focus(); // 새로 나온 첫 건으로
  }
  function expImportCard(idx) {
    expSync();
    const e = S.exp, r = expOpenCards()[+idx];
    if (e && e.picks && e.picks.card[+idx] !== r) { expRender(); toast('목록이 새로 바뀌었습니다. 다시 골라 주세요.'); return; } // 화면에 보인 것과 다른 증빙을 넣지 않는다
    if (!e || !r) return;
    const row = {date: String(r.date || '').replace(/\D/g, ''), merchant: r.place || '', amount: String(r.amount || ''), approval: r.approvalNo || ''};
    const emptyIdx = e.cards.findIndex(c => !c.date && !c.merchant && !c.amount && !c.approval);
    if (emptyIdx >= 0) e.cards[emptyIdx] = row; else e.cards.push(row);
    e.touched = true; e.res = null; expRender();
    toast(`카드 내역(${r.place})을 불러왔습니다.`);
  }
  function expImportEtax(idx) {
    expSync();
    const e = S.exp, r = expOpenEtax()[+idx];
    if (e && e.picks && e.picks.etax[+idx] !== r) { expRender(); toast('목록이 새로 바뀌었습니다. 다시 골라 주세요.'); return; } // 화면에 보인 것과 다른 증빙을 넣지 않는다
    if (!e || !r) return;
    const available = r.status === 'partial' ? Number(r.balance) : Number(r.sum);
    if (!Number.isSafeInteger(available) || available <= 0 || (r.status === 'partial' && (!Number.isSafeInteger(Number(r.sum)) || available > Number(r.sum)))) { toast('남은 결의 가능 금액을 확인할 수 없어 불러오지 않았습니다.'); return; }
    const row = {payee: r.supplier || '', bank: '', account: '', amount: String(available), date: String(r.date || '').replace(/\D/g, ''), memo: r.item || ''};
    const emptyIdx = e.transfers.findIndex(t => !t.payee && !t.amount && !t.account);
    if (emptyIdx >= 0) e.transfers[emptyIdx] = row; else e.transfers.push(row);
    e.touched = true; e.res = null; expRender();
    toast(`세금계산서(${r.supplier})를 불러왔습니다. 은행·계좌번호를 입력하세요.`);
  }
  async function expLoadEvidence(kind) {
    expSync();
    const p = R.cduPeriod('m3', new Date()), owner = typeof currentKey !== 'undefined' ? currentKey : '', session = S.exp, mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const stillOpen = () => S.exp === session && (typeof currentKey === 'undefined' || currentKey === owner) && (typeof overlayLive !== 'function' || overlayLive(mark));
    const keep = data => { session.evid = {...session.evid, [kind]: {owner, data: {from: p.from, to: p.to, ...data}}}; };
    try {
      if (kind === 'card' && typeof GW === 'object' && GW && typeof GW.cardUsage === 'function') {
        if (typeof cduSyncOwner !== 'function' || !cduSyncOwner()) return;
        const d = await GW.cardUsage({from: p.from, to: p.to, state: 'all'});
        if (!stillOpen() || !cduSyncOwner() || CDU.owner !== owner) return;
        keep(d);
      } else if (kind === 'etax' && typeof GW === 'object' && GW && typeof GW.etaxInvoices === 'function') {
        if (typeof etxSyncOwner !== 'function' || !etxSyncOwner()) return;
        const d = await GW.etaxInvoices({from: p.from, to: p.to, state: 'all'});
        if (!stillOpen() || !etxSyncOwner() || ETX.owner !== owner) return;
        keep(d);
      } else { toast('그룹웨어 연결에 이 증빙 조회가 없습니다. 그룹웨어를 새로고침한 뒤 다시 열어 주세요.'); return; }
      if (!stillOpen()) return;
      expSync(); expRender(); // 읽는 동안 적은 내용을 지키고 다시 그린다
      if (!(kind === 'card' ? expOpenCards() : expOpenEtax()).length) toast(`결의 전 증빙이 없습니다(${expSpan(expSource(kind))} 조회).`);
    } catch (err) { if (stillOpen()) toast('증빙 내역을 조회하지 못했습니다: ' + String((err && err.message) || err).slice(0, 80)); }
  }
  function expRender() {
    const e = S.exp;
    if (!e) return;
    const p = e.p;
    const oc = expOpenCards(), oe = expOpenEtax();
    e.picks = {card: oc, etax: oe};
    const cardPick = expEvidence('card', '법인카드', oc, (r, i) => `<button class="chip" data-act="expImportCard" data-i="${i}">${esc(R.cduDayLabel(r.date))} ${esc(r.place)} · ${expWon(r.amount)}${r.returned ? ' · 회수됨' : ''}</button>`);
    const etaxPick = expEvidence('etax', '세금계산서', oe, (r, i) => `<button class="chip" data-act="expImportEtax" data-i="${i}">${esc(R.cduDayLabel(r.date))} ${esc(r.supplier)} · ${r.status === 'partial' ? `총액 ${expWon(r.sum)} · 미결의 ${expWon(Number(r.balance))}` : expWon(r.sum)}</button>`);
    const cards = e.cards.map((r, i) => `<div class="box" style="margin:8px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">${expField('cards', i, 'date', '사용일', r.date, '20261105', 'width:110px')}${expField('cards', i, 'merchant', '가맹점(사용처)', r.merchant, '', 'flex:1;min-width:140px')}${expField('cards', i, 'amount', '금액(원)', r.amount, '120000', 'width:120px')}${expField('cards', i, 'approval', '승인번호', r.approval, '선택', 'width:110px')}<button class="btn sm danger ghost" data-act="expDel" data-kind="cards" data-i="${i}" aria-label="카드 내역 삭제">${ic('x')}</button></div>`).join('');
    const trans = e.transfers.map((r, i) => `<div class="box" style="margin:8px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">${expField('transfers', i, 'payee', '받는 사람·업체', r.payee, '', 'flex:1;min-width:130px')}${expField('transfers', i, 'bank', '은행', r.bank, '', 'width:90px')}${expField('transfers', i, 'account', '계좌번호', r.account, '', 'width:170px')}${expField('transfers', i, 'amount', '금액(원)', r.amount, '', 'width:120px')}${expField('transfers', i, 'date', '이체일', r.date, '20261106', 'width:110px')}${expField('transfers', i, 'memo', '적요', r.memo, '선택', 'flex:1;min-width:110px')}<button class="btn sm danger ghost" data-act="expDel" data-kind="transfers" data-i="${i}" aria-label="이체 내역 삭제">${ic('x')}</button></div>`).join('');
    let result = '';
    if (e.res) {
      const r = e.res;
      result = `<div class="box ${r.ok ? 'tip' : 'warn'} u-mt-12px"><b>${r.ok ? '입력 내용이 건의·품의와 맞습니다' : '고쳐야 할 내용이 있습니다'}</b> <span class="muted">합계 ${expWon(r.total)} (카드 ${expWon(r.cardTotal)} · 이체 ${expWon(r.transTotal)})${r.planned ? ' / 건의·품의 ' + expWon(r.planned) : ''}</span>
        ${r.errors.map(x => `<div class="u-c-var-hi">✗ ${esc(x)}</div>`).join('')}${r.warns.map(x => `<div class="muted">! ${esc(x)}</div>`).join('')}
        ${r.ok ? `<div class="acts"><button class="btn primary" data-act="expGo">맞습니다. 이 내용으로 지출 준비</button></div><div class="muted u-fs-12px u-mt-4px">이 단계에서는 그룹웨어에 아무것도 올리지 않습니다. 확인된 값을 복사하거나 기록기로 넘길 수 있게 정리만 합니다.</div>` : ''}</div>`;
    }
    $('#overlay').innerHTML = expShell(`<h2 class="u-m-0-0-4px u-fs-18px">지출 내역 확인</h2>
      <div class="muted u-mb-10px">${esc(p.kind)}: <b class="u-c-var-fg">${esc(p.title)}</b> (${esc(p.docNo)})<br>${e.selectedEvidence ? '선택한 카드 내역을 불러왔습니다. 이 문서와 증빙이 같은 업무인지 직접 확인하세요. ' : ''}실제로 얼마를 어떻게 썼는지 먼저 입력하세요. 건의·품의 금액과 대조한 뒤에만 다음 단계로 갑니다.</div>
      <div id="expForm">
      <label class="u-d-flex u-gap-8px u-ai-center u-mb-6px">건의·품의 금액(원) <input class="inp" data-f="planned.0.v" value="${e.planned || ''}" style="height:34px;width:150px" inputmode="numeric" placeholder="${p.amount ? '' : '문서에서 읽지 못함: 직접 입력'}">${e.planned ? `<span class="muted">${esc(R.moneyKo(e.planned))}</span>` : ''}</label>
      <h3 class="u-m-14px-0-4px">법인카드 사용 내역</h3>${cardPick}${cards || '<div class="muted">없음</div>'}<button class="btn sm" data-act="expAdd" data-kind="cards">${ic('plus')}카드 내역 추가</button>
      <h3 style="margin:16px 0 4px">계좌이체 내역</h3>${etaxPick}${trans || '<div class="muted">없음</div>'}<button class="btn sm" data-act="expAdd" data-kind="transfers">${ic('plus')}계좌이체 추가</button>
      </div>
      <div class="acts u-mt-16px"><button class="btn primary" data-act="expCheck">내용 확인하기</button><button class="btn ghost" data-act="expClose">취소</button></div>${result}`);
    if (e.touched && $('#overlay').firstElementChild) $('#overlay').firstElementChild.dataset.touched = '1';
  }
  function expCheck() {
    expSync();
    const e = S.exp;
    if (!e) return;
    e.res = R.checkPaymentEntry({cards: e.cards, transfers: e.transfers}, e.planned);
    expRender();
  }
  function expGo() {
    expSync();
    const e = S.exp;
    const res = R.checkPaymentEntry({cards: e.cards, transfers: e.transfers}, e.planned);
    if (!res.ok) { e.res = res; expRender(); return; }
    const p = e.p;
    const cardLines = res.cards.map(r => `${r.date.replace(/\D/g, '').replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')} ${r.merchant} ${expWon(R.parseWon(r.amount))}${r.approval ? ' (승인 ' + r.approval + ')' : ''}`);
    const transLines = res.trans.map(r => `${r.payee} ${r.bank} ${r.account} ${expWon(R.parseWon(r.amount))}${r.date ? ' ' + r.date : ''}${r.memo ? ' ' + r.memo : ''}`);
    // 저장하는 기록에는 계좌번호 전체를 남기지 않는다
    logActionRecord({command: `지출 내역 확인: ${p.expenseTitle}`, type: '지출', target: p.docNo, summary: `${p.kind} ${p.docNo}에 대해 카드 ${res.cards.length}건·이체 ${res.trans.length}건, 합계 ${expWon(res.total)}를 사용자가 확인했습니다.`,
      steps: [...res.cards.map(r => `카드 ${r.merchant} ${expWon(R.parseWon(r.amount))}`), ...res.trans.map(r => `이체 ${r.payee} ${r.bank} ${R.maskAccount(r.account)} ${expWon(R.parseWon(r.amount))}`)], verified: true});
    e.ready = {res, cardLines, transLines};
    // 결의서입력 화면 위에 복사 막대로 남긴다(창을 닫아도 값이 사라지지 않게)
    S.expBar = {title: p.expenseTitle, items: [['제목', p.expenseTitle], ['참조문서', p.ref || p.docNo], ['금액', String(res.total)], ['금액(한글)', R.moneyKo(res.total)], ...cardLines.map((l, i) => [`카드${cardLines.length > 1 ? i + 1 : ''}`, l]), ...transLines.map((l, i) => [`이체${transLines.length > 1 ? i + 1 : ''}`, l])].filter(x => x[1])};
    const cp = (label, v) => v ? `<button class="btn sm" data-act="copy" data-v="${esc(v)}">${esc(label)} 복사</button>` : '';
    const allSummary = [`제목: ${p.expenseTitle}`, `참조문서: ${p.ref || p.docNo}`, `기록물철: ${p.binder}`, `금액: ${expWon(res.total)} (${R.moneyKo(res.total)})`, ...cardLines.map(l => `카드: ${l}`), ...transLines.map(l => `이체: ${l}`)].join('\n');
    $('#overlay').innerHTML = expShell(`<h2 class="u-m-0-0-4px u-fs-18px">지출결의서 준비 완료</h2>
      <div class="box tip"><b>${esc(p.expenseTitle)}</b><div class="muted u-mt-4px">양식: ${esc(p.expenseForm)} · 참조문서: ${esc(p.ref || p.docNo)} · 기록물철: ${esc(p.binder)}</div><div class="muted">선행 문서와 카드·이체 복사용 내역을 준비한 상태입니다. 그룹웨어 결의서에 참조문서·증빙이 자동으로 연결된 것은 아닙니다.</div>
      <div class="u-mt-6px">합계 <b>${expWon(res.total)}</b> (${esc(R.moneyKo(res.total))}) ${res.planned ? `· 건의·품의 ${expWon(res.planned)}${res.diff < 0 ? ` · 잔액 ${expWon(-res.diff)}` : ' · 일치'}` : ''}</div></div>
      <div class="box u-mt-10px u-fs-13px"><b>결의서입력 체크리스트</b>: ① 결의서입력 화면에서 사업·세목·채주 선택 → ② 아래 복사 막대/버튼으로 제목·적요·금액 붙여넣기 → ③ 증빙 첨부 후 직접 상신</div>
      <h3>복사해서 지출결의서에 붙여넣기</h3>
      <div class="acts u-mt-0">${cp('전체 요약', allSummary)}${cp('제목', p.expenseTitle)}${cp('참조문서', p.ref || p.docNo)}${cp('금액(한글)', R.moneyKo(res.total))}${cp('카드 내역 전체', cardLines.join('\n'))}${cp('이체 내역 전체', transLines.join('\n'))}</div>
      ${cardLines.length ? `<h3>카드</h3>${cardLines.map(l => `<div class="trow"><span>${esc(l)}</span><button class="btn sm ghost" data-act="copy" data-v="${esc(l)}">복사</button></div>`).join('')}` : ''}
      ${transLines.length ? `<h3>계좌이체</h3>${transLines.map((l, ti) => `<div class="trow"><span>${esc(res.trans[ti].payee + ' ' + res.trans[ti].bank + ' ' + R.maskAccount(res.trans[ti].account) + ' ' + expWon(R.parseWon(res.trans[ti].amount)) + (res.trans[ti].date ? ' ' + res.trans[ti].date : '') + (res.trans[ti].memo ? ' ' + res.trans[ti].memo : ''))}</span><button class="btn sm ghost" data-act="copy" data-v="${esc(l)}">복사</button></div>`).join('')}` : ''}
      <div class="acts u-mt-14px">${typeof expAutoStart === 'function' && res.cards.length ? `<button class="btn primary" data-act="expAutoStart">${ic('play')}결의서 자동 작성 (결재 직전까지)</button>` : ''}<button class="btn${res.cards.length ? '' : ' primary'}" data-act="openUrl" data-url="${esc(GW.links.route(GW.routes.expenseEntry))}" data-title="결의서입력 (예산집행)">${ic('ext')}결의서입력 화면 열기 (복사 막대 유지)</button><button class="btn" data-act="openRec">${ic('play')}기록기로 입력 기록·재생</button><button class="btn ghost" data-act="expClose">닫기</button></div>
      <div class="muted u-fs-12px u-mt-8px">상신·결재는 하지 않습니다. 계좌번호는 화면에서만 가리고 복사에는 전체가 들어가며, 저장되는 기록에는 끝 4자리만 남습니다.</div>`);
  }
  function expAdd(kind) { expSync(); if (S.exp) { S.exp[kind].push(kind === 'cards' ? blankCard() : blankTrans()); S.exp.res = null; expRender(); } }
  function expDel(kind, i) { expSync(); if (S.exp && S.exp[kind]) { S.exp[kind].splice(i, 1); S.exp.touched = true; S.exp.res = null; expRender(); } }
  function expClose() { S.exp = null; closeOverlay(); }
