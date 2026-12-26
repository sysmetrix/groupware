// GW 비서 · 채팅 도구(실행): 신청서·기안·메일 답장·예약을 "확인 카드"로 준비한다.
// 절대 규칙: 도구는 스스로 제출·발송·저장하지 않는다. 카드의 버튼을 사용자가 직접 눌러야 기존의 미리 채워진 흐름이 열리고,
// 근태는 확인 후 신청완료와 결재 팝업 열기까지 진행하며 최종 결재와 메일 보내기는 사람이 누른다. 자원(차량·회의실 등) 예약만 확정 버튼이 곧 저장이므로 위험 표시(high)를 붙인다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const chatDow = iso => new Date(iso + 'T00:00:00Z').getUTCDay();
  const chatNeedDate = ex => ({ok: false, text: `어느 날짜인지 알려 주세요. 예) ${ex}`});
  // URL만으로 자동 기입의 성공을 판단하지 않는다. 확인된 결과가 없으면 성공으로 보고하지 않는다.
  const chatAttResult = (name, outcome) => {
    if (outcome && outcome.status === 'success') return {ok: true, text: `${name}의 신청완료와 결재 팝업, 기록물철 반영을 확인했습니다. 최종 결재는 팝업에서 직접 하세요.`};
    if (outcome && outcome.status === 'partial') return {ok: true, text: `${name} 처리 결과를 확인하세요. ${outcome.submitAttempted ? '신청완료를 시도했으므로 중복 신청 전에 그룹웨어 상태를 확인하세요.' : '신청완료는 누르지 않았습니다.'} 최종 결재는 직접 하세요.`};
    if (outcome && outcome.status === 'failed') return {ok: false, text: `${name}의 자동 기입을 완료하지 못했습니다. 처리 창을 확인해 주세요. 제출하지 않았습니다.`};
    return {ok: false, text: `${name} 준비가 취소되었거나 결과를 확인하지 못했습니다. 자동 기입 성공으로 확인되지 않았으며 제출하지 않았습니다.`};
  };
  function chatDateWarn(iso, end) {
    const w = [];
    if (iso < today()) w.push('이미 지난 날짜입니다.');
    if (chatDow(iso) === 0 || chatDow(iso) === 6) w.push('주말입니다.');
    if (end && end < iso) w.push('종료일이 시작일보다 빠릅니다.');
    return w;
  }
  const chatSpan = (iso, end) => (end && end !== iso ? `${iso} ~ ${end}` : iso);

  chatRegisterTool({
    name: 'prepare_leave_request', label: '휴가 신청 준비', kind: 'act',
    description: '휴가·반차 신청을 준비한다. 확인 카드만 만들며 제출하지 않는다. date 필수(YYYY-MM-DD), end_date 선택, kind: 연차|오전반차|오후반차|대체휴가|보상휴가. 보상휴가만 start/end(HH:MM, 09:00~18:00 안)로 시간을 정할 수 있다.',
    params: {type: 'object', properties: {date: {type: 'string'}, end_date: {type: 'string'}, kind: {type: 'string', enum: ['연차', '오전반차', '오후반차', '대체휴가', '보상휴가']}, start: {type: 'string'}, end: {type: 'string'}, reason: {type: 'string'}}, required: ['date']},
    run: async a => {
      if (!a.date) return chatNeedDate('11/12 연차 신청해줘');
      const iso = chatDateArg(a.date), end = a.end_date ? chatDateArg(a.end_date) : '';
      if (!iso || (a.end_date && !end)) return {ok: false, text: '날짜를 알아보지 못했습니다. 예) 11/12, 내일, 다음 주 월요일'};
      const kind = ['연차', '오전반차', '오후반차', '대체휴가', '보상휴가'].includes(a.kind) ? a.kind : '연차';
      const warn = chatDateWarn(iso, end);
      if (end && end < iso) return {ok: false, text: '종료일이 시작일보다 빠릅니다. 날짜를 다시 알려 주세요.'};
      const reason = String(a.reason || '').slice(0, 100);
      const hm = /^([01]\d|2[0-3]):[0-5]\d$/, ts = hm.test(a.start || '') ? a.start : '', te = hm.test(a.end || '') ? a.end : '';
      if (kind === '보상휴가' && (ts || te)) {
        if (!ts || !te) return {ok: false, text: '보상휴가 시간은 시작과 종료를 함께 알려 주세요. 예) 오후 4시 45분부터 6시까지'};
        if (ts >= te) return {ok: false, text: '시작 시각이 종료 시각보다 늦습니다. 시간을 다시 알려 주세요.'};
        if (ts < '09:00' || te > '18:00' || ts >= '12:00' && te <= '13:00') return {ok: false, text: '보상휴가는 근무시간(09:00~18:00) 안에서 정하고, 점심시간(12~13시)만은 고를 수 없습니다.'};
      } else if (ts || te) warn.push('시간 지정은 보상휴가에서만 할 수 있어 무시했습니다.');
      const leaveTime = kind === '보상휴가' && ts && te ? `${ts}~${te}` : '';
      return {ok: true, text: `${chatSpan(iso, end)} ${kind}${leaveTime ? ' ' + leaveTime : ''} 신청을 준비했습니다. 다음 화면에서 잔여를 확인하세요. 거기서 신청서 채우기를 누르면 신청완료 후 결재 팝업을 엽니다. 아직 제출하지 않았으며 최종 결재는 직접 하세요.`, cards: [{type: 'confirm', title: '휴가 신청서 준비', risk: 'low', rows: [['종류', kind], ['기간', chatSpan(iso, end)], ...(kind === '보상휴가' ? [['시간', leaveTime || '신청 창에서 정하기']] : []), ['사유', reason || '신청서에서 입력']], warn: warn.join(' '), confirmLabel: '잔여 확인하고 준비하기', cancelLabel: '취소',
        onConfirm: async () => { const outcome = await quickAttendanceApplication('leave', {date: iso, to: end, kind, reason, time: leaveTime}); return chatAttResult('휴가 신청서', outcome); }}]};
    },
  });

  chatRegisterTool({
    name: 'prepare_trip_request', label: '출장 신청 준비', kind: 'act',
    description: '출장 신청을 준비한다. 확인 카드만 만들며 제출하지 않는다. date 필수(YYYY-MM-DD). 출장지(place)와 목적(reason)을 사용자에게 물어서 채우는 것이 좋다.',
    params: {type: 'object', properties: {date: {type: 'string'}, end_date: {type: 'string'}, scope: {type: 'string', enum: ['관내', '관외']}, place: {type: 'string'}, reason: {type: 'string'}, start: {type: 'string'}, end: {type: 'string'}}, required: ['date']},
    run: async a => {
      if (!a.date) return chatNeedDate('11/20 관내출장 신청해줘');
      const iso = chatDateArg(a.date), end = a.end_date ? chatDateArg(a.end_date) : '';
      if (!iso || (a.end_date && !end)) return {ok: false, text: '날짜를 알아보지 못했습니다. 예) 11/20, 내일'};
      if (end && end < iso) return {ok: false, text: '종료일이 시작일보다 빠릅니다. 날짜를 다시 알려 주세요.'};
      const scope = a.scope === '관외' ? '관외' : '관내', place = String(a.place || '').slice(0, 60), reason = String(a.reason || '').slice(0, 100);
      const hm = /^([01]\d|2[0-3]):[0-5]\d$/, ts = hm.test(a.start || '') ? a.start : '', te = hm.test(a.end || '') ? a.end : '';
      if (ts && te && ts >= te) return {ok: false, text: '시작 시각이 종료 시각보다 늦습니다. 시간을 다시 알려 주세요.'};
      const tripTime = ts && te && !end ? `${ts}~${te}` : '';
      return {ok: true, text: `${chatSpan(iso, end)} ${scope}출장 신청을 준비했습니다.${place && reason ? '' : ' 출장지와 목적은 신청서에서 입력하세요.'} 아직 제출하지 않았습니다. 확인 카드의 [신청서 열고 채우기]를 눌러 진행하세요.`, cards: [{type: 'confirm', title: '출장 신청서 준비', risk: 'low', rows: [['구분', scope + '출장'], ['기간', chatSpan(iso, end)], ['시간', tripTime || '09:00~18:00 (신청서에서 바꿀 수 있음)'], ['출장지', place || '신청서에서 입력'], ['목적', reason || '신청서에서 입력']], warn: chatDateWarn(iso, end).join(' '), confirmLabel: '신청서 열고 채우기', cancelLabel: '취소',
        onConfirm: async () => { const outcome = await quickAttendanceApplication('trip', {kind: scope, date: iso, to: end, visit: place, purpose: reason, content: reason, skipModal: !!(place && reason), time: tripTime}); return chatAttResult('출장 신청서', outcome); }}]};
    },
  });

  chatRegisterTool({
    name: 'prepare_overtime_request', label: '시간외 신청 준비', kind: 'act',
    description: '시간외·휴일근무 신청을 준비한다. 확인 카드만 만들며 제출하지 않는다. date 필수, start/end는 HH:MM.',
    params: {type: 'object', properties: {date: {type: 'string'}, start: {type: 'string'}, end: {type: 'string'}, reason: {type: 'string'}}, required: ['date']},
    run: async a => {
      if (!a.date) return chatNeedDate('내일 시간외 근무 신청, 18시부터 21시까지');
      const iso = chatDateArg(a.date);
      if (!iso) return {ok: false, text: '날짜를 알아보지 못했습니다. 예) 내일, 11/20'};
      const hm = /^([01]\d|2[0-3]):[0-5]\d$/, s = hm.test(a.start || '') ? a.start : '', e = hm.test(a.end || '') ? a.end : '';
      if (s && e && s >= e) return {ok: false, text: '시작 시각이 종료 시각보다 늦습니다. 시간을 다시 알려 주세요.'};
      const kind = (typeof attIsDayOff === 'function' ? attIsDayOff(iso) : chatDow(iso) === 0 || chatDow(iso) === 6) ? '휴일근무' : '연장근무', reason = String(a.reason || '').slice(0, 100);
      return {ok: true, text: `${iso} ${kind} 신청을 준비했습니다. 아직 제출하지 않았습니다. 확인 카드의 [신청서 열고 채우기]를 눌러 진행하세요.`, cards: [{type: 'confirm', title: '시간외·휴일근무 신청서 준비', risk: 'low', rows: [['근무 구분', kind], ['근무일', iso], ['시간', s && e ? `${s}~${e}` : '신청서에서 입력'], ['사유', reason || '신청서에서 입력']], warn: chatDateWarn(iso, '').filter(w => !/주말/.test(w)).join(' '), confirmLabel: '신청서 열고 채우기', cancelLabel: '취소',
        onConfirm: async () => { const outcome = await quickAttendanceApplication('overtime', {kind, date: iso, reason, time: s && e ? `${s}~${e}` : '', skipModal: !!(s && e)}); return chatAttResult('시간외 신청서', outcome); }}]};
    },
  });

  chatRegisterTool({
    name: 'draft_mail_reply', label: '메일 답장 초안', kind: 'act',
    description: '받은 메일에 대한 답장 작성창을 연다(보내지 않는다). query는 메일 제목의 일부, mail_key는 list_tasks가 돌려준 key.',
    params: {type: 'object', properties: {query: {type: 'string'}, mail_key: {type: 'string'}, points: {type: 'string'}}},
    run: async a => {
      if (!S.a) return chatNotReady();
      const mails = mailActions();
      let x = a.mail_key ? mails.find(m => m.key === a.mail_key) : null;
      if (!x && a.uid && typeof cuPickMail === 'function') x = cuPickMail({uid: a.uid, box: a.box}).x || null;
      if (!x) {
        const toks = cmdKeywords(String(a.query || '')).filter(t => !/^(답장|회신|메일|작성|써|초안|보내|확인|표준)$/.test(t));
        const scored = toks.length ? mails.map(m => ({m, n: toks.filter(k => String(m.title || '').replace(/\s+/g, '').includes(k)).length})).filter(o => o.n > 0).sort((p, q) => q.n - p.n) : [];
        if (scored.length && (scored.length === 1 || scored[0].n > scored[1].n)) x = scored[0].m;
        else {
          const pool = (scored.length ? scored.map(o => o.m) : mails).slice(0, 6);
          if (!pool.length) return {ok: false, text: '답장할 메일 항목이 없습니다.'};
          return {ok: true, text: '어느 메일에 답장할까요? 제목의 일부를 넣어 다시 말씀해 주세요. 예) “정산 자료 메일 답장 써줘”', cards: [{type: 'list', title: '최근 메일', items: pool.map(m => ({title: m.title || '(제목 없음)', sub: m.headline || ''}))}]};
        }
      }
      const points = String(a.points || '').slice(0, 300), tpl = /제출|자료|첨부/.test(points + (a.query || '')) ? 'submit' : 'confirm';
      if (typeof cuSetFocus === 'function') cuSetFocus(x);
      // AI 연결 시: 본문을 읽어 맞춤 초안을 쓰는 카드를 먼저 낸다(v0.86.0). 표준 문구 카드는 그대로 남긴다.
      const unread = typeof marksRead === 'function' && marksRead({type: 'mail', ref: x.ref});
      const replyAllow = typeof aiConsentIds === 'function' ? aiConsentIds() : null;
      const aiCard = typeof cuAiOk === 'function' && cuAiOk() ? [{type: 'confirm', title: 'AI 맞춤 초안으로 답장 창 열기', risk: 'low', rows: [['대상 메일', x.title || '(제목 없음)'], ['동작', '메일 본문을 읽어 AI가 답장 본문을 쓰고, 답장 창 맨 위에 넣습니다'], ...(points ? [['답장 요점', points]] : []), ['외부 전송', `이 메일의 가린 본문을 ${typeof aiRecipient === 'function' ? aiRecipient(false, replyAllow) : 'Google Gemini'}로 보냅니다`], ...(unread ? [['바뀌는 것', '안 읽은 메일이라 읽음으로 표시됩니다']] : []), ['보내기', '직접 눌러야 합니다']], confirmLabel: 'AI 초안으로 열기', cancelLabel: '취소', onConfirm: async () => cuReplyDraft(x, a.query, points, replyAllow)}] : [];
      return {ok: true, text: `“${String(x.title).slice(0, 40)}” 메일의 답장 작성창을 열 준비를 했습니다.${aiCard.length ? ' AI 맞춤 초안이나 표준 문구 중에서 고르세요.' : ''} 보내기는 하지 않습니다.`, cards: [...aiCard, {type: 'confirm', title: aiCard.length ? '표준 문구로 답장 창 열기' : '메일 답장 작성창 열기', risk: 'low', rows: [['대상 메일', x.title || '(제목 없음)'], ['동작', points ? '답장 창을 열고 말씀하신 요점을 문장으로 넣습니다' : `답장 창을 열고 ${tpl === 'submit' ? '자료 제출' : '확인'} 표준 문구를 넣습니다`], ...(points ? [['넣을 문장', R.cuPointSentence ? R.cuPointSentence(points) : points]] : []), ['보내기', '직접 눌러야 합니다']], confirmLabel: '답장 창 열기', cancelLabel: '취소',
        onConfirm: async () => {
          const r = await cmdMailReplyTo(String(a.query || '채팅 요청'), points ? 'custom' : tpl, x, points ? ['보내주신 메일 잘 받았습니다.', R.cuPointSentence ? R.cuPointSentence(points) : points] : null);
          if (r !== 'filled' && r !== 'opened') return {ok: false, text: '답장 창을 열지 않았습니다(작성 중인 화면을 그대로 두었거나 취소했습니다).'};
          if (points) copyText(points);
          return {ok: true, text: `${r === 'filled' ? (points ? '답장 창을 열고 말씀하신 요점을 문장으로 넣었습니다.' : '답장 창을 열고 표준 문구를 넣었습니다.') : `답장 창은 열었지만 문구는 넣지 못했습니다.${points ? ' 요점을 복사해 두었으니 붙여넣기(Ctrl+V) 하세요.' : ' 답장 화면 위의 회신문 버튼을 눌러 주세요.'}`} 내용을 확인하고 [보내기]는 직접 눌러 주세요.`};
        }}]};
    },
  });

  chatRegisterTool({
    name: 'prepare_draft', label: '기안 시작 준비', kind: 'act',
    description: '기안 작성을 시작할 준비를 한다(제출하지 않는다). kind: result(결과보고) | plan(운영계획) | payment(지급 문서) | goods(물품매입).',
    params: {type: 'object', properties: {kind: {type: 'string', enum: ['result', 'plan', 'payment', 'goods']}, hint: {type: 'string'}}, required: ['kind']},
    run: async a => {
      const map = {result: ['결과보고 기안', 'result', '내 계획서 중 결과보고가 없는 것을 골라 시작합니다'], plan: ['운영·참가계획 기안', 'plan', '과거 계획서 서식으로 시작합니다'], payment: ['지급·지출 문서', 'pay', '지급 문서 허브가 열립니다'], goods: ['물품매입 기안', 'goods', '계획서를 고른 뒤 시작합니다']};
      const m = map[a.kind];
      if (!m) return {ok: false, text: '기안 종류를 알 수 없습니다. 결과보고, 운영계획, 지급, 물품매입 중에서 말씀해 주세요.'};
      return {ok: true, text: `${m[0]} 시작을 준비했습니다. 제출은 하지 않습니다.`, cards: [{type: 'confirm', title: `${m[0]} 시작`, risk: 'low', rows: [['진행', m[2]], ['제출', '초안 화면에서 직접 상신합니다']], confirmLabel: '시작하기', cancelLabel: '취소', onConfirm: async () => {
        const feat = {result: 'draftResult', plan: 'draftPlan', pay: 'draftPay', goods: 'draftGoods'}[m[1]];
        if (feat && !allowed(feat)) return {ok: false, text: `${m[0]} 기능이 관리자 설정으로 꺼져 있어 열지 않았습니다.`};
        await autoStartDraft(m[1]);
        return {ok: true, text: `${m[0]} 시작 화면을 띄웠습니다. 대상을 고르면 초안 화면이 열립니다.`};
      }}]};
    },
  });

  // v1.28 자원 종류는 읽기 도구와 같은 R.resPick(briefing.mjs)으로 고른다. 그 종류가 목록에 없으면 다른 자원으로 대신하지 않는다.
  // 이름 단서(resource 인자, 좁은 종류 말, 사용자 문장의 자원 이름)가 있으면 그 자원만 후보로 삼는다. 카드·결과·기록에는 자원 이름 전체를 쓴다.
  const chatJo = (w, p) => (typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(w), p).slice(-1) : `${p[0]}(${p[1]})`);
  // 저장 요청 전에 수집기가 거절했거나 서버가 저장하지 않았다고 답한 오류. 그 밖의 오류는 저장됐는지 모른다고 답한다.
  const CHAT_RES_NOT_SAVED = new Set(['NO_GESTURE', 'BUSY', 'BAD_INPUT', 'LIMIT', 'CONFLICT', 'IDENTITY', 'NOT_ALLOWED', 'SAVE_FAILED', 'SESSION_EXPIRED', 'ORIGIN_REJECTED']);

  chatRegisterTool({
    name: 'reserve_vehicle', label: '자원 예약 준비', kind: 'act',
    description: '공용 차량 예약 준비(확인 카드만). 회의실·LED 등 차량이 아닌 자원은 준비하지 않고 자원 예약 화면으로 안내한다. resource: 차량 이름(목록과 꼭 맞고 하나일 때만, 아니면 묻는다). 차 있으면 대신하지 않는다. date, start, end(HH:MM), title.',
    params: {type: 'object', properties: {date: {type: 'string'}, start: {type: 'string'}, end: {type: 'string'}, title: {type: 'string'}, kind: {type: 'string'}, resource: {type: 'string'}}, required: ['date', 'start', 'end']},
    run: async (a, ctx) => {
      const off = '자원 예약 기능이 관리자 설정으로 꺼져 있습니다.';
      if (!allowed('resource')) return {ok: false, text: off};
      const nav = {type: 'nav', label: '자원 예약 화면 열기', view: 'resource'};
      // v1.28 축소(운영자 결정): 대화에서는 차량만 예약을 준비한다. 회의실·LED·다목적홀 등은 카드 없이 화면으로 안내한다(AI·이어 말로 와도 같다).
      // 묻는 말·안내에는 날짜·시간 낱말을 넣지 않는다(31이 이어 말 슬롯을 지우게).
      const notCar = {ok: false, text: '회의실 등 차량이 아닌 자원은 여기서 예약을 준비하지 않습니다. 자원 예약 화면에서 예약해 주세요.', cards: [nav]};
      const kw = String(a.kind || '').trim(), fl = x => String(x || '').replace(/\s+/g, '').toLowerCase();
      if (kw && R.resKindOfText(kw) !== 'car') return notCar;
      let list = null;
      const getList = async () => list || (list = ((typeof resState === 'function' && resState().list) || await GW.resourceList()).filter(r => r.useYn !== 'N'));
      const carNames = async () => { try { const pk = R.resPick(await getList(), 'car'); return pk.of.length ? ` 있는 차량: ${pk.of.slice(0, 8).map(r => r.name).join(', ')}` : ''; } catch (e) { return ''; } };
      // 목록의 자원 이름을 그대로(괄호 포함, 공백 무시) 말하면 그 자원이다. 그 이름은 '차'로 바꿔 아래 규칙(빼기 말·차 이름 뒤의 말)을 나머지 말에만 쓴다.
      const ut0 = String((ctx && ctx.userText) || '');
      let ut = ut0, named = '';
      if (ut0) {
        try {
          const ft = fl(ut0), hits = (await getList()).filter(r => fl(r.name).length >= 2 && ft.includes(fl(r.name))), top = hits.filter(r => !hits.some(o => o !== r && fl(o.name).includes(fl(r.name))));
          if (top.length === 1) { named = top[0].name; ut = ut0.replace(new RegExp([...fl(named)].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'i'), ' 차 '); }
        } catch (e) { named = ''; ut = ut0; }
      }
      // 사용자 문장(chat.mjs chatResourceAsk)에서 종류·이름 단서와 빼거나 부정하는 말을 읽는다(AI가 인자를 덜 넘겨도 아무 자원이나 고르지 않게).
      const rx = typeof R.chatResourceAsk === 'function' ? R.chatResourceAsk(ut) : null, rk = rx && rx.found ? rx : null;
      // v1.28 보수 규칙: 말고·빼·뺀·제외·외·아님·안 돼·없이·대신·다른 같은 말이 자원 말과 함께 있으면 자원을 추리지 않고 묻는다(카드 없음).
      if (rx && rx.neg) return {ok: false, text: `빼거나 다른 것으로 하라는 말이 있어 자원을 고르지 않았습니다. 예약할 자원 이름을 하나만 넣어 다시 말씀해 주세요.${await carNames()}`, cards: [nav]};
      if (!named && rk && rk.kind && rk.kind !== 'car') return notCar;
      // 차 이름 바로 뒤에 날짜·시각·예약 말이 아닌 말이 붙으면(니로EV·승합차 고장이라) 이름을 추리지 않고 묻는다
      if (rx && rx.odd) return {ok: false, text: `말씀하신 차량을 하나로 정하지 못해 고르지 않았습니다. 예약할 차량 이름을 하나만 넣어 다시 말씀해 주세요.${await carNames()}`, cards: [nav]};
      if (!a.date || !a.start || !a.end) return {ok: false, text: '날짜와 시간을 알려 주세요. 예) 내일 14시부터 16시까지 차량 예약해줘'};
      const iso = chatDateArg(a.date);
      if (!iso) return {ok: false, text: '날짜를 알아보지 못했습니다. 예) 내일, 11/20'};
      // 이름 단서: 목록 이름 그대로 > 인자 > 문장의 차 이름. 종류도 단서도 없으면 차량.
      const ar = String(a.resource || '').trim();
      const hint = named && (!ar || fl(named).includes(fl(ar))) ? named : ar || (rk && rk.resource && (!rk.kind || !kw || R.resKindOfText(kw) === rk.kind) ? rk.resource : '');
      const kindIn = kw || (hint ? '' : 'car'), d8 = iso.replace(/-/g, '');
      let v = R.validateBooking({title: '업무', date: d8, start: a.start, end: a.end});
      if (!v.ok) return {ok: false, text: '예약할 수 없는 조건입니다: ' + v.errors.join(' ')};
      try {
        await getList();
        const p = R.resPick(list, kindIn, hint, rx ? rx.keep : ut, rx ? rx.drop : []), label = p.label, names = xs => xs.map(r => r.name).join(', ');
        if (p.kind !== 'car') return notCar;
        const title = String(a.title || '').trim().slice(0, 40) || '업무 이동';
        if (!p.of.length && p.excluded && p.excluded.length) return {ok: false, text: `빼라고 하신 ${names(p.excluded)} 말고는 예약할 ${label}${chatJo(label, '이가')} 없어 다른 자원으로 대신 예약하지 않습니다.`, cards: [nav]};
        if (!p.of.length) return {ok: false, text: `그룹웨어 자원에 ${label}${chatJo(label, '이가')} 없어 다른 자원으로 대신 예약하지 않습니다.${list.length ? ` 있는 자원: ${names(list.slice(0, 6))}` : ''}`, cards: [nav]};
        if (p.ambiguous) return {ok: false, text: `말씀하신 ${label}이 여럿이라 하나로 정하지 못했습니다. 예약할 자원 이름을 하나만 알려 주세요. 있는 ${label}: ${names(p.of)}`, cards: [nav]};
        // v1.28 보수 규칙: 이름 단서가 자원 이름에 꼭 맞지 않거나(일부만 겹침·번호·수량) 맞는 자원이 둘 이상이면 추리지 않고 그 종류의 목록을 보여 주며 묻는다.
        if (p.unsure || !p.pool.length) return {ok: false, text: `${p.clue ? `“${p.clue}”에 꼭 맞는` : '말씀하신 이름에 꼭 맞는'} ${label}${chatJo(label, '을를')} 하나로 정하지 못해 고르지 않았습니다. 예약할 ${label} 이름을 하나만 넣어 다시 말씀해 주세요. 있는 ${label}: ${names((p.of.length ? p.of : list).slice(0, 8))}`, cards: [nav]};
        // 같은 후보가 여럿이면 그 시간에 비어 있는 자원을 먼저 고른다. 콕 집은 자원(pool)이 모두 차 있으면 다른 자원으로 대신하지 않는다.
        const tried = [], narrowed = p.pool.length < p.of.length;
        let pick = null;
        for (const r of p.pool) {
          const det = await GW.resourceDetail(r.resSeq);
          const vv = R.validateBooking({title, date: d8, start: a.start, end: a.end, limitMin: det.limitMin});
          const c = vv.ok ? await GW.resourceCheck({resSeq: r.resSeq, start: vv.start12, end: vv.end12}) : {};
          if (!vv.ok || c.conflict || c.limit) { tried.push({r, why: !vv.ok ? vv.errors.join(' ') : c.limit ? '예약 한도를 넘습니다.' : '그 시간에는 이미 예약이 있습니다.'}); continue; }
          pick = {r, det}; v = vv; break;
        }
        if (!pick) {
          const first = tried[0].r, rest = narrowed ? p.of.filter(x => !p.pool.includes(x)) : [];
          const day = (await GW.resourceBookings({from: d8, to: d8, resSeqs: [first.resSeq]})).filter(b => R.bookingSpanOnDay(b, d8)), free = R.freeSlots(day, d8);
          const why = tried.length > 1 ? `${label} ${tried.length}곳 모두 안 됩니다(${tried.map(t => `${t.r.name}: ${t.why}`).join(' ')}). ${first.name}의` : `${narrowed ? first.name + ': ' : ''}${tried[0].why}`;
          return {ok: true, text: `${why} 비어 있는 시간: ${free.length ? free.map(f => `${f.start}~${f.end}`).join(', ') : '없음'}${rest.length ? `. 다른 자원으로 대신 예약하지 않았습니다. 다른 ${label}: ${names(rest)}` : ''}`, cards: [{type: 'timeline', title: `${first.name} 비어 있는 시간 (${chatMd(iso)})`, items: free.map(f => ({from: f.start, to: f.end, label: '예약 가능'}))}]};
        }
        // 승인 여부는 저장할 때 수집기가 쓰는 자원 상세 값을 먼저 본다.
        const r = pick.r, nm = r.name, ay = /^[YN]$/.test(pick.det.apprYn || '') ? pick.det.apprYn : r.apprYn, ask = ay === 'Y' ? ' 신청' : '';
        const busy = tried.map(t => t.r), others = p.pool.filter(x => x !== r).map(x => x.name + (busy.includes(x) ? '(예약 있음)' : '')).join(', ');
        return {ok: true, text: `${nm}, ${chatMd(iso)} ${a.start}~${a.end}에 예약할 수 있습니다. 확정하면 실제로 예약${ask}이 올라갑니다.`, data: {kind: label, resource: nm, resSeq: r.resSeq, approval: ay || '?'}, cards: [{type: 'confirm', title: `${label} 예약 확정`, risk: 'high', rows: [['종류', label], ['자원', nm], ['일시', `${iso} ${a.start}~${a.end}`], ['예약명', title], ['승인', ay === 'Y' ? '관리자 승인 필요' : ay === 'N' ? '승인 없이 확정' : '확인하지 못함'], ...(others ? [['다른 후보', others]] : [])], warn: `[예약 확정]을 누르면 그룹웨어에 실제로 예약${ask}이 올라가고, 취소는 그룹웨어 자원 화면에서 해야 합니다.`, confirmLabel: '예약 확정', cancelLabel: '취소',
          onConfirm: async () => {
            if (typeof allowed === 'function' && !allowed('resource')) return {ok: false, text: off};
            // 자원 예약 화면(schedule/resource.js resBook)과 같은 값으로 올리고, 같은 기준으로 결과를 판정한다.
            const unsure = '저장 여부를 확인하지 못했습니다. 다시 예약하기 전에 그룹웨어 나의예약현황에서 확인하세요.';
            // 사용 기록: 올리기 시작할 때 시작을, 끝나면 결과를 한 번 적는다. 저장된 것을 다시 확인했을 때만 완료(done)다.
            const end = typeof usageTask === 'function' ? usageTask('reserve') : () => {};
            // 답은 기다리지 않게 하고, 뒤에서 예약 현황을 다시 읽어 같은 예약이 보이면 완료로 적는다(화면 예약과 같은 기준).
            const flat = x => String(x || '').replace(/[ \t\r\n]+/g, ' ').trim();
            const seen = async () => (await GW.resourceBookings({from: v.start12.slice(0, 8), to: v.end12.slice(0, 8), resSeqs: [r.resSeq]})).some(b => String(b.resSeq) === String(r.resSeq) && !['RJ', 'CR', 'CA', 'AC'].includes(String(b.status || '').trim()) && b.start === v.start12 && b.end === v.end12 && flat(b.title) === flat(title));
            let out, outcome = 'unsure';
            try {
              out = await GW.reserveResource({resSeq: r.resSeq, title, start: v.start12, end: v.end12, desc: ''});
              if (out && out.ok === true && out.identityVerified === true) outcome = 'done';
            } catch (e) {
              if (e && CHAT_RES_NOT_SAVED.has(e.code)) outcome = 'fail';
              if (typeof logError === 'function') logError('chat.reserve', e.message);
              return {ok: false, text: (e && CHAT_RES_NOT_SAVED.has(e.code) ? '예약하지 못했습니다: ' : unsure + ' ') + String((e && e.message) || e).slice(0, 100), cards: [nav]};
            } finally { if (outcome === 'unsure' && out && out.ok === true && !out.verifiedAfterTimeout) seen().then(y => end(y ? 'done' : 'unsure'), () => end('unsure')); else end(outcome); }
            if (!out || out.ok !== true || (out.verifiedAfterTimeout && out.identityVerified !== true)) return {ok: false, text: unsure, cards: [nav]};
            if (typeof logActionRecord === 'function') logActionRecord({command: `채팅 자원 예약: ${nm}`, type: '자원', target: title, summary: `${nm} ${iso} ${a.start}~${a.end} 예약을 올렸습니다${out.needsApproval ? '(승인 대기)' : ''}.`, steps: [], verified: true});
            resForgetBookings();
            return {ok: true, text: `${nm} ${iso} ${a.start}~${a.end} 예약${out.needsApproval ? '을 신청했습니다(관리자 승인 대기)' : '을 올렸습니다'}.${out.verifiedAfterTimeout ? ' 응답이 늦었지만 저장된 것을 확인했습니다.' : ''}`};
          }}]};
      } catch (e) { if (typeof logError === 'function') logError('chat.reserve', e.message); return {ok: false, text: '자원 예약 가능 여부를 확인하지 못했습니다: ' + String(e.message || e).slice(0, 80)}; }
    },
  });

  chatRegisterTool({
    name: 'add_todo', label: '할 일 추가', kind: 'act',
    description: '내 할 일(그룹웨어 개인 ToDo, 나만 보임)에 항목을 추가한다. 사용자가 직접 쓴 문장일 때만. due는 YYYY-MM-DD. kind(보고서·계획서·구매·지급·제작·요청·제출·회의)와 biz(사업·과업명)를 주면 제목이 ‘종류(사업명) 세부’로 만들어진다(title은 세부).',
    params: {type: 'object', properties: {title: {type: 'string'}, due: {type: 'string'}, kind: {type: 'string', enum: ['보고서', '계획서', '구매', '지급', '제작', '요청', '제출', '회의']}, biz: {type: 'string'}}, required: ['title']},
    run: async a => {
      let title = String(a.title || '').trim().slice(0, 80);
      if (title.length < 2) return {ok: false, text: '추가할 할 일의 내용을 알려 주세요.'};
      // 종류·사업을 따로 받았거나 맨 앞이 종류 낱말이면 '종류(사업명) 세부' 제목으로 만든다
      try {
        const biz = String(a.biz || '').trim();
        if (typeof R === 'object' && R && R.TD_KINDS && typeof R.tdTitleCompose === 'function') {
          if (R.TD_KINDS.includes(a.kind) && biz) title = R.tdTitleCompose({kind: a.kind, name: biz, detail: title});
          else if (R.TD_KINDS.includes(a.kind)) title = R.tdTitleCompose({kind: a.kind, name: title});
          else if (typeof R.tdQuickCompose === 'function') title = R.tdQuickCompose(title, R.tdBizList(typeof TD === 'object' && TD && TD.list || []).map(b => b.name));
        }
      } catch {}
      const due = a.due ? chatDateArg(a.due) : '';
      if (a.due && !due) return {ok: false, text: '기한 날짜를 알아보지 못했습니다.'};
      // v1.17: 그룹웨어 개인 ToDo에 저장하고 실제 결과로 답한다(저장하지 못했으면 그대로 알린다).
      const r = (await (typeof todoAddFrom === 'function' && typeof todoGwOk === 'function' && todoGwOk() ? todoAddFrom({title, due, source: '채팅'}) : addTodo(title, due, '채팅'))) || {ok: false, text: '할 일을 저장하지 못했습니다.'};
      if (!r.ok) return {ok: false, text: r.text || '할 일을 저장하지 못했습니다.'};
      const josa = typeof R === 'object' && R && typeof R.cuJosa === 'function' ? R.cuJosa(String(title), '을를').slice(-1) : '을(를)';
      return {ok: true, text: r.local ? `“${title}”${josa} 내 할 일에 추가했습니다${due ? ` (기한 ${chatMd(due)})` : ''}. 그룹웨어 ToDo에 연결하지 못해 이 PC에만 저장했습니다.` : r.dup ? `“${title}”은(는) 이미 내 할 일에 있습니다.` : `“${title}”${josa} 그룹웨어 ToDo에 추가했습니다${due ? ` (기한 ${chatMd(due)})` : ''}. 다른 PC와 모바일에서도 보입니다.`, cards: [{type: 'nav', label: '내 할 일에서 보기', view: r.local ? 'board' : 'mytodo'}]};
    },
  });

  // 실제 처리 버튼을 누르지 않고, 사용자가 확인할 목록 또는 비서의 상세 패널만 연다.
  chatRegisterTool({
    name: 'prepare_approval_queue', label: '결재·문서유통 목록 열기 준비', kind: 'act',
    description: '결재 대기, 내 접수 대기, 부서 접수 대기, 배부 대기, 발송 대기, 열람문서 또는 내 상신문서 목록을 열 준비를 한다. 확인 카드만 만들며 결재·접수·배부·발송은 하지 않는다.',
    params: {type: 'object', properties: {queue: {type: 'string', enum: ['pending', 'myReceipt', 'deptWaiting', 'distWaiting', 'sendWaiting', 'viewing', 'submitted']}}, required: ['queue']},
    run: async a => {
      const labels = {pending: '결재 대기', myReceipt: '내 접수 대기', deptWaiting: '부서 접수 대기', distWaiting: '배부 대기', sendWaiting: '발송 대기', viewing: '열람문서', submitted: '내 상신문서'};
      if (!Object.prototype.hasOwnProperty.call(labels, a.queue)) return {ok: false, text: '열 목록을 알려 주세요. 결재 대기, 내 접수 대기, 부서 접수 대기, 배부 대기, 발송 대기, 열람문서, 내 상신문서 중 선택할 수 있습니다.'};
      if (!S.a) return chatNotReady();
      const queue = a.queue, label = labels[queue];
      return {ok: true, text: `${label} 목록을 열 준비를 했습니다. 결재·접수·배부·발송은 하지 않습니다.`, cards: [{type: 'confirm', title: `${label} 목록 열기`, risk: 'low', rows: [['대상', label], ['동작', '비서의 목록 화면만 열기'], ['실제 처리', '하지 않음']], confirmLabel: '목록 열기', cancelLabel: '취소', onConfirm: async () => {
        if (!S.a) return chatNotReady();
        if (go('approval') === false) return {ok: false, text: '작성 중인 화면이 있어 이동하지 않았습니다.'};
        approvalSetTab(queue); renderMain();
        return {ok: true, text: `${label} 목록 화면을 열었습니다. 문서 처리나 발송은 하지 않았습니다.`};
      }}]};
    },
  });

  chatRegisterTool({
    name: 'prepare_task_screen', label: '업무 항목 상세 확인 준비', kind: 'act',
    description: '할 일의 정확한 itemId 또는 제목으로 대상을 찾아 비서 상세 패널을 열 준비를 한다. 여러 항목이 일치하면 선택지를 보여 주며 자동 선택하지 않는다. 그룹웨어 원문은 열지 않고 결재·접수·배부·발송하지 않는다.',
    params: {type: 'object', properties: {itemId: {type: 'string'}, query: {type: 'string'}, area: {type: 'string', enum: ['결재', '메일', '근태', '공지']}}},
    run: async a => {
      if (!S.a || !Array.isArray(S.a.actions)) return chatNotReady();
      const id = typeof a.itemId === 'string' ? a.itemId.trim() : '';
      const q = typeof a.query === 'string' ? a.query.trim().replace(/\s+/g, '').toLocaleLowerCase() : '';
      const areas = ['결재', '메일', '근태', '공지'];
      if (a.area && !areas.includes(a.area)) return {ok: false, text: '업무 구분을 알 수 없습니다.'};
      if (!id && !q) return {ok: false, text: '확인할 항목의 제목 또는 목록에서 받은 항목 ID를 알려 주세요.'};
      let candidates = visibleActions().filter(x => !a.area || x.area === a.area);
      if (id) candidates = candidates.filter(x => x.key === id);
      else candidates = candidates.filter(x => String(x.title || '').replace(/\s+/g, '').toLocaleLowerCase().includes(q));
      if (!candidates.length) return {ok: false, text: '일치하는 항목을 찾지 못했습니다. 제목이나 항목 ID를 확인해 주세요.'};
      if (candidates.length > 1) return {ok: false, text: `일치하는 항목이 ${candidates.length}건입니다. 목록에서 항목을 고르거나 더 구체적인 제목을 알려 주세요.`, cards: [{type: 'list', title: '일치하는 업무', items: candidates.slice(0, 10).map(chatTaskItem), more: Math.max(0, candidates.length - 10)}]};
      const x = candidates[0], key = x.key, originalTitle = x.title, area = x.area, title = x.title || '(제목 없음)';
      return {ok: true, text: `“${title}”의 상세 확인을 준비했습니다. 원문 열기나 실제 처리는 하지 않습니다.`, cards: [{type: 'confirm', title: '업무 상세 확인', risk: 'low', rows: [['항목', title], ['구분', x.area || '업무'], ['동작', '비서 상세 패널만 열기'], ['원문 및 실제 처리', '열거나 실행하지 않음']], confirmLabel: '상세 확인', cancelLabel: '취소', onConfirm: async () => {
        const current = S.a && visibleActions().find(t => t.key === key);
        if (!current || current.title !== originalTitle || current.area !== area) return {ok: false, text: '항목이 변경되었거나 목록에서 사라졌습니다. 다시 찾아 주세요.'};
        if (go('today') === false) return {ok: false, text: '작성 중인 화면이 있어 이동하지 않았습니다.'};
        if (!(S.sel && S.sel.type === 'action' && S.sel.key === key)) selectAction(key);
        if (!(S.sel && S.sel.type === 'action' && S.sel.key === key)) return {ok: false, text: '상세 패널을 열지 못했습니다. 작성 중인 화면을 확인해 주세요.'};
        return {ok: true, text: `“${title}”의 비서 상세 패널을 열었습니다. 그룹웨어 원문과 실제 처리 버튼은 열거나 실행하지 않았습니다.`};
      }}]};
    },
  });
