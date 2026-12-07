// Handarchiv – retrospektiver Trainingsbericht (nur Wissen zum Entscheidungszeitpunkt) und Export (9 Blätter, CSV).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { reviewHand, sessionReport, refreshReports, REVIEW_VERSION } from '../../src/review/retro.js';
import { Archive } from '../../src/archive/archive.js';
import { buildSheets, exportXlsx, exportCsv, SHEETS } from '../../src/export/workbook.js';
import { assignIdentities, nsOf } from '../../src/identity/identity.js';
import { scriptHand, freigebenSynthetisch } from '../helpers.js';

const ENV = { id: 'bericht', identitaet: 'stabil', freigegeben: true }; // freigegeben über freigebenSynthetisch
function heroHand(i, ts, script, extra = {}) {
  const h = scriptHand({ players: ['Du', 'Vera', 'Kalle'], ns: nsOf(ENV.id), id: `b-g1-h${i}`, ts, button: 0, script, board: ['Ah', 'Kd', '7c', '2s', '9h'], cards: { 0: 'AsAd', 1: 'QcJc', 2: '8d8c' }, ...extra });
  h.hero = 0; h.heroCards = 'AsAd';
  h.source = { ...h.source, game: 1, hand: i, session: 'sitzung-1' };
  assignIdentities(h, ENV, 'sitzung-1');
  return h;
}

test('HA-R1 Bericht: Entscheidungen nur mit Wissen zum Entscheidungszeitpunkt, getrennte Kategorien, keine Optimalitätsaussage', () => {
  // Button (Du) raist, SB callt, BB foldet; Flop: SB setzt, Du callst; Turn/River check
  const h = heroHand(1, Date.UTC(2026, 11, 7, 12), [['raise', 300], ['call'], ['fold'], ['next'], ['bet', 200], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']]);
  const r = reviewHand(h);
  assert.equal(r.decisions.length, 4);
  const [pre, flop] = r.decisions;
  assert.equal(pre.street, 'Preflop'); assert.equal(pre.board, null);
  assert.equal(flop.street, 'Flop'); assert.equal(flop.board, 'Ah Kd 7c'); // nur die drei sichtbaren Karten
  assert.equal(flop.mathematisch.zuZahlen, 200);
  assert.equal(flop.mathematisch.pot, 900); // 50 + 100 + 300 + 250 preflop, Bet 200 des Gegners
  assert.ok(Math.abs(flop.mathematisch.potOdds.breakEven - 200 / 1100) < 1e-9);
  assert.ok(['exact', 'monte-carlo'].includes(flop.mathematisch.equityZufall.method));
  assert.ok(flop.mathematisch.equityZufall.wert > 0.8); // Drilling Asse gegen eine zufällige Hand
  assert.equal(flop.hypothetisch.method, 'model');
  assert.match(flop.hypothetisch.vergleich, /Fold statt Call/);
  assert.ok(flop.annahmen.length >= 2);
  assert.equal(r.ergebnis.beobachtet, true);
  // keine Wörter, die Optimalität oder Garantien behaupten
  const text = JSON.stringify(r);
  assert.ok(!/GTO|Solver|optimal|garantiert/i.test(text));
  // Hand ohne eigenen Platz ⇒ kein Bericht
  const g = structuredClone(h); g.hero = null;
  assert.equal(reviewHand(g), null);
});

test('HA-X1 Export: neun Blätter in fester Reihenfolge, Excel-taugliche Namen, CSV je Blatt, Berichte enthalten', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ha-export-'));
  const a = await Archive.open(join(dir, 'h.sqlite'));
  await freigebenSynthetisch(a, ENV.id, ['rec'], { identitaet: 'stabil' });
  const t0 = Date.UTC(2026, 11, 7, 12);
  const hands = [1, 2, 3].map((i) => heroHand(i, t0 + i * 60000, [['raise', 300], ['call'], ['fold'], ['next'], ['bet', 200], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']]));
  const chain = 'd'.repeat(64);
  const b = await a.beginAnalysis({ id: 'rec', chain }, 't');
  const players = ['Du', 'Vera', 'Kalle'].map((n, i) => ({ key: `${nsOf(ENV.id)}/${n}`, name: n, player: n, kind: 'stabil', generic: false, review: null, self: i === 0 }));
  await a.ingestAnalysis({ recording: 'rec', chain, frames: 30, unmatchedFrames: 2, status: 'ausgewertet', contexts: [{ index: 1, sessionId: 'sitzung-1', env: ENV.id, startMs: 0, endMs: 300000, absStart: t0, frames: 28,
    hands: hands.map((h) => ({ game: 1, hand: h, tMs: h.ts - t0, absMs: h.ts })), partials: [], rejected: [{ game: 1, hand: 4, tMs: 290000, absMs: t0 + 290000, reasons: ['Lücke im Textprotokoll'] }], players,
    quality: { frames: 28, cardCoverage: 0.9, stackCoverage: 0.8, buttonCoverage: 1, handsInLog: 4, logLines: 40, logGaps: 1 }, notes: [], seatChanges: [] }] }, b.nr);
  const rep = await sessionReport(a, 'sitzung-1');
  // K11: keine Optimalitäts-, Solver- oder Garantieaussagen – auch nicht verneint – im Sitzungsbericht und in keinem Exportblatt
  const FORBIDDEN = /GTO|Solver|optimal|garantiert/i;
  assert.ok(!FORBIDDEN.test(JSON.stringify(rep)), 'Sitzungsbericht');
  await a.saveReport(rep);
  const sheets = await buildSheets(a);
  for (const sh of sheets) assert.ok(!FORBIDDEN.test(JSON.stringify(sh.rows)), `Blatt ${sh.name}`);
  assert.deepEqual(sheets.map((s) => s.name), SHEETS);
  assert.ok(sheets.every((s) => s.name.length <= 31));
  const by = Object.fromEntries(sheets.map((s) => [s.name, s.rows]));
  assert.equal(by.Handhistorien.length, 4);
  assert.deepEqual(by.Handhistorien.map((r) => r.status).sort(), ['verworfen', 'vollständig', 'vollständig', 'vollständig']);
  assert.equal(by['Retrospektive Trainingsberichte'].length, 12); // 3 Hände × 4 eigene Entscheidungen
  assert.equal(by['Spielerübersicht'].find((r) => r.namen === 'Du').eigener, 'ja');
  assert.ok(by['Datenqualität und Abdeckung'].some((r) => /unbekannte Darstellung/.test(r.umgebung)));
  const x = await exportXlsx(a, join(dir, 'export.xlsx'));
  assert.equal(x.sheets.length, 9);
  // Arbeitsmappe enthält die Blattnamen (workbook.xml im ZIP)
  const zip = readFileSync(join(dir, 'export.xlsx'));
  const at = zip.indexOf(Buffer.from('xl/workbook.xml'));
  assert.ok(at > 0);
  const c = await exportCsv(a, join(dir, 'csv'));
  assert.equal(c.files.length, 9);
  assert.ok(readdirSync(join(dir, 'csv')).some((f) => f.includes('Datenqualität_und_Beobachtungsabdeckung')));
  assert.ok(readFileSync(join(dir, 'csv', c.files[3].name), 'utf8').startsWith('﻿'));
  assert.ok((await a.verify()).ok);
  await a.close();
});

test('HA-X2 K11 Oberfläche und Hauptprozess: kein „GTO“, „Solver“, „optimal“, „garantiert“ – auch nicht verneint (L-H23)', () => {
  const FORBIDDEN = /\bGTO\b|Solver|optimal|garantiert/i;
  const root = join(import.meta.dirname, '..', '..');
  const files = [...readdirSync(join(root, 'app')).filter((f) => /\.(html|js)$/.test(f)).map((f) => join(root, 'app', f)),
    ...readdirSync(join(root, 'desktop')).filter((f) => /\.(cjs|mjs)$/.test(f)).map((f) => join(root, 'desktop', f))];
  assert.ok(files.length >= 7, 'Oberflächen- und Desktopdateien gefunden');
  for (const f of files) {
    const m = FORBIDDEN.exec(readFileSync(f, 'utf8'));
    assert.equal(m, null, `${f}: „${m && m[0]}“`);
  }
});

test('HA-X3 veraltete Berichte (ältere Berichtsversion) werden beim Erneuern ersetzt, fehlende erstellt, aktuelle bleiben (L-H24)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ha-erneuern-'));
  const a = await Archive.open(join(dir, 'h.sqlite'));
  await freigebenSynthetisch(a, ENV.id, ['rec'], { identitaet: 'stabil' });
  const t0 = Date.UTC(2026, 11, 7, 12), chain = 'e'.repeat(64);
  const hands = [1, 2].map((i) => heroHand(i, t0 + i * 60000, [['raise', 300], ['call'], ['fold'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']]));
  const players = ['Du', 'Vera', 'Kalle'].map((n, i) => ({ key: `${nsOf(ENV.id)}/${n}`, name: n, player: n, kind: 'stabil', generic: false, review: null, self: i === 0 }));
  const b = await a.beginAnalysis({ id: 'rec', chain }, 't');
  await a.ingestAnalysis({ recording: 'rec', chain, frames: 20, unmatchedFrames: 0, status: 'ausgewertet', contexts: [{ index: 1, sessionId: 'sitzung-1', env: ENV.id, startMs: 0, endMs: 200000, absStart: t0, frames: 20,
    hands: hands.map((h) => ({ game: 1, hand: h, tMs: h.ts - t0, absMs: h.ts })), partials: [], rejected: [], players,
    quality: { frames: 20, cardCoverage: 1, stackCoverage: 1, buttonCoverage: 1, handsInLog: 2, logLines: 20, logGaps: 0 }, notes: [], seatChanges: [] }] }, b.nr);
  // fehlender Bericht ⇒ erstellt
  assert.deepEqual(await refreshReports(a), { erstellt: 1, erneuert: 0, ohneEigenenPlatz: 0 });
  // Bericht einer älteren Fassung (alter, verneinter Hinweistext) ⇒ ersetzt
  const cur = JSON.parse(a.all('SELECT inhalt FROM ha_berichte')[0].inhalt);
  await a.saveReport({ ...cur, version: 'ha-rueckblick/1', hinweise: ['Die Auswertung ist kein Nachweis optimalen Spiels und keine Gewinnvorhersage.'] });
  assert.equal(a.all('SELECT version FROM ha_berichte')[0].version, 'ha-rueckblick/1');
  assert.deepEqual(await refreshReports(a), { erstellt: 0, erneuert: 1, ohneEigenenPlatz: 0 });
  const rows = a.all('SELECT version, inhalt FROM ha_berichte');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].version, REVIEW_VERSION);
  assert.ok(!/GTO|Solver|optimal|garantiert/i.test(rows[0].inhalt));
  // aktueller Bericht ⇒ nichts zu tun; Hände unverändert
  assert.deepEqual(await refreshReports(a), { erstellt: 0, erneuert: 0, ohneEigenenPlatz: 0 });
  assert.equal(a.all('SELECT COUNT(*) AS n FROM ha_haende')[0].n, 2);
  // Abbruch bei Aufnahmebeginn
  await a.saveReport({ ...cur, version: 'ha-rueckblick/1' });
  assert.deepEqual(await refreshReports(a, { shouldAbort: () => true }), { erstellt: 0, erneuert: 0, ohneEigenenPlatz: 0, unterbrochen: true });
});
