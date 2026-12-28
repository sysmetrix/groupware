// GW 비서 · 왼쪽 메뉴 즐겨찾기(자주 쓰는 웹서비스 바로가기) 순수 함수. 저장·화면은 wc/core/fav.js.
// 원칙: http·https 주소만 받는다 / 아이디·비밀번호가 든 주소는 받지 않는다 / 사이트 아이콘을 받으려고 바깥에 주소를 보내지 않는다(이름 첫 글자로 표시).

export const FAV_MAX = 30;   // 담을 수 있는 수
export const FAV_SHOW = 5;   // 메뉴에 바로 보이는 최대 수(화면이 낮으면 화면 쪽에서 더 줄인다)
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
const favChar = s => { const x = [...new Intl.Segmenter('ko').segment(String(s ?? '').trim())][0]; return x ? x.segment.slice(0, 12) : ''; };
/** 아이콘 자리에 쓰는 한 글자. 따로 정하지 않으면 이름 첫 글자. */
export const favMark = f => (favChar(f.mark) || favChar(f.name)).toUpperCase();
const favName = (name, url) => (String(name ?? '').replace(/\s+/g, ' ').trim() || favHost(url).split('.')[0]).slice(0, FAV_NAME).trim();
// 같은 주소는 어느 PC·탭에서 넣어도 같은 id가 되어 합칠 때 겹치지 않는다.
const favId = (url, used) => { let h = 5381; for (const c of url) h = (h * 33 + c.codePointAt(0)) >>> 0; let id = 'f' + h.toString(36); while (used.has(id)) id += 'x'; return id; };
const favItem = (id, name, url, mark) => ({id, name: favName(name, url), url, ...(favChar(mark) ? {mark: favChar(mark)} : {})});

/** 저장된 값이나 파일 내용을 믿을 수 있는 목록으로. 잘못된 주소·겹친 주소는 버린다. */
export function favClean(list) {
  const out = [], ids = new Set(), urls = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    if (out.length >= FAV_MAX) break;
    if (!x || typeof x !== 'object') continue;
    const r = favUrl(x.url);
    if (!r.ok || urls.has(r.url)) continue;
    const id = typeof x.id === 'string' && /^f[a-z0-9]{1,24}$/.test(x.id) && !ids.has(x.id) ? x.id : favId(r.url, ids);
    ids.add(id); urls.add(r.url); out.push(favItem(id, x.name, r.url, x.mark));
  }
  return out;
}
/** 추가. {ok, list, item} 또는 {ok: false, error} */
export function favAdd(list, {name = '', url = '', mark = ''} = {}) {
  const cur = favClean(list), r = favUrl(url);
  if (!r.ok) return r;
  const same = cur.find(f => f.url === r.url);
  if (same) return {ok: false, error: `이미 있는 주소입니다: ${same.name}`};
  if (cur.length >= FAV_MAX) return {ok: false, error: `${FAV_MAX}개까지 담을 수 있습니다. 쓰지 않는 것을 지운 뒤 추가하세요.`};
  const item = favItem(favId(r.url, new Set(cur.map(f => f.id))), name, r.url, mark);
  return {ok: true, list: [...cur, item], item};
}
/** 고치기. id와 자리는 그대로 둔다. */
export function favEdit(list, id, {name = '', url = '', mark = ''} = {}) {
  const cur = favClean(list), r = favUrl(url);
  if (!r.ok) return r;
  if (!cur.some(f => f.id === id)) return {ok: false, error: '다른 탭에서 지운 즐겨찾기입니다.'};
  const same = cur.find(f => f.url === r.url && f.id !== id);
  if (same) return {ok: false, error: `이미 있는 주소입니다: ${same.name}`};
  const item = favItem(id, name, r.url, mark);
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