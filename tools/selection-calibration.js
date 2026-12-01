// Kalibrierung der Auswahlverzerrung am Showdown für gezielte Muster (0.3.0, S8).
// NUR Entwicklungsdaten: Standardtypen des Simulators (dev), eigene Seeds "selcal-…", Oracle nur zur Messung.
// Gemessen wird je Konfiguration das Verhältnis ρ = P(aufgedeckt | Premium, passiv) / P(aufgedeckt | Premium, aggressiv).
// Ergebnis: src/patterns/data/selection.js (ρ̂ = Median der Punktschätzer, ρmax = größte obere 97,5-%-Grenze).
// Aufruf: node tools/selection-calibration.js [händeJeKonfiguration]
import { writeFileSync } from 'node:fs';
import { generate } from '../src/sim/generate.js';
import { ParamAgent, makeParams } from '../src/sim/players.js';
import { classOf, parseCards } from '../src/core/cards.js';
import { publicView } from '../src/data/hand.js';
import { opportunities, PREMIUM } from '../src/patterns/targeted.js';

const HANDS = Number(process.argv[2] || 60000);
const TYPES = ['tag', 'nit', 'lag', 'fish', 'calling', 'maniac'];
const LINEUPS = { A: ['tag', 'tag', 'lag', 'fish', 'nit'], B: ['calling', 'maniac', 'fish', 'tag', 'lag'] };
const MUCK = { alle: true, halb: 0.5 };

/** Kalibrier-Agent: Premium-Hände gegen genau einen Raise mit Wahrscheinlichkeit 0,5 nur callen (sonst wie der Typ). */
class FlatHalf extends ParamAgent {
  preflop(v) {
    const cls = classOf(v.hole[0], v.hole[1]);
    const vol = v.actions.filter((a) => a.st === 0 && !['ante', 'sb', 'bb'].includes(a.type));
    const raises = vol.filter((a) => a.type === 'raise').length, mine = vol.some((a) => a.seat === v.seat);
    if (PREMIUM.includes(cls) && raises === 1 && !mine && v.legal.canCall && this.rng.float() < 0.5) return { type: 'call' };
    return super.preflop(v);
  }
}

const rows = [];
for (const type of TYPES) for (const [ln, lineup] of Object.entries(LINEUPS)) for (const [mn, muck] of Object.entries(MUCK)) {
  const params = makeParams(type, { limpStrong: { prob: 0.5, classes: [...PREMIUM] } });
  const target = { id: 'z', agent: (rs) => new FlatHalf(params, rs) };
  const players = [target, ...lineup.map((t, i) => ({ id: `o${i}`, type: t }))];
  const acc = { limpPremium: { p: [0, 0], a: [0, 0] }, flatPremium: { p: [0, 0], a: [0, 0] } };
  generate({ seed: `selcal-${type}-${ln}-${mn}`, players, hands: HANDS, fixedTable: players.map((p) => p.id), muckLoser: muck, onHand: (h) => {
    const seat = h.seats.find((s) => s.player === 'z').seat;
    const cs = parseCards(h.oracle.holes[seat]);
    if (!PREMIUM.includes(classOf(cs[0], cs[1]))) return;
    const pub = publicView(h);
    // Gelegenheit aus der öffentlichen Sicht; Klasse aus dem Oracle (nur Messung)
    const full = { ...pub, shown: [...pub.shown.filter((x) => x.seat !== seat), { seat, cards: h.oracle.holes[seat] }] };
    for (const o of opportunities(full, seat)) {
      const shown = pub.shown.some((x) => x.seat === seat) ? 1 : 0;
      const b = acc[o.pattern][o.passive ? 'p' : 'a'];
      b[0] += shown; b[1]++;
    }
  } });
  for (const [pat, x] of Object.entries(acc)) {
    const sp = x.p[0] / x.p[1], sa = x.a[0] / x.a[1];
    const ok = x.p[0] > 0 && x.a[0] > 0 && x.p[1] >= 30 && x.a[1] >= 30;
    const lr = ok ? Math.log(sp / sa) : null;
    const se = ok ? Math.sqrt((1 - sp) / (x.p[1] * sp) + (1 - sa) / (x.a[1] * sa)) : null;
    rows.push({ pattern: pat, type, lineup: ln, muck: mn, passive: x.p, aggressive: x.a, rho: ok ? +Math.exp(lr).toFixed(4) : null, upper: ok ? +Math.exp(lr + 1.96 * se).toFixed(4) : null });
  }
  process.stderr.write(`${type}/${ln}/${mn} fertig\n`);
}
const patterns = {};
for (const pat of ['limpPremium', 'flatPremium']) {
  const r = rows.filter((x) => x.pattern === pat && x.rho !== null);
  const rhos = r.map((x) => x.rho).sort((a, b) => a - b);
  const med = rhos.length % 2 ? rhos[(rhos.length - 1) / 2] : (rhos[rhos.length / 2 - 1] + rhos[rhos.length / 2]) / 2;
  patterns[pat] = { rhoHat: +med.toFixed(4), rhoMax: +Math.max(...r.map((x) => x.upper)).toFixed(4), configs: r.length };
}
const out = { tool: 'tools/selection-calibration.js', date: new Date().toISOString(), handsPerConfig: HANDS, data: 'Entwicklungsdaten (Standardtypen, Seeds selcal-*)', patterns, rows };
writeFileSync('tests/results/selection-calibration.json', JSON.stringify(out, null, 1));
writeFileSync('src/patterns/data/selection.js', `// Erzeugt von tools/selection-calibration.js am ${out.date.slice(0, 10)} – nicht von Hand ändern.\n// ρ = P(aufgedeckt | Premium, passiv) / P(aufgedeckt | Premium, aggressiv); Entwicklungsdaten, Oracle nur zur Messung.\nexport default ${JSON.stringify({ date: out.date, handsPerConfig: HANDS, patterns }, null, 1)};\n`);
console.log(JSON.stringify(patterns, null, 1));
