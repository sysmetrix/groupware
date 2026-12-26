import test from 'node:test';
import assert from 'node:assert/strict';
import {payTableBase, payTableXml, payWhenLines} from '../src/live/draft-table.mjs';

// 지어낸 값으로 만든 작은 HWPML. 열 너비는 pt.
const cell = (r, c, text, {w = 80, cs = 1, rs = 1, h = 2000} = {}) => `<CELL ColAddr="${c}" RowAddr="${r}" ColSpan="${cs}" RowSpan="${rs}" Width="${w * 100}" Height="${h * rs}" BorderFill="${c + 3}"><CELLMARGIN Left="500" Right="500" Top="141" Bottom="141"/><PARALIST VertAlign="Center"><P ParaShape="7" Style="0"><TEXT CharShape="2"><CHAR>${text}</CHAR></TEXT></P></PARALIST></CELL>`;
const doc = rows => `<?xml version="1.0" encoding="UTF-16"?>
<HWPML><HEAD SecCnt="1"><CHARSHAPE Height="1100" Id="2"><CHARSPACING Hangul="0"/></CHARSHAPE></HEAD><BODY><SECTION Id="0"><P ParaShape="0" Style="0"><TEXT CharShape="0"><CHAR>  나. 지급계획 산출 옛글</CHAR></TEXT></P><P ParaShape="5" Style="0"><TEXT CharShape="9"><TABLE RowCount="${rows.length}" ColCount="6"><SHAPEOBJECT><SIZE Width="45900" Height="9999"/></SHAPEOBJECT>${rows.map(r => '<ROW>' + r.join('') + '</ROW>').join('')}</TABLE><CHAR/></TEXT></P></SECTION></BODY><TAIL><SCRIPTCODE/></TAIL></HWPML>`;
const NOTE = doc([[cell(0, 0, '(단위: 원)', {cs: 6, w: 459})], [cell(1, 0, '일시', {w: 84}), cell(1, 1, '장소'), cell(1, 2, '대상 및 인원'), cell(1, 3, '산출내역', {cs: 2, w: 172}), cell(1, 5, '비고', {w: 50})],
  [cell(2, 0, '옛일시', {w: 84, rs: 2}), cell(2, 1, '옛장소', {rs: 2}), cell(2, 2, '옛인원', {rs: 2}), cell(2, 3, '777×1회 ='), cell(2, 4, '777'), cell(2, 5, '옛비고', {w: 50})], [cell(3, 3, '888×1회 ='), cell(3, 4, '888'), cell(3, 5, '옛비고2', {w: 50})],
  [cell(4, 0, '합계', {w: 84}), cell(4, 1, '※옛설명', {cs: 3, w: 266}), cell(4, 4, '1,665'), cell(4, 5, '-', {w: 50})]]);
const AMT = doc([[cell(0, 0, '기간', {w: 95}), cell(0, 1, '장소'), cell(0, 2, '대상 및 인원'), cell(0, 3, '산출내역', {w: 155}), cell(0, 4, '금액')], [cell(1, 0, '옛일시', {w: 95}), cell(1, 1, '옛장소'), cell(1, 2, '옛인원'), cell(1, 3, '예시물품 등 777×1회 =', {w: 155}), cell(1, 4, '777')], [cell(2, 0, '합계', {w: 95}), cell(2, 1, '', {cs: 3}), cell(2, 4, '777')]]);
const balanced = x => { const st = []; for (const m of x.replace(/^<\?[^>]*\?>/, '').matchAll(/<(\/?)([A-Z]+)\b[^>]*?(\/?)>/g)) { if (m[3]) continue; if (!m[1]) st.push(m[2]); else assert.equal(st.pop(), m[2]); } assert.deepEqual(st, []); };
const cells = x => [...x.matchAll(/(<CELL\b[^>]*>)([\s\S]*?)<\/CELL>/g)].map(m => { const g = k => +m[1].match(new RegExp('\\b' + k + '="(\\d+)"'))[1]; return {r: g('RowAddr'), c: g('ColAddr'), rs: g('RowSpan'), h: g('Height'), t: m[2].replace(/<LINEBREAK\/>/g, '|').replace(/<[^>]*>/g, '')}; });
const R1 = {when: '26. 12. 21.(월) 10:00 ~ 11:30', place: '예시홀 <1층> & 로비', who: '30명', unit: '100,000', count: '1', note: '예시물품'};

test('틀 표의 모양은 두고 글자만 바꾸며 옛 값은 남기지 않는다', () => {
  const r = payTableXml(NOTE, [R1, {unit: 2000, count: '20명×2회', note: '다과'}]); balanced(r.xml); assert.equal(r.total, 180000); assert.equal(r.rows, 2);
  assert.doesNotMatch(r.xml, /옛|777|888|1,665/); assert.match(r.xml, /<HEAD SecCnt="1">/); assert.match(r.xml, /<TAIL><SCRIPTCODE\/><\/TAIL>/); assert.match(r.xml, /<SECTION Id="0"><P ParaShape="5" Style="0"><TEXT CharShape="9"><TABLE RowCount="5"/); assert.match(r.xml, /<SIZE Width="45900" Height="10000"/);
  const c = cells(r.xml); assert.deepEqual(c.filter(x => x.r === 2).map(x => [x.c, x.rs, x.t]), [[0, 2, '26.|12. 21.(월)|10:00 ~ 11:30'], [1, 2, '예시홀 &lt;1층&gt; &amp; 로비'], [2, 2, '30명'], [3, 1, '100,000×1회 ='], [4, 1, '100,000'], [5, 1, '예시물품']]);
  assert.deepEqual(c.filter(x => x.r === 3).map(x => [x.c, x.t]), [[3, '2,000×20명×2회 ='], [4, '80,000'], [5, '다과']]); assert.deepEqual(c.filter(x => x.r === 4).map(x => x.t), ['합계', '', '180,000', '-']); assert.equal(c.find(x => x.r === 2 && x.c === 0).h, 4000);
});
test('금액 열이 따로 있으면 비고를 식 앞에 붙이고, 단위 줄이 없어도 된다', () => {
  assert.deepEqual(payTableBase(AMT), {cols: 'amount', note: '예시물품 등', head: '기간'}); assert.deepEqual(payTableBase(NOTE), {cols: 'note', note: '옛비고', head: '일시'});
  const c = cells(payTableXml(AMT, [{...R1, note: '예시물품 등'}, {...R1, when: '26. 12. 22.(화)'}]).xml); assert.equal(c.find(x => x.r === 1 && x.c === 3).t, '예시물품 등 100,000×1회 ='); assert.equal(c.find(x => x.r === 1 && x.c === 0).t, '26. 12. 21.(월)|10:00 ~ 11:30');
  assert.deepEqual(c.filter(x => x.r === 2).map(x => x.c), [0, 3, 4], '장소와 인원이 같으면 합친다'); assert.equal(c.find(x => x.r === 3 && x.c === 4).t, '200,000');
});
test('일시 줄 나눔: 낱말과 날짜를 자르지 않고 글자는 그대로다', () => {
  const v = (s, w) => { const o = payWhenLines(s, w); assert.equal(o.replace(/\s/g, ''), s.replace(/\s/g, '')); return o.split('\v'); };
  assert.deepEqual(v('7. 21.(화) 09:30~12:00', 156), ['7. 21.(화) 09:30~12:00']); assert.deepEqual(v('11. 22.(일) 14:00~18:00', 84.8), ['11. 22.(일)', '14:00~18:00']);
  assert.deepEqual(v('2026. 8. 4.(화) ~ 11. 19.(목) <총 3회>', 73.5), ['2026.', '8. 4.(화) ~', '11. 19.(목)', '<총 3회>']); assert.deepEqual(v('26. 7. 27.(월) ~ 2027. 2. 13.(토)', 96), ['26. 7. 27.(월) ~', '2027. 2. 13.(토)']); assert.deepEqual(v('12. 3.(목) 10:00 ~ 11:30', 65), ['12. 3.(목)', '10:00~11:30'], '좁으면 물결표 옆 빈칸만 뺀다');
});
test('알아볼 수 없는 표는 null', () => {
  assert.equal(payTableXml('', [R1]), null); assert.equal(payTableBase(NOTE.replace('>비고<', '>모르는 열<')), null); assert.equal(payTableXml(NOTE, []), null); assert.equal(payTableXml(NOTE.replace('>합계<', '>끝<'), [R1]), null);
});
