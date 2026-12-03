import test from 'node:test';
import assert from 'node:assert/strict';
import {workHoursMonth, workHoursTsv} from '../src/live/work-hours.mjs';
import {workHoursXlsx, workHoursXlsxName} from '../src/live/work-hours-xlsx.mjs';
import zlib from 'node:zlib';

// 2026-11 실제 신청(서원하)을 그대로 옮긴 값. 승인(pending 없음) 기준.
const A = (d, item, time) => [d, {item, time}];
const apps = new Map();
for (const [d, i] of [
  A('20261101', '근무일대체', '09:00~18:00'), A('20261101', '관내출장', '09:00~18:00'),
  A('20261105', '근무일대체', '09:00~18:00'), A('20261105', '관내출장', '09:00~18:00'),
  A('20261103', '외출', '09:00~12:00'), A('20261106', '관내출장', '14:30~18:00'),
  A('20261109', '대체휴가', '09:00~18:00'),
  A('20261110', '연장근무', '18:00~21:00'), A('20261111', '연장근무', '18:00~21:00'),
  A('20261112', '사외교육', '09:00~18:00'), A('20261113', '사외교육', '09:00~18:00'),
  A('20261117', '관내출장', '09:00~15:00'), A('20261118', '외출', '09:00~13:00'),
  A('20261119', '관내출장', '11:00~21:00'), A('20261119', '연장근무', '18:00~21:00'),
  A('20261120', '외출', '09:00~11:00'), A('20261121', '휴일근무', '15:00~18:00'), A('20261122', '휴일근무', '13:30~18:00'),
  A('20261123', '대체휴가', '09:00~18:00'), A('20261125', '외출', '09:00~11:00'), A('20261127', '연장근무', '18:00~20:00'),
  A('20261130', '대체휴가', '09:00~18:00'),
]) apps.set(d, [...(apps.get(d) || []), i]);
const infosOf = d => apps.get(d) || [];

// 2026-11 실제 출퇴근 지문(시간외·근무일대체 날만 실제 값, 나머지 평일은 정시)
const P = {20261101: ['0859', '1824'], 20261105: ['0857', '1811'], 20261110: ['', ''], 20261111: ['', '2140'], 20261119: ['', '2205'], 20261121: ['1540', '1934'], 20261122: ['1306', '1801'], 20261127: ['', '2007']};
const punchOf = d => (P[d] ? {come: P[d][0], leave: P[d][1]} : {come: '0900', leave: '1800'});

test('2026-11 주차별 근무시간: 휴일근무는 근무일대체만, 주말 시간외는 지문 기준 초과근무', () => {
  const r = workHoursMonth({month: '202611', infosOf, punchOf, today: '20261202', marks: {20261110: 'onsite'}});
  assert.equal(r.ready, true);
  assert.deepEqual(r.weeks.map(w => w.range), ['11/2~11/8', '11/9~11/15', '11/16~11/22', '11/23~11/29']);
  assert.deepEqual(r.weeks.map(w => [w.normal, w.ot, w.duty, w.hol, w.etc, w.total]), [
    [29, 0, 0, 8, 0, 37], [32, 6, 0, 0, 0, 38], [35, 9, 0, 0, 0, 44], [30, 2, 0, 0, 0, 32]]);
  assert.deepEqual(r.total, {normal: 126, ot: 17, duty: 0, hol: 8, etc: 0, total: 151});
  const d = r.weeks[2].days;
  assert.deepEqual(d.slice(5).map(x => [x.date, x.ot, x.hol]), [['20261121', 2, 0], ['20261122', 4, 0]]); // 15:40~18:00 → 2h, 13:30~18:00 → 4h
  assert.ok(d[5].tags.includes('휴일근무 2h(신청 3h, 지문 15:40~18:00)'));
  assert.ok(d[6].tags.includes('휴일근무 4h'));
  assert.equal(r.estimated, false);
});

test('지문을 읽지 못하면 시간외는 신청대로 센다(주말 시간외도 초과근무 칸)', () => {
  const r = workHoursMonth({month: '202611', infosOf, today: '20261202'});
  assert.deepEqual(r.weeks[2], {...r.weeks[2], ot: 10, hol: 0, total: 45});
  assert.equal(r.checks.length, 0);
});

test('평일 연장근무는 퇴근 지문까지만, 조기근무는 출근 지문부터, 쉬는 날은 출퇴근 모두로 줄인다', () => {
  const one = (d, item, time, come, leave, extra = {}) => workHoursMonth({month: '202611', infosOf: x => (x === d ? [{item, time}] : []), punchOf: x => (x === d ? {come, leave} : {come: '0900', leave: '1800'}), today: '20261202', ...extra});
  const day = (r, d) => r.weeks.flatMap(w => w.days).find(x => x.date === d);
  assert.equal(day(one('20261110', '연장근무', '18:00~21:00', '', '2030'), '20261110').ot, 2); // 18:00~20:30 → 2h, 출근 지문 없어도 됨
  assert.equal(day(one('20261110', '연장근무', '18:00~21:00', '', '2205'), '20261110').ot, 3); // 늦게 퇴근해도 신청까지만
  assert.equal(day(one('20261110', '연장근무', '18:00~21:00', '', '1750'), '20261110').ot, 0); // 신청 시작 전 퇴근
  assert.equal(day(one('20261110', '연장근무(보상)', '18:00~21:00', '', '2000'), '20261110').ot, 2);
  assert.equal(day(one('20261110', '조기근무', '07:00~09:00', '0740', ''), '20261110').ot, 1); // 07:40~09:00, 퇴근 지문 없어도 됨
  assert.equal(day(one('20261121', '연장근무', '10:00~15:00', '1030', '1600'), '20261121').ot, 3); // 쉬는 날: 10:30~15:00 점심 빼고 3.5 → 3h
  assert.equal(day(one('20261121', '휴일근무(보상)', '09:00~12:00', '0850', '1300'), '20261121').ot, 3);
  assert.equal(day(one('20261121', '휴일근무', '09:00~12:00', '0850', '1300'), '20261121').hol, 0);
  // 공휴일·그룹웨어 휴일도 주말과 같다
  assert.equal(day(one('20261103', '연장근무', '10:00~13:00', '1100', '1300', {holidays: ['20261103']}), '20261103').ot, 1);
  assert.equal(day(one('20261103', '연장근무', '10:00~13:00', '1100', '1300', {rows: [{date: '20261103', holiday: true}]}), '20261103').ot, 1);
});

test('필요한 지문이 빠진 지난 날은 확인 대상: 미확인·근무함은 신청대로, 근무 안 함은 0', () => {
  const one = (come, leave, marks = {}, today = '20261202') => workHoursMonth({month: '202611', infosOf: x => (x === '20261121' ? [{item: '휴일근무', time: '15:00~18:00'}] : []), punchOf: x => (x === '20261121' ? {come, leave} : {come: '0900', leave: '1800'}), today, marks});
  const sat = r => r.weeks[2].days[5];
  const un = one('', '1934');
  assert.deepEqual(un.checks.map(c => [c.date, c.items, c.hours, c.mark]), [['20261121', ['휴일근무 15:00~18:00 (출근 지문 없음)'], 3, '']]);
  assert.equal(sat(un).ot, 3);
  assert.equal(sat(one('1540', '')).ot, 3);
  assert.equal(one('1540', '').checks[0].items[0], '휴일근무 15:00~18:00 (퇴근 지문 없음)');
  assert.equal(sat(one('', '', {20261121: 'onsite'})).ot, 3);
  assert.equal(sat(one('', '', {20261121: 'none'})).ot, 0);
  // 오늘은 지문이 다 찍히기 전이라 확인 대상이 아니고 신청 시간을 예정치로 센다
  const td = one('1540', '', {}, '20261121');
  assert.equal(td.checks.length, 0);
  assert.equal(sat(td).ot, 3);
  assert.ok(sat(td).tags.includes('휴일근무 3h(예정)'));
  // 평일 연장근무는 출근 지문이 없어도 확인 대상이 아니다
  const wk = workHoursMonth({month: '202611', infosOf: x => (x === '20261111' ? [{item: '연장근무', time: '18:00~21:00'}] : []), punchOf: x => (x === '20261111' ? {come: '', leave: '2140'} : {come: '0900', leave: '1800'}), today: '20261202'});
  assert.equal(wk.checks.length, 0);
});

test('공휴일·결재 전 신청·예정일·읽기 전에는 정직하게 처리', () => {
  const r = workHoursMonth({month: '202611', infosOf: d => (d === '20261110' ? [{item: '연장근무', time: '18:00~21:00', pending: true}] : []), holidays: ['20261103'], today: '20261105'});
  assert.equal(r.weeks[0].normal, 4 * 8); // 11/3 공휴일 제외
  assert.equal(r.weeks[1].ot, 0);
  assert.equal(r.pending, 1);
  assert.equal(r.estimated, true);
  assert.equal(workHoursMonth({month: '202611', infosOf: () => null}).ready, false);
  assert.equal(workHoursMonth({month: '202611'}).ready, false);
});

test('목요일 규칙: 12월 1주차는 11/30부터, 탭 구분 표 출력', () => {
  const r = workHoursMonth({month: '202612', infosOf});
  assert.equal(r.weeks[0].range, '11/30~12/6');
  const tsv = workHoursMonth({month: '202611', infosOf});
  const lines = workHoursTsv(tsv, '서원하').split('\n');
  assert.equal(lines[0].split('\t').length, 9);
  assert.equal(lines[1], '서원하\t1주차\t11/2~11/8\t29\t\t\t8\t\t37');
  assert.equal(lines.length, 5); // 머리글 + 4주(합계 줄 없음)
  assert.equal(lines.at(-1), '\t4주차\t11/23~11/29\t30\t2\t\t\t\t32');
});

test('엑셀: 재단 양식 구조(시트명·병합·수식)와 올바른 ZIP', () => {
  const r = workHoursMonth({month: '202611', infosOf});
  const bytes = workHoursXlsx(r, {name: '서원하'});
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.length - 22;
  assert.equal(dv.getUint32(eocd, true), 0x06054b50);
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const got = {};
  for (let i = 0; i < n; i++) {
    const nl = dv.getUint16(p + 28, true), off = dv.getUint32(p + 42, true), size = dv.getUint32(p + 24, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl));
    const ds = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    got[name] = new TextDecoder().decode(bytes.subarray(ds, ds + size));
    assert.equal(zlib.crc32 ? zlib.crc32(bytes.subarray(ds, ds + size)) : dv.getUint32(p + 16, true), dv.getUint32(p + 16, true));
    p += 46 + nl;
  }
  assert.deepEqual(Object.keys(got).sort(), ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
  assert.match(got['xl/workbook.xml'], /name="주당 근무시간"/);
  const s = got['xl/worksheets/sheet1.xml'];
  assert.match(s, /<c r="C4" s="10" t="inlineStr"><is><t xml:space="preserve">11\/2~11\/8</);
  assert.match(s, /<c r="D4" s="7"><v>29<\/v><\/c>/);
  assert.match(s, /<c r="G4" s="7"><v>8<\/v><\/c>/);
  assert.match(s, /<c r="I4" s="8"><f>SUM\(D4:H4\)<\/f><v>37<\/v>/);
  assert.match(s, /<c r="B8" s="9" t="inlineStr"><is><t xml:space="preserve">5주차/);
  assert.equal((s.match(/<mergeCell /g) || []).length, 11);
  assert.equal(workHoursXlsxName({month: '202611', dept: '전략경영실'}), '2.(전략경영실)2026.11.(11월실적).xlsx');
});

test('출퇴근 지문이 하나도 없는 연장·휴일근무일: 확인 대상이 되고 표시에 따라 센다', () => {
  const base = {month: '202611', infosOf, punchOf, today: '20261202'};
  const un = workHoursMonth(base);
  assert.deepEqual(un.checks.map(c => [c.date, c.hours, c.mark]), [['20261110', 3, '']]); // 11/11은 퇴근만 있어 확인 대상 아님
  assert.equal(un.weeks[1].ot, 6); // 아직 고르지 않으면 신청대로
  assert.equal(workHoursMonth({...base, marks: {20261110: 'onsite'}}).weeks[1].ot, 6);
  const none = workHoursMonth({...base, marks: {20261110: 'none'}});
  assert.equal(none.weeks[1].ot, 3);
  assert.equal(none.weeks[1].normal, 32); // 정상근무는 그대로
  assert.equal(none.total.total, 148); // 151 - 11/10 연장 3h
  // 지문을 조회하지 못한 날(null)과 오늘 이후는 확인 대상이 아니다
  assert.equal(workHoursMonth({...base, punchOf: () => null}).checks.length, 0);
  assert.equal(workHoursMonth({...base, today: '20261110'}).checks.length, 0);
});

test('근무일대체도 지문이 전혀 없으면 확인하고, 근무 안 함이면 휴일근무에서 뺀다', () => {
  const punch = d => (d === '20261105' ? {come: '', leave: ''} : punchOf(d));
  const r = workHoursMonth({month: '202611', infosOf, punchOf: punch, today: '20261202', marks: {20261105: 'none'}});
  assert.deepEqual(r.checks.map(c => [c.date, c.hours, c.mark]), [['20261105', 8, 'none'], ['20261110', 3, '']]);
  assert.equal(r.weeks[0].hol, 0);
  assert.equal(r.weeks[0].normal, 29); // 쉬는 날로 바뀐 날이라 정상근무로 되돌리지 않는다
});

test('until: 오늘까지만 센다', () => {
  const r = workHoursMonth({month: '202611', infosOf, until: '20261112'});
  assert.deepEqual(r.weeks.map(w => w.total), [37, 30, 0, 0]);
  assert.equal(r.total.total, 67);
});
