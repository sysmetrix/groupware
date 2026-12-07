// GW 비서 · 주차별 근무시간 엑셀 파일(순수 함수). 브라우저·Node 어디서든 같은 바이트를 만든다(import 금지, 비공개 이름은 whx 접두).
// 서식은 재단 양식 `2.(전략경영실)2026.11.(11월실적).xlsx`(시트 '주당 근무시간')의 글꼴·색·테두리·병합·열 너비·행 높이·틀 고정·합계 수식을 그대로 옮겼다.
// 압축 없이(STORE) 묶은 최소 패키지라 외부 라이브러리가 필요 없다.
const WHX_SHEET = '주당 근무시간';
const whxEsc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const whxT = t => `<is><t xml:space="preserve">${whxEsc(t)}</t></is>`;

// 원본 양식의 서식 번호(s=)를 그대로 유지한다. 0~21번만 쓰며 글꼴 번호만 압축했다(0 Tahoma, 1 Arial, 2 맑은 고딕 10, 3 맑은 고딕 16 굵게, 4 맑은 고딕 10).
const WHX_STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<numFmts count="2"><numFmt numFmtId="178" formatCode="_(* #,##0.0_);_(* \\(#,##0.0\\);_(* &quot;-&quot;_);_(@_)"/><numFmt numFmtId="179" formatCode="mm&quot;월&quot;\\ dd&quot;일&quot;"/></numFmts>'
  + '<fonts count="5"><font><sz val="10"/><color rgb="FF000000"/><name val="Tahoma"/></font><font><sz val="10"/><name val="Arial"/><family val="2"/></font>'
  + '<font><sz val="10"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font><font><b/><sz val="16"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font><font><sz val="10"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font></fonts>'
  + '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>'
  + '<fill><patternFill patternType="solid"><fgColor rgb="FFECF5E7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD8E9CD"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="7"><border><left/><right/><top/><bottom/><diagonal/></border>'
  + '<border><left/><right/><top/><bottom style="hair"><color indexed="64"/></bottom><diagonal/></border>'
  + '<border><left style="hair"><color indexed="64"/></left><right style="hair"><color indexed="64"/></right><top style="hair"><color indexed="64"/></top><bottom/><diagonal/></border>'
  + '<border><left/><right style="hair"><color indexed="64"/></right><top style="hair"><color indexed="64"/></top><bottom style="hair"><color indexed="64"/></bottom><diagonal/></border>'
  + '<border><left style="hair"><color indexed="64"/></left><right style="hair"><color indexed="64"/></right><top style="hair"><color indexed="64"/></top><bottom style="hair"><color indexed="64"/></bottom><diagonal/></border>'
  + '<border><left style="hair"><color indexed="64"/></left><right style="hair"><color indexed="64"/></right><top/><bottom style="hair"><color indexed="64"/></bottom><diagonal/></border>'
  + '<border><left style="hair"><color indexed="64"/></left><right style="hair"><color indexed="64"/></right><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="22">' + [
    [0, 0, 0, 0, 0, 0, ' vertical="center"'],
    [0, 1, 0, 0, 1, 0, ''],
    [0, 2, 0, 0, 1, 1, ' horizontal="center" vertical="center"'],
    [49, 4, 0, 0, 1, 1, ' horizontal="left" vertical="center"'],
    [0, 4, 0, 0, 1, 1, ' horizontal="center" vertical="center"'],
    [49, 2, 0, 0, 1, 1, ' horizontal="left" vertical="center"'],
    [0, 2, 2, 0, 1, 1, ' horizontal="center" vertical="center"'],
    [0, 4, 3, 4, 1, 1, ' horizontal="center" vertical="center"'],
    [178, 4, 4, 4, 1, 1, ' horizontal="right" vertical="center"'],
    [0, 4, 0, 4, 0, 1, ' horizontal="center" vertical="center"'],
    [0, 4, 0, 4, 1, 1, ' horizontal="center" vertical="center"'],
    [179, 4, 0, 4, 1, 1, ' horizontal="center" vertical="center"'],
    [0, 4, 0, 2, 1, 1, ' horizontal="center" vertical="center"'],
    [0, 4, 0, 6, 1, 1, ' horizontal="center" vertical="center"'],
    [0, 4, 0, 5, 1, 1, ' horizontal="center" vertical="center"'],
    [0, 3, 0, 1, 1, 1, ' horizontal="center" vertical="center"'],
    [0, 2, 0, 2, 1, 1, ' horizontal="center" vertical="center"'],
    [0, 2, 0, 5, 1, 1, ' horizontal="center" vertical="center"'],
    [0, 2, 3, 3, 0, 1, ' horizontal="center" vertical="center" wrapText="1" shrinkToFit="1"'],
    [0, 2, 3, 3, 1, 1, ' horizontal="center" vertical="center" wrapText="1" shrinkToFit="1"'],
    [0, 2, 3, 4, 1, 1, ' horizontal="center" vertical="center" wrapText="1" shrinkToFit="1"'],
    [0, 2, 4, 4, 1, 1, ' horizontal="center" vertical="center" wrapText="1" shrinkToFit="1"'],
  ].map(([nf, f, fi, b, x, al, a]) => `<xf numFmtId="${nf}" fontId="${f}" fillId="${fi}" borderId="${b}" xfId="${x}" applyFont="1"${fi ? ' applyFill="1"' : ''}${b ? ' applyBorder="1"' : ''}${nf ? ' applyNumberFormat="1"' : ''} applyAlignment="1"><alignment${a}/></xf>`).join('')
  + '</cellXfs><cellStyles count="2"><cellStyle name="표준" xfId="0" builtinId="0"/><cellStyle name="표준 2" xfId="1"/></cellStyles></styleSheet>';

const WHX_HEAD = ['이름', '주차', '해당일', '소정근로시간(정상근무)', '초과근무          (시간)', '당직                 (시간)', '휴일근무              (시간)', '기타(프리데이 대체근무 등)', '근무시간           계'];
const WHX_HEAD_S = [16, 16, 16, 18, 19, 19, 20, 20, 21];
const whxB = s => `<c r="${s[0]}" s="${s[1]}"/>`;

function whxSheet(result, name) {
  const weeks = (result && result.weeks) || [];
  const rows = [];
  rows.push(`<row r="1" ht="35.25" customHeight="1"><c r="A1" s="15" t="inlineStr">${whxT('주당근로시간')}</c>${'BCDEFGHI'.split('').map(c => whxB([c + 1, 15])).join('')}<c r="J1" s="2"/></row>`);
  rows.push(`<row r="2" ht="30.75" customHeight="1">${WHX_HEAD.map((h, i) => `<c r="${'ABCDEFGHI'[i]}2" s="${WHX_HEAD_S[i]}" t="inlineStr">${whxT(h)}</c>`).join('')}<c r="J2" s="1"/></row>`);
  rows.push(`<row r="3" ht="30.75" customHeight="1">${WHX_HEAD_S.map((s, i) => s === 16 ? 17 : s).map((s, i) => whxB([`${'ABCDEFGHI'[i]}3`, s])).join('')}<c r="J3" s="1"/></row>`);
  for (let i = 0; i < 5; i++) {
    const r = 4 + i, w = weeks[i];
    const num = (col, v) => (v ? `<c r="${col}${r}" s="7"><v>${v}</v></c>` : `<c r="${col}${r}" s="7"/>`);
    rows.push(`<row r="${r}" s="4" customFormat="1" ht="20.25" customHeight="1">`
      + (i === 0 ? `<c r="A4" s="12" t="inlineStr">${whxT(name)}</c>` : `<c r="A${r}" s="${i === 4 ? 14 : 13}"/>`)
      + `<c r="B${r}" s="9" t="inlineStr">${whxT(`${i + 1}주차`)}</c>`
      + (w ? `<c r="C${r}" s="${i % 2 ? 11 : 10}" t="inlineStr">${whxT(w.range)}</c>` : `<c r="C${r}" s="11"/>`)
      + (w ? num('D', w.normal) + num('E', w.ot) + num('F', w.duty) + num('G', w.hol) + num('H', w.etc) : 'DEFGH'.split('').map(c => num(c, 0)).join(''))
      + `<c r="I${r}" s="8"><f>SUM(D${r}:H${r})</f><v>${w ? w.total : 0}</v></c><c r="J${r}" s="3"/></row>`);
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><tabColor rgb="FFE2EFDA"/></sheetPr><dimension ref="A1:J8"/>'
    + '<sheetViews><sheetView tabSelected="1" zoomScale="85" zoomScaleNormal="85" workbookViewId="0"><pane xSplit="1" ySplit="3" topLeftCell="B4" activePane="bottomRight" state="frozen"/><selection pane="topRight" activeCell="B1" sqref="B1"/><selection pane="bottomLeft" activeCell="A4" sqref="A4"/><selection pane="bottomRight" activeCell="B4" sqref="B4"/></sheetView></sheetViews>'
    + '<sheetFormatPr defaultColWidth="9.109375" defaultRowHeight="21" customHeight="1"/>'
    + '<cols><col min="1" max="1" width="15.6640625" style="2" customWidth="1"/><col min="2" max="3" width="14.88671875" style="2" customWidth="1"/><col min="4" max="9" width="13" style="6" customWidth="1"/><col min="10" max="10" width="9.109375" style="5"/><col min="11" max="16384" width="9.109375" style="2"/></cols>'
    + `<sheetData>${rows.join('')}</sheetData><autoFilter ref="A2:I8"/>`
    + `<mergeCells count="11"><mergeCell ref="A1:I1"/>${'ABCDEFGHI'.split('').map(c => `<mergeCell ref="${c}2:${c}3"/>`).join('')}<mergeCell ref="A4:A8"/></mergeCells>`
    + '<pageMargins left="0.75" right="0.75" top="1" bottom="1" header="0.5" footer="0.5"/><pageSetup scale="46" orientation="portrait" horizontalDpi="300" verticalDpi="300"/></worksheet>';
}

let whxCrcT = null;
function whxCrc(b) {
  if (!whxCrcT) { whxCrcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; whxCrcT[n] = c >>> 0; } }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) c = whxCrcT[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
/** 파일 묶음([경로, 글자])을 압축 없는 ZIP으로. 한글 HWPX·다른 엑셀 내보내기(doc-export.mjs)도 쓴다. 순서를 지킨다(HWPX는 mimetype이 맨 앞). */
export function workHoursZip(files) { return whxZip(files); }
function whxZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const [path, text] of files) {
    const nm = enc.encode(path), data = enc.encode(text), crc = whxCrc(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x5A21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x5A21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + data.length;
  }
  const cdLen = central.reduce((s, x) => s + x.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdLen, true); end.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)], out = new Uint8Array(off + cdLen + 22);
  let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}

/** 주차별 근무시간 결과(workHoursMonth)를 재단 양식 엑셀(.xlsx) 바이트로 만든다. */
export function workHoursXlsx(result, {name = ''} = {}) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = 'http://schemas.openxmlformats.org/';
  return whxZip([
    ['[Content_Types].xml', `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><bookViews><workbookView xWindow="3036" yWindow="3036" windowWidth="34560" windowHeight="18600"/></bookViews><sheets><sheet name="${WHX_SHEET}" sheetId="5" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${WHX_SHEET}'!$A$2:$I$8</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', WHX_STYLES],
    ['xl/worksheets/sheet1.xml', whxSheet(result, name)],
  ]);
}

/** 파일 이름: 2.(전략경영실)2026.11.(11월실적).xlsx */
export function workHoursXlsxName({month = '', dept = ''} = {}) {
  const y = String(month).slice(0, 4), m = Number(String(month).slice(4, 6));
  return `2.(${String(dept || '').replace(/[\\/:*?"<>|]/g, '') || '부서'})${y}.${m}.(${m}월실적).xlsx`;
}
