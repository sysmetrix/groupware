// GW 비서 · 흐름·보고 > KPI 마감 탭(v1.284, 개인 전체판에서만 보인다). KPI 실적 관리 시스템의 한 달 목록과 우리 부서 결과보고를 견줘 손볼 것만 보인다.
// 문서와 사업은 사람이 이은 것만 인정하고, 값은 KPI의 저장 전 확인 창까지만 가져간다. 저장은 KPI에서 사람이 누른다.
// Fragment of boot() in workcenter.browser.js; assembled by scripts/live-build.mjs.

  const KPI_SITE = 'https://bwyf-kpi.vercel.app';
  const KPI_GROUP = {fill: 'KPI에 넣을 것', link: '연결할 결과보고', reject: '반려된 실적', plan: '계획서가 증빙으로 적힌 것', noev: '값만 있고 증빙이 없는 것', wait: '확인을 기다리는 부서'};
  const KPI_ERR = {
    FORBIDDEN: 'KPI 실적 관리에 로그인되어 있는지, 이 기능을 쓸 수 있는 계정인지 확인해 주세요.',
    OLD: 'KPI 실적 관리 시스템이 아직 이 목록을 보내지 않습니다. KPI 쪽 업데이트가 먼저 필요합니다.',
    MONTH: 'KPI에서 아직 열지 않은 달입니다.', DISABLED: '이 계정에서는 KPI 마감 조회가 꺼져 있습니다.',
    'no-extension': '확장 프로그램이 응답하지 않습니다. 그룹웨어를 새로고침(F5)한 뒤 다시 조회해 주세요.',
  };
  const KPI_SHOW = 8;
  let kpiCtx = null, kpiBound = false;
  function kpiState() {
    if (!kpiCtx || kpiCtx.owner !== currentKey) kpiCtx = {owner: currentKey, month: 0, data: null, docs: null, docsErr: '', docsCut: false, err: '', busy: false, at: 0, base: 0, to: '', sel: '', read: {}, all: false, more: {}, sent: null, said: '', seq: 0};
    return kpiCtx;
  }
  const kpiYm = st => (st.data ? `${st.data.year}-${String(st.data.month).padStart(2, '0')}` : '');
  const kpiMyDept = () => String((typeof GW.context === 'function' && GW.context().deptName) || '');
  // 이은 문서와 '이 달 실적 아님'은 이 브라우저의 계정별 보관함에 달마다 따로 둔다.
  const kpiKeep = (key, st) => { const all = store.get(key, null), v = all && typeof all === 'object' && !Array.isArray(all) ? all : {}; return {all: v, now: v[kpiYm(st)]}; };
  function kpiKeepSet(key, st, value) {
    const {all} = kpiKeep(key, st), next = {...all, [kpiYm(st)]: value};
    for (const old of Object.keys(next).sort().slice(0, -14)) delete next[old];
    if (store.set(key, next)) return true;
    toast('이 브라우저에 저장하지 못했습니다. 저장 공간이나 로그인 상태를 확인해 주세요.');
    return false;
  }
  const kpiLinks = st => { const v = kpiKeep('kpiLinks', st).now; return v && typeof v === 'object' ? v : {}; };
  const kpiSkips = st => { const v = kpiKeep('kpiSkips', st).now; return Array.isArray(v) ? v : []; };
  // 연결할 때 본 '관련' 계획서 번호를 사업과 함께 적어 두면, 다음 달 같은 계획서의 결과보고에서 그 사업을 먼저 보일 수 있다.
  const kpiPlans = () => { const v = store.get('kpiPlans', null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  function kpiLearn(nos, id, on) {
    if (!nos || !nos.length) return;
    const next = {...kpiPlans()};
    for (const no of nos) {
      const left = (Array.isArray(next[no]) ? next[no] : []).filter(x => x !== id);
      delete next[no]; // 다시 넣어 가장 최근 것이 뒤로 가게 한다
      if (on || left.length) next[no] = on ? [...left, id] : left;
    }
    for (const old of Object.keys(next).slice(0, -300)) delete next[old];
    store.set('kpiPlans', next);
  }
  const KPI_WHY = {plan: 'KPI 사업에 적힌 계획서와 같습니다', evidence: '이 달 증빙 칸에 적힌 계획서와 같습니다', mine: '전에 같은 계획서의 결과보고를 연결한 사업입니다'};
  const kpiQueue = st => R.kpiCloseQueue({items: st.data.queue, docs: st.docs, links: kpiLinks(st), skips: kpiSkips(st), myDept: kpiMyDept(), today: today(), deadline: st.data.deadlineDate});
  const kpiPaint = () => { if (S.view === 'kpi') renderMain(); };

  function kpiAsk(month) {
    return new Promise(resolve => {
      const id = 'kc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      let timer, over = false, late = null;
      const done = r => { if (over) return; over = true; clearTimeout(timer); window.removeEventListener('message', on); resolve(r); };
      const on = ev => {
        const m = ev.data;
        if (ev.source !== window || !m || m.bwyfgw !== 'kpi-close-reply' || m.id !== id) return;
        if (m.code === 'no-extension') { late = late || setTimeout(() => done(m), 600); return; } // 연결이 끊긴 옛 다리의 답은 잠시 미룬다
        done(m);
      };
      window.addEventListener('message', on);
      timer = setTimeout(() => done({code: 'UNAVAILABLE'}), 25000);
      window.postMessage({bwyfgw: 'kpi-close-queue', id, month: month || null}, window.location.origin);
    });
  }
  // 입력이 열려 있는 달은 오늘까지 본다(마감 뒤에 결재된 늦은 결과보고). 잠긴 달은 마감일까지만 본다.
  const kpiDocsTo = data => { const limit = String(data.deadlineDate || today()); return data.locked && limit < today() ? limit : today(); };
  async function kpiDocs(data) {
    const from = `${data.year}${String(data.month).padStart(2, '0')}01`, to = kpiDocsTo(data).replace(/-/g, '');
    const docs = [], seen = new Set();
    for (let page = 1; page <= 5; page++) {
      const r = await GW.deptDocs({from, to, page});
      for (const d of r.docs || []) if (!seen.has(d.id)) { seen.add(d.id); docs.push(d); }
      if (page * (r.size || 1000) >= (r.total || 0)) return {docs, cut: false};
    }
    return {docs, cut: true};
  }
  async function kpiLoad(month) {
    const st = kpiState(), seq = ++st.seq, mine = () => kpiCtx === st && st.seq === seq && currentKey === st.owner && (typeof getUserKey !== 'function' || getUserKey() === st.owner);
    if (month && month !== st.month) { st.month = month; st.data = null; st.docs = null; st.sel = ''; st.read = {}; st.sent = null; st.said = ''; }
    st.busy = true; st.err = '';
    kpiPaint();
    const asked = st.month, r = await kpiAsk(asked);
    if (!mine()) return;
    if (!r.data) { st.busy = false; st.err = KPI_ERR[r.code] || 'KPI 목록을 조회하지 못했습니다. 잠시 뒤 다시 조회해 주세요.'; kpiPaint(); return; }
    st.data = r.data; st.month = r.data.month;
    if (!asked) st.base = r.data.month; // 달을 정하지 않고 물었을 때 KPI가 고른 '이번에 마감할 달'
    try { const d = await kpiDocs(r.data); if (!mine()) return; st.docs = d.docs; st.docsCut = d.cut; st.docsErr = ''; }
    catch (e) { if (!mine()) return; st.docs = null; st.docsErr = '부서문서함을 조회하지 못해 결과보고는 빠져 있습니다.'; logError('kpi.docs', String((e && e.message) || e).slice(0, 80)); }
    st.busy = false; st.at = Date.now();
    kpiSentCheck(st);
    const q = kpiQueue(st);
    kpiPick(st, q.rows.some(x => x.key === st.sel) ? st.sel : (q.rows[0] || {}).key || '');
  }
  // 홈의 한 줄은 이번에 마감할 달을 문서까지 온전히 읽었을 때만 고친다(지난달을 보거나 조회가 실패했다고 줄어들지 않게).
  function kpiSumSave(st) {
    if (!st.data || !st.docs || st.docsCut || st.data.month !== st.base) return;
    const n = kpiQueue(st).groups.filter(g => ['fill', 'link', 'reject', 'plan'].includes(g.kind)).reduce((a, g) => a + g.rows.length, 0);
    store.set('kpiSum', {ym: kpiYm(st), n, deadline: st.data.deadlineDate, at: st.at});
  }
  // KPI 창에 다녀온 뒤: 저장됐는지는 KPI에서 다시 읽은 값으로만 말한다.
  function kpiSentCheck(st) {
    const s = st.sent, x = s && st.data.queue.find(i => i.id === s.id);
    st.said = '';
    if (!x) { st.sent = null; return; }
    const c = R.kpiSavedCheck(s, x), v = x.value === null ? '없습니다' : `${x.value.toLocaleString('ko-KR')}${x.unit}입니다`;
    if (!c.evidence && !c.value) { st.said = `'${x.name}'은(는) KPI에서 달라진 것이 없습니다. 아직 저장되지 않았습니다.`; return; }
    if (c.all) st.sent = null;
    st.said = !c.all ? `'${x.name}'의 실적은 바뀌었지만 증빙 번호는 아직 저장되지 않았습니다.` : `'${x.name}'의 ${[c.evidence ? '증빙' : '', c.value ? '실적' : ''].filter(Boolean).join('과 ')}이 KPI에 저장된 것을 확인했습니다. 지금 실적은 ${v}.`;
  }
  function kpiEnsure() {
    if (!kpiBound) {
      kpiBound = true;
      const back = () => { const st = kpiState(); if (!document.hidden && S.view === 'kpi' && st.sent && !st.busy && Date.now() - st.sent.at > 1500) kpiLoad(); };
      const opt = typeof bootListenerOptions === 'function' ? bootListenerOptions() : undefined;
      document.addEventListener('visibilitychange', back, opt); window.addEventListener('focus', back, opt);
    }
    const st = kpiState();
    if (!st.data && !st.busy && !st.err) kpiLoad();
  }

  // 고른 줄의 문서 본문을 읽는다(검색 색인이라 열람 기록이 남지 않는다).
  function kpiPick(st, key) {
    st.sel = key; st.all = false;
    kpiSumSave(st);
    const row = st.data && kpiQueue(st).rows.find(x => x.key === key);
    for (const no of row ? (row.doc ? [row.doc.no] : row.nos || []) : []) kpiRead(st, no);
    kpiPaint();
  }
  async function kpiRead(st, no) {
    if (st.read[no] && !st.read[no].err) return;
    const doc = (st.docs || []).find(d => d.no === no), year = doc ? +String(doc.date).slice(0, 4) : 0, when = d => +String(d || '').slice(5, 7) || 0, box = st.read[no] = {busy: true};
    let got = null;
    try { got = await GW.docPreview({docNo: no, exactFallback: true, ...(year ? {year} : {})}); } catch {}
    if (kpiCtx !== st || st.read[no] !== box) return;
    st.read[no] = got && got.found && got.docNo === no ? {title: got.title, date: String(got.date || '').slice(0, 10), url: got.url || (doc && doc.url) || '', text: String(got.text || ''), refs: R.kpiRelatedNos(got.text).filter(x => x !== no), ...R.kpiDocMonths(got.text, year || +String(got.date || '').slice(0, 4) || st.data.year, when(doc ? doc.date : got.date))} : {err: true, title: doc ? doc.title : '', url: (doc && doc.url) || ''};
    kpiPaint();
  }

  const kpiDay = iso => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? `${+m[1]}월 ${+m[2]}일` : ''; };
  const kpiValue = x => (x.value === null ? '없음' : `${x.value.toLocaleString('ko-KR')}${x.unit ? ' ' + x.unit : ''}`);
  function kpiMonthNote(st, r) {
    const ym = kpiYm(st), name = k => `${+k.slice(5)}월`;
    if (r.busy) return '본문을 읽고 있습니다.';
    if (r.err) return '본문을 읽지 못했습니다. 원문에서 실적월을 확인해 주세요.';
    if (!r.months.length) return '본문에서 일시나 기간을 찾지 못했습니다. 실적월을 직접 확인해 주세요.';
    if (!r.months.includes(ym)) return `${r.months.map(name).join(', ')} 실적으로 보입니다. 본문: ${r.line}`;
    return r.months.length > 1 ? `여러 달에 걸친 실적입니다(${r.months.map(name).join(', ')}). 본문: ${r.line}` : `${name(ym)} 실적입니다. 본문: ${r.line}`;
  }
  const kpiOff = (st, r) => !!(r && !r.busy && !r.err && r.months.length && !r.months.includes(kpiYm(st)));
  const kpiOpenBtn = (r, no) => (r && r.url ? `<button type="button" class="btn sm" data-act="rpOpenDoc" data-url="${esc(r.url)}" data-title="${esc(r.title || no)}">원문 열기</button>` : '');

  function kpiDocPane(st, doc) {
    const r = st.read[doc.no] || {busy: true}, own = st.data.queue.filter(x => x.deptName === kpiMyDept()), items = own.filter(x => !x.notApplicable && !['확인완료', '확인요청'].includes(x.status));
    // '관련' 번호로 확인된 사업이 있으면 그것만 먼저 보이고, 없을 때만 제목이 가까운 순으로 보인다.
    const why = R.kpiPlanMatches(r.refs || [], own, kpiPlans()), all = R.kpiCandidates(doc, items), list = [...all.filter(x => why.has(x.item.id)), ...all.filter(x => !why.has(x.item.id))];
    const sure = list.filter(x => why.has(x.item.id)), near = sure.length ? sure : list.filter(x => x.near > 0).slice(0, 5), shown = st.all ? list : near;
    const closed = own.filter(x => why.has(x.id) && !items.includes(x));
    const rows = shown.map(({item: x}) => `<li><div><b>${esc(x.name)}</b><small>${esc([x.indicator + ' ' + x.indicatorName, '단위 ' + (x.unit || '없음'), '지금 ' + kpiValue(x)].join(' · '))}</small>${why.has(x.id) ? `<small class="why">${esc(`${KPI_WHY[why.get(x.id).by]} · ${why.get(x.id).no}`)}</small>` : ''}</div><button type="button" class="btn sm" data-act="kpiLink" data-v="${esc(x.id)}" data-no="${esc(doc.no)}" aria-label="${esc(x.name)}에 연결">연결</button></li>`).join('');
    return `<h2>${esc(doc.title)}</h2><p class="muted">${esc([doc.no, kpiDay(doc.date), doc.who].filter(Boolean).join(' · '))}</p>
      <p class="kc-say${kpiOff(st, r) ? ' warn' : ''}">${esc(kpiMonthNote(st, r))}</p>
      ${r.text ? `<pre class="kc-body" tabindex="0" aria-label="문서 본문">${esc(r.text.slice(0, 4000))}</pre>` : ''}
      <h3>어느 사업의 실적인가요?</h3>
      ${closed.length ? `<p class="kc-say">${esc(`같은 계획서의 사업 중 ${closed.map(x => `'${x.name}'(${x.notApplicable ? '해당 없음' : x.status})`).join(', ')}은(는) 지금 고칠 수 없어 아래에 없습니다.`)}</p>` : ''}
      ${rows ? `<ul class="kc-pick">${rows}</ul>` : `<p class="muted">${items.length ? '제목으로 짐작할 수 있는 사업이 없습니다. 전체에서 골라 주세요.' : '이 달에 연결할 수 있는 우리 부서 사업이 없습니다.'}</p>`}
      <div class="acts">${list.length > near.length ? `<button type="button" class="btn sm ghost" data-act="kpiAll">${st.all ? '먼저 볼 것만 보기' : `우리 부서 사업 ${list.length}개 모두 보기`}</button>` : ''}<button type="button" class="btn sm ghost" data-act="kpiSkip" data-v="${esc(doc.id)}">이 달 KPI 실적 아님</button>${kpiOpenBtn({...r, url: r.url || doc.url}, doc.no)}</div>`;
  }
  function kpiItemPane(st, row) {
    const x = row.item, ind = (st.data.indicators || []).find(i => i.code === x.indicator) || {}, linked = kpiLinks(st)[x.id] || [], had = R.kpiEvidenceNos(x.evidenceNumber);
    const docs = row.nos.map(no => { const r = st.read[no] || {busy: true}; return `<li><div><b>${esc(r.title || no)}</b><small>${esc(no)}${had.includes(no) ? ' · KPI에 등록됨' : ''}</small><small class="${kpiOff(st, r) ? 'warn' : ''}">${esc(kpiMonthNote(st, r))}</small></div>${kpiOpenBtn(r, no)}${linked.includes(no) ? `<button type="button" class="btn sm ghost" data-act="kpiUnlink" data-v="${esc(x.id)}" data-no="${esc(no)}">연결 해제</button>` : ''}</li>`; }).join('');
    const open = `<button type="button" class="btn sm" data-act="kpiOpen" data-v="${esc(x.id)}">KPI에서 이 칸 열기</button>`;
    const head = `<h2>${esc(x.name)}</h2><p class="muted">${esc([x.deptName, x.indicator + ' ' + x.indicatorName].join(' · '))}</p>`;
    const now = `<dl class="kc-dl"><dt>지금 실적</dt><dd>${esc(kpiValue(x))} · ${esc(x.status)}</dd><dt>지금 증빙</dt><dd>${esc(x.evidenceNumber || '없음')}</dd>${x.rejectReason ? `<dt>반려 사유</dt><dd>${esc(x.rejectReason)}</dd>` : ''}${ind.formula ? `<dt>산식</dt><dd>${esc(ind.formula)}</dd>` : ''}`;
    const list = docs ? `<h3>증빙 문서</h3><ul class="kc-pick">${docs}</ul>` : '';
    if (row.kind !== 'fill') return `${head}${now}</dl>${list}${row.kind === 'plan' ? '<p class="kc-say warn">증빙으로 적힌 문서가 계획서입니다. 결과보고 번호로 바꿔 주세요.</p>' : row.kind === 'noev' ? '<p class="kc-say">결과보고를 왼쪽 목록에서 골라 이 사업에 연결하면 증빙 번호를 채울 수 있습니다.</p>' : ''}<div class="acts">${open}</div>`;
    const sg = R.kpiSuggest(x, row.nos.length), ready = !row.odd && !!R.kpiFillUrl(KPI_SITE, x.href, {value: sg.value, nos: row.nos});
    return `${head}${now}<dt>넣을 실적</dt><dd>${sg.value === null ? '' : `<b>${esc(String(sg.value))} ${esc(x.unit)}</b> · `}${esc(sg.why)}</dd><dt>넣을 증빙</dt><dd>${esc(row.nos.join(', '))}${row.drop.length ? `<br><small class="muted">계획서 ${esc(row.drop.join(', '))}은(는) 빼고 넘깁니다.</small>` : ''}</dd></dl>${list}
      <div class="acts">${ready ? `<button type="button" class="btn primary" data-act="kpiFill" data-v="${esc(x.id)}">KPI 칸에 채워 열기</button><span class="muted">KPI에서 확인하고 저장을 눌러야 저장됩니다.</span>` : `<span class="muted">${row.odd ? '지금 증빙에 문서 번호로 읽지 못한 표기가 있어 채우지 않습니다. KPI에서 직접 고쳐 주세요.' : row.nos.length > 4 ? '증빙 번호는 네 개까지 넘길 수 있습니다. 나머지는 KPI에서 직접 적어 주세요.' : '이 지표는 값을 넘길 수 없습니다. KPI에서 직접 적어 주세요.'}</span>${open}`}</div>`;
  }
  function kpiWaitPane(st, row) {
    const list = st.data.queue.filter(x => x.dept === row.dept && x.status === '확인요청');
    return `<h2>${esc(row.deptName)}</h2><p class="muted">확인을 기다리는 실적 ${row.n}건${row.days === null ? '' : ` · 가장 오래된 것 ${row.days}일째`}</p>
      <ul class="kc-pick">${list.slice(0, 40).map(x => `<li><div><b>${esc(x.name)}</b><small>${esc([x.indicator + ' ' + x.indicatorName, kpiValue(x), x.evidenceNumber || '증빙 없음', x.submittedAt ? kpiDay(x.submittedAt) + ' 요청' : ''].filter(Boolean).join(' · '))}</small></div></li>`).join('')}</ul>
      ${list.length > 40 ? `<p class="muted">외 ${list.length - 40}건</p>` : ''}<div class="acts"><button type="button" class="btn primary" data-act="kpiOpen" data-v="confirm">KPI 실적 확인 열기</button></div>`;
  }

  function kpiRowHtml(st, row) {
    const x = row.item, d = row.doc;
    const [t, s] = d ? [d.title, [kpiDay(d.date), d.who].filter(Boolean).join(' · ')] : row.kind === 'wait' ? [row.deptName, `${row.n}건${row.days === null ? '' : ` · 최장 ${row.days}일째`}`]
      : [x.name, [x.deptName === kpiMyDept() ? '' : x.deptName, x.indicatorName, row.kind === 'fill' ? `문서 ${row.nos.length}건` : kpiValue(x)].filter(Boolean).join(' · ')];
    return `<button type="button" class="kc-row" data-act="kpiSel" data-v="${esc(row.key)}" aria-current="${row.key === st.sel}"><b>${esc(t)}</b><small>${esc(s)}</small></button>`;
  }
  function kpiGroupHtml(st, g) {
    const sel = g.rows.findIndex(r => r.key === st.sel), all = st.more[g.kind] || sel >= KPI_SHOW, rows = all ? g.rows : g.rows.slice(0, KPI_SHOW);
    return `<section aria-label="${KPI_GROUP[g.kind]}"><h3>${KPI_GROUP[g.kind]} <span class="muted">${g.rows.length}${g.kind === 'wait' ? '곳' : '건'}</span></h3>${rows.map(r => kpiRowHtml(st, r)).join('')}${g.rows.length > rows.length ? `<button type="button" class="btn sm ghost" data-act="kpiMore" data-v="${g.kind}">${g.rows.length - rows.length}건 더 보기</button>` : ''}</section>`;
  }
  function kpiDeptHtml(q) {
    return `<details class="kc-dept"><summary>부서별 진행</summary><div class="kc-scroll"><table><thead><tr><th scope="col">부서</th><th scope="col">미입력</th><th scope="col">입력</th><th scope="col">확인 대기</th><th scope="col">반려</th><th scope="col">끝남</th><th scope="col">전체</th></tr></thead><tbody>${q.depts.map(d => `<tr><th scope="row">${esc(d.name)}</th>${[d.empty, d.entered, d.wait, d.reject, d.done, d.total].map(n => `<td>${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  }
  function vKpi() {
    const st = kpiState(), d = st.data, reload = `<button type="button" class="btn sm" data-act="kpiReload"${st.busy ? ' disabled' : ''}>${st.busy ? '조회 중…' : '다시 조회'}</button>`;
    if (!d) return pgh('흐름·보고') + (st.err ? `<div class="empty"><b>KPI 목록을 보이지 못했습니다</b>${esc(st.err)}<div class="acts" style="justify-content:center">${reload}<button type="button" class="btn sm" data-act="kpiOpen" data-v="home">KPI 열기</button></div></div>` : '<p class="muted" role="status">KPI 실적과 결과보고를 조회하고 있습니다.</p>');
    const q = kpiQueue(st), row = q.rows.find(x => x.key === st.sel), months = [d.month - 2, d.month - 1, d.month, d.month + 1].filter(m => m >= 1 && m <= d.maxMonth).slice(-3);
    const left = q.left === null ? '' : q.left < 0 ? `마감 ${kpiDay(d.deadlineDate)} 지남` : q.left === 0 ? '오늘 마감' : `마감 ${kpiDay(d.deadlineDate)}, ${q.left}일 남음`;
    const notes = [st.err, st.docsErr, st.docsCut ? '부서문서함 문서가 많아 최근 5,000건까지만 봤습니다.' : '', q.known ? '' : `KPI에 '${kpiMyDept() || '부서 미확인'}'과 이름이 같은 부서가 없어 결과보고를 연결할 수 없습니다.`, d.locked ? '이 달은 KPI 입력이 잠겨 있습니다.' : '', st.said].filter(Boolean);
    return pgh('흐름·보고') + `<div class="kc-bar">${segBar('실적월', 'kpiMonth', months.map(m => [String(m), `${m}월분`]), String(d.month))}<span class="muted">${esc([left, typeof reportCollectedAt === 'function' ? reportCollectedAt(st.at) + ' 기준' : '', st.docs ? `결과보고는 ${d.month}월 1일~${kpiDay(kpiDocsTo(d))}` : ''].filter(Boolean).join(' · '))}</span>${reload}</div>
      ${notes.map(n => `<p class="kc-say" role="status">${esc(n)}</p>`).join('')}
      ${q.rows.length ? `<div class="kc"><div class="kc-list">${q.groups.map(g => kpiGroupHtml(st, g)).join('')}</div><div class="kc-pane" id="kcPane">${!row ? '<p class="muted">왼쪽에서 볼 것을 골라 주세요.</p>' : row.doc ? kpiDocPane(st, row.doc) : row.kind === 'wait' ? kpiWaitPane(st, row) : kpiItemPane(st, row)}</div></div>`
        : `<div class="empty"><b>${q.docsRead ? '손볼 것이 없습니다' : 'KPI 쪽에는 손볼 것이 없습니다'}</b>${q.docsRead ? '새 결과보고가 결재되면 여기에 나타납니다.' : '결과보고는 확인하지 못했습니다.'}</div>`}
      ${kpiDeptHtml(q)}<div class="acts kc-more">${kpiSkips(st).length ? `<button type="button" class="btn sm ghost" data-act="kpiSkipReset">뺀 결과보고 ${kpiSkips(st).length}건 되돌리기</button>` : ''}<button type="button" class="btn sm ghost" data-act="openKpiReview">예산·경영평가 검토함 열기</button></div>`;
  }

  const kpiItem = id => { const st = kpiState(); return st.data && st.data.queue.find(x => x.id === id); };
  HOME_ACTS.kpiReload = () => { kpiLoad(); };
  HOME_ACTS.kpiMonth = (el, v) => { kpiLoad(+v); };
  HOME_ACTS.kpiSel = (el, v) => {
    kpiPick(kpiState(), v);
    // 좁은 창에서는 근거가 목록 위에 있어, 누른 뒤 그 자리로 올려 준다.
    const p = $('#kcPane'), l = p && p.parentElement.querySelector('.kc-list');
    if (l && p.getBoundingClientRect().bottom <= l.getBoundingClientRect().top + 1) p.scrollIntoView({block: 'start'});
  };
  HOME_ACTS.kpiAll = () => { const st = kpiState(); st.all = !st.all; kpiPaint(); };
  HOME_ACTS.kpiMore = (el, v) => { kpiState().more[v] = true; kpiPaint(); };
  HOME_ACTS.kpiOpen = (el, v) => {
    const x = kpiItem(v), path = v === 'confirm' ? '/confirm' : x ? x.href : '/', url = new URL(path, KPI_SITE);
    if (url.origin === KPI_SITE) window.open(url.href, '_blank', 'noopener');
  };
  HOME_ACTS.kpiLink = async (el, v) => {
    const st = kpiState(), no = String(el.dataset.no || ''), x = kpiItem(v), r = st.read[no], ym = kpiYm(st);
    if (!x || !no) return;
    if (!r || r.busy) { toast('본문을 읽고 있습니다. 실적월을 확인한 뒤 연결해 주세요.'); return; }
    if (kpiOff(st, r) && !(await cAct(el, '다른 달 실적일 수 있습니다', `${kpiMonthNote(st, r)} 그래도 ${st.data.month}월분에 연결할까요?`, '연결'))) return;
    if (kpiCtx !== st || kpiYm(st) !== ym) return;
    const links = kpiLinks(st);
    if (!kpiKeepSet('kpiLinks', st, {...links, [x.id]: [...new Set([...(links[x.id] || []), no])]})) return;
    kpiLearn(r.refs, x.id, true);
    kpiPick(st, 'i:' + x.id);
  };
  HOME_ACTS.kpiUnlink = (el, v) => {
    const st = kpiState(), no = String(el.dataset.no || ''), links = {...kpiLinks(st)}, left = (links[v] || []).filter(n => n !== no);
    if (left.length) links[v] = left; else delete links[v];
    if (!kpiKeepSet('kpiLinks', st, links)) return;
    kpiLearn((st.read[no] || {}).refs, v, false);
    kpiPick(st, left.length ? 'i:' + v : ((kpiQueue(st).rows.find(r => r.doc && r.doc.no === no) || {}).key || ''));
  };
  HOME_ACTS.kpiSkip = (el, v) => {
    const st = kpiState(), rows = kpiQueue(st).rows, i = rows.findIndex(r => r.key === 'd:' + v), next = rows[i + 1] || rows[i - 1];
    if (!kpiKeepSet('kpiSkips', st, [...new Set([...kpiSkips(st), v])])) return;
    kpiPick(st, next ? next.key : '');
    toast(`${st.data.month}월분 목록에서 뺐습니다. 아래 [뺀 결과보고 되돌리기]로 다시 볼 수 있습니다.`);
  };
  HOME_ACTS.kpiSkipReset = () => { const st = kpiState(); if (kpiKeepSet('kpiSkips', st, [])) kpiPick(st, st.sel); };
  HOME_ACTS.kpiFill = (el, v) => {
    const st = kpiState(), row = kpiQueue(st).rows.find(r => r.kind === 'fill' && r.item.id === v);
    if (!row) return;
    const value = R.kpiSuggest(row.item, row.nos.length).value, url = row.odd ? '' : R.kpiFillUrl(KPI_SITE, row.item.href, {value, nos: row.nos});
    if (!url) return;
    st.sent = {id: v, nos: row.nos, hadNos: R.kpiEvidenceNos(row.item.evidenceNumber), value: row.item.value, at: Date.now()};
    st.said = 'KPI 창에서 확인하고 저장한 뒤 이 화면으로 돌아오면 저장됐는지 다시 확인합니다.';
    window.open(url, '_blank', 'noopener');
    kpiPaint();
  };
  if (typeof NAV_AT === 'object') NAV_AT.kpi = {at: () => { const st = kpiState(); return `${st.month}|${st.sel}`; }, put: v => { const [m, ...k] = String(v || '').split('|'), st = kpiState(); if (+m && +m !== st.month) { st.seq++; st.busy = false; st.sent = null; st.said = ''; st.month = +m; st.data = null; st.docs = null; st.read = {}; st.err = ''; } st.sel = k.join('|'); }, then: () => { kpiEnsure(); }};
