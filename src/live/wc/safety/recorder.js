// GW 비서 · 그룹웨어 기록기 (동작 기록 · 변수화 · 재생)
// 처리 창(#frame)에 열린 그룹웨어 화면에서 클릭·입력·선택을 기록해 두었다가 같은 순서로 재생한다.
// 비밀번호 입력은 기록하지 않고, 상신·결재·발송·삭제 같은 비가역 버튼은 재생 때마다 사용자 확인을 받는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // ---------- 기록/재생 엔진 (의존성 없음) ----------
  const REC_DANGER = /^(?:(?:결재\s*상신|결재상신|상신하기|상신|결재|결재요청|승인요청|일괄결재|임시저장|저장|보관|보내기|발송|회수|삭제|삭제하기|승인|반려|전결|대결|전송|폐기|기안|접수|배부|제출|확정|신청완료|추가신청|신청취소|신청|등록)(?:\(\w+\))?|(?:.*(?:결재\s*상신|결재상신|상신하기|임시저장|일괄결재|승인요청|결재요청|신청완료|신청취소|삭제하기|문서발송|전체삭제|최종승인|최종결재|폐기하기|회수하기|반려하기|발송하기|전송하기|제출하기|저장하기).*)|(?:상신|발송|삭제|폐기|회수|반려|제출|승인)\(\d+건?\))$/;
  // '선택 삭제', '저장 후 닫기'처럼 앞뒤에 말이 붙은 단추도 묻는다. 아닌 것까지 묻는 쪽이 안전하다.
  const REC_RISKY = /(?:상신|결재|삭제|발송|전송|보내기|제출|승인|반려|회수|저장|확정|신청|등록|접수|폐기)(?:하기)?(?:\(\d+건?\))?$|^(?:상신|결재|삭제|발송|전송|제출|승인|반려|회수|저장|확정|등록|폐기)(?:후|및|하고)/;
  const recRisk = label => { const t = String(label || '').replace(/\s+/g, ''); return !!t && (REC_DANGER.test(t) || (t.length <= 20 && REC_RISKY.test(t))); };
  const recInner = b => (b.querySelectorAll ? [...b.querySelectorAll('img[alt],[title],[aria-label]')].slice(0, 5).map(x => x.alt || x.title || x.getAttribute('aria-label')) : []);
  // 클릭 대상(버튼) 이름을 글자, 값, aria-label, title 어디서든 찾아 위험 여부를 판단한다.
  const recDanger = el => { const b = (el.closest && el.closest(GW_SEL.clickable)) || el; return [b.innerText, b.value, b.getAttribute && b.getAttribute('aria-label'), b.title, ...recInner(b)].map(x => rNorm(x).replace(/\s+/g, '')).find(recRisk) || ''; };
  // 단추인데 글자·이름이 하나도 없으면(아이콘) 무엇인지 알 수 없다.
  const recBlank = el => { const b = el.closest && el.closest(GW_SEL.clickable); return !!b && ![b.innerText, b.value, b.getAttribute('aria-label'), b.title, ...recInner(b)].some(x => rNorm(x)); };
  const REC_DATA_ATTRS = ['data-testid', 'data-id', 'data-code', 'data-name', 'name'];
  const rNorm = s => (s || '').replace(/\s+/g, ' ').trim();
  const rVisible = el => !!(el && el.isConnected && el.getClientRects().length > 0);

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
      else if (cand.by === 'label') list = [...new Set([...doc.querySelectorAll(REC_LABEL)].filter(l => rNorm(l.textContent) === cand.value).flatMap(l => recLabelFields(doc, l, tag, cand.v === 2)))]; // v 가 없는 예전 기록은 예전 순서 그대로 찾는다
      else if (cand.by === 'text') list = [...doc.querySelectorAll(tag)].filter(el => el.children.length <= 3 && rNorm(el.innerText || el.textContent) === cand.value);
    } catch { return []; }
    const vis = list.filter(rVisible);
    return vis.length ? vis : list;
  }
  function recQuery(doc, cand) { const pool = recPool(doc, cand); return pool[cand.nth ?? 0] || pool[0] || null; }
  function recSelectors(el) {
    const doc = el.ownerDocument, tag = el.tagName.toLowerCase(), raw = [];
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
  function recSetValue(el, val) {
    const win = el.ownerDocument.defaultView;
    if (el.isContentEditable) { el.focus(); el.textContent = val; el.dispatchEvent(new win.InputEvent('input', {bubbles: true, data: val})); el.dispatchEvent(new win.Event('change', {bubbles: true})); return; }
    const proto = el instanceof win.HTMLTextAreaElement ? win.HTMLTextAreaElement.prototype : el instanceof win.HTMLSelectElement ? win.HTMLSelectElement.prototype : win.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, val); else el.value = val;
    el.dispatchEvent(new win.InputEvent('input', {bubbles: true, cancelable: true, data: String(val)}));
    el.dispatchEvent(new win.Event('change', {bubbles: true, cancelable: true}));
  }
  function recMouse(el, x, y, dbl = false) {
    const win = el.ownerDocument.defaultView;
    for (const type of dbl ? ['mousedown', 'mouseup', 'click', 'mousedown', 'mouseup', 'click', 'dblclick'] : ['mousedown', 'mouseup', 'click'])
      el.dispatchEvent(new win.MouseEvent(type, {view: win, bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 1, detail: type === 'dblclick' ? 2 : 1}));
  }

  // trustedOnly: 사람이 직접 누른 것만 기록한다(그룹웨어 화면이 스스로 만든 클릭이 섞이면 재생 때 두 번 눌린다).
  function createRecorder({getRootDocs, onStep, trustedOnly = true}) {
    let active = false, steps = [], cleanups = [], typeTimer = null, pendingType = null;
    const attached = new WeakSet();
    const sensitive = el => { if (!el || el.nodeType !== 1) return false; const t = (el.getAttribute('type') || '').toLowerCase(), a = (el.getAttribute('autocomplete') || '').toLowerCase(); return t === 'password' || a.includes('password'); };
    const flush = () => { if (typeTimer) { clearTimeout(typeTimer); typeTimer = null; } if (pendingType) { const s = pendingType; pendingType = null; steps.push(s); onStep(s); } };
    const push = s => { flush(); const step = {id: `s${steps.length + 1}`, ...s}; steps.push(step); onStep(step); };
    const bind = (doc, path) => {
      if (!doc || attached.has(doc)) return;
      attached.add(doc);
      const win = doc.defaultView;
      const byHuman = e => !trustedOnly || e.isTrusted;
      const onClick = e => {
        if (!active || !byHuman(e)) return;
        if (e.type === 'click' && e.detail > 1) return; // 더블클릭은 dblclick 한 번만 기록
        const t = e.target;
        if (!(t instanceof win.Element) || sensitive(t) || t.isContentEditable) return; // 글 편집 영역은 입력으로만 기록한다(쓴 글이 단추 이름으로 남지 않게)
        const canvas = t.closest('canvas');
        if (canvas) { const r = canvas.getBoundingClientRect(); if (r.width > 0 && r.height > 0) { push({type: 'canvasClick', frame: path, selectors: recSelectors(canvas), rx: +((e.clientX - r.left) / r.width).toFixed(4), ry: +((e.clientY - r.top) / r.height).toFixed(4), dbl: e.type === 'dblclick'}); return; } }
        const a = t.closest('button, a, .OBTButton, [role="button"], [role="tab"], [role="menuitem"], input[type="button"], input[type="submit"], label') || t;
        const tag = a.tagName.toLowerCase();
        if (['input', 'textarea', 'select'].includes(tag) && !['button', 'submit', 'checkbox', 'radio'].includes((a.type || '').toLowerCase())) return;
        const box = tag === 'label' ? a.control : a;
        if (box && (box.tagName || '').toLowerCase() === 'input' && ['checkbox', 'radio'].includes((box.type || '').toLowerCase())) return; // change에서 기록(이름표를 눌러도 한 번만)
        const label = rNorm(a.innerText || a.value || a.getAttribute('aria-label'));
        const base = {type: e.type === 'dblclick' ? 'dblclick' : 'click', frame: path, selectors: recSelectors(a), label: label.slice(0, 40)};
        if (recRisk(label)) push({type: 'confirm', frame: path, message: `비가역 버튼(“${label}”) 실행 전 확인이 필요합니다.`, nextAction: base}); else push(base);
      };
      const onInput = e => {
        if (!active) return;
        const el = e.target;
        if (!el || sensitive(el)) return;
        const tag = (el.tagName || '').toLowerCase(), ty = (el.type || '').toLowerCase();
        if (ty === 'checkbox' || ty === 'radio' || tag === 'select') return;
        const val = el.isContentEditable ? el.textContent : el.value;
        const sel = recSelectors(el);
        if (pendingType && JSON.stringify(pendingType.frame) === JSON.stringify(path) && pendingType.selectors[0]?.value === sel[0]?.value) pendingType.value = val;
        else { flush(); pendingType = {id: `s${steps.length + 1}`, type: 'type', frame: path, selectors: sel, value: val}; }
        clearTimeout(typeTimer); typeTimer = setTimeout(flush, 450);
      };
      const onChange = e => {
        if (!active) return;
        const el = e.target;
        if (!el || sensitive(el)) return;
        const tag = (el.tagName || '').toLowerCase(), ty = (el.type || '').toLowerCase();
        if (ty === 'checkbox' || ty === 'radio') push({type: 'check', frame: path, selectors: recSelectors(el), checked: !!el.checked, label: rNorm((el.closest('label') || el.parentElement)?.innerText).slice(0, 30)});
        else if (tag === 'select') push({type: 'select', frame: path, selectors: recSelectors(el), value: el.value, label: rNorm(el.selectedOptions && el.selectedOptions[0] ? el.selectedOptions[0].text : '').slice(0, 40), options: [...(el.options || [])].slice(0, 80).map(o => [o.value, rNorm(o.text).slice(0, 80)])});
      };
      const onKey = e => { if (!active || !byHuman(e) || e.isComposing || sensitive(e.target)) return; if (e.key === 'Enter' && !e.ctrlKey && (e.target.isContentEditable || e.target.tagName === 'TEXTAREA')) return; /* 글 안의 줄바꿈은 입력 값에 들어 있다 */ if (['Enter', 'Escape'].includes(e.key)) push({type: 'key', frame: path, selectors: recSelectors(e.target), key: e.key, ctrlKey: e.ctrlKey}); };
      doc.addEventListener('click', onClick, true); doc.addEventListener('dblclick', onClick, true);
      doc.addEventListener('input', onInput, true); doc.addEventListener('change', onChange, true); doc.addEventListener('keydown', onKey, true);
      const rescan = () => { for (const root of getRootDocs()) for (const f of recFrames(root)) bind(f.doc, f.path); };
      doc.querySelectorAll('iframe').forEach(ifr => ifr.addEventListener('load', rescan));
      const mo = new win.MutationObserver(rescan);
      if (doc.documentElement) mo.observe(doc.documentElement, {childList: true, subtree: true});
      cleanups.push(() => { doc.removeEventListener('click', onClick, true); doc.removeEventListener('dblclick', onClick, true); doc.removeEventListener('input', onInput, true); doc.removeEventListener('change', onChange, true); doc.removeEventListener('keydown', onKey, true); mo.disconnect(); });
    };
    const rescanAll = () => { for (const root of getRootDocs()) for (const f of recFrames(root)) bind(f.doc, f.path); };
    return {
      start() { active = true; steps = []; rescanAll(); },
      rescan: rescanAll,
      pause() { flush(); active = false; },
      resume() { active = true; rescanAll(); },
      paused: () => !active,
      last: () => pendingType || steps[steps.length - 1] || null,
      drop() { flush(); return steps.pop() || null; },
      stop() { active = false; flush(); cleanups.forEach(fn => fn()); cleanups = []; return [...steps]; },
      count: () => steps.length + (pendingType ? 1 : 0),
    };
  }

  // ask(kind, info, step): 실행 전에 사람에게 묻는다(없으면 브라우저 확인창). onFail(step, i, res): 'retry' · 'skip' · 그 밖은 중단.
  function createPlayer({getRootDocs, onProgress, beforeStep, ask, onFail, screenOf = () => 0}) {
    let aborted = false, screen0 = 0; // screen0: 이 단계를 시작한 문서. 단계 도중 화면이 새로 열리면 그 화면에는 손대지 않는다.
    const askUser = ask || (async (kind, info) => window.confirm({danger: `비가역 버튼(“${info.name}”)을 누릅니다. 진행할까요?`, key: 'Enter, Space 또는 Ctrl 조합 키를 누릅니다. 입력 확정·저장이 될 수 있습니다. 진행할까요?', canvas: '그리드(캔버스) 좌표를 클릭합니다. 화면 배율이나 목록 순서가 바뀌었으면 다른 항목이 눌릴 수 있습니다. 진행할까요?', other: `기록한 “${info.was}” 자리에 지금은 “${info.name}”이(가) 있습니다. 그대로 누를까요?`, blank: '이름을 알 수 없는 단추를 누릅니다. 진행할까요?'}[kind]));
    const rowOf = el => { const r = el.closest && el.closest('tr, li, [role="row"]'); return r ? rNorm(r.innerText) : ''; };
    const nameOf = el => recDanger(el) || rNorm(el.innerText || el.value || (el.getAttribute && el.getAttribute('aria-label'))) || '';
    // 사람이 답하는 사이 화면이 바뀌었으면 누르지 않는다(확인한 단추와 누르는 단추가 같아야 한다).
    const confirmEl = async (kind, el, info, step) => {
      const before = nameOf(el), row = rowOf(el);
      if (!(await askUser(kind, info, step, el))) throw new Error('사용자가 확인하지 않아 중단');
      if (aborted) throw new Error('재생 중단됨');
      if (screenOf() !== screen0 || !rVisible(el) || nameOf(el) !== before || rowOf(el) !== row) throw new Error('확인하는 사이 화면이 바뀌어 누르지 않았습니다');
    };
    const interp = (str, v) => String(str ?? '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, k) => v[k.trim()] ?? '');
    const waitTarget = async (framePath, selectors, timeoutMs = 8000, label = '') => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        if (aborted) throw new Error('재생 중단됨');
        if (screenOf() !== screen0) throw new Error('화면이 새로 열렸습니다');
        const top = getRootDocs()[0], doc = top && recFrameDoc(top, framePath);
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
    // 화면이 모양만 바꾼 값은 같은 값으로 본다: 세 자리 쉼표가 붙은 금액, 구분 기호만 다른 여덟 자리 날짜. 문서번호 같은 다른 값은 똑같아야 한다.
    const plain = x => { const t = String(x ?? '').trim(), d = /^(\d{4})([-\/.]?)(\d{2})\2(\d{2})\.?$/.exec(t); return /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(t) ? t.replace(/,/g, '') : d ? d[1] + d[3] + d[4] : t; };
    const sameValue = (a, b) => String(a ?? '') === String(b ?? '') || plain(a) === plain(b);
    const exec = async (step, vars) => {
      let confirmed = false, asked = false;
      screen0 = screenOf();
      if (step.type === 'confirm') {
        // 확인 문구는 파일 안의 글이 아니라 실행 시점의 실제 대상 버튼 이름으로 만든다(가져온 기록의 문구 위조 방지)
        const na = step.nextAction;
        if (!na) return '확인함';
        step = na; asked = true;
      }
      if (aborted) throw new Error('재생 중단됨');
      const {el, used, other} = await waitTarget(step.frame, step.selectors, step.timeoutMs || 8000, ['click', 'dblclick'].includes(step.type) ? step.label : '');
      if (asked || (other && recDanger(el))) { await confirmEl('danger', el, {name: nameOf(el) || '이름 없는 단추', was: step.label || ''}, step); confirmed = true; }
      else if (other) await confirmEl('other', el, {name: other, was: step.label}, step);
      const dl = ['assert', 'waitFor', 'type', 'select'].includes(step.type) ? '' : recDanger(el); // 값 넣기는 단추를 누르지 않으므로 보호 장치를 풀지 않는다
      if (step.type === 'key' && (step.key === 'Enter' || step.key === ' ' || step.key === 'Spacebar' || step.ctrlKey) && !confirmed) {
        await confirmEl('key', el, {name: step.key}, step);
      }
      if (step.type === 'canvasClick' && !confirmed) {
        await confirmEl('canvas', el, {name: '표'}, step);
      }
      if (dl && !confirmed) {
        await confirmEl('danger', el, {name: dl, was: step.label || ''}, step);
      }
      if (['click', 'dblclick'].includes(step.type) && !dl && !confirmed && !other && typeof recBlank === 'function' && recBlank(el)) await confirmEl('blank', el, {name: ''}, step);
      if (aborted) throw new Error('재생 중단됨');
      if (dl) AUTO.allow = true; // 사용자가 확인한 이 한 번의 동작만 가드를 통과시킨다
      try {
      el.scrollIntoView({block: 'center', inline: 'center'});
      const r = el.getBoundingClientRect();
      if (step.type === 'click' || step.type === 'dblclick') recMouse(el, r.left + r.width / 2, r.top + r.height / 2, step.type === 'dblclick' && !dl); // 되돌릴 수 없는 단추는 한 번만 누른다
      else if (step.type === 'canvasClick') recMouse(el, r.left + r.width * (step.rx ?? .5), r.top + r.height * (step.ry ?? .5), !!step.dbl);
      else if (step.type === 'type' || step.type === 'select') {
        const val = interp(step.value, vars), t1 = Date.now();
        // 막 열린 양식은 넣은 값을 한 번 지우기도 한다. 값 넣기는 되풀이해도 같은 결과라 잠시 기다렸다 다시 넣는다(누르는 동작은 되풀이하지 않는다).
        for (let cur = el; ;) {
          recSetValue(cur, val);
          await wait(120);
          if (rVisible(cur) && sameValue(cur.isContentEditable ? cur.textContent : cur.value, val)) break;
          if (aborted) throw new Error('재생 중단됨');
          if (Date.now() - t1 > 6000) throw new Error('입력 확인 실패: 값이 화면에 유지되지 않았습니다');
          await wait(400);
          cur = (await waitTarget(step.frame, step.selectors, Math.max(300, 6000 - (Date.now() - t1)))).el;
        }
      }
      else if (step.type === 'check') { if (!!el.checked !== !!step.checked) el.click(); }
      else if (step.type === 'key') { const w = el.ownerDocument.defaultView; el.dispatchEvent(new w.KeyboardEvent('keydown', {key: step.key, ctrlKey: !!step.ctrlKey, bubbles: true})); el.dispatchEvent(new w.KeyboardEvent('keyup', {key: step.key, ctrlKey: !!step.ctrlKey, bubbles: true})); }
      else if (step.type === 'assert') { const actual = rNorm(el.innerText || el.value || el.textContent), want = interp(step.expectText, vars); if (!want || !actual.includes(want)) throw new Error(`검증 실패: “${want}” ≠ “${actual.slice(0, 40)}”`); }
      } finally { AUTO.allow = false; }
      return `${used.by}: ${String(used.value).slice(0, 40)}`;
    };
    return {
      stop() { aborted = true; },
      async play(macro, {vars = {}, speed = 1, maxRetries = 3} = {}) {
        aborted = false;
        const results = [];
        let skipped = 0;
        for (let i = 0; i < macro.steps.length; i++) {
          const step = macro.steps[i];
          if (aborted) { results.push({ok: false, stopped: true, detail: '재생 중단됨'}); onProgress(i, results[i]); return {ok:false, at:i, results}; }
          const go = beforeStep ? await beforeStep(step, i) : true;
          if (!go) { results.push({ok: false, stopped: true, detail: '사용자가 중단'}); onProgress(i, results[i]); return {ok: false, at: i, results}; }
          if (go === 'skip') { skipped++; results.push({ok: true, skipped: true, detail: '건너뜀'}); onProgress(i, results[i]); continue; }
          const t0 = Date.now();
          let res = null;
          for (let a = 1; a <= maxRetries; a++) {
            try { res = {ok: true, detail: await exec(step, vars), ms: Date.now() - t0}; break; }
            catch (e) { if (aborted || !['assert','waitFor'].includes(step.type) || /거부|중단/.test(e.message) || a >= maxRetries) { res = {ok: false, detail: e.message, ms: Date.now() - t0}; break; } await wait(Math.max(150, 400 / speed)); }
          }
          if (!res.ok && (aborted || /중단/.test(res.detail))) res.stopped = true;
          // 실패한 동작을 스스로 되풀이하지 않는다. 다시 할지, 건너뛸지는 사람이 정한다.
          if (!res.ok && !res.stopped && onFail) {
            const next = await onFail(step, i, res);
            if (next === 'retry' && !aborted) { i--; continue; }
            if (next === 'skip' && !aborted) { skipped++; results.push({ok: true, skipped: true, detail: '건너뜀'}); onProgress(i, results[i]); continue; }
          }
          results.push(res); onProgress(i, res);
          if (!res.ok) return {ok: false, at: i, results, skipped};
          await wait(Math.max(50, 250 / speed));
        }
        return {ok: true, at: -1, results, skipped};
      },
    };
  }

  // ---------- 기록기 화면: safety/recorder-view.js ----------
