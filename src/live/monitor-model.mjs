// GW 비서 · 업무 흐름 지도(v1.250)의 계산. 순수 함수: DOM·저장소·네트워크 없음.
// 그룹웨어에서 읽은 일을 한 건씩 모아 '들어온 곳 → 지금 상태 → 누구 차례' 세 단의 칸과, 일마다 하나씩인 가닥으로 바꾼다.
// 약속: 한 건은 한 번만 세고(열쇠로 겹침 제거), 앞 두 단의 합은 늘 같다. 읽지 못한 곳은 0건이 아니라 '확인 불가'다.
import {approvalStatus, dayNumber} from './briefing.mjs';
import {TEAM_AGENTS} from './agent-team.mjs';
import {shareBundleOf} from './tool-share.mjs';

export const MON_DONE_DAYS = 7;
/** 들어온 곳. agent: 살피는 비서 담당(TEAM_AGENTS). */
export const MON_SRC = [
  {id: 'doc', label: '결재·공문', agent: 'docs'}, {id: 'mail', label: '메일', agent: 'docs'},
  {id: 'att', label: '근태·휴가', agent: 'people'}, {id: 'res', label: '자원 예약', agent: 'schedule'}, {id: 'money', label: '지출 증빙', agent: 'money'}, {id: 'todo', label: '개인 할 일', agent: 'work'},
];
export const MON_STAGE = [
  {id: 'now', label: '바로 처리'}, {id: 'mine', label: '처리할 일'}, {id: 'check', label: '확인할 일'}, {id: 'other', label: '기다리는 일'}, {id: 'done', label: '끝난 일'},
];
const MON_STATE = {overdue: 'now', urgent: 'now', todo: 'mine', check: 'check', confirm: 'check', wait: 'other'};
// 지도에 넣는 기준(v1.254, 사용자 지적 '내가 연결하지도 않은 공문을 마음대로 넣지 마라'): 나와의 관계가 그룹웨어 기록으로 확인되는 것만.
// 내 결재 차례 · 나를 담당자로 지정한 접수 · 내가 올리거나 접수한 문서 · 설정에서 내가 맡았다고 한 문서 업무 · 내 할 일에 내가 연결한 문서 · 내가 직접 미룬 것.
// 재단 전체의 배부·부서 접수·발송 대기, 열람 문서, 공지, 참고 메일, 예정된 휴가 안내는 내 일의 흐름이 아니라 넣지 않는다.
const MON_WHY = {pending: '내 결재 차례', myReceipt: '나를 담당자로 지정한 접수', deptWaiting: '내가 처리할 부서 접수', distWaiting: '내가 맡은 배부', sendWaiting: '내가 처리할 발송'};
/** 연결한 문서를 지금 쥔 사람 */
const MON_KEEPER = {deptWaiting: '부서 문서담당', distWaiting: '배부 담당', sendWaiting: '기안자'};
const monTied = (a, links) => a.type === 'doc' && a.scope === 'ref' && !!MON_KEEPER[a.base] && links.has(String((a.ref || {}).docId));
const monMine = (a, links) => a.mark === 'later' || monTied(a, links) || (a.scope !== 'ref' && a.state !== 'info');
/** 기준에 들지 않아 뺀 결재·공문 수. */
export const monLeft = ({actions = [], links = []} = {}) => { const l = new Set(links); return actions.filter(a => a.type === 'doc' && !a.mark && !monMine(a, l)).length; };
const monAgentName = id => (TEAM_AGENTS.find(a => a.id === id) || {name: id}).name;
const monDay = v => { const m = String(v || '').match(/^(\d{4})-?(\d\d)-?(\d\d)/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };

/**
 * 흩어진 자료를 일 한 건씩으로. null 인 자료는 읽지 못한 것이라 세지 않는다.
 * 끝난 일은 최근 7일 것만이다. 결재·메일은 끝난 날을 알 수 없어 올리거나 받은 날로 고르고 며칠 전이라고 말하지 않는다.
 * me: 내 이름. 다음 결재자가 나면 기다리는 일이 아니라 내 차례다.
 * d: {today, me, actions:[{…분석 결과, mark:'done'|'later'|'hide'|'', markAt: 표시한 날}], going:[내 상신 중 결재가 도는 것(stalledSubmitted days:0)], submitted:[내 상신문서 목록], mails:[받은 메일], todos, apps:[내 근태 신청], reservations, evidence:{decide,todo}, links:[내 할 일에 연결한 문서 번호]}
 * 돌려주는 한 건: {key, src, agent, stage, title, who(기다리는 일일 때 쥔 사람), what, days, n(묶어서 센 건수), open:{act,v}, self(내가 끝냄·미룸 표시를 해 둔 것)}
 */
export function monItems(d = {}) {
  const t0 = dayNumber(d.today), out = [], seen = new Set(), ago = v => { const x = monDay(v); return x ? t0 - dayNumber(x) : null; }, recent = v => { const a = ago(v); return a !== null && a >= 0 && a <= MON_DONE_DAYS; };
  const put = (key, src, stage, x) => { if (!key || seen.has(key)) return; seen.add(key); out.push({key, src, agent: MON_SRC.find(s => s.id === src).agent, stage, title: String(x.title || '(제목 없음)').slice(0, 120), who: stage === 'other' ? String(x.who || '확인 불가').slice(0, 24) : '', what: String(x.what || '').slice(0, 60) + (x.docs > 0 ? ` · 연결한 문서 ${x.docs}건` : ''), days: x.days >= 0 && Number.isFinite(x.days) ? x.days : null, n: x.n || 1, open: x.open || null, ...(x.self ? {self: true} : {})}); };
  const docKey = id => 'doc:' + id, flat = s => String(s || '').replace(/\s+/g, ''), goingTitles = new Set((d.going || []).map(x => flat(x.title))), waiting = (d.apps || []).filter(a => a.pending), links = new Set(d.links || []);
  for (const a of d.actions || []) {
    if (!monMine(a, links)) continue;
    if (a.mark === 'hide' || (a.mark === 'done' && a.markAt && !recent(a.markAt))) continue;
    if (a.type === 'leave' && waiting.some(x => x.start && monDay(x.start) === monDay(a.ref && a.ref.start))) continue; // 승인을 기다리는 신청으로 한 번만 센다
    const src = a.type === 'doc' ? 'doc' : a.type === 'mail' ? 'mail' : a.type === 'attendance' || a.type === 'leave' ? 'att' : /^mail:/.test((a.ref && a.ref.key) || '') ? 'mail' : 'doc';
    const keeper = monTied(a, links) ? MON_KEEPER[a.base] : '';
    const stage = a.mark === 'done' ? 'done' : a.mark === 'later' || keeper ? 'other' : MON_STATE[a.state] || 'mine';
    put(a.type === 'doc' && a.ref ? docKey(a.ref.docId) : a.key, src, stage, {title: a.title, who: a.mark === 'later' ? '내가 미룸' : keeper || a.from, what: a.mark === 'later' ? '내일 오전 8시에 다시 보입니다' : a.mark === 'done' ? '내가 끝냄 표시(그룹웨어 목록에는 남아 있음)' : keeper ? '내 할 일에 연결한 문서' : (a.type === 'doc' && MON_WHY[a.base]) || a.headline || a.kind, days: a.mark === 'done' ? ago(a.markAt) : a.type === 'doc' && Number.isFinite(a.bizWait) ? a.bizWait : ago(a.when), self: !!a.mark, open: {act: 'chatOpenItem', v: a.key}});
  }
  const url = u => (u ? {act: 'chatOpenUrl', v: u} : null);
  for (const x of d.going || []) put(docKey(x.docId), 'doc', x.who && x.who === d.me ? 'now' : 'other', {title: x.title, who: x.who || '결재자 확인 불가', what: x.form === '접수문서' ? '내가 접수한 문서 결재 중' : '내가 올린 문서 결재 중', days: x.age, open: url(x.url)});
  for (const x of d.submitted || []) if (approvalStatus(x).kind === 'done' && recent(x.date)) put(docKey(x.docId), 'doc', 'done', {title: x.title, what: `${x.form === '접수문서' ? '접수' : '결재'} 끝남 · ${monDay(x.date).slice(5).replace('-', '/')} 문서`, open: url(x.url)});
  for (const m of d.mails || []) if (m.answered && recent(m.date)) put(`mail:${m.box}:${m.uid}`, 'mail', 'done', {title: m.subject, what: `답장함 · ${monDay(m.date).slice(5).replace('-', '/')} 받은 메일`, open: {act: 'view', v: 'mail'}});
  for (const t of d.todos || []) {
    if (t.done && !recent(t.doneDate)) continue;
    const left = t.due ? dayNumber(t.due) - t0 : null;
    put('todo:' + t.id, 'todo', t.done ? 'done' : t.away ? 'other' : left !== null && left <= 0 ? 'now' : 'mine', {title: t.title, who: t.away, what: t.done ? '끝냄' : left === null ? '기한 없음' : left < 0 ? `기한 ${-left}일 지남` : left === 0 ? '오늘까지' : `${left}일 남음`, docs: t.done ? 0 : t.links, days: t.done ? ago(t.doneDate) : null, open: {act: 'todo', v: t.id}});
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

// ---------- 지난번 본 뒤 바뀐 일 ----------
// 기억하는 것은 일마다의 열쇠와 상태, 쥔 사람뿐이다(제목·본문은 두지 않는다). 모습 한 장: {at, ok: 모두 읽은 곳, k: {열쇠: [들어온 곳, 상태, 쥔 사람]}}
/** 이만큼 화면을 보지 않다가 다시 보면 '지난번'이 새로 정해진다. 일을 열어 보고 곧 돌아온 것은 같은 때로 친다. */
export const MON_AWAY = 30 * 60000;
/** 바뀐 모양과 보이는 순서. */
export const MON_CHG = [{id: 'me', label: '내 차례가 됨'}, {id: 'new', label: '새로 생김'}, {id: 'moved', label: '차례가 넘어감'}, {id: 'stage', label: '상태가 바뀜'}, {id: 'done', label: '끝남'}];
const MON_KNOWN = MON_SRC.map(s => s.id).filter(id => id !== 'money'); // 지출 증빙은 여러 건을 묶은 숫자라 한 건씩 견줄 수 없다
/** old 에 지금 읽힌 곳을 담는다. fill 이면 old 에 없던 곳만 더한다. 지금 다 읽지 못한 곳은 예전 것을 그대로 둔다. */
function monTake(old, items, unknown, at, fill) {
  const was = old || {at, ok: [], k: {}}, take = new Set(MON_KNOWN.filter(id => !unknown[id] && !(fill && was.ok.includes(id)))); if (fill && old && !take.size) return old;
  const k = Object.fromEntries(Object.entries(was.k).filter(([, v]) => !take.has(v[0]))); for (const x of items) if (take.has(x.src)) k[x.key] = [x.src, x.stage, x.who];
  return {at: fill ? was.at : at, ok: MON_KNOWN.filter(id => take.has(id) || was.ok.includes(id)), k};
}
/** 지금 모습. */
export const monShot = (prev, items, {unknown = {}, at = 0} = {}) => monTake(prev, items, unknown, at, false);
/** 견줄 모습에 처음 읽힌 곳을 더한다. 늦게 읽힌 곳의 일이 모두 '새로 생김'으로 보이지 않게 한다. */
export const monFill = (base, items, {unknown = {}, at = 0} = {}) => monTake(base, items, unknown, at, true);
/** 저장해 둔 {base, last}에서 지금 견줄 모습을 고른다. 마지막으로 본 지 오래면 그 마지막 모습이 새 기준이다. */
export function monSeen(kept, now, away = MON_AWAY) {
  const ok = s => (s && typeof s === 'object' && s.at > 0 && s.at <= now && Array.isArray(s.ok) && s.k && typeof s.k === 'object' && Object.values(s.k).every(Array.isArray) ? s : null), base = ok(kept && kept.base), last = ok(kept && kept.last);
  return {base: last && (!base || now - last.at >= away) ? last : base, last};
}
const monHeld = (stage, who) => (stage === 'other' ? who : (MON_STAGE.find(s => s.id === stage) || {label: ''}).label);
/**
 * 견줄 모습과 지금을 견줘 바뀐 일만. Map(열쇠 → {kind: MON_CHG 의 id, text, from: {stage, who} 또는 null}).
 * 새로 생긴 것은 그때도 지금도 다 읽은 곳에서만 말한다. 목록에서 사라진 일은 왜 사라졌는지 알 수 없어 세지 않는다. 내가 직접 표시한 것도 뺀다.
 */
export function monChanges(base, items, {unknown = {}} = {}) {
  const out = new Map(); if (!base) return out;
  for (const x of items) {
    if (x.src === 'money' || x.self) continue;
    const was = Object.prototype.hasOwnProperty.call(base.k, x.key) ? base.k[x.key] : null, to = monHeld(x.stage, x.who);
    if (!was) { if (base.ok.includes(x.src) && !unknown[x.src]) out.set(x.key, {kind: x.stage === 'done' ? 'done' : 'new', text: x.stage === 'done' ? '그 사이 생겨서 끝남' : to, from: null}); continue; }
    const [, stage, who] = was; if (stage === x.stage && (stage !== 'other' || who === x.who || [who, x.who].some(w => /확인 불가$/.test(w)))) continue;
    out.set(x.key, {kind: x.stage === 'done' ? 'done' : x.stage === 'other' ? 'moved' : stage === 'other' ? 'me' : 'stage', text: `${monHeld(stage, who)} → ${to}`, from: {stage, who}});
  }
  return out;
}

const MON_AT = {src: x => 'src:' + x.src, agent: x => 'agent:' + x.agent, stage: x => 'stage:' + x.stage};
/**
 * 세 단(들어온 곳·지금 상태·누구 차례)과, 들어온 곳을 묶는 비서 담당. 앞 두 단의 합은 늘 전체와 같다.
 * unknown: {들어온 곳 id: 이유}. 읽지 못한 곳. holders: 누구 차례에 이름을 따로 보일 최대 수.
 * of(일, id): 그 일이 그 칸에 드는지. id 는 칸 말고도 'stuck'(오래된 일), 'moved'(바뀐 일, changes 를 줄 때)를 받는다.
 */
export function monGraph(items = [], {unknown = {}, holders = 5, changes = new Map()} = {}) {
  const by = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x); if (k) m.set(k, (m.get(k) || 0) + x.n); } return m; };
  const src = by(items, MON_AT.src), agent = by(items, MON_AT.agent), stage = by(items, MON_AT.stage), away = by(items.filter(x => x.stage === 'other'), x => x.who), old = monStuck(items), oldKeys = new Set(old.map(x => x.key));
  const top = [...away].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, away.size > holders ? holders - 1 : holders).map(x => x[0]);
  const holder = x => (['now', 'mine', 'check'].includes(x.stage) ? 'hold:me' : x.stage !== 'other' ? '' : top.includes(x.who) ? 'hold:w:' + x.who : 'hold:rest');
  const hold = by(items, holder), oldOf = by(old, holder), n = (m, k) => m.get(k) || 0, at = {...MON_AT, hold: holder};
  const cols = [
    {id: 'src', label: '들어온 곳', nodes: MON_SRC.map(s => ({id: 'src:' + s.id, label: s.label, agent: s.agent, n: n(src, 'src:' + s.id), ...(unknown[s.id] ? {unknown: unknown[s.id]} : {})}))},
    {id: 'stage', label: '지금 상태', nodes: MON_STAGE.map(s => ({id: 'stage:' + s.id, label: s.label, n: n(stage, 'stage:' + s.id)}))},
    {id: 'hold', label: '누구 차례', nodes: [{id: 'hold:me', label: '나', n: n(hold, 'hold:me')}, ...top.map(w => ({id: 'hold:w:' + w, label: w, n: n(hold, 'hold:w:' + w), stuck: n(oldOf, 'hold:w:' + w)})), ...(hold.get('hold:rest') ? [{id: 'hold:rest', label: `그 밖 ${away.size - top.length}곳`, n: n(hold, 'hold:rest'), stuck: n(oldOf, 'hold:rest')}] : [])]},
  ];
  const agents = [...new Set(MON_SRC.map(s => s.agent))].map(id => ({id: 'agent:' + id, label: monAgentName(id), n: n(agent, 'agent:' + id)}));
  const mine = items.filter(x => holder(x) === 'hold:me'), later = items.filter(x => x.who === '내가 미룸').length;
  return {cols, agents, at, of: (x, id) => (id === 'stuck' ? oldKeys.has(x.key) : id === 'moved' ? changes.has(x.key) : !!id && Object.values(at).some(f => f(x) === id)), total: monSum(items),
    summary: {me: n(hold, 'hold:me'), now: n(stage, 'stage:now'), other: n(stage, 'stage:other'), later, todo: monSum(mine.filter(x => x.src === 'todo')), done: n(stage, 'stage:done'), stuck: monSum(old), moved: items.filter(x => changes.has(x.key)).length, oldest: old[0] || null}};
}

export const MON_NODE_H = 36, MON_NODE_GAP = 12;
/**
 * 칸의 자리와 가닥. 일 한 건이 가닥 하나이고(여러 건을 묶어 센 것은 그 수만큼), 칸의 높이는 건수를 따른다(가장 작은 칸은 누를 수 있게 36px).
 * 가닥은 {id, key(어느 일인지), tone, y:[들어온 곳, 상태 왼쪽, 상태 오른쪽, 누구 차례]}. 끝난 일은 차례가 없어 뒤의 둘이 null 이다.
 * tone: 'key'(바로 처리·오래된 일) | ''(나머지) | 'faint'(끝난 일). 색이 아니라 짙기로 가른다.
 */
export function monLayout(graph, items = []) {
  const u = Math.max(1.4, Math.min(5, 240 / Math.max(1, graph.total))), box = {}, h = n => Math.max(MON_NODE_H, Math.round(n.n * u) + 10);
  const tall = c => c.nodes.reduce((s, n) => s + h(n) + MON_NODE_GAP, -MON_NODE_GAP), height = Math.max(...graph.cols.map(tall));
  for (const c of graph.cols) { let y = Math.round((height - tall(c)) / 2); for (const n of c.nodes) { box[n.id] = {y, h: h(n)}; y += h(n) + MON_NODE_GAP; } }
  const rank = Object.fromEntries(graph.cols.flatMap(c => c.nodes.map((n, i) => [n.id, i])));
  const list = items.flatMap(x => Array.from({length: Math.min(x.n, 60)}, (_, i) => ({x, id: i ? x.key + '#' + i : x.key, s: graph.at.src(x), g: graph.at.stage(x), h: graph.at.hold(x)})));
  // 한 칸 안에서는 건너편 칸의 순서대로 늘어놓아 가닥이 서로 덜 꼬이게 한다
  const port = (own, order) => { const out = new Map(), seat = {}; for (const t of [...list].sort((a, b) => { for (const f of order) { const d = (rank[a[f]] ?? 99) - (rank[b[f]] ?? 99); if (d) return d; } return a.id < b.id ? -1 : 1; })) { const id = t[own]; if (!id) continue; if (seat[id] === undefined) { const n = graph.cols.flatMap(c => c.nodes).find(k => k.id === id); seat[id] = box[id].y + (box[id].h - n.n * u) / 2; } out.set(t.id, Math.round((seat[id] + u / 2) * 10) / 10); seat[id] += u; } return out; };
  const a = port('s', ['g', 'h']), b = port('g', ['s', 'h']), c = port('g', ['h', 's']), d = port('h', ['g', 's']);
  return {height, box, strands: list.map(({x, id, s, g, h: k}) => ({id, key: x.key, s, g, h: k, tone: x.stage === 'now' || graph.of(x, 'stuck') ? 'key' : x.stage === 'done' ? 'faint' : '', y: [a.get(id), b.get(id), k ? c.get(id) : null, k ? d.get(id) : null]}))};
}
/** 바뀐 일이 지난번에 지나던 길(칸의 한가운데). 새로 생긴 일이나 지금 없는 칸이면 null. */
export function monWas(layout, strand, change) {
  const from = change && change.from, s = from && layout.box['stage:' + from.stage]; if (!s) return null;
  const mid = b => b.y + b.h / 2, h = from.stage === 'done' ? null : from.stage === 'other' ? layout.box['hold:w:' + from.who] || layout.box['hold:rest'] : layout.box['hold:me'];
  return {y: [strand.y[0], mid(s), h ? mid(s) : null, h ? mid(h) : null]};
}
/** 가닥 한 줄의 길. x: [들어온 곳 끝, 상태 왼쪽, 상태 오른쪽, 누구 차례 앞]. 상태 칸 뒤로 이어져 한 줄로 흐른다. */
export function monPath(strand, x) {
  const [a, b, c, d] = strand.y, bend = (x1, y1, x2, y2) => `C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
  return `M${x[0]} ${a}${bend(x[0], a, x[1], b)}` + (c === null ? '' : bend(x[1], b, x[2], c) + bend(x[2], c, x[3], d));
}
/** 마우스에 가장 가까운 가닥. 칸 사이의 빈 곳에서만 찾고, 멀면 null. */
export function monStrandAt(strands, x, px, py, within = 9) {
  const gap = px > x[0] && px < x[1] ? 0 : px > x[2] && px < x[3] ? 2 : -1; if (gap < 0) return null;
  const t = (px - x[gap]) / (x[gap + 1] - x[gap]); let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (1.5 * m * (1 - m) + m * m * m < t) lo = m; else hi = m; }
  const k = 3 * lo * lo - 2 * lo * lo * lo; let best = null, near = within;
  for (const s of strands) { const a = s.y[gap], b = s.y[gap + 1]; if (a === null || b === null) continue; const off = Math.abs(a + (b - a) * k - py); if (off < near) { near = off; best = s; } }
  return best;
}

// ---------- 일 단위로 잇기 ----------
const monName = s => String(s || '').replace(/[\s·‘’'"“”,.()\-]/g, '');
const monQuoted = s => [...String(s || '').matchAll(/[「『《〈]([^」』》〉]{4,})[」』》〉]/g)].map(m => m[1].trim());
/**
 * 문서와 할 일을 '일 한 건'으로 잇는다. 잇는 근거는 사용자가 할 일에 연결한 문서·메일과, 같은 일이라고 직접 고른 것(ties)뿐이다. 제목이 비슷하다고 잇지 않는다.
 * items: monItems, todos: [{id, title, biz, kind, due, done, links: [{t, id, kind, no, title, url}]}](끝낸 것도), docs: 내 상신문서(끝난 것도), ties: [[열쇠, 열쇠]]
 * 한 건: {id, name, more, state: 'me'|'other'|'done', late, slow, bare: 연결된 문서가 없는 개인 할 일, nodes: 지나온 문서(오래된 순), nows: 지금 남은 것(급한 순), keys}
 */
export function monCases({items = [], todos = [], docs = [], ties = [], today = ''} = {}) {
  const up = new Map(), root = k => { let r = k; while (up.has(r) && up.get(r) !== r) r = up.get(r); return r; }, join = (a, b) => { for (const k of [a, b]) if (!up.has(k)) up.set(k, k); up.set(root(a), root(b)); };
  const linkKey = l => (l.t === 'mail' ? l.id : 'doc:' + l.id), info = new Map(docs.map(d => ['doc:' + d.docId, d])), links = new Map(), todoOf = new Map(todos.map(t => ['todo:' + t.id, t])), it = new Map(items.map(x => [x.key, x]));
  for (const x of items) join(x.key, x.key);
  for (const t of todos) for (const l of t.links || []) { const k = linkKey(l), was = links.get(k); if (!was || (!was.kind && l.kind)) links.set(k, l); join('todo:' + t.id, k); }
  for (const [a, b] of ties) if (up.has(a) && up.has(b)) join(a, b);
  const groups = new Map(); for (const k of up.keys()) { const r = root(k); groups.set(r, [...(groups.get(r) || []), k]); }
  // 날짜순으로 놓는다. 날짜를 모르는 문서는 번호가 바로 앞인 문서의 날짜 자리에 둔다(번호 순서는 날짜와 어긋날 때가 있어 날짜가 먼저다).
  const dated = docs.map(d => [Number(d.docId) || 0, monDay(d.date)]).filter(x => x[0] && x[1]).sort((a, b) => a[0] - b[0]), near = n => { let d = ''; for (const [id, at] of dated) { if (id > n) break; d = at; } return d; };
  const num = k => (k.startsWith('doc:') ? Number(k.slice(4)) || 0 : 0), out = [];
  for (const keys of groups.values()) {
    const mine = keys.map(k => it.get(k)).filter(Boolean); if (!mine.length) continue;
    const nows = monSort(mine.filter(x => x.stage !== 'done')), todo = keys.map(k => todoOf.get(k)).filter(Boolean).sort((a, b) => a.done - b.done || String(a.due || '9').localeCompare(String(b.due || '9')))[0];
    const nodes = keys.filter(k => /^(doc|mail):/.test(k) && !nows.some(x => x.key === k && x.stage !== 'other')).map(k => { const d = info.get(k) || {}, l = links.get(k) || {}, x = it.get(k) || {};
      return {key: k, n: num(k), kind: l.kind || (k.startsWith('mail:') ? '받은 메일' : d.form === '접수문서' ? '접수한 공문' : info.has(k) || /^내가 올린/.test(x.what || '') ? '올린 문서' : '연결한 문서'), no: l.no || d.docNo || '', title: d.title || x.title || l.title || '', date: monDay(d.date), url: d.url || l.url || '', open: x.open || null}; }).map(x => ({...x, at: x.date || (x.n ? near(x.n) : '')})).sort((a, b) => a.at.localeCompare(b.at) || a.n - b.n);
    const main = nows[0] || mine[0], me = nows.filter(x => x.stage !== 'other'), first = todo || null;
    out.push({id: keys.map(k => k).sort()[0], keys, name: (first && (first.biz || first.title)) || main.title, state: me.length ? 'me' : nows.length ? 'other' : 'done', late: nows.some(x => x.stage === 'now'), slow: !me.length && nows.some(x => x.days >= MON_STUCK_DAYS), bare: !nodes.length && mine.every(x => x.src === 'todo'), nodes,
      nows: nows.map(x => { const t = todoOf.get(x.key); return {...x, kind: t ? t.kind || '할 일' : '', due: t ? t.due || '' : '', left: t && t.due ? dayNumber(t.due) - dayNumber(today) : null}; })});
  }
  const rank = c => (c.state === 'me' ? 0 : c.state === 'other' ? 1 : 2), left = c => Math.min(999, ...c.nows.map(x => x.left ?? (x.stage === 'now' ? 0 : 500)));
  return out.sort((a, b) => rank(a) - rank(b) || left(a) - left(b) || Math.max(0, ...b.nows.map(x => x.days || 0)) - Math.max(0, ...a.nows.map(x => x.days || 0)));
}
/** 같은 일인지 물어볼 것: 낫표 안의 사업 이름이 똑같은 서로 다른 일. 잇지는 않는다. no: 아니라고 한 이름. */
export function monAlike(cases, {no = []} = {}) {
  const by = new Map(); for (const c of cases) for (const q of new Set([c.name, ...c.nows.map(x => x.title), ...c.nodes.map(x => x.title)].flatMap(monQuoted))) { const k = monName(q), g = by.get(k) || {name: q, key: k, cases: []}; g.cases.push(c); by.set(k, g); }
  return [...by.values()].filter(g => g.cases.length > 1 && !no.includes(g.key) && g.cases.some(c => c.state !== 'done'));
}

// ---------- 담당이 하는 일 ----------
const MON_BUNDLE = {gw_today: 'work', gw_docs: 'docs', gw_schedule: 'schedule', gw_attendance: 'people', gw_budget: 'money'};
/** 도구를 맡은 담당. AI 팀 명단에 없는 도구(지출 점검·집행 내역 등)는 중앙 기능표의 업무 묶음으로 찾고, 거기에도 없으면 ''(정책 동향·대화). */
export const monAgentOfTool = name => (TEAM_AGENTS.find(a => a.tools.includes(name)) || {id: MON_BUNDLE[(shareBundleOf(name) || {}).id] || ''}).id;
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
