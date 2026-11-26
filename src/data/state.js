// Regel-Zustandsmaschine einer No-Limit-Hold'em-Hand (eine Quelle der Wahrheit für Simulator UND Import-Prüfung).
// Abgedeckt: Antes, Blinds, Heads-up-Sonderregel (Button = Small Blind), Mindest-Raise,
// unvollständige All-in-Raises (öffnen das Raisen nur kumuliert ab einem vollen Raise wieder, TDA 49-A), Side Pots, nicht gecallte Einsätze,
// ungerade Chips an den ersten Gewinner links vom Button.

export const POSITION_NAMES = {
  2: ['BTN', 'BB'],
  3: ['BTN', 'SB', 'BB'],
  4: ['BTN', 'SB', 'BB', 'CO'],
  5: ['BTN', 'SB', 'BB', 'UTG', 'CO'],
  6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'],
  7: ['BTN', 'SB', 'BB', 'UTG', 'LJ', 'HJ', 'CO'],
  8: ['BTN', 'SB', 'BB', 'UTG', 'UTG1', 'LJ', 'HJ', 'CO'],
  9: ['BTN', 'SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO'],
};

export class IllegalAction extends Error {}

export class HandState {
  /**
   * @param {{seats:{seat:number,stack:number}[], button:number, sb:number, bb:number, ante?:number}} o
   */
  constructor({ seats, button, sb, bb, ante = 0 }) {
    if (!Array.isArray(seats) || seats.length < 2 || seats.length > 9) throw new IllegalAction('2 bis 9 Spieler erwartet');
    if (!(Number.isInteger(sb) && Number.isInteger(bb) && sb > 0 && bb >= sb)) throw new IllegalAction('Ungültige Blinds');
    const sorted = [...seats].sort((a, b) => a.seat - b.seat);
    this.players = sorted.map((s) => {
      if (!Number.isInteger(s.stack) || s.stack <= 0) throw new IllegalAction(`Ungültiger Stack auf Platz ${s.seat}`);
      return { seat: s.seat, start: s.stack, stack: s.stack, commit: 0, total: 0, folded: false, allIn: false, acted: false, frc: -1, betSeen: 0 };
    });
    this.idx = new Map(this.players.map((p, i) => [p.seat, i]));
    if (!this.idx.has(button)) throw new IllegalAction('Button-Platz ist nicht besetzt');
    this.n = this.players.length;
    this.bi = this.idx.get(button);
    this.button = button;
    this.sb = sb; this.bb = bb; this.ante = ante;
    this.sbI = this.n === 2 ? this.bi : (this.bi + 1) % this.n;
    this.bbI = (this.sbI + 1) % this.n;
    const names = POSITION_NAMES[this.n];
    this.position = new Map(this.players.map((p, i) => [p.seat, names[(i - this.bi + this.n) % this.n]]));
    this.street = 0;
    this.currentBet = 0;
    this.lastFull = bb;
    this.fullRaises = 0;
    this.actions = [];
    this.cursor = -1;
    this.forcedDone = false;
  }

  /** Zahlt Antes und Blinds und gibt die erzwungenen Aktionen zurück. */
  postForced() {
    if (this.forcedDone) throw new IllegalAction('Blinds bereits gesetzt');
    const out = [];
    if (this.ante > 0) {
      for (let k = 0; k < this.n; k++) {
        const i = (this.sbI + k) % this.n, p = this.players[i];
        const amt = Math.min(this.ante, p.stack);
        p.stack -= amt; p.total += amt;
        if (p.stack === 0) p.allIn = true;
        out.push(this._rec(p, 'ante', amt, 0));
      }
    }
    for (const [i, type, size] of [[this.sbI, 'sb', this.sb], [this.bbI, 'bb', this.bb]]) {
      const p = this.players[i];
      if (p.allIn) continue;
      const amt = Math.min(size, p.stack);
      p.stack -= amt; p.commit += amt; p.total += amt;
      if (p.stack === 0) p.allIn = true;
      out.push(this._rec(p, type, amt, p.commit));
    }
    this.currentBet = this.bb;
    this.lastFull = this.bb;
    this.cursor = this.bbI; // Erster Spieler nach dem Big Blind (heads-up: der Button/Small Blind)
    this.forcedDone = true;
    this.actions.push(...out);
    return out;
  }

  _rec(p, type, amount, to) {
    return { st: this.street, seat: p.seat, type, amount, to, allIn: p.allIn };
  }

  /** Anzahl Spieler, die noch nicht gefoldet haben. */
  get live() { return this.players.filter((p) => !p.folded).length; }
  /** Spieler, die noch handeln können (nicht gefoldet, nicht all-in). */
  get canActCount() { return this.players.filter((p) => !p.folded && !p.allIn).length; }

  /** Platz, der als Nächstes handeln muss, oder null (Setzrunde beendet oder Hand vorbei). */
  get toAct() {
    if (!this.forcedDone) return null;
    if (this.live <= 1) return null;
    for (let k = 1; k <= this.n; k++) {
      const p = this.players[(this.cursor + k) % this.n];
      if (p.folded || p.allIn) continue;
      if (!p.acted || p.commit < this.currentBet) {
        // Nur ein handlungsfähiger Spieler, dem niemand mehr Einsatz voraus hat: nichts mehr zu tun
        // (z. B. Heads-up, BB all-in für weniger als den bereits gesetzten SB)
        if (this.canActCount === 1) {
          let maxOther = 0;
          for (const q of this.players) if (q !== p && !q.folded) maxOther = Math.max(maxOther, q.commit);
          if (p.commit >= maxOther) return null;
        }
        return p.seat;
      }
    }
    return null;
  }

  get roundComplete() { return this.forcedDone && this.toAct === null; }
  get handOver() { return this.live <= 1; }

  /** Erlaubte Aktionen des Spielers am Zug. */
  legal() {
    const seat = this.toAct;
    if (seat === null) return null;
    const p = this.players[this.idx.get(seat)];
    const toCall = Math.min(this.currentBet - p.commit, p.stack);
    const others = this.players.filter((q) => q !== p && !q.folded && !q.allIn).length;
    // Raise-Recht: noch nicht gehandelt, seither ein voller Raise, oder kumulierte kurze All-ins
    // ergeben zusammen mindestens einen vollen Raise (TDA-Regel 49-A)
    const raiseRight = p.frc < 0 || this.fullRaises > p.frc || this.currentBet - p.betSeen >= this.lastFull;
    const maxTo = p.commit + p.stack;
    let minTo = this.currentBet === 0 ? this.bb : this.currentBet + this.lastFull;
    const canRaise = raiseRight && others > 0 && maxTo > this.currentBet;
    if (minTo > maxTo) minTo = maxTo; // nur All-in möglich
    return {
      seat, toCall, canCheck: toCall === 0, canCall: toCall > 0, canFold: true,
      canRaise, type: this.currentBet === 0 ? 'bet' : 'raise', minTo, maxTo,
      pot: this.potTotal(), currentBet: this.currentBet, commit: p.commit, stack: p.stack,
    };
  }

  potTotal() {
    let s = 0;
    for (const p of this.players) s += p.total;
    return s;
  }

  /**
   * Führt eine Aktion des Spielers am Zug aus. a = {type, to?}. Gibt den normierten Datensatz zurück.
   * Wirft IllegalAction bei Regelverstoß.
   */
  apply(a) {
    const L = this.legal();
    if (!L) throw new IllegalAction('Niemand ist am Zug');
    if (a.seat !== undefined && a.seat !== L.seat) throw new IllegalAction(`Platz ${a.seat} ist nicht am Zug (am Zug: ${L.seat})`);
    const i = this.idx.get(L.seat), p = this.players[i];
    let rec;
    switch (a.type) {
      case 'fold':
        p.folded = true;
        rec = this._rec(p, 'fold', 0, p.commit);
        break;
      case 'check':
        if (!L.canCheck) throw new IllegalAction(`Check nicht erlaubt, ${L.toCall} offen`);
        rec = this._rec(p, 'check', 0, p.commit);
        break;
      case 'call': {
        if (!L.canCall) throw new IllegalAction('Nichts zu callen');
        const amt = L.toCall;
        p.stack -= amt; p.commit += amt; p.total += amt;
        if (p.stack === 0) p.allIn = true;
        rec = this._rec(p, 'call', amt, p.commit);
        break;
      }
      case 'bet':
      case 'raise': {
        if (!L.canRaise) throw new IllegalAction('Raise nicht erlaubt');
        if (a.type !== L.type) throw new IllegalAction(`Erwartet "${L.type}", erhalten "${a.type}"`);
        const to = a.to;
        if (!Number.isInteger(to) || to < L.minTo || to > L.maxTo) throw new IllegalAction(`Ungültige Höhe ${to} (erlaubt ${L.minTo}–${L.maxTo})`);
        const amt = to - p.commit;
        const inc = to - this.currentBet;
        const full = inc >= this.lastFull || (this.currentBet === 0 && to >= this.bb);
        if (!full && to !== L.maxTo) throw new IllegalAction('Raise unter dem Minimum ohne All-in');
        p.stack -= amt; p.commit = to; p.total += amt;
        if (p.stack === 0) p.allIn = true;
        if (full) { this.lastFull = this.currentBet === 0 ? to : inc; this.fullRaises++; }
        this.currentBet = to;
        for (const q of this.players) if (q !== p && !q.folded && !q.allIn) q.acted = false;
        rec = this._rec(p, a.type, amt, to);
        rec.full = full;
        break;
      }
      default:
        throw new IllegalAction(`Unbekannte Aktion ${a.type}`);
    }
    p.acted = true;
    p.frc = this.fullRaises;
    p.betSeen = this.currentBet;
    this.cursor = i;
    this.actions.push(rec);
    return rec;
  }

  /** Nächste Straße: setzt Einsätze der Straße zurück, erster Spieler links vom Button. */
  nextStreet() {
    if (this.street >= 3) throw new IllegalAction('Nach dem River gibt es keine Straße mehr');
    this.street++;
    for (const p of this.players) { p.commit = 0; p.acted = false; p.frc = -1; p.betSeen = 0; }
    this.currentBet = 0;
    this.lastFull = this.bb;
    this.fullRaises = 0;
    this.cursor = this.bi;
  }

  /**
   * Abrechnung. scores: Map Platz → Handwert (höher = besser) für alle nicht gefoldeten Spieler
   * bei Showdown; ohne Showdown (ein Spieler übrig) leer.
   * @returns {{pots:{amount:number,eligible:number[],winners:number[]}[], collected:Object<number,number>, returned:{seat:number,amount:number}|null, showdown:boolean}}
   */
  settle(scores = new Map()) {
    const P = this.players;
    // Nicht gecallter Einsatz zurück
    const byTotal = [...P].sort((a, b) => b.total - a.total);
    let returned = null;
    if (byTotal.length > 1 && byTotal[0].total > byTotal[1].total) {
      const amt = byTotal[0].total - byTotal[1].total;
      returned = { seat: byTotal[0].seat, amount: amt };
    }
    const contrib = new Map(P.map((p) => [p.seat, p.total - (returned && returned.seat === p.seat ? returned.amount : 0)]));
    const live = P.filter((p) => !p.folded);
    const showdown = live.length > 1;
    const levels = [...new Set(live.map((p) => contrib.get(p.seat)))].sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    for (const lv of levels) {
      let amount = 0;
      for (const p of P) amount += Math.max(0, Math.min(contrib.get(p.seat), lv) - prev);
      const eligible = live.filter((p) => contrib.get(p.seat) >= lv).map((p) => p.seat);
      if (amount > 0) pots.push({ amount, eligible, winners: [] });
      prev = lv;
    }
    // Reste toter Einsätze oberhalb der höchsten Stufe lebender Spieler (z. B. Fold nach Überbet) in den letzten Pot
    let rest = 0;
    for (const p of P) rest += Math.max(0, contrib.get(p.seat) - prev);
    if (rest > 0) pots[pots.length - 1].amount += rest;
    const collected = {};
    for (const p of P) collected[p.seat] = 0;
    if (returned) collected[returned.seat] += returned.amount;
    const order = (seat) => (this.idx.get(seat) - this.bi - 1 + 2 * this.n) % this.n; // links vom Button zuerst
    for (const pot of pots) {
      let winners;
      if (!showdown) winners = [live[0].seat];
      else {
        let best = -Infinity;
        for (const s of pot.eligible) {
          const v = scores.get(s);
          if (v === undefined) throw new IllegalAction(`Kein Handwert für Platz ${s}`);
          if (v > best) best = v;
        }
        winners = pot.eligible.filter((s) => scores.get(s) === best).sort((a, b) => order(a) - order(b));
      }
      pot.winners = winners;
      const share = Math.floor(pot.amount / winners.length);
      let odd = pot.amount - share * winners.length;
      for (const w of winners) { collected[w] += share + (odd > 0 ? 1 : 0); if (odd > 0) odd--; }
    }
    return { pots, collected, returned, showdown };
  }
}
