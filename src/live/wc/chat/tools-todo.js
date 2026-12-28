// GW 비서 · 대화 도구: 내 할 일 조회, 예상 집행률 (v1.17). 읽기 전용(쓰기는 add_todo와 화면 버튼만).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  if (typeof chatRegisterTool === 'function') {
    chatRegisterTool({
      name: 'list_todos', label: '내 할 일 보기', kind: 'read',
      description: '내 할 일(그룹웨어 개인 ToDo) 목록. scope: open(진행 중) | due(오늘·기한 경과) | week(7일 안) | important | plan(예산 계획) | done(완료 업무). kind: 업무 종류(보고서·계획서·구매·지급·제작·요청·제출·회의), biz: 사업·과업명 일부로 좁힌다.',
      params: {type: 'object', properties: {scope: {type: 'string', enum: ['open', 'due', 'week', 'important', 'plan', 'done']}, kind: {type: 'string', enum: ['보고서', '계획서', '구매', '지급', '제작', '요청', '제출', '회의']}, biz: {type: 'string'}}},
      run: async a => {
        if (typeof todoLoad !== 'function' || !todoGwOk()) return {ok: false, text: '그룹웨어 ToDo에 연결하지 못했습니다.'};
        if (!TD.list || Date.now() - TD.lastLoad > 60000) await todoLoad({force: true, sweep: false});
        if (!TD.list) return {ok: false, text: '그룹웨어 ToDo를 조회하지 못했습니다' + (TD.err ? `: ${TD.err}` : '.')};
        const scope = ['open', 'due', 'week', 'important', 'plan', 'done'].includes(a.scope) ? a.scope : 'open', t0 = today();
        const pick = {open: t => !t.done, due: t => !t.done && t.due && t.due <= t0, week: t => !t.done && t.due && R.dday(t.due) <= 7, important: t => !t.done && t.important, plan: t => !t.done && t.meta && t.meta.b && t.meta.b.c, done: t => t.done && t.doneDate && R.dday(t.doneDate) >= -7}[scope];
        const kindWant = R.TD_KINDS.includes(a.kind) ? a.kind : '', bizWant = R.tdBizKey(a.biz || '');
        const list = R.tdSort(TD.list.filter(pick).filter(t => (!kindWant || t.kind === kindWant) && (!bizWant || R.tdBizKey(t.biz).includes(bizWant))));
        const s = R.tdSummary(TD.list);
        const sub = [kindWant, bizWant ? `‘${String(a.biz).trim().slice(0, 20)}’` : ''].filter(Boolean).join(' · ');
        const label = (sub ? sub + ' ' : '') + {open: '진행 중인 내 할 일', due: '오늘까지인 내 할 일', week: '7일 안에 기한인 내 할 일', important: '중요한 내 할 일', plan: '예산 집행 계획', done: '최근 7일에 완료한 할 일'}[scope];
        const line = t => `${t.important ? '★ ' : ''}${t.title}${t.due ? ` (${t.due.slice(5).replace('-', '/')} · ${R.dday(t.due) < 0 ? -R.dday(t.due) + '일 경과' : R.dday(t.due) === 0 ? '오늘' : 'D-' + R.dday(t.due)})` : ''}${t.meta && t.meta.b && t.meta.b.c ? ` · ${t.meta.b.n || ''} ${won(t.meta.b.a)}원` : ''}`;
        const text = list.length ? `${label} ${list.length}건입니다.${scope === 'open' ? ` (기한 경과 ${s.late} · 오늘 ${s.today} · 중요 ${s.important})` : ''}\n${list.slice(0, 10).map((t, i) => `${i + 1}. ${line(t)}`).join('\n')}${list.length > 10 ? `\n외 ${list.length - 10}건` : ''}` : `${label}이 없습니다.`;
        return {ok: true, text, llm: text, data: {count: list.length, items: list.slice(0, 10).map(t => ({title: t.title, kind: t.kind || undefined, biz: t.biz || undefined, due: t.due, important: t.important, done: t.done}))}, cards: [{type: 'nav', label: '내 할 일 열기', view: 'mytodo'}, ...(scope === 'due' && list.length ? [{type: 'nav', label: '퇴근 전 마무리 열기', view: 'mytodo', v: 'wrap'}] : [])]};
      },
    });
    chatRegisterTool({
      name: 'budget_forecast', label: '예상 집행률', kind: 'read',
      description: '집행 계획과 예상 집행률을 예산 화면에서 직접 확인하도록 안내한다.',
      params: {type: 'object', properties: {project: {type: 'string'}}},
      run: async () => ({ok: false, text: '회계마감 이후 계획이나 확인되지 않은 결의가 예상에 포함될 수 있어 대화에서 예상치를 확정하지 않습니다. 예산 화면에서 사업과 계획·결의 내역을 직접 확인해 주세요.', cards: [{type: 'nav', label: '예산 집행 열기', view: 'budget'}]}),
    });
  }
