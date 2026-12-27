import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workHoursMonth, workWeekTo, workHoursTsv, workHoursKrHolidays, workHoursNormalWhy} from '../src/live/work-hours.mjs';
import {workHoursXlsx, workHoursXlsxName} from '../src/live/work-hours-xlsx.mjs';
import zlib from 'node:zlib';

// 지어낸 2026-11 신청·지문(실제 직원 기록이 아니다). 계산 경우를 고르게 담았다. 승인(pending 없음) 기준.
//  1주차: 11/2 연장 18~20(퇴근 20:30 → 2h), 11/4 근무일대체(휴일 8h, 정상 0), 11/6 외출 2h        → 정상 30 · 초과 2 · 휴일 8 = 40
//  2주차: 11/10 대체휴가, 11/12 연장 18~21(지문 없음 → 확인 대상), 11/13 연장 18~21(퇴근 20:40 → 2h) → 정상 32 · 초과 3+2 = 37
//  3주차: 11/19 오전반차 4h, 11/21(토) 휴일근무 10~16(지문 10:20~15:30 → 점심 빼고 4h), 11/22(일) 휴일근무(보상) 13~17(지문 12:50~17:10 → 4h)
//                                                                                                → 정상 36 · 초과 8 = 44
//  4주차: 11/24 조퇴 2h, 11/26 조기근무 07~09(출근 07:30 → 1h)                                    → 정상 38 · 초과 1 = 39
const A = (d, item, time) => [d, {item, time, start: d}];
const apps = new Map();
for (const [d, i] of [
  A('20261102', '연장근무', '18:00~20:00'),
  A('20261104', '근무일대체', '09:00~18:00'), A('20261104', '관내출장', '09:00~18:00'),
  A('20261106', '외출', '14:00~16:00'),
  A('20261110', '대체휴가', '09:00~18:00'),
  A('20261112', '연장근무', '18:00~21:00'), A('20261113', '연장근무', '18:00~21:00'),
  A('20261117', '관외출장', '09:00~18:00'), A('20261119', '오전반차', '09:00~14:00'),
  A('20261121', '휴일근무', '10:00~16:00'), A('20261122', '휴일근무(보상)', '13:00~17:00'),
  A('20261124', '조퇴', '16:00~18:00'), A('20261126', '조기근무', '07:00~09:00'),
]) apps.set(d, [...(apps.get(d) || []), i]);
const infosOf = d => apps.get(d) || [];
const P = {20261102: ['0900', '2030'], 20261104: ['0855', '1805'], 20261112: ['', ''], 20261113: ['', '2040'], 20261121: ['1020', '1530'], 20261122: ['1250', '1710'], 20261126: ['0730', '1800']};
const punchOf = d => (P[d] ? {come: P[d][0], leave: P[d][1]} : {come: '0900', leave: '1800'});
const row = w => [w.normal, w.ot, w.duty, w.hol, w.etc, w.total];

test('주차별 근무시간: 휴일근무는 근무일대체만, 시간외는 쉬는 날에도 초과근무로 지문만큼', () => {
  const r = workHoursMonth({month: '202611', infosOf, punchOf, today: '20261202', marks: {20261112: 'onsite'}});
  assert.equal(r.ready, true);
  assert.deepEqual(r.weeks.map(w => w.range), ['11/2~11/8', '11/9~11/15', '11/16~11/22', '11/23~11/29']);
  assert.deepEqual(r.weeks.map(row), [[30, 2, 0, 8, 0, 40], [32, 5, 0, 0, 0, 37], [36, 8, 0, 0, 0, 44], [38, 1, 0, 0, 0, 39]]);
  assert.deepEqual(r.total, {normal: 136, ot: 16, duty: 0, hol: 8, etc: 0, total: 160});
  const d = r.weeks[2].days;
  assert.deepEqual(d.slice(5).map(x => [x.date, x.ot, x.hol]), [['20261121', 4, 0], ['20261122', 4, 0]]);
  assert.ok(d[5].tags.includes('휴일근무 4h(신청 5h, 지문 10:20~15:30)'));
  assert.ok(d[6].tags.includes('휴일근무(보상) 4h'));
  assert.ok(r.weeks[1].days[4].tags.includes('연장근무 2h(신청 3h, 지문 18:00~20:40)'));
  assert.equal(r.estimated, false);
});

test('지문을 읽지 못하면 시간외는 신청대로 센다(쉬는 날 시간외도 초과근무 칸)', () => {
  const r = workHoursMonth({month: '202611', infosOf, today: '20261202'});
  assert.deepEqual(r.weeks.map(w => [w.ot, w.hol, w.total]), [[2, 8, 40], [6, 0, 38], [9, 0, 45], [2, 0, 40]]);
  assert.equal(r.checks.length, 0);
});

test('평일 연장근무는 퇴근 지문까지만, 조기근무는 출근 지문부터, 쉬는 날은 출퇴근 모두로 줄인다', () => {
  const one = (d, item, time, come, leave, extra = {}) => workHoursMonth({month: '202611', infosOf: x => (x === d ? [{item, time, start: d}] : []), punchOf: x => (x === d ? {come, leave} : {come: '0900', leave: '1800'}), today: '20261202', ...extra});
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

test('자정을 넘는 시간외: 신청 시간 안에서 지문만큼, 시간은 신청 시작일에 넣는다', () => {
  const fri = '20261127', sat = '20261128';
  const ot = {item: '연장근무', time: '22:00~01:00', start: fri};
  const run = (leave, infos = d => (d === fri || d === sat ? [ot] : [])) => workHoursMonth({month: '202611', infosOf: infos, punchOf: d => (d === fri ? {come: '0900', leave} : {come: '', leave: ''}), today: '20261202'});
  const day = (r, d) => r.weeks.flatMap(w => w.days).find(x => x.date === d);
  const full = run('0110'); // 새벽 01:10 퇴근 → 22:00~01:00 3h
  assert.equal(day(full, fri).ot, 3);
  assert.equal(day(full, sat).ot, 0); // 이어진 날에는 다시 세지 않는다
  assert.ok(day(full, sat).tags.includes('연장근무(전날부터)'));
  assert.equal(full.checks.length, 0);
  assert.equal(day(run('2330'), fri).ot, 1); // 23:30 퇴근 → 1h
  assert.equal(day(run('0030'), fri).ot, 2); // 00:30 퇴근 → 2h
  const miss = run('');
  assert.deepEqual(miss.checks.map(c => [c.date, c.hours]), [[fri, 3]]);
  // 쉬는 날 밤샘: 출근 20:10 ~ 퇴근 01:30, 신청 20:00~02:00 → 20:10~01:30 = 5h 20m → 5h
  const night = workHoursMonth({month: '202611', infosOf: d => (d === '20261121' ? [{item: '휴일근무', time: '20:00~02:00', start: '20261121'}] : []), punchOf: d => (d === '20261121' ? {come: '2010', leave: '0130'} : {come: '0900', leave: '1800'}), today: '20261202'});
  assert.equal(day(night, '20261121').ot, 5);
  assert.ok(day(night, '20261121').tags.includes('휴일근무 5h(신청 6h, 지문 20:10~01:30)'));
});

test('필요한 지문이 빠진 지난 날은 확인 대상: 미확인·근무함은 신청대로, 근무 안 함은 0', () => {
  const one = (come, leave, marks = {}, today = '20261202') => workHoursMonth({month: '202611', infosOf: x => (x === '20261121' ? [{item: '휴일근무', time: '15:00~18:00', start: x}] : []), punchOf: x => (x === '20261121' ? {come, leave} : {come: '0900', leave: '1800'}), today, marks});
  const sat = r => r.weeks[2].days[5];
  const un = one('', '1930');
  assert.deepEqual(un.checks.map(c => [c.date, c.items, c.hours, c.mark]), [['20261121', ['휴일근무 15:00~18:00 (출근 지문 없음)'], 3, '']]);
  assert.equal(sat(un).ot, 3);
  assert.equal(sat(one('1545', '')).ot, 3);
  assert.equal(one('1545', '').checks[0].items[0], '휴일근무 15:00~18:00 (퇴근 지문 없음)');
  assert.equal(sat(one('', '', {20261121: 'onsite'})).ot, 3);
  assert.equal(sat(one('', '', {20261121: 'none'})).ot, 0);
  // 오늘은 지문이 다 찍히기 전이라 확인 대상이 아니고 신청 시간을 예정치로 센다
  const td = one('1545', '', {}, '20261121');
  assert.equal(td.checks.length, 0);
  assert.equal(sat(td).ot, 3);
  assert.ok(sat(td).tags.includes('휴일근무 3h(예정)'));
  // 평일 연장근무는 출근 지문이 없어도 확인 대상이 아니다
  const wk = workHoursMonth({month: '202611', infosOf: x => (x === '20261111' ? [{item: '연장근무', time: '18:00~21:00', start: x}] : []), punchOf: x => (x === '20261111' ? {come: '', leave: '2120'} : {come: '0900', leave: '1800'}), today: '20261202'});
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
  const lines = workHoursTsv(tsv, '홍길동').split('\n');
  assert.equal(lines[0].split('\t').length, 9);
  assert.equal(lines[1], '홍길동\t1주차\t11/2~11/8\t30\t2\t\t8\t\t40');
  assert.equal(lines.length, 5); // 머리글 + 4주(합계 줄 없음)
  assert.equal(lines.at(-1), '\t4주차\t11/23~11/29\t38\t2\t\t\t\t40');
});

test('엑셀: 재단 양식 구조(시트명·병합·수식)와 올바른 ZIP', () => {
  const r = workHoursMonth({month: '202611', infosOf});
  const bytes = workHoursXlsx(r, {name: '홍길동'});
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
  assert.match(s, /<c r="D4" s="7"><v>30<\/v><\/c>/);
  assert.match(s, /<c r="G4" s="7"><v>8<\/v><\/c>/);
  assert.match(s, /<c r="I4" s="8"><f>SUM\(D4:H4\)<\/f><v>40<\/v>/);
  assert.match(s, /<c r="B8" s="9" t="inlineStr"><is><t xml:space="preserve">5주차/);
  assert.equal((s.match(/<mergeCell /g) || []).length, 11);
  assert.equal(workHoursXlsxName({month: '202611', dept: '기획팀'}), '2.(기획팀)2026.11.(11월실적).xlsx');
});

test('출퇴근 지문이 빠진 연장근무일: 확인 대상이 되고 표시에 따라 센다', () => {
  const base = {month: '202611', infosOf, punchOf, today: '20261202'};
  const un = workHoursMonth(base);
  assert.deepEqual(un.checks.map(c => [c.date, c.hours, c.mark]), [['20261112', 3, '']]); // 11/13은 퇴근 지문이 있어 확인 대상 아님
  assert.equal(un.weeks[1].ot, 5); // 아직 고르지 않으면 신청대로(3) + 11/13 2h
  assert.equal(workHoursMonth({...base, marks: {20261112: 'onsite'}}).weeks[1].ot, 5);
  const none = workHoursMonth({...base, marks: {20261112: 'none'}});
  assert.equal(none.weeks[1].ot, 2);
  assert.equal(none.weeks[1].normal, 32); // 정상근무는 그대로
  assert.equal(none.total.total, 157); // 160 - 11/12 연장 3h
  // 지문을 조회하지 못한 날(null)과 오늘 이후는 확인 대상이 아니다
  assert.equal(workHoursMonth({...base, punchOf: () => null}).checks.length, 0);
  assert.equal(workHoursMonth({...base, today: '20261112'}).checks.length, 0);
});

test('근무일대체도 지문이 전혀 없으면 확인하고, 근무 안 함이면 휴일근무에서 뺀다', () => {
  const punch = d => (d === '20261104' ? {come: '', leave: ''} : punchOf(d));
  const r = workHoursMonth({month: '202611', infosOf, punchOf: punch, today: '20261202', marks: {20261104: 'none'}});
  assert.deepEqual(r.checks.map(c => [c.date, c.hours, c.mark]), [['20261104', 8, 'none'], ['20261112', 3, '']]);
  assert.equal(r.weeks[0].hol, 0);
  assert.equal(r.weeks[0].normal, 30); // 쉬는 날로 바뀐 날이라 정상근무로 되돌리지 않는다
});

test('until: 오늘까지만 센다', () => {
  const r = workHoursMonth({month: '202611', infosOf, until: '20261112'});
  assert.deepEqual(r.weeks.map(w => w.total), [40, 27, 0, 0]);
  assert.equal(r.total.total, 67);
});

test('비서 대화의 시간외 답은 주차별 근무시간(지문 반영)을 먼저, 신청 시간을 함께 말한다', () => {
  const src = readFileSync(new URL('../src/live/wc/chat/tools-more.js', import.meta.url), 'utf8');
  assert.match(src, /typeof workHoursToDate === 'function' \? workHoursToDate\(\) : null/);
  assert.match(src, /이번 달 초과근무는 \$\{whd\.upTo \|\| '오늘'\}까지 \$\{whd\.ot\}시간입니다/);
  // v1.69: 오늘은 근무 종료 시각이 지나야 센다(아침에 오늘 8시간이 미리 들어가지 않게)
  const wh = readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8');
  assert.match(wh, /workHours\(\)\.end\) \|\| '18:00'/);
  assert.match(wh, /upTo = done \? '오늘' : '어제'/);
  assert.match(readFileSync(new URL('../src/live/wc/attendance/attendance.js', import.meta.url), 'utf8'), /이번 달 근무\(\$\{wtd\.upTo\}까지\)/);
  assert.match(src, /지문 반영 시간은 아직 계산하지 못했습니다/);
  assert.match(src, /label: '초과근무\(지문 반영\)'/);
  assert.match(readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8'), /unsure: r\.checks\.filter\(c => !c\.mark\)\.length/);
});

test('법정 공휴일: 2026년은 노동절·제헌절을 더한 정부 달력과 같고, 대체공휴일 규칙을 따른다', () => {
  const d = (y) => workHoursKrHolidays(y + '0101', y + '1231').map(h => h.date.slice(4));
  assert.deepEqual(d(2026), ['0101', '0216', '0217', '0218', '0301', '0302', '0501', '0505', '0524', '0525', '0606', '0717', '0815', '0817', '0924', '0925', '0926', '1003', '1005', '1009', '1225']);
  const y25 = workHoursKrHolidays('20250101', '20251231');
  assert.equal(y25.filter(h => h.date === '20250506').length, 1); // 어린이날·부처님오신날이 겹쳐도 대체는 하루
  assert.ok(y25.some(h => h.date === '20251008')); // 추석 연휴가 일요일과 겹침
  assert.ok(!workHoursKrHolidays('20260901', '20260930').some(h => /대체/.test(h.title))); // 추석 연휴 토요일은 대체 없음
  assert.deepEqual(workHoursKrHolidays('20271201', '20271231').map(h => h.date), ['20271225', '20271227']);
  assert.deepEqual(workHoursKrHolidays('bad', '20271231'), []);
});

test('소정근로가 줄어든 까닭: 공휴일·휴가가 빠진 시간과 이름을 남긴다', () => {
  const r = workHoursMonth({month: '202612', infosOf: d => (d === '20261202' ? [{item: '오후반차', time: '14:00~18:00'}] : []), holidays: [...workHoursKrHolidays('20261124', '20270107'), {date: '20261225', title: '성탄절'}], today: '20261207'});
  const w4 = r.weeks[3], w5 = r.weeks[4];
  assert.equal(w4.normal, 32);
  assert.deepEqual(w4.holidays, [{date: '20261225', title: '성탄절'}]);
  assert.equal(w5.normal, 32); // 1/1 신정
  for (const w of r.weeks) assert.equal(w.base - w.cuts.reduce((s, c) => s + c.hours, 0), w.normal);
  assert.match(workHoursNormalWhy(w4), /^소정근로 32시간 = 평일 5일 × 8시간\(40시간\) − 8시간\n· 12\/25\(금\) 성탄절\(공휴일\) −8시간$/);
  assert.match(workHoursNormalWhy(r.weeks[0]), /12\/2\(수\) 오후반차 14:00~18:00 −4시간/);
  assert.match(workHoursNormalWhy(r.weeks[1]), /줄어든 시간이 없습니다/);
  const d25 = w4.days.find(x => x.date === '20261225');
  assert.equal(d25.holiday, '성탄절');
  assert.equal(d25.rest, true);
});

test('workWeekTo: 그 주만 until까지 표와 같은 값으로 세고, 읽지 못한 날이 있으면 null', () => {
  const o = {infosOf, punchOf, today: '20261130'}, m = workHoursMonth({...o, month: '202611'});
  assert.equal(workWeekTo({...o, mon: '20261109', until: '20261115'}).total, m.weeks[1].total);
  assert.deepEqual(workWeekTo({...o, mon: '20261109', until: '20261112'}), {total: 27, ot: 3, unsure: 1});
  assert.equal(workWeekTo({...o, mon: '20261109', until: '20261112', infosOf: d => (d === '20261111' ? null : infosOf(d))}), null);
  assert.equal(workWeekTo({...o, mon: '20261109', until: '20261108'}), null);
  assert.equal(workWeekTo({...o, mon: '20261228', until: '20270101', holidays: ['20270101'], infosOf: () => [], punchOf: null, today: '20270102'}).total, 32); // 해가 바뀌는 주
});

// 화면 조각의 workHoursWeek 를 지어낸 자료로 돌린다.
async function weekOf(day, hh, mon, {last = false, apps = {}, days = [], ot = [], holidays = [], loadFail = false, onlyMiss = false, asked = []} = {}) {
  const wh = await import('../src/live/work-hours.mjs');
  const src = readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const code = src.slice(src.indexOf('  function whRows('), src.indexOf('  // 월 경계 주(그 주 목요일')) + src.slice(src.indexOf('  async function workHoursWeek('), src.indexOf('  // 화면 상태(이 브라우저 탭 안에서만)'));
  const shift = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const ctx = {S: {raw: {data: {attendance: {days, overtime: {days: ot}}}}}, R: {...wh, kstNow: () => ({hh, mm: 0})}, GW: {teamPlanned: () => {}, holidays: async () => { asked.push(1); if (!holidays) throw new Error('x'); return holidays; }}, currentKey: 'u1', today: () => day, attShiftIso: shift,
    loadApps: async () => { if (loadFail) throw new Error('x'); return {}; }, wait: () => new Promise(() => {}), whHolidays: () => [], myAppInfos: d => (apps[d] || []).map(([item, time, start = d]) => ({item, time, start}))};
  return new Function(...Object.keys(ctx), code + '\nreturn workHoursWeek;')(...Object.values(ctx))(mon, last, onlyMiss);
}
const punches = (from, n, extra = {}) => Array.from({length: n}, (_, i) => ({date: String(Number(from) + i), come: '0900', leave: '1800', ...extra}));

test('workHoursWeek: 근무가 끝나기 전에는 어제까지, 월요일 근무 중에는 none, 지난주는 일요일까지', async () => {
  const ot = punches('20261109', 5);
  assert.deepEqual(await weekOf('2026-11-11', 10, '2026-11-09', {ot}), {total: 16, ot: 0, unsure: 0, miss: 0, end: '2026-11-10'});
  assert.equal((await weekOf('2026-11-11', 19, '2026-11-09', {ot})).total, 24);
  assert.deepEqual(await weekOf('2026-11-09', 10, '2026-11-09', {ot}), {none: true});
  assert.equal((await weekOf('2026-11-18', 10, '2026-11-09', {ot, last: true})).total, 40);
  assert.equal(await weekOf('2026-11-11', 10, '2026-11-09', {ot, loadFail: true}), null);
});

test('workHoursWeek: 달·해가 바뀌는 주도 센다', async () => {
  assert.equal((await weekOf('2027-01-02', 10, '2026-12-28', {ot: punches('20261228', 4), holidays: [{date: '20270101', title: '신정'}]})).total, 32);
  assert.equal((await weekOf('2026-12-01', 10, '2026-11-23', {last: true, ot: punches('20261123', 5)})).total, 40);
});

test('workHoursWeek: 오늘 지문을 쓰고, 지문 기록이 없는 시간외는 신청대로 세되 그 날 수를 알리며, 재단 휴일을 뺀다', async () => {
  const apps = {20261110: [['연장근무', '18:00~21:00']]};
  assert.deepEqual(await weekOf('2026-11-10', 20, '2026-11-09', {apps, ot: punches('20261109', 1), days: punches('20261110', 1, {leave: '1900'})}), {total: 17, ot: 1, unsure: 0, miss: 0, end: '2026-11-10'});
  assert.deepEqual(await weekOf('2026-11-11', 10, '2026-11-09', {apps}), {total: 19, ot: 3, unsure: 1, miss: 1, end: '2026-11-10'});
  // 일요일 근무일대체의 기록이 아직 생기지 않은 월요일 새벽에도 지난주를 답한다
  assert.deepEqual(await weekOf('2026-11-16', 0, '2026-11-09', {last: true, apps: {20261115: [['근무일대체', '09:00~18:00']]}, ot: punches('20261109', 5)}), {total: 48, ot: 0, unsure: 1, miss: 1, end: '2026-11-15'});
  assert.equal((await weekOf('2026-11-10', 10, '2026-11-09', {ot: punches('20261109', 1), holidays: [{date: '20261109', title: '재단 휴일'}]})).total, 0);
});

test('workHoursWeek: 자정을 넘긴 시간외의 다음 날 기록이 없어도 계산하고, 재단 휴일을 못 읽었으면 알린다', async () => {
  const apps = {20261114: [['휴일근무', '22:00~01:00']], 20261115: [['휴일근무', '22:00~01:00', '20261114']]};
  const r = await weekOf('2026-11-18', 10, '2026-11-09', {last: true, apps, ot: [...punches('20261109', 5), {date: '20261114', come: '2150', leave: '0110', holiday: true}]});
  assert.ok(r && r.total >= 40);
  assert.equal(r.noHol, undefined);
  assert.equal((await weekOf('2026-11-11', 10, '2026-11-09', {ot: punches('20261109', 2), holidays: null})).noHol, true);
});

test('workHoursWeek: 오늘 연장근무의 퇴근 지문이 비어 있으면 신청대로 넣은 날로 센다', async () => {
  const r = await weekOf('2026-11-10', 20, '2026-11-09', {apps: {20261110: [['연장근무', '18:00~19:00']]}, ot: punches('20261109', 1), days: punches('20261110', 1, {leave: ''})});
  assert.deepEqual(r, {total: 17, ot: 1, unsure: 1, miss: 0, end: '2026-11-10'});
});

test('주차별 표: 월 경계 주에는 앞뒤 달 며칠의 지문도 쓴다', () => {
  const src = readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const code = src.slice(src.indexOf('  function whRows('), src.indexOf('  // 시간외 신청 창:'));
  const calc = (edge, raw, readAt) => new Function('S', 'R', 'myAppInfos', 'whHolidays', 'today', code + "\nreturn workHoursCalc('202612');")(
    {att: {rows: punches('20261201', 4), edge, readAt}, raw}, {workHoursMonth}, d => (d === '20261130' ? [{item: '연장근무', time: '18:00~21:00', start: d}] : []), () => [], () => '2026-12-07').weeks[0].total;
  const nov30 = [{date: '20261130', come: '0900', leave: '1900'}];
  assert.equal(calc([], null), 43); // 읽지 못했으면 신청대로
  assert.equal(calc(nov30, null), 41);
  assert.equal(calc([], {data: {attendance: {overtime: {days: nov30}}}}), 41);
  // 화면(19시)과 수집본(21시)이 다르면 나중에 읽은 것을 쓴다
  const raw = {collectedAt: '2026-12-07T01:00:00Z', data: {attendance: {days: [{date: '20261130', come: '0900', leave: '2100'}]}}}, got = Date.parse(raw.collectedAt);
  assert.equal(calc(nov30, raw, got - 1000), 43);
  assert.equal(calc(nov30, raw, got + 1000), 41);
  assert.equal(calc(nov30, raw), 43);
});

test('whLoadEdge: 앞뒤 달 며칠만 읽고, 그사이 달이나 계정이 바뀌면 버린다', async () => {
  const src = readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const code = src.slice(src.indexOf('  async function whLoadEdge('), src.indexOf('  function whEdgeNote('));
  const go = async (month, day, {during = () => {}, fail = false} = {}) => {
    const asked = [], S = {view: 'attendance', att: {month, busy: false, seq: 1}}, who = {key: 'u1'};
    const GW = {attendanceDays: async a => { asked.push(a.from + '~' + a.to); during(S, who); if (fail) throw new Error('x'); return [{date: a.from}]; }};
    await new Function('S', 'GW', 'today', 'getUserKey', 'renderMain', 'currentKey', code + '\nreturn whLoadEdge;')(S, GW, () => day, () => who.key, () => {}, 'u1')(month);
    return {asked, edge: S.att.edge};
  };
  assert.deepEqual(await go('202611', '2026-12-28'), {asked: ['20261029~20261031', '20261201~20261203'], edge: [{date: '20261029'}, {date: '20261201'}]});
  assert.deepEqual((await go('202612', '2026-11-30')).asked, ['20261128~20261130']); // 다음 달을 미리 연 때
  assert.equal((await go('202611', '2026-12-28', {during: S => { S.att.month = '202610'; }})).edge, undefined);
  assert.equal((await go('202611', '2026-12-28', {during: S => { S.att.seq = 3; }})).edge, undefined); // 다른 달에 갔다가 돌아온 때의 늦은 답
  assert.equal((await go('202611', '2026-12-28', {during: (S, who) => { who.key = 'u2'; }})).edge, undefined);
  assert.deepEqual((await go('202611', '2026-12-28', {fail: true})).edge, []);
});

test('workHoursWeek onlyMiss: 기록이 다 있으면 휴일을 읽지 않고 null, 기록이 없는 주말 신청이 있으면 계산한다', async () => {
  const asked = [], ot = punches('20261109', 5);
  assert.equal(await weekOf('2026-11-16', 10, '2026-11-09', {last: true, ot, onlyMiss: true, asked}), null);
  assert.equal(asked.length, 0);
  assert.equal((await weekOf('2026-11-16', 10, '2026-11-09', {last: true, ot, onlyMiss: true, asked, apps: {20261115: [['근무일대체', '09:00~18:00']]}})).total, 48);
});

test('whLoadHolidays: 같은 달을 다시 연 뒤 늦게 실패한 첫 조회가 새 휴일 목록을 덮지 않는다', async () => {
  const src = readFileSync(new URL('../src/live/wc/attendance/work-hours.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const code = src.slice(src.indexOf('  async function whLoadHolidays('), src.indexOf('  // 주차별 계산에 쓸 날짜별 기록'));
  const S = {view: 'home', att: {}}, calls = [];
  const load = new Function('S', 'GW', 'whRange', 'renderMain', code + '\nreturn whLoadHolidays;')(S, {holidays: () => new Promise((ok, no) => calls.push({ok, no}))}, () => ({from: '', to: ''}), () => {});
  const a = load('202611'), b = load('202610'), c = load('202611');
  calls[2].ok([{date: '20261110', title: '재단 휴일'}]); await c;
  calls[0].no(new Error('늦은 실패')); calls[1].ok([]); await Promise.all([a, b]);
  assert.deepEqual(S.att.hol, {month: '202611', list: [{date: '20261110', title: '재단 휴일'}], error: false, busy: false});
});
