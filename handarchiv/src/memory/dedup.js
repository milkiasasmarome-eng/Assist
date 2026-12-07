// Quellenübergreifender Dublettenschutz (0.6.0, AP4/B6). Dieselbe Hand kann über mehrere Wege kommen: reguläres Handprotokoll und
// zusätzlich Bildauswertung derselben Partie, zwei Aufzeichnungen derselben Partie, wiederholter Import. Die Hand-ID unterscheidet
// sich dann (Namensraum, Aufnahme-ID). Regeln (konservativ; im Zweifel nie zusammenführen und nie doppelt zählen):
//  R1 gleiche vollständige Hand (Inhaltsschlüssel B: Plätze mit Namen und Startstacks, Button, Blinds, Aktionen, erreichtes Board,
//     Auszahlung) aus einem anderen Namensraum derselben Trainerfamilie ⇒ eindeutige Dublette, nicht erneut gezählt.
//  R2 gleiche Partie-Koordinaten (Familie, Spiel, Hand) und gleiche Ausgangslage (Zustandsschlüssel A: Plätze, Namen, Stacks, Button,
//     Blinds), aber anderer Verlauf ⇒ widersprüchlich ⇒ zur Prüfung zurückgestellt (z. B. Lesefehler einer Aufzeichnung).
//  R3 gleiche vollständige Hand im selben Namensraum mit gleichen Partie-Koordinaten (zweite Aufzeichnung derselben Partie) ⇒ Dublette.
//  R4 gleiche vollständige Hand aus einer anderen Familie ⇒ unklar ⇒ zur Prüfung zurückgestellt.
// Ohne Partie-Koordinaten gelten innerhalb eines Namensraums die Hand-IDs (eigener Trainer, Simulation, Handhistorien).
// Pseudonymisierte Importe ändern Namen und sind deshalb bewusst nicht mit Klarnamen-Quellen verknüpfbar.
import { canonical, sha256 } from '../core/hash.js';

const BOARD_LEN = [0, 3, 4, 5];
/** Trainerfamilie eines Namensraums (visuell-<trainer…> und Protokollimport desselben Trainers gehören zusammen). */
export function familyOf(ns) {
  // „visuell-<trainer>-<version>“ und „<trainer>-log“ gehören zu „<trainer>“; sonst bleibt der Namensraum seine eigene Familie
  return String(ns).toLowerCase().replace(/^visuell-/, '').replace(/-log$/, '').replace(/[-.]\d[\d.-]*$/, '') || String(ns);
}
const reachedBoard = (h) => { const last = h.actions.length ? Math.max(...h.actions.map((a) => a.st)) : 0; return h.board.slice(0, Math.max(BOARD_LEN[last], h.result && h.result.showdown ? h.board.length : 0)); };

/** Schlüssel einer Hand: { full, state, coord } (coord nur mit Spiel- und Handnummer der Quelle). */
export async function dedupKeys(h) {
  const seats = [...h.seats].sort((a, b) => a.seat - b.seat).map((s) => [s.seat, s.name, s.stack]);
  // Familie bewusst nicht im Inhaltsschlüssel: gleiche Hand aus einer anderen Familie soll als „unklar“ auffallen (R4)
  const family = familyOf(h.source.ns);
  // R8 (L-100): tatsächlich gesetzte Pflichteinsätze statt Blindstufe – bei einem All-in-Blind kennt eine Quelle die Stufe nicht
  const forced = h.actions.filter((a) => a.type === 'sb' || a.type === 'bb' || a.type === 'ante').map((a) => [a.seat, a.type, a.amount]);
  const state = { b: h.button, g: forced, seats };
  const full = { ...state, a: h.actions.map((a) => [a.st, a.seat, a.type, a.amount]), board: reachedBoard(h), c: Object.entries(h.result.collected || {}).filter(([, v]) => v > 0).sort() };
  const g = h.source.game, n = h.source.hand;
  const coord = Number.isInteger(g) && Number.isInteger(n) ? `${family}/${g}/${n}` : null;
  return { full: (await sha256(canonical(full))).slice(0, 32), state: (await sha256(canonical(state))).slice(0, 32), coord, family };
}

const absStart = (x) => (x && x.source && x.source.time && x.source.time.recordingStart ? Date.parse(x.source.time.recordingStart) : NaN);
/** Beide Hände mit absolutem Aufnahmebeginn und mehr als 10 Minuten Abstand (Handarchiv, siehe classify). */
export const farApart = (a, b) => Number.isFinite(absStart(a)) && Number.isFinite(absStart(b)) && Math.abs(a.ts - b.ts) > 10 * 60 * 1000;

/** Index-Schlüssel (im vorhandenen Spieler-Index des Speichers abgelegt, Präfix „#“ = kein Spieler). */
export const indexKeysOf = (k) => [`#b:${k.full}`, ...(k.coord ? [`#a:${k.coord}/${k.state}`] : [])];
export const isIndexKey = (key) => typeof key === 'string' && key.startsWith('#');

/**
 * Entscheidung für eine neue Hand gegen gespeicherte Kandidaten.
 * @param {object} h neue Hand; @param {object} k ihre Schlüssel; @param {(id:string)=>Promise<object|null>} load Kandidat laden
 * @param {{byFull:string[], byState:string[]}} cand
 * @returns {Promise<{kind:'new'}|{kind:'duplicate', of:string, rule:string}|{kind:'review', of:string, rule:string, reason:string}>}
 */
export async function classify(h, k, cand, load) {
  for (const id of cand.byFull) {
    if (id === h.id) continue;
    const c = await load(id);
    if (!c) continue;
    const ck = await dedupKeys(c);
    if (ck.full !== k.full) continue;
    // Prüfbefund M1: tragen beide Hände Partie-Koordinaten und weichen diese ab, ist es nicht dieselbe Hand (z. B. Fold zum Big Blind
    // mit gleichen Stacks in zwei Partien)
    if (k.coord && ck.coord && k.coord !== ck.coord) continue;
    // Handarchiv: Viele Trainer zählen Partie- und Handnummern bei jedem Programmstart neu. Tragen beide Hände einen absoluten
    // Aufnahmebeginn, sind Hände mit mehr als 10 Minuten Abstand verschiedene Hände (z. B. „Partie 1, Hand 1“ zweier Sitzungen mit
    // gleichem Verlauf), auch bei gleichem Inhalt und gleichen Koordinaten.
    if (farApart(h, c)) continue;
    if (c.source.ns !== h.source.ns && ck.family === k.family) return { kind: 'duplicate', of: id, rule: 'R1' };
    if (c.source.ns === h.source.ns && k.coord && ck.coord === k.coord) return { kind: 'duplicate', of: id, rule: 'R3' };
    if (ck.family !== k.family) return { kind: 'review', of: id, rule: 'R4', reason: `gleiche Hand bereits aus anderer Quelle (${c.source.ns})` };
  }
  for (const id of cand.byState) {
    if (id === h.id) continue;
    const c = await load(id);
    if (!c) continue;
    const ck = await dedupKeys(c);
    if (farApart(h, c)) continue;
    if (ck.coord === k.coord && ck.state === k.state && ck.full !== k.full) return { kind: 'review', of: id, rule: 'R2', reason: `gleiche Partie und Ausgangslage wie ${id}, aber anderer Verlauf` };
  }
  return { kind: 'new' };
}
