// GW 비서 · 기록기가 그룹웨어 화면에서 '무엇을 눌렀는지'를 읽고 다시 찾는 곳 (이름표·표의 줄과 칸·고르기 칸·위험 단추)
// 기록과 실행은 safety/recorder.js, 화면은 safety/recorder-view.js · recorder-run.js.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // 위험 단추 판정(recDanger)과 글자 정리(rNorm)는 본 번들에 남는 safety/recorder-guard.js 에 있다.
  // 매뉴얼·공지처럼 가끔만 뜨는 안내창의 단추. 다음에 안 떠도 멈추지 않게 한다.
  const recNotice = el => { const t = recDialogText(el); return !!t && t.length <= 800 && REC_NOTICE.test(t) && !recDanger(el); };
  // 단추인데 글자·이름이 하나도 없으면(아이콘) 무엇인지 알 수 없다. 입력 칸에 붙은 고르기 아이콘은 그 칸 이름으로 부른다.
  const recBlank = el => { const b = el.closest && el.closest(GW_SEL.clickable); return !!b && ![b.innerText, b.value, b.getAttribute('aria-label'), b.title, ...recInner(b)].some(x => rNorm(x)) && !recPickName(b); };
  function recPickName(b) {
    for (let n = b.parentElement, i = 0; n && i < 3; n = n.parentElement, i++) {
      if (n.matches('td, tr, form, body')) break;
      const inp = [...n.querySelectorAll('input')].filter(x => x.type !== 'hidden');
      if (inp.length && inp.length <= 2) return recFieldName(inp[0]);
      if (inp.length) break;
    }
    return '';
  }
  // 이름표 안에 다른 단추(중요 표시 등)가 있으면 첫 줄만 이름이다.
  const recLabelText = lb => rNorm(String(lb.innerText || '').trim().split('\n')[0]) || rNorm(lb.textContent);
  const recFieldName = el => { const lb = recLabelOf(el), t = lb ? recLabelText(lb) : ''; return ((t && t.length <= 25 && t) || rNorm(el.getAttribute('placeholder')) || rNorm(el.getAttribute('aria-label')) || '').slice(0, 30); };

  // ---------- 화면 틀 ----------
  function recFrames(rootDoc) {
    const list = [{doc: rootDoc, path: []}];
    const walk = (doc, path) => {
      [...doc.querySelectorAll('iframe')].forEach((ifr, idx) => {
        try { const sub = ifr.contentDocument; if (sub) { const np = [...path, idx]; list.push({doc: sub, path: np}); walk(sub, np); } } catch {}
      });
    };
    walk(rootDoc, []);
    return list;
  }
  function recFrameDoc(rootDoc, framePath = []) {
    let cur = rootDoc;
    for (const idx of framePath) { const ifr = cur.querySelectorAll('iframe')[idx]; if (!ifr || !ifr.contentDocument) return null; cur = ifr.contentDocument; }
    return cur;
  }
  /** 새 창이 어떤 화면인지. 문서 번호·창 번호처럼 열 때마다 바뀌는 값은 뺀다. */
  const recWinKey = doc => { try { const h = doc.location.hash.replace(/^#\/?/, ''), q = new URLSearchParams(h.split('?')[1] || doc.location.search); return [doc.location.pathname, h.split('?')[0], q.get('MicroModuleCode') || '', q.get('callComp') || ''].join('|').slice(0, 200); } catch { return ''; } };
  // 한글(HWP) 본문 틀: 글자가 그림으로 그려져 기록할 수 없다.
  const recIsHwp = doc => { try { return /hwpctrl|hwpBuild/i.test(doc.location.pathname) || /hwp/i.test((doc.defaultView.frameElement || {}).src || '') || !!(doc.defaultView.parent !== doc.defaultView && /hwpctrl|hwpBuild/i.test(doc.defaultView.parent.location.pathname)); } catch { return false; } };

  /** 화면이 idle(ms) 동안 바뀌지 않을 때까지 기다린다. 계속 바뀌는 화면이면 max 까지만. 막 연 화면은 단추가 보여도 아직 눌리지 않는다. */
  const recBusy = doc => [...doc.querySelectorAll('[class*="OBTLoading_windowBackground"], [class*="OBTLoading_root"]')].some(rVisible); // 그룹웨어의 '불러오는 중' 가림막
  function recQuiet(doc, idle, max) {
    return new Promise(done => {
      let last = Date.now(); const t0 = last, mo = new doc.defaultView.MutationObserver(() => { last = Date.now(); });
      mo.observe(doc.documentElement, {childList: true, subtree: true, characterData: true});
      const t = setInterval(() => { const n = Date.now(), busy = recBusy(doc); if (busy) last = n; if (n - last >= idle || n - t0 >= (busy ? max + 15000 : max)) { clearInterval(t); mo.disconnect(); done(); } }, 50);
    });
  }

  // ---------- 이름표와 자리 ----------
  const REC_DATA_ATTRS = ['data-testid', 'data-id', 'data-code', 'data-name', 'name'];
  const REC_LABEL = 'label, .obt-label, th, .form-label';
  // 이름표에 딸린 칸들: for 로 가리킨 칸 → 이름표 다음부터 다음 이름표 앞까지 → 같은 줄 전체. 한 줄에 이름표가 둘이어도 제 칸을 먼저 찾는다.
  function recLabelFields(doc, lb, tag, near) {
    const out = [], forId = lb.getAttribute('for'), t = forId && doc.getElementById(forId);
    if (t) out.push(t);
    const cell = lb.closest('th, td') || lb;
    if (near) for (let n = cell.nextElementSibling; n && !n.matches(REC_LABEL); n = n.nextElementSibling) { if (n.matches(tag)) out.push(n); out.push(...n.querySelectorAll(tag)); }
    const scope = lb.closest('tr, .obt-field, .form-group, div') || lb.parentElement;
    if (scope) out.push(...scope.querySelectorAll(tag));
    return out;
  }
  function recLabelOf(el) {
    const doc = el.ownerDocument, own = el.id && doc.querySelector(`label[for=${JSON.stringify(el.id)}]`);
    if (own) return own;
    for (let n = el.closest('td'); n; n = n.previousElementSibling) if (n.matches('th')) return n;
    const row = el.closest('tr, .obt-field, .form-group');
    return row && row.querySelector(REC_LABEL);
  }
  /** 후보가 가리키는 요소들(보이는 것이 있으면 보이는 것만). 기록할 때와 실행할 때 같은 목록에서 같은 순번을 쓴다. */
  function recPool(doc, cand) {
    const tag = cand.tag || '*';
    let list = [];
    try {
      if (cand.by === 'data' || cand.by === 'css') list = [...doc.querySelectorAll(cand.value)];
      else if (cand.by === 'aria') list = [...doc.querySelectorAll(`${tag}[aria-label=${JSON.stringify(cand.value)}]`)];
      else if (cand.by === 'placeholder') list = [...doc.querySelectorAll(`${tag}[placeholder=${JSON.stringify(cand.value)}]`)];
      else if (cand.by === 'comp') list = [...doc.querySelectorAll(REC_PICK)].filter(e => recFieldName(e) === cand.value);
      else if (cand.by === 'label') list = [...new Set([...doc.querySelectorAll(REC_LABEL)].filter(l => rNorm(l.textContent) === cand.value).flatMap(l => recLabelFields(doc, l, tag, cand.v === 2)))]; // v 가 없는 예전 기록은 예전 순서 그대로 찾는다
      else if (cand.by === 'text') list = [...doc.querySelectorAll(tag)].filter(el => el.children.length <= 3 && rNorm(el.innerText || el.textContent) === cand.value);
    } catch { return []; }
    const vis = list.filter(rVisible);
    return vis.length ? vis : list;
  }
  function recQuery(doc, cand) { const pool = recPool(doc, cand); return pool[cand.nth ?? 0] || pool[0] || null; }
  function recSelectors(el) {
    const doc = el.ownerDocument, tag = el.tagName.toLowerCase(), raw = [];
    if (el.matches(REC_PICK) && recFieldName(el)) raw.push({by: 'comp', value: recFieldName(el), tag});
    for (const a of REC_DATA_ATTRS) { const v = el.getAttribute(a); if (v) raw.push({by: 'data', value: `${tag}[${a}=${JSON.stringify(v)}]`, tag}); }
    const aria = rNorm(el.getAttribute('aria-label')); if (aria) raw.push({by: 'aria', value: aria, tag});
    const ph = rNorm(el.getAttribute('placeholder')); if (ph) raw.push({by: 'placeholder', value: ph, tag});
    const lb = recLabelOf(el);
    const lbTxt = lb ? rNorm(lb.textContent) : '';
    if (lbTxt && lbTxt.length <= 25) raw.push({by: 'label', value: lbTxt, tag, v: 2});
    const txt = rNorm(el.innerText || el.textContent);
    if (txt && txt.length <= 40 && el.children.length <= 3 && !['input', 'textarea', 'select'].includes(tag)) raw.push({by: 'text', value: txt, tag});
    const parts = []; let cur = el;
    while (cur && cur.nodeType === 1 && cur !== doc.body && parts.length < 4) {
      const t = cur.tagName.toLowerCase();
      const cls = [...cur.classList].filter(c => /^(obt|OBT|realgrid|dialog|btn|modal|grid|lnb)/.test(c)).slice(0, 2).map(c => `.${CSS.escape(c)}`).join('');
      const sibs = cur.parentElement ? [...cur.parentElement.children].filter(x => x.tagName === cur.tagName) : [];
      parts.unshift(`${t}${cls}${sibs.length > 1 ? `:nth-of-type(${sibs.indexOf(cur) + 1})` : ''}`);
      if (cur.classList.contains('obtdialog') || cur.id) break;
      cur = cur.parentElement;
    }
    if (parts.length) raw.push({by: 'css', value: parts.join(' > '), tag});
    // 이 요소를 실제로 가리키는 후보만 남긴다(다른 칸을 가리키는 이름으로 기록하면 실행할 때 엉뚱한 칸에 넣는다).
    const found = raw.map(c => ({...c, nth: recPool(doc, c).indexOf(el)})).filter(c => c.nth >= 0);
    return found.length ? found : raw.slice(-1).map(c => ({...c, nth: 0}));
  }

  // ---------- 고르기 칸(드롭다운)과 날짜 칸 ----------
  const REC_PICK = '[data-orbit-component="OBTDropDownList"], [data-orbit-component="OBTDropDownList2"]';
  const REC_DATE = '[data-orbit-component*="DatePicker"], [data-orbit-component*="PeriodPicker"], .OBTDatePicker';
  function recPickShown(c) { const i = c.querySelector('#inputElement') || c.querySelector('input'); return rNorm(i ? i.value || i.innerText : c.innerText); }
  const recListOf = li => li.closest('ul, ol, [role="listbox"]') || li.parentElement;
  const recListTexts = l => [...new Set([...l.querySelectorAll('li, [role="option"]')].map(x => rNorm(x.innerText)).filter(x => x && x.length <= 60))];
  // 펼친 목록의 항목들. 목록은 칸 바깥에 따로 뜬다.
  const recPickItems = doc => [...doc.querySelectorAll('li, [role="option"]')].filter(e => rVisible(e) && !e.closest('nav, .sideLnbMenu, .lnb-container, [data-orbit-component="OBTCardList"], [data-orbit-component="OBTTreeView"]') && rNorm(e.innerText).length <= 60);

  // ---------- 표(RealGrid) ----------
  // 표는 요소.gridView 로 줄과 칸을 읽을 수 있다. 좌표가 아니라 '어느 열, 어떤 내용의 줄'로 기록해 순서가 바뀌어도 같은 줄을 찾는다.
  const recGridOf = el => { for (let n = el; n && n.nodeType === 1; n = n.parentElement) if (n.gridView && typeof n.gridView.getItemCount === 'function') return n; return null; };
  const recGrids = doc => [...doc.querySelectorAll('[data-orbit-component], .rg2-scope')].filter(e => e.gridView && typeof e.gridView.getItemCount === 'function' && rVisible(e));
  const recHead = c => rNorm(c.header && typeof c.header === 'object' ? c.header.text : c.header);
  function recCols(g) { try { return g.getColumns().filter(c => c.visible !== false).map(c => ({f: c.fieldName || c.name, h: recHead(c)})); } catch { return []; } }
  const recSig = g => recCols(g).map(c => c.h).filter(Boolean).slice(0, 8).join('|');
  function recShown(g, i, f) { try { const d = g.getDisplayValues(i); if (d && d[f] != null && d[f] !== '') return rNorm(String(d[f])); } catch {} try { return rNorm(String(g.getValue(i, f) ?? '')); } catch { return ''; } }
  function recIndexOf(g, el) { try { const x = g.getIndexOfElement(el); return x && x.cellType ? x : null; } catch { return null; } }
  // 줄을 알아보는 데 쓰지 않는 열: 계좌·주민번호처럼 남기면 안 되는 것.
  const REC_KEY_SKIP = /계좌|주민|카드번호|연락처|전화|휴대|이메일|주소/;
  // 계좌·카드·전화번호처럼 생긴 값: 구분 기호를 뺀 숫자가 9자리 이상(날짜·쉼표 금액은 아님).
  const recNumeric = v => /^[\d\s-]+$/.test(v) && v.replace(/\D/g, '').length >= 9;
  // 줄 앞의 선택 칸은 표가 줄 번호를 알려 주지 않는다. 같은 높이에 있는 칸의 줄을 읽는다.
  function recBarRow(grid, el) { const y = el.getBoundingClientRect(), mid = y.top + y.height / 2; for (const td of grid.querySelectorAll('td.rg-data-cell')) { const r = td.getBoundingClientRect(); if (r.height && r.top <= mid && r.bottom >= mid) { const x = recIndexOf(grid.gridView, td); if (x) return x.itemIndex; } } return -1; }
  // 지금 열려 있는 칸 편집기. 앞서 쓴 편집기도 크기를 가진 채 남아 있으므로 초점이 있는 것만 믿는다.
  const recEditor = grid => { const a = grid.ownerDocument.activeElement; return a && grid.contains(a) && a.matches('.rg-editor') && a.getBoundingClientRect().height > 5 ? a : null; };
  // 표의 드롭다운 목록은 표 바깥에 뜬다. 그 목록을 연 표를 찾는다.
  function recListGrid(el) { const l = el.closest && el.closest('.rg-dropdownlist'), inp = l && el.ownerDocument.querySelector(`input[aria-owns=${JSON.stringify(l.id)}]`); return inp ? recGridOf(inp) : null; }
  /** 누른 요소가 표 안이면 {grid, i, f, kind}. kind: data(칸) · check(줄 선택) · all(전체 선택) · head(열 머리글) */
  function recCellAt(el) {
    const grid = recGridOf(el);
    if (!grid) return null;
    const g = grid.gridView, edit = el.closest('.rg-editor-container'), bar = el.closest('.rg-checkbar-cell, .rg-checkbar-head');
    if (bar) { if (bar.classList.contains('rg-checkbar-head')) return {grid, i: -1, f: '', kind: 'all'}; const i = recBarRow(grid, bar); return i < 0 ? null : {grid, i, f: '', kind: 'check'}; }
    const x = (!edit && recIndexOf(g, el)) || (edit && g.getCurrent()) || null;
    if (!x) return null;
    const type = String(x.cellType || ''), f = x.fieldName || x.column || '';
    if (type === 'header') return {grid, i: -1, f, kind: 'head'};
    if (x.itemIndex < 0) return null;
    return {grid, i: x.itemIndex, f, kind: 'data', edit: !!edit};
  }
  // 줄을 알아볼 값들. 누른 칸 다음에는 목록에서 드물게 나오는 값(날짜·제목 등)부터 쓴다. 모든 줄에 똑같은 부서명으로는 줄을 가릴 수 없다.
  function recRowKeys(g, i, f, cols = recCols(g)) {
    const m = Math.min(g.getItemCount(), 200), often = k => { let c = 0; for (let r = 0; r < m; r++) if (recShown(g, r, k[0]) === k[2]) c++; return c; };
    return cols.filter(c => c.h && !REC_KEY_SKIP.test(c.h)).map(c => [c.f, c.h, recShown(g, i, c.f)]).filter(k => k[2] && k[2] !== '0' && k[2].length <= 80 && !recNumeric(k[2])).map((k, n) => ({k, n, r: k[0] === f ? 0 : often(k)})).sort((a, b) => a.r - b.r || a.n - b.n).slice(0, 8).map(x => x.k);
  }
  function recCellInfo(at, edited) {
    const g = at.grid.gridView, doc = at.grid.ownerDocument, id = at.grid.getAttribute('data-orbit-id') || '', sig = recSig(g), same = recGrids(doc).filter(e => (e.getAttribute('data-orbit-id') || '') === id && recSig(e.gridView) === sig);
    const n = g.getItemCount(), cols = recCols(g), col = cols.find(c => c.f === at.f);
    const cell = {id, sig, nth: Math.max(0, same.indexOf(at.grid)), f: at.f, h: (col && col.h) || '', kind: at.kind};
    if (at.i >= 0 && ['data', 'check'].includes(at.kind)) {
      // 이번 기록에서 값을 넣은 줄은 내용이 바뀐다. 넣기 전의 내용에서 바뀐 열을 뺀 것으로 알아본다.
      const e = edited && edited(at.grid, at.i), keys = (e ? e.keys.filter(k => !e.f.has(k[0])) : recRowKeys(g, at.i, at.f, cols)).slice(0, 5);
      cell.row = {i: at.i, last: at.i === n - 1, keys};
    }
    return cell;
  }
  function recFindGrid(doc, cell) {
    const by = recGrids(doc).filter(e => (e.getAttribute('data-orbit-id') || '') === cell.id && recSig(e.gridView) === cell.sig);
    return by[cell.nth] || by[0] || null;
  }
  // 정렬해도 바뀌지 않는 줄의 고유 번호.
  const recRowId = (g, i) => { try { return g.getDataRow(i); } catch { return -1; } };
  /** 기록한 줄과 내용이 같은 줄. 하나뿐일 때만 확신한다. 순번으로 찾은 줄은 비어 있는 새 줄일 때만 확신한다. {i, sure} 또는 null */
  function recFindRow(g, row) {
    const n = g.getItemCount(); if (!n || !row) return null;
    if (!row.keys.length) { const i = row.last ? n - 1 : row.i; return i < n ? {i, sure: recCols(g).every(c => ['', '0'].includes(recShown(g, i, c.f)))} : null; }
    const hit = [];
    for (let i = 0; i < n; i++) if (row.keys.every(k => recShown(g, i, k[0]) === k[2])) hit.push(i);
    return !hit.length ? null : {i: hit.length > 1 && hit.includes(row.i) ? row.i : hit[0], sure: hit.length === 1};
  }
  // 그 칸의 화면 요소. 줄이 화면 밖이면 먼저 그 줄로 옮긴다.
  function recCellEl(grid, i, f, kind) {
    const g = grid.gridView;
    if (kind === 'all') return grid.querySelector('.rg-checkbar-head input, .rg-checkbar-head');
    if (kind === 'check') return [...grid.querySelectorAll('.rg-checkbar-cell')].filter(e => recBarRow(grid, e) === i).map(e => e.querySelector('input') || e)[0] || null;
    for (const e of grid.querySelectorAll('td')) {
      const x = recIndexOf(g, e); if (!x) continue;
      if (kind === 'head' ? x.cellType === 'header' && x.fieldName === f : x.itemIndex === i && (x.fieldName || x.column) === f && x.cellType === 'data') return e;
    }
    return null;
  }

  // ---------- 값 넣기와 누르기 ----------
  function recSetValue(el, val) {
    const win = el.ownerDocument.defaultView;
    const proto = el instanceof win.HTMLTextAreaElement ? win.HTMLTextAreaElement.prototype : el instanceof win.HTMLSelectElement ? win.HTMLSelectElement.prototype : win.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, val); else el.value = val;
    el.dispatchEvent(new win.InputEvent('input', {bubbles: true, cancelable: true, data: String(val)}));
    el.dispatchEvent(new win.Event('change', {bubbles: true, cancelable: true}));
  }
  // 글 편집 영역(메일 본문 등)은 사람이 친 것처럼 그 문단만 바꾼다. 통째로 바꾸면 서명·표 같은 서식이 사라진다.
  const REC_BLOCK = 'p, div, td, li, h1, h2, h3, h4, blockquote';
  function recBlockOf(host) {
    const sel = host.ownerDocument.defaultView.getSelection(); let n = sel && sel.anchorNode; n = n && n.nodeType === 3 ? n.parentElement : n;
    const b = n && n.closest && n.closest(REC_BLOCK);
    return b && b !== host && host.contains(b) ? b : host;
  }
  const recIsRich = el => !!(el && !/^(?:INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el.isContentEditable || el.ownerDocument.designMode === 'on'));
  function recSetRich(el, val) {
    const doc = el.ownerDocument, sel = doc.defaultView.getSelection(), lines = String(val).split('\n');
    const host = el.closest('[contenteditable="true"]') || doc.body; host.focus();
    sel.removeAllRanges(); const r = doc.createRange(); r.selectNodeContents(el); sel.addRange(r);
    lines.forEach((t, i) => { if (i) doc.execCommand('insertParagraph'); if (t) doc.execCommand('insertText', false, t); else if (!i) doc.execCommand('delete'); });
  }
  const REC_CODES = {Enter: 13, Escape: 27, ' ': 32, Tab: 9};
  function recKey(el, key, ctrlKey = false) {
    const w = el.ownerDocument.defaultView, o = {key, code: key === ' ' ? 'Space' : key, keyCode: REC_CODES[key] || 0, which: REC_CODES[key] || 0, ctrlKey: !!ctrlKey, bubbles: true, cancelable: true};
    el.dispatchEvent(new w.KeyboardEvent('keydown', o)); if (el.isConnected) el.dispatchEvent(new w.KeyboardEvent('keyup', o));
  }
  function recMouse(el, x, y, dbl = false) {
    const doc = el.ownerDocument, win = doc.defaultView, top = doc.elementFromPoint(x, y), to = top && el.contains(top) ? top : el;
    for (let n = 1; n <= (dbl ? 2 : 1); n++) for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', ...(n === 2 ? ['dblclick'] : [])]) {
      const at = to.isConnected ? to : el; if (!at.isConnected) return; // 누르는 순간 화면이 바뀌면 나머지는 보내지 않는다
      const C = /^pointer/.test(type) && win.PointerEvent ? win.PointerEvent : win.MouseEvent;
      at.dispatchEvent(new C(type, {view: win, bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: /down$/.test(type) ? 1 : 0, detail: n, ...(C === win.MouseEvent ? {} : {pointerId: 1, pointerType: 'mouse', isPrimary: true})}));
      if (type === 'mousedown') { const f = at.closest('input, textarea, select, button, a, [tabindex]'); if (f) try { f.focus({preventScroll: true}); } catch {} }
    }
  }
