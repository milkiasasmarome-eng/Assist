// Langläufer für Module A, D, I, E (eingebunden von tests/long.js).
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate } from '../src/sim/generate.js';
import { validateHand } from '../src/data/hand.js';
import { extractHand, STAT_DEFS } from '../src/memory/extract.js';
import { OpponentMemory } from '../src/memory/memory.js';
import { SqliteBackend } from '../src/memory/backends/sqlite.js';
import { wilson } from '../src/math/statistics.js';
import { Rng } from '../src/core/rng.js';

const now = () => performance.now();
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]; };
const TYPES = ['tag', 'nit', 'lag', 'fish', 'maniac', 'calling'];

export const sections = {
  A1: () => {
    const players = [...Array(30)].map((_, i) => ({ id: `a${i}`, type: TYPES[i % 6], shiftAt: i % 5 === 0 ? 2000 : undefined, shiftTo: i % 5 === 0 ? { type: TYPES[(i + 3) % 6] } : undefined }));
    let invalid = 0, hands = 0, showdowns = 0, allIns = 0;
    const errors = [];
    const t0 = now();
    const r = generate({ seed: 'A1-long', players, hands: 100000, tableSize: 6, ante: 0, onHand: (h) => {
      hands++;
      if (h.result.showdown) showdowns++;
      if (h.actions.some((a) => a.allIn)) allIns++;
      const v = validateHand(h);
      if (!v.ok) { invalid++; if (errors.length < 5) errors.push(v.errors[0]); }
    } });
    // Zusätzlich 9er-Tische mit Ante
    const r9 = generate({ seed: 'A1-9max', players: players.slice(0, 18), hands: 20000, tableSize: 9, ante: 10, onHand: (h) => { hands++; if (!validateHand(h).ok) invalid++; } });
    return { passed: invalid === 0 && r.stats.violations === 0 && r.stats.chipErrors === 0 && r9.stats.violations === 0 && r9.stats.chipErrors === 0, hands, invalid, violations: r.stats.violations + r9.stats.violations, chipErrors: r.stats.chipErrors + r9.stats.chipErrors, showdowns, allIns, errors, seconds: +((now() - t0) / 1000).toFixed(1) };
  },

  D2: () => {
    // Wahrheit = Langzeitfrequenz derselben Tischbesetzung aus einer unabhängigen, 10× größeren Simulation.
    const ids = TYPES.map((t, i) => ({ id: `d${i}`, type: t }));
    const table = ids.map((x) => x.id);
    const count = (seed, n) => {
      const tot = {};
      generate({ seed, players: ids, hands: n, fixedTable: table, onHand: (h) => {
        for (const o of extractHand(h).values()) {
          const T = tot[o.key] || (tot[o.key] = {});
          for (const d of STAT_DEFS) { const v = o.stats[d.key]; if (!v) continue; const a = T[d.key] || (T[d.key] = [0, 0]); a[0] += v[0]; a[1] += v[1]; }
        }
      } });
      return tot;
    };
    const sample = count('D2-sample', 20000);
    const truth = count('D2-truth', 200000);
    let pairs = 0, covered = 0;
    const misses = [];
    for (const [key, T] of Object.entries(sample)) for (const d of STAT_DEFS) {
      if (d.kind !== 'rate') continue;
      const s = T[d.key], t = truth[key][d.key];
      if (!s || s[1] < 30 || !t) continue;
      pairs++;
      const w = wilson(s[0], s[1]);
      const tv = t[0] / t[1];
      if (tv >= w.lo && tv <= w.hi) covered++; else misses.push(`${key} ${d.key}: Stichprobe ${(s[0] / s[1]).toFixed(3)} [${w.lo.toFixed(3)}, ${w.hi.toFixed(3)}], Wahrheit ${tv.toFixed(3)}`);
    }
    const rate = covered / pairs;
    return { passed: rate >= 0.9, pairs, covered, coverage: +rate.toFixed(4), misses: misses.slice(0, 15) };
  },

  D11: async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pai-load-'));
    const file = join(dir, 'load.sqlite');
    try {
      const players = [...Array(5000)].map((_, i) => ({ id: `L${i}`, type: TYPES[i % 6] }));
      const t0 = now();
      const { hands } = generate({ seed: 'D11', players, hands: 100000, sessionHands: 25, rotate: true });
      const tGen = now() - t0;
      const m = await OpponentMemory.open(new SqliteBackend(file));
      const t1 = now();
      for (let i = 0; i < hands.length; i += 5000) await m.ingest(hands.slice(i, i + 5000));
      const tIngest = now() - t1;
      await m.close();
      const m2 = await OpponentMemory.open(new SqliteBackend(file));
      const keys = (await m2.players()).map((p) => p.key);
      const rng = new Rng(4);
      const cold = [], warm = [], hist = [];
      for (let i = 0; i < 1000; i++) {
        const k = keys[rng.int(keys.length)];
        let t = now(); await m2.profile(k); cold.push(now() - t);
        t = now(); await m2.profile(k); warm.push(now() - t);
      }
      for (let i = 0; i < 100; i++) { const k = keys[rng.int(keys.length)]; const t = now(); await m2.handsOf(k); hist.push(now() - t); }
      const tVerify0 = now();
      const ver = await m2.verify({ profiles: false });
      const tVerify = now() - tVerify0;
      const size = statSync(file).size;
      await m2.close();
      const res = {
        profiles: keys.length, hands: hands.length,
        generateSeconds: +(tGen / 1000).toFixed(1), ingestSeconds: +(tIngest / 1000).toFixed(1), ingestPerHandMs: +(tIngest / hands.length).toFixed(3),
        profileColdMs: { median: +median(cold).toFixed(3), p95: +p95(cold).toFixed(3) },
        profileWarmMs: { median: +median(warm).toFixed(3), p95: +p95(warm).toFixed(3) },
        handHistoryMs: { median: +median(hist).toFixed(2), p95: +p95(hist).toFixed(2) },
        verifySeconds: +(tVerify / 1000).toFixed(1), verifyOk: ver.ok, dbMB: +(size / 1048576).toFixed(1),
      };
      res.passed = keys.length >= 5000 && res.profileColdMs.median <= 5 && ver.ok;
      return res;
    } finally { rmSync(dir, { recursive: true, force: true }); }
  },
};

import { outcomeSequences, detectChanges } from '../src/patterns/change.js';
import { mine } from '../src/patterns/miner.js';
import { baseLimpRange, adaptiveLimpRange, evaluateVsLimp } from '../src/strategy/vslimp.js';
import { Range } from '../src/math/ranges.js';
import { combosOfClass, comboIndex } from '../src/core/cards.js';

function groupByPlayer(hands) {
  const by = new Map();
  for (const h of hands) for (const s of h.seats) { const k = `${h.source.ns}/${s.player}`; (by.get(k) || by.set(k, []).get(k)).push(h); }
  return by;
}

sections.E3 = () => {
  const pairs = [['tag', 'fish'], ['nit', 'lag'], ['lag', 'nit'], ['fish', 'tag'], ['calling', 'maniac'], ['maniac', 'calling'], ['tag', 'lag'], ['nit', 'calling'], ['fish', 'nit'], ['lag', 'fish']];
  const players = [];
  for (let i = 0; i < 20; i++) players.push({ id: `chg${i}`, type: pairs[i % 10][0], shiftAt: 1500, shiftTo: { type: pairs[i % 10][1] } });
  const NSTAT = Number(process.env.E3_STATIONARY || 200);
  for (let i = 0; i < NSTAT; i++) players.push({ id: `stat${i}`, type: TYPES[i % 6] });
  const { hands } = generate({ seed: 'E3', players, hands: Math.round((20 + NSTAT) * 3000 / 6) });
  const by = groupByPlayer(hands);
  let detShift = 0, faStat = 0;
  const details = [];
  for (const [key, hs] of by) {
    const res = detectChanges(outcomeSequences(hs, key));
    const flagged = res.filter((r) => r.changed);
    const isShift = key.includes('chg');
    if (isShift && flagged.length) detShift++;
    if (!isShift && flagged.length) { faStat++; details.unshift(`Fehlalarm ${key}: ${flagged.map((f) => `${f.stat} (2LLR ${f.llr2} > ${f.threshold}, Δ ${f.effect})`).join(', ')}`); }
    if (isShift && !flagged.length) details.unshift(`nicht erkannt ${key}`);
  }
  const recall = detShift / 20, fa = faStat / NSTAT;
  const faCI = wilson(faStat, NSTAT);
  // Kriterium nach unabhängiger Prüfung verschärft: obere 95-%-Grenze der Fehlalarmrate ≤ 5 %
  return { passed: recall >= 0.9 && faCI.hi <= 0.05, shiftPlayers: 20, detected: detShift, recall, stationaryPlayers: NSTAT, falseAlarms: faStat, falseAlarmRate: +fa.toFixed(4), falseAlarmCI95: [+faCI.lo.toFixed(4), +faCI.hi.toFixed(4)], handsPerPlayer: Math.round(hands.length * 6 / (20 + NSTAT)), details: details.slice(0, 12) };
};

const HANDS_E4 = Number(process.env.HANDS_E4 || 20000);
sections.E4 = () => {
  let found = 0, patternPlayers = 0, randomPlayers = 0, randomWithFinding = 0, tests = 0;
  const notes = [];
  const TABLES = Number(process.env.E4_TABLES || 28);
  for (let t = 0; t < TABLES; t++) {
    const ids = [0, 1, 2].map((i) => ({ id: `pat${t}${i}`, type: 'tag', params: { post: { cbetBySuit: { monotone: 0 } } } }))
      .concat([0, 1, 2].map((i) => ({ id: `rnd${t}${i}`, type: 'random' })));
    const { hands } = generate({ seed: `E4-${t}`, players: ids, hands: HANDS_E4, fixedTable: ids.map((x) => x.id) });
    for (const p of ids) {
      const key = `sim/${p.id}`;
      const r = mine(hands, key);
      tests += r.tests;
      if (p.type === 'random') {
        randomPlayers++;
        if (r.findings.length) { randomWithFinding++; notes.push(`${key}: ${r.findings[0].description} (q ${r.findings[0].q.toExponential(2)})`); }
      } else {
        patternPlayers++;
        const f = r.findings.find((x) => x.kind === 'action-in-context' && x.spec.sit.startsWith('1:none:x') && x.spec.context.includes('suit=monotone'));
        if (f) found++; else notes.push(`${key}: Muster nicht gefunden`);
      }
    }
  }
  const ciRand = wilson(randomWithFinding, randomPlayers);
  // Kriterium wie vorab festgelegt: Punktschätzer ≤ 5 %. Ein verschärfter Lauf (obere 95-%-Grenze ≤ 5 %) am
  // 26.11.2026 21:26 war NICHT bestanden (2/84, Intervall 0,7–8,3 %); siehe docs/QUALITAET.md. Für BH ist eine
  // obere Grenze unter α grundsätzlich schwer erreichbar, weil die erwartete Fehlfundrate unter der vollständigen
  // Nullhypothese bis zu α = 5 % beträgt. Zusätzlich geprüft: Rate nicht signifikant über 5 % (untere Grenze < 5 %).
  return { passed: found / patternPlayers >= 0.9 && randomWithFinding / randomPlayers <= 0.05 && ciRand.lo < 0.05, strictUpperBoundMet: ciRand.hi <= 0.05, randomFindingCI95: [+ciRand.lo.toFixed(4), +ciRand.hi.toFixed(4)], handsPerTable: HANDS_E4, patternPlayers, found, recall: found / patternPlayers, randomPlayers, randomWithFinding, randomFindingRate: randomWithFinding / randomPlayers, testsTotal: tests, notes: notes.slice(0, 30) };
};

sections.G1 = () => {
  // Kontrollierter Vergleich Basismodell vs. adaptives Modell gegen bekannte Wahrheit (Simulator-Strategie).
  const STRONG = ['AA', 'KK', 'QQ', 'AKs'];
  const truthWithPattern = (() => { const r = baseLimpRange(0.1, 0.25); for (const c of STRONG) for (const [a, b] of combosOfClass(c)) r.w[comboIndex(a, b)] = 0.85; return r; })();
  const truthBase = baseLimpRange(0.1, 0.25);
  const base = baseLimpRange(0.1, 0.25);
  const adapt = adaptiveLimpRange(0.1, 0.25, { classes: STRONG, k: 85, n: 100 }).range;
  const heroes = ['2h2d', '3h3d', '4h4d', '5h5d', '6h6d', '7h7d', '8h8d', 'Ah5h', 'KhJd', 'Th9h'];
  const stacks = [20, 40, 100];
  const run = (truth) => {
    let lossB = 0, lossA = 0, n = 0, differ = 0, dCall = 0, dIso = 0;
    const rows = [];
    for (const hero of heroes) for (const eff of stacks) {
      const T = evaluateVsLimp({ hero, range: truth, effBB: eff, seed: 7, sims: 40000 });
      const B = evaluateVsLimp({ hero, range: base, effBB: eff, seed: 7, sims: 40000 });
      const A = evaluateVsLimp({ hero, range: adapt, effBB: eff, seed: 7, sims: 40000 });
      const evT = (a) => T.options.find((x) => x.action === a).ev;
      const bestT = Math.max(...T.options.map((x) => x.ev));
      const lb = bestT - evT(B.best), la = bestT - evT(A.best);
      lossB += lb; lossA += la; n++;
      if (A.best !== B.best) differ++;
      const evOf = (r, a) => r.options.find((x) => x.action === a).ev;
      dCall += evOf(A, 'call') - evOf(B, 'call'); dIso += evOf(A, 'iso-raise') - evOf(B, 'iso-raise');
      rows.push(`${hero} ${eff}BB: wahr ${T.best}, Basis ${B.best} (Verlust ${lb.toFixed(2)}), adaptiv ${A.best} (Verlust ${la.toFixed(2)})`);
    }
    return { scenarios: n, decisionsDiffer: differ, meanEvShiftCallBB: +(dCall / n).toFixed(3), meanEvShiftIsoBB: +(dIso / n).toFixed(3), lossBaseBB: +lossB.toFixed(2), lossAdaptiveBB: +lossA.toFixed(2), rows };
  };
  const withPattern = run(truthWithPattern);
  const patternGone = run(truthBase);
  return { passed: null, kind: 'Auswertung (kein Abnahmekriterium)', method: 'model', withPattern, patternGone, note: 'Verlust = EV der besten Aktion unter der wahren Range minus EV der gewählten Aktion, summiert über alle Szenarien (BB). "patternGone": Gegner hat das Muster abgelegt, adaptives Modell wird trotzdem angewendet (zeigt das Risiko ohne Statusprüfung der Hypothese).' };
};

import { scriptHand } from './helpers.js';
import { createHypothesis, evaluateHypothesis } from '../src/patterns/hypotheses.js';
import { playerEvents } from '../src/patterns/miner.js';

sections.E6 = () => {
  // Nachgereicht nach unabhängiger Prüfung (Befund K-1): Nullsimulation der Hypothesenprüfung.
  // Spieler raist ungeöffnet in BTN und SB IMMER mit p = 0,25. Hypothese aus 400 Händen in Richtung der
  // höheren Formationsrate (wie die Mustersuche sie bilden würde), Bewertung mehrfach mit wachsendem Holdout.
  // Kriterium: Anteil "gestützt" ≤ 2,5 % (obere 95-%-Grenze ≤ 5 %).
  const RUNS = Number(process.env.E6_RUNS || 400), FORM = 400, HOLD = 600;
  const tally = {};
  let made = 0, everSupported = 0;
  for (let run = 0; run < RUNS; run++) {
    const rng = new Rng(5000 + run);
    const T0 = Date.UTC(2026, 0, 1), createdAt = T0 + (FORM - 1) * 60000;
    const hands = [];
    for (let i = 0; i < FORM + HOLD; i++) {
      const asBTN = i % 2 === 0, raise = rng.float() < 0.25;
      const script = asBTN ? (raise ? [['raise', 250], ['fold'], ['fold']] : [['fold'], ['fold']]) : (raise ? [['fold'], ['raise', 300], ['fold']] : [['fold'], ['fold']]);
      hands.push(scriptHand({ players: ['v', 'x', 'y'], button: asBTN ? 0 : 2, script, ts: T0 + i * 60000, id: `n${run}h${i}` }));
    }
    const ev = playerEvents(hands.slice(0, FORM), 'test/v').events.filter((e) => e.sit === '0:unopened:cr');
    const r = (pos) => { const a = ev.filter((e) => e.pos === pos); return a.filter((e) => e.action === 'raise').length / a.length; };
    const rb = r('BTN'), rs = r('SB');
    let hyp = createHypothesis({ player: 'test/v', kind: 'action-in-context', spec: { sit: '0:unopened:cr', context: `pos=${rb >= rs ? 'BTN' : 'SB'}`, action: 'raise' }, description: 'Null', createdAt, base: Math.min(rb, rs), direction: 'greater' });
    let ever = false;
    for (const upto of [500, 600, 700, 800, 900, 1000]) { // wiederholte Auswertung (optional stopping)
      hyp = evaluateHypothesis(hyp, hands.slice(0, upto));
      if (hyp.status === 'gestützt') ever = true;
    }
    made++;
    if (ever) everSupported++;
    tally[hyp.status] = (tally[hyp.status] || 0) + 1;
  }
  const ci = wilson(tally['gestützt'] || 0, made);
  const ciEver = wilson(everSupported, made);
  return { passed: ci.hi <= 0.05 && ciEver.hi <= 0.05, runs: made, statusAtEnd: tally, supportedRate: +((tally['gestützt'] || 0) / made).toFixed(4), supportedCI95: [+ci.lo.toFixed(4), +ci.hi.toFixed(4)], everSupportedRate: +(everSupported / made).toFixed(4), everSupportedCI95: [+ciEver.lo.toFixed(4), +ciEver.hi.toFixed(4)] };
};

import { execFileSync } from 'node:child_process';
import { fromPokerTrainerBackup } from '../src/data/adapters/pokertrainer.js';
import { readFileSync } from 'node:fs';

sections.AX = () => {
  // Querprüfung der Regeln gegen eine unabhängige Engine: 3.000 Hände der PokerTrainer-Engine mit zufälligen
  // Heldenaktionen (inkl. zufälliger Raise-Höhen). Benötigt PT_DIR (Pfad zum PokerTrainer-Repository).
  const dir = process.env.PT_DIR;
  if (!dir) return { passed: null, skipped: 'PT_DIR nicht gesetzt' };
  const out = join(tmpdir(), 'pt-cross.json');
  const stats = JSON.parse(execFileSync(process.execPath, [new URL('../tools/pokertrainer-cross.cjs', import.meta.url).pathname, dir, '3000', out, 'random'], { encoding: 'utf8' }));
  const r = fromPokerTrainerBackup(JSON.parse(readFileSync(out, 'utf8')));
  rmSync(out, { force: true });
  return { passed: r.errors.length === 0 && r.hands.length === 3000, pokertrainer: stats, imported: r.hands.length, rejected: r.errors.length, firstErrors: r.errors.slice(0, 3) };
};
