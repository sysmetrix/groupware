// GW 비서 · 월별 주차 근무시간 표 (근태 달력 바로 아래)
// 계산은 R.workHoursMonth(work-hours.mjs), 엑셀은 R.workHoursXlsx(work-hours-xlsx.mjs)에 있고 여기서는 그리기·내려받기만 한다.
// 기준: 결재 완료된 신청서(출장·휴가·외출·연장·휴일근무·근무일대체). 지문은 보지 않는다(연장근무는 출근 지문 없이 퇴근만 있어도, 없어도 인정).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  function workHoursCalc(month) {
    const sched = S.raw && S.raw.data && S.raw.data.schedule;
    return R.workHoursMonth({month, infosOf: d8 => myAppInfos(d8), rows: (S.att && S.att.rows) || [], holidays: ((sched && sched.holidays) || []).map(h => String(h.date || '').replace(/-/g, '').slice(0, 8)), today: today().replace(/-/g, '')});
  }
  function workHoursView(month) {
    const p = R.kstNow(new Date()), cutoff = new Date(Date.UTC(p.y, p.m - 1, p.d - 150)).toISOString().slice(0, 10).replace(/-/g, '');
    const head = '<section aria-label="주차별 근무시간"><h2>주차별 근무시간 <span class="muted">(시간)</span></h2>';
    if (!appsReady() || !(S.att && S.att.rows) || S.att.busy) return `${head}<div class="muted" role="status">근태 신청 내역을 읽는 중입니다…</div></section>`;
    if (S.att.error) return '';
    const r = workHoursCalc(month);
    if (!r.ready || !r.weeks.length) return '';
    const f = n => (n ? n : '-'), t = r.total;
    const body = r.weeks.map((w, i) => `<tr><th scope="row">${i === 0 ? esc(S.raw?.principal?.name || '') + ' · ' : ''}${w.label}</th><td>${esc(w.range)}</td><td class="num">${f(w.normal)}</td><td class="num">${f(w.ot)}</td><td class="num">${f(w.duty)}</td><td class="num">${f(w.hol)}</td><td class="num">${f(w.etc)}</td><td class="num"><b>${f(w.total)}</b></td></tr>`).join('');
    const notes = [
      '결재 완료된 신청서 기준입니다. 주말·공휴일을 빼고 평일 하루 8시간으로 세며, 출장·교육은 정상근무, 휴가·외출은 그 시간만큼 뺍니다.',
      '연장근무는 출근 지문 없이 퇴근 지문만 있거나 지문이 없어도 신청대로 인정합니다. 근무일대체한 날은 휴일근무로 셉니다.',
      r.pending ? `결재 전(또는 확인 필요) 신청 ${r.pending}건은 뺐습니다.` : '',
      r.estimated ? '오늘 이후 날짜는 평일·신청 기준 예정치입니다.' : '',
      month + '01' < cutoff ? '신청 조회 범위(최근 150일)를 벗어난 달은 값이 비어 있을 수 있습니다.' : '',
    ].filter(Boolean);
    return `${head}<div class="bar"><span class="muted">${esc(month.slice(0, 4))}년 ${Number(month.slice(4, 6))}월 · 월~일 주차</span><button class="btn sm" data-act="whXlsx" data-v="${esc(month)}">${ic('down')}엑셀 내려받기</button><button class="btn sm" data-act="whTsv" data-v="${esc(month)}">탭으로 복사</button></div>
<div class="ledger-scroll" role="region" aria-label="주차별 근무시간 표" tabindex="0"><table><tr><th scope="col">이름·주차</th><th scope="col">해당일</th><th scope="col" class="num">소정근로<br>(정상근무)</th><th scope="col" class="num">초과근무</th><th scope="col" class="num">당직</th><th scope="col" class="num">휴일근무</th><th scope="col" class="num">기타<br>(프리데이 대체근무 등)</th><th scope="col" class="num">근무시간 계</th></tr>${body}<tr><th scope="row" colspan="2">합계</th><td class="num">${f(t.normal)}</td><td class="num">${f(t.ot)}</td><td class="num">${f(t.duty)}</td><td class="num">${f(t.hol)}</td><td class="num">${f(t.etc)}</td><td class="num"><b>${f(t.total)}</b></td></tr></table></div>
<ul class="muted">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></section>`;
  }
  HOME_ACTS.whTsv = (el, v) => {
    const r = workHoursCalc(v || S.att.month);
    if (!r.ready) { toast('근태 신청 내역을 아직 읽지 못했습니다.'); return; }
    copyText(R.workHoursTsv(r, S.raw?.principal?.name || ''));
  };
  HOME_ACTS.whXlsx = (el, v) => {
    const month = v || S.att.month, r = workHoursCalc(month);
    if (!r.ready) { toast('근태 신청 내역을 아직 읽지 못했습니다.'); return; }
    try {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([R.workHoursXlsx(r, {name: S.raw?.principal?.name || ''})], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      a.href = url; a.download = R.workHoursXlsxName({month, dept: S.raw?.principal?.deptName}); a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast('엑셀 파일을 내려받았습니다.');
    } catch (e) { toast('엑셀 파일을 만들지 못했습니다: ' + e.message); }
  };
