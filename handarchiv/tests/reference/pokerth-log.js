// Nur Referenz für Tests und Messungen (nicht im Anwendungspaket): liest das reguläre PokerTH-Protokoll (.pdb) als unabhängige Wahrheit.
// Adapter: reguläres Handprotokoll von PokerTH (Einstellung „Log“ des Clients, SQLite-Datei *.pdb, Protokollversion der Tabelle
// Session) → pai.hand/1 für die nachträgliche Trainingsanalyse (Betriebsart A, Modul 08/04).
//
// Grundsätze (0.5.1):
// - Nur Inhalte, die der Spieler sehen konnte: Plätze, Namen, Startstacks, Blinds, Button, öffentliche Aktionen mit Beträgen,
//   ausgeteilte Boardkarten, aufgedeckte Karten (Aktion „shows“), Auszahlungen. Gegnerkarten ohne „shows“ werden verworfen, auch
//   falls eine spätere Protokollversion sie enthielte; Boardkarten jenseits der erreichten Straße ebenso.
// - Jede Hand wird mit der eigenen Regel-Engine nachgespielt (src/data/state.js über validateHand): Zugreihenfolge, Beträge,
//   Raise-Grenzen, Chip-Erhaltung. Widersprüche ⇒ Hand abgelehnt (mit Grund), nie „repariert“.
// - Herkunft je Hand: source = { ns: 'pokerth-log', origin: 'import', via: 'handprotokoll', file: SHA-256 der Datei, game, hand }.
//   Eigener Namensraum: Spieler aus PokerTH-Protokollen werden nie mit Spielern anderer Quellen (auch nicht mit der Bildauswertung
//   desselben Trainers, Namensraum visuell-pokerth) zusammengeführt.
// Dieses Modul liest keine Dateien: Die Tabellenzeilen liefert der Aufrufer (Desktop: Hauptprozess mit node:sqlite, Werkzeuge).
import { buildHand } from '../../src/data/build-hand.js';

export const POKERTH_NS = 'pokerth-log';
const R = '23456789TJQKA', SU = 'dhsc';
/** Kartencode des Protokolls (0–51, Farbe = n div 13 in der Reihenfolge d, h, s, c) → „Ah“. */
export const pokerthCard = (n) => (Number.isInteger(n) && n >= 0 && n < 52 ? R[n % 13] + SU[Math.floor(n / 13)] : null);
const IGNORE = new Set(['starts as dealer', 'sits out', 'has', 'shows', 'wins', 'wins (side pot)', 'wins game']);

/**
 * @param {{session?:object[], players:object[], hands:object[], actions:object[]}} t Tabellenzeilen (Player, Hand, Action)
 * @param {{fileSha256:string, baseTs?:number, selfName?:string|null}} o  baseTs: nur Ordnungsschlüssel (kein Ereigniszeitpunkt);
 *        selfName: Name des eigenen Spielers in dieser Datei (sonst kein eigener Spieler gekennzeichnet)
 * @returns {{accepted:object[], rejected:{game:number, hand:number, reasons:string[]}[], ns:string}}
 */
export function fromPokerThLog(t, { fileSha256, baseTs = 0, selfName = null }) {
  if (!/^[0-9a-f]{64}$/.test(String(fileSha256))) throw new Error('fileSha256 fehlt');
  const names = new Map(t.players.map((p) => [`${p.UniqueGameID}/${p.Seat}`, String(p.Player)]));
  const acts = new Map();
  for (const a of t.actions) { const k = `${a.UniqueGameID}/${a.HandID}`; if (!acts.has(k)) acts.set(k, []); acts.get(k).push(a); }
  for (const l of acts.values()) l.sort((x, y) => x.ActionID - y.ActionID);
  const accepted = [], rejected = [];
  const hands = [...t.hands].sort((x, y) => x.UniqueGameID - y.UniqueGameID || x.HandID - y.HandID);
  hands.forEach((h, idx) => {
    const reasons = [];
    try {
      // Zeit (0.6.0, D3): PokerTH protokolliert nur den Sitzungsbeginn (Ortszeit ohne Zone), keinen Zeitpunkt je Hand ⇒ Reihenfolge
      const time = { kind: 'sequence', index: idx, game: h.UniqueGameID, hand: h.HandID, sessionStartLocal: t.session && t.session[0] ? `${t.session[0].Date} ${t.session[0].Time}` : null };
      const r = convert(h, acts.get(`${h.UniqueGameID}/${h.HandID}`) || [], names, { fileSha256, ts: baseTs + idx, selfName, time });
      if (r.ok) accepted.push(r.hand); else reasons.push(...r.reasons);
    } catch (e) { reasons.push(e.message); }
    if (reasons.length) rejected.push({ game: h.UniqueGameID, hand: h.HandID, reasons });
  });
  return { accepted, rejected, ns: POKERTH_NS };
}

/**
 * Eine Hand aus Protokollzeilen (Form der PokerTH-Tabellen Hand/Action) in die neutrale Form übersetzen und über den neutralen
 * Baustein src/data/build-hand.js bilden (0.6.0, Befund A1: die Bilderkennung nutzt diese Funktion nicht mehr).
 * ns/handId/via bestimmen die Herkunft.
 */
export function handFromRows(h, A, names, { ns = POKERTH_NS, handId, via = 'handprotokoll', method = 'exact', extra = {}, ts, selfName = null }) {
  try { return convert(h, A, names, { fileSha256: null, ts, ns, handId, via, method, extra, selfName }); }
  catch (e) { return { ok: false, reasons: [`Regelprüfung: ${e.message}`] }; }
}

// Handarchiv (nur Messung): eigene Karten des Testspielers aus dem Protokoll – für den Abgleich der im Bild erkannten eigenen Karten
const ownCards = (h, seat) => { const a = pokerthCard(h[`Seat_${seat + 1}_Card_1`]), b = pokerthCard(h[`Seat_${seat + 1}_Card_2`]); return a && b ? a + b : null; };
const KIND = { folds: 'fold', checks: 'check', calls: 'call', bets: 'put', 'is all in with': 'put' };

function convert(h, A, names, { fileSha256, ts, ns = POKERTH_NS, handId: hid = null, via = 'handprotokoll', method = 'exact', extra = null, selfName = null, time = null }) {
  const seats = [];
  for (let s = 1; s <= 10; s++) {
    const cash = h[`Seat_${s}_Cash`];
    if (cash == null || cash <= 0) continue;
    const name = names.get(`${h.UniqueGameID}/${s}`);
    if (!name) return { ok: false, reasons: [`Name für Platz ${s} fehlt`] };
    seats.push({ seat: s - 1, name, stack: cash });
  }
  // Dealer: Spalte Dealer_Seat; zeigt sie auf einen ausgeschiedenen Platz (totes Button), gilt die Aktion „starts as dealer“ (nach R7)
  const dealer = A.find((a) => a.Action === 'starts as dealer');
  const occupied = (s) => s != null && seats.some((x) => x.seat === s - 1);
  const button = (occupied(h.Dealer_Seat) ? h.Dealer_Seat : dealer && occupied(dealer.Player) ? dealer.Player : h.Dealer_Seat) - 1;
  const forced = A.filter((a) => /^posts (small|big) blind$/.test(a.Action)).map((f) => ({ type: f.Action === 'posts small blind' ? 'sb' : 'bb', seat: f.Player - 1, amount: f.Amount }));
  const actions = [];
  for (const a of A) {
    if (IGNORE.has(a.Action) || /^posts /.test(a.Action)) continue;
    if (!KIND[a.Action]) return { ok: false, reasons: [`unbekannte Aktion „${a.Action}“`] };
    actions.push({ street: a.BeRo, seat: a.Player - 1, kind: KIND[a.Action], amount: a.Action === 'folds' || a.Action === 'checks' ? undefined : a.Amount });
  }
  // Board: Kartencodes des Protokolls; nur ausgeteilte Karten (erreichte Straße bzw. Showdown/All-in-Durchlauf) übernimmt der Baustein
  const board = [1, 2, 3, 4, 5].map((i) => pokerthCard(h[`BoardCard_${i}`])).filter(Boolean);
  const shows = [...new Set(A.filter((a) => a.Action === 'shows').map((a) => a.Player - 1))].map((seat) => {
    const c1 = pokerthCard(h[`Seat_${seat + 1}_Card_1`]), c2 = pokerthCard(h[`Seat_${seat + 1}_Card_2`]);
    return { seat, cards: c1 && c2 ? c1 + c2 : null };
  });
  const wins = A.filter((x) => x.Action === 'wins' || x.Action === 'wins (side pot)').map((a) => ({ seat: a.Player - 1, amount: a.Amount }));
  const self = selfName != null ? seats.find((s) => s.name === selfName) : null;
  const handId = hid ?? `${fileSha256.slice(0, 12)}-g${h.UniqueGameID}-h${h.HandID}`;
  const src = extra ? { ...extra } : { file: fileSha256, game: h.UniqueGameID, hand: h.HandID };
  if (time) src.time = time;
  return buildHand({ seats, button, blinds: { sb: h.Sb_Amount, bb: h.Bb_Amount, ante: 0 }, forced, actions, board, shows, wins,
    runout: A.some((a) => a.BeRo >= 4), hero: self ? self.seat : null, heroCards: self ? ownCards(h, self.seat) : null }, { ns, handId, via, method, ts, extra: src });
}
