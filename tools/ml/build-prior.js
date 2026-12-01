// Erzeugt src/ml/population-prior.js: Populations-Prior für die Merkmalsglättung (Modul F).
// Quelle: eigene Simulation mit eigenen Spielern (Seed "ml-prior", Präfix "prior"), disjunkt von allen
// Trainings-, Validierungs- und Testspielern. Dadurch hängen Merkmale einer Zeile nicht von späteren Händen ab.
// Aufruf: node tools/ml/build-prior.js [--check]   (--check: nur vergleichen, nichts schreiben)

import { writeFileSync, readFileSync } from 'node:fs';
import { generate } from '../../src/sim/generate.js';
import { extractHand } from '../../src/memory/extract.js';
import { publicView } from '../../src/data/hand.js';
import { situationOf } from '../../src/patterns/miner.js';
import { makeStrategyPool } from '../../src/ml/dataset.js';
import { TRACKED_STATS } from '../../src/ml/profile-stats.js';
import { legalMask } from '../../src/ml/features.js';
import { ACTION_INDEX, K, num, hashJSON } from '../../src/ml/util.js';

export const PRIOR_CONFIG = { seed: 'ml-prior', prefix: 'prior', perType: 4, hands: 3000, tableSize: 6 };

export function computePrior(cfg = PRIOR_CONFIG) {
  const players = makeStrategyPool({ seed: cfg.seed, prefix: cfg.prefix, perType: cfg.perType });
  const stats = Object.fromEntries(TRACKED_STATS.map((k) => [k, [0, 0]]));
  const sit = {};
  const res = generate({ seed: cfg.seed, players, hands: cfg.hands, tableSize: cfg.tableSize, ns: 'prior', onHand: (h) => {
    for (const o of extractHand(publicView(h)).values()) {
      for (const k of TRACKED_STATS) if (o.stats[k]) { stats[k][0] += o.stats[k][0]; stats[k][1] += o.stats[k][1]; }
      for (const e of o.events) {
        const s = situationOf(e);
        const m = legalMask(e);
        const c = sit[s] || (sit[s] = { mask: m, c: [0, 0, 0, 0, 0] });
        c.c[ACTION_INDEX[e.action]]++;
      }
    }
  } });
  if (res.stats.violations || res.stats.chipErrors) throw new Error('Simulation fehlerhaft');
  const out = { stats: {}, sit: {}, counts: {} };
  for (const k of TRACKED_STATS) { const [x, n] = stats[k]; out.stats[k] = num(Math.min(0.99, Math.max(0.01, n ? x / n : 0.5)), 6); }
  for (const s of Object.keys(sit).sort()) {
    const { mask, c } = sit[s];
    let tot = 0;
    for (let k = 0; k < K; k++) if (mask & (1 << k)) tot += c[k] + 1;
    out.sit[s] = c.map((v, k) => (mask & (1 << k) ? num((v + 1) / tot, 6) : 0));
    out.counts[s] = c;
  }
  out.meta = { source: 'Simulation', seed: cfg.seed, players: players.length, hands: cfg.hands, generator: 'tools/ml/build-prior.js', smoothing: 'Dirichlet(1) je legaler Aktion' };
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const prior = computePrior();
  const hash = await hashJSON(prior);
  prior.meta.hash = hash;
  const file = new URL('../../src/ml/population-prior.js', import.meta.url);
  const text = `// Automatisch erzeugt von tools/ml/build-prior.js – nicht von Hand ändern.\n// Populations-Prior aus einer eigenen Simulation (Seed ${PRIOR_CONFIG.seed}, ${PRIOR_CONFIG.hands} Hände, eigene Spieler).\nexport const POPULATION_PRIOR = ${JSON.stringify(prior, null, 1)};\n`;
  if (process.argv.includes('--check')) {
    const cur = readFileSync(file, 'utf8');
    console.log(cur === text ? 'Prior aktuell' : 'Prior weicht ab');
    process.exit(cur === text ? 0 : 1);
  }
  writeFileSync(file, text);
  console.log(`geschrieben: src/ml/population-prior.js (${Object.keys(prior.sit).length} Situationen, Hash ${hash.slice(0, 12)})`);
}
