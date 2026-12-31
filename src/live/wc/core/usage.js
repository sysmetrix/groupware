// GW 비서 · 사용 기록 (어떤 화면·버튼·비서 도구를 며칠에 몇 번 썼는지. 이름과 횟수만, 이 브라우저에만)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
// 계산은 src/live/usage.mjs(R.usage*)에 있다. 여기서는 세는 곳을 잇고 화면을 그린다.
  // AI 도구가 화면을 시험할 때(?gw-test=1 로 연 탭, 자동화 브라우저)는 따로 센다. 사람이 쓴 기록과 섞이면 무엇을 고칠지 잘못 고른다.
  const usageTest = (() => { try { if (/[?&]gw-test=1(&|$)/.test(location.search)) sessionStorage.setItem('bwyfgw:test', '1'); return sessionStorage.getItem('bwyfgw:test') === '1'; } catch { return false; } })();
  const USAGE_KEY = usageTest ? 'usageTest' : 'usage';
  let usageLastView = '';
  const usageOn = () => S.settings.usageLog !== false;
  /** from(ms)에 시작한 조회의 속도를 적어도 되는지. 조회하는 사이 기록을 지웠으면 적지 않는다. */
  function usagePerfOk(from) { return usageOn() && !usageTest && from > ((store.get(USAGE_KEY, null) || {}).since || 0); }
  /** 한 번 썼음을 적는다. 저장에 실패해도 조용히 넘어간다(기록 때문에 본래 일이 막히면 안 된다). */
  function usageNote(kind, key) {
    if (key && (kind === 'tool' || kind === 'toolAi') && typeof monNote === 'function') { try { monNote(kind, key); } catch (e) { logError('monitor', e.message); } } // 업무 흐름 화면의 담당 상태(저장하지 않음)
    try {
      if (!usageOn() || !key || currentKey === 'default') return;
      // store.set 은 공간이 모자라면 대화 기록 같은 다른 자료를 지워 자리를 만든다. 횟수 세기 때문에 그렇게 되면 안 되므로 직접 쓰고, 실패하면 이번 한 번을 버린다.
      LS.set(getPrefix() + USAGE_KEY, JSON.stringify(R.usageBump(store.get(USAGE_KEY, null), kind, String(key))));
    } catch {}
  }
  // ---- 업무의 시작과 결과를 짝짓기 ----
  // 시작하면 끝낼 때 부를 함수를 돌려준다: const end = usageTask('expense'); … end('done' | 'unsure' | 'fail' | 'quit')
  // 결과는 시작 하나에 한 번만 적힌다. 이름과 결과는 usage.mjs 에 정한 것만 받는다. 완료(done)는 결과를 다시 읽어 맞았을 때만 부른다.
  // left: 창이 있는 업무가 넘기는 함수. 아직 하는 중이면 '', 창이 사라졌으면 그때의 결과('quit' 등)를 돌려준다. 바깥 클릭·Esc 처럼 어떤 길로 닫혀도 여기서 알아낸다.
  // 탭을 닫으면 결과를 적지 않는다. 시작만 남아 표의 '결과 없음'으로 보인다(완료로 꾸미지 않는다).
  const usageRunning = new Set();
  const usageOwnerOk = owner => owner !== 'default' && currentKey === owner && getUserKey() === owner;
  function usageTask(id, left) {
    try {
      const run = {id, owner: currentKey, at: Date.now(), left};
      if (!usageOn() || !usageOwnerOk(run.owner)) return () => false;
      const next = R.usageTaskStart(store.get(USAGE_KEY, null), id, run.at);
      if (!next) return () => false;
      LS.set(getPrefix() + USAGE_KEY, JSON.stringify(next)); // store.set 을 쓰지 않는 까닭은 usageNote 와 같다
      run.since = next.since || 0;
      usageRunning.add(run);
      return result => usageFinish(run, result);
    } catch { return () => false; }
  }
  function usageFinish(run, result) {
    try {
      if (!R.USAGE_RESULTS.includes(result) || !usageRunning.delete(run)) return false;
      if (!usageOn() || !usageOwnerOk(run.owner)) return false; // 계정이 바뀌었으면 누구의 기록에도 적지 않는다
      const log = store.get(USAGE_KEY, null);
      if (((log && log.since) || 0) !== run.since) return false; // 그 사이 다른 탭에서라도 기록을 지웠으면 짝이 될 시작이 없다
      const next = R.usageTaskResult(log, run.id, result, run.at);
      if (!next) return false;
      LS.set(getPrefix() + USAGE_KEY, JSON.stringify(next));
      return true;
    } catch { return false; }
  }
  /** 창이 사라진 업무를 찾아 결과를 적는다. */
  function usageSweep() {
    for (const run of [...usageRunning]) { try { const r = typeof run.left === 'function' ? run.left() : ''; if (r) usageFinish(run, r); } catch {} }
  }
  // ---- 시작 시간(준비 · 첫 화면 · 첫 자료) ----
  // 페이지를 한 번 열 때 하나씩만 잰다. 잰 값은 메모리에 두었다가 아래 4초 타이머에서 적어 시작을 늦추지 않는다.
  // 탭이 가려졌거나, 자료가 뜨기 전에 비서를 닫았거나, 바쁜 화면이라 새 자료를 미뤘으면 그 값은 버린다.
  const startOn = typeof START === 'object' && !START.used;
  if (startOn) START.used = true;
  let startSeen = !startOn, startRun = null;
  const startQ = [];
  // 계정이 확인되기 전에 잰 값은 처음 확인된 계정의 것으로 정한다(적기 전에 계정이 바뀌어도 섞이지 않게)
  const startOwn = () => { if (currentKey !== 'default') for (const x of startQ) if (x.owner === 'default') x.owner = currentKey; };
  const startPut = (id, w, owner) => { if (!w.hid && !document.hidden) startQ.push({id, ms: performance.now() - w.at, wall: w.wall, owner}); startOwn(); };
  const startPaint = fn => requestAnimationFrame(() => setTimeout(fn, 0)); // 화면이 그려진 바로 뒤
  const startHas = () => !!(S.a && S.raw && !S.raw.sessionExpired && Object.values(S.raw.status || {}).some(s => s && s.ok));
  function startReady() { if (startOn) startPut('ready', START, currentKey); }
  function startOpen() {
    if (startSeen) return;
    startSeen = true;
    const w = startRun = startWatch();
    w.owner = currentKey;
    startPaint(() => {
      if (startRun !== w) return;
      startPut('open', w, w.owner);
      if (startHas()) { startRun = null; startPut('data', w, w.owner); } // 열기 전에 이미 읽어 두었으면 첫 화면에 자료가 함께 보인다
    });
  }
  function startData(deferred) {
    const w = startRun;
    if (!w || !startHas()) return;
    if (deferred) { startRun = null; return; }
    startPaint(() => { if (startRun !== w) return; startRun = null; startPut('data', w, w.owner); });
  }
  function startStop() { startRun = null; }
  function startFlush() {
    try {
      const key = getUserKey();
      if (!startQ.length || currentKey === 'default' || key === 'default') return; // 계정이 확인될 때까지 들고 있는다
      startOwn();
      const q = startQ.splice(0);
      if (!usageOn() || key !== currentKey) return;
      let log = store.get(USAGE_KEY, null), n = 0;
      const since = (log && log.since) || 0;
      for (const x of q) {
        // 다른 계정에서 쟀거나, 재기 시작한 뒤 기록을 지웠으면 적지 않는다
        const next = x.owner === currentKey && x.wall > since ? R.usageStartAdd(log, x.id, x.ms, x.wall) : null;
        if (next) { log = next; n++; }
      }
      if (n) LS.set(getPrefix() + USAGE_KEY, JSON.stringify(log)); // store.set 을 쓰지 않는 까닭은 usageNote 와 같다
    } catch {}
  }
  // ---- 결재 처리: 처리 창에 연 결재 대기 문서가 목록에서 빠졌는지 새 자료로 확인한다 ----
  const usageDocs = new Set();
  const usagePending = () => { const l = S.a && S.a.approval && S.a.approval.lists && S.a.approval.lists.pending, st = S.raw && S.raw.status && S.raw.status.approval; return l && !l.error && Array.isArray(l.docs) && !(st && st.ok === false) ? l.docs : null; };
  const usageHas = (docs, id) => docs.some(d => d.docId === id) || ((S.apMore && S.apMore.pending) || []).some(d => d.docId === id); // '더 보기'로 불러온 문서도 대기 문서다
  function usageDocNow() {
    const sel = S.sel, docs = usagePending();
    if (!S.open || !S.pane || !S.pane.url || !sel || !docs) return '';
    const act = sel.type === 'action' ? S.a.actions.find(x => x.key === sel.key) : null, id = sel.type === 'doc' && sel.kind === 'pending' ? sel.docId : act && act.ref && act.ref.docId;
    return id && usageHas(docs, id) ? id : '';
  }
  function usageDocCheck() {
    const id = usageDocNow();
    if (!id || usageDocs.has(id)) return;
    usageDocs.add(id);
    const t0 = Date.now(), read = () => (S.lastRefresh ? S.lastRefresh.getTime() : 0);
    let shut = 0;
    const left = () => {
      const docs = usagePending();
      if (!docs) return '';
      if (!docs.some(d => d.docId === id) && read() > t0) { const l = S.a.approval.lists.pending; return Number.isFinite(l.total) && l.total <= docs.length ? 'done' : 'unsure'; } // 목록을 다 읽은 것이 확실할 때만 빠졌다고 한다
      if (usageDocNow() === id) { shut = 0; return ''; }
      shut = shut || Date.now(); // 닫은 뒤에 읽은 목록에도 남아 있어야 보기만 한 것이다
      return read() > shut ? 'quit' : '';
    };
    usageTask('approval', () => { const r = left(); if (r) usageDocs.delete(id); return r; });
  }
  // ---- 그만두기 직전에 만진 칸 ----
  /** box 안에서 마지막으로 만진 칸을 따라간다. 돌려준 함수를 부르면 따라가기를 끝내고 그 이름을 준다. */
  function usageSteps(box, map, first) {
    let at = first;
    const owner = currentKey, on = ['click', 'input', 'change'], f = e => { const t = e.target, hit = t && t.closest && map.find(([sel]) => t.closest(sel)); if (hit) at = hit[1]; };
    for (const n of on) box.addEventListener(n, f, true);
    return () => { for (const n of on) box.removeEventListener(n, f, true); return usageOwnerOk(owner) ? at : ''; }; // 계정이 바뀌었으면 누구의 기록에도 적지 않는다
  }
  /** 화면이 바뀌었으면 한 번 적는다. 화면은 버튼·단축키·비서 등 여러 길로 바뀌므로 바뀐 결과를 보고 센다. */
  function usageViewCheck() {
    usageDocCheck(); usageSweep(); startFlush();
    if (!S.open || !S.view || S.view === usageLastView) return;
    usageLastView = S.view;
    usageNote('view', S.view);
  }
  const usageTimer = setInterval(usageViewCheck, 4000);

  function usageData(days = 28) {
    return {log: store.get(USAGE_KEY, null), opt: {days, views: VIEWS.map(v => v.id), version: VERSION, errors: store.get('errors', [])}};
  }
  function openUsage() {
    closeOverlay();
    usageSweep(); startFlush();
    S.paletteOpen = true;
    const {log, opt} = usageData();
    const s = R.usageSummary(log, opt);
    const viewLabel = id => (VIEWS.find(v => v.id === id) || {label: id}).label;
    // 화면에는 내부 이름 대신 사람이 읽는 이름을 보인다(내보내는 파일에는 바뀌지 않는 내부 이름을 쓴다).
    const toolLabel = k => { const name = k.replace(/:err$/, ''), def = CHAT_TOOLS.get(name); return ((def && def.label) || name) + (k.endsWith(':err') ? ' (하지 못함)' : ''); };
    const list = (rows, name = k => k, n = 8) => rows.length ? rows.slice(0, n).map(([k, v]) => `<tr class="u-border-top-1px-solid-var-line"><td style="padding:5px 4px">${esc(name(k))}</td><td class="u-ta-right u-ws-nowrap">${v}회</td></tr>`).join('') : '<tr><td class="muted" style="padding:5px 4px">아직 기록이 없습니다.</td></tr>';
    const jobs = etc => s.journeys.filter(j => j.etc === etc).map(j => [j.label, j.total]);
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(680px,95vw);padding:22px 24px;max-height:88vh;overflow:auto" role="dialog" aria-label="사용 기록">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-m-0-0-4px u-fs-18px">사용 기록</h2>
      <div class="muted u-mb-10px">${esc(s.from)} ~ ${esc(s.to)} · 쓴 날 ${s.activeDays}일. 화면·버튼·비서 도구·업무 결과의 이름과 횟수, 시작 시간, 조회 속도만 이 브라우저에 남깁니다. 제목·본문·이름·질문 내용은 적지 않고, 어디로도 보내지 않습니다.</div>
      ${usageOn() ? '' : '<div class="box warn u-mb-10px">기록이 꺼져 있습니다. 아래 버튼으로 다시 켤 수 있습니다.</div>'}
      <h3 style="margin:12px 0 4px;font-size:14px">자주 하는 일</h3>
      <table class="u-w-100p u-border-collapse-collapse u-fs-13px"><tbody>${list(jobs(false))}</tbody></table>
      <h3 class="u-m-14px-0-4px u-fs-14px">그 밖의 일</h3>
      <table class="u-w-100p u-border-collapse-collapse u-fs-13px"><tbody>${list(jobs(true))}</tbody></table>
      <h3 class="u-m-14px-0-4px u-fs-14px">업무별 결과</h3>
      <div class="u-overflow-auto"><table class="u-w-100p u-border-collapse-collapse u-fs-13px"><thead><tr>${R.USAGE_TASK_HEAD.map((h, i) => `<th scope="col" class="u-ws-nowrap${i ? ' u-ta-right' : ''}" style="padding:5px 4px${i ? '' : ';text-align:left'}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.tasks.map(r => `<tr class="u-border-top-1px-solid-var-line">${R.usageTaskCells(r).map((c, i) => i ? `<td class="u-ta-right u-ws-nowrap" style="padding:5px 4px">${Number(c)}회</td>` : `<th scope="row" class="u-ws-nowrap" style="padding:5px 4px;text-align:left;font-weight:400">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="muted u-mt-6px">${esc(R.USAGE_TASK_NOTE)}</div>
      ${s.steps.length ? `<div class="muted u-mt-6px">근태 신청을 그만두기 직전에 만진 칸: ${esc(s.steps.map(([k, n]) => `${k} ${n}회`).join(', '))}</div>` : ''}
      ${usageTest ? '<div class="box warn u-mt-6px">시험용으로 연 탭입니다. 이 탭의 사용은 따로 세며, 여기에도 시험 기록만 보입니다.</div>' : ''}
      <h3 class="u-m-14px-0-4px u-fs-14px">시작 시간</h3>
      <div class="u-overflow-auto"><table class="u-w-100p u-border-collapse-collapse u-fs-13px"><thead><tr>${R.USAGE_START_HEAD.map((h, i) => `<th scope="col" class="u-ws-nowrap${i ? ' u-ta-right' : ''}" style="padding:5px 4px${i ? '' : ';text-align:left'}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.starts.map(r => `<tr class="u-border-top-1px-solid-var-line">${R.usageStartCells(r).map((c, i) => `<td class="u-ws-nowrap${i ? ' u-ta-right' : ''}" style="padding:5px 4px">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="muted u-mt-6px">${esc(R.USAGE_START_NOTE)}</div>
      <h3 class="u-m-14px-0-4px u-fs-14px">단축키 사용</h3>
      <div class="muted">${esc(s.keys)}</div>
      <h3 class="u-m-14px-0-4px u-fs-14px">많이 연 화면</h3>
      <table class="u-w-100p u-border-collapse-collapse u-fs-13px"><tbody>${list(s.views, viewLabel)}</tbody></table>
      ${s.unusedViews.length ? `<div class="muted u-mt-6px">한 번도 열지 않은 화면: ${esc(s.unusedViews.map(viewLabel).join(', '))}</div>` : ''}
      <h3 class="u-m-14px-0-4px u-fs-14px">비서에게 시킨 일</h3>
      <table class="u-w-100p u-border-collapse-collapse u-fs-13px"><tbody>${list(s.tools, toolLabel)}</tbody></table>
      <div class="acts u-mt-14px"><button class="btn sm" data-act="usageExport">파일로 내보내기</button><button class="btn sm" data-act="usageExportJson">분석용 파일</button><button class="btn sm" data-act="usageCopy">복사</button><button class="btn sm" data-act="usageToggle">${usageOn() ? '기록 끄기' : '기록 켜기'}</button><button class="btn sm danger" data-act="usageClear">기록 삭제</button></div></div></div>`;
  }
  HOME_ACTS.openUsage = () => openUsage();
  HOME_ACTS.usageExport = () => { const {log, opt} = usageData(USAGE_EXPORT_DAYS); download(`GW 비서_사용기록_${R.usageDay()}.md`, R.usageReport(log, opt), 'text/markdown;charset=utf-8'); toast('사용 기록 파일을 만들었습니다.'); };
  // 개발자의 usage:report 도구가 읽는 날짜별 원자료. 이름 규칙에 맞는 키와 횟수, 시작 시간만 남긴다.
  HOME_ACTS.usageExportJson = () => { startFlush(); const {days, start} = R.usageNormalize(store.get(USAGE_KEY, null)); download(`GW 비서_사용기록_${R.usageDay()}.json`, JSON.stringify({v: 1, days, start}), 'application/json;charset=utf-8'); toast('분석용 사용 기록 파일을 만들었습니다.'); };
  HOME_ACTS.usageCopy = () => { const {log, opt} = usageData(USAGE_EXPORT_DAYS); copyText(R.usageReport(log, opt)); toast('사용 기록을 복사했습니다.'); };
  HOME_ACTS.usageToggle = () => { S.settings.usageLog = !usageOn(); saveLocal(); toast(usageOn() ? '사용 기록을 켰습니다.' : '사용 기록을 껐습니다. 이미 적힌 기록은 남아 있습니다.'); openUsage(); };
  HOME_ACTS.usageClear = () => { usageRunning.clear(); startQ.length = 0; if (!usageTest) { store.del('perf'); store.del('usageTest'); } if (currentKey !== 'default') LS.set(getPrefix() + USAGE_KEY, JSON.stringify({v: 1, days: {}, since: Math.max(Date.now(), ((store.get(USAGE_KEY, null) || {}).since || 0) + 1)})); /* 다른 탭에서 하던 업무의 결과가 새 기록에 붙지 않게 지운 때만 남긴다 */ toast('사용 기록과 조회 속도 기록을 지웠습니다.'); openUsage(); };
  const USAGE_EXPORT_DAYS = 60;
