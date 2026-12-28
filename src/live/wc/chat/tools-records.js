// GW 비서 · 대화 도구: 화면에만 있던 조회(임시보관 문서·배부 이력·내 자원 예약·집행 내역·지출결의서·정책 동향) (v1.248)
// 모두 읽기만 한다. 읽지 못한 것은 0건이라고 하지 않고 확인하지 못했다고 답한다. 제목과 이름은 화면에만 보이고 외부 AI에는 넘기지 않는다(llm 없음).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.
  const crHas = (q, ...v) => { const f = s => String(s || '').replace(/\s+/g, '').toLowerCase(); return !f(q) || f(v.join(' ')).includes(f(q)); };
  const crDay = off => new Date(Date.parse(today() + 'T00:00:00Z') + off * 864e5).toISOString().slice(0, 10);
  const crList = (title, rows, lim, map) => ({type: 'list', title, items: rows.slice(0, lim).map(map), more: Math.max(0, rows.length - lim)});

  chatRegisterTool({
    name: 'list_temp_docs', label: '임시보관 문서 확인', kind: 'read',
    description: '전자결재 임시보관문서(아직 상신하지 않은 기안) 목록. days: 최근 며칠(기본 30), query: 제목 일부.',
    params: {type: 'object', properties: {days: {type: 'number'}, query: {type: 'string'}, limit: {type: 'number'}}},
    run: async a => {
      if (typeof GW.tempDocs !== 'function') return csNone('임시보관 문서');
      const days = chatLim(a.days, 30, 180), size = 100; let l; try { l = await GW.tempDocs({days, size}); } catch (e) { return csFail('임시보관 문서를', e); }
      const rows = l.filter(x => crHas(a.query, x.title)), lim = chatLim(a.limit, 10, 30);
      return {ok: true, text: `최근 ${days}일의 임시보관 문서는 ${rows.length}건입니다${l.length >= size ? ` (최근 ${size}건 안에서)` : ''}.`, data: {count: rows.length, capped: l.length >= size}, cards: rows.length ? [crList('임시보관 문서', rows, lim, x => ({title: x.title || '(제목 없음)', sub: [x.at.slice(0, 16), x.files ? `첨부 ${x.files}개` : ''].filter(Boolean).join(' · '), tone: 'info', act: {act: 'chatOpenUrl', v: draftTempUrl(x.docId)}}))] : []};
    },
  });

  chatRegisterTool({
    name: 'list_routing', label: '배부·접수 이력 확인', kind: 'read',
    description: '받은 공문을 어느 부서·누구에게 배부하고 접수했는지 최근 180일 이력. query: 제목·보낸 기관·부서·이름, kind: dist(부서 배부)|dept(담당자 접수).',
    params: {type: 'object', properties: {query: {type: 'string'}, kind: {type: 'string', enum: ['dist', 'dept']}, limit: {type: 'number'}}},
    run: async a => {
      if (typeof GW.routingHistory !== 'function') return csNone('배부·접수 이력');
      const r = await loadRouting(); if (!r) return csFail('배부·접수 이력을');
      const all = ['dist', 'dept'].filter(k => !a.kind || a.kind === k).flatMap(k => (r[k] || []).map(x => ({...x, k}))).sort((x, y) => y.date.localeCompare(x.date)), rows = all.filter(x => crHas(a.query, x.title, x.sendOrg, x.toDept, x.toEmp));
      // 이전 이력이 남아 있어도 이번에 읽지 못한 쪽을 알린다.
      if (!all.length) return {ok: false, text: '배부·접수 이력을 확인하지 못했습니다. 이력이 없거나, 볼 권한이 없거나, 읽지 못한 경우입니다.'};
      const gap = ['dist', 'dept'].filter(k => (!a.kind || a.kind === k) && (r.failed?.includes(k) || !(r[k] || []).length)).map(k => (k === 'dist' ? '배부' : '접수'));
      const capped = ['dist', 'dept'].some(k => (!a.kind || a.kind === k) && r.capped?.includes(k));
      return {ok: true, text: `최근 180일의 배부·접수 이력은 ${rows.length}건입니다(배부와 접수마다 최신 500건까지만 읽음).${capped ? ' 이번에는 그 한도에 걸려 더 오래된 이력이 빠졌습니다.' : ''}${gap.length ? ` ${gap.join()} 이력은 조회되지 않아 빠졌을 수 있습니다.` : ''}`, data: {count: rows.length, partial: gap.length > 0, capped}, cards: rows.length ? [crList('배부·접수 이력', rows, chatLim(a.limit, 10, 30), x => ({title: x.title || '(제목 없음)', sub: [x.date.slice(0, 10), x.sendOrg, [x.toDept, x.toEmp].filter(Boolean).join(' ')].filter(Boolean).join(' · '), badge: x.k === 'dist' ? '배부' : '접수', tone: 'info'}))] : []};
    },
  });

  const CR_RES = {RE: '승인 요청', CO: '승인 완료', RC: '예약 완료', RJ: '반려', CR: '승인 취소', CA: '취소', AC: '자동 취소'};
  chatRegisterTool({
    name: 'list_my_reservations', label: '내 자원 예약 확인', kind: 'read',
    description: '내가 예약한 차량·회의실 등 자원과 승인 상태. days: 오늘부터 며칠 뒤까지(기본 30).',
    params: {type: 'object', properties: {days: {type: 'number'}}},
    run: async a => {
      if (!allowed('resource')) return {ok: false, text: '자원 예약 기능이 관리자 설정으로 꺼져 있습니다.'};
      if (typeof GW.myReservations !== 'function') return csNone('내 예약');
      const days = chatLim(a.days, 30, 180), nav = {type: 'nav', label: '자원 예약 화면 열기', view: 'resource'}, at = s => `${ymd8(s)} ${s.slice(8, 10)}:${s.slice(10, 12)}`;
      let l; try { l = await GW.myReservations({from: crDay(0).replace(/-/g, ''), to: crDay(days).replace(/-/g, '')}); } catch (e) { return csFail('내 자원 예약을', e, [nav]); }
      const rows = [...l].sort((x, y) => x.start.localeCompare(y.start)), live = rows.filter(x => !['RJ', 'CR', 'CA', 'AC'].includes(x.status)).length;
      return {ok: true, text: `오늘부터 ${days}일 동안 ${l.more ? '확인한 ' : ''}내 자원 예약은 ${l.more && !live ? '아직 확인되지 않았습니다' : `${live}건입니다`}${rows.length > live ? ` (취소·반려 ${rows.length - live}건은 따로)` : ''}.${l.more ? ' 예약이 더 있을 수 있습니다.' : ''}`, data: {count: live, partial: !!l.more}, cards: [...(rows.length ? [crList('내 자원 예약', rows, 15, x => ({title: x.name, sub: [`${at(x.start)}~${x.end.slice(0, 8) === x.start.slice(0, 8) ? at(x.end).slice(11) : at(x.end)}`, x.title].filter(Boolean).join(' · '), badge: CR_RES[x.status] || '상태 확인 필요', tone: 'info'}))] : []), nav]};
    },
  });

  chatRegisterTool({
    name: 'get_budget_ledger', label: '예산 집행 내역 확인', kind: 'read',
    description: '사업 하나의 집행 내역(날짜·적요·금액). project: 사업 코드나 이름(필수), item: 예산 과목 이름, month: YYYY-MM(비우면 올해 전체).',
    params: {type: 'object', properties: {project: {type: 'string'}, item: {type: 'string'}, month: {type: 'string'}, limit: {type: 'number'}}, required: ['project']},
    run: async a => {
      if (typeof GW.budgetLedger !== 'function') return csNone('집행 내역');
      const nav = {type: 'nav', label: '예산 집행 화면 열기', view: 'budget'}, month = String(a.month || ''), same = chatSameUser();
      if (month && !/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return {ok: false, text: '월은 2026-12처럼 입력해 주세요.'};
      let cat; try { cat = await GW.budgetCatalog(); } catch (e) { return csFail('사업 목록을', e, [nav]); }
      const code = cat.filter(p => p.project.toLowerCase() === String(a.project || '').trim().toLowerCase()), hit = code.length ? code : cat.filter(p => crHas(a.project, p.name, p.project));
      if (!String(a.project || '').trim() || hit.length !== 1) return {ok: false, text: hit.length > 1 ? `맞는 사업이 ${hit.length}개입니다. 코드로 알려 주세요.` : '사업을 찾지 못했습니다.', cards: hit.length > 1 ? [crList('사업', hit, 10, p => ({title: p.name, sub: p.project, tone: 'info'}))] : [nav]};
      const p = hit[0], year = Number((month || today()).slice(0, 4));
      let t; try { t = await GW.budgetProject({project: p.project, filter: '', year}); } catch (e) { return csFail(`${p.name}의 예산을`, e, [nav]); }
      const picked = String(a.item || '').trim() ? t.rows.filter(r => crHas(a.item, r.name)).map(r => r.code) : null;
      if (picked && !picked.length) return {ok: false, text: `${p.name}에서 “${chatCut(a.item, 30)}” 과목을 찾지 못했습니다.`, cards: [nav]};
      const mine = t.rows.filter(r => r.level === '세' && r.executed && (!picked || picked.some(c => r.code === c || String(r.path || '').split('|').includes(c)))), out = mine.filter(r => !/^세입/.test(r.code || '') && !/^세입/.test(r.path || '')); // 세입 줄의 집행액은 들어온 돈이라 집행 내역과 섞지 않는다
      if (mine.length && !out.length) return {ok: false, text: `${p.name}의 고른 과목은 세입이라 집행 내역이 없습니다. 예산 집행 화면에서 확인해 주세요.`, cards: [nav]};
      const leaves = out, rows = []; let fail = 0, odd = 0, next = 0;
      await Promise.all([0, 1, 2, 3].map(async () => { while (next < leaves.length) { const r = leaves[next++]; try { const l = await GW.budgetLedger({project: p.project, bgtCd: r.code, year}); rows.push(...l.rows.map(x => ({...x, item: r.name}))); if (l.checkSum !== r.executed) odd++; } catch { fail++; } } }));
      if (!same()) return {ok: false, text: CHAT_SWITCHED};
      if (fail && fail === leaves.length) return csFail(`${p.name}의 집행 내역을`, null, [nav]);
      const got = rows.filter(x => !month || x.date.startsWith(month.replace('-', ''))).sort((x, y) => y.date.localeCompare(x.date)), sum = got.reduce((s, x) => s + x.amount, 0);
      return {ok: true, text: `${p.name}(${p.project}) ${month ? `${month.slice(0, 4)}년 ${Number(month.slice(5))}월` : `${year}년`} 집행 내역은 ${got.length}건, ${won(sum)}원입니다.${fail ? ` 과목 ${fail}개는 읽지 못해 빠졌습니다.` : ''}${odd ? ` 과목 ${odd}개는 내역 합계가 집행액과 달라 확인이 필요합니다.` : ''}`, data: {count: got.length, sum, partial: fail + odd > 0}, cards: [...(got.length ? [crList('집행 내역', got, chatLim(a.limit, 15, 50), x => ({title: x.desc || '(적요 없음)', sub: [ymd8(x.date), x.item, x.docNo].filter(Boolean).join(' · '), badge: won(x.amount) + '원', tone: 'info'}))] : []), nav]};
    },
  });

  const CR_EXP = {done: '결재 완료', waiting: '상신 대기', temp: '임시보관', progress: '진행', other: '반려·삭제 등'};
  chatRegisterTool({
    name: 'list_expense_docs', label: '내 지출결의서 확인', kind: 'read',
    description: '내가 쓴 지출결의서 목록과 결재 상태. from·to: 결의일(YYYY-MM-DD, 비우면 최근 30일), state: done|waiting|temp|progress|other.',
    params: {type: 'object', properties: {from: {type: 'string'}, to: {type: 'string'}, state: {type: 'string', enum: ['done', 'waiting', 'temp', 'progress', 'other']}, limit: {type: 'number'}}},
    run: async a => {
      if (typeof GW.expenseList !== 'function') return csNone('지출결의서');
      const to = a.to ? chatDateArg(a.to) : today(), from = a.from ? chatDateArg(a.from) : crDay(-30);
      if (!from || !to || from > to) return {ok: false, text: '결의일 기간을 확인해 주세요. 예) 2026-12-01부터 2026-12-31'};
      let l; try { l = await GW.expenseList({from, to}); } catch (e) { return csFail('지출결의서를', e); }
      const rows = l.filter(x => !a.state || x.state === a.state);
      return {ok: true, text: `${from}부터 ${to}까지 내 지출결의서는 ${rows.length}건, ${won(rows.reduce((s, x) => s + x.amount, 0))}원입니다.`, data: {count: rows.length}, cards: rows.length ? [crList('지출결의서', rows, chatLim(a.limit, 10, 50), x => ({title: x.title || '(적요 없음)', sub: `${ymd8(x.date)} ${x.seq}번 · ${won(x.amount)}원`, badge: CR_EXP[x.state], tone: 'info'}))] : []};
    },
  });

  // 정책 동향 화면이 받아 둔 공개 자료를 읽는다. 정책 조각은 따로 받는 묶음이라 그 함수를 부르지 않고 저장본만 본다(여기서 새로 받지 않는다).
  const CR_POL = {grant: ['공모', ['grantall']], gov: ['정부 발표', ['govall', 'press:']], notice: ['입법예고', ['notice:', 'mnotice:']], council: ['시의회 안건', ['council']], bill: ['국회 법안', ['bill:']]};
  chatRegisterTool({
    name: 'get_policy_trends', label: '정책 동향 확인', kind: 'read',
    description: '비서가 받아 둔 정책 동향(공개 자료). kind: grant(공모)|gov(정부 발표)|notice(입법예고)|council(시의회 안건)|bill(국회 법안), query: 낱말. 새로 받지는 않는다.',
    params: {type: 'object', properties: {kind: {type: 'string', enum: ['grant', 'gov', 'notice', 'council', 'bill']}, query: {type: 'string'}, limit: {type: 'number'}}},
    run: async a => {
      const kind = CR_POL[a.kind] ? a.kind : 'grant', [name, keys] = CR_POL[kind], cache = (S.policy && S.policy.cache) || store.get('policyCache', {}) || {}, nav = {type: 'nav', label: '정책 동향 화면 열기', view: 'policy'};
      const src = Object.entries(cache).filter(([k, v]) => v && Array.isArray(v.rows) && keys.some(p => (p.endsWith(':') ? k.startsWith(p) : k === p))).map(([, v]) => v);
      if (!src.length) return {ok: false, text: `받아 둔 ${name} 자료가 없습니다. 정책 동향 화면을 한 번 열면 자료를 받습니다.`, cards: [nav]};
      const ends = kind === 'grant' || kind === 'notice', seen = new Set(), td = today(), day = v => ymd8(String(v || '').replace(/\D/g, '')).slice(0, 10), at = Math.min(...src.map(v => Number(v.at) || 0));
      const rows = src.flatMap(v => v.rows).map(r => ({name: String(r.name || ''), org: String(r.org || r.by || ''), due: day(r.due), date: day(r.date), sub: String(r.sub || '')})).filter(r => r.name && !seen.has(r.name) && seen.add(r.name) && crHas(a.query, r.name, r.org, r.sub) && !(ends && r.due && r.due < td))
        .sort((x, y) => (ends ? (x.due || '9').localeCompare(y.due || '9') : 0) || y.date.localeCompare(x.date));
      return {ok: true, text: `받아 둔 ${name} 자료${a.query ? ` 가운데 “${chatCut(a.query, 20)}”에 맞는 것` : ''}: ${rows.length}건${at ? ` (${new Date(at + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' ')} 기준)` : ''}.`, data: {count: rows.length}, cards: [...(rows.length ? [crList(name, rows, chatLim(a.limit, 10, 30), r => ({title: r.name, sub: [r.org, ends ? (r.due ? `마감 ${r.due}` : '마감일 확인 필요') : r.date].filter(Boolean).join(' · '), tone: 'info'}))] : []), nav]};
    },
  });
