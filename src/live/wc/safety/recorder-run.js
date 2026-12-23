// GW 비서 · 반복 작업 기록기의 실행 (실행 준비 · 실행 막대 · 새 창 따라가기)
// 엔진은 safety/recorder.js, 목록·기록·고치기 화면은 safety/recorder-view.js.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // ---------- 새 창 ----------
  // 처리 창의 화면이 연 새 창(기안 창 등)을 차례로 기억한다. 단계의 win 번호가 이 순서다.
  let recPops = [], recBlocked = false, recQueue = null; // recQueue: 엑셀에서 붙여 넣은 여러 건 {id, rows, at}
  const recPopDoc = w => { try { if (!w || w.closed) return null; const d = w.document; return d && d.body && d.location.href !== 'about:blank' ? d : null; } catch { return null; } };
  const recDocs = () => [recFrameDocNow(), ...recPops.map(w => { const d = recPopDoc(w); if (d && AUTO.running) installGuard(d.defaultView); return d; })];
  // 실행 중에는 '몇 번째 창'이 아니라 '어떤 화면의 창'인지까지 맞는 창을 쓴다(recRun.wins: 단계의 창 번호 → 실제 창).
  const recRunDocs = () => { const all = recDocs(); return recRun && recRun.wins ? [all[0], ...Array.from({length: 9}, (_, i) => { const w = recRun.wins.get(i + 1); return w ? all[recPops.indexOf(w) + 1] || null : null; })] : all; };
  function recPopup(win) {
    if (!recorder && !recRun) return;
    let ok = false; try { ok = !!win && !win.closed; } catch {}
    if (!ok) { recBlocked = true; return; }
    try { void win.document; } catch { toast('다른 사이트의 창이라 기록하거나 실행할 수 없습니다.'); return; }
    recBlocked = false;
    if (!recPops.includes(win)) recPops.push(win);
    if (recorder) recorder.opened(recPops.indexOf(win) + 1);
  }
  // 처리 창의 맨 바깥 화면은 work/detail-pane.js 가 살핀다. 그 안쪽 틀과 새 창에서 여는 창은 여기서 살핀다.
  function recHookOpen(doc) {
    const w = doc && doc.defaultView;
    try { if (!w || w.__bwyfgwHooked || w.__bwyfgwRecOpen) return; const o = w.open; w.open = function (...a) { const r = o.apply(w, a); recPopup(r); return r; }; w.__bwyfgwRecOpen = true; } catch {}
  }
  // 새 창에서 일하는 동안에도 상태를 보고 답할 수 있게, 막대의 글자와 단추를 그 창 아래쪽에 똑같이 띄운다.
  function recMirror() {
    const src = root.querySelector('#recplay .rec-line, #recbar .rec-line'), cs = src && getComputedStyle(wcEl), v = n => cs.getPropertyValue(n).trim();
    for (const w of recPops) {
      const d = recPopDoc(w); if (!d) continue;
      let h = d.getElementById('bwyfgw-recdock');
      if (!src) { if (h) h.remove(); continue; }
      if (!h) {
        h = d.createElement('div'); h.id = 'bwyfgw-recdock'; const r = h.attachShadow({mode: 'open'}), st = d.createElement('style'), b = d.createElement('div');
        st.textContent = `div{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647;display:flex;flex-wrap:wrap;gap:8px;align-items:center;max-width:min(760px,calc(100vw - 32px));box-sizing:border-box;padding:10px 14px;border:1px solid ${v('--line2')};border-radius:12px;background:${v('--card')};color:${v('--fg')};font-size:14px;line-height:1.5;font-family:${cs.fontFamily.replace(/[<>{};]/g, '')};box-shadow:0 8px 28px rgba(0,0,0,.24)}span{flex:1 1 220px}button{height:30px;padding:0 10px;border:1px solid ${v('--line2')};border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer}button.primary{border-color:${v('--pri')};background:${v('--pri')};color:${v('--pri-fg')}}button.danger{color:${v('--hi')};border-color:currentColor}`;
        r.append(st, b); d.body.append(h);
      }
      const box = h.shadowRoot.lastElementChild, key = src.innerHTML; if (h.recKey === key) continue; h.recKey = key;
      const now = d.createElement('span'); now.textContent = `GW 비서 기록기 · ${rNorm(src.querySelector('.rec-now').innerText)}`;
      box.replaceChildren(now, ...[...src.querySelectorAll('button')].map(b => { const c = d.createElement('button'); c.type = 'button'; c.textContent = rNorm(b.innerText); c.className = /danger/.test(b.className) ? 'danger' : /primary/.test(b.className) ? 'primary' : ''; c.addEventListener('click', e => { const f = HOME_ACTS[b.dataset.act]; if (f) f(b, b.dataset.v, e); }); return c; }));
    }
  }

  // ---------- 실행 준비 ----------
  function recPrep(id) {
    if (gated('recorder')) return;
    if (recorder || player) { openRecorder(); return; }
    const m = macroFind(id);
    if (!m) { toast('작업을 찾지 못했습니다.'); openRecorder(); return; }
    const now = recScreenNow(), st = R.rcScreenState(m.screen, now), q = recQueue && recQueue.id === id ? recQueue : (recQueue = null), was = m.screen && m.screen.title ? m.screen.title : '', can = !!(m.screen && m.screen.url), vars = R.rcVars(m.steps), stop = recNames(m);
    const again = can ? `<button class="btn sm" data-act="recOpenHere" data-id="${esc(id)}">화면 새로 열기</button>` : '', cells = m.steps.filter(s => s.cell && ['type', 'pick'].includes(s.type)).length;
    const line = {same: `<div class="rec-msg ok"><span>기록한 화면이 열려 있습니다: ${esc(was)}</span>${again}</div>`,
      title: `<div class="rec-msg"><span>이름이 같은 화면이 열려 있습니다: ${esc(was)}. 기록할 때와 같은 양식인지 확인하세요.</span>${again}</div>`,
      unknown: now ? `<div class="rec-msg"><span>지금 열린 화면: ${esc(now.title)}. 기록할 때와 같은 화면인지 확인하세요.</span></div>` : '',
      other: now ? `<div class="rec-msg warn"><span>기록한 화면은 ‘${esc(was)}’, 지금 열린 화면은 ‘${esc(now.title)}’입니다. 화면이 다르면 중간에 멈추거나 다른 자리가 눌릴 수 있습니다.</span>${can ? `<button class="btn sm" data-act="recOpenHere" data-id="${esc(id)}">기록한 화면 열기</button>` : ''}</div>` : '',
      none: can ? `<div class="rec-msg"><span>‘${esc(was)}’ 화면을 처리 창에 열고 시작합니다.</span></div>` : `<div class="rec-msg warn"><span>${was ? `처리 창에 ‘${esc(was)}’ 화면을 먼저 열어 주세요.` : '기록할 때 쓴 화면을 처리 창에 먼저 열어 주세요.'} 연 다음 처리 창 위쪽의 [기록기]를 누르면 실행할 수 있습니다.</span></div>`}[st];
    const go = st !== 'none' || can, tried = !!(m.last && (m.last.ok || (m.last.left && m.last.step === m.steps.length)));
    const field = (v, i) => { const val = q ? String(q.rows[q.at][i] ?? '') : v.secret ? '' : v.day ? R.rcDayValue(v.day, v.like, Date.now()) : String((m.vars || {})[v.name] ?? ''); return `<label class="rec-name">${esc(v.name)}${v.options ? `<select class="inp" data-var="${i}">${v.options.map(o => `<option value="${esc(o[0])}"${o[0] === val ? ' selected' : ''}>${esc(o[1] || o[0])}</option>`).join('')}</select>` : /\n/.test(val) || val.length > 60 ? `<textarea class="inp" rows="3" data-var="${i}">${esc(val)}</textarea>` : `<input class="inp${v.secret ? ' rec-hide' : ''}" data-var="${i}" value="${esc(val)}" autocomplete="off">`}</label>`; };
    recShow('작업 실행 준비', 'rec-prep', `<h2>${esc(m.name)}</h2>${q ? `<div class="rec-msg"><span>여러 건 중 ${q.at + 1}/${q.rows.length}번째입니다.</span></div>` : ''}${line}${recNoteHtml(m)}
      ${now && S.pane.dirty ? '<div class="rec-msg warn"><span>처리 창에 입력 중인 내용이 있습니다. 같은 칸은 새 값으로 바뀝니다.</span></div>' : ''}
      ${vars.length ? `<div class="rec-vars">${vars.map(field).join('')}</div>${q ? '' : `<details class="rec-many"><summary>여러 건 이어서 실행 (엑셀에서 붙여 넣기)</summary><p class="rec-p">엑셀에서 ${esc(vars.map(v => v.name).join(' · '))} 순서로 칸을 복사해 붙여 넣으세요. 한 줄이 한 건이고, 한 건이 끝날 때마다 다음 건으로 넘어갈지 정합니다.</p><textarea class="inp" id="recRows" rows="4" aria-label="엑셀에서 복사한 줄"></textarea></details>`}` : ''}
      ${cells ? `<p class="rec-p">표에 값을 넣는 단계가 ${cells}개 있습니다. 결의서입력처럼 표에 넣는 즉시 저장되는 화면이 있으니, 넣기 전에 한 번 여쭤봅니다.</p>` : ''}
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
    if (!openUrl(m.screen.url, {title: m.screen.title, fresh: true})) { recPrep(id); return; }
    await waitFor(recFrameReady, 20000, 200);
    if (!$('#overlay').firstElementChild) recPrep(id);
  }
  // 저장한 작업의 끝에 이어서 기록한다. 실행이 끝난 화면(새 창 포함)에서 바로 이어진다.
  function recMore(id) { if (recorder || player) return; if (!macroFind(id)) return; if (!recFrameDocNow()) { toast('이어서 기록할 화면을 처리 창에 먼저 열어 주세요.'); return; } if (recRun) recRunEnd(true); recStart(id); }

  // ---------- 실행 ----------
  // 다음에 누를 자리를 그룹웨어 화면 위에 테두리로 보여 준다. 화면의 요소는 바꾸지 않는다.
  let recSpotEl = null;
  function recSpotOff() { if (recSpotEl) { try { recSpotEl.remove(); } catch {} recSpotEl = null; } }
  function recSpot(step, scroll, target) {
    recSpotOff();
    try {
      const s = step && step.type === 'confirm' ? step.nextAction : step, top = s && recRunDocs()[s.win || 0], doc = top && recFrameDoc(top, s.frame), grid = doc && s.cell && recFindGrid(doc, s.cell), row = grid && (s.cell.row ? recFindRow(grid.gridView, s.cell.row) : {i: -1});
      const el = target || (row && recCellEl(grid, row.i, s.cell.f, s.cell.kind)) || (doc && (s.selectors || []).map(c => recQuery(doc, c)).find(rVisible));
      if (recRun) recRun.seen = el || null;
      if (!el) return false;
      if (scroll && !s.cell) el.scrollIntoView({block: 'center', inline: 'nearest'});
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
      fail: [`${pos} · ${esc(r.err)}`, recBtn('retry', '다시 시도', 'primary') + recBtn('skip', '직접 했음, 다음으로') + (r.canOpt ? recBtn('opt', '없으면 늘 건너뛰기', 'ghost') : '') + recBtn('stop', '중지')],
      done: [esc(r.end), recBtn('more', '이어서 기록', 'ghost') + recBtn('again', '다시 실행') + (r.next ? recBtn('next', r.next, 'primary') + recBtn('close', '닫기') : recBtn('close', '닫기', 'primary'))],
    }[r.state];
    const tone = r.state === 'fail' || (r.state === 'done' && r.bad) ? ' bad' : r.state === 'ask' ? ' ask' : r.state === 'done' && !r.halt ? ' ok' : '';
    el.className = 'rec-dock' + (el.classList.contains('float') ? ' float' : '') + (r.state === 'run' || r.state === 'open' ? ' steady' : '') + tone;
    $('#pane').classList.toggle('rec-lock', r.state === 'run' || r.state === 'open');
    const done = r.log.filter(x => x && x.ok).length;
    recLine(el, {cls: 'rec-title', text: r.m.name}, view[0], tone === ' bad' || tone === ' ask' ? 'alert' : 'status', view[1]);
    if (!el.querySelector('.rec-bar')) el.insertAdjacentHTML('beforeend', '<div class="rec-bar" role="progressbar" aria-label="진행" aria-valuemin="0"><i></i></div><details><summary>단계별 결과</summary><ol class="rec-steps"></ol></details>');
    const bar = el.querySelector('.rec-bar'); bar.setAttribute('aria-valuemax', n); bar.setAttribute('aria-valuenow', done); bar.firstElementChild.style.width = `${Math.round(done / n * 100)}%`;
    recSet(el.querySelector('.rec-steps'), r.m.steps.map((x, i) => { const l = r.log[i]; return `<li><span class="rec-n">${i + 1}</span><div class="rec-w">${recStepHtml(x, r.vars)}${l && !l.ok && !l.stopped ? `<div class="rec-err">${esc(R.rcErrorText(l.detail, x))}</div>` : ''}</div><span class="rec-r${l && !l.ok && !l.stopped ? ' bad' : l && l.ok && !l.skipped ? '' : ' off'}">${l ? (l.none ? '없어서 넘어감' : l.skipped ? '건너뜀' : l.ok ? '마침' : '멈춤') : ''}</span></li>`; }).join(''));
    const f = {gate: 'next', ask: 'no', fail: 'retry', done: 'close'}[r.state];
    if (f) el.querySelector(`[data-v="${f}"]`)?.focus({preventScroll: true});
    recMirror();
  }
  // 실행은 시작한 화면에만 묶인다. 그 화면이 닫히거나 바뀌면 이어 가지 않는다.
  const recRunMoved = () => !!(recRun && recRun.frame && $('#frame iframe') !== recRun.frame);
  // 사람의 답을 기다린다. 실행 막대가 사라지면(처리 창이 닫힘) 중단으로 본다.
  function recWait(state, extra = {}) {
    Object.assign(recRun, extra, {state});
    recRunDraw();
    return new Promise(res => {
      const step0 = recRun.m.steps[recRun.at], w0 = ((step0 && (step0.nextAction || step0)) || {}).win || 0, had = w0 && recRunDocs()[w0];
      const bound = w0 && recRun.wins.has(w0);
      const t = setInterval(() => { if ((had || bound) && recRun && !recRunDocs()[w0]) recRun.why = '새 창이 닫혔습니다.'; if (!$('#recplay') || recRunMoved() || (recRun && recRun.why)) recAbort(); }, 300);
      recRun.gate = v => { clearInterval(t); if (recRun) recRun.gate = null; res(v); };
    });
  }
  function recGo(v, e) {
    const r = recRun;
    if (!r) return;
    if (v === 'close') { recRunEnd(); return; }
    if (v === 'again') { const id = r.m.id; recRunEnd(); recPrep(id); return; }
    if (v === 'more') { recMore(r.m.id); return; }
    if (v === 'next' && r.state === 'done') { // 다음 건: 화면을 새로 열고 그 건의 값을 채워 보여 준다
      const id = r.m.id, q = recQueue; recRunEnd(); if (!q) return; q.at++; if (r.m.screen && r.m.screen.url) recOpenHere(id); else recPrep(id); return;
    }
    if (v === 'stop') { recAbort(); return; }
    if (v === 'pause') { r.mode = 'step'; r.state = 'run'; const b = root.querySelector('#recplay [data-v="pause"]'); if (b) { b.disabled = true; b.textContent = '이 단계 뒤에 멈춤'; } return; }
    if (v === 'yes' && !(e && e.isTrusted)) return; // 되돌릴 수 없는 단추는 사람이 직접 눌러야 넘어간다
    if (r.gate) r.gate(v);
  }
  function recRunEnd(keep = false) { recSpotOff(); const el = root.querySelector('#recplay'); if (el) el.remove(); $('#pane').classList.remove('rec-lock'); recRun = null; recMirror(); if (!keep) recPops = []; }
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
    const many = !!($('#recRows') && $('#recRows').value.trim());
    if (many) {
      const got = R.rcRows($('#recRows').value, list); if (got.error || !got.rows.length) { $('#recErr').textContent = got.error || '붙여 넣은 줄에서 값을 찾지 못했습니다.'; $('#recRows').focus(); return; }
      recQueue = {id, rows: got.rows, at: 0}; list.forEach((v, i) => { vars[v.name] = got.rows[0][i]; });
    }
    const empty = !many && boxes.find(b => !b.value.trim());
    if (empty && dlg.dataset.blank !== '1') { dlg.dataset.blank = '1'; $('#recErr').textContent = `‘${list[+empty.dataset.var].name}’ 값이 비어 있습니다. 비운 채로 실행하려면 한 번 더 누르세요.`; empty.focus(); return; }
    closeOverlay();
    m.steps = R.rcResolve(m.steps, Date.now()); recPops = []; recBlocked = false;
    const run = recRun = {m, mode, vars, log: [], at: 0, opts: [], wins: new Map(), grids: new Set(), why: '', many: !!recQueue, warm: new Set(), state: 'open', gate: null, stop: false};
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
      const bind = () => { recMirror(); for (const d of recRunMoved() ? [] : recDocs()) if (d) for (const f of recFrames(d)) if (!escs.includes(f.doc)) { f.doc.addEventListener('keydown', onEsc, true); escs.push(f.doc); if (d !== recFrameDocNow() || f.path.length) recHookOpen(f.doc); } };
      bind(); escT = setInterval(bind, 500);
      if (first && m.steps[0].type !== 'confirm') m.steps[0] = {...m.steps[0], timeoutMs: Math.max(20000, m.steps[0].timeoutMs || 0)}; // 막 연 화면은 첫 칸이 늦게 나온다
      for (let w = 1; w <= 9; w++) { const k = m.steps.findIndex(x => ((x.nextAction || x).win || 0) === w), x = k >= 0 && (m.steps[k].nextAction || m.steps[k]); if (x) x.timeoutMs = Math.max(25000, x.timeoutMs || 0); } // 막 열린 새 창도 첫 칸이 늦게 나온다
      // 단계의 창 번호를 실제 창에 잇는다: 아직 쓰지 않은 새 창 가운데 기록할 때와 같은 종류의 화면.
      const ready = async (w, x) => {
          const t0 = Date.now();
          while (!recRunDocs()[w] || recRunDocs()[w].readyState !== 'complete') {
            if (run.stop) return;
            if (recBlocked) throw new Error('새 창이 막혔습니다');
            const used = [...run.wins.values()], free = recPops.filter(p => !used.includes(p) && recPopDoc(p));
            const fit = run.wins.has(w) ? [] : free.filter(p => !x.wk || recWinKey(recPopDoc(p)) === x.wk);
            if (fit.length > 1) throw new Error('같은 새 창이 여러 개 열려 있습니다');
            if (fit.length) run.wins.set(w, fit[0]);
            if (Date.now() - t0 > 25000) throw new Error(free.length ? '기록할 때와 다른 새 창이 열렸습니다' : '새 창이 열리지 않았습니다');
            await wait(200);
          }
          if (x.wk && recWinKey(recRunDocs()[w]) !== x.wk) throw new Error('기록할 때와 다른 새 창이 열렸습니다');
      };
      player = createPlayer({
        screenOf: w => recRunDocs()[w || 0] || null,
        ready,
        // 막 연 화면의 첫 단계는 오래, 나머지는 잠깐만 기다린다.
        quiet: (d, x) => { const k = (x && x.win) || 0, fresh = !run.warm.has(k); run.warm.add(k); return fresh && (first || k) ? recQuiet(d, 1000, 12000) : recQuiet(d, 200, 2500); },
        getRootDocs: () => (recRunMoved() ? [] : recRunDocs()),
        onProgress: (k, res) => { run.log[k] = res; },
        beforeStep: async (s, k) => {
          run.at = k; recSpotOff();
          // 실행 도중 그룹웨어 화면이 통째로 새로 열렸으면(다시 읽기·로그인 만료 등) 다음 단계부터 사람이 보고 넘긴다.
          const d = recFrameDocNow(); run.fresh = !!(run.doc && d && d !== run.doc); run.doc = d; if (run.fresh) run.mode = 'step';
          if (run.stop) return false;
          run.approved = false;
          if (run.mode !== 'step' || s.type === 'confirm') { run.state = 'run'; recRunDraw(); return true; } // 확인 단계는 바로 뒤에서 어차피 묻는다
          if (first && !k) { run.state = 'open'; recRunDraw(); await waitFor(() => run.stop || recSpot(s, true), 20000, 300); }
          const x1 = s.nextAction || s;
          while (x1.win && !run.stop) { // 어느 창을 두고 묻는지 먼저 정한다. 창이 없으면 이유를 알리고, 보여 줄 창 없이 실행을 묻지 않는다
            try { await ready(x1.win, x1); break; } catch (e) { const a = await recWait('fail', {err: R.rcErrorText(e.message, s), canOpt: false}); if (a !== 'skip' && a !== 'retry') return false; recBlocked = false; run.state = 'run'; recRunDraw(); if (a === 'skip') return 'skip'; }
          }
          if (run.stop) return false;
          let v = '';
          for (;;) {
            const w = (s.nextAction || s).win || 0, d0 = recRunDocs()[w];
            recSpot(s, true);
            v = await recWait('gate');
            const n = recFrameDocNow();
            if (v === 'stop' || (n === run.doc && recRunDocs()[w] === d0)) break;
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
          const table = recGridOf(el); // 확인은 그 표 하나에만 미친다
          if (kind === 'grid' && (run.grids.has(table) || run.approved)) return true; // 표에 넣기는 실행할 때마다, 표마다 한 번 묻는다
          if (run.approved && (kind === 'open' || (['key', 'canvas', 'blank', 'row'].includes(kind) && el === run.seen))) return true; // 한 단계씩: 방금 테두리로 보여 준 바로 그 자리를 보고 눌렀다
          recSpot(s, true, el);
          const q = {danger: `그룹웨어의 ‘${info.name}’ 단추를 누를까요?`, blank: '이름을 알 수 없는 단추입니다. 표시된 자리를 누를까요?', grid: '표에 값을 넣습니다. 넣는 즉시 그룹웨어에 저장되는 표일 수 있습니다. 계속할까요?', open: '이 단계는 새 창을 엽니다. 단추를 누르면 창이 열립니다.', row: `같은 내용의 줄이 여러 개입니다. 표시된 줄(${rNorm(info.name).slice(0, 40)})이 맞나요?`, key: 'Enter 키를 누를까요? 입력이 확정되거나 저장될 수 있습니다.', canvas: '표에서 표시된 자리를 누를까요? 목록 순서가 바뀌었으면 다른 줄일 수 있습니다.', other: `기록할 때는 ‘${info.was}’였는데 지금은 ‘${rNorm(info.name).slice(0, 40)}’입니다. 표시된 자리를 누를까요?`}[kind];
          const v = await recWait('ask', {q, kind, yes: kind === 'danger' ? `‘${rNorm(info.name).slice(0, 20)}’ 누르기` : {grid: '값 넣기', open: '새 창 열기', row: '이 줄이 맞음'}[kind] || '누르기'});
          recSpotOff();
          if (v === 'yes' && kind === 'grid') run.grids.add(table);
          if (v === 'no' && kind === 'danger') run.left = rNorm(info.name).slice(0, 40);
          run.state = 'run'; recRunDraw();
          return v === 'yes';
        },
        onFail: async (s, k, res) => { recSpot(s, true); const c = s.nextAction || s; let v = await recWait('fail', {err: R.rcErrorText(res.detail, s), canOpt: /찾지 못했습니다/.test(res.detail) && ['click', 'dblclick', 'check'].includes(c.type)}); if (v === 'opt') { run.opts.push(k); v = 'skip'; } recSpotOff(); run.state = 'run'; recRunDraw(); return v; },
      });
      r = run.stop ? {ok: false, at: 0, results: [{ok: false, stopped: true, detail: '사용자가 중단'}]} : await player.play(m, {vars});
    } catch (e) { r = {ok: false, at: 0, results: [{ok: false, stopped: run.stop, detail: `${e && e.message ? e.message : e}`}]}; run.log[0] = r.results[0]; }
    finally { clearInterval(escT); AUTO.running = false; AUTO.allow = false; player = null; escs.forEach(d => { try { d.removeEventListener('keydown', onEsc, true); } catch {} }); }
    const n = m.steps.length, skipped = r.skipped || 0, verified = !!(r.ok && !skipped && m.steps.some(s => s.type === 'assert')), bad = r.ok ? null : r.results[r.at] || {}, why = bad && !bad.stopped ? ' ' + R.rcErrorText(bad.detail, m.steps[r.at]) : run.why ? ' ' + run.why : bad && recRunMoved() ? ' 처리 창의 화면이 닫히거나 바뀌었습니다.' : '';
    const summary = r.ok ? `${n}단계를 마쳤습니다${skipped ? `(${skipped}단계 건너뜀)` : ''}. ${(m.notes || []).includes('hwp') ? '한글 본문은 직접 쓰세요.' : (m.notes || []).includes('file') ? '파일은 직접 첨부하세요.' : verified ? '확인 단계도 통과했습니다.' : '화면에서 결과를 확인하세요.'}` : `${run.left ? `‘${run.left}’ 누르기 전에 끝냈습니다.` : `${r.at + 1}단계에서 멈췄습니다.${why}`}${r.at ? ' 앞에서 넣은 값은 화면에 남아 있습니다.' : ''}`;
    const cur = macroFind(id);
    if (cur) {
      cur.last = {at: Date.now(), ok: r.ok, step: r.at + 1, ...(run.left ? {left: run.left} : {})};
      for (const k of run.opts) { const x = cur.steps[k] && (cur.steps[k].nextAction || cur.steps[k]); if (x) x.opt = true; }
      if (!run.many) for (const v of list) if (!v.secret) { // 여러 건으로 붙여 넣은 값은 저장하지 않는다
        cur.vars = cur.vars || {}; cur.vars[v.name] = vars[v.name]; }
      const now = recScreenNow(); if (r.ok && !skipped && now && now.again && !(cur.screen && cur.screen.url)) cur.screen = {title: now.title, url: now.url, at: now.at}; // 가져온 작업은 처음 성공한 화면을 기억한다
      macroPut(cur);
    }
    logActionRecord({command: `작업 실행: ${m.name}`, type: '기록기', target: m.name, summary, steps: r.results.map((x, k) => `${k + 1}. ${m.steps[k] ? R.rcStepText(m.steps[k]).what : ''} · ${x.skipped ? '건너뜀' : x.ok ? '마침' : R.rcErrorText(x.detail, m.steps[k])}`), status: r.ok ? (verified ? 'success' : 'executed') : run.left ? 'executed' : 'error', verified});
    const shown = !!root.querySelector('#recplay');
    const q = recQueue && recQueue.id === id ? recQueue : null;
    if (q && q.at + 1 >= q.rows.length) recQueue = null;
    Object.assign(run, {state: 'done', end: q ? `${q.at + 1}/${q.rows.length}번째 건: ${summary}` : summary, next: recQueue ? `다음 건 (${recQueue.at + 2}/${recQueue.rows.length})` : '', bad: !r.ok && !(bad.stopped && !why), halt: !r.ok, at: r.ok ? n - 1 : r.at});
    if (shown) recRunDraw(); else { recRunEnd(); toast(`${m.name}: ${summary}`); }
  }
