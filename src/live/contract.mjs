// GW 비서 · 수집 자료 모양 검사(순수 로직).
// 그룹웨어가 업데이트되어 응답 필드 이름이 바뀌면, 조회는 "성공"인데 제목·날짜가 빈 줄이 조용히 들어온다.
// 수집기가 정리한 자료(BWYFGW.collect()의 data)를 보고 그런 흔적을 찾아, 화면이 틀린 내용을 맞는 것처럼 보이지 않게 한다.
// briefing.mjs 뒤에 이어 붙는다: import 금지, DOM·localStorage 접근 금지, 최상위 비공개 이름은 ct 접두.

const CT_MIN_ROWS = 3;      // 줄이 이보다 적으면 비율로 판단하지 않는다(우연히 빈 값일 수 있다)
const CT_MISSING_RATE = 0.6; // 꼭 있어야 하는 값이 이 비율 이상 비어 있으면 모양이 바뀐 것으로 본다

const ctArr = v => Array.isArray(v) ? v : [];
const ctEmpty = v => v === null || v === undefined || v === '';

/** 목록 하나를 검사한다. rows 의 fields 가 대부분 비었거나, 서버는 total 건이라는데 한 줄도 못 읽었으면 문제로 적는다. */
function ctList(area, where, rows, fields, total) {
  const out = [];
  const list = ctArr(rows);
  if (Number(total) > 0 && list.length === 0) out.push({area, where, kind: 'empty-list', detail: `${total}건이 있다는데 한 줄도 읽지 못했습니다`});
  if (list.length < CT_MIN_ROWS) return out;
  for (const f of fields) {
    const missing = list.filter(r => !r || ctEmpty(r[f])).length;
    if (missing / list.length >= CT_MISSING_RATE) out.push({area, where, kind: 'missing-field', field: f, detail: `${list.length}줄 가운데 ${missing}줄에서 ${f} 값이 비어 있습니다`});
  }
  return out;
}

export const CONTRACT_AREA_LABEL = {mail: '메일', approval: '결재·문서유통', notice: '공지', schedule: '일정', attendance: '근태', leave: '연차', budget: '예산', alerts: '알림'};

/**
 * 수집 결과(raw = BWYFGW.collect()의 결과)의 모양을 검사한다.
 * 돌려주는 값: {ok, issues: [{area, where, kind, field?, detail}], areas: [문제가 있는 영역 이름]}
 * 조회 자체가 실패한 영역(status.ok === false)은 이미 따로 표시되므로 여기서는 보지 않는다.
 */
export function contractCheck(raw) {
  const issues = [];
  const data = raw && raw.data && typeof raw.data === 'object' ? raw.data : {};
  const okArea = name => !raw || !raw.status || !raw.status[name] || raw.status[name].ok !== false;

  if (data.mail && okArea('mail')) {
    const inbox = data.mail.inbox || {};
    issues.push(...ctList('mail', '받은 메일', inbox.records, ['uid', 'subject', 'date'], inbox.total));
    if (!Array.isArray(data.mail.boxes) || !data.mail.boxes.length) issues.push({area: 'mail', where: '메일함 목록', kind: 'empty-list', detail: '메일함을 하나도 읽지 못했습니다'});
  }
  if (data.approval && okArea('approval')) {
    const lists = data.approval.lists && typeof data.approval.lists === 'object' ? data.approval.lists : {};
    for (const [key, l] of Object.entries(lists)) {
      if (!l || l.error) continue;
      // 날짜는 목록 종류에 따라 원래 비어 있을 수 있어 보지 않는다.
      issues.push(...ctList('approval', l.label || key, l.docs, ['docId', 'title'])); // 건수는 서버가 시작 번호로 줄 때가 있어 비교하지 않는다
    }
    if (!Object.keys(lists).length) issues.push({area: 'approval', where: '결재함', kind: 'empty-list', detail: '결재함 목록을 하나도 읽지 못했습니다'});
  }
  if (data.notice && okArea('notice')) issues.push(...ctList('notice', '공지', data.notice.articles, ['id', 'title', 'date'], data.notice.total));
  if (data.schedule && okArea('schedule')) {
    issues.push(...ctList('schedule', '일정', data.schedule.events, ['id', 'title', 'start']));
    const bad = ctArr(data.schedule.events).filter(e => e && e.start && !/^\d{8}/.test(String(e.start))).length;
    if (ctArr(data.schedule.events).length >= CT_MIN_ROWS && bad / data.schedule.events.length >= CT_MISSING_RATE) issues.push({area: 'schedule', where: '일정', kind: 'bad-format', field: 'start', detail: '일정 시작일의 형식이 예전과 다릅니다'});
  }
  if (data.attendance && okArea('attendance')) {
    const a = data.attendance;
    if (!a.today || !/^\d{8}$/.test(String(a.today.date || ''))) issues.push({area: 'attendance', where: '오늘 출퇴근', kind: 'bad-format', field: 'date', detail: '오늘 날짜를 읽지 못했습니다'});
    if (Array.isArray(a.days)) issues.push(...ctList('attendance', '일별 근태', a.days, ['date']));
    if (a.month && !a.month.error && a.month.recognizedMin !== undefined && a.month.recognizedMin !== null && !Number.isFinite(Number(a.month.recognizedMin))) {
      issues.push({area: 'attendance', where: '월 근무시간', kind: 'bad-format', field: 'recognizedMin', detail: '월 근무시간 집계가 숫자가 아닙니다'});
    }
  }
  if (data.leave && okArea('leave')) {
    const l = data.leave;
    if (![l.granted, l.used, l.remaining].every(Number.isFinite)) issues.push({area: 'leave', where: '연차 합계', kind: 'bad-format', field: 'granted', detail: '연차 합계가 숫자가 아닙니다'});
    else if (l.granted === 0 && l.used === 0 && ctArr(l.history).filter(h => h && h.days !== 0).length >= CT_MIN_ROWS) /* 공가처럼 연차를 쓰지 않는 줄은 새해에 부여 전에도 있다 */ issues.push({area: 'leave', where: '연차 합계', kind: 'missing-field', field: 'granted', detail: '사용 내역은 있는데 부여·사용 일수가 모두 0입니다'});
    issues.push(...ctList('leave', '연차 사용 내역', l.history, ['start', 'kind']));
  }
  if (data.budget && okArea('budget') && !data.budget.skipped) {
    for (const p of ctArr(data.budget.projects)) {
      if (!p || p.error) continue;
      // 줄 수(rowCount)는 관심 과목으로 거르기 전 값이고, 배정 전 사업은 금액이 모두 0일 수 있어 둘 다 보지 않는다.
      issues.push(...ctList('budget', p.label || p.project || '예산', p.rows, ['code', 'name']));
    }
  }
  if (data.alerts && okArea('alerts')) issues.push(...ctList('alerts', '알림', data.alerts.alerts, ['title']));

  const areas = [...new Set(issues.map(i => i.area))];
  return {ok: issues.length === 0, issues, areas};
}

/**
 * 모양이 어긋난 자료 가운데 틀린 숫자나 엉뚱한 처리로 이어지는 것만 '읽지 못함'으로 바꾼다. 나머지 영역은 그대로 쓴다.
 * 화면·비서는 조회 실패를 이미 '확인 불가'로 다루므로 같은 길을 탄다. 원본은 바꾸지 않는다. 돌려주는 값: {raw, stopped: [영역 이름]}
 */
export function contractGuard(raw, result) {
  const issues = result && !result.ok ? ctArr(result.issues) : [];
  if (!issues.length || !raw || !raw.data) return {raw, stopped: []};
  const data = {...raw.data}, status = {...raw.status}, stopped = new Set(), message = '그룹웨어 자료 모양이 바뀌어 표시를 멈췄습니다';
  const has = (area, test) => issues.some(i => i.area === area && test(i));
  const stop = area => { delete data[area]; status[area] = {...status[area], ok: false, error: 'SHAPE_CHANGED', message}; stopped.add(area); };
  if (has('leave', i => i.where === '연차 합계')) stop('leave');
  else if (has('leave', () => true)) { data.leave = {...data.leave, history: null, usedCount: null, upcoming: []}; stopped.add('leave'); }
  if (has('attendance', i => i.where !== '일별 근태')) stop('attendance');
  else if (has('attendance', () => true)) { data.attendance = {...data.attendance, days: [], daysError: 'SHAPE_CHANGED'}; stopped.add('attendance'); }
  if (has('schedule', i => i.field === 'start')) { const rest = {...data.schedule, events: null}; stop('schedule'); data.schedule = rest; } // 공휴일·주소는 따로 읽은 것이라 남긴다(처리일 계산에 쓴다)
  if (has('mail', i => i.field === 'uid')) stop('mail');
  // 문서 번호가 빠진 결재함만 멈춘다(다른 문서를 열거나 처리하지 않게).
  if (has('approval', i => i.field === 'docId')) {
    const lists = {...data.approval.lists};
    for (const [k, l] of Object.entries(lists)) if (l && !l.error && ctList('approval', '', l.docs, ['docId']).length) { lists[k] = {...l, docs: [], total: null, error: 'SHAPE_CHANGED', message}; stopped.add('approval'); }
    data.approval = {...data.approval, lists};
  }
  if (has('budget', () => true)) {
    data.budget = {...data.budget, projects: ctArr(data.budget.projects).map(p => { if (!p || p.error || !ctList('budget', '', p.rows, ['code', 'name']).length) return p; stopped.add('budget'); return {...p, rows: [], total: null, error: 'SHAPE_CHANGED', message}; })};
  }
  return {raw: {...raw, data, status}, stopped: [...stopped]};
}

/** 온디맨드 조회 API(카드·세금계산서·자원·ToDo·통합검색) 응답 모양 검사. */
export function contractCheckOnDemand(kind, payload) {
  const issues = [];
  if (kind === 'cardUsage') {
    const rows = payload && Array.isArray(payload.rows) ? payload.rows : null;
    if (!rows) issues.push({area: 'budget', where: '카드 사용내역', kind: 'bad-format', field: 'rows', detail: '카드 사용내역 배열이 없습니다'});
    else issues.push(...ctList('budget', '카드 사용내역', rows, ['date', 'place', 'amount']));
  } else if (kind === 'etaxInvoices') {
    const rows = payload && Array.isArray(payload.rows) ? payload.rows : null;
    if (!rows) issues.push({area: 'budget', where: '세금계산서', kind: 'bad-format', field: 'rows', detail: '세금계산서 배열이 없습니다'});
    else issues.push(...ctList('budget', '세금계산서', rows, ['date', 'supplier', 'sum']));
  } else if (kind === 'resourceList') {
    if (!Array.isArray(payload)) issues.push({area: 'schedule', where: '자원 목록', kind: 'bad-format', field: 'list', detail: '자원 목록 배열이 아닙니다'});
    else if (!payload.length) issues.push({area: 'schedule', where: '자원 목록', kind: 'empty-list', detail: '자원(회의실·차량)을 하나도 읽지 못했습니다'}); // 수집기는 응답 모양이 달라도 빈 목록을 돌려주므로 비어 있으면 확인이 필요하다
    else issues.push(...ctList('schedule', '자원 목록', payload, ['resSeq', 'name']));
  } else if (kind === 'resourceBookings') {
    if (!Array.isArray(payload)) issues.push({area: 'schedule', where: '자원 예약 현황', kind: 'bad-format', field: 'list', detail: '자원 예약 목록 배열이 아닙니다'});
    else issues.push(...ctList('schedule', '자원 예약 현황', payload, ['start', 'end'])); // 예약 줄에는 자원 번호가 빠질 수 있어 보지 않는다
  } else if (kind === 'budgetLedger') {
    const rows = payload && Array.isArray(payload.rows) ? payload.rows : null;
    if (!rows) issues.push({area: 'budget', where: '예산 원장 내역', kind: 'bad-format', field: 'rows', detail: '원장 내역 배열이 없습니다'});
    else if (!rows.length && Number(payload.sum) !== 0 && Number.isFinite(Number(payload.sum))) issues.push({area: 'budget', where: '예산 원장 내역', kind: 'empty-list', detail: `서버 합계는 ${payload.sum}인데 내역을 한 줄도 읽지 못했습니다`});
    else issues.push(...ctList('budget', '예산 원장 내역', rows, ['date', 'code']));
  } else if (kind === 'todoList') {
    const todos = payload && Array.isArray(payload.todos) ? payload.todos : null;
    if (!todos) issues.push({area: 'todo', where: '개인 ToDo', kind: 'bad-format', field: 'todos', detail: 'ToDo 목록 배열이 없습니다'});
    else issues.push(...ctList('todo', '개인 ToDo', todos, ['todoSeq', 'todoName'])); // 목록(prj001A12)의 제목 칸은 todoName이다(todoTitle은 없어 늘 경고가 떴다)
  } else if (kind === 'paneOpen') {
    // 처리 창에 연 그룹웨어 원래 화면: payload {text: 화면 글자, tries: 다시 읽은 횟수, max: 최대 횟수, drawn: 그림으로 그려졌거나 읽을 수 없는 화면}. 권한 없음은 문서 상태라 변경 신호가 아니다.
    const text = String((payload && payload.text) || '').replace(/\s+/g, ' ').trim();
    if (/(열람할 권한이 없|접근 권한이 없|권한이 없습니다)/.test(text)) return {ok: true, issues: [], areas: [], pane: 'denied'};
    if (/(페이지를 찾을 수 없|404|Not Found|Internal Server Error|서버 오류|시스템 오류|오류가 발생)/i.test(text.slice(0, 600))) issues.push({area: 'approval', where: '원본 화면', kind: 'error-page', detail: '그룹웨어가 오류 화면을 보여 줍니다'});
    else if (text.length < 80 && payload && !payload.drawn && payload.tries >= (payload.max || 8)) issues.push({area: 'approval', where: '원본 화면', kind: 'empty-pane', detail: '원본 화면이 열렸지만 내용을 읽지 못했습니다(빈 화면)'});
  } else if (kind === 'search') {
    if (!payload || !payload.groups || typeof payload.groups !== 'object') issues.push({area: 'search', where: '통합검색', kind: 'bad-format', field: 'groups', detail: '검색 결과 그룹이 없습니다'});
  }
  const areas = [...new Set(issues.map(i => i.area))];
  return {ok: issues.length === 0, issues, areas};
}

/** 진단 화면에 보일 이름. 온디맨드 조회는 화면을 열 때만 읽으므로 '아직 읽지 않음'도 상태다. */
export const CONTRACT_OD_LABEL = {cardUsage: '카드 사용내역', etaxInvoices: '세금계산서', resourceList: '자원 목록', resourceBookings: '자원 예약 현황', paneOpen: '원본 화면 열기', todoList: '개인 ToDo', budgetLedger: '예산 원장 내역'};

/**
 * 화면별로 따로 읽은 자료의 모양 검사 결과 목록(진단용). records: {종류: {ok, at, issues:[{where, detail}]}}
 * 돌려주는 값: [{kind, label, state: 'unread'|'ok'|'check', text}] — CONTRACT_OD_LABEL 순서.
 */
export function contractOdRows(records) {
  const rec = records && typeof records === 'object' ? records : {};
  return Object.keys(CONTRACT_OD_LABEL).map(kind => {
    const r = rec[kind], label = CONTRACT_OD_LABEL[kind];
    if (!r) return {kind, label, state: 'unread', text: '아직 이 화면을 열지 않았습니다'};
    if (r.ok) return {kind, label, state: 'ok', text: '읽은 자료의 모양이 예전 그대로입니다'};
    return {kind, label, state: 'check', text: ctArr(r.issues).slice(0, 2).map(i => `${i.where}: ${i.detail}`).join(' / ') || '확인이 필요합니다'};
  });
}

/** 사용자에게 보일 한 줄. 문제가 없으면 빈 문자열. */
export function contractMessage(result, stopped = []) {
  if (!result || result.ok || !result.areas || !result.areas.length) return '';
  const extra = {todo: '할 일', search: '통합검색'}; // (budget·schedule 등은 CONTRACT_AREA_LABEL)
  const names = result.areas.map(a => CONTRACT_AREA_LABEL[a] || extra[a] || a).join(', ');
  const off = ctArr(stopped).map(a => CONTRACT_AREA_LABEL[a] || a).join(', ');
  return `그룹웨어 화면이 바뀐 것으로 보입니다. ${names} 자료가 정확하지 않을 수 있으니 그룹웨어 원래 화면에서 확인해 주세요.${off ? ` 틀린 숫자를 보이지 않도록 ${off}에서 읽지 못한 부분은 멈췄습니다. 다른 기능은 그대로 쓰실 수 있습니다.` : ''}`;
}
