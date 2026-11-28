// Strategische Messung 0.3.0: EINE Variante je Prozess (L-37), Ergebnisdatei je Variante, gepaarte Auswertung danach
// mit tools/strategy-compare-03.js (Cluster nach Tisch und Besetzung). Duplicate-Seeds wie 0.2.0: Tisch t hat den Seed
// "<pool>-<t>" für alle Varianten. Oracle-Karten nur nachträglich (River-Fehlerrate), nie in einer Entscheidung.
//
// Aufruf: node tools/strategy-eval-03.js <pool> <händeJeTisch> <tische> <variante> <ausgabe.json> [--calib datei.jsonl]
// Varianten:
//   tag                Simulator-Referenzbot
//   pai-010            Funktionsumfang 0.1.0 (Limp-Modell + tag)
//   pai-020            PAI 0.2.0 Standard (robust + ML, Engine pai-g-0.2.1) aus dem Arbeitsbaum des Referenzzweigs
//   pai-base           0.3.0 Basismodell (keine Gegneranpassung)
//   pai-adaptive       0.3.0 adaptiv ohne Robustheitsprüfung
//   pai-robust         0.3.0 adaptiv mit Robustheitsregel 0.2.0
//   pai-robust-ml      wie pai-robust, mit ML-Fold-Schätzung (Modul F)
//   pai-ctx            0.3.0 mit kontextabhängiger Robustheitsentscheidung (Regel 0.3, falls übernommen)
//   pai-ctx-ml         wie pai-ctx, mit ML
//   pai-030            0.3.0 Standard (Konfiguration in src/strategy/config.js)
//   pai-031            Kandidat 0.3.1: wie pai-030 (ctx + ML), zusätzlich Kalibratoren base/adaptive (Kandidatendatei)
//   pai-031-noml       Kandidat 0.3.1 ohne ML (ctx, Kalibratoren base/adaptive)
// Zusätze per Umgebung: PAI_RERAISE=0 (Re-Raise-Modell aus), PAI_CAL=0 (Fold-Kalibrierung aus), PAI_SAMPLES (600)
import { writeFileSync, appendFileSync } from 'node:fs';
import { generate } from '../src/sim/generate.js';
import { ParamAgent, makeParams } from '../src/sim/players.js';
import { evaluate } from '../src/math/evaluator.js';
import { parseCards, cardsStr } from '../src/core/cards.js';
import { evaluateVsLimp, baseLimpRange } from '../src/strategy/vslimp.js';
import { POOLS } from './strategy-pools.js';
import { POOLS03 } from './pools-0.3.js';

const args = process.argv.slice(2);
const [poolName, handsArg, tablesArg, variant, outFile] = args;
const calibIdx = args.indexOf('--calib');
const CALIB = calibIdx >= 0 ? args[calibIdx + 1] : null;
const HANDS = Number(handsArg), TABLES = Number(tablesArg);
// 0.4.0: Tischblöcke (--von N: Tische N … N+TABLES−1). Jeder Tisch hat eigenen Seed, eigenen Helden und eigene ML-Profile, das Ergebnis
// eines Tisches hängt also nicht von anderen Tischen ab; Zusammenführung mit tools/merge-chunks-04.js (prüft Lückenlosigkeit).
const vonIdx = args.indexOf('--von');
const FROM = vonIdx >= 0 ? Number(args[vonIdx + 1]) : 0;
if (!Number.isInteger(FROM) || FROM < 0) throw new Error('--von: ganze Zahl ≥ 0');
const SAMPLES = Number(process.env.PAI_SAMPLES || 600);
const ROOT020 = process.env.PAI_020_ROOT || '/home/claude/pai-0.2.0';
const { POOLS04 } = await import('./pools-0.4.js');
// Abschließende Testgruppe 0.4.0 (getrennt verwaltet, tools/pools-0.4-final.js); nur mit eingefrorenen Varianten verwenden
// Abschließende Testgruppe 0.5.0 (getrennt verwaltet, tools/pools-0.5-final.js); ebenso nur mit eingefrorenen Varianten
const FINAL = poolName === 'test5' ? (await import('./pools-0.4-final.js')).TEST5
  : poolName === 'test6' ? (await import('./pools-0.5-final.js')).TEST6 : null;
const pool = FINAL || POOLS04[poolName] || POOLS03[poolName] || POOLS[poolName];
if (!pool) throw new Error(`Unbekannter Pool ${poolName}`);

class Pai010Agent {
  constructor() { this.tag = new ParamAgent(makeParams('tag'), null); this.decisions = 0; this.invalid = 0; this.ms = []; this.adapted = 0; this.log = []; }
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

let info = {};
async function makeHero(seed) {
  if (variant === 'tag') return null;
  if (variant === 'pai-010') return new Pai010Agent();
  if (variant === 'pai-020') {
    const { PaiAgent } = await import(`${ROOT020}/src/strategy/agent.js`);
    const { createMlFold } = await import(`${ROOT020}/src/strategy/ml-bridge.js`);
    const { ENGINE_VERSION } = await import(`${ROOT020}/src/strategy/engine.js`);
    const ml = await createMlFold();
    if (ml.source !== 'active') throw new Error(`ML 0.2.0 nicht geladen: ${ml.loadError || ml.reason}`);
    info = { engine: ENGINE_VERSION, ml: ml.version, root: ROOT020 };
    return new PaiAgent({ mode: 'robust', selfId: 'hero', samples: SAMPLES, seed, log: true, ml });
  }
  if (variant.startsWith('pai-040') || variant === 'pai-050') { // Standard 0.4.0 und Varianten vollständig aus src/strategy/config.js (eingefroren vor test5)
    const { configVariant } = await import('./variant-spec.js');
    const b = await configVariant(variant, { seed, samples: SAMPLES });
    info = b.info;
    return b.agent;
  }
  if (variant.startsWith('x:')) { // Ablationen/Kandidaten 0.4.0 (tools/variant-spec.js)
    const { buildVariant } = await import('./variant-spec.js');
    const b = await buildVariant(variant, { seed, samples: SAMPLES });
    info = b.info;
    return b.agent;
  }
  const { PaiAgent } = await import('../src/strategy/agent.js');
  const { ENGINE_VERSION } = await import('../src/strategy/engine.js');
  const { STANDARD } = await import('../src/strategy/config.js');
  let mode, ml = null, robustRule = 'v2', useMl = false;
  if (variant === 'pai-030') { const S = (await import('../src/strategy/config.js')).STANDARD_030; mode = S.mode; robustRule = S.robustRule; useMl = S.ml; }
  else if (variant === 'pai-031' || variant === 'pai-031-noml') { mode = 'robust'; robustRule = 'ctx'; useMl = variant === 'pai-031'; }
  else {
    mode = variant.includes('base') ? 'base' : variant.includes('adaptive') ? 'adaptive' : 'robust';
    if (variant.includes('ctx')) robustRule = 'ctx';
    useMl = variant.endsWith('-ml');
  }
  if (useMl) {
    const mod = await import('../src/strategy/ml-bridge.js');
    ml = await mod.createMlFold();
    if (ml.source !== 'active') throw new Error(`ML-Modell nicht geladen (${ml.version}, ${ml.loadError || ml.reason})`);
    if (variant === 'pai-030') { const S = (await import('../src/strategy/config.js')).STANDARD_030; if (ml.version !== S.mlModel || ml.checksum !== S.mlChecksum) throw new Error(`pai-030: ML ${ml.version} statt ${S.mlModel}`); }
  }
  let foldCalibration = null;
  let reraise = process.env.PAI_RERAISE !== '0';
  if (variant === 'pai-030') reraise = true; // Standard 0.3.0 (STANDARD_030 in config.js, eingefroren)
  if (variant === 'pai-030' ? true : process.env.PAI_CAL !== '0') {
    const cal = await import('../src/strategy/calibration.js');
    foldCalibration = cal.activeCalibrator();
  }
  if (variant === 'pai-031' || variant === 'pai-031-noml') { // Kandidat 0.3.1: Kalibratoren base/adaptive zusätzlich (docs/STRATEGIE_VALIDIERUNG_0.3.1.md)
    const cal = await import('../src/strategy/calibration.js');
    const { default: CAND } = await import('../src/strategy/data/fold-calibration-0.3.1-kandidat.js');
    foldCalibration = cal.makeCalibrator(CAND);
  }
  info = { engine: ENGINE_VERSION, mode, robustRule, ml: ml ? ml.version : null, reraise, calibration: foldCalibration ? foldCalibration.version : null };
  return new PaiAgent({ mode, robustRule, selfId: 'hero', samples: SAMPLES, seed, log: true, ml, reraise, foldCalibration });
}

function riverErrors(hand, log, heroSeat) {
  let decisions = 0, errors = 0;
  for (const d of log) {
    if (d.street !== 3 || !d.toCall || d.ts !== hand.ts || !(d.action === 'call' || d.action === 'fold')) continue;
    const board = parseCards(hand.board);
    if (board.length !== 5) continue;
    const hs = evaluate([...parseCards(hand.oracle.holes[heroSeat]), ...board]);
    const vs = d.live.map((s) => evaluate([...parseCards(hand.oracle.holes[s]), ...board]));
    const best = Math.max(hs, ...vs);
    const share = hs < best ? 0 : 1 / (1 + vs.filter((v) => v === best).length);
    decisions++;
    if ((d.action === 'fold' && share * (d.pot + d.toCall) - d.toCall > 0) || (d.action === 'call' && share * (d.pot + d.toCall) - d.toCall < 0)) errors++;
  }
  return { decisions, errors };
}

/** Reaktionen der Gegner auf eigene Bets/Raises: alle folden (Gesamt) und je Gegner (bis zum ersten fremden Raise). */
function reactions(hand, log, heroSeat, table, handNo) {
  const all = [], rows = [];
  for (const d of log) {
    if (d.ts !== hand.ts || !(d.action === 'bet' || d.action === 'raise')) continue;
    const a = hand.actions[d.idx];
    if (!a || a.seat !== heroSeat || (a.type !== 'bet' && a.type !== 'raise')) continue;
    let allFold = true, raisedBy = null;
    const resp = new Map();
    for (let k = d.idx + 1; k < hand.actions.length; k++) {
      const b = hand.actions[k];
      if (b.st !== a.st || b.seat === heroSeat) break;
      if (b.type !== 'fold') allFold = false;
      if (!resp.has(b.seat)) resp.set(b.seat, { type: b.type, censored: raisedBy !== null });
      if (b.type === 'raise' && raisedBy === null) raisedBy = b.seat;
    }
    // 0.5.0 Diagnose (Fold-Überschätzung): zusätzlich Straße, Zahl aktiver Gegner, Einsatz relativ zum Pot, Anpassung, Vorteil
    if (d.foldProb != null) all.push([d.foldProb, allFold ? 1 : 0, d.raiseProb ?? null, raisedBy !== null ? 1 : 0, d.street, d.live ? d.live.length : null, d.pot ? +((a.amount || 0) / d.pot).toFixed(3) : null, d.adapted ? 1 : 0, d.benefit ?? null]);
    if (CALIB && d.reaction) {
      for (const vb of d.reaction.base) {
        if (vb.always) continue;
        const r = resp.get(vb.seat);
        if (!r || r.censored) continue;
        const va = d.reaction.adaptive ? d.reaction.adaptive.find((x) => x.seat === vb.seat) : null;
        const cx = d.reaction.context.find((x) => x.seat === vb.seat);
        rows.push({ pool: poolName, table, hand: handNo, seat: vb.seat, villain: hand.seats.find((s) => s.seat === vb.seat).player, ...cx, seat_: undefined,
          pBase: +vb.fold.toFixed(5), rBase: +vb.raise.toFixed(5), pAdapt: va ? +va.fold.toFixed(5) : null, rAdapt: va ? +va.raise.toFixed(5) : null,
          pRawBase: vb.pRaw, pCalBase: vb.pCal, pRawAdapt: va ? va.pRaw : null, pCalAdapt: va ? va.pCal : null, adapted: !!d.adapted,
          vAdapted: va ? !!va.adapted : false, vMl: va ? !!va.ml : false, calAdapt: va ? va.cal : null,
          y: r.type === 'fold' ? 1 : 0, raise: r.type === 'raise' ? 1 : 0 });
      }
    }
  }
  return { all, rows };
}

const t0 = Date.now();
const perHand = [], perTable = [], folds = [];
const tech = { decisions: 0, invalid: 0, violations: 0, chipErrors: 0, ms: [], adapted: 0 };
const river = { decisions: 0, errors: 0 };
if (CALIB) writeFileSync(CALIB, '');
for (let t = FROM; t < FROM + TABLES; t++) {
  const seed = `${poolName}-${t}`;
  const agent = await makeHero(seed);
  const opps = pool(t);
  const heroSpec = agent ? { id: 'hero', agent: (rs) => { if (agent.tag) agent.tag.rng = rs; return agent; } } : { id: 'hero', type: 'tag' };
  const players = [heroSpec, ...opps];
  const start = perHand.length;
  let handNo = 0, buf = [];
  const r = generate({ seed, players, hands: HANDS, fixedTable: players.map((p) => p.id), onHand: (h) => {
    const s = h.seats.find((x) => x.player === 'hero');
    if (agent) {
      const rv = riverErrors(h, agent.log, s.seat);
      const re = reactions(h, agent.log, s.seat, t, handNo);
      folds.push(...re.all);
      if (CALIB) for (const row of re.rows) buf.push(JSON.stringify(row));
      river.decisions += rv.decisions; river.errors += rv.errors;
      agent.log.length = 0;
      agent.observe(h);
    }
    const paid = h.actions.filter((a) => a.seat === s.seat).reduce((x, a) => x + a.amount, 0);
    perHand.push(((h.result.collected[s.seat] || 0) - paid) / h.game.bb);
    handNo++;
    if (CALIB && buf.length >= 2000) { appendFileSync(CALIB, buf.join('\n') + '\n'); buf = []; }
  } });
  if (CALIB && buf.length) appendFileSync(CALIB, buf.join('\n') + '\n');
  const xs = perHand.slice(start);
  perTable.push({ table: t, lineup: opps.map((o) => o.id).join(','), hands: xs.length, bb100: (xs.reduce((a, b) => a + b, 0) / xs.length) * 100 });
  tech.violations += r.stats.violations; tech.chipErrors += r.stats.chipErrors;
  if (agent) { tech.decisions += agent.decisions; tech.invalid += agent.invalid; tech.adapted += agent.adapted; tech.ms.push(...agent.ms); }
  process.stderr.write(`${variant} ${poolName} Tisch ${t + 1}/${FROM + TABLES}: ${perTable[perTable.length - 1].bb100.toFixed(1)} BB/100 (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
}
const ms = [...tech.ms].sort((a, b) => a - b);
const meanP = folds.length ? folds.reduce((a, x) => a + x[0], 0) / folds.length : null;
const out = {
  tool: 'tools/strategy-eval-03.js', pool: poolName, variant, handsPerTable: HANDS, tables: TABLES, firstTable: FROM, samples: SAMPLES, date: new Date().toISOString(), info,
  hands: perHand.length, bb100: (perHand.reduce((a, b) => a + b, 0) / perHand.length) * 100,
  technical: { decisions: tech.decisions, invalidDecisions: tech.invalid, illegalActionAttempts: tech.violations, chipErrors: tech.chipErrors, adaptedDecisions: tech.adapted,
    decisionMs: ms.length ? { median: +ms[Math.floor(ms.length / 2)].toFixed(2), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(2), max: +ms[ms.length - 1].toFixed(1) } : null },
  riverCallFold: river.decisions ? { decisions: river.decisions, errors: river.errors, errorRate: +(river.errors / river.decisions).toFixed(4) } : null,
  foldAll: folds.length ? { n: folds.length, meanPredicted: +meanP.toFixed(4), observed: +(folds.reduce((a, x) => a + x[1], 0) / folds.length).toFixed(4),
    brier: +(folds.reduce((a, x) => a + (x[0] - x[1]) ** 2, 0) / folds.length).toFixed(4),
    raisePredicted: folds[0][2] != null ? +(folds.reduce((a, x) => a + (x[2] ?? 0), 0) / folds.length).toFixed(4) : null, raiseObserved: +(folds.reduce((a, x) => a + x[3], 0) / folds.length).toFixed(4) } : null,
  perTable, seconds: +((Date.now() - t0) / 1000).toFixed(1),
};
writeFileSync(outFile, JSON.stringify(out, null, 1));
writeFileSync(outFile.replace(/\.json$/, '') + '.raw.json', JSON.stringify(perHand.map((x) => +x.toFixed(4))));
if (folds.length) writeFileSync(outFile.replace(/\.json$/, '') + '.folds.json', JSON.stringify(folds));
if (ms.length) writeFileSync(outFile.replace(/\.json$/, '') + '.ms.json', JSON.stringify(tech.ms.map((x) => +x.toFixed(2))));
console.log(JSON.stringify({ ...out, perTable: undefined }));
