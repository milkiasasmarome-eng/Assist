// Handarchiv – Kernmodule: deklarative Grammatik, Identität, Teilbeobachtungen, Dublettenzeitfenster, Archiv (Übernahme, Doppelimport,
// Ersetzung, Löschung, Sicherung/Wiederherstellung), Profile und die Offline-Kette mit unbekanntem bzw. bekanntem Layout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { compileGrammar, numberParser } from '../../src/layouts/grammar.js';
import { buildEnvironment } from '../../src/layouts/profiles.js';
import { parseLine, segmentHands } from '../../src/vision/textlog.js';
import { GRAMMAR as CODE_GRAMMAR } from '../fixtures/grammatik-code-pokerth.js';
import { identify, isGenericName, assignIdentities, nsOf } from '../../src/identity/identity.js';
import { partialFromSegment, analyzeRows } from '../../src/observations/partial.js';
import { farApart } from '../../src/memory/dedup.js';
import { Archive, restoreArchive } from '../../src/archive/archive.js';
import { playerProfile, styleOf, walk } from '../../src/stats/profiles.js';
import { analyzeRecording } from '../../src/pipeline/analyze.js';
import { scriptHand } from '../helpers.js';
import { render, calibrateSynthetic } from '../vision/synth.js';
import { Rng } from '../../src/core/rng.js';
import { exportLayout } from '../../src/vision/layout.js';

const here = (p) => new URL(p, import.meta.url);
const POKERTH_G = JSON.parse(readFileSync(here('../../src/layouts/pokerth-1.1/grammatik.json'), 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'ha-kern-'));

// Verglichen werden Art, Name, Aktionsart, Betrag, Straße und Handnummern; die Anzeigebezeichnung („posts small blind“ vs. „sb“) ist
// reine Beschriftung und wird nicht verglichen.
test('HA-G1 PokerTH-Grammatik als Daten liefert dieselben Lesarten wie die frühere Code-Grammatik (R8-OCR-Zeilen)', () => {
  const G = compileGrammar(POKERTH_G);
  const { zeilen } = JSON.parse(readFileSync(here('../fixtures/pokerth-r8-ocr-zeilen.json'), 'utf8'));
  assert.ok(zeilen.length > 1000);
  let diff = 0, parsed = 0;
  for (const l of zeilen) {
    const a = parseLine(l, G), b = parseLine(l, CODE_GRAMMAR);
    const strip = (x) => x && JSON.stringify({ ...x, action: undefined });
    if (strip(a) !== strip(b)) diff++;
    if (a) parsed++;
  }
  assert.equal(diff, 0);
  assert.ok(parsed > 800, `gelesen ${parsed}`);
});

// Grammatik in der Art des PokerTrainers (deutsch, Kommabeträge, „Raise auf“, Button im Handkopf)
const DE = {
  format: 'pai.grammatik/1', id: 'test-de', label: 'Test deutsch', zahl: { tausender: '.', dezimal: ',', faktor: 100 },
  strasse: { muster: '^\\d+\\.\\s*(Flop|Turn|River):', zuordnung: { F: 1, T: 2, R: 3 } },
  aktionswoerter: { muster: '\\b(postet|Fold|Check|Call|Bet|Raise|gewinnt|zeigt)\\b', grossKlein: false },
  regeln: [
    { art: 'hand', muster: '^\\d+\\.\\s*Hand #(\\d+) · Button: (.+)$', hand: 1, button: 2 },
    { art: 'act', muster: '^\\d+\\.\\s*(.+?) postet (Small|Big) Blind ([\\d.,]+)$', name: 1, aktion: { gruppe: 2, werte: { Small: 'sb', Big: 'bb' } }, betrag: 3 },
    { art: 'act', muster: '^\\d+\\.\\s*(.+?): (Fold|Check)$', name: 1, aktion: { gruppe: 2, werte: { Fold: 'fold', Check: 'check' } } },
    { art: 'act', muster: '^\\d+\\.\\s*(.+?): Call ([\\d.,]+)', name: 1, act: 'put', betrag: 2, bezeichnung: 'Call' },
    { art: 'act', muster: '^\\d+\\.\\s*(.+?): (?:Bet|Raise auf) ([\\d.,]+)', name: 1, act: 'to', betrag: 2 },
    { art: 'act', muster: '^\\d+\\.\\s*(.+?) gewinnt (?:Pot )?([\\d.,]+)', name: 1, act: 'win', betrag: 2 },
  ],
};

test('HA-G2 Kommabeträge als ganze Chips, „Raise auf“ wird in gesetzte Chips umgerechnet, Button aus dem Handkopf', () => {
  const p = numberParser({ tausender: '.', dezimal: ',', faktor: 100 });
  assert.deepEqual(['0,50', '1.234,50', '7', '0,505', '1,2,3'].map(p), [50, 123450, 700, NaN, NaN]);
  const G = compileGrammar(DE);
  const lines = ['1. Hand #3 · Button: Petra', '2. Kalle postet Small Blind 0,50', '3. Vera postet Big Blind 1,00', '4. Petra: Raise auf 3,00',
    '5. Kalle: Fold', '6. Vera: Raise auf 9,00', '7. Petra: Call 6,00', '8. Flop: 6♦ 5♥ A♥', '9. Vera: Bet 10,00', '10. Petra: Raise auf 30,00', '11. Vera: Fold', '12. Petra gewinnt Pot 39,50'];
  const merged = { lines: lines.map((text, i) => ({ text, frame: i * 100, readings: 2 })), gaps: [] };
  const [seg] = segmentHands(merged, { grammar: G });
  assert.equal(seg.button, 'Petra');
  assert.deepEqual(seg.rows.filter((r) => r.act === 'put').map((r) => [r.name, r.street, r.amount]), [['Petra', 0, 300], ['Vera', 0, 800], ['Petra', 0, 600], ['Vera', 1, 1000], ['Petra', 1, 3000]]);
  assert.equal(seg.unparsed, 0);
  const a = analyzeRows(seg.rows);
  assert.ok(a.ok);
  assert.deepEqual(a.actions.filter((x) => !['sb', 'bb'].includes(x.type)).map((x) => x.type), ['raise', 'fold', 'raise', 'call', 'bet', 'raise', 'fold']);
  // „Raise auf“ unter dem bisherigen Einsatz ist widersprüchlich ⇒ Zeile nicht lesbar (nie still übernommen)
  const bad = segmentHands({ lines: ['1. Hand #4 · Button: A', '2. A postet Small Blind 0,50', '3. B postet Big Blind 1,00', '4. B: Raise auf 1,00'].map((text, i) => ({ text, frame: i, readings: 2 })), gaps: [] }, { grammar: G })[0];
  assert.equal(bad.unparsed, 1);
});

test('HA-G3 ungültige Grammatiken werden vollständig abgelehnt', () => {
  assert.throws(() => compileGrammar({ ...DE, format: 'x' }), /Format/);
  assert.throws(() => compileGrammar({ ...DE, regeln: [{ art: 'act', muster: 'x(.+)', name: 1, act: 'zaubern' }] }), /unbekannt/);
  assert.throws(() => compileGrammar({ ...DE, regeln: [{ art: 'act', muster: 'a'.repeat(301), name: 1, act: 'fold' }] }), /300/);
  assert.throws(() => compileGrammar({ ...DE, regeln: [{ art: 'act', muster: '(', name: 1, act: 'fold' }] }), /ungültig/);
  assert.throws(() => compileGrammar({ ...DE, zahl: { tausender: '.', dezimal: ',', faktor: 3 } }), /faktor/);
  // lange Zeilen werden vor der Prüfung gekürzt (Laufzeitbegrenzung)
  const G = compileGrammar(DE);
  assert.equal(parseLine('1. Hand #3 · Button: ' + 'x'.repeat(5000), G).button.length <= 240, true);
});

test('HA-I1 Identität: Namensraum je Umgebung, generische Namen nie sitzungsübergreifend, stabile Umgebung nur auf Festlegung', () => {
  assert.ok(isGenericName('Player 3') && isGenericName('Spieler 2') && isGenericName('Bot 1') && isGenericName('CPU') && isGenericName('Seat 5') && isGenericName('7'));
  assert.ok(!isGenericName('Vera') && !isGenericName('Player Bob'));
  const sitzung = { id: 'a', identitaet: 'sitzung' }, stabil = { id: 'b', identitaet: 'stabil' };
  // Standard: je Sitzung getrennt
  assert.notEqual(identify(sitzung, 'Vera', 's1').player, identify(sitzung, 'Vera', 's2').player);
  assert.equal(identify(sitzung, 'Vera', 's1').player, identify(sitzung, 'Vera', 's1').player);
  // stabile Umgebung: gleicher Name = gleiche Identität …
  assert.equal(identify(stabil, 'Vera', 's1').player, identify(stabil, 'Vera', 's2').player);
  // … außer bei generischen Namen ohne ausdrückliche Bestätigung
  assert.notEqual(identify(stabil, 'Player 1', 's1').player, identify(stabil, 'Player 1', 's2').player);
  assert.equal(identify({ ...stabil, generischStabil: true }, 'Player 1', 's1').player, identify({ ...stabil, generischStabil: true }, 'Player 1', 's2').player);
  // gleicher Name in zwei Trainern: verschiedene Namensräume
  const h = scriptHand({ players: ['x', 'y'], script: [['fold']] });
  const k1 = assignIdentities(structuredClone(h), stabil, 's1')[0].key, k2 = assignIdentities(structuredClone(h), { id: 'c', identitaet: 'stabil' }, 's1')[0].key;
  assert.notEqual(k1, k2);
  assert.ok(k1.startsWith(`${nsOf('b')}/`));
});

const rowsOf = (spec) => spec.map(([name, act, amount, street]) => ({ name, act, amount: amount ?? null, street, readings: 2 }));

test('HA-P1 Teilbeobachtungen: Sicherheitsstufen, Widersprüche und unsichere Namen', () => {
  const pre = [['A', 'sb', 50, 0], ['B', 'bb', 100, 0], ['C', 'put', 300, 0], ['A', 'fold', null, 0], ['B', 'put', 200, 0]];
  const full = { game: 1, hand: 1, rows: rowsOf([...pre, ['B', 'check', null, 1], ['C', 'put', 400, 1], ['B', 'fold', null, 1], ['C', 'win', 650, 4]]), gap: false, unparsed: 0, gapStreets: [], unparsedStreets: [], maxStreet: 1 };
  assert.equal(partialFromSegment(full).quality, 'aktionen');
  // Lesefehler im Betrag (Prüfsumme Einsätze/Auszahlungen stimmt nicht) ⇒ nur Preflop-Aktionsarten
  const misread = structuredClone(full); misread.rows.find((r) => r.name === 'B' && r.act === 'put' && r.street === 0).amount = 150;
  assert.equal(partialFromSegment(misread).quality, 'preflop');
  assert.match(partialFromSegment(misread).note, /Prüfsumme/);
  // nicht gecallter letzter Einsatz: Prüfsumme gilt nur mit Abzug ⇒ dieser Betrag ist als ungeprüft markiert
  assert.equal(partialFromSegment(full).rows.find((r) => r.name === 'C' && r.street === 1).unchecked, true);
  // Lücke auf dem Flop ⇒ nur Preflop verwertbar
  const gapFlop = { ...full, gap: true, gapStreets: [1] };
  const p = partialFromSegment(gapFlop);
  assert.equal(p.quality, 'preflop');
  assert.ok(p.rows.every((r) => r.street === 0));
  // Lücke preflop ⇒ nichts
  assert.equal(partialFromSegment({ ...full, gap: true, gapStreets: [0] }), null);
  // Preflop ohne Abschluss (keine Flop-Zeile, kein Handende) ⇒ nichts
  assert.equal(partialFromSegment({ ...full, rows: rowsOf(pre), maxStreet: 0, gap: true, gapStreets: [1] }), null);
  // Check gegen offenen Einsatz ⇒ Widerspruch ⇒ nichts
  assert.equal(partialFromSegment({ ...full, rows: rowsOf([['A', 'sb', 50, 0], ['B', 'bb', 100, 0], ['A', 'check', null, 0], ['B', 'win', 150, 4]]) }), null);
  // Name nur einmal gelesen ⇒ nichts
  const once = structuredClone(full); once.rows.filter((r) => r.name === 'C').forEach((r) => { r.readings = 1; });
  assert.equal(partialFromSegment(once), null);
});

test('HA-D1 Dublettenprüfung: gleiche Handnummer derselben Umgebung > 10 min auseinander ist nicht dieselbe Hand', () => {
  const t0 = Date.UTC(2026, 11, 7, 12);
  const h = (ts) => ({ ts, source: { time: { recordingStart: new Date(t0).toISOString() } } });
  assert.equal(farApart(h(t0), h(t0 + 5 * 60000)), false);
  assert.equal(farApart(h(t0), h(t0 + 11 * 60000)), true);
  assert.equal(farApart({ ts: 0, source: {} }, h(t0 + 3600000)), false); // ohne absolute Zeit keine Aussage
});

// Hilfen für Archivtests: Auswertungsergebnis wie analyzeRecording es liefert
const ENV = { id: 'test-trainer', name: 'Test', identitaet: 'stabil' };
function completeHand(game, hand, ts, players = ['Vera', 'Kalle', 'Petra']) {
  const h = scriptHand({ players: players.map((p) => p), names: players, ns: nsOf(ENV.id), id: `r-g${game}-h${hand}`, ts, button: 0, script: [['raise', 300], ['call'], ['fold'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']], board: ['Ah', 'Kd', '7c', '2s', '9h'], cards: { 0: 'QsQd', 1: 'JcTc' } });
  h.source = { ...h.source, game, hand, environment: ENV.id, session: 'sess', time: { recordingStart: new Date(ts - 1000).toISOString() } };
  assignIdentities(h, ENV, 'sess');
  return h;
}
function partialRec(game, hand, absMs, chain) {
  const rows = [['Vera', 'sb', 50, 0], ['Kalle', 'bb', 100, 0], ['Petra', 'put', 300, 0], ['Vera', 'fold', null, 0], ['Kalle', 'fold', null, 0]].map(([name, act, amount, street]) => ({ name, act, amount, street, player: `${nsOf(ENV.id)}/${name}` }));
  return { game, hand, tMs: 1000, absMs, id: `${nsOf(ENV.id)}:${chain.slice(0, 12)}-g${game}-h${hand}`, quality: 'preflop', content: `c${game}${hand}`, rows, allRows: rows, maxStreet: 1, reasons: ['Dealer-Marke nicht sicher erkannt'] };
}
function result(id, chain, { hands = [], partials = [], rejected = [] } = {}) {
  const players = ['Vera', 'Kalle', 'Petra'].map((n) => ({ key: `${nsOf(ENV.id)}/${n}`, name: n, player: n, kind: 'stabil', generic: false, review: null }));
  return { version: 'test', recording: id, chain, frames: 10, unmatchedFrames: 0, status: 'ausgewertet', contexts: [{ index: 1, sessionId: `${chain.slice(0, 16)}-k1`, env: ENV.id, envName: 'Test', startMs: 0, endMs: 9000, absStart: Date.UTC(2026, 11, 7, 12), frames: 10,
    hands: hands.map((h) => ({ game: h.source.game, hand: h, tMs: 0, absMs: h.ts })), partials, rejected: [...rejected, ...partials.map((p) => ({ game: p.game, hand: p.hand, tMs: p.tMs, absMs: p.absMs, reasons: p.reasons }))], players, quality: {}, notes: [], seatChanges: [] }] };
}

test('HA-A1 Archiv: Übernahme, Doppelimport, Teilhand später durch vollständige Hand ersetzt, Profile ohne Doppelzählung', async () => {
  const dir = tmp(), file = join(dir, 'handarchiv.sqlite');
  const a = await Archive.open(file);
  const t0 = Date.UTC(2026, 11, 7, 12);
  // Aufzeichnung 1: Hand 1 vollständig, Hand 2 nur teilweise
  const chain1 = 'a'.repeat(64);
  let b = await a.beginAnalysis({ id: 'rec1', chain: chain1, trainer: 'Test' }, 'test');
  assert.equal(b.duplicate, false);
  let s = await a.ingestAnalysis(result('rec1', chain1, { hands: [completeHand(1, 1, t0)], partials: [partialRec(1, 2, t0 + 60000, chain1)] }), b.nr);
  assert.equal(s.complete, 1); assert.equal(s.partial, 1);
  // Doppelimport derselben Aufzeichnung (gleiche Prüfkette) wird abgelehnt
  assert.equal((await a.beginAnalysis({ id: 'rec1', chain: chain1 }, 'test')).duplicate, true);
  assert.equal((await a.beginAnalysis({ id: 'rec1-kopie', chain: chain1 }, 'test')).duplicate, true);
  let prof = await playerProfile(a, `${nsOf(ENV.id)}/Petra`);
  assert.deepEqual(prof.hands, { complete: 1, partial: 1, total: 2 });
  // vollständige Hand: Petra (Big Blind) foldet gegen den Raise; Teilhand: Petra raist
  assert.deepEqual(prof.basic.vpip.quellen, { vollstaendig: [0, 1], teilweise: [1, 1] });
  // Aufzeichnung 2 (überlappend) enthält Hand 2 vollständig ⇒ Teilbeobachtung ersetzt; dieselbe Hand 1 als Dublette
  const chain2 = 'b'.repeat(64);
  b = await a.beginAnalysis({ id: 'rec2', chain: chain2, trainer: 'Test' }, 'test');
  const h2 = completeHand(1, 2, t0 + 60000 + 2000); h2.id = `${nsOf(ENV.id)}:r2-g1-h2`; h2.source.handId = 'r2-g1-h2';
  const h1dup = completeHand(1, 1, t0 + 500); h1dup.id = `${nsOf(ENV.id)}:r2-g1-h1`; h1dup.source.handId = 'r2-g1-h1';
  s = await a.ingestAnalysis(result('rec2', chain2, { hands: [h1dup, h2], partials: [partialRec(1, 3, t0 + 120000, chain2)] }), b.nr);
  assert.equal(s.partialReplaced, 1, 'Teilhand 2 ersetzt');
  assert.equal(s.duplicates + s.review, 1, 'Hand 1 nicht doppelt');
  prof = await playerProfile(a, `${nsOf(ENV.id)}/Petra`);
  assert.equal(prof.hands.complete, 2);
  assert.equal(prof.hands.partial, 1); // nur Hand 3; Hand 2 zählt einmal (vollständig)
  assert.equal(prof.basic.vpip.n, 3);
  // gleiche Teilhand erneut (z. B. dritte Aufzeichnung derselben Zeit) ⇒ nicht doppelt
  const chain3 = 'c'.repeat(64);
  b = await a.beginAnalysis({ id: 'rec3', chain: chain3 }, 'test');
  s = await a.ingestAnalysis(result('rec3', chain3, { partials: [partialRec(1, 3, t0 + 121000, chain3)] }), b.nr);
  assert.equal(s.partial, 0); assert.equal(s.partialSkipped, 1);
  assert.ok((await a.verify()).ok);
  // Sicherung und Wiederherstellung
  const bk = await a.backup(join(dir, 'sicherungen'), 'Test');
  assert.match(bk.name, /^Sicherung_Handarchiv_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_Test\.sqlite$/);
  // kontrollierte Löschung der zweiten Aufzeichnung: Hand 2 verschwindet, Teilhand 2 zählt wieder
  const del = await a.deleteRecordingData('rec2');
  assert.equal(del.hands, 1);
  prof = await playerProfile(a, `${nsOf(ENV.id)}/Petra`);
  // Hand 2 zählt wieder als Teilbeobachtung aus Aufzeichnung 1; Teilhand 3 stammte aus Aufzeichnung 2 und ist mit ihr gelöscht
  // (Aufzeichnung 3 hatte sie als Dublette nicht gespeichert – erneute Auswertung von Aufzeichnung 3 würde sie wieder liefern)
  assert.deepEqual([prof.hands.complete, prof.hands.partial], [1, 1]);
  assert.ok((await a.verify()).ok);
  await a.close();
  // Wiederherstellung des Stands vor der Löschung (mit vorheriger Sicherung des aktuellen Stands)
  const r = await restoreArchive(bk.file, file, join(dir, 'sicherungen'));
  assert.ok(r.ok);
  assert.ok(existsSync(r.safety));
  const a2 = await Archive.open(file);
  prof = await playerProfile(a2, `${nsOf(ENV.id)}/Petra`);
  assert.equal(prof.hands.complete, 2);
  assert.equal(readdirSync(join(dir, 'sicherungen')).length, 2);
  await a2.close();
});

test('HA-A2 Zusammenführung nur auf Bestätigung und nur innerhalb einer Umgebung', async () => {
  const a = await Archive.open(join(tmp(), 'h.sqlite'));
  const env = { id: 'e1', identitaet: 'sitzung' };
  const mk = (sess) => ({ key: `${nsOf('e1')}/${identify(env, 'Vera', sess).player}`, name: 'Vera', ...identify(env, 'Vera', sess) });
  for (const [i, sess] of ['s1', 's2'].entries()) {
    const chain = String(i).repeat(64);
    const b = await a.beginAnalysis({ id: `r${i}`, chain }, 't');
    const res = result(`r${i}`, chain); res.contexts[0].env = 'e1'; res.contexts[0].sessionId = sess; res.contexts[0].players = [mk(sess)];
    await a.ingestAnalysis(res, b.nr);
  }
  const sug = a.mergeSuggestions();
  assert.equal(sug.length, 1);
  assert.equal(sug[0].keys.length, 2);
  assert.equal(a.merges().size, 0); // nichts automatisch
  await a.confirmMerge(sug[0].keys, sug[0].keys[0], 'Test');
  assert.equal(a.merges().get(sug[0].keys[1]), sug[0].keys[0]);
  await a.close();
});

test('HA-S1 Stilkategorie erst ab ausreichender Datenmenge und nur bei eindeutigem Intervall; Einsatzgröße relativ zum Pot', () => {
  assert.equal(styleOf([5, 20], [4, 20]).category, null);
  assert.equal(styleOf([12, 100], [11, 100]).category, 'tight-aggressiv');
  assert.equal(styleOf([45, 100], [30, 100]).category, 'loose-aggressiv');
  assert.equal(styleOf([45, 100], [5, 100]).category, 'loose-passiv');
  assert.equal(styleOf([26, 100], [13, 100]).category, null); // Grenzbereich
  const st = walk([{ street: 0, who: 'a', type: 'sb', amount: 50 }, { street: 0, who: 'b', type: 'bb', amount: 100 }, { street: 0, who: 'a', type: 'call', amount: 50 }, { street: 0, who: 'b', type: 'check', amount: 0 },
    { street: 1, who: 'b', type: 'bet', amount: 100 }, { street: 1, who: 'a', type: 'fold', amount: 0 }]);
  const fold = st.find((x) => x.type === 'fold');
  assert.equal(fold.facing, 0.5); // Bet 100 in Pot 200
  assert.equal(fold.toCall, 100);
});

test('HA-K1 Offline-Kette: unbekanntes Layout erzeugt keine Daten; bekanntes Layout mit Protokoll ⇒ Teilbeobachtungen, nie vollständig ohne Dealer-Marke', async () => {
  const L = calibrateSynthetic('A', 7);
  L.regions.log = { x: 0.6, y: 0.8, w: 0.39, h: 0.19 };
  const env = buildEnvironment(exportLayout(L), DE, { identitaet: 'stabil' });
  const rng = new Rng(3);
  const tableImg = render('A', { hero: ['Ah', 'Kd'], board: [], pot: 150, stacks: [10000, 10000], animation: null }, rng);
  const foreign = { width: 640, height: 400, data: new Uint8ClampedArray(640 * 400 * 4).fill(90) };
  // 1. nur fremde Bilder ⇒ Kalibrierung erforderlich, keine Daten
  const r0 = await analyzeRecording({ recording: { id: 'x', chain: 'f'.repeat(64), created: null, times: [0, 1000, 2000] }, getFrame: async () => foreign, environments: [env], ocrFactory: null });
  assert.equal(r0.status, 'kalibrierung-erforderlich');
  assert.equal(r0.contexts.length, 0);
  // 2. Tischbilder mit sichtbarem Protokoll (Texterkennung simuliert: Zeilenfenster wandert mit)
  const log = ['1. Hand #1 · Button: Vera', '2. Vera postet Small Blind 0,50', '3. Kalle postet Big Blind 1,00', '4. Vera: Raise auf 3,00', '5. Kalle: Fold', '6. Vera gewinnt Pot 4,00',
    '7. Hand #2 · Button: Kalle', '8. Kalle postet Small Blind 0,50', '9. Vera postet Big Blind 1,00', '10. Kalle: Call 0,50', '11. Vera: Check', '12. Flop: 2c 3d 4h', '13. Vera: Bet 2,00', '14. Kalle: Fold', '15. Vera gewinnt Pot 4,00'];
  const n = log.length;
  const times = Array.from({ length: n }, (_, i) => i * 1000);
  const window = (i) => log.slice(Math.max(0, i - 5), Math.max(6, i + 1)); // Protokollfenster mit 6 Zeilen
  const ocrFactory = async () => ({ read: async (img, rect) => { assert.deepEqual(rect, env.layout.regions.log); return window(cur); }, close: async () => {} });
  let cur = 0;
  const getFrame = async (seq) => { cur = seq; return tableImg; };
  const r = await analyzeRecording({ recording: { id: 'y', chain: 'e'.repeat(64), created: '2026-12-07T12:00:00.000Z', times }, getFrame, environments: [env], ocrFactory });
  assert.equal(r.status, 'ausgewertet');
  assert.equal(r.contexts.length, 1);
  const c = r.contexts[0];
  assert.equal(c.hands.length, 0, 'ohne Dealer-Marke keine vollständige Hand');
  assert.equal(c.partials.length, 2);
  assert.deepEqual(c.partials.map((p) => p.quality), ['aktionen', 'aktionen']);
  assert.ok(c.rejected.every((x) => x.reasons.some((q) => /Dealer-Marke/.test(q))));
  assert.ok(c.partials[0].rows.every((x) => x.player && x.player.startsWith(`${nsOf(env.id)}/`)));
});
