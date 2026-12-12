// 청소년 상담·복지·활동 공공데이터(한국청소년상담복지개발원·한국청소년활동진흥원·성평등가족부 파일데이터)를 정책 동향용 JSON으로 바꾼다.
// 사용: node scripts/kyci-data.mjs <원본 폴더> [출력 폴더(기본 src/pages)]
//   원본 폴더: data.go.kr 파일데이터 CSV(<id>.bin|<id>_0.csv), 압축 파일을 푼 폴더(<id>/…csv), 표가 아닌 자료 목록 docs.json. 내려받는 방법은 docs/design/policy-kyci.md.
// 만드는 것: policy-kyci.json(목록) · kyci/fac.json.gz(시설 허브) · kyci/<id>.json.gz(자료별 표). 번들에는 넣지 않고 화면에서 필요할 때 받는다.
// 개인 단위 기록(접수번호·사용자연번·심리검사 결과문)이 든 두 자료는 건수로 묶어 번호와 결과문을 싣지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [raw, out = 'src/pages'] = process.argv.slice(2);
if (!raw) throw Error('원본 폴더를 지정하세요');

// ---------- 읽기 ----------
const clean = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s*\r?\n\s*/g, ' ').replace(/[ \t]+/g, ' ').trim();
const decode = b => { let s = new TextDecoder('utf-8').decode(b); if (s.includes('\ufffd')) s = new TextDecoder('euc-kr').decode(b); return s.replace(/^\ufeff/, ''); };
function csv(s) {
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && !f) q = true;
    else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; r.push(f); f = ''; if (r.some(x => x !== '')) rows.push(r); r = []; }
    else f += c;
  }
  r.push(f); if (r.some(x => x !== '')) rows.push(r);
  return rows.map(x => x.map(clean));
}
const readCsv = p => csv(decode(fs.readFileSync(p)));
const find = id => ['bin', 'csv'].map(e => path.join(raw, id + '.' + e)).concat(path.join(raw, id + '_0.csv')).find(fs.existsSync);
const table = id => { const f = find(id); if (!f) throw Error('원본 없음: ' + id); const [head, ...body] = readCsv(f); return {head, body}; };
const walk = d => fs.readdirSync(d, {withFileTypes: true}).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const pad = (rows, n) => rows.map(r => (r.length < n ? r.concat(Array(n - r.length).fill('')) : r.slice(0, n)));
const url = u => (/^https?:\/\/[^\s]+$/i.test(u) ? u : '');
const hp = u => url(/^https?:/i.test(u) ? u : u ? 'https://' + u : '');
const count = (rows, key) => { const m = new Map(); for (const r of rows) { const k = key(r); m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([k, n]) => [...JSON.parse(k), String(n)]); };
const asOf = new Date().toISOString().slice(0, 10);
const gz = (file, obj) => fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(obj), {level: 9}));
fs.mkdirSync(path.join(out, 'kyci'), {recursive: true});
for (const f of fs.readdirSync(path.join(out, 'kyci'))) fs.unlinkSync(path.join(out, 'kyci', f)); // 이전 자료 파일을 남기지 않는다

// ---------- 광역 지자체 이름 ----------
// 2026년 자료는 광주광역시와 전라남도를 '전남광주통합특별시'로 묶어 쓰므로 '전남광주' 한 곳으로 센다.
const SD = [['서울', '서울'], ['부산', '부산'], ['대구', '대구'], ['인천', '인천'], ['대전', '대전'], ['울산', '울산'], ['세종', '세종'], ['경기', '경기'], ['강원', '강원'], ['충청북|충북', '충북'], ['충청남|충남', '충남'], ['전북|전라북', '전북'], ['경상북|경북', '경북'], ['경상남|경남', '경남'], ['제주', '제주'], ['전남광주|광주|전남|전라남', '전남광주']];
const sido = s => (SD.find(([k]) => new RegExp('^(' + k + ')').test(String(s).trim())) || [])[1] || '';

// ---------- 시설 허브 ----------
const norm = s => String(s).replace(/[\s()·\-_,.]/g, '');
const sg1 = s => String(s).trim().split(/\s+/)[0] || '';
const stripZip = a => String(a).replace(/^\(\d+\)\s*/, '');
const lat = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 33 && n < 39 ? Math.round(n * 1e5) / 1e5 : ''; };
const lon = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 124 && n < 132 ? Math.round(n * 1e5) / 1e5 : ''; };
const okv = v => v && !/^(미확인|비어있음|N\/A|없음|-)$/.test(v);
const OURS = new Set(['부천시청소년센터', '산울림청소년센터', '부천여성청소년센터', '고리울청소년센터', '소사청소년센터', '부천시청소년상담복지센터', '부천시학교밖청소년지원센터']); // (재)부천여성청소년재단 운영 시설: 수련시설 5곳은 성평등가족부 수련시설 자료의 운영기관(2026-12-12 확인), 센터 2곳은 홈페이지(bwyf.or.kr) 기준
const TYPE = {cnsl: '상담복지센터', drm: '꿈드림센터', shl: '청소년쉼터', ind: '자립지원·디딤', trn: '수련시설'};
const recs = [];
const add = r => { recs.push({det: [], lat: '', lon: '', url: '', tel: '', ...r}); return recs[recs.length - 1]; };

// 안전망 기관(15154140): 상담복지센터·꿈드림·쉼터 602곳. 좌표·정원·인력이 있어 다른 파일을 보강하고, 맞는 곳이 없으면 그대로 더한다.
const A = table('15154140'), aRows = A.body.map(r => ({r, used: false, sd: sido(r[5].split(' ')[0]), sg: sg1(r[5].split(' ')[1] || ''), nm: norm(r[1]), t: {청소년상담복지센터: 'cnsl', 학교밖청소년지원센터: 'drm', 청소년쉼터: 'shl'}[r[0]] || ''}));
function aDet(r) {
  const d = [];
  if (okv(r[2])) d.push(['운영 단위', /시도/.test(r[2]) && !/시군구/.test(r[2]) ? '시·도 수행기관' : '시·군·구 수행기관']);
  if (okv(r[9])) d.push(['개소일', r[9]]);
  if (okv(r[13]) && r[13] !== '0') d.push(['보호 정원', r[13] + '명' + (okv(r[14]) ? ' (' + r[14] + ')' : '')]);
  if (okv(r[15])) d.push(['주중 근무', r[15] + (okv(r[16]) ? '~' + r[16] : '')]);
  if (okv(r[17])) d.push(['주말 근무', r[17] + (okv(r[18]) ? '~' + r[18] : '')]);
  if (okv(r[20])) d.push(['주중 상담전화', r[20] + (okv(r[21]) ? '~' + r[21] : '')]);
  if (okv(r[29])) d.push(['전화상담 직원', r[29] + '명']);
  const staff = [['상담사', 33], ['지도사', 34], ['사회복지사', 35], ['임상심리사', 36]].filter(([, i]) => okv(r[i]) && r[i] !== '0').map(([n, i]) => n + ' ' + r[i]).join(' · ');
  if (staff) d.push(['인력', staff]);
  if (r[32] === 'Y') d.push(['학교 밖 청소년 전용 공간', '있음']);
  return d;
}
function pick(sd, sg, nm, t) {
  const same = aRows.filter(a => !a.used && a.t === t && a.sd === sd);
  return same.find(a => a.nm === nm) || same.find(a => a.nm.endsWith(nm) || nm.endsWith(a.nm)) || (() => { const g = same.filter(a => a.sg === sg1(sg)); return g.length === 1 ? g[0] : null; })();
}
function enrich(rec, t) {
  const a = pick(rec.sd, rec.sg, norm(rec.name), t);
  if (!a) return;
  a.used = true;
  const r = a.r;
  rec.lat = rec.lat || lat(r[10]); rec.lon = rec.lon || lon(r[11]);
  rec.url = rec.url || url(r[3]); rec.tel = rec.tel || r[7];
  rec.det.push(...aDet(r));
}
// 좌표를 가진 두 번째 파일(개발원 센터 15088388)은 이름이나 시·군·구로 맞춘다.
const C2 = table('15088388').body.map(r => ({sd: sido(r[1]), sg: sg1(r[2]), nm: norm(r[0]), lat: lat(r[6]), lon: lon(r[7]), url: url(r[10]), used: false}));
const c2For = (sd, sg, nm) => { const s = C2.filter(c => c.sd === sd); return s.find(c => c.nm === nm) || (() => { const g = s.filter(c => c.sg === sg1(sg)); return g.length === 1 ? g[0] : null; })(); };

for (const r of table('3084537').body) { // 성평등가족부 청소년상담복지센터(최신)
  const rec = add({type: 'cnsl', sub: '청소년상담복지센터', name: r[1], sd: sido(r[2]), sg: r[3], addr: stripZip(r[4]), tel: r[5], url: hp(r[8])});
  const c = c2For(rec.sd, rec.sg, norm(rec.name)); if (c) { c.used = true; rec.lat = c.lat; rec.lon = c.lon; rec.url = rec.url || c.url; }
  enrich(rec, 'cnsl');
}
for (const r of table('15088388').body) { // 개발원 센터 파일에만 있는 곳은 그대로 더한다
  const sd = sido(r[1]), nm = norm(r[0]);
  if (recs.some(x => x.type === 'cnsl' && x.sd === sd && (norm(x.name) === nm || sg1(x.sg) === sg1(r[2])))) continue;
  const rec = add({type: 'cnsl', sub: '청소년상담복지센터', name: r[0], sd, sg: r[2], addr: [r[4], r[5]].filter(Boolean).join(' '), tel: r[8], url: url(r[10]), lat: lat(r[6]), lon: lon(r[7])});
  enrich(rec, 'cnsl');
}
for (const r of table('15088280').body) { // 꿈드림
  const rec = add({type: 'drm', sub: '학교 밖 청소년 지원센터', name: r[0], sd: sido(r[1]), sg: r[2], addr: [r[4], r[5]].filter(Boolean).join(' '), tel: r[6], url: hp(r[8])});
  enrich(rec, 'drm');
}
for (const r of table('3084536').body) { // 쉼터
  const rec = add({type: 'shl', sub: r[3], name: r[4], sd: sido(r[1]), sg: r[2], addr: r[5], tel: r[6]});
  enrich(rec, 'shl');
}
for (const r of table('15100267').body) add({type: 'ind', sub: '자립지원관(' + r[3] + ')', name: r[4], sd: sido(r[1]), sg: r[2], addr: r[5], tel: r[6]});
for (const r of table('15100268').body) add({type: 'ind', sub: '디딤센터(' + r[4] + ')', name: r[5], sd: sido(r[2]), sg: r[3], addr: r[7], tel: r[8], det: [['대상', r[1]], ['입소자', r[6]], ['주요 프로그램', r[9]]].filter(([, v]) => v)});
for (const a of aRows.filter(x => !x.used && x.t)) { // 맞는 곳이 없던 안전망 기관
  const r = a.r;
  add({type: a.t, sub: r[12] && okv(r[12]) ? r[12] : r[0], name: r[1], sd: a.sd, sg: a.sg, addr: stripZip(r[5]) + (r[6] && okv(r[6]) ? ' ' + r[6] : ''), tel: r[7], url: url(r[3]), lat: lat(r[10]), lon: lon(r[11]), det: aDet(r)});
}

// 수련시설: 활동진흥원 청소년활동공간(15171648)의 공간 줄을 시설 하나로 묶고, 안전 종합평가(15138918)와 홈페이지(15153773)를 붙인다.
const S = table('15171648'), byFac = new Map();
for (const r of S.body) { const k = r[3] + '|' + r[4] + '|' + r[1]; (byFac.get(k) || byFac.set(k, []).get(k)).push(r); }
const ev = table('15138918').body.map(r => ({sd: sido(r[2]), sg: sg1(r[3]), nm: norm(r[4]), r}));
const hpByAddr = new Map(table('15153773').body.filter(r => url(r[3])).map(r => [norm(r[4]), url(r[3])]));
const top = (rows, i, n = 3) => { const m = new Map(); for (const r of rows) if (r[i]) m.set(r[i], (m.get(r[i]) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]); };
for (const [, rows] of byFac) {
  const f = rows[0], sg = f[4], sd = sido(f[3]);
  const rec = add({type: 'trn', sub: f[2], name: f[1], sd, sg, addr: top(rows, 5, 1)[0], tel: rows.map(r => r[18]).find(Boolean) || '', lat: lat(rows.map(r => r[6]).find(Boolean)), lon: lon(rows.map(r => r[7]).find(Boolean)), url: hpByAddr.get(norm(f[5])) || ''});
  const u = top(rows, 13, 2), way = top(rows, 14, 3), fee = top(rows, 15, 2), hrs = top(rows, 16, 1), kinds = top(rows, 10, 4);
  rec.det.push(['공간', rows.length + '개' + (kinds.length ? ' (' + kinds.join(' · ') + ' 등)' : '')]);
  if (u.length) rec.det.push(['이용 대상', u.join(' · ')]);
  if (way.length) rec.det.push(['이용 방식', way.join(' · ')]);
  if (fee.length) rec.det.push(['이용료', fee.join(' · ')]);
  if (hrs.length) rec.det.push(['운영 시간', hrs[0]]);
  const e = ev.find(x => x.sd === sd && x.nm === norm(f[1])) || ev.find(x => x.sd === sd && x.sg === sg1(sg) && (norm(f[1]).includes(x.nm) || x.nm.includes(norm(f[1]))));
  if (e) {
    const g = e.r;
    rec.det.push(['안전 종합평가', `${g[7]}(${g[1]}년 평가)${g[6] ? ' · 설치 ' + g[6] : ''}`]);
    const parts = [['건축', 8], ['토목', 9], ['기계', 10], ['소방', 11], ['전기', 12], ['가스', 13], ['위생', 14]].filter(([, i]) => g[i] && g[i] !== '해당없음').map(([n, i]) => n + ' ' + g[i]);
    if (parts.length) rec.det.push(['분야별 안전 등급', parts.join(' · ')]);
  }
}
for (const r of recs) r.ours = r.sd === '경기' && sg1(r.sg) === '부천시' && OURS.has(r.name) ? 1 : 0;
const SDORD = SD.map(x => x[1]);
recs.sort((a, b) => SDORD.indexOf(a.sd) - SDORD.indexOf(b.sd) || a.sg.localeCompare(b.sg, 'ko') || Object.keys(TYPE).indexOf(a.type) - Object.keys(TYPE).indexOf(b.type) || a.name.localeCompare(b.name, 'ko'));
const bad = recs.filter(r => !r.sd || !r.name);
if (bad.length) throw Error('광역·이름이 없는 시설 ' + bad.length + '곳: ' + bad.slice(0, 3).map(r => r.name).join(', '));
const facRows = recs.map(r => [r.type, r.sub, r.name, r.sd, r.sg, r.addr, r.tel, r.url, r.lat, r.lon, r.ours, r.det]);
gz(path.join(out, 'kyci', 'fac.json.gz'), {asOf, types: TYPE, rows: facRows});
const facCount = Object.fromEntries(Object.keys(TYPE).map(t => [t, recs.filter(r => r.type === t).length]));

// ---------- 자료별 표 ----------
const SEC = [['crisis', '상담·위기청소년', '1388 상담, 긴급개입, 사례관리, 안전망 실적'], ['staff', '상담사·또래상담', '상담사 연수·자격, 또래상담, 개발원 자료'], ['act', '청소년활동', '인증 프로그램, 활동공간, 봉사터전, 국립시설, 설문'], ['safety', '수련시설 안전', '안전·위생 평가, 점검·컨설팅, 안전사고']];
const T = [];
const one = (pk, name, sec, extra = {}) => T.push({t: table(pk), pk, name, sec, id: pk, ...extra});
// 상담·위기청소년
one('15152846', '긴급개입 및 조치결과 (건수 집계)', 'crisis', {agg: 'emergency'});
one('15153570', '1388 게시판·댓글상담 문제상태 (건수 집계)', 'crisis', {agg: 'board'});
one('15152672', '센터 사례관리 청소년 문제상태 (분기)', 'crisis');
one('15152141', '위기청소년통합지원 사례관리 통계 (분기)', 'crisis');
one('15167728', '센터 수혜청소년·지원서비스 건수 (연도별)', 'crisis');
one('15137604', '1388 전화상담 청소년 문제상태', 'crisis');
one('15136798', '채팅상담 이용시간별 문제상태', 'crisis');
one('15175660', '재택상담자 월별 온라인 상담실적', 'crisis');
one('15175440', '미디어 중독진단 답변 건수', 'crisis');
one('15100437', 'CYS-Net 위기청소년 지원 실적', 'crisis', {region: {sido: 0}});
one('15152524', '연도·지역별 청소년안전망 자원 현황', 'crisis', {region: {sido: 7}});
one('15075550', '센터 연계자원 현황', 'crisis');
one('15152158', '1388 고민해결백과', 'crisis', {link: {t: 1, u: 4}});
// 상담사·또래상담
one('15175810', '상담사 보수교육 일정', 'staff');
one('15175822', '청소년상담사 연수 일정', 'staff');
one('15120974', '청소년상담사 연수 장소', 'staff');
one('15120963', '청소년상담사 연수 과목', 'staff');
one('15120773', '이러닝 연수과목(코로나 한시)', 'staff');
one('15120960', '청소년상담사 자격 기본 정보', 'staff');
one('15121310', '청소년상담사 자격 연도별 발급', 'staff');
one('15175698', '보수교육 필수 연계 기관 (연도·지역)', 'staff', {region: {sido: 1}});
one('15120676', '집단상담 일정', 'staff');
one('15075560', '전문지도자 지역별 양성 현황', 'staff', {region: {sido: 0}});
one('15040119', '또래상담 운영학교', 'staff', {region: {sido: 0}});
one('15134002', '또래상담자 인증 현황', 'staff', {region: {sido: 1}});
one('15134000', '또래상담 홈페이지 게시판', 'staff');
one('15120723', '개발원 홈페이지 새소식', 'staff');
one('15009633', '청소년상담복지 전문정보 (서지)', 'staff', {link: {t: 2, u: 7}, drop: [0]});
// 청소년활동
const zipSets = (pk, name, sec, extra = {}) => walk(path.join(raw, pk)).filter(f => /\.csv$/i.test(f)).sort().forEach((f, i) => { const [head, ...body] = readCsv(f); T.push({t: {head, body}, pk, name: name + ' · ' + path.basename(f, '.csv').replace(/^[\d.\-]+\s*/, '').replace(/^국가인증 청소년 (체험활동 신청개요서-|체험 활동 프로그램 )/, '').replace(/_수정$/, '').replace(/ 정보$/, '').trim(), sec, id: pk + '-' + (i + 1), ...extra}); });
one('3068948', '청소년수련활동 인증프로그램 목록', 'act', {region: {sido: 1}});
zipSets('15096992', '국가인증 체험활동 신청', 'act');
zipSets('15102568', '국가인증 체험활동 점검', 'act');
one('15171648', '청소년활동공간 장소 (공간별)', 'act', {region: {sido: 3, sg: 4}});
one('15153773', 'Youth 데이터 장소 모집', 'act', {region: {sido: 5, sg: 6}});
one('15138874', '전국 봉사활동 터전', 'act', {region: {sido: 0}});
one('15151120', '국립청소년시설 취약계층 활동사업', 'act');
one('15171752', '국립시설 실적 현황', 'act');
zipSets('15137975', '청소년 활동 사업 정보', 'act');
one('15174874', '활동진흥원 게시판 게시물', 'act');
one('15151133', '청소년특별의회 정책 세부과제', 'act');
one('15121201', '설문 문항 정보', 'act');
one('15121210', '설문 응답 정보', 'act');
// 수련시설 안전
one('15138918', '수련시설 종합평가·안전위생점검 결과', 'safety', {region: {sido: 2, sg: 3}});
zipSets('15076411', '수련시설 안전점검 세부 (2016~2019)', 'safety');
zipSets('15076416', '수련시설 안전컨설팅 세부 (2017~2019)', 'safety');
zipSets('15076546', '학교생활별 안전사고 현황', 'safety');

const sets = [];
for (const s of T) {
  let {head: cols, body: rows} = s.t;
  let note = '';
  if (s.agg === 'emergency') {
    cols = ['구분', '접수연도', '문제상태', '조치결과', '연계대상', '건수'];
    rows = count(rows, r => JSON.stringify([r[0], r[4].slice(0, 4), r[3], r[6], r[7]])).sort((a, b) => b[1].localeCompare(a[1]) || b[5] - a[5]);
    note = '원본의 접수번호·대상자관리번호는 싣지 않고 같은 항목의 건수로 묶었습니다.';
  } else if (s.agg === 'board') {
    cols = ['작성연도', '상담구분', '성별', '학력', '문제상태 대분류', '문제상태 중분류', '건수'];
    rows = count(rows, r => JSON.stringify([r[8].slice(0, 4), r[1], r[2], r[3], r[4], r[5]])).sort((a, b) => b[0].localeCompare(a[0]) || b[6] - a[6]);
    note = '원본의 사용자연번과 웹심리검사 결과문은 싣지 않고 같은 항목의 건수로 묶었습니다.';
  } else {
    rows = pad(rows, cols.length);
    if (s.link) rows.forEach(r => { r[s.link.u] = url(r[s.link.u]); });
    if (s.drop) { cols = cols.filter((_, i) => !s.drop.includes(i)); rows = rows.map(r => r.filter((_, i) => !s.drop.includes(i))); }
  }
  const link = s.link ? (s.drop ? {t: s.link.t - 1, u: s.link.u - 1} : s.link) : undefined;
  if (rows.some(r => r.length !== cols.length)) throw Error(s.id + ' 열 수 불일치');
  const meta = {id: s.id, pk: s.pk, name: s.name, sec: s.sec, n: rows.length, ...(s.region ? {region: s.region} : {}), ...(link ? {link} : {}), ...(note ? {note} : {})};
  gz(path.join(out, 'kyci', s.id + '.json.gz'), {...meta, asOf, cols: cols.map(c => c.trim()), rows});
  sets.push(meta);
}

// ---------- 표로 만들 수 없는 자료(영상·사진·문서 형식)는 원본 링크만 ----------
const DOCS = JSON.parse(fs.readFileSync(path.join(raw, 'docs.json'), 'utf8')); // [[id, 이름, 형식, MB]]
fs.writeFileSync(path.join(out, 'policy-kyci.json'), JSON.stringify({asOf, secs: SEC.map(([id, name, desc]) => ({id, name, desc})), sets, docs: DOCS, fac: {n: recs.length, by: facCount}}) + '\n');
console.log('시설', recs.length, JSON.stringify(facCount), '표', sets.length, '문서 링크', DOCS.length);
