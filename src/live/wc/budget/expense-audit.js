// GW 비서 · 지출 점검 보고 (v1.77)
// 지출결의서와 관련해 사용자가 먼저 판단할 일을 모아 보여 준다(사용자 요청 2026-12-06: "파악하여 보고하면 내가 먼저 판단"). 읽기만 한다.
// 판정은 R.exaReport(card-usage.mjs). 자료: 학습한 결재 문서(patLoad), 결의 전 카드(GW.cardUsage), 세금계산서 미결의(GW.etaxInvoices), 내 결의서(GW.expenseList), 상신 문서 상태(GW.submittedRange).
// 결과는 계정별로 저장해 홈 예산 카드와 아침 브리핑에 건수로 보이고, 30분마다 3시간이 지났으면 다시 확인한다. 숨긴 항목은 'expAuditIgnore'.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const EXA_IGN = 'expAuditIgnore', EXA_LAST = 'expAuditLast';
  let exaCur = null, exaBusy = null;
  const exaYmd = n => new Date(Date.now() + 9 * 3600000 - n * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
  async function exaLoad() {
    if (exaBusy) return exaBusy;
    const owner = currentKey;
    exaBusy = (async () => {
      const errs = [], safe = (p, what) => p.catch(e => { errs.push(`${what}: ${String((e && e.message) || e).slice(0, 60)}`); return null; });
      const from = R.cduBackFrom(new Date());
      const [cd, ex, sb, et, led] = await Promise.all([
        safe(GW.cardUsage({from, to: exaYmd(0), state: 'all'}), '카드'),
        typeof GW.expenseList === 'function' ? safe(GW.expenseList({from: exaYmd(240), to: exaYmd(0)}), '결의서') : null,
        typeof GW.submittedRange === 'function' ? safe(GW.submittedRange({days: 160, size: 1000}), '상신 문서') : null,
        typeof GW.etaxInvoices === 'function' ? safe(GW.etaxInvoices({from, to: exaYmd(0), state: 'all'}), '세금계산서') : safe(Promise.reject(new Error('조회 없음')), '세금계산서'),
        typeof evidenceLedger === 'function' ? evidenceLedger() : null]);
      if (owner !== currentKey) return null;
      const docs = Object.values(patLoad().docs), sub = sb ? (sb.docs || sb.list || (Array.isArray(sb) ? sb : [])) : [];
      const settled = led && typeof R.evidenceSettled === 'function' ? R.evidenceSettled([...(cd ? cd.rows : []), ...(et ? et.rows : [])], led) : null;
      const rep = R.exaReport({settled, pending: R.pendingPayments(docs), docs, cards: cd ? cd.rows : [], cardsRead: !!cd, invoices: et ? et.rows : null, expenses: ex || [], submitted: sub, ignore: store.get(EXA_IGN, []), today: exaYmd(0)});
      const dl = typeof bmDeadline === 'function' ? bmDeadline() : null;
      const late = R.evidenceLateNote([...R.cduUnsettled(cd ? cd.rows : []), ...R.etxOpenRows(et ? et.rows : [])].filter(r => !(settled && settled.has(r))), {phase: dl ? dl.phase : '', now: new Date()});
      exaCur = {rep, errs, late, from, ledger: !!led, docs: docs.length, at: Date.now()};
      store.set(EXA_LAST, {at: exaCur.at, decide: rep.decide, todo: rep.todo, err: errs.length});
      return exaCur;
    })().finally(() => { exaBusy = null; });
    return exaBusy;
  }
  // 홈·브리핑용 마지막 점검 건수(없으면 null)
  // 홈 화면이 이 조각보다 먼저 그려질 수 있어(함수는 끌어올려지지만 const 는 아직 없음) 저장 키를 글자로 쓴다.
  function exaHomeCount() { const l = store.get('expAuditLast', null); return l && Date.now() - l.at < 86400000 ? {...l, note: l.err ? ` · 조회하지 못한 자료 ${l.err}개` : ''} : null; }
  const exaTimer = setInterval(() => { const l = store.get(EXA_LAST, null); if (document.visibilityState === 'visible' && typeof currentKey !== 'undefined' && currentKey && (!l || Date.now() - l.at > 3 * 3600000)) exaLoad().then(() => { if (typeof homePartialRefresh === 'function') homePartialRefresh(); }).catch(() => {}); }, 1800000);
  const exaShell = b => `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(760px,96vw);padding:22px 24px;max-height:90vh;overflow:auto" role="dialog" aria-label="지출 점검"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2 class="u-m-0-0-4px u-fs-18px">지출 점검</h2>${b}</div></div>`;
  async function expAuditOpen() {
    if (gated('draftPay')) return;
    S.paletteOpen = true;
    $('#overlay').innerHTML = exaShell('<div class="muted" role="status"><span class="spin"></span> 건의·품의, 결의 전 카드·세금계산서, 결의서를 확인하는 중…</div>');
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const r = await exaLoad().catch(e => ({err: e}));
    if (typeof homePartialRefresh === 'function') homePartialRefresh(); // 홈에 남은 이전 건수도 새 결과로 바꾼다
    if (typeof overlayLive === 'function' && !overlayLive(mark)) return;
    exaRender(r);
  }
  const exaEtaxText = e => e ? `${e.settled ? '결의를 찾지 못한' : '결의 전'} 세금계산서 ${e.count}건${e.count ? ` · 미결의 ${won(e.amount)}원` : ''}${e.settled ? ` · 같은 금액의 결의가 있는 ${e.settled}건 제외` : ''}` : '결의 전 세금계산서 미확인';
  // 대조할 건의·품의가 없으면 '대조했습니다'라고 하지 않는다
  const exaNoDocs = r => r.docs ? '결의서를 쓸 차례인 건의·품의 문서가 0건이라 카드와 대조하지 못했습니다' : '읽어 둔 건의·품의 문서가 0건이라 카드와 대조하지 못했습니다. [지출결의 준비]를 열면 문서를 읽습니다';
  function exaRender(r) {
    if (!r || r.err || !r.rep) { $('#overlay').innerHTML = exaShell(`<div class="box warn">자료를 조회하지 못했습니다. ${esc(String((r && r.err && r.err.message) || '계정이 바뀌었습니다'))}</div>`); return; }
    const {rep, errs} = r, kw = {superseded: '대체된 건의', duplicate: '중복 의심', candidate: '카드 후보', card: '이어지지 않은 카드', ready: '작성 가능', pending: '결의서 없음', unread: '카드 미확인', stuck: '상신 전 결의서'};
    const head = x => x.doc ? `${x.doc.title}` : x.card ? `${R.cduDayLabel(x.card.date)} ${x.card.merchant} ${expWon(Number(x.card.amount))}` : `${x.exp.title} (${exaDash8(x.exp.date)} 순번 ${x.exp.seq})`;
    const btn = (act, k, label, cls = '') => `<button class="btn sm ${cls}" data-act="${act}" data-k="${esc(k)}">${label}</button>`;
    const acts = x => (x.type === 'card' ? btn('exaPick', x.key, '건의·품의 고르기', 'primary') : x.type === 'stuck' ? `<button class="btn sm primary" data-act="openUrl" data-url="${esc(GW.links.route(GW.routes.expenseEntry))}" data-title="결의서입력 (예산집행)">${ic('ext')}결의서입력 열기</button>` : btn('exaWrite', x.key, x.card ? '이 카드로 결의서 작성' : x.type === 'pending' ? '지출 내역 입력' : '그래도 결의서 작성', x.type === 'ready' || x.type === 'candidate' ? 'primary' : '')) + btn('exaHide', x.key, x.type === 'card' ? '해당 없음·숨기기' : '숨기기', 'ghost');
    const row = x => `<div class="box u-m-6px-0"><span class="bdg tag">${esc(kw[x.type] || x.type)}</span> <b>${esc(head(x))}</b>${x.doc && x.doc.docNo ? ` <span class="muted">${esc(x.doc.docNo)}</span>` : ''}<div class="muted" style="font-size:13px;margin:3px 0">${esc(x.why)}</div><div class="acts u-mt-4px">${acts(x)}</div></div>`;
    const sec = (lv, t) => { const l = rep.items.filter(x => x.level === lv); return l.length ? `<div class="sec"><div class="sh">${t} <span class="muted">(${l.length}건)</span></div>${l.map(row).join('')}</div>` : ''; };
    const body = rep.items.length ? sec('decide', '우선 검토할 일') + sec('todo', '즉시 처리 가능') + sec('wait', '대기 업무') : errs.length ? '<div class="box warn">조회하지 못한 자료가 있어 처리할 일이 더 있는지 확인하지 못했습니다. [다시 확인]을 눌러 주세요.</div>' : rep.compared && !(rep.etax && rep.etax.count) ? '<div class="box tip">판단하거나 처리할 지출결의 일이 없습니다.</div>' : '';
    const done = rep.done && rep.done.length ? `<details class="box u-m-6px-0"><summary><b>같은 금액의 결의가 있는 카드 ${rep.done.length}건</b> <span class="muted">증빙만 연결되지 않은 것으로 보입니다</span></summary>${rep.done.map(x => `<div class="u-m-6px-0">${esc(R.cduDayLabel(x.card.date))} ${esc(x.card.merchant)} <b>${esc(expWon(Number(x.card.amount)))}</b><div class="muted">결의 ${esc(R.cduDayLabel(x.ledger.date))} ${esc(x.ledger.desc || '적요 없음')}</div></div>`).join('')}</details>` : '';
    const etax = `<div class="box ${rep.etax ? '' : 'warn'} u-m-6px-0"><b>${esc(exaEtaxText(rep.etax))}</b>${rep.etax ? rep.etax.oldest ? ` · 가장 오래된 건 ${esc(R.cduDayLabel(rep.etax.oldest))}` : '' : ' · 자료를 조회하지 못했습니다. [다시 확인]을 눌러 주세요.'}${rep.etax && !rep.etax.count ? '' : `<div class="acts u-mt-4px">${btn('exaEtax', '', '세금계산서 보기')}</div>`}</div>`;
    const lead = !rep.compared ? `${exaNoDocs(r)}. ${esc(R.cduDash(r.from))}부터 결의 전 카드(부서 공용 카드 포함), 세금계산서, 내 결의서만 ${errs.length ? '모으려 했지만 일부를 읽지 못했습니다' : '모았습니다'}` : `결재 완료된 건의·품의, ${esc(R.cduDash(r.from))}부터 결의 전 카드(부서 공용 카드 포함), 내 결의서를 ${errs.length ? '대조하려 했지만 일부를 읽지 못했습니다' : '대조했습니다'}. 세금계산서는 결의 전 건수와 미결의 금액만 확인합니다`;
    $('#overlay').innerHTML = exaShell(`<div class="muted u-mb-8px">${lead}. 취소된 결제는 뺐습니다. ${r.ledger ? '결의 원장에 같은 금액의 결의가 있는 카드는 따로 모았습니다.' : '결의 원장을 조회하지 못해 이미 결의한 건이 섞여 있을 수 있습니다.'} 결의서는 직접 고른 건만 만듭니다.</div>${errs.length ? `<div class="box warn">조회하지 못한 자료: ${esc(errs.join(' / '))}</div>` : ''}${r.late ? `<div class="box warn" role="status">${esc(r.late)}</div>` : ''}${etax}${body}${done}<div class="acts u-mt-10px">${btn('exaRefresh', '', '다시 확인')}${rep.hidden ? btn('exaUnhide', '', `숨긴 ${rep.hidden}건 다시 보기`, 'ghost') : ''}</div>`);
  }
  const exaDash8 = s => `${String(s).slice(4, 6)}/${String(s).slice(6, 8)}`;
  const exaItem = k => exaCur && exaCur.rep.items.find(x => x.key === k);
  function exaWrite(k) { const x = exaItem(k); if (!x || !x.doc) return; S.expSelectedCard = x.card ? {owner: currentKey, card: {...x.card}} : null; expOpen(x.doc.id); }
  function exaPick(k) { const x = exaItem(k); if (!x || !x.card) return; openPaymentHub(false, {owner: currentKey, card: {...x.card}}); }
  HOME_ACTS.exaEtax = () => { closeOverlay(); etxSyncOwner(); etxShowOpen(); if (go('budget') !== false) { budgetSetMode('etax'); renderMain(); } };
  function exaHide(k) { const l = store.get(EXA_IGN, []); if (!l.includes(k)) store.set(EXA_IGN, [...l, k].slice(-200)); if (exaCur) { exaCur.rep.items = exaCur.rep.items.filter(x => x.key !== k); exaCur.rep.hidden++; exaRender(exaCur); } toast('숨겼습니다. 아래 “숨긴 항목 다시 보기”로 되돌릴 수 있습니다.'); }
  async function exaUnhide() { store.set(EXA_IGN, []); exaCur = null; await expAuditOpen(); }
  // 비서 대화: "지출 점검해줘", "결의서 쓸 차례인 거 있어?"
  if (typeof chatRegisterTool === 'function') chatRegisterTool({
    name: 'get_expense_audit', label: '지출 점검', kind: 'read',
    description: '지출결의서와 관련해 우선 검토할 일(대체된 건의, 같은 이름 결의서가 이미 있는 품의, 금액이 비슷한 카드, 건의·품의와 이어지지 않은 결의 전 카드)과 바로 작성할 수 있는 결의서(결의 전 카드와 금액이 같은 건의·품의), 결의 전 세금계산서의 건수와 미결의 금액을 알려준다. 결의서는 작성하지 않는다.',
    params: {type: 'object', properties: {}},
    run: async () => {
      const r = await exaLoad().catch(() => null);
      if (!r) return {ok: false, text: '지출 점검 자료를 조회하지 못했습니다.', llm: '지출 점검 자료를 조회하지 못했습니다.', data: {}, cards: []};
      const {rep} = r, main = rep.items.length ? `지출 점검: 우선 검토할 일 ${rep.decide}건, 즉시 처리 가능 ${rep.todo}건${r.errs.length ? ` (조회하지 못한 자료 ${r.errs.length}개)` : ''}.` : r.errs.length ? `지출 점검 자료 ${r.errs.length}개를 읽지 못해 처리할 일이 있는지 확인하지 못했습니다(${r.errs.join(' / ').slice(0, 120)}).` : rep.compared ? '건의·품의와 카드, 내 결의서 가운데 판단하거나 처리할 일이 없습니다.' : `${exaNoDocs(r)}.`;
      const text = `${main} ${rep.items.length && !rep.compared ? exaNoDocs(r) + '. ' : ''}${exaEtaxText(rep.etax)}(${R.cduDash(r.from)}부터).${rep.done && rep.done.length ? ` 같은 금액의 결의가 있는 카드 ${rep.done.length}건은 뺐습니다.` : ''}${r.late ? ' ' + r.late : ''}`;
      return {ok: true, text, llm: text, data: {decide: rep.decide, todo: rep.todo, compared: rep.compared, etax: rep.etax}, cards: [...(rep.items.length ? [{type: 'list', title: '지출 점검', items: rep.items.slice(0, 6).map(x => ({title: x.doc ? x.doc.title : x.card ? `${x.card.merchant} ${expWon(Number(x.card.amount))}` : x.exp.title, sub: x.why, tone: x.level === 'decide' ? 'todo' : 'info'})), more: Math.max(0, rep.items.length - 6)}] : []), {type: 'nav', label: '지출 점검 열기', view: 'budget', v: 'audit'}]};
    },
  });
