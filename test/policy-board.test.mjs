import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_MODES, policyModeOk, policyModeNorm, policyBoard, policyAllFeed} from '../src/live/policy-model.mjs';

// 아래 자료는 모두 지어낸 것이다.
const T = '20261210';
const row = (id, name, date, o = {}) => ({id, name, date, ...o});
const base = () => ({
  t8: T, youth: true,
  bills: {full: true, total: 4, rows: [row('b1', '가 법안', '20261201', {committee: '가위원회', result: ''}), row('b2', '나 법안', '20261108', {committee: '가위원회', result: '원안가결'}), row('b3', '다 법안', '20260601', {result: ''}), row('b4', '라 법안', '20250601', {result: '대안반영폐기'})]},
  notice: [row('n1', '예고 가', '20261212', {due: '20261212', sub: '교육위원회', url: 'https://pal.assembly.go.kr/x'}), row('n2', '예고 나', '20261230', {due: '20261230'}), row('n0', '지난 예고', '20261201', {due: '20261201'})],
  petition: [row('p1', '청원 가', '20260811')], report: [row('r1', '보고서 가', '20261001', {url: 'https://www.nars.go.kr/a'})],
  law: [row('l1', '아동복지법', '20261105', {type: '법률', change: '일부개정', org: '예시부'})], ordin: [row('o1', '부천시 청소년 조례', '20260301')],
  rule: [row('u1', '예시 고시', '20261203', {url: 'https://www.law.go.kr/u1'})], expc: [],
  gov: [row('g1', '정책 발표 가', '20261209', {url: 'https://www.korea.kr/g1', sub: '예시부'}), row('g2', '정책 발표 나', '20261125')],
  benefit: [{id: 'x1', name: '지원 가', rank: 2, sub: '예시부', url: 'https://plus.gov.kr/x1'}, {id: 'x0', name: '부천 지원', rank: 0, sub: '부천시'}],
  facility: [{name: '재단센터', ours: true, type: '수련관', cap: 300, url: 'https://www.bwyf.or.kr/a', act: {grade: '우수'}}, {name: '다른센터', ours: false, type: '문화의집', cap: 100, url: '', act: null}],
  cert: [row('c1', '인증 가', '20261125', {org: '재단센터', price: 0}), row('c2', '인증 나', '20261105', {org: '재단센터', price: 10000})],
  statN: 111, miss: {},
});

test('모드는 네 개: 한눈에·자료·재단·지역·보고서·근거, 예전 trend 는 한눈에로', () => {
  assert.deepEqual(POLICY_MODES.map(m => m[0]), ['brief', 'library', 'local', 'report']);
  assert.deepEqual(['brief', 'library', 'trend', 'x', undefined].map(policyModeOk), [true, true, false, false, false]);
  assert.deepEqual(['trend', 'brief', 'report', 'zzz', '', null].map(policyModeNorm), ['brief', 'brief', 'report', 'brief', 'brief', 'brief']);
});

test('현황판: 중요한 순서의 묶음과 줄, 줄마다 건수·최근·한 줄 요약·미리보기', () => {
  const g = policyBoard(base()), by = Object.fromEntries(g.flatMap(x => x.rows).map(r => [r.id, r]));
  assert.deepEqual(g.map(x => x.label), ['지금 확인', '국회', '법령·제도', '지원·정부', '현장(부천시)', '조사·통계']);
  assert.deepEqual(g.map(x => x.rows.map(r => r.id)), [['notice'], ['bill', 'petition', 'report'], ['law', 'ordin', 'rule', 'expc'], ['gov', 'benefit'], ['facility', 'cert'], ['stat', 'survey']]);
  assert.deepEqual([by.notice.n, by.notice.tone, by.notice.gist], [2, 'hot', '7일 안 마감 1건 · 가장 빠른 D-2']);
  assert.deepEqual(by.notice.top.map(x => [x.name, x.when]), [['예고 가', 'D-2'], ['예고 나', 'D-20']]);
  assert.deepEqual([by.bill.n, by.bill.latest, by.bill.top.map(x => x.name)], [4, '20261201', ['가 법안', '나 법안', '다 법안']]);
  assert.match(by.bill.gist, /최근 3개월 \d+건 · 계류 중 50%/);
  assert.match(by.bill.top[0].url, /^https:\/\/likms\.assembly\.go\.kr\/bill\/billDetail\.do\?billId=b1/);
  assert.equal(by.petition.gist, '가장 최근 2026-08-11'); assert.equal(by.report.top[0].url, 'https://www.nars.go.kr/a');
  assert.deepEqual([by.law.n, by.law.gist, by.ordin.n, by.rule.gist, by.expc.n, by.expc.gist], [1, '최근 1년 제·개정 1개', 1, '최근 1년 발령 1건', 0, '최근 1년 회신 0건']);
  assert.match(by.law.top[0].url, /^https:\/\/www\.law\.go\.kr\//);
  assert.deepEqual([by.gov.n, by.gov.gist], [2, '최근 2주 1건(그 앞 2주 1건)']);
  assert.deepEqual([by.benefit.gist, by.benefit.top[0].name], ['부천시 1 · 경기도 0 · 중앙 1', '부천 지원']);
  assert.deepEqual([by.facility.n, by.facility.gist, by.facility.top[0].name], [2, '재단 운영 1곳 · 안전 종합평가 모두 우수', '[재단] 재단센터']);
  assert.equal(by.facility.top[0].url, 'https://www.bwyf.or.kr/a');
  assert.deepEqual([by.cert.n, by.cert.gist, by.cert.top[0].sub], [2, '가장 최근 등록 2026-11-25', '재단센터 · 무료']);
  assert.deepEqual([by.stat.n, by.survey.state], [111, '검색형']);
});

test('현황판: 받지 못한 종류는 0건이 아니라 상태로, 청소년·청년이 아니면 현장 묶음 없음', () => {
  const o = {...base(), youth: false, notice: null, law: null, bills: null, statN: null, miss: {notice: '연결 필요', stat: '열면 목록을 만듭니다'}};
  const g = policyBoard(o), by = Object.fromEntries(g.flatMap(x => x.rows).map(r => [r.id, r]));
  assert.ok(!g.some(x => x.id === 'field'));
  assert.deepEqual([by.notice.n, by.notice.state, by.law.n, by.law.state, by.bill.n, by.bill.state], [null, '연결 필요', null, '받는 중', null, '받는 중']);
  assert.deepEqual([by.stat.n, by.stat.state], [null, '열면 목록을 만듭니다']);
  assert.deepEqual(policyBoard({t8: ''}), []); assert.deepEqual(policyBoard(null), []);
  const nokey = policyBoard({...base(), bills: {full: false, total: 141, rows: base().bills.rows}}).flatMap(x => x.rows).find(r => r.id === 'bill');
  assert.deepEqual([nokey.n, nokey.latest, nokey.gist], [141, '', '키 없이 받은 건수(최근 5건만 보임)']);
});

test('모아보기: 여러 종류를 한 모양으로 합치고 종류 이름·주소를 붙인다', () => {
  const f = policyAllFeed(base()), kinds = new Set(f.map(x => x.tab));
  assert.deepEqual([...kinds].sort(), ['benefit', 'bill', 'cert', 'expc', 'gov', 'law', 'notice', 'ordin', 'petition', 'report', 'rule'].filter(k => k !== 'expc').sort());
  const b = f.find(x => x.name === '가 법안');
  assert.deepEqual([b.label, b.tab, b.sub], ['법률안', 'bill', '가위원회']);
  assert.match(b.url, /billDetail\.do\?billId=b1/);
  assert.equal(f.find(x => x.tab === 'notice' && x.name === '예고 가').sub, '의견 제출 ~2026-12-12');
  assert.equal(f.find(x => x.tab === 'cert').url, '');
  assert.deepEqual(f.slice(0, 3).map(x => x.name), ['예고 나', '예고 가', '정책 발표 가']); // 날짜(입법예고는 마감일) 내림차순
  const ds = f.map(x => x.date); assert.ok(ds.every((d, i) => i === 0 || ds[i - 1] >= d), '최신순');
  assert.equal(policyAllFeed(null).length, 0);
  assert.equal(policyAllFeed(base(), 1).filter(x => x.tab === 'bill').length, 1);
});
