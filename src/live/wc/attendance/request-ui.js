// GW 비서 · 근태 신청 인터랙티브 시간·날짜·요약 UI 도우미
// 144개 시각 드롭다운 대신 프리셋 칩·2단 시/분 퀵 피커·하루 타임라인·원클릭 날짜 칩을 제공한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const ATT_BINDER_KEY = 'gw_att_last_binder';
  const ATT_MULTI_KINDS = new Set(['관내출장', '관외출장', '연차', '대체휴가', '보상휴가']);
  const attCanMultiDay = (type, kind) => type === 'trip' || (type === 'leave' && ATT_MULTI_KINDS.has(kind));

  function attReadBinder() {
    try {
      const v = localStorage.getItem(ATT_BINDER_KEY) || '';
      return (typeof attBinders === 'function' ? attBinders() : ['근무상황부(전략기획부)', '근무상황부(경영지원부)']).includes(v) ? v : '';
    } catch { return ''; }
  }
  function attSaveBinder(v) {
    try { if (v) localStorage.setItem(ATT_BINDER_KEY, v); } catch {}
  }

  function attToMin(hm) {
    const m = String(hm || '').match(/^(\d{2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function attFromMin(total) {
    const clamped = Math.max(0, Math.min(23 * 60 + 50, Math.round(total / 10) * 10));
    return String(Math.floor(clamped / 60)).padStart(2, '0') + ':' + String(clamped % 60).padStart(2, '0');
  }
  function attShiftIso(iso, deltaDays) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    return new Date(Date.parse(iso + 'T00:00:00Z') + deltaDays * 86400000).toISOString().slice(0, 10);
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
      for (let i = 0; i < 4; i++) {
        const wd = new Date(cur + 'T00:00:00Z').getUTCDay();
        if (wd !== 0 && wd !== 6) return cur;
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
    const timePart = fixed ? `${ts}~${te}` : (eHm ? `${sHm}~${eHm}${attDurText(sHm, eHm) ? ' · ' + attDurText(sHm, eHm) : ''}` : (st.type === 'overtime' ? `${sHm} ~ 태깅 기준` : sHm));
    const kindLabel = st.type === 'overtime' ? `${st.kind}(${st.pay})` : st.kind;
    return `${kindLabel} · ${datePart} · ${timePart}`;
  }

  // 2단 시/분 퀵 피커 팝오버 HTML
  function attTimePickerPopover(which, curHm, showEarly) {
    const curH = /^\d{2}:\d{2}$/.test(curHm || '') ? curHm.slice(0, 2) : '09';
    const curM = /^\d{2}:\d{2}$/.test(curHm || '') ? curHm.slice(3, 5) : '00';
    const hours = showEarly ? Array.from({length: 24}, (_, i) => String(i).padStart(2, '0')) : Array.from({length: 18}, (_, i) => String(i + 6).padStart(2, '0'));
    const mins = ['00', '10', '20', '30', '40', '50'];
    const title = which === 's' ? '시작 시각' : '종료 시각';
    return `<div class="att-tp-pop" role="dialog" aria-label="${title} 선택" data-att-tp="${which}">`
      + `<div class="att-tp-head"><b>${title}</b><div class="att-tp-head-acts"><button type="button" class="att-tp-link" data-att-act="tpEarly">${showEarly ? '06~23시만' : '00~05시 포함'}</button><button type="button" class="att-tp-close" data-att-act="tpClose" aria-label="시각 선택 닫기">×</button></div></div>`
      + `<div class="att-tp-sec"><span class="att-tp-lbl">시</span><div class="att-tp-hours">${hours.map(h => `<button type="button" class="att-tp-cell${h === curH ? ' on' : ''}" data-att-act="tpHour" data-w="${which}" data-v="${h}" aria-pressed="${h === curH}">${h}시</button>`).join('')}</div></div>`
      + `<div class="att-tp-sec"><span class="att-tp-lbl">분</span><div class="att-tp-mins">${mins.map(m => `<button type="button" class="att-tp-cell${m === curM ? ' on' : ''}" data-att-act="tpMin" data-w="${which}" data-v="${m}" aria-pressed="${m === curM}">:${m}</button>`).join('')}</div></div>`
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
    const dur = attDurText(sHm, eHm);

    // 숨은 input: #att_s, #att_e (기존 read() 및 검증 로직 100% 호환)
    const hiddenInputs = `<input type="hidden" id="att_s" value="${esc(d1 ? d1 + 'T' + (sHm || '09:00') : '')}">`
      + `<input type="hidden" id="att_e" value="${esc(eHm ? (d2 || d1) + 'T' + eHm : '')}">`;

    // 날짜 선택 줄
    const dfS = typeof dateField === 'function' ? dateField('att_s_d', d1, '시작 날짜', {maxOf: multi ? 'att_e_d' : ''}) : '';
    const dfE = multi && typeof dateField === 'function' ? dateField('att_e_d', d2, '종료 날짜', {minOf: 'att_s_d'}) : '';
    const dateQuickHtml = qChips.map(c => `<button type="button" class="att-qchip${d1 === c.iso && (!multi || d2 === c.iso) ? ' on' : ''}" data-att-act="quickDate" data-v="${c.iso}">${esc(c.label)}</button>`).join('')
      + (multi ? [2, 3].map(n => `<button type="button" class="att-qchip${days === n ? ' on' : ''}" data-att-act="quickSpan" data-v="${n}">${n}일</button>`).join('') : '');

    const dateRow = `<div class="att-row-head"><span class="att-sec-lbl">${multi ? '기간' : '날짜'}</span><div class="att-qchips" role="group" aria-label="빠른 날짜 선택">${dateQuickHtml}</div></div>`
      + `<div class="att-date-range${multi ? ' multi' : ''}">${dfS}${multi ? `<span class="att-range-sep" aria-hidden="true">→</span>${dfE}` : ''}${fixed ? `<span class="att-fixed-pill">${esc(ts)} ~ ${esc(te)} · 자동 고정</span>` : multi && days > 1 ? `<span class="att-badge">${days}일</span>` : ''}</div>`;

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
      + `<div class="att-steppers" role="group" aria-label="종료 시각 30분 조절"><button type="button" class="att-step-btn" data-att-act="timeStep" data-v="-30" title="30분 줄이기" aria-label="종료 시각 30분 줄이기">-30분</button><button type="button" class="att-step-btn" data-att-act="timeStep" data-v="30" title="30분 늘리기" aria-label="종료 시각 30분 늘리기">+30분</button>${st.type === 'overtime' && eHm ? `<button type="button" class="att-step-btn ghost" data-att-act="timeClear" title="종료 시각 비우기">비움</button>` : ''}</div>`
      + `</div>`
      + (ui.tp ? attTimePickerPopover(ui.tp, ui.tp === 's' ? sHm : (eHm || attFromMin((sMin || 540) + 60)), ui.tpEarly) : '')
      + attTimelineHtml(sHm, eHm)
      + `</div>`;

    return `<div class="att-sched">${hiddenInputs}${dateRow}${timeBar}</div>`;
  }
