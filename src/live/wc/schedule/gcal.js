// GW 비서 · 구글 일정 (내 Google 캘린더를 GW 비서 안에서 보기)
// 읽기 전용 화면: Google 캘린더 공식 "퍼가기(embed)" 화면을 넣을 뿐이며, 구글 계정 정보나 일정 내용은 GW 비서가 읽거나 저장하지 않는다.
// 저장하는 것은 이메일(캘린더 ID)과 보기 방식뿐이다. 이 브라우저에 구글 로그인이 되어 있어야 내 일정이 보인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const GCAL_MODES = [['WEEK', '주'], ['MONTH', '월'], ['AGENDA', '목록']];
  const gcalCfg = () => (S.settings.gcal = S.settings.gcal || {});
  // v1.141 보기 방식의 기본은 월(저장한 선택이 있으면 그것을 따른다). 예전에는 주였다.
  const gcalModeOf = c => (GCAL_MODES.some(m => m[0] === c.mode) ? c.mode : 'MONTH');
  // v1.141 높이: 구글 퍼가기 화면의 '+N개 더보기'는 칸이 낮아서 생긴다. 높이를 키우면 칸마다 보이는 일정이 늘어난다.
  // 퍼가기 화면은 다른 출처라 안의 일정 수를 읽을 수 없으므로, 한 칸에 몇 건까지 보일지로 높이를 고르게 한다(월: 6주 × (날짜 26px + 일정 한 줄 22px × 건수) + 머리 70px).
  const GCAL_H_MIN = 520, GCAL_H_MAX = 3600, GCAL_H_MONTH_DEFAULT = 886;
  const gcalHOk = n => Number.isFinite(n) && n >= GCAL_H_MIN && n <= GCAL_H_MAX;
  function gcalHForPerCell(n) { return Math.min(GCAL_H_MAX, Math.max(GCAL_H_MIN, 70 + 6 * (26 + 22 * Math.max(1, Math.floor(n))))); }
  function gcalPerCell(h) { return Math.max(0, Math.floor(((h - 70) / 6 - 26) / 22)); }
  // 높이를 정하지 않았으면(자동): 월은 일정 5건이 보이는 높이 이상, 그 밖은 화면 높이에 맞춘다.
  const gcalHeightCss = c => (gcalHOk(c.h) ? c.h + 'px' : gcalModeOf(c) === 'MONTH' ? 'max(calc(100vh - 270px), ' + GCAL_H_MONTH_DEFAULT + 'px)' : 'calc(100vh - 270px)');
  const gcalHNow = c => (gcalHOk(c.h) ? Math.round(c.h) : Math.round(Math.max(window.innerHeight - 270, gcalModeOf(c) === 'MONTH' ? GCAL_H_MONTH_DEFAULT : GCAL_H_MIN)));
  const GCAL_PER_CELL = [5, 8, 12, 20];
  function gcalSizeHtml(c) {
    const month = gcalModeOf(c) === 'MONTH', h = gcalHNow(c), auto = !gcalHOk(c.h), n = gcalPerCell(h);
    const presets = month ? GCAL_PER_CELL.map(k => `<button class="${!auto && gcalHForPerCell(k) === c.h ? 'on' : ''}" aria-pressed="${!auto && gcalHForPerCell(k) === c.h}" data-act="gcalSize" data-v="${k}">${k}건</button>`).join('') : '';
    return `<div class="gc-size" role="group" aria-label="일정 칸 높이 조절"><span class="gc-size-t">${month ? '한 칸에 보이는 일정' : '화면 높이'}</span><div class="seg"><button class="${auto ? 'on' : ''}" aria-pressed="${auto}" data-act="gcalSize" data-v="auto">자동</button>${presets}</div><input id="gcalH" type="range" min="${GCAL_H_MIN}" max="${GCAL_H_MAX}" step="20" value="${h}" aria-label="구글 캘린더 높이(픽셀)" aria-valuetext="${month ? '한 칸에 약 ' + n + '건' : h + '픽셀'}"><output id="gcalHOut" class="gc-size-o" for="gcalH">${month ? `한 칸에 약 ${n}건 · ${h}px` : h + 'px'}</output></div><p class="muted gc-size-n" id="gcalHNote">${month ? '칸 안에 \'+3개 더보기\'가 나오면 높이를 늘려 보세요. 일정이 많은 날에 맞춰 한 칸에 보일 건수를 고르거나 막대를 끌면, 다시 불러오지 않고 바로 높이가 바뀝니다.' : '높이 막대를 끌면 바로 바뀝니다.'}</p>`;
  }
  // 다시 그리지 않고 높이만 바꾼다(구글 화면을 다시 불러오지 않는다).
  function gcalApplyH(commit) {
    const c = gcalCfg(), fr = $('#gcalFrame'), month = gcalModeOf(c) === 'MONTH';
    if (fr) fr.style.height = gcalHeightCss(c);
    const h = gcalHNow(c), n = gcalPerCell(h), rg = $('#gcalH'), out = $('#gcalHOut');
    if (rg && String(rg.value) !== String(h)) rg.value = h;
    if (rg) rg.setAttribute('aria-valuetext', month ? '한 칸에 약 ' + n + '건' : h + '픽셀');
    if (out) out.textContent = month ? `한 칸에 약 ${n}건 · ${h}px` : h + 'px';
    const auto = !gcalHOk(c.h);
    root.querySelectorAll('.gc-size [data-act="gcalSize"]').forEach(b => { const on = b.dataset.v === 'auto' ? auto : !auto && gcalHForPerCell(Number(b.dataset.v)) === c.h; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    if (commit) saveLocal();
  }
  function gcalHInput(t, commit) { const c = gcalCfg(), n = Math.round(Number(t.value)); if (!gcalHOk(n)) return; c.h = n; gcalApplyH(!!commit); }
  const gcalIdOk = v => /^[A-Za-z0-9._#+\-]+@[A-Za-z0-9._\-]+$/.test(v) && v.length <= 200;
  const gcalColorOk = v => /^#[0-9a-fA-F]{6}$/.test(v);
  // 캘린더 목록: 내 계정(email)이 맨 앞, 나머지는 cals(옛 버전의 extra도 읽는다). 항목은 {id, color, name}.
  function gcalList(c) {
    const meta = {};
    for (const x of (c.cals || (c.extra || []).map(id => ({id})))) if (x && x.id) meta[x.id] = x;
    const ids = [c.email, ...Object.keys(meta).filter(id => id !== c.email)].filter(Boolean);
    return ids.map(id => ({id, color: (meta[id] || {}).color || '', name: (meta[id] || {}).name || ''}));
  }
  function gcalUrl(c) {
    const q = [];
    gcalList(c).slice(0, 12).forEach(x => { q.push('src=' + encodeURIComponent(x.id)); if (gcalColorOk(x.color)) q.push('color=' + encodeURIComponent(x.color)); });
    q.push('ctz=Asia%2FSeoul', 'hl=ko', 'mode=' + gcalModeOf(c), 'showTitle=0', 'showPrint=0', 'showTz=0');
    return 'https://calendar.google.com/calendar/embed?' + q.join('&');
  }
  // 한 줄에 하나: "캘린더ID [#색상] [이름]"
  const gcalLines = c => gcalList(c).map(x => [x.id, x.color, x.name].filter(Boolean).join(' ')).join('\n');
  function gcalParse(text) {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      const t = line.trim().split(/\s+/).filter(Boolean);
      if (!t.length) continue;
      const id = t.shift();
      if (!gcalIdOk(id)) return {bad: id};
      const ci = t.findIndex(gcalColorOk);
      const color = ci >= 0 ? t.splice(ci, 1)[0] : '';
      out.push({id, color: color.toLowerCase(), name: t.join(' ').slice(0, 30)});
    }
    return {list: out};
  }
  // ── 캘린더 고르기(v1.123): 이메일만 넣으면 구글이 기본 캘린더 하나만 보여 주므로, 확장 프로그램이 보이지 않는 탭에서 내 캘린더 목록을 읽어 왔다(읽기만).
  //    사용자가 목록에서 표시할 캘린더를 고르면 ID·이름·색이 저장된다. 확장이 없거나 예전 판이면 예전처럼 직접 적는다.
  const gcalPickState = () => (S.gcalPick = S.gcalPick || {busy: false, err: '', list: null, forEmail: '', acct: '', verified: true, email: null, text: null});
  const gcalHasBridge = () => document.documentElement.getAttribute('data-bwyfgw-gcal') === '1';
  const gcalHasListBridge = () => document.documentElement.getAttribute('data-bwyfgw-gcal-list') === '1';
  const GCAL_PICK_ERR = {
    login: '구글 캘린더에 로그인되어 있지 않습니다. 이 브라우저에서 구글 캘린더(calendar.google.com)에 로그인한 뒤 다시 눌러 주세요.',
    busy: '다른 구글 읽기가 진행 중입니다. 끝난 뒤 다시 눌러 주세요.',
    'no-extension': '확장 프로그램이 응답하지 않습니다. 확장 프로그램 페이지에서 GW 비서를 새로고침한 뒤 그룹웨어를 새로고침(F5) 해 주세요.',
    disconnected: '확장 프로그램과의 연결이 끊겼습니다. 그룹웨어를 새로고침(F5)한 뒤 다시 눌러 주세요.',
    timeout: '구글 캘린더를 읽는 데 시간이 너무 오래 걸렸습니다. 잠시 뒤 다시 눌러 주세요.',
    failed: '구글 캘린더 목록을 읽지 못했습니다. 잠시 뒤 다시 눌러 주세요.',
  };
  function gcalReadList(want) {
    return new Promise(resolve => {
      const id = 'gl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      let timer, finished = false, tentative = null;
      const done = r => { if (finished) return; finished = true; clearTimeout(timer); window.removeEventListener('message', on); resolve(r); };
      const on = ev => {
        const m = ev.data;
        if (ev.source !== window || !m || m.bwyfgw !== 'gcal-reply' || m.id !== id || m.type !== 'result') return;
        // 연결이 끊긴 옐 다리의 'no-extension'은 잠시 미루고, 새 다리의 답이 오면 그것을 쓴다.
        if (m.error === 'no-extension' && !tentative) { tentative = m; setTimeout(() => done(tentative), 600); return; }
        done(m);
      };
      window.addEventListener('message', on);
      timer = setTimeout(() => done({ok: false, error: 'timeout'}), 60000);
      window.postMessage({bwyfgw: 'gcal-list', id, want}, location.origin);
    });
  }
  // 이메일 칸을 벗어날 때(값이 바뀔 때) 목록을 자동으로 불러온다. 형식이 맞지 않으면 조용히 기다린다.
  function gcalEmailChanged(el) {
    if (gcalHasListBridge() && gcalIdOk(String(el.value || '').trim())) gcalLoad();
  }
  async function gcalLoad(emailArg) {
    const pk = gcalPickState();
    if (pk.busy) return;
    const typed = typeof emailArg === 'string' ? emailArg.trim() : (($('#gcalEmail') || {}).value ? $('#gcalEmail').value.trim() : '');
    if (!gcalIdOk(typed)) { toast('구글 이메일 형식이 맞지 않습니다.'); return; }
    const email = typed.toLowerCase(), c = gcalCfg();
    pk.email = typed; pk.text = ($('#gcalExtra') || {}).value != null ? $('#gcalExtra').value : pk.text;
    pk.err = ''; pk.busy = true; renderMain();
    const r = await gcalReadList(email);
    pk.busy = false;
    if (!r || !r.ok || !Array.isArray(r.calendars)) {
      pk.err = r && r.error === 'account' ? `구글에 로그인된 계정(${String(r.account || '').slice(0, 80)})이 입력한 이메일(${typed.slice(0, 80)})과 다릅니다. 구글 캘린더에서 ${typed.slice(0, 80)} 계정으로 로그인(첫 번째 계정)한 뒤 다시 눌러 주세요.` : (GCAL_PICK_ERR[r && r.error] || GCAL_PICK_ERR.failed);
      renderMain(); return;
    }
    // 이미 이 계정으로 설정해 둔 캘린더는 그대로 체크하고, 처음이면 구글 목록에 보이는 캘린더(숨긴 것·생일 제외)를 체크한다.
    const cur = new Set(String(c.email || '').toLowerCase() === email ? gcalList(c).map(x => x.id.toLowerCase()) : []);
    pk.list = r.calendars.map(x => {
      const lock = x.id.toLowerCase() === email, birthday = /@birthdays\.google\.com$/i.test(x.id);
      const on = lock || (cur.size ? cur.has(x.id.toLowerCase()) : !x.hidden && !birthday);
      return {id: x.id, name: x.name, color: gcalColorOk(x.color) ? x.color : '', hidden: !!x.hidden, lock, birthday, on};
    });
    pk.forEmail = email; pk.acct = r.account || ''; pk.verified = !!r.accountVerified;
    renderMain();
  }
  const gcalPickCount = pk => pk.list.filter(x => x.on).length;
  function gcalPickToggle(el) {
    const pk = gcalPickState(), x = pk.list && pk.list[Number(el.dataset.v)];
    if (!x || x.lock) return;
    x.on = !!el.checked;
    const n = $('#gcalPickCount'); if (n) n.textContent = `${gcalPickCount(pk)}개 선택`;
  }
  function gcalPickClear() {
    const pk = gcalPickState();
    if (pk.list) pk.text = pk.list.filter(x => x.on).map(x => [x.id, x.color, x.name].filter(Boolean).join(' ')).join('\n');
    pk.email = ($('#gcalEmail') || {}).value != null ? $('#gcalEmail').value : pk.email;
    pk.list = null; pk.err = ''; renderMain();
  }
  function gcalPickHtml(pk) {
    if (!gcalHasBridge()) return '<div class="muted u-fs-12px">이 화면에는 확장 프로그램이 연결되어 있지 않아 캘린더 목록을 자동으로 불러올 수 없습니다. 아래 칸에 캘린더 ID를 직접 적어 주세요.</div>';
    if (!gcalHasListBridge()) return '<div class="muted u-fs-12px">설치된 확장 프로그램이 예전 판이라 캘린더 목록 불러오기가 없습니다. 확장을 최신판으로 바꾸고 새로고침하면 목록에서 고를 수 있습니다. 지금은 아래 칸에 직접 적어 주세요.</div>';
    const btn = pk.busy ? '<button class="btn" disabled>구글에서 캘린더 읽는 중…</button>' : `<button class="btn" data-act="gcalLoad">${pk.list ? '목록 다시 불러오기' : '내 캘린더 불러오기'}</button>`;
    const err = pk.err ? `<div style="font-size:12px;color:var(--bad, #b42318)" role="alert"><b>${esc(pk.err)}</b></div>` : '';
    let body = '';
    if (pk.list) {
      const rows = pk.list.map((x, i) => {
        const note = x.lock ? '기본 캘린더(항상 포함)' : x.birthday ? '생일(표시되지 않을 수 있음)' : x.hidden ? '구글 목록에서 숨김' : '';
        return `<label style="display:flex;align-items:center;gap:8px;padding:4px 0;cursor:pointer"><input type="checkbox" data-act="gcalPickTog" data-v="${i}"${x.on ? ' checked' : ''}${x.lock ? ' disabled' : ''}><i style="width:12px;height:12px;border-radius:4px;display:inline-block;background:${x.color || '#9aa0a6'}"></i><span>${esc(x.name || x.id)}</span>${note ? `<span class="muted u-fs-12px">${esc(note)}</span>` : ''}</label>`;
      }).join('');
      body = `<div class="muted u-fs-12px">${esc(pk.forEmail)} 계정의 캘린더 ${pk.list.length}개를 읽었습니다. 이 화면에 표시할 캘린더를 고르세요(최대 12개). 색은 구글 캘린더와 같습니다. <b id="gcalPickCount">${gcalPickCount(pk)}개 선택</b></div>
        ${pk.verified ? '' : '<div class="muted u-fs-12px"><b>로그인된 구글 계정을 확인하지 못했습니다.</b> 입력한 이메일의 캘린더가 맞는지 확인해 주세요.</div>'}
        <div style="max-height:260px;overflow:auto;border:1px solid var(--line, #d0d5dd);border-radius:12px;padding:6px 12px">${rows}</div>
        <div><button class="btn sm" data-act="gcalPickClear">직접 입력으로 바꾸기</button></div>`;
    }
    return `<div class="u-d-flex u-flex-direction-column u-gap-8px"><div>${btn}</div>${err}${body}</div>`;
  }
  // 캘린더 ID를 직접 적는 칸. 목록 불러오기가 되는 확장에서는 접어 둔다(고르기가 기본).
  function gcalManual(textVal) {
    const ta = `<label class="u-d-flex u-flex-direction-column u-gap-3px u-fs-12px u-c-var-muted">캘린더 목록과 색 (한 줄에 하나: 캘린더ID 색상 이름)<textarea class="inp" id="gcalExtra" rows="9" style="font-family:inherit" placeholder="name@gmail.com #e7ba51 일상&#10;xxxx@group.calendar.google.com #489160 성장">${esc(textVal)}</textarea></label><div class="muted u-fs-12px">색상(#e7ba51 같은 6자리)과 이름은 생략해도 됩니다. 색은 구글 캘린더 화면의 색과 같게 적으면 원본처럼 구분됩니다. 캘린더 ID는 구글 캘린더 → 해당 캘린더 설정 → "캘린더 통합"에 있습니다.</div>`;
    return gcalHasListBridge() ? `<details><summary class="u-cursor-pointer u-fs-12px u-c-var-muted">캘린더 ID를 직접 입력하기(고급)</summary>${ta}</details>` : ta;
  }
  function vGcal() {
    if (!allowed('googleCalendar')) return pgh('일정·예약', '관리자 설정으로 꺼져 있습니다', '');
    const c = gcalCfg();
    const setup = !c.email || S.gcalEdit;
    if (setup) {
      const pk = gcalPickState();
      const emailVal = pk.email != null ? pk.email : (c.email || ''), textVal = pk.text != null ? pk.text : gcalLines(c);
      return `${pgh('일정·예약', '')}
      <div class="box" id="gcalSetup"><div style="display:flex;flex-direction:column;gap:10px;max-width:700px">
        <label class="u-d-flex u-flex-direction-column u-gap-3px u-fs-12px u-c-var-muted">내 구글 계정 이메일<input class="inp u-h-36px" id="gcalEmail" type="email" value="${esc(emailVal)}" placeholder="예) name@gmail.com"></label>
        ${gcalPickHtml(pk)}
        ${pk.list ? '' : gcalManual(textVal)}
        <div class="muted u-fs-12px">${gcalHasListBridge() ? '이메일을 적으면 구글에 있는 캘린더 목록이 자동으로 나타나고, 이 화면에 볼 것을 고를 수 있습니다(이메일만 저장하면 구글이 기본 캘린더 하나만 보여 줍니다). ' : ''}다른 PC에서 쓰던 설정 파일이 있으면 입력하지 말고 <button class="btn sm" data-act="setOpen" data-v="set-move">설정 가져오기</button>로 옮기세요. 이 브라우저에서 구글에 로그인되어 있어야 하며, 일정 내용은 GW 비서에 저장되지 않고 구글 화면이 그대로 표시됩니다.</div>
        <div class="acts"><button class="btn primary" data-act="gcalSave">저장하고 보기</button>${c.email ? '<button class="btn" data-act="gcalCancel">취소</button>' : ''}</div>
      </div></div>`;
    }
    if (gvNative()) return gvView(c);
    const list = gcalList(c), why = gvHasBridge() ? '' : '확장 프로그램이 예전 판이라 구글 원본 화면으로 보이고 있습니다. 확장을 최신판으로 바꾸면 캘린더 거르기·찾기·일정 상세를 쓸 수 있습니다.';
    const legend = list.filter(x => x.name || x.color).map(x => `<span style="display:inline-flex;align-items:center;gap:5px;margin:0 12px 4px 0"><i style="width:11px;height:11px;border-radius:4px;background:${gcalColorOk(x.color) ? x.color : '#9aa0a6'};display:inline-block"></i>${esc(x.name || x.id.replace(/@.*/, '').slice(0, 14))}</span>`).join('');
    const tools = `<div class="seg" role="group" aria-label="구글 일정 보기 방식">${GCAL_MODES.map(([k, n]) => `<button class="${gcalModeOf(c) === k ? 'on' : ''}" aria-pressed="${gcalModeOf(c) === k}" data-act="gcalMode" data-v="${k}">${n}</button>`).join('')}</div>
      <button class="btn sm primary" data-act="gcalNew">${ic('plus')}새 일정</button>
      <button class="btn sm" data-act="gcalOpen">구글 캘린더 열기</button>
      <button class="btn sm" data-act="gcalEdit">캘린더·색 설정</button>`;
    return `${pgh('일정·예약', esc(c.email) + (list.length > 1 ? ` 외 ${list.length - 1}개` : ''), tools)}
      ${legend ? `<div class="muted" style="font-size:13px;margin:2px 0 8px">${legend}</div>` : ''}
      ${why ? `<p class="muted gv-why">${why}</p>` : '<p class="gv-why"><button type="button" class="btn sm" data-act="gvEmbed" data-v="">비서 달력으로 보기</button></p>'}
      ${gcalSizeHtml(c)}
      <iframe id="gcalFrame" title="구글 캘린더, Google 계정 로그인 필요" aria-describedby="gcalHelp" src="${esc(gcalUrl(c))}" referrerpolicy="no-referrer" style="width:100%;height:${gcalHeightCss(c)};min-height:520px;border:1px solid var(--line, #d0d5dd);border-radius:12px;background:#fff"></iframe>
      <div id="gcalHelp" class="muted u-fs-12px u-mt-6px">일정이 안 보이고 로그인 화면이 나오면 "구글 캘린더 열기"로 로그인한 뒤 다시 들어오세요. <b>로그인했는데도 계속 안 보이면</b> 브라우저가 다른 사이트 쿠키를 막고 있는 것입니다. 주소창 왼쪽의 자물쇠(사이트 설정)에서 이 그룹웨어 주소에 "서드 파티 쿠키 허용"을 켜 주세요. 캘린더 등록은 그대로 남아 있습니다. 일정을 고치려면 "구글 캘린더 열기"를 누르세요.</div>`;
  }
  function gcalSave() {
    const email = ($('#gcalEmail') || {}).value ? $('#gcalEmail').value.trim() : '';
    if (!gcalIdOk(email)) { toast('구글 이메일 형식이 맞지 않습니다.'); return; }
    const c = gcalCfg(), pk = S.gcalPick;
    let list;
    if (pk && pk.list) {
      // 불러온 목록에서 고른 캘린더. 이메일을 바꾼 뒤에는 이전 계정의 목록이므로 쓰지 않는다.
      if (pk.forEmail !== email.toLowerCase()) { toast('이메일이 바뀌었습니다. [목록 다시 불러오기]를 눌러 주세요.'); return; }
      const old = new Map((c.cals || []).map(x => [x.id, x])), picked = pk.list.filter(x => x.on);
      if (picked.length > 12) { toast(`캘린더는 최대 12개까지 볼 수 있습니다. 지금 ${picked.length}개를 골랐습니다.`); return; }
      list = picked.map(x => { const o = old.get(x.id) || {}; return Object.assign({id: x.id, color: x.color || '', name: String(x.name || '').slice(0, 30)}, o.layer ? {layer: o.layer} : {}); });
    } else {
      const p = gcalParse(($('#gcalExtra') || {}).value);
      if (p.bad) { toast(`캘린더 ID 형식이 맞지 않습니다: ${p.bad.slice(0, 40)}`); return; }
      list = p.list;
    }
    const seen = new Set(), cals = [];
    for (const x of list) if (!seen.has(x.id)) { seen.add(x.id); cals.push(x); }
    c.email = email; c.cals = cals.slice(0, 12); delete c.extra; S.gcalPick = null;
    if (Array.isArray(c.off)) c.off = c.off.filter(id => c.cals.some(x => x.id === id));
    if (c.layers) { const ids = new Set(gcalList(c).map(x => x.id)); for (const k of Object.keys(c.layers)) if (!ids.has(c.layers[k])) delete c.layers[k]; }
    S.gcalEdit = false; saveLocal(); renderMain(); toast('구글 일정을 저장했습니다.');
  }
  // noopener를 주면 window.open은 탭이 열려도 항상 null을 돌려주므로, 연 뒤에 opener를 끊는다(막힘 여부를 정확히 알기 위해).
  const openExternalTab = url => { const w = window.open(url, '_blank'); if (w) { try { w.opener = null; } catch {} } return !!w; };
  const gcalOpenTab = url => { if (!openExternalTab(url)) toast('새 탭이 막혔습니다. 팝업 허용 후 다시 눌러 주세요.'); };
