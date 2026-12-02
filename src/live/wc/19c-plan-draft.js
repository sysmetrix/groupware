// GW 비서 · 운영·참가계획서 기안 준비 모달 (담당 사업 우선 추천 · 기존 본문 계승 · 기록물철 사전 선택)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  function planBudgetProjects() {
    const list = Array.isArray(S?.settings?.budget) ? S.settings.budget : [];
    const seen = new Set(), out = [];
    for (const b of list) {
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

  function planRecommendBinders(projects, title, srcDoc, joinMode = false) {
    const learned = Object.values(typeof patLoad === 'function' ? patLoad().docs : {})
      .filter(d => d && d.binder && !/^접수문서/.test(d.binder) && /^일반기안문/.test(d.form || '일반기안문'));
    const scores = new Map();
    const bump = (b, pts) => { if (b) scores.set(b, (scores.get(b) || 0) + pts); };
    if (srcDoc && srcDoc.binder && !/^접수문서/.test(srcDoc.binder)) bump(srcDoc.binder, 50);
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

  async function askPlanDraft() {
    closeOverlay();
    S.paletteOpen = true;
    const ov = $('#overlay');
    const year = typeof R === 'object' && R && typeof R.kstNow === 'function' ? R.kstNow(new Date()).y : new Date().getFullYear();
    const projects = planBudgetProjects();
    // 최근 1년 일반기안문 목록이 비어 있으면 1회 빠르게 목록만 채워 둔다(실패해도 저장분으로 계속 진행)
    if (typeof getPendingPlansList === 'function' && !getPendingPlansList.sub && typeof GW === 'object' && GW && typeof GW.submittedRange === 'function') {
      try {
        const sub = await Promise.race([GW.submittedRange({days: 365, size: 400}), new Promise(r => setTimeout(() => r(null), 2000))]);
        if (sub && Array.isArray(sub.docs)) {
          const map = {};
          for (const d of sub.docs) if (/^일반기안문/.test(d.form || '') && /(계획|결과보고)/.test(d.title || '')) map[d.docId] = {id: d.docId, ti: d.tiKeyCode, title: d.title, form: d.form, docNo: d.docNo, date: d.date, unlearned: true};
          getPendingPlansList.sub = map;
        }
      } catch {}
    }
    const st = {kind: '운영', project: '', title: '', srcId: '', keepContent: true, binder: '', bodyText: '', bodyTouched: false, loadingSrc: false};
    const buildBody = () => {
      const pool = planDocPool(st.kind === '참가');
      const src = pool.find(d => d.id === st.srcId) || null;
      const fullTitle = st.title.trim() ? (/계획(\(안\))?$/.test(st.title.trim()) ? st.title.trim() : `${st.title.trim()} ${st.kind}계획`) : `${year}년 사업 ${st.kind}계획`;
      const sk = R.buildPlanSkeleton(typeof patModel === 'function' ? patModel() : null, {title: fullTitle, sourceDoc: src && src.body ? src : null, keepContent: st.keepContent});
      return {sk, src, fullTitle};
    };

    return new Promise(resolve => {
      let settled = false;
      const obs = new MutationObserver(() => { if (!ov.querySelector('#plOk') && !settled) { settled = true; obs.disconnect(); resolve(null); } });
      const done = v => { if (settled) return; settled = true; obs.disconnect(); closeOverlay(); resolve(v); };

      const loadSourceIfNeeded = async doc => {
        if (!doc || doc.body || typeof readDocPattern !== 'function') return doc;
        st.loadingSrc = true; paint();
        const loaded = await readDocPattern(doc).catch(() => null);
        st.loadingSrc = false;
        if (loaded && !loaded.err && typeof patSaveDoc === 'function') {
          patSaveDoc(loaded);
          if (!st.binder && loaded.binder && !/^접수문서/.test(loaded.binder)) st.binder = loaded.binder;
        }
        if (!st.bodyTouched) { const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; }
        paint();
        return loaded || doc;
      };

      const paint = () => {
        const pool = planDocPool(st.kind === '참가');
        const src = pool.find(d => d.id === st.srcId) || null;
        const binders = planRecommendBinders(projects, st.title || st.project, src, st.kind === '참가');
        if (!st.bodyTouched && !st.bodyText) { const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; }
        const projChips = projects.length
          ? `<div class="pl-sec"><div class="pl-sec-head"><span class="pl-lbl">내 담당 사업 (예산 집행 지정)</span><span class="pl-note">선택하면 제목·기존 계획서·기록물철을 추천합니다</span></div><div class="pl-chips">${projects.map(p => `<button type="button" class="pl-chip${st.project === p.name ? ' on' : ''}" data-pl-act="proj" data-v="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div></div>`
          : '';
        const binderChips = `<div class="pl-sec"><div class="pl-sec-head"><span class="pl-lbl">기록물철 (사전 확인 · 선택)</span><span class="pl-note">직접 고른 기록물철만 적용합니다</span></div><div class="pl-chips"><button type="button" class="pl-chip${!st.binder ? ' on' : ''}" data-pl-act="binder" data-v="">선택 안 함 (직접 지정)</button>${binders.map(b => `<button type="button" class="pl-chip${st.binder === b ? ' on' : ''}" data-pl-act="binder" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div></div>`;
        const srcOpts = `<option value="">참고할 기존 ${st.kind}계획서 선택 안 함 (기본 서식)</option>` + pool.map(d => `<option value="${esc(d.id)}"${d.id === st.srcId ? ' selected' : ''}>${esc(d.title)}${d.docNo ? ' · ' + esc(d.docNo) : ''}${d.body ? '' : ' (선택 시 본문 읽음)'}</option>`).join('');

        ov.innerHTML = `<div class="modal" data-act="closeOverlay"><section class="dlg pl-dlg" data-stop="1" role="dialog" aria-label="운영·참가계획 기안 준비">`
          + `<div class="pl-head"><div><span class="rpt-eyebrow">기안 준비</span><h2>운영·참가계획 작성</h2></div><button type="button" class="btn icon ghost" data-pl-act="close" aria-label="닫기">×</button></div>`
          + `<div class="pl-body">`
          + `<div class="pl-seg" role="radiogroup" aria-label="계획서 유형"><button type="button" class="pl-seg-btn${st.kind === '운영' ? ' on' : ''}" data-pl-act="kind" data-v="운영" aria-pressed="${st.kind === '운영'}">운영계획</button><button type="button" class="pl-seg-btn${st.kind === '참가' ? ' on' : ''}" data-pl-act="kind" data-v="참가" aria-pressed="${st.kind === '참가'}">참가계획 (교육·행사)</button></div>`
          + projChips
          + `<div class="pl-sec"><label class="pl-field"><span class="pl-lbl">기안 제목</span><input class="inp pl-inp" id="plTitle" value="${esc(st.title)}" placeholder="예) ${year}년『사업명』 ${st.kind}계획" autocomplete="off"></label></div>`
          + `<div class="pl-sec"><div class="pl-sec-head"><span class="pl-lbl">참고할 기존 ${st.kind}계획서</span><label class="pl-chk"><input type="checkbox" id="plKeep"${st.keepContent ? ' checked' : ''}><span>기존 본문 내용 유지</span></label></div><select class="inp pl-inp" id="plSrc">${srcOpts}</select>${st.loadingSrc ? '<div class="pl-note">선택한 계획서 본문을 읽어오는 중…</div>' : ''}</div>`
          + binderChips
          + `<div class="pl-sec"><div class="pl-sec-head"><span class="pl-lbl">기안 본문 미리보기 · 직접 수정</span><button type="button" class="btn sm ghost" data-pl-act="rebuild">참고 계획서로 다시 채우기</button></div><textarea class="inp pl-textarea" id="plBody">${esc(st.bodyText)}</textarea></div>`
          + `</div>`
          + `<div class="pl-foot"><div class="pl-foot-msg"><div id="plErr" role="alert"></div><span class="att-hint">상신·임시저장은 하지 않습니다 · Ctrl+Enter로 반영</span></div><div class="acts"><button type="button" class="btn" id="plNo">취소</button><button type="button" class="btn primary" id="plOk">기안 화면에 반영</button></div></div>`
          + `</section></div>`;

        const dlg = ov.querySelector('.pl-dlg');
        const titleEl = $('#plTitle'), srcEl = $('#plSrc'), keepEl = $('#plKeep'), bodyEl = $('#plBody'), errEl = $('#plErr');
        if (titleEl) titleEl.addEventListener('input', () => { st.title = titleEl.value; if (!st.bodyTouched) { const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; if (bodyEl) bodyEl.value = st.bodyText; } });
        if (bodyEl) bodyEl.addEventListener('input', () => { st.bodyText = bodyEl.value; st.bodyTouched = true; });
        if (keepEl) keepEl.addEventListener('change', () => { st.keepContent = keepEl.checked; st.bodyTouched = false; const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; paint(); });
        if (srcEl) srcEl.addEventListener('change', async () => {
          st.srcId = srcEl.value;
          st.bodyTouched = false;
          const picked = pool.find(d => d.id === st.srcId) || null;
          if (picked && picked.binder && !/^접수문서/.test(picked.binder)) st.binder = picked.binder;
          if (picked && !picked.body) { await loadSourceIfNeeded(picked); return; }
          const r = buildBody(); st.bodyText = r.sk ? r.sk.text : '';
          paint();
        });

        const submit = () => {
          const rawTitle = (titleEl ? titleEl.value : st.title).trim();
          if (!rawTitle) { if (errEl) errEl.textContent = '기안 제목을 입력해 주세요.'; titleEl?.focus(); return; }
          const finalTitle = /계획(\(안\))?$/.test(rawTitle) ? rawTitle : `${rawTitle} ${st.kind}계획`;
          const text = (bodyEl ? bodyEl.value : st.bodyText).trim();
          const lines = text ? text.split(/\r?\n/) : [];
          const pickedSrc = pool.find(d => d.id === st.srcId) || null;
          done({title: finalTitle, kind: st.kind, binder: st.binder, body: text ? {text, lines, hang: lines.map(() => false)} : null, basis: pickedSrc ? pickedSrc.title : ''});
        };

        if (dlg) {
          dlg.addEventListener('click', async e => {
            const b = e.target.closest('[data-pl-act]');
            if (!b) return;
            const act = b.dataset.plAct;
            if (act === 'close') { done(null); return; }
            if (act === 'kind') {
              st.kind = b.dataset.v === '참가' ? '참가' : '운영';
              st.srcId = ''; st.bodyTouched = false;
              const r = buildBody(); st.bodyText = r.sk ? r.sk.text : '';
              paint(); return;
            }
            if (act === 'proj') {
              const pname = b.dataset.v || '';
              st.project = pname;
              st.title = `${year}년『${pname}』 ${st.kind}계획`;
              const pList = planDocPool(st.kind === '참가');
              const hit = planBestMatch(pList, pname);
              st.srcId = hit ? hit.id : '';
              st.bodyTouched = false;
              const recBinders = planRecommendBinders(projects, pname, hit, st.kind === '참가');
              st.binder = (hit && hit.binder && !/^접수문서/.test(hit.binder)) ? hit.binder : (recBinders[0] && (planRecommendBinders.scores?.get(recBinders[0]) || 0) >= 8 ? recBinders[0] : '');
              if (hit && !hit.body) { await loadSourceIfNeeded(hit); return; }
              const r = buildBody(); st.bodyText = r.sk ? r.sk.text : '';
              paint(); return;
            }
            if (act === 'binder') { st.binder = b.dataset.v || ''; paint(); return; }
            if (act === 'rebuild') { st.bodyTouched = false; const r = buildBody(); st.bodyText = r.sk ? r.sk.text : ''; paint(); return; }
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
