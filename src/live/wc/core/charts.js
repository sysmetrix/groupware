// GW 비서 · 현황 (charts moved off the home screen)
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  // ----- 현황 (charts moved off the home screen) -----
const bRateChart = (executed, budget) => typeof R === 'object' && R && typeof R.budgetRate === 'function' ? R.budgetRate(executed, budget) : (budget > 0 ? executed / budget * 100 : 0); // 집행률 표시(모델이 없는 조각 시험에서는 원래 계산)
  function vOverview() {
    const dlN = (S.a.deadlines || []).filter(x => x.dday >= -1 && x.dday <= 14).length;
    const pendN = S.a.approval?.lists?.pending?.total ?? S.a.approval?.lists?.pending?.docs?.length;
    const anomN = (S.a.anomalies || []).length;
    const el = S.a.budget?.elapsedPct;
    const strip = `<p class="ov-line" role="region" aria-label="업무 현황 요약">결재 대기 <b>${Number.isFinite(pendN) ? pendN + '건' : '확인 불가'}</b> · 2주 안 기한 <b>${dlN}건</b> · 근태 확인 필요 <b>${anomN}건</b> · 올해 <b>${Number.isFinite(el) ? el + '%' : '확인 불가'}</b>${Number.isFinite(el) ? ' 지남' : ''}</p>`;
    return `${pgh('보고')}${strip}<div class="cards ov-cards">${chartDeadlines()}${chartFlow()}${chartWeekly()}${chartAttendance()}${chartBudget()}${chartTrend()}</div>`;
  }

  // All interactive SVG marks have an equivalent native button in a screen-reader table (no toggle clutter).
  const chartHead = (title, note) => `<div class="card2"><div class="ct"><h2 class="u-m-0">${esc(title)}</h2><span class="muted">${esc(note)}</span></div>`;
  function chartTable(caption, headers, rows) {
    return '<table class="vh"><caption>' + esc(caption) + '</caption><tr>' + headers.map(h => '<th scope="col">' + esc(h) + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map(v => '<td>' + v + '</td>').join('') + '</tr>').join('') + '</table>';
  }
  const chartButton = (act, data, label) => '<button type="button" class="btn sm ghost" data-act="' + act + '" ' + data + '>' + esc(label) + '</button>';
  // ----- charts (inline SVG, clickable) -----
  function chartFlow() {
    const lists = S.a.approval.lists, counts = Object.fromEntries(S.a.approval.counts.map(c => [c.name, c]));
    const rows = [['myReceipt', '내 접수 대기', lists.myReceipt?.total ?? 0], ['distWaiting', '배부 대기', lists.distWaiting?.total ?? 0], ['deptWaiting', '부서 접수 대기', lists.deptWaiting?.total ?? 0], ['pending', '결재 대기', lists.pending?.total ?? 0], ['sendWaiting', '발송 대기', lists.sendWaiting?.total ?? 0], ['viewing', '미열람 열람문서', counts['열람문서']?.count ?? 0], ['progress', '부서 진행', counts['부서진행문서']?.count ?? 0]];
    for (const row of rows) { const source = lists[row[0]]; if (row[0] !== 'progress' && (!source || source.error)) row[2] = null; }
    const max = Math.max(1, ...rows.map(r => r[2] || 0));
    const bars = rows.map(([k,n,v]) => {
      const content = `<span>${esc(n)}</span><span class="budget-bar-track" aria-hidden="true"><span class="budget-bar-fill" style="width:${100*(v||0)/max}%"></span></span><b>${v === null ? '미확인' : v+'건'}</b>`;
      return k === 'progress' ? `<div class="rp-flow">${content}</div>` : `<button type="button" class="btn sm rp-flow" data-act="goApproval" data-v="${k}">${content}</button>`;
    }).join('');
    return `${chartHead('결재·문서유통 흐름','항목을 누르면 목록')}${bars}${chartTable('결재·문서유통 흐름', ['종류', '건수'], rows.map(([k,n,v]) => [k === 'progress' ? esc(n) + ' (집계 전용)' : chartButton('goApproval', `data-v="${k}"`, n), v === null ? '확인 불가' : esc(v)]))}</div>`;
  }
  // v1.141: 점을 누르는 타임라인(점 하나뿐이면 거의 빈 그림) 대신, 가까운 기한을 날짜순 목록으로 보인다. 휴가가 낀 날은 표시한다.
  function chartDeadlines() {
    const items = S.a.deadlines.filter(x => x.dday >= -1 && x.dday <= 14).slice().sort((p, q) => p.dday - q.dday);
    const off = new Set((S.raw.data.leave?.upcoming || []).map(u => R.dday(ymd8(u.start))));
    const rows = items.slice(0, 6).map(x => '<button type="button" class="btn sm rp-flow ov-dl" data-act="selDeadline" data-k="' + esc(x.key || '') + '" data-title="' + esc(x.title) + '"><span class="ov-dd ' + (x.dday <= 1 ? 'hi' : x.dday <= 3 ? 'md' : '') + '">' + esc(ddayText(x.dday)) + '</span><span class="ov-t">' + esc(x.title) + '</span><span class="muted">' + esc(x.date) + (off.has(x.dday) ? ' · 휴가' : '') + '</span></button>').join('');
    const more = items.length > 6 ? '<div class="muted ov-more">외 ' + (items.length - 6) + '건 · 아래 표에서 모두 볼 수 있습니다</div>' : '';
    return chartHead('다가오는 기한', items.length ? items.length + '건 · 항목을 누르면 열림' : '2주 안 기한 없음') + (rows || '<p class="muted">앞으로 2주 안에 확인된 기한이 없습니다.</p>') + more + (items.length ? chartTable('2주 기한', ['날짜', '항목'], items.map(x => [esc(x.date), chartButton('selDeadline', 'data-k="' + esc(x.key || '') + '" data-title="' + esc(x.title) + '"', x.title)])) : '') + '</div>';
  }
  // v1.141: 최근 8주 상신 건수(주 시작 월요일)와 양식별 상위 5개. 다른 화면에 없는 정보다. 자료는 화면을 열 때 한 번 읽어 10분 동안 쓴다(ovLoad).
  function chartWeekly() {
    const o = S.ovSub;
    if (!o) return '';
    if (o.busy && !o.docs) return chartHead('최근 8주 상신', '읽는 중…') + '<p class="muted"><span class="spin"></span> 최근 8주 상신 문서를 읽고 있습니다.</p></div>';
    if (!o.docs) return o.err ? chartHead('최근 8주 상신', '읽지 못함') + '<p class="muted">상신 문서를 읽지 못했습니다. 잠시 뒤 다시 열어 보세요.</p></div>' : '';
    const t0 = new Date(), base = Date.UTC(t0.getFullYear(), t0.getMonth(), t0.getDate()), dow = (new Date(base).getUTCDay() + 6) % 7, thisMon = base - dow * 86400000;
    const weeks = Array.from({length: 8}, (_, i) => thisMon - (7 - i) * 7 * 86400000), n = weeks.map(() => 0), forms = new Map(); let recv = 0;
    for (const d of o.docs) {
      const m = String(d.date || '').replace(/\D/g, '').match(/^(\d{4})(\d{2})(\d{2})/); if (!m) continue;
      const at = Date.UTC(+m[1], +m[2] - 1, +m[3]), wi = weeks.findIndex(w => at >= w && at < w + 7 * 86400000);
      if (wi < 0) continue;
      if (d.form === '접수문서') { recv++; continue; } // 상신문서함에 함께 오는 내 접수문서는 상신이 아니다
      n[wi]++; const f = String(d.form || '기타').replace(/\(.*$/, '').trim() || '기타'; forms.set(f, (forms.get(f) || 0) + 1);
    }
    const max = Math.max(1, ...n), label = w => { const x = new Date(w); return (x.getUTCMonth() + 1) + '/' + x.getUTCDate(); };
    const bars = n.map((v, i) => { const h = Math.round(38 * v / max); return '<g><title>' + label(weeks[i]) + ' 주 ' + v + '건</title><rect x="' + (8 + i * 32) + '" y="' + (56 - h) + '" width="24" height="' + h + '" rx="3" fill="' + (i === 7 ? 'var(--accent)' : 'var(--line2)') + '"/><text x="' + (20 + i * 32) + '" y="' + (53 - h) + '" font-size="12" text-anchor="middle" fill="var(--fg)">' + (v || '') + '</text><text x="' + (20 + i * 32) + '" y="72" font-size="12" text-anchor="middle" fill="var(--muted)">' + label(weeks[i]) + '</text></g>'; }).join('');
    const top = [...forms.entries()].sort((p, q) => q[1] - p[1]).slice(0, 5), fmax = Math.max(1, ...top.map(x => x[1]));
    const frows = top.map(([k, v]) => '<div class="rp-flow"><span>' + esc(k) + '</span><span class="budget-bar-track" aria-hidden="true"><span class="budget-bar-fill" style="width:' + (100 * v / fmax) + '%"></span></span><b>' + v + '건</b></div>').join('');
    const total = n.reduce((p, q) => p + q, 0), note = o.partial ? '최근 ' + o.docs.length + '건까지만 읽음' : '합계 ' + total + '건' + (recv ? '(접수문서 ' + recv + '건은 뺌)' : '');
    return chartHead('최근 8주 상신', note + ' · 막대 아래는 주 시작일(월)') + '<svg role="img" aria-label="주별 상신 건수, 자세한 수치는 아래 데이터 표" viewBox="0 0 270 78" width="100%" height="96">' + bars + '</svg>' + (frows ? '<div class="ov-sub">양식별 상위 5</div>' + frows : '') + chartTable('최근 8주 상신', ['주 시작', '건수'], weeks.map((w, i) => [esc(label(w)), esc(n[i])])) + '</div>';
  }
  // 화면을 열 때 부른다(views.js). 10분 안에 읽은 자료가 있으면 다시 읽지 않는다. 실패하면 그 화면에서는 다시 시도하지 않는다.
  async function ovLoad() {
    if (S.view !== 'overview') return;
    const o = S.ovSub, owner = currentKey, epoch = S.apEpoch;
    if (o && (o.busy || o.err || (o.docs && Date.now() - o.at < 600000))) return;
    S.ovSub = {...(o || {}), busy: true, err: false};
    renderMain();
    try {
      const docs = []; let partial = false;
      for (let page = 1; page <= 5; page++) {
        const r = await GW.approvalPage('submitted', page, {days: 56, size: 100});
        if (owner !== currentKey || epoch !== S.apEpoch) return;
        docs.push(...r.docs);
        if (r.docs.length < 100) break;
        if (page === 5) partial = true;
      }
      S.ovSub = {docs, at: Date.now(), partial, busy: false};
    } catch (err) {
      if (owner !== currentKey || epoch !== S.apEpoch) return;
      S.ovSub = {...(S.ovSub || {}), busy: false, err: true};
    }
    if (S.view === 'overview') renderMain();
  }
  function chartBudget() {
    const projs = (typeof budgetPinned === 'function' ? budgetPinned(S.a.budget.projects) : S.a.budget.projects || []).filter(x => !x.error && x.rows.length);
    if (!projs.length) return '';
    // 사업 전체를 담은 항목의 rows[0]은 첫 번째 관일 뿐이라 사업 합계(total)를 쓴다(홈 카드와 같은 규칙).
    const dl = typeof R.budgetDeadline === 'function' && typeof R.kstNow === 'function' ? (p => R.budgetDeadline(p, typeof R.workHoursKrHolidays === 'function' ? R.workHoursKrHolidays(`${p.y}0101`, `${p.y}1231`) : []))(R.kstNow(new Date())) : null, note = dl ? dl.label : '예산 대비 집행률'; // 올해 경과율과 견주지 않는다(연말에 몰아 집행)
    const nameOf = p => ((S.settings.budget || []).find(b => b && b.project === p.project && (b.filter || '') === (p.filter || '')) || {}).label || p.label || p.project;
    const headOf = p => !p.filter && p.total && Number.isFinite(Number(p.total.budget)) ? {...p.total, code: '', name: nameOf(p)} : p.rows[0];
    const bar = (r, y, label, projId) => { const rate = bRateChart(r.executed, r.budget); return `<g class="hit" role="button" tabindex="0" aria-label="${esc(label)} 집행률 ${pct(rate)}" data-act="goBudgetCode" data-v="${esc(r.code)}" data-p="${esc(projId || '')}"><text x="96" y="${y + 10}" font-size="12" text-anchor="end" fill="var(--fg)">${esc(label.length > 10 ? label.slice(0, 9) + '…' : label)}<title>${esc(r.name)}</title></text><rect x="100" y="${y + 1}" width="150" height="11" rx="3" fill="var(--soft)" stroke="var(--line)" stroke-width=".5"/><rect x="100" y="${y + 1}" width="${Math.max(0, Math.min(150, rate * 1.5))}" height="11" rx="3" fill="${r.budget > 0 && r.executed > r.budget ? 'var(--hi)' : 'var(--accent)'}"><title>${esc(r.name)} 집행 ${pct(rate)} (예산 ${won(r.budget)}원)</title></rect><text x="254" y="${y + 10}" font-size="12" fill="var(--fg)">${pct(rate)}</text></g>`; };
    if (projs.length > 1) {
      const shown = projs.slice(0, 6);
      const rows = shown.map((p, i) => {
        const head = headOf(p), name = nameOf(p);
        return bar(head, i * 18, name, p.project);
      }).join('');
      return `${chartHead(`예산 · 내 사업 ${projs.length}개`, note)}<svg viewBox="0 0 304 ${shown.length * 18}" width="100%" height="${shown.length * 18}">${rows}</svg>${chartTable('내 사업 예산 집행', ['사업', '예산', '집행', '잔액', '집행률'], shown.map(p => { const head = headOf(p), name = nameOf(p); return [chartButton('goBudgetCode', `data-v="${esc(head.code)}" data-p="${esc(p.project || '')}"`, name), won(head.budget), won(head.executed), won(head.balance), pct(bRateChart(head.executed, head.budget))]; }))}</div>`;
    }
    const p = projs[0], head = headOf(p);
    const leaves = p.rows.filter(r => r.level === '세' && r.code !== p.filter).slice(0, 5); // 세목 하나만 담았으면 머리줄과 같은 줄이다
    const short = shortLabels(leaves.map(r => r.name));
    const rows = [bar(head, 0, head.name, p.project), ...leaves.map((r, i) => bar(r, (i + 1) * 18, short[i], p.project))].join('');
    return `${chartHead(`예산 · ${nameOf(p)}`,note)}<svg viewBox="0 0 304 ${(leaves.length + 1) * 18}" width="100%" height="${(leaves.length + 1) * 18}">${rows}</svg>${chartTable('예산 집행', ['과목', '예산', '집행', '잔액', '집행률'], [head, ...leaves].map(r => [chartButton('goBudgetCode', `data-v="${esc(r.code)}" data-p="${esc(p.project || '')}"`, r.name), won(r.budget), won(r.executed), won(r.balance), pct(bRateChart(r.executed, r.budget))]))}</div>`;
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
  function chartAttendance() {
    const allDays = [...(S.raw.data.attendance?.days || [])].sort((a,b) => a.date.localeCompare(b.date));
    const month = allDays.at(-1)?.date.slice(0,6);
    const days = allDays.filter(r => r.date.startsWith(month));
    if (!days.length) return '';
    const first = days[0].date;
    const off = new Date(Number(first.slice(0, 4)), Number(first.slice(4, 6)) - 1, 1).getDay();
    const pos = r => off + Number(r.date.slice(6)) - 1;
    // 판정은 근태 달력과 같은 함수로 한다(지문이 없는 평일을 여기서만 '결근'으로 보이던 것). 그룹웨어 원래 값은 설명에 남긴다.
    const judge = attDayJudge(month, new Map(S.a.anomalies.map(x => [x.date, x])));
    const NAME = {leave: '휴가', missing: '확인 필요', work: '정상', off: '휴일', applied: '신청', none: '미확인'}, BG = {leave: 'var(--accent-soft)', missing: 'var(--hi-soft)', work: 'var(--ok-soft)', off: 'var(--soft)', applied: 'var(--accent-soft)', part: 'var(--md-soft)', none: 'var(--card)'};
    // 신청(외출·출장 등)이 있는 날의 '지각·조퇴'는 신청대로 빠진 시간이므로 근태 달력과 같이 '일부 근무'로 적는다.
    const textOf = (r, day) => { const result = String(r.result || '').trim(), label = day.kind === 'part' ? (r.applied && r.item ? '일부 근무' : result || '미확인') : day.kind === 'off' && /근무일대체/.test(r.workType || '') ? '대체근무' : NAME[day.kind]; return {label, raw: result && label !== result ? `그룹웨어 기록 ${result}` : ''}; };
    const cells = days.map(r => {
      const i = pos(r), day = judge(r.date, r), {label, raw} = textOf(r, day);
      const bg = BG[day.kind];
      const detail = [ymd8(r.date), label, raw, r.item, r.status].filter(Boolean).join(' · ');
      return `<button type="button" class="btn sm" data-act="goAttendanceDay" data-v="${esc(r.date)}" aria-label="${esc(detail)}" title="${esc(detail)}" style="grid-area:${Math.floor(i / 7) + 1}/${i % 7 + 1};${typeof today === 'function' && today().replace(/-/g, '') === r.date ? 'outline:2px solid var(--accent);outline-offset:-2px;' : ''}display:block;height:auto;padding:3px 1px;white-space:normal;overflow-wrap:anywhere;background:${bg}"><b>${Number(r.date.slice(6))}</b><br>${esc(label)}</button>`;
    }).join('');
    const wd = '<div aria-hidden="true" style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;margin-bottom:3px;font-size:12px;text-align:center;color:var(--muted)">' + ['일', '월', '화', '수', '목', '금', '토'].map((x, i) => '<span>' + x + '</span>').join('') + '</div>';
    return `${chartHead(`${month.slice(0,4)}년 ${month.slice(4)}월 근태`,`날짜를 누르면 상세`)}${wd}<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;margin-bottom:8px">${cells}</div>${chartTable('조회된 근태', ['날짜', '결과'], allDays.map(r => { const t = textOf(r, judge(r.date, r)); return [chartButton('goAttendanceDay', `data-v="${esc(r.date)}"`, ymd8(r.date)), esc([t.label, t.raw].filter(Boolean).join(' · '))]; }))}</div>`;
  }
  function chartTrend() {
    const h = S.history.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.date)).slice().sort((a,b) => a.date.localeCompare(b.date)).slice(-14);
    if (h.length < 2) return '';
    const start = Date.parse(h[0].date), end = Date.parse(h.at(-1).date), span = Math.max(864e5, end - start);
    const max = Math.max(1, ...h.flatMap(x => [Number(x.total) || 0, Number(x.high) || 0]));
    const px = x => 10 + (Date.parse(x.date) - start) / span * 250;
    const py = v => 70 - Number(v) / max * 60;
    // Do not connect missing dates, which are unknown rather than zero.
    const lines = ['total','high'].map(k => h.slice(1).map((x,i) => Date.parse(x.date) - Date.parse(h[i].date) === 864e5 && Number.isFinite(x[k]) && Number.isFinite(h[i][k]) ? '<line x1="' + px(h[i]) + '" y1="' + py(h[i][k]) + '" x2="' + px(x) + '" y2="' + py(x[k]) + '" stroke="' + (k === 'total' ? 'var(--accent)' : 'var(--hi)') + '"' + (k === 'high' ? ' stroke-dasharray="4 3"' : '') + ' stroke-width="2"/>' : '').join('')).join('');
    return chartHead('처리할 일 추이','실선 전체 · 점선 긴급 · 끊김은 미조회') + '<svg role="img" aria-label="날짜별 처리할 일 추이, 상세 수치는 아래 데이터 표" viewBox="0 0 280 94" width="100%" height="94">' + lines + h.map(x => Number.isFinite(x.total) ? '<circle cx="' + px(x) + '" cy="' + py(x.total) + '" r="3" fill="var(--accent)"><title>' + esc(x.date) + ' 전체 ' + x.total + '</title></circle>' : '').join('') + '<text x="10" y="90" font-size="11" fill="var(--fg)">' + esc(h[0].date) + '</text><text x="260" y="90" text-anchor="end" font-size="11" fill="var(--fg)">' + esc(h.at(-1).date) + '</text></svg>' + chartTable('처리할 일 추이', ['날짜','전체','긴급'], h.map(x => [esc(x.date), Number.isFinite(x.total) ? esc(x.total) : '확인 불가', Number.isFinite(x.high) ? esc(x.high) : '확인 불가'])) + '</div>';
  }
