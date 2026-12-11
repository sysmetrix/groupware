import test from 'node:test';
import assert from 'node:assert/strict';
import {outlookNewsParseRss, outlookNewsParse, outlookNewsFromGov, outlookNewsUrlAo, outlookNewsUrl, outlookNewsQuery} from '../src/live/outlook-model.mjs';

// 아래 XML은 2026-12-11 Google 뉴스 RSS 실제 응답의 모양을 따라 지어낸 것이다(채널 제목·이미지 제목이 항목 앞에 있고, 항목 제목 끝에 ' - 매체', source 칸, CDATA 없음, &amp; 이스케이프).
const NOW = Date.UTC(2026, 11, 11, 13, 0, 0);
const item = (title, link, pub, source, extra = '') => `<item><title>${title}</title><link>${link}</link><guid isPermaLink="false">x</guid><pubDate>${pub}</pubDate><description>&lt;a href="${link}"&gt;${title}&lt;/a&gt;</description><source url="https://example.kr">${source}</source>${extra}</item>`;
const RSS = items => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><generator>NFE/5.0</generator><title>"(청소년 OR 청년) 정책 when:14d" - Google 뉴스</title><link>https://news.google.com/search?q=a&amp;hl=ko</link><image><title>Google 뉴스</title><url>https://x/y.png</url><link>https://news.google.com/</link></image><description>Google 뉴스</description>${items.join('')}</channel></rss>`;

test('RSS 원문: 제목·매체·시각·주소를 읽고 채널·이미지 제목은 기사로 세지 않는다', () => {
  const rows = outlookNewsParseRss(RSS([item('청년 정책 설명회 &amp; 상담 - 연합뉴스', 'https://news.google.com/rss/articles/AAA?oc=5', 'Thu, 10 Dec 2026 06:19:51 GMT', '연합뉴스'), item('청소년 참여 기구 확대 - 정책브리핑', 'https://news.google.com/rss/articles/BBB?oc=5', 'Fri, 11 Dec 2026 01:00:00 GMT', '정책브리핑')]), NOW);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(r => r.title), ['청소년 참여 기구 확대', '청년 정책 설명회 & 상담']); // 최신순, 매체 꼬리 제거, 엔티티 풀기
  assert.deepEqual(rows.map(r => r.source), ['정책브리핑', '연합뉴스']);
  assert.equal(rows[1].at, Date.UTC(2026, 11, 10, 6, 19, 51)); assert.ok(rows.every(r => r.link.startsWith('https://news.google.com/')));
});

test('RSS 원문: 같은 제목은 한 번, 한 달 지난 기사·https 아닌 주소·빈 제목은 뺀다', () => {
  const rows = outlookNewsParseRss(RSS([
    item('같은 기사 - 가', 'https://a.kr/1', 'Fri, 11 Dec 2026 02:00:00 GMT', '가'), item('같은 기사 - 나', 'https://a.kr/2', 'Fri, 11 Dec 2026 03:00:00 GMT', '나'),
    item('오래된 기사 - 다', 'https://a.kr/3', 'Mon, 02 Nov 2026 03:00:00 GMT', '다'), item('http 기사 - 라', 'http://a.kr/4', 'Fri, 11 Dec 2026 03:00:00 GMT', '라'), item(' - 마', 'https://a.kr/5', 'Fri, 11 Dec 2026 03:00:00 GMT', '마'),
  ]), NOW);
  assert.deepEqual(rows.map(r => [r.title, r.source]), [['같은 기사', '나']]); // 겹친 제목은 더 새 것 하나
});

test('RSS 원문: 매체 칸이 없으면 제목 꼬리로, 둘 다 없으면 빈 매체. CDATA 도 읽는다', () => {
  const x = `<rss version="2.0"><channel><title>t</title><item><title><![CDATA[제목입니다 - 어떤일보]]></title><link>https://a.kr/1</link><pubDate>Fri, 11 Dec 2026 02:00:00 GMT</pubDate></item><item><title>매체 없는 제목</title><link>https://a.kr/2</link><pubDate>Fri, 11 Dec 2026 01:00:00 GMT</pubDate></item></channel></rss>`;
  const rows = outlookNewsParseRss(x, NOW);
  assert.deepEqual(rows.map(r => [r.title, r.source]), [['제목입니다', '어떤일보'], ['매체 없는 제목', '']]);
});

test('RSS 원문: RSS가 아니거나(오류 화면·빈 글·JSON) 채널이 없으면 null, 기사가 0건인 정상 RSS는 빈 목록', () => {
  for (const bad of ['', null, undefined, '<html><body>Too Many Requests</body></html>', '{"error":"limit"}', '<rss version="2.0"></rss>']) assert.equal(outlookNewsParseRss(bad, NOW), null);
  assert.deepEqual(outlookNewsParseRss(RSS([]), NOW), []);
});

test('rss2json 응답 읽기는 그대로(하루 한도 오류 응답은 null)', () => {
  assert.equal(outlookNewsParse({status: 'error', message: "You have reached today's limit of new feeds"}), null);
  const r = outlookNewsParse({status: 'ok', items: [{title: '기사 - 매체', link: 'https://a.kr/1', pubDate: '2026-12-11 02:00:00'}]}, NOW);
  assert.deepEqual([r[0].title, r[0].source, r[0].at], ['기사', '매체', Date.UTC(2026, 11, 11, 2, 0, 0)]);
});

test('정책브리핑 발표를 뉴스 줄로: https 주소만, 최신순, 날짜 없는 것도 보이되 뒤로', () => {
  const rows = outlookNewsFromGov([{name: '청소년 정책 발표 A', date: '20261209', sub: '성평등가족부', url: 'https://www.korea.kr/a'}, {name: '청소년 정책 발표 B', date: '20261210', sub: '', url: 'https://www.korea.kr/b'}, {name: '주소 없는 발표', date: '20261211', url: ''}, {name: '날짜 없는 발표', date: '', sub: '교육부', url: 'https://www.korea.kr/d'}]);
  assert.deepEqual(rows.map(r => r.title), ['청소년 정책 발표 B', '청소년 정책 발표 A', '날짜 없는 발표']);
  assert.deepEqual([rows[0].source, rows[1].source, rows[2].at], ['정책브리핑', '성평등가족부', 0]); assert.equal(rows[0].at, Date.UTC(2026, 11, 10));
  assert.deepEqual(outlookNewsFromGov(null), []); assert.deepEqual(outlookNewsFromGov([{name: '', url: 'https://www.korea.kr/x'}]), []);
});

test('받기 주소: 두 경로가 같은 Google 뉴스 검색을 가리키고 검색어는 인코딩된다(경로가 달라도 같은 기사)', () => {
  const q = outlookNewsQuery(['청소년'], ''), ao = outlookNewsUrlAo(q), r2 = outlookNewsUrl(q);
  assert.ok(ao.startsWith('https://api.allorigins.win/raw?url=') && r2.startsWith('https://api.rss2json.com/v1/api.json?rss_url='));
  const inner = u => decodeURIComponent(u.split('url=')[1] ?? u.split('rss_url=')[1]);
  assert.equal(inner(ao), inner(r2)); assert.match(inner(ao), /^https:\/\/news\.google\.com\/rss\/search\?q=.+&hl=ko&gl=KR&ceid=KR:ko$/); assert.doesNotMatch(ao, /[ "<>]/);
});
