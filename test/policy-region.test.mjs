import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_POP_REGIONS, POLICY_POP_AREAS, POLICY_POP_GG, POLICY_POP_DEFAULT, policyPopRegion, policyPopRegionNorm, policyPopSameArea, policyPopCmpNorm, policyPopRangeNorm, policyPopRangeLabel, policyPopAges, policyPopAgesPack, policyPopAgesUnpack, policyPopRangeSum, policyPopBands, policyPopCities, policyPopGBuild, policyPopGOk, policyPopGMonths, policyPopGAges, policyPopDongTable, policyPopCityTable, policyPopCompare, policyPopSeries, policyPopTable, POLICY_POP_GROUPS, POLICY_TOPICS, POLICY_TOPICS_MORE, policyPopProfile, policyPopCustomGroup, policyPopGroupSum, policyPopGroupIsLegacy, policyPopFem, policyBasketClean, policyBasketAdd, policyBasketSet, policyBasketSection, POLICY_BASKET_SECTIONS, policyBriefDraft, policySearchUrl} from '../src/live/policy-model.mjs';

// 아래 행정동 자료는 모두 지어낸 것이다. 열 이름은 행안부 자료 명세(시도명·시군구명·읍면동명·N세남자·N세여자·110세이상 여자)와 같다.
const row = (code, sg, dong, ym, per = {}) => { const r = {행정기관코드: code, 기준연월: ym, 시도명: '경기도', 시군구명: sg, 읍면동명: dong, 계: 0}; let sum = 0; for (let a = 0; a <= 109; a++) { const n = per[a] ?? 1; r[a + '세남자'] = n; r[a + '세여자'] = n; sum += 2 * n; } r['110세이상 남자'] = 0; r['110세이상 여자'] = 1; sum += 1; r.계 = sum; return r; };

test('지역: 경기도 31개 시·군이 겹침 없이 네 권역에 나뉘고, 기본은 부천시', () => {
  assert.equal(POLICY_POP_REGIONS.length, 31);
  assert.equal(new Set(POLICY_POP_REGIONS.map(r => r.code)).size, 31); assert.equal(new Set(POLICY_POP_REGIONS.map(r => r.name)).size, 31); assert.equal(new Set(POLICY_POP_REGIONS.map(r => r.id)).size, 31);
  assert.deepEqual(POLICY_POP_AREAS, ['서부', '북부', '남부', '동부']);
  assert.ok(POLICY_POP_REGIONS.every(r => POLICY_POP_AREAS.includes(r.area) && /^41\d\d$/.test(r.code) && r.id === 'c' + r.code));
  assert.equal(POLICY_POP_DEFAULT, 'c4119'); assert.equal(policyPopRegion('c4119').name, '부천시'); assert.equal(policyPopRegion('gg'), POLICY_POP_GG); assert.equal(policyPopRegion('x'), null);
  assert.equal(policyPopRegionNorm('x'), 'c4119'); assert.equal(policyPopRegionNorm('c4139'), 'c4139'); assert.equal(policyPopRegionNorm('gg'), 'gg');
});

test('비교 후보: 같은 권역, 지금 지역·중복·모르는 값·5번째는 뺀다', () => {
  const same = policyPopSameArea('c4119');
  assert.ok(same.includes('c4139') && !same.includes('c4119') && !same.includes('c4128')); assert.deepEqual(policyPopSameArea('gg'), []);
  assert.deepEqual(policyPopCmpNorm(['c4139', 'c4139', 'c4119', 'zz', 'c4121'], 'c4119'), ['c4139', 'c4121']);
  assert.equal(policyPopCmpNorm(['c4139', 'c4121', 'c4157', 'c4127', 'c4117'], 'c4119').length, 4); assert.deepEqual(policyPopCmpNorm('x', 'c4119'), []);
});

test('연령 범위: 0~110, 뒤바뀌면 바로잡고, 비었거나 숫자가 아니면 쓰지 않는다', () => {
  assert.deepEqual(policyPopRangeNorm(24, 9), {from: 9, to: 24}); assert.deepEqual(policyPopRangeNorm(-5, 300), {from: 0, to: 110}); assert.deepEqual(policyPopRangeNorm('15', '19'), {from: 15, to: 19});
  assert.equal(policyPopRangeNorm('', 20), null); assert.equal(policyPopRangeNorm('가', 20), null); assert.equal(policyPopRangeNorm(null, null), null);
  assert.deepEqual([[9, 24], [19, 34], [0, 110], [15, 19], [30, 30], [65, 110]].map(([a, b]) => policyPopRangeLabel(a, b)), ['청소년(9~24세)', '청년(19~34세)', '전체', '15~19세', '30세', '65세 이상']);
});

test('나이별 인구: 111칸(110세 이상 포함)으로 풀고, 묶음·합·압축이 서로 맞는다', () => {
  const r = row('4119051000', '부천시', '예시동', '202611', {10: 5});
  const ages = policyPopAges(r);
  assert.equal(ages.length, 111); assert.equal(ages[10], 10); assert.equal(ages[11], 2); assert.equal(ages[110], 1);
  assert.equal(policyPopRangeSum(ages, 0, 110), r.계); assert.equal(policyPopRangeSum(ages, 9, 11), 2 + 10 + 2); assert.equal(policyPopRangeSum(ages, 110, 200), 1);
  assert.deepEqual(policyPopAgesUnpack(policyPopAgesPack(ages)), ages); assert.deepEqual(policyPopAgesUnpack(''), []); assert.deepEqual(policyPopAgesUnpack(undefined), []);
  const b = policyPopBands(ages);
  assert.equal(b.length, 21); assert.deepEqual([b[0].from, b[0].to, b[20].from, b[20].to, b[20].label], [0, 4, 100, 110, '100+']);
  assert.equal(b.reduce((s, x) => s + x.n, 0), r.계); // 묶음을 모두 더하면 전체
  // 옛 달의 열 이름('만10세남자')도 읽는다
  assert.equal(policyPopAges({'만10세남자': 3, '만10세여자': 4})[10], 7);
});

test('시·군 묶기: 시군구명 첫 낱말로 묶고, 구가 있는 시는 동 이름 앞에 구를 붙이며, 시군구명이 없는 옛 달은 코드로 찾는다', () => {
  const rows = [row('4119051000', '부천시', '가동', '202611'), row('4119052000', '부천시', '나동', '202611'), row('4111151000', '수원시 장안구', '파장동', '202611'), row('4111351000', '수원시 권선구', '세류동', '202611')];
  const {ym, cities} = policyPopCities(rows, true);
  assert.equal(ym, '202611'); assert.deepEqual(Object.keys(cities).sort(), ['부천시', '수원시']);
  assert.equal(cities['부천시'].n, 2); assert.equal(cities['부천시'].total, rows[0].계 * 2); assert.deepEqual(cities['부천시'].dl.map(d => d.n), ['가동', '나동']);
  assert.deepEqual(cities['수원시'].dl.map(d => d.n), ['장안구 파장동', '권선구 세류동']); assert.equal(cities['수원시'].code, '4111');
  assert.equal(cities['부천시'].youth, policyPopRangeSum(cities['부천시'].ages, 9, 24));
  const old = policyPopCities([{...row('4119051000', '', '가동', '202511'), 시군구명: undefined}]);
  assert.deepEqual(Object.keys(old.cities), ['부천시']);
  assert.deepEqual(policyPopCities([]).cities, {}); assert.deepEqual(policyPopCities([{계: 5}]).cities, {});
});

// 세 시·군, 세 달(오래된 달 먼저). 부천시는 늘고 수원시는 줄고 시흥시는 그대로.
const build = () => {
  const mk = (ym, f) => policyPopCities([...[0, 1].map(i => row('4119051' + i + '00', '부천시', '부천' + i, ym, {10: f.b})), ...[0, 1].map(i => row('4111151' + i + '00', '수원시 장안구', '수원' + i, ym, {10: f.s})), ...[0, 1].map(i => row('4139051' + i + '00', '시흥시', '시흥' + i, ym, {10: f.h})), ...[0, 1, 2, 3, 4].map(i => row('413' + i + '051000', '가짜' + i + '시', '동', ym))], ym === '202611');
  return policyPopGBuild([mk('202511', {b: 10, s: 20, h: 8}), mk('202609', {b: 12, s: 18, h: 8}), mk('202611', {b: 14, s: 16, h: 8})]);
};

test('경기도 자료 묶기: 시·군별 달별 값과 마지막 달의 행정동만 저장하고, 쓸 만한지 따진다', () => {
  const g = build();
  assert.equal(policyPopGOk(g), true); assert.deepEqual(g.yms, ['202511', '202609', '202611']);
  assert.deepEqual(Object.keys(g.dongs).sort(), Object.keys(g.cities).sort()); // 행정동은 마지막 달만
  assert.equal(g.cities['부천시'].rows.length, 3); assert.equal(typeof g.cities['부천시'].rows[0].a, 'string');
  assert.equal(policyPopGOk(null), false); assert.equal(policyPopGOk({yms: ['202611'], cities: {a: 1}}), false); assert.equal(policyPopGOk({yms: ['1', '2'], cities: {a: {}}}), false);
  const JSONed = JSON.parse(JSON.stringify(g)); assert.equal(policyPopGOk(JSONed), true); // 저장했다가 읽어도 같다
  const m = policyPopGMonths(g, '부천시', {from: 10, to: 10});
  assert.deepEqual(Object.keys(m).sort(), g.yms); assert.deepEqual([m['202511'].rng, m['202609'].rng, m['202611'].rng], [40, 48, 56]); // 10세 2명(동 둘) × 값 × 남녀
  assert.equal(m['202611'].total, g.cities['부천시'].rows[2].total); assert.equal(m['202611'].youth, policyPopRangeSum(m['202611'].ages, 9, 24));
  const gg = policyPopGMonths(g, '경기도', null); assert.equal(gg['202611'].total, Object.values(g.cities).reduce((s, c) => s + c.rows[2].total, 0)); // 경기도는 모든 시·군의 합
  assert.deepEqual(policyPopGMonths(null, '부천시', null), {}); assert.deepEqual(policyPopGMonths(g, '없는시', null), {});
  assert.equal(policyPopGAges(g, '부천시').length, 111); assert.deepEqual(policyPopGAges(null, '부천시'), []);
});

test('행정동 표와 시·군 표: 선택 연령 합·비중·비율, 정렬', () => {
  const g = build();
  const t = policyPopDongTable(g.dongs['부천시'], {from: 10, to: 10});
  assert.equal(t.rows.length, 2); assert.equal(t.sum, 56); assert.equal(Math.round(t.rows.reduce((s, r) => s + r.share, 0)), 100);
  assert.equal(t.rows[0].v + t.rows[1].v, 56); assert.ok(t.rows[0].ratio > 0 && t.rows[0].ratio < 100);
  assert.deepEqual(policyPopDongTable(g.dongs['부천시'], {from: 10, to: 10}, 'name').rows.map(r => r.n), ['부천0', '부천1']);
  assert.equal(policyPopDongTable([], null).rows.length, 0);
  const ct = policyPopCityTable(g, {from: 10, to: 10}, 'pct');
  assert.equal(ct[0].name, '부천시'); assert.equal(Math.round(ct[0].pct), 40); assert.equal(ct.find(r => r.name === '수원시').diff, -16); assert.ok(ct.find(r => r.name === '시흥시').pct === 0);
  assert.equal(policyPopCityTable(g, {from: 10, to: 10}, 'n')[0].v >= policyPopCityTable(g, {from: 10, to: 10}, 'n')[1].v, true);
  assert.deepEqual(policyPopCityTable(null, null), []);
});

test('시·군 비교: 모두에 있는 달만 쓰고 첫 시점을 100으로 맞추며 증감률 큰 순위를 매긴다', () => {
  const g = build(), rg = {from: 10, to: 10};
  const ser = (name, id) => ({id, label: name, pts: policyPopSeries(policyPopGMonths(g, name, rg), 'm', 'rng', 24).map(x => ({ym: x.ym, v: x.v}))});
  const c = policyPopCompare([ser('부천시', 'b'), ser('수원시', 's'), ser('시흥시', 'h')]);
  assert.deepEqual(c.yms, ['202511', '202609', '202611']); assert.deepEqual(c.lines.map(l => l.idx[0]), [100, 100, 100]);
  assert.deepEqual(c.lines[0].idx.map(Math.round), [100, 120, 140]); assert.deepEqual(c.ranked.map(l => l.id), ['b', 'h', 's']); assert.deepEqual(c.ranked.map(l => l.rank), [1, 2, 3]);
  assert.equal(c.lines[1].diff, -16); assert.equal(Math.round(c.lines[1].pct), -20);
  // 달이 서로 안 맞으면 겹치는 달만
  const odd = policyPopCompare([{id: 'a', label: 'A', pts: [{ym: '202501', v: 1}, {ym: '202503', v: 2}, {ym: '202505', v: 3}]}, {id: 'b', label: 'B', pts: [{ym: '202503', v: 4}, {ym: '202505', v: 8}]}]);
  assert.deepEqual(odd.yms, ['202503', '202505']);
  assert.equal(policyPopCompare([]), null); assert.equal(policyPopCompare([{id: 'a', label: 'A', pts: [{ym: '1', v: 1}]}]), null);
  assert.equal(policyPopCompare([{id: 'a', label: 'A', pts: [{ym: '202501', v: 1}, {ym: '202502', v: 2}]}, {id: 'b', label: 'B', pts: [{ym: '202601', v: 1}, {ym: '202602', v: 2}]}]), null); // 겹치는 달이 모자람
});

test('직접 지정 연령도 시계열·표에 쓰인다(rng)', () => {
  const g = build(), m = policyPopGMonths(g, '부천시', {from: 10, to: 10}), pts = policyPopSeries(m, 'm', 'rng', 24);
  assert.deepEqual(pts.map(p => p.v), [40, 48, 56]);
  const tb = policyPopTable(pts, 'm', m, 'rng');
  assert.equal(tb[0].v, 56); assert.equal(tb[0].diff, 8);
});

// ---------- v1.138 대상별 인구 무리 ----------
test('대상별 무리: 모든 주제가 기본 무리를 갖고, 무리는 실제로 있는 것이며 겹침이 없다', () => {
  const ids = [...POLICY_TOPICS, ...POLICY_TOPICS_MORE].map(x => x.id).concat('custom', '없는주제');
  for (const id of ids) {
    const p = policyPopProfile(id);
    assert.ok(p.main && p.main.id, id); assert.ok(p.groups.length >= 3, id); assert.equal(p.groups[0].id, p.main.id); assert.ok(p.groups.some(g => g.id === 'total'), id);
    assert.equal(new Set(p.groups.map(g => g.id)).size, p.groups.length, id); assert.ok(p.why.length > 5, id);
    for (const g of p.groups) { assert.ok(g.ranges.every(([a, b]) => a >= 0 && b <= 110 && a <= b), g.id); assert.ok(['a', 'f', 'm'].includes(g.sex), g.id); assert.ok(g.label, g.id); }
  }
});

test('대상별 무리: 주제마다 다른 기본 무리를 본다(청소년·청년만 달랐던 것을 넓혔다)', () => {
  const main = id => policyPopProfile(id).main;
  assert.equal(main('youth').id, 'youth'); assert.equal(main('young').id, 'young'); assert.equal(main('child').id, 'child'); assert.equal(main('senior').id, 'senior'); assert.equal(main('edu').id, 'school'); assert.equal(main('job').id, 'work'); assert.equal(main('care').id, 'care');
  assert.deepEqual([main('women').sex, main('women').id], ['f', 'women']);
  assert.equal(new Set([...POLICY_TOPICS, ...POLICY_TOPICS_MORE].map(x => policyPopProfile(x.id).main.id)).size >= 9, true); // 기본 무리가 아홉 가지로 다르다(전체 포함)
  // 법·통계 기준 나이
  assert.deepEqual([main('youth').ranges, main('young').ranges, main('child').ranges, main('senior').ranges[0][0], main('job').ranges], [[[9, 24]], [[19, 34]], [[0, 17]], 65, [[15, 64]]]);
  // 이 자료로 알 수 없는 것은 알 수 없다고 적는다(장애·가구·고립·취업·디지털)
  for (const id of ['disab', 'family', 'care', 'job', 'ai', 'housing']) assert.ok(policyPopProfile(id).note.length > 5, id);
  assert.equal(policyPopProfile('youth').note, '');
});

test('무리 인구: 여성은 여성 칸, 남성은 전체 − 여성, 돌봄 대상은 두 구간의 합', () => {
  const r = {행정기관코드: '4119051000', 기준연월: '202611', 시군구명: '부천시', 읍면동명: '가동', 계: 0};
  for (let a = 0; a <= 109; a++) { r[a + '세남자'] = a === 3 ? 4 : 1; r[a + '세여자'] = a === 3 ? 6 : 2; }
  r['110세이상 남자'] = 0; r['110세이상 여자'] = 3;
  const ages = policyPopAges(r), fem = policyPopFem(r);
  assert.equal(fem[3], 6); assert.equal(fem[110], 3); assert.equal(ages[3], 10);
  const sum = g => policyPopGroupSum(ages, fem, POLICY_POP_GROUPS[g]);
  assert.equal(sum('infant'), ages.slice(0, 6).reduce((x, y) => x + y, 0)); assert.equal(sum('senior'), ages.slice(65).reduce((x, y) => x + y, 0));
  assert.equal(sum('care'), sum('infant') + sum('senior')); assert.equal(sum('women'), fem.reduce((x, y) => x + y, 0));
  assert.equal(policyPopGroupSum(ages, fem, {ranges: [[0, 110]], sex: 'm'}), ages.reduce((x, y) => x + y, 0) - fem.reduce((x, y) => x + y, 0));
  assert.equal(sum('wsenior'), fem.slice(65).reduce((x, y) => x + y, 0));
  // 옛 모양({from,to})과 없음(전체)도 받는다
  assert.equal(policyPopGroupSum(ages, fem, {from: 3, to: 3}), 10); assert.equal(policyPopGroupSum(ages, fem, null), ages.reduce((x, y) => x + y, 0));
  const c = policyPopCustomGroup({from: 15, to: 49}, 'f'); assert.deepEqual([c.id, c.label, c.sex], ['rng', '여성 15~49세', 'f']); assert.equal(policyPopCustomGroup({from: 0, to: 110}, 'x').sex, 'a');
  assert.deepEqual([policyPopGroupIsLegacy(POLICY_POP_GROUPS.youth), policyPopGroupIsLegacy(POLICY_POP_GROUPS.women), policyPopGroupIsLegacy(POLICY_POP_GROUPS.senior), policyPopGroupIsLegacy(c)], [true, false, false, false]);
});

test('경기도 자료에서 대상별 무리의 달별 값·동 표·시·군 표가 성별까지 맞는다', () => {
  const mk = (code, sg, dong, ym, male, female) => { const r = {행정기관코드: code, 기준연월: ym, 시도명: '경기도', 시군구명: sg, 읍면동명: dong, 계: 0}; let s = 0; for (let a = 0; a <= 109; a++) { r[a + '세남자'] = male; r[a + '세여자'] = female; s += male + female; } r['110세이상 남자'] = 0; r['110세이상 여자'] = 0; r.계 = s; return r; };
  const month = (ym, bm, bf) => policyPopCities([mk('4119051000', '부천시', '가동', ym, bm, bf), mk('4119052000', '부천시', '나동', ym, bm, bf), ...[0, 1, 2, 3, 4].map(i => mk('413' + i + '051000', '가짜' + i + '시', '동', ym, 1, 1))], ym === '202611');
  const g = policyPopGBuild([month('202511', 2, 3), month('202611', 2, 5)]);
  assert.equal(g.v, 2); assert.equal(policyPopGOk(g), true); assert.equal(policyPopGOk({...g, v: 1}), false); assert.equal(policyPopGOk(JSON.parse(JSON.stringify(g))), true);
  const wom = policyPopGMonths(g, '부천시', POLICY_POP_GROUPS.women), man = policyPopGMonths(g, '부천시', {ranges: [[0, 110]], sex: 'm'});
  assert.deepEqual([wom['202511'].rng, wom['202611'].rng], [3 * 110 * 2, 5 * 110 * 2]); assert.deepEqual([man['202511'].rng, man['202611'].rng], [2 * 110 * 2, 2 * 110 * 2]);
  const td = policyPopDongTable(g.dongs['부천시'], POLICY_POP_GROUPS.women); assert.equal(td.sum, 5 * 110 * 2); assert.ok(td.rows.every(x => Math.abs(x.ratio - 5 / 7 * 100) < 0.5)); // 동 안 여성 비율 5/7
  const ct = policyPopCityTable(g, POLICY_POP_GROUPS.women, 'pct'); assert.equal(ct[0].name, '부천시'); assert.ok(ct[0].pct > 60); assert.ok(Math.abs(ct[0].ratio - 5 / 7 * 100) < 0.5);
  assert.equal(policyPopCityTable(g, POLICY_POP_GROUPS.women, 'r')[0].name, '부천시');
  assert.deepEqual(policyPopGAges(g, '부천시', 'f').slice(0, 2), [10, 10]); assert.deepEqual(policyPopGAges(g, '부천시', 'm').slice(0, 2), [4, 4]);
});

// ---------- v1.140 근거 노트와 보고서 초안 ----------
test('근거 자리: 종류로 자동 분류하고, 메모·자리는 바꿀 수 있으며 모르는 자리는 무시한다', () => {
  assert.deepEqual(POLICY_BASKET_SECTIONS.map(x => x[0]), ['law', 'trend', 'stat', 'field', 'support']);
  assert.deepEqual(['법령', '자치법규', '법률안', '입법예고', '정부 발표', '지원 서비스', '인증프로그램', '청소년수련시설', '모르는'].map(policyBasketSection), ['law', 'law', 'trend', 'trend', 'trend', 'support', 'field', 'field', 'trend']);
  const a = policyBasketAdd([], {t: '예시 인증', s: '성평등가족부', k: '인증프로그램', x: '무료 · 초(15명)'});
  assert.equal(a.added, true); assert.deepEqual([a.list[0].g, a.list[0].m, a.list[0].x], ['field', '', '무료 · 초(15명)']);
  const b = policyBasketSet(a.list, 0, {m: '  현장 사례  로 쓴다 ', g: 'zzz'});
  assert.deepEqual([b[0].m, b[0].g], ['현장 사례 로 쓴다', 'field']); // 모르는 자리는 무시, 메모는 공백 정리
  assert.equal(policyBasketSet(b, 0, {g: 'law'})[0].g, 'law'); assert.equal(policyBasketSet(b, 5, {m: 'x'}).length, 1); assert.equal(policyBasketSet(b, 0, {m: 'a'.repeat(300)})[0].m.length, 140);
  // 옛 저장본(m·g 없음)도 읽는다
  assert.equal(policyBasketClean([{t: '옛 자료', k: '법령'}])[0].g, 'law');
  assert.equal(policyBasketAdd(a.list, {t: '예시 인증'}).added, false); // 제목·날짜가 같으면 중복으로 보고 막는다
});

test('보고서 초안: 자리별 개조식, 근거 번호가 자리 차례로 붙고 참고 자료와 맞으며, 시사점은 사람이 쓴다', () => {
  let bk = [];
  for (const it of [{t: '청소년기본법', s: '법제처', d: '20260101', u: 'https://law.example/a', k: '법령'}, {t: '청소년참여 법안', s: '열린국회정보', d: '20261105', k: '법률안'}, {t: '예시 인증', s: '성평등가족부', k: '인증프로그램', x: '무료'}]) bk = policyBasketAdd(bk, it).list;
  bk = policyBasketSet(bk, 0, {m: '청소년 활동의 법적 근거'});
  const narr = [{g: 'law', text: '법률안이 늘었습니다.'}, {g: 'local', text: '인구가 줄었습니다.'}, {g: 'support', text: '지원 서비스가 3건입니다.'}];
  const d = policyBriefDraft({label: '청소년', at: '12/11 09:00', narr, basket: bk, insight: '  첫째 제안 \n\n둘째 제안'});
  assert.equal(d.n, 3); assert.equal(d.noMemo, 2); assert.equal(d.noInsight, false);
  const L = d.text.split('\n');
  assert.equal(L[0], '[정책 동향 · 청소년] 12/11 09:00 조회 기준');
  const at = s => L.findIndex(x => x === s);
  assert.ok(at('□ 법적 근거·제도') < at('□ 입법·정책 동향') && at('□ 입법·정책 동향') < at('□ 현황·통계') && at('□ 현황·통계') < at('□ 현장·사례') && at('□ 현장·사례') < at('□ 지원·사업 연계') && at('□ 지원·사업 연계') < at('□ 시사점·제안') && at('□ 시사점·제안') < at('참고 자료'));
  assert.equal(L[at('□ 법적 근거·제도') + 1], '  ○ 청소년 활동의 법적 근거 [1]'); // 메모가 문장
  assert.deepEqual(L.slice(at('□ 입법·정책 동향') + 1, at('□ 현황·통계')), ['  ○ 법률안이 늘었습니다.', '  ○ 청소년참여 법안 [2]']); // 메모 없으면 제목, 해석 문장 뒤에 근거
  assert.deepEqual(L.slice(at('□ 시사점·제안') + 1, at('참고 자료')), ['  ○ 첫째 제안', '  ○ 둘째 제안']);
  assert.deepEqual(L.slice(at('참고 자료') + 1), ['[1] 청소년기본법 (법제처, 2026-01-01) https://law.example/a', '[2] 청소년참여 법안 (열린국회정보, 2026-11-05)', '[3] 예시 인증 (성평등가족부) · 무료']);
  // 시사점이 없으면 직접 작성 안내를 남기고, 근거가 없으면 참고 자료 부분이 없다
  const e = policyBriefDraft({label: 'AI·AX', narr: [], basket: [], insight: ''});
  assert.equal(e.noInsight, true); assert.match(e.text, /○ \(직접 작성\)/); assert.doesNotMatch(e.text, /참고 자료/); assert.equal(e.n, 0);
  // 자리를 바꾸면 번호도 그 차례로 다시 매겨진다
  const moved = policyBriefDraft({label: 'x', narr: [], basket: policyBasketSet(bk, 2, {g: 'law'}), insight: 'a'});
  assert.match(moved.text, /□ 법적 근거·제도\n  ○ 청소년 활동의 법적 근거 \[1\]\n  ○ 예시 인증 \[2\]/);
});

test('이름으로 검색 바로가기: 공공데이터에 상세 주소가 없는 자료용(고정 주소·인코딩·위험 글자 제거·빈 값은 빈 주소)', () => {
  assert.equal(policySearchUrl('예시 업사이클링 체험', '예시청소년센터'), 'https://search.naver.com/search.naver?query=' + encodeURIComponent('예시 업사이클링 체험 예시청소년센터'));
  assert.equal(policySearchUrl('a<b>"c', "d'e&f"), 'https://search.naver.com/search.naver?query=' + encodeURIComponent('a b c d e f'));
  assert.equal(policySearchUrl('', null), ''); assert.equal(decodeURIComponent(policySearchUrl('가'.repeat(300)).split('query=')[1]).length, 120);
});
