// GW 비서 · 근태·연차 영역의 화면 처리기 (R1 4b, 2026-12-05). core/events.js 의 case 에서 옮겼다.
// core/events.js 의 default 가 data-act 이름으로 HOME_ACTS 를 부른다. 처리기는 (el, v, e) 를 받으며, 예전 case 의 break 는 return 이다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  HOME_ACTS.quickAtt = (el, v, e) => { quickAttendanceApplication(el.dataset.t); };
  HOME_ACTS.goAttendanceDay = (el, v, e) => { if (!go('attendance')) return; S.att.day = v; if (S.att.month !== v.slice(0, 6)) { S.att.rows = null; S.att.month = v.slice(0, 6); loadAttendance(v.slice(0, 6)); } else renderMain(); };
  HOME_ACTS.attMonth = (el, v, e) => { loadAttendance(v); };
  HOME_ACTS.attHistKind = (el, v, e) => { S.att.histKind = v; renderMain(); [...root.querySelectorAll('[data-act=attHistKind]')].find(button => button.dataset.v === v)?.focus(); };
  HOME_ACTS.attHistToggle = (el, v, e) => { S.att.histAll = !S.att.histAll; renderMain(); root.querySelector('[data-act=attHistToggle]')?.focus(); };
  HOME_ACTS.attDay = (el, v, e) => { S.att.day = S.att.day === v ? '' : v; renderMain(); };
  HOME_ACTS.csvAtt = (el, v, e) => { download(`근태_${S.att.month}.csv`, R.toCsv(S.att.rows, [{label: '날짜', value: r => ymd8(r.date)}, {label: '근무유형', key: 'workType'}, {label: '출결', key: 'result'}, {label: '근태항목', key: 'item'}, {label: '상태', key: 'status'}, {label: '출근', value: r => hm4(r.come)}, {label: '퇴근', value: r => hm4(r.leave)}, {label: '인정(분)', key: 'recognizedMin'}]), 'text/csv;charset=utf-8'); };
