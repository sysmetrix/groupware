// GW 비서 · 거버넌스 (관리자 정책, 데이터 관리, 진단, 업데이트 확인, 사용 안내)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // ---------- 관리자 정책 (확장 폴더의 policy.js가 window.BWYFGW_POLICY로 지정) ----------
  const POLICY = R.normalizePolicy(window.BWYFGW_POLICY);
  const NOTICE_VER = '1';
  const FEATURE_NAME = {briefing: '업무 브리핑', teamAttendance: '직원 근태 달력', aiAssistant: 'AI 도우미', resource: '자원 예약', googleCalendar: '구글 일정', draftResult: '결과보고 기안', draftPlan: '계획서 기안', draftPay: '지급 건의 기안', draftGoods: '물품매입 기안', recorder: '기록기', aiConsole: 'AI 지시창', updateCheck: '업데이트 확인'};
  function allowed(f) { return R.featureAllowed(POLICY, f); }
  // 막힌 기능이면 안내하고 true를 돌려준다. 호출부는 true면 바로 return 한다.
  function gated(f) {
    if (allowed(f)) return false;
    toast(`${FEATURE_NAME[f] || f} 기능은 관리자 설정으로 꺼져 있습니다.${POLICY.message ? ' ' + POLICY.message : ''}`);
    return true;
  }

  // ---------- 보존기간 (학습한 문서는 기간이 지나면 지운다) ----------
  function govPurge() {
    try {
      // patterns는 IndexedDB로 옮겨졌으므로 store를 통해 읽고 쓴다.
      // 초기 비동기 로딩이 끝나면 idbInit에서도 다시 호출한다.
      const raw = store.get('patterns', null);
      if (!raw) return 0;
      const r = R.purgeExpired(raw, Date.now(), POLICY.retentionDays);
      if (r.removed && store.set('patterns', r.patterns) === false) throw new Error('보존기간 만료 자료를 저장소에서 정리하지 못했습니다');
      return r.removed;
    } catch (e) { logError('govPurge', e.message); return 0; }
  }

  // ---------- 감사 기록 검증 ----------
  const auditState = () => R.verifyAudit(store.get('actionHistory', []));

  // ---------- 업데이트 확인 ----------
  const UPDATE_BASE = 'https://sysmetrix.github.io/groupware/';
  const UPDATE_CACHE = 'bwyfgw-wc', UPDATE_META = 'bwyfgw:wc:auto';
  // ---------- 거둬들인 버전(v1.230.0) ----------
  // 마지막으로 확인한 결과. 저장이 막힌 PC에서도 목록을 잊지 않게 메모리에도 둔다. 다른 탭이 더 늦게 확인했으면 저장된 쪽을 쓴다.
  let updLast = null;
  function updKnown() {
    const s = store.get('updateInfo', null);
    return updLast && !(s && s.at > updLast.at) ? updLast : s;
  }
  /** 지금 쓰는 버전이 거둬들여져 배포 중인 이전 버전으로 돌아가야 하는지. 배포 사이트의 답으로만 판단한다(GitHub 릴리스는 거둬들임을 모른다). */
  function updBack(i) { return !!(i && i.src === 'pages' && R.updateStep(VERSION, i.latest, i.withdrawn) === 'back'); }
  /** 먼저 받는 PC가 아니라서 이 버전을 저절로 바꾸지 않고 기다리는 시각(ms). 0이면 기다리지 않는다. */
  const updWait = i => (i && i.latest ? R.updateHold(VERSION, i.latest, i, S.settings.updateEarly === true) : 0);
  /** 받아 둔 것이 거둬들인 버전이거나 더는 바꿀 까닭이 없는 낮은 버전이면 버린다. 확장 보관본은 거둬들인 것만 지우고 다른 판은 둔다. */
  function updDrop() {
    const i = updKnown(), u = S.updReady, bad = R.withdrawnList(i && Array.isArray(i.withdrawn) ? i.withdrawn : u && u.withdrawn);
    if (u && !R.updateStep(VERSION, u.version, bad)) S.updReady = null;
    if (!bad.length) return;
    try {
      const m = JSON.parse(LS.get(UPDATE_META) || 'null');
      if (!m || !bad.includes(m.version)) return;
      LS.del(UPDATE_META);
      if (window.caches) window.caches.open(UPDATE_CACHE).then(c => c.delete('/bwyfgw-wc/' + m.sha256)).catch(() => {});
    } catch (e) { logError('updDrop', String((e && e.message) || e)); }
  }
  /** 저절로 바꾸지 않을 때의 안내. 누르면 바로 바꾸는 단추를 붙인다. */
  function updBackNote(latest) {
    S.updNoted = latest;
    toast(`지금 쓰는 v${VERSION}에 문제가 있습니다. [지금 바꾸기]를 누르면 이전 버전(v${latest})으로 돌아갑니다.`);
    const t = typeof root !== 'undefined' && root && root.querySelector('.toast');
    if (t) { t.insertAdjacentHTML('beforeend', '<button data-act="updateNow">지금 바꾸기</button>'); if (typeof toastHold === 'function') toastHold(); }
  }
  /** 확인 결과가 나올 때마다: 거둬들인 것을 버리고, 자동 업데이트를 끈 사람에게는 화면을 열었을 때 한 번 알린다. */
  function updSeen(i, quiet) {
    updLast = i;
    updDrop();
    if (!quiet && S.open && S.settings.autoUpdate === false && !window.BWYFGW_DEMO && updBack(i) && S.updNoted !== i.latest) updBackNote(i.latest);
  }
  /**
   * 배포 사이트에서 최신 묶음을 받아 SHA-256(및 공개키 설정 시 ECDSA P-256 서명)과 버전이 맞을 때만 돌려준다: {src, sha256, version, sig, withdrawn}.
   * 배포 중인 버전이 바꿀 대상이 아니면(같거나 낮은 버전, 거둬들인 버전) 실행 파일을 받지 않고 null.
   */
  async function updateFetch(auto) {
    const opt = {cache: 'no-store', credentials: 'omit', redirect: 'error'};
    // 응답이 오지 않으면 autoUpdate 의 S.updBusy 가 켜진 채 남아 다음 자동 확인과 '지금 바꾸기'가 막힌다.
    // 버전 정보는 10초, 실행 파일(약 2MB)은 30초까지만 기다리고 중단한다(checkUpdate 와 같은 방식).
    const get = async (url, ms, label, read) => {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms);
      try {
        const r = await fetch(url, {...opt, signal: ctl.signal});
        if (!r.ok) throw new Error(label + ' HTTP ' + r.status);
        return await read(r);
      } catch (e) {
        if (e && e.name === 'AbortError') throw new Error('응답이 늦어 기다리다 멈췄습니다');
        throw e;
      } finally { clearTimeout(tm); }
    };
    const m = await get(UPDATE_BASE + 'current.json', 10000, '버전 정보', r => r.json());
    if (!/^[a-f0-9]{64}$/.test(m.sha256 || '') || m.file !== 'gw-live-' + m.sha256 + '.js') throw new Error('버전 정보가 올바르지 않습니다');
    if (!/^\d+\.\d+\.\d+$/.test(m.version || '')) throw new Error('버전 정보에 버전 번호가 없습니다');
    const withdrawn = R.withdrawnList(m.withdrawn);
    if (!R.updateStep(VERSION, m.version, withdrawn)) return null;
    if (auto && updWait({...m, latest: m.version, withdrawn})) return null; // 사람이 누른 '지금 바꾸기'는 기다리지 않는다
    const src = await get(UPDATE_BASE + m.file, 30000, '실행 파일', r => r.text());
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(src));
    if (Array.from(new Uint8Array(d), x => x.toString(16).padStart(2, '0')).join('') !== m.sha256) throw new Error('실행 파일 무결성 확인 실패');
    const sig = typeof m.sig === 'string' ? m.sig : '';
    const pk = typeof POLICY !== 'undefined' && POLICY && POLICY.updatePublicKey;
    if (pk && typeof pk === 'object' && pk.x && pk.y) {
      let ok = false;
      if (/^[A-Za-z0-9+/=]{80,120}$/.test(sig)) {
        try {
          const bin = atob(sig), bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          if (bytes.length === 64) {
            const key = await crypto.subtle.importKey('jwk', {kty: 'EC', crv: 'P-256', x: pk.x, y: pk.y}, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
            ok = await crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, key, bytes, new TextEncoder().encode(src));
          }
        } catch { ok = false; }
      }
      if (!ok) throw new Error('실행 파일 디지털 서명 검증 실패');
    }
    const version = (src.slice(0, 200).match(/live bundle v(\d+\.\d+\.\d+)/) || [])[1] || '';
    if (!version) throw new Error('실행 파일의 버전을 알 수 없습니다');
    if (version !== m.version) throw new Error('실행 파일의 버전이 안내된 버전과 다릅니다');
    return {src, sha256: m.sha256, version, sig, withdrawn};
  }
  /** 확장 프로그램용 보관: 받아 둔 묶음을 이 브라우저에 두어, 다음에 그룹웨어를 열 때 내려받지 않고 바로 새 버전으로 시작한다(확장의 mount.js가 읽는다). */
  async function updateStore(u) {
    try {
      if (!window.BWYFGW_EXT || !window.caches) return false;
      const c = await window.caches.open(UPDATE_CACHE);
      for (const k of await c.keys()) await c.delete(k);
      await c.put('/bwyfgw-wc/' + u.sha256, new Response(u.src, {headers: {'content-type': 'text/javascript; charset=utf-8'}}));
      LS.set(UPDATE_META, JSON.stringify({sha256: u.sha256, version: u.version, ...(u.sig ? {sig: u.sig} : {}), ...(R.compareVersions(u.version, VERSION) < 0 ? {back: R.withdrawnList(u.withdrawn)} : {}), at: Date.now()}));
      return true;
    } catch (e) { logError('updateStore', String((e && e.message) || e)); return false; }
  }
  /** 받아 둔 묶음을 실행한다. 새 묶음은 스스로 이전 화면을 정리한다. reopen이면 업무센터를 열고, 아니면 버튼만 다시 띄운다. */
  function updateApply(u, reopen) {
    (0, eval)(u.src);
    if (reopen) window.BWYFGW_WC.open(); else window.BWYFGW_WC.mount();
  }
  /**
   * 지금 바로 새 버전으로 바꾸기(사용자가 누를 때).
   * 작성 중인 내용이 있으면 먼저 묻고, 실패하면 지금 화면은 그대로 둔다.
   */
  async function updateNow() {
    if (!allowed('updateCheck')) { toast('업데이트 확인이 관리자 설정으로 꺼져 있습니다.'); return; }
    if (window.BWYFGW_DEMO) { toast('둘러보기 화면에서는 버전을 바꾸지 않습니다. 실제 그룹웨어에서 눌러 주세요.'); return; }
    if (S.updBusy || !leavePane()) return;
    if (typeof updDrop === 'function') updDrop();
    const word = typeof updBack === 'function' && updBack(updKnown()) ? '이전 버전' : '새 버전';
    const had = typeof updDraft === 'function' && updDraft(), drop = () => confirm(`저장하지 않은 내용이 있습니다. 버리고 ${word}으로 바꿀까요?`);
    if (had && !drop()) return;
    const agreedAt = Date.now();
    S.updBusy = true; toast(`${word}을 받는 중입니다…`);
    try {
      // 이전 버전으로 돌아갈 때는 그 사이 거둬들임이 풀렸을 수 있어 배포 정보를 다시 읽는다.
      const u = S.updReady && R.compareVersions(S.updReady.version, VERSION) > 0 ? S.updReady : await updateFetch();
      if (!u) { S.updBusy = false; toast('지금은 바꿀 버전이 없습니다. 잠시 뒤 업데이트를 다시 확인해 주세요.'); return; }
      await updateStore(u);
      if ((!had || updLastAct > agreedAt) && typeof updDraft === 'function' && (updDraft() || (S.pane && S.pane.dirty)) && !drop()) { S.updReady = u; S.updBusy = false; return; } // 받는 동안 새로 적은 것
      S.updReady = null;
      updateApply(u, true);
    } catch (e) {
      S.updBusy = false; logError('update', String((e && e.message) || e));
      const msg = `${word}으로 바꾸지 못했습니다(${String((e && e.message) || e).slice(0, 60)}). 그룹웨어를 새로고침한 뒤 북마크 "GW 비서 열기"를 눌러 주세요.`;
      toast(msg);
      if (typeof root !== 'undefined' && root && root.host && !root.host.isConnected) window.alert(msg);
    }
  }
  /**
   * 자동 최신화: 새 버전이 배포되면 미리 받아 두고, 업무센터를 쓰고 있지 않을 때 조용히 바꾼다.
   * - 버튼만 떠 있을 때(닫혀 있을 때): 바로 바꾼다. 화면에는 버튼이 잠깐 다시 그려질 뿐이다.
   * - 열어서 쓰는 중: 건드리지 않는다. 닫는 순간(또는 다음에 열 때) 바뀐다. 급하면 업데이트 내역의 "지금 바꾸기".
   * 같은 묶음은 한 탭에서 한 번만 시도한다(문제가 있는 배포가 화면을 계속 다시 그리지 않게).
   * 지금 버전을 운영자가 거둬들였으면 같은 조건으로 배포 중인 이전 버전으로 돌아간다(updBack).
   */
  const updBootAt = Date.now();
  // v1.74.2: 마지막으로 손댄 때(마우스·키보드·스크롤). 2분 넘게 쉬면 열어 둔 채로도 바꾼다(R.updateIdleOk).
  let updLastAct = Date.now();
  const updMark = () => { updLastAct = Date.now(); };
  const UPD_ACTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  for (const ev of UPD_ACTS) document.addEventListener(ev, updMark, {capture: true, passive: true});
  const updIdle = () => {
    try {
      const ae = (typeof root !== 'undefined' && root && root.activeElement) || document.activeElement;
      // 입력칸에 글자가 있으면 쓰는 중으로 본다(빈 칸에 커서만 둔 채 자리를 비운 것은 쉬는 중). 선택 상자(SELECT)는 늘 쓰는 중.
      const typing = !!(ae && (ae.tagName === 'SELECT' || (/^(INPUT|TEXTAREA)$/.test(ae.tagName || '') && String(ae.value || '').trim())));
      const inp = $('#chInput'), ov = $('#overlay');
      // 자동 업데이트 뒤 저절로 뜨는 '업데이트 내역'은 읽기만 하는 창이라 쓰는 중으로 보지 않는다. 예전에는 이 창이 떠 있는 동안 다음 업데이트가 계속 미뤄졌다(2026-12-06 실제 탭).
      const changelogOnly = !!(ov && ov.childElementCount === 1 && ov.querySelector('[data-changelog]'));
      return R.updateIdleOk({auto: !!(typeof AUTO === 'object' && AUTO && AUTO.running), palette: S.paletteOpen && !changelogOnly, learning: typeof learning !== 'undefined' && !!learning, paneDirty: !!S.pane.dirty, focus: !!S.focus,
        typing: typing || !!(inp && inp.value.trim()), overlay: !!(ov && ov.childElementCount) && !changelogOnly, chatBusy: !!(S.chat && S.chat.busy), paneUrl: S.pane.url || '',
        hidden: document.visibilityState === 'hidden', view: S.view, sinceBoot: Date.now() - updBootAt, sinceAct: Date.now() - updLastAct});
    } catch { return false; }
  };
  async function autoUpdate(force) {
    if (S.updBusy || window.BWYFGW_DEMO || !allowed('updateCheck')) return;
    // 꺼 두었으면 바꾸지 않는다. 열어 둔 동안에는 거둬들인 버전인지만 확인해 알린다(updSeen).
    if (S.settings.autoUpdate === false) { if (S.open) await checkUpdate(false); return; }
    const i = await checkUpdate(!!force);
    if (S.updBusy) return; // 확인을 기다리는 사이 다른 확인이 이미 받기 시작했다
    if (!i || !i.latest || (R.compareVersions(i.latest, VERSION) <= 0 && !updBack(i))) return;
    if (updWait(i)) return;
    if (!S.updReady || R.compareVersions(i.latest, S.updReady.version) > 0) {
      S.updBusy = true;
      try {
        const u = await updateFetch(true);
        if (!u) return;
        await updateStore(u);
        S.updReady = u;
      } catch (e) {
        // 배포 직후에는 버전 정보가 실행 파일보다 먼저 보여 404가 날 수 있다. 다음 확인 때 다시 받으므로 한 번은 오류로 남기지 않는다.
        const msg = String((e && e.message) || e);
        if (/HTTP 404$/.test(msg) && !S.upd404) S.upd404 = true; else logError('autoUpdate', msg);
        return;
      } finally { S.updBusy = false; }
      S.upd404 = false;
    }
    autoUpdateApply();
  }
  // 화면을 떠나 있거나 비서를 닫아도 메모리에 남는, 아직 저장하지 않은 것. 새 판으로 바꾸면 사라지므로 정리될 때까지 미룬다.
  const updDraft = () => !!((typeof todoUnsaved === 'function' && todoUnsaved()) || (typeof resUnsaved === 'function' && resUnsaved())
    || $('#overlay [data-touched="1"], .toast [data-keep]') || ($('#chInput')?.value || (S.chat && S.chat.draft) || '').trim());
  function autoUpdateApply(reopen) {
    if (typeof updDrop === 'function') updDrop();
    const u = S.updReady;
    if (!u || S.settings.autoUpdate === false) return false; // 받아 둔 뒤에 껐으면 이 화면에서는 바꾸지 않는다
    // 잠자기에서 깬 직후처럼 마지막 확인이 오래됐으면 그 사이 거둬들였거나 취소했을 수 있다. 다음 확인(5분 안) 뒤에 바꾼다.
    const seen = typeof updKnown === 'function' ? updKnown() : null;
    if (seen && Date.now() - seen.at > 20 * 60e3) return false;
    if ((S.pane && S.pane.dirty) || (typeof updDraft === 'function' && updDraft()) || (typeof favBoxHold === 'function' && favBoxHold())) return false;
    const back = typeof updBack === 'function' && R.compareVersions(u.version, VERSION) < 0;
    // 이 탭에서 시도한 묶음들. 두 버전 사이를 오갈 수 있어 마지막 하나가 아니라 최근 10개를 기억한다.
    let tried = []; try { tried = (sessionStorage.getItem(UPDATE_META) || '').split(',').filter(Boolean); } catch {}
    if (tried.includes(u.sha256)) { if (back && S.open && S.updNoted !== u.version) updBackNote(u.version); return false; }
    if (S.open && !reopen && typeof updIdle === 'function' && updIdle()) reopen = true;
    if (S.open && !reopen) {
      if (S.updNoted !== u.version) { S.updNoted = u.version; renderNav(); toast(`${back ? `v${VERSION}에 문제가 있어 이전 버전(v${u.version})으로 돌아갑니다.` : `새 버전 v${u.version} 을 받아 두었습니다.`} 2분쯤 손대지 않거나 GW 비서를 닫으면 자동으로 바뀝니다(보던 화면 그대로).`); }
      return false;
    }
    try { sessionStorage.setItem(UPDATE_META, [...tried, u.sha256].slice(-10).join(',')); } catch {}
    S.updReady = null;
    try { updateApply(u, !!reopen); return true; } catch (e) { logError('autoUpdate.apply', String((e && e.message) || e)); return false; }
  }
  // 5분마다(다른 탭을 보는 중에도: 그때가 바꾸기 가장 좋은 때다), 그리고 다른 탭을 보다가 돌아왔을 때 확인한다.
  const onUpdateVisible = () => { if (document.visibilityState !== 'hidden') autoUpdate().catch(() => {}); };
  const onUpdateTick = () => { autoUpdate().catch(() => {}); };
  const updateTimer = setInterval(onUpdateTick, 5 * 60e3);
  // 새 버전을 이미 받아 두었으면 30초마다 '지금 쉬는 중인지'만 다시 본다(내려받기 없음). 손을 뗀 뒤 2분 남짓이면 바뀐다(예전: 다음 5분 확인까지 기다림).
  const updApplyTimer = setInterval(() => { if (S.updReady && !S.updBusy) autoUpdateApply(); }, 30e3);
  const updateFirst = setTimeout(() => { if (document.visibilityState !== 'hidden') autoUpdate(true).catch(() => {}); }, 3000);
  document.addEventListener('visibilitychange', onUpdateVisible);
  function updateStop() { clearInterval(updateTimer); clearInterval(updApplyTimer); clearTimeout(updateFirst); document.removeEventListener('visibilitychange', onUpdateVisible); for (const ev of UPD_ACTS) document.removeEventListener(ev, updMark, {capture: true}); }
  async function checkUpdate(force) {
    if (!allowed('updateCheck')) return null;
    const cached = store.get('updateInfo', null), seen = i => { if (typeof updSeen === 'function') updSeen(i, !!force); return i; };
    if (!force && cached && /^\d+\.\d+\.\d+$/.test(cached.latest || '') && Date.now() - cached.at < 3 * 60e3 && R.compareVersions(cached.latest, VERSION) >= 0) return seen(cached); // 10분. 방금 갱신돼 설치본이 더 새것이면 다시 확인한다
    // 거둬들인 버전을 쓰는 동안에는 배포 중인 버전이 더 낮은 것이 정상이다. 매번 다시 요청하지 않는다.
    if (!force && cached && Date.now() - cached.at < 3 * 60e3 && typeof updBack === 'function' && updBack(cached)) return seen(cached);
    // 실패한 확인도 10분은 다시 요청하지 않는다(접속이 막힌 곳에서 열 때마다 기다리지 않게, 요청 한도도 아끼게).
    if (!force && cached && !cached.latest && cached.err && Date.now() - cached.at < 10 * 60e3) return seen(cached);
    // 배포 사이트를 읽지 못하면 직전에 알던 거둬들임 목록을 그대로 둔다. 한 번도 읽지 못했으면 '없음'이 아니라 모르는 것이라 비워 둔다.
    const last = typeof updKnown === 'function' ? updKnown() : cached, kept = last && Array.isArray(last.withdrawn) ? {withdrawn: R.withdrawnList(last.withdrawn)} : {};
    const done = info => { store.set('updateInfo', info); return seen(info); };
    // 한 번 받는 데 10초까지 기다린다(본문까지 포함). 느린 접속에서 6초 만에 끊어 '확인하지 못했습니다'가 나오던 것을 줄인다(v1.184.1).
    const get = async (url, opts) => { const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 10000); try { const r = await fetch(url, {...opts, signal: ctl.signal}); return {r, j: r.ok ? await r.json() : null}; } finally { clearTimeout(tm); } };
    // 영어 시스템 문구(signal is aborted without reason 등)를 그대로 보이지 않는다.
    const why = e => (e && e.name === 'AbortError' ? '응답이 늦어 기다리다 멈췄습니다' : e && e.name === 'TypeError' ? '접속하지 못했습니다' : String((e && e.message) || e).slice(0, 60));
    // ① 배포 사이트(북마크 "GW 비서 열기"가 실제로 받아 오는 곳)의 버전이 기준이다. 릴리스를 따로 만들지 않아도 맞는다. 접속이 순간 끊겼을 수 있어 실패하면 한 번 더 시도한다.
    let why1 = '';
    for (let n = 0; n < 2; n++) {
      try {
        const {j: m} = await get(UPDATE_BASE + 'current.json', {cache: 'no-store', credentials: 'omit', redirect: 'error'});
        if (m && /^\d+\.\d+\.\d+$/.test(m.version || '') && /^[a-f0-9]{64}$/.test(m.sha256 || '')) {
          const withdrawn = R.withdrawnList(m.withdrawn), bad = withdrawn.includes(m.version); // 배포 중인 버전 자체를 거둬들였으면 최신이라고 알리지 않는다
          return done({at: Date.now(), latest: bad ? '' : m.version, err: bad ? `배포 중인 v${m.version}은 운영자가 거둬들인 버전입니다` : '', url: UPDATE_BASE, src: 'pages', withdrawn, ...(Number.isFinite(m.holdUntil) ? {holdUntil: m.holdUntil} : {})});
        }
        break; // 응답은 왔지만 버전이 없다(예전 배포): 다시 받아도 같으니 ②로
      } catch (e) { why1 = why(e); }
    }
    // ② 배포 사이트를 읽지 못하면 GitHub 릴리스로 확인한다.
    try {
      const {r, j} = await get('https://api.github.com/repos/sysmetrix/groupware/releases/latest', {headers: {Accept: 'application/vnd.github+json'}});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const tag = String(j.tag_name || '').replace(/^v/, '');
      // 릴리스는 거둬들임을 모른다. 거둬들인 버전이거나, 지금 버전이 거둬들여졌는데 더 새것이 아니면 최신이라고 하지 않는다.
      const bad = kept.withdrawn || [];
      if (bad.includes(tag) || (bad.includes(VERSION) && R.compareVersions(tag, VERSION) <= 0)) return done({at: Date.now(), latest: '', url: '', err: '거둬들인 버전이 있어 배포 사이트에서만 확인합니다', ...kept});
      const info = {...kept, at: Date.now(), latest: /^\d+\.\d+\.\d+$/.test(tag) ? tag : '', err: /^\d+\.\d+\.\d+$/.test(tag) ? '' : `알 수 없는 릴리스 번호 ${tag.slice(0, 20) || '(없음)'}`, url: /^https:\/\/github\.com\/sysmetrix\//.test(j.html_url || '') ? j.html_url : ''};
      return done(info);
    } catch (e) { return done({...kept, at: Date.now(), latest: '', url: '', err: (why1 ? `배포 사이트: ${why1} · GitHub: ` : '') + why(e)}); }
  }

  // ---------- 데이터 관리 ----------
  // '저장 이름|보이는 이름|설명;…' 한 줄로 둔다(짧은 글자로 쪼개면 번들에서 압축되지 않는다). 새 저장 이름은 여기에 이름을 붙인다(test/guide-dialogs.test.mjs).
  const DATA_LABEL = Object.fromEntries('usageTest|시험용 사용 기록|AI 도구가 화면을 시험한 횟수(사용 기록과 따로 셈);policyCache|정책 동향 목록|공개된 법률안·공모·정부 발표 등(지워도 다시 받음);policyPopG|경기도 시·군 인구|공개 통계(지워도 다시 받음);docLines|내 문서의 결재선|내가 상신한 문서를 누가 언제 결재했는지(제목 없음, 종결 문서를 다시 읽지 않으려고 둠);flowSeen|업무 흐름에서 이전 확인 상태|일마다의 상태와 처리 주체가 누구였는지(제목 없음, 변동 사항을 찾는 데만 씀);hookFlow|밖에 알린 업무 흐름|일마다의 상태와 처리 주체가 누구였는지(같은 일을 두 번 알리지 않는 데만 씀);gwTodoCache|그룹웨어 ToDo 사본|그룹웨어에서 읽은 개인 ToDo의 최근 사본;todosLegacy|예전 형식 할 일|이 PC에만 있던 예전 할 일(옮기기 전);tdAlertSeen|ToDo 알림 확인 표시|이미 알려 드린 ToDo 알림;tdPrefs|ToDo 보기 설정|정렬·보기 선택;autos|자동화 목록|정해 둔 시각에 실행하는 조회;chatHist|비서 대화 기록;chatHistV|대화 기록 형식;chatModels|AI 모델 목록 사본;chatCool|AI 모델 대기 표시;chatFocus|비서가 기억하는 직전 대상;dfSaved|문서 찾기 저장 검색어;dfRecent|문서 찾기 최근 검색어;gsyncExisting|구글 일정 대조 결과;done|완료 표시(이전 형식);ai|AI 연결 설정|키는 계정별로 따로 보관합니다;meta|저장소 정보|이 자료의 계정 이름 표시;perf|조회 속도 기록|읽는 데 걸린 시간(ms) 최근 30회;usage|사용 기록|화면·버튼·비서 도구의 이름과 횟수(설정의 사용 기록에서 내보내기·지우기);patterns|학습한 내 결재문서(기안 패턴)|결재문서 본문·기록물철을 학습한 자료;macros|기록기 기록|내가 저장한 동작 기록;actionHistory|자동 작업 기록|자동 기안·재생 결과(바뀐 흔적이 있으면 알림);errors|오류 기록|최근 오류 30건;settings|설정|화면·예산·알림 설정;todos|내 할 일;hidden|숨기기 표시;snooze|보류 표시;plan|오늘 계획;history|처리 이력;updateInfo|업데이트 확인 결과;routing|배부 추천 이력|문서 배부 추천용 임시 자료(12시간);state|처리 상태|처리 완료·확인 표시;forms|양식 목록 사본;activity|활동 기록;weekly|주간 보고 초안;weeklyRecovery|주간 보고 복구본|다른 탭과 동시 편집할 때 보관한 초안;newKeys|새 항목 표시;seenActivity|확인한 활동;aiMore|AI 추가 전송 동의;favSeen|즐겨찾기 안내 확인 표시;favIco|즐겨찾기 그림 사본;favBase|즐겨찾기 맞춤 기준|그룹웨어에 둔 목록과 맞출 때 씀;favSent|즐겨찾기 보낸 기록;hookLog|업무 변화 기록|밖에 알리거나 자동화가 읽는 최근 변화;hookSeen|업무 변화 알림 확인 표시;flowRecent|최근 연 업무;flowPins|빠른 이동 순서;lastView|마지막으로 본 화면;homeLayout|홈 화면 배치;nameBlind|이름 가리기 선택;outlookCache|날씨·뉴스 사본|지워도 다시 받음;outlookLocAsked|위치 확인 시각;outlookLoc|날씨 볼 위치;policyCmpTried|정책 주제 비교 시각;policyPast|지난 정책 자료|공개 자료의 이전 목록;policySnap|정책 주제별 건수 기록;policyBasket|정책 근거 모음|담아 둔 공개 자료;policyBasketTopic|정책 근거의 주제;policyInsight|정책 시사점 메모|내가 적은 내용;policyVisit|정책 동향 방문일;policyView|정책 동향 보기 설정;policyKeys|공공데이터 연결 키|정책 동향에서 내가 넣은 키;policySyncDirty|연결 키 맞춤 대기 표시;kpiPlans|KPI 계획서 연결;kpiSum|KPI 마감 요약;planAt|오늘 계획에 담은 날;docTitles|문서 제목 사본;doneMarks|완료 표시;doneLocal|이 PC의 완료 표시;tdTitleUndo|ToDo 제목 되돌리기 자료;tdDdayAutoSeen|ToDo D-day 자동 표시 기록;recruit|모집 선정 안내 명단|모집 정보와 신청자 명단(그 창에서 지움);expAuditIgnore|지출 점검 제외 표시;expAuditLast|지출 점검 이전 결과'.split(';').map(x => { const [k, label, note = ''] = x.split('|'); return [k, [label, note]]; }));
  function inventory() {
    const p = 'bwyfgw:wc:' + currentKey + ':';
    const rows = [];
    for (const k of LS.keys()) {
      if (!k.startsWith(p)) continue;
      const name = k.slice(p.length), v = LS.get(k) || '';
      rows.push({key: name, kb: Math.round(v.length * 2 / 102.4) / 10, label: (DATA_LABEL[name] || [name, ''])[0], note: (DATA_LABEL[name] || ['', ''])[1]});
    }
    // IndexedDB로 이동한 자료도 목록·삭제 대상에 포함한다.
    for (const name of IDB_KEYS) {
      if (rows.some(r => r.key === name)) continue;
      const v = idbMem.get(p + name);
      if (v !== undefined) { const raw = JSON.stringify(v); rows.push({key: name, kb: Math.round(raw.length * 2 / 102.4) / 10, label: (DATA_LABEL[name] || [name, ''])[0], note: (DATA_LABEL[name] || ['', ''])[1] + ' · 큰 자료 보관함'}); }
    }
    return rows.sort((a, b) => b.kb - a.kb);
  }
  function openDataCenter() {
    closeOverlay();
    S.paletteOpen = true;
    const inv = inventory(), total = inv.reduce((a, r) => a + r.kb, 0);
    const au = auditState();
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(760px,95vw);padding:22px 24px;max-height:88vh;overflow:auto" role="dialog" aria-label="데이터 관리">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <h2 class="u-m-0-0-4px u-fs-18px">데이터 관리</h2>
      ${govPlaces()}<p class="gd-cap">${allowed('aiAssistant') ? 'AI(Google Gemini·OpenAI ChatGPT·Anthropic Claude)와 구글 캘린더에는 연결·실행한 경우에만 보냅니다. ' : ''}새 버전·뉴스·날씨·공공데이터는 인터넷에서 받습니다.</p>
      <div class="box ${au.ok ? 'tip' : 'warn'} u-mb-10px">작업 기록 점검: <b>${au.ok ? '이상 없음' : '바뀌거나 빠진 기록이 있을 수 있음 (' + esc(au.reason || '') + ')'}</b>${au.legacy ? ` · 이전 버전 기록 ${au.legacy}건은 점검하지 않음` : ''}</div>
      <table class="u-w-100p u-border-collapse-collapse u-fs-13px"><tbody>
      ${inv.map(r => `<tr class="u-border-top-1px-solid-var-line"><td style="padding:6px 4px"><b>${esc(r.label)}</b>${r.note ? `<div class="muted u-fs-12px">${esc(r.note)}</div>` : ''}</td><td class="u-ta-right u-ws-nowrap">${r.kb}KB</td><td class="u-ta-right">${['patterns', 'macros', 'errors', 'routing', 'forms', 'weekly', 'flowSeen'].includes(r.key) ? `<button class="btn sm danger ghost" data-act="govDel" data-k="${esc(r.key)}">지우기</button>` : ''}</td></tr>`).join('')}
      </tbody></table>
      <div class="muted u-mt-6px">내 자료 합계 약 ${Math.round(total)}KB (대화 기록처럼 따로 저장한 큰 자료 포함, 어림값). 브라우저 기본 저장 공간 사용 ${(() => { let c = 0; try { for (const k of LS.indexKeys()) c += (LS.get(k) || '').length; } catch {} return `약 ${Math.min(100, Math.round(c / 52428.8))}%`; })()}</div>
      <div class="acts u-mt-12px"><button class="btn sm" data-act="cleanSynap">문서 미리보기 임시 자료 비우기</button><button class="btn sm" data-act="govExportAudit">작업 기록 내보내기</button><button class="btn sm" data-act="openDiag">진단 열기</button><button class="btn sm danger" data-act="resetAll">내 GW 비서 자료 전체 삭제</button></div>
      <div class="muted u-fs-12px u-mt-8px">공용 PC에서는 사용 후 위 버튼으로 모두 지워 주세요. 그룹웨어 비밀번호는 저장하지 않지만, 설정에 따라 연결한 AI의 키(Gemini·ChatGPT·Claude)가 이 브라우저에 저장될 수 있습니다.</div></div></div>`;
  }
  function govDel(k) {
    const lab = (DATA_LABEL[k] || [k])[0];
    if (!confirm(`“${lab}”${typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(lab), '을를').slice(-1) : '을(를)'} 지울까요? 되돌릴 수 없습니다.`)) return;
    store.del(k);
    if (k === 'weekly') S.weekly = ''; else if (k === 'errors') S.errors = []; else if (k === 'routing') S.routing = null; else if (k === 'forms') S.forms = null; else if (k === 'history') S.history = [];
    if (k === 'macros') toast('기록기 기록을 지웠습니다.'); else toast(`${lab}${typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(lab), '을를').slice(-1) : '을(를)'} 지웠습니다.`);
    openDataCenter();
  }
  function govExportAudit() {
    const list = store.get('actionHistory', []);
    const out = JSON.stringify({exportedAt: new Date().toISOString(), version: VERSION, integrity: auditState(), records: list}, null, 2);
    copyText(out);
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], {type: 'application/json'})); a.download = `GW 비서_감사기록_${new Date().toISOString().slice(0, 10)}.json`; a.click(); } catch {}
    toast('감사 기록을 복사하고 파일로 저장했습니다.');
  }

  // ---------- 진단 ----------
  function diagChecks() {
    const out = [];
    const add = (name, ok, detail, wait = false) => out.push({name, ok, detail, wait});
    add('GW 비서 버전', true, `${VERSION} (수집기 ${GW.version})`);
    add('관리자 정책', POLICY.enabled, POLICY.enabled ? `${POLICY.orgName || '기본 정책'} · 꺼진 기능 ${Object.entries(POLICY.features).filter(([, v]) => !v).map(([k]) => FEATURE_NAME[k]).join(', ') || '없음'}` : '관리자가 GW 비서를 끈 상태입니다');
    let ui = null; try { ui = JSON.parse(sessionStorage.getItem('userInfo') || 'null'); } catch {}
    add('로그인 세션', !!ui, ui ? '사용자 정보 확인됨' : '그룹웨어 로그인 정보를 조회하지 못했습니다');
    if (typeof extInfo === 'function') { const ex = extInfo(); if (ex.present) add('확장 프로그램', !ex.outdated, ex.outdated ? extOldMsg(ex.version) : `v${ex.version}`); }
    if (typeof aiUseSw === 'function' && aiUseSw() && !aiSwState.synced && aiSwState.lastError) add('AI 연결', false, aiSwErrMsg());
    if (typeof aiUseSw === 'function' && aiUseSw() && aiSwState.synced) add('AI 키 계정별 보관', !!aiSwState.perOwner, aiSwState.perOwner ? '계정마다 따로 보관됩니다' : '현재 연결된 확장이 계정별 키 보관을 지원하지 않는 것으로 응답했습니다. 이 브라우저의 확장 프로그램을 확인하고 새 버전으로 바꾸세요. 다른 계정에서 사용하기 전까지 키 공유 가능성에 주의하세요');
    add('사용자별 저장소', currentKey !== 'default', currentKey !== 'default' ? '사용자별로 분리되어 저장됩니다' : '사용자를 식별하지 못해 저장이 차단됩니다');
    let w = false, totalChars = 0; try { LS.set('bwyfgw:diag', '1'); LS.del('bwyfgw:diag'); w = true; for (const k of LS.indexKeys()) totalChars += (LS.get(k) || '').length; } catch {}
    add('브라우저 저장소', w && !S.storageError && totalChars < 4700000, w ? `쓰기 ${S.storageError ? '부분 실패' : '가능'} · 내 자료 ${Math.round(inventory().reduce((a, r) => a + r.kb, 0))}KB · 브라우저 전체 ${Math.round(totalChars / 1024)}K자 (${Math.min(100, Math.round(totalChars / 52428.8))}%)` : '저장할 수 없습니다(저장 공간 부족 또는 차단)');
    const pat = store.get('patterns', null), n = pat && pat.docs ? Object.keys(pat.docs).length : 0;
    add('기안 패턴 학습', true, n ? `${n}건 학습됨` : '아직 학습 전입니다(새로 만들기 → 결과보고를 열면 자동 학습)', !n);
    add('그룹웨어 자료 모양', !S.contract || S.contract.ok, !S.contract ? '아직 자료를 읽지 않았습니다' : S.contract.ok ? '읽은 자료의 제목·날짜·번호가 예전 모양 그대로입니다' : S.contract.issues.slice(0, 4).map(i => `${R.CONTRACT_AREA_LABEL[i.area] || i.area} ${i.where}: ${i.detail}`).join(' / '), !S.contract);
    if (typeof R.contractOdRows === 'function') for (const r of R.contractOdRows(S.contractOd)) add(`자료 모양 · ${r.label}`, r.state !== 'check', r.text, r.state === 'unread');
    const au = auditState();
    { const p = typeof R.perfSummary === 'function' ? R.perfSummary(store.get('perf', [])) : {n: 0}, sec = ms => (ms / 1000).toFixed(1) + '초'; add('조회 속도', !p.n || p.median < 8000, p.n ? `최근 ${p.n}회 · 중앙값 ${sec(p.median)} · 최대 ${sec(p.max)} · 마지막 ${sec(p.last)}${p.worst ? ` · 가장 느린 영역 ${p.worst[0]} ${sec(p.worst[1])}` : ''}${p.failRuns ? ` · 일부 영역 실패 ${p.failRuns}회` : ''}` : '아직 기록이 없습니다(읽을 때마다 걸린 시간만 남기며, 사용 기록을 끄면 남기지 않습니다)', !p.n); }
    add('작업 기록 점검', au.ok, au.ok ? `${au.checked}건 이상 없음` : `이상 감지: ${au.reason}`);
    add('그룹웨어 연결', true, `읽기 전용 ${GW.readOnlyEndpoints().length}개 + 사용자 동작 시 자원예약(/schres/rs121A06)·개인 ToDo(/kiss prj001A01·02·03·07)·알림 읽음 표시(/event/event02A03)`);
    const up = store.get('updateInfo', null);
    if (up && up.latest) { const c = R.compareVersions(up.latest, VERSION), back = typeof updBack === 'function' && updBack(up); add('최신 버전', c <= 0 && !back, back ? `지금 쓰는 v${VERSION}은 문제가 있어 거둬들인 버전입니다. 이전 버전 v${up.latest}이 배포 중입니다` : c > 0 ? `새 버전 ${up.latest} 이 있습니다` : '최신입니다'); }
    else add('최신 버전', !(up && up.err) || !allowed('updateCheck'), !allowed('updateCheck') ? '업데이트 확인이 관리자 설정으로 꺼져 있습니다' : up && up.err ? `확인하지 못함(${up.err})` : '아직 확인 전', true);
    const errs = store.get('errors', []);
    const fresh = errs.filter(e => Date.now() - e.at < 86400000).length, last = errs[errs.length - 1]; // 설정의 '확인이 필요합니다'와 같은 24시간 기준
    add('최근 오류', !fresh, errs.length ? `최근 24시간 ${fresh}건 · 과거 오류 기록 ${errs.length}건 (마지막: ${R.maskSensitive(last.where)} · ${Number.isFinite(new Date(last.at).getTime()) ? new Date(last.at).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul'}) + ' KST' : '시각 미확인'}). 현재 장애 여부는 별도 확인이 필요합니다` : '없음');
    return out;
  }
  function diagText(rows) {
    const errs = store.get('errors', []).slice(-10).map(e => `- ${new Date(e.at).toISOString()} ${e.where}: ${e.msg}${e.n ? ` (${e.n}회)` : ''}`).join('\n');
    return R.maskSensitive(`GW 비서 진단 보고서\n생성: ${new Date().toISOString()}\n버전: ${VERSION}\n브라우저: ${navigator.userAgent}\n\n` + rows.map(r => `[${r.ok ? r.wait ? '확인 전' : 'OK' : '확인필요'}] ${r.name}: ${r.detail}`).join('\n') + (errs ? `\n\n최근 오류\n${errs}` : ''));
  }
  // 진단 창은 먼저 그리고, 업데이트 확인 결과는 도착하면 갱신한다(접속이 느릴 때 빈 화면으로 기다리지 않게).
  async function openDiag() {
    closeOverlay();
    S.paletteOpen = true;
    drawDiag();
    const before = JSON.stringify(store.get('updateInfo', null));
    await checkUpdate(false);
    renderHead();
    if (S.paletteOpen && $('#overlay [aria-label="진단"]') && JSON.stringify(store.get('updateInfo', null)) !== before) { if (typeof overlayRedraw === 'function') overlayRedraw(overlayMark(), drawDiag); else drawDiag(); }
  }
  function drawDiag() {
    const rows = diagChecks(), bad = rows.filter(r => !r.ok), wait = rows.filter(r => r.ok && r.wait), good = rows.filter(r => r.ok && !r.wait);
    const list = l => l.map(r => `<li><b>${esc(r.name)}</b><span>${esc(r.detail)}</span></li>`).join('');
    const fold = (t, l) => l.length ? `<details><summary>${t} <b>${l.length}</b></summary><ul class="gd-diag">${list(l)}</ul></details>` : '';
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg gd" data-stop="1" role="dialog" aria-label="진단">
      <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
      <p class="gd-eye">진단</p><h2>${bad.length ? `확인할 것이 ${bad.length}건 있습니다` : '확인한 항목에 이상이 없습니다'}</h2>
      <div class="gd-bar" aria-hidden="true">${[...bad, ...good, ...wait].map(r => `<i class="${r.ok ? r.wait ? 'w' : '' : 'b'}"></i>`).join('')}</div>
      ${bad.length ? `<ul class="gd-diag bad">${list(bad)}</ul>` : ''}${fold('이상 없음', good)}${fold('아직 쓰지 않아 확인 전', wait)}
      <p class="gd-cap">문제가 생기면 보고서를 복사해 담당자에게 전달하세요. 이메일·전화번호·사번은 자동으로 가려집니다.</p>
      <div class="acts">${typeof updBack === 'function' && updBack(updKnown()) ? '<button class="btn primary" data-act="updateNow">이전 버전으로 지금 바꾸기</button>' : ''}<button class="btn primary" data-act="govCopyDiag">진단 보고서 복사</button><button class="btn" data-act="govUpdate">업데이트 다시 확인</button><button class="btn" data-act="openData">데이터 관리</button></div></div></div>`;
  }
  async function govUpdate() {
    // 누른 화면(업데이트 내역 또는 진단)을 그대로 다시 그린다.
    const fromLog = !!$('#overlay [aria-label="업데이트 내역"]');
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const i = await checkUpdate(true);
    renderHead(); renderNav();
    // 확인하지 못한 것을 "최신"이라고 말하지 않는다.
    if (!i) toast('업데이트 확인이 관리자 설정으로 꺼져 있어 확인하지 않았습니다.');
    else if (!i.latest) toast(`업데이트를 확인하지 못했습니다${i.err ? `(${i.err})` : ''}. 잠시 뒤 [업데이트 다시 확인]을 눌러 보세요.`);
    else if (typeof updBack === 'function' && updBack(i)) updBackNote(i.latest);
    else if (R.compareVersions(i.latest, VERSION) > 0) toast(`새 버전 v${i.latest} 이 있습니다. 업데이트 내역에서 \"지금 바꾸기\"를 누르면 바로 바뀝니다.`);
    else toast(`최신 버전입니다(v${VERSION}).`);
    const redraw = () => { if (fromLog) openChangelog(); else { closeOverlay(); S.paletteOpen = true; drawDiag(); } };
    if (typeof overlayRedraw === 'function') overlayRedraw(mark, redraw); else redraw();
  }

  // ---------- 최초 사용 안내 ----------
  // 비서가 어느 단계까지 하는지: [업무, 막대가 덮는 단계 수, 직접 누르는 단추]
  const NOTICE_STAGES = ['읽기', '작성', '저장', '결재창'];
  const NOTICE_STEPS = [['결재·메일·예산', 1, '결재·발송'], ['자원 예약', 2, '예약 확인'], ['기안 문서', 3, '상신'], ['지출결의·근태', 4, '상신']];
  function showNoticeIfNeeded(again) {
    if (!again && S.settings.noticeAck === NOTICE_VER) return false;
    S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal"><div class="dlg gd" data-stop="1" role="dialog" aria-label="사용 안내">
      <p class="gd-eye">GW 비서 처음 사용 안내</p><h2>준비는 비서가, 마지막 단추는 직접</h2>
      <p>결재문서를 대신 상신·결재하거나 메일을 대신 보내지 않습니다.</p>
      <div class="gd-lane"><b class="gd-who">비서가 준비</b><b class="gd-me">직접 할 일</b>${NOTICE_STAGES.map(t => `<i>${t}</i>`).join('')}${NOTICE_STEPS.map(([t, n, me]) => `<span>${t}</span><u role="img" aria-label="${NOTICE_STAGES[n - 1]}까지" style="--n:${n}"></u><em>${me}</em>`).join('')}</div>
      <p class="gd-cap">내용·금액·결재선은 직접 확인하세요. 안 읽은 메일은 열면 읽음으로 바뀝니다. 자원 예약은 확인하면 바로 등록되거나 승인 대기가 됩니다. 확인할 칸이 남은 기안과 계좌이체 지출결의는 중간에 멈춥니다.</p>
      <h3>내 자료가 저장되고 쓰이는 곳</h3>${govPlaces()}
      <div class="gd-foot"><span class="muted">${POLICY.orgName ? `배포 기관: ${esc(POLICY.orgName)} · ` : ''}공용 PC에서는 설정에서 내 자료를 지워 주세요.</span>${guideLink('')}<button class="btn primary" data-act="govAck">확인했습니다</button></div></div></div>`;
    return true;
  }
  // 처음 안내와 데이터 관리가 같은 말을 쓴다. AI 기능이 없는 설치본에는 AI 칸을 넣지 않는다.
  function govPlaces() {
    return `<ul class="gd-at"><li>${ic('side')}<b>이 브라우저</b><span>설정과 학습 자료. 학습한 결재문서는 ${POLICY.retentionDays}일 뒤 지워집니다.</span></li><li>${ic('doc')}<b>그룹웨어 개인 ToDo</b><span>할 일과 일부 완료 기록.</span></li>${allowed('aiAssistant') ? `<li>${ic('spark')}<b>연결한 AI 회사</b><span>연결하면 질문에 필요한 업무 정보를 보냅니다. 이름·연락처·계좌는 가리지만 완전하지 않습니다. 첨부 그림은 가리지 못해 보낼 때마다 묻습니다.</span></li>` : ''}</ul>`;
  }
  function govAck() { S.settings.noticeAck = NOTICE_VER; saveLocal(); closeOverlay(); }
