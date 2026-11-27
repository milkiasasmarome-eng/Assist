// Kennzahlen-Extraktion aus einer Hand (nur öffentliche Informationen).
// Jede Kennzahl wird über ihre tatsächliche Gelegenheit gezählt: [Treffer, Gelegenheiten].
// Definitionen siehe STAT_DEFS (auch Grundlage der Dokumentation).

import { walk } from '../data/hand.js';
import { classOf, parseCards } from '../core/cards.js';
import { evaluate, categoryOf, CATEGORY_NAMES } from '../math/evaluator.js';
import { boardTexture } from '../math/board.js';

/** @type {{key:string,label:string,group:string,kind:'rate'|'ratio',def:string}[]} */
export const STAT_DEFS = [
  { key: 'vpip', label: 'VPIP', group: 'preflop', kind: 'rate', def: 'Freiwillig Geld preflop investiert (Call oder Raise; Check im BB zählt nicht). Gelegenheit: jede Hand mit mindestens einer freiwilligen Preflop-Entscheidung (Walks im BB zählen nicht).' },
  { key: 'pfr', label: 'PFR', group: 'preflop', kind: 'rate', def: 'Preflop geraist. Gelegenheit wie VPIP.' },
  { key: 'rfi', label: 'Raise First In', group: 'preflop', kind: 'rate', def: 'Raise als Erster in einen ungeöffneten Pot (keine Limper, kein Raise).' },
  { key: 'openLimp', label: 'Open Limp', group: 'preflop', kind: 'rate', def: 'Call als Erster in einen ungeöffneten Pot (Small Blind komplettiert zählt).' },
  { key: 'overlimp', label: 'Overlimp', group: 'preflop', kind: 'rate', def: 'Call hinter einem oder mehreren Limpern ohne Raise (nicht im BB).' },
  { key: 'limpCall', label: 'Limp-Call', group: 'preflop', kind: 'rate', def: 'Nach eigenem Limp gegen einen Raise gecallt. Gelegenheit: erste Entscheidung nach eigenem Limp gegen Raise.' },
  { key: 'limpFold', label: 'Limp-Fold', group: 'preflop', kind: 'rate', def: 'Nach eigenem Limp gegen einen Raise gefoldet.' },
  { key: 'limpRaise', label: 'Limp-Raise', group: 'preflop', kind: 'rate', def: 'Nach eigenem Limp gegen einen Raise re-raist.' },
  { key: 'threeBet', label: '3-Bet', group: 'preflop', kind: 'rate', def: 'Re-Raise gegen genau einen Raise. Gelegenheit: erste Entscheidung gegen den ersten Raise (nicht der Raiser selbst), nur wenn ein Raise erlaubt ist. Ein Limp-Reraise zählt bewusst mit (Zählung nach Raise-Nummer).' },
  { key: 'fourBet', label: '4-Bet', group: 'preflop', kind: 'rate', def: 'Re-Raise gegen eine 3-Bet (nicht der 3-Bettor selbst), nur wenn ein Raise erlaubt ist.' },
  { key: 'fourBetOpener', label: '4-Bet (Eröffner)', group: 'preflop', kind: 'rate', def: 'Eröffner re-raist gegen eine 3-Bet, nur wenn ein Raise erlaubt ist (0.3.0, Re-Raise-Modell; anders als 4-Bet ohne kalte Spieler).' },
  { key: 'fiveBet', label: '5-Bet', group: 'preflop', kind: 'rate', def: 'Re-Raise gegen eine 4-Bet (nicht der 4-Bettor selbst), nur wenn ein Raise erlaubt ist.' },
  { key: 'foldTo3Bet', label: 'Fold to 3-Bet', group: 'preflop', kind: 'rate', def: 'Eröffner foldet gegen eine 3-Bet.' },
  { key: 'foldTo4Bet', label: 'Fold to 4-Bet', group: 'preflop', kind: 'rate', def: '3-Bettor foldet gegen eine 4-Bet.' },
  { key: 'squeeze', label: 'Squeeze', group: 'preflop', kind: 'rate', def: '3-Bet, nachdem der erste Raise mindestens einen Caller hatte (nur wenn ein Raise erlaubt ist).' },
  { key: 'ats', label: 'Attempt to Steal', group: 'preflop', kind: 'rate', def: 'Raise in ungeöffneten Pot aus CO, BTN oder SB.' },
  { key: 'foldToSteal', label: 'Fold to Steal', group: 'preflop', kind: 'rate', def: 'SB/BB folden gegen einen Steal-Versuch ohne Caller davor.' },
  { key: 'blindDefense', label: 'Blind Defense', group: 'preflop', kind: 'rate', def: 'SB/BB callen oder raisen gegen einen Steal-Versuch ohne Caller davor.' },
  { key: 'af', label: 'Aggression Factor', group: 'postflop', kind: 'ratio', def: 'Postflop (Bets + Raises) / Calls. Gespeichert als [Bets+Raises, Calls].' },
  { key: 'afq', label: 'Aggression Frequency', group: 'postflop', kind: 'rate', def: 'Postflop (Bets + Raises) / (Bets + Raises + Calls + Folds), Definition wie PokerTracker 4 (Checks zählen nicht).' },
  { key: 'cbetFlop', label: 'Flop C-Bet', group: 'postflop', kind: 'rate', def: 'Preflop-Aggressor setzt auf dem Flop, wenn vor ihm niemand gesetzt hat.' },
  { key: 'cbetTurn', label: 'Turn C-Bet', group: 'postflop', kind: 'rate', def: 'Nach Flop-C-Bet, die nur gecallt wurde (Preflop-Aggressor blieb letzter Aggressor des Flops), erneut Bet am Turn, wenn vor ihm niemand gesetzt hat.' },
  { key: 'cbetRiver', label: 'River C-Bet', group: 'postflop', kind: 'rate', def: 'Nach C-Bets auf Flop und Turn, die jeweils nur gecallt wurden, erneut Bet am River.' },
  { key: 'delayedCbet', label: 'Delayed C-Bet', group: 'postflop', kind: 'rate', def: 'Preflop-Aggressor, Flop von allen gecheckt, Bet am Turn, wenn vor ihm niemand gesetzt hat.' },
  { key: 'foldToCbetFlop', label: 'Fold to Flop C-Bet', group: 'postflop', kind: 'rate', def: 'Fold gegen die Flop-C-Bet des Preflop-Aggressors (noch kein Raise davor).' },
  { key: 'foldToCbetTurn', label: 'Fold to Turn C-Bet', group: 'postflop', kind: 'rate', def: 'Fold gegen die Turn-C-Bet.' },
  { key: 'foldToCbetRiver', label: 'Fold to River C-Bet', group: 'postflop', kind: 'rate', def: 'Fold gegen die River-C-Bet.' },
  { key: 'checkRaise', label: 'Check-Raise', group: 'postflop', kind: 'rate', def: 'Raise nach eigenem Check auf derselben Straße. Gelegenheit: Bet nach eigenem Check (einmal je Straße), nur wenn ein Raise erlaubt ist.' },
  { key: 'raiseVsBet', label: 'Raise gegen Bet', group: 'postflop', kind: 'rate', def: 'Postflop Raise als erste Reaktion auf die erste Bet einer Straße (ohne vorherigen eigenen Check auf dieser Straße), nur wenn ein Raise erlaubt ist (0.3.0, Re-Raise-Modell).' },
  { key: 'checkRaiseFlop', label: 'Check-Raise Flop', group: 'postflop', kind: 'rate', def: 'Wie Check-Raise, nur Flop.' },
  { key: 'donkFlop', label: 'Donk Bet Flop', group: 'postflop', kind: 'rate', def: 'Bet auf dem Flop vor dem Preflop-Aggressor, der noch im Pot ist und noch nicht gehandelt hat.' },
  { key: 'doubleBarrel', label: 'Double Barrel', group: 'postflop', kind: 'rate', def: 'Letzter Aggressor des Flops setzt am Turn erneut (unabhängig von Preflop-Aggression).' },
  { key: 'tripleBarrel', label: 'Triple Barrel', group: 'postflop', kind: 'rate', def: 'Letzter Aggressor von Flop und Turn setzt am River erneut.' },
  { key: 'wtsd', label: 'Went to Showdown', group: 'postflop', kind: 'rate', def: 'Showdown erreicht. Gelegenheit: Flop gesehen.' },
  { key: 'wsd', label: 'Won Money at Showdown', group: 'postflop', kind: 'rate', def: 'Am Showdown Geld gewonnen (ohne zurückgegebene Einsätze). Gelegenheit: Showdown erreicht.' },
];
export const STAT_KEYS = STAT_DEFS.map((d) => d.key);

const STEAL_POS = new Set(['CO', 'BTN', 'SB']);
const PRE_TYPES = new Set(['ante', 'sb', 'bb']);

const sizeBucket = (f) => (f <= 0.25 ? '≤25%' : f <= 0.4 ? '26–40%' : f <= 0.6 ? '41–60%' : f <= 0.8 ? '61–80%' : f <= 1.1 ? '81–110%' : f <= 1.5 ? '111–150%' : '>150%');
const stackBucket = (bbs) => (bbs < 20 ? '<20' : bbs < 40 ? '20–40' : bbs < 80 ? '40–80' : bbs < 150 ? '80–150' : '≥150');
const LETTER = { fold: 'f', check: 'x', call: 'c', bet: 'b', raise: 'r' };

/** Schlüssel eines Spielers: Identitätsraum + ID. */
export const playerKey = (hand, seat) => `${hand.source.ns}/${hand.seats.find((s) => s.seat === seat).player}`;

/**
 * Extrahiert alle Beobachtungen einer Hand.
 * @returns {Map<number, {key:string, seat:number, pos:string, stats:Object<string,[number,number]>, sizing:{k:string,b:string}[], line:string, events:object[], shown:object|null, name:string}>}
 */
export function extractHand(h) {
  const out = new Map();
  const live = new Set(h.seats.map((s) => s.seat));
  let posMap = null;
  const pf = new Map();
  for (const s of h.seats) {
    out.set(s.seat, { key: `${h.source.ns}/${s.player}`, seat: s.seat, name: s.name, pos: null, stats: {}, sizing: [], lineParts: [[], [], [], []], events: [], shown: null });
    pf.set(s.seat, { decided: false, vpip: false, pfr: false, faced2: false, faced3: false, faced4: false, limpResp: false, sawSteal: false });
  }
  const inc = (seat, key, hit) => {
    const o = out.get(seat);
    for (const k of [key, `${key}@${o.pos}`]) {
      const v = o.stats[k] || (o.stats[k] = [0, 0]);
      v[1]++;
      if (hit) v[0]++;
    }
  };
  const add = (seat, key, x, n) => {
    const o = out.get(seat);
    for (const k of [key, `${key}@${o.pos}`]) {
      const v = o.stats[k] || (o.stats[k] = [0, 0]);
      v[0] += x; v[1] += n;
    }
  };
  const P = { raises: 0, limpers: 0, opener: null, threeBettor: null, fourBettor: null, callersOfOpen: 0, stealOpen: false, lastRaiser: null, openTo: 0, limped: new Set() };
  let sawFlop = null;
  let curSt = 0;
  const S = [null, null, null, null].map(() => ({ bets: 0, decided: new Set(), checked: new Set(), crOpp: new Set(), facedCbet: new Set(), lastAgg: null, cbetActive: false }));
  let flopCbet = false, turnCbet = false;
  const stackStart = new Map(h.seats.map((s) => [s.seat, s.stack]));
  const bb = h.game.bb;

  const st = walk(h, (a, L, state) => {
    if (!posMap) {
      posMap = state.position;
      for (const o of out.values()) o.pos = posMap.get(o.seat);
    }
    if (a.st !== curSt) {
      if (curSt === 0 && sawFlop === null) sawFlop = new Set(live);
      curSt = a.st;
    }
    const p = a.seat, o = out.get(p), t = a.type;
    const effStack = effectiveStackBB(state, p, bb);
    const nOpp = state.players.filter((q) => !q.folded && q.seat !== p).length;
    if (a.st === 0) {
      const f = pf.get(p);
      const first = !f.decided;
      const unopened = P.raises === 0 && P.limpers === 0;
      let facing = P.raises === 0 ? (P.limpers ? 'limped' : 'unopened') : P.raises === 1 ? 'raise' : P.raises === 2 ? '3bet' : '4bet+';
      if (first && unopened) {
        inc(p, 'rfi', t === 'raise');
        inc(p, 'openLimp', t === 'call');
        if (STEAL_POS.has(o.pos)) inc(p, 'ats', t === 'raise');
      }
      if (first && P.raises === 0 && P.limpers > 0 && o.pos !== 'BB') inc(p, 'overlimp', t === 'call');
      if (P.limped.has(p) && P.raises >= 1 && !f.limpResp) {
        f.limpResp = true;
        inc(p, 'limpCall', t === 'call');
        inc(p, 'limpFold', t === 'fold');
        inc(p, 'limpRaise', t === 'raise');
      }
      if (P.raises === 1 && p !== P.opener && !f.faced2) {
        f.faced2 = true;
        if (L.canRaise) {
          inc(p, 'threeBet', t === 'raise');
          if (P.callersOfOpen > 0) inc(p, 'squeeze', t === 'raise');
        }
        if (P.stealOpen && P.callersOfOpen === 0 && (o.pos === 'SB' || o.pos === 'BB')) {
          inc(p, 'foldToSteal', t === 'fold');
          inc(p, 'blindDefense', t === 'call' || t === 'raise');
        }
      }
      if (P.raises === 2 && p !== P.threeBettor && !f.faced3) {
        f.faced3 = true;
        if (L.canRaise) inc(p, 'fourBet', t === 'raise');
        if (p === P.opener) inc(p, 'foldTo3Bet', t === 'fold');
        if (p === P.opener && L.canRaise) inc(p, 'fourBetOpener', t === 'raise');
      }
      if (P.raises >= 3 && p !== P.fourBettor && !f.faced4) {
        f.faced4 = true;
        if (P.raises === 3 && L.canRaise) inc(p, 'fiveBet', t === 'raise');
        if (p === P.threeBettor && P.raises === 3) inc(p, 'foldTo4Bet', t === 'fold');
      }
      // Größen
      if (t === 'raise') {
        if (P.raises === 0) o.sizing.push({ k: 'pre:open', b: `${Math.round((a.to / bb) * 2) / 2}bb` });
        else if (P.raises === 1) o.sizing.push({ k: 'pre:3bet', b: `${Math.round((a.to / P.openTo) * 2) / 2}x` });
      }
      o.events.push({ st: 0, pos: o.pos, facing, canCheck: L.canCheck, canRaise: L.canRaise, action: t, stack: stackBucket(effStack), nOpp, limpers: P.limpers });
      // Zustand fortschreiben
      f.decided = true;
      if (t === 'call' || t === 'raise') f.vpip = true;
      if (t === 'raise') {
        f.pfr = true;
        P.raises++;
        if (P.raises === 1) { P.opener = p; P.stealOpen = unopened && STEAL_POS.has(o.pos); P.openTo = a.to; }
        if (P.raises === 2) P.threeBettor = p;
        if (P.raises === 3) P.fourBettor = p;
        P.lastRaiser = p;
      } else if (t === 'call') {
        if (P.raises === 0) { P.limpers++; P.limped.add(p); }
        else if (P.raises === 1) P.callersOfOpen++;
      }
    } else {
      const s = a.st, SS = S[s];
      const first = !SS.decided.has(p);
      const pfa = P.lastRaiser;
      const facing = L.toCall > 0;
      if (s === 1 && p === pfa && first && SS.bets === 0) { inc(p, 'cbetFlop', t === 'bet'); if (t === 'bet') { flopCbet = true; SS.cbetActive = true; } }
      if (s === 2 && p === pfa && flopCbet && S[1].lastAgg === pfa && first && SS.bets === 0) { inc(p, 'cbetTurn', t === 'bet'); if (t === 'bet') { turnCbet = true; SS.cbetActive = true; } }
      if (s === 3 && p === pfa && turnCbet && S[2].lastAgg === pfa && first && SS.bets === 0) { inc(p, 'cbetRiver', t === 'bet'); if (t === 'bet') SS.cbetActive = true; }
      if (s === 2 && p === pfa && S[1].bets === 0 && S[1].decided.size > 0 && first && SS.bets === 0) inc(p, 'delayedCbet', t === 'bet');
      if (SS.cbetActive && SS.bets === 1 && p !== pfa && !SS.facedCbet.has(p)) {
        SS.facedCbet.add(p);
        inc(p, ['', 'foldToCbetFlop', 'foldToCbetTurn', 'foldToCbetRiver'][s], t === 'fold');
      }
      if (!SS.checked.has(p) && facing && SS.bets === 1 && first && L.canRaise) inc(p, 'raiseVsBet', t === 'raise');
      if (SS.checked.has(p) && facing && !SS.crOpp.has(p) && L.canRaise) {
        SS.crOpp.add(p);
        inc(p, 'checkRaise', t === 'raise');
        if (s === 1) inc(p, 'checkRaiseFlop', t === 'raise');
      }
      const pfaState = pfa !== null ? state.players.find((q) => q.seat === pfa) : null;
      if (s === 1 && pfaState && p !== pfa && live.has(pfa) && !pfaState.allIn && !SS.decided.has(pfa) && SS.bets === 0 && first) inc(p, 'donkFlop', t === 'bet');
      if (s === 2 && S[1].lastAgg === p && first && SS.bets === 0) inc(p, 'doubleBarrel', t === 'bet');
      if (s === 3 && S[1].lastAgg === p && S[2].lastAgg === p && first && SS.bets === 0) inc(p, 'tripleBarrel', t === 'bet');
      if (t === 'bet' || t === 'raise') { add(p, 'af', 1, 0); add(p, 'afq', 1, 1); }
      else if (t === 'call') { add(p, 'af', 0, 1); add(p, 'afq', 0, 1); }
      else if (t === 'fold') add(p, 'afq', 0, 1);
      let sb = null;
      if (t === 'bet') { sb = sizeBucket(a.amount / L.pot); o.sizing.push({ k: `${['', 'flop', 'turn', 'river'][s]}:bet`, b: sb }); }
      if (t === 'raise') { sb = sizeBucket((a.to - L.currentBet) / (L.pot + L.toCall)); o.sizing.push({ k: `${['', 'flop', 'turn', 'river'][s]}:raise`, b: sb }); }
      const tex = boardTexture(h.board.slice(0, [0, 3, 4, 5][s]));
      o.events.push({ st: s, pos: o.pos, facing: facing ? (SS.bets >= 2 ? 'raise' : 'bet') : 'none', canCheck: L.canCheck, canRaise: L.canRaise, action: t, size: sb, stack: stackBucket(effStack), nOpp, isPFA: p === pfa, ip: isInPosition(state, p), tex: tex.bucket + (tex.paired ? '+paired' : ''), suit: tex.suitClass });
      if (t === 'bet' || t === 'raise') { SS.bets++; SS.lastAgg = p; }
      if (t === 'check') SS.checked.add(p);
      SS.decided.add(p);
    }
    o.lineParts[a.st].push(LETTER[t]);
    if (t === 'fold') live.delete(p);
  });
  if (!posMap) { posMap = st.position; for (const o of out.values()) o.pos = posMap.get(o.seat); }
  // Flop gesehen: wenn die Hand über Preflop hinausging (auch All-in-Runout ohne Flop-Aktionen)
  if (sawFlop === null && live.size > 1 && h.board.length >= 3) sawFlop = new Set(live);
  for (const [seat, f] of pf) {
    if (f.decided) { inc(seat, 'vpip', f.vpip); inc(seat, 'pfr', f.pfr); }
  }
  // Showdown
  const showdown = !!h.result.showdown;
  const totals = new Map(st.players.map((q) => [q.seat, q.total]));
  const sorted = [...totals.entries()].sort((x, y) => y[1] - x[1]);
  const returned = sorted.length > 1 && sorted[0][1] > sorted[1][1] ? { seat: sorted[0][0], amount: sorted[0][1] - sorted[1][1] } : null;
  if (sawFlop) for (const seat of sawFlop) inc(seat, 'wtsd', showdown && live.has(seat));
  if (showdown) for (const seat of live) {
    const won = (h.result.collected[seat] || 0) - (returned && returned.seat === seat ? returned.amount : 0);
    inc(seat, 'wsd', won > 0);
  }
  const shownMap = new Map(h.shown.map((x) => [x.seat, x.cards]));
  for (const o of out.values()) {
    o.line = o.lineParts.map((x) => x.join('')).join('/').replace(/\/+$/, '');
    delete o.lineParts;
    const cards = shownMap.get(o.seat);
    if (cards) {
      const cs = parseCards(cards);
      const cat = h.board.length === 5 ? categoryOf(evaluate([...cs, ...parseCards(h.board)])) : null;
      o.shown = { handId: h.id, ts: h.ts, cards, cls: classOf(cs[0], cs[1]), pos: o.pos, line: o.line, board: h.board.join(''), category: cat === null ? null : CATEGORY_NAMES[cat], net: (h.result.collected[o.seat] || 0) - (totals.get(o.seat) || 0) };
    }
    o.net = (h.result.collected[o.seat] || 0) - (totals.get(o.seat) || 0);
    o.stackBB = stackStart.get(o.seat) / bb;
  }
  return out;
}

function effectiveStackBB(state, seat, bb) {
  const me = state.players.find((q) => q.seat === seat);
  const others = state.players.filter((q) => q.seat !== seat && !q.folded).map((q) => q.stack + q.commit);
  if (!others.length) return (me.stack + me.commit) / bb;
  return Math.min(me.stack + me.commit, Math.max(...others)) / bb;
}

function isInPosition(state, seat) {
  // Postflop: Spieler handeln ab links vom Button; in Position = letzter lebender Spieler in dieser Reihenfolge
  const n = state.n;
  let last = null;
  for (let k = 1; k <= n; k++) {
    const q = state.players[(state.bi + k) % n];
    if (!q.folded) last = q.seat;
  }
  return last === seat;
}
