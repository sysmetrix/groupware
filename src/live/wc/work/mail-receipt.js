// GW 비서 · 보낸 메일 수신확인과 메일 용량 (v1.233)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. 읽기만 한다: 발송취소·다시 보내기는 그룹웨어에서 직접 한다.
  const MRC = {owner: '', data: null, busy: false, err: '', all: false, at: 0, seq: 0};
  // 화면의 계정(currentKey)과 지금 로그인한 계정이 같을 때만 읽고 보인다.
  const mrcLive = () => typeof getUserKey !== 'function' || getUserKey() === currentKey;
  // 이 구역만 다시 그린다. 화면 전체를 다시 그리면 메일 검색칸에 적던 글이 사라진다.
  function mailReceiptDraw() { const box = $('#mailRc'); if (box && S.view === 'mail') htmlSet(box, mailReceiptHtml()); }
  async function mailReceiptLoad() {
    if (!mrcLive()) return;
    const owner = currentKey, seq = ++MRC.seq;
    Object.assign(MRC, {owner, data: null, busy: true, err: '', at: Date.now()});
    mailReceiptDraw();
    try { const d = await GW.sentReceipts(); if (seq === MRC.seq && owner === currentKey && mrcLive()) MRC.data = d; }
    catch (e) { if (seq === MRC.seq && owner === currentKey) MRC.err = String(e.message || e).slice(0, 160); }
    finally { if (seq === MRC.seq) { MRC.busy = false; mailReceiptDraw(); } }
  }
  // 탭을 누를 때 읽는다. 같은 계정으로 5분 안에 읽은 것은 다시 부르지 않는다.
  const mrcStale = () => MRC.owner !== currentKey || (!MRC.busy && !MRC.err && Date.now() - MRC.at > 300000);
  function mailReceiptOpen() { if (MRC.err || mrcStale()) mailReceiptLoad(); }
  function mailReceiptRow(x) {
    const r = R.mailReceiptSummary(x), who = p => p.name || p.email || '이름 확인 불가', mails = [...new Set(r.unread.map(p => p.email).filter(m => /^[^\s@,;]+@[^\s@,;]+$/.test(m)))];
    const body = r.unread.length ? `<div class="mrc-who"><b>안 읽음 ${r.unread.length}명</b>${r.unread.map(p => `<span class="bdg tag" title="${esc(p.email)}">${esc(who(p))}</span>`).join('')}</div>${mails.length ? `<div class="acts"><button class="btn sm" data-act="copy" data-v="${esc(mails.join(', '))}">안 읽은 사람 주소 복사</button></div>` : ''}` : r.unknown ? '<div class="muted">일부 받는 사람의 상태를 확인하지 못했습니다.</div>' : '<div class="muted">안 읽은 사람이 없습니다.</div>';
    return `<details class="mrc-row"><summary><span class="mrc-t">${esc(x.subject || '(제목 없음)')}</span><span class="mrc-n${r.unread.length ? ' left' : ''}">${esc(r.text)}</span><span class="w">${esc(mailWhen(x.date))}</span></summary><div class="mrc-b">${body}</div></details>`;
  }
  function mailReceiptHtml() {
    const head = tail => `<h2>보낸 메일 수신확인 ${tip('외부 주소는 읽어도 읽음 표시가 남지 않을 수 있습니다.\n발송취소와 다시 보내기는 그룹웨어에서 직접 합니다.')} ${tail}</h2>`;
    const again = '<button class="btn sm" data-act="mailReceiptReload">다시 읽기</button>';
    if (mrcStale() && mrcLive() && typeof setTimeout === 'function') setTimeout(() => { if (S.view === 'mail' && S.mailFilter === 'receipt' && mrcStale()) mailReceiptLoad(); }, 0); // 오래된 상태로 메일 화면에 돌아왔을 때
    if (MRC.owner !== currentKey || !mrcLive()) return head('') + again;
    if (MRC.busy) return head('') + '<p class="muted" role="status"><span class="spin"></span> 수신확인을 읽는 중입니다…</p>';
    if (MRC.err || !MRC.data) return head('') + `<div class="box errb" role="alert">수신확인을 읽지 못했습니다${MRC.err ? ': ' + esc(MRC.err) : ''}. ${again}</div>`;
    const all = MRC.data.rows, left = all.filter(x => R.mailReceiptSummary(x).unread.length), lost = all.filter(x => R.mailReceiptSummary(x).unknown > 0).length, rows = MRC.all ? all : left;
    return head(`<span class="muted u-fs-12px">최근 보낸 ${all.length}통 기준 · ${esc(hhmm(new Date(MRC.at)))} 조회</span>`) + `<div class="bar">${segBar('수신확인 거르기', 'mailReceiptAll', [['left', '안 읽은 사람 있음', left.length], ['all', '전체', all.length]], MRC.all ? 'all' : 'left')}${again}${lost ? `<span class="muted" role="status">상태 확인 불가 ${lost}통</span>` : ''}</div>${rows.length ? `<div class="list mrc">${rows.map(mailReceiptRow).join('')}</div>` : `<div class="list"><div class="empty"><b>${!all.length ? '보낸 메일이 없습니다' : lost ? '확인된 범위에는 안 읽은 사람이 있는 메일이 없습니다' : '안 읽은 사람이 있는 메일이 없습니다'}</b></div></div>`}`;
  }
  // 용량을 읽기 전(예전에 저장된 자료)에는 아무것도 보이지 않고, 읽지 못했으면 그렇게 알린다.
  function mailQuotaHtml() {
    const raw = S.raw?.data?.mail?.quota; if (raw === undefined) return '';
    const q = S.error || S.raw.sessionExpired ? null : R.mailQuotaView(raw); if (!q) return '<p class="muted lean-note">메일 용량 확인 불가</p>';
    return `<div class="mail-quota${q.level ? ' ' + q.level : ''}"${q.level ? ' role="status"' : ''}><span>메일 용량</span><i aria-hidden="true"><i style="width:${Math.min(100, q.pct)}%"></i></i><b>${esc(q.text)} · ${q.pct}% 사용</b>${q.level ? '<span>필요 없는 메일을 지우고 휴지통을 비워 주세요.</span>' : ''}</div>`;
  }
