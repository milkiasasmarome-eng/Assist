// Export (XLSX/CSV): Unit-Tests. ZIP-Container wird mit einer eigenen, kleinen Lesefunktion (zlib.inflateRawSync) geprüft;
// die unabhängige Gegenprobe mit Python/openpyxl läuft nur, wenn XLSX_PYTHON auf einen Interpreter mit openpyxl zeigt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildXlsx, sanitizeSheetNames, columnLetter, MAX_ROWS, MAX_COLUMNS } from '../../src/export/xlsx.js';
import { toCsv, germanNumber } from '../../src/export/csv.js';
import { createZip, crc32, crc32Table } from '../../src/export/zip.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHECK_SCRIPT = path.join(HERE, '..', 'reference', 'xlsx_check.py');
const CREATED = new Date('2026-12-07T08:00:00Z');
const ENC = new TextEncoder();
const DEC = new TextDecoder('utf-8', { fatal: true });

// ------------------------------------------------------------------------------------------------ Hilfsfunktionen

/** Liest ein ZIP-Archiv vollständig und prüft dabei Signaturen, Größen und CRC jedes Eintrags. */
function readZip(bytes) {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = buf.length - 22; // ohne Archivkommentar steht der Abschluss genau am Ende
  assert.equal(buf.readUInt32LE(eocd), 0x06054b50, 'Ende des zentralen Verzeichnisses fehlt');
  const count = buf.readUInt16LE(eocd + 10);
  assert.equal(buf.readUInt16LE(eocd + 8), count);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  assert.equal(cdOffset + cdSize, eocd, 'zentrales Verzeichnis endet nicht am Abschlussdatensatz');
  const entries = new Map();
  let p = cdOffset;
  let expectedLocal = 0;
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50, `Eintrag ${i}: Signatur im zentralen Verzeichnis`);
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const time = buf.readUInt16LE(p + 12);
    const date = buf.readUInt16LE(p + 14);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    p += 46 + nlen + xlen + clen;
    assert.equal(off, expectedLocal, `${name}: lokaler Kopf nicht lückenlos`);
    assert.equal(buf.readUInt32LE(off), 0x04034b50, `${name}: Signatur lokaler Kopf`);
    assert.equal(buf.readUInt16LE(off + 8), method, `${name}: Verfahren lokal/zentral`);
    assert.equal(buf.readUInt32LE(off + 14), crc, `${name}: CRC lokal/zentral`);
    assert.equal(buf.readUInt32LE(off + 18), csize, `${name}: Größe lokal/zentral`);
    assert.equal(buf.readUInt32LE(off + 22), usize, `${name}: Größe lokal/zentral`);
    const lnlen = buf.readUInt16LE(off + 26);
    const lxlen = buf.readUInt16LE(off + 28);
    assert.equal(buf.subarray(off + 30, off + 30 + lnlen).toString('utf8'), name, `${name}: Name lokal/zentral`);
    const start = off + 30 + lnlen + lxlen;
    const raw = buf.subarray(start, start + csize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : method === 0 ? raw : assert.fail(`${name}: Verfahren ${method}`);
    assert.equal(data.length, usize, `${name}: entpackte Größe`);
    assert.equal(zlib.crc32(data) >>> 0, crc, `${name}: CRC-32 stimmt nicht`);
    expectedLocal = start + csize;
    entries.set(name, { data, flags, method, time, date });
  }
  assert.equal(expectedLocal, cdOffset, 'Daten enden nicht am zentralen Verzeichnis');
  assert.equal(p, cdOffset + cdSize);
  return entries;
}

const part = (zip, name) => DEC.decode(zip.get(name).data);

function sampleSheets() {
  return [
    {
      name: 'Hände',
      columns: [
        { key: 'id', header: 'Hand-Nr.', type: 'int' },
        { key: 'zeit', header: 'Zeit (UTC)', type: 'date' },
        { key: 'pos', header: 'Position' },
        { key: 'pot', header: 'Pot', type: 'int', width: 12 },
        { key: 'bb', header: 'Gewinn (BB)', type: 'number' },
        { key: 'notiz', header: 'Notiz <&>"', type: 'text', width: 40 },
      ],
      rows: [
        { id: 1, zeit: new Date(Date.UTC(2026, 11, 7, 14, 39, 5, 250)), pos: 'BTN', pot: 1500, bb: 2.5, notiz: 'Ärger über Öl & Süßes <b>"x"</b>' },
        { id: 2, zeit: '2026-12-07T15:00:00Z', pos: null, pot: 0, bb: -1.25, notiz: '=SUMME(A1:A9)' },
        { id: 3, zeit: Date.UTC(2025, 5, 30, 23, 59, 59), pos: 'SB', pot: 300, bb: null, notiz: '+49 170 1234567' },
        { id: 4, zeit: null, pos: 'BB', pot: 42, bb: NaN, notiz: '-5' },
        { id: 5, zeit: undefined, pos: 'UTG', pot: 7, bb: 0, notiz: '@SUM(1+1)\u0001\u0008 Steuerzeichen￾ weg\uD800' },
        { id: 6, pos: 'CO', pot: 9, bb: 1e-7, notiz: 'Zeile 1\nZeile 2\r\nZeile 3 🂡' },
        { id: 7, pos: "=cmd|' /C calc'!A0", pot: 1, bb: 3, notiz: '\tTab am Anfang' },
      ],
    },
    {
      name: 'Statistik: VPIP/PFR',
      columns: [
        { key: 'spieler', header: 'Spieler', type: 'text' },
        { key: 'haende', header: 'Hände', type: 'int' },
        { key: 'vpip', header: 'VPIP', type: 'percent' },
        { key: 'pfr', header: 'PFR', type: 'percent' },
        { key: 'aktiv', header: 'Aktiv' },
        { key: 'seit', header: 'Seit' },
      ],
      rows: [
        { spieler: 'Anna', haende: 120, vpip: 0.25, pfr: 0.183, aktiv: true, seit: new Date(Date.UTC(2026, 0, 1)) },
        { spieler: 'Bernd', haende: 0, vpip: NaN, pfr: null, aktiv: false, seit: null },
        { spieler: 12345, haende: 7, vpip: 1, pfr: 0, aktiv: 'ja' },
      ],
    },
    { name: 'HÄNDE', columns: [{ key: 'a', header: '+Kopf' }, { key: 'b', header: 'Leer' }], rows: [] },
  ];
}

function oneSheet(columns, rows, name = 'Daten') {
  const zip = readZip(buildXlsx([{ name, columns, rows }], { created: CREATED }));
  return { zip, sheet: part(zip, 'xl/worksheets/sheet1.xml'), workbook: part(zip, 'xl/workbook.xml') };
}

// ------------------------------------------------------------------------------------------------ ZIP

test('ZIP: gültiger Container – Einträge, CRC, Größen und feste Zeitstempel 1980-01-01', () => {
  const bytes = buildXlsx(sampleSheets(), { created: CREATED });
  assert.ok(bytes instanceof Uint8Array);
  const zip = readZip(bytes);
  assert.deepEqual([...zip.keys()], [
    '[Content_Types].xml', '_rels/.rels', 'docProps/app.xml', 'docProps/core.xml', 'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml',
  ]);
  for (const [name, e] of zip) {
    assert.equal(e.method, 8, `${name}: deflate`);
    assert.equal(e.time, 0, `${name}: Uhrzeit 00:00:00`);
    assert.equal(e.date, (0 << 9) | (1 << 5) | 1, `${name}: Datum 1980-01-01`);
    DEC.decode(e.data); // gültiges UTF-8
    assert.ok(DEC.decode(e.data).startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'), `${name}: XML-Deklaration`);
  }
  const ct = part(zip, '[Content_Types].xml');
  for (let i = 1; i <= 3; i++) assert.ok(ct.includes(`PartName="/xl/worksheets/sheet${i}.xml"`));
  const rels = part(zip, 'xl/_rels/workbook.xml.rels');
  assert.ok(rels.includes('Target="worksheets/sheet3.xml"') && rels.includes('Target="styles.xml"'));
});

test('ZIP: CRC-32 – Tabelle und zlib stimmen überein, Prüfwert und Fortsetzung über Blöcke', () => {
  assert.equal(crc32Table(ENC.encode('123456789')), 0xcbf43926);
  assert.equal(crc32(ENC.encode('123456789')), 0xcbf43926);
  let x = 12345;
  const data = new Uint8Array(100_003).map(() => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x >>> 24; });
  assert.equal(crc32Table(data), zlib.crc32(data) >>> 0);
  assert.equal(crc32Table(data.subarray(50_000), crc32Table(data.subarray(0, 50_000))), crc32Table(data));
  assert.equal(crc32Table(new Uint8Array(0)), 0);
});

test('ZIP: Daten in Blöcken, UTF-8-Kennzeichen für Nicht-ASCII-Namen, doppelte Namen abgelehnt', () => {
  const zip = readZip(createZip([
    { name: 'a.txt', data: [ENC.encode('Hallo '), ENC.encode('Welt')] },
    { name: 'ä/ö.txt', data: ENC.encode('') },
  ]));
  assert.equal(part(zip, 'a.txt'), 'Hallo Welt');
  assert.equal(zip.get('a.txt').flags & 0x0800, 0);
  assert.equal(zip.get('ä/ö.txt').flags & 0x0800, 0x0800);
  assert.equal(zip.get('ä/ö.txt').data.length, 0);
  assert.throws(() => createZip([{ name: 'x', data: new Uint8Array(1) }, { name: 'x', data: new Uint8Array(1) }]), /doppelt/);
});

// ------------------------------------------------------------------------------------------------ XML-Inhalt

test('XLSX: Kopfzeile fett, Zahl als Zahl, leere Zelle, Fixierung, Autofilter, Zahlformate', () => {
  const { zip, sheet, workbook } = oneSheet(
    [{ key: 'name', header: 'Name' }, { key: 'bb', header: 'BB', type: 'number' }, { key: 'chips', header: 'Chips', type: 'int' },
      { key: 'anteil', header: 'Anteil', type: 'percent' }, { key: 'zeit', header: 'Zeit', type: 'date' }, { key: 'ok', header: 'OK' }],
    [{ name: 'Anna', bb: 1.5, chips: 1500, anteil: 0.25, zeit: new Date(Date.UTC(2026, 11, 7, 12)), ok: true },
      { name: 'Bernd', bb: null, chips: undefined, anteil: NaN, zeit: null, ok: false },
      { name: null, bb: -3, chips: -20, anteil: 1, zeit: '1900-03-01T00:00:00Z' }],
  );
  assert.ok(sheet.includes('<row r="1"><c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Name</t></is></c>'));
  assert.ok(sheet.includes('<c r="F1" s="1" t="inlineStr"><is><t xml:space="preserve">OK</t></is></c></row>'));
  assert.ok(sheet.includes('<c r="A2" t="inlineStr"><is><t xml:space="preserve">Anna</t></is></c><c r="B2"><v>1.5</v></c><c r="C2" s="4"><v>1500</v></c>'));
  assert.ok(sheet.includes('<c r="D2" s="5"><v>0.25</v></c>'));
  assert.ok(sheet.includes(`<c r="E2" s="6"><v>${Date.UTC(2026, 11, 7, 12) / 86400000 + 25569}</v></c>`));
  assert.ok(sheet.includes('<c r="E2" s="6"><v>46363.5</v></c>'), 'Excel-Seriennummer für 2026-12-07 12:00 UTC');
  assert.ok(sheet.includes('<c r="F2" t="b"><v>1</v></c>'));
  // Zeile 3: nur Name und Wahrheitswert, alle anderen leer (keine Zelle geschrieben)
  assert.ok(sheet.includes('<row r="3"><c r="A3" t="inlineStr"><is><t xml:space="preserve">Bernd</t></is></c><c r="F3" t="b"><v>0</v></c></row>'));
  assert.ok(sheet.includes('<row r="4"><c r="B4"><v>-3</v></c><c r="C4" s="4"><v>-20</v></c><c r="D4" s="5"><v>1</v></c><c r="E4" s="6"><v>61</v></c></row>'));
  assert.ok(sheet.includes('<dimension ref="A1:F4"/>'));
  assert.ok(sheet.includes('<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'));
  assert.ok(sheet.includes('<autoFilter ref="A1:F4"/>'));
  assert.ok(workbook.includes(`<definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Daten'!$A$1:$F$4</definedName>`));
  const styles = part(zip, 'xl/styles.xml');
  assert.ok(styles.includes('<font><b/>'));
  assert.ok(styles.includes('<numFmt numFmtId="164" formatCode="0.0%"/>'));
  assert.ok(styles.includes('<numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm:ss"/>'));
  assert.ok(!sheet.includes('<f>'));
  const core = part(zip, 'docProps/core.xml');
  assert.ok(core.includes('<dc:creator>PAI Handarchiv</dc:creator>'));
  assert.ok(core.includes('<dcterms:created xsi:type="dcterms:W3CDTF">2026-12-07T08:00:00Z</dcterms:created>'));
});

test('XLSX: Escaping von < > & " und Umlauten, Steuerzeichen entfernt, CR erhalten, _xHHHH_ geschützt', () => {
  const { sheet, workbook, zip } = oneSheet(
    [{ key: 't', header: 'Kopf <&> "x"' }],
    [{ t: '<b>Fett</b> & "Zitat" \'a\' Ä ö ü ß €' }, { t: 'a\u0000b\u0007c￿d\uD800e\u001Ff' }, { t: 'x\r\ny' },
      { t: '_x0041_ und _x005F_' }, { t: 'Karte 🂡' }, { t: '  Leerzeichen  ' }],
    'A&B <Blatt>',
  );
  assert.ok(sheet.includes('<t xml:space="preserve">Kopf &lt;&amp;&gt; &quot;x&quot;</t>'));
  assert.ok(sheet.includes('<t xml:space="preserve">&lt;b&gt;Fett&lt;/b&gt; &amp; &quot;Zitat&quot; \'a\' Ä ö ü ß €</t>'));
  assert.ok(sheet.includes('<t xml:space="preserve">abcdef</t>'));
  assert.ok(sheet.includes('<t xml:space="preserve">x&#13;\ny</t>'));
  assert.ok(sheet.includes('<t xml:space="preserve">_x005F_x0041_ und _x005F_x005F_</t>'));
  assert.ok(sheet.includes('<t xml:space="preserve">Karte 🂡</t>'));
  assert.ok(sheet.includes('<t xml:space="preserve">  Leerzeichen  </t>'));
  assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/.test(sheet));
  assert.ok(workbook.includes('<sheet name="A&amp;B &lt;Blatt&gt;" sheetId="1" r:id="rId1"/>'));
  assert.ok(workbook.includes("'A&amp;B &lt;Blatt&gt;'!$A$1:$A$7"));
  // Umlaute stehen als UTF-8 im Teil (keine Zeichenreferenzen)
  assert.ok(zip.get('xl/worksheets/sheet1.xml').data.includes(Buffer.from('Ä ö ü ß', 'utf8')));
});

test('XLSX: Formel-Injektion – Text mit = + - @ Tab CR bleibt Text (inlineStr, quotePrefix), nie Formel', () => {
  const evil = ['=1+1', '+1', '-1', '@A1', "=cmd|' /C calc'!A0", '=HYPERLINK("http://x","y")', '\t=1', '\r=1', '=SUMME(A1:A9)'];
  const { sheet } = oneSheet(
    [{ key: 'auto', header: '=Kopf' }, { key: 'text', header: 'Text', type: 'text' }, { key: 'n', header: 'Zahl', type: 'number' }],
    [...evil.map((v) => ({ auto: v, text: v, n: -5 })), { auto: 'harmlos', text: 'a=b', n: 1 }],
  );
  assert.ok(!sheet.includes('<f'), 'keine Formel-Elemente');
  assert.ok(sheet.includes('<c r="A1" s="2" t="inlineStr"><is><t xml:space="preserve">=Kopf</t></is></c>'));
  evil.forEach((v, i) => {
    const r = i + 2;
    const t = v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r/g, '&#13;');
    for (const col of ['A', 'B']) assert.ok(sheet.includes(`<c r="${col}${r}" s="3" t="inlineStr"><is><t xml:space="preserve">${t}</t></is></c>`), `${col}${r}: ${JSON.stringify(v)}`);
    assert.ok(sheet.includes(`<c r="C${r}"><v>-5</v></c>`), 'negative Zahl bleibt Zahl');
  });
  const last = evil.length + 2;
  assert.ok(sheet.includes(`<c r="A${last}" t="inlineStr"><is><t xml:space="preserve">harmlos</t></is></c>`));
  assert.ok(sheet.includes(`<c r="B${last}" t="inlineStr"><is><t xml:space="preserve">a=b</t></is></c>`));
});

// ------------------------------------------------------------------------------------------------ Blattnamen

test('XLSX: Blattnamen – verbotene Zeichen, 31 Zeichen, Apostrophe, Eindeutigkeit ohne Groß-/Kleinschreibung', () => {
  const names = sanitizeSheetNames([
    'Hände [2026]: a/b\\c*?', 'Daten', 'daten', 'DATEN', '', "'Zitat'", 'History', 'x'.repeat(40), 'x'.repeat(40), null,
    `${'a'.repeat(30)}😀`, '\u0001Tab\tName', 'Ä', 'ä',
  ]);
  assert.deepEqual(names, [
    'Hände _2026__ a_b_c__', 'Daten', 'daten (2)', 'DATEN (3)', 'Tabelle5', '_Zitat_', 'History (2)', 'x'.repeat(31),
    `${'x'.repeat(27)} (2)`, 'Tabelle10', 'a'.repeat(30), '_Tab_Name', 'Ä', 'ä (2)',
  ]);
  for (const n of names) {
    assert.ok(n.length >= 1 && n.length <= 31, n);
    assert.ok(!/[[\]:*?/\\]/.test(n) && !n.startsWith("'") && !n.endsWith("'"), n);
  }
  assert.equal(new Set(names.map((n) => n.toUpperCase())).size, names.length);

  const zip = readZip(buildXlsx([
    { name: "Bob's", columns: [{ key: 'a' }], rows: [] },
    { name: "bob's", columns: [{ key: 'a' }], rows: [{ a: 1 }] },
  ], { created: CREATED }));
  const wb = part(zip, 'xl/workbook.xml');
  assert.ok(wb.includes(`<sheet name="Bob's" sheetId="1" r:id="rId1"/><sheet name="bob's (2)" sheetId="2" r:id="rId2"/>`));
  assert.ok(wb.includes(`localSheetId="0" hidden="1">'Bob''s'!$A$1:$A$1</definedName>`));
  assert.ok(wb.includes(`localSheetId="1" hidden="1">'bob''s (2)'!$A$1:$A$2</definedName>`));
  assert.ok(part(zip, 'xl/worksheets/sheet1.xml').includes('<sheetView tabSelected="1" workbookViewId="0">'));
  assert.ok(part(zip, 'xl/worksheets/sheet2.xml').includes('<sheetView workbookViewId="0">'));
});

test('XLSX: Spaltenbuchstaben', () => {
  assert.deepEqual([0, 25, 26, 51, 52, 701, 702, 16383].map(columnLetter), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA', 'XFD']);
});

// ------------------------------------------------------------------------------------------------ Determinismus

test('XLSX: deterministisch – gleiche Eingaben und gleiches created ergeben gleiche Bytes', () => {
  const a = buildXlsx(sampleSheets(), { created: CREATED });
  const b = buildXlsx(sampleSheets(), { created: new Date(CREATED.getTime()) });
  assert.deepEqual(a, b);
  const c = buildXlsx(sampleSheets(), { created: new Date('2026-12-08T08:00:00Z') });
  assert.notDeepEqual(a, c);
  const d = buildXlsx(sampleSheets(), { created: CREATED, creator: 'Test' });
  assert.notDeepEqual(a, d);
  assert.ok(part(readZip(d), 'docProps/core.xml').includes('<dc:creator>Test</dc:creator>'));
});

// ------------------------------------------------------------------------------------------------ Spaltenbreiten

test('XLSX: Spaltenbreiten aus width oder geschätzt (8 bis 60)', () => {
  const { sheet } = oneSheet(
    [{ key: 'a', header: 'A', width: 25.5 }, { key: 'b', header: 'Kurz' }, { key: 'c', header: 'Lang' }, { key: 'd', header: 'Datum', type: 'date' }],
    [{ a: 'x', b: 'ab', c: 'y'.repeat(200), d: new Date(0) }, { b: 'Zeile eins\nZeile zwei ist länger' }],
  );
  assert.ok(sheet.includes('<col min="1" max="1" width="25.5" customWidth="1"/>'));
  assert.ok(sheet.includes(`<col min="2" max="2" width="${'Zeile zwei ist länger'.length + 2}" customWidth="1"/>`));
  assert.ok(sheet.includes('<col min="3" max="3" width="60" customWidth="1"/>'));
  assert.ok(sheet.includes('<col min="4" max="4" width="21" customWidth="1"/>'));
});

// ------------------------------------------------------------------------------------------------ Grenzen und Fehler

test('XLSX: Grenzen 1.048.576 Zeilen und 16.384 Spalten, deutsche Fehlermeldungen', () => {
  const cols = (n) => Array.from({ length: n }, (_, i) => ({ key: `k${i}` }));
  assert.throws(() => buildXlsx([{ name: 'x', columns: cols(MAX_COLUMNS + 1), rows: [] }]), (e) => e instanceof RangeError && /zu viele Spalten \(16385\).*höchstens 16\.384 Spalten/.test(e.message));
  const full = readZip(buildXlsx([{ name: 'x', columns: cols(MAX_COLUMNS), rows: [{ k16383: 1 }] }], { created: CREATED }));
  assert.ok(part(full, 'xl/worksheets/sheet1.xml').includes('<c r="XFD2"><v>1</v></c>'));
  // Zeilen: 1.048.576 Datenzeilen + Kopfzeile ist zu viel (Prüfung vor jeder Verarbeitung, daher genügt ein leeres Array)
  assert.throws(() => buildXlsx([{ name: 'x', columns: cols(1), rows: new Array(MAX_ROWS) }]), (e) => e instanceof RangeError && /zu viele Zeilen.*höchstens 1\.048\.576 Zeilen/.test(e.message));
  // 1.048.575 Datenzeilen bestehen die Grenzprüfung; der Fehler kommt erst bei der (leeren) ersten Zeile
  assert.throws(() => buildXlsx([{ name: 'x', columns: cols(1), rows: new Array(MAX_ROWS - 1) }]), /Datenzeile 1 ist kein Objekt/);
});

test('XLSX: Typfehler und ungültige Eingaben ergeben verständliche Fehler', () => {
  const sheet = (columns, rows) => [{ name: 'Hände', columns, rows }];
  assert.throws(() => buildXlsx([]), /mindestens ein Blatt/);
  assert.throws(() => buildXlsx(sheet([], [])), /mindestens eine Spalte/);
  assert.throws(() => buildXlsx(sheet([{ key: 'a', type: 'währung' }], [])), /unbekannten Typ „währung“/);
  assert.throws(() => buildXlsx(sheet([{ key: 'a', width: 0 }], [])), /ungültige Breite/);
  assert.throws(() => buildXlsx(sheet([{ key: 'a' }], null)), /„rows“ muss ein Array sein/);
  assert.throws(() => buildXlsx(sheet([{ key: 'a' }], []), { created: new Date('x') }), /gültiges Datum/);
  assert.throws(() => buildXlsx(sheet([{ key: 'pot', type: 'int' }], [{ pot: 1 }, { pot: 1.5 }])), /Blatt „Hände“, Spalte „pot“, Datenzeile 2: Ganzzahl erwartet, erhalten 1\.5/);
  assert.throws(() => buildXlsx(sheet([{ key: 'bb', type: 'number' }], [{ bb: '12' }])), /Zahl erwartet, erhalten „12“ \(Text\)/);
  assert.throws(() => buildXlsx(sheet([{ key: 'd', type: 'date' }], [{ d: 'kein Datum' }])), /ungültiges Datum/);
  assert.throws(() => buildXlsx(sheet([{ key: 'd', type: 'date' }], [{ d: '1900-02-28T00:00:00Z' }])), /außerhalb des darstellbaren Bereichs/);
  assert.throws(() => buildXlsx(sheet([{ key: 't' }], [{ t: 'x'.repeat(32_768) }])), /höchstens 32\.767 Zeichen/);
  assert.doesNotThrow(() => buildXlsx(sheet([{ key: 't' }], [{ t: 'x'.repeat(32_767) }])));
});

test('XLSX: großes Blatt (40.000 Zeilen) wird in Blöcken erzeugt und bleibt vollständig', () => {
  const rows = Array.from({ length: 40_000 }, (_, i) => ({ id: i + 1, name: `Spieler ${i + 1} – Ärger & <Test>`, wert: i / 7 }));
  const { sheet } = oneSheet([{ key: 'id', type: 'int' }, { key: 'name' }, { key: 'wert', type: 'number' }], rows);
  assert.equal(sheet.match(/<row /g).length, 40_001);
  assert.ok(sheet.includes(`<row r="40001"><c r="A40001" s="4"><v>40000</v></c>`));
  assert.ok(sheet.endsWith('</sheetData><autoFilter ref="A1:C40001"/></worksheet>'));
});

// ------------------------------------------------------------------------------------------------ CSV

test('CSV: BOM, Semikolon, CRLF, Quoting, Dezimalkomma, Datum, Wahrheitswerte', () => {
  const cols = [{ key: 'name', header: 'Name' }, { key: 'chips', header: 'Chips', type: 'int' }, { key: 'bb', header: 'BB', type: 'number' },
    { key: 'anteil', header: 'Anteil', type: 'percent' }, { key: 'zeit', header: 'Zeit', type: 'date' }, { key: 'aktiv', header: 'Aktiv' }];
  const csv = toCsv(cols, [
    { name: 'Müller; "Max"', chips: -200, bb: 2.5, anteil: 0.125, zeit: new Date(Date.UTC(2026, 11, 7, 14, 39, 5, 999)), aktiv: true },
    { name: 'Zeile1\nZeile2', chips: 0, bb: -0.5, anteil: null, zeit: null, aktiv: false },
    { name: 'Ä ö ü ß €', chips: 1500, bb: 1e-7, anteil: NaN, aktiv: 3.25 },
    { name: '', bb: 1e21, zeit: '2026-01-02T03:04:05Z' },
  ]);
  assert.equal(csv, '﻿Name;Chips;BB;Anteil;Zeit;Aktiv\r\n'
    + '"Müller; ""Max""";-200;2,5;0,125;2026-12-07 14:39:05;WAHR\r\n'
    + '"Zeile1\nZeile2";0;-0,5;;;FALSCH\r\n'
    + 'Ä ö ü ß €;1500;0,0000001;;;3,25\r\n'
    + ';;1000000000000000000000;;2026-01-02 03:04:05;\r\n');
  const plain = toCsv([{ key: 'a', header: 'A' }, { key: 'b', header: 'B', type: 'number' }], [{ a: 'x,y', b: 1.5 }, { a: 'z', b: 2 }], { sep: ',', bom: false });
  assert.equal(plain, 'A,B\r\n"x,y","1,5"\r\nz,2\r\n');
});

test('CSV: Formel-Injektion – Text mit = + - @ Tab CR erhält Apostroph, Zahlen bleiben unverändert', () => {
  const csv = toCsv([{ key: 't', header: '=Kopf' }, { key: 'n', header: 'N', type: 'number' }], [
    { t: '=1+1', n: -5 }, { t: '+49 170', n: -1.5 }, { t: '-x', n: 0 }, { t: '@SUM(A1)' }, { t: '\t=1' }, { t: '\r=1' },
    { t: "=cmd|' /C calc'!A0" }, { t: 'a=b' }, { t: '=A1;B1' },
  ], { bom: false });
  assert.equal(csv, "'=Kopf;N\r\n'=1+1;-5\r\n'+49 170;-1,5\r\n'-x;0\r\n'@SUM(A1);\r\n'\t=1;\r\n\"'\r=1\";\r\n'=cmd|' /C calc'!A0;\r\na=b;\r\n\"'=A1;B1\";\r\n");
});

test('CSV: Zahlformat ohne Exponent, Fehler bei falschen Typen und Trennern', () => {
  assert.deepEqual([1e-7, -1.5e-10, 1e21, 123.456, -0, 2 ** 53, 0.1 + 0.2].map(germanNumber),
    ['0,0000001', '-0,00000000015', '1000000000000000000000', '123,456', '0', '9007199254740992', '0,30000000000000004']);
  assert.throws(() => toCsv([{ key: 'a', type: 'int' }], [{ a: 2.5 }]), /CSV-Export, Spalte „a“, Datenzeile 1: Ganzzahl erwartet/);
  assert.throws(() => toCsv([{ key: 'a' }], [{ a: 1 }], { sep: '"' }), /„sep“/);
  assert.throws(() => toCsv([{ key: 'a' }], [null]), /Datenzeile 1 ist kein Objekt/);
  assert.throws(() => toCsv([], []), /mindestens eine Spalte/);
});

// ------------------------------------------------------------------------------------------------ openpyxl-Gegenprobe

const PY = process.env.XLSX_PYTHON;

test('XLSX: unabhängige Gegenprobe mit Python/openpyxl (3 Blätter: Werte, Typen, Namen, Kopfzeile, Fixierung, Autofilter)',
  { skip: PY ? false : 'XLSX_PYTHON nicht gesetzt (Python-Interpreter mit openpyxl) – Gegenprobe übersprungen' }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pai-xlsx-'));
    try {
      const file = path.join(dir, 'beispiel.xlsx');
      fs.writeFileSync(file, buildXlsx(sampleSheets(), { created: CREATED }));
      const res = spawnSync(PY, [CHECK_SCRIPT, file], { encoding: 'utf8' });
      assert.equal(res.status, 0, `xlsx_check.py fehlgeschlagen: ${res.error?.message ?? ''}${res.stderr}`);
      const out = JSON.parse(res.stdout);
      assert.equal(out.zip_ok, true, `zipfile.testzip meldet ${out.zip_bad_entry}`);
      assert.deepEqual(out.sheetnames, ['Hände', 'Statistik_ VPIP_PFR', 'HÄNDE (2)']);
      assert.equal(out.active, 'Hände');
      const [s1, s2, s3] = out.sheets;
      for (const [s, ref] of [[s1, 'A1:F8'], [s2, 'A1:F4'], [s3, 'A1:B1']]) {
        assert.equal(s.freeze_panes, 'A2', `${s.title}: Fixierung`);
        assert.equal(s.auto_filter, ref, `${s.title}: Autofilter`);
        assert.equal(s.dimensions, ref, `${s.title}: Bereich`);
        assert.ok(s.rows[0].every((c) => c.bold && c.type === 'str' && c.data_type === 's'), `${s.title}: Kopfzeile fett, Text`);
        for (const row of s.rows.slice(1)) assert.ok(row.every((c) => !c.bold && c.data_type !== 'f'), `${s.title}: keine Formeln, Daten nicht fett`);
      }
      const vt = (rows) => rows.map((r) => r.map((c) => [c.v, c.type]));
      const iso = (ms) => new Date(ms).toISOString().slice(0, 19);
      assert.deepEqual(vt(s1.rows), [
        [['Hand-Nr.', 'str'], ['Zeit (UTC)', 'str'], ['Position', 'str'], ['Pot', 'str'], ['Gewinn (BB)', 'str'], ['Notiz <&>"', 'str']],
        [[1, 'int'], ['2026-12-07T14:39:05.250000', 'datetime'], ['BTN', 'str'], [1500, 'int'], [2.5, 'float'], ['Ärger über Öl & Süßes <b>"x"</b>', 'str']],
        [[2, 'int'], ['2026-12-07T15:00:00', 'datetime'], [null, 'None'], [0, 'int'], [-1.25, 'float'], ['=SUMME(A1:A9)', 'str']],
        [[3, 'int'], [iso(Date.UTC(2025, 5, 30, 23, 59, 59)), 'datetime'], ['SB', 'str'], [300, 'int'], [null, 'None'], ['+49 170 1234567', 'str']],
        [[4, 'int'], [null, 'None'], ['BB', 'str'], [42, 'int'], [null, 'None'], ['-5', 'str']],
        [[5, 'int'], [null, 'None'], ['UTG', 'str'], [7, 'int'], [0, 'int'], ['@SUM(1+1) Steuerzeichen weg', 'str']],
        [[6, 'int'], [null, 'None'], ['CO', 'str'], [9, 'int'], [1e-7, 'float'], ['Zeile 1\nZeile 2\r\nZeile 3 🂡', 'str']],
        [[7, 'int'], [null, 'None'], ["=cmd|' /C calc'!A0", 'str'], [1, 'int'], [3, 'int'], ['\tTab am Anfang', 'str']],
      ]);
      assert.equal(iso(Date.UTC(2025, 5, 30, 23, 59, 59)), '2025-06-30T23:59:59');
      // Zahlformate und Formelschutz
      const fmt = (s, r, c) => s.rows[r][c].fmt;
      assert.equal(fmt(s1, 1, 0), '0');
      assert.equal(fmt(s1, 1, 1), 'yyyy-mm-dd hh:mm:ss');
      assert.equal(fmt(s1, 1, 4), 'General');
      for (const [r, c] of [[2, 5], [3, 5], [4, 5], [5, 5], [7, 2], [7, 5]]) {
        assert.equal(s1.rows[r][c].data_type, 's');
        assert.equal(s1.rows[r][c].quote_prefix, true, `quotePrefix für ${s1.rows[r][c].v}`);
      }
      assert.equal(s1.rows[1][5].quote_prefix, false);
      assert.equal(s1.widths.D, 12);
      assert.equal(s1.widths.F, 40);

      assert.deepEqual(vt(s2.rows), [
        [['Spieler', 'str'], ['Hände', 'str'], ['VPIP', 'str'], ['PFR', 'str'], ['Aktiv', 'str'], ['Seit', 'str']],
        [['Anna', 'str'], [120, 'int'], [0.25, 'float'], [0.183, 'float'], [true, 'bool'], ['2026-01-01T00:00:00', 'datetime']],
        [['Bernd', 'str'], [0, 'int'], [null, 'None'], [null, 'None'], [false, 'bool'], [null, 'None']],
        [['12345', 'str'], [7, 'int'], [1, 'int'], [0, 'int'], ['ja', 'str'], [null, 'None']],
      ]);
      assert.equal(fmt(s2, 1, 2), '0.0%');
      assert.equal(fmt(s2, 3, 3), '0.0%');
      assert.equal(fmt(s2, 1, 5), 'yyyy-mm-dd hh:mm:ss');
      assert.equal(s2.rows[1][4].data_type, 'b');

      assert.deepEqual(vt(s3.rows), [[['+Kopf', 'str'], ['Leer', 'str']]]);
      assert.equal(s3.rows[0][0].quote_prefix, true);
      assert.equal(s3.max_row, 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
