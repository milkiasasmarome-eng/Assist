// Einheitliches internes Handformat "pai.hand/1", Prüfung und Durchlauf.
//
// {
//   schema: "pai.hand/1",
//   id: "<ns>:<handId>",                       global eindeutig
//   source: { ns, handId, origin: "training"|"simulation"|"import", app?, file? },
//   ts: Millisekunden seit 1970,
//   game: { sb, bb, ante },                     ganze Chips
//   button: Platznummer,
//   seats: [{ seat, player, name, stack }],     player = ID innerhalb von ns, stack = Stack zu Handbeginn
//   hero: Platz | null, heroCards: "AhKd" | null   private Karten des Nutzers (nur für seine eigene Analyse)
//   actions: [{ st, seat, type, amount, to, allIn }]  type: ante|sb|bb|fold|check|call|bet|raise
//   board: ["Qs","Jc",...], shown: [{ seat, cards }],
//   result: { collected: { [seat]: chips }, rake, showdown },
//   oracle?: { holes: { [seat]: "AhKd" } }        NUR synthetische Referenzdaten, nie für Analysen
// }

import { HandState, IllegalAction } from './state.js';
import { parseCards } from '../core/cards.js';
import { evaluate } from '../math/evaluator.js';
import { SCHEMA } from '../core/version.js';

const TYPES = new Set(['ante', 'sb', 'bb', 'fold', 'check', 'call', 'bet', 'raise']);
const ID_RE = /^[A-Za-z0-9_.:\-]{1,120}$/;
/** Bekannte Felder eines Datensatzes pai.hand/1 (Prüfbericht D, M-1: Pseudonymisierung und Löschung behalten nur diese). */
export const HAND_KEYS = Object.freeze(['schema', 'id', 'source', 'ts', 'game', 'button', 'seats', 'hero', 'heroCards', 'actions', 'board', 'shown', 'result']);
export const SEAT_KEYS = Object.freeze(['seat', 'player', 'name', 'stack']);
/** Kopie nur mit bekannten Feldern (freie Zusatzfelder können Klarnamen enthalten). */
export function knownFieldsOnly(h, { keepFile = true } = {}) {
  const out = {};
  for (const k of HAND_KEYS) if (k in h) out[k] = structuredClone(h[k]);
  if (out.seats) out.seats = out.seats.map((s) => Object.fromEntries(SEAT_KEYS.filter((k) => k in s).map((k) => [k, s[k]])));
  if (out.source && !keepFile) delete out.source.file;
  return out;
}
const PLAYER_RE = /^[A-Za-z0-9_.\-]{1,64}$/;
const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const BOARD_LEN = [0, 3, 4, 5];

/**
 * Prüft einen Datensatz vollständig (Struktur, Karten, Regeln, Abrechnung).
 * Ergebnis dreiwertig (0.6.0, Befund D1): status 'valid' (ok), 'invalid' (Widerspruch gefunden) oder 'undecidable' (die Prüfung
 * konnte innerhalb ihrer Grenzen nicht abgeschlossen werden). Nur 'valid' hat ok = true; nicht abschließend geprüfte Hände gelten
 * nie als geprüft.
 * @returns {{ok:boolean, status:'valid'|'invalid'|'undecidable', errors:string[]}}
 */
export function validateHand(h, { allowTombstones = false, payoutBudget = PAYOUT_BUDGET } = {}) {
  const errors = [];
  const fail = (m) => { errors.push(m); return { ok: false, status: 'invalid', errors }; };
  if (!h || typeof h !== 'object' || Array.isArray(h)) return fail('kein Objekt');
  if (h.schema !== SCHEMA.hand) return fail(`unbekanntes Schema ${h.schema}`);
  if (typeof h.id !== 'string' || !ID_RE.test(h.id)) return fail('ungültige ID');
  if (!h.source || typeof h.source.ns !== 'string' || !PLAYER_RE.test(h.source.ns) || typeof h.source.handId !== 'string') return fail('ungültige Herkunft');
  if (h.id !== `${h.source.ns}:${h.source.handId}`) return fail('ID passt nicht zur Herkunft');
  if (typeof h.ts !== 'number' || !Number.isFinite(h.ts)) return fail('ungültiger Zeitstempel');
  const g = h.game;
  if (!g || !isInt(g.bb, 1, 1e12) || !isInt(g.sb, 1, g.bb) || !isInt(g.ante ?? 0, 0, g.bb)) return fail('ungültige Spielangaben');
  if (!Array.isArray(h.seats) || h.seats.length < 2 || h.seats.length > 9) return fail('ungültige Plätze');
  const seatSet = new Set();
  for (const s of h.seats) {
    if (!s || !isInt(s.seat, 0, 9) || seatSet.has(s.seat)) return fail('ungültige oder doppelte Platznummer');
    seatSet.add(s.seat);
    if (typeof s.player !== 'string' || !PLAYER_RE.test(s.player)) return fail(`ungültige Spieler-ID auf Platz ${s.seat}`);
    if (!allowTombstones && s.player.startsWith('deleted-')) return fail(`Spieler-ID mit reserviertem Präfix "deleted-" auf Platz ${s.seat}`);
    if (typeof s.name !== 'string' || s.name.length > 40) return fail(`ungültiger Name auf Platz ${s.seat}`);
    if (!isInt(s.stack, 1, 1e13)) return fail(`ungültiger Stack auf Platz ${s.seat}`);
  }
  if (new Set(h.seats.map((s) => s.player)).size !== h.seats.length) return fail('Spieler doppelt am Tisch');
  if (!seatSet.has(h.button)) return fail('Button nicht besetzt');
  // Karten
  const used = [];
  try {
    if (!Array.isArray(h.board) || !BOARD_LEN.includes(h.board.length)) return fail('ungültiges Board');
    used.push(...parseCards(h.board));
    if (h.heroCards != null) {
      if (!seatSet.has(h.hero)) return fail('Hero-Platz fehlt');
      const hc = parseCards(h.heroCards);
      if (hc.length !== 2) return fail('Hero braucht 2 Karten');
    }
    if (!Array.isArray(h.shown)) return fail('shown fehlt');
    const shownSeats = new Set();
    for (const x of h.shown) {
      if (!x || !seatSet.has(x.seat) || shownSeats.has(x.seat)) return fail('ungültige aufgedeckte Karten');
      shownSeats.add(x.seat);
      const c = parseCards(x.cards);
      if (c.length !== 2) return fail('aufgedeckte Hand braucht 2 Karten');
      used.push(...c);
    }
    if (h.heroCards != null && !shownSeats.has(h.hero)) used.push(...parseCards(h.heroCards));
    else if (h.heroCards != null) {
      const s = h.shown.find((x) => x.seat === h.hero);
      if (s.cards !== h.heroCards) return fail('Hero-Karten widersprechen aufgedeckten Karten');
    }
    if (new Set(used).size !== used.length) return fail('doppelte Karte');
  } catch (e) {
    return fail(`Kartenfehler: ${e.message}`);
  }
  // Regeln und Abrechnung
  if (!Array.isArray(h.actions) || h.actions.length > 600) return fail('ungültige Aktionsliste');
  for (const a of h.actions) {
    if (!a || !isInt(a.st, 0, 3) || !seatSet.has(a.seat) || !TYPES.has(a.type) || !isInt(a.amount, 0, 1e13) || !isInt(a.to, 0, 1e13)) return fail('ungültige Aktion');
  }
  let st;
  try {
    st = walk(h, () => {});
  } catch (e) {
    if (e instanceof IllegalAction) return fail(`Regelverstoß: ${e.message}`);
    throw e;
  }
  const reached = st.handOver ? st.street : 3;
  if (h.board.length < BOARD_LEN[reached]) return fail(`Board zu kurz für erreichte Straße ${reached}`);
  if (!st.handOver && !st.roundComplete) return fail('Hand unvollständig');
  const r = h.result;
  if (!r || typeof r.collected !== 'object' || !isInt(r.rake ?? 0, 0, 1e13)) return fail('ungültiges Ergebnis');
  let sumC = 0;
  for (const s of h.seats) {
    const c = r.collected[s.seat] ?? 0;
    if (!isInt(c, 0, 1e13)) return fail('ungültiger Gewinnbetrag');
    sumC += c;
  }
  if (sumC + (r.rake ?? 0) !== st.potTotal()) return fail(`Chips nicht erhalten: ausgezahlt ${sumC} + Rake ${r.rake ?? 0} ≠ Pot ${st.potTotal()}`);
  const live = st.players.filter((p) => !p.folded).map((p) => p.seat);
  if (Boolean(r.showdown) !== live.length > 1) return fail('Showdown-Kennzeichen widerspricht dem Verlauf');
  // Aufgedeckte Karten nur von Spielern, die den Showdown erreicht haben (Grundsatz 3; Prüfrunde 3, M-5)
  for (const x of h.shown) if (!r.showdown || !live.includes(x.seat)) return fail(`Aufgedeckte Karten von Platz ${x.seat} ohne Showdown-Teilnahme`);
  // Abrechnung prüfen. Ohne Showdown ist die Auszahlung eindeutig; mit Showdown werden Pot-Zerlegung,
  // Rückgabe und Berechtigung geprüft und – wenn alle Karten bekannt sind – die Gewinner exakt.
  const rake = r.rake ?? 0;
  if (live.length === 1) {
    const exp = st.settle().collected;
    for (const s of h.seats) {
      const want = exp[s.seat] - (s.seat === live[0] ? rake : 0);
      if ((r.collected[s.seat] ?? 0) !== want) return fail(`Auszahlung an Platz ${s.seat} widerspricht dem Verlauf (erwartet ${want})`);
    }
  } else {
    const skeleton = st.settle(new Map(live.map((s) => [s, 0]))); // Pots, Berechtigte, Rückgabe (Gewinner hier bedeutungslos)
    const ret = skeleton.returned;
    for (const s of h.seats) {
      const c = r.collected[s.seat] ?? 0;
      const own = ret && ret.seat === s.seat ? ret.amount : 0;
      if (!live.includes(s.seat) && c !== own) return fail(`Gefoldeter Platz ${s.seat} erhält ${c} Chips`);
      const maxWin = skeleton.pots.filter((p) => p.eligible.includes(s.seat)).reduce((a, p) => a + p.amount, 0);
      if (c < own || c - own > maxWin) return fail(`Auszahlung an Platz ${s.seat} liegt außerhalb der berechtigten Pots`);
    }
    // Gibt es eine Rangfolge der lebenden Spieler (mit Gleichständen), die genau diese Auszahlung ergibt? (Prüfbefund P2-M1)
    const real = payoutRealizable(st, skeleton, live, r.collected, rake, h.seats, payoutBudget);
    if (real === 'undecidable') { errors.push(`nicht abschließend validierbar: Zuordnung der Auszahlung zu den Pots nach ${payoutBudget} Prüfschritten offen`); return { ok: false, status: 'undecidable', errors }; }
    if (real === 'no') return fail('Auszahlung lässt sich keiner möglichen Gewinnerverteilung der Pots zuordnen');
    if (h.board.length === 5) {
      const cards = new Map(h.shown.map((x) => [x.seat, x.cards]));
      if (h.heroCards != null) cards.set(h.hero, h.heroCards);
      if (live.every((s) => cards.has(s))) {
        const b = parseCards(h.board);
        const scores = new Map(live.map((s) => [s, evaluate([...parseCards(cards.get(s)), ...b])]));
        const expect = st.settle(scores);
        if (rake === 0) {
          for (const s of h.seats) if ((expect.collected[s.seat] ?? 0) !== (r.collected[s.seat] ?? 0)) return fail(`Auszahlung an Platz ${s.seat} widerspricht der Handbewertung`);
        } else {
          const winners = new Set(expect.pots.flatMap((p) => p.winners));
          for (const s of h.seats) {
            const own = expect.returned && expect.returned.seat === s.seat ? expect.returned.amount : 0;
            if (!winners.has(s.seat) && (r.collected[s.seat] ?? 0) !== own) return fail(`Platz ${s.seat} gewinnt laut Handbewertung nichts`);
          }
        }
      }
    }
  }
  return { ok: true, status: 'valid', errors };
}

/**
 * Sucht eine mit einer Rangfolge verträgliche Gewinnerkette über die (geschachtelten) Pots und prüft, ob
 * st.settle für diese Rangfolge genau die gemeldete Auszahlung liefert (ohne Rake) bzw. ob die Abweichung genau
 * dem Rake entspricht und niemand mehr erhält als ihm zusteht (mit Rake).
 * Verträglichkeit: Pots nach Berechtigtenkreis absteigend; enthält Pot j einen Gewinner von Pot j−1, sind seine
 * Gewinner genau diese; sonst beliebige nichtleere Teilmenge seiner Berechtigten (dann niedriger eingestuft).
 * Ergebnis: 'yes' | 'no' | 'undecidable' (Prüfschritte erschöpft; früher fälschlich als 'yes' gewertet, Befund D1).
 */
export const PAYOUT_BUDGET = 200000; // Schutz gegen Pathologien (höchstens 9 Spieler)
function payoutRealizable(st, skeleton, live, collected, rake, seats, maxSteps = PAYOUT_BUDGET) {
  const pots = skeleton.pots;
  const want = new Map(seats.map((s) => [s.seat, collected[s.seat] ?? 0]));
  const subsets = (arr) => { const out = []; for (let m = 1; m < 1 << arr.length; m++) out.push(arr.filter((_, i) => m & (1 << i))); return out; };
  const chain = [];
  let budget = maxSteps, exhausted = false;
  const leaf = () => {
    const BIG = 1000;
    const score = new Map(live.map((s) => [s, 0]));
    chain.forEach((W, j) => { for (const s of W) if (score.get(s) === 0) score.set(s, BIG - j); });
    const got = st.settle(score).collected;
    if (rake === 0) return seats.every((s) => (got[s.seat] ?? 0) === want.get(s.seat));
    let diff = 0;
    for (const s of seats) { const d = (got[s.seat] ?? 0) - want.get(s.seat); if (d < 0) return false; diff += d; }
    return diff === rake;
  };
  const dfs = (j) => {
    if (--budget < 0) { exhausted = true; return true; } // Abbruch der Suche; Ergebnis unten als 'undecidable'
    if (j === pots.length) return leaf();
    const E = pots[j].eligible;
    const prev = j > 0 ? chain[j - 1].filter((s) => E.includes(s)) : [];
    const options = prev.length ? [prev] : subsets(E);
    for (const W of options) {
      chain.push(W);
      if (dfs(j + 1)) return true;
      chain.pop();
    }
    return false;
  };
  const found = dfs(0);
  return exhausted ? 'undecidable' : found ? 'yes' : 'no';
}

/**
 * Spielt die Aktionen eines Datensatzes regelgetreu nach. cb(action, legalBefore, state) wird vor jeder
 * freiwilligen Aktion aufgerufen (Antes/Blinds nicht). Gibt den Endzustand zurück; wirft IllegalAction.
 */
export function walk(h, cb) {
  const st = new HandState({ seats: h.seats.map((s) => ({ seat: s.seat, stack: s.stack })), button: h.button, sb: h.game.sb, bb: h.game.bb, ante: h.game.ante || 0 });
  const forced = st.postForced();
  let i = 0;
  for (const f of forced) {
    const a = h.actions[i++];
    if (!a || a.type !== f.type || a.seat !== f.seat || a.amount !== f.amount || a.st !== 0 || a.to !== f.to || !!a.allIn !== f.allIn) throw new IllegalAction(`Erzwungener Einsatz ${f.type} von Platz ${f.seat} fehlt oder weicht ab`);
  }
  for (; i < h.actions.length; i++) {
    const a = h.actions[i];
    if (['ante', 'sb', 'bb'].includes(a.type)) throw new IllegalAction('Blind/Ante an falscher Stelle');
    while (a.st > st.street) {
      if (!st.roundComplete || st.handOver) throw new IllegalAction(`Straße ${a.st} beginnt, bevor Straße ${st.street} beendet ist`);
      st.nextStreet();
    }
    if (a.st < st.street) throw new IllegalAction('Straßen in falscher Reihenfolge');
    const L = st.legal();
    if (!L) throw new IllegalAction(`Aktion von Platz ${a.seat}, obwohl niemand am Zug ist`);
    cb(a, L, st);
    const rec = st.apply({ seat: a.seat, type: a.type, to: a.to });
    if (rec.amount !== a.amount) throw new IllegalAction(`Betrag ${a.amount} passt nicht (erwartet ${rec.amount}) bei Aktion ${i + 1}`);
    if (rec.to !== a.to) throw new IllegalAction(`Zielbetrag ${a.to} passt nicht (erwartet ${rec.to}) bei Aktion ${i + 1}`);
    if (!!a.allIn !== rec.allIn) throw new IllegalAction(`All-in-Kennzeichen passt nicht bei Aktion ${i + 1}`);
  }
  // Ohne weitere Aktionen bis zum River durchlaufen (All-in-Runout oder abgeschlossene River-Runde)
  if (!st.handOver) {
    while (st.roundComplete && st.street < 3) st.nextStreet();
    if (!st.roundComplete) throw new IllegalAction('Setzrunde nicht abgeschlossen');
  }
  return st;
}

/** Position je Platz ("BTN", "SB", ...). */
export function positions(h) {
  const st = new HandState({ seats: h.seats.map((s) => ({ seat: s.seat, stack: s.stack })), button: h.button, sb: h.game.sb, bb: h.game.bb });
  return st.position;
}

/** Entfernt alle Felder, die nicht öffentlich sind (Oracle). Für das Gegnergedächtnis. */
export function publicView(h) {
  const { oracle, ...rest } = h;
  return rest;
}
