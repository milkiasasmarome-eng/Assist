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
import { HandState } from '../state.js';
import { validateHand } from '../hand.js';

export const POKERTH_NS = 'pokerth-log';
const R = '23456789TJQKA', SU = 'dhsc';
/** Kartencode des Protokolls (0–51, Farbe = n div 13 in der Reihenfolge d, h, s, c) → „Ah“. */
export const pokerthCard = (n) => (Number.isInteger(n) && n >= 0 && n < 52 ? R[n % 13] + SU[Math.floor(n / 13)] : null);
const BOARD_LEN = [0, 3, 4, 5];
const IGNORE = new Set(['starts as dealer', 'sits out', 'has', 'shows', 'wins', 'wins (side pot)', 'wins game']);

/**
 * @param {{session?:object[], players:object[], hands:object[], actions:object[]}} t Tabellenzeilen (Player, Hand, Action)
 * @param {{fileSha256:string, baseTs?:number}} o
 * @returns {{accepted:object[], rejected:{game:number, hand:number, reasons:string[]}[], ns:string}}
 */
export function fromPokerThLog(t, { fileSha256, baseTs = 0 }) {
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
      const r = convert(h, acts.get(`${h.UniqueGameID}/${h.HandID}`) || [], names, { fileSha256, ts: baseTs + idx });
      if (r.ok) accepted.push(r.hand); else reasons.push(...r.reasons);
    } catch (e) { reasons.push(e.message); }
    if (reasons.length) rejected.push({ game: h.UniqueGameID, hand: h.HandID, reasons });
  });
  return { accepted, rejected, ns: POKERTH_NS };
}

/**
 * Eine Hand aus Protokollzeilen (Form der PokerTH-Tabellen Hand/Action) bilden und prüfen – auch für das per Bildauswertung gelesene
 * Textprotokoll (src/vision/textlog.js) verwendet. ns/handId/via bestimmen die Herkunft.
 */
export function handFromRows(h, A, names, { ns = POKERTH_NS, handId, via = 'handprotokoll', method = 'exact', extra = {}, ts }) {
  try { return convert(h, A, names, { fileSha256: null, ts, ns, handId, via, method, extra }); }
  catch (e) { return { ok: false, reasons: [`Regelprüfung: ${e.message}`] }; }
}

function convert(h, A, names, { fileSha256, ts, ns = POKERTH_NS, handId: hid = null, via = 'handprotokoll', method = 'exact', extra = null }) {
  const seats = [];
  for (let s = 1; s <= 10; s++) {
    const cash = h[`Seat_${s}_Cash`];
    if (cash == null || cash <= 0) continue;
    const name = names.get(`${h.UniqueGameID}/${s}`);
    if (!name) return { ok: false, reasons: [`Name für Platz ${s} fehlt`] };
    seats.push({ seat: s - 1, player: name.replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 40), name: name.slice(0, 40), stack: cash });
  }
  // Dealer: Spalte Dealer_Seat; zeigt sie auf einen ausgeschiedenen Platz (totes Button), gilt die Aktion „starts as dealer“ (nach R7)
  const dealer = A.find((a) => a.Action === 'starts as dealer');
  const occupied = (s) => s != null && seats.some((x) => x.seat === s - 1);
  const button = (occupied(h.Dealer_Seat) ? h.Dealer_Seat : dealer && occupied(dealer.Player) ? dealer.Player : h.Dealer_Seat) - 1;
  const st = new HandState({ seats: seats.map((s) => ({ seat: s.seat, stack: s.stack })), button, sb: h.Sb_Amount, bb: h.Bb_Amount, ante: 0 });
  const actions = [];
  for (const f of st.postForced()) actions.push({ st: 0, seat: f.seat, type: f.type, amount: f.amount, to: f.to, allIn: f.allIn });
  const forced = A.filter((a) => /^posts (small|big) blind$/.test(a.Action));
  for (const f of forced) {
    const want = f.Action === 'posts small blind' ? 'sb' : 'bb';
    const mine = actions.find((x) => x.type === want);
    if (!mine || mine.seat !== f.Player - 1 || mine.amount !== f.Amount) return { ok: false, reasons: [`Blind weicht ab (${f.Action}, Platz ${f.Player})`] };
  }
  let maxSt = 0;
  for (const a of A) {
    if (IGNORE.has(a.Action) || /^posts /.test(a.Action)) continue;
    const seat = a.Player - 1, street = a.BeRo;
    if (!(street >= 0 && street <= 3)) return { ok: false, reasons: [`Straße ${street} ungültig`] };
    while (street > st.street) { if (!st.roundComplete) return { ok: false, reasons: ['Straßenwechsel vor Ende der Setzrunde'] }; st.nextStreet(); }
    maxSt = Math.max(maxSt, street);
    const L = st.legal();
    if (!L || L.seat !== seat) return { ok: false, reasons: [`Platz ${seat + 1} nicht am Zug (Aktion ${a.ActionID})`] };
    const p = st.players[st.idx.get(seat)];
    let type, to;
    if (a.Action === 'folds') type = 'fold';
    else if (a.Action === 'checks') type = 'check';
    else if (a.Action === 'calls') type = 'call';
    else if (a.Action === 'bets' || a.Action === 'is all in with') {
      // Betrag des Protokolls = in dieser Aktion gesetzte Chips (Zuwachs); Ziel = bisheriger Einsatz der Straße + Zuwachs
      to = p.commit + a.Amount;
      type = to <= st.currentBet ? 'call' : L.type; // All-in unter dem offenen Einsatz = Call
    } else return { ok: false, reasons: [`unbekannte Aktion „${a.Action}“`] };
    const rec = st.apply({ seat, type, to: type === 'bet' || type === 'raise' ? to : undefined });
    if ((a.Action === 'calls' || a.Action === 'bets' || a.Action === 'is all in with') && rec.amount !== a.Amount) return { ok: false, reasons: [`Betrag ${a.Amount} ≠ ${rec.amount} (Aktion ${a.ActionID})`] };
    actions.push({ st: street, seat, type: rec.type ?? type, amount: rec.amount, to: rec.to, allIn: !!rec.allIn });
  }
  // Board: nur ausgeteilte Karten (erreichte Straße bzw. Showdown/All-in-Durchlauf laut Protokoll)
  const allBoard = [1, 2, 3, 4, 5].map((i) => pokerthCard(h[`BoardCard_${i}`])).filter(Boolean);
  const shows = A.filter((a) => a.Action === 'shows').map((a) => a.Player - 1);
  const reachedByPlay = Math.max(maxSt, A.some((a) => a.BeRo >= 4) && shows.length ? 3 : maxSt);
  const board = allBoard.slice(0, Math.max(BOARD_LEN[Math.min(3, reachedByPlay)], shows.length >= 2 ? allBoard.length : 0));
  const shown = [];
  for (const seat of new Set(shows)) {
    const c1 = pokerthCard(h[`Seat_${seat + 1}_Card_1`]), c2 = pokerthCard(h[`Seat_${seat + 1}_Card_2`]);
    if (c1 && c2) shown.push({ seat, cards: c1 + c2 });
  }
  const collected = {};
  for (const a of A.filter((x) => x.Action === 'wins' || x.Action === 'wins (side pot)')) collected[a.Player - 1] = (collected[a.Player - 1] || 0) + a.Amount;
  const live = st.players.filter((q) => !q.folded).length;
  const handId = hid ?? `${fileSha256.slice(0, 12)}-g${h.UniqueGameID}-h${h.HandID}`;
  const hand = {
    schema: 'pai.hand/1', id: `${ns}:${handId}`, ts,
    source: extra ? { ns, handId, origin: 'import', via, method, ...extra } : { ns, handId, origin: 'import', via, method, file: fileSha256, game: h.UniqueGameID, hand: h.HandID },
    game: { sb: h.Sb_Amount, bb: h.Bb_Amount, ante: 0 }, button, seats, hero: null, heroCards: null,
    actions, board, shown, result: { collected, rake: 0, showdown: live > 1 },
  };
  const v = validateHand(hand);
  return v.ok ? { ok: true, hand } : { ok: false, reasons: v.errors.map((e) => `Regelprüfung: ${e}`) };
}
