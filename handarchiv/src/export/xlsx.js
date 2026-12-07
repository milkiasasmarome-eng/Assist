// Export von Tabellen als Excel-Arbeitsmappe (.xlsx, Office Open XML SpreadsheetML), ohne externe Pakete.
//
// Aufbau: je Blatt eine fett gesetzte, fixierte Kopfzeile mit Autofilter über den gesamten Datenbereich, danach die Zeilen.
// Festlegungen (siehe auch common.js für die Typregeln):
// - Text wird als Inline-String (t="inlineStr") gespeichert. Formeln werden nie geschrieben; Text, der mit = + - @,
//   Tabulator oder Wagenrücklauf beginnt, bleibt Text und erhält zusätzlich das Zellformat „quotePrefix“, damit Excel
//   ihn auch nach dem Bearbeiten der Zelle nicht als Formel deutet (Schutz gegen Formel-Injektion).
// - In XML 1.0 unzulässige Zeichen (Steuerzeichen außer Tab/LF/CR, U+FFFE/U+FFFF, einzelne Surrogate) werden entfernt.
//   Wagenrücklauf bleibt als &#13; erhalten. Text der Form „_xHHHH_“ wird nach ECMA-376 (ST_Xstring) als „_x005F_xHHHH_“
//   geschützt, damit Excel ihn nicht als Zeichencode liest.
// - Datum ('date' oder Date-Werte): echtes Excel-Datum (Seriennummer im 1900-Datumssystem), gerechnet in UTC, angezeigt
//   als „yyyy-mm-dd hh:mm:ss“. Zulässig 1900-03-01 bis 9999-12-31.
// - 'int': Zahlformat „0“; 'number': Standard; 'percent': „0.0%“ (gespeichert wird der Anteil, 0,25 → 25,0 %).
// - Wahrheitswerte (nur bei Spalten ohne Typ): echte boolesche Zellen (Excel zeigt WAHR/FALSCH).
// - Leere Werte (null, undefined, '', NaN, ±Infinity) ergeben leere Zellen.
// - Spaltenbreite: `width` (Excel-Zeichenbreiten, 0 < width ≤ 255) oder geschätzt aus Kopfzeile und Inhalten (8 bis 60).
// - Deterministisch: gleiche Eingaben und gleiches `created` ⇒ gleiche Bytes (siehe zip.js).

import { createZip } from './zip.js';
import { validateColumns, normalizeCell, headerText, excelSerial, FORMULA_START } from './common.js';

export const MAX_ROWS = 1_048_576; // je Blatt, einschließlich Kopfzeile
export const MAX_COLUMNS = 16_384;
export const MAX_CELL_CHARS = 32_767;
const MAX_SHEET_NAME = 31;
const MIN_WIDTH = 8;
const MAX_WIDTH = 60;
const CHUNK_CHARS = 1 << 20;

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT_PREFIX = 'application/vnd.openxmlformats-officedocument';

// Zellformate (Index in cellXfs von styles.xml)
const S_HEADER = 1;
const S_HEADER_QUOTED = 2;
const S_TEXT_QUOTED = 3;
const S_INT = 4;
const S_PERCENT = 5;
const S_DATE = 6;

const ENC = new TextEncoder();
const XML_ILLEGAL_TEST = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/u;
const XML_ILLEGAL = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu;
const XML_SPECIAL_TEST = /[&<>"\r]/;
const XML_SPECIAL = /[&<>"\r]/g;
const XML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\r': '&#13;' };
const OOXML_ESCAPE_LIKE = /_(?=x[0-9A-Fa-f]{4}_)/g;

/**
 * @typedef {import('./common.js').Column} Column
 * @typedef {{ name: string, columns: Column[], rows: object[] }} Sheet
 */

/**
 * Erzeugt eine .xlsx-Datei.
 * @param {Sheet[]} sheets Blätter in der gewünschten Reihenfolge (mindestens eines)
 * @param {{ creator?: string, created?: Date }} [options] `created` wird als Erstell- und Änderungszeit eingetragen
 * @returns {Uint8Array} Bytes der .xlsx-Datei
 */
export function buildXlsx(sheets, { creator = 'PAI Handarchiv', created = new Date() } = {}) {
  if (!Array.isArray(sheets) || sheets.length === 0) throw new TypeError('XLSX-Export: mindestens ein Blatt erforderlich.');
  if (!(created instanceof Date) || Number.isNaN(created.getTime())) throw new TypeError('XLSX-Export: „created“ muss ein gültiges Datum sein.');
  sheets.forEach((s, i) => checkSheet(s, i));
  const names = sanitizeSheetNames(sheets.map((s) => s.name));

  const entries = [];
  const sheetParts = sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s, names[i], i) }));
  entries.push({ name: '[Content_Types].xml', data: ENC.encode(contentTypesXml(sheets.length)) });
  entries.push({ name: '_rels/.rels', data: ENC.encode(rootRelsXml()) });
  entries.push({ name: 'docProps/app.xml', data: ENC.encode(appXml()) });
  entries.push({ name: 'docProps/core.xml', data: ENC.encode(coreXml(String(creator), created)) });
  entries.push({ name: 'xl/workbook.xml', data: ENC.encode(workbookXml(sheets, names)) });
  entries.push({ name: 'xl/_rels/workbook.xml.rels', data: ENC.encode(workbookRelsXml(sheets.length)) });
  entries.push({ name: 'xl/styles.xml', data: ENC.encode(STYLES_XML) });
  entries.push(...sheetParts);
  return createZip(entries);
}

/**
 * Bereinigt Blattnamen für Excel: verbotene Zeichen []:*?/\ und Steuerzeichen → „_“, Apostroph am Anfang/Ende → „_“,
 * höchstens 31 Zeichen, leer → „TabelleN“, eindeutig ohne Rücksicht auf Groß-/Kleinschreibung (Zusatz „ (2)“, „ (3)“ …).
 * „History“ ist in Excel reserviert und wird ebenfalls mit Zusatz versehen.
 * @param {unknown[]} names
 * @returns {string[]}
 */
export function sanitizeSheetNames(names) {
  const used = new Set(['HISTORY']);
  return names.map((raw, i) => {
    let base = String(raw ?? '').replace(/[\u0000-\u001f\u007f[\]:*?/\\]/g, '_').replace(XML_ILLEGAL, '');
    base = fixApostrophes(truncate(base, MAX_SHEET_NAME));
    if (base === '') base = `Tabelle${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name.toUpperCase()); n++) {
      const suffix = ` (${n})`;
      name = fixApostrophes(truncate(base, MAX_SHEET_NAME - suffix.length)) + suffix;
    }
    used.add(name.toUpperCase());
    return name;
  });
}

/** Spaltenbuchstaben: 0 → A, 25 → Z, 26 → AA, 16383 → XFD. */
export function columnLetter(index) {
  let s = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/**
 * Text für XML-Elementinhalt und Attribute: unzulässige Zeichen entfernen, „_xHHHH_“ schützen, & < > " und CR maskieren.
 * @param {string} s
 * @returns {string}
 */
export function xmlText(s) {
  if (XML_ILLEGAL_TEST.test(s)) s = s.replace(XML_ILLEGAL, '');
  if (s.includes('_x')) s = s.replace(OOXML_ESCAPE_LIKE, '_x005F_');
  return XML_SPECIAL_TEST.test(s) ? s.replace(XML_SPECIAL, (ch) => XML_ESC[ch]) : s;
}

// ------------------------------------------------------------------------------------------------ Blätter

function checkSheet(sheet, i) {
  const where = `XLSX-Export, Blatt ${i + 1}${sheet && typeof sheet.name === 'string' ? ` „${sheet.name}“` : ''}`;
  if (!sheet || typeof sheet !== 'object') throw new TypeError(`${where}: Blatt ist kein Objekt.`);
  validateColumns(sheet.columns, where);
  if (!Array.isArray(sheet.rows)) throw new TypeError(`${where}: „rows“ muss ein Array sein.`);
  if (sheet.columns.length > MAX_COLUMNS) {
    throw new RangeError(`${where}: zu viele Spalten (${sheet.columns.length}); Excel erlaubt höchstens ${MAX_COLUMNS.toLocaleString('de-DE')} Spalten je Blatt.`);
  }
  if (sheet.rows.length + 1 > MAX_ROWS) {
    throw new RangeError(`${where}: zu viele Zeilen (${sheet.rows.length.toLocaleString('de-DE')} Datenzeilen + Kopfzeile); Excel erlaubt höchstens ${MAX_ROWS.toLocaleString('de-DE')} Zeilen je Blatt.`);
  }
  for (const c of sheet.columns) {
    if (c.width !== undefined && !(typeof c.width === 'number' && Number.isFinite(c.width) && c.width > 0 && c.width <= 255)) {
      throw new RangeError(`${where}: Spalte „${c.key}“ hat eine ungültige Breite (${String(c.width)}); erlaubt sind Zahlen größer 0 bis 255.`);
    }
  }
}

/** Blatt-XML in Blöcken (Uint8Array[]), damit auch sehr große Blätter keine übergroßen Zeichenketten erzeugen. */
function sheetXml(sheet, name, sheetIndex) {
  const { columns, rows } = sheet;
  const nCols = columns.length;
  const letters = columns.map((_, j) => columnLetter(j));
  const types = columns.map((c) => c.type);
  const keys = columns.map((c) => c.key);
  const headers = columns.map((c) => headerText(c));
  const est = headers.map((h) => longestLine(h) + 3); // fett und Filterschaltfläche
  const chunks = [];
  let buf = [];
  let bufLen = 0;
  const push = (s) => {
    buf.push(s);
    bufLen += s.length;
    if (bufLen >= CHUNK_CHARS) { chunks.push(ENC.encode(buf.join(''))); buf = []; bufLen = 0; }
  };

  let head = '<row r="1">';
  for (let j = 0; j < nCols; j++) {
    const h = headers[j];
    checkLength(h, () => `XLSX-Export, Blatt „${name}“, Kopfzeile Spalte ${j + 1}`);
    if (h !== '') head += `<c r="${letters[j]}1" s="${FORMULA_START.test(h) ? S_HEADER_QUOTED : S_HEADER}" t="inlineStr"><is><t xml:space="preserve">${xmlText(h)}</t></is></c>`;
  }
  push(`${head}</row>`);

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const r = i + 2;
    if (row === null || typeof row !== 'object') throw new TypeError(`XLSX-Export, Blatt „${name}“: Datenzeile ${i + 1} ist kein Objekt.`);
    let x = '';
    for (let j = 0; j < nCols; j++) {
      const where = () => `XLSX-Export, Blatt „${name}“, Spalte „${keys[j]}“, Datenzeile ${i + 1}`;
      const cell = normalizeCell(types[j], row[keys[j]], where);
      const ref = letters[j] + r;
      let len;
      switch (cell.kind) {
        case 'empty':
          continue;
        case 'text': {
          const v = cell.value;
          checkLength(v, where);
          x += `<c r="${ref}"${FORMULA_START.test(v) ? ` s="${S_TEXT_QUOTED}"` : ''} t="inlineStr"><is><t xml:space="preserve">${xmlText(v)}</t></is></c>`;
          len = longestLine(v);
          break;
        }
        case 'number':
          x += `<c r="${ref}"><v>${cell.value}</v></c>`;
          len = Math.min(String(cell.value).length, 12);
          break;
        case 'int':
          x += `<c r="${ref}" s="${S_INT}"><v>${cell.value}</v></c>`;
          len = String(cell.value).length;
          break;
        case 'percent':
          x += `<c r="${ref}" s="${S_PERCENT}"><v>${cell.value}</v></c>`;
          len = (cell.value * 100).toFixed(1).length + 1;
          break;
        case 'date':
          x += `<c r="${ref}" s="${S_DATE}"><v>${excelSerial(cell.value)}</v></c>`;
          len = 19;
          break;
        case 'boolean':
          x += `<c r="${ref}" t="b"><v>${cell.value ? 1 : 0}</v></c>`;
          len = 6;
          break;
      }
      if (len > est[j]) est[j] = len;
    }
    if (x !== '') push(`<row r="${r}">${x}</row>`);
  }
  push('</sheetData>');

  const ref = `A1:${letters[nCols - 1]}${rows.length + 1}`;
  let cols = '';
  for (let j = 0; j < nCols; j++) {
    const w = columns[j].width ?? Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, est[j] + 2));
    cols += `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`;
  }
  push(`<autoFilter ref="${ref}"/></worksheet>`);
  chunks.push(ENC.encode(buf.join('')));

  const start = `${XML_DECL}<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><dimension ref="${ref}"/>`
    + `<sheetViews><sheetView${sheetIndex === 0 ? ' tabSelected="1"' : ''} workbookViewId="0">`
    + '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
    + '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
    + `<sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>`;
  chunks.unshift(ENC.encode(start));
  return chunks;
}

function checkLength(s, where) {
  if (s.length > MAX_CELL_CHARS) throw new RangeError(`${where()}: Text mit ${s.length} Zeichen ist zu lang; Excel erlaubt höchstens ${MAX_CELL_CHARS.toLocaleString('de-DE')} Zeichen je Zelle.`);
}

function longestLine(s) {
  if (!s.includes('\n')) return s.length;
  let m = 0;
  for (const line of s.split('\n')) if (line.length > m) m = line.length;
  return m;
}

/** Kürzt auf höchstens n UTF-16-Einheiten, ohne ein Surrogatpaar zu trennen. */
function truncate(s, n) {
  if (s.length <= n) return s;
  let t = s.slice(0, n);
  const last = t.charCodeAt(t.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) t = t.slice(0, -1);
  return t;
}

/** Excel verbietet Apostroph am Anfang und Ende eines Blattnamens. */
function fixApostrophes(s) {
  return s.replace(/^'+|'+$/g, (m) => '_'.repeat(m.length));
}

// ------------------------------------------------------------------------------------------------ Paketteile

function contentTypesXml(n) {
  let o = '';
  for (let i = 1; i <= n; i++) o += `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${CT_PREFIX}.spreadsheetml.worksheet+xml"/>`;
  return `${XML_DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + `<Override PartName="/xl/workbook.xml" ContentType="${CT_PREFIX}.spreadsheetml.sheet.main+xml"/>`
    + o
    + `<Override PartName="/xl/styles.xml" ContentType="${CT_PREFIX}.spreadsheetml.styles+xml"/>`
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + `<Override PartName="/docProps/app.xml" ContentType="${CT_PREFIX}.extended-properties+xml"/>`
    + '</Types>';
}

function rootRelsXml() {
  return `${XML_DECL}<Relationships xmlns="${NS_PKG_REL}">`
    + `<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/>`
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
    + `<Relationship Id="rId3" Type="${NS_REL}/extended-properties" Target="docProps/app.xml"/>`
    + '</Relationships>';
}

function appXml() {
  return `${XML_DECL}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" `
    + 'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>PAI Handarchiv</Application></Properties>';
}

function coreXml(creator, created) {
  const t = created.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const c = xmlText(creator);
  return `${XML_DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" `
    + 'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
    + 'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + `<dc:creator>${c}</dc:creator><cp:lastModifiedBy>${c}</cp:lastModifiedBy>`
    + `<dcterms:created xsi:type="dcterms:W3CDTF">${t}</dcterms:created>`
    + `<dcterms:modified xsi:type="dcterms:W3CDTF">${t}</dcterms:modified>`
    + '</cp:coreProperties>';
}

function workbookXml(sheets, names) {
  let list = '';
  let defined = '';
  sheets.forEach((s, i) => {
    list += `<sheet name="${xmlText(names[i])}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`;
    const range = `'${names[i].replace(/'/g, "''")}'!$A$1:$${columnLetter(s.columns.length - 1)}$${s.rows.length + 1}`;
    defined += `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xmlText(range)}</definedName>`;
  });
  return `${XML_DECL}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">`
    + '<bookViews><workbookView activeTab="0"/></bookViews>'
    + `<sheets>${list}</sheets><definedNames>${defined}</definedNames></workbook>`;
}

function workbookRelsXml(n) {
  let o = '';
  for (let i = 1; i <= n; i++) o += `<Relationship Id="rId${i}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`;
  return `${XML_DECL}<Relationships xmlns="${NS_PKG_REL}">${o}`
    + `<Relationship Id="rId${n + 1}" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`;
}

const FONT = '<sz val="11"/><name val="Calibri"/><family val="2"/>';
const XF = (attrs) => `<xf fillId="0" borderId="0" xfId="0" ${attrs}/>`;
const STYLES_XML = `${XML_DECL}<styleSheet xmlns="${NS_MAIN}">`
  + '<numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts>'
  + `<fonts count="2"><font>${FONT}</font><font><b/>${FONT}</font></fonts>`
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="7">'
  + XF('numFmtId="0" fontId="0"') // 0 Standard
  + XF('numFmtId="0" fontId="1" applyFont="1"') // 1 Kopfzeile
  + XF('numFmtId="0" fontId="1" applyFont="1" quotePrefix="1"') // 2 Kopfzeile, Text mit Formelzeichen am Anfang
  + XF('numFmtId="0" fontId="0" quotePrefix="1"') // 3 Text mit Formelzeichen am Anfang
  + XF('numFmtId="1" fontId="0" applyNumberFormat="1"') // 4 Ganzzahl „0“
  + XF('numFmtId="164" fontId="0" applyNumberFormat="1"') // 5 Prozent „0.0%“
  + XF('numFmtId="165" fontId="0" applyNumberFormat="1"') // 6 Datum/Zeit
  + '</cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles>'
  + '</styleSheet>';
