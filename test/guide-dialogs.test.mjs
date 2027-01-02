import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

// 안내창(처음 안내·사용법·진단·데이터 관리): 결론 한 줄, 그림 하나, 나머지는 접기.
const dir = fileURLToPath(new URL('../src/live/wc/', import.meta.url));
const read = f => readFileSync(path.join(dir, f), 'utf8').replace(/\r\n?/g, '\n');
const gov = read('safety/governance.js'), over = read('core/overlays.js');
const cut = (a, b) => { const i = gov.indexOf(a), j = gov.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return gov.slice(i, j); };
const esc = s => String(s).replace(/</g, '&lt;');

function notice({ai = true, org = '', ack = ''} = {}) {
  const el = {innerHTML: ''};
  const ctx = {S: {settings: {noticeAck: ack}}, NOTICE_VER: '1', POLICY: {orgName: org, retentionDays: 90}, allowed: () => ai, esc, ic: () => '', guideLink: () => '<a>안내서</a>', $: () => el};
  const show = vm.runInNewContext(cut('  // 비서가 어느 단계까지 하는지', '  function govAck()') + ';showNoticeIfNeeded', ctx);
  return {show, html: () => el.innerHTML};
}

test('처음 안내: 확인하기 전에만 저절로 뜨고, 사용법에서 다시 볼 수 있다', () => {
  const seen = notice({ack: '1'});
  assert.equal(seen.show(), false);
  assert.equal(seen.html(), '');
  assert.equal(seen.show(true), true);
  assert.match(seen.html(), /data-act="govAck"/);
  assert.match(over, /data-act="govNotice">처음 안내 다시 보기/);
});

test('처음 안내: 대신 하지 않는 일과 업무마다 비서가 하는 단계를 알린다', () => {
  const n = notice(); n.show();
  const h = n.html();
  assert.match(h, /대신 상신·결재하거나 메일을 대신 보내지 않습니다/);
  const rows = [...h.matchAll(/<span>([^<]+)<\/span><u role="img" aria-label="([^"]+)까지" style="--n:(\d)"><\/u><em>([^<]+)<\/em>/g)].map(m => m.slice(1, 5).join('/'));
  assert.deepEqual(rows, ['결재·메일·예산/읽기/1/결재·발송', '자원 예약/작성/2/예약 확인', '기안 문서/저장/3/상신', '지출결의·근태/결재창/4/상신']);
  for (const t of ['안 읽은 메일은 열면 읽음으로 바뀝니다', '바로 등록되거나 승인 대기가 됩니다', '계좌이체 지출결의는 중간에 멈춥니다']) assert.ok(h.includes(t), t);
  assert.match(h, /90일 뒤 지워집니다/);
  assert.match(h, /공용 PC에서는/);
});

test('처음 안내: AI가 없는 설치본에는 AI 칸이 없고, 있으면 가림이 완전하지 않다고 적는다', () => {
  const on = notice(); on.show();
  assert.match(on.html(), /연결한 AI 회사[\s\S]*완전하지 않습니다[\s\S]*첨부 그림은 가리지 못해 보낼 때마다 묻습니다/);
  const off = notice({ai: false, org: '<b>기관'}); off.show();
  assert.doesNotMatch(off.html(), /AI/);
  assert.match(off.html(), /배포 기관: &lt;b>기관/);
});

test('진단: 아직 쓰지 않은 항목은 이상 없음이나 확인할 것에 섞지 않고 따로 센다', () => {
  const el = {innerHTML: ''};
  const rows = [{name: '가', ok: true, detail: ''}, {name: '나', ok: false, detail: '<x>'}, {name: '다', ok: true, detail: '', wait: true}];
  vm.runInNewContext(cut('  function drawDiag() {', '  async function govUpdate()') + ';drawDiag()', {diagChecks: () => rows, esc, ic: () => '', $: () => el});
  assert.match(el.innerHTML, /확인할 것이 1건 있습니다/);
  assert.match(el.innerHTML, /이상 없음 <b>1<\/b>/); assert.doesNotMatch(el.innerHTML, /<details/, '토글로 숨기지 않는다');
  assert.match(el.innerHTML, /아직 쓰지 않아 확인 전 <b>1<\/b>/);
  assert.match(el.innerHTML, /&lt;x>/);
});

test('데이터 관리: 저장하는 이름마다 사람이 읽는 이름이 있다', () => {
  const walk = d => readdirSync(d).flatMap(f => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const src = walk(dir).filter(f => f.endsWith('.js')).map(f => readFileSync(f, 'utf8')).join('\n');
  const label = vm.runInNewContext(gov.split('\n').find(l => l.includes('const DATA_LABEL = ')) + ';DATA_LABEL');
  const keys = [...new Set([...src.matchAll(/store\.set\('(\w+)'/g)].map(m => m[1]))];
  assert.ok(keys.length > 40);
  assert.deepEqual(keys.filter(k => !label[k] || !/[가-힣]/.test(label[k][0])), []);
});

test('진단: 오류 기록은 최근 24시간 것만 확인할 것으로 센다', () => {
  const src = cut("    const errs = store.get('errors', []);\n    const fresh", '    return out;');
  const look = list => { const out = []; vm.runInNewContext(src, {store: {get: () => list}, R: {maskSensitive: s => s}, add: (n, ok, d) => out.push([ok, d])}); return out[0]; };
  const old = {at: Date.now() - 3 * 86400000, where: 'gcal.month', msg: 'x'};
  assert.equal(look([old])[0], true); assert.match(look([old])[1], /최근 24시간 0건 · 과거 오류 기록 1건/);
  assert.equal(look([old, {...old, at: Date.now()}])[0], false); assert.deepEqual(look([]), [true, '없음']);
});
