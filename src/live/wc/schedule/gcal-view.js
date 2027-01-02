// GW 비서 · 구글 캘린더를 비서 화면으로 그리기 (v1.218)
// 예전에는 구글 퍼가기 화면(iframe)을 그대로 끼워 넣어, 누를 수도 거를 수도 찾을 수도 없었다. 이제 확장이 그 화면에서 읽은 일정으로 월·주·목록을 직접 그린다.
// - 읽기: 보이지 않는 구글 창 하나로 한 달을 한 번에 읽는다(새 탭 없음). 칸의 '일정 N개'와 읽은 수가 다르면 그 날을 알린다.
// - 읽은 일정은 저장하지 않는다. 이 탭이 열려 있는 동안만 쓴다. 새 일정·고치기·지우기는 사용자가 누른 한 건만 이 화면에서 바로 한다(new-event.js). 참석자가 있는 일정은 구글 화면에서 한다.
// - 확장이 예전 판이거나 읽지 못하면 예전처럼 구글 원본 화면(schedule/gcal.js)을 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const GV = {owner: '', m: {}, wait: [], run: null, until: 0, bound: false, fresh: [], del: ''}, GV_TTL = 10 * 60000;
  const gvHasBridge = () => document.documentElement.getAttribute('data-bwyfgw-gcal-month') === '1';
  const gvUsable = () => allowed('googleCalendar') && gvHasBridge() && !!String(gcalCfg().email || '').trim();
  const gvOwner = () => currentKey + '|' + gsyncScope(gcalCfg());
  // 그룹웨어 사용자나 구글 계정·캘린더 설정이 바뀌면 앞 자료를 버린다(다른 계정의 일정이 남지 않게).
  function gvCache() { const o = gvUsable() ? gvOwner() : ''; if (GV.owner !== o) Object.assign(GV, {owner: o, m: {}, wait: [], run: null, fresh: []}); return GV.m; }
  const gvSlot = mk => gvCache()[mk] || null;
  const gvToday = () => today().replace(/-/g, '');
  function gvState() { const s = S.gcalv = S.gcalv || {date: '', day: '', ev: '', q: '', early: false}; if (!/^\d{8}$/.test(s.date)) { s.date = gvToday(); s.day = s.date; } return s; }
  const gvMk = () => gvState().date.slice(0, 6);
  const GV_ERR = {
    denied: '구글 캘린더를 볼 수 없습니다. 이 브라우저에서 구글에 로그인되어 있는지 확인해 주세요. 로그인했는데도 계속 안 보이면 주소창 왼쪽의 사이트 설정에서 이 그룹웨어 주소에 "서드 파티 쿠키 허용"을 켜 주세요.',
    slow: '구글이 일정을 늦게 보내고 있습니다. 잠시 뒤 다시 읽어 주세요.',
    'no-frame': '구글 캘린더 창을 열지 못했습니다. 인터넷 연결을 확인한 뒤 다시 읽어 주세요.',
    'no-extension': '확장 프로그램이 응답하지 않습니다. 그룹웨어를 새로고침(F5)한 뒤 다시 읽어 주세요.',
    disconnected: '확장 프로그램과의 연결이 끊겼습니다. 그룹웨어를 새로고침(F5)한 뒤 다시 읽어 주세요.',
    failed: '구글 일정을 조회하지 못했습니다. 잠시 뒤 다시 읽어 주세요.',
  };
  // 구글 창 하나를 띄워 한 달을 읽고 바로 치운다. 창이 낮으면 '+N개 더보기'로 접히므로 아주 높게(6000px) 띄운다. 화면 밖이나 숨김으로 두면 구글이 그리지 않아, 투명하게 뒤에 둔다.
  function gvRead(mk) {
    return new Promise(resolve => {
      const c = gcalCfg(), id = 'gm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name = 'bwyfgw-' + id, f = document.createElement('iframe');
      let timer, over = false, tentative = null;
      const done = r => { if (over) return; over = true; clearTimeout(timer); window.removeEventListener('message', on); f.remove(); resolve(r); };
      const on = ev => {
        const m = ev.data;
        if (ev.source !== window || !m || m.bwyfgw !== 'gcal-reply' || m.id !== id || m.type !== 'result') return;
        if (m.error === 'no-extension' && !tentative) { tentative = m; setTimeout(() => done(tentative), 600); return; } // 연결이 끊긴 옛 다리의 답은 잠시 미룬다
        done(m);
      };
      f.name = name; f.title = '구글 일정 읽기'; f.tabIndex = -1; f.inert = true; f.setAttribute('aria-hidden', 'true'); f.referrerPolicy = 'no-referrer';
      f.style.cssText = 'position:fixed;left:0;top:0;width:1400px;height:6000px;border:0;opacity:.01;pointer-events:none;z-index:-1';
      f.src = gcalUrl({...c, mode: 'MONTH'}) + `&dates=${mk}01/${calMonthEnd(mk)}`;
      window.addEventListener('message', on);
      timer = setTimeout(() => done({ok: false, error: 'slow'}), 32000);
      document.body.append(f);
      window.postMessage({bwyfgw: 'gcal-month', id, name, cals: Math.min(12, gcalList(c).length)}, location.origin);
    });
  }
  function gvLoad(mk, force = false) {
    if (!gvUsable() || !/^\d{6}$/.test(mk)) return;
    const m = gvCache(), s = m[mk] = m[mk] || {busy: false, at: 0, err: '', data: null};
    if (s.busy || (!force && s.at && Date.now() - s.at < (s.err ? 60000 : GV_TTL))) return;
    s.busy = true;
    GV.wait.push(mk); gvPump();
  }
  async function gvPump() {
    if (!GV.bound) { GV.bound = true; const back = () => { if (document.hidden) return; gvBack(); gvPump(); }; const bootOptions = typeof bootListenerOptions === 'function' ? bootListenerOptions() : undefined; document.addEventListener('visibilitychange', back, bootOptions); window.addEventListener('focus', back, bootOptions); }
    if (GV.run || !GV.wait.length || document.hidden) return; // 가려진 탭에서는 구글이 화면을 그리지 않는다. 다시 보일 때 이어서 읽는다.
    const mk = GV.wait.shift(), run = GV.run = {mk}, s = GV.m[mk]; // run: 이 읽기의 표. 계정·설정이 바뀌면 새것으로 갈리므로, 늦게 온 옛 답은 버린다(설정을 바꿨다 되돌려도)
    let r = {ok: false, error: 'failed'};
    try { r = await gvRead(mk); } catch (e) { logError('gcal.month', String((e && e.message) || e).slice(0, 80)); }
    gvCache();
    if (GV.run !== run) { gvPaint(); return; }
    GV.run = null;
    // 확장이 새 판으로 바뀌는 순간에는 연결이 끊긴다. 곧 새로 이어지므로 3초 뒤 한 번만 더 읽는다.
    if (r && /^(disconnected|no-extension)$/.test(r.error) && !s.again) { s.again = true; setTimeout(() => { if (gvSlot(mk) === s) { GV.wait.unshift(mk); gvPump(); } }, 3000); gvPump(); return; }
    s.busy = s.again = false; s.at = Date.now(); s.err = '';
    if (!r || !r.ok) { s.err = GV_ERR[r && r.error] || GV_ERR.failed; logError('gcal.month', (r && r.error) || 'failed'); }
    else {
      const d = R.gviewReadMonth(r, mk), cals = gcalList(gcalCfg()), own = d.events.some(e => !/holiday/.test(e.calKey));
      if (d.bad) s.err = GV_ERR.slow;
      else if (r.denied && !own) s.err = GV_ERR.denied;
      else {
        for (const e of d.events) { const c = R.gviewCalOf(e, cals); e.cid = c ? c.id : ''; e.color = c && gcalColorOk(c.color) ? c.color : '#9aa0a6'; if (c && c.name) e.cal = c.name; e.due = /^\[마감\]\s*\S/.test(e.title); e.ro = !e.eid || /holiday/.test(e.calKey); }
        s.data = {raw: d.events, events: d.events, missing: d.missing, denied: !!r.denied, settled: r.settled !== false};
        gvFreshMix(mk);
      }
    }
    gvPaint();
    gvPump();
    // 앞뒤 달을 미리 읽어 두면 달을 넘길 때 기다리지 않는다(이 화면을 보고 있고 할 일이 없을 때만).
    if (S.view === 'gcal' && !s.err && mk === gvMk()) setTimeout(() => { if (S.view === 'gcal' && mk === gvMk()) for (const n of [1, -1]) gvLoad(R.gviewShiftMonth(mk + '01', n).slice(0, 6)); }, 800);
  }
  // 방금 저장한 일정은 구글에서 다시 읽힐 때까지 저장한 내용으로 먼저 보인다(3분까지). 읽은 자료에 같은 일정이 나오면 그것으로 바꾼다.
  function gvFreshMix(mk) {
    const s = GV.m[mk], days = R.gviewGridDays(mk); if (!s || !s.data) return;
    GV.fresh = GV.fresh.filter(x => Date.now() - x.at < 180000);
    s.data.events = s.data.events.filter(e => !e.fresh);
    const more = x => { if (x.again++ < 3) setTimeout(() => { if (GV.m[mk] === s && GV.fresh.includes(x)) { gvLoad(mk, true); gvPaint(); } }, 6000); }; // 구글이 퍼가기 화면에 늦게 올리는 때가 있다
    for (const x of GV.fresh) {
      if (x.hide) { // 방금 고치거나 지운 일정: 옛 모습이 다시 읽히면 감춘다
        const stale = s.data.events.filter(e => e.eid === x.hide && !(x.ev && R.gviewTwins([e], x.ev).length));
        if (stale.length) { s.data.events = s.data.events.filter(e => !stale.includes(e)); more(x); }
        if (!x.ev) continue;
      }
      if (x.ev.start > days[days.length - 1] || R.gviewLastDay(x.ev) < days[0]) continue;
      const real = R.gviewTwins(s.data.events, x.ev).find(e => !(x.old || []).includes(e.eid)), st = gvState();
      if (real) { if (st.ev === x.ev.key) st.ev = real.key; if (x.hide) Object.assign(real, {place: x.ev.place, title: x.ev.title, due: x.ev.due}); continue; }
      s.data.events = R.gviewSort([...s.data.events, x.ev]);
      more(x);
    }
  }
  // 저장하기 전에 이미 있던 같은 일정의 주소표. 그 달을 읽어 두지 않았으면 null(모름).
  const gvTwinIds = (f, cid) => { const ev = R.gviewSaved(f, {id: cid}), s = gvSlot(ev.start.slice(0, 6)); return s && s.data && !s.data.missing.includes(ev.start) ? R.gviewTwins(s.data.events, ev).map(e => e.eid) : null; };
  function gvAddSaved(f, cid, show = true, old = null) {
    const c = gcalList(gcalCfg()).find(x => x.id === cid) || {id: cid}, ev = {...R.gviewSaved(f, c), color: gcalColorOk(c.color) ? c.color : '#9aa0a6', fresh: true};
    GV.fresh.push({ev, old, at: Date.now(), again: 0});
    gvRefresh(ev);
    if (show && S.view === 'gcal' && !gvState().q.trim()) { gvGo(ev.start); gvPick(ev.start, ev.key); } else gvPaint();
    return ev;
  }
  // 앞뒤 달의 칸에도 보이는 일정이 있으므로, 읽어 둔 달 가운데 그 날이 들어 있는 달을 모두 새로 맞춘다.
  function gvRefresh(...evs) { for (const mk of new Set([gvMk(), ...Object.keys(gvCache()).filter(k => { const d = R.gviewGridDays(k); return evs.some(e => e.start <= d[d.length - 1] && R.gviewLastDay(e) >= d[0]); })])) if (gvSlot(mk)) { gvFreshMix(mk); gvLoad(mk, true); } }
  // 고치거나 지운 일정을 달력에 바로 반영한다. was: 고치기 전의 일정, f: 고친 내용(지웠으면 null). 캘린더를 옮기면 주소표가 바뀌므로 다시 읽을 때까지 고치기 단추를 감춘다.
  function gvAddEdited(was, f, cid, show = true) {
    const c = f && (gcalList(gcalCfg()).find(x => x.id === cid) || {id: cid, name: was.cal}), stay = f && (!was.cid || was.cid === cid), base = f && R.gviewSaved(f, c), dot = f && (stay ? was.color : c.color);
    const ev = f && {...base, color: gcalColorOk(dot) ? dot : '#9aa0a6', fresh: true, ...(stay ? {eid: was.eid, calKey: was.calKey, cal: was.cal, cid: was.cid, ro: false, key: was.eid + '|' + base.start + base.from} : {})};
    GV.fresh = GV.fresh.filter(x => x.hide !== was.eid && !(x.ev && R.gviewTwins([was], x.ev).length)); // 방금 넣은 옛 모습이 되살아나지 않게
    GV.fresh.push({ev, hide: was.eid, at: Date.now(), again: 0});
    gvRefresh(was, ...(ev ? [ev] : []));
    const st = gvState();
    if (ev && show && S.view === 'gcal' && !st.q.trim()) { gvGo(ev.start); gvPick(ev.start, ev.key); } else { if (!ev && st.ev === was.key) st.ev = ''; gvPaint(); }
  }
  // 고치기·지우기의 답을 받지 못했을 때 그 달을 다시 읽어 확인한다. true 됐음, false 그대로임, null 모름.
  async function gvCheckEdited(was, f, cid, old = null) {
    const ev = f && R.gviewSaved(f, {id: cid}), mk = (ev || was).start.slice(0, 6);
    for (const pause of [0, 4000, 8000]) {
      if (pause) await new Promise(r => setTimeout(r, pause));
      gvLoad(mk, true);
      for (let i = 0; i < 160 && (gvSlot(mk) || {}).busy; i++) await new Promise(r => setTimeout(r, 250));
      const s = gvSlot(mk);
      if (!s || s.busy || s.err || !s.data || s.data.denied || !s.data.settled || s.data.missing.includes((ev || was).start)) return null;
      if (!ev) { if (!s.data.raw.some(e => e.eid === was.eid)) return true; continue; } // 화면에서 감춘 것이 아니라 구글에서 읽은 그대로를 본다
      if (R.gviewTwins([was], ev).length) return null; // 장소·메모만 고친 것은 달력으로 구분할 수 없다
      const now = R.gviewTwins(s.data.raw, ev).map(e => e.eid);
      if (now.includes(was.eid)) return true;
      if (was.cid !== cid && now.some(x => !(old || []).includes(x))) return old ? true : null; // 옮겼으면 주소표가 새것이어야 한다
    }
    return false;
  }
  async function gvDelete(was) {
    if (GV.del) { toast('앞의 일정을 지우고 있습니다. 끝난 뒤 다시 눌러 주세요.'); return; }
    const one = gvOne(was), owner = gvOwner(), name = gvName(was.title);
    if (!await askConfirm('일정을 지울까요?', `“${name}”\n${gvWhen(was)} · ${was.cal}${one ? '\n\n반복 일정입니다. 이 날짜의 한 건만 지웁니다.' : ''}`, '삭제', true)) return;
    GV.del = was.eid; gvPaint();
    let r = await gcalEdit('delete', was.eid, {one, form: {title: was.title, start: was.start, end: was.end, from: was.from, to: was.to || was.from, allDay: was.allDay}});
    if (r.error === 'unsure' && gvOwner() === owner) { const gone = await gvCheckEdited(was, null, was.cid); r = gone ? {ok: true} : {ok: false, error: gone === false ? 'missing' : 'unsure'}; }
    GV.del = '';
    const same = gvOwner() === owner;
    if (r.ok || r.error === 'gone') { if (same) gvAddEdited(was, null, was.cid); toast(r.ok ? `“${name}” 일정을 지웠습니다. 잘못 지웠으면 구글 캘린더 휴지통에서 되돌릴 수 있습니다.` : `“${name}” 일정은 이미 구글에서 지워져 있어 달력에서 뺐습니다.`); return; }
    logError('gcal.del', r.error + (Array.isArray(r.bad) && r.bad.length ? ':' + r.bad.join(',').slice(0, 60) : ''));
    if (same && r.error === 'form') gvLoad(was.start.slice(0, 6), true);
    toast(r.error === 'unsure' ? `“${name}” 일정이 지워졌는지 확인하지 못했습니다. 구글 캘린더에서 확인해 주세요.` : `“${name}” 일정을 지우지 못했습니다. ${r.error === 'form' ? '그사이 구글에서 내용이 바뀐 것 같아 달력을 다시 읽습니다. 확인한 뒤 다시 눌러 주세요.' : geditText(r, '지우지')}`);
    if (same && !['login', 'busy', 'no-extension'].includes(r.error)) { root.querySelector('.toast')?.insertAdjacentHTML('beforeend', `<button data-act="gvEdit" data-v="${esc(was.eid)}">구글에서 열기</button>`); toastHold(); }
    gvPaint();
  }
  const gvOne = e => /_\d{8}(T\d{6}Z)?$/.test(R.gviewEid(e.eid).id); // 반복 일정의 한 건은 주소표 끝에 원래 날짜가 붙는다
  // 저장 답을 받지 못했을 때 구글을 다시 읽어 새로 생긴 그 일정이 있는지 본다. true 있음, false 없음, null 모름. 구글이 늦게 올리는 때가 있어 25초쯤 되풀이해 본다.
  async function gvCheckSaved(f, cid, old = null) {
    const ev = R.gviewSaved(f, {id: cid}), mk = ev.start.slice(0, 6);
    for (const pause of [0, 4000, 8000, 12000]) {
      if (pause) await new Promise(r => setTimeout(r, pause));
      gvLoad(mk, true);
      for (let i = 0; i < 160 && (gvSlot(mk) || {}).busy; i++) await new Promise(r => setTimeout(r, 250));
      const s = gvSlot(mk);
      if (!s || s.busy || s.err || !s.data) return null;
      const now = R.gviewTwins(s.data.events.filter(e => !e.fresh), ev).map(e => e.eid);
      if (now.some(x => !(old || []).includes(x))) return old ? true : null; // 저장 전 상태를 모르면 전부터 있던 일정일 수 있다
      if (s.data.denied || !s.data.settled || s.data.missing.includes(ev.start)) return null;
    }
    return false;
  }
  // 구글 화면에서 고치고 돌아오면 다시 읽는다(열고 나서 10분 동안, 돌아올 때마다).
  function gvBack() {
    if (Date.now() > GV.until || !['gcal', 'calendar'].includes(S.view)) return;
    const mk = S.view === 'gcal' ? gvMk() : monthKey(), s = gvSlot(mk);
    if (s && !s.busy && Date.now() - s.at > 4000) { gvLoad(mk, true); gvPaint(); }
  }
  function gvPaint() {
    if (!S.open) return;
    if (S.view === 'gcal') { if (gvNative()) renderMain(); } else if (S.view === 'calendar' && calGoogleOn()) renderMain();
  }
  const gvNative = () => gvUsable() && !gcalCfg().embed && !S.gcalEdit;
  function gvEnsure() { if (gvNative()) gvLoad(gvMk()); }

  // '달력' 탭은 마지막에 보던 달력(그룹웨어·구글)으로 돌아간다(자원 예약에 다녀와도 보던 것이 바뀌지 않게).
  function calSources() { const st = gvState(); if (S.view === 'calendar' || S.view === 'gcal') st.src = S.view; return st.src === 'gcal' && allowed('googleCalendar') ? ['gcal', 'calendar'] : ['calendar', 'gcal']; }

  // ---------- 그리기 ----------
  const gvOff = () => (Array.isArray(gcalCfg().off) ? gcalCfg().off : []);
  const gvShown = list => { const off = gvOff(); return off.length ? list.filter(e => !off.includes(e.cid)) : list; };
  const gvEvents = mk => { const s = gvSlot(mk); return s && s.data ? s.data.events : []; };
  const gvMd = d8 => `${+d8.slice(4, 6)}월 ${+d8.slice(6, 8)}일`;
  // '[마감]' 머리는 표시로 바꾸고, 제목 글자는 쓰는 곳에서 esc()로 넣는다.
  const GV_DUE = '<b class="gv-dl">마감</b>', gvName = t => t.replace(/^\[마감\]\s*(?=\S)/, '');
  const gvTime = e => (e.allDay ? '' : e.from + (e.to && e.to !== e.from ? '~' + e.to : ''));
  const gvWhen = e => { const f = d => `${gvMd(d)}(${WD[R.gviewDow(d)]})`, last = R.gviewLastDay(e); return e.allDay ? (last > e.start ? `${f(e.start)} ~ ${f(last)} · 종일` : `${f(e.start)} · 종일`) : e.end > e.start ? `${f(e.start)} ${e.from} ~ ${f(e.end)} ${e.to}` : `${f(e.start)} ${gvTime(e)}`; };
  const gvTip = e => [gvWhen(e), e.title, e.cal, e.place].filter(Boolean).join(' · ');
  const gvPast = e => { const t = gvToday(), last = R.gviewLastDay(e); return last < t || (last === t && !e.allDay && !!(e.to || e.from) && (e.to || e.from) <= hhmm(new Date())); };
  function gvChip(e, d8, style = '') {
    const bar = R.gviewBar(e), on = gvState().ev === e.key;
    return `<button type="button" class="gv-ev ${bar ? 'bar' : 'dot'}${gvPast(e) ? ' past' : ''}${on ? ' on' : ''}" style="--gc:${e.color};${style}" data-act="gvEv" data-k="${esc(e.key)}" data-v="${d8}" aria-label="${esc(gvTip(e))}" title="${esc(gvTip(e))}">${bar ? '' : '<i aria-hidden="true"></i>'}<span>${e.from ? `<time>${e.from}</time> ` : ''}${e.due ? GV_DUE : ''}${esc(gvName(e.title))}</span></button>`;
  }
  // 빨간 날은 법정 공휴일만. 구글 공휴일 캘린더에는 쉬지 않는 기념일(크리스마스이브 등)도 섞여 있다.
  const gvHolidays = days => new Set(R.workHoursKrHolidays(days[0], days[days.length - 1]).map(h => h.date));
  function gvMonthHtml(mk, list) {
    const st = gvState(), t0 = gvToday(), days = R.gviewGridDays(mk), hol = gvHolidays(days), weeks = [];
    for (let i = 0; i < days.length; i += 7) {
      const w = days.slice(i, i + 7), lay = R.gviewWeekLayout(list.filter(R.gviewBar), w[0]);
      const cells = w.map((d, k) => { const n = list.filter(e => R.gviewOn(e, d)).length; return `<div class="c${d.slice(0, 6) !== mk ? ' out' : ''}${d === t0 ? ' today' : ''}${d === st.day ? ' picked' : ''}${k === 0 || hol.has(d) ? ' sun' : k === 6 ? ' sat' : ''}" style="grid-column:${k + 1}" data-act="gvDay" data-v="${d}"><div class="dn"><button type="button" data-act="gvDay" data-v="${d}" aria-label="${gvMd(d)} ${WD[k]}요일, 일정 ${n}건" aria-expanded="${d === st.day}"${d === t0 ? ' aria-current="date"' : ''}>${d.slice(6) === '01' ? `${+d.slice(4, 6)}월 1일` : +d.slice(6)}</button></div></div>`; }).join('');
      const evs = lay.items.map(x => gvChip(x.ev, w[x.col], `grid-column:${x.col + 1}/span ${x.span};grid-row:${x.row + 2}`).replace('class="gv-ev', `class="gv-ev${x.cutL ? ' cutl' : ''}${x.cutR ? ' cutr' : ''}`)).join('');
      // 시각 있는 일정은 그날의 막대 바로 아래부터 쌓는다(다른 날의 긴 제목 때문에 빈 줄이 생기지 않게 날마다 따로 쌓는다).
      const stacks = w.map((d, k) => { const l = R.gviewDayList(list, d).filter(e => !R.gviewBar(e)), top = Math.max(0, ...lay.items.filter(x => x.col <= k && x.col + x.span > k).map(x => x.row + 1)); return l.length ? `<div class="gv-st" style="grid-column:${k + 1};grid-row:${top + 2}/-1">${l.map(e => gvChip(e, d)).join('')}</div>` : ''; }).join('');
      weeks.push(`<div class="gv-w" style="grid-template-rows:32px${lay.rows ? ` repeat(${lay.rows},auto)` : ''} minmax(8px,1fr)">${cells}${evs}${stacks}</div>`);
    }
    return `<div class="gv-m${gcalCfg().wrap ? ' wrap' : ''}" role="group" aria-label="${mk.slice(0, 4)}년 ${+mk.slice(4)}월 구글 일정"><div class="gv-h" aria-hidden="true">${WD.map(w => `<span>${w}</span>`).join('')}</div>${weeks.join('')}</div>`;
  }
  const GV_HOUR = 46; // 주 보기 한 시간의 높이(px)
  function gvWeekHtml(list) {
    const st = gvState(), t0 = gvToday(), w0 = R.gviewWeekStart(st.date), w = Array.from({length: 7}, (_, i) => R.gviewShift(w0, i)), hol = gvHolidays(w), cals = gsyncCals();
    // 근태(출장·휴가·시간외)는 회의와 폭을 나누지 않게 위 줄에 한 칸으로 적고, 시간표에는 그 시간만 옅게 칠한다.
    const att = e => R.gviewAttend(e, cals.find(c => c.id === e.cid)), cols = w.map(d => R.gviewDayColumns(list.filter(e => !att(e)), d)), away = w.map(d => R.gviewDayColumns(list.filter(att), d)), all = [...cols.flat(), ...away.flat()];
    const h0 = Math.min(8, ...all.map(x => Math.floor(x.top / 60))), h1 = Math.max(19, ...all.map(x => Math.ceil(x.end / 60))), y = m => (m / 60 - h0) * GV_HOUR;
    const bars = R.gviewWeekLayout(list.filter(e => R.gviewBar(e) || att(e)), w0), now = R.kstNow(new Date()), nowMin = (typeof homeNowMin === 'function' ? homeNowMin() : null) ?? new Date().getHours() * 60 + new Date().getMinutes();
    const head = w.map((d, i) => `<button type="button" class="gv-wd${d === t0 ? ' today' : ''}${d === st.day ? ' picked' : ''}${i === 0 || hol.has(d) ? ' sun' : i === 6 ? ' sat' : ''}" style="grid-column:${i + 2}" data-act="gvDay" data-v="${d}" aria-pressed="${d === st.day}" aria-label="${gvMd(d)} ${WD[i]}요일"><span>${WD[i]}</span><b>${+d.slice(6)}</b></button>`).join('');
    const strip = bars.items.map(x => gvChip(x.ev, w[x.col], `grid-column:${x.col + 2}/span ${x.span};grid-row:${x.row + 1}`).replace('class="gv-ev', `class="gv-ev${x.cutL ? ' cutl' : ''}${x.cutR ? ' cutr' : ''}`)).join('');
    const hours = Array.from({length: h1 - h0}, (_, i) => `<span style="top:${i * GV_HOUR}px">${String(h0 + i).padStart(2, '0')}:00</span>`).join('');
    const body = w.map((d, i) => `<div class="gv-col${d === t0 ? ' today' : ''}" data-act="gvSlot" data-v="${d}" data-h="${h0}" title="빈 곳을 누르면 그 시간으로 새 일정을 적습니다">${away[i].map(x => `<u style="top:${y(x.top)}px;height:${y(x.end) - y(x.top)}px"></u>`).join('')}${cols[i].map(x => gvChip(x.ev, d, `top:${y(x.top) + 1}px;height:${Math.max(22, y(x.end) - y(x.top) - 2)}px;left:calc(${x.col / x.cols * 100}% + 2px);width:calc(${100 / x.cols}% - 4px);--ln:${Math.max(1, Math.floor((y(x.end) - y(x.top) - 6) / 17))}`).replace('gv-ev dot', 'gv-ev blk')).join('')}${d === t0 && nowMin >= h0 * 60 && nowMin <= h1 * 60 ? `<div class="gv-now" style="top:${y(nowMin)}px" aria-hidden="true"></div>` : ''}</div>`).join('');
    return `<div class="gv-week" role="group" aria-label="${gvMd(w[0])}부터 ${gvMd(w[6])}까지 구글 일정" data-today="${esc(now.date)}"><div class="gv-week-in"><div class="gv-row gv-week-h"><span></span>${head}</div>${bars.rows ? `<div class="gv-row gv-allday"><span class="gv-lb">종일·근태</span>${strip}</div>` : ''}<div class="gv-row gv-grid" style="height:${(h1 - h0) * GV_HOUR}px;--hh:${GV_HOUR}px"><div class="gv-hours" aria-hidden="true">${hours}</div>${body}</div></div></div>`;
  }
  function gvDaysHtml(list, days) {
    const st = gvState();
    return days.map(d => { const n = R.dday(ymd8(d)), dow = WD[R.gviewDow(d)]; return `<section class="ag-day${n === 0 ? ' today' : n === 1 ? ' soon' : ''}" role="listitem" aria-label="${gvMd(d)} ${dow}요일"><div class="ag-date"><b>${+d.slice(6)}</b><span>${+d.slice(4, 6)}월 · ${dow}</span>${n >= 0 ? `<em>${n === 0 ? '오늘' : n === 1 ? '내일' : ddayText(n)}</em>` : ''}</div><div class="ag-items">${R.gviewDayList(list, d).map(e => `<div class="ag-row gv-ag${gvPast(e) ? ' past' : ''}${st.ev === e.key && st.day === d ? ' on' : ''}" style="--kc:${e.color}" role="button" tabindex="0" data-act="gvEv" data-k="${esc(e.key)}" data-v="${d}"><span class="ag-tag">${e.allDay ? '종일' : e.start < d ? '계속' : esc(gvTime(e))}</span><span class="ag-t">${e.due ? GV_DUE : ''}${esc(gvName(e.title))}${e.place ? ` <small class="muted">${esc(e.place)}</small>` : ''}</span><span class="gv-ag-c">${esc(e.cal)}</span></div>`).join('')}</div></section>`; }).join('');
  }
  function gvAgendaHtml(mk, list) {
    const st = gvState(), t0 = gvToday(), days = R.gviewGridDays(mk).filter(d => d.slice(0, 6) === mk && list.some(e => R.gviewOn(e, d))), past = days.filter(d => d < t0), soon = days.filter(d => d >= t0);
    if (!days.length) return '<div class="gv-empty">이 달에 표시할 일정이 없습니다.</div>';
    const fold = past.length && soon.length;
    return `${fold ? `<button type="button" class="btn sm" data-act="gvEarly" aria-expanded="${st.early}">${st.early ? '지난 일정 접기' : `지난 일정 보기 (${past.length}일치)`}</button>` : ''}<div class="ag" role="list">${gvDaysHtml(list, fold && !st.early ? soon : days)}</div>`;
  }
  // 찾기: 이미 읽어 둔 달에서 바로 찾는다. 그 밖의 기간은 구글 검색으로 넘긴다.
  function gvSearchHtml() {
    const st = gvState(), mks = Object.keys(gvCache()).filter(k => GV.m[k].data).sort(), seen = new Set(), all = [];
    for (const k of mks) for (const e of gvShown(GV.m[k].data.events)) if (!seen.has(e.key)) { seen.add(e.key); all.push(e); }
    const hit = R.gviewSort(R.gviewSearch(all, st.q)), ym = k => `${k.slice(0, 4)}년 ${+k.slice(4)}월`, z = mks[mks.length - 1], span = mks.length ? ym(mks[0]) + (mks.length > 1 ? ` ~ ${z.slice(0, 4) === mks[0].slice(0, 4) ? `${+z.slice(4)}월` : ym(z)}` : '') : '';
    const days = [...new Set(hit.map(e => e.start))];
    return `<div class="gv-find"><b>“${esc(st.q.trim())}” ${hit.length}건</b><span class="muted">읽어 둔 ${esc(span)}에서 찾았습니다.</span><button type="button" class="btn sm" data-act="gvFindAll">${ic('ext')}구글에서 전체 기간 찾기</button></div>${hit.length ? `<div class="ag" role="list">${gvDaysHtml(hit.map(e => ({...e, end: e.start, to: e.end > e.start ? '' : e.to})), days)}</div>` : '<div class="gv-empty">맞는 일정이 없습니다. 다른 낱말로 찾거나 구글에서 전체 기간을 찾아보세요.</div>'}`;
  }
  // 그날의 일정을 빠짐없이 읽었는지. 아니면 '없음'이나 '빈 시간'을 말하지 않는다.
  const gvKnown = d8 => { const s = gvSlot(gvMk()), x = s && s.data; return !!x && !s.err && !x.denied && x.settled && !x.missing.includes(d8) && R.gviewGridDays(gvMk()).includes(d8); };
  function gvPanel(list) {
    const st = gvState(), d = st.day;
    if (!d) return '';
    const known = gvKnown(d), hidden = R.gviewDayList(gvEvents(gvMk()), d).length - R.gviewDayList(list, d).length;
    const l = R.gviewDayList(list, d), cals = gsyncCals(), clash = R.gviewClashes(l, d, e => cals.find(c => c.id === e.cid)), wh = typeof workHours === 'function' ? workHours() : {start: '09:00', end: '18:00'}, dow = R.gviewDow(d), n = R.dday(ymd8(d));
    const free = known && d >= gvToday() && dow > 0 && dow < 6 && !gvHolidays([d]).size ? R.gviewFree(gvEvents(gvMk()), d, wh.start, wh.end) : []; // 숨긴 캘린더의 일정도 자리를 차지한다
    const item = e => {
      const on = st.ev === e.key, text = `${e.title}\n${gvWhen(e)}${e.place ? '\n장소: ' + e.place : ''}`;
      return `<div class="gv-item${on ? ' on' : ''}${gvPast(e) ? ' past' : ''}" style="--gc:${e.color}"><button type="button" class="gv-item-h" data-act="gvEv" data-k="${esc(e.key)}" data-v="${d}" aria-expanded="${on}"><span class="gv-item-t">${e.due ? GV_DUE : ''}${esc(gvName(e.title))}</span><span class="muted">${e.allDay ? '종일' : e.end > e.start ? esc(gvWhen(e)) : esc(gvTime(e))} · ${esc(e.cal)}${e.place && !on ? ` · ${esc(e.place)}` : ''}</span>${clash[e.key] ? `<span class="gv-clash" title="${esc(clash[e.key].join(', '))}"><b>겹침</b><span>${esc(clash[e.key][0])}</span>${clash[e.key].length > 1 ? `외 ${clash[e.key].length - 1}건` : ''}</span>` : ''}</button>
        ${on ? `<dl class="gv-dl-info"><dt>일시</dt><dd>${esc(gvWhen(e))}</dd>${e.place ? `<dt>장소</dt><dd>${esc(e.place)}</dd>` : ''}<dt>캘린더</dt><dd>${esc(e.cal)}</dd></dl><div class="acts">${e.ro ? '' : gcalCanEdit() ? `<button type="button" class="btn sm primary" data-act="gvChange" data-k="${esc(e.key)}"${GV.del === e.eid ? ' disabled' : ''}>수정</button><button type="button" class="btn sm" data-act="gvDelete" data-k="${esc(e.key)}"${GV.del ? ' disabled' : ''}>${GV.del === e.eid ? '<span class="spin"></span> 지우는 중' : '삭제'}</button>` : `<button type="button" class="btn sm primary" data-act="gvEdit" data-v="${esc(e.eid)}">${ic('ext')}구글에서 열어 수정</button>`}${e.ro ? '' : `<button type="button" class="btn sm" data-act="gvTodo" data-k="${esc(e.key)}">할 일로 추가</button><button type="button" class="btn sm" data-act="gvToGw" data-k="${esc(e.key)}">그룹웨어에도 등록</button>`}<button type="button" class="btn sm" data-act="copy" data-v="${esc(text)}">복사</button>${e.ro || !gcalCanEdit() ? '' : `<button type="button" class="btn sm ghost" data-act="gvEdit" data-v="${esc(e.eid)}">${ic('ext')}구글에서 열기</button>`}</div>` : ''}</div>`;
    };
    return `<aside class="box cal-day gv-day" aria-label="${gvMd(d)} 일정"><div class="cal-day-head"><div><h2>${gvMd(d)} (${WD[dow]})${n === 0 ? ' <span class="bdg info">오늘</span>' : ''}</h2><span class="muted">일정 ${l.length}건${hidden ? ` · 숨긴 캘린더에 ${hidden}건` : ''}</span></div><button type="button" class="btn sm" data-act="gcalNew" data-v="${d}">${ic('plus')}이 날 새 일정</button>${allowed('resource') ? `<button type="button" class="btn sm" data-act="calReserve" data-v="${d}">자원 예약</button>` : ''}<button type="button" class="btn sm ghost" data-act="gvDay" data-v="" aria-label="날짜 상세 닫기">닫기</button></div>
      ${l.length ? `<div class="gv-items">${l.map(item).join('')}</div>` : `<p class="muted">${known ? hidden ? '표시 중인 캘린더에는 일정이 없습니다.' : '이 날은 일정이 없습니다.' : (gvSlot(gvMk()) || {}).data ? '이 날의 일정을 다 읽지 못했습니다. 일정이 더 있을 수 있습니다.' : '일정을 조회 중입니다.'}</p>`}
      ${free.length ? `<div class="gv-free"><h3>근무시간 중 가용 시간</h3><div>${free.map(([a, b]) => `<button type="button" class="chip" data-act="gcalNew" data-v="${d}" data-s="${a}" data-e="${b}" aria-label="${a}부터 ${b}까지 비어 있음, 새 일정 적기">${a}~${b}</button>`).join('')}</div></div>` : ''}</aside>`;
  }
  function gvStatHtml(mk) {
    const s = gvSlot(mk), d = s && s.data;
    if (s && s.err && !d) return '';
    const again = `<button type="button" class="btn sm icon ghost" data-act="gvReload" aria-label="구글 일정 다시 조회" title="다시 조회">${ic('refresh')}</button>`;
    if (!d) return `<span class="spin"></span> ${+mk.slice(4)}월 일정을 조회 중…`;
    const miss = d.missing, warn = s.err ? '새로 조회하지 못해 앞서 읽은 일정을 보이고 있습니다.' : miss.length ? `${miss.slice(0, 4).map(x => `${+x.slice(4, 6)}/${+x.slice(6)}`).join(', ')}${miss.length > 4 ? ` 등 ${miss.length}일` : ''}은 일정을 다 읽지 못했습니다.` : d.denied ? '볼 수 있는 권한이 없는 캘린더가 있어 그 일정은 빠져 있습니다.' : !d.settled ? '답이 늦은 캘린더가 있어 일부 일정이 빠졌을 수 있습니다.' : '';
    return `${s.busy ? '<span class="spin"></span> 새로 조회 중…' : `${hhmm(new Date(s.at))}에 읽음`}${warn ? ` <span class="err">${esc(warn)}</span>` : ''}${s.busy ? '' : again}`;
  }
  function gvBody() {
    const c = gcalCfg(), st = gvState(), mk = gvMk(), s = gvSlot(mk), mode = gcalModeOf(c), list = gvShown(gvEvents(mk));
    if (s && s.err && !s.data) return `<div class="box warn gv-err" role="alert"><b>${+mk.slice(4)}월 구글 일정을 조회하지 못했습니다</b><p>${esc(s.err)}</p><div class="acts"><button type="button" class="btn sm primary" data-act="gvReload">다시 조회</button><button type="button" class="btn sm" data-act="gcalOpen">구글 캘린더 열기</button><button type="button" class="btn sm" data-act="gvEmbed" data-v="1">구글 원본 화면으로 보기</button></div></div>`;
    const main = st.q.trim() ? gvSearchHtml() : mode === 'WEEK' ? gvWeekHtml(list) : mode === 'AGENDA' ? gvAgendaHtml(mk, list) : gvMonthHtml(mk, list), panel = gvPanel(list);
    return `<div class="cal-layout${panel ? ' has-day' : ''}${s && s.data ? '' : ' gv-wait'}"><div class="gv-main">${main}</div>${panel}</div>`;
  }
  function gvView(c) {
    const st = gvState(), mk = gvMk(), mode = gcalModeOf(c), off = gvOff(), evs = gvEvents(mk), cals = gcalList(c), w0 = R.gviewWeekStart(st.date), w6 = R.gviewShift(w0, 6);
    const label = mode === 'WEEK' ? `${+w0.slice(4, 6)}월 ${+w0.slice(6)}일 ~ ${w0.slice(4, 6) === w6.slice(4, 6) ? '' : `${+w6.slice(4, 6)}월 `}${+w6.slice(6)}일` : `${mk.slice(0, 4)}년 ${+mk.slice(4)}월`, unit = mode === 'WEEK' ? '주' : '달';
    const count = id => evs.filter(e => e.cid === id && R.gviewLastDay(e) >= mk + '01' && e.start <= mk + '31').length;
    const tools = `<span class="cal-nav" role="group" aria-label="보는 ${unit}"><button class="btn sm icon" data-act="gvMove" data-v="-1" aria-label="이전 ${unit}">${ic('back')}</button><b class="cal-month" aria-live="polite">${label}</b><button class="btn sm icon u-transform-scalex-1" data-act="gvMove" data-v="1" aria-label="다음 ${unit}">${ic('back')}</button><button class="btn sm" data-act="gvMove" data-v="0">오늘</button></span>
      ${segBar('구글 일정 보기 방식', 'gcalMode', GCAL_MODES, mode)}
      <button class="btn sm primary" data-act="gcalNew" data-v="${st.day}">${ic('plus')}새 일정</button>
      <button class="btn sm" data-act="gcalOpen">${ic('ext')}구글 캘린더 열기</button>
      <button class="btn sm" data-act="gcalEdit">캘린더·색 설정</button>`;
    return `${pgh('일정·예약', '', tools)}
      <div class="gv-bar"><div class="gv-cals" role="group" aria-label="표시할 캘린더">${cals.map(x => { const on = !off.includes(x.id), n = count(x.id); return `<button type="button" class="gv-cal" style="--gc:${gcalColorOk(x.color) ? x.color : '#9aa0a6'}" aria-pressed="${on}" data-act="gvCal" data-v="${esc(x.id)}" title="${on ? '누르면 숨깁니다' : '누르면 다시 보입니다'}"><i aria-hidden="true"></i>${esc(x.name || x.id.replace(/@.*/, '').slice(0, 14))}${evs.length ? `<small>${n}</small>` : ''}</button>`; }).join('')}${off.length ? '<button type="button" class="btn sm ghost" data-act="gvCal" data-v="">모두 보기</button>' : ''}</div>
        <label class="gv-q"><span class="vh">일정 찾기</span>${ic('search')}<input id="gcalQ" type="search" value="${esc(st.q)}" placeholder="제목·장소로 찾기" autocomplete="off"></label></div>
      <div class="gv-sub"><span id="gvStat" class="muted" role="status">${gvStatHtml(mk)}</span>${mode === 'MONTH' && !st.q.trim() ? `<label class="chk"><input type="checkbox" data-act="gvWrap" ${c.wrap ? 'checked' : ''}> 긴 제목 모두 보기</label>` : ''}</div>
      <div id="gvBody">${gvBody()}</div>
      <p class="muted gv-foot">${gcalCanEdit() ? '새 일정, 수정, 삭제가 이 화면에서 바로 됩니다. 참석자가 있는 일정은 구글 화면에서 고칩니다.' : `${gcalCanAdd() ? '새 일정은 이 화면에서 바로 저장됩니다. ' : ''}고치거나 지우는 일은 구글 화면에서 하고, 돌아오면 자동으로 다시 읽습니다.`} <button type="button" class="btn sm ghost" data-act="gvEmbed" data-v="1">구글 원본 화면으로 보기</button></p>`;
  }
  // 글자를 넣는 동안에는 목록만 바꾼다(입력칸을 다시 그리면 한글 조합이 끊긴다).
  function gcalFindInput(t, composing) { gvState().q = t.value; if (composing) return; const b = $('#gvBody'); if (b) b.innerHTML = gvBody(); }
  const gvFind = k => { for (const m of Object.values(gvCache())) { const e = m.data && m.data.events.find(x => x.key === k); if (e) return e; } return null; };
  // 구글 화면을 열고, 돌아왔을 때 다시 읽도록 표시해 둔다.
  function gvOpenTab(url) { const ok = openExternalTab(url); if (ok) GV.until = Date.now() + 10 * 60000; else toast('새 탭이 막혔습니다. 팝업을 허용한 뒤 다시 눌러 주세요.'); return ok; }
  function gvGo(d8) { const st = gvState(); st.date = d8; st.day = d8; st.ev = ''; renderMain(); }
  function gvMove(n) {
    const st = gvState();
    if (!n) return gvGo(gvToday());
    if (gcalModeOf(gcalCfg()) === 'WEEK') return gvGo(R.gviewShift(st.date, n * 7));
    const to = R.gviewShiftMonth(st.date.slice(0, 6) + '01', n);
    gvGo(to.slice(0, 6) === gvToday().slice(0, 6) ? gvToday() : to);
  }
  function gvPick(d8, key) {
    const st = gvState(), same = st.day === d8;
    if (!d8) { const prev = st.day; st.day = ''; st.ev = ''; renderMain(); $(`#gvBody .dn [data-v="${prev}"]`)?.focus({preventScroll: true}); return; }
    if (key) { st.ev = same && st.ev === key ? '' : key; st.day = d8; } else { st.day = same && !st.ev ? '' : d8; st.ev = ''; }
    // 찾기 결과나 앞뒤 달의 날을 누르면 그 달로 옮긴다
    if (st.day && !R.gviewGridDays(gvMk()).includes(st.day)) st.date = st.day;
    else if (st.day && gcalModeOf(gcalCfg()) === 'WEEK') st.date = st.day.slice(0, 6) === gvMk() || R.gviewWeekStart(st.day) === R.gviewWeekStart(st.date) ? st.day : st.date;
    renderMain();
    if (st.day) { const p = $('.gv-day .gv-item.on') || $('.gv-day'); if (p && p.scrollIntoView) p.scrollIntoView({block: 'nearest'}); }
  }
