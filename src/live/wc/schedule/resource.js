// GW 비서 · 자원 예약 (관용차량·LED패널 현황 + 바로 예약 + 내 예약 승인 여부)
// v1.26: 그룹웨어 자원 예약 창처럼 '예약명 · 일시 · 내용'만 쓰고 [예약 신청] 한 번으로 올린다. 시간은 지금 뒤의 빈 칸으로 미리 채우고,
//        겹침·지난 시각은 고르는 동안 바로 알려 준다. 저장 직전 그룹웨어가 중복·한도를 다시 확인한다(collector reserveResource).
//        내 예약은 그룹웨어 '나의예약현황'과 같은 조회로 승인 대기·승인 완료·반려·취소를 보여 준다. 취소·변경은 그룹웨어 자원 화면에서 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const resDefaultTitle = resource => /관용차량/.test(resource?.name || '') ? '관용차량 예약' : '';
  const resOwner = () => typeof currentKey === 'undefined' ? S.userKey || '' : currentKey;
  const resOwnerValid = owner => owner === resOwner() && (typeof getUserKey !== 'function' || getUserKey() === owner);
  const ymdDash = d8 => `${d8.slice(0, 4)}-${d8.slice(4, 6)}-${d8.slice(6)}`;
  const resToday = () => R.kstNow(new Date()).date.replace(/-/g, '');
  const resOnDate = d8 => new Date(ymdDash(d8) + 'T00:00:00Z');
  const resShift = (d8, n) => new Date(resOnDate(d8).getTime() + n * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
  const wdName = d8 => '일월화수목금토'[resOnDate(d8).getUTCDay()];
  function resState() {
    const owner = resOwner();
    if (!S.res || (S.res.owner !== undefined && S.res.owner !== owner)) S.res = {date: '', list: null, sel: '', bookings: null, busy: false, err: '', form: {title: '', start: '09:00', end: '10:00', desc: '', auto: true}, check: null, confirm: false, done: null, rev: 0, mine: null, mineErr: ''};
    S.res.owner = owner;
    if (S.res.form && S.res.form.desc === undefined) { S.res.form.desc = ''; S.res.form.auto = true; }
    if (!S.res.pform) S.res.pform = {sd: '', st: '09:00', ed: '', et: '18:00', auto: true, moved: false};
    return S.res;
  }
  // R2: 다른 영역(대화 링크 등)이 자원 예약 화면을 특정 자원·날짜·시간으로 열 때 부르는 주인 함수. 자원이나 날짜가 바뀌면 예약 현황을 다시 읽는다.
  function resPreset(seq, d8, start, end) {
    const rs = resState();
    if (seq != null && (rs.sel !== seq || rs.date !== d8)) { rs.sel = seq; rs.date = d8; rs.bookings = null; }
    else if (seq == null && d8 && rs.date !== d8) { rs.date = d8; rs.bookings = null; }
    if (start && end && rs.form) { rs.form.start = start; rs.form.end = end; rs.form.auto = false; }
  }
  // 출장 신청 뒤 그 날짜·시간으로 차량 예약을 연다. 자원을 비워 두면 목록 맨 앞(관용차량)을 고른다. 예약 칸은 30분 단위라 시작은 내리고 끝은 올린다.
  function resPresetCar(d8, start, end) {
    const m = v => Number(v.slice(0, 2)) * 60 + Number(v.slice(3)), clamp = n => R.minToHm(Math.max(360, Math.min(1410, n)));
    resInvalidate();
    resPreset('', d8, clamp(Math.floor(m(start) / 30) * 30), clamp(Math.ceil(m(end) / 30) * 30));
    resState().bookings = null;
  }
  // R2: 홈 달력에서 고른 날로 자원 예약 화면을 연다. 날짜가 바뀌면 확인·결과를 지우고 자동 시간을 다시 켠다(resInvalidate).
  function resSetDate(d8) { const s = resState(); if (s.date !== d8) { s.date = d8; resInvalidate(); } }
  // v1.70 LED 패널은 기간(시작일 시각 ~ 종료일 시각)으로 예약한다. 그룹웨어에도 1일~말일 한 건으로 오른다.
  const resIsPeriod = s => { const r = (s.list || []).find(x => x.resSeq === s.sel); return !!r && typeof R.resUsesPeriod === 'function' && R.resUsesPeriod(r); };
  const resInScope = (s, q = s.request) => !!q && S.res === s && resOwnerValid(q.owner) && s.date === q.date && s.sel === q.sel;
  const resHm = v => v.slice(8, 10) + ':' + v.slice(10);
  const resPeriod = v => ymdDash(v.slice(0, 8)) + ' ' + resHm(v);
  const resBadge = code => { const x = typeof R.resStatusLabel === 'function' ? R.resStatusLabel(code) : {label: ''}; return x.label ? `<span class="bdg ${x.tone === 'urgent' ? 'urgent' : x.tone === 'todo' ? 'check' : x.tone === 'ok' ? 'confirm' : 'tag'}">${esc(x.label)}</span>` : ''; };
  const resWh = () => typeof workHours === 'function' ? workHours() : {start: '09:00', end: '18:00', startMin: 540, endMin: 1080, custom: false};
  const resTimeOpts = () => R.timeOptions({from: '06:00', to: '23:30'});

  function resTimeline(bookings, date, opts, me) {
    const wh = resWh(), free = R.freeSlots(bookings, date, {open: wh.start, close: wh.end, minMin: 1});
    const timeline = bookings.map(b => {
      const start = b.start.slice(0, 8) === date ? resHm(b.start) : '00:00';
      const end = b.end.slice(0, 8) === date ? resHm(b.end) : '24:00';
      const period = b.start.slice(0, 8) !== b.end.slice(0, 8) ? `<br><small class="muted">원래 예약 기간 ${resPeriod(b.start)} ~ ${resPeriod(b.end)}</small>` : '';
      return {start, html: `<div class="trow"><span><b>${esc(start)}~${esc(end)}</b> · 예약됨 · ${esc(b.title)} ${resBadge(b.status)}${period}</span><span class="muted">${esc(b.who)}${me && b.who === me ? ' (나)' : ''}</span></div>`};
    });
    for (const f of free) {
      const a = opts.find(o => o >= f.start), z = opts.findLast(o => o <= f.end);
      timeline.push({start: f.start, html: `<div class="trow"><span><b>${esc(f.start)}~${esc(f.end)}</b> · 비어 있음</span>${a < z ? `<button class="chip" data-act="resFree" data-s="${esc(a)}" data-e="${esc(z)}">이 시간으로 예약</button>` : '<span class="muted">30분 단위 선택 불가</span>'}</div>`});
    }
    return `${!bookings.length ? '<p class="muted">예약이 없습니다</p>' : ''}${!free.length ? `<p class="muted">이 날은 가용 시간이 없습니다 (${wh.start}~${wh.end})</p>` : ''}${timeline.sort((a, b) => a.start.localeCompare(b.start)).map(x => x.html).join('')}`;
  }

  // 입력하는 동안 보여 줄 상태: 예약명 · 시간 순서 · 지난 시각 · 그날 예약과 겹침(화면이 읽은 예약 기준). 저장 직전 그룹웨어가 한 번 더 확인한다.
  function resPeriodState(s) {
    const f = s.pform, title = String(s.form.title || '').trim();
    if (!resInScope(s) || !s.span) return {ok: false, text: s.spanErr ? '기간 예약 현황을 확인하지 못했습니다. 다시 시도해 주세요.' : '기간 예약 현황을 확인한 뒤 예약할 수 있습니다.', tone: 'muted'};
    const v = R.validatePeriodBooking({title, startDate: f.sd, startTime: f.st, endDate: f.ed, endTime: f.et});
    const hard = v.errors.filter(x => !/예약명/.test(x));
    if (hard.length) return {ok: false, text: hard[0], tone: 'bad'};
    const hit = R.resConflictRange(s.span, v.start12, v.end12);
    if (hit) return {ok: false, text: `${resPeriod(hit.start)} ~ ${resPeriod(hit.end)} ${hit.title}${hit.who ? '(' + hit.who + ')' : ''} 예약과 겹칩니다. 기간을 바꾸세요.`, tone: 'bad'};
    const span = `${f.auto && f.moved ? '그 전에는 다른 예약이 있어 가장 빠른 빈 기간으로 잡았습니다. ' : ''}${ymdDash(f.sd)} ${f.st} ~ ${ymdDash(f.ed)} ${f.et}(${v.days}일)`;
    return title ? {ok: true, text: `${span} 비어 있습니다.`, tone: 'good'} : {ok: false, text: `${span} 비어 있습니다. 예약명을 쓰면 예약할 수 있습니다.`, tone: 'muted'};
  }
  function resFormState() {
    const s = resState(), f = s.form;
    if (resIsPeriod(s)) return resPeriodState(s);
    if (!resInScope(s) || !s.bookings) return {ok: false, text: '예약 현황을 확인한 뒤 예약할 수 있습니다.', tone: 'muted'};
    if (typeof R.validateBooking !== 'function') return {ok: false, text: '', tone: 'muted'};
    const v = R.validateBooking({title: f.title, date: s.date, start: f.start, end: f.end});
    const hard = v.errors.filter(x => !/예약명/.test(x));
    if (hard.length) return {ok: false, text: hard[0], tone: 'bad'};
    const hit = typeof R.resConflict === 'function' ? R.resConflict(s.bookings, s.date, f.start, f.end) : null;
    if (hit) return {ok: false, text: `${resHm(hit.start.slice(0, 8) === s.date ? hit.start : s.date + '0000')}~${hit.end.slice(0, 8) === s.date ? resHm(hit.end) : '24:00'} ${hit.title}${hit.who ? '(' + hit.who + ')' : ''} 예약과 겹칩니다. 다른 시간을 고르세요.`, tone: 'bad'};
    if (!String(f.title || '').trim()) return {ok: false, text: `${f.start}~${f.end} 비어 있습니다. 예약명을 쓰면 신청할 수 있습니다.`, tone: 'muted'};
    return {ok: true, text: `${f.start}~${f.end} 비어 있습니다.`, tone: 'good'};
  }
  function resPaintStatus() {
    const st = resFormState(), s = resState(), el = $('#resStatus'), b = $('#resBookBtn');
    if (el) { el.textContent = (st.tone === 'good' ? '✓ ' : st.tone === 'bad' ? '✗ ' : '') + st.text; el.className = 'res-status res-' + st.tone; }
    if (b) { const busy = resBtnBusy(s); b.disabled = !st.ok || busy; if (!busy && b.classList.contains('keep')) { b.classList.remove('keep', 'new'); b.style.minWidth = ''; b.innerHTML = resBtnHtml(s); } }
  }
  // 예약 단추: 누른 자리에서 '예약 중'과 결과를 보인다. 결과는 잠깐(4초) 보이고, 그 전에 칸을 고치면 바로 원래 단추로 돌아간다(같은 예약을 두 번 누르지 않게 그동안은 잠근다).
  const resBtnBusy = s => !!(s.confirm || s.done && s.done.btn);
  function resBtnHtml(s) {
    const appr = ((s.list || []).find(r => r.resSeq === s.sel) || {}).apprYn === 'Y';
    return s.confirm ? `<span class="spin"></span>${appr ? '신청 중' : '예약 중'}` : resBtnBusy(s) ? `${ic('check')}${s.done.appr ? '승인 대기' : '예약됨'}` : appr ? '예약 신청 (승인 요청)' : '예약하기';
  }

  // v1.218 자원별 하루 보기: 자원을 하나씩 눌러 보지 않아도 그날 어느 자원이 언제 비었는지 한눈에 본다. 빈 곳을 누르면 그 자원·시간이 예약 칸에 들어간다.
  const RES_FROM = 7, RES_TO = 22;
  function resBoardHtml(s) {
    if (!s.list || s.list.length < 2 || !resInScope(s)) return '';
    if (s.allErr) return ''; // 아래 '이 날의 예약 시간표'가 같은 실패를 알리고 다시 읽게 한다
    const span = RES_TO - RES_FROM, wh = resWh(), pct = m => Math.max(0, Math.min(100, (m / 60 - RES_FROM) / span * 100)), day = b => { const f = v => v.slice(0, 8) < s.date ? 0 : v.slice(0, 8) > s.date ? 1440 : +v.slice(8, 10) * 60 + +v.slice(10, 12); return [f(b.start), f(b.end)]; };
    const rows = s.list.map(r => {
      const l = s.all ? s.all.filter(b => String(b.resSeq) === String(r.resSeq)).map(b => [...day(b), b]).filter(x => x[1] > x[0]) : null;
      return `<div class="rb-row${r.resSeq === s.sel ? ' on' : ''}"><div class="rb-n">${esc(r.name)}<small>${!l ? '확인 중' : l.length ? `예약 ${l.length}건` : '비어 있음'}</small></div><div class="rb-t" data-act="resSlot" data-v="${esc(r.resSeq)}" title="빈 곳을 누르면 그 시간으로 예약 칸을 채웁니다"><u style="left:${pct(wh.startMin)}%;width:${pct(wh.endMin) - pct(wh.startMin)}%"></u>${(l || []).map(([a, z, b]) => `<span class="rb-b${/^(RE|10)$/.test(b.status) ? ' wait' : ''}" style="left:${pct(a)}%;width:${Math.max(1, pct(z) - pct(a))}%" title="${esc(`${resPeriod(b.start)} ~ ${resPeriod(b.end)} · ${b.title}${b.who ? ' · ' + b.who : ''}`)}">${esc(b.title)}${b.who ? ` · ${esc(b.who)}` : ''}</span>`).join('')}</div>${l && l.length ? `<ul class="rb-l">${l.map(([, , b]) => `<li>${esc(`${b.start.slice(0, 8) === b.end.slice(0, 8) ? `${resHm(b.start)}~${resHm(b.end)}` : `${resPeriod(b.start)} ~ ${resPeriod(b.end)}`} · ${b.title}${b.who ? ' · ' + b.who : ''}`)}</li>`).join('')}</ul>` : ''}</div>`;
    }).join('');
    return `<section class="card2 rb" aria-label="자원별 하루 보기"><div class="ct">자원별 하루 보기 <span class="muted">${esc(ymdDash(s.date))}(${wdName(s.date)}) · 진한 칸이 예약된 시간 · 빈 곳을 누르면 예약 칸에 들어갑니다</span></div><div class="rb-in"><div class="rb-h" aria-hidden="true">${Array.from({length: Math.floor(span / 3) + 1}, (_, i) => `<span style="left:${i * 3 / span * 100}%">${RES_FROM + i * 3}시</span>`).join('')}</div>${rows}</div></section>`;
  }
  async function resSlot(seq, x, box) {
    const m = Math.max(0, Math.floor((RES_FROM * 60 + (x - box.left) / box.width * (RES_TO - RES_FROM) * 60) / 30) * 30), a = R.minToHm(m), z = R.minToHm(Math.min(m + 60, 23 * 60 + 30));
    resSyncForm();
    const s = resState(), date = s.date, pick = s.slotPick = {}; // 마지막에 누른 칸만 예약 칸에 넣는다
    if (s.sel !== seq || !s.bookings) { if (s.sel !== seq) { s.sel = seq; resInvalidate(); s.slotPick = pick; } await resLoad(true); if (S.res !== s || s.slotPick !== pick || s.sel !== seq || s.date !== date || !resInScope(s)) return; }
    if (resIsPeriod(s)) { s.pform.st = a; s.pform.auto = false; } else { s.form.start = a; s.form.end = z; s.form.auto = false; }
    s.check = null; s.done = null;
    renderMain(); const t = $('#resTitle'); if (t) t.focus();
  }

  function vResource() {
    if (!allowed('resource')) return pgh('일정·예약', '관리자 설정으로 꺼져 있습니다', '');
    const s = resState();
    if (!s.date) s.date = resToday();
    if (!resOwnerValid(s.owner)) return pgh('일정·예약', '로그인 정보 변경을 확인한 뒤 다시 조회할 수 있습니다', '');
    const sel = (s.list || []).find(r => r.resSeq === s.sel);
    const scoped = resInScope(s), bookings = scoped ? s.bookings : null, err = scoped ? s.err : '';
    const upcoming = scoped ? s.upcoming : null, upcomingErr = scoped ? s.upcomingErr : '';
    const opts = resTimeOpts();
    const selOpt = cur => opts.map(o => `<option value="${o}" ${o === cur ? 'selected' : ''}>${o}</option>`).join('');
    const me = (S.raw && S.raw.principal && S.raw.principal.name) || '';
    const fmtB = b => `${b.start.slice(4, 6)}/${b.start.slice(6, 8)}${b.end.slice(0, 8) !== b.start.slice(0, 8) ? `~${b.end.slice(4, 6)}/${b.end.slice(6, 8)}` : ''} ${resHm(b.start)}~${resHm(b.end)}`;
    const retry = (label, error) => `<div class="box warn">${label}: ${esc(error)} <button class="btn sm" data-act="resReload">다시 시도</button></div>`;
    const appr = sel && sel.apprYn === 'Y';
    const st = resFormState();
    const durs = [['60', '1시간'], ['120', '2시간'], ['240', '4시간'], ['day', '근무시간(09~18)']];
    const period = resIsPeriod(s), pf = s.pform;
    const dfield = (...a) => typeof dateField === 'function' ? dateField(...a) : '';
    const tsel = (id, cur, label) => `<label class="vh" for="${id}">${label}</label><select class="inp" id="${id}">${selOpt(cur)}</select>`;
    const when = period
      ? `<div class="res-f"><span>기간</span><div class="res-time">${dfield('resPSD', ymdDash(pf.sd || s.date), '시작일', {maxOf: 'resPED'})}${tsel('resPST', pf.st, '시작 시각')} ~ ${dfield('resPED', ymdDash(pf.ed || pf.sd || s.date), '종료일', {minOf: 'resPSD'})}${tsel('resPET', pf.et, '종료 시각')}
          <span class="seg" role="group" aria-label="예약 기간">${[['7', '1주'], ['14', '2주'], ['month', '그 달 말일까지']].map(([v, n]) => `<button type="button" class="chip" data-act="resPDur" data-v="${v}">${n}</button>`).join('')}</span></div></div>`
      : `<div class="res-f"><span>일시</span><div class="res-time"><b>${esc(ymdDash(s.date))}(${wdName(s.date)})</b>
          <label class="vh" for="resStart">시작</label><select class="inp" id="resStart">${selOpt(s.form.start)}</select> ~ <label class="vh" for="resEnd">종료</label><select class="inp" id="resEnd">${selOpt(s.form.end)}</select>
          <span class="seg" role="group" aria-label="사용 시간">${durs.map(([v, n]) => `<button type="button" class="chip" data-act="resDur" data-v="${v}">${n}</button>`).join('')}</span></div></div>`;
    const form = `<section class="box res-book" id="resForm" aria-label="예약하기" aria-busy="${s.confirm}">
        <div class="res-book-h"><h2>예약하기</h2><span class="muted">${esc(sel ? sel.name : '')} · ${period ? '기간으로 예약' : `${esc(ymdDash(s.date))}(${wdName(s.date)})`}${appr ? ' · 관리자 승인 필요' : ''}</span></div>
        <label class="res-f"><span>예약명</span><input class="inp" id="resTitle" value="${esc(s.form.title)}" placeholder="${period ? '예) 행사 홍보 영상 송출' : '예) 학교 방문, 교육 참석'}" autocomplete="off"></label>
        ${when}
        <label class="res-f"><span>내용 <small class="muted">(선택)</small></span><input class="inp" id="resDesc" value="${esc(s.form.desc || '')}" placeholder="${appr ? '예) 행선지·목적 (승인 담당자가 봅니다)' : '예) 사용 목적'}" autocomplete="off"></label>
        <div class="res-act"><p id="resStatus" class="res-status res-${st.tone}" role="status" aria-live="polite">${st.tone === 'good' ? '✓ ' : st.tone === 'bad' ? '✗ ' : ''}${esc(st.text)}</p>
          <span class="res-go">${s.done && !s.mineOff ? '<button type="button" class="btn" data-act="resMineGo">내 예약 보기</button>' : ''}<button class="btn primary wait-btn${resBtnBusy(s) ? ' keep' : ''}${s.done && s.done.btn === 2 ? ' new' : ''}" id="resBookBtn" data-act="resBook" ${resBtnBusy(s) && s.btnW ? `style="min-width:${+s.btnW}px"` : ''} ${!st.ok || resBtnBusy(s) ? 'disabled' : ''}>${resBtnHtml(s)}</button></span></div>
        ${s.check && !s.check.ok ? `<div role="alert" class="box warn u-mt-10px">${s.check.errors.map(x => `<div>✗ ${esc(x)}</div>`).join('')}</div>` : ''}
        ${s.done ? `<div role="status" aria-live="polite" class="box tip u-mt-10px"><b>${esc(s.done.head)}</b> ${esc(s.done.text)}<div class="muted">${s.done.appr ? '승인되면 아래 내 예약 현황에서 ‘승인 완료’로 바뀝니다. ' : ''}변경·취소는 그룹웨어 자원 화면의 ‘나의예약현황’에서 합니다.</div></div>` : ''}
      </section>`;
    const mine = s.mine, mineErr = s.mineErr;
    const inactive = b => ['RJ', 'CR', 'CA', 'AC'].includes(String(b.status || '').trim());
    const hidden = mine ? mine.filter(inactive).length : 0;
    const mineList = mine ? mine.filter(b => s.showInactive || !inactive(b)).sort((a, b) => (a.end < resToday() + '0000') - (b.end < resToday() + '0000') || a.start.localeCompare(b.start)) : null;
    const mineHtml = s.mineOff ? '' : `<h2 id="resMine" tabindex="-1">내 예약 현황 ${mineList && (!mine.more || mineList.length) ? `<span class="muted">${mineList.length}건 · 승인 대기 ${mineList.filter(x => ['RE', '10'].includes(x.status)).length}건</span>` : ''}</h2>
      ${mine ? `<div class="bar"><button type="button" class="btn sm" data-act="resHistory" aria-pressed="${!!s.showInactive}">${s.showInactive ? '취소·반려 숨기기' : `취소·반려 보기${hidden ? ` ${hidden}건` : ''}`}</button><span class="muted">최근 30일~앞으로 90일 · 조회된 예약${mine.more ? ' · 예약이 더 있을 수 있습니다' : ''}</span></div>` : ''}
      ${mineErr ? retry('내 예약 현황을 확인할 수 없습니다', mineErr) : !mine ? '<div class="list"><div class="empty" role="status">내 예약 현황을 조회하는 중입니다…</div></div>' : mineList.length ? `<div class="list">${mineList.slice(0, s.mineShowAll ? undefined : 15).map(b => `<div class="row res-mine"><span class="muted">${esc(fmtB(b))}</span><div class="mn"><div class="t">${esc(b.title)}</div><div class="muted">${esc(b.name)}${b.desc ? ' · ' + esc(b.desc) : ''}</div></div><div class="w">${resBadge(b.status)}${b.url ? `<button type="button" class="btn sm" data-act="openUrl" data-url="${esc(b.url)}" data-title="${esc(b.title || b.name)}" aria-label="${esc(`${fmtB(b)} ${b.name} ${b.title} 예약, 그룹웨어에서 열기`)}">열기</button>` : ''}</div></div>`).join('')}</div>${mineList.length > 15 ? `<button type="button" class="btn sm" data-act="resMineMore">${s.mineShowAll ? '간단히 보기' : `나머지 ${mineList.length - 15}건 더 보기`}</button>` : ''}` : mine.more ? '' : `<div class="gv-empty">${hidden && !s.showInactive ? '표시할 예약이 없습니다. 취소·반려 이력은 위에서 확인할 수 있습니다.' : '조회된 내 예약이 없습니다'}</div>`}`;
    const body = !s.list ? err ? retry('자원 정보를 읽지 못했습니다', err) : '<div role="status">자원 목록을 조회하는 중입니다…</div>'
      : !s.list.length ? '<div class="empty"><b>예약할 수 있는 자원이 없습니다</b></div>'
      : `<div class="bar">${segBar('자원 고르기', 'resSel', s.list.map(r => [r.resSeq, r.name]), s.sel)}
          <span class="keep"><button class="btn sm icon" data-act="resDay" data-v="-1" aria-label="이전 날">${ic('back')}</button>
          ${typeof dateField === 'function' ? dateField('resDate', ymdDash(s.date), '예약 날짜', {}) : ''}
          <button class="btn sm icon u-transform-scalex-1" data-act="resDay" data-v="1" aria-label="다음 날">${ic('back')}</button>
          <button class="btn sm" data-act="resDay" data-v="0">오늘</button></span></div>
        ${resBoardHtml(s)}
        ${form}
        <div class="card2"><div class="ct">이 날의 예약 시간표 <span class="muted">가용 시간 기준 ${resWh().start}~${resWh().end}</span></div>
          ${err ? retry('예약 현황과 가용 시간을 확인할 수 없습니다', err) : bookings ? resTimeline(bookings, s.date, opts, me) : '<div class="muted" role="status">예약 현황을 조회하는 중입니다. 가용 시간을 조회하는 중입니다…</div>'}</div>
        ${mineHtml}
        <h2>다가오는 예약 <span class="muted">${esc(sel ? sel.name : '')}${upcoming ? ` · ${upcoming.length}건${upcoming.length > 12 ? ' · 최대 12건 표시' : ''}` : ''}</span></h2>
        ${scoped && s.request.upFrom ? `<div class="muted">${ymdDash(s.request.upFrom)}~${ymdDash(s.request.upTo)}</div>` : ''}
        ${upcomingErr ? retry('다가오는 예약을 확인할 수 없습니다', upcomingErr) : !upcoming ? '<div class="list"><div class="empty" role="status">다가오는 예약을 조회하는 중입니다…</div></div>' : upcoming.length ? `<div class="list">${upcoming.slice(0, 12).map(b => `<div class="row res-mine"><span class="muted">${esc(fmtB(b))}</span><div class="mn"><div class="t">${esc(b.title)} ${resBadge(b.status)}</div></div><div class="w">${esc(b.who)}${me && b.who === me ? ' (나)' : ''}</div></div>`).join('')}</div>` : '<div class="gv-empty">다가오는 예약이 없습니다</div>'}`;
    if (s.done && s.done.btn === 2) s.done.btn = 1; // 체크를 그리는 움직임은 처음 한 번만
    return `${pgh('일정·예약')}${typeof natLine === 'function' ? natLine('resource') : ''}${body}`;
  }

  // 출장 준비 창이 묻는 관용차량 예약: 고른 날들(YYYYMMDD)의 예약을 한 번 읽고, 시각을 주면 겹치는 예약(없으면 null)을 찾는 함수를 돌려준다.
  // 차가 여러 대면 한 대라도 비어 있으면 null. 읽지 못하거나 어느 차인지 알 수 없으면 던진다(비었다고 하지 않는다).
  async function resCarSlots(days) {
    if (!allowed('resource')) throw new Error('자원 예약을 쓸 수 없습니다');
    const owner = resOwner(), cars = (await GW.resourceList()).filter(r => r.useYn !== 'N' && R.resKindOf(r) === 'car');
    if (!cars.length) throw new Error('관용차량을 찾지 못했습니다');
    const rows = await GW.resourceBookings({from: days[0], to: days[days.length - 1], resSeqs: cars.map(r => r.resSeq)});
    if (!resOwnerValid(owner) || !Array.isArray(rows) || (cars.length > 1 && rows.some(b => !b || !cars.some(r => String(r.resSeq) === String(b.resSeq))))) throw new Error('관용차량 예약을 확인할 수 없습니다');
    const lists = cars.map(r => resRows(rows, r.resSeq));
    return (start, end) => {
      const hits = lists.map(l => { for (const d of days) { const b = R.resConflict(l, d, start, end); if (b) return {date: d, start: b.start.slice(0, 8) === d ? resHm(b.start) : '00:00', end: b.end.slice(0, 8) === d ? resHm(b.end) : '24:00'}; } return null; });
      return hits.every(Boolean) ? hits[0] : null;
    };
  }

  function resEnsure() {
    if (!allowed('resource')) return;
    const s = resState();
    if (resOwnerValid(s.owner) && (!resInScope(s) || (!s.busy && !s.bookings && !s.err))) resLoad();
  }
  function resRender() { if (S.view === 'resource') { resSyncForm(); renderMain(); } }
  function resRows(rows, sel) {
    const stamp = v => /^\d{8}(?:(?:[01]\d|2[0-3])[0-5]\d|2400)$/.test(v) && resOnDate(v.slice(0, 8)).toJSON()?.startsWith(ymdDash(v.slice(0, 8)));
    const matched = Array.isArray(rows) && rows.filter(b => !b?.resSeq || String(b.resSeq) === String(sel));
    if (!matched || matched.some(b => !b || typeof b.start !== 'string' || typeof b.end !== 'string' || !stamp(b.start) || !stamp(b.end) || b.start.endsWith('2400') || b.end <= b.start)) throw new Error('예약 날짜·시간을 확인할 수 없는 응답입니다');
    return matched;
  }
  // 아직 손대지 않은 예약 칸이면 그날의 다음 빈 시간(1시간)으로 채운다.
  function resAutoTimes(s) {
    if (!s.form.auto || !s.bookings || typeof R.resDefaultTimes !== 'function') return;
    const t = R.resDefaultTimes({date: s.date, bookings: s.bookings, dayStart: resWh().startMin});
    if (t) { s.form.start = t.start; s.form.end = t.end; }
  }
  async function resLoadMine(s) {
    if (typeof GW.myReservations !== 'function') { s.mineOff = true; return; } // 이 조회가 없는 수집기(옛 북마크)에서는 칸을 숨긴다
    const owner = s.owner, today = resToday(), request = s.mineRequest = {};
    try {
      const rows = await GW.myReservations({from: resShift(today, -30), to: resShift(today, 90)});
      if (S.res === s && s.mineRequest === request && resOwnerValid(owner)) { s.mine = rows; s.mineErr = ''; }
    } catch (e) { if (S.res === s && s.mineRequest === request && resOwnerValid(owner)) { s.mine = null; s.mineErr = String(e?.message || e).slice(0, 100); logError('resource.mine', s.mineErr); } }
  }
  async function resLoad(force) {
    const s = resState();
    if (!resOwnerValid(s.owner) || (!force && s.busy && resInScope(s))) return;
    if (!s.date) s.date = resToday();
    const q = s.request = {owner: s.owner, date: s.date, sel: s.sel};
    const active = () => s.request === q && resInScope(s, q);
    const fail = (field, e) => { if (active()) { s[field] = String(e?.message || e).slice(0, 100); logError('resource', s[field]); } };
    s.busy = true; s.err = ''; s.upcomingErr = ''; s.bookings = null; s.upcoming = null; s.check = null; s.span = null; s.spanErr = ''; s.all = null; s.allErr = '';
    try {
      let listRead = null;
      const raw = s.list || (listRead = await GW.resourceList()).filter(r => r.useYn !== 'N');
      if (listRead && typeof contractNote === 'function') contractNote('resourceList', listRead);
      const list = typeof R.resSortList === 'function' ? R.resSortList(raw) : raw; // 관용차량을 첫 번째로
      if (!active()) return;
      s.list = list;
      s.sel = q.sel = (list.find(r => r.resSeq === q.sel) || list[0])?.resSeq || '';
      if (s.titleSel !== s.sel) {
        const previous = list.find(r => r.resSeq === s.titleSel);
        const selected = list.find(r => r.resSeq === s.sel);
        if (!s.form.title || s.form.title === resDefaultTitle(previous)) s.form.title = resDefaultTitle(selected);
        s.titleSel = s.sel;
      }
      if (!q.sel) { s.bookings = []; return; }
      const today = resToday();
      q.upFrom = q.date > today ? q.date : today;
      q.upTo = resShift(q.upFrom, 30);
      const read = async (field, err, from, to) => {
        try {
          const rows = await GW.resourceBookings({from, to, resSeqs: [q.sel]});
          if (typeof contractNote === 'function') contractNote('resourceBookings', rows);
          if (active()) s[field] = resRows(rows, q.sel)
            .filter(b => b.start.slice(0, 8) <= to && (b.end.slice(0, 8) > from || R.bookingSpanOnDay(b, from)))
            .sort((a, b) => a.start.localeCompare(b.start));
          if (active() && field === 'bookings') resAutoTimes(s);
          if (active() && field === 'span') resAutoPeriod(s);
        } catch (e) { fail(err, e); }
        if (active()) resRender();
      };
      if (S.view === 'resource') renderMain();
      if (!s.mine && !s.mineErr && !s.mineOff) resLoadMine(s).then(() => { if (S.res === s) resRender(); });
      // 자원별 하루 보기: 그날 모든 자원의 예약을 한 번에 읽는다. 어느 자원인지 알 수 없는 줄이 있으면 비었다고 하지 않고 보이지 않는다.
      const readAll = async () => {
        if (list.length < 2) return;
        try {
          const rows = await GW.resourceBookings({from: q.date, to: q.date, resSeqs: list.map(r => r.resSeq)});
          if (!Array.isArray(rows) || rows.some(b => !b || !list.some(r => String(r.resSeq) === String(b.resSeq)))) throw new Error('자원을 확인할 수 없는 예약이 있습니다');
          const ok = list.flatMap(r => resRows(rows.filter(b => String(b.resSeq) === String(r.resSeq)), r.resSeq));
          if (active()) s.all = ok;
        } catch (e) { fail('allErr', e); }
        if (active()) resRender();
      };
      // 기간 예약 자원은 시작일부터 400일 안의 예약을 한 번에 읽어 기간 겹침을 본다(기간은 최대 366일).
      readAll(); // 기다리지 않는다: 하루 보기가 늦어도 예약 칸은 바로 쓴다
      await Promise.all([read('bookings', 'err', q.date, q.date), read('upcoming', 'upcomingErr', q.upFrom, q.upTo), ...(resIsPeriod(s) ? [read('span', 'spanErr', q.date, resShift(q.date, 400))] : [])]);
    } catch (e) { fail('err', e); }
    finally { if (active()) { s.busy = false; resRender(); } }
  }
  // 기간 칸을 아직 손대지 않았으면 고른 날부터 가장 빠른 빈 1주(09:00~18:00)로 채운다.
  function resAutoPeriod(s) {
    const f = s.pform;
    if (!f.auto || !s.span || typeof R.resDefaultPeriod !== 'function') return;
    const p = R.resDefaultPeriod({date: s.date, bookings: s.span, startTime: resWh().start, endTime: resWh().end});
    if (p) { f.sd = p.startDate; f.st = p.startTime; f.ed = p.endDate; f.et = p.endTime; f.moved = p.startDate !== s.date && p.startDate !== resToday(); }
    else { f.sd = s.date; f.ed = s.date; f.moved = false; }
  }
  function resPDur(v) {
    resSyncForm(); const s = resState(), f = s.pform;
    if (!f.sd) return;
    if (v === 'month') f.ed = R.resMonthEnd(f.sd); else { const n = Number(v); if (!(n > 0)) return; f.ed = resShift(f.sd, n - 1); }
    f.auto = false; s.check = null; s.done = null; renderMain();
  }
  // 기간 칸이 바뀌면: 시작일이 바뀌면 그 날로 현황을 다시 읽고, 그 밖에는 상태 줄만 고친다.
  function resPChange(id) {
    const s = resState(), f = s.pform;
    f.auto = false; resSyncForm(); s.check = null; s.done = null;
    if (f.ed && f.sd && f.ed < f.sd) f.ed = f.sd;
    if (id === 'resPSD' && f.sd && f.sd !== s.date) { s.date = f.sd; s.rev++; return resLoad(true); }
    renderMain();
  }
  /** 적던 예약(직접 쓴 예약명·내용, 고른 시간)이 있거나 예약을 올리는 중인지. */
  function resUnsaved() {
    const s = S.res, f = s && s.form; if (!f) return false;
    const v = (id, x) => String(($('#' + id) || {value: x}).value || '').trim(), title = v('resTitle', f.title);
    return !!(s.confirm || f.auto === false || (s.pform && s.pform.auto === false) || v('resDesc', f.desc) || (title && title !== resDefaultTitle((s.list || []).find(r => r.resSeq === s.sel))));
  }
  function resSyncForm() {
    const s = resState();
    const t = $('#resTitle'), a = $('#resStart'), z = $('#resEnd'), d = $('#resDesc');
    const psd = $('#resPSD'), pst = $('#resPST'), ped = $('#resPED'), pet = $('#resPET'), f = s.pform;
    if (f && !f.auto) { if (psd && psd.value) f.sd = psd.value.replace(/-/g, ''); if (pst) f.st = pst.value; if (ped && ped.value) f.ed = ped.value.replace(/-/g, ''); if (pet) f.et = pet.value; }
    if (t) s.form.title = t.value;
    // 시간을 아직 손대지 않았으면(auto) 화면의 칸보다 자동으로 고른 빈 시간이 우선이다(다시 그리기 전에 옛 값으로 덮지 않게).
    if (a && !s.form.auto) s.form.start = a.value;
    if (z && !s.form.auto) s.form.end = z.value;
    if (d) s.form.desc = d.value;
  }
  const resInvalidate = () => { const s = resState(); s.rev++; s.slotPick = null; s.check = null; s.done = null; s.form.auto = true; s.pform.auto = true; };
  function resDay(v) { resSyncForm(); const s = resState(); const n = Number(v); s.date = n ? resShift(s.date || resToday(), n) : resToday(); resInvalidate(); return resLoad(true); }
  function resSel(v) { resSyncForm(); resState().sel = v; resInvalidate(); return resLoad(true); }
  // 시간표의 빈 칸 → 예약 칸(1시간, 빈 칸이 더 짧으면 그만큼)을 채우고 예약명으로 간다.
  function resFree(a, z) {
    resSyncForm(); const s = resState(); if (!resInScope(s) || !s.bookings) return;
    if (resIsPeriod(s)) { const f = s.pform; f.sd = s.date; f.st = a; if (!f.ed || f.ed < f.sd) f.ed = f.sd; f.auto = false; s.check = null; s.done = null; renderMain(); return; }
    const m = v => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
    s.form.start = a; s.form.end = R.minToHm(Math.min(m(z), m(a) + 60)); s.form.auto = false; s.check = null; s.done = null;
    renderMain(); const t = $('#resTitle'); if (t) t.focus();
  }
  // 사용 시간 단추: 시작 시각에서 1·2·4시간, 또는 근무시간 09:00~18:00.
  function resDur(v) {
    resSyncForm(); const s = resState(); const m = x => Number(x.slice(0, 2)) * 60 + Number(x.slice(3));
    if (v === 'day') { s.form.start = resWh().start; s.form.end = resWh().end; }
    else { const n = Number(v); if (!(n > 0)) return; s.form.end = R.minToHm(Math.min(m(s.form.start) + n, 23 * 60 + 30)); }
    s.form.auto = false; s.check = null; s.done = null; renderMain();
  }
  function resHistory() { resSyncForm(); const s = resState(); s.showInactive = !s.showInactive; s.mineShowAll = false; resRender(); }
  function resMineMore() { resSyncForm(); const s = resState(); s.mineShowAll = !s.mineShowAll; resRender(); }
  function resReload() { resSyncForm(); resInvalidate(); const s = resState(); s.mine = null; s.mineErr = ''; return resLoad(true); }
  // [예약하기] 한 번: 화면의 값을 그 순간 고정해 확인하고 그룹웨어에 올린다(그룹웨어가 중복·한도·지난 시각을 저장 직전에 다시 확인).
  async function resBook(ev) {
    if (gated('resource')) return;
    if (ev && ev.isTrusted === false) return; // 사람이 직접 누른 클릭만 인정
    const s = resState();
    if (s.confirm || !resOwnerValid(s.owner)) return;
    resSyncForm();
    const sel = (s.list || []).find(r => r.resSeq === s.sel);
    const period = resIsPeriod(s), pf = s.pform;
    if (!sel || !resInScope(s) || !s.bookings || (period && !s.span)) return;
    const p = Object.freeze({resSeq: sel.resSeq, date: s.date, title: String(s.form.title || '').trim(), start: s.form.start, end: s.form.end, desc: String(s.form.desc || '').trim(), sd: pf.sd, st: pf.st, ed: pf.ed, et: pf.et});
    // 기간 예약(LED 패널)은 시작일 시각~종료일 시각 한 건, 그 밖의 자원은 고른 날의 시간대 한 건
    const v = period ? R.validatePeriodBooking({title: p.title, startDate: p.sd, startTime: p.st, endDate: p.ed, endTime: p.et}) : R.validateBooking({title: p.title, date: p.date, start: p.start, end: p.end});
    const hit = !v.ok ? null : period ? R.resConflictRange(s.span, v.start12, v.end12) : typeof R.resConflict === 'function' ? R.resConflict(s.bookings, p.date, p.start, p.end) : null;
    if (!v.ok || hit) { s.check = {ok: false, errors: v.ok ? [period ? '그 기간에 이미 예약이 있습니다. 기간을 바꾸세요.' : '같은 시간에 이미 예약이 있습니다. 다른 시간을 고르세요.'] : v.errors}; renderMain(); return; }
    const when = period ? `${ymdDash(p.sd)} ${p.st} ~ ${ymdDash(p.ed)} ${p.et}(${v.days}일)` : `${ymdDash(p.date)}(${wdName(p.date)}) ${p.start}~${p.end}`;
    const whenLog = period ? `${ymdDash(p.sd)} ${p.st} ~ ${ymdDash(p.ed)} ${p.et}` : `${ymdDash(p.date)} ${p.start}~${p.end}`;
    const owner = s.owner, submittedRev = ++s.rev;
    s.check = null; s.done = null; s.confirm = true; s.btnW = ($('#resBookBtn') || {}).offsetWidth || 0; renderMain();
    // 사용 기록: 올린 뒤 예약 현황을 다시 읽어 같은 예약이 보일 때만 완료(done)로 적는다
    const end = typeof usageTask === 'function' ? usageTask('reserve') : () => {};
    const start12 = period ? v.start12 : p.date + p.start.replace(':', ''), end12 = period ? v.end12 : p.date + p.end.replace(':', '');
    let outcome = 'fail';
    try {
      const out = await GW.reserveResource({resSeq: p.resSeq, title: p.title, start: start12, end: end12, desc: p.desc, ...(period ? {period: true} : {})});
      if (!out || out.ok !== true || (out.verifiedAfterTimeout && out.identityVerified !== true)) throw Object.assign(new Error('저장 여부 미확인. 그룹웨어 나의예약현황에서 확인하기 전에는 다시 예약하지 마세요.'), {code: 'UNKNOWN'});
      outcome = out.identityVerified === true ? 'done' : 'unsure';
      if (S.res !== s || !resOwnerValid(owner)) return;
      const appr = !!out.needsApproval;
      // 기다리는 사이 자원·날짜·칸을 바꿨으면 새로 적은 것이다: 단추에 앞 결과를 붙이지 않고(아래 글로만 알린다) 적은 값도 지우지 않는다
      const kept = s.rev === submittedRev && s.sel === p.resSeq && s.date === p.date && ['title', 'start', 'end', 'desc'].every(k => String(s.form[k] || '').trim() === String(p[k] || '')) && (!period || ['sd', 'st', 'ed', 'et'].every(k => s.pform[k] === p[k]));
      s.done = {head: appr ? '예약을 신청했습니다(승인 대기).' : '예약했습니다.', text: `${sel.name} ${when} “${p.title}”`, appr, btn: kept ? 2 : 0};
      { const d = s.done; setTimeout(() => { d.btn = 0; if (S.res === s && S.view === 'resource') resPaintStatus(); }, 4000); }
      logActionRecord({command: `자원 예약: ${sel.name}`, type: '자원', target: p.title, summary: `${whenLog} 예약을 올렸습니다${appr ? '(승인 대기)' : ''}.`, steps: [], verified: true});
      if (kept) { s.form.title = resDefaultTitle(sel); s.form.desc = ''; s.form.auto = true; s.pform.auto = true; }
      if (S.view !== 'resource') toast(appr ? '예약을 신청했습니다. 관리자 승인을 기다립니다.' : '예약했습니다.'); // 예약 화면에서는 누른 단추와 그 아래 글로 알린다
      s.confirm = false; s.mine = null; s.mineErr = '';
      await resLoad(true);
      const flat = x => String(x || '').replace(/\s+/g, ' ').trim();
      if (resInScope(s) && s.sel === p.resSeq && [...(s.bookings || []), ...(s.span || [])].some(b => !['RJ', 'CR', 'CA', 'AC'].includes(String(b.status || '').trim()) && b.start === start12 && b.end === end12 && flat(b.title) === flat(p.title))) outcome = 'done';
      if (S.res === s) resRender();
    } catch (e) {
      if (e.code === 'UNKNOWN' || e.code === 'TIMEOUT') outcome = 'unsure';
      if (S.res !== s || !resOwnerValid(owner)) return;
      s.confirm = false;
      s.check = {ok: false, errors: [(e.code === 'UNKNOWN' || e.code === 'TIMEOUT' ? '저장 여부 미확인. 중복 예약 방지를 위해 그룹웨어에서 먼저 확인하세요: ' : '예약하지 못했습니다: ') + String(e.message || e).slice(0, 120)]};
      logError('reserve', e.message);
      renderMain();
    } finally { end(outcome); }
  }
  function resGo() {
    const d = $('#resDate');
    if (!d?.value || !/^\d{4}-\d{2}-\d{2}$/.test(d.value)) return;
    resState().date = d.value.replace(/-/g, '');
    return resReload();
  }
  // 고르는 동안 겹침·지난 시각을 바로 알린다(화면을 다시 그리지 않아 입력 중인 칸이 그대로다).
  if (typeof root === 'object' && root && typeof root.addEventListener === 'function') root.addEventListener('input', e => {
    const id = e.target && e.target.id;
    if (!['resTitle', 'resStart', 'resEnd', 'resDesc', 'resPST', 'resPET'].includes(id)) return;
    if (id === 'resStart' || id === 'resEnd') resState().form.auto = false;
    if (id === 'resPST' || id === 'resPET') resState().pform.auto = false;
    resSyncForm();
    if (resState().done) resState().done.btn = 0;
    resPaintStatus();
  }, true);
  // 다른 영역(비서 대화)이 예약을 올린 뒤 예약 목록을 다시 읽게 한다(R2: S.res 는 일정·예약 영역만 바꾼다).
  function resForgetBookings() { if (S.res) { S.res.bookings = null; S.res.mine = null; S.res.mineErr = ''; } }
