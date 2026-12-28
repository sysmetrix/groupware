// GW 비서 · 할 일 업무 종류(탭)·사업 거르기·빠른 추가 종류·제목 정리 (v1.108)
// 제목은 '종류(사업·과업명) 세부' 한 가지 모양이다(todo-plan.mjs tdTitleParse·tdTitleCompose). 그룹웨어 ToDo에는 분류 칸이 없어 제목에 담는다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  // ---------- 목록 한 줄의 제목: 종류 표 + 사업·과업명 + 세부 ----------
  function todoTitleHtml(t) {
    if (!t.kind) return esc(t.title);
    return `<span class="td-kind" data-k="${esc(t.kind)}">${esc(t.kind)}</span><span class="td-biz" title="${esc(t.biz)}">${esc(R.tdBizShort(t.biz, 40))}</span>${t.detail ? `<span class="td-det">${esc(t.detail)}</span>` : ''}`;
  }

  // ---------- 목록 위 종류 탭과 사업·과업 거르기 ----------
  function todoKindBarHtml() {
    if (!TD.list) return '';
    const base = todoFiltered({kind: true, biz: true}), kc = R.tdKindCounts(base);
    const tab = (v, label, n) => `<button type="button" class="td-kt${TD.kind === v ? ' on' : ''}${n ? '' : ' zero'}"${v && v !== '-' ? ` data-k="${esc(v)}" title="${esc(R.TD_KIND_HINT[v] || '')}"` : ''} data-act="tdKind" data-v="${esc(v)}" aria-pressed="${TD.kind === v}">${esc(label)}<span class="c">${n}</span></button>`;
    const zero = R.TD_KINDS.filter(k => !kc[k] && TD.kind !== k); // 0건인 종류는 접어 둔다(새 할 일의 종류로 고를 수는 있게)
    const tabs = tab('', '전체', base.length) + R.TD_KINDS.filter(k => TD.kindAll || !zero.includes(k)).map(k => tab(k, k, kc[k])).join('') + (kc[''] || TD.kind === '-' ? tab('-', '종류 없음', kc['']) : '') + (zero.length ? `<button type="button" class="td-bz ghost" data-act="tdKindMore" aria-expanded="${!!TD.kindAll}">${TD.kindAll ? '접기' : `없는 종류 ${zero.length}`}</button>` : '');
    const inKind = TD.kind ? base.filter(t => (TD.kind === '-' ? !t.kind : t.kind === TD.kind)) : base;
    let bizs = R.tdBizList(inKind);
    if (TD.biz && !bizs.some(b => b.key === TD.biz)) bizs = [{key: TD.biz, name: TD.bizName || '', n: 0}, ...bizs];
    const shown = TD.bizAll ? bizs : bizs.slice(0, 8), more = bizs.length - shown.length;
    const bz = bizs.length ? `<div class="td-bizrow" role="group" aria-label="사업·과업 필터"><span class="td-ql">사업·과업</span>${shown.map(b => `<button type="button" class="td-bz${TD.biz === b.key ? ' on' : ''}" data-act="tdBiz" data-v="${esc(b.key)}" data-n="${esc(b.name)}" title="${esc(b.name)}" aria-pressed="${TD.biz === b.key}">${esc(R.tdBizShort(b.name, 16))}<span class="c">${b.n}</span></button>`).join('')}${more > 0 || TD.bizAll && bizs.length > 8 ? `<button type="button" class="td-bz ghost" data-act="tdBizMore" aria-expanded="${!!TD.bizAll}">${TD.bizAll ? '접기' : `외 ${more}곳`}</button>` : ''}</div>` : '';
    return `<div class="td-frow"><span class="td-ql">종류</span><div class="td-ktabs" role="group" aria-label="업무 종류">${tabs}</div></div>${bz}`;
  }
  // 고른 사업의 진행 단계는 거르기를 접어도 목록 위에 남는다.
  function todoFlowHtml() {
    let flow = '';
    if (TD.list && TD.biz) {
      const fl = R.tdFlow(TD.list, TD.biz), miss = R.tdFlowMissing(fl);
      flow = `<div class="td-flow" aria-label="이 사업의 진행 단계"><span class="td-ql">진행</span>${fl.map(x => `<span class="td-fp" data-k="${esc(x.kind)}">${esc(x.kind)} <b>${x.done}/${x.n}</b></span>`).join('')}${miss.map(k => `<button type="button" class="td-fp add" data-k="${esc(k)}" data-act="tdFlowAdd" data-v="${esc(k)}" title="이 사업의 ${esc(k)} 할 일 추가">+ ${esc(k)}</button>`).join('')}</div>`;
    }
    return flow;
  }
  HOME_ACTS.tdKind = (el, v) => { if (typeof todoCanChangeView === 'function' && !todoCanChangeView()) return; TD.kind = TD.kind === v ? '' : v; renderMain(); root.querySelector(`[data-act="tdKind"][data-v="${TD.kind}"]`)?.focus(); };
  HOME_ACTS.tdBiz = (el, v) => { if (typeof todoCanChangeView === 'function' && !todoCanChangeView()) return; const on = TD.biz === v; TD.biz = on ? '' : v; TD.bizName = on ? '' : (el.dataset.n || ''); renderMain(); root.querySelector(`[data-act="tdBiz"][data-v="${v}"]`)?.focus(); };
  HOME_ACTS.tdMoreList = () => { TD.limit = (TD.limit || 100) + 100; if (typeof todoRefreshList === 'function') todoRefreshList(); if (typeof autoMoreWatch === 'function') autoMoreWatch(); };
  HOME_ACTS.tdKindMore = () => { TD.kindAll = !TD.kindAll; renderMain(); root.querySelector('[data-act="tdKindMore"]')?.focus(); };
  HOME_ACTS.tdFilterOpen = () => { TD.fOpen = !TD.fOpen; renderMain(); root.querySelector('[data-act="tdFilterOpen"]')?.focus(); };
  HOME_ACTS.tdUnfilter = (el, v) => {
    if (typeof todoCanChangeView === 'function' && !todoCanChangeView()) return;
    const base = {filter: 'open', kind: '', biz: '', imp: 'all', sort: 'smart', doneSpan: 'month'};
    for (const k of Object.keys(base)) if (v === 'all' || v === k) TD[k] = base[k];
    if (!TD.biz) TD.bizName = '';
    todoPrefsSave(); renderMain(); root.querySelector('[data-act="tdUnfilter"], [data-act="tdFilterOpen"]')?.focus();
  };
  HOME_ACTS.tdBizMore = () => { TD.bizAll = !TD.bizAll; renderMain(); root.querySelector('[data-act="tdBizMore"]')?.focus(); };
  // 흐름에서 빠진 단계 추가: 빠른 추가 줄에 그 종류와 사업을 골라 두고 입력칸으로 간다
  HOME_ACTS.tdFlowAdd = (el, v) => { TD.kind = v; renderMain(); const i = $('#tdQuick'); if (i) { i.scrollIntoView({block: 'center'}); i.focus(); } };

  // ---------- 빠른 추가: 위에서 고른 종류 탭·사업이 그대로 제목이 된다 ----------
  // 고른 종류·사업은 그 탭이 보이는 개인 화면에서만 새 제목에 붙인다(다른 화면에서는 고른 줄 모르고 붙는다)
  const todoQKind = () => (typeof S !== 'object' || !S || !S.view || S.view === 'mytodo') && R.TD_KINDS.includes(TD.kind) ? TD.kind : '';
  const todoQBiz = () => (typeof S !== 'object' || !S || !S.view || S.view === 'mytodo') && TD.biz ? (TD.bizName || '') : '';
  function todoQuickKindHtml() {
    const k = todoQKind(), b = todoQBiz();
    if (!k && !b) return '';
    return `<span class="td-ql">이렇게 저장됩니다</span><b class="td-qex">${esc(R.tdTitleCompose({kind: k, name: b || '사업·과업명', detail: b ? '세부' : ''}))}</b><span class="muted">고른 종류·사업 그대로입니다. 풀려면 아래 조건 칩을 누르세요.</span>`;
  }
  function todoQuickPlaceholder() {
    const k = todoQKind(), b = todoQBiz();
    return !k ? "할 일을 쓰고 Enter (예: '11/28', '11/24~11/28', '!긴급')" : b ? `${k}(${R.tdBizShort(b, 14)}) 세부를 쓰고 Enter (비워 두고 Enter도 됩니다)` : `${k}의 사업·과업명을 쓰고 Enter (세부는 ' / '로 구분: 성과공유회 / 상장)`;
  }
  // 입력한 글 → 저장할 제목. 직접 '보고서(…)'로 쓰면 그대로, 아니면 고른 종류·사업에 맞춰 만든다.
  function todoQuickTitle(text) {
    const raw = String(text || '').trim();
    if (R.tdTitleParse(raw).kind) return raw;
    const kind = todoQKind(), biz = todoQBiz();
    if (!kind && !biz) return raw;
    if (biz) return R.tdTitleCompose({kind, name: biz, detail: raw});
    const [name, ...rest] = raw.split(' / ');
    return R.tdTitleCompose({kind, name, detail: rest.join(' ')});
  }

  // ---------- 자세히(편집기): 종류·사업·과업명·세부 ----------
  function todoTitleFieldsHtml(t) {
    const p = R.tdTitleParse(t.title || ''), names = R.tdBizList(TD.list || []).map(b => b.name);
    const fx = p.kind || !t.title ? null : R.tdTitleFix(t.title, names);
    const sug = R.tdBizList((TD.list || []).filter(x => !x.done)).slice(0, 6);
    return `<div class="td-f td-tf"><span class="td-fl" id="tdeKindL">종류</span><div class="td-kindrow" id="tdeKinds" role="group" aria-labelledby="tdeKindL" data-kind="${esc(p.kind)}">${R.TD_KINDS.map(k => `<button type="button" class="td-kt sm${p.kind === k ? ' on' : ''}" data-k="${esc(k)}" data-act="tdeKind" data-v="${esc(k)}" aria-pressed="${p.kind === k}" title="${esc(R.TD_KIND_HINT[k])}">${esc(k)}</button>`).join('')}</div>
<label class="td-f">사업·과업명<input class="inp" id="tdeBiz" required value="${esc(p.name)}" maxlength="90" autocomplete="off" placeholder="예: 소셜리빙랩 성과공유회"></label>
${sug.length ? `<div class="td-kindrow td-bsug" aria-label="최근 사업·과업">${sug.map(b => `<button type="button" class="td-bz" data-act="tdeBizPick" data-v="${esc(b.name)}" title="${esc(b.name)}">${esc(R.tdBizShort(b.name, 16))}</button>`).join('')}</div>` : ''}
<label class="td-f"><span>세부 <span class="muted">(선택)</span></span><input class="inp" id="tdeDet" value="${esc(p.detail)}" maxlength="60" autocomplete="off" placeholder="예: 강사비, 상장 제작"></label>
<input type="hidden" id="tdeTitle" value="${esc(t.title || '')}">
<p class="td-tprev">저장될 제목 <b id="tdeTPrev">${esc(t.title || '(비어 있음)')}</b>${fx && fx.guessed ? ` <button type="button" class="btn sm" data-act="tdeFixApply" data-k="${esc(fx.kind)}" data-n="${esc(fx.name)}" data-d="${esc(fx.detail)}">이렇게 정리</button>` : ''}</p></div>`;
  }
  function todoTitleSync() {
    const row = $('#tdeKinds'); if (!row) return;
    const title = R.tdTitleCompose({kind: row.dataset.kind || '', name: ($('#tdeBiz') || {}).value, detail: ($('#tdeDet') || {}).value});
    const h = $('#tdeTitle'); if (h) h.value = title;
    const pv = $('#tdeTPrev'); if (pv) pv.textContent = title || '(비어 있음)';
  }
  function todoTitleKindSet(k) {
    const row = $('#tdeKinds'); if (!row) return;
    row.dataset.kind = k;
    row.querySelectorAll('[data-act="tdeKind"]').forEach(b => { const on = b.dataset.v === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  HOME_ACTS.tdeKind = (el, v) => { const row = $('#tdeKinds'); todoTitleKindSet(row && row.dataset.kind === v ? '' : v); todoTitleSync(); TD.dirty = true; };
  HOME_ACTS.tdeBizPick = (el, v) => { const i = $('#tdeBiz'); if (!i) return; i.value = v; todoTitleSync(); TD.dirty = true; ($('#tdeDet') || i).focus(); };
  HOME_ACTS.tdeFixApply = el => { const set = (id, v) => { const i = $('#' + id); if (i) i.value = v || ''; }; todoTitleKindSet(el.dataset.k || ''); set('tdeBiz', el.dataset.n); set('tdeDet', el.dataset.d); todoTitleSync(); TD.dirty = true; };

  // ---------- 제목 정리: 종류가 없는 기존 할 일을 같은 모양으로 ----------
  const todoFixRows = () => TD.fix && TD.fix.rows || [];
  const todoFixSel = () => todoFixRows().filter(r => r.on && r.title && r.title !== r.from);
  const todoFixTodos = () => (TD.list || []).filter(t => !t.readonly && !t.kind && t.title);
  const todoFixBtnHtml = () => { const n = TD.list && !TD.cached ? todoFixTodos().length : 0; return n ? `<button class="btn sm" data-act="tdFixOpen" title="종류(사업·과업명) 모양이 아닌 제목을 같은 모양으로 맞춥니다">${ic('doc')}제목 정리 ${n}</button>` : ''; };
  function todoFixRowHtml(r, i) {
    const same = r.title === r.from;
    return `<div class="td-fx-r${r.on ? ' on' : ''}" id="tdFxR${i}"><label class="td-fx-top"><input class="ck" type="checkbox" data-act="tdFxOn" data-i="${i}" ${r.on ? 'checked' : ''} aria-label="${esc(r.from)} 바꾸기"><span class="td-fx-from${r.done ? ' done' : ''}">${esc(r.from)}</span></label>
<div class="td-fx-ed"><div class="td-kindrow" role="group" aria-label="종류">${R.TD_KINDS.map(k => `<button type="button" class="td-kt sm${r.kind === k ? ' on' : ''}" data-k="${esc(k)}" data-act="tdFxKind" data-i="${i}" data-v="${esc(k)}" aria-pressed="${r.kind === k}">${esc(k)}</button>`).join('')}</div><input class="inp" id="tdeFxN${i}" value="${esc(r.name)}" maxlength="90" aria-label="사업·과업명" placeholder="사업·과업명"><input class="inp" id="tdeFxD${i}" value="${esc(r.detail)}" maxlength="60" aria-label="세부" placeholder="세부"></div>
<div class="td-fx-to"><span class="muted">바뀐 제목</span> <b id="tdFxP${i}" class="${same ? 'muted' : ''}">${esc(r.title || r.from)}${same ? ' (그대로)' : ''}</b></div></div>`;
  }
  function todoFixPaint() {
    const box = $('#tdFxBody'); if (!box) return;
    const rows = todoFixRows(), n = todoFixSel().length;
    box.innerHTML = rows.length ? rows.map(todoFixRowHtml).join('') : '<div class="td-bp-empty"><b>정리할 제목이 없습니다</b><span>모든 할 일이 이미 같은 모양입니다.</span></div>';
    const go = $('#tdFxGo'), cnt = $('#tdFxCnt');
    if (go) { go.disabled = !n || !!TD.fix.busy; go.textContent = TD.fix.busy ? '바꾸는 중…' : n ? `${n}건 제목 변경` : '변경할 항목을 고르세요'; }
    if (cnt) cnt.textContent = `${rows.length}건 중 ${n}건 선택`;
    const un = $('#tdFxUndo'); if (un) { const k = (store.get('tdTitleUndo', []) || []).length; un.hidden = !k; un.textContent = `방금 변경한 ${k}건 되돌리기`; }
  }
  HOME_ACTS.tdFixOpen = () => {
    if (!TD.list) return;
    closeOverlay(); S.paletteOpen = true;
    const names = R.tdBizList(TD.list).map(b => b.name);
    const rows = todoFixTodos().sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.due || '9').localeCompare(b.due || '9')).map(t => { const f = R.tdTitleFix(t.title, names); return {id: t.id, from: t.title, done: t.done, kind: f.kind, name: f.name, detail: f.detail, title: f.title, on: f.guessed}; });
    TD.fix = {rows, busy: false};
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg td-fx-dlg" data-stop="1" role="dialog" aria-label="제목 정리"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
<h2>제목 정리</h2><p class="muted td-bulk-help">할 일 제목을 <b>종류(사업·과업명) 세부</b> 모양으로 맞춥니다. 종류는 낱말로 짐작한 것이니 틀리면 바꾸세요. 짐작하지 못한 항목은 선택돼 있지 않습니다. 바꾸면 그룹웨어 ToDo의 제목이 실제로 바뀌며, 이전 제목은 되돌릴 수 있게 남깁니다.</p>
<div class="td-fx-h"><span id="tdFxCnt" class="muted"></span><span class="sp"></span><button type="button" class="btn sm ghost" data-act="tdFxAll" data-v="1">전체 선택</button><button type="button" class="btn sm ghost" data-act="tdFxAll" data-v="0">전체 해제</button></div>
<div id="tdFxBody" class="td-fx-body"></div>
<div class="acts td-bulk-acts"><button type="button" class="btn ghost" id="tdFxUndo" data-act="tdFxUndo" hidden></button><span class="sp"></span><button class="btn" data-act="closeOverlay">닫기</button><button class="btn primary" id="tdFxGo" data-act="tdFxGo" disabled>변경할 항목을 고르세요</button></div></div></div>`;
    todoFixPaint();
  };
  const todoFixRecompute = i => { const r = todoFixRows()[i]; if (!r) return; r.title = R.tdTitleCompose({kind: r.kind, name: r.name, detail: r.detail}) || r.from; const p = $('#tdFxP' + i); if (p) { const same = r.title === r.from; p.textContent = r.title + (same ? ' (그대로)' : ''); p.className = same ? 'muted' : ''; } };
  HOME_ACTS.tdFxOn = (el, v) => { const r = todoFixRows()[Number(el.dataset.i)]; if (!r) return; r.on = !!el.checked; $('#tdFxR' + el.dataset.i)?.classList.toggle('on', r.on); todoFixPaint2(); };
  const todoFixPaint2 = () => { const go = $('#tdFxGo'), cnt = $('#tdFxCnt'), n = todoFixSel().length; if (go && !TD.fix.busy) { go.disabled = !n; go.textContent = n ? `${n}건 제목 변경` : '변경할 항목을 고르세요'; } if (cnt) cnt.textContent = `${todoFixRows().length}건 중 ${n}건 선택`; };
  HOME_ACTS.tdFxAll = (el, v) => { todoFixRows().forEach(r => { r.on = v === '1'; }); todoFixPaint(); };
  HOME_ACTS.tdFxKind = (el, v) => { const i = Number(el.dataset.i), r = todoFixRows()[i]; if (!r) return; r.kind = r.kind === v ? '' : v; if (r.kind && !r.on) r.on = true; todoFixRecompute(i); const row = $('#tdFxR' + i); if (row) { row.classList.toggle('on', r.on); const ck = row.querySelector('[data-act="tdFxOn"]'); if (ck) ck.checked = r.on; row.querySelectorAll('[data-act="tdFxKind"]').forEach(b => { const on = b.dataset.v === r.kind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); } todoFixPaint2(); };
  // 이름·세부 입력(todoInput에서 부름): 모델만 고치고 다시 그리지 않는다(입력 중인 칸을 지키려고)
  function todoFixInput(t) { const m = /^tdeFx([ND])(\d+)$/.exec(t.id || ''); if (!m) return false; const i = Number(m[2]), r = todoFixRows()[i]; if (!r) return true; if (m[1] === 'N') r.name = t.value; else r.detail = t.value; todoFixRecompute(i); todoFixPaint2(); return true; }
  HOME_ACTS.tdFxGo = async el => {
    if (!TD.fix || TD.fix.busy) return;
    const sel = todoFixSel(); if (!sel.length) return;
    TD.fix.busy = true; todoFixPaint2(); if (el) { el.disabled = true; el.textContent = '바꾸는 중…'; }
    const mark = typeof overlayMark === 'function' ? overlayMark() : 0;
    const log = [], failed = []; let k = 0;
    try {
      for (const r of sel) {
        k++; if (el && el.isConnected) el.textContent = `바꾸는 중… ${k}/${sel.length}`;
        const x = await todoSave(r.id, {title: r.title});
        if (x && x.ok) log.push({id: r.id, from: r.from, to: r.title}); else failed.push(r.from);
        if (x && !x.ok && x.conflict) break;
      }
    } finally { TD.fix.busy = false; }
    if (log.length) { try { store.set('tdTitleUndo', log.slice(0, 200)); } catch {} }
    await todoLoad({force: true});
    const live = typeof overlayLive !== 'function' || overlayLive(mark);
    const msg = `제목 ${log.length}건을 바꿨습니다${failed.length ? ` · 변경하지 못한 ${failed.length}건: ${failed.join(', ').slice(0, 80)}` : ''}.`;
    if (live) { TD.fix = null; closeOverlay(); }
    toast(msg);
  };
  HOME_ACTS.tdFxUndo = async el => {
    const log = store.get('tdTitleUndo', []) || []; if (!log.length) return;
    if (el) el.disabled = true;
    await todoLoad({force: true});
    let n = 0, skip = 0;
    for (const x of log) { const t = todoFind(x.id); if (!t || t.title !== x.to) { skip++; continue; } const r = await todoSave(x.id, {title: x.from}); if (r && r.ok) n++; else skip++; }
    try { store.set('tdTitleUndo', []); } catch {}
    await todoLoad({force: true}); closeOverlay();
    toast(`제목 ${n}건을 이전 제목으로 되돌렸습니다${skip ? ` · 그 사이 바뀐 ${skip}건은 건드리지 않았습니다` : ''}.`);
  };
