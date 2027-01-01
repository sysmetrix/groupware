// GW 비서 · 확장 프로그램 다리 (그룹웨어 화면의 GW 비서 <-> 확장 서비스 워커)
// 그룹웨어 화면의 GW 비서는 확장 API를 직접 쓸 수 없어서, 이 작은 중계 스크립트가 구글 일정 읽기와 AI 프록시 요청만 전달한다.
(function () {
  'use strict';
  if (window.top !== window) return;
  var root = document.documentElement;
  // 확장을 새로고침·업데이트하면 배경 작업(background.js)이 열린 탭에 새 다리를 넣는다. 가장 나중에 들어온 다리만 답하고
  // 연결이 끊긴 옛 다리는 조용히 빠진다(옛 다리가 먼저 'no-extension'으로 답해 새 다리의 답을 가리지 않게).
  var token = Math.random().toString(36).slice(2) + Date.now().toString(36);
  root.setAttribute('data-bwyfgw-bridge', token);
  root.setAttribute('data-bwyfgw-gcal', '1');
  root.setAttribute('data-bwyfgw-gcal-list', '1');
  root.setAttribute('data-bwyfgw-gcal-month', '1');
  root.setAttribute('data-bwyfgw-gcal-add', '1');
  root.setAttribute('data-bwyfgw-gcal-edit', '1');
  root.setAttribute('data-bwyfgw-ai', '1');
  root.setAttribute('data-bwyfgw-news', '1');
  root.setAttribute('data-bwyfgw-youth', '1');
  root.setAttribute('data-bwyfgw-polsrc', '1');
  root.setAttribute('data-bwyfgw-press', '1');
  root.setAttribute('data-bwyfgw-city', '1');
  root.setAttribute('data-bwyfgw-extconn', '1');
  root.setAttribute('data-bwyfgw-favtab', '1');
  root.setAttribute('data-bwyfgw-favwin', '1'); // v1.286 새 창으로 열기도 안다
  root.setAttribute('data-bwyfgw-favicon', '1');
  const monthClose = chrome.runtime.getManifest?.()?.content_scripts?.some(entry => entry.js?.includes('kpi.js'));
  if (monthClose) root.setAttribute('data-bwyfgw-kpi-review', '1');
  else root.removeAttribute?.('data-bwyfgw-kpi-review');
  // GW 비서 화면이 확장 판을 보고 "확장을 최신으로 바꿔 달라"고 알릴 수 있게 버전을 적어 둔다.
  try { var extVer = chrome.runtime.getManifest().version; if (typeof extVer === 'string' && /^\d+(\.\d+){0,3}$/.test(extVer)) root.setAttribute('data-bwyfgw-ext', extVer); } catch (e) { /* ignore */ }
  var icoBusy = false, icoAt = 0, icoVisits = 0, icoVisitAt = 0; // 즐겨찾기 아이콘 읽기: 한 번에 하나, 1초에 한 번. 방금 추가한 사이트 열어 보기는 기다리는 것까지 5개
  function isOwner() { try { return typeof root.getAttribute !== 'function' || root.getAttribute('data-bwyfgw-bridge') === token; } catch (e) { return true; } }
  async function openMonthClose(planNumber) {
    const id = 'bwyfgw-kpi-review-dialog';
    if (document.getElementById(id)) return;
    const reply = await chrome.runtime.sendMessage({type: 'month-close-open'});
    if (!isOwner() || !reply?.href?.startsWith(chrome.runtime.getURL('panel.html') + '?gw=') || document.getElementById(id)) return;
    const dialog = document.createElement('dialog');
    dialog.id = id;
    dialog.setAttribute('aria-label', 'KPI 월마감 검토함');
    const workcenter = document.getElementById('bwyfgw-workcenter')?.shadowRoot?.getElementById('wc');
    const look = () => workcenter?.classList.contains('dark') ? 'dark' : 'light';
    dialog.style.cssText = 'box-sizing:border-box;width:min(1220px,calc(100vw - 24px));height:min(900px,calc(100dvh - 24px));max-height:none;padding:0;border:1px solid var(--line2);border-radius:16px;overflow:hidden;background:var(--card);color:var(--fg);box-shadow:0 20px 64px #0005';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '검토함 닫기';
    close.style.cssText = 'display:block;margin:8px 12px 8px auto;padding:5px 12px;min-height:32px;border:1px solid var(--line2);border-radius:8px;background:var(--soft);color:var(--fg);cursor:pointer;font:600 13px system-ui';
    const frame = document.createElement('iframe');
    frame.title = 'KPI 월마감 검토함';
    const frameUrl = new URL(reply.href);
    frameUrl.searchParams.set('theme', look());
    if (typeof planNumber === 'string' && /^[\p{L}\p{N} ._()-]{2,60}$/u.test(planNumber)) {
      frameUrl.searchParams.set('plan', planNumber);
    }
    frame.src = frameUrl.href;
    frame.allow = 'clipboard-write';
    frame.style.cssText = 'display:block;width:100%;height:calc(100% - 48px);border:0';
    const syncLook = () => {
      const theme = look();
      dialog.style.colorScheme = theme;
      const styles = workcenter && getComputedStyle(workcenter);
      for (const name of ['--card', '--fg', '--line2', '--soft']) {
        dialog.style.setProperty(name, styles?.getPropertyValue(name) || '');
      }
      frame.contentWindow?.postMessage({type: 'month-close-theme', theme}, chrome.runtime.getURL('').replace(/\/$/, ''));
    };
    const observer = workcenter ? new MutationObserver(syncLook) : null;
    observer?.observe(workcenter, {attributes: true, attributeFilter: ['class']});
    frame.addEventListener('load', syncLook);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      observer?.disconnect();
      dialog.remove();
    }, {once: true});
    dialog.append(close, frame);
    document.body.append(dialog);
    syncLook();
    dialog.showModal();
  }
  var aiPorts = Object.create(null);
  var AI_OPS = Object.assign(Object.create(null), {status: 1, save: 1, setModel: 1, setPrimary: 1, clear: 1, request: 1, abort: 1, claimLegacy: 1, dropLegacy: 1});
  window.addEventListener('message', function onMsg(ev) {
    if (!isOwner()) { try { window.removeEventListener('message', onMsg); } catch (e) { /* ignore */ } return; }
    if (ev.source !== window || ev.origin !== location.origin) return;
    var m = ev.data;
    if (!m || typeof m.id !== 'string' || !m.id || m.id.length > 60) return;
    if (m.bwyfgw === 'kpi-review-open') {
      if (monthClose && navigator.userActivation?.isActive) {
        openMonthClose(m.planNumber).catch(() => {});
      }
      return;
    }
    // v1.284 KPI 마감 목록 읽기(개인 전체판만). 달만 넘기고, 주소·권한·응답 모양은 서비스 워커(worker.mjs)가 확인한다.
    if (m.bwyfgw === 'kpi-close-queue') {
      const answer = r => { if (isOwner()) window.postMessage({bwyfgw: 'kpi-close-reply', id: m.id, code: r && typeof r.code === 'string' ? r.code : '', data: (r && r.data) || null}, location.origin); };
      if (!monthClose) { answer({code: 'no-extension'}); return; }
      try { chrome.runtime.sendMessage({type: 'kpi-close-queue', month: Number.isInteger(m.month) ? m.month : null}).then(answer, () => answer({code: 'no-extension'})); } catch (e) { answer({code: 'no-extension'}); }
      return;
    }
    if (m.bwyfgw === 'gcal-read') {
      if (!Array.isArray(m.dates) || m.dates.length > 60) return;
      var finished = false;
      function reply(obj) { window.postMessage(Object.assign({bwyfgw: 'gcal-reply', id: m.id}, obj), location.origin); }
      function finish(obj) { if (finished) return; finished = true; reply(obj); }
      var dates = m.dates.filter(function (d) { return typeof d === 'string' && /^\d{8}$/.test(d); });
      var port;
      try { port = chrome.runtime.connect({name: 'gcal-read'}); } catch (e) { finish({type: 'result', ok: false, error: 'no-extension'}); return; }
      port.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object') return;
        if (r.type === 'progress') { if (!finished) reply({type: 'progress', done: +r.done || 0, total: +r.total || 0}); return; }
        if (r.type === 'result') { finish(r); try { port.disconnect(); } catch (e) { /* ignore */ } }
      });
      port.onDisconnect.addListener(function () { finish({type: 'result', ok: false, error: 'disconnected'}); });
      port.postMessage({dates: dates, careful: m.careful === true, want: typeof m.want === 'string' ? m.want.slice(0, 200) : ''});
      return;
    }
    // 내 구글 캘린더 목록(이름·ID·색) 읽기: 캘린더를 고르는 화면용. 읽기만 한다.
    if (m.bwyfgw === 'gcal-list') {
      var lDone = false;
      function lReply(obj) { if (lDone) return; lDone = true; window.postMessage(Object.assign({bwyfgw: 'gcal-reply', id: m.id}, obj), location.origin); }
      var lPort;
      try { lPort = chrome.runtime.connect({name: 'gcal-list'}); } catch (e) { lReply({type: 'result', ok: false, error: 'no-extension'}); return; }
      lPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object' || r.type !== 'result') return;
        lReply(r); try { lPort.disconnect(); } catch (e) { /* ignore */ }
      });
      lPort.onDisconnect.addListener(function () { lReply({type: 'result', ok: false, error: 'disconnected'}); });
      lPort.postMessage({want: typeof m.want === 'string' ? m.want.slice(0, 200) : ''});
      return;
    }
    // v1.281 구글 일정 저장: 사용자가 방금 누른 단추에서 온 요청만 받는다(다른 스크립트가 몰래 저장하지 못하게). 값은 서비스 워커가 다시 확인한다.
    // v1.285 있는 일정 읽기·고치기·지우기(gcal-edit)도 같은 규칙을 따른다.
    if (m.bwyfgw === 'gcal-add' || m.bwyfgw === 'gcal-edit') {
      var sDone = false;
      function sReply(obj) { if (sDone) return; if (obj.type === 'result') sDone = true; window.postMessage(Object.assign({bwyfgw: 'gcal-reply', id: m.id}, obj), location.origin); }
      if (!(navigator.userActivation && navigator.userActivation.isActive)) { sReply({type: 'result', ok: false, error: 'gesture'}); return; }
      var sPort;
      try { sPort = chrome.runtime.connect({name: m.bwyfgw}); } catch (e) { sReply({type: 'result', ok: false, error: 'no-extension'}); return; }
      sPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object') return;
        if (r.type === 'progress') { sReply({type: 'progress', step: String(r.step || '').slice(0, 10)}); return; }
        if (r.type === 'result') { sReply(r); try { sPort.disconnect(); } catch (e) { /* ignore */ } }
      });
      sPort.onDisconnect.addListener(function () { sReply({type: 'result', ok: false, error: 'disconnected'}); });
      sPort.postMessage(m.bwyfgw === 'gcal-edit' ? {op: m.op, eid: m.eid, want: m.want, one: m.one === true, form: m.form, changed: m.changed} : {title: m.title, dates: m.dates, details: m.details, location: m.location, cal: m.cal, want: m.want});
      return;
    }
    // v1.218 한 달 일정 읽기: 이 화면이 띄운 구글 창의 이름과 캘린더 수만 전하고, 그 창에서 읽은 일정 문장을 돌려받는다(읽기 전용).
    if (m.bwyfgw === 'gcal-month') {
      if (typeof m.name !== 'string' || !/^bwyfgw-[a-z0-9]{8,40}$/.test(m.name)) return;
      var gDone = false;
      function gReply(obj) { if (gDone) return; gDone = true; window.postMessage(Object.assign({bwyfgw: 'gcal-reply', id: m.id}, obj), location.origin); }
      var gPort;
      try { gPort = chrome.runtime.connect({name: 'gcal-month'}); } catch (e) { gReply({type: 'result', ok: false, error: 'no-extension'}); return; }
      gPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object' || r.type !== 'result') return;
        gReply(r); try { gPort.disconnect(); } catch (e) { /* ignore */ }
      });
      gPort.onDisconnect.addListener(function () { gReply({type: 'result', ok: false, error: 'disconnected'}); });
      gPort.postMessage({name: m.name, cals: Math.floor(Number(m.cals)) || 1});
      return;
    }
    // v1.178 외부 데이터 연결: 설정 > 외부 연결의 등록·시험·조회 요청을 확장에 그대로 중계한다(허용한 동작 이름만, 크기 제한). 키는 확장 안에만 있고 답에는 돌아오지 않는다.
    if (m.bwyfgw === 'ext-conn') {
      var XOPS = {list: 1, save: 1, remove: 1, test: 1, call: 1, openHub: 1};
      if (typeof m.op !== 'string' || !XOPS[m.op] || typeof m.owner !== 'string' || m.owner.length > 40) return;
      // 목록 읽기 말고는 사용자가 방금 누른 단추(사용자 동작)가 있을 때만 중계한다: 페이지 안의 다른 스크립트가 혼자 반복 호출하는 것을 막는다.
      if (m.op !== 'list' && !(typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.isActive)) { window.postMessage({bwyfgw: 'ext-conn-reply', id: m.id, type: 'result', ok: false, error: 'no-gesture'}, location.origin); return; }
      var xBody; try { xBody = JSON.stringify({op: m.op, owner: m.owner, id: typeof m.cid === 'string' ? m.cid.slice(0, 20) : undefined, conn: m.conn && typeof m.conn === 'object' ? m.conn : undefined, values: m.values && typeof m.values === 'object' ? m.values : undefined}); } catch (e) { return; }
      if (xBody.length > 8000) return;
      var xDone = false;
      function xReply(obj) { if (xDone) return; xDone = true; window.postMessage(Object.assign({bwyfgw: 'ext-conn-reply', id: m.id}, obj), location.origin); }
      var xPort;
      try { xPort = chrome.runtime.connect({name: 'ext-conn'}); } catch (e) { xReply({type: 'result', ok: false, error: 'no-extension'}); return; }
      xPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object' || r.type !== 'result') return;
        xReply(r); try { xPort.disconnect(); } catch (e) { /* ignore */ }
      });
      xPort.onDisconnect.addListener(function () { xReply({type: 'result', ok: false, error: 'disconnected'}); });
      xPort.postMessage(JSON.parse(xBody));
      return;
    }
    // v1.268 즐겨찾기 열기: 사용자가 방금 누른 http·https 주소만 확장에 전한다.
    if (m.bwyfgw === 'fav-open') {
      if (typeof m.url !== 'string' || m.url.length > 2000 || !/^https?:\/\//i.test(m.url)) return;
      if (!(typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.isActive)) { window.postMessage({bwyfgw: 'fav-reply', id: m.id, type: 'result', ok: false, error: 'no-gesture'}, location.origin); return; }
      var fDone = false;
      function fReply(obj) { if (fDone) return; fDone = true; window.postMessage(Object.assign({bwyfgw: 'fav-reply', id: m.id}, obj), location.origin); }
      var fPort;
      try { fPort = chrome.runtime.connect({name: 'fav-open'}); } catch (e) { fReply({type: 'result', ok: false, error: 'no-extension'}); return; }
      fPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object' || r.type !== 'result') return;
        fReply(r); try { fPort.disconnect(); } catch (e) { /* ignore */ }
      });
      fPort.onDisconnect.addListener(function () { fReply({type: 'result', ok: false, error: 'disconnected'}); });
      fPort.postMessage(m.win === true ? {url: m.url, win: true, w: Number(m.w) || 0, h: Number(m.h) || 0} : {url: m.url});
      return;
    }
    // v1.280 즐겨찾기 아이콘: 사용자가 방금 누른 때만 주소 목록을 확장에 전한다(다른 스크립트가 주소를 잔뜩 넣어 방문 여부를 캐기 어렵게).
    if (m.bwyfgw === 'fav-icons') {
      if (!Array.isArray(m.urls)) return;
      var iUrls = m.urls.filter(function (u) { return typeof u === 'string' && u.length <= 2000 && /^https?:\/\//i.test(u); }).slice(0, 30), iDone = false, iVisit = m.visit === true && iUrls.length === 1, iHeld = false;
      function iReply(obj) { if (iDone) return; iDone = true; if (iHeld) { if (iVisit) icoVisits--; else icoBusy = false; } window.postMessage(Object.assign({bwyfgw: 'fav-icons-reply', id: m.id}, obj), location.origin); }
      if (!(typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.isActive)) { iReply({ok: false, error: 'no-gesture'}); return; }
      if (iVisit ? icoVisits >= 5 || Date.now() - icoVisitAt < 1000 : icoBusy || Date.now() - icoAt < 1000) { iReply({ok: false, error: 'busy'}); return; }
      iHeld = true;
      if (iVisit) { icoVisits++; icoVisitAt = Date.now(); } else { icoBusy = true; icoAt = Date.now(); }
      var iPort;
      try { iPort = chrome.runtime.connect({name: 'fav-icons'}); } catch (e) { iReply({ok: false, error: 'no-extension'}); return; }
      iPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object' || r.type !== 'result') return;
        iReply(r); try { iPort.disconnect(); } catch (e) { /* ignore */ }
      });
      iPort.onDisconnect.addListener(function () { iReply({ok: false, error: 'disconnected'}); });
      iPort.postMessage(iVisit ? {visit: iUrls[0]} : {urls: iUrls});
      return;
    }
    // 홈 관련 뉴스: 검색어만 확장에 전하고 RSS 원문을 받아 돌려준다(읽기 전용).
    if (m.bwyfgw === 'news-read') {
      if (typeof m.query !== 'string' || !m.query || m.query.length > 120) return;
      var nDone = false;
      function nReply(obj) { if (nDone) return; nDone = true; window.postMessage(Object.assign({bwyfgw: 'news-reply', id: m.id}, obj), location.origin); }
      var nPort;
      try { nPort = chrome.runtime.connect({name: 'news-read'}); } catch (e) { nReply({type: 'result', ok: false, error: 'no-extension'}); return; }
      nPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object' || r.type !== 'result') return;
        nReply(r); try { nPort.disconnect(); } catch (e) { /* ignore */ }
      });
      nPort.onDisconnect.addListener(function () { nReply({type: 'result', ok: false, error: 'disconnected'}); });
      nPort.postMessage({query: m.query});
      return;
    }
    // 온통청년 청년정책: 인증키 모양만 확인해 확장에 전하고, 부천 거주자용으로 거른 목록을 돌려받는다(읽기 전용).
    if (m.bwyfgw === 'youth-read') {
      if (typeof m.key !== 'string' || !/^[0-9A-Za-z-]{20,64}$/.test(m.key)) return;
      var yDone = false;
      function yReply(obj) { if (yDone) return; yDone = true; window.postMessage(Object.assign({bwyfgw: 'youth-reply', id: m.id}, obj), location.origin); }
      var yPort;
      try { yPort = chrome.runtime.connect({name: 'youth-read'}); } catch (e) { yReply({type: 'result', ok: false, error: 'no-extension'}); return; }
      yPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object' || r.type !== 'result') return;
        yReply(r); try { yPort.disconnect(); } catch (e) { /* ignore */ }
      });
      yPort.onDisconnect.addListener(function () { yReply({type: 'result', ok: false, error: 'disconnected'}); });
      yPort.postMessage({key: m.key, test: !!m.test});
      return;
    }
    // 정책 동향 공개 자료(부처 입법예고·부처 보도자료·부천시의회 의안·보조금통합포털 공모·부천시 고시공고): 자료 이름과 낱말·대수·연도·공고 번호만 확인해 확장에 전하고, 필요한 칸만 남긴 목록을 돌려받는다(읽기 전용).
    if (m.bwyfgw === 'polsrc-read') {
      var pAsk = m.src === 'mnotice' || m.src === 'press' ? {src: m.src, word: m.word} : m.src === 'council' ? {src: 'council', th: m.th} : m.src === 'grant' ? {src: 'grant', year: m.year} : m.src === 'city' ? {src: 'city'} : m.src === 'citydoc' ? {src: 'citydoc', id: m.doc} : null;
      if (!pAsk) return;
      var pDone = false;
      function pReply(obj) { if (pDone) return; pDone = true; window.postMessage(Object.assign({bwyfgw: 'polsrc-reply', id: m.id}, obj), location.origin); }
      var pBad = 'word' in pAsk ? (typeof m.word !== 'string' || !/^[가-힣A-Za-z0-9· ]{1,20}$/.test(m.word)) && 'bad-word' : pAsk.src === 'council' ? !/^[1-9]\d?$/.test(String(m.th)) && 'bad-term' : pAsk.src === 'city' ? false : pAsk.src === 'citydoc' ? !/^\d{1,12}$/.test(String(m.doc)) && 'bad-id' : !/^20\d\d$/.test(String(m.year)) && 'bad-year';
      if (pBad) { pReply({type: 'result', ok: false, error: pBad}); return; }
      var pPort;
      try { pPort = chrome.runtime.connect({name: 'polsrc-read'}); } catch (e) { pReply({type: 'result', ok: false, error: 'no-extension'}); return; }
      pPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object' || r.type !== 'result') return;
        pReply(r); try { pPort.disconnect(); } catch (e) { /* ignore */ }
      });
      pPort.onDisconnect.addListener(function () { pReply({type: 'result', ok: false, error: 'disconnected'}); });
      pPort.postMessage(pAsk);
      return;
    }
    if (m.bwyfgw === 'ai-proxy') {
      if (typeof m.op !== 'string' || !AI_OPS[m.op]) return;
      if (m.op === 'abort') {
        var ap = aiPorts[m.id];
        if (ap) { delete aiPorts[m.id]; try { ap.disconnect(); } catch (e) { /* ignore */ } }
        return;
      }
      var done = false;
      function aiReply(obj) { window.postMessage(Object.assign({bwyfgw: 'ai-reply', id: m.id}, obj), location.origin); }
      function aiFinish(obj) { if (done) return; done = true; delete aiPorts[m.id]; aiReply(obj); }
      var aPort;
      if (aiPorts[m.id]) { try { aiPorts[m.id].disconnect(); } catch (e) { /* ignore */ } delete aiPorts[m.id]; }
      try { aPort = chrome.runtime.connect({name: 'ai-proxy'}); } catch (e) { aiFinish({type: 'result', ok: false, error: 'no-extension'}); return; }
      aiPorts[m.id] = aPort;
      aPort.onMessage.addListener(function (r) {
        if (!r || typeof r !== 'object') return;
        if (r.type === 'chunk') { if (!done) aiReply({type: 'chunk', text: String(r.text || '')}); return; }
        if (r.type === 'result') { aiFinish(r); try { aPort.disconnect(); } catch (e) { /* ignore */ } }
      });
      aPort.onDisconnect.addListener(function () { aiFinish({type: 'result', ok: false, error: 'disconnected'}); });
      var payload = {op: m.op};
      if (typeof m.owner === 'string') payload.owner = m.owner.slice(0, 40);
      // v1.79.0: 여러 회사 키 — 추가 연결(extra), 회사 지정(provider: gemini|openai|claude만)
      if (m.op === 'save') { payload.key = m.key; payload.model = m.model; payload.sessionOnly = m.sessionOnly === true; payload.extra = m.extra === true; }
      else if (m.op === 'setModel') { payload.model = m.model; if ((m.provider === 'gemini' || m.provider === 'openai' || m.provider === 'claude')) payload.provider = m.provider; }
      else if ((m.op === 'clear' || m.op === 'setPrimary') && (m.provider === 'gemini' || m.provider === 'openai' || m.provider === 'claude')) { payload.provider = m.provider; }
      else if (m.op === 'request') { payload.path = m.path; payload.body = m.body; payload.stream = m.stream === true; if (m.key) payload.key = m.key; }
      try { aPort.postMessage(payload); } catch (e) { aiFinish({type: 'result', ok: false, error: 'post-failed'}); try { aPort.disconnect(); } catch (e2) { /* ignore */ } }
    }
  });
  // v1.162: 자동 교체로 확장 파일이 새 판이 됐으면 확장이 스스로 새로고침하도록 배경 작업에 확인을 부탁한다(열릴 때 한 번, 이후 10분마다. 화면은 바꾸지 않는다).
  function selfCheck() { try { chrome.runtime.connect({name: 'self-check'}); } catch (e) { /* 확장이 끊겼으면 그만 */ } }
  if (typeof setInterval === 'function') {
    setTimeout(function () { if (isOwner()) selfCheck(); }, 5000);
    var selfTimer = setInterval(function () { if (!isOwner()) { clearInterval(selfTimer); return; } selfCheck(); }, 600000);
  }
})();
