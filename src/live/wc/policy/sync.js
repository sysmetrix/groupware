// GW 비서 · 정책 동향 설정을 다른 PC와 맞추기 (v1.95, 2026-12-08 사용자 요청 '다른 컴퓨터에서도 정책 동향이 자동으로 동기화되게 해')
// 공공데이터·열린국회 인증키, 직접 입력 주제, 자치법규 지역을 그룹웨어 개인 ToDo 하나('[GW 비서] 정책 동향 설정', 완료 상태)에 둔다.
// 확인 기록(todo/hide-snooze-undo.js 의 doneFlush)과 같은 방식이다: 할 일 목록을 읽을 때마다(todoLoad) 기록을 반영하고,
// 이 PC에서 바꾸면 새로 읽은 기록 위에 한 번에 쓴다. 두 PC가 다르게 고쳤으면 나중에 고친 쪽(at)이 이긴다. 받은 자료(캐시)는 맞추지 않는다(각 PC가 새로 받음).
// 판단은 R.policySyncRead·policySyncPick·policySyncCompose(policy-model.mjs)에 있고 여기서는 읽기·쓰기만 한다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 이 PC 값. v1.91~1.94 에서 넣은 키(at 없음)는 '오래된 값'(at=1)으로 보아, 기록이 없으면 올리고 기록이 있으면 기록을 따른다.
  function polLocal() {
    const k = store.get('policyKeys', {}) || {}, n = R.policySyncNorm(k);
    if (!n.at && (n.dataGo || n.assembly || n.youth || n.custom.length || n.region)) n.at = 1;
    return n;
  }
  const polSyncState = () => { const p = policyState(); if (!p.sync) p.sync = {at: 0, busy: false, again: false, timer: 0, err: '', last: 0}; return p.sync; };
  // 화면 상태(S.policy)에 지역·직접 입력 주제를 맞춘다.
  function polApplyView(n) {
    const p = policyState();
    p.region = n.region || 'bucheon';
    p.custom = n.custom.length ? R.policyCustomTopic(n.custom.join(',')) : null;
    if (p.topic === 'custom' && !p.custom) p.topic = 'youth';
  }
  // 이 PC에서 바꿀 때: 저장하고, 바꾼 칸만 '올릴 변경'(policySyncDirty)에 모아 기록에 올릴 차례를 잡는다.
  // 올릴 때는 새로 읽은 기록 위에 바꾼 칸만 얹으므로, 키가 없는 PC가 지역만 바꿔도 다른 PC의 키가 지워지지 않는다.
  const polDirty = () => store.get('policySyncDirty', {}) || {};
  function policyLocalChange(patch) {
    const at = Date.now();
    if (!store.set('policyKeys', R.policySyncNorm({...polLocal(), ...patch, at}))) return false;
    store.set('policySyncDirty', {...polDirty(), ...patch, at});
    polSyncSchedule();
    return true;
  }
  const polSyncSchedule = () => { const s = polSyncState(); if (s.timer) return; s.timer = setTimeout(() => { s.timer = 0; polSyncPush(); }, 800); };
  const polNorm = x => { const t = R.tdFromGw(x); if (!t.mine || t.project) { t.meta = {}; t.readonly = true; } return t; };
  const polRecs = list => list.filter(R.policySyncIsRecord).sort((a, b) => Number(String(a.id).replace(/\D/g, '')) - Number(String(b.id).replace(/\D/g, '')));
  // 기록 값을 이 PC에 들인다. 키가 바뀌었으면 자료를 다시 받는다.
  function polTake(remote) {
    const before = polLocal();
    store.set('policyKeys', remote);
    polApplyView(remote);
    const p = policyState();
    if (before.dataGo !== remote.dataGo || before.assembly !== remote.assembly || before.youth !== remote.youth) { p.tried = new Set(); if (S.view === 'policy') policyLoad(true); }
    else if (S.view === 'policy') renderMain();
  }
  // 할 일 목록을 읽을 때마다 부른다(todo/todo.js todoLoad). 목록을 다 읽지 못했으면 기록이 없다고 단정하지 않는다.
  function policySyncIngest(all, complete = true) {
    const recs = polRecs(all), s = polSyncState();
    if (!recs.length && !complete) return;
    const remote = R.policySyncRead(recs), dirty = polDirty();
    s.last = Date.now();
    if (R.policySyncDirty(dirty)) { polTake(R.policySyncOverlay(remote || polLocal(), dirty)); polSyncSchedule(); return; } // 다른 PC 값 위에 이 PC가 바꾼 칸만
    const pick = R.policySyncPick(polLocal(), remote);
    if (pick.from === 'remote') polTake(pick.use);
    if (pick.push || recs.length > 1 || recs.some(x => !x.done)) polSyncSchedule();
  }
  // 정책 동향을 열었는데 최근 10분 안에 기록을 읽지 않았으면 한 번 읽는다(할 일 목록을 아직 안 읽은 PC).
  async function policySyncPull() {
    const s = polSyncState();
    if (s.busy || Date.now() - s.last < 10 * 60e3 || window.BWYFGW_DEMO || !(typeof todoGwOk === 'function' && todoGwOk())) return;
    s.last = Date.now();
    const owner = currentKey;
    try { const fr = await GW.todoList(); if (owner !== currentKey) return; policySyncIngest(fr.todos.filter(x => Number(x.todoLevel) <= 1).map(polNorm), fr.complete !== false); s.err = ''; }
    catch (e) { s.err = String((e && e.message) || e); logError('policy.sync', s.err); }
  }
  // 올리기: 새로 읽은 기록과 견주어 이 PC 값이 더 새로울 때만 쓴다. 그 사이 다른 PC가 고쳤으면(CONFLICT) 다시 읽어 두 번까지 다시 한다.
  async function polSyncPush() {
    const s = polSyncState();
    if (s.busy) { s.again = true; return; }
    if (window.BWYFGW_DEMO || !(typeof todoGwOk === 'function' && todoGwOk())) return;
    s.busy = true;
    const owner = currentKey;
    try {
      for (let i = 0; ; i++) {
        const fr = await GW.todoList();
        if (owner !== currentKey) return;
        const recs = polRecs(fr.todos.filter(x => Number(x.todoLevel) <= 1).map(polNorm));
        if (!recs.length && fr.complete === false) throw new Error('ToDo 목록을 다 읽지 못해 정책 동향 설정 기록을 찾지 못했습니다');
        const remote = R.policySyncRead(recs), dirty = polDirty(), hasDirty = R.policySyncDirty(dirty);
        const pick = hasDirty ? {use: R.policySyncOverlay(remote || polLocal(), dirty), from: 'local', push: true} : R.policySyncPick(polLocal(), remote);
        if (pick.from === 'remote') polTake(pick.use);
        const write = pick.from === 'local' && pick.push;
        if (write || recs.length > 1 || recs.some(x => !x.done)) {
          // v1.91~1.94 키(at=1)를 처음 올릴 때는 지금 시각을 붙인다(안 그러면 기록이 초 단위로 0이 되어 이 PC가 계속 '더 새롭다'고 보고 다시 읽는다)
          const target = write ? (hasDirty || pick.use.at > 1000 ? pick.use : {...pick.use, at: Date.now()}) : remote;
          const c = R.policySyncCompose(target);
          if (!c.ok) throw new Error('정책 동향 설정이 너무 길어 저장하지 못했습니다');
          try {
            if (!recs.length) {
              const r = await GW.todoCreate({title: R.POLICY_SYNC_TITLE, contents: c.text, dday: false});
              try { await GW.todoSetDone(r.id, true); } catch (e) { logError('policy.sync', e.message); } // 완료로 두어 진행 목록·D-day에 보이지 않게
            } else {
              const keep = recs.reduce((a, b) => (R.policySyncRead([b]) || {at: 0}).at > (R.policySyncRead([a]) || {at: 0}).at ? b : a);
              if (write && c.text !== String(keep.contents || '').replace(/\r\n/g, '\n')) await GW.todoUpdate(keep.id, {contents: c.text}, {base: keep.contents});
              if (!keep.done) await GW.todoSetDone(keep.id, true).catch(e => logError('policy.sync', e.message)); // 지난번에 완료 표시를 못 했으면 다시
              for (const x of recs.filter(x => x !== keep)) await GW.todoDelete(x.id).catch(e => logError('policy.sync', e.message)); // 두 PC가 동시에 만든 기록은 하나로
            }
          } catch (e) { if (e && e.code === 'CONFLICT' && i < 2) continue; throw e; }
          if (owner !== currentKey) return; // 쓰는 사이 계정이 바뀌었으면 앞 계정의 키를 새 계정에 저장하지 않는다
          if (write) { store.set('policyKeys', target); const d2 = polDirty(); if (Number(d2.at) === Number(dirty.at)) store.del('policySyncDirty'); } // 올린 뒤 더 바꾼 것이 없을 때만 비운다
        }
        s.at = Date.now(); s.last = s.at; s.err = '';
        if (S.view === 'policy') renderMain();
        if (typeof polConnRender === 'function' && !polConn().edit) polConnRender(); // 연결 창의 맞춤 상태 줄
        return;
      }
    } catch (e) { s.err = String((e && e.message) || e); logError('policy.sync', s.err); if (S.view === 'policy') renderMain(); if (typeof polConnRender === 'function' && !polConn().edit) polConnRender(); }
    finally { s.busy = false; if (s.again) { s.again = false; polSyncSchedule(); } }
  }
  // 연결 설정 아래 한 줄: 맞춘 때 또는 실패 이유.
  function policySyncLine() {
    const s = polSyncState();
    if (window.BWYFGW_DEMO) return '둘러보기에서는 다른 PC와 맞추지 않습니다.';
    if (s.err) return `다른 PC와 맞추지 못했습니다: ${s.err}`;
    if (s.busy) return '다른 PC와 맞추는 중입니다…';
    const t = s.at || s.last;
    return t ? `다른 PC와 맞춤 · ${new Date(t).getHours()}:${String(new Date(t).getMinutes()).padStart(2, '0')} 확인` : '다른 PC와 아직 맞추지 않았습니다(할 일 목록을 읽을 때 맞춥니다).';
  }
