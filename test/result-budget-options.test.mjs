// 결과보고 준비(v1.236): 완성한 결과보고서(HWPX)를 먼저 받아 인원·예산을 채우고, 지출결의서 합계와 대조한다
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import * as DM from '../src/live/draft-model.mjs';
import {planFacts, planFactIndex} from '../src/live/briefing.mjs';
const read = f => readFileSync(new URL('../src/live/wc/drafting/' + f, import.meta.url), 'utf8'), {planSpent} = DM;
const row = (title, amount, state = 'done', docNo = '모의-1') => ({title, amount, state, docNo, date: '20260901'});

test('지출결의서 합계: 같은 사업의 결재 완료된 것만 더하고, 진행 중은 건수만, 반려는 뺀다', () => {
  const rows = [row('2026년「모의 별빛 사업」물품비 지급', 1000), row('2026년「모의 별빛 사업」성과공유회 홍보물 지급', 500), row('2026년「모의 별빛 사업」강사비 지급', 300, 'progress'), row('2026년「모의 별빛 사업」취소 건', 900, 'other'), row('2026년「모의 달빛 사업」물품비 지급', 7000)];
  const s = planSpent('2026년「모의 별빛 사업」운영계획', rows); assert.deepEqual([s.n, s.sum, s.wait, s.items.length], [2, 1500, 1, 2]);
  assert.equal(planSpent('2026년「모의 별빛 사업」성과공유회 운영계획', rows).sum, 500, '하위 행사는 그 이름까지 맞는 것만');
  assert.equal(planSpent('2026년 모의 별빛 사업 운영계획(변경)', rows).n, 2, '괄호 없는 사업명');
});
test('지출결의서 합계: 가릴 수 없거나 읽지 못한 금액이 있으면 0원이 아니라 null', () => {
  assert.equal(planSpent('2026년 회의 운영계획', [row('회의 물품', 10)]), null); assert.equal(planSpent('2026년「모의 별빛 사업」운영계획', null), null);
  assert.equal(planSpent('2026년「모의 별빛 사업」운영계획', [row('「모의 별빛 사업」물품', NaN)]), null); assert.equal(planSpent('2026년「모의 별빛 사업」운영계획', []).n, 0);
});

// 실제 보고서와 같은 뼈대의 지어낸 HWPX: 제목 칸 표 → 개요 문단 → 예산표(계산식 포함)
const p = s => '<hp:p id="0"><hp:run><hp:t>' + s + '</hp:t></hp:run></hp:p>', tc = s => '<hp:tc><hp:subList>' + s + '</hp:subList></hp:tc>', tbl = rows => '<hp:p><hp:run><hp:tbl>' + rows.map(r => '<hp:tr>' + r.map(c => tc(c.startsWith('<') ? c : p(c))).join('') + '</hp:tr>').join('') + '</hp:tbl><hp:t></hp:t></hp:run></hp:p>';
const SUM = '<hp:p><hp:run><hp:ctrl><hp:fieldBegin type="FORMULA"><hp:parameters><hp:stringParam>=SUM(ABOVE)??9,999,999</hp:stringParam></hp:parameters></hp:fieldBegin></hp:ctrl><hp:t>1,500</hp:t></hp:run></hp:p>';
const xml = ({name = '모의 별빛 사업', won = '금1,500원(금일천오백원)'} = {}) => '<?xml version="1.0"?><hs:sec>' + tbl([[p('2026.『' + name + '』') + p('운영 결과보고')]]) + tbl([['1', '', '사업 목적']]) + p('목적 글') + tbl([['3', '', '사업 개요']]) + p('기    간 : 2026. 7. 1. ~ 9. 1. &lt;총 3회&gt;') + p('장    소 : 모의 회관 외') + p('인    원 : 연 80명(실 40명) ※ 계획 47명 대비 85%') + p('주요내용 : 모의 활동') + p('소요예산 : ' + won) + p('공동운영 : 모의 기관') + tbl([['4', '', '세부 추진결과']]) + p('추진개요') + tbl([['항목', '금액'], ['물품비', '1,000'], ['합 계', SUM]]) + '</hs:sec>';
function hwpx(files, {method = 8, name = '모의 보고서.hwpx'} = {}) {
  const parts = [], dir = []; let at = 0;
  for (const [n, s] of files) { const raw = Buffer.from(s), data = method ? zlib.deflateRawSync(raw) : raw, nm = Buffer.from(n), h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(method, 8); h.writeUInt16LE(nm.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(method, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(at, 42); parts.push(h, nm, data); dir.push(c, nm); at += 30 + nm.length + data.length; }
  const cd = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
  const b = new Blob([Buffer.concat([...parts, cd, e])]); Object.defineProperty(b, 'name', {value: name}); return b;
}
const fileLines = vm.runInNewContext(read('report-file.js') + '\nreportFileLines', {R: DM, DataView, TextDecoder, Response, DecompressionStream, Uint8Array, Error});
const BODY = '  가. 기    간: 2026. 7. 1. ~ 9. 1. <약 2개월>\n  나. 장    소: 모의 회관\n  다. 대    상: 모의 참여자\n  라. 인    원: 연 100명 내외\n  마. 주요내용: 계획한 활동\n  바. 소요예산: 금2,000원(금이천원) [자부담]';

test('보고서 읽기: 압축 여부와 구역 순서에 관계없이 개요 항목과 합계를 읽고 계산식의 숨은 값은 버린다', async () => {
  for (const method of [8, 0]) {
    const o = DM.reportOverview(await fileLines(hwpx([['mimetype', 'application/hwp+zip'], ['Contents/section1.xml', '<hs:sec>' + p('붙임') + '</hs:sec>'], ['Contents/section0.xml', xml()]], {method})));
    assert.deepEqual(o.items.map(x => DM.reportKey(x.label)), ['일시', '장소', '인원', '주요내용', '예산', '공동운영']); assert.equal(o.items[0].value, '2026. 7. 1. ~ 9. 1. <총 3회>'); assert.deepEqual(o.totals, [1500]);
  }
});
test('보고서 읽기: 읽을 수 없는 파일은 까닭을 말한다', async () => {
  await assert.rejects(fileLines(hwpx([], {name: '보고서.hwp'})), /HWPX로 저장/); await assert.rejects(fileLines(hwpx([], {name: '보고서.pdf'})), /HWPX\) 파일만/); await assert.rejects(fileLines(hwpx([['mimetype', 'x']])), /본문을 찾지 못했습니다/);
  await assert.rejects(fileLines(hwpx([['Contents/section0.xml', '\u0001암호문']])), /암호가 걸린/); const b = new Blob(['아무 글']); Object.defineProperty(b, 'name', {value: 'a.hwpx'}); await assert.rejects(fileLines(b), /손상됐거나/);
});
test('개요를 표로 적은 보고서도 읽고, 개요가 없으면 빈 목록이다', () => {
  const o = DM.reportOverview(DM.hwpxLines(p('사업 개요') + tbl([['기 간', '7. 1.', '장 소', '회관'], ['인 원', '연 5명']]))); assert.deepEqual(o.items.map(x => x.value), ['7. 1.', '회관', '연 5명']);
  assert.deepEqual(DM.reportOverview(DM.hwpxLines(p('추진개요') + p('기간: 1일'))).items, []);
});
test('보고서 값 옮기기: 인원·예산은 보고서, 나머지는 계획서 문구, 어림수가 있던 칸은 보고서 값', () => {
  const out = DM.applyReport(BODY, DM.reportOverview(DM.hwpxLines(xml())).items).split('\n');
  assert.equal(out[1], '  나. 장    소: 모의 회관'); assert.equal(out[2], '  다. 대    상: 모의 참여자'); assert.equal(out[3], '  라. 인    원: 연 80명(실 40명)'); assert.equal(out[4], '  마. 주요내용: 계획한 활동'); assert.equal(out[5], '  바. 소요예산: 금1,500원(금일천오백원)'); assert.match(out[6], /공동운영: 모의 기관/); assert.match(out[0], /<총 3회>/);
  assert.equal(DM.applyReport('1. 모의-1호와 관련입니다.\n  가. 일    시: 7. 1.', [{label: '기 간', value: '8. 1.'}]), '1. 모의-1호와 관련입니다.\n  가. 일    시: 7. 1.');
});

function dialog({spent = null, body = BODY} = {}) {
  const el = (o = {}) => ({value: '', dataset: {}, title: '', on: {}, classList: {s: new Set(), add(x) { this.s.add(x); }, remove(x) { this.s.delete(x); }}, addEventListener(k, f) { this.on[k] = f; }, focus() {}, remove() {}, ...o});
  const inputs = Array.from({length: 5}, () => el()), ids = ['#rptTitle', '#rptBody', '#rptStatus', '#rptMeta', '#rptCancel', '#rptApply', '#rptRebuild', '#rptFile', '#rptFileBox', '#rptFrom', '#rptMore'], by = Object.fromEntries(ids.map(k => [k, el()])); let btns = [], reps = [], html = '', note = '', yes = true, go = null;
  let box = '', ticks = []; by['#rptAttachBox'] = {get innerHTML() { return box; }, set innerHTML(v) { box = v; ticks = [...v.matchAll(/data-att="(\d+)"( checked)?/g)].map(m => el({dataset: {att: m[1]}, checked: !!m[2]})); }, querySelectorAll: () => ticks, querySelector: () => null};
  by['#rptFileNote'] = {get innerHTML() { return note; }, set innerHTML(v) { note = v; reps = [...v.matchAll(/data-rep="(\d)"/g)].map(m => el({dataset: {rep: m[1]}})); }, querySelectorAll: () => reps, querySelector: s => (s === '[data-alien]' && note.includes('data-alien') ? (go = el()) : null)};
  const dlg = {isConnected: true, parentElement: {dataset: {}}, querySelectorAll: s => (s === '[data-fact]' ? inputs : s === '[data-bud]' ? btns : []), querySelector: s => by[s] || null};
  const ov = {set innerHTML(v) { html = v; btns = [...v.matchAll(/data-bud="(\w+)"/g)].map(m => el({dataset: {bud: m[1]}})); }, querySelector: () => dlg, addEventListener() {}, removeEventListener() {}};
  const ctx = {S: {}, $: () => ov, esc: x => String(x), R: {...DM, planFacts, planFactIndex}, reportFileLines: fileLines, confirm: () => yes, window: {addEventListener() {}, removeEventListener() {}}, MutationObserver: class { observe() {} disconnect() {} }, closeOverlay() {}};
  const done = vm.runInNewContext(read('result-body.js') + '\n' + read('attach-file.js') + '\n' + read('result-review.js') + '\nreviewResultDraft', ctx)({title: '2026년「모의 별빛 사업」운영계획', docNo: '모의-1', body}, {scope: '', sources: [], suggestions: [], spent}, null);
  const settle = async () => { for (let i = 0; i < 100 && /확인 중…/.test(note); i++) await new Promise(r => setTimeout(r, 5)); };
  return {inputs, by, html, tick: (i, on) => { ticks[i].checked = on; ticks[i].onchange(); }, more: l => { by['#rptMore'].files = l; by['#rptMore'].onchange(); }, drop: async l => { by['#rptFileBox'].ondrop({preventDefault() {}, dataTransfer: {files: l}}); await settle(); }, submit: async () => { by['#rptTitle'].value = '제목'; by['#rptApply'].onclick(); return done; }, note: () => note, text: () => by['#rptBody'].value, btn: k => btns.find(b => b.dataset.bud === k), rep: i => reps.find(b => b.dataset.rep === String(i)), say: v => { yes = v; }, force: async () => { go.onclick(); for (let i = 0; i < 100 && !/확인해 채웠습니다/.test(note); i++) await new Promise(r => setTimeout(r, 5)); }, give: async file => { by['#rptFile'].files = [file]; by['#rptFile'].onchange(); for (let i = 0; i < 100 && /확인 중…/.test(note || '확인 중…'); i++) await new Promise(r => setTimeout(r, 5)); }};
}
const SPENT = {n: 2, sum: 1500, wait: 0, items: [row('물품비', 1000), row('홍보물', 500)]};
test('검토 창: 보고서를 넣으면 본문이 바뀌고, 예산이 합계와 맞는지 알리고, 달라진 값은 골라 넣는다', async () => {
  const x = dialog({spent: SPENT}); assert.match(x.html, /1\. 완성한 결과보고서[\s\S]*2\. 실제 실적/); assert.match(x.text(), /인    원: 연 ○명/);
  await x.give(hwpx([['Contents/section0.xml', xml()]])); assert.match(x.text(), /라\. 인    원: 연 80명\(실 40명\)\n/); assert.match(x.text(), /소요예산: 금1,500원/); assert.doesNotMatch(x.text(), /○|내외/); assert.match(x.note(), /6개 항목을 확인해 채웠습니다\. 예산은 합계와 맞습니다/);
  assert.match(x.text(), /주요내용: 계획한 활동/); x.rep(4).onclick(); assert.match(x.text(), /주요내용: 모의 활동/); assert.equal(x.rep(2), undefined, '※만 뺀 인원은 다른 값으로 치지 않는다');
});
test('검토 창: 예산이 합계표·지출결의서와 다르거나 다른 사업의 보고서면 알리고, 개요가 없으면 지금 값을 지킨다', async () => {
  const x = dialog({spent: SPENT}); await x.give(hwpx([['Contents/section0.xml', xml({name: '전혀 다른 달빛 행사', won: '금1,800원(금일천팔백원)'})]]));
  assert.match(x.note(), /채우지 않았습니다/); await x.force(); assert.match(x.note(), /다른 사업의 보고서일 수/); assert.match(x.note(), /표의 합계\(1,500원\)와 다릅니다/); assert.match(x.note(), /지출결의서 합계 1,500원과 다릅니다/);
  const n = dialog(), was = n.text(); await n.give(hwpx([['Contents/section0.xml', xml({name: '전혀 다른 달빛 행사'})]])); assert.match(n.note(), /채우지 않았습니다/); assert.equal(n.text(), was, '다른 사업의 보고서는 단추를 눌러야만 채운다');
  const y = dialog(), before = y.text(); await y.give(hwpx([['Contents/section0.xml', '<hs:sec>' + p('머리글') + '</hs:sec>']])); assert.match(y.note(), /항목을 찾지 못했습니다/); assert.equal(y.text(), before);
  const z = dialog(); z.by['#rptBody'].value = '직접 쓴 본문'; z.by['#rptBody'].oninput(); z.say(false); z.by['#rptFile'].files = [hwpx([['Contents/section0.xml', xml()]])]; z.by['#rptFile'].onchange(); assert.equal(z.text(), '직접 쓴 본문', '직접 고친 본문은 묻고 바꾼다');
});
test('검토 창: 보고서가 없으면 결재된 지출결의서 합계를 재원 표시와 함께 적을 수 있다', () => {
  const x = dialog({spent: {...SPENT, wait: 1}}); assert.match(x.html, /지출결의서 2건 합계 1,500원으로 적기/); assert.match(x.html, /결재 중 제외 1건/);
  x.btn('spent').onclick(); assert.match(x.text(), /소요예산: 금1,500원\(금일천오백원\) \[자부담\]/); assert.equal(dialog().btn('spent'), undefined);
});
test('글자를 키워도 창이 화면보다 커지지 않는다: 배율마다 --vz를 같은 값으로 두고 창 높이를 붙든다', () => {
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8'), zoomed = [...css.matchAll(/\.wc\[data-fs="\w+"\]\{zoom:([\d.]+)(?:;--vz:([\d.]+))?\}/g)];
  assert.ok(zoomed.length >= 3); for (const [rule, z, vz] of zoomed) assert.equal(vz, z, rule); // vh·vw는 빌드가 --vz로 나눈다(popup-place.test)
  assert.match(css, /\.wc\[data-fs="l"\] \.modal \.dlg,\.wc\[data-fs="xl"\] \.modal \.dlg\{max-height:92vh!important\}/);
});
const other = (name, size = 10) => { const b = new Blob([new Uint8Array(size)]); Object.defineProperty(b, 'name', {value: name}); return b; }, good = (name = '모의 보고서.hwpx') => hwpx([['Contents/section0.xml', xml()]], {name}), names = r => Array.from(r.attach, x => x.name);
test('검토 창: 읽은 보고서와 다른 파일을 붙임으로 함께 넘기고, 체크를 끈 것과 다른 사업으로 멈춘 파일은 뺀다', async () => {
  const a = dialog(); a.more([other('참석 명단.pdf')]); await a.give(good()); assert.match(a.by['#rptAttachBox'].innerHTML, /파일 2개[\s\S]*모의 보고서\.hwpx[\s\S]*확인한 보고서[\s\S]*참석 명단\.pdf/); const r = await a.submit(); assert.deepEqual(names(r), ['모의 보고서.hwpx', '참석 명단.pdf']); assert.equal(r.reportIn, true);
  const b = dialog(); await b.give(good()); b.more([other('참석 명단.pdf')]); b.tick(0, false); const rb = await b.submit(); assert.deepEqual(names(rb), ['참석 명단.pdf']); assert.equal(rb.reportIn, false);
  const c = dialog(); await c.give(good()); await c.give(hwpx([['Contents/section0.xml', xml({name: '전혀 다른 달빛 행사'})]])); assert.deepEqual(names(await c.submit()), [], '앞서 넣은 보고서도 남기지 않는다');
  assert.deepEqual(names(await dialog().submit()), []);
});
test('검토 창: 본문의 붙임 줄은 켜 둔 파일을 따라가고, 직접 고친 본문은 건드리지 않는다', async () => {
  const x = dialog(); await x.give(good('모의 결과보고.hwpx')); x.more([other('모의 결과보고 .pdf')]); assert.match(x.text(), /\n붙임  결과보고서 1부\.  끝\.$/, '같은 보고서의 PDF는 따로 세지 않는다');
  x.more([other('붙임2. 참석_명단.xlsx'), other('빈 폴더', 0)]); assert.match(x.text(), /\n붙임  1\. 결과보고서 1부\.\n      2\. 참석 명단 1부\.  끝\.$/); assert.match(x.by['#rptAttachBox'].innerHTML, /넣지 않았습니다: 빈 폴더/);
  x.tick(2, false); assert.match(x.text(), /\n붙임  결과보고서 1부\.  끝\.$/); x.by['#rptBody'].value = '직접 쓴 본문'; x.by['#rptBody'].oninput(); x.tick(2, true); assert.equal(x.text(), '직접 쓴 본문'); assert.match(x.by['#rptStatus'].textContent, /붙임 줄은 직접/);
});
test('검토 창: 여러 파일을 놓으면 보고서를 가려 읽고 나머지는 붙임으로 둔다. 같은 이름은 한 번만', async () => {
  const x = dialog(); await x.drop([other('참고 자료.hwpx'), good('모의 결과보고.hwpx'), other('사진.zip')]); assert.match(x.text(), /인    원: 연 80명/); x.more([other('사진.zip', 20)]); const r = await x.submit(); assert.deepEqual(names(r), ['모의 결과보고.hwpx', '참고 자료.hwpx', '사진.zip']); assert.equal(r.attach[2].size, 20);
  const p = dialog(); await p.drop([other('모의 결과보고.pdf')]); const rp = await p.submit(); assert.deepEqual(names(rp), ['모의 결과보고.pdf']); assert.equal(rp.reportIn, true); assert.match(p.text(), /붙임  결과보고서 1부\.  끝\.$/);
});
test('붙임 이름: 번호·붙임 머리말은 떼고 날짜로 시작하는 이름은 살린다', () => {
  assert.deepEqual(DM.reportAttachLines([{name: 'a.hwpx', report: true}, {name: '1. 명단.pdf'}, {name: '2026. 12. 21. 사진.zip'}, {name: '별첨 3) 설문.xlsx'}]), ['붙임  1. 결과보고서 1부.', '      2. 명단 1부.', '      3. 2026. 12. 21. 사진 1부.', '      4. 설문 1부.  끝.']);
});
test('기안 초안 칸 높이는 한 곳에서만 정한다(가장 센 규칙이 작은 값으로 덮지 않게)', () => {
  const css = readFileSync(new URL('../src/live/wc.css', import.meta.url), 'utf8'), h = [...css.matchAll(/([^{}]*(?:#rptBody|\.rpt-body-inp)[^{}]*)\{([^}]*)\}/g)].filter(m => /min-height/.test(m[2]));
  assert.equal(h.length, 1); assert.match(h[0][1], /#rptBody/); assert.match(h[0][2], /min-height:clamp\(300px,48vh,600px\)/);
});
