// GW 비서 · 기안 창에 파일 붙이기 (v1.237, 여러 개는 v1.238)
// 기안 창의 숨은 파일 고르기 칸에 사용자가 고른 파일을 넣는다(사람이 [파일 추가]로 고른 것과 같다). 이때는 목록에만 오르고, 서버에는 임시저장할 때 올라간다(2026-12-25 실제 화면 확인).
// 그래서 정말 붙었는지는 임시저장 뒤 임시보관문서의 첨부 개수로 다시 본다(temp-save.js).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  async function attachDraftFile(f, file, guard) {
    const d = f.contentDocument, w = f.contentWindow, norm = s => String(s || '').normalize('NFC').replace(/\s+/g, ''), want = norm(file.name) + '(';
    const listed = () => [...d.querySelectorAll(GW_SEL.fileNames)].filter(p => norm(p.title).startsWith(want)).length;
    if (listed()) return {ok: true, detail: `${file.name} · 이미 붙어 있습니다`};
    const inp = d.querySelectorAll(GW_SEL.fileInput);
    if (inp.length !== 1) return {ok: false, detail: '첨부파일 칸을 찾지 못했습니다. 기안 창에서 직접 붙이세요.'};
    try { await file.slice(0, 16).arrayBuffer(); } catch { return {ok: false, detail: '고른 뒤에 파일이 바뀌었거나 옮겨져 읽지 못했습니다. 기안 창에서 직접 붙이세요.'}; }
    if (!guardLive(guard)) return guardStopped();
    const dt = new w.DataTransfer(); dt.items.add(new w.File([file], file.name, {type: file.type || 'application/octet-stream', lastModified: file.lastModified}));
    inp[0].files = dt.files; inp[0].dispatchEvent(new w.Event('change', {bubbles: true}));
    await waitFor(() => listed() || allDlgs(d).length, 8000, 100);
    if (!guardLive(guard)) return guardStopped();
    const said = allDlgs(d).map(x => (x.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ').slice(0, 120);
    return listed() === 1 && !said ? {ok: true, detail: `${file.name} (${draftFileSize(file.size)})`} : {ok: false, detail: `${said || '첨부 목록에 파일이 보이지 않습니다'}. 기안 창에서 직접 붙이세요.`};
  }
  // 하나씩 넣고 목록에 오른 것을 본 뒤 다음으로 간다. 하나라도 붙지 않으면 무엇이 빠졌는지 알리고 멈춘다(임시저장하지 않는다).
  async function attachDraftFiles(f, files, guard) {
    const done = [];
    for (const file of files) {
      const r = await attachDraftFile(f, file, guard);
      if (!r.ok) return {...r, detail: `${file.name}: ${r.detail}${done.length ? ` (먼저 붙은 파일 ${done.length}개)` : ''}`};
      done.push(r.detail);
    }
    return {ok: true, detail: (done.length > 1 ? done.length + '개 · ' : '') + done.join(', ')};
  }
  const draftFileSize = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
