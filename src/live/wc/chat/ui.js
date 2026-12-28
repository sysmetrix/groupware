// GW 비서 · 채팅 화면(비서 머리말, 첫 브리핑과 기능 카드, 메시지 목록, 추천 질문, 입력창, 카드 렌더링)
// 모든 동적 문자열은 esc()를 거친다. AI 답변은 굵게·목록·줄바꿈만 허용하는 작은 마크다운으로 그린다(링크·HTML 불가).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const chatRich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^[ \t]*[*-] /gm, '• ').replace(/\n/g, '<br>');
  const CHAT_TONES = ['urgent', 'todo', 'ok', 'info', 'warn'];
  const chatTone = t => (CHAT_TONES.includes(t) ? t : 'info');
  const CHAT_CARD_ACTS = ['chatOpenItem', 'chatNav', 'chatOpenUrl', 'chatOpenUnread', 'chatOpenMailPane'];
  const CHAT_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5l1.9 5.6a3 3 0 0 0 1.9 1.9l5.7 2-5.7 2a3 3 0 0 0-1.9 1.9L12 21.5l-1.9-5.6a3 3 0 0 0-1.9-1.9l-5.7-2 5.7-2a3 3 0 0 0 1.9-1.9z"/></svg>';
  const CHAT_AV = `<span class="ch-av" aria-hidden="true">${CHAT_MARK}</span>`;

  function chatCardHtml(c) {
    if (!c || typeof c !== 'object') return '';
    if (c.type === 'list') {
      const items = (c.items || []).map(it => {
        const inner = `<span class="ch-li-t">${esc(it.title)}</span>${it.sub ? `<span class="ch-li-s">${esc(it.sub)}</span>` : ''}${it.badge ? `<span class="ch-li-b ch-tone-${chatTone(it.tone)}">${esc(it.badge)}</span>` : ''}`;
        return it.act && CHAT_CARD_ACTS.includes(it.act.act) ? `<li><button class="ch-li ch-li-btn" data-act="${it.act.act}" data-v="${esc(it.act.v)}">${inner}</button></li>` : `<li class="ch-li">${inner}</li>`;
      }).join('');
      return `<div class="ch-card ch-card-list">${c.title ? `<div class="ch-card-t">${esc(c.title)}</div>` : ''}${items ? `<ul class="ch-ul">${items}</ul>` : '<div class="ch-card-empty">해당하는 항목이 없습니다.</div>'}${c.more ? `<div class="ch-card-more">외 ${esc(c.more)}건</div>` : ''}</div>`;
    }
    if (c.type === 'kpi') return `<div class="ch-card ch-card-kpi">${(c.items || []).map(k => `<div class="ch-kpi ch-tone-${chatTone(k.tone)}"><b>${esc(k.value)}</b><span>${esc(k.label)}</span></div>`).join('')}</div>`;
    if (c.type === 'nav') return `<button class="ch-card ch-card-nav" data-act="chatNav" data-v="${esc((c.view || '') + '|' + (c.v || ''))}">${esc(c.label || '열기')} <span aria-hidden="true">→</span></button>`;
    if (c.type === 'note') return `<div class="ch-card ch-card-note ch-tone-${chatTone(c.tone)}">${chatRich(c.text)}</div>`;
    if (c.type === 'timeline') return `<div class="ch-card ch-card-time">${c.title ? `<div class="ch-card-t">${esc(c.title)}</div>` : ''}<ul class="ch-ul">${(c.items || []).map(r => `<li class="ch-li"><span class="ch-li-t"><span class="ch-time">${esc(r.from || '종일')}${r.to ? '~' + esc(r.to) : ''}</span> ${esc(r.label)}</span></li>`).join('') || '<li class="ch-card-empty">일정이 없습니다.</li>'}</ul></div>`;
    // 예시 문장 묶음: 누르면 그 문장을 그대로 보낸다.
    if (c.type === 'chips') return `<div class="ch-card ch-card-chips">${c.title ? `<div class="ch-card-t">${esc(c.title)}</div>` : ''}<div class="ch-chips">${(c.items || []).slice(0, 8).map(q => `<button class="ch-chip" data-act="chatChip" data-v="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>`;
    if (c.type === 'setup') return typeof allowed === 'function' && !allowed('aiAssistant') ? '' : `<div class="ch-card ch-card-note ch-tone-info"><b>AI 연결이 필요합니다</b><br>${esc(c.reason || '말로 자유롭게 시키려면 AI 키(Gemini 또는 Claude)를 한 번 연결하세요(약 3분).')}<div class="ch-actions"><button class="ch-btn ch-btn-primary" data-act="chatSetupAi">AI 연결하기</button></div></div>`;
    if (c.type === 'mailBody') {
      const isDoc = c.kind === 'doc', text = String(c.text || ''), cid = String(c.cid || (isDoc ? 'doc:' + (c.docNo || '') : 'mail:' + (c.uid || '')));
      const files = Array.isArray(c.files) ? c.files : [];
      const hls = Array.isArray(c.highlights) ? c.highlights.filter(Boolean) : [];
      const dls = Array.isArray(c.deadlines) ? c.deadlines.filter(d => d && d.date) : [];
      const amts = Array.isArray(c.amounts) ? c.amounts.filter(a => a && Number(a.won) > 0) : [];
      const rn = c.replyNeed && c.replyNeed.need;
      const pills = [
        rn ? `<span class="ch-mail-pill ch-tone-${rn === 'yes' ? 'urgent' : rn === 'maybe' ? 'todo' : 'info'}" title="${esc(c.replyNeed.reason || '')}">${rn === 'yes' ? '회신 필요' : rn === 'no' ? '안내·참고' : '회신 확인'}</span>` : '',
        ...dls.slice(0, 2).map(d => { const md = `${+String(d.date).slice(5, 7)}/${+String(d.date).slice(8, 10)}`; const dd = Number.isFinite(d.dday) ? (d.dday < 0 ? '지남' : d.dday === 0 ? '오늘' : `D-${d.dday}`) : ''; return `<span class="ch-mail-pill ch-tone-${Number.isFinite(d.dday) && d.dday <= 1 ? 'urgent' : 'todo'}">기한 ${esc(md)}${dd ? ` (${esc(dd)})` : ''}</span>`; }),
        ...amts.slice(0, 2).map(a => `<span class="ch-mail-pill ch-tone-ok">${a.label ? esc(a.label) + ' ' : ''}${Number(a.won).toLocaleString()}원</span>`),
        files.length ? `<span class="ch-mail-pill ch-tone-info">첨부 ${files.length}건${c.bigUntil ? ` · ~${esc(c.bigUntil)}` : ''}</span>` : '',
      ].filter(Boolean).join('');
      const metaRows = isDoc ? [
        c.docNo ? `<span><b>문서번호</b> ${esc(c.docNo)}</span>` : '',
        c.date ? `<span><b>작성일</b> ${esc(c.date)}</span>` : '',
      ].filter(Boolean).join('') : [
        c.from ? `<span><b>보낸 사람</b> ${esc(c.from)}</span>` : '',
        c.date ? `<span><b>일시</b> ${esc(c.date)}</span>` : '',
        c.to ? `<span class="ch-mail-to"><b>받는 사람</b> ${esc(c.to.length > 90 ? c.to.slice(0, 89) + '…' : c.to)}</span>` : '',
        c.cc ? `<span class="ch-mail-to"><b>참조</b> ${esc(c.cc.length > 70 ? c.cc.slice(0, 69) + '…' : c.cc)}</span>` : '',
      ].filter(Boolean).join('');
      const qCut = !isDoc ? text.search(/\n?\s*-{2,}\s*(?:Original Message|원본 메일|원본 메시지|Forwarded message)|\n\s*(?:보낸\s*사람|From)\s*:/i) : -1;
      const mainTxt = qCut > 8 ? text.slice(0, qCut).trim() : text, quoteTxt = qCut > 8 ? text.slice(qCut).trim() : '';
      const long = mainTxt.length > 420;
      const bodyHtml = (long
        ? `<div class="ch-mail-body">${chatRich(mainTxt.slice(0, 420) + '…')}</div><details class="ch-mail-fold"><summary>전체 본문 펼치기 (${mainTxt.length.toLocaleString()}자)</summary><div class="ch-mail-body ch-mail-body-full">${chatRich(mainTxt)}</div></details>`
        : `<div class="ch-mail-body">${chatRich(mainTxt)}</div>`) + (quoteTxt ? `<details class="ch-mail-fold ch-mail-quote"><summary>이전 메일 인용 펼치기 (${quoteTxt.length.toLocaleString()}자)</summary><div class="ch-mail-body ch-mail-body-full">${chatRich(quoteTxt)}</div></details>` : '');
      const hlHtml = hls.length ? `<div class="ch-mail-hl">${hls.slice(0, 2).map(s => `<button type="button" class="ch-mail-hli" data-act="chatCopyLine" title="클릭하여 문장 복사">${esc(s)}</button>`).join('')}</div>` : '';
      const normalCnt = files.filter(f => !f.big && Number.isInteger(f.idx)).length;
      const fileHtml = files.length ? `<div class="ch-mail-files">${files.slice(0, 6).map(f => {
        const lbl = `${esc(f.name)}${f.size ? ` <small>${esc(f.size)}</small>` : ''}${f.big ? ' <small>대용량</small>' : ''}`;
        if (!f.big && Number.isInteger(f.idx) && c.uid) return `<span class="ch-mail-fgrp"><button class="ch-mail-file ch-mail-fbtn" data-act="dlFile" data-uid="${esc(c.uid)}" data-i="${f.idx}" title="클릭하여 다운로드">${lbl}</button>${c.hasAccount ? `<button class="ch-mail-fpv" data-act="pvFile" data-uid="${esc(c.uid)}" data-i="${f.idx}" title="문서 미리보기">보기</button>` : ''}</span>`;
        if (f.big && f.href) return `<a class="ch-mail-file ch-mail-fbtn" href="${esc(f.href)}" target="_blank" rel="noopener" title="대용량 첨부 다운로드">${lbl}</a>`;
        return `<span class="ch-mail-file">${lbl}</span>`;
      }).join('')}${files.length > 6 ? `<span class="ch-mail-file">+${files.length - 6}건</span>` : ''}${normalCnt > 1 && c.uid ? `<button class="ch-mail-file ch-mail-fbtn ch-mail-fall" data-act="dlAll" data-uid="${esc(c.uid)}" title="일반 첨부파일 전체 다운로드">전체 내려받기</button>` : ''}</div>` : '';
      const due0 = dls[0] ? dls[0].date : '';
      const refVal = `${c.box || 'INBOX'}|${c.uid || ''}|${c.itemKey || ''}`;
      const schedBtn = due0 ? `<button class="ch-mact" data-act="chatMailAct" data-v="${esc(`sched|${isDoc ? 'doc' : (c.box || 'INBOX')}|${isDoc ? cid : (c.uid || '')}|${due0}`)}">일정 등록</button>` : '';
      const barHtml = isDoc
        ? `<button class="ch-mact" data-act="chatMailCopy" data-v="${esc(cid)}">복사</button><button class="ch-mact" data-act="chatMailBriefCopy" data-v="${esc(cid)}" title="제목·기한·핵심 문장만 짧게 복사">요약 복사</button>${c.url ? `<button class="ch-mact" data-act="chatOpenUrl" data-v="${esc(c.url)}">원문 창</button>` : ''}<button class="ch-mact" data-act="chatMailAct" data-v="${esc(`todo|doc|${cid}|${due0}`)}">할 일</button>${schedBtn}<button class="ch-mact ch-mact-r" data-act="chatMailFind" title="본문에서 단어 찾기">찾기</button><button class="ch-mact" data-act="chatMailZoom" title="본문 글자 크기 전환">가+</button>`
        : `<button class="ch-mact" data-act="chatMailCopy" data-v="${esc(cid)}">복사</button><button class="ch-mact" data-act="chatMailBriefCopy" data-v="${esc(cid)}" title="제목·기한·핵심 문장만 짧게 복사">요약 복사</button><button class="ch-mact" data-act="chatOpenMailPane" data-v="${esc(refVal)}">원문 창</button><button class="ch-mact" data-act="chatMailAct" data-v="${esc(`reply|${c.box || 'INBOX'}|${c.uid || ''}|`)}">답장</button><button class="ch-mact" data-act="chatMailAct" data-v="${esc(`draft|${c.box || 'INBOX'}|${c.uid || ''}|`)}">기안문</button><button class="ch-mact" data-act="chatMailAct" data-v="${esc(`todo|${c.box || 'INBOX'}|${c.uid || ''}|${due0}`)}">할 일</button>${schedBtn}<button class="ch-mact" data-act="chatMailAct" data-v="${esc(`summary|${c.box || 'INBOX'}|${c.uid || ''}|`)}">AI 요약</button><button class="ch-mact ch-mact-r" data-act="chatMailFind" title="본문에서 단어 찾기">찾기</button><button class="ch-mact" data-act="chatMailZoom" title="본문 글자 크기 전환">가+</button>`;
      return `<div class="ch-card ch-card-mail" data-cid="${esc(cid)}" role="region" aria-label="${isDoc ? '문서 본문' : '메일 본문'}"><div class="ch-mail-head"><div class="ch-mail-h"><span class="ch-mail-title">${esc(c.subject || '(제목 없음)')}</span><span class="ch-mail-lock">${isDoc ? '색인 열람' : '로컬 열람'}</span></div>${metaRows ? `<div class="ch-mail-mgrid">${metaRows}</div>` : ''}${pills ? `<div class="ch-mail-pills">${pills}</div>` : ''}</div><div class="ch-mail-find" hidden><input type="search" class="ch-mail-finp" data-mail-find="${esc(cid)}" placeholder="본문 내 단어 검색…" aria-label="본문 검색"><span class="ch-mail-fcnt"></span></div>${hlHtml}${bodyHtml}${fileHtml}<div class="ch-mail-bar">${barHtml}</div></div>`;
    }
    if (c.type === 'confirm') {
      const done = c.state === 'running' || c.state === 'done' || c.state === 'cancel' || c.state === 'err';
      if (c.variant === 'mail') {
        if (done) {
          const msg = c.state === 'cancel' ? '닫힘' : c.state === 'running' ? '불러오는 중…' : (c.result || (c.state === 'err' ? '열람 실패' : '열람 완료'));
          return `<div class="ch-card ch-card-confirm ch-var-mail ch-done" role="group" aria-label="메일 열람 결과"><div class="ch-mail-done"><span class="ch-mail-done-t">${esc(c.title)}</span><span class="ch-mail-done-s">${esc(msg)}</span></div></div>`;
        }
        return `<div class="ch-card ch-card-confirm ch-var-mail" role="group" aria-label="메일 열람 확인"><div class="ch-mail-top"><div class="ch-mail-h"><span class="ch-mail-title">${esc(c.title)}</span>${c.badge ? `<span class="ch-mail-bdg ch-tone-${chatTone(c.badgeTone)}">${esc(c.badge)}</span>` : ''}</div>${c.meta ? `<div class="ch-mail-meta">${esc(c.meta)}</div>` : ''}</div><div class="ch-mail-foot">${c.warn ? `<span class="ch-mail-hint">${esc(c.warn)}</span>` : ''}<div class="ch-mail-acts"><button class="ch-btn ch-btn-chic" data-act="chatConfirm" data-v="${esc(c.id)}">${esc(c.confirmLabel || '본문 보기')}</button><button class="ch-btn ch-btn-subtle" data-act="chatCancel" data-v="${esc(c.id)}" ${c.fresh ? 'data-autofocus="1"' : ''}>${esc(c.cancelLabel || '닫기')}</button></div></div></div>`;
      }
      const rows = (c.rows || []).map(r => `<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join('');
      return `<div class="ch-card ch-card-confirm ch-risk-${c.risk === 'high' ? 'high' : 'low'}${done ? ' ch-done' : ''}" role="group" aria-label="확인 카드"><div class="ch-card-t">${esc(c.title)}</div>${rows ? `<dl class="ch-rows">${rows}</dl>` : ''}${c.warn ? `<div class="ch-warn">${esc(c.warn)}</div>` : ''}${done ? `<div class="ch-result">${c.state === 'cancel' ? '취소했습니다.' : esc(c.result || (c.state === 'err' ? '처리하지 못했습니다.' : '처리했습니다.'))}</div>` : `<div class="ch-actions"><button class="ch-btn ${c.risk === 'high' ? 'ch-btn-danger' : 'ch-btn-primary'}" data-act="chatConfirm" data-v="${esc(c.id)}">${esc(c.confirmLabel || '확인')}</button><button class="ch-btn ch-btn-ghost" data-act="chatCancel" data-v="${esc(c.id)}" ${c.fresh ? 'data-autofocus="1"' : ''}>${esc(c.cancelLabel || '취소')}</button></div>`}</div>`;
    }
    return '';
  }

  // 저장된 at은 응답이 만들어진 시각이다. 과거의 '오늘/내일'을 현재로 오인하지 않도록 절대 시각을 표시한다.
  const chatHistoryCurrent = (at, now = Date.now()) => {
    if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0 || at > now + 60000) return false;
    const d = new Date(at + 9 * 3600000), n = new Date(now + 9 * 3600000);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === n.toISOString().slice(0, 10);
  };
  function chatTimeHtml(m, now = Date.now()) {
    const at = typeof m.at === 'number' && Number.isFinite(m.at) && m.at > 0 && m.at <= now + 60000 ? m.at : 0;
    const date = at ? new Date(at + 9 * 3600000) : null;
    const iso = date && !Number.isNaN(date.getTime()) ? date.toISOString() : '';
    const today = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
    const label = iso ? iso.slice(0, 10) + ' ' + iso.slice(11, 16) + ' KST' : '시각 확인 불가';
    const warning = m.role !== 'user' && (!iso || iso.slice(0, 10) !== today)
      ? ' · 이전 기록: 당시 기준 응답입니다. 최신 정보는 다시 질문해 주세요.' : '';
    const da = m.role !== 'user' && !warning && (m.tools || []).some(t => t && t.state !== 'err') && typeof m.dataAt === 'number' && m.dataAt > 0 ? new Date(m.dataAt + 9 * 3600000).toISOString().slice(11, 16) : '';
    return `<div class="ch-meta"><small>${esc(label + (da ? ` · 그룹웨어 자료 ${da} 기준` : '') + warning)}</small></div>`;
  }
  function chatMsgHtml(m) {
    const time = chatTimeHtml(m);
    if (m.role === 'user') return `<article class="ch-msg ch-user">${m.auto ? `<span class="ch-auto">${ic('clock')}자동화 · ${esc(m.auto)}</span>` : ''}<div class="ch-bubble">${esc(m.text).replace(/\n/g, '<br>')}</div>${time}</article>`;
    // v1.81: 에이전트 팀 답은 진행 기록이 담당·도구를 보여 주므로 도구 칩을 따로 늘어놓지 않는다.
    const tools = (m.team ? [] : m.tools || []).map(t => `<span class="ch-tool ch-tool-${esc(t.state)}" title="${esc(t.name)}">${t.state === 'run' ? '<span class="spin"></span>' : t.state === 'err' ? '!' : '✓'} ${esc(t.label)}</span>`).join('');
    const body = m.text ? `<div class="ch-bubble">${chatRich(m.text)}</div>` : m.state === 'pending' ? '<div class="ch-bubble"><span class="ch-dots" aria-label="생각하는 중"><i></i><i></i><i></i></span></div>' : '';
    // 답 글에 이미 내용이 들어 있으면(AI 정리·긴 답) 긴 목록 카드는 "자세히 보기"로 접어 같은 말을 두 번 보이지 않는다.
    const cards = m.cards || [], fold = m.composed;
    const detail = fold ? cards.filter(c => c && (c.type === 'list' || c.type === 'timeline') && (c.items || []).length > 0) : [], rest = cards.filter(c => !detail.includes(c) && !(m.composed && c && (c.type === 'list' || c.type === 'timeline') && !(c.items || []).length));
    const cardsHtml = rest.map(chatCardHtml).join('') + (detail.length ? `<details class="ch-more"><summary>자세히 보기 (${detail.reduce((n, c) => n + (c.items || []).length, 0)}건)</summary>${detail.map(chatCardHtml).join('')}</details>` : '');
    return `<article class="ch-msg ${m.role === 'sys' ? 'ch-sys' : 'ch-ai'}${m.state === 'error' ? ' ch-err' : ''}">${CHAT_AV}<div class="ch-body">${typeof teamTraceHtml === 'function' ? teamTraceHtml(m) : ''}${tools ? `<div class="ch-tools">${tools}</div>` : ''}${body}${cardsHtml ? `<div class="ch-cards">${cardsHtml}</div>` : ''}${time}</div></article>`;
  }

  // 화면을 자정 넘겨 열어 둔 경우에도 이전 답변의 날짜 경고를 갱신한다.
  let chatRenderedDay = '';
  const chatDayTimer = setInterval(() => {
    const day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    if (chatRenderedDay && day !== chatRenderedDay && $('#chLog')) chatRefresh();
    chatRenderedDay = day;
  }, 30000);

  // 새 대화가 없을 때: 비서의 첫 한마디와 맡길 수 있는 일.
  function chatBriefHtml() {
    if (typeof homeData !== 'function') return '';
    let d; try { d = homeData(); } catch (e) { logError('chat.brief', e.message); return ''; }
    const wrap = inner => `<article class="ch-msg ch-ai ch-brief">${CHAT_AV}<div class="ch-body">${inner}</div></article>`;
    if (!d.loaded) return wrap(`<div class="ch-bubble">${S.error ? '그룹웨어 자료를 조회하지 못했습니다. 위쪽의 새로 고침을 누른 뒤 다시 확인해 주세요.' : '<span class="ch-dots" aria-hidden="true"><i></i><i></i><i></i></span> 그룹웨어 자료를 읽고 있습니다.'}</div>`);
    const total = d.urgent + d.todo + d.check, teamGap = !!(d.teamLoading || d.teamError || d.teamUnknown);
    const next = R.homeNextAction(d.mine.map(x => ({key: x.key, title: x.title, state: stateOf(x)})));
    const b = R.homeBriefing({urgent: d.urgent, total, wait: d.wait, events: d.scheduleUnknown || teamGap ? null : d.events.length, away: teamGap ? null : R.homeAwayCount(d.away).away, unread: d.unread, leave: d.leave, refN: d.refN, gaps: d.taskGaps, first: next ? next.title : ''});
    // 숫자와 '먼저 볼 일'은 홈의 카드와 숫자 줄에 이미 있다. 여기서는 되풀이하지 않고 무엇을 맡길 수 있는지만 건넨다.
    const say = next ? '메일·일정·결재를 물어보세요. 신청과 예약은 확인 후 진행합니다.' : total ? '처리·확인할 일은 할 일 목록에 있습니다. 궁금한 것을 물어보세요.' : d.taskGaps ? '확인된 처리할 일이 없습니다. 궁금한 것을 물어보세요.' : '새로 도착한 처리할 일이 없습니다. 궁금한 것을 물어보세요.';
    return wrap(`<div class="ch-bubble">${say}${b.note ? `<br><span class="ch-brief-note">${esc(b.note)}</span>` : ''}</div><div class="ch-actions"><button class="ch-btn ch-btn-ghost" data-act="chatChip" data-v="아침 브리핑 해줘">오늘 브리핑 듣기</button><button class="ch-btn ch-btn-ghost" data-act="chatChip" data-v="뭘 할 수 있어?">할 수 있는 일 보기</button></div>`);
  }
  // 같은 모양 카드 여섯 장을 늘어놓지 않는다. 무엇을 맡길 수 있는지는 입력칸 위의 추천 질문과 '할 수 있는 일 전체 보기'로 충분하다.
  const chatWelcomeHtml = () => `<div class="ch-welcome">${chatBriefHtml()}</div>`;

  function chatLogHtml() {
    chatRenderedDay = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    const st = chatState();
    const past = st.msgs.filter(m => m.restored), current = st.msgs.filter(m => !m.restored);
    // v1.9.0: 최근 두 번의 질문과 답만 펼쳐 둔다(대화 칸 안 긴 스크롤을 줄임)
    return (past.length ? `<details class="ch-more ch-past" data-chat-history ${st.historyExpanded ? 'open' : ''}><summary>이전 대화 보기 (${past.length}개 메시지)</summary>${past.map(chatMsgHtml).join('')}</details>` : '') + (current.length ? (() => { const us = current.map((m, i) => m.role === 'user' ? i : -1).filter(i => i >= 0), cut = us.length > 2 ? us[us.length - 2] : 0; return (cut ? `<details class="ch-more ch-earlier"><summary>앞선 대화 보기 (${cut}개 메시지)</summary>${current.slice(0, cut).map(chatMsgHtml).join('')}</details>` : '') + current.slice(cut).map(chatMsgHtml).join(''); })() : chatWelcomeHtml());
  }
  const chatChipsHtml = () => { const st = chatState(); if (st.busy || (typeof S !== 'undefined' && S.settings && S.settings.chatChips === false)) return ''; const fresh = !st.msgs.some(m => !m.restored); return chatSuggestions().slice(0, fresh ? 4 : 3).map(q => `<button class="ch-chip" data-act="chatChip" data-v="${esc(q)}">${esc(q)}</button>`).join(''); };
  function chatFootHtml() {
    const m = chatMode();
    // 받는 곳은 실제로 연결한 AI 회사(여러 곳이면 모두). 에이전트 팀은 역할별로 이 회사들을 나눠 쓴다.
    const dest = m.ready && typeof aiConnected === 'function' ? aiConnected().map(x => (R.AI_PROVIDER_LABEL && R.AI_PROVIDER_LABEL[x.id]) || x.id).join('·') || 'Google Gemini' : 'Google Gemini';
    return `${m.ready ? `<small class="ch-help" title="질문·최근 대화 일부·조회 요약을 ${esc(dest)}로 보냅니다. 자동 가림은 완전하지 않습니다.">외부 전송: 질문과 조회 요약이 ${esc(dest)}로 갑니다 · 개인정보·비공개 문서는 입력하지 마세요</small>` : ''}<span class="ch-mode ${m.ready && !m.limited ? 'ch-mode-ai' : ''}" ${m.ready && m.model ? `title="${esc(m.model)}"` : ''}><i class="ch-dot" aria-hidden="true"></i>${m.ready ? (m.limited ? 'AI 사용 한도에 도달해 기본 모드로 답합니다(잠시 뒤 자동 재시도)' : `AI 연결됨${m.model ? ' · ' + esc(m.model) : ''}`) : '기본 모드 · 정해진 질문을 이해합니다'}</span>`;
  }
  function chatNoteFromView(v) { chatState().fromView = v && v !== 'home' ? v : ''; }
  const chatHeadActsHtml = () => {
    const fv = typeof S !== 'undefined' && S.view === 'home' ? chatState().fromView : '', lb = fv && fv !== 'home' ? ((typeof VIEWS !== 'undefined' && (VIEWS.find(x => x.id === fv) || {}).label) || '이전 화면') : '';
    return `${lb ? `<button class="ch-hbtn" data-act="chatReturnView" title="이전 화면으로">${ic('back')}<span>${esc(lb)} 화면으로</span></button>` : ''}${chatState().msgs.length ? `<button class="ch-hbtn" data-act="chatClear" title="대화 기록을 지우고 새로 시작합니다">${ic('refresh')}<span>새 대화</span></button>` : ''}${typeof allowed === 'function' && !allowed('aiAssistant') ? '' : `<button class="ch-hbtn" data-act="chatSetupAi" aria-label="${chatMode().ready ? 'AI 설정' : 'AI 설정 (연결 안 됨)'}" title="${chatMode().ready ? 'AI 설정' : 'AI 설정 · 아직 연결한 AI가 없습니다'}">${ic('gear')}<span>AI 설정</span></button>`}${typeof homeOff === 'function' && homeOff('chat') ? `<button class="ch-hbtn" data-act="chatHomeClose" title="대화창을 닫습니다. 대화 기록은 남습니다">${ic('x')}<span>닫기</span></button>` : ''}`;
  };

  function chatView() {
    const st = chatState();
    queueMicrotask(() => { const l = $('#chLog'); if (l) l.scrollTop = Number.isFinite(st.logTop) ? st.logTop : (st.msgs.some(m => !m.restored) ? l.scrollHeight : 0); chatAutosize($('#chInput')); });
    return `<section class="ch" aria-label="AI 도우미"><header class="ch-head"><span class="ch-mark" aria-hidden="true">${CHAT_MARK}</span><div class="ch-head-t"><h2 class="ch-heading">GW 비서에게 묻기</h2><div class="ch-foot" id="chFoot">${chatFootHtml()}</div></div><div class="ch-head-a" id="chHeadA">${chatHeadActsHtml()}</div></header><div class="ch-log" id="chLog" role="log" aria-live="polite" aria-relevant="additions" tabindex="0">${chatLogHtml()}</div><div class="ch-dock"><div class="ch-chips" id="chChips">${chatChipsHtml()}</div><div class="ch-composer" role="group" aria-label="AI에게 지시하기"><textarea class="ch-input" id="chInput" rows="1" maxlength="1000" placeholder="예: 내일 일정과 준비할 일 알려줘" aria-label="AI에게 지시하기" aria-describedby="chInputHelp">${esc(st.draft || '')}</textarea><span id="chBtns">${chatBtnsHtml()}</span></div><small class="ch-help" id="chInputHelp">Enter로 보내기 · Shift+Enter로 줄바꿈 · 신청·예약은 확인 카드를 직접 눌러야 진행됩니다</small></div><div class="ch-sr" id="chStatus" role="status" aria-live="polite"></div></section>`;
  }
  const chatBtnsHtml = () => (chatState().busy ? `<button class="ch-stop" data-act="chatStop" aria-label="중지">${ic('x')}<span>중지</span></button>` : `<button class="ch-send" data-act="chatSend" aria-label="보내기">${ic('play')}<span>보내기</span></button>`);

  function chatAutosize(el) { if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 168) + 'px'; }

  // v1.204 홈 대화창을 꺼 둔 경우(기본값): 이번 방문에 직접 물은 말이 있거나 대화를 열면 [닫기]를 누를 때까지 대화창을 보인다. 자동화가 보낸 문장으로는 열지 않는다.
  function chatOnHome() {
    if (typeof homeOff !== 'function' || !homeOff('chat')) return true;
    const st = chatState();
    if (st.homeAsk) return true; // '비서와 대화'를 눌러 열었다
    const cut = st.homeCut ? st.msgs.findIndex(m => m.id === st.homeCut) : -1;
    return st.msgs.some((m, i) => i > cut && m.role === 'user' && !m.restored && !m.auto);
  }
  HOME_ACTS.chatHomeClose = () => { const st = chatState(), last = st.msgs[st.msgs.length - 1]; st.homeCut = last ? last.id : ''; st.homeAsk = false; renderMain(); };
  // 스트리밍 답의 글자 조각은 쉴 새 없이 오므로 60ms 동안 모아 한 번만 다시 그린다. 마지막 조각과 끝은 chatRefresh(true)가 곧바로 반영하고 예약된 갱신은 취소한다.
  let chatSoonTimer = 0;
  function chatRefreshSoon() {
    if (chatSoonTimer) return;
    chatSoonTimer = setTimeout(() => { chatSoonTimer = 0; chatRefresh(); }, 60);
  }
  // 대화 영역만 다시 그린다. 입력창(값·선택·포커스·IME)은 건드리지 않는다.
  function chatRefresh(force) {
    if (chatSoonTimer) { clearTimeout(chatSoonTimer); chatSoonTimer = 0; }
    if (typeof monLive === 'function') monLive();
    const log = $('#chLog');
    if (!log) { // 꺼 둔 대화창으로 질문이 들어왔다: 홈을 다시 그려 대화창을 보인다
      if (S.view === 'home' && typeof homeOff === 'function' && homeOff('chat') && chatOnHome()) { renderMain(); const sec = $('.hm3-chat'); if (sec && typeof sec.scrollIntoView === 'function') sec.scrollIntoView({block: 'center'}); }
      return;
    }
    const st = chatState();
    const near = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
    const top = log.scrollTop, hasCurrent = st.msgs.some(m => !m.restored);
    const opened = [...log.querySelectorAll('details.ch-more')].map(d => d.open);
    const replace = (el, html) => { if (!el) return; if (typeof homeReplaceHtml === 'function') homeReplaceHtml(el, html); else el.innerHTML = html; };
    replace(log, chatLogHtml());
    log.querySelectorAll('details.ch-more').forEach((d, i) => { if (opened[i] !== undefined) d.open = opened[i]; });
    const chips = $('#chChips'); if (chips) replace(chips, chatChipsHtml());
    const b = $('#chBtns'); if (b) replace(b, chatBtnsHtml());
    const f = $('#chFoot'); if (f) replace(f, chatFootHtml());
    const h = $('#chHeadA'); if (h) replace(h, chatHeadActsHtml());
    const last = st.msgs[st.msgs.length - 1];
    if (!hasCurrent) log.scrollTop = top; // 환영 화면은 읽던 위치를 지킨다
    else if (force || near) { log.scrollTop = log.scrollHeight; const sec = force && log.closest('.hm3-chat'); if (sec && root.activeElement && sec.contains(root.activeElement) && typeof sec.scrollIntoView === 'function') sec.scrollIntoView({block: 'nearest'}); } // 홈에서는 묻고 답할 때 맨 아래 대화 칸이 화면 안에 들어오게 한다
    else log.scrollTop = top;
    st.logTop = log.scrollTop;
    const fresh = log.querySelector('[data-autofocus]');
    if (fresh) { // Confirmation cards stay in keyboard order without stealing focus during async updates.
      st.msgs.forEach(m => (m.cards || []).forEach(c => { if (c.fresh) c.fresh = false; })); }
    if (last && last.role !== 'user' && last.state === 'done' && st.announced !== last.id) { st.announced = last.id; const sr = $('#chStatus'); if (sr) sr.textContent = '답변이 도착했습니다.'; }
  }
  const chatFocusInput = () => { const i = $('#chInput'); if (i) { i.scrollIntoView({behavior: 'smooth', block: 'center'}); i.focus(); } };

  function chatSubmitFromInput() {
    const i = $('#chInput');
    const text = ((i && i.value) || '').trim();
    if (!text) { if (i) i.focus(); return; }
    if (chatState().busy) { toast('답변을 만드는 중입니다. 완료 후 보내 주세요.'); return; }
    if (i) { i.value = ''; chatAutosize(i); }
    chatState().draft = '';
    chatSend(text);
  }

  HOME_ACTS.chatChip = (el, v) => { if (v) chatSend(v); };
  HOME_ACTS.chatSend = () => chatSubmitFromInput();
  HOME_ACTS.chatStop = () => chatStop();
  HOME_ACTS.chatClear = () => { chatClear(); const st = chatState(); st.logTop = 0; const log = $('#chLog'); if (log) log.scrollTop = 0; const input = $('#chInput'); if (input) { input.value = ''; chatAutosize(input); } chatRefresh(); };
  HOME_ACTS.chatConfirm = (el, v, e) => chatConfirm(v, e);
  HOME_ACTS.chatCancel = (el, v) => chatCancel(v);
  HOME_ACTS.chatSetupAi = () => { if (typeof openAi === 'function') openAi(true); };
  HOME_ACTS.chatReturnView = () => { const fv = chatState().fromView; chatState().fromView = ''; if (fv) go(fv); };
  HOME_ACTS.chatFocus = () => chatFocusInput();
  HOME_ACTS.chatOpenItem = (el, v) => { if (v && go('today')) selectAction(v, {openDocument: true}); };
  const chatFindMailCard = key => {
    const k = String(key || '');
    for (const m of [...chatState().msgs].reverse()) {
      const hit = (m.cards || []).find(c => c && c.type === 'mailBody' && (String(c.cid || '') === k || String(c.uid || '') === k || ('mail:' + String(c.uid || '')) === k));
      if (hit) return hit;
    }
    return null;
  };
  HOME_ACTS.chatMailCopy = async (el, v) => {
    const card = chatFindMailCard(v);
    const body = card ? [card.subject ? `[${card.subject}]` : '', card.docNo ? `문서번호: ${card.docNo}` : '', card.from ? `보낸 사람: ${card.from}` : '', card.date ? `일시: ${card.date}` : '', '', card.text || ''].filter((x, i) => i >= 4 || x).join('\n').trim() : '';
    if (!body) { toast('복사할 본문이 없습니다.'); return; }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(body);
      else { const ta = document.createElement('textarea'); ta.value = body; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
      if (el && el.classList) { const old = el.textContent; el.textContent = '복사됨 ✓'; el.classList.add('ch-mact-ok'); setTimeout(() => { if (el.isConnected) { el.textContent = old; el.classList.remove('ch-mact-ok'); } }, 1400); }
      toast('본문을 복사했습니다.');
    } catch { toast('클립보드 복사에 실패했습니다.'); }
  };
  HOME_ACTS.chatOpenMailPane = (el, v) => {
    const [box, uid, itemKey] = String(v || '').split('|');
    if (!uid) return;
    if (itemKey && S.a && Array.isArray(S.a.actions) && S.a.actions.some(t => t.key === itemKey)) { selectAction(itemKey, {openDocument: true}); return; }
    if (typeof leavePane === 'function' && !leavePane()) { toast('작성 중인 화면이 있어 열지 않았습니다.'); return; }
    S.sel = {type: 'mail', box: box || 'INBOX', uid};
    if (typeof renderPane === 'function') renderPane();
  };
  HOME_ACTS.chatMailAct = (el, v) => {
    const [kind, box, id, due] = String(v || '').split('|');
    const card = chatFindMailCard(id);
    const title = (card && card.subject) || '';
    if (box !== 'doc' && id && typeof cuSetFocus === 'function') cuSetFocus({key: (card && card.itemKey) || '', title, ref: {box: box || 'INBOX', uid: id}});
    if (kind === 'reply') chatSend('이 메일 답장 초안 써줘');
    else if (kind === 'draft' && id) { if (typeof mailToDraft === 'function') mailToDraft(id); else toast('기안 작성 기능을 사용할 수 없습니다.'); }
    else if (kind === 'summary') chatSend('이 메일 요약해줘');
    else if (kind === 'todo') chatSend(`할 일 추가: ${title ? title.slice(0, 60) : (box === 'doc' ? '문서 확인' : '메일 처리')}${due ? ` (${due}까지)` : ''}`);
    else if (kind === 'sched' && due) chatSend(`${+due.slice(5, 7)}/${+due.slice(8, 10)} ${(title || '업무 일정').replace(/[\n\r]+/g, ' ').slice(0, 40)} 일정 등록해줘`);
  };
  HOME_ACTS.chatMailFind = el => {
    const card = el && el.closest && el.closest('.ch-card-mail');
    const bar = card && card.querySelector('.ch-mail-find');
    if (!bar) return;
    bar.hidden = !bar.hidden;
    const inp = bar.querySelector('input');
    if (!bar.hidden && inp) { const fold = card.querySelector('.ch-mail-fold'); if (fold) fold.open = true; inp.focus(); }
    else if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input', {bubbles: true})); }
  };
  HOME_ACTS.chatMailZoom = el => {
    const card = el && el.closest && el.closest('.ch-card-mail');
    if (!card) return;
    const on = card.classList.toggle('ch-mail-lg');
    el.textContent = on ? '가-' : '가+';
  };
  HOME_ACTS.chatCopyLine = async el => {
    const txt = String((el && el.textContent) || '').trim();
    if (!txt) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(txt);
      toast('핵심 문장을 복사했습니다.');
    } catch { toast('복사에 실패했습니다.'); }
  };
  HOME_ACTS.chatMailBriefCopy = async (el, v) => {
    const c = chatFindMailCard(v);
    if (!c) return;
    const dl = Array.isArray(c.deadlines) && c.deadlines[0] ? `기한: ${c.deadlines[0].date}` : '';
    const hl = Array.isArray(c.highlights) && c.highlights.length ? c.highlights.slice(0, 2).map(s => '• ' + s).join('\n') : String(c.text || '').slice(0, 140);
    const out = [`[${c.subject || '제목 없음'}]`, [c.from || c.docNo, c.date, dl].filter(Boolean).join(' · '), hl].filter(Boolean).join('\n');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(out);
      if (el && el.classList) { const old = el.textContent; el.textContent = '복사됨 ✓'; el.classList.add('ch-mact-ok'); setTimeout(() => { if (el.isConnected) { el.textContent = old; el.classList.remove('ch-mact-ok'); } }, 1400); }
      toast('공유용 요약을 복사했습니다.');
    } catch { toast('복사에 실패했습니다.'); }
  };
  // 대화 카드의 원문 링크: 그룹웨어 같은 출처의 주소만 연다(저장된 대화 기록이 바뀌어도 다른 곳으로 가지 않게).
  HOME_ACTS.chatOpenUrl = (el, v) => { const u = String(v || ''); if (u.startsWith(location.origin + '/')) openUrl(u, {title: (el && el.querySelector && el.querySelector('.ch-li-t') || {}).textContent || ''}); };
  HOME_ACTS.chatNav = (el, v) => {
    const [view, param] = String(v || '').split('|');
    if (!VIEWS.some(x => x.id === view)) return;
    if (view === 'search' && param) { if (go('search')) { searchSetKeyword(param); runSearch(); } return; }
    if (view === 'approval' && ['pending', 'myReceipt', 'deptWaiting', 'distWaiting', 'sendWaiting', 'submitted', 'viewing'].includes(param)) { if (go('approval') !== false) { approvalSetTab(param); renderMain(); } return; }
    if (view === 'resource' && /^[\w-]+,\d{8}$/.test(param || '') && typeof resPreset === 'function') { const [seq, d8] = param.split(','); resPreset(seq, d8); go('resource'); return; }
    if (view === 'resource' && /^,\d{8}(?:,\d{2}:\d{2}-\d{2}:\d{2})?$/.test(param || '') && typeof resPreset === 'function') { const [, d8, tm] = param.split(','); const [s, e] = (tm || '').split('-'); resPreset(null, d8, s, e); go('resource'); return; }
    if (view === 'mytodo' && param === 'wrap' && typeof todoWrapOpen === 'function') { if (go('mytodo') !== false) todoWrapOpen(); return; }
    // v1.24: 결의 전 증빙 카드는 예산 집행 > 카드·세금계산서로, 먼저 할 일의 개인 ToDo는 그 할 일 자세히로 연다.
    if (view === 'budget' && ['card', 'etax'].includes(param)) { if (go('budget') !== false) { budgetSetMode(param); renderMain(); } return; }
    if (view === 'mytodo' && param && param !== 'wrap' && typeof todoOpen === 'function') { todoOpen(param); return; }
    if (view === 'bbs' && /^\d{1,10}$/.test(param || '') && typeof bbsOpen === 'function') { bbsOpen(param); return; }
    if (view === 'docs' && /^binder(?::[\w-]{3,40})?$/.test(param || '') && typeof bndOpen === 'function') { bndOpen(param.slice(7)); return; }
    if (view === 'mail' && param === 'receipt') { if (go('mail') !== false) HOME_ACTS.mailFilter(null, 'receipt'); return; }
    if (view === 'budget' && param === 'audit' && typeof expAuditOpen === 'function') { expAuditOpen(); return; }
    if (view === 'budget' && param === 'mine') { if (go('budget') !== false) { budgetSetMode('mine'); renderMain(); } return; }
    if (view === 'budget' && param === 'plan') { if (go('budget') !== false) { budgetSetMode('detail', 'plan'); renderMain(); } return; }
    if (view === 'settings' && /^set-[a-z]+$/.test(param || '')) { HOME_ACTS.setOpen(null, param); return; }
    if (view === 'today' && param === 'ref') { todayShowReference(); go('today'); return; }
    go(view);
  };

  // core/timers-keys.js의 handleKey가 입력창 키를 넘겨 준다(문서 단계에서 이미 처리되므로 root 리스너는 쓰지 않는다).
  function chatKey(e, t) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); chatSubmitFromInput(); return; }
    if (e.key === 'ArrowUp' && !t.value && !e.isComposing) {
      const last = [...chatState().msgs].reverse().find(m => m.role === 'user' && !m.auto);
      if (last) { e.preventDefault(); t.value = last.text; chatState().draft = last.text; chatAutosize(t); }
    }
  }
  root.addEventListener('input', e => {
    const t = e.composedPath()[0];
    if (!t) return;
    if (t.id === 'chInput') { chatState().draft = t.value; chatAutosize(t); return; }
    if (t.dataset && t.dataset.mailFind) {
      const card = t.closest('.ch-card-mail'), data = chatFindMailCard(t.dataset.mailFind);
      if (!card || !data) return;
      const q = String(t.value || '').trim(), cnt = card.querySelector('.ch-mail-fcnt');
      const target = card.querySelector('.ch-mail-body-full') || card.querySelector('.ch-mail-body');
      if (!target) return;
      if (!q) { target.innerHTML = chatRich(data.text || ''); if (cnt) cnt.textContent = ''; return; }
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      let n = 0;
      target.innerHTML = chatRich(data.text || '').replace(/(<[^>]+>)|([^<]+)/g, (_, tag, txt) => tag || txt.replace(re, m => { n++; return `<mark class="ch-mail-hit">${m}</mark>`; }));
      t.dataset.hitIdx = '-1';
      if (cnt) cnt.textContent = n ? `${n}건` : '없음';
    }
  });
  root.addEventListener('keydown', e => {
    const t = e.composedPath()[0];
    if (!t || !t.dataset || !t.dataset.mailFind) return;
    const card = t.closest('.ch-card-mail');
    if (!card) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      const bar = card.querySelector('.ch-mail-find');
      if (bar) bar.hidden = true;
      t.value = ''; t.dispatchEvent(new Event('input', {bubbles: true}));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const hits = [...card.querySelectorAll('.ch-mail-hit')];
      if (!hits.length) return;
      const cur = (Number(t.dataset.hitIdx ?? -1) + (e.shiftKey ? hits.length - 1 : 1)) % hits.length;
      t.dataset.hitIdx = String(cur);
      hits.forEach((h, i) => h.classList.toggle('ch-mail-hit-cur', i === cur));
      if (typeof hits[cur].scrollIntoView === 'function') hits[cur].scrollIntoView({block: 'nearest', behavior: 'smooth'});
      const cnt = card.querySelector('.ch-mail-fcnt');
      if (cnt) cnt.textContent = `${cur + 1}/${hits.length}`;
    }
  });

  root.addEventListener('scroll', e => { if (e.target && e.target.id === 'chLog') chatState().logTop = e.target.scrollTop; }, true);
  root.addEventListener('toggle', e => { if (e.target && e.target.matches && e.target.matches('[data-chat-history]') && e.target.isConnected) chatState().historyExpanded = e.target.open; }, true);
