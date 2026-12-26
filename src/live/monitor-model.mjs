// GW 비서 · 업무 흐름 지도(v1.250)의 계산. 순수 함수: DOM·저장소·네트워크 없음.
// 그룹웨어에서 읽은 일을 한 건씩 모아 '들어온 곳 → 비서 담당 → 지금 상태 → 누구 차례' 네 단의 노드와 연결로 바꾼다.
// 약속: 한 건은 한 번만 세고(열쇠로 겹침 제거), 앞 세 단의 합은 늘 같다. 읽지 못한 곳은 0건이 아니라 '확인 불가'다.
import {approvalStatus, dayNumber} from './briefing.mjs';
import {TEAM_AGENTS} from './agent-team.mjs';

export const MON_DONE_DAYS = 7;
/** 들어온 곳. agent: 살피는 비서 담당(TEAM_AGENTS). */
export const MON_SRC = [
  {id: 'doc', label: '결재·공문', agent: 'docs'}, {id: 'mail', label: '메일', agent: 'docs'}, {id: 'notice', label: '공지', agent: 'docs'},
  {id: 'att', label: '근태·휴가', agent: 'people'}, {id: 'res', label: '자원 예약', agent: 'schedule'}, {id: 'money', label: '지출 증빙', agent: 'money'}, {id: 'todo', label: '개인 할 일', agent: 'work'},
];
export const MON_STAGE = [
  {id: 'now', label: '바로 처리', tone: 'hi'}, {id: 'mine', label: '처리할 일', tone: ''}, {id: 'check', label: '확인할 일', tone: 'md'}, {id: 'other', label: '기다리는 일', tone: ''}, {id: 'ref', label: '참고', tone: 'mute'}, {id: 'done', label: '끝난 일', tone: 'ok'},
];
const MON_STATE = {overdue: 'now', urgent: 'now', todo: 'mine', check: 'check', confirm: 'check', wait: 'other', info: 'ref'};
// 내 담당이 아니어서 참고로 보이는 공문도, 실제로는 다른 사람이 처리할 차례다.
const MON_KEEPER = {deptWaiting: '부서 문서담당', distWaiting: '배부 담당', sendWaiting: '기안자'};
const monAgentName = id => (TEAM_AGENTS.find(a => a.id === id) || {name: id}).name;
const monDay = v => { const m = String(v || '').match(/^(\d{4})-?(\d\d)-?(\d\d)/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };

/**
 * 흩어진 자료를 일 한 건씩으로. null 인 자료는 읽지 못한 것이라 세지 않는다.
 * 끝난 일은 최근 7일 것만이다. 결재·메일은 끝난 날을 알 수 없어 올리거나 받은 날로 고르고 며칠 전이라고 말하지 않는다.
 * me: 내 이름. 다음 결재자가 나면 기다리는 일이 아니라 내 차례다.
 * d: {today, me, actions:[{…분석 결과, mark:'done'|'later'|'hide'|'', markAt: 표시한 날}], going:[내 상신 중 결재가 도는 것(stalledSubmitted days:0)], submitted:[내 상신문서 목록], mails:[받은 메일], todos, apps:[내 근태 신청], reservations, evidence:{decide,todo}}
 * 돌려주는 한 건: {key, src, agent, stage, title, who(기다리는 일일 때 쥔 사람), what, days, n(묶어서 센 건수), open:{act,v}}
 */
export function monItems(d = {}) {
  const t0 = dayNumber(d.today), out = [], seen = new Set(), ago = v => { const x = monDay(v); return x ? t0 - dayNumber(x) : null; }, recent = v => { const a = ago(v); return a !== null && a >= 0 && a <= MON_DONE_DAYS; };
  const put = (key, src, stage, x) => { if (!key || seen.has(key)) return; seen.add(key); out.push({key, src, agent: MON_SRC.find(s => s.id === src).agent, stage, title: String(x.title || '(제목 없음)').slice(0, 120), who: stage === 'other' ? String(x.who || '확인 불가').slice(0, 24) : '', what: String(x.what || '').slice(0, 60), days: x.days >= 0 && Number.isFinite(x.days) ? x.days : null, n: x.n || 1, open: x.open || null}); };
  const docKey = id => 'doc:' + id, flat = s => String(s || '').replace(/\s+/g, ''), goingTitles = new Set((d.going || []).map(x => flat(x.title))), waiting = (d.apps || []).filter(a => a.pending);
  for (const a of d.actions || []) {
    if (a.mark === 'hide' || (a.mark === 'done' && a.markAt && !recent(a.markAt))) continue;
    if (a.type === 'leave' && waiting.some(x => x.start && monDay(x.start) === monDay(a.ref && a.ref.start))) continue; // 승인을 기다리는 신청으로 한 번만 센다
    const src = a.type === 'doc' ? 'doc' : a.type === 'mail' ? 'mail' : a.type === 'notice' ? 'notice' : a.type === 'attendance' || a.type === 'leave' ? 'att' : /^mail:/.test((a.ref && a.ref.key) || '') ? 'mail' : 'doc';
    const keeper = a.type === 'doc' && a.scope === 'ref' ? MON_KEEPER[a.base] : '';
    const stage = a.mark === 'done' ? 'done' : a.mark === 'later' || keeper ? 'other' : a.scope === 'ref' ? 'ref' : MON_STATE[a.state] || 'mine';
    put(a.type === 'doc' && a.ref ? docKey(a.ref.docId) : a.key, src, stage, {title: a.title, who: a.mark === 'later' ? '내가 미룸' : keeper || a.from, what: a.mark === 'later' ? '내일 오전 8시에 다시 보입니다' : a.mark === 'done' ? '내가 끝냄 표시(그룹웨어 목록에는 남아 있음)' : a.headline || a.kind, days: a.mark === 'done' ? ago(a.markAt) : a.type === 'doc' && Number.isFinite(a.bizWait) ? a.bizWait : ago(a.when), open: {act: 'chatOpenItem', v: a.key}});
  }
  const url = u => (u ? {act: 'chatOpenUrl', v: u} : null);
  for (const x of d.going || []) put(docKey(x.docId), 'doc', x.who && x.who === d.me ? 'now' : 'other', {title: x.title, who: x.who || '결재자 확인 불가', what: x.form === '접수문서' ? '내가 접수한 문서 결재 중' : '내가 올린 문서 결재 중', days: x.age, open: url(x.url)});
  for (const x of d.submitted || []) if (approvalStatus(x).kind === 'done' && recent(x.date)) put(docKey(x.docId), 'doc', 'done', {title: x.title, what: `${x.form === '접수문서' ? '접수' : '결재'} 끝남 · ${monDay(x.date).slice(5).replace('-', '/')} 문서`, open: url(x.url)});
  for (const m of d.mails || []) if (m.answered && recent(m.date)) put(`mail:${m.box}:${m.uid}`, 'mail', 'done', {title: m.subject, what: `답장함 · ${monDay(m.date).slice(5).replace('-', '/')} 받은 메일`, open: {act: 'view', v: 'mail'}});
  for (const t of d.todos || []) {
    if (t.done && !recent(t.doneDate)) continue;
    const left = t.due ? dayNumber(t.due) - t0 : null;
    put('todo:' + t.id, 'todo', t.done ? 'done' : t.away ? 'other' : left !== null && left <= 0 ? 'now' : 'mine', {title: t.title, who: t.away, what: t.done ? '끝냄' : left === null ? '기한 없음' : left < 0 ? `기한 ${-left}일 지남` : left === 0 ? '오늘까지' : `${left}일 남음`, days: t.done ? ago(t.doneDate) : null, open: {act: 'todo', v: t.id}});
  }
  for (const a of waiting) {
    if (!goingTitles.has(flat(a.doc))) put(`app:${a.id}`, 'att', 'other', {title: a.title, who: '승인권자', what: '근태 신청 승인 전', days: ago(a.asked), open: {act: 'view', v: 'attendance'}});
  }
  for (const r of d.reservations || []) {
    const title = [r.name, r.title].filter(Boolean).join(' · '), open = {act: 'view', v: 'resource'};
    if (r.status === 'RE') put(`res:${r.resSeq}:${r.seqNum}`, 'res', 'other', {title, who: '자원 관리자', what: '예약 승인 전', days: ago(r.createdAt), open});
    else if (['CO', 'RC'].includes(r.status) && recent(r.createdAt)) put(`res:${r.resSeq}:${r.seqNum}`, 'res', 'done', {title, what: '예약 확정', days: ago(r.createdAt), open});
  }
  const ev = d.evidence, audit = {act: 'expAudit', v: ''};
  if (ev && ev.decide > 0) put('ev:decide', 'money', 'check', {title: `먼저 판단할 지출 증빙 ${ev.decide}건`, what: '지출 점검', n: ev.decide, open: audit});
  if (ev && ev.todo > 0) put('ev:todo', 'money', 'mine', {title: `바로 결의서를 쓸 수 있는 지출 ${ev.todo}건`, what: '지출 점검', n: ev.todo, open: audit});
  return out;
}

const monSum = l => l.reduce((s, x) => s + x.n, 0);
export const MON_STUCK_DAYS = 3;
/** 멈춘 일: 다른 사람 차례이고, 올리거나 받은 지 사흘(결재는 근무일) 이상 된 것. 그 사람이 쥔 기간은 알 수 없다. 내가 미룬 것은 빼고 오래된 순서로. */
export const monStuck = items => items.filter(x => x.stage === 'other' && x.who !== '내가 미룸' && x.days >= MON_STUCK_DAYS).sort((a, b) => b.days - a.days);
const MON_ORDER = Object.fromEntries(MON_STAGE.map((s, i) => [s.id, i]));
/** 목록 순서: 상태 순, 같은 상태에서는 오래된 것부터. */
export const monSort = items => [...items].sort((a, b) => MON_ORDER[a.stage] - MON_ORDER[b.stage] || (b.days ?? -1) - (a.days ?? -1));

/** unknown: {들어온 곳 id: 이유}. 읽지 못한 곳. holders: 누구 차례에 이름을 따로 보일 최대 수. */
export function monGraph(items = [], {unknown = {}, holders = 5} = {}) {
  const by = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x); if (k) m.set(k, (m.get(k) || 0) + x.n); } return m; };
  const src = by(items, x => x.src), agent = by(items, x => x.agent), stage = by(items, x => x.stage), away = by(items.filter(x => x.stage === 'other'), x => x.who);
  const top = [...away].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, away.size > holders ? holders - 1 : holders).map(x => x[0]);
  const holder = x => (['now', 'mine', 'check'].includes(x.stage) ? 'me' : x.stage !== 'other' ? '' : top.includes(x.who) ? 'w:' + x.who : 'rest');
  const hold = by(items, holder), stuckOf = by(monStuck(items), holder);
  const agents = TEAM_AGENTS.map(a => a.id).sort((a, b) => MON_SRC.findIndex(s => s.agent === a) - MON_SRC.findIndex(s => s.agent === b));
  const cols = [
    {id: 'src', label: '들어온 곳', nodes: MON_SRC.map(s => ({id: 'src:' + s.id, label: s.label, n: src.get(s.id) || 0, ...(unknown[s.id] ? {unknown: unknown[s.id]} : {})}))},
    {id: 'agent', label: '살피는 비서', nodes: agents.map(id => ({id: 'agent:' + id, label: monAgentName(id), n: agent.get(id) || 0}))},
    {id: 'stage', label: '지금 상태', nodes: MON_STAGE.map(s => ({id: 'stage:' + s.id, label: s.label, tone: s.tone, n: stage.get(s.id) || 0}))},
    {id: 'hold', label: '누구 차례', nodes: [{id: 'hold:me', label: '나', n: hold.get('me') || 0}, ...top.map(w => ({id: 'hold:w:' + w, label: w, n: hold.get('w:' + w) || 0, stuck: stuckOf.get('w:' + w) || 0})), ...(hold.get('rest') ? [{id: 'hold:rest', label: `그 밖 ${away.size - top.length}곳`, n: hold.get('rest'), stuck: stuckOf.get('rest') || 0}] : [])]},
  ];
  const at = {src: x => 'src:' + x.src, agent: x => 'agent:' + x.agent, stage: x => 'stage:' + x.stage, hold: x => (holder(x) ? 'hold:' + holder(x) : '')}, edges = [];
  for (let i = 0; i < cols.length - 1; i++) { const m = new Map(); for (const x of items) { const a = at[cols[i].id](x), b = at[cols[i + 1].id](x); if (a && b) { const k = a + '>' + b; m.set(k, (m.get(k) || 0) + x.n); } } for (const [k, n] of m) { const [from, to] = k.split('>'); edges.push({col: i, from, to, n}); } }
  const mineAll = items.filter(x => holder(x) === 'me'), later = items.filter(x => x.who === '내가 미룸').length;
  return {cols, edges, of: (x, id) => cols.some(c => at[c.id](x) === id), total: monSum(items), summary: {me: hold.get('me') || 0, now: stage.get('now') || 0, other: stage.get('other') || 0, later, todo: monSum(mineAll.filter(x => x.src === 'todo')), done: stage.get('done') || 0, stuck: monSum(monStuck(items)), oldest: monStuck(items)[0] || null}};
}

export const MON_NODE_H = 44, MON_NODE_GAP = 10;
/** 노드의 세로 자리와 연결선. 높이를 정해 두어 화면을 재지 않고 그린다. on: 고른 노드. lit: 이어진 노드, part: 고른 일 가운데 그 노드에 든 건수. */
export function monLayout(graph, items = [], on = '') {
  const step = MON_NODE_H + MON_NODE_GAP, height = Math.max(...graph.cols.map(c => c.nodes.length)) * step - MON_NODE_GAP, y = {};
  graph.cols.forEach(c => { const top = (height - (c.nodes.length * step - MON_NODE_GAP)) / 2; c.nodes.forEach((n, i) => { y[n.id] = Math.round(top + i * step + MON_NODE_H / 2); }); });
  const max = Math.max(1, ...graph.edges.map(e => e.n)), picked = on ? items.filter(x => graph.of(x, on)) : null, lit = new Set(on ? [on] : []), part = {};
  if (picked) for (const c of graph.cols) for (const n of c.nodes) { part[n.id] = monSum(picked.filter(x => graph.of(x, n.id))); if (part[n.id]) lit.add(n.id); }
  const share = e => monSum(picked.filter(x => graph.of(x, e.from) && graph.of(x, e.to)));
  return {height, y, lit, part, edges: graph.edges.map(e => { const n = picked ? share(e) : e.n, a = y[e.from], b = y[e.to]; return {...e, on: !picked || n > 0, w: Math.round((1.5 + 10 * Math.sqrt((n || e.n) / max)) * 10) / 10, d: `M0 ${a}C50 ${a} 50 ${b} 100 ${b}`}; })};
}

// ---------- 담당이 하는 일 ----------
/** 도구를 맡은 담당. 여러 담당이 아니면 첫 담당, 팀에 없는 도구는 이름으로 짐작하지 않고 ''. */
export const monAgentOfTool = name => (TEAM_AGENTS.find(a => a.tools.includes(name)) || {id: ''}).id;
const MON_TYPE = {기안: 'docs', 메일: 'docs', 검증: 'docs', 근태: 'people', 지출: 'money', 자원: 'schedule'};
/**
 * 담당마다 지금 상태. msg: 비서가 만들고 있는 답(없으면 null), runs: 이번에 연 동안의 도구 실행 [{at, name, ok, by}].
 * → {담당 id: {live, state:'run'|'ok'|'err'|'', at, text}}
 */
export function monAgents({msg = null, runs = [], labels = {}} = {}) {
  const out = Object.fromEntries(TEAM_AGENTS.map(a => [a.id, {live: false, state: '', at: 0, text: ''}]));
  for (const r of runs) { const o = out[monAgentOfTool(r.name)]; if (o && r.at >= o.at) Object.assign(o, {state: r.ok ? 'ok' : 'err', at: r.at, text: labels[r.name] || r.name}); }
  if (msg) {
    for (const t of msg.tools || []) if (t.state === 'run') { const o = out[monAgentOfTool(t.name)]; if (o) Object.assign(o, {live: true, state: 'run', text: t.label || labels[t.name] || t.name}); }
    for (const s of (msg.team && !msg.team.endedAt && msg.team.steps) || []) if (s.role === 'work' && s.state === 'run' && out[s.agent]) Object.assign(out[s.agent], {live: true, state: 'run', text: out[s.agent].live ? out[s.agent].text : 'AI가 조회할 것을 고르는 중'});
  }
  return out;
}
/** 최근 기록: 새로 들어온 일·비서가 한 일·도구 실행·자동화를 시간순 한 줄기로. 이어서 난 같은 줄은 하나로 묶는다. */
export function monLog({arrivals = [], history = [], runs = [], autos = [], labels = {}, limit = 12, agent = ''} = {}) {
  const src = {결재: 'docs', 메일: 'docs', 공지: 'docs', 근태: 'people', 기한: 'work'};
  const all = [
    ...arrivals.map(x => ({at: x.at, kind: '들어옴', agent: src[x.area] || '', text: x.title, note: x.kind, ok: true})),
    ...history.map(x => ({at: x.at, kind: x.type === 'AI' ? 'AI' : '준비', agent: MON_TYPE[x.type] || '', text: x.command, note: x.status === 'error' ? '하지 못함' : x.verified ? '다시 읽어 확인함' : '결과 미확인', ok: x.status !== 'error'})),
    ...runs.map(x => ({at: x.at, kind: x.by || '조회', agent: monAgentOfTool(x.name), text: labels[x.name] || x.name, note: x.ok ? '' : '하지 못함', ok: x.ok})),
    ...autos.filter(x => x.lastAt).map(x => ({at: x.lastAt, kind: '자동화', agent: '', text: x.name, note: {result: '결과 있음', quiet: '알릴 내용 없음', failed: '조회 실패', skipped: '건너뜀'}[x.lastStatus] || '결과 미확인', ok: x.lastStatus !== 'failed'})),
  ].filter(x => x.at > 0 && (!agent || x.agent === agent)).sort((a, b) => b.at - a.at), out = [];
  for (const x of all) { const p = out[out.length - 1]; if (p && p.kind === x.kind && p.text === x.text && p.note === x.note) { p.times++; continue; } if (out.length >= limit) break; out.push({...x, times: 1}); }
  return out;
}
