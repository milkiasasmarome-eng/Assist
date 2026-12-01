// Modul H – Coach-Sitzung: verarbeitet Ereignisse der Trainer-Schnittstelle "pai-events-v1" (ohne DOM, testbar in Node).
//
// Ablauf: Entscheidung → eigene Berechnung (compute, z. B. im Web Worker) → Anzeige und Sprache → tatsächliche Aktion
// → Nachbewertung (EV-Verlust gegen die eigene Empfehlung) → persönliches Fehlerprofil. Veraltete Empfehlungen
// (Spieler hat schon gehandelt oder eine neue Entscheidung ist da) werden nicht mehr angezeigt oder gesprochen.
// Die Sitzung erhält nie Empfehlungen oder Bewertungen des PokerTrainer-Coaches (System A); sie rechnet selbst (System B).

export const CHANNEL = 'pai-events-v1';
export const TARGET_MS = 2000;

/** Einstufung eines EV-Verlusts (in BB) unter Berücksichtigung der Modellunsicherheit. */
export function gradeLoss(lossBB, seBB = 0) {
  if (lossBB <= Math.max(0.05, 2 * seBB)) return { grade: 'Gut', level: 0 };
  if (lossBB <= 0.5) return { grade: 'Kleiner Fehler', level: 1 };
  if (lossBB <= 2) return { grade: 'Fehler', level: 2 };
  return { grade: 'Großer Fehler', level: 3 };
}

/**
 * Ordnet die tatsächliche Aktion einer bewerteten Option zu. Bet/Raise: nächste angebotene Größe.
 * @returns {{option:object, exact:boolean}|null}
 */
export function matchOption(options, action) {
  const t = action.t;
  if (t === 'fold' && !options.some((x) => x.type === 'fold') && options.some((x) => x.type === 'check')) {
    // Fold, obwohl Check möglich war: EV 0 (Prüfrunde 3, C-M1)
    return { option: { type: 'fold', to: null, label: 'Fold (Check war möglich)', evBase: 0, seBase: 0, evAdaptive: 0 }, exact: true };
  }
  if (t === 'fold' || t === 'check' || t === 'call') {
    const o = options.find((x) => x.type === t);
    return o ? { option: o, exact: true } : null;
  }
  if (t === 'bet' || t === 'raise') {
    const cands = options.filter((x) => x.type === 'bet' || x.type === 'raise');
    if (!cands.length) return null;
    let best = cands[0];
    for (const c of cands) if (Math.abs(c.to - action.a) < Math.abs(best.to - action.a)) best = c;
    return { option: best, exact: best.to === action.a };
  }
  return null;
}

/** EV, den die Entscheidungsregel tatsächlich verwendet hat (adaptiv nur, wenn die Anpassung angewandt wurde). */
const usedEv = (res, o) => (res.adaptation && res.adaptation.applied && o.evAdaptive != null ? o.evAdaptive : o.evBase);

export function gradeDecision(res, action) {
  const m = matchOption(res.options, action);
  if (!m) return null;
  // Größe weit weg von jeder bewerteten Option: nicht raten (Prüfrunde 3, C-M2) – der Coach rechnet die Größe nach
  if (!m.exact && Math.abs(m.option.to - action.a) > 0.25 * Math.max(m.option.to, action.a)) {
    return { grade: 'Größe nicht bewertet', level: null, lossBB: null, seBB: null, matched: `${m.option.type === 'bet' ? 'Bet' : 'Raise auf'} ${action.a}`, exactSize: false, recommended: res.best.label };
  }
  const bestOpt = res.options.find((o) => o.type === res.best.type && (o.to ?? null) === (res.best.to ?? null)) || res.options[0];
  const loss = Math.max(0, usedEv(res, bestOpt) - usedEv(res, m.option));
  const se = Math.hypot(bestOpt.seBase || 0, m.option.seBase || 0);
  return { ...gradeLoss(loss, se), lossBB: loss, seBB: se, matched: m.option.label, exactSize: m.exact, recommended: res.best.label };
}

/** Situationsschlüssel für das Fehlerprofil. */
export function situationKey(view) {
  const st = ['Preflop', 'Flop', 'Turn', 'River'][view.street];
  const facing = view.legal.toCall > 0 ? 'gegen Einsatz' : 'ohne Einsatz';
  const multi = view.players.filter((p) => !p.folded).length > 2 ? 'Mehrwege' : 'Heads-up';
  return `${st} · ${facing} · ${multi}`;
}

export class CoachSession {
  /**
   * @param {object} o
   * @param {(ev:object)=>Promise<{result:object, view:object}>} o.compute  eigene Berechnung (Worker)
   * @param {(text:string)=>void} [o.speak]
   * @param {()=>void} [o.cancelSpeech]
   * @param {(hand:object)=>Promise<void>} [o.onHand]  abgeschlossene Hand (öffentlicher Datensatz)
   * @param {()=>number} [o.now]
   * @param {(s:CoachSession)=>void} [o.onUpdate]
   * @param {number} [o.maxHistory]
   */
  constructor(o) {
    this.compute = o.compute;
    this.speak = o.speak || (() => {});
    this.cancelSpeech = o.cancelSpeech || (() => {});
    this.onHand = o.onHand || (async () => {});
    this.now = o.now || (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.onUpdate = o.onUpdate || (() => {});
    this.maxHistory = o.maxHistory ?? 500;
    this.current = null;
    this.history = [];
    this.byId = new Map();
    this.errors = new Map();
    this.stats = { events: 0, rejected: 0, decisions: 0, shown: 0, stale: 0, latencies: [], acted: 0, hands: 0 };
  }

  /** Ereignis annehmen. Unbekannte Versionen und Typen werden gezählt und verworfen. */
  async onEvent(ev) {
    this.stats.events++;
    if (!ev || ev.v !== 1 || typeof ev.type !== 'string') { this.stats.rejected++; return; }
    // 0.6.0 (S3/S4): Kennungen begrenzt, Ereignisrate begrenzt (zusätzlich zur Prüfung im Desktop-Hauptprozess)
    if (ev.type !== 'hand' && !(typeof ev.decisionId === 'string' && /^[A-Za-z0-9_.:#-]{1,120}$/.test(ev.decisionId))) { this.stats.rejected++; return; }
    if (ev.type === 'decision') { // nur Entscheidungen sind rechenintensiv (bis 20.000 Stichproben je Ereignis)
      const t = this.now();
      this._win = (this._win || []).filter((x) => t - x < 1000); this._win.push(t);
      if (this._win.length > 50) { this.stats.rejected++; return; }
    }
    if (ev.type === 'decision') return this._decision(ev);
    if (ev.type === 'acted') return this._acted(ev);
    if (ev.type === 'hand') { this.stats.hands++; await this.onHand(ev.record); this.onUpdate(this); return; }
    this.stats.rejected++;
  }

  async _decision(ev) {
    this.stats.decisions++;
    this.cancelSpeech();
    if (this.current && this.current.status === 'rechnet') { this.current.status = 'veraltet'; this.stats.stale++; }
    const entry = { id: String(ev.decisionId), handId: String(ev.handId), event: ev, receivedAt: this.now(), status: 'rechnet', result: null, view: null, chosen: null, grade: null, error: null, latencyMs: null };
    this.current = entry;
    this._push(entry);
    this.onUpdate(this);
    let out;
    try {
      out = await this.compute(ev);
    } catch (e) {
      entry.status = 'abgelehnt'; entry.error = String(e && e.message || e);
      this.stats.rejected++;
      this.onUpdate(this);
      return;
    }
    entry.result = out.result; entry.view = out.view;
    entry.latencyMs = this.now() - entry.receivedAt;
    if (this.current !== entry || entry.chosen) {
      // inzwischen gehandelt oder neue Entscheidung: nicht mehr anzeigen/sprechen, nur nachbewerten
      if (entry.status === 'rechnet') { entry.status = 'veraltet'; this.stats.stale++; }
      if (entry.chosen) this._grade(entry);
      this.onUpdate(this);
      return;
    }
    entry.status = 'angezeigt';
    this.stats.shown++;
    this.stats.latencies.push(entry.latencyMs);
    const r = out.result;
    this.speak(r.text ? r.text.short : r.best.label);
    this.onUpdate(this);
  }

  _acted(ev) {
    // 0.6.0 (S3): Form der Handlung vollständig prüfen (Typ, Betrag, keine Zusatzfelder), sonst verworfen
    const a = ev.action;
    const okAct = a && typeof a === 'object' && !Array.isArray(a) && Object.keys(a).every((k) => ['t', 'a', 'ai'].includes(k))
      && ['fold', 'check', 'call', 'bet', 'raise', 'allin'].includes(a.t) && Number.isSafeInteger(a.a) && a.a >= 0 && (a.ai === undefined || typeof a.ai === 'boolean');
    if (!okAct) { this.stats.rejected++; return; }
    const entry = this.byId.get(String(ev.decisionId));
    this.stats.acted++;
    if (!entry) return;
    entry.chosen = ev.action;
    if (entry.status === 'angezeigt') entry.status = 'gehandelt'; // nicht mehr aktuell (Prüfrunde 3, H-2)
    if (this.current === entry) { this.cancelSpeech(); this.current = null; }
    if (entry.result) this._grade(entry);
    this.onUpdate(this);
  }

  _grade(entry) {
    if (entry.grade || !entry.result || !entry.chosen) return;
    const c = entry.chosen;
    const sized = (c.t === 'bet' || c.t === 'raise') && !entry.result.options.some((o) => o.to === c.a);
    if (sized && !entry.regraded) {
      // gewählte Größe zusätzlich durchrechnen (gleicher Seed), dann exakt bewerten
      entry.regraded = true;
      // Prüfbericht E, H-1 (0.4.0): Die angezeigte (und gesprochene) Empfehlung bleibt unverändert; die Nachberechnung liefert nur die
      // EV-Werte für die Bewertung, gegen die ursprünglich empfohlene Option.
      Promise.resolve(this.compute(entry.event, { extraTo: [c.a] })).then((out) => { entry.gradeResult = { ...out.result, best: entry.result.best }; this._grade(entry); this.onUpdate(this); }, () => { entry.grade = gradeDecision(entry.result, c); this.onUpdate(this); });
      return;
    }
    const g = gradeDecision(entry.gradeResult || entry.result, c);
    if (!g) return;
    entry.grade = g;
    if (g.level == null) return; // nicht bewertbar ⇒ nicht ins Fehlerprofil
    const key = situationKey(entry.view);
    const e = this.errors.get(key) || { key, n: 0, lossSum: 0, mistakes: 0, big: 0 };
    e.n++; e.lossSum += g.lossBB; if (g.level >= 2) e.mistakes++; if (g.level === 3) e.big++;
    this.errors.set(key, e);
  }

  _push(entry) {
    this.history.push(entry);
    this.byId.set(entry.id, entry);
    while (this.history.length > this.maxHistory) { const old = this.history.shift(); this.byId.delete(old.id); }
  }

  /** Eintrag für die Coach-Karte: immer der neueste (auch „abgelehnt“), nie ein älterer „angezeigt“-Eintrag. */
  displayEntry() { return this.history.length ? this.history[this.history.length - 1] : null; }

  /** Fehlerprofil: Situationen nach mittlerem EV-Verlust (nur mit mindestens minN Entscheidungen). */
  errorProfile(minN = 1) {
    return [...this.errors.values()].filter((e) => e.n >= minN)
      .map((e) => ({ ...e, meanLossBB: e.lossSum / e.n, mistakeRate: e.mistakes / e.n }))
      .sort((a, b) => b.meanLossBB - a.meanLossBB);
  }

  latency() {
    const xs = [...this.stats.latencies].sort((a, b) => a - b);
    if (!xs.length) return null;
    const q = (p) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))];
    return { n: xs.length, median: q(0.5), p95: q(0.95), max: xs[xs.length - 1], withinTarget: xs.filter((x) => x <= TARGET_MS).length / xs.length };
  }

  /** Persistierbarer Auszug (ohne Ansicht/Ergebnis-Details). */
  snapshot() {
    return {
      v: 1, stats: { ...this.stats, latencies: this.stats.latencies.slice(-1000) },
      errors: [...this.errors.values()],
      // 0.4.0: zusätzlich Zeitpunkt laut Trainer und verwendete Konfiguration (optionale Felder, ältere Auszüge bleiben lesbar)
      // frühere Sitzungen (archived) bleiben erhalten, damit die Analysehistorie über Neustarts hinweg nicht verloren geht
      history: [...(this.archived || []), ...this.history.filter((h) => h.grade).map((h) => ({ id: h.id, handId: h.handId, rec: h.result.best.label, chosen: h.grade.matched, grade: h.grade.grade, lossBB: h.grade.lossBB, latencyMs: h.latencyMs, situation: situationKey(h.view),
        ts: Number.isFinite(h.event && h.event.ts) ? h.event.ts : null, strategy: h.result.config ? h.result.config.strategy : null, mlModel: h.result.config ? h.result.config.mlModel : null, fallback: h.result.config ? !!h.result.config.fallback : null }))].slice(-200),
    };
  }

  restore(s) {
    if (!s || s.v !== 1) return;
    for (const e of s.errors || []) this.errors.set(e.key, { key: e.key, n: e.n | 0, lossSum: +e.lossSum || 0, mistakes: e.mistakes | 0, big: e.big | 0 });
    if (s.stats && Array.isArray(s.stats.latencies)) this.stats.latencies = s.stats.latencies.filter((x) => Number.isFinite(x)).slice(-1000);
    this.archived = Array.isArray(s.history) ? s.history.slice(-200) : [];
  }
}
