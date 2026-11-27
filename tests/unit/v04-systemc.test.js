// Modul J 0.4.0 – System-C-Prototyp (unabhängiger Offline-Validator), Arbeitspaket 12.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import * as SC from '../../src/benchmark/validator/index.js';
import { generateReferenceCases, RANKING_EDGE_CASES, SIDEPOT_HAND_CASES, LEGALITY_HAND_CASES, runScript, randomHand } from '../../src/benchmark/validator/generate.js';
// nur zum Vergleich (der Test darf PAI laden, der Prototyp nicht)
import { evaluate as paiEvaluate } from '../../src/math/evaluator.js';
import { studentTQuantile as paiTQuantile } from '../../src/math/statistics.js';

const DIR = resolve(new URL('../../src/benchmark/validator/', import.meta.url).pathname);
const IMPORT_RE = /(?:^|[\s;])(?:import|export)\s[^'"`]*?from\s*['"`]([^'"`]+)['"`]|(?:^|[\s;])import\s*['"`]([^'"`]+)['"`]|import\s*\(\s*([^)]*)\)|require\s*\(\s*([^)]*)\)/gm;

/** Liefert unzulässige Importe einer Quelldatei des Validators (alles außerhalb des Validator-Ordners). */
function foreignImports(file, src) {
  const bad = [];
  for (const m of src.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2];
    if (m[3] !== undefined || m[4] !== undefined) { bad.push(`dynamisch: ${(m[3] ?? m[4]).trim()}`); continue; }
    if (!spec.startsWith('./')) { bad.push(spec); continue; }
    const target = resolve(dirname(file), spec);
    if (dirname(target) !== DIR) bad.push(spec);
  }
  return bad;
}

test('V4-SC1 Unabhängigkeit: Validator-Dateien importieren nur einander (keine PAI-Module, keine Laufzeitabhängigkeit)', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 10, 'erwartete Validator-Dateien fehlen');
  let imports = 0;
  for (const f of files) {
    const p = join(DIR, f), src = readFileSync(p, 'utf8');
    imports += [...src.matchAll(IMPORT_RE)].length;
    assert.deepEqual(foreignImports(p, src), [], `${f} importiert außerhalb von src/benchmark/validator`);
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1'); // ohne Kommentare
    assert.doesNotMatch(code, /(math|strategy|data|core|memory|patterns|ml|coach)\/[a-z0-9-]+\.js/, `${f} verweist auf PAI-Module`);
  }
  assert.ok(imports > 10, 'Importprüfung hat keine Importe gefunden (Prüfung defekt?)');
  // Gegenprobe: die Prüfung erkennt verbotene Importe
  const fake = join(DIR, 'x.js');
  assert.deepEqual(foreignImports(fake, "import { equity } from '../../math/equity.js';\nimport { Rng } from '../../core/rng.js';"), ['../../math/equity.js', '../../core/rng.js']);
  assert.equal(foreignImports(fake, "const m = await import('../../strategy/engine.js');").length, 1);
  assert.equal(foreignImports(fake, "export * from '../session.js';").length, 1);
  assert.deepEqual(foreignImports(fake, "import { a } from './cards.js';"), []);
});

test('V4-SC2 Handbewertung: 5-Karten-Vollenumeration = geschlossene Kombinatorik, 7.462 Klassen; Randfälle; Ordnung wie PAI', () => {
  const C = SC.binom;
  const want = [(C(13, 5) - 10) * (4 ** 5 - 4), 13 * 6 * C(12, 3) * 64, C(13, 2) * 36 * 11 * 4, 13 * 4 * C(12, 2) * 16, 10 * (4 ** 5 - 4), (C(13, 5) - 10) * 4, 13 * 4 * 12 * 6, 13 * 48, 40];
  const cnt = new Array(9).fill(0), seen = new Set();
  const acc = new SC.HandAccumulator();
  for (let a = 0; a < 52; a++) { acc.add(a); for (let b = a + 1; b < 52; b++) { acc.add(b); for (let c = b + 1; c < 52; c++) { acc.add(c); for (let d = c + 1; d < 52; d++) { acc.add(d); for (let e = d + 1; e < 52; e++) { acc.add(e); const v = acc.value(); cnt[SC.categoryOfValue(v)]++; seen.add(v); acc.remove(e); } acc.remove(d); } acc.remove(c); } acc.remove(b); } acc.remove(a); }
  assert.deepEqual(cnt, want);
  assert.equal(seen.size, 7462);
  for (const [a, b, rel, why] of RANKING_EDGE_CASES) assert.equal(Math.sign(SC.handValue(SC.toCards(a)) - SC.handValue(SC.toCards(b))), rel, why);
  const rng = new SC.SeedRng('v4-sc2');
  const m = new Map();
  for (let i = 0; i < 20000; i++) { const h = rng.sample([...Array(52).keys()], 7); const v = SC.handValue(h), p = paiEvaluate(h); if (m.has(v)) assert.equal(m.get(v), p); m.set(v, p); }
  const keys = [...m.keys()].sort((x, y) => x - y);
  for (let i = 1; i < keys.length; i++) assert.ok(m.get(keys[i]) > m.get(keys[i - 1]), 'Ordnung weicht von PAI ab');
});

test('V4-SC3 Exakte Equity als Bruch: von Hand gezählte Outs, Board-Split, Ablehnung zu großer Fälle', () => {
  const r = SC.exactEquity({ players: [{ cards: 'AsAd' }, { cards: 'KhQh' }], board: 'Ah7h2c3d' });
  assert.deepEqual(r.fractions, [{ num: 37, den: 44 }, { num: 7, den: 44 }]); // 7 Herz-Outs (ohne 2h, 3h) von 44
  const s = SC.exactEquity({ players: [{ cards: '2c3d' }, { cards: '4c5d' }, { cards: '6c7d' }], board: 'AhKhQhJhTh' });
  assert.deepEqual(s.fractions, [{ num: 1, den: 3 }, { num: 1, den: 3 }, { num: 1, den: 3 }]);
  const n = SC.exactEquity({ players: [{ cards: 'Th9c' }, 'random'], board: 'AhKhQhJh2c' });
  assert.deepEqual(n.fractions[0], { num: 1, den: 1 }); // Royal Flush, nur mit Th möglich
  const w = SC.exactEquity({ players: [{ cards: 'AsAd' }, { combos: [{ cards: 'KhQh', w: 3 }, { cards: 'KcKd', w: 1 }] }], board: 'Ah7h2c3d' });
  // gegen KcKd gewinnt AA immer (44/44); Gewichte 3:1 ⇒ (3·37 + 44)/(4·44) = 155/176
  assert.deepEqual(w.fractions[0], { num: 155, den: 176 });
  assert.throws(() => SC.exactEquity({ players: [{ cards: 'AhKd' }, 'random'] }), /zu groß/);
  assert.throws(() => SC.exactEquity({ players: [{ cards: 'AcKd' }, { combos: [{ cards: 'QsQd', w: 0.5 }] }], board: 'Ah7h2c3d4s' }), /ganze Zahlen/);
});

test('V4-SC4 Side Pots: von Hand gerechnete Fälle, Chip-Erhaltung in Zufallshänden', () => {
  for (const c of SIDEPOT_HAND_CASES) {
    const r = SC.settlePots({ contributions: c.c.map(([seat, amount, f]) => ({ seat, amount, folded: !!f })), values: c.v, button: c.button });
    assert.deepEqual(r.collected, Object.fromEntries(Object.entries(c.collected).map(([k, v]) => [k, v])), c.id);
    assert.equal(r.conserved, true);
  }
  const rng = new SC.SeedRng('v4-sc4');
  for (let i = 0; i < 150; i++) {
    const h = randomHand(rng, i);
    const live = h.state.p.filter((x) => !x.folded).map((x) => x.seat);
    const values = Object.fromEntries(live.map((s) => [s, SC.handValue([...h.holes[s], ...h.board])]));
    const r = SC.settlePots({ contributions: h.state.p.map((x) => ({ seat: x.seat, amount: x.total, folded: x.folded })), values, button: h.button });
    assert.equal(r.conserved, true);
    for (const pot of r.pots) assert.ok(pot.winners.every((w) => pot.eligible.includes(w)));
  }
  const odds = SC.callOdds([{ seat: 0, amount: 500, folded: false }, { seat: 1, amount: 2000, folded: false }, { seat: 2, amount: 2000, folded: false }], 0, 300);
  assert.equal(odds.winnable, 2400);
  assert.equal(odds.breakEven, 1 / 8);
});

test('V4-SC5 Regeln: von Hand begründete Fälle (TDA-Wiedereröffnung, BB-Option, kurzer BB) und Proben unzulässiger Aktionen', () => {
  for (const c of LEGALITY_HAND_CASES) {
    const got = runScript(c.setup, c.actions);
    for (const [k, v] of Object.entries(c.expect)) assert.equal(got[k], v, `${c.id}: ${k}`);
  }
  const rng = new SC.SeedRng('v4-sc5');
  let probes = 0;
  for (let i = 0; i < 60; i++) {
    const h = randomHand(rng, i);
    for (const p of h.probes) {
      const st = new SC.BettingState(h).post();
      for (const a of h.actions.slice(0, p.after)) { while (a.st > st.street) st.nextStreet(); st.act(a); }
      while (st.street < p.street) st.nextStreet();
      assert.equal(st.check(p.action).code, p.code);
      probes++;
    }
    const r = SC.replayActions(h, [...h.forced, ...h.actions]);
    assert.deepEqual(r.errors, []);
  }
  assert.ok(probes > 50);
  assert.equal(SC.replayActions({ seats: [{ seat: 0, stack: 1000 }, { seat: 1, stack: 1000 }], button: 0, sb: 5, bb: 10 }, [{ st: 0, seat: 0, type: 'sb', amount: 5 }, { st: 0, seat: 1, type: 'bb', amount: 10 }, { st: 0, seat: 0, type: 'check', amount: 0 }]).errors[0].code, 'CHECK_UNZULAESSIG');
});

// River: Board 2c 7d 9h Js Kc, Held KdQd (Paar Könige). Gegner: KhJh (Two Pair, schlägt den Helden, callt Raises), Ah2h, QhJh,
// 7c6c (verlieren, folden auf Raises). Pot 300 inkl. Bet 100. Von Hand: Equity 3/4; EV(Call) = 3/4·400 − 100 = 200;
// EV(Raise auf 200) = (3·300 − 200)/4 = 175; EV(All-in 9900) = (3·300 − 9900)/4 = −2250; EV(Fold) = 0.
const handCase = () => ({
  hero: { cards: 'KdQd' }, board: '2c7d9hJsKc', pot: 300, heroCommit: 0, villainCommit: 100, heroStack: 9900, villainStack: 9800, bb: 100,
  villain: { combos: [{ cards: 'KhJh', vsRaise: 'call' }, { cards: 'Ah2h', vsRaise: 'fold' }, { cards: 'QhJh', vsRaise: 'fold' }, { cards: '7c6c', vsRaise: 'fold' }] },
  legal: { toCall: 100, canCheck: false, canRaise: true, minTo: 200, maxTo: 9900 },
  alternatives: [{ type: 'fold' }, { type: 'call' }, { type: 'raise', to: 200 }, { type: 'raise', to: 9900 }],
});

test('V4-SC6 Entscheidung gegen exakte Werte: EV je Alternative von Hand, EV-Verlust, Regelfehler, Rechenfehler', () => {
  const c = handCase();
  const ev = SC.evaluateCase(c);
  assert.deepEqual(ev.alternatives.map((a) => a.ev.value), [0, 200, 175, -2250]);
  assert.deepEqual(ev.bestActions, [{ type: 'call', to: null }]);
  const f = SC.checkDecision(c, { type: 'fold' });
  assert.equal(f.evLoss.value, 200);
  assert.equal(f.findings[0].class, 'E-STRAT');
  assert.equal(f.findings[0].severity, 'hoch'); // 2 BB
  const r = SC.checkDecision(c, { type: 'raise', to: 200 });
  assert.equal(r.findings[0].severity, 'mittel'); // 25 Chips = 0,25 BB
  assert.equal(SC.checkDecision(c, { type: 'raise', to: 150 }).findings[0].class, 'E-REGEL');
  assert.equal(SC.checkDecision(c, { type: 'check' }).findings[0].class, 'E-REGEL');
  const ok = SC.checkDecision(c, { type: 'call', method: 'exact', claims: [{ type: 'call', ev: 200 }, { type: 'fold', ev: 0 }] });
  assert.deepEqual(ok.findings, []);
  const bad = SC.checkDecision(c, { type: 'call', method: 'exact', claims: [{ type: 'call', ev: 210 }] });
  assert.equal(bad.findings[0].class, 'E-RECHEN');
  const model = SC.checkDecision(c, { type: 'call', method: 'model', claims: [{ type: 'call', ev: 210 }] });
  assert.deepEqual(model.findings, []); // Modellwerte haben keinen Exaktheitsanspruch
  // vor dem River nur Alternativen ohne Folgeentscheidung
  assert.throws(() => SC.evaluateCase({ ...c, board: '2c7d9hJs', alternatives: [{ type: 'call' }] }), /nicht exakt bewertbar/);
});

const refRecords = () => SC.fromJsonLines(gunzipSync(readFileSync(new URL('../results/benchmark/referenz-v1.jsonl.gz', import.meta.url))).toString('utf8')).records;

test('V4-SC7 Format: pai.benchmark/2 abwärtskompatibel lesbar, Siegel nachgerechnet, Referenzfall /3 versiegelt, defekte Zeile gemeldet', async () => {
  const recs = refRecords();
  const r = recs.find((x) => x.decisionTime.state.street === 3);
  assert.equal(SC.formatVersion(r), 2);
  assert.equal(SC.kindOf(r), 'decision');
  assert.deepEqual(SC.checkStructure(r), []);
  assert.deepEqual(await SC.checkSeal(r), []);
  const t = structuredClone(r); t.decisionTime.state.pot += 1;
  assert.equal((await SC.checkSeal(t))[0].class, 'E-FORMAT');
  const rc = await SC.makeReferenceCase({ caseId: 'x', category: 'equity', generator: { name: 'g', version: '1', seed: 's', index: 0 }, input: { a: 1 }, expected: { b: 2 }, proof: { method: 'closed-form', level: 'P1' } });
  assert.deepEqual(await SC.checkSeal(rc), []);
  assert.deepEqual(SC.checkStructure(rc), []);
  rc.expected.b = 3;
  assert.equal((await SC.checkSeal(rc)).length, 1);
  const parsed = SC.fromJsonLines(SC.toJsonLines([rc], { producer: { system: 'C' } }) + '{kaputt\n');
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.findings[0].class, 'E-FORMAT');
  assert.equal(SC.canonicalJson({ b: 1, a: [1, { d: undefined, c: 'x' }] }), '{"a":[1,{"c":"x"}],"b":1}');
});

test('V4-SC8 Datensatzprüfung: PAI-Referenzdatensätze ohne Befund; Lecks (Text, Zahlen, Board, Schlüssel) werden erkannt', async () => {
  const recs = refRecords();
  const river = recs.filter((x) => x.decisionTime.state.street === 3).slice(0, 5);
  const turn = recs.filter((x) => x.decisionTime.state.street === 2).slice(0, 5);
  for (const r of [...river, ...turn]) {
    const res = await SC.checkDecisionRecord(r);
    assert.deepEqual(res.findings, [], r.ids.decision);
    assert.ok(res.checks.find((c) => c.id === 'C-REG').passed);
    assert.equal(res.equity.method, 'exact');
  }
  const base = river.find((x) => x.laterKnown.oracle);
  const reseal = async (x) => { x.seal = await SC.sha256Hex(SC.canonicalJson({ ids: x.ids, ts: x.ts, decisionTime: x.decisionTime })); return x; };
  const oppSeat = Object.keys(base.laterKnown.oracle.holes).find((s) => Number(s) !== base.decisionTime.hero.seat);
  const opp = SC.toCards(base.laterKnown.oracle.holes[oppSeat]);
  const m1 = structuredClone(base); m1.decisionTime.profiles.push({ key: 'x', note: `hält ${SC.cardText(opp[0])}${SC.cardText(opp[1])}` });
  const m2 = structuredClone(base); m2.decisionTime.result.extra = { a: [opp[1], opp[0]] };
  const m3 = structuredClone(base); m3.decisionTime.laterKnown = {};
  for (const m of [m1, m2, m3]) assert.ok(SC.checkLeaks(await reseal(m)).length > 0);
  const tb = structuredClone(turn[0]); tb.decisionTime.state.board.push(SC.toCard(tb.laterKnown.finalBoard[4]));
  assert.ok(SC.checkLeaks(await reseal(tb)).some((f) => f.class === 'E-LECK'));
  // keine Fehlalarme durch gewöhnlichen Text („Ahnung“, „Jahr“)
  const ok = structuredClone(base); ok.decisionTime.profiles.push({ key: 'y', note: 'Ahnung im Jahr' });
  assert.deepEqual(SC.checkLeaks(await reseal(ok)), []);
});

test('V4-SC9 Statistik: t-Quantile (A&S-Reihen) gegen Tabellenwerte und PAI, Holm, Normalverteilung, Nichtunterlegenheit', () => {
  for (const [nu, q] of [[1, 12.706], [10, 2.228], [20, 2.086], [100, 1.984]]) assert.ok(Math.abs(SC.tQuantile(0.975, nu) - q) < 5e-4, `ν = ${nu}`);
  for (const nu of [1, 2, 3, 5, 8, 13, 30, 101]) for (const p of [0.9, 0.975, 0.999]) {
    const a = SC.tQuantile(p, nu), b = paiTQuantile(p, nu);
    assert.ok(Math.abs(a - b) / b < 1e-8, `ν = ${nu}, p = ${p}: ${a} vs ${b}`);
  }
  assert.ok(Math.abs(SC.normCdf(1.959963984540054) - 0.975) < 1e-12);
  assert.ok(Math.abs(SC.normCdf(-1.959963984540054) - 0.025) < 1e-12);
  const h = SC.holm([0.01, 0.04, 0.03, 0.005], 0.05);
  assert.deepEqual(h.adjusted.map((x) => +x.toFixed(10)), [0.03, 0.06, 0.06, 0.02]);
  assert.deepEqual(h.reject, [true, false, false, true]);
  const ni = SC.nonInferiority([1, 2, 3, 2, 1, 2, 3, 2], 1);
  assert.equal(ni.nonInferior, true);
  assert.equal(SC.nonInferiority([-2, -1, -3, -2, -1, -2], 1).nonInferior, false);
  assert.throws(() => SC.nonInferiority([1, 2], 0), /vorab/);
});

test('V4-SC10 Kalibrierung: Brier/Log Loss von Hand, ECE mit Mindestblockgröße, verzerrter Kontext wird erkannt', () => {
  assert.ok(Math.abs(SC.brier([0.2, 0.8], [0, 1]) - 0.04) < 1e-15);
  assert.ok(Math.abs(SC.logLoss([0.2, 0.8], [0, 1]) + Math.log(0.8)) < 1e-15);
  assert.equal(SC.reliabilityBlocks([0.5], [1], { minBlock: 50 }), null);
  const rng = new SC.SeedRng('v4-sc10');
  const ps = [], ys = [], bad = [], ctx = [];
  for (let i = 0; i < 3000; i++) { const p = 0.1 + 0.8 * rng.float(); const y = rng.float() < p ? 1 : 0; const c = i % 2 ? 'a' : 'b'; ps.push(p); ys.push(y); ctx.push(c); bad.push(c === 'a' ? Math.min(0.99, p + 0.15) : p); }
  const rep = SC.calibrationReport(bad, ys, ctx);
  assert.equal(rep.contexts.a.verdict, 'nicht kalibriert');
  assert.equal(rep.contexts.b.verdict, 'kalibriert');
  assert.ok(rep.contexts.a.blocks.every((b) => b.n >= 50));
  assert.equal(SC.calibrationReport(ps.slice(0, 30), ys.slice(0, 30)).overall.verdict, 'zu wenig Daten');
});

test('V4-SC11 Reproduzierbarkeit: gleiche Seeds ⇒ gleiche Siegel; anderer Seed ⇒ andere Fälle', async () => {
  const small = { showdown: 5, sidepotHands: 5, equityRiver: 1, equityTurn: 1, equityFlop: 1, equityRange: 1, equityPreflop: 0, potOdds: 2, decision: 4 };
  const a = await generateReferenceCases('v4-sc11', small), b = await generateReferenceCases('v4-sc11', small), c = await generateReferenceCases('v4-sc11-x', small);
  assert.deepEqual(a.map((x) => x.seal), b.map((x) => x.seal));
  assert.notDeepEqual(a.map((x) => x.seal), c.map((x) => x.seal));
  for (const x of a) { assert.deepEqual(SC.checkStructure(x), [], x.caseId); assert.deepEqual(await SC.checkSeal(x), []); }
  assert.ok(new Set(a.map((x) => x.category)).size >= 7);
});

test('V4-SC12 Fehlerklassen: Befund nur mit Nachweis, Schweregrad nach EV-Verlust, unvollständiger Lauf', () => {
  assert.throws(() => SC.finding('E-RECHEN', { message: 'x' }), /ohne Nachweis/);
  assert.throws(() => SC.finding('E-UNBEKANNT', { message: 'x', proof: 'y' }), /unbekannte Fehlerklasse/);
  assert.deepEqual([0, 0.05, 0.5, 3].map(SC.strategicSeverity), ['hinweis', 'gering', 'mittel', 'hoch']);
  assert.equal(SC.checkCompleteness(['a', 'b'], ['a'])[0].class, 'E-ABBRUCH');
  assert.deepEqual(SC.checkCompleteness(['a'], ['a']), []);
  assert.equal(Object.keys(SC.ERROR_CLASSES).length, 8);
});
