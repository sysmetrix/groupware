// 지급 건의의 표를 그대로 옮기기 (v1.240)
// 표를 비슷하게 다시 그리면 칸 너비·줄 나눔·테두리가 올린 문서와 달라진다("판/타스틱", "대상 및 인/원"). 그래서 틀로 고른 건의의 HWPML에서 표를 꺼내 칸의 글자만 바꾼다.
// 순수 함수: 문자열만 다루고 화면·네트워크를 쓰지 않는다. 표의 짜임을 알아보지 못하면 null을 돌려주고, 부르는 쪽이 기본 표를 쓴다.
import {paymentRowAmount, payCount, textWidthPt} from './draft-model.mjs';

const tblAttr = (tag, k) => (String(tag).match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
const tblSet = (tag, k, v) => tag.replace(new RegExp('(\\b' + k + '=")[^"]*'), (_, a) => a + v);
const tblEsc = s => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
const tblUn = s => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({lt: '<', gt: '>', quot: '"', apos: "'", amp: '&'})[e]);
const tblText = s => tblUn([...String(s).matchAll(/<CHAR>([\s\S]*?)<\/CHAR>/g)].map(m => (/<LINEBREAK/.test(m[1]) ? ' ' : m[1].replace(/<[^>]*>/g, ' '))).join('')).replace(/\s+/g, ' ').trim();
const tblWon = n => Math.round(Number(n) || 0).toLocaleString('ko-KR');
const tblFlat = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const TBL_COLS = [['when', /^(?:일시|일자|날짜|기간|일정)$/], ['place', /^장소$/], ['who', /^(?:대상및인원|대상|인원|참가인원)$/], ['calc', /^산출(?:내역|근거)$/], ['amount', /^금액$/], ['note', /^비고$/]];

/** '산출내역'을 머리글로 가진 가장 안쪽 표와 그 짜임. 단위 줄은 없을 수도 있다. */
function tblParse(xml) {
  const s = String(xml || '');
  for (let i = s.indexOf('산출'); i >= 0; i = s.indexOf('산출', i + 1)) {
    const a = s.lastIndexOf('<TABLE', i), z = s.indexOf('</TABLE>', i); if (a < 0 || z < 0 || s.slice(a, i).includes('</TABLE>') || s.slice(a + 6, z).includes('<TABLE')) continue;
    const t = s.slice(a, z + 8), rows = [...t.matchAll(/<ROW\b[^>]*>([\s\S]*?)<\/ROW>/g)].map(m => [...m[1].matchAll(/(<CELL\b[^>]*>)([\s\S]*?)<\/CELL>/g)].map(c => ({tag: c[1], inner: c[2], col: +tblAttr(c[1], 'ColAddr'), span: +tblAttr(c[1], 'ColSpan') || 1, rs: +tblAttr(c[1], 'RowSpan') || 1, h: +tblAttr(c[1], 'Height') || 0, text: tblText(c[2])})));
    const hi = rows.findIndex(r => r.some(c => /^산출/.test(c.text)) && r.some(c => /^장\s*소$/.test(c.text))), ti = rows.length - 1;
    if (hi < 0 || ti - hi < 2 || !/^합\s*계$/.test(rows[ti][0]?.text || '')) continue;
    const at = {}, heads = {};
    for (const c of rows[hi]) { const k = TBL_COLS.find(([, re]) => re.test(c.text.replace(/\s+/g, ''))); if (!k || k[0] in at || (c.span > 1 && k[0] !== 'calc') || c.span > 2) return null; at[k[0]] = c.col; heads[k[0]] = c.text; if (c.span === 2) { if ('amount' in at) return null; at.amount = c.col + 1; } }
    if (!['when', 'place', 'who', 'calc', 'amount'].every(k => k in at)) return null;
    const body = rows.slice(hi + 1, ti), proto = {};
    for (const k of Object.keys(at)) { proto[k] = body.flat().find(c => c.col === at[k] && c.span === 1); if (!proto[k]) return null; }
    if (!rows[ti].some(c => c.col === at.amount)) return null;
    return {s, a, z: z + 8, t, rows, hi, ti, at, heads, proto, first: body[0]};
  }
  return null;
}
/** 틀 표에서 준비 창에 미리 채울 것. cols: 비고 열이 있으면 'note', 없으면 'amount'(비고는 식 앞에 붙는다). */
export function payTableBase(xml) {
  const p = tblParse(xml); if (!p) return null;
  const calc = p.first.find(c => c.col === p.at.calc) || p.proto.calc, note = p.first.find(c => c.col === p.at.note) || p.proto.note;
  return {cols: 'note' in p.at ? 'note' : 'amount', note: 'note' in p.at ? note.text.replace(/^-$/, '') : tblFlat((calc.text.match(/^(.*?)\s*\d[\d,]*\s*[×xX*]/) || [])[1]), head: p.heads.when};
}

const TBL_WHEN = /((?:20)?\d{2}\.)(?=\s*\d{1,2}\.\s*\d{1,2}\.)|(\d{1,2}\.\s*(?:\d{1,2}\.)?\s*(?:\([^)]{1,3}\))?(?:\s*[~∼–-](?!\S*:))?)|(\d{1,2}:\d{2}\s*[~∼–-]\s*\d{1,2}:\d{2})|(\d{1,2}:\d{2}(?:\s*[~∼–-])?)|(<[^>]*>)|(\S+)/g;
/** 일시 칸의 줄 나눔(\v). 한 줄에 들어가면 그대로, 아니면 날짜와 시간 사이에서 나누고 넘치는 날짜는 연도 뒤·'~' 뒤·'<' 앞에서 나눈다. 빈칸 말고는 바꾸지 않는다. */
export function payWhenLines(text, room, em = 11 / 12) {
  const t = tblFlat(text), w = s => textWidthPt(s) * em, fits = s => w(s) <= room + 0.5; if (!t || fits(t)) return t;
  const raw = []; let end = 0;
  for (const m of t.matchAll(TBL_WHEN)) { raw.push({gap: t.slice(end, m.index), s: m[0].trim(), kind: m[1] ? 'year' : m[2] ? 'date' : m[3] ? 'range' : ''}); end = m.index + m[0].trimEnd().length; }
  const unit = [];
  for (const u of raw) { const y = unit.at(-1); if (y && y.kind === 'year' && u.kind === 'date' && fits(y.s + u.gap + u.s)) { y.s += u.gap + u.s; y.kind = 'date'; } else unit.push({...u, s: u.kind === 'range' && !fits(u.s) ? u.s.replace(/\s+/g, '') : u.s}); }
  const out = []; let last = '';
  for (const u of unit) { const cur = out.at(-1); if (cur !== undefined && !(last === 'date' && u.kind === 'range') && !(last !== 'year' && u.kind === 'year') && fits(cur + u.gap + u.s)) out[out.length - 1] = cur + u.gap + u.s; else out.push(u.s); last = u.kind; }
  return out.join('\v');
}
// 칸의 틀(너비·테두리·여백)과 첫 문단·첫 글자 모양만 남기고 글을 바꾼다.
const tblRefill = (c, text) => {
  const po = (c.inner.match(/<P\b[^>]*?(?=\/?>)/) || ['<P ParaShape="0" Style="0"'])[0].trimEnd() + '>', cs = tblAttr((c.inner.match(/<TEXT\b[^>]*>/) || [''])[0], 'CharShape') || '0', list = (c.inner.match(/<PARALIST\b[^>]*?(?=\/?>)/) || ['<PARALIST'])[0].trimEnd() + '>';
  const run = x => `<TEXT CharShape="${cs}">${x}</TEXT>`, body = String(text ?? '').split('\v').map(l => run(l ? `<CHAR>${tblEsc(l)}</CHAR>` : '<CHAR/>')).join(run('<CHAR><LINEBREAK/></CHAR>'));
  return {...c, inner: `${(c.inner.match(/<CELLMARGIN\b[^>]*\/>/) || [''])[0]}${list}${po}${body}</P></PARALIST>`};
};
const tblCell = (c, set = {}) => Object.entries(set).reduce((t, [k, v]) => tblSet(t, k, v), c.tag) + c.inner + '</CELL>';
/** 칸 안 폭(pt)과 글자 폭 배율(12pt 기준, 자간 포함). */
function tblRoom(p, c) {
  const m = (c.inner.match(/<CELLMARGIN\b[^>]*>/) || [''])[0], id = tblAttr((c.inner.match(/<TEXT\b[^>]*>/) || [''])[0], 'CharShape');
  const shape = (p.s.match(new RegExp('<CHARSHAPE\\b(?=[^>]*\\bId="' + id + '")[^>]*>[\\s\\S]*?</CHARSHAPE>')) || [''])[0], sp = Number(tblAttr((shape.match(/<CHARSPACING\b[^>]*>/) || [''])[0], 'Hangul')) || 0;
  return {room: (Number(tblAttr(c.tag, 'Width')) - (Number(tblAttr(m, 'Left')) || 0) - (Number(tblAttr(m, 'Right')) || 0)) / 100, em: (Number(tblAttr(shape, 'Height')) || 1100) / 1200 * (1 + sp / 100)};
}
/** 틀의 표에 새 내역을 넣은 HWPML(편집기의 SetTextFile 'HWPML2X' insertfile용). rows: [{when, place, who, unit, count, note}] */
export function payTableXml(xml, rows = []) {
  const p = tblParse(xml), list = (Array.isArray(rows) ? rows : []).filter(r => r && (r.when || r.place || r.who || paymentRowAmount(r))); if (!p || !list.length) return null;
  const pa = p.s.lastIndexOf('<P ', p.a), ba = p.s.indexOf('<BODY'), bz = p.s.lastIndexOf('</BODY>'); if (pa < 0 || ba < 0 || bz < 0 || ba > pa || p.s.lastIndexOf('</P>', p.a) > pa) return null;
  const hasNote = 'note' in p.at, {room, em} = tblRoom(p, p.proto.when), total = list.reduce((s, r) => s + paymentRowAmount(r), 0), rowH = Math.round(Math.max(...Object.values(p.proto).map(c => c.h / c.rs))), top = +tblAttr(p.rows[p.hi][0].tag, 'RowAddr') + 1;
  const val = list.map(r => { const n = paymentRowAmount(r), note = tblFlat(r.note), calc = n ? `${tblWon(String(r.unit ?? '').replace(/[^\d.]/g, ''))}×${payCount(r.count).label} =` : ''; return {when: tblFlat(r.when), place: tblFlat(r.place), who: tblFlat(r.who), calc: hasNote ? calc : tblFlat(note + ' ' + calc), amount: n ? tblWon(n) : '', note}; });
  // 일시·장소·인원이 비었거나 윗줄과 같으면 세로로 합친다. 비고는 같은 말일 때만.
  const keys = Object.keys(p.at).sort((x, y) => p.at[x] - p.at[y]), spans = {};
  for (const k of keys) { spans[k] = []; let from = 0; val.forEach((v, i) => { const same = i > 0 && ((/^(?:when|place|who)$/.test(k) && (!v[k] || v[k] === val[from][k])) || (k === 'note' && v[k] && v[k] === val[from][k])); if (same) spans[k][from]++; else { from = i; spans[k][i] = 1; } }); }
  const bodyRows = val.map((v, i) => '<ROW>' + keys.filter(k => spans[k][i]).map(k => tblCell(tblRefill(p.proto[k], k === 'when' ? payWhenLines(v.when, room, em) : v[k]), {RowAddr: top + i, RowSpan: spans[k][i], Height: rowH * spans[k][i]})).join('') + '</ROW>');
  const keep = p.rows.slice(0, p.hi + 1).map(r => '<ROW>' + r.map(c => tblCell(c)).join('') + '</ROW>');
  const sum = '<ROW>' + p.rows[p.ti].map((c, i) => tblCell(i === 0 || (c.col === p.at.note && /^-?$/.test(c.text)) ? c : tblRefill(c, c.col === p.at.amount ? tblWon(total) : c.col === p.at.note ? '-' : ''), {RowAddr: top + list.length})).join('') + '</ROW>';
  const rowHeight = r => Math.max(0, ...r.map(c => c.h / c.rs)), height = Math.round([...p.rows.slice(0, p.hi + 1), p.rows[p.ti]].reduce((s, r) => s + rowHeight(r), 0) + rowH * list.length);
  const oe = p.t.indexOf('>') + 1, open = tblSet(p.t.slice(0, oe), 'RowCount', p.hi + 2 + list.length), head = p.t.slice(oe, p.t.search(/<ROW\b/)).replace(/<SIZE\b[^>]*>/, x => tblSet(x, 'Height', height)), end = p.t.slice(p.t.lastIndexOf('</ROW>') + 6);
  const po = p.s.slice(pa, p.s.indexOf('>', pa) + 1), tx = p.s.slice(p.s.lastIndexOf('<TEXT', p.a), p.a).match(/<TEXT\b[^>]*>/)[0];
  return {xml: p.s.slice(0, ba) + '<BODY><SECTION Id="0">' + po + tx + open + head + keep.join('') + bodyRows.join('') + sum + end + '</TEXT></P></SECTION></BODY>' + p.s.slice(bz + 7), total, rows: list.length};
}
