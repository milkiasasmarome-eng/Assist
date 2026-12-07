// Minimaler ZIP-Schreiber (PKZIP 2.0, Verfahren „deflate“) für Office-Open-XML-Container, ohne externe Pakete.
//
// Eigenschaften:
// - Deterministisch: Datum/Uhrzeit aller Einträge ist fest 1980-01-01 00:00:00 (kleinster DOS-Zeitstempel), keine
//   Extrafelder, keine Kommentare, feste Kompressionsstufe 6. Gleiche Einträge ⇒ gleiche Bytes (bei gleicher
//   zlib-Version; eine andere zlib-Version kann anders komprimieren, der entpackte Inhalt bleibt gleich).
// - Kein ZIP64: Einträge und Archiv müssen unter 4 GiB bleiben, höchstens 65.535 Einträge – sonst Fehler.
// - Eintragsnamen werden als UTF-8 gekennzeichnet (Bit 11), sobald sie Nicht-ASCII-Zeichen enthalten.

import zlib from 'node:zlib';

const ENC = new TextEncoder();
const DOS_TIME = 0; // 00:00:00
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01 (Jahr ab 1980, Monat, Tag)
const MAX_U32 = 0xffffffff;
const DEFLATE_LEVEL = 6;

let TABLE = null;

/**
 * CRC-32 (IEEE 802.3, Polynom 0xEDB88320) über eine eigene Tabelle. Rückfall, falls zlib.crc32 fehlt (Node < 22.2).
 * @param {Uint8Array} data
 * @param {number} [prev=0] bisheriger CRC-Wert (für Fortsetzung über mehrere Blöcke)
 * @returns {number} vorzeichenlose 32-Bit-Zahl
 */
export function crc32Table(data, prev = 0) {
  if (!TABLE) {
    TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      TABLE[n] = c >>> 0;
    }
  }
  let c = (prev ^ MAX_U32) >>> 0;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ MAX_U32) >>> 0;
}

/**
 * CRC-32 über zlib.crc32, falls vorhanden, sonst über die eigene Tabelle.
 * @param {Uint8Array} data
 * @param {number} [prev=0]
 * @returns {number}
 */
export const crc32 = typeof zlib.crc32 === 'function' ? (data, prev = 0) => zlib.crc32(data, prev) >>> 0 : crc32Table;

/**
 * Baut ein ZIP-Archiv.
 * @param {{ name: string, data: Uint8Array | Uint8Array[] }[]} entries Einträge in der gewünschten Reihenfolge;
 *   `data` darf in Blöcken übergeben werden (vermeidet übergroße Zeichenketten beim Erzeugen).
 * @returns {Uint8Array}
 */
export function createZip(entries) {
  if (!Array.isArray(entries)) throw new TypeError('ZIP: Einträge müssen als Array übergeben werden.');
  if (entries.length > 0xffff) throw new RangeError(`ZIP: höchstens 65.535 Einträge möglich (ZIP64 wird nicht unterstützt), erhalten ${entries.length}.`);
  const seen = new Set();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    if (typeof name !== 'string' || name === '' || name.startsWith('/') || name.includes('\\')) throw new TypeError(`ZIP: ungültiger Eintragsname „${name}“.`);
    if (seen.has(name)) throw new Error(`ZIP: Eintrag „${name}“ ist doppelt vorhanden.`);
    seen.add(name);
    const chunks = Array.isArray(data) ? data : [data];
    let crc = 0;
    let size = 0;
    for (const ch of chunks) {
      if (!(ch instanceof Uint8Array)) throw new TypeError(`ZIP: Daten für „${name}“ müssen Uint8Array sein.`);
      crc = crc32(ch, crc);
      size += ch.length;
    }
    const raw = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, size);
    const packed = zlib.deflateRawSync(raw, { level: DEFLATE_LEVEL });
    if (size > MAX_U32 || packed.length > MAX_U32) throw new RangeError(`ZIP: Eintrag „${name}“ ist größer als 4 GiB (ZIP64 wird nicht unterstützt).`);
    const nameBytes = ENC.encode(name);
    const flags = /[^\x20-\x7e]/.test(name) ? 0x0800 : 0;

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // Signatur lokaler Dateikopf
    lv.setUint16(4, 20, true); // benötigte Version 2.0
    lv.setUint16(6, flags, true);
    lv.setUint16(8, 8, true); // deflate
    lv.setUint16(10, DOS_TIME, true);
    lv.setUint16(12, DOS_DATE, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, packed.length, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // keine Extrafelder
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); // Signatur zentraler Verzeichniseintrag
    cv.setUint16(4, 20, true); // erstellt mit Version 2.0 (MS-DOS)
    cv.setUint16(6, 20, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, 8, true);
    cv.setUint16(12, DOS_TIME, true);
    cv.setUint16(14, DOS_DATE, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, packed.length, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    // 30: Extrafeld-, 32: Kommentarlänge, 34: Startdiskette, 36: interne, 38: externe Attribute – alle 0
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    locals.push(local, packed);
    centrals.push(central);
    offset += local.length + packed.length;
    if (offset > MAX_U32) throw new RangeError('ZIP: Archiv ist größer als 4 GiB (ZIP64 wird nicht unterstützt).');
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0);
  if (offset + cdSize + 22 > MAX_U32) throw new RangeError('ZIP: Archiv ist größer als 4 GiB (ZIP64 wird nicht unterstützt).');
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); // Signatur Ende des zentralen Verzeichnisses
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const parts = [...locals, ...centrals, end];
  const total = offset + cdSize + 22;
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  return out;
}
