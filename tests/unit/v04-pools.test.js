// 0.4.0: Trennung der Validierungsgruppe val04 von allen bisherigen Pools (Entwicklung, Validierung, Test, Studie, ML-Gruppen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POOLS } from '../../tools/strategy-pools.js';
import { POOLS03, LINEUPS03 } from '../../tools/pools-0.3.js';
import { POOLS04, LINEUPS04 } from '../../tools/pools-0.4.js';

const ids = (pool, n) => [...Array(n)].flatMap((_, t) => pool(t).map((p) => p.id));
const sig = (p) => JSON.stringify({ t: p.type || p.family, p: p.params || {}, s: p.shiftTo || null, a: p.shiftAt || null });

test('V4-P0 val04: 30 neue Spieler-IDs, kein Typ-/Parametersatz aus einem bisherigen Pool', () => {
  const old = [ids(POOLS.dev, 1), ids(POOLS.devshift, 1), ids(POOLS.test, 2), ids(POOLS.test2, 2), ...Object.entries(LINEUPS03).map(([k, n]) => ids(POOLS03[k], n))].flat();
  const v = ids(POOLS04.val04, LINEUPS04.val04);
  assert.equal(new Set(v).size, 30);
  for (const id of v) assert.ok(!old.includes(id), id);
  const seen = new Set([...Object.entries(LINEUPS03).flatMap(([k, n]) => [...Array(n)].flatMap((_, t) => POOLS03[k](t).map(sig))), ...[POOLS.dev, POOLS.devshift, POOLS.test, POOLS.test2].flatMap((P) => [0, 1].flatMap((t) => P(t).map(sig)))]);
  for (let t = 0; t < LINEUPS04.val04; t++) for (const p of POOLS04.val04(t)) assert.ok(!seen.has(sig(p)), p.id);
});
