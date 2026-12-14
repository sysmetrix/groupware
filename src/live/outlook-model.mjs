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
  const th = next.find(h => outlookIsThunder(h.code)); if (th) return `${at(th)}쯤 천둥·번개가 예보되어 있습니다. 외출에 주의하세요.`;
  const nowWet = outlookIsRain(w.now.code) || outlookIsSnow(w.now.code);
  const sn = next.find(h => outlookIsSnow(h.code) && (h.pop === null || h.pop >= 40)); if (sn) return nowWet ? '지금 눈이 오고 있습니다. 길이 미끄러울 수 있어요.' : `${at(sn)}쯤 눈 예보가 있습니다. 미끄럼에 주의하세요.`;
  const rn = next.find(h => outlookIsRain(h.code) && (h.pop === null || h.pop >= 50)) || next.find(h => (h.pop || 0) >= 60);
  if (rn) return nowWet ? '지금 비가 오고 있습니다. 우산을 챙기세요.' : `${at(rn)}쯤 비 예보가 있습니다. 우산을 챙기세요.`;
  if (nowWet) return '지금 비가 오고 있습니다. 우산을 챙기세요.';
  // v1.113: 앞으로 12시간에는 비가 없어도(이미 지났거나 밤) 오늘 하루 예보가 비·눈이면 '주의할 날씨 없음'이라고 하지 않는다.
  const day0 = w.days && w.days[0];
  if (day0 && (day0.pop || 0) >= 60) return outlookIsSnow(day0.code) ? `오늘 눈 예보가 있습니다(강수확률 ${day0.pop}%). 미끄럼에 주의하세요.` : `오늘 비 예보가 있습니다(강수확률 ${day0.pop}%). 우산을 챙기세요.`;
  if (w.air && w.air.worst >= 2) return `미세먼지가 '${w.air.worstLabel}' 수준입니다. 마스크를 챙기고 환기는 짧게 하세요.`;
  const t = w.now.feels !== null ? w.now.feels : w.now.temp, today = w.days && w.days[0];
  if (t <= 0) return '체감 기온이 영하입니다. 따뜻하게 입고 나가세요.';
  if (t >= 31) return '무더운 날씨입니다. 물을 자주 마시고 한낮 야외 활동은 줄이세요.';
  if (today && today.max !== null && today.min !== null && today.max - today.min >= 10) return `오늘 일교차가 ${Math.round(today.max - today.min)}도로 큽니다. 겉옷을 챙기세요.`;
  return '특별히 주의할 날씨는 없습니다.';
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
function olFinish(list, max) {
  const seen = new Set();
  return list.sort((a, b) => b.at - a.at).filter(r => { const k = olKey(r.title); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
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
// 정책브리핑 정책뉴스(공공데이터, policy/policy.js 가 받아 둔 govall 목록을 주제 낱말로 거른 것) → 뉴스 줄. 공식 발표라 언론 검색이 안 될 때 대신 보인다. 주소는 https 만.
export function outlookNewsFromGov(rows, max = 10) {
  const out = [];
  for (const r of rows || []) {
    const link = String((r && r.url) || '').trim(), title = String((r && r.name) || '').replace(/\s+/g, ' ').trim(), d = String((r && r.date) || '');
    if (!title || !/^https:\/\//.test(link)) continue;
    const at = /^\d{8}$/.test(d) ? Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), 0) : 0;
    out.push({title, source: String((r && r.sub) || '정책브리핑').slice(0, 20), at, link});
  }
  return olFinish(out, max);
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
