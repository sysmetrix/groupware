/*
 * GW 비서 v4.2.2 — one interactive page on top of the logged-in https://gw.bwyf.or.kr tab.
 *
 * Data comes from window.BWYFGW (allow-listed read/search APIs) and window.BWYFGW_REPORT (analysis).
 * The right-hand pane embeds the groupware's own screens (approval document, board article, mail
 * compose, new draft, attendance request). Real processing (결재·접수·배부·발송·답장) happens there,
 * with the groupware's own buttons. This script itself never writes to the groupware.
 * Local state (hidden/snooze/plan/to-do/settings/caches) lives in this browser's localStorage.
 */
(() => {
  'use strict';
  const VERSION = '1.297.0';
  let api = null, bootErr = '';
  // 처음 부를 때 한 번 시작한다. 시작하다 실패하면 이유를 두었다가, 다시 해서 성공하면 자료를 읽은 뒤 오류 기록에 남긴다(core/data.js).
  const run = read => {
    if (!api) {
      try { api = boot(); } catch (e) { bootErr = String((e && e.message) || e); throw e; }
      if (read) api.refresh({silent: true}).catch(() => {});
    }
    return api;
  };
  // 시작 시간 재기(core/usage.js). hid: 재는 동안 탭이 한 번이라도 가려졌는지
  const startWatch = () => { const w = {at: performance.now(), wall: Date.now(), hid: document.hidden}; document.addEventListener('visibilitychange', () => { w.hid = true; }, {once: true}); return w; };
  const START = startWatch();
  try { START.used = !!window.BWYFGW_WC.state().booted; } catch {} // 같은 페이지에서 새 판으로 바뀐 것은 시작이 아니다
  const lazy = {
    version: VERSION,
    open() { run().open(); },
    // Extension: create the launcher button only (the work center opens when the user clicks it).
    mount() { if (!api) { const view = new URLSearchParams(location.search).has('gw-view'); run(!view); if (view) api.open(); } return true; },
    close() { if (api) api.close(); },
    destroy() { if (api) api.destroy(); api = null; },
    refresh() { return run().refresh(); },
    install(src) { if (typeof src !== 'string' || src.length < 1000) return false; try { localStorage.setItem('bwyfgw:wc:src', src); return true; } catch { return false; } },
    state() { return api ? api.state() : {booted: false}; },
    debug() { return api ? api.debug() : null; },
    // 구글 캘린더 대조(스킬 bwyf-gcal-sync): 대조할 날짜·후보를 얻고, 읽어 온 구글 일정을 넣는다.
    gsyncPlan() { return run().gsyncPlan(); },
    gsyncImport(payload) { return run().gsyncImport(payload); },
    // 다른 AI 도구에서 쓰기(chat/share.js): 기능 묶음 목록과 실행. 설정이 꺼져 있으면(기본) 자료를 주지 않는다.
    tools() { return run(true).tools(); },
    tool(name, args, opt) { return run(true).tool(name, args, opt); },
    // 비서 안에서 일어난 일(core/hooks.js): 새 메일·결재, 확인 카드 결과, 임시저장 등. 같은 페이지에서는 window 의 'bwyfgw:event' 로도 받는다.
    events(opt) { return run(true).events(opt); },
  };
  if (window.BWYFGW_WC && typeof window.BWYFGW_WC.destroy === 'function') { try { window.BWYFGW_WC.destroy(); } catch {} }
  window.BWYFGW_WC = Object.freeze(lazy);

  function boot() {
  const GW = window.BWYFGW, R = window.BWYFGW_REPORT;
  if (!GW || !R) throw new Error('BWYFGW 수집기와 분석 모듈이 먼저 로드되어야 합니다.');

  /*@WC_PARTS@*/
  S.bootErr = bootErr; bootErr = '';
  schedule();
  startReady();
  return {open, close, destroy, refresh,
    state: () => ({booted: true, open: S.open, view: S.view, loading: S.loading, error: S.error, actions: S.a ? S.a.actions.length : 0, high: S.a ? S.a.summary.high : 0, focus: S.focus ? {i: S.focus.i, n: S.focus.keys.length} : null, lastRefresh: S.lastRefresh}),
    gsyncPlan: gsyncPlanForAgent, gsyncImport, tools: shareList, tool: shareCall, events: shareEvents,
    debug: () => ({view: S.view, sel: S.sel, paneUrl: S.pane.url, mounted: S.pane.mounted, multi: [...S.multi], todos: S.todos.length, plan: Object.keys(S.plan).length, hidden: Object.keys(S.hidden).length, undo: S.undo.length})};
  }
})();
