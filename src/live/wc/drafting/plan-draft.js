// GW 비서 · 운영·참가계획서 기안 준비 모달 (담당 사업 우선 추천 · 기존 본문 계승 · 참조 문서 기록물철 자동 반영 · 2열 미리보기)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const planValidBinder = b => {
    const s = String(b || '').trim();
    return s && !/^접수문서/.test(s) ? s : '';
  };

  function planFormatBody(raw) {
    const src = R.draftParas(raw || '');
    const out = [];
    let inAttach = false;
    for (const line of src) {
      const tr = line.trim();
      if (!tr) {
        if (out.length && out[out.length - 1] !== '') out.push('');
        continue;
      }
      if (/^붙임(?:\s|$)/.test(tr)) {
        if (out.length && out[out.length - 1] !== '') out.push('');
        out.push(tr.replace(/^붙임\s+/, '붙임  '));
        inAttach = true;
        continue;
      }
      if (inAttach) { out.push('      ' + tr); continue; }
      const head = tr.match(/^([가-하]|\d{1,2})\.\s+(.*)$/), lab = head && head[2].match(R.PLAN_LABEL), item = lab && [tr, head[1], lab[1], lab[2]]; // 시각의 쌍점(14:00)은 항목 이름으로 보지 않는다
      if (/^\d+\.\s/.test(tr) && !(item && /^ {2,}/.test(line))) { out.push((/^ {2,}\d{1,2}\.\s+\d/.test(line) ? '  ' : '') + tr.replace(/^(\d+\.)\s+/, '$1 ')); continue; }
      if (item) {
        out.push(`  ${item[1]}. ${item[2].trim()}${item[3].trim() ? ' ' + item[3].trim() : ' '}`);
        continue;
      }
      if (/^([가-하])\.\s+/.test(tr)) { out.push('  ' + tr); continue; }
      if (/^([-·○●※•]|\d+\))/.test(tr)) { out.push('    ' + tr); continue; }
      out.push(line.replace(/\s+$/, ''));
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return R.draftView(out).replace(/\n/g, '\r\n');
  }

  function planBudgetProjects() {
    const list = Array.isArray(S?.settings?.budget) ? S.settings.budget : [];
    const seen = new Set(), out = [];
    for (const b of list) {
      if (b && b.h) continue; // 세목은 사업 이름이 아니다
      const name = String((b && (b.label || b.project)) || '').trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push({name, project: String(b.project || name)});
    }
    return out;
  }

  function planDocPool(joinMode) {
    const learned = typeof patLoad === 'function' ? patLoad().docs : {};
    const sub = (typeof getPendingPlansList === 'function' && getPendingPlansList.sub) ? getPendingPlansList.sub : {};
    const merged = {...sub, ...learned};
    const isJoin = t => /참가\s*계획|교육\s*참가/.test(String(t || ''));
    return Object.values(merged)
      .filter(d => d && /^일반기안문/.test(d.form || '일반기안문') && /계획(\(안\)|\(변경\))?$/.test(String(d.title || '').trim()) && !/결과/.test(d.title || '') && (!d.binder || !/^접수문서/.test(d.binder)))
      .filter(d => (joinMode ? isJoin(d.title) : !isJoin(d.title)))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }

  function planRecommendBinders(projects, title, srcDoc, joinMode = false, pinnedBinder = '') {
    const learned = Object.values(typeof patLoad === 'function' ? patLoad().docs : {})
      .filter(d => d && planValidBinder(d.binder) && /^일반기안문/.test(d.form || '일반기안문'));
    const scores = new Map();
    const bump = (b, pts) => { const v = planValidBinder(b); if (v) scores.set(v, (scores.get(v) || 0) + pts); };
    if (pinnedBinder) bump(pinnedBinder, 100);
    if (srcDoc && srcDoc.binder) bump(srcDoc.binder, 60);
    const projTokens = projects.flatMap(p => R.patternTokens(p.name));
    const titleTokens = R.patternTokens(title || '');
    for (const d of learned) {
      if (!joinMode && /직원교육/.test(d.binder) && !/교육|연수|아카데미|참가/.test(title || '')) continue;
      const dt = R.patternTokens(d.title || '');
      let s = 1;
      for (const t of titleTokens) if (dt.includes(t)) s += 8;
      for (const t of projTokens) if (dt.includes(t)) s += 5;
      bump(d.binder, s);
    }
    planRecommendBinders.scores = scores;
    return [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([b]) => b).slice(0, 8);
  }

  function planBestMatch(pool, query) {
    const tk = R.patternTokens(query || '');
    if (!tk.length || !pool.length) return null;
    let best = null;
    for (const d of pool) {
      const dt = R.patternTokens(d.title || '');
      let s = 0;
      for (const t of tk) if (dt.includes(t)) s += t.length >= 3 ? 2 : 1;
      if (s > 0 && (!best || s > best.s || (s === best.s && !!d.body && !best.d.body))) best = {s, d};
    }
    return best ? best.d : null;
  }

  // 지시에서 넣은 값을 창 위에 한 줄로 알린다(넣은 칸, 지난 값을 바꾼 칸, 넣지 못한 값)
  function planHintNote(sk) {
    if (!sk) return '';
    const parts = [];
    if (sk.filled && sk.filled.length) parts.push(`지시에서 읽은 ${sk.filled.join('·')}을(를) 본문에 넣었습니다.`);
    for (const n of sk.notes || []) if (/지시한 값|넣을 칸이 없어/.test(n)) parts.push(n);
    return parts.length ? parts.join(' ') + ' 맞는지 확인하세요.' : '';
  }

  async function askPlanDraft() {
    closeOverlay();
    S.paletteOpen = true;
    const ov = $('#overlay');
    const year = typeof R === 'object' && R && typeof R.kstNow === 'function' ? R.kstNow(new Date()).y : new Date().getFullYear();
    const december = typeof R === 'object' && R && typeof R.kstNow === 'function' && R.kstNow(new Date()).m === 12;
    const projects = planBudgetProjects();
    if (typeof getPendingPlansList === 'function' && !Object.keys(getPendingPlansList.sub || {}).length && typeof GW === 'object' && GW && typeof GW.submittedRange === 'function') {
      try {
        const sub = await Promise.race([GW.submittedRange({days: 365, size: 1000}), new Promise(r => setTimeout(() => r(null), 2000))]);
        if (sub && Array.isArray(sub.docs)) {
          const map = {};
          for (const d of sub.docs) if (/^일반기안문/.test(d.form || '') && /(계획|결과보고)/.test(d.title || '')) map[d.docId] = {id: d.docId, ti: d.tiKeyCode, title: d.title, form: d.form, docNo: d.docNo, date: d.date, unlearned: true};
          getPendingPlansList.sub = map;
        }
      } catch {}
    }
    // AI 업무 지시창에서 왔으면(1분 안) 지시문의 사업명·일시·장소·대상·참가비·예산을 읽어 둔다. 한 번 쓰면 지운다.
    const hint = S.planHint && Date.now() - S.planHint.at < 60000 && typeof R === 'object' && R && typeof R.planValuesFromText === 'function' ? R.planValuesFromText(S.planHint.text) : null;
    S.planHint = null;
    const hintVals = hint && Object.keys(hint).some(k => k !== 'name') ? hint : null;
    const st = {kind: '운영', project: '', title: hint && hint.name ? `${year}년『${hint.name}』` : '', srcId: '', keepContent: true, binder: '', binderSrc: '', bodyText: '', bodyTouched: false, loadingSrc: false, files: [], attBase: '', attBaseText: '', attAuto: '', bodyFrom: '', names: '', stale: [], srcErr: '', loadTok: null, autoTitle: '', titleNote: ''};
    // 고른 지난 계획서로 빈 제목을 채운다. 사용자가 적은 제목은 바꾸지 않는다(autoTitle과 같을 때만 비서가 넣은 제목이다).
    const titleFrom = src => {
      if (!src || (st.title.trim() && st.title !== st.autoTitle) || typeof R.planTitleForYear !== 'function') return;
      const old = String(src.title || '').trim(); st.title = st.autoTitle = R.planTitleForYear(old, year);
      st.titleNote = st.title === old ? '지난 계획서 제목을 넣었습니다.' : st.title === R.planTitleForYear(old) ? '지난 계획서 제목에서 (변경)·(안)만 뺐습니다.' : '지난 계획서 제목에서 연도만 바꿨습니다.';
    };
    const titleNoteHtml = () => {
      if (!st.titleNote || st.title !== st.autoTitle) return '';
      const next = december && R.planTitleForYear(st.title, year + 1) !== st.title;
      return `<div class="pl-note" id="plTitleNote">${esc(st.titleNote)}${next ? ` <button type="button" class="btn sm ghost" data-pl-act="nextYear">${year + 1}년으로</button>` : ''}</div>`;
    };
    // 붙임 줄: 켜 둔 파일에 맞춘다. attBase는 틀의 붙임, attAuto는 비서가 마지막으로 적은 붙임(이것과 다르면 사용자가 고친 것이라 두고 알린다).
    const attLines = () => R.draftAttachLines(draftFilesOn(st.files).map(f => f.name));
    const attApply = text => { const l = attLines(), out = l.length || st.attBase ? R.withAttachBlock(text, l.length ? l : st.attBaseText) : R.withAttachBlock(text, ''); st.attAuto = R.attachBlockOf(out); return out; };
    const buildBody = () => {
      const pool = planDocPool(st.kind === '참가');
      const src = pool.find(d => d.id === st.srcId) || null;
      const fullTitle = st.title.trim() ? (/계획\s*(\([^)]*\))?$/.test(st.title.trim()) ? st.title.trim() : `${st.title.trim()} ${st.kind}계획`) : `${year}년 사업 ${st.kind}계획`;
      let sk = R.buildPlanSkeleton(typeof patModel === 'function' ? patModel() : null, {title: fullTitle, sourceDoc: src && src.body ? src : null, keepContent: st.keepContent, named: !!st.title.trim(), dept: (S.raw && S.raw.principal && S.raw.principal.deptName) || ''});
      st.bodyFrom = sk && src && src.body && st.keepContent ? src.id : ''; st.names = sk && sk.namesOnly ? sk.basis || '' : '';
      if (sk && hintVals && typeof R.applyPlanValues === 'function') { sk = R.applyPlanValues(sk, hintVals); st.hintNote = planHintNote(sk); }
      st.stale = (sk && sk.stale) || [];
      if (sk && sk.text && typeof R.draftLayout === 'function') sk = {...sk, text: draftLay(sk.text)}; // 줄바꿈 자리까지 미리 보인다
      if (sk && sk.text && typeof R.attachBlockOf === 'function') {
        st.attBase = R.attachBlockOf(sk.text); st.attBaseText = st.attBase ? String(sk.text).split(/\r\n?|\n/).filter(x => x.trim()).slice(-st.attBase.split('\n').length).join('\n') : ''; st.attAuto = st.attBase;
        if (attLines().length) sk = {...sk, text: attApply(sk.text)};
      }
      return {sk, src, fullTitle};
    };

    // 이어받은 지난 값 가운데 본문에 아직 그대로 있는 항목 이름들
    const staleLeft = text => { const flat = s => String(s || '').replace(/\s+/g, ''), t = flat(text); return [...new Set(st.stale.filter(x => t.includes(flat(x.text))).map(x => x.label))]; };
    const staleSay = text => { const l = staleLeft(text); return l.length ? `지난 계획서의 값입니다. 이번 사업에 맞게 고치세요: ${l.join('·')}` : ''; };

    return new Promise(resolve => {
      let settled = false;
      const obs = new MutationObserver(() => { if (!ov.querySelector('#plOk') && !settled) { settled = true; obs.disconnect(); resolve(null); } });
      const done = v => { if (settled) return; settled = true; obs.disconnect(); closeOverlay(); resolve(v); };

      const syncMetaPills = () => {
        const lines = st.bodyText ? st.bodyText.replace(/\r\n?/g, '\n').split('\n') : [];
        const statEl = $('#plBodyStats');
        if (statEl) statEl.textContent = `${lines.length}줄`;
        const old = $('#plStale'); if (old) old.textContent = staleSay(st.bodyText);
      };

      const loadSourceIfNeeded = async (doc, syncBinder = true) => {
        if (!doc || (doc.body && doc.lay && (!syncBinder || planValidBinder(doc.binder))) || typeof readDocPattern !== 'function') return doc;
        const tok = st.loadTok = {}, owner = typeof currentKey === 'undefined' ? '' : currentKey;
        st.loadingSrc = true; st.srcErr = '';
        if (!st.bodyTouched) { const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; } // 앞서 고른 문서의 본문을 남겨 두지 않는다
        paint();
        const loaded = await readDocPattern(doc).catch(() => null), good = !!(loaded && !loaded.err);
        if (owner !== (typeof currentKey === 'undefined' ? '' : currentKey)) return doc;
        if (good && typeof patSaveDoc === 'function') patSaveDoc(loaded);
        // 그사이 창을 닫았거나 다른 계획서를 골랐으면 화면과 기록물철을 건드리지 않는다.
        if (settled || st.loadTok !== tok || st.srcId !== doc.id) return doc;
        st.loadingSrc = false; st.loadTok = null;
        if (!(planDocPool(st.kind === '참가').find(d => d.id === doc.id) || {}).body) st.srcErr = '고른 계획서의 본문을 조회하지 못해 항목 이름만 두었습니다. 다시 고르거나 직접 입력해 주세요.';
        if (good) {
          const lb = planValidBinder(loaded.binder);
          if (lb && (syncBinder || !st.binder)) { st.binder = lb; st.binderSrc = 'ref'; }
        }
        if (!st.bodyTouched) { const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; }
        paint();
        return loaded || doc;
      };

      let drawn = false; // 이 창을 한 번이라도 그렸는지(앞에 열렸던 창의 표시는 잇지 않는다)
      const paint = () => {
        const pool = planDocPool(st.kind === '참가');
        const src = pool.find(d => d.id === st.srcId) || null;
        const binders = planRecommendBinders(projects, st.title || st.project, src, st.kind === '참가', st.binder);
        if (!st.bodyTouched && !st.bodyText) { const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; }
        const lines = st.bodyText ? st.bodyText.replace(/\r\n?/g, '\n').split('\n') : [];
        const binderBadge = st.binder
          ? (st.binderSrc === 'ref' ? '<span class="pl-badge">참조 문서 기준 자동 선택</span>' : '<span class="pl-badge muted">선택됨</span>')
          : '<span class="pl-note">직접 고른 기록물철만 적용합니다</span>';
        const projChips = projects.length
          ? `<div class="pl-sec"><div class="pl-sec-head"><span class="pl-lbl">내 담당 사업</span><span class="pl-note">예산 집행 지정 기준</span></div><div class="pl-chips">${projects.map(p => `<button type="button" class="pl-chip${st.project === p.name ? ' on' : ''}" data-pl-act="proj" data-v="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div></div>`
          : '';
        const binderChips = `<div class="pl-sec"><div class="pl-sec-head"><span class="pl-lbl">기록물철</span>${binderBadge}</div><div class="pl-chips"><button type="button" class="pl-chip${!st.binder ? ' on' : ''}" data-pl-act="binder" data-v="">선택 안 함</button>${binders.map(b => `<button type="button" class="pl-chip${st.binder === b ? ' on' : ''}" data-pl-act="binder" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div></div>`;
        const srcOpts = `<option value="">참고할 기존 ${st.kind}계획서 선택 안 함 (항목 이름만)</option>` + pool.map(d => `<option value="${esc(d.id)}"${d.id === st.srcId ? ' selected' : ''}>${esc(d.title)}${d.docNo ? ' · ' + esc(d.docNo) : ''}${d.body ? '' : ' (선택 시 본문·기록물철 읽음)'}</option>`).join('');

        const typed = drawn && ov.firstElementChild?.dataset?.touched === '1';
        ov.innerHTML = `<div class="modal" data-act="closeOverlay"><section class="dlg pl-dlg" data-stop="1" role="dialog" aria-label="운영·참가계획 기안 준비">`
          + `<div class="pl-head"><div class="pl-head-main"><div class="pl-head-top"><span class="rpt-eyebrow">기안 준비 · 일반기안문</span><span class="pl-pill">${esc(st.kind)}계획</span>${st.binder ? `<span class="pl-pill ok">${esc(st.binder)}</span>` : '<span class="pl-pill muted">기록물철 미선택</span>'}</div><h2>운영·참가계획 작성</h2></div><button type="button" class="btn icon ghost" data-pl-act="close" aria-label="닫기">×</button></div>`
          + `<div class="pl-grid">`
          + `<div class="pl-side">`
          + `<div class="pl-seg" role="radiogroup" aria-label="계획서 유형"><button type="button" class="pl-seg-btn${st.kind === '운영' ? ' on' : ''}" data-pl-act="kind" data-v="운영" aria-pressed="${st.kind === '운영'}">운영계획</button><button type="button" class="pl-seg-btn${st.kind === '참가' ? ' on' : ''}" data-pl-act="kind" data-v="참가" aria-pressed="${st.kind === '참가'}">참가계획 (교육·행사)</button></div>`
          + projChips
          + `<div class="pl-sec"><label class="pl-field"><span class="pl-lbl">기안 제목</span><input class="inp pl-inp" id="plTitle" value="${esc(st.title)}" placeholder="예) ${year}년『사업명』 ${st.kind}계획" autocomplete="off"></label>${titleNoteHtml()}</div>`
          + `<div class="pl-sec"><div class="pl-sec-head"><span class="pl-lbl">참고할 기존 ${st.kind}계획서</span><label class="pl-chk"><input type="checkbox" id="plKeep"${st.keepContent ? ' checked' : ''}><span>기존 본문 유지</span></label></div><select class="inp pl-inp" id="plSrc">${srcOpts}</select>${st.loadingSrc ? '<div class="pl-loading">선택한 계획서의 본문과 기록물철을 읽어오는 중…</div>' : st.srcErr ? `<div class="pl-ai-err" role="alert">${esc(st.srcErr)}</div>` : !src ? (st.names ? `<div class="pl-note">최근 계획서 “${esc(st.names)}”의 항목 이름만 썼습니다.</div>` : '') : src ? `<div class="pl-note">참조: ${esc(src.title)}${src.binder ? ` · 기록물철 ${esc(src.binder)}` : ''}</div>` : ''}</div>`
          + binderChips
          + `<div class="pl-sec"><div class="pl-sec-head"><span class="pl-lbl">붙임 파일</span><span class="pl-note" id="plAttNote"></span></div><div class="dfp" id="plFiles"></div></div>`
          + `</div>`
          + `<div class="pl-preview">`
          + `<div class="pl-prev-bar"><div class="pl-prev-title"><span class="pl-lbl">기안 본문 미리보기 · 직접 수정</span><span class="pl-badge muted" id="plBodyStats">${lines.length}줄</span></div><div class="pl-prev-acts"><button type="button" class="btn sm ghost" data-pl-act="format">서식 정리</button><button type="button" class="btn sm ghost" data-pl-act="rebuild">참고 계획서로 다시 채우기</button>${typeof teamDraftPlanReview === 'function' && typeof aiReady === 'function' && aiReady() ? '<button type="button" class="btn sm ghost" data-pl-act="aiReview">AI 팀 검토</button>' : ''}</div></div>`
          + (st.hintNote && !st.bodyTouched ? `<div class="muted" id="plHint" role="status" style="font-size:13px;margin:4px 0 6px">${esc(st.hintNote)}</div>` : '')
          + `<div class="muted" id="plStale" role="status" style="font-size:13px;margin:4px 0 6px">${esc(staleSay(st.bodyText))}</div>`
          + `<div class="pl-paper"><textarea class="pl-textarea" id="plBody" spellcheck="false">${esc(st.bodyText)}</textarea></div>`
          + (st.ai && st.ai.phase ? `<div class="pl-ai" role="status">${st.ai.phase === 'ask' ? `<p>${esc(typeof teamDraftConsentText === 'function' ? teamDraftConsentText('기안 제목과 본문(앞 6,000자)', st.ai.allow) : '기안 제목과 본문을 외부 AI로 보냅니다.')}</p><div class="acts"><button type="button" class="btn sm primary" data-pl-act="aiGo">보내고 검토</button><button type="button" class="btn sm ghost" data-pl-act="aiNo">취소</button></div>` : st.ai.phase === 'busy' ? '<p class="muted"><span class="spin"></span> 검토 담당이 본문을 확인하는 중…</p>' : st.ai.phase === 'err' ? `<p class="pl-ai-err">${esc(st.ai.text || '검토하지 못했습니다.')}</p><button type="button" class="btn sm ghost" data-pl-act="aiNo">닫기</button>` : `<p><b>AI 팀 검토</b> · ${st.ai.items.length ? `고칠 점 ${st.ai.items.length}개` : '고칠 점을 찾지 못했습니다'}${st.ai.summary ? ' · ' + esc(st.ai.summary) : ''}</p>${st.ai.items.length ? `<ol class="pl-ai-list">${st.ai.items.map(x => `<li>${x.where ? `<b>${esc(x.where)}</b> · ` : ''}${esc(x.problem)}${x.fix ? `<div class="muted">→ ${esc(x.fix)}</div>` : ''}</li>`).join('')}</ol>` : ''}<div class="muted u-fs-12px">본문은 바꾸지 않았습니다. 필요한 곳만 직접 고쳐 주세요. AI 검토는 틀릴 수 있습니다.</div><button type="button" class="btn sm ghost" data-pl-act="aiNo">닫기</button>`}</div>` : '')
          + `<div class="pl-prev-foot">앞을 10칸 넘게 띄운 줄은 윗줄에 이어진 줄로 넣습니다. 조금 넘치는 줄은 기안 창에서 자간을 좁혀 한 줄에 맞춥니다.</div>`
          + `</div>`
          + `</div>`
          + `<div class="pl-foot"><div class="pl-foot-msg"><div id="plErr" role="alert"></div><span class="att-hint">다 채우면 임시저장까지 합니다(상신 안 함) · Ctrl+Enter로 반영</span></div><div class="acts"><button type="button" class="btn" id="plNo">취소</button><button type="button" class="btn primary" id="plOk"${st.loadingSrc ? ' disabled' : ''}>기안 화면에 반영</button></div></div>`
          + `</section></div>`;

        drawn = true;
        if (typed && ov.firstElementChild) ov.firstElementChild.dataset.touched = '1'; // 다시 그려도 '적던 내용 있음'을 잇는다(core/events.js overlayDiscardAsk)
        const dlg = ov.querySelector('.pl-dlg');
        const titleEl = $('#plTitle'), srcEl = $('#plSrc'), keepEl = $('#plKeep'), bodyEl = $('#plBody'), errEl = $('#plErr');
        if (titleEl) titleEl.addEventListener('input', () => { st.title = titleEl.value; $('#plTitleNote')?.remove(); if (!st.bodyTouched) { const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; if (bodyEl) bodyEl.value = st.bodyText; syncMetaPills(); } });
        if (bodyEl) bodyEl.addEventListener('input', () => { st.bodyText = bodyEl.value; st.bodyTouched = true; syncMetaPills(); });
        if (keepEl) keepEl.addEventListener('change', () => { st.keepContent = keepEl.checked; st.bodyTouched = false; const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; paint(); });
        if (srcEl) srcEl.addEventListener('change', async () => {
          st.srcId = srcEl.value; st.loadTok = null; st.loadingSrc = false; st.srcErr = '';
          st.bodyTouched = false;
          const picked = pool.find(d => d.id === st.srcId) || null;
          titleFrom(picked);
          if (picked) {
            const pb = planValidBinder(picked.binder);
            if (pb) { st.binder = pb; st.binderSrc = 'ref'; } else if (st.binderSrc === 'ref') { st.binder = ''; st.binderSrc = ''; }
            if (!picked.body || !picked.lay || !pb) { await loadSourceIfNeeded(picked, true); return; }
          } else if (st.binderSrc === 'ref') {
            st.binder = ''; st.binderSrc = '';
          }
          const r = buildBody(); st.bodyText = r.sk ? r.sk.text : '';
          paint();
        });

        if (typeof draftFilePicker === 'function') draftFilePicker($('#plFiles'), st.files, {id: 'plFile', rank: n => (/계획/.test(n) ? 0 : 1), change: () => {
          if (ov.firstElementChild) ov.firstElementChild.dataset.touched = '1';
          const cur = bodyEl ? bodyEl.value : st.bodyText, kept = !!cur.trim() && R.attachBlockOf(cur) !== st.attAuto, note = $('#plAttNote');
          if (note) note.textContent = kept ? '붙임 줄을 직접 고치셔서 그대로 두었습니다' : '';
          if (kept || !cur.trim()) return;
          st.bodyText = attApply(cur).replace(/\r\n?/g, '\n'); if (bodyEl) bodyEl.value = st.bodyText; syncMetaPills();
        }});
        const submit = () => {
          if (st.loadingSrc) { if (errEl) errEl.textContent = '고른 계획서를 조회 중입니다. 조회한 뒤에 반영해 주세요.'; return; }
          const rawTitle = (titleEl ? titleEl.value : st.title).trim();
          if (!rawTitle) { if (errEl) errEl.textContent = '기안 제목을 입력해 주세요.'; titleEl?.focus(); return; }
          const finalTitle = /계획\s*(\([^)]*\))?$/.test(rawTitle) ? rawTitle : `${rawTitle} ${st.kind}계획`;
          const rawText = (bodyEl ? bodyEl.value : st.bodyText).trim();
          const text = rawText ? planFormatBody(rawText) : '';
          const outLines = text ? text.split(/\r?\n/) : [];
          const pickedSrc = pool.find(d => d.id === st.srcId) || null;
          const binderBasis = st.binder ? (st.binderSrc === 'ref' && pickedSrc ? `참조 문서 “${pickedSrc.title}”의 기록물철` : '사용자가 사전 선택한 기록물철') : '';
          done({title: finalTitle, kind: st.kind, binder: st.binder, binderBasis, body: text ? {text, lines: outLines} : null, basis: pickedSrc && st.bodyFrom === pickedSrc.id ? pickedSrc.title : '', names: st.names, stale: staleLeft(text), attach: draftFilesOn(st.files)});
        };

        if (dlg) {
          dlg.addEventListener('click', async e => {
            const b = e.target.closest('[data-pl-act]');
            if (!b) return;
            const act = b.dataset.plAct;
            if (act === 'close') { done(null); return; }
            if (act === 'kind') {
              st.kind = b.dataset.v === '참가' ? '참가' : '운영';
              st.srcId = ''; st.bodyTouched = false; st.loadTok = null; st.loadingSrc = false; st.srcErr = '';
              if (st.binderSrc === 'ref') { st.binder = ''; st.binderSrc = ''; }
              const r = buildBody(); st.bodyText = r.sk ? r.sk.text : '';
              paint(); return;
            }
            if (act === 'proj') {
              const pname = b.dataset.v || '';
              st.project = pname;
              st.title = `${year}년『${pname}』 ${st.kind}계획`;
              const pList = planDocPool(st.kind === '참가');
              const hit = planBestMatch(pList, pname);
              st.srcId = hit ? hit.id : ''; st.loadTok = null; st.loadingSrc = false; st.srcErr = '';
              st.bodyTouched = false;
              const recBinders = planRecommendBinders(projects, pname, hit, st.kind === '참가');
              const hb = hit ? planValidBinder(hit.binder) : '';
              if (hb) { st.binder = hb; st.binderSrc = 'ref'; }
              else if (recBinders[0] && (planRecommendBinders.scores?.get(recBinders[0]) || 0) >= 8) { st.binder = recBinders[0]; st.binderSrc = 'rec'; }
              else { st.binder = ''; st.binderSrc = ''; }
              if (hit && (!hit.body || !hit.lay || !hb)) { await loadSourceIfNeeded(hit, true); return; }
              const r = buildBody(); st.bodyText = r.sk ? r.sk.text : '';
              paint(); return;
            }
            if (act === 'nextYear') { if (st.title !== st.autoTitle) return; st.title = st.autoTitle = R.planTitleForYear(st.title, year + 1); st.titleNote = '지난 계획서 제목에서 연도만 바꿨습니다.'; if (!st.bodyTouched) { const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; } paint(); return; }
            if (act === 'binder') { st.binder = b.dataset.v || ''; st.binderSrc = st.binder ? 'manual' : ''; paint(); return; }
            if (act === 'format') { st.bodyText = draftLay(planFormatBody(bodyEl ? bodyEl.value : st.bodyText)); st.bodyTouched = true; paint(); return; }
            if (act === 'rebuild') { st.bodyTouched = false; const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; paint(); return; }
            // v1.80.0 AI 팀 검토: 창 안에서 동의 → 검토 담당의 고칠 점 목록(본문은 그대로)
            if (act === 'aiReview') { st.ai = {phase: 'ask', allow: typeof aiConsentIds === 'function' ? aiConsentIds() : null, owner: S.userKey}; paint(); return; }
            if (act === 'aiNo') { st.ai = null; paint(); return; }
            if (act === 'aiGo') {
              if (typeof teamDraftPlanReview !== 'function') return;
              const t0 = (titleEl ? titleEl.value : st.title).trim(), b0 = (bodyEl ? bodyEl.value : st.bodyText).trim();
              if (!b0) { st.ai = {phase: 'err', text: '검토할 본문이 없습니다.'}; paint(); return; }
              const consent = st.ai && st.ai.phase === 'ask' ? st.ai : null;
              if (!consent) return;
              const tok = {}; st.ai = {phase: 'busy', tok}; paint();
              const r = await teamDraftPlanReview(t0, b0, {allow: consent.allow, owner: consent.owner});
              // 창을 닫았거나(다시 연 창은 다른 상태), 계정이 바뀌었거나, 더 새 요청이 있으면 버린다.
              if (settled || !st.ai || st.ai.tok !== tok || S.userKey !== consent.owner) return;
              st.ai = r.ok ? {phase: 'done', items: r.items, summary: r.summary} : {phase: 'err', text: r.text};
              paint(); return;
            }
          });
          dlg.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submit(); } });
        }
        const noBtn = $('#plNo'), okBtn = $('#plOk');
        if (noBtn) noBtn.onclick = () => done(null);
        if (okBtn) okBtn.onclick = submit;
        obs.observe(ov, {childList: true});
      };
      paint();
      setTimeout(() => $('#plTitle')?.focus(), 30);
    });
  }
  // 비서의 AI 지시창이 운영계획 기안에 넘기는 일시·장소·참가비 문장(R2: S.planHint 는 기안 영역만 바꾼다).
  function planHintSet(text) { S.planHint = {text, at: Date.now()}; }
