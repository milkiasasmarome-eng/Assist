// Modul H – eigene Berechnung einer Coach-Empfehlung aus einem Trainer-Ereignis (Web Worker oder Node).
// Eingabe: nur das Ereignis (Wissen des Spielers) und PAIs eigene Gegnerprofile. Keine Daten des Trainer-Coaches.
import { fromTrainerDecision } from '../strategy/view.js';
import { decide } from '../strategy/engine.js';
import { configFor, mlMatches } from '../strategy/config.js';
import { calibratorFor } from '../strategy/calibrators.js';

// Konfiguration aus src/strategy/config.js: STANDARD mit funktionsfähigem ML-Modell, sonst der validierte Rückfall FALLBACK
/** Ist das übergebene ML-Objekt nutzbar (geladen, kompatibel)? Ein beschädigtes Modell liefert source !== 'active'. */
// Prüfbefund B3 (0.4.0): zusätzlich muss die geladene Version die der Konfiguration sein (z. B. nicht bayes-v1 nach einem rollback)
// Prüfbefund B3 (0.4.0): ML nur, wenn die geladene Brücke genau das Modell der Konfiguration ist (Quelle, Version, Prüfsumme)
export const mlUsable = (ml) => mlMatches(ml, configFor(true));

/**
 * Konfiguration, mit der computeDecision bei diesem ML-Objekt entscheidet – ohne die entscheidungsabhängige Angabe `targeted`.
 * computeDecision baut result.config daraus; der Worker meldet sie der Oberfläche vor der ersten Entscheidung (Prüfbefund B4:
 * die Anzeige folgt der Engine, nicht dem Ladezustand des Modells).
 * @returns {{C:object, useMl:boolean, cal:object|null, config:object}}
 */
export function engineConfig(ml, o = {}) {
  const useMl = mlUsable(ml);
  const C = configFor(useMl);
  const cal = o.calibration !== false ? calibratorFor(C) : null;
  const config = { strategy: C.id, label: C.label, validated: C.validated, fallback: C !== configFor(true), mlModel: useMl ? (ml.version || C.mlModel) : null,
    robustRule: o.robustRule || C.robustRule, reraise: C.reraise, features: C.features, calibration: cal ? cal.version : null };
  return { C, useMl, cal, config };
}

/**
 * @param {object} ev  Entscheidungsereignis "pai-events-v1"
 * @param {{profiles?:Object<string,object>, mode?:string, samples?:number, ml?:object}} o  profiles: rohe PAI-Profile je Schlüssel
 */
export function computeDecision(ev, o = {}) {
  const view = fromTrainerDecision(ev);
  const profiles = new Map(Object.entries(o.profiles || {}));
  const samples = Math.min(20000, Math.max(200, Number(o.samples) || 1500)); // begrenzt (Prüfrunde 3, N-7)
  const { C, useMl, cal, config } = engineConfig(o.ml, o);
  const hyps = o.hypotheses && C.targeted ? new Map(Object.entries(o.hypotheses)) : null;
  const result = decide(view, { mode: ['base', 'adaptive', 'robust'].includes(o.mode) ? o.mode : C.mode, profiles, samples, seed: String(ev.decisionId), explain: true, ml: useMl ? o.ml : null, extraTo: o.extraTo || null,
    hypotheses: hyps, now: o.now ?? (Number.isFinite(ev.ts) ? ev.ts : Date.now()), robustRule: o.robustRule || C.robustRule, reraise: C.reraise, foldCalibration: cal, features: C.features });
  // Zählt die belastbaren Muster, die das Range-Modell tatsächlich nutzt: nur Gegner noch im Pot, nicht im Basismodus (C-12)
  const mode = ['base', 'adaptive', 'robust'].includes(o.mode) ? o.mode : 'robust';
  const live = new Set(view.players.filter((p) => p.seat !== view.hero && !p.folded).map((p) => p.key));
  const used = mode === 'base' || !hyps ? 0 : [...hyps.entries()].filter(([k]) => live.has(k)).reduce((a, [, c]) => a + Object.keys(c || {}).length, 0);
  result.config = { ...config, targeted: used };
  return {
    result,
    view: {
      street: view.street, bb: view.bb, hole: view.hole, board: view.board, legal: view.legal, hero: view.hero,
      players: view.players.map((p) => ({ seat: p.seat, key: p.key, pos: p.pos, stack: p.stack, commit: p.commit, folded: p.folded })),
    },
  };
}

/** Schlüssel der Gegner eines Ereignisses (für das Laden ihrer Profile). */
export const opponentKeys = (ev, ns = 'pokertrainer') => ev.seats.filter((s) => s.seat !== ev.heroSeat).map((s) => `${ns}/${s.id}`);

import { convertHand } from '../data/adapters/pokertrainer.js';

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
