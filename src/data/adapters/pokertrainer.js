// Adapter: PokerTrainer-Sicherung (format "PokerTrainer-Backup", Version 2 = PokerTrainer 2.0, Version 3 = PokerTrainer 2.1)
// → pai.hand/1. Version 3 ergänzt Gegnerdatensätze (recent, cards, chg), halfLife und Coach-Details je Entscheidung; das
// Handformat (Datensatz v: 1) ist unverändert. PAI liest nur payload.hands (0.3.0, Prüfung der Versionskompatibilität).
// Geprüft (0.4.0, docs/INTEGRATION_BERICHT_0.4.md): PokerTrainer 2.1.0, 2.2.0 und 2.3.0 schreiben weiterhin Version 3 mit Hand-
// format 1; 2.2 ergänzt nur die Lerndaten (learning.pp), die PAI nicht liest. Die Prüfsumme des Trainers (FNV-1a über payload)
// wird nachgerechnet und in meta.checksum gemeldet ("ok" | "abweichend" | "fehlt"); abgelehnt wird je Hand nach eigener Prüfung.
// Übernommen werden nur abgeschlossene Hände mit ihren öffentlichen Informationen, den aufgedeckten
// Karten und den eigenen Karten des Nutzers. Coach-Bewertungen des PokerTrainers werden NICHT übernommen
// (Unabhängigkeit: PAI bewertet selbst).

import { SCHEMA } from '../../core/version.js';
import { validateHand } from '../hand.js';
import { fnv1aHex } from './pokertrainer-events.js';

export const NS = 'pokertrainer';
const TYPE_MAP = { sb: 'sb', bb: 'bb', fold: 'fold', check: 'check', call: 'call', bet: 'bet', raise: 'raise' };

/** Erkennt eine PokerTrainer-Sicherung. */
export function isPokerTrainerBackup(json) {
  return !!json && json.format === 'PokerTrainer-Backup' && json.payload && Array.isArray(json.payload.hands);
}

/**
 * Wandelt eine Sicherung um. Jede Hand wird vollständig geprüft; fehlerhafte Hände landen im
 * Fehlerprotokoll und werden nicht übernommen.
 * @returns {{hands:object[], errors:{index:number,id:string|null,error:string}[], meta:object}}
 */
export function fromPokerTrainerBackup(json, { file = null, importedAt = Date.now() } = {}) {
  if (!isPokerTrainerBackup(json)) throw new Error('Keine PokerTrainer-Sicherung (format "PokerTrainer-Backup" erwartet)');
  if (json.version !== 2 && json.version !== 3) throw new Error(`Nicht unterstützte Version ${json.version} (unterstützt: 2, 3)`);
  const hands = [], errors = [];
  let training = 0;
  json.payload.hands.forEach((rec, index) => {
    // Trainingshände (gescriptete Situationen mit ausgewählten Bot-Aktionen) sind kein Spielverhalten der Gegner und werden
    // nicht übernommen – wie die Schnittstelle, die sie ebenfalls nicht sendet (Prüfbefund C-7).
    if (rec && rec.training != null) { training++; return; }
    try {
      const h = convertHand(rec, { app: json.app, file, importedAt });
      const v = validateHand(h);
      if (!v.ok) errors.push({ index, id: rec && rec.id, error: v.errors.join('; ') });
      else hands.push(h);
    } catch (e) {
      errors.push({ index, id: rec && rec.id ? String(rec.id).slice(0, 80) : null, error: e.message });
    }
  });
  const checksum = typeof json.checksum !== 'string' ? 'fehlt' : fnv1aHex(JSON.stringify(json.payload)) === json.checksum ? 'ok' : 'abweichend';
  return { hands, errors, meta: { format: json.format, version: json.version, app: json.app, exported: json.exported, total: json.payload.hands.length, trainingSkipped: training, checksum } };
}

const SAFE_NAME = (s) => String(s ?? '').replace(/[^\p{L}\p{N} .'\-]/gu, '').slice(0, 40);

export function convertHand(rec, ctx = {}) {
  if (!rec || rec.v !== 1) throw new Error('Unbekannte Handversion');
  if (typeof rec.id !== 'string' || !/^[A-Za-z0-9_\-]{1,80}$/.test(rec.id)) throw new Error('Ungültige Hand-ID');
  const seats = rec.seats.map((s) => {
    if (typeof s.id !== 'string' || !/^[A-Za-z0-9_\-]{1,40}$/.test(s.id)) throw new Error('Ungültige Spieler-ID');
    return { seat: s.seat, player: s.id, name: SAFE_NAME(s.name), stack: s.start };
  });
  const commit = new Map();
  let street = -1;
  const actions = rec.actions.map((a) => {
    const type = TYPE_MAP[a.t];
    if (!type) throw new Error(`Unbekannter Aktionstyp ${a.t}`);
    if (a.st !== street) { street = a.st; commit.clear(); }
    const add = Number.isInteger(a.add) ? a.add : a.a;
    if ((type === 'fold' || type === 'check') && (add !== 0 || a.a !== 0)) throw new Error(`${type} mit Betrag`);
    const before = commit.get(a.s) || 0;
    const to = type === 'bet' || type === 'raise' ? a.a : before + add;
    commit.set(a.s, before + add);
    return { st: a.st, seat: a.s, type, amount: add, to, allIn: !!a.ai };
  });
  const collected = {};
  for (const s of rec.seats) collected[s.seat] = rec.won ? rec.won[s.seat] || 0 : 0;
  for (const r of rec.returned || []) collected[r.seat] = (collected[r.seat] || 0) + r.amount;
  return {
    schema: SCHEMA.hand,
    id: `${NS}:${rec.id}`,
    source: { ns: NS, handId: rec.id, origin: 'training', app: ctx.app || null, file: ctx.file || null, importedAt: ctx.importedAt || null },
    ts: rec.ts,
    game: { sb: rec.sb, bb: rec.bb, ante: 0 },
    button: rec.button,
    seats,
    hero: Number.isInteger(rec.heroSeat) ? rec.heroSeat : null,
    heroCards: rec.hero || null,
    actions,
    board: (rec.board || []).slice(),
    shown: (rec.shown || []).map((x) => ({ seat: x.seat, cards: x.cards })),
    result: { collected, rake: rec.rake || 0, showdown: !!rec.showdown },
  };
}

// Live-Handdatensatz der Schnittstelle (0.6.0 aus src/coach/compute.js hierher verlegt: Format des PokerTrainers, Befund A3)

const REC_KEYS = new Set(['v', 'id', 'ts', 'no', 'button', 'sb', 'bb', 'n', 'seats', 'actions', 'board', 'shown', 'won', 'returned', 'rake', 'showdown', 'heroSeat', 'hero']);
const SEAT_KEYS = new Set(['seat', 'id', 'name', 'pos', 'start']);
const ACT_KEYS = new Set(['st', 's', 't', 'a', 'add', 'ai']);

/**
 * Handdatensatz aus dem Ereignis "hand" der Schnittstelle prüfen (Positivliste aller Felder, auch verschachtelt) und in
 * pai.hand/1 umwandeln. Unbekannte Felder (z. B. Gegnerkarten, Seeds, Coach-Daten) führen zur Ablehnung.
 */
export function bridgeHandToPai(record, app = 'pokertrainer-bridge') {
  if (!record || typeof record !== 'object') throw new Error('Handdatensatz fehlt');
  for (const k of Object.keys(record)) if (!REC_KEYS.has(k)) throw new Error(`Unzulässiges Feld im Handdatensatz: ${k}`);
  for (const s of record.seats || []) for (const k of Object.keys(s)) if (!SEAT_KEYS.has(k)) throw new Error(`Unzulässiges Feld in seats: ${k}`);
  for (const a of record.actions || []) for (const k of Object.keys(a)) if (!ACT_KEYS.has(k)) throw new Error(`Unzulässiges Feld in actions: ${k}`);
  return convertHand(record, { app });
}
