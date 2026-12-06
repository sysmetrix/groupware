import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as DM from '../src/live/draft-model.mjs';
import * as CU from '../src/live/card-usage.mjs';

// v1.76: 지출결의서 자동 작성(결의서입력 복사 → 집행용도·카드 연결 → 결재상신 창 → 기안·기록물철·결재라인·참조문서 → 임시저장).
const read = p => readFileSync(new URL('../src/live/' + p, import.meta.url), 'utf8');
const entry = read('wc/budget/expense-entry.js'), collector = read('collector.browser.js'), manifest = JSON.parse(read('wc/manifest.json')), shell = read('wc/core/shell.js');

test('지난 결의서 후보: 결재완료만, 비슷한 제목 순, 낫표 사업명이 같으면 앞', () => {
  const list = [
    {date: '20261201', seq: 111, title: '2026년「청년 참여 사회혁신 소셜리빙랩」프로젝트 운영물품3 구입비 지급', amount: 150000, state: 'done'},
    {date: '20261127', seq: 58, title: '2026년「청년 참여 사회혁신 소셜리빙랩」프로젝트 운영물품2 구입비 지급', amount: 100000, state: 'done'},
    {date: '20261206', seq: 1, title: '2026년「청년 참여 사회혁신 소셜리빙랩」프로젝트 운영물품3 구입비 지급', amount: 0, state: 'waiting'},
    {date: '20261120', seq: 3, title: '교육여비 지급', amount: 1000, state: 'done'},
  ];
  const c = CU.exqSources(list, '2026년「청년 참여 사회혁신 소셜리빙랩」프로젝트 운영물품3 구입비 지급');
  assert.deepEqual(c.map(x => x.seq), [111, 58]);
  assert.ok(!CU.exqTokens('2026년 운영비 지급').includes('지급'));
});

test('카드 승인 고르기: 승인번호 우선, 없으면 날짜·금액이 하나일 때만', () => {
  const rows = [{issDt: '20261202', sunginNb: '30983995', sunginAm: 4000}, {issDt: '20261204', sunginNb: '76447938', sunginAm: 100000}, {issDt: '20261204', sunginNb: '11112222', sunginAm: 100000}];
  assert.deepEqual(CU.exqCardPicks(rows, [{date: '20261202', amount: '4000', approval: '30983995'}]), {picks: [0], missing: []});
  const amb = CU.exqCardPicks(rows, [{date: '20261204', amount: '100000', approval: ''}]);
  assert.equal(amb.picks.length, 0); assert.match(amb.missing[0].why, /여럿/);
  const wrong = CU.exqCardPicks(rows, [{date: '20261202', amount: '5000', approval: '30983995'}]);
  assert.equal(wrong.picks.length, 0); assert.match(wrong.missing[0].why, /금액/);
});

test('기안포함 결의서 기안: 지난 결의서(전략경영실-8553)와 같은 줄 구성', () => {
  const body = '1. 전략경영실-8330(2026. 11. 16.)호와 관련입니다.\r\n2. 2026년 『부천 청소년활동가‘성장판(FAN)Ⅱ’』 운영비 지급을 다음과 같이 건의합니다.\r\n  가. 지급예정금액: 금450,000원(금사십오만원)\r\n  나. 지급계획\r\n  옛 표 글자\r\n\r\n  다. 결제방법: 카드결제\r\n  라. 예산과목: 정책)전략경영실 운영 부기)젠더·유스 거버넌스 운영비(출).  끝.';
  const k = DM.expenseKianLines(body, {runRef: DM.formatRunRef('전략경영실-8401 (2026.11.18)'), subject: '2026년 『부천 청소년활동가‘성장판(FAN)Ⅱ’』 운영비', total: 80000});
  assert.deepEqual(k.lines, [
    '1. 전략경영실-8401(2026. 11. 18.)호와 관련입니다.',
    '2. 2026년 『부천 청소년활동가‘성장판(FAN)Ⅱ’』 운영비를 다음과 같이 지급합니다.',
    '  가. 지급금액: 금80,000원(금팔만원)',
    '  나. 지급내역',
    '  다. 결제방법: 카드결제',
    '  라. 예산과목: 정책)전략경영실 운영 부기)젠더·유스 거버넌스 운영비(출).',
    '붙임 지급관련서류 1부.  끝.',
  ]);
  assert.equal(k.tableAfter, 3);
  const html = DM.expenseKianHtml(k.lines, k.tableAfter, '<table><tr><td>표</td></tr></table>');
  assert.ok(html.indexOf('지급내역') < html.indexOf('<table>') && html.indexOf('<table>') < html.indexOf('결제방법'));
  assert.ok(DM.expenseKianCheck(html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' '), k.lines).ok);
  assert.equal(DM.expenseKianLines(body, {runRef: 'x', subject: 's', total: 0}), null);
  assert.equal(DM.expenseKianLines('본문 없음', {runRef: 'x', subject: 's', total: 10}), null);
});

test('결의서입력 자동 작성은 결재 창을 열어 둔 채 [결재] 직전에서 멈춘다(임시저장·결재 안 함)', () => {
  assert.ok(manifest.parts ? JSON.stringify(manifest).includes('budget/expense-entry.js') : JSON.stringify(manifest).includes('budget/expense-entry.js'));
  assert.match(entry, /ready = steps\.every\(s => s\.ok\) && !AUTO\.blocked\.length/);
  assert.doesNotMatch(entry, /tempSaveDoc\(/);
  assert.match(entry, /pop\.focus\(\)/);
  assert.doesNotMatch(entry, /btnTxt\([^)]*'결재'\)/); // 결재 창의 [결재] 단추는 누르지 않는다
  assert.match(entry, /res\.trans\.length\) \{ step\('계좌이체 채주', false/); // 이체 채주는 자동으로 넣지 않는다
  assert.match(entry, /value === '0'/); // 동일금액복사 '부'
  assert.match(collector, /'\/nonprofit\/NCA0020\/0BN00001'/);
  assert.match(collector, /expenseList, attendanceDays/);
});

test('GW 비서 버튼은 그룹웨어 아래 선택 막대(삭제·결재상신)를 가리지 않게 비켜 선다', () => {
  assert.match(shell, /OBTPageContainer_drawer__/);
  assert.match(shell, /fab\.style\.translate/);
});

test('임시저장 문서 열기 버튼은 임시보관함에 아직 있는지 먼저 확인한다', () => {
  const engine = read('wc/drafting/draft-engine.js'), att = read('wc/attendance/request.js'), acts = read('wc/drafting/actions.js');
  for (const s of [engine, att]) { assert.match(s, /data-act="openTempDoc" data-id=/); assert.doesNotMatch(s, /data-act="openUrl" data-url="\$\{esc\(draftTempUrl/); }
  assert.match(acts, /HOME_ACTS\.openTempDoc = async/);
  assert.match(acts, /임시보관문서에 없습니다/);
});
