// Module A/I (0.3.0, Arbeitspaket 10) – Import historischer, zur Analyse berechtigter Handdaten.
//
// Ablauf: Berechtigung bestätigen → Größe prüfen → (gzip entpacken) → Prüfsumme der Datei → Zeilen einzeln parsen und prüfen
// (Format, Regeln, Auszahlung; Fehler mit Zeilennummer, nie stillschweigend repariert) → verdeckte Referenzinformation
// (`oracle`) und nicht vorgesehene Herkunft ablehnen → optional pseudonymisieren → Dubletten/Konflikte über die
// Inhalts-Prüfsumme (OpponentMemory.ingest) → Importprotokoll im Speicher-Log (Herkunft, Prüfsumme, Zählwerte).
//
// Liegt hier und nicht in src/data, weil der Import das Gedächtnis (D/I) nutzt; src/data (A) bleibt ohne Abhängigkeit von D/I.
// Grundsatz (AGENTS.md): keine Daten realer Spieler ohne Berechtigung, keine Daten fremder Plattformen.

import { parseHandsJsonl, pseudonymizeHand, gunzipText } from '../data/jsonl.js';
import { sha256 } from '../core/hash.js';
import { VERSION } from '../core/version.js';

export const IMPORT_FORMAT = 'pai.import-report/1';
// 0.6.0 (R2): 400 MB – unterhalb der Textgrenze von V8 (≈ 512 MB Zeichen), gilt für Datei und entpackten Inhalt
export const IMPORT_LIMITS = { maxBytes: 400 * 1024 * 1024, maxLineChars: 200000, maxErrorsListed: 1000 };
export const ALLOWED_ORIGINS = ['import', 'training', 'simulation'];

async function sha256Bytes(bytes) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const isGzip = (b) => b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b;

/**
 * @param {import('./memory.js').OpponentMemory} memory
 * @param {string|Uint8Array} input  JSON Lines (`pai.hands.jsonl/1`), als Text oder Bytes (gzip wird erkannt)
 * @param {{authorized:boolean, purpose?:string, file?:string, salt?:string, dropHeroCards?:boolean, dropShown?:boolean,
 *          dryRun?:boolean, now?:number, limits?:object, allowedOrigins?:string[]}} o
 * @returns {Promise<object>} Importbericht `pai.import-report/1`
 */
export async function importHistory(memory, input, o = {}) {
  if (o.authorized !== true) throw new Error('Import nur für zur Analyse berechtigte Handdaten: Berechtigung ausdrücklich bestätigen (authorized: true)');
  const L = { ...IMPORT_LIMITS, ...(o.limits || {}) };
  const allowed = o.allowedOrigins || ALLOWED_ORIGINS;
  const now = o.now ?? Date.now();
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  if (bytes.length > L.maxBytes) throw new Error(`Datei zu groß (${bytes.length} Bytes, Grenze ${L.maxBytes}); bitte aufteilen`);
  const fileSha256 = await sha256Bytes(bytes);
  const gz = isGzip(bytes);
  let text;
  try { text = gz ? await gunzipText(bytes, L.maxBytes) : new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { throw new Error(`Datei nicht lesbar (${gz ? 'gzip' : 'UTF-8'}): ${e.message}`); }
  const pseud = !!o.salt;
  const fileLabel = pseud ? null : (o.file ? String(o.file).split(/[\\/]/).pop() : null);
  const parsed = parseHandsJsonl(text, { file: fileLabel, importedAt: now, maxLineChars: L.maxLineChars });
  const errors = [...parsed.errors];
  const warnings = [];
  if (!parsed.header) warnings.push('keine Kopfzeile (pai.hands.jsonl/1)');
  else if (parsed.header.format !== 'pai.hands.jsonl/1') warnings.push(`unbekanntes Kopfformat ${parsed.header.format}`);
  const dataLines = parsed.lines - (parsed.header ? 1 : 0);
  if (parsed.header && Number.isInteger(parsed.header.count) && parsed.header.count !== dataLines) warnings.push(`Kopfzeile nennt ${parsed.header.count} Hände, die Datei enthält ${dataLines} Datenzeilen`);
  let hands = [];
  for (const h of parsed.hands) {
    if (h.oracle !== undefined) { errors.push({ line: null, id: h.id, error: 'enthält verdeckte Referenzinformation (oracle) – für Analysen nicht zulässig' }); continue; }
    if (!allowed.includes(h.source.origin)) { errors.push({ line: null, id: h.id, error: `Herkunft „${h.source.origin}“ nicht vorgesehen (erlaubt: ${allowed.join(', ')})` }); continue; }
    hands.push(h);
  }
  if (pseud) hands = await Promise.all(hands.map((h) => pseudonymizeHand(h, o.salt, { dropHeroCards: !!o.dropHeroCards, dropShown: !!o.dropShown })));
  const report = {
    format: IMPORT_FORMAT, app: VERSION, startedAt: new Date(now).toISOString(), dryRun: !!o.dryRun,
    file: fileLabel, fileSha256, bytes: bytes.length, gzip: gz, header: parsed.header ? { format: parsed.header.format, count: parsed.header.count ?? null, created: parsed.header.created ?? null } : null,
    authorized: true, purpose: o.purpose ? String(o.purpose).slice(0, 200) : null,
    pseudonymized: pseud ? { saltFingerprint: (await sha256(`pai-salt-fingerprint|${o.salt}`)).slice(0, 12), dropHeroCards: !!o.dropHeroCards, dropShown: !!o.dropShown } : null,
    lines: dataLines, valid: hands.length, invalid: errors.length, warnings,
    added: 0, duplicates: 0, conflicts: [], rejectedByMemory: [],
    errors: errors.slice(0, L.maxErrorsListed), errorsTruncated: Math.max(0, errors.length - L.maxErrorsListed),
  };
  if (o.dryRun) {
    let exists = 0;
    for (const h of hands) if (await memory.b.hasHand(h.id)) exists++;
    report.alreadyStored = exists;
  } else if (hands.length) {
    const r = await memory.ingest(hands);
    report.added = r.added; report.duplicates = r.duplicates; report.conflicts = r.conflicts.map((c) => c.id); report.rejectedByMemory = r.rejected;
  }
  report.finishedAt = new Date().toISOString();
  if (!o.dryRun) {
    await memory.b.appendLog({ ts: Date.now(), kind: 'import', format: IMPORT_FORMAT, file: fileLabel, fileSha256, lines: report.lines, valid: report.valid,
      invalid: report.invalid, added: report.added, duplicates: report.duplicates, conflicts: report.conflicts.length, pseudonymized: !!pseud,
      saltFingerprint: report.pseudonymized?.saltFingerprint ?? null, purpose: report.purpose });
  }
  return report;
}
