import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {docExportXlsx, docExportHwpx} from '../src/live/doc-export.mjs';

// 압축 없는 ZIP을 읽어 [경로, 글자] 목록으로(시험용)
function unzip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = [];
  let p = 0;
  while (dv.getUint32(p, true) === 0x04034b50) {
    const n = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 30, p + 30 + nl)), data = bytes.subarray(p + 30 + nl + xl, p + 30 + nl + xl + n);
    out.push([name, new TextDecoder().decode(data)]); p += 30 + nl + xl + n;
  }
  return out;
}
const T = {title: '2026년 연차·휴가 사용 내역 (홍길동)', sub: ['받은 연차 15일', '3건'], head: ['날짜', '구분', '제목'], widths: [12, 10, 30], center: [0, 1], sheet: '연차 사용 내역', rows: [['2026-12-07', '외출', '<사유> & "따옴표"'], ['2026-11-30', '연차', '줄\n바꿈']]}; // 지어낸 자료

test('엑셀: 제목·부제·머리글·본문, 특수문자 이스케이프, 머리글 고정과 필터', () => {
  const f = Object.fromEntries(unzip(docExportXlsx(T)));
  assert.deepEqual(Object.keys(f).sort(), ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
  const ws = f['xl/worksheets/sheet1.xml'];
  assert.match(ws, /<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">2026년 연차·휴가 사용 내역 \(홍길동\)<\/t>/);
  assert.match(ws, /<c r="C4" s="3"[^>]*><is><t xml:space="preserve">제목<\/t>/);
  assert.match(ws, /&lt;사유&gt; &amp; &quot;따옴표&quot;/);
  assert.match(ws, /<c r="A5" s="5"/); assert.match(ws, /<c r="C5" s="4"/); // 가운데 맞춤 열
  assert.match(ws, /<pane ySplit="4" topLeftCell="A5"/); assert.match(ws, /<autoFilter ref="A4:C6"\/>/);
  assert.match(f['xl/workbook.xml'], /<sheet name="연차 사용 내역"/);
});

test('한글(hwpx): mimetype이 맨 앞, 표 머리글 반복, 줄바꿈은 문단, 특수문자 이스케이프', () => {
  const list = unzip(docExportHwpx(T));
  assert.equal(list[0][0], 'mimetype'); assert.equal(list[0][1], 'application/hwp+zip');
  const f = Object.fromEntries(list);
  for (const k of ['version.xml', 'META-INF/container.xml', 'Contents/content.hpf', 'Contents/header.xml', 'Contents/section0.xml', 'settings.xml']) assert.ok(f[k], k);
  const sec = f['Contents/section0.xml'];
  assert.match(sec, /repeatHeader="1" rowCnt="3" colCnt="3"/);
  assert.match(sec, /&lt;사유&gt; &amp; &quot;따옴표&quot;/);
  assert.match(sec, /<hp:t>줄<\/hp:t><\/hp:run><\/hp:p><hp:p [^>]*><hp:run charPrIDRef="0"><hp:t>바꿈<\/hp:t>/);
  const widths = [...sec.matchAll(/<hp:cellAddr colAddr="(\d)" rowAddr="0"\/><hp:cellSpan colSpan="1" rowSpan="1"\/><hp:cellSz width="(\d+)"/g)].map(m => +m[2]);
  assert.equal(widths.reduce((s, x) => s + x, 0), 59528 - 4252 * 2); // 쪽 너비에 꼭 맞음
  assert.match(f['Contents/header.xml'], /<hh:charProperties itemCnt="4">/);
});
