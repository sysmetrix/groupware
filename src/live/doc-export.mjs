// GW 비서 · 표를 엑셀(.xlsx)·한글(.hwpx) 파일로 만드는 순수 함수. 브라우저·Node 어디서든 같은 바이트를 만든다.
// briefing.mjs 뒤에 이어 붙어 한 범위로 번들된다(같은 폴더 이름 import만, 비공개 이름은 dx 접두, 내보내기 이름은 docExportXxx).
// 압축 없이(STORE) 묶는다. HWPX는 한컴 OWPML 최소 구성(mimetype 맨 앞, header·section0)이고 한글 2024에서 열어 확인했다.
import {workHoursZip} from './work-hours-xlsx.mjs';

const dxEsc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const dxCol = i => (i >= 26 ? dxCol(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

/**
 * @typedef {{title:string, sub?:string[], head:string[], rows:Array<Array<string|number>>, widths?:number[], sheet?:string}} DocTable
 * widths: 열 너비 비율(엑셀 글자 수 기준). 한글 표는 같은 비율로 쪽 너비에 맞춘다. center: 가운데 맞출 열 번호.
 */

/** 표 한 장짜리 엑셀. 제목·부제 줄 아래 머리글(굵게·회색 바탕·테두리)과 본문(테두리), 머리글 줄 고정·자동 필터. links:[{row,col,url}]로 셀 하이퍼링크 지원. */
const dxSheetXml = ({title = '', sub = [], head = [], rows = [], widths = [], center = [], num = [], dec = [], bold = [], landscape = false, links = []} = {}) => {
  const n = Math.max(1, head.length), last = dxCol(n - 1), top = 2 + sub.length;
  const linkMap = new Map(), linkRels = [];
  for (const lk of Array.isArray(links) ? links : []) {
    const ri = Number(lk && lk.row), ci = Number(lk && lk.col), u = String((lk && lk.url) || '').trim();
    if (!Number.isInteger(ri) || ri < 0 || ri >= rows.length || !Number.isInteger(ci) || ci < 0 || ci >= n || !u || /[\s\u0000-\u001f\u007f\ufffe\uffff]/.test(u)) continue;
    let parsedUrl;
    try { parsedUrl = new URL(u); } catch { continue; }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') continue;
    const key = `${ri}:${ci}`;
    if (linkMap.has(key)) continue;
    const id = `rId${linkRels.length + 1}`;
    linkRels.push({id, ref: `${dxCol(ci)}${top + 1 + ri}`, url: parsedUrl.href});
    linkMap.set(key, id);
  }
  const cell = (r, c, v, s) => typeof v === 'number' && Number.isFinite(v) ? `<c r="${dxCol(c)}${r}" s="${s}"><v>${v}</v></c>` : `<c r="${dxCol(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${dxEsc(v)}</t></is></c>`;
  const xs = [`<row r="1" ht="26" customHeight="1">${cell(1, 0, title, 1)}</row>`];
  sub.forEach((t, i) => xs.push(`<row r="${2 + i}">${cell(2 + i, 0, t, 2)}</row>`));
  xs.push(`<row r="${top}" ht="22" customHeight="1">${head.map((h, c) => cell(top, c, h, 3)).join('')}</row>`);
  rows.forEach((row, i) => xs.push(`<row r="${top + 1 + i}">${head.map((_, c) => cell(top + 1 + i, c, row[c] ?? '', linkMap.has(`${i}:${c}`) ? 11 : num.includes(c) || dec.includes(c) ? (dec.includes(c) ? 7 : 6) + (bold.includes(i) ? 3 : 0) : bold.includes(i) ? 8 : center.includes(c) ? 5 : 4)).join('')}</row>`));
  const cols = head.map((_, c) => `<col min="${c + 1}" max="${c + 1}" width="${Number(widths[c]) || 14}" customWidth="1"/>`).join('');
  const end = top + Math.max(1, rows.length);
  const hlXml = linkRels.length ? `<hyperlinks>${linkRels.map(r => `<hyperlink ref="${r.ref}" r:id="${r.id}"/>`).join('')}</hyperlinks>` : '';
  const relsXml = linkRels.length ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${linkRels.map(r => `<Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${dxEsc(r.url)}" TargetMode="External"/>`).join('')}</Relationships>` : '';
  const ws = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${landscape ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}<sheetViews><sheetView workbookViewId="0"><pane ySplit="${top}" topLeftCell="A${top + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${cols}</cols><sheetData>${xs.join('')}</sheetData>${rows.length ? `<autoFilter ref="A${top}:${last}${end}"/>` : ''}<mergeCells count="${1 + sub.length}"><mergeCell ref="A1:${last}1"/>${sub.map((_, i) => `<mergeCell ref="A${2 + i}:${last}${2 + i}"/>`).join('')}</mergeCells>${hlXml}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${landscape ? 'landscape' : 'portrait'}" fitToHeight="0"/></worksheet>`;
  return {ws, top, last, end, hasRows: rows.length > 0, relsXml};
};
const dxStylesXml = () => {
  const font = (b, sz, color, u = false) => `<font>${b ? '<b/>' : ''}${u ? '<u/>' : ''}<sz val="${sz}"/>${color ? `<color rgb="${color}"/>` : ''}<name val="맑은 고딕"/><family val="3"/><charset val="129"/></font>`;
  const line = '<left style="thin"><color rgb="FFB7BEC8"/></left><right style="thin"><color rgb="FFB7BEC8"/></right><top style="thin"><color rgb="FFB7BEC8"/></top><bottom style="thin"><color rgb="FFB7BEC8"/></bottom><diagonal/>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="5">${font(false, 10)}${font(true, 14)}${font(false, 9, 'FF555E6B')}${font(true, 10)}${font(false, 10, 'FF1155CC', true)}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EDF3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${line}</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="12"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf><xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="3" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf><xf numFmtId="4" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="표준" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
};
/** 여러 시트가 든 엑셀(.xlsx). 보고서 요약·세부 목록·예산 집행을 한 파일로 내보낸다. */
export function docExportXlsxSheets(sheets = []) {
  const list = (Array.isArray(sheets) && sheets.length ? sheets : [{name: '목록', head: ['내용'], rows: []}]).map((s, i) => {
    const raw = String(s.name || s.sheet || `시트${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
    return {name: dxEsc(raw), formulaName: dxEsc(raw.replace(/'/g, "''")), built: dxSheetXml(s), idx: i + 1};
  });
  const overrides = list.map(s => `<Override PartName="/xl/worksheets/sheet${s.idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const sheetTags = list.map(s => `<sheet name="${s.name}" sheetId="${s.idx}" r:id="rId${s.idx}"/>`).join('');
  const defs = list.filter(s => s.built.hasRows).map(s => `<definedName name="_xlnm._FilterDatabase" localSheetId="${s.idx - 1}" hidden="1">'${s.formulaName}'!$A$${s.built.top}:$${s.built.last}$${s.built.end}</definedName>`).join('');
  const rels = list.map(s => `<Relationship Id="rId${s.idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.idx}.xml"/>`).join('') + `<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
  return workHoursZip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetTags}</sheets>${defs ? `<definedNames>${defs}</definedNames>` : ''}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`],
    ...list.map(s => [`xl/worksheets/sheet${s.idx}.xml`, s.built.ws]),
    ...list.filter(s => s.built.relsXml).map(s => [`xl/worksheets/_rels/sheet${s.idx}.xml.rels`, s.built.relsXml]),
    ['xl/styles.xml', dxStylesXml()],
  ]);
}
export function docExportXlsx(opt = {}) { return docExportXlsxSheets([{...opt, name: opt.sheet || '목록'}]); }

// ----- 한글(HWPX) -----
const DX_NS = 'xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/"';
const DX_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';
// 글자 모양: 0 본문 10pt, 1 굵게 10pt(머리글), 2 제목 15pt 굵게, 3 부제 9pt 회색, 4 대항목(□) 12pt 굵게, 5 중항목(○) 11pt 굵게
const dxChar = (id, h, bold, color = '#000000') => `<hh:charPr id="${id}" height="${h}" textColor="${color}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1"><hh:fontRef hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/><hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/><hh:spacing hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/><hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/><hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>${bold ? '<hh:bold/>' : ''}<hh:underline type="NONE" shape="SOLID" color="#000000"/><hh:strikeout shape="NONE" color="#000000"/><hh:outline type="NONE"/><hh:shadow type="NONE" color="#B2B2B2" offsetX="10" offsetY="10"/></hh:charPr>`;
// 문단 모양: 0 양쪽, 1 가운데, 2 왼쪽(표 칸), 3 중항목(왼쪽 800), 4 소항목(왼쪽 1800)
const dxPara = (id, align, line, next = 0, left = 0) => `<hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0"><hh:align horizontal="${align}" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/><hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/><hh:autoSpacing eAsianEng="0" eAsianNum="0"/><hh:margin><hc:intent value="0" unit="HWPUNIT"/><hc:left value="${left}" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="0" unit="HWPUNIT"/><hc:next value="${next}" unit="HWPUNIT"/></hh:margin><hh:lineSpacing type="PERCENT" value="${line}" unit="HWPUNIT"/><hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/></hh:paraPr>`;
const dxBorder = (id, solid, fill) => `<hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>${['left', 'right', 'top', 'bottom'].map(k => `<hh:${k}Border type="${solid ? 'SOLID' : 'NONE'}" width="0.12 mm" color="#8A929C"/>`).join('')}<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>${fill ? `<hc:fillBrush><hc:winBrush faceColor="${fill}" hatchColor="#000000" alpha="0"/></hc:fillBrush>` : ''}</hh:borderFill>`;
function dxHeader(rich = false) {
  const langs = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];
  const faces = langs.map(l => `<hh:fontface lang="${l}" fontCnt="1"><hh:font id="0" face="맑은 고딕" type="TTF" isEmbedded="0"><hh:typeInfo familyType="FCAT_GOTHIC" weight="5" proportion="3" contrast="2" strokeVariation="0" armStyle="0" letterform="2" midline="0" xHeight="4"/></hh:font></hh:fontface>`).join('');
  const chars = rich
    ? `<hh:charProperties itemCnt="6">${dxChar(0, 1000)}${dxChar(1, 1000, true)}${dxChar(2, 1500, true)}${dxChar(3, 900, false, '#555E6B')}${dxChar(4, 1200, true)}${dxChar(5, 1100, true)}</hh:charProperties>`
    : `<hh:charProperties itemCnt="4">${dxChar(0, 1000)}${dxChar(1, 1000, true)}${dxChar(2, 1500, true)}${dxChar(3, 900, false, '#555E6B')}</hh:charProperties>`;
  const paras = rich
    ? `<hh:paraProperties itemCnt="5">${dxPara(0, 'JUSTIFY', 160, 300)}${dxPara(1, 'CENTER', 130)}${dxPara(2, 'LEFT', 130)}${dxPara(3, 'LEFT', 155, 200, 800)}${dxPara(4, 'LEFT', 150, 140, 1800)}</hh:paraProperties>`
    : `<hh:paraProperties itemCnt="3">${dxPara(0, 'JUSTIFY', 160, 300)}${dxPara(1, 'CENTER', 130)}${dxPara(2, 'LEFT', 130)}</hh:paraProperties>`;
  return `${DX_XML}<hh:head ${DX_NS} version="1.5" secCnt="1"><hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/><hh:refList><hh:fontfaces itemCnt="7">${faces}</hh:fontfaces><hh:borderFills itemCnt="3">${dxBorder(1, false)}${dxBorder(2, true)}${dxBorder(3, true, '#E8EDF3')}</hh:borderFills>${chars}<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>${paras}<hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles></hh:refList><hh:compatibleDocument targetProgram="HWP201X"><hh:layoutCompatibility/></hh:compatibleDocument><hh:docOption><hh:linkinfo path="" pageInherit="0" footnoteInherit="0"/></hh:docOption><hh:trackchageConfig flags="56"/></hh:head>`;
}
const DX_PAGE_W = 59528, DX_MARGIN = 4252, DX_TEXT_W = DX_PAGE_W - DX_MARGIN * 2; // A4 세로, 좌우 15mm
const DX_SEC = `<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="0" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0"><hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/><hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/><hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/><hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/><hp:pagePr landscape="WIDELY" width="${DX_PAGE_W}" height="84188" gutterType="LEFT_ONLY"><hp:margin header="2835" footer="2835" gutter="0" left="${DX_MARGIN}" right="${DX_MARGIN}" top="4252" bottom="4252"/></hp:pagePr><hp:footNotePr><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="EACH_COLUMN" beneathText="0"/></hp:footNotePr><hp:endNotePr><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="END_OF_DOCUMENT" beneathText="0"/></hp:endNotePr><hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill></hp:secPr><hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl>`;
const dxP = (text, {para = 0, char = 0, first = ''} = {}) => `<hp:p id="0" paraPrIDRef="${para}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${char}">${first}${text === '' ? '' : `<hp:t>${dxEsc(text)}</hp:t>`}</hp:run></hp:p>`;
function dxTableXml({head = [], rows = [], widths = [], center = []}, id = 1) {
  const n = Math.max(1, head.length), wsum = head.reduce((s, _, i) => s + (Number(widths[i]) || 14), 0);
  const cw = head.map((_, i) => Math.floor(DX_TEXT_W * (Number(widths[i]) || 14) / wsum));
  cw[n - 1] += DX_TEXT_W - cw.reduce((s, x) => s + x, 0);
  const H = 1600, all = [head, ...rows];
  const tc = (v, r, c) => `<hp:tc name="" header="${r === 0 ? 1 : 0}" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${r === 0 ? 3 : 2}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${String(v ?? '').split('\n').map(line => dxP(line, {para: r === 0 || center.includes(c) ? 1 : 2, char: r === 0 ? 1 : 0})).join('')}</hp:subList><hp:cellAddr colAddr="${c}" rowAddr="${r}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${cw[c]}" height="${H}"/><hp:cellMargin left="200" right="200" top="141" bottom="141"/></hp:tc>`;
  return `<hp:tbl id="${id}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${all.length}" colCnt="${n}" cellSpacing="0" borderFillIDRef="2" noAdjust="0"><hp:sz width="${DX_TEXT_W}" widthRelTo="ABSOLUTE" height="${H * all.length}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="283" right="283" top="141" bottom="141"/>${all.map((row, r) => `<hp:tr>${head.map((_, c) => tc(row[c], r, c)).join('')}</hp:tr>`).join('')}</hp:tbl>`;
}
function dxPackageHwpx(title, body, rich = false) {
  const sec = `${DX_XML}<hs:sec ${DX_NS}>${body}</hs:sec>`;
  const hpf = `${DX_XML}<opf:package ${DX_NS} version="" unique-identifier="" id=""><opf:metadata><opf:title>${dxEsc(title)}</opf:title><opf:language>ko</opf:language><opf:meta name="creator" content="text">GW 비서</opf:meta></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`;
  return workHoursZip([
    ['mimetype', 'application/hwp+zip'],
    ['version.xml', `${DX_XML}<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.5" application="Hancom Office Hangul" appVersion="13, 0, 0, 0 WIN32LEWindows_10"/>`],
    ['META-INF/container.xml', `${DX_XML}<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/></ocf:rootfiles></ocf:container>`],
    ['META-INF/manifest.xml', `${DX_XML}<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>`],
    ['Contents/content.hpf', hpf],
    ['Contents/header.xml', dxHeader(rich)],
    ['Contents/section0.xml', sec],
    ['settings.xml', `${DX_XML}<ha:HWPApplicationSetting xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:config="http://www.hancom.co.kr/schema/2011/config"><ha:CaretPosition listIDRef="0" paraIDRef="0" pos="0"/></ha:HWPApplicationSetting>`],
  ]);
}
const dxTblP = tbl => `<hp:p id="0" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">${tbl}<hp:t></hp:t></hp:run></hp:p>`;

/** 같은 표를 한글 문서(.hwpx)로. A4 세로, 제목·부제, 머리글 줄은 쪽마다 반복. */
export function docExportHwpx({title = '', sub = [], head = [], rows = [], widths = [], center = []} = {}) {
  const body = [dxP(title, {char: 2, first: DX_SEC}), ...sub.map(t => dxP(t, {char: 3})), dxTblP(dxTableXml({head, rows, widths, center}, 1))].join('');
  return dxPackageHwpx(title, body, false);
}

/** 재단 공문서 개조식 보고서(.hwpx): 제목·메타·요약표·개조식 본문(□→○→-)·붙임 세부표. */
export function docExportReportHwpx({title = '', sub = [], summary = null, paragraphs = [], table = null} = {}) {
  const parts = [dxP(title, {char: 2, first: DX_SEC}), ...sub.map(t => dxP(t, {char: 3}))];
  let tid = 1;
  if (summary && Array.isArray(summary.rows) && summary.rows.length) parts.push(dxTblP(dxTableXml(summary, tid++)));
  for (const p of paragraphs || []) {
    const lv = p.level || 'body';
    const opt = lv === 'h1' ? {para: 0, char: 4} : lv === 'h2' ? {para: 3, char: 5} : lv === 'item' ? {para: 4, char: 0} : lv === 'note' ? {para: 0, char: 3} : {para: 0, char: 0};
    parts.push(dxP(p.text || '', opt));
  }
  if (table && Array.isArray(table.rows) && table.rows.length) {
    if (table.title) parts.push(dxP(table.title, {para: 0, char: 4}));
    parts.push(dxTblP(dxTableXml(table, tid++)));
  }
  return dxPackageHwpx(title, parts.join(''), true);
}
