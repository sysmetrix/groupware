// GW 비서 · 내 할 일: 자세히 창(편집기) 그리기·읽기·저장, 빠른 추가, 다른 화면에 주는 요약. todo/todo.js 에서 나눔(R1, 2026-12-06).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 편집기 -----
  const TODO_WD = ['일', '월', '화', '수', '목', '금', '토'];
  function todoBudgetOptions(cur) {
    const out = [];
    // 세목만 담은 것은 뒤로: 같은 세목이 단위사업에서 이미 나왔으면 다시 넣지 않고, 고르면 그 세목이 든 단위사업으로 잇는다.
    const pins = (S.settings.budget || []).filter(x => x && x.project);
    for (const p of [...pins.filter(x => !x.h), ...pins.filter(x => x.h)]) {
      const rows = typeof bpRows === 'function' ? bpRows(p.project, p.filter || '') : null;
      const se = rows ? rows.filter(r => r.level === '세') : [];
      for (const r of se) if (!p.h || !out.some(o => o.v.startsWith(p.project + '|') && o.v.endsWith('|' + r.code))) out.push({v: `${p.project}|${p.h || p.filter || ''}|${r.code}`, label: `${p.h ? p.hn || p.h : p.label || p.filter || p.project} · ${String(r.name).replace(/^[○●·\s]+/, '')}`, name: String(r.name).replace(/^[○●·\s]+/, '')});
    }
    if (cur && cur.c && !out.some(o => o.v === `${cur.p || ''}|${cur.h || ''}|${cur.c}`)) out.unshift({v: `${cur.p || ''}|${cur.h || ''}|${cur.c}`, label: `${cur.h || ''} · ${cur.n || cur.c}`, name: cur.n || cur.c});
    return out;
  }
  function todoLinkCandidates(q) {
    const s = String(q || '').trim().toLowerCase();
    // 기안문 주소를 붙여 넣으면 그 문서를 그대로 연결한다
    const pasted = R.tdMemoToLn(R.tdMemoLinks(String(q || ''), typeof location === 'object' ? location.origin : '')[0]);
    if (pasted) return [{...pasted, sub: '붙여 넣은 주소'}];
    const items = [];
    for (const x of (S.a && S.a.actions) || []) items.push({t: x.type || 'item', k: x.key, ti: String(x.title || '').slice(0, 80), u: x.url || '', sub: x.kind || ''});
    const sub = S.raw && S.raw.data && S.raw.data.approval && S.raw.data.approval.lists && S.raw.data.approval.lists.submitted;
    for (const d of (sub && sub.docs) || []) items.push({t: 'doc', k: 'sub:' + d.docId, ti: String(d.title || '').slice(0, 80), u: GW.links.doc(d, 'submitted'), no: d.docNo || '', sub: '내 상신 ' + (d.docNo || '')});
    // 받은 메일(처리할 일에 없는 메일도). 여는 것은 메일 읽기 화면이며, 안 읽은 메일은 열기 전에 묻는다(openItem).
    const ml = S.raw && S.raw.data && S.raw.data.mail;
    for (const m of [...((ml && ml.inbox && ml.inbox.records) || []), ...((ml && ml.otherUnseen) || [])]) if (m && m.uid) items.push({t: 'mail', k: `mail:${m.box || 'INBOX'}:${m.uid}`, ti: String(m.subject || '(제목 없음)').slice(0, 80), mb: m.box || 'INBOX', uid: String(m.uid), sub: '메일 · ' + String(m.from || '').slice(0, 20)});
    // 이미 연결한 문서는 후보에서 뺀다(같은 문서를 또 고르지 않게)
    const cur = TD.sel === 'new' ? (TD.draft && TD.draft.meta) : (TD.edMeta || (todoFind(TD.sel) || {}).meta);
    const seen = new Set(((cur && cur.ln) || []).map(l => l.k));
    return items.filter(i => i.ti && !seen.has(i.k) && seen.add(i.k) && (!s || `${i.ti} ${i.no || ''} ${i.sub || ''}`.toLowerCase().includes(s))).slice(0, 10);
  }
  // v1.86 첨부 고치기: TD.edAdd(파일 선택으로 더할 파일), TD.edDrop([{sn, name, swap}] 뺄 기존 첨부와 그 자리에 올릴 고친 파일). 올릴 파일 묶음은 TD.edFiles 하나로 맞춘다.
  function todoFilesHint(t) {
    const names = (TD.edAdd || []).map(f => f.name).join(', '), keep = Math.max(0, (t?.files || 0) - (TD.edDrop || []).length);
    return esc((keep ? '기존 첨부 ' + keep + '개를 유지합니다. ' : '') + (names ? '추가 예정: ' + names : '여러 파일을 선택할 수 있습니다.') + ' 저장할 때 업로드합니다.');
  }
  function todoFilesSync() { const all = [...(TD.edAdd || []), ...(TD.edDrop || []).filter(x => x.swap).map(x => x.swap)]; TD.edFiles = all.length ? all : null; }
  function todoFilesReset() { TD.edFiles = null; TD.edAdd = null; TD.edDrop = null; }
  function todoExistingFilesHtml(t) {
    const f = TD.fileView;
    if (!f || f.id !== t.id || f.loading) return '<p class="muted td-hint">첨부 목록을 불러오는 중…</p>';
    if (f.error) return `<p class="err td-hint">첨부 목록을 확인하지 못했습니다.</p><button class="btn sm" data-act="openUrl" data-url="${esc(GW.todoLink ? GW.todoLink(t.id) : '')}" data-title="그룹웨어 ToDo">${ic('ext')}그룹웨어 원본에서 첨부 보기</button>`;
    const sz = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
    const ro = !!t.readonly, busy = TD.saving ? ' disabled' : '';
    const b = (act, x, n) => `<button class="btn sm ghost" data-act="${act}" data-sn="${esc(x.sn)}"${act === 'tdFileView' || act === 'tdFileDown' ? '' : busy}>${n}</button>`;
    return f.files.map(x => {
      const d = (TD.edDrop || []).find(y => y.sn === x.sn);
      const note = d ? `<small class="td-fnote">${d.swap ? `저장하면 ‘${esc(d.swap.name)}’(으)로 바뀝니다` : '저장하면 빠집니다'}</small>` : '';
      const acts = !x.sn ? `<button class="btn sm ghost" data-act="tdFileOpen" data-url="${esc(x.url)}" data-title="${esc(x.name)}">열기 ↗</button>` : b('tdFileView', x, '미리보기') + b('tdFileDown', x, '내려받기') + (ro ? '' : d ? b('tdFileKeep', x, '되돌리기') : b('tdFileSwap', x, '변경') + b('tdFileDrop', x, '제외'));
      return `<div class="td-file-row${d ? ' off' : ''}">${ic('clip')}<span class="td-fn"><span>${esc(x.name)}${x.size ? ` <small class="muted">${sz(x.size)}</small>` : ''}</span>${note}</span><span class="td-fa">${acts}</span></div>`;
    }).join('') || '<p class="muted td-hint">첨부파일이 없습니다.</p>';
  }
  function todoDdaySwitchSub(due, on) {
    if (!due) return '기한을 넣으면 켤 수 있습니다 · 해당 주간 자동 켜짐';
    const inWeek = typeof R === 'object' && R && typeof R.tdWeekRange === 'function' && due <= R.tdWeekRange().end;
    if (inWeek) return on ? '이번 주 기한이라 자동으로 켜져 있습니다' : '이번 주 기한이지만 직접 껐습니다';
    return on ? '기한 전부터 첫 화면 D-day에 보입니다' : '해당 주간이 되면 자동으로 켜집니다';
  }
  function todoDdaySyncUi({autoCheck = false} = {}) {
    const sw = $('#tdeDday'), sub = $('#tdeDdaySub');
    if (!sw) return;
    const due = (($('#tdeDue') || {}).value || '').trim();
    if (!due) {
      sw.checked = false;
      sw.disabled = true;
    } else {
      sw.disabled = false;
      if (autoCheck && !sw.dataset.userSet && typeof R === 'object' && R && typeof R.tdWeekRange === 'function' && due <= R.tdWeekRange().end) sw.checked = true;
    }
    if (sub) sub.textContent = todoDdaySwitchSub(due, sw.checked);
  }
  function todoFilesRefresh() { const t = todoFind(TD.sel), box = $('#tdeExistingFiles'), hint = $('#tdeFilesHint'); if (t && box) box.innerHTML = todoExistingFilesHtml(t); if (hint) hint.innerHTML = todoFilesHint(t); }
  function todoEditorHtml() {
    const isNew = TD.sel === 'new';
    const t = isNew ? (TD.draft || {title: '', due: '', important: false, memo: '', meta: {}, checklist: []}) : todoFind(TD.sel);
    if (!t) return `<p class="muted">이 할 일을 목록에서 확인하지 못했습니다. 다시 읽어 주세요.</p>${TD.subRecovery?.length ? `<label class="td-f">확인이 필요한 체크리스트<textarea class="inp" readonly rows="5">${esc(TD.subRecovery.map(x => x.title).join('\n'))}</textarea></label>` : ''}<button class="btn" data-act="tdReload">다시 조회</button><button class="btn" data-act="tdClose">닫기</button>`;
    if (!isNew && t.readonly && typeof todoEditorReadonlyHtml === 'function') return todoEditorReadonlyHtml(t);
    const meta = t.meta || {}, rp = meta.rp || null, b = meta.b || null;
    const repV = !rp ? '' : rp.f === 'm' && rp.md === -1 ? 'me' : rp.f;
    const opts = todoBudgetOptions(b);

    const bv = b && b.c ? (opts.find(o => o.v === `${b.p || ''}|${b.h || ''}|${b.c}`) || {}).v || '' : '';
    const ddDue = t.due || '', ddOn = !!ddDue && (isNew ? t.dday !== false : !!t.dday);
    return `<div class="td-ed-h"><h2>${isNew ? '새 할 일' : '할 일 자세히'}</h2><div class="acts">${isNew ? '' : `<button class="btn sm done-btn line td-done-btn${t.done ? ' on' : ''}" data-act="tdToggle" data-id="${esc(t.id)}" aria-pressed="${!!t.done}" ${TD.saving ? 'disabled' : ''}>${ic('check')}${t.done ? '완료 취소' : '완료'}</button>`}<button class="btn sm primary" data-act="tdSave" title="저장 (Ctrl+Enter)" ${TD.saving ? 'disabled' : ''}>${TD.saving ? '저장 중…' : '저장'}</button><button class="btn sm ghost" data-act="tdClose" aria-label="닫기">${ic('x')}닫기</button></div></div>
${typeof todoTitleFieldsHtml === 'function' ? todoTitleFieldsHtml(t) : `<label class="td-f">제목<input class="inp" id="tdeTitle" required value="${esc(t.title)}" maxlength="100" autocomplete="off"></label>`}
${!isNew && typeof todoEditorInfoHtml === 'function' ? todoEditorInfoHtml(t) : ''}
<div class="td-lk-sec" id="tdeLn">${todoLinksHtml(t)}</div>
<div class="td-lk-sec" id="tdePp">${typeof todoPeopleHtml === 'function' ? todoPeopleHtml(t) : ''}</div>
<div class="td-f2"><div class="td-f">시작일${todoDateField('tdeStart', t.start || t.due || '', '시작일')}</div><div class="td-f">기한(종료일)${todoDateField('tdeDue', t.due || '', '기한(종료일)')}</div></div>
<div class="td-f2"><label class="td-f">중요도<select class="inp" id="tdeImp">${R.TD_IMPS.slice().reverse().map(([v, n]) => `<option value="${v}" ${(t.imp || (t.important ? '2' : '0')) === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>${isNew ? '' : `<label class="td-f">진행률 <b id="tdeRateV">${Number(t.rate) || 0}%</b><input class="td-range" type="range" id="tdeRate" min="0" max="100" step="10" value="${Number(t.rate) || 0}"></label>`}</div>
<div class="td-dd-wrap"><label class="sw-l td-dd" for="tdeDday"><input class="sw" type="checkbox" id="tdeDday" ${ddOn ? 'checked' : ''} ${ddDue ? '' : 'disabled'}><span class="sw-s" aria-hidden="true"><i></i></span><span class="td-dd-copy"><span class="td-dd-title">그룹웨어 첫 화면 D-day에 보이기</span><span class="td-dd-sub" id="tdeDdaySub">${esc(todoDdaySwitchSub(ddDue, ddOn))}</span></span><span class="sw-t td-dd-state" aria-hidden="true"></span></label></div>
<details class="td-more" ${rp ? 'open' : ''}><summary>반복 설정</summary><label class="td-f">반복<select class="inp" id="tdeRep"><option value="">반복 안 함</option><option value="wd" ${repV === 'wd' ? 'selected' : ''}>평일 매일</option><option value="w" ${repV === 'w' ? 'selected' : ''}>매주 요일</option><option value="m" ${repV === 'm' ? 'selected' : ''}>매월 날짜</option><option value="me" ${repV === 'me' ? 'selected' : ''}>매월 말일</option></select></label>
<div class="td-rep-w" id="tdeRepW" ${repV === 'w' ? '' : 'hidden'} role="group" aria-label="반복 요일">${[1, 2, 3, 4, 5, 6, 0].map(n => `<label class="chk"><input type="checkbox" id="tdeW${n}" ${rp && rp.f === 'w' && (rp.wd || []).includes(n) ? 'checked' : ''}> ${TODO_WD[n]}</label>`).join('')}</div>
<label class="td-f" id="tdeRepM" ${repV === 'm' ? '' : 'hidden'}>매월 며칠<input class="inp" type="number" id="tdeMd" min="1" max="31" value="${rp && rp.f === 'm' && rp.md > 0 ? rp.md : ''}"></label>
<p class="muted td-hint">반복 할 일은 완료하면 다음 회차가 그룹웨어 ToDo에 생깁니다. 주말·휴일이면 앞 평일로 당깁니다.</p></details>
<label class="td-f">투입공수 (시간)<input class="inp" id="tdeHours" inputmode="decimal" placeholder="예: 1.5" value="${esc(isNew ? '' : TD.hours?.id === t.id ? TD.hours.value : '')}" ${!isNew && TD.hours?.id !== t.id ? 'disabled' : ''}></label>
<label class="td-f">메모<textarea class="inp td-memo" id="tdeMemo" rows="8" placeholder="줄을 바꿔 길게 써도 칸이 내용만큼 늘어납니다.">${esc(t.memo || '')}</textarea></label>
<div class="td-sec td-attachments"><h3>첨부파일</h3><div id="tdeExistingFiles" aria-live="polite">${isNew ? '' : todoExistingFilesHtml(t)}</div><div class="td-file-picker"><label class="td-file-button" for="tdeFiles">${ic('clip')} 파일 선택</label><input type="file" aria-label="추가할 파일" multiple id="tdeFiles" ${TD.saving ? 'disabled' : ''}><input type="file" aria-hidden="true" id="tdeSwap" tabindex="-1"><p class="muted td-hint" id="tdeFilesHint" aria-live="polite">${todoFilesHint(t)}</p></div>${isNew ? '' : '<p class="muted td-hint">첨부를 고치려면 내려받아 한글·엑셀 등에서 고친 뒤 [바꾸기]로 고친 파일을 고르세요. 빼기·바꾸기는 저장할 때 그룹웨어에 반영됩니다.</p>'}</div>
<div class="td-sec" id="tdeCl">${todoChecklistHtml(t, isNew)}</div>
<details class="td-sec td-more" ${b && b.c ? 'open' : ''}><summary>예산 연결</summary>${opts.length ? `<label class="td-f">사업·세목<select class="inp" id="tdeBud"><option value="">연결 안 함</option>${opts.map(o => `<option value="${esc(o.v)}" ${o.v === bv ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label><div class="td-f2"><label class="td-f">집행 예정 금액(원)<input class="inp" id="tdeAmt" inputmode="numeric" value="${b && b.a ? won(b.a) : ''}" placeholder="예: 300,000"></label><div class="td-f">집행 예정일${todoDateField('tdeBudDate', (b && b.d) || '', '집행 예정일')}</div></div>${b && b.pd ? `<p class="muted">근거 계획서 ${esc(b.pd)}${b.pt ? ' · ' + esc(String(b.pt).slice(0, 40)) : ''}</p>` : ''}${b && Array.isArray(b.m) && b.m.length ? `<p class="muted">연결된 결의 ${b.m.length}건 · ${won(b.m.reduce((s, x) => s + (Number(x.a) || 0), 0))}원${b.st === 'done' ? ' · 집행 완료' : ''}</p>` : ''}<p class="muted td-hint">금액을 넣으면 예산 집행 화면의 '집행 계획' 예상 집행률에 더해집니다.</p>` : `<p class="muted">예산 집행 화면에서 내 관심 사업을 저장하면 여기서 세목을 고를 수 있습니다. ${(S.settings.budget || []).length ? '<span class="spin"></span> 세목을 불러오는 중…' : ''}</p>`}</details>${!isNew && typeof todoCommentsHtml === 'function' ? todoCommentsHtml(t) : ''}
<div class="acts td-ed-acts">${isNew ? '' : `<button class="btn" data-act="openUrl" data-url="${esc(GW.todoLink ? GW.todoLink(t.id) : '')}" data-title="그룹웨어 ToDo">${ic('ext')}그룹웨어에서 보기</button><button class="btn" data-act="tdCopyLink" data-id="${esc(t.id)}">링크 복사</button><button class="btn danger" data-act="tdDel" data-id="${esc(t.id)}">삭제</button>`}</div>
<p class="muted td-hint">그룹웨어 개인 ToDo에 저장됩니다(나만 보임). 기한을 넣으면 그룹웨어 일정 화면에도 '종일'로 보입니다.</p>`;
  }
  // ----- 문서·링크 (v1.211): 연결한 문서·메일과 메모 속 주소를 한 목록, 한 모양으로 보인다 -----
  // 줄 전체를 누르면 새 탭(메일은 처리 창), [여기서 보기]는 이 창 안의 처리 창. 고치던 내용은 그대로 남는다.
  // 저장할 때 잘린 제목은 내 상신문서 목록에 원래 제목이 있으면 되살린다.
  function todoLinkFull(l) {
    const id = /^(?:u|sub):(\d+)$/.exec(String((l && l.k) || ''));
    const docs = id && S.raw && S.raw.data && S.raw.data.approval && S.raw.data.approval.lists && S.raw.data.approval.lists.submitted && S.raw.data.approval.lists.submitted.docs;
    const d = (docs || []).find(x => String(x.docId) === id[1]);
    return d ? String(d.title || '') : (id && docTitles().map[id[1]]) || '';
  }
  // ----- 문서 전체 이름 (v1.216): 연결은 제목을 24자까지만 저장하므로, 문서번호로 찾아 이 PC에 보관해 두고 쓴다 -----
  // 검색 결과만 읽는다(문서를 열지 않아 열람 기록이 남지 않는다). 문서 키가 같은 것만 그 문서의 이름으로 본다.
  function docTitles() {
    const g = docTitles;
    if (!g.s || g.s.owner !== currentKey) { let c = null; try { c = store.get('docTitles', null); } catch {} g.s = {owner: currentKey, map: c && typeof c === 'object' && !Array.isArray(c) ? {...c} : {}, wait: new Map(), miss: new Set()}; }
    return g.s;
  }
  const docLinkId = l => (/^(?:u|sub):(\d+)$/.exec(String((l && l.k) || '')) || [])[1] || '';
  function docTitleLoad(l) {
    const id = docLinkId(l), d = docTitles(), known = id ? todoLinkFull(l) : '';
    if (!id || known) return Promise.resolve(known);
    if (d.wait.has(id)) return d.wait.get(id);
    const no = String(l.no || '').trim(), words = [no, (no.match(/-(\d{2,})$/) || [])[1], no ? '' : R.tdLinkInfo(l).title.replace(/…$/, '')].filter(w => w && w.length >= 2);
    const p = (async () => {
      for (const w of words) {
        const r = await GW.search(w, {types: ['doc'], pageSize: 50}), g = r && r.groups && r.groups.doc;
        if (!g || g.error) throw new Error((g && g.message) || '문서 검색 결과를 읽지 못했습니다.');
        const hit = (g.items || []).find(x => String(x.docId) === id && x.title);
        if (!hit) continue;
        d.map[id] = String(hit.title).slice(0, 300);
        const keys = Object.keys(d.map); if (keys.length > 300) for (const k of keys.slice(0, keys.length - 300)) if (k !== id) delete d.map[k];
        if (d.owner === currentKey) try { store.set('docTitles', d.map); } catch {}
        return d.map[id];
      }
      d.miss.add(id); return '';
    })().catch(() => '').finally(() => d.wait.delete(id));
    d.wait.set(id, p);
    return p;
  }
  // 목록을 읽은 뒤 남은 할 일의 문서 이름을 한 건씩 미리 찾는다. 찾은 것은 보관하므로 다음부터는 다시 찾지 않는다.
  async function docTitlePrefetch(list) {
    const d = docTitles(); if (d.busy || typeof GW !== 'object' || typeof GW.search !== 'function') return;
    d.busy = true;
    try {
      const links = list.filter(t => !t.done).flatMap(t => [...((t.meta && t.meta.ln) || []), ...todoMemoLinkList(t.memo).map(m => R.tdMemoToLn(m))]).filter(l => l && l.t === 'doc' && !d.miss.has(docLinkId(l)) && !todoLinkFull(l));
      for (const l of links.slice(0, 30)) { if (document.hidden || d.owner !== currentKey) return; await docTitleLoad(l); }
    } finally { d.busy = false; }
  }
  // 말풍선은 한 개만 두고 가장 위 층(popover)에 띄운다. 목록 칸이나 창에 잘리지 않는다.
  const docTipAttrs = ({kind, no = '', name = '', l = null, note = ''}) => `data-dt="${esc(docLinkId(l))}" data-dt-kind="${esc(kind)}" data-dt-no="${esc(no)}" data-dt-name="${esc(name)}" data-dt-note="${esc(note)}"`;
  let docTipTimer = 0;
  function docTipHide() {
    clearTimeout(docTipTimer); docTipTimer = 0;
    const p = root.querySelector('#docTip'); if (!p || !p.owner) return;
    p.owner.removeAttribute('aria-describedby'); p.owner = null;
    if (p.matches(':popover-open')) p.hidePopover();
  }
  function docTipShow(el) {
    docTipHide(); if (!el.isConnected) return;
    let p = root.querySelector('#docTip');
    if (!p) {
      p = document.createElement('div'); p.id = 'docTip'; p.className = 'doc-tip'; p.popover = 'manual'; p.setAttribute('role', 'tooltip');
      p.append(...['span', 'b', 'small'].map(t => document.createElement(t)));
      root.querySelector('#wc').append(p);
    }
    const {dt: id, dtKind: kind, dtNo: no, dtName: name, dtNote: note} = el.dataset, l = id ? {t: 'doc', k: 'u:' + id, no, ti: name.replace(/…$/, '')} : null;
    const fill = (title, more) => {
      const [head, main, foot] = p.children;
      head.textContent = [kind, no].filter(Boolean).join(' · '); main.textContent = title || name || no; foot.textContent = [more, note].filter(Boolean).join(' · ');
      const r = uiRect(el), v = uiRect(wcEl), w = p.offsetWidth, h = p.offsetHeight, up = r.bottom + 8 + h > v.bottom && r.top - 8 - h > 0;
      p.style.left = Math.max(8, Math.min(r.left, v.right - w - 8)).toFixed(0) + 'px'; p.style.top = (up ? r.top - 8 - h : r.bottom + 8).toFixed(0) + 'px';
    };
    p.owner = el; el.setAttribute('aria-describedby', p.id); p.showPopover();
    const known = l ? todoLinkFull(l) : name;
    if (known || !l) return fill(known);
    fill('', '전체 이름을 찾는 중');
    docTitleLoad(l).then(t => { if (p.owner === el && el.isConnected) fill(t, t ? '' : '전체 이름을 찾지 못했습니다'); });
  }
  if (typeof root === 'object' && root && root.addEventListener) {
    const at = e => e.target && e.target.closest ? e.target.closest('[data-dt]') : null;
    root.addEventListener('pointerover', e => { const el = at(e), p = root.querySelector('#docTip'); if (el && p && p.owner === el) return; docTipHide(); if (el && e.pointerType !== 'touch') docTipTimer = setTimeout(docTipShow, 120, el); });
    root.addEventListener('focusin', e => { const el = at(e); if (el && el.matches(':focus-visible')) docTipShow(el); });
    for (const ev of ['focusout', 'pointerleave', 'pointerdown', 'scroll']) root.addEventListener(ev, docTipHide, true);
    root.addEventListener('keydown', e => { if (e.key === 'Escape') docTipHide(); }, true);
  }
  function todoLinkRow({icon, kind, no, name, go, cue, tipAttrs, side = ''}) {
    return `<li class="td-lk"><button type="button" class="td-lk-go" ${go} ${tipAttrs}>${ic(icon)}<span class="td-lk-k">${esc(kind)}</span>${no ? `<span class="td-lk-no">${esc(no)}</span>` : ''}<span class="td-lk-t">${esc(name)}</span><span class="td-lk-cue">${esc(cue)}${cue === '새 탭' ? ic('ext') : ''}</span></button>${side}</li>`;
  }
  const todoMemoLinkList = memo => typeof R.tdMemoLinks === 'function' ? R.tdMemoLinks(memo, typeof location === 'object' ? location.origin : '', {web: true}) : [];
  function todoMemoLinksHtml(memo, {ro = false, ln = []} = {}) {
    const on = new Set(ln.map(l => l.u));
    return todoMemoLinkList(memo).filter(l => !on.has(l.url)).map(l => {
      const web = l.kind === 'web', x = R.tdMemoToLn(l), info = x ? R.tdLinkInfo(x, todoLinkFull(x)) : null;
      const kind = web ? '웹' : info ? info.kind : l.kind === 'todo' ? '할 일' : '그룹웨어', no = web ? l.label : info ? info.no : '', name = info ? info.title : l.hint || (web ? l.url.replace(/^https?:\/\/[^/]+\/?/, '') : l.label);
      const side = web ? '' : `<button type="button" class="btn sm ghost" data-act="openUrl" data-url="${esc(l.url)}" data-title="${esc(l.hint || l.label)}" aria-label="${esc(`${kind} ${no || name} 여기서 보기`)}" title="이 창 안의 처리 창에서 엽니다">여기서 보기</button>${x && !ro ? `<button type="button" class="btn sm ghost" data-act="tdMemoToLink" data-url="${esc(l.url)}" title="메모의 긴 주소를 지우고 연결 문서로 옮깁니다">연결로 옮기기</button>` : ''}`;
      return todoLinkRow({icon: web ? 'ext' : 'doc', kind, no, name, cue: '새 탭', tipAttrs: docTipAttrs({kind, no, name: web ? l.url : name, l: x, note: '새 탭에서 엽니다'}), go: `data-act="${web ? 'tdMemoWebTab' : 'tdMemoLinkTab'}" data-url="${esc(l.url)}"`, side});
    }).join('');
  }
  // 메모를 고치는 동안에는 주소가 바뀐 때만 다시 그린다(글자마다 다시 그리면 초점과 읽어 주기가 흔들린다).
  const todoMemoKey = memo => todoMemoLinkList(memo).map(l => l.url + '|' + l.hint).join('\n');
  function todoMemoLinksRefresh() {
    const box = $('#tdeLn'), memo = $('#tdeMemo'); if (!box || !memo || todoMemoKey(memo.value) === TD.memoKey) return;
    box.innerHTML = todoLinksHtml(TD.sel === 'new' ? TD.draft : todoFind(TD.sel), {memo: memo.value});
  }
  function todoChecklistHtml(t, isNew) {
    const cl = isNew ? ((t && t.checklist) || []).map((c, i) => ({id: 'n' + i, title: c, done: false})) : ((t && t.checklist) || []);
    return `<h3>체크리스트 <span class="muted">${cl.filter(c => c.done).length}/${cl.length}</span></h3><p class="muted td-hint">${isNew ? '새 할 일은 체크리스트를 30개까지 저장합니다.' : '기존 체크리스트의 추가·수정·체크·삭제는 저장 버튼과 관계없이 그룹웨어에 즉시 반영됩니다.'}</p>${cl.length ? `<ul class="td-tree-list" role="list" aria-label="하위 항목">${cl.map(c => todoChecklistItem(t, c, {isNew})).join('')}</ul>` : ''}<div class="bar"><label for="tdeSub" class="vh">체크리스트 추가</label><input class="inp grow" id="tdeSub" value="${esc(TD.subDraft || '')}" placeholder="세부 단계를 쓰고 Enter" autocomplete="off"><button class="btn sm" data-act="tdSubAdd" ${TD.subAdding || TD.subAddUncertain || (!isNew && (TD.err || TD.cached || !TD.complete)) ? 'disabled' : ''}>추가</button></div>${TD.subAddError ? `<p class="err" role="alert">${esc(TD.subAddError)}</p>` : ''}${TD.subRecovery?.length ? `<label class="td-f">저장되지 않았거나 확인이 필요한 항목<textarea class="inp" rows="4" readonly>${esc(TD.subRecovery.map(x => x.title + (x.uncertain ? ' (반영 여부 확인 필요)' : '')).join('\n'))}</textarea></label>` : ''}`;
  }
  // memo: 고치고 있는 메모 글(주지 않으면 저장된 메모). 창을 새로 그릴 때 앞 할 일의 메모 칸을 읽지 않도록 부르는 쪽이 넘긴다.
  function todoLinksHtml(t, {ro = false, memo = (t && t.memo) || ''} = {}) {
    const m = (TD.sel !== 'new' && TD.edMeta) || (t && t.meta) || {}, ln = m.ln || [], lq = TD.linkQ || '';
    const gone = !ro && TD.lnDrop && TD.lnDrop.sel === TD.sel ? TD.lnDrop : null;
    TD.memoKey = todoMemoKey(memo);
    const rows = ln.map((l, i) => {
      const x = R.tdLinkInfo(l, todoLinkFull(l)), mail = l.t === 'mail', tab = !mail && !!l.u, who = `${x.kind} ${x.no || x.title}`;
      return todoLinkRow({icon: mail ? 'mail' : 'doc', kind: x.kind, no: x.no, name: x.title, cue: tab ? '새 탭' : '열기', tipAttrs: docTipAttrs({kind: x.kind, no: x.no, name: x.title, l: mail ? null : l, note: tab ? '새 탭에서 엽니다' : '이 창 안의 처리 창에서 엽니다'}), go: tab ? `data-act="tdLinkTab" data-i="${i}"` : `data-act="tdLinkOpen" data-i="${i}"`,
        side: `${tab ? `<button type="button" class="btn sm ghost" data-act="tdLinkOpen" data-i="${i}" aria-label="${esc(who + ' 여기서 보기')}" title="이 창 안의 처리 창에서 엽니다">여기서 보기</button>` : ''}${ro ? '' : `<button type="button" class="btn sm ghost icon" data-act="tdLinkDel" data-i="${i}" aria-label="${esc(who + ' 연결 끊기')}" title="연결 끊기">${ic('x')}</button>`}`});
    }).join('') + todoMemoLinksHtml(memo, {ro, ln});
    const n = (rows.match(/<li /g) || []).length;
    if (ro && !n) return '';
    const undo = gone ? `<p class="td-lk-undo" role="status"><span>${esc(gone.l.no || gone.l.ti || '문서')} 연결을 끊었습니다. 저장하면 반영됩니다.</span><button type="button" class="btn sm" data-act="tdLinkUndo">되돌리기</button></p>` : '';
    const add = ro ? '' : TD.linkOpen ? `<div class="td-lk-find"><div class="bar"><label for="tdeLinkQ" class="vh">연결할 문서 찾기</label><input class="inp grow" id="tdeLinkQ" placeholder="제목·문서번호로 찾거나 기안문 주소를 붙여 넣으세요" value="${esc(lq)}" autocomplete="off"><button type="button" class="btn sm ghost" data-act="tdLinkClose">닫기</button></div><div class="td-lc" id="tdeLinkC">${todoLinkFoundHtml(lq)}</div></div>` : '';
    return `<div class="td-lk-h"><h3>문서·링크${n ? ` <span class="muted">${n}</span>` : ''}</h3>${ro || TD.linkOpen ? '' : `<button type="button" class="btn sm ghost" data-act="tdLinkFind">${ic('plus')}문서·메일 연결</button>`}</div>${n ? `<ul class="td-lks" role="list">${rows}</ul>` : ''}${undo}${add}`;
  }
  const todoLinkFoundHtml = q => todoLinkCandidates(q).map((c, i) => `<button type="button" class="td-lk-go" data-act="tdLinkAdd" data-i="${i}">${ic(c.t === 'mail' ? 'mail' : 'doc')}<span class="td-lk-t on">${esc(c.ti)}</span><span class="td-lk-no">${esc(c.sub || '')}</span><span class="td-lk-cue">연결</span></button>`).join('') || '<p class="muted td-hint">찾은 항목이 없습니다. 기안문 주소를 붙여 넣어도 됩니다.</p>';
  // 목록 줄에서 바로 여는 링크(최대 3개, 나머지는 자세히 창에서). 연결한 문서가 먼저, 메모 속 주소가 다음이다.
  function todoQuickLinksHtml(t) {
    const ln = (t.meta && t.meta.ln) || [], on = new Set(ln.map(l => l.u)), id = esc(t.id);
    const all = [...ln.map((l, i) => { const x = R.tdLinkInfo(l, todoLinkFull(l)); return {icon: l.t === 'mail' ? 'mail' : 'doc', kind: x.kind, name: x.no || x.title, no: x.no, full: x.title, l: l.t === 'mail' ? null : l, tab: l.t !== 'mail', go: `data-act="tdLinkQuick" data-id="${id}" data-i="${i}"`}; }),
      ...todoMemoLinkList(t.memo).filter(l => !on.has(l.url)).map(l => { const y = R.tdMemoToLn(l), x = y ? R.tdLinkInfo(y, todoLinkFull(y)) : null, web = l.kind === 'web'; return {icon: web ? 'ext' : 'doc', kind: web ? '웹' : x ? x.kind : l.kind === 'todo' ? '할 일' : '그룹웨어', name: web ? l.label : (x && (x.no || x.title)) || l.hint || '화면', no: x ? x.no : '', full: web ? l.url : (x && x.title) || l.hint || l.label, l: y, tab: true, go: `data-act="${web ? 'tdMemoWebTab' : 'tdMemoLinkTab'}" data-url="${esc(l.url)}"`}; })];
    if (!all.length) return '';
    // 보고서 할 일: 연결한 계획서로 결과보고 쓰기를 바로 시작한다(계획서 고르기의 [작성]과 같은 처리기)
    const rp = /^보고서\(/.test(t.title || '') && !t.done && typeof todoReportNow === 'function' && (typeof allowed !== 'function' || allowed('draftResult')) ? R.tdReportPlanId(t, (todoReportNow() || {}).plans) : '';
    return `<div class="td-ql" role="group" aria-label="문서·링크 바로 열기">${all.slice(0, 3).map(x => `<button type="button" class="td-ql-b" ${x.go} ${docTipAttrs({kind: x.kind, no: x.no, name: x.full, l: x.l, note: x.tab ? '새 탭에서 엽니다' : 'GW 비서에서 엽니다'})}>${ic(x.icon)}<span class="td-ql-k">${esc(x.kind)}</span><span class="td-ql-n">${esc(x.name)}</span></button>`).join('')}${all.length > 3 ? `<button type="button" class="td-ql-b" data-act="tdSel" data-id="${id}">외 ${all.length - 3}개</button>` : ''}${rp ? `<button type="button" class="td-ql-b" data-act="selectPlanForResult" data-id="${esc(rp)}" title="연결한 계획서로 결과보고 기안을 준비합니다">${ic('doc')}<span class="td-ql-n">결과보고 작성</span></button>` : ''}</div>`;
  }
  // 체크리스트·연결 칸만 다시 그린다(고치던 제목·메모는 그대로)
  function todoRefreshSections() {
    const isNew = TD.sel === 'new', t = isNew ? TD.draft : todoFind(TD.sel);
    const a = $('#tdeCl'); if (a) { const input = $('#tdeSub'); const focused = input && root.activeElement === input, start = focused ? input.selectionStart : null, end = focused ? input.selectionEnd : null; if (input && !TD.subAdding) TD.subDraft = input.value; a.innerHTML = todoChecklistHtml(t, isNew); const next = $('#tdeSub'); if (focused && next) { next.focus(); if (start != null) next.setSelectionRange(start, end); } }
    const b = $('#tdeLn'); if (b) b.innerHTML = todoLinksHtml(t, {memo: ($('#tdeMemo') || {}).value});
  }
  const todoDirtyField = id => /^tde/.test(id || '') && !/^(tdeLinkQ|tdePerson|tdeBulk\w*|tdeFx\w*)$/.test(id);
  // 편집기 값 → 저장할 값. 잘못된 값은 {err}
  function todoReadEditor() {
    const v = id => (($('#' + id) || {}).value || '').trim();
    const title = v('tdeTitle');
    if (!title) return {err: '제목을 입력하세요.', field: $('#tdeBiz') ? '#tdeBiz' : '#tdeTitle'};
    const due = v('tdeDue');
    const repV = v('tdeRep');
    let rp = null;
    if (repV === 'wd') rp = {f: 'wd'};
    else if (repV === 'w') { const wd = [0, 1, 2, 3, 4, 5, 6].filter(n => ($('#tdeW' + n) || {}).checked); if (!wd.length) return {err: '반복할 요일을 고르세요.', field: '#tdeW1'}; rp = {f: 'w', wd}; }
    else if (repV === 'm') { const md = Number(v('tdeMd')); if (!Number.isInteger(md) || md < 1 || md > 31) return {err: '매월 며칠인지 1~31로 입력하세요.', field: '#tdeMd'}; rp = {f: 'm', md}; }
    else if (repV === 'me') rp = {f: 'm', md: -1};
    if (rp && !due) return {err: '반복 할 일은 첫 기한을 넣어 주세요.', field: '[data-act=dpOpen][data-id=tdeDue]'};
    const cur = TD.sel === 'new' ? (TD.draft || {meta: {}}) : todoFind(TD.sel);
    const meta = {...((TD.sel !== 'new' && TD.edMeta) || (cur && cur.meta) || {})};
    meta.rp = rp || undefined;
    if (rp && !meta.sid) meta.sid = 's' + Date.now().toString(36);
    if (rp) meta.stop = undefined;
    else if (meta.sid) meta.stop = 1; // 반복을 끄면 묶음 번호는 두고 멈춤 표시(예전 회차에서 다시 만들어지지 않게)
    const bud = v('tdeBud');
    if ($('#tdeBud')) {
      if (bud) {
        const [p, h, c] = bud.split('|');
        const amt = Number(v('tdeAmt').replace(/[^0-9]/g, ''));
        if (!amt) return {err: '집행 예정 금액을 입력하세요.', field: '#tdeAmt'};
        const opt = todoBudgetOptions(meta.b).find(o => o.v === bud);
        const old = meta.b && meta.b.c === c ? meta.b : {};
        meta.b = {...old, p, h, c, n: (opt && opt.name) || old.n || c, a: amt, d: v('tdeBudDate') || due || '', st: old.st || 'plan'};
      } else meta.b = undefined;
    }
    let start = v('tdeStart');
    if (start && !due) return {err: '시작일을 넣으면 기한(종료일)도 넣어 주세요.', field: '[data-act=dpOpen][data-id=tdeDue]'};
    if (start && start > due) return {err: '시작일이 기한보다 뒤입니다.', field: '[data-act=dpOpen][data-id=tdeStart]'};
    if (!start) start = due;
    const out = {title, due, start, importance: v('tdeImp') || '0', dday: !!($('#tdeDday') || {}).checked && !!due, memo: (($('#tdeMemo') || {}).value || '').replace(/\s+$/, ''), meta};
    if ($('#tdeHours') && !$('#tdeHours').disabled) { const hours = v('tdeHours'); if (hours && !/^\d{1,10}(?:\.\d{1,2})?$/.test(hours)) return {err: '투입공수는 숫자로 소수 둘째 자리까지 입력하세요.', field: '#tdeHours'}; out.manHour = hours && Number(hours) ? hours : ''; }
    if (TD.edFiles?.length) out.files = TD.edFiles;
    if (TD.edDrop?.length) out.removeSns = TD.edDrop.map(x => x.sn);
    if ($('#tdeRate')) out.rate = Number(v('tdeRate')) || 0;
    return out;
  }
  // 있던 할 일을 고칠 때는 바뀐 칸만 보낸다(첨부가 있는 ToDo도 중요도·진행률은 저장되게)
  function todoEditorDiff(t, f) {
    const out = {};
    if (f.files?.length) out.files = f.files;
    if (f.removeSns?.length) out.removeSns = f.removeSns;
    if (f.title !== t.title) out.title = f.title;
    if (f.due !== (t.due || '')) out.due = f.due;
    if (f.start !== (t.start || t.due || '')) out.start = f.start;
    if (!!f.dday !== !!t.dday) out.dday = f.dday;
    if (f.importance !== (t.imp || '0')) out.importance = f.importance;
    if (f.rate !== undefined && f.rate !== Number(t.rate || 0)) out.rate = f.rate;
    if (f.manHour !== undefined && TD.hours?.id === t.id && Number(f.manHour || 0) !== Number(TD.hours.value || 0)) out.manHour = f.manHour;
    const clean = m => JSON.stringify(Object.fromEntries(Object.entries(m || {}).filter(([, x]) => x !== undefined && x !== null && x !== '' && !(Array.isArray(x) && !x.length)).sort(([a], [b]) => a.localeCompare(b))));
    if (f.memo !== (t.memo || '') || clean(f.meta) !== clean(t.meta)) { out.memo = f.memo; out.meta = f.meta; }
    return out;
  }
  async function todoSaveEditor() {
    if (TD.saving || TD.subAdding || Object.values(TD.subBusy || {}).some(Boolean)) return;
    if (TD.uncertain) { toast('저장 여부를 목록에서 먼저 확인한 뒤 편집기를 닫아 주세요.'); return; }
    if (TD.subEdit) { $('#tdeSubEdit')?.focus(); toast('체크리스트 제목 수정을 저장하거나 취소해 주세요.'); return; }
    const sub = $('#tdeSub');
    if (sub?.value.trim()) { sub.focus(); toast('입력 중인 체크리스트를 추가하거나 내용을 지운 뒤 저장해 주세요.'); return; }
    if (typeof todoPeopleTake === 'function') todoPeopleTake();
    const f = todoReadEditor();
    if (f.err) {
      const field = $(f.field), details = field?.closest('details');
      if (details) details.open = true;
      field?.focus(); toast(f.err); return;
    }
    TD.saving = true; TD.dirty = true; const saveButton = root.querySelector('#tdEd [data-act="tdSave"]'); if (saveButton) { saveButton.disabled = true; saveButton.textContent = '저장 중…'; }
    const picker = $('#tdeFiles'); if (picker) picker.disabled = true;
    const editor = $('#tdEd'); if (editor) editor.inert = true;
    let r;
    if (TD.sel === 'new') { r = await todoCreate({...f, checklist: (TD.draft && TD.draft.checklist) || []}); if (r.ok) { TD.sel = r.id; TD.draft = null; TD.editBase = todoFind(r.id) ? {...todoFind(r.id)} : null; if (r.remaining?.length) { TD.subRecovery = r.remaining; TD.subAddError = '일부 항목을 저장하지 못했거나 결과를 확인하지 못했습니다. 아래 내용을 보존했습니다. 중복 방지를 위해 목록을 확인해 주세요.'; } } }
    else { const t = todoFind(TD.sel), base = TD.editBase; const changed = !t || !base || ['title','due','start','contents','imp','rate','dday','files'].some(k => (t[k] ?? '') !== (base[k] ?? '')); if (changed) { if (typeof todoTask === 'function') todoTask()('fail'); r = {ok: false, text: '다른 곳에서 할 일이 바뀌었습니다. 입력 내용을 확인한 뒤 닫고 다시 열어 주세요.'}; } else { const d = todoEditorDiff(base, f); r = Object.keys(d).length ? await todoSave(TD.sel, d) : {ok: true, text: '바뀐 내용이 없습니다.'}; } }
    if (editor) editor.inert = false;
    if (r.ok && !f.dday && f.due && typeof todoDdayMarkSeen === 'function') todoDdayMarkSeen(TD.sel, f.due);
    TD.saving = false; TD.dirty = !r.ok || !!r.remaining?.length; TD.uncertain = !!r.uncertain; if (r.ok) { TD.edMeta = null; TD.lnDrop = null; todoFilesReset(); if (!TD.cached && !TD.err && TD.complete && todoFind(TD.sel)) TD.editBase = {...todoFind(TD.sel)}; }
    if (r.ok && !TD.editBase && TD.sel !== 'new') { TD.subRecovery ||= []; TD.subAddError ||= '저장된 할 일을 다시 읽지 못했습니다. 목록을 확인해 주세요.'; TD.dirty = true; }
    TD.saveTried = TD.dirty; // 저장하다 남은 것을 버리는 일은 이미 결과를 적었다(todoTaskQuit)
    if (r.ok) { todoLoadFiles(TD.sel); toast(r.text || '그룹웨어 ToDo에 저장했습니다.'); }
    else { if (picker) picker.disabled = false; toast(r.text); }
    if (S.view === 'mytodo' || TD.over) { if (r.ok) { if (S.view === 'mytodo') renderMain(); else todoRerenderEditor(); $('#tdEd [data-act=tdSave]')?.focus(); } else if (saveButton) { saveButton.disabled = false; saveButton.textContent = '저장'; } }
  }
  function todoRerenderEditor() { const ed = $('#tdEd'); if (ed) { const active = root.activeElement, id = ed.contains(active) && active.id; ed.innerHTML = todoEditorHtml(); if (id) (root.getElementById(id) || ed).focus(); if (!TD.dirty && typeof todoNewSnap === 'function') TD.newBase = todoNewSnap(); } }
  let todoReturnFocus = null, todoMainObserver = null;
  function todoSetBackgroundInert(on) {
    if (on && typeof favBoxHide === 'function') favBoxHide(); // 편집 창 뒤에 비서 안에서 연 즐겨찾기를 남기지 않는다
    for (const el of root.querySelectorAll('#wc > header, #wc > nav, #wc > main, #wc > #pane, #wc > #band')) el.inert = on || (el.id !== 'pane' && !!$('#pane:not([hidden])'));
  }
  // 화면을 바꾸지 않고 지금 화면 위에 편집창만 띄운다(닫으면 원래 자리에 그대로 남는다)
  function todoOverlayOpen() {
    const wc = $('#wc'); if (!wc) return;
    TD.over = true; wc.querySelector(':scope > .td-workspace')?.remove();
    const layer = document.createElement('div'); layer.innerHTML = todoWorkspaceHtml();
    wc.appendChild(layer.firstElementChild); todoSetBackgroundInert(true);
  }
  function todoCleanupWorkspace() {
    TD.over = false; root.querySelector('#wc > .td-workspace')?.remove(); todoSetBackgroundInert(false);
    window.removeEventListener('keydown', todoWorkspaceKey, true);
    todoMainObserver?.disconnect(); todoMainObserver = null;
  }
  function todoMountWorkspace() {
    if (S.view !== 'mytodo' || !TD.sel) return;
    const layer = root.querySelector('#main > .td-workspace'), wc = $('#wc');
    if (!layer || !wc) return;
    wc.appendChild(layer); todoSetBackgroundInert(true);
  }
  // 상위 다이얼로그와 날짜 선택기가 열렸을 때는 그 창이 키를 먼저 받는다.
  function todoWorkspaceKey(e) {
    const ed = $('#tdEd');
    if (!ed || !(S.view === 'mytodo' || TD.over) || !S.open || e.isComposing || e.keyCode === 229 || (typeof dpIsOpen === 'function' && dpIsOpen()) || $('#overlay .modal .dlg, #overlay .menu')) return;
    const target = e.composedPath()[0], pv = $('#wc .td-pv');
    if (pv) { // 첨부 미리보기가 열려 있으면 Esc는 미리보기만 닫고, Tab은 미리보기 안에서 돈다
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); todoPreviewClose(); return; }
      if (e.key === 'Tab') { const its = [...pv.querySelectorAll('button:not([disabled]), iframe')], i = its.indexOf(root.activeElement); if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === its.length - 1)) { e.preventDefault(); its[e.shiftKey ? its.length - 1 : 0]?.focus(); } }
      return;
    }
    if (e.key === 'Escape' && target?.id !== 'tdeSubEdit') { e.preventDefault(); e.stopImmediatePropagation(); HOME_ACTS.tdClose(); return; }
    // Ctrl+Enter·Ctrl+S, 제목 칸의 Enter는 저장(글자 조합 중에는 위에서 이미 걸러짐)
    if (((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || String(e.key).toLowerCase() === 's')) || (e.key === 'Enter' && !e.shiftKey && /^tde(Title|Biz|Det)$/.test(target?.id || ''))) { e.preventDefault(); e.stopImmediatePropagation(); todoSaveEditor(); return; }
    if (e.key !== 'Tab') return;
    const items = [...ed.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], summary, [tabindex]:not([tabindex="-1"])')].filter(x => x.getClientRects().length && !x.closest('[inert]'));
    const i = items.indexOf(root.activeElement);
    if (!items.length) { e.preventDefault(); ed.focus(); }
    else if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === items.length - 1)) { e.preventDefault(); items[e.shiftKey ? items.length - 1 : 0].focus(); }
  }
  function todoLoadFiles(id) {
    if (!id || id === 'new' || !todoGwOk()) return;
    const owner = currentKey, generation = {}, request = TD.fileView = {id, loading: true, generation};
    Promise.resolve().then(() => GW.todoAttachments(id)).then(files => { if (currentKey !== owner || TD.sel !== id || TD.fileView !== request) return; TD.fileView = {id, files, generation}; const box = $('#tdeExistingFiles'); if (box) box.innerHTML = todoExistingFilesHtml(todoFind(id)); }).catch(() => { if (currentKey !== owner || TD.sel !== id || TD.fileView !== request) return; TD.fileView = {id, error: true, generation}; const box = $('#tdeExistingFiles'); if (box) box.innerHTML = todoExistingFilesHtml(todoFind(id)); });
  }
  // 첨부 미리보기: 할 일 창 위에 그룹웨어 문서 뷰어를 크게 띄운다(새 탭을 열지 않음). 주소는 GW.todoAttachmentView가 같은 출처 뷰어인지 확인한 것만 쓴다.
  let todoPvSeq = 0;
  function todoPreviewClose() {
    todoPvSeq++;
    const pv = root.querySelector('#wc .td-pv'); if (!pv) return;
    const back = pv.dataset.sn; pv.remove();
    const ed = $('#tdEd'); if (ed) { ed.inert = false; const btn = [...ed.querySelectorAll('[data-act=tdFileView]')].find(x => x.dataset.sn === back); (btn || ed).focus(); }
  }
  async function todoPreviewOpen(sn) {
    const id = TD.sel, layer = root.querySelector('#wc > .td-workspace'), x = (TD.fileView?.files || []).find(f => f.sn === sn);
    if (!layer || !x || !id || id === 'new') return;
    todoPreviewClose();
    const seq = ++todoPvSeq, pv = document.createElement('div');
    pv.className = 'td-pv'; pv.dataset.sn = sn; pv.setAttribute('role', 'dialog'); pv.setAttribute('aria-modal', 'true'); pv.setAttribute('aria-label', '첨부 미리보기 ' + x.name);
    pv.innerHTML = `<div class="td-pv-h"><b>${esc(x.name)}</b><span class="acts"><button class="btn sm" data-act="tdFileDown" data-sn="${esc(sn)}">${ic('down')}내려받기</button><button class="btn sm ghost" data-act="tdPvClose" aria-label="미리보기 닫기">${ic('x')}닫기</button></span></div><div class="td-pv-b"><p class="muted" role="status"><span class="spin"></span> 미리보기를 준비하는 중입니다…</p></div>`;
    layer.appendChild(pv);
    const ed = $('#tdEd'); if (ed) ed.inert = true;
    pv.querySelector('[data-act=tdPvClose]')?.focus();
    try {
      const v = await GW.todoAttachmentView(id, sn);
      if (seq !== todoPvSeq || !pv.isConnected) return;
      const body = pv.querySelector('.td-pv-b'), fr = document.createElement('iframe');
      fr.title = x.name; fr.src = v.url; fr.setAttribute('referrerpolicy', 'same-origin');
      // 뷰어 안을 누른 뒤에도 Esc로 닫히게(같은 출처라 키를 들을 수 있다)
      fr.addEventListener('load', () => { try { fr.contentWindow.addEventListener('keydown', e => { if (e.key === 'Escape') todoPreviewClose(); }, typeof bootListenerOptions === 'function' ? bootListenerOptions() : undefined); } catch {} });
      body.replaceChildren(fr);
    } catch (e) {
      if (seq !== todoPvSeq || !pv.isConnected) return;
      const body = pv.querySelector('.td-pv-b'); if (body) body.innerHTML = `<p class="err" role="alert">미리보기를 열지 못했습니다: ${esc(String((e && e.message) || e).slice(0, 120))}</p><p class="muted">미리보기를 지원하지 않는 파일일 수 있습니다. [내려받기]로 열어 보세요.</p>`;
    }
  }
  function todoOpen(id) {
    if (TD.saving || TD.subAdding || Object.values(TD.subBusy || {}).some(Boolean) || (TD.sel === id && TD.dirty)) return;
    if ((TD.dirty || TD.subEdit) && TD.sel && TD.sel !== id && !confirm('수정 중인 내용이 저장되지 않았습니다. 버리고 다른 할 일을 열까요?')) return;
    if ((TD.dirty || TD.subEdit) && TD.sel && TD.sel !== id && typeof todoTaskQuit === 'function' && (typeof todoHasChanges !== 'function' || todoHasChanges())) todoTaskQuit();
    TD.saveTried = false;
    if (!TD.sel) { const active = root.activeElement; todoReturnFocus = {element: active, act: active?.dataset?.act, id: active?.dataset?.id}; window.addEventListener('keydown', todoWorkspaceKey, true); todoMainObserver = new MutationObserver(() => { if (!TD.sel || !(S.view === 'mytodo' || TD.over)) todoCleanupWorkspace(); }); const main = $('#main'); if (main) todoMainObserver.observe(main, {childList: true}); }
    if (id === 'new' && TD.pendingDraft) { TD.draft = TD.pendingDraft; TD.pendingDraft = null; }
    todoSubEditEnd(); TD.sel = id; TD.subDraft = ''; TD.subAddError = ''; TD.subRecovery = null; TD.subAddUncertain = false; TD.uncertain = false; TD.editBase = id === 'new' ? null : {...todoFind(id)}; todoFilesReset(); todoPreviewClose(); TD.dirty = false; TD.linkOpen = false; TD.linkQ = ''; TD.edMeta = null; TD.lnDrop = null; TD.hours = null; TD.fileView = {id, loading: true};
    if (typeof flowRemember === 'function' && id !== 'new' && todoFind(id)) flowRemember('todo:' + id, todoFind(id).title, () => { open('today'); if (S.open && todoFind(id)) todoOpen(id); });
    if (id !== 'new' && todoGwOk()) {
      todoLoadFiles(id);
      const owner = currentKey, request = TD.fileView;
      GW.todoDetail(id).then(d => { if (currentKey !== owner || TD.sel !== id || TD.fileView !== request && TD.fileView?.generation !== request.generation) return; TD.hours = {id, value: String(d.manHour ?? '')}; const el = $('#tdeHours'); if (el && !el.dataset.changed) { el.value = TD.hours.value; el.disabled = false; } }).catch(() => { if (currentKey === owner && TD.sel === id && TD.fileView?.generation === request.generation) toast('투입공수를 불러오지 못했습니다. 다른 내용은 그대로 확인할 수 있습니다.'); });
    }
    if (typeof bpEnsurePinnedRows === 'function') bpEnsurePinnedRows().then(() => { if ((S.view === 'mytodo' || TD.over) && TD.sel && !TD.dirty) todoRerenderEditor(); });
    if (S.view === 'mytodo') { TD.over = false; renderMain(); } else todoOverlayOpen(); // 화면은 그대로 두고 편집창만 띄운다
    TD.newBase = typeof todoNewSnap === 'function' ? todoNewSnap() : null; // 새 할 일: 닫을 때 처음 상태와 비교한다
    setTimeout(() => { const ed = $('#tdEd'); if (ed) ((id === 'new' && ($('#tdeBiz') || $('#tdeTitle'))) || ed.querySelector('[data-act=tdClose]') || ed).focus(); }, 30);
  }
  // 빠른 추가: 끝에 붙은 날짜 말("금요일", "다음주 월요일", "11/28", "내일")을 기한으로 읽는다
  // 빠른 추가: 끝에 붙은 날짜 말(기한)·기간(11/24~11/28)·중요도(!긴급)를 읽는다(todo-plan.mjs tdParseQuick)
  function todoSplitQuick(text) { return R.tdParseQuick(text); }
  async function todoQuickAdd() {
    const i = $('#tdQuick'); if (!i || TD.adding) return;
    const raw = i.value.trim();
    if (!raw && !(typeof todoQKind === 'function' && todoQKind() && todoQBiz())) { i.focus(); toast('할 일을 입력하세요.'); return; }
    const {sp, due, start, importance} = typeof todoQuickPlan === 'function' ? todoQuickPlan() : (() => { const sp0 = todoSplitQuick(raw), picked = ($('#tdQuickDue') || {}).value || '', due0 = ($('#tdQuickDue') || {}).dataset?.userSet ? picked : sp0.due || today(), sel = ($('#tdQuickImp') || {}).value || '0'; return {sp: sp0, due: due0, start: sp0.due === due0 && sp0.start ? sp0.start : due0, importance: sel !== '0' ? sel : sp0.imp || '0'}; })();
    const qTitle = typeof todoQuickTitle === 'function' ? todoQuickTitle(sp.title) : sp.title;
    i.disabled = true; TD.adding = true;
    const r = await todoCreate({title: qTitle, due, start, importance}).finally(() => { TD.adding = false; });
    const i2 = $('#tdQuick'); if (i2) i2.disabled = false;
    if (r.ok) { const q = $('#tdQuick'); if (q) q.value = ''; const d = $('#tdQuickDue'); if (d) { d.value = today(); delete d.dataset.userSet; if (typeof dateFieldSync === 'function') dateFieldSync('tdQuickDue'); } const c = $('#tdQuickImp'); if (c) c.value = '0'; if (typeof todoAddHintSync === 'function') todoAddHintSync(); toast(`그룹웨어 ToDo에 추가했습니다${due ? ` (${sp.start && due === sp.due && sp.start !== due ? '기간 ' + todoMd(sp.start) + '~' : '기한 '}${todoMd(due)})` : ''}${importance !== '0' ? ' · ' + R.tdImpLabel(importance) : ''}.`); }
    else { const q = $('#tdQuick'); if (q && !q.value) q.value = raw; toast(r.text); } // 저장하지 못했으면 쓴 글을 되돌려 둔다
    setTimeout(() => $('#tdQuick')?.focus(), 30);
  }
  // 다른 화면의 "할 일로" 버튼과 대화 도구가 부르는 공용 추가(예전 addTodo 대신). 결과 객체를 돌려준다.
  async function todoAddFrom({title, due = '', source = '', url = '', key = '', link = null} = {}) {
    if (!todoGwOk()) return {ok: false, text: '그룹웨어 ToDo에 연결하지 못했습니다.'};
    if (!TD.list) await todoLoad({force: true});
    if (key && (TD.list || []).some(t => !t.done && t.meta && t.meta.k === key)) return {ok: true, dup: true, text: '이미 내 할 일에 있습니다.'};
    const meta = {src: source || undefined, u: url || undefined, k: key || undefined, ln: link ? [link] : undefined};
    return todoCreate({title: String(title || '').slice(0, 100), due, meta});
  }
  // 그룹웨어 처리 건수와 따로 보여 줄 개인 ToDo(오늘까지).
  function todoNavDue() { try { return TD.list ? R.tdWrapUp(TD.list).filter(t => !t.readonly) : []; } catch { return []; } }


  async function todoBriefLines(kind) {
    if (!todoGwOk()) return null;
    if (!TD.list || Date.now() - TD.lastLoad > 5 * 60000) await todoLoad({force: true, sweep: false});
    if (!TD.list) return {lines: ['• 내 할 일은 그룹웨어 ToDo를 조회하지 못해 확인할 수 없습니다'], card: null};
    const s = R.tdSummary(TD.list), lines = [];
    if (kind === 'evening') {
      const w = R.tdWrapUp(TD.list);
      lines.push(w.length ? `• 오늘까지인데 미완료 내 할 일 ${w.length}건` : '• 오늘까지 남은 내 할 일이 없습니다');
      return {lines, card: w.length ? {type: 'nav', label: '퇴근 전 마무리 열기', view: 'mytodo', v: 'wrap'} : null};
    }
    if (kind === 'week') { lines.push(`• 7일 안에 기한인 내 할 일 ${s.today + s.tomorrow + s.week}건${s.late ? `, 기한 경과 ${s.late}건` : ''}`); return {lines, card: null}; }
    lines.push(s.total ? `• 내 할 일 ${s.total}건: 오늘 마감 ${s.today}건, 기한 경과 ${s.late}건, 중요 ${s.important}건` : '• 내 할 일이 없습니다');
    const top = R.tdSort(TD.list.filter(t => !t.done && ((t.due && t.due <= today()) || t.important))).slice(0, 4);
    return {lines, card: top.length ? {type: 'nav', label: `내 할 일 보기 (오늘까지 ${s.today + s.late}건 · 중요 ${s.important}건)`, view: 'mytodo'} : null};
  }

  // 주간 실적 초안에 넣을 '처리한 할 일' 줄(마지막으로 읽은 목록 기준)
  function todoWeeklyFor(from, to) { try { return TD.list ? R.tdWeeklyLines(TD.list, from, to) : []; } catch { return []; } }

  // 편집 중 전체 화면을 다시 그리는 조작은 입력값을 지울 수 있으므로 먼저 저장하거나 닫게 한다.
  function todoCanChangeView() {
    if (!TD.dirty && !TD.subAdding && !Object.values(TD.subBusy || {}).some(Boolean)) return true;
    toast('편집 또는 저장 중인 할 일을 마친 뒤 보기를 바꿔 주세요.');
    return false;
  }
