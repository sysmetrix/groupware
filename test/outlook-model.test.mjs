import test from 'node:test';
import assert from 'node:assert/strict';
import * as o from '../src/live/outlook-model.mjs';
import {policyHomeSummary} from '../src/live/policy-model.mjs';

const forecast = (over = {}) => ({
  current: {time: '2026-12-10T09:30', temperature_2m: 4.8, apparent_temperature: 1.7, weather_code: 3, wind_speed_10m: 3, relative_humidity_2m: 70, precipitation: 0, is_day: 1},
  hourly: {time: Array.from({length: 48}, (_, i) => `2026-12-${i < 24 ? '10' : '11'}T${String(i % 24).padStart(2, '0')}:00`), temperature_2m: Array(48).fill(3), precipitation_probability: Array(48).fill(10), weather_code: Array(48).fill(3), is_day: Array(48).fill(1)},
  daily: {time: ['2026-12-10', '2026-12-11', '2026-12-12'], weather_code: [3, 3, 3], temperature_2m_max: [8, 7, 6], temperature_2m_min: [2, 1, 0], precipitation_probability_max: [10, 20, 30], sunrise: ['2026-12-10T07:36', '2026-12-11T07:36', '2026-12-12T07:37'], sunset: ['2026-12-10T17:14', '2026-12-11T17:14', '2026-12-12T17:14']},
  ...over,
});

test('날씨 부호는 한국어 이름과 그림 종류로, 밤에는 달로 바뀐다', () => {
  assert.deepEqual(o.outlookWx(0, true), {label: '맑음', kind: 'sun', known: true});
  assert.equal(o.outlookWx(0, false).kind, 'moon');
  assert.equal(o.outlookWx(2, false).kind, 'partlyNight');
  assert.equal(o.outlookWx(63).kind, 'rain');
  assert.equal(o.outlookWx(95).kind, 'thunder');
  assert.equal(o.outlookWx(12345).known, false);
});

test('미세먼지 등급은 환경부 기준 경계값을 지킨다', () => {
  assert.equal(o.outlookAirGrade(30, 15).worstLabel, '좋음');
  assert.equal(o.outlookAirGrade(31, 15).pm10Label, '보통');
  assert.equal(o.outlookAirGrade(81, 10).pm10Label, '나쁨');
  assert.equal(o.outlookAirGrade(20, 76).worstLabel, '매우 나쁨');
  assert.equal(o.outlookAirGrade(null, null).worstLabel, '');
});

test('예보를 줄이고 지금 시각부터 24시간을 고른다', () => {
  const w = o.outlookWeatherParse(forecast(), {current: {pm10: 40, pm2_5: 20}});
  assert.equal(w.now.temp, 4.8);
  assert.equal(w.hours[0].time, '2026-12-10T09:00');
  assert.equal(w.hours.length, 24);
  assert.equal(w.days.length, 3);
  assert.equal(w.days[0].sunset, '17:14');
  assert.equal(w.air.pm10Label, '보통');
  assert.equal(o.outlookWeatherParse(forecast(), null).air, null);
  assert.equal(o.outlookWeatherParse({}, null), null);
  assert.equal(o.outlookWeatherParse(forecast({current: {time: 'x'}}), null), null);
});

test('조언: 천둥 > 비 > 미세먼지 > 추위 순서이고 없으면 특이사항 없음', () => {
  const base = () => o.outlookWeatherParse(forecast(), null);
  assert.match(o.outlookAdvice(base()), /특이사항 없음/);
  const rain = base(); rain.hours[3].code = 63; rain.hours[3].pop = 80;
  assert.match(o.outlookAdvice(rain), /12시쯤 비 예보|우산/);
  const thunder = base(); thunder.hours[2].code = 95; thunder.hours[3].code = 63; thunder.hours[3].pop = 90;
  assert.match(o.outlookAdvice(thunder), /천둥/);
  const dust = o.outlookWeatherParse(forecast(), {current: {pm10: 120, pm2_5: 20}});
  assert.match(o.outlookAdvice(dust), /미세먼지/);
  const cold = base(); cold.now.feels = -3;
  assert.match(o.outlookAdvice(cold), /영하/);
  assert.equal(o.outlookAdvice(null), '');
});

test('위치는 소수 둘째 자리로 줄이고 이상한 값은 버린다', () => {
  assert.deepEqual(o.outlookLocClean({lat: 37.48291, lon: 126.79731, name: '부천시<b>', src: 'gps'}), {lat: 37.48, lon: 126.8, name: '부천시b', src: 'gps'});
  assert.equal(o.outlookLocClean({lat: 99, lon: 1}), null);
  assert.equal(o.outlookLocClean({lat: 'x', lon: 1}), null);
  assert.equal(o.outlookLocClean(null), null);
  assert.equal(o.outlookPlaceName({city: '부천시', locality: '소사본3동', principalSubdivision: '경기도'}), '부천시 소사본3동');
  assert.equal(o.outlookPlaceName({city: '', locality: '', principalSubdivision: '경기도'}), '경기도');
});

test('뉴스 검색어와 주소: 낱말은 최대 3개 OR, 지역은 앞에 붙는다', () => {
  assert.equal(o.outlookNewsQuery(['청소년'], ''), '청소년 정책 when:14d');
  assert.equal(o.outlookNewsQuery(['여성', '양성평등', '성평등', '넷째'], '부천'), '부천 (여성 OR 양성평등 OR 성평등) when:14d');
  assert.equal(o.outlookNewsQuery([], ''), '');
  const u = o.outlookNewsUrl('청소년 정책 when:14d');
  assert.ok(u.startsWith('https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fnews.google.com%2Frss%2Fsearch%3Fq%3D'));
});

test('뉴스 거르기: 최신순·제목 겹침 제거·https만·언론사 분리·한 달 넘은 기사 제외', () => {
  const now = Date.UTC(2026, 11, 10, 3, 0, 0);
  const j = {status: 'ok', items: [
    {title: '청소년 정책 발표 - 연합뉴스', link: 'https://news.google.com/a', pubDate: '2026-12-08 06:38:01'},
    {title: '청소년 정책 발표 - 다른신문', link: 'https://news.google.com/b', pubDate: '2026-12-09 06:38:01'},
    {title: '지자체 청소년 사업 - 일보', link: 'javascript:alert(1)', pubDate: '2026-12-09 06:38:01'},
    {title: '아주 오래된 기사 - 일보', link: 'https://news.google.com/c', pubDate: '2026-10-01 06:38:01'},
    {title: '새 기사 - 방송', link: 'https://news.google.com/d', pubDate: '2026-12-10 01:00:00'},
  ]};
  const r = o.outlookNewsParse(j, now);
  assert.deepEqual(r.map(x => x.title), ['새 기사', '청소년 정책 발표', ]);
  assert.equal(r[0].source, '방송');
  assert.equal(r[1].link, 'https://news.google.com/b');
  assert.equal(o.outlookNewsParse({status: 'error'}), null);
  assert.equal(o.outlookNewsParse(null), null);
  assert.equal(o.outlookAgo(now - 5 * 60000, now), '5분 전');
  assert.equal(o.outlookAgo(now - 3 * 3600000, now), '3시간 전');
  assert.equal(o.outlookAgo(now - 2 * 86400000, now), '2일 전');
  assert.equal(o.outlookAgo(0, now), '');
});

test('홈 정책 요약: 키가 있으면 12개월 막대·늘어남, 없으면 건수만', () => {
  const rows = [];
  const add = (d, n) => { for (let i = 0; i < n; i++) rows.push({id: d + i, name: '법안' + d + i, date: d}); };
  ['20260301', '20260401', '20260501', '20260601', '20260701', '20260801', '20260901'].forEach(d => add(d, 1));
  ['20261001', '20261101'].forEach(d => add(d, 4));
  add('20261201', 2);
  const s = policyHomeSummary({full: true, total: rows.length, rows}, '20261210', {b: 100, diff: -5, pct: -4.8});
  assert.equal(s.series.length, 12);
  assert.equal(s.series[11].ym, '202612');
  assert.equal(s.series[11].n, 2);
  assert.equal(s.max, 4);
  assert.equal(s.latest.length, 3);
  assert.equal(s.latest[0].date, '20261201');
  assert.equal(s.recent3, 9); // 9·10·11월(이번 달 제외, 정책 동향 화면과 같은 기준)
  assert.ok(s.pop && s.pop.b === 100);
  const k = policyHomeSummary({full: false, total: 42, rows: rows.slice(0, 5)}, '20261210', null);
  assert.equal(k.series.length, 0);
  assert.equal(k.rise, null);
  assert.equal(k.recent3, null);
  assert.equal(k.total, 42);
  assert.equal(k.pop, null);
  assert.equal(policyHomeSummary(null, '20261210', null), null);
});
