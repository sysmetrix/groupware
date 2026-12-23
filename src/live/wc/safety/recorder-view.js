// GW 비서 · 반복 작업 기록기의 화면 (목록 · 기록 막대 · 고치기 · 실행 준비 · 실행 막대)
// 기록·실행 엔진은 safety/recorder.js, 순수 판정은 src/live/recorder-model.mjs 에 있다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const macroLoad = () => { const m = store.get('macros', []); return (Array.isArray(m) ? m : []).filter(x => x && Array.isArray(x.steps)).map((x, i) => (x.id ? x : {...x, id: 'old' + i})); };
  const macroSave = m => store.set('macros', m);
  // 예전 판에서 저장한 기록에 민감한 값이 남아 있으면 읽을 때 지우고 다시 저장한다.
  function macroFind(id) { const ms = macroLoad(), m = ms.find(x => x.id === id) || null; if (m && R.rcScrub(m).length) macroSave(ms); return m; }
  // 다시 읽어 같아야 저장된 것이다. 로그인 사용자를 모르면(default) store.set 이 저장을 막는다.
  function macroPut(m) {
    R.rcScrub(m); // 민감한 값은 어떤 길로 와도 저장하지 않는다
    const ms = macroLoad(), i = ms.findIndex(x => x.id === m.id);
    if (i < 0) ms.unshift(m); else ms[i] = m;
    macroSave(ms);
    return JSON.stringify(macroFind(m.id)) === JSON.stringify(m);
  }
  const recSaveFail = () => (currentKey === 'default' ? '로그인 사용자를 확인하지 못해 저장하지 못했습니다. 이 탭을 닫지 않는 동안 보관합니다.' : '이 브라우저에 저장하지 못했습니다. 이 탭을 닫지 않는 동안 보관합니다.');
  const recFrameDocNow = () => { const f = $('#frame iframe'); try { const d = f && f.contentDocument; if (d && AUTO.running) installGuard(d.defaultView); return d; } catch { return null; } };
  const recFrameReady = () => { const d = recFrameDocNow(); try { return !!(d && d.body && d.readyState === 'complete' && d.location.href !== 'about:blank'); } catch { return false; } };
  // 지금 처리 창의 화면. 특정 문서·메일이 아니라 양식·메뉴로 연 화면만 주소를 남겨 다시 열 수 있게 한다.
  function recScreenNow() {
    if (!S.pane.url || !recFrameDocNow()) return null;
    let at = ''; try { at = recFrameDocNow().location.href.replace(/^[^#]*/, '').split('?')[0]; } catch {}
    return {at, title: rNorm(($('#paneName') || {}).textContent).slice(0, 80) || '그룹웨어 화면', url: S.pane.url, again: !!(S.sel && S.sel.type === 'frame')};
  }
  const recWhen = t => new Date(t).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false});
  const recNames = m => [...new Set(m.steps.filter(s => s.type === 'confirm' && s.nextAction).map(s => R.rcTargetName(s.nextAction)).filter(Boolean))];
  // vars 를 주면(실행 중) 실제로 들어갈 값을, 아니면 물어볼 이름을 보여 준다. 저장하지 않는 값은 실행 중에도 가린다.
  function recValueText(s, vars) { const v = R.rcVarOf(s.value), t = R.rcStepText(s).value; if (!v) return t; if (!vars) return `실행할 때 입력: ${v}`; if (s.secret) return '••••'; const o = s.options && s.options.find(x => x[0] === vars[v]); return o ? o[1] || o[0] : vars[v] || '빈 값'; }
  const recStepHtml = (s, vars) => { const t = R.rcStepText(s), v = recValueText(s, vars); return `${esc(t.what)}${v ? ` <span class="rec-v">${esc(v.length > 60 ? v.slice(0, 60) + '…' : v)}</span>` : ''}${t.ask ? ' <span class="rec-ask">실행 전 확인</span>' : ''}`; };
  let recorder = null, player = null, pendingRecording = null, recTimer = null, recScreen = null, recDraft = null, recRun = null;

  // 처리 창이 열려 있으면 그룹웨어 화면 바로 위에 붙이고(가리지 않는다), 닫혀 있으면 아래에 띄운다.
  function recDock(id, label) {
    let el = root.querySelector('#' + id);
    const pane = $('#pane'), frame = pane && !pane.hidden && $('#frame');
    if (!el) { el = document.createElement('div'); el.id = id; el.dataset.stop = '1'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', label); }
    el.className = 'rec-dock' + (frame ? '' : ' float');
    if (frame ? el.nextElementSibling !== frame : el.parentElement !== wcEl) { if (frame) pane.insertBefore(el, frame); else wcEl.append(el); }
    return el;
  }

  // 막대의 글자와 단추를 따로 바꾼다. 통째로 다시 그리면 누르는 순간 단추가 새것으로 바뀌어 [중지]·[마치기] 클릭이 사라진다.
  function recLine(el, title, now, role, btns) {
    if (!el.querySelector('.rec-line')) el.innerHTML = '<div class="rec-line"><b></b><span class="rec-now"></span><span class="rec-btns"></span></div>';
    const b = el.querySelector('.rec-line > b'), t = el.querySelector('.rec-now');
    if (b.className !== title.cls) b.className = title.cls;
    if (b.textContent !== title.text) b.textContent = title.text;
    if (t.getAttribute('role') !== role) t.setAttribute('role', role);
    recSet(t, now); recSet(el.querySelector('.rec-btns'), btns);
  }
  const recHtmlOf = new WeakMap();
  function recSet(el, html) { if (recHtmlOf.get(el) === html) return; recHtmlOf.set(el, html); el.innerHTML = html; }

  // ---------- 기록 ----------
  function updateRecBar() {
    if (!recorder) { const bar = root.querySelector('#recbar'); if (bar) bar.remove(); return; }
    const bar = recDock('recbar', '작업 기록'), n = recorder.count(), last = recorder.last(), off = recorder.paused(), gone = !recFrameDocNow(), moved = !gone && !!recScreen && S.pane.url !== recScreen.url;
    const msg = gone ? '처리 창이 닫혀 기록을 멈췄습니다' : moved ? '다른 화면이 열려 기록을 멈췄습니다' : off ? '일시정지: 지금 하는 동작은 기록하지 않습니다' : n ? '' : '평소처럼 작업하세요. 누르고 입력한 것이 차례로 기록됩니다';
    bar.classList.add('steady');
    recLine(bar, {cls: `rec-live${off ? ' off' : ''}`, text: off ? '기록 멈춤' : '기록 중'}, `${n ? `${n}단계 · ` : ''}${msg ? esc(msg) : recStepHtml(last)}`, 'status', `${n ? '<button class="btn sm ghost" data-act="recDrop" title="기록에서만 뺍니다. 화면에 넣은 값은 그대로 있습니다">마지막 단계 빼기</button>' : ''}${gone || moved ? '' : `<button class="btn sm" data-act="recPause">${off ? '이어서 기록' : '일시정지'}</button>`}<button class="btn sm primary" data-act="recStop">${n ? '마치기' : '그만두기'}</button>`);
  }
  function recStart() {
    if (gated('recorder') || recorder || player) return;
    if (pendingRecording) { toast('저장하지 않은 기록을 먼저 저장하거나 버려 주세요.'); openRecorder(); return; }
    if (!recFrameDocNow()) { openRecorder(); return; }
    closeOverlay();
    recScreen = recScreenNow();
    let tooMany = false;
    recorder = createRecorder({getRootDocs: () => { const x = recFrameDocNow(); return x ? [x] : []; }, onStep: () => { updateRecBar(); if (recorder && !tooMany && recorder.count() >= R.RC_MAX_STEPS) { tooMany = true; setTimeout(() => { toast(`${R.RC_MAX_STEPS}단계까지만 기록할 수 있어 여기서 마쳤습니다.`); recStop(); }, 0); } }});
    recorder.start();
    // 처리 창에서 다른 화면을 열거나 닫아도 따라간다.
    let seen = null;
    clearInterval(recTimer);
    recTimer = setInterval(() => {
      if (!recorder) { clearInterval(recTimer); return; }
      const d = recFrameDocNow();
      if ((!d || (recScreen && S.pane.url !== recScreen.url)) && !recorder.paused()) recorder.pause();
      if (d && d !== seen) { seen = d; recorder.rescan(); }
      updateRecBar();
    }, 500);
    updateRecBar();
  }
  async function recOpenStart(url, title) {
    if (gated('recorder')) return;
    closeOverlay();
    if (!openUrl(url, {title})) return;
    const mine = S.pane.url;
    if (!(await waitFor(recFrameReady, 20000, 200))) { toast('화면이 아직 열리지 않아 기록을 시작하지 못했습니다. 화면이 나오면 처리 창 위쪽의 [기록기]를 눌러 주세요.'); return; }
    if (S.pane.url === mine && !recorder) recStart();
  }
  function recPause() { if (!recorder) return; if (recorder.paused()) recorder.resume(); else recorder.pause(); updateRecBar(); }
  function recDrop() { if (recorder && recorder.drop()) updateRecBar(); }
  function recStop() {
    if (!recorder) return;
    const raw = recorder.stop();
    recorder = null; clearInterval(recTimer); updateRecBar();
    if (!raw.length) { toast('기록한 동작이 없어 저장하지 않았습니다.'); return; }
    const {steps, hidden} = R.rcFinish(raw), now = Date.now(), names = new Set(macroLoad().map(m => m.name));
    const base = (recScreen && recScreen.title) || `기록 ${recWhen(now)}`;
    let name = base; for (let i = 2; names.has(name); i++) name = `${base} ${i}`;
    pendingRecording = {version: '1.1', id: 'm' + now.toString(36), name, createdAt: now, screen: recScreen ? {title: recScreen.title, url: recScreen.again ? recScreen.url : '', at: recScreen.at} : null, vars: {}, steps};
    recEdit('', hidden);
  }

  // ---------- 목록 ----------
  function recShow(label, cls, html) {
    if (!$('#overlay .rec-dialog')) closeOverlay(); // 다른 창·메뉴에서 왔으면 그 창을 정리한다
    S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg rec-dialog ${cls}" data-stop="1" role="dialog" aria-label="${esc(label)}"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>${html}</div></div>`;
  }
  // 새로 기록할 때 고르는 화면: 최근에 많이 쓴 양식 셋과 늘 쓰는 화면.
  function recScreens() {
    const forms = ((S.forms && S.forms.list) || []).filter(f => f && f.url && f.count && f.isStandalone !== false).slice(0, 3).map(f => ({title: `새 기안: ${f.name}`, url: f.url}));
    return [...forms, {title: '결재작성', url: GW.links.route(GW.routes.draft)}, {title: '근태신청', url: GW.links.route(GW.routes.attendanceRequest)}, {title: '결의서입력', url: GW.links.route(GW.routes.expenseEntry)}, {title: '새 메일 쓰기', url: GW.links.compose('plain')}];
  }
  function openRecorder() {
    if (gated('recorder')) return;
    if (recorder) { toast('기록 중입니다. 먼저 [마치기]를 눌러 주세요.'); return; }
    if (player) { toast('실행 중입니다. 먼저 [중지]를 눌러 주세요.'); return; }
    const now = recScreenNow(), same = m => now && ['same', 'title'].includes(R.rcScreenState(m.screen, now));
    const ms = macroLoad().sort((a, b) => (same(b) ? 1 : 0) - (same(a) ? 1 : 0) || ((b.last && b.last.at) || b.createdAt || 0) - ((a.last && a.last.at) || a.createdAt || 0));
    const row = m => { const v = R.rcVars(m.steps).length, l = m.last; return `<li><div class="rec-i"><b>${esc(m.name)}</b><span>${[m.screen && m.screen.title && m.screen.title !== m.name ? esc(m.screen.title) : '', `${m.steps.length}단계`, v ? `입력할 값 ${v}개` : '', l ? `${esc(recWhen(l.at))} ${l.left ? `‘${esc(l.left)}’ 앞까지 실행함` : l.ok ? '실행함' : `<em>${Number(l.step) || 1}단계에서 멈춤</em>`}` : '아직 실행 안 함'].filter(Boolean).join(' · ')}</span></div><button class="btn sm ghost" data-act="recEdit" data-id="${esc(m.id)}" aria-label="${esc(m.name)} 고치기">고치기</button><button class="btn sm" data-act="recPrep" data-id="${esc(m.id)}" aria-label="${esc(m.name)} 실행">${ic('play')}실행</button></li>`; };
    const fresh = now
      ? `<p class="rec-p">지금 처리 창에 열린 화면은 <b>${esc(now.title)}</b>입니다.</p><button class="btn primary" data-act="recStart"${pendingRecording ? ' disabled' : ''}>이 화면에서 기록 시작</button>`
      : `<p class="rec-p">화면을 고르면 처리 창에 열고 바로 기록을 시작합니다.</p><div class="rec-screens">${recScreens().map(x => `<button class="btn" data-act="recOpenStart" data-url="${esc(x.url)}" data-title="${esc(x.title)}"${pendingRecording ? ' disabled' : ''}>${esc(x.title)}</button>`).join('')}</div><p class="rec-note">다른 화면은 먼저 연 다음, 처리 창 위쪽의 [기록기]를 누르세요.</p>`;
    recShow('반복 작업 기록기', 'rec-home', `<h2>반복 작업 기록기</h2>
      ${pendingRecording ? `<div class="rec-msg warn"><span>저장하지 않은 기록이 있습니다(${pendingRecording.steps.length}단계). 이 탭을 닫거나 새로 고치면 사라집니다.</span><button class="btn sm primary" data-act="recEdit" data-id="">이어서 저장</button><button class="btn sm ghost" data-act="recDiscard">버리기</button></div>` : ''}
      ${ms.length ? `<section><div class="rec-h"><h3>저장한 작업 ${ms.length}개</h3><button class="btn sm ghost" data-act="recImport">파일 가져오기</button></div>${ms.length > 6 ? '<input class="inp rec-q" id="recQ" type="search" placeholder="이름이나 화면으로 찾기" aria-label="저장한 작업 찾기">' : ''}<ul class="rec-list">${ms.map(row).join('')}</ul><p class="rec-note" id="recNone" hidden>찾는 작업이 없습니다.</p></section>` : ''}
      <section><div class="rec-h"><h3>새로 기록</h3>${ms.length ? '' : '<button class="btn sm ghost" data-act="recImport">파일 가져오기</button>'}</div>${fresh}</section>
      <p class="rec-note rec-foot">비밀번호는 기록하지 않고, 주민등록번호·카드번호·계좌번호로 보이는 값은 저장하지 않습니다. 그 밖에 입력한 값은 이 브라우저에만 저장됩니다.</p>`);
    const q = $('#recQ');
    if (q) q.addEventListener('input', () => { const k = q.value.replace(/\s+/g, '').toLowerCase(); let n = 0; root.querySelectorAll('.rec-list li').forEach(li => { const hit = li.querySelector('.rec-i').textContent.replace(/\s+/g, '').toLowerCase().includes(k); li.hidden = !hit; if (hit) n++; }); $('#recNone').hidden = !!n; });
  }
  // 명령 찾기에 넣을 줄: 기록기와 저장한 작업.
  function recCommands() { return allowed('recorder') ? [{label: '반복 작업 기록기', run: () => openRecorder(), words: '매크로 기록 녹화 재생 자동 입력'}, ...macroLoad().slice(0, 30).map(m => ({label: `작업 실행: ${m.name}`, run: () => recPrep(m.id), words: '반복 작업 기록 재생'}))] : []; }
  async function recDiscard() {
    if (!pendingRecording) return;
    const n = pendingRecording.steps.length;
    if (await askConfirm('기록 버리기', `저장하지 않은 ${n}단계 기록을 버릴까요? 되돌릴 수 없습니다.`, '버리기', true)) { pendingRecording = null; recDraft = null; toast('기록을 버렸습니다.'); }
    openRecorder();
  }

  // ---------- 검토·고치기 ----------
  function recEdit(id, hidden = []) {
    const m = id ? macroFind(id) : pendingRecording;
    if (!m) { openRecorder(); return; }
    recDraft = {m, isNew: !id, hidden, undo: null};
    recEditDraw();
    if (!id) {
      const ov = $('#overlay'), obs = new MutationObserver(() => { if (ov.querySelector('#recName')) return; obs.disconnect(); if (pendingRecording && !ov.firstElementChild) toast('저장하지 않은 기록을 보관하고 있습니다. 기록기를 열면 이어서 저장할 수 있습니다.'); });
      obs.observe(ov, {childList: true});
      setTimeout(() => { const i = $('#recName'); if (i) { i.focus(); i.select(); } }, 80);
    }
  }
  function recField(s, k) {
    if (!(s.type === 'type' || (s.type === 'select' && s.options && s.options.length))) return '';
    const v = R.rcVarOf(s.value), val = String(s.value ?? '');
    const box = v ? `<input class="inp" data-rec="name" value="${esc(v)}" maxlength="30" aria-label="${k + 1}단계를 실행할 때 물어볼 이름">`
      : s.type === 'select' ? `<select class="inp" data-rec="value" aria-label="${k + 1}단계에서 고를 값">${s.options.map(o => `<option value="${esc(o[0])}"${o[0] === s.value ? ' selected' : ''}>${esc(o[1] || o[0])}</option>`).join('')}</select>`
      : /\n/.test(val) || val.length > 60 ? `<textarea class="inp" data-rec="value" rows="3" aria-label="${k + 1}단계에서 넣을 값">${esc(val)}</textarea>`
      : `<input class="inp" data-rec="value" value="${esc(val)}" aria-label="${k + 1}단계에서 넣을 값">`;
    return `<div class="rec-f"><span class="rec-k">${v ? '물어볼 이름' : '넣을 값'}</span>${box}<label class="rec-tg"><input type="checkbox" data-rec="ask"${v ? ' checked' : ''}${s.secret ? ' disabled' : ''}>${s.secret ? '저장하지 않고 실행할 때 입력' : '실행할 때 입력'}</label></div>`;
  }
  function recEditDraw(focus = '') {
    const {m, isNew, hidden, undo} = recDraft, at = $('#overlay .rec-edit'), top = at ? at.scrollTop : 0;
    recShow(isNew ? '기록 저장' : '작업 고치기', 'rec-edit', `<h2>${isNew ? '기록 저장' : '작업 고치기'}</h2>
      ${hidden.length ? `<div class="rec-msg"><span>${esc(hidden.join('·'))}로 보이는 값은 저장하지 않습니다. 실행할 때마다 입력합니다.</span></div>` : ''}
      <label class="rec-name">이름<input class="inp" id="recName" value="${esc(m.name)}" maxlength="60" autocomplete="off"></label>
      <div class="rec-h"><h3>${m.steps.length}단계${m.screen && m.screen.title ? ` · ${esc(m.screen.title)}` : ''}</h3><span class="rec-note" id="recSaved" role="status"></span></div>
      ${undo ? `<div class="rec-msg" role="status"><span>${undo.k + 1}단계를 뺐습니다.</span><button class="btn sm" data-act="recStepBack">되돌리기</button></div>` : ''}
      <ol class="rec-steps">${m.steps.map((s, k) => { const t = R.rcStepText(s), f = recField(s, k); return `<li data-k="${k}"><span class="rec-n">${k + 1}</span><div class="rec-w"><div>${f ? esc(t.what) : recStepHtml(s)}</div>${f}</div><button class="btn sm icon ghost" data-act="recStepDel" data-s="${k}" aria-label="${k + 1}단계 빼기" title="이 단계 빼기">${ic('x')}</button></li>`; }).join('')}</ol>
      <div class="rec-acts">${isNew ? '<button class="btn ghost" data-act="recDiscard">버리기</button><span></span><button class="btn primary" data-act="recSave">저장</button>'
        : `<button class="btn ghost danger" data-act="recDel" data-id="${esc(m.id)}">삭제</button><button class="btn ghost" data-act="recExport" data-id="${esc(m.id)}">파일로 내보내기</button><span></span><button class="btn" data-act="openRec">목록으로</button><button class="btn primary" data-act="recPrep" data-id="${esc(m.id)}"${m.steps.length ? '' : ' disabled'}>${ic('play')}실행</button>`}</div>`);
    const dlg = $('#overlay .rec-edit');
    dlg.scrollTop = top;
    dlg.addEventListener('change', recEditChange);
    if (focus) dlg.querySelector(focus)?.focus({preventScroll: true});
  }
  // 저장한 작업은 고치는 대로 저장하고, 새 기록은 [저장]을 누를 때까지 화면에만 둔다.
  function recKeep() {
    const first = $('#overlay').firstElementChild; if (first) first.dataset.touched = '';
    if (recDraft.isNew) return true;
    const ok = macroPut(recDraft.m), el = $('#recSaved');
    if (ok) { if (el) el.textContent = '저장했습니다'; return true; }
    // 저장이 막히면 고친 내용을 '저장하지 않은 기록'으로 들고 있는다. 예전 저장본이 실행되거나 고친 것이 사라지지 않게.
    if (!pendingRecording) { pendingRecording = recDraft.m; recDraft.isNew = true; recEditDraw(); toast(recSaveFail()); }
    else toast('저장하지 못했습니다. 보관 중인 다른 기록을 먼저 저장하거나 버린 뒤 다시 고쳐 주세요.');
    return false;
  }
  function recEditChange(e) {
    const t = e.target, m = recDraft && recDraft.m;
    if (!m) return;
    if (t.id === 'recName') { const v = rNorm(t.value).slice(0, 60); if (v) m.name = v; else t.value = m.name; recKeep(); return; }
    const li = t.closest('[data-k]'), s = li && m.steps[+li.dataset.k], kind = t.dataset.rec;
    if (!s || !kind) return;
    m.vars = m.vars || {};
    const used = n => R.rcVars(m.steps).some(v => v.name === n), sel = `[data-k="${li.dataset.k}"] `;
    if (kind === 'value') {
      s.value = t.value;
      if (s.type === 'select') s.label = rNorm((s.options.find(o => o[0] === t.value) || [])[1] || t.value);
      const sec = R.rcSecretKind(s);
      if (sec) { s.value = ''; s.value = `{{${R.rcVarName(m.steps, s, sec)}}}`; s.secret = true; recDraft.hidden = [...new Set([...recDraft.hidden, sec])]; recEditDraw(sel + '.inp'); }
    } else if (kind === 'name') {
      const old = R.rcVarOf(s.value), name = R.rcVarClean(t.value);
      if (!name) { t.value = old; return; }
      s.value = `{{${name}}}`; t.value = name;
      if (name !== old) { if (!s.secret && old in m.vars && !(name in m.vars)) m.vars[name] = m.vars[old]; if (!used(old)) delete m.vars[old]; }
    } else if (kind === 'ask') {
      if (t.checked) { const name = R.rcVarName(m.steps, s); m.vars[name] = s.value; s.value = `{{${name}}}`; }
      else { const old = R.rcVarOf(s.value); s.value = String(m.vars[old] ?? ''); if (s.type === 'select') s.label = rNorm((s.options.find(o => o[0] === s.value) || [])[1] || s.value); if (!used(old)) delete m.vars[old]; }
      recEditDraw(sel + '[data-rec="ask"]');
    }
    recKeep();
  }
  function recStepDel(k) { const m = recDraft && recDraft.m; if (!m || !m.steps[k]) return; recDraft.undo = {k, s: m.steps.splice(k, 1)[0]}; recEditDraw('[data-act="recStepBack"]'); recKeep(); }
  function recStepBack() { const u = recDraft && recDraft.undo; if (!u) return; recDraft.m.steps.splice(u.k, 0, u.s); recDraft.undo = null; recEditDraw(`[data-k="${u.k}"] [data-act="recStepDel"]`); recKeep(); }
  function recSave() {
    const m = pendingRecording;
    if (!m) return;
    if (!m.steps.length) { toast('남은 단계가 없습니다.'); return; }
    const v = rNorm(($('#recName') || {}).value).slice(0, 60); if (v) m.name = v;
    if (!macroPut(m)) { toast(recSaveFail()); return; }
    pendingRecording = null; recDraft = null;
    openRecorder();
    toast(`저장했습니다: ${m.name}`);
  }
  async function recDel(id) {
    const m = macroFind(id);
    if (!m) return;
    if (!(await askConfirm('작업 삭제', `‘${m.name}’ 기록을 삭제할까요? 되돌릴 수 없습니다.`, '삭제', true))) { recEdit(id); return; }
    macroSave(macroLoad().filter(x => x.id !== id));
    openRecorder();
    toast(macroFind(id) ? '삭제하지 못했습니다.' : '삭제했습니다.');
  }
  function recExport(id) {
    const m = macroFind(id);
    if (!m) return;
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([R.rcExport(m)], {type: 'application/json'})); a.download = `${m.name.replace(/[\\/:*?"<>|]/g, '_')}.macro.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      toast('파일로 내려받습니다. 고정해 둔 입력값이 파일에 들어 있으니 전달하기 전에 확인하세요.');
    } catch (e) { toast('내보내지 못했습니다: ' + e.message); }
  }
  function recImport() {
    recShow('작업 파일 가져오기', 'rec-import', `<h2>작업 파일 가져오기</h2><p class="rec-p">기록기에서 내보낸 파일(.macro.json)을 고르세요. 가져온 단계는 실행하기 전에 한 번 살펴보세요.</p>
      <input type="file" id="recFile" accept=".json,application/json" hidden><button class="btn primary" id="recPick">파일 고르기</button>
      <details><summary>내용을 붙여 넣어 가져오기</summary><textarea class="inp" id="recText" rows="6" aria-label="내보낸 내용"></textarea><button class="btn" data-act="recImportText">가져오기</button></details>
      <p class="rec-err" id="recErr" role="alert"></p><div class="rec-acts"><span></span><button class="btn" data-act="openRec">목록으로</button></div>`);
    const f = $('#recFile');
    $('#recPick').addEventListener('click', () => f.click());
    f.addEventListener('change', async () => { const x = f.files && f.files[0]; if (!x) return; try { recImportDo(x.size > R.RC_MAX_CHARS * 4 ? 'x'.repeat(R.RC_MAX_CHARS + 1) : await x.text()); } catch (e) { $('#recErr').textContent = '파일을 읽지 못했습니다: ' + e.message; } f.value = ''; });
  }
  function recImportDo(text) {
    let m; try { m = R.rcImport(text); } catch (e) { const el = $('#recErr'); if (el) el.textContent = `가져오지 못했습니다. ${e.message}.`; return; }
    m = {...m, id: 'm' + Date.now().toString(36), createdAt: Date.now()};
    if (!macroPut(m)) { const el = $('#recErr'); if (el) el.textContent = recSaveFail().split('. ')[0] + '.'; return; }
    recEdit(m.id);
    toast(`가져왔습니다: ${m.name}`);
  }

  // ---------- 실행 준비 ----------
  function recPrep(id) {
    if (gated('recorder')) return;
    if (recorder || player) { openRecorder(); return; }
    const m = macroFind(id);
    if (!m) { toast('작업을 찾지 못했습니다.'); openRecorder(); return; }
    const now = recScreenNow(), st = R.rcScreenState(m.screen, now), was = m.screen && m.screen.title ? m.screen.title : '', can = !!(m.screen && m.screen.url), vars = R.rcVars(m.steps), stop = recNames(m);
    const line = {same: `<div class="rec-msg ok"><span>기록한 화면이 열려 있습니다: ${esc(was)}</span></div>`,
      title: `<div class="rec-msg"><span>이름이 같은 화면이 열려 있습니다: ${esc(was)}. 기록할 때와 같은 양식인지 확인하세요.</span></div>`,
      unknown: now ? `<div class="rec-msg"><span>지금 열린 화면: ${esc(now.title)}. 기록할 때와 같은 화면인지 확인하세요.</span></div>` : '',
      other: now ? `<div class="rec-msg warn"><span>기록한 화면은 ‘${esc(was)}’, 지금 열린 화면은 ‘${esc(now.title)}’입니다. 화면이 다르면 중간에 멈추거나 다른 자리가 눌릴 수 있습니다.</span>${can ? `<button class="btn sm" data-act="recOpenHere" data-id="${esc(id)}">기록한 화면 열기</button>` : ''}</div>` : '',
      none: can ? `<div class="rec-msg"><span>‘${esc(was)}’ 화면을 처리 창에 열고 시작합니다.</span></div>` : `<div class="rec-msg warn"><span>${was ? `처리 창에 ‘${esc(was)}’ 화면을 먼저 열어 주세요.` : '기록할 때 쓴 화면을 처리 창에 먼저 열어 주세요.'} 연 다음 처리 창 위쪽의 [기록기]를 누르면 실행할 수 있습니다.</span></div>`}[st];
    const go = st !== 'none' || can, tried = !!(m.last && (m.last.ok || (m.last.left && m.last.step === m.steps.length)));
    const field = (v, i) => { const val = v.secret ? '' : String((m.vars || {})[v.name] ?? ''); return `<label class="rec-name">${esc(v.name)}${v.options ? `<select class="inp" data-var="${i}">${v.options.map(o => `<option value="${esc(o[0])}"${o[0] === val ? ' selected' : ''}>${esc(o[1] || o[0])}</option>`).join('')}</select>` : /\n/.test(val) || val.length > 60 ? `<textarea class="inp" rows="3" data-var="${i}">${esc(val)}</textarea>` : `<input class="inp${v.secret ? ' rec-hide' : ''}" data-var="${i}" value="${esc(val)}" autocomplete="off">`}</label>`; };
    recShow('작업 실행 준비', 'rec-prep', `<h2>${esc(m.name)}</h2>${line}
      ${now && S.pane.dirty ? '<div class="rec-msg warn"><span>처리 창에 입력 중인 내용이 있습니다. 같은 칸은 새 값으로 바뀝니다.</span></div>' : ''}
      ${vars.length ? `<div class="rec-vars">${vars.map(field).join('')}</div>` : ''}
      ${stop.length ? `<p class="rec-p">${esc(stop.slice(0, 3).map(x => `‘${x}’`).join(', '))}${stop.length > 3 ? ` 외 ${stop.length - 3}곳` : ''} 앞에서는 멈추고 누를지 여쭤봅니다.</p>` : ''}
      <details><summary>${m.steps.length}단계 보기</summary><ol class="rec-steps">${m.steps.map((s, k) => `<li><span class="rec-n">${k + 1}</span><div class="rec-w">${recStepHtml(s)}</div></li>`).join('')}</ol></details>
      <p class="rec-err" id="recErr" role="alert"></p>
      <div class="rec-acts"><button class="btn ghost" data-act="openRec">목록으로</button><button class="btn ghost" data-act="recEdit" data-id="${esc(id)}">고치기</button><span></span><button class="btn${tried ? '' : ' primary'}" data-act="recPlay" data-id="${esc(id)}" data-mode="step"${go ? '' : ' disabled'}>한 단계씩 실행</button><button class="btn${tried ? ' primary' : ''}" data-act="recPlay" data-id="${esc(id)}" data-mode="auto"${go ? '' : ' disabled'}>끝까지 실행</button></div>
      ${tried || !go ? '' : '<p class="rec-note rec-right">처음 실행할 때는 한 단계씩 확인하는 쪽이 안전합니다.</p>'}`);
    $('#overlay .rec-prep').dataset.url = now ? now.url + now.at : '';
    setTimeout(() => { const i = $('#overlay .rec-prep [data-var]'); if (i) { i.focus(); if (i.select) i.select(); } }, 80);
  }
  async function recOpenHere(id) {
    const m = macroFind(id);
    if (!m || !m.screen || !m.screen.url) return;
    closeOverlay();
    if (!openUrl(m.screen.url, {title: m.screen.title})) { recPrep(id); return; }
    await waitFor(recFrameReady, 20000, 200);
    if (!$('#overlay').firstElementChild) recPrep(id);
  }

  // ---------- 실행 ----------
  // 다음에 누를 자리를 그룹웨어 화면 위에 테두리로 보여 준다. 화면의 요소는 바꾸지 않는다.
  let recSpotEl = null;
  function recSpotOff() { if (recSpotEl) { try { recSpotEl.remove(); } catch {} recSpotEl = null; } }
  function recSpot(step, scroll, target) {
    recSpotOff();
    try {
      const s = step && step.type === 'confirm' ? step.nextAction : step, top = recFrameDocNow(), doc = s && top && recFrameDoc(top, s.frame);
      const el = target || (doc && (s.selectors || []).map(c => recQuery(doc, c)).find(rVisible));
      if (recRun) recRun.seen = el || null;
      if (!el) return false;
      if (scroll) el.scrollIntoView({block: 'center', inline: 'nearest'});
      const r = el.getBoundingClientRect(), dot = s.type === 'canvasClick', x = dot ? r.left + r.width * s.rx - 14 : r.left - 4, y = dot ? r.top + r.height * s.ry - 14 : r.top - 4;
      const at = el.ownerDocument, b = at.createElement('div'); b.setAttribute('aria-hidden', 'true');
      Object.assign(b.style, {position: 'fixed', left: `${x}px`, top: `${y}px`, width: `${dot ? 28 : r.width + 8}px`, height: `${dot ? 28 : r.height + 8}px`, border: `3px solid ${getComputedStyle(wcEl).getPropertyValue('--accent').trim() || 'teal'}`, borderRadius: dot ? '50%' : '8px', boxSizing: 'border-box', pointerEvents: 'none', zIndex: '2147483646'});
      at.body.append(b); recSpotEl = b;
      return true;
    } catch { return false; }
  }
  const recBtn = (v, label, cls = '') => `<button class="btn sm${cls ? ' ' + cls : ''}" data-act="recGo" data-v="${v}">${esc(label)}</button>`;
  function recRunDraw() {
    const r = recRun; if (!r) return;
    const el = recDock('recplay', '작업 실행'), n = r.m.steps.length, k = Math.min(r.at, n - 1), s = r.m.steps[k], pos = `${k + 1}/${n}`;
    const view = {
      open: ['화면을 여는 중입니다…', recBtn('stop', '중지')],
      run: [`${pos} · ${recStepHtml(s, r.vars)}`, recBtn('pause', '일시정지') + recBtn('stop', '중지')],
      gate: [`${r.fresh ? '화면이 새로 열렸습니다. 확인하고 이어 가세요. ' : ''}다음 ${pos} · ${recStepHtml(s, r.vars)}`, recBtn('next', '이 단계 실행', 'primary') + recBtn('skip', '건너뛰기', 'ghost') + recBtn('auto', '끝까지 실행') + recBtn('stop', '중지')],
      ask: [`${pos} · ${esc(r.q)}`, recBtn('no', '누르지 않고 끝내기') + recBtn('yes', r.yes || '누르기', r.kind === 'danger' ? 'danger' : 'primary')],
      fail: [`${pos} · ${esc(r.err)}`, recBtn('retry', '다시 시도', 'primary') + recBtn('skip', '건너뛰기') + recBtn('stop', '중지')],
      done: [esc(r.end), recBtn('again', '다시 실행') + recBtn('close', '닫기', 'primary')],
    }[r.state];
    const tone = r.state === 'fail' || (r.state === 'done' && r.bad) ? ' bad' : r.state === 'ask' ? ' ask' : r.state === 'done' && !r.halt ? ' ok' : '';
    el.className = 'rec-dock' + (el.classList.contains('float') ? ' float' : '') + (r.state === 'run' || r.state === 'open' ? ' steady' : '') + tone;
    $('#pane').classList.toggle('rec-lock', r.state === 'run' || r.state === 'open');
    const done = r.log.filter(x => x && x.ok).length;
    recLine(el, {cls: 'rec-title', text: r.m.name}, view[0], tone === ' bad' || tone === ' ask' ? 'alert' : 'status', view[1]);
    if (!el.querySelector('.rec-bar')) el.insertAdjacentHTML('beforeend', '<div class="rec-bar" role="progressbar" aria-label="진행" aria-valuemin="0"><i></i></div><details><summary>단계별 결과</summary><ol class="rec-steps"></ol></details>');
    const bar = el.querySelector('.rec-bar'); bar.setAttribute('aria-valuemax', n); bar.setAttribute('aria-valuenow', done); bar.firstElementChild.style.width = `${Math.round(done / n * 100)}%`;
    recSet(el.querySelector('.rec-steps'), r.m.steps.map((x, i) => { const l = r.log[i]; return `<li><span class="rec-n">${i + 1}</span><div class="rec-w">${recStepHtml(x, r.vars)}${l && !l.ok && !l.stopped ? `<div class="rec-err">${esc(R.rcErrorText(l.detail, x))}</div>` : ''}</div><span class="rec-r${l && !l.ok && !l.stopped ? ' bad' : l && l.ok && !l.skipped ? '' : ' off'}">${l ? (l.skipped ? '건너뜀' : l.ok ? '마침' : '멈춤') : ''}</span></li>`; }).join(''));
    const f = {gate: 'next', ask: 'no', fail: 'retry', done: 'close'}[r.state];
    if (f) el.querySelector(`[data-v="${f}"]`)?.focus({preventScroll: true});
  }
  // 실행은 시작한 화면에만 묶인다. 그 화면이 닫히거나 바뀌면 이어 가지 않는다.
  const recRunMoved = () => !!(recRun && recRun.frame && $('#frame iframe') !== recRun.frame);
  // 사람의 답을 기다린다. 실행 막대가 사라지면(처리 창이 닫힘) 중단으로 본다.
  function recWait(state, extra = {}) {
    Object.assign(recRun, extra, {state});
    recRunDraw();
    return new Promise(res => {
      const t = setInterval(() => { if (!$('#recplay') || recRunMoved()) recAbort(); }, 300);
      recRun.gate = v => { clearInterval(t); if (recRun) recRun.gate = null; res(v); };
    });
  }
  function recGo(v, e) {
    const r = recRun;
    if (!r) return;
    if (v === 'close') { recRunEnd(); return; }
    if (v === 'again') { const id = r.m.id; recRunEnd(); recPrep(id); return; }
    if (v === 'stop') { recAbort(); return; }
    if (v === 'pause') { r.mode = 'step'; r.state = 'run'; const b = root.querySelector('#recplay [data-v="pause"]'); if (b) { b.disabled = true; b.textContent = '이 단계 뒤에 멈춤'; } return; }
    if (v === 'yes' && !(e && e.isTrusted)) return; // 되돌릴 수 없는 단추는 사람이 직접 눌러야 넘어간다
    if (r.gate) r.gate(v);
  }
  function recRunEnd() { recSpotOff(); const el = root.querySelector('#recplay'); if (el) el.remove(); $('#pane').classList.remove('rec-lock'); recRun = null; }
  function recAbort() { if (recRun) recRun.stop = true; if (player) player.stop(); if (recRun && recRun.gate) recRun.gate('stop'); }
  async function recPlay(id, mode) {
    if (gated('recorder') || recorder || player) return;
    if (AUTO.running) { toast('다른 자동 입력이 진행 중입니다. 끝난 뒤 다시 실행하세요.'); return; }
    const m = macroFind(id), dlg = $('#overlay .rec-prep');
    if (!m || !m.steps.length) return;
    if (!dlg) { recPrep(id); return; } // 무엇을 실행하는지 본 뒤에만 실행한다
    const here = recScreenNow();
    if ((dlg.dataset.url || '') !== (here ? here.url + here.at : '')) { recPrep(id); toast('처리 창의 화면이 바뀌었습니다. 다시 확인해 주세요.'); return; }
    const vars = {}, list = R.rcVars(m.steps), boxes = [...dlg.querySelectorAll('[data-var]')];
    boxes.forEach(b => { vars[list[+b.dataset.var].name] = b.value; });
    const empty = boxes.find(b => !b.value.trim());
    if (empty && dlg.dataset.blank !== '1') { dlg.dataset.blank = '1'; $('#recErr').textContent = `‘${list[+empty.dataset.var].name}’ 값이 비어 있습니다. 비운 채로 실행하려면 한 번 더 누르세요.`; empty.focus(); return; }
    closeOverlay();
    const run = recRun = {m, mode, vars, log: [], at: 0, state: 'open', gate: null, stop: false};
    let first = false;
    let escT = null; const escs = [], onEsc = e => { if (e.isTrusted && e.key === 'Escape' && AUTO.running) { e.preventDefault(); recAbort(); } };
    let r;
    AUTO.running = true; AUTO.allow = false;
    try {
      if (!recFrameDocNow()) {
        if (!(m.screen && m.screen.url) || !openUrl(m.screen.url, {title: m.screen.title})) throw new Error('처리 창에 화면을 열지 못했습니다');
        first = true;
      }
      recRunDraw();
      if (!(await waitFor(() => run.stop || recFrameReady(), 20000, 200))) throw new Error('화면이 20초 안에 열리지 않았습니다');
      if (run.stop) throw new Error('사용자가 중단');
      run.frame = $('#frame iframe');
      installGuard(run.frame.contentWindow);
      // 화면 안에서도 Esc 로 멈춘다. 실행 중에 새로 뜬 틀에도 붙인다.
      const bind = () => { const d = !recRunMoved() && recFrameDocNow(); if (d) for (const f of recFrames(d)) if (!escs.includes(f.doc)) { f.doc.addEventListener('keydown', onEsc, true); escs.push(f.doc); } };
      bind(); escT = setInterval(bind, 500);
      if (first && m.steps[0].type !== 'confirm') m.steps[0] = {...m.steps[0], timeoutMs: Math.max(20000, m.steps[0].timeoutMs || 0)}; // 막 연 화면은 첫 칸이 늦게 나온다
      player = createPlayer({
        screenOf: recFrameDocNow,
        getRootDocs: () => { const x = !recRunMoved() && recFrameDocNow(); return x ? [x] : []; },
        onProgress: (k, res) => { run.log[k] = res; },
        beforeStep: async (s, k) => {
          run.at = k; recSpotOff();
          // 실행 도중 그룹웨어 화면이 통째로 새로 열렸으면(다시 읽기·로그인 만료 등) 다음 단계부터 사람이 보고 넘긴다.
          const d = recFrameDocNow(); run.fresh = !!(run.doc && d && d !== run.doc); run.doc = d; if (run.fresh) run.mode = 'step';
          if (run.stop) return false;
          run.approved = false;
          if (run.mode !== 'step' || s.type === 'confirm') { run.state = 'run'; recRunDraw(); return true; } // 확인 단계는 바로 뒤에서 어차피 묻는다
          if (first && !k) { run.state = 'open'; recRunDraw(); await waitFor(() => run.stop || recSpot(s, true), 20000, 300); }
          let v = '';
          for (;;) {
            recSpot(s, true);
            v = await recWait('gate');
            const n = recFrameDocNow();
            if (v === 'stop' || n === run.doc) break;
            run.doc = n; run.fresh = true; // 답을 기다리는 사이 화면이 새로 열렸다. 방금 누른 것은 예전 화면을 보고 누른 것이라 다시 묻는다.
          }
          recSpotOff();
          if (v === 'auto') run.mode = 'auto';
          if (v === 'skip') return 'skip';
          if (v !== 'next' && v !== 'auto') return false;
          run.approved = v === 'next';
          run.state = 'run'; recRunDraw();
          return true;
        },
        ask: async (kind, info, s, el) => {
          if (run.approved && ['key', 'canvas', 'blank'].includes(kind) && el === run.seen) return true; // 한 단계씩: 방금 테두리로 보여 준 바로 그 자리를 보고 눌렀다
          recSpot(s, true, el);
          const q = {danger: `그룹웨어의 ‘${info.name}’ 단추를 누를까요?`, blank: '이름을 알 수 없는 단추입니다. 표시된 자리를 누를까요?', key: 'Enter 키를 누를까요? 입력이 확정되거나 저장될 수 있습니다.', canvas: '표에서 표시된 자리를 누를까요? 목록 순서가 바뀌었으면 다른 줄일 수 있습니다.', other: `기록할 때는 ‘${info.was}’였는데 지금은 ‘${rNorm(info.name).slice(0, 40)}’입니다. 표시된 자리를 누를까요?`}[kind];
          const v = await recWait('ask', {q, kind, yes: kind === 'danger' ? `‘${rNorm(info.name).slice(0, 20)}’ 누르기` : '누르기'});
          recSpotOff();
          if (v === 'no' && kind === 'danger') run.left = rNorm(info.name).slice(0, 40);
          run.state = 'run'; recRunDraw();
          return v === 'yes';
        },
        onFail: async (s, k, res) => { recSpot(s, true); const v = await recWait('fail', {err: R.rcErrorText(res.detail, s)}); recSpotOff(); run.state = 'run'; recRunDraw(); return v; },
      });
      r = run.stop ? {ok: false, at: 0, results: [{ok: false, stopped: true, detail: '사용자가 중단'}]} : await player.play(m, {vars});
    } catch (e) { r = {ok: false, at: 0, results: [{ok: false, stopped: run.stop, detail: `${e && e.message ? e.message : e}`}]}; run.log[0] = r.results[0]; }
    finally { clearInterval(escT); AUTO.running = false; AUTO.allow = false; player = null; escs.forEach(d => { try { d.removeEventListener('keydown', onEsc, true); } catch {} }); }
    const n = m.steps.length, skipped = r.skipped || 0, verified = !!(r.ok && !skipped && m.steps.some(s => s.type === 'assert')), bad = r.ok ? null : r.results[r.at] || {}, why = bad && !bad.stopped ? ' ' + R.rcErrorText(bad.detail, m.steps[r.at]) : bad && recRunMoved() ? ' 처리 창의 화면이 닫히거나 바뀌었습니다.' : '';
    const summary = r.ok ? `${n}단계를 마쳤습니다${skipped ? `(${skipped}단계 건너뜀)` : ''}. ${verified ? '확인 단계도 통과했습니다.' : '화면에서 결과를 확인하세요.'}` : `${run.left ? `‘${run.left}’ 누르기 전에 끝냈습니다.` : `${r.at + 1}단계에서 멈췄습니다.${why}`}${r.at ? ' 앞에서 넣은 값은 화면에 남아 있습니다.' : ''}`;
    const cur = macroFind(id);
    if (cur) {
      cur.last = {at: Date.now(), ok: r.ok, step: r.at + 1, ...(run.left ? {left: run.left} : {})};
      for (const v of list) if (!v.secret) { cur.vars = cur.vars || {}; cur.vars[v.name] = vars[v.name]; }
      const now = recScreenNow(); if (r.ok && !skipped && now && now.again && !(cur.screen && cur.screen.url)) cur.screen = {title: now.title, url: now.url, at: now.at}; // 가져온 작업은 처음 성공한 화면을 기억한다
      macroPut(cur);
    }
    logActionRecord({command: `작업 실행: ${m.name}`, type: '기록기', target: m.name, summary, steps: r.results.map((x, k) => `${k + 1}. ${m.steps[k] ? R.rcStepText(m.steps[k]).what : ''} · ${x.skipped ? '건너뜀' : x.ok ? '마침' : R.rcErrorText(x.detail, m.steps[k])}`), status: r.ok ? (verified ? 'success' : 'executed') : run.left ? 'executed' : 'error', verified});
    const shown = !!root.querySelector('#recplay');
    Object.assign(run, {state: 'done', end: summary, bad: !r.ok && !(bad.stopped && !why), halt: !r.ok, at: r.ok ? n - 1 : r.at});
    if (shown) recRunDraw(); else { recRunEnd(); toast(`${m.name}: ${summary}`); }
  }
