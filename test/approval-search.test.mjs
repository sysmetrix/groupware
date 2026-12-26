// 결재 목록 상세검색: 그룹웨어 화면과 같은 서버 매개변수로 바뀌는지, 화면에서 온 값을 걸러 싣는지, 기간 규칙을 지키는지 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/live/collector.browser.js', import.meta.url), 'utf8');
const code = source.slice(source.indexOf('  const AP_SEARCH_FIELDS = {'), source.indexOf('  // Next pages of an approval list'));
class GwError extends Error { constructor(c, m) { super(m); this.code = c; } }
const ymd = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const ctx = {GwError, ymd, addDays, Date, Number, String, Math, Object, Array, JSON};
vm.createContext(ctx);
vm.runInContext(code + '\nthis.body = approvalSearchBody; this.range = approvalSearchRange;', ctx);
const body = (kind, o) => JSON.parse(JSON.stringify(ctx.body(kind, o)));
const now = new Date(2026, 11, 11);

test('상신문서 조건은 그룹웨어 화면과 같은 매개변수로 바뀐다', () => {
  assert.deepEqual(body('submitted', {query: '지급', filters: {title: '결의', docNo: '9', form: '지출결의서', sender: '재단', status: 'done', flag: 'recv'}}), {
    sAll: '지급', diTitle: '결의', c_dititle: '결의', riDocNum: '9', docNum: '9', sTiName: '지출결의서', tiname: '지출결의서', tiName: '지출결의서',
    riSender: '재단', orgdept: '재단', selectStatus: 'stateApprovalEnd', sDocFlag: '001',
  });
  for (const [k, v] of [['going', 'stateApproval'], ['hold', 'stateHold'], ['done', 'stateApprovalEnd'], ['deleted', 'stateDelete']]) assert.equal(body('submitted', {filters: {status: k}}).selectStatus, v);
  assert.deepEqual(body('submitted', {filters: {flag: 'make'}}), {sDocFlag: '000'});
});

test('부서문서함 조건: 기안자·담당자·최종결재자·발신문서번호와 내부·발송·접수 구분', () => {
  assert.deepEqual(body('departmentDocs', {filters: {drafter: '박', owner: '이', last: '최', sendDocNo: '센터-5'}}), {
    sDrafter: '박', sDrafterUser: '박', draftUserName: '박', sOwner: '이', searchLastEmp: '최', riSendDocNum: '센터-5',
  });
  assert.deepEqual(body('departmentDocs', {filters: {flag: 'inner'}}), {sDocFlag: '000', riKind: '000'});
  assert.deepEqual(body('departmentDocs', {filters: {flag: 'send'}}), {sDocFlag: '000', riKind: "'001', '004', '005', '006', '007'"});
  assert.deepEqual(body('departmentDocs', {filters: {flag: 'recv'}}), {sDocFlag: '001'});
  assert.equal(body('departmentDocs', {filters: {status: 'done'}}).selectStatus, undefined, '부서문서함에는 결재상태 조건이 없다');
});

test('검색을 지원하지 않는 목록·알 수 없는 조건·위험한 글자는 싣지 않는다', () => {
  assert.deepEqual(body('pending', {query: 'x', filters: {title: 'y'}}), {});
  assert.deepEqual(body('submitted', {filters: {nope: 'x', status: 'drop table', flag: 'zzz', __proto__: {title: 'x'}}}), {});
  const long = 'a'.repeat(200) + '\u0000\n\tb';
  assert.equal(body('submitted', {query: long}).sAll.length, 80);
  assert.equal(body('submitted', {query: '가\u0000\n\t나'}).sAll, '가 나', '제어문자는 공백으로 접는다');
  assert.deepEqual(body('submitted', {query: '   '}), {});
});

test('기간: 기본값, 직접 고른 기간, 3년 초과·거꾸로·없는 날짜 거부, 미래는 오늘까지', () => {
  assert.deepEqual({...ctx.range('', '', 92, now)}, {from: '20260910', to: '20261211'});
  assert.deepEqual({...ctx.range('2026-01-05', '2026-02-10', 92, now)}, {from: '20260105', to: '20260210'});
  assert.deepEqual({...ctx.range('2026-12-01', '2027-03-01', 92, now)}, {from: '20261201', to: '20261211'}, '끝이 미래면 오늘로 줄인다');
  assert.deepEqual({...ctx.range('2025-05-05', '', 92, now)}, {from: '20250505', to: '20261211'}, '끝을 비우면 오늘까지');
  assert.throws(() => ctx.range('2026-03-01', '2026-02-01', 92, now), /시작일이 끝날보다 뒤/);
  assert.throws(() => ctx.range('2022-01-01', '2026-12-11', 92, now), /최대 3년/);
  assert.deepEqual({...ctx.range('2026-02-31', '', 92, now)}, {from: '20260910', to: '20261211'}, '없는 날짜는 비운 것으로 본다(기본 시작 사용)');
});
