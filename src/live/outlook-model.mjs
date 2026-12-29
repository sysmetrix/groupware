// GW 비서 · 홈 날씨·관련 뉴스 계산 (v1.107, 2026-12-10 사용자 요청 '관련 뉴스, 현위치 날씨를 볼 수 있는 API 연결').
// 날씨: Open-Meteo(키 없음, 예보+공기질) 응답을 화면에 쓸 모양으로 줄인다. 뉴스: Google 뉴스 RSS를 rss2json 으로 받은 JSON 을 줄인다.
// DOM·저장소·네트워크를 쓰지 않는다. 최상위 비공개 이름은 ol 접두(번들에서 한 범위로 이어 붙음).

// 부천시(재단 소재지) 기본 위치. 현재 위치를 쓸 수 없을 때(권한 거부·실패) 이 값으로 본다.
// 정책 동향 묶음을 아직 받지 못했을 때 쓰는 기본 주제(정책 모델의 첫 주제와 같다: test/policy-chunk.test.mjs 가 지킨다).
export const OUTLOOK_DEFAULT_TOPIC = Object.freeze({id: 'youth', label: '청소년', words: Object.freeze(['청소년'])});
export const OUTLOOK_DEFAULT_LOC = {lat: 37.5, lon: 126.77, name: '부천시', src: 'default'};

// WMO 날씨 부호 → 한국어 이름과 그림 종류. 그림 종류: sun moon partly partlyNight cloud fog rain snow thunder
const OL_WX = {
  0: ['맑음', 'sun'], 1: ['대체로 맑음', 'sun'], 2: ['구름 조금', 'partly'], 3: ['흐림', 'cloud'], 45: ['안개', 'fog'], 48: ['안개', 'fog'],
  51: ['이슬비', 'rain'], 53: ['이슬비', 'rain'], 55: ['강한 이슬비', 'rain'], 56: ['어는 이슬비', 'rain'], 57: ['어는 이슬비', 'rain'],
  61: ['약한 비', 'rain'], 63: ['비', 'rain'], 65: ['강한 비', 'rain'], 66: ['어는 비', 'rain'], 67: ['어는 비', 'rain'],
  71: ['약한 눈', 'snow'], 73: ['눈', 'snow'], 75: ['강한 눈', 'snow'], 77: ['싸락눈', 'snow'],
  80: ['소나기', 'rain'], 81: ['소나기', 'rain'], 82: ['강한 소나기', 'rain'], 85: ['눈 소나기', 'snow'], 86: ['강한 눈 소나기', 'snow'],
  95: ['뇌우', 'thunder'], 96: ['우박 동반 뇌우', 'thunder'], 99: ['우박 동반 뇌우', 'thunder'],
};
export function outlookWx(code, isDay = true) {
  const w = OL_WX[Number(code)] || ['날씨 정보 없음', 'cloud'];
  let kind = w[1];
  if (!isDay) { if (kind === 'sun') kind = 'moon'; else if (kind === 'partly') kind = 'partlyNight'; }
  return {label: w[0], kind, known: Number(code) in OL_WX};
}
export const outlookIsRain = c => [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(Number(c));
export const outlookIsSnow = c => [71, 73, 75, 77, 85, 86].includes(Number(c));
export const outlookIsThunder = c => [95, 96, 99].includes(Number(c));

// 미세먼지 등급(환경부 기준): PM10 0~30 좋음 · 31~80 보통 · 81~150 나쁨 · 151~ 매우 나쁨, PM2.5 0~15 · 16~35 · 36~75 · 76~
const OL_GRADES = ['좋음', '보통', '나쁨', '매우 나쁨'];
const olGrade = (v, cuts) => (Number.isFinite(v) ? cuts.filter(c => v > c).length : -1);
export function outlookAirGrade(pm10, pm25) {
  const a = olGrade(pm10, [30, 80, 150]), b = olGrade(pm25, [15, 35, 75]);
  return {pm10: a, pm25: b, pm10Label: OL_GRADES[a] || '', pm25Label: OL_GRADES[b] || '', worst: Math.max(a, b), worstLabel: OL_GRADES[Math.max(a, b)] || ''};
}

const olNum = (v, d = 1) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.round(Number(v) * 10 ** d) / 10 ** d : null);
// Open-Meteo 예보(forecast)와 공기질(air, 없어도 됨)을 줄인다. 형식이 다르면 null.
export function outlookWeatherParse(forecast, air) {
  const c = forecast && forecast.current, h = forecast && forecast.hourly, d = forecast && forecast.daily;
  if (!c || !h || !d || !Array.isArray(h.time) || !Array.isArray(d.time) || !Number.isFinite(Number(c.temperature_2m))) return null;
  const isDay = c.is_day === undefined ? true : !!c.is_day;
  const now = {temp: olNum(c.temperature_2m), feels: olNum(c.apparent_temperature), hum: olNum(c.relative_humidity_2m, 0), wind: olNum(c.wind_speed_10m), rain: olNum(c.precipitation), code: Number(c.weather_code), isDay, time: String(c.time || '')};
  const from = String(c.time || '').slice(0, 13) + ':00';
  let i0 = h.time.findIndex(t => t >= from); if (i0 < 0) i0 = 0;
  const hours = h.time.slice(i0, i0 + 24).map((t, k) => ({time: t, hh: +t.slice(11, 13), temp: olNum(h.temperature_2m && h.temperature_2m[i0 + k]), pop: olNum(h.precipitation_probability && h.precipitation_probability[i0 + k], 0), code: Number(h.weather_code && h.weather_code[i0 + k]), day: !!(h.is_day ? h.is_day[i0 + k] : (+t.slice(11, 13) >= 7 && +t.slice(11, 13) < 18))}));
  const days = d.time.map((t, k) => ({date: t, code: Number(d.weather_code && d.weather_code[k]), max: olNum(d.temperature_2m_max && d.temperature_2m_max[k]), min: olNum(d.temperature_2m_min && d.temperature_2m_min[k]), pop: olNum(d.precipitation_probability_max && d.precipitation_probability_max[k], 0), sunrise: String((d.sunrise && d.sunrise[k]) || '').slice(11, 16), sunset: String((d.sunset && d.sunset[k]) || '').slice(11, 16)}));
  const ac = air && air.current;
  const pm10 = ac ? olNum(ac.pm10, 0) : null, pm25 = ac ? olNum(ac.pm2_5, 0) : null;
  return {now, hours, days, air: pm10 === null && pm25 === null ? null : {pm10, pm25, ...outlookAirGrade(pm10, pm25)}};
}

// 한 줄 조언(어제와 다른 날씨에 맞는 행동). 우선순위: 천둥 > 비·눈 > 미세먼지 > 추위·더위 > 일교차 > 특이사항 없음.
export function outlookAdvice(w) {
  if (!w || !w.now) return '';
  const next = (w.hours || []).slice(0, 12), at = h => `${h.hh}시`;
  const th = next.find(h => outlookIsThunder(h.code)); if (th) return `${at(th)}쯤 천둥·번개 예보 · 외출 주의`;
  const nowWet = outlookIsRain(w.now.code) || outlookIsSnow(w.now.code);
  const sn = next.find(h => outlookIsSnow(h.code) && (h.pop === null || h.pop >= 40)); if (sn) return nowWet ? '현재 눈 · 미끄럼 주의' : `${at(sn)}쯤 눈 예보 · 미끄럼 주의`;
  const rn = next.find(h => outlookIsRain(h.code) && (h.pop === null || h.pop >= 50)) || next.find(h => (h.pop || 0) >= 60);
  if (rn) return nowWet ? '현재 비 · 우산 지참' : `${at(rn)}쯤 비 예보 · 우산 지참`;
  if (nowWet) return '현재 비 · 우산 지참';
  // v1.113: 앞으로 12시간에는 비가 없어도(이미 지났거나 밤) 오늘 하루 예보가 비·눈이면 '주의할 날씨 없음'이라고 하지 않는다.
  const day0 = w.days && w.days[0];
  if (day0 && (day0.pop || 0) >= 60) return outlookIsSnow(day0.code) ? `오늘 눈 예보 (${day0.pop}%) · 미끄럼 주의` : `오늘 비 예보 (${day0.pop}%) · 우산 지참`;
  if (w.air && w.air.worst >= 2) return `미세먼지 ${w.air.worstLabel} · 마스크 착용·짧은 환기`;
  const t = w.now.feels !== null ? w.now.feels : w.now.temp, today = w.days && w.days[0];
  if (t <= 0) return '체감 영하 · 보온 주의';
  if (t >= 31) return '폭염 주의 · 수분 섭취·야외 활동 자제';
  if (today && today.max !== null && today.min !== null && today.max - today.min >= 10) return `일교차 ${Math.round(today.max - today.min)}° · 겉옷 지참`;
  return '특이사항 없음';
}

// 위치: 좌표는 소수 둘째 자리(약 1km)로 줄여 저장한다. 값이 이상하면 null.
export function outlookLocClean(o) {
  if (!o || typeof o !== 'object') return null;
  const lat = Number(o.lat), lon = Number(o.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const name = String(o.name || '').replace(/[<>"'`&]/g, '').trim().slice(0, 30);
  return {lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, name: name || '현재 위치', src: o.src === 'gps' ? 'gps' : 'default'};
}
// 역지오코딩(BigDataCloud) 응답 → '부천시 소사본3동'. 도·시 이름이 같으면 한 번만.
export function outlookPlaceName(j) {
  if (!j || typeof j !== 'object') return '';
  const city = String(j.city || '').trim(), loc = String(j.locality || '').trim(), prov = String(j.principalSubdivision || '').trim();
  const parts = [];
  if (city) parts.push(city); else if (prov) parts.push(prov);
  if (loc && loc !== city) parts.push(loc);
  return parts.join(' ').slice(0, 30);
}

// 뉴스 검색어: 주제 낱말(최대 3개)을 OR 로 묶는다. region 이 있으면 지역 이름을 함께 넣는다(지역 소식). 최근 14일.
export function outlookNewsQuery(words, region) {
  const w = (words || []).map(x => String(x || '').replace(/[()"'<>&:]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 3).map(x => (x.includes(' ') ? '"' + x + '"' : x));
  if (!w.length) return '';
  const core = w.length > 1 ? '(' + w.join(' OR ') + ')' : w[0];
  return region ? `${region} ${core} when:14d` : `${core} 정책 when:14d`;
}
// v1.143 뉴스는 한 곳(rss2json)에만 기대서 그곳의 하루 한도(429)에 걸리면 '혼잡합니다'만 뜨고 계속 안 됐다(2026-12-11 실측: "You have reached today's limit of new feeds").
// 이제 같은 Google 뉴스 RSS 를 서로 다른 경로로 동시에 받아 먼저 온 쪽을 쓰고(allorigins 는 원문 XML, rss2json 은 JSON), 그래도 안 되면 정책브리핑 공식 발표로 대신한다.
const olGoogleRss = query => 'https://news.google.com/rss/search?q=' + encodeURIComponent(query) + '&hl=ko&gl=KR&ceid=KR:ko';
export const outlookNewsUrl = query => 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(olGoogleRss(query));
export const outlookNewsUrlAo = query => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(olGoogleRss(query));
const olKey = s => String(s || '').replace(/[^0-9A-Za-z가-힣]/g, '').slice(0, 24);
const olUnxml = s => String(s || '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&#(\d+);/g, (x, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// 제목 겹침 제거·최신순·최대 max건. list = [{title, source, at, link}] (이미 거른 것)
// v1.204 같은 보도자료를 여러 매체가 조금씩 고쳐 쓴 기사는 한 줄로 묶고 more에 묶인 다른 기사 수를, also에 그 기사(최대 5건)를 적는다(2026-12-22 실측: 정책 뉴스 10줄 가운데 5줄이 한 소식이었다).
// 흔한 낱말을 뺀 제목의 두 글자 조각이 4개 이상, 짧은 쪽의 절반 이상 겹치면 같은 소식으로 본다. 맨 위(가장 새 기사)를 남긴다.
const olGrams = s => { const o = new Set(); for (const w of String(s || '').replace(/청소년|청년|정책|여성|재단|센터|개최|참여|지원|부천시?/g, ' ').replace(/[^0-9A-Za-z가-힣]+/g, ' ').trim().split(' ')) for (let i = 0; i < w.length - 1; i++) o.add(w.slice(i, i + 2)); return o; };
const olSame = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n >= 4 && n / Math.min(a.size, b.size) >= 0.5; };
function olFinish(list, max, group = true) {
  const seen = new Set(), out = [];
  for (const r of list.sort((a, b) => b.at - a.at)) {
    const k = olKey(r.title);
    if (seen.has(k)) continue;
    seen.add(k);
    const g = olGrams(r.title), hit = group && out.find(o => o.grams.some(x => olSame(x, g)));
    if (hit) { hit.grams.push(g); hit.row.more = (hit.row.more || 0) + 1; (hit.row.also = hit.row.also || []).push({title: r.title, source: r.source, at: r.at, link: r.link}); if (hit.row.also.length > 5) hit.row.also.length = 5; } else out.push({row: r, grams: [g]});
  }
  return out.slice(0, max).map(o => o.row);
}
// rss2json 응답 → [{title, source, at, link}] 최신순, 제목 겹침 제거. 이상하면 null.
export function outlookNewsParse(j, now = Date.now(), max = 10) {
  if (!j || j.status !== 'ok' || !Array.isArray(j.items)) return null;
  const out = [];
  for (const it of j.items) {
    const raw = String((it && it.title) || '').replace(/\s+/g, ' ').trim(), link = String((it && it.link) || '').trim();
    if (!raw || !/^https:\/\//.test(link)) continue;
    const k = raw.lastIndexOf(' - '), title = k > 0 ? raw.slice(0, k).trim() : raw, source = k > 0 ? raw.slice(k + 3).trim() : '';
    const mm = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(it.pubDate || ''));
    const at = mm ? Date.UTC(+mm[1], +mm[2] - 1, +mm[3], +mm[4], +mm[5], +mm[6]) : 0; // rss2json 은 UTC 로 준다
    if (!title || (at && now - at > 31 * 86400_000)) continue;
    out.push({title, source: source.slice(0, 20), at, link});
  }
  return olFinish(out, max);
}
// Google 뉴스 RSS 원문(XML) → 같은 모양. <rss> 가 아니거나 항목 칸이 하나도 없으면 null(오류 화면·빈 응답을 기사 없음으로 잘못 보이지 않게).
export function outlookNewsParseRss(xml, now = Date.now(), max = 10) {
  const s = String(xml || '');
  if (!/<rss[\s>]/.test(s) || !/<channel[\s>]/.test(s)) return null;
  const out = [], tag = (b, t) => { const x = new RegExp('<' + t + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + t + '>').exec(b); return x ? olUnxml(x[1]) : ''; };
  for (const x of s.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = x[1], raw = tag(b, 'title'), link = tag(b, 'link');
    if (!raw || !/^https:\/\//.test(link)) continue;
    const src = tag(b, 'source'), k = raw.lastIndexOf(' - '), title = k > 0 && (!src || raw.slice(k + 3).trim() === src) ? raw.slice(0, k).trim() : raw, source = src || (k > 0 ? raw.slice(k + 3).trim() : '');
    const at = Date.parse(tag(b, 'pubDate')) || 0;
    if (!title || /^-\s/.test(title) || (at && now - at > 31 * 86400_000)) continue;
    out.push({title, source: source.slice(0, 20), at, link});
  }
  return olFinish(out, max);
}
// 정부 발표(정책브리핑 부처 보도자료·정책뉴스, policy/policy.js 가 받아 주제로 거른 것) → 뉴스 줄. 시각 없이 날짜만 있으므로 day 를 함께 주고 화면은 '몇 시간 전' 대신 outlookDay 로 쓴다. 공식 발표라 언론 검색이 안 될 때 대신 보인다. 주소는 https 만.
export function outlookNewsFromGov(rows, max = 10) {
  const out = [];
  for (const r of rows || []) {
    const link = String((r && r.url) || '').trim(), title = String((r && r.name) || '').replace(/\s+/g, ' ').trim(), d = String((r && r.date) || '');
    if (!title || !/^https:\/\//.test(link)) continue;
    const at = /^\d{8}$/.test(d) ? Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), 0) : 0;
    out.push({title, source: String((r && r.sub) || '정책브리핑').slice(0, 34), at, link, ...(at ? {day: d} : {})});
  }
  return olFinish(out, max, false); // 정부 발표는 기관마다 다른 공식 자료라 묶지 않는다
}
// 날짜만 아는 자료(YYYYMMDD)의 표시: 오늘·어제·N일 전, 7일부터는 월/일.
export function outlookDay(d8, now = Date.now()) {
  const m = /^(\d{4})(\d\d)(\d\d)$/.exec(String(d8 || '')); if (!m) return '';
  const n = Math.floor((now + 9 * 3600_000) / 86400_000) - Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400_000;
  return n === 0 ? '오늘' : n === 1 ? '어제' : n > 1 && n < 7 ? `${n}일 전` : `${+m[2]}/${+m[3]}`;
}
export function outlookAgo(at, now = Date.now()) {
  if (!at) return '';
  const m = Math.floor((now - at) / 60000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  if (m < 1440) return `${Math.floor(m / 60)}시간 전`;
  if (m < 7 * 1440) return `${Math.floor(m / 1440)}일 전`;
  const k = new Date(at + 9 * 3600_000);
  return `${k.getUTCMonth() + 1}/${k.getUTCDate()}`;
}

// v1.180 설정 > 외부 연결 '공개 자료': 자동으로 받는 공공데이터의 연결 지도. 아래 표(OLPUB_*) 한 곳이 탭·연결도(노드)·상태를 모두 만든다.
// 노드는 기관(출처) → 연결 경로(키·게시 파일·직접) → 보이는 화면 세 줄이고, 자료(dataset) 하나가 그 셋을 잇는다.
// 입력은 화면이 모은 값뿐이다(keys: 키 있음 여부, cache/err: 정책 동향 묶음별 결과, wx·news: 날씨·뉴스 마지막 결과, pub: 게시 파일 확인 결과, ext: 확장 기능 여부).
// 상태: ok 연결됨 · warn 일부 문제/일부 연결 안 됨 · err 받지 못함 · off 연결 안 됨 · idle 아직 받기 전 · demo 둘러보기 예시. 키가 있다는 것은 저장 때 시험 호출이 성공했다는 뜻이다.
// (정책 동향 묶음은 본 번들이 직접 못 쓰므로 순수 함수를 본 번들 모듈인 여기에 둔다.)
const OLPUB_ORGS = [['assembly', '국회·열린국회정보', 'assembly', '국회'], ['moleg', '법제처', 'dataGo', '법제처'], ['korea', '정책브리핑', 'dataGo', '정책브리핑'], ['welfare', '복지로·정부24', 'dataGo', '복지로·정부24'], ['mois', '행정안전부', 'dataGo', '행정안전부'],
  ['mogef', '성평등가족부', 'dataGo', '성평등가족부'], ['kyci', '한국청소년활동진흥원', 'kyci', '활동진흥원'], ['kywa', '한국청소년상담복지개발원', 'kywa', '상담복지개발원'], ['nypi', '한국청소년정책연구원', 'nypi', '정책연구원'], ['other', '분야별 공공기관', 'dataGo', '분야별 기관'],
  ['youthcenter', '온통청년', 'youth', '온통청년'], ['openmeteo', 'Open-Meteo', 'weather', 'Open-Meteo'], ['gnews', '구글 뉴스', 'news', '구글 뉴스'], ['lawmaking', '국민참여입법센터', 'polsrc', '입법센터'], ['council', '부천시의회', 'polsrc', '부천시의회'], ['bojo', '보조금통합포털', 'polsrc', '보조금포털'], ['bucheon', '부천시청', 'polsrc', '부천시청']];
const OLPUB_PATHS = [['dataGo', '공공데이터포털 키', 'dataGo'], ['assembly', '열린국회정보 키', 'assembly'], ['youth', '온통청년 키 + 확장', 'youth'], ['pub', '게시 파일(키 없음)', 'kywa'], ['direct', '직접 받기(키 없음)', 'weather'], ['ext', '확장·중계 받기(키 없음)', 'news']];
// 화면: [id, 이름, 묶음, 열 화면, 정책 동향 탭]
const OLPUB_SCREENS = [['policy:bill', '법률안', '정책 동향 · 국회', 'policy', 'bill'], ['policy:notice', '국회 입법예고', '정책 동향 · 국회', 'policy', 'notice'], ['policy:petition', '청원', '정책 동향 · 국회', 'policy', 'petition'], ['policy:report', '연구보고서', '정책 동향 · 국회', 'policy', 'report'],
  ['policy:law', '법령', '정책 동향 · 법령', 'policy', 'law'], ['policy:ordin', '자치법규', '정책 동향 · 법령', 'policy', 'ordin'], ['policy:rule', '행정규칙', '정책 동향 · 법령', 'policy', 'rule'], ['policy:expc', '법령해석', '정책 동향 · 법령', 'policy', 'expc'],
  ['policy:mnotice', '부처 입법예고', '정책 동향 · 법령', 'policy', 'mnotice'], ['policy:council', '부천시의회', '정책 동향 · 법령', 'policy', 'council'], ['policy:grant', '공모사업', '정책 동향 · 정부·지원', 'policy', 'grant'], ['policy:city', '부천시 공고', '정책 동향 · 정부·지원', 'policy', 'city'],
  ['policy:gov', '정부 발표', '정책 동향 · 정부·지원', 'policy', 'gov'], ['policy:benefit', '지원 서비스', '정책 동향 · 정부·지원', 'policy', 'benefit'], ['policy:ythp', '온통청년', '정책 동향 · 정부·지원', 'policy', 'ythp'], ['policy:facility', '청소년 시설', '정책 동향 · 정부·지원', 'policy', 'facility'], ['policy:cert', '인증 프로그램', '정책 동향 · 정부·지원', 'policy', 'cert'], ['policy:field', '현장', '정책 동향 · 정부·지원', 'policy', 'field'],
  ['policy:survey', '조사 문항', '정책 동향 · 조사', 'policy', 'survey'], ['policy:stat', '실태조사 통계', '정책 동향 · 조사', 'policy', 'stat'], ['policy:kyci', '상담·활동 통계', '정책 동향 · 조사', 'policy', 'kyci'], ['policy:pop', '인구 현황', '정책 동향 · 인구', 'policy', ''],
  ['home:policy', '정책 동향 카드', '홈', 'home', ''], ['home:weather', '날씨 카드', '홈', 'home', ''], ['home:news', '관련 뉴스 카드', '홈', 'home', '']];
// 자료: [id, 이름, 기관들, 경로, 화면들, 캐시 이름 규칙 | 게시 파일 | 'demand']
const OLPUB_DS = [
  ['bill', '의원 발의 법률안', ['assembly'], 'assembly', ['policy:bill', 'home:policy'], /^bill:/], ['notice', '국회 입법예고', ['assembly'], 'assembly', ['policy:notice'], /^notice:/],
  ['petition', '청원', ['assembly'], 'assembly', ['policy:petition'], /^petition:/], ['report', '국회입법조사처 보고서', ['assembly'], 'assembly', ['policy:report'], /^report:/],
  ['law', '현행 법령', ['moleg'], 'dataGo', ['policy:law'], /^law:/], ['ordin', '자치법규', ['moleg'], 'dataGo', ['policy:ordin'], /^ordin(All)?:/], ['rule', '행정규칙·법령해석례', ['moleg'], 'dataGo', ['policy:rule', 'policy:expc'], /^(rule|expc):/],
  ['gov', '정책브리핑 정책뉴스', ['korea'], 'dataGo', ['policy:gov', 'home:news'], /^govall$/], ['press', '정부 부처 보도자료', ['korea'], 'ext', ['policy:gov', 'home:news'], /^press:/], ['benefit', '정부24·복지로 지원 서비스', ['welfare'], 'dataGo', ['policy:benefit'], /^benefit:/],
  ['pop', '주민등록 인구(행정동·1세 단위)', ['mois'], 'dataGo', ['policy:pop', 'home:policy'], /^pop(x|g)?$/],
  ['fac-api', '청소년수련시설(경기)', ['mogef'], 'dataGo', ['policy:facility'], /^facility$/], ['act-api', '수련활동 신고·시설 안전 평가(부천)', ['kyci'], 'dataGo', ['policy:facility'], /^facility$/],
  ['cert', '청소년 활동 인증프로그램', ['mogef'], 'dataGo', ['policy:cert'], /^cert$/], ['stat', '청소년 종합 실태조사 통계', ['mogef'], 'dataGo', ['policy:stat'], /^statidx$/],
  ['survey', '청소년·청년 조사 문항 검색', ['nypi'], 'dataGo', ['policy:survey'], 'demand'], ['field', '분야별 현장 공공데이터', ['other'], 'dataGo', ['policy:field'], /^field:/],
  ['ythp', '청년정책(부천시 신청 가능)', ['youthcenter'], 'youth', ['policy:ythp', 'home:policy'], /^ythall$/],
  ['pub-fac', '청소년 시설·기관 목록', ['mogef', 'kywa', 'kyci'], 'pub', ['policy:facility'], 'kyci/fac.json.gz'], ['pub-kyci', '상담·복지·활동 통계 파일데이터', ['kywa', 'kyci'], 'pub', ['policy:kyci'], 'policy-kyci.json'],
  ['weather', '날씨·공기질 예보', ['openmeteo'], 'direct', ['home:weather'], 'weather'], ['news', '관련 뉴스(구글 뉴스 검색)', ['gnews'], 'ext', ['home:news'], 'news'],
  ['mnotice', '부처 입법예고(의견 접수 중)', ['lawmaking'], 'ext', ['policy:mnotice'], /^mnotice:/], ['council', '부천시의회 의안(이번 대)', ['council'], 'ext', ['policy:council'], /^council$/], ['grant', '접수 중 공모', ['bojo'], 'ext', ['policy:grant'], /^grantall$/], ['city', '부천시 고시·공고', ['bucheon'], 'ext', ['policy:grant', 'policy:city'], /^cityall$/],
];
// 탭: [id, 이름, 종류, 거르는 방법, 주소, 설명, 꺼져 있을 때 안내]
const OLPUB_TABS = [
  ['dataGo', '공공데이터포털', 'path', d => d[3] === 'dataGo', 'apis.data.go.kr · api.odcloud.kr', '청소년 시설·활동, 법령·자치법규, 주민등록 인구, 정책뉴스, 지원 서비스, 조사 자료를 정책 동향·홈 카드에 읽기 전용으로 받습니다.', '키를 넣으면 청소년 시설·법령·인구 등을 받습니다(필수).', '공공데이터포털'],
  ['assembly', '열린국회정보', 'path', d => d[3] === 'assembly', 'open.assembly.go.kr', '22대 국회 발의 법률안, 입법예고, 청원, 입법조사처 보고서. 키가 없으면 건수와 최근 5건만 보입니다.', '키가 없으면 법률안 건수와 최근 5건만 보입니다(선택).', '열린국회정보'],
  ['youth', '온통청년', 'path', d => d[3] === 'youth', 'www.youthcenter.go.kr (확장이 대신 받음)', '부천시 거주자가 신청할 수 있는 청년정책과 신청 기간.', '온통청년 인증키를 넣으면 청년정책 탭과 홈 카드가 채워집니다(선택).', '온통청년'],
  ['nypi', '한국청소년정책연구원', 'org', d => d[2].includes('nypi'), 'apis.data.go.kr', '청소년·청년 조사 7종의 문항을 낱말로 찾습니다(정책 동향 > 조사 문항). 검색할 때만 호출합니다.', '공공데이터포털 키를 넣으면 조사 문항을 검색할 수 있습니다.', '정책연구원'],
  ['kyci', '한국청소년활동진흥원', 'org', d => d[2].includes('kyci'), 'apis.data.go.kr · sysmetrix.github.io', '수련활동 신고·시설 안전 평가(공공데이터포털 키)와 상담·활동 통계·시설 목록 파일데이터(게시 파일, 키 없음).', '게시 파일은 키 없이 받고, 수련활동 신고·시설 평가는 공공데이터포털 키가 필요합니다.', '활동진흥원'],
  ['kywa', '한국청소년상담복지개발원', 'org', d => d[2].includes('kywa'), 'sysmetrix.github.io', '상담·복지 파일데이터 31종과 청소년 시설·기관 목록. 공공데이터포털 파일데이터를 변환해 게시한 것이라 키가 필요 없습니다.', '', '상담복지개발원'],
  ['weather', '날씨·공기질', 'free', d => d[3] === 'direct', 'api.open-meteo.com · air-quality-api.open-meteo.com', '홈 날씨 카드의 예보와 미세먼지. 키가 필요 없습니다. 위치 이름은 bigdatacloud 로 찾습니다.', '', '날씨·공기질'],
  ['news', '관련 뉴스', 'free', d => d[5] === 'news', 'news.google.com (확장이 대신 받음)', '홈 관련 뉴스 카드. 키가 필요 없습니다. 확장이 없으면 중계 사이트로 받습니다.', '', '관련 뉴스'],
  ['polsrc', '입법·의회·공모', 'free', d => d[3] === 'ext' && d[5] !== 'news', 'opinion.lawmaking.go.kr · council.bucheon.go.kr · www.bojo.go.kr · www.bucheon.go.kr · www.korea.kr (확장이 대신 받음)', '부처 입법예고, 부처 보도자료, 부천시의회 의안, 접수 중 공모, 부천시 고시·공고. 키가 필요 없고 GW 비서 확장이 최신 판이어야 받습니다.', '', '입법·의회·공모'],
];
export function outlookPublicMap({keys = {}, cache = {}, err = {}, vote = false, wx = null, wxErr = '', news = null, newsErr = '', pub = {}, ext = {}, demo = false} = {}) {
  const num = v => (Number.isFinite(v) ? v : 0), clip = (v, n) => String(v || '').slice(0, n);
  const names = [...new Set([...Object.keys(cache), ...Object.keys(err)])];
  const newsAt = Math.max(0, ...(news && typeof news === 'object' ? Object.keys(news) : []).map(k => num(news[k] && news[k].at)));
  const evalDs = d => {
    const [id, , , path, , src] = d;
    const keyed = path in keys || path === 'dataGo' || path === 'assembly' || path === 'youth';
    const base = {keyed, at: 0, error: '', onDemand: src === 'demand'};
    if (demo) return {...base, state: 'demo'};
    if (path === 'pub') { const r = pub[src]; return !r ? {...base, state: 'idle'} : r.ok ? {...base, state: 'ok', at: num(r.at)} : {...base, state: 'err', error: clip(r.err || '받지 못했습니다', 80)}; }
    if (path === 'direct') { const have = !!(wx && wx.at); return {...base, at: num(wx && wx.at), state: wxErr && !have ? 'err' : wxErr ? 'warn' : have ? 'ok' : 'idle', error: clip(wxErr, 80)}; }
    if (src === 'news') { const have = newsAt > 0; return {...base, at: newsAt, state: newsErr && !have ? 'err' : newsErr ? 'warn' : have ? 'ok' : 'idle', error: clip(newsErr, 80)}; }
    if (path !== 'ext' && !keys[path]) return {...base, state: 'off'};
    if (path === 'youth' && ext.youth === false) return {...base, state: 'warn', error: '확장 업데이트 필요'};
    if (src === 'demand') return {...base, state: 'ok'};
    const ns = names.filter(n => src.test(n)), bad = ns.filter(n => err[n]), good = ns.filter(n => cache[n] && cache[n].ok !== false && !err[n]);
    const at = Math.max(0, ...ns.map(n => num(cache[n] && cache[n].at)));
    if (path === 'ext' && bad.some(n => /확장.*최신/.test(err[n]))) return {...base, at, state: 'warn', error: '확장 업데이트 필요'};
    const hasVote = id === 'bill' && vote;
    return {...base, at, error: bad.length ? clip(err[bad[0]], 80) : '', state: bad.length && !good.length ? 'err' : bad.length ? 'warn' : good.length || hasVote ? 'ok' : 'idle'};
  };
  const agg = list => {
    const act = list.filter(i => i.state !== 'off');
    if (!list.length || !act.length) return 'off';
    if (act.every(i => i.state === 'demo')) return 'demo';
    const bad = act.some(i => i.state === 'err' || i.state === 'warn'), good = act.some(i => i.state === 'ok' || (i.state === 'idle' && i.keyed)), partOff = act.length < list.length;
    if (bad) return good || act.some(i => i.state === 'warn') ? 'warn' : 'err';
    if (partOff) return good ? 'warn' : 'idle';
    return good ? 'ok' : 'idle';
  };
  const label = (state, list) => {
    const act = list.filter(i => i.state !== 'off');
    if (state === 'demo') return '예시 자료';
    if (state === 'off') return '연결 안 됨';
    if (state === 'err') return '받지 못함';
    if (state === 'idle') return '아직 받기 전';
    if (state === 'warn') return act.some(i => i.error === '확장 업데이트 필요') ? '확장 업데이트 필요' : act.some(i => i.state === 'err' || i.state === 'warn') ? '일부 문제' : '일부 연결 안 됨';
    return '연결됨';
  };
  const dsViews = OLPUB_DS.map(d => ({id: d[0], name: d[1], orgs: d[2], path: d[3], screens: d[4], ...evalDs(d)}));
  const dsById = Object.fromEntries(dsViews.map(d => [d.id, d]));
  const node = (ids, extra) => { const list = ids.map(i => dsById[i]); const state = agg(list); return {...extra, ds: ids, state, label: label(state, list)}; };
  const dsOf = pred => OLPUB_DS.filter(pred).map(d => d[0]);
  const pathName = Object.fromEntries(OLPUB_PATHS.map(p => [p[0], p[1]])), orgName = Object.fromEntries(OLPUB_ORGS.map(o => [o[0], o[1]])), scrName = Object.fromEntries(OLPUB_SCREENS.map(s => [s[0], s[1]]));
  const view = d => ({...d, pathName: pathName[d.path], orgNames: d.orgs.map(o => orgName[o]), screenViews: d.screens.map(s => ({id: s, name: scrName[s]}))});
  const tabs = OLPUB_TABS.map(([id, name, kind, pick, host, gives, offHint, short]) => {
    const ids = OLPUB_DS.filter(pick).map(d => d[0]), n = node(ids, {id, name, short, kind, host, gives}), items = ids.map(i => view(dsById[i]));
    const offNames = items.filter(i => i.state === 'off').map(i => i.name);
    const hint = n.state === 'off' ? offHint : n.state === 'warn' && offNames.length && !items.some(i => i.state === 'err' || i.state === 'warn') ? `키가 필요한 자료: ${offNames.join(', ')}. ${offHint}` : n.state === 'ok' && !Math.max(0, ...items.map(i => i.at)) && items.some(i => i.keyed) ? '키가 저장돼 있습니다. 정책 동향을 열면 자료를 받습니다.' : n.state === 'idle' ? '홈을 열면 처음 받습니다.' : '';
    return {...n, items, at: Math.max(0, ...items.map(i => i.at)), hint: demo ? '' : hint};
  });
  const orgs = OLPUB_ORGS.map(([id, name, tab, short]) => node(dsOf(d => d[2].includes(id)), {id, name, short, tab}));
  const paths = OLPUB_PATHS.map(([id, name, tab]) => node(dsOf(d => d[3] === id), {id, name, tab}));
  const screens = OLPUB_SCREENS.map(([id, name, group, v, tab]) => node(dsOf(d => d[4].includes(id)), {id, name, chip: v === 'home' ? '홈 · ' + name : name, group, view: v, tab}));
  // 차선: 경로 하나마다 {경로 노드, 그 경로로 들어오는 기관들, 그 경로가 채우는 화면들}. 칩의 상태·강조는 그 차선의 자료만으로 계산한다(같은 기관·화면이 여러 차선에 나올 수 있다).
  const lanes = OLPUB_PATHS.map(([pid, pname, ptab]) => {
    const own = OLPUB_DS.filter(d => d[3] === pid), ids = own.map(d => d[0]);
    const pick = (list, key) => list.filter(x => own.some(d => (key === 'o' ? d[2] : d[4]).includes(x[0]))).map(x => { const lds = own.filter(d => (key === 'o' ? d[2] : d[4]).includes(x[0])).map(d => d[0]); return key === 'o' ? node(lds, {id: x[0], name: x[1], short: x[3], tab: x[2]}) : node(lds, {id: x[0], name: x[1], chip: x[3] === 'home' ? '홈 · ' + x[1] : x[1], group: x[2], view: x[3], tab: x[4]}); });
    return {...node(ids, {id: pid, name: pname, tab: ptab}), orgs: pick(OLPUB_ORGS, 'o'), screens: pick(OLPUB_SCREENS, 's')};
  });
  return {tabs, orgs, paths, screens, lanes, datasets: dsViews.map(d => view(d))};
}
