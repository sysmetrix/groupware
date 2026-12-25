// GW 비서 · 기안 창의 한글 편집기 채우기(본문 문단 모양·줄바꿈·자간, 지출내역 표, 품의서 칸)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. drafting/draft-engine.js에서 나눔(v1.240).
  // 본문: 조직 서식 그대로 줄바꿈하고, 번호·항목 줄마다 결재문서와 같은 문단 모양을 준다.
  // 둘째 줄은 값이 시작하는 자리에 맞추고(내어쓰기), 왼쪽 정렬에 낱말 단위로 줄을 넘긴다(BreakNonLatinWord 0). 양쪽 정렬·글자 단위인 기본값은 "편/성목"처럼 낱말을 자른다.
  function putBody(f, body) {
    const d = f.contentDocument;
    const ctrl = d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl;
    if (!ctrl) return {ok: false, detail: '한글 에디터를 찾지 못했습니다'};
    // HwpCtrl drops bare LF on input. Its CRLF readback is compared as logical paragraphs.
    const fits = R.draftParas(body.text).map(p => R.draftFit(p)), plain = fits.map(x => x.plain).join('\r\n');
    ctrl.PutFieldText('_F_CONTENTS_', plain);
    ctrl.MoveToField('_F_CONTENTS_', true, true, true);
    const st = ctrl.GetPos();
    const narrow = !(typeof S === 'object' && S.settings && S.settings.draftSqueeze === false); // 자간 맞춤은 설정에서 끌 수 있다
    const want = fits.map((x, i) => [i, Math.round(x.indent * (narrow ? 1 + x.all / 100 : 1) * 200)]).filter(([, pt]) => pt); // 1pt = 200
    // 줄바꿈과 자간(v1.240). 뒤에서부터 나눠야 앞의 자리가 밀리지 않는다. 첫 문단은 본문 칸 표시만큼 자리가 밀려 있다.
    const base = i => (i ? 0 : st.pos), lineAt = (i, pos) => { ctrl.SetPos(st.list, st.para + i, pos); const k = ctrl.KeyIndicator(); return (Number(k.prnpageno) || 0) * 1000 + k.line; }; // 쪽이 넘어가면 줄 번호가 다시 1부터라 쪽까지 본다
    const cuts = fits.flatMap((x, i) => { let at = base(i); return x.segs.slice(0, -1).map(g => [i, (at += g.text.length)]); });
    for (const [i, pos] of [...cuts].reverse()) { ctrl.SetPos(st.list, st.para + i, pos); ctrl.Run('BreakLine'); }
    const shape = i => { ctrl.SetPos(st.list, st.para + i, 0); const act = ctrl.CreateAction('ParagraphShape'), set = act.CreateSet(); act.GetDefault(set); return [act, set]; };
    const seen = new Map(); let broke = 0, squeezed = 0;
    for (const [i] of cuts) { const k = seen.get(i) || 0; seen.set(i, k + 1); const at = base(i) + fits[i].segs.slice(0, k + 1).reduce((s, g) => s + g.text.length, 0) + k; if (lineAt(i, at + 1) > lineAt(i, base(i))) broke++; }
    // 내어쓰기를 준 뒤 줄이 넘치는지 편집기에서 재며 자간을 1퍼센트씩 좁힌다. 끝까지 넘치면 원래대로 둔다.
    const squeeze = () => fits.forEach((x, i) => { let at = base(i); for (const g of x.segs) { const from = at, to = at + g.text.trimEnd().length; at += g.text.length + 1; if (!g.near && !x.all) continue;
      const one = () => lineAt(i, from) === lineAt(i, to), put = sp => { ctrl.SelectText(st.para + i, from, st.para + i, to); const act = ctrl.CreateAction('CharShape'), set = act.CreateSet(); act.GetDefault(set); for (const k of ['Hangul', 'Latin', 'Hanja', 'Japanese', 'Other', 'Symbol', 'User']) set.SetItem('Spacing' + k, sp); act.Execute(set); ctrl.Run('Cancel'); };
      if (x.all) { put(x.all); squeezed++; continue; }
      let sp = 0; while (!one() && sp > -R.DRAFT_SQUEEZE) put(--sp);
      if (sp && !one()) { put(0); sp = 0; } if (sp) squeezed++;
    } });
    for (const [i, pt] of want) {
      const [act, set] = shape(i);
      set.SetItem('LeftMargin', 0); set.SetItem('Indentation', -pt); set.SetItem('AlignType', 1); set.SetItem('BreakNonLatinWord', 0);
      act.Execute(set);
    }
    if (narrow) squeeze();
    const shaped = want.filter(([i, pt]) => { const set = shape(i)[1]; return Number(set.Item('Indentation')) === -pt && Number(set.Item('AlignType')) === 1 && Number(set.Item('BreakNonLatinWord')) === 0; }).length;
    ctrl.MoveToField('_F_CONTENTS_', true, true, true);
    const text = String(ctrl.GetFieldText('_F_CONTENTS_') || '').replace(/\r?\n/g, '\n');
    const same = text === plain.replace(/\r?\n/g, '\n');
    try { ctrl.Run('ViewZoomFitWidth'); } catch {}
    try { ctrl.MoveToField('_F_CONTENTS_', true, true, true); ctrl.Run('MoveDocBegin'); } catch {}
    return {ok: same && shaped === want.length && broke === cuts.length, detail: `${fits.length}줄 기입${want.length ? ` · 줄 맞춤 ${shaped}/${want.length}` : ''}${cuts.length ? ` · 줄바꿈 ${broke}/${cuts.length}` : ''}${squeezed ? ` · 자간 맞춤 ${squeezed}줄` : ''}${same ? '' : ' · 본문 불일치'}`};
  }

  // v1.75: 본문의 표 자리(예: '  나. 지출내역')에 표를 HTML로 넣고, 문서 전체 글자를 다시 읽어 표의 값이 모두 들어갔는지 확인한다.
  async function putTable(f, table) {
    const d = f.contentDocument, ctrl = d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl;
    if (!ctrl) return {ok: false, detail: '한글 편집기를 찾지 못했습니다'};
    let pos = null;
    try {
      ctrl.InitScan(0x07, 0x0077, 0, 0, 0, 0);
      for (let i = 0; i < 3000; i++) { const r = ctrl.GetText(); if (!r || r.result <= 1) break; if (table.anchor.test(String(r.text || '').replace(/[\r\n]+$/, ''))) { ctrl.MovePos(201, 0, 0); pos = ctrl.GetPos(); break; } }
    } finally { try { ctrl.ReleaseScan(); } catch {} }
    if (!pos) return {ok: false, detail: '본문에서 표를 넣을 줄(지출내역·지급계획)을 찾지 못했습니다. 표는 직접 넣으세요.'};
    // 표 자리로 비워 둔 다음 줄이 있으면 거기에 넣는다(새 줄을 만들면 표 아래에 빈 줄이 하나 남는다).
    ctrl.SetPos(pos.list, pos.para + 1, 0); ctrl.Run('MoveParaEnd'); const next = ctrl.GetPos();
    if (next.para !== pos.para + 1 || next.pos !== 0) { ctrl.SetPos(pos.list, pos.para, pos.pos); ctrl.Run('MoveParaEnd'); ctrl.Run('BreakPara'); }
    await (table.hwpml ? ctrl.SetTextFile(table.hwpml, 'HWPML2X', 'insertfile') : ctrl.SetTextFile(table.html, 'HTML', 'insertfile'));
    await wait(300);
    const chk = R.paymentTableCheck(String(ctrl.GetTextFile('TEXT', '') || ''), table.data);
    return {ok: chk.ok, detail: chk.ok ? `${table.rows}줄 · 합계 ${Number(table.total).toLocaleString('ko-KR')}원 · ${table.hwpml ? `“${table.from}”의 표 모양 그대로` : '기본 표 모양(틀 문서의 표를 읽지 못함)'}` : `표에 들어가지 않은 값: ${chk.missing.slice(0, 4).join(', ')}`};
  }
  // v1.75: 본문 필드가 없는 표 양식(물품매입품의 등)은 머리글 칸을 찾아 아래·오른쪽 칸으로 옮겨 가며 채운다(칸에 있던 글은 지우고 넣는다).
  // 다 넣은 뒤 문서 전체 글자를 다시 읽어 넣은 값이 모두 있는지 확인한다.
  async function putCells(f, cells, tidy = null) {
    const d = f.contentDocument, ctrl = d.querySelector(GW_SEL.hwpFrame)?.contentWindow?.HwpCtrl;
    if (!ctrl) return {ok: false, detail: '한글 편집기를 찾지 못했습니다'};
    const posOf = new Map();
    const find = src => {
      if (posOf.has(src)) return posOf.get(src);
      const re = new RegExp(src); let pos = null;
      try { ctrl.InitScan(0x07, 0x0077, 0, 0, 0, 0); for (let i = 0; i < 4000; i++) { const r = ctrl.GetText(); if (!r || r.result <= 1) break; if (re.test(String(r.text || '').replace(/[\r\n]+$/, ''))) { ctrl.MovePos(201, 0, 0); pos = ctrl.GetPos(); break; } } } finally { try { ctrl.ReleaseScan(); } catch {} }
      posOf.set(src, pos); return pos;
    };
    const missingAnchor = [], go = (src, moves = []) => { const p = find(src); if (!p) return false; ctrl.SetPos(p.list, p.para, p.pos); for (const m of moves) ctrl.Run(m); return true; };
    // 지금 칸의 글 전체에 글자 크기·정렬·줄간격을 준다. 낱말 단위로 줄을 넘긴다.
    const shape = fmt => {
      ctrl.Run('MoveListBegin'); ctrl.Run('MoveSelListEnd');
      const use = (name, put) => { const a = ctrl.CreateAction(name), s = a.CreateSet(); a.GetDefault(s); put(s); a.Execute(s); };
      if (fmt.pt) use('CharShape', s => s.SetItem('Height', fmt.pt * 100));
      use('ParagraphShape', s => { if (fmt.align !== undefined) s.SetItem('AlignType', fmt.align); if (fmt.line) s.SetItem('LineSpacing', fmt.line); s.SetItem('BreakNonLatinWord', 0); });
      ctrl.Run('Cancel');
    };
    if (tidy) for (let i = 0; i < tidy.addRows; i++) if (go('^품\\s+명$', ['TableLowerCell'])) ctrl.Run('TableInsertLowerRow'); // 품목이 많으면 줄을 늘린다(아래 '이면 사용 가능' 칸을 덮지 않게)
    for (const c of cells) {
      const pos = find(c.anchor);
      if (!pos) { missingAnchor.push(c.anchor); continue; }
      ctrl.SetPos(pos.list, pos.para, pos.pos);
      for (const m of c.moves) ctrl.Run(m);
      try { ctrl.Run('TableCellBlock'); ctrl.Run('Delete'); } catch {}
      const a = ctrl.CreateAction('InsertText'), s = a.CreateSet(); a.GetDefault(s); s.SetItem('Text', c.text); a.Execute(s);
      if (c.fmt) shape(c.fmt);
      await wait(20);
    }
    const fit = tidy && !(S.settings && S.settings.goodsTidy === false) ? await tidyGoodsForm(ctrl, go, shape, tidy).catch(() => ({ok: false, lined: false})) : null;
    const text = String(ctrl.GetTextFile('TEXT', '') || '').replace(/\s+/g, ' ');
    const missing = cells.map(c => c.text).filter(v => !text.includes(String(v).replace(/\s+/g, ' ')));
    const ok = !missingAnchor.length && !missing.length;
    return {ok, isBody: 1, detail: ok ? `${cells.length}칸 기입${fit === null ? '' : fit.ok ? ' · 칸 너비와 글자 맞춤' : ' · 예산과목 칸 너비는 맞추지 못했으니 화면에서 확인하세요'}${fit && !fit.lined ? ' · 매입·제조 밑줄은 직접 그으세요' : ''}` : `확인 필요: ${[...new Set(missingAnchor)].map(a => a.replace(/[\^$\\s+]/g, '')).join(', ')}${missing.length ? ' 칸에 들어가지 않은 값 ' + missing.slice(0, 4).join(', ') : ''}`};
  }
  // 품의서 양식을 올린 문서처럼 다듬는다: 예산과목 다섯 칸을 넓혀 같은 너비로, 건명 두 줄, 산 방법(매입·제조·임차)과 납품에 밑줄.
  // 결재자가 넷 이상이면 결재란이 가려지므로 너비는 그대로 둔다. 너비가 맞았는지는 편집기에서 다시 읽는다.
  async function tidyGoodsForm(ctrl, go, shape, tidy) {
    if (go(tidy.subject.anchor, tidy.subject.moves)) shape(tidy.subject.fmt);
    const read = async () => { const x = String(await Promise.race([ctrl.GetTextFile('HWPML2X', ''), wait(6000)]) || ''); return R.goodsFormWidths(x); };
    let w = await read(), ok = !!w, lined = true;
    if (w && w.approvers <= 3 && w.budget.length === 5 && w.budget[0] < 55) {
      const steps = Math.round((320 - w.budget.reduce((a, b) => a + b, 0)) / 2.83); // 한 번에 약 2.83pt(1mm)
      if (steps > 0 && go('^통계목$')) { for (const k of ['TableCellBlock', 'TableCellBlockExtend', 'TableUpperCell', 'TableLowerCell', 'TableLowerCell', ...Array(steps).fill('TableResizeLineRight'), 'Cancel']) ctrl.Run(k); }
      if (go('^정책사업$')) for (const k of ['TableCellBlock', 'TableCellBlockExtend', ...Array(4).fill('TableRightCell'), 'TableLowerCell', 'TableDistributeCellWidth', 'Cancel']) ctrl.Run(k);
      w = await read(); ok = !!w && w.budget.every(v => Math.abs(v - 64) < 4);
    }
    for (const [src, word] of tidy.under) {
      let hit = null; const re = new RegExp(src);
      try { ctrl.InitScan(0x07, 0x0077, 0, 0, 0, 0); for (let i = 0; i < 4000; i++) { const r = ctrl.GetText(); if (!r || r.result <= 1) break; const t = String(r.text || ''); if (re.test(t)) { ctrl.MovePos(201, 0, 0); hit = {p: ctrl.GetPos(), at: t.indexOf(word)}; break; } } } finally { try { ctrl.ReleaseScan(); } catch {} }
      if (!hit || hit.at < 0) { lined = false; continue; }
      ctrl.SetPos(hit.p.list, hit.p.para, hit.p.pos + hit.at); for (let i = 0; i < word.length; i++) ctrl.Run('MoveSelRight');
      const a = ctrl.CreateAction('CharShape'), s = a.CreateSet(); a.GetDefault(s); s.SetItem('UnderlineType', 1); a.Execute(s); ctrl.Run('Cancel');
    }
    try { ctrl.Run('MoveDocBegin'); } catch {}
    return {ok, lined};
  }
