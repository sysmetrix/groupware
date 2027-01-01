// GW 비서 · 왼쪽 메뉴 즐겨찾기를 다른 PC와 맞추기 (v1.269, 2026-12-28 사용자 요청)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
// 그룹웨어 개인 ToDo 하나(R.FAV_SYNC_TITLE, 완료 상태)에 목록을 둔다. 확인 기록(todo/hide-snooze-undo.js)과 같은 방식이다.
// 합치기는 '지난번에 맞춘 목록'(favBase)과 견준다(R.favSyncMerge): 따로 추가한 것은 둘 다 남고, 한쪽에서 삭제한 것은 되살아나지 않는다.
// favSent = 쓰기 시작한 목록. 결과를 확인하기 전에 방금 추가한 것을 삭제해도, 기록에 있는 그것이 '다른 PC가 추가한 것'으로 보여 되살아나지 않게 한다.
// favBase = {t: 그 목록을 읽기 시작한 때(또는 쓰기를 마친 때), list}. 늘 설정(favLinks)을 저장한 뒤에 쓴다(거꾸로면 다른 탭이 '삭제했다'고 잘못 본다).
  function favSync() { const g = favSync; if (!g.s || g.s.owner !== currentKey) g.s = {owner: currentKey, timer: 0, busy: false, again: false, err: '', at: 0, halt: ''}; return g.s; }
  function favSyncOn() { return !!S.settings && S.settings.favSync !== false && !window.BWYFGW_DEMO && currentKey !== 'default' && getUserKey() === currentKey && typeof todoGwOk === 'function' && todoGwOk(); }
  function favSyncSchedule(ms = 1500) { const s = favSync(); if (s.timer || !favSyncOn()) return; s.timer = setTimeout(() => { s.timer = 0; return favSyncRun(); }, ms); favSyncPaint(); }
  // 읽은 할 일 목록에서 기록을 찾아 이 PC 목록과 합친다. t0: 그 목록을 읽기 시작한 때. 돌려주는 값: 합친 목록과 그룹웨어에 쓸 것이 있는지. 판단할 수 없으면 null.
  // wrote: 방금 이 탭이 썼으면 참. 쓰자마자 내용이 망가져 있으면 받아들이지 않고 멈춘다.
  function favSyncTake(rows, complete, t0, wrote = false) {
    const s = favSync(), num = t => Number(String(t.id).replace(/\D/g, '')), live = rows.filter(t => R.favSyncIsRecord(t) && !R.favSyncRetired(t)).sort((a, b) => num(a) - num(b));
    if (!live.length && !complete) { s.err = 'ToDo 목록을 다 읽지 못했습니다'; return null; }
    syncLocal(); // 다른 탭이 방금 저장한 것까지 본다
    const saved = store.get('settings', null), seen = saved && Array.isArray(saved.favLinks) ? store.get('favBase', null) : null; // 설정이 지워진 PC는 '모두 삭제함'이 아니라 처음 맞추는 PC다
    if (seen && seen.t > t0 && seen.t < Date.now() + 60e3) return {stale: true}; // 이미 더 새로 읽은 목록과 맞췄다(늦게 도착한 옛 답)
    const had = R.favClean(S.settings.favLinks), remote = R.favSyncRead(live), fill = !!(remote && remote.old && had.some(f => f.open)); if (fill) remote.list = R.favSyncOpens(remote.list, had); // 예전 버전이 고쳐 쓴 기록이면 여는 방식을 지키고 다시 적는다
    const known = !!(remote && remote.ok); // had: 저장된 목록만 견준다(보이기만 하는 기본 즐겨찾기는 이 사람이 넣은 것이 아니다)
    const own = known ? 2 : S.settings.favOwn;
    if (wrote && remote && !remote.ok) { s.halt = '1'; s.err = '그룹웨어에 저장한 내용이 이 PC와 달라 멈췄습니다'; return null; }
    const sent = seen || (saved && Array.isArray(saved.favLinks)) ? store.get('favSent', null) : null;
    const m = R.favSyncMerge(known && (seen || sent) ? R.favSyncKnown(seen ? seen.list : [], sent ? sent.list : null, remote.list) : known && S.settings.favOwn === 1 ? R.FAV_DEFAULTS : null, had, remote ? remote.list : []); // 기본 목록에서 바꾼 것을 처음 맞출 때는 기본 목록이 기준이다(어느 PC에서 지운 기본 항목이든 되살아나지 않게)
    if (sent && t0 > sent.t + 30e3) store.del('favSent'); // 쓰기 제한 시간(20초)이 지난 뒤 읽었으면 결과가 이미 보인다
    if (m.over) { s.err = `두 PC의 즐겨찾기를 합치면 ${m.over}개로 ${R.FAV_MAX}개를 넘습니다. 일부를 삭제하면 다시 맞춥니다`; return null; }
    if (!R.favSame(m.list, had) || own !== S.settings.favOwn) {
      S.settings.favLinks = m.list; if (own) S.settings.favOwn = own;
      if (!saveLocal()) { s.err = '이 브라우저에 저장하지 못했습니다'; return null; }
      renderNav(); if (typeof favRowsKeep === 'function') favRowsKeep();
    }
    if (remote) store.set('favBase', {t: t0, list: remote.list}); else store.del('favBase');
    return {live, list: m.list, push: remote ? fill || !remote.ok || live.length > 1 || !live[0].done || !R.favSame(m.list, remote.list) : m.list.length > 0 || !!own};
  }
  // 할 일 목록을 읽을 때마다 부른다(todo/todo.js todoLoad).
  function favSyncIngest(rows, complete, t0) {
    const s = favSync();
    if (s.busy || s.halt || !favSyncOn()) return;
    const r = favSyncTake(rows, complete, t0);
    if (r && !r.stale) { if (r.push) favSyncSchedule(); else { s.err = ''; s.at = Date.now(); } }
    favSyncPaint();
  }
  // 읽기 → 합치기 → 쓸 것이 있으면 쓰기 → 다시 읽어 그대로 저장됐는지 확인. 그 사이 다른 PC가 고쳤으면(CONFLICT) 처음부터 다시 한다.
  async function favSyncRun() {
    const s = favSync(), owner = currentKey;
    if (s.busy) { s.again = true; return; }
    if (!favSyncOn()) return;
    if (s.halt) return; // [다시 시도]를 누르거나 화면을 새로 열 때까지 되풀이해 쓰지 않는다
    s.busy = true; favSyncPaint();
    let wrote = false;
    try {
      for (let i = 0; i < 4; i++) {
        const t0 = Date.now(), fr = await GW.todoList();
        if (owner !== currentKey || !favSyncOn()) return; // 읽는 사이 계정이 바뀌었거나 맞춤을 껐다
        const r = favSyncTake(fr.todos.filter(x => Number(x.todoLevel) <= 1).map(x => { const t = R.tdFromGw(x); if (!t.mine || t.project) { t.meta = {}; t.readonly = true; } return t; }), fr.complete !== false, t0, wrote);
        if (!r) return;
        if (r.stale) continue;
        if (!r.push) { s.err = ''; s.at = Date.now(); return; }
        const c = R.favSyncCompose(r.list), keep = r.live[0];
        if (!c.ok) { s.err = '주소와 이름이 길어 그룹웨어 저장 한도(1,500자)를 넘었습니다. 일부를 삭제하면 다시 맞춥니다'; return; }
        store.set('favSent', {t: Date.now(), list: r.list});
        try {
          if (!keep) {
            const made = await GW.todoCreate({title: R.FAV_SYNC_TITLE, contents: c.text, dday: false});
            await GW.todoSetDone(made.id, true).catch(e => logError('fav.sync', e.message)); // 완료로 두어 진행 목록·D-day에 보이지 않게(실패하면 다음 바퀴에 다시)
          } else {
            if (c.text !== String(keep.contents || '').replace(/\r\n/g, '\n')) await GW.todoUpdate(keep.id, {contents: c.text}, {base: keep.contents});
            if (!keep.done) await GW.todoSetDone(keep.id, true);
            // 두 PC가 동시에 만든 기록은 하나만 쓴다. 자동으로는 지울 수 없어(사람이 누른 때만 삭제) 나머지는 쓰지 않는 기록으로 바꾼다.
            for (const x of r.live.slice(1)) await GW.todoUpdate(x.id, {contents: R.favSyncRetire()}, {base: x.contents});
          }
        } catch (e) { if (e && e.code === 'CONFLICT') { wrote = false; continue; } throw e; }
        if (owner !== currentKey) return;
        // 쓰는 사이 이 PC의 자료를 지웠으면(favSent도 없음) 기준을 만들지 않는다. 만들면 빈 목록이 '모두 삭제함'으로 보여 다른 PC까지 지운다.
        if (store.get('favSent', null)) { store.set('favBase', {t: Date.now(), list: r.list}); store.del('favSent'); }
        wrote = true;
      }
      throw new Error('다른 PC가 계속 바꾸고 있어 잠시 뒤 다시 맞춥니다');
    } catch (e) { if (owner === currentKey) { s.err = String((e && e.message) || e); logError('fav.sync', s.err); } }
    finally { s.busy = false; if (s.again) { s.again = false; favSyncSchedule(); } favSyncPaint(); }
  }
  // ---- 관리 창 아래의 상태 줄 ----
  function favSyncHtml() {
    const s = favSync(), on = S.settings.favSync !== false, at = s.at ? new Date(s.at) : null;
    const text = window.BWYFGW_DEMO ? '둘러보기에서는 다른 PC와 맞추지 않습니다.'
      : !on ? '이 브라우저에만 저장합니다. 다른 PC로는 설정의 내보내기·가져오기로 옮깁니다.'
        : s.busy || s.timer ? '다른 PC와 맞추는 중입니다.'
          : s.err ? `다른 PC와 맞추지 못했습니다. ${s.err}. 이 브라우저에는 저장되어 있습니다.`
            : at ? `맞춤 완료 · ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')} 확인. 다른 PC에서는 GW 비서를 열 때 반영됩니다.` : '아직 맞추지 않았습니다.';
    return `<label class="fav-sw"><input type="checkbox" data-act="favSyncSet" ${on ? 'checked' : ''} ${window.BWYFGW_DEMO ? 'disabled' : ''}>다른 PC와 맞춤</label><span class="fav-sync-t${s.err && on && !s.busy && !s.timer ? ' err' : ''}" role="status">${esc(text)}</span>${s.err && on && !s.busy && !s.timer && !window.BWYFGW_DEMO ? '<button type="button" class="btn sm" data-act="favSyncNow">다시 시도</button>' : ''}`;
  }
  function favSyncPaint() {
    const box = $('#favSync'); if (!box) return;
    const act = box.contains(root.activeElement) && root.activeElement.dataset.act;
    if (htmlSet(box, favSyncHtml()) && act) (box.querySelector(`[data-act="${act}"]`) || box.querySelector('input'))?.focus();
  }
  // 다시 켤 때는 처음 맞추는 PC처럼 양쪽을 모두 남긴다(꺼 둔 동안 이 브라우저에서만 삭제한 것이 다른 PC에서 사라지지 않게).
  HOME_ACTS.favSyncSet = el => { S.settings.favSync = !!el.checked; saveLocal(); favSync().err = ''; if (el.checked) { store.del('favBase'); store.del('favSent'); favSyncSchedule(0); } favSyncPaint(); };
  HOME_ACTS.favSyncNow = () => { favSync().halt = ''; favSyncSchedule(0); };