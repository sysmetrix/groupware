// GW 비서 · 버전과 업데이트 내역
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  /** from: 지난번에 본 버전. 있으면(자동으로 뜬 창) 그 뒤에 바뀐 것을 맨 위에 묶어 보인다. 직접 열어도 여기까지 본 것으로 적는다. */
  function openChangelog(from = '') {
    S.paletteOpen = true;
    if (typeof saveLocal === 'function' && (S.settings.seenVersion !== VERSION || from)) { S.settings.seenVersion = VERSION; if (from) S.settings.newsDay = R.usageDay(); saveLocal(); }
    const EXT_MIN_VER = '1.279.0'; // 부천시 공고 읽기(정책 동향)가 이 판부터 확장에 있다
    const up = store.get('updateInfo', null);
    const upOk = up && /^\d+\.\d+\.\d+$/.test(up.latest || '');
    const newer = upOk && R.compareVersions(up.latest, VERSION) > 0, back = typeof updBack === 'function' && updBack(up), hold = newer && S.settings.autoUpdate !== false && typeof updWait === 'function' ? updWait(up) : 0;
    const isLite = typeof allowed === 'function' && !allowed('aiAssistant');
    const extVer = typeof document !== 'undefined' && document.documentElement ? String(document.documentElement.getAttribute('data-bwyfgw-ext') || '').trim() : '';
    const extOld = !!(extVer && /^\d+\.\d+\.\d+$/.test(extVer) && R.compareVersions(extVer, EXT_MIN_VER) < 0);
    const all = Array.isArray(R.CHANGELOG) ? R.CHANGELOG : [];
    const detailed = all.filter(c => Array.isArray(c.items) && c.items.length);
    const older = all.filter(c => !Array.isArray(c.items) || !c.items.length);
    const isNew = c => from && R.compareVersions(c.v, from) > 0 && R.compareVersions(c.v, VERSION) <= 0, news = detailed.filter(isNew);
    const row = (c, i) => {
      const pts = c.items.flatMap(x => String(x || '').split(/\s*\|\s*/).map(s => s.trim()).filter(Boolean));
      const isCur = c.v === VERSION;
      return `<details class="cl-item${isCur ? ' cur' : ''}" ${i < 3 ? 'open' : ''}><summary class="cl-sum"><div class="cl-sum-main"><div class="cl-top"><b class="cl-ver">v${esc(c.v)}</b>${isCur ? '<span class="bdg confirm">현재 버전</span>' : ''}<span class="cl-date">${esc(c.date)}</span></div><div class="cl-title">${esc(c.title)}</div></div></summary><ul class="cl-ul">${pts.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
    };
    // 새것이 많으면 제목만 펼쳐 두고, 세 개까지는 내용도 편다.
    const detailRows = news.length ? `<div class="cl-count"><b>지난번 확인 뒤 바뀐 것 ${news.length}건</b>${news.length > 3 ? ' · 제목을 누르면 내용이 보입니다' : ''}</div>${news.map((c, i) => row(c, news.length > 3 ? 9 : i)).join('')}${news.length < detailed.length ? '<div class="cl-count">이전 업데이트</div>' : ''}${detailed.filter(c => !isNew(c)).map(c => row(c, 9)).join('')}` : detailed.map(row).join('');
    const olderRows = older.length
      ? `<div class="cl-older-sec"><div class="cl-older-h">이전 버전 요약 <span class="muted">(${older.length}건 · 자세한 내용은 <a href="https://github.com/sysmetrix/groupware/releases" target="_blank" rel="noopener">GitHub 릴리스</a>)</span></div><ul class="cl-older">${older.map(c => `<li class="cl-old-row"><b class="cl-old-ver">v${esc(c.v)}</b><span class="cl-old-date">${esc(c.date)}</span><span class="cl-old-t">${esc(c.title)}</span></li>`).join('')}</ul></div>`
      : '';
    const vInfo = versionInfo();
    const subMeta = [`수집기 v${GW.version}`, extVer ? `확장 v${extVer}` : '', vInfo.applied ? `${vInfo.applied} 적용${vInfo.from ? ` (이전 v${vInfo.from})` : ''}` : ''].filter(Boolean).join(' · ');
    const totalCount = R.CHANGELOG_ALL || all.length;
    const countLine = totalCount > all.length
      ? `전체 ${totalCount}개 버전 중 최근 ${all.length}개 표시 · <a href="https://github.com/sysmetrix/groupware/releases" target="_blank" rel="noopener">GitHub 전체 릴리스 보기</a>`
      : `전체 ${totalCount}개 버전`;
    const dlBtns = isLite
      ? `<a class="btn sm" href="https://github.com/sysmetrix/groupware/releases/latest/download/gw-bisu-extension-lite.zip" target="_blank" rel="noopener">${ic('down')}배포판 내려받기</a>`
      : `<a class="btn sm" href="https://github.com/sysmetrix/groupware/releases/latest/download/gw-bisu-extension-lite.zip" target="_blank" rel="noopener" title="AI·외부 연결을 뺀 직원용 배포판 설치 파일(zip)">${ic('down')}배포판 내려받기</a><a class="btn sm" href="https://sysmetrix.github.io/groupware/gw-bisu-extension.zip" target="_blank" rel="noopener" title="AI·구글 일정 포함 전체판 설치 파일(zip)">${ic('down')}전체판 내려받기</a><a class="btn sm ghost" href="https://sysmetrix.github.io/groupware/" target="_blank" rel="noopener">${ic('ext')}시작 페이지</a>`;
    $('#overlay').innerHTML = `<div class="modal" data-act="closeOverlay"><div class="dlg cl-dlg" data-stop="1" role="dialog" aria-label="업데이트 내역" data-changelog="1">
      <div class="cl-head">
        <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
        <div class="cl-head-title"><h2>업데이트 내역</h2>${back ? '<span class="bdg urgent">문제가 있어 거둬들인 버전</span>' : newer ? `<span class="bdg urgent">새 버전 v${esc(up.latest)} 있음</span>` : upOk ? '<span class="bdg confirm">최신 버전</span>' : '<span class="bdg info">최신 여부 확인 전</span>'}${extOld ? '<span class="bdg check">확장 교체 권장</span>' : ''}</div>
        <div class="cl-meta"><b>현재 v${esc(VERSION)}</b><span class="muted">${esc(subMeta)}</span></div>
        <div class="acts cl-acts">${newer || back ? `<button class="btn sm primary" data-act="updateNow">${ic('refresh')}${back ? '이전 버전 ' : '지금 '}v${esc(up.latest)}(으)로 ${back ? '돌아가기' : '바꾸기'}</button>` : ''}<button class="btn sm" data-act="govUpdate">업데이트 확인</button>${dlBtns}</div>
        ${newer ? `<div class="cl-note">누르면 이 화면에서 바로 새 버전으로 바뀝니다. 설정과 할 일은 그대로 남습니다. ${hold ? `먼저 받는 PC에서 확인하는 중이라, 이 PC는 ${esc(new Date(hold).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit'}))}부터 저절로 바뀝니다.` : '자동 업데이트가 켜져 있으면 GW 비서를 닫았을 때 저절로 바뀝니다.'}</div>` : ''}
        ${extOld ? `<div class="cl-note">설치된 확장 파일(<b>v${esc(extVer)}</b>)이 오래되었습니다. 위 <b>${isLite ? '배포판 내려받기' : '전체판 내려받기'}</b>로 기존 확장 폴더에 덮어쓴 뒤 크롬 확장(<code>chrome://extensions</code>)을 새로고침하세요. (<code>policy.js</code>는 유지)</div>` : ''}
      </div>
      <div class="cl-body">
        <div class="cl-count">${countLine}</div>
        ${detailRows}${olderRows}
      </div>
    </div></div>`;
  }
