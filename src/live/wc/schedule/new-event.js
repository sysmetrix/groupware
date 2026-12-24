// GW 비서 · 일정 등록 창 하나 (그룹웨어·구글 캘린더 공용, v1.218)
// 날짜는 날짜 고르기, 시각은 목록에서 고른다. 고르는 동안 그 시간에 이미 있는 일정을 알려 준다.
// 저장은 사용자가 한다: 그룹웨어는 등록 창을 채워 열고 [등록]을, 구글은 작성 화면을 채워 열고 [저장]을 직접 누른다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const EVF = {to: 'gw', cal: ''};
  const evTimes = cur => { const o = R.timeOptions({from: '06:00', to: '23:30'}); return cur && !o.includes(cur) ? [...o, cur].sort() : o; };
  const evAdd = (hm, min) => { const m = Math.min(23 * 60 + 30, +hm.slice(0, 2) * 60 + +hm.slice(3) + min); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const evGoogle = () => allowed('googleCalendar') && !!String(gcalCfg().email || '').trim();
  const evCals = () => gcalList(gcalCfg()).filter(c => !/@group\.v\.calendar\.google\.com$|@birthdays\.google\.com$/i.test(c.id)); // 공휴일·생일은 쓸 수 없는 캘린더
  // 오늘이면 다음 정시, 다른 날이면 10시부터 한 시간.
  function evDefault(iso) { const h = new Date().getHours() + 1, a = iso === today() && h > 9 && h < 22 ? String(h).padStart(2, '0') + ':00' : '10:00'; return [a, evAdd(a, 60)]; }
  function evOpen(seed = {}) {
    const iso = /^\d{8}$/.test(seed.date || '') ? ymd8(seed.date) : seed.date || today(), g = evGoogle(), cals = g ? evCals() : [];
    EVF.to = seed.to === 'google' && g ? 'google' : 'gw';
    EVF.cal = (cals.find(c => c.id === (seed.cal || gcalCfg().newCal)) || cals[0] || {}).id || '';
    const [da, db] = evDefault(iso), from = seed.from || da, to = seed.end && seed.end !== iso ? seed.till || '18:00' : seed.till || (seed.from ? evAdd(seed.from, 60) : db);
    const sel = (id, cur, label) => `<label class="vh" for="${id}">${label}</label><select class="inp" id="${id}">${evTimes(cur).map(o => `<option value="${o}"${o === cur ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
    lastOverlayFocus = root.activeElement;
    S.paletteOpen = true;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg evf" data-stop="1" role="dialog" aria-modal="true" aria-labelledby="evfT"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2 id="evfT">새 일정</h2>
      ${g ? `<div class="seg" role="group" aria-label="등록할 곳">${[['gw', '그룹웨어'], ['google', '구글 캘린더']].map(([k, n]) => `<button type="button" data-act="evTo" data-v="${k}">${n}</button>`).join('')}</div>` : ''}
      <label class="evf-f"><span>제목</span><input class="inp" id="evTitle" value="${esc(seed.title || '')}" placeholder="예) 운영회의" autocomplete="off" maxlength="100"></label>
      <div class="evf-f"><span>일시</span><div class="evf-when"><span class="evf-g1">${dateField('evStart', iso, '시작일', {maxOf: 'evEnd'})}<span class="evf-time">${sel('evFrom', from, '시작 시각')}</span></span><span class="evf-g1"><span class="evf-sep" aria-hidden="true">~</span><span class="evf-end">${dateField('evEnd', seed.end || iso, '종료일', {minOf: 'evStart'})}</span><span class="evf-time">${sel('evTill', to, '종료 시각')}</span></span><label class="chk evf-g"><input type="checkbox" id="evAll"${seed.allDay ? ' checked' : ''}> 종일</label></div></div>
      <p id="evBusy" class="evf-busy" role="status"></p>
      ${g ? `<div class="evf-f evf-g"><span>캘린더</span><div class="evf-cals" role="group" aria-label="등록할 구글 캘린더">${cals.map(c => `<button type="button" class="gv-cal" style="--gc:${gcalColorOk(c.color) ? c.color : '#9aa0a6'}" data-act="evCal" data-v="${esc(c.id)}"><i aria-hidden="true"></i>${esc(c.name || c.id.replace(/@.*/, ''))}</button>`).join('')}</div></div>` : ''}
      <label class="evf-f"><span>장소 <small>(선택)</small></span><input class="inp" id="evPlace" value="${esc(seed.place || '')}" autocomplete="off" maxlength="120"></label>
      <label class="evf-f"><span>메모 <small>(선택)</small></span><textarea class="inp" id="evMemo" rows="2" maxlength="600">${esc(seed.memo || '')}</textarea></label>
      <p id="evErr" class="err evf-err" role="alert"></p>
      <div class="acts u-jc-flex-end"><p class="muted" id="evNote"></p><button type="button" class="btn" data-act="closeOverlay">취소</button><button type="button" class="btn primary" id="askOk" data-act="evSave"></button></div></div></div>`;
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
      for (const e of gvEvents(d8.slice(0, 6))) if (R.gviewOn(e, d8) && !e.ro && (e.allDay ? f.allDay || R.gviewAttend(e, cals.find(c => c.id === e.cid)) : hit(e.start < d8 ? '00:00' : e.from, e.end > d8 ? '24:00' : e.to))) out.push(`${md(d8)}${e.allDay ? '종일' : e.from} ${e.title}`);
      for (const e of calSchedData(d8.slice(0, 6)).events) if (calEventDays(e).includes(ymd8(d8)) && (e.allDay || hit(String(e.start).slice(0, 8) < d8 ? '00:00' : hm12(e.start), String(e.end || e.start).slice(0, 8) > d8 ? '24:00' : hm12(e.end)))) out.push(`${md(d8)}${e.allDay ? '종일' : hm12(e.start)} ${e.title}`);
      for (const x of myAppInfos(d8) || []) if (x && x.item && !/시간외|연장|휴일근무|조기/.test(x.item)) out.push(`${md(d8)}내 신청 ${x.item}${x.time ? ' ' + x.time : ''}`);
    }
    return [...new Set(out)];
  }
  const hm12 = v => (/^\d{12}/.test(v || '') ? `${v.slice(8, 10)}:${v.slice(10, 12)}` : '');
  function evSync() {
    const dlg = $('#overlay .evf');
    if (!dlg) return;
    const g = EVF.to === 'google', f = evRead(), many = f.end > f.start, busy = evBusy(f);
    dlg.classList.toggle('to-gw', !g); dlg.classList.toggle('all-day', f.allDay); dlg.classList.toggle('many', many);
    dlg.querySelectorAll('[data-act="evTo"]').forEach(b => { const on = b.dataset.v === EVF.to; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    dlg.querySelectorAll('[data-act="evCal"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === EVF.cal)));
    $('#evBusy').textContent = busy.length ? `그 시간에 이미 있는 일정: ${busy.slice(0, 3).join(', ')}${busy.length > 3 ? ` 외 ${busy.length - 3}건` : ''}` : '';
    $('#evNote').textContent = g ? '구글 작성 화면을 채워 엽니다. 마지막 [저장]은 직접 누르세요.' : '그룹웨어 등록 창을 채워 엽니다. 참여자와 마지막 [등록]은 직접 하세요.';
    $('#askOk').textContent = g ? '구글에서 저장하기' : '그룹웨어 등록 창 열기';
    $('#evErr').textContent = '';
  }
  async function evSave() {
    const f = evRead(), chk = R.gviewNewCheck(f), g = EVF.to === 'google';
    if (!chk.ok) { $('#evErr').textContent = chk.error; $({title: '#evTitle', from: '#evFrom', to: '#evTill'}[chk.field] || '[data-act="dpOpen"][data-id="evStart"]')?.focus(); return; }
    if (g) {
      if (!gvOpenTab(R.gsyncUrl({title: f.title, dates: chk.dates, details: f.memo, location: f.place}, EVF.cal))) return; // 새 탭이 막히면 적은 내용을 그대로 둔다
      const c = gcalCfg(); if (c.newCal !== EVF.cal) { c.newCal = EVF.cal; saveLocal(); }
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
