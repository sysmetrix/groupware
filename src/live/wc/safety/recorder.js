// GW 비서 · 그룹웨어 기록기 엔진 (동작 기록 · 재생)
// 처리 창(#frame)과 그 화면이 연 새 창에서 누르고 입력하고 고른 것을 기록해 두었다가 같은 순서로 재생한다.
// 비밀번호 입력은 기록하지 않고, 상신·결재·발송·삭제 같은 비가역 버튼은 재생 때마다 사용자 확인을 받는다.
// 화면에서 자리를 읽고 찾는 일은 safety/recorder-target.js 가 맡는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // getRootDocs(): [처리 창 문서, 새 창 1, 새 창 2 …] (닫힌 창은 null). onNote(kind): 기록할 수 없는 곳을 만졌을 때 알린다.
  // trustedOnly: 사람이 직접 누른 것만 기록한다(그룹웨어 화면이 스스로 만든 클릭이 섞이면 재생 때 두 번 눌린다).
  function createRecorder({getRootDocs, onStep, onNote = () => {}, onDoc = () => {}, trustedOnly = true}) {
    let active = false, steps = [], cleanups = [], typeTimer = null, pendingType = null, down = null, watch = null, rich = null;
    const attached = new WeakSet(), touched = new Map(); // touched: 이번 기록에서 값을 넣은 표의 줄 → {keys: 넣기 전 내용, f: 값을 넣은 열}
    const sensitive = el => { if (!el || el.nodeType !== 1) return false; const t = (el.getAttribute('type') || '').toLowerCase(), a = (el.getAttribute('autocomplete') || '').toLowerCase(); return t === 'password' || a.includes('password'); };
    const flush = () => { if (typeTimer) { clearTimeout(typeTimer); typeTimer = null; } if (pendingType) { const s = pendingType; pendingType = null; steps.push(s); onStep(s); } };
    const push = s => { flush(); const step = {id: `s${steps.length + 1}`, ...s}; steps.push(step); onStep(step); return step; };
    const rowKey = (grid, i) => `${recGrids(grid.ownerDocument).indexOf(grid)}:${i}`;
    const edited = (grid, i) => touched.get(rowKey(grid, i));
    const cellStep = (grid, i, f) => { const k = rowKey(grid, i); if (!touched.has(k)) touched.set(k, {keys: recRowKeys(grid.gridView, i, ''), f: new Set()}); touched.get(k).f.add(f); return recCellInfo({grid, i, f, kind: 'data'}, edited); };
    // 자리 이름(선택자)은 이름표 전체 글자로 찾고, 보여 주는 이름만 짧게 따로 둔다.
    const named = el => { const n = recFieldName(el), lb = recLabelOf(el); return n && lb && n !== rNorm(lb.textContent) ? {name: n} : {}; };
    const ours = t => !!(t && t.closest && t.closest('[id^="bwyfgw"]')); // 비서가 그 창에 얹은 단추

    // 누른 자리를 단계로 만든다. 기록할 것이 없으면 null.
    const describe = (t, e, at) => {
      const win = t.ownerDocument.defaultView;
      if (!(t instanceof win.Element) || /^(?:HTML|BODY)$/.test(t.tagName) || sensitive(t) || ours(t) || recIsRich(t)) return null; // 글 편집 영역은 입력으로만 기록한다(쓴 글이 단추 이름으로 남지 않게)
      const lg = recListGrid(t); // 표 안 드롭다운에서 고른 항목
      if (lg) { const it = t.closest('.rg-dropdown-item'), cur = lg.gridView.getCurrent(); return it && cur && cur.itemIndex >= 0 ? {...at, type: 'pick', cell: cellStep(lg, cur.itemIndex, cur.fieldName || cur.column), value: rNorm(it.innerText), options: [...it.parentElement.querySelectorAll('.rg-dropdown-item')].map(x => rNorm(x.innerText)).filter(Boolean).slice(0, 80).map(x => [x, x])} : null; }
      const c = recCellAt(t);
      if (c) { if (c.edit) return t.closest('button, [class*="button"]') ? {...at, type: 'click', cell: recCellInfo(c, edited), part: 'button', label: ''} : null; return {...at, type: c.kind === 'check' || c.kind === 'all' ? 'check' : 'click', cell: recCellInfo(c, edited), label: '', live: c}; }
      if (recGridOf(t)) return null; // 표의 스크롤 막대·빈 곳
      const canvas = t.closest('canvas');
      if (canvas) { const r = canvas.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? {...at, type: 'canvasClick', selectors: recSelectors(canvas), rx: +((e.clientX - r.left) / r.width).toFixed(4), ry: +((e.clientY - r.top) / r.height).toFixed(4), dbl: false} : null; }
      const btn = t.closest(`${GW_SEL.clickable}, [role="tab"], [role="menuitem"], label`), a = btn || t, tag = a.tagName.toLowerCase(), ty = (a.type || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) && !['button', 'submit', 'checkbox', 'radio'].includes(ty)) return tag === 'select' ? null : {...at, type: 'click', focus: true, ro: !!a.readOnly, selectors: recSelectors(a), label: '', ...named(a)};
      const box = tag === 'label' ? a.control : a;
      if (box && (box.tagName || '').toLowerCase() === 'input' && ['checkbox', 'radio'].includes((box.type || '').toLowerCase())) return null; // change에서 기록(이름표를 눌러도 한 번만)
      const label = rNorm(a.innerText || a.value || a.getAttribute('aria-label'));
      if (!btn) { // 단추가 아닌 곳: 글자가 짧거나 누를 수 있는 모양일 때만. 빈 곳을 누른 것은 기록하지 않는다.
        const r = a.getBoundingClientRect(), pointer = win.getComputedStyle(a).cursor === 'pointer';
        if (label.length > 60 || (!label && !pointer && (r.width > 48 || r.height > 48))) return null;
      }
      const near = !label && btn ? recPickName(a) : '', base = {...at, type: 'click', selectors: recSelectors(a), label: label.slice(0, 40), ...(near ? {near} : {}), ...(recNotice(a) ? {opt: true} : {})};
      const risk = recDanger(a);
      return risk ? {...at, type: 'confirm', message: `비가역 버튼(“${risk}”) 실행 전 확인이 필요합니다.`, nextAction: base} : base;
    };
    const values = c => [...c.querySelectorAll('input')].map(i => i.value);
    // 고르기 칸·날짜 칸은 누른 순서가 아니라 고른 결과를 기록한다: 그 칸을 열고 고른 클릭(made)만 '무엇을 골랐는지' 한 단계로 바꾼다.
    const swap = (w, made) => { flush(); const k = steps.findIndex(s => s.made === w), rest = steps.filter(s => s.made !== w); rest.splice(k < 0 ? rest.length : k, 0, ...made.map((s, i) => ({id: `s${i}`, ...s, made: w}))); steps = rest; onStep(steps[steps.length - 1]); };
    const settle = (w = watch) => {
      if (!w || !active || w.done) return;
      if (!w.c) { const hit = w.all.find(x => x[0].isConnected && recPickShown(x[0]) !== x[1]); if (!hit) return; w.c = hit[0]; w.was = hit[1]; } // 스스로 펼쳐진 목록에서 골랐다: 값이 바뀐 칸을 찾는다
      if (!w.c.isConnected) return;
      if (w.kind === 'pick') {
        const now = recPickShown(w.c); if (!now || (now === w.was && w.clicks < 2)) return;
        w.done = true; swap(w, [{...w.at, type: 'pick', selectors: recSelectors(w.c), value: now, ...(w.items.length ? {options: w.items.map(x => [x, x])} : {})}]); return;
      }
      // 달력이 닫혔으면(마지막에 누른 단추가 사라짐) 고른 결과를 남긴다. 원래와 같은 날을 골랐어도 남겨야 다음에 그 날짜가 들어간다.
      const now = values(w.c), inputs = [...w.c.querySelectorAll('input')], closed = w.clicks > 1 && w.last && !rVisible(w.last);
      if (!closed && now.every((v, i) => v === w.was[i])) return;
      const days = {오늘: ['today', 'today'], 내일: ['tomorrow', 'tomorrow'], 당월: ['first', 'last']}[w.hint];
      swap(w, now.map((v, i) => v && {...w.at, type: 'type', selectors: recSelectors(inputs[i]), value: v, ...(now.length === 2 ? {side: i ? 'to' : 'from'} : {}), ...(days && R.rcDayKinds(v).some(x => x[0] === days[i]) ? {day: days[i], like: v} : {})}).filter(Boolean));
      if (closed) w.done = true;
    };
    const endWatch = () => { if (watch) { settle(); watch = null; } };
    // 누른 곳이 지금 보고 있는 고르기 칸·달력에 딸린 곳인가. 아니면 그 칸의 일은 끝난 것이다.
    const inWatch = (w, t) => (w.c && w.c.contains(t)) || (w.kind === 'pick' ? !!t.closest('li, [role="option"]') && !w.had.has(recListOf(t.closest('li, [role="option"]'))) : !!t.closest('[class*="DateField"], [class*="DatePicker"], [class*="alendar"]'));
    const commit = dbl => {
      const d = down; if (!d || d.done) return; d.done = true;
      let s = d.step;
      const w = d.of; if (w) { w.clicks++; w.last = d.el; if (w.kind === 'date' && d.text !== '확인') w.hint = d.text; if (d.items && w.kind === 'pick') w.items = d.items; }
      if (s) {
        const live = s.live; if (live) { s = {...s}; delete s.live; if (s.type === 'check') { // 선택은 클릭이 끝난 뒤에 바뀐다
          const on = () => { try { return s.cell.kind === 'all' ? !!live.grid.gridView.isAllChecked() : !!live.grid.gridView.isCheckedItem(live.i); } catch { return true; } };
          s.checked = !on(); const g0 = steps.length; setTimeout(() => { const x = steps[g0]; if (x && x.type === 'check' && x.cell) { x.checked = on(); onStep(x); } }, 150);
        } }
        if (d.of) s.made = d.of;
        if (dbl && s.type === 'click') s.type = 'dblclick'; if (dbl && s.type === 'canvasClick') s.dbl = true;
        push(s);
      }
      if (w) for (const ms of [250, 700]) setTimeout(() => settle(w), ms);
    };
    const bind = (doc, path, w) => {
      if (!doc || attached.has(doc)) return;
      attached.add(doc); onDoc(doc);
      const win = doc.defaultView, at = {frame: path, ...(w ? {win: w, wk: recWinKey(getRootDocs()[w] || doc)} : {})};
      const byHuman = e => !trustedOnly || e.isTrusted;
      if (recIsHwp(doc)) { // 한글 본문은 기록할 수 없다. 뜻 없는 단계를 남기지 않고 알려만 준다.
        const note = e => { if (active && byHuman(e)) onNote('hwp'); };
        doc.addEventListener('keydown', note, true); cleanups.push(() => doc.removeEventListener('keydown', note, true)); return;
      }
      // 드롭다운은 누르는 순간 화면이 바뀌어 click 이 다른 곳에서 난다. 그래서 자리는 mousedown 때 읽어 둔다.
      const onDown = e => {
        if (!active || !byHuman(e) || e.button) return;
        const t = e.target; if (!t || !t.closest || ours(t)) { down = null; return; }
        if (e.detail > 1 && down && down.done && Date.now() - down.at < 900) { down.again = true; return; }
        flush();
        const pick = t.closest(REC_PICK), date = !pick && t.tagName !== 'INPUT' && t.closest(REC_DATE), c = pick || date;
        if (watch && (watch.done || (c && watch.c !== c) || !inWatch(watch, t))) endWatch();
        if (c && !watch) watch = {c, at, kind: pick ? 'pick' : 'date', was: pick ? recPickShown(c) : values(c), had: new Set(pick ? recPickItems(doc).map(recListOf) : []), clicks: 0, items: []}; // had: 누르기 전부터 펼쳐져 있던 다른 목록
        const opt = !c && t.closest('li, [role="option"]'), floats = opt && recPickItems(doc).includes(opt) && !recGridOf(opt);
        if (floats && !watch) { const all = [...doc.querySelectorAll(REC_PICK)].filter(rVisible).map(x => [x, recPickShown(x)]); if (all.length) watch = {c: null, all, at, kind: 'pick', was: '', had: new Set(), clicks: 1, items: []}; }
        down = {at: Date.now(), el: t, text: rNorm(t.innerText).slice(0, 10), step: describe(t, e, at), done: false, of: watch, items: floats ? recListTexts(recListOf(opt)).slice(0, 80) : null};
      };
      const onUp = e => { if (active && byHuman(e) && down && !down.done) { const d = down; setTimeout(() => { if (down === d) commit(false); }, 60); } };
      const onClick = e => {
        if (!active || !byHuman(e)) return;
        if (e.type === 'dblclick') { // 앞서 기록한 한 번 누르기를 두 번 누르기로 바꾼다
          const s = steps[steps.length - 1]; if (down && down.done && s && ['click', 'canvasClick'].includes(s.type)) { if (s.type === 'click') s.type = 'dblclick'; else s.dbl = true; onStep(s); } return;
        }
        if (e.detail > 1) return;
        if (!e.detail) { const s = describe(e.target, e, at); down = {at: Date.now(), step: s, done: false}; } // 키보드로 누른 단추
        commit(false);
      };
      const onInput = e => {
        if (!active || !byHuman(e)) return;
        const el = e.target;
        if (!el || sensitive(el) || ours(el)) return;
        const tag = (el.tagName || '').toLowerCase(), ty = (el.type || '').toLowerCase();
        if (['checkbox', 'radio', 'file'].includes(ty) || tag === 'select') { if (ty === 'file') onNote('file'); return; }
        const grid = recGridOf(el), keep = s => { clearTimeout(typeTimer); typeTimer = setTimeout(flush, 450); if (s) onStep(s); };
        if (grid) {
          const c = grid.gridView.getCurrent(); if (!c || c.itemIndex < 0) return;
          const f = c.fieldName || c.column, key = `${rowKey(grid, c.itemIndex)}:${f}`;
          if (pendingType && pendingType.key === key) { pendingType.value = el.value; keep(); return; }
          flush(); const cell = cellStep(grid, c.itemIndex, f);
          pendingType = {...at, type: 'type', cell, value: el.value}; Object.defineProperty(pendingType, 'key', {value: key}); keep(); return;
        }
        if (recIsRich(el)) {
          const b = recBlockOf(el), p = rich && rich.step === (pendingType || steps[steps.length - 1]) && rich.start.isConnected && rich.start.parentElement === b.parentElement && (rich.start.compareDocumentPosition(b) & 4 || rich.start === b) ? rich : null;
          if (p) { const ls = []; for (let n = p.start; n; n = n.nextElementSibling) { ls.push(rNorm(n.innerText)); if (n === b) break; } p.step.value = ls.join('\n'); if (!pendingType) onStep(p.step); return; }
          flush(); pendingType = {...at, type: 'type', rich: true, selectors: recSelectors(b), value: b === el ? el.innerText : rNorm(b.innerText)}; rich = {start: b, step: pendingType}; keep(); return;
        }
        const val = el.value, sel = recSelectors(el);
        if (pendingType && !pendingType.cell && (pendingType.win || 0) === (w || 0) && JSON.stringify(pendingType.frame) === JSON.stringify(path) && JSON.stringify(pendingType.selectors[0]) === JSON.stringify(sel[0])) pendingType.value = val;
        else { flush(); pendingType = {...at, type: 'type', selectors: sel, value: val, ...named(el)}; }
        keep();
      };
      // 값이 확정될 때 화면이 모양을 바꾸기도 한다(날짜 줄표, 금액 쉼표). 마지막 입력 단계의 값을 화면의 최종 값으로 맞춘다.
      const onChange = e => {
        if (!active || !byHuman(e)) return;
        const el = e.target;
        if (!el || sensitive(el) || ours(el) || recGridOf(el)) return; // 표의 줄 선택은 누를 때 기록했다
        const tag = (el.tagName || '').toLowerCase(), ty = (el.type || '').toLowerCase();
        if (ty === 'checkbox' || ty === 'radio') push({...at, type: 'check', selectors: recSelectors(el), checked: !!el.checked, label: rNorm((el.closest('label') || el.parentElement)?.innerText).slice(0, 30)});
        else if (tag === 'select') push({...at, type: 'select', selectors: recSelectors(el), value: el.value, label: rNorm(el.selectedOptions && el.selectedOptions[0] ? el.selectedOptions[0].text : '').slice(0, 40), options: [...(el.options || [])].slice(0, 80).map(o => [o.value, rNorm(o.text).slice(0, 80)])});
      };
      const onKey = e => {
        if (!active || !byHuman(e) || e.isComposing || sensitive(e.target) || ours(e.target) || !['Enter', 'Escape'].includes(e.key)) return;
        const t = e.target;
        if (e.key === 'Enter' && !e.ctrlKey && (recIsRich(t) || t.tagName === 'TEXTAREA')) return; // 글 안의 줄바꿈은 입력 값에 들어 있다
        if (/^(?:HTML|BODY)$/.test(t.tagName)) return;
        if (t.closest(GW_SEL.clickable)) return; // 단추 위의 Enter 는 이어지는 click 으로 기록된다
        const grid = recGridOf(t);
        if (grid) { if (e.key === 'Escape' && pendingType && pendingType.cell) { clearTimeout(typeTimer); pendingType = null; } return; } // 표의 Enter 는 값 넣기 단계가 대신 한다
        push({...at, type: 'key', selectors: recSelectors(t), key: e.key, ctrlKey: e.ctrlKey});
      };
      const on = {mousedown: onDown, mouseup: onUp, click: onClick, dblclick: onClick, input: onInput, change: onChange, keydown: onKey};
      for (const k of Object.keys(on)) doc.addEventListener(k, on[k], true);
      const loads = [...doc.querySelectorAll('iframe')]; loads.forEach(ifr => ifr.addEventListener('load', rescanAll));
      const mo = new win.MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.tagName === 'IFRAME' || (n.querySelector && n.querySelector('iframe')))))) rescanAll(); });
      if (doc.documentElement) mo.observe(doc.documentElement, {childList: true, subtree: true});
      cleanups.push(() => { for (const k of Object.keys(on)) doc.removeEventListener(k, on[k], true); loads.forEach(ifr => ifr.removeEventListener('load', rescanAll)); mo.disconnect(); });
    };
    const rescanAll = () => getRootDocs().forEach((root, w) => { if (root) for (const f of recFrames(root)) bind(f.doc, f.path, w); });
    return {
      start() { active = true; steps = []; rescanAll(); },
      rescan: rescanAll,
      pause() { flush(); endWatch(); active = false; },
      resume() { active = true; rescanAll(); },
      paused: () => !active,
      last: () => pendingType || steps[steps.length - 1] || null,
      // 방금 누른 단추가 새 창을 열었다.
      opened(k) {
        const d = down && !down.done && down.step, s = d || steps[steps.length - 1], c = s && (s.type === 'confirm' ? s.nextAction : s);
        if (c && ['click', 'dblclick'].includes(c.type)) c.opens = k;
      },
      drop() { flush(); endWatch(); return steps.pop() || null; },
      stop() { flush(); endWatch(); active = false; cleanups.forEach(fn => { try { fn(); } catch {} }); cleanups = []; return steps.map(s => { const o = {...s}; delete o.made; delete o.live; return o; }); },
      count: () => steps.length + (pendingType ? 1 : 0),
    };
  }

  // ask(kind, info, step): 실행 전에 사람에게 묻는다(없으면 브라우저 확인창). onFail(step, i, res): 'retry' · 'skip' · 그 밖은 중단.
  // ready(win): 그 창의 화면이 열릴 때까지 기다린다. screenOf(win): 그 창의 지금 문서.
  function createPlayer({getRootDocs, onProgress, beforeStep, ask, onFail, screenOf = () => 0, ready = async () => {}, quiet = async () => {}}) {
    let aborted = false, screen0 = 0, win0 = 0, lastTyped = null; const own = new Map(); // own: 이번 실행에서 값을 넣은 새 줄(내용이 없어 순번으로만 아는 줄)의 실제 순번
    // screen0: 이 단계를 시작한 문서. 단계 도중 화면이 새로 열리면 그 화면에는 손대지 않는다.
    const askUser = ask || (async (kind, info) => window.confirm({danger: `비가역 버튼(“${info.name}”)을 누릅니다. 진행할까요?`, key: 'Enter, Space 또는 Ctrl 조합 키를 누릅니다. 입력 확정·저장이 될 수 있습니다. 진행할까요?', canvas: '그리드(캔버스) 좌표를 클릭합니다. 화면 배율이나 목록 순서가 바뀌었으면 다른 항목이 눌릴 수 있습니다. 진행할까요?', other: `기록한 “${info.was}” 자리에 지금은 “${info.name}”이(가) 있습니다. 그대로 누를까요?`, blank: '이름을 알 수 없는 단추를 누릅니다. 진행할까요?', grid: '표에 값을 넣습니다. 넣는 즉시 저장될 수 있습니다. 진행할까요?', open: '새 창을 엽니다. 진행할까요?'}[kind]));
    const rowOf = el => { const r = el.closest && el.closest('tr, li, [role="row"]'); return r ? rNorm(r.innerText) : ''; };
    const nameOf = el => recDanger(el) || rNorm(el.innerText || el.value || (el.getAttribute && el.getAttribute('aria-label'))) || '';
    const moved = () => screenOf(win0) !== screen0;
    const halt = () => { if (aborted) throw new Error('재생 중단됨'); if (moved()) throw new Error('화면이 새로 열렸습니다'); };
    // 사람이 답하는 사이 화면이 바뀌었으면 누르지 않는다(확인한 단추와 누르는 단추가 같아야 한다).
    const confirmEl = async (kind, el, info, step) => {
      const before = nameOf(el), row = rowOf(el);
      if (!(await askUser(kind, info, step, el))) throw new Error('사용자가 확인하지 않아 중단');
      if (aborted) throw new Error('재생 중단됨');
      if (moved() || !rVisible(el) || nameOf(el) !== before || rowOf(el) !== row) throw new Error('확인하는 사이 화면이 바뀌어 누르지 않았습니다');
    };
    const interp = (str, v) => String(str ?? '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, k) => v[k.trim()] ?? '');
    const docFor = path => { halt(); const top = getRootDocs()[win0]; return top && recFrameDoc(top, path); };
    const waitTarget = async (framePath, selectors, timeoutMs = 8000, label = '') => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const doc = docFor(framePath);
        if (doc) for (const c of selectors || []) {
          const el = recQuery(doc, c);
          if (!rVisible(el)) continue;
          // 이름으로 못 찾고 위치로만 찾았는데 글자가 다르면, 잠시 더 기다린 뒤 다른 단추일 수 있다고 알린다.
          const now = c.by === 'css' && label ? rNorm(el.innerText || el.value || (el.getAttribute && el.getAttribute('aria-label'))).slice(0, 40) : label;
          if (now !== label) { if (Date.now() - t0 < Math.min(2000, timeoutMs / 2)) continue; return {el, used: c, other: now || '이름 없는 자리'}; }
          return {el, used: c};
        }
        await wait(150);
      }
      throw new Error(`요소를 찾지 못했습니다: ${JSON.stringify((selectors || [])[0])}`);
    };
    const rowId = c => JSON.stringify([win0, c.id, c.sig, c.nth, c.row.i]);
    // 표의 칸: 같은 표에서 내용이 같은 줄을 찾는다. 목록이 늦게 채워지므로 기다린다.
    const waitCell = async (step, timeoutMs = 8000) => {
      const t0 = Date.now(), c = step.cell; let grid = null;
      while (Date.now() - t0 < timeoutMs) {
        const doc = docFor(step.frame); grid = doc && recFindGrid(doc, c);
        if (grid) {
          const g = grid.gridView, mine = c.row && !c.row.keys.length ? own.get(rowId(c)) : undefined, mi = mine && mine.grid === grid && mine.id >= 0 ? g.getItemIndex(mine.id) : -1, row = mi >= 0 ? {i: mi, sure: true} : c.row ? recFindRow(g, c.row) : {i: -1, sure: true};
          if (row) {
            const id = row.i >= 0 ? recRowId(g, row.i) : -1; // 찾은 바로 그 줄. 옮겨 가는 사이 정렬되면 처음부터 다시 찾는다
            if (row.i >= 0 && c.f) { g.setCurrent({itemIndex: row.i, fieldName: c.f}); await wait(80); }
            else if (row.i >= 0) { g.setCurrent({itemIndex: row.i}); await wait(80); }
            if (id >= 0 && recRowId(g, row.i) !== id) continue;
            const el = recCellEl(grid, row.i, c.f, c.kind);
            if (rVisible(el)) return {el, grid, g, i: row.i, id, sure: row.sure};
          }
        }
        await wait(150);
      }
      throw new Error(grid ? '표에서 줄을 찾지 못했습니다' : '표를 찾지 못했습니다');
    };
    // 화면이 모양만 바꾼 값은 같은 값으로 본다: 세 자리 쉼표가 붙은 금액, 구분 기호만 다른 여덟 자리 날짜. 문서번호 같은 다른 값은 똑같아야 한다.
    const plain = x => { const t = String(x ?? '').trim(), d = /^(\d{4})([-\/.]?)(\d{2})\2(\d{2})\.?$/.exec(t); return /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(t) ? t.replace(/,/g, '') : d ? d[1] + d[3] + d[4] : t; };
    const sameValue = (a, b) => String(a ?? '') === String(b ?? '') || plain(a) === plain(b);
    const leave = el => { if (lastTyped && lastTyped !== el && lastTyped.isConnected) { try { lastTyped.blur(); } catch {} } if (lastTyped !== el) lastTyped = null; }; // 칸을 벗어나야 값이 확정되는 화면이 많다
    const typeRich = async (step, el, val) => {
      recSetRich(el, val); await wait(150);
      const want = rNorm(String(val).split('\n')[0]), host = el.isConnected ? el : (await waitTarget(step.frame, step.selectors, 1500)).el;
      if (!rNorm(host.innerText).includes(want)) throw new Error('입력 확인 실패: 값이 화면에 유지되지 않았습니다');
    };
    const typeField = async (step, el, val) => {
      const t1 = Date.now(), digits = plain(val) !== String(val) && /^\d+$/.test(plain(val)) ? plain(val) : '';
      // 막 열린 양식은 넣은 값을 한 번 지우기도 한다. 값 넣기는 되풀이해도 같은 결과라 잠시 기다렸다 다시 넣는다(누르는 동작은 되풀이하지 않는다).
      // 날짜·금액 칸은 숫자만 받기도 하므로 번갈아 넣어 본다.
      for (let cur = el, k = 0; ; k++) {
        try { cur.focus({preventScroll: true}); } catch {}
        recSetValue(cur, digits && k % 2 ? digits : val);
        lastTyped = cur;
        await wait(120);
        if (rVisible(cur) && sameValue(cur.value, val)) return;
        if (aborted) throw new Error('재생 중단됨');
        if (Date.now() - t1 > 6000) throw new Error('입력 확인 실패: 값이 화면에 유지되지 않았습니다');
        await wait(k ? 400 : 150);
        cur = (await waitTarget(step.frame, step.selectors, Math.max(300, 6000 - (Date.now() - t1)))).el;
      }
    };
    const dialogs = doc => [...doc.querySelectorAll(REC_DIALOG)].filter(rVisible).length;
    const typeCell = async (step, at, val) => {
      const {grid, g, i} = at, keys = (step.cell.row || {}).keys || [];
      // 쓰기 직전마다: 중지했는지, 화면이 그대로인지, 여전히 그 줄·그 칸인지 다시 본다.
      const same = () => { halt(); const c = g.getCurrent(); if (!grid.isConnected || !c || c.itemIndex !== i || recRowId(g, i) !== at.id || (c.fieldName || c.column) !== step.cell.f || !keys.every(k => recShown(g, i, k[0]) === k[2])) throw new Error('확인하는 사이 화면이 바뀌어 넣지 않았습니다'); };
      const f = step.cell.f, doc = grid.ownerDocument, was = recShown(g, i, f), open = dialogs(doc);
      if (sameValue(was, val)) return;
      try { g.setFocus(); } catch {} g.setCurrent({itemIndex: i, fieldName: f}); await wait(150); g.showEditor();
      let inp = null; for (let k = 0; k < 15 && !inp; k++) { await wait(100); inp = recEditor(grid); }
      if (!inp) throw new Error('이 칸은 지금 고칠 수 없습니다');
      same(); recSetValue(inp, val); same(); recKey(inp, 'Enter');
      if (!keys.length) own.set(rowId(step.cell), {grid, id: at.id});
      for (let k = 0; k < 30; k++) {
        await wait(100); halt();
        const now = recShown(g, i, f);
        if (sameValue(now, val) || (now && now !== was && (now.includes(val) || String(val).includes(now)))) return;
        if (k > 6 && dialogs(doc) > open) return; // 코드 도움창이 떴다. 이어지는 단계가 고른다.
      }
      throw new Error('입력 확인 실패: 값이 화면에 유지되지 않았습니다');
    };
    const pick = async (step, el, val) => {
      if (recPickShown(el) === rNorm(val)) return;
      const doc = el.ownerDocument, lists = () => [...new Set(recPickItems(doc).map(recListOf))];
      const press = x => { halt(); x.scrollIntoView({block: 'nearest'}); const r = x.getBoundingClientRect(); recMouse(x, r.left + r.width / 2, r.top + r.height / 2); };
      // 앞 칸을 확정하면 목록이 스스로 펼쳐지기도 한다. 누구의 목록인지 알 수 없으므로 가림막을 눌러 닫고, 이 칸을 눌러 새로 펼친 목록만 쓴다.
      const r0 = el.getBoundingClientRect(), x0 = r0.left + r0.width / 2, y0 = r0.top + r0.height / 2, veil = doc.elementFromPoint(x0, y0);
      if (veil && !el.contains(veil) && lists().some(l => veil.contains(l) && l !== veil)) { halt(); recMouse(veil, x0, y0); for (let k = 0; k < 15 && lists().some(l => veil.contains(l)); k++) await wait(100); await quiet(doc, step); }
      const had = new Set(lists()); let item = null; press(el.querySelector('#inputElement, input') || el);
      for (let k = 0; k < 20 && !item; k++) { await wait(100); halt(); item = recPickItems(doc).find(x => !had.has(recListOf(x)) && rNorm(x.innerText) === rNorm(val)); }
      if (!item) throw new Error('고를 항목이 없습니다');
      press([...item.querySelectorAll('*')].filter(x => !x.children.length && rNorm(x.innerText) === rNorm(val)).pop() || item);
      for (let k = 0; k < 20; k++) { await wait(100); halt(); if (!el.isConnected || recPickShown(el) === rNorm(val)) return; }
      throw new Error('입력 확인 실패: 고른 값이 화면에 유지되지 않았습니다');
    };
    const exec = async (step, vars) => {
      let confirmed = false, asked = false;
      if (step.type === 'confirm') {
        // 확인 문구는 파일 안의 글이 아니라 실행 시점의 실제 대상 버튼 이름으로 만든다(가져온 기록의 문구 위조 방지)
        const na = step.nextAction;
        if (!na) return '확인함';
        step = na; asked = true;
      }
      win0 = step.win || 0;
      if (win0) await ready(win0, step);
      screen0 = screenOf(win0);
      if (aborted) throw new Error('재생 중단됨');
      const ms = step.timeoutMs || (step.opt ? 2500 : 8000), val = ['type', 'select', 'pick'].includes(step.type) ? interp(step.value, vars) : '';
      let el, used = {by: 'cell', value: ''}, other = '', at = null;
      if (step.cell) { at = await waitCell(step, ms); el = at.el; }
      else ({el, used, other} = await waitTarget(step.frame, step.selectors, ms, ['click', 'dblclick'].includes(step.type) && !step.focus ? step.label : ''));
      leave(el);
      if (!['assert', 'waitFor'].includes(step.type)) { // 눌러서 바뀌는 중인 화면이면 잦아든 뒤에 만진다. 그사이 요소가 새로 그려졌으면 다시 찾는다.
        await quiet(el.ownerDocument, step);
        if (!rVisible(el)) { if (step.cell) { at = await waitCell(step, ms); el = at.el; } else ({el, used, other} = await waitTarget(step.frame, step.selectors, ms, ['click', 'dblclick'].includes(step.type) && !step.focus ? step.label : '')); }
      }
      if (asked || (other && recDanger(el))) { await confirmEl('danger', el, {name: nameOf(el) || '이름 없는 단추', was: step.label || ''}, step); confirmed = true; }
      else if (other) { await confirmEl('other', el, {name: other, was: step.label}, step); }
      if (at && !at.sure) await confirmEl('row', el, {name: rowOf(el)}, step);
      const dl = ['assert', 'waitFor', 'type', 'select', 'pick'].includes(step.type) || step.focus ? '' : recDanger(el); // 값 넣기는 단추를 누르지 않으므로 보호 장치를 풀지 않는다
      const search = step.type === 'key' && step.key === 'Enter' && !step.ctrlKey && el.tagName === 'INPUT' && /검색|찾기|조회/.test(`${el.getAttribute('placeholder') || ''} ${recFieldName(el)}`) && !el.closest(REC_DIALOG); // 찾기 칸의 Enter 는 조회일 뿐이라 묻지 않는다
      if (!search && step.type === 'key' && (step.key === 'Enter' || step.key === ' ' || step.key === 'Spacebar' || step.ctrlKey) && !confirmed) await confirmEl('key', el, {name: step.key}, step);
      if (step.type === 'canvasClick' && !confirmed) await confirmEl('canvas', el, {name: '표'}, step);
      if (dl && !confirmed) { await confirmEl('danger', el, {name: dl, was: step.label || ''}, step); confirmed = true; }
      if (['type', 'pick'].includes(step.type) && step.cell) await confirmEl('grid', el, {name: step.cell.h}, step);
      if (['click', 'dblclick'].includes(step.type) && !step.cell && !dl && !confirmed && !other && recBlank(el)) await confirmEl('blank', el, {name: ''}, step);
      // 브라우저는 사람이 방금 누른 뒤에만 새 창을 허락한다.
      if (step.opens && !confirmed) { const ua = el.ownerDocument.defaultView.navigator.userActivation; if (ua && !ua.isActive) await confirmEl('open', el, {name: step.label || ''}, step); }
      if (aborted) throw new Error('재생 중단됨');
      if (dl) AUTO.allow = true; // 사용자가 확인한 이 한 번의 동작만 가드를 통과시킨다
      try {
      if (!step.cell) el.scrollIntoView({block: 'center', inline: 'center'});
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (step.type === 'click' || step.type === 'dblclick') {
        if (step.part === 'button') { at.g.showEditor(); await wait(200); const b = [...at.grid.querySelectorAll('[class*="rg-editor"] button, [class*="editor-button"], [class*="rg-button"]')].find(rVisible); if (!b) throw new Error('이 칸의 단추를 찾지 못했습니다'); const q = b.getBoundingClientRect(); recMouse(b, q.left + q.width / 2, q.top + q.height / 2); }
        else recMouse(el, x, y, step.type === 'dblclick' && !dl); // 되돌릴 수 없는 단추는 한 번만 누른다
      }
      else if (step.type === 'canvasClick') recMouse(el, r.left + r.width * (step.rx ?? .5), r.top + r.height * (step.ry ?? .5), !!step.dbl);
      else if (['type', 'pick'].includes(step.type) && step.cell) await typeCell(step, at, val);
      else if (step.type === 'pick') await pick(step, el, val);
      else if (step.type === 'type' && recIsRich(el)) await typeRich(step, el, val);
      else if (step.type === 'type' || step.type === 'select') await typeField(step, el, val);
      else if (step.type === 'check' && step.cell) {
        const all = step.cell.kind === 'all', on = () => (all ? at.g.isAllChecked() : at.g.isCheckedItem(at.i));
        if (!!on() !== !!step.checked) { recMouse(el, x, y); await wait(150); if (!!on() !== !!step.checked) { if (all) at.g.checkAll(!!step.checked); else at.g.checkItem(at.i, !!step.checked); await wait(100); } if (!!on() !== !!step.checked) throw new Error('줄을 선택하지 못했습니다'); }
      }
      else if (step.type === 'check') { if (!!el.checked !== !!step.checked) el.click(); }
      else if (step.type === 'key') recKey(el, step.key, step.ctrlKey);
      else if (step.type === 'assert') { const actual = rNorm(el.innerText || el.value || el.textContent), want = interp(step.expectText, vars); if (!want || !actual.includes(want)) throw new Error(`검증 실패: “${want}” ≠ “${actual.slice(0, 40)}”`); }
      } finally { AUTO.allow = false; }
      return `${used.by}: ${String(used.value).slice(0, 40)}`;
    };
    return {
      stop() { aborted = true; },
      async play(macro, {vars = {}, speed = 1, maxRetries = 3} = {}) {
        aborted = false; own.clear();
        const results = [];
        let skipped = 0;
        const skip = (i, none) => { skipped++; results.push({ok: true, skipped: true, none: !!none, detail: none ? '화면에 없어 넘어감' : '건너뜀'}); onProgress(i, results[i]); };
        for (let i = 0; i < macro.steps.length; i++) {
          const step = macro.steps[i];
          if (aborted) { results.push({ok: false, stopped: true, detail: '재생 중단됨'}); onProgress(i, results[i]); return {ok:false, at:i, results}; }
          const go = beforeStep ? await beforeStep(step, i) : true;
          if (!go) { results.push({ok: false, stopped: true, detail: '사용자가 중단'}); onProgress(i, results[i]); return {ok: false, at: i, results}; }
          if (go === 'skip') { skip(i); continue; }
          const t0 = Date.now();
          let res = null;
          for (let a = 1; a <= maxRetries; a++) {
            try { res = {ok: true, detail: await exec(step, vars), ms: Date.now() - t0}; break; }
            catch (e) { if (aborted || !['assert','waitFor'].includes(step.type) || /거부|중단/.test(e.message) || a >= maxRetries) { res = {ok: false, detail: e.message, ms: Date.now() - t0}; break; } await wait(Math.max(150, 400 / speed)); }
          }
          if (!res.ok && (aborted || /중단/.test(res.detail))) res.stopped = true;
          if (!res.ok && !res.stopped && (step.opt || (step.nextAction && step.nextAction.opt)) && /찾지 못했습니다/.test(res.detail)) { skip(i, true); continue; }
          // 실패한 동작을 스스로 되풀이하지 않는다. 다시 할지, 건너뛸지는 사람이 정한다.
          if (!res.ok && !res.stopped && onFail) {
            const next = await onFail(step, i, res);
            if (next === 'retry' && !aborted) { i--; continue; }
            if (next === 'skip' && !aborted) { skip(i); continue; }
          }
          results.push(res); onProgress(i, res);
          if (!res.ok) return {ok: false, at: i, results, skipped};
          await wait(Math.max(50, 250 / speed));
        }
        leave(null); // 마지막 칸의 값도 확정한다
        return {ok: true, at: -1, results, skipped};
      },
    };
  }

  // ---------- 기록기 화면: safety/recorder-view.js · recorder-run.js ----------
