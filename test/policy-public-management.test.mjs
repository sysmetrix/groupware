import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {policyPmParse, policyPmNum, policyPmFin, policyPmMem, policyPmTrim, policyPmView, policyPmPeer, policyPmKey, policyPmIsSelf, POLICY_PM_SELF} from '../src/live/policy-model.mjs';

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
