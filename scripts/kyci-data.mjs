// 한국청소년상담복지개발원 공공데이터포털 파일데이터 31종을 정책 동향용 JSON으로 바꾼다.
// 사용: node scripts/kyci-data.mjs <CSV 폴더(<id>.csv|<id>.bin)> [출력 폴더(기본 src/pages)]
// 개인 단위 기록(접수번호·사용자연번 등)이 든 두 자료는 건수로 묶어 번호·검사 결과문을 싣지 않는다.
import fs from 'node:fs';
import path from 'node:path';
const [raw, out = 'src/pages'] = process.argv.slice(2);
if (!raw) throw Error('CSV 폴더를 지정하세요');
const SETS = {"cat":[["15152846","긴급개입 및 조치결과 통계","상담·안전망"],["15153570","청소년1388 게시판 및 댓글상담 이용자 문제상태 현황","상담·안전망"],["15152672","청소년상담복지센터 사례관리 청소년 문제상태 분류 및 구분","상담·안전망"],["15152141","위기청소년통합지원정보시스템 사례관리 정보 통계","상담·안전망"],["15167728","년도별 청소년상담복지센터 수혜청소년 및 지원서비스건수","상담·안전망"],["15137604","1388전화상담 청소년 문제상태 구분","상담·안전망"],["15175810","상담사 보수교육 일정","자격·교육"],["15175822","청소년상담사 연수 일정","자격·교육"],["15175698","년도별 보수교육 필수 연계 기관 현황","자격·교육"],["15175660","재택상담자 월별 온라인 상담실적","상담·안전망"],["15175440","미디어 중독진단 관련 답변 건수","상담·안전망"],["15088388","전국 청소년상담복지센터","기관·학교"],["15088280","전국 꿈드림 센터","기관·학교"],["15009633","청소년상담복지전문정보","연구·안내"],["15121310","청소년상담사 자격 년도별 발급 현황","자격·교육"],["15040119","솔리언또래상담 운영학교","기관·학교"],["15154140","청소년안전망 센터 정보","기관·학교"],["15152524","연도 지역별 청소년안전망 자원 현황","상담·안전망"],["15152158","청소년1388 고민해결백과 정보","연구·안내"],["15100437","CYS-Net 위기청소년 지원 실적","상담·안전망"],["15120773","청소년상담사 이러닝 연수과목(코로나 한시)","자격·교육"],["15120960","청소년상담사 자격 기본 정보","자격·교육"],["15120963","청소년상담사연수 과목정보","자격·교육"],["15120676","집단상담 일정공개","자격·교육"],["15120974","청소년상담사연수 장소 정보","자격·교육"],["15075550","청소년상담복지센터 연계자원현황","기관·학교"],["15075560","전문지도자 지역별 양성현황","자격·교육"],["15120723","홈페이지 새소식 게시판","연구·안내"],["15134000","솔리언또래상담 홈페이지 게시판","연구·안내"],["15134002","솔리언또래상담자 인증 현황","상담·안전망"],["15136798","채팅상담 이용시간별 청소년 문제상태 현황","상담·안전망"]],"spec":{"15009633":{"link":{"t":2,"u":7},"drop":[0]},"15040119":{"region":{"sido":0}},"15075560":{"region":{"sido":0}},"15088280":{"kind":"facility","region":{"sido":1,"sg":2},"map":{"n":0,"a":[4,5],"tel":6,"url":8,"sub":[1,2]}},"15088388":{"kind":"facility","region":{"sido":1,"sg":2},"map":{"n":0,"a":[4,5],"lat":6,"lon":7,"tel":8,"url":10,"sub":[1,2]}},"15100437":{"region":{"sido":0}},"15134002":{"region":{"sido":1}},"15152158":{"link":{"t":1,"u":4}},"15152524":{"region":{"sido":7}},"15152846":{"agg":true},"15153570":{"agg":true},"15154140":{"kind":"facility","region":{"addr":5},"map":{"n":1,"a":[5,6],"lat":10,"lon":11,"tel":7,"url":3,"sub":[0,2]}},"15175698":{"region":{"sido":1}}}};
const clean = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+/g, ' ').trim();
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
const url = u => (/^https?:\/\/[^\s]+$/i.test(u) ? u : '');
const count = (rows, key) => { const m = new Map(); for (const r of rows) { const k = key(r); m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([k, n]) => [...JSON.parse(k), String(n)]); };
const asOf = new Date().toISOString().slice(0, 10);
fs.mkdirSync(path.join(out, 'kyci'), {recursive: true});
const sets = [];
for (const [id, name, group] of SETS.cat) {
  const file = ['csv', 'bin'].map(e => path.join(raw, id + '.' + e)).find(fs.existsSync);
  const [head, ...body] = csv(decode(fs.readFileSync(file)));
  const sp = SETS.spec[id] || {};
  let cols = head, rows = body, note = '';
  if (id === '15152846') {
    cols = ['구분', '접수연도', '문제상태', '조치결과', '연계대상', '건수'];
    rows = count(body, r => JSON.stringify([r[0], r[4].slice(0, 4), r[3], r[6], r[7]]));
    rows.sort((a, b) => b[1].localeCompare(a[1]) || b[5] - a[5]);
    note = '원본의 접수번호·대상자관리번호는 싣지 않고 같은 항목의 건수로 묶었습니다.';
  } else if (id === '15153570') {
    cols = ['작성연도', '상담구분', '성별', '학력', '문제상태 대분류', '문제상태 중분류', '건수'];
    rows = count(body, r => JSON.stringify([r[8].slice(0, 4), r[1], r[2], r[3], r[4], r[5]]));
    rows.sort((a, b) => b[0].localeCompare(a[0]) || b[6] - a[6]);
    note = '원본의 사용자연번과 웹심리검사 결과문은 싣지 않고 같은 항목의 건수로 묶었습니다.';
  } else {
    rows = body.map(r => (r.length < head.length ? r.concat(Array(head.length - r.length).fill('')) : r.slice(0, head.length)));
    if (sp.link) rows.forEach(r => { r[sp.link.u] = url(r[sp.link.u]); });
    if (sp.map && sp.map.url !== undefined) rows.forEach(r => { r[sp.map.url] = url(r[sp.map.url]); });
    if (sp.drop) { cols = head.filter((_, i) => !sp.drop.includes(i)); rows = rows.map(r => r.filter((_, i) => !sp.drop.includes(i))); }
  }
  // drop 을 쓴 자료는 열 번호가 당겨지므로 spec 번호는 drop 뒤 기준이다(15009633: 서명=1, 원문=6)
  const link = sp.link ? (sp.drop ? {t: sp.link.t - 1, u: sp.link.u - 1} : sp.link) : undefined;
  if (rows.some(r => r.length !== cols.length)) throw Error(id + ' 열 수 불일치');
  const meta = {id, name, group, n: rows.length, ...(sp.kind ? {kind: sp.kind} : {}), ...(sp.region ? {region: sp.region} : {}), ...(sp.map ? {map: sp.map} : {}), ...(link ? {link} : {}), ...(note ? {note} : {})};
  fs.writeFileSync(path.join(out, 'kyci', id + '.json'), JSON.stringify({...meta, asOf, cols, rows}) + '\n');
  sets.push(meta);
}
// 화면에서 시설·기관이 맨 앞에 오도록 분류 순서를 정한다(같은 분류 안에서는 원래 차례).
const ORDER = ['기관·학교', '상담·안전망', '자격·교육', '연구·안내'];
sets.sort((x, y) => ORDER.indexOf(x.group) - ORDER.indexOf(y.group));
fs.writeFileSync(path.join(out, 'policy-kyci.json'), JSON.stringify({asOf, sets}) + '\n');
console.log(sets.map(s => `${s.id} ${s.n}`).join('\n'));
