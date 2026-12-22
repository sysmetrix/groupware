// GW 비서 · 설정 > 외부 연결 (v1.178). 읽기 전용 API 주소와 MCP 서버 주소를 등록·시험·조회한다.
// 키와 연결 목록은 확장(background.js)만 가진다. 이 화면은 이름·주소·'키 저장됨'만 받고, 키는 저장할 때 한 번 보낼 뿐 되돌려 받지 않는다.
// 호출은 읽기(GET)만이며, 비서가 부를 때는 확인 카드를 사용자가 직접 눌러야 한다(chat/tools-external.js). MCP 는 목록 보관과 도구 목록 시험(확장 설정 창)까지만 하고 도구를 실행하지 않는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const EXTC = {list: null, loading: false, err: '', edit: '', test: {}, busy: '', pubTab: 'dataGo', pub: {}, pubAt: 0, pubBusy: false, map: null};
  let xcDraft = null;
  const xcCapOk = () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-bwyfgw-extconn') === '1';
  const XC_ERR = {'no-extension': '확장이 응답하지 않습니다', disconnected: '확장 연결이 끊겼습니다', timeout: '시간이 지나도 응답이 없습니다', failed: '받지 못했습니다', 'no-owner': '로그인한 계정을 확인하지 못했습니다', 'no-storage': '확장 저장소를 쓸 수 없습니다',
    'bad-input': '이름과 공개 HTTPS 주소를 확인해 주세요(IP 주소·localhost·쿼리·#는 쓸 수 없습니다)', 'bad-auth': '키 이름을 확인해 주세요(영문·숫자·-_.)', 'bad-key': '키는 8자 이상, 보이는 영문·숫자·기호만 쓸 수 있습니다', 'need-key': '키 값을 입력해 주세요', 'bad-params': '매개변수 이름이 겹치거나 형식이 맞지 않습니다',
    'dup-name': '같은 이름의 연결이 이미 있습니다', 'too-many': '연결은 10개까지 둘 수 있습니다', 'not-found': '연결을 찾지 못했습니다', 'no-permission': '이 호스트의 접속 허용이 필요합니다. [허용]을 눌러 확장 설정 창에서 허용해 주세요', 'bad-param': '보내는 값이 너무 길거나 형식이 맞지 않습니다',
    'bad-type': '지원하지 않는 응답 형식입니다(JSON·XML·텍스트만)', 'too-big': '응답이 너무 큽니다', 'use-hub': 'MCP 는 확장 설정 창에서 시험합니다', 'not-api': 'API 연결만 조회할 수 있습니다', 'bad-op': '지원하지 않는 요청입니다', 'no-gesture': '단추를 직접 눌러 주세요', 'no-tabs': '확장 설정 창을 열지 못했습니다'};
  const xcErrText = e => { const s = String(e || ''); const m = /^http-(\d+)$/.exec(s); return m ? `서버가 ${m[1]} 오류를 돌려줬습니다${m[1] === '401' || m[1] === '403' ? '(키·권한 확인)' : ''}` : (XC_ERR[s] || '처리하지 못했습니다'); };
  // 확장에 요청을 보내고 답을 기다린다(같은 id 한 번). 끊긴 옛 다리의 'no-extension' 답은 잠시 미룬다.
  function xcAsk(op, payload = {}, ms = 20000) {
    return new Promise(resolve => {
      if (!xcCapOk()) { resolve({ok: false, error: 'no-extension'}); return; }
      const id = 'xc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      let timer, finished = false, tentative = null;
      const done = r => { if (finished) return; finished = true; clearTimeout(timer); window.removeEventListener('message', on); resolve(r); };
      const on = ev => {
        const m = ev.data;
        if (ev.source !== window || !m || m.bwyfgw !== 'ext-conn-reply' || m.id !== id || m.type !== 'result') return;
        if (m.error === 'no-extension' && !tentative) { tentative = m; setTimeout(() => done(tentative), 600); return; }
        done(m);
      };
      window.addEventListener('message', on);
      timer = setTimeout(() => done({ok: false, error: 'timeout'}), ms);
      window.postMessage({bwyfgw: 'ext-conn', id, op, owner: currentKey, ...payload}, location.origin);
    });
  }
  async function extConnList() { const r = await xcAsk('list'); if (r.ok) EXTC.list = r.list; return r; }
  const extConnCall = (cid, values) => xcAsk('call', {cid, values: values || {}}, 25000);
  function xcPaint() { xcReadForm(); const box = $('#extConnBox'); if (box) box.innerHTML = xcInner(); }
  async function extConnLoad() {
    extPubLoad();
    if (EXTC.loading) return;
    EXTC.loading = true; EXTC.err = ''; xcPaint();
    const r = await extConnList();
    EXTC.loading = false; if (!r.ok) EXTC.err = xcErrText(r.error);
    xcPaint();
  }
  // v1.182 자동으로 받는 공개 자료: 요약 · 출처별 탭 · 연결 지도(경로별 차선). 모두 R.outlookPublicMap 한 번의 계산(EXTC.map)에서 나온다.
  // 연결 지도는 경로마다 한 줄(차선)로 '기관 → 경로 → 화면'을 늘어놓아 한 화면에 들어오고, 줄이 엇갈리지 않아 그림을 따로 그리거나 크기를 재지 않는다.
  // 탭을 옮기거나 칩을 가리켜도 다시 계산하지 않고 강조 클래스만 바꾼다. 다시 계산하는 때는 구역을 열 때와 게시 파일 확인이 끝났을 때뿐이다.
  const XC_PUB_BASE = 'https://sysmetrix.github.io/groupware/', XC_PUB_FILES = ['policy-kyci.json', 'kyci/fac.json.gz'];
  const XC_LANE_ICON = {dataGo: 'doc', assembly: 'board', youth: 'spark', pub: 'inbox', direct: 'sun', ext: 'ext'};
  function xcAtText(at) {
    if (!at) return '';
    const d = new Date(at), n = new Date(), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return d.toDateString() === n.toDateString() ? hm : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
  }
  // 정책 동향 묶음(별도 파일로 나간 조각)을 부르지 않고, 이미 저장된 키 있음 여부와 받은 결과만 읽는다(키 값은 넘기지 않는다).
  function xcPolicyInput() {
    const k = store.get('policyKeys', {}) || {}, p = S.policy, has = v => typeof v === 'string' && v.trim().length > 0;
    return {keys: {dataGo: has(k.dataGo), assembly: has(k.assembly), youth: has(k.youth)}, cache: (p && p.cache) || store.get('policyCache', {}) || {}, err: (p && p.err) || {}, vote: !!(p && p.vote), demo: !!window.BWYFGW_DEMO};
  }
  function xcMapCompute() {
    const out = typeof outlookStatusInput === 'function' ? outlookStatusInput() : {};
    const at = k => typeof document !== 'undefined' && document.documentElement.getAttribute(k) === '1';
    EXTC.map = R.outlookPublicMap({...xcPolicyInput(), ...out, pub: EXTC.pub, ext: {youth: at('data-bwyfgw-youth'), news: at('data-bwyfgw-news')}});
    return EXTC.map;
  }
  const xcMap = () => EXTC.map || xcMapCompute();
  // 게시 파일(키 없이 받는 상담복지개발원·활동진흥원 자료)은 사이트에 있는지만 가볍게(HEAD) 확인하고, 30분 안에는 다시 확인하지 않는다.
  async function xcPubCheck() {
    if (window.BWYFGW_DEMO || EXTC.pubBusy || (EXTC.pubAt && Date.now() - EXTC.pubAt < 30 * 60000)) return;
    EXTC.pubBusy = true;
    await Promise.all(XC_PUB_FILES.map(async f => {
      const ac = typeof AbortController === 'function' ? new AbortController() : null, timer = ac ? setTimeout(() => ac.abort(), 8000) : 0;
      try {
        const r = await fetch(XC_PUB_BASE + f, {method: 'HEAD', cache: 'no-store', credentials: 'omit', signal: ac ? ac.signal : undefined});
        const lm = Date.parse(r.headers.get('last-modified') || '');
        EXTC.pub[f] = r.ok ? {ok: true, at: Number.isFinite(lm) ? lm : 0} : {ok: false, err: '응답 ' + r.status};
      } catch (e) { EXTC.pub[f] = {ok: false, err: e && e.name === 'AbortError' ? '시간 초과' : '받지 못함'}; } finally { if (timer) clearTimeout(timer); }
    }));
    EXTC.pubAt = Date.now(); EXTC.pubBusy = false; xcPubPaint();
  }
  function xcItemNote(i) {
    if (i.state === 'err' || i.state === 'warn') return (i.error || '받지 못했습니다') + (i.at ? ' · 마지막 성공 ' + xcAtText(i.at) : '');
    if (i.state === 'off') return '키가 없어 받지 않음';
    if (i.state === 'demo') return '예시 자료';
    if (i.path === 'pub') return i.state === 'idle' ? '게시 파일 확인 중' : '게시 파일 확인됨' + (i.at ? ' · 사이트 갱신 ' + xcAtText(i.at) : '');
    if (i.onDemand) return '검색할 때만 받음';
    return i.at ? xcAtText(i.at) + ' 받음' : '아직 받지 않음';
  }
  // 요약: 탭 상태를 네 묶음으로 세어 한 줄로 보인다.
  function xcSummaryHtml(tabs) {
    const n = f => tabs.filter(t => f(t.state)).length;
    const pill = (cls, label, c) => (c ? `<span class="xc-pill st-${cls}"><i class="xc-dot" aria-hidden="true"></i>${label} <b>${c}</b></span>` : '');
    const all = [pill('ok', '연결됨', n(s => s === 'ok')), pill('warn', '확인 필요', n(s => s === 'warn' || s === 'err')), pill('off', '연결 안 됨', n(s => s === 'off')), pill('idle', '받기 전', n(s => s === 'idle')), pill('demo', '예시', n(s => s === 'demo'))].join('');
    return `<div class="xc-sum" role="group" aria-label="연결 요약">${all}<span class="muted xc-sum-t">출처 ${tabs.length}곳</span></div>`;
  }
  function xcTabsHtml() {
    const m = xcMap(), tabs = m.tabs;
    if (!tabs.some(t => t.id === EXTC.pubTab)) EXTC.pubTab = tabs[0].id;
    const cur = tabs.find(t => t.id === EXTC.pubTab);
    const strip = tabs.map((t, n) => `${n && tabs[n - 1].kind !== t.kind ? '<span class="xc-sep" role="presentation"></span>' : ''}<button type="button" role="tab" id="xcTab-${t.id}" class="xc-tab st-${t.state}" aria-selected="${t.id === cur.id}" aria-controls="xcPanel" tabindex="${t.id === cur.id ? 0 : -1}" data-act="extConnPubTab" data-v="${t.id}" title="${esc(t.name)} · ${esc(t.label)}"><i class="xc-dot" aria-hidden="true"></i><span class="xc-tn">${esc(t.short)}</span><span class="xc-ts">${esc(t.label)}</span></button>`).join('');
    const items = cur.items.map(i => `<li class="xc-it st-${i.state}"><div class="xc-it-h"><i class="xc-dot" aria-hidden="true"></i><b class="xc-in">${esc(i.name)}</b><span class="xc-note-r">${esc(xcItemNote(i))}</span></div><div class="xc-ip muted">${esc(i.orgNames.join(' · '))} <span aria-hidden="true">→</span> ${esc(i.pathName)}</div><div class="xc-is">${i.screenViews.map(s => `<button type="button" class="xc-scr" data-act="extConnShow" data-v="${esc(s.id)}">${esc(s.name)}</button>`).join('')}</div></li>`).join('');
    const keyPath = cur.items.find(i => i.keyed);
    const acts = keyPath && cur.state !== 'demo' ? `<button class="btn sm${cur.state === 'off' ? ' primary' : ''}" data-act="polConnEdit" data-v="${esc(keyPath.path)}">${cur.state === 'off' ? ic('plus') + '키 넣기' : '키 바꾸기'}</button>` : '';
    const when = cur.at ? `<span class="muted">마지막 받음 ${esc(xcAtText(cur.at))}</span>` : '';
    const hint = cur.hint ? `<p class="xc-hint" role="status">${esc(cur.hint)}</p>` : '';
    return `<div class="xc-tabs" role="tablist" aria-label="자동으로 받는 공개 자료" data-pubtabs>${strip}</div>
      <div class="xc-panel" role="tabpanel" id="xcPanel" aria-labelledby="xcTab-${cur.id}"><div class="xc-ph"><b>${esc(cur.name)}</b><span class="chip xc-chip st-${cur.state}">${esc(cur.label)}</span>${when}<span class="xc-acts">${acts}</span></div>
      <p class="muted xc-gv">${esc(cur.gives)}</p><p class="muted xc-gv">주소: ${esc(cur.host)}</p>${hint}
      <ul class="xc-items" aria-label="${esc(cur.name)} 자료별 상태">${items}</ul></div>`;
  }
  function xcMapHtml() {
    const m = xcMap();
    const chip = (n, label, act, v) => `<button type="button" class="xc-nd st-${n.state}" data-ds="${n.ds.join(',')}" data-act="${act}" data-v="${esc(v)}" aria-label="${esc(n.name)}, ${esc(n.label)}" title="${esc(n.name)} · ${esc(n.label)}"><i class="xc-dot" aria-hidden="true"></i>${esc(label)}</button>`;
    const lane = l => `<div class="xc-lane st-${l.state}" data-ds="${l.ds.join(',')}"><div class="xc-grp xc-orgs" role="group" aria-label="${esc(l.name)}로 들어오는 기관">${l.orgs.map(o => chip(o, o.short, 'extConnPubTab', o.tab)).join('')}</div><span class="xc-ln" aria-hidden="true"></span>
      <button type="button" class="xc-hub st-${l.state}" data-ds="${l.ds.join(',')}" data-act="extConnPubTab" data-v="${esc(l.tab)}" aria-label="${esc(l.name)}, ${esc(l.label)}" title="${esc(l.name)} · ${esc(l.label)}"><span class="xc-hi">${ic(XC_LANE_ICON[l.id] || 'doc')}</span><span class="xc-hn">${esc(l.name)}</span><span class="xc-hs"><i class="xc-dot" aria-hidden="true"></i>${esc(l.label)}</span></button><span class="xc-ln" aria-hidden="true"></span>
      <div class="xc-grp xc-scrs" role="group" aria-label="${esc(l.name)}로 채워지는 화면">${l.screens.map(s => chip(s, s.chip, 'extConnShow', s.id)).join('')}</div></div>`;
    return `<div class="xc-lh" aria-hidden="true"><span>출처 기관</span><span></span><span>연결 경로</span><span></span><span>보이는 화면</span></div>${m.lanes.map(lane).join('')}`;
  }
  function xcPubInner() {
    return `<div id="xcSumBox">${xcSummaryHtml(xcMap().tabs)}</div><div class="xc-mapcap muted">칩을 가리키거나 키보드로 옮기면 이어진 기관·경로·화면이 강조됩니다. 기관·경로를 누르면 그 탭이, 화면을 누르면 그 화면이 열립니다.</div><div id="xcMap" class="xc-mapbox">${xcMapHtml()}</div><div id="xcTabsBox">${xcTabsHtml()}</div>`;
  }
  // 강조: ids 는 자료 id 목록. 이 자료와 이어진 차선·칩만 진하게 하고 나머지는 흐리게 한다(다시 그리지 않는다).
  function xcMapFocus(ids) {
    const box = $('#xcMap'); if (!box) return;
    const set = new Set(ids || []), on = el => set.size > 0 && el.dataset.ds.split(',').some(d => set.has(d));
    box.classList.toggle('has-hl', set.size > 0);
    box.querySelectorAll('.xc-lane,.xc-nd,.xc-hub').forEach(el => el.classList.toggle('hl', on(el)));
  }
  // 고른 탭의 차선에만 .sel 을 달아 둔다(좁은 폭에서는 이 차선만 펼친다. 가리키기 강조(.hl)와 따로 두어 마우스를 움직여도 펼침이 흔들리지 않는다).
  function xcMapSel() { const box = $('#xcMap'); if (!box) return; const set = new Set(xcTabDs()); box.querySelectorAll('.xc-lane').forEach(l => l.classList.toggle('sel', l.dataset.ds.split(',').some(d => set.has(d)))); }
  const xcTabDs = () => { const t = xcMap().tabs.find(x => x.id === EXTC.pubTab); return t ? t.ds : []; };
  // 칩 위에 올리거나 초점이 가면 그 칩, 벗어나면 고른 탭 기준으로 강조한다.
  function xcMapBind() {
    const box = $('#xcMap'); if (!box) return;
    const on = e => { const n = e.target.closest && e.target.closest('.xc-nd,.xc-hub'); xcMapFocus(n ? n.dataset.ds.split(',') : xcTabDs()); };
    box.addEventListener('pointerover', on); box.addEventListener('focusin', on); box.addEventListener('pointerleave', () => xcMapFocus(xcTabDs())); box.addEventListener('focusout', e => { if (!box.contains(e.relatedTarget)) xcMapFocus(xcTabDs()); });
    xcMapFocus(xcTabDs()); xcMapSel();
  }
  // 자료가 바뀌었을 때(구역을 열 때·게시 파일 확인 뒤): 다시 계산해 요약·탭·연결 지도를 함께 그린다.
  function xcPubPaint() {
    xcMapCompute();
    const box = $('#extPubBox'); if (box) { box.innerHTML = xcPubInner(); xcMapBind(); }
    for (const s of root.querySelectorAll('.xc-fold-sum')) s.innerHTML = xcFoldSum();
  }
  // 탭만 옮길 때: 계산·연결 지도는 그대로 두고 탭 부분과 강조만 바꾼다.
  function extConnPubTab(id) {
    if (typeof id === 'string') EXTC.pubTab = id;
    const tb = $('#xcTabsBox'); if (tb) tb.innerHTML = xcTabsHtml(); else xcPubPaint();
    xcMapFocus(xcTabDs()); xcMapSel();
    const t = $('#xcTab-' + EXTC.pubTab); if (t) t.focus();
  }
  function extConnShow(id) {
    const s = xcMap().screens.find(x => x.id === id); if (!s) return;
    closeOverlay();
    if (!go(s.view)) return;
    // 정책 동향은 '자료' 모드(library)에서 탭을 고른다. 청소년 시설·인증 탭은 청소년 주제에서만 있어 그 주제로 맞춘다. 인구 현황은 지역·인구 모드다.
    // 정책 동향 조각은 화면을 처음 열 때 따로 받아 오므로, 처리기가 생길 때까지 잠깐(최대 약 3초) 기다렸다가 한 번만 부른다.
    if (s.view !== 'policy') return;
    let tries = 0;
    const run = () => {
      const H = typeof HOME_ACTS === 'object' ? HOME_ACTS : null;
      if (!H || typeof H.polNarrGo !== 'function') { if (++tries < 25) setTimeout(run, 120); return; }
      if (['facility', 'cert'].includes(s.tab) && typeof H.polTopic === 'function') H.polTopic(null, 'youth');
      H.polNarrGo(null, s.tab ? 'library|' + s.tab : 'local||pop');
    };
    setTimeout(run, 0);
  }
  const xcRow = (title, help, ctl, wide) => `<div class="si${wide ? ' wide' : ''}"><div class="si-t"><b>${title}</b>${help ? `<span class="muted">${help}</span>` : ''}</div>${ctl ? `<div class="si-c">${ctl}</div>` : ''}</div>`;
  function xcConnRow(c) {
    const t = EXTC.test[c.id], api = c.kind === 'api';
    const chips = [`<span class="chip">${api ? 'API' : 'MCP'}</span>`, api && c.authIn !== 'none' ? `<span class="chip">${c.hasKey ? '키 저장됨' : '키 없음'}</span>` : '', api ? `<span class="chip${c.perm ? '' : ' warn'}">${c.perm ? '접속 허용됨' : '접속 허용 필요'}</span>` : ''].join(' ');
    const askLine = api && c.askParams.length ? `<div class="muted">비서가 채울 수 있는 값: ${c.askParams.map(esc).join(', ')}</div>` : '';
    const res = t ? `<div class="muted" role="status">${t.ok ? '시험 성공' : '시험 실패'} · ${esc(t.text)}</div>${t.preview ? `<pre class="xc-pre">${esc(t.preview)}</pre>` : ''}` : '';
    const acts = `<div class="acts">${api && !c.perm ? `<button class="btn sm" data-act="extConnAllow" data-v="${esc(c.id)}">허용</button>` : ''}<button class="btn sm" data-act="extConnTest" data-v="${esc(c.id)}"${EXTC.busy === c.id ? ' disabled' : ''}>${api ? (EXTC.busy === c.id ? '시험 중…' : '연결 시험') : 'MCP 도구 목록 시험'}</button><button class="btn sm ghost" data-act="extConnEdit" data-v="${esc(c.id)}">수정</button><button class="btn sm ghost" data-act="extConnDel" data-v="${esc(c.id)}">삭제</button></div>`;
    return xcRow(`${esc(c.name)} ${chips}`, `${esc(c.host)}${esc(new URL(c.url).pathname === '/' ? '' : new URL(c.url).pathname)}`, `${askLine}${acts}${res}`, true);
  }
  function xcForm() {
    const d = xcDraft; if (!d) return '';
    const api = d.kind === 'api', edit = !!d.id;
    return `<div class="si wide" id="xcForm"><div class="si-t"><b>${edit ? '연결 수정' : '새 연결 추가'}</b><span class="muted">읽기(GET)만 합니다. 키는 확장 안에만 저장되고 화면에는 다시 보이지 않습니다.</span></div><div class="si-c xc-form">
      <div class="att-choices set-seg" role="radiogroup" aria-label="연결 종류"><label class="att-choice"><input type="radio" name="xcKindR" ${api ? 'checked' : ''} data-act="extConnKind" data-v="api"${edit ? ' disabled' : ''}><span>API(읽기)</span></label><label class="att-choice"><input type="radio" name="xcKindR" ${api ? '' : 'checked'} data-act="extConnKind" data-v="mcp"${edit ? ' disabled' : ''}><span>MCP 서버(목록만)</span></label></div>
      <label class="muted">이름 <input class="inp" id="xcName" maxlength="30" value="${esc(d.name)}" placeholder="예: 공공데이터 청소년 통계" autocomplete="off"></label>
      <label class="muted">${api ? '요청 주소(쿼리 없이 경로까지)' : 'MCP 서버 주소(Streamable HTTP)'} <input class="inp" id="xcUrl" maxlength="300" value="${esc(d.url)}" placeholder="${api ? '공개 HTTPS 주소. 예) apis.data.go.kr 의 서비스 경로' : '공개 HTTPS 주소. 인증이 필요한 서버는 지원하지 않습니다'}" autocomplete="off" spellcheck="false"></label>
      ${api ? `<div class="acts u-ai-center"><label class="muted">키 방식 <select class="f" id="xcAuthIn" aria-label="키 방식"><option value="none"${d.authIn === 'none' ? ' selected' : ''}>키 없음</option><option value="query"${d.authIn === 'query' ? ' selected' : ''}>주소 뒤 매개변수</option><option value="header"${d.authIn === 'header' ? ' selected' : ''}>헤더</option></select></label>
      <label class="muted">키 이름 <input class="inp" id="xcAuthName" maxlength="40" value="${esc(d.authName)}" placeholder="serviceKey / Authorization / X-API-Key" autocomplete="off" style="width:160px"></label></div>
      <label class="muted">키 값 ${edit && d.hasKey ? '(비워 두면 저장된 키를 그대로 씁니다)' : ''} <input class="inp" id="xcKey" type="password" maxlength="300" value="${esc(d.key)}" autocomplete="new-password" data-1p-ignore data-lpignore="true" spellcheck="false" placeholder="헤더는 Bearer 등 앞 글자까지 함께"></label>
      ${edit && d.hasKey ? `<label class="muted"><input type="checkbox" id="xcKeyClear"${d.keyClear ? ' checked' : ''}> 저장된 키 지우기</label>` : ''}
      <label class="muted">고정 매개변수(한 줄에 이름=값 · 키는 여기에 적지 마세요) <textarea class="inp" id="xcParams" rows="3" maxlength="900" placeholder="type=json&#10;numOfRows=20">${esc(d.params)}</textarea></label>
      <label class="muted">비서가 채울 수 있는 매개변수 이름(쉼표로 구분, 최대 6개) <input class="inp" id="xcAsk" maxlength="200" value="${esc(d.ask)}" placeholder="예: q, pageNo" autocomplete="off"></label>` : '<div class="muted">MCP 서버는 주소만 보관하고, 확장 설정 창에서 도구 목록을 확인합니다. 도구 실행·인증·비서 연결은 아직 지원하지 않습니다.</div>'}
      <div class="acts"><button class="btn sm primary" data-act="extConnSave">${edit ? '수정 저장' : '저장'}</button><button class="btn sm ghost" data-act="extConnCancel">취소</button></div></div></div>`;
  }
  function xcInner() {
    if (!xcCapOk()) return xcRow('확장 프로그램', '외부 연결은 확장 프로그램(GW 비서 도우미)이 대신 받아 옵니다.', '<span class="muted">이 기능을 쓰려면 확장 파일을 최신으로 바꾼 뒤 chrome://extensions 에서 GW 비서를 새로고침하고 그룹웨어를 F5 하세요.</span>', true);
    const list = EXTC.list || [];
    const body = EXTC.err ? `<div class="box warn" role="alert">${esc(EXTC.err)} <button class="btn sm" data-act="extConnReload">다시 시도</button></div>`
      : EXTC.list === null ? '<div class="muted">불러오는 중…</div>'
      : list.length ? list.map(xcConnRow).join('') : '<div class="muted">등록한 연결이 없습니다. 아래 [연결 추가]로 공공데이터 API 등을 등록하세요.</div>';
    return `${xcRow('내가 등록한 연결', '비서에게 “○○ 연결로 조회해 줘”라고 하면 확인 카드를 만들고, 직접 누를 때만 요청합니다.', `<div class="acts"><button class="btn sm" data-act="extConnNew"${EXTC.list === null || list.length >= 10 ? ' disabled' : ''}>${ic('plus')}연결 추가</button><button class="btn sm ghost" data-act="extConnReload">새로 고침</button></div>`)}${body}${xcForm()}`;
  }
  const xcFoldSum = () => { const tabs = xcMap().tabs, n = f => tabs.filter(t => f.includes(t.state)).length, bad = n(['warn', 'err']); return n(['demo']) ? '예시 자료' : `출처 ${tabs.length}곳 중 ${n(['ok'])}곳 연결됨${bad ? ` · <em>확인 필요 ${bad}곳</em>` : ''}`; };
  // 정책 동향의 [데이터 연결] 창에 들어가는 '자료별 받은 상태'. 창을 그린 뒤 extPubLoad 로 최신 상태를 채운다.
  function extPubFold() { xcMapCompute(); return `<details class="xc-fold"${EXTC.pubOpen ? ' open' : ''}><summary data-act="extConnFold"><b>자료별 받은 상태</b><span class="muted xc-fold-sum">${xcFoldSum()}</span></summary><div id="extPubBox">${xcPubInner()}</div></details>`; }
  function extPubLoad() { xcPubPaint(); xcPubCheck(); }
  function extConnSection() {
    if (typeof allowed === 'function' && !allowed('externalConn')) return '';
    const gcal = !!(S.settings && S.settings.gcal && S.settings.gcal.email);
    // 자동으로 받는 자료의 자세한 상태는 정책 동향의 [데이터 연결] 창(extPubFold)에 있고, 여기에는 요약만 둔다.
    xcMapCompute();
    return `<section aria-label="연결" id="set-conn"><h2>연결</h2><div class="set">${xcRow('구글 일정', gcal ? '연결됨. 그룹웨어 일정과 견주고 빠진 일정을 올릴 수 있습니다.' : '아직 연동하지 않았습니다.', '<button class="btn sm" data-act="view" data-v="gsync">구글 연동 열기</button>')}
${xcRow('정책 동향·홈 자료', `공공데이터·국회·날씨·뉴스를 자동으로 받습니다. <span class="xc-fold-sum">${xcFoldSum()}</span>`, '<button class="btn sm" data-act="polConnOpen">데이터 연결 열기</button>')}
<h3 class="xc-h">API · MCP 연결</h3><div id="extConnBox">${xcInner()}</div><div class="xc-note muted">모든 요청은 읽기만 하며, 받은 글과 키는 그룹웨어 자료와 따로 보관하고 외부 AI에 보내지 않습니다. 주소만으로는 서버가 안전한지 알 수 없으니 믿을 수 있는 공공·재단 서버만 등록하세요.</div></div></section>`;
  }
  // 화면을 다시 그려도 펼친 상태를 지킨다(누르는 순간에는 아직 바뀌기 전 상태다).
  function extConnFold(el) { EXTC.pubOpen = !el.parentElement.open; }
  function xcReadForm() {
    if (!xcDraft) return;
    const v = id => { const el = $('#' + id); return el ? el.value : null; };
    const set = (k, id) => { const x = v(id); if (x !== null) xcDraft[k] = x; };
    set('name', 'xcName'); set('url', 'xcUrl'); set('authIn', 'xcAuthIn'); set('authName', 'xcAuthName'); set('key', 'xcKey'); set('params', 'xcParams'); set('ask', 'xcAsk');
    const kc = $('#xcKeyClear'); if (kc) xcDraft.keyClear = !!kc.checked;
  }
  function extConnNew() { xcDraft = {id: '', kind: 'api', name: '', url: '', authIn: 'none', authName: '', key: '', hasKey: false, keyClear: false, params: '', ask: ''}; xcPaint(); const n = $('#xcName'); if (n) n.focus(); }
  function extConnEdit(id) {
    const c = (EXTC.list || []).find(x => x.id === id); if (!c) return;
    xcDraft = {id: c.id, kind: c.kind, name: c.name, url: c.url, authIn: c.authIn, authName: c.authName, key: '', hasKey: c.hasKey, keyClear: false, params: c.params.map(p => p.k + '=' + p.v).join('\n'), ask: c.askParams.join(', ')};
    xcPaint(); const n = $('#xcName'); if (n) n.focus();
  }
  function extConnKind(kind) { xcReadForm(); if (xcDraft && !xcDraft.id) { xcDraft.kind = kind === 'mcp' ? 'mcp' : 'api'; xcPaint(); } }
  function extConnCancel() { xcDraft = null; xcPaint(); }
  async function extConnSave() {
    xcReadForm(); const d = xcDraft; if (!d) return;
    const params = [];
    for (const ln of String(d.params || '').split(/\r?\n/)) {
      const t = ln.trim(); if (!t) continue;
      const i = t.indexOf('=');
      if (i < 1) { toast('고정 매개변수는 ‘이름=값’을 한 줄에 하나씩 적어 주세요.'); return; }
      params.push({k: t.slice(0, i).trim(), v: t.slice(i + 1).trim()});
    }
    const ask = String(d.ask || '').split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
    const conn = {id: d.id || undefined, kind: d.kind, name: d.name.trim(), url: d.url.trim(), authIn: d.kind === 'api' ? d.authIn : 'none', authName: d.authName.trim(), key: d.key, keyClear: !!d.keyClear, params, askParams: ask};
    const r = await xcAsk('save', {conn});
    if (!r.ok) { toast(xcErrText(r.error)); return; }
    EXTC.list = r.list; xcDraft = null; delete EXTC.test[r.savedId];
    xcPaint();
    const c = r.list.find(x => x.id === r.savedId);
    toast(c && c.kind === 'api' && !c.perm ? '저장했습니다. [허용]을 눌러 이 서버 접속을 허용해 주세요.' : '연결을 저장했습니다.');
  }
  async function extConnDel(id, el) {
    const c = (EXTC.list || []).find(x => x.id === id); if (!c) return;
    if (!(await cAct(el, '연결 삭제', `“${c.name}” 연결과 저장된 키를 지웁니다. 서버 접속 권한은 Chrome 확장 프로그램 설정에서 따로 해제할 수 있습니다. 계속할까요?`, '삭제', true))) return;
    const r = await xcAsk('remove', {cid: id});
    if (!r.ok) { toast(xcErrText(r.error)); return; }
    EXTC.list = r.list; delete EXTC.test[id]; xcPaint(); toast('연결을 삭제했습니다.');
  }
  async function extConnTest(id) {
    const c = (EXTC.list || []).find(x => x.id === id); if (!c) return;
    if (c.kind === 'mcp') { const r = await xcAsk('openHub', {cid: id}); if (!r.ok) toast(xcErrText(r.error)); return; }
    EXTC.busy = id; xcPaint();
    const r = await xcAsk('test', {cid: id});
    EXTC.busy = '';
    EXTC.test[id] = r.ok ? {ok: true, text: `응답 ${r.status} · ${r.kind === 'json' ? 'JSON' : r.kind === 'xml' ? 'XML' : '텍스트'} · ${Math.round((r.bytes || 0) / 1024 * 10) / 10}KB`, preview: String(r.preview || '').replace(/\s+/g, ' ').slice(0, 300)} : {ok: false, text: xcErrText(r.error), preview: ''};
    xcPaint();
  }
  async function extConnAllow(id) { const r = await xcAsk('openHub', {cid: id}); if (!r.ok) toast(xcErrText(r.error)); else toast('열린 확장 설정 창에서 [이 호스트 접근 허용]을 눌러 주세요. 허용한 뒤 여기서 [새로 고침]을 누르세요.'); }
