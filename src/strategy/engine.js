// Modul G – Strategie-Engine 0.2.0: Bewertung aller legalen Alternativen über modellabhängige Erwartungswerte.
//
// VEREINFACHTES MODELL, KEIN GTO-SOLVER. Bausteine:
//  1. Gegner-Ranges aus der öffentlichen Linie (range-model.js), Parameter aus opponent-model.js
//     (Basismodell = feste Populationswerte; adaptiv = Beta-Posterior aus dem Profil).
//  2. Monte-Carlo-Stichproben (Gegnerkarten aus den Ranges, Runout) mit gemeinsamen Zufallszahlen für alle
//     Alternativen und alle Modellvarianten.
//  3. Je Alternative der Gewinn relativ zum Folden:
//     Check  = R · Anteil · Pot
//     Call   = R · Anteil · (Pot + Call) − Call
//     Bet/Raise auf "to": Gegner verteidigen mit dem stärksten Anteil d ihrer Range (d = 1 − Fold-Rate, abhängig
//       von der Einsatzgröße); folden alle: + Pot; sonst R · Anteil gegen die Verteidiger · neuer Pot − Einsatz.
//     Verteidigung gegen Bets/Raises ohne All-in: Verteidigungsanteil d = (1 − f0) · (1 + s_std)/(1 + s)
//       (MDF-Verhältnis, f0 = Fold-Rate bei Standardgröße s_std); Preflop-All-in: Gegner callen, wenn ihre
//       Klassen-Equity gegen die wahrgenommene Hero-Range (Tabelle EQ169) die Pot Odds erreicht.
//     R = Equity Realization nach Straße und Position (dokumentierte Annahme), stetig von R0 (tiefe Stacks)
//       bis 1 (kein Geld mehr hinter dem Pot): R = 1 − (1 − R0) · min(1, SPR danach).
//     Aktionsabstraktion: All-in wird nur angeboten, wenn es eine übliche Größe ist (Postflop ≤ 1,5 Pot,
//       Preflop ab einem 3-Bet-Pot oder bei ≤ 25 BB effektiv) oder die einzige Raise-Größe ist.
//     Je Stichprobe Side-Pot-Abrechnung über die Endbeiträge (nicht gecallter Überschuss zurück, Side Pots nur für
//     Berechtigte); Gegner, die den offenen Einsatz noch bringen müssen, entscheiden auch bei Check/Call des Helden;
//     all-in befindliche Gegner bleiben immer im Pot.
//     0.3.0 Re-Raise-Modell (ctx.reraise, Standard an): Auf einen eigenen Bet/Raise raisen Gegner mit dem stärksten Anteil
//       r ihrer Range (r aus dem Gegnermodell: 3-Bet, Limp-Raise, 4-Bet, Raise gegen Bet, Check-Raise; r ≤ Verteidigungs-
//       anteil). Raise-Größe: das Dreifache des eigenen Einsatzes (Preflop 3-Bet: ×3,2 wie üblich), höchstens der Stack.
//       Der Held antwortet auf den Re-Raise mit Fold oder Call – entschieden EINMAL je Option über alle Stichproben mit
//       Re-Raise (rangebasiert, ohne Kenntnis der Gegnerkarte). Nach einem Call ist der weitere Verlauf über R abgebildet.
//       Weitere Gegner im Pot bleiben nach einem Re-Raise nur mit Händen ihrer eigenen Raise-Range (callen), sonst folden
//       sie ohne zusätzlichen Einsatz. Nicht modelliert: 5-Bets nach dem Call des Helden, Re-Raises nach Check/Call des
//       Helden, Aktionen späterer Straßen außer über R.
//     0.3.0 Fold-Kalibrierung (ctx.foldCalibration): Die Fold-Wahrscheinlichkeit je Gegner aus den Stichproben wird über
//       ein auf Entwicklungsdaten angepasstes Kalibrierungsmodell abgebildet; Verteidiger = stärkster Anteil 1 − p_kal.
//  4. Entscheidungsregel "robust": Die adaptive Wahl ersetzt die Basiswahl nur, wenn ihr Vorteil unter dem
//     Mittelwert UND unter beiden Grenzen der Parameter-Unsicherheit größer als eine Mindestschwelle und als
//     2 Monte-Carlo-Standardfehler ist. Sonst bleibt die Basisentscheidung (bevorzugt robuste Entscheidungen).

import { Rng } from '../core/rng.js';
import { deckWithout, cardsStr, classOf, CLASSES, ALL_COMBOS } from '../core/cards.js';
import { EQ169 } from '../math/data/eq169.js';
import { evaluate } from '../math/evaluator.js';
import { potOdds, mdf } from '../math/odds.js';
import { opponentParams, pickBound } from './opponent-model.js';
import { preflopLine, preflopRange, updateRange, strength, preflopStrength, bandRange } from './range-model.js';
import { BASE } from './opponent-model.js';
import { relevanceCounts } from '../memory/profile.js';
import { Range } from '../math/ranges.js';

// Engine-Kennung: ändert sich bei jeder Verhaltensänderung der Entscheidungen (docs/VERSIONEN.md).
// pai-g-0.3.0: Stand 0.3.0/0.4.0 (eingefroren für test5). pai-g-0.5.0: H0a – SIR-Rückfall statt Abbruch (L-73); sonst bitgleich.
// pai-g-0.5.1: Entscheidungsverhalten durch das Musterende-Verfahren der gezielten Muster verändert (e-CUSUM, Konfigurationsfeld
// targetedEnd, docs/MUSTERENDE_KRITERIEN_0.5.md); der Code dieser Datei ist gegenüber pai-g-0.5.0 unverändert. Der Abschlusstest test6
// prüft pai-g-0.5.0 (eingefroren 36436c5, Musterende kumulativ) – siehe docs/VERSIONEN.md.
export const ENGINE_VERSION = 'pai-g-0.5.1';
/**
 * Modellmerkmale (0.4.0, Ursachenanalyse und Wiederaufbau): ties – Gleichstände an Quantilschwellen ('exact' 0.3.0 | 'v021'),
 * preRoles – Preflop-Fold-Anteile je Rolle gegen 3-/4-Bets (B-4), relevance – Relevanz-Sicht des Profils nach Pausen (S7)
 * statt der hand-gewichteten recent-Sicht. Re-Raise-Modell (ctx.reraise), Kalibrator (ctx.foldCalibration), Robustheitsregel
 * (ctx.robustRule), gezielte Muster (ctx.hypotheses) und ML (ctx.ml) bleiben eigene Eingaben.
 */
export const FEATURES_030 = Object.freeze({ ties: 'exact', preRoles: true, relevance: true });
export const FEATURES_021 = Object.freeze({ ties: 'v021', preRoles: false, relevance: false });
export const MODEL_NOTE = 'Vereinfachtes Modell (Monte Carlo über modellierte Gegner-Ranges), keine gelöste GTO-Strategie.';

/** Equity Realization (Annahme): Anteil der rohen Equity, der ohne All-in im Mittel realisiert wird. */
export const REALIZATION = { ip: [0.85, 0.9, 0.95, 1], oop: [0.7, 0.8, 0.85, 1] };
// Verteidigungsanteil in Abhängigkeit von der Einsatzgröße s (Erhöhung ÷ Pot) im Verhältnis der MDF,
// normiert auf die beobachtete bzw. angenommene Fold-Rate f0 bei einer typischen Größe
// (Postflop 0,66 Pot, Preflop 1,0): d(s) = (1 − f0) · (1 + s_std) / (1 + s), begrenzt auf [0,02; 0,98].
const S_STD = { pre: 1.0, post: 0.66 };
export function defendShare(f0, s, phase) {
  const d = (1 - f0) * (1 + S_STD[phase]) / (1 + Math.max(0, s));
  return Math.min(0.98, Math.max(0.02, d));
}
const CLASS_IDX = new Map(CLASSES.map((c, i) => [c, i]));
const COMBO_CLASS = Int16Array.from(ALL_COMBOS.map(([a, b]) => CLASS_IDX.get(classOf(a, b))));
/** Equity jeder Startklasse gegen eine Range (Klassen-Näherung aus EQ169, ohne Card Removal). */
export function classEquityVs(range) {
  const wc = new Float64Array(169);
  for (let i = 0; i < 1326; i++) if (range.w[i] > 0) wc[COMBO_CLASS[i]] += range.w[i];
  let tot = 0; for (let j = 0; j < 169; j++) tot += wc[j];
  const out = new Float64Array(169);
  if (tot <= 0) return out.fill(0.5);
  for (let i = 0; i < 169; i++) { let e = 0; for (let j = 0; j < 169; j++) if (wc[j]) e += wc[j] * EQ169[i * 169 + j]; out[i] = e / tot / 10000; }
  return out;
}
/** Wahrgenommene Preflop-Range des Helden aus Sicht der Gegner (Breite nach Raise-Stufe, Basiswerte). */
function heroPerceivedPre(view) {
  const raises = view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
  const pos = view.positions.get(view.hero);
  const width = raises === 0 ? (BASE.rfi[pos] ?? 0.2) : raises === 1 ? BASE.threeBet : raises === 2 ? 0.03 : 0.02;
  return bandRange(0, Math.max(0.02, width));
}
const BET_FRACS = [0.33, 0.66, 1.0];
const RAISE_X = [2.5, 3.5];

/**
 * @param {object} view  Entscheidungssicht (siehe view.js): hero, hole, board, street, bb, players, actions, positions, legal
 * @param {object} [ctx]
 * @param {'base'|'adaptive'|'robust'} [ctx.mode]
 * @param {Map<string,object>} [ctx.profiles]  rohe Profile je Spieler-Schlüssel
 * @param {Map<string,object>} [ctx.hypotheses] gestützte Hypothesen je Spieler (z. B. {limpPremium})
 * @param {number} [ctx.samples]  Monte-Carlo-Stichproben (Standard 1500)
 * @param {number|string} [ctx.seed]
 * @param {boolean} [ctx.explain]
 * @param {{predictFold:(villain:object, situation:object)=>number|null}} [ctx.ml]
 */
export function decide(view, ctx = {}) {
  const t0 = now();
  // Modellmerkmale (0.4.0): einzeln schaltbar, Standard = Verhalten 0.3.0; FEATURES_021 ergibt exakt pai-g-0.2.1
  ctx = { ...ctx, features: { ...FEATURES_030, ...(ctx.features || {}) } };
  const mode = ctx.mode || 'robust';
  const L = view.legal;
  const hero = view.players.find((p) => p.seat === view.hero);
  const villains = view.players.filter((p) => p.seat !== view.hero && !p.folded);
  const options = legalOptions(view, L);
  // zusätzliche Größen (z. B. tatsächlich gewählte Größe für die Nachbewertung)
  if (L.canRaise && Array.isArray(ctx.extraTo)) for (const t of ctx.extraTo) {
    const to = Math.max(L.minTo, Math.min(L.maxTo, Math.round(t)));
    if (!options.some((o) => o.to === to)) options.push({ type: L.type, to, allIn: to === L.maxTo, extra: true });
  }
  const ip = isInPosition(view);
  const R0 = (ip ? REALIZATION.ip : REALIZATION.oop)[view.street];
  const profiles = ctx.profiles || new Map();
  const variants = mode === 'base' ? ['base'] : ['base', 'mean', 'lo', 'hi'];
  const paramsBy = {};
  for (const v of villains) {
    const raw = profiles.get(v.key) || null;
    const adaptive = opponentParams(raw, 'adaptive', { now: ctx.now ?? view.ts ?? null, relevance: ctx.features.relevance });
    paramsBy[v.seat] = {
      base: pickBound(opponentParams(null, 'base'), 'mean'),
      mean: pickBound(adaptive, 'mean'), lo: pickBound(adaptive, 'lo'), hi: pickBound(adaptive, 'hi'),
      info: adaptive,
    };
  }
  // Ranges je Variante
  const ranges = {};
  for (const vr of variants) {
    ranges[vr] = {};
    for (const v of villains) ranges[vr][v.seat] = villainRange(view, v, paramsBy[v.seat][vr], vr === 'base' ? {} : (ctx.hypotheses && ctx.hypotheses.get(v.key)) || {});
  }
  // Stichproben je Variante (gemeinsame Zufallszahlen über den Seed)
  const N = ctx.samples ?? 1500;
  const evs = {};
  const sampling = {};
  for (const vr of variants) {
    const S = sample(view, villains, ranges[vr], N, new Rng(ctx.seed ?? 1));
    sampling[vr] = S.diag;
    evs[vr] = evaluateOptions(view, L, hero, villains, options, S, paramsBy, vr, R0, ctx);
  }
  // Entscheidung
  const bestOf = (vr) => evs[vr].reduce((b, o) => (o.ev > b.ev ? o : b), evs[vr][0]);
  const baseBest = bestOf('base');
  let chosen = baseBest, adaptation = { applied: false, reason: 'Basismodell', benefit: 0 };
  if (mode !== 'base') {
    const adBest = bestOf('mean');
    const idxB = options.indexOf(baseBest.opt), idxA = options.indexOf(adBest.opt);
    const gain = (vr) => evs[vr][idxA].ev - evs[vr][idxB].ev;
    const se = Math.hypot(evs.mean[idxA].se, evs.mean[idxB].se);
    const minGain = Math.max(0.05 * view.bb, 0.02 * L.pot);
    const benefit = gain('mean');
    adaptation = { applied: false, benefit, minGain, se, gains: { mean: benefit, lo: gain('lo'), hi: gain('hi') }, adaptiveBest: describe(adBest.opt, view) };
    if (idxA === idxB) adaptation.reason = 'Adaptive und Basisentscheidung stimmen überein';
    else if (mode === 'adaptive') { chosen = evs.base[idxA]; adaptation.applied = true; adaptation.reason = 'Adaptiv (ohne Robustheitsprüfung)'; }
    else if ((ctx.robustRule || 'v2') === 'ctx') {
      // Kontextabhängige Robustheitsentscheidung (0.3.0, Arbeitspaket 6): Bayes-Entscheidung mit risikoabhängiger
      // Sicherheitsforderung. Vorteil ~ Normal(g_mittel, σ) mit σ² = ((g_hi − g_lo)/3,92)² + se² (Parameter- und
      // Monte-Carlo-Unsicherheit). Anpassung, wenn g_mittel > Mindestschwelle und P(Vorteil > 0) ≥ c; c = 0,6 bei stabilen,
      // gut beobachteten Gegnern, c = 0,85, wenn ein beteiligter Gegner wenige Beobachtungen hat (< 150 Hände) oder sein
      // Verhalten driftet (|VPIP jüngst − gesamt| mit z > 2,5) bzw. nach einer Pause nicht zur Historie passt (Gewicht < 0,5).
      // σ der Parameterunsicherheit aus der größeren Abweichung von g_mittel zu den Grenzvarianten (Prüfbefund B-3: lo/hi
      // sind gemeinsame Extremwerte, nicht Quantile des Vorteils; bei nicht monotonem Vorteil war (g_hi − g_lo)/3,92 zu klein).
      const sigma = Math.hypot(Math.max(Math.abs(benefit - gain('lo')), Math.abs(gain('hi') - benefit)) / 1.96, se);
      const pPos = sigma > 0 ? normCdf(benefit / sigma) : benefit > 0 ? 1 : 0;
      const someBound = Math.max(gain('lo'), gain('hi')) > 0; // mindestens eine Grenzvariante zeigt einen Vorteil
      const unc = villains.map((v) => uncertainty(profiles.get(v.key) || null)).find((u) => u.uncertain) || null;
      const c = unc ? 0.85 : 0.6;
      adaptation.pPositive = pPos; adaptation.required = c; adaptation.context = unc ? unc.reason : 'stabil';
      adaptation.boundsPositive = someBound;
      if (benefit > minGain && pPos >= c && someBound) { chosen = evs.base[idxA]; adaptation.applied = true; adaptation.reason = `Adaptiv: P(Vorteil > 0) = ${Math.round(pPos * 100)} % ≥ ${Math.round(c * 100)} % (${adaptation.context})`; }
      else adaptation.reason = `Basis beibehalten: ${benefit <= minGain ? 'Vorteil zu klein' : pPos < c ? `P(Vorteil > 0) = ${Math.round(pPos * 100)} % < ${Math.round(c * 100)} %` : 'Vorteil unter beiden Grenzvarianten negativ'} (${adaptation.context})`;
    }
    else if (['mean', 'lo', 'hi'].every((vr) => gain(vr) > minGain) && benefit > 2 * se) {
      chosen = evs.base[idxA]; adaptation.applied = true; adaptation.reason = 'Adaptiv: Vorteil trägt über den ganzen Unsicherheitsbereich';
    } else adaptation.reason = 'Basis beibehalten: Vorteil der Anpassung nicht robust (Unsicherheit oder zu klein)';
  }
  const table = options.map((opt, i) => ({
    ...describe(opt, view),
    evBase: evs.base[i].ev / view.bb, seBase: evs.base[i].se / view.bb, foldProb: evs.base[i].foldProb,
    raiseProb: evs.base[i].raiseProb ?? null, vsRaise: evs.base[i].vsRaise ?? null,
    evAdaptive: mode === 'base' ? null : evs.mean[i].ev / view.bb, foldProbAdaptive: mode === 'base' ? null : evs.mean[i].foldProb,
    raiseProbAdaptive: mode === 'base' ? null : evs.mean[i].raiseProb ?? null,
    evAdaptiveLo: mode === 'base' ? null : evs.lo[i].ev / view.bb, evAdaptiveHi: mode === 'base' ? null : evs.hi[i].ev / view.bb,
  }));
  const eqBase = evs.base.eqAll;
  // Pot Odds über den gewinnbaren Pot: Beiträge anderer nur bis zur eigenen Gesamtsumme nach dem Call (S-H1)
  let po = null, winnable = null;
  if (L.toCall > 0) {
    const c = Math.min(L.toCall, hero.stack), cap = hero.total + c;
    winnable = view.players.reduce((a, p) => a + Math.min(p.seat === view.hero ? cap : p.total, cap), 0);
    po = potOdds(winnable - c, c);
  }
  const res = {
    method: 'model', note: MODEL_NOTE, engine: ENGINE_VERSION, mode,
    action: { type: chosen.opt.type, to: chosen.opt.to },
    best: describe(chosen.opt, view), options: table, adaptation,
    equity: { value: eqBase.mean, se: eqBase.se, method: 'monte-carlo', samples: N, versus: villains.length },
    // Stichprobenverfahren je Variante; relaxed ≠ [] heißt: Range eines Gegners war mit den bekannten Karten unverträglich
    sampling,
    potOdds: po, mdf: L.toCall > 0 ? mdf(winnable - 2 * Math.min(L.toCall, hero.stack), Math.min(L.toCall, hero.stack)) : null, inPosition: ip, realization: R0,
    opponents: villains.map((v) => ({ seat: v.seat, key: v.key, pos: v.pos, params: summarizeParams(paramsBy[v.seat].info), rangeCombos: round2(ranges.base[v.seat].count([...view.hole, ...view.board])) })),
    ms: 0,
  };
  // Reaktionen je Gegner auf die gewählte Option (eigener Bet/Raise): Grundlage für Kalibrierung und Re-Raise-Prüfung
  const ci = options.indexOf(chosen.opt);
  if (evs.base[ci].villains) {
    const sz = Math.max(0, (chosen.opt.to - L.currentBet) / Math.max(1, L.pot));
    res.reaction = {
      base: evs.base[ci].villains, adaptive: evs.mean ? evs.mean[ci].villains : null,
      context: villains.map((v) => ({ seat: v.seat, ...calibrationContext(view, v, chosen.opt.to, sz, villains.length, ip) })),
    };
  }
  if (ctx.explain) Object.assign(res, explainExtras(view, ranges.base, villains), { text: explain(res, view) });
  res.ms = now() - t0;
  return res;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
function normCdf(z) { return 0.5 * (1 + Math.tanh(0.7978845608 * (z + 0.044715 * z * z * z))); } // Näherung, Fehler < 3e-4

/** Unsicherheitskontext eines Gegnerprofils für die Regel "ctx" (nur abgeleitete Zähler, keine Rohdaten). */
export function uncertainty(raw) {
  if (!raw || raw.hands < 150) return { uncertain: true, reason: 'wenige Beobachtungen' };
  const L = raw.stats.vpip, R = raw.recent && raw.recent.vpip;
  if (L && R && L[1] > 0) {
    const f = Math.pow(Math.pow(0.5, 1 / 300), raw.hands - R[2]);
    const nR = R[1] * f, pR = R[1] > 0 ? R[0] / R[1] : null, pL = L[0] / L[1];
    if (pR !== null && nR > 10) {
      const pp = Math.min(0.99, Math.max(0.01, pL));
      const z = Math.abs(pR - pL) / Math.sqrt(pp * (1 - pp) * (1 / nR + 1 / L[1]));
      if (z > 2.5) return { uncertain: true, reason: 'Verhalten driftet' };
    }
  }
  if (raw.rel && raw.rel.vpip) {
    const r = relevanceCounts(raw.rel.vpip, raw.hands);
    // Prüfbefund A-2: nicht das Gewicht selbst (bei langen Pausen schon durch den Vorwert klein), sondern sein Rückgang
    // gegenüber dem Vorwert zeigt, dass die neuen Daten nicht zur Historie passen.
    if (r.w !== null && r.wPrior > 0 && r.w < 0.5 * r.wPrior && r.newN < 300) return { uncertain: true, reason: 'nach Pause verändert' };
  }
  return { uncertain: false, reason: 'stabil' };
}
const round2 = (x) => Math.round(x * 100) / 100;

function legalOptions(view, L) {
  const out = [];
  if (L.canCheck) out.push({ type: 'check' }); else out.push({ type: 'fold' }, { type: 'call' });
  if (L.canRaise) {
    const tos = new Set();
    if (L.type === 'bet') for (const f of BET_FRACS) tos.add(clampTo(Math.round(L.pot * f), L, view.bb));
    else if (view.street === 0) {
      const base = L.currentBet <= view.bb ? [2.5 * view.bb + countLimpers(view) * view.bb] : RAISE_X.map((x) => x * L.currentBet);
      for (const t of base) tos.add(clampTo(Math.round(t), L, view.bb));
    } else for (const x of RAISE_X) tos.add(clampTo(Math.round(L.currentBet * x), L, view.bb));
    if (allInIsStandard(view, L) || tos.size === 0 || [...tos].every((t) => t >= L.maxTo)) tos.add(L.maxTo);
    for (const to of [...tos].sort((a, b) => a - b)) out.push({ type: L.type, to, allIn: to === L.maxTo });
  }
  return out;
}

/** Aktionsabstraktion: Ist All-in hier eine übliche Größe? */
function allInIsStandard(view, L) {
  const potAfterCall = L.pot + L.toCall;
  if (view.street > 0) return (L.maxTo - L.currentBet) <= 1.5 * potAfterCall;
  const raises = view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
  const hero = view.players.find((p) => p.seat === view.hero);
  const villainsMax = Math.max(0, ...view.players.filter((p) => p.seat !== view.hero && !p.folded).map((p) => p.stack + p.commit));
  const eff = Math.min(hero.stack + hero.commit, villainsMax);
  if (eff <= 25 * view.bb) return true;
  // Ab 3-Bet-Pot: All-in nur, wenn es nicht größer als das Dreifache der größten Standard-Erhöhung ist
  return raises >= 2 && L.maxTo <= 3 * RAISE_X[RAISE_X.length - 1] * L.currentBet;
}

function clampTo(to, L, bb) {
  const unit = Math.max(1, Math.round(bb / 10));
  to = Math.round(to / unit) * unit;
  return Math.max(L.minTo, Math.min(L.maxTo, to));
}

function countLimpers(view) {
  let n = 0;
  for (const a of view.actions) { if (a.st !== 0) break; if (a.type === 'raise') return n; if (a.type === 'call') n++; }
  return n;
}

function isInPosition(view) {
  const order = postflopOrder(view);
  const live = order.filter((s) => !view.players.find((p) => p.seat === s).folded);
  return live[live.length - 1] === view.hero;
}

function postflopOrder(view) {
  const seats = view.players.map((p) => p.seat).sort((a, b) => a - b);
  const bi = seats.indexOf(view.button);
  return seats.map((_, k) => seats[(bi + 1 + k) % seats.length]);
}

/** Range eines Gegners: Preflop-Linie, dann Bayes-Aktualisierung je Postflop-Aktion. */
export function villainRange(view, v, p, hyp) {
  const line = preflopLine(view.actions, v.seat, view.positions);
  let r = preflopRange(line, p, hyp);
  if (view.street === 0) {
    // Spieler ohne freiwillige Preflop-Aktion (handeln noch): alle Hände außer bereits ausgeschlossenen
    if (line.kind === 'none') r = preflopRange({ kind: 'any' }, p);
    return r;
  }
  const preRaises = view.actions.filter((a) => a.st === 0 && a.type === 'raise');
  const pfa = preRaises.length ? preRaises[preRaises.length - 1].seat : null;
  let flopCbetBy = null;
  for (let st = 1; st <= view.street; st++) {
    const board = view.board.slice(0, [0, 3, 4, 5][st]);
    let bets = 0, checkedBefore = new Set();
    for (const a of view.actions) {
      if (a.st !== st) continue;
      if (a.seat === v.seat) {
        if (a.type === 'bet') {
          const f = st === 1 && v.seat === pfa ? p.cbetFlop : st === 2 && v.seat === pfa && flopCbetBy === pfa ? p.cbetTurn : p.betWhenCheckedTo;
          r = updateRange(r, board, view.hole, 'bet', f);
        } else if (a.type === 'check') {
          const f = st === 1 && v.seat === pfa ? p.cbetFlop : p.betWhenCheckedTo;
          r = updateRange(r, board, view.hole, 'check', f);
        } else if (a.type === 'call') {
          const f = st === 1 ? p.foldToCbetFlop : p.foldToCbetTurn;
          r = updateRange(r, board, view.hole, 'call', f);
        } else if (a.type === 'raise') {
          r = updateRange(r, board, view.hole, 'raise', checkedBefore.has(v.seat) ? Math.max(0.04, p.checkRaise) : 0.08);
        }
      }
      if (a.type === 'check') checkedBefore.add(a.seat);
      if (a.type === 'bet' || a.type === 'raise') { bets++; if (st === 1 && bets === 1 && a.type === 'bet') flopCbetBy = a.seat; }
    }
  }
  return r;
}

/** Monte-Carlo-Stichproben: Gegnerkarten aus den Ranges (Zurückweisung bei Konflikten) und Runout. */
function sample(view, villains, ranges, N, rng) {
  const known = [...view.hole, ...view.board];
  const lists = villains.map((v) => {
    const combos = ranges[v.seat].combos(known);
    const cum = []; let s = 0;
    for (const c of combos) { s += c.w; cum.push(s); }
    return { combos, cum, tot: s };
  });
  const deck = deckWithout(known);
  const k = 5 - view.board.length;
  const out = [];
  let guard = 0;
  while (out.length < N && guard < N * 50) {
    guard++;
    const used = new Set(known);
    const vh = [];
    let ok = true;
    for (const l of lists) {
      if (l.tot <= 0) { ok = false; break; }
      const x = rng.float() * l.tot;
      let lo = 0, hi = l.cum.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (l.cum[m] > x) hi = m; else lo = m + 1; }
      const c = l.combos[lo];
      if (used.has(c.a) || used.has(c.b)) { ok = false; break; }
      used.add(c.a); used.add(c.b);
      vh.push(c);
    }
    if (!ok) continue;
    const run = [];
    while (run.length < k) { const c = deck[rng.int(deck.length)]; if (!used.has(c)) { used.add(c); run.push(c); } }
    const full = [...view.board, ...run];
    const heroScore = evaluate([...view.hole, ...full]);
    const vScores = vh.map((c) => evaluate([c.a, c.b, ...full]));
    out.push({ vh, heroScore, vScores });
  }
  if (out.length) { out.diag = { method: 'rejection', accepted: out.length, target: N, relaxed: [] }; return out; }
  // Rückfall (0.5.0, H0a): Zurückweisung fand keine verträgliche Kombination. Sequentielle Importance-Stichprobe mit
  // Resampling (SIR) – exakt im Grenzwert, auch bei stark überlappenden Ranges. Ist die gemeinsame Lage selbst damit
  // unmöglich (Range eines Gegners durch bekannte Karten oder andere Ranges vollständig ausgeschlossen), wird nur die Range
  // der betroffenen Gegner auf „alle verbleibenden Hände“ gelockert und das in diag.relaxed ausdrücklich gemeldet.
  return sampleSir(view, villains, ranges, N, rng, known, k);
}

/** SIR-Rückfall für sample(); wirft SamplingError nur, wenn auch gelockerte Ranges keine Lage zulassen. */
function sampleSir(view, villains, ranges, N, rng, known, k) {
  const knownSet = new Set(known);
  const relaxed = new Set();
  const M = Math.max(200, 4 * N);
  for (let round = 0; round <= villains.length; round++) {
    const lists = villains.map((v) => (relaxed.has(v.seat) ? Range.all() : ranges[v.seat]).combos(known));
    const draws = [], weights = [];
    const deadEnds = new Array(villains.length).fill(0);
    let total = 0;
    for (let m = 0; m < M; m++) {
      const used = new Set(knownSet);
      const vh = [];
      let wgt = 1;
      for (let i = 0; i < lists.length; i++) {
        let tot = 0;
        for (const c of lists[i]) if (!used.has(c.a) && !used.has(c.b)) tot += c.w;
        if (tot <= 0) { wgt = 0; deadEnds[i]++; break; }
        let x = rng.float() * tot, pick = null;
        for (const c of lists[i]) {
          if (used.has(c.a) || used.has(c.b)) continue;
          pick = c; x -= c.w;
          if (x < 0) break;
        }
        used.add(pick.a); used.add(pick.b);
        vh.push(pick);
        wgt *= tot;
      }
      if (wgt > 0) { draws.push(vh); weights.push(wgt); total += wgt; }
    }
    if (total > 0) {
      // systematisches Resampling auf N gleichgewichtete Stichproben, Runout erst danach (gegeben die Hände gleichverteilt)
      const out = [];
      const step = total / N;
      let u = rng.float() * step, acc = 0, j = 0;
      for (let n = 0; n < N; n++) {
        const target = u + n * step;
        while (j < draws.length - 1 && acc + weights[j] <= target) { acc += weights[j]; j++; }
        const vh = draws[j];
        const used = new Set(knownSet);
        for (const c of vh) { used.add(c.a); used.add(c.b); }
        const deck = deckWithout([...used]);
        const run = [];
        while (run.length < k) { const c = deck[rng.int(deck.length)]; if (!used.has(c)) { used.add(c); run.push(c); } }
        const full = [...view.board, ...run];
        out.push({ vh, heroScore: evaluate([...view.hole, ...full]), vScores: vh.map((c) => evaluate([c.a, c.b, ...full])) });
      }
      out.diag = { method: 'sir', accepted: draws.length, proposals: M, target: N, relaxed: [...relaxed] };
      return out;
    }
    // Minimale Lockerung: je Runde genau einen Gegner auf alle verbleibenden Hände setzen – den mit den meisten Sackgassen,
    // bei Gleichstand den mit der kleinsten Range (Gewicht nach Card Removal); so bleibt das Modell der übrigen Gegner erhalten
    let pick = -1;
    villains.forEach((v, i) => {
      if (relaxed.has(v.seat)) return;
      const w = lists[i].reduce((a, c) => a + c.w, 0);
      if (pick < 0 || deadEnds[i] > deadEnds[pick] || (deadEnds[i] === deadEnds[pick] && w < lists[pick].reduce((a, c) => a + c.w, 0))) pick = i;
    });
    if (pick < 0) break;
    relaxed.add(villains[pick].seat);
  }
  throw new SamplingError('Keine gültigen Stichproben, auch nicht mit gelockerten Ranges', { villains: villains.map((v) => v.seat), known });
}

/** Eindeutiger Fehlerstatus der Stichprobenziehung (kein stiller Rückfall auf Check/Fold). */
export class SamplingError extends Error {
  constructor(message, detail) { super(message); this.name = 'SamplingError'; this.code = 'SAMPLING_IMPOSSIBLE'; this.detail = detail; }
}

function share(heroScore, scores) {
  let best = heroScore, cnt = 1;
  for (const s of scores) { if (s > best) return 0; if (s === best) cnt++; }
  return 1 / cnt;
}

/**
 * Auszahlung an den Helden für Endbeiträge aller Spieler (Side-Pot-Abrechnung wie HandState.settle).
 * contrib: [{total, eligible, score}] – Index 0 ist der Held. Rückgabe: {won, returned} (won ohne Rückgabe).
 */
function heroPayout(contrib) {
  // nicht gecallter Überschuss des höchsten Beitrags zurück an diesen Spieler
  let i1 = -1, t1 = -1, t2 = -1;
  for (let i = 0; i < contrib.length; i++) { const t = contrib[i].total; if (t > t1) { t2 = t1; t1 = t; i1 = i; } else if (t > t2) t2 = t; }
  const excess = t2 >= 0 && t1 > t2 ? t1 - t2 : 0;
  const tot = (i) => contrib[i].total - (i === i1 ? excess : 0);
  const levels = [];
  for (let i = 0; i < contrib.length; i++) if (contrib[i].eligible) levels.push(tot(i));
  levels.sort((a, b) => a - b);
  let prev = 0, won = 0, lastWinShare = 0;
  const uniq = [...new Set(levels)];
  for (const lv of uniq) {
    let amount = 0;
    for (let i = 0; i < contrib.length; i++) amount += Math.max(0, Math.min(tot(i), lv) - prev);
    if (amount > 0) {
      let best = -Infinity, cnt = 0, heroIn = false;
      for (let i = 0; i < contrib.length; i++) {
        if (!contrib[i].eligible || tot(i) < lv) continue;
        const sc = contrib[i].score;
        if (sc > best) { best = sc; cnt = 1; heroIn = i === 0; } else if (sc === best) { cnt++; if (i === 0) heroIn = true; }
      }
      lastWinShare = heroIn ? 1 / cnt : 0;
      won += amount * lastWinShare;
    }
    prev = lv;
  }
  // tote Einsätze oberhalb der höchsten Stufe berechtigter Spieler gehen in den letzten Pot
  let rest = 0;
  for (let i = 0; i < contrib.length; i++) rest += Math.max(0, tot(i) - prev);
  won += rest * lastWinShare;
  return { won, returned: i1 === 0 ? excess : 0 };
}

/**
 * Erwartungswert jeder Option unter einer Modellvariante (Chips, relativ zum Folden).
 * Je Stichprobe: Reaktion jedes Gegners (verteidigen oder folden; all-in befindliche Gegner bleiben immer im Pot;
 * Gegner, die den offenen Einsatz noch nicht gebracht haben, entscheiden auch bei Check/Call des Helden), dann
 * Side-Pot-Abrechnung über die Endbeiträge (Prüfrunde 3, S-H1–S-H3, S-M1).
 */
function evaluateOptions(view, L, hero, villains, options, S, paramsBy, vr, R0, ctx) {
  const N = S.length;
  const reraiseOn = ctx.reraise !== false;
  const ip = isInPosition(view);
  const strengthOf = new Map();
  const sOf = (c) => {
    let s = strengthOf.get(c.idx);
    if (s === undefined) { s = view.board.length ? strength(c.a, c.b, view.board) : preflopStrength(c.a, c.b); strengthOf.set(c.idx, s); }
    return s;
  };
  const pot = L.pot;
  const phase = view.street === 0 ? 'pre' : 'post';
  const dead = view.players.filter((p) => p.folded && p.seat !== view.hero).map((p) => p.total);
  const R = (spr) => 1 - (1 - R0) * Math.min(1, Math.max(0, spr));
  const villainAdapted = villains.map((v) => vr !== 'base' && hasProfileParams(paramsBy[v.seat].info));
  // Handlungsreihenfolge der Gegner nach dem Helden (Prüfbefund B-7): bestimmt, wer zuerst re-raisen kann
  const order = villains.map((v, i) => i).sort((i, j) => ((villains[i].seat - view.hero + 10) % 10) - ((villains[j].seat - view.hero + 10) % 10));
  // Regeln für Gegner, die einem Einsatz bis "to" gegenüberstehen (eigener Bet/Raise oder bestehender Einsatz)
  const rulesFor = (to, own) => {
    const sz = Math.max(0, (to - L.currentBet) / Math.max(1, pot));
    const eqVs = own && view.street === 0 && to === L.maxTo ? classEquityVs(heroPerceivedPre(view)) : null;
    const heroStr = own && view.street > 0 ? heroRangeStrengths(view, L) : null;
    const rules = villains.map((v, vi) => {
      const cost = Math.min(to - v.commit, v.stack);
      if (v.stack === 0 || cost <= 0) return { always: true, cost: Math.max(0, cost) };
      const p = paramsBy[v.seat][vr];
      let f0, d, mlUsed = false;
      if (own) {
        f0 = foldParam(view, v, p, L.toCall > 0, ctx.features.preRoles);
        const mlF = ctx.ml && vr !== 'base' ? ctx.ml.predictFold(v, { view, to, size: sz }) : null;
        // ML ersetzt den Punktschätzer; die Grenzen behalten mindestens ±0,10 Unsicherheit (Prüfrunde 3, S-M2)
        if (mlF != null) { mlUsed = true; const off = f0 - foldParam(view, v, paramsBy[v.seat].mean, L.toCall > 0, ctx.features.preRoles); f0 = mlF + (vr === 'lo' ? Math.min(off, -0.1) : vr === 'hi' ? Math.max(off, 0.1) : 0); }
        f0 = Math.min(0.98, Math.max(0.02, f0));
        d = defendShare(f0, sz, phase);
      } else {
        f0 = foldParamExisting(view, v, p);
        d = defendShare(f0, Math.max(0, (L.currentBet - v.commit) / Math.max(1, pot - (L.currentBet - v.commit))), phase);
      }
      const potIfCall = pot + cost + (own ? to - L.commit : 0);
      const sprV = Math.max(0, Math.min(v.stack - cost, hero.stack)) / potIfCall;
      const need = Math.min(0.95, (cost / potIfCall) / (1 - 0.15 * Math.min(1, sprV)));
      const strengths = S.map((x) => sOf(x.vh[vi]));
      // Gegner mit angepassten Parametern (Profil) bzw. ML-Wert: nur dann gilt der adaptive Kalibrator (Prüfbefund B-1)
      const adapted = vr !== 'base' && (mlUsed || villainAdapted[vi]);
      const ids = S.map((x) => x.vh[vi].idx);
      const ties = ctx.features.ties;
      const rule = { cost, theta: quantileThreshold(strengths, 1 - d, ids, ties), need, eqVs, thetaEq: heroStr ? weightedQuantileSorted(heroStr, need) : Infinity, d, adapted, mlUsed };
      // Re-Raise (nur gegen eigene Bets/Raises). Voraussetzungen (Prüfbefunde B-6, B-8): der Held ist nicht all-in und der
      // Gegner kann nach dem Call noch vollständig erhöhen (Mindest-Raise); ein kürzeres All-in gilt als Call.
      const heroAllIn = to >= hero.commit + hero.stack;
      const minInc = Math.max(view.bb, to - L.currentBet);
      if (own && reraiseOn && !heroAllIn && v.stack + v.commit >= to + minInc) {
        const r = Math.min(d, raiseShare(view, v, p, L));
        const raiseTo = Math.min(v.stack + v.commit, Math.max(to + minInc, Math.round(view.street === 0 && countRaises(view) === 0 ? to * 3.2 : to * 3)));
        if (r > 0.001 && raiseTo > to) { rule.thetaR = quantileThreshold(strengths, 1 - r, ids, ties); rule.raiseTo = raiseTo; rule.r = r; }
      }
      return rule;
    });
    // Kalibrierung der Fold-Wahrscheinlichkeit je Gegner (nur eigene Bets/Raises, nur Modellvarianten mit Kalibrator)
    if (own && ctx.foldCalibration) {
      rules.forEach((rule, vi) => {
        if (rule.always) return;
        let nd = 0;
        for (const x of S) if (!defendsRaw(rule, x.vh[vi])) nd++;
        const pRaw = nd / S.length;
        // Kalibrator je Modell und Gegner: adaptiv (mit ML-Schätzung) nur für Gegner, deren Vorhersage tatsächlich angepasst
        // ist; für Gegner ohne Profilanpassung und ohne ML-Wert gilt in allen Varianten der Basis-Kalibrator (B-1).
        const which = !rule.adapted ? 'base' : rule.mlUsed ? 'adaptiveMl' : 'adaptive';
        rule.cal = which;
        const pCal = ctx.foldCalibration.predict(pRaw, calibrationContext(view, villains[vi], to, sz, villains.length, ip), which);
        if (pCal == null || !Number.isFinite(pCal)) return;
        rule.pRaw = pRaw; rule.pCal = Math.min(0.98, Math.max(0.02, pCal));
        rule.score = (c) => (rule.eqVs ? rule.eqVs[COMBO_CLASS[c.idx]] : sOf(c));
        rule.thetaCal = quantileThreshold(S.map((x) => rule.score(x.vh[vi])), rule.pCal, S.map((x) => x.vh[vi].idx), ctx.features.ties);
      });
    }
    return rules;
  };
  const defendsRaw = (r, c) => {
    if (r.always) return true;
    const s0 = sOf(c);
    if (above(s0, c.idx, r.theta)) return true;
    if (r.eqVs) return r.eqVs[COMBO_CLASS[c.idx]] >= r.need;
    return s0 >= r.thetaEq;
  };
  const defends = (r, c) => (r.thetaCal !== undefined ? above(r.score(c), c.idx, r.thetaCal) : defendsRaw(r, c));
  const raises = (r, c) => r.thetaR !== undefined && above(sOf(c), c.idx, r.thetaR);
  // Check/Call: Gegner, die den offenen Einsatz noch bringen müssen, entscheiden; die anderen bleiben im Pot
  const pendingRules = rulesFor(L.currentBet, false).map((r, i) => (villains[i].commit >= L.currentBet ? { always: true, cost: 0 } : r));
  let eqSum = 0, eqSq = 0;
  const res = options.map((opt) => {
    if (opt.type === 'fold') return { opt, ev: 0, se: 0, foldProb: null };
    const own = opt.type === 'bet' || opt.type === 'raise';
    const add = own ? Math.min(opt.to - L.commit, hero.stack) : opt.type === 'call' ? Math.min(L.toCall, hero.stack) : 0;
    const heroTotal = hero.total + add;
    const rules = own ? rulesFor(opt.to, true) : pendingRules;
    let foldAll = 0;
    const isShowdownRef = !own && (opt.type === 'call' || (opt.type === 'check' && L.toCall === 0));
    const g = new Float64Array(N);            // Gewinn je Stichprobe ohne Re-Raise bzw. bei Fold auf den Re-Raise
    const gCall = new Float64Array(N);        // Gewinn je Stichprobe, wenn der Held den Re-Raise callt
    const raised = new Uint8Array(N);
    const vFold = new Float64Array(villains.length), vRaise = new Float64Array(villains.length);
    let nRaised = 0, sumFoldR = 0, sumCallR = 0;
    for (let k = 0; k < N; k++) {
      const x = S[k];
      const contrib = [{ total: heroTotal, eligible: true, score: x.heroScore }];
      let anyIn = false, behindV = 0, inScores = [], raiser = -1;
      const dec = new Int8Array(villains.length); // 0 fold, 1 call, 2 raise
      const pos = new Int8Array(villains.length); // Rang in der Handlungsreihenfolge
      for (let o = 0; o < order.length; o++) {
        const i = order[o], r = rules[i];
        pos[i] = o;
        if (defends(r, x.vh[i])) {
          dec[i] = raises(r, x.vh[i]) && raiser < 0 ? 2 : 1;
          if (dec[i] === 2) { raiser = i; vRaise[i]++; }
        } else { dec[i] = 0; vFold[i]++; }
      }
      if (raiser < 0) {
        for (let i = 0; i < villains.length; i++) {
          const v = villains[i], r = rules[i];
          if (dec[i]) { contrib.push({ total: v.total + r.cost, eligible: true, score: x.vScores[i] }); anyIn = true; inScores.push(x.vScores[i]); behindV = Math.max(behindV, v.stack - r.cost); }
          else contrib.push({ total: v.total, eligible: false, score: 0 });
        }
        for (const t of dead) contrib.push({ total: t, eligible: false, score: 0 });
        const { won, returned } = heroPayout(contrib);
        if (!anyIn) { g[k] = won + returned - add; if (own) foldAll++; }
        else {
          let newPot = 0; for (const c of contrib) newPot += c.total;
          const behind = Math.min(hero.stack - add, behindV);
          g[k] = R(behind / Math.max(1, newPot)) * won + returned - add;
        }
        if (isShowdownRef) { const sh = anyIn ? share(x.heroScore, inScores) : 1; eqSum += sh; eqSq += sh * sh; }
      } else {
        // Re-Raise durch Gegner "raiser": Held foldet (−add) oder callt (Endbeiträge bis raiseTo, andere nur mit Raise-Range)
        raised[k] = 1; nRaised++;
        g[k] = -add;
        const rr = rules[raiser], vR = villains[raiser];
        const extra = Math.min(Math.max(0, rr.raiseTo - opt.to), hero.stack - add);
        const heroT = heroTotal + extra;
        const cc = [{ total: heroT, eligible: true, score: x.heroScore }];
        let behindR = 0;
        // Übrige Gegner (Prüfbefund B-5): Wer vor dem Raiser gecallt hat, hat diesen Call im Pot; gegen den Re-Raise geht weiter,
        // wer all-in ist, oder wessen Hand mindestens so stark ist wie die schwächste Hand der Raise-Range des Raisers
        // (Gleichstände zählen mit, z. B. Board spielt); sonst Fold mit den bereits gebrachten Chips als totem Geld.
        const minR = rr.thetaR.theta;
        for (let i = 0; i < villains.length; i++) {
          const v = villains[i], r = rules[i];
          const paid = dec[i] && pos[i] < pos[raiser] ? r.cost : 0; // vor dem Raiser gecallt
          if (i === raiser) { const t = Math.min(v.total + v.stack, v.total + (rr.raiseTo - v.commit)); cc.push({ total: t, eligible: true, score: x.vScores[i] }); behindR = Math.max(behindR, v.total + v.stack - t); }
          else if (r.always || (paid && r.cost >= v.stack)) cc.push({ total: v.total + r.cost, eligible: true, score: x.vScores[i] }); // all-in bzw. durch den Call all-in
          else if (dec[i] && sOf(x.vh[i]) >= minR) { const t = Math.min(v.total + v.stack, Math.max(v.total + paid, v.total + (rr.raiseTo - v.commit))); cc.push({ total: t, eligible: true, score: x.vScores[i] }); behindR = Math.max(behindR, v.total + v.stack - t); }
          else cc.push({ total: v.total + paid, eligible: false, score: 0 });
        }
        for (const t of dead) cc.push({ total: t, eligible: false, score: 0 });
        const { won, returned } = heroPayout(cc);
        let newPot = 0; for (const c of cc) newPot += c.total;
        const behind = Math.min(hero.stack - add - extra, behindR);
        gCall[k] = R(behind / Math.max(1, newPot)) * won + returned - add - extra;
        sumFoldR += g[k]; sumCallR += gCall[k];
      }
    }
    // Antwort des Helden auf Re-Raises: einmal je Option über alle Re-Raise-Stichproben (rangebasiert)
    const callRaise = nRaised > 0 && sumCallR > sumFoldR;
    let acc = 0, acc2 = 0;
    for (let k = 0; k < N; k++) { const v = raised[k] && callRaise ? gCall[k] : g[k]; acc += v; acc2 += v * v; }
    const out = { opt, ev: acc / N, se: Math.sqrt(Math.max(0, acc2 / N - (acc / N) ** 2) / N), foldProb: own ? foldAll / N : null };
    if (own) {
      out.raiseProb = nRaised / N;
      out.vsRaise = nRaised ? (callRaise ? 'call' : 'fold') : null;
      out.villains = villains.map((v, i) => ({ seat: v.seat, fold: vFold[i] / N, raise: vRaise[i] / N, pRaw: rules[i].pRaw ?? null, pCal: rules[i].pCal ?? null, always: !!rules[i].always, adapted: !!rules[i].adapted, ml: !!rules[i].mlUsed, cal: rules[i].cal ?? null }));
    }
    return out;
  });
  // Angezeigte Equity: gegen die Gegner, die im Check-/Call-Zweig tatsächlich im Pot bleiben
  const ref = res.filter((r) => r.opt.type === 'check' || r.opt.type === 'call').length || 1;
  const n = N * ref;
  res.eqAll = { mean: eqSum / n, se: Math.sqrt(Math.max(0, eqSq / n - (eqSum / n) ** 2) / N) };
  return res;
}

/** Hat das adaptive Modell für diesen Gegner mindestens einen Parameter aus dem Profil (nicht nur Basiswerte)? */
function hasProfileParams(info) {
  if (!info) return false;
  for (const [k, x] of Object.entries(info)) {
    if (k === 'rfi') { for (const y of Object.values(x)) if (y && y.source === 'profil') return true; }
    else if (x && x.source === 'profil') return true;
  }
  return false;
}

const countRaises = (view) => view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;

/**
 * Rolle eines Gegners preflop vor der eigenen Aktion (Prüfbefund B-4): 'last' = letzter Raiser, 'raiser' = früherer Raiser,
 * 'caller' = hat einen Raise gecallt, 'limper' = hat gelimpt (ohne Raise danach gecallt), 'cold' = noch keine freiwillige Aktion.
 */
export function preflopRole(view, v) {
  let last = null;
  for (const a of view.actions) { if (a.st !== 0) break; if (a.type === 'raise') last = a.seat; }
  if (last === v.seat) return 'last';
  const k = preflopLine(view.actions, v.seat, view.positions).kind;
  if (k === 'open' || k === 'iso' || k === 'reraise') return 'raiser';
  if (k === 'call-open' || k === 'call-3bet' || k === 'limp-call') return 'caller';
  if (k === 'limp') return 'limper';
  return 'cold';
}

/** Re-Raise-Anteile ohne Profilkennzahl (Annahmen für Spielgeld-/Simulationsgegner, nicht aus Daten geschätzt). */
export const RERAISE = Object.freeze({
  cold4Bet: 0.015,   // kalter 4-Bet: Anteil ALLER Hände eines Spielers ohne freiwillige Aktion gegen eine 3-Bet
  caller4Bet: 0.03,  // Spieler, der den Open gecallt hat, gegen eine 3-Bet (Anteil seiner Call-Range)
  last5Bet: 0.15,    // letzter Raiser (3-Bettor) gegen eine 4-Bet (Anteil seiner 3-Bet-Range)
  other5Bet: 0.03,   // frühere Raiser oder Caller gegen eine 4-Bet+
  cold5Bet: 0.005,   // ohne freiwillige Aktion gegen eine 4-Bet+
  post3Bet: 0.06,    // postflop: Spieler, der auf dieser Straße schon gesetzt/erhöht hat, gegen einen Raise
  postCold: 0.02,    // postflop: Spieler ohne Einsatz auf dieser Straße gegen einen Raise
});

/**
 * Anteil der aktuellen Range eines Gegners, der gegen den eigenen Bet/Raise re-raist (0.3.0, Modellannahme mit Profilwerten
 * im adaptiven Modell). Preflop je Rolle: gegen Open: 3-Bet-Anteil aller Hände (Limper: Limp-Raise); gegen 3-Bet: Eröffner
 * 4-Bet-Anteil seiner Range (Kennzahl fourBetOpener), Caller und kalte Spieler kleine feste Anteile; gegen 4-Bet+: letzter
 * Raiser 0,15, sonst klein. Postflop: Check-Raise (hat gecheckt), Raise gegen Bet (noch nicht gehandelt), gegen einen
 * eigenen Raise feste Anteile.
 */
function raiseShare(view, v, p, L) {
  if (view.street === 0) {
    const raises = countRaises(view);
    const role = preflopRole(view, v);
    if (raises === 0) return role === 'limper' ? p.limpRaise ?? BASE.limpRaise : p.threeBet;
    if (raises === 1) return role === 'last' ? p.fourBet ?? BASE.fourBet : role === 'cold' ? RERAISE.cold4Bet : RERAISE.caller4Bet;
    return role === 'last' ? RERAISE.last5Bet : role === 'cold' ? RERAISE.cold5Bet : RERAISE.other5Bet;
  }
  const st = view.actions.filter((a) => a.st === view.street);
  const aggressive = st.some((a) => a.type === 'bet' || a.type === 'raise');
  if (aggressive) return st.some((a) => a.seat === v.seat && (a.type === 'bet' || a.type === 'raise')) ? RERAISE.post3Bet : RERAISE.postCold;
  const checked = st.some((a) => a.seat === v.seat && a.type === 'check');
  return checked ? Math.max(0.04, p.checkRaise) : p.raiseVsBet ?? BASE.raiseVsBet;
}

/** Merkmale für die Fold-Kalibrierung (gleiche Definition wie im Sammelwerkzeug tools/calibration/collect.js). */
export function calibrationContext(view, v, to, sz, nVillains, heroIP) {
  const st = view.street;
  return {
    street: ['pre', 'flop', 'turn', 'river'][st],
    size: to >= view.legal.maxTo ? 'allin' : sz < 0.5 ? 's<0.5' : sz < 0.8 ? 's0.5-0.8' : sz < 1.2 ? 's0.8-1.2' : 's>=1.2',
    multi: nVillains >= 2 ? 'multi' : 'hu',
    heroRaise: view.legal.toCall > 0 ? 'raise' : 'bet',
    heroIP: heroIP ? 'ip' : 'oop',
    pre3: st === 0 ? (countRaises(view) === 0 ? 'open' : countRaises(view) === 1 ? '3bet' : '4bet+') : 'post',
  };
}

/** Fold-Rate eines Gegners gegen den bereits bestehenden Einsatz (er muss noch handeln, Held checkt/callt). */
function foldParamExisting(view, v, p) {
  if (view.street === 0) {
    const raises = view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
    if (raises === 0) return 0.6; // gegen Big Blind/Limps: die meisten folden, der Rest limpt mit
    if (raises === 1) return Math.min(0.98, Math.max(0.5, 1 - (p.callOpen + p.threeBet)));
    return 0.9;
  }
  return view.street === 1 ? p.foldToCbetFlop : p.foldToCbetTurn;
}

/**
 * Wahrgenommene Hero-Range aus Sicht der Gegner (Basisparameter, eigene öffentliche Linie inklusive des jetzt
 * geplanten Bets/Raises), als nach Stärke sortierte gewichtete Liste. Gecacht je Entscheidung über das view-Objekt.
 */
const heroRangeCache = new WeakMap();
function heroRangeStrengths(view, L) {
  let out = heroRangeCache.get(view);
  if (out) return out;
  const me = view.players.find((p) => p.seat === view.hero);
  let r = villainRange(view, me, baseParams(), {});
  const kind = L.toCall > 0 ? 'raise' : 'bet';
  r = updateRange(r, view.board, [], kind, kind === 'raise' ? 0.12 : 0.5);
  const items = r.combos(view.board).map((c) => ({ s: strength(c.a, c.b, view.board), w: c.w }));
  items.sort((a, b) => a.s - b.s);
  let tot = 0; for (const x of items) tot += x.w;
  out = { items, tot };
  heroRangeCache.set(view, out);
  return out;
}
let _bp = null;
const baseParams = () => (_bp ||= pickBound(opponentParams(null, 'base'), 'mean'));
function weightedQuantileSorted({ items, tot }, q) {
  if (!items.length || tot <= 0) return Infinity;
  let acc = 0;
  for (const x of items) { acc += x.w; if (acc >= q * tot) return x.s; }
  return items[items.length - 1].s;
}

/**
 * Schwelle so, dass der Anteil f der (gesampelten) Hände darunter liegt – mit exakter Behandlung von Gleichständen
 * (0.3.0, L-39): Hände genau auf der Schwelle zählen nur zum Anteil q dazu (fest je Kombination über TIE_U), sodass der
 * Anteil über der Schwelle im Mittel genau 1 − f beträgt. In 0.2.1 zählten alle gleich starken Hände mit; bei diskreten
 * Stärken (z. B. Flop, Klassen-Equity) war der Verteidigungs- bzw. Raise-Anteil dadurch systematisch zu groß.
 */
function quantileThreshold(values, f, idxs = null, ties = 'exact') {
  const N = values.length;
  if (ties === 'v021') {
    // Verhalten pai-g-0.2.1 (Merkmal ties = 'v021'): alle gleich starken Hände zählen zur oberen Seite (s0 ≥ θ)
    const s = Float64Array.from(values).sort();
    const idx = Math.min(N - 1, Math.max(0, Math.floor(f * N)));
    return { theta: s[idx] + (f >= 0.999 ? 1 : 0), q: 1 };
  }
  const k = Math.max(0, Math.min(N, (1 - f) * N)); // gewünschte Anzahl oberhalb
  if (k >= N) return { theta: -Infinity, q: 1 };
  if (k <= 0) return { theta: Infinity, q: 0 };
  const s = Float64Array.from(values).sort();
  const v = s[Math.max(0, Math.min(N - 1, Math.floor(N - k)))];
  let greater = 0, equal = 0;
  for (let i = 0; i < N; i++) { if (s[i] > v) greater++; else if (s[i] === v) equal++; }
  if (!equal) return { theta: v, q: 0 };
  const need = Math.min(equal, Math.max(0, k - greater));
  if (!idxs) return { theta: v, q: need / equal };
  // Gleichstände je Stichprobe genau aufteilen (0.3.0, Nachtrag zu L-39): Schranke q zwischen den TIE_U-Werten der
  // gleich starken Stichproben so, dass möglichst genau `need` von ihnen oberhalb liegen. Mit q = need/equal wich der
  // realisierte Anteil bei wenigen gleich starken Kombinationen (z. B. KK in einer engen Range) deutlich ab.
  const u = [];
  for (let i = 0; i < N; i++) if (values[i] === v) u.push(TIE_U[idxs[i]]);
  u.sort((a, b) => a - b);
  const m = Math.round(need);
  if (m <= 0) return { theta: v, q: 0 };
  if (m >= u.length) return { theta: v, q: 1 };
  return { theta: v, q: (u[m - 1] + u[m]) / 2 };
}
const TIE_U = Float64Array.from({ length: 1326 }, (_, i) => { const x = Math.sin((i + 1) * 12.9898) * 43758.5453; return x - Math.floor(x); });
/** Liegt die Hand (Wert s0, Kombination idx) im oberen Anteil der Schwelle th? */
const above = (s0, idx, th) => s0 > th.theta || (s0 === th.theta && TIE_U[idx] < th.q);

/** Fold-Rate eines Gegners gegen einen eigenen Einsatz (Modellparameter je Situation). */
/** Fold-Anteile ohne Profilkennzahl gegen eigene 3-Bets/4-Bets je Rolle (Annahmen; Prüfbefund B-4: in 0.2.0/0.3.0-Entwurf
 * verteidigten kalte Spieler mit ≈ 35 % aller Hände gegen eine 3-Bet). */
export const PRE_FOLD = Object.freeze({ cold3: 0.96, caller3: 0.75, limper3: 0.85, cold4: 0.985, caller4: 0.9, raiser4: 0.85 });

function foldParam(view, v, p, facing, roles = true) {
  if (view.street === 0) {
    const raises = view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
    if (raises >= 1 && !roles) return p.foldTo3Bet; // Verhalten pai-g-0.2.1 (Merkmal preRoles = false)
    if (raises >= 1) {
      const role = preflopRole(view, v);
      if (raises === 1) return role === 'last' ? p.foldTo3Bet : role === 'cold' ? PRE_FOLD.cold3 : role === 'limper' ? PRE_FOLD.limper3 : PRE_FOLD.caller3;
      return role === 'last' ? p.foldTo4Bet ?? BASE.foldTo4Bet : role === 'cold' ? PRE_FOLD.cold4 : role === 'raiser' ? PRE_FOLD.raiser4 : PRE_FOLD.caller4;
    }
    if ((v.pos === 'SB' || v.pos === 'BB') && ['CO', 'BTN', 'SB'].includes(view.positions.get(view.hero))) return p.foldToSteal;
    return Math.max(0.5, 1 - (p.callOpen + p.threeBet));
  }
  if (facing) return p.foldToRaise;
  const pre = view.actions.filter((a) => a.st === 0 && a.type === 'raise');
  const heroPFA = pre.length && pre[pre.length - 1].seat === view.hero;
  if (heroPFA && view.street === 1) return p.foldToCbetFlop;
  if (heroPFA && view.street === 2) return p.foldToCbetTurn;
  return p.foldToCbetFlop;
}

function describe(opt, view) {
  const bb = view.bb;
  const fmt = (x) => `${(Math.round((x / bb) * 10) / 10).toString().replace('.', ',')} BB`;
  let label;
  if (opt.type === 'fold') label = 'Fold';
  else if (opt.type === 'check') label = 'Check';
  else if (opt.type === 'call') label = `Call ${fmt(view.legal.toCall)}`;
  else label = `${opt.type === 'bet' ? 'Bet' : 'Raise auf'} ${fmt(opt.to)}${opt.allIn ? ' (All-in)' : ''}`;
  return { type: opt.type, to: opt.to ?? null, label };
}

function summarizeParams(info) {
  const pick = (p) => ({ mean: round3(p.mean), lo: round3(p.lo), hi: round3(p.hi), n: Math.round(p.n || 0), source: p.source });
  return { foldToCbetFlop: pick(info.foldToCbetFlop), cbetFlop: pick(info.cbetFlop), foldTo3Bet: pick(info.foldTo3Bet), foldToSteal: pick(info.foldToSteal), threeBet: pick(info.threeBet), openLimp: pick(info.openLimp) };
}
const round3 = (x) => Math.round(x * 1000) / 1000;

/** Range- und Nut-Vorteil sowie Blocker (nur Erklärung, fließt nicht in den EV ein). */
function explainExtras(view, ranges, villains) {
  if (!view.board.length || !villains.length) return {};
  const v = villains[0];
  const vr = ranges[v.seat];
  const dead = [...view.board];
  const combos = vr.combos(dead);
  let tot = 0, nut = 0;
  for (const c of combos) { tot += c.w; if (strength(c.a, c.b, view.board) >= 0.9) nut += c.w; }
  const without = vr.combos([...dead, ...view.hole]);
  let nutAfter = 0, totAfter = 0;
  for (const c of without) { totAfter += c.w; if (strength(c.a, c.b, view.board) >= 0.9) nutAfter += c.w; }
  const heroS = strength(view.hole[0], view.hole[1], view.board);
  return {
    rangeInfo: {
      villain: v.seat, villainNutShare: tot ? nut / tot : 0, heroStrengthPercentile: heroS,
      blocker: { nutCombosBefore: round2(nut), nutCombosAfter: round2(nutAfter), removedShare: nut ? 1 - nutAfter / nut : 0 },
    },
  };
}

function explain(res, view) {
  const pct = (x) => `${Math.round(x * 100)} %`;
  const lines = [];
  lines.push(`Empfehlung: ${res.best.label}.`);
  lines.push(`Equity gegen die geschätzte Gegner-Range: ${pct(res.equity.value)} (Monte Carlo, ± ${pct(1.96 * res.equity.se)}).`);
  if (res.potOdds) lines.push(`Pot Odds verlangen mindestens ${pct(res.potOdds.breakEven)} Equity.`);
  const top = [...res.options].sort((a, b) => b.evBase - a.evBase).slice(0, 3);
  lines.push(`Erwartungswerte (Basismodell): ${top.map((o) => `${o.label} ${o.evBase >= 0 ? '+' : ''}${o.evBase.toFixed(2).replace('.', ',')} BB`).join(', ')}.`);
  if (res.mode !== 'base') lines.push(res.adaptation.applied ? `Anpassung an den Gegner angewandt: ${res.adaptation.reason}.` : `${res.adaptation.reason}.`);
  if (res.rangeInfo) lines.push(`Starke Hände (oberes Zehntel) in der Gegner-Range: ${pct(res.rangeInfo.villainNutShare)}; deine Karten blocken davon ${pct(res.rangeInfo.blocker.removedShare)}.`);
  lines.push(MODEL_NOTE);
  return { short: `${res.best.label}`, long: lines.join(' ') };
}

export { cardsStr };

/** Nur für Tests (Regression H0a): Stichprobenziehung direkt prüfbar. */
export { sample as _sampleForTest, sampleSir as _sampleSirForTest };
