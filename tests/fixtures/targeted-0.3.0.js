// EINGEFRORENE REFERENZKOPIE von src/patterns/targeted.js aus 0.3.0/0.4.0-Start (Commit 0ceda36), nur für Test V4-M1:
// Nachweis, dass die Ergänzungen in 0.4.0 (Ausschluss-Status, rein berichtend) das bestehende Verhalten nicht ändern.
// Gegenüber dem Original sind ausschließlich die vier Importpfade angepasst; ohne diese vier Kopfzeilen und mit den
// Originalpfaden ergibt sich SHA-256 c020114a71645d14527b513befd725b4cab80a6582a39cabe345be8c898171b0 (Test V4-M1a). Nicht ändern.
// Gezielte Muster (0.3.0, Szenario S8): vorab festgelegte, strategisch relevante seltene Verhaltensmuster mit
// kontrollierten Fehlerraten, getrennter Beleglage und Korrektur der Auswahlverzerrung am Showdown.
//
// Warum nicht die allgemeine Mustersuche (miner.js)? Ursachenanalyse S8 (0.2.0):
//  1. Die Linie "c" (erste freiwillige Preflop-Aktion = Call) mischt Open-Limps, Overlimps und Calls gegen Raises.
//  2. Verglichen wurde P(Klasse | Linie) gegen P(Klasse | andere Linien); in Raise-Linien sind Premium-Hände ebenfalls
//     häufig, der Kontrast ist schwach. Für eine Limp-Falle ist P(passiv | Premium-Hand, ungeöffneter Pot) die richtige Größe.
//  3. Die Familie der allgemeinen Suche umfasste 2.718 Tests (Benjamini-Hochberg) – seltene Muster gehen darin unter.
//  4. Die Auswahlverzerrung (nur aufgedeckte Hände) wurde nur ausgewiesen, nicht berücksichtigt.
//  5. Ein bestätigtes Muster erreichte das Range-Modell nur, wenn es von Hand übergeben wurde.
//
// Verfahren je Spieler und Muster (Familie K = FAMILY.length, Gesamtfehlerrate α = 0,05 je Spieler):
//  - Beobachtung: jede Gelegenheit (z. B. erste freiwillige Aktion im ungeöffneten Pot) wird gezählt – mit oder ohne
//    bekannte Karten. Unbekannte Karten zählen nie als Beleg ("unknown").
//  - Bestätigter Showdown: Gelegenheit mit aufgedeckter Hand ⇒ Fall (Klasse, passiv ja/nein).
//  - Nullhypothese H0: P(passiv | Premium) ≤ π0 (Musterdefinition). Wegen der Auswahl am Showdown wird gegen die
//    verschobene Grenze π0' = π0·ρmax / (π0·ρmax + 1 − π0) getestet; ρmax = obere Grenze des Verhältnisses der
//    Aufdeckwahrscheinlichkeiten (passiv ÷ aggressiv), auf Entwicklungsdaten mit Oracle geschätzt
//    (tools/selection-calibration.js ⇒ src/patterns/data/selection.json). Annahme: ρ ≤ ρmax auch für unbekannte Gegner.
//  - Hypothese: E-Wert der Formationsdaten ≥ 1/α_screen (α_screen = 0,1). Der Zeitpunkt wird festgehalten.
//  - Belastbare Schlussfolgerung: E-Wert NUR aus Fällen nach Bildung der Hypothese ≥ K/α (unabhängige Bestätigungsdaten).
//    E-Werte sind bei fortlaufender Prüfung gültig (Villes Ungleichung), daher kein Problem durch wiederholtes Nachsehen.
//  - Danach Überwachung: E-Wert gegen "p ≥ π0'" auf Fällen nach der Schlussfolgerung ≥ K/α ⇒ "verändert" (nicht mehr verwendet).
//  - Schätzung für das Range-Modell: Anteil je Klasse (Schrumpfung zum gemeinsamen Anteil, Stärke m = 4), korrigiert mit
//    dem Punktschätzer ρ̂ (nicht ρmax): π = s / (s + ρ̂ · (1 − s)).

import { classOf, parseCards } from '../../src/core/cards.js';
import { lnEValueBernoulliGreater, wilson } from '../../src/math/statistics.js';
import { walk } from '../../src/data/hand.js';
import SELECTION from '../../src/patterns/data/selection.js';

/** Premium-Hände nach üblicher Definition (AA–QQ, AK); unabhängig von den Testszenarien festgelegt. */
export const PREMIUM = Object.freeze(['AA', 'KK', 'QQ', 'AKs', 'AKo']);

export const TARGETED_CFG = Object.freeze({ alpha: 0.05, screenAlpha: 0.1, shrink: 4 });

/**
 * Familie der gezielten Muster. pi0 = Grenze "unauffällig" (Mischstrategien kommen auch bei guten Spielern vor).
 * - limpPremium: erste freiwillige Aktion im ungeöffneten Pot (auch nach Limpern) mit Premium-Hand ist passiv (Call/Check)
 *   statt Raise.
 * - flatPremium: gegen genau einen Raise (ohne eigene vorherige freiwillige Aktion) mit Premium-Hand Call statt 3-Bet.
 */
export const FAMILY = Object.freeze([
  { id: 'limpPremium', label: 'Limpt Premium-Hände (AA–QQ, AK) im ungeöffneten Pot', pi0: 0.15 },
  { id: 'flatPremium', label: 'Callt mit Premium-Händen gegen einen Raise statt zu 3-betten', pi0: 0.35 },
]);

export function selectionBound(pattern) {
  const s = SELECTION.patterns[pattern];
  if (!s) throw new Error(`Keine Auswahlkalibrierung für ${pattern}`);
  return s;
}

/** Verschobene Nullgrenze unter höchstens ρ-facher Bevorzugung passiver Fälle am Showdown. */
export const shiftedNull = (pi0, rho) => (pi0 * rho) / (pi0 * rho + 1 - pi0);
/** Selektionskorrigierter Anteil aus dem beobachteten Anteil s unter dem Verhältnis ρ. */
export const correctShare = (s, rho) => (s <= 0 ? 0 : s >= 1 ? 1 : s / (s + rho * (1 - s)));

/**
 * Gelegenheiten eines Spielers in einer Hand (öffentliche Sicht). Liefert je Muster höchstens eine Gelegenheit:
 * {pattern, passive: 0|1, cls: string|null (null = Karten unbekannt), premium: bool|null}
 */
export function opportunities(hand, seat) {
  const out = [];
  let raises = 0, voluntaryBefore = false, first = null;
  for (const a of hand.actions) {
    if (a.st !== 0) break;
    if (a.type === 'ante' || a.type === 'sb' || a.type === 'bb') continue;
    if (a.seat === seat && !voluntaryBefore) { first = { a, raisesBefore: raises }; voluntaryBefore = true; }
    if (a.type === 'raise') raises++;
  }
  // Folds sind keine Gelegenheit (Premium-Hände werden praktisch nie gefoldet, gefoldete Hände nie aufgedeckt).
  if (!first || first.a.type === 'fold') return out;
  // Nur Entscheidungen mit Raise-Möglichkeit (wie extract.js; Prüfbefund A-4): ein erzwungener Call gegen einen deckenden
  // Shove ist kein Beleg für „passiv“ und würde wegen des sicheren Showdowns überproportional als Fall auftauchen.
  if (!canRaiseAtFirst(hand, seat)) return out;
  const shown = hand.shown.find((x) => x.seat === seat);
  const cls = shown ? (() => { const c = parseCards(shown.cards); return classOf(c[0], c[1]); })() : null;
  const premium = cls ? PREMIUM.includes(cls) : null;
  const t = first.a.type;
  if (first.raisesBefore === 0 && (t === 'call' || t === 'check' || t === 'raise')) out.push({ pattern: 'limpPremium', passive: t === 'raise' ? 0 : 1, cls, premium });
  else if (first.raisesBefore === 1 && (t === 'call' || t === 'raise')) out.push({ pattern: 'flatPremium', passive: t === 'call' ? 1 : 0, cls, premium });
  return out;
}

/** E-Wert numerisch stabil über ln E (A-9); e wird für Anzeige/JSON bei 1e300 begrenzt. */
function setE(o, lnE) { o.lnE = lnE; o.e = Math.exp(Math.min(lnE, 690)); }
const STOP = Symbol('stop');
function canRaiseAtFirst(hand, seat) {
  let can = null;
  try { walk(hand, (a, L) => { if (a.st === 0 && a.seat === seat) { can = L.seat === seat && !!L.canRaise; throw STOP; } }); } catch (e) { if (e !== STOP) return false; }
  return can === true;
}

function newState(pattern) {
  const sel = selectionBound(pattern.id);
  return {
    id: pattern.id, label: pattern.label, pi0: pattern.pi0, rhoMax: sel.rhoMax, rhoHat: sel.rhoHat,
    nullShifted: shiftedNull(pattern.pi0, sel.rhoMax),
    opportunities: 0, passiveOpportunities: 0, unknown: 0, knownNonPremium: 0,
    formation: { k: 0, n: 0, e: 1 }, hypothesisAt: null, confirmation: { k: 0, n: 0, e: 1 }, concludedAt: null,
    monitor: { k: 0, n: 0, e: 1 }, changedAt: null, byClass: {}, status: 'beobachtet',
  };
}

/** Verfolgt die gezielten Muster eines Spielers über die Zeit (Hände in zeitlicher Reihenfolge übergeben). */
export class TargetedTracker {
  constructor(key, cfg = TARGETED_CFG) {
    this.key = key; this.cfg = cfg;
    this.K = FAMILY.length;
    this.states = Object.fromEntries(FAMILY.map((p) => [p.id, newState(p)]));
    this.lastTs = -Infinity;
  }

  /** @param {object} hand öffentliche Sicht (ohne Oracle) */
  observe(hand) {
    if (hand.oracle) throw new Error('Gezielte Muster nur aus der öffentlichen Sicht (ohne Oracle)');
    const seat = hand.seats.find((s) => `${hand.source.ns}/${s.player}` === this.key)?.seat;
    if (seat === undefined) return;
    if (hand.ts < this.lastTs) throw new Error('Hände müssen zeitlich aufsteigend übergeben werden');
    this.lastTs = hand.ts;
    for (const o of opportunities(hand, seat)) this._case(this.states[o.pattern], o, hand.ts);
  }

  _case(S, o, ts) {
    S.opportunities++;
    if (o.passive) S.passiveOpportunities++;
    if (o.cls === null) { S.unknown++; return; }
    if (!o.premium) { S.knownNonPremium++; return; }
    const c = S.byClass[o.cls] || (S.byClass[o.cls] = [0, 0]);
    c[0] += o.passive; c[1]++;
    const { alpha, screenAlpha } = this.cfg;
    if (S.status === 'beobachtet') {
      S.formation.k += o.passive; S.formation.n++;
      setE(S.formation, lnEValueBernoulliGreater(S.formation.k, S.formation.n, S.nullShifted));
      if (S.formation.lnE >= Math.log(1 / screenAlpha)) { S.status = 'Hypothese'; S.hypothesisAt = ts; }
    } else if (S.status === 'Hypothese') {
      S.confirmation.k += o.passive; S.confirmation.n++;
      setE(S.confirmation, lnEValueBernoulliGreater(S.confirmation.k, S.confirmation.n, S.nullShifted));
      if (S.confirmation.lnE >= Math.log(this.K / alpha)) { S.status = 'belastbar'; S.concludedAt = ts; }
    } else if (S.status === 'belastbar') {
      S.monitor.k += o.passive; S.monitor.n++;
      // Gegenrichtung: H0 p ≥ π0' gegen p < π0' (Spiegelung)
      setE(S.monitor, lnEValueBernoulliGreater(S.monitor.n - S.monitor.k, S.monitor.n, 1 - S.nullShifted));
      if (S.monitor.lnE >= Math.log(this.K / alpha)) { S.status = 'verändert'; S.changedAt = ts; }
    }
  }

  /** Schätzung je Klasse (selektionskorrigiert) für das Range-Modell. */
  estimate(id) {
    const S = this.states[id];
    let k = 0, n = 0;
    for (const [kk, nn] of Object.values(S.byClass)) { k += kk; n += nn; }
    const pooled = n ? k / n : 0;
    const m = this.cfg.shrink;
    const classWeights = {};
    for (const cls of PREMIUM) {
      const [kc, nc] = S.byClass[cls] || [0, 0];
      const s = (kc + m * pooled) / (nc + m);
      classWeights[cls] = +correctShare(s, S.rhoHat).toFixed(4);
    }
    return { pooledObserved: pooled, pooled: correctShare(pooled, S.rhoHat), known: n, classWeights };
  }

  /** Nur belastbare Schlussfolgerungen gehen an die Strategie (Format für engine ctx.hypotheses). */
  conclusions() {
    const out = {};
    const L = this.states.limpPremium;
    if (L.status === 'belastbar') out.limpPremium = { classes: [...PREMIUM], classWeights: this.estimate('limpPremium').classWeights, source: 'gezielt (belastbar)' };
    const F = this.states.flatPremium;
    if (F.status === 'belastbar') out.flatPremium = { classes: [...PREMIUM], classWeights: this.estimate('flatPremium').classWeights, source: 'gezielt (belastbar)' };
    return out;
  }

  /** Lesbare Beleglage: Beobachtungen, bestätigte Showdowns, unbekannte Karten, Hypothese, Schlussfolgerung. */
  report() {
    return Object.values(this.states).map((S) => {
      const known = S.formation.n + S.confirmation.n + S.monitor.n;
      const kk = S.formation.k + S.confirmation.k + S.monitor.k;
      return {
        id: S.id, label: S.label, status: S.status,
        observations: { opportunities: S.opportunities, passive: S.passiveOpportunities },
        confirmedShowdowns: { premium: known, passive: kk, nonPremium: S.knownNonPremium, byClass: S.byClass },
        unknownCards: S.unknown,
        hypothesis: { formation: S.formation, at: S.hypothesisAt, nullBoundary: +S.nullShifted.toFixed(4), pi0: S.pi0, rhoMax: S.rhoMax },
        conclusion: S.status === 'belastbar' || S.status === 'verändert' ? { confirmation: S.confirmation, at: S.concludedAt, threshold: this.K / this.cfg.alpha } : null,
        changed: S.changedAt ? { at: S.changedAt, monitor: S.monitor } : null,
        estimate: known ? { observedShare: +(kk / known).toFixed(4), ci95Observed: wilson(kk, known), corrected: +this.estimate(S.id).pooled.toFixed(4) } : null,
        note: 'Aufgedeckt werden nicht alle Hände (Auswahl am Showdown); die Prüfung berücksichtigt das über ρmax, die Schätzung über ρ̂. Statistische Aussage, kein Kausalnachweis.',
      };
    });
  }
}

/** Tracker aus einer zeitlich geordneten Liste öffentlicher Hände. */
/**
 * Gezielte Muster eines Spielers aus einem Gedächtnis (`OpponentMemory`) – immer aus den Rohdaten (zeitlich geordnet), daher über
 * Neustarts, Migrationen und Modellwechsel identisch. Liefert Beleglage und belastbare Schlussfolgerungen. Bewusst hier und nicht in
 * `src/memory`, damit das Gedächtnis (D/I) nicht von der Mustererkennung (E) abhängt (keine Zyklen zwischen Modulen).
 */
export async function targetedFor(memory, key, cfg) {
  const t = trackPlayer(await memory.handsOf(key), key, cfg);
  return { report: t.report(), conclusions: t.conclusions() };
}

/**
 * Inkrementelle Variante für die Oberfläche und den Coach (Prüfbefund C-6): Der Tracker je Spieler wird nur um neue Hände
 * fortgeschrieben (Hände-IDs in Reihenfolge (ts, id)); bei Löschungen oder verspäteten älteren Händen vollständiger Neuaufbau.
 * Ergebnis identisch mit targetedFor (Test V3-C6). cache: Map key → {t, n, lastId}.
 */
export async function targetedIncremental(memory, key, cache, cfg) {
  const ids = await memory.b.handIdsOf(key);
  let e = cache.get(key);
  if (e && (ids.length < e.n || (e.n > 0 && ids[e.n - 1] !== e.lastId))) e = null;
  if (!e) e = { t: new TargetedTracker(key, cfg), n: 0, lastId: null };
  for (let i = e.n; i < ids.length; i++) {
    const r = await memory.b.getHand(ids[i]);
    let h = null;
    try { h = r ? JSON.parse(r.json) : null; } catch { h = null; }
    if (!h) continue;
    if (h.ts < e.t.lastTs) { cache.delete(key); const full = trackPlayer(await memory.handsOf(key), key, cfg); cache.set(key, { t: full, n: ids.length, lastId: ids[ids.length - 1] }); return { report: full.report(), conclusions: full.conclusions() }; }
    e.t.observe(h);
  }
  e.n = ids.length; e.lastId = ids.length ? ids[ids.length - 1] : null;
  cache.set(key, e);
  return { report: e.t.report(), conclusions: e.t.conclusions() };
}

export function trackPlayer(hands, key, cfg) {
  const t = new TargetedTracker(key, cfg);
  const ordered = [...hands].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const h of ordered) t.observe(h);
  return t;
}
