// GW 비서 · overlays: palette, help, menus
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ---------- overlays: palette, help, menus ----------
  let palItems = [], palIndex = 0, lastOverlayFocus = null;
  // 대화창이 열리면 키보드 초점을 창 안으로 옮기고, 닫을 때 연 버튼으로 돌려준다(closeOverlay가 복원). 창이 직접 초점을 둔 경우는 건드리지 않는다.
  { const ovEl = $('#overlay'); if (ovEl && typeof MutationObserver === 'function') new MutationObserver(() => {
    if (!ovEl.firstElementChild) return;
    overlayDialogA11y(ovEl);
    if (!lastOverlayFocus && root.activeElement && !ovEl.contains(root.activeElement)) lastOverlayFocus = root.activeElement;
    setTimeout(() => { const dlg = ovEl.querySelector('[role=dialog]'); if (dlg && !dlg.contains(root.activeElement)) { dlg.tabIndex = -1; try { dlg.focus({preventScroll: true}); } catch {} } }, 60);
  }).observe(ovEl, {childList: true}); }
  // v1.166: 덮개의 모든 대화상자가 같은 계약을 갖게 한다. 열릴 때 aria-modal이 없으면 붙이고, 이름(aria-label·labelledby)이 없으면 창 안 제목(h2·h3·.ct·.mh)으로 정한다.
  function overlayDialogA11y(ovEl) {
    for (const dlg of ovEl.querySelectorAll('[role=dialog],[role=alertdialog]')) {
      if (!dlg.getAttribute('aria-modal')) dlg.setAttribute('aria-modal', 'true');
      if (!dlg.getAttribute('aria-label') && !dlg.getAttribute('aria-labelledby')) { const h = dlg.querySelector('h2,h3,.ct,.mh'), name = h ? String(h.textContent || '').replace(/\s+/g, ' ').trim() : ''; dlg.setAttribute('aria-label', name || '대화상자'); }
    }
  }
  const dispTitle = x => R.cleanTitle((x && x.title) || '');
  function openPalette(q = '') {
    lastOverlayFocus = root.activeElement;
    S.paletteOpen = true; S.menuOpen = ''; S.helpOpen = false;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg pal" data-stop="1" role="dialog" aria-modal="true" aria-label="명령 찾기"><input id="palq" aria-label="명령 찾기" placeholder="무엇을 할까요? 예) 결재, 사업 예산, 할 일" value="${esc(q)}" autocomplete="off"><div id="pallist" class="u-mt-8px"></div><div class="muted u-mt-6px">↑↓ 이동 · Enter 실행 · Esc 닫기</div></div></div>`;
    const inp = $('#palq');
    inp.focus(); inp.setSelectionRange(q.length, q.length);
    palRender(q);
  }
  function palCommands(q) {
    const cmds = [];
    const qq = q.trim();
    const add = (label, hint, run, extra = '', icon = 'play') => cmds.push({label, hint: '', run, icon, text: label + ' ' + hint + ' ' + extra}); // 정해진 명령은 설명문을 보이지 않고 찾는 글자에만 쓴다(이름이 곧 설명)
    const addShown = (label, hint, run, extra = '', icon = 'play') => { add(label, hint, run, extra, icon); cmds[cmds.length - 1].hint = hint; };
    const VIEW_WORDS = {bbs: '게시판 자료실 회의록 부서게시판 월간업무 행정자료 규정집 공지', docs: '기록물철 문서 찾기 부서 문서 기안 접수 발송 시행 공문 검색 재단 전체', today: '할 일 오늘 긴급 대시보드', approval: '배부 접수 결재 발송 열람 공문 문서유통', mail: '메일 답장 받은메일', search: '검색 찾기', board: '할 일 계획 보드', calendar: '일정 달력 기한', gcal: '구글 일정 캘린더 google calendar 내 일정', gsync: '구글 동기화 캘린더 올리기 등록 연동 근태 출장 시간외', budget: '예산 집행 결의 예실', attendance: '근태 연차 휴가 출근 퇴근', monitor: '업무 흐름 흐름 보고 부서 전체 실적 보고서 브리핑', report: '보고서 주간 월간 부서 보고 실적', settings: '설정 글자 테마 알림', notifications: '통합알림 알림 미확인', people: '조직 사람 직원 조직도 연락처', mytodo: '내 할 일 개인 todo', resource: '회의실 차량 자원 예약', overview: '실적 현황 업무 현황 차트 통계', briefing: '점검 브리핑 오늘 브리핑 결과보고 미상신', policy: '정책 국회 법률안 입법예고 청원 청소년 청년 여성 지역 돌봄 인공지능 공공데이터 복지 지원 서비스 법령 조례 인구 뉴스 동향 아동 보육 가족 다문화 장애 노인 세대 교육 진로 일자리 창업 건강 마음 안전 폭력 문화 여가 인권 주거 환경 기후 현장 시설 인증 프로그램 실태조사 행정동 경기도 시군 비교 보고서 근거 개조식 직접 입력'};
    const keysOn = S.settings.singleKeyShortcuts !== false, menuIds = R.navMenuModel(S.settings).ids;
    for (const v of VIEWS) {
      add(`${v.label}`, '화면으로 이동', () => go(v.id), VIEW_WORDS[v.id] || '', VIEW_ICON[v.id]);
      const no = menuIds.indexOf(v.id) + 1, g = Object.keys(R.NAV_GO).find(k => R.NAV_GO[k] === v.id);
      cmds[cmds.length - 1].key = no > 0 && no < 10 ? (keysOn ? String(no) : 'Alt ' + no) : (keysOn && g ? 'G ' + g.slice(3) : '');
    }
    const single = k => { if (keysOn) cmds[cmds.length - 1].key = k; };
    add('연속 처리 시작', '처리할 일을 하나씩', () => startFocus(), '처리 모드'); single('F');
    add('새로고침', '자료 다시 조회', () => refresh()); single('R');
    add('모집 선정 안내', '명단 선정 메일', () => HOME_ACTS.rcOpen(), '모집 신청 명단 선정 대기 참가자 교육 안내 메일 CSV', 'mail');
    add('새 메일 쓰기', '메일', () => openUrl(GW.links.compose('plain'), {title: '새 메일 쓰기'}), 'mail');
    for (const f of ((S.forms && S.forms.list) || []).filter(f => f.isStandalone !== false)) add(`새 기안: ${f.name}`, f.count ? `최근 6개월 ${f.count}번 사용` : '추천 양식', () => openUrl(f.url, {title: `새 기안: ${f.name}`}), '기안 결재작성 양식');
    add('전체 양식에서 기안', '결재작성', () => openUrl(GW.links.route(GW.routes.draft), {title: '결재작성'}), '기안 양식');
    add('근태신청', '출장·휴가·대체', () => openUrl(GW.links.route(GW.routes.attendanceRequest), {title: '근태신청'}), '휴가 출장');
    add('근태 지난달 보기', '근태·연차', () => { if (!go('attendance')) return; const p = R.kstNow(new Date()); const d = new Date(Date.UTC(p.y, p.m - 2, 1)); loadAttendance(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`); });
    for (const p of S.settings.budget) addShown(`예산 ${p.project} ${p.filter || ''}`, p.label || '예산 집행', () => { if (go('budget')) HOME_ACTS.bOpen({dataset: {p: p.project, f: p.filter || ''}}); });
    add('카드 사용내역', '예산 집행 · 결의 전 법인카드', () => { if (!go('budget')) return; S.budget.mode = 'card'; renderMain(); }, '법인카드 카드승인 승인내역 지출결의');
    add('업무 실적 초안(주간·월간)', '보고서', () => { if (go('report')) (root.querySelector('[data-act="dpOpen"][data-id="wkFrom"]') || $('#wkFrom'))?.focus(); }, '보고');
    add('오늘 브리핑 한글용 복사', '보고서', () => HOME_ACTS.richBrief());
    add('빠른 작업', '근태·예약·기안·메일 메뉴', () => openMenu('new', root.querySelector('[data-act=menuNew]')), '새로 만들기 기안 작성 신청');
    add('결과보고 작성', '내 계획서에서 이어서', () => openResultPlanPicker(), '결과 보고 기안');
    add('운영·참가계획 작성', '과거 계획서 서식', () => autoStartDraft('plan'), '계획 기안');
    add('지급·지출 문서', '지급 건의·물품·지출결의', () => openPaymentHub(), '지출 지급 결의 카드 이체');
    add('근태 신청 (구분 선택)', '근태신청', () => quickAttendanceApplication(''), '출장 휴가 시간외 휴일근무 연차 반차 외출 조퇴');
    add('출장 신청', '근태신청', () => quickAttendanceApplication('trip'), '관내 관외 출장');
    add('연차·반차 신청', '근태신청', () => quickAttendanceApplication('leave'), '휴가 대체');
    add('부재설정 열기', '내가 자리를 비울 때 대신 결재할 사람', () => openUrl(GW.links.route(GW.routes.absence), {title: '부재설정'}), '부재 대결 대리 결재 휴가');
    add('근무일대체 신청', '근태신청', () => quickAttendanceApplication('swap'), '휴일대체 휴일근무 대체휴가 대체휴무 근무변경');
    add('시간외·휴일근무 신청', '근태신청', () => quickAttendanceApplication('overtime'), '연장 야근');
    if (allowed('googleCalendar')) add('구글 일정', '내 Google 캘린더 보기', () => go('gcal'), '구글 캘린더 google calendar 내 일정 스케줄');
    add('차량 예약', '자원 예약', () => go('resource'), '관용차 자원 예약');
    if (allowed('aiConsole')) add('AI 업무 지시', '입력한 말로 질문·일 시키기', () => openCommandConsole(qq), 'ai 도우미 비서 명령 콘솔 지시 빠른 업무 실행');
    if (allowed('aiAssistant')) add('AI 연결 설정', 'Gemini · ChatGPT · Claude 키 관리', () => openAi(true), 'ai 설정 gemini chatgpt claude 인공지능 키');
    if (typeof recCommands === 'function') for (const c of recCommands()) add(c.label, '반복 작업', c.run, c.words, 'play');
    if (typeof favList === 'function') { for (const f of favList()) { add(`${f.name} 열기`, '즐겨찾기 웹서비스 바로가기', () => favGo(f.id), R.favHost(f.url), 'star'); cmds[cmds.length - 1].fav = f; } add('즐겨찾기 관리', '왼쪽 메뉴', () => favManage(), '추가 웹서비스 링크 바로가기 북마크'); }
    add('업데이트 내역', '버전', () => openChangelog(), '버전 변경');
    add('데이터 관리', '저장한 자료', () => openDataCenter(), '삭제 개인정보');
    add('진단', '오류·상태', () => openDiag(), '오류 문제');
    add('도움말', '사용법·용어', () => toggleHelp(true)); single('?');
    add('왼쪽 메뉴 순서·숨기기', '설정', () => navEditOpen(), '메뉴 편집 정렬 번호 단축키');
    add('글자 크게', '보기', () => fontStep(1)); add('글자 작게', '보기', () => fontStep(-1));
    add(S.settings.theme === 'dark' ? '밝은 테마' : '어두운 테마', '보기', () => toggleTheme()); single('Shift D');
    if (typeof settingsAdv === 'function' && settingsAdv() && typeof extConnSection === 'function' && extConnSection()) add('외부 연결(API·MCP) 설정', '설정', () => HOME_ACTS.setOpen(null, 'set-conn'));
    add('왼쪽 메뉴 고정으로 펴기', '보기', () => HOME_ACTS.navMini(null, 'open'));
    add('왼쪽 메뉴 작게 접기 (아이콘 막대)', '보기', () => HOME_ACTS.navMini(null, 'mini'));
    add('왼쪽 메뉴 위로 접기 (호버 펼침)', '보기', () => HOME_ACTS.navMini(null, 'hide'));
    for (const x of visibleActions().slice(0, 60)) { addShown(dispTitle(x), x.headline || x.kind, () => { if (go('today')) selectAction(x.key, {openDocument: true}); }, x.detail, {doc: 'doc', mail: 'mail', attendance: 'clock', notice: 'bell'}[x.type] || 'doc'); cmds[cmds.length - 1].work = isMine(x) ? 2 : 1; }
    if (/^[A-Za-z]\d{3}$/.test(qq)) add(`예산 ${qq.toUpperCase()} 조회`, '프로젝트 코드', () => { if (go('budget')) HOME_ACTS.bOpen({dataset: {p: qq.toUpperCase(), f: ''}}); });
    if (/[가-힣A-Za-z0-9]+-\d{2,}/.test(qq)) add(`문서번호 ${qq} 찾아 열기`, '결재문서', () => findAndOpenDocNo(qq, ''));
    if (qq.length >= 2) add(`통합검색: ${qq}`, 'Enter', () => { S.search.kw = qq; runSearch(); }, qq);
    return cmds;
  }
  const fuzzy = (text, q) => {
    if (!q) return 1;
    const t = text.toLowerCase(), k = q.toLowerCase().replace(/\s+/g, '');
    if (t.includes(q.toLowerCase())) return 100 - t.indexOf(q.toLowerCase());
    let i = 0, score = 0;
    for (const ch of k) { const j = t.indexOf(ch, i); if (j < 0) return 0; score += j === i ? 3 : 1; i = j + 1; }
    return score;
  };
  // 명령 찾기 창과 머리줄 검색이 같은 후보를 같은 순서로 보인다.
  function palMatch(q, max = 14) {
    const cmds = palCommands(q);
    const recent = S.settings.palRecent || [];
    let items = cmds.map(c => { const s = fuzzy(c.text, q.trim()); const ri = recent.indexOf(c.label); return {...c, s: s > 0 && ri >= 0 ? s + (q.trim() ? 8 : 50) - ri : (!q.trim() && c.work === 2 ? 20 : s)}; }).filter(c => c.s > 0).sort((a, b) => b.s - a.s).slice(0, max);
    if (q.trim().length >= 2 && !items.some(c => c.label.startsWith('통합검색'))) items.push(cmds.find(c => c.label.startsWith('통합검색')));
    items = items.filter(Boolean);
    // 같은 검색어로 내 할 일(끝낸 일 포함) 여섯 건까지 바로 열린다. 더 많은 결과·다른 자료는 '통합검색' 줄이 맡는다.
    const mine = q.trim().length >= 2 && typeof mineFind === 'function' ? mineFind(q.trim(), 6) : null;
    if (mine && mine.items.length) {
      const md = d => String(d || '').slice(5, 10).replace('-', '/');
      const si = items.findIndex(c => c.label.startsWith('통합검색'));
      items.splice(si + 1, 0, ...mine.items.map(x => ({label: x.title, hint: x.done ? `완료 업무${x.doneDate ? ' · ' + md(x.doneDate) : ''}` : `할 일${x.due ? ' · 기한 ' + md(x.due) : ''}`, icon: 'n-todo', work: 2, run: () => { if (typeof todoOpen === 'function') todoOpen(x.id); }})));
    }
    return items;
  }
  function palRender(q) {
    palItems = palMatch(q);
    palIndex = 0;
    $('#pallist').innerHTML = palItems.map((c, i) => `<div class="it ${i === palIndex ? 'on' : ''}" data-act="palRun" data-i="${i}">${c.fav && typeof favGlyph === 'function' ? favGlyph(c.fav) : ic(c.icon || 'play')}<span class="lb">${esc(c.label)}</span><span class="k">${c.key ? `<kbd>${esc(c.key)}</kbd>` : ''}${esc(c.hint)}</span></div>`).join('') || '<div class="muted">해당하는 명령이 없습니다.</div>';
  }
  function palExec(c) { closeOverlay(); if (!c) return; S.settings.palRecent = [c.label, ...(S.settings.palRecent || []).filter(l => l !== c.label)].slice(0, 6); saveLocal(); c.run(); }
  function paletteKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); palIndex = Math.max(0, Math.min(palItems.length - 1, palIndex + (e.key === 'ArrowDown' ? 1 : -1))); root.querySelectorAll('.pal .it').forEach((n, i) => n.classList.toggle('on', i === palIndex)); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (typeof usageNote === 'function' && palItems[palIndex]) usageNote('act', 'palRun'); palExec(palItems[palIndex]); } // 누름은 events.js 가 세고, 키보드는 여기서 센다
  }
  // 입력 대화상자: 값 배열(취소·Esc·바깥 클릭이면 null)을 돌려준다. Enter는 handleKey에서 #askOk로 연결
  // v1.214 머리줄 검색: 검색칸 하나에서 통합검색·명령·내 할 일을 함께 고른다. 첫 줄은 언제나 통합검색(맡기는 말이면 비서)이라 Enter의 뜻은 전과 같다.
  // 처리 창 등으로 머리줄이 잠겼을 때의 Ctrl+K는 전처럼 명령 찾기 창(openPalette)을 연다.
  let srchItems = [], srchIndex = 0, srchOwner = '';
  const srchIsOpen = () => { const p = $('#srchPop'); return !!p && !p.hidden; };
  function srchPlace() {
    const pop = $('#srchPop'), box = root.querySelector('header .srch');
    if (!pop || pop.hidden || !box) return;
    const hr = uiRect(wcEl), r = uiRect(box), w = Math.min(hr.width - 16, Math.max(r.width, 440));
    pop.style.width = w + 'px';
    pop.style.left = Math.max(8, Math.min(r.left - hr.left, hr.width - w - 8)) + 'px';
    pop.style.top = r.bottom - hr.top + 6 + 'px';
  }
  function srchPaint() {
    const pop = $('#srchPop'), inp = $('#gsearch');
    pop.querySelectorAll('.it').forEach((n, i) => { const on = i === srchIndex; n.classList.toggle('on', on); n.setAttribute('aria-selected', String(on)); if (on) n.scrollIntoView({block: 'nearest'}); });
    if (srchItems.length) inp.setAttribute('aria-activedescendant', 'srchIt' + srchIndex); else inp.removeAttribute('aria-activedescendant');
  }
  function srchOpen() {
    const pop = $('#srchPop'), inp = $('#gsearch');
    if (!pop || !inp) return;
    if (S.menuOpen) closeOverlay(); // 알림·내 카드·빠른 작업과 겹쳐 뜨지 않게
    srchOwner = currentKey;
    const q = inp.value.trim(), ask = !!q && R.looksLikeCommand(q) && allowed('aiConsole');
    // 묶음: 최근 검색(빈 칸일 때) · 화면·명령 · 할 일·문서. 보이는 순서와 ↑↓ 순서가 같게 한 배열로 잇는다(v1.272).
    const found = palMatch(q, q ? 6 : 8).filter(c => !c.label.startsWith('통합검색') && !(ask && c.label === 'AI 업무 지시'));
    const groups = [['', q ? [{label: ask ? `비서에게 맡기기: ${q}` : `통합검색: ${q}`, hint: 'Enter', icon: ask ? 'spark' : 'search', direct: true, run: () => srchSubmit(q)}] : []],
      ['최근 검색', q ? [] : srchRecent().map(k => ({label: k, hint: '', icon: 'hist', direct: true, recent: k, run: () => { inp.value = k; srchSubmit(k); }}))],
      ['화면·명령', found.filter(c => !c.work)], ['할 일·문서', found.filter(c => c.work)]].filter(g => g[1].length);
    srchItems = groups.flatMap(g => g[1]);
    srchIndex = 0;
    let i = -1;
    const row = c => { i++; return `<div class="it" id="srchIt${i}" role="option" aria-selected="false" data-act="srchRun" data-i="${i}">${c.fav && typeof favGlyph === 'function' ? favGlyph(c.fav) : ic(c.icon || 'play')}<span class="lb">${esc(c.label)}</span><span class="k">${c.key ? `<kbd>${esc(c.key)}</kbd>` : ''}${esc(c.hint)}</span>${c.recent ? `<span class="srch-x" data-act="srchForget" data-i="${i}" title="이 검색어 지우기 (Delete)" aria-hidden="true">${ic('x')}</span>` : ''}</div>`; };
    pop.innerHTML = groups.map(([name, list]) => `<div role="group"${name ? ` aria-label="${name}"` : ''}>${name ? `<div class="srch-cap" role="presentation">${name}${list[0].recent ? '<button type="button" class="srch-clear" tabindex="-1" data-act="srchForget" data-i="" title="모두 지우기 (Shift+Delete)">모두 지우기</button>' : ''}</div>` : ''}${list.map(row).join('')}</div>`).join('');
    pop.hidden = false; inp.setAttribute('aria-expanded', 'true');
    srchPlace(); srchPaint();
  }
  // 최근 검색어는 이 브라우저의 설정에만 두고, 설정 옮기기 파일에는 담지 않는다(settings-transfer.mjs 의 허용 목록에 없음).
  const srchRecent = () => (Array.isArray(S.settings.srchRecent) ? S.settings.srchRecent : []).filter(x => typeof x === 'string' && x).slice(0, 5);
  /** 검색어 하나를 지운다. i 가 비었으면 모두 지운다. */
  function srchForget(i) {
    const k = i === '' ? '' : (srchItems[Number(i)] || {}).recent;
    if (i !== '' && !k) return;
    S.settings.srchRecent = k ? srchRecent().filter(x => x !== k) : [];
    saveLocal(); srchOpen();
  }
  function srchClose() {
    const pop = $('#srchPop'), inp = $('#gsearch');
    if (!pop || pop.hidden) return;
    pop.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant');
  }
  // Ctrl+K · / : 머리줄 검색칸으로 간다. 갈 수 없는 상태(처리 창·대화상자가 열림)면 false.
  function srchFocus() {
    const inp = $('#gsearch');
    if (!inp || inp.closest('[inert]') || S.paletteOpen || S.helpOpen || !inp.getClientRects().length) return false;
    if (S.menuOpen) closeOverlay();
    inp.focus(); inp.select(); srchOpen();
    return true;
  }
  function srchSubmit(q) {
    const inp = $('#gsearch');
    inp.blur();
    if (R.looksLikeCommand(q) && allowed('aiConsole')) { inp.value = ''; go('home'); setTimeout(() => chatSend(q), 60); }
    else { if (q.length >= 2) { S.settings.srchRecent = R.recentAdd(srchRecent(), q); saveLocal(); } S.search.kw = q; runSearch(); }
  }
  function srchExec(c) {
    const inp = $('#gsearch');
    srchClose();
    if (!c) return;
    // 후보를 연 뒤 계정이 바뀌었거나 다른 탭에서 지운 검색어면 실행하지 않고 지금 것으로 다시 연다
    if (srchOwner !== currentKey || (c.recent && !srchRecent().includes(c.recent))) { srchOpen(); return; }
    if (c.direct) { c.run(); return; }
    inp.value = ''; inp.blur(); palExec(c);
  }
  // 검색칸에서 누른 키. 처리했으면 true.
  function srchKey(e, t) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!srchIsOpen()) srchOpen();
      else if (srchItems.length) { srchIndex = (srchIndex + (e.key === 'ArrowDown' ? 1 : -1) + srchItems.length) % srchItems.length; srchPaint(); }
      return true;
    }
    if (e.key === 'Delete' && !t.value && srchIsOpen() && (srchItems[srchIndex] || {}).recent) { e.preventDefault(); srchForget(e.shiftKey ? '' : srchIndex); return true; }
    if (e.key === 'Escape' && srchIsOpen()) { e.preventDefault(); srchClose(); return true; }
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = t.value.trim();
      if (typeof usageNote === 'function' && (q || srchIsOpen() && srchItems.length)) usageNote('act', 'srchRun'); // 횟수만 센다(검색어는 적지 않음)
      if (srchIsOpen()) srchExec(srchItems[srchIndex]); else if (q) srchSubmit(q);
      return true;
    }
    return false;
  }
  { const inp = $('#gsearch'), pop = $('#srchPop');
    inp.addEventListener('click', () => { if (!srchIsOpen()) srchOpen(); });
    inp.addEventListener('input', () => srchOpen());
    inp.addEventListener('blur', () => srchClose());
    pop.addEventListener('mousedown', e => e.preventDefault()); } // 후보를 누르는 동안 검색칸 초점이 빠져 목록이 먼저 닫히지 않게
  function askForm({title, desc = '', fields, okLabel = '확인'}) {
    return new Promise(res => {
      S.paletteOpen = true; S.menuOpen = ''; S.helpOpen = false;
      const ov = $('#overlay');
      ov.innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(560px,94vw);padding:22px 24px" role="dialog" aria-label="${esc(title)}"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><h2 style="margin:0 0 6px;font-size:16px">${esc(title)}</h2>${desc ? `<div class="muted u-mb-10px">${esc(desc)}</div>` : ''}${fields.map((f, i) => `<label style="display:flex;flex-direction:column;gap:4px;margin:10px 0 0;font-size:13px;color:var(--muted)">${esc(f.label)}<input class="inp" id="ask_${i}" type="${f.type || 'text'}" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off" style="height:40px;font-size:14px;color:var(--fg)"></label>`).join('')}<div class="acts u-jc-flex-end u-mt-16px"><button class="btn" id="askNo">취소</button><button class="btn primary" id="askOk">${esc(okLabel)}</button></div></div></div>`;
      let settled = false;
      const obs = new MutationObserver(() => { if (!ov.querySelector('#askOk') && !settled) { settled = true; obs.disconnect(); res(null); } });
      const done = v => { if (settled) return; settled = true; obs.disconnect(); closeOverlay(); res(v); };
      $('#askOk').addEventListener('click', () => done(fields.map((f, i) => (($('#ask_' + i) || {}).value || '').trim())));
      $('#askNo').addEventListener('click', () => done(null));
      obs.observe(ov, {childList: true});
      setTimeout(() => { const i = $('#ask_0'); if (i) { i.focus(); i.select(); } }, 30);
    });
  }
  async function askText(title, label, value = '', placeholder = '') { const v = await askForm({title, fields: [{label, value, placeholder}]}); return v ? v[0] : null; }
  const guideLink = cls => `<a class="btn${cls}" href="https://sysmetrix.github.io/groupware/guide.html" target="_blank" rel="noopener">${ic('ext')}화면으로 보는 안내서</a>`;
  function toggleHelp(force) {
    S.helpOpen = force === undefined ? !S.helpOpen : force; S.paletteOpen = false; S.menuOpen = '';
    if (!S.helpOpen) { closeOverlay(); return; }
    lastOverlayFocus = root.activeElement;
    const nm = id => esc((VIEWS.find(v => v.id === id) || {label: id}).label);
    // 묶음마다 '제목|키=설명|…' 한 줄(짧은 글자로 쪼개면 번들에서 압축되지 않는다). 키는 빈칸으로 나눈다.
    const keys = t => { const [h, ...l] = t.split('|'); return `<div><h3>${h}</h3>${l.map(x => { const [k, d] = x.split('='); return `<div class="help-key"><span class="k">${k.split(' ').map(y => `<kbd>${y}</kbd>`).join('')}</span><span>${d}</span></div>`; }).join('')}</div>`; };
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg gd help-dlg" data-stop="1" role="dialog" aria-label="사용법"><button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button><p class="gd-eye">GW 비서 사용법</p><h2>다섯 곳만 알면 됩니다</h2>
<div class="help-map"><div class="help-pic" aria-hidden="true"><i class="a">1</i><i class="b">2</i><i class="c">3</i><i class="d">4</i><div><i>5</i><s></s><s></s><s></s></div></div>
<ol><li><b>메뉴</b><span>누르거나 메뉴에 적힌 숫자 키</span></li><li><b>찾기·명령</b><span>메일·문서·할 일·사람 검색, 명령 실행</span></li><li><b>빠른 작업</b><span>근태·예약·기안 시작</span></li><li><b>내 이름</b><span>설정, 화면 밝기, 글자 크기, 사용법</span></li><li><b>목록</b><span>누르면 원문, 줄 오른쪽 메뉴에서 보류·숨기기</span></li></ol></div>
<div class="help-keygrid">${['이동|1–9=왼쪽 메뉴 열기|0=즐겨찾기(목록에서 1–9)|G=메일·구글 등으로(다음 글자)|Alt H=홈으로|[=왼쪽 메뉴 접기·펴기|↑ ↓=왼쪽 메뉴 안에서 이동', '목록에서|J K=이동|Enter=선택한 내용 열기|E=완료 표시|T=내 할 일로 추가|S=익일 재표시|X=목록에서 숨기기|F=연속 처리', '어디서나|Alt &#96;=GW 비서 열기·닫기|Ctrl K=명령 찾기|/=검색|Ctrl Z=마지막 동작 되돌리기|R=새로고침|Shift D=화면 밝기 전환|N=홈의 이름 가리기·보이기|Shift /=도움말 열기'].map(keys).join('')}</div>
<div class="gd-more"><p>메뉴 번호: ${R.navMenuModel(S.settings).ids.slice(0, 9).map((id, i) => `${i + 1} ${nm(id)}`).join(' · ')}</p><p>G 다음 글자: ${Object.entries(R.NAV_GO).filter(([, id]) => viewAvailable(id)).map(([k, id]) => `${k.slice(3)} ${nm(id)}`).join(' · ')}</p><p>단축키는 입력칸 밖에서 누릅니다. 한 글자 단축키를 꺼 두면 Alt+숫자만 됩니다. 메뉴 순서·숨기기는 메뉴 빈 곳을 오른쪽 클릭하거나 Ctrl+K에서 ‘메뉴 순서’를 찾습니다. 목록에서 문서를 열면 열람 기록이 남을 수 있습니다. 정책 동향은 주제·자료를 고르고 ‘담기’로 근거를 모읍니다. 개인 ToDo의 반복·기한은 줄을 눌러 편집합니다.</p></div>
<div class="gd-foot"><button class="btn ghost" data-act="govNotice">처음 안내 다시 보기</button>${guideLink(' primary')}</div></div></div>`;
  }
  // 글자 크기를 키우면 .wc 전체에 화면 배율(zoom)이 걸린다. 화면에서 잰 자리(getBoundingClientRect·clientX)는 화면 px이고
  // style에 넣는 값은 .wc 안 px이라, 자리를 잴 때는 아래 두 함수로 배율을 나눠 맞춘다.
  function uiZoom() { return (typeof wcEl === 'object' && wcEl && (wcEl.currentCSSZoom || Number(getComputedStyle(wcEl).zoom))) || 1; }
  function uiRect(el) { const z = uiZoom(), b = el.getBoundingClientRect(); return {left: b.left / z, top: b.top / z, right: b.right / z, bottom: b.bottom / z, width: b.width / z, height: b.height / z}; }
  // 누른 단추(anchor) 곁에 뜬 창을 놓는다. 실제 크기를 재서 화면 밖으로 나가지 않게 가두고, 아래가 좁으면 위로 뒤집고, 남는 높이만큼만 키운다.
  var uiPlaced; // applyLook(shell.js)이 조각을 다 읽기 전에도 부르므로 var
  function uiPlace(pop, anchor, {align = 'right', minLeft = 8, side = false} = {}) {
    if (!pop || !anchor || !anchor.getClientRects().length) return;
    uiPlaced = [pop, anchor, {align, minLeft, side}];
    const s = pop.style; Object.assign(s, {maxHeight: '', right: 'auto', bottom: 'auto', left: '0px', top: '0px'});
    const at = uiRect(anchor), v = uiRect(wcEl), w = pop.offsetWidth, h = pop.offsetHeight, cap = parseFloat(getComputedStyle(pop).maxHeight) || Infinity;
    if (side) { s.left = Math.round(at.right - v.left + 8) + 'px'; s.top = Math.round(Math.max(8, Math.min(at.top - v.top, v.height - Math.min(h, v.height - 16) - 8))) + 'px'; s.maxHeight = Math.min(cap, v.height - 16) + 'px'; return; } // 왼쪽 메뉴의 단추: 오른쪽 옆에 나란히
    const inView = y => Math.max(v.top, Math.min(y, v.bottom)), a = {left: at.left, right: at.right, top: inView(at.top), bottom: inView(at.bottom)}; // 단추가 스크롤 밖이어도 창은 화면 안
    let left = align === 'right' ? a.right - w : a.left;
    if (left < minLeft) left = a.left; else if (left + w > v.right - 8) left = a.right - w;
    s.left = Math.round(Math.max(8, Math.min(left, v.right - w - 8)) - v.left) + 'px';
    const below = v.bottom - a.bottom - 14, above = a.top - v.top - 14, up = h > below && above > below, room = up ? above : below;
    if (room < Math.min(h, 240)) { s.top = '8px'; s.maxHeight = Math.min(cap, v.height - 16) + 'px'; return; }
    if (up) { s.top = 'auto'; s.bottom = Math.round(v.bottom - a.top + 6) + 'px'; } else s.top = Math.round(a.bottom - v.top + 6) + 'px';
    s.maxHeight = Math.min(cap, room) + 'px';
  }
  // 창 크기나 글자 크기가 바뀌면(브라우저 옆 패널을 여닫는 경우 등) 떠 있는 창을 다시 놓는다.
  function uiReplace() { if (uiPlaced && uiPlaced[0].isConnected) uiPlace(...uiPlaced); }
  window.addEventListener('resize', () => { uiReplace(); if (srchIsOpen()) srchPlace(); }, typeof bootListenerOptions === 'function' ? bootListenerOptions() : false);
  // ⓘ 말풍선은 CSS로 단추 가운데 아래에 뜬다. 화면 끝의 단추는 뜨기 직전에 방향을 바꿔 잘리지 않게 한다(화면 코드가 정한 l·r은 들어갈 때 그대로 쓴다).
  function tipFit(e) {
    const el = e.target.closest && e.target.closest('.infotip');
    if (!el) return;
    const a = uiRect(el), v = uiRect(wcEl), box = getComputedStyle(el, '::after'), w = (parseFloat(box.width) || 330) + 24, h = (parseFloat(box.height) || 80) + 18, mid = a.left + a.width / 2;
    const own = el.dataset.side ?? (el.dataset.side = el.classList.contains('l') ? 'l' : el.classList.contains('r') ? 'r' : '');
    const fits = {'': mid - w / 2 >= v.left + 8 && mid + w / 2 <= v.right - 8, l: a.left - 10 + w <= v.right - 8, r: a.right + 10 - w >= v.left + 8};
    const side = fits[own] ? own : ['', 'l', 'r'].find(k => fits[k]) ?? own;
    el.classList.toggle('l', side === 'l'); el.classList.toggle('r', side === 'r');
    el.classList.toggle('up', a.bottom + h > v.bottom && a.top - h > v.top);
  }
  if (typeof root === 'object' && root && root.addEventListener) for (const type of ['pointerover', 'focusin']) root.addEventListener(type, tipFit);
  // 빠른 작업에서 자주 쓴 것 셋을 맨 위에 한 번 더 보인다. 아래 목록의 자리는 바꾸지 않는다(v1.272).
  const quickKey = el => el.dataset.act + ':' + (el.dataset.t || el.dataset.v || el.dataset.title || '');
  function quickUsed(el) { S.settings.quickUse = R.quickBump(S.settings.quickUse, quickKey(el)); saveLocal(); }
  function quickFreq(menu) {
    const all = [...menu.querySelectorAll('.new-action:not(.new-ai)')], top = R.quickTop(S.settings.quickUse, all.map(quickKey));
    if (!top.length) return;
    const box = document.createElement('div');
    box.className = 'new-freq'; box.innerHTML = '<div class="new-section">자주 쓴 작업</div><div class="new-grid"></div>';
    for (const k of top) { const b = all.find(x => quickKey(x) === k).cloneNode(true); b.classList.remove('new-sub'); box.lastElementChild.append(b); }
    menu.prepend(box);
  }
  async function openMenu(which, anchor) {
    if (S.menuOpen === which) { closeOverlay(); return; }
    // 메뉴 안에서 다시 여는 경우(글자 크기·화면 모드)는 처음 눌렀던 단추를 기억해 둔다. 안의 항목은 곧 사라지기 때문이다.
    const inMenu = !anchor && root.activeElement && root.activeElement.closest && root.activeElement.closest('#overlay');
    const keepAct = inMenu ? root.activeElement.dataset && root.activeElement.dataset.act : '';
    if (!inMenu) lastOverlayFocus = anchor || root.activeElement;
    S.menuOpen = which; S.paletteOpen = false; S.helpOpen = false;
    if (which === 'new') {
      const action = (type, label, icon, extra = '', cls = '') => `<button type="button" class="new-action${cls ? ' ' + cls : ''}" role="menuitem" data-act="${type}" ${extra}><span class="new-icon">${ic(icon)}</span><span class="new-label">${label}</span></button>`;
      $('#overlay').innerHTML = `<div class="menu new-menu" role="menu" data-stop="1" aria-label="빠른 작업">${allowed('aiConsole') ? action('openCmd','AI에게 말로 맡기기','spark','data-first="1"','new-ai') : ''}<div class="new-section">근태 및 예약</div><div class="new-grid">
        ${action('quickAtt','근태 등록','clock','data-t=""')}
        ${action('goResource','자원 예약','car')}
      </div><div class="new-section">전자결재</div><div class="new-grid">
        ${action('quickDraft','결과보고','report','data-t="result"')}
        ${action('quickDraft','운영·참가계획','doc','data-t="plan"')}
        ${action('quickDraft','물품매입품의','inbox','data-t="goods"')}
        ${action('openPay','지급·지출 문서','wallet')}
      </div><div class="new-foot"><div class="new-section">기타</div><div class="new-list">
        ${action('view','업무 실적 보고서','n-report','data-v="report"','new-sub')}
        ${action('openRec','반복 작업 기록기','play','','new-sub')}
        ${action('openUrl','전자결재 전체 양식','ext','data-url="'+esc(GW.links.route(GW.routes.draft))+'" data-title="결재작성"','new-sub')}
        ${action('openUrl','새 메일 쓰기','mail','data-url="'+esc(GW.links.compose('plain'))+'" data-title="새 메일 쓰기"','new-sub')}
      </div></div></div>`;
      quickFreq($('#overlay .new-menu'));
    } else if (which === 'fav') {
      if (typeof favMenuHtml !== 'function') { closeOverlay(); return; }
      $('#overlay').innerHTML = favMenuHtml();
      root.querySelectorAll('[data-act="favMenu"]').forEach(b => b.setAttribute('aria-expanded', 'true'));
      setTimeout(() => { if (S.menuOpen === 'fav') $('#overlay .fav-menu .mi')?.focus({preventScroll: true}); }, 0);
    } else if (which.startsWith('row:')) {
      const key = which.slice(4);
      const x = S.a.actions.find(a => a.key === key);
      if (!x) { closeOverlay(); return; }
      const k = esc(key);
      $('#overlay').innerHTML = `<div class="menu" data-stop="1" role="menu"><div class="mh" title="${esc(x.title)}">${esc(x.title)}</div>${isMine(x) && typeof doneOffered === 'function' && doneOffered(x) && !(typeof doneHas === 'function' && doneHas(x.key)) ? `<div class="mi" role="menuitem" data-act="rmDone" data-k="${k}">${ic('check')}완료</div>` : ''}${isMine(x) ? `<div class="mi" role="menuitem" data-act="rmSnooze" data-k="${k}">${ic('snooze')}익일 아침 재표시</div><div class="mi" role="menuitem" data-act="rmTodo" data-k="${k}">${ic('plus')}할 일 보드에 추가</div><div class="mi" role="menuitem" data-act="rmWindow" data-k="${k}">${ic('ext')}새 창으로 열기</div><div class="mi" role="menuitem" data-act="rmHide" data-k="${k}">${ic('eye')}이 화면에서 숨기기</div><div class="mi danger" role="menuitem" data-act="rmMute" data-k="${k}">${ic('x')}나와 상관없음…</div>` : `<div class="mi" role="menuitem" data-act="rmMine" data-k="${k}">${ic('star')}내 일로 지정…</div><div class="mi" role="menuitem" data-act="rmWindow" data-k="${k}">${ic('ext')}새 창으로 열기</div><div class="mi" role="menuitem" data-act="rmHide" data-k="${k}">${ic('eye')}이 화면에서 숨기기</div>`}</div>`;
    } else if (which === 'mailMove') {
      if (typeof mailMoveMenuHtml !== 'function' || !anchor) { closeOverlay(); return; }
      $('#overlay').innerHTML = mailMoveMenuHtml('', anchor);
    } else if (which.startsWith('mute:') || which.startsWith('mine:')) {
      const list = which.slice(0, 4), key = which.slice(5);
      const x = S.a.actions.find(a => a.key === key);
      if (!x) { closeOverlay(); return; }
      const who = senderOf(x), kindName = RULE_KIND[x.base] || x.kind;
      const head = list === 'mute' ? '나와 상관없음: 목록에서 빼기 (설정에서 되돌릴 수 있음)' : '내 처리할 일로 옮기기';
      $('#overlay').innerHTML = `<div class="menu" data-stop="1" style="right:auto;left:50%;top:30%;transform:translateX(-50%);min-width:360px"><div class="mh">${head}</div><div class="mi" data-act="relAdd" data-l="${list}" data-t="key" data-v="${esc(key)}" data-label="${esc(x.title.slice(0, 40))}">이 항목만 <span class="muted">${esc(x.title.slice(0, 28))}</span></div>${who ? `<div class="mi" data-act="relAdd" data-l="${list}" data-t="sender" data-v="${esc(who)}" data-label="보낸 곳: ${esc(who)}">보낸 곳이 ‘${esc(who)}’인 항목 모두</div>` : ''}${RULE_KIND[x.base] ? `<div class="mi" data-act="relAdd" data-l="${list}" data-t="kind" data-v="${esc(x.base)}" data-label="종류: ${esc(kindName)}">‘${esc(kindName)}’ 종류 모두</div>` : ''}<div class="mi muted" data-act="closeOverlay">취소</div></div>`;
    } else if (which === 'bell') {
      // v1.19.0: 종을 누르면 통합알림 미리보기 팝업. 안 읽은 알림을 먼저 보여 주고, 전체는 '통합알림 전체 보기'로 간다.
      NTF.popConfirm = false; $('#overlay').innerHTML = ntfPopHtml(); $('#bell')?.setAttribute('aria-expanded', 'true');
      ntfPopRefresh(false);
      setTimeout(() => { if (S.menuOpen === 'bell') ($('#overlay .ntf-pop .ntf-pi') || $('#overlay .ntf-pop button'))?.focus(); }, 0);
    } else if (which === 'acct') {
      const pr = (S.raw && S.raw.principal) || {};
      const nm = String(pr.name || '').trim() || '로그인 사용자';
      const role = [pr.position, pr.duty].map(x => String(x || '').trim()).filter(Boolean).join(' · ');
      const org = [pr.compName, pr.deptName].map(x => String(x || '').trim()).filter(Boolean).join(' · ');
      // v1.177: 내 카드는 홈·머리줄과 겹치던 칸(근태·연차·세션·동기화·ID)을 덜어 내고, 지금 할 일 한 줄·화면 모드·글자 크기·연결·바로가기를 둔다.
      const expired = S.error === 'SESSION' || !!(S.raw && S.raw.sessionExpired);
      const sessCls = expired ? 'err' : S.error ? 'warn' : 'ok';
      const sessTxt = expired ? '로그인 만료' : S.error ? '연결 오류' : '연결됨';
      const syncTxt = S.lastRefresh ? hhmm(S.lastRefresh) : '';
      const day0 = new Date(); day0.setHours(0, 0, 0, 0);
      const histN = typeof getActionHistory === 'function' ? (getActionHistory() || []).filter(x => x && x.at >= day0.getTime()).length : 0;
      const seg = (k, label, cur, opts) => `<div class="acct-seg" role="group" aria-label="${label}" data-k="${k}" style="--n:${opts.length};--i:${Math.max(0, opts.findIndex(o => o[0] === cur))}">${opts.map(([v, t, ico]) => `<button type="button" class="acct-opt" aria-pressed="${v === cur}" data-act="${k === 'theme' ? 'acctTheme' : 'acctFs'}" data-v="${v}">${ico ? ic(ico) : ''}${t}</button>`).join('')}</div>`;
      const fsName = {s: '작게', m: '보통', l: '크게', xl: '아주 크게'};
      const li = (act, v, icon, label, sub) => `<button type="button" class="acct-li" data-act="${act}"${v ? ` data-v="${v}"` : ''}>${ic(icon)}<span class="acct-lt">${label}</span>${sub ? `<span class="acct-ls">${sub}</span>` : ''}${ic('chev')}</button>`;
      $('#overlay').innerHTML = `<div class="menu acct-pop" role="dialog" aria-label="내 정보 및 접속 상태" data-stop="1">
        <div class="acct-hd"><span class="acct-av st-${sessCls}" role="img" aria-label="그룹웨어 ${sessTxt}" title="그룹웨어 ${sessTxt}">${esc(nm.slice(0, 1))}</span><div class="acct-id"><b>${esc(nm)}${role ? ` <span class="acct-role">${esc(role)}</span>` : ''}</b>${org ? `<div class="acct-org">${esc(org)}</div>` : ''}</div></div>
        ${expired || S.error ? `<div class="acct-band ${sessCls}" role="alert"><span>${expired ? '그룹웨어 로그인이 끝났습니다. 다시 불러와 로그인해 주세요.' : '그룹웨어 연결에 문제가 있습니다.'}</span><button type="button" class="acct-bb" data-act="relogin">${ic('refresh')}다시 불러오기</button></div>` : ''}
        <div class="acct-sec"><div class="acct-sl">화면 모드</div>${seg('theme', '화면 모드', S.settings.theme === 'dark' ? 'dark' : 'light', [['light', '밝게', 'sun'], ['dark', '어둡게', 'moon']])}</div>
        <div class="acct-sec"><div class="acct-sl">글자 크기 <span class="acct-sv" data-acct-fs>${fsName[S.settings.fontSize] || '보통'}</span></div>${seg('fs', '글자 크기', S.settings.fontSize || 'm', [['s', '작게'], ['m', '보통'], ['l', '크게'], ['xl', '아주 크게']])}</div>
        <div class="acct-list">${li('view', 'settings', 'gear', '설정')}${li('openHistory', '', 'hist', '자동화 작업 내역', histN ? '오늘 ' + histN + '건' : '')}${li('help', '', 'help', '사용법·단축키')}</div>
        <div class="acct-foot"><span>Esc 닫기 · ↑↓ 이동</span>${syncTxt ? `<span>동기화 ${esc(syncTxt)}</span>` : ''}</div>
      </div>`;
      $('#acct')?.setAttribute('aria-expanded', 'true');
      setTimeout(() => { if (S.menuOpen === 'acct') ($('#overlay .acct-pop button'))?.focus({preventScroll: true}); }, 0);
    } else if (which === 'teamDept') {
      $('#overlay').innerHTML = typeof teamDeptPopHtml === 'function' ? teamDeptPopHtml() : '';
      root.querySelectorAll('[data-act="teamDeptPop"]').forEach(b => b.setAttribute('aria-expanded', 'true'));
      setTimeout(() => { if (S.menuOpen === 'teamDept') ($('#overlay .dept-pop #deptPopQ, #overlay .dept-pop .dept-qbtn.on, #overlay .dept-pop .dept-qbtn'))?.focus({preventScroll: true}); }, 0);
    }
    // 단추 곁에 붙는 창은 모두 여기서 자리를 잡는다. 창 안에서 다시 그린 경우(글자 크기 등)는 처음 누른 단추를 쓴다.
    const at = anchor || (which === 'bell' ? $('#bell') : which === 'acct' ? $('#acct') : lastOverlayFocus), navW = wcEl.classList.contains('navhide') && !wcEl.classList.contains('nav-peek') && window.innerWidth > 900 ? 0 : (root.querySelector('nav')?.offsetWidth || 0);
    if (which !== 'new' && !/^(mute|mine):/.test(which) && at && at.closest) uiPlace($('#overlay .menu'), at, which === 'fav' && at.closest('#nav') ? {side: true} : which.startsWith('row:') || which === 'mailMove' ? {align: 'left', minLeft: navW + 8} : {minLeft: which === 'teamDept' ? navW + 8 : 8});
    $('#overlay').querySelectorAll('.mi[data-act]').forEach(el => { if (!el.hasAttribute('role')) el.setAttribute('role', 'button'); el.tabIndex = 0; });
    // v1.106.7: 새로 만들기·더 보기도 알림처럼 열면 첫 항목으로 초점이 가고(방향키로 이동, timers-keys), 단추에 열림 상태를 알린다.
    if (which === 'new') {
      root.querySelector('header [data-act=menuNew]')?.setAttribute('aria-expanded', 'true');
      const items = [...root.querySelectorAll('#overlay .menu [role=menuitem]')];
      (items.find(e => keepAct && e.dataset.act === keepAct) || items[0])?.focus({preventScroll: true});
    }
  }
  function askConfirm(title, message, okLabel = '확인', danger = false) {
    return new Promise(res => {
      S.paletteOpen = true; S.menuOpen = ''; S.helpOpen = false;
      const ov = $('#overlay');
      ov.innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg" data-stop="1" style="width:min(440px,92vw);padding:22px 24px" role="alertdialog" aria-label="${esc(title)}" aria-describedby="cfMsg"><h2 class="u-m-0-0-8px u-fs-16px">${esc(title)}</h2><p id="cfMsg" style="margin:0 0 16px;font-size:14px;line-height:1.6;white-space:pre-line">${esc(message)}</p><div class="acts u-jc-flex-end"><button class="btn" id="cfNo">취소</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cfOk">${esc(okLabel)}</button></div></div></div>`;
      let settled = false;
      const obs = new MutationObserver(() => { if (!ov.querySelector('#cfOk') && !settled) { settled = true; obs.disconnect(); res(false); } });
      const done = v => { if (settled) return; settled = true; obs.disconnect(); closeOverlay(); res(v); };
      $('#cfNo')?.addEventListener('click', () => done(false));
      $('#cfOk')?.addEventListener('click', () => done(true));
      obs.observe(ov, {childList: true});
      setTimeout(() => $('#cfNo')?.focus(), 20);
    });
  }
  // v1.51: 화면에서 누른 위험한 동작은 앱 확인창(동작 이름이 적힌 버튼, 취소에 먼저 포커스)으로 묻는다.
  // 덮개 창(데이터 관리·작업 내역) 안에서 누른 것은 그 창을 지우지 않도록 브라우저 확인창을 그대로 쓴다.
  async function confirmAct(el, title, message, okLabel = '확인', danger = false) {
    if ((el && typeof el.closest === 'function' && el.closest('#overlay')) || typeof askConfirm !== 'function') return confirm(message);
    return askConfirm(title, message, okLabel, danger);
  }
  // 창을 연 단추가 그사이 다시 그려졌으면 닫는 순간의 같은 단추로, 없으면 본문으로 초점을 돌린다
  function overlayReturn(el) {
    if (!el || el.isConnected || !el.dataset) return el;
    const same = [...root.querySelectorAll('#main [data-act]')].filter(x => x.dataset.act === el.dataset.act);
    return same.find(x => ['v', 'k', 's', 'e'].every(k => x.dataset[k] === el.dataset[k])) || $('#main');
  }
  function closeOverlay() {
    S.paletteOpen = false; S.helpOpen = false; S.menuOpen = ''; S.expSelectedCard = null; S.exp = null; $('#overlay').innerHTML = ''; $('#bell')?.setAttribute('aria-expanded', 'false'); $('#acct')?.setAttribute('aria-expanded', 'false'); root.querySelectorAll('header [data-act=menuNew]').forEach(b => b.setAttribute('aria-expanded', 'false')); root.querySelectorAll('[data-act="teamDeptPop"], [data-act="favMenu"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    lastOverlayFocus = overlayReturn(lastOverlayFocus);
    if (lastOverlayFocus && lastOverlayFocus.isConnected && typeof lastOverlayFocus.focus === 'function') { try { lastOverlayFocus.focus(); } catch {} }
    lastOverlayFocus = null;
  }
  // 덮개 가드: overlayMark()는 지금 창의 순번(비면 0), overlayLive(m)은 await 뒤에도 그 창 그대로인지(0이면 아직 빈지)
  let ovMarkSeq = 0;
  function overlayMark() { const el = $('#overlay')?.firstElementChild; if (!el) return 0; if (!el.dataset.ovMark) el.dataset.ovMark = String(++ovMarkSeq); return Number(el.dataset.ovMark); }
  function overlayLive(mark) { const el = $('#overlay')?.firstElementChild; return mark ? !!el && el.dataset.ovMark === String(mark) : !el; }
  // 같은 창이면 다시 그리고(html: 글자 또는 그리는 함수) 새 요소에 표식을 이어 준다. 연달아 기다린 쪽도 같은 창으로 본다.
  function overlayRedraw(mark, html) {
    if (!overlayLive(mark)) return false;
    const ov = $('#overlay');
    if (typeof html === 'function') html(); else ov.innerHTML = html;
    const el = ov.firstElementChild; if (el && mark) el.dataset.ovMark = String(mark);
    return true;
  }
  // 자동 입력 결과: 다른 창이 떠 있으면 덮지 않고 알림으로. rec(logActionRecord 결과)가 작업 내역에 저장되지 않았으면 false(결과 창을 그리게)
  function overlayYield(what, rec) {
    if (!$('#overlay')?.firstElementChild) return false;
    if (rec && typeof getActionHistory === 'function' && (getActionHistory()[0] || {}).id !== rec.id) return false;
    if (typeof toast === 'function') { toast(`${what} 결과는 자동화 작업 내역에 있습니다.`); root.querySelector('.toast')?.insertAdjacentHTML('beforeend', '<button data-act="openHistory">결과 보기</button>'); }
    return true;
  }
  // 자동 기입 진행 창. 그룹웨어에 입력하는 동안 초점을 뺏지 않게 대화상자(#overlay)와 따로 띄우고, 끝나면 같은 자리의 결과 창이 이어받는다.
  // plan: 할 단계 이름(순서대로), steps: 기입 코드가 끝난 단계를 넣는 배열. 끝난 것만 체크하고 퍼센트는 짐작하지 않는다.
  let progEl = null, progTimer = 0;
  function progShow(title, plan, steps) { try { progOpen(title, plan, steps); } catch { progEnd(); } } // 진행 창을 띄우지 못해도 기입은 그대로 한다
  function progOpen(title, plan, steps) {
    progEnd();
    const el = progEl = document.createElement('div'), push = steps.push;
    el.steps = steps;
    el.className = 'dlg fil';
    el.innerHTML = `<h2>${esc(title)}</h2><p class="muted" role="status"></p><ul class="fil-l"></ul>`;
    const draw = () => {
      const last = steps[steps.length - 1], at = plan.findLastIndex(n => steps.some(s => s.name === n)), names = [...new Set([...steps.map(s => s.name), ...plan.slice(at + 1)])];
      const cur = last && last.name === '중단' ? '' : last && last.name === '신청완료' && !last.ok ? last.name : plan[at + 1], list = el.querySelector('ul'); // 신청완료는 누른 뒤 결과를 확인할 때까지 진행 중이다
      const state = x => { const mine = steps.filter(s => s.name === x); return x === cur ? 'cur' : !mine.length ? '' : mine.every(s => s.ok) ? 'ok' : 'bad'; };
      list.innerHTML = names.map(x => `<li class="${esc(state(x))}${last && last.name === x ? ' new' : ''}">${x === cur ? '<span class="spin"></span>' : ic(state(x) === 'bad' ? 'alert' : state(x) ? 'check' : 'more')}${esc(x)}</li>`).join('');
      el.querySelector('p').textContent = `${names.filter(x => state(x) && x !== cur).length} / ${names.length}${cur ? ' · ' + cur : last && last.name === '중단' ? ' · 멈췄습니다' : ''}`;
      const c = list.querySelector('.cur'); if (c) list.scrollTop = c.offsetTop - list.clientHeight / 2;
    };
    Object.defineProperty(steps, 'push', {value: (...x) => { const n = push.apply(steps, x); try { draw(); } catch {} return n; }});
    wcEl.append(el); draw();
  }
  /** 진행 창을 치운다. 결과 창에 넣어 접히며 사라질 마지막 목록을 돌려준다. steps를 주면 그 기입이 띄운 창일 때만, ms를 주면 결과 창이 이어받지 않을 때만 그 뒤에 치운다. */
  function progEnd(steps, ms) {
    if (!progEl || steps && progEl.steps !== steps) return '';
    clearTimeout(progTimer);
    if (ms) { progTimer = setTimeout(() => progEnd(steps), ms); return ''; }
    const list = progEl.querySelector('ul'); progEl.remove(); progEl = null;
    return list ? `<div class="fil-o" aria-hidden="true">${list.outerHTML}</div>` : '';
  }
  // 결과 목록: 확인이 필요한 것과 사용자가 할 일이 적힌 것은 내용까지, 나머지 확인한 항목은 이름만 한 줄로 보인다(토글로 숨기지 않는다. 자세한 내용은 작업 내역에 있다).
  function fillSteps(steps) {
    const todo = s => !s.ok || /세요|못/.test(s.detail), li = s => `<li class="${s.ok ? todo(s) ? '' : 'ok' : 'bad'}">${ic(s.ok ? 'check' : 'alert')}<div><b>${esc(s.name)}</b><small>${esc(s.detail)}</small></div></li>`, ok = steps.filter(s => !todo(s)), safe = ok.find(s => s.name === '안전장치');
    return `${steps.some(todo) ? `<ul class="fil-l">${steps.filter(todo).sort((a, b) => !!a.ok - !!b.ok).map(li).join('')}</ul>` : ''}<p class="fil-n">${ok.length > (safe ? 1 : 0) ? `확인함: ${ok.filter(s => s !== safe).map(s => esc(s.name)).join(' · ')}<br>` : ''}${safe ? esc(safe.detail) : ''}</p>`;
  }
  // v1.177 내 카드: 고른 칸 표시만 옮기고(다시 그리지 않아 미끄러지는 움직임이 보인다) 값 글자를 맞춘다.
  function acctSegSync() {
    const pop = $('#overlay .acct-pop'); if (!pop) return;
    pop.querySelectorAll('.acct-seg').forEach(g => {
      const bs = [...g.querySelectorAll('.acct-opt')], cur = g.dataset.k === 'theme' ? (S.settings.theme === 'dark' ? 'dark' : 'light') : (S.settings.fontSize || 'm');
      const i = Math.max(0, bs.findIndex(b => b.dataset.v === cur));
      g.style.setProperty('--i', String(i)); bs.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    });
    const fl = pop.querySelector('[data-acct-fs]'); if (fl) fl.textContent = ({s: '작게', m: '보통', l: '크게', xl: '아주 크게'})[S.settings.fontSize] || '보통';
  }
  const fontStep = n => { const order = ['s', 'm', 'l', 'xl']; const i = Math.max(0, Math.min(3, order.indexOf(S.settings.fontSize) + n)); S.settings.fontSize = order[i]; saveLocal(); applyLook(); };
  const toggleTheme = () => { S.settings.theme = S.settings.theme === 'dark' ? 'light' : 'dark'; saveLocal(); applyLook(); };

  let docNoRequest = 0;
  async function findAndOpenDocNo(no, t, rowDate = '') {
    const request = ++docNoRequest, out = $('#docNoResult');
    const source = {sel: S.sel, view: S.view, url: S.pane.url, user: currentKey};
    const current = () => request === docNoRequest && S.sel === source.sel && S.view === source.view && S.pane.url === source.url && currentKey === source.user && (!out || $('#docNoResult') === out);
    if (out) out.innerHTML = '<p><span class="spin"></span> 문서를 찾는 중…</p>';
    try {
      const date = String(arguments.length >= 3 ? rowDate || '' : (source.sel?.type === 'ledger' ? source.sel.row?.date || '' : ''));
      const year = /^\d{4}/.test(date) ? date.slice(0, 4) : '';
      if (!year && (arguments.length >= 3 || source.sel?.type === 'ledger')) {
        const message = '결의 연도를 확인할 수 없어 문서를 자동으로 열지 않았습니다.';
        if (out) out.innerHTML = `<div class="box warn">${esc(message)}</div>`; else toast(message);
        return;
      }
      // 이미 읽어 둔 내 결재 목록에 같은 문서번호가 하나뿐이면 검색 없이 바로 연다
      const known = [...new Map([...Object.values((S.a && S.a.approval && S.a.approval.lists) || {}).flatMap(l => (l && l.docs) || []), ...Object.values(S.apMore || {}).flatMap(l => l || [])].filter(d => d && d.docId && d.url && String(d.docNo || '').trim() === String(no || '').trim() && (!year || String(d.date || '').slice(0, 4) === year)).map(d => [d.docId, d])).values()];
      if (known.length === 1 && openUrl(known[0].url, {title: known[0].title})) return;
      let p;
      try { p = await GW.docPreview({docNo: no, title: t, year}); }
      catch (e) { if (!year || !GW.approvalFallback) throw e; p = {found: false, reason: 'error'}; }
      if (!current()) return;
      if (p.found && p.url) {
        if (openUrl(p.url, {title: p.title})) return;
        if (out && current()) out.innerHTML = '<div class="box warn">문서를 열지 않았습니다.</div>';
      } else {
        const message = p.reason === 'ambiguous' ? '통합검색에 같은 문서번호가 여러 건 있습니다.' : p.reason === 'incomplete' ? '통합검색 결과가 불완전합니다.' : p.reason === 'error' ? '통합검색을 조회하지 못했습니다.' : p.found ? '검색된 문서의 열기 주소가 없습니다.' : '통합검색에서 정확한 문서번호를 찾지 못했습니다.';
        if (!year || !GW.approvalFallback) { if (out) out.innerHTML = `<div class="box warn">${esc(message)} 예실대비 원장과 원본 화면을 확인하세요.</div>`; else toast(message); return; }
        if (out) out.innerHTML = `<div class="box warn">${esc(message)} 부서문서함 등 결재함을 확인 중입니다…</div>`; else toast('부서문서함 등 결재함을 확인 중입니다…');
        const now = new Date(); const days = Math.max(92, Math.min(36500, Math.ceil((now.getTime() - Date.UTC(Number(year), 0, 1)) / 86400000) + 2));
        const fallback = await GW.approvalFallback({docNo: no, year, days});
        if (!current()) return;
        const coverage = Object.entries(fallback.coverage || {}).map(([k, v]) => `${k}: ${v.status} (${v.fetched || 0}건)`).join(' · ');
        const unique = [...new Map((fallback.candidates || []).filter(x => x.docId && x.url).map(x => [x.docId, x])).values()];
        const dept = unique.filter(x => x.kind === 'departmentDocs');
        if (fallback.coverage?.departmentDocs?.status === 'complete' && dept.length === 1 && unique.length === 1 && !dept[0].unread) { if (openUrl(dept[0].url, {title: dept[0].title})) return; }
        if (!out) { toast(unique.length ? '일치 후보가 있습니다. 결의 상세에서 확인하세요.' : '결재함에서 일치하는 문서를 찾지 못했습니다.'); return; }
        const candidates = unique.map(x => `<div class="box"><b>${esc(x.title || '제목 없음')}</b><div>${esc(x.docNo || '')} · ${esc(x.date || '')} · ${esc(x.drafter || '')}</div><button class="btn sm" data-act="openUrl" data-url="${esc(x.url)}" data-title="${esc(x.title || '')}" data-unread="${x.unread ? '1' : '0'}" data-what="결재문서">후보 원문 열기</button></div>`).join('');
        out.innerHTML = `<div class="box warn">${esc(message)} ${fallback.complete ? '결재함 검색 완료' : '결재함 일부만 확인됨'} · 계정 권한과 기간 내 결과입니다. 원장 내역은 위에 그대로 표시됩니다.<div class="muted">${esc(coverage)}</div>${unique.length ? '번호·연도가 일치하는 후보입니다. 직접 확인 후 여세요.' : '결재함에서 일치 후보를 찾지 못했습니다. 권한 또는 색인 문제일 수 있습니다.'}</div>${candidates}`;
      }
    } catch (err) { if (!current()) return; if (out) out.innerHTML = `<p class="err">${esc(err.message)}</p>`; else toast('문서 검색 실패: ' + err.message); }
  }
  // 문서번호가 아직 없는 결의(결재 중)는 제목으로 찾는다: 내 결재 목록에서 같은 제목이 하나면 바로 열고, 없으면 통합검색에서 제목이 같은 문서를 찾는다.
  async function findAndOpenDocByTitle(t, rowDate = '') {
    const request = ++docNoRequest, out = $('#docNoResult');
    const source = {sel: S.sel, view: S.view, url: S.pane.url, user: currentKey};
    const current = () => request === docNoRequest && S.sel === source.sel && S.view === source.view && S.pane.url === source.url && currentKey === source.user && (!out || $('#docNoResult') === out);
    const say = m => { if (!current()) return; if (out) out.innerHTML = `<div class="box warn">${esc(m)}</div>`; else toast(m); };
    const norm = s => String(s || '').replace(/\s/g, '');
    const want = norm(t);
    if (!want) { say('문서 제목을 확인할 수 없어 원본을 열지 않았습니다.'); return; }
    if (out) out.innerHTML = '<p><span class="spin"></span> 문서를 찾는 중…</p>';
    try {
      const pool = [];
      for (const l of Object.values((S.a && S.a.approval && S.a.approval.lists) || {})) for (const d of ((l && l.docs) || [])) pool.push(d);
      for (const l of Object.values(S.apMore || {})) for (const d of (l || [])) pool.push(d);
      let hits = [...new Map(pool.filter(d => d && d.docId && d.url && norm(d.title) === want).map(d => [d.docId, d])).values()];
      const day = String(rowDate || '').replace(/\D/g, '').slice(0, 8);
      if (hits.length > 1 && day) { const same = hits.filter(d => String(d.date || '').replace(/\D/g, '').slice(0, 8) === day); if (same.length) hits = same; }
      if (hits.length === 1) { if (openUrl(hits[0].url, {title: hits[0].title})) return; say('문서를 열지 않았습니다.'); return; }
      if (hits.length > 1) { say('같은 제목의 결재문서가 여러 건이라 자동으로 열지 않았습니다. 결재·메일의 내 상신문서에서 골라 주세요.'); return; }
      const year = /^\d{4}/.test(day) ? day.slice(0, 4) : '';
      const p = GW.docPreview ? await GW.docPreview({title: t, year}) : {found: false};
      if (!current()) return;
      if (p.found && p.url) { if (openUrl(p.url, {title: p.title})) return; say('문서를 열지 않았습니다.'); return; }
      say(p.reason === 'ambiguous' ? '같은 제목의 문서가 여러 건이라 자동으로 열지 않았습니다.' : '아직 문서번호가 없는 결재 중 문서라 원본을 찾지 못했습니다. 결재·메일의 내 상신문서에서 열어 주세요.');
    } catch (err) { if (!current()) return; say('문서 검색 실패: ' + (err && err.message ? err.message : '다시 시도해 주세요.')); }
  }


  // v1.13.0: 덮개 창(근태 준비·결과보고·확인 창 등)이 닫혀 포커스가 갈 곳을 잃으면, 창을 열기 직전에 있던 자리로 돌려놓는다.
  // v1.33.0: 모달(.dlg) Tab 포커스 트랩 및 드롭다운 메뉴([role="menu"]) 화살표 키 탐색을 지원한다.
  if (typeof $ === 'function' && typeof root === 'object' && root && root.addEventListener) {
    let lastOutside = null; const ovEl = $('#overlay');
    root.addEventListener('focusin', e => { const t = e.target; if (t && t.closest && !t.closest('#overlay')) lastOutside = t; }, true);
    if (ovEl) {
      ovEl.addEventListener('keydown', e => {
        if (e.key === 'Tab') {
          const dlg = ovEl.querySelector('.dlg');
          if (!dlg) return;
          const items = [...dlg.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el => el.offsetParent !== null);
          if (items.length < 2) return;
          const first = items[0], last = items[items.length - 1], cur = root.activeElement;
          if (e.shiftKey && (cur === first || !dlg.contains(cur))) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
          const menu = ovEl.querySelector('.menu[role="menu"]');
          if (!menu) return;
          const items = [...menu.querySelectorAll('[role="menuitem"]')];
          if (!items.length) return;
          e.preventDefault();
          const idx = items.indexOf(root.activeElement);
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : e.key === 'ArrowDown' ? (idx + 1 + items.length) % items.length : (idx - 1 + items.length) % items.length;
          items[next].focus();
        }
      });
      if (typeof MutationObserver === 'function') new MutationObserver(() => { if (ovEl.childElementCount) return; const a = root.activeElement; if ((!a || a === document.body || !a.isConnected) && lastOutside && lastOutside.isConnected) { try { lastOutside.focus({preventScroll: true}); } catch {} } }).observe(ovEl, {childList: true});
    }
  }
