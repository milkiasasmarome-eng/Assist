// Gegnerprofil: abgeleitete Kennzahlen aus Beobachtungen. Rohdaten bleiben unverändert im Speicher;
// ein Profil kann jederzeit aus ihnen neu berechnet werden (memory.rebuild).
//
// Zeitliche Sichten je Kennzahl:
//  - lifetime: alle Beobachtungen
//  - recent:   exponentiell gewichtet nach Händen des Spielers (Halbwertszeit H Hände)
//  - timed:    exponentiell gewichtet nach Zeit (Halbwertszeit T Tage)
//  - session:  aktuelle Sitzung (neue Sitzung nach Pause > sessionGapMs)
//  - relevance (0.3.0, Szenario S7): aktuelle statistische Relevanz. Wie "recent" nach Händen gewichtet; zusätzlich
//    beginnt nach jeder längeren Pause (≥ epochMinGapMs) ein neuer Abschnitt. Ältere Beobachtungen werden dann
//    nicht gelöscht, sondern mit einem Gewicht w ∈ (0, 1] als Vorwissen weitergeführt. Der Vorwert von w fällt mit der
//    Pausenlänge (d = Untergrenze + (1 − Untergrenze) · 0,5^(Pause / Halbwertszeit)), der verwendete Wert ist der
//    Posterior-Mittelwert von w aus der Verträglichkeit der neuen Beobachtungen mit den alten (Beta-Binomial-
//    Randwahrscheinlichkeit, Gitter über w; "Power Prior" mit Modellmittelung). Passt das neue Verhalten zum alten,
//    steigt w gegen 1 (das Langzeitgedächtnis zählt wieder voll); widerspricht es, fällt w gegen 0.
//    Ohne längere Pause ist relevance identisch mit recent.
// Gewichtete Zähler werden "lazy" verzinst: gespeichert wird [x, n, Bezugspunkt].
// Langzeitgedächtnis: Rohdaten, lifetime-Zähler, firstSeen und shown werden durch Pausen nie verändert.

import { STAT_DEFS } from './extract.js';
import { wilson, reliability, betaPosterior, lnBetaBinomialKernel, betaInc } from '../math/statistics.js';

export const PROFILE_VERSION = 2;
/**
 * Kennzahlen vom Typ "ratio" (Aggression Factor: [Bets+Raises, Calls], x > n möglich) haben keine Relevanz-Sicht: Das
 * Beta-Binomial-Modell der Verträglichkeit setzt x ≤ n voraus; mit x > n ergab compatibilityWeight NaN. NaN wird als null
 * gespeichert, so dass ein nach dem Laden fortgeschriebenes Profil von einer Neuberechnung abwich (0.4.0, Arbeitspaket 9,
 * Abbruchversuch mit Fortsetzung; Test V4-P1). Speicherformat 3 berechnet die Profile neu (migrate.js).
 */
const NO_REL = new Set(STAT_DEFS.filter((d) => d.kind === 'ratio').map((d) => d.key));
const hasRel = (k) => !NO_REL.has(k.split('@')[0]);
export const DEFAULTS = {
  halfLifeHands: 300, halfLifeDays: 30, sessionGapMs: 4 * 3600 * 1000, priorStrength: 10, maxLines: 400,
  // Relevanz nach Pausen (0.3.0): neuer Abschnitt ab 12 h Pause, Untergrenze 0,2, Prior-Konzentration κ = 2
  epochMinGapMs: 12 * 3600 * 1000, relevanceFloor: 0.2, relevanceKappa: 2, maxEpochs: 20,
  // Speicher (0.3.0, Arbeitspaket 9): im Profil nur die letzten maxShown (30) aufgedeckten Hände und die letzten 20 Pausen (Gesamtzahl in shownTotal);
  // alle aufgedeckten Hände bleiben in den Rohdaten und sind über handsOf() vollständig abrufbar.
  maxShown: 30,
};

/** Vorwert des Gewichts älterer Beobachtungen nach einer Pause (in ms). */
export function pauseDiscount(gapMs, cfg = DEFAULTS) {
  const days = Math.max(0, gapMs) / 86400000;
  return cfg.relevanceFloor + (1 - cfg.relevanceFloor) * Math.pow(0.5, days / cfg.halfLifeDays);
}

/**
 * Prior-Zellen für w ~ Beta(a, b): 64 gleich breite Zellen mit exakter Masse (Differenz der Verteilungsfunktion) und
 * bedingtem Mittel E[w | Zelle] = a/(a+b) · ΔI(a+1, b) / ΔI(a, b). Korrektur von Prüfbefund A-1: Die frühere Auswertung
 * der Dichte an 40 Gitterpunkten verfälschte den Prior bei b < 1 (Pausen unter ≈ 5 Tagen, Singularität bei w = 1).
 */
const W_CELLS = 64;
const priorCells = new Map();
function cellsFor(a, b) {
  const key = `${a.toFixed(9)}|${b.toFixed(9)}`;
  let c = priorCells.get(key);
  if (c) return c;
  const m = a / (a + b);
  c = [];
  let F0 = 0, G0 = 0;
  for (let j = 1; j <= W_CELLS; j++) {
    const x = j / W_CELLS;
    const F1 = j === W_CELLS ? 1 : betaInc(x, a, b), G1 = j === W_CELLS ? 1 : betaInc(x, a + 1, b);
    const mass = F1 - F0;
    if (mass > 1e-300) c.push({ lnMass: Math.log(mass), w: Math.min(x, Math.max((j - 1) / W_CELLS, (m * (G1 - G0)) / mass)) });
    F0 = F1; G0 = G1;
  }
  if (priorCells.size > 500) priorCells.clear();
  priorCells.set(key, c);
  return c;
}
/**
 * Posterior-Mittel des Gewichts w älterer Beobachtungen (xo von no) gegeben neue Beobachtungen (xn von nn):
 * Prior w ~ Beta(κ·d, κ·(1 − d)) (Zellen mit exakter Masse), Likelihood = Beta-Binomial(xn | nn, 1 + w·xo, 1 + w·(no − xo)),
 * ausgewertet am bedingten Mittel jeder Zelle. Das Ergebnis E[w | Daten] wird eingesetzt (keine Modellmittelung der Raten).
 * Ohne neue Beobachtungen ist das Ergebnis der Vorwert d.
 */
export function compatibilityWeight(xo, no, xn, nn, d, kappa = DEFAULTS.relevanceKappa) {
  if (no <= 0) return 1;
  if (nn <= 1e-9) return d;
  const dd = Math.min(1 - 1e-6, Math.max(1e-6, d));
  const cells = cellsFor(kappa * dd, kappa * (1 - dd));
  let mx = -Infinity;
  const lp = cells.map((c) => {
    const v = c.lnMass + lnBetaBinomialKernel(xn, nn, 1 + c.w * xo, 1 + c.w * (no - xo));
    if (v > mx) mx = v;
    return v;
  });
  let s = 0, sw = 0;
  for (let j = 0; j < cells.length; j++) { const e = Math.exp(lp[j] - mx); s += e; sw += e * cells[j].w; }
  return sw / s;
}

/**
 * Relevanzgewichtete Zähler einer Kennzahl. rel = [xo, no, xn, nn, Bezugshand, d]; hands = aktuelle Handzahl des Spielers;
 * pendingGapMs: Pause seit der letzten Beobachtung, die noch keinen Abschnitt eröffnet hat (Sicht "jetzt").
 */
export function relevanceCounts(rel, hands, cfg = DEFAULTS, pendingGapMs = 0) {
  if (!rel) return { x: 0, n: 0, w: null, wPrior: null, oldN: 0, newN: 0 };
  const f = Math.pow(Math.pow(0.5, 1 / cfg.halfLifeHands), hands - rel[4]);
  let xo = rel[0] * f, no = rel[1] * f, xn = rel[2] * f, nn = rel[3] * f, d = rel[5];
  if (pendingGapMs >= cfg.epochMinGapMs) {
    const w = compatibilityWeight(xo, no, xn, nn, d, cfg.relevanceKappa);
    xo = w * xo + xn; no = w * no + nn; xn = 0; nn = 0; d = pauseDiscount(pendingGapMs, cfg);
  }
  if (no <= 0) return { x: xn, n: nn, w: null, wPrior: null, oldN: 0, newN: nn };
  const w = compatibilityWeight(xo, no, xn, nn, d, cfg.relevanceKappa);
  return { x: w * xo + xn, n: w * no + nn, w, wPrior: d, oldN: no, newN: nn };
}

/** Zähler je Schlüssel ohne Prototyp-Fallen ("__proto__", "constructor"; Prüfbefund P2-N11). */
function bump(obj, k) {
  const v = Object.hasOwn(obj, k) ? obj[k] + 1 : 1;
  Object.defineProperty(obj, k, { value: v, enumerable: true, writable: true, configurable: true });
}

export function newProfile(key, ns, playerId) {
  return {
    v: PROFILE_VERSION, key, ns, playerId, names: {}, self: false,
    firstSeen: null, lastSeen: null, lastHand: null, hands: 0, decisions: 0, sessions: 0, sessionStart: null,
    sources: {}, stats: {}, recent: {}, timed: {}, session: {}, rel: {}, epochs: [], epochsTotal: 0,
    sizing: {}, lines: {}, linesOverflow: 0, shown: [], shownTotal: 0, net: 0,
  };
}

/**
 * Zeitart einer Hand (0.6.0, Befund D3): 'absolute' (tatsächlicher Zeitpunkt, z. B. eigener Trainer, Simulation), 'recording-relative'
 * (nur Abstand zum Aufnahmebeginn), 'sequence' (nur Reihenfolge in der Partie), 'unknown'. Altdaten ohne Angabe: Bildauswertung relativ,
 * Handprotokoll-Import nur Reihenfolge, alles andere wie bisher absolut.
 */
export function timeKindOf(hand) {
  const k = hand && hand.source && hand.source.time && hand.source.time.kind;
  if (['absolute', 'recording-relative', 'sequence', 'unknown'].includes(k)) return k;
  // trainerneutral über den Eingangsweg: Bildauswertung ⇒ relative Aufnahmezeit, Handprotokoll-Import ⇒ nur Reihenfolge
  const via = String(hand && hand.source && hand.source.via || '');
  return via.startsWith('bildauswertung') ? 'recording-relative' : via === 'handprotokoll' ? 'sequence' : 'absolute';
}

/** Wendet eine Beobachtung (aus extractHand) auf ein Profil an. Hände müssen je Spieler zeitlich aufsteigend kommen. */
export function applyObservation(p, obs, hand, cfg = DEFAULTS) {
  const ts = hand.ts;
  // Ohne tatsächlichen Zeitpunkt keine zeitabhängige Auswertung (Pausen-Abschnitte, Sitzungen, Zerfall in Tagen): ts ist dann nur
  // Ordnungsschlüssel. Die handzahlbasierten Sichten (recent, rel) bleiben unverändert.
  const abs = timeKindOf(hand) === 'absolute';
  if (!abs) p.timeKind = 'ordnung';
  if (!p.rel) { p.rel = {}; p.epochs = []; } // Profile aus 0.2.0 (Version 1) – werden per Migration neu berechnet
  if (abs && p.lastSeen !== null && ts - p.lastSeen >= cfg.epochMinGapMs) startEpoch(p, ts - p.lastSeen, ts, cfg);
  if (p.lastSeen === null || (abs && ts - p.lastSeen > cfg.sessionGapMs)) {
    p.sessions++;
    p.sessionStart = ts;
    p.session = {};
  }
  if (p.firstSeen === null) p.firstSeen = ts;
  p.lastSeen = ts;
  p.lastHand = hand.id;
  p.hands++;
  p.decisions += obs.events.length;
  bump(p.names, obs.name);
  bump(p.sources, `${hand.source.ns}:${hand.source.origin}`);
  if (hand.hero === obs.seat) p.self = true;
  const lam = Math.pow(0.5, 1 / cfg.halfLifeHands);
  const tau = cfg.halfLifeDays * 86400000;
  for (const [k, [x, n]] of Object.entries(obs.stats)) {
    const L = p.stats[k] || (p.stats[k] = [0, 0]);
    L[0] += x; L[1] += n;
    const R = p.recent[k] || (p.recent[k] = [0, 0, p.hands]);
    const fR = Math.pow(lam, p.hands - R[2]);
    R[0] = R[0] * fR + x; R[1] = R[1] * fR + n; R[2] = p.hands;
    const T = p.timed[k] || (p.timed[k] = [0, 0, ts]);
    const fT = abs ? Math.pow(0.5, (ts - T[2]) / tau) : 1;
    T[0] = T[0] * fT + x; T[1] = T[1] * fT + n; T[2] = ts;
    const S = p.session[k] || (p.session[k] = [0, 0]);
    S[0] += x; S[1] += n;
    if (!hasRel(k)) continue;
    const V = p.rel[k] || (p.rel[k] = [0, 0, 0, 0, p.hands, 1]);
    const fV = Math.pow(lam, p.hands - V[4]);
    V[0] *= fV; V[1] *= fV; V[2] = V[2] * fV + x; V[3] = V[3] * fV + n; V[4] = p.hands;
  }
  for (const s of obs.sizing) {
    const h = p.sizing[s.k] || (p.sizing[s.k] = {});
    h[s.b] = (h[s.b] || 0) + 1;
  }
  if (obs.line) {
    if (p.lines[obs.line] !== undefined || Object.keys(p.lines).length < cfg.maxLines) p.lines[obs.line] = (p.lines[obs.line] || 0) + 1;
    else p.linesOverflow++;
  }
  if (obs.shown) {
    p.shown.push(obs.shown);
    p.shownTotal = (p.shownTotal || 0) + 1;
    if (p.shown.length > cfg.maxShown) p.shown.splice(0, p.shown.length - cfg.maxShown);
  }
  p.net += obs.net;
}

/** Neuer Abschnitt nach einer Pause: alte und neue Zähler zusammenführen (Gewicht aus der Verträglichkeit), Vorwert neu. */
function startEpoch(p, gapMs, ts, cfg) {
  const d = pauseDiscount(gapMs, cfg);
  const lam = Math.pow(0.5, 1 / cfg.halfLifeHands);
  const weights = [];
  for (const [k, V] of Object.entries(p.rel)) {
    if (!hasRel(k)) { delete p.rel[k]; continue; } // Profil aus Speicherformat 2 vor der Neuberechnung
    const f = Math.pow(lam, p.hands - V[4]);
    const xo = V[0] * f, no = V[1] * f, xn = V[2] * f, nn = V[3] * f;
    const w = compatibilityWeight(xo, no, xn, nn, V[5], cfg.relevanceKappa);
    if (no > 0 && nn > 0) weights.push(w);
    V[0] = w * xo + xn; V[1] = w * no + nn; V[2] = 0; V[3] = 0; V[4] = p.hands; V[5] = d;
  }
  p.epochsTotal = (p.epochsTotal || 0) + 1; // Gesamtzahl (die Liste hält nur die letzten maxEpochs; Prüfbefund C-11)
  p.epochs.push({ ts, gapDays: +(gapMs / 86400000).toFixed(3), prior: +d.toFixed(4), mergedWeight: weights.length ? +(weights.reduce((a, b) => a + b, 0) / weights.length).toFixed(4) : null });
  if (p.epochs.length > cfg.maxEpochs) p.epochs.splice(0, p.epochs.length - cfg.maxEpochs);
}

/**
 * Lesbare Sicht eines Profils mit Raten, Intervallen, Belastbarkeit und Bayes-Glättung.
 * @param {object} p  Profil
 * @param {object} population  Summen aller Spieler {key:[x,n]} für den Prior
 * @param {{now?:number, cfg?:object, detail?:boolean}} o
 */
export function viewProfile(p, population = {}, o = {}) {
  const cfg = { ...DEFAULTS, ...(o.cfg || {}) };
  const now = o.now ?? p.lastSeen;
  const tau = cfg.halfLifeDays * 86400000;
  const lam = Math.pow(0.5, 1 / cfg.halfLifeHands);
  const stats = {};
  for (const d of STAT_DEFS) {
    const [x, n] = p.stats[d.key] || [0, 0];
    const R = p.recent[d.key], T = p.timed[d.key], S = p.session[d.key];
    const fR = R ? Math.pow(lam, p.hands - R[2]) : 0;
    const fT = T ? Math.pow(0.5, Math.max(0, now - T[2]) / tau) : 0;
    const entry = { key: d.key, label: d.label, kind: d.kind, x, n };
    if (d.kind === 'ratio') {
      entry.value = n > 0 ? x / n : x > 0 ? Infinity : null;
      entry.reliability = reliabilityFromN((p.stats.afq || [0, 0])[1]);
    } else {
      const pop = population[d.key];
      const prior = pop && pop[1] > 0 ? clamp(pop[0] / pop[1], 0.01, 0.99) : 0.5;
      entry.rate = n > 0 ? x / n : null;
      entry.ci95 = n > 0 ? pick(wilson(x, n), 'lo', 'hi') : null;
      entry.reliability = reliability(x, n).level;
      const post = o.detail ? betaPosterior(x, n, prior, cfg.priorStrength) : null;
      entry.smoothed = (x + prior * cfg.priorStrength) / (n + cfg.priorStrength); // Mittel der Beta-Posterior (a = m·s + x, b = (1−m)·s + n − x)
      if (post) entry.credible95 = { lo: post.lo, hi: post.hi };
      entry.prior = prior;
      entry.recent = R ? { rate: R[1] * fR > 0 ? R[0] / R[1] : null, effN: R[1] * fR } : null;
      entry.timed = T ? { rate: T[1] > 0 ? T[0] / T[1] : null, effN: T[1] * fT } : null;
      entry.session = S ? { rate: S[1] > 0 ? S[0] / S[1] : null, n: S[1] } : null;
      const V = p.rel && p.rel[d.key];
      if (V) {
        const r = relevanceCounts(V, p.hands, cfg, Math.max(0, now - p.lastSeen));
        entry.relevance = { rate: r.n > 0 ? r.x / r.n : null, effN: r.n, weightOld: r.w, priorWeightOld: r.wPrior, oldEffN: r.oldN, newEffN: r.newN };
      } else entry.relevance = null;
    }
    stats[d.key] = entry;
  }
  const byPosition = {};
  for (const k of Object.keys(p.stats)) {
    const [base, pos] = k.split('@');
    if (!pos) continue;
    const [x, n] = p.stats[k];
    (byPosition[pos] || (byPosition[pos] = {}))[base] = { x, n, rate: n > 0 ? x / n : null };
  }
  return {
    key: p.key, ns: p.ns, playerId: p.playerId, names: p.names, self: p.self,
    firstSeen: p.firstSeen, lastSeen: p.lastSeen, hands: p.hands, decisions: p.decisions, sessions: p.sessions,
    pause: { sinceLastSeenDays: +(Math.max(0, now - p.lastSeen) / 86400000).toFixed(3), epochs: (p.epochs || []).slice(-10), total: p.epochsTotal ?? (p.epochs || []).length },
    sources: p.sources, stats, byPosition, sizing: p.sizing, lines: topLines(p.lines, 15), linesOverflow: p.linesOverflow,
    shownCount: p.shownTotal ?? p.shown.length, shown: p.shown, shownStoredInProfile: p.shown.length, net: p.net,
  };
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pick = (o, ...k) => Object.fromEntries(k.map((x) => [x, o[x]]));
function reliabilityFromN(n) { return n === 0 ? 'keine Daten' : n < 30 ? 'schwache Tendenz' : n < 150 ? 'mittel' : 'belastbar'; }
function topLines(lines, k) { return Object.entries(lines).sort((a, b) => b[1] - a[1]).slice(0, k).map(([line, count]) => ({ line, count })); }
