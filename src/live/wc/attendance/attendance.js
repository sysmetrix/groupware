// GW 비서 · 근태·연차 (calendar heat grid)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 근태·연차 (calendar heat grid) -----
  function leaveTypesText(lv) {
    const b = lv?.balances, pending = lv?.breakdown?.inApproval;
    if (![b?.basic, b?.reward, b?.change].every(Number.isFinite)) return '유형별 잔여 확인 불가';
    return `기본연차 ${fmtDays(b.basic)} · 보상휴가 ${fmtDays(b.reward)} · 대체휴가 ${fmtDays(b.change)}` + (pending > 0 ? ` (잠정: 결재 중 ${fmtDays(pending)} 차감 전)` : '');
  }
  function leaveStamp() {
    const d = new Date(S.raw.collectedAt);
    return S.raw.collectedAt && Number.isFinite(+d) ? `${R.kstNow(d).date} ${hhmm(d)} 수집` : '';
  }
  function attTodayText() {
    const t = S.raw && S.raw.data && S.raw.data.attendance && S.raw.data.attendance.today;
    if (!t || t.error || typeof R.homeAttendanceLine !== 'function' || typeof homeHm !== 'function') return '';
    const come = homeHm(t.come), leave = homeHm(t.leave);
    if (!come && !leave) return '';
    return R.homeAttendanceLine({come, leave, workday: S.a && S.a.today ? S.a.today.isWorkday !== false : true, remaining: null, nowMin: typeof homeNowMin === 'function' ? homeNowMin() : null}).text;
  }
  // 평일(주말·휴일·휴가·외출·조퇴가 아닌 날)은 출퇴근 지문이 없어도 정상 근무다. 지문은 연장·휴일근무 신청일을 확인할 때만 본다.
  const LEAVE_LIKE = /휴가|연차|반차|병가|공가|보상|외출|조퇴|근무일대체/;
  // v1.87 올해 연차·휴가 사용 내역: 표 대신 달별로 묶은 목록. 줄을 누르면 위 달력의 그 날로 간다(goAttendanceDay).
  // 종류 색: 휴가·반차(기본), 외출·조퇴(주황), 대체·보상(초록). 유형 카드와 같은 색을 쓴다.
  const attKindCls = k => /외출|조퇴/.test(k) ? 'k-out' : /대체|보상/.test(k) ? 'k-comp' : /미분류/.test(k) ? 'k-etc' : 'k-leave';
  function attHistListHtml(list, total, all) {
    const DOW = ['일', '월', '화', '수', '목', '금', '토'], d8 = v => String(v || '').replace(/\D/g, '').slice(0, 8);
    const kind = u => String(u?.kind || '').trim() || '미분류';
    const days = u => (u.days == null || String(u.days).trim() === '' || !Number.isFinite(Number(u.days)) ? null : Number(u.days));
    const groups = [];
    for (const u of list) { const m = d8(u.start).slice(0, 6) || '?'; let g = groups[groups.length - 1]; if (!g || g.m !== m) groups.push(g = {m, items: []}); g.items.push(u); }
    const row = u => {
      const s = d8(u.start), e = d8(u.end), k = kind(u), dd = days(u);
      const dow = s.length === 8 ? DOW[new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))).getUTCDay()] : '';
      const info = String(R.appInfoLine(((myAppInfos(s) || []).find(i => i.item === u.kind) || (myAppInfos(s) || [])[0]) || null) || '').replace(/ \(결재 중\)$/, '');
      // '(12-07)외출(홍길동)'처럼 자동으로 붙은 제목은 날짜·종류와 같아 숨긴다
      const title = String(u.title || '').trim(), auto = /^\(\d{1,2}-\d{1,2}\)/.test(title) && title.includes(String(u.kind || '').trim());
      const st = u.approved === true ? '<span class="ah-st ok">결재 완료</span>' : u.approved === false ? '<span class="ah-st wait">진행 중</span>' : '<span class="ah-st">확인 불가</span>';
      const label = `${s ? Number(s.slice(4, 6)) + '월 ' + Number(s.slice(6, 8)) + '일' : '날짜 확인 불가'} ${k} ${dd == null ? '' : fmtDays(dd)}`;
      return `<li><button type="button" class="ah-row ${attKindCls(k)}" data-act="goAttendanceDay" data-v="${esc(s)}" ${s.length === 8 ? '' : 'disabled'} aria-label="${esc(label + ', 달력에서 보기')}"><span class="ah-date"><b>${s ? Number(s.slice(6, 8)) : '-'}</b><small>${dow}${e && e !== s ? '~' + Number(e.slice(4, 6)) + '/' + Number(e.slice(6, 8)) : ''}</small></span><span class="ah-kind">${esc(k)}</span><span class="ah-main"><b>${dd == null ? '-' : fmtDays(dd)}</b>${info ? `<small>${esc(info)}</small>` : ''}${title && !auto ? `<small class="ah-title">${esc(title)}</small>` : ''}</span>${st}</button></li>`;
    };
    const body = groups.map(g => {
      const sum = g.items.reduce((a, u) => (days(u) == null ? a : a + days(u)), 0), miss = g.items.some(u => days(u) == null);
      return `<li class="ah-grp"><div class="ah-mh"><b>${g.m === '?' ? '날짜 확인 불가' : Number(g.m.slice(4, 6)) + '월'}</b><span>${g.items.length}건 · ${miss ? '일부 확인 불가' : '합계 ' + fmtDays(sum)}</span></div><ul role="list">${g.items.map(row).join('')}</ul></li>`;
    }).join('');
    const more = total > 5 ? `<button class="btn sm ah-more" data-act="attHistToggle" aria-expanded="${all}" aria-controls="attHistTable">${all ? '최근 5건만 보기' : `전체 ${total}건 보기`}</button>` : '';
    return `<ul class="ah-list" id="attHistTable" role="list" aria-label="연차·휴가 사용 내역">${body}</ul>${more}`;
  }
  // v1.88 사용 내역 내려받기(엑셀·한글): 지금 고른 유형의 전체 내역(5건 줄임과 관계없이)을 같은 열로 만든다. 파일 만들기는 R.docExportXlsx/Hwpx.
  function attHistTable(docs = null) {
    const lv = S.raw && S.raw.data && S.raw.data.leave, st = S.att || {};
    const kind = u => String(u?.kind || '').trim() || '미분류', d8 = v => String(v || '').replace(/\D/g, '').slice(0, 8);
    const all = Array.isArray(lv?.history) ? lv.history.filter(u => u && typeof u === 'object').sort((a, b) => String(b.start || '').localeCompare(String(a.start || ''))) : [];
    const sel = st.histKind && all.some(u => kind(u) === st.histKind) ? st.histKind : '';
    const list = sel ? all.filter(u => kind(u) === sel) : all;
    const DOW = ['일', '월', '화', '수', '목', '금', '토'], ymd = v => (v.length === 8 ? v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6, 8) : '');
    // 문서번호(일자): 내 상신 문서 가운데 제목이 같은 것(R.leaveDocNos). docs가 null이면 조회하지 못한 것이다
    const nos = Array.isArray(docs) ? R.leaveDocNos(list, docs) : list.map(() => null), dot = v => (v.length === 8 ? `${v.slice(0, 4)}.${v.slice(4, 6)}.${v.slice(6, 8)}.` : '');
    const rows = list.map((u, i) => {
      const s = d8(u.start), e = d8(u.end), dd = u.days == null || String(u.days).trim() === '' || !Number.isFinite(Number(u.days)) ? null : Number(u.days);
      const info = String(R.appInfoLine(((myAppInfos(s) || []).find(i => i.item === u.kind) || (myAppInfos(s) || [])[0]) || null) || '').replace(/ \(결재 중\)$/, '');
      return [ymd(s) + (e && e !== s ? '~' + ymd(e).slice(5) : ''), s.length === 8 ? DOW[new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))).getUTCDay()] : '', kind(u), dd == null ? '확인 불가' : fmtDays(dd), info, nos[i] ? `${nos[i].docNo}\n(${dot(nos[i].date)})` : Array.isArray(docs) ? '' : '확인 불가', String(u.title || '').trim(), u.approved === true ? '결재 완료' : u.approved === false ? '진행 중' : '확인 불가'];
    });
    const who = S.raw?.principal?.name || '', year = lv?.year || String(R.kstNow(new Date()).y), p = R.kstNow(new Date());
    const sum = Number.isFinite(lv?.granted) ? `받은 연차 ${fmtDays(lv.granted)} · 사용 ${fmtDays(lv.used)} · 남은 연차 ${fmtDays(lv.remaining)}${leaveTypesText(lv) ? ' (' + leaveTypesText(lv) + ')' : ''}` : '';
    const noDoc = Array.isArray(docs) ? '' : ' · 문서번호는 조회하지 못했습니다';
    const partial = Number.isFinite(lv?.usedCount) && lv.usedCount > all.length ? ` · 전체 ${lv.usedCount}건 중 최근 조회된 ${all.length}건 기준` : '';
    return {sel, count: list.length, who, year, table: {title: `${year}년 연차·휴가 사용 내역${sel ? ' – ' + sel : ''}${who ? ' (' + who + ')' : ''}`, sub: [sum, `${p.y}. ${p.m}. ${p.d}. 기준 · ${list.length}건${partial}${noDoc} · GW 비서에서 내려받음`].filter(Boolean), head: ['날짜', '요일', '구분', '기간', '시간·장소·사유', '문서번호(일자)', '제목', '상태'], widths: [13, 5, 12, 11, 13, 17, 16, 10], center: [0, 1, 2, 3, 5, 7], sheet: '연차 사용 내역', rows}};
  }
  function plainWorkday(r, dow, apps) {
    return !!r && dow >= 1 && dow <= 5 && !r.holiday && !/휴일|휴가|조퇴|지각/.test(String(r.result || '')) && !(apps || []).some(x => LEAVE_LIKE.test(x.item));
  }
  // 날짜에 마우스나 키보드 초점이 닿으면 상단 패널에 해당 날짜의 안전하게 생성된 내용을 복사한다.
  function attPreviewShow(el) {
    const panel = root.querySelector('.att-day-preview'), content = el.querySelector('template');
    if (!panel || !content || panel.dataset.date === el.dataset.attPreview) return;
    panel.replaceChildren(content.content.cloneNode(true));
    panel.dataset.date = el.dataset.attPreview;
    root.querySelectorAll('.att .c.is-preview').forEach(n => n.classList.remove('is-preview'));
    el.classList.add('is-preview');
  }
  if (typeof root === 'object' && root && root.addEventListener) {
    const previewAt = e => e.composedPath().find(n => n && n.dataset && n.dataset.attPreview);
    root.addEventListener('pointerover', e => { const el = previewAt(e); if (el) attPreviewShow(el); });
    root.addEventListener('focusin', e => { const el = previewAt(e); if (el) attPreviewShow(el); });
  }
  function vAttendance() {
    const at = S.raw.data.attendance, st = S.att, status = S.raw.status?.leave;
    const lv = !S.error && !S.raw.sessionExpired && status?.ok !== false && !status?.error && S.raw.data.leave;
    const p = R.kstNow(new Date());
    const thisM = `${p.y}${String(p.m).padStart(2, '0')}`;
    const shiftMonth = (ym, delta) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(4, 6) - 1 + delta, 1)); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
    const month = st.month || thisM;
    const prevM = shiftMonth(month, -1), nextM = shiftMonth(month, 1);
    const isFutureMonth = month > thisM;
    const rows = st.rows || [];
    const ot = at?.overtime;
    const cutoff = new Date(Date.UTC(p.y, p.m - 1, p.d - 150)).toISOString().slice(0, 10).replace(/-/g, '');
    const unavailable = !isFutureMonth && (!ot || !ot.me || !Array.isArray(ot.apps) || ot.appsError || (month === thisM && (!Array.isArray(ot.days) || ot.daysError)) || month + '01' < cutoff);
    const anomalies = isFutureMonth || unavailable || st.error ? [] : R.attendanceAnomalies(month === thisM ? ot.days : rows, {apps: ot.apps, me: ot.me, daysError: month === thisM ? ot.daysError : '', appsError: ot.appsError, resolved: (S.settings && S.settings.whMarks) || {}}).filter(x => x.date.startsWith(month));
    const bad = new Map(anomalies.map(x => [x.date, x]));
    const y = Number(month.slice(0, 4)), mo = Number(month.slice(4, 6));
    const startDow = new Date(y, mo - 1, 1).getDay(), last = new Date(y, mo, 0).getDate();
    const byDate = new Map(rows.map(r => [r.date, r]));
    const leaveDays = new Set();
    const addLeaveRange = u => {
      if (!u?.approved || !(Number(u.days) >= 1)) return;
      const start = String(u.start || '').replace(/\D/g, '').slice(0, 8);
      const end = String(u.end || u.start || '').replace(/\D/g, '').slice(0, 8);
      const parseDay = d8 => /^\d{8}$/.test(d8) ? new Date(Date.UTC(+d8.slice(0, 4), +d8.slice(4, 6) - 1, +d8.slice(6, 8))) : null;
      const first = parseDay(start), last = parseDay(end);
      if (!first || !last || first > last) return;
      for (let day = first; day <= last; day = new Date(day.getTime() + 86400000)) leaveDays.add(`${day.getUTCFullYear()}${String(day.getUTCMonth() + 1).padStart(2, '0')}${String(day.getUTCDate()).padStart(2, '0')}`);
    };
    for (const u of Array.isArray(lv?.history) ? lv.history : []) addLeaveRange(u);
    const t8 = today().replace(/-/g, '');
    let selectedPreview = '';
    const cells = [], holMap = new Map(); // v1.85 공휴일 이름(그룹웨어 휴일 목록 우선, 법정 공휴일 보충)
    for (const h of typeof whHolidays === 'function' ? whHolidays(month) : []) { const k = String(h.date || '').replace(/-/g, '').slice(0, 8); if (!holMap.has(k)) holMap.set(k, h.title || '휴일'); }
    for (let i = 0; i < startDow; i++) cells.push('<div></div>');
    for (let dnum = 1; dnum <= last; dnum++) {
      const d8 = `${month}${String(dnum).padStart(2, '0')}`;
      const r = byDate.get(d8);
      const appsOnDay = myAppInfos(d8) || [];
      // 시간외·휴가 등을 빠짐없이 보이고 관내출장은 맨 뒤에 둔다. 이름과 시간은 같은 신청에서 가져온다.
      const shown = appsOnDay.filter(x => x && x.item).map((x, index) => ({...x, index})).sort((a, b) => Number(/관내출장/.test(a.item)) - Number(/관내출장/.test(b.item)) || a.index - b.index);
      if (r && r.item && !shown.some(x => x.item === r.item)) shown.push({item: r.item, time: '', recordOnly: true});
      shown.sort((a, b) => Number(/관내출장/.test(a.item)) - Number(/관내출장/.test(b.item)));
      const previewLabel = `${ymd8(d8)} ${shown.map(x => [x.item, x.time].filter(Boolean).join(' ')).join(', ')}`;
      const previewCards = shown.map(x => `<article class="att-preview-item"><div class="att-preview-item-head"><b>${esc(x.item)}</b><span class="att-preview-state">${x.recordOnly ? '근태 기록' : x.pending ? '신청 상태 확인 필요' : '승인 완료'}</span></div>${x.time ? `<div class="att-preview-time">${esc(x.time)}</div>` : ''}${x.place ? `<div><span class="muted">장소</span> ${esc(x.place)}</div>` : ''}${x.reason ? `<div><span class="muted">사유</span> ${esc(x.reason)}</div>` : ''}</article>`).join('');
      const preview = `<div class="att-preview-head"><div><span class="att-preview-kicker">날짜별 근태</span><strong>${esc(ymd8(d8))}</strong></div><span class="att-preview-count">${shown.length}건</span></div>${r ? `<div class="att-preview-record">그룹웨어 근태 기록 · ${esc([r.result, r.item, r.status].filter(Boolean).join(' · '))}${r.leave ? ` · 퇴근 ${esc(hm4(r.leave))}` : ''}</div>` : ''}<div class="att-preview-items">${previewCards || '<p class="muted">조회된 신청 내역이 없습니다.</p>'}</div>`;
      const dow = new Date(y, mo - 1, dnum).getDay();
      const worked = r && (!!r.come || (/정상/.test(r.result) && !/휴일/.test(r.result)));
      const plain = plainWorkday(r, dow, appsOnDay); // 평소 근무하는 평일은 출퇴근 지문이 없어도 정상 근무
      const hn = holMap.get(d8) || '';
      const pastNoRow = !r && !hn && d8 < t8 && dow >= 1 && dow <= 5 && !leaveDays.has(d8) && !appsOnDay.some(x => LEAVE_LIKE.test(x.item)); // 근태 자료가 아직 안 들어온 지난 평일(어제 등)도 같다
      const cls = leaveDays.has(d8) ? 'lv' : !r ? (pastNoRow ? 'okd' : dow === 0 || dow === 6 || (hn && !appsOnDay.length) ? 'off' : appsOnDay.length ? 'lv' : '') : bad.has(d8) ? 'bad' : plain ? 'okd' : worked ? (/정상/.test(r.result) ? 'okd' : 'part') : r.holiday || /휴일/.test(r.result) ? 'off' : 'part';
      const label0 = leaveDays.has(d8) ? '휴가' : !r ? (pastNoRow ? '근무' : dow === 0 || dow === 6 ? '휴일' : appsOnDay.length ? '신청' : '') : bad.has(d8) ? (bad.get(d8).missing || ['퇴근']).join('·') + ' 지문 확인 필요' : worked || plain ? '근무' : r.holiday || /휴일/.test(r.result) ? '휴일' : r.item ? '' : !r.come && !r.leave ? '' : String(r.result || '').trim().slice(0, 8);
      const label = hn && (!label0 || label0 === '휴일') ? hn : label0;
      if (st.day === d8) selectedPreview = preview; // v1.25: 출퇴근 기록이 없는 평일은 표시하지 않는다(지문은 시간외·휴일근무 날만 확인)
      cells.push(`<div class="c ${cls} ${st.day === d8 ? 'sel' : ''} ${d8 === t8 ? 'today' : ''}" role="button" tabindex="0" data-act="attDay" data-v="${d8}" data-att-preview="${d8}" aria-label="${esc(`${previewLabel}${d8 === t8 ? ' 오늘' : ''}${label ? ' · ' + label : ''}`)}"><b>${dnum}</b>${d8 === t8 ? ' <span class="muted">오늘</span>' : ''}<div class="${label === '근무' || label === '휴일' ? 'vh' : 'muted'}" style="font-size:12px">${esc(label)}</div>${shown.map(x => `<div style="font-size:12px">${esc(x.item)}${x.time ? ' <span class="muted">' + esc(x.time) + '</span>' : ''}</div>`).join('')}<template>${preview}</template></div>`);
    }
    const selRow = st.day ? byDate.get(st.day) : null;
    const isWork = S.a.today ? S.a.today.isWorkday : true;
    // v1.25: 출근·퇴근 시각과 출근 뒤 지난 시간(30초마다 다시 셈). 출근 지문이 없으면 말하지 않는다.
    const todayTxt = attTodayText();
    const wtd = workHoursToDate();
    const todayBox = !at?.today || at.today.error ? '오늘 근태 자료를 확인할 수 없습니다.' : todayTxt ? `<b data-live="att-today">${esc(todayTxt)}</b>` : `<span class="muted" data-live="att-today">${isWork ? '오늘 지문 기록이 아직 없습니다' : '오늘은 근무일이 아닙니다'}</span>`;
    const legend = [['var(--ok-soft)', '정상 근무'], ['var(--md-soft)', '일부 근무(외출·조퇴 등)'], ['var(--accent-soft)', '휴가'], ['var(--soft)', '휴일'], ['var(--hi-soft)', '시간외·휴일근무 지문 확인 필요']];
    const attActs = S.a.actions.filter(x => x.type === 'attendance');
    // v1.23: 신청 준비(휴가·출장·시간외)를 근태 화면에서 바로 연다. 서식 확인 후 신청완료와 결재 팝업 열기까지 진행한다.
    const attReq = `<div class="bar att-req" role="group" aria-label="근태 신청 준비"><b>신청 준비</b>${[['leave', 'cal', '휴가'], ['trip', 'car', '출장'], ['overtime', 'clock', '시간외·휴일근무']].map(([t, i, n]) => `<button class="btn sm" data-act="quickAtt" data-t="${t}">${ic(i)}${n}</button>`).join('')}${tip('서식을 확인한 뒤 신청완료와 결재 팝업 열기까지 진행합니다.\n최종 결재는 직접 합니다.')}</div>`;
    const histAll = Array.isArray(lv?.history) ? lv.history.filter(u => u && typeof u === 'object').sort((a, b) => String(b.start || '').localeCompare(String(a.start || ''))) : [];
    const histPartial = Array.isArray(lv?.history) && Number.isFinite(lv?.usedCount) && lv.usedCount > lv.history.length;
    const kindOf = u => String(u?.kind || '').trim() || '미분류';
    const kindSum = new Map();
    for (const u of histAll) { const k = kindOf(u); const cur = kindSum.get(k) || {days: 0, cnt: 0, missingDays: false}; if (u.days == null || String(u.days).trim() === '' || !Number.isFinite(Number(u.days))) cur.missingDays = true; else cur.days += Number(u.days); cur.cnt += 1; kindSum.set(k, cur); }
    if (Array.isArray(lv?.history) && st.histKind && !kindSum.has(st.histKind)) st.histKind = '';
    const selectedKind = kindSum.has(st.histKind) ? st.histKind : '';
    const histFiltered = selectedKind ? histAll.filter(u => kindOf(u) === selectedKind) : histAll;
    const histShown = st.histAll ? histFiltered : histFiltered.slice(0, 5);
    const kindCards = histAll.length ?       `<div class="att-hist-intro"><b>휴가 유형별 건수</b><span>막대와 비율은 ${histPartial ? '최근 조회된 내역' : '조회된 내역'} 대비 건수 비중입니다. 카드를 누르면 내역이 필터링됩니다.</span></div><div class="att-hist-cards" role="group" aria-label="휴가 유형 필터"><button type="button" class="att-hist-card ${!selectedKind ? 'on' : ''}" data-act="attHistKind" data-v="" aria-pressed="${!selectedKind}"><span class="att-hist-name">전체 ${!selectedKind ? '<small>선택됨</small>' : ''}</span><strong>${histAll.length}건</strong><span class="att-hist-meta">${histPartial ? '최근 조회분' : '전체 내역'}</span><span class="att-hist-track" aria-hidden="true"><span style="width:100%"></span></span></button>${[...kindSum.entries()].map(([k, v]) => { const share = Math.round(v.cnt / histAll.length * 100); return `<button type="button" class="att-hist-card ${attKindCls(k)} ${selectedKind === k ? 'on' : ''}" data-act="attHistKind" data-v="${esc(k)}" aria-pressed="${selectedKind === k}"><span class="att-hist-name">${esc(k)} ${selectedKind === k ? '<small>선택됨</small>' : ''}</span><strong>${v.cnt}건 <small>· ${share}%</small></strong><span class="att-hist-meta">일수 ${v.missingDays ? '일부 확인 불가' : fmtDays(v.days)}</span><span class="att-hist-track" aria-hidden="true"><span style="width:${share}%"></span></span></button>`; }).join('')}</div>` : '';
    const dayBox = st.day && !st.busy && !st.error ? (() => {
      const ai = myAppInfos(st.day);
      const head = selRow ? `<b>${esc(ymd8(st.day))}</b> · ${esc(selRow.workType || '')} · ${!/정상/.test(selRow.result) && plainWorkday(selRow, new Date(+st.day.slice(0, 4), +st.day.slice(4, 6) - 1, +st.day.slice(6, 8)).getDay(), ai) ? '정상 근무' : `그룹웨어 근태 상태 ${esc(selRow.result)}`}${selRow.item ? ` · ${esc(selRow.item)}` : ''}${selRow.status ? ` · ${esc(selRow.status)}` : ''}${selRow.leave || selRow.come ? `<br>퇴근 ${esc(hm4(selRow.leave) || '-')}` : ''}` : `<b>${esc(ymd8(st.day))}</b> · ${st.day > t8 ? '예정된 날짜입니다. 근태 신청을 준비할 수 있습니다.' : '조회된 근태 기록이 없습니다.'}`;
      const appBlock = ai && ai.length ? `<div style="margin-top:8px"><b>신청 내용</b>${appInfoHtml(ai)}</div>` : selRow && selRow.item ? `<div class="muted" style="margin-top:8px">${appsReady() ? '신청 내용을 찾지 못했습니다(신청일 기준 최근 150일 이내 신청만 읽습니다).' : '신청 내용을 불러오는 중…'}</div>` : '';
      return `<div class="box ${bad.has(st.day) ? 'warn' : ''}">${head}${appBlock}<div class="acts"><button class="btn sm" data-act="quickAtt" data-t="leave">${ic('cal')}휴가 신청 준비</button><button class="btn sm" data-act="quickAtt" data-t="trip">${ic('car')}출장 신청 준비</button><button class="btn sm" data-act="quickAtt" data-t="overtime">${ic('clock')}시간외 신청 준비</button><button class="btn sm primary" data-act="openUrl" data-url="${esc(at?.requestUrl || '')}" data-title="근태신청 ${esc(ymd8(st.day))}">그룹웨어에서 이 날짜 근태신청</button></div></div>`;
    })() : '';
    return `${pgh('근태·연차', '', `<button class="btn sm" data-act="openUrl" data-url="${esc(at?.url || '')}" data-title="근무시간 현황">${ic('ext')}그룹웨어 근무시간 현황</button><button class="btn sm" data-act="openUrl" data-url="${esc(at?.requestUrl || '')}" data-title="근태신청">${ic('ext')}그룹웨어에서 근태신청</button>`)}
${attReq}
<div class="cards"><section class="card2" aria-label="오늘 근태"><div class="ct">오늘 근태</div>${todayBox}<div class="muted" style="margin-top:6px">${wtd ? `이번 달 근무(${wtd.upTo}까지) ${wtd.total}시간 · 초과 ${wtd.ot}시간 ${tip('결재 완료된 신청서 기준입니다. 오늘은 근무 종료 시각이 지나면 셉니다.\n평소 근무하는 평일은 출퇴근 지문이 없어도 정상근무로 셉니다.')}` : `이번 달 인정된 근무시간 ${mins(at?.month?.recognizedMin)} · 초과 근무 ${mins(at?.month?.overtimeMin)}<span class="term" title="기본 ${mins(at?.month?.basicMin)}, 근무시간에서 뺀 시간(외출·휴게 등) ${mins(at?.month?.exceptMin)}"> (자세히)</span>`}</div></section>
<section class="card2" aria-label="연차 잔여"><div class="ct">${lv?.year ? esc(lv.year) + '년 ' : ''}연차 잔여</div>남은 연차 합계 <b style="font-size:20px">${Number.isFinite(lv?.remaining) ? fmtDays(lv.remaining) : '확인 불가'}</b><div>${leaveTypesText(lv)}</div><small class="muted">${leaveStamp()}</small><div class="muted">받은 연차 ${fmtDays(lv?.granted)} · 쓴 연차 ${fmtDays(lv?.used)}</div>${(lv?.upcoming || []).map(u => `<div style="margin-top:4px">${ic('cal')} ${esc(ymd8(u.start).slice(5).replace('-', '/'))} ${esc(u.kind)} ${fmtDays(u.days)} <span class="muted">(${u.approved ? '결재 완료' : '결재 중'})</span></div>`).join('')}</section></div>
<section aria-label="시간외·휴일근무 지문 확인"><h2>시간외·휴일근무 지문 확인 ${tip('평일 시간외는 퇴근 지문만 확인합니다.\n주말·공휴일 등 근무일이 아닌 날의 시간외는 출근과 퇴근 지문을 확인합니다.', 'l')}</h2>
${attActs.length && unavailable ? '<div class="box warn" role="status">일부 자료를 읽지 못해 아래 목록이 전부가 아닐 수 있습니다.</div>' : ''}${attActs.length ? `<div class="muted">확인 항목 ${attActs.length}건 ${tip('‘완료 처리’는 근무함으로 기록합니다. 그룹웨어 근태 기록은 바뀌지 않습니다.', 'l')}</div><div class="list" role="list">${attActs.map(x => actionRow(x) + (() => { const ai = myAppInfos(String(x.ref.date).replace(/-/g, '')); return ai && ai.length ? `<div class="muted" style="padding:0 16px 10px 52px;font-size:13px">${esc(ai.map(i => `${i.item} ${R.appInfoLine(i)}`).join(' / '))}</div>` : ''; })()).join('')}</div>` : (unavailable ? '<div class="box warn" role="status">시간외·휴일근무 신청 또는 지문 자료를 읽지 못해 빠진 지문이 있는지 판단할 수 없습니다.</div>' : '<p class="muted">확인할 시간외·휴일근무 지문이 없습니다.</p>')}</section>
<section aria-label="월별 근태 달력"><h2>월별 근태 달력</h2>
<div class="bar"><span class="cal-nav" role="group" aria-label="근태 달력 월 이동"><button class="btn sm icon" data-act="attMonth" data-v="${prevM}" aria-label="이전 달">${ic('back')}</button><b class="cal-month" aria-live="polite">${y}년 ${mo}월</b><button class="btn sm icon" data-act="attMonth" data-v="${nextM}" aria-label="다음 달" style="transform:scaleX(-1)">${ic('back')}</button><button class="btn sm ${month === thisM ? 'on' : ''}" data-act="attMonth" data-v="${thisM}">이번 달</button></span>${st.rows && st.rows.length && !st.busy && !st.error ? `<button class="btn sm" data-act="csvAtt">${ic('down')}이 달 근태 CSV 저장</button>` : ''}</div>
<div class="legend">${legend.map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>
<div class="att-day-preview" role="region" aria-label="날짜별 근태 미리보기" aria-live="polite" data-date="${esc(selectedPreview ? st.day : '')}">${selectedPreview || '<div class="att-preview-empty"><b>날짜별 근태 미리보기</b><span>날짜에 마우스를 올리거나 키보드로 선택하면 내용을 볼 수 있습니다.</span></div>'}</div>
${isFutureMonth ? `<div class="muted">예정된 달 ${tip('날짜를 눌러 신청 내역을 확인하거나 근태 신청을 준비할 수 있습니다.', 'l')}</div>` : month === thisM ? `<div class="muted">지문 확인 기준 ${tip('시간외·휴일근무 지문 확인은 신청일 기준 최근 150일 내 신청과 어제까지의 자료 기준입니다.', 'l')}</div>` : ''}
${st.error ? `<div class="box warn">근태 자료를 읽지 못해 확인할 수 없습니다. <button class="btn sm" data-act="attMonth" data-v="${esc(month)}">다시 조회</button></div>` : st.busy ? `<div class="att">${'<div class="sk" style="height:72px;margin:0"></div>'.repeat(14)}</div>` : `<div class="att">${WD.map(w => `<div class="h">${w}</div>`).join('')}${cells.join('')}</div>`}
${dayBox}</section>
${workHoursView(month)}
<section aria-label="올해 연차·휴가 사용 내역"><div class="bar" style="margin-bottom:6px"><h2 style="margin:0">올해 연차·휴가 사용 내역 <span class="muted">${Array.isArray(lv?.history) ? histAll.length + '건' : '확인 불가'}</span></h2>${histFiltered.length ? `<span class="acts"><button class="btn sm" data-act="attHistFile" data-v="xlsx" title="${selectedKind ? esc(selectedKind) + ' ' : ''}${histFiltered.length}건을 엑셀로">${ic('down')}엑셀</button><button class="btn sm" data-act="attHistFile" data-v="hwpx" title="${selectedKind ? esc(selectedKind) + ' ' : ''}${histFiltered.length}건을 한글 문서로">${ic('down')}한글(hwpx)</button></span>` : ''}</div>${histPartial ? `<p class="muted">전체 ${lv.usedCount}건 중 최근 조회된 ${lv.history.length}건 기준입니다. 유형별 건수·일수와 비중도 이 범위 기준입니다.</p>` : ''}<div class="att-total" aria-label="연차 사용 및 잔여 현황"><span>받은 연차 <b>${Number.isFinite(lv?.granted) ? fmtDays(lv.granted) : '확인 불가'}</b></span><span>사용 <b>${Number.isFinite(lv?.used) ? fmtDays(lv.used) : '확인 불가'}</b></span><span>남은 연차 <b>${Number.isFinite(lv?.remaining) ? fmtDays(lv.remaining) : '확인 불가'}</b></span><span class="muted">${leaveTypesText(lv)}</span></div>${kindCards}${Array.isArray(lv?.history) && lv.history.length !== histAll.length ? '<p class="muted">형식이 잘못된 내역은 집계에서 제외했습니다.</p>' : ''}${histAll.length ? `<p class="att-hist-result" aria-live="polite">${selectedKind ? esc(selectedKind) : '전체'} ${histFiltered.length}건 중 ${histShown.length}건 표시</p>` : ''}${histShown.length ? attHistListHtml(histShown, histFiltered.length, !!st.histAll) : `<p class="muted">${Array.isArray(lv?.history) ? histPartial ? '조회된 연차·휴가 내역이 없습니다.' : '올해 사용한 연차·휴가 내역이 없습니다.' : '연차 사용 내역을 확인하지 못했습니다.'}</p>`}</section>`;
  }
  async function loadAttendance(month) {
    const p = R.kstNow(new Date());
    const thisM = `${p.y}${String(p.m).padStart(2, '0')}`;
    const m = month || S.att.month || thisM;
    const seq = ++S.att.seq;
    S.att.month = m; S.att.busy = true; S.att.error = false; if (!S.att.day.startsWith(m)) S.att.day = ''; renderMain();
    if (typeof whLoadHolidays === 'function') whLoadHolidays(m); // 주차별 근무시간에 쓸 그 달 공휴일(기다리지 않음)
    const y = Number(m.slice(0, 4)), mo = Number(m.slice(4, 6));
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const t = today().replace(/-/g, '');
    const from = `${m}01`, to = `${m}${String(last).padStart(2, '0')}`;
    if (from > t) {
      S.att.rows = []; S.att.error = false; S.att.busy = false; if (S.view === 'attendance') renderMain();
      return;
    }
    let rows, error = false;
    try { rows = await GW.attendanceDays({from, to: to > t ? t : to}); } catch (e) { rows = null; error = true; toast('근태 자료를 읽지 못했습니다: ' + e.message); }
    if (seq !== S.att.seq) return;
    S.att.rows = rows; S.att.error = error; S.att.busy = false; if (S.view === 'attendance') renderMain();
  }

