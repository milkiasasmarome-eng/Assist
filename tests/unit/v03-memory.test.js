// PAI 0.3.0 – Regressionstests Gegnergedächtnis (S7: Relevanz nach Pausen) und gezielte Muster (S8)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eValueBernoulliGreater, lnBetaBinomialKernel, lnBeta } from '../../src/math/statistics.js';
import { newProfile, applyObservation, viewProfile, pauseDiscount, compatibilityWeight, relevanceCounts, DEFAULTS } from '../../src/memory/profile.js';
import { extractHand } from '../../src/memory/extract.js';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { TargetedTracker, opportunities, shiftedNull, correctShare, FAMILY, PREMIUM } from '../../src/patterns/targeted.js';
import { opponentParams } from '../../src/strategy/opponent-model.js';
import { preflopRange } from '../../src/strategy/range-model.js';
import { comboIndex, combosOfClass } from '../../src/core/cards.js';
import { Rng } from '../../src/core/rng.js';

const DAY = 86400000;
const players = (target) => [target, ...['tag', 'tag', 'lag', 'fish', 'nit'].map((type, i) => ({ id: `o${i}`, type }))];
const run = (seed, target, hands, o = {}) => { const p = players(target); return generate({ seed, players: p, hands, fixedTable: p.map((x) => x.id), ...o }).hands.map(publicView); };
function profileOf(hands, key = 'sim/x') {
  const p = newProfile(key, 'sim', key.slice(4));
  for (const h of hands) { const o = [...extractHand(h).values()].find((x) => x.key === key); if (o) applyObservation(p, o, h); }
  return p;
}

test('V3-E1 E-Wert gegen numerische Integration (scipy.integrate.quad)', () => {
  // Referenzwerte: tools/… siehe Lernprotokoll L-38 (scipy 1.18, quad mit epsrel 1e-12)
  const ref = [[5, 5, 0.35, 48.7299637055989], [13, 15, 0.3, 10884.763412576485], [0, 10, 0.2, 0.09090909090909093], [3, 20, 0.15, 0.14103159132398913], [30, 100, 0.25, 0.255283430985079]];
  for (const [k, n, p0, e] of ref) assert.ok(Math.abs(eValueBernoulliGreater(k, n, p0) / e - 1) < 1e-7, `${k}/${n} @ ${p0}`); // betaInc ≈ 1e-9 relativ
  assert.equal(eValueBernoulliGreater(0, 0, 0.3), 1);
});

test('V3-E2 E-Wert: Fehlerrate unter H0 bei fortlaufender Prüfung ≤ α (Simulation, p = p0)', () => {
  // 4.000 Folgen à 200 Fälle, nach JEDEM Fall geprüft; Ville: P(sup E ≥ 20) ≤ 0,05
  let rej = 0;
  const rng = new Rng('v3e2');
  const rnd = () => rng.float();
  for (let r = 0; r < 4000; r++) {
    let k = 0;
    for (let n = 1; n <= 200; n++) { if (rnd() < 0.3) k++; if (eValueBernoulliGreater(k, n, 0.3) >= 20) { rej++; break; } }
  }
  assert.ok(rej / 4000 <= 0.05, `Ablehnungsrate ${rej / 4000}`);
});

test('V3-E3 Beta-Binomial-Kern: Summe über alle x ergibt mit Binomialkoeffizient 1', () => {
  const n = 12, a = 2.5, b = 4;
  let s = 0;
  const lnC = (n, k) => lnBeta(1, 1) - lnBeta(k + 1, n - k + 1) - Math.log(n + 1); // ln C(n,k)
  for (let x = 0; x <= n; x++) s += Math.exp(lnC(n, x) + lnBetaBinomialKernel(x, n, a, b));
  assert.ok(Math.abs(s - 1) < 1e-10, String(s));
});

test('V3-R1 Pausen-Vorwert: dokumentierte Formel, Untergrenze 0,2, streng fallend', () => {
  const exp = { 1: 0.981728, 5: 0.912719, 30: 0.6, 90: 0.3, 365: 0.200174 };
  for (const [d, v] of Object.entries(exp)) assert.ok(Math.abs(pauseDiscount(d * DAY) - v) < 1e-6);
  assert.ok(pauseDiscount(10000 * DAY) >= DEFAULTS.relevanceFloor);
});

test('V3-R2 Ohne längere Pause ist die Relevanz-Sicht identisch mit recent (keine Regression der Strategie)', () => {
  const hs = run('v3r2', { id: 'x', type: 'lag' }, 900); // Sitzungspausen 6 h < 12 h
  const p = profileOf(hs);
  assert.equal(p.epochs.length, 0);
  const v = viewProfile(p).stats;
  for (const k of ['vpip', 'pfr', 'threeBet', 'cbetFlop']) {
    if (!v[k].recent || v[k].recent.rate === null) continue;
    assert.ok(Math.abs(v[k].relevance.rate - v[k].recent.rate) < 1e-12, k);
    assert.ok(Math.abs(v[k].relevance.effN - v[k].recent.effN) < 1e-9, k);
  }
});

test('V3-R3 Verträglichkeit: Posterior-Mittel gegen numerische Integration (scipy.integrate.quad), Monotonie, Randfälle', () => {
  assert.equal(compatibilityWeight(30, 300, 0, 0, 0.3), 0.3);
  assert.equal(compatibilityWeight(0, 0, 5, 10, 0.5), 1);
  // Referenz: python3 (scipy.integrate.quad mit weight='alg', exakter Beta-Prior); Prüfbefund A-1 (0.3.0): die frühere
  // Gitterauswertung lag bei d nahe 1 um ≈ 0,1 zu tief, die damalige Testerwartung war daran angepasst (L-38, korrigiert in L-47).
  const REF = [
    [30, 300, 0, 1e-08, 0.98, 0.9800000000006321],
    [30, 300, 10, 100, 0.98, 0.9816141858357522],
    [90, 300, 27, 90, 0.9908, 0.9914869633834403],
    [30, 300, 14, 60, 0.6, 0.3942100960197581],
    [90, 300, 135, 300, 0.6, 0.1899603538166581],
    [30, 300, 60, 100, 0.98, 0.01651217034785251],
    [100, 400, 25, 100, 0.25, 0.3391206779680709],
    [60, 300, 12, 60, 0.9, 0.9062815543543675],
    [5, 20, 1, 5, 0.5, 0.5367542761216312],
  ];
  for (const [xo, no, xn, nn, d, w] of REF) assert.ok(Math.abs(compatibilityWeight(xo, no, xn, nn, d) - w) < 2e-3, `${[xo, no, xn, nn, d]}: ${compatibilityWeight(xo, no, xn, nn, d)} statt ${w}`);
  // passende Daten ⇒ Gewicht über dem Vorwert; widersprechende ⇒ nahe 0; kein Sprung bei der ersten neuen Beobachtung
  assert.ok(compatibilityWeight(30, 300, 10, 100, 0.98) > 0.98);
  assert.ok(compatibilityWeight(30, 300, 45, 100, 0.98) < 0.1);
  assert.ok(Math.abs(compatibilityWeight(30, 300, 0.1, 1, 0.98) - 0.98) < 0.01);
});

test('V3-R4 Pause löscht nichts: lifetime, firstSeen und gezeigte Hände bleiben; Relevanz sinkt nur im Gewicht', () => {
  const h1 = run('v3r4a', { id: 'x', type: 'nit' }, 300, { startTs: Date.UTC(2026, 0, 1) });
  const h2 = run('v3r4b', { id: 'x', type: 'nit' }, 20, { startTs: h1[h1.length - 1].ts + 365 * DAY });
  const p1 = profileOf(h1), p = profileOf([...h1, ...h2]);
  assert.equal(p.firstSeen, p1.firstSeen);
  assert.ok(p.stats.vpip[1] > p1.stats.vpip[1]);
  assert.ok(p.shown.length >= p1.shown.length);
  assert.equal(p.epochs.length, 1);
  assert.ok(Math.abs(p.epochs[0].prior - pauseDiscount(365 * DAY + (h2[0].ts - h1[h1.length - 1].ts - 365 * DAY))) < 1e-4);
  const at = viewProfile(p1, {}, { now: h2[0].ts });
  assert.ok(Math.abs(at.stats.vpip.relevance.priorWeightOld - pauseDiscount(h2[0].ts - p1.lastSeen)) < 1e-12);
});

test('V3-R5 Gegnermodell nutzt nach Rückkehr mit neuem Verhalten die neue Rate schneller als 0.2.0 (recent)', () => {
  const h1 = run('v3r5a', { id: 'x', type: 'nit' }, 600, { startTs: Date.UTC(2026, 0, 1) });
  const h2 = run('v3r5b', { id: 'x', type: 'maniac' }, 120, { startTs: h1[h1.length - 1].ts + 30 * DAY });
  const p = profileOf([...h1, ...h2]);
  const rel = opponentParams(p, 'adaptive').threeBet.mean;
  const old = { ...p }; delete old.rel;
  const rec = opponentParams(old, 'adaptive').threeBet.mean;
  const newRate = (() => { const q = profileOf(h2); return q.stats.threeBet[0] / q.stats.threeBet[1]; })();
  assert.ok(Math.abs(rel - newRate) < Math.abs(rec - newRate), `${rel} ${rec} ${newRate}`);
});

test('V3-T1 Gezielte Muster: unbekannte Karten zählen nie als Beleg; Oracle wird abgelehnt', () => {
  const hs = run('v3t1', { id: 'x', type: 'fish', params: { limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs'] } } }, 1500, { muckLoser: true });
  const t = new TargetedTracker('sim/x');
  for (const h of hs) t.observe(h);
  const S = t.states.limpPremium;
  const known = S.formation.n + S.confirmation.n + S.monitor.n;
  assert.equal(S.opportunities, known + S.knownNonPremium + S.unknown);
  // ohne aufgedeckte Karten: nur Gelegenheiten, keine Fälle
  const hidden = hs.map((h) => ({ ...h, shown: [] }));
  const t2 = new TargetedTracker('sim/x');
  for (const h of hidden) t2.observe(h);
  assert.equal(t2.states.limpPremium.formation.n, 0);
  assert.equal(t2.states.limpPremium.status, 'beobachtet');
  assert.equal(t2.states.limpPremium.unknown, t2.states.limpPremium.opportunities);
  const raw = generate({ seed: 'v3t1o', players: players({ id: 'x', type: 'tag' }), hands: 1, fixedTable: ['x', 'o0', 'o1', 'o2', 'o3', 'o4'] }).hands[0];
  assert.throws(() => new TargetedTracker('sim/x').observe(raw), /Oracle/);
});

test('V3-T2 Gezielte Muster: Grenzen und Korrektur der Auswahlverzerrung', () => {
  assert.ok(Math.abs(shiftedNull(0.15, 1) - 0.15) < 1e-12);
  assert.ok(shiftedNull(0.15, 2.5) > 0.15);
  // correctShare ist die Umkehrung der Verzerrung
  const pi = 0.55, rho = 1.6, s = (pi * rho) / (pi * rho + 1 - pi);
  assert.ok(Math.abs(correctShare(s, rho) - pi) < 1e-12);
  assert.equal(FAMILY.length, 2);
  assert.deepEqual(PREMIUM, ['AA', 'KK', 'QQ', 'AKs', 'AKo']);
});

test('V3-T3 Gelegenheiten: Limp/Check im ungeöffneten Pot passiv, Raise aggressiv; gegen einen Raise Call = flat', () => {
  // vollständige Handdaten (Prüfung der Raise-Möglichkeit über die Regel-Engine, A-4): Button 0, SB 1, BB 2, UTG 3
  const base = { source: { ns: 'sim' }, game: { sb: 50, bb: 100, ante: 0 }, button: 0, seats: [0, 1, 2, 3].map((s) => ({ seat: s, player: 'xyzu'[s], stack: 10000 })), shown: [{ seat: 0, cards: 'AhAd' }] };
  const blinds = [{ st: 0, seat: 1, type: 'sb', amount: 50, to: 50, allIn: false }, { st: 0, seat: 2, type: 'bb', amount: 100, to: 100, allIn: false }];
  const a = (seat, type, amount, to) => ({ st: 0, seat, type, amount, to, allIn: false });
  assert.deepEqual(opportunities({ ...base, actions: [...blinds, a(3, 'fold', 0, 0), a(0, 'call', 100, 100)] }, 0), [{ pattern: 'limpPremium', passive: 1, cls: 'AA', premium: true }]);
  assert.deepEqual(opportunities({ ...base, actions: [...blinds, a(3, 'fold', 0, 0), a(0, 'raise', 250, 250)] }, 0), [{ pattern: 'limpPremium', passive: 0, cls: 'AA', premium: true }]);
  assert.deepEqual(opportunities({ ...base, actions: [...blinds, a(3, 'raise', 250, 250), a(0, 'call', 250, 250)] }, 0), [{ pattern: 'flatPremium', passive: 1, cls: 'AA', premium: true }]);
  assert.deepEqual(opportunities({ ...base, shown: [], actions: [...blinds, a(3, 'fold', 0, 0), a(0, 'call', 100, 100)] }, 0), [{ pattern: 'limpPremium', passive: 1, cls: null, premium: null }]);
  // unvollständige oder regelwidrige Datensätze liefern keine Gelegenheit (vorsichtig)
  assert.deepEqual(opportunities({ ...base, actions: [...blinds, { st: 0, seat: 0, type: 'call' }] }, 0), []);
});

test('V3-T4 Belastbare Schlussfolgerung erreicht das Range-Modell (Gewicht je Klasse), Hypothese allein nicht', () => {
  const p = { rfi: { UTG: 0.06 }, openLimp: 0.3, threeBet: 0.02, callOpen: 0.3, foldTo3Bet: 0.5 };
  const line = { kind: 'limp', level: 0, pos: 'UTG', limpersBefore: 0, facedSteal: false };
  const w = (r) => Math.min(...combosOfClass('AA').map(([a, b]) => r.w[comboIndex(a, b)]));
  assert.equal(w(preflopRange(line, p, {})), 0);
  assert.ok(Math.abs(w(preflopRange(line, p, { limpPremium: { classes: PREMIUM, classWeights: { AA: 0.7 } } })) - 0.7) < 1e-12);
});

test('V3-R6 relevanceCounts: offene Pause (Sicht jetzt) eröffnet virtuell einen Abschnitt', () => {
  const rel = [0, 0, 30, 100, 10, 1];
  const r0 = relevanceCounts(rel, 10, DEFAULTS, 0), r1 = relevanceCounts(rel, 10, DEFAULTS, 90 * DAY);
  assert.equal(r0.w, null);
  assert.ok(Math.abs(r1.wPrior - 0.3) < 1e-12 && Math.abs(r1.w - 0.3) < 1e-12);
  assert.ok(Math.abs(r1.n - 30) < 1e-9 && Math.abs(r1.x - 9) < 1e-9);
});
