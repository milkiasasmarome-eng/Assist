// 0.4.0: einseitige p-Werte der t-Verteilung (Nichtunterlegenheit, Holm) gegen scipy.stats.t.sf
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { studentTUpperTail } from '../../src/math/statistics.js';

test('V4-S1 studentTUpperTail = scipy.stats.t.sf (relativ < 1e-9)', () => {
  const ref = [[2.0, 49, 0.025529574128709046], [-1.5, 49, 0.9299846906841822], [0.3, 9, 0.3854953518707624], [3.7, 49, 0.00027284539580128717], [1.0, 7, 0.1753083314101037]];
  for (const [t, df, p] of ref) assert.ok(Math.abs(studentTUpperTail(t, df) / p - 1) < 1e-9, `t=${t} df=${df}: ${studentTUpperTail(t, df)} statt ${p}`);
  assert.equal(studentTUpperTail(0, 10), 0.5);
});
