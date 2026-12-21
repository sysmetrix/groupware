// GW 비서 · AI 업무 지시창, 지능형 명령 실행 엔진 및 작업 내역 검증 로그
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
// 원칙: 화면의 "완료/확인됨" 표시는 실제로 다시 읽어 확인한 결과일 때만 쓴다. 확인하지 못한 것은 그대로 알린다.

  // ---------- Natural Korean Date & Intent Parser ----------
  function parseKoreanDate(text, baseDate = new Date()) {
    const s = String(text || '').trim();
    const kst = new Date(baseDate.getTime() + 9 * 3600_000);
    const y = kst.getUTCFullYear(), m = kst.getUTCMonth(), d = kst.getUTCDate(), dow = kst.getUTCDay();
    const dowMap = {'일': 0, '월': 1, '화': 2, '수': 3, '목': 4, '금': 5, '토': 6};
    const WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
    const mk = dt => { const iso = dt.toISOString().slice(0, 10), w = dt.getUTCDay(); return {iso, wd: WD_KO[w], label: `${iso}(${WD_KO[w]})`}; };
    const at = off => mk(new Date(Date.UTC(y, m, d + off)));
    const valid = (yy, mo, dy) => { const dt = new Date(Date.UTC(yy, mo - 1, dy)); return dt.getUTCFullYear() === yy && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === dy ? dt : null; }; // 2/30 같은 날짜는 다음 달로 넘기지 않고 거부

    // 연도를 적었으면 그 연도 그대로(2026-11-20, 2027.1.5, 2027년 1월 5일)
    const full = s.match(/(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
    if (full) { const dt = valid(Number(full[1]), Number(full[2]), Number(full[3])); return dt ? mk(dt) : null; }

    if (/오늘/.test(s)) return at(0);
    if (/내일/.test(s)) return at(1);
    if (/모레/.test(s)) return at(2);

    // 주 단위 표현: 다다음 주 > 다음 주(차주) > 지난 주 > 이번 주(금주) > 요일만.
    // 긴 표현을 먼저 고르므로 "다음 주 월요일"이 이번 주로 잡히지 않는다.
    const WEEK = '(다다음\\s*주|다음\\s*주|차주|지난\\s*주|저번\\s*주|이번\\s*주|금주)';
    const wm = s.match(new RegExp(WEEK + '?\\s*(일|월|화|수|목|금|토)요일')) || s.match(new RegExp(WEEK + '\\s*(일|월|화|수|목|금|토)(?![가-힣])'));
    if (wm) {
      const word = String(wm[1] || '').replace(/\s+/g, '');
      const targetDow = dowMap[wm[2]];
      const monOffset = dow === 0 ? -6 : 1 - dow; // 이번 주 월요일 (월~일 기준)
      let off = monOffset + (targetDow === 0 ? 6 : targetDow - 1);
      if (word === '다다음주') off += 14;
      else if (word === '다음주' || word === '차주') off += 7;
      else if (word === '지난주' || word === '저번주') off -= 7;
      else if (!word && off < 0) off += 7; // 요일만 말하면 다가오는 그 요일
      else if ((word === '이번주' || word === '금주') && off < 0 && new Date(Date.UTC(y, m, d)).getUTCDay() === 0) off += 7; // 일요일에 말한 '이번주 ○요일'은 다가오는 주
      return at(off);
    }

    const matchDate = s.match(/(\d{1,2})\s*[./월]\s*(\d{1,2})\s*일?/);
    if (matchDate) {
      // 연도가 없으면 오늘에서 가장 가까운 해: 12월의 1/5는 내년, 1월의 12/28은 작년, 지난주 날짜는 올해 그대로(지난 근태도 신청)
      const today = Date.UTC(y, m, d);
      const near = [y - 1, y, y + 1].map(yy => valid(yy, Number(matchDate[1]), Number(matchDate[2]))).filter(Boolean).sort((a, b) => Math.abs(a - today) - Math.abs(b - today))[0];
      return near ? mk(near) : null;
    }

    return null;
  }

  // ---------- Action History & Verification Log Store ----------
  function getActionHistory() {
    return store.get('actionHistory', []);
  }
  function logActionRecord(record) {
    const list = getActionHistory();
    const entry = {
      id: uid(),
      at: Date.now(),
      command: record.command || '자동화 작업',
      type: record.type || '기안',
      target: record.target || '',
      summary: record.summary || '',
      steps: record.steps || [],
      status: record.status || 'success',
      verified: record.verified === true, // 결과를 실제로 다시 읽어 확인한 경우에만 true (기본값은 미확인)
      details: record.details || ''
    };
    const chained = R.chainAudit(list, entry);
    list.unshift(chained);
    if (!store.set('actionHistory', list.slice(0, 50))) S.storageError = true;
    return chained;
  }

  // ---------- Command Presets (고정 날짜·과장 표현 없이 실제로 하는 일만 적는다) ----------
  const COMMAND_PRESETS = [
    { id: 'result_draft', tag: '기안', label: '결과보고서 기안', desc: '결과보고가 없는 내 계획서를 골라 기록물철·본문·참조문서를 이어받아 기입 (상신은 직접)', icon: 'doc', query: '결과보고서 기안문 작성' },
    { id: 'plan_draft', tag: '기안', label: '운영계획서 기안', desc: '지난 계획서 서식으로 제목·기본항목·본문 뼈대를 기입 (항목 값은 직접 확인)', icon: 'doc', query: '운영계획서 기안문 작성' },
    { id: 'budget_draft', tag: '예산', label: '예산 집행·지급 문서', desc: '지급 건의·물품매입 품의·지출결의서 차례를 확인하고 작성 화면으로 이동', icon: 'wallet', query: '예산 집행 지급 품의 작성' },
    { id: 'sent_check', tag: '검증', label: '보낸메일함 답장 확인', desc: '선택한(또는 고른) 메일의 답장을 보낸메일함에서 실제로 찾아 날짜·수신자·첨부 여부를 표시', icon: 'check', query: '주당근무시간 보낸메일함에서 보냈는지 확인' },
    { id: 'att_sat', tag: '근태', label: '이번주 토요일 휴일근무', desc: '이번 주 토요일로 연장근무신청서(휴일근무)를 채우고 [신청완료]·[결재상신]을 누른 뒤 동의창 [확인]까지 진행하고, 전자결재 팝업의 기록물철까지 맞춥니다 (최종 [결재]는 직접)', icon: 'clock', query: '이번주 토요일 휴일근무 올려줘' },
    { id: 'mail_confirm', tag: '메일', label: '확인 회신문', desc: '선택한(또는 고른) 메일의 답장 화면을 열고 확인 회신 문구를 넣습니다 (보내기는 직접)', icon: 'mail', query: '시간외근무 확인 회신문 작성' },
    { id: 'mail_submit', tag: '메일', label: '자료 제출용 회신문', desc: '답장 화면에 제출 건명·제출자·첨부 안내 문구를 넣습니다 (첨부·보내기는 직접)', icon: 'mail', query: '자료 제출용 회신문 작성' },
    { id: 'att_trip', tag: '근태', label: '관내출장 신청', desc: '날짜·방문처·목적을 확인받아 출장신청서를 채우고 [일정등록]으로 일별 계획을 넣은 뒤 [신청완료]·[결재상신]을 눌러 전자결재 팝업의 기록물철까지 맞춥니다 (최종 [결재]는 직접)', icon: 'clock', query: '관내출장신청' },
  ];

  // Open Command Console Dialog
  function openCommandConsole(initialQuery = '') {
    if (gated('aiConsole')) return;
    closeOverlay();
    S.paletteOpen = true;
    // v1.51: 같은 모양 카드 격자 대신 추천 지시 목록(한 줄에 이름과 설명). 색 배지는 쓰지 않는다(디자인 원칙 2·5).
    const presetsHtml = COMMAND_PRESETS.map(p => `<button type="button" class="cmd-row" role="listitem" data-act="runPreset" data-id="${esc(p.id)}"><b>${esc(p.label)}</b><span class="muted">${esc(p.desc)}</span></button>`).join('');

    $('#overlay').innerHTML = `
      <div class="modal" data-act="closeOverlay">
        <div class="dlg cmd-console" data-stop="1" role="dialog" aria-label="AI 업무 지시창">
          <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
          <div class="cmd-top">
            <h2 class="u-m-0 u-fs-18px">AI 업무 지시</h2>
            <div class="muted">말로 시키면 결재·기안 직전 화면까지 준비합니다. 최종 결재·상신·보내기는 직접 하세요.</div>
          </div>

          <div class="cmd-input-box">
            ${ic('search')}
            <input id="cmdPrompt" class="cmd-inp" placeholder="수행할 업무를 지시하세요 (예: 다음 주 토요일 휴일근무 올려줘, 결과보고서 작성, 주당근무시간 보냈는지 확인)" value="${esc(initialQuery)}" autocomplete="off">
            <button class="btn primary" data-act="submitCmd">${ic('play')}실행</button>
          </div>

          <div id="cmdRunner" style="display:none"></div>

          <div class="cmd-section-title">자주 쓰는 지시</div>
          <div class="cmd-list" role="list">${presetsHtml}</div>

          <div class="acts" style="margin-top:18px;justify-content:space-between;border-top:1px solid var(--line);padding-top:14px">
            <div class="u-d-flex u-gap-8px u-flex-wrap-wrap">
              <button class="btn sm" data-act="openHistory">${ic('clock')}최근 자동화 작업 내역 (${getActionHistory().length}건)</button>
              <button class="btn sm" data-act="openChatHome">${ic('star')}홈 대화형 AI로 이동</button>
            </div>
            <button class="btn sm ghost" data-act="closeHelp">닫기 (Esc)</button>
          </div>
        </div>
      </div>
    `;

    const inp = $('#cmdPrompt');
    if (inp) {
      inp.focus();
      if (initialQuery) inp.setSelectionRange(initialQuery.length, initialQuery.length);
    }
  }

  // Open Action History Dialog
  function openActionHistory() {
    closeOverlay();
    S.paletteOpen = true;
    const history = getActionHistory();

    const rows = history.map(item => {
      const timeStr = new Date(item.at).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'});
      const stepsHtml = (item.steps || []).map(s => `<li>${esc(s)}</li>`).join('');
      const badge = item.verified ? '<span class="bdg confirm u-ml-auto">✓ 결과 확인됨</span>'
        : item.status === 'error' ? '<span class="bdg urgent u-ml-auto">✗ 실패</span>'
        : '<span class="bdg tag u-ml-auto">확인 필요</span>';
      return `
        <div class="hist-card">
          <div class="hc-top">
            <span class="bdg ${item.type === '기안' ? 'urgent' : item.type === '예산' ? 'check' : item.type === '메일' ? 'todo' : 'tag'}">${esc(item.type)}</span>
            <b>${esc(item.command)}</b>
            <span class="hc-time">${esc(timeStr)}</span>
            ${badge}
          </div>
          <div class="hc-summary">${esc(item.summary)}</div>
          ${stepsHtml ? `<ul class="hc-steps">${stepsHtml}</ul>` : ''}
          ${item.details ? `<div class="hc-details">${esc(item.details)}</div>` : ''}
        </div>
      `;
    }).join('');

    $('#overlay').innerHTML = `
      <div class="modal" data-act="closeOverlay">
        <div class="dlg hist-dialog" data-stop="1" role="dialog" aria-label="작업 내역 및 자동화 검증 로그">
          <button class="btn icon ghost x" data-act="closeHelp" aria-label="닫기">${ic('x')}</button>
          <div class="u-d-flex u-ai-center u-gap-10px u-mb-12px">
            <div class="cmd-logo cmd-logo-ok">${ic('check')}</div>
            <div>
              <h2 class="u-m-0 u-fs-18px">자동화 작업 내역 및 검증 로그</h2>
              <div class="muted">지시 작업의 실행 단계와 결과입니다 (최근 ${history.length}건). “결과 확인됨”은 결과를 실제로 다시 읽어 확인한 작업에만 붙습니다.</div>
            </div>
          </div>

          <div class="hist-list">
            ${rows || `<div class="empty"><div class="ill">${ic('clock')}</div><b>수행된 자동화 내역이 없습니다</b>AI 업무 지시창을 통해 작업을 실행해 보세요.</div>`}
          </div>

          <div class="acts" style="margin-top:16px;justify-content:space-between;border-top:1px solid var(--line);padding-top:12px">
            <button class="btn sm danger ghost" data-act="clearHistory">내역 비우기</button>
            <div class="u-d-flex u-gap-8px">
              <button class="btn sm primary" data-act="openCmd">${ic('star')}새 업무 지시하기</button>
              <button class="btn sm ghost" data-act="closeHelp">닫기 (Esc)</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ---------- 콘솔 실행 보조 ----------
  // 단계 표시: done=확인됨(✓), cur=진행 중, fail=실패(✗), info=사용자가 할 일(·)
  function cmdStep(id, text, state = 'cur') {
    const el = $(`#${id}`);
    if (!el) return;
    el.className = 'rb-step ' + (state === 'done' ? 'done' : state === 'cur' ? 'cur' : '');
    const mark = state === 'done' ? '✓ ' : state === 'fail' ? '✗ ' : state === 'info' ? '· ' : '<span class="spin"></span> ';
    el.innerHTML = mark + esc(text);
  }
  // 실행기 아래에 결과 상자를 붙인다. 실행기가 없으면(콘솔이 닫힘) null
  function cmdResultBox(html, cls = '') {
    const runner = $('#cmdRunner');
    if (!runner) return null;
    const title = runner.querySelector('.rb-title');
    if (title) title.querySelector('.spin')?.remove();
    let box = runner.querySelector('#cmdResult');
    if (!box) { box = document.createElement('div'); box.id = 'cmdResult'; box.style.marginTop = '12px'; runner.append(box); }
    box.className = cls ? `box ${cls}` : 'box';
    box.innerHTML = html;
    return box;
  }
  const mailActions = () => { const acts = ((S.a && S.a.actions) || []).filter(x => x.type === 'mail'); const have = new Set(acts.map(a => a.ref && a.ref.uid)); const inbox = ((S.raw && S.raw.data && S.raw.data.mail && S.raw.data.mail.inbox && S.raw.data.mail.inbox.records) || []).filter(m => !have.has(m.uid) && !R.isNoiseMail(m)).slice(0, 8).map(m => ({type: 'mail', title: m.subject, ref: {box: m.box || 'INBOX', uid: m.uid}, fromInbox: true})); return [...acts, ...inbox]; };
  const cmdSelectedMail = () => { const x = S.sel && S.sel.type === 'action' ? selectedAction() : null; return x && x.type === 'mail' ? x : null; };
  // 지시문에서 메일 제목과 맞춰 볼 낱말만 남긴다
  const CMD_STOP = /^(보낸|보낸메일|보낸메일함|메일함|메일|확인|확인은|보냈는지|보냈나|했나|했는지|내가|제가|검증|발송|발송확인|여부|좀|해줘|해|줘|있나|봐줘|봐|답장|회신)$/;
  function cmdKeywords(q) {
    return String(q || '').replace(/[?!.,~()]/g, ' ').split(/\s+/)
      .map(t => t.replace(/(은|는|이|가|을|를|에서|으로|로|도|만)$/, ''))
      .filter(t => t.length >= 2 && !CMD_STOP.test(t));
  }
  // 받은 메일 항목에서 원메일 제목/받은 시각을 찾는다 (findReply 입력)
  function mailRefOf(x) {
    let m = null;
    try { m = findMail(x.ref.box, x.ref.uid); } catch {}
    return {subject: (m && m.subject) || x.title || '', since: (m && m.date) || ''};
  }

  // ---------- A. 휴일근무 ----------
  async function cmdHolidayWork(q, parsed, pre = {}) {
    cmdStep('step1', `1. 날짜: ${parsed.label}`, 'done');
    closeOverlay();
    // 값을 확인하는 입력창을 띄운 뒤 연장근무신청서(휴일근무)를 채우고 [신청완료]·[결재상신]으로 전자결재 팝업을 열어 기록물철까지 맞춘다. 최종 [결재]는 사용자가 직접 누른다
    await quickAttendanceApplication('overtime', {kind: '휴일근무', date: parsed.iso, time: pre.time || '', pay: pre.pay || ''});
  }

  // 날짜를 알아듣지 못했을 때: 다가오는 토요일을 미리 넣은 날짜 칸을 보여 주고 사용자가 고르게 한다
  function cmdAskDate(q, onPick) {
    const guess = parseKoreanDate('토요일');
    cmdStep('step1', '1. 날짜를 알아듣지 못했습니다. 아래에서 날짜를 골라 주세요', 'fail');
    const box = cmdResultBox(`<b>어느 날짜로 신청할까요?</b>
      <div class="acts u-mt-8px u-ai-center">
        ${typeof dateField === 'function' ? dateField('cmdDate', guess ? guess.iso : '', '신청 날짜', {}) : ''}
        <button class="btn sm primary" id="cmdDateGo">이 날짜로 진행</button>
      </div>
      <div class="muted u-fs-12px u-mt-6px">다가오는 토요일을 미리 넣어 두었습니다. 다른 날이면 바꿔 주세요.</div>`, 'tip');
    if (!box) { toast('날짜를 알아듣지 못했습니다. 예: “이번주 토요일 휴일근무”처럼 날짜를 넣어 다시 지시하세요.'); return; }
    box.querySelector('#cmdDateGo').addEventListener('click', () => {
      const v = (box.querySelector('#cmdDate') || {}).value || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { toast('날짜를 고르세요.'); return; }
      const dt = new Date(v + 'T00:00:00Z');
      const wd = ['일', '월', '화', '수', '목', '금', '토'][dt.getUTCDay()];
      onPick({iso: v, wd, label: `${v}(${wd})`});
    });
  }

  // ---------- B. 보낸메일함 답장 확인 ----------
  async function cmdSentCheck(q, x) {
    const {subject, since} = mailRefOf(x);
    cmdStep('step1', `1. 대상 메일: ${x.title}`, 'done');
    cmdStep('step2', '2. 보낸메일함에서 답장을 찾는 중…');
    let r = null, err = '';
    try { r = await GW.findReply({subject, since}); } catch (e) { err = e && e.message ? e.message : String(e); }
    if (err || !r || r.checked === false) {
      const why = err || '보낸 메일과 원본의 답장 관계를 확인할 수 없습니다';
      cmdStep('step2', `2. 보낸메일함을 확인하지 못했습니다: ${why}`, 'fail');
      cmdResultBox(`<b>✗ 확인하지 못했습니다</b><br>${esc(why)}<br><span class="muted">그룹웨어 보낸메일함에서 직접 확인하세요.</span>`, 'errb');
      logActionRecord({command: q, type: '검증', target: x.title, summary: `보낸메일함 확인 실패: ${why}`, steps: [`원메일 제목: ${subject}`], status: 'error', verified: false});
      return;
    }
    if (!r.found) {
      cmdStep('step2', '2. 보낸메일함 최근 범위에서 찾지 못했습니다', 'fail');
      cmdResultBox(`<b>보낸메일함 최근 범위에서 찾지 못했습니다</b><br>
        · 찾은 제목: Re: ${esc(subject)}${since ? `<br>· 기준: ${esc(since)} 이후 보낸 메일` : ''}<br>
        <span class="muted u-fs-12px">보낸메일함 최근 50건에서 같은 제목의 답장만 찾습니다. 제목을 바꿔 새 메일로 보냈다면 찾지 못할 수 있으니 보낸메일함에서 직접 확인하세요.</span>`, 'warn');
      logActionRecord({command: q, type: '검증', target: x.title, summary: '보낸메일함 최근 50건에서 이 메일의 답장을 찾지 못했습니다.', steps: [`원메일 제목: ${subject}`, since ? `기준 시각: ${since} 이후` : '기준 시각 없음'], verified: false});
      return;
    }
    cmdStep('step2', `2. 보낸메일함에서 답장을 찾았습니다 (${r.date || '날짜 정보 없음'})`, 'done');
    const rows = [
      r.subject ? `· 제목: ${esc(r.subject)}` : '',
      r.date ? `· 보낸 일시: <b>${esc(r.date)}</b>` : '',
      r.to ? `· 받는 사람: ${esc(r.to)}` : '',
      `· 첨부: ${r.hasAttach ? '있음' : '없음'}`,
      r.size ? `· 메일 크기: ${esc(kb(r.size))}` : '',
    ].filter(Boolean).join('<br>');
    cmdResultBox(`<b>✓ 보낸메일함에서 답장을 찾았습니다</b><br>${rows}<br><span class="muted u-fs-12px">첨부 파일의 내용(어느 시트를 채웠는지 등)은 확인하지 않았습니다. 필요하면 보낸 메일을 열어 직접 확인하세요.</span>`, 'okb');
    toast(`보낸메일함에서 답장을 찾았습니다${r.date ? ` (${r.date.slice(5, 16)})` : ''}.`);
    logActionRecord({
      command: q,
      type: '검증',
      target: x.title,
      summary: `보낸메일함에서 답장을 찾았습니다${r.date ? `: ${r.date}` : ''}${r.to ? ` → ${r.to}` : ''}${r.hasAttach ? ' (첨부 있음)' : ' (첨부 없음)'}.`,
      steps: [`원메일 제목: ${subject}`, `찾은 답장: ${r.subject || '(제목 없음)'}`, `첨부: ${r.hasAttach ? '있음' : '없음'} (첨부 내용은 확인하지 않음)`],
      verified: true
    });
  }
  // 대상 메일 고르기: 선택된 메일 → 지시문 낱말과 제목이 맞는 내 메일 → 최근 메일 목록에서 사용자가 고름
  function cmdPickMail(q, onPick, {reply = false} = {}) {
    const sel = cmdSelectedMail();
    if (sel) return onPick(sel);
    const toks = cmdKeywords(q).filter(t => !reply || !/^(회신문|회신|작성|문구|제출용|제출|자료|기한|연장|요청|넣어|써|확인|표준)$/.test(t));
    if (toks.length) {
      const mine = mailActions(); // 숨기거나 참고로 내려간 메일도 지시문 낱말이 맞으면 대상으로 삼는다
      const scored = mine.map(x => { const t = String(x.title || '').replace(/\s+/g, ''); return {x, n: toks.filter(k => t.includes(k)).length}; }).filter(o => o.n > 0).sort((a, b) => b.n - a.n);
      if (scored.length && (scored.length === 1 || scored[0].n > scored[1].n)) return onPick(scored[0].x);
    }
    const list = mailActions().slice(0, 8);
    cmdStep('step1', list.length ? (reply ? '1. 답장할 메일을 골라 주세요' : '1. 어느 메일의 답장을 확인할지 골라 주세요') : '1. 확인할 메일 항목이 없습니다', list.length ? 'info' : 'fail');
    const box = cmdResultBox(list.length
      ? `<b>${reply ? '어느 메일에 답장할까요?' : '어느 메일의 답장을 확인할까요?'}</b><div class="u-d-flex u-flex-direction-column u-gap-6px u-mt-8px">${list.map((x, i) => `<button class="btn sm" data-i="${i}" style="justify-content:flex-start;text-align:left;font-size:13px">${esc(x.title || '(제목 없음)')}</button>`).join('')}</div>`
      : '<b>확인할 메일 항목이 없습니다</b><br><span class="muted">오늘 할 일에서 메일을 선택한 뒤 다시 지시하세요.</span>', list.length ? 'tip' : 'warn');
    if (!box) { toast('확인할 메일을 먼저 선택하세요.'); return; }
    box.querySelectorAll('button[data-i]').forEach(b => b.addEventListener('click', () => onPick(list[Number(b.dataset.i)])));
  }

  // ---------- D. 메일 회신 ----------
  async function cmdMailReply(q, template) {
    const sel = cmdSelectedMail();
    if (sel) return cmdMailReplyTo(q, template, sel);
    const toks = cmdKeywords(q).filter(t => !/^(회신문|회신|작성|문구|제출용|제출|자료|기한|연장|요청|넣어|써|확인|표준)$/.test(t));
    if (toks.length) return cmdPickMail(q, x => cmdMailReplyTo(q, template, x), {reply: true});
    const x0 = (typeof mineVisible === 'function' ? mineVisible() : []).find(a => a.type === 'mail');
    if (!x0) return cmdPickMail(q, x => cmdMailReplyTo(q, template, x), {reply: true});
    return cmdMailReplyTo(q, template, x0);
  }
  async function cmdMailReplyTo(q, template, x, custom = null, kind = 're', via = 'plain') {
    closeOverlay();
    if (x.key) {
      // selectAction은 이미 선택된 항목을 다시 부르면 선택을 해제하므로, 같은 항목이면 다시 부르지 않는다
      if (!(S.sel && S.sel.type === 'action' && S.sel.key === x.key)) selectAction(x.key);
      if (!(S.sel && S.sel.key === x.key)) { toast('작성 중인 화면이 있어 메일을 바꾸지 않았습니다.'); return 'cancel'; }
    } else { if (!leavePane()) return 'cancel'; S.sel = {type: 'mail', box: x.ref.box, uid: x.ref.uid}; }
    // 열지 않았으면(입력 중인 화면을 지키기로 함) 그 화면에 회신 문구를 넣지 않는다
    // 안 읽은 메일은 답장 창을 열면 읽음으로 바뀌므로 상세 창의 답장 버튼처럼 먼저 묻는다.
    const unread = typeof marksRead === 'function' ? marksRead({type: 'mail', ref: x.ref}) : false;
    if (!openUrl(GW.links.compose(kind === 'fw' ? 'fw' : 're', {box: x.ref.box, uid: x.ref.uid}), {title: `${kind === 'fw' ? '전달' : '답장'}: ${x.title}`, unread, what: '메일'})) { toast(`${kind === 'fw' ? '전달' : '답장'} 화면을 열지 않았고 문구도 넣지 않았습니다.`); return 'cancel'; }
    // 편집기가 뜨고 원문 인용이 채워질 때까지 기다렸다가 넣고, 실제로 들어갔는지까지 확인한 결과를 받는다(실패 안내는 autoFillMail이 한다).
    const ready = !!(S.sel && (x.key ? S.sel.key === x.key : S.sel.uid === x.ref.uid)) && await autoFillMail(template, custom);
    const replyType = template === 'custom' ? (via === 'ai' ? 'AI 초안' : '기본 문안') : template === 'submit' ? '자료 제출' : '확인';
    logActionRecord({
      command: q,
      type: '메일',
      target: x.title,
      summary: ready ? '회신 화면을 열고 회신 문구를 본문에 넣었습니다.' : '회신 화면을 열었지만 회신 문구는 넣지 못했습니다.',
      steps: [`대상 메일: ${x.title}`, `회신문 종류: ${replyType}`, ready ? '편집기 확인 후 회신문 삽입, 본문에 남아 있는지 확인' : '회신문을 넣지 못함(편집기 미준비 또는 화면 이동)'],
      verified: false,
      details: '본문을 확인하고 직접 [보내기]를 누르세요.'
    });
    return ready ? 'filled' : 'opened';
  }

  // Execute Command with Live Step-by-Step Observable Progress Runner
  async function executeCommandWorkflow(query) {
    const q = String(query || '').trim();
    if (!q) { toast('지시할 업무 내용을 입력하세요.'); return; }

    const runner = $('#cmdRunner');
    if (runner) {
      runner.style.display = 'block';
      runner.innerHTML = `
        <div class="runner-box">
          <div class="rb-title"><span class="spin"></span> <b>"${esc(q)}"</b></div>
          <div class="rb-steps" id="rbSteps">
            <div class="rb-step cur" id="step1"><span class="spin"></span> 1. 지시 내용 분석 중…</div>
            <div class="rb-step" id="step2"></div>
            <div class="rb-step" id="step3"></div>
          </div>
        </div>
      `;
    }

    // 1. 무슨 일인지 정한다(판단 규칙은 R.cuCommandRoute, test/command-route.test.mjs).
    //    묻는 말은 실행하지 않고 비서에게, 말한 값(시간·방문처·목적·종류)은 신청 창에 미리 채운다.
    const parsedDate = parseKoreanDate(q);
    const intent = typeof R === 'object' && R && typeof R.chatIntent === 'function' ? R.chatIntent(q) : null;
    const plan = typeof R === 'object' && R && typeof R.cuCommandRoute === 'function' ? R.cuCommandRoute(q, {intent}) : {route: 'chat', preset: {}};
    const pre = plan.preset || {};
    const toChat = () => {
      if (typeof chatSend !== 'function') { toast('비서 대화를 열 수 없습니다.'); return; }
      if (typeof chatState === 'function' && chatState().busy) { toast('비서가 답변을 만드는 중입니다. 끝난 뒤 다시 지시해 주세요.'); return; }
      const from = S.view && S.view !== 'home' ? S.view : '';
      closeOverlay();
      if (go('home') === false) return;
      if (from && typeof chatNoteFromView === 'function') chatNoteFromView(from);
      chatSend(q);
      queueMicrotask(() => { const sec = $('#chLog')?.closest('.hm3-chat'); if (sec && typeof sec.scrollIntoView === 'function') sec.scrollIntoView({block: 'nearest'}); });
    };
    const attend = async (type, extra = {}) => {
      closeOverlay();
      await quickAttendanceApplication(type, {date: parsedDate ? parsedDate.iso : '', ...extra});
    };

    switch (plan.route) {
      // 근태: 값을 확인하는 창을 띄운 뒤 신청서를 채우고 [신청완료]·[결재상신]으로 전자결재 팝업을 열어 기록물철까지 맞춘다. 최종 [결재]는 사용자가 직접 누른다
      case 'overtime':
        if (pre.kind === '휴일근무' && !parsedDate) { cmdAskDate(q, p => cmdHolidayWork(q, p, pre)); return; }
        if (pre.kind === '휴일근무') { await cmdHolidayWork(q, parsedDate, pre); return; }
        await attend('overtime', {kind: '연장근무', time: pre.time || '', pay: pre.pay || ''});
        return;
      case 'leave': await attend('leave', {kind: pre.kind || '', time: pre.time || ''}); return;
      case 'trip': await attend('trip', {kind: pre.kind || '', time: pre.time || '', visit: pre.visit || '', purpose: pre.purpose || ''}); return;
      // 보낸메일함에서 실제 답장 찾기
      case 'sentCheck': cmdPickMail(q, x => cmdSentCheck(q, x)); return;
      // 기안: 결과는 각 기안 화면의 자동 기입 보고서(showDraftReport)가 기록한다
      case 'result': closeOverlay(); openResultPlanPicker(); return;
      case 'plan': planHintSet(q); closeOverlay(); autoStartDraft('plan'); return; // 지시의 일시·장소·참가비는 계획서 창(19c)이 읽어 칸에 넣는다
      case 'pay': closeOverlay(); autoStartDraft('budget'); return; // 지급 문서 화면(openPaymentHub)
      case 'chooseDraft': cmdChooseDraft(q); return;
      // 메일 회신: 정해진 문구(확인·자료 제출)
      case 'mailConfirm':
      case 'mailSubmit':
        cmdStep('step1', '1. 회신할 메일을 찾는 중…');
        await cmdMailReply(q, plan.route === 'mailSubmit' ? 'submit' : 'confirm');
        return;
      case 'search': break;
      default: toChat(); return; // 알아듣지 못한 지시도 검색 결과로 떠넘기지 않고 비서가 되묻는다
    }

    // 찾아 달라는 지시: 통합검색
    closeOverlay();
    searchSetKeyword(q);
    go('search');
    if (S.view !== 'search') return; // 작성 중인 화면을 떠나지 않기로 한 경우
    runSearch();
  }
  // 기안 종류를 말하지 않은 지시("보고서 작성"): 세 가지 중에서 고르게 한다
  function cmdChooseDraft(q) {
    cmdStep('step1', '1. 어떤 문서를 쓸지 골라 주세요', 'info');
    const box = cmdResultBox(`<b>어떤 문서를 쓸까요?</b>
      <div class="acts u-mt-8px">
        <button class="btn sm" data-k="result">결과보고</button>
        <button class="btn sm" data-k="plan">운영계획</button>
        <button class="btn sm" data-k="pay">지급 건의·품의·지출결의</button>
      </div>`, 'tip');
    if (!box) { toast('어떤 문서인지 함께 말해 주세요. 예: “결과보고 기안”, “운영계획서 작성”'); return; }
    box.querySelectorAll('button[data-k]').forEach(b => b.addEventListener('click', () => {
      closeOverlay();
      if (b.dataset.k === 'result') openResultPlanPicker(); else autoStartDraft(b.dataset.k === 'pay' ? 'budget' : 'plan');
    }));
  }
