// GW 비서 · 공용 차트·표 도우미 (v1.258: 기존 현황 차트 6종은 report/report-dash.js 로 전면 재개편).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  function chartTable(caption, headers, rows) {
    return '<table class="vh"><caption>' + esc(caption) + '</caption><tr>' + headers.map(h => '<th scope="col">' + esc(h) + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map(v => '<td>' + v + '</td>').join('') + '</tr>').join('') + '</table>';
  }
  // Drop the words all labels share ("○ 젠더유스 거버넌스 회의비(자)" -> "회의비(자)").
  function shortLabels(names) {
    const clean = names.map(n => String(n).replace(/^[○●·\s]+/, ''));
    if (clean.length < 2) return clean;
    let p = clean[0];
    for (const n of clean) while (p && !n.startsWith(p)) p = p.slice(0, -1);
    p = p.replace(/\S+$/, '');
    return clean.map(n => n.slice(p.length).trim() || n);
  }
