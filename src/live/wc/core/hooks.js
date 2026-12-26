// GW 비서 · 이벤트 훅 (v1.248). 비서 안에서 일어난 일을 한 자리에서 밖으로 알린다.
// 받는 쪽: 명령줄 `gw watch`와 MCP gw_events(BWYFGW_WC.events()로 읽음), 같은 페이지의 window 이벤트 'bwyfgw:event'.
// 설정 ‘다른 AI 도구에서 쓰기’가 꺼져 있으면(기본) 기록하지도 알리지도 않고, 남은 기록은 지운다. 이벤트 종류와 담는 칸은 tool-share.mjs의 HOOK_EVENTS가 정한다.
// 기록은 계정별 저장소에 최근 100건만 둔다. 탭이 여러 개여도 어느 탭에서 난 일이든 한 곳에서 읽힌다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const hookOn = () => typeof shareGate === 'function' && !shareGate();
  const hookForget = () => { for (const k of ['hookLog', 'hookSeen', 'hookFlow']) if (store.get(k, null)) store.del(k); };
  function hookEmit(type, data) {
    try {
      const log = store.get('hookLog', null);
      if (!hookOn()) { hookForget(); return false; }
      const last = Array.isArray(log) && log.length ? Number(log[log.length - 1].id) || 0 : 0, ev = R.hookEvent(type, data, Math.max(Date.now(), last + 1));
      if (!ev) return false;
      const kept = store.set('hookLog', R.hookAdd(log, ev)); // 저장 공간이 모자라면 같은 페이지에만 알린다
      window.dispatchEvent(new CustomEvent('bwyfgw:event', {detail: R.hookView(ev, shareLevel(), R.maskPersonal)}));
      return kept;
    } catch (e) { logError('hook.' + type, e.message); return false; } // 훅이 잘못되어도 하던 일은 멈추지 않는다
  }
  // 새로 읽은 자료에서 알릴 것: 영역별 새 항목, 급한 일, 읽지 못한 영역. 비서 목록에서 '새 항목'으로 보는 기준(isNew)을 그대로 쓴다.
  const HOOK_AREA = {메일: 'mail.new', 결재: 'approval.new', 공지: 'notice.new', 근태: 'attendance.new'};
  let hookBad = '';
  const hookItems = list => ({count: list.length, items: list.map(x => ({title: x.title, sub: x.kind}))});
  function hookFailed(status, areas = [], key = status) { if (key !== hookBad) { hookBad = key; hookEmit('data.failed', {areas, status}); } }
  function hookIngest(raw, a, fresh) {
    const areas = Object.entries((raw && raw.status) || {}).filter(([, s]) => s && s.ok === false).map(([k]) => k), bad = raw.sessionExpired ? 'session' : areas.join();
    if (bad) hookFailed(raw.sessionExpired ? 'session' : 'partial', areas, bad); else hookBad = '';
    if (raw.sessionExpired || !hookOn()) { if (!hookOn()) hookForget(); return; }
    // 목록 하나를 못 읽었다가 다시 읽거나 탭 여러 개가 함께 읽으면 같은 항목이 또 '새 항목'이 된다. 알린 것은 기억해 두고 한 번만 알린다.
    const told = store.get('hookSeen', null), seen = new Set(Array.isArray(told) ? told : []); fresh = fresh.filter(x => !x.key || !seen.has(x.key)); if (fresh.length) store.set('hookSeen', [...seen, ...fresh.map(x => x.key).filter(Boolean)].slice(-500));
    for (const [area, type] of Object.entries(HOOK_AREA)) { const l = fresh.filter(x => x.area === area); if (l.length) hookEmit(type, hookItems(l)); }
    const hot = fresh.filter(x => x.priority === 'high'); if (hot.length) hookEmit('task.urgent', hookItems(hot));
    if (typeof monHook === 'function') { try { monHook(); } catch (e) { logError('hook.flow', e.message); } }
    hookEmit('data.refreshed', {count: a.actions.length, status: areas.length ? 'partial' : 'ok'});
  }
