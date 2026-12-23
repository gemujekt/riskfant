/**
 * @file export/xlsx-lite.js
 * Minimal dependency-free XLSX writer for export workbooks.
 *
 * It intentionally implements only the small SheetJS-compatible API surface
 * used by this app. Strings are written as inline strings, so values beginning
 * with "=" are not interpreted as formulas.
 */

import { createZipBytes } from './zip-package.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function cleanXmlText(value) {
  return (
    String(value ?? '')
      // XML 1.0 permits tab, LF and CR, but rejects the remaining C0 controls.
      // User-entered copy/paste text can contain those invisible bytes and make
      // Excel treat an otherwise valid .xlsx ZIP as corrupted.
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ' ')
      .replace(/[\uFFFE\uFFFF]/g, '')
  );
}

function xml(value) {
  return cleanXmlText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colName(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Excel's hard limit of characters (UTF-16 code units) in one cell. */
export const XLSX_MAX_CELL_CHARS = 32767;
/**
 * Visible note appended to a cell that had to be shortened. Bilingual because
 * the writer does not know the export language; the complete text is in the
 * JSON export of the same data.
 */
export const XLSX_CELL_TRUNCATION_NOTE =
  ' [...] [gek\u00fcrzt / truncated: max. 32.767 Zeichen je Zelle / characters per cell; vollst\u00e4ndiger Text im JSON-Export / full text in the JSON export]';

/**
 * Keep a string within Excel's cell limit (Excel otherwise
 * "repairs" the workbook and cuts the text without a warning). Never splits a
 * surrogate pair.
 */
export function fitXlsxCellText(text) {
  const value = String(text);
  if (value.length <= XLSX_MAX_CELL_CHARS) return value;
  let end = XLSX_MAX_CELL_CHARS - XLSX_CELL_TRUNCATION_NOTE.length;
  const code = value.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  return value.slice(0, end) + XLSX_CELL_TRUNCATION_NOTE;
}

/**
 * Shared cell-text policy for every XLSX writer in the app (export workbooks
 * and the ITSM tool review workbook): strip XML-invalid control characters,
 * then enforce Excel's cell limit with a visible note.
 */
export function toXlsxCellText(value) {
  return fitXlsxCellText(cleanXmlText(value));
}

function normaliseCell(value) {
  if (
    value &&
    typeof value === 'object' &&
    !(value instanceof Date) &&
    ('v' in value || 'w' in value)
  ) {
    return normaliseCell(value.v ?? value.w);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value == null) return '';
  return toXlsxCellText(value);
}

function isBlankCellValue(value) {
  return value === '' || value == null;
}

function cellStyleId(value) {
  if (!value || typeof value !== 'object' || value instanceof Date) return 0;
  const raw = Number(value.s ?? value.styleId ?? 0);
  return Number.isInteger(raw) && raw >= 0 && raw <= 13 ? raw : 0;
}

function cellXml(value, rowIndex, colIndex) {
  const ref = `${colName(colIndex)}${rowIndex + 1}`;
  const v = normaliseCell(value);
  const styleId = cellStyleId(value);
  const styleAttr = styleId ? ` s="${styleId}"` : '';
  if (isBlankCellValue(v)) {
    return styleId ? `<c r="${ref}"${styleAttr}/>` : '';
  }
  if (typeof v === 'number') {
    return `<c r="${ref}"${styleAttr}><v>${v}</v></c>`;
  }
  const preserve = /^\s|\s$|[\r\n]/.test(v) ? ' xml:space="preserve"' : '';
  return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t${preserve}>${xml(v)}</t></is></c>`;
}

function colsXml(cols) {
  if (!Array.isArray(cols) || cols.length === 0) return '';
  const parts = cols.map((col, index) => {
    const width = Math.max(4, Math.min(120, Number(col?.wch) || 12));
    const n = index + 1;
    return `<col min="${n}" max="${n}" width="${width}" customWidth="1"/>`;
  });
  return `<cols>${parts.join('')}</cols>`;
}

function sheetViewXml(sheet) {
  const freeze = sheet?.['!freeze'];
  const xSplit = Math.max(0, Math.floor(Number(freeze?.xSplit || freeze?.x || 0)));
  const ySplit = Math.max(0, Math.floor(Number(freeze?.ySplit || freeze?.y || 0)));
  if (!xSplit && !ySplit) {
    return '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  }

  const topLeft = `${colName(Math.max(0, xSplit))}${Math.max(1, ySplit + 1)}`;
  const activePane = xSplit && ySplit ? 'bottomRight' : xSplit ? 'topRight' : 'bottomLeft';
  const pane = [
    xSplit ? `xSplit="${xSplit}"` : '',
    ySplit ? `ySplit="${ySplit}"` : '',
    `topLeftCell="${topLeft}"`,
    `activePane="${activePane}"`,
    'state="frozen"',
  ]
    .filter(Boolean)
    .join(' ');
  return `<sheetViews><sheetView workbookViewId="0"><pane ${pane}/><selection pane="${activePane}"/></sheetView></sheetViews>`;
}

function rowAttrs(sheet, rowIndex) {
  const row = Array.isArray(sheet?.['!rows']) ? sheet['!rows'][rowIndex] : null;
  const hpt = Number(row?.hpt || row?.height || 0);
  return hpt > 0 ? ` ht="${hpt}" customHeight="1"` : '';
}

function mergeRef(merge) {
  if (typeof merge === 'string') return merge;
  const s = merge?.s;
  const e = merge?.e;
  if (!s || !e) return '';
  return `${colName(Number(s.c) || 0)}${(Number(s.r) || 0) + 1}:${colName(Number(e.c) || 0)}${(Number(e.r) || 0) + 1}`;
}

function mergesXml(sheet) {
  const refs = (Array.isArray(sheet?.['!merges']) ? sheet['!merges'] : [])
    .map(mergeRef)
    .filter(Boolean);
  if (!refs.length) return '';
  return `<mergeCells count="${refs.length}">${refs.map((ref) => `<mergeCell ref="${xml(ref)}"/>`).join('')}</mergeCells>`;
}

function autoFilterXml(sheet) {
  const raw = sheet?.['!autofilter'];
  const ref = typeof raw === 'string' ? raw : raw?.ref;
  return ref ? `<autoFilter ref="${xml(ref)}"/>` : '';
}

function sheetXml(sheet) {
  const rows = sheetToRows(sheet);
  const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 1);
  const rowXml = rows
    .map(
      (row, rowIndex) =>
        `<row r="${rowIndex + 1}"${rowAttrs(sheet, rowIndex)}>${row.map((value, colIndex) => cellXml(value, rowIndex, colIndex)).join('')}</row>`,
    )
    .join('');
  const dimension = `A1:${colName(maxCols - 1)}${Math.max(rows.length, 1)}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="${dimension}"/>
  ${sheetViewXml(sheet)}
  <sheetFormatPr defaultRowHeight="15"/>
  ${colsXml(sheet?.['!cols'])}
  <sheetData>${rowXml}</sheetData>
  ${autoFilterXml(sheet)}
  ${mergesXml(sheet)}
  <pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
</worksheet>`;
}

function sanitizeSheetName(name, fallback) {
  const cleaned = cleanXmlText(name || fallback || 'Sheet')
    .replace(/[\[\]\*\/\\?:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || fallback || 'Sheet';
}

function uniqueSheetName(name, used) {
  let base = sanitizeSheetName(name, `Sheet${used.size + 1}`);
  let next = base;
  let counter = 2;
  while (used.has(next)) {
    const suffix = ` ${counter}`;
    next = base.slice(0, 31 - suffix.length) + suffix;
    counter += 1;
  }
  used.add(next);
  return next;
}

function decodeCellRef(ref) {
  const m = /^([A-Z]+)([1-9][0-9]*)$/i.exec(String(ref || ''));
  if (!m) return null;
  let col = 0;
  for (const ch of m[1].toUpperCase()) {
    col = col * 26 + (ch.charCodeAt(0) - 64);
  }
  return { row: Number(m[2]) - 1, col: col - 1 };
}

function decodeRange(ref) {
  const [start, end = start] = String(ref || '').split(':');
  const s = decodeCellRef(start);
  const e = decodeCellRef(end);
  if (!s || !e) return null;
  return {
    startRow: Math.min(s.row, e.row),
    endRow: Math.max(s.row, e.row),
    startCol: Math.min(s.col, e.col),
    endCol: Math.max(s.col, e.col),
  };
}

function sheetToRows(sheet) {
  if (!sheet) return [];
  if (Array.isArray(sheet.__rkfRows)) return sheet.__rkfRows;
  if (Array.isArray(sheet)) return sheet;

  const range = decodeRange(sheet['!ref']);
  if (!range) return [];
  const rows = [];
  for (let r = range.startRow; r <= range.endRow; r += 1) {
    const row = [];
    for (let c = range.startCol; c <= range.endCol; c += 1) {
      const cell = sheet[`${colName(c)}${r + 1}`];
      row.push(cell && typeof cell === 'object' ? cell : '');
    }
    rows.push(row);
  }
  return rows;
}

function aoaToSheet(rows) {
  return {
    __rkfRows: (Array.isArray(rows) ? rows : []).map((row) =>
      Array.isArray(row) ? row.slice() : [row],
    ),
  };
}

function stylesXml() {
  const borderStyle = ' style' + '="thin"';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF111827"/><name val="Calibri"/></font>
    <font><b/><sz val="16"/><color rgb="FF111827"/><name val="Calibri"/></font>
  </fonts>
  <fills count="11">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F2937"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFEDD5"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF991B1B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border/>
    <border><left${borderStyle}><color rgb="FFD1D5DB"/></left><right${borderStyle}><color rgb="FFD1D5DB"/></right><top${borderStyle}><color rgb="FFD1D5DB"/></top><bottom${borderStyle}><color rgb="FFD1D5DB"/></bottom></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="14">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="6" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="7" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="9" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  <dxfs count="0"/>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;
}

function appPropertiesXml(sheets) {
  const sheetNames = sheets.map((sheet) => `<vt:lpstr>${xml(sheet.name)}</vt:lpstr>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>riskfant</Application>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <HeadingPairs>
    <vt:vector size="2" baseType="variant">
      <vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant>
      <vt:variant><vt:i4>${sheets.length}</vt:i4></vt:variant>
    </vt:vector>
  </HeadingPairs>
  <TitlesOfParts>
    <vt:vector size="${sheets.length}" baseType="lpstr">${sheetNames}</vt:vector>
  </TitlesOfParts>
  <Company>riskfant</Company>
  <LinksUpToDate>false</LinksUpToDate>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
  <AppVersion>16.0300</AppVersion>
</Properties>`;
}

function corePropertiesXml(opts = {}) {
  const now = (opts.now instanceof Date ? opts.now : new Date()).toISOString();
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:creator>riskfant</dc:creator>
  <cp:lastModifiedBy>riskfant</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${xml(now)}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${xml(now)}</dcterms:modified>
</cp:coreProperties>`;
}

function jsonToSheet(items) {
  const rows = Array.isArray(items) ? items : [];
  const headers = [];
  for (const item of rows) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    for (const key of Object.keys(item)) {
      if (!headers.includes(key)) headers.push(key);
    }
  }
  return aoaToSheet([headers, ...rows.map((item) => headers.map((key) => item?.[key] ?? ''))]);
}

function bookNew() {
  return { SheetNames: [], Sheets: {} };
}

function bookAppendSheet(workbook, sheet, name) {
  if (!workbook || typeof workbook !== 'object') throw new Error('Invalid workbook');
  if (!workbook.Sheets || typeof workbook.Sheets !== 'object') workbook.Sheets = {};
  if (!Array.isArray(workbook.SheetNames)) workbook.SheetNames = [];
  const used = new Set(workbook.SheetNames);
  const safeName = uniqueSheetName(name, used);
  workbook.SheetNames.push(safeName);
  workbook.Sheets[safeName] = sheet;
}

function workbookEntries(workbook, opts = {}) {
  const names =
    Array.isArray(workbook?.SheetNames) && workbook.SheetNames.length
      ? workbook.SheetNames
      : Object.keys(workbook?.Sheets || {});
  const used = new Set();
  const sheets = names.map((name, index) => {
    const safeName = uniqueSheetName(name, used);
    return {
      name: safeName,
      sourceName: name,
      path: `xl/worksheets/sheet${index + 1}.xml`,
      id: index + 1,
    };
  });

  if (sheets.length === 0) {
    sheets.push({ name: 'Sheet1', sourceName: 'Sheet1', path: 'xl/worksheets/sheet1.xml', id: 1 });
  }

  const contentSheetOverrides = sheets
    .map(
      (sheet) =>
        `  <Override PartName="/${sheet.path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('\n');
  const workbookSheets = sheets
    .map(
      (sheet) =>
        `    <sheet name="${xml(sheet.name)}" sheetId="${sheet.id}" r:id="rId${sheet.id}"/>`,
    )
    .join('\n');
  const rels = sheets
    .map(
      (sheet) =>
        `  <Relationship Id="rId${sheet.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheet.id}.xml"/>`,
    )
    .join('\n');

  return [
    {
      path: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${contentSheetOverrides}
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,
    },
    {
      path: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`,
    },
    {
      path: 'docProps/core.xml',
      data: corePropertiesXml(opts),
    },
    {
      path: 'docProps/app.xml',
      data: appPropertiesXml(sheets),
    },
    {
      path: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <workbookPr defaultThemeVersion="164011"/>
  <bookViews>
    <workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="17600"/>
  </bookViews>
  <sheets>
${workbookSheets}
  </sheets>
</workbook>`,
    },
    {
      path: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${rels}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      path: 'xl/styles.xml',
      data: stylesXml(),
    },
    ...sheets.map((sheet) => ({
      path: sheet.path,
      data: sheetXml(workbook?.Sheets?.[sheet.sourceName] || workbook?.Sheets?.[sheet.name]),
    })),
  ];
}

export function writeWorkbookBytes(workbook, opts = {}) {
  return createZipBytes(workbookEntries(workbook, opts), opts);
}

export function createXlsxApi(downloadBlob) {
  return {
    utils: {
      book_new: bookNew,
      aoa_to_sheet: aoaToSheet,
      json_to_sheet: jsonToSheet,
      book_append_sheet: bookAppendSheet,
    },
    write(workbook, opts = {}) {
      const bytes = writeWorkbookBytes(workbook, opts);
      if (opts.type === 'array') {
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      }
      return bytes;
    },
    writeFile(workbook, filename) {
      const bytes = writeWorkbookBytes(workbook);
      const blob = new Blob([bytes], { type: XLSX_MIME });
      downloadBlob(blob, filename);
    },
  };
}
