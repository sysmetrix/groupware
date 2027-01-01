// GW 비서 · 왼쪽 메뉴 즐겨찾기(자주 쓰는 웹서비스 바로가기) 순수 함수. 저장·화면은 wc/core/fav.js.
// 원칙: http·https 주소만 받는다 / 아이디·비밀번호가 든 주소는 받지 않는다 / 사이트 아이콘을 받으려고 다른 회사 서버에 주소를 보내지 않는다(찾는 순서는 wc/core/fav-icon.js, 끝내 없으면 이름 첫 글자).

import {tdMetaCompose, favSyncIsRecord} from './todo-plan.mjs';

export const FAV_MAX = 30;   // 담을 수 있는 수
export const FAV_NAME = 24;  // 이름 길이

/** 적은 주소를 검사해 정리한다. {ok, url} 또는 {ok: false, error} */
export function favUrl(raw) {
  const bad = error => ({ok: false, error});
  let s = String(raw ?? '').trim();
  if (!s) return bad('주소를 적어 주세요.');
  if (/^(?:javascript|data|vbscript|file|blob|about|mailto|tel|ftp|chrome|edge):/i.test(s)) return bad('웹 주소(https://…)만 넣을 수 있습니다.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { return bad('주소 모양이 맞지 않습니다. 예) https://example.com'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return bad('웹 주소(https://…)만 넣을 수 있습니다.');
  if (u.username || u.password) return bad('아이디나 비밀번호가 든 주소는 넣을 수 없습니다.');
  const host = s.replace(/^[^/]*\/\//, '').split(/[/?#]/)[0]; // 숫자만 적으면 브라우저가 0.0.0.3 같은 주소로 바꾸므로 적은 그대로 본다
  if (!host.includes('.') && u.hostname !== 'localhost' && !host.startsWith('[')) return bad('주소 모양이 맞지 않습니다. 예) https://example.com');
  if (u.href.length > 2000) return bad('주소가 너무 깁니다.');
  return {ok: true, url: u.href};
}
/** 화면에 보일 사이트 이름(www. 뺌). */
export const favHost = url => { try { return new URL(url).host.replace(/^www\./, ''); } catch { return ''; } };
const favChar = s => { const x = [...new Intl.Segmenter('ko').segment(String(s ?? '').replace(/[⟦⟧]/g, '').trim())][0]; return x ? x.segment.slice(0, 12) : ''; };
/** 아이콘 자리에 쓰는 한 글자. 따로 정하지 않으면 이름 첫 글자. */
export const favMark = f => (favChar(f.mark) || favChar(f.name)).toUpperCase();
const favName = (name, url) => (String(name ?? '').replace(/[⟦⟧]/g, '').replace(/\s+/g, ' ').trim() || favHost(url).split('.')[0]).slice(0, FAV_NAME).trim();
// 같은 주소는 어느 PC·탭에서 넣어도 같은 id가 되어 합칠 때 겹치지 않는다.
const favHash = s => { let h = 5381; for (const c of s) h = (h * 33 + c.codePointAt(0)) >>> 0; return h.toString(36); };
const favId = (url, used) => { let id = 'f' + favHash(url); while (used.has(id)) id += 'x'; return id; };
const favItem = (id, name, url, mark, open) => ({id, name: favName(name, url), url, ...(favChar(mark) ? {mark: favChar(mark)} : {}), ...(open === 'win' || open === 'in' ? {open} : {})});

// ---------- 여는 방식 (v1.286, 2026-12-30 사용자 요청) ----------
// 즐겨찾기마다 open: 없으면 새 탭, 'win' 새 창, 'in' 비서 안.
export const FAV_HOWS = [['tab', '새 탭'], ['win', '새 창'], ['in', '비서 안']];
// 다른 화면 안에 보이는 것을 막은 사이트(2026-12-30 응답 머리말 X-Frame-Options·frame-ancestors로 확인). 여기 없는 사이트는 사용자가 화면을 보고 고른다(wc/core/fav-box.js).
const FAV_NO_FRAME = ['bwyf-kpi.vercel.app', 'google.com', 'mail.google.com', 'drive.google.com', 'docs.google.com', 'calendar.google.com', 'gemini.google.com', 'notebooklm.google.com', 'accounts.google.com', 'youtube.com', 'github.com', 'naver.com', 'chatgpt.com', 'claude.ai', 'perplexity.ai', 'notion.so', 'notion.com', 'figma.com', 'instagram.com', 'facebook.com', 'outlook.live.com', 'vercel.com', 'g2b.go.kr'];
/** 비서 안에서 열 수 없는 까닭. 열 수 있거나 모르면 빈 값. */
export function favNoFrame(url) {
  let u; try { u = new URL(url); } catch { return '주소를 확인할 수 없습니다'; }
  if (u.protocol !== 'https:') return '보안 연결(https)이 아닌 주소는 비서 안에서 열 수 없습니다';
  if (u.hostname === 'gw.bwyf.or.kr') return '그룹웨어 화면은 비서 안에서 다시 열 수 없습니다';
  return FAV_NO_FRAME.includes(favHost(url)) && !/\/embed(?:\/|$)/.test(u.pathname) && u.searchParams.get('embedded') !== 'true' ? '이 사이트는 다른 화면 안에서 여는 것을 막아 두었습니다' : '';
}
/** 실제로 열 방식. 비서 안에서 열 수 없는 사이트는 새 탭. */
export const favOpenAs = f => f.open === 'in' && favNoFrame(f.url) ? 'tab' : f.open || 'tab';
/** 하나의 여는 방식을 바꾼다. */
export const favHow = (list, id, open) => favClean(favClean(list).map(f => f.id === id ? {...f, open} : f));
/** 모두 바꾼다. 비서 안에서 열 수 없는 것은 그대로 둔다. */
export const favHowAll = (list, open) => favClean(favClean(list).map(f => open === 'in' && favNoFrame(f.url) ? f : {...f, open}));
/** 모두 같은 방식이면 그 방식, 섞였으면 빈 값. 비서 안에서 열 수 없는 것은 '비서 안'을 가를 때 세지 않는다. */
export const favHowOf = list => (FAV_HOWS.find(([m]) => list.some(f => favOpenAs(f) === m) && list.every(f => favOpenAs(f) === m || (m === 'in' && favNoFrame(f.url)))) || [''])[0];

/** 저장된 값이나 파일 내용을 믿을 수 있는 목록으로. 잘못된 주소·겹친 주소는 버린다. */
export function favClean(list, max = FAV_MAX) {
  const out = [], ids = new Set(), urls = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    if (out.length >= max) break;
    if (!x || typeof x !== 'object') continue;
    const r = favUrl(x.url);
    if (!r.ok || urls.has(r.url)) continue;
    const id = typeof x.id === 'string' && /^f[a-z0-9]{1,24}$/.test(x.id) && !ids.has(x.id) ? x.id : favId(r.url, ids);
    ids.add(id); urls.add(r.url); out.push(favItem(id, x.name, r.url, x.mark, x.open));
  }
  return out;
}
/** 기본 즐겨찾기(2026-12-30 사용자 결정). 아직 손대지 않은 사람에게 보이며, 누구나 고치고 지울 수 있다. */
export const FAV_DEFAULTS = favClean([
  {name: 'KPI 실적관리', url: 'https://bwyf-kpi.vercel.app/'},
  {name: '설문 분석기', url: 'https://youth-survey-tool.vercel.app/'},
  {name: '한글 변환기', url: 'https://to-hwpx.vercel.app/#/start'},
]);
/** 화면에 보일 목록. own: 이 사람이 목록을 바꾼 적이 있음(그러면 비어 있어도 그대로 둔다). */
export const favShown = (list, own) => { const l = favClean(list); return l.length || own ? l : favClean(FAV_DEFAULTS); };
/** 목록에 없는 기본 즐겨찾기. */
export const favMissing = list => { const has = new Set(favClean(list).map(f => f.url)); return FAV_DEFAULTS.filter(f => !has.has(f.url)); };
/** 사이트 아이콘으로 써도 되는 그림 값인지(확장이 준 PNG만). */
export const favIconOk = d => typeof d === 'string' && d.length < 30000 && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(d);
/** 흰 바탕에서 보이지 않는 밝은 아이콘인지. px: RGBA 값 배열. 보이는 점이 거의 다 밝고 뒤가 비어 있을 때만. */
export function favIconPale(px) {
  let seen = 0, pale = 0; const all = px.length / 4;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 60) { seen++; if (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2] > 215) pale++; }
  return seen > 0 && seen < all * 0.95 && pale / seen > 0.9;
}
/** 사이트 첫 자리의 아이콘 주소. 내부망·IP·http 주소는 브라우저가 권한을 묻거나 막으므로 비운다. */
export function favIconSite(url) {
  let u; try { u = new URL(url); } catch { return ''; }
  if (u.protocol !== 'https:' || !u.hostname.includes('.') || /^[\d.]+$|^\[|\.(?:local|internal|lan|home|localhost)$/i.test(u.hostname)) return '';
  return u.origin + '/favicon.ico';
}
/** 추가. {ok, list, item} 또는 {ok: false, error} */
export function favAdd(list, {name = '', url = '', mark = '', open = ''} = {}) {
  const cur = favClean(list), r = favUrl(url);
  if (!r.ok) return r;
  const same = cur.find(f => f.url === r.url);
  if (same) return {ok: false, error: `이미 있는 주소입니다: ${same.name}`};
  if (cur.length >= FAV_MAX) return {ok: false, error: `${FAV_MAX}개까지 담을 수 있습니다. 쓰지 않는 것을 지운 뒤 추가하세요.`};
  const item = favItem(favId(r.url, new Set(cur.map(f => f.id))), name, r.url, mark, open);
  return {ok: true, list: [...cur, item], item};
}
/** 고치기. id와 자리, 여는 방식은 그대로 둔다. */
export function favEdit(list, id, {name = '', url = '', mark = ''} = {}) {
  const cur = favClean(list), r = favUrl(url);
  if (!r.ok) return r;
  if (!cur.some(f => f.id === id)) return {ok: false, error: '다른 탭에서 지운 즐겨찾기입니다.'};
  const same = cur.find(f => f.url === r.url && f.id !== id);
  if (same) return {ok: false, error: `이미 있는 주소입니다: ${same.name}`};
  const item = favItem(id, name, r.url, mark, cur.find(f => f.id === id).open);
  return {ok: true, list: cur.map(f => f.id === id ? item : f), item};
}
/** d만큼 옮긴다(-1 위, 1 아래). 끝이면 그대로. */
export function favMove(list, id, d) {
  const cur = favClean(list), i = cur.findIndex(f => f.id === id), j = i + d;
  if (i < 0 || j < 0 || j >= cur.length) return cur;
  const next = [...cur]; next.splice(j, 0, next.splice(i, 1)[0]);
  return next;
}
export const favDrop = (list, id) => favClean(list).filter(f => f.id !== id);
/** 지운 것을 원래 자리에 되돌린다. 그 사이 바뀐 다른 항목은 지키며, 자리가 다 찼으면 그대로 둔다. */
export function favPut(list, item, index) {
  const cur = favClean(list); if (cur.length >= FAV_MAX) return cur;
  cur.splice(Math.max(0, Math.min(index, cur.length)), 0, item);
  return favClean(cur);
}
/** 가져오기: 지금 목록을 지키고 없는 주소만 뒤에 더한다. */
export const favMerge = (list, more) => favClean([...favClean(list), ...favClean(more)]);
// ---------- 다른 PC와 맞추기 (v1.269) ----------
// 그룹웨어 개인 ToDo 하나(FAV_SYNC_TITLE, 완료 상태)의 정보 묶음 fav: {h: 확인값, l: [[이름, 주소(https:// 뺌), 표시 글자, id]], m: 줄마다 여는 방식 한 글자(t 새 탭, w 새 창, i 비서 안)}. 뒤의 빈 칸은 뺀다.
// m 은 v1.286부터 쓴다. 예전 버전이 고쳐 쓴 기록에는 없으므로, 그때는 이 PC가 아는 방식을 지킨다(favSyncOpens).
const FAV_SYNC_MEMO = 'GW 비서가 집·사무실·노트북에서 왼쪽 메뉴 즐겨찾기를 맞추는 데 씁니다. 지우면 다음에 GW 비서를 열 때 다시 만들어집니다.';
const FAV_ROOM = 999; // 합치는 동안에는 개수로 자르지 않는다(넘치면 알리고 멈춘다)
const favCell = f => [f.name, f.url, f.mark || '', f.open || ''].join('\n');
/** 이름·주소·표시 글자·여는 방식·순서가 모두 같은지. */
export const favSame = (a, b) => a.length === b.length && a.every((f, i) => f.id === b[i].id && favCell(f) === favCell(b[i]));
/** 저장할 내용 칸. 1,500자를 넘으면 ok: false. */
export function favSyncCompose(list) {
  const l = favClean(list).map(f => { const row = [f.name, f.url.replace(/^https:\/\//, ''), f.mark || '', f.id === favId(f.url, new Set()) ? '' : f.id]; while (row.length > 2 && !row.at(-1)) row.pop(); return row; });
  return tdMetaCompose(FAV_SYNC_MEMO, {fav: {h: favHash(JSON.stringify(l)), l, m: favClean(list).map(f => (f.open || 't')[0]).join('')}});
}
/** 두 PC가 동시에 만들어 쓰지 않게 된 기록. 다시 읽지 않는다. */
export const favSyncRetire = () => tdMetaCompose('GW 비서가 더는 쓰지 않는 즐겨찾기 기록입니다. 지워도 됩니다.', {fav: {x: 1}}).text;
export const favSyncRetired = t => !!(favSyncIsRecord(t) && t.meta && t.meta.fav && t.meta.fav.x === 1);
/** 기록들 → {list, ok}. 기록이 없으면 null. ok가 false면 내용이 망가져 '없는 것 = 삭제한 것'으로 볼 수 없다. */
export function favSyncRead(records = []) {
  const live = records.filter(t => favSyncIsRecord(t) && !favSyncRetired(t));
  if (!live.length) return null;
  let ok = true, old = false, all = [];
  for (const t of live) {
    const v = t.meta && t.meta.fav, rows = v && Array.isArray(v.l) ? v.l : null;
    const m = v && typeof v.m === 'string' && rows && v.m.length === rows.length ? v.m : ''; if (!m && rows && rows.length) old = true;
    const l = favClean((rows || []).map((r, i) => Array.isArray(r) ? {name: r[0], url: r[1], mark: r[2], id: r[3], open: {w: 'win', i: 'in'}[m[i]]} : null), FAV_ROOM);
    if (!rows || v.h !== favHash(JSON.stringify(rows))) ok = false; // 한 줄이 빠지거나 글자가 바뀌었다
    all = [...all, ...l];
  }
  return {ok, list: favClean(all, FAV_ROOM), ...(old ? {old} : {})};
}
/** 예전 버전이 쓴 기록(여는 방식이 없음)에 이 PC가 아는 방식을 채운다. */
export const favSyncOpens = (list, local) => { const m = new Map(favClean(local, FAV_ROOM).map(f => [f.id, f.open])); return favClean(list, FAV_ROOM).map(f => m.get(f.id) ? {...f, open: m.get(f.id)} : f); };
/** 비교 기준: 지난번에 맞춘 목록에, 이 PC가 쓰기 시작했고 기록에 그대로 보이는 것을 더한다(결과를 확인하기 전이라도 이 PC가 넣은 것임을 안다). */
export function favSyncKnown(base, sent, remote) {
  const now = favClean(remote, FAV_ROOM), r = new Map(now.map(f => [f.id, f]));
  if (sent && favSame(favClean(sent, FAV_ROOM), now)) return now; // 보낸 그대로 저장돼 있다(sent가 없으면 null)
  const mine = favClean(sent, FAV_ROOM).filter(f => r.has(f.id) && favCell(r.get(f.id)) === favCell(f)), ids = new Set(mine.map(f => f.id));
  return [...favClean(base, FAV_ROOM).filter(f => !ids.has(f.id)), ...mine];
}
/**
 * 지난번에 맞춘 목록(base)과 견주어 이 PC(local)와 기록(remote)을 합친다. base가 없으면(처음 맞추거나 다시 켠 PC) 둘 다 남기고, 같은 항목은 기록을 따른다.
 * 한쪽만 고치거나 삭제했으면 그쪽을 따르고, 삭제와 수정이 겹치면 수정한 것을 남기며, 둘 다 고쳤으면 이 PC 것을 쓴다.
 * 돌려주는 값: {list} 또는 정해진 수를 넘으면 {over: 합친 개수}
 */
export function favSyncMerge(base, local, remote) {
  const M = favClean(remote, FAV_ROOM), B = base ? favClean(base, FAV_ROOM) : [];
  const map = l => new Map(l.map(f => [f.id, f])), b = map(B), r = map(M);
  // 주소를 고친 항목은 처음 id를 지키므로, 다른 PC가 옛 주소를 새로 담으면 id가 겹친다. 서로 다른 것이니 이 PC 것에 새 id를 준다.
  const used = new Set([...B, ...M, ...favClean(local, FAV_ROOM)].map(f => f.id));
  const L = favClean(local, FAV_ROOM).map(f => { if (b.has(f.id) || !r.has(f.id) || r.get(f.id).url === f.url) return f; const id = favId(f.url, used); used.add(id); return {...f, id}; }), l = map(L);
  const same = (x, y) => !!x && !!y && favCell(x) === favCell(y);
  const pick = id => {
    const o = b.get(id), x = l.get(id), y = r.get(id);
    if (x && y) return same(x, y) || (o && !same(x, o)) ? x : y; // 기준이 없으면(처음이거나 다시 켠 PC) 기록을 따른다
    return x ? (same(x, o) ? null : x) : same(y, o) ? null : y;
  };
  // 순서: 이 PC에서 순서를 바꿨을 때만 이 PC 순서를, 아니면 기록 순서를 따른다. 한쪽에만 있는 것은 그쪽에서 바로 앞에 있던 것 뒤에 넣는다.
  const both = B.map(f => f.id).filter(id => l.has(id) && r.has(id)), order = list => list.map(f => f.id).filter(id => both.includes(id)).join();
  const moved = both.length > 1 && order(L) !== both.join(), first = moved ? L : M, second = moved ? M : L;
  const ids = first.map(f => f.id);
  second.forEach((f, i) => { if (!ids.includes(f.id)) ids.splice(i ? ids.indexOf(second[i - 1].id) + 1 : base ? 0 : ids.length, 0, f.id); });
  const list = favClean(ids.map(pick).filter(Boolean), FAV_ROOM);
  return list.length > FAV_MAX ? {over: list.length} : {list};
}
