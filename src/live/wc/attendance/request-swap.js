// GW 비서 · 근무일대체신청서(근무변경신청서, HPD0140) 자동 기입 조각
// 근태신청 준비(request.js)의 fillAttendanceForm이 자기 도우미를 넘겨 부른다. 결재상신 직전까지만 채우고, 상신·결재는 하지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 휴일근무일은 쉬는 날이어야 하고, 쉬는 날로 바꿔 지정하는 대체휴무일은 근무일이어야 한다(최종 판단은 그룹웨어)
  function attSwapWarn(st) {
    const wk = v => /^\d{4}-\d{2}-\d{2}/.test(v || '') && (typeof attIsDayOff === 'function' ? attIsDayOff(String(v).slice(0, 10)) : [0, 6].includes(new Date(String(v).slice(0, 10) + 'T00:00:00Z').getUTCDay()));
    return (/^\d{4}-\d{2}-\d{2}/.test(st.s || '') && !wk(st.s) ? '휴일근무일이 평일입니다. 토·일·공휴일이 맞는지 확인하세요. ' : '') + (st.kind === ATT_KINDS.swap[1] && wk(st.e) ? '대체휴무일이 쉬는 날(토·일·공휴일)입니다. 확인하세요.' : '');
  }
  // 대체휴무일 기본값: 휴일근무일 다음 평일(같은 날이면 신청할 수 없다)
  function attSwapNextWorkday(iso) {
    if (typeof attNextWorkday === 'function') return attNextWorkday(iso);
    let t = Date.parse(iso + 'T00:00:00Z') + 86400000;
    while ([0, 6].includes(new Date(t).getUTCDay())) t += 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }

  // 근무변경신청서: 신청구분 버튼을 누르면 양식이 초기화되므로 가장 먼저 누른다. 그 다음 대체방식 → 날짜 → 근무시간 코드 → 사유 순서.
  async function attSwapFill(c) {
    const {d, spec, step, btn, press, leaf, vis, rowInputs, type, setDates, infoDlgs, dismissInfo, dupOf, assertLive} = c;
    const holiday = spec.kind === ATT_KINDS.swap[1];
    const kb = btn('근무일대체'); if (kb) { press(kb); await wait(500); } step('신청구분', !!kb, '근무일대체');
    assertLive();
    const radio = d.querySelector('input[type=radio][value=' + (holiday ? 'HOLIDAY' : 'LEAVE') + ']');
    if (radio) { if (!radio.checked) radio.click(); await waitFor(() => radio.checked, 800, 40); } step('대체방식', !!(radio && radio.checked), spec.kind);
    step('휴일근무일' + (holiday ? '·대체휴무일' : ''), await setDates('휴일근무일', spec.from, holiday ? spec.to : ''), holiday ? spec.from + ' → ' + spec.to : spec.from);
    { const dup = (await waitFor(() => infoDlgs().length, 550, 40)) ? await dismissInfo() : ''; if (dup) step('중복 근태', false, '같은 날에 이미 근태가 있습니다: ' + (dupOf(dup) || '화면의 중복근태 목록 확인'), 1); }
    if (!holiday) { const di = rowInputs('대체휴가').find(i => !/DatePicker/.test(i.className)); step('대체휴가 일수', !!(di && String(di.value).trim() === '1'), (di && di.value) ? di.value + '일' : '일수를 확인하지 못했습니다'); }
    // 근무시간 코드는 도움창에서 고른다(글자로 적으면 시간이 비워진다)
    const codeIn = () => rowInputs('시작/종료시간')[0];
    if (!codeIn() || String(codeIn().value).trim() !== '표준근무') {
      const ci = codeIn(); const cq = ci && ci.getBoundingClientRect();
      const pb = ci && [...d.querySelectorAll('button')].filter(b => { const q = b.getBoundingClientRect(); return vis(b) && Math.abs(q.top + q.height / 2 - (cq.top + cq.height / 2)) < 16 && q.left >= cq.left; }).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)[0];
      if (pb) {
        press(pb);
        const cell = await waitFor(() => [...d.querySelectorAll('*')].filter(e => vis(e) && e.children.length === 0 && (e.textContent || '').trim() === '표준근무' && e.tagName !== 'INPUT').pop(), 3000, 60);
        if (cell) { press(cell); await wait(300); const ok = await waitFor(() => [...d.querySelectorAll('button')].filter(b => vis(b) && (b.innerText || '').trim() === '확인').pop(), 1500, 50); if (ok) { ok.click(); await waitFor(() => codeIn() && String(codeIn().value).trim() === '표준근무', 2500, 60); } }
      }
    }
    { const txt = d.body.innerText.replace(/\s+/g, ' '); const okCode = !!codeIn() && String(codeIn().value).trim() === '표준근무'; step('시작/종료시간', okCode && /오전\s*09:00/.test(txt) && /오후\s*06:00/.test(txt), okCode ? '표준근무 09:00~18:00' : '근무시간 코드(표준근무)를 고르지 못했습니다'); }
    // 대체휴무일 지정은 대체휴무일 쪽 시작/종료시간 칸이 따로 있다. 비어 있으면(오전 __:__) 신청이 거부되므로 단계 실패로 알린다.
    if (holiday) { const t = d.body.innerText.replace(/\s+/g, ' '); const n = (t.match(/오전\s*09:00/g) || []).length; step('대체휴무일 시간', n >= 2, n >= 2 ? '09:00~18:00' : '대체휴무일의 시작/종료시간이 비어 있습니다. 화면에서 직접 채우세요'); }
    // 사유 칸은 라벨보다 약간 아래에 있어 줄 맞춤이 어긋날 수 있으므로, 라벨 아래에 있는 처음의 화면 입력칸을 쓴다.
    if (spec.reason) {
      const reasonIn = () => { const lab = leaf(d, '사유'); if (!lab) return null; const lq = lab.getBoundingClientRect(); return [...d.querySelectorAll('input:not([type=radio]):not([type=checkbox]):not([type=hidden]), textarea')].filter(i => vis(i) && !/DatePicker|TimePicker/.test(i.className) && i.getBoundingClientRect().top > lq.top - 8 && i.getBoundingClientRect().left > lq.right - 2).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0] || null; };
      const ri = reasonIn(); if (ri) await type(ri, spec.reason);
      step('사유', !!(reasonIn() && reasonIn().value === spec.reason), spec.reason);
    } else step('사유', false, '사유가 비어 있습니다. 근무일대체는 사유를 적어야 합니다');
      
  }

  // 상신정보의 제목은 그룹웨어가 "()휴일대체근무신청(이름)"처럼 날짜 없이 만든다 → 날짜를 채운다(사용자가 제목을 고쳐 두었으면 그대로). 확인되면 true.
  async function attSwapTitle(c) {
    const {spec, step, rowInputs, type} = c;
    const ti = await waitFor(() => rowInputs('제목')[0], 3000, 60);
    const base = ti ? String(ti.value || '') : '';
    const want = spec.titleTouched && spec.title ? spec.title : /^\(\)/.test(base) ? base.replace(/^\(\)/, '(' + spec.from.slice(5) + ')') : (base || spec.title);
    if (ti && want && base !== want) await type(ti, want);
    const now = rowInputs('제목')[0];
    const ok = !!(now && want && now.value === want);
    step('제목', ok, want || '제목 칸을 찾지 못했습니다', 1);
    return ok;
  }
