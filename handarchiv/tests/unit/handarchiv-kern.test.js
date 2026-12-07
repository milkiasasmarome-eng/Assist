// Handarchiv – Kernmodule: deklarative Grammatik, Identität, Teilbeobachtungen, Dublettenzeitfenster, Archiv (Übernahme, Doppelimport,
// Ersetzung, Löschung, Sicherung/Wiederherstellung), Profile und die Offline-Kette mit unbekanntem bzw. bekanntem Layout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { compileGrammar, numberParser } from '../../src/layouts/grammar.js';
import { buildEnvironment } from '../../src/layouts/profiles.js';
import { parseLine, segmentHands, mergeWindows } from '../../src/vision/textlog.js';
import { GRAMMAR as CODE_GRAMMAR } from '../fixtures/grammatik-code-pokerth.js';
import { identify, isGenericName, assignIdentities, nsOf } from '../../src/identity/identity.js';
import { partialFromSegment, analyzeRows } from '../../src/observations/partial.js';
import { farApart } from '../../src/memory/dedup.js';
import { Archive, restoreArchive } from '../../src/archive/archive.js';
import { playerProfile, styleOf, walk } from '../../src/stats/profiles.js';
import { analyzeRecording } from '../../src/pipeline/analyze.js';
import { scriptHand, freigebenSynthetisch } from '../helpers.js';
import { render, calibrateSynthetic } from '../vision/synth.js';
import { Rng } from '../../src/core/rng.js';
import { exportLayout } from '../../src/vision/layout.js';

const here = (p) => new URL(p, import.meta.url);
const POKERTH_G = JSON.parse(readFileSync(here('../../src/layouts/pokerth-1.1/grammatik.json'), 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'ha-kern-'));

// Verglichen werden Art, Name, Aktionsart, Betrag, Straße und Handnummern; die Anzeigebezeichnung („posts small blind“ vs. „sb“) ist
// reine Beschriftung und wird nicht verglichen.
test('HA-G4 Zeilenzusammenführung: keine verschobene Ausrichtung bei fast gleichen Zeilen (echte OCR-Fenster, L-H06)', () => {
  const g = compileGrammar(POKERTH_G);
  const fx = JSON.parse(readFileSync(here('../fixtures/pokerth-ocr-fenster-d1b.json'), 'utf8'));
  const m = mergeWindows(fx.fenster.map((f) => ({ frame: f.bild, lines: f.zeilen })), { grammar: g });
  assert.deepEqual(m.gaps, []);
  const t = m.lines.map((l) => l.text);
  const flop = t.findIndex((x) => parseLine(x, g)?.kind === 'street');
  assert.ok(flop > 0);
  // Referenz (PokerTH-Protokoll der Entwicklungsaufnahme): Flop – alle fünf Bots checken, Human Player setzt, alle callen
  assert.deepEqual(t.slice(flop + 1, flop + 12), ['Player 1 checks.', 'Player 2 checks.', 'Player 3 checks.', 'Player 4 checks.', 'Player 5 checks.',
    'Human Player bets $20.', 'Player 1 calls $20.', 'Player 2 calls $20.', 'Player 3 calls $20.', 'Player 4 calls $20.', 'Player 5 calls $20.']);
  // vor dem Flop: Blinds, drei Calls, Raise, fünf Calls – keine Zeile doppelt oder verloren
  assert.deepEqual(t.slice(1, flop).map((x) => parseLine(x, g)?.act), ['sb', 'bb', 'call', 'call', 'call', 'put', 'call', 'call', 'call', 'call', 'call']);
});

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
  const sitzung = { id: 'a', identitaet: 'sitzung' }, stabil = { id: 'b', identitaet: 'stabil', freigegeben: true };
  // H1-d: 'stabil' nur in einer freigegebenen Umgebung – ohne Freigabe je Sitzung getrennt
  assert.notEqual(identify({ id: 'b', identitaet: 'stabil' }, 'Vera', 's1').player, identify({ id: 'b', identitaet: 'stabil' }, 'Vera', 's2').player);
  assert.equal(identify({ id: 'b', identitaet: 'stabil' }, 'Vera', 's1').kind, 'sitzung');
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
  const k1 = assignIdentities(structuredClone(h), stabil, 's1')[0].key, k2 = assignIdentities(structuredClone(h), { id: 'c', identitaet: 'stabil', freigegeben: true }, 's1')[0].key;
  assert.notEqual(k1, k2);
  assert.ok(k1.startsWith(`${nsOf('b')}/`));
});

const rowsOf = (spec) => spec.map(([name, act, amount, street]) => ({ name, act, amount: amount ?? null, street, readings: 2 }));

test('HA-P2 fehlende Straßenzeile: Aktion nach abgeschlossener Setzrunde ⇒ keine Teilbeobachtung, nichts ergänzt (L-H26, echte Zeilen p4)', () => {
  const seg = (spec, extra = {}) => ({ game: 1, hand: 2, rows: rowsOf(spec), gap: false, unparsed: 0, gapStreets: [], unparsedStreets: [], maxStreet: 0, ...extra });
  const pre2 = [['Player 5', 'sb', 10, 0], ['Human Player', 'bb', 20, 0], ['Player 1', 'call', 20, 0], ['Player 2', 'call', 20, 0], ['Player 3', 'call', 20, 0],
    ['Player 4', 'call', 20, 0], ['Player 5', 'call', 10, 0], ['Human Player', 'fold', null, 0]];
  // Hand 2: Flop-Zeile in keinem Lesebild als Straße erkannt („~- Flop —- (84.64.49)“) ⇒ Flop-Bet stünde als Preflop-Raise da
  const lost = seg([...pre2, ['Player 5', 'put', 140, 0], ['Player 1', 'fold', null, 0], ['Player 2', 'fold', null, 0], ['Player 3', 'fold', null, 0], ['Player 4', 'fold', null, 0], ['Player 5', 'win', 260, 4]]);
  const why = [];
  assert.equal(partialFromSegment(lost, why), null);
  assert.match(why.join(' '), /Player 5 nach abgeschlossener Setzrunde/);
  assert.equal(analyzeRows(lost.rows).ok, false);
  // dieselbe Hand mit gelesener Flop-Zeile ⇒ gültig, Bet auf dem Flop
  const read = seg([...pre2, ['Player 5', 'put', 140, 1], ['Player 1', 'fold', null, 1], ['Player 2', 'fold', null, 1], ['Player 3', 'fold', null, 1], ['Player 4', 'fold', null, 1], ['Player 5', 'win', 260, 4]], { maxStreet: 1 });
  const ok = partialFromSegment(read);
  assert.equal(ok.quality, 'aktionen');
  assert.deepEqual(analyzeRows(ok.rows).actions.filter((x) => x.name === 'Player 5' && x.street === 1).map((x) => x.type), ['bet']);
  // Hand 4: Flop-Zeile fehlt, Handende fehlt ⇒ Stufe „preflop“ würde Flop-Checks und -Bet als Preflop zählen ⇒ abgelehnt
  const h4 = seg([['Player 1', 'sb', 10, 0], ['Player 2', 'bb', 20, 0], ['Player 3', 'call', 20, 0], ['Player 4', 'call', 20, 0], ['Player 5', 'call', 20, 0], ['Human Player', 'fold', null, 0],
    ['Player 1', 'call', 10, 0], ['Player 2', 'check', null, 0], ['Player 1', 'check', null, 0], ['Player 2', 'check', null, 0], ['Player 3', 'check', null, 0], ['Player 4', 'check', null, 0],
    ['Player 5', 'put', 20, 0], ['Player 1', 'fold', null, 0], ['Player 2', 'fold', null, 0], ['Player 3', 'call', 20, 0], ['Player 4', 'call', 20, 0], ['Player 3', 'check', null, 2]], { maxStreet: 3 });
  assert.equal(partialFromSegment(h4), null);
  // gültige Folgen bleiben gültig: Short-All-in-Call, Walk im Big Blind, Heads-up
  assert.ok(analyzeRows(rowsOf([['A', 'sb', 50, 0], ['B', 'bb', 100, 0], ['C', 'put', 300, 0], ['A', 'call', 50, 0], ['B', 'call', 200, 0], ['B', 'check', null, 1], ['C', 'put', 400, 1], ['B', 'fold', null, 1]])).ok);
  assert.ok(analyzeRows(rowsOf([['A', 'sb', 50, 0], ['B', 'bb', 100, 0], ['C', 'fold', null, 0], ['A', 'fold', null, 0]])).ok);
  assert.ok(analyzeRows(rowsOf([['A', 'sb', 50, 0], ['B', 'bb', 100, 0], ['A', 'call', 50, 0], ['B', 'check', null, 0], ['B', 'check', null, 1], ['A', 'put', 100, 1], ['B', 'call', 100, 1]])).ok);
  // Walk: danach handelt niemand mehr; Aktion nach eigenem Fold ist ebenso unmöglich
  assert.match(analyzeRows(rowsOf([['A', 'sb', 50, 0], ['B', 'bb', 100, 0], ['C', 'fold', null, 0], ['A', 'fold', null, 0], ['B', 'check', null, 0]])).reason, /abgeschlossener Setzrunde/);
  assert.match(analyzeRows(rowsOf([['A', 'sb', 50, 0], ['B', 'bb', 100, 0], ['C', 'fold', null, 0], ['C', 'call', 100, 0]])).reason, /nach Fold/);
});

test('HA-P1 Teilbeobachtungen: Sicherheitsstufen, Widersprüche und unsichere Namen', () => {
  const pre = [['A', 'sb', 50, 0], ['B', 'bb', 100, 0], ['C', 'put', 300, 0], ['A', 'fold', null, 0], ['B', 'put', 200, 0]];
  const full = { game: 1, hand: 1, rows: rowsOf([...pre, ['B', 'check', null, 1], ['C', 'put', 400, 1], ['B', 'fold', null, 1], ['C', 'win', 650, 4]]), gap: false, unparsed: 0, gapStreets: [], unparsedStreets: [], maxStreet: 1 };
  assert.equal(partialFromSegment(full).quality, 'aktionen');
  // Lesefehler im Betrag (Prüfsumme Einsätze/Auszahlungen stimmt nicht) ⇒ nur Preflop-Aktionsarten
  const misread = structuredClone(full); misread.rows.find((r) => r.name === 'B' && r.act === 'put' && r.street === 0).amount = 150;
  assert.equal(partialFromSegment(misread).quality, 'preflop');
  // B erscheint durch den Lesefehler als All-in-Call und handelt danach weiter ⇒ Widerspruch wird benannt (vor L-H26: Prüfsumme)
  assert.match(partialFromSegment(misread).note, /B nach All-in-Call/);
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
const ENV = { id: 'test-trainer', name: 'Test', identitaet: 'stabil', freigegeben: true }; // freigegebene Umgebung (Nachweis im Archiv, siehe freigebenSynthetisch)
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
  await freigebenSynthetisch(a, ENV.id, ['rec1', 'rec2', 'rec3']);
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
  await freigebenSynthetisch(a, 'e1', ['r0', 'r1']);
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

test('HA-A3 nach Programmende während der Auswertung: Eintrag „läuft“ wird als abgebrochen geschlossen, Fortsetzung bleibt möglich (L-H25)', async () => {
  const dir = tmp(), file = join(dir, 'h.sqlite');
  let a = await Archive.open(file);
  const chain = '7'.repeat(64);
  await freigebenSynthetisch(a, ENV.id, ['rec7']);
  const b1 = await a.beginAnalysis({ id: 'rec7', chain, trainer: 'Test' }, 't');
  await a.close(); // Programmende mitten in der Auswertung: kein failAnalysis, kein ingest
  a = await Archive.open(file);
  assert.equal(a.get('SELECT status FROM ha_auswertungen WHERE nr = ?', b1.nr).status, 'läuft');
  assert.equal(await a.closeInterruptedAnalyses(), 1);
  // K2 (M5/M6/M8): Unterbrechung ist kein Fehler – „unterbrochen“ ohne Fehlertext, Grund als Hinweis
  const r1 = a.get('SELECT status, beendet, fehler, zusammenfassung FROM ha_auswertungen WHERE nr = ?', b1.nr);
  assert.equal(r1.status, 'unterbrochen'); assert.ok(r1.beendet); assert.equal(r1.fehler, null); assert.match(JSON.parse(r1.zusammenfassung).hinweis, /Programm während der Auswertung beendet/);
  assert.equal(a.get('SELECT status FROM ha_aufnahmen WHERE id = ?', 'rec7').status, 'unterbrochen'); // wird beim Start wieder eingereiht
  assert.equal(await a.closeInterruptedAnalyses(), 0); // wiederholbar ohne Wirkung
  // Fortsetzung: neuer Lauf, Abschluss; der alte Eintrag bleibt als abgebrochen stehen, nichts steht mehr auf „läuft“
  const b2 = await a.beginAnalysis({ id: 'rec7', chain }, 't');
  assert.equal(b2.duplicate, false);
  await a.ingestAnalysis(result('rec7', chain, { hands: [completeHand(1, 1, Date.UTC(2026, 11, 7, 12))] }), b2.nr);
  assert.deepEqual(a.all('SELECT nr, status FROM ha_auswertungen ORDER BY nr').map((r) => [r.nr, r.status]), [[b1.nr, 'unterbrochen'], [b2.nr, 'abgeschlossen']]);
  assert.equal(await a.closeInterruptedAnalyses(), 0);
  assert.equal(a.get('SELECT status FROM ha_aufnahmen WHERE id = ?', 'rec7').status, 'übernommen');
  assert.ok((await a.verify()).ok);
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
  const r0 = await analyzeRecording({ recording: { id: 'x', chain: 'f'.repeat(64), created: null, times: [0, 1000, 2000] }, getFrame: async () => foreign, environments: [env], freigabe: [env.id], ocrFactory: null });
  assert.equal(r0.status, 'kalibrierung-erforderlich');
  assert.equal(r0.contexts.length, 0);
  // 2. Tischbilder mit sichtbarem Protokoll (Texterkennung simuliert: Zeilenfenster wandert mit)
  const log = ['1. Hand #1 · Button: Vera', '2. Vera postet Small Blind 0,50', '3. Kalle postet Big Blind 1,00', '4. Vera: Raise auf 3,00', '5. Kalle: Fold', '6. Vera gewinnt Pot 4,00',
    '7. Hand #2 · Button: Kalle', '8. Kalle postet Small Blind 0,50', '9. Vera postet Big Blind 1,00', '10. Kalle: Call 0,50', '11. Vera: Check', '12. Flop: 2c 3d 4h', '13. Vera: Bet 2,00', '14. Kalle: Fold', '15. Vera gewinnt Pot 4,00'];
  const n = log.length;
  const times = Array.from({ length: n }, (_, i) => i * 1000);
  const window = (i) => log.slice(Math.max(0, i - 5), Math.max(6, i + 1)); // Protokollfenster mit 6 Zeilen
  const ocrFactory = async () => ({ read: async (img, rect) => { assert.deepEqual(rect, env.layout.regions.log); ocrCalls++; return window(cur); }, close: async () => {} });
  let cur = 0, ocrCalls = 0;
  // Protokollinhalt steht im Bild: je Protokollfenster ein anderer Pixel im Protokollbereich (L-H14 vergleicht die Ausschnitte)
  const { toPixels } = await import('../../src/vision/image.js');
  const lp = toPixels(tableImg, env.layout.regions.log);
  const getFrame = async (seq) => { cur = seq; const im = { ...tableImg, data: new Uint8ClampedArray(tableImg.data) }; im.data[((lp.y0 + 1) * im.width + lp.x0 + 1 + Math.max(5, seq)) * 4] ^= 0xff; return im; };
  // H1: dieselben Bilder ohne Freigabe ⇒ gesperrt, keine Texterkennung, keine Daten
  const rg = await analyzeRecording({ recording: { id: 'y', chain: 'e'.repeat(64), created: '2026-12-07T12:00:00.000Z', times }, getFrame, environments: [env], freigabe: [], ocrFactory });
  assert.equal(rg.status, 'quelle-nicht-freigegeben');
  assert.equal(rg.contexts.length, 1); assert.equal(rg.contexts[0].gesperrt, true);
  assert.deepEqual([rg.contexts[0].hands.length, rg.contexts[0].partials.length, rg.contexts[0].players.length, rg.contexts[0].rejected.length], [0, 0, 0, 0]);
  assert.equal(ocrCalls, 0, 'gesperrt ⇒ keine Texterkennung');
  await assert.rejects(analyzeRecording({ recording: { id: 'y', chain: 'e'.repeat(64), created: null, times }, getFrame, environments: [env], ocrFactory }), /Freigabeliste/);
  const r = await analyzeRecording({ recording: { id: 'y', chain: 'e'.repeat(64), created: '2026-12-07T12:00:00.000Z', times }, getFrame, environments: [env], freigabe: [env.id], ocrFactory });
  assert.equal(r.status, 'ausgewertet');
  assert.equal(r.contexts.length, 1);
  const c = r.contexts[0];
  assert.equal(c.hands.length, 0, 'ohne Dealer-Marke keine vollständige Hand');
  // L-H14: Bilder 0–5 zeigen dasselbe Protokollfenster ⇒ eine Texterkennung, fünf Übernahmen
  assert.deepEqual(c.quality.ocr, { runs: n - 5, reused: 5, cached: 0 });
  assert.equal(ocrCalls, n - 5);
  assert.equal(c.partials.length, 2);
  assert.deepEqual(c.partials.map((p) => p.quality), ['aktionen', 'aktionen']);
  assert.ok(c.rejected.every((x) => x.reasons.some((q) => /Dealer-Marke/.test(q))));
  assert.ok(c.partials[0].rows.every((x) => x.player && x.player.startsWith(`${nsOf(env.id)}/`)));
  // L-H12: ohne start (älteres Format) Bezug created mit Hinweis; mit start zählen die Bildzeiten ab start
  assert.ok(c.notes.some((x) => /Zeitbezug ungenau/.test(x)));
  assert.equal(c.partials[0].absMs, Date.parse('2026-12-07T12:00:00.000Z') + c.partials[0].tMs);
  const r2 = await analyzeRecording({ recording: { id: 'y', chain: 'e'.repeat(64), created: '2026-12-07T12:00:00.000Z', start: '2026-12-07T12:00:04.250Z', times }, getFrame, environments: [env], freigabe: [env.id], ocrFactory });
  const c2 = r2.contexts[0];
  assert.ok(!c2.notes.some((x) => /Zeitbezug/.test(x)));
  assert.equal(c2.partials[0].absMs, Date.parse('2026-12-07T12:00:04.250Z') + c2.partials[0].tMs);
});

// ---- L-H12: Zeitbezug der Aufzeichnung = Beginn der Bildübernahme (nicht Anlegen der Datei vor dem Freigabedialog) ----------------
test('HA-Z1 Aufzeichnung: start = Eingang des ersten Bildes − t, liegt nach created um die Dialogdauer; nur einmal gesetzt', async () => {
  const { RecordingStore } = await import('../../src/capture/rec-store.js');
  const { encodePng } = await import('../../src/vision/png.js');
  const { storeSource } = await import('../../src/pipeline/source.js');
  const st = new RecordingStore(tmp());
  const { id } = st.create({ trainer: 'Test' });
  await new Promise((r) => setTimeout(r, 400)); // „Freigabedialog“
  const px = (k) => encodePng({ width: 4, height: 4, data: new Uint8ClampedArray(64).fill(k) });
  const before = Date.now();
  assert.ok(st.append(id, { t: 120, png: px(1), w: 4, h: 4 }).ok);
  const after = Date.now();
  assert.ok(st.append(id, { t: 620, png: px(2), w: 4, h: 4 }).ok);
  const info = st.finish(id);
  const created = Date.parse(info.created), start = Date.parse(info.start);
  assert.ok(start >= before - 120 && start <= after - 120, 'start = Eingang − t');
  assert.ok(start - created >= 250, 'Dialogdauer nicht in den Bildzeiten');
  assert.equal(storeSource(st, id).recording.start, info.start);
  st.closeReaders();
});

// ---- L-H07: Spielerwechsel zwischen Händen (Bestätigung durch die Folgehand) und Profilangabe „Nachkauf zwischen Händen“ ----------
test('HA-G5 Spielerwechsel: erste Hand mit neuem Namen zurückgestellt, Folgehand bestätigt; einmalige Fehllesung kostet nur ihre Hand; ohne Fortschreibung bei Nachkauf-Profil', async () => {
  const { compileGrammar } = await import('../../src/layouts/grammar.js');
  const { handsFromTextlog } = await import('../../src/vision/textlog-run.js');
  const { readFileSync } = await import('node:fs');
  const json = JSON.parse(readFileSync(new URL('../../src/layouts/pokerth-1.1/grammatik.json', import.meta.url), 'utf8'));
  const G0 = compileGrammar(json), GN = compileGrammar({ ...json, tisch: { nachkaufZwischenHaenden: true } });
  assert.equal(G0.table.carry, true); assert.equal(GN.table.carry, false);
  assert.throws(() => compileGrammar({ ...json, tisch: { anders: 1 } }), /tisch/);
  const hand = (n, p5) => [`## Game: 1 | Hand: ${n} ##`, 'Player 3 posts small blind ($20)', 'Player 4 posts big blind ($40)', `${p5} folds.`, 'Human Player folds.', 'Player 1 folds.', 'Player 2 folds.', 'Player 3 folds.', 'Player 4 wins $60'];
  const run = (names, G, stacksFor = () => [5000, 4000, 3000, 2000, 6000, 7000]) => {
    const lines = names.flatMap((p5, i) => hand(7 + i, p5));
    const res = (k) => ({ layout: 'passend', board: [], hero: [], stacks: stacksFor(k).map((v) => (v < 0 ? { state: 'unsicher' } : { state: 'erkannt', value: v })), button: 2 });
    // ein Bild je zwei neue Zeilen (Fenster 6 Zeilen), Bild davor ohne Protokoll ⇒ Startstacks; Handindex je Bild für die Stacks
    const frames = [{ t: 0, lines: [], res: res(0) }];
    for (let end = 2, f = 1; end <= lines.length + 1; end += 2, f++) frames.push({ t: 1000 * f, lines: lines.slice(Math.max(0, end - 6), Math.min(end, lines.length)), res: res(Math.floor((end + 1) / 9)) }); // Bild unmittelbar vor dem Kopf der Hand k zeigt deren Startstacks
    return handsFromTextlog(frames, { trainer: 'x', recording: 'rec', grammar: G });
  };
  // Wechsel auf Platz 6 (Index 5): Hand 8 zurückgestellt, Hand 9 und 10 übernommen
  let r = run(['Player 5', 'Neu 9', 'Neu 9', 'Neu 9'], GN);
  assert.deepEqual(r.segments.map((s) => s.ok), [true, false, true, true], JSON.stringify(r.rejected));
  assert.match(r.rejected[0].reasons[0], /möglicher Spielerwechsel/);
  assert.equal(r.accepted[1].seats.find((s) => s.seat === 5).name, 'Neu 9');
  // einmalige Fehllesung: nur Hand 8 zurückgestellt, Hand 9 mit dem bisherigen Namen wieder übernommen
  r = run(['Player 5', 'Player S', 'Player 5'], GN);
  assert.deepEqual(r.segments.map((s) => s.ok), [true, false, true]);
  // zwei verschiedene neue Namen nacheinander bestätigen sich nicht gegenseitig
  r = run(['Player 5', 'Neu 9', 'Neu 8'], GN);
  assert.deepEqual(r.segments.map((s) => s.ok), [true, false, false]);
  // Fortschreibung: mit Standardprofil widerspricht das (unveränderte) Bild der Bilanz der Vorhand ⇒ abgelehnt; Nachkauf-Profil nutzt nur
  // das Bild; fehlt der Bildwert, wird beim Nachkauf-Profil nicht fortgeschrieben ⇒ abgelehnt statt erfunden
  assert.match(run(['Player 5', 'Player 5'], G0).rejected[0].reasons[0], /Fortschreibung/);
  assert.deepEqual(run(['Player 5', 'Player 5'], GN).segments.map((s) => s.ok), [true, true]);
  r = run(['Player 5', 'Player 5'], GN, (k) => (k === 1 ? [5000, 4000, 3000, -1, 6000, 7000] : [5000, 4000, 3000, 2000, 6000, 7000]));
  assert.match(r.rejected[0].reasons[0], /Startstack unsicher/);
});

test('HA-G6 Zeilenzusammenführung: sich wiederholende Hände ⇒ Fenster liegt am Protokollende an, keine Zeile geht verloren (L-H08)', async () => {
  const { compileGrammar } = await import('../../src/layouts/grammar.js');
  const { readFileSync } = await import('node:fs');
  const G = compileGrammar(JSON.parse(readFileSync(new URL('../../src/layouts/pokerth-1.1/grammatik.json', import.meta.url), 'utf8')));
  const lines = [7, 8, 9, 10].flatMap((n) => [`## Game: 1 | Hand: ${n} ##`, 'Player 3 posts small blind ($20)', 'Player 4 posts big blind ($40)', 'Player 5 folds.', 'Human Player folds.', 'Player 1 folds.', 'Player 2 folds.', 'Player 3 folds.', 'Player 4 wins $60']);
  const frames = [];
  for (let end = 2, f = 1; end <= lines.length + 1; end += 2, f++) frames.push({ frame: 1000 * f, lines: lines.slice(Math.max(0, end - 6), Math.min(end, lines.length)) });
  const m = mergeWindows(frames, { grammar: G });
  assert.deepEqual(m.gaps, []);
  assert.deepEqual(m.lines.map((l) => l.text), lines);
  // letzte Zeile des Vorbilds fehlt im Folgebild (nur kurz sichtbar): keine Lücke, nichts verdoppelt
  const flicker = [{ frame: 1, lines: lines.slice(0, 6) }, { frame: 2, lines: lines.slice(0, 5) }, { frame: 3, lines: lines.slice(2, 9) }];
  const m2 = mergeWindows(flicker, { grammar: G });
  assert.deepEqual(m2.gaps, []); assert.deepEqual(m2.lines.map((l) => l.text), lines.slice(0, 9));
});

// ---- L-H09: Lückenschwelle für Zahlen (Beschriftung hinter dem Stack) und auszublendende Zeilen im Protokollbereich --------------
test('HA-V1 thresholds.numberGap: Zahl endet an der ersten breiten Lücke; ohne Angabe würde die Beschriftung dahinter mitgelesen', async () => {
  const { STYLES } = await import('../vision/synth.js');
  const { newLayout, validateLayout } = await import('../../src/vision/layout.js');
  const { learnNumber, recognizeNumber } = await import('../../src/vision/recognize.js');
  const F = STYLES.A.font;
  const canvas = (W, H) => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(250) });
  const draw = (img, txt, x, y, s) => {
    for (const ch of txt) {
      F[ch].forEach((row, ry) => [...row].forEach((c, rx) => { if (c !== '#') return; for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) { const i = ((y + ry * s + yy) * img.width + x + rx * s + xx) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 20; } }));
      x += (ch === ',' ? 3 : 6) * s;
    }
    return x;
  };
  const L = newLayout({ id: 't', trainer: 't' });
  const learnImg = canvas(260, 40); draw(learnImg, '1234567890', 4, 6, 3);
  learnNumber(learnImg, { x: 0, y: 0, w: 1, h: 1 }, '1234567890', L);
  // „93,50“ groß, Lücke, „94“ kleiner (wie „93,50 94 BB“ am Platz)
  const img = canvas(220, 40); const x1 = draw(img, '93,50', 4, 6, 3); draw(img, '94', x1 + 14, 12, 2);
  const r = { x: 0, y: 0, w: 1, h: 1 };
  const ohne = recognizeNumber(img, r, L);
  assert.notEqual(ohne.value, 9350, 'ohne Schwelle gehört die Beschriftung zur Zahl (falsch gelesen oder unsicher)');
  L.thresholds.numberGap = 0.6;
  assert.deepEqual([recognizeNumber(img, r, L).state, recognizeNumber(img, r, L).value], ['erkannt', 9350]);
  // Rundreise über die Profilprüfung; ungültige Werte abgelehnt
  assert.equal(validateLayout(JSON.parse(JSON.stringify({ ...L, templates: { rank: {}, suit: {}, digit: Object.fromEntries(Object.entries(L.templates.digit).map(([k, v]) => [k, v.map((a) => Array.from(a))])), name: {} } }))).thresholds.numberGap, 0.6);
  assert.throws(() => validateLayout({ ...L, templates: { rank: {}, suit: {}, digit: {}, name: {} }, thresholds: { numberGap: 9 } }), /numberGap/);
});

test('HA-G7 Grammatik „ausblenden“: Fußzeile unter kurzem Protokoll verdrängt keine Protokollzeile', async () => {
  const { compileGrammar } = await import('../../src/layouts/grammar.js');
  const { readFileSync } = await import('node:fs');
  const json = JSON.parse(readFileSync(new URL('../../src/layouts/pokerth-1.1/grammatik.json', import.meta.url), 'utf8'));
  const log = ['## Game: 1 | Hand: 7 ##', 'Player 3 posts small blind ($20)', 'Player 4 posts big blind ($40)', 'Player 5 folds.', 'Human Player folds.', 'Player 1 folds.'];
  const footer = 'Datenschutz & Rechtliches';
  const frames = [{ frame: 1, lines: [...log.slice(0, 3), footer] }, { frame: 2, lines: [...log.slice(0, 4), footer] }, { frame: 3, lines: log.slice(0, 6) }];
  const G = compileGrammar({ ...json, ausblenden: 'Datenschutz|Rechtliches' });
  assert.deepEqual(mergeWindows(frames, { grammar: G }).lines.map((l) => l.text), log);
  assert.throws(() => compileGrammar({ ...json, ausblenden: '(' }), /Ausblenden/);
});

// ---- L-H11: Button ohne Dealer-Marke aus Protokollreihenfolge und festem eigenem Platz (Grammatik tisch.eigenerName) --------------
test('HA-G8 Button aus eigenem Platz: abgeleitet und gekennzeichnet; ohne eigenen Namen abgelehnt; Marke gegen eigenen Platz geprüft', async () => {
  const { handsFromTextlog } = await import('../../src/vision/textlog-run.js');
  const { buttonFromSelf } = await import('../../src/vision/textlog.js');
  // Startstacks hier aus dem Bild vor dem Handkopf (der Test prüft die Button-Ableitung; Rückrechnung aus den Handbildern: HA-G10)
  const json0 = JSON.parse(readFileSync(here('../../src/layouts/pokertrainer-2.1/grammatik.json'), 'utf8'));
  const json = { ...json0, zeitfenster: { ...json0.zeitfenster, startstacks: 'vorHandkopf' } };
  const G = compileGrammar(json);
  assert.equal(G.table.selfName, 'Du'); assert.equal(G.table.carry, false);
  assert.throws(() => compileGrammar({ ...json, tisch: { eigenerName: '' } }), /tisch/);
  assert.throws(() => compileGrammar({ ...json, tisch: { eigenerName: 7 } }), /tisch/);
  const log = ['1. Hand #5 · Button: Yara', '2. Udo postet Small Blind 0,50', '3. Du postet Big Blind 1,00', '4. Hedda: Fold', '5. Vivi: Fold', '6. Hanna: Fold',
    '7. Yara: Fold', '8. Udo: Call 0,50', '9. Du: Check', '10. Flop: 2♣ 3♦ 4♥', '11. Udo: Bet 1,00', '12. Du: Fold', '13. Nicht gecallter Einsatz 1,00 zurück an Udo', '14. Udo gewinnt Pot 2,00'];
  const card = (c) => ({ state: 'erkannt', card: c });
  // stacks: Bild unmittelbar vor dem Handkopf (Startstacks); in der Hand gelesene Stacks spielen keine Rolle
  const run = (G, { button = null, heroSeat = 0, stacks = [10000, 10000, 10000, 10000, 10000, 10000] } = {}) => {
    const res = (pre) => ({ layout: 'passend', board: pre ? [] : [card('2c'), card('3d'), card('4h')], hero: [], button: pre ? null : button,
      stacks: (pre ? stacks : [9900, 10000, 10000, 10000, 10000, 9950]).map((v) => (v < 0 ? { state: 'unsicher' } : { state: 'erkannt', value: v })) });
    const frames = [{ t: 0, lines: [], res: res(true) }];
    for (let end = 3, f = 1; end <= log.length + 1; end += 2, f++) frames.push({ t: 1000 * f, lines: log.slice(Math.max(0, end - 8), Math.min(end, log.length)), res: res(false) });
    return handsFromTextlog(frames, { trainer: 'pokertrainer-2.1', recording: 'rec', grammar: G, heroSeat });
  };
  // ohne Marke, mit eigenem Namen: Button = Platz 5 (Index 4), Namen im Uhrzeigersinn ab dem eigenen Platz
  let r = run(G);
  assert.equal(r.accepted.length, 1, JSON.stringify(r.rejected));
  const h = r.accepted[0];
  assert.equal(h.button, 4);
  assert.deepEqual(h.seats.map((s) => [s.seat, s.name]), [[0, 'Du'], [1, 'Hedda'], [2, 'Vivi'], [3, 'Hanna'], [4, 'Yara'], [5, 'Udo']]);
  assert.equal(h.source.buttonFrom, 'Protokollreihenfolge und eigener Platz');
  assert.equal(h.hero, 0);
  // ohne Angabe des eigenen Namens: wie bisher keine Hand ohne Marke
  const G0 = compileGrammar({ ...json, tisch: { nachkaufZwischenHaenden: true } });
  r = run(G0);
  assert.equal(r.accepted.length, 0); assert.match(r.rejected[0].reasons[0], /Dealer-Marke nicht sicher erkannt/);
  // erkannte Marke stimmt ⇒ übernommen (Quelle Marke); Profil mit falschem eigenem Platz ⇒ abgelehnt statt falsch zugeordnet
  r = run(G, { button: 4 });
  assert.equal(r.accepted.length, 1); assert.equal(r.accepted[0].source.buttonFrom, 'Dealer-Marke');
  r = run(G, { button: 4, heroSeat: 1 });
  assert.equal(r.accepted.length, 0); assert.match(r.rejected[0].reasons[0], /eigener Name „Du“ nicht auf dem eigenen Platz/);
  // Stack eines Platzes unsicher ⇒ Plätze nicht eindeutig ⇒ keine Ableitung
  r = run(G, { stacks: [10000, 10000, -1, 10000, 10000, 10000] });
  assert.equal(r.accepted.length, 0); assert.match(r.rejected[0].reasons[0], /Button nicht ableitbar/);
  // Heads-up: Button = Small Blind
  const seg = { rows: [{ name: 'Du', act: 'sb', street: 0 }, { name: 'Gegner', act: 'bb', street: 0 }] };
  assert.deepEqual(buttonFromSelf(seg, { stacks: [100, -1, 0, 200, 0, 0] }, { heroSeat: 0, selfName: 'Du' }), { seat: 0 });
  assert.deepEqual(buttonFromSelf({ rows: [...seg.rows].reverse().map((x, i) => ({ ...x, act: i ? 'bb' : 'sb' })) }, { stacks: [100, -1, 0, 200, 0, 0] }, { heroSeat: 0, selfName: 'Du' }), { seat: 3 });
  assert.match(buttonFromSelf(seg, { stacks: [100, 0, 0, 200, 0, 0] }, { heroSeat: 0, selfName: 'Ich' }).reason, /nicht im Protokoll/);
});

// ---- L-H10: Zeilensuche im Zahlenbereich (Boxhöhe wechselt) und Dezimalform -------------------------------------------------
test('HA-V2 numberLineSearch/numberDecimals: nur vollständige Zeilen zählen, genau eine Betragszeile; „86“ ohne Dezimalteil ist kein Betrag', async () => {
  const { STYLES } = await import('../vision/synth.js');
  const { newLayout, validateLayout } = await import('../../src/vision/layout.js');
  const { learnNumber, recognizeNumber, lineBands } = await import('../../src/vision/recognize.js');
  const F = STYLES.A.font;
  const canvas = (W, H) => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(250) });
  const draw = (img, txt, x, y, s) => { for (const ch of txt) { F[ch].forEach((row, ry) => [...row].forEach((c, rx) => { if (c !== '#') return; for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) { const i = ((y + ry * s + yy) * img.width + x + rx * s + xx) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 20; } })); x += (ch === ',' ? 3 : 6) * s; } };
  const L = newLayout({ id: 't', trainer: 't' });
  const learnImg = canvas(260, 40); draw(learnImg, '1234567890', 4, 6, 3);
  learnNumber(learnImg, { x: 0, y: 0, w: 1, h: 1 }, '1234567890', L);
  // Box: Zeile „AKQ“ (Name), „93,50“ (Stack), „86“ (HUD); Zeilenhöhe 7·3 = 21 px (Komma bis Zeile 8)
  const box = canvas(200, 120); draw(box, 'AKQ', 4, 4, 3); draw(box, '93,50', 4, 34, 3); draw(box, '86', 4, 66, 3);
  const bands = lineBands(box, { x: 0, y: 0, w: 1, h: 1 });
  assert.equal(bands.length, 3);
  const R = (y0, y1) => ({ x: 0, y: y0 / 120, w: 1, h: (y1 - y0) / 120 });
  const stackBand = bands[1], hudBand = bands[2];
  L.thresholds.numberLineSearch = true;
  // Bereich enthält Stack vollständig, Name und HUD nur angeschnitten ⇒ 9350
  let r = recognizeNumber(box, R(stackBand.y0 - 8, hudBand.y0 + 5), L);
  assert.deepEqual([r.state, r.value], ['erkannt', 9350]);
  // Stack und HUD vollständig: ohne Dezimalform zwei Zahlenzeilen ⇒ unsicher; mit numberDecimals 2 ist „86“ kein Betrag ⇒ 9350
  r = recognizeNumber(box, R(stackBand.y0 - 4, hudBand.y1 + 4), L);
  assert.equal(r.state, 'unsicher'); assert.match(r.reason, /mehrere Zahlenzeilen/);
  L.thresholds.numberDecimals = 2;
  r = recognizeNumber(box, R(stackBand.y0 - 4, hudBand.y1 + 4), L);
  assert.deepEqual([r.state, r.value], ['erkannt', 9350]);
  // Stack am Rand abgeschnitten ⇒ keine vollständige Zeile ⇒ unsicher (nie die angeschnittene Zeile lesen)
  r = recognizeNumber(box, R(stackBand.y0 + 3, stackBand.y1 + 4), L);
  assert.equal(r.state, 'unsicher');
  // leerer Bereich ⇒ leer
  assert.equal(recognizeNumber(box, R(100, 118), L).state, 'leer');
  // Lernen: die eine vollständige Zeile mit passender Ziffernzahl; passt keine Zeile zur Beschriftung ⇒ abgelehnt statt falsch gelernt
  const L3 = newLayout({ id: 't', trainer: 't' }); L3.thresholds.numberLineSearch = true; L3.thresholds.numberDecimals = 2;
  learnNumber(box, R(stackBand.y0 - 8, hudBand.y0 + 5), '93,50', L3);
  assert.equal(L3.templates.digit['9'].length, 1);
  assert.throws(() => learnNumber(box, R(stackBand.y0 - 8, hudBand.y0 + 5), '1.234,50', L3), /Keine eindeutige Zahlenzeile/);
  // Profilprüfung
  const T = { rank: {}, suit: {}, digit: {}, name: {} };
  const P = validateLayout({ ...L, templates: T });
  assert.equal(P.thresholds.numberLineSearch, true); assert.equal(P.thresholds.numberDecimals, 2);
  assert.throws(() => validateLayout({ ...L, templates: T, thresholds: { numberDecimals: 5 } }), /numberDecimals/);
  assert.throws(() => validateLayout({ ...L, templates: T, thresholds: { numberLineSearch: 'ja' } }), /numberLineSearch/);
});

// ---- L-H13: Startstacks aus den ersten Bildern der Hand (Nachkauf/Gegnertausch erst mit dem Handkopf sichtbar) ------------------
test('HA-G10 Startstacks „ersteHandbilder“: angezeigt + sichtbare Einsätze − Auszahlungen, zwei Bilder übereinstimmend; Nachkauf richtig', async () => {
  const { handsFromTextlog } = await import('../../src/vision/textlog-run.js');
  const json = JSON.parse(readFileSync(here('../../src/layouts/pokertrainer-2.1/grammatik.json'), 'utf8'));
  const G = compileGrammar(json);
  assert.equal(G.timing.stacks, 'ersteHandbilder');
  assert.throws(() => compileGrammar({ ...json, zeitfenster: { startstacks: 'irgendwann' } }), /Zeitfenster/);
  const seatOf = { Du: 0, Hedda: 1, Vivi: 2, Hanna: 3, Yara: 4, Udo: 5 };
  const log = ['1. Hand #5 · Button: Yara', '2. Udo postet Small Blind 0,50', '3. Du postet Big Blind 1,00', '4. Hedda: Fold', '5. Vivi: Fold', '6. Hanna: Fold',
    '7. Yara: Fold', '8. Udo: Call 0,50', '9. Du: Check', '10. Flop: 2♣ 3♦ 4♥', '11. Udo: Bet 1,00', '12. Du: Fold', '13. Nicht gecallter Einsatz 1,00 zurück an Udo', '14. Udo gewinnt Pot 2,00'];
  // Wirkung jeder Zeile auf den angezeigten Stack (Einsatz −, Auszahlung +)
  const eff = [null, ['Udo', -50], ['Du', -100], null, null, null, null, ['Udo', -50], null, null, ['Udo', -100], null, ['Udo', 100], ['Udo', 200]];
  const start = [10000, 10000, 10000, 10000, 10000, 9950];
  const card = (c) => ({ state: 'erkannt', card: c });
  const run = (G, { pre = [10000, 10000, 0, 10000, 10000, 9950], misread = null } = {}) => {
    const shown = (visible) => { const v = start.slice(); for (let i = 0; i < visible; i++) if (eff[i]) v[seatOf[eff[i][0]]] += eff[i][1]; return v; };
    const res = (vals, f) => ({ layout: 'passend', board: [card('2c'), card('3d'), card('4h')], hero: [], button: null,
      stacks: vals.map((v, s) => (misread && misread.f === f && misread.s === s ? { state: 'erkannt', value: misread.v } : { state: 'erkannt', value: v })) });
    const frames = [{ t: 0, lines: [], res: res(pre, 0) }];
    for (let end = 3, f = 1; end <= log.length + 1; end += 2, f++) { const vis = Math.min(end, log.length); frames.push({ t: 1000 * f, lines: log.slice(Math.max(0, vis - 8), vis), res: res(shown(vis), f) }); }
    return handsFromTextlog(frames, { trainer: 'pokertrainer-2.1', recording: 'rec', grammar: G, heroSeat: 0 });
  };
  // Vor dem Handkopf zeigt der Trainer bei Vivi noch 0,00 (Nachkauf erst mit dem neuen Handkopf): aus den ersten Handbildern richtig
  let r = run(G);
  assert.equal(r.accepted.length, 1, JSON.stringify(r.rejected));
  const h = r.accepted[0];
  assert.deepEqual(h.seats.map((s) => s.stack), start);
  assert.ok(!h.source.fields.derived.includes('seats.2.stack'), 'Vivi: Anzeige ohne Einsatz = beobachtet');
  assert.ok(h.source.fields.derived.includes('seats.5.stack') && h.source.fields.derived.includes('seats.0.stack'), 'Blinds: zurückgerechnet = abgeleitet');
  // Standard „vorHandkopf“ mit demselben Bild: Vivis Platz zeigt 0,00 und gilt als leer ⇒ abgelehnt statt 0 oder erfunden; mit
  // Dealer-Marke scheitert dieselbe Hand am fehlenden Startstack
  const GV = compileGrammar({ ...json, zeitfenster: { ...json.zeitfenster, startstacks: 'vorHandkopf' } });
  r = run(GV);
  assert.equal(r.accepted.length, 0); assert.match(r.rejected[0].reasons[0], /Plätze mit Stack \(5\) passen nicht zu den Namen \(6\)/);
  // einmalige Fehllesung in einem der ersten Bilder ⇒ Rückrechnungen widersprechen sich ⇒ abgelehnt
  r = run(G, { misread: { f: 2, s: 3, v: 9000 } });
  assert.equal(r.accepted.length, 0); assert.match(r.rejected[0].reasons[0], /Startstack Hanna unsicher/);
});
