  // 결과보고 근거: 메일 본문을 열거나 외부 모델에 보내지 않는다. 반환값은 작성 중인 화면에서만 쓴다.
  async function resultEvidence(plan) {
    const owner = getUserKey(), no = String(plan.docNo || '').trim();
    const empty = {sources: [], suggestions: [], scope: '계정이 변경되어 조회한 근거를 표시하지 않습니다.'};
    if (!owner || owner !== currentKey) return empty;
    const title = String(plan.title || ''), project = (title.match(/[『「“]([^』」”]{3,80})[』」”]/)?.[1] || title.replace(/^\s*\d{4}(?:년|\.)?\s*/, '').replace(/\s*(?:운영|참가|추진|개최)?\s*계획(?:\s*\(.*?\))?\s*$/, '')).trim();
    const compact = v => String(v || '').normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
    const core = compact(project), distinctive = core.length >= 4 && !/^(?:운영|추진|사업|행사|참가|교육|회의|워크숍|운영계획|교육운영|운영사업)$/.test(core);
    const key = no.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // ‘실-12’와 ‘실-120’, ‘다른실-12’, ‘실-12-1’은 다른 문서다.
    const exact = no && new RegExp('(?:^|[^\\p{L}\\p{N}_-])' + key + '(?=$|[^\\p{L}\\p{N}_-])', 'u');
    const hasNo = s => !!exact && exact.test(String(s || ''));
    const clean = (s, limit) => R.maskSensitive(String(s || '').replace(/<[^>]*>/g, ' ').replace(/\b\d{6}-[1-4]\d{6}\b/g, '[개인정보]').replace(/(?:비밀번호|계좌번호|인증번호|password|api[_ -]?key|bearer|token)\s*[:=]?\s*\S+/gi, '[민감정보]')).replace(/\s+/g, ' ').trim().slice(0, limit);
    const sources = [{title: clean(title, 180), docNo: no, kind: '선택한 계획서', match: '계획 정보 · 실적 아님', excerpt: clean(plan.body, 260) || '학습된 계획 본문 없음'}];
    const scope = [], queries = [...new Set([no, distinctive ? project.slice(0,80) : ''].filter(q => q.length >= 2))];
    // 실제 집행액 후보: 계획 뒤에 낸 내 지출결의서(제목·금액만). 늦거나 실패하면 후보를 내지 않는다.
    const from = String(plan.date || '').replace(/\D/g, '').slice(0, 8), spending = typeof GW.expenseList === 'function' && typeof R.planSpent === 'function' && typeof today === 'function' && from.length === 8
      ? Promise.race([GW.expenseList({from, to: today()}).then(rows => R.planSpent(title, rows)).catch(() => null), new Promise(ok => setTimeout(() => ok(null), 8000))]) : null;
    const responses = await Promise.all(queries.map(async q => { try { return await GW.search(q, {types: ['doc', 'mail'], page: 1, pageSize: 12}); } catch { return null; } }));
    const spent = await spending;
    if (currentKey !== owner || getUserKey() !== owner) return empty;
    const approvals = S.raw?.data?.approval?.lists?.submitted;
    const complete = new Set((!S.error && !S.raw?.sessionExpired && !approvals?.error && S.raw?.status?.approval?.ok !== false ? approvals?.docs || [] : []).filter(d => /^(?:결재완료|종결|시행완료)$/.test(String(d.status || '').trim()) && d.docId && d.docNo).map(d => JSON.stringify([String(d.docId),d.docNo])));
    const values = Array.from({length:5}, () => new Map()), seen = new Set();
    const actualLabels = [/^실제\s*(?:추진\s*)?일시$/, /^실제\s*(?:운영\s*)?장소$/, /^실제\s*(?:총\s*)?참[여가]\s*인원$/, /^실제\s*(?:총\s*)?집행\s*(?:금액|액)$/, /^실제\s*(?:주요\s*)?성과$/];
    const add = (d, kind, local) => {
      const mail = kind === '메일', t = String(d.title || d.subject || ''), n = mail ? '' : String(d.docNo || ''), id = String(d.id || d.docId || '');
      if (!t || (no && n === no) || (id && id === String(plan.id))) return;
      const text = String(d.body || d.text || d.snippet || ''), formal = local && Array.isArray(d.refs) && d.refs.some(hasNo), cited = formal || hasNo(text) || hasNo(t), similar = distinctive && compact(t).includes(core);
      if (!cited && !similar) return;
      const identity = mail ? JSON.stringify([kind,d.box,d.uid || t,d.date]) : '문서:' + (n || id || t);
      if (seen.has(identity)) return;
      seen.add(identity);
      // 여러 계획이 함께 인용된 합동 보고서의 총계를 한 계획의 실적으로 귀속하지 않는다.
      const finalized = local && formal && d.refs.length === 1 && complete.has(JSON.stringify([id,n])) && /(?:운영결과|추진결과|실적보고|결과보고|정산보고|정산결과)/.test(compact(t)) && !/(?:계획|예정|예산안|품의|건의|신청|취소|정정예정|초안|\(안\))/.test(t);
      const index = sources.length;
      const lines = text.split(/[\r\n]+/), labelled = [];
      if (finalized) for (const line of lines) {
        const m = line.match(/^\s*(?:[-•○·]\s*)?([^:：]{2,22})[:：]\s*(.{1,95})\s*$/); if (!m) continue;
        const i = actualLabels.findIndex(re => re.test(m[1].trim())), v = m[2].trim();
        if (i < 0 || /예정|예상|계획|추정|미확인|미정|확인\s*필요|잠정|가정|예시|취소|[<>\[\]]/.test(v) || clean(v,100) !== v.replace(/\s+/g,' ')) continue;
        if (i === 0 && !/^\d{4}[년./-]\s*\d{1,2}[월./-]\s*\d{1,2}(?:일|\.|\s|$)/.test(v)) continue;
        if (i === 2 && !/^(?:총\s*)?\d{1,6}\s*명$/.test(v)) continue;
        if (i === 3 && !/^(?:총\s*)?(?:0|[1-9]\d{0,11}|[1-9]\d{0,2}(?:,\d{3}){1,3})\s*원$/.test(v)) continue;
        labelled.push(m[1].trim() + ': ' + v); values[i].set(v, index);
      }
      const citedLine = lines.find(hasNo);
      sources.push({title: clean(t, 180), docNo: n, kind, match: finalized ? '참조번호 일치 · 결재완료' : formal ? '참조번호 일치 · 실적 미확정' : cited ? '문서번호 언급 · 확인 필요' : '사업명 유사 · 확인 필요', excerpt: mail ? `메일 제목·검색 색인 기준 · ${clean(d.date, 24)} · 원문 미열람` : clean(labelled.join(' / ') || citedLine || d.snippet || text, 320) || '본문 발췌 없음'});
    };
    const cached = Object.values(patLoad().docs || {});
    cached.filter(d=>d && d.binder && !/^접수문서/.test(d.binder)).forEach(d => add(d, '내 결재문서', true));
    let unavailable = 0, clipped = 0;
    for (const response of responses) for (const type of ['doc','mail']) {
      const g = response?.groups?.[type]; if (!g || g.error || !Array.isArray(g.items)) {unavailable++; continue;}
      if (g.reliableTotal == null || g.reliableTotal > g.items.length) clipped++;
      g.items.forEach(d => add(d, type === 'doc' ? '검색 결재문서' : '메일', false));
    }
    const suggestions = [], conflicts = [];
    values.forEach((vals,index) => { if (vals.size === 1) {const [value,sourceIndex] = [...vals][0]; suggestions.push({index,value,sourceIndex});} else if (vals.size > 1) conflicts.push(['일시','장소','인원','금액','성과'][index]); });
    scope.push(`내 학습문서 ${cached.length}건 및 문서번호·사업명 검색 ${queries.length}개(결재·메일 각각 첫 12건). ${spent ? '지출결의서는 제목과 금액만 보았습니다. ' : ''}첨부·메일 원문·예산 원장은 조회하지 않았습니다.`);
    if (unavailable) scope.push(`검색 ${unavailable}개 범위 조회 실패.`);
    if (clipped) scope.push('전체 검색 결과를 열람한 것은 아닙니다.');
    if (conflicts.length) scope.push(`출처 간 값이 다른 항목: ${conflicts.join(', ')}. 직접 확인하세요.`);
    return {sources, suggestions, scope: scope.join(' '), spent};
  }

  // 참조문서: 계획서를 제목으로 검색해 선택한다 (합성 입력/마우스 이벤트)
  // 참조문서 창의 검색 결과는 앞 요청의 응답이 늦게 그려진다(기간 바꿈 → 제목 검색 → 문서번호 검색의 결과가 한 박자씩 밀림, 2026-12-06 실제 기안 화면).
  // 그래서 처리 창의 그룹웨어 화면이 보내는 요청(XHR·fetch)이 모두 끝나고 목록 글자가 잠시 그대로일 때까지 기다린 뒤 개수를 읽는다. 끝나면 원래 함수로 되돌린다.
  function refNetWatch(w) {
    let n = 0; const restore = [];
    try {
      const X = w.XMLHttpRequest && w.XMLHttpRequest.prototype;
      if (X && typeof X.send === 'function') { const send = X.send; X.send = function (...a) { n++; let done = false; const end = () => { if (!done) { done = true; n--; } }; try { this.addEventListener('loadend', end); } catch { end(); } try { return send.apply(this, a); } catch (e) { end(); throw e; } }; restore.push(() => { X.send = send; }); }
      const f0 = w.fetch;
      if (typeof f0 === 'function') { w.fetch = function (...a) { n++; let p; try { p = f0.apply(this, a); } catch (e) { n--; throw e; } return Promise.resolve(p).finally(() => { n--; }); }; restore.push(() => { w.fetch = f0; }); }
    } catch {}
    return {idle: () => n <= 0, restore: () => { for (const r of restore) { try { r(); } catch {} } }};
  }
  async function pickRefDoc(f, planTitle, docNo, guard) {
    const net = refNetWatch(f.contentWindow);
    try { return await pickRefDocIn(f, planTitle, docNo, guard, net); } finally { net.restore(); }
  }
  async function pickRefDocIn(f, planTitle, docNo, guard, net) {
    const d = f.contentDocument, w = f.contentWindow;
    const findOpen = () => {
      const label = [...d.querySelectorAll('*')].filter(e => e.children.length === 0 && (e.textContent || '').trim().startsWith('참조문서') && e.getBoundingClientRect().width > 0).pop();
      let scope = label, btn = null;
      for (let i = 0; i < 5 && scope && !btn; i++) { scope = scope.parentElement; btn = scope && btnIn(scope, /^선택$/); }
      return btn;
    };
    const open = await waitFor(findOpen, 10000);
    if (!guardLive(guard)) return guardStopped();
    if (!open) return {ok: false, detail: '참조문서 선택 버튼을 찾지 못했습니다'};
    open.click();
    await wait(120);
    if (!guardLive(guard)) return guardStopped();
    const dlg = dlgOf(d) || await waitFor(() => dlgOf(d), 2500, 50);
    if (!guardLive(guard)) return guardStopped();
    if (!dlg) return {ok: false, detail: '참조문서 창이 열리지 않았습니다'};
    // 화면 크기와 무관하게 찾는다: '제목' 글자와 같은 줄의 입력칸, 그 오른쪽 돋보기 버튼, 목록 아래의 '↓(선택 목록에 담기)' 버튼
    const R0 = el => el.getBoundingClientRect();
    const mid = q => q.top + q.height / 2;
    const lab = [...dlg.querySelectorAll('*')].find(el => el.children.length === 0 && (el.textContent || '').trim() === '제목' && R0(el).width > 0);
    if (!lab) { if (!guardLive(guard)) return guardStopped(); btnIn(dlg, /취소/)?.click(); return {ok: false, detail: '참조문서 창에서 제목 칸을 찾지 못했습니다'}; }
    const lr = R0(lab);
    const inp = [...dlg.querySelectorAll('input[type=text]')].filter(i => { const q = R0(i); return q.width > 0 && Math.abs(mid(q) - mid(lr)) < 14 && q.left > lr.left; }).sort((a, b) => R0(a).left - R0(b).left)[0];
    const ir = inp && R0(inp);
    const q = inp && [...dlg.querySelectorAll('button')].filter(b => { const r2 = R0(b); return r2.width > 0 && r2.width < 40 && Math.abs(mid(r2) - mid(ir)) < 14 && r2.left >= ir.right - 2; }).sort((a, b) => R0(a).left - R0(b).left)[0];
    if (!inp || !q) { if (!guardLive(guard)) return guardStopped(); btnIn(dlg, /취소/)?.click(); return {ok: false, detail: '참조문서 검색칸·검색 버튼을 찾지 못했습니다(직접 선택)'}; }
    const widen = async yearsBack => {
      const pl = [...dlg.querySelectorAll('*')].find(el => el.children.length === 0 && (el.textContent || '').trim() === '기간' && R0(el).width > 0);
      if (!pl) return false;
      const pr = R0(pl);
      const di = [...dlg.querySelectorAll('input')].filter(i => { const q2 = R0(i); return q2.width > 0 && Math.abs(mid(q2) - mid(pr)) < 14 && q2.left > pr.left; }).sort((a, b) => R0(a).left - R0(b).left)[0];
      if (!di) return false;
      const y = new Date().getFullYear() - yearsBack;
      if (!guardLive(guard)) return false;
      di.focus(); di.select && di.select(); d.execCommand('insertText', false, `${y}0101`); await wait(50);
      if (!guardLive(guard)) return false;
      di.dispatchEvent(new w.KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true})); await wait(50);
      if (!guardLive(guard)) return false;
      di.blur(); await wait(80);
      return guardLive(guard);
    };
    // 검색 결과는 늦게 도착하고 중간 결과(기간만 바뀐 목록 등)가 먼저 보인다. 글자가 바뀐 뒤 0.45초 동안 그대로일 때까지 기다린다.
    // 예전에는 첫 변화만 보고 개수를 읽어, 앞 검색의 늦은 결과로 행을 골라 참조문서가 반영되지 않았다(2026-12-06 실제 기안 화면에서 확인).
    const settled = async (ms = 6000) => { let prevT = dlg.innerText, same = 0; const t0 = Date.now(); while (Date.now() - t0 < ms) { await wait(150); const cur = dlg.innerText; if (cur === prevT && net.idle()) { if (++same >= 3) return true; } else { same = 0; prevT = cur; } } return false; };
    await widen(0);
    if (!guardLive(guard)) return guardStopped();
    await settled();
    if (!guardLive(guard)) return guardStopped();
    const queries = [planTitle, docNo, planTitle.replace(/[『』「」]/g, ' ').trim().split(/\s+/).slice(-3).join(' ')].filter(Boolean);
    const countOf = () => Number((dlg.innerText.match(/총(\d+)개/) || [])[1] || 0);
    const runSearch = async qs => {
      const prev = dlg.innerText;
      inp.focus(); setNative(w, inp, qs); q.click();
      await wait(150); await waitFor(() => dlg.innerText !== prev, 2200, 60); await settled();
      return countOf();
    };
    let found = 0;
    for (const qs of queries) { if (!guardLive(guard)) return guardStopped(); found = await runSearch(qs); if (!guardLive(guard)) return guardStopped(); if (found === 1) break; }
    if (!found && await widen(1)) {
      if (!guardLive(guard)) return guardStopped();
      await settled();
      if (!guardLive(guard)) return guardStopped();
      for (const qs of queries) { if (!guardLive(guard)) return guardStopped(); found = await runSearch(qs); if (!guardLive(guard)) return guardStopped(); if (found === 1) break; }
    }
    // 결과가 여럿이어도 문서번호가 같은 줄이 하나면 그 줄만 체크해 옮긴다(목록 표의 RIDOCFULLNUM, 2026-12-06 지출결의서 결재 창에서 확인)
    const lists = () => [...dlg.querySelectorAll('*')].filter(e => e.gridView), rowsOf = e => { try { const p = e.gridView.getDataSource(); return Array.from({length: p.getRowCount()}, (_, i) => p.getJsonRow(i)); } catch { return []; } };
    const noRows = () => (docNo && lists()[0] ? rowsOf(lists()[0]).flatMap((r, i) => (String(r.riDocFullNum || '').trim() === docNo ? [i] : [])) : []);
    let byNo = found > 1 ? noRows() : [];
    if (found > 1 && !byNo.length && planTitle) { found = await runSearch(planTitle); if (!guardLive(guard)) return guardStopped(); byNo = found > 1 ? noRows() : []; }
    if (found !== 1 && byNo.length !== 1) { if (!guardLive(guard)) return guardStopped(); btnIn(dlg, /취소/)?.click(); return {ok: false, detail: found ? `검색 결과가 ${found}건이고 문서번호로도 하나를 고르지 못했습니다(직접 선택)` : '참조문서 검색 결과가 없습니다'}; }
    const cvs = [...dlg.querySelectorAll('canvas')].filter(x => R0(x).width > 100).sort((a, b) => R0(a).top - R0(b).top);
    const cv = cvs[0], cr = cv && R0(cv), c2 = cvs[1] && R0(cvs[1]);
    if (!cv) { if (!guardLive(guard)) return guardStopped(); btnIn(dlg, /취소/)?.click(); return {ok: false, detail: '참조문서 목록을 찾지 못했습니다'}; }
    const fire = (type, x, y) => cv.dispatchEvent(new w.MouseEvent(type, {bubbles: true, cancelable: true, clientX: x, clientY: y, view: w, button: 0, buttons: type === 'mouseup' || type === 'click' ? 0 : 1}));
    const mover = [...dlg.querySelectorAll('button')].filter(b => { const r2 = R0(b); return r2.width >= 24 && r2.width <= 36 && r2.top > cr.bottom + 20 && (!c2 || r2.bottom < c2.top + 2); }).sort((a, b) => R0(a).top - R0(b).top || R0(a).left - R0(b).left)[0];
    let picked = false;
    if (found !== 1 && mover) {
      const g = lists()[0].gridView; g.checkAll(false); g.checkItem(byNo[0], true); await wait(150);
      if (!guardLive(guard)) return guardStopped();
      mover.click();
      picked = !!(await waitFor(() => lists()[1] && rowsOf(lists()[1]).some(r => String(r.riDocFullNum || '').trim() === docNo), 2000, 60));
    }
    for (const dy of found === 1 ? [46, 40, 52, 34] : []) {
      if (!guardLive(guard)) return guardStopped();
      const x = cr.left + 55, y = cr.top + dy;
      fire('mousemove', x, y); fire('mousedown', x, y); fire('mouseup', x, y); fire('click', x, y);
      await wait(120);
      if (!guardLive(guard)) return guardStopped();
      if (mover) { if (!guardLive(guard)) return guardStopped(); mover.click(); }
      if (await waitFor(() => { const m = dlg.innerText.match(/선택된 문서 목록\s*\(?\s*(\d+)/); return m && Number(m[1]) > 0; }, 800, 50)) { picked = true; break; }
    }
    if (!picked) { if (!guardLive(guard)) return guardStopped(); [...dlg.querySelectorAll('button')].find(b => /취소/.test(b.innerText))?.click(); return {ok: false, detail: '참조문서 행 선택에 실패했습니다(직접 선택)'}; }
    if (!guardLive(guard)) return guardStopped();
    // '선택된 문서 목록 1 건'이 먼저 바뀌고 아래 선택 목록 표는 조금 뒤에 채워진다. 표가 채워지기 전에 확인을 누르면 아무것도 반영되지 않았다(2026-12-06 실제 화면).
    await waitFor(() => !/선택 목록이 없습니다/.test(dlg.innerText), 3000, 50);
    await settled(3000);
    if (!guardLive(guard)) return guardStopped();
    [...dlg.querySelectorAll('button')].find(b => (b.innerText || '').trim() === '확인')?.click();
    await waitFor(() => !dlgOf(d), 2000, 50);
    if (!guardLive(guard)) return guardStopped();
    // 본문의 참조문서 목록도 창이 닫힌 뒤에 그려지므로 잠시 기다려 읽는다.
    const refShown = () => { const txt = d.body.innerText; return !docNo || txt.slice(txt.lastIndexOf('참조문서')).includes(docNo); };
    await waitFor(() => !dlgOf(d) && refShown(), 3000, 100);
    if (!guardLive(guard)) return guardStopped();
    const ok = !dlgOf(d) && refShown();
    return {ok, detail: ok ? `${docNo || planTitle} 참조` : '참조문서가 반영되지 않았습니다'};
  }
