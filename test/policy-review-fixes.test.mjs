// 독립 검토 지적의 회귀 시험: 입법예고 건수 통일, 법적 근거의 엉뚱한 법률, 재단 관련 판정, 직접 입력 낱말의 기호, 공모의 '주제' 표시. '예시'가 든 이름과 날짜는 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

const T = '20261222';
const src = f => readFile(new URL('../src/live/wc/policy/' + f, import.meta.url), 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[m]);
const nt = (id, due) => ({id, name: '국회 예고 ' + id, date: due, due, sub: '예시위원회', url: ''}), mn = (id, due) => ({id, name: '부처 예고 ' + id, date: due, due, sub: '예시부', url: ''});
const A = [nt('a', '20261230'), nt('b', '20270110'), nt('old', '20261201')], B = [mn('1', '20261224'), mn('2', '20261226'), mn('3', '20270120')];

test('해석 문장·한 줄 결론·지표 카드·첫 화면이 입법예고를 같은 건수로 말한다', () => {
  const o = {label: '청소년', t8: T, notices: A, mnotices: B}, n = R.policyNarrative(o).find(x => x.id === 'notice'), k = R.policyKpis(o).find(x => x.id === 'notice'), head = R.policyHeadParts('청소년', [n])[0], f = R.policyFieldFeed(o);
  assert.equal(n.text, '의견을 받고 있는 입법예고가 5건(국회 2 · 부처 3)입니다. 7일 안에 마감되는 것이 2건이고 가장 빠른 것은 D-2입니다.');
  assert.deepEqual([k.label, k.value, k.sub, k.go.tab], ['입법예고', '5', '국회 2 · 부처 3 · 7일 안 마감 2건', 'mnotice']);
  assert.match(head.text, /^7일 안에 마감되는 입법예고가 2건입니다\(가장 빠른 것 D-2\)/);
  assert.deepEqual([n.v.soon, f.due], [2, 2]);
  assert.deepEqual(n.goes, [{mode: 'library', tab: 'notice', label: '국회'}, {mode: 'library', tab: 'mnotice', label: '부처'}]); assert.deepEqual(head.goes, n.goes);
  assert.match(R.policyBriefDraft({label: '청소년', role: 'plan', narr: [n], basket: []}).text, /입법예고가 5건\(국회 2 · 부처 3\)/, '보고서 초안도 같다');
});

test('한쪽만 받았으면 받은 쪽 이름으로 말하고, 못 받은 쪽을 0으로 적지 않는다', () => {
  for (const [o, name, tab, n] of [[{notices: A}, '국회 입법예고', 'notice', 2], [{mnotices: B, notices: null}, '부처 입법예고', 'mnotice', 3]]) {
    const x = R.policyNarrative({label: 'x', t8: T, ...o}).find(y => y.id === 'notice'), k = R.policyKpis({t8: T, ...o})[0];
    assert.match(x.text, new RegExp(`^의견을 받고 있는 ${name}가 ${n}건입니다`)); assert.deepEqual([k.label, k.value, k.go.tab], [name, String(n), tab]);
    assert.deepEqual(x.goes, [{mode: 'library', tab}]); assert.doesNotMatch(x.text + k.sub, /국회 0|부처 0/);
  }
  assert.equal(R.policyNotices(null, undefined, T), null); assert.deepEqual(R.policyKpis({t8: T}), []);
  assert.equal(R.policyNarrative({label: 'x', t8: T, notices: [], mnotices: []}).length, 0);
  assert.match(R.policyHeadParts('x', [{id: 'bill', v: {level: 'flat', total: 3}}, {id: 'notice', v: {n: 2, soon: 0, name: '국회 입법예고'}}]).map(y => y.text).join(), /법률안/);
});

test('마감 띠 카드: 합쳐 그리고, 종류마다 건수가 맞는 목록을 연다', async () => {
  const code = await src('dash.js'), env = {HOME_ACTS: {}, R, esc, polNum: n => String(n), ic: () => ''};
  const {polDueCard, polSee} = new Function('env', `with (env) { ${code}\nreturn {polDueCard, polSee}; }`)(env), card = feeds => polDueCard({t8: T, rows: k => feeds[k] || null});
  const both = card({notice: A, mnotice: B});
  assert.match(both, /<span>입법예고 마감 띠<\/span>/); assert.match(both, /data-v="library\|notice\|">국회 2건<\/button><button[^>]*data-v="library\|mnotice\|">부처 3건</);
  assert.match(both, /aria-label="입법예고 마감: D-2, D-4, D-8, D-19, D-29"/); assert.match(both, /D-2<\/span><span class="muted">부처<\/span>부처 예고 1/);
  const one = card({notice: A}); assert.match(one, /<span>국회 입법예고 마감 띠<\/span>[\s\S]*data-v="library\|notice\|">전체 2건</); assert.doesNotMatch(one, /mnotice/);
  assert.equal(card({}), ''); assert.match(card({mnotice: []}), /부처 입법예고가 없습니다/);
  assert.equal((polSee({goes: [{mode: 'library', tab: 'notice', label: '국회'}, {mode: 'library', tab: 'mnotice', label: '부처'}]}).match(/>(국회|부처) 보기</g) || []).length, 2);
  assert.match(polSee({go: {mode: 'library', tab: 'bill', st: '계류 중'}}), /^<button[^>]*data-v="library\|bill\|\|계류 중">보기<\/button>$/); assert.equal(polSee({}), '');
});

test('홈 카드의 입법예고도 국회·부처를 합쳐 세고, 열린국회 키가 없어도 부처 것은 보인다', async () => {
  const cache = {}, env = {HOME_ACTS: {}, R, S: {}, esc, polNum: n => String(n), polAt: x => 'at' + x, polFeedCache: k => cache[k] || null, polFeedErr: () => '', polFeedLi: r => `<li>${esc(r.name)}|${esc(r.sub)}</li>`};
  const feed = new Function('env', `with (env) { ${await src('policy-home.js')}\nreturn homeFeedHtml; }`)(env), draw = (keys = {assembly: 'x'}) => feed('notice', {}, {}, keys, T, false);
  cache.notice = {at: 5, rows: A}; cache.mnotice = {at: 3, rows: B};
  assert.match(draw(), /의견 받는 입법예고 5건 \(국회 2 · 부처 3\) · 7일 안 마감 2건/); assert.match(draw(), /부처 예고 1\|부처 · 예시부/); assert.match(draw(), /at3 기준 · 열린국회정보·국민참여입법센터/);
  delete cache.mnotice; assert.match(draw(), /의견 받는 국회 입법예고 2건</);
  delete cache.notice; assert.match(draw({}), /열린국회 키를 연결하면/); assert.doesNotMatch(draw({}), /0건/);
  cache.mnotice = {at: 3, rows: B}; assert.match(draw({}), /의견 받는 부처 입법예고 3건[\s\S]*열린국회 키를 연결하면/);
});

test('법적 근거: 다른 말에 우연히 걸린 법률은 빼고, 붙여 쓴 맞는 이름은 남긴다', () => {
  const kept = (id, names, custom) => { const topic = R.policyTopic(id, custom); return names.filter(name => R.policyLegalBasis({topic, t8: T, laws: [{id: name, name, date: '20200101', type: '법률'}], ordins: []}).lines.length); };
  assert.deepEqual(kept('rights', ['부동산 실권리자명의 등기에 관한 법률', '국가인권위원회법', '북한인권법', '장애인차별금지 및 권리구제 등에 관한 법률']), ['국가인권위원회법', '북한인권법', '장애인차별금지 및 권리구제 등에 관한 법률']);
  assert.deepEqual(kept('youth', ['학교 밖 청소년 지원에 관한 법률', '아동ㆍ청소년의 성보호에 관한 법률', '한국과학우주청소년단 육성에 관한 법률']).length, 3);
  const eco = R.policyTopicAll().find(t => t.words.includes('환경')).id, bad = ['통상환경변화 대응 및 지원 등에 관한 법률', '전공의의 수련환경 개선 및 지위 향상을 위한 법률', '교육환경 보호에 관한 법률'], good = ['물환경보전법', '대기환경보전법', '친환경농어업 육성 및 유기식품 등의 관리ㆍ지원에 관한 법률', '환경교육의 활성화 및 지원에 관한 법률', '순환경제사회 전환 촉진법'];
  assert.deepEqual(kept(eco, [...bad, ...good]), good);
  assert.equal(R.policyLegalBasis({topic: R.POLICY_TOPIC_MGMT, t8: T, laws: [{id: 'x', name: '지방자치단체출연 연구원의 설립 및 운영에 관한 법률', date: '20200101', type: '법률'}], ordins: []}).lines.length, 1);
});

test('재단 관련 의안: 받아 둔 운영 시설 이름도 견주되, 동네 이름이나 여성청소년만 같은 것은 재단 것이라고 하지 않는다', () => {
  const names = ['예시내 청소년수련관 위탁 동의안', '예시내 도로 정비 건의안', '여성청소년 생리용품 지원 조례안', '예시시 여성청소년재단 출연안', '별빛문화의집 민간위탁 동의안', '예시내 지역 청소년 통행금지구역 조례안', '예시내동 청소년문화의집 재위탁 동의안'], rows = names.map((name, i) => ({th: '10', no: String(i), name, date: '20261201'}));
  const us = ours => R.policyCouncilScope(rows, ['없는말'], ours).map(r => names.indexOf(r.name)).sort();
  assert.deepEqual(us(), [3]);
  assert.deepEqual(us(['예시내청소년센터', '부천여성청소년센터', '부천시별빛문화의집']), [0, 3, 4, 6]);
  const gist = council => R.policyBoard({t8: T, council, miss: {}}).flatMap(g => g.rows).find(r => r.id === 'council').gist;
  assert.equal(gist([{name: '예시 조례안', date: '20261201', tag: '', sub: ''}]), '주제 관련 1건'); assert.doesNotMatch(gist([]), /재단/);
});

test('직접 입력: 기호를 빼고 묻고, 두 글자가 안 되면 묻지 않으며, 기호가 달라도 같은 낱말로 찾는다', () => {
  const ask = t => R.policyAskPlain(R.policyCustomTopic(t));
  assert.deepEqual(ask('코로나-19, (청소년)'), ['코로나', '청소년']); assert.deepEqual(ask('A+, 청년!'), ['청년']); assert.deepEqual(ask('++--'), []); assert.deepEqual(R.policyAskPlain(R.POLICY_TOPIC_MGMT), ['출자·출연', '출연']);
  for (const w of ask('코로나-19, (청소년), [디지털] 성범죄')) assert.match(w, /^[가-힣A-Za-z0-9· ]{2,20}$/);
  const need = R.policyNeed(R.policyCustomTopic('코로나-19'));
  assert.deepEqual(['코로나19 지원법', '코로나바이러스감염증-19 예시', '코로나-19 예시'].map(n => R.policyHit(n, need)), [true, false, true]);
  assert.equal(R.policyHit('개인·권리 예시', ['인권']), false, '가운뎃점은 두 낱말을 나눈다');
});

test("공모의 '주제' 표시는 공모 이름에 낱말이 든 것만", () => {
  const g = (id, name, org) => ({id, name, org, from: '20261201', due: '20270101', time: '', date: '20261201', url: ''});
  assert.deepEqual(R.policyGrantScope([g('1', '예시 사업 공모', '한국청소년예시원'), g('2', '청소년 예시 공모', '예시부')], ['청소년'], T).map(r => [r.id, r.tag]), [['2', '주제'], ['1', '']]);
});

test('제목이 같아도 의안번호가 다르면 다른 의안이다', () => {
  const row = no => ({th: '10', no, kind: '기타', name: '의견 청취안', date: '2026-08-20'});
  const got = R.policyCouncilParse({ok: true, total: 2, rows: [row('13'), row('61')]});
  assert.deepEqual(R.policyMerge([got.rows]).map(r => r.id).sort(), ['10-13', '10-61']);
});

test('1년 동안 법률안이 없으면 0건이 나왔다고 하지 않는다', () => {
  const say = trend => R.policyNarrative({label: '가나', topic: {label: '가나', words: ['가나']}, t8: '20261222', trend: {full: true, total: 0, ...trend}}).find(x => x.id === 'bill').text;
  assert.equal(say({level: 'flat', recent3: 0, avgRecent: 0, avgBase: 0}), '‘가나’ 법률안은 지난달까지 1년 동안 나오지 않았습니다.');
  assert.match(say({level: 'up', recent3: 6, avgRecent: 2, avgBase: 0}), /앞선 9개월에는 없다가 최근 3개월에 6건/);
});
