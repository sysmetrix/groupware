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
  const recStepHtml = (s, vars) => { const t = R.rcStepText(s), v = recValueText(s, vars); return `${esc(t.what)}${v ? ` <span class="rec-v">${esc(v.length > 60 ? v.slice(0, 60) + '…' : v)}</span>` : ''}${t.ask ? ' <span class="rec-ask">실행 전 확인</span>' : ''}${recOptOf(s) ? ' <span class="rec-v">(없으면 건너뜀)</span>' : ''}`; };
  const recOptOf = s => !!(s.opt || (s.nextAction && s.nextAction.opt));
  let recorder = null, player = null, pendingRecording = null, recTimer = null, recScreen = null, recDraft = null, recRun = null, recAppend = '', recNotes = new Set(), recPops0 = 0;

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
    recMirror();
  }
  // append: 저장한 작업의 끝에 이어서 기록할 때 그 작업의 id
  function recStart(append = '') {
    if (gated('recorder') || recorder || player) return;
    if (pendingRecording) { toast('저장하지 않은 기록을 먼저 저장하거나 버려 주세요.'); openRecorder(); return; }
    if (!recFrameDocNow()) { openRecorder(); return; }
    closeOverlay();
    recScreen = recScreenNow(); recAppend = append; recNotes = new Set();
    if (!append) recPops = [];
    recPops0 = recPops.length; // 이어서 기록할 때 이미 열려 있던 새 창의 수
    let tooMany = false;
    recorder = createRecorder({getRootDocs: recDocs, onDoc: recHookOpen, onNote: k => {
      if (recNotes.has(k)) return; recNotes.add(k);
      toast(k === 'hwp' ? '한글 본문에 쓴 글은 기록되지 않습니다. 제목·기록물철 같은 바깥 칸만 기록합니다.' : '파일 고르기는 기록되지 않습니다. 실행할 때 직접 첨부해야 합니다.');
    }, onStep: () => { updateRecBar(); if (recorder && !tooMany && recorder.count() >= R.RC_MAX_STEPS) { tooMany = true; setTimeout(() => { toast(`${R.RC_MAX_STEPS}단계까지만 기록할 수 있어 여기서 마쳤습니다.`); recStop(); }, 0); } }});
    recorder.start();
    // 처리 창에서 다른 화면을 열거나 닫아도 따라간다.
    clearInterval(recTimer);
    recTimer = setInterval(() => {
      if (!recorder) { clearInterval(recTimer); return; }
      const d = recFrameDocNow();
      if (!d && !recorder.count()) { recStop(); return; } // 아무것도 하지 않고 처리 창을 닫았으면 그대로 끝낸다
      if ((!d || (recScreen && S.pane.url !== recScreen.url)) && !recorder.paused()) recorder.pause();
      recorder.rescan(); // 늦게 뜨는 안쪽 틀(메일 본문 편집기 등)과 새 창에도 붙는다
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
    recorder = null; clearInterval(recTimer); updateRecBar(); recMirror();
    if (recPops.some(w => recPopDoc(w))) try { window.focus(); } catch {}
    if (!raw.length) { if (recFrameDocNow()) toast('기록한 동작이 없어 저장하지 않았습니다.'); return; }
    const {steps, hidden} = R.rcFinish(raw, recAppend ? recPops0 : 0), now = Date.now(), names = new Set(macroLoad().map(m => m.name));
    const notes = [...recNotes];
    if (recAppend) { // 저장한 작업 끝에 붙인다
      const m = macroFind(recAppend); recAppend = '';
      if (m) { const more = steps.slice(0, Math.max(0, R.RC_MAX_STEPS - m.steps.length)); m.steps = [...m.steps, ...more].map((x, i) => ({...x, id: `s${i + 1}`})); if (notes.length) m.notes = [...new Set([...(m.notes || []), ...notes])]; if (macroPut(m)) { recEdit(m.id, hidden); toast(`${more.length}단계를 이어 붙였습니다.`); return; } }
    }
    const via = steps.map(x => x.nextAction || x).find(x => x.opens && R.rcTargetName(x)); // '결재작성'에서 고른 양식처럼 새 창을 연 단추 이름까지 붙인다
    const base = [(recScreen && recScreen.title) || `기록 ${recWhen(now)}`, via ? R.rcTargetName(via) : ''].filter(Boolean).join(' · ').slice(0, 56);
    let name = base; for (let i = 2; names.has(name); i++) name = `${base} ${i}`;
    pendingRecording = {version: '1.1', id: 'm' + now.toString(36), name, createdAt: now, screen: recScreen ? {title: recScreen.title, url: recScreen.again ? recScreen.url : '', at: recScreen.at} : null, vars: {}, steps, ...(notes.length ? {notes} : {})};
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
    if (player || (recRun && recRun.state !== 'done')) { toast('실행 중입니다. 먼저 [중지]를 눌러 주세요.'); return; }
    recQueue = null; // 목록으로 나오면 붙여 넣은 여러 건은 끝낸 것으로 본다
    const now = recScreenNow(), same = m => now && ['same', 'title'].includes(R.rcScreenState(m.screen, now));
    const ms = macroLoad().sort((a, b) => (same(b) ? 1 : 0) - (same(a) ? 1 : 0) || ((b.last && b.last.at) || b.createdAt || 0) - ((a.last && a.last.at) || a.createdAt || 0));
    const row = m => { const v = R.rcVars(m.steps).length, l = m.last; return `<li><div class="rec-i"><b>${esc(m.name)}</b><span>${[m.screen && m.screen.title && m.screen.title !== m.name ? esc(m.screen.title) : '', `${m.steps.length}단계`, v ? `입력할 값 ${v}개` : '', l ? `${esc(recWhen(l.at))} ${l.left ? `‘${esc(l.left)}’ 앞까지 실행함` : l.ok ? '실행함' : `<em>${Number(l.step) || 1}단계에서 멈춤</em>`}` : '아직 실행 안 함'].filter(Boolean).join(' · ')}</span></div><button class="btn sm ghost" data-act="recEdit" data-id="${esc(m.id)}" aria-label="${esc(m.name)} 고치기">고치기</button><button class="btn sm" data-act="recPrep" data-id="${esc(m.id)}" aria-label="${esc(m.name)} 실행">${ic('play')}실행</button></li>`; };
    const fresh = now
      ? `<p class="rec-p">지금 처리 창에 열린 화면은 <b>${esc(now.title)}</b>입니다.</p><button class="btn primary" data-act="recStart"${pendingRecording ? ' disabled' : ''}>이 화면에서 기록 시작</button>`
      : `<p class="rec-p">화면을 고르면 처리 창에 열고 바로 기록을 시작합니다.</p><div class="rec-screens">${recScreens().map(x => `<button class="btn" data-act="recOpenStart" data-url="${esc(x.url)}" data-title="${esc(x.title)}"${pendingRecording ? ' disabled' : ''}>${esc(x.title)}</button>`).join('')}</div><p class="rec-note">다른 화면은 먼저 연 다음, 처리 창 위쪽의 [기록기]를 누르세요. 한글 본문과 파일 첨부는 기록되지 않습니다.</p>`;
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
    const opt = recOptOf(s) ? '<label class="rec-tg"><input type="checkbox" data-rec="opt" checked>화면에 없으면 건너뛰기</label>' : '';
    if (!['type', 'pick'].includes(s.type) && !(s.type === 'select' && s.options && s.options.length)) return opt && `<div class="rec-f">${opt}</div>`;
    const v = R.rcVarOf(s.value), val = String(s.value ?? ''), list = s.options && s.options.length, days = s.secret ? [] : R.rcDayKinds(s.day ? s.like : v ? (recDraft.m.vars || {})[v] : val);
    const day = days.length ? `<select class="inp rec-day" data-rec="day" aria-label="${k + 1}단계의 날짜 기준"><option value="">적은 날짜 그대로</option>${days.map(d => `<option value="${d[0]}"${d[0] === s.day ? ' selected' : ''}>${esc(d[1])}</option>`).join('')}</select>` : '';
    const box = v ? `<input class="inp" data-rec="name" value="${esc(v)}" maxlength="30" aria-label="${k + 1}단계를 실행할 때 물어볼 이름">`
      : s.day ? '' : list ? `<select class="inp" data-rec="value" aria-label="${k + 1}단계에서 고를 값">${s.options.map(o => `<option value="${esc(o[0])}"${o[0] === s.value ? ' selected' : ''}>${esc(o[1] || o[0])}</option>`).join('')}</select>`
      : /\n/.test(val) || val.length > 60 ? `<textarea class="inp" data-rec="value" rows="3" aria-label="${k + 1}단계에서 넣을 값">${esc(val)}</textarea>`
      : `<input class="inp" data-rec="value" value="${esc(val)}" aria-label="${k + 1}단계에서 넣을 값">`;
    return `<div class="rec-f"><span class="rec-k">${v ? '물어볼 이름' : '넣을 값'}</span>${box}${day}<label class="rec-tg"><input type="checkbox" data-rec="ask"${v ? ' checked' : ''}${s.secret ? ' disabled' : ''}>${s.secret ? '저장하지 않고 실행할 때 입력' : '실행할 때 입력'}</label>${opt}</div>`;
  }
  const recNoteHtml = m => ((m.notes || []).includes('hwp') ? '<div class="rec-msg"><span>한글 본문은 기록되지 않습니다. 실행이 끝나면 본문을 직접 쓰세요.</span></div>' : '') + ((m.notes || []).includes('file') ? '<div class="rec-msg"><span>파일 첨부는 기록되지 않습니다. 실행이 끝나면 직접 첨부하세요.</span></div>' : '');
  function recEditDraw(focus = '') {
    const {m, isNew, hidden, undo} = recDraft, at = $('#overlay .rec-edit'), top = at ? at.scrollTop : 0;
    recShow(isNew ? '기록 저장' : '작업 고치기', 'rec-edit', `<h2>${isNew ? '기록 저장' : '작업 고치기'}</h2>
      ${hidden.length ? `<div class="rec-msg"><span>${esc(hidden.join('·'))}로 보이는 값은 저장하지 않습니다. 실행할 때마다 입력합니다.</span></div>` : ''}
      ${recNoteHtml(m)}<label class="rec-name">이름<input class="inp" id="recName" value="${esc(m.name)}" maxlength="60" autocomplete="off"></label>
      <div class="rec-h"><h3>${m.steps.length}단계${m.screen && m.screen.title ? ` · ${esc(m.screen.title)}` : ''}</h3><span class="rec-note" id="recSaved" role="status"></span></div>
      ${undo ? `<div class="rec-msg" role="status"><span>${undo.k + 1}단계를 뺐습니다.</span><button class="btn sm" data-act="recStepBack">되돌리기</button></div>` : ''}
      <ol class="rec-steps">${m.steps.map((s, k) => { const t = R.rcStepText(s), f = recField(s, k); return `<li data-k="${k}"><span class="rec-n">${k + 1}</span><div class="rec-w"><div>${f ? esc(t.what) : recStepHtml(s)}</div>${f}</div><button class="btn sm icon ghost" data-act="recStepDel" data-s="${k}" aria-label="${k + 1}단계 빼기" title="이 단계 빼기">${ic('x')}</button></li>`; }).join('')}</ol>
      <div class="rec-acts">${isNew ? '<button class="btn ghost" data-act="recDiscard">버리기</button><span></span><button class="btn primary" data-act="recSave">저장</button>'
        : `<button class="btn ghost danger" data-act="recDel" data-id="${esc(m.id)}">삭제</button><button class="btn ghost" data-act="recExport" data-id="${esc(m.id)}">파일로 내보내기</button>${recScreenNow() ? `<button class="btn ghost" data-act="recMore" data-id="${esc(m.id)}" title="지금 처리 창에서 하는 동작을 이 작업의 끝에 붙입니다">이어서 기록</button>` : ''}<span></span><button class="btn" data-act="openRec">목록으로</button><button class="btn primary" data-act="recPrep" data-id="${esc(m.id)}"${m.steps.length ? '' : ' disabled'}>${ic('play')}실행</button>`}</div>`);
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
      else if (R.rcDayKinds(s.value).length || li.querySelector('.rec-day')) recEditDraw(sel + '.inp');
    } else if (kind === 'opt') {
      const x = s.nextAction && s.nextAction.opt ? s.nextAction : s; delete x.opt; recEditDraw(`[data-k="${li.dataset.k}"] [data-act]`);
    } else if (kind === 'day') {
      const v = R.rcVarOf(s.value), like = s.like || (v ? m.vars[v] : s.value);
      if (t.value) { s.day = t.value; s.like = like; } else { delete s.day; if (!v) s.value = like; delete s.like; }
      recEditDraw(sel + '.rec-day');
    } else if (kind === 'name') {
      const old = R.rcVarOf(s.value), name = R.rcVarClean(t.value);
      if (!name) { t.value = old; return; }
      s.value = `{{${name}}}`; t.value = name;
      if (name !== old) { if (!s.secret && old in m.vars && !(name in m.vars)) m.vars[name] = m.vars[old]; if (!used(old)) delete m.vars[old]; }
    } else if (kind === 'ask') {
      if (t.checked) { const name = R.rcVarName(m.steps, s); m.vars[name] = s.like || s.value; s.value = `{{${name}}}`; }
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
