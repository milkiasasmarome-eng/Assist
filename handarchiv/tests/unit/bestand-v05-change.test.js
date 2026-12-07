// PAI 0.5.0 – Musterende/Musterbeginn mit e-CUSUM (docs/MUSTERENDE_KRITERIEN_0.5.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TargetedTracker, TARGETED_CFG, LEGACY_CFG, CHANGE_CFG, FAMILY, cusumState, cusumStep, shiftedNull, selectionBound } from '../../src/patterns/targeted.js';

const KEY = 'sim/x';
const premiumCase = (passive) => ({ pattern: 'limpPremium', passive, cls: 'AA', premium: true });
const toConcluded = (t, S) => { let i = 0; while (S.status !== 'belastbar') t._case(S, premiumCase(1), ++i); return i; };

test('V5-C1 Gültigkeit: E[LR_q] ≤ 1 für jede Rate auf der Nullseite (Ende: p ≥ π0′, Beginn: p ≤ π0′), beide Muster', () => {
  for (const f of FAMILY) {
    const p0 = shiftedNull(f.pi0, selectionBound(f.id).rhoMax);
    const end = cusumState(p0, 'unten'), on = cusumState(p0, 'oben');
    assert.equal(end.q.length, CHANGE_CFG.endFractions.length);
    for (let j = 0; j <= 100; j++) {
      const pe = p0 + ((1 - p0) * j) / 100, po = (p0 * j) / 100;
      for (const q of end.q) { assert.ok(q < p0); assert.ok(pe * (q / p0) + (1 - pe) * ((1 - q) / (1 - p0)) <= 1 + 1e-12); }
      for (const q of on.q) { assert.ok(q > p0); assert.ok(po * (q / p0) + (1 - po) * ((1 - q) / (1 - p0)) <= 1 + 1e-12); }
    }
  }
});

test('V5-C2 Standard ist e-CUSUM (nach bestandenen Kriterien); e-CUSUM-Ende signalisiert nach 33 unpassenden Fällen unabhängig von der Vorgeschichte (im Horizont ohne kumulative Regel)', () => {
  assert.equal(TARGETED_CFG.endDetector, 'ecusum'); assert.equal(TARGETED_CFG.onset, 'kumulativ');
  for (const pre of [0, 300]) {
    const t = new TargetedTracker(KEY), S = t.states.limpPremium;
    let ts = toConcluded(t, S);
    for (let i = 0; i < pre; i++) t._case(S, premiumCase(1), ++ts);
    let k = 0;
    while (S.status === 'belastbar') { t._case(S, premiumCase(0), ++ts); k++; }
    assert.equal(S.status, 'verändert'); assert.equal(k, 33, `Vorgeschichte ${pre}`);
    assert.equal(S.endWatch.signalCase, pre + 33);
    assert.deepEqual(t.conclusions(), {});
    const ev = t.evidence('limpPremium').endWatch;
    assert.ok(ev.controlsStatus && ev.signalAt === ts && Math.abs(ev.lnThreshold - Math.log(4 * 1000 * 40)) < 1e-3);
  }
  // kumulativ (bis 0.4.0): dieselbe Folge ⇒ weiter belastbar (nur berichtender Hinweis)
  const d = new TargetedTracker(KEY, LEGACY_CFG), D = d.states.limpPremium;
  let ts = toConcluded(d, D);
  for (let i = 0; i < 300; i++) d._case(D, premiumCase(1), ++ts);
  for (let i = 0; i < 33; i++) d._case(D, premiumCase(0), ++ts);
  assert.equal(D.status, 'belastbar'); assert.ok(D.endWatch.signalAt !== null);
  assert.equal(d.evidence('limpPremium').endWatch.controlsStatus, false);
});

test('V5-C3 Beginn-Option: Hypothese ohne Verdünnung durch frühere unpassende Fälle; Horizont begrenzt das Ende-Signal', () => {
  const run = (onset) => {
    const t = new TargetedTracker(KEY, { ...TARGETED_CFG, onset }), S = t.states.limpPremium;
    let ts = 0;
    for (let i = 0; i < 200; i++) t._case(S, premiumCase(0), ++ts);
    let k = 0;
    while (S.status === 'beobachtet' && k < 500) { t._case(S, premiumCase(1), ++ts); k++; }
    return k;
  };
  const cum = run('kumulativ'), cus = run('ecusum');
  assert.ok(cus <= 5, `e-CUSUM ${cus}`); assert.ok(cum > 50, `kumulativ ${cum}`);
  const C = cusumState(0.3, 'unten');
  for (let i = 0; i < 10; i++) cusumStep(C, 1);
  assert.equal(C.lnMax < 0, true); // nach passenden Fällen kein Signalvorrat
  cusumStep(C, 0); assert.ok(Math.abs(C.lnMax - Math.log((1 - 0.009) / 0.7)) < 1e-12); // Rücksetzung auf 0, dann ein Schritt
});
// V5-C4 (Strategie-Konfiguration) entfällt: Strategie-Engine ist nicht Teil des Handarchivs.
