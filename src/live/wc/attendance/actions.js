// GW 비서 · 근태·연차 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.attLvOpen = () => { S.att.lvOpen = !S.att.lvOpen; renderMain(); root.querySelector('[data-act="attLvOpen"]')?.focus(); };
  HOME_ACTS.attLvYear = () => { attPrevToggle(); };
  HOME_ACTS.quickAtt = (el, v, e) => { quickAttendanceApplication(el.dataset.t, /^\d{8}$/.test(v || '') ? {date: ymd8(v)} : {}); };
  HOME_ACTS.attReopen = (el, v) => { attReopenOpen(v); }; // 결과 창·알림의 [적은 값으로 다시 열기]: 준비 창만 다시 연다
  HOME_ACTS.goAttendanceDay = (el, v, e) => { if (!go('attendance')) return; S.att.day = v; if (S.att.month !== v.slice(0, 6)) { S.att.rows = null; S.att.month = v.slice(0, 6); loadAttendance(v.slice(0, 6)); } else renderMain(); HOME_ACTS.attJump(null, 'cal'); };
  // 출장 신청 결과 창 → 같은 날짜·시간의 차량 예약. 결재창이 열려 있는 동안 화면을 옮기면 결재창이 끊길 수 있어 먼저 마치게 한다.
  HOME_ACTS.attTripReserve = el => {
    let open = false; try { open = !!(attLastPop && !attLastPop.closed); } catch {}
    if (open) { toast('열려 있는 전자결재 창을 먼저 마친 뒤 눌러 주세요.'); return; }
    const {v, s, e} = el.dataset;
    closeOverlay(); resPresetCar(v, s, e); go('resource');
  };
  // 자리를 비우는 동안 대신 결재할 사람을 정하는 그룹웨어 화면. 등록은 사용자가 직접 한다.
  HOME_ACTS.attAbsence = () => {
    let open = false; try { open = !!(attLastPop && !attLastPop.closed); } catch {}
    if (open) { toast('열려 있는 전자결재 창을 먼저 마친 뒤 눌러 주세요.'); return; }
    closeOverlay(); openUrl(GW.links.route(GW.routes.absence), {title: '부재설정'});
  };
  HOME_ACTS.attMonth = (el, v, e) => { const was = S.att.month; loadAttendance(v); if (was && typeof motionSlide === 'function') motionSlide('#main .att-calendar-pane', S.att.month - was); };
  HOME_ACTS.attAppsRetry = () => { appsReload(); renderMain(); };
  HOME_ACTS.attHistKind = (el, v, e) => { S.att.histKind = v; renderMain(); [...root.querySelectorAll('[data-act=attHistKind]')].find(button => button.dataset.v === v)?.focus(); };
  HOME_ACTS.attHistFile = async (el, v) => {
    if (el.disabled) return;
    if (!attHistTable().count) { toast('내려받을 내역이 없습니다.'); return; }
    // 문서번호(일자)를 붙이려고 올해 내 상신 문서를 읽는다(읽기 전용). 못 읽으면 문서번호 칸에 '확인 불가'로 두고 그대로 만든다
    const y = attHistTable().year;
    let docs = null; el.disabled = true; const label = el.innerHTML; el.textContent = '문서번호 찾는 중…';
    try { docs = (await GW.submittedRange({from: `${y}0101`, to: `${y}1231`, size: 1000})).docs; } catch { docs = null; }
    finally { el.disabled = false; el.innerHTML = label; }
    const t = attHistTable(docs);
    const hwp = v === 'hwpx';
    try {
      const bytes = hwp ? R.docExportHwpx(t.table) : R.docExportXlsx(t.table);
      const name = `${t.year}_연차휴가_사용내역${t.sel ? '_' + t.sel.replace(/[\\/:*?"<>|]/g, '') : ''}${t.who ? '_' + t.who : ''}.${hwp ? 'hwpx' : 'xlsx'}`;
      GW.saveBlob(new Blob([bytes], {type: hwp ? 'application/hwp+zip' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), name);
      toast(`${hwp ? '한글' : '엑셀'} 파일로 내려받았습니다(${t.count}건): ${name}`);
    } catch (e) { toast('파일을 만들지 못했습니다: ' + String((e && e.message) || e).slice(0, 80)); }
  };
  HOME_ACTS.attHistToggle = (el, v, e) => { S.att.histAll = !S.att.histAll; renderMain(); root.querySelector('[data-act=attHistToggle]')?.focus(); };
  HOME_ACTS.attDay = (el, v, e) => {
    S.att.day = S.att.day === v ? '' : v; renderMain();
    // 좁은 창에서는 날짜 상세가 달력 아래에 있어 고른 즉시 보이게 한다
    if (S.att.day && typeof matchMedia === 'function' && matchMedia('(max-width:760px)').matches) root.querySelector('.att-day-preview')?.scrollIntoView({block: 'nearest'});
  };
  HOME_ACTS.attJump = (el, v, e) => { root.querySelector('[data-att-sec=' + JSON.stringify(String(v).replace(/[^a-z]/g, '')) + ']')?.scrollIntoView({block: 'start'}); };
  HOME_ACTS.csvAtt = (el, v, e) => { download(`근태_${S.att.month}.csv`, R.toCsv(S.att.rows, [{label: '날짜', value: r => ymd8(r.date)}, {label: '근무유형', key: 'workType'}, {label: '출결', key: 'result'}, {label: '근태항목', key: 'item'}, {label: '상태', key: 'status'}, {label: '출근', value: r => hm4(r.come)}, {label: '퇴근', value: r => hm4(r.leave)}, {label: '인정(분)', key: 'recognizedMin'}]), 'text/csv;charset=utf-8'); };
  // 뒤로·앞으로(NAV_AT, core/views.js): 보던 달. 고른 날은 칸을 늘리지 않고 이어 준다.
  if (typeof NAV_AT === 'object') NAV_AT.attendance = {
    at: () => S.att.month || '', soft: () => ({day: S.att.day || ''}),
    then: (m, s) => { const day = (s && s.day) || ''; if (m && S.att.month !== m) { S.att.day = day; loadAttendance(m); } else if ((S.att.day || '') !== day) { S.att.day = day; renderMain(); } },
  };
