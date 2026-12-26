// GW 비서 · 대화 도구: 게시판·보낸 메일 수신확인·메일 용량·기록물철·내 결재라인 (v1.235)
// 모두 읽기만 한다. 읽지 못한 것은 0건이라고 하지 않고 확인하지 못했다고 답한다. 제목과 이름은 화면에만 보이고 외부 AI에는 넘기지 않는다(llm 없음).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs. 알아듣는 규칙은 chat.mjs의 chatScreenAsk.

  const csFail = (what, e, cards = []) => ({ok: false, text: `${what} 읽지 못했습니다${e && e.message ? ': ' + chatCut(e.message, 60) : ''}. 잠시 뒤 다시 물어봐 주세요.`, cards});
  const csNone = what => ({ok: false, text: `이 화면의 그룹웨어 연결에 ${what} 조회가 없습니다. 그룹웨어를 새로고침한 뒤 다시 물어봐 주세요.`});
  // 안 읽은 게시글은 열면 읽음으로 남으므로 처리 창이 먼저 묻는다(chatOpenUrl은 묻지 않는다).
  HOME_ACTS.chatOpenUnread = (el, v) => { const u = String(v || ''); if (u.startsWith(location.origin + '/')) openUrl(u, {title: (el && el.querySelector && el.querySelector('.ch-li-t') || {}).textContent || '', unread: true, what: '게시글'}); };

  // "2번 열어줘"로 열 때도 안 읽은 글이면 먼저 묻는다(대화 순번에는 읽음 여부가 없어 여기서 주소로 기억한다).
  const csUnread = new Set();
  { const def = CHAT_TOOLS.get('open_item'); if (def) { const run0 = def.run; def.run = async (a, ctx) => {
    const hit = a.index && !a.kind && ((chatState().ctx || {}).lastItems || [])[Number(a.index) - 1];
    if (!hit || hit.type !== 'board' || !csUnread.has(hit.url) || !hit.url.startsWith(location.origin + '/')) return run0(a, ctx);
    return openUrl(hit.url, {title: hit.title, unread: true, what: '게시글'}) === false ? {ok: false, text: '열지 않았습니다.'} : {ok: true, text: `“${chatCut(hit.title, 50)}” 글을 열었습니다.`};
  }; } }

  chatRegisterTool({
    name: 'list_board_posts', label: '게시판 확인', kind: 'read',
    description: '공지사항 말고 사내 게시판(자료실, 회의록, 부서게시판 등)의 최근 글과 안 읽은 건수. board: 게시판 이름이나 묶음 이름(비우면 전체 게시판의 안 읽은 건수), mine=true면 우리 부서 게시판, unread=true면 안 읽은 글만.',
    params: {type: 'object', properties: {board: {type: 'string'}, mine: {type: 'boolean'}, unread: {type: 'boolean'}}},
    run: async a => {
      if (typeof GW.boardList !== 'function') return csNone('게시판');
      const q = String(a.board || '').trim(), dept = a.mine && typeof myDept === 'function' ? myDept() : '';
      let list; try { list = await GW.boardList(); } catch (e) { return csFail('게시판 목록을', e); }
      if (!list.length) return {ok: true, text: '볼 수 있는 게시판이 없습니다.', data: {count: 0}};
      const found = a.mine ? (dept ? list.filter(b => b.name === dept) : []) : q ? R.chatPickBoards(list, q) : list, hits = found.length ? found : list, lack = found.length ? '' : `${a.mine ? '우리 부서' : `“${chatCut(q, 30)}”`} 게시판은 찾지 못해 전체 게시판을 보여 드립니다. `;
      if (hits.length > 1) {
        const lost = hits.filter(b => b.unread == null).length, some = hits.filter(b => b.unread > 0).sort((x, y) => y.unread - x.unread), sum = some.reduce((n, b) => n + b.unread, 0), rows = some.length ? some : hits;
        return {ok: true, text: `${lack}${q && !lack ? `“${chatCut(q, 30)}”에 맞는 게시판 ${hits.length}곳 가운데 ` : `게시판 ${hits.length}곳 가운데 `}${some.length ? `${some.length}곳에 안 읽은 글이 모두 ${sum}건 있습니다.` : lost === hits.length ? '안 읽은 글이 있는지 확인하지 못했습니다.' : lost ? '확인된 곳에는 안 읽은 글이 없습니다.' : '안 읽은 글이 있는 곳은 없습니다.'}${lost && lost < hits.length ? ` ${lost}곳은 건수를 확인하지 못했습니다.` : ''}`, data: {count: sum},
          cards: [{type: 'list', title: some.length ? '안 읽은 글이 있는 게시판' : '게시판', items: rows.slice(0, 10).map(b => ({title: b.name, sub: b.total == null ? '전체 건수 확인 불가' : `전체 ${b.total}건`, badge: b.unread == null ? '확인 불가' : b.unread ? `안 읽음 ${b.unread}` : '', tone: b.unread ? 'todo' : 'info', act: {act: 'chatNav', v: 'bbs|' + b.no}})), more: Math.max(0, rows.length - 10)}, {type: 'nav', label: '게시판 화면 열기', view: 'bbs'}]};
      }
      const b = hits[0], nav = {type: 'nav', label: `${b.name} 게시판 열기`, view: 'bbs', v: b.no};
      let r; try { r = await GW.boardPosts({no: b.no, ...(a.unread ? {size: 100} : {})}); } catch (e) { return csFail(`${b.name} 게시판의 글을`, e, [nav]); }
      // 안 읽은 글은 최근 글보다 뒤에 있을 수 있다. 보여 줄 8건이 찰 때까지 이전 글을 더 읽는다(500건까지).
      if (a.unread && b.unread) for (let page = 2, need = Math.min(8, b.unread); page <= 5 && r.posts.length >= (page - 1) * 100 && r.posts.filter(p => !p.read).length < need; page++) {
        try { const m = await GW.boardPosts({no: b.no, page, size: 100}); if (!m.posts.length) break; r = {...r, posts: [...r.posts, ...m.posts]}; } catch { break; } // 더 읽지 못하면 읽은 데까지만 보이고 아래에서 그렇게 말한다
      }
      for (const p of r.posts) if (!p.read && p.url) csUnread.add(p.url);
      const rows = a.unread ? r.posts.filter(p => !p.read) : r.posts, total = r.total == null ? '' : `전체 ${r.total}건, `;
      const head = `${lack}${/게시판$/.test(b.name) ? b.name : b.name + ' 게시판'}: ${total}${b.unread == null ? '안 읽은 건수는 확인하지 못했습니다.' : b.unread ? `안 읽은 글 ${b.unread}건입니다.` : '안 읽은 글이 없습니다.'}`;
      if (!rows.length) return {ok: true, text: a.unread && b.unread ? `${head} 최근 ${r.posts.length}건 안에는 없습니다. 더 오래된 글은 게시판 화면에서 보세요.` : !r.posts.length && r.total !== 0 ? `${head} 글 목록은 확인하지 못했습니다.` : head, data: {count: 0}, cards: [nav]};
      const shown = Math.min(rows.length, 8), all = a.unread ? b.unread : r.total, more = Math.max(0, (all == null ? rows.length : Math.max(all, rows.length)) - shown);
      const part = a.unread && more && shown < 8 ? ` 최근 ${r.posts.length}건에서 찾은 ${shown}건만 보입니다. 더 오래된 글은 게시판 화면에서 보세요.` : '';
      return {ok: true, text: `${head}${part}\n제목을 누르거나 “1번 열어줘”라고 하면 원문을 엽니다(열면 읽음으로 바뀝니다).`, data: {count: rows.length, items: rows.slice(0, 8).map(p => ({itemId: '', title: p.title || '', url: p.url || '', type: 'board'}))},
        cards: [{type: 'list', title: `${b.name}${a.unread ? ' · 안 읽은 글' : ''}`, items: rows.slice(0, 8).map((p, i) => ({title: `${i + 1}. ${p.title || '(제목 없음)'}`, sub: [p.writer, String(p.date || '').slice(0, 10), p.files ? `첨부 ${p.files}` : ''].filter(Boolean).join(' · '), badge: p.read ? '' : '안 읽음', tone: p.read ? 'info' : 'todo', ...(p.url ? {act: {act: p.read ? 'chatOpenUrl' : 'chatOpenUnread', v: p.url}} : {})})), more}, nav]};
    },
  });

  chatRegisterTool({
    name: 'list_mail_receipts', label: '수신확인', kind: 'read',
    description: '내가 보낸 메일을 받은 사람이 읽었는지(최근 보낸 100통). person: 특정한 받는 사람 이름. 내가 받은 메일의 읽음 여부가 아니다.',
    params: {type: 'object', properties: {person: {type: 'string'}}},
    run: async a => {
      if (typeof GW.sentReceipts !== 'function') return csNone('수신확인');
      const nav = {type: 'nav', label: '수신확인 화면 열기', view: 'mail', v: 'receipt'}, who = String(a.person || '').trim();
      let d; try { d = await GW.sentReceipts(); } catch (e) { return csFail('수신확인을', e, [nav]); }
      const ST = {read: '읽음', unread: '안 읽음', canceled: '발송취소', deleted: '삭제됨'}, n = d.rows.length, tail = '외부 주소는 읽어도 표시가 남지 않을 수 있습니다.';
      if (who) {
        // "남가은 내 메일 읽었어?"는 끝 글자를 조사로 읽어 '남가'로 온다. 꼭 맞는 이름이 없을 때만 조사 한 글자가 더 붙은 이름을 본다.
        const pickBy = f => d.rows.map(x => [x, x.people.find(f)]).filter(([, p]) => p), exact = pickBy(p => p.name === who), rows = exact.length ? exact : pickBy(p => p.name.length === who.length + 1 && p.name.startsWith(who) && /[은는이가도]$/.test(p.name));
        if (!rows.length) return {ok: true, text: `최근 보낸 ${n}통 가운데 받는 사람이 ${who}인 메일을 찾지 못했습니다.`, data: {count: 0}, cards: [nav]};
        const rank = p => (p.state === 'unread' ? 0 : ST[p.state] ? 2 : 1); rows.sort((x, y) => rank(x[1]) - rank(y[1])); // 안 읽은 메일이 '외 N건'에 숨지 않게 앞에 둔다
        const left = rows.filter(([, p]) => p.state === 'unread').length, dim = rows.filter(([, p]) => !ST[p.state]).length, nm = rows[0][1].name;
        return {ok: true, text: `최근 보낸 ${n}통 가운데 ${nm}에게 보낸 메일은 ${rows.length}통이고, ${dim === rows.length ? '읽었는지 확인하지 못했습니다.' : `안 읽은 것은 ${left}통입니다.${dim ? ` ${dim}통은 읽었는지 확인하지 못했습니다.` : ''}`} ${tail}`, data: {count: rows.length}, cards: [{type: 'list', title: `${nm}에게 보낸 메일`, items: rows.slice(0, 8).map(([x, p]) => ({title: x.subject || '(제목 없음)', sub: String(x.date || '').slice(5, 16), badge: ST[p.state] || '확인 불가', tone: p.state === 'unread' ? 'todo' : 'info'})), more: Math.max(0, rows.length - 8)}, nav]};
      }
      const all = d.rows.map(x => [x, R.mailReceiptSummary(x)]), left = all.filter(([, s]) => s.unread.length), lost = all.filter(([, s]) => s.unknown).length;
      const names = s => { const l = s.unread.map(p => p.name || p.email || '이름 확인 불가'); return `안 읽음: ${l.slice(0, 4).join(', ')}${l.length > 4 ? ` 외 ${l.length - 4}명` : ''}`; };
      return {ok: true, text: `${left.length ? `최근 보낸 ${n}통 가운데 ${left.length}통에 아직 안 읽은 사람이 있습니다.` : lost ? `최근 보낸 ${n}통에서 확인된 범위에는 안 읽은 사람이 없습니다.` : `최근 보낸 ${n}통은 안 읽은 사람이 없습니다.`}${lost ? ` ${lost}통은 일부 상태를 확인하지 못했습니다.` : ''} ${tail}`, data: {count: left.length},
        cards: [...(left.length ? [{type: 'list', title: '안 읽은 사람이 있는 메일', items: left.slice(0, 8).map(([x, s]) => ({title: x.subject || '(제목 없음)', sub: `${s.text} · ${names(s)}`, badge: String(x.date || '').slice(5, 10), tone: 'todo'})), more: Math.max(0, left.length - 8)}] : []), nav]};
    },
  });

  chatRegisterTool({
    name: 'get_mail_quota', label: '메일 용량 확인', kind: 'read',
    description: '내 메일함이 쓰고 있는 용량과 한도.',
    params: {type: 'object', properties: {}},
    run: async () => {
      if (!S.raw) return chatNotReady();
      const nav = {type: 'nav', label: '메일 화면 열기', view: 'mail'}, q = chatModuleOk('mail') ? R.mailQuotaView(S.raw.data.mail.quota) : null;
      if (!q) return {ok: false, text: '메일 용량을 확인하지 못했습니다. “새로 고침해줘”라고 한 뒤 다시 물어봐 주세요.', cards: [nav]};
      return {ok: true, text: `메일함은 ${q.text}로 ${q.pct}%를 쓰고 있습니다.${q.level ? ' 필요 없는 메일을 지우고 휴지통을 비워 주세요.' : ''}`, data: {percent: q.pct}, cards: [nav]};
    },
  });

  chatRegisterTool({
    name: 'list_binder_docs', label: '기록물철 문서 확인', kind: 'read',
    description: '우리 부서 기록물철 하나에 든 결재문서를 최신순으로 보여준다. name: 철 이름(필수), year: 연도(비우면 올해).',
    params: {type: 'object', properties: {name: {type: 'string'}, year: {type: 'string'}}, required: ['name']},
    run: async a => {
      if (typeof GW.binderTree !== 'function') return csNone('기록물철');
      const open = {type: 'nav', label: '기록물철별 화면 열기', view: 'docs', v: 'binder'}, name = String(a.name || '').trim(), year = /^\d{4}$/.test(String(a.year || '')) ? String(a.year) : today().slice(0, 4);
      if (!name) return {ok: true, text: '어느 기록물철인지 이름을 알려 주세요.', cards: [open]};
      let tree; try { tree = await GW.binderTree(); } catch (e) { return csFail('기록물철 목록을', e, [open]); }
      const p = R.chatPickBinders(tree, name, year);
      if (!p.hits.length) return {ok: true, text: `${year}년 기록물철에서 “${chatCut(name, 30)}”을(를) 찾지 못했습니다.${p.years.length ? ` 같은 이름이 ${p.years.join('년, ')}년에는 있습니다.` : ''}`, data: {count: 0}, cards: [open]};
      const openOf = b => ({act: 'chatNav', v: 'docs|binder:' + b.key});
      if (p.hits.length > 1) return {ok: true, text: `${year}년 기록물철 가운데 “${chatCut(name, 30)}”에 맞는 것이 ${p.hits.length}개입니다. 볼 철을 누르세요.`, data: {count: p.hits.length}, cards: [{type: 'list', title: '기록물철', items: p.hits.slice(0, 8).map(b => ({title: b.name, sub: b.group, tone: 'info', act: openOf(b)})), more: Math.max(0, p.hits.length - 8)}, open]};
      const b = p.hits[0], nav = {type: 'nav', label: `${b.name} 철 열기`, view: 'docs', v: 'binder:' + b.key};
      let r; try { r = await GW.binderDocs({key: b.key}); } catch (e) { return csFail(`${b.name} 철의 문서를`, e, [nav]); }
      if (!r.docs.length) return {ok: true, text: r.total === 0 ? `${year}년 ${b.name} 철에 등록된 문서가 없습니다.` : `${year}년 ${b.name} 철의 문서를 확인하지 못했습니다.`, data: {count: 0}, cards: [nav]};
      return {ok: true, text: `${year}년 ${b.name} 철의 문서는 ${r.total == null ? `${r.docs.length}건을 확인했고 전체 건수는 확인하지 못했습니다.` : `${r.total}건입니다.`}`, data: {count: r.docs.length, items: r.docs.slice(0, 8).map(x => ({itemId: '', title: x.title || '', url: x.url || '', type: 'doc', docNo: x.docNo || ''}))},
        cards: [{type: 'list', title: `${b.name} · 최근 등록순`, items: r.docs.slice(0, 8).map((x, i) => ({title: `${i + 1}. ${x.title || '(제목 없음)'}`, sub: [x.docNo, x.flag === '접수문서' ? x.sender : x.drafter, String(x.reg || x.date || '').slice(0, 10)].filter(Boolean).join(' · '), tone: 'info', ...(x.url ? {act: {act: 'chatOpenUrl', v: x.url}} : {})})), more: Math.max(0, (r.total == null ? r.docs.length : r.total) - 8)}, nav]};
    },
  });

  chatRegisterTool({
    name: 'get_approval_lines', label: '결재라인 확인', kind: 'read',
    description: '내 결재라인(결재자 순서)과 결재자가 그날 휴가·출장·부재 설정인지. who: 직위로 한 사람만(실장, 대표이사 등), name: 그 사람의 이름, date: YYYY-MM-DD(비우면 오늘). 결재라인을 바꾸거나 결재하지는 않는다.',
    params: {type: 'object', properties: {who: {type: 'string'}, name: {type: 'string'}, date: {type: 'string'}}},
    run: async a => {
      if (typeof GW.approvalLines !== 'function') return csNone('결재라인');
      const lines = typeof draftLinesLoad === 'function' ? await draftLinesLoad() : null;
      if (!lines) return csFail('내 결재라인을');
      if (!lines.length) return {ok: true, text: '등록된 내 결재라인이 없습니다. 그룹웨어 전자결재의 개인결재라인설정에서 만들 수 있습니다.', data: {count: 0}};
      const day = /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : today(), now = day === today(), when = now ? '오늘' : chatMd(day), title = String(a.who || '').replace(/님$/, '').trim(), named = String(a.name || '').trim();
      let dt = null; try { if (typeof loadApps === 'function') dt = await loadApps(); } catch { dt = null; }
      // 부재 설정 표시는 지금 값이라 다른 날에는 쓰지 않는다.
      const status = l => R.approverStatus(now ? l.members : l.members.map(m => ({...m, absent: false})), {apps: dt && dt.apps, idx: dt && dt.idx, me: dt ? dt.me : (S.raw && S.raw.principal && S.raw.principal.loginId) || '', today: day}).map(s => ({...s, text: s.text.replace(/^오늘(?=\s)/, when)}));
      const ok = lines.filter(l => Array.isArray(l.members) && l.members.length), say = s => (s.state === 'self' ? '나' : s.state === 'ok' ? `${when} 휴가·출장 신청 없음` : s.text);
      if (title || named) {
        const pick = f => { const seen = new Map(); for (const l of ok) status(l).forEach((s, i) => { if (f(l.members[i])) seen.set(l.members[i].id || s.who, s); }); return [...seen.values()]; };
        const byName = named ? pick(m => m.name === named) : [], l = byName.length || !title ? byName : pick(m => [m.duty, m.position].includes(title) || title === '대표' && [m.duty, m.position].includes('대표이사')), note = named && !byName.length && l.length ? `내 결재라인에 “${chatCut(named, 10)}”(이)라는 분은 없어 ${title} 직위로 찾았습니다.\n` : '';
        if (!l.length) return {ok: true, text: `내 결재라인에서 ${[named, title].filter(Boolean).join(' ')}을(를) 찾지 못했습니다${ok.length < lines.length ? '(일부 결재라인은 결재자를 읽지 못했습니다)' : ''}.`, data: {count: 0}};
        return {ok: true, text: note + l.map(s => `${s.who}: ${say(s)}`).join('\n') + '\n근태 신청 기준이며, 실제로 자리에 있는지는 확인할 수 없습니다.', data: {count: l.length}};
      }
      return {ok: true, text: `내 결재라인은 ${lines.length}개입니다. 기안을 준비할 때 고를 수 있습니다.`, data: {count: lines.length},
        cards: lines.slice(0, 6).map(l => ({type: 'list', title: l.name, items: ok.includes(l) ? status(l).map((s, i) => ({title: s.who, sub: say(s), badge: l.members[i].role, tone: s.state === 'away' ? 'todo' : 'info'})) : [{title: '결재자를 읽지 못했습니다', tone: 'info'}]}))};
    },
  });

  // 화면 이름이 아닌 자리: 기록물철별(결재문서 찾기 안), 부재설정(그룹웨어 원래 화면). 등록은 사용자가 직접 한다.
  { const def = CHAT_TOOLS.get('open_view'); if (def) { const run0 = def.run; def.description += ' 그 밖에 bbs(게시판), people(사람·조직), binder(기록물철별 문서), absence(그룹웨어 부재설정).'; def.run = async (a, ctx) => {
    if (a.view === 'binder' && typeof bndOpen === 'function') return bndOpen('') === false ? {ok: false, text: '작성 중인 화면이 있어 이동하지 않았습니다.'} : {ok: true, text: '우리 부서 문서를 기록물철별로 보는 화면을 열었습니다.'};
    if (a.view === 'absence') return openUrl(GW.links.route(GW.routes.absence), {title: '부재설정'}) === false ? {ok: false, text: '작성 중인 화면이 있어 열지 않았습니다.'} : {ok: true, text: '그룹웨어 부재설정 화면을 열었습니다. 기간과 대신 결재할 사람은 직접 등록해 주세요.'};
    return run0(a, ctx);
  }; } }

  // 결과를 외부 AI에 주지 않는 조회라 AI에 먼저 묻지 않고 바로 답한다.
  if (typeof CHAT_LOCAL_FIRST !== 'undefined') for (const n of R.CHAT_SCREEN_TOOLS) CHAT_LOCAL_FIRST.add(n);

  // AI가 신청 도구를 고르더라도 준비하지 않는 휴가 종류를 연차로 바꿔 채우지 않는다.
  { const def = CHAT_TOOLS.get('prepare_leave_request'); if (def) { const run0 = def.run; def.run = async (a, ctx) => { const k = R.chatUnsupportedLeave((ctx && ctx.userText) || '') || R.chatUnsupportedLeave(a.kind || ''); return k ? {ok: false, text: R.chatLeaveRefusal(k), cards: [{type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'}]} : run0(a, ctx); }; } }

  // 장기근속·생일휴가 같은 복지휴가는 연차와 다른 자료라 따로 답한다.
  { const def = CHAT_TOOLS.get('get_leave_status'); if (def) { const run0 = def.run; def.params.properties.welfare = {type: 'boolean'}; def.description += ' welfare=true면 연차가 아니라 복지휴가(장기근속·생일휴가 등)의 남은 날과 기한.'; def.run = async (a, ctx) => {
    if (!a.welfare) return run0(a, ctx);
    if (!S.raw) return chatNotReady();
    const nav = {type: 'nav', label: '근태·연차 화면 열기', view: 'attendance'}, lv = chatModuleOk('leave') ? S.raw.data.leave : null, v = lv ? R.welfareLeaveView(lv.welfare, today()) : null;
    if (!v) return {ok: false, text: '복지휴가(장기근속·생일휴가 등)를 확인하지 못했습니다. “새로 고침해줘”라고 한 뒤 다시 물어봐 주세요.', cards: [nav]};
    const kind = String(a.kind || '').trim(), rows = v.filter(k => !k.overlap && (!kind || k.kind.replace(/\s/g, '').includes(kind)));
    if (!rows.length) return {ok: true, text: `지금 쓸 수 있는 ${kind ? kind + '휴가' : '복지휴가'} 부여 내역이 없습니다.`, data: {count: 0}, cards: [nav]};
    return {ok: true, text: rows.map(k => `${k.kind}: ${fmtDays(k.rest)} 남았습니다${k.end ? `(${ymd8(k.end)}까지${k.endRest < k.rest ? ` 써야 하는 것 ${fmtDays(k.endRest)}` : ''})` : ''}.${k.future ? ` 확정 전이거나 시작 전인 것이 ${fmtDays(k.future)} 있습니다.` : ''}`).join('\n') + '\n연차와 별도로 관리되는 휴가라 남은 연차에는 들어 있지 않습니다.', data: {count: rows.length}, cards: [nav]};
  }; } }
