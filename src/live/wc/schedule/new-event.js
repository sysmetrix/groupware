// GW 비서 · 일정 등록 창 하나 (그룹웨어·구글 캘린더 공용, v1.218)
// 날짜는 날짜 고르기, 시각은 목록에서 고른다. 고르는 동안 그 시간에 이미 있는 일정을 알려 준다.
// 그룹웨어는 등록 창을 채워 열고 [등록]을 사용자가 누른다. 구글은 이 창의 [저장]을 누르면 확장이 보이지 않는 탭에서 저장하고 결과를 알린다(v1.281).
// 확장이 예전 판이거나 저장하지 못했으면 구글 작성 화면을 채워 여는 예전 방식을 쓴다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const EVF = {to: 'gw', cal: '', doubt: false, kept: null, edit: null}; // edit: 고치는 중인 일정 {ev, one, was}
  const gcalCanAdd = () => gvUsable() && document.documentElement.getAttribute('data-bwyfgw-gcal-add') === '1';
  const gcalCanEdit = () => gcalCanAdd() && document.documentElement.getAttribute('data-bwyfgw-gcal-edit') === '1';
  const GADD_STEP = {open: '구글 캘린더에 연결하고 있습니다…', check: '적은 내용이 맞는지 확인하고 있습니다…', save: '저장하고 있습니다…'};
  const GADD_ERR = {
    login: '이 브라우저가 구글에 로그인되어 있지 않습니다. 구글에 로그인한 뒤 다시 저장해 주세요.',
    'account-unknown': '로그인된 구글 계정을 확인하지 못해 저장하지 않았습니다. 다시 저장해 주세요.',
    calendar: '이 캘린더에 일정을 넣을 권한이 없어 저장하지 않았습니다. 다른 캘린더를 골라 주세요.',
    refused: '구글이 저장하지 않았습니다. 고른 캘린더에 일정을 넣을 권한이 있는지 확인하거나 다른 캘린더를 골라 주세요.',
    form: '구글 화면에 내용이 다르게 들어가 저장하지 않았습니다. 구글 화면에서 확인하고 저장해 주세요.',
    timeout: '구글이 늦게 답해 저장하지 않았습니다. 다시 저장해 주세요.',
    busy: '구글 일정을 읽거나 저장하는 중입니다. 잠시 뒤 다시 저장해 주세요.',
    'no-extension': '확장 프로그램이 응답하지 않아 저장하지 않았습니다. 구글 화면에서 저장하거나, 그룹웨어를 새로고침(F5)해 주세요.',
    missing: '저장이 끝났는지 답을 받지 못했고, 구글 달력에도 이 일정이 없습니다. 다시 저장해 주세요.',
    unsure: '저장됐는지 확인하지 못했습니다. 두 번 저장되지 않게 구글 캘린더에서 먼저 확인해 주세요.',
    failed: '저장하지 못했습니다. 다시 저장하거나 구글 화면에서 저장해 주세요.',
  };
  const gaddText = r => (r.error === 'account' ? `구글에 로그인된 계정(${r.account || '확인 못 함'})이 설정한 계정(${r.want || gcalCfg().email})과 달라 저장하지 않았습니다. 설정한 계정으로 로그인한 뒤 다시 저장해 주세요.` : GADD_ERR[r.error] || GADD_ERR.failed);
  const gaddFail = (title, r) => `“${title}” 일정${r.error === 'unsure' ? '이' : '을 저장하지 못했습니다.'} ${gaddText(r)}`; // 알림이 실패 모양으로 나오는 문구(R.toastKind)
  const GEDIT_ERR = {
    guests: '참석자가 있는 일정이라 안내 메일이 나갈 수 있습니다. 구글 화면에서 직접 해 주세요.',
    asked: '구글이 확인을 더 물어서 멈췄습니다. 바뀐 것은 없습니다. 구글 화면에서 직접 해 주세요.',
    zone: '다른 나라 시간대로 적힌 일정입니다. 시각이 어긋나지 않게 구글 화면에서 직접 해 주세요.',
    calendar: '이 캘린더의 일정을 바꿀 권한이 없습니다.', refused: '구글이 받아 주지 않았습니다. 이 캘린더의 일정을 바꿀 권한이 있는지 확인해 주세요.',
    gone: '구글에서 이미 지워진 일정입니다.', form: '그사이 구글에서 내용이 바뀌었습니다. 창을 닫고 다시 열어 최신 내용을 확인해 주세요.',
    missing: '구글 달력에는 바뀌지 않은 채로 있습니다. 다시 눌러 주세요.', unsure: '끝까지 됐는지 확인하지 못했습니다. 구글 캘린더에서 확인해 주세요.',
  };
  const geditText = (r, verb = '저장하지') => (r.error === 'account' ? gaddText(r).replace('저장하지', verb).replace('저장해', '해') : GEDIT_ERR[r.error] || gaddText(r).replace(/저장하지/g, verb).replace(/다시 저장|구글 화면에서 저장/g, m => (verb === '저장하지' ? m : m.replace('저장', '시도'))));
  // 있는 일정 읽기(read)·고치기(edit)·지우기(delete). 답은 gcalAdd와 같다.
  const gcalEdit = (op, eid, o = {}, onStep) => gcalAsk({bwyfgw: 'gcal-edit', op, eid, one: !!o.one, form: o.form, changed: o.changed}, onStep);
  // 구글에 일정 한 건 저장. ev = {title, dates, details, location}. 누르기 전의 실패는 이유를, 누른 뒤 답이 없으면 'unsure'를 돌려준다.
  const gcalAdd = (ev, cal, onStep) => gcalAsk({bwyfgw: 'gcal-add', title: ev.title, dates: ev.dates, details: ev.details || '', location: ev.location || '', cal}, onStep);
  function gcalAsk(msg, onStep = () => {}) {
    return new Promise(resolve => {
      const id = 'ga' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      let timer, over = false, tentative = null, step = '';
      const done = r => { if (over) return; over = true; clearTimeout(timer); window.removeEventListener('message', on); resolve(step === 'save' && ['disconnected', 'no-extension', 'failed'].includes(r.error) ? {ok: false, error: 'unsure'} : r); }; // 누른 뒤에 끊긴 것은 실패라고 말하지 않는다
      const on = e => {
        const m = e.data;
        if (e.source !== window || !m || m.bwyfgw !== 'gcal-reply' || m.id !== id) return;
        if (m.type === 'progress') { step = m.step; onStep(step); return; }
        if (m.type !== 'result') return;
        if (m.error === 'no-extension' && !tentative) { tentative = m; setTimeout(() => done(tentative), 600); return; } // 연결이 끊긴 옛 다리의 답은 잠시 미룬다
        done(m);
      };
      window.addEventListener('message', on);
      timer = setTimeout(() => done({ok: false, error: step ? 'unsure' : 'no-extension'}), 150000);
      window.postMessage({...msg, id, want: String(gcalCfg().email || '').trim()}, location.origin);
    });
  }
  const evTimes = cur => { const o = R.timeOptions({from: '06:00', to: '23:30'}); return cur && !o.includes(cur) ? [...o, cur].sort() : o; };
  const evAdd = (hm, min) => { const m = Math.min(23 * 60 + 30, +hm.slice(0, 2) * 60 + +hm.slice(3) + min); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const evGoogle = () => allowed('googleCalendar') && !!String(gcalCfg().email || '').trim();
  const evCals = () => gcalList(gcalCfg()).filter(c => !/@group\.v\.calendar\.google\.com$|@birthdays\.google\.com$/i.test(c.id)); // 공휴일·생일은 쓸 수 없는 캘린더
  // 오늘이면 다음 정시, 다른 날이면 10시부터 한 시간.
  function evDefault(iso) { const h = new Date().getHours() + 1, a = iso === today() && h > 9 && h < 22 ? String(h).padStart(2, '0') + ':00' : '10:00'; return [a, evAdd(a, 60)]; }
  function evOpen(seed = {}) {
    const iso = /^\d{8}$/.test(seed.date || '') ? ymd8(seed.date) : seed.date || today(), g = evGoogle(), ed = EVF.edit = seed.edit || null, cals = g ? evCals() : [], lc = x => String(x || '').toLowerCase();
    if (ed && seed.cal && !cals.some(c => lc(c.id) === lc(seed.cal))) cals.unshift({id: seed.cal, name: ed.ev.cal, color: ed.ev.color}); // 설정에 없는 캘린더의 일정도 제자리에 둔다
    EVF.to = seed.to === 'google' && g ? 'google' : 'gw'; EVF.doubt = false;
    EVF.cal = (cals.find(c => lc(c.id) === lc(seed.cal || gcalCfg().newCal)) || cals[0] || {}).id || '';
    const [da, db] = evDefault(iso), from = seed.from || da, to = seed.end && seed.end !== iso ? seed.till || '18:00' : seed.till || (seed.from ? evAdd(seed.from, 60) : db);
    const sel = (id, cur, label) => `<label class="vh" for="${id}">${label}</label><select class="inp" id="${id}">${evTimes(cur).map(o => `<option value="${o}"${o === cur ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
    if (!$('#overlay').contains(root.activeElement)) lastOverlayFocus = root.activeElement;
    S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg evf" data-stop="1" role="dialog" aria-modal="true" aria-labelledby="evfT"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2 id="evfT">${ed ? '일정 수정' : '새 일정'}</h2>
      ${ed && ed.one ? '<p class="evf-one">반복 일정입니다. 이 날짜의 한 건만 바뀝니다. 전체를 바꾸려면 구글 화면에서 고쳐 주세요.</p>' : ''}${g && !ed ? `<div class="seg" role="group" aria-label="등록할 곳">${[['gw', '그룹웨어'], ['google', '구글 캘린더']].map(([k, n]) => `<button type="button" data-act="evTo" data-v="${k}">${n}</button>`).join('')}</div>` : ''}
      <label class="evf-f"><span>제목</span><input class="inp" id="evTitle" value="${esc(seed.title || '')}" placeholder="예) 운영회의" autocomplete="off" maxlength="${ed ? 1000 : 100}"></label>
      <div class="evf-f"><span>일시</span><div class="evf-when"><span class="evf-g1">${dateField('evStart', iso, '시작일', {maxOf: 'evEnd'})}<span class="evf-time">${sel('evFrom', from, '시작 시각')}</span></span><span class="evf-g1"><span class="evf-sep" aria-hidden="true">~</span><span class="evf-end">${dateField('evEnd', seed.end || iso, '종료일', {minOf: 'evStart'})}</span><span class="evf-time">${sel('evTill', to, '종료 시각')}</span></span><label class="chk evf-g"><input type="checkbox" id="evAll"${seed.allDay ? ' checked' : ''}> 종일</label></div></div>
      <p id="evBusy" class="evf-busy" role="status"></p>
      ${g ? `<div class="evf-f evf-g"><span>캘린더</span><div class="evf-cals" role="group" aria-label="등록할 구글 캘린더">${cals.map(c => `<button type="button" class="gv-cal" style="--gc:${gcalColorOk(c.color) ? c.color : '#9aa0a6'}" data-act="evCal" data-v="${esc(c.id)}"><i aria-hidden="true"></i>${esc(c.name || c.id.replace(/@.*/, ''))}</button>`).join('')}</div></div>` : ''}
      <label class="evf-f"><span>장소 <small>(선택)</small></span><input class="inp" id="evPlace" value="${esc(seed.place || '')}" autocomplete="off" maxlength="${ed ? 300 : 120}"></label>
      <label class="evf-f"><span>메모 <small>(선택)</small></span><textarea class="inp" id="evMemo" rows="${ed ? 4 : 2}" maxlength="${ed ? 3000 : 600}"${ed && ed.lock ? ' readonly' : ''}>${esc(seed.memo || '')}</textarea></label>${ed && ed.lock ? `<p class="evf-one">${ed.lock}</p>` : ''}
      <p id="evErr" class="err evf-err" role="alert"></p>
      <div class="acts u-jc-flex-end"><p class="muted" id="evNote" role="status"></p><button type="button" class="btn" id="evTab" data-act="evTab" hidden>${ic('ext')}구글 화면에서 저장</button><button type="button" class="btn" id="evNo" data-act="closeOverlay">취소</button><button type="button" class="btn primary wait-btn" id="askOk" data-act="evSave"></button></div></div></div>`;
    const dlg = $('#overlay .evf');
    let len = evLen();
    dlg.addEventListener('change', e => {
      const id = e.target && e.target.id;
      if (id === 'evFrom' && len > 0 && $('#evStart').value === $('#evEnd').value) $('#evTill').value = evAdd($('#evFrom').value, len); // 시작을 옮기면 길이를 지킨다
      if (id === 'evFrom' || id === 'evTill') len = evLen();
      evTouched();
      evSync();
    });
    evSync();
    setTimeout(() => { const i = $('#evTitle'); if (i) i.focus(); }, 30);
  }
  const evTouched = () => { const m = $('#overlay')?.firstElementChild; if (m && m.dataset) m.dataset.touched = '1'; }; // 달력·단추로 고른 값도 적던 내용으로 본다
  const evLen = () => { const m = id => { const v = ($('#' + id) || {}).value || ''; return +v.slice(0, 2) * 60 + +v.slice(3); }; return m('evTill') - m('evFrom'); };
  const evRead = () => { const v = id => (($('#' + id) || {}).value || '').trim(), one = EVF.to === 'gw'; return {title: v('evTitle'), start: v('evStart'), end: one ? v('evStart') : v('evEnd'), from: v('evFrom'), to: v('evTill'), allDay: !one && !!($('#evAll') || {}).checked, place: v('evPlace'), memo: v('evMemo')}; };
  // 종일 일정은 휴가·출장처럼 자리를 비우는 것만 알린다. 그 시간에 이미 있는 일정(읽어 둔 그룹웨어·구글 일정과 내 근태 신청). 읽지 않은 달이면 아무 말도 하지 않는다.
  function evBusy(f) {
    if (!f.start) return [];
    const cals = gsyncCals(), out = [], a = f.start.replace(/-/g, ''), z = (f.end || f.start).replace(/-/g, ''), many = z > a, md = d => (many ? `${+d.slice(4, 6)}/${+d.slice(6)} ` : '');
    for (let d8 = a, n = 0; d8 <= z && n < 31; d8 = R.gviewShift(d8, 1), n++) {
      const from = d8 === a ? f.from : '00:00', to = d8 === z ? f.to : '24:00', hit = (x, y) => f.allDay || !x || (x < to && (y || x) >= from && !(y && y <= from)); // 가운데 날은 하루 전체
      for (const e of gvEvents(d8.slice(0, 6))) if (R.gviewOn(e, d8) && !e.ro && !(EVF.edit && e.eid === EVF.edit.ev.eid) && (e.allDay ? f.allDay || R.gviewAttend(e, cals.find(c => c.id === e.cid)) : hit(e.start < d8 ? '00:00' : e.from, e.end > d8 ? '24:00' : e.to))) out.push(`${md(d8)}${e.allDay ? '종일' : e.from} ${e.title}`);
      for (const e of calSchedData(d8.slice(0, 6)).events) if (calEventDays(e).includes(ymd8(d8)) && (e.allDay || hit(String(e.start).slice(0, 8) < d8 ? '00:00' : hm12(e.start), String(e.end || e.start).slice(0, 8) > d8 ? '24:00' : hm12(e.end)))) out.push(`${md(d8)}${e.allDay ? '종일' : hm12(e.start)} ${e.title}`);
      for (const x of myAppInfos(d8) || []) if (x && x.item && !/시간외|연장|휴일근무|조기/.test(x.item)) out.push(`${md(d8)}내 신청 ${x.item}${x.time ? ' ' + x.time : ''}`);
    }
    return [...new Set(out)];
  }
  const hm12 = v => (/^\d{12}/.test(v || '') ? `${v.slice(8, 10)}:${v.slice(10, 12)}` : '');
  function evSync() {
    const dlg = $('#overlay .evf');
    if (!dlg || dlg.classList.contains('saving')) return;
    const g = EVF.to === 'google', f = evRead(), many = f.end > f.start, busy = evBusy(f);
    dlg.classList.toggle('to-gw', !g); dlg.classList.toggle('all-day', f.allDay); dlg.classList.toggle('many', many);
    dlg.querySelectorAll('[data-act="evTo"]').forEach(b => { const on = b.dataset.v === EVF.to; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    dlg.querySelectorAll('[data-act="evCal"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === EVF.cal)));
    $('#evBusy').textContent = busy.length ? `그 시간에 이미 있는 일정: ${busy.slice(0, 3).join(', ')}${busy.length > 3 ? ` 외 ${busy.length - 3}건` : ''}` : '';
    $('#evNote').textContent = !g ? '그룹웨어 등록 창을 채워 엽니다. 참여자와 마지막 [등록]은 직접 하세요.' : gcalCanAdd() ? '' : '구글 작성 화면을 채워 엽니다. 마지막 [저장]은 직접 누르세요.';
    $('#askOk').textContent = !g ? '그룹웨어 등록 창 열기' : gcalCanAdd() ? EVF.doubt ? '그래도 다시 저장' : '저장' : '구글에서 저장하기';
    if (g && EVF.doubt) return; // 저장됐는지 모르는 동안에는 안내를 지우지 않는다
    $('#evTab').hidden = true;
    $('#evErr').textContent = '';
  }
  const evKeepCal = cal => { const c = gcalCfg(); if (c.newCal !== cal) { c.newCal = cal; saveLocal(); } }; // 다음에도 이 캘린더가 먼저 골라진다
  const evCloseText = on => (on ? '닫고 계속하기' : '취소');
  // 저장하는 동안: 적은 칸은 잠그고 진행을 보인다. 창을 닫아도 저장은 이어지고 결과는 알림으로 나온다.
  function evSaving(on, note = '', label = '저장 중') {
    const dlg = $('#overlay .evf'); if (!dlg) return;
    dlg.classList.toggle('saving', on);
    for (const el of dlg.children) if (!el.matches('.acts, .x')) el.inert = on;
    const ok = $('#askOk'); ok.style.minWidth = on ? ok.offsetWidth + 'px' : ''; ok.classList.toggle('keep', on); ok.disabled = on; $('#evNo').textContent = evCloseText(on && label === '저장 중');
    if (on) { delete dlg.parentElement.dataset.touched; dlg.querySelector('.ov-discard')?.remove(); $('#evTab').hidden = true; $('#evErr').textContent = ''; ok.innerHTML = `<span class="spin"></span>${label}`; $('#evNote').textContent = note; }
    else { evSync(); evTouched(); }
  }
  async function evStore(f, chk) {
    const ed = EVF.edit, changed = ed ? evChanged(f, ed.was) : null;
    if (ed && !changed.length) { closeOverlay(); toast('바뀐 내용이 없어 저장하지 않았습니다.'); return; }
    const cal = EVF.cal, name = (evCals().find(c => c.id === cal) || {}).name || '구글 캘린더', mine = $('#overlay').firstElementChild, here = () => mine.isConnected, owner = gvOwner(), old = gvTwinIds(f, cal);
    const say = t => { if (here()) $('#evNote').textContent = t; }, who = currentKey;
    EVF.doubt = false;
    evSaving(true, GADD_STEP.open);
    const d8 = v => v.replace(/-/g, ''), onStep = s => say(GADD_STEP[s] || '');
    let r = ed ? await gcalEdit('edit', ed.ev.eid, {one: ed.one, changed, form: {title: f.title, start: d8(f.start), end: d8(f.end), from: f.from, to: f.to, allDay: f.allDay, cal, place: f.place, memo: f.memo}}, onStep) : await gcalAdd({title: f.title, dates: chk.dates, details: f.memo, location: f.place}, cal, onStep);
    const same = () => gvOwner() === owner; // 저장하는 사이 사용자나 계정 설정이 바뀌면 달력은 건드리지 않는다
    if (r.error === 'unsure' && same()) { say('저장됐는지 구글 달력을 다시 읽어 확인하고 있습니다…'); const had = ed ? await gvCheckEdited(ed.ev, f, cal, old) : await gvCheckSaved(f, cal, old); r = !same() ? r : had ? {ok: true} : {ok: false, error: had === false ? 'missing' : 'unsure'}; } // 확인하는 사이 계정 설정이 바뀌었으면 다른 달력을 본 것이라 모르는 채로 둔다
    if (currentKey !== who) return; // 저장하는 사이 그룹웨어 사용자가 바뀌었으면 앞 사람의 일정을 보이지 않는다
    if (r.ok) {
      const show = here(); // 창을 닫고 다른 달을 보고 있으면 화면을 옮기지 않는다
      if (same()) { if (ed) gvAddEdited(ed.ev, f, cal, show); else { evKeepCal(cal); gvAddSaved(f, cal, show, old); } }
      const hid = gvOff().includes(cal);
      if (!show || hid) toast(`“${f.title}” 일정을 ${ed ? '고쳤습니다.' : `${name}에 저장했습니다.`}${hid ? ' 지금 숨겨 둔 캘린더라 달력에는 보이지 않습니다.' : ''}`);
      if (here()) { // 누른 단추에서 결과를 잠깐 보인 뒤 닫는다
        const ok = $('#askOk'); ok.classList.add('new'); ok.innerHTML = `${ic('check')}${ed ? '수정됨' : '저장됨'}`; $('#evNo').textContent = '닫기'; say(`${name}에 ${ed ? '고친 내용을 ' : ''}저장했습니다.`);
        if (lastOverlayFocus && !lastOverlayFocus.isConnected) lastOverlayFocus = $('#main [data-act="gcalNew"]') || $('#main'); // 달력을 다시 그려 창을 연 단추가 바뀌었으면 새 단추로 초점을 돌린다
        await wait(700); if (here()) closeOverlay();
      }
      return;
    }
    logError('gcal.add', r.error + (Array.isArray(r.bad) && r.bad.length ? ':' + r.bad.join(',').slice(0, 60) : ''));
    const why = ed ? geditText(r) : gaddText(r), seed = {edit: ed, to: 'google', cal, title: f.title, date: f.start, end: f.end, from: f.from, till: f.to, allDay: f.allDay, place: f.place, memo: f.memo};
    if (!here()) { // 창을 닫아 두었으면 적은 내용 그대로 다시 연다. 다른 창을 쓰고 있으면 덮지 않는다.
      if ($('#overlay').firstElementChild || !same()) {
        EVF.kept = same() ? {seed, r, why, owner} : null;
        toast(ed ? `“${f.title}” 일정${r.error === 'unsure' ? '이' : '을 고치지 못했습니다.'} ${why}` : gaddFail(f.title, r));
        if (EVF.kept) { root.querySelector('.toast')?.insertAdjacentHTML('beforeend', '<button data-act="evBack" data-keep="1">적은 내용 다시 열기</button>'); toastHold(); }
        return;
      }
      evOpen(seed);
    }
    evFailed(r, why);
  }
  function evFailed(r, why) {
    const ed = EVF.edit; EVF.doubt = r.error === 'unsure';
    evSaving(false);
    const tab = $('#evTab');
    $('#evErr').textContent = why; tab.hidden = ed ? r.error === 'gone' : ['calendar', 'refused'].includes(r.error); // 권한이 없으면 구글 화면에서도 저장되지 않는다
    tab.dataset.act = EVF.doubt ? 'gcalOpen' : 'evTab'; tab.innerHTML = `${ic('ext')}${EVF.doubt ? '구글 캘린더에서 확인' : ed ? '구글 화면에서 수정' : '구글 화면에서 저장'}`;
    (EVF.doubt ? tab : tab.hidden ? $('#overlay .evf-cals button') : $('#askOk'))?.focus();
  }
  // 고친 항목만 고른다. 바꾸지 않은 것은 구글에 보내지 않아, 메모의 서식 같은 것이 그대로 남는다.
  function evChanged(f, w) {
    const n = s => String(s || '').replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+/g, ' ').trim(), out = [];
    if (n(f.title) !== n(w.title)) out.push('title');
    if (f.start !== w.start || f.end !== w.end || f.allDay !== w.allDay || (!f.allDay && (f.from !== w.from || f.to !== w.to))) out.push('dates');
    if (String(EVF.cal).toLowerCase() !== String(w.cal).toLowerCase()) out.push('cal');
    if (n(f.place) !== n(w.place)) out.push('place');
    if (n(f.memo) !== n(w.memo)) out.push('memo');
    return out;
  }
  // [수정]: 창을 먼저 열고 구글에서 지금 내용(메모 포함)을 읽어 채운다. 읽는 동안에는 칸을 잠근다(2초쯤).
  async function evEdit(ev) {
    const one = gvOne(ev), base = {edit: {ev, one, was: null}, to: 'google', cal: ev.cid, title: ev.title, date: ev.start, end: ymd8(ev.end), from: ev.from, till: ev.to || ev.from, allDay: ev.allDay, place: ev.place}, owner = gvOwner();
    evOpen(base);
    evSaving(true, '구글에서 지금 내용을 읽고 있습니다…', '읽는 중');
    const mine = $('#overlay').firstElementChild, r = await gcalEdit('read', ev.eid, {one});
    if (!mine.isConnected || gvOwner() !== owner) return; // 읽는 사이 창을 닫았다
    const bad = (r.ok && ['guests', 'zone', 'calendar', 'account'].find(k => (r.bad || []).includes(k))) || '';
    if (!r.ok || bad) {
      const why = {error: bad === 'account' ? 'account-unknown' : bad || r.error, account: r.account, want: r.want};
      if (!r.ok) logError('gcal.read', r.error);
      evSaving(false);
      $('#evErr').textContent = geditText(why, '열지');
      for (const el of $('#overlay .evf').children) if (!el.matches('.acts, .x, #evErr')) el.inert = true;
      $('#evBusy').textContent = ''; $('#evMemo').placeholder = '여기서는 메모를 읽지 않았습니다.';
      $('#askOk').hidden = true; $('#evNo').textContent = '닫기'; delete mine.dataset.touched;
      const tab = $('#evTab'); tab.hidden = why.error === 'gone'; tab.dataset.act = 'gvEdit'; tab.dataset.v = ev.eid; tab.innerHTML = `${ic('ext')}구글 화면에서 열기`;
      (tab.hidden ? $('#evNo') : tab).focus();
      if (why.error === 'gone') gvAddEdited(ev, null, ev.cid);
      return;
    }
    const d = r.data, w = {title: d.title, start: ymd8(d.start), end: ymd8(d.end), from: d.from, to: d.to, allDay: d.allDay, cal: d.cal, place: d.place, memo: d.memo};
    const lock = d.rich ? '서식이나 링크가 있는 메모라 여기서는 보기만 됩니다. 메모는 구글 화면에서 고쳐 주세요.' : d.memo.length > 3000 ? '메모가 길어 여기서는 보기만 됩니다. 메모는 구글 화면에서 고쳐 주세요.' : '';
    evOpen({edit: {ev, one, was: w, lock}, to: 'google', cal: d.cal, title: w.title, date: w.start, end: w.end, from: w.from, till: w.to, allDay: w.allDay, place: w.place, memo: w.memo});
  }
  // 저장에 실패한 때 다른 창을 쓰고 있었으면, 알림의 단추로 적은 내용을 다시 연다.
  function evBack() {
    const k = EVF.kept; if (!k || ($('#overlay').firstElementChild && overlayDiscardAsk())) return;
    EVF.kept = null; root.querySelector('.toast')?.remove();
    if (k.owner !== gvOwner()) return;
    evOpen(k.seed); evFailed(k.r, k.why);
  }
  async function evSave(tab = false) {
    const f = evRead(), g = EVF.to === 'google', ed = EVF.edit;
    let chk = R.gviewNewCheck(f);
    if (ed && ed.was && !chk.ok && chk.field !== 'title' && !evChanged(f, ed.was).includes('dates')) chk = {ok: true, dates: ''}; // 원래 길이가 0인 일정도 제목·메모는 고칠 수 있다
    if ($('#overlay .evf.saving')) return;
    if (!chk.ok) { $('#evErr').textContent = chk.error; $({title: '#evTitle', from: '#evFrom', to: '#evTill'}[chk.field] || '[data-act="dpOpen"][data-id="evStart"]')?.focus(); return; }
    if (g && !tab && gcalCanAdd()) return evStore(f, chk);
    if (g && ed) { if (gvOpenTab('https://calendar.google.com/calendar/u/0/r/eventedit/' + ed.ev.eid)) { closeOverlay(); toast('구글 수정 화면을 열었습니다. 고치고 돌아오면 달력을 다시 읽습니다.'); } return; }
    if (g) {
      if (!gvOpenTab(R.gsyncUrl({title: f.title, dates: chk.dates, details: f.memo, location: f.place}, EVF.cal))) return; // 새 탭이 막히면 적은 내용을 그대로 둔다
      evKeepCal(EVF.cal);
      closeOverlay(); toast('구글 작성 화면을 열었습니다. 내용을 확인하고 [저장]을 누르면, 돌아왔을 때 달력에 나타납니다.');
      return;
    }
    closeOverlay();
    if (typeof fillScheduleForm !== 'function') { openUrl(GW.links.route(GW.routes.schedule), {title: '일정'}); return; }
    const memo = [f.place && `장소: ${f.place}`, f.memo].filter(Boolean).join('\n');
    const r = await fillScheduleForm({date: f.start, start: f.from, end: f.to, title: f.title.slice(0, 60), memo: memo.slice(0, 200)});
    if (r && r.text) toast(r.text);
    CAL_SCHED.m[f.start.slice(0, 7).replace('-', '')] = undefined; // 등록한 뒤 달력으로 돌아오면 새로 읽는다
  }
