// Verhaltenshypothesen mit Beleglage.
//
// Statistisches Verfahren (nach unabhängiger Prüfung, Befunde K-1 und M-8):
//  - Formation: Daten bis createdAt. Sie bilden die Hypothese und werden NIE zur Bestätigung verwendet.
//  - Holdout: Daten nach createdAt. Die Entscheidung fällt GENAU EINMAL, sobald der vorab festgelegte
//    Holdout-Umfang plan.n erreicht ist (keine wiederholte Prüfung ⇒ kein "optional stopping").
//  - Vergleich "holdout-contrast" (Standard für Funde der Mustersuche): im Kontext gegen außerhalb des Kontexts,
//    beide nur aus dem Holdout-Fenster, einseitiger exakter Fisher-Test, α = 0,025. Eine aus der Formation
//    geschätzte Basis wird nicht verwendet (sie ist durch die Auswahl der Hypothese verzerrt).
//  - Vergleich "fixed": gegen einen VORAB festgelegten externen Wert (z. B. Modellannahme), einseitiger exakter
//    Binomialtest, α = 0,025.
//  - "verändert": Bruchpunkt in der zeitlich geordneten Folge der bekannten Fälle (Bernoulli-GLR, kalibrierte
//    Schwelle). Das ist ein Überwachungssignal mit Fehlalarmrate ≈ 0,5 % je Prüfung, kein Test der Hypothese.
// Alle Beobachtungen bleiben erhalten; ältere verlieren an Einfluss nur über diese Regeln, nicht durch Löschen.

import { extractHand } from '../memory/extract.js';
import { wilson, binomialUpper, binomialLower, bernoulliChangePoint, fisherOneSided } from '../math/statistics.js';
import { strengthBucket, situationOf } from './miner.js';
import { changeThreshold } from './change.js';

export const HYP_DEFAULTS = { planN: 30, alpha: 0.025, changeMinSegment: 20, changeMinEffect: 0.1 };
let counter = 0;

/**
 * @param {object} o
 * @param {string} o.player
 * @param {'action-in-context'|'holding-given-line'|'line-given-holding'} o.kind
 * @param {object} o.spec
 * @param {string} o.description
 * @param {number} o.createdAt   Daten bis einschließlich hierhin bilden die Hypothese
 * @param {'greater'|'less'} [o.direction]
 * @param {'holdout-contrast'|'fixed'} [o.comparison]
 * @param {number} [o.base]      bei "fixed": vorab festgelegter Vergleichswert; sonst nur beschreibend
 * @param {number} [o.planN]     Holdout-Umfang (bekannte Fälle im Kontext), Standard 30
 */
export function createHypothesis(o) {
  const comparison = o.comparison || (o.kind === 'line-given-holding' ? 'fixed' : 'holdout-contrast');
  if (comparison === 'fixed' && !(o.base > 0 && o.base < 1)) throw new Error('Vergleich "fixed" braucht einen vorab festgelegten Wert 0 < base < 1');
  return {
    id: o.id || `hyp-${o.player}-${o.kind}-${Date.now().toString(36)}-${(counter++).toString(36)}`,
    player: o.player, kind: o.kind, spec: o.spec, description: o.description,
    createdAt: o.createdAt, direction: o.direction || 'greater', comparison, base: comparison === 'fixed' ? o.base : null,
    formationBase: comparison === 'fixed' ? null : o.base ?? null,
    plan: { n: o.planN ?? HYP_DEFAULTS.planN, alpha: HYP_DEFAULTS.alpha },
    decision: null, change: null, status: 'offen', lastChecked: null, formation: null, holdout: null, unknown: 0, relevant: 0, history: [],
    note: 'Statistische Korrelation aus Beobachtungen, kein Kausalnachweis.',
  };
}

/** Fälle einer Hand: [{group: 'in'|'out'|null, outcome: 1|0|null}] (outcome null = Karten unbekannt). */
function casesForHand(hyp, h) {
  const o = [...extractHand(h).values()].find((x) => x.key === hyp.player);
  if (!o) return [];
  const preLine = o.line.split('/')[0];
  const s = hyp.spec;
  if (hyp.kind === 'line-given-holding') {
    if (!o.shown) return [{ group: null, outcome: null }];
    return [{ group: s.classes.includes(o.shown.cls) ? 'in' : 'out', outcome: lineMatches(preLine, s.line) ? 1 : 0 }];
  }
  if (hyp.kind === 'holding-given-line') {
    const inLine = lineMatches(preLine, s.line);
    if (!o.shown) return inLine ? [{ group: 'in', outcome: null }] : [];
    const hit = s.classes ? s.classes.includes(o.shown.cls) : strengthBucket(o.shown.cls) === s.bucket;
    return [{ group: inLine ? 'in' : 'out', outcome: hit ? 1 : 0 }];
  }
  if (hyp.kind === 'action-in-context') {
    const out = [];
    const conds = s.context.split(' & ').map((c) => c.split('='));
    for (const e of o.events) {
      if (situationOf(e) !== s.sit) continue;
      const ev = { ...e, nOppB: e.nOpp >= 3 ? '3+' : String(e.nOpp), limpersB: e.st === 0 ? (e.limpers >= 2 ? '2+' : String(e.limpers)) : undefined, isPFA: e.st > 0 ? String(e.isPFA) : undefined, ip: e.st > 0 ? String(e.ip) : undefined };
      out.push({ group: conds.every(([f, v]) => String(ev[f]) === v) ? 'in' : 'out', outcome: e.action === s.action ? 1 : 0 });
    }
    return out;
  }
  throw new Error(`Unbekannte Hypothesenart ${hyp.kind}`);
}

function lineMatches(preLine, spec) {
  // "limp" = erste freiwillige Preflop-Aktion war Call; "c*" = beginnt mit c; sonst exakte Linie
  if (spec.endsWith('*')) return preLine.startsWith(spec.slice(0, -1));
  if (spec === 'limp') return preLine.startsWith('c');
  return preLine === spec;
}

const summarize = (k, n) => (n ? { k, n, rate: k / n, ci95: wilson(k, n) } : { k: 0, n: 0, rate: null, ci95: null });

/**
 * Bewertet eine Hypothese anhand aller Hände des Spielers (chronologisch). Gibt ein neues Objekt zurück.
 * Eine einmal getroffene Entscheidung (decision) wird übernommen und nicht neu berechnet.
 */
export function evaluateHypothesis(hyp, hands, { now = Date.now(), cfg = HYP_DEFAULTS } = {}) {
  const h = structuredClone(hyp);
  const F = { in: [0, 0], out: [0, 0] }, H = { in: [0, 0], out: [0, 0] };
  const inSeq = [];
  const holdIn = [], holdOut = [];
  let unknown = 0, relevant = 0;
  // nach (ts, id) sortieren – die Entscheidungslogik setzt zeitliche Reihenfolge voraus (Prüfrunde 3, H-N1)
  const ordered = [...hands].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const hand of ordered) {
    for (const c of casesForHand(h, hand)) {
      if (c.group !== 'out') relevant++;
      if (c.outcome === null) { unknown++; continue; }
      const T = hand.ts <= h.createdAt ? F : H;
      T[c.group][0] += c.outcome; T[c.group][1]++;
      if (c.group === 'in') inSeq.push(c.outcome);
      if (T === H) (c.group === 'in' ? holdIn : holdOut).push({ ts: hand.ts, outcome: c.outcome });
    }
  }
  h.formation = { ...summarize(...F.in), outside: summarize(...F.out) };
  h.holdout = { ...summarize(...H.in), outside: summarize(...H.out) };
  h.unknown = unknown;
  h.relevant = relevant;
  h.knownShare = relevant ? (relevant - unknown) / relevant : 0;
  h.selectionBias = unknown > 0 ? `Nur ${relevant - unknown} von ${relevant} relevanten Fällen haben bekannte Karten; Aussagen über die übrigen ${unknown} Fälle sind nicht belegt.` : null;

  const ready = holdIn.length >= h.plan.n && (h.comparison === 'fixed' || holdOut.length >= h.plan.n);
  if (!h.decision && ready) {
    // Zeitlich ausgerichtete Fenster (Prüfbefund P2-M2): Entscheidungszeitpunkt T = erster Zeitpunkt, an dem beide
    // Gruppen mindestens n Fälle haben; verglichen werden ALLE Fälle beider Gruppen im selben Zeitraum (createdAt, T].
    // Bei "fixed": die ersten n Fälle im Kontext.
    const g = h.direction === 'greater';
    let pSupport, pOpposite, compare = null, k, n, until;
    if (h.comparison === 'fixed') {
      const win = holdIn.slice(0, h.plan.n);
      until = win[win.length - 1].ts;
      k = win.reduce((a, x) => a + x.outcome, 0); n = win.length;
      pSupport = g ? binomialUpper(k, n, h.base) : binomialLower(k, n, h.base);
      pOpposite = g ? binomialLower(k, n, h.base) : binomialUpper(k, n, h.base);
      compare = { base: h.base };
    } else {
      until = Math.max(holdIn[h.plan.n - 1].ts, holdOut[h.plan.n - 1].ts);
      const win = holdIn.filter((x) => x.ts <= until), outWin = holdOut.filter((x) => x.ts <= until);
      k = win.reduce((a, x) => a + x.outcome, 0); n = win.length;
      const k2 = outWin.reduce((a, x) => a + x.outcome, 0), n2 = outWin.length;
      // einseitiger exakter Test (hypergeometrischer Rand), auch bei ungleichen Gruppengrößen gültig
      pSupport = fisherOneSided(k, n, k2, n2, g);
      pOpposite = fisherOneSided(k, n, k2, n2, !g);
      compare = { outside: summarize(k2, n2) };
    }
    if (compare) {
      const status = pSupport <= h.plan.alpha ? 'gestützt' : pOpposite <= h.plan.alpha ? 'widerlegt' : 'nicht bestätigt';
      h.decision = { status, k, n, pSupport, pOpposite, ...compare, decidedAt: now, windowEnd: until };
    }
  }
  const cp = bernoulliChangePoint(inSeq, cfg.changeMinSegment);
  h.change = cp && cp.k > 0 && cp.stat > changeThreshold(inSeq.length) && Math.abs(cp.p2 - cp.p1) >= cfg.changeMinEffect
    ? { index: cp.k, before: cp.p1, after: cp.p2, llr2: cp.stat } : null;
  const need = h.comparison === 'fixed' ? `${Math.min(holdIn.length, h.plan.n)}/${h.plan.n}` : `${Math.min(holdIn.length, h.plan.n)}/${h.plan.n} im, ${Math.min(holdOut.length, h.plan.n)}/${h.plan.n} außerhalb`;
  h.status = h.change ? 'verändert' : h.decision ? h.decision.status : `offen (${need})`;
  h.lastChecked = now;
  h.history.push({ ts: now, formation: { k: h.formation.k, n: h.formation.n }, holdout: { k: h.holdout.k, n: h.holdout.n }, unknown, status: h.status });
  return h;
}

/** Hypothese aus einem Fund der Mustersuche (Vergleich im Holdout: Kontext gegen Rest). */
export function hypothesisFromFinding(player, f, createdAt, planN) {
  return createHypothesis({ player, kind: f.kind, spec: f.spec, description: f.description, createdAt, base: f.base, comparison: 'holdout-contrast', direction: f.rate >= f.base ? 'greater' : 'less', planN });
}
