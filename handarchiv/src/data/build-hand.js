// Modul 07 (0.6.0, Befund A1): neutraler Baustein „öffentlicher Handverlauf → regelgeprüfte pai.hand/1“ für alle Quellen
// (Handprotokolle, Textprotokoll aus Aufzeichnungen, künftige Trainer). Kennt keine Tabellen-, Spalten- oder Aktionsnamen eines
// bestimmten Trainers: Adapter übersetzen ihr Format in die neutrale Form unten. Jede Hand wird mit der eigenen Regel-Engine
// (state.js) nachgespielt und anschließend mit validateHand geprüft; Widersprüche ⇒ abgelehnt mit Grund, nie „repariert“.
// Nur sichtbare Informationen: aufgedeckte Karten nur aus „show“, Boardkarten nur bis zur erreichten Straße (bzw. Runout).
import { HandState } from './state.js';
import { validateHand } from './hand.js';
import { playerIdFor } from './identity.js';

const BOARD_LEN = [0, 3, 4, 5];
const KINDS = new Set(['fold', 'check', 'call', 'put']);

/**
 * @param {object} d neutrale Handangaben
 * @param {{seat:number, name:string, stack:number}[]} d.seats    beteiligte Plätze (0-basiert), Startstack > 0
 * @param {number} d.button
 * @param {{sb:number, bb:number, ante?:number}} d.blinds
 * @param {{type:'sb'|'bb', seat:number, amount:number}[]} d.forced   von der Quelle gemeldete Blinds (werden gegen die Regeln geprüft)
 * @param {{street:0|1|2|3, seat:number, kind:'fold'|'check'|'call'|'put', amount?:number}[]} d.actions
 *        put = in dieser Aktion gesetzte Chips (Bet, Raise oder All-in; Zuwachs gegenüber dem bisherigen Einsatz der Straße)
 * @param {string[]} d.board     verfügbare Boardkarten („Ah“), höchstens 5
 * @param {{seat:number, cards:string|null}[]} d.shows   aufgedeckte Hände (cards null = aufgedeckt, Karten unbekannt)
 * @param {{seat:number, amount:number}[]} d.wins
 * @param {boolean} [d.runout]   Quelle meldet Showdown-Phase nach Ende der Setzrunden (Board ggf. vollständig ausgeteilt)
 * @param {number|null} [d.hero] Platz des eigenen Spielers (nur wenn sicher bekannt)
 * @param {string|null} [d.heroCards] eigene Karten („AhKd“, nur wenn sicher erkannt; Handarchiv)
 * @param {{ns:string, handId:string, via:string, method:string, ts:number, extra?:object, time?:object}} meta  Herkunft
 * @param {{playerId?:(name:string)=>string}} [o]
 * @returns {{ok:true, hand:object}|{ok:false, reasons:string[], status?:string}}
 */
export function buildHand(d, meta, { playerId = playerIdFor } = {}) {
  try { return build(d, meta, playerId); }
  catch (e) { return { ok: false, reasons: [e.message] }; } // Regelverstoß der Engine (Meldung wie bisher)
}

function build(d, meta, playerId) {
  if (!d || !Array.isArray(d.seats) || !d.seats.length) return { ok: false, reasons: ['keine Plätze'] };
  const seats = [];
  for (const s of [...d.seats].sort((a, b) => a.seat - b.seat)) {
    if (!Number.isInteger(s.seat) || !(s.stack > 0) || typeof s.name !== 'string' || !s.name) return { ok: false, reasons: [`Platz ${s.seat + 1}: Name oder Stack fehlt`] };
    seats.push({ seat: s.seat, player: playerId(s.name), name: s.name.slice(0, 40), stack: s.stack });
  }
  const { sb, bb, ante = 0 } = d.blinds || {};
  const st = new HandState({ seats: seats.map((s) => ({ seat: s.seat, stack: s.stack })), button: d.button, sb, bb, ante });
  const actions = [];
  for (const f of st.postForced()) actions.push({ st: 0, seat: f.seat, type: f.type, amount: f.amount, to: f.to, allIn: f.allIn });
  for (const f of d.forced || []) {
    const mine = actions.find((x) => x.type === f.type);
    if (!mine || mine.seat !== f.seat || mine.amount !== f.amount) return { ok: false, reasons: [`Blind weicht ab (${f.type}, Platz ${f.seat + 1})`] };
  }
  let maxSt = 0;
  for (const [i, a] of (d.actions || []).entries()) {
    if (!KINDS.has(a.kind)) return { ok: false, reasons: [`unbekannte Aktionsart „${a.kind}“`] };
    if (!(a.street >= 0 && a.street <= 3)) return { ok: false, reasons: [`Straße ${a.street} ungültig`] };
    while (a.street > st.street) { if (!st.roundComplete) return { ok: false, reasons: ['Straßenwechsel vor Ende der Setzrunde'] }; st.nextStreet(); }
    if (a.street < st.street) return { ok: false, reasons: ['Straßen in falscher Reihenfolge'] };
    maxSt = Math.max(maxSt, a.street);
    const L = st.legal();
    if (!L || L.seat !== a.seat) return { ok: false, reasons: [`Platz ${a.seat + 1} nicht am Zug (Aktion ${i + 1})`] };
    const p = st.players[st.idx.get(a.seat)];
    let type = a.kind, to;
    if (a.kind === 'put') { to = p.commit + a.amount; type = to <= st.currentBet ? 'call' : L.type; } // All-in unter dem offenen Einsatz = Call
    const rec = st.apply({ seat: a.seat, type, to: type === 'bet' || type === 'raise' ? to : undefined });
    if ((a.kind === 'call' || a.kind === 'put') && a.amount != null && rec.amount !== a.amount) return { ok: false, reasons: [`Betrag ${a.amount} ≠ ${rec.amount} (Aktion ${i + 1})`] };
    actions.push({ st: a.street, seat: a.seat, type: rec.type ?? type, amount: rec.amount, to: rec.to, allIn: !!rec.allIn });
  }
  const allBoard = (d.board || []).slice(0, 5);
  const shows = (d.shows || []).map((x) => x.seat);
  const reached = Math.max(maxSt, d.runout && shows.length ? 3 : maxSt);
  const board = allBoard.slice(0, Math.max(BOARD_LEN[Math.min(3, reached)], shows.length >= 2 ? allBoard.length : 0));
  const shown = [];
  for (const x of d.shows || []) if (typeof x.cards === 'string' && x.cards.length === 4 && !shown.some((y) => y.seat === x.seat)) shown.push({ seat: x.seat, cards: x.cards });
  const collected = {};
  for (const w of d.wins || []) collected[w.seat] = (collected[w.seat] || 0) + w.amount;
  const live = st.players.filter((q) => !q.folded).length;
  const { ns, handId, via, method = 'exact', ts, extra = {} } = meta;
  const hero = Number.isInteger(d.hero) && seats.some((s) => s.seat === d.hero) ? d.hero : null;
  const heroCards = hero !== null && typeof d.heroCards === 'string' && /^([2-9TJQKA][cdhs]){2}$/.test(d.heroCards) ? d.heroCards : null;
  const hand = {
    schema: 'pai.hand/1', id: `${ns}:${handId}`, ts,
    source: { ns, handId, origin: 'import', via, method, ...extra },
    game: { sb, bb, ante }, button: d.button, seats, hero, heroCards,
    actions, board, shown, result: { collected, rake: 0, showdown: live > 1 },
  };
  const v = validateHand(hand);
  return v.ok ? { ok: true, hand } : { ok: false, status: v.status, reasons: v.errors.map((e) => `Regelprüfung: ${e}`) };
}
