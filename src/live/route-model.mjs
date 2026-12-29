// GW 비서 · 할 일의 이어보기·결재 진행(todo/)과 업무 흐름의 부서 전체(monitor/dept.js) 계산 (v1.255). 순수 함수: DOM·저장소·네트워크 없음.
import {approvalStatus, dayNumber} from './briefing.mjs';
import {monSort} from './monitor-model.mjs';

const flowYmd = v => { const m = String(v || '').match(/^(\d{4})-?(\d\d)-?(\d\d)/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };

// ---------- 일 단위로 잇기 ----------
/**
 * 문서와 할 일을 '일 한 건'으로 잇는다. 잇는 근거는 사용자가 할 일에 연결한 문서·메일뿐이다. 제목이 비슷하다고 잇지 않는다.
 * items: monItems, todos: [{id, title, biz, kind, due, done, links: [{t, id, kind, no, title, url}]}](끝낸 것도), docs: 내 상신문서(끝난 것도)
 * 한 건: {id, name, more, state: 'me'|'other'|'done', late, nodes: 지나온 문서(오래된 순), nows: 지금 남은 것(급한 순), keys}
 */
export function flowCases({items = [], todos = [], docs = [], today = ''} = {}) {
  const up = new Map(), root = k => { let r = k; while (up.has(r) && up.get(r) !== r) r = up.get(r); return r; }, join = (a, b) => { for (const k of [a, b]) if (!up.has(k)) up.set(k, k); up.set(root(a), root(b)); };
  const linkKey = l => (l.t === 'mail' ? l.id : 'doc:' + l.id), info = new Map(docs.map(d => ['doc:' + d.docId, d])), links = new Map(), todoOf = new Map(todos.map(t => ['todo:' + t.id, t])), it = new Map(items.map(x => [x.key, x]));
  for (const x of items) join(x.key, x.key);
  for (const t of todos) for (const l of t.links || []) { const k = linkKey(l), was = links.get(k); if (!was || (!was.kind && l.kind)) links.set(k, l); join('todo:' + t.id, k); }
  const groups = new Map(); for (const k of up.keys()) { const r = root(k); groups.set(r, [...(groups.get(r) || []), k]); }
  // 날짜순으로 놓는다. 날짜를 모르는 문서는 번호가 바로 앞인 문서의 날짜 자리에 둔다(번호 순서는 날짜와 어긋날 때가 있어 날짜가 먼저다).
  const dated = docs.map(d => [Number(d.docId) || 0, flowYmd(d.date)]).filter(x => x[0] && x[1]).sort((a, b) => a[0] - b[0]), near = n => { let d = ''; for (const [id, at] of dated) { if (id > n) break; d = at; } return d; };
  const num = k => (k.startsWith('doc:') ? Number(k.slice(4)) || 0 : 0), out = [];
  for (const keys of groups.values()) {
    const mine = keys.map(k => it.get(k)).filter(Boolean); if (!mine.length) continue;
    const nows = monSort(mine.filter(x => x.stage !== 'done')), todo = keys.map(k => todoOf.get(k)).filter(Boolean).sort((a, b) => a.done - b.done || String(a.due || '9').localeCompare(String(b.due || '9')))[0];
    const nodes = keys.filter(k => /^(doc|mail):/.test(k) && !nows.some(x => x.key === k && x.stage !== 'other')).map(k => { const d = info.get(k) || {}, l = links.get(k) || {}, x = it.get(k) || {};
      return {key: k, n: num(k), kind: l.kind || (k.startsWith('mail:') ? '받은 메일' : d.form === '접수문서' ? '접수한 공문' : info.has(k) || /^(?:내가 올린|상신 문서)/.test(x.what || '') ? '상신 문서' : '연결한 문서'), no: l.no || d.docNo || '', title: d.title || x.title || l.title || '', date: flowYmd(d.date), url: d.url || l.url || '', open: x.open || null}; }).map(x => ({...x, at: x.date || (x.n ? near(x.n) : '')})).sort((a, b) => a.at.localeCompare(b.at) || a.n - b.n);
    const main = nows[0] || mine[0], me = nows.filter(x => x.stage !== 'other'), first = todo;
    out.push({id: keys.map(k => k).sort()[0], keys, name: (first && (first.biz || first.title)) || main.title, state: me.length ? 'me' : nows.length ? 'other' : 'done', late: nows.some(x => x.stage === 'now'), nodes,
      nows: nows.map(x => { const t = todoOf.get(x.key); return {...x, kind: t ? t.kind || '할 일' : '', due: t ? t.due || '' : '', left: t && t.due ? dayNumber(t.due) - dayNumber(today) : null}; })});
  }
  const rank = c => (c.state === 'me' ? 0 : c.state === 'other' ? 1 : 2), left = c => Math.min(999, ...c.nows.map(x => x.left ?? (x.stage === 'now' ? 0 : 500)));
  return out.sort((a, b) => rank(a) - rank(b) || left(a) - left(b) || Math.max(0, ...b.nows.map(x => x.days || 0)) - Math.max(0, ...a.nows.map(x => x.days || 0)));
}
// ---------- 결재가 지나가는 길 ----------
const flowStamp = v => { const m = String(v || '').match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]) : NaN; };
/** 두 때 사이의 시간. 주말과 쉬는 날(off: YYYY-MM-DD)은 하루를 통째로 뺀다. 한국 시각 글자로 받는다. */
export function flowHours(from, to, off = new Set()) {
  const a = flowStamp(from), b = flowStamp(to); if (!(b >= a)) return null; let ms = 0;
  for (let d = Math.floor(a / 864e5); d <= Math.floor(b / 864e5) && d - a / 864e5 < 400; d++) { const x = new Date(d * 864e5), w = x.getUTCDay(); if (w && w !== 6 && !off.has(x.toISOString().slice(0, 10))) ms += Math.min(b, (d + 1) * 864e5) - Math.max(a, d * 864e5); }
  return ms / 36e5;
}
/** 최근 종결: 지정한 날수 안에 끝난 문서. 결재 경로의 '종결' 수와 아직 읽지 못한 수가 같은 범위를 쓴다. today: 'YYYY-MM-DD' */
export const flowRecentDone = (d, today = '', days = 7) => approvalStatus(d).kind === 'done' && !!d.end && dayNumber(today) - dayNumber(d.end.slice(0, 10)) <= days;
const flowMid = (l, q = .5) => { const a = l.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : null; };
/**
 * 내가 올린 문서가 결재선을 지나가는 모습. 결재선은 사람마다, 문서마다 다르므로 문서에 적힌 것만 쓴다.
 * docs: 내 상신문서(end: 끝난 때), lines: {문서 번호: [{seq, name, duty, role, at, read, by}]}(seq 가 같으면 함께 결재하는 병렬 합의), now: 'YYYY-MM-DD HH:MM', off: 쉬는 날
 * 돌려주는 것: people [{id, name, duty, rank, hold: 지금 쥔 문서 수, unread, mid: 보통 걸리는 시간, n: 그 계산에 쓴 건수}],
 *   flows [{docId, title, url, going, steps: [{…, id, stage, state: 'ok'|'cur'|'next'}], path: 단마다 한 사람, at: 지금 단(끝났으면 -1), cur: 지금 쥔 사람들, wait: 지금 단이 된 뒤 시간, typ: {mid, slow, n}: 같은 종류가 처음부터 끝까지 걸린 시간, took}]
 * 걸린 시간은 모두 근무일로 센다. 보통값은 다섯 건 넘게 있을 때만 말한다.
 */
export function flowRoute({docs = [], lines = {}, now = '', off = new Set(), days = 7} = {}) {
  const day = now.slice(0, 10), fin = docs.filter(d => d.end && approvalStatus(d).kind === 'done'), total = new Map(), last = d => (String(d.status).match(/\(([^)]+)\)/) || [])[1] || '';
  for (const d of fin) { const h = flowHours(d.date, d.end, off); if (h !== null) for (const k of [d.form + '|' + last(d), '|' + last(d)]) total.set(k, [...(total.get(k) || []), h]); }
  const typ = (form, who) => { const l = [total.get(form + '|' + who), total.get('|' + who)].find(x => x && x.length >= 5); return l ? {mid: flowMid(l), slow: flowMid(l, .9), n: l.length} : null; };
  const pid = s => (s.name + ' ' + s.duty).trim(), spent = new Map(), people = new Map(), flows = [];
  for (const d of docs) {
    const kind = approvalStatus(d).kind, going = kind === 'going', line = (lines[d.docId] || []).filter(s => s.name && (going || s.at)); if (!line.length) continue; // 전결로 먼저 끝난 문서의 남은 줄은 지나가지 않은 길이다
    const seqs = [...new Set(line.map((s, i) => s.seq || -1 - i))], stages = seqs.map(q => line.filter((s, i) => (s.seq || -1 - i) === q)), at = going ? stages.findIndex(g => g.some(s => !s.at)) : -1, end = i => stages[i].map(s => s.at).sort().pop() || '';
    stages.forEach((g, i) => { if (i && end(i - 1)) for (const s of g) { const h = s.at ? flowHours(end(i - 1), s.at, off) : null; if (h !== null) spent.set(pid(s), [...(spent.get(pid(s)) || []), h]); } });
    if (!going && !flowRecentDone(d, day, days)) continue;
    const steps = stages.flatMap((g, i) => g.map(s => ({...s, id: pid(s), stage: i, state: s.at || !going ? 'ok' : i === at ? 'cur' : 'next'}))), cur = steps.filter(s => s.state === 'cur');
    for (const s of steps) { const p = people.get(s.id) || {id: s.id, name: s.name, duty: s.duty, rank: 0, hold: 0, unread: 0, pass: 0}; p.rank = Math.max(p.rank, s.stage); p.pass++; if (s.state === 'cur') { p.hold++; if (!s.read) p.unread++; } people.set(p.id, p); }
    flows.push({docId: d.docId, title: d.title, form: d.form, url: d.url || '', going, steps, path: stages.map((g, i) => (steps.find(s => s.stage === i && s.state === 'cur') || steps.find(s => s.stage === i)).id), at, cur, wait: at > 0 ? flowHours(end(at - 1), now, off) : null, since: at > 0 ? end(at - 1) : '', typ: typ(d.form, stages[stages.length - 1][0].name), took: d.end ? flowHours(d.date, d.end, off) : null, end: d.end || ''});
  }
  for (const p of people.values()) { const l = spent.get(p.id) || []; p.n = l.length; p.mid = l.length >= 5 ? flowMid(l) : null; }
  const slow = f => !!(f.typ && f.going && f.steps[0].at && flowHours(f.steps[0].at, now, off) > f.typ.slow);
  return {people: [...people.values()].sort((a, b) => a.rank - b.rank || b.pass - a.pass), flows: flows.map(f => ({...f, slow: slow(f)})).sort((a, b) => b.going - a.going || b.slow - a.slow || (a.going ? String(a.since).localeCompare(String(b.since)) : String(b.end).localeCompare(String(a.end))))};
}

// ---------- 부서가 돌아가는 모양 ----------
// 부서문서함의 끝난 문서를 '밖의 기관 - 업무(기록물철) - 담당'으로 잇는다. 묶는 근거는 문서에 적힌 기록물철과 단위업무, 기안·담당자, 발신·수신처뿐이다.
// 근태 신청(근무상황부 철, 휴가·출장·단축근무 같은 신청서)은 개인 사정이라 넣지 않는다. 사람마다의 처리 건수는 실적 비교가 될 수 있어 돌려주지 않는다.
export const DEPT_KIND = [{id: 'in', label: '접수'}, {id: 'make', label: '기안'}, {id: 'ask', label: '품의'}, {id: 'money', label: '지출·수입'}, {id: 'out', label: '발신'}];
export const deptKind = d => (d.in ? 'in' : d.sent ? 'out' : /품의/.test(d.form) ? 'ask' : /결의서/.test(d.form) ? 'money' : 'make');
export const deptPrivate = d => /^근무상황부/.test(d.group || '') || /^근무상황부/.test(d.task || '') || /(휴가|근무|출장|외출|조퇴|휴직|교육).*신청서/.test(d.form || '');
/** 그 날이 든 주의 월요일 */
export const deptWeek = v => { const n = dayNumber(flowYmd(v)); return new Date((n - (new Date(n * 864e5).getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); };
/** 기관 이름: '부천시장/예산법무과'·'부천시장(예산법무과장)' → 부천시. 우리 재단 안(발신 앞부분이 우리 이름이거나 대내문서)은 한 곳으로 묶는다. */
export function deptOrg(name, {comp = '', inside = false} = {}) {
  const s = String(name || '').trim(); if (!s || s === '-') return ''; const first = s.split('/')[0].replace(/\(.*$/, '').trim();
  if (inside || (comp && first.replace(/\s/g, '').endsWith(comp.replace(/\s/g, '')))) return '우리 기관 안';
  return first.replace(/(시|군|구|도)(장|청장|지사)$/, '$1').replace(/(위원회)위원장$/, '$1').replace(/(대학교)총장$/, '$1').replace(/(원|관|센터|공단|공사|재단|협회|협의회)(이?사?장)$/, '$1').slice(0, 24);
}
const deptOrgsOf = (d, comp) => [...new Set((d.in ? [deptOrg(d.from, {comp})] : d.sent ? String(d.to || '').split(/,\s*/).map(x => deptOrg(x, {comp, inside: d.inside})) : []).filter(Boolean))];
/**
 * docs: [{id, title, no, date, in, sent, inside, form, who, duty, task, key, group, from, to, secret, url}]
 * → {n, skipped(근태), tasks:[{key, name, group, n, few: 작은 업무 여럿을 묶은 것, kinds, weeks, last, recent, who:[이름], orgs:[이름]}], people:[{id, duty}], orgs:[{id, more}], links:[{a, b, n, in, out, recent}], weeks:[{id, n}], groups:[이름]}
 * recent: 마지막 7일의 건수. 작은 업무(small 건 미만)는 같은 단위업무의 '그 밖'으로, 기관은 많은 orgMax 곳만 이름을 보인다.
 */
export function deptGraph(docs = [], {today = '', comp = '', small = 5, orgMax = 9} = {}) {
  const use = docs.filter(d => !deptPrivate(d) && d.task), size = new Map(), t0 = dayNumber(today), orgN = new Map(), fresh = d => t0 - dayNumber(flowYmd(d.date)) < 7;
  for (const d of use) { size.set(d.key, (size.get(d.key) || 0) + 1); for (const o of deptOrgsOf(d, comp)) orgN.set(o, (orgN.get(o) || 0) + 1); }
  const top = new Set([...orgN].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, orgMax).map(x => x[0])), tasks = new Map(), links = new Map(), people = new Map(), weeks = new Map(), fewOf = new Map();
  for (const d of use) if (size.get(d.key) < small) fewOf.set(d.group, (fewOf.get(d.group) || new Set()).add(d.key));
  const taskId = d => { const f = fewOf.get(d.group); return size.get(d.key) < small && f.size > 1 ? 'few:' + d.group : d.key; }, orgId = o => (top.has(o) ? o : '기타 기관');
  const tie = (a, b, d, out) => { const k = a + '\n' + b, l = links.get(k) || {a, b, n: 0, in: 0, out: 0, recent: 0}; l.n++; if (out) l.out++; else l.in++; if (fresh(d)) l.recent++; links.set(k, l); };
  for (const d of use) {
    const id = taskId(d), t = tasks.get(id) || {key: id, name: id.startsWith('few:') ? `그 밖 ${fewOf.get(d.group).size}개` : d.task, few: id.startsWith('few:'), group: d.group || '', n: 0, kinds: {}, weeks: {}, last: '', recent: 0, who: new Map(), orgs: new Map()}, w = deptWeek(d.date), day = flowYmd(d.date), k = deptKind(d);
    t.n++; t.kinds[k] = (t.kinds[k] || 0) + 1; t.weeks[w] = (t.weeks[w] || 0) + 1; weeks.set(w, (weeks.get(w) || 0) + 1); if (day > t.last) t.last = day; if (fresh(d)) t.recent++;
    if (d.who) { t.who.set(d.who, (t.who.get(d.who) || 0) + 1); people.set(d.who, d.duty || (people.get(d.who) || '')); tie('t:' + id, 'p:' + d.who, d, true); }
    for (const o of new Set(deptOrgsOf(d, comp).map(orgId))) { t.orgs.set(o, (t.orgs.get(o) || 0) + 1); tie('o:' + o, 't:' + id, d, !d.in); } tasks.set(id, t);
  }
  const many = m => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(x => x[0]), list = [...tasks.values()].map(t => ({...t, who: many(t.who), orgs: many(t.orgs)})), sum = {}; for (const t of list) sum[t.group] = (sum[t.group] || 0) + t.n;
  const groups = Object.keys(sum).sort((a, b) => sum[b] - sum[a] || a.localeCompare(b)), rest = [...orgN.keys()].filter(o => !top.has(o)).length;
  return {n: use.length, skipped: docs.filter(deptPrivate).length, groups, tasks: list.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || a.few - b.few || b.n - a.n), people: [...people].map(([id, duty]) => ({id, duty})), orgs: [...top].map(id => ({id})).concat(rest ? [{id: '기타 기관', more: rest}] : []), links: [...links.values()], weeks: [...weeks].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, n]) => ({id, n}))};
}
/**
 * 고른 것(sel)에 든 문서인지. sel: 't:업무' · 'p:사람' · 'o:기관' · 'l:왼쪽<탭>오른쪽'(두 끝을 잇는 선). g: deptGraph 의 결과, d 의 key 는 그 그물의 업무 열쇠.
 */
export function deptIn(d, sel, g, comp = '') {
  if (!sel) return true; if (sel.startsWith('l:')) return sel.slice(2).split('\t').every(id => deptIn(d, id, g, comp));
  const id = sel.slice(2); if (sel.startsWith('t:')) return d.key === id; if (sel.startsWith('p:')) return d.who === id;
  return deptOrgsOf(d, comp).some(o => (g.orgs.some(x => x.id === o && !x.more) ? o : '기타 기관') === id);
}
/** 눈여겨볼 업무. busy: 최근 7일이 평소 한 주의 두 배 이상, quiet: 꾸준하던 업무가 3주 넘게 문서 없음, solo: 기간 내내 한 사람만 문서를 쓴 업무. */
export function deptSigns(g, today = '') {
  const t0 = dayNumber(today), real = g.tasks.filter(t => !t.few), span = Math.max(1, g.weeks.length - 1), usual = t => (t.n - t.recent) / span;
  return {busy: real.filter(t => t.recent >= 4 && t.recent >= 2 * usual(t)).sort((a, b) => b.recent - a.recent).map(t => ({...t, usual: Math.round(usual(t) * 10) / 10})), quiet: real.filter(t => t.n >= 8 && t0 - dayNumber(t.last) > 21).map(t => ({...t, days: t0 - dayNumber(t.last)})), solo: real.filter(t => t.n >= 10 && t.who.length === 1)};
}
export const deptSize = (n, max) => (n ? Math.round(20 + 46 * Math.sqrt(n / Math.max(1, max))) : 10);
/** 자리. 가운데에 단위업무마다 한 띠로 업무 원을 놓고, 왼쪽 기관과 오른쪽 사람은 이어진 업무의 높이 순서로 고르게 둔다. */
export function deptLayout(g, w, fit = Infinity) {
  const left = 176, right = w - 156, max = Math.max(1, ...g.tasks.map(t => t.n)), at = {}, bands = []; let y = 0;
  // 화면에 다 안 들어가면(fit) 띠 머리·줄 사이를 이름이 겹치지 않는 데까지만 좁힌다
  const lines = g.groups.map(name => { let n = 0, used = 0; for (const t of g.tasks.filter(t => t.group === name)) { const cell = Math.max(deptSize(t.n, max) + 18, 92); if (!n || used + cell > right - left) { n++; used = 0; } used += cell; } return n; });
  const rowsAll = lines.reduce((a, b) => a + b, 0), circles = g.groups.reduce((sum, name) => sum + g.tasks.filter(t => t.group === name).reduce((h, t) => Math.max(h, deptSize(t.n, max)), 0), 0); // 줄이 하나일 때 정확하고, 여러 줄이면 넉넉히 좁힌다
  const room = g.groups.length * 40 + rowsAll * 30, tight = g.groups.length * 28 + rowsAll * 22, k = Math.min(1, Math.max(0, (circles + room - fit) / Math.max(1, room - tight)));
  const HEAD = Math.floor(32 - 8 * k), ROW = Math.floor(30 - 8 * k), BAND = Math.floor(8 - 4 * k);
  for (const name of g.groups) {
    const list = g.tasks.filter(t => t.group === name).map(t => ({t, d: deptSize(t.n, max)})), rows = [[]]; let used = 0;
    for (const x of list) { const cell = Math.max(x.d + 18, 92); if (used + cell > right - left && rows[rows.length - 1].length) { rows.push([]); used = 0; } rows[rows.length - 1].push({...x, cell}); used += cell; }
    const top = y; y += HEAD; for (const r of rows) { const h = Math.max(...r.map(x => x.d)), wide = r.reduce((s, x) => s + x.cell, 0), gap = Math.min(26, (right - left - wide) / Math.max(1, r.length)); let x0 = left + (right - left - wide - gap * (r.length - 1)) / 2; for (const x of r) { at['t:' + x.t.key] = {x: Math.round(x0 + x.cell / 2), y: Math.round(y + h / 2), d: x.d}; x0 += x.cell + gap; } y += h + ROW; }
    bands.push({name, y: top, h: y - top}); y += BAND;
  }
  const height = Math.max(y, 30 * Math.max(g.people.length, g.orgs.length) + 24), mean = (id, end) => { let s = 0, n = 0; for (const l of g.links) { const o = l[end] === id ? l[end === 'a' ? 'b' : 'a'] : ''; if (o && at[o]) { s += at[o].y * l.n; n += l.n; } } return n ? s / n : height / 2; };
  const place = (ids, end, x) => { const l = ids.map(id => [id, mean(id, end)]).sort((a, b) => a[1] - b[1]), step = height / l.length; l.forEach(([id], i) => { at[id] = {x, y: Math.round(step * (i + .5))}; }); };
  place(g.orgs.map(o => 'o:' + o.id), 'a', 134); place(g.people.map(p => 'p:' + p.id), 'b', w - 106);
  return {at, bands, height, max};
}

// ---------- 시간 띠(할 일 일정표, 홈의 지금 흐름) ----------
/** 글자 폭 어림(13px): 한글은 13, 영문·숫자·빈칸은 7.4 */
export const riverText = s => [...String(s || '')].reduce((n, ch) => n + (ch.charCodeAt(0) < 0x2000 ? 7.4 : 13), 0);
/**
 * 할 일을 날짜 위에 놓고, 막대와 이름이 겹치지 않게 줄을 나눈다. 자리는 오늘 0시를 0으로 한 날수다.
 * items: [{id, start, due, state: todo|doing|late|done, w: 이름표 폭(px)}], px: 하루의 폭, now: 오늘 가운데 지난 부분(0~1)
 * 한 건: {id, d: 시작, n: 날수, end: 이름표가 붙는 자리, trail: 지금까지 밀린 길이나 지금부터 다가오는 길 [어디서, 어디까지] 또는 null, soon: 이레 안, lane}
 */
export function riverLay(items = [], {today = '', px = 40, now = 0.5} = {}) {
  const t0 = dayNumber(today), out = [], ends = [];
  for (const t of items) {
    const due = flowYmd(t.due || t.start), from = flowYmd(t.start || t.due); if (!due || !from) continue;
    const b = Math.max(dayNumber(due), dayNumber(from)), a = Math.min(dayNumber(due), dayNumber(from)), d = a - t0, n = b - a + 1, stop = d + n, late = t.state === 'late' && stop <= 1;
    const trail = t.state === 'done' ? null : late ? [Math.min(stop, now), now] : d > now ? [now, d] : null;
    out.push({id: t.id, d, n, left: b - t0, late, done: t.state === 'done', end: late ? Math.max(stop, now) : stop, trail, soon: !!trail && !late && d <= 7, w: t.w || 0});
  }
  const from = x => (x.soon ? Math.min(x.d, now) : x.d);
  out.sort((a, b) => a.done - b.done || from(a) - from(b) || a.left - b.left || String(a.id).localeCompare(String(b.id)));
  let base = 0; // 끝낸 일은 남은 일 아래의 줄에 따로 놓는다
  for (const x of out) { if (x.done && !base) base = ends.length; const s = from(x) * px; let k = ends.findIndex((e, i) => i >= (x.done ? base : 0) && e + 14 <= s); if (k < 0) k = ends.length; x.free = ends[k] ?? -1e9; /* 같은 줄 앞 이름표가 끝나는 자리(px) */ ends[k] = x.end * px + 8 + x.w; x.lane = k; }
  return {items: out, lanes: ends.length};
}
