// GW 비서 · 카드 사용내역의 순수 계산 (v1.21).
// briefing.mjs 뒤에 이어 붙어 R.* 로 쓰인다. import, DOM, localStorage를 쓰지 않는다. 이름은 cu* 접두로 겹치지 않게 한다.
// 자료는 BWYFGW.cardUsage()가 돌려준 줄: {date:'YYYYMMDD', time:'HH:MM', card, place, amount, status:'open'|'done'|'other', resolution, ...}

const cduPad = n => String(n).padStart(2, '0');
const cduKst = now => { const k = new Date(now.getTime() + 9 * 3600000); return {y: k.getUTCFullYear(), m: k.getUTCMonth() + 1, d: k.getUTCDate()}; };
const cduYmd = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return `${t.getUTCFullYear()}${cduPad(t.getUTCMonth() + 1)}${cduPad(t.getUTCDate())}`; };

export const CDU_PERIODS = [['month', '이번 달'], ['last', '지난달'], ['m3', '최근 3개월'], ['year', '올해']];
export const CDU_STATES = [['open', '결의 전'], ['done', '결의 완료'], ['all', '전체']];

// 기간 단추의 날짜(한국 시간 기준). custom은 받은 날짜를 그대로 쓰되 형식이 틀리면 이번 달로 돌린다.
export function cduPeriod(kind, now = new Date(), custom = {}) {
  const {y, m, d} = cduKst(now), todayYmd = cduYmd(y, m, d);
  if (kind === 'last') return {kind, from: cduYmd(y, m - 1, 1), to: cduYmd(y, m, 0)};
  if (kind === 'm3') return {kind, from: cduYmd(y, m - 2, 1), to: todayYmd};
  if (kind === 'year') return {kind, from: cduYmd(y, 1, 1), to: todayYmd};
  if (kind === 'custom') {
    const f = String(custom.from || '').replace(/-/g, ''), t = String(custom.to || '').replace(/-/g, '');
    if (/^\d{8}$/.test(f) && /^\d{8}$/.test(t) && f <= t) return {kind, from: f, to: t};
  }
  return {kind: 'month', from: cduYmd(y, m, 1), to: todayYmd};
}

export const cduDash = s => /^\d{8}$/.test(String(s || '')) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : '';
const CDU_WD = ['일', '월', '화', '수', '목', '금', '토'];
export function cduDayLabel(s) {
  if (!/^\d{8}$/.test(String(s || ''))) return '';
  const t = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)));
  return `${+s.slice(4, 6)}/${+s.slice(6, 8)}(${CDU_WD[t.getUTCDay()]})`;
}
export const cduStatusLabel = r => r.status === 'open' ? (r.returned ? '결의 전(회수됨)' : '결의 전') : r.status === 'done' ? `결의 ${r.resolution || r.slip || '반영'}` : '다른 처리(지출결의·계산서)';

/**
 * 취소 전표 짝짓기. 금액이 음수인 줄은 취소·환입이고, 같은 카드·같은 승인번호의 같은 금액 결제만 확실한 짝(pair)이다.
 * 승인번호가 다르고 사용처·금액만 같은 결제는 취소되지 않은 다른 결제일 수 있어 짐작(guess)으로만 알리고, 원래 결제를 '취소됨'으로 보지 않는다.
 * 돌려주는 Map: 줄 → {kind: 'cancel'(음수 줄) | 'canceled'(취소된 원래 결제), pair: 확실한 짝 또는 null, guess: 짐작한 원래 결제 또는 null}.
 */
export function cduCancelMap(rows) {
  const list = (Array.isArray(rows) ? rows : []).filter(Boolean), out = new Map(), n = r => Math.round(Number(r.amount) || 0);
  for (const r of list.filter(x => n(x) < 0)) {
    const same = list.filter(x => n(x) === -n(r) && x.card === r.card && !out.has(x) && String(x.date || '') <= String(r.date || ''));
    const pair = same.find(x => r.approvalNo && x.approvalNo === r.approvalNo) || null;
    const guess = pair ? null : same.filter(x => x.place === r.place).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
    out.set(r, {kind: 'cancel', pair, guess});
    if (pair) out.set(pair, {kind: 'canceled', pair: r});
  }
  return out;
}
/** 앞 기간을 확인하기 시작하는 날: 120일 전과 올해 1월 1일 중 이른 날(YYYYMMDD). 어느 쪽이든 조회 한도(1년) 안이다. */
const CDU_BACK_DAYS = 120;
export function cduBackFrom(now = new Date()) {
  const {y, m, d} = cduKst(now), back = cduYmd(y, m, d - CDU_BACK_DAYS), jan = cduYmd(y, 1, 1);
  return back < jan ? back : jan;
}
/** 결의 전으로 남은 줄. 결제와 취소가 둘 다 결의 전이라 상쇄된 짝은 뺀다. */
export function cduUnsettled(rows) {
  const m = cduCancelMap(rows);
  return (Array.isArray(rows) ? rows : []).filter(r => r && r.status === 'open' && !(m.get(r)?.pair && m.get(r).pair.status === 'open'));
}
/**
 * 결의 전으로 남은 증빙 가운데 이미 같은 금액의 결의가 있는 것(그룹웨어 결의서에서 증빙만 연결하지 않은 경우)을 찾는다. rows: 카드·세금계산서 전체 줄, ledger: 결의 원장 줄.
 * 다른 증빙에 이미 연결된 결의는 빼고, 증빙일 3일 전~60일 뒤의 같은 금액 가운데 날짜가 가장 가까운 결의를 한 번씩만 짝짓는다. Map(줄 → 결의 줄). 짐작이므로 화면에서는 '결의가 있는 것으로 보인다'고만 쓴다.
 */
export function evidenceSettled(rows, ledger) {
  const day = s => (/^\d{8}$/.test(String(s || '')) ? Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 86400000 : NaN), out = new Map();
  const list = (Array.isArray(rows) ? rows : []).filter(Boolean), linked = new Set(), by = new Map(), used = new Set();
  for (const r of list) { const m = /^(\d{8})\s*-\s*(\d+)$/.exec(String(r.resolution || '')); if (m) linked.add(m[1] + '-' + Number(m[2])); }
  for (const l of Array.isArray(ledger) ? ledger : []) { if (!l || linked.has(l.date + '-' + Number(l.seq))) continue; if (!by.has(l.amount)) by.set(l.amount, []); by.get(l.amount).push(l); }
  const won = r => Math.round(Number(r.amount ?? r.sum) || 0), skip = cduCancelMap(list.filter(r => r.amount != null));
  for (const r of list.filter(r => r.status === 'open' && won(r) > 0 && skip.get(r)?.kind !== 'canceled').sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    const gap = l => day(l.date) - day(r.date), hit = (by.get(won(r)) || []).filter(l => !used.has(l) && gap(l) >= -3 && gap(l) <= 60).sort((a, b) => Math.abs(gap(a)) - Math.abs(gap(b)))[0];
    if (hit) { used.add(hit); out.set(r, hit); }
  }
  return out;
}
/** 결의서에 넣을 수 있는 카드 결제. 취소 전표와 취소된 결제를 뺀다. 회수된 건은 다시 결의할 수 있으므로 남긴다. */
export function cduOpenPays(rows) {
  const m = cduCancelMap(rows);
  return (Array.isArray(rows) ? rows : []).filter(r => r && r.status === 'open' && Number(r.amount) > 0 && m.get(r)?.kind !== 'canceled');
}
/** 회계마감이 지난 결의 전 건 안내. open: 결의 전인 줄만. 마감이 지났거나(phase 'past') 지난해 날짜가 있으면 문구를, 아니면 ''를 돌려준다. */
export function evidenceLateNote(open, {phase = '', now = new Date()} = {}) {
  const list = Array.isArray(open) ? open : [], y = String(cduKst(now).y);
  const late = list.some(r => phase === 'past' || (/^\d{8}$/.test(String(r.date || '')) && r.date.slice(0, 4) < y));
  return late ? '회계마감이 지난 결의 전 건이 있습니다. 처리 방법은 회계 담당자에게 확인하세요.' : '';
}
/** CSV 파일 이름: 자료_상태_기간(_필터적용). 거른 자료를 전체로 오해하지 않게 한다. */
export function evidenceCsvName(kind, d, state, filtered) {
  const label = (CDU_STATES.find(([k]) => k === state) || ['', '전체'])[1].replace(/\s+/g, '');
  return `${kind}_${label}_${d.from}-${d.to}${filtered ? '_필터적용' : ''}.csv`;
}
export function cduEarlierOpen(rows, from) {
  const list = cduUnsettled(rows).filter(r => /^\d{8}$/.test(String(r.date || '')) && r.date < String(from || ''));
  return {rows: list, count: list.length, amount: list.reduce((s, r) => s + (Number(r.amount) || 0), 0), oldest: list.map(r => r.date).sort()[0] || ''};
}

export const evidenceAuthorLabel = r => r.resolutionDetail?.author || (r.status === 'done' || r.status === 'partial' ? '확인되지 않음' : '');
// 원래 칸(base)은 예전처럼 이어 붙여 찾고(사용처와 카드 이름을 함께 쳐도 찾는다), 작성자·부서·문서번호는 칸마다 따로 찾는다.
// '12,000'·'12,000원'은 금액 칸에서, '123-45-67890'은 사업자번호 칸에서도 찾는다(다른 칸과 이어 붙인 숫자에 걸리지 않게 칸마다 본다).
const evidenceNumHit = (s, r) => {
  if (/^-?\d[\d,]*원?$/.test(s) && /[,원]/.test(s)) { const n = s.replace(/[,원]/g, ''); return [r.amount, r.sum, r.balance].some(v => v != null && String(v).includes(n)); }
  return /^\d{3}-\d{2}-\d{5}$/.test(s) && String(r.bizNo ?? '').replace(/\D/g, '') === s.replace(/-/g, '');
};
const evidenceSearch = (q, base, r) => {
  const s = String(q || '').replace(/\s+/g, '').toLowerCase();
  const d = r.resolutionDetail;
  return !s || evidenceNumHit(s, r) || [base.map(f => f ?? '').join(''), d?.author, d?.dept, d?.docNo].some(f => String(f ?? '').replace(/\s+/g, '').toLowerCase().includes(s));
};

// 화면 거르기와 합계. 상태·카드·찾기어는 화면에서 바꾸고, 합계는 거른 줄만 더한다. 카드별 건수는 상태만 거른 기준.
export function cduView(rows, {state = 'open', card = '', q = ''} = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const count = st => list.filter(r => st === 'all' || r.status === st).length;
  const counts = {open: count('open'), done: count('done'), other: count('other'), all: list.length};
  const byState = list.filter(r => state === 'all' || r.status === state);
  const cards = new Map();
  for (const r of byState) { const c = cards.get(r.card) || {card: r.card, count: 0, amount: 0}; c.count++; c.amount += Number(r.amount) || 0; cards.set(r.card, c); }
  const shown = byState.filter(r => (!card || r.card === card) && evidenceSearch(q, [r.place, r.card, r.approvalNo, r.resolution, r.amount], r));
  const amount = shown.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const openAmount = list.filter(r => r.status === 'open').reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const oldestOpen = list.filter(r => r.status === 'open' && r.date).map(r => r.date).sort()[0] || '';
  return {rows: shown, amount, counts, openAmount, oldestOpen, cards: [...cards.values()].sort((a, b) => b.count - a.count || String(a.card).localeCompare(String(b.card)))};
}

// 매출전표: 그룹웨어가 결의서 증빙승인번호를 눌렀을 때 여는 전표 창의 주소(그룹웨어 자체 양식을 그대로 쓴다).
export function cduSlipUrl(r, origin = 'https://gw.bwyf.or.kr', coCd = '1000') {
  if (!r || !r.approvalNo || !/^\d{8}$/.test(String(r.date || ''))) return '';
  const q = new URLSearchParams({MicroModuleCode: 'nonprofit', coCd: String(coCd), sunginNb: String(r.approvalNo), issDt: String(r.date), issSq: String(r.seq || 1), ebankKey: String(r.ebankKey || ''), evidFg: '5', callComp: 'CommonPopup'});
  return `${origin}/#/popup?${q.toString()}`;
}

// 결의 전인 채로 오래된 건: 기준일(오늘)에서 며칠 지났는지. 날짜가 없으면 null.
export function cduAgeDays(ymd, now = new Date()) {
  if (!/^\d{8}$/.test(String(ymd || ''))) return null;
  const {y, m, d} = cduKst(now);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))) / 86400000);
}

// ---------- 전자세금계산서 (v1.22) ----------
// 자료는 BWYFGW.etaxInvoices()가 돌려준 줄: {date, supplier, bizNo, issueNo, sum, supply, vat, taxType:'2'|'4', item, balance, status:'open'|'partial'|'done', resolution}
export const ETX_STATES = [['open', '결의 전'], ['done', '결의 완료'], ['all', '전체']];
export const etxTaxLabel = r => r.taxType === '4' ? '면세' : r.taxType === '2' ? '과세' : '기타';
export const etxBizNo = s => /^\d{10}$/.test(String(s || '')) ? `${s.slice(0, 3)}-${s.slice(3, 5)}-${s.slice(5)}` : String(s || '');
export const etxStatusLabel = r => r.status === 'open' ? '결의 전' : r.status === 'partial' ? `일부 결의 · 미결의 ${Number(r.balance || 0).toLocaleString('ko-KR')}원` : `결의 ${r.resolution || r.slip || '반영'}`;
// '결의 전'은 일부만 결의된 건(남은 금액이 있는 건)도 포함한다: 아직 더 결의할 수 있는 건이기 때문.
const etxIsOpen = r => r.status === 'open' || r.status === 'partial';
/** 아직 결의하지 않은 금액. 일부 결의된 건은 남은 금액(balance)만 센다. */
export const etxDue = r => !etxIsOpen(r) ? 0 : r.status === 'partial' ? Number(r.balance) || 0 : Number(r.balance) || Number(r.sum) || 0;
export const etxOpenRows = rows => (Array.isArray(rows) ? rows : []).filter(r => r && etxIsOpen(r));
/** 고른 기간 앞에 결의 전·일부 결의로 남은 세금계산서. 금액은 미결의 합계. */
export function etxEarlierOpen(rows, from) {
  const list = etxOpenRows(rows).filter(r => /^\d{8}$/.test(String(r.date || '')) && r.date < String(from || ''));
  return {rows: list, count: list.length, amount: list.reduce((s, r) => s + etxDue(r), 0), oldest: list.map(r => r.date).sort()[0] || ''};
}
// amount는 '결의 전'에서는 미결의 합, 그 밖에는 계산서 총액 합. due는 보이는 줄의 미결의 합.
export function etxView(rows, {state = 'open', q = ''} = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const counts = {open: list.filter(etxIsOpen).length, done: list.filter(r => r.status === 'done').length, all: list.length};
  const byState = list.filter(r => state === 'all' || (state === 'open' ? etxIsOpen(r) : r.status === 'done'));
  const shown = byState.filter(r => evidenceSearch(q, [r.supplier, r.item, r.issueNo, r.bizNo, r.resolution, r.sum], r));
  const due = shown.reduce((a, r) => a + etxDue(r), 0), amount = state === 'open' ? due : shown.reduce((a, r) => a + (Number(r.sum) || 0), 0);
  const openList = list.filter(etxIsOpen);
  return {rows: shown, amount, due, counts, openAmount: openList.reduce((a, r) => a + etxDue(r), 0), oldestOpen: openList.filter(r => r.date).map(r => r.date).sort()[0] || ''};
}
// ---------- 지출결의서 자동 작성 (v1.76) ----------
// 지난 결의서 고르기: 결의서입력 화면을 복사해 쓰므로, 집행용도(제목)가 가장 비슷한 내 지난 결의서를 먼저 보여 준다.
// 자료는 BWYFGW.expenseList()의 줄 {date:'YYYYMMDD', seq, title, amount, state}. 연도·숫자·흔한 말은 비교에서 뺀다.
const EXQ_COMMON = new Set(['지급', '구입비', '구입', '운영', '운영비', '사업', '프로젝트', '관련', '및', '비용']);
export function exqTokens(title) {
  const s = String(title || '').replace(/20\d{2}\s*(?:년|\.)?/g, ' ').replace(/[「」『』‘’“”"'()\[\]<>·,.\-_/|]/g, ' ');
  return [...new Set(s.split(/\s+/).map(w => w.replace(/\d+(?:차)?$/, '').trim()).filter(w => w.length >= 2 && !EXQ_COMMON.has(w)))];
}
const exqBracket = t => (String(t || '').match(/[「『‘“]([^」』’”]+)[」』’”]/) || [])[1]?.replace(/\s+/g, '') || '';
/** 비슷한 순으로 정렬한 후보(점수 0 은 뺀다). 같으면 최근 것 먼저. 결의대기(아직 결재 전) 결의서는 복사 원본으로 쓰지 않는다. */
export function exqSources(list, title) {
  const want = exqTokens(title), br = exqBracket(title);
  const scored = (Array.isArray(list) ? list : []).filter(r => r && /^\d{8}$/.test(String(r.date || '')) && r.seq != null && r.state === 'done').map(r => {
    const have = new Set(exqTokens(r.title));
    let score = want.filter(w => have.has(w)).length * 2 + want.filter(w => !have.has(w) && [...have].some(h => h.includes(w) || w.includes(h))).length;
    if (br && exqBracket(r.title) === br) score += 3;
    return {...r, score};
  }).filter(r => r.score > 0);
  return scored.sort((a, b) => b.score - a.score || String(b.date).localeCompare(String(a.date)) || Number(b.seq) - Number(a.seq));
}
/** 카드승인내역 창의 줄(rows: {issDt, sunginNb, sunginAm, chainName})에서 확인한 카드 내역(cards: {date, merchant, amount, approval})을 찾는다.
 * 승인번호가 있으면 승인번호로만, 없으면 날짜·금액이 같고 하나뿐일 때만 고른다. 같은 줄을 두 번 고르지 않는다. */
export function exqCardPicks(rows, cards) {
  const list = Array.isArray(rows) ? rows : [], used = new Set(), picks = [], missing = [];
  const won = v => Math.round(Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0);
  for (const c of Array.isArray(cards) ? cards : []) {
    const appr = String(c.approval || '').replace(/\D/g, ''), date = String(c.date || '').replace(/\D/g, ''), amt = won(c.amount);
    const hits = list.map((r, i) => [r, i]).filter(([r, i]) => !used.has(i) && (appr ? String(r.sunginNb || '').replace(/\D/g, '') === appr : String(r.issDt || '') === date && won(r.sunginAm) === amt));
    const one = hits.length === 1 ? hits[0] : appr && hits.length ? hits[0] : null;
    if (one && won(one[0].sunginAm) === amt) { used.add(one[1]); picks.push(one[1]); } else missing.push({...c, why: !hits.length ? '카드승인내역에서 찾지 못함' : hits.length > 1 ? '같은 날짜·금액이 여럿' : '금액이 다름'});
  }
  return {picks, missing};
}

// ---------- 지출 점검 보고 (v1.77) ----------
// 지출결의서와 관련해 사용자가 먼저 판단할 일을 모은다(읽기만, 결의서는 만들지 않는다). 2026-12-06 실제 자료에서 찾은 경우들:
// 변경 건의가 앞 건의를 대체, 같은 이름 결의서가 다른 품의로 이미 올라감, 결의 전 카드와 금액이 꼭 맞는 건의,
// 금액이 거의 같은 카드, 건의·품의와 이어지지 않은 결의 전 카드(부서 공용 카드라 내 것인지 사용자가 판단).
const exaT = t => String(t || '').replace(/\s+/g, '');
const exaD = s => { const m = String(s || '').replace(/\D/g, '').slice(0, 8); return /^\d{8}$/.test(m) ? Date.UTC(+m.slice(0, 4), +m.slice(4, 6) - 1, +m.slice(6, 8)) / 86400000 : NaN; };
const exaWon = n => Math.round(Number(n) || 0).toLocaleString('ko-KR') + '원';
/** pending: pendingPayments() 결과, docs: 학습 문서, cards: cardUsage 줄, expenses: expenseList 줄, submitted: submittedRange 문서, ignore: 숨긴 키, today: 'YYYYMMDD'. cardsRead: 카드 자료를 읽었는지(false면 카드와 맞지 않는다고 단정하지 않는다).
 * settled: evidenceSettled() 결과(원장을 읽지 못했으면 null). 같은 금액의 결의가 있는 카드는 판단할 일이 아니라 done 목록으로 따로 돌려준다.
 * invoices: etaxInvoices 줄(읽지 못했으면 null). 돌려주는 etax는 미결의 요약이고 null이면 미확인이다. compared: 실제로 대조한 건의·품의 수. */
export function exaReport({pending = [], docs = [], cards = [], expenses = [], submitted = [], ignore = [], today = '', cardsRead = true, invoices = null, settled = null} = {}) {
  const now = exaD(today), hid = new Set(ignore), out = [], used = new Set(), backFrom = Number.isFinite(now) ? cduBackFrom(new Date(now * 86400000)) : '99999999';
  const open = cduOpenPays(cards), back = c => c.returned ? '(회수됨)' : ''; // 이미 취소된 결제는 결의할 일이 아니다. 회수된 카드는 다시 결의할 일이다
  let compared = 0;
  const has = c => (settled && settled.get(c)) || null, seen = c => { const l = has(c); return l ? ` 다만 같은 금액의 결의(${String(l.date).slice(4, 6)}/${String(l.date).slice(6)} ${l.desc || '적요 없음'})가 이미 있으니 먼저 확인하세요.` : ''; }, done = [];
  const card = c => ({date: String(c.date || ''), merchant: c.place || '', amount: String(c.amount || ''), approval: String(c.approvalNo || '')});
  const add = x => { if (!hid.has(x.key)) out.push(x); };
  for (const p0 of Array.isArray(pending) ? pending : []) {
    const sub = (submitted || []).find(s => exaT(s.title) === exaT(p0.title) && (!p0.docNo || s.docNo === p0.docNo));
    const p = {...p0, docNo: p0.docNo || (sub && sub.docNo) || ''};
    if (sub && sub.status && !/결재완료|종결/.test(sub.status)) continue; // 아직 결재 중인 건의·품의는 결의 차례가 아니다
    compared++;
    const key = 'doc:' + (p.docNo || p.id), age = Math.round(now - exaD(p.date)), base = {key, doc: p, age};
    const by = (docs || []).find(d => d && d.docNo !== p.docNo && exaT(d.title).startsWith(exaT(p.title)) && /\(변경\)$/.test(exaT(d.title)) && exaD(d.date) >= exaD(p.date));
    if (by) { add({...base, type: 'superseded', level: 'decide', why: `뒤에 상신한 “${by.title}”(${by.docNo || '번호 미확인'})이 이 건의를 대신한 것 같습니다. 결의서가 필요 없으면 숨기세요.`}); continue; }
    const dup = (docs || []).find(d => d && /지출결의/.test(d.form || '') && exaT(d.title) === exaT(p.expenseTitle));
    if (dup) { add({...base, type: 'duplicate', level: 'decide', why: `같은 이름의 결의서${(dup.docNo || ((submitted || []).find(x => exaT(x.title) === exaT(dup.title)) || {}).docNo) ? ' ' + (dup.docNo || (submitted || []).find(x => exaT(x.title) === exaT(dup.title)).docNo) : ''}이(가) 이미 있습니다(참조: ${(dup.refs || [])[0] || '없음'}). 추가 구입이면 결의서를 새로 쓰고, 같은 건이면 숨기세요.`}); continue; }
    const amt = Number(p.amount) || 0, win = c => { const d = exaD(c.date); return d >= exaD(p.date) - 30 && d <= now; };
    const exact = amt ? open.filter(c => win(c) && Number(c.amount) === amt && !used.has(c.approvalNo)) : [];
    if (exact.length === 1) { used.add(exact[0].approvalNo); add({...base, type: 'ready', level: has(exact[0]) ? 'decide' : 'todo', card: card(exact[0]), why: `결의 전${back(exact[0])} 카드(${exact[0].place}, ${String(exact[0].date).slice(4, 6)}/${String(exact[0].date).slice(6)}) 금액 ${exaWon(amt)}이 건의·품의와 같습니다.${seen(exact[0]) || ' 자동 작성할 수 있습니다.'}`}); continue; }
    const near = amt ? open.filter(c => win(c) && !used.has(c.approvalNo) && Math.abs(Number(c.amount) - amt) <= Math.max(1000, amt * 0.01)) : [];
    if (exact.length > 1 || near.length === 1) { const c = exact[0] || near[0]; used.add(c.approvalNo); add({...base, type: 'candidate', level: 'decide', card: card(c), why: exact.length > 1 ? `금액이 같은 결의 전 카드가 ${exact.length}건입니다. 어느 것인지 고르세요.` : `결의 전${back(c)} 카드(${c.place}) ${exaWon(c.amount)} · 건의·품의 ${exaWon(amt)} · 차이 ${exaWon(Math.abs(Number(c.amount) - amt))}. 같은 지출이면 이 카드로 작성하세요.${seen(c)}`}); continue; }
    if (!cardsRead) { add({...base, type: 'unread', level: 'wait', why: `${amt ? exaWon(amt) + ' · ' : ''}카드 자료를 조회하지 못해 맞는 카드가 있는지 확인하지 못했습니다. [다시 확인]을 눌러 주세요.`}); continue; }
    add({...base, type: 'pending', level: age > 30 ? 'decide' : 'wait', why: `${amt ? exaWon(amt) + ' · ' : '금액 미확인 · '}결재 뒤 ${age}일째 결의서가 없습니다${age > 30 ? '. 지출이 끝났는지, 계좌이체인지 확인하세요' : '. 카드로 썼으면 결의 전 카드가 여기에 나오고, 세금계산서는 [카드·세금계산서]에서 확인하세요'}.`});
  }
  for (const c of open) if (!used.has(c.approvalNo) && String(c.date || '') >= backFrom && has(c)) { if (!hid.has('card:' + c.approvalNo)) done.push({card: card(c), ledger: has(c)}); } else if (!used.has(c.approvalNo) && String(c.date || '') >= backFrom) add({key: 'card:' + c.approvalNo, type: 'card', level: 'decide', card: card(c), age: Math.round(now - exaD(c.date)), why: `${c.card} · ${c.returned ? '회수됨 · ' : ''}${now - exaD(c.date) > 45 ? `${Math.round(now - exaD(c.date))}일 지난 카드입니다 · ` : ''}건의·품의와 이어지지 않은 결의 전 카드입니다. 내 업무면 건의·품의를 고르고, 아니면 숨기세요.`});
  for (const e of Array.isArray(expenses) ? expenses : []) if (e && (e.state === 'waiting' || e.state === 'temp')) add({key: `exp:${e.date}-${e.seq}`, type: 'stuck', level: 'todo', exp: e, why: e.state === 'temp' ? '결재 문서를 임시저장해 둔 결의서입니다. 임시보관문서에서 확인한 뒤 결재하세요.' : '결의서입력에 결의대기로 남아 있습니다. 결재상신하거나 필요 없으면 지우세요.'});
  const rank = {decide: 0, todo: 1, wait: 2};
  const inv = invoices ? etxOpenRows(invoices).filter(r => !has(r)) : null;
  return {compared, etax: inv && {count: inv.length, amount: inv.reduce((s, r) => s + etxDue(r), 0), oldest: inv.map(r => String(r.date || '')).filter(Boolean).sort()[0] || '', settled: settled ? etxOpenRows(invoices).length - inv.length : null}, done, items: out.sort((a, b) => rank[a.level] - rank[b.level] || (b.age || 0) - (a.age || 0)), hidden: hid.size, decide: out.filter(x => x.level === 'decide').length, todo: out.filter(x => x.level === 'todo').length};
}
