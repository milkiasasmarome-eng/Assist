// Musterende/Musterbeginn 0.5.0: Messung nach docs/MUSTERENDE_KRITERIEN_0.5.md (Kriterien vorab eingecheckt, e0294a7).
//   node tools/change-05.mjs --fall              Fallebene (Bernoulli) → tests/results/v05/musterende/fall.json
//   node tools/change-05.mjs --hand <teil>       Handebene, Teile: ende, dauer, beginn-0.85, beginn-0.5, null
//   node tools/change-05.mjs --zusammenfassen    Kriterien auswerten → tests/results/v05/musterende/ergebnis.json
// M0 = kumulativ (bisher), M1 = e-CUSUM-Ende (endDetector), M1B = zusätzlich e-CUSUM-Beginn (onset).
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Rng } from '../src/core/rng.js';
import { generate } from '../src/sim/generate.js';
import { publicView } from '../src/data/hand.js';
import { lnEValueBernoulliGreater } from '../src/math/statistics.js';
import { TargetedTracker, TARGETED_CFG, LEGACY_CFG, CHANGE_CFG, FAMILY, PREMIUM, cusumState, cusumStep, shiftedNull, selectionBound } from '../src/patterns/targeted.js';
import { winnersOnly, LINEUP_T, LINEUP_C, playersOf } from './memory-power-04.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'tests/results/v05/musterende');
const K = FAMILY.length, ALPHA = TARGETED_CFG.alpha, G = CHANGE_CFG.endFractions.length;
const LN_END = Math.log((G * CHANGE_CFG.horizon * K) / ALPHA), LN_CUM = Math.log(K / ALPHA);
const LN_ON = Math.log(G / TARGETED_CFG.screenAlpha), LN_SCREEN = Math.log(1 / TARGETED_CFG.screenAlpha);
const P0 = (id) => { const f = FAMILY.find((p) => p.id === id); return shiftedNull(f.pi0, selectionBound(id).rhoMax); };
const range = (n) => [...Array(n).keys()];
const quant = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

// ---- Fallebene ------------------------------------------------------------------------------------------------
/** Überwachung ab der Schlussfolgerung: pre Fälle mit Rate a, danach Rate b bis max Fälle. Liefert Signalfall (1-basiert) je Verfahren. */
function monitorRun(rng, p0, pre, a, b, max) {
  const C = cusumState(p0, 'unten');
  let k = 0, n = 0, m0 = null, m1 = null;
  for (let i = 1; i <= max && (m0 === null || m1 === null); i++) {
    const x = rng.float() < (i <= pre ? a : b) ? 1 : 0;
    n++; k += x;
    if (m1 === null && cusumStep(C, x) >= LN_END && C.n <= CHANGE_CFG.horizon) m1 = i;
    if (m0 === null && lnEValueBernoulliGreater(n - k, n, 1 - p0) >= LN_CUM) m0 = i;
  }
  return { m0, m1 };
}
function onsetRun(rng, p0, pre, a, b, max) {
  const C = cusumState(p0, 'oben');
  let k = 0, n = 0, m0 = null, m1 = null;
  for (let i = 1; i <= max && (m0 === null || m1 === null); i++) {
    const x = rng.float() < (i <= pre ? a : b) ? 1 : 0;
    n++; k += x;
    if (m1 === null && cusumStep(C, x) >= LN_ON) m1 = i;
    if (m0 === null && lnEValueBernoulliGreater(k, n, p0) >= LN_SCREEN) m0 = i;
  }
  return { m0, m1 };
}
function caseLevel() {
  const res = { tool: 'tools/change-05.mjs --fall', date: new Date().toISOString(), lnThreshold: { end: LN_END, cumulative: LN_CUM, onset: LN_ON, screen: LN_SCREEN }, p0: { limpPremium: P0('limpPremium'), flatPremium: P0('flatPremium') }, rows: {} };
  const false_ = (name, id, p, runs, N) => {
    const rng = new Rng(`v5cf-${name}`); let f0 = 0, f1 = 0;
    for (let r = 0; r < runs; r++) { const x = monitorRun(rng, P0(id), N, p, p, N); if (x.m0 !== null) f0++; if (x.m1 !== null) f1++; }
    res.rows[name] = { pattern: id, p, runs, cases: N, falseM0: f0 / runs, falseM1: f1 / runs };
  };
  false_('E-F1', 'limpPremium', P0('limpPremium'), 20000, 1000);
  false_('E-F1-flat', 'flatPremium', P0('flatPremium'), 20000, 1000);
  false_('E-F2', 'limpPremium', 0.6, 5000, 1000);
  const delay = (name, pre, a, b, runs, max) => {
    const rng = new Rng(`v5cf-${name}`); const d0 = [], d1 = []; let miss0 = 0, miss1 = 0, early1 = 0, w300 = 0;
    for (let r = 0; r < runs; r++) {
      const x = monitorRun(rng, P0('limpPremium'), pre, a, b, pre + max);
      if (x.m1 !== null && x.m1 <= pre) early1++;
      if (x.m1 === null || x.m1 <= pre) miss1++; else { d1.push(x.m1 - pre); if (x.m1 - pre <= 300) w300++; }
      if (x.m0 === null || x.m0 <= pre) miss0++; else d0.push(x.m0 - pre);
    }
    res.rows[name] = { pre, before: a, after: b, runs, maxAfter: max, M1: { median: quant(d1, 0.5), q95: quant(d1, 0.95), notDetected: miss1, beforeEnd: early1, within300: w300 / runs }, M0: { median: quant(d0, 0.5), q95: quant(d0, 0.95), notDetected: miss0 } };
  };
  delay('E-D1', 50, 0.7, 0, 5000, 1000);
  delay('E-D2', 300, 0.7, 0, 5000, 1000);
  delay('E-D3', 50, 0.7, 0.1, 5000, 1000);
  delay('E-D4', 50, 0.7, 0.2, 5000, 1000);
  { const rng = new Rng('v5cf-O-1'); const d0 = [], d1 = []; let early1 = 0;
    for (let r = 0; r < 5000; r++) { const x = onsetRun(rng, P0('limpPremium'), 100, 0, 0.6, 2000); if (x.m1 !== null && x.m1 <= 100) early1++; else if (x.m1 !== null) d1.push(x.m1 - 100); if (x.m0 !== null && x.m0 > 100) d0.push(x.m0 - 100); }
    res.rows['O-1'] = { pre: 100, before: 0, after: 0.6, runs: 5000, M1: { median: quant(d1, 0.5), q95: quant(d1, 0.95), beforeOnset: early1 }, M0: { median: quant(d0, 0.5), q95: quant(d0, 0.95), detected: d0.length } }; }
  return res;
}

// ---- Handebene -------------------------------------------------------------------------------------------------
const trap = (prob) => ({ limpStrong: { prob, classes: [...PREMIUM] } });
const VARIANTS = { M0: LEGACY_CFG, M1: { ...LEGACY_CFG, endDetector: 'ecusum' }, M1B: { ...LEGACY_CFG, endDetector: 'ecusum', onset: 'ecusum' } };
const HANDS = 20000;
const PARTS = {
  ende: () => range(16).map((i) => ({ seed: `v5off-${i}`, shiftAt: 8000, target: { id: 'x', type: 'tag', params: trap(0.85), shiftAt: 8000, shiftTo: { type: 'tag', params: {} } }, lineup: LINEUP_T })),
  dauer: () => range(16).map((i) => ({ seed: `v5pw-${i}`, target: { id: 'x', type: 'tag', params: trap(0.85) }, lineup: LINEUP_T })),
  'beginn-0.85': () => range(16).map((i) => ({ seed: `v5on-0.85-${i}`, shiftAt: 10000, target: { id: 'x', type: 'tag', shiftAt: 10000, shiftTo: { type: 'tag', params: trap(0.85) } }, lineup: LINEUP_T })),
  'beginn-0.5': () => range(16).map((i) => ({ seed: `v5on-0.5-${i}`, shiftAt: 10000, target: { id: 'x', type: 'tag', shiftAt: 10000, shiftTo: { type: 'tag', params: trap(0.5) } }, lineup: LINEUP_T })),
  null: () => ['tag', 'nit', 'lag', 'fish', 'calling', 'maniac'].flatMap((type) => range(5).map((i) => ({ seed: `v5nu-${type}-${i}`, target: { id: 'x', type }, lineup: LINEUP_C }))),
};
function handRun(s) {
  const spec = { prefix: s.lineup === LINEUP_C ? 'c' : 'o', ...s };
  const players = playersOf(spec);
  const tr = Object.fromEntries(Object.entries(VARIANTS).map(([v, cfg]) => [v, { t: new TargetedTracker('sim/x', cfg), events: {} }]));
  let n = 0;
  generate({ seed: s.seed, players, hands: HANDS, fixedTable: players.map((p) => p.id), onHand: (h) => {
    n++;
    const pub = winnersOnly(publicView(h));
    for (const [, T] of Object.entries(tr)) {
      T.t.observe(pub);
      for (const id of Object.keys(T.t.states)) {
        const st = T.t.states[id].status, key = `${id}:${st}`;
        if (!(key in T.events)) T.events[key] = n;
      }
    }
  } });
  return { seed: s.seed, shiftAt: s.shiftAt ?? null, type: s.target.type, hands: n, variants: Object.fromEntries(Object.entries(tr).map(([v, T]) => [v, { events: T.events, monitorCases: T.t.states.limpPremium.monitor.n, endWatch: { n: T.t.states.limpPremium.endWatch.n, signalAt: T.t.states.limpPremium.endWatch.signalAt } }])) };
}

// ---- Zusammenfassung -------------------------------------------------------------------------------------------
function summarize() {
  const F = JSON.parse(readFileSync(join(OUT, 'fall.json'), 'utf8'));
  const H = Object.fromEntries(Object.keys(PARTS).map((p) => [p, JSON.parse(readFileSync(join(OUT, `hand-${p}.json`), 'utf8')).runs]));
  const r = F.rows, ok = (b) => (b ? 'bestanden' : 'nicht bestanden');
  const after = (runs, v, ev, from) => runs.filter((x) => x.variants[v].events[ev] !== undefined && x.variants[v].events[ev] > (from ?? 0)).length;
  const crit = {
    'E-F1': { M1: r['E-F1'].falseM1, flatM1: r['E-F1-flat'].falseM1, M0: r['E-F1'].falseM0, result: ok(r['E-F1'].falseM1 <= 0.025 && r['E-F1-flat'].falseM1 <= 0.025) },
    'E-F2': { M1: r['E-F2'].falseM1, M0: r['E-F2'].falseM0, result: ok(r['E-F2'].falseM1 <= 0.001) },
    'E-D1': { M1: r['E-D1'].M1, M0: r['E-D1'].M0, result: ok(r['E-D1'].M1.median <= 40 && r['E-D1'].M1.q95 <= 60) },
    'E-D2': { M1: r['E-D2'].M1, M0: r['E-D2'].M0, result: ok(r['E-D2'].M1.median <= 40) },
    'E-D3': { M1: r['E-D3'].M1, M0: r['E-D3'].M0, result: ok(r['E-D3'].M1.median <= 100 && r['E-D3'].M1.within300 >= 0.95) },
    'E-D4': { M1: r['E-D4'].M1, M0: r['E-D4'].M0, result: 'nur berichtet' },
    'O-1': { M1: r['O-1'].M1, M0: r['O-1'].M0, result: ok(r['O-1'].M1.median <= 30) },
    'H-T9': { M1: after(H.ende, 'M1', 'limpPremium:verändert', 8000), M0: after(H.ende, 'M0', 'limpPremium:verändert', 8000), concludedBeforeEnd: H.ende.filter((x) => (x.variants.M1.events['limpPremium:belastbar'] ?? Infinity) <= 8000).length, of: 16 },
    'H-F1': { M1: after(H.dauer, 'M1', 'limpPremium:verändert'), M0: after(H.dauer, 'M0', 'limpPremium:verändert'), of: 16 },
    'H-T8-0.85': { M1B: after(H['beginn-0.85'], 'M1B', 'limpPremium:belastbar', 10000), M0: after(H['beginn-0.85'], 'M0', 'limpPremium:belastbar', 10000), of: 16 },
    'H-T8-0.5': { M1B: after(H['beginn-0.5'], 'M1B', 'limpPremium:belastbar', 10000), M0: after(H['beginn-0.5'], 'M0', 'limpPremium:belastbar', 10000), of: 16 },
    'H-F2': { M1B: H.null.filter((x) => Object.keys(x.variants.M1B.events).some((e) => e.endsWith(':belastbar'))).length, M0: H.null.filter((x) => Object.keys(x.variants.M0.events).some((e) => e.endsWith(':belastbar'))).length, of: 30 },
  };
  crit['H-T9'].result = ok(crit['H-T9'].M1 >= 14);
  crit['H-F1'].result = ok(crit['H-F1'].M1 <= 1);
  crit['H-T8-0.85'].result = ok(crit['H-T8-0.85'].M1B >= 12);
  crit['H-T8-0.5'].result = ok(crit['H-T8-0.5'].M1B >= 6);
  crit['H-F2'].result = ok(crit['H-F2'].M1B <= 1);
  const endAdopt = ['E-F1', 'E-F2', 'E-D1', 'E-D2', 'E-D3', 'H-T9', 'H-F1'].every((c) => crit[c].result === 'bestanden');
  return { criteria: 'docs/MUSTERENDE_KRITERIEN_0.5.md', date: new Date().toISOString(), crit, adoption: { endDetector: endAdopt ? 'ecusum wird Standard' : 'bleibt kumulativ', onset: 'bleibt optional (Übernahmeregel)' } };
}

const argv = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
if (argv[0] === '--fall') { const r = caseLevel(); writeFileSync(join(OUT, 'fall.json'), JSON.stringify(r, null, 1)); console.log(JSON.stringify(r.rows, null, 1)); }
else if (argv[0] === '--hand') {
  const part = argv[1]; if (!PARTS[part]) throw new Error(`Teil unbekannt: ${part}`);
  const file = join(OUT, `hand-${part}.json`);
  if (existsSync(file)) { console.log('bereits vorhanden', file); process.exit(0); }
  const t0 = process.cpuUsage(); const runs = PARTS[part]().map(handRun); const c = process.cpuUsage(t0);
  writeFileSync(file, JSON.stringify({ tool: 'tools/change-05.mjs --hand', part, hands: HANDS, policy: 'gewinner', date: new Date().toISOString(), cpuSeconds: +((c.user + c.system) / 1e6).toFixed(1), runs }, null, 1));
  console.log(part, runs.length, 'Läufe', ((c.user + c.system) / 1e6).toFixed(1), 's CPU');
} else if (argv[0] === '--zusammenfassen') { const s = summarize(); writeFileSync(join(OUT, 'ergebnis.json'), JSON.stringify(s, null, 1)); console.log(JSON.stringify(s, null, 1)); }
else console.log('Aufruf: --fall | --hand <teil> | --zusammenfassen');
