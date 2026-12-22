import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import * as model from '../src/live/policy-model.mjs';
import {policyPmParse, policyPmNum, policyPmFin, policyPmMem, policyPmTrim, policyPmView, policyPmPeer, policyPmKey, policyPmIsSelf, policyPmTicks, policyPmStack, policyPmNear, policyPmFirst, policyPmPlot, policyPmFinLine, policyPmNarr, POLICY_PM_SELF} from '../src/live/policy-model.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = f => readFile(path.join(root, f), 'utf8');

// 아래 값은 모두 지어낸 것이다. 응답 모양은 공공데이터포털 Swagger 명세(openXmlIptFincMngGoal / openXmlIptMemberStatus)를 따른다.
const finItem = (name, goal, o = {}) => '<item><No>1</No><ENT_NAME>' + name + '</ENT_NAME><ACCYEAR>2025</ACCYEAR><GOAL_ACCYEAR>' + goal + '</GOAL_ACCYEAR><FINC_ASTS>' + (o.assets ?? '1,000') + '</FINC_ASTS><FINC_LBLT>' + (o.debt ?? '100') + '</FINC_LBLT><FINC_CPTL>900</FINC_CPTL><FINC_LBLT_RT>' + (o.ratio ?? '11.1') + '</FINC_LBLT_RT><MNGM_SLS_AMT>500</MNGM_SLS_AMT><MNGM_SLS_PTLS>-20</MNGM_SLS_PTLS><MNGM_NCMLOS>5</MNGM_NCMLOS></item>';
const memItem = (name, a, b) => '<item><No>1</No><AC_YEAR>2025</AC_YEAR><ENT_NAME>' + name + '</ENT_NAME><IL_PERSON>' + a + '</IL_PERSON><SANG_PERSON>' + b + '</SANG_PERSON></item>';
const wrap = (rootName, items, total = 1, perPage = 1000) => '<?xml version="1.0" encoding="UTF-8"?><' + rootName + '><' + rootName + '-header><resultCode>00</resultCode><resultMsg>NORMAL SERVICE.</resultMsg></' + rootName + '-header><' + rootName + '-body><items>' + items + '</items><numOfRows>' + perPage + '</numOfRows><pageNo>1</pageNo><totalCount>' + total + '</totalCount></' + rootName + '-body></' + rootName + '>';

test('응답 읽기: 명세의 header/body 뿌리와 item 항목을 읽고 쉼표 숫자를 바꾼다', () => {
  const r = policyPmParse(wrap('openXmlIptMemberStatus', memItem('가재단', '30', '5') + memItem('나 &amp; 다재단', '10', '0'), 2));
  assert.deepEqual([r.ok, r.total, r.rows.length, r.perPage], [true, 2, 2, 1000]);
  assert.deepEqual(policyPmMem(r.rows[1]), {name: '나 & 다재단', year: '2025', regular: 10, fixed: 0});
  const f = policyPmFin(policyPmParse(wrap('openXmlIptFincMngGoal', finItem('가재단', '2026', {assets: '1,234,567', ratio: '-'}))).rows[0]);
  assert.deepEqual([f.assets, f.ratio, f.opProfit, f.goalYear], [1234567, null, -20, '2026']);
  assert.equal(policyPmNum(''), null);
});

test('응답 읽기: 자료 없음(03)은 빈 목록, 키 미등록·주소 오류는 이유를 한국어로 알린다', () => {
  const none = policyPmParse('<a><a-header><resultCode>03</resultCode><resultMsg>NODATA</resultMsg></a-header><a-body><totalCount>0</totalCount></a-body></a>');
  assert.deepEqual([none.ok, none.rows.length, none.total], [true, 0, 0]);
  const gate = code => policyPmParse('<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>E</errMsg><returnAuthMsg>msg</returnAuthMsg><returnReasonCode>' + code + '</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>');
  assert.equal(gate('30').ok, false);
  assert.match(gate('30').msg, /활용신청/);
  assert.match(gate('12').msg, /최신 판/);
  assert.match(gate('99').msg, /msg\(99\)/);
  const bad = policyPmParse('<x><resultCode>10</resultCode><resultMsg>INVALID_REQUEST_PARAMETER_ERROR</resultMsg></x>');
  assert.deepEqual([bad.ok, /INVALID_REQUEST_PARAMETER_ERROR\(10\)/.test(bad.msg)], [false, true]);
  assert.equal(policyPmParse('').ok, false);
  assert.equal(policyPmParse('<html>점검 중</html>').ok, false);
});

test('줄이기와 화면 자료: 우리 재단·여성·청소년 기관·정원 상위만 남기고, 비교 기관 중앙값과 견준다', () => {
  const many = Array.from({length: 60}, (_, i) => memItem('시설공단' + i, 1000 + i, 0)).join('');
  const mem = policyPmParse(wrap('openXmlIptMemberStatus', memItem(POLICY_PM_SELF, 20, 4) + memItem('가여성재단', 30, 0) + memItem('나청소년재단', 50, 10) + memItem('다문화재단', 7, 0) + many, 64)).rows;
  const fin = policyPmParse(wrap('openXmlIptFincMngGoal', finItem(POLICY_PM_SELF, '2027', {ratio: '5'}) + finItem(POLICY_PM_SELF, '2025', {ratio: '3'}) + finItem('가여성재단', '2025', {ratio: '10'}) + finItem('나청소년재단', '2026', {ratio: '20'}) + finItem('다문화재단', '2025'), 5)).rows;
  const t = policyPmTrim(fin, mem);
  assert.equal(t.nMem, 64);
  assert.equal(t.mem.length, 53); // 우리 재단 + 여성·청소년 둘 + 정원 상위 50곳
  assert.ok(!t.mem.some(r => r.name === '다문화재단'));
  const v = policyPmView(t.fin, t.mem, 'peer');
  assert.deepEqual(v.memRows.map(r => r.name), [POLICY_PM_SELF, '가여성재단', '나청소년재단']);
  assert.equal(v.selfMem.total, 24);
  assert.equal(v.peerN, 2);
  assert.equal(v.peerHeadMedian, 45);
  assert.deepEqual([v.peerRatioN, v.peerRatioMedian], [2, null]); // 비교 기관 2곳이라 중앙값을 내지 않는다
  const v3 = policyPmView([...t.fin, {name: '다청소년재단', year: '2025', goalYear: '2025', ratio: 30}], t.mem, 'peer');
  assert.deepEqual([v3.peerRatioN, v3.peerRatioMedian], [3, 20]);
  assert.equal(v.selfFin.goalYear, '2025'); // 목표 연도가 회계연도와 같은 줄을 쓴다
  assert.equal(v.finRows[0].name, POLICY_PM_SELF);
  assert.equal(v.finRows.length, 3);
  const top = policyPmView(t.fin, t.mem, 'top');
  assert.equal(top.memRows.length, 50);
  assert.ok(top.memRows[0].total >= top.memRows[49].total);
  assert.ok(policyPmPeer('경기도여성가족재단') && !policyPmPeer('경기도의료원'));
  const empty = policyPmView([], [], 'peer');
  assert.deepEqual([empty.selfMem, empty.peerHeadMedian, empty.memRows.length], [null, null, 0]);
});

test('기관명: 공시상 이름은 부천시여성청소년재단이고, 앞말·띄어쓰기가 달라도 같은 기관으로 본다', () => {
  assert.equal(POLICY_PM_SELF, '부천시여성청소년재단');
  assert.equal(policyPmKey('재단법인 부천시여성청소년재단'), policyPmKey('(재)부천시 여성청소년재단'));
  assert.ok(policyPmIsSelf('재단법인 부천시여성청소년재단'));
  assert.ok(!policyPmIsSelf('부천여성청소년재단')); // 예전에 잘못 쓰던 이름은 우리 재단으로 치지 않는다
  assert.ok(!policyPmIsSelf('경기도여성가족재단') && !policyPmIsSelf('부천문화재단'));
  assert.ok(!policyPmPeer(POLICY_PM_SELF) && policyPmPeer('재단법인 파주시청소년재단')); // 우리 재단은 비교 기관에서 빠진다
  const v = policyPmView([], [{name: '재단법인 부천시여성청소년재단', year: '2025', regular: 40, fixed: 2}, {name: '재단법인 파주시청소년재단', year: '2025', regular: 20, fixed: 0}], 'peer');
  assert.deepEqual([v.selfMem && v.selfMem.total, v.peerN, v.peerHeadMedian], [42, 1, 20]);
});

test('연결: 호출 주소는 명세의 작업 경로까지 붙고, 관점 저장·화면 이동·읽기 전용 호출만 쓴다', async () => {
  const pm = await src('src/live/wc/policy/public-management.js'), policy = await src('src/live/wc/policy/policy.js'), modes = await src('src/live/wc/policy/modes.js'), manifest = await src('src/live/wc/manifest.json');
  assert.match(pm, /openApiIptFincMngGoal\/openXmlIptFincMngGoal/);
  assert.match(pm, /openApiIptMemberStatus\/openXmlIptMemberStatus/);
  assert.match(pm, /serviceKey: key[\s\S]*ac_year/);
  assert.match(pm, /pg\.rows\.length < POL_PM_PER\) break/); // totalCount 는 실제 건수와 어긋나므로 믿지 않는다
  assert.match(pm, /R\.policyPmParse/);
  assert.doesNotMatch(pm, /DOMParser|querySelector\('body'\)/);
  assert.match(pm, /cleaneye\.go\.kr[\s\S]*alio\.go\.kr/);
  assert.match(policy, /role: R\.policyRoleNorm\(last\.role\)/); // 저장된 관점을 읽어 온다
  assert.match(policy, /keys\.dataGo && p\.role === 'public-management'/);
  assert.match(modes, /R\.POLICY_ROLES\.map/); // 관점 버튼은 관점 정의에서 만든다
  assert.doesNotMatch(modes, /public-management'\) p\.mode/); // 관점 버튼은 보기 탭을 바꾸지 않는다
  assert.doesNotMatch(modes, /polModeName|polModeHint/);
  assert.match(await src('src/live/wc/policy/dash.js'), /role === 'public-management'[\s\S]{0,120}polPublicManagementView/);
  assert.match(manifest, /policy\/public-management\.js/);
});

// ---------- 첫 화면(정원 분포·비중·비슷한 기관) ----------
const org = (name, regular, fixed = 0) => ({name, year: '2025', regular, fixed}), me = (regular = 77, fixed = 41) => org(POLICY_PM_SELF, regular, fixed);
const peersOf = (...totals) => totals.map((t, i) => org('예시' + String(i).padStart(2, '0') + '청소년재단', t));

test('첫 문장: 순위가 있을 때, 비교 기관이 없을 때, 우리 재단이 없을 때를 나눠 말한다', () => {
  const o = {memYear: '2025'}, head = mem => policyPmFirst(mem, POLICY_PM_SELF, o).head;
  assert.equal(head([me(), ...peersOf(200, 150, 60, 40)]), '정원 118명, 여성·청소년 기관 5곳 중 3위입니다');
  assert.equal(head([me(), org('예시시 시설공단', 900)]), '정원 118명이며, 자료에 비교할 여성·청소년 기관이 없습니다');
  assert.equal(head(peersOf(200, 60)), '2025년 인원현황에서 우리 재단을 찾지 못했습니다');
  assert.equal(head([]), '2025년 인원현황에 우리 재단과 비교 기관이 모두 없습니다');
  assert.equal(head([me(null, null), ...peersOf(60)]), '2025년 인원현황에 우리 재단의 정원 값이 비어 있습니다'); // 0명이라고 말하지 않는다
});

test('동점: 공동 순위로 말하고, 보고서 문장과 순위·중앙값이 같으며, 같은 정원의 기관은 우리 재단 바로 아래에 온다', () => {
  const mem = [me(), ...peersOf(200, 118, 118, 60)], f = policyPmFirst(mem), v = policyPmView([], mem, 'peer');
  assert.equal(f.head, '정원 118명, 여성·청소년 기관 5곳 중 공동 2위입니다');
  assert.match(policyPmNarr(v)[0].text, /5개 기관\(우리 재단 포함\) 가운데 2위/);
  assert.equal(f.median, v.peerHeadMedian);
  assert.deepEqual(f.near.map(r => [r.total, !!r.me]), [[200, false], [118, true], [118, false], [118, false], [60, false]]);
  const five = policyPmNear([me(), ...peersOf(118, 118, 118, 118, 90)]);
  assert.deepEqual(five.map(r => r.total), [118, 118, 118, 118]);
  assert.equal(five[0].me, true);
});

test('비슷한 기관: 가장 가까운 위 3곳·아래 3곳을 정원 순으로, 모자라면 있는 만큼만, 우리 재단이 없으면 비운다', () => {
  const t = (...xs) => policyPmNear([me(), ...peersOf(...xs), org('예시시 시설공단', 119)]).map(r => r.total);
  assert.deepEqual(t(9, 282, 194, 149, 147, 120, 107, 103, 98, 97), [149, 147, 120, 118, 107, 103, 98]); // 이름이 다른 성격의 기관(119명)은 넣지 않는다
  assert.deepEqual(t(120, 107, 103, 98, 97), [120, 118, 107, 103, 98]);
  assert.deepEqual(t(50, 40), [118, 50, 40]);
  assert.deepEqual(t(300, 200), [300, 200, 118]);
  assert.deepEqual(t(), []);
  assert.deepEqual(policyPmNear(peersOf(10, 20)), []);
});

test('눈금: 0에서 시작해 최대값을 덮는 둥근 값이고 칸은 4개를 넘지 않는다', () => {
  assert.deepEqual(policyPmTicks(282), [0, 100, 200, 300]);
  assert.deepEqual(policyPmTicks(90), [0, 50, 100]);
  assert.deepEqual(policyPmTicks(200), [0, 50, 100, 150, 200]);
  assert.deepEqual(policyPmTicks(3), [0, 1, 2, 3]);
  assert.deepEqual([policyPmTicks(0), policyPmTicks(null)], [[0, 1], [0, 1]]);
  for (let m = 1; m <= 3000; m++) { const k = policyPmTicks(m); assert.ok(k.length <= 5 && k[k.length - 1] >= m && k.every(Number.isInteger), String(m)); }
});

test('점 쌓기: 가까운 값은 위층으로 올라가고, 어느 폭에서도 점끼리 겹치지 않는다', () => {
  assert.deepEqual(policyPmStack([10, 10, 10, 30], 5), [0, 1, 2, 0]);
  assert.deepEqual(policyPmStack([14, 10, 20], 5), [1, 0, 0]); // 넣은 차례가 아니라 값 차례로 쌓고, 결과는 넣은 차례로 돌려준다
  assert.deepEqual(policyPmStack([], 5), []);
  // 5~282명, 비교 기관 43곳(지어낸 값)
  const totals = Array.from({length: 43}, (_, i) => (i < 34 ? 5 + (i * 37) % 95 : 105 + (i - 34) * 22)).map((x, i) => (i === 42 ? 282 : x));
  const f = policyPmFirst([me(), ...peersOf(...totals)]);
  for (const w of [250, 700]) {
    const g = policyPmPlot(f, w), r = d => (d.me ? 7 : 4.5);
    assert.equal(g.dots.length, 44);
    for (const [i, a] of g.dots.entries()) for (const b of g.dots.slice(i + 1)) assert.ok(Math.hypot((a.x - b.x) / 100 * w, a.up - b.up) >= r(a) + r(b) - 0.1, w + ' ' + a.total + ' ' + b.total);
    assert.ok(g.dots.every(d => d.up + r(d) <= g.h && d.up - r(d) >= 0 && d.x >= 3 && d.x <= 97)); // 글자 줄은 h 위에 있으므로 점과 만나지 않는다
    assert.equal(g.dots.filter(d => d.me).length, 1);
    assert.equal(g.self.side, 'start'); // 중앙값 점선의 반대쪽으로 뻗는다
  }
  assert.deepEqual(policyPmPlot(f, 700).ticks.map(t => t.v), [0, 100, 200, 300]);
  assert.match(f.label, /비교 기관 43곳의 정원은 5명에서 282명 사이.*중앙값은 \d+명.*우리 재단은 118명으로 44곳 중 \d+위/);
  const edge = policyPmPlot(policyPmFirst([me(290, 0), ...peersOf(10, 20, 30)]), 250);
  assert.deepEqual([edge.self.side, edge.median.side], ['end', 'start']); // 가장자리에서는 안쪽으로 뻗는다
});

test('빈 값: 정원이 빈 기관은 0명으로 그리지 않고 세어 두며, 우리 재단이 없어도 분포와 중앙값은 낸다', () => {
  const f = policyPmFirst([...peersOf(60, 40, 20), org('빈값시청소년재단', null, null)]);
  assert.deepEqual([f.me, f.peerN, f.blank, f.dots.length, f.share.self, f.near.length], [null, 3, 1, 3, null, 0]);
  assert.match(f.label, /우리 재단은 자료에 없습니다/);
  assert.equal(policyPmPlot(f, 700).self, null);
  assert.equal(policyPmFirst([me(77, null), ...peersOf(10)]).share.self, null); // 무기계약직 칸이 비면 0%라고 하지 않는다
  assert.deepEqual([policyPmFirst([me(), ...peersOf(10, 20)]).share.self, policyPmFirst([me(), ...peersOf(10, 20)]).share.peer], [35, null]);
});

test('빈 값: 순위 분모·중앙값·비중에 들어가지 않고, 첫 문장·그림 설명·보고서 문장의 기관 수가 같다', () => {
  const blanks = [org('빈값가청소년재단', null, null), org('빈값나여성재단', null, null)], mem = [me(80, 0), ...peersOf(120, 70, 50), ...blanks];
  const v = policyPmView([], mem, 'peer'), f = policyPmFirst(mem);
  assert.deepEqual([v.rank, v.rankOf, v.peerN, v.peerHeadMedian, f.median, f.blank], [2, 4, 3, 70, 70, 2]);
  assert.match(f.head, /기관 4곳 중 2위/);
  assert.match(f.label, /비교 기관 3곳의 정원은 50명에서 120명 사이이고 중앙값은 70명입니다\. 우리 재단은 80명으로 4곳 중 2위/);
  assert.match(policyPmNarr(v)[0].text, /4개 기관\(우리 재단 포함\) 가운데 2위이고, 비교 기관 중앙값 70명의 1\.1배/);
  assert.deepEqual(v.memRows.filter(r => r.name.startsWith('빈값')).map(r => r.total), [null, null]); // 표에는 남고 화면은 '–'
  const zero = policyPmView([], [me(80, 0), org('영명청소년재단', 0, 0), ...blanks], 'peer');
  assert.deepEqual([zero.rankOf, zero.peerN, zero.peerHeadMedian], [2, 1, 0]); // 0명은 아는 값이다
  assert.match(policyPmNarr(zero)[0].text, /2개 기관.*1위이고, 비교 기관 중앙값 0명입니다/);
  const s = policyPmView([], [me(), org('가청소년재단', 80, 20), org('나청소년재단', 60, 40), org('다청소년재단', 50, null), org('라청소년재단', 0, 0)], 'peer');
  assert.deepEqual([s.peerN, s.peerShareN, s.peerShareMedian], [4, 2, null]); // 비중은 두 칸이 모두 있고 합계가 있는 곳만
  const no = policyPmView([], [me(null, null), ...peersOf(60)], 'peer');
  assert.deepEqual([no.rank, no.rankOf, no.selfMem.total, no.selfShare], [null, 1, null, null]);
  assert.match(policyPmNarr(no)[0].text, /정원 값이 비어 있습니다/);
  assert.match(policyPmFirst([me(null, null), ...peersOf(60)]).label, /우리 재단은 정원 값이 비어 있습니다/);
});

test('재무 자료가 0줄이면 보고서 문장도 대상이 아니라고 단정하지 않는다', () => {
  const v = policyPmView([], [me(), ...peersOf(60)], 'peer'), fin = o => policyPmNarr(v, o).find(x => x.id === 'pm-fin').text;
  assert.equal(fin({nFin: 0}), policyPmFinLine(v, {nFin: 0}));
  assert.doesNotMatch(fin({nFin: 0}), /대상이 아니/);
  assert.match(fin({nFin: 280}), /전국 280개 기관만 공시해 우리 재단은 대상이 아니므로/);
});

test('재무관리목표 한 줄: 대상이 아닐 때, 값이 있을 때, 받은 자료가 없을 때', () => {
  const fin = (name, ratio) => ({name, year: '2025', goalYear: '2025', ratio}), line = (rows, nFin = 280) => policyPmFinLine(policyPmView(rows, [], 'peer'), {nFin});
  assert.equal(line([fin('가청소년재단', 3)]), '우리 재단은 재무관리목표 공시 대상이 아닙니다.');
  assert.match(line([fin(POLICY_PM_SELF, 11.1), fin('가청소년재단', 3), fin('나청소년재단', 5), fin('다여성재단', 9)]), /부채비율은 11\.1입니다\(목표 연도 2025, 비교 기관 3곳 중앙값 5\)/);
  assert.match(line([fin(POLICY_PM_SELF, null)]), /비어 있습니다/);
  assert.match(line([], 0), /받은 자료가 없어/);
});

test('화면: 큰 문장·점그림·막대가 위에 오고 표와 해석은 접히며, 범위를 바꿔도 접힘이 유지되고 받은 글자는 이스케이프된다', async () => {
  const code = await src('src/live/wc/policy/public-management.js'), esc = s => String(s ?? '').replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
  const p = {cache: {}, err: {}, busy: 0}, acts = {}; let drawn = 0;
  const view = new Function('R', 'esc', 'ic', 'HOME_ACTS', 'policyState', 'polKeys', 'polNum', 'renderMain', 'policyLoad', 'setTimeout', code + '\nreturn polPublicManagementView;')(model, esc, () => '', acts, () => p, () => ({dataGo: 'k'}), x => (Number(x) || 0).toLocaleString('ko-KR'), () => { drawn++; }, () => {}, () => {});
  const c = {p}, set = mem => { p.cache['public-management'] = {ok: true, fin: [], mem, nFin: 280, nMem: 870, finYear: '2025', memYear: '2025'}; };
  assert.match(view(c), /조회하고 있습니다/);
  set([me(), ...peersOf(200, 150, 60, 40), org('<img src=x>청소년재단', 100)]);
  let h = view(c);
  const at = s => { const i = h.indexOf(s); assert.ok(i >= 0, s); return i; };
  const order = ['여성·청소년 기관 6곳 중 3위입니다', '기관별 정원 분포', '무기계약직 비중', '정원이 비슷한 기관', '공시 대상이 아닙니다', '기관 전체 표', '이렇게 읽습니다', '실제 현원과 다를 수 있습니다', '클린아이 지방출자'].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal((h.match(/<svg /g) || []).length, 2); // 넓은 폭용·좁은 폭용
  assert.equal((h.match(/<circle /g) || []).length, 12);
  assert.match(h, /<title>우리 재단 · 부천시여성청소년재단 정원 118명<\/title>/);
  assert.equal((h.match(/<table /g) || []).length, 1); // 재무관리목표는 받은 줄이 없어 안내 문구로 바뀐다
  assert.doesNotMatch(h, /<img|pol-stats|<details[^>]* open|NaN|undefined|Infinity/);
  acts.polPmFold({closest: () => ({open: false})}, 'table');
  acts.polPmScope(null, 'top');
  h = view(c);
  assert.equal(drawn, 1);
  assert.match(h, /<details class="pol-pm-fold" open><summary data-act="polPmFold" data-v="table">/);
  assert.match(h, /<details class="pol-pm-fold"><summary data-act="polPmFold" data-v="read">/);
  assert.match(h, /6곳 중 3위입니다/); // 비교 범위는 표에만 걸리고 첫 문장은 그대로다
  acts.polPmFold({closest: () => ({open: true})}, 'table');
  assert.doesNotMatch(view(c), /<details[^>]* open/);
  set([me(), ...peersOf(60), org('빈값청소년재단', null, null)]);
  assert.match(view(c), /빈값청소년재단<\/th><td>–<\/td><td>–<\/td><td><b>–<\/b><\/td>/);
  set(peersOf(60, 40, 20)); h = view(c);
  assert.match(h, /우리 재단을 찾지 못했습니다[\s\S]*<svg /);
  assert.doesNotMatch(h, /정원이 비슷한 기관|class="me"|NaN|undefined/);
  set([me()]); h = view(c);
  assert.match(h, /비교할 여성·청소년 기관이 없습니다/);
  assert.doesNotMatch(h, /<svg|정원이 비슷한 기관|NaN|undefined|Infinity/);
  p.err['public-management'] = '인원현황: 오류'; assert.match(view(c), /조회하지 못했습니다[\s\S]*인원현황: 오류/);
});
