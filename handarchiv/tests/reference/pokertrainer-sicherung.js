// Nur Referenz für Messungen (nicht im Anwendungspaket): Hände aus der „Vollständigen Sicherung“ des eigenen PokerTrainers 2.1
// (Schaltfläche in den Einstellungen, Datei Sicherung_PokerTrainer_*_Datenbank.json) → pai.hand/1 über denselben neutralen Baustein
// wie alle Quellen (src/data/build-hand.js, Regelprüfung mit der eigenen Engine). Die Sicherung ist nie Eingabe der Auswertung.
// Übernommen werden nur Inhalte, die am Tisch sichtbar waren: Plätze, Namen, Startstacks, Button, Blinds, Aktionen mit Beträgen,
// ausgeteiltes Board, aufgedeckte Karten (shown), Auszahlungen, eigene Karten des Testspielers. Typ-/Lernfelder der Sicherung
// (Gegnertyp, Coach-Bewertungen) werden verworfen.
import { buildHand } from '../../src/data/build-hand.js';

export const POKERTRAINER_NS = 'pokertrainer-sicherung';
const KIND = { fold: 'fold', check: 'check', call: 'call', bet: 'put', raise: 'put' };
const card = (c) => (typeof c === 'string' && /^([2-9TJQKA])([cdhs])$/.test(c.replace(/^10/, 'T')) ? c.replace(/^10/, 'T') : null);
const cards2 = (s) => { const m = typeof s === 'string' ? s.replace(/10/g, 'T').match(/[2-9TJQKA][cdhs]/g) : null; return m && m.length === 2 ? m.join('') : null; };

/** Hände einer Sicherung (Objekt oder JSON-Text); optional nur Hände mit Zeitstempel in [von, bis]. */
export function handsFromBackup(backup, { von = -Infinity, bis = Infinity } = {}) {
  const b = typeof backup === 'string' ? JSON.parse(backup) : backup;
  const hands = (b.payload || b).hands || [];
  const accepted = [], rejected = [];
  for (const h of hands) {
    if (!(h.ts >= von && h.ts <= bis)) continue;
    const r = convert(h);
    if (r.ok) accepted.push(r.hand); else rejected.push({ no: h.no, ts: h.ts, reasons: r.reasons });
  }
  return { accepted, rejected };
}

function convert(h) {
  const seats = h.seats.filter((s) => s.start > 0).map((s) => ({ seat: s.seat, name: s.name, stack: s.start }));
  const forced = [], actions = [];
  for (const a of h.actions) {
    if (a.t === 'sb' || a.t === 'bb') { forced.push({ type: a.t, seat: a.s, amount: a.add ?? a.a }); continue; }
    if (!KIND[a.t]) return { ok: false, reasons: [`unbekannte Aktion „${a.t}“`] };
    actions.push({ street: a.st, seat: a.s, kind: KIND[a.t], amount: a.t === 'fold' || a.t === 'check' ? undefined : a.add });
  }
  const board = (h.board || []).map(card).filter(Boolean);
  const shows = (h.shown || []).map((x) => ({ seat: x.seat, cards: cards2(Array.isArray(x.cards) ? x.cards.join('') : x.cards) }));
  // Auszahlung je Platz = gewonnene Pots + zurückgegebener, nicht gecallter Einsatz (wie die Gewinnzeilen anderer Trainer)
  const back = new Map(); for (const r of h.returned || []) back.set(r.seat, (back.get(r.seat) || 0) + r.amount);
  const wins = (h.won || []).map((v, seat) => ({ seat, amount: v + (back.get(seat) || 0) })).filter((w) => w.amount > 0);
  const hero = h.seats.find((s) => s.hero);
  return buildHand({ seats, button: h.button, blinds: { sb: h.sb, bb: h.bb, ante: 0 }, forced, actions, board, shows, wins, runout: !!h.showdown,
    hero: hero ? hero.seat : null, heroCards: hero ? cards2(h.hero) : null },
  { ns: POKERTRAINER_NS, handId: `pt-${h.id}`, via: 'sicherung', method: 'exact', ts: h.ts, extra: { hand: h.no, session: h.session } });
}
