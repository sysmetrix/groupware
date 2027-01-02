// GW 비서 · hide / snooze / undo / to-do
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- hide / snooze / undo / to-do ----------
  // sets: 되돌릴 설정 값(바꾸기 전). 설정을 처음 값으로 돌릴 때 바뀐 것만 넘긴다. run: 그 사이 바뀐 것을 지키며 한 가지만 되돌릴 때 부를 함수.
  function pushUndo(label, sets, run) { S.undo.push({label, run, whm: {...((S.settings && S.settings.whMarks) || {})}, hidden: {...S.hidden}, snooze: {...S.snooze}, plan: {...S.plan}, todos: JSON.parse(JSON.stringify(S.todos)), sets: sets ? JSON.parse(JSON.stringify(sets)) : undefined, rel: label === '관련성 규칙' ? JSON.parse(JSON.stringify((S.settings && S.settings.rel) || null)) : undefined}); if (S.undo.length > 20) S.undo.shift(); }
  function undo() {
    const u = S.undo.pop();
    if (!u) { toast('되돌릴 작업이 없습니다.'); return; }
    S.hidden = u.hidden; S.snooze = u.snooze; S.plan = u.plan; if (u.whm && S.settings) { S.settings.whMarks = u.whm; if (S.raw && typeof reanalyze === 'function') reanalyze(); } if (!S.todosGw) S.todos = u.todos; if (u.sets) { for (const k of Object.keys(u.sets)) { if (u.sets[k] === undefined) delete S.settings[k]; else S.settings[k] = u.sets[k]; } applyLook(); schedule(); if (S.raw) reanalyze(); }
    if (u.run) u.run();
    if (u.rel !== undefined) { S.settings.rel = u.rel || undefined; if (S.raw) reanalyze(); } if (u.dmAdd && u.dmAdd.length) doneSyncRemove(u.dmAdd); if (u.dmBack && u.dmBack.length) doneSyncAdd(u.dmBack); saveLocal(); render();
    if (u.after) u.after().then(r => toast(r && r.ok ? `되돌렸습니다: ${u.label}` : (r && r.text) || '되돌리지 못했습니다. 그룹웨어에서 확인하세요.'));
    else toast(`되돌렸습니다: ${u.label}`);
  }
  function hide(keys) { pushUndo(`${keys.length}건 숨기기`); for (const k of keys) S.hidden[k] = Date.now(); S.multi.clear(); saveLocal(); afterMark(); toastUndo(`${keys.length}건을 이 화면에서 숨겼습니다. 그룹웨어에서 처리해야 완전히 사라집니다.`); }
  // v1.74.1: 숨김·미룸·확인함을 풀어 다시 목록에 보인다. 확인함이었으면 확인 기록에서도 빼서 다른 PC에서도 다시 보인다.
  function unhideKeys(keys) {
    if (!keys.length) return;
    pushUndo(`${keys.length}건 다시 표시`);
    const dm = keys.filter(k => doneHas(k));
    for (const k of keys) { delete S.hidden[k]; delete S.snooze[k]; delete doneLocalMap()[k]; }
    doneLocalSave();
    if (dm.length) doneSyncRemove(dm);
    S.undo[S.undo.length - 1].dmBack = dm;
    saveLocal(); afterMark(); toastUndo(`${keys.length}건을 다시 목록에 보입니다${dm.length ? '(다른 PC에도 반영)' : ''}.`);
  }
  function snooze(keys) { pushUndo(`${keys.length}건 보류`); const t = tomorrow8(); for (const k of keys) S.snooze[k] = t; S.multi.clear(); saveLocal(); afterMark(); toastUndo(`${keys.length}건을 익일 오전 8시까지 보류했습니다.`); }
  // 끝냄 표시(GW 비서 목록에서만). 그룹웨어 처리 여부와 별개라는 점을 문구로 분명히 한다.
  // v1.74: 확인 표시는 그룹웨어 개인 ToDo의 확인 기록에 남겨 다른 PC·모바일에서도 사라진다(doneSyncAdd). 하루 뒤 다시 나오지 않는다.
  // 결재·접수 문서는 그룹웨어에서 처리해야 목록에서 빠지므로 예전처럼 이 PC에서만 숨기고 하루 뒤 다시 보여 준다('끝났는지 확인' 문서는 기록한다).
  function markDoneKeys(keys) {
    if (!keys.length) return;
    pushUndo('완료 ' + keys.length + '건');
    const sync = keys.filter(doneSyncable), synced = sync.length ? doneSyncAdd(sync) : false;
    if (synced) S.undo[S.undo.length - 1].dmAdd = sync; // 되돌리기는 이 표시만 뺀다(그 사이 다른 PC가 한 확인은 그대로)
    for (const k of keys) { if (synced && sync.includes(k)) delete S.hidden[k]; else { S.hidden[k] = Date.now(); doneLocalMap()[k] = Date.now(); } }
    doneLocalSave();
    // v1.65: 지문 확인 항목(att:YYYYMMDD)의 완료 처리는 ‘근무함(현지출퇴근)’이다. 주차별 근무시간과 같은 표시를 써서 다시 나타나지 않는다.
    const attDays = keys.map(k => (/^att:(\d{8})$/.exec(k) || [])[1]).filter(Boolean);
    if (attDays.length) { const m = Object.assign({}, S.settings.whMarks || {}); for (const d of attDays) if (m[d] !== 'none') m[d] = 'onsite'; S.settings.whMarks = m; if (S.raw && typeof reanalyze === 'function') reanalyze(); }
    S.multi.clear(); saveLocal(); afterMark();
    toastUndo(keys.every(k => k.startsWith('att:')) ? `근무함으로 완료했습니다${synced ? '(다른 PC에도 반영)' : ''}.` : synced && sync.length === keys.length ? '완료했습니다. 다른 PC·모바일에도 반영됩니다.' : '완료했습니다. 그룹웨어에 남아 있으면 익일 다시 표시됩니다.');
  }
  function afterMark() { if (S.view === 'today') { const m = $('#main'), top = m ? m.scrollTop : 0; renderMain(); if (m) m.scrollTop = top; } else render(); if (S.sel && S.sel.type === 'action' && (isHidden(S.sel.key) || isSnoozed(S.sel.key)) && !S.focus) { const q = queue(); if (q[0]) selectAction(q[0].key); else { S.sel = null; renderPane(); } } }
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
    const candidates = () => S.view === 'today' && typeof todayQueue === 'function' ? (S.filter.showHidden ? [] : todayQueue()) : queue();
    const list = (keys || candidates().filter(x => x.scope !== 'ref' && ['doc', 'mail', 'attendance', 'conflict', 'notice'].includes(x.type)).map(x => x.key));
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
    const summary = [cnt('done') ? `처리 확인 ${cnt('done')}` : '', cnt('manual') ? `직접 확인 ${cnt('manual')}` : '', cnt('remain') ? `미처리 ${cnt('remain')}` : '', cnt('hadReply') ? `이전 답장만 ${cnt('hadReply')}` : '', cnt('unsent') ? `답장 미확인 ${cnt('unsent')}` : '', cnt('unknown') ? `확인 불가 ${cnt('unknown')}` : ''].filter(Boolean).join(' · ');
    return `${gate}<div class="fbar"><span class="prog">연속 처리 ${f.i + 1} / ${f.keys.length}${summary ? ' · ' + summary : ''}${!summary && f.i === 0 ? '<small class="muted" style="display:block;font-weight:500">원래 화면에서 처리한 뒤 초록 버튼을 누르면 처리됐는지 확인합니다</small>' : ''}</span><button class="btn sm" data-act="focusPrev" ${f.i === 0 || f.busy ? 'disabled' : ''}>◀ 이전</button><button class="btn sm" data-act="focusSkip" ${f.busy ? 'disabled' : ''}>건너뛰기</button><button class="btn ok" data-act="focusNext" ${f.busy ? 'disabled' : ''}>${f.busy ? '<span class="spin"></span> 확인 중…' : label}</button><button class="btn sm" data-act="focusStop" ${f.busy ? 'disabled' : ''}>종료</button></div>`;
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
      } else if (verify && x) { pushUndo('연속 처리 확인'); f.results[k] = 'manual'; if (doneSyncable(k) && doneSyncAdd([k])) S.undo[S.undo.length - 1].dmAdd = [k]; else S.hidden[k] = Date.now(); saveLocal(); }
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
    toast(`연속 처리 끝: 그룹웨어에서 처리 확인 ${cnt('done')}건${cnt('manual') ? ` · 직접 확인 ${cnt('manual')}건` : ''}${cnt('remain') ? ` · 미처리 ${cnt('remain')}건` : ''}${cnt('hadReply') ? ` · 이전 답장만 ${cnt('hadReply')}건` : ''}${cnt('unsent') ? ` · 답장 미확인 ${cnt('unsent')}건` : ''}${cnt('unknown') ? ` · 확인 불가 ${cnt('unknown')}건` : ''}${cnt('skip') ? ` · 건너뜀 ${cnt('skip')}건` : ''}.`);
    refresh({silent: true});
  }
  function stopFocus() { if (!S.focus || S.focus.busy) return; if (!leavePane()) return; finishFocus(); }
  // 숨기기·미루기 표시를 모두 지운다(설정의 '초기화'가 부른다, R2: S.hidden 은 할 일 영역만 바꾼다).
  function resetQueueMarks() { S.hidden = {}; S.snooze = {}; if (typeof doneLocalMap === 'function') { doneLocalMap(); doneLocalMap.s.map = {}; doneLocalSave(); } if (typeof doneSyncRemove === 'function') doneSyncRemove(Object.keys(doneState().map)); } // 확인 기록도 비운다(모든 PC)

  // ---------- 확인(완료) 표시를 PC·모바일 사이에 맞추기 (v1.74) ----------
  // 진실의 원천은 그룹웨어 개인 ToDo의 '확인 기록' 하나(R.DM_TITLE, 정보 묶음 dm)다. 이 PC에는 읽은 기록과 아직 못 보낸 변경만 둔다.
  // 상태는 함수 객체에 두어(호이스팅) 다른 조각이 먼저 불러도 초기화 전 오류가 나지 않고, 계정이 바뀌면 그 계정 것으로 다시 읽는다.
  function doneState() {
    const g = doneState;
    if (!g.s || g.s.owner !== currentKey) {
      let c = null; try { c = store.get('doneMarks', null); } catch {}
      const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
      g.s = {owner: currentKey, map: {...obj(c && c.map)}, add: {...obj(c && c.add)}, del: new Set(Array.isArray(c && c.del) ? c.del : []), timer: 0, flushing: false, again: false, err: ''};
    }
    return g.s;
  }
  const doneSave = () => { const d = doneState(); try { store.set('doneMarks', {map: d.map, add: d.add, del: [...d.del]}); } catch {} };
  function doneHas(k) { return !!k && Object.prototype.hasOwnProperty.call(doneState().map, k); }
  // 이 PC에서만 완료로 표시한 것(결재·접수 문서처럼 그룹웨어에서 처리해야 사라지는 업무). 숨김과 구별해 ‘완료’ 목록에 모은다.
  function doneLocalMap() { const g = doneLocalMap; if (!g.s || g.s.owner !== currentKey) { let c = null; try { c = store.get('doneLocal', null); } catch {} g.s = {owner: currentKey, map: c && typeof c === 'object' && !Array.isArray(c) ? {...c} : {}}; } return g.s.map; }
  const doneLocalSave = () => { try { store.set('doneLocal', doneLocalMap()); } catch {} };
  // 기록하는 업무: 메일·공지·근태 확인·연차 등. 결재·접수 문서는 '끝났는지 확인'일 때만.
  function doneSyncable(k) {
    if (!k || k.startsWith('todo:')) return false;
    if (!k.startsWith('doc:')) return true;
    const x = S.a && S.a.actions.find(a => a.key === k);
    return !!(x && stateOf(x) === 'confirm');
  }
  // 확인 단추를 주는 업무(목록 줄·처리 창·더 보기 메뉴가 같은 기준을 쓴다).
  function doneOffered(x) {
    return !!x && x.scope !== 'ref';
  }
  function doneBtnHtml(x, cls = 'btn') {
    if (!doneOffered(x) || doneHas(x.key) || (typeof isCompleted === 'function' && isCompleted(x.key))) return '';
    return `<button type="button" class="${cls} done-btn line" data-act="markDone" data-k="${esc(x.key)}" title="처리했으면 완료로 표시합니다. 완료 항목에서 다시 볼 수 있습니다(그룹웨어 기록은 바뀌지 않습니다).">${ic('check')}완료</button>`;
  }
  // 완료 단추를 누른 느낌: 체크를 다시 그리고 줄을 흐리게 한 뒤 처리한다. 줄이 빠지면 다음 줄이 같은 자리로 올라오므로 연달아 누른 두 번째 클릭은 받지 않는다.
  function donePress(el, e, run) {
    if (e && e.detail > 1) return;
    const list = el.classList && el.classList.contains('done-btn');
    if (!list || matchMedia('(prefers-reduced-motion:reduce)').matches) return run();
    if (el.classList.contains('is-on')) return;
    el.classList.add('is-on');
    const row = el.closest('.row,.td-row'); if (row) row.classList.add('is-leaving');
    return new Promise(res => setTimeout(() => { const stop = row && typeof doneSlide === 'function' && doneSlide(row), out = run(); if (stop) Promise.resolve(out).catch(() => {}).then(() => setTimeout(stop, 100)); res(out); }, 220));
  }
  // 완료한 줄이 목록에서 실제로 빠진 순간, 아래 줄이 그 자리로 미끄러져 올라온다. 저장하지 못해 줄이 남으면 아무것도 움직이지 않는다.
  function doneSlide(row) {
    const main = $('#main'), view = S.view;
    const key = el => { if (/^H/.test(el.tagName)) return el.textContent.replace(/\d+/g, ''); const x = el.dataset.k ? el : el.querySelector('[data-id]') || el.querySelector('[data-k]'); return x ? x.dataset.k || x.dataset.id : ''; };
    const rows = () => [...main.querySelectorAll('.row,.td-row,h2,h3')], top = el => el.getBoundingClientRect().top + main.scrollTop * uiZoom();
    const me = key(row), was = new Map(rows().map(el => [key(el), top(el)]));
    if (!me) return;
    const ob = new MutationObserver(() => {
      const now = rows();
      if (S.view === view && now.some(el => key(el) === me)) return;
      ob.disconnect();
      if (S.view === view) for (const [el, d] of now.map(el => [el, (was.get(key(el)) - top(el)) / uiZoom()])) if (d > 0) el.animate([{transform: `translateY(${d}px)`}, {transform: 'none'}], {duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)'});
    });
    ob.observe(main, {childList: true, subtree: true});
    return () => ob.disconnect(); // 처리가 끝나면 그만 본다(그 뒤에 거르기를 바꿔 줄이 빠져도 움직이지 않게)
  }
  function doneSyncAdd(keys) {
    if (!(typeof todoGwOk === 'function' && todoGwOk())) return false;
    const d = doneState(), now = Date.now();
    for (const k of keys) { d.map[k] = now; d.add[k] = now; d.del.delete(k); }
    doneSave(); doneSchedule();
    return true;
  }
  function doneSyncRemove(keys) {
    const d = doneState();
    if (!keys.length) return;
    for (const k of keys) { delete d.map[k]; delete d.add[k]; d.del.add(k); }
    doneSave(); doneSchedule();
  }
  const doneSchedule = () => { const d = doneState(); if (d.timer) return; d.timer = setTimeout(() => { d.timer = 0; return doneFlush(); }, 600); };
  const doneRecs = list => list.filter(R.dmIsRecord).sort((a, b) => Number(String(a.id).replace(/\D/g, '')) - Number(String(b.id).replace(/\D/g, '')));
  // 그룹웨어 ToDo 목록을 읽을 때마다(todoLoad) 부른다: 다른 PC에서 더하거나 뺀 확인 표시를 반영한다. 목록을 다 읽지 못했으면 지우지는 않는다.
  function doneSyncIngest(all, complete = true) {
    const d = doneState(), recs = doneRecs(all);
    if (!recs.length && !complete) return;
    const next = {...R.dmRead(recs), ...d.add};
    for (const k of d.del) delete next[k];
    const before = d.map, changed = Object.keys(next).length !== Object.keys(before).length || Object.keys(next).some(k => !Object.prototype.hasOwnProperty.call(before, k));
    // 근태 지문 확인(att:YYYYMMDD)을 다른 PC에서 확인했으면 이 PC의 주차별 근무시간도 '근무함'으로 맞춘다(markDoneKeys 와 같은 표시).
    const att = Object.keys(next).filter(k => /^att:\d{8}$/.test(k) && !Object.prototype.hasOwnProperty.call(before, k));
    d.map = next; doneSave();
    if (att.length && S.settings) { const m = Object.assign({}, S.settings.whMarks || {}); let ch = false; for (const k of att) { const day = k.slice(4); if (!m[day]) { m[day] = 'onsite'; ch = true; } } if (ch) { S.settings.whMarks = m; saveLocal(); if (S.raw && typeof reanalyze === 'function') reanalyze(); } }
    if (Object.keys(d.add).length || d.del.size) doneSchedule();
    if (changed && S.a) afterMark();
  }
  // 보내기: 새로 읽은 기록에 이 PC의 변경을 얹어 한 번에 쓴다. 그 사이 다른 PC가 고쳤으면(CONFLICT) 다시 읽어 두 번까지 다시 한다.
  async function doneFlush() {
    const d = doneState();
    if (d.flushing) { d.again = true; return; }
    if (!Object.keys(d.add).length && !d.del.size) return;
    if (!(typeof todoGwOk === 'function' && todoGwOk())) return;
    d.flushing = true;
    const owner = currentKey, add = {...d.add}, del = new Set(d.del);
    try {
      for (let i = 0; ; i++) {
        const fr = await GW.todoList();
        if (owner !== currentKey) return;
        const recs = doneRecs(fr.todos.filter(x => Number(x.todoLevel) <= 1).map(todoNorm));
        if (!recs.length && fr.complete === false) throw new Error('ToDo 목록을 다 읽지 못해 확인 기록을 찾지 못했습니다');
        const next = {...R.dmRead(recs), ...add};
        for (const k of del) delete next[k];
        // 그룹웨어 목록에서 빠진 지 일주일 넘은 업무의 표시는 덜어 낸다(제대로 읽은 영역만).
        if (S.a) { const live = new Set(S.a.actions.map(x => x.key)), ok = new Set((S.a.status || []).filter(s => s.ok).map(s => s.name)); const areaOf = k => k.startsWith('doc:') ? 'approval' : k.startsWith('mail:') ? 'mail' : k.startsWith('notice:') ? 'notice' : k.startsWith('att:') ? 'attendance' : k.startsWith('leave:') ? 'leave' : ''; for (const k of Object.keys(next)) if (!(k in add) && ok.has(areaOf(k)) && !live.has(k) && Date.now() - next[k] > 7 * 86400_000) delete next[k]; }
        const c = R.dmCompose(next);
        try {
          if (!recs.length) {
            const r = await GW.todoCreate({title: R.DM_TITLE, contents: c.text, dday: false});
            try { await GW.todoSetDone(r.id, true); } catch (e) { logError('done.sync', e.message); } // 완료로 두어 그룹웨어 진행 목록·D-day에 보이지 않게
          } else {
            if (c.text !== String(recs[0].contents || '').replace(/\r\n/g, '\n')) await GW.todoUpdate(recs[0].id, {contents: c.text}, {base: recs[0].contents});
            for (const x of recs.slice(1)) await GW.todoDelete(x.id).catch(e => logError('done.sync', e.message)); // 두 PC가 동시에 만든 기록은 하나로 합친다
          }
        } catch (e) { if (e && e.code === 'CONFLICT' && i < 2) continue; throw e; }
        if (owner !== currentKey) return;
        for (const k of Object.keys(add)) if (d.add[k] === add[k]) delete d.add[k];
        for (const k of del) if (!(k in d.add)) d.del.delete(k);
        d.map = {...next, ...d.add}; for (const k of d.del) delete d.map[k];
        d.err = c.dropped ? `확인 기록이 길어 오래된 표시 ${c.dropped}건을 덜어 냈습니다.` : '';
        doneSave();
        return;
      }
    } catch (e) { d.err = String((e && e.message) || e); logError('done.sync', d.err); }
    finally { d.flushing = false; if (d.again) { d.again = false; doneSchedule(); } }
  }
