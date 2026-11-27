// System C (Prototyp) – eigene Regelprüfung No-Limit Hold'em (Regelsatz "systemc-nlhe-1", Wortlaut in
// docs/SYSTEM_C_SPEZIFIKATION.md, Abschnitt 4.1). Eigenständig nach dem Regeltext geschrieben, ohne PAI-Code.
//
// Kurzfassung:
//  R-1 Antes von allen, dann Small Blind und Big Blind (heads-up postet der Button den Small Blind); jeweils höchstens der
//      Stack (sonst all-in). Der zu callende Betrag preflop ist der volle Big Blind, auch wenn der Big Blind kürzer ist.
//  R-2 Reihenfolge: preflop beginnt der Spieler links vom Big Blind (heads-up der Button), danach der erste aktive Spieler
//      links vom Button. Am Zug ist reihum der nächste nicht gefoldete, nicht all-in Spieler, der noch handeln muss.
//  R-3 Eine Setzrunde endet, wenn jeder nicht gefoldete, nicht all-in Spieler seit dem letzten Bet/Raise gehandelt und den
//      höchsten Einsatz erreicht hat; oder wenn höchstens ein Spieler handeln kann und dessen Einsatz nicht unter dem
//      höchsten Einsatz der übrigen liegt.
//  R-4 Check nur ohne offenen Betrag; Call = min(offener Betrag, Stack); Fold ist immer zulässig (bei möglichem Check aber
//      dominiert – Hinweis, kein Regelfehler).
//  R-5 Bet/Raise „auf T“: Mindestbetrag preflop/postflop = höchster Einsatz + Größe des letzten vollen Bets/Raises (zu
//      Beginn jeder Straße = Big Blind; ein erster Bet muss mindestens den Big Blind betragen); höchstens Einsatz + Stack.
//      Liegt das Minimum über dem Stack, ist nur all-in zulässig. Kleinere Beträge nur als all-in (unvollständiger Raise).
//  R-6 Raise-Recht (TDA-Regel zum Wiedereröffnen): Ein Spieler darf erhöhen, wenn er in dieser Setzrunde noch nicht gehandelt
//      hat oder wenn der höchste Einsatz seit seiner letzten Handlung um mindestens die Größe des letzten vollen Raises
//      gestiegen ist (unvollständige All-in-Raises zählen kumuliert). Zusätzlich muss mindestens ein anderer Spieler
//      weder gefoldet noch all-in sein.

export const RULESET = 'systemc-nlhe-1';

export class RuleViolation extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export class BettingState {
  /** @param {{seats:{seat:number,stack:number}[], button:number, sb:number, bb:number, ante?:number}} o */
  constructor({ seats, button, sb, bb, ante = 0 }) {
    if (!Array.isArray(seats) || seats.length < 2 || seats.length > 9) throw new RuleViolation('AUFBAU', '2 bis 9 Spieler erwartet');
    if (!(Number.isSafeInteger(sb) && Number.isSafeInteger(bb) && sb > 0 && bb >= sb && Number.isSafeInteger(ante) && ante >= 0)) throw new RuleViolation('AUFBAU', 'Ungültige Blinds/Ante');
    this.p = [...seats].sort((a, b) => a.seat - b.seat).map((s) => {
      if (!Number.isSafeInteger(s.stack) || s.stack <= 0) throw new RuleViolation('AUFBAU', `Ungültiger Stack auf Platz ${s.seat}`);
      return { seat: s.seat, start: s.stack, stack: s.stack, street: 0, total: 0, folded: false, allIn: false, acted: false, mustAct: true, lastFaced: 0 };
    });
    this.n = this.p.length;
    this.at = (seat) => this.p.findIndex((x) => x.seat === seat);
    this.bIdx = this.at(button);
    if (this.bIdx < 0) throw new RuleViolation('AUFBAU', 'Button-Platz nicht besetzt');
    this.button = button; this.sb = sb; this.bb = bb; this.ante = ante;
    this.sbIdx = this.n === 2 ? this.bIdx : (this.bIdx + 1) % this.n;
    this.bbIdx = (this.sbIdx + 1) % this.n;
    this.streetNo = 0; this.high = 0; this.fullSize = bb; this.last = -1; this.log = []; this.posted = false;
  }

  /** R-1: Antes und Blinds. */
  post() {
    if (this.posted) throw new RuleViolation('AUFBAU', 'Blinds bereits gesetzt');
    const pay = (pl, amt) => { const a = Math.min(amt, pl.stack); pl.stack -= a; pl.total += a; if (pl.stack === 0) pl.allIn = true; return a; };
    if (this.ante > 0) for (let k = 0; k < this.n; k++) { const pl = this.p[(this.sbIdx + k) % this.n]; this.log.push({ st: 0, seat: pl.seat, type: 'ante', amount: pay(pl, this.ante) }); }
    for (const [i, type, amt] of [[this.sbIdx, 'sb', this.sb], [this.bbIdx, 'bb', this.bb]]) {
      const pl = this.p[i];
      if (pl.allIn) continue;
      const a = pay(pl, amt); pl.street += a;
      this.log.push({ st: 0, seat: pl.seat, type, amount: a, to: pl.street });
    }
    this.high = this.bb; this.fullSize = this.bb; this.last = this.bbIdx; this.posted = true;
    return this;
  }

  get street() { return this.streetNo; }
  get pot() { return this.p.reduce((s, x) => s + x.total, 0); }
  get liveCount() { return this.p.filter((x) => !x.folded).length; }
  player(seat) { return this.p[this.at(seat)]; }

  _needs(x) { return !x.folded && !x.allIn && (x.mustAct || x.street < this.high); }

  /** R-2/R-3: Platz am Zug oder null. */
  toAct() {
    if (!this.posted || this.liveCount <= 1) return null;
    const able = this.p.filter((x) => !x.folded && !x.allIn);
    if (able.length === 1) {
      const x = able[0];
      const maxOther = Math.max(0, ...this.p.filter((q) => q !== x && !q.folded).map((q) => q.street));
      if (x.street >= maxOther) return null;
    }
    for (let k = 1; k <= this.n; k++) {
      const x = this.p[(this.last + k) % this.n];
      if (this._needs(x)) return x.seat;
    }
    return null;
  }

  roundComplete() { return this.posted && this.toAct() === null; }

  /** R-4 bis R-6: zulässige Aktionen. */
  legal() {
    const seat = this.toAct();
    if (seat === null) return null;
    const x = this.player(seat);
    const toCall = Math.min(this.high - x.street, x.stack);
    const others = this.p.filter((q) => q !== x && !q.folded && !q.allIn).length;
    const right = !x.acted || this.high - x.lastFaced >= this.fullSize;
    const maxTo = x.street + x.stack;
    let minTo = this.high === 0 ? this.bb : this.high + this.fullSize;
    const canRaise = right && others > 0 && maxTo > this.high;
    if (minTo > maxTo) minTo = maxTo;
    return {
      seat, toCall, canCheck: this.high === x.street, canCall: this.high > x.street, canFold: true, canRaise,
      kind: this.high === 0 ? 'bet' : 'raise', minTo: canRaise ? minTo : null, maxTo: canRaise ? maxTo : null,
      pot: this.pot, high: this.high, commit: x.street, stack: x.stack,
    };
  }

  /** Prüft eine Aktion ohne sie auszuführen. @returns {{ok:boolean, code?:string, message?:string, dominated?:boolean}} */
  check(a) {
    const L = this.legal();
    if (!L) return { ok: false, code: 'NIEMAND_AM_ZUG', message: 'Niemand ist am Zug' };
    if (a.seat !== undefined && a.seat !== L.seat) return { ok: false, code: 'NICHT_AM_ZUG', message: `Platz ${a.seat} ist nicht am Zug (am Zug: ${L.seat})` };
    switch (a.type) {
      case 'fold': return { ok: true, dominated: L.canCheck };
      case 'check': return L.canCheck ? { ok: true } : { ok: false, code: 'CHECK_UNZULAESSIG', message: `Check mit offenem Betrag ${L.toCall}` };
      case 'call': return L.canCall ? { ok: true } : { ok: false, code: 'NICHTS_ZU_CALLEN', message: 'Kein offener Betrag' };
      case 'bet': case 'raise': {
        if (!L.canRaise) return { ok: false, code: 'KEIN_RAISE_RECHT', message: 'Erhöhen nicht zulässig (Raise-Recht, keine Gegner mit Stack oder kein Stack)' };
        if (a.type !== L.kind) return { ok: false, code: 'TYP_FALSCH', message: `Erwartet ${L.kind}, erhalten ${a.type}` };
        if (!Number.isSafeInteger(a.to)) return { ok: false, code: 'BETRAG_UNGUELTIG', message: 'Betrag fehlt' };
        if (a.to > L.maxTo) return { ok: false, code: 'BETRAG_UEBER_STACK', message: `Betrag ${a.to} über dem Maximum ${L.maxTo}` };
        if (a.to < L.minTo) return { ok: false, code: 'RAISE_ZU_KLEIN', message: `Betrag ${a.to} unter dem Minimum ${L.minTo}` };
        return { ok: true };
      }
      default: return { ok: false, code: 'UNBEKANNTE_AKTION', message: `Unbekannte Aktion ${a.type}` };
    }
  }

  /** Führt eine Aktion aus; wirft RuleViolation. @returns {{st:number, seat:number, type:string, amount:number, to:number, full?:boolean}} */
  act(a) {
    const r = this.check(a);
    if (!r.ok) throw new RuleViolation(r.code, r.message);
    const L = this.legal();
    const i = this.at(L.seat), x = this.p[i];
    let amount = 0, full;
    if (a.type === 'call') amount = L.toCall;
    else if (a.type === 'bet' || a.type === 'raise') {
      amount = a.to - x.street;
      const inc = a.to - this.high;
      full = this.high === 0 ? a.to >= this.bb : inc >= this.fullSize;
      if (full) this.fullSize = this.high === 0 ? a.to : inc;
      this.high = a.to;
      for (const q of this.p) if (q !== x && !q.folded && !q.allIn) q.mustAct = true;
    }
    if (a.type === 'fold') x.folded = true;
    x.stack -= amount; x.street += amount; x.total += amount;
    if (x.stack === 0 && amount > 0) x.allIn = true;
    x.acted = true; x.mustAct = false; x.lastFaced = this.high;
    this.last = i;
    const rec = { st: this.streetNo, seat: x.seat, type: a.type, amount, to: x.street };
    if (full !== undefined) rec.full = full;
    this.log.push(rec);
    return rec;
  }

  /** Nächste Straße; wirft, wenn die Setzrunde nicht beendet ist. */
  nextStreet() {
    if (!this.roundComplete()) throw new RuleViolation('STRASSE_ZU_FRUEH', 'Straßenwechsel vor Ende der Setzrunde');
    if (this.streetNo >= 3) throw new RuleViolation('STRASSE_ZU_FRUEH', 'Nach dem River gibt es keine Straße');
    this.streetNo++;
    for (const q of this.p) { q.street = 0; q.acted = false; q.mustAct = !q.folded && !q.allIn; q.lastFaced = 0; }
    this.high = 0; this.fullSize = this.bb; this.last = this.bIdx;
  }
}

/**
 * Spielt eine öffentliche Aktionsfolge nach (Format pai.benchmark/2: {st, seat, type, to, amount}).
 * @returns {{state:BettingState, errors:{index:number, code:string, message:string}[]}}
 */
export function replayActions({ seats, button, sb, bb, ante = 0 }, actions) {
  const errors = [];
  const st = new BettingState({ seats, button, sb, bb, ante }).post();
  const forced = st.log.slice();
  let fi = 0;
  actions.forEach((a, idx) => {
    if (errors.length) return;
    if (a.type === 'ante' || a.type === 'sb' || a.type === 'bb') {
      const f = forced[fi++];
      if (!f || f.type !== a.type || f.seat !== a.seat || (a.amount ?? f.amount) !== f.amount) errors.push({ index: idx, code: 'PFLICHTEINSATZ', message: `Pflichteinsatz passt nicht zur Regel (erwartet ${JSON.stringify(f || null)})` });
      return;
    }
    try {
      while (a.st > st.street) st.nextStreet();
      if (a.st < st.street) throw new RuleViolation('REIHENFOLGE', 'Aktion einer früheren Straße');
      const rec = st.act({ seat: a.seat, type: a.type, to: a.type === 'bet' || a.type === 'raise' ? a.to : undefined });
      if (a.amount !== undefined && a.amount !== rec.amount) throw new RuleViolation('BETRAG_INKONSISTENT', `Betrag ${a.amount} statt ${rec.amount}`);
    } catch (e) {
      errors.push({ index: idx, code: e.code || 'FEHLER', message: e.message });
    }
  });
  if (!errors.length && fi !== forced.length) errors.push({ index: actions.length, code: 'PFLICHTEINSATZ', message: 'Pflichteinsätze fehlen in der Aktionsliste' });
  return { state: st, errors };
}
