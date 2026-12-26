// 보고서 초안 '법적 근거·제도' 자동 문장. 날짜·번호와 '예시'가 든 이름은 지어낸 것이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/live/policy-model.mjs';

const T8 = '20261222';
const L = (name, date = '20200101', type = '법률', change = '일부개정') => ({id: name, name, date, change, org: '예시부', type});
const O = (name, date = '20200101', type = '조례', change = '일부개정') => ({id: name, name, date, change, org: '경기도 부천시', type});
const youth = R.policyTopic('youth'), mgmt = R.POLICY_TOPIC_MGMT;
const LAWS = [L('학교 밖 청소년 지원에 관한 법률'), L('아동ㆍ청소년의 성보호에 관한 법률'), L('청소년복지 지원법'), L('청소년활동 진흥법', '20260401'), L('청소년 보호법', '20210101'), L('청소년 기본법'), L('청소년 기본법 시행령', '20261201', '대통령령'), L('청소년 기본법 시행규칙', '20261201', '성평등가족부령')];
const ORDS = [O('부천시 아동ㆍ청소년 정신건강 지원에 관한 조례'), O('부천시 학교 밖 청소년 지원 조례 시행규칙', '20261101', '규칙'), O('부천시 청소년 예시 조례', '20260413', '조례', '제정'), O('부천시 아동ㆍ청소년 부모 채무 대물림 방지 법률지원 조례'), O('부천시여성청소년재단 설립 및 운영 조례')];
const PMLAWS = [L('과학기술분야 정부출연연구기관 등의 설립ㆍ운영 및 육성에 관한 법률'), L('정부출연연구기관 등의 설립ㆍ운영 및 육성에 관한 법률'), L('지방자치단체출연 연구원의 설립 및 운영에 관한 법률'), L('지방자치단체 출자ㆍ출연 기관의 운영에 관한 법률')];
const basis = o => R.policyLegalBasis({topic: youth, t8: T8, laws: LAWS, ordins: ORDS, ...o});
const names = s => [...String(s).matchAll(/「([^」]+)」/g)].map(m => m[1]);
const pin = (t, k = '법령', m = '', g) => ({t, k, m, g, s: '법제처', d: '20200101', u: ''});

test('법률: 기본법 → 주제 낱말로 시작 → 짧은 이름 → 최근 공포 순으로 4개, 시행령·시행규칙은 뺀다', () => {
  const [law] = basis().lines;
  assert.deepEqual(names(law), ['청소년 기본법', '청소년 보호법', '청소년활동 진흥법', '청소년복지 지원법']);
  assert.match(law, /등 이름에 주제 낱말이 든 현행 법률 6개$/);
  assert.match(basis({capped: true}).lines[0], /6개 이상$/, '끝까지 받지 못한 목록은 전체 수로 말하지 않는다');
  // 이름 길이가 같으면 최근 공포가 먼저
  assert.deepEqual(names(basis({laws: [L('청소년가나법', '20200101'), L('청소년다라법', '20220101')]}).lines[0]), ['청소년다라법', '청소년가나법']);
  // 낱말로 시작하지 않아도 기본법은 밀리지 않는다
  const women = R.policyTopic('women');
  assert.equal(names(basis({topic: women, laws: [L('여성농어업인 육성법'), L('여성기업지원에 관한 법률'), L('양성평등기본법')]}).lines[0])[0], '양성평등기본법');
  // 넷 이하면 수를 붙이지 않고, 주제 낱말이 없는 법률과 같은 이름은 한 번 더 세지 않는다
  assert.equal(basis({laws: [L('청소년 기본법'), L('청소년기본법'), L('예시 진흥법')], ordins: []}).lines[0], '이름에 주제 낱말이 든 현행 법률: 「청소년 기본법」');
});

test('조례: 재단 설립·운영 조례가 먼저, 규칙은 빼고 3개까지', () => {
  const ord = basis().lines[1];
  assert.deepEqual(names(ord), ['부천시여성청소년재단 설립 및 운영 조례', '부천시 청소년 예시 조례', '부천시 아동ㆍ청소년 정신건강 지원에 관한 조례']);
  assert.match(ord, /등 주제 낱말로 찾은 부천시 조례 4건$/);
  assert.doesNotMatch(basis().lines.join(), /시행규칙/);
});

test('최근 1년 안에 바뀐 것만 날짜와 제·개정을 붙인다', () => {
  const [law, ord] = basis().lines;
  assert.match(law, /「청소년활동 진흥법」\(2026-04-01 일부개정\)/);
  assert.match(law, /「청소년 기본법」, /);
  assert.match(ord, /「부천시 청소년 예시 조례」\(2026-04-13 제정\)/);
  const at = d => basis({laws: [L('청소년 기본법', d)]}).lines[0].includes('(');
  assert.deepEqual(['20251222', '20251221', '20261222', '20261223', ''].map(at), [true, false, true, false, false]);
});

test('공공·경영: 지방 출자·출연 기관 법이 먼저 오고 정부출연연구기관 법은 빠진다', () => {
  const r = basis({topic: mgmt, laws: PMLAWS, ordins: []});
  assert.deepEqual(names(r.lines[0]), ['지방자치단체 출자ㆍ출연 기관의 운영에 관한 법률', '지방자치단체출연 연구원의 설립 및 운영에 관한 법률']);
  assert.match(r.note, /정부출연연구기관 법은 뺐습니다/);
  assert.doesNotMatch(basis().note, /정부출연/);
});

test('가운뎃점과 띄어쓰기가 달라도 같은 이름으로 본다', () => {
  for (const dot of ['ㆍ', '·', '・', '‧']) {
    const n = `지방자치단체 출자${dot}출연 기관의 운영에 관한 법률`;
    assert.equal(names(basis({topic: mgmt, laws: [PMLAWS[2], L(n)], ordins: []}).lines[0])[0], n);
    assert.deepEqual(basis({topic: mgmt, laws: [L(n)], ordins: [], basket: [pin('지방자치단체 출자·출연 기관의 운영에 관한 법률')]}).lines, []);
  }
});

test('담은 근거는 자동 문장에서 빠지고 번호가 붙은 줄이 먼저 온다', () => {
  const d = R.policyBriefDraft({label: '청소년', role: 'plan', narr: [], basket: [pin('청소년 기본법', '법령', '사업의 근거'), pin('부천시 청소년 예시 조례', '자치법규', '', 'stat')], legal: {topic: youth, t8: T8, laws: LAWS, ordins: ORDS}});
  const law = d.secs.find(s => s.id === 'law');
  assert.deepEqual(law.lines.map(l => l.n), [1, 0, 0]);
  assert.equal(law.lines[0].text, '사업의 근거');
  assert.deepEqual(names(law.lines[1].text), ['청소년 보호법', '청소년활동 진흥법', '청소년복지 지원법', '학교 밖 청소년 지원에 관한 법률']);
  assert.ok(!names(law.lines[2].text).includes('부천시 청소년 예시 조례'), '다른 절에 담았어도 되풀이하지 않는다');
  assert.deepEqual([d.n, d.noMemo], [2, 1], '자동 문장은 근거 수에 넣지 않는다');
});

test('받지 못한 자료: 절을 만들지 않고 까닭을 안내한다', () => {
  const none = {topic: youth, t8: T8, laws: null, ordins: undefined}, draft = (legal, basket = []) => R.policyBriefDraft({label: '청소년', role: 'plan', narr: [], basket, legal});
  const d = draft(none);
  assert.ok(!d.secs.length && !d.text.includes('법적 근거'));
  assert.equal(d.legalNote, '법령·부천시 조례 자료를 받지 못해 법적 근거는 비어 있습니다.');
  assert.match(draft({...none, busy: true}).legalNote, /받는 중이라/);
  assert.match(draft({...none, noKey: true}).legalNote, /^공공데이터가 연결되지 않아/);
  assert.match(draft(none, [pin('청소년 기본법')]).legalNote, /그 부분은 빠져 있습니다/);
  // 한쪽만 받았으면 받은 것만 쓰고 빠진 쪽을 말한다
  const half = draft({...none, laws: LAWS});
  assert.equal(half.secs[0].lines.length, 1);
  assert.match(half.legalNote, /직접 확인해 주세요\. 부천시 조례 자료를 받지 못해 그 부분은/);
  // 받았는데 맞는 것이 없으면 못 받았다고 하지 않는다
  assert.match(draft({...none, laws: [], ordins: []}).legalNote, /^이름에 주제 낱말이 든 법률·조례가 없어/);
  assert.equal(R.policyBriefDraft({label: 'x', narr: [], basket: []}).legalNote, '');
});

test('절 차례는 관점의 order 를 그대로 따르고 안내는 초안 본문에 넣지 않는다', () => {
  const narr = [{g: 'law', text: '동향'}, {g: 'support', text: '지원'}, {g: 'local', text: '현황'}];
  const ids = (role, mg) => R.policyBriefDraft({label: 'x', role, narr, mgmt: mg, basket: [], legal: {topic: youth, t8: T8, laws: LAWS, ordins: ORDS}}).secs.map(s => s.id);
  assert.deepEqual(ids('field'), ['support', 'stat', 'trend', 'law']);
  assert.deepEqual(ids('plan'), ['law', 'trend', 'stat', 'support']);
  assert.deepEqual(ids('public-management', ['정원 비교']).slice(0, 2), ['mgmt', 'law']);
  assert.doesNotMatch(R.policyBriefDraft({label: 'x', role: 'plan', narr, basket: [], legal: {topic: youth, t8: T8, laws: LAWS, ordins: ORDS}}).text, /직접 확인/);
});

test('화면: 부천시 자치법규 캐시로 채우고, 안내는 초안에 있는 절만 말한다', async () => {
  const s = await readFile(new URL('../src/live/wc/policy/modes.js', import.meta.url), 'utf8');
  const a = s.indexOf('const polInsightAll'), b = s.indexOf('// ---- 화면 합치기', a);
  assert.ok(a > 0 && b > a);
  const esc = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const view = new Function('R', 'store', 'polCk', 'polAt', 'esc', 'ic', `${s.slice(a, b)}\nreturn polReportMode;`)(R, {get: (k, d) => d}, t => t.label, () => '12/22 09:00', esc, () => '');
  const ctx = (role, law, ord, narr = []) => ({topic: youth, t8: T8, narr, law: law && {rows: law}, p: {role, basket: [], cache: {'ordin:gyeonggi:청소년': {rows: [O('경기도 예시 조례')]}, ...(ord ? {'ordin:bucheon:청소년': {rows: ord}} : {})}}});
  const intro = h => h.match(/<p class="muted pol-note pol-rolehint">([\s\S]*?)<\/p>/)[1].replace(/<[^>]+>/g, '');
  const full = view(ctx('plan', LAWS, ORDS, [{g: 'law', id: 'bill', tone: '', text: '동향 문장'}]));
  assert.match(intro(full), /법적 근거·제도 → 입법·정책 동향 순으로 앞세웁니다\. .*조문은 직접 확인해 주세요/);
  assert.match(full, /<pre id="polDraft"[^>]*>[^<]*□ 법적 근거·제도\n {2}○ 「청소년 기본법」/);
  assert.doesNotMatch(full.match(/<ul class="pol-narr">[\s\S]*?<\/ul>/)[0], /청소년 기본법/, '해석 문장 목록에는 넣지 않는다');
  assert.doesNotMatch(full, /경기도 예시 조례/);
  assert.match(intro(view(ctx('plan', LAWS, ORDS))), /초안에는 법적 근거·제도 절만 있습니다/);
  const none = intro(view(ctx('plan')));
  assert.match(none, /^아직 초안에 넣을 자료가 없습니다\. 법령·부천시 조례 자료를 받지 못해/);
  assert.doesNotMatch(none, /앞세웁니다/);
  assert.match(view(ctx('plan', [L('청소년 <b>예시</b>법')], [])), /청소년 &lt;b&gt;예시&lt;\/b&gt;법/);
});
