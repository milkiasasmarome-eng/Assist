// Modul J – Austauschformat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDecisionRecord, validateDecisionRecord } from '../../src/benchmark/format.js';
import { evaluateVsLimp, baseLimpRange } from '../../src/strategy/vslimp.js';

test('J1: Entscheidungsdatensatz besteht die Formatprüfung, Manipulation und Oracle-Leck werden erkannt', async () => {
  const t0 = performance.now();
  const r = evaluateVsLimp({ hero: '5h5d', range: baseLimpRange(0.1, 0.25), effBB: 100, sims: 5000 });
  const rec = await makeDecisionRecord({
    handId: 'sim:x-1', decisionId: 'sim:x-1#4', ts: Date.UTC(2026, 10, 26),
    state: { street: 0, pot: 250, toCall: 100, board: [], actions: ['UTG call'] },
    available: { heroCards: '5h5d', shownCards: [], profiles: ['sim/ref'] },
    profiles: [{ key: 'sim/ref', hands: 140, lastSeen: 0, statsUsed: { openLimp: [119, 220] } }],
    alternatives: r.options.map((o) => ({ ...o, method: r.method })), recommendation: r.best,
    uncertainty: { robust: r.robust }, computeMs: performance.now() - t0,
    reference: { villainCards: 'AhAd' },
  });
  assert.equal(rec.format, 'pai.benchmark/1');
  assert.deepEqual(await validateDecisionRecord(rec), { ok: true, errors: [] });
  const bad = structuredClone(rec); bad.alternatives[0].ev += 1;
  assert.match((await validateDecisionRecord(bad)).errors.join(), /Prüfsumme/);
  const leak = structuredClone(rec); leak.available.oracle = { holes: {} };
  assert.match((await validateDecisionRecord(leak)).errors.join(), /Oracle/);
});
