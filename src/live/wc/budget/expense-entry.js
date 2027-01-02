// GW 비서 · 지출결의서 자동 작성 (v1.76)
// 지출 내역 확인(expense.js)을 마친 뒤, 결의서입력(예산집행) 화면에서 내 지난 결의서를 오늘 날짜로 복사(금액 0)하고
// 집행용도·예산과목비고를 바꾸고, 복사된 채주 줄을 지운 뒤 확인한 법인카드 승인 건을 [카드승인내역]으로 연결한다.
// 금액이 맞으면 [결재상신] 창을 열어 기안 본문·기록물철·기본 결재라인·참조문서를 넣고, 결재 창을 열어 둔 채 [결재] 직전에서 멈춘다
// (사용자 결정 2026-12-06 v1.78: 임시저장하면 창이 닫혀 채운 내용을 볼 수 없었다. 사용자가 그 창에서 확인·첨부한 뒤 직접 [결재]한다).
// 결의서는 그룹웨어가 칸마다 바로 저장한다(결의대기). 결재 창을 그냥 닫으면 결의서는 결의대기로 남는다.
// 화면은 RealGrid2 표(요소.gridView)라 표 API로 읽고, 고칠 때는 표 편집기에 글을 넣고 Enter를 보내 그룹웨어의 저장 흐름을 그대로 탄다.
// 계좌이체 채주는 거래처·계좌 고르기가 사람마다 달라 자동으로 넣지 않는다(그 경우 결의서까지만 만들고 상신 창은 열지 않는다).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const exqKst = (back = 0) => { const k = new Date(Date.now() + 9 * 3600000 - back * 86400000); return k.toISOString().slice(0, 10).replace(/-/g, ''); };
  const exqDash = s => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  async function expAutoStart() {
    const e = S.exp;
    if (!e || !e.ready) return;
    if (typeof GW.expenseList !== 'function') { toast('이 버전의 수집기에는 결의서 목록 기능이 없습니다. 새로고침 뒤 다시 시도하세요.'); return; }
    e.auto = {busy: true, cands: [], pick: 0, err: ''}; expAutoRender();
    try {
      const list = await GW.expenseList({from: exqKst(240), to: exqKst()});
      if (S.exp !== e) return;
      // 같은 결재양식(건의→기안포함, 품의→기안미포함)으로 올린 지난 결의서를 먼저 보여 준다(양식은 학습한 결재 문서에서 읽는다)
      const forms = new Map(Object.values(patLoad().docs).filter(x => x && x.docNo).map(x => [x.docNo, x.form || '']));
      const same = c => (forms.get(c.docNo) || '') === e.p.expenseForm ? 0 : 1;
      e.auto = {busy: false, cands: R.exqSources(list, e.p.expenseTitle).map((c, i) => [c, i]).sort((a, b) => same(a[0]) - same(b[0]) || a[1] - b[1]).map(x => x[0]).slice(0, 6), pick: 0, err: ''};
    } catch (err) { if (S.exp === e) e.auto = {busy: false, cands: [], pick: 0, err: String((err && err.message) || err).slice(0, 120)}; }
    if (S.exp === e) expAutoRender();
  }
  function expAutoRender() {
    const e = S.exp, a = e && e.auto;
    if (!a) return;
    const res = e.ready.res, p = e.p;
    const body = a.busy ? '<div class="muted" style="margin:14px 0">지난 결의서를 찾는 중…</div>'
      : a.err ? `<div class="box warn" style="margin:10px 0">결의서 목록을 조회하지 못했습니다: ${esc(a.err)}</div>`
      : !a.cands.length ? '<div class="box warn" style="margin:10px 0">제목이 비슷한 내 지난 결의서(결재완료)를 최근 8개월에서 찾지 못했습니다. 결의서입력 화면에서 직접 작성하세요.</div>'
      : `<div style="margin:8px 0 4px;font-weight:600">복사할 지난 결의서 (프로젝트·예산과목·결제수단을 이어받습니다)</div>${a.cands.map((c, i) => `<label class="box" style="display:flex;gap:8px;align-items:flex-start;margin:6px 0;cursor:pointer"><input type="radio" name="exq_pick" value="${i}" ${i === a.pick ? 'checked' : ''} data-act="expAutoPick" data-i="${i}"><span><b>${esc(c.title)}</b><br><span class="muted u-fs-12px">${esc(exqDash(c.date))} · 순번 ${esc(String(c.seq))} · ${expWon(c.amount)}${c.docNo ? ' · ' + esc(c.docNo) : ''}</span></span></label>`).join('')}`;
    const steps = ['고른 결의서를 오늘 날짜로 복사(금액 0)', `집행용도·예산과목비고: “${p.expenseTitle}”`, `복사된 채주 줄을 지우고 카드 승인 ${res.cards.length}건을 [카드승인내역]에서 연결`, `금액 대조: ${expWon(res.total)}`, '[결재상신] 창에서 기안 본문·기록물철·고른 결재라인·참조문서를 넣고 결재 창을 열어 둔 채 멈춤([결재]는 직접)'];
    const transNote = res.trans.length ? `<div class="box warn u-mt-8px">계좌이체 ${res.trans.length}건은 자동으로 넣지 않습니다. 결의서까지만 만들고 상신 창은 열지 않으니, 채주를 직접 넣은 뒤 결재상신하세요.</div>` : '';
    $('#overlay').innerHTML = expShell(`<h2 class="u-m-0-0-4px u-fs-18px">지출결의서 자동 작성</h2>
      <div class="muted">${esc(p.kind)} ${esc(p.docNo)} · 기록물철 ${esc(p.binder || '(없음)')}</div>${body}
      <ol style="margin:10px 0 0 18px;padding:0;font-size:13px">${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>${transNote}
      <div class="acts u-mt-14px">${a.cands.length && !a.busy ? `<button class="btn primary" data-act="expAutoRun">${ic('play')}이 결의서로 자동 작성</button>` : ''}<button class="btn ghost" data-act="expGo">뒤로</button></div>
      <div class="muted u-fs-12px u-mt-6px">작성하는 동안 처리 창의 결의서입력 화면을 누르지 마세요. 결재·상신은 하지 않습니다.</div>`);
  }

  async function expAutoRun() {
    const e = S.exp, a = e && e.auto, src = a && a.cands[a.pick];
    if (!src || e.running || gated('draftPay')) return;
    const p = e.p, res = e.ready.res, title = p.expenseTitle, steps = [], today = exqKst();
    // 계좌이체가 있으면 상신 창을 열지 않으므로 결재라인을 묻지 않는다. 묻기 전에 창을 닫거나 계정이 바뀌면 결의서를 만들지 않는다.
    let line = null;
    if (!res.trans.length && typeof askDraftLine === 'function') {
      const who = currentKey, same = () => who === currentKey && who === getUserKey(), box = $('#overlay')?.firstElementChild;
      let left = false; // 기다리는 동안 창을 닫거나 [뒤로]로 나갔는지
      const still = () => { const ok = S.exp === e && $('#overlay')?.firstElementChild === box && same(); if (!ok) left = true; return ok; };
      e.running = true; // 두 번 눌러 두 벌이 돌지 않게 먼저 잠근다
      const runBtn = $('#overlay [data-act="expAutoRun"]'); if (runBtn) { runBtn.disabled = true; runBtn.textContent = '결재라인 확인 중…'; }
      $('#overlay')?.querySelectorAll('input[name="exq_pick"]').forEach(x => { x.disabled = true; }); // 확인하는 동안 복사할 결의서를 바꾸면 화면과 다른 것이 복사된다
      line = await askDraftLine(title, still);
      if (!line || !same()) {
        e.running = false;
        // 결재라인 창에서 [취소]한 것이면 앞 창으로 돌려보낸다. 사용자가 그 사이 연 다른 창은 건드리지 않는다.
        if (!left && same() && !$('#overlay')?.firstElementChild) { S.exp = e; S.paletteOpen = true; expAutoRender(); }
        return;
      }
    }
    const step = (name, ok, detail = '', extra = {}) => { steps.push({name, ok: !!ok, detail, ...extra}); return !!ok; };
    // 사용 기록의 결과: 결재 직전까지 다시 읽어 맞으면 done, 저장됐는지 모르거나 사용자가 확인할 것이 남으면 unsure, 하지 못했으면 fail
    const end = r => { if (typeof e.end === 'function') e.end(r); };
    let outcome = 'fail';
    e.running = true;
    closeOverlay();
    const url = GW.links.route(GW.routes.expenseEntry);
    if (!openUrl(url, {title: '결의서입력 (자동 작성)'})) { end('quit'); return; }
    S.pane.expanded = true; renderPane();
    toast('결의서입력 화면을 여는 중…');
    const vis = el => { const q = el.getBoundingClientRect(); return q.width > 0 && q.height > 0; };
    let f = null, d = null, w = null, G = null;
    for (let i = 0; i < 150 && S.pane.url === url; i++) {
      f = $('#frame iframe'); try { d = f && f.contentDocument; w = f && f.contentWindow; } catch { d = null; }
      const gs = d ? [...d.querySelectorAll('[data-orbit-component="OBTDataGrid"]')].filter(x => x.gridView) : [];
      if (gs.length >= 3 && [...d.querySelectorAll('button')].some(b => vis(b) && (b.innerText || '').trim() === '결의서복사')) { G = gs.slice(0, 3); break; }
      await wait(120);
    }
    if (!G) { end(S.pane.url === url ? 'fail' : 'quit'); toast('결의서입력 화면을 열지 못했습니다.'); return; }
    const owner = currentKey;
    const live = () => f.isConnected && f.contentDocument === d && owner === currentKey && owner === getUserKey() && S.pane.url === url;
    installGuard(w); AUTO.running = true; AUTO.blocked = []; const tok = AUTO.tok = {};
    setTimeout(() => { if (AUTO.tok === tok) AUTO.running = false; }, 240000);
    const allow = fn => { try { AUTO.allow = true; return fn(); } finally { AUTO.allow = false; } };
    const rows = el => { const q = el.gridView.getDataSource(); return Array.from({length: q.getRowCount()}, (_, i) => q.getJsonRow(i)); };
    const btnTxt = (root, t) => [...root.querySelectorAll('button')].filter(vis).find(b => (b.innerText || '').trim() === t);
    const confirmBox = re => [...d.querySelectorAll('[class*="OBTConfirm"]')].filter(vis).find(x => re.test(x.innerText || ''));
    const alertText = () => [...d.querySelectorAll('[class*="OBTAlert"]')].filter(vis).map(x => (x.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ').slice(0, 160);
    const typeIn = async (el, v) => { el.focus(); d.execCommand('selectAll'); d.execCommand('insertText', false, v); await wait(60); el.dispatchEvent(new w.KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true})); await wait(60); el.blur(); await wait(80); };
    // 표 칸 고치기: 편집기를 열고 글을 넣은 뒤 Enter(그룹웨어가 그 칸을 바로 저장한다)
    const editCell = async (el, idx, field, val) => {
      const g = el.gridView; g.setFocus(); g.setCurrent({itemIndex: idx, fieldName: field}); await wait(150); g.showEditor(); await wait(250);
      const inp = el.querySelector('input.rg-editor, textarea.rg-editor');
      if (!inp) return false;
      const proto = inp.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(inp, val);
      inp.dispatchEvent(new w.InputEvent('input', {bubbles: true, data: val, inputType: 'insertText'}));
      inp.dispatchEvent(new w.KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true}));
      return !!(await waitFor(() => String(rows(el)[idx]?.[field] ?? '') === val, 4000, 100));
    };
    const [H, B, T] = G;
    let made = null, idx = -1, ready = false, shown = () => false;
    if (typeof progShow === 'function') progShow('지출결의서를 쓰고 있습니다', ['지난 결의서', '결의서 복사', '예산과목', '결제수단', '집행용도', '예산과목비고', '복사된 채주 정리', ...(res.cards.length ? ['카드 연결'] : []), '금액', ...(res.trans.length ? ['계좌이체 채주'] : ['결재양식', '전자결재 창', '제목', '기안 본문', '기록물철', '결재라인', '참조문서', '결재 직전'])], steps);
    try {
      // 0) 사내 매뉴얼 안내창은 닫는다(취소)
      for (const c of [...d.querySelectorAll('[class*="OBTConfirm"]')].filter(x => vis(x) && /매뉴얼/.test(x.innerText || ''))) btnTxt(c, '취소')?.click();
      // 1) 원본 결의서가 보이도록 결의일(월·일)을 맞춘다
      const lab = [...d.querySelectorAll('*')].find(x => x.children.length === 0 && (x.textContent || '').trim() === '결의일' && vis(x));
      const lq = lab && lab.getBoundingClientRect();
      const dateIns = lq ? [...d.querySelectorAll('input')].filter(vis).filter(i => { const q = i.getBoundingClientRect(); return Math.abs(q.top + q.height / 2 - (lq.top + lq.height / 2)) < 16 && q.left > lq.right - 2; }).sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left) : [];
      if (dateIns.length < 2) throw new Error('결의일 칸을 찾지 못했습니다');
      const srcIdx = () => rows(H).findIndex(r => r.gisuDt === src.date && String(r.gisuSq) === String(src.seq));
      // 화면이 막 열린 직후에는 매뉴얼 안내창이 늦게 떠 입력이 먹지 않을 때가 있다. 결의월이 바뀌었는지 보고 몇 번 다시 넣는다.
      let found = null;
      for (let k = 0; k < 4 && !found; k++) {
        for (const c of [...d.querySelectorAll('[class*="OBTConfirm"]')].filter(x => vis(x) && /매뉴얼/.test(x.innerText || ''))) btnTxt(c, '취소')?.click();
        await typeIn(dateIns[0], src.date.slice(0, 6)); await waitFor(() => dateIns[0].value === exqDash(src.date).slice(0, 7), 1500, 100);
        await typeIn(dateIns[1], String(+src.date.slice(6, 8)));
        found = await waitFor(() => srcIdx() >= 0, k ? 4000 : 6000, 150);
      }
      if (!step('지난 결의서', found, found ? `${exqDash(src.date)} 순번 ${src.seq} · ${src.title}` : '결의서입력 목록에서 원본을 찾지 못했습니다')) throw new Error('원본 없음');
      // 2) 결의서복사(금액은 복사하지 않음)
      const known = new Set(rows(H).filter(r => r.gisuDt === today).map(r => String(r.gisuSq)));
      H.gridView.checkAll(false); H.gridView.checkItem(srcIdx(), true); await wait(300);
      btnTxt(d, '결의서복사')?.click();
      const dlg = await waitFor(() => { const h = [...d.querySelectorAll('h1')].filter(vis).find(x => (x.innerText || '').trim() === '결의서복사'); let c = h; while (c && !(c.querySelector('input[type=radio]') && btnTxt(c, '확인'))) c = c.parentElement; return c; }, 5000);
      if (!dlg) throw new Error('결의서복사 창이 열리지 않았습니다');
      const copyDate = [...dlg.querySelectorAll('input')].find(i => /^\d{4}-\d{2}-\d{2}$/.test(i.value || ''));
      const noAmt = [...dlg.querySelectorAll('input[type=radio]')].find(r => r.value === '0');
      if (!copyDate || copyDate.value !== exqDash(today) || !noAmt) { btnTxt(dlg, '취소')?.click(); throw new Error(`복사일자가 오늘(${exqDash(today)})이 아니거나 동일금액복사 칸을 찾지 못해 복사하지 않았습니다`); }
      noAmt.click(); await wait(200);
      outcome = 'unsure';
      btnTxt(dlg, '확인').click();
      const newIdx = () => { const l = rows(H); let best = -1; l.forEach((r, i) => { if (r.gisuDt === today && String(r.risuDt) === src.date && String(r.risuSq) === String(src.seq) && !known.has(String(r.gisuSq)) && (best < 0 || Number(r.gisuSq) > Number(l[best].gisuSq))) best = i; }); return best; };
      await waitFor(() => newIdx() >= 0 || alertText(), 10000, 150);
      idx = newIdx();
      if (idx >= 0) made = {gisuDt: today, gisuSq: rows(H)[idx].gisuSq};
      if (!step('결의서 복사', idx >= 0, idx >= 0 ? `오늘 결의서 순번 ${made.gisuSq}로 복사했습니다(결의대기, 금액 0)` : `복사된 결의서를 찾지 못했습니다${alertText() ? ': ' + alertText() : ''}`)) throw new Error('복사 실패');
      outcome = 'fail';
      // 3) 새 결의서를 고르고 내역(예산과목)을 읽는다
      H.gridView.setCurrent({itemIndex: idx, fieldName: 'docuFg'});
      const det = await waitFor(() => { const l = rows(B).filter(r => r.bgSq); return l.length && l.every(r => String(r.gisuSq) === String(made.gisuSq)) ? l : null; }, 8000, 150);
      if (!det || det.length !== 1) { step('예산과목', false, det ? `예산과목이 ${det.length}줄인 결의서는 자동으로 고치지 않습니다. 화면에서 직접 수정하세요` : '내역을 조회하지 못했습니다'); throw new Error('내역'); }
      // 지난 결의서의 과목이 건의의 통계목·부기와 분명히 다르면 상신 창을 열기 전에 멈춘다
      const bm = R.expenseBudgetMatch((patLoad().docs[p.id] || {}).body || '', det[0].bgtNm);
      if (!step('예산과목', bm.state !== 'diff', `${det[0].mgtNm} · ${det[0].bgtNm} (지난 결의서에서 이어받음)${bm.state === 'same' ? ' · 건의의 과목과 같습니다' : bm.state === 'diff' ? ` · 건의에는 ${bm.want.join('·')}(으)로 적혀 있습니다. 같은 과목으로 쓴 지난 결의서를 고르세요` : ' · 건의의 과목과 견주지 못했으니 확인하세요'}`, {keep: 1})) throw new Error('예산과목');
      if (res.cards.length && String(det[0].setFg) !== '4') { step('결제수단', false, '원본 결의서의 결제수단이 신용카드가 아닙니다. 카드 결의는 카드로 쓴 지난 결의서를 고르세요'); throw new Error('결제수단'); }
      // 4) 집행용도·예산과목비고
      step('집행용도', await editCell(H, idx, 'rmkDc', title), title);
      step('예산과목비고', await editCell(B, 0, 'rmkDc', title), title);
      if (!live()) throw new Error('화면 또는 계정이 바뀌어 중단했습니다');
      // 5) 복사된 채주 줄(승인번호 없는 줄) 지우기
      B.gridView.setFocus(); B.gridView.setCurrent({itemIndex: 0, fieldName: 'mgtNm'});
      await waitFor(() => rows(T).some(r => r.lnSq) || [...d.querySelectorAll('button')].some(b => vis(b) && (b.innerText || '').trim() === '카드승인내역'), 6000, 150); await wait(400);
      const trash = () => [...d.querySelectorAll('button')].filter(vis).find(b => /icon-func-del/.test((b.querySelector('img') || {}).src || ''));
      let removed = 0;
      for (let k = 0; k < 6; k++) {
        const i = rows(T).findIndex(r => r.lnSq && !r.sunginNb); if (i < 0) break;
        T.gridView.setFocus(); T.gridView.setCurrent({itemIndex: i, fieldName: 'trNm'}); await wait(250);
        const n0 = rows(T).filter(r => r.lnSq).length;
        allow(() => trash()?.click());
        const c = await waitFor(() => confirmBox(/선택된 라인을 삭제/), 3000);
        if (!c) break;
        allow(() => btnTxt(c, '확인')?.click());
        if (await waitFor(() => rows(T).filter(r => r.lnSq).length < n0, 6000, 150)) removed++; else break;
      }
      const leftCopied = rows(T).filter(r => r.lnSq && !r.sunginNb).length;
      step('복사된 채주 정리', !leftCopied, leftCopied ? `지우지 못한 채주 줄 ${leftCopied}개가 남았습니다` : `복사된 채주 ${removed}줄을 지웠습니다`);
      if (leftCopied) throw new Error('채주 정리');
      // 6) 카드 승인 연결
      if (res.cards.length) {
        const cb = btnTxt(d, '카드승인내역');
        if (!cb) throw new Error('카드승인내역 버튼을 찾지 못했습니다');
        cb.click();
        const root = await waitFor(() => [...d.querySelectorAll('.dialog_data')].filter(vis).find(x => /승인일자/.test(x.innerText || '') && [...x.querySelectorAll('*')].some(y => y.gridView)), 6000);
        if (!root) throw new Error('카드승인내역 창이 열리지 않았습니다');
        const ds = res.cards.map(c => String(c.date).replace(/\D/g, '')).filter(x => /^\d{8}$/.test(x)).sort();
        const di = [...root.querySelectorAll('input')].filter(i => /DatePicker/.test(i.className));
        if (di.length < 2 || !ds.length) { btnTxt(root, '취소')?.click(); throw new Error('승인일자 칸을 찾지 못했습니다'); }
        await typeIn(di[0], ds[0]); await typeIn(di[1], ds[ds.length - 1]);
        const cg = [...root.querySelectorAll('*')].find(y => y.gridView);
        [...root.querySelectorAll('button')].filter(b => vis(b) && b.getBoundingClientRect().top > 0).find(b => /icon-btn-search/.test((b.querySelector('img') || {}).src || ''))?.click();
        await waitFor(() => rows(cg).length, 6000, 150); await wait(400);
        const {picks, missing} = R.exqCardPicks(rows(cg), res.cards);
        if (missing.length) { btnTxt(root, '취소')?.click(); step('카드 연결', false, `카드승인내역에서 찾지 못한 내역: ${missing.map(m => `${m.merchant || ''} ${expWon(R.parseWon(m.amount))}(${m.why})`).join(', ')}`); throw new Error('카드'); }
        cg.gridView.checkAll(false); picks.forEach(i => cg.gridView.checkItem(i, true)); await wait(250);
        outcome = 'unsure';
        btnTxt(root, '확인').click();
        const want = picks.map(i => String(rows(cg)[i]?.sunginNb || ''));
        const linked = await waitFor(() => { const have = rows(T).filter(r => r.lnSq).map(r => String(r.sunginNb || '')); return want.every(x => have.includes(x)); }, 10000, 200);
        if (!step('카드 연결', linked, linked ? `카드 승인 ${picks.length}건을 채주로 연결했습니다` : `카드 연결을 확인하지 못했습니다${alertText() ? ': ' + alertText() : ''}`)) throw new Error('카드');
        outcome = 'fail';
      }
      // 7) 금액 대조
      // 카드를 연결하면 결의서·채주 금액은 바로 바뀌지만 내역(예산과목) 표는 화면에 옛 값(0)이 남을 때가 있다(2026-12-06).
      // 다른 줄로 옮겼다가 돌아와 내역을 다시 불러온 뒤 대조한다.
      const detAmt = () => Number(rows(B).find(r => r.bgSq)?.trPayAm) || 0;
      for (let k = 0; k < 3 && detAmt() !== res.total; k++) {
        const other = rows(H).findIndex((r, i) => i !== idx);
        if (other >= 0) { H.gridView.setCurrent({itemIndex: other, fieldName: 'docuFg'}); await wait(700); }
        H.gridView.setCurrent({itemIndex: idx, fieldName: 'docuFg'});
        await waitFor(() => detAmt() === res.total, 3000, 150);
      }
      // 머리 줄을 옮기면 채주 표가 비므로 내역 줄을 다시 골라 채주를 불러온다
      const tSum = () => rows(T).filter(r => r.lnSq).reduce((s, r) => s + (Number(r.unitAm) || 0), 0);
      const bi = Math.max(0, rows(B).findIndex(r => r.bgSq));
      B.gridView.setFocus(); B.gridView.setCurrent({itemIndex: bi, fieldName: 'mgtNm'});
      await waitFor(() => tSum() === res.cardTotal, 5000, 150);
      const hAmt = Number(rows(H)[idx]?.unitAm) || 0, bAmt = detAmt(), tAmt = tSum();
      const okAmt = hAmt === res.total && bAmt === res.total && tAmt === res.cardTotal;
      if (!step('금액', okAmt, `결의서 ${expWon(hAmt)} · 내역 ${expWon(bAmt)} · 카드 채주 ${expWon(tAmt)} / 확인한 합계 ${expWon(res.total)}`, {isBody: 1})) throw new Error('금액');
      if (res.trans.length) { step('계좌이체 채주', false, `계좌이체 ${res.trans.length}건은 자동으로 넣지 않았습니다. 결의서입력 화면에서 채주를 넣은 뒤 결재상신하세요`, {keep: 1}); outcome = 'unsure'; throw new Error('이체'); }
      // 8) 결재상신 창 열기 → 결재 직전까지 채우기
      H.gridView.checkAll(false); H.gridView.checkItem(idx, true); await wait(300);
      allow(() => btnTxt(d, '결재상신')?.click());
      const up = await waitFor(() => { const h = [...d.querySelectorAll('h1')].filter(vis).find(x => (x.innerText || '').trim() === '전자결재상신'); let c = h; while (c && !btnTxt(c, '확인')) c = c.parentElement; return c; }, 6000);
      if (!up) throw new Error(`전자결재상신 창이 열리지 않았습니다${alertText() ? ': ' + alertText() : ''}`);
      const formNow = () => (up.innerText || '').match(/지출결의서[^\n]*/)?.[0]?.trim() || '';
      // 결재양식: 지난 결재 문서(건의는 기안포함, 품의는 기안미포함)와 다르면 목록에서 같은 이름을 고른다
      if (p.expenseForm && formNow() !== p.expenseForm) {
        const press = el => { for (const t of ['mousedown', 'mouseup', 'click']) el.dispatchEvent(new w.MouseEvent(t, {bubbles: true, cancelable: true, view: w, button: 0})); };
        const cur = [...up.querySelectorAll('*')].find(x => x.children.length === 0 && /^지출결의서/.test((x.textContent || '').trim()));
        const dd = cur && cur.closest('[class*="OBTDropDownList"]');
        if (dd) { press(dd.querySelector('button') || dd); const opt = await waitFor(() => [...d.querySelectorAll('li')].filter(vis).find(li => (li.textContent || '').trim() === p.expenseForm), 2000); if (opt) press(opt); await waitFor(() => formNow() === p.expenseForm, 2000); }
      }
      const form = formNow();
      const tLab = [...up.querySelectorAll('*')].find(x => x.children.length === 0 && (x.textContent || '').trim() === '제목' && vis(x)), tq = tLab && tLab.getBoundingClientRect();
      const tIn = tq && [...up.querySelectorAll('input')].filter(vis).find(i => { const q = i.getBoundingClientRect(); return Math.abs(q.top + q.height / 2 - (tq.top + tq.height / 2)) < 16 && q.left > tq.right - 2; });
      if (!tIn) { btnTxt(up, '취소')?.click(); throw new Error('전자결재상신 창의 제목 칸을 찾지 못했습니다'); }
      outcome = 'unsure'; // 여기부터는 결재 창이 열렸거나 열렸을 수 있다
      if (tIn && tIn.value !== title) await typeIn(tIn, title);
      step('결재양식', !p.expenseForm || form === p.expenseForm, form ? `${form}${p.expenseForm && form !== p.expenseForm ? ` · 지난 결재 문서는 ${p.expenseForm}입니다. 양식을 확인하세요` : ''}` : '양식 이름을 읽지 못했습니다', {keep: 1});
      let pop = null; const patched = [];
      for (const t of [w, window]) { try { const o = t.open; const wr = function (...x) { const r = o.apply(this, x); if (r && !pop) pop = r; return r; }; t.open = wr; patched.push([t, o, wr]); } catch {} }
      try { allow(() => btnTxt(up, '확인').click()); await waitFor(() => pop, 12000); } finally { for (const [t, o, wr] of patched) { try { if (t.open === wr) t.open = o; } catch {} } }
      if (!step('전자결재 창', !!pop, pop ? '결재 창을 열었습니다' : '결재 창을 감지하지 못했습니다. 팝업 차단을 확인하세요(다시 누르지 않았습니다)', {keep: 1})) throw new Error('팝업');
      shown = () => !pop.closed;
      let pd = null;
      await waitFor(() => { try { if (!pop.closed && pop.document && pop.document.querySelector(GW_SEL.binderInput) && pop.document.querySelector(GW_SEL.draftTitle)) { pd = pop.document; return true; } } catch {} return false; }, 15000, 120);
      if (!pd) throw new Error('결재 창의 입력칸을 확인하지 못했습니다');
      installGuard(pop);
      const pf = {contentDocument: pd, contentWindow: pop, get isConnected() { return !pop.closed; }};
      const pguard = () => live() && !pop.closed && pop.document === pd;
      const pt = pd.querySelector(GW_SEL.draftTitle).value.trim();
      step('제목', pt === title, pt || '(비어 있음)');
      if (/기안포함/.test(form)) { const r = await expFillKian(pd, p, res.total, title); step('기안 본문', r.ok, r.detail, {isBody: 1}); }
      if (p.binder) { const r = await pickBinder(pf, p.binder, pguard); step('기록물철', r.ok, r.detail); } else step('기록물철', false, '건의·품의 문서의 기록물철을 몰라 고르지 않았습니다');
      { const r = await applyMyApprovalLine(pf, pguard, line); step('결재라인', r.ok, r.detail); }
      { const r = await pickRefDoc(pf, p.title, p.docNo, pguard); step('참조문서', r.ok, r.detail); }
      ready = steps.every(s => s.ok) && !AUTO.blocked.length && pguard();
      if (ready) outcome = 'done';
      step('결재 직전', ready, ready ? '결재 창을 열어 둔 채 멈췄습니다. 그 창에서 내용을 확인하고 붙임을 첨부한 뒤 [결재]를 누르세요' : '확인이 필요한 항목이 있습니다. 열린 결재 창에서 ✗ 항목을 고친 뒤 [결재]하세요', {keep: 1});
      try { pop.focus(); } catch {}
    } catch (err) {
      const msg = String((err && err.message) || err);
      if (!steps.length || steps[steps.length - 1].ok) step('중단', false, msg, {keep: 1});
    } finally { if (AUTO.tok === tok) AUTO.running = false; if (typeof progEnd === 'function') progEnd(steps, 1500); end(outcome); }
    if (made) step('결의서', true, `오늘 결의서 순번 ${made.gisuSq}(결의대기). 결재 창을 [결재] 없이 닫으면 그대로 남으니, 필요 없으면 결의서입력에서 지우세요`, {keep: 1});
    steps.push({name: '안전장치', keep: 1, ok: !AUTO.blocked.length, detail: AUTO.blocked.length ? `자동 실행 중 ${AUTO.blocked.join(', ')} 클릭을 막았습니다` : shown() ? '[결재]는 누르지 않았습니다(결재 창에서 직접 누르세요)' : '[결재]는 누르지 않았습니다. 지금 열려 있는 결재 창은 없습니다'});
    showDraftReport(`지출결의서: ${title}`, steps, ready ? ['열려 있는 결재 창(별도 창)에서 확인한 뒤 [결재]를 누르면 상신됩니다.', '붙임 파일(지급관련서류·영수증 등)은 자동으로 첨부하지 않았습니다. 결재 전에 첨부하세요.'] : []);
  }

  // 지출결의서(기안포함) 결재 창의 기안 칸(편집기 안 '수신자·(경유)·제 목·본문' 표)을 채운다(v1.76).
  // 본문은 지급 건의 본문을 지난 결의서 서식으로 바꾸고(R.expenseKianLines), 지급내역 표는 올린 결의서처럼 건의의 표를 그대로 옮긴다(v1.240).
  // 건의에 표가 없으면 표 없이 본문만 넣고, 표 자리는 있는데 읽지 못했을 때만 근거 계획서의 일시·장소·인원으로 한 줄을 만든다. 무엇을 썼는지 결과에 적는다.
  async function expFillKian(pd, p, total, title) {
    const all = patLoad().docs; let prop = all[p.id], real = null;
    if (!prop || !prop.body) return {ok: false, detail: '지급 건의 본문을 학습하지 못해 기안 칸을 비워 두었습니다. 직접 입력하세요'};
    const got = await readDocPattern({id: prop.id, ti: 'mg_20160303185413307', title: prop.title, form: prop.form, docNo: prop.docNo, date: prop.date}, {xml: true}).catch(() => null);
    if (got && !got.err) { prop = {...prop, body: got.body || prop.body, runday: got.runday || prop.runday}; real = got.xml ? R.payTableHtml(got.xml) : null; }
    const subject = String(title || '').replace(/\s*지급$/, '').trim();
    const k = R.expenseKianLines(prop.body, {runRef: R.formatRunRef(prop.runday || ''), subject, total});
    if (!k) return {ok: false, detail: '건의 본문에서 지급 금액 줄을 하나로 찾지 못해 기안 칸을 비워 두었습니다'};
    // 표 자리가 있는데 건의의 표를 읽지 못했을 때만 계획서로 만든다
    const row = k.tableAfter >= 0 && !real ? R.paymentRowsFromPlan((await expKianPlan(prop))?.body || '', total)[0] : null;
    const tableHtml = k.tableAfter < 0 ? '' : real ? real.html : R.paymentTableHtml([row]).html;
    // 예산과목처럼 긴 줄은 올린 결의서처럼 나누고 둘째 줄을 값 자리에 맞춘다(결의서 편집기에는 내어쓰기 대신 빈칸으로)
    const lines = [], cut = l => R.draftView(R.draftBreaks([l])).split('\n'); let tableAt = -1;
    k.lines.forEach((l, i) => { lines.push(...(/^붙임/.test(l) ? [l] : cut(l))); if (i === k.tableAfter) tableAt = lines.length - 1; });
    // 편집기는 결재 창이 열린 뒤 늦게 채워진다(그룹웨어가 제목 칸을 먼저 넣는다). 표가 하나로 보일 때까지 기다린다.
    const find = () => { try { const ed = pd.getElementById('editorView_1').contentDocument.getElementById('dzeditor_0').contentDocument; const l = [...ed.querySelectorAll('table')].filter(t => t.rows.length >= 4 && /^\s*수신자/.test(t.rows[0].innerText || '') && /제\s*목/.test(t.rows[2].innerText || '')); return l.length === 1 ? l : null; } catch { return null; } };
    const box = await waitFor(find, 15000, 200);
    if (!box || box.length !== 1) return {ok: false, detail: '기안 칸(수신자·제목·본문 표)을 하나로 찾지 못했습니다. 직접 입력하세요'};
    const t = box[0], tc = t.rows[2].cells[t.rows[2].cells.length - 1], bc = t.rows[3].cells[0];
    tc.innerHTML = `<p style="margin:0px;font-size:12pt;font-family:굴림체;"><span style="font-family:굴림체;font-size:12pt;">${esc(title)}</span></p>`;
    bc.innerHTML = R.expenseKianHtml(lines, tableAt, tableHtml);
    await wait(300);
    const okTitle = (tc.innerText || '').trim() === title, chk = R.expenseKianCheck(bc.innerText || '', k.lines), tchk = !tableHtml ? {ok: true} : real ? R.payTableCheck(bc.innerText || '', real.texts) : R.paymentTableCheck(bc.innerText || '', [row]);
    const gaps = !row ? [] : [!row.when && '일시', !row.place && '장소', !row.who && '대상 및 인원'].filter(Boolean);
    const ok = okTitle && chk.ok && tchk.ok && !gaps.length;
    const from = !tableHtml ? '건의에 표 자리가 없어 표 없이' : real ? '건의의 표를 그대로 옮겨' : '건의의 표를 읽지 못해 지급내역은 근거 계획서의 일시·장소·인원으로 한 줄을 만들어(건의와 다를 수 있으니 확인)';
    const gap = real && real.total && real.total !== total ? ` · 결의 금액 ${expWon(total)}, 건의 표 합계 ${expWon(real.total)} · 맞는지 확인하세요` : '';
    return {ok, detail: ok ? `제목·관련 문서(${R.formatRunRef(prop.runday || '')})·지급금액·예산과목과 함께 ${from} 넣고 다시 읽어 확인했습니다${gap}` : !okTitle || !chk.ok ? '기안 칸에 넣은 글을 다시 읽어 확인하지 못했습니다. 직접 확인하세요' : gaps.length ? `지급내역 표의 ${gaps.join('·')}을(를) 근거 계획서에서 찾지 못해 비워 두었습니다. 표를 채운 뒤 직접 임시저장하세요` : '지급내역 표를 다시 읽어 확인하지 못했습니다'};
  }
  // 건의가 참조한 계획서. 비서가 읽어 둔 문서에 없으면 1년치 상신 목록에서 번호로 찾아 읽는다(연초 계획서).
  async function expKianPlan(prop) {
    const nos = R.proposalPlanNos(prop), pick = docs => nos.map(n => docs.find(x => x && x.docNo === n && /계획/.test(x.title || ''))).find(Boolean) || null;
    let plan = pick(Object.values(patLoad().docs));
    if (!plan && nos.length && typeof draftPlanListLoad === 'function') { await draftPlanListLoad(); plan = pick([...Object.values(patLoad().docs), ...Object.values(draftPlanListDocs())]); }
    return plan && typeof draftPlanRead === 'function' ? await draftPlanRead(plan).catch(() => null) || plan : plan;
  }
