// Gemeinsame Regeln für den Tabellenexport (XLSX und CSV): Spaltenprüfung, Typisierung der Zellwerte, Datumsumrechnung
// und die Erkennung von Text, der in Tabellenkalkulationen als Formel gedeutet werden könnte.
//
// Typregeln je Spalte (`type`):
// - fehlt:     automatisch nach Wert – endliche Zahl → Zahl, boolean → Wahrheitswert, Date → Datum, sonst Text.
// - 'text':    immer Text (Zahlen über String(), Date als ISO-8601, Objekte als JSON).
// - 'int':     Zahl, muss ganzzahlig sein (sonst Fehler; es wird nie gerundet).
// - 'number':  Zahl.
// - 'percent': Zahl als Anteil (0,25 = 25 %); der Wert bleibt der Anteil, nur die Anzeige ist Prozent.
// - 'date':    Date, Millisekunden seit 1970 (number) oder Zeichenkette für Date.parse. Ausgabe immer in UTC.
//              Zeichenketten ohne Zeitzone liest JavaScript als Ortszeit – Zeitangaben daher mit „Z“ oder Offset.
// - null/undefined, leere Zeichenkette und nicht endliche Zahlen (NaN, ±Infinity) ergeben eine leere Zelle.
// - Zahlspalten akzeptieren nur Werte vom Typ number (keine Zahl-Zeichenketten); Verstöße ergeben einen Fehler mit
//   Blatt, Spalte und Datenzeile.

export const COLUMN_TYPES = Object.freeze(['text', 'int', 'number', 'percent', 'date']);

/** Text mit diesem Anfang könnte als Formel/DDE gedeutet werden (Formel-Injektion): = + - @ Tabulator Wagenrücklauf. */
export const FORMULA_START = /^[=+\-@\t\r]/;

const MS_PER_DAY = 86_400_000;
/** Kleinstes darstellbares Datum: 1900-03-01 (davor rechnet Excel wegen des 29.02.1900 falsch). */
export const MIN_DATE_MS = Date.UTC(1900, 2, 1);
/** Größtes darstellbares Datum: 9999-12-31 23:59:59.999. */
export const MAX_DATE_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

const EMPTY = Object.freeze({ kind: 'empty', value: null });

/**
 * @typedef {'text'|'int'|'number'|'percent'|'date'} ColumnType
 * @typedef {{ key: string|number, header?: string, width?: number, type?: ColumnType }} Column
 * @typedef {{ kind: 'empty', value: null }
 *   | { kind: 'text', value: string }
 *   | { kind: 'int'|'number'|'percent', value: number }
 *   | { kind: 'date', value: Date }
 *   | { kind: 'boolean', value: boolean }} Cell
 */

/**
 * Prüft die Spaltendefinitionen.
 * @param {Column[]} columns
 * @param {string} where Ort für Fehlermeldungen, z. B. „Blatt „Hände““
 */
export function validateColumns(columns, where) {
  if (!Array.isArray(columns) || columns.length === 0) throw new TypeError(`${where}: mindestens eine Spalte erforderlich.`);
  for (let i = 0; i < columns.length; i++) {
    const c = columns[i];
    if (!c || typeof c !== 'object') throw new TypeError(`${where}: Spalte ${i + 1} ist kein Objekt.`);
    if (typeof c.key !== 'string' && typeof c.key !== 'number') throw new TypeError(`${where}: Spalte ${i + 1} hat keinen gültigen Schlüssel (key).`);
    if (c.type !== undefined && !COLUMN_TYPES.includes(c.type)) {
      throw new TypeError(`${where}: Spalte „${c.key}“ hat den unbekannten Typ „${c.type}“ (erlaubt: ${COLUMN_TYPES.join(', ')}).`);
    }
  }
}

/** Kopfzeilentext einer Spalte (`header`, sonst der Schlüssel). */
export const headerText = (c) => textOf(c.header ?? c.key);

/**
 * Wandelt einen Rohwert nach dem Spaltentyp in eine typisierte Zelle.
 * @param {ColumnType|undefined} type
 * @param {unknown} value
 * @param {() => string} where liefert den Ort für Fehlermeldungen (nur im Fehlerfall aufgerufen)
 * @returns {Cell}
 */
export function normalizeCell(type, value, where) {
  if (value === null || value === undefined) return EMPTY;
  switch (type) {
    case undefined:
      if (typeof value === 'number') return Number.isFinite(value) ? { kind: 'number', value } : EMPTY;
      if (typeof value === 'boolean') return { kind: 'boolean', value };
      if (value instanceof Date) return { kind: 'date', value: toDate(value, where) };
      return textCell(value);
    case 'text':
      return textCell(value);
    case 'int':
    case 'number':
    case 'percent':
      if (typeof value !== 'number') throw new TypeError(`${where()}: Zahl erwartet, erhalten ${describe(value)}.`);
      if (!Number.isFinite(value)) return EMPTY;
      if (type === 'int' && !Number.isInteger(value)) throw new TypeError(`${where()}: Ganzzahl erwartet, erhalten ${value}.`);
      return { kind: type, value };
    case 'date':
      return { kind: 'date', value: toDate(value, where) };
    default:
      throw new TypeError(`${where()}: unbekannter Spaltentyp „${type}“.`);
  }
}

function textCell(value) {
  const s = textOf(value);
  return s === '' ? EMPTY : { kind: 'text', value: s };
}

/** Textdarstellung beliebiger Werte (Date → ISO-8601, Objekte → JSON). */
export function textOf(value) {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  if (typeof value === 'object') {
    try {
      const j = JSON.stringify(value);
      if (typeof j === 'string') return j;
    } catch { /* zyklisch oder BigInt: String() unten */ }
  }
  return String(value);
}

/**
 * Datum prüfen und vereinheitlichen.
 * @param {unknown} value Date, Millisekunden seit 1970 oder Zeichenkette
 * @param {() => string} where
 * @returns {Date}
 */
export function toDate(value, where) {
  let ms;
  if (value instanceof Date) ms = value.getTime();
  else if (typeof value === 'number') ms = value;
  else if (typeof value === 'string') ms = Date.parse(value);
  else throw new TypeError(`${where()}: Datum erwartet, erhalten ${describe(value)}.`);
  if (!Number.isFinite(ms)) throw new TypeError(`${where()}: ungültiges Datum ${describe(value)}.`);
  if (ms < MIN_DATE_MS || ms > MAX_DATE_MS) throw new RangeError(`${where()}: Datum ${describe(value)} liegt außerhalb des darstellbaren Bereichs 1900-03-01 bis 9999-12-31.`);
  return new Date(ms);
}

/** Excel-Seriennummer (1900-Datumssystem, UTC) für ein Datum ab 1900-03-01. */
export const excelSerial = (d) => d.getTime() / MS_PER_DAY + 25569;

/** „JJJJ-MM-TT hh:mm:ss“ in UTC (Millisekunden werden abgeschnitten). */
export function formatDateUtc(d) {
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getUTCFullYear(), 4)}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

/** Kurze Beschreibung eines Werts für Fehlermeldungen. */
export function describe(value) {
  if (typeof value === 'string') return `„${value.length > 40 ? `${value.slice(0, 40)}…` : value}“ (Text)`;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return `${String(value)} (${typeof value})`;
  return typeof value;
}
