// PAI 0.4.0 – Arbeitspaket 7: Gegnergedächtnis weiter validieren (seltenes Muster „limpt Premium-Hände“).
// Ausschluss-Status („ausgeschlossen“ vs. „unzureichende Daten“, rein berichtend), unverändertes Verhalten gegenüber 0.3.0,
// exakte Rechnung der Teststärke, Aufdeckregeln, Pausen. Bericht: docs/GEDAECHTNIS_BERICHT_0.4.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { TargetedTracker, EXCLUSION, FAMILY, PREMIUM, TARGETED_CFG, LEGACY_CFG, exclusionUpper, shiftedNull, correctShare } from '../../src/patterns/targeted.js';
import { TargetedTracker as Tracker030 } from '../fixtures/targeted-0.3.0.js';
import { lnEValueBernoulliGreater } from '../../src/math/statistics.js';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { canonical } from '../../src/core/hash.js';
import { Rng } from '../../src/core/rng.js';
import { GOLDEN_CONFIGS, goldenHands, fingerprint, legacyView, sameStep, winnersOnly, playersOf, firstPassage, detectionCdf, exclusionCurves, LINEUP_T } from '../../tools/memory-power-04.js';

const KEY = 'sim/x';
const LN40 = Math.log(FAMILY.length / TARGETED_CFG.alpha);
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const premiumCase = (passive, cls = 'AA') => ({ pattern: 'limpPremium', passive, cls, premium: true });

test('V4-M1a Eingefrorene Kopie 0.3.0 ist bis auf die Importpfade das Original (SHA-256 aus Commit 0ceda36)', () => {
  let s = read('../fixtures/targeted-0.3.0.js').split('\n').slice(4).join('\n');
  for (const [a, b] of [['../../src/core/cards.js', '../core/cards.js'], ['../../src/math/statistics.js', '../math/statistics.js'], ['../../src/data/hand.js', '../data/hand.js'], ['../../src/patterns/data/selection.js', './data/selection.js']]) s = s.replace(`'${a}'`, `'${b}'`);
  assert.equal(createHash('sha256').update(s).digest('hex'), 'c020114a71645d14527b513befd725b4cab80a6582a39cabe345be8c898171b0');
});

test('V4-M1b Verhalten unverändert: Fingerabdrücke 0.3.0 (vor der Änderung erzeugt) und Vergleich nach JEDER Hand mit 0.3.0', () => {
  const golden = JSON.parse(read('../fixtures/targeted-golden-0.3.0.json'));
  assert.equal(golden.configs.length, GOLDEN_CONFIGS.length);
  const statuses = new Set();
  for (const [i, c] of GOLDEN_CONFIGS.entries()) {
    const hands = goldenHands(c);
    // (1) Fingerabdruck der Sicht 0.3.0 mit dem Code 0.4.0 = Fingerabdruck, den der Code 0.3.0 erzeugt hat
    const fp = fingerprint(hands, class extends TargetedTracker { constructor(k) { super(k, LEGACY_CFG); } }); // 0.5.0: Vergleich mit 0.3.0 im kumulativen Modus
    assert.equal(fp.sha256, golden.configs[i].sha256, c.name);
    // (2) Tracker 0.4.0 und eingefrorene Kopie 0.3.0 Hand für Hand: Status, ln E, Zeitpunkte, Zähler, conclusions()
    const a = new TargetedTracker(KEY, LEGACY_CFG), b = new Tracker030(KEY);
    for (const h of hands) { a.observe(h); b.observe(h); assert.ok(sameStep(a, b), `${c.name}: Abweichung bei ${h.id}`); }
    assert.equal(canonical(legacyView(a)), canonical(legacyView(b)));
    statuses.add(a.states.limpPremium.status);
  }
  // die Konfigurationen decken belastbar, Hypothese und beobachtet ab (keine leere Prüfung)
  for (const st of ['belastbar', 'Hypothese', 'beobachtet']) assert.ok(statuses.has(st), st);
});

test('V4-M2 ρmin = min(1, kleinste untere 97,5-%-Grenze der Auswahlkalibrierung), abgerundet; Grenze π0″', () => {
  const cal = JSON.parse(read('../results/selection-calibration.json'));
  for (const P of FAMILY) {
    const lows = cal.rows.filter((r) => r.pattern === P.id && r.rho !== null).map((x) => {
      const sp = x.passive[0] / x.passive[1], sa = x.aggressive[0] / x.aggressive[1];
      return Math.exp(Math.log(sp / sa) - 1.96 * Math.sqrt((1 - sp) / (x.passive[1] * sp) + (1 - sa) / (x.aggressive[1] * sa)));
    });
    assert.equal(lows.length, 24);
    const expected = Math.min(1, Math.floor(Math.min(...lows) * 1e4) / 1e4);
    assert.equal(EXCLUSION[P.id].rhoMin, expected, P.id);
  }
  const S = new TargetedTracker(KEY, LEGACY_CFG).states.limpPremium;
  assert.ok(Math.abs(S.exclusionBoundary - 0.15) < 1e-15); // ρmin = 1 ⇒ π0″ = π0
  assert.ok(Math.abs(new TargetedTracker(KEY, LEGACY_CFG).states.flatPremium.exclusionBoundary - shiftedNull(0.35, 0.85)) < 1e-15);
});

test('V4-M3 Obere Grenze: E steigt in q, Entscheidung ⇔ korrigierte Grenze < π0, geschlossene Form bei k = 0', () => {
  for (let n = 1; n <= 120; n += 7) for (let k = 0; k <= n; k += 3) {
    let prev = -Infinity;
    for (let i = 1; i < 200; i++) { const v = lnEValueBernoulliGreater(n - k, n, 1 - i / 200); assert.ok(v >= prev - 1e-9, `${k}/${n}`); prev = v; }
    for (const id of ['limpPremium', 'flatPremium']) {
      const S = new TargetedTracker(KEY, LEGACY_CFG).states[id];
      const excluded = lnEValueBernoulliGreater(n - k, n, 1 - S.exclusionBoundary) >= LN40;
      const u = correctShare(exclusionUpper(k, n, LN40), S.rhoMin);
      if (Math.abs(u - S.pi0) > 1e-9) assert.equal(u < S.pi0, excluded, `${id} ${k}/${n}`);
    }
  }
  // k = 0: E = [1 − (1 − q)^(n+1)] / ((n + 1) q (1 − q)^n) – unabhängig nachgerechnet
  const closed = (n, q) => (1 - (1 - q) ** (n + 1)) / ((n + 1) * q * (1 - q) ** n);
  for (const n of [10, 32, 33, 60]) assert.ok(Math.abs(Math.exp(lnEValueBernoulliGreater(n, n, 0.85)) / closed(n, 0.15) - 1) < 1e-9);
  assert.ok(closed(32, 0.15) < 40 && closed(33, 0.15) >= 40); // ⇒ 33 bekannte Fälle ohne Limp schließen aus
  assert.equal(exclusionUpper(0, 0, LN40), 1);
  assert.equal(exclusionUpper(5, 5, LN40), 1);
});

test('V4-M4 Ausschluss-Status: 33 Fälle ohne Limp ⇒ ausgeschlossen, nicht haftend, bestehender Status unberührt', () => {
  const t = new TargetedTracker(KEY, LEGACY_CFG), S = t.states.limpPremium;
  assert.equal(t.evidenceState('limpPremium'), 'unzureichende Daten');
  assert.equal(t.evidence('limpPremium').upper975, null);
  for (let i = 1; i <= 32; i++) t._case(S, premiumCase(0), i);
  assert.equal(t.evidenceState('limpPremium'), 'unzureichende Daten');
  t._case(S, premiumCase(0), 33);
  assert.equal(t.evidenceState('limpPremium'), 'ausgeschlossen');
  const e = t.evidence('limpPremium');
  assert.ok(e.upper975.corrected < 0.15 && e.exclusion.since === 33 && e.exclusion.firstAt === 33 && e.cases.known === 33);
  // bestehende Stufen unverändert: Formation zählt alle 33 Fälle, Status bleibt „beobachtet“, keine Schlussfolgerung
  assert.equal(S.status, 'beobachtet'); assert.equal(S.formation.n, 33); assert.deepEqual(t.conclusions(), {});
  // nicht haftend: passive Fälle heben den Ausschluss wieder auf
  let i = 34;
  while (t.evidenceState('limpPremium') === 'ausgeschlossen') t._case(S, premiumCase(1), i++);
  assert.ok(i - 34 <= 5, `aufgehoben nach ${i - 34} passiven Fällen`);
  assert.equal(t.evidence('limpPremium').exclusion.since, null); assert.equal(t.evidence('limpPremium').exclusion.firstAt, 33);
  // belastbar ⇒ „vorhanden“; danach Überwachung „verändert“ ⇒ „verändert“ (solange nicht ausgeschlossen)
  const u = new TargetedTracker(KEY, LEGACY_CFG), U = u.states.limpPremium;
  let ts = 1;
  while (U.status !== 'belastbar') u._case(U, premiumCase(1), ts++);
  assert.equal(u.evidenceState('limpPremium'), 'vorhanden');
  while (U.status !== 'verändert') u._case(U, premiumCase(0), ts++);
  assert.equal(u.evidenceState('limpPremium'), U.exclusion.excluded ? 'ausgeschlossen' : 'verändert');
});

test('V4-M5 Exakte Rechnung: dynamische Programmierung = vollständige Aufzählung mit dem Tracker; Ville-Grenzen', () => {
  // Erkennung: alle 2^12 Folgen durch den echten Tracker (Formation E ≥ 10, Bestätigung E ≥ 40), Wahrscheinlichkeit je Folge
  const M = 12, S0 = new TargetedTracker(KEY, LEGACY_CFG).states.limpPremium, p0 = S0.nullShifted;
  for (const s of [0.5, 0.8, 0.95]) {
    const byM = new Float64Array(M + 1);
    for (let mask = 0; mask < 1 << M; mask++) {
      const t = new TargetedTracker(KEY, LEGACY_CFG), S = t.states.limpPremium;
      let pr = 1, hit = null;
      for (let j = 0; j < M; j++) { const x = (mask >> j) & 1; pr *= x ? s : 1 - s; t._case(S, premiumCase(x), j + 1); if (hit === null && S.status === 'belastbar') hit = j + 1; }
      if (hit !== null) for (let m = hit; m <= M; m++) byM[m] += pr;
    }
    const F = detectionCdf(s, M, p0);
    for (let m = 1; m <= M; m++) assert.ok(Math.abs(F[m] - byM[m]) < 1e-12, `s=${s} m=${m}: ${F[m]} vs ${byM[m]}`);
  }
  // Ausschluss: Aufzählung über k (Binomial) gegen die DP, mit einer Testgrenze q0 = 0,5 (bei 0,15 erst ab 33 Fällen)
  const q0 = 0.5, Mx = 14;
  for (const s of [0.05, 0.2]) {
    const { now } = exclusionCurves(s, Mx, q0);
    for (let m = 1; m <= Mx; m++) {
      let a = 0, c = 1;
      for (let k = 0; k <= m; k++) { if (k) c = (c * (m - k + 1)) / k; if (lnEValueBernoulliGreater(m - k, m, 1 - q0) >= LN40) a += c * s ** k * (1 - s) ** (m - k); }
      assert.ok(Math.abs(now[m] - a) < 1e-12, `${s} ${m}`);
    }
  }
  // Ville an der Grenze (Horizont 1.000 Fälle): ≤ 1/400 zweistufig, ≤ 1/40 Bestätigung, ≤ 1/40 Ausschluss
  const F = detectionCdf(p0, 1000, p0);
  assert.ok(F[1000] <= 1 / 400, `zweistufig ${F[1000]}`);
  const conf = firstPassage(p0, 1000, p0, LN40, 'up').reduce((a, b) => a + b, 0);
  assert.ok(conf <= 1 / 40 && conf > 0.001, `Bestätigung ${conf}`);
  const ex = firstPassage(0.15, 1000, 0.15, LN40, 'down').reduce((a, b) => a + b, 0);
  assert.ok(ex <= 1 / 40 && ex > 0.001, `Ausschluss ${ex}`);
});

test('V4-M6 Aufdeckregel „gewinner“ aus allen Showdown-Karten = generate({muckLoser: true}); Spiel identisch', () => {
  const p = playersOf({ target: { id: 'x', type: 'fish', params: { limpStrong: { prob: 0.5, classes: [...PREMIUM] } } }, lineup: LINEUP_T, prefix: 'o' });
  const o = { seed: 'v4m6', players: p, hands: 1500, fixedTable: p.map((x) => x.id) };
  const all = generate(o).hands.map(publicView), muck = generate({ ...o, muckLoser: true }).hands.map(publicView);
  let diffShown = 0, withShowdown = 0;
  for (let i = 0; i < all.length; i++) {
    assert.equal(canonical(all[i].actions), canonical(muck[i].actions));
    assert.equal(canonical(winnersOnly(all[i]).shown), canonical(muck[i].shown), all[i].id);
    if (all[i].shown.length) withShowdown++;
    if (all[i].shown.length !== muck[i].shown.length) diffShown++;
  }
  assert.ok(withShowdown > 100 && diffShown > 50, `${withShowdown} ${diffShown}`); // die Regel wirkt tatsächlich
});

test('V4-M7 Pausen: gezielte Muster sind zeitunabhängig (365 Tage Pause ändern Status, E-Werte und Ausschluss nicht)', () => {
  const c = GOLDEN_CONFIGS[3];
  const hands = goldenHands(c);
  const shifted = hands.map((h, i) => (i >= 2500 ? { ...h, ts: h.ts + 365 * 86400000 } : h));
  const a = new TargetedTracker(KEY, LEGACY_CFG), b = new TargetedTracker(KEY, LEGACY_CFG);
  for (let i = 0; i < hands.length; i++) {
    a.observe(hands[i]); b.observe(shifted[i]);
    for (const id of ['limpPremium', 'flatPremium']) {
      const x = a.states[id], y = b.states[id];
      assert.equal(x.status, y.status); assert.equal(x.formation.lnE, y.formation.lnE); assert.equal(x.confirmation.lnE, y.confirmation.lnE);
      assert.equal(x.exclusion.lnE, y.exclusion.lnE); assert.equal(a.evidenceState(id), b.evidenceState(id));
    }
  }
});

test('V4-M8 Bericht: evidence je Muster, Fallzahlen konsistent mit der Beleglage, keine Karten ⇒ „unzureichende Daten“', () => {
  const p = playersOf({ target: { id: 'x', type: 'tag' }, lineup: LINEUP_T, prefix: 'o' });
  const hs = generate({ seed: 'v4m8', players: p, hands: 2000, fixedTable: p.map((x) => x.id), muckLoser: true }).hands.map(publicView);
  const t = new TargetedTracker(KEY, LEGACY_CFG), none = new TargetedTracker(KEY, LEGACY_CFG);
  for (const h of hs) { t.observe(h); none.observe({ ...h, shown: [] }); }
  for (const r of t.report()) {
    assert.ok(r.evidence && ['vorhanden', 'ausgeschlossen', 'verändert', 'unzureichende Daten', 'widersprüchlich'].includes(r.evidence.state));
    assert.equal(r.evidence.cases.known, r.confirmedShowdowns.premium);
    assert.equal(r.evidence.cases.passive, r.confirmedShowdowns.passive);
    assert.equal(r.evidence.relevanceLimit, FAMILY.find((f) => f.id === r.id).pi0);
    assert.ok(typeof r.evidence.label === 'string' && r.evidence.label.length > 10);
  }
  for (const r of none.report()) { assert.equal(r.evidence.state, 'unzureichende Daten'); assert.equal(r.evidence.upper975, null); assert.equal(r.evidence.cases.known, 0); }
  // Ausschluss-E-Wert unter H0 an der Grenze (Simulation, fortlaufende Prüfung): Rate ≤ 1/40 (geprüfter Generator, L-38)
  const rng = new Rng('v4m8-ville');
  let rej = 0;
  for (let r = 0; r < 3000; r++) { let k = 0; for (let n = 1; n <= 150; n++) { if (rng.float() < 0.15) k++; if (lnEValueBernoulliGreater(n - k, n, 0.85) >= LN40) { rej++; break; } } }
  assert.ok(rej / 3000 <= 1 / 40, `${rej}/3000`);
});
