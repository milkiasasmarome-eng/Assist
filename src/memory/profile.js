// Gegnerprofil: abgeleitete Kennzahlen aus Beobachtungen. Rohdaten bleiben unverändert im Speicher;
// ein Profil kann jederzeit aus ihnen neu berechnet werden (memory.rebuild).
//
// Zeitliche Sichten je Kennzahl:
//  - lifetime: alle Beobachtungen
//  - recent:   exponentiell gewichtet nach Händen des Spielers (Halbwertszeit H Hände)
//  - timed:    exponentiell gewichtet nach Zeit (Halbwertszeit T Tage)
//  - session:  aktuelle Sitzung (neue Sitzung nach Pause > sessionGapMs)
// Gewichtete Zähler werden "lazy" verzinst: gespeichert wird [x, n, Bezugspunkt].

import { STAT_DEFS } from './extract.js';
import { wilson, reliability, betaPosterior } from '../math/statistics.js';

export const PROFILE_VERSION = 1;
export const DEFAULTS = { halfLifeHands: 300, halfLifeDays: 30, sessionGapMs: 4 * 3600 * 1000, priorStrength: 10, maxLines: 400 };

/** Zähler je Schlüssel ohne Prototyp-Fallen ("__proto__", "constructor"; Prüfbefund P2-N11). */
function bump(obj, k) {
  const v = Object.hasOwn(obj, k) ? obj[k] + 1 : 1;
  Object.defineProperty(obj, k, { value: v, enumerable: true, writable: true, configurable: true });
}

export function newProfile(key, ns, playerId) {
  return {
    v: PROFILE_VERSION, key, ns, playerId, names: {}, self: false,
    firstSeen: null, lastSeen: null, lastHand: null, hands: 0, decisions: 0, sessions: 0, sessionStart: null,
    sources: {}, stats: {}, recent: {}, timed: {}, session: {},
    sizing: {}, lines: {}, linesOverflow: 0, shown: [], net: 0,
  };
}

/** Wendet eine Beobachtung (aus extractHand) auf ein Profil an. Hände müssen je Spieler zeitlich aufsteigend kommen. */
export function applyObservation(p, obs, hand, cfg = DEFAULTS) {
  const ts = hand.ts;
  if (p.lastSeen === null || ts - p.lastSeen > cfg.sessionGapMs) {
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
    const fT = Math.pow(0.5, (ts - T[2]) / tau);
    T[0] = T[0] * fT + x; T[1] = T[1] * fT + n; T[2] = ts;
    const S = p.session[k] || (p.session[k] = [0, 0]);
    S[0] += x; S[1] += n;
  }
  for (const s of obs.sizing) {
    const h = p.sizing[s.k] || (p.sizing[s.k] = {});
    h[s.b] = (h[s.b] || 0) + 1;
  }
  if (obs.line) {
    if (p.lines[obs.line] !== undefined || Object.keys(p.lines).length < cfg.maxLines) p.lines[obs.line] = (p.lines[obs.line] || 0) + 1;
    else p.linesOverflow++;
  }
  if (obs.shown) p.shown.push(obs.shown);
  p.net += obs.net;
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
    sources: p.sources, stats, byPosition, sizing: p.sizing, lines: topLines(p.lines, 15), linesOverflow: p.linesOverflow,
    shownCount: p.shown.length, shown: p.shown, net: p.net,
  };
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pick = (o, ...k) => Object.fromEntries(k.map((x) => [x, o[x]]));
function reliabilityFromN(n) { return n === 0 ? 'keine Daten' : n < 30 ? 'schwache Tendenz' : n < 150 ? 'mittel' : 'belastbar'; }
function topLines(lines, k) { return Object.entries(lines).sort((a, b) => b[1] - a[1]).slice(0, k).map(([line, count]) => ({ line, count })); }
