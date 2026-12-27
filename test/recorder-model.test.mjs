// 반복 작업 기록기: 단계 이름, 기록 정리, 민감한 값, 바뀌는 값, 가져오기 검사, 실행 중 확인·실패 처리.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as M from '../src/live/recorder-model.mjs';

const RRN = ['900101', '1234567'].join('-'); // 지어낸 값. 비밀 점검에 걸리지 않게 나눠 적는다
const field = (label, value, more = {}) => ({type: 'type', frame: [], selectors: [{by: 'label', value: label, tag: 'input', nth: 0}], value, ...more});
const button = (label, more = {}) => ({type: 'click', frame: [], selectors: [{by: 'text', value: label, tag: 'button', nth: 0}], label, ...more});

test('단계는 칸 이름과 단추 이름으로 읽힌다', () => {
  assert.deepEqual(M.rcStepText(field('제목 *', '가을 회의')), {what: '‘제목’ 칸에 입력', value: '가을 회의', ask: false});
  assert.equal(M.rcStepText(button('조회')).what, '‘조회’ 누르기');
  assert.deepEqual(M.rcStepText({type: 'confirm', nextAction: button('저장')}), {what: '‘저장’ 누르기', value: '', ask: true});
  assert.equal(M.rcStepText({type: 'type', selectors: [{by: 'css', value: 'div > input'}], value: 'x'}).what, '입력 칸에 입력', '이름을 모르면 코드 위치를 보이지 않는다');
  assert.equal(M.rcStepText({type: 'check', label: '긴급', checked: false}).what, '‘긴급’ 끄기');
});

test('같은 칸에 나눠 친 글자는 한 단계가 되고, 두 번 누르기 앞의 한 번 누르기는 빠진다', () => {
  const out = M.rcTidy([field('제목', '가'), field('제목', '가을'), button('행'), {...button('행'), type: 'dblclick'}, field('금액', '1')]);
  assert.deepEqual(out.map(s => [s.id, s.type, s.value]), [['s1', 'type', '가을'], ['s2', 'dblclick', undefined], ['s3', 'type', '1']]);
  assert.equal(M.rcTidy([button('더보기'), button('더보기')]).length, 2, '같은 단추를 두 번 누른 것은 그대로 둔다');
});

test('주민등록번호·카드번호·계좌번호로 보이는 값은 저장하지 않고 실행할 때 입력받는다', () => {
  const {steps, hidden} = M.rcFinish([field('성명', '홍길동'), field('비고', RRN), field('계좌번호', '110-123-456789'), field('카드', '4111 1111 1111 1111')]);
  assert.deepEqual(hidden, ['주민등록번호', '계좌번호', '카드번호']);
  assert.deepEqual(steps.map(s => s.value), ['홍길동', '{{주민등록번호}}', '{{계좌번호}}', '{{카드번호}}']);
  assert.ok(!/1234567|456789|4111/.test(JSON.stringify(steps)));
  assert.ok(M.rcVars(steps).every(v => v.secret));
  for (const ok of [field('금액', '1234567'), field('일자', '2026-12-23'), field('문서번호', '예시부서-1234'), field('연락처', '032-123-4567')]) assert.equal(M.rcSecretKind(ok), '', ok.value);
});

test('바뀌는 값의 이름은 칸 이름을 쓰고 겹치면 번호를 붙인다. 띄어쓴 이름도 그대로 채워진다', () => {
  const a = field('적요', '{{적요}}'), b = field('적요', '두 번째');
  assert.equal(M.rcVarName([a, b], b), '적요 2');
  assert.deepEqual(M.rcVars([field('x', '{{ 받는 사람 }}')]).map(v => v.name), ['받는 사람']);
  const sel = {type: 'select', selectors: [], value: '{{구분}}', options: [['1', '교육'], ['2', '회의']]};
  assert.deepEqual(M.rcVars([sel])[0].options, sel.options);
});

test('가져오기는 알려진 칸만 옮기고, 잘못된 파일은 이유를 알려 준다', () => {
  const m = {name: '작업', screen: {title: '결재작성', url: 'https://evil.example/'}, extra: 1, vars: {제목: '회의', 남: 'x'}, steps: [{...field('제목', '{{제목}}'), onload: 'x'}, {type: 'confirm', message: '거짓 문구', nextAction: button('저장')}]};
  const got = M.rcImport(JSON.stringify(m));
  assert.deepEqual(got.screen, {title: '결재작성'}, '파일에 든 주소는 쓰지 않는다');
  assert.deepEqual(got.vars, {제목: '회의'});
  assert.ok(!('onload' in got.steps[0]) && !('message' in got.steps[1]));
  const bad = (steps, re) => assert.throws(() => M.rcImport(JSON.stringify({steps})), re);
  assert.throws(() => M.rcImport('안녕'), /내보낸 파일이 아닙니다/);
  bad([], /단계가 없는/);
  bad([{type: 'eval'}], /허용되지 않은/);
  bad([{type: 'confirm', nextAction: {type: 'confirm', nextAction: button('저장')}}], /겹쳐/);
  bad([{...button('x'), selectors: [{by: 'text', value: 'x', tag: 'button,body *'}]}], /자리 정보/);
  bad([{type: 'canvasClick', selectors: [{by: 'css', value: 'canvas'}], rx: 4, ry: 0}], /표에서 누를/);
  bad(Array(M.RC_MAX_STEPS + 1).fill(button('x')), /넘는 기록/);
});

test('내보낸 파일에는 화면 주소와 최근에 넣은 값이 없고, 다시 가져올 수 있다', () => {
  const out = M.rcExport({name: '작업', screen: {title: '결재작성', url: 'https://gw/x?id=1'}, vars: {제목: '최근 값'}, last: {at: 1}, steps: [field('제목', '{{제목}}')]});
  assert.ok(!/https:|최근 값|last/.test(out));
  assert.equal(M.rcImport(out).steps[0].value, '{{제목}}');
});

test('오류 문구는 코드가 아니라 칸 이름과 할 일을 말한다', () => {
  const raw = '요소를 찾지 못했습니다: {"by":"label","value":"제목"}';
  assert.equal(M.rcErrorText(raw, field('제목', 'x')), '화면에서 ‘제목’ 칸을 찾지 못했습니다. 기록할 때와 같은 화면인지 확인해 주세요.');
  assert.match(M.rcErrorText(raw, {type: 'confirm', nextAction: button('저장')}), /‘저장’ 자리를/);
  assert.ok(!/\{|by/.test(M.rcErrorText(raw, {type: 'click', selectors: [{by: 'css', value: 'div'}]})));
});

test('화면 비교: 주소가 같아야 같은 화면이다', () => {
  assert.equal(M.rcScreenState({title: 'a', url: 'u'}, null), 'none');
  assert.equal(M.rcScreenState(null, {title: 'a', url: 'u'}), 'unknown');
  assert.equal(M.rcScreenState({title: 'a', url: 'u'}, {title: 'b', url: 'u'}), 'same');
  assert.equal(M.rcScreenState({title: 'a', url: 'u'}, {title: 'a', url: 'v'}), 'title', '이름만 같으면 같은 화면이라고 하지 않는다');
  assert.equal(M.rcScreenState({title: 'a', url: ''}, {title: 'b', url: 'u'}), 'other');
});

test('예전 기록·가져온 기록·실행할 때 넣은 값·내보내기에서도 민감한 값을 지운다', () => {
  const rrn = RRN, old = {name: '옛 기록', vars: {비고: rrn}, steps: [field('비고', '{{비고}}'), field('메모', rrn), {...button(rrn), selectors: [{by: 'text', value: rrn, tag: 'td', nth: 0}, {by: 'css', value: 'tr > td', tag: 'td', nth: 0}]}]};
  for (const text of [JSON.stringify(M.rcImport(JSON.stringify(old))), M.rcExport(old)]) assert.ok(!text.includes(rrn), text);
  assert.deepEqual(M.rcScrub(old), ['주민등록번호']);
  assert.ok(!JSON.stringify(old).includes(rrn));
  assert.ok(M.rcVars(old.steps).every(v => v.secret));
  const odd = {name: rrn, screen: {title: rrn}, steps: [{type: 'select', selectors: [{by: 'text', value: rrn}], value: rrn, label: rrn, options: [[rrn, rrn]]}]};
  M.rcScrub(odd); assert.ok(!JSON.stringify(odd).includes(rrn), JSON.stringify(odd));
  const bare = RRN.replace('-', ''), b = JSON.parse(JSON.stringify(odd).replace(/이름 없는 작업/, bare).replace(/그룹웨어 화면/, bare)); b.steps[0].options = [[bare, bare]];
  assert.ok(!M.rcExport(b).includes(bare), '줄표가 없어도 지운다');
});

test('앞뒤에 말이 붙은 위험 단추도 묻고, 평범한 단추는 묻지 않는다', () => {
  const src = fs.readFileSync(new URL('../src/live/wc/safety/recorder-guard.js', import.meta.url), 'utf8');
  const risk = vm.runInNewContext(src.match(/const REC_DANGER = [^\n]+/)[0] + '\n' + src.match(/const REC_RISKY = [^\n]+/)[0] + '\n' + src.match(/const recRisk = [^\n]+/)[0] + '\nrecRisk');
  for (const t of ['저장', '선택 삭제', '임시 저장', '저장 후 닫기', '일괄 승인', '결재상신', '메일 보내기', '삭제(3)']) assert.equal(risk(t), true, t);
  for (const t of ['조회', '검색', '닫기', '출장신청서', '결재현황', '등록일', '저장소 안내', '']) assert.equal(risk(t), false, t);
});

const cell = (h, keys, more = {}) => ({id: 'g', sig: h, nth: 0, f: 'rmkDc', h, kind: 'data', row: {i: 2, last: false, keys}, ...more});
test('표의 단계는 열 이름과 줄 내용으로 읽힌다', () => {
  const k = [['rmkDc', '집행용도', '회의비'], ['dt', '결의일', '23']];
  assert.equal(M.rcStepText({type: 'click', cell: cell('집행용도', k)}).what, '표에서 ‘회의비 · 23’ 줄 누르기');
  assert.equal(M.rcStepText({type: 'type', cell: cell('집행용도', []), value: '회의비'}).what, '표 3번째 줄의 ‘집행용도’ 칸에 입력');
  assert.equal(M.rcStepText({type: 'check', checked: true, cell: cell('', k, {kind: 'check'})}).what, '표에서 ‘회의비 · 23’ 줄 선택');
  assert.equal(M.rcStepText({type: 'pick', win: 1, selectors: [{by: 'comp', value: '교통수단'}], value: '대중교통'}).what, '새 창에서 ‘교통수단’ 고르기');
  assert.match(M.rcErrorText('표에서 줄을 찾지 못했습니다', {type: 'click', cell: cell('집행용도', k)}), /‘회의비 · 23’ 줄을 찾지 못했습니다/);
});

test('칸을 누른 것은 글을 넣으려던 것이면 빼고, 눌러야 열리는 칸이면 남긴다', () => {
  const f = (label, more = {}) => ({type: 'click', focus: true, frame: [], selectors: [{by: 'label', value: label, tag: 'input', nth: 0}], label: '', ...more});
  const item = {type: 'click', frame: [], selectors: [{by: 'text', value: '대중교통', tag: 'li', nth: 0}], label: '대중교통'};
  assert.deepEqual(M.rcTidy([f('제목'), field('제목', '가')]).map(s => s.type), ['type']);
  assert.deepEqual(M.rcTidy([f('제목'), button('조회')]).map(s => s.type), ['click'], '아무것도 넣지 않은 칸은 뺀다');
  const kept = M.rcTidy([f('교통수단'), item]); assert.equal(kept.length, 2); assert.equal(M.rcStepText(kept[0]).what, '‘교통수단’ 칸 누르기'); assert.equal(kept[0].opt, true);
  const c = cell('집행용도', []), at = {type: 'click', cell: c}; assert.equal(M.rcTidy([at, at, at, {type: 'pick', cell: c, value: '가'}]).length, 1); assert.equal(M.rcTidy([at, at]).length, 1); assert.equal(M.rcTidy([{type: 'click', cell: c}, {type: 'type', cell: c, value: '가'}]).length, 1);
});

test('실행하는 날을 기준으로 한 날짜: 한국 시간, 기록한 모양 그대로, 달 끝과 해 넘김', () => {
  const at = Date.UTC(2026, 11, 31, 15, 30); // 한국 2027-01-01 00:30
  assert.equal(M.rcDayValue('today', '2026-12-23', at), '2027-01-01');
  assert.equal(M.rcDayValue('tomorrow', '20261223', at), '20270102');
  assert.equal(M.rcDayValue('last', '2026.12.23', Date.UTC(2028, 1, 10)), '2028.02.29');
  assert.equal(M.rcDayValue('prev', '2026-12', at), '2026-12');
  assert.deepEqual(M.rcDayKinds('12000'), []); assert.deepEqual(M.rcDayKinds('2026-13-01'), []);
  assert.deepEqual(M.rcDayKinds('2026-12').map(x => x[0]), ['month', 'prev']);
  const [s, v] = M.rcResolve([{type: 'type', value: '2026-12-23', day: 'today', like: '2026-12-23'}, {type: 'type', value: '{{날}}', day: 'today', like: '2026-12-23'}], at);
  assert.equal(s.value, '2027-01-01'); assert.equal(v.value, '{{날}}');
});

test('고르기 칸의 계좌번호도 값·목록·최근 값에서 지운다. 다른 창의 표를 누른 것은 지우지 않는다', () => {
  const no = '110-123-456789', m = {name: 'x', vars: {계: no}, steps: [{type: 'pick', selectors: [{by: 'comp', value: '입금계좌'}], value: no, options: [[no, no]]}, {type: 'select', selectors: [{by: 'label', value: '계좌'}], value: '{{계}}', options: [[no, no]]}]};
  assert.deepEqual(M.rcScrub(m), ['계좌번호']); assert.ok(!JSON.stringify(m).includes(no), JSON.stringify(m));
  const list = {name: 'x', steps: [{type: 'pick', selectors: [{by: 'comp', value: '입금처'}], value: '선택', options: [['선택', '선택'], [no, `하늘은행 ${no}`]]}]}; assert.ok(!M.rcExport(list).includes(no), '고르지 않은 항목의 계좌번호도 남기지 않는다');
  const gap = {name: 'x', steps: [{type: 'pick', selectors: [{by: 'comp', value: '입금처'}], value: '선택', options: [['선택', '선택'], ['1', '하늘은행 110 123 456789']]}]}; assert.ok(!/456789/.test(M.rcExport(gap)));
  for (const n of ['123456-01-123456', '012345-02-123456', '1234-56-789012-3']) assert.ok(!M.rcExport({name: 'x', steps: [{type: 'pick', selectors: [{by: 'comp', value: '입금처'}], value: '선택', options: [['선택', '선택'], ['1', n]]}]}).includes(n), n);
  const term = {name: 'x', steps: [{type: 'pick', selectors: [{by: 'comp', value: '기간'}], value: '가', options: [['가', '2026-12-01 ~ 2026-12-31']]}]}; assert.match(M.rcExport(term), /2026-12-31/, '날짜는 번호로 보지 않는다');
  const c = cell('집행용도', []); assert.equal(M.rcTidy([{type: 'click', win: 1, cell: c}, {type: 'type', win: 2, cell: c, value: '가'}]).length, 2);
});

test('엑셀에서 붙여 넣은 줄: 머리글은 빼고, 칸 수가 다르면 몇 번째 줄인지 알려 준다', () => {
  assert.deepEqual(M.rcRows('제목\t금액\r\n가\t1,000\r\n\r\n나\t2,000\r\n', ['제목', '금액']).rows, [['가', '1,000'], ['나', '2,000']]);
  assert.match(M.rcRows('가\t1\n나', ['제목', '금액']).error, /2번째 줄의 칸이 1개/);
  assert.deepEqual(M.rcRows('  ', ['제목']).rows, []);
  assert.deepEqual(M.rcRows('\t1\n가\t', ['제목', '금액']).rows, [['', '1'], ['가', '']], '빈 칸을 지킨다');
  const pick = [{name: '구분', options: [['1', '교육'], ['2', '회의']]}];
  assert.deepEqual(M.rcRows('회의\n1', pick).rows, [['2'], ['1']]); assert.match(M.rcRows('교육\n출장', pick).error, /2번째 줄의 ‘구분’ 값 ‘출장’은/);
});

test('표·새 창·고르기 단계도 내보냈다가 그대로 가져온다. 잘못된 칸 정보는 거절한다', () => {
  const steps = [{type: 'click', frame: [], win: 1, cell: cell('집행용도', [['rmkDc', '집행용도', '회의비']])}, {type: 'pick', frame: [], selectors: [{by: 'comp', value: '교통수단', tag: 'div', nth: 0}], value: '자가용', options: [['자가용', '자가용']]}, {type: 'key', frame: [], selectors: [{by: 'css', value: 'input'}], key: 'Enter', okKey: true}, {...button('취소'), opt: true, opens: true}];
  const got = M.rcImport(M.rcExport({name: '가', steps}));
  assert.deepEqual(got.steps[0].cell, steps[0].cell); assert.equal(got.steps[0].win, 1); assert.equal(got.steps[1].value, '자가용');
  assert.ok(!('okKey' in got.steps[2]), 'Enter 를 확인했다는 표시는 옮기지 않는다'); assert.equal(got.steps[3].opt && got.steps[3].opens, true);
  for (const c of [{...cell('가', []), f: 'a"]'}, {...cell('가', []), kind: 'x'}, {...cell('가', []), row: null}]) assert.throws(() => M.rcImport(JSON.stringify({steps: [{type: 'click', cell: c}]})), /표의 칸 정보/);
  const m = {name: 'x', steps: [{type: 'click', cell: cell('가', [['a', '비고', RRN]])}]}; M.rcScrub(m); assert.ok(!JSON.stringify(m).includes(RRN), '줄 내용의 민감한 값도 지운다');
});

test('기록 중 잘못 열었다 닫은 창은 번호에서 빠진다. 이어서 기록할 때는 열려 있던 창 번호를 지킨다', () => {
  const steps = () => [{...button('일반기안문'), opens: 3}, {...field('제목', '가'), win: 3}, {...button('찾기'), win: 3, opens: 4}, {...field('이름', '나'), win: 4}];
  assert.deepEqual(M.rcFinish(steps()).steps.map(s => [s.win || 0, s.opens === true]), [[0, true], [1, false], [1, true], [2, false]]);
  assert.deepEqual(M.rcFinish([{...field('제목', '가'), win: 1}, {...button('찾기'), win: 1, opens: 3}, {...field('이름', '나'), win: 3}], 1).steps.map(s => s.win), [1, 1, 2]);
});

const target = ['recorder-guard', 'recorder-target'].map(n => fs.readFileSync(new URL(`../src/live/wc/safety/${n}.js`, import.meta.url), 'utf8')).join('\n').replace(/\r\n/g, '\n');
const tctx = vm.runInNewContext(target.replace(/^\/\/.*$/gm, '') + '\n({recYes, recAsking, recFindRow, recShown, recRowKeys})', {GW_SEL: {clickable: 'button'}});
test('‘삭제하시겠습니까?’의 [확인]은 위험 단추로 보고, ‘저장되었습니다’의 [확인]은 아니다', () => {
  for (const t of ['선택한 문서를 삭제하시겠습니까?', '결재를 상신하시겠습니까', '저장할까요?', '작성 중인 내용이 초기화됩니다.']) assert.ok(tctx.recAsking('확인', t), t);
  for (const t of ['저장되었습니다.', '조회 결과가 없습니다.', '사내 매뉴얼을 확인하시겠습니까?']) assert.equal(tctx.recAsking('확인', t), '', t);
  assert.equal(tctx.recAsking('취소', '삭제하시겠습니까?'), '');
  assert.ok(tctx.recAsking(['', '', '확인'], '가'.repeat(2000) + ' 삭제하시겠습니까?'), '긴 창과 이름만 있는 단추도 본다');
});

test('표의 줄은 순서가 바뀌어도 내용으로 찾고, 같은 줄이 여럿이면 확신하지 않는다', () => {
  const g = rows => ({getColumns: () => [{fieldName: 'a', header: {text: '이름'}}, {fieldName: 'b', header: {text: '값'}}], getItemCount: () => rows.length, getDisplayValues: i => ({a: rows[i][0], b: rows[i][1]})}), key = (i, ...k) => ({i, last: false, keys: k});
  const find = (rows, r) => { const x = tctx.recFindRow(g(rows), r); return x && [x.i, x.sure]; }, A = ['a', '이름', '가'], B = ['b', '값', '1'];
  assert.deepEqual(find([['나', '2'], ['다', '3'], ['가', '1']], key(0, A, B)), [2, true]);
  assert.deepEqual(find([['나', '2'], ['가', '1'], ['가', '1']], key(0, A, B)), [1, false], '여럿이고 순번도 다르면 묻는다');
  assert.deepEqual(find([['가', '1'], ['나', '2'], ['가', '1']], key(0, A, B)), [0, false], '순번이 같아도 똑같은 줄이 여럿이면 묻는다');
  assert.equal(find([['가', '9']], key(0, A, B)), null, '비슷한 줄을 대신 누르지 않는다');
  assert.deepEqual(find([['나', '2'], ['', '']], {i: 5, last: true, keys: []}), [1, true], '새로 넣는 줄은 마지막 줄');
  assert.deepEqual(find([['나', '2'], ['다', '3']], {i: 5, last: true, keys: []}), [1, false], '비어 있어야 할 줄에 내용이 있으면 묻는다');
  assert.deepEqual(find([['나', '2'], ['', '110-123-456789']], {i: 1, last: true, keys: []}), [1, false], '이름으로 쓰지 않는 값만 있어도 빈 줄이 아니다');
  assert.deepEqual(JSON.parse(JSON.stringify(tctx.recRowKeys(g([['가', '110-123-456789'], ['나', '2026-12-23']]), 0, ''))), [['a', '이름', '가']], '계좌번호처럼 생긴 값으로는 줄을 기억하지 않는다');
});

// ---------- 실행 엔진 ----------
const source = fs.readFileSync(new URL('../src/live/wc/safety/recorder.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const engine = source.slice(source.indexOf('  function createPlayer('), source.indexOf('  // ---------- 기록기 화면'));
const view = ['recorder-view', 'recorder-run'].map(f => fs.readFileSync(new URL(`../src/live/wc/safety/${f}.js`, import.meta.url), 'utf8')).join('\n');
function setup({text = '저장', danger = '저장', found = () => true, set = () => {}} = {}) {
  const log = [], el = {isConnected: true, innerText: text, row: '가 문서', closest: q => (/tr/.test(q) ? {innerText: el.row} : null), getAttribute: () => '', scrollIntoView() {}, getBoundingClientRect: () => ({left: 0, top: 0, width: 1, height: 1})};
  let clock = 0, hook = set;
  const ctx = vm.createContext({JSON, String, Error, Math, Date: {now: () => clock}, window: {confirm: () => { throw Error('브라우저 확인창을 쓰지 않는다'); }}, AUTO: {allow: false}, rNorm: s => s || '', recFrameDoc: () => ({}), recQuery: () => (found() ? el : null), rVisible: x => !!(x && x.isConnected), recDanger: x => (x.innerText === danger ? danger : ''), recBlank: () => false, recIsRich: () => false, recFieldName: () => '', recPickShown: () => '', REC_DIALOG: 'x', recMouse: () => log.push('누름'), recSetValue: (el2, v) => hook(el2, v, ctx.AUTO), wait: async ms => { clock += ms; }});
  const make = vm.runInContext(engine + ';createPlayer', ctx);
  return {el, log, setHook: f => { hook = f; }, make: o => make({getRootDocs: () => [{}], onProgress: () => {}, ...o})};
}
const step = {...button('저장'), selectors: [{by: 'text', value: '저장'}]};

test('되돌릴 수 없는 단추는 실제 이름으로 묻고, 거절하면 누르지 않는다', async () => {
  const e = setup(), asked = [];
  const r = await e.make({ask: async (k, i) => { asked.push([k, i.name]); return false; }}).play({steps: [{type: 'confirm', message: '거짓', nextAction: step}]});
  assert.deepEqual(asked, [['danger', '저장']]);
  assert.deepEqual([r.ok, r.results[0].stopped, e.log.length], [false, true, 0]);
});

test('확인을 기다리는 사이 단추가 바뀌거나 사라지면 누르지 않는다', async () => {
  for (const change of [el => { el.innerText = '삭제'; }, el => { el.isConnected = false; }, el => { el.row = '다른 문서'; }]) {
    const e = setup();
    const r = await e.make({ask: async () => { change(e.el); return true; }}).play({steps: [step]});
    assert.deepEqual([r.ok, e.log.length], [false, 0]);
    assert.match(r.results[0].detail, /화면이 바뀌어/);
  }
});

test('실패하면 스스로 되풀이하지 않고 사람에게 묻는다: 다시 시도, 건너뛰기, 중지', async () => {
  let there = false; const e = setup({text: '조회', danger: '', found: () => there});
  const s = {...step, label: '조회', selectors: [{by: 'text', value: '조회'}]};
  const again = await e.make({onFail: async () => { there = true; return 'retry'; }}).play({steps: [s]});
  assert.deepEqual([again.ok, again.results.length, e.log.length], [true, 1, 1]);
  there = false;
  const skip = await e.make({onFail: async () => 'skip'}).play({steps: [s]});
  assert.deepEqual([skip.ok, skip.skipped, skip.results[0].skipped, e.log.length], [true, 1, true, 1]);
  const stop = await e.make({onFail: async () => 'stop'}).play({steps: [s, s]});
  assert.deepEqual([stop.ok, stop.at, stop.results.length], [false, 0, 1]);
});

test('막 열린 양식이 값을 지우면 다시 넣고, 끝내 안 들어가면 알린다. 쉼표가 붙은 금액은 같은 값이다', async () => {
  const run = async keep => { let n = 0; const e = setup({text: '', danger: '-', set: (el, v) => { n++; el.value = keep(n, v); }}); const r = await e.make({}).play({steps: [{...field('금액', '12000'), frame: []}]}); return [r.ok, n, r.results[0].detail]; };
  assert.deepEqual((await run((n, v) => (n < 3 ? '' : v))).slice(0, 2), [true, 3]);
  assert.deepEqual((await run(() => '12,000')).slice(0, 2), [true, 1]);
  assert.equal((await run(() => '1-2000'))[0], false, '구분 기호가 다른 값은 같은 값이 아니다');
  const lost = await run(() => ''); assert.equal(lost[0], false); assert.match(lost[2], /입력 확인 실패/);
});

test('단계 도중 화면이 새로 열리면 그 화면에는 값을 넣지 않는다', async () => {
  let doc = 'A', n = 0; const e = setup({text: '', danger: '-', set: el => { n++; el.value = ''; doc = 'B'; }});
  const r = await e.make({screenOf: () => doc}).play({steps: [{...field('비고', '가'), frame: []}]});
  assert.deepEqual([r.ok, n], [false, 1]); assert.match(r.results[0].detail, /새로 열렸/);
});

test('기대한 글자가 비어 있는 확인 단계는 통과시키지 않는다', async () => {
  const r = await setup({text: '아무 글'}).make({}).play({steps: [{type: 'assert', frame: [], selectors: step.selectors, expectText: ''}]});
  assert.equal(r.ok, false);
});

test('값을 넣는 동안에는 보호 장치를 풀지 않는다', async () => {
  const e = setup({text: '저장'}); const seen = [];
  const run = e.make({ask: async () => true});
  e.setHook((el, v, auto) => { seen.push(auto.allow); el.value = v; });
  await run.play({steps: [{...field('비고', '저장'), frame: []}]});
  assert.deepEqual(seen, [false]);
});

test('위치로만 찾은 단추의 글자가 기록과 다르면 묻고, 거절하면 누르지 않는다', async () => {
  const e = setup({text: '다음', danger: ''}), asked = [];
  const s = {...step, label: '조회', selectors: [{by: 'css', value: 'div > button'}]};
  const r = await e.make({ask: async (k, i) => { asked.push([k, i.was, i.name]); return false; }}).play({steps: [s]});
  assert.deepEqual(asked, [['other', '조회', '다음']]);
  assert.deepEqual([r.ok, e.log.length], [false, 0]);
});

test('되돌릴 수 없는 단추의 [누르기]는 사람이 직접 누른 클릭만 받는다', () => {
  assert.match(view, /if \(v === 'yes' && !\(e && e\.isTrusted\)\) return;/);
  assert.doesNotMatch(view, /\b(?:prompt|confirm|alert)\(/, '기록기 화면은 브라우저 확인창을 쓰지 않는다');
});

test('막대의 단추는 내용이 같으면 다시 그리지 않는다(누르는 순간 바뀌면 [중지] 클릭이 사라진다)', () => {
  const src = view.slice(view.indexOf('  const recHtmlOf'), view.indexOf('  // ---------- 기록 ----------'));
  const recSet = vm.runInNewContext(src + ';recSet'); let writes = 0;
  const el = {set innerHTML(v) { writes++; }};
  recSet(el, '<button>중지</button>'); recSet(el, '<button>중지</button>'); assert.equal(writes, 1);
  recSet(el, '<button>닫기</button>'); assert.equal(writes, 2);
  assert.doesNotMatch(view, /htmlSet\(bar|el\.innerHTML = `<div class="rec-line"/);
});
