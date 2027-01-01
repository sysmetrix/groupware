// GW 비서 · 모집 선정 안내 (v1.288, v1.29x). 게시글 → 신청 명단 → 선정·대기 → 안내 메일 창 채우기 → 마감 할 일·이수 확인. 보내기·임시저장은 직접 누른다.
// 명단은 이 브라우저의 사용자별 저장소(recruit)에만 두고 AI로 보내지 않는다. 계산은 recruit-model.mjs.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const RC = {owner: '', form: null, kind: 'sel', status: '', run: 0, load: 0, write: 0, skip: {}, todoMsg: '', todoBusy: false, mailBusy: false, mailMsg: '', gen: 0}; // gen: 계정·모집이 바뀔 때 늘려 늦게 끝난 작업을 버린다
  const RC_FIELDS = [['title', '행사명', '예: 2027년 직원 AI 교육'], ['cap', '정원', '비우면 전원 선정'], ['when', '일시', '예: 1. 27.(수) ~ 28.(목) 종일'], ['where', '장소', ''], ['ask', '문의', '예: 전략기획부 (내선 000)']];
  const RC_AREAS = [['prep', '사전 준비 (한 줄에 하나)'], ['care', '유의사항 (한 줄에 하나)']];
  const RC_DATES = [['preStart', '사전 학습 시작'], ['preDue', '선수과목 마감'], ['start', '교육 시작일'], ['end', '교육 종료일']];
  const rcBlank = () => ({title: '', cap: '', when: '', where: '', ask: '', prep: '', care: '', preStart: '', preDue: '', start: '', end: '', list: [], picks: {}, matches: {}, use: {}, merged: [], notes: [], subject: {}, body: {}, done: {}, reply: {}});
  const rcMine = () => RC.owner === currentKey && currentKey === getUserKey();
  const rcSave = () => { if (rcMine() && RC.form && !store.set('recruit', RC.form)) toast('모집 명단을 저장하지 못했습니다. 창을 닫기 전에 메일을 만드세요.'); };
  const rcRows = () => R.rcSelect(RC.form.list, RC.form.cap, RC.form.picks);
  const rcAddr = p => (RC.form.use[p.key] && RC.form.matches[p.key]?.email) || p.email;
  const rcPeople = kind => rcRows().rows.filter(p => (kind === 'wait' ? !p.sel : p.sel && (kind !== 'remind' || !RC.form.done[p.key])));
  const rcTo = () => [...new Set(rcPeople(RC.kind).map(rcAddr).filter(a => R.rcMailOk(a)))];
  const rcMe = () => { const me = (S.raw && S.raw.principal) || {}; return [me.deptName, me.name].filter(Boolean).join(' '); };
  function rcLetterNow() {
    const F = RC.form, made = R.rcLetter(F, RC.kind, rcMe());
    return {subject: F.subject[RC.kind] ?? made.subject, body: F.body[RC.kind] ?? made.body};
  }
  function rcOpen() {
    if (currentKey !== getUserKey()) { toast('계정이 변경되었습니다. 새로고침 후 다시 여세요.'); return; }
    if (RC.owner !== currentKey) { Object.assign(RC, {owner: currentKey, kind: 'sel', todoBusy: false, mailBusy: false}); RC.gen++; }
    // 열 때마다 저장본을 읽는다(설정의 전체 삭제, 다른 탭에서 바꾼 내용). 진행 중이던 대조·파일 읽기는 버린다.
    Object.assign(RC, {form: {...rcBlank(), ...store.get('recruit', {})}, status: '', skip: {}, todoMsg: '', mailMsg: ''}); RC.run++; RC.load++;
    closeOverlay();
    S.paletteOpen = true;
    const F = RC.form;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg rc-dlg" data-stop="1" role="dialog" aria-label="모집 선정 안내"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2>모집 선정 안내</h2>
      <div class="muted u-fs-13px">신청 명단은 이 브라우저에만 저장하고 AI로 보내지 않습니다. 메일은 직접 보내야 나갑니다.</div>
      <h3>1. 모집 정보</h3><textarea class="rc-notice" data-rc="notice" rows="2" aria-label="모집 게시글 본문 붙여넣기" placeholder="모집 게시글 본문을 붙여 넣으면 아래 칸을 채웁니다. 게시글을 처리 창에 열었으면 [모집 선정 안내에 채우기]를 누르세요."></textarea><div class="rc-grid">${RC_FIELDS.map(([k, label, hint]) => `<label><span>${esc(label)}</span><input class="inp" data-rc="${esc(k)}" value="${esc(F[k])}" placeholder="${esc(hint)}" ${k === 'cap' ? 'inputmode="numeric"' : ''} autocomplete="off"></label>`).join('')}
      ${RC_DATES.map(([k, label]) => `<label><span>${esc(label)}</span><input type="date" class="inp" data-rc="${esc(k)}" value="${esc(F[k])}"></label>`).join('')}
      ${RC_AREAS.map(([k, label]) => `<label class="wide"><span>${esc(label)}</span><textarea data-rc="${esc(k)}" rows="3">${esc(F[k])}</textarea></label>`).join('')}</div>
      <h3>2. 신청 명단</h3><div class="rc-load"><label class="btn sm">${ic('doc')}CSV 파일 넣기<input type="file" data-rc="file" accept=".csv,.tsv,.txt" hidden></label><span class="muted u-fs-13px">또는 제목 줄까지 복사해 아래에 붙여 넣으세요.</span></div>
      <textarea class="rc-paste" data-rc="paste" rows="2" aria-label="신청 명단 붙여넣기" placeholder="부서  이름  이메일  신청 시각"></textarea>
      <div id="rcList"></div><div id="rcMail"></div><div id="rcTodo"></div></div></div>`;
    const dlg = $('#overlay .rc-dlg');
    dlg.addEventListener('input', rcInput);
    dlg.addEventListener('change', rcChange);
    dlg.addEventListener('paste', rcPaste);
    rcDraw(); rcDrawTodo();
    if (F.list.some(p => !F.matches[p.key])) rcCheck(); // 지난번에 대조하지 못한 사람만 다시 조회한다
  }
  function rcDraw() {
    const list = $('#rcList');
    if (!list || !rcMine()) return;
    const doneCell = (p, i) => {
      if (!p.sel) return '';
      const got = F.reply[p.key], on = !!F.done[p.key];
      const note = got ? `<div><small class="muted">회신 ${esc(got.date)} · ${got.attach ? '첨부 있음' : got.attach === false ? '첨부 없음' : '첨부 확인 필요'}</small>${findMail(got.box, got.uid) ? ` <button type="button" class="btn sm ghost" data-act="rcMail" data-i="${i}">보기</button>` : ''}</div>` : '';
      return `<button type="button" class="btn sm${on ? ' primary' : ''}" data-act="rcDone" data-i="${i}" aria-pressed="${on}" title="누르면 이수 확인 표시를 바꿉니다">${on ? '이수' : '미확인'}</button>${note}`;
    };
    const F = RC.form, s = rcRows(), differs = F.list.filter(p => F.matches[p.key]?.state === 'differs' && !F.use[p.key]).length;
    const mailCell = (p, i) => {
      const m = F.matches[p.key], used = F.use[p.key] && m?.email;
      const use = label => `<button type="button" class="btn sm ghost" data-act="rcUse" data-i="${i}">${esc(label)}</button>`;
      const note = used ? `<small class="muted">그룹웨어 주소로 바꿨습니다.</small> ${use('신청서 주소로')}`
        : m?.state === 'differs' ? `<small class="rc-warn">그룹웨어 주소: ${esc(m.email)}</small> ${use('이 주소로')}`
        : m?.state === 'dept' ? `<small class="rc-warn">부서 표기가 다릅니다. 그룹웨어 주소: ${esc(m.email)}</small> ${use('이 주소로')}`
        : m?.state === 'many' ? '<small class="rc-warn">동명이인이 있어 직접 확인하세요.</small>'
        : m?.state === 'none' ? '<small class="rc-warn">직원 검색에 없습니다.</small>' : '';
      return `${esc(rcAddr(p) || '주소 없음')}${R.rcMailOk(rcAddr(p)) ? '' : ' <small class="rc-warn">주소 확인 필요</small>'}${note ? `<div>${note}</div>` : ''}`;
    };
    list.innerHTML = !F.list.length ? (RC.status ? `<div class="box warn" role="status">${esc(RC.status)}</div>` : '') : `<div class="rc-sum" role="status"><b>신청 ${F.list.length}명 · 선정 ${s.selected}명 · 대기 ${s.waiting}명</b>${s.over ? `<span class="rc-warn">정원보다 ${s.over}명 많습니다.</span>` : ''}${F.merged.length ? `<span class="muted">중복 신청 ${F.merged.length}건을 합쳤습니다.</span>` : ''}<span class="muted" id="rcStatus">${esc(RC.status)}</span></div>
      ${F.notes.map(n => `<div class="muted u-fs-13px">${esc(n)}</div>`).join('')}
      ${differs ? `<div class="box warn">신청서에 적은 주소가 그룹웨어 주소와 다른 사람이 ${differs}명 있습니다. <button type="button" class="btn sm" data-act="rcUseAll">모두 그룹웨어 주소로</button></div>` : ''}
      <div class="rc-load"><b>이수 ${s.rows.filter(p => p.sel && F.done[p.key]).length}/${s.selected}명</b><button type="button" class="btn sm" data-act="rcFind" ${RC.mailBusy ? 'disabled' : ''}>${ic('mail')}메일에서 회신 찾기</button>${s.rows.some(p => p.sel && !F.done[p.key] && F.reply[p.key]?.attach) ? `<button type="button" class="btn sm" data-act="rcDoneAll">첨부 회신 ${s.rows.filter(p => p.sel && !F.done[p.key] && F.reply[p.key]?.attach).length}명 이수 처리</button>` : ''}<span class="muted u-fs-13px" role="status">${esc(RC.mailMsg)}</span></div>
      <div class="rc-table"><table class="people-table"><thead><tr><th>순번</th><th>부서</th><th>이름</th><th>받을 메일</th><th>상태</th><th>이수</th></tr></thead><tbody>${s.rows.map((p, i) => `<tr><td>${p.no}</td><td>${esc(p.dept)}</td><th scope="row">${esc(p.name)}</th><td>${mailCell(p, i)}</td><td><button type="button" class="btn sm${p.sel ? ' primary' : ''}" data-act="rcPick" data-i="${i}" aria-pressed="${p.sel}" title="누르면 선정과 대기를 바꿉니다">${p.sel ? '선정' : '대기'}</button></td><td>${doneCell(p, i)}</td></tr>`).join('')}</tbody></table></div>
      <div class="rc-load"><button type="button" class="btn sm ghost" data-act="rcClear">명단과 입력 지우기</button></div>`;
    rcDrawMail();
  }
  function rcDrawMail() {
    const box = $('#rcMail');
    if (!box || !rcMine()) return;
    if (!RC.form.list.length) { box.innerHTML = ''; return; }
    const s = rcRows(), made = rcLetterNow(), n = rcTo().length, noAddr = rcPeople(RC.kind).filter(p => !R.rcMailOk(rcAddr(p))).length, edited = RC.form.body[RC.kind] != null || RC.form.subject[RC.kind] != null;
    box.innerHTML = `<h3>3. 안내 메일</h3>${segBar('안내 대상', 'rcKind', [['sel', `선정 ${s.selected}명`], ['wait', `대기 ${s.waiting}명`], ['remind', `미이수 ${rcPeople('remind').length}명`]], RC.kind)}
      <input class="inp rc-subject" data-rc="subject" aria-label="메일 제목" value="${esc(made.subject)}">
      <textarea class="rc-body" data-rc="body" rows="14" aria-label="메일 본문">${esc(made.body)}</textarea>
      ${noAddr ? `<div class="box warn">메일 주소를 확인하지 못한 ${noAddr}명은 받는 사람에서 빠집니다.</div>` : ''}
      <div class="rc-load"><button type="button" class="btn primary" data-act="rcCompose" ${n ? '' : 'disabled'}>${ic('mail')}메일 창에 채워 열기 (${n}명)</button><button type="button" class="btn sm" data-act="rcCopy" data-v="to" ${n ? '' : 'disabled'}>받는 사람 복사</button><button type="button" class="btn sm" data-act="rcCopy" data-v="body">본문 복사</button>${edited ? '<button type="button" class="btn sm ghost" data-act="rcReset">처음 문안으로</button>' : ''}</div>`;
  }
  function rcInput(e) {
    const el = e.target, k = el.dataset && el.dataset.rc;
    if (!k || k === 'file' || !rcMine()) return;
    if (k === 'paste' || k === 'notice') return; // 붙여넣기는 rcPaste, 손으로 적은 것은 칸을 벗어날 때 읽는다
    delete $('#overlay').firstElementChild.dataset.touched; // 적는 즉시 저장하므로 닫을 때 '사라집니다'라고 묻지 않는다
    if (k === 'subject' || k === 'body') { RC.form[k][RC.kind] = el.value; rcSave(); return; }
    RC.form[k] = el.value; rcSave();
    if (k === 'cap') rcDraw(); else rcDrawMail();
    if (k === 'title' || RC_DATES.some(d => d[0] === k)) { RC.todoMsg = ''; rcDrawTodo(); }
  }
  function rcPaste(e) {
    const k = e.target.dataset?.rc;
    if (k !== 'paste' && k !== 'notice') return;
    const text = e.clipboardData?.getData('text') || '';
    if (text.trim().includes('\n')) { e.preventDefault(); if (k === 'paste') rcLoad(text); else rcFill(text); }
  }
  async function rcChange(e) {
    const el = e.target;
    if (el.dataset?.rc === 'paste') { if (el.value.trim()) rcLoad(el.value); return; }
    if (el.dataset?.rc === 'notice') { if (el.value.trim()) rcFill(el.value); return; }
    if (el.dataset?.rc === 'todo') { RC.skip[el.value] = !el.checked; rcDrawTodo(); return; }
    if (el.dataset?.rc !== 'file' || !el.files?.[0]) return;
    const file = el.files[0], owner = currentKey, F = RC.form, seq = ++RC.load;
    el.value = '';
    if (file.size > 1024 * 1024) { RC.status = '1MB가 넘는 파일은 읽지 않습니다. 신청 명단 CSV인지 확인하세요.'; toast(RC.status); return; }
    const bytes = await file.arrayBuffer();
    if (seq !== RC.load || owner !== currentKey || RC.form !== F) return; // 그 사이 다른 명단을 넣었거나 계정·창이 바뀌었다
    let text = '';
    try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes); } catch { text = new TextDecoder('euc-kr').decode(bytes); } // 엑셀에서 저장한 CSV는 EUC-KR일 수 있다
    rcLoad(text);
  }
  function rcLoad(text) {
    if (!rcMine()) return;
    const r = R.rcApplicants(text);
    if (r.error) { toast(r.error); RC.status = r.error; rcDraw(); return; }
    RC.load++;
    const keys = new Set(r.list.map(p => p.key)), F = RC.form;
    // 같은 모집을 다시 내려받으면 이전 신청자가 모두 들어 있다. 아니면 새 모집으로 보고 손으로 바꾼 선정·문안을 지운다.
    if (F.list.length && !F.list.every(p => keys.has(p.key))) {
      if ([F.picks, F.subject, F.body].some(o => Object.keys(o).length)) toast('새 명단으로 보고, 손으로 바꾼 선정과 문안은 지웠습니다.');
      Object.assign(F, {picks: {}, subject: {}, body: {}, done: {}, reply: {}}); RC.gen++;
    }
    Object.assign(F, {list: r.list, merged: r.merged, notes: r.notes, matches: {}, use: {}});
    const paste = $('#overlay .rc-paste'); if (paste) paste.value = '';
    RC.status = ''; rcSave(); rcDraw(); rcCheck();
  }
  // 신청서에 적은 주소를 직원 검색의 그룹웨어 주소와 대조한다(한 사람씩, 읽기만).
  async function rcCheck() {
    const owner = currentKey, F = RC.form, run = ++RC.run, todo = F.list.filter(p => !F.matches[p.key]);
    const live = () => run === RC.run && owner === currentKey && RC.form === F && rcMine();
    let failed = 0;
    for (let i = 0; i < todo.length; i++) {
      RC.status = `직원 메일 대조 중 ${i + 1}/${todo.length}`;
      const line = $('#rcStatus'); if (line) line.textContent = RC.status;
      try {
        const g = (await GW.search(todo[i].name, {types: ['person'], pageSize: R.RC_HITS})).groups?.person;
        if (!live()) return;
        if (!g || g.error || !Array.isArray(g.items)) throw new Error('직원 검색 결과 없음');
        F.matches[todo[i].key] = R.rcMatch(todo[i], g.items);
      } catch { if (!live()) return; failed++; }
    }
    RC.status = failed ? `${failed}명은 직원 검색을 하지 못해 대조하지 않았습니다.` : '직원 메일 대조를 마쳤습니다.';
    if (todo.length && !store.get('recruit', null)) return; // 대조하는 동안 전체 삭제했으면 되살리지 않는다
    rcSave(); rcDraw();
  }
  async function rcCompose() {
    if (!rcMine()) return;
    const to = rcTo(), mail = rcLetterNow(), owner = currentKey, seq = ++RC.write;
    const stale = url => seq !== RC.write || owner !== currentKey || S.pane.url !== url; // 다시 눌렀거나 화면·계정이 바뀌면 넣지 않는다
    if (!to.length) { toast('받는 사람이 없습니다.'); return; }
    const url = location.origin + '/#/popup?popType=Y&callComp=UDAP001&mailKind=link&to=' + encodeURIComponent(to.join(',')) + '&subject=' + encodeURIComponent(mail.subject);
    closeOverlay();
    if (!openUrl(url, {title: '안내 메일 쓰기'})) return;
    const body = await waitMailEditorSettled(url);
    if (stale(url)) return;
    if (!body) { copyText(mail.body); toast('본문을 넣지 못해 복사해 두었습니다. 메일 본문에 붙여 넣으세요.'); return; }
    const html = mail.body.split('\n').map(l => (l ? `<p>${esc(l).replace(/^ /, '&nbsp;')}</p>` : '<p><br></p>')).join('');
    const put = fresh => {
      const now = mailEditorBody($('#frame iframe')?.contentDocument);
      if (!now) return false;
      if (fresh) now.querySelector('[data-bwyfgw-tpl]')?.remove();
      if (!now.querySelector('[data-bwyfgw-tpl]')) { now.insertAdjacentHTML('afterbegin', `<div data-bwyfgw-tpl="1">${html}<p><br></p></div>`); now.dispatchEvent(new Event('input', {bubbles: true})); }
      return true;
    };
    let ok = put(true);
    if (ok) { await new Promise(r => setTimeout(r, 900)); if (stale(url)) return; ok = put(false); } // 그룹웨어가 본문을 뒤늦게 다시 채우면 한 번 더 넣는다
    if (!ok) { copyText(mail.body); toast('본문을 넣지 못해 복사해 두었습니다. 메일 본문에 붙여 넣으세요.'); return; }
    const frame = $('#frame iframe'); if (frame) markPaneDirty(frame);
    clearDirtyWhenGone(doc => !!mailEditorBody(doc));
    toast(`받는 사람 ${to.length}명과 본문을 넣었습니다. 확인한 뒤 직접 보내세요. 주소를 서로 가리려면 '개인별로 보내기'를 켜세요.`);
  }
  // 게시글 글에서 모집 정보를 채운다. 찾은 칸만 바꾸고 명단은 그대로 둔다.
  function rcFill(text) {
    if (!rcMine()) return;
    const info = R.rcNotice(text), keys = Object.keys(info);
    if (!keys.length || (keys.length === 1 && keys[0] === 'title')) { toast('모집 정보를 찾지 못했습니다. 일시·장소·대상이 있는 본문을 붙여 넣으세요.'); return; }
    const other = !!RC.form.title && !!info.title && info.title !== RC.form.title;
    // 다른 모집의 게시글이면 이전 정원·장소·마감이 섞이지 않게 모집 정보를 비우고 채운다.
    if (other) { const blank = rcBlank(); for (const [k] of [...RC_FIELDS, ...RC_AREAS, ...RC_DATES]) RC.form[k] = blank[k]; Object.assign(RC.form, {subject: {}, body: {}}); RC.gen++; }
    const {apply, held} = R.rcMerge(RC.form, info, !other && RC.form.list.length > 0);
    Object.assign(RC.form, apply);
    for (const [k] of [...RC_FIELDS, ...RC_AREAS, ...RC_DATES]) { const el = $(`#overlay [data-rc="${k}"]`); if (el) el.value = RC.form[k]; }
    const paste = $('#overlay .rc-notice'); if (paste) paste.value = '';
    rcSave(); rcDraw(); rcDrawTodo();
    const names = held.map(k => [...RC_FIELDS, ...RC_AREAS, ...RC_DATES].find(f => f[0] === k)?.[1].replace(/ \(.*\)$/, '') || k).join(', ');
    toast(`게시글에서 ${Object.keys(apply).length}개 칸을 채웠습니다. 값을 확인하세요.${held.length ? ` 이미 적은 ${names}은(는) 그대로 두었습니다.` : ''}${other && RC.form.list.length ? ' 이전 모집의 명단이 남아 있으니 새 명단을 넣으세요.' : ''}`);
  }
  // 처리 창에 열어 둔 게시글의 글(안쪽 틀 포함)
  function rcFrameText(doc, depth = 0) {
    if (!doc || !doc.body || depth > 3) return '';
    let text = doc.body.innerText || '';
    for (const f of doc.querySelectorAll('iframe')) { try { text += '\n' + rcFrameText(f.contentDocument, depth + 1); } catch {} }
    return text;
  }
  function rcFromPost() {
    const text = rcFrameText($('#frame iframe')?.contentDocument);
    if (!text.trim()) { toast('게시글이 아직 열리는 중입니다. 잠시 뒤 다시 누르세요.'); return; }
    rcOpen();
    rcFill(text);
  }
  function rcDrawTodo() {
    const box = $('#rcTodo');
    if (!box || !rcMine()) return;
    const items = R.rcTodos(RC.form, today()), n = items.filter(x => !RC.skip[x.id]).length;
    box.innerHTML = `<h3>4. 마감 할 일</h3>${items.length ? `<div class="rc-todos">${items.map(x => `<label><input type="checkbox" data-rc="todo" value="${esc(x.id)}" ${RC.skip[x.id] ? '' : 'checked'}><span>${esc(R.rcDay(x.due))}</span><span>${esc(x.title)}</span></label>`).join('')}</div>
      <div class="rc-load"><button type="button" class="btn sm" data-act="rcTodoAdd" ${n && !RC.todoBusy ? '' : 'disabled'}>${ic('board')}내 할 일에 ${n}건 추가</button><span class="muted u-fs-13px" role="status">${esc(RC.todoMsg)}</span></div>` : '<div class="muted u-fs-13px">행사명과 날짜를 적으면 마감 할 일을 만듭니다. 지난 날짜는 빼고 보여 줍니다.</div>'}`;
  }
  async function rcTodoAdd() {
    if (!rcMine() || RC.todoBusy || typeof todoAddFrom !== 'function') return;
    const owner = currentKey, gen = RC.gen, items = R.rcTodos(RC.form, today()).filter(x => !RC.skip[x.id]);
    const count = {made: 0, dup: 0, fail: ''}, stale = () => owner !== currentKey || gen !== RC.gen || !rcMine() || !store.get('recruit', null);
    RC.todoBusy = true; RC.todoMsg = '추가하는 중…'; rcDrawTodo();
    // 저장해 둔 옛 목록으로 판단하지 않게 다시 조회한다. 완료한 것도 이미 만든 것으로 본다.
    const fresh = await todoLoad({force: true, sweep: false});
    if (stale()) { RC.todoBusy = false; return; }
    if (!fresh || TD.err || !TD.complete) { RC.todoBusy = false; RC.todoMsg = '할 일 목록을 확인하지 못해 추가하지 않았습니다.'; rcDrawTodo(); return; }
    for (const x of items) {
      let r;
      try { r = (TD.list || []).some(t => t.meta?.k === x.key) ? {ok: true, dup: true} : await todoAddFrom({title: x.title, due: x.due, key: x.key}); } catch (e) { r = {ok: false, text: e.message}; }
      if (stale()) { RC.todoBusy = false; return; }
      if (r.ok) count[r.dup ? 'dup' : 'made']++; else { count.fail = r.text || '저장하지 못했습니다'; break; } // 저장 여부가 불확실하면 이어 넣지 않는다
    }
    RC.todoBusy = false;
    RC.todoMsg = `${count.made}건 추가${count.dup ? `, ${count.dup}건은 이미 있음` : ''}${count.fail ? `. 나머지는 멈췄습니다: ${count.fail}` : ''}`;
    rcDrawTodo();
  }
  // 받은메일(보낸 주소를 앎)과 메일 검색(오래된 것·다른 메일함)에서 선정자의 회신을 찾는다. 메일을 열지 않아 읽음 상태는 그대로다.
  async function rcFind() {
    if (!rcMine() || RC.mailBusy) return;
    const owner = currentKey, gen = RC.gen, title = String(RC.form.title || '').trim();
    if (title.length < 2) { toast('행사명을 먼저 적으세요. 회신 제목에서 행사명을 찾습니다.'); return; }
    RC.mailBusy = true; RC.mailMsg = '메일을 확인하는 중…'; rcDraw();
    const inbox = [...(S.a?.mail?.inbox?.records || []), ...(S.a?.mail?.otherUnseen || [])];
    let found = [], searched = true;
    try {
      const g = (await GW.search(title, {types: ['mail'], pageSize: 100})).groups?.mail;
      if (!g || g.error || !Array.isArray(g.items)) throw new Error('메일 검색 실패');
      found = g.items;
    } catch { searched = false; }
    RC.mailBusy = false;
    if (owner !== currentKey || gen !== RC.gen || !rcMine()) return;
    const F = RC.form, seen = new Set(inbox.map(m => String(m.uid))), all = rcRows().rows;
    const rows = all.map(p => ({key: p.key, name: p.name, addrs: p.sel ? [p.email, rcAddr(p), F.matches[p.key]?.email] : []}));
    const sent = ['sel', 'remind'].map(k => F.subject[k] ?? R.rcLetter(F, k, rcMe()).subject);
    const replies = R.rcReplies(rows, [...inbox, ...found.filter(m => !seen.has(String(m.uid)))], title, sent);
    for (const p of all) if (!p.sel) delete replies[p.key];
    F.reply = searched ? replies : {...F.reply, ...replies};
    RC.mailMsg = `회신 ${Object.keys(replies).length}명 확인${searched ? '' : ' (메일 검색은 실패해 최근 받은메일만 봤습니다)'}. 첨부를 확인한 뒤 이수를 표시하세요.`;
    rcSave(); rcDraw();
  }
  HOME_ACTS.rcFromPost = () => { rcFromPost(); };
  HOME_ACTS.rcFind = () => { rcFind(); };
  HOME_ACTS.rcTodoAdd = () => { rcTodoAdd(); };
  HOME_ACTS.rcDone = el => { if (!rcMine()) return; const p = RC.form.list[Number(el.dataset.i)]; if (!p) return; RC.form.done[p.key] = !RC.form.done[p.key]; rcSave(); rcDraw(); };
  HOME_ACTS.rcDoneAll = () => { if (!rcMine()) return; for (const p of rcRows().rows) if (p.sel && RC.form.reply[p.key]?.attach) RC.form.done[p.key] = true; rcSave(); rcDraw(); };
  HOME_ACTS.rcMail = el => {
    if (!rcMine()) return;
    const p = RC.form.list[Number(el.dataset.i)], got = p && RC.form.reply[p.key], m = got && findMail(got.box, got.uid);
    if (!m) { toast('결재·메일의 메일에서 회신을 열어 주세요.'); return; }
    closeOverlay(); openItem({type: 'mail', ref: {box: m.box, uid: m.uid}, title: m.subject, url: S.a?.mail?.url});
  };
  HOME_ACTS.rcOpen = () => { rcOpen(); };
  HOME_ACTS.rcPick = el => { if (!rcMine()) return; const p = rcRows().rows[Number(el.dataset.i)]; if (!p) return; RC.form.picks[p.key] = p.sel ? 'out' : 'in'; rcSave(); rcDraw(); };
  HOME_ACTS.rcUse = el => { if (!rcMine()) return; const p = RC.form.list[Number(el.dataset.i)]; if (!p) return; RC.form.use[p.key] = !RC.form.use[p.key]; rcSave(); rcDraw(); };
  HOME_ACTS.rcUseAll = () => { if (!rcMine()) return; for (const p of RC.form.list) if (RC.form.matches[p.key]?.state === 'differs') RC.form.use[p.key] = true; rcSave(); rcDraw(); };
  HOME_ACTS.rcKind = (el, v) => { RC.kind = ['wait', 'remind'].includes(v) ? v : 'sel'; rcDrawMail(); };
  HOME_ACTS.rcReset = () => { if (!rcMine()) return; delete RC.form.subject[RC.kind]; delete RC.form.body[RC.kind]; rcSave(); rcDrawMail(); };
  HOME_ACTS.rcCopy = (el, v) => { if (!rcMine()) return; copyText(v === 'to' ? rcTo().join(', ') : rcLetterNow().body); toast(v === 'to' ? '받는 사람 주소를 복사했습니다.' : '본문을 복사했습니다.'); };
  HOME_ACTS.rcCompose = () => { rcCompose(); };
  HOME_ACTS.rcClear = el => {
    if (!rcMine()) return;
    if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = '한 번 더 누르면 지웁니다'; return; }
    RC.run++; RC.gen++; RC.form = rcBlank(); RC.status = ''; store.del('recruit'); rcOpen();
  };
