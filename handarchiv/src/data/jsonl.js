// Modul A/I – Massenformat für Handhistorien: JSON Lines (eine Hand pai.hand/1 je Zeile), optional gzip-komprimiert,
// Pseudonymisierung vor der Weitergabe und Herkunftsangaben. Für spätere, zur Analyse berechtigte Handdaten.
//
// Grundsätze: Fehlerhafte oder unvollständige Datensätze werden mit Zeilennummer und Grund gemeldet, nie stillschweigend
// repariert. Die Herkunft (source.origin, app, file, importedAt) bleibt erhalten. Keine Live-Profile realer Spieler:
// Daten anderer Plattformen sind nicht vorgesehen (AGENTS.md, Grundsatz 1).

import { validateHand, knownFieldsOnly } from './hand.js';
import { sha256 } from '../core/hash.js';
import { SCHEMA } from '../core/version.js';

/** Hände → JSON Lines mit Kopfzeile. */
export function handsToJsonl(hands, header = {}) {
  return [JSON.stringify({ kind: 'header', format: 'pai.hands.jsonl/1', hand: SCHEMA.hand, count: hands.length, created: new Date().toISOString(), ...header }),
    ...hands.map((h) => JSON.stringify(h))].join('\n') + '\n';
}

/**
 * JSON Lines → geprüfte Hände. Herkunft wird ergänzt (file, importedAt), vorhandene Angaben bleiben.
 * @returns {{header:object|null, hands:object[], errors:{line:number, id:string|null, error:string}[], lines:number}}
 */
export function parseHandsJsonl(text, { file = null, importedAt = Date.now(), validate = true, maxLineChars = Infinity } = {}) {
  const out = { header: null, hands: [], errors: [], lines: 0 };
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    out.lines++;
    if (l.length > maxLineChars) { out.errors.push({ line: i + 1, id: null, error: `Zeile zu lang (${l.length} > ${maxLineChars} Zeichen)` }); continue; }
    let o;
    try { o = JSON.parse(l); } catch (e) { out.errors.push({ line: i + 1, id: null, error: `kein gültiges JSON (${e.message})` }); continue; }
    if (o && o.kind === 'header') { if (!out.header) out.header = o; else out.errors.push({ line: i + 1, id: null, error: 'zweite Kopfzeile' }); continue; }
    if (!o || o.schema !== SCHEMA.hand) { out.errors.push({ line: i + 1, id: o && o.id ? String(o.id).slice(0, 80) : null, error: `unbekanntes oder fehlendes Format (erwartet ${SCHEMA.hand})` }); continue; }
    const h = { ...o, source: { ...(o.source || {}), file: o.source && o.source.file ? o.source.file : file, importedAt: o.source && o.source.importedAt ? o.source.importedAt : importedAt } };
    if (validate) {
      const v = validateHand(h);
      if (!v.ok) { out.errors.push({ line: i + 1, id: String(h.id ?? '').slice(0, 80) || null, error: v.errors.join('; ') }); continue; }
    }
    out.hands.push(h);
  }
  return out;
}

/**
 * Pseudonymisierung für die Weitergabe: Spieler-IDs werden durch einen geheimen, gesalzenen Hash ersetzt (gleiche
 * Person ⇒ gleiches Pseudonym innerhalb eines Salzes), Namen entfernt, Dateinamen entfernt; optional eigene Karten
 * und aufgedeckte Karten entfernt. Hinweis: Das ist eine Pseudonymisierung, keine Anonymisierung – über Zeitpunkte,
 * Stacks und Abläufe können Hände verknüpft werden. Das Salz nicht mitveröffentlichen.
 */
export async function pseudonymizeHand(h, salt, { dropHeroCards = false, dropShown = false } = {}) {
  if (!salt || String(salt).length < 16) throw new Error('Salz mit mindestens 16 Zeichen erforderlich');
  const map = new Map();
  for (const s of h.seats) map.set(s.player, `p${(await sha256(`${salt}|${h.source.ns}|${s.player}`)).slice(0, 16)}`);
  const out = knownFieldsOnly(h); // Prüfbericht D, M-1: freie Zusatzfelder können Klarnamen enthalten
  out.seats = out.seats.map((s) => ({ ...s, player: map.get(s.player), name: '' }));
  // 0.6.0 (Prüfbefund G4): Eingangsweg und Zeitart bleiben erhalten (keine Klarnamen); nur Datei, Aufnahme-ID u. Ä. entfallen
  out.source = { ns: h.source.ns, handId: h.source.handId, origin: h.source.origin, ...(h.source.via ? { via: h.source.via } : {}), ...(h.source.time ? { time: { kind: h.source.time.kind } } : {}) };
  if (dropHeroCards) { out.heroCards = null; }
  if (dropShown) out.shown = [];
  return out;
}

/** gzip (CompressionStream, Browser und Node ≥ 18). */
export async function gzipText(text) {
  const cs = new CompressionStream('gzip');
  const stream = new Blob([text]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
/**
 * gzip entpacken mit Obergrenze der entpackten Größe (0.6.0, R2: früher unbegrenzt – eine kleine Datei konnte den Speicher füllen).
 * Bricht beim Überschreiten sofort ab (der Rest wird nicht entpackt).
 */
export async function gunzipText(bytes, maxBytes = 400 * 1048576) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts = []; let n = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > maxBytes) { await reader.cancel(); throw new Error(`entpackt größer als ${Math.round(maxBytes / 1048576)} MB – bitte aufteilen`); }
    parts.push(value);
  }
  const all = new Uint8Array(n); let off = 0; for (const p of parts) { all.set(p, off); off += p.length; }
  return new TextDecoder('utf-8', { fatal: true }).decode(all);
}
