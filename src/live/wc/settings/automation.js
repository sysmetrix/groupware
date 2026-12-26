// GW 비서 · 자동화(v0.65): 정해 둔 시각에 조회 문장을 대신 실행해 대화창에 올려 둔다.
// 안전 원칙: ① 등록할 수 있는 것은 로컬 라우터가 "조회 도구"로 알아듣는 문장뿐이다(신청·예약·작성·화면 이동은 거절).
//           ② 자동 실행은 외부 AI를 부르지 않는다(31번 조각 chatSend의 auto 경로). ③ 그룹웨어 탭이 열려 있는 동안에만 돈다.
//           ④ 같은 규칙은 하루 한 번만 실행한다(늦게 켜면 그날 한 번은 실행).
//           ⑤ v1.58: 공휴일·내 종일 휴가에는 건너뛰고(skipOff), 알릴 내용이 없으면 대화창에 올리지 않고(quiet), 끝나면 바탕화면 알림(notify)을 보낸다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const AUTO_MAX = 8;
  const AUTO_PRESETS = [
    {id: 'morning', name: '아침 브리핑', prompt: '아침 브리핑 해줘', time: '09:00', days: [1, 2, 3, 4, 5]},
    {id: 'approval', name: '결재함 점검', prompt: '결재 현황 알려줘', time: '10:00', days: [1, 2, 3, 4, 5], quiet: true},
    {id: 'mail', name: '안 읽은 메일 확인', prompt: '안 읽은 메일 보여줘', time: '13:30', days: [1, 2, 3, 4, 5], quiet: true},
    {id: 'deadline', name: '마감 기한 점검', prompt: '마감 임박한 일 알려줘', time: '14:00', days: [1, 2, 3, 4, 5], quiet: true},
    {id: 'evening', name: '퇴근 전 점검', prompt: '퇴근 전 점검해줘', time: '17:30', days: [1, 2, 3, 4, 5]},
    {id: 'week', name: '주간 미리 보기', prompt: '이번 주 브리핑 해줘', time: '09:10', days: [1]},
  ];
  // 아침·주간·퇴근 전 점검은 내 근무시간(설정 > 내 화면)을 따른다. 기본 09:00~18:00이면 예전과 같은 09:00·09:10·17:30.
  const autoHm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const autoPresets = () => { const w = typeof workHours === 'function' ? workHours() : {startMin: 540, endMin: 1080}; return AUTO_PRESETS.map(p => p.id === 'morning' ? {...p, time: autoHm(w.startMin)} : p.id === 'week' ? {...p, time: autoHm(w.startMin + 10)} : p.id === 'evening' ? {...p, time: autoHm(w.endMin - 30)} : p); };
  const autoValid = r => !!(r && typeof r.id === 'string' && r.id && typeof r.prompt === 'string' && r.prompt.trim() && Array.isArray(r.days) && r.days.length && r.days.every(n => Number.isInteger(n) && n >= 0 && n <= 6) && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(r.time || '')));
  const autoList = () => { const a = store.get('autos', []); return (Array.isArray(a) ? a : []).filter(autoValid).slice(0, AUTO_MAX); };
  const autoSave = list => store.set('autos', list.filter(autoValid).slice(0, AUTO_MAX));
  // 자동 실행에 올릴 수 있는 문장인가: 로컬 라우터가 조회 도구로 알아듣는 말만.
  function autoCheckPrompt(prompt) {
    const it = R.chatIntent(String(prompt || ''), new Date()), def = it.tool && it.confidence >= 0.9 ? CHAT_TOOLS.get(it.tool) : null;
    if (!def) return {ok: false, why: '이 문장은 정해진 조회로 알아듣지 못해 자동화로 등록할 수 없습니다. “오늘 요약 알려줘”, “안 읽은 메일 보여줘”처럼 조회하는 말로 정해 주세요.'};
    if (['get_staff_status', 'lookup_person'].includes(it.tool)) return {ok: false, why: '다른 직원의 개인 일정·연락처는 반복 자동 조회하지 않습니다. 필요할 때 직접 물어봐 주세요.'};
    if (def.kind === 'act' || CHAT_AUTO_BLOCK.has(it.tool)) return {ok: false, why: '신청·예약·작성·화면 이동은 자동으로 실행하지 않습니다. 조회와 브리핑만 자동화할 수 있습니다.'};
    return {ok: true, tool: it.tool, label: def.label || it.tool};
  }
  async function autoChange(owner, fn) {
    if (!autoOwner(owner)) return {ok: false, text: '계정이 변경되어 저장하지 않았습니다.'};
    if (!navigator.locks || typeof navigator.locks.request !== 'function') return {ok: false, text: '동시 저장 방지 기능을 사용할 수 없어 저장하지 않았습니다.'};
    try {
      return await navigator.locks.request('bwyfgw:auto:' + owner, {ifAvailable: true}, lock => {
        if (!lock) return {ok: false, text: '자동화가 사용 중입니다. 잠시 후 다시 시도해 주세요.'};
        if (!autoOwner(owner)) return {ok: false, text: '계정이 변경되어 저장하지 않았습니다.'};
        return fn();
      });
    } catch (e) { logError('auto.lock', e.message || String(e)); return {ok: false, text: '자동화를 저장하지 못했습니다. 다시 시도해 주세요.'}; }
  }
  const autoAdd = (data, owner = currentKey) => autoChange(owner, () => autoAddLocked(data));
  // 호출자는 계정 잠금을 보유해야 한다. 실행 중에는 잠금을 다시 요청하지 않는다.
  function autoAddLocked({name = '', prompt = '', time = '', days = [], quiet = false, skipOff = true, notify = true, team = false} = {}) {
    if (!autoOwner(currentKey)) return {ok: false, text: '로그인 계정이 변경되어 저장하지 않았습니다.'};
    const rule = {id: 'au' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(name || prompt).replace(/\s+/g, ' ').trim().slice(0, 24), prompt: String(prompt).replace(/\s+/g, ' ').trim().slice(0, 120), time: String(time), days: [...new Set((Array.isArray(days) ? days : []).map(Number))].sort((a, b) => a - b), on: true, last: '', lastAt: 0, made: Date.now(), ...(quiet === true ? {quiet: true} : {}), ...(skipOff === false ? {skipOff: false} : {}), ...(notify === false ? {notify: false} : {}), ...(team === true ? {team: true} : {})};
    if (!autoValid(rule)) return {ok: false, text: '실행 시각이나 요일을 알아보지 못했습니다.'};
    const chk = autoCheckPrompt(rule.prompt);
    if (!chk.ok) return {ok: false, text: chk.why};
    const list = autoList();
    if (list.some(r => r.prompt === rule.prompt && r.time === rule.time && r.days.join() === rule.days.join())) return {ok: false, text: '같은 자동화가 이미 있습니다.'};
    if (list.length >= AUTO_MAX) return {ok: false, text: `자동화는 ${AUTO_MAX}개까지 둘 수 있습니다. 쓰지 않는 것을 지운 뒤 추가해 주세요.`};
    // 오늘 이미 지난 시각이면 내일부터 실행한다(등록하자마자 실행되어 놀라지 않게).
    if (R.chatAutoDue(rule, Date.now())) rule.last = R.kstNow(new Date()).date;
    list.push(rule);
    if (autoSave(list) === false) return {ok: false, text: '저장 공간이 부족해 자동화를 저장하지 못했습니다.'};
    return {ok: true, rule, text: `자동화 “${rule.name}”${typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(rule.name), '을를').slice(-1) : '을(를)'} 등록했습니다. ${R.chatScheduleLabel(rule.days, rule.time)}에 실행합니다.`};
  }
  // v1.23: 자동화 관리는 설정에도 있다(홈에는 만든 자동화가 있을 때만 보인다).
  const autoCardRefresh = () => { try { if (S.view === 'home' && typeof homePartialRefresh === 'function') homePartialRefresh(); else if (S.view === 'settings' && typeof renderMain === 'function') renderMain(); } catch (e) { logError('auto.card', e.message); } };
  let autoBusy = false;
  // 실패한 규칙이 다른 규칙을 가로막거나 30초마다 반복되지 않게 잠시 쉰다.
  const autoRetry = new Map();
  const autoOwner = owner => owner !== 'default' && currentKey === owner && getUserKey() === owner;
  // v1.58: 오늘 건너뛸 이유(공휴일·내 종일 휴가). 일정 조회 범위 밖이거나 조회가 실패했으면 모르는 것이므로 건너뛰지 않고 실행한다.
  function autoSkipWhy(rule) {
    try {
      if (typeof R.chatAutoSkipReason !== 'function' || !S.raw || !S.raw.data) return '';
      const d = S.raw.data, lv = d.leave || {}, sc = d.schedule || {};
      return R.chatAutoSkipReason(rule, R.kstNow(new Date()).date, {holidays: Array.isArray(sc.holidays) ? sc.holidays : [], leaves: [...(Array.isArray(lv.upcoming) ? lv.upcoming : []), ...(Array.isArray(lv.history) ? lv.history : [])], days: d.attendance && Array.isArray(d.attendance.days) ? d.attendance.days : []});
    } catch (e) { logError('auto.skip', e.message || String(e)); return ''; }
  }
  // v1.58: 끝난 자동화를 바탕화면 알림으로. 설정의 '바탕화면 알림'이 켜져 있고 화면을 보고 있지 않을 때만 보낸다.
  function autoNotify(rule, status, reply) {
    try {
      if (rule.notify === false || !S.settings || !S.settings.notify || (typeof notifyOk === 'function' && !notifyOk('auto')) || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      if (S.open && typeof document !== 'undefined' && !document.hidden) return;
      const body = status === 'failed' ? '조회에 실패했습니다. 그룹웨어 비서 대화창에서 확인하세요.' : String(reply && reply.text || '결과를 대화창에서 확인하세요.').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 2).join('\n').slice(0, 140);
      const n = new Notification('GW 비서 · ' + String(rule.name || '자동화'), {body, tag: 'bwyfgw-auto-' + rule.id});
      n.onclick = () => { try { window.focus(); n.close(); } catch {} };
    } catch (e) { logError('auto.notify', e.message || String(e)); }
  }
  async function autoRun(id, manual = false) {
    const owner = currentKey, list = autoList(), r = list.find(x => x.id === id);
    if (!r || autoBusy || !autoOwner(owner)) return false;
    if (chatState().busy) { if (manual) toast('답변을 만드는 중입니다. 끝난 뒤 다시 눌러 주세요.'); return false; }
    if (!navigator.locks || typeof navigator.locks.request !== 'function') { if (manual) toast('중복 실행 방지 기능을 사용할 수 없어 실행하지 않았습니다.'); return false; }
    autoBusy = true;
    let ran = false, attempted = false;
    try {
      // 규칙별이 아니라 계정별로 잠가 서로 다른 규칙의 대화 저장도 겹치지 않게 한다.
      await navigator.locks.request('bwyfgw:auto:' + owner, {ifAvailable: true}, async lock => {
        if (!lock || !autoOwner(owner)) return;
        let latest = autoList(), cur = latest.find(x => x.id === id);
        if (!cur || (!manual && !R.chatAutoDue(cur, Date.now())) || chatState().busy) return;
        if (!manual && !S.loading && S.lastRefresh && Date.now() - new Date(S.lastRefresh).getTime() > 10 * 60000) { try { await refresh({silent: true}); } catch (e) { logError('auto.refresh', e.message); } }
        if (!autoOwner(owner)) return;
        // 새로 고침 중 규칙의 삭제·변경·끄기와 날짜 변경을 다시 확인한다.
        latest = autoList(); cur = latest.find(x => x.id === id);
        if (!cur || (!manual && !R.chatAutoDue(cur, Date.now()))) return;
        if (chatState().busy || S.loading || S.error || !S.a || !S.raw || S.raw.sessionExpired) return;
        if (!autoCheckPrompt(cur.prompt).ok) { logError('auto.run', '허용되지 않은 자동화 문장'); attempted = true; return; }
        if (!manual) {
          const why = autoSkipWhy(cur);
          if (why) { cur.last = R.kstNow(new Date()).date; cur.lastAt = Date.now(); cur.lastStatus = 'skipped'; cur.lastNote = why; if (autoSave(latest) === false) logError('auto.save', '건너뜀 기록 저장 실패'); return; }
        }
        delete cur.lastNote;
        const oldLast = cur.last, oldAt = cur.lastAt, oldStatus = cur.lastStatus, stamp = Date.now();
        // 실행 전에 영구 기록한다. 시작 후 탭 종료/오류는 결과가 불확실하므로 자동 재실행하지 않는다.
        if (!manual) cur.last = R.kstNow(new Date(stamp)).date;
        cur.lastAt = stamp; cur.lastStatus = 'started';
        attempted = true;
        if (autoSave(latest) === false) { logError('auto.save', '실행 기록 저장 실패'); return; }
        let promise;
        try {
          promise = chatSend(cur.prompt, {auto: cur.name || '자동화', team: cur.team === true});
          if (!chatState().busy) throw new Error('대화 실행을 시작하지 못함');
        } catch (e) {
          // 실제 시작 전의 확실한 실패만 되돌린다. 다른 탭의 변경은 보존한다.
          if (autoOwner(owner)) {
            const nowList = autoList(), nowRule = nowList.find(x => x.id === id);
            if (nowRule && nowRule.lastAt === stamp) { nowRule.last = oldLast; nowRule.lastAt = oldAt; nowRule.lastStatus = oldStatus; if (autoSave(nowList) === false) logError('auto.save', '실행 기록 복구 실패'); }
          }
          throw e;
        }
        ran = true;
        await promise;
        if (autoOwner(owner)) {
          const reply = chatState().msgs.at(-1), tools = reply && reply.role === 'ai' && Array.isArray(reply.tools) ? reply.tools : [];
          // 팀 정리(v1.80.0)는 담당 한 명의 실패 칩으로 전체를 실패로 보지 않는다: 엔진이 적어 둔 결과(autoOutcome)를 먼저 쓴다.
          const status = reply && (reply.autoOutcome === 'result' || reply.autoOutcome === 'failed') && reply.state !== 'error' ? reply.autoOutcome : reply && reply.state === 'error' || tools.some(t => t.state === 'err') ? 'failed' : tools.length && tools.every(t => t.state === 'ok') ? 'result' : 'unknown';
          // 알릴 내용이 없으면(조회 건수 0) 대화창에 올리지 않고 조용히 넘어간다. 수동 실행은 그대로 보여 준다.
          const quiet = !manual && cur.quiet === true && status === 'result' && reply && reply.autoCount === 0 && reply.state === 'done' && !(reply.cards || []).some(k => k && k.type === 'confirm');
          if (quiet) { const msgs = chatState().msgs, i = msgs.lastIndexOf(reply); if (i > 0 && msgs[i - 1] && msgs[i - 1].role === 'user' && msgs[i - 1].auto) msgs.splice(i - 1, 2); if (typeof chatSave === 'function') chatSave(); if (typeof chatRefresh === 'function') chatRefresh(); }
          const nowList = autoList(), nowRule = nowList.find(x => x.id === id);
          const finalStatus = quiet ? 'quiet' : status;
          if (nowRule && nowRule.lastAt === stamp) { nowRule.lastStatus = finalStatus; if (autoSave(nowList) === false) logError('auto.save', '실행 상태 저장 실패'); }
          if (typeof hookEmit === 'function') hookEmit('automation.done', {status: finalStatus, items: [{title: cur.name}]});
          if (!quiet && !manual && (status === 'result' || status === 'failed')) autoNotify(cur, status, reply);
          if (S.open && !(quiet && !manual)) toast(`“${cur.name}” ${status === 'failed' ? '조회에 실패했습니다. 홈 대화창에서 확인하세요.' : status === 'result' ? '조회 결과는 홈 대화창에서 확인하세요.' : '실행 결과를 확인하지 못했습니다. 홈 대화창을 확인해 주세요.'}`);
        }
      });
    } catch (e) { if (autoOwner(owner)) { logError('auto.run', e.message || String(e)); if (manual) toast('실행 결과를 확인하지 못했습니다. 홈 대화창을 확인해 주세요.'); } }
    finally {
      if (manual && !ran && autoOwner(owner)) toast('실행하지 못했습니다. 계정과 조회 상태를 확인해 주세요.');
      if (attempted && !ran) autoRetry.set(owner + ':' + id, Date.now() + 60000);
      else if (ran) autoRetry.delete(owner + ':' + id);
      autoBusy = false;
      if (autoOwner(owner)) autoCardRefresh();
    }
    return ran;
  }
  function autoTick() {
    try {
      if (!autoOwner(currentKey) || !S.a || !S.raw || S.loading || S.error || S.raw.sessionExpired || autoBusy || chatState().busy) return;
      const now = Date.now(), due = autoList().find(r => (autoRetry.get(currentKey + ':' + r.id) || 0) <= now && R.chatAutoDue(r, now));
      if (due) autoRun(due.id);
    } catch (e) { logError('auto.tick', e.message); }
  }
  const autoTimer = setInterval(autoTick, 30000);
  // 재시작 시 다음 주기까지 기다리지 않고 놓친 오늘 일정을 확인한다.
  const autoStartTimer = setTimeout(autoTick, 0);

  const ranAt = r => { if (!r.lastAt || !Number.isFinite(new Date(r.lastAt).getTime())) return '실행 이력 없음'; const k = new Date(r.lastAt + 9 * 3600000).toISOString(), when = k.slice(0, 10) === R.kstNow(new Date()).date ? `오늘 ${k.slice(11, 16)}` : `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))} ${k.slice(11, 16)}`; return `${when} · ${{started: '시작됨 (결과 미확인)', failed: '조회 실패', result: '결과 생성 (대화창 확인)', unknown: '결과 미확인', quiet: '알릴 내용 없음 (대화창에 올리지 않음)', skipped: `건너뜀 (${String(r.lastNote || '쉬는 날').slice(0, 24)})`}[r.lastStatus] || '실행 시도 (결과 미확인)'}`; };

  // 홈 오른쪽 '자동화' 카드
  function autoCardHtml() {
    const list = autoList(), now = Date.now();
    const onCount = list.filter(r => r.on !== false).length;
    const open = !!S.autoManageOpen;
    const nextRun = list.filter(r => r.on !== false).map(r => ({name: r.name, time: r.time, nx: R.chatAutoNext(r, now)})).filter(x => x.nx).sort((a, b) => (a.nx.date + a.time).localeCompare(b.nx.date + b.time))[0];
    const recent = list.filter(r => r.lastAt).sort((a,b) => b.lastAt - a.lastAt)[0];
    const rows = list.map(r => {
      const nx = R.chatAutoNext(r, now), on = r.on !== false;
      const stCls = r.lastStatus === 'result' || r.lastStatus === 'quiet' ? 'ok' : r.lastStatus === 'failed' ? 'err' : r.lastStatus === 'started' ? 'run' : 'idle';
      return `<li class="hm-auto${on ? '' : ' off'}"><button class="hm-sw" role="switch" aria-checked="${on}" data-act="autoToggle" data-v="${esc(r.id)}" aria-label="${esc(r.name)} 자동 실행" title="${on ? '끄기' : '켜기'}"><i></i></button><div class="hm-auto-b"><div class="hm-auto-h"><i class="hm-auto-dot st-${stCls}" aria-hidden="true"></i><b>${esc(r.name)}</b><span class="hm-auto-sch">${esc(R.chatScheduleLabel(r.days, r.time))}</span></div><span class="hm-auto-pr">“${esc(r.prompt)}”</span><span>${on ? (nx ? '다음 ' + esc(nx.label) + ' · ' : '') : '꺼짐 · '}${esc(ranAt(r))}</span></div><div class="hm-auto-acts"><button type="button" class="hm-ico auto-edit" data-act="autoEdit" data-v="${esc(r.id)}" aria-label="${esc(r.name)} 수정">수정</button>${list.length < AUTO_MAX ? `<button type="button" class="hm-ico auto-edit" data-act="autoDup" data-v="${esc(r.id)}" aria-label="${esc(r.name)} 복제" title="이 규칙을 복사해 새로 만들기">복제</button>` : ''}<button class="hm-ico hm-ico-run" data-act="autoRun" data-v="${esc(r.id)}" title="지금 실행" aria-label="${esc(r.name)} 지금 실행">${ic('play')}</button><button class="hm-ico hm-ico-del" data-act="autoDel" data-v="${esc(r.id)}" title="삭제" aria-label="${esc(r.name)} 삭제">${ic('x')}</button></div></li>`;
    }).join('');
    const have = new Set(list.map(r => r.prompt));
    const presets = list.length >= AUTO_MAX ? '' : autoPresets().filter(p => !have.has(p.prompt)).slice(0, 4).map(p => `<button class="hm-chip" data-act="autoPreset" data-v="${esc(p.id)}" title="${esc(R.chatScheduleLabel(p.days, p.time))}에 “${esc(p.prompt)}” 실행">${ic('plus')}<span>${esc(p.name)}</span><small>${esc(R.chatScheduleLabel(p.days, p.time))}</small></button>`).join('');
    const bulkBtn = list.length > 1 ? `<div class="hm-auto-bulk"><span class="hm-auto-pk">등록된 규칙 (${list.length}/${AUTO_MAX})</span><button type="button" class="auto-dp" data-act="autoToggleAll" data-v="${onCount ? 'off' : 'on'}">${onCount ? '모두 끄기' : '모두 켜기'}</button></div>` : '';
    const panel = open ? `<div class="hm-auto-panel">${bulkBtn}${rows ? `<ul class="hm-auto-l">${rows}</ul>` : '<p class="hm-empty">정해 둔 시각에 비서가 먼저 조회해 대화창에 올려 둡니다.</p>'}${presets ? `<div class="hm-auto-p-wrap"><span class="hm-auto-pk">빠른 추가</span><div class="hm-auto-p">${presets}</div></div>` : ''}</div>` : '';
    const kpi = `<div class="hm-auto-kpi"><div class="hm-ak"><span>다음 실행</span><b>${nextRun ? `${esc(nextRun.name)} · ${esc(nextRun.nx.label)}` : '예정된 실행 없음'}</b></div><div class="hm-ak"><span>최근 시도</span><b>${recent ? `${esc(recent.name)} · ${esc(ranAt(recent))}` : '실행 이력 없음'}</b></div></div>`;
    return `<section class="hm-card hm-autos" aria-label="자동화"><div class="hm-card-h"><h3 class="hm-card-k">자동화</h3><span class="hm-auto-stat${onCount ? ' on' : ''}">${list.length ? `켜짐 ${onCount}/${list.length}` : '없음'}</span><button class="hm-auto-add" data-act="autoNew" title="새 자동화 만들기">${ic('plus')}<span>만들기</span></button></div>${kpi}<button type="button" class="hm-auto-tog${open ? ' open' : ''}" data-act="autoManageToggle" aria-expanded="${open}"><span class="hm-auto-tog-l">${ic('gear')}<span>자동화 관리</span><em class="hm-auto-cnt">${list.length}</em></span><span class="hm-auto-tog-r"><span>${open ? '접기' : '열기'}</span><span class="hm-auto-chev" aria-hidden="true">▾</span></span></button>${panel}${autoFormHtml()}<p class="hm-note">한국 시간 기준 · 탭 열림 및 로그인 유지 시 실행됩니다.</p></section>`;
  }
  HOME_ACTS.autoManageToggle = () => { S.autoManageOpen = !S.autoManageOpen; autoCardRefresh(); };
  HOME_ACTS.autoPreset = async (el, v) => { const p = autoPresets().find(x => x.id === v); if (!p) return; const r = await autoAdd(p); toast(r.text); autoCardRefresh(); };
  HOME_ACTS.autoToggle = async (el, v) => {
    const owner = currentKey, initial = autoList().find(x => x.id === v); if (!initial) return;
    const signature = autoSignature(initial);
    const result = await autoChange(owner, () => {
      const list = autoList(), r = list.find(x => x.id === v);
      if (!r || autoSignature(r) !== signature) return {ok: false, text: '자동화가 변경되었거나 삭제되었습니다. 다시 확인해 주세요.'};
      r.on = r.on === false; if (r.on && R.chatAutoDue(r, Date.now())) r.last = R.kstNow(new Date()).date;
      if (autoSave(list) === false) return {ok: false, text: '저장하지 못했습니다. 다시 시도해 주세요.'};
      return {ok: true, text: `“${r.name}” 자동 실행을 ${r.on ? '켰습니다' : '껐습니다'}.`};
    });
    toast(result.text); autoCardRefresh();
  };
  HOME_ACTS.autoRun = (el, v) => { autoRun(v, true); };
  HOME_ACTS.autoDup = (el, id) => {
    const r = autoList().find(x => x.id === id);
    if (!r || !autoOwner(currentKey)) return;
    S.autoForm = {owner: currentKey, id: '', name: (r.name + ' (복사)').slice(0, 24), prompt: r.prompt, time: r.time, days: [...r.days], quiet: r.quiet === true, skipOff: r.skipOff !== false, notify: r.notify !== false, team: r.team === true, error: ''};
    S.autoManageOpen = true; autoCardRefresh(); $('#autoName')?.focus();
  };
  HOME_ACTS.autoToggleAll = async (el, v) => {
    const on = v === 'on', owner = currentKey;
    const result = await autoChange(owner, () => {
      const list = autoList();
      if (!list.length) return {ok: false, text: '변경할 자동화가 없습니다.'};
      const now = Date.now(), td = R.kstNow(new Date(now)).date;
      for (const r of list) { r.on = on; if (on && R.chatAutoDue(r, now)) r.last = td; }
      if (autoSave(list) === false) return {ok: false, text: '저장하지 못했습니다. 다시 시도해 주세요.'};
      return {ok: true, text: `자동화 ${list.length}개를 모두 ${on ? '켰습니다' : '껐습니다'}.`};
    });
    toast(result.text); autoCardRefresh();
  };
  // 실행 기록은 충돌 대상이 아니다. 사용자가 편집하는 설정과 켜짐 상태만 비교한다.
  const autoSignature = r => JSON.stringify([r.name, r.prompt, r.time, r.days, r.on !== false, r.quiet === true, r.skipOff !== false, r.notify !== false, r.team === true]);
  HOME_ACTS.autoDel = async (el, v) => {
    const owner = currentKey, r = autoList().find(x => x.id === v); if (!r || !autoOwner(owner)) return;
    const signature = autoSignature(r), josa = typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(r.name), '을를').slice(-1) : '을(를)';
    const ok = typeof askConfirm === 'function' ? await askConfirm('자동화 삭제', `자동화 “${r.name}”${josa} 삭제할까요?`, '삭제', true) : confirm(`자동화 “${r.name}”${josa} 삭제할까요?`);
    if (!ok) return;
    const result = await autoChange(owner, () => {
      const latest = autoList(), cur = latest.find(x => x.id === v);
      if (!cur || autoSignature(cur) !== signature) return {ok: false, text: '자동화가 변경됐습니다. 다시 확인해 주세요.'};
      if (autoSave(latest.filter(x => x.id !== v)) === false) return {ok: false, text: '삭제 내용을 저장하지 못했습니다. 다시 시도해 주세요.'};
      return {ok: true, text: `자동화 “${r.name}”${josa} 삭제했습니다.`};
    });
    if (result.ok && S.autoForm && S.autoForm.id === v && S.autoForm.owner === owner) S.autoForm = null;
    toast(result.text); autoCardRefresh();
  };
  const autoChkText = prompt => {
    const p = String(prompt || '').trim();
    if (!p) return {cls: '', text: '조회 문장을 입력하면 인식 결과를 바로 확인합니다.'};
    const chk = autoCheckPrompt(p);
    return chk.ok ? {cls: 'ok', text: `✓ ${chk.label} · 자동화 가능`} : {cls: 'warn', text: chk.why};
  };
  function autoFormHtml() {
    const f = S.autoForm;
    if (!f || f.owner !== currentKey || !autoOwner(f.owner)) return '';
    const chk = autoChkText(f.prompt);
    const chips = autoPresets().slice(0, 5).map(p => `<button type="button" class="auto-qchip" data-act="autoFillPreset" data-v="${esc(p.id)}">${esc(p.name)}</button>`).join('');
    return `<div class="auto-form" role="group" aria-label="자동화 ${f.id ? '수정' : '추가'}"><div class="auto-form-h"><h4>자동화 ${f.id ? '수정' : '추가'}</h4><span class="auto-form-tz">한국 시간 기준</span></div><div class="auto-qchips">${chips}</div><label>이름<input id="autoName" maxlength="24" value="${esc(f.name)}" placeholder="예: 아침 브리핑"></label><label>실행할 조회 문장<input id="autoPrompt" maxlength="120" value="${esc(f.prompt)}" placeholder="예: 안 읽은 메일 보여줘"><small id="autoChk" class="auto-chk ${chk.cls}">${esc(chk.text)}</small></label><div class="auto-row"><label>실행 시각 (한국 시간)<input id="autoTime" type="time" value="${esc(f.time)}"></label><div class="auto-day-pre"><button type="button" class="auto-dp" data-act="autoDaysPreset" data-v="1,2,3,4,5">평일</button><button type="button" class="auto-dp" data-act="autoDaysPreset" data-v="0,1,2,3,4,5,6">매일</button><button type="button" class="auto-dp" data-act="autoDaysPreset" data-v="1">매주 월</button></div></div><fieldset><legend>반복 요일</legend><div class="auto-days">${['일','월','화','수','목','금','토'].map((day, i) => `<label class="${f.days.includes(i) ? 'on' : ''}"><input type="checkbox" name="autoDay" value="${i}" ${f.days.includes(i) ? 'checked' : ''}><span>${day}</span></label>`).join('')}</div></fieldset><fieldset class="auto-opts"><legend>실행 방식</legend><label class="auto-opt"><input type="checkbox" name="autoOpt" value="skipOff" ${f.skipOff !== false ? 'checked' : ''}><span>공휴일과 내 종일 휴가에는 건너뛰기</span></label><label class="auto-opt"><input type="checkbox" name="autoOpt" value="quiet" ${f.quiet ? 'checked' : ''}><span>알릴 내용이 없으면 대화창에 올리지 않기</span></label><label class="auto-opt"><input type="checkbox" name="autoOpt" value="notify" ${f.notify !== false ? 'checked' : ''}><span>끝나면 바탕화면 알림도 보내기 (설정에서 바탕화면 알림을 켠 경우)</span></label><label class="auto-opt"><input type="checkbox" name="autoOpt" value="team" ${f.team === true ? 'checked' : ''}><span>AI 에이전트 팀이 정리하기 (조회 요약을 연결한 외부 AI로 보냄 · AI 연결과 에이전트 팀이 켜져 있을 때만, 실패하면 기본 조회)</span></label></fieldset><p>조회·브리핑만 실행합니다. 지난 시각은 다음 주기부터 실행합니다.</p><p id="autoError" role="alert">${esc(f.error || '')}</p><div class="auto-form-actions"><button type="button" class="auto-save ch-btn-chic" data-act="autoFormSave">저장</button><button type="button" class="auto-cancel" data-act="autoFormCancel">취소</button></div></div>`;
  }
  function autoFormInput(t) {
    const f = S.autoForm; if (!f || !autoOwner(f.owner) || !t.closest('.auto-form')) return;
    if (t.id === 'autoName') f.name = t.value;
    else if (t.id === 'autoPrompt') {
      f.prompt = t.value;
      const el = $('#autoChk'); if (el) { const c = autoChkText(f.prompt); el.textContent = c.text; el.className = 'auto-chk ' + c.cls; }
    }
    else if (t.id === 'autoTime') f.time = t.value;
    else if (t.name === 'autoOpt') { if (t.value === 'skipOff' || t.value === 'quiet' || t.value === 'notify' || t.value === 'team') f[t.value] = !!t.checked; }
    else if (t.name === 'autoDay') { const day = Number(t.value); f.days = f.days.filter(x => x !== day); if (t.checked) f.days.push(day); f.days.sort((a,b) => a-b); if (t.parentElement && t.parentElement.classList) t.parentElement.classList.toggle('on', !!t.checked); }
    else return;
    f.error = '';
  }
  HOME_ACTS.autoFillPreset = (el, v) => {
    const f = S.autoForm, p = autoPresets().find(x => x.id === v);
    if (!f || !p || !autoOwner(f.owner)) return;
    f.name = p.name; f.prompt = p.prompt; f.time = p.time; f.days = [...p.days]; f.quiet = p.quiet === true; f.error = '';
    autoCardRefresh();
  };
  HOME_ACTS.autoDaysPreset = (el, v) => {
    const f = S.autoForm; if (!f || !autoOwner(f.owner)) return;
    const ds = String(v || '').split(',').map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6);
    if (!ds.length) return;
    f.days = [...new Set(ds)].sort((a, b) => a - b); f.error = '';
    autoCardRefresh();
  };
  HOME_ACTS.autoNew = () => { if (!autoOwner(currentKey)) return toast('로그인 계정을 확인해 주세요.'); S.autoForm = {owner: currentKey, id: '', name: '', prompt: '', time: '09:00', days: [1,2,3,4,5], quiet: false, skipOff: true, notify: true, error: ''}; S.autoManageOpen = true; autoCardRefresh(); $('#autoName')?.focus(); };
  HOME_ACTS.autoEdit = (el, id) => { const r = autoList().find(x => x.id === id); if (!r || !autoOwner(currentKey)) return; S.autoForm = {owner: currentKey, id, signature: autoSignature(r), name: r.name || '', prompt: r.prompt, time: r.time, days: [...r.days], quiet: r.quiet === true, skipOff: r.skipOff !== false, notify: r.notify !== false, team: r.team === true, error: ''}; S.autoManageOpen = true; autoCardRefresh(); $('#autoName')?.focus(); };
  HOME_ACTS.autoFormCancel = () => { S.autoForm = null; autoCardRefresh(); };
  HOME_ACTS.autoFormSave = async () => {
    const f = S.autoForm; if (!f) return;
    const error = text => { f.error = text; const node = $('#autoError'); if (node) node.textContent = text; };
    if (!autoOwner(f.owner)) return error('계정이 변경되어 저장하지 않았습니다. 새로고침 후 확인해 주세요.');
    const name = f.name.replace(/\s+/g, ' ').trim().slice(0,24), prompt = f.prompt.replace(/\s+/g, ' ').trim().slice(0,120), time = f.time, days = [...f.days].sort((a,b) => a-b);
    if (!name || !prompt) return error('이름과 실행할 조회 문장을 입력해 주세요.');
    if (!days.length || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return error('실행 시각과 반복 요일을 확인해 주세요.');
    const chk = autoCheckPrompt(prompt); if (!chk.ok) return error(chk.why);
    const result = await autoChange(f.owner, () => {
      if (S.autoForm !== f) return {ok: false, text: '입력 화면이 변경되어 저장하지 않았습니다.'};
      if (!f.id) return autoAddLocked({name, prompt, time, days, quiet: f.quiet === true, skipOff: f.skipOff !== false, notify: f.notify !== false, team: f.team === true});
      const list = autoList(), rule = list.find(x => x.id === f.id);
      if (!rule || autoSignature(rule) !== f.signature) return {ok: false, text: '다른 탭에서 변경됐습니다. 취소 후 다시 열어 주세요.'};
      if (list.some(x => x.id !== f.id && x.prompt === prompt && x.time === time && x.days.join() === days.join())) return {ok: false, text: '같은 자동화가 이미 있습니다.'};
      const changed = rule.time !== time || rule.days.join() !== days.join();
      Object.assign(rule, {name, prompt, time, days});
      for (const [k, on, dflt] of [['quiet', f.quiet === true, false], ['skipOff', f.skipOff !== false, true], ['notify', f.notify !== false, true], ['team', f.team === true, false]]) { if (on === dflt) delete rule[k]; else rule[k] = on; }
      if (changed && rule.on !== false && R.chatAutoDue(rule, Date.now())) rule.last = R.kstNow(new Date()).date;
      if (autoSave(list) === false) return {ok: false, text: '저장하지 못했습니다. 다시 시도해 주세요.'};
      return {ok: true, text: '자동화를 수정했습니다.'};
    });
    if (!result.ok) return error(result.text);
    if (S.autoForm === f) S.autoForm = null; toast(result.text); autoCardRefresh();
  };

  // ---------- 대화 도구 ----------
  const r0time = r => String(r && r.time || '');
  const AUTO_EXAMPLES = ['매일 9시에 아침 브리핑 해줘', '평일 17시 30분에 퇴근 전 점검해줘', '매주 월요일 9시 10분에 이번 주 브리핑 해줘', '평일 13시 30분에 안 읽은 메일 보여줘', '평일 10시에 결재 있을 때만 알려줘'];
  const AUTO_NAMES = {run_briefing: '브리핑', get_overview: '오늘 요약', list_mail: '메일 확인', list_tasks: '할 일 확인', list_deadlines: '마감 기한 확인', get_schedule: '일정 확인', list_approvals: '결재함 확인', list_notices: '공지 확인', list_alerts: '알림 확인', list_board_posts: '게시판 확인', list_mail_receipts: '수신확인', get_mail_quota: '메일 용량', get_staff_status: '직원 부재 확인', get_leave_status: '연차 현황', get_budget: '예산 확인'};
  chatRegisterTool({
    name: 'create_automation', label: '자동화 등록 준비', kind: 'act',
    description: '정해진 시각에 조회 문장을 자동 실행하는 자동화를 등록할 준비를 한다(확인 카드). text에 사용자의 말을 그대로 넣거나, prompt(실행할 조회 문장)·time(HH:MM)·days(0=일~6=토 배열)를 준다. 조회·브리핑만 가능하고 신청·예약·발송은 등록할 수 없다.',
    params: {type: 'object', properties: {text: {type: 'string'}, prompt: {type: 'string'}, time: {type: 'string'}, days: {type: 'array', items: {type: 'number'}}, name: {type: 'string'}}},
    run: async a => {
      const rawText = String(a.text || ''), quiet = a.quiet === true || (!!R.CH_AUTO_QUIET_RE && R.CH_AUTO_QUIET_RE.test(rawText));
      const sc = R.chatParseSchedule(quiet && R.CH_AUTO_QUIET_RE ? rawText.replace(R.CH_AUTO_QUIET_RE, ' ').replace(/\s+/g, ' ') : rawText) || {};
      let prompt = String(a.prompt || sc.prompt || '').trim();
      const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(a.time || '')) ? a.time : sc.time || '';
      const days = Array.isArray(a.days) && a.days.length ? a.days.map(Number) : sc.days || [];
      if (!prompt || !time || !days.length) return {ok: true, text: '언제, 무엇을 알려 드릴지 한 문장으로 말씀해 주세요. 조회와 브리핑을 자동화할 수 있습니다.', cards: [{type: 'chips', title: '이렇게 말해 보세요', items: AUTO_EXAMPLES}]};
      let chk = autoCheckPrompt(prompt);
      // “결재 있을 때만 알려줘”에서 ‘있을 때만’을 빼면 “결재 알려줘”가 되어 못 알아듣는다. ‘현황’을 붙여 한 번 더 본다.
      if (!chk.ok && quiet) { const alt = prompt.replace(/\s*(?:알려|보여)\s*줘$/, ' 현황 알려줘'), c2 = autoCheckPrompt(alt); if (c2.ok) { prompt = alt; chk = c2; } }
      if (!chk.ok) return {ok: false, text: chk.why, cards: [{type: 'chips', title: '자동화할 수 있는 예', items: AUTO_EXAMPLES}]};
      const name = String(a.name || '').trim().slice(0, 24) || (/아침|출근/.test(prompt) && chk.tool === 'run_briefing' ? '아침 브리핑' : /퇴근|마무리/.test(prompt) ? '퇴근 전 점검' : /주간|이번\s*주/.test(prompt) && chk.tool === 'run_briefing' ? '주간 미리 보기' : AUTO_NAMES[chk.tool] || chatCut(prompt, 20));
      const label = R.chatScheduleLabel(days, time), owner = currentKey;
      return {ok: true, text: `${label}에 “${prompt}” 자동 실행을 준비했습니다.`, cards: [{type: 'confirm', variant: 'mail', risk: 'low', title: name, meta: `${label} · “${prompt}”${quiet ? ' · 알릴 내용이 있을 때만' : ''}`, badge: chk.label, badgeTone: 'todo', warn: '조회 전용 · 그룹웨어 탭 열림 시 실행 · 공휴일·내 휴가일은 건너뜀', confirmLabel: '자동화 등록', cancelLabel: '닫기', onConfirm: async () => { if (!autoOwner(owner)) return {ok: false, text: '계정이 변경되어 등록하지 않았습니다.'}; const r = await autoAdd({name, prompt, time, days, quiet}, owner); autoCardRefresh(); return {ok: r.ok, text: r.text}; }}]};
    },
  });
  chatRegisterTool({
    name: 'list_automations', label: '자동화 목록 확인', kind: 'read',
    description: '등록된 자동화(이름, 실행 시각, 켜짐 여부, 다음 실행)를 보여준다.',
    params: {type: 'object', properties: {}},
    run: async () => {
      const list = autoList(), now = Date.now();
      if (!list.length) return {ok: true, text: '등록된 자동화가 없습니다. 예시를 누르면 등록 확인 카드를 만들어 드립니다.', data: {count: 0}, cards: [{type: 'chips', title: '자동화 예', items: AUTO_EXAMPLES}]};
      return {ok: true, text: `등록된 자동화는 ${list.length}개이고, 켜져 있는 것은 ${list.filter(r => r.on !== false).length}개입니다. 그룹웨어 탭이 열려 있는 동안 실행합니다.`, data: {count: list.length, on: list.filter(r => r.on !== false).length},
        cards: [{type: 'list', title: '자동화', items: list.map((r, i) => { const nx = R.chatAutoNext(r, now); return {title: `${i + 1}. ${r.name}`, sub: `${R.chatScheduleLabel(r.days, r.time)} · “${r.prompt}”${r.quiet ? ' · 알릴 내용 있을 때만' : ''}${r.skipOff === false ? ' · 쉬는 날도 실행' : ''}${r.on !== false && nx ? ' · 다음 ' + nx.label : ''} · ${ranAt(r)}`, badge: r.on === false ? '꺼짐' : '켜짐', tone: r.on === false ? 'info' : 'ok'}; })}, {type: 'nav', label: '설정에서 자동화 관리', view: 'settings', v: 'set-auto'}]};
    },
  });
  chatRegisterTool({
    name: 'manage_automation', label: '자동화 변경 준비', kind: 'act',
    description: '등록된 자동화를 끄거나(off) 켜거나(on) 삭제(delete)하거나 실행 시각을 바꿀(time, HH:MM) 준비를 한다(확인 카드). query는 자동화 이름의 일부, index는 목록 순서.',
    params: {type: 'object', properties: {action: {type: 'string', enum: ['on', 'off', 'delete', 'time']}, query: {type: 'string'}, index: {type: 'number'}, time: {type: 'string'}}, required: ['action']},
    run: async a => {
      const list = autoList(), action = ['on', 'off', 'delete', 'time'].includes(a.action) ? a.action : 'off', newTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(a.time || '')) ? a.time : '';
      if (action === 'time' && !newTime) return {ok: false, text: '바꿀 시각을 알려 주세요. 예: “아침 브리핑 자동화 9시 반으로 바꿔줘”.'};
      if (!list.length) return {ok: false, text: '등록된 자동화가 없습니다.'};
      const q = String(a.query || '').replace(/\s+/g, '');
      const hit = a.index ? [list[Number(a.index) - 1]].filter(Boolean) : q ? list.filter(r => (r.name + r.prompt).replace(/\s+/g, '').includes(q)) : list.length === 1 ? list : [];
      if (hit.length !== 1) return {ok: false, text: hit.length ? `일치하는 자동화가 ${hit.length}개입니다. 이름을 더 구체적으로 알려 주세요.` : '어느 자동화인지 이름을 알려 주세요.', cards: [{type: 'list', title: '자동화', items: list.map((r, i) => ({title: `${i + 1}. ${r.name}`, sub: R.chatScheduleLabel(r.days, r.time), badge: r.on === false ? '꺼짐' : '켜짐', tone: 'info'}))}]};
      const r = hit[0], owner = currentKey, what = {on: '켜기', off: '끄기', delete: '삭제', time: `시각 변경(${r0time(hit[0])} → ${newTime})`}[action];
      return {ok: true, text: `자동화 “${r.name}” ${what}를 준비했습니다.`, cards: [{type: 'confirm', variant: 'mail', risk: 'low', title: r.name, meta: `${R.chatScheduleLabel(r.days, r.time)} · “${r.prompt}”`, badge: action === 'time' ? '시각 변경' : what, badgeTone: action === 'delete' ? 'urgent' : 'info', warn: action === 'delete' ? '삭제 후 복구되지 않음' : `자동 실행 상태 변경 (${what})`, confirmLabel: action === 'time' ? '시각 변경' : what, cancelLabel: '닫기', onConfirm: async () => {
        const result = await autoChange(owner, () => {
        const cur = autoList(), t = cur.find(x => x.id === r.id);
        if (!t || autoSignature(t) !== autoSignature(r)) return {ok: false, text: '자동화가 변경되었거나 삭제되었습니다. 다시 확인해 주세요.'};
        let saved;
        if (action === 'delete') saved = autoSave(cur.filter(x => x.id !== r.id));
        else if (action === 'time') { if (t.time !== newTime) { t.time = newTime; if (t.on !== false && R.chatAutoDue(t, Date.now())) t.last = R.kstNow(new Date()).date; } saved = autoSave(cur); }
        else { t.on = action === 'on'; if (t.on && R.chatAutoDue(t, Date.now())) t.last = R.kstNow(new Date()).date; saved = autoSave(cur); }
        if (saved === false) return {ok: false, text: '저장하지 못했습니다. 다시 시도해 주세요.'};
        return {ok: true, text: `자동화 “${r.name}”${typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(r.name), '을를').slice(-1) : '을(를)'} ${action === 'delete' ? '삭제했습니다' : action === 'time' ? `${newTime} 시각으로 바꿨습니다` : action === 'on' ? '켰습니다' : '껐습니다'}.`};
        });
        autoCardRefresh(); return result;
      }}]};
    },
  });
