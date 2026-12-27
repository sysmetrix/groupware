// GW 비서 · 보고서
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 보고서 · 오늘 브리핑 -----
  function vReport() {
    const w = reportState(), range = w.range;
    const draft = !!S.weekly.trim();
    const saved = S.storageError ? '저장 실패 · 내용을 복사하세요' : draft ? '이 브라우저에 저장됨' : '작성 전';
    const yr = typeof R.kstNow === 'function' && R.kstNow(new Date()).m <= 2 ? ['lastyear', '지난해'] : ['year', '올해']; // 1·2월에는 지난 한 해 실적을 쓴다
    const btn = (act, label, disabled = false, cls = '') => `<button type="button" class="btn sm ${cls}" data-act="${act}" ${disabled ? 'disabled' : ''}>${label}</button>`;
    const presets = [['week','이번 주'],['last','지난주'],['recent','최근 7일'],['month','이번 달'],['lastmonth','지난달'],yr];
    const presetBar = typeof segBar === 'function' ? segBar('조회 기간', 'wkPreset', presets, w.preset) : `<div class="acts">${presets.map(([v,t])=>`<button type="button" class="btn sm" data-act="wkPreset" data-v="${v}" aria-pressed="${w.preset === v}">${t}</button>`).join('')}</div>`;
    return `${pgh('보고')}
<div class="rp-single"><section class="rp-sec" aria-labelledby="rpWeeklyTitle">
  <div class="rp-h"><h2 id="rpWeeklyTitle">업무 실적 초안</h2><p>그룹웨어 상신·접수 자료 기준입니다. 그룹웨어에는 제출되지 않습니다.</p></div>
  <div class="rp-range"><div class="rp-row"><h3>조회 기간</h3>${presetBar}</div>
  <div class="rp-dates">${[['wkFrom',range.from,'시작일',{maxOf:'wkTo'}],['wkTo',range.to,'종료일',{minOf:'wkFrom'}]].map(([id,d,label,opt])=>`<div class="rp-date"><span class="muted">${label}</span>${typeof dateField === 'function' ? dateField(id,d,label,opt) : `<input type="date" id="${id}" value="${esc(d)}" aria-label="${label}">`}</div>`).join('')}<button type="button" class="btn primary" data-act="mkWeekly" ${w.busy ? 'disabled' : ''}>${w.busy ? '조회 중…' : '이 기간으로 초안 만들기'}</button></div><p id="wkStatus" class="muted" role="status">${esc(w.note)}</p></div>
  <div class="rp-editor"><div class="rp-row"><h3><label for="weekly">초안 편집</label></h3><span class="rp-save" id="wkSaved" role="status" data-error="${!!S.storageError}">${saved}</span></div><p id="wkPeriod" class="rp-period${typeof reportPeriodNote === 'function' && /조회 기간과 다름|지난 초안/.test(reportPeriodNote(S.weekly, range)) ? ' stale' : ''}" role="status">${esc(typeof reportPeriodNote === 'function' ? reportPeriodNote(S.weekly, range) : '')}</p>
  <textarea id="weekly" aria-label="업무 실적 초안 편집" aria-describedby="wkPeriod" rows="15" spellcheck="false" placeholder="기간을 골라 초안을 만들거나 직접 작성하세요.">${esc(S.weekly)}</textarea>
  <div class="acts rp-dl-bar">${btn('richWeekly','초안 복사',!draft,'primary')}${btn('dlWeeklyHwpx',`${ic('down')}한글(HWPX)`,!draft)}${btn('dlWeeklyXlsx',`${ic('down')}엑셀(XLSX)`,!draft)}${btn('dlWeeklyHtml',`${ic('down')}HTML 저장`,!draft)}${btn('dlWeekly','TXT 저장',!draft)}${store.get('weeklyRecovery', null)?.text?.trim() ? btn('recoverWeekly','이전 초안 복구') : ''}</div></div></section></div>`;
  }
  function vBriefing() {
    const btn = (act, label, cls = '') => `<button type="button" class="btn sm ${cls}" data-act="${act}">${label}</button>`;
    return `${pgh('보고')}
<section class="rp-sec rp-brief rp-brief-full" aria-labelledby="rpBriefTitle">
  <div class="rp-h"><h2 id="rpBriefTitle">오늘 브리핑</h2><p>${esc(briefCoverage('최근 조회 목록'))}</p></div>
  <div class="acts rp-dl-bar">${btn('richBrief', '브리핑 요약 복사', 'primary')}${btn('dlBriefHwpx', `${ic('down')}한글(HWPX)`)}${btn('dlBriefXlsx', `${ic('down')}엑셀(XLSX)`)}${btn('dlBrief', `${ic('down')}HTML 저장`)}${btn('printBrief', '인쇄·PDF')}${btn('csvQueue', '할 일 목록 CSV')}</div>
  <div class="rp-preview rp-preview-full">${briefFrame()}</div>
</section>`;
  }
  const briefFrame = () => '<iframe id="briefFrame" class="rp-frame" title="상세 브리핑" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>';
  function renderBriefFrame() {
    const f = $('#briefFrame');
    if (!f) return;
    const cs = getComputedStyle(wcEl), vars = ['card','fg','muted','line','accent','hi','md','ok'].map(n => '--' + n + ':' + cs.getPropertyValue('--' + n).trim()).join(';');
    // 본문 길이만큼 틀을 늘려 화면 안에 또 하나의 스크롤이 생기지 않게 한다. 창 너비가 바뀌면 다시 잰다.
    f.onload = () => {
      const b = f.contentDocument && f.contentDocument.body; if (!b) return;
      const fit = () => { const h = Math.ceil(b.getBoundingClientRect().height) + 24 + 'px'; if (f.isConnected && f.style.height !== h) f.style.height = h; };
      fit(); f.contentWindow.addEventListener('resize', fit); f.contentDocument.fonts?.ready?.then(fit);
    };
    f.srcdoc = briefExportHtml().replace('</head>', `<style>:root{${vars};--bg:var(--card);color-scheme:${wcEl.classList.contains('dark') ? 'dark' : 'light'}}main{max-width:none;padding:12px;overflow:auto}body{margin:0}h1,h1+p.muted{display:none}</style></head>`);
  }
  const weeklyHtml = text => `<div style="font-family:'함초롬바탕','맑은 고딕',serif;font-size:11pt;line-height:1.7">${text.split('\n').map(l => l.startsWith('□') ? `<p><b>${esc(l)}</b></p>` : l.startsWith('○') ? `<p style="margin-left:10pt"><b>${esc(l)}</b></p>` : l.startsWith('  -') ? `<p style="margin-left:24pt">${esc(l.trim())}</p>` : l.startsWith('※') ? `<p style="color:#666;font-size:9pt">${esc(l)}</p>` : l ? `<p>${esc(l)}</p>` : '').join('')}</div>`;
  function reportCollectedAt(value) {
    const ms = value ? new Date(value).getTime() : NaN;
    return Number.isFinite(ms) ? new Date(ms + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ') + ' KST' : '확인 불가';
  }
  function weeklyExportText() {
    const text = S.weekly;
    const period = typeof R.weeklyDraftPeriod === 'function' ? R.weeklyDraftPeriod(text) : null;
    return [
      !/^\[보고 기간:/m.test(text) && `[보고 기간: ${period?.full || period?.label || '확인 불가'}]`,
      !/^\[자료 조회 기준:/m.test(text) && '[자료 조회 기준: 확인 불가]',
      !/^\[자료 범위:/m.test(text) && '[자료 범위: 확인 불가 · 원본과 대조 필요]',
      text,
    ].filter(Boolean).join('\n');
  }
  function briefCoverage(scope) {
    const a = S.a, failed = (a.failed || []).map(f => f.name).filter(Boolean);
    const missing = a.sessionExpired || (a.failed || []).length || a.status?.some(x => !x.ok);
    return `자료 조회 기준: ${reportCollectedAt(a.collectedAt)} · ${scope} · ${missing ? `일부 자료 미조회${failed.length ? ': ' + failed.join(', ') : ''}${a.sessionExpired ? ' (로그인 필요)' : ''} — 미조회는 0건이 아닙니다.` : '그룹웨어에서 수집된 목록 기준이며 원본 전체가 아닙니다.'}`;
  }
  // 브리핑은 홈·할 일과 같은 일만 센다: 완료·숨김·미룬 일은 빼고 건수도 다시 센다.
  function briefData() {
    const a = S.a, st = x => (typeof stateOf === 'function' ? stateOf(x) : x.state);
    if (typeof isHidden !== 'function' || !Array.isArray(a?.actions)) return a;
    const actions = a.actions.filter(x => (!isHidden(x.key) || resurfaced(x.key)) && !isSnoozed(x.key)), mine = actions.filter(x => x.scope !== 'ref'), doing = mine.filter(x => st(x) !== 'wait'), n = (...k) => mine.filter(x => k.includes(st(x))).length;
    const byArea = Object.fromEntries(Object.keys(a.summary?.mine?.byArea || {}).map(k => [k, doing.filter(x => x.area === k).length]));
    const kept = new Set(actions.map(x => x.key)), gone = new Set(a.actions.filter(x => !kept.has(x.key)).map(x => x.key));
    return {...a, actions, deadlines: (a.deadlines || []).filter(x => !gone.has(x.key)), summary: {...a.summary, ref: actions.length - mine.length, mine: {...a.summary?.mine, total: doing.length, urgent: n('overdue', 'urgent'), todo: n('todo'), check: n('check'), confirm: n('confirm'), wait: n('wait'), byArea}}};
  }
  const briefMine = a => (Array.isArray(a?.actions) ? a.actions.filter(x => isMine(x) && stateOf(x) !== 'wait') : []); // 표의 줄도 위 건수와 같은 일만(할 일 화면의 '완료 보기'를 따르지 않는다)
  const briefExportHtml = () => R.renderHtml(briefData()).replace('<h1>그룹웨어 업무 브리핑</h1>', title => `${title}<p class="muted">${esc(briefCoverage('브리핑 조회 자료 · 최근 목록 및 표시 한도 적용'))}</p>`);
  const briefExportText = () => briefCoverage('브리핑 조회 자료 · 요약 및 표시 한도 적용') + '\n\n' + R.renderMarkdown(briefData());
  const weeklyExportDocumentHtml = text => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>업무 실적 보고서</title><style>body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;max-width:860px;margin:32px auto;padding:0 20px;color:#111;line-height:1.7}h1{font-size:20px;margin:0 0 12px;border-bottom:2px solid #222;padding-bottom:8px}</style></head><body><h1>업무 실적 보고서</h1>${weeklyHtml(text)}</body></html>`;
  function weeklyExportTable() {
    const text = weeklyExportText();
    const period = typeof R.weeklyDraftPeriod === 'function' ? R.weeklyDraftPeriod(text) : null;
    const sub = [], rows = [];
    for (const raw of text.split('\n')) {
      const l = raw.trim();
      if (!l) continue;
      if (/^\[.+\]$/.test(l)) { sub.push(l.slice(1, -1)); continue; }
      const kind = l.startsWith('□') ? '주요 영역' : l.startsWith('○') ? '세부 과업' : l.startsWith('-') ? '실적 내용' : l.startsWith('※') ? '참고' : '내용';
      rows.push([kind, l]);
    }
    return {
      title: `업무 실적 보고서${period?.label ? ' (' + (period.full || period.label) + ')' : ''}`,
      sub: sub.length ? sub : ['GW 비서에서 내려받음'],
      head: ['구분', '보고 내용'],
      rows: rows.length ? rows : [['내용', text.trim() || '(내용 없음)']],
      widths: [16, 78],
      center: [0],
      sheet: '업무 실적 보고서',
    };
  }
  function briefExportTable() {
    const a = briefData(), m = a.summary?.mine || {}, visible = briefMine(a);
    const rows = visible.map(x => [
      STATE_NAME[stateOf(x)] || '확인',
      x.title || '',
      x.headline || x.kind || '',
      x.deadline ? x.deadline.date.slice(5) + ' ' + ddayText(x.deadline.dday) : '',
    ]);
    return {
      title: `그룹웨어 업무 브리핑 (${today()})`,
      sub: [
        briefCoverage(`내 업무 ${visible.length}건 기준`),
        `처리·확인 ${m.total ?? visible.length}건 (급함 ${m.urgent ?? 0} · 할 일 ${m.todo ?? 0} · 확인 ${m.check ?? 0}) · 참고 ${a.summary?.ref ?? 0}건 · 남은 연차 ${fmtDays(a.summary?.leaveRemaining)}`,
      ],
      head: ['구분', '제목 · 내용', '해야 할 일', '기한'],
      rows: rows.length ? rows : [['안내', '오늘 처리할 업무가 없습니다.', '', '']],
      widths: [12, 46, 22, 14],
      center: [0, 3],
      sheet: '오늘 브리핑',
    };
  }
  const briefHtml = () => {
    const a = briefData(), m = a.summary.mine || {}, visible = briefMine(a);
    const rows = visible.slice(0, 30).map(x => `<tr><td>${STATE_NAME[stateOf(x)]}</td><td>${esc(x.title)}</td><td>${esc(x.headline || x.kind)}</td><td>${esc(x.deadline ? x.deadline.date.slice(5) + ' ' + ddayText(x.deadline.dday) : '')}</td></tr>`).join('');
    return `<p><b>그룹웨어 업무 브리핑 요약</b></p><p>${esc(briefCoverage(`현재 화면의 내 업무 ${visible.length}건 중 ${Math.min(30, visible.length)}건 표시`))}</p><p>내 처리할 일 ${m.total ?? visible.length}건(급함 ${m.urgent ?? 0} · 할 일 ${m.todo ?? 0} · 확인 ${m.check ?? 0}), 참고 ${a.summary.ref ?? 0}건, 남은 연차 ${fmtDays(a.summary.leaveRemaining)}</p><table border="1" cellspacing="0" cellpadding="4" class="u-border-collapse-collapse u-fs-10pt"><tr><th>구분</th><th>내용</th><th>해야 할 일</th><th>기한</th></tr>${rows}</table>`;
  };

  // ----- 설정 (바꾸는 즉시 자동 저장) -----
  // 모두에게는 기본 설정만 보이고, 상세 설정은 연 사람에게만 보인다(settings.setAdv, 계정·PC별. 설정 파일로는 옮기지 않는다).
  // 다른 화면의 단추로 상세 구역을 바로 열면 그 방문 동안만 보인다(settingsAdvOnce).
  // 연 계정을 적어 두어, 화면을 그대로 둔 채 계정이 바뀌어도 다음 사람에게 이어지지 않는다.
  let settingsAdvOnce = '';
  const settingsAdv = () => S.settings.setAdv === true || settingsAdvOnce === currentKey;
  let titleClicks = [];
  function settingsTitleClick() {
    if (settingsAdv()) return;
    const now = Date.now();
    titleClicks = [...titleClicks.filter(c => c.key === currentKey && now - c.at < 3000), {key: currentKey, at: now}];
    if (titleClicks.length >= 5) settingsAdvSet(true);
  }
  function settingsAdvSet(on) {
    titleClicks = []; settingsAdvOnce = ''; settingsPane = 'set-basic'; S.settings.setAdv = on;
    const saved = saveLocal(); renderMain();
    const m = $('#main'); if (m) m.scrollTop = 0;
    toast(!saved ? '이번에만 바뀌었습니다. 저장하지 못해 다음에는 이전 상태로 열립니다.' : on ? '상세 설정을 열었습니다.' : '상세 설정을 닫았습니다. 바꿔 둔 설정은 그대로 적용됩니다.');
  }
  // 다른 메뉴에서 설정으로 들어올 때마다 기본 구역부터 보인다.
  function settingsEnter() { settingsAdvOnce = ''; settingsPane = 'set-basic'; }
  // 설정 찾기에서 함께 알아듣는 다른 말
  const SET_ALIAS = {'글자 크기': '폰트 글씨 확대', '글꼴': '폰트 서체 노토 프리텐다드 코펍 KoPub', '화면 색': '테마 다크 라이트 모드 어두운 밝은', '처음 열 화면': '시작 화면 첫 화면', '근무 시간': '출근 퇴근 시각', '근태 일정 표시 부서': '근태 부서 전체 타부서 다른부서 달력 홈', '급한 일 알림': '바탕화면 푸시 권한', '내가 맡은 문서 업무': '문서 처리 담당', '내 긴급 키워드': '급함 단어', '홈에 보일 구역': '홈 화면 카드 숨기기', '화면 밀도': '간격 줄 간격', '자동 새로고침': '갱신 주기', '받은메일 읽는 수': '메일 개수 이메일', '키보드 단축키': '핫키', '자동 업데이트': '버전 최신', '예산 관심 사업': '즐겨찾기', 'AI 연결': '키 제미나이 클로드 챗지피티', '설정 전용 파일': '백업 이전', '저장 내용': '용량 캐시', '관리·진단': '버전 오류 로그', '이 브라우저의 내 자료 삭제': '초기화 비우기'};
  function vSettings() {
    const st = S.settings;
    const hasMini = !!LS.get('bwyfgw:wc:src') || !!window.BWYFGW_POLICY || !!document.documentElement.dataset.bwyfgwExt;
    const adv = settingsAdv();
    // 알림은 켰는데 브라우저가 허용하지 않은 때만 까닭을 알린다.
    const permNote = !st.notify ? '' : !('Notification' in window) ? '이 브라우저는 바탕화면 알림을 지원하지 않습니다.' : Notification.permission === 'denied' ? '브라우저가 알림을 막고 있습니다. 주소창 왼쪽 아이콘에서 이 사이트의 알림을 허용해 주세요.' : Notification.permission === 'default' ? '아직 브라우저에서 알림을 허용하지 않았습니다. 껐다가 다시 켜면 허용 창이 나옵니다.' : '';
    const r = rel();
    const roleN = k => { const l = S.raw && S.raw.data && S.raw.data.approval && S.raw.data.approval.lists && S.raw.data.approval.lists[k]; return l && !l.error && Array.isArray(l.docs) ? ` · ${l.docs.length}건 대기` : ''; };
    const maskName = n => { const t = String(n || '').trim(); return t ? t.slice(0, 1) + '○'.repeat(Math.max(1, Math.min(t.length - 1, 3))) : ''; };
    const dayLabel = at => { if (!at) return '사용 기록 없음'; const d = new Date(at); return `마지막 사용 ${d.getMonth() + 1}/${d.getDate()}`; };
    const others = typeof otherAccounts === 'function' ? otherAccounts() : [];
    const othersHtml = others.length ? `<div class="si wide"><div class="si-t"><b>이 PC의 다른 계정</b><span class="muted">다른 계정으로 쓴 자료입니다. 계정마다 따로 저장되어 섞이지 않습니다.</span></div><div class="si-c"><div class="si-list">${others.map(o => `<div class="bar"><span class="u-flex-1">${esc(maskName(o.name) || ('계정 …' + o.key.slice(-4)))} <span class="muted">· ${esc(dayLabel(o.at))} · 약 ${Math.max(1, Math.round(o.bytes / 1024))}KB</span></span><button class="btn sm danger" data-act="clearOtherAcct" data-k="${esc(o.key)}">이 PC에서 지우기</button></div>`).join('')}</div></div></div>` : '';
    const ruleChips = (l, name) => r[l].length ? `<div class="u-mt-8px"><span class="muted">${name}</span> ${r[l].map((q, i) => `<span class="chip">${esc(q.label || q.v)}<button class="btn sm ghost icon" style="height:22px;width:22px" data-act="delRule" data-l="${l}" data-i="${i}" aria-label="지우기">${ic('x')}</button></span>`).join(' ')}</div>` : '';
    const usedKB = (() => { let n = 0; try { const p = getPrefix(); for (const k of LS.indexKeys()) { if (k.startsWith(p)) n += (LS.get(k) || '').length * 2; } } catch {} return Math.round(n / 1024); })();
    const originStat = (() => {
      let all = 0, synapCnt = 0;
      try {
        for (const key of LS.indexKeys()) {
          const k = key || '';
          const len = (LS.get(k) || '').length;
          all += len;
          if (k.startsWith('synap_')) synapCnt++;
        }
      } catch {}
      return {allPct: Math.min(100, Math.round(all / 52428.8)), synapCnt};
    })();
    // 항목 한 줄: 제목과 짧은 설명(왼쪽), 조작(오른쪽). 설명이 길면 첫 문장만 보이고 나머지는 '자세히'로 접는다. 설명 안의 '||'는 접는 자리를 직접 정한다.
    // v1.151 확장 기능 상태: 확장은 화면(번들)과 달리 자동으로 새 판이 되지 않아, 기능마다 흩어진 '확장이 예전 판' 안내를 한곳에서 보여 준다.
    const extCapsHtml = () => {
      const de = typeof document !== 'undefined' ? document.documentElement : null, at = k => (de && typeof de.getAttribute === 'function' ? de.getAttribute(k) : null), on = k => at(k) === '1', ver = at('data-bwyfgw-ext') || '';
      if (!on('data-bwyfgw-gcal')) return '<span class="muted">확장 프로그램이 연결되어 있지 않습니다. 북마크로만 쓰는 중이면 구글 일정 읽기·AI 연결·뉴스 직접 받기는 쓸 수 없습니다.</span>';
      const caps = [['구글 일정 읽기', true], ['캘린더 고르기', on('data-bwyfgw-gcal-list')], ['AI 연결', on('data-bwyfgw-ai')], ['뉴스 직접 받기', on('data-bwyfgw-news')], ['온통청년 받기', on('data-bwyfgw-youth')], ['정부 보도자료 받기', on('data-bwyfgw-press')]], miss = caps.filter(c => !c[1]);
      return `<div><b>확장 ${ver ? 'v' + esc(ver) : '(판 표시 없음)'}</b> · ${caps.map(([n, ok]) => `<span class="${ok ? '' : 'muted'}">${esc(n)} ${ok ? '✓' : '없음'}</span>`).join(' · ')}</div>${miss.length ? '<div class="muted">없는 기능은 확장 파일이 예전 판이라서입니다. 최신 확장 파일로 바꾼 뒤 chrome://extensions 에서 GW 비서를 새로고침하고 그룹웨어를 F5 하세요.</div>' : ''}`;
    };
    const row = (title, help = '', ctl = '', id = '', dep = '') => {
      let more = '';
      if (help.includes('||')) [help, more] = help.split('||');
      else if (help.length > 60 && !help.includes('<')) { const m = /^(.{10,}?[.。])\s+(\S[\s\S]*)$/.exec(help); if (m) { help = m[1]; more = m[2]; } }
      const wide = /class="att-choices"|budgetRows|id="urgentAdd"/.test(ctl) || (ctl && !/<(?:button|input|select)/.test(ctl));
      return `<div data-kw="${SET_ALIAS[title] || ''}" class="si${wide ? ' wide' : ''}${dep ? ' si-dep' + (dep === 'notify' && !st.notify ? ' si-off' : '') : ''}"${dep ? ` data-dep="${dep}"` : ''}${id ? ` id="${id}"` : ''}><div class="si-t"><b>${title}</b>${help ? `<span class="muted">${help}</span>` : ''}${more ? `<details class="si-more"><summary>자세히</summary><p>${more}</p></details>` : ''}</div>${ctl ? `<div class="si-c">${ctl}</div>` : ''}</div>`;
    };
    const sw = (k, on, label) => `<label class="sw-l"><input type="checkbox" role="switch" class="setc sw" data-k="${k}" aria-label="${label}" ${on ? 'checked' : ''}><span class="sw-s" aria-hidden="true"><i></i></span><span class="sw-t"></span></label>`;
    const pick = (k, label, opts, cur) => `<div class="att-choices${opts.length <= 5 && opts.every(([, n]) => String(n).length <= 8) ? ' set-seg' : ''}" role="radiogroup" aria-label="${label}">${opts.map(([v, n]) => `<label class="att-choice"><input type="radio" class="setc" name="set-${k}" data-k="${k}" value="${v}" ${String(cur) === String(v) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>`;
    const autoN = typeof autoList === 'function' ? autoList().filter(r => r.on !== false).length : 0;
    // 확장에 AI 상태를 묻는 답은 화면을 그린 뒤에 올 수 있다. data-live="ai-line"은 답이 오면 aiStatusPaint()가 고친다.
    const aiLine = `<span data-live="ai-line">${esc(typeof aiStatusLine === 'function' ? aiStatusLine() : 'AI가 연결되어 있지 않아 정해진 문장 위주로 답합니다.')}</span>`;
    const words = (st.urgentWords || []).filter(Boolean);
    const wordChips = words.length ? `<div class="set-words" aria-label="등록한 긴급 키워드">${words.map((w, i) => `<span class="chip">${esc(w)}<button class="btn sm ghost icon" style="height:22px;width:22px" data-act="urgentDel" data-i="${i}" aria-label="${esc(w)} 지우기">${ic('x')}</button></span>`).join(' ')}</div>` : '';
    const secBar = secBarHtml;
    // 구역(창) 목록. 한 번에 한 구역만 보이고, 메뉴에는 지금 상태를 한 줄로 보여 준다. 기본값과 다른 설정이 있으면 점이 붙는다.
    // 왼쪽 메뉴 단추들. 설정을 바꿀 때마다 settingsSecBars가 다시 만들어 상태 줄과 '기본값과 다른 설정' 점을 최신으로 둔다.
    const jumpBuild = () => {
      const st = S.settings; // 설정 객체가 바뀔 수 있으니 부를 때마다 최신 것을 쓴다
    const changedN = sec => sec && typeof R.setxSectionChanged === 'function' && R.SETX_SECTIONS && R.SETX_SECTIONS[sec] ? R.setxSectionChanged(S.settings, sec).length : 0;
    // v1.166: 왼쪽 메뉴에는 구역 이름만 둔다(예전의 '5분마다 새로고침 · 메일 100통' 같은 요약줄은 오른쪽 화면과 겹쳐 뺐다).
    const panes = [
      ['set-basic', '기본', 'basic'],
      ['set-work', '업무·홈', 'work'],
      ['set-ai', '비서·AI', 'ai'],
      ...(typeof extConnSection === 'function' && extConnSection() ? [['set-conn', '연결']] : []),
      ['set-manage', '관리'],
    ];
      if (!panes.some(p => p[0] === settingsPane)) settingsPane = panes[0][0];
      return `${panes.map(([id, n, sec]) => `<button class="set-nl${id === settingsPane ? ' on' : ''}" data-act="setJump" data-v="${id}"${id === settingsPane ? ' aria-current="true"' : ''}><span class="set-nl-t">${n}${changedN(sec) ? '<i class="set-dot" title="기본값과 다른 설정이 있습니다" role="img" aria-label="기본값과 다른 설정 있음"></i>' : ''}</span></button>`).join('')}`;
    };
    settingsJumpBuild = jumpBuild;
    const advChanged = (st.aiTeam && st.aiTeam !== 'auto') || st.aiTeamReview === false || (st.aiTeamMax && Number(st.aiTeamMax) !== 8) || (st.aiLead && st.aiLead !== 'auto') || (st.aiWorker && st.aiWorker !== 'auto') || st.aiLeadTier === 'fast';
    const nav = `<div class="set-find"><input class="inp" id="setFind" type="search" placeholder="설정 찾기" aria-label="설정 항목 찾기" autocomplete="off"><span class="muted" id="setFindN" role="status" aria-live="polite"></span></div><div class="set-jump" role="navigation" aria-label="설정 구역">${jumpBuild()}</div>`;
    // 모두가 보는 기본 설정. 나머지는 상세 설정(settingsAdv)을 연 사람에게만 보인다.
    const views = [['home', '홈'], ['today', '할 일'], ['calendar', '일정·예약'], ['attendance', '근태·연차'], ['budget', '예산 집행'], ['approval', '결재·메일'], ['last', '마지막에 본 화면']], startV = st.startView || 'home';
    const deptSc = typeof R.attTeamDeptScope === 'function' ? R.attTeamDeptScope(st.teamDeptScope) : {mode: 'mine', depts: []};
    const teamMk = typeof R.kstNow === 'function' ? R.kstNow(new Date()).date.slice(0, 7).replace('-', '') : '';
    if (typeof ensureTeamOrg === 'function') ensureTeamOrg();
    if (deptSc.mode === 'pick' && teamMk && typeof ensureTeam === 'function') ensureTeam(teamMk);
    const knownDepts = typeof teamKnownDepts === 'function' ? teamKnownDepts() : deptSc.depts;
    const myD = typeof myDept === 'function' ? myDept() : '';
    const teamCur = teamMk && S.team && S.team[teamMk];
    const deptBusy = (typeof teamDeptOrgBusy === 'function' && teamDeptOrgBusy()) || !!(teamCur && teamCur.busy);
    const deptPickHtml = deptSc.mode === 'pick'
      ? `<div id="teamDeptPickBox" class="set-dept-card"><div class="set-dept-bar"><span class="set-dept-stat" id="setDeptStat">선택 <b>${deptSc.depts.length}</b>개 · 전체 ${knownDepts.length}개 부서</span><div class="set-dept-acts"><button type="button" class="btn sm ghost" data-act="setDeptAll"${!knownDepts.length || deptSc.depts.length >= knownDepts.length ? ' disabled' : ''}>모두 선택</button><button type="button" class="btn sm ghost" data-act="setDeptClear"${!deptSc.depts.length ? ' disabled' : ''}>선택 해제</button></div></div>${knownDepts.length >= 6 ? `<label class="dept-srch">${ic('search')}<input type="search" id="setDeptQ" placeholder="부서 이름 찾기" aria-label="표시할 부서 찾기" autocomplete="off"></label>` : ''}${knownDepts.length ? `<div class="dept-grid is-settings" id="setDeptGrid" role="group" aria-label="표시할 부서 선택">${knownDepts.map(d => { const on = deptSc.depts.includes(d); return `<button type="button" class="dept-opt${on ? ' on' : ''}" data-act="setDeptToggle" data-v="${esc(d)}" data-dept-item="${esc(d.toLowerCase())}" aria-pressed="${on}"><span class="dept-chk" aria-hidden="true">${on ? ic('check') : ''}</span><span class="dept-name">${esc(d)}</span>${d === myD ? '<span class="dept-tag">내 부서</span>' : ''}</button>`; }).join('')}<div class="dept-empty muted" id="setDeptEmpty" hidden>찾은 부서가 없습니다.</div></div>` : ''}${deptBusy ? '<div class="muted set-dept-note"><span class="spin"></span> 전체 부서 목록을 불러오는 중입니다…</div>' : !deptSc.depts.length ? '<div class="muted set-dept-note">표시할 부서를 하나 이상 고르세요. 고르기 전까지는 우리 부서 기준으로 표시합니다.</div>' : ''}</div>`
      : '';
    const basic = `<section aria-label="기본 설정" id="set-basic"><h2>기본</h2><div class="set">
${row('글자 크기', '', pick('fontSize', '글자 크기', [['s', '작게'], ['m', '보통'], ['l', '크게'], ['xl', '아주 크게']], st.fontSize))}
${row('글꼴', '', pick('font', '글꼴', [['noto', 'Noto Sans KR'], ['pretendard', 'Pretendard'], ['kopub', 'KoPub 돋움체']], st.font || 'noto') + `<div class="muted" id="fontNote" role="status">${typeof fontNote === 'function' ? fontNote() : ''}</div>`)}
${row('화면 색', '', pick('theme', '테마', [['light', '밝게'], ['dark', '어둡게']], st.theme))}
${row('처음 열 화면', '', pick('startView', '처음 열 화면', views.filter(([id]) => adv || id === startV || ['home', 'today', 'calendar', 'last'].includes(id)), startV))}
${row('근무 시간', '홈 시간표와 자원 예약에 쓰입니다.', `<div class="acts u-ai-center"><label class="muted">시작 <select class="setc f" data-k="workStart" aria-label="근무 시작 시각">${workTimeOpts(7 * 60, 10 * 60, typeof workHours === 'function' ? workHours().start : '09:00')}</select></label><label class="muted">종료 <select class="setc f" data-k="workEnd" aria-label="근무 종료 시각">${workTimeOpts(16 * 60, 21 * 60, typeof workHours === 'function' ? workHours().end : '18:00')}</select></label></div>`)}
${row('근태 일정 표시 부서', '홈과 일정 달력에 표시할 직원 근태 부서 범위입니다.||홈과 달력에서도 바로 바꿀 수 있으며, 오늘·예정 근태 신청은 그룹웨어 조회 권한에 따라 우리 부서만 보일 수 있습니다.', `${pick('teamDeptScope', '근태 일정 표시 부서', [['mine', '우리 부서만'], ['all', '전체 부서'], ['pick', '다른 부서 선택']], deptSc.mode)}${deptPickHtml}`)}
${row('급한 일 알림', '급한 일이 새로 생기거나 내 할 일 기한이 다가오면 바탕화면에 알려 줍니다.', `${sw('notify', st.notify, '급한 일 알림')}${permNote ? `<div class="muted" role="status">${permNote}</div>` : ''}`)}
${row('내가 맡은 문서 업무', '맡은 일만 할 일에 올라옵니다.||접수는 우리 부서로 온 문서를 받는 일, 배부는 받은 문서를 담당자에게 나눠 주는 일, 발송은 다른 사람이 기안한 문서를 내보내는 일입니다. 맡지 않은 일은 "참고"에 접혀 있습니다. 내 이름으로 온 접수와 내가 기안한 문서의 발송은 켜지 않아도 올라옵니다.', `<div class="att-choices" role="group" aria-label="내가 맡은 문서 업무 (복수 선택)"><label class="att-choice"><input type="checkbox" class="setc" data-k="roles.deptReceiver" ${st.roles?.deptReceiver ? 'checked' : ''}><span>부서 접수${roleN('deptWaiting')}</span></label><label class="att-choice"><input type="checkbox" class="setc" data-k="roles.distributor" ${st.roles?.distributor ? 'checked' : ''}><span>문서 배부${roleN('distWaiting')}</span></label><label class="att-choice"><input type="checkbox" class="setc" data-k="roles.sender" ${st.roles?.sender ? 'checked' : ''}><span>문서 발송${roleN('sendWaiting')}</span></label></div>${ruleChips('mute', '목록에서 뺀 것:')}${ruleChips('mine', '내 일로 지정한 것:')}`)}
</div><div class="set-foot"><button class="btn sm" data-act="setSecReset" data-v="basic">처음 값으로</button><button class="btn sm" data-act="resetAll">이 PC에서 내 자료 지우기</button><span class="muted">버전 ${esc(VERSION)}</span></div></section>`;
    // 상세 설정에서 바꿔 둔 값이 남아 있으면 숨기지 않고 알린다.
    const hiddenKeys = adv || typeof R.setxSectionChanged !== 'function' ? [] : settingsChangedKeys('hidden');
    const hiddenNote = hiddenKeys.length ? `<div class="box set-hidden" role="note"><div><b>전에 바꾼 설정 ${hiddenKeys.length}개가 적용 중입니다</b><div class="muted">${esc(hiddenKeys.map(k => R.setxLabel(k)).join(', '))}</div></div><button class="btn sm" data-act="setSecReset" data-v="hidden">처음 값으로</button></div>` : '';
    const advHtml = () => `<section aria-label="업무·홈" id="set-work"><h2>업무·홈</h2>${secBar('work')}<div class="set">
${row('내 긴급 키워드', '제목에 이 단어가 있으면 "급함"으로 올립니다. 최대 20개.', `<div class="bar"><input class="inp" id="urgentAdd" aria-label="긴급 키워드 추가" maxlength="40" style="flex:1;min-width:160px" placeholder="예: 행정사무감사, 시의회"><button class="btn sm" data-act="urgentAdd">${ic('plus')}추가</button></div>${wordChips}`)}
${row('홈에 보일 구역', '끄면 홈에서 그 구역을 숨깁니다. 먼저 할 일과 오늘 현황은 늘 보입니다. 비서 대화창은 ‘비서·AI’에서 끄고 켭니다.', `<div class="att-choices" role="group" aria-label="홈에 보일 구역">${(R.HOME_CARDS || []).filter(([id]) => id !== 'chat').map(([id, n]) => `<label class="att-choice"><input type="checkbox" class="setc" data-k="homeShow.${id}" ${typeof homeOff === 'function' && homeOff(id) ? '' : 'checked'}><span>${n}</span></label>`).join('')}</div>`)}
${row('화면 밀도', '촘촘하게 하면 목록·카드 여백이 줄어 한 화면에 더 많이 보입니다.', pick('density', '화면 밀도', [['normal', '보통'], ['compact', '촘촘하게']], st.density === 'compact' ? 'compact' : 'normal'))}
${row('자동 새로고침', '전체를 새로 읽는 주기입니다. 그 사이에도 1분마다 새 알림을 확인해 있으면 바로 읽습니다. 작업 중에는 화면을 바꾸지 않고 "지금 반영" 안내만 띄웁니다.', pick('refreshMin', '자동 새로고침 주기', [[0, '끄기'], [3, '3분'], [5, '5분'], [10, '10분'], [30, '30분']], Number(st.refreshMin)))}
${row('받은메일 읽는 수', '많이 읽을수록 조회가 조금 느려집니다.', pick('mailCount', '받은메일 읽는 수', [[50, '최근 50통'], [100, '최근 100통'], [200, '최근 200통']], Number(st.mailCount)))}
${row('근태 신청 기록물철', '출장·휴가·시간외 신청 때 고르는 근무상황부 기록물철의 부서 이름입니다.||쉼표로 구분하며 최대 6개, 비우면 로그인한 사람의 부서 기록물철에서 찾습니다. 그룹웨어 기록물철 이름이 `근무상황부(부서)` 모양이어야 합니다.', `<input class="inp setc" data-k="attBinders" aria-label="근태 신청 기록물철 부서 이름" maxlength="120" style="width:min(360px,100%)" placeholder="전략기획부, 경영지원부" value="${esc((st.attBinders || []).join(', '))}">`)}
${row('알림 종류', '켠 종류만 바탕화면 알림을 보냅니다. 자동화 알림은 자동화마다 따로 끌 수도 있습니다.', `<div class="att-choices" role="group" aria-label="알림 종류">${[['urgent', '새 급한 일'], ['todo', '내 할 일 기한'], ['auto', '자동화 결과']].map(([id, n]) => `<label class="att-choice"><input type="checkbox" class="setc" data-k="notifyShow.${id}" ${(st.notifyOff || []).includes(id) ? '' : 'checked'}><span>${n}</span></label>`).join('')}</div><button class="btn sm" data-act="notifyTest">알림 시험</button>`, '', 'notify')}
${row('알림 받는 시간', '바탕화면 알림(급한 일·내 할 일 기한·자동화 결과)을 언제 받을지 정합니다. 근무시간은 ‘기본’의 근무 시간을 따르며 주말은 제외합니다.', pick('notifyHours', '알림 받는 시간', [['always', '항상'], ['work', '근무시간에만']], st.notifyHours === 'work' ? 'work' : 'always'), '', 'notify')}
${row('기안문 줄 맞춤', '예산과목이 한 줄을 넘을 때 줄을 나누는 방법입니다. 올린 기안문에도 두 방식이 섞여 있어 고를 수 있습니다.||어느 쪽이든 둘째 줄은 값이 시작하는 자리에 맞추고, 지난 기안문에서 직접 나눈 자리는 그대로 따릅니다.', pick('draftBudgetBreak', '예산과목 줄 나눔', [['item', '과목마다 나누기'], ['auto', '자동 줄바꿈에 맡기기']], st.draftBudgetBreak === 'auto' ? 'auto' : 'item'))}
${row('넘치는 줄 자간 맞춤', '한두 글자만 넘치는 줄의 자간을 1~7퍼센트 좁혀 한 줄에 맞춥니다.', sw('draftSqueeze', st.draftSqueeze !== false, '자간을 좁혀 한 줄에 맞추기'))}
${row('품의서 칸 맞춤', '물품매입 품의서의 예산과목 칸을 넓히고, 매입·제조·임차와 납품에 밑줄을 긋습니다. 글자 크기와 정렬은 끄더라도 칸에 맞춥니다.', sw('goodsTidy', st.goodsTidy !== false, '칸 너비와 밑줄 맞추기'))}
${row('결과보고 금액·인원', '결과보고를 쓸 때 집행 금액과 참여 인원 칸의 처음 값입니다. 계획과 실적이 다른 때가 많아 비워 두는 것이 기본입니다.', pick('resultPlanValues', '결과보고 금액·인원 처음 값', [['blank', '비워 두고 직접 적기'], ['plan', '계획서 값으로 채우기']], st.resultPlanValues === 'plan' ? 'plan' : 'blank'))}
${row('읽음 처리 전에 묻기', '안 읽은 결재 문서나 메일을 열면 그룹웨어에 읽음으로 남습니다. 끄면 묻지 않고 바로 엽니다.', sw('readMarkConfirm', st.readMarkConfirm !== false, '읽음 처리 전에 묻기'))}
${row('키보드 단축키', '켜 두면 입력창 밖에서 1~9, H, R, E, X, S 같은 한 글자 키로 화면 이동·완료·숨기기를 합니다. 끄면 실행되지 않습니다(Alt+`, Ctrl+K, Esc는 유지).', sw('singleKeyShortcuts', st.singleKeyShortcuts !== false, '단일 문자 단축키 사용'))}
${row('자동 업데이트', '쓰는 중에는 바꾸지 않고, 2분쯤 손대지 않을 때(보던 화면 그대로)나 GW 비서를 닫았을 때, 그룹웨어를 새로 열 때 바뀝니다. 설정과 할 일은 그대로 남습니다. 끄면 업데이트 내역의 "지금 바꾸기"로 직접 바꿉니다.', sw('autoUpdate', st.autoUpdate !== false, '새 버전이 나오면 자동으로 바꾸기'))}
${row('새 버전 먼저 받기', '운영자가 정한 PC에서만 켭니다(지금 로그인한 계정에만 적용). 새 버전을 다른 PC보다 먼저 받아 문제가 없는지 봅니다. 운영자가 대기 시간을 정해 두지 않았으면 모든 PC가 같은 때 받습니다.', sw('updateEarly', st.updateEarly === true, '이 PC에서 새 버전 먼저 받기'))}
</div></section>
<section aria-label="예산" id="set-budget"><h2>예산</h2><div class="set">
${row('예산 관심 사업', '예산 화면 맨 위에 늘 보이는 사업입니다. 사업 코드는 예실대비현황의 프로젝트 코드입니다.', `<div id="budgetRows">${budgetSettingRows().length ? '<div class="bar set-bh" aria-hidden="true"><span class="u-flex-1">이름</span><span style="width:110px">사업 코드</span><span class="u-w-130px">세부 코드(선택)</span><span style="width:30px"></span></div>' : ''}${budgetSettingRows().map((b, i) => [b, i]).sort((x, y) => (x[0].project ? 0 : 1) - (y[0].project ? 0 : 1) || x[1] - y[1]).map(([b, i]) => `<div class="bar"><input class="inp u-flex-1" data-b="label" aria-label="관심 사업 ${i + 1} 이름" data-i="${i}" value="${esc(b.label || '')}" placeholder="이름 (예: 전략경영실 운영)"><input class="inp" data-b="project" aria-label="관심 사업 ${i + 1} 코드" data-i="${i}" value="${esc(b.project)}" placeholder="사업 코드" style="width:110px" title="예실대비현황의 프로젝트 코드"><input class="inp u-w-130px" data-b="filter" aria-label="관심 사업 ${i + 1} 세부 코드" data-i="${i}" value="${esc(b.filter || '')}" placeholder="세부 코드"><button class="btn sm ghost icon" data-act="budgetRowDel" data-i="${i}" aria-label="관심 사업 ${i + 1} 삭제">${ic('x')}</button></div>`).join('')}</div><div class="acts"><button class="btn sm" data-act="budgetRowAdd">${ic('plus')}직접 추가</button><button class="btn sm" data-act="goBudgetPick">예산 화면에서 목록 보고 고르기</button></div>`)}
</div></section>
<section aria-label="비서·AI" id="set-ai"><h2>비서·AI</h2>${secBar('ai')}<div class="set">
${row('홈 비서 대화창', autoN ? `홈 화면 아래의 ‘비서에게 묻기’ 창을 보이거나 숨깁니다. 끄면 자동화 ${autoN}개의 결과를 볼 곳이 없으니, 그때는 바탕화면 알림을 켜 두세요. 비서 기능 자체(Ctrl+K 명령, 알림)는 그대로 쓸 수 있습니다.` : '홈 화면 아래의 ‘비서에게 묻기’ 창을 보이거나 숨깁니다. 비서 기능 자체(Ctrl+K 명령, 알림)는 그대로 쓸 수 있습니다.', sw('homeShow.chat', !(typeof homeOff === 'function' && homeOff('chat')), '홈에 비서 대화창 보이기'))}
${row('추천 질문 표시', '대화창 입력칸 위에 시간대에 맞는 추천 질문 단추를 보입니다.', sw('chatChips', st.chatChips !== false, '추천 질문 단추 보이기'))}
${row('대화 기록 저장', '끄면 이 브라우저에 대화를 남기지 않고, 지금 남아 있는 기록도 지웁니다. 자동화 결과가 대화 기록에 쌓이므로 끄면 다음에 열 때 보이지 않습니다.', sw('chatSave', st.chatSave !== false, '대화 기록을 이 브라우저에 저장'))}
${row('AI 연결', aiLine + '||질문과 조회 요약이 연결한 AI(Google Gemini·OpenAI ChatGPT·Anthropic Claude)로 갑니다. 여러 회사를 함께 연결하고 기본 AI를 고를 수 있습니다. 메일 본문 정리 허용 방식도 AI 설정에서 고릅니다.', `<div class="acts u-ai-center"><button class="btn sm" data-act="chatSetupAi">AI 설정 열기</button></div>`)}
${typeof shareNote === 'function' ? row('다른 AI 도구에서 쓰기', `Claude Code·Codex 같은 이 PC의 AI 도구와 명령줄(gw)이 비서의 조회와 신청 준비 기능을 쓰고, 새 메일·결재 같은 알림을 받게 합니다. ${shareNote()}||조회한 내용은 그 AI 회사로 전송됩니다. ‘가린 요약만’은 건수와 검토된 요약만, ‘제목·이름까지’는 메일·문서 제목과 직원 이름도 보냅니다. 전화번호·이메일·계좌번호는 두 경우 모두 가리지만 완전하지 않습니다. 메일·문서 본문은 보내지 않습니다. 신청·예약은 화면에 뜨는 확인 카드를 직접 눌러야 진행됩니다.`, pick('toolShare', '다른 AI 도구에서 쓰기', [['off', '끄기'], ['summary', '가린 요약만'], ['full', '제목·이름까지']], ['summary', 'full'].includes(st.toolShare) ? st.toolShare : 'off')) : ''}
<details class="si-adv"${advChanged ? ' open' : ''}><summary><b>고급 AI 설정</b><span class="muted">에이전트 팀 · 답 검토 · 호출 한도 · 역할별 AI. 보통은 바꿀 필요가 없습니다.${advChanged ? ' <em>바꾼 설정이 있습니다</em>' : ''}</span></summary>
${row('에이전트 팀', '질문을 담당별로 나눠 맡기고 하나의 답으로 엮습니다.||여러 분야에 걸치거나 계획·점검이 필요한 질문을 조정 담당이 나눠 일정·근태·메일·예산·업무 담당에게 맡기고, 정리 담당이 하나의 답으로 엮고, 검토 담당이 근거와 맞는지 확인합니다. 진행 단계는 답 위에 보입니다. AI가 연결돼 있을 때만 씁니다.', pick('aiTeam', '에이전트 팀', [['auto', '여러 분야·계획 질문에만'], ['always', 'AI로 가는 모든 질문'], ['off', '쓰지 않기']], ['auto', 'always', 'off'].includes(st.aiTeam) ? st.aiTeam : 'auto'))}
${row('답 검토', '검토 담당이 정리된 답을 조회 근거와 비교해 틀린 숫자·빠진 내용을 고칩니다. 끄면 AI 호출이 1회 줄어 조금 빨라집니다.', sw('aiTeamReview', st.aiTeamReview !== false, '검토 담당이 답을 확인'))}
${row('질문당 AI 호출 한도', '에이전트 팀이 질문 하나에 쓰는 AI 호출 수의 상한입니다. ChatGPT·Claude는 호출한 만큼 요금이 들고, Gemini 무료 사용량도 호출 수만큼 줄어듭니다.', pick('aiTeamMax', '질문당 AI 호출 한도', [[4, '4회'], [6, '6회'], [8, '8회'], [12, '12회']], [4, 6, 8, 12].includes(Number(st.aiTeamMax)) ? Number(st.aiTeamMax) : 8))}
${(() => { const con = typeof aiConnected === 'function' ? aiConnected().map(x => x.id) : []; const o = [['auto', '자동'], ...['gemini', 'openai', 'claude'].map(p => [p, (R.AI_PROVIDER_SHORT || {})[p] + (con.includes(p) ? '' : ' (연결 안 됨)')])]; const cur = k => ['auto', 'gemini', 'openai', 'claude'].includes(st[k]) ? st[k] : 'auto'; return row('역할별 AI', '자동이면 전문 담당은 기본 AI부터, 조정·정리·검토는 구조화된 답에 강한 Claude·ChatGPT부터 씁니다. 고른 곳이 연결돼 있지 않거나 한도에 닿으면 연결된 다른 곳으로 이어 갑니다.', `<div class="muted" style="margin:2px 0">조정·정리·검토 담당</div>${pick('aiLead', '조정·정리·검토 담당 AI', o, cur('aiLead'))}<div class="muted" style="margin:6px 0 2px">전문 담당(조회)</div>${pick('aiWorker', '전문 담당 AI', o, cur('aiWorker'))}<div class="muted" style="margin:6px 0 2px">정리·검토 모델 등급</div>${pick('aiLeadTier', '정리·검토 모델 등급', [['smart', '상위 모델(정확)'], ['fast', '빠른 모델(저렴)']], st.aiLeadTier === 'fast' ? 'fast' : 'smart')}`); })()}
</details>
</div></section>
${typeof autoCardHtml === 'function' ? `<div class="set-auto" id="set-auto">${autoCardHtml()}</div>` : ''}
${typeof extConnSection === 'function' ? extConnSection() : ''}
<section aria-label="다른 PC로 설정 옮기기" id="set-move"><h2>다른 PC로 설정 옮기기</h2>
<div class="set">${row('설정 전용 파일', '내 설정만 파일로 옮깁니다. 자료 백업이 아닙니다.||화면·알림·담당·비서·예산·구글 일정 설정을 옮깁니다. 할 일 등 작업 자료, 그룹웨어 원본·로그인 정보, AI 키는 제외됩니다. 이메일·캘린더 ID가 포함될 수 있으니 공유하지 마세요.', `<div class="acts"><button class="btn sm" data-act="setExport">설정만 내보내기 (JSON)</button><button class="btn sm" data-act="setImport">설정 가져오기</button><input type="file" id="setImportFile" accept=".json,application/json" hidden></div>`)}
${row('모든 설정을 처음 값으로', '기본, 업무·홈, 비서·AI의 설정을 한꺼번에 처음 값으로 돌립니다.||예산 관심 사업, 구글 설정, 외부 연결, 자동화, 할 일은 그대로 둡니다. 한 구역만 돌리려면 그 구역 위쪽의 단추를 쓰세요.', '<div class="acts"><button class="btn sm" data-act="setSecReset" data-v="all">모든 설정을 처음 값으로</button></div>')}</div></section>
<section aria-label="이 PC에 저장된 자료" id="set-data"><h2>이 PC에 저장된 자료</h2>
<div class="set">${row('저장 내용', `이 PC에 저장한 내 자료 약 ${usedKB.toLocaleString('ko-KR')}KB · 브라우저 저장 공간의 약 ${originStat.allPct}% 사용${originStat.synapCnt ? ` · 문서 미리보기 임시 자료 ${originStat.synapCnt}건` : ''}.${S.storageError ? ' <b class="err">저장 공간이 부족합니다. 아래 버튼으로 임시 자료를 비우세요.</b>' : ''}||숨기기·미루기 표시, 이 PC에만 있는 할 일, 설정, 최근 처리 기록(최대 40일), 배부 추천 이력(12시간)이 이 브라우저에 저장됩니다. 대화 기록처럼 큰 자료는 따로 저장되어 위 숫자에 들어가지 않으며 ‘데이터 관리’에서 볼 수 있습니다. ‘숨기기·미루기만 초기화’는 직접 추가한 할 일·기한·보드 계획을 지우지 않고 되돌릴 수 있습니다. 로그인 정보는 저장하지 않습니다. 여러 사람이 쓰는 PC라면 다 쓴 뒤 지워 주세요.`, `<div class="acts"><button class="btn sm" data-act="resetDone">숨기기·미루기만 초기화</button><button class="btn sm" data-act="resetRouting">추천 이력 지우기</button>${originStat.synapCnt ? `<button class="btn sm" data-act="cleanSynap">문서 미리보기 임시 자료 비우기</button>` : ''}</div>`)}${othersHtml}</div></section>
<section aria-label="관리·진단" id="set-admin"><h2>관리·진단</h2><div class="set">
${row('관리·진단', '저장된 자료 확인·삭제, 작업 기록 점검, 오류 진단을 할 수 있습니다.', '<div class="acts"><button class="btn sm" data-act="openData">데이터 관리</button><button class="btn sm" data-act="openDiag">진단</button><button class="btn sm" data-act="openUsage">사용 기록</button><button class="btn sm" data-act="openChangelog">업데이트 내역</button></div>')}
${row('확장 프로그램', '확장이 해 주는 일(구글 일정 읽기·캘린더 고르기·AI 연결·뉴스 직접 받기)이 지금 이 화면에서 쓸 수 있는지 한눈에 보여 줍니다. 빠진 것이 있으면 확장 파일이 예전 판입니다.', extCapsHtml())}
${row('설치', (hasMini ? '이 브라우저에 설치되어 있습니다. 그룹웨어 화면 오른쪽 아래 "GW 비서" 버튼(끌어서 옮겼다면 그 자리)이나 Alt+`(숫자 1 왼쪽 키)로 엽니다.' : '설치 북마크로 한 번 실행하면 이 브라우저에 저장됩니다.') + '||' + `GW 비서 ${VERSION} · 수집기 ${esc(GW.version)} · 조회 전용 연결 ${GW.readOnlyEndpoints().length}개${S.errors && S.errors.length ? ` · 최근 오류 ${S.errors.length}건 <button class="btn sm" data-act="copyErrors">오류 기록 복사</button>` : ''}`)}</div></section>
<section aria-label="위험 구역"><h2>위험 구역</h2><div class="set">${row('이 브라우저의 내 자료 삭제', '이 브라우저에 저장된 내 GW 비서 설정·이 PC에만 있는 할 일·표시를 지웁니다. 그룹웨어 원본은 바뀌지 않으며, 삭제 전에 한 번 더 확인합니다.', '<div class="acts danger-zone"><button class="btn sm danger" data-act="resetAll">GW 비서 자료 모두 지우기</button></div>')}</div></section>`;
    return `${pgh('설정', '바꾸면 바로 저장됩니다.', `<span class="saved${S.storageError ? ' on' : ''}" id="setSaved" role="status" aria-live="polite">${S.storageError ? '저장 실패 · 변경값을 확인하세요' : ''}</span>${adv ? '<button class="btn sm" data-act="setAdvClose">상세 설정 닫기</button>' : ''}`).replace('<h1>', '<h1 data-act="setTitle">')}
${currentKey === 'default' ? '<div class="box warn" role="alert" style="margin:0 0 12px">로그인한 계정을 확인하지 못해 설정이 저장되지 않습니다. 그룹웨어에 로그인한 뒤 다시 열어 주세요.</div>' : ''}
${(() => { const issues = []; if (adv && typeof aiUseSw === 'function' && aiUseSw() && typeof aiSwState !== 'undefined' && aiSwState.synced && !aiSwState.perOwner) issues.push('AI 키 계정 분리 지원 여부를 확인하세요. 구형 확장은 계정 간 키를 공유할 수 있습니다.'); if (typeof extInfo === 'function') { const ex = extInfo(); if (ex.present && ex.outdated) issues.push(extOldMsg(ex.version)); } if (S.storageError) issues.push('이 브라우저에 저장하지 못한 변경이 있습니다.'); if (adv) { const recent = (S.errors || []).filter(e => e && Number.isFinite(+e.at) && Date.now() - +e.at < 86400000).length; if (recent) issues.push(`최근 24시간 오류 기록 ${recent}건이 있습니다. 진단에서 확인하세요.`); } return issues.length ? `<div class="box warn set-issues" role="status"><b>확인이 필요합니다</b><ul>${issues.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${adv ? '<button class="btn sm" data-act="openDiag">진단에서 확인</button>' : ''}</div>` : ''; })()}${adv ? `<div class="set-shell"><div class="set-rail">${nav}</div><div class="set-body" data-pane="${settingsPane}">${basic}${advHtml()}</div></div>` : `<div class="set-shell set-simple"><div class="set-body" data-pane="set-basic">${basic}${hiddenNote}</div></div>`}`;
  }
  // 설정 화면의 보조 동작: 바로가기, 긴급 키워드 추가·삭제, 알림 시험, 기본값 복원
  const workTimeOpts = (from, to, cur) => { let o = ''; for (let m = from; m <= to; m += 30) { const t = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); o += `<option value="${t}"${t === cur ? ' selected' : ''}>${t}</option>`; } return o; };
  // 설정 항목 찾기: 제목·설명에 입력한 말이 들어 있는 항목만 남기고, 남은 항목이 없는 구역은 숨긴다.
  function settingsFind(q) {
    const w = String(q || '').trim().toLowerCase(); let n = 0;
    const shell = root.querySelector('.set-shell'); if (shell) shell.toggleAttribute('data-find', !!w); // 찾는 동안에는 모든 구역을 펼쳐 보인다
    for (const sec of root.querySelectorAll('#main section')) { const items = [...sec.querySelectorAll('.si')]; if (!items.length) continue; let hit = 0; for (const it of items) { const on = !w || (it.textContent + ' ' + (it.dataset.kw || '')).toLowerCase().includes(w); it.hidden = !on; if (on) hit++; } sec.hidden = !!w && !hit; n += hit; }
    for (const adv of root.querySelectorAll('.si-adv')) { adv.dataset.init ??= adv.open ? '1' : '0'; const any = [...adv.querySelectorAll('.si')].some(i => !i.hidden); adv.hidden = !!w && !any; adv.open = w ? any : adv.dataset.init === '1'; }
    const au = $('#set-auto'); if (au) { au.hidden = !!w && !au.textContent.toLowerCase().includes(w); if (w && !au.hidden) n++; }
    const s = $('#setFindN'); if (s) s.textContent = w ? (n ? n + '개 항목' : '맞는 설정이 없습니다') : '';
    settingsPaneApply();
  }
  // 구역(창) 전환. 구역마다 따로 그리지 않고 보이는 구역만 바꾼다. 입력 중인 칸은 그대로 남는다.
  let settingsPane = 'set-basic';
  function settingsPaneApply() {
    const body = root.querySelector('.set-shell:not(.set-simple) .set-body'); if (!body) return;
    body.dataset.pane = settingsPane;
    if (settingsPane === 'set-conn' && typeof extConnLoad === 'function') extConnLoad();
    const finding = !!root.querySelector('.set-shell[data-find]');
    for (const l of root.querySelectorAll('.set-rail .set-nl')) { const on = !finding && l.dataset.v === settingsPane; l.classList.toggle('on', on); if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); }
  }
  // 한 구역 안에 여러 카드가 있을 때는 그 카드 이름으로도 부를 수 있다.
  const SET_PANE = {'set-budget': 'set-work', 'set-auto': 'set-ai', 'set-move': 'set-manage', 'set-data': 'set-manage', 'set-admin': 'set-manage'};
  function settingsJump(id) {
    const pane = SET_PANE[id] || id;
    if (!['set-basic', 'set-work', 'set-ai', 'set-conn', 'set-manage'].includes(pane)) return;
    if (!settingsAdv()) { if (pane === 'set-basic') return; settingsAdvOnce = currentKey; settingsPane = pane; renderMain(); }
    if (!root.querySelector('.set-rail .set-nl[data-v="' + pane + '"]')) return;
    if (typeof navNote === 'function') navNote(); // 구역은 다시 그리지 않고 바꾸므로 여기서 자리를 적는다
    settingsPane = pane;
    const f = $('#setFind'); if (f && f.value) { f.value = ''; settingsFind(''); }
    settingsPaneApply();
    const m = $('#main'); if (m) m.scrollTop = 0;
    if (pane !== id) $('#' + id)?.scrollIntoView({block: 'start'});
  }
  function urgentWordSave(list, msg) {
    S.settings.urgentWords = list;
    const saved = saveLocal(); if (S.raw) reanalyze();
    renderMain(); renderNav(); renderHead();
    settingsSaveStatus(saved);
    if (msg) toast(msg);
  }
  function urgentWordAdd() {
    const inp = root.querySelector('#urgentAdd');
    if (!inp) return;
    const add = String(inp.value).split(/[,\n]/).map(w => w.trim().slice(0, 40)).filter(Boolean);
    if (!add.length) { toast('추가할 키워드를 입력하세요.'); inp.focus(); return; }
    const cur = (S.settings.urgentWords || []).filter(Boolean);
    const next = [...cur];
    for (const w of add) if (!next.some(x => x.toLowerCase() === w.toLowerCase())) next.push(w);
    if (next.length > 20) { toast('긴급 키워드는 20개까지 등록할 수 있습니다. 쓰지 않는 키워드를 먼저 지워 주세요.'); return; }
    if (next.length === cur.length) { toast('이미 등록된 키워드입니다.'); inp.select(); return; }
    urgentWordSave(next);
    root.querySelector('#urgentAdd')?.focus();
  }
  function urgentWordDel(i) {
    const cur = (S.settings.urgentWords || []).filter(Boolean);
    if (!Number.isInteger(i) || i < 0 || i >= cur.length) return;
    const gone = cur[i]; cur.splice(i, 1);
    urgentWordSave(cur, `긴급 키워드 “${gone}”을(를) 지웠습니다.`);
  }
  function notifyTest() {
    if (!('Notification' in window)) { toast('이 브라우저는 바탕화면 알림을 지원하지 않습니다.'); return; }
    const send = () => { try { new Notification('GW 비서', {body: '알림이 이렇게 표시됩니다. (시험)'}); toast('시험 알림을 보냈습니다. 바탕화면에 보이는지 확인하세요.'); } catch { toast('알림을 보내지 못했습니다. 브라우저 알림 설정을 확인하세요.'); } };
    if (Notification.permission === 'granted') send();
    else if (Notification.permission === 'denied') toast('브라우저가 알림을 막고 있습니다. 주소창 자물쇠 아이콘에서 이 사이트의 알림을 허용하세요.');
    else Notification.requestPermission().then(p => { if (p === 'granted') send(); else toast('알림 권한이 허용되지 않았습니다.'); if (S.view === 'settings') renderMain(); });
  }
  const secBarHtml = sec => { const n = typeof R.setxSectionChanged === 'function' ? R.setxSectionChanged(S.settings, sec).length : 0; return n ? `<div class="set-sec-bar"><span class="muted">바꾼 설정 ${n}개</span><button class="btn sm ghost" data-act="setSecReset" data-v="${sec}">이 구역 처음 값으로</button></div>` : ''; };
  // 설정을 바꾸면 화면 전체를 다시 그리지 않고 구역 머리의 '다른 설정 N개' 표시만 고친다.
  let settingsJumpBuild = null;
  // 왼쪽 메뉴의 상태 줄·점만 다시 그린다(설정을 바꿨을 때, 확장의 AI 상태 답이 늦게 왔을 때).
  function settingsRailPaint() {
    try { const j = root.querySelector('.set-jump'); if (j && typeof settingsJumpBuild === 'function') j.innerHTML = settingsJumpBuild(); } catch (e) { if (typeof logError === 'function') logError('setRail', e.message); }
  }
  function settingsSecBars() {
    settingsRailPaint();
    try { if (!R.SETX_SECTIONS) return; for (const sec of ['work', 'ai']) { const el = $('#set-' + sec); if (!el) continue; const old = el.querySelector(':scope > .set-sec-bar'), h = el.querySelector(':scope > h2'), html = secBarHtml(sec); if (old) old.remove(); if (html && h) h.insertAdjacentHTML('afterend', html); } } catch (e) { if (typeof logError === 'function') logError('setSecBars', e.message); }
  }
  const SET_RESET = {basic: ['기본 설정', ['basic']], work: ['‘업무·홈’ 설정', ['work']], ai: ['‘비서·AI’ 설정', ['ai']], hidden: ['전에 바꾼 설정', ['work', 'ai']], all: ['모든 설정', ['basic', 'work', 'ai']]};
  // 기록물철은 근태 신청 창에서 본인이 바꾸는 값이라 '전에 바꾼 설정'에서는 뺀다.
  const settingsChangedKeys = sec => SET_RESET[sec][1].flatMap(x => R.setxSectionChanged(S.settings, x)).filter(k => sec !== 'hidden' || k !== 'attBinders');
  async function settingsSecDefaults(sec) {
    if (!Object.hasOwn(SET_RESET, sec)) return;
    const [name, secs] = SET_RESET[sec], owner = currentKey;
    const keys = settingsChangedKeys(sec), bases = keys.map(k => k.split(':')[0]); if (!keys.length) { toast('이미 처음 값입니다.'); return; }
    const msg = `아래 ${keys.length}개를 처음 값으로 돌립니다. 다른 설정과 할 일은 그대로 둡니다.\n\n- ${keys.map(k => R.setxLabel(k)).join('\n- ')}`;
    const ok = typeof askConfirm === 'function' ? await askConfirm('처음 값으로', msg, '처음 값으로', true) : confirm(msg);
    if (!ok || owner !== currentKey) return;
    pushUndo('설정을 처음 값으로', Object.fromEntries(bases.map(k => [k, S.settings[k]])));
    for (const x of secs) for (const [k, v] of Object.entries(R.setxSectionReset(S.settings, x))) { if (!bases.includes(k)) continue; if (v === undefined) delete S.settings[k]; else S.settings[k] = v; }
    const saved = saveLocal(); applyLook(); schedule(); if (S.raw) reanalyze();
    renderNav(); renderHead(); renderMain();
    if (!saved) { toast('처음 값으로 바꿨지만 저장하지 못했습니다. 현재 화면에만 반영되어 있습니다.'); return; }
    toastUndo(`${name}을 처음 값으로 돌렸습니다.`);
  }
  function setDeptFilter(val = '') {
    const grid = $('#setDeptGrid');
    if (!grid) return;
    const kw = String(val || '').trim().toLowerCase();
    let shown = 0;
    for (const el of grid.querySelectorAll('[data-dept-item]')) {
      const hit = !kw || (el.dataset.deptItem || '').includes(kw);
      el.hidden = !hit;
      if (hit) shown++;
    }
    const empty = $('#setDeptEmpty');
    if (empty) empty.hidden = shown > 0;
  }
  function setDeptPickApply(depts) {
    const norm = typeof R.attTeamDeptScope === 'function' ? R.attTeamDeptScope({mode: 'pick', depts}) : {mode: 'pick', depts: []};
    const sv = typeof teamSetDeptScope === 'function'
      ? teamSetDeptScope(norm)
      : (() => { S.settings.teamDeptScope = norm; return saveLocal(); })();
    settingsSaveStatus(sv); settingsSecBars();
    if (!sv) toast('설정을 저장하지 못했습니다. 현재 화면에만 반영되어 있습니다. 저장 공간과 브라우저 설정을 확인하세요.');
    const box = $('#teamDeptPickBox');
    if (!box) { if (S.view === 'settings') renderMain(); return; }
    const sel = new Set(norm.depts), known = typeof teamKnownDepts === 'function' ? teamKnownDepts() : norm.depts;
    for (const btn of box.querySelectorAll('[data-act="setDeptToggle"]')) {
      const on = sel.has(btn.dataset.v);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
      const chk = btn.querySelector('.dept-chk');
      if (chk) chk.innerHTML = on ? ic('check') : '';
    }
    const stat = $('#setDeptStat');
    if (stat) stat.innerHTML = `선택 <b>${norm.depts.length}</b>개 · 전체 ${known.length}개 부서`;
    const allBtn = box.querySelector('[data-act="setDeptAll"]'), clrBtn = box.querySelector('[data-act="setDeptClear"]');
    if (allBtn) allBtn.disabled = !known.length || norm.depts.length >= known.length;
    if (clrBtn) clrBtn.disabled = !norm.depts.length;
    const note = box.querySelector('.set-dept-note');
    if (!norm.depts.length && !note) box.insertAdjacentHTML('beforeend', '<div class="muted set-dept-note">표시할 부서를 하나 이상 고르세요. 고르기 전까지는 우리 부서 기준으로 표시합니다.</div>');
    else if (norm.depts.length && note && /하나 이상 고르세요/.test(note.textContent || '')) note.remove();
  }
  function saveSettingField(el) {
    const st = S.settings, k = el.dataset.k;
    const allowed = ['roles.deptReceiver', 'roles.distributor', 'roles.sender', 'urgentWords', 'refreshMin', 'mailCount', 'notify', 'fontSize', 'font', 'theme', 'singleKeyShortcuts', 'readMarkConfirm', 'draftBudgetBreak', 'draftSqueeze', 'goodsTidy', 'resultPlanValues', 'toolShare', 'autoUpdate', 'updateEarly', 'startView', 'density', 'workStart', 'workEnd', 'teamDeptScope', 'teamDeptPick', 'attBinders', 'chatSave', 'chatChips', 'notifyHours', 'aiTeam', 'aiTeamReview', 'aiTeamMax', 'aiLead', 'aiWorker', 'aiLeadTier'];
    if (!k.startsWith('homeShow.') && !k.startsWith('notifyShow.') && !allowed.includes(k)) return;
    const choices = {refreshMin: ['0', '3', '5', '10', '30'], mailCount: ['50', '100', '200'], fontSize: ['s', 'm', 'l', 'xl'], font: ['noto', 'pretendard', 'kopub'], theme: ['light', 'dark'], startView: R.HOME_START_VIEWS, density: ['normal', 'compact'], teamDeptScope: ['mine', 'all', 'pick'], notifyHours: ['always', 'work'], aiTeam: ['auto', 'always', 'off'], aiTeamMax: ['4', '6', '8', '12'], aiLead: ['auto', 'gemini', 'openai', 'claude'], aiWorker: ['auto', 'gemini', 'openai', 'claude'], aiLeadTier: ['smart', 'fast']};
    if (choices[k] && !choices[k].includes(String(el.value))) { settingsSaveStatus(false, '설정값을 확인하세요. 저장하지 않았습니다.'); return; }
    const v = el.type === 'checkbox' ? el.checked : el.value;
    if (k === 'teamDeptScope' || k === 'teamDeptPick') {
      const prev = typeof R.attTeamDeptScope === 'function' ? R.attTeamDeptScope(st.teamDeptScope) : {mode: 'mine', depts: []};
      let next;
      if (k === 'teamDeptScope') next = v === 'pick' ? {mode: 'pick', depts: prev.depts} : {mode: v, depts: []};
      else {
        const d = String(el.value || '').trim();
        if (!d || d.length > 30) return;
        const list = v ? [...new Set([...prev.depts, d])] : prev.depts.filter(x => x !== d);
        next = {mode: 'pick', depts: list};
      }
      const norm = typeof R.attTeamDeptScope === 'function' ? R.attTeamDeptScope(next) : next;
      const sv = typeof teamSetDeptScope === 'function'
        ? teamSetDeptScope(norm)
        : (() => { if (norm.mode === 'mine') delete st.teamDeptScope; else st.teamDeptScope = norm; return saveLocal(); })();
      settingsSaveStatus(sv); settingsSecBars();
      if (!sv) toast('설정을 저장하지 못했습니다. 현재 화면에만 반영되어 있습니다. 저장 공간과 브라우저 설정을 확인하세요.');
      if (S.view === 'settings' && (k === 'teamDeptScope' ? (prev.mode === 'pick' || norm.mode === 'pick') : (!norm.depts.length || !prev.depts.length))) renderMain();
      return;
    }
    if (k.startsWith('notifyShow.')) { const id = k.slice(11); if (!['urgent', 'todo', 'auto'].includes(id)) return; const cur = (st.notifyOff || []).filter(x => x !== id); st.notifyOff = v ? cur : [...cur, id]; const sv = saveLocal(); settingsSaveStatus(sv); settingsSecBars(); return; }
    if (k.startsWith('homeShow.')) { const id = k.slice(9); if (!R.HOME_CARDS.some(c => c[0] === id)) return; const cur = R.homeHiddenCards(st).filter(x => x !== id); st.homeHide = v ? cur : [...cur, id]; const sv = saveLocal(); settingsSaveStatus(sv); settingsSecBars(); return; }
    if (k === 'workStart' || k === 'workEnd') { const next = {workStart: '09:00', workEnd: '18:00', ...st, [k]: v}, w = R.homeWorkHours(next); if (w.start !== next.workStart || w.end !== next.workEnd) { settingsSaveStatus(false, '근무 시작은 종료보다 1시간 이상 앞서야 합니다. 저장하지 않았습니다.'); renderMain(); return; } }
    // 끄는 순간 지난 대화가 지워지므로 먼저 묻는다. 그만두면 켜진 상태로 둔다.
    if (k === 'chatSave' && !v) {
      el.checked = true; const owner = currentKey, msg = '이 PC에 남아 있는 비서 대화 기록과 지금 대화창의 내용이 함께 지워집니다. 지운 기록은 되돌릴 수 없습니다.';
      Promise.resolve(typeof askConfirm === 'function' ? askConfirm('대화 기록 저장 끄기', msg, '끄고 지우기', true) : confirm(msg)).then(ok => {
        if (!ok || owner !== currentKey) return;
        S.settings.chatSave = false; if (typeof chatClear === 'function') chatClear(); store.del('chatHist'); // 화면에 남은 대화까지 비워야 다시 켤 때 되살아나지 않는다
        const saved = saveLocal(); if (S.view === 'settings') renderMain();
        settingsSaveStatus(saved); if (!saved) toast('설정을 저장하지 못했습니다. 저장 공간과 브라우저 설정을 확인하세요.');
      });
      return;
    }
    if (k.startsWith('roles.')) { st.roles = {...(st.roles || {}), [k.slice(6)]: v}; if (S.raw) reanalyze(); }
    else if (k === 'attBinders') { st.attBinders = R.attBinderNames(v); el.value = st.attBinders.join(', '); }
    else if (k === 'urgentWords') { st.urgentWords = String(v).split(',').map(w => w.trim()).filter(Boolean); if (S.raw) reanalyze(); }
    else if (k === 'refreshMin' || k === 'mailCount' || k === 'aiTeamMax') { st[k] = Number(v); if (k === 'refreshMin') schedule(); }
    else if (k === 'notify') { st.notify = v; for (const r of root.querySelectorAll('.si[data-dep="notify"]')) r.classList.toggle('si-off', !v); if (v && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(() => { if (S.view === 'settings') renderMain(); }); }
    else if (k === 'chatSave') { st.chatSave = true; if (typeof chatSave === 'function') chatSave(); }
    else st[k] = v;
    const saved = saveLocal(); applyLook();
    settingsSaveStatus(saved); settingsSecBars();
    if (!saved) toast('설정을 저장하지 못했습니다. 현재 화면에만 반영되어 있습니다. 저장 공간과 브라우저 설정을 확인하세요.');
    renderNav(); renderHead();
    if (k === 'notify' && S.view === 'settings') renderMain(); // 브라우저 허용 안내를 켜고 끈 상태에 맞춘다
  }
  // 설정 옮기기: 내보내기는 허용 목록 항목만 파일로, 가져오기는 검증 후 바뀌는 항목을 보여 주고 확인받아 덮어쓴다.
  function settingsExport() {
    if (getUserKey() !== currentKey) { toast('계정이 변경되어 설정 내보내기를 중단했습니다.'); return; }
    try {
      download(R.setxFileName(), R.setxBuild(S.settings, {version: VERSION}), 'application/json;charset=utf-8');
      toast('다운로드를 시작했습니다. 개인정보가 담길 수 있으니 공유하지 마세요.');
    } catch { toast('설정을 내보내지 못했습니다. 브라우저 설정을 확인하세요.'); }
  }
  async function settingsImport(input) {
    const f = input.files && input.files[0];
    input.value = '';
    if (!f) return;
    if (f.size > 512 * 1024) { toast('설정 파일이 너무 큽니다. GW 비서에서 내보낸 파일인지 확인하세요.'); return; }
    const importKey = currentKey;
    if (getUserKey() !== importKey) { toast('계정이 변경되어 설정 가져오기를 중단했습니다.'); return; }
    let text;
    try { text = await f.text(); } catch { toast('파일을 읽지 못했습니다.'); return; }
    if (currentKey !== importKey || getUserKey() !== importKey) { toast('계정이 변경되어 설정 가져오기를 중단했습니다.'); return; }
    const r = R.setxParse(text, S.settings);
    if (!r.ok) { toast(r.error); return; }
    if (!r.changed.length) { toast(r.skipped.length ? '가져올 수 있는 설정은 이미 같습니다. 형식이 맞지 않아 건너뛴 항목: ' + r.skipped.join(', ') : '이 PC의 설정이 파일 내용과 이미 같습니다.'); return; }
    const date = r.exportedAt ? new Date(r.exportedAt) : null;
    const when = date && !isNaN(date.getTime()) ? date.toLocaleString('ko-KR') : '';
    const msg = `${when ? when + '에 내보낸 ' : ''}설정 파일로 아래 항목을 바꿉니다.\n\n- ${r.changed.map(c => c.label).join('\n- ')}${r.skipped.length ? '\n\n형식이 맞지 않아 건너뛰는 항목: ' + r.skipped.join(', ') : ''}\n\n이 PC의 해당 설정은 파일 내용으로 덮어쓰입니다. 계속할까요?`;
    if (!(typeof askConfirm === 'function' ? await askConfirm('설정 가져오기', msg, '바꾸기') : confirm(msg))) return;
    if (currentKey !== importKey || getUserKey() !== importKey) { toast('계정이 변경되어 설정 가져오기를 중단했습니다.'); return; }
    let next;
    try {
      if (currentKey === 'default') throw new Error('no account');
      const stored = LS.get(getPrefix() + 'settings');
      next = mergeLocal(localBaseline.settings, S.settings, {...DEFAULT_SETTINGS, budget: [], ...(stored === null ? {} : JSON.parse(stored))});
      const gc = r.patch.gcal ? {...r.patch.gcal, synced: (next.gcal || {}).synced, syncedScope: (next.gcal || {}).syncedScope} : undefined;
      next = {...next, ...r.patch};
      if (gc) { if (!gc.synced) delete gc.synced; if (!gc.syncedScope) delete gc.syncedScope; next.gcal = gc; }
      const raw = JSON.stringify(next), baseline = JSON.parse(raw);
      LS.set(getPrefix() + 'settings', raw);
      S.settings = next; localBaseline.settings = baseline;
    } catch { toast('설정을 저장하지 못해 적용하지 않았습니다. 다른 자료는 저장하지 않았습니다. 저장 공간을 확인하세요.'); return; }
    if (bc) try { bc.postMessage({type: 'sync', user: currentKey}); } catch {}
    applyLook(); schedule();
    if (S.raw) reanalyze();
    renderNav(); renderHead(); renderMain();
    toast(`설정 ${r.changed.length}개 항목을 가져왔습니다.`);
  }
  function settingsSaveStatus(ok, message = '') {
    const el = $('#setSaved');
    if (!el) return;
    clearTimeout(settingsSaveStatus.timer);
    el.classList.add('on');
    el.textContent = message || (ok ? '저장됨' : '저장 실패 · 변경값은 현재 화면에만 반영됨');
    if (ok) settingsSaveStatus.timer = setTimeout(() => el.classList.remove('on'), 1600);
  }
  let budgetSettingsDraft = null;
  function budgetSettingRows() {
    if (!budgetSettingsDraft || budgetSettingsDraft.owner !== S.settings) budgetSettingsDraft = {owner: S.settings, rows: S.settings.budget.map(b => ({...b}))};
    return budgetSettingsDraft.rows;
  }
  function readBudgetDraft() {
    const rows = [];
    root.querySelectorAll('#budgetRows input').forEach(i => { (rows[Number(i.dataset.i)] ||= {})[i.dataset.b] = i.value.trim(); });
    budgetSettingRows(); budgetSettingsDraft.rows = rows;
    return rows;
  }
  function budgetRowAdd() {
    readBudgetDraft().push({project: '', filter: '', label: ''});
    renderMain();
    settingsSaveStatus(false, '예산 행 편집 중 · 사업 코드 입력 후 저장됩니다');
  }
  function budgetRowDel(index) {
    const rows = readBudgetDraft();
    if (!Number.isInteger(index) || index < 0 || index >= rows.length) return;
    rows.splice(index, 1); renderMain(); saveBudgetRows();
  }
  function saveBudgetRows() {
    const rows = readBudgetDraft();
    const invalid = rows.some(b => !/^[A-Za-z0-9가-힣]+$/.test(b.project || ''));
    if (invalid) {
      settingsSaveStatus(false, '예산 행 편집 중 · 저장하지 않음');
      toast('예산 사업 코드를 확인하세요. 영문·숫자·한글만 입력할 수 있으며, 수정 전까지 저장하지 않습니다.');
      return false;
    }
    const old = S.settings.budget;
    // 이 화면에 칸이 없는 것(그룹, 세목이 든 단위사업)은 그대로 이어 준다
    S.settings.budget = rows.map(b => { const was = old.find(x => x && x.project === b.project && (x.filter || '') === (b.filter || '')) || {}; return {project: b.project, filter: b.filter || '', label: b.label || '', ...(was.group ? {group: was.group} : {}), ...(was.h ? {h: was.h, hn: was.hn || ''} : {})}; });
    const saved = saveLocal();
    if (!saved) {
      S.settings.budget = old;
      settingsSaveStatus(false);
      toast('예산 설정을 저장하지 못했습니다. 편집값을 유지했습니다. 저장 공간과 브라우저 설정을 확인한 뒤 다시 시도하세요.');
      return false;
    }
    budgetForgetTable();
    settingsSaveStatus(true);
    return true;
  }
  function resetDoneMarks() {
    pushUndo('숨기기·미루기 초기화');
    resetQueueMarks();
    const saved = saveLocal(); render();
    if (!saved) { toast('초기화 표시를 저장하지 못했습니다. 현재 화면에만 반영되어 있습니다.'); return; }
    toastUndo('숨기기·미루기만 지웠습니다. 보드 계획과 할 일·기한은 유지됩니다.');
  }
