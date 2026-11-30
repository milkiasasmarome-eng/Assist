// Kompatibilitätstest PAI ↔ PokerTrainer für einen festen Versionsstand (Arbeitspaket 13, Integration 0.4.0).
// Ablauf: (1) Der Generator tests/compat/pt-generate.cjs erzeugt in einem EIGENEN Prozess mit den Werkzeugen des Trainer-Stands
// Hände (tests/app-sim.js), eine Sicherung, ggf. den Ereignisstrom und Referenzwerte der Trainer-Engine. (2) Dieser Prozess lädt
// nur PAI-Code und prüft Import, Datenintegrität, Lecks, Kanaltrennung, Nachspielen mit der eigenen Regel-Engine, eigene
// Empfehlungen und den Vergleich der beiden Engines an festen Situationen.
// Aufruf: PT_DIR=<Arbeitsbaum des Trainers> PT_LABEL=<Name> [PT_HANDS=40] [PT_MAXDEC=150] node tests/compat-pokertrainer.mjs
// Ergebnis: tests/results/integration-0.4/compat-<Name>.json; Rohdaten (nicht versioniert) unter PT_RAW (Standard /tmp/pai-compat/<Name>).
// Status je Prüfung: "bestanden" | "fehlgeschlagen" | "nicht anwendbar" (Funktion im Stand nicht vorhanden) | "beschreibend".
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { loadavg, cpus } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { Rng } from '../src/core/rng.js';
import { parseCards } from '../src/core/cards.js';
import { VERSION } from '../src/core/version.js';
import { fromPokerTrainerBackup } from '../src/data/adapters/pokertrainer.js';
import { fnv1aHex } from '../src/data/adapters/pokertrainer-events.js';
import { decisionEventsFromHand } from '../src/coach/replay.js';
import { decisionEventsFromTrainerEvents } from '../src/data/adapters/pokertrainer-events.js';
import { computeDecision } from '../src/coach/compute.js';
import { fromTrainerDecision } from '../src/strategy/view.js';
import { createMlFold } from '../src/strategy/ml-bridge.js';
import { equity } from '../src/math/equity.js';
import { evaluate, categoryName } from '../src/math/evaluator.js';
import { extractHand } from '../src/memory/extract.js';
import { OpponentMemory } from '../src/memory/memory.js';
import { MemoryBackend } from '../src/memory/backends/memory.js';

const ROOT = resolve(new URL('../', import.meta.url).pathname);
const PT_DIR = resolve(process.env.PT_DIR || '/home/claude/pokertrainer');
const LABEL = (process.env.PT_LABEL || 'stand').replace(/[^A-Za-z0-9_.\-]/g, '');
const NH = Number(process.env.PT_HANDS) || 40, SEED = 22022, MAXDEC = Number(process.env.PT_MAXDEC) || 150;
const RAW = process.env.PT_RAW || `/tmp/pai-compat/${LABEL}`;
const NOW = 1700000000000;
const git = (dir, ...a) => { try { return execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim(); } catch { return null; } };
const load0 = loadavg()[0];

// ---------- Eingabe: feste Situationen und Zufallshände für die Handbewertung (seedbar, beide Engines rechnen dieselben) ----------
const SPOTS = [
  { id: 'E1', what: 'Preflop Hand gegen Hand (Coinflip AKs/QQ)', hero: 'AhKh', villains: ['QsQd'], board: '' },
  { id: 'E2', what: 'Preflop AA gegen KK', hero: 'AsAd', villains: ['KcKh'], board: '' },
  { id: 'E3', what: 'Preflop kleines Paar gegen AK', hero: '2c2d', villains: ['AhKs'], board: '' },
  { id: 'E4', what: 'Flop Draw gegen Overpair', hero: 'JhTh', villains: ['AcAd'], board: 'Qh9h2c' },
  { id: 'E5', what: 'Flop Backdoor gegen Top Pair', hero: '7c8c', villains: ['AhKd'], board: 'As9c2d' },
  { id: 'E6', what: 'Flop Split Pot (gleiche Hand)', hero: 'AhKd', villains: ['AcKs'], board: 'QhJd2s' },
  { id: 'E7', what: 'Flop gegen zufällige Hand', hero: 'AhQd', villains: ['random'], board: 'Ks7c2h' },
  { id: 'E8', what: 'Turn gegen zufällige Hand', hero: '9s8s', villains: ['random'], board: 'Ts7d2c5h' },
  { id: 'E9', what: 'River gegen zufällige Hand', hero: 'KdQd', villains: ['random'], board: 'JdTc4d3s2h' },
  { id: 'E10', what: 'Preflop AKs gegen zufällige Hand (Monte Carlo)', hero: 'AhKh', villains: ['random'], board: '' },
  { id: 'E11', what: 'Preflop Dreiweg AA/KK/QQ', hero: 'AhAd', villains: ['KsKc', 'QhQc'], board: '' },
];
const RANKS = '23456789TJQKA', SUITS = 'cdhs';
const DECK = [...RANKS].flatMap((r) => [...SUITS].map((s) => r + s));
const rng = new Rng('compat-eval-0.4');
const evalSets = [];
for (let i = 0; i < 20000; i++) { const d = DECK.slice(); for (let k = 0; k < 7; k++) { const j = k + Math.floor(rng.next() / 4294967296 * (52 - k)); [d[k], d[j]] = [d[j], d[k]]; } evalSets.push(d.slice(0, 7)); }
const input = { spots: SPOTS.map(({ id, hero, villains, board }) => ({ id, hero, villains, board })), evalSets };
const inputHash = fnv1aHex(JSON.stringify(input));

// ---------- (1) Generator im eigenen Prozess (mit Wiederverwendung, wenn Stand, Umfang und Eingabe gleich sind) ----------
const commit = git(PT_DIR, 'rev-parse', 'HEAD');
const ptDirty = (git(PT_DIR, 'status', '--porcelain', '--', 'assets', 'index.html', 'sw.js', 'tests/load.js', 'tests/app-sim.js') || '').split('\n').filter(Boolean);
mkdirSync(RAW, { recursive: true });
const runKey = { commit, NH, SEED, inputHash, ptDirty };
let reuse = false;
try { reuse = isDeepStrictEqual(JSON.parse(readFileSync(join(RAW, 'run.json'), 'utf8')), runKey) && existsSync(join(RAW, 'trainer.json')); } catch { reuse = false; }
let genMs = 0;
if (!reuse) {
  writeFileSync(join(RAW, 'input.json'), JSON.stringify(input));
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [join(ROOT, 'tests/compat/pt-generate.cjs'), PT_DIR, RAW, String(NH), String(SEED)], { stdio: 'inherit' });
  genMs = Date.now() - t0;
  if (r.status !== 0) { console.error('Generator fehlgeschlagen'); process.exit(1); }
  writeFileSync(join(RAW, 'run.json'), JSON.stringify(runKey));
}
const T = JSON.parse(readFileSync(join(RAW, 'trainer.json'), 'utf8'));
const backup = JSON.parse(readFileSync(join(RAW, 'backup.json'), 'utf8'));
const events = existsSync(join(RAW, 'events.json')) && T.events ? JSON.parse(readFileSync(join(RAW, 'events.json'), 'utf8')) : null;

const checks = [];
const add = (id, name, status, info = '', data = undefined) => checks.push({ id, name, status, info, ...(data === undefined ? {} : { data }) });
const pass = (id, name, cond, info, data) => add(id, name, cond ? 'bestanden' : 'fehlgeschlagen', info, data);
const na = (id, name, why) => add(id, name, 'nicht anwendbar', why);

// ---------- (2) Sicherung ----------
let conv = null;
try { conv = fromPokerTrainerBackup(backup, { file: 'compat.json', importedAt: NOW }); } catch (e) { conv = { error: e.message }; }
pass('K1', `Sicherung: PAI-Adapter liest Format „${backup.format}“ Version ${backup.version} (Trainer ${T.version}), Prüfsumme`, !conv.error && conv.meta.version === T.backupVersion && conv.meta.checksum === 'ok',
  conv.error || `Version ${conv.meta.version}, Prüfsumme ${conv.meta.checksum}, Trainer-eigener Import: ${T.ownImport.ok ? 'ok' : T.ownImport.error}`);
const srcHands = backup.payload.hands;
if (!conv.error) {
  pass('K2', 'Sicherung: alle Hände übernommen und nach eigener Prüfung gültig', conv.errors.length === 0 && conv.hands.length === srcHands.length - conv.meta.trainingSkipped && conv.hands.length === T.sim.hands,
    `${conv.hands.length} von ${srcHands.length} Händen, ${conv.errors.length} Fehler${conv.errors[0] ? ` (${conv.errors[0].error})` : ''}, Trainingshände übersprungen: ${conv.meta.trainingSkipped}`);
  const byId = new Map(srcHands.map((h) => [`pokertrainer:${h.id}`, h]));
  let integ = 0;
  for (const h of conv.hands) { const s = byId.get(h.id); if (!s || h.actions.length !== s.actions.length || h.board.join('') !== (s.board || []).join('') || h.heroCards !== s.hero || h.hero !== s.heroSeat) integ++; }
  pass('K3', 'Datenintegrität: Aktionen, Board, eigene Karten und Platz je Hand unverändert', integ === 0, `${integ} Abweichungen in ${conv.hands.length} Händen`);
  // Lecks: fremde Karten nur aus aufgedeckten Blättern; keine Coach-, Lern-, Gegner- oder Seed-Daten des Trainers
  let leak = 0; const bad = [];
  const FORBIDDEN = ['decisions', 'snap', 'opps', 'grade', 'score', 'evs', 'rec', 'learning', 'oracle', 'seed', 'tseed', 'types', 'session', 'tags'];
  const keysDeep = (o, out = new Set()) => { if (Array.isArray(o)) o.forEach((x) => keysDeep(x, out)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { out.add(k); keysDeep(v, out); } return out; };
  for (const h of conv.hands) {
    const s = byId.get(h.id), shown = new Set((s.shown || []).map((x) => x.seat));
    for (const x of h.shown) if (!shown.has(x.seat)) leak++;
    const ks = keysDeep(h); for (const f of FORBIDDEN) if (ks.has(f)) { leak++; if (bad.length < 3) bad.push(f); }
  }
  pass('K4', 'Keine verdeckten Karten, kein oracle, keine Coach-/Lern-/Seed-Daten des Trainers in PAI-Händen', leak === 0, `${leak} Funde${bad.length ? ` (${bad.join(', ')})` : ''}`);
  const mem = await OpponentMemory.open(new MemoryBackend());
  const i1 = await mem.ingest(conv.hands), i2 = await mem.ingest(conv.hands);
  pass('K5', 'Gegnergedächtnis: Import, erneuter Import nur Dubletten, keine Konflikte', i1.added === conv.hands.length && i1.rejected.length === 0 && i2.duplicates === conv.hands.length && i2.added === 0 && i1.conflicts.length + i2.conflicts.length === 0,
    JSON.stringify({ added: i1.added, rejected: i1.rejected.length, again: { added: i2.added, duplicates: i2.duplicates }, conflicts: i1.conflicts.length + i2.conflicts.length }));
}

// ---------- (3) Nachspielen der Entscheidungen aus der Sicherung mit der eigenen Regel-Engine ----------
const tDec = new Map(T.decisions.map((d) => [`${d.hand}|${d.i}`, d]));
const replay = new Map();
if (!conv.error) {
  let n = 0, same = 0, err = 0; const ex = [];
  for (const h of conv.hands) for (const { event, actual } of decisionEventsFromHand(h)) {
    const key = `${h.source.handId}|${event.actions.length}`;
    replay.set(key, { event, actual });
    const td = tDec.get(key); if (!td) continue; n++;
    try {
      const L = fromTrainerDecision(event, 'pokertrainer').legal;
      const ok = L.pot === td.pot && L.toCall === td.callAmt && L.canRaise === td.canRaise && (!L.canRaise || (L.minTo === td.minTo && L.maxTo === td.maxTo));
      if (ok) same++; else if (ex.length < 3) ex.push(`${key}: PAI ${L.pot}/${L.toCall}/${L.minTo}-${L.maxTo}, Trainer ${td.pot}/${td.callAmt}/${td.minTo}-${td.maxTo}`);
    } catch (e) { err++; if (ex.length < 3) ex.push(`${key}: ${e.message}`); }
  }
  pass('K6', 'Nachspielen (Sicherung) mit eigener Regel-Engine: Pot, Call-Betrag, Raise-Grenzen = Trainer', n === T.decisions.length && same === n && err === 0, `${same}/${n} gleich, ${err} Fehler, Trainer-Entscheidungen ${T.decisions.length}${ex.length ? ` – ${ex.join(' | ')}` : ''}`);
}

// ---------- (4) Ereignisstrom (ab 2.2) ----------
let evDec = null;
const CORE = ['heroSeat', 'heroCards', 'board', 'street', 'button', 'sb', 'bb', 'seats', 'actions'];
const coreOf = (e) => Object.fromEntries(CORE.map((k) => [k, e[k]]));
if (!events) {
  for (const [id, n] of [['K7', 'Ereignisstrom: Trainer-Prüfung und PAI-Adapter'], ['K8', 'Ereignisstrom und Sicherung ergeben dieselben Entscheidungsereignisse'], ['K9', 'Kanaltrennung: veränderte Trainer-Empfehlungen ändern PAI-Eingabe und -Empfehlung nicht'], ['K10', 'Leckprüfung des Adapters: manipulierte Ereignisse werden abgelehnt']]) na(id, n, `Stand ${T.version} hat keinen Ereignisstrom (PT.events erst ab 2.2)`);
} else {
  const r = decisionEventsFromTrainerEvents(events);
  evDec = r;
  const complete = events.payload.reduce((a, h) => a + h.events.filter((e) => e.complete).length, 0);
  pass('K7', `Ereignisstrom „${events.format}“ Schema ${events.schemaVersion}: Trainer-Prüfung und PAI-Adapter (mit Regel-Engine-Abgleich)`, T.events.validate === null && r.meta.hashOk && r.errors.length === 0 && r.decisions.length === complete && complete > 0,
    `Trainer-Prüfung: ${T.events.validate ?? 'ok'}, Prüfsumme ${r.meta.hashOk ? 'ok' : 'falsch'}, ${r.decisions.length}/${complete} vollständige Entscheidungen, ${r.meta.incomplete} unvollständige, ${r.errors.length} Fehler${r.errors[0] ? ` (${r.errors[0].error})` : ''}`);
  let n = 0, same = 0; const ex = [];
  for (const d of r.decisions) {
    const [hid, ai] = d.event.decisionId.split('-A');
    const rec = T.idMap[hid]; const rp = rec && replay.get(`${rec}|${ai}`);
    n++;
    if (rp && isDeepStrictEqual(coreOf(d.event), coreOf(rp.event)) && rp.actual.t === d.actual.t && (!['bet', 'raise'].includes(d.actual.t) || rp.actual.a === d.actual.a)) same++;
    else if (ex.length < 2) ex.push(`${d.event.decisionId}: ${rp ? JSON.stringify(Object.keys(coreOf(d.event)).filter((k) => !isDeepStrictEqual(d.event[k], rp.event[k]))) : 'keine Gegenstücke'}`);
  }
  pass('K8', 'Ereignisstrom und Sicherung ergeben dieselben Entscheidungsereignisse (zwei Exportwege, gleiche Information)', n > 0 && same === n, `${same}/${n} gleich${ex.length ? ` – ${ex.join(' | ')}` : ''}`);
  // Kanaltrennung: Inhalt des Trainer-Kanals verfälschen ⇒ Ausgabe des Adapters byteweise gleich
  const mut = structuredClone(events);
  for (const h of mut.payload) for (const e of h.events) if (e.recommendations && e.recommendations['pokertrainer-coach']) e.recommendations['pokertrainer-coach'] = { engine: 'pokertrainer-coach', action: { type: 'fold', amount: null, label: 'Fold' }, equity: 0.01, alternatives: [], softwareVersion: 'x', modelVersion: 'x', mode: 'x' };
  for (const h of mut.payload) for (const e of h.events) if (e.observed) e.observed.opponents = [];
  mut.contentHash = fnv1aHex(JSON.stringify(mut.payload));
  const r2 = decisionEventsFromTrainerEvents(mut);
  const outClean = JSON.stringify(r.decisions), outMut = JSON.stringify(r2.decisions);
  pass('K9', 'Kanaltrennung: veränderte Trainer-Empfehlungen und Trainer-Gegnerwerte ändern die PAI-Eingabe nicht; Kanal „pai“ in der Trainer-Datei leer', outClean === outMut && !/pokertrainer-coach|recommendations|opponents|alternatives/.test(outClean) && events.payload.every((h) => h.events.every((e) => e.recommendations.pai === null)),
    `Ausgabe gleich: ${outClean === outMut}, Trainer-Felder in PAI-Eingabe: ${/pokertrainer-coach|recommendations|opponents|alternatives/.test(outClean)}`);
  // Leckprüfung: je Mutation muss genau das betroffene Ereignis abgelehnt bzw. die Datei verworfen werden
  const target = () => { const m = structuredClone(events); const h = m.payload.find((x) => x.events.some((e) => e.complete && e.observed.board.length < 5)); return { m, e: h.events.find((e) => e.complete && e.observed.board.length < 5) }; };
  const rehash = (m) => { m.contentHash = fnv1aHex(JSON.stringify(m.payload)); return m; };
  const rejectsOne = (m) => { try { const x = decisionEventsFromTrainerEvents(rehash(m)); return x.errors.length === 1 && x.decisions.length === r.decisions.length - 1 ? x.errors[0].error : false; } catch (er) { return `Datei: ${er.message}`; } };
  const muts = {};
  { const { m, e } = target(); const opp = e.observed.publicView.players.find((p) => p.seat !== e.observed.heroSeat); opp.cards = [0, 1]; muts['verdeckte Karten (publicView)'] = rejectsOne(m); }
  { const { m, e } = target(); const opp = e.observed.publicView.players.find((p) => p.seat !== e.observed.heroSeat); opp.holeCards = 'AsAd'; muts['verdeckte Karten (anderer Feldname)'] = rejectsOne(m); }
  { const { m, e } = target(); e.observed.board.push(DECK.find((c) => !e.observed.board.includes(c) && !e.observed.holeCards.includes(c))); muts['Boardkarte späterer Straße'] = rejectsOne(m); }
  { const { m, e } = target(); e.observed.publicView.actions.push({ st: 0, s: 1, t: 'fold', a: 0 }); muts['spätere Aktion'] = rejectsOne(m); }
  { const { m, e } = target(); e.recommendations.pai = { engine: 'x' }; muts['Kanal „pai“ vom Trainer gefüllt'] = rejectsOne(m); }
  { const { m, e } = target(); e.observed.oracle = { holes: {} }; muts['Feld oracle'] = (() => { try { decisionEventsFromTrainerEvents(rehash(m)); return false; } catch (er) { return er.message; } })(); }
  { const m = structuredClone(events); m.payload[0].events.pop(); muts['Prüfsumme (Datei verändert)'] = (() => { try { decisionEventsFromTrainerEvents(m); return false; } catch (er) { return er.message; } })(); }
  { const m = structuredClone(events); m.schemaVersion = 2; muts['unbekannte Schema-Version'] = (() => { try { decisionEventsFromTrainerEvents(m); return false; } catch (er) { return er.message; } })(); }
  { const { m, e } = target(); e.observed.potTotal += 100; muts['Pot widerspricht Regel-Engine'] = rejectsOne(m); }
  const failed = Object.entries(muts).filter(([, v]) => !v).map(([k]) => k);
  pass('K10', 'Leckprüfung des Adapters: manipulierte Ereignisse werden mit Grund abgelehnt (9 Mutationen)', failed.length === 0, failed.length ? `nicht erkannt: ${failed.join(', ')}` : 'alle erkannt', muts);
}

// ---------- (5) PAI-Empfehlungen (eigene Engine, Standardkonfiguration wie im Browser-Coach) ----------
const ml = await createMlFold({ subdir: (await import('../src/strategy/config.js')).configFor(true).mlRegistry });
const source = evDec ? 'Ereignisstrom' : 'Sicherung (Nachspielen)';
const list = evDec
  ? evDec.decisions.map((d) => { const [hid, ai] = d.event.decisionId.split('-A'); return { key: `${T.idMap[hid]}|${ai}`, event: d.event }; })
  : [...replay.entries()].map(([key, v]) => ({ key, event: v.event }));
const rows = []; let cErr = 0; const lat = [];
for (const { key, event } of list.slice(0, MAXDEC)) {
  const td = tDec.get(key);
  const t0 = performance.now();
  try {
    const { result } = computeDecision(event, { ns: 'pokertrainer', profiles: {}, ml, now: NOW });
    lat.push(performance.now() - t0);
    rows.push({ key, street: event.street, pai: { type: result.action.type, to: result.action.to ?? null, eq: result.equity.value, need: result.potOdds ? result.potOdds.breakEven : null, engine: result.engine, method: result.method, config: result.config.strategy },
      trainer: td ? { type: td.rec ? td.rec.t : null, to: td.rec ? td.rec.a : null, eq: td.eq, need: td.need, mode: td.mode } : null });
  } catch (e) { cErr++; rows.push({ key, error: e.message }); }
}
lat.sort((a, b) => a - b);
const q = (p) => (lat.length ? Math.round(lat[Math.min(lat.length - 1, Math.floor(p * lat.length))]) : null);
const ok = rows.filter((x) => !x.error);
pass('C1', `PAI-Empfehlungen aus eigener Engine für alle Entscheidungen (Quelle: ${source})`, cErr === 0 && ok.length === Math.min(list.length, MAXDEC) && ok.length > 0 && ok.every((x) => x.pai.method === 'model' && /^pai-g-/.test(x.pai.engine)),
  `${ok.length}/${Math.min(list.length, MAXDEC)} berechnet, ${cErr} Fehler, Engine ${ok[0] ? ok[0].pai.engine : '–'}, Konfiguration ${ok[0] ? ok[0].pai.config : '–'} (ML ${ml.version}, ${ml.source}), ohne Gegnerprofile; Rechenzeit Median ${q(0.5)} ms, p95 ${q(0.95)} ms (unter Last, Lastmittel ${load0.toFixed(1)} auf ${cpus().length} Kernen)`);

// ---------- (6) Vergleich der Engines (unabhängige Implementierungen) ----------
// E1 Equity an festen Situationen
const eqRows = SPOTS.map((s) => {
  const t = T.spots.find((x) => x.id === s.id);
  const players = [s.hero, ...s.villains];
  const p = equity({ players, board: s.board, seed: `compat-${s.id}`, precision: 0.001, maxSims: 2000000, maxMs: 120000 });
  const pe = p.equity[0], pse = p.method === 'exact' ? 0 : p.ci95[0] / 1.959963984540054;
  const tse = t.exact ? 0 : t.se;
  const d = pe - t.eq, sig = Math.hypot(pse, tse);
  const okRow = sig === 0 ? Math.abs(d) <= 1e-9 : Math.abs(d) <= 4 * sig;
  return { id: s.id, what: s.what, hero: s.hero, villains: s.villains.join(','), board: s.board, pai: +pe.toFixed(6), paiMethod: p.method, trainer: +t.eq.toFixed(6), trainerMethod: t.method, diff: +d.toFixed(6), tol: sig === 0 ? 1e-9 : +(4 * sig).toFixed(6), ok: okRow };
});
pass('E1', 'Equity an 11 festen Situationen: PAI und Trainer (exakt gegen exakt ≤ 1e-9, sonst ≤ 4 σ)', eqRows.every((x) => x.ok), `größte Abweichung exakt/exakt ${Math.max(0, ...eqRows.filter((x) => x.tol === 1e-9).map((x) => Math.abs(x.diff))).toExponential(1)}, Monte Carlo ${Math.max(0, ...eqRows.filter((x) => x.tol !== 1e-9).map((x) => Math.abs(x.diff))).toFixed(4)}`, eqRows);
// E2 Handbewertung
const CAT = { Pair: 'One Pair' };
let ordBad = 0, catBad = 0;
const ps = evalSets.map((cs) => evaluate(parseCards(cs.join(''))));
for (let i = 0; i < ps.length; i++) {
  if (categoryName(ps[i]) !== (CAT[T.evalCats[i]] || T.evalCats[i])) catBad++;
  if (i > 0 && Math.sign(ps[i] - ps[i - 1]) !== Math.sign(T.evalScores[i] - T.evalScores[i - 1])) ordBad++;
}
pass('E2', 'Handbewertung: Kategorie und Rangfolge auf 20.000 zufälligen 7-Karten-Händen gleich', ordBad === 0 && catBad === 0, `${catBad} Kategorie-, ${ordBad} Rangfolge-Abweichungen (19.999 Paarvergleiche)`);
// E3 Pot Odds: PAI-Engine (gewinnbarer Pot) gegen Trainer-Coach (need, auf 3 Stellen gerundet)
const po = ok.filter((x) => x.trainer);
const both = po.filter((x) => x.pai.need != null && x.trainer.need != null), onlyPai = po.filter((x) => x.pai.need != null && x.trainer.need == null), onlyT = po.filter((x) => x.pai.need == null && x.trainer.need != null);
const poDev = both.map((x) => ({ key: x.key, pai: +x.pai.need.toFixed(5), trainer: x.trainer.need, diff: +(x.pai.need - x.trainer.need).toFixed(5) })).filter((x) => Math.abs(x.diff) > 0.0005 + 1e-12);
const unopened = onlyPai.filter((x) => x.street === 0).length;
pass('E3', 'Pot Odds (benötigte Equity): PAI-Engine und Trainer-Coach gleich (Rundung des Trainers ±0,0005)', poDev.length === 0 && onlyT.length === 0 && both.length > 0,
  `${both.length} verglichen, ${poDev.length} Abweichungen; nur PAI: ${onlyPai.length} (davon preflop ${unopened}: Trainer meldet im ungeöffneten Pot bewusst keine Pot Odds), nur Trainer: ${onlyT.length}`, { deviations: poDev.slice(0, 10), onlyPai: onlyPai.slice(0, 10).map((x) => ({ key: x.key, street: x.street, pai: +x.pai.need.toFixed(4) })) });
// E4 VPIP/PFR
let cmp = 0, diff = 0; const exv = [];
if (!conv.error) {
  const pc = {};
  for (const h of conv.hands) for (const o of extractHand(h).values()) { const id = o.key.split('/')[1]; const c = pc[id] || (pc[id] = { vpip: [0, 0], pfr: [0, 0] }); for (const s of ['vpip', 'pfr']) if (o.stats[s]) { c[s][0] += o.stats[s][0]; c[s][1] += o.stats[s][1]; } }
  for (const [id, t] of Object.entries(T.stats)) { const p = pc[id]; if (!p) continue; for (const s of ['vpip', 'pfr']) { cmp++; if (t[s][0] !== p[s][0] || t[s][1] !== p[s][1]) { diff++; if (exv.length < 3) exv.push(`${id} ${s} Trainer ${t[s].join('/')} PAI ${p[s].join('/')}`); } } }
}
pass('E4', 'Kennzahlen VPIP/PFR je Gegner: unabhängige Zählung beider Systeme gleich', cmp > 0 && diff === 0, `${cmp} Vergleiche, ${diff} Abweichungen${exv.length ? ` (${exv.join('; ')})` : ''}`);
// C2 Empfehlungen: beschreibend (zwei verschiedene Modelle; kein Kriterium „richtig“)
const cls = (t) => (t === 'fold' ? 'Fold' : t === 'check' || t === 'call' ? 'passiv' : t === 'bet' || t === 'raise' ? 'aggressiv' : '–');
const cmpRows = ok.filter((x) => x.trainer && x.trainer.type);
const sameType = cmpRows.filter((x) => x.pai.type === x.trainer.type).length, sameCls = cmpRows.filter((x) => cls(x.pai.type) === cls(x.trainer.type)).length;
const sameSize = cmpRows.filter((x) => x.pai.type === x.trainer.type && (x.pai.to ?? null) === (x.trainer.to ?? null)).length;
const eqd = cmpRows.filter((x) => x.trainer.eq != null).map((x) => Math.abs(x.pai.eq - x.trainer.eq));
const byStreet = [0, 1, 2, 3].map((st) => { const r = cmpRows.filter((x) => x.street === st); return { street: ['Preflop', 'Flop', 'Turn', 'River'][st], n: r.length, sameClass: r.filter((x) => cls(x.pai.type) === cls(x.trainer.type)).length }; });
const matrix = {}; for (const x of cmpRows) { const k = `${cls(x.trainer.type)}→${cls(x.pai.type)}`; matrix[k] = (matrix[k] || 0) + 1; }
add('C2', 'Trainer-Coach und PAI-Empfehlung getrennt berechnet, beschreibender Vergleich (kein Bestehenskriterium)', 'beschreibend',
  `${cmpRows.length} Entscheidungen: gleiche Aktion ${sameType} (${Math.round(100 * sameType / Math.max(1, cmpRows.length))} %), gleiche Klasse ${sameCls} (${Math.round(100 * sameCls / Math.max(1, cmpRows.length))} %), gleiche Aktion und Größe ${sameSize}; |Equity PAI − Trainer| Mittel ${(eqd.reduce((a, b) => a + b, 0) / Math.max(1, eqd.length)).toFixed(3)}, Max ${Math.max(0, ...eqd).toFixed(3)} (beide gegen jeweils eigene Range-Modelle)`,
  { byStreet, matrix, trainerModes: [...new Set(cmpRows.map((x) => x.trainer.mode))] });

// ---------- (7) Unabhängigkeit ----------
pass('U1', 'Laufzeittrennung: kein Trainer-Code im PAI-Prozess (Trainer nur im Kindprozess des Generators)', typeof globalThis.PT === 'undefined' && typeof globalThis.PTUI === 'undefined', `globalThis.PT: ${typeof globalThis.PT}`);
const walk = (d, ext, out = []) => { if (!existsSync(d)) return out; for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p, ext, out); else if (ext.some((e) => p.endsWith(e))) out.push(p); } return out; };
const paiSrc = walk(join(ROOT, 'src'), ['.js']);
const paiBad = [];
for (const f of paiSrc) {
  const s = readFileSync(f, 'utf8');
  for (const m of s.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith('node:')) continue;
    if (!spec.startsWith('.')) { paiBad.push(`${relative(ROOT, f)}: ${spec}`); continue; }
    const tgt = resolve(dirname(f), spec); if (!tgt.startsWith(join(ROOT, 'src') + '/')) paiBad.push(`${relative(ROOT, f)}: ${spec}`);
  }
  if (/globalThis\.PT\b|window\.PT\b|self\.PT\b|assets\/js\/engine|importScripts/.test(s)) paiBad.push(`${relative(ROOT, f)}: Verweis auf Trainer-Laufzeit`);
}
const ptFiles = [...walk(join(PT_DIR, 'assets'), ['.js']), join(PT_DIR, 'index.html'), join(PT_DIR, 'sw.js')].filter(existsSync);
const ptBad = [], ptComment = [];
// Code ohne Kommentare prüfen (Kommentare dürfen PAI erwähnen, z. B. Formatbeschreibungen); Kommentarverweise getrennt ausweisen
const PAI_REF = /\/assist\/|src\/(coach|strategy|math|memory|data|ml)\/|pai-g-|computeDecision|fromPokerTrainerBackup|OpponentMemory/;
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:'"\\`])\/\/.*$/gm, '$1');
for (const f of ptFiles) {
  const s = readFileSync(f, 'utf8'), code = stripComments(s);
  if (PAI_REF.test(code)) ptBad.push(relative(PT_DIR, f)); else if (PAI_REF.test(s)) ptComment.push(relative(PT_DIR, f));
  for (const m of code.matchAll(/importScripts\(([^)]*)\)/g)) if (/https?:|\/assist|\.\.\//.test(m[1])) ptBad.push(`${relative(PT_DIR, f)}: importScripts ${m[1].slice(0, 60)}`);
}
pass('U2', 'Statische Unabhängigkeit: PAI-Quellen importieren nur eigene Module; Trainer-Code verweist nicht auf PAI', paiBad.length === 0 && ptBad.length === 0,
  `${paiSrc.length} PAI-Dateien, ${ptFiles.length} Trainer-Dateien; Funde PAI: ${paiBad.slice(0, 3).join('; ') || 'keine'}, Trainer-Code: ${ptBad.slice(0, 3).join('; ') || 'keine'}${ptComment.length ? ` (Erwähnung nur in Kommentaren: ${ptComment.join(', ')})` : ''}`);
const ORACLE_OK = new Set(['src/sim/table.js', 'src/data/hand.js', 'src/memory/import-history.js', 'src/patterns/targeted.js', 'src/benchmark/format.js', 'src/benchmark/session.js', 'src/data/adapters/pokertrainer-events.js',
  // 0.4.0: Ablehnung in Wiederherstellung und Integritätsprüfung (Prüfbericht D, H-1); Benchmark-Validator (System C) prüft Referenzfelder
  'src/memory/memory.js', 'src/benchmark/validator/records.js']);
const oracleUse = paiSrc.filter((f) => /oracle/.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f));
pass('U3', '`oracle` nur im Simulator (Erzeugung), in Referenz-/Benchmark-Prüfungen und in Ablehnungen; nicht in Coach, Strategie, ML, Gedächtnis-Auswertung', oracleUse.every((f) => ORACLE_OK.has(f)) && !oracleUse.some((f) => /src\/(coach|strategy|ml)\//.test(f)), oracleUse.join(', '));

// ---------- Ergebnis ----------
const counts = checks.reduce((a, c) => { a[c.status] = (a[c.status] || 0) + 1; return a; }, {});
for (const c of checks) console.log(`${c.status.toUpperCase().padEnd(16)} ${c.id} ${c.name}${c.info ? ` – ${c.info}` : ''}`);
console.log(JSON.stringify(counts));
mkdirSync(join(ROOT, 'tests/results/integration-0.4'), { recursive: true });
const result = {
  date: new Date().toISOString(), label: LABEL,
  pai: { version: VERSION, commit: git(ROOT, 'rev-parse', 'HEAD'), uncommitted: (git(ROOT, 'status', '--porcelain', '--', 'src', 'tests') || '').split('\n').filter(Boolean).length },
  trainer: { dir: PT_DIR, commit, uncommittedEngineFiles: ptDirty, version: T.version, build: T.build, backupVersion: T.backupVersion, dbVersion: T.dbVersion, handFormat: T.handFormat, bridge: T.bridge, events: T.events, learningPP: T.learningPP },
  sample: { hands: T.sim.hands, seed: T.sim.seed, decisions: T.decisions.length, generatorReused: reuse, generatorMs: genMs || null, trainerSimMs: T.sim.ms },
  load: { loadavg1: +load0.toFixed(2), cores: cpus().length, note: 'Zeitangaben unter Last (parallele Strategie-Simulationen), nicht als Leistungsnachweis zu werten' },
  counts, checks, rows,
};
writeFileSync(join(ROOT, `tests/results/integration-0.4/compat-${LABEL}.json`), JSON.stringify(result, null, 1));
process.exit(checks.some((c) => c.status === 'fehlgeschlagen') ? 1 : 0);
