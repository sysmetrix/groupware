// GW 비서 · hide / snooze / undo / to-do
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- hide / snooze / undo / to-do ----------
  function pushUndo(label) { S.undo.push({label, whm: {...((S.settings && S.settings.whMarks) || {})}, hidden: {...S.hidden}, snooze: {...S.snooze}, plan: {...S.plan}, todos: JSON.parse(JSON.stringify(S.todos)), sets: label === '설정 기본값' ? JSON.parse(JSON.stringify(Object.fromEntries(['roles', 'urgentWords', 'refreshMin', 'mailCount', 'notify', 'fontSize', 'theme', 'singleKeyShortcuts', 'autoUpdate', 'startView', 'density', 'homeHide', 'workStart', 'workEnd', 'attBinders'].map(k => [k, S.settings[k]])))) : undefined, rel: label === '관련성 규칙' ? JSON.parse(JSON.stringify((S.settings && S.settings.rel) || null)) : undefined}); if (S.undo.length > 20) S.undo.shift(); }
  function undo() {
    const u = S.undo.pop();
    if (!u) { toast('되돌릴 작업이 없습니다.'); return; }
    S.hidden = u.hidden; S.snooze = u.snooze; S.plan = u.plan; if (u.whm && S.settings) { S.settings.whMarks = u.whm; if (S.raw && typeof reanalyze === 'function') reanalyze(); } if (!S.todosGw) S.todos = u.todos; if (u.sets) { for (const k of Object.keys(u.sets)) { if (u.sets[k] === undefined) delete S.settings[k]; else S.settings[k] = u.sets[k]; } applyLook(); schedule(); if (S.raw) reanalyze(); }
    if (u.rel !== undefined) { S.settings.rel = u.rel || undefined; if (S.raw) reanalyze(); } saveLocal(); render(); toast(`되돌렸습니다: ${u.label}`);
  }
  function hide(keys) { pushUndo(`${keys.length}건 숨기기`); for (const k of keys) S.hidden[k] = Date.now(); S.multi.clear(); saveLocal(); afterMark(); toastUndo(`${keys.length}건을 이 화면에서 숨겼습니다. 그룹웨어에서 처리해야 완전히 사라집니다.`); }
  function snooze(keys) { pushUndo(`${keys.length}건 미루기`); const t = tomorrow8(); for (const k of keys) S.snooze[k] = t; S.multi.clear(); saveLocal(); afterMark(); toastUndo(`${keys.length}건을 내일 오전 8시까지 미뤘습니다.`); }
  // 끝냄 표시(GW 비서 목록에서만). 그룹웨어 처리 여부와 별개라는 점을 문구로 분명히 한다.
  function markDoneKeys(keys) {
    if (!keys.length) return;
    pushUndo('끝냄 ' + keys.length + '건'); for (const k of keys) S.hidden[k] = Date.now();
    // v1.65: 지문 확인 항목(att:YYYYMMDD)의 완료 처리는 ‘근무함(현지출퇴근)’이다. 주차별 근무시간과 같은 표시를 써서 다시 나타나지 않는다.
    const attDays = keys.map(k => (/^att:(\d{8})$/.exec(k) || [])[1]).filter(Boolean);
    if (attDays.length) { const m = Object.assign({}, S.settings.whMarks || {}); for (const d of attDays) if (m[d] !== 'none') m[d] = 'onsite'; S.settings.whMarks = m; if (S.raw && typeof reanalyze === 'function') reanalyze(); }
    S.multi.clear(); saveLocal(); afterMark();
    toastUndo(keys.every(k => k.startsWith('att:')) ? '근무함으로 확인했습니다.' : '끝냄으로 표시했습니다(GW 비서 목록에서만). 그룹웨어에 아직 남아 있으면 하루 뒤 다시 보여 드립니다.');
  }
  function afterMark() { if (S.view === 'today') refreshQueue(); else render(); if (S.sel && S.sel.type === 'action' && (isHidden(S.sel.key) || isSnoozed(S.sel.key)) && !S.focus) { const q = queue(); if (q[0]) selectAction(q[0].key); else { S.sel = null; renderPane(); } } }
  // v1.17: 할 일은 그룹웨어 개인 ToDo에 저장한다(51번 조각). 연결할 수 없을 때만 예전처럼 이 PC에 둔다. 결과 객체(Promise)를 돌려준다.
  function addTodo(title, due = '', source = '', url = '', key = '') {
    if (!title) { const i = $('#tdTitle'); if (i) { i.focus(); toast('할 일 제목을 입력하세요.'); } return Promise.resolve({ok: false, text: '할 일 제목이 없습니다.'}); }
    if (typeof todoAddFrom === 'function' && typeof todoGwOk === 'function' && todoGwOk()) {
      return todoAddFrom({title, due, source, url, key, link: key ? {t: /^mail/.test(key) ? 'mail' : 'doc', k: key, ti: String(title).slice(0, 80), u: url || undefined} : null}).then(r => {
        if (key && r.ok) S.plan[key] = S.plan[key] || 'today';
        toast(r.ok ? (r.dup ? r.text : `그룹웨어 ToDo에 추가했습니다${due ? ` (기한 ${due.slice(5)})` : ''}.`) : r.text);
        if (r.ok) { saveLocal(); renderNav(); if (S.view === 'board' || S.view === 'calendar') renderMain(); }
        return r;
      });
    }
    if (key) { const ex = S.todos.find(t => t.key === key && t.status !== 'done'); if (ex) { S.plan[key] = S.plan[key] || 'today'; saveLocal(); toast('이미 할 일에 있습니다' + (ex.due ? ` (기한 ${ex.due.slice(5)})` : '') + '.'); return Promise.resolve({ok: true, dup: true}); } }
    pushUndo('할 일 추가');
    const t = {id: uid(), title, due, status: 'todo', source, url, key: key || '', at: Date.now()};
    S.todos.unshift(t);
    if (key) S.plan[key] = S.plan[key] || 'today';
    saveLocal(); renderNav(); if (S.view === 'board' || S.view === 'calendar') renderMain();
    toastUndo(`할 일에 추가했습니다${due ? ` (기한 ${due.slice(5)})` : ''}.`);
    return Promise.resolve({ok: true, local: true});
  }
  function addTodoFromInput() { const title = ($('#tdTitle') || {}).value?.trim(); const due = parseDue(($('#tdDue') || {}).value); if (due === null) { toast(dueError); return; } addTodo(title, due, '직접 추가').then(r => { if (r && r.ok) { const i = $('#tdTitle'); if (i) i.value = ''; const d = $('#tdDue'); if (d) d.value = ''; } }); }
  function selInfo() { const info = S.sel ? paneInfo() : null; return info ? {title: info.title, url: info.url} : {title: '', url: ''}; }

  // ---------- 연속 처리 모드 ----------
  function startFocus(keys) {
    const list = (keys && keys.length ? keys : queue().filter(x => x.scope !== 'ref' && ['doc', 'mail', 'attendance', 'conflict', 'notice'].includes(x.type)).map(x => x.key));
    if (!list.length) { toast('처리할 항목이 없습니다.'); return; }
    if (!leavePane()) return;
    S.focus = {keys: list, i: 0, results: {}, busy: false};
    if (S.view !== 'today' && S.view !== 'approval') S.view = 'today';
    focusOpen();
    // v1.11.1: 안내를 위쪽 알림 대신 아래 진행 막대에 둔다(알림이 처리 창의 닫기·이전 버튼을 가렸음).
  }
  // Items that would record a read are not opened automatically: the pane shows a gate instead.
  function focusOpen() {
    const f = S.focus;
    const k = f.keys[f.i];
    const x = S.a.actions.find(a => a.key === k);
    S.sel = {type: 'action', key: k};
    S.pane.extract = null; S.pane.preview = null; S.pane.dirty = false;
    f.gate = false;
    if (!x) S.pane.url = '';
    else if (x.type === 'mail') S.pane.url = ''; // 답장·전달·메일함 중 고르게 한다
    else if (marksRead(x)) { S.pane.url = ''; f.gate = true; }
    else S.pane.url = x.url;
    // v1.11.0: 좁은 PC 화면에서는 문서를 넓게
    S.pane.expanded = !!(S.pane.url && (!/#\/?popup\?/.test(S.pane.url) || (typeof innerWidth === 'number' && innerWidth < 1600)));
    if (!f.started) f.started = new Date();
    render();
  }
  function focusBar() {
    const f = S.focus;
    if (!f) return '';
    const cnt = r => Object.values(f.results).filter(v => v === r).length;
    const k = f.keys[f.i];
    const x = S.a.actions.find(a => a.key === k);
    const label = x && x.type === 'doc' ? '처리했음 → 확인하고 다음' : x && x.type === 'mail' ? '답장했음 → 보낸메일 확인하고 다음' : '직접 확인했음 → 다음';
    const gate = f.gate ? `<div class="box warn" style="margin:0 10px 6px">이 항목은 열면 그룹웨어에 읽음(열람)으로 기록됩니다. <button class="btn sm primary" data-act="focusOpenGate">열고 처리하기</button> <button class="btn sm" data-act="focusSkip">열지 않고 건너뛰기</button></div>` : '';
    const summary = [cnt('done') ? `처리 확인 ${cnt('done')}` : '', cnt('manual') ? `직접 확인 ${cnt('manual')}` : '', cnt('remain') ? `아직 남음 ${cnt('remain')}` : '', cnt('hadReply') ? `이전 답장만 ${cnt('hadReply')}` : '', cnt('unsent') ? `답장 못 찾음 ${cnt('unsent')}` : '', cnt('unknown') ? `확인 불가 ${cnt('unknown')}` : ''].filter(Boolean).join(' · ');
    return `${gate}<div class="fbar"><span class="prog">연속 처리 ${f.i + 1} / ${f.keys.length}${summary ? ' · ' + summary : ''}${!summary && f.i === 0 ? '<small class="muted" style="display:block;font-weight:500">원래 화면에서 처리한 뒤 초록 버튼을 누르면 처리됐는지 확인합니다</small>' : ''}</span><button class="btn sm" data-act="focusPrev" ${f.i === 0 || f.busy ? 'disabled' : ''}>◀ 이전</button><button class="btn sm" data-act="focusSkip" ${f.busy ? 'disabled' : ''}>건너뛰기</button><button class="btn ok" data-act="focusNext" ${f.busy ? 'disabled' : ''}>${f.busy ? '<span class="spin"></span> 확인 중…' : label}</button><button class="btn sm" data-act="focusStop" ${f.busy ? 'disabled' : ''}>끝내기</button></div>`;
  }
  async function focusNext(verify = true) {
    const f = S.focus;
    if (!f || f.busy) return;
    if (!leavePane()) return;
    const k = f.keys[f.i];
    const x = S.a.actions.find(a => a.key === k);
    f.busy = true; $('#fbar').innerHTML = focusBar();
    try {
      if (verify && x && x.type === 'doc' && ['distWaiting', 'deptWaiting', 'myReceipt', 'pending', 'sendWaiting'].includes(x.ref.kind)) {
        // Absence proves completion only after every page in the original date
        // range is accounted for with stable totals and unique document IDs.
        const id = String(x.ref.docId || '');
        const day = String(x.when || '').slice(0, 10).replace(/[^0-9]/g, '');
        let result = 'unknown', total = null, from = '', to = '';
        const ids = new Set();
        if (id && day.length === 8) {
          for (let page = 1; page <= 20; page++) {
            const r = await GW.approvalPage(x.ref.kind, page, {size: 200});
            if (!Array.isArray(r.docs)) break;
            if (r.docs.some(d => d.docId && String(d.docId) === id)) { result = 'remain'; break; }
            if (!Number.isSafeInteger(r.reliableTotal) || r.reliableTotal < 0 || !r.from || !r.to || day < r.from || day > r.to) break;
            if (total === null) { total = r.reliableTotal; from = r.from; to = r.to; }
            if (r.reliableTotal !== total || r.from !== from || r.to !== to || r.docs.length > 200) break;
            let invalid = false;
            for (const d of r.docs) {
              const key = String(d.docId || '');
              if (!key || ids.has(key)) { invalid = true; break; }
              ids.add(key);
            }
            if (invalid || ids.size > total) break;
            if (ids.size === total) { result = 'done'; break; }
            if (r.docs.length !== 200) break;
          }
        }
        f.results[k] = result;
        toast(result === 'remain' ? '아직 그룹웨어 목록에 남아 있습니다. 처리가 저장되지 않았을 수 있습니다.' : result === 'done' ? '✓ 조회 범위의 전체 목록에서 처리를 확인했습니다.' : '전체 목록을 확인할 수 없어 처리 여부를 확인하지 못했습니다. 목록에 남겨 둡니다.');
      } else if (verify && x && x.type === 'mail') {
        const m = findMail(x.ref.box, x.ref.uid);
        const r = await GW.findReply({subject: m ? m.subject : x.title, since: m ? m.date : ''});
        f.results[k] = 'unknown';
        toast(r && r.candidate ? '제목이 비슷한 보낸 메일은 있지만 답장 관계는 확인할 수 없습니다. 목록에 남겨 둡니다.' : '보낸 메일의 답장 관계를 확인할 수 없습니다. 목록에 남겨 둡니다.');
      } else if (verify && x) { pushUndo('연속 처리 확인'); f.results[k] = 'manual'; S.hidden[k] = Date.now(); saveLocal(); }
    } catch (e) { f.results[k] = 'unknown'; toast('확인하지 못했습니다: ' + e.message); }
    f.busy = false;
    if (!S.focus) return;
    if (f.i >= f.keys.length - 1) { finishFocus(); return; }
    f.i++; focusOpen();
  }
  function focusPrev() { if (S.focus && S.focus.i > 0 && !S.focus.busy && leavePane()) { S.focus.i--; focusOpen(); } }
  function finishFocus() {
    const f = S.focus;
    const cnt = r => f.keys.filter(k => f.results[k] === r).length;
    S.focus = null; S.pane.url = ''; S.sel = null; S.pane.dirty = false;
    if (S.raw) reanalyze();
    render();
    toast(`연속 처리 끝: 그룹웨어에서 처리 확인 ${cnt('done')}건${cnt('manual') ? ` · 직접 확인 ${cnt('manual')}건` : ''}${cnt('remain') ? ` · 아직 남음 ${cnt('remain')}건` : ''}${cnt('hadReply') ? ` · 이전 답장만 ${cnt('hadReply')}건` : ''}${cnt('unsent') ? ` · 답장 못 찾음 ${cnt('unsent')}건` : ''}${cnt('unknown') ? ` · 확인 불가 ${cnt('unknown')}건` : ''}${cnt('skip') ? ` · 건너뜀 ${cnt('skip')}건` : ''}.`);
    refresh({silent: true});
  }
  function stopFocus() { if (!S.focus || S.focus.busy) return; if (!leavePane()) return; finishFocus(); }
  // 숨기기·미루기 표시를 모두 지운다(설정의 '초기화'가 부른다, R2: S.hidden 은 할 일 영역만 바꾼다).
  function resetQueueMarks() { S.hidden = {}; S.snooze = {}; }
