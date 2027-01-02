// GW 비서 · 근태신청 준비 (출장·휴가·시간외/휴일근무)
// 근태 입력 검증 후 신청완료와 결재상신 화면 열기까지만 진행한다. 최종 결재는 사용자가 직접 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const ATT_FORM = {trip: '출장신청서', leave: '연차휴가신청서', overtime: '연장근무신청서', swap: '근무일대체신청서'};
  const ATT_TYPES = [['trip', '출장'], ['leave', '휴가'], ['overtime', '시간외·휴일근무'], ['swap', '근무일대체']];
  const ATT_LEAVE_KINDS = ['연차', '오전반차', '오후반차', '외출', '조퇴', '대체휴가', '보상휴가', '오전반차(보상)', '오후반차(보상)'];
  const ATT_KINDS = {trip: ['관내출장', '관외출장'], leave: ATT_LEAVE_KINDS, overtime: ['연장근무', '휴일근무', '조기근무'], swap: ['대체휴가 부여', '대체휴무일 지정']};
  const ATT_TRANSPORTS = ['대중교통', '자가용', '관용차량'];
  // 고른 시간과 실제로 겹치는 내 근태 신청을 알린다. 신청을 읽는 중이거나 읽지 못했으면 없다고 하지 않고 그대로 말한다.
  function attOverlapNote(st) {
    const a = String(st.s || '').slice(0, 10), b = typeof attCanMultiDay === 'function' && attCanMultiDay(st.type, st.kind) ? String(st.e || '').slice(0, 10) || a : a;
    if (typeof myAppInfos !== 'function' || typeof R.attOverlaps !== 'function' || !/^\d{4}-\d{2}-\d{2}$/.test(a)) return '';
    if (myAppInfos('') === null) return !GW.teamPlanned ? '' : typeof appsError === 'function' && appsError() ? '이미 낸 신청을 조회하지 못해 겹치는지 확인하지 못했습니다. ' : '이미 낸 신청을 확인하는 중입니다. ';
    const [ts, te, fixed] = attTimesOf(st.type, st.kind), time = {start: fixed ? ts : String(st.s).slice(11, 16) || ts, end: fixed ? te : String(st.e || '').slice(11, 16), infosOf: myAppInfos};
    const all = st.type === 'swap' && b !== a ? [a, b].flatMap(from => R.attOverlaps({from, ...time})) : R.attOverlaps({from: a, to: b, ...time});
    return [['시간이 겹치는 신청이 있습니다', all.filter(x => !x.unknown)], ['시각을 알 수 없는 신청이 있어 겹치는지 확인하세요', all.filter(x => x.unknown)]].map(([t, l]) => l.length ? t + ': ' + l.slice(0, 3).map(x => `${Number(x.date.slice(5, 7))}/${Number(x.date.slice(8))} ${x.item}${x.time ? ' ' + x.time : ''}`).join(', ') + (l.length > 3 ? ` 외 ${l.length - 3}건` : '') + '. ' : '').join('');
  }
  // 종류별 기본 시각 [시작, 종료, 신청서에서 시간이 고정되는가]. 고정 종류는 신청서의 시간칸이 잠겨 있어 날짜만 반영한다.
  // 기록물철: 설정 > 근태 신청 기록물철의 부서 이름으로 `근무상황부(부서)` 목록을 만든다. 설정이 없으면 로그인한 사람의 부서 기록물철에서 읽은 것을 쓰고, 읽지 못했을 때만 재단 기본 두 곳을 보인다.
  const attBinders = () => { const l = (typeof S === 'object' && S && S.settings && Array.isArray(S.settings.attBinders) ? S.settings.attBinders : []).filter(x => typeof x === 'string' && /^[^()\s][^()]{0,28}$/.test(x)).slice(0, 6).map(x => '근무상황부(' + x + ')'); return l.length ? l : typeof ATT_BND === 'object' && ATT_BND.list.length && ATT_BND.owner === attBinderOwner() ? ATT_BND.list : ['근무상황부(전략기획부)', '근무상황부(경영지원부)']; };
  const ATT_TIMES = {trip: ['09:00', '18:00', false], 연차: ['09:00', '18:00', true], 오전반차: ['09:00', '14:00', true], 오후반차: ['14:00', '18:00', true], 대체휴가: ['09:00', '18:00', true], 보상휴가: ['09:00', '10:00', false], '오전반차(보상)': ['09:00', '14:00', true], '오후반차(보상)': ['14:00', '18:00', true], 외출: ['09:00', '10:00', false], 조퇴: ['16:00', '18:00', false], 연장근무: ['18:00', '21:00', false], 휴일근무: ['09:00', '18:00', false], 조기근무: ['07:00', '09:00', false]};
  const attTimesOf = (type, kind) => type === 'swap' ? ['09:00', '18:00', true] : ATT_TIMES[type === 'trip' ? 'trip' : kind] || ['09:00', '18:00', false];
  // 날짜 검증·연도 판단은 parseKoreanDate 한 곳에서 한다(2/30 거부, 적은 연도 우선). '11-20'만 여기서 11/20으로 바꿔 넘긴다.
  const attYmd = s => { const v = String(s || '').trim(); const p = v && parseKoreanDate(v.replace(/^(\d{1,2})-(\d{1,2})$/, '$1/$2')); return p ? p.iso : ''; };

  // 근태 신청 준비 창: 구분(출장·휴가·시간외/휴일근무)과 종류를 고르고, 퀵 날짜·프리셋·시/분 피커로 빠르게 일시를 정한다. 취소하면 null.
  function askAttendance(st, model) {
    return new Promise(res => {
      S.paletteOpen = true; S.menuOpen = ''; S.helpOpen = false;
      const ov = $('#overlay');
      delete ov.dataset.attFocused;
      const ui = {tp: '', tpEarly: false, binders: false};
      const leave = {owner: typeof getUserKey === 'function' ? getUserKey() : '', snapshot: S.raw, state: '', holidays: new Map()};
      const paintLeave = () => {
        const box = $('#att_leave_preview');
        if (!settled && box && typeof attLeavePreviewHtml === 'function') box.innerHTML = attLeavePreviewHtml(st, leave);
      };
      const loadLeave = (retry = false) => {
        if (st.type !== 'leave' || typeof attLoadLeavePreview !== 'function') return;
        attLoadLeavePreview(st, leave, paintLeave, retry);
        paintLeave();
      };
      const minuteStep = () => st.type === 'leave' && st.kind === '보상휴가' ? 1 : 10;
      const kindOf = () => (st.type === 'overtime' && st.pay === '보상' ? st.kind + '(보상)' : st.kind);
      const multiOf = () => (typeof attCanMultiDay === 'function' ? attCanMultiDay(st.type, st.kind) : st.type !== 'overtime');
      const setDefaults = () => {
        const [a, b, fixed] = attTimesOf(st.type, st.kind);
        if (st.timeTouched && !fixed) return;
        const d1 = String(st.s).slice(0, 10), d2 = multiOf() ? String(st.e || st.s).slice(0, 10) : d1;
        st.s = d1 + 'T' + a; st.e = d2 + 'T' + b; st.timeTouched = false;
      };
      const retitle = () => {
        if (st.titleTouched) return;
        const from = String(st.s).slice(0, 10), to = multiOf() ? String(st.e || st.s).slice(0, 10) : from;
        const r = R.predictAttendanceTitle(model, {type: st.type, kind: kindOf(), from, to});
        st.title = r ? r.title : ''; st.basis = r ? r.basis : '';
        const ti = $('#att_title'), bs = $('#att_basis');
        if (ti) ti.value = st.title; if (bs) bs.textContent = st.basis;
      };
      const read = () => { for (const [k, id] of [['kind', 'att_kind'], ['pay', 'att_pay'], ['s', 'att_s'], ['e', 'att_e'], ['visit', 'att_visit'], ['purpose', 'att_purpose'], ['content', 'att_content'], ['reason', 'att_reason'], ['transport', 'att_tr'], ['binder', 'att_binder'], ['title', 'att_title']]) { const el = $('#' + id) || ov.querySelector('input[name="' + id + '"]:checked'); if (el) st[k] = String(el.value || '').trim(); } };
      const applyTime = (newS, newE) => {
        const d1 = String(st.s || '').slice(0, 10), d2 = multiOf() ? String(st.e || d1).slice(0, 10) : d1;
        if (newS) st.s = d1 + 'T' + newS;
        if (newE === '') st.e = '';
        else if (newE) st.e = d2 + 'T' + newE;
        st.timeTouched = true;
      };
      let settled = false;
      const obs = new MutationObserver(() => { if (!ov.querySelector('#askOk') && !settled) { settled = true; obs.disconnect(); res(null); } });
      const done = v => { if (settled) return; settled = true; obs.disconnect(); closeOverlay(); res(v); };
      const paint = () => {
        const prevScroll = ov.querySelector('.att-body')?.scrollTop || 0;
        const [ts, te, fixed] = attTimesOf(st.type, st.kind);
        const inp = (id, v, ph = '', typ = 'text') => '<input class="inp att-inp" id="' + id + '" type="' + typ + '" value="' + esc(v || '') + '" placeholder="' + esc(ph) + '" autocomplete="off">';
        const field = (label, inner, cls = '') => '<label class="att-field ' + cls + '"><span class="att-field-lbl">' + label + '</span>' + inner + '</label>';
        const choices = (id, label, opts, cur, level = '') => '<div class="att-choice-field ' + level + '"><div class="att-choice-label" id="' + id + '_label">' + esc(label) + '</div><div class="att-choices" role="radiogroup" aria-labelledby="' + id + '_label">' + opts.map(([v, t]) => '<label class="att-choice"><input type="radio" name="' + id + '" value="' + esc(v) + '"' + (v === cur ? ' checked' : '') + '><span>' + esc(t) + '</span></label>').join('') + '</div></div>';
        const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b; };
        const noteHtml = () => { const wkWarn = typeof attDateWarn === 'function' ? attDateWarn(st, kindOf()) : ''; const note = attOverlapNote(st) + wkWarn; return note.trim() ? '<div class="' + (/^이미 낸 신청을 확인하는 중입니다\. $/.test(note) ? 'att-hint' : 'att-alert') + '" id="att_note" role="status">' + esc(note.trim()) + '</div>' : '<div id="att_note" role="status" class="vh">' + esc(fixedTip) + '</div>'; };
        const recentHtml = () => typeof attRecentTripsHtml === 'function' ? attRecentTripsHtml() : '', carPaint = () => { if (typeof attCarPaint === 'function') attCarPaint(st, ui, () => !settled); };
        const fixedTip = fixed ? '“' + st.kind + '”' + josa(st.kind, '은', '는') + ' 신청서에서 시간이 ' + ts + '~' + te + '로 고정됩니다.' : '';
        ui.late = () => { const box = $('#att_note_box'); if (settled || !box) return; box.innerHTML = noteHtml(); const rt = $('#att_recent'); if (rt) rt.innerHTML = recentHtml(); };
        const summaryTxt = typeof attLiveSummary === 'function' ? attLiveSummary(st, fixed, ts, te) : '';
        const schedHtml = typeof attScheduleSectionHtml === 'function' ? attScheduleSectionHtml(st, ui, fixed, ts, te) : '';
        const detailHtml = st.type === 'trip'
          ? '<div id="att_recent">' + recentHtml() + '</div><div class="att-grid2">' + field('방문처', inp('att_visit', st.visit, '예) 부천시청')) + field('출장목적', inp('att_purpose', st.purpose, '예) 업무 협의')) + '</div>'
            + field('업무내용 <span class="att-opt">비우면 출장목적과 같게</span>', inp('att_content', st.content, '예) 청소년 정책 협의 회의 참석'))
            + choices('att_tr', '교통수단', [['', '선택 안 함'], ...ATT_TRANSPORTS.map(t => [t, t])], st.transport, 'att-choice-compact') + '<div class="att-hint" id="att_car" role="status"></div>'
          : field(`비고(사유) <span class="att-opt">${st.type === 'leave' ? '선택' : '필수'}</span>`, inp('att_reason', st.reason, st.type === 'overtime' ? '예) 결과보고서 작성' : st.type === 'swap' ? '예) 행사 운영을 위한 휴일 근무' : '예) 개인 사유'));
        ov.innerHTML = '<div class="modal" data-act="closeOverlay"><div class="dlg att-dlg" data-stop="1" role="dialog" aria-label="근태 신청 준비">'
          + '<div class="att-head"><div class="att-head-main"><h2>근태 신청 준비</h2><div class="att-summary" id="att_summary" aria-live="polite">' + esc(summaryTxt) + '</div></div><button type="button" class="btn icon ghost att-x" data-att-act="closeDlg" aria-label="닫기">' + ic('x') + '</button></div>'
          + '<div class="att-body">'
          + choices('att_type', '신청 유형', ATT_TYPES, st.type, 'att-choice-primary att-seg')
          + '<div class="att-sec att-kind-row">' + choices('att_kind', '종류', ATT_KINDS[st.type].map(k => [k, k]), st.kind, 'att-choice-compact') + (st.usual && st.usual === st.kind ? '<span class="att-basis">최근 신청 기준</span>' : '')
          + (st.type === 'overtime' ? choices('att_pay', '구분', [['수당', '수당'], ['보상', '보상']], st.pay, 'att-choice-compact att-pay-inline') : '') + '</div>'
          + (st.type === 'leave' ? '<section class="att-leave-preview" aria-label="휴가 잔여"><div id="att_leave_preview" role="status"></div><button type="button" class="btn sm ghost" data-att-act="leaveRefresh">잔여 새로 확인</button></section>' : '')
          + '<div class="att-sec">' + schedHtml + '<div id="att_note_box">' + noteHtml() + '</div><div class="att-ctx" id="att_ctx" role="status"></div></div>'
          + '<div class="att-sec">' + detailHtml + '</div>'
          + '<div class="att-sec att-meta-sec">'
          + choices('att_binder', '기록물철', attBinders().map(b => [b, b.slice(6, -1)]), st.binder || '', 'att-choice-compact att-binder-row')
          + (typeof attBinderEditHtml === 'function' ? attBinderEditHtml(ui.binders, attBinders()) : '')
          + '<div class="att-title-wrap"><div class="att-title-head"><label for="att_title" class="att-field-lbl">신청 제목</label><span class="att-basis" id="att_basis">' + esc(st.basis || '자동 생성') + '</span></div>' + inp('att_title', st.title, '') + '</div>'
          + '</div></div>'
          + '<div class="att-foot"><div class="att-foot-msg"><div id="att_err" role="alert"></div><span class="att-hint">그룹웨어에 신청을 저장하고 결재창까지 엽니다 · 마지막 [결재]는 직접</span></div><div class="att-foot-acts"><button type="button" class="btn" id="askNo">취소</button><button type="button" class="btn primary" id="askOk">신청하고 결재창 열기</button></div></div>'
          + '</div></div>';
        if (typeof attMarkTyped === 'function') attMarkTyped(ui, st, ov);
        if (typeof attCtxPaint === 'function') attCtxPaint(st); carPaint();
        const bodyEl = ov.querySelector('.att-body');
        if (bodyEl && prevScroll) bodyEl.scrollTop = prevScroll;
        const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
        const err = t => { const x = $('#att_err'); if (x) x.textContent = t; };
        const dlg = ov.querySelector('.att-dlg');
        ov.querySelectorAll('input[name="att_type"]').forEach(b => b.addEventListener('change', () => { read(); st.timeTouched = false; st.auto = true; st.type = b.value; Object.assign(st, typeof attStartKind === 'function' ? attStartKind(st.type, String(st.s).slice(0, 10)) : {kind: ATT_KINDS[st.type][0], usual: ''}); st.titleTouched = false; ui.tp = ''; setDefaults(); retitle(); paint(); ov.querySelector('input[name="att_type"]:checked')?.focus(); }));
        ov.querySelectorAll('input[name="att_kind"]').forEach(b => b.addEventListener('change', () => { const wasReward = st.kind === '보상휴가'; read(); st.auto = false; if (wasReward || st.kind === '보상휴가') st.timeTouched = false; ui.tp = ''; setDefaults(); retitle(); paint(); ov.querySelector('input[name="att_kind"]:checked')?.focus(); }));
        ov.querySelectorAll('input[name="att_pay"]').forEach(b => b.addEventListener('change', () => { read(); retitle(); paint(); ov.querySelector('input[name="att_pay"]:checked')?.focus(); }));
        ov.querySelectorAll('input[name="att_tr"]').forEach(b => b.addEventListener('change', () => { read(); ui.car = null; carPaint(); }));
        ov.querySelectorAll('input[name="att_binder"]').forEach(b => b.addEventListener('change', () => { read(); err(''); }));
        for (const did of ['#att_s_d', '#att_e_d']) on(did, 'change', () => {
          read();
          const dS = ($('#att_s_d') || {}).value || String(st.s || '').slice(0, 10);
          let dE = multiOf() ? (($('#att_e_d') || {}).value || dS) : dS;
          if (dE < dS) dE = dS;
          const sT = String(st.s || '').slice(11, 16) || ts;
          const eT = st.e ? String(st.e).slice(11, 16) : '';
          const was = st.s; st.s = dS + 'T' + sT;
          st.e = eT ? dE + 'T' + eT : '';
          if (typeof attRekind === 'function' && attRekind(st, was)) setDefaults(); retitle(); paint();
        });
        on('#att_title', 'input', () => { const v = ($('#att_title').value || '').trim(); st.titleTouched = !!v; if (!v) retitle(); });
        if (dlg) {
          dlg.addEventListener('click', e => {
            const btn = e.target.closest('[data-att-act]');
            if (!btn) return;
            const act = btn.dataset.attAct;
            if (act === 'closeDlg') { done(null); return; }
            if (act === 'leaveRefresh') { loadLeave(true); return; }
            read();
            if (act === 'binderEdit' || act === 'binderSave') { attBinderAct(act, st, ui, paint, ov); return; }
            if (act === 'recentTrip') { st.visit = st.visit || btn.dataset.place; st.purpose = st.purpose || btn.dataset.reason; paint(); return; }
            if (act === 'quickDate') {
              const iso = btn.dataset.v;
              if (!iso) return;
              const sT = String(st.s || '').slice(11, 16) || ts;
              const eT = st.e ? String(st.e).slice(11, 16) : (st.type === 'overtime' ? '' : te);
              const was = st.s; st.s = iso + 'T' + sT;
              st.e = eT ? iso + 'T' + eT : '';
              if (typeof attRekind === 'function' && attRekind(st, was)) setDefaults(); retitle(); paint(); return;
            }
            if (act === 'quickSpan') {
              const n = Number(btn.dataset.v) || 1;
              const d1 = String(st.s || '').slice(0, 10);
              const d2 = typeof attShiftIso === 'function' ? attShiftIso(d1, n - 1) : d1;
              const eT = st.e ? String(st.e).slice(11, 16) : te;
              st.e = d2 + 'T' + eT;
              retitle(); paint(); return;
            }
            if (act === 'timePreset') {
              const list = typeof attTimePresets === 'function' ? attTimePresets(st.type, st.kind) : [];
              const p = list[Number(btn.dataset.i)];
              if (!p) return;
              if (p.rel && typeof attToMin === 'function' && typeof attFromMin === 'function') {
                const sMin = attToMin(String(st.s || '').slice(11, 16)) ?? 540;
                applyTime(attFromMin(sMin, minuteStep()), attFromMin(sMin + p.rel, minuteStep()));
              } else {
                applyTime(p.s, p.e);
              }
              ui.tp = ''; paint(); return;
            }
            if (act === 'tpToggle') {
              const w = btn.dataset.w;
              ui.tp = ui.tp === w ? '' : w;
              paint();
              if (ui.tp) ov.querySelector('.att-tp-pop')?.scrollIntoView({block: 'nearest'});
              return;
            }
            if (act === 'tpEarly') { ui.tpEarly = !ui.tpEarly; paint(); return; }
            if (act === 'tpClose') { ui.tp = ''; paint(); return; }
            if (act === 'tpHour' || act === 'tpMin' || act === 'tpMinuteStep') {
              const w = btn.dataset.w, val = btn.dataset.v;
              const curS = String(st.s || '').slice(11, 16) || '09:00';
              const curE = st.e ? String(st.e).slice(11, 16) : '';
              const base = w === 's' ? curS : (curE || curS);
              if (act === 'tpMinuteStep' && !(typeof attToMin === 'function' && typeof attFromMin === 'function')) return;
              const nextHm = act === 'tpMinuteStep' ? attFromMin(Math.max(540, Math.min(1080, attToMin(base) + Number(val))), 1) : act === 'tpHour' ? val + ':' + base.slice(3, 5) : base.slice(0, 2) + ':' + val;
              if (w === 's') {
                let nextE = curE;
                if (typeof attToMin === 'function' && typeof attFromMin === 'function') {
                  const oldS = attToMin(curS), oldE = attToMin(curE), newS = attToMin(nextHm);
                  if (newS != null && oldE != null && oldE <= newS) {
                    const keep = (oldS != null && oldE > oldS) ? (oldE - oldS) : 60;
                    nextE = attFromMin(newS + keep, minuteStep());
                  }
                }
                applyTime(nextHm, nextE);
              } else {
                applyTime(null, nextHm);
              }
              if (act === 'tpMin') ui.tp = '';
              paint(); if (act === 'tpMinuteStep') ov.querySelector(`[data-att-act="tpMinuteStep"][data-v="${Number(val)}"]`)?.focus(); return;
            }
            if (act === 'timeStep') {
              if (typeof attToMin !== 'function' || typeof attFromMin !== 'function') return;
              const delta = Number(btn.dataset.v) || 0;
              const sMin = attToMin(String(st.s || '').slice(11, 16)) ?? 540;
              const eMin = st.e ? (attToMin(String(st.e).slice(11, 16)) ?? (sMin + 60)) : (sMin + 60);
              const step = minuteStep();
              const nextE = Math.max(sMin + step, Math.min(step === 1 ? 1080 : 23 * 60 + 50, eMin + delta));
              applyTime(null, attFromMin(nextE, step));
              paint(); return;
            }
            if (act === 'timeClear') { applyTime(null, ''); ui.tp = ''; paint(); return; }
            if (act === 'tlClick') {
              if (typeof attToMin !== 'function' || typeof attFromMin !== 'function') return;
              const rect = btn.getBoundingClientRect();
              if (!rect.width) return;
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              const clickedMin = Math.round((7 * 60 + ratio * 15 * 60) / 30) * 30;
              const sMin = attToMin(String(st.s || '').slice(11, 16)) ?? 540;
              const eMin = st.e ? attToMin(String(st.e).slice(11, 16)) : null;
              if (eMin == null || Math.abs(clickedMin - eMin) <= Math.abs(clickedMin - sMin)) {
                if (clickedMin > sMin) applyTime(null, attFromMin(clickedMin));
              } else if (clickedMin < eMin) {
                applyTime(attFromMin(clickedMin), null);
              }
              paint(); return;
            }
          });
          dlg.addEventListener('keydown', e => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); $('#askOk')?.click(); }
          });
        }
        on('#askNo', 'click', () => done(null));
        on('#askOk', 'click', () => {
          read();
          if (st.type === 'leave' && typeof attLeaveOwner === 'function') {
            if (leave.owner && !attLeaveOwner(leave)) { err('계정이 바뀌었습니다. 신청 창을 다시 열어 주세요.'); return; }
            if (leave.year === st.s.slice(0, 4) && (leave.state === 'loading' || leave.holidays.get(leave.year) === null)) { err('잔여와 휴일 조회 완료 후 다시 눌러 주세요.'); return; }
          }
          if (!attBinders().includes(st.binder)) { err('기록물철을 선택해 주세요.'); return; }
          const [dS, tS] = [String(st.s).slice(0, 10), String(st.s).slice(11, 16)], [dE, tE] = [String(st.e || '').slice(0, 10), String(st.e || '').slice(11, 16)];
          const fix = attTimesOf(st.type, st.kind)[2];
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dS) || !/^\d{2}:\d{2}$/.test(tS)) { err('시작 일시를 골라 주세요.'); return; }
          const tm = s => { const m = String(s).match(/^(\d{2}):(\d{2})$/); return m ? [Number(m[1]), Number(m[2])] : null; };
          let from = dS, to = multiOf() ? (dE || dS) : dS, time = null;
          if (st.type !== 'overtime' && (!dE || !/^\d{2}:\d{2}$/.test(tE))) { err('종료 일시를 골라 주세요.'); return; }
          if (to < from || (st.type === 'swap' && multiOf() && to === from)) { err(st.type === 'swap' ? '대체휴무일은 휴일근무일과 다른 날로 골라 주세요.' : '종료 일시가 시작 일시보다 빨라요.'); return; }
          if (!fix && dE) {
            const a = tm(tS), b = tm(tE);
            if (!a || !b) { err('시각을 알아보지 못했습니다.'); return; }
            if (b[0] * 60 + b[1] <= a[0] * 60 + a[1]) { err(st.type === 'overtime' ? '끝나는 시각이 시작보다 늦어야 합니다(자정을 넘기는 근무는 화면에서 직접 입력).' : '종료 시각이 시작 시각보다 늦어야 합니다.'); return; }
            if (st.type === 'overtime' && dE !== dS) { err('시간외·휴일근무는 같은 날 안에서 골라 주세요.'); return; }
            time = {s: a, e: b};
          }
          if (st.type === 'leave' && (st.kind === '외출' || st.kind === '조퇴') && from !== to) { err(st.kind + '은 하루 안에서만 신청할 수 있어요.'); return; }
          if (st.kind === '보상휴가' && (tS < '09:00' || tE > '18:00' || tS >= '12:00' && tE <= '13:00')) { err('보상휴가는 근무시간(09:00~18:00) 안에서 점심시간 외 시간을 포함해 선택해 주세요.'); return; }
          if (st.type !== 'leave' && st.type !== 'trip' && !String(st.reason || '').trim()) { err('비고(사유)를 입력해 주세요. 시간외·휴일근무와 근무일대체는 사유가 필요합니다.'); $('#att_reason')?.focus(); return; }
          if (st.type === 'overtime') to = from;
          if (typeof attSaveBinder === 'function') attSaveBinder(st.binder);
          const common = {type: st.type, kind: st.kind, from, to, time, title: st.title, binder: st.binder};
          if (st.type === 'trip') done({...common, visit: st.visit, purpose: st.purpose, content: st.content || st.purpose, transport: st.transport});
          else if (st.type === 'leave') {
            const deduction = st.kind === '보상휴가' && typeof R.leaveRequestPreview === 'function' ? R.leaveRequestPreview({kind: st.kind, start: st.s, end: st.e, holidays: leave.holidays.get(from.slice(0, 4))}).deduction : null;
            done({...common, reason: st.reason, ...(deduction === null ? {} : {deduction})});
          }
          else done({...common, pay: st.pay === '보상' ? '보상근무 신청' : '수당근무 신청', reason: st.reason, titleTouched: st.titleTouched}); // 근무일대체도 여기로 온다(pay는 쓰지 않음)
        });
        loadLeave();
        obs.observe(ov, {childList: true});
        if (!ov.dataset.attFocused) { ov.dataset.attFocused = '1'; setTimeout(() => { const i = ov.querySelector('input[name="att_type"]:checked'); if (i) i.focus(); }, 30); }
      };
      setDefaults(); if (!(st.reopened && st.title)) retitle(); paint(); if (typeof attBinderLoad === 'function') attBinderLoad().then(ok => { if (!ok || settled) return; read(); if (!attBinders().includes(st.binder)) st.binder = attReadBinder() || (attBinders().length === 1 ? attBinders()[0] : ''); const f = root.activeElement, id = f && f.id; paint(); if (id) $('#' + id)?.focus({preventScroll: true}); }); if (typeof myAppInfos === 'function' && myAppInfos('') === null && GW.teamPlanned) { const f = () => ui.late(); loadApps().then(f, f); } }); // 다시 연 창은 보던 제목 그대로
  }

  let attAskSeq = 0, attLastPop = null; // attLastPop: 마지막으로 연 전자결재 창(닫혔는지만 본다)
  async function quickAttendanceApplication(type, preset = {}) {
    closeOverlay();
    const req = ++attAskSeq;
    type = ATT_FORM[type] ? type : 'trip';
    const today = R.kstNow(new Date()).date;
    const sel = selectedAction();
    const selDate = sel && sel.type === 'attendance' ? String(sel.when || '').slice(0, 10) : '';
    // 근태 달력에서 날짜를 고른 뒤 신청하면 그 날짜를 기본값으로 쓴다(오늘로 되돌아가지 않게).
    const pickedDay = S.view === 'attendance' && S.att && /^\d{8}$/.test(S.att.day || '') ? `${S.att.day.slice(0, 4)}-${S.att.day.slice(4, 6)}-${S.att.day.slice(6)}` : '';
    // v1.11.0: 쉬는 날(주말·공휴일)엔 다음 근무일
    const wkNext = type !== 'overtime' && type !== 'swap' && typeof attIsDayOff === 'function' && typeof attNextWorkday === 'function' && attIsDayOff(today) ? attNextWorkday(today) : '';
    const d0 = attYmd(preset.date) || selDate || pickedDay || wkNext || today; let d1 = attYmd(preset.to) || (type === 'swap' && typeof attSwapNextWorkday === 'function' ? attSwapNextWorkday(d0) : d0);
    // 내 지난 근태 신청 제목에서 제목 형식을 배운다(목록을 못 읽으면 기본 형식)
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const ap = GW.teamPlanned ? await Promise.race([loadApps().catch(() => null), wait(700).then(() => null)]) : null;
    if (req !== attAskSeq) return; // 기다리는 동안 다시 불렀으면 나중 요청만 창을 띄운다
    if (typeof overlayLive === 'function' && !overlayLive(mark)) { toast('다른 창이 열려 있어 근태 신청 창을 띄우지 않았습니다.'); if (preset.draft && typeof attReopenToastBtn === 'function') attReopenToastBtn(preset.draft); return; }
    const model = ap ? R.learnAttendanceTitles(ap.apps, ap.me) : null;
    const pk = String(preset.kind || '').replace(/\s+/g, '');
    const first = preset.kind === undefined && typeof attStartKind === 'function' ? attStartKind(type, d0) : {usual: ''}; // 종류를 말하지 않았을 때만 최근에 자주 쓴 종류로 시작한다
    const kind = type === 'trip' ? (/관외/.test(pk) ? '관외출장' : '관내출장') : type === 'leave' ? ([...ATT_LEAVE_KINDS].sort((x, y) => y.length - x.length).find(k => pk.includes(k)) || first.usual || '연차') : type === 'swap' ? (/지정|휴무일/.test(pk) ? ATT_KINDS.swap[1] : ATT_KINDS.swap[0]) : (/조기/.test(pk) ? '조기근무' : /휴일/.test(pk) || typeof attIsDayOff === 'function' && attIsDayOff(d0) ? '휴일근무' : '연장근무');
    const tp = String(preset.time || '').match(/(\d{1,2}):?(\d{2})\s*[~\-–]\s*(\d{1,2}):?(\d{2})/);
    const hh = (h, m) => String(h).padStart(2, '0') + ':' + m;
    const tr = ATT_TRANSPORTS.find(t => String(preset.transport || '').includes(t.slice(0, 2))) || '';
    const savedBinder = typeof attReadBinder === 'function' ? attReadBinder() : '';
    const st = {type, kind, usual: first.usual, auto: type === 'overtime' ? !/조기|휴일/.test(pk) : preset.kind === undefined, pay: /보상/.test(String(preset.pay || '') + pk) ? '보상' : '수당', s: d0 + 'T09:00', e: d1 + 'T18:00', visit: preset.visit || '', purpose: preset.purpose || '', content: preset.content || '', reason: preset.reason || '', transport: tr, binder: preset.binder || savedBinder, title: '', basis: '', titleTouched: false, timeTouched: !!tp, owner: S.userKey};
    if (tp) { st.s = d0 + 'T' + hh(tp[1], tp[2]); st.e = (kind === '보상휴가' ? d1 : d0) + 'T' + hh(tp[3], tp[4]); }
    if (preset.draft && !(typeof attReopenApply === 'function' && attReopenApply(st, preset.draft))) return; // 적은 값으로 다시 열기
    const end = typeof usageTask === 'function' ? usageTask('attendance') : () => {}, step = typeof usageSteps === 'function' ? usageSteps($('#overlay'), ATT_STEP_AT, 'attNone') : () => ''; const spec = await askAttendance(st, model), at = step(); if (!spec) { end('quit'); if (at) usageNote('step', at); return; } if (typeof attReopenKeep === 'function') attReopenKeep(spec, st);
    const out = await fillAttendanceForm(spec).catch(e => { end('unsure'); throw e; }); end(attOutcome(out)); if (typeof attReopenAfter === 'function') attReopenAfter(out, spec); return out;
  }

  // 동기 또는 지연 window.open을 포착하고 원래 함수를 항상 복원한다. 실패해도 다시 클릭하지 않는다.
  // 연장근무 동의창(본인의 자의에 따라 신청)은 본인이 읽고 직접 [확인]을 눌러야 한다. 비서는 누르지 않고 기다리기만 한다.
  async function attCapturePopup(w, root, approval) {
    let pop = null; const patched = [];
    for (const target of [...new Set([w, root])]) {
      try { const original = target.open; if (typeof original !== 'function') continue; const wrapped = function (...args) { const result = original.apply(this, args); if (result && !pop) pop = result; return result; }; target.open = wrapped; if (target.open === wrapped) patched.push([target, original, wrapped]); } catch {}
    }
    try {
      try { AUTO.allow = true; approval.click(); } finally { AUTO.allow = false; }
      // 연장근무는 결재상신 후 별도 동의창이 나타나고, 사용자가 [확인]을 눌러야 팝업이 열린다.
      const consentOpen = () => {
        if (!w.document) return false;
        return [...w.document.querySelectorAll('[class*="OBTConfirm_confirmBoxStyle"]')].filter(el => {
          const r = el.getBoundingClientRect(), t = (el.innerText || '').replace(/\s+/g, ' ');
          return r.width > 0 && r.height > 0 && /본인은 연장근무를 확인하고/.test(t) && /본인의 자의에 따라/.test(t) && /필독사항/.test(t);
        }).length > 0;
      };
      await waitFor(() => pop || consentOpen(), 10000);
      if (!pop && consentOpen()) {
        if (typeof toast === 'function') toast('연장근무 동의창이 열렸습니다. 내용을 읽고 [확인]을 직접 눌러 주세요. 누르면 결재창이 이어서 열립니다.');
        await waitFor(() => pop || !consentOpen(), 150000); // 본인이 읽고 누를 때까지(2분 30초)
        if (!pop) await waitFor(() => pop, 10000);
      }
    } finally { for (const [target, original, wrapped] of patched) { try { if (target.open === wrapped) target.open = original; } catch {} } }
    return pop;
  }

  // 실제 선택창은 role=dialog가 아닌 outer div > .dialog_content/.dialog_data 구조다.
  async function attPickBinder(pd, inp, name, vis, assertLive, parentName = '근무상황부', beforeApply = () => {}) {
    const text = el => String(el?.innerText ?? el?.textContent ?? '').trim();
    const dialogOf = () => {
      const candidates = [...pd.querySelectorAll(GW_SEL.dialogContent)].map(content => content.parentElement).filter(outer => outer && vis(outer) && outer.querySelector('.dialog_data') && [...outer.querySelectorAll('h1')].some(h => vis(h) && text(h) === '기록물철선택'));
      return candidates.length === 1 ? candidates[0] : null;
    };
    const dialog = await waitFor(() => { assertLive(); return dialogOf(); }, 5000);
    if (!dialog) throw new Error('기록물철 선택창을 유일하게 확인하지 못했습니다');
    const data = dialog.querySelector('.dialog_data');
    const buttons = label => [...data.querySelectorAll('button')].filter(b => vis(b) && text(b) === label);
    // OBTTreeView 는 펼치기·고르기를 mousedown 에서 처리한다. click() 만 보내면 접힌 폴더가 펼쳐지지 않는다(2026-12-06 실제 선택창에서 확인:
    // click() 은 그대로, mousedown→mouseup→click 은 펼쳐짐). 대상 창의 이벤트로 실제 포인터 순서대로 보낸다.
    const press = el => { for (const type of ['mousedown', 'mouseup', 'click']) el.dispatchEvent(new pd.defaultView.MouseEvent(type, {bubbles: true, cancelable: true, view: pd.defaultView, button: 0})); };
    // React 트리가 나중에 채워질 수 있다. 같은 유일한 요소가 연속으로 관찰된 뒤에만 행동한다.
    const stable = probe => {
      let previous = null, count = 0;
      return () => {
        const value = probe();
        if (!value) { previous = null; count = 0; return null; }
        if (previous && previous.kind === value.kind && previous.element === value.element) count++;
        else { previous = value; count = 1; }
        return count >= 3 ? value : null;
      };
    };
    const treeChoice = allowExpand => {
      const matches = buttons(name);
      if (matches.length === 1 && !matches[0].disabled) return {kind: 'item', element: matches[0]};
      if (matches.length || !allowExpand) return null;
      const parents = buttons(parentName);
      if (parents.length !== 1) return null;
      const node = parents[0].closest('[data-tree-node-key]');
      const expander = node?.querySelector('img[class*="OBTTreeView_expander"]');
      if (expander && vis(expander) && /icon-tree-arrow-close-/.test(expander.getAttribute('src') || '')) return {kind: 'expand', element: expander};
      // 이미 펼쳐졌거나 아이콘도 아직 로딩 중이면 자식이 나타날 때까지 기다린다.
      return null;
    };
    let choice = await waitFor(stable(() => { assertLive(); return treeChoice(true); }), 8000);
    assertLive();
    if (choice?.kind === 'expand') {
      // 대기 중 자식이나 부모가 바뀌었다면 접힌 버튼을 누르지 않고 다시 확인한다.
      const current = treeChoice(true);
      if (current?.kind === 'expand' && current.element === choice.element) press(choice.element);
      choice = await waitFor(stable(() => { assertLive(); return treeChoice(false); }), 8000);
      assertLive();
    }
    // 마지막 관찰과 클릭 사이의 DOM 변경이나 중복도 거부한다.
    const matches = buttons(name);
    if (!choice || choice.kind !== 'item' || matches.length !== 1 || matches[0] !== choice.element || matches[0].disabled) throw new Error('선택한 기록물철을 유일하게 찾지 못했습니다');
    assertLive();
    // 항목 고르기도 mousedown 에서 처리된다(위 press). 클릭만 보내면 선택 정보가 갱신되지 않는다.
    press(matches[0]);
    // 트리 클릭만으로 확정하지 않는다. 선택 정보 표에 정확한 이름이 표시된 경우만 반영한다.
    const selected = () => {
      const labels = [...dialog.querySelectorAll('*')].filter(el => !el.children.length && vis(el) && text(el) === '선택한 기록물철 정보');
      if (labels.length !== 1) return false;
      let scope = labels[0].parentElement;
      while (scope && scope !== dialog && !scope.querySelector('table')) scope = scope.parentElement;
      if (!scope) return false;
      const tables = [...scope.querySelectorAll('table')].filter(table => vis(table) && (labels[0].compareDocumentPosition(table) & 4));
      if (!tables.length) return false;
      const cells = [...tables[0].querySelectorAll('td')].filter(cell => vis(cell) && text(cell) === name);
      return cells.length === 1;
    };
    if (!(await waitFor(() => { assertLive(); return selected(); }, 3000))) throw new Error('선택한 기록물철 정보 표에서 선택을 확인하지 못했습니다');
    const apply = [...dialog.querySelectorAll('button')].filter(b => vis(b) && text(b) === '반영');
    if (apply.length !== 1 || apply[0].disabled) throw new Error('기록물철 반영 버튼을 유일하게 확인하지 못했습니다');
    assertLive();
    beforeApply();
    assertLive();
    apply[0].click();
    return !!(await waitFor(() => { assertLive(); return !vis(dialog) && String(inp.value || '').trim().replace(/\s*\(\d+년\)$/, '') === name; }, 3000));
  }

  async function fillAttendanceForm(spec) {
    const url = GW.links.route((spec.type === 'swap' && GW.routes.workChangeRequest) || GW.routes.attendanceRequest);
    if (!openUrl(url, {title: `근태신청: ${ATT_FORM[spec.type]}`})) return {status: 'cancelled', submitAttempted: false}; // 이동을 취소함(같은 화면이어도): 아무 칸도 건드리지 않는다
    S.pane.expanded = true; renderPane();
    toast(`${ATT_FORM[spec.type]}을 여는 중…`);
    const vis = e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0; };
    const leaf = (d, t) => [...d.querySelectorAll('*')].find(e => e.children.length === 0 && (e.textContent || '').trim() === t && vis(e));
    let f = null, d = null, w = null;
    for (let i = 0; i < 120 && S.pane.url === url; i++) { f = $('#frame iframe'); try { d = f && f.contentDocument; w = f && f.contentWindow; } catch {} if (d && leaf(d, ATT_FORM[spec.type])) break; d = null; await wait(120); }
    if (!d) { if (S.pane.url === url) toast('근태신청서 화면을 열지 못했습니다. 화면에서 직접 고르세요.'); return {status: 'failed', submitAttempted: false}; }
    // 이미 열린 신청서(입력 중일 수 있음)에 덮어쓰지 않는다. 방금 새로 연 화면이면 이 창은 뜨지 않는다.
    if (leaf(d, '신청정보') && !confirm('근태신청 화면에 이미 열려 있는 신청서가 있습니다. 자동 기입으로 덮어쓸까요?')) { toast('열려 있는 신청서를 그대로 두었습니다.'); return {status: 'cancelled', submitAttempted: false}; }
    const owner = currentKey;
    const live = () => f && f.isConnected && f.contentDocument === d && f.contentWindow === w && owner === currentKey && owner === getUserKey() && S.pane.url === url;
    const assertLive = () => { if (!live()) throw new Error('근태신청 화면 또는 계정이 변경되어 중단했습니다'); };
    if (!live()) return {status: 'failed', submitAttempted: false};
    installGuard(w); AUTO.running = true; AUTO.blocked = []; const tok = AUTO.tok = {};
    window.addEventListener('beforeunload', () => { AUTO.running = false; }, {once: true});
    setTimeout(() => { if (AUTO.tok === tok) AUTO.running = false; }, 180000);
    const steps = [];
    const step = (name, ok, detail = '', keep) => steps.push({name, ok: !!ok, detail, keep});
    const press = el => { for (const ev of ['mousedown', 'mouseup', 'click']) el.dispatchEvent(new w.MouseEvent(ev, {bubbles: true, cancelable: true, view: w})); };
    const btn = t => [...d.querySelectorAll('button')].filter(vis).find(b => (b.innerText || '').trim() === t);
    const selectedChoice = b => !!(b && !b.disabled && (b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true' || /(?:^|\s)OBTButtonGroup_focus__[\w-]+(?:\s|$)/.test(String(b.className || '')) || /(?:^|[ _-])(selected|active|checked|on)(?:$|[ _-])/i.test(String(b.className || '')) || b.querySelector('input:checked')));
    const rowInputs = (label, sel = 'input:not([type=radio]):not([type=checkbox]):not([type=hidden]):not([type=button]), textarea') => { const lab = leaf(d, label); if (!lab) return []; const lq = lab.getBoundingClientRect(), cy = lq.top + lq.height / 2; return [...d.querySelectorAll(sel)].filter(vis).filter(i => { const q = i.getBoundingClientRect(); return Math.abs(q.top + q.height / 2 - cy) < 16 && q.left > lq.right - 2; }).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left); };
    const type = async (el, v, enter = false) => { el.focus(); if (el.select) el.select(); d.execCommand('insertText', false, v); await wait(40); if (enter) { el.dispatchEvent(new w.KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true})); await wait(40); } el.blur(); el.dispatchEvent(new w.FocusEvent('focusout', {bubbles: true})); await wait(60); };
    const infoDlgs = () => [...d.querySelectorAll(GW_SEL.dialog)].filter(x => vis(x) && /중복근태|참고사항/.test(x.innerText || '') && [...x.querySelectorAll('button')].some(b => vis(b) && (b.innerText || '').trim() === '확인'));
    const dismissInfo = async () => { let seen = ''; for (let k = 0; k < 3; k++) { const x = infoDlgs().pop(); if (!x) break; seen = seen || (x.innerText || '').replace(/\s+/g, ' '); const ok = [...x.querySelectorAll('button')].find(b => vis(b) && (b.innerText || '').trim() === '확인'); if (!ok) break; ok.click(); await waitFor(() => !infoDlgs().includes(x), 800, 40); } return seen; };
    const dupOf = txt => { const m = txt.match(/결재상태\s+([\s\S]*?)\s+grid table indicator/); return m ? m[1].replace(/근무일자 신청시간 사원 근태항목 제목 결재상태/g, '').trim().slice(0, 120) : ''; };
    // 종류를 고르거나 날짜를 바꾸면 그룹웨어가 중복근태 안내창을 늦게 띄운다 → 닫고 나서 넣고, 안 들어갔으면 한 번 더
    const setDates = async (label, a, b) => {
      const read = () => rowInputs(label).filter(i => /DatePicker/.test(i.className)).map(i => i.value);
      const ok = () => { const now = read(); return now[0] === a && (now.length < 2 || !b || now[1] === b); };
      for (let attempt = 0; attempt < 3 && !ok(); attempt++) {
        if (await waitFor(() => infoDlgs().length, attempt ? 200 : 350, 40)) await dismissInfo();
        const ins = rowInputs(label).filter(i => /DatePicker/.test(i.className)); if (!ins.length) return false;
        await type(ins[0], a.replace(/-/g, ''), true); if (ins[1] && b) await type(ins[1], b.replace(/-/g, ''), true);
        await waitFor(ok, 600, 40);
      }
      return ok();
    };
    // 시작/종료시간 칸(오전·오후/시/분 6칸)에 시각을 넣고 읽어서 맞는지 확인한다. 잠긴(비활성) 칸은 건드리지 않는다.
    const hm = ([h, m]) => String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    const setTimes = async (label, tm) => {
      const ap = ([h, m]) => [h < 12 ? '오전' : '오후', String(h % 12 === 0 ? 12 : h % 12).padStart(2, '0'), String(m).padStart(2, '0')];
      const want = [...ap(tm.s), ...ap(tm.e)], tp = () => rowInputs(label, 'input[class*=OBTTimePicker2_input]');
      // 시·분은 글자로 넣고, 오전/오후 칸은 글자를 받지 않아 위·아래 화살표 키로 바꾼다(오후=↓, 오전=↑). 맞을 때까지 최대 3번 훑는다
      const flip = async (el, to) => { el.focus(); const up = to === '오전'; el.dispatchEvent(new w.KeyboardEvent('keydown', {key: up ? 'ArrowUp' : 'ArrowDown', code: up ? 'ArrowUp' : 'ArrowDown', keyCode: up ? 38 : 40, bubbles: true})); await waitFor(() => el.value === to, 400, 40); };
      for (let pass = 0; pass < 3 && tp().map(i => i.value).join() !== want.join(); pass++) {
        for (const k of [1, 2, 4, 5]) { const el = tp()[k]; if (el && !el.disabled && el.value !== want[k]) await type(el, want[k], true); }
        for (const k of [0, 3]) { const el = tp()[k]; if (el && !el.disabled && el.value !== want[k]) await flip(el, want[k]); }
      }
      return tp().map(i => i.value).join() === want.join();
    };
    let submitAttempted = false, submitVerified = false, popupOpened = false, binderVerified = false, pop = null, pd = null, knownSubIds = null; // null = 상신 전 목록을 읽지 못함
    if (typeof progShow === 'function') progShow('근태 신청서를 쓰고 있습니다', ['양식 열기', ...({trip: ['출장구분', '출장기간', ...(spec.time ? ['시작/종료시간'] : []), '교통수단', '방문처', '출장목적', '업무내용', '일별 업무계획 등록'], leave: ['휴가구분', '휴가기간', ...(spec.time ? ['시작/종료시간'] : []), '비고(사유)'], swap: ['신청구분', '대체방식', '시작/종료시간', '사유']}[spec.type] || ['신청구분', '근무일', '근무구분', '비고(사유)', '근무 시간']), '신청완료', '전자결재 팝업', '기록물철', ...(spec.type === 'swap' ? [] : ['결재 본문'])], steps);
    try {
      // 1) 양식 카드 열기
      // 카드는 화면이 막 뜬 직후엔 눌러도 반응이 없을 때가 있어 몇 번 다시 누른다
      let opened = null;
      for (let k = 0; k < 4 && !opened; k++) {
        const card = leaf(d, ATT_FORM[spec.type]);
        if (card) { const li = card.closest('li') || card; press(k % 2 ? card : li); }
        opened = await waitFor(() => leaf(d, '신청정보'), k ? 2500 : 3500, 50);
      }
      step('양식 열기', opened, ATT_FORM[spec.type], 1);
      if (!opened) throw new Error('신청서 입력 화면이 열리지 않았습니다(이미 작성 중인 신청서가 있으면 닫고 다시 시도하세요)');
      assertLive();
      if (await waitFor(() => infoDlgs().length, 600, 40)) await dismissInfo(); // 오늘 날짜로 열릴 때 뜨는 중복 안내는 닫는다
      assertLive();
      if (spec.type === 'trip') {
        const kb = btn(spec.kind); if (kb) { kb.click(); await waitFor(() => selectedChoice(kb), 900, 40); } step('출장구분', selectedChoice(kb), spec.kind + ' (선택 반영 확인 필요 시 직접 확인)');
        step('출장기간', await setDates('출장기간', spec.from, spec.to), spec.from === spec.to ? spec.from : `${spec.from} ~ ${spec.to}`);
        { const dup = (await waitFor(() => infoDlgs().length, 550, 40)) ? await dismissInfo() : ''; if (dup) step('중복 근태', false, '같은 기간에 이미 근태가 있습니다: ' + (dupOf(dup) || '화면의 중복근태 목록 확인'), 1); }
        if (spec.time) step('시작/종료시간', await setTimes('시작/종료시간', spec.time), hm(spec.time.s) + '~' + hm(spec.time.e) + (spec.from !== spec.to ? ' (매일)' : ''));
        if (spec.transport) {
          const dd = rowInputs('교통수단', '[class*=OBTDropDownList_default], [class*=OBTDropDownList_root]')[0];
          // 목록이 늦게 뜨거나 안내창이 먼저 뜰 수 있어, 선택될 때까지 최대 3번 다시 시도한다
          for (let k = 0; dd && k < 3 && (dd.innerText || '').trim() !== spec.transport; k++) {
            if (infoDlgs().length) await dismissInfo();
            press(dd.querySelector('button') || dd);
            const opt = await waitFor(() => [...d.querySelectorAll('*')].filter(vis).filter(e => e.children.length === 0 && (e.textContent || '').trim() === spec.transport).pop(), 1200, 40);
            if (opt) { press(opt); await waitFor(() => (dd.innerText || '').trim() === spec.transport, 1000, 40); }
          }
          step('교통수단', !!(dd && (dd.innerText || '').trim() === spec.transport), spec.transport);
        } else step('교통수단', true, '선택 안 함(기본값) — 신청서의 교통수단 칸은 비워 둡니다', 1);
        for (const [lab, val] of [['방문처', spec.visit], ['출장목적', spec.purpose], ['업무내용', spec.content]]) {
          if (!val) { step(lab, false, '비어 있음(직접 입력)'); continue; }
          const i = rowInputs(lab)[0]; if (i) await type(i, val);
          step(lab, !!(i && rowInputs(lab)[0].value === val), val);
        }
        const reg = btn('일정등록');
        const hasReg = () => { const g = d.body.innerText.replace(/\s+/g, ' '); return g.includes(`${spec.kind} ${spec.from}`) && (!spec.visit || g.includes(spec.visit)); };
        if (reg && spec.visit && spec.content) { reg.click(); await waitFor(hasReg, 2000, 50); }
        const regOk = hasReg();
        step('일별 업무계획 등록', regOk, regOk ? '일정등록으로 일별 계획을 넣었습니다' : '일정등록을 확인하지 못했습니다(화면에서 [일정등록]을 누르세요)');
      } else if (spec.type === 'leave') {
        const kb = btn(spec.kind); if (kb) { if (spec.kind === '보상휴가') press(kb); else kb.click(); await waitFor(() => selectedChoice(btn(spec.kind)), 900, 40); } step('휴가구분', selectedChoice(btn(spec.kind)), spec.kind + ' (선택 반영 확인 필요 시 직접 확인)');
        step('휴가기간', await setDates('휴가기간', spec.from, spec.to), spec.from === spec.to ? spec.from : `${spec.from} ~ ${spec.to}`);
        { const dup = (await waitFor(() => infoDlgs().length, 550, 40)) ? await dismissInfo() : ''; if (dup) step('중복 근태', false, '같은 기간에 이미 근태가 있습니다: ' + (dupOf(dup) || '화면의 중복근태 목록 확인'), 1); }
        if (spec.time) step('시작/종료시간', await setTimes('시작/종료시간', spec.time), hm(spec.time.s) + '~' + hm(spec.time.e));
        if (spec.reason) { const i = rowInputs('비고(사유)')[0]; if (i) await type(i, spec.reason); step('비고(사유)', !!(i && rowInputs('비고(사유)')[0].value === spec.reason), spec.reason); } else step('비고(사유)', true, '비워 둠(선택 항목)', 1);
        if (Number.isFinite(spec.deduction)) {
          const applied = () => (rowInputs('신청시간')[0]?.value || '').match(/^(\d+)시간\s*(\d+)분$/);
          const matches = await waitFor(() => { const m = applied(); return m && +m[1] * 60 + +m[2] === spec.deduction; }, 2200, 70);
          step('보상휴가 차감', matches, matches ? applied()?.[0] : '미리보기와 그룹웨어 신청시간이 일치하지 않습니다. 화면에서 확인해 주세요.', 1);
        }
        const days = (rowInputs('신청일수')[0] || {}).value || '';
        if (days) step('신청일수', true, `${days}일 (화면 계산)`, 1);
      } else if (spec.type === 'swap' && typeof attSwapFill === 'function') { await attSwapFill({d, spec, step, btn, press, leaf, vis, rowInputs, type, setDates, infoDlgs, dismissInfo, dupOf, assertLive});
      } else {
        const radio = [...d.querySelectorAll('input[type=radio]')].filter(vis).find(r => { const lab = r.closest('label') || r.parentElement; return lab && (lab.innerText || '').trim() === spec.pay; }) || (() => { const l = leaf(d, spec.pay); return l && l.closest('label') && l.closest('label').querySelector('input[type=radio]'); })();
        if (radio) { radio.click(); await waitFor(() => radio.checked, 600, 40); } step('신청구분', !!(radio && radio.checked), spec.pay);
        step('근무일', await setDates('연장근무시작일', spec.from, spec.to), spec.from);
        { const dup = (await waitFor(() => infoDlgs().length, 550, 40)) ? await dismissInfo() : ''; if (dup) step('중복 근태', false, '같은 날에 이미 근태가 있습니다: ' + (dupOf(dup) || '화면의 중복근태 목록 확인'), 1); }
        // 근무구분 버튼은 신청구분이 보상이면 ‘휴일근무(보상)’처럼 이름이 바뀌고, 휴일근무는 근무일을 넣은 뒤에야 누를 수 있다
        { const names = /보상/.test(spec.pay) ? [spec.kind + '(보상)', spec.kind] : [spec.kind]; const kb = names.map(btn).find(Boolean); if (kb) { kb.click(); await waitFor(() => selectedChoice(kb), 900, 40); } step('근무구분', selectedChoice(kb), kb ? (kb.innerText || '').trim() : names[0]); }
        if (spec.reason) { const i = rowInputs('비고(사유)')[0]; if (i) await type(i, spec.reason); step('비고(사유)', !!(i && rowInputs('비고(사유)')[0].value === spec.reason), spec.reason); } else step('비고(사유)', false, '비어 있음(직접 입력)');
        if (spec.time) {
          const r2 = [...d.querySelectorAll('input[type=radio]')].find(x => x.value === 'MANUAL_RANGE');
          if (r2) { r2.click(); await waitFor(() => r2.checked && rowInputs('연장근무시작일', 'input[class*=OBTTimePicker2_input]').some(x => !x.disabled), 1000, 40); }
          const okT = await setTimes('연장근무시작일', spec.time);
          step('근무 시간', !!(r2 && r2.checked && okT), hm(spec.time.s) + '~' + hm(spec.time.e) + ' (작성기준: 시작/종료시간)');
        } else step('작성기준·시간', true, '시간은 화면의 작성기준(태깅시간 등)대로 둡니다. 다르면 화면에서 고치세요', 1);
      }
      if (spec.title) {
        const ti = rowInputs('제목')[0];
        if (ti) { await type(ti, spec.title); step('제목', ti.value === spec.title, spec.title); }
        else step('제목(예상)', true, spec.title + ' — 근태신청서에는 제목 칸이 없어, 신청완료 때 그룹웨어가 정하는 제목입니다(내 지난 신청 형식 기준)', 1);
      }
      // 입력 실패나 중복 안내가 있으면 절대 신청하지 않는다. 신청완료는 한 번만 시도한다.
      assertLive();
      if (steps.some(s => !s.ok) || AUTO.blocked.length) throw new Error('입력 또는 중복 항목 확인이 필요하여 신청완료를 누르지 않았습니다');
      if (!attBinders().includes(spec.binder)) throw new Error('기록물철 선택이 없어 신청하지 않았습니다');
      const submit = btn('신청완료');
      if (!submit || submit.disabled) throw new Error('신청완료 버튼을 찾지 못했습니다');
      submitAttempted = true;
      step('신청완료', false, '신청완료를 시도했습니다. 결과가 불확실하면 재시도 전에 그룹웨어에서 확인하세요', 1);
      try { AUTO.allow = true; submit.click(); } finally { AUTO.allow = false; }
      submitVerified = !!(await waitFor(() => live() && leaf(d, '상신정보') && btn('결재상신'), 8000, 60));
      Object.assign(steps[steps.length - 1], {ok: submitVerified, detail: submitVerified ? '상신정보와 결재상신 버튼을 확인했습니다' : '신청완료 결과를 확인하지 못했습니다. 중복 방지를 위해 다시 시도하지 말고 그룹웨어에서 확인하세요'}); steps.push(); // 진행 창에 바뀐 결과를 바로 보인다
      if (!submitVerified) throw new Error('신청 반영 여부 미확인');
      assertLive();
      if (spec.type === 'swap' && (typeof attSwapTitle !== 'function' || !(await attSwapTitle({spec, step, rowInputs, type})))) throw new Error('제목 입력을 확인하지 못해 결재상신을 누르지 않았습니다');
      const approval = btn('결재상신');
      if (!approval || approval.disabled) throw new Error('결재상신 버튼을 찾지 못했습니다');
      if (typeof GW === 'object' && GW && typeof GW.submittedRange === 'function') {
        try { const r = await GW.submittedRange({days: 2, size: 50}); knownSubIds = new Set(((r && r.docs) || []).map(x => x && x.docId).filter(Boolean)); } catch {}
      }
      // window.open의 반환 창만 추적한다. 미감지 시 성공으로 보지 않으며 재클릭하지 않는다.
      pop = await attCapturePopup(w, window, approval);
      popupOpened = !!pop; attLastPop = pop;
      step('전자결재 팝업', popupOpened, popupOpened ? '팝업을 열었습니다' : '팝업을 감지하지 못했습니다. 팝업 차단 여부와 열린 창을 확인하세요. 중복 방지를 위해 다시 누르지 않았습니다', 1);
      if (!popupOpened) throw new Error('전자결재 팝업 미감지');
      await waitFor(() => { try { if (!pop.closed && pop.document && pop.document.querySelector(GW_SEL.binderInput)) { pd = pop.document; return true; } } catch {} return false; }, 10000, 60);
      if (!pd) throw new Error('팝업의 기록물철 입력칸을 확인하지 못했습니다. 열린 팝업에서 직접 선택하세요');
      installGuard(pop);
      assertLive();
      const inp = pd.querySelector(GW_SEL.binderInput), pick = inp.parentElement?.querySelector('button');
      if (!pick) throw new Error('기록물철 선택 버튼을 찾지 못했습니다');
      pick.click();
      binderVerified = await attPickBinder(pd, inp, spec.binder, vis, assertLive);
      step('기록물철', binderVerified, binderVerified ? spec.binder + ' 반영 확인' : '선택 반영을 확인하지 못했습니다. 팝업에서 직접 확인하세요', 1);
      // 임시저장은 생략하고 본문 준비까지 확인한 뒤 결재 팝업을 열어 둔 채 멈춘다.
      if (binderVerified && spec.type !== 'swap' && typeof attAwaitApprovalBody === 'function') {
        await attAwaitApprovalBody(pd, spec, step, assertLive);
      }
      if (binderVerified) { try { pop.focus(); } catch {} }
    } catch (e) { step('중단', false, e.message, 1); }
    finally { AUTO.running = false; if (typeof progEnd === 'function') progEnd(steps, 1500); if (popupOpened && pop && owner === currentKey && owner === getUserKey() && typeof attWatchApprovalPopup === 'function') attWatchApprovalPopup(pop, pd, spec, knownSubIds); if (live()) { try { const done = [...d.querySelectorAll('button')].find(x => /신청완료/.test(x.textContent || '')); if (done) done.scrollIntoView({block: 'center', inline: 'nearest'}); } catch {} if (typeof markPaneDirty === 'function') markPaneDirty(f, url); } }
    if (owner !== currentKey || owner !== getUserKey()) return {status: 'failed', submitAttempted: steps.some(s => s.name === '신청완료')}; // 계정이 바뀌었으면 앞 사람의 값을 기록·화면에 남기지 않는다
    step('안전장치', AUTO.blocked.length === 0, AUTO.blocked.length ? `자동 실행 중 ${AUTO.blocked.join(', ')} 클릭을 막았습니다` : popupOpened && !pop.closed ? '최종 결재는 누르지 않았습니다. 열린 전자결재 팝업에서 확인한 뒤 [결재]를 누르세요' : '최종 결재는 누르지 않았습니다. 지금 열려 있는 전자결재 팝업은 확인되지 않습니다', 1);
    const bad = steps.filter(s => !s.ok).length, fill = steps.filter(s => !s.keep), got = fill.filter(s => s.ok).length;
    const submitAttemptedResult = steps.some(s => s.name === '신청완료');
    const submitVerifiedResult = steps.some(s => s.name === '신청완료' && s.ok);
    const popupOpenedResult = steps.some(s => s.name === '전자결재 팝업' && s.ok);
    const binderVerifiedResult = steps.some(s => s.name === '기록물철' && s.ok);
    const stop = steps.some(s => s.name === '중단'); // 도중에 멈추면 시도하지 않은 칸은 단계에 없어 분모를 쓰지 않는다
    const summary = (!got ? (fill.length ? '신청서에 채운 칸을 확인하지 못했습니다. 화면을 확인하세요.' : '신청서를 채우지 못했습니다.') : stop ? `도중에 멈췄습니다. ${got}개 항목을 넣었고 나머지는 확인하지 못했습니다.` : `${got}/${fill.length} 항목을 채웠습니다${bad ? `(${bad}개 확인 필요)` : ''}.`) + (submitAttemptedResult ? (submitVerifiedResult ? ' 신청완료 화면을 확인했습니다.' : ' 신청 반영 여부는 미확인입니다. 재시도 전에 확인하세요.') : ' 신청완료는 누르지 않았습니다.') + (popupOpenedResult ? ' 최종 결재는 열린 전자결재 팝업에서 확인한 뒤 직접 누르세요.' : ' 결재 팝업은 확인되지 않았습니다.');
    const rec = logActionRecord({command: `근태신청 준비: ${ATT_FORM[spec.type]}`, type: '근태', target: `${spec.from} ${spec.kind || ''}`, summary, steps: steps.map(s => `${s.ok ? '✓' : '✗'} ${s.name}: ${s.detail}`), status: !got ? 'error' : bad || !submitVerifiedResult || !popupOpenedResult || !binderVerifiedResult ? 'partial' : 'success', verified: !bad && submitVerifiedResult && popupOpenedResult && binderVerifiedResult});
    const out = {status: !got ? 'failed' : bad || !submitVerifiedResult || !popupOpenedResult || !binderVerifiedResult ? 'partial' : 'success', total: fill.length, failed: bad, submitAttempted: submitAttemptedResult, submitVerified: submitVerifiedResult, popupOpened: popupOpenedResult, binderVerified: binderVerifiedResult};
    const was = typeof progEnd === 'function' ? progEnd(steps) : ''; if (typeof overlayYield === 'function' && overlayYield(summary, rec)) return out;
    // 신청이 반영된 출장만 차량 예약으로 잇는다(대중교통·자가용을 고른 출장은 빼고). 예약은 자원 예약 화면에서 사용자가 누른다.
    const tripCar = spec.type === 'trip' && submitVerifiedResult && spec.time && !/대중교통|자가용/.test(spec.transport || '') && allowed('resource');
    S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal peek"><div class="dlg fil${was ? ' on' : ''}" data-stop="1" role="dialog" aria-label="근태신청 준비 결과">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2>${!got ? (fill.length ? '입력을 확인하지 못했습니다' : '신청서를 채우지 못했습니다') : bad ? '신청서를 일부 채웠습니다 (확인 필요)' : '전자결재 팝업에서 최종 확인'}</h2>
      <div class="muted u-mb-8px">${esc(ATT_FORM[spec.type])} · ${esc(spec.from)}${spec.to && spec.to !== spec.from ? ' ~ ' + esc(spec.to) : ''}${spec.time ? ' · ' + hm(spec.time.s) + '~' + hm(spec.time.e) : ''}<br>${esc(summary)}</div>${was}${fillSteps(steps)}
      <div class="acts u-mt-12px">${tripCar ? `<button class="btn sm" data-act="attTripReserve" data-v="${esc(spec.from.replace(/-/g, ''))}" data-s="${esc(hm(spec.time.s))}" data-e="${esc(hm(spec.time.e))}">${spec.to !== spec.from ? '첫날 ' : ''}이 시간으로 차량 예약</button>` : ''}${['leave', 'trip'].includes(spec.type) && submitVerifiedResult ? '<button class="btn sm" data-act="attAbsence">부재설정 열기</button>' : ''}${typeof attReopenBtn === 'function' ? attReopenBtn(spec, out) : ''}<button class="btn sm primary" data-act="closeHelp">확인하고 계속</button></div></div></div>`;
    return out;
  }
