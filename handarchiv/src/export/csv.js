// Export einer Tabelle als CSV für deutsches Excel: Semikolon als Trenner, UTF-8 mit BOM, Zeilenende CRLF (auch nach der
// letzten Zeile), Dezimalkomma bei Zahlen mit Nachkommastellen.
//
// Festlegungen (Typregeln wie in common.js):
// - Felder werden in "…" gesetzt, wenn sie Trenner, Anführungszeichen, CR oder LF enthalten; " wird verdoppelt.
// - Formel-Injektion: Textwerte (auch Kopfzeilen), die mit = + - @, Tabulator oder CR beginnen, erhalten ein
//   vorangestelltes Apostroph ('). Echte Zahlen (auch negative) sind keine Textwerte und bleiben unverändert.
// - Zahlen ohne Exponentenschreibweise; ganze Zahlen ohne Tausendertrennzeichen. 'percent' wird als Anteil ausgegeben
//   (0,25), nicht als „25 %“, damit kein Wert gerundet wird.
// - Datum: „JJJJ-MM-TT hh:mm:ss“ in UTC (Sekundengenauigkeit), das deutsche Excel als Datum erkennt.
// - Wahrheitswerte (nur bei Spalten ohne Typ): WAHR / FALSCH.
// - Leere Werte (null, undefined, '', NaN, ±Infinity) ergeben ein leeres Feld.

import { validateColumns, normalizeCell, headerText, formatDateUtc, FORMULA_START } from './common.js';

/**
 * Tabelle → CSV-Text.
 * @param {import('./common.js').Column[]} columns Spalten (`width` wird ignoriert)
 * @param {object[]} rows Datenzeilen
 * @param {{ sep?: string, bom?: boolean }} [options] `sep`: Feldtrenner (Standard „;“), `bom`: UTF-8-BOM voranstellen
 * @returns {string}
 */
export function toCsv(columns, rows, { sep = ';', bom = true } = {}) {
  validateColumns(columns, 'CSV-Export');
  if (!Array.isArray(rows)) throw new TypeError('CSV-Export: „rows“ muss ein Array sein.');
  if (typeof sep !== 'string' || sep === '' || /["\r\n]/.test(sep)) {
    throw new TypeError('CSV-Export: „sep“ muss ein nicht leerer Text ohne Anführungszeichen, CR und LF sein.');
  }
  const quote = (s) => (s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const text = (s) => quote(FORMULA_START.test(s) ? `'${s}` : s);
  const keys = columns.map((c) => c.key);
  const types = columns.map((c) => c.type);
  const lines = [columns.map((c) => text(headerText(c))).join(sep)];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row === null || typeof row !== 'object') throw new TypeError(`CSV-Export: Datenzeile ${i + 1} ist kein Objekt.`);
    const fields = new Array(keys.length);
    for (let j = 0; j < keys.length; j++) {
      const cell = normalizeCell(types[j], row[keys[j]], () => `CSV-Export, Spalte „${keys[j]}“, Datenzeile ${i + 1}`);
      switch (cell.kind) {
        case 'empty': fields[j] = ''; break;
        case 'text': fields[j] = text(cell.value); break;
        case 'int': case 'number': case 'percent': fields[j] = quote(germanNumber(cell.value)); break;
        case 'date': fields[j] = formatDateUtc(cell.value); break;
        case 'boolean': fields[j] = cell.value ? 'WAHR' : 'FALSCH'; break;
      }
    }
    lines.push(fields.join(sep));
  }
  return (bom ? '﻿' : '') + lines.join('\r\n') + '\r\n';
}

/** Zahl mit Dezimalkomma, ohne Exponentenschreibweise (kürzeste exakte Darstellung wie String()). */
export function germanNumber(n) {
  return plainDecimal(n).replace('.', ',');
}

/** String(n) ohne Exponent: 1e-7 → „0.0000001“, 1e21 → „1000000000000000000000“. */
function plainDecimal(n) {
  const s = String(n);
  const e = s.indexOf('e');
  if (e < 0) return s;
  const neg = s[0] === '-';
  const mant = s.slice(neg ? 1 : 0, e);
  const exp = Number(s.slice(e + 1));
  const dot = mant.indexOf('.');
  const digits = dot < 0 ? mant : mant.slice(0, dot) + mant.slice(dot + 1);
  const point = (dot < 0 ? mant.length : dot) + exp; // Position des Kommas in `digits`
  let out;
  if (point <= 0) out = `0.${'0'.repeat(-point)}${digits}`;
  else if (point >= digits.length) out = digits + '0'.repeat(point - digits.length);
  else out = `${digits.slice(0, point)}.${digits.slice(point)}`;
  return (neg ? '-' : '') + out;
}
