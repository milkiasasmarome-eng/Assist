// Modul J (0.3.0): reproduzierbarer Offline-Referenzdatensatz "pai-referenz-v1" für spätere unabhängige Vergleiche mit
// System C. Je Entscheidung: versiegelter Entscheidungsteil (pai.benchmark/2: Wissen zur Entscheidungszeit, PAI-Ergebnis mit
// EV je Alternative, Unsicherheit, Versionen), modellfreie Mathematik (Equity gegen eine zufällige Hand: exakt auf Turn/River,
// Monte Carlo mit festem Seed auf Flop/Preflop) und – nachträglich angehängt – Aktion, Board, Showdown, Ergebnis und die
// verdeckten Karten der Simulation (nur zur Prüfung).
// Quellen: eigene Simulation mit Entwicklungs-Pools (dev, dev03); test3 und andere Test-Pools werden NICHT verwendet.
// Reproduzierbarkeit: contentHash je Datensatz = SHA-256 über den Entscheidungsteil ohne Rechenzeit; --verify erzeugt neu
// und vergleicht alle contentHashes.
// Aufruf: node tools/benchmark-reference.js [--verify]
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { generate } from '../src/sim/generate.js';
import { PaiAgent } from '../src/strategy/agent.js';
import { POOLS } from './strategy-pools.js';
import { POOLS03 } from './pools-0.3.js';
import { decisionTimeFrom, sealDecision, attachLaterKnown, toJsonl, validateRecord, fromJsonl } from '../src/benchmark/session.js';
import { equity } from '../src/math/equity.js';
import { canonical, sha256 } from '../src/core/hash.js';
import { ENGINE_VERSION } from '../src/strategy/engine.js';
import { activeCalibrator } from '../src/strategy/calibration.js';
import { PROFILE_VERSION } from '../src/memory/profile.js';
import { VERSION, SCHEMA } from '../src/core/version.js';

const VERIFY = process.argv.includes('--verify');
const OUT = 'tests/results/benchmark/referenz-v1.jsonl.gz', MAN = 'tests/results/benchmark/referenz-v1.manifest.json';
const SOURCES = [['dev', 0], ['dev03', 0], ['dev03', 1], ['dev03', 2]];
const HANDS = 150;

// 0.4.0: Beim Prüfen (--verify) wird mit der Softwareversion des gespeicherten Datensatzes erzeugt – die Versionskennung steht in
// jedem Datensatz; der übrige Inhalt muss mit dem heutigen Code bitgleich entstehen (sonst „reproduced: false“).
const VERIFY_MAN = process.argv.includes('--verify') && existsSync(MAN) ? JSON.parse(readFileSync(MAN, 'utf8')) : null;
const RECORD_SOFTWARE = VERIFY_MAN ? VERIFY_MAN.software : VERSION;
// Wie L-72: bei der Prüfung die Engine-Kennung aus dem Manifest übernehmen; der übrige Inhalt muss bitgleich sein. Ändert eine neue
// Engine eine der 948 Entscheidungen, schlägt die Prüfung weiterhin fehl (das ist gewollt).
const RECORD_ENGINE = VERIFY_MAN && VERIFY_MAN.engine ? VERIFY_MAN.engine : ENGINE_VERSION;
async function build() {
  const records = [];
  const cal = activeCalibrator();
  for (const [pool, t] of SOURCES) {
    let pending = [];
    const agent = new PaiAgent({ mode: 'robust', selfId: 'hero', samples: 600, seed: `ref-v1-${pool}-${t}`, foldCalibration: cal, onDecision: (view, res, v) => pending.push({ view, res, ts: v.ts }) });
    const opps = (POOLS03[pool] || POOLS[pool])(t);
    const players = [{ id: 'hero', agent: () => agent }, ...opps];
    const collected = [];
    generate({ seed: `ref-v1-${pool}-${t}`, players, hands: HANDS, fixedTable: players.map((p) => p.id), onHand: (h) => { agent.observe(h); collected.push({ h, decisions: pending }); pending = []; } });
    for (const { h, decisions } of collected) {
      const heroSeat = h.seats.find((s) => s.player === 'hero').seat;
      const paid = h.actions.filter((a) => a.seat === heroSeat).reduce((x, a) => x + a.amount, 0);
      let k = 0;
      for (const d of decisions) {
        const dt = decisionTimeFrom(d.view, RECORD_ENGINE === ENGINE_VERSION ? d.res : { ...d.res, engine: RECORD_ENGINE });
        const live = d.view.players.filter((p) => !p.folded && p.seat !== d.view.hero).length;
        // modellfreie Mathematik: Equity gegen EINE zufällige Hand (unabhängig von Gegnermodellen)
        const exact = d.view.street >= 2;
        const eq = equity({ players: [d.view.hole, 'random'], board: d.view.board, method: exact ? 'exact' : 'monte-carlo', maxSims: 20000, minSims: 20000, maxMs: 1e9, seed: `ref-v1-${h.id}-${k}` });
        dt.math = { equityVsRandom: { value: +eq.equity[0].toFixed(6), method: eq.method, ci95HalfWidth: eq.method === 'exact' ? 0 : +eq.ci95[0].toFixed(6), samples: eq.samples ?? null }, liveOpponents: live };
        dt.versions = { software: RECORD_SOFTWARE, engine: RECORD_ENGINE, calibration: cal ? cal.version : null, profileFormat: PROFILE_VERSION, handFormat: SCHEMA.hand, ml: null };
        const rec = await sealDecision({ session: `ref-v1-${pool}-${t}`, hand: h.id, decision: `${h.id}#${k++}`, ts: h.ts }, dt);
        const content = canonical({ ...dt, result: { ...dt.result, computeMs: undefined } });
        rec.contentHash = await sha256(content);
        records.push(attachLaterKnown(rec, {
          actualAction: d.res.action, finalBoard: h.board, shown: h.shown,
          outcome: { netBB: ((h.result.collected[heroSeat] || 0) - paid) / h.game.bb, showdown: h.result.showdown },
          oracle: { holes: h.oracle.holes, quelle: 'Simulation (nur nachträgliche Prüfung)' },
        }));
      }
    }
  }
  return records;
}

const records = await build();
let invalid = 0;
for (const r of records) if (!(await validateRecord(r)).ok) invalid++;
const hashes = records.map((r) => r.contentHash);
const listHash = await sha256(hashes.join('\n'));
const byStreet = [0, 1, 2, 3].map((s) => records.filter((r) => r.decisionTime.state.street === s).length);
if (VERIFY) {
  if (!existsSync(MAN)) throw new Error('Manifest fehlt – erst ohne --verify erzeugen');
  const man = JSON.parse(readFileSync(MAN, 'utf8'));
  const stored = fromJsonl(gunzipSync(readFileSync(OUT)).toString('utf8'));
  const same = man.contentListHash === listHash && stored.records.length === records.length && stored.records.every((r, i) => r.contentHash === hashes[i]);
  const res = { verify: true, reproduced: same, records: records.length, listHash, manifestListHash: man.contentListHash, invalid, storedErrors: stored.errors.length };
  writeFileSync('tests/results/benchmark/referenz-v1.verify.json', JSON.stringify({ date: new Date().toISOString(), ...res }, null, 1));
  console.log(JSON.stringify(res));
  process.exit(same && !invalid ? 0 : 1);
}
mkdirSync('tests/results/benchmark', { recursive: true });
writeFileSync(OUT, gzipSync(toJsonl(records, { dataset: 'pai-referenz-v1', sources: SOURCES, handsPerSource: HANDS, note: 'Eigene Simulation (Entwicklungs-Pools), keine echten Spieler; Oracle nur in laterKnown.' })));
const manifest = {
  dataset: 'pai-referenz-v1', format: 'pai.benchmark/2 (JSON Lines, gzip)', created: new Date().toISOString(), software: VERSION, engine: ENGINE_VERSION,
  sources: SOURCES.map(([p, t]) => ({ pool: p, table: t, seed: `ref-v1-${p}-${t}`, hands: HANDS })), records: records.length, invalid, byStreet,
  contentListHash: listHash, file: OUT,
  fields: {
    'decisionTime.state': 'öffentlicher Zustand zur Entscheidungszeit (Board, Pot, offener Betrag, Stacks, Aktionen)',
    'decisionTime.hero': 'eigener Platz und eigene Karten',
    'decisionTime.result': 'PAI-Ergebnis: Empfehlung, Alternativen mit EV (Basis/adaptiv), Standardfehler, Fold-Wahrscheinlichkeit, Equity gegen die Gegner-Ranges (Monte Carlo), Pot Odds, Anpassung, Rechenzeit',
    'decisionTime.math.equityVsRandom': 'modellfreie Equity gegen eine zufällige Hand: exakt (Turn/River) bzw. Monte Carlo mit 20.000 Durchgängen und festem Seed (Preflop/Flop)',
    'decisionTime.versions': 'Software-, Engine-, Kalibrierungs- und Formatversionen',
    seal: 'SHA-256 des Entscheidungsteils (pai.benchmark/2)', contentHash: 'SHA-256 des Entscheidungsteils ohne Rechenzeit (Reproduzierbarkeit)',
    laterKnown: 'nach der Entscheidung bekannt: Aktion, Board, aufgedeckte Karten, Ergebnis, verdeckte Karten der Simulation',
  },
  usage: 'System C rechnet je Datensatz eigene Werte aus decisionTime (ohne laterKnown) und vergleicht mit result/math; laterKnown nur zur nachträglichen Bewertung.',
};
writeFileSync(MAN, JSON.stringify(manifest, null, 1));
console.log(JSON.stringify({ records: records.length, invalid, byStreet, listHash }));
