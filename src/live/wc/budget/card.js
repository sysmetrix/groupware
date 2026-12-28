// GW 비서 · 예산 집행 > 카드 사용내역 (v1.21)
// 지출결의서 채주정보의 [카드승인내역] 창과 같은 자료를 결의를 쓰기 전에 미리 본다. 읽기만 하고, 결의에 넣는 일은 그룹웨어 결의서에서 한다.
// 자료: GW.cardUsage() (수집기). 거르기·합계: R.cduView (card-usage.mjs).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const CDU = {period: 'month', from: '', to: '', state: 'open', card: '', q: '', data: null, busy: false, err: '', seq: 0};
  function cduSyncOwner() {
    const owner = typeof currentKey === 'undefined' ? '' : currentKey;
    const valid = typeof getUserKey !== 'function' || getUserKey() === owner;
    if (!valid || CDU.owner !== owner) {
      CDU.owner = valid ? owner : null; CDU.data = null; CDU.busy = false; CDU.err = ''; CDU.warn = ''; CDU.card = ''; CDU.q = ''; CDU.back = null; CDU.seq++;
    }
    return valid;
  }
  const cduRange = () => R.cduPeriod(CDU.period, new Date(), {from: CDU.from, to: CDU.to});
  async function cduLoad(inRender) {
    if (!cduSyncOwner()) return;
    const owner = CDU.owner;
    if (!GW.cardUsage) { CDU.err = '이 화면의 그룹웨어 연결에 카드 사용내역 조회가 없습니다. 그룹웨어를 새로고침한 뒤 다시 열어 주세요.'; if (!inRender && S.view === 'budget') renderMain(); return; }
    const p = cduRange(), seq = ++CDU.seq;
    CDU.busy = true; CDU.err = '';
    if (!inRender && S.view === 'budget') renderMain();
    try {
      const d = await GW.cardUsage({from: p.from, to: p.to, state: 'all'});
      if (!cduSyncOwner() || CDU.owner !== owner || seq !== CDU.seq) return;
      CDU.data = d;
      const ck = typeof contractNote === 'function' ? contractNote('cardUsage', d) : typeof R.contractCheckOnDemand === 'function' ? R.contractCheckOnDemand('cardUsage', d) : {ok: true};
      CDU.warn = ck.ok ? '' : (typeof R.contractMessage === 'function' ? R.contractMessage(ck) : '');
      if (CDU.card && !d.rows.some(r => r.card === CDU.card)) CDU.card = '';
    } catch (e) {
      if (!cduSyncOwner() || CDU.owner !== owner || seq !== CDU.seq) return;
      CDU.err = String((e && e.message) || e).slice(0, 160); CDU.data = null;
      if (typeof logError === 'function') logError('card.load', CDU.err);
    } finally {
      if (cduSyncOwner() && CDU.owner === owner && seq === CDU.seq) { CDU.busy = false; if (S.view === 'budget' && typeof budgetMode === 'function' && budgetMode() === 'card') renderMain(); }
    }
  }
  // 결의 전 증빙과 견줄 결의 원장(전 사업). 계정별로 10분 보관하고, 읽지 못하면 null(견주지 않은 것으로 보인다).
  const EVL = {owner: '', at: 0, rows: null, wait: null};
  function evidenceLedger() {
    const owner = currentKey; if (EVL.owner !== owner) Object.assign(EVL, {owner, at: 0, rows: null, wait: null});
    if (typeof GW.budgetLedgerRange !== 'function') return Promise.resolve(null);
    if (EVL.wait) return EVL.wait;
    if (EVL.at && Date.now() - EVL.at < (EVL.rows ? 10 * 60000 : 60000)) return Promise.resolve(EVL.rows);
    const wait = EVL.wait = GW.budgetLedgerRange({from: R.cduBackFrom(new Date()), to: cduDaysAgo(0)}).then(d => d.rows, e => { if (typeof logError === 'function') logError('evidence.ledger', String((e && e.message) || e).slice(0, 120)); return null; }).then(rows => { if (EVL.wait !== wait) return null; Object.assign(EVL, {rows, at: Date.now(), wait: null}); return rows; });
    return wait;
  }
  // 지금 보는 자료(앞 기간 포함)에서 같은 금액의 결의가 있는 줄. 원장을 읽지 못했으면 null.
  const evidenceDone = src => (typeof R.evidenceSettled === 'function' && EVL.owner === currentKey && EVL.rows && src.data ? R.evidenceSettled([...evidenceBackRows(src), ...src.data.rows], EVL.rows) : null);
  const evidenceDoneNote = l => l ? `<div class="muted" title="${esc(l.desc || '')}">같은 금액의 결의 있음(${esc(l.date.slice(4, 6))}/${esc(l.date.slice(6))})</div>` : '';
  // 고른 기간 앞(R.cduBackFrom부터)에 결의 전으로 남은 증빙. '이번 달'만 보면 지난달 것이 조용히 가려지므로 따로 읽어 알린다.
  // 카드와 세금계산서가 함께 쓴다. src: CDU·ETX, sync: 계정 확인, read: 조회, mode: 화면 모드.
  function evidenceBackLoad(src, sync, read, mode, from) {
    if (!EVL.wait && !(EVL.owner === currentKey && EVL.at && Date.now() - EVL.at < 10 * 60000)) evidenceLedger().then(rows => { if (rows && sync() && S.view === 'budget' && budgetMode() === mode) renderMain(); });
    const start = R.cduBackFrom(new Date()), b = src.back;
    if (typeof read !== 'function' || !(from > start) || b && b.from === start && b.before === from && (b.busy || Date.now() - b.at < (b.err ? 60000 : 10 * 60000))) return;
    const owner = src.owner, slot = src.back = {from: start, before: from, busy: true, at: Date.now(), rows: [], err: false};
    const to = new Date(Date.UTC(+from.slice(0, 4), +from.slice(4, 6) - 1, +from.slice(6) - 1)).toISOString().slice(0, 10).replace(/-/g, '');
    read({from: start, to, state: 'all'}).then(d => { slot.rows = Array.isArray(d && d.rows) ? d.rows : []; }, e => { slot.err = true; if (typeof logError === 'function') logError(mode + '.back', String((e && e.message) || e).slice(0, 120)); }).finally(() => {
      slot.busy = false; slot.at = Date.now();
      if (sync() && src.owner === owner && src.back === slot && S.view === 'budget' && budgetMode() === mode) renderMain();
    });
  }
  const evidenceBackRows = src => (src.back && src.data && src.back.before === src.data.from ? src.back.rows : []);
  // what: '카드'·'세금계산서', find: 앞 기간 결의 전 줄을 고르는 함수, act: [함께 보기] 처리기 이름
  function evidenceBackHtml(src, from, what, find, act) {
    const b = src.back;
    if (!b || b.before !== from || b.busy) return '';
    if (b.err) return `<p class="muted" role="status">이 기간보다 앞(${esc(R.cduDash(b.from))}부터)에 결의 전 ${what}가 남아 있는지는 확인하지 못했습니다. [다시 조회]를 눌러 주세요.</p>`;
    const every = find([...b.rows, ...(src.data ? src.data.rows : [])], from); if (!every.count) return '';
    // 같은 금액의 결의가 있는 건은 빼고 알린다. 원장을 읽지 못했으면 모두 알린다.
    const done = evidenceDone(src), left = done ? every.rows.filter(r => !done.has(r)) : every.rows, out = every.count - left.length, tail = out ? ` 같은 금액의 결의가 있는 ${out}건은 뺐습니다(증빙만 연결되지 않은 것으로 보입니다).` : '';
    const o = {rows: left, count: left.length, amount: left.reduce((s, r) => s + (Number(what === '카드' ? r.amount : r.status === 'partial' ? r.balance : r.balance || r.sum) || 0), 0), oldest: left.map(r => r.date).sort()[0] || ''};
    if (!o.count) return `<p class="muted" role="status">이 기간보다 앞(${esc(R.cduDash(b.from))}부터)의 결의 전 ${what} ${out}건은 모두 같은 금액의 결의가 있습니다(증빙만 연결되지 않은 것으로 보입니다). <button type="button" class="btn sm" data-act="${act}">함께 보기</button></p>`;
    const minus = what === '카드' ? o.rows.filter(r => Number(r.amount) < 0).length : 0, age = R.cduAgeDays(o.oldest);
    return `<div class="box warn cu-back" role="status"><b>이 기간보다 앞에도 결의 전 ${what}가 ${o.count}건 있습니다</b> · ${what === '카드' ? '' : '미결의 '}${won(o.amount)}원${minus ? ` (취소 전표 ${minus}건 포함)` : ''} · 가장 오래된 건 ${esc(R.cduDayLabel(o.oldest))}${age > 0 ? `, ${age}일 경과` : ''} · ${esc(R.cduDash(b.from))}부터 확인.${tail} <button type="button" class="btn sm" data-act="${act}">함께 보기</button></div>`;
  }
  // 회계마감이 지난 결의 전 건 안내 한 줄. open: 결의 전인 줄만
  function evidenceLateHtml(open) {
    const dl = typeof bmDeadline === 'function' ? bmDeadline() : null, note = R.evidenceLateNote(open, {phase: dl ? dl.phase : '', now: new Date()});
    return note ? `<div class="box warn cu-back" role="status">${esc(note)}</div>` : '';
  }
  const cduDaysAgo = n => { const d = new Date(Date.now() + 9 * 3600000 - n * 86400000); return d.toISOString().slice(0, 10).replace(/-/g, ''); };
  const cduBackRows = () => evidenceBackRows(CDU);
  const cduCancels = () => (typeof R.cduCancelMap === 'function' && CDU.data ? R.cduCancelMap([...cduBackRows(), ...CDU.data.rows]) : new Map());
  const cduAt = iso => { const d = iso ? new Date(iso) : null; return d && Number.isFinite(d.getTime()) ? new Date(d.getTime() + 9 * 3600000).toISOString().slice(11, 16) : ''; };
  const cduBadge = r => r.status === 'open' ? `<span class="bdg check">${esc(R.cduStatusLabel(r))}</span>` : r.status === 'done' ? `<span class="bdg tag">${esc(R.cduStatusLabel(r))}</span>` : `<span class="bdg info">${esc(R.cduStatusLabel(r))}</span>`;
  // 결의 작성자는 결의된 건이 보일 때만 뒤에서 따로 읽는다. 목록은 기다리지 않고 먼저 보이고, 이미 보이는 줄에 작성자만 붙인다.
  const evidenceKey = r => [r.date, r.seq, r.approvalNo, r.ebankKey, r.issueNo, r.resolution, r.resolutionDate, r.status].join('|');
  function evidenceAuthorLoad(slot, read, draw) {
    const d = slot.data;
    if (!d || d.authorState || typeof read !== 'function') return;
    d.authorState = 'busy';
    read({from: d.from, to: d.to, state: 'all', withAuthors: true}).then(x => {
      if (x.unit !== d.unit) throw new Error('회계단위 바뀜');
      const by = new Map(x.rows.filter(r => r.resolutionDetail).map(r => [evidenceKey(r), r.resolutionDetail]));
      for (const r of d.rows) { const a = by.get(evidenceKey(r)); if (a) r.resolutionDetail = a; }
      d.authorError = !!x.authorError;
    }).catch(() => { d.authorError = true; }).finally(() => { d.authorState = 'done'; if (slot.data === d) draw(d); });
  }
  // 표와 알림만 바꾼다. 화면 전체를 다시 그리면 찾기 칸에서 조합 중인 한글이 끊긴다. 그사이 기간을 바꿨으면 그리지 않는다.
  function evidenceAuthorDraw(d, p, box, html) {
    if (!box || d.from !== p.from || d.to !== p.to) return;
    const at = [...(box.querySelectorAll?.('button') || [])].findIndex(b => b === root.activeElement); // 키보드로 고른 단추를 지킨다
    box.innerHTML = html();
    if (at >= 0) box.querySelectorAll('button')[at]?.focus();
    const note = $('#evAuthorNote'); if (note) note.innerHTML = evidenceAuthorNotice(d);
  }
  function evidenceAuthorHtml(r, d) {
    const label = typeof R.evidenceAuthorLabel === 'function' ? R.evidenceAuthorLabel(r) : '';
    if (!label) return '';
    if (d && d.authorState === 'busy') return '<div class="muted">작성자 확인 중</div>';
    const detail = r.resolutionDetail;
    return `<div class="muted">작성자: ${esc(label)}${detail?.dept ? ` · ${esc(detail.dept)}` : ''}</div>${detail?.docNo ? `<div class="muted">문서번호: ${esc(detail.docNo)}</div>` : ''}`;
  }
  function evidenceAuthorNotice(d) { return d.authorError ? '<div class="box warn">결의 작성자 정보를 모두 읽지 못했습니다. [다시 조회]에서 다시 조회할 수 있습니다.</div>' : ''; }
  const evidenceAuthorCsv = [
    {label: '결의번호', value: r => r.status === 'done' || r.status === 'partial' ? r.resolution : ''},
    {label: '결의 작성자', value: r => [CDU.data, typeof ETX === 'undefined' ? null : ETX.data].some(d => d && d.authorState === 'busy' && d.rows.includes(r)) && R.evidenceAuthorLabel(r) ? '확인 중' : typeof R.evidenceAuthorLabel === 'function' ? R.evidenceAuthorLabel(r) : ''},
    {label: '작성 부서', value: r => r.resolutionDetail?.dept}, {label: '결재 문서번호', value: r => r.resolutionDetail?.docNo},
  ];
  function evidenceTable(v, tr, headings, sumNote = '') { return `<div class="bm-scroll"><table class="bm-tbl cu-tbl"><tr>${headings.map((h,i) => `<th scope="col"${i === 3 ? ' class="num"' : ''}>${h}</th>`).join('')}</tr>${v.rows.map(tr).join('')}${v.rows.length > 1 ? `<tr class="sum"><td colspan="3">합계 ${v.rows.length}건</td><td class="num">${won(v.amount)}${sumNote ? `<div class="muted">${esc(sumNote)}</div>` : ''}</td><td></td></tr>` : ''}</table></div>`; }
  function cduListHtml(v) {
    if (!v.rows.length) {
      const why = CDU.q ? '찾는 말과 맞는 카드 사용이 없습니다.' : CDU.state === 'open' ? '이 기간에 결의 전인 카드 사용이 없습니다.' : '이 기간에 해당하는 카드 사용이 없습니다.';
      return `<div class="empty"><div class="ill">${ic('check')}</div><b>${why}</b>${CDU.state === 'open' && !CDU.q ? '다른 기간이나 [전체]에서 확인해 보세요.' : ''}</div>`;
    }
    const cancels = cduCancels(), done = evidenceDone(CDU);
    // 취소 전표와 이미 취소된 결제에는 [지출 준비]를 두지 않는다. 어느 결제의 취소인지만 알려 준다.
    const cancelNote = r => { const c = cancels.get(r); if (!c || (c.kind === 'canceled' && r.status !== 'open')) return ''; const p = c.pair || c.guess; return c.kind === 'canceled' ? `<div class="muted">${esc(R.cduDayLabel(p.date))} 취소됨</div>` : `<div class="muted">${p ? `원래 결제${c.pair ? '' : '로 보이는 건'} ${esc(R.cduDayLabel(p.date))}, ${esc(R.cduStatusLabel(p))}` : '원래 결제를 이 자료에서 찾지 못했습니다'}</div>`; };
    const badge = r => { const c = cancels.get(r); return r.status === 'open' && c ? `<span class="bdg tag">${c.kind === 'cancel' ? '취소 전표' : '취소된 결제'}</span>` : cduBadge(r); };
    const tr = r => `<tr data-cdu-row><td class="nowrap">${esc(R.cduDayLabel(r.date))}<div class="muted">${esc(r.time)}</div></td><td>${esc(r.card)}</td><td class="cu-place">${esc(r.place)}${r.approvalNo ? `<div class="muted">승인 ${esc(r.approvalNo)}</div>` : ''}</td><td class="num">${R.cduSlipUrl(r) ? `<button class="linkbtn" data-act="cduSlip" data-url="${esc(R.cduSlipUrl(r))}" data-owner="${esc(CDU.owner)}" aria-label="${esc(r.place)} 매출전표 팝업 보기">${won(r.amount)}</button>` : won(r.amount)}${r.vat ? `<div class="muted">부가세 ${won(r.vat)}</div>` : ''}</td><td>${badge(r)}${done && done.has(r) ? evidenceDoneNote(done.get(r)) : ''}${cancelNote(r)}${evidenceAuthorHtml(r, CDU.data)}${r.status === 'open' && !cancels.has(r) ? `<div><button class="cu-prepare" data-act="cduPrepare" data-owner="${esc(CDU.owner)}" data-i="${CDU.data.rows.indexOf(r)}" aria-label="${esc(r.place)} 카드로 지출 준비">${ic('doc')}<span>지출 준비</span><span aria-hidden="true">›</span></button></div>` : ''}</td></tr>`;
    return evidenceTable(v, tr, ['승인일시', '카드', '사용처', '금액(원)', '결의']);
  }
  function evidenceHead(sub, d, busy, entry, prefix) { return pgh('예산 집행', sub, `<button class="btn sm" data-act="expAudit" title="결의할 카드·건의·품의를 모아 봅니다">${ic('wallet')}지출 점검</button><button class="btn sm" data-act="${prefix}Reload" ${busy ? 'disabled' : ''}>${ic('refresh')}다시 조회</button>${d && d.rows.length ? `<button class="btn sm" data-act="${prefix}Csv">CSV 저장</button>` : ''}${entry ? `<button class="btn sm" data-act="openUrl" data-url="${esc(entry)}" data-title="지출결의서 입력">${ic('ext')}지출결의서 입력</button>` : ''}<button class="btn sm primary" data-act="openPay" title="GW 비서에서 지급 건의·지출결의 서식을 채웁니다. 상신은 직접 합니다.">${ic('wallet')}지출결의 준비</button>`); }
  const evidenceChip = (act, val, on, label, attr = 'data-v') => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" ${attr}="${esc(val)}" aria-pressed="${on}">${label}</button>`;
  const evidenceSeg = (label, act, items, cur) => typeof segBar === 'function' ? segBar(label, act, items, cur) : items.map(([k, l, c]) => evidenceChip(act, k, cur === k, c === undefined ? l : `${l} ${c}`)).join('');
  function evidenceDates(prefix, p, period) { return `${typeof dateField === 'function' ? dateField(prefix + 'From', R.cduDash(p.from), '시작일', {maxOf: prefix + 'To'}) : ''}<span class="muted">~</span>${typeof dateField === 'function' ? dateField(prefix + 'To', R.cduDash(p.to), '종료일', {minOf: prefix + 'From'}) : ''}<button class="btn sm ${period === 'custom' ? 'on' : ''}" data-act="${prefix}Custom">기간 조회</button>`; }
  function vBudgetCard() {
    const validOwner = cduSyncOwner();
    const p = cduRange();
    if (validOwner && !CDU.busy && !CDU.err && (!CDU.data || CDU.data.from !== p.from || CDU.data.to !== p.to)) cduLoad(true);
    const d = CDU.data && CDU.data.from === p.from && CDU.data.to === p.to ? CDU.data : null;
    const v = R.cduView(d ? d.rows : [], {state: CDU.state, card: CDU.card, q: CDU.q});
    const sub = `${esc(R.cduDayLabel(p.from))} ~ ${esc(R.cduDayLabel(p.to))} 승인${d ? ` · ${d.rows.length}건 · ${esc(cduAt(d.at))} 조회` : ''}`;
    const entry = (d && d.url) || (GW.links && GW.routes ? GW.links.route(GW.routes.expenseEntry) : '');
    const head = evidenceHead(sub, d, CDU.busy, entry, 'cdu');
    const chip = evidenceChip;
    const periods = evidenceSeg('승인일 기간', 'cduPeriod', R.CDU_PERIODS, CDU.period);
    const custom = evidenceDates('cdu', p, CDU.period);
    const states = evidenceSeg('결의 여부', 'cduState', R.CDU_STATES.map(([k, l]) => d ? [k, l, v.counts[k]] : [k, l]), CDU.state);
    const cards = d && v.cards.length > 1 ? `<div class="bar cu-cards" role="group" aria-label="카드 고르기">${chip('cduCard', '', !CDU.card, '모든 카드', 'data-c')}${v.cards.map(c => chip('cduCard', c.card, CDU.card === c.card, `${esc(c.card)} ${c.count}`, 'data-c')).join('')}</div>` : '';
    const tools = `${budgetModeTabs()}<div class="bar cu-period">${periods}<span class="bm-sep" aria-hidden="true"></span>${custom}</div><div class="bar cu-state">${states}<span class="bm-sep" aria-hidden="true"></span><label for="cduQ" class="vh">카드 사용내역 검색 (사용처, 카드, 승인번호, 금액, 결의번호, 작성자, 부서, 문서번호)</label><input class="inp grow" id="cduQ" placeholder="사용처·승인번호·결의 작성자 등 찾기" value="${esc(CDU.q)}" autocomplete="off"></div>${cards}`;
    if (CDU.err) return `${head}${tools}<div class="box errb">카드 사용내역을 조회하지 못했습니다: ${esc(CDU.err)} <button class="btn sm" data-act="cduReload">다시 시도</button></div>`;
    if (!d) return `${head}${tools}<p class="muted"><span class="spin"></span> 카드 사용내역을 조회 중입니다…</p><div class="list">${'<div class="sk row"></div>'.repeat(4)}</div>`;
    evidenceBackLoad(CDU, cduSyncOwner, GW.cardUsage, 'card', p.from);
    if (CDU.state !== 'open' && d.rows.some(r => r.status === 'done')) evidenceAuthorLoad(CDU, GW.cardUsage, () => { if (cduSyncOwner() && S.view === 'budget' && budgetMode() === 'card') evidenceAuthorDraw(CDU.data, cduRange(), $('#cduList'), () => cduListHtml(R.cduView(CDU.data.rows, {state: CDU.state, card: CDU.card, q: CDU.q}))); });
    const age = v.oldestOpen ? R.cduAgeDays(v.oldestOpen) : null, minus = d.rows.filter(r => r.status === 'open' && Number(r.amount) < 0).length;
    const sum = `<section class="bm-sum cu-sum" aria-label="결의 전 카드 사용"><div class="bm-big">결의 전 <b>${v.counts.open}건</b> · ${won(v.openAmount)}원${minus ? ` <span class="muted">취소 전표 ${minus}건 포함</span>` : ''}</div><p>${v.counts.open ? `가장 오래된 건 ${esc(R.cduDayLabel(v.oldestOpen))}${age != null && age > 0 ? ` · ${age}일 경과` : ''}. 결의서에서 [카드승인내역]을 누르면 이 건들이 나옵니다.` : v.counts.all ? '이 기간의 카드 사용은 모두 결의에 반영되었습니다.' : '이 기간에 카드 사용이 없습니다.'}${v.counts.other ? ` 지출결의·계산서로 따로 처리된 건 ${v.counts.other}건은 [전체]에서 봅니다.` : ''}</p></section>`;
    return `${head}${tools}${CDU.warn ? `<div class="box warn" role="status">${esc(CDU.warn)}</div>` : ''}<div id="evAuthorNote" role="status">${evidenceAuthorNotice(d)}</div>${sum}${evidenceBackHtml(CDU, p.from, '카드', R.cduEarlierOpen, 'cduBackAll')}${evidenceLateHtml(R.cduUnsettled([...cduBackRows(), ...d.rows]))}<div id="cduList">${cduListHtml(v)}</div>
<p class="muted td-hint">그룹웨어 지출결의서 채주정보의 [카드승인내역]과 같은 조건(내가 쓸 수 있는 카드, 승인일 기준)으로 읽기만 합니다. 결의에 넣는 일은 그룹웨어 결의서에서 합니다. 카드번호는 읽지 않습니다. 결의 작성자와 문서번호는 예실대비현황에서 확인된 경우에만 표시합니다. 작성자는 결재 승인자와 다를 수 있습니다.</p>`;
  }
  // 찾기: 표만 다시 그려 입력 칸의 글자와 커서를 지킨다
  function cduInput(t, composing) {
    if (!cduSyncOwner()) return;
    CDU.q = t.value;
    if (composing) return;
    const box = $('#cduList'), d = CDU.data;
    if (box && d) box.innerHTML = cduListHtml(R.cduView(d.rows, {state: CDU.state, card: CDU.card, q: CDU.q}));
  }

  // 전표 창 크기: 전표가 딱 들어가는 바깥 창 크기를 잰다(가로가 정해진 뒤 세로를 다시 잰다)
  function cduSlipNeed(w, d, withBar) {
    const rc = d.querySelector('.receipt'), top = d.querySelector('.receipt .info1'), box = d.querySelector('.receipt .info2');
    const cs = w.getComputedStyle(rc), num = k => parseFloat(cs[k]) || 0;
    const padX = num('paddingLeft') + num('paddingRight') + 2, padY = num('paddingTop') + num('paddingBottom') + 2;
    const textW = n => { const g = d.createRange(); g.selectNodeContents(n); return g.getBoundingClientRect().width; };
    let inner = 0;
    box.querySelectorAll('li').forEach(li => { inner = Math.max(inner, [...li.children].reduce((n, x) => n + textW(x), 0) + 40); });
    const tops = [...top.children].filter(x => !x.querySelector('button')).reduce((n, x) => n + textW(x), 0);
    inner = Math.max(inner, tops + 60);
    return {
      width: Math.min(w.screen.availWidth, Math.max(380, Math.ceil(inner + 15 + padX))) + (w.outerWidth - w.innerWidth),
      height: Math.min(w.screen.availHeight, Math.ceil(top.getBoundingClientRect().height + box.getBoundingClientRect().height + padY + (withBar ? 46 : 0))) + (w.outerHeight - w.innerHeight)
    };
  }
  // 전표 PNG: 그룹웨어 화면의 파란 틀(구멍 무늬)과 흰 전표 카드까지 같이 그린다
  async function cduSlipPng(w, d) {
    const rc = d.querySelector('.receipt'), blocks = [d.querySelector('.receipt .info1'), d.querySelector('.receipt .info2')];
    if (!rc || blocks.some(x => !x)) throw new Error('전표가 아직 준비되지 않았습니다');
    if (d.fonts) await d.fonts.ready;
    if (blocks.some(x => x.querySelector('canvas,iframe,svg image,svg use,img:not([src*="ic_map_m_disable"])')) || [...blocks[0].parentElement.children].some(x => !blocks.includes(x) && x.offsetHeight)) throw new Error('이미지가 포함된 전표는 저장할 수 없습니다. 원본을 확인해 주세요.');
    const rcs = w.getComputedStyle(rc), num = k => parseFloat(rcs[k]) || 0;
    const dataUrl = async css => {
      const u = (String(css).match(/url\(["']?([^"')]+)["']?\)/) || [])[1];
      if (!u) return 'none';
      const res = await w.fetch(u); if (!res.ok) throw new Error('전표 틀 그림을 읽지 못했습니다');
      const blob = await res.blob();
      return 'url("' + await new Promise((ok, no) => { const f = new w.FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(new Error('전표 틀 그림을 읽지 못했습니다')); f.readAsDataURL(blob); }) + '")';
    };
    const holes = await dataUrl(rcs.backgroundImage), holesRight = await dataUrl(w.getComputedStyle(rc, '::after').backgroundImage);
    const blockH = blocks.reduce((n, x) => n + Math.max(x.scrollHeight, x.getBoundingClientRect().height), 0);
    const width = Math.ceil(rc.getBoundingClientRect().width), height = Math.ceil(num('paddingTop') + num('paddingBottom') + 2 + blockH);
    if (width < 100 || height < 100 || width > 4000 || height > 4000) throw new Error('전표 크기를 확인할 수 없습니다');
    const pb = w.getComputedStyle(rc, '::before'), pa = w.getComputedStyle(rc, '::after');
    const frame = d.createElement('div'); frame.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    frame.style.cssText = 'position:relative;box-sizing:border-box;overflow:hidden;width:' + width + 'px;height:' + height + 'px;border:' + rcs.border + ';padding:' + rcs.padding + ';background-color:' + rcs.backgroundColor + ';background-image:' + holes + ';background-repeat:repeat-y;background-position:0 0';
    const card = d.createElement('div');
    card.style.cssText = 'position:absolute;box-sizing:border-box;left:' + pb.left + ';right:' + pb.right + ';top:' + pb.top + ';bottom:' + pb.bottom + ';border:' + pb.border + ';border-radius:' + pb.borderRadius + ';background-color:' + pb.backgroundColor;
    const right = d.createElement('div');
    right.style.cssText = 'position:absolute;top:0;bottom:0;right:0;width:' + pa.width + ';background-image:' + holesRight + ';background-repeat:repeat-y;background-position:0 0';
    const body = d.createElement('div'); body.style.cssText = 'position:relative';
    for (const original of blocks) {
      const clone = original.cloneNode(true), source = [original, ...original.querySelectorAll('*')], copies = [clone, ...clone.querySelectorAll('*')];
      source.forEach((node, i) => { const style = w.getComputedStyle(node); copies[i].style.cssText = [...style].filter(k => !k.includes('image') && !k.includes('mask') && k !== 'content').map(k => k + ':' + style.getPropertyValue(k) + ';').join(''); });
      clone.querySelectorAll('img,[data-orbit-component="OBTButton"]').forEach(x => x.remove());
      if (original === blocks[0]) clone.querySelectorAll('strong').forEach(x => { x.style.width = 'auto'; x.style.whiteSpace = 'nowrap'; });
      body.appendChild(clone);
    }
    frame.append(card, right, body);
    const xml = new XMLSerializer().serializeToString(frame);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '"><foreignObject width="100%" height="100%">' + xml + '</foreignObject></svg>';
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    const canvas = d.createElement('canvas'); canvas.width = width * 2; canvas.height = height * 2;
    const ctx = canvas.getContext('2d'); ctx.scale(2, 2); ctx.drawImage(img, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png')); if (!blob) throw new Error('이미지를 만들지 못했습니다');
    return blob;
  }

  HOME_ACTS.cduSlip = el => {
    if (!cduSyncOwner() || el.dataset.owner !== CDU.owner) { toast('계정이 변경되어 카드 내역을 다시 확인해 주세요.'); return; }
    try {
      const u = new URL(el.dataset.url, location.origin);
      if (u.origin !== location.origin || u.pathname !== '/' || !u.hash.startsWith('#/popup?')) throw new Error('invalid');
      const width = Math.min(420, screen.availWidth), height = Math.min(520, screen.availHeight);
      const w = window.open(u.href, '_blank', `popup=yes,width=${width},height=${height},resizable=yes,scrollbars=yes`);
      if (!w) { toast('팝업이 차단되었습니다. 브라우저에서 팝업을 허용해 주세요.'); return; }
      try { w.opener = null; } catch {}
      const owner = CDU.owner;
      let tries = 0;
      const fit = setInterval(() => {
        try {
          if (w.closed || ++tries > 80 || !cduSyncOwner() || CDU.owner !== owner) { clearInterval(fit); if (!w.closed) toast('전표를 불러오지 못해 PNG 저장을 준비하지 못했습니다.'); return; }
          const d = w.document, box = d.querySelector('.receipt .info2');
          if (!box || !box.querySelectorAll('em').length || ![...box.querySelectorAll('em')].some(x => x.textContent.trim())) return;
          const top = d.querySelector('.receipt .info1');
          if (!top || !top.querySelector('strong')?.textContent.trim()) return;
          clearInterval(fit);
          // 저장 줄은 전표 틀 오른쪽 위(사업장 이름 줄의 빈자리)에 둔다. 이름이 길어 겹치면 아래로 내린다
          const bar = d.createElement('div');
          bar.style.cssText = 'position:fixed;right:36px;top:16px;z-index:2147483647;display:flex;align-items:center;gap:8px;font:12px sans-serif';
          const save = d.createElement('button'); save.textContent = 'PNG 저장'; save.style.cssText = 'background:#16596d;color:#fff;border:0;border-radius:8px;padding:8px 14px;cursor:pointer;font-weight:700';
          save.onclick = async () => {
            if (!cduSyncOwner() || CDU.owner !== owner) { w.alert('계정이 변경되어 저장을 중단했습니다.'); return; }
            save.disabled = true;
            try {
              const blob = await cduSlipPng(w, d);
              if (!cduSyncOwner() || CDU.owner !== owner) throw new Error('계정이 변경되었습니다');
              const url = URL.createObjectURL(blob), a = d.createElement('a'); a.href = url; a.download = '매출전표.png'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
            } catch (error) { w.alert('PNG 저장에 실패했습니다. ' + (error.message || '다시 시도해 주세요.')); }
            finally { save.disabled = false; }
          };
          bar.append(save); d.body.appendChild(bar);
          try { const n = cduSlipNeed(w, d, false); w.resizeTo(n.width, n.height); } catch {}
          setTimeout(() => {
            try {
              if (w.closed) return;
              const g = d.createRange(); g.selectNodeContents(top.querySelector('strong'));
              const overlap = g.getBoundingClientRect().right + 12 > bar.getBoundingClientRect().left;
              if (overlap) { bar.style.top = 'auto'; bar.style.bottom = '14px'; }
              const n = cduSlipNeed(w, d, overlap); w.resizeTo(n.width, n.height);
            } catch {}
          }, 250);
        } catch { if (tries > 80) clearInterval(fit); }
      }, 250);
    } catch { toast('매출전표 주소를 확인할 수 없습니다.'); }
  };
  HOME_ACTS.cduPrepare = el => {
    if (!cduSyncOwner() || el.dataset.owner !== CDU.owner) { toast('계정이 변경되어 카드 내역을 다시 확인해 주세요.'); return; }
    const r = CDU.data && CDU.data.rows[Number(el.dataset.i)];
    if (!r || r.status !== 'open') { toast('결의 전 카드 내역을 다시 확인해 주세요.'); return; }
    const selected = {owner: typeof currentKey !== 'undefined' ? currentKey : '', card: {date: r.date, merchant: r.place, amount: String(r.amount || ''), approval: r.approvalNo || ''}};
    if (typeof openPaymentHub === 'function') openPaymentHub(false, selected);
  };
  HOME_ACTS.cduPeriod = (el, v) => { if (!R.CDU_PERIODS.some(([k]) => k === v)) return; CDU.period = v; renderMain(); root.querySelector(`[data-act="cduPeriod"][data-v="${v}"]`)?.focus(); };
  HOME_ACTS.cduCustom = () => {
    const f = ($('#cduFrom') || {}).value || '', t = ($('#cduTo') || {}).value || '';
    const p = R.cduPeriod('custom', new Date(), {from: f, to: t});
    if (p.kind !== 'custom') { toast('시작일과 종료일을 바르게 골라 주세요.'); return; }
    CDU.period = 'custom'; CDU.from = p.from; CDU.to = p.to; renderMain();
  };
  HOME_ACTS.cduState = (el, v) => { if (!R.CDU_STATES.some(([k]) => k === v)) return; CDU.state = v; renderMain(); root.querySelector(`[data-act="cduState"][data-v="${v}"]`)?.focus(); };
  HOME_ACTS.cduCard = el => { CDU.card = el.dataset.c || ''; renderMain(); };
  HOME_ACTS.cduReload = () => { if (typeof EVL === 'object') EVL.at = 0; CDU.err = ''; CDU.back = null; cduLoad(); };
  HOME_ACTS.cduBackAll = () => { CDU.from = R.cduBackFrom(new Date()); CDU.to = cduDaysAgo(0); CDU.period = 'custom'; CDU.state = 'open'; CDU.card = ''; CDU.q = ''; renderMain(); };
  HOME_ACTS.cduCsv = () => {
    if (!cduSyncOwner()) return;
    const d = CDU.data; if (!d) return;
    const v = R.cduView(d.rows, {state: CDU.state, card: CDU.card, q: CDU.q});
    download(R.evidenceCsvName('카드사용내역', d, CDU.state, !!(CDU.card || CDU.q.trim())), R.toCsv(v.rows, [{label: '승인일', value: r => R.cduDash(r.date)}, {label: '시간', key: 'time'}, {label: '카드', key: 'card'}, {label: '사용처', key: 'place'}, {label: '금액', key: 'amount'}, {label: '부가세', key: 'vat'}, {label: '결의', value: r => R.cduStatusLabel(r)}, {label: '승인번호', key: 'approvalNo'}, ...evidenceAuthorCsv]), 'text/csv;charset=utf-8');
  };
