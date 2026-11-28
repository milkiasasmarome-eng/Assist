// Generator für den Kompatibilitätstest PAI ↔ PokerTrainer (Arbeitspaket 13, 0.4.0). Läuft in einem EIGENEN Prozess, damit der
// PAI-Prozess nie Code des Trainers lädt (Laufzeittrennung). Verwendet ausschließlich die Werkzeuge des jeweiligen Trainer-Stands:
// tests/load.js (Engine wie im Browser), tests/app-sim.js (Hände genau wie die Oberfläche), PT.stats.backupExport (Sicherung),
// PT.events (Ereignisstrom, ab 2.2), PT.equity / PT.eval (Referenzwerte der Trainer-Engine an festen Situationen).
// Aufruf: node tests/compat/pt-generate.cjs <PT_DIR> <Ausgabeordner> [Hände] [Seed]
// Eingabe: <Ausgabeordner>/input.json {spots:[{id,hero,villains:[..|'random'],board}], evalSets:[["Ah",...7]]}
// Ausgabe: backup.json, events.json (falls vorhanden), trainer.json (Metadaten, Referenzwerte, Entscheidungen des Trainer-Coaches).
'use strict';
const path = require('path');
const fs = require('fs');

const [ptDir, outDir, nArg, seedArg] = process.argv.slice(2);
if (!ptDir || !outDir) { console.error('Aufruf: node tests/compat/pt-generate.cjs <PT_DIR> <Ausgabeordner> [Hände] [Seed]'); process.exit(2); }
const N = Number(nArg) || 60, SEED = Number(seedArg) || 22022;
const input = JSON.parse(fs.readFileSync(path.join(outDir, 'input.json'), 'utf8'));
const PT = require(path.join(ptDir, 'tests', 'load.js')).load();
const sim = require(path.join(ptDir, 'tests', 'app-sim.js'));

const t0 = Date.now();
const hands = sim(PT, N, SEED);
const simMs = Date.now() - t0;

// Lerndaten wie in der App; ab 2.2 mit Vorher-Nachher-Test (neues Feld learning.pp), damit die Sicherung die neue Struktur enthält
const learning = PT.training.newLearning();
let pp = false;
if (typeof PT.training.prePostNew === 'function') { try { PT.training.prePostNew(learning, { now: 1700000000000 }); pp = Array.isArray(learning.pp) && learning.pp.length > 0; } catch (e) { pp = 'Fehler: ' + e.message; } }
const backupText = PT.stats.backupExport({ opponents: PT.stats.dbList(hands.db), hero: hands.hero, hands: hands.slice(), learning, settings: {}, table: null }, '2026-11-27T00:00:00.000Z');
fs.writeFileSync(path.join(outDir, 'backup.json'), backupText);
const own = PT.stats.dbImport(backupText); // Rundreise mit dem eigenen Import des Trainers

let events = null, eventsErr = null;
if (PT.events && typeof PT.events.build === 'function') {
  events = PT.events.build(hands);
  eventsErr = PT.events.validate(events);
  fs.writeFileSync(path.join(outDir, 'events.json'), JSON.stringify(events));
}

// Entscheidungen des Trainer-Coaches (nur für den beschreibenden Vergleich im Test, nie Eingabe der PAI-Engine)
const idMap = {};
const decisions = [];
for (const h of hands) {
  if (PT.benchmark && PT.benchmark.handId) idMap[PT.benchmark.handId(h)] = h.id;
  for (const d of h.decisions || []) {
    const v = d.snap && d.snap.view;
    decisions.push({
      hand: h.id, i: d.i, street: d.st, mode: d.mode || null,
      pot: v ? v.pot : null, toCall: v ? v.legal.toCall : null, callAmt: v ? v.legal.callAmt : null,
      minTo: v ? v.legal.minTo : null, maxTo: v ? v.legal.maxTo : null, canRaise: v ? !!v.legal.canRaise : null,
      need: d.need, eq: d.eq, rec: d.x ? { t: d.x.best.t, a: d.x.best.a } : null, recLabel: d.rec,
      chosen: d.x ? { t: d.x.ch.t, a: d.x.ch.a } : null,
    });
  }
}

// Referenzwerte der Trainer-Engine an festen Situationen (Eingabe vom PAI-Test, damit beide Seiten dieselben Spots rechnen)
const H = PT.hands;
const single = (cards) => { const w = PT.ranges.empty ? PT.ranges.empty() : new Float64Array(H.NC); const c = PT.parseCards(cards); w[H.comboIdx(c[0], c[1])] = 1; return w; };
const spots = input.spots.map((s) => {
  const ranges = s.villains.map((v) => (v === 'random' ? PT.ranges.full() : single(v)));
  // Frist 10 min statt der Live-Grenze der Stufe (6 s): sonst bricht die exakte Aufzählung unter Last ab und das Ergebnis hinge von der Last ab
  const t1 = Date.now();
  const r = PT.equity.equity({ hero: PT.parseCards(s.hero), board: s.board ? PT.parseCards(s.board) : [], ranges, level: 'tief', rng: PT.makeRng('compat-' + s.id), cache: false, deadline: PT.util.now() + 600000 });
  return { id: s.id, eq: r.eq, se: r.se, exact: !!r.exact, method: r.method, iters: r.iters, n: r.n, ms: Date.now() - t1 };
});
const evalScores = input.evalSets.map((cs) => PT.eval.evaluate(PT.parseCards(cs.join(''))));
const evalCats = evalScores.map((s) => PT.eval.CAT_NAME[PT.eval.category(s)]);

// VPIP/PFR je Gegner aus der Datenbank des Trainers (unabhängige Zählung des Trainers)
const stats = {};
for (const id of Object.keys(hands.db.opps)) { const st = hands.db.opps[id].stats; stats[id] = { vpip: st.vpip, pfr: st.pfr, hands: hands.db.opps[id].hands }; }

const bridgeFile = path.join(ptDir, 'assets', 'js', 'engine', 'pai-bridge.js');
const out = {
  version: PT.VERSION, build: PT.BUILD || null, backupVersion: JSON.parse(backupText).version, dbVersion: PT.stats.DB_VERSION,
  handFormat: [...new Set(hands.map((h) => h.v))], bridge: { file: fs.existsSync(bridgeFile), api: !!PT.paiBridge, channel: PT.paiBridge ? PT.paiBridge.CHANNEL : null, version: PT.paiBridge ? PT.paiBridge.VERSION : null },
  events: events ? { format: events.format, schema: events.schemaVersion, hands: events.hands, events: events.events, validate: eventsErr, channels: events.channels } : null,
  learningPP: pp, ownImport: { ok: own.ok, version: own.version, hands: own.hands ? own.hands.length : null, error: own.error || null },
  sim: { hands: hands.length, seed: SEED, ms: simMs }, idMap, decisions, spots, evalScores, evalCats, stats,
};
fs.writeFileSync(path.join(outDir, 'trainer.json'), JSON.stringify(out));
console.log(`Trainer ${PT.VERSION}: ${hands.length} Hände (${simMs} ms), Sicherung v${out.backupVersion}, Ereignisstrom ${events ? 'ja' : 'nein'}, Schnittstelle ${out.bridge.api ? 'ja' : 'nein'}`);
