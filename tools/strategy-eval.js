// Strategische Validierung (Arbeitspaket 10): Varianten von PAI und Referenzstrategien in der eigenen
// Spielgeldsimulation, mit "Duplicate"-Seeds (gleiche Karten und gleiche Gegner-Zufallsströme für alle
// Varianten) und gepaarten Vergleichen über Blöcke. Oracle-Karten werden NUR nachträglich für die
// Fehlerrate am River verwendet, nie während einer Entscheidung.
//
// Aufruf: node tools/strategy-eval.js <pool> <händeJeTisch> <tische> <varianten,kommagetrennt> [ausgabe.json]
// Varianten: tag (Simulator-Referenzbot), pai-base, pai-adaptive, pai-robust, pai-robust-ml, pai-010 (Limp-Modell 0.1.0 + tag)

import { writeFileSync } from 'node:fs';
import { generate } from '../src/sim/generate.js';
import { PaiAgent } from '../src/strategy/agent.js';
import { ParamAgent, makeParams } from '../src/sim/players.js';
import { evaluate } from '../src/math/evaluator.js';
import { parseCards, cardsStr } from '../src/core/cards.js';
import { Rng } from '../src/core/rng.js';
import { evaluateVsLimp, baseLimpRange } from '../src/strategy/vslimp.js';
import { POOLS } from './strategy-pools.js';
import { normalQuantile } from '../src/math/statistics.js';

const [poolName = 'dev', handsArg = '2000', tablesArg = '3', variantsArg = 'tag,pai-base,pai-robust', outFile] = process.argv.slice(2);
const HANDS = Number(handsArg), TABLES = Number(tablesArg), VARIANTS = variantsArg.split(',');
const BLOCK = 250;
const SAMPLES = Number(process.env.PAI_SAMPLES || 600);

/**
 * "pai-010": Funktionsumfang von PAI 0.1.0 als Spieler. 0.1.0 enthielt keine vollständige Strategie, nur das
 * Limp-Modell (vslimp.js, Basisvariante). Gegen genau einen Open-Limper (kein Raise, Held nicht in den Blinds)
 * entscheidet das 0.1.0-Modell zwischen Fold, Overlimp und Iso-Raise auf 4,5 BB; sonst spielt der Referenzbot (tag).
 */
class Pai010Agent {
  constructor(rng) { this.tag = new ParamAgent(makeParams('tag'), rng); this.decisions = 0; this.invalid = 0; this.ms = []; this.adapted = 0; this.log = []; }
  act(v) {
    if (v.street === 0) {
      const vol = v.actions.filter((a) => a.st === 0 && !['sb', 'bb', 'ante'].includes(a.type));
      const pos = v.positions.get(v.seat);
      const limps = vol.filter((a) => a.type === 'call');
      if (!vol.some((a) => a.type === 'raise') && limps.length === 1 && !['SB', 'BB'].includes(pos) && v.legal.canRaise) {
        this.decisions++;
        const t0 = performance.now();
        const eff = Math.min(v.legal.maxTo, ...v.players.filter((p) => !p.folded && p.seat !== v.seat).map((p) => p.stack + p.commit)) / v.bb;
        const r = evaluateVsLimp({ hero: cardsStr(v.hole), range: baseLimpRange(0.15, 0.1), effBB: eff, sims: 3000, seed: v.ts });
        this.ms.push(performance.now() - t0);
        if (r.best === 'fold') return v.legal.canCheck ? { type: 'check' } : { type: 'fold' };
        if (r.best === 'call') return { type: 'call' };
        return { type: 'raise', to: Math.max(v.legal.minTo, Math.min(v.legal.maxTo, Math.round(4.5 * v.bb))) };
      }
    }
    return this.tag.act(v);
  }
  observe() {}
}

let mlInfo = null;
async function makeHero(variant, seed) {
  if (variant === 'tag') return { agent: null, type: 'tag' };
  if (variant === 'pai-010') return { agent: 'pai-010' };
  if (variant.startsWith('pai-')) {
    const mode = variant.includes('robust') ? 'robust' : variant.includes('adaptive') ? 'adaptive' : 'base';
    let ml = null;
    if (variant.endsWith('-ml')) {
      const mod = await import('../src/strategy/ml-bridge.js');
      ml = await mod.createMlFold();
      if (ml.source !== 'active') throw new Error(`ML-Modell nicht geladen (${ml.version}, ${ml.loadError || ml.reason})`);
      mlInfo = { version: ml.version, source: ml.source };
    }
    return { agent: new PaiAgent({ mode, selfId: 'hero', samples: SAMPLES, seed, log: true, ml }) };
  }
  throw new Error(`Unbekannte Variante ${variant}`);
}

function riverErrors(hand, log, heroSeat) {
  // Fehler am River: gegen die tatsächlichen Karten der noch aktiven Gegner (nur nachträglich!)
  let decisions = 0, errors = 0;
  for (const d of log) {
    if (d.street !== 3 || !d.toCall || d.ts !== hand.ts || !(d.action === 'call' || d.action === 'fold')) continue; // nur Call/Fold-Entscheidungen
    const board = parseCards(hand.board);
    if (board.length !== 5) continue;
    const hs = evaluate([...parseCards(hand.oracle.holes[heroSeat]), ...board]);
    const vs = d.live.map((s) => evaluate([...parseCards(hand.oracle.holes[s]), ...board]));
    const best = Math.max(hs, ...vs);
    const share = hs < best ? 0 : 1 / (1 + vs.filter((v) => v === best).length);
    const evCall = share * (d.pot + d.toCall) - d.toCall;
    decisions++;
    if ((d.action === 'fold' && evCall > 0) || (d.action === 'call' && evCall < 0)) errors++;
  }
  return { decisions, errors };
}

/** Kalibrierung: vorhergesagte Wahrscheinlichkeit "alle Gegner folden" bei eigenen Bets/Raises gegen das Ergebnis. */
function foldOutcomes(hand, log, heroSeat) {
  const out = [];
  for (const d of log) {
    if (d.ts !== hand.ts || d.foldProb == null || !(d.action === 'bet' || d.action === 'raise')) continue;
    const a = hand.actions[d.idx];
    if (!a || a.seat !== heroSeat || (a.type !== 'bet' && a.type !== 'raise')) continue;
    let allFold = true;
    for (let k = d.idx + 1; k < hand.actions.length; k++) {
      const b = hand.actions[k];
      if (b.st !== a.st || b.seat === heroSeat) break;
      if (b.type !== 'fold') { allFold = false; break; }
    }
    out.push([d.foldProb, allFold ? 1 : 0]);
  }
  return out;
}

function calibration(pairs) {
  if (!pairs.length) return null;
  let brier = 0, sp = 0, so = 0;
  const bins = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (const [p, o] of pairs) { brier += (p - o) ** 2; sp += p; so += o; const b = bins[Math.min(9, Math.floor(p * 10))]; b[0]++; b[1] += p; b[2] += o; }
  return { n: pairs.length, brier: +(brier / pairs.length).toFixed(4), meanPredicted: +(sp / pairs.length).toFixed(4), observed: +(so / pairs.length).toFixed(4),
    bins: bins.map((b, i) => ({ bin: `${i / 10}-${(i + 1) / 10}`, n: b[0], predicted: b[0] ? +(b[1] / b[0]).toFixed(3) : null, observed: b[0] ? +(b[2] / b[0]).toFixed(3) : null })) };
}

async function runVariant(variant, pool) {
  const folds = [];
  const perHand = [], perTable = [];
  const tech = { decisions: 0, invalid: 0, violations: 0, chipErrors: 0, ms: [], adapted: 0 };
  const river = { decisions: 0, errors: 0 };
  for (let t = 0; t < TABLES; t++) {
    const seed = `${poolName}-${t}`;
    const hero = await makeHero(variant, seed);
    const opps = pool(t);
    let heroSpec;
    if (hero.agent === 'pai-010') { const a = new Pai010Agent(null); hero.agent = a; heroSpec = { id: 'hero', agent: (rs) => { a.tag.rng = rs; return a; } }; }
    else heroSpec = hero.agent ? { id: 'hero', agent: () => hero.agent } : { id: 'hero', type: 'tag' };
    const tableStart = perHand.length;
    const players = [heroSpec, ...opps];
    let heroSeat = null;
    const r = generate({ seed, players, hands: HANDS, fixedTable: players.map((p) => p.id), onHand: (h) => {
      const s = h.seats.find((x) => x.player === 'hero');
      heroSeat = s.seat;
      if (hero.agent) {
        const rv = riverErrors(h, hero.agent.log, s.seat);
        folds.push(...foldOutcomes(h, hero.agent.log, s.seat));
        river.decisions += rv.decisions; river.errors += rv.errors;
        hero.agent.log.length = 0;
        hero.agent.observe(h);
      }
      const paid = h.actions.filter((a) => a.seat === s.seat).reduce((x, a) => x + a.amount, 0);
      perHand.push(((h.result.collected[s.seat] || 0) - paid) / h.game.bb);
    } });
    perTable.push({ table: t, opponents: opps.map((o) => o.id).join(','), ...stats(perHand.slice(tableStart)) });
    tech.violations += r.stats.violations; tech.chipErrors += r.stats.chipErrors;
    if (hero.agent) {
      tech.decisions += hero.agent.decisions; tech.invalid += hero.agent.invalid; tech.adapted += hero.agent.adapted;
      tech.ms.push(...hero.agent.ms);
    }
  }
  return { perHand, perTable, tech, river, folds };
}

function stats(xs) {
  const n = xs.length, m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
  // Blockmittel (Batch Means) gegen Abhängigkeiten innerhalb einer Sitzung
  const blocks = [];
  for (let i = 0; i + BLOCK <= n; i += BLOCK) blocks.push(xs.slice(i, i + BLOCK).reduce((a, b) => a + b, 0) / BLOCK);
  const bm = blocks.reduce((a, b) => a + b, 0) / blocks.length;
  const bsd = Math.sqrt(blocks.reduce((a, b) => a + (b - bm) ** 2, 0) / Math.max(1, blocks.length - 1));
  const z = normalQuantile(0.975);
  const se = bsd / Math.sqrt(blocks.length);
  return { hands: n, bb100: m * 100, sdPerHand: sd, blocks: blocks.length, ci95: [(bm - z * se) * 100, (bm + z * se) * 100] };
}

function paired(a, b) {
  const n = Math.min(a.length, b.length);
  const d = [];
  for (let i = 0; i + BLOCK <= n; i += BLOCK) {
    let s = 0; for (let j = i; j < i + BLOCK; j++) s += a[j] - b[j];
    d.push(s / BLOCK);
  }
  const m = d.reduce((x, y) => x + y, 0) / d.length;
  const sd = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, d.length - 1));
  const z = normalQuantile(0.975), se = sd / Math.sqrt(d.length);
  return { blocks: d.length, diffBb100: m * 100, ci95: [(m - z * se) * 100, (m + z * se) * 100] };
}

const pool = POOLS[poolName];
if (!pool) throw new Error(`Unbekannter Pool ${poolName}`);
const t0 = Date.now();
const out = { pool: poolName, handsPerTable: HANDS, tables: TABLES, block: BLOCK, samples: SAMPLES, date: new Date().toISOString(), variants: {}, paired: {} };
const raw = {};
for (const v of VARIANTS) {
  const tv = Date.now();
  const r = await runVariant(v, pool);
  raw[v] = r.perHand;
  const ms = [...r.tech.ms].sort((a, b) => a - b);
  out.variants[v] = {
    ...stats(r.perHand),
    technical: { decisions: r.tech.decisions, invalidDecisions: r.tech.invalid, illegalActionAttempts: r.tech.violations, chipErrors: r.tech.chipErrors, adaptedDecisions: r.tech.adapted,
      decisionMs: ms.length ? { median: +ms[Math.floor(ms.length / 2)].toFixed(2), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(2), max: +ms[ms.length - 1].toFixed(1) } : null },
    riverCallFold: r.river.decisions ? { decisions: r.river.decisions, errors: r.river.errors, errorRate: +(r.river.errors / r.river.decisions).toFixed(4) } : null,
    foldCalibration: calibration(r.folds),
    ml: v.endsWith('-ml') ? mlInfo : null,
    engine: v.startsWith('pai-') && v !== 'pai-010' ? (await import('../src/strategy/engine.js')).ENGINE_VERSION : null,
    perTable: r.perTable.map((x) => ({ table: x.table, opponents: x.opponents, bb100: +x.bb100.toFixed(2), ci95: x.ci95.map((y) => +y.toFixed(2)) })),
    seconds: +((Date.now() - tv) / 1000).toFixed(1),
  };
  process.stderr.write(`${v}: ${JSON.stringify(out.variants[v]).slice(0, 300)}\n`);
}
const ref = VARIANTS[0];
for (const v of VARIANTS.slice(1)) out.paired[`${v} − ${ref}`] = paired(raw[v], raw[ref]);
if (VARIANTS.includes('pai-robust') && VARIANTS.includes('pai-base')) out.paired['pai-robust − pai-base'] = paired(raw['pai-robust'], raw['pai-base']);
if (VARIANTS.includes('pai-adaptive') && VARIANTS.includes('pai-base')) out.paired['pai-adaptive − pai-base'] = paired(raw['pai-adaptive'], raw['pai-base']);
if (VARIANTS.includes('pai-robust-ml') && VARIANTS.includes('pai-robust')) out.paired['pai-robust-ml − pai-robust'] = paired(raw['pai-robust-ml'], raw['pai-robust']);
// K5 und K7 (Prüfrunde 3: fehlten in der Ausgabe)
if (VARIANTS.includes('pai-robust') && VARIANTS.includes('pai-adaptive')) out.paired['pai-robust − pai-adaptive'] = paired(raw['pai-robust'], raw['pai-adaptive']);
if (VARIANTS.includes('pai-robust') && VARIANTS.includes('pai-010')) out.paired['pai-robust − pai-010'] = paired(raw['pai-robust'], raw['pai-010']);
out.seconds = +((Date.now() - t0) / 1000).toFixed(1);
const json = JSON.stringify(out, null, 1);
if (outFile) writeFileSync(outFile, json);
// Rohwerte je Hand (für das Zusammenführen paralleler Läufe mit tools/strategy-merge.js)
if (outFile) writeFileSync(outFile.replace(/\.json$/, '') + '.raw.json', JSON.stringify(raw));
console.log(json);
