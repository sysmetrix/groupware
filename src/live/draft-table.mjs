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

// ---------- 지출결의서 기안 칸에 건의 표 옮기기 (v1.240) ----------
// 올린 지출결의서의 지급내역 표는 건의의 표를 그대로 옮긴 것이다(결의 금액이 조금 달라도 표는 건의 값 그대로). 결의서 편집기는 HTML이라 HWPML 표를 HTML로 바꾼다.
const TBL_W = 716;
const tblShape = (s, tag, id) => (s.match(new RegExp('<' + tag + '\\b(?=[^>]*\\bId="' + id + '")[^>]*>[\\s\\S]*?</' + tag + '>')) || [''])[0];
const tblBorder = (fill, side) => { const b = (fill.match(new RegExp('<' + side + 'BORDER\\b[^>]*>')) || [''])[0], k = tblAttr(b, 'Type'); return !b || k === 'None' ? 'none' : (parseFloat(tblAttr(b, 'Width')) * 2.835 || 0.34).toFixed(2) + 'pt ' + (/Dash/i.test(k) ? 'dashed' : /Dot/i.test(k) ? 'dotted' : 'solid') + ' #000000'; };
const tblFace = fill => { const v = tblAttr((fill.match(/<WINDOWBRUSH\b[^>]*>/) || [''])[0], 'FaceColor'), n = Number(v); return v === '' || !(n >= 0 && n <= 0xffffff) || n === 0xffffff ? '' : '#' + [n & 255, (n >> 8) & 255, (n >> 16) & 255].map(x => x.toString(16).padStart(2, '0')).join(''); };
// 문단의 글자. 문단 안 줄바꿈은 \v.
const tblPara = p => tblUn([...p.matchAll(/<CHAR>([\s\S]*?)<\/CHAR>|<LINEBREAK\s*\/>/g)].map(m => (m[1] === undefined ? '\v' : /<LINEBREAK/.test(m[1]) ? m[1].split(/\s*<LINEBREAK\s*\/>\s*/).map(x => x.replace(/<[^>]*>/g, '').trim()).join('\v') : m[1].replace(/<[^>]*>/g, ' '))).join(''));
/** 건의의 산출내역 표를 HTML로. rows는 내역 줄의 값(합쳐진 칸은 줄마다 같은 값), texts는 넣은 뒤 다시 읽어 볼 칸 글자, total은 합계 줄 금액. 표를 알아보지 못하면 null. */
export function payTableHtml(xml) {
  const p = tblParse(xml); if (!p) return null;
  const esc4 = x => tblEsc(x).replace(/"/g, '&quot;').replace(/ {2,}/g, m => ' ' + '&nbsp;'.repeat(m.length - 1)), texts = [];
  const full = Math.max(...p.rows.map(r => r.reduce((s, c) => s + (Number(tblAttr(c.tag, 'Width')) || 0), 0))); if (!full) return null;
  const px = n => Math.round(n * TBL_W / full), num = (tag, k) => Number(tblAttr(tag, k)) || 0;
  const td = c => {
    const fill = tblShape(p.s, 'BORDERFILL', tblAttr(c.tag, 'BorderFill')), face = tblFace(fill), m = (c.inner.match(/<CELLMARGIN\b[^>]*>/) || [''])[0], pad = k => Math.round(num(m, k) / 75), va = tblAttr((c.inner.match(/<PARALIST\b[^>]*>/) || [''])[0], 'VertAlign');
    if (c.text) texts.push(c.text);
    const ps = [...c.inner.matchAll(/<P\b([^>]*?)(?:\/>|>([\s\S]*?)<\/P>)/g)].map(q => {
      const ph = tblShape(p.s, 'PARASHAPE', tblAttr('<P' + q[1] + '>', 'ParaShape')), al = tblAttr((ph.match(/<PARASHAPE\b[^>]*>/) || [''])[0], 'Align'), ls = num((ph.match(/<PARAMARGIN\b[^>]*>/) || [''])[0], 'LineSpacing') || 160;
      const ch = tblShape(p.s, 'CHARSHAPE', tblAttr((String(q[2] || '').match(/<TEXT\b[^>]*>/) || [''])[0], 'CharShape') || '0'), pt = (num((ch.match(/<CHARSHAPE\b[^>]*>/) || [''])[0], 'Height') || 1100) / 100, sp = num((ch.match(/<CHARSPACING\b[^>]*>/) || [''])[0], 'Hangul');
      const body = tblPara(q[2] || '').split('\v').map(x => esc4(x.trim())).join('<br>');
      return `<p style="margin:0px;text-align:${{Center: 'center', Right: 'right', Left: 'left'}[al] || 'justify'};line-height:${ls}%"><span style="font-family:굴림체;font-size:${pt}pt;${sp ? `letter-spacing:${(pt * sp / 100).toFixed(2)}pt;` : ''}${/<BOLD\b/.test(ch) ? 'font-weight:bold;' : ''}">${body || '&nbsp;'}</span></p>`;
    }).join('');
    return `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}${c.rs > 1 ? ` rowspan="${c.rs}"` : ''}${face ? ` bgcolor="${face}"` : ''} style="width:${px(num(c.tag, 'Width'))}px;height:${Math.round(c.h / 75)}px;padding:${pad('Top')}px ${pad('Right')}px ${pad('Bottom')}px ${pad('Left')}px;vertical-align:${{Top: 'top', Bottom: 'bottom'}[va] || 'middle'};word-break:keep-all;${['Top', 'Right', 'Bottom', 'Left'].map(k => `border-${k.toLowerCase()}:${tblBorder(fill, k.toUpperCase())};`).join('')}${face ? `background-color:${face};` : ''}">${ps}</td>`;
  };
  // 첫 줄이 통째로 합친 '(단위: 원)' 칸이라, 열 너비를 따로 적지 않으면 모든 열이 같은 너비로 그려진다.
  const wide = {}; for (const c of p.rows.flat()) if (c.span === 1) wide[c.col] = num(c.tag, 'Width'); const cols = Object.keys(wide).map(Number).sort((x, y) => x - y).map(k => `<col style="width:${px(wide[k])}px">`).join('');
  const html = `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;table-layout:fixed;border:none;width:${TBL_W}px"><colgroup>${cols}</colgroup><tbody>${p.rows.map(r => `<tr>${r.map(td).join('')}</tr>`).join('')}</tbody></table>`;
  // 세로로 합친 칸은 걸친 줄마다 같은 값으로 읽는다
  const body = p.rows.slice(p.hi + 1, p.ti), at = (i, k) => { if (!(k in p.at)) return ''; for (let j = i; j >= 0; j--) { const c = body[j].find(x => x.col === p.at[k]); if (c) return c.rs > i - j ? c.text : ''; } return ''; };
  const sum = p.rows[p.ti].find(c => c.col === p.at.amount);
  return {html, rows: body.map((_, i) => Object.fromEntries(['when', 'place', 'who', 'calc', 'amount', 'note'].map(k => [k, at(i, k)]))), total: Number(String(sum.text).replace(/[^\d]/g, '')) || 0, texts};
}
/** 넣은 뒤 다시 읽은 글자에 옮긴 표의 칸 글자가 모두 있는지(빈칸 차이는 보지 않는다). */
export function payTableCheck(text = '', texts = []) { const s = String(text || '').replace(/\s+/g, ''), missing = texts.filter(x => !s.includes(String(x).replace(/\s+/g, ''))); return {ok: !!texts.length && !missing.length, missing}; }
// 과목 이름의 마지막 비목 낱말: '200 경비_201-03 행사운영비' -> 행사운영비, '○ 예시 운영비(출)' -> 운영비. 읽지 못하면 ''.
const COST_WORD = /(사무관리비|공공운영비|행사운영비|업무추진비|교육훈련비|수선유지교체비|수선유지비|일반보상금|참석수당|보상금|회의비|강사비|운영비|인건비|여비|수당|재료비|임차료|수수료|연구용역비|용역비|자산취득비)$/;
const costWord = v => (String(v || '').replace(/\([^)]*\)/g, '').replace(/[^\p{L}\p{N}]/gu, '').match(COST_WORD) || [])[1] || '';
/** 건의의 예산과목과 고른 지난 결의서의 과목 이름을 견준다. same | diff(분명히 다름) | unknown(견줄 값이 없음). want는 건의에 적힌 비목. */
export function expenseBudgetMatch(proposalBody = '', name = '') {
  const line = String(proposalBody || '').split(/\r?\n/).find(l => /예산\s*과목\s*[:：]/.test(l)) || '';
  const want = [...new Set([...line.matchAll(/(?:통계목?|부기)\)\s*(.*?)\s*(?=(?:정책|단위|세부|편성목?|통계목?|부기)\)|$)/g)].map(m => costWord(m[1].replace(/[.\s]*끝\.?\s*$/, ''))).filter(Boolean))], got = costWord(name);
  if (!want.length || !got) return {state: 'unknown', want, got};
  return {state: want.some(w => w === got || w.endsWith(got) || got.endsWith(w)) ? 'same' : 'diff', want, got};
}
