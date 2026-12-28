// GW 비서 · 할 일 관계자(v1.255): 결재선처럼 이 일을 확인할 사람을 순서대로 넣고 한 사람씩 확인 표시를 한다.
// 넣고 빼는 것은 [저장]할 때, 이어보기에서 누르는 확인 표시는 바로 그룹웨어 ToDo에 남는다. 결재라인은 로그인한 사람의 것을 읽는다(GW.approvalLines).
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const todoPpWho = p => `${p.name}${p.duty ? ' ' + p.duty : ''}`;
  const todoPpAt = at => (at ? `${at.slice(0, 10) === today() ? '' : todoMd(at.slice(0, 10)) + ' '}${at.slice(11)}` : '');
  const todoPpMeta = () => (TD.sel === 'new' ? (TD.draft && TD.draft.meta) || {} : TD.edMeta || (todoFind(TD.sel) || {}).meta || {});
  function todoPeopleHtml(t, {ro = false} = {}) {
    const l = R.tdPeople(ro ? t.meta : todoPpMeta()), cur = l.findIndex(p => !p.at); if (ro && !l.length) return '';
    const rows = l.map((p, i) => `<li class="${p.at ? 'ok' : i === cur ? 'cur' : ''}"><label><input class="ck" type="checkbox" data-act="tdPpSet" data-i="${i}" ${p.at ? 'checked' : ''} ${ro ? 'disabled' : ''}><b>${esc(todoPpWho(p))}</b><small>${esc(p.at ? todoPpAt(p.at) + ' 확인' : i === cur ? '지금 차례' : '다음')}</small></label>${ro ? '' : `<button type="button" class="btn sm ghost icon" data-act="tdPpDel" data-i="${i}" aria-label="${esc(todoPpWho(p) + ' 빼기')}">${ic('x')}</button>`}</li>`).join('');
    return `<div class="td-lk-h"><h3>관계자${l.length ? ` <span class="muted">${l.filter(p => p.at).length}/${l.length} 확인</span>` : ''}</h3>${ro || l.length >= R.TD_MAX_PP ? '' : `<button type="button" class="btn sm ghost" data-act="tdPpLine">${ic('plus')}내 결재라인 넣기</button>`}</div>${rows ? `<ol class="td-pp">${rows}</ol>` : ''}${ro || l.length >= R.TD_MAX_PP ? '' : `<div class="bar"><label for="tdePerson" class="vh">관계자 추가</label><input class="inp grow" id="tdePerson" placeholder="이름과 직위를 쓰고 Enter (예: 홍길동 팀장)" maxlength="120" autocomplete="off"><button type="button" class="btn sm" data-act="tdPpAdd">추가</button></div>`}${ro ? '' : '<p class="muted td-hint">확인 표시는 내 할 일에만 남고 그분들께 알림이 가지 않습니다.</p>'}`;
  }
  const todoPeoplePaint = () => { const box = $('#tdePp'); if (box) box.innerHTML = todoPeopleHtml(TD.sel === 'new' ? TD.draft : todoFind(TD.sel)); };
  function todoSetPeople(fn) {
    if (TD.sel === 'new') { const d = {...(TD.draft || {meta: {}}), ...todoDraftFromEditor()}; d.meta = {...(d.meta || {}), pp: fn((d.meta && d.meta.pp) || [])}; TD.draft = d; }
    else { const t = todoFind(TD.sel); if (!t) return false; const m = TD.edMeta || t.meta || {}; TD.edMeta = {...m, pp: fn(m.pp || [])}; }
    TD.dirty = true; todoPeoplePaint(); return true;
  }
  /** 입력 칸에 쓴 이름을 넣는다. 저장할 때도 불러, 추가를 누르지 않은 이름이 사라지지 않게 한다. */
  function todoPeopleTake() { const i = $('#tdePerson'), v = i ? i.value.trim() : ''; if (!v) return false; let r = null; todoSetPeople(pp => (r = R.tdPeopleAdd(pp, v)).pp); if (r && r.skipped) toast(`이미 있거나 ${R.TD_MAX_PP}명을 넘어 넣지 않은 사람이 ${r.skipped}명 있습니다.`); return true; }
  HOME_ACTS.tdPpAdd = () => { todoPeopleTake(); $('#tdePerson')?.focus(); };
  HOME_ACTS.tdPpDel = el => { const i = Number(el.dataset.i); todoSetPeople(pp => pp.filter((_, n) => n !== i)); ($('#tdePerson') || $('#tdePp button'))?.focus(); };
  HOME_ACTS.tdPpSet = el => { const i = Number(el.dataset.i), on = el.checked; todoSetPeople(pp => R.tdPeopleCheck(pp, i, on)); $(`#tdePp [data-act="tdPpSet"][data-i="${i}"]`)?.focus(); };
  HOME_ACTS.tdPpLine = async el => {
    const owner = currentKey, sel = TD.sel, me = (S.raw && S.raw.principal && S.raw.principal.name) || ''; el.disabled = true; let lines = null;
    try { lines = typeof GW.approvalLines === 'function' ? await GW.approvalLines() : null; } catch (e) { logError('todo.people', e.message); }
    if (currentKey !== owner || TD.sel !== sel || !$('#tdePp')) return;
    const line = (lines || []).find(l => (l.members || []).some(m => m.name && m.name !== me)); if (!line) { el.disabled = false; toast('그룹웨어에서 내 결재라인을 읽지 못했습니다. 이름을 직접 넣어 주세요.'); return; }
    let r = null; todoSetPeople(pp => (r = R.tdPeopleAdd(pp, line.members.filter(m => m.name && m.name !== me).map(m => `${m.name} ${m.duty || m.position || ''}`).join(','))).pp); toast(r.added ? `“${line.name}” 결재라인의 ${r.added}명을 넣었습니다. [저장]을 누르면 남습니다.` : '이미 모두 들어 있습니다.'); $('#tdePerson')?.focus();
  };
  /** 이어보기에서 바로 확인 표시를 바꾼다. */
  let todoPpBusy = '';
  HOME_ACTS.tdPpQuick = async el => {
    const id = el.dataset.id, i = Number(el.dataset.i), t = todoFind(id), p = t && R.tdPeople(t.meta)[i]; if (!p || t.readonly || todoPpBusy) return;
    if (TD.sel === id && TD.dirty) { toast('열어 둔 할 일을 먼저 저장해 주세요.'); return; }
    todoPpBusy = id; el.classList.add('busy'); let r;
    try { r = await todoSave(id, {memo: t.memo, meta: {...t.meta, pp: R.tdPeopleCheck(t.meta.pp, i, !p.at)}}); } finally { todoPpBusy = ''; }
    if (S.view === 'mytodo' && TD.view === 'chain' && $('#tdList')) { htmlSet($('#tdList'), todoListHtml()); $(`#tdList [data-act="tdPpQuick"][data-id="${CSS.escape(id)}"][data-i="${i}"]`)?.focus({preventScroll: true}); }
    const now = todoFind(id), q = now && R.tdPeople(now.meta)[i], kept = !!q && q.name === p.name && !!q.at === !p.at; // 다시 읽은 목록에 남았을 때만 했다고 말한다
    toast(!r || !r.ok ? (r && r.text) || '저장하지 못했습니다.' : kept ? `${todoPpWho(p)} 확인 표시를 ${p.at ? '풀었습니다' : '했습니다'}.` : '저장했지만 확인 표시가 남았는지 확인하지 못했습니다. 할 일을 새로 조회해 확인해 주세요.');
  };
