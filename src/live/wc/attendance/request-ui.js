// GW 비서 · 근태 신청 인터랙티브 시간·날짜·요약 UI 도우미
// 144개 시각 드롭다운 대신 프리셋 칩·2단 시/분 퀵 피커·하루 타임라인·원클릭 날짜 칩을 제공한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const ATT_BINDER_KEY = 'gw_att_last_binder';
  const ATT_MULTI_KINDS = new Set(['관내출장', '관외출장', '연차', '대체휴가', '보상휴가']);
  // 근무일대체는 '대체휴무일 지정'일 때만 두 번째 날짜(대체휴무일)를 쓴다. '대체휴가 부여'는 휴일근무일 하나와 일수다.
  const attCanMultiDay = (type, kind) => type === 'trip' || (type === 'leave' && ATT_MULTI_KINDS.has(kind)) || (type === 'swap' && kind === '대체휴무일 지정');

  const attLeaveEnd = st => attCanMultiDay(st.type, st.kind) ? st.e : st.s;
  function attLoadLeavePreview(st, leave, update, retry) {
    const year = st.s.slice(0, 4);
    if (!/^\d{4}$/.test(year) || year !== attLeaveEnd(st).slice(0, 4) || !attLeaveOwner(leave)) return;
    if (leave.year !== year || retry && leave.state !== 'loading') {
      const seq = leave.seq = (leave.seq || 0) + 1;
      leave.year = year;
      leave.state = 'loading';
      Promise.resolve().then(() => GW.collect({modules: ['leave'], leaveYear: year})).then(r => {
        if (leave.seq !== seq) return;
        if (!attLeaveOwner(leave, r) || !r?.status?.leave?.ok || String(r.data?.leave?.year) !== year) throw new Error('leave');
        leave.snapshot = r;
        leave.state = 'fresh';
      }).catch(() => { if (leave.seq === seq) leave.state = 'error'; }).finally(update);
    }
    if (!leave.holidays.has(year) || retry && leave.holidays.get(year) === false) {
      leave.holidays.set(year, null);
      Promise.resolve().then(() => GW.holidays({from: year + '0101', to: year + '1231'})).then(list => {
        leave.holidays.set(year, Array.isArray(list) ? [...list, ...R.workHoursKrHolidays(year + '0101', year + '1231')] : false);
      }).catch(() => { leave.holidays.set(year, false); }).finally(update);
    }
  }
  function attLeaveOwner(leave, raw) {
    const id = String(raw?.principal?.empSeq || raw?.principal?.loginId || '').replace(/[^0-9A-Za-z_-]/g, '');
    return (typeof getUserKey !== 'function' || leave.owner === getUserKey() && leave.owner !== 'default') && (!raw || id === leave.owner);
  }
  function attLeavePreviewHtml(st, leave) {
    if (typeof R.leaveRequestPreview !== 'function') return '';
    if (!attLeaveOwner(leave)) return '현재 계정의 잔여를 확인할 수 없습니다.';
    const raw = leave.snapshot, year = st.s.slice(0, 4), hol = leave.holidays.get(year);
    const ledger = raw?.status?.leave?.ok && attLeaveOwner(leave, raw) ? raw.data?.leave : null;
    const fresh = leave.year === year && leave.state === 'fresh';
    const p = R.leaveRequestPreview({kind: st.kind, start: st.s, end: st.e, ledger, holidays: hol, fresh});
    const days = n => fmtDays(n / 480);
    const stamp = new Date(raw?.collectedAt);
    const balances = String(ledger?.year) === year ? ledger.balances : null;
    const source = balances && Number.isFinite(+stamp) ? `${R.kstNow(stamp).date} ${hhmm(stamp)} 조회` : '';
    const overview = [['basic', '기본연차'], ['reward', '보상휴가'], ['change', '대체휴가']].map(([key, label]) => {
      const active = key === p.key, value = balances?.[key];
      return `<div${active ? ' class="att-leave-current"' : ''}><dt>${esc(label)}${active ? '<span class="vh"> (선택한 휴가의 차감 항목)</span>' : ''}</dt><dd>${esc(Number.isFinite(value) ? fmtDays(value) : '확인 필요')}</dd></div>`;
    }).join('');
    const state = leave.state === 'loading' ? '원장을 새로 조회 중입니다.' : leave.state === 'error' ? (p.balance === null ? '원장을 조회하지 못했습니다.' : '새로 조회하지 못해 이전 잔여를 표시합니다.') : p.balance === null && p.issue !== 'year' ? `${year}년 원장 잔여를 확인하지 못했습니다.` : '';
    const issues = {dates: '신청 날짜를 확인해 주세요.', year: '연도가 다른 기간은 나누어 확인해 주세요.', holidays: hol === false ? '휴일을 확인하지 못해 차감을 계산하지 않았습니다.' : '휴일을 확인 중입니다.', noWorkdays: '선택한 기간에 근무일이 없습니다.', time: '시작·종료 시각을 확인해 주세요.', hours: '09:00~18:00 밖의 차감은 그룹웨어에서 확인해 주세요.', lunch: '점심시간만 선택했습니다.'};
    const pending = p.pending > 0 ? `결재 중 ${days(p.pending)}은 유형별 잔여에 반영되지 않아 신청 후 잔여를 확정할 수 없습니다.` : p.balance !== null && p.pending === null ? '결재 중 차감 여부를 확인하지 못했습니다.' : '';
    const shortage = fresh && p.deduction !== null && p.balance !== null && p.deduction > p.balance;
    const notes = [state, issues[p.issue], pending, shortage ? `${days(p.deduction - p.balance)} ${p.pending > 0 ? '이상 ' : ''}부족합니다.` : '', p.deduction !== null ? (st.kind === '보상휴가' ? '주말·휴일·점심시간 제외 · 최종 차감은 그룹웨어 기준' : '주말·휴일 제외 · 1일 8시간 · 최종 차감은 그룹웨어 기준') : ''].filter(Boolean).join(' ');
    const after = p.after === null || shortage ? '확인 필요' : days(p.after);
    return `<b>유형별 휴가 잔여</b>${source ? `<span class="muted">${esc(source)}</span>` : ''}<dl aria-label="유형별 남은 휴가">${overview}</dl><div class="att-leave-impact"><b>${esc(p.label || '휴가')}에서 차감</b><span>예상 차감 <strong>${esc(p.deduction === null ? '확인 필요' : days(p.deduction))}</strong></span><span>신청 후 예상 <strong>${esc(shortage ? '잔여 부족' : after)}</strong></span></div>${notes ? `<div class="muted">${esc(notes)}</div>` : ''}`;
  }

  // 로그인한 사람의 부서 기록물철에서 근무상황부를 읽어, 내가 최근에 쓴 철을 앞에 둔다(attBinders가 쓴다). 철마다 최근 문서 100건의 기안자만 보고, 3초 안에 못 읽으면 순서를 바꾸지 않는다. 계정이나 부서가 바뀌면 다시 읽는다.
  const ATT_BND = {owner: '', list: [], busy: false};
  const attBinderOwner = () => { const p = (S.raw && S.raw.principal) || {}; return [typeof currentKey === 'string' ? currentKey : '', p.deptSeq].join('|'); };
  async function attBinderLoad() {
    const owner = attBinderOwner(); if (ATT_BND.busy || (ATT_BND.owner === owner && ATT_BND.list.length) || typeof GW.binderTree !== 'function') return false; ATT_BND.busy = true;
    try {
      const tree = await GW.binderTree(), names = R.attBindersOf(tree, today().slice(0, 4)), keyOf = n => (tree.filter(b => b.name === n && String(b.year) <= today().slice(0, 4)).sort((a, b) => String(b.year).localeCompare(String(a.year)))[0] || {}).key, docs = {};
      if (names.length > 1 && typeof GW.binderDocs === 'function') await Promise.race([Promise.all(names.map(n => GW.binderDocs({key: keyOf(n)}).then(r => { docs[n] = r.docs; }, () => {}))), new Promise(r => setTimeout(r, 3000))]);
      const list = R.attBinderSort(names, docs, (S.raw && S.raw.principal && S.raw.principal.name) || ''); if (attBinderOwner() !== owner) return false; Object.assign(ATT_BND, {owner, list}); return list.length > 0;
    } catch (e) { logError('attendance.binder', e.message); return false; } finally { ATT_BND.busy = false; }
  }

  function attReadBinder() {
    try {
      const v = LS.get(ATT_BINDER_KEY) || '';
      return (typeof attBinders === 'function' ? attBinders() : ['근무상황부(전략기획부)', '근무상황부(경영지원부)']).includes(v) ? v : '';
    } catch { return ''; }
  }
  // 기록물철 목록을 신청 창 안에서 바로 바꾼다(설정의 '근태 신청 기록물철'과 같은 값). 비우면 재단 기본 두 곳.
  function attBinderEditHtml(open, binders) {
    if (!open) return '<button type="button" class="btn sm ghost att-binder-more" data-att-act="binderEdit">찾는 기록물철이 없나요?</button>';
    return `<div class="att-binder-edit"><label for="att_binders" class="att-field-lbl">기록물철 부서 이름 <span class="att-opt">쉼표로 구분, 최대 6개</span></label><div class="att-binder-line"><input class="inp att-inp" id="att_binders" maxlength="180" value="${esc(binders.map(b => b.slice(6, -1)).join(', '))}" placeholder="예) 전략기획부, 경영지원부" autocomplete="off"><button type="button" class="btn sm" data-att-act="binderSave">저장</button></div></div>`;
  }
  function attBinderAct(act, st, ui, paint, ov) {
    ui.binders = act === 'binderEdit';
    if (ui.binders) { paint(); $('#att_binders')?.focus(); return; }
    S.settings.attBinders = R.attBinderNames(($('#att_binders') || {}).value);
    const list = attBinders(), saved = saveLocal();
    if (!list.includes(st.binder)) st.binder = list.length === 1 ? list[0] : '';
    paint(); ov.querySelector('input[name="att_binder"]')?.focus();
    toast(saved ? '기록물철 목록을 저장했습니다. 다음 신청에도 이 목록이 나옵니다.' : '저장하지 못해 이번 신청에서만 쓸 수 있습니다.');
  }
  function attSaveBinder(v) {
    try { if (v) LS.set(ATT_BINDER_KEY, v); } catch {}
  }

  function attToMin(hm) {
    const m = String(hm || '').match(/^(\d{2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function attFromMin(total, step = 10) {
    const clamped = Math.max(0, Math.min(1440 - step, Math.round(total / step) * step));
    return String(Math.floor(clamped / 60)).padStart(2, '0') + ':' + String(clamped % 60).padStart(2, '0');
  }
  function attShiftIso(iso, deltaDays) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    return new Date(Date.parse(iso + 'T00:00:00Z') + deltaDays * 86400000).toISOString().slice(0, 10);
  }
  // 신청 창을 열 때의 종류. 휴가는 최근 내 신청에서 가장 많이 쓴 것(usual), 시간외는 쉬는 날이면 휴일근무.
  function attStartKind(type, iso) {
    if (type === 'overtime' && typeof attIsDayOff === 'function' && attIsDayOff(iso)) return {kind: '휴일근무', usual: ''};
    const dt = typeof myAppInfos === 'function' && myAppInfos('') !== null && S.appsC && S.appsC.data, lv = S.raw?.status?.leave?.ok && S.raw.data?.leave, wait = lv && lv.breakdown?.inApproval;
    // 결재 중인 휴가는 유형을 알 수 없어 모든 유형에서 빼고 본다. 다른 해의 잔여로는 판단하지 않는다.
    const bal = Number.isFinite(wait) && lv.balances && String(lv.year) === iso.slice(0, 4) ? Object.fromEntries(Object.entries(lv.balances).map(([k, v]) => [k, v - wait])) : null;
    const usual = (type === 'leave' && dt && typeof R.usualAttendanceChoice === 'function' && R.usualAttendanceChoice(dt.apps, dt.me, type, bal)?.kind) || '';
    return {kind: usual || ATT_KINDS[type][0], usual};
  }
  // 날짜를 바꿨을 때: 비서가 고른 종류(st.auto)면 새 날짜로 다시 정하고, 사용자가 고른 종류는 그대로 둔다. 바뀌었으면 true.
  // 휴가는 잔여를 보는 해가 달라질 때만 다시 정하고, 시간을 직접 맞췄으면 그 종류로 정한 것으로 본다.
  function attRekind(st, was) {
    const iso = String(st.s || '').slice(0, 10), old = st.kind;
    if (!st.auto || !(st.type === 'overtime' || st.type === 'leave' && !st.timeTouched && iso.slice(0, 4) !== String(was || '').slice(0, 4))) return false;
    const next = attStartKind(st.type, iso);
    if (st.type === 'leave' && !next.usual) return false; // 다음 해 잔여를 몰라 고를 근거가 없으면 보고 있던 종류를 말없이 연차로 바꾸지 않는다
    Object.assign(st, next);
    return st.kind !== old;
  }
  // 시간외: 고른 종류와 날짜가 맞지 않으면 알린다(신청은 막지 않는다).
  function attKindMismatch(st) {
    const iso = String(st.s || '').slice(0, 10);
    if (typeof attIsDayOff !== 'function' || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || attIsDayOff(iso) === (st.kind === '휴일근무')) return '';
    return `${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}은 ${st.kind === '휴일근무' ? '평일입니다. 연장근무' : '휴일입니다. 휴일근무'}가 맞는지 확인하세요. `;
  }
  // 날짜 아래 안내: 휴가·출장은 쉬는 날이 들었는지, 시간외는 종류가 날짜와 맞는지와 주 52시간을 넘는지, 근무일대체는 날짜가 뒤바뀌지 않았는지
  function attDateWarn(st, kind) {
    if (st.type === 'swap') return typeof attSwapWarn === 'function' ? attSwapWarn(st) : '';
    if (st.type === 'overtime') return attKindMismatch(st) + (typeof attWeekNote === 'function' ? attWeekNote(st, kind) : '');
    const days = [st.s, st.e].map(v => String(v || '').slice(0, 10)).filter(v => /^\d{4}-\d{2}-\d{2}$/.test(v));
    if (days.some(v => [0, 6].includes(new Date(v + 'T00:00:00Z').getUTCDay()))) return '고른 날짜에 토·일요일이 들어 있습니다. 날짜를 확인하세요.';
    const hol = typeof attHolidayName === 'function' ? days.map(attHolidayName).find(Boolean) : '';
    return hol ? `고른 날짜에 공휴일(${hol})이 들어 있습니다. 날짜를 확인하세요.` : '';
  }
  // 최근 방문처: 누르면 비어 있는 방문처·출장목적만 채운다(날짜·시간은 그대로).
  function attRecentTripsHtml() {
    const dt = typeof myAppInfos === 'function' && myAppInfos('') !== null && S.appsC && S.appsC.data, l = dt && typeof R.recentTrips === 'function' ? R.recentTrips(dt.apps, dt.me, 3) : [];
    return l.length ? `<div class="att-row-head"><span class="att-sec-lbl">최근 방문처</span><div class="att-qchips" role="group" aria-label="최근 방문처">${l.map(x => `<button type="button" class="att-qchip" data-att-act="recentTrip" data-place="${esc(x.place)}" data-reason="${esc(x.reason)}" title="${esc([x.place, x.reason].filter(Boolean).join(' · '))}">${esc([x.place, x.reason].filter(Boolean).join(' · ').slice(0, 24))}</button>`).join('')}</div></div>` : '';
  }
  // 관용차량을 고르면 고른 시간의 예약 여부를 한 줄로 보인다. 날짜마다 한 번만 읽고, 읽지 못하면 비었다고 하지 않는다.
  function attCarPaint(st, ui, live) {
    const box = $('#att_car'); if (!box) return;
    const [d1, s] = String(st.s || '').split('T'), [d2, e] = String(st.e || '').split('T'), n = attDayCount(d1, d2);
    if (st.transport !== '관용차량' || typeof resCarSlots !== 'function' || !n || !attDurText(s, e)) { box.textContent = ''; return; }
    if (n > 92) { box.textContent = '기간이 길어 관용차량 예약을 확인하지 않았습니다. 자원 예약에서 확인하세요.'; return; }
    const key = d1 + d2;
    if (!ui.car || ui.car.key !== key) {
      const car = ui.car = {key, find: null, err: false}, done = () => { if (ui.car === car && live()) attCarPaint(st, ui, live); };
      resCarSlots(Array.from({length: n}, (_, i) => attShiftIso(d1, i).replace(/-/g, ''))).then(f => { car.find = f; }, () => { car.err = true; }).then(done);
    }
    const hit = ui.car.find && ui.car.find(s, e);
    box.textContent = ui.car.err ? '관용차량 예약을 확인하지 못했습니다.' : !ui.car.find ? '관용차량 예약을 확인하는 중입니다.' : (hit ? `관용차량 ${n > 1 ? attShortDate(ymd8(hit.date)) + ' ' : ''}${hit.start}~${hit.end} 예약 있음` : '이 시간 비어 있음') + ' · 조회 시점 기준';
  }
  function attShortDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    const d = new Date(iso + 'T00:00:00Z');
    const wd = ['일', '월', '화', '수', '목', '금', '토'][d.getUTCDay()];
    return `${Number(iso.slice(5, 7))}.${Number(iso.slice(8, 10))}(${wd})`;
  }
  function attDayCount(d1, d2) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d1 || '')) return 0;
    const end = /^\d{4}-\d{2}-\d{2}$/.test(d2 || '') && d2 >= d1 ? d2 : d1;
    return Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(d1 + 'T00:00:00Z')) / 86400000) + 1;
  }
  function attDurText(sHm, eHm) {
    const a = attToMin(sHm), b = attToMin(eHm);
    if (a == null || b == null || b <= a) return '';
    const diff = b - a, h = Math.floor(diff / 60), m = diff % 60;
    return h && m ? `${h}시간 ${m}분` : h ? `${h}시간` : `${m}분`;
  }

  // 유형·종류별 원클릭 시간 프리셋: {label, s, e, rel}
  // rel이 있으면 현재 시작 시각 기준으로 +rel분 종료 시각 설정, s/e가 빈 문자열이면 태깅 기준(종료 비움)
  function attTimePresets(type, kind) {
    if (type === 'trip') {
      return [
        {label: '종일 09~18', s: '09:00', e: '18:00'},
        {label: '오전 09~13', s: '09:00', e: '13:00'},
        {label: '오후 13~18', s: '13:00', e: '18:00'},
        {label: '오후 14~18', s: '14:00', e: '18:00'},
      ];
    }
    if (type === 'leave' && kind === '보상휴가') return [
      {label: '30분', s: '17:30', e: '18:00'}, {label: '1시간', s: '17:00', e: '18:00'},
      {label: '종일 09~18', s: '09:00', e: '18:00'},
    ];
    if (type === 'leave' && kind === '외출') {
      return [
        {label: '+1시간', rel: 60},
        {label: '+2시간', rel: 120},
        {label: '+3시간', rel: 180},
        {label: '오전 09~11', s: '09:00', e: '11:00'},
        {label: '오후 14~16', s: '14:00', e: '16:00'},
      ];
    }
    if (type === 'leave' && kind === '조퇴') {
      return [
        {label: '14~18 (4h)', s: '14:00', e: '18:00'},
        {label: '15~18 (3h)', s: '15:00', e: '18:00'},
        {label: '16~18 (2h)', s: '16:00', e: '18:00'},
        {label: '17~18 (1h)', s: '17:00', e: '18:00'},
      ];
    }
    if (type === 'overtime') {
      if (kind === '휴일근무') {
        return [
          {label: '09~13 (4h)', s: '09:00', e: '13:00'},
          {label: '09~18 (8h)', s: '09:00', e: '18:00'},
          {label: '10~15 (5h)', s: '10:00', e: '15:00'},
          {label: '13~18 (5h)', s: '13:00', e: '18:00'},
          {label: '태깅 기준', s: '09:00', e: ''},
        ];
      }
      if (kind === '조기근무') {
        return [
          {label: '07~09 (2h)', s: '07:00', e: '09:00'},
          {label: '07:30~09', s: '07:30', e: '09:00'},
          {label: '08~09 (1h)', s: '08:00', e: '09:00'},
          {label: '태깅 기준', s: '07:00', e: ''},
        ];
      }
      return [
        {label: '18~19 (1h)', s: '18:00', e: '19:00'},
        {label: '18~20 (2h)', s: '18:00', e: '20:00'},
        {label: '18~21 (3h)', s: '18:00', e: '21:00'},
        {label: '18~22 (4h)', s: '18:00', e: '22:00'},
        {label: '태깅 기준', s: '18:00', e: ''},
      ];
    }
    return [];
  }

  function attDateQuickChips(baseToday) {
    const td = /^\d{4}-\d{2}-\d{2}$/.test(baseToday || '') ? baseToday : today();
    const tmr = attShiftIso(td, 1);
    const nextWd = (() => {
      let cur = tmr;
      for (let i = 0; i < 10; i++) {
        const wd = new Date(cur + 'T00:00:00Z').getUTCDay();
        if (typeof attIsDayOff === 'function' ? !attIsDayOff(cur) : wd !== 0 && wd !== 6) return cur;
        cur = attShiftIso(cur, 1);
      }
      return tmr;
    })();
    const chips = [{label: '오늘', iso: td}];
    if (nextWd === tmr) {
      chips.push({label: '내일', iso: tmr});
      chips.push({label: '모레', iso: attShiftIso(td, 2)});
    } else {
      chips.push({label: '내일', iso: tmr});
      chips.push({label: '다음 평일', iso: nextWd});
    }
    return chips;
  }

  // 헤더 실시간 요약 한 줄
  function attLiveSummary(st, fixed, ts, te) {
    const d1 = String(st.s || '').slice(0, 10);
    const multi = attCanMultiDay(st.type, st.kind);
    const d2 = multi ? String(st.e || d1).slice(0, 10) : d1;
    const sHm = fixed ? ts : String(st.s || '').slice(11, 16);
    const eHm = fixed ? te : (st.e ? String(st.e).slice(11, 16) : '');
    const days = attDayCount(d1, d2);
    const datePart = d1 ? (d2 && d2 !== d1 ? `${attShortDate(d1)} ~ ${attShortDate(d2)} (${days}일)` : attShortDate(d1)) : '날짜 미선택';
    const duration = st.kind === '보상휴가' ? '' : attDurText(sHm, eHm);
    if (st.type === 'swap') return multi ? `${st.kind} · 휴일근무 ${d1 ? attShortDate(d1) : '날짜 미선택'} → 대체휴무 ${d2 && d2 !== d1 ? attShortDate(d2) : '날짜 미선택'}` : `${st.kind} · 휴일근무 ${d1 ? attShortDate(d1) : '날짜 미선택'} · ${st.days || '1'}일`;
    const timePart = fixed ? `${ts}~${te}` : (eHm ? `${sHm}~${eHm}${duration ? ' · ' + duration : ''}` : (st.type === 'overtime' ? `${sHm} ~ 태깅 기준` : sHm));
    const kindLabel = st.type === 'overtime' ? `${st.kind}(${st.pay})` : st.kind;
    return `${kindLabel} · ${datePart} · ${timePart}`;
  }

  // 2단 시/분 퀵 피커 팝오버 HTML
  function attTimePickerPopover(which, curHm, showEarly, reward = false) {
    const curH = /^\d{2}:\d{2}$/.test(curHm || '') ? curHm.slice(0, 2) : '09';
    const curM = /^\d{2}:\d{2}$/.test(curHm || '') ? curHm.slice(3, 5) : '00';
    const hours = showEarly ? Array.from({length: 24}, (_, i) => String(i).padStart(2, '0')) : Array.from({length: 18}, (_, i) => String(i + 6).padStart(2, '0'));
    const mins = Array.from({length: reward ? 12 : 6}, (_, i) => String(i * (reward ? 5 : 10)).padStart(2, '0'));
    const title = which === 's' ? '시작 시각' : '종료 시각';
    return `<div class="att-tp-pop" role="dialog" aria-label="${title} 선택" data-att-tp="${which}">`
      + `<div class="att-tp-head"><b>${title}</b><div class="att-tp-head-acts"><button type="button" class="att-tp-link" data-att-act="tpEarly">${showEarly ? '06~23시만' : '00~05시 포함'}</button><button type="button" class="att-tp-close" data-att-act="tpClose" aria-label="시각 선택 닫기">×</button></div></div>`
      + `<div class="att-tp-sec"><span class="att-tp-lbl">시</span><div class="att-tp-hours">${hours.map(h => `<button type="button" class="att-tp-cell${h === curH ? ' on' : ''}" data-att-act="tpHour" data-w="${which}" data-v="${h}" aria-pressed="${h === curH}">${h}시</button>`).join('')}</div></div>`
      + `<div class="att-tp-sec"><span class="att-tp-lbl">분</span><div class="att-tp-mins">${mins.map(m => `<button type="button" class="att-tp-cell${m === curM ? ' on' : ''}" data-att-act="tpMin" data-w="${which}" data-v="${m}" aria-pressed="${m === curM}">:${m}</button>`).join('')}${reward ? [-1, 1].map(n => `<button type="button" class="att-tp-cell" data-att-act="tpMinuteStep" data-w="${which}" data-v="${n}">${n > 0 ? '+' : ''}${n}분</button>`).join('') : ''}</div></div>`
      + `</div>`;
  }

  // 07:00~22:00 인터랙티브 하루 타임라인 바 HTML
  function attTimelineHtml(sHm, eHm) {
    const startBase = 7 * 60, endBase = 22 * 60, span = endBase - startBase;
    const a = attToMin(sHm), b = attToMin(eHm);
    const hasRange = a != null && b != null && b > a;
    const leftPct = hasRange ? Math.max(0, Math.min(100, ((a - startBase) / span) * 100)) : 0;
    const rightPct = hasRange ? Math.max(leftPct, Math.min(100, ((b - startBase) / span) * 100)) : 0;
    const widthPct = Math.max(hasRange ? 2 : 0, rightPct - leftPct);
    const lunchLeft = ((12 * 60 - startBase) / span) * 100;
    const lunchWidth = (60 / span) * 100;
    const ticks = [7, 9, 12, 15, 18, 21];
    return `<div class="att-tl-wrap" aria-hidden="true">`
      + `<div class="att-tl-track" data-att-act="tlClick" title="원하는 시간대를 눌러 시작·종료 시각을 맞출 수 있습니다">`
      + `<span class="att-tl-lunch" style="left:${lunchLeft.toFixed(1)}%;width:${lunchWidth.toFixed(1)}%"></span>`
      + (hasRange ? `<span class="att-tl-fill" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%"></span>` : '')
      + `</div>`
      + `<div class="att-tl-ticks">${ticks.map(h => `<span style="left:${(((h * 60 - startBase) / span) * 100).toFixed(1)}%">${String(h).padStart(2, '0')}시</span>`).join('')}</div>`
      + `</div>`;
  }

  // 일시 영역 전체 HTML (날짜 퀵 칩 + 1일/다일 날짜 + 시간 프리셋 + 시/분 퀵 피커 + 타임라인)
  function attScheduleSectionHtml(st, ui, fixed, ts, te) {
    const d1 = String(st.s || '').slice(0, 10);
    const multi = attCanMultiDay(st.type, st.kind);
    const d2 = multi ? String(st.e || d1).slice(0, 10) : d1;
    const sHm = fixed ? ts : String(st.s || '').slice(11, 16);
    const eHm = fixed ? te : (st.e ? String(st.e).slice(11, 16) : '');
    const td = typeof today === 'function' ? today() : R.kstNow(new Date()).date;
    const qChips = attDateQuickChips(td);
    const days = attDayCount(d1, d2);
    const reward = st.kind === '보상휴가';
    const dur = reward ? '' : attDurText(sHm, eHm);

    // 숨은 input: #att_s, #att_e (기존 read() 및 검증 로직 100% 호환)
    const hiddenInputs = `<input type="hidden" id="att_s" value="${esc(d1 ? d1 + 'T' + (sHm || '09:00') : '')}">`
      + `<input type="hidden" id="att_e" value="${esc(eHm ? (d2 || d1) + 'T' + eHm : '')}">`;

    // 날짜 선택 줄
    const swap = st.type === 'swap';
    const dfS = typeof dateField === 'function' ? dateField('att_s_d', d1, swap ? '휴일근무일' : '시작 날짜', {maxOf: multi && !swap ? 'att_e_d' : ''}) : '';
    const dfE = multi && typeof dateField === 'function' ? dateField('att_e_d', d2, swap ? '대체휴무일' : '종료 날짜', swap ? {} : {minOf: 'att_s_d'}) : '';
    const dateQuickHtml = qChips.map(c => `<button type="button" class="att-qchip${d1 === c.iso && (!multi || d2 === c.iso) ? ' on' : ''}" data-att-act="quickDate" data-v="${c.iso}">${esc(c.label)}</button>`).join('')
      + (multi && !swap ? [2, 3].map(n => `<button type="button" class="att-qchip${days === n ? ' on' : ''}" data-att-act="quickSpan" data-v="${n}">${n}일</button>`).join('') : '');

    const dateRow = `<div class="att-row-head"><span class="att-sec-lbl">${swap ? '휴일근무일' : multi ? '기간' : '날짜'}</span><div class="att-qchips" role="group" aria-label="빠른 날짜 선택">${dateQuickHtml}</div></div>`
      + `<div class="att-date-range${multi ? ' multi' : ''}">${dfS}${multi ? `<span class="att-range-sep" aria-hidden="true">${swap ? '→ 쉬는 날' : '→'}</span>${dfE}` : ''}${fixed ? `<span class="att-fixed-pill">${esc(ts)} ~ ${esc(te)} · 자동 고정</span>` : multi && !swap && days > 1 ? `<span class="att-badge">${days}일</span>` : ''}</div>`;

    if (fixed) return `<div class="att-sched">${hiddenInputs}${dateRow}</div>`;

    // 시간 프리셋 + 시/분 퀵 버튼 + 스테퍼 + 팝오버 + 타임라인
    const presets = attTimePresets(st.type, st.kind);
    const sMin = attToMin(sHm), eMin = attToMin(eHm);
    const presetHtml = presets.map((p, idx) => {
      const active = p.rel ? (sMin != null && eMin != null && eMin - sMin === p.rel) : (p.e === '' ? !eHm : (sHm === p.s && eHm === p.e));
      return `<button type="button" class="att-pchip${active ? ' on' : ''}" data-att-act="timePreset" data-i="${idx}" aria-pressed="${active}">${esc(p.label)}</button>`;
    }).join('');

    const endEmpty = st.type === 'overtime' && !eHm;
    const timeBar = `<div class="att-time-box">`
      + `<div class="att-row-head"><span class="att-sec-lbl">시간</span>${dur ? `<span class="att-dur-badge">${esc(dur)}${multi && days > 1 ? ' / 일' : ''}</span>` : endEmpty ? `<span class="att-dur-badge muted">태깅 기준</span>` : ''}</div>`
      + (presets.length ? `<div class="att-presets" role="group" aria-label="빠른 시간 선택">${presetHtml}</div>` : '')
      + `<div class="att-time-controls">`
      + `<button type="button" class="att-time-btn${ui.tp === 's' ? ' open' : ''}" data-att-act="tpToggle" data-w="s" aria-expanded="${ui.tp === 's'}" aria-label="시작 시각 ${esc(sHm)}">${ic('clock')}<span class="att-time-val">${esc(sHm || '09:00')}</span></button>`
      + `<span class="att-range-sep" aria-hidden="true">~</span>`
      + `<button type="button" class="att-time-btn${ui.tp === 'e' ? ' open' : ''}${endEmpty ? ' empty' : ''}" data-att-act="tpToggle" data-w="e" aria-expanded="${ui.tp === 'e'}" aria-label="종료 시각 ${esc(eHm || '태깅 기준')}">${ic('clock')}<span class="att-time-val">${esc(eHm || '태깅 기준')}</span></button>`
      + `<div class="att-steppers" role="group" aria-label="종료 시각 조절"><button type="button" class="att-step-btn" data-att-act="timeStep" data-v="-30" title="30분 줄이기" aria-label="종료 시각 30분 줄이기">-30분</button><button type="button" class="att-step-btn" data-att-act="timeStep" data-v="30" title="30분 늘리기" aria-label="종료 시각 30분 늘리기">+30분</button>${st.type === 'overtime' && eHm ? `<button type="button" class="att-step-btn ghost" data-att-act="timeClear" title="종료 시각 비우기">비움</button>` : ''}</div>`
      + `</div>`
      + (ui.tp ? attTimePickerPopover(ui.tp, ui.tp === 's' ? sHm : (eHm || attFromMin((sMin || 540) + 60)), ui.tpEarly, reward) : '')
      + attTimelineHtml(sHm, eHm)
      + `</div>`;

    return `<div class="att-sched">${hiddenInputs}${dateRow}${timeBar}</div>`;
  }

  // 결재 팝업의 본문 편집기(dzeditor)가 신청 양식과 날짜를 실제로 보여 주는지 본다. 'ready' | 'wait'(편집기는 있으나 아직 비어 있음) | 'unknown'(편집기를 찾지 못함)
  function attApprovalBodyState(pd, spec) {
    const eds = [];
    const walk = d => { try { for (const f of d.querySelectorAll('iframe')) { const c = f.contentDocument; if (!c) continue; if (/^dzeditor/.test(f.id || '')) eds.push(c); walk(c); } } catch {} };
    walk(pd);
    if (!eds.length) return 'unknown';
    const expected = spec.type === 'trip' ? ['출장정보', '출장기간'] : spec.type === 'leave' ? ['휴가'] : ['근무'];
    const date = String(spec.from || '').replace(/\D/g, '');
    return eds.some(c => { const body = (c.body?.innerText || '').replace(/\s+/g, ''); return !!body && expected.every(x => body.includes(x)) && !!date && body.replace(/\D/g, '').includes(date); }) ? 'ready' : 'wait';
  }

  // 본문이 준비될 때까지 기다린 뒤 결과를 단계로 남긴다. 편집기가 비어 있다고 확인되면 던져서 팝업 진행을 막고, 편집기를 못 찾으면 그대로 진행한다.
  async function attAwaitApprovalBody(pd, spec, step, assertLive) {
    await waitFor(() => { assertLive(); return attApprovalBodyState(pd, spec) === 'ready'; }, 15000, 150);
    const st = attApprovalBodyState(pd, spec);
    step('결재 본문', st !== 'wait', st === 'ready' ? '신청 양식과 날짜를 확인했습니다' : st === 'unknown' ? '본문 편집기를 읽지 못해 확인 없이 진행합니다' : '결재 본문을 확인하지 못했습니다. 열린 창에서 직접 확인하세요', 1);
    if (st === 'wait') throw new Error('결재 본문 준비 미확인');
    assertLive();
  }

  // 신청 창의 '그날 부서·일정' 한 줄: 고른 기간(최대 14일)에 자리를 비우는 부서 직원 수와 등록된 일정. 읽기만 하고 신청을 막지 않는다.
  // 읽는 중·읽지 못함·없음을 구분한다. 자료가 늦게 오면 같은 창이 그대로일 때만 이 칸을 다시 채운다(되풀이가 끝나지 않는 일이 없게 여섯 번까지만).
  function attCtxPaint(st) {
    const box = $('#att_ctx'); if (!box) return;
    const a = String(st.s || '').slice(0, 10), b0 = String(st.e || st.s || '').slice(0, 10), b = b0 > a ? b0 : a, days = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a)) { box.innerHTML = ''; return; }
    for (let d = a; d <= b && days.length < 14; d = attShiftIso(d, 1)) days.push(d);
    const d8 = days.map(d => d.replace(/-/g, '')), again = p => { box.ctxTries = (box.ctxTries || 0) + 1; if (box.ctxTries > 6) return; const f = () => { if ($('#att_ctx') === box) attCtxPaint(st); }; p.then(f, f); };
    const few = (l, n) => l.slice(0, n).join(', ') + (l.length > n ? ` 외 ${l.length - n}` : '');
    const rows = [];
    if (typeof allowed === 'function' && typeof loadApps === 'function' && allowed('teamAttendance') && GW.teamPlanned) {
      const p = loadApps(), dept = myDept();
      let t = '확인하는 중…';
      if (appsReady()) {
        const w = R.deptAwayOn(S.appsC.data.idx, {days: d8, dept, me: S.appsC.data.me});
        t = [['휴가·외출', w.leave], ['출장', w.trip]].filter(x => x[1].length).map(([n, l]) => `${n} ${l.length}명(${few(l, 3)})`).join(' · ') || '조회된 휴가·출장 신청 없음';
      } else if (appsError()) t = '읽지 못했습니다';
      else again(p);
      rows.push([dept, t]);
    }
    if (typeof calSchedEnsure === 'function') {
      const months = [...new Set(d8.map(d => d.slice(0, 6)))], slots = months.map(m => calSchedEnsure(m));
      const wait1 = slots.find(s => !s.data && s.busy && s.p);
      let t = '확인하는 중…';
      if (wait1) again(wait1.p);
      else if (slots.some(s => !s.data)) t = '읽지 못했습니다';
      else {
        const seen = new Set(), ev = [];
        for (const m of months) for (const e of calSchedData(m).events) { const k = e.title + '|' + e.start; if (seen.has(k) || !calEventDays(e).some(d => days.includes(d))) continue; seen.add(k); ev.push(e); }
        ev.sort((x, y) => String(x.start).localeCompare(String(y.start)));
        t = ev.length ? `${ev.length}건(${few(ev.map(e => (days.length > 1 ? attShortDate(ymd8(e.start)) + ' ' : '') + (e.allDay ? '' : dtm12(e.start).slice(11) + ' ') + String(e.title || '제목 없음').slice(0, 24)), 2)})` : '등록된 그룹웨어 일정 없음';
      }
      rows.push(['일정', t]);
    }
    box.innerHTML = rows.map(([k, t]) => `<span><b>${esc(k)}</b> ${esc(t)}</span>`).join('');
  }

  // 결재 팝업이 상신 완료 후 어색한 화면(권한 없음·완료 안내·빈 화면·이탈 주소)으로 바뀌었는지 판정한다.
  function attPopupPostState(pop, pd) {
    try {
      if (!pop || pop.closed) return 'closed';
      const d = pop.document;
      if (!d) return 'closed';
      const href = String(pop.location?.href || '');
      if (href && href !== 'about:blank' && !/MicroModuleCode=ea|diKeyCode=|UCAP001/i.test(href) && !/popup/i.test(href)) return 'left';
      if (d !== pd && !d.querySelector(GW_SEL.binderInput)) {
        const txt = String(d.body?.innerText || '').replace(/\s+/g, ' ').trim();
        if (!txt) return 'blank';
        if (/열람할\s*권한이\s*없습니다|존재하지\s*않는\s*문서|상신\s*완료|상신되었습니다|결재가\s*완료/.test(txt)) return 'done';
      }
      if (d === pd && !d.querySelector(GW_SEL.binderInput)) {
        const txt = String(d.body?.innerText || '').replace(/\s+/g, ' ').trim();
        if (!txt) return 'blank';
        if (/열람할\s*권한이\s*없습니다|존재하지\s*않는\s*문서|상신\s*완료|상신되었습니다|결재가\s*완료/.test(txt)) return 'done';
      }
    } catch { return 'closed'; }
    return 'open';
  }

  // 열린 결재 팝업을 감시하다가 닫히거나 상신 후 이상 화면으로 넘어가면 정리하고, 실제 상신 여부를 확인해 알린다.
  async function attWatchApprovalPopup(pop, pd, spec, knownSubIds) {
    if (!pop) return;
    const owner = typeof S === 'object' && S ? S.userKey : '';
    // 비서의 계정과 그룹웨어에 지금 로그인한 계정이 모두 처음 그대로인지(그룹웨어만 먼저 바뀌는 순간이 있다)
    const sameUser = () => !(typeof S === 'object' && S) || (S.userKey === owner && (typeof getUserKey !== 'function' || getUserKey() === owner));
    // 알림은 지나가면 다시 볼 수 없으므로 결과를 작업 내역에도 남긴다. 제목이 같은 새 문서가 하나일 때만 '상신 확인'이고 나머지는 모두 '상신 미확인'이다(문서가 없다고 단정하지 않는다).
    const record = (ok, why) => {
      if (typeof logActionRecord !== 'function' || !sameUser()) return;
      try { logActionRecord({command: `근태 상신 확인: ${ATT_FORM[spec?.type] || '근태 신청'}`, type: '근태', target: `${spec?.from || ''} ${spec?.kind || ''}`.trim(), summary: `${ok ? '상신 확인' : '상신 미확인'}: ${why}`, steps: [], status: ok ? 'success' : 'partial', verified: ok}); } catch {}
    };
    const deadline = Date.now() + 30 * 60 * 1000;
    let blankAt = 0;
    while (Date.now() < deadline) {
      await wait(700);
      const st = attPopupPostState(pop, pd);
      if (st === 'closed') break;
      if (st === 'blank') {
        if (!blankAt) blankAt = Date.now();
        if (Date.now() - blankAt < 1800) continue;
      } else { blankAt = 0; }
      if (st === 'done' || st === 'left' || st === 'blank') {
        try { pop.close(); } catch {}
        break;
      }
    }
    if (!sameUser()) return; // 다른 사람의 상신문서를 조회하지 않는다
    if (typeof GW !== 'object' || !GW || typeof GW.submittedRange !== 'function') {
      if (typeof toast === 'function') toast('결재 팝업이 닫혔습니다. 내 상신문서에서 반영 여부를 확인하세요.');
      record(false, '상신문서 목록을 조회할 수 없었습니다. 내 상신문서에서 확인하세요.');
      return;
    }
    const sure = knownSubIds instanceof Set, known = sure ? knownSubIds : new Set();
    const wantTitle = String(spec?.title || '').trim();
    // 새 문서로 볼 수 있는 것은 상신 전 목록을 읽었을 때뿐이다(못 읽었으면 제목이 같은 것만 본다). 조회 실패는 '상신 안 됨'이 아니라 '확인 못 함'이다.
    let hit = null, other = null, read = false, same = 0;
    for (let i = 0; i < 3 && !hit; i++) {
      if (i) await wait(900);
      if (!sameUser()) return;
      try {
        const res = await GW.submittedRange({days: 2, size: 50});
        const docs = (res && res.docs) || [];
        read = true;
        const added = docs.filter(x => x && x.docId && !known.has(x.docId));
        same = wantTitle ? added.filter(x => String(x.title || '').trim() === wantTitle).length : 0;
        hit = (wantTitle && added.find(x => String(x.title || '').trim() === wantTitle)) || null;
        other = hit ? null : sure ? added[0] || null : null;
      } catch {}
    }
    if (!sameUser()) return; // 기다리는 사이 계정이 바뀌면 다른 사람 문서로 알리지 않는다
    record(!!hit && sure && same === 1, !read ? '상신문서 목록을 조회하지 못했습니다. 다시 신청하기 전에 내 상신문서를 먼저 확인하세요.'
      : hit && sure && same === 1 ? `제목이 같은 새 상신문서 1건을 찾았습니다: ${String(hit.title || '').trim()}${hit.status ? ` (${hit.status})` : ''}`
        : hit && !sure ? '같은 제목의 문서가 있지만, 상신 전 목록을 조회하지 못해 방금 상신한 것인지 알 수 없습니다.'
          : hit && same > 1 ? `같은 제목의 새 문서가 ${same}건이라 어느 것인지 알 수 없습니다.`
            : other ? `새 문서가 있지만 이 신청인지 확인하지 못했습니다: ${String(other.title || '').trim()}`
              : '확인한 때까지 상신문서 목록에서 찾지 못했습니다. 늦게 반영될 수 있으니 내 상신문서를 확인하세요.');
    if (hit && (!sure || same > 1)) {
      if (typeof toast === 'function') toast(`같은 제목의 상신 문서가 있습니다: ${String(hit.title || '').trim()}. 방금 상신한 것인지 내 상신문서에서 확인해 주세요.`);
    } else if (hit) {
      const label = String(hit.title || ATT_FORM[spec?.type] || '근태 신청').trim();
      const status = hit.status ? ` (${hit.status})` : '';
      if (typeof toast === 'function') toast(`상신된 문서를 확인했습니다: ${label}${status}`);
      if (typeof refresh === 'function') setTimeout(() => { try { refresh({silent: true}); } catch {} }, 400);
    } else if (typeof toast === 'function') {
      toast(!read ? '상신 여부를 확인하지 못했습니다. 두 번 상신되지 않도록 내 상신문서를 먼저 확인해 주세요.'
        : other ? `새로 상신된 문서가 있습니다: ${String(other.title || '').trim()}. 이 신청이 맞는지 내 상신문서에서 확인해 주세요.`
          : '아직 상신된 문서를 찾지 못했습니다. 내 상신문서에 없으면 근태 신청 목록에서 [결재상신]을 다시 진행할 수 있습니다.');
    }
  }

  // 신청 창을 다시 그려도 '적던 내용 있음'이 남게, 처음 값과 달라졌는지로 정한다(core/events.js overlayDiscardAsk가 읽는다).
  function attMarkTyped(ui, st, ov) {
    const now = JSON.stringify(['type', 'kind', 'pay', 's', 'e', 'visit', 'purpose', 'content', 'reason', 'transport', 'binder', 'title'].map(k => String(st[k] || '')));
    if (!ui.first && !st.reopened) ui.first = now; // 적은 값으로 다시 연 창은 처음부터 적던 내용으로 본다
    else if (ui.first !== now && ov.firstElementChild) ov.firstElementChild.dataset.touched = '1';
  }

  // 사용 기록의 결과: 결재창까지 다시 읽어 확인했을 때만 done. 신청완료를 시도했지만 확인하지 못했으면 unsure(결재는 사용자가 하므로 세지 않는다).
  // 신청 준비를 그만뒀을 때 어디까지 했는지 센다(칸 이름만, core/usage.js).
  const ATT_STEP_AT = [['#askOk', 'attSubmit'], ['[name="att_type"],[name="att_kind"],[name="att_pay"]', 'attType'], ['[name="att_binder"],[data-att-act^="binder"]', 'attBinder'], ['#att_title', 'attTitle'], ['#att_visit,#att_purpose,#att_content,#att_reason,[name="att_tr"],[data-att-act="recentTrip"]', 'attDetail'], ['#att_s_d,#att_e_d,[data-att-act^="quick"],[data-att-act^="time"],[data-att-act^="tp"],[data-att-act^="tl"]', 'attDate']];
  function attOutcome(out) { return !out ? 'unsure' : out.status === 'success' ? 'done' : out.status === 'cancelled' ? 'quit' : out.submitAttempted === false ? 'fail' : 'unsure'; }

  // 적은 값으로 다시 열기: 자동 입력이 [신청완료]를 누르기 전에 멈췄을 때만, 준비 창에 적은 값(st)을 그대로 되살린다.
  // 값은 이 변수에만 두고 저장소에는 남기지 않는다. 신청완료를 한 번이라도 시도했으면 지운다(중복 상신 방지).
  let attReopen = null, attReopenSeq = 0; // {id, owner, spec, st}
  const attReopenLive = rec => !!(rec && rec === attReopen && rec.owner && rec.owner !== 'default' && S.userKey === rec.owner && (typeof getUserKey !== 'function' || getUserKey() === rec.owner));
  function attReopenKeep(spec, st) {
    root.querySelector('.toast [data-act="attReopen"]')?.remove(); // 이전 신청의 단추
    attReopen = {id: ++attReopenSeq, owner: st.owner, spec, st: {...st}};
    if (!attReopenLive(attReopen)) attReopen = null;
  }
  // 결과 창·알림에 넣는 단추. 신청완료를 누르지 않은 것이 분명하고(submitAttempted === false) 같은 계정일 때만 나온다.
  function attReopenBtn(spec, out) {
    const rec = attReopen;
    return rec && rec.spec === spec && out && out.submitAttempted === false && attReopenLive(rec) ? `<button class="btn sm" data-act="attReopen" data-v="${esc(rec.id)}">입력한 값으로 다시 열기</button>` : '';
  }
  function attReopenToastBtn(rec) {
    if (!attReopenLive(rec)) return;
    root.querySelector('.toast')?.insertAdjacentHTML('beforeend', `<button data-keep data-act="attReopen" data-v="${esc(rec.id)}">입력한 값으로 다시 열기</button>`);
    if (typeof toastHold === 'function') toastHold(); // 사라지면 다시 열 길이 없으므로 닫을 때까지 둔다
  }
  // 자동 입력이 끝난 뒤: 시도했으면 값을 지우고, 결과 창 없이 알림만 갔거나 양식을 열지 못했으면 알림에 단추를 붙인다.
  function attReopenAfter(out, spec) {
    const rec = attReopen;
    if (!rec || rec.spec !== spec) return;
    if (!out || out.submitAttempted !== false || !attReopenLive(rec)) { attReopen = null; return; }
    if ($('#overlay')?.querySelector('[data-act="attReopen"]')) return;
    if (out.total === undefined) toast(out.status === 'cancelled' ? '근태신청서를 채우지 않았습니다.' : '근태신청서를 채우지 못했습니다. 화면에서 직접 고르거나 입력한 값으로 다시 열어 주세요.');
    attReopenToastBtn(rec);
  }
  // 새로 만든 st에 적었던 값을 덮어쓴다. 기다리는 사이 계정이 바뀌었으면 쓰지 않는다. 잔여·휴일은 st에 없어 창이 새로 조회한다.
  function attReopenApply(st, rec) {
    if (!attReopenLive(rec)) { attReopen = null; toast('계정이 바뀌었거나 적은 값이 남아 있지 않습니다. 근태 신청을 새로 열어 주세요.'); return false; }
    Object.assign(st, rec.st, {reopened: true});
    return true;
  }
  function attReopenOpen(id) {
    root.querySelector('.toast [data-act="attReopen"]')?.closest('.toast').remove(); // 남겨 둔 알림은 단추를 누르면 치운다
    const rec = attReopen && String(attReopen.id) === String(id) ? attReopen : null;
    if (!attReopenLive(rec)) { if (!attReopenLive(attReopen)) attReopen = null; toast('계정이 바뀌었거나 적은 값이 남아 있지 않습니다. 근태 신청을 새로 열어 주세요.'); return; }
    return quickAttendanceApplication(rec.st.type, {draft: rec});
  }
