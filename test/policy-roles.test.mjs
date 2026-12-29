import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {POLICY_ROLES, POLICY_MODES, POLICY_TOPIC_MGMT, policyRole, policyRoleOk, policyRoleNorm, policyModeFit, policyModeLabel, policyModeHint, policyLibCats, policyRoleTab, policyTabsFor, policyTabOk, policyTabTopic, policyCustomTopic, policyUses, policyFieldFor, policyTopic, policyTopicAll, POLICY_TOPIC_GROUPS, policyBriefDraft, policyPmView, policyPmNarr, POLICY_PM_SELF} from '../src/live/policy-model.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = f => readFile(path.join(root, f), 'utf8');

test('관점마다 보기 탭의 이름·구성이 다르고, 공공·경영에는 지역·시설 보기가 없다', () => {
  assert.deepEqual(POLICY_ROLES.map(r => r.id), ['field', 'plan', 'public-management']);
  const names = r => policyRole(r).modes.map(m => m[1]).join(',');
  assert.equal(names('field'), '금일 확인,시설·지원,지원·자료,분석 모음,현장 보고');
  assert.equal(names('plan'), '정책 흐름,지역·인구,법령·자료,분석 모음,기획 보고');
  assert.equal(names('public-management'), '경영 비교,규정·근거,분석 모음,경영 보고');
  // 보기 id 는 저장값과 같은 다섯 가지 안에서만 쓴다(옛 저장값이 그대로 읽힌다)
  const base = new Set(POLICY_MODES.map(m => m[0]));
  for (const r of POLICY_ROLES) for (const [id, label, hint] of r.modes) { assert.ok(base.has(id)); assert.ok(label.length <= 7, label + ' 탭 이름은 짧게'); assert.ok(hint.length > 10); }
  assert.equal(new Set(POLICY_ROLES.flatMap(r => r.modes.map(m => m[2]))).size, 14, '설명이 관점·보기마다 모두 다르다');
  assert.deepEqual(['brief', 'local', 'library', 'report'].map(m => policyModeFit('public-management', m)), ['brief', 'brief', 'library', 'report']);
  assert.deepEqual(['brief', 'local', 'library', 'report', 'x'].map(m => policyModeFit('plan', m)), ['brief', 'local', 'library', 'report', 'brief']);
  assert.equal(policyModeLabel('field', 'library'), '지원·자료');
  assert.match(policyModeHint('plan', 'library'), /입법예고/);
  assert.equal(policyModeLabel('public-management', 'local'), '');
  assert.deepEqual([policyRoleOk('plan'), policyRoleOk('x'), policyRoleNorm('x'), policyRoleNorm('plan')], [true, false, 'field', 'plan']);
});

test('해석 문장: 공공·경영은 입법·정부 발표 문장만 남기고 다른 관점은 모두 쓴다', async () => {
  assert.deepEqual(policyRole('public-management').narr, ['bill', 'status', 'notice', 'petition', 'gov']);
  assert.equal(policyRole('field').narr, undefined);
  assert.equal(policyRole('plan').narr, undefined);
  const modes = await src('src/live/wc/policy/modes.js');
  assert.match(modes, /keepNarr = R\.policyRole\(p\.role\)\.narr;\n\s*if \(keepNarr\) c\.narr = c\.narr\.filter/);
});

test('자료 찾기: 묶음 차례와 처음 열리는 종류가 관점마다 다르다', () => {
  const tabs = policyTabsFor('youth'), order = r => policyLibCats(r, tabs).map(c => c[0]).join('>');
  assert.equal(order('field'), 'all>support>law>gov>stat');
  assert.equal(order('plan'), 'all>law>gov>stat>support');
  assert.equal(policyLibCats('field', tabs)[1][2].join(','), 'benefit,grant,city,ythp,facility,cert'); // 그 주제에 없는 종류는 뺀다(현장은 청소년 주제에 시설·인증이 따로 있다)
  assert.deepEqual(['field', 'plan', 'public-management'].map(r => policyRoleTab(r, 'youth')), ['benefit', 'notice', 'law']);
  assert.equal(policyRoleTab('public-management', 'mgmt'), 'law');
  assert.equal(policyRoleTab('field', 'mgmt'), 'all', '그 주제에 없는 종류는 전체 최신으로');
});

test('주제 × 관점: 묶음 이름·종류·설명이 그 주제에 맞고, 청년·청소년 시설 말은 그 주제에서만 나온다', () => {
  const customs = ['청년 주거', '노인 돌봄', '청소년 상담'].map(policyCustomTopic), hasYouth = t => ['young', 'youth'].includes(t.id) || t === customs[0];
  for (const t of [...policyTopicAll(), POLICY_TOPIC_MGMT, ...customs]) for (const {id: role} of POLICY_ROLES) {
    const at = t.label + ' × ' + role, tabs = policyTabsFor(t), cats = policyLibCats(role, tabs), sup = cats.find(c => c[0] === 'support');
    assert.deepEqual(cats.flatMap(c => c[2]).sort(), tabs.slice().sort(), at + ': 묶음의 종류(건수 합계)는 보이는 탭과 꼭 같다');
    assert.ok(policyTabOk(t, policyRoleTab(role, t)), at + ': 처음 여는 종류는 있는 탭');
    assert.deepEqual(policyUses(t).flatMap(u => u.tabs).sort(), tabs.filter(x => x !== 'all').sort(), at + ': 쓰임별 찾기');
    assert.equal(tabs.includes('ythp'), hasYouth(t), at + ': 온통청년');
    assert.equal(sup && sup[1], t.id === 'mgmt' ? undefined : t.id === 'youth' ? '지원·시설·인증' : hasYouth(t) ? '지원·청년·현장' : '지원·현장', at);
    const words = [...cats.map(c => c[1]), ...policyRole(role).modes.map(m => policyModeHint(role, m[0], t))].join(' ');
    assert.ok(!/undefined|null/.test(words), at);
    if (!hasYouth(t)) assert.doesNotMatch(words, /청년/, at);
    if (t.id !== 'youth') assert.doesNotMatch(words, /인증|청소년/, at);
  }
  const hint = t => policyModeHint('field', 'library', t);
  assert.equal(hint(policyTopic('child')), '지원 서비스, 공모사업, 부천시 공고, ' + policyFieldFor('child', []).label + ' 순으로 먼저 보여 줍니다');
  assert.equal(hint(policyTopic('youth')), '지원 서비스, 공모사업, 부천시 공고, 온통청년, 청소년 시설, 인증 프로그램 순으로 먼저 보여 줍니다');
  assert.match(hint(policyTopic('young')), /온통청년/);
  assert.equal(policyModeHint('plan', 'library', policyTopic('child')), policyModeHint('plan', 'library'));
});

test('숨은 탭으로 가지 않는다: 홈 카드·바로가기·뒤로 가기가 모두 같은 판정을 쓰고, 밖에서 열면 그 탭이 있는 주제로 맞춘다', async () => {
  assert.deepEqual(['ythp', 'facility', 'cert', 'stat', 'field', 'benefit', '없는탭'].map(policyTabTopic), ['young', 'youth', 'youth', 'youth', 'young', 'youth', '']);
  const files = ['actions', 'modes', 'dash', 'insight', 'policy-home', 'policy'], all = (await Promise.all(files.map(f => src(`src/live/wc/policy/${f}.js`)))).join('\n');
  assert.doesNotMatch(all, /policy(?:TabsFor|TabOk|TabFit|Uses)\((?:[\w.]+\.id|p\.topic)\b/, '직접 입력 주제의 낱말을 보도록 id 가 아니라 주제를 넘긴다');
  const home = await src('src/live/wc/policy/policy-home.js');
  assert.match(home, /\['ythp', '온통청년'\]\]\.filter\(\(\[id\]\) => R\.policyTabOk\(topic, id\)\)/);
});

test('경영 주제: 규정·근거 탭만 있고, 주제 고르기·비교 목록에는 나오지 않는다', () => {
  assert.equal(policyTopic('mgmt'), POLICY_TOPIC_MGMT);
  assert.deepEqual(policyTabsFor('mgmt'), ['all', 'bill', 'law', 'ordin', 'rule', 'expc', 'notice', 'mnotice', 'council', 'gov']);
  assert.ok(!policyTopicAll().some(t => t.id === 'mgmt'));
  assert.ok(!POLICY_TOPIC_GROUPS.some(([, ids]) => ids.includes('mgmt')));
  assert.deepEqual(POLICY_TOPIC_MGMT.words, ['출자·출연', '출연']); // 2026-12-18 실제 검색으로 확인한 낱말
  const cats = policyLibCats('public-management', policyTabsFor('mgmt'));
  assert.deepEqual(cats.map(c => c[0]), ['all', 'law', 'gov']);
  assert.deepEqual(cats[1][2], ['notice', 'mnotice', 'ordin', 'council', 'bill', 'law', 'rule', 'expc']);
});

const narr = [{g: 'law', text: '법안 문장.'}, {g: 'local', text: '인구 문장.'}, {g: 'support', text: '지원 문장.'}];
const basket = [{t: '법령 A', k: '법령', d: '20261201'}, {t: '시설 B', k: '청소년수련시설', d: '20261202'}, {t: '지원 C', k: '지원 서비스', d: '20261203'}];
const titles = d => d.secs.map(s => s.title);

test('보고서 초안: 관점을 주면 제목에 관점이 적히고 앞세우는 절이 바뀐다(주지 않으면 예전 그대로)', () => {
  const none = policyBriefDraft({label: '청소년', narr, basket});
  assert.match(none.text, /^\[정책 동향 · 청소년\]/);
  const f = policyBriefDraft({label: '청소년', role: 'field', narr, basket}), p = policyBriefDraft({label: '청소년', role: 'plan', narr, basket});
  assert.match(f.text, /^\[정책 동향 · 청소년 · 시설·현장 관점\]/);
  assert.match(p.text, /^\[정책 동향 · 청소년 · 정책·기획 관점\]/);
  assert.deepEqual(titles(f).slice(0, 2), ['현장·사례', '지원·사업 연계']);
  assert.deepEqual(titles(p).slice(0, 2), ['법적 근거·제도', '입법·정책 동향']);
  assert.notEqual(f.text, p.text);
  assert.deepEqual([f.n, p.n, none.n], [3, 3, 3]); // 근거 번호 수는 같다(순서만 바뀐다)
});

test('보고서 초안: 공공·경영은 경영 비교(공시) 절이 맨 앞에 온다', () => {
  const d = policyBriefDraft({label: '출자·출연 기관 운영', role: 'public-management', narr: [], basket: [], mgmt: ['정원은 118명입니다.', ' '], insight: ''});
  assert.equal(d.secs[0].title, '경영 비교(공시)');
  assert.match(d.text, /□ 경영 비교\(공시\)\n {2}○ 정원은 118명입니다\./);
  assert.equal(d.secs[0].lines.length, 1, '빈 문장은 넣지 않는다');
  const none = policyBriefDraft({label: 'x', role: 'plan', narr: [], basket: [], mgmt: ['본문'], insight: ''});
  assert.equal(none.secs[0].title, '경영 비교(공시)'); // 문장을 주면 어느 관점이든 들어간다(맨 앞은 그 관점의 차례를 따른다)
  assert.equal(policyBriefDraft({label: 'x', role: 'plan', narr: [], basket: [], insight: ''}).secs.some(s => s.id === 'mgmt'), false);
});

// 아래 값은 모두 지어낸 것이다.
const mem = [['부천시여성청소년재단', 77, 41], ['가여성재단', 60, 10], ['나청소년재단', 80, 20], ['다여성재단', 26, 3], ['라청소년재단', 10, 0], ['대형시설공단', 900, 100]].map(([name, regular, fixed]) => ({name, year: '2025', regular, fixed}));

test('경영 비교 해석: 순위·중앙값 배수·무기계약직 비중·재무 공시 대상 여부를 기준과 함께 말한다', () => {
  const v = policyPmView([], mem, 'peer');
  assert.deepEqual([v.rank, v.rankOf, v.peerHeadMedian, v.peerShareN], [1, 5, 49.5, 4]);
  const n = policyPmNarr(v, {memYear: '2025', nFin: 66}), by = Object.fromEntries(n.map(x => [x.id, x.text]));
  assert.match(by['pm-head'], /정원은 118명으로 이름에 여성·청소년이 든 5개 기관\(우리 재단 포함\) 가운데 1위이고, 비교 기관 중앙값 50명의 2\.4배입니다\(2025년 인원현황 기준\)/);
  assert.match(by['pm-fixed'], /무기계약직 비중은 35%로 비교 기관 중앙값 12%보다 높습니다\(정원 기준, 비교 기관 4곳\)/);
  assert.match(by['pm-fin'], /전국 66개 기관만 공시해 우리 재단은 대상이 아니므로/);
  // 비교 기관이 3곳 미만이면 비중을 말하지 않는다
  const few = policyPmNarr(policyPmView([], mem.slice(0, 3), 'peer'), {memYear: '2025', nFin: 66});
  assert.ok(!few.some(x => x.id === 'pm-fixed'));
  // 순위: 정원이 더 큰 비교 기관이 있으면 밀린다
  assert.equal(policyPmView([], [...mem, {name: '큰여성재단', year: '2025', regular: 200, fixed: 0}], 'peer').rank, 2);
  // 우리 재단이 인원현황에 없으면 있지도 않은 숫자를 말하지 않고 알린다
  const miss = policyPmNarr(policyPmView([], mem.slice(1), 'peer'), {memYear: '2025'});
  assert.deepEqual([miss.length, miss[0].tone], [1, 'warn']);
  assert.match(miss[0].text, new RegExp(POLICY_PM_SELF));
  // 재무관리목표에 우리 재단이 있으면 부채비율을 말한다
  const withFin = policyPmNarr(policyPmView([{name: POLICY_PM_SELF, year: '2025', goalYear: '2026', ratio: 12.5}], mem, 'peer'), {memYear: '2025', nFin: 66});
  assert.match(withFin.find(x => x.id === 'pm-fin').text, /부채비율은 12\.5입니다\(목표 연도 2026\)/);
});

test('연결: 관점 버튼은 보기를 강제로 옮기지 않고, 머리줄과 화면은 관점 정의를 따른다', async () => {
  const modes = await src('src/live/wc/policy/modes.js'), policy = await src('src/live/wc/policy/policy.js'), dash = await src('src/live/wc/policy/dash.js'), home = await src('src/live/wc/policy/policy-home.js');
  const roleAct = modes.slice(modes.indexOf('HOME_ACTS.polRole ='), modes.indexOf('\n', modes.indexOf('HOME_ACTS.polRole =')));
  assert.match(roleAct, /p\.mode = R\.policyModeFit\(v, p\.mode\)/); // 그 관점에 있는 보기는 그대로 둔다
  assert.doesNotMatch(roleAct, /p\.mode = '(local|brief|library|report)'/);
  assert.doesNotMatch(modes, /POL_MODE_HINT|자료 보기·활용|관점 선택/);
  assert.match(modes, /<span class="muted">관점<\/span>/);
  assert.match(modes, /<span class="muted">보기<\/span>/);
  assert.match(modes, /R\.policyLibCats\(p\.role, \[\.\.\.tabIds\]\)/);
  assert.match(modes, /role: c\.p\.role/);
  assert.match(policy, /polTopicNow = \(\) => \(policyState\(\)\.role === 'public-management' \? R\.POLICY_TOPIC_MGMT : polTopicBase\(\)\)/);
  assert.match(policy, /\[\.\.\.polLoadTopics\(topic\)\]/); // 공용 기본 목록을 바꾸지 않는다
  assert.equal((home.match(/polTopicBase\(\)/g) || []).length, 3); // 홈 카드는 사람이 고른 주제를 쓴다
  assert.doesNotMatch(home, /polTopicNow\(\)/);
  assert.match(dash, /role === 'public-management'[\s\S]{0,120}polPublicManagementView/);
});
