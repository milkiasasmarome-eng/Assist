// Korrekturrahmen K2 – Freigabe der Trainingsquellen (H1, M9), Archivmigration (Grundsatz 6), Identität (M1–M3, NEU-1/2/3).
// Negativtests je Sperrstelle: Auswertung (HA-K1), Übernahme, Profile, Berichte, Export, Zuordnung, Nachweis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { Archive, checkCopy, restoreArchive, ARCHIVE_FORMAT } from '../../src/archive/archive.js';
import { loadProfileDir, builtinProfileDirs } from '../../src/layouts/profiles.js';
import { normalizeQuelle, pruefeAngebot, freigabe, QUELLKLASSEN } from '../../src/policy/quelle.js';
import { identify, assignIdentities, isGenericName, nsOf, EIGENER } from '../../src/identity/identity.js';
import { playerIdFor } from '../../src/data/identity.js';
import { playerProfile, allProfiles } from '../../src/stats/profiles.js';
import { refreshReports } from '../../src/review/retro.js';
import { buildSheets } from '../../src/export/workbook.js';
import { scriptHand, freigebenSynthetisch } from '../helpers.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'ha-k2-'));
const ROOT = join(import.meta.dirname, '..', '..');
const PT_SHA = '8809a4df05b7fd503eda91eede2ddd2406dcdb1f250a968b943f700e1c7948b6';
const byDir = (name) => builtinProfileDirs().find((d) => d.endsWith(name));

// je Aufzeichnung andere eigene Karten: sonst erkennt die Dublettenprüfung des Gedächtnisses inhaltsgleiche Hände (gewollt) als Dubletten
const hero = (sessionId) => ['AsAd', 'KsKc', '7s7d', 'AcKh', '5s5d', '6s6d', '4c4d', '3c3d', '2c2d'][parseInt(sessionId[0], 16) % 9];
function heroHand(env, i, ts, sessionId) {
  const h = scriptHand({ players: ['Du', 'Vera', 'Kalle'], ns: nsOf(env.id), id: `${env.id}-${sessionId}-h${i}`, ts, button: 0,
    script: [['raise', 300], ['call'], ['fold'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']],
    board: [['Ah', 'Kd', '7c', '2s', '9h'], ['Qh', 'Td', '6c', '3s', '8h'], ['Js', '9d', '5c', '4s', '2h']][i % 3], cards: { 0: hero(sessionId), 1: 'QcJc', 2: '8d8c' } });
  h.hero = 0; h.heroCards = hero(sessionId);
  // mit absolutem Aufnahmebeginn: gleiche Handnummer > 10 min auseinander ist nicht dieselbe Hand (Dublettenregel des Gedächtnisses)
  h.source = { ...h.source, game: 1, hand: i, session: sessionId, time: { recordingStart: new Date(ts - 1000).toISOString() } };
  return h;
}
function result(env, rec, chain, n = 3) {
  const t0 = Date.UTC(2026, 11, 7, 12) + parseInt(chain[0], 16) * 3600000, sessionId = `${chain.slice(0, 16)}-k1`; // je Aufzeichnung eigene Hände und Zeit
  const hands = Array.from({ length: n }, (_, i) => heroHand(env, i + 1, t0 + i * 60000, sessionId));
  const players = new Map();
  for (const h of hands) for (const r of assignIdentities(h, env, sessionId)) players.set(r.key, { ...r, self: r.name === 'Du' });
  return { recording: rec, chain, frames: 10, unmatchedFrames: 0, status: 'ausgewertet', contexts: [{ index: 1, sessionId, env: env.id, startMs: 0, endMs: 300000, absStart: t0, frames: 10,
    hands: hands.map((h) => ({ game: 1, hand: h, tMs: h.ts - t0, absMs: h.ts, anwesend: [...players.keys()], situation: 'im-pot' })), partials: [], rejected: [], players: [...players.values()],
    quality: { frames: 10 }, notes: [], seatChanges: [] }] };
}

test('HA-AU1 Quellklassen nach AGENTS.md: PokerTrainer (eigenes Programm) zulässig mit Nachweis, PokerTH (fremdes Programm) und Kalibrierungen nie', () => {
  const pt = loadProfileDir(byDir('pokertrainer-2.1')), pth = loadProfileDir(byDir('pokerth-1.1'));
  assert.equal(pt.quelle.quellklasse, 'eigenes-programm'); assert.equal(pth.quelle.quellklasse, 'fremdes-programm');
  assert.equal(QUELLKLASSEN['fremdes-programm'].zulaessig, false); assert.equal(QUELLKLASSEN.unbekannt.zulaessig, false);
  assert.deepEqual(pruefeAngebot(pt.quelle, { art: 'programmdatei-sha256', sha256: PT_SHA }), { ok: true });
  assert.match(pruefeAngebot(pt.quelle, { art: 'programmdatei-sha256', sha256: 'a'.repeat(64) }).grund, /gehört nicht zu diesem Profil/);
  assert.equal(pruefeAngebot(pth.quelle, { art: 'programmdatei-sha256', sha256: PT_SHA }).ok, false);
  assert.equal(pruefeAngebot(normalizeQuelle(null), { art: 'programmdatei-sha256', sha256: PT_SHA }).ok, false);
  // eine Freigabe gilt nur für die Profilfassung (Layout-/Grammatik-Prüfsumme), für die der Nachweis angelegt wurde
  const e = [{ art: 'nachweis', layout_sig: 'x', datei_sha256: PT_SHA, bestaetigt: 1 }];
  assert.equal(freigabe({ quelle: pt.quelle, layoutSig: 'x' }, e).freigegeben, true);
  assert.equal(freigabe({ quelle: pt.quelle, layoutSig: 'y' }, e).freigegeben, false);
  assert.equal(freigabe({ quelle: pt.quelle, layoutSig: 'x' }, [...e, { art: 'widerruf' }]).freigegeben, false);
  assert.equal(freigabe({ quelle: pt.quelle, layoutSig: 'x' }, [{ ...e[0], bestaetigt: 0 }]).freigegeben, false);
  // Messwerkzeuge erklären nichts pauschal für autorisiert (H1-b)
  for (const f of ['tools/auswerten.mjs', ...readdirSync(join(ROOT, 'tests', 'praxis')).filter((x) => x.endsWith('.mjs')).map((x) => `tests/praxis/${x}`)]) {
    assert.ok(!/autorisiert:\s*true/.test(readFileSync(join(ROOT, f), 'utf8')), f);
  }
});

test('HA-AU2 Nachweis im Archiv: falsche Datei, fehlende Bestätigung, fremdes Programm, Kalibrierung ⇒ abgelehnt; passende Datei + Bestätigung ⇒ freigegeben; Widerruf', async () => {
  const a = await Archive.open(join(tmp(), 'h.sqlite'));
  for (const d of builtinProfileDirs()) await a.saveEnvironment(loadProfileDir(d), { mitgeliefert: true });
  assert.equal(a.istFreigegeben('pokertrainer-2-1'), false, 'mitgeliefertes Profil allein ist keine Freigabe');
  await assert.rejects(a.nachweisAnlegen('pokertrainer-2-1', { sha256: 'b'.repeat(64), bestaetigt: true }), /gehört nicht/);
  await assert.rejects(a.nachweisAnlegen('pokertrainer-2-1', { sha256: PT_SHA, bestaetigt: false }), /Bestätigung/);
  await assert.rejects(a.nachweisAnlegen('pokerth-1-1-2', { sha256: PT_SHA, bestaetigt: true }), /fremdes Programm/);
  // eigene Kalibrierung (nicht mitgeliefert): Herkunft unbekannt, auch mit quelle.json-Angabe
  const cal = loadProfileDir(byDir('pokertrainer-2.1')); cal.layoutSource = { ...cal.layoutSource, id: 'eigene-kalibrierung' }; cal.id = 'eigene-kalibrierung'; cal.layoutId = 'eigene-kalibrierung';
  await a.saveEnvironment(cal);
  await assert.rejects(a.nachweisAnlegen('eigene-kalibrierung', { sha256: PT_SHA, bestaetigt: true }), /Herkunft nicht belegt/);
  const f = await a.nachweisAnlegen('pokertrainer-2-1', { sha256: PT_SHA, bestaetigt: true });
  assert.equal(f.freigegeben, true);
  assert.deepEqual([...a.freigegebeneUmgebungen()], ['pokertrainer-2-1']);
  await a.nachweisWiderrufen('pokertrainer-2-1');
  assert.equal(a.istFreigegeben('pokertrainer-2-1'), false);
  assert.equal(a.nachweise('pokertrainer-2-1').length, 2, 'append-only');
  // Zuordnung nur zu freigegebenen Umgebungen
  await assert.rejects(a.quellenZuordnen('rec', ['pokerth-1-1-2']), /nicht freigegeben/);
  // NEU-2: andere Layout-Kennung mit gleicher Umgebungskennung überschreibt nicht still
  const clash = loadProfileDir(byDir('pokerth-1.1')); clash.layoutId = 'PokerTH 1.1.2 anders';
  await assert.rejects(a.saveEnvironment(clash, { mitgeliefert: true }), /bereits von/);
  await a.close();
});

test('HA-AU3 Übernahme: Daten einer nicht freigegebenen oder nicht zugeordneten Umgebung ⇒ abgelehnt, nichts geschrieben (auch nicht ins Gedächtnis)', async () => {
  const a = await Archive.open(join(tmp(), 'h.sqlite'));
  const env = { id: 'synth-a', identitaet: 'stabil', freigegeben: true };
  const chain = '1'.repeat(64);
  // Umgebung nicht angelegt/freigegeben
  let b = await a.beginAnalysis({ id: 'recA', chain }, 't');
  await assert.rejects(a.ingestAnalysis(result(env, 'recA', chain), b.nr), /nicht freigegeben/);
  assert.equal(Number(a.get('SELECT COUNT(*) AS n FROM hands').n), 0);
  assert.equal(Number(a.get('SELECT COUNT(*) AS n FROM ha_haende').n), 0);
  // freigegeben, aber dieser Aufzeichnung nicht zugeordnet
  await freigebenSynthetisch(a, 'synth-a', []);
  await assert.rejects(a.ingestAnalysis(result(env, 'recA', chain), b.nr), /nicht freigegeben/);
  // zugeordnet ⇒ übernommen
  await a.quellenZuordnen('recA', ['synth-a']);
  const s = await a.ingestAnalysis(result(env, 'recA', chain), b.nr);
  assert.equal(s.complete, 3);
  // nur gesperrte Kontexte ⇒ Status „Quelle nicht freigegeben“, später erneut auswertbar
  const chain2 = '2'.repeat(64);
  b = await a.beginAnalysis({ id: 'recB', chain: chain2 }, 't');
  const r2 = { recording: 'recB', chain: chain2, frames: 5, unmatchedFrames: 0, status: 'quelle-nicht-freigegeben', contexts: [{ index: 1, sessionId: 'x-k1', env: 'pokerth-1-1-2', gesperrt: true, hands: [], partials: [], rejected: [], players: [], notes: [] }] };
  assert.equal((await a.ingestAnalysis(r2, b.nr)).gesperrt, 1);
  assert.equal(a.get('SELECT status FROM ha_aufnahmen WHERE id = ?', 'recB').status, 'Quelle nicht freigegeben');
  assert.equal((await a.beginAnalysis({ id: 'recB', chain: chain2 }, 't')).duplicate, false);
  // gesperrter Kontext mit Daten ⇒ abgelehnt
  const r3 = structuredClone(result(env, 'recA', chain)); r3.contexts[0].gesperrt = true;
  await assert.rejects(a.ingestAnalysis({ ...r3, recording: 'recB', chain: chain2 }, b.nr), /nicht freigegeben/);
  // Archivprüfung erkennt Sitzungen ohne registrierte Umgebung (Gegenprüfung H1)
  assert.equal((await a.verify()).ok, true);
  const sess = a.get('SELECT * FROM ha_sitzungen LIMIT 1');
  a.db.prepare('UPDATE ha_sitzungen SET umgebung = ? WHERE id = ?').run('nicht-registriert', sess.id);
  const v = await a.verify();
  assert.equal(v.ok, false); assert.equal(v.archive.sessionsWithoutEnvironment, 1);
  await a.close();
});

test('HA-AU4 Altdaten nach Widerruf: Sitzungen, Spieler, Hände, Profile, Berichte und Export zeigen sie nicht mehr; Rohdaten bleiben', async () => {
  const a = await Archive.open(join(tmp(), 'h.sqlite'));
  const env = { id: 'synth-b', identitaet: 'stabil', freigegeben: true };
  await freigebenSynthetisch(a, 'synth-b', ['recA'], { identitaet: 'stabil' });
  const chain = '3'.repeat(64);
  const b = await a.beginAnalysis({ id: 'recA', chain }, 't');
  await a.ingestAnalysis(result(env, 'recA', chain), b.nr);
  assert.equal((await refreshReports(a)).erstellt, 1);
  assert.ok(a.sessions().length && a.players().length && a.handStatus().length && a.reports().length);
  const before = (await buildSheets(a)).find((x) => x.name === 'Handhistorien').rows.length;
  assert.equal(before, 3);
  await a.nachweisWiderrufen('synth-b');
  assert.deepEqual([a.sessions().length, a.players().length, a.handStatus().length, a.reports().length, (await allProfiles(a)).length], [0, 0, 0, 0, 0]);
  assert.equal(a.sessions({ gesperrt: true }).length, 1);
  const sheets = await buildSheets(a);
  for (const sh of sheets) assert.ok(!JSON.stringify(sh.rows).includes('synth-b'), `Blatt ${sh.name} enthält gesperrte Daten`);
  assert.equal(Number(a.get('SELECT COUNT(*) AS n FROM hands').n), 3, 'Rohdaten unverändert');
  assert.equal(a.player(`${nsOf('synth-b')}/Vera`), null);
  await a.close();
});

test('HA-AU5 Migration pai.handarchiv/1 → /2: ohne Sicherungsordner verweigert, sonst geprüfte Sicherung vorher, Rohdaten unverändert', async () => {
  const dir = tmp(), file = join(dir, 'h.sqlite');
  let a = await Archive.open(file);
  const env = { id: 'synth-c', identitaet: 'sitzung', freigegeben: true };
  await freigebenSynthetisch(a, 'synth-c', ['recA']);
  const b = await a.beginAnalysis({ id: 'recA', chain: '4'.repeat(64) }, 't');
  await a.ingestAnalysis(result(env, 'recA', '4'.repeat(64)), b.nr);
  await a.close();
  // Format /1 nachstellen: neue Tabellen und Spalten entfernen, Formatkennung zurücksetzen
  const db = new DatabaseSync(file);
  db.exec(`DROP TABLE ha_nachweise; DROP TABLE ha_quellen; ALTER TABLE ha_haende DROP COLUMN anwesend; ALTER TABLE ha_haende DROP COLUMN situation;
    ALTER TABLE ha_umgebungen DROP COLUMN quelle; ALTER TABLE ha_umgebungen DROP COLUMN eigener_name; ALTER TABLE ha_umgebungen DROP COLUMN eigener_bestaetigt; ALTER TABLE ha_zusammenfuehrung DROP COLUMN nachweis;`);
  db.prepare("UPDATE ha_meta SET v = ? WHERE k = 'format'").run(JSON.stringify('pai.handarchiv/1'));
  const vorher = Number(db.prepare('SELECT COUNT(*) AS n FROM hands').get().n), haende = Number(db.prepare('SELECT COUNT(*) AS n FROM ha_haende').get().n);
  db.close();
  await assert.rejects(Archive.open(file), /ohne Sicherungsordner verweigert/);
  a = await Archive.open(file, { sicherungen: join(dir, 'sich') });
  assert.equal(a.migriert.von, 'pai.handarchiv/1');
  assert.ok(existsSync(a.migriert.sicherung) && /vor-Migration-2/.test(a.migriert.sicherung));
  assert.ok(checkCopy(a.migriert.sicherung, null, ['pai.handarchiv/1']).hands === vorher, 'Sicherung im alten Format vollständig');
  assert.equal(JSON.parse(a.get("SELECT v FROM ha_meta WHERE k = 'format'").v), ARCHIVE_FORMAT);
  assert.deepEqual([Number(a.get('SELECT COUNT(*) AS n FROM hands').n), Number(a.get('SELECT COUNT(*) AS n FROM ha_haende').n)], [vorher, haende]);
  // nach der Migration fehlt der Nachweis (Tabelle neu) ⇒ Altdaten gesperrt, bis ein Nachweis angelegt ist
  assert.equal(a.istFreigegeben('synth-c'), false);
  assert.equal(a.sessions().length, 0);
  assert.ok(a.log(20).some((r) => r.art === 'migration'));
  assert.ok((await a.verify()).ok);
  const alt = a.migriert.sicherung;
  await a.close();
  // Wiederherstellung einer Sicherung im alten Format /1: angenommen und dabei erneut mit eigener Sicherung migriert
  // (gleiche Bezeichnung in derselben Sekunde ⇒ Zählsuffix statt Abbruch „existiert bereits“)
  const r = await restoreArchive(alt, file, join(dir, 'sich'));
  assert.equal(r.ok, true);
  assert.equal(readdirSync(join(dir, 'sich')).filter((f) => /vor-Migration-2(_\d+)?\.sqlite$/.test(f)).length, 2);
  assert.ok(readdirSync(join(dir, 'sich')).some((f) => /vor-Wiederherstellung/.test(f)));
  a = await Archive.open(file, { sicherungen: join(dir, 'sich') });
  assert.equal(a.migriert, null, 'bereits bei der Wiederherstellung migriert');
  assert.equal(Number(a.get('SELECT COUNT(*) AS n FROM hands').n), vorher);
  assert.equal(JSON.parse(a.get("SELECT v FROM ha_meta WHERE k = 'format'").v), ARCHIVE_FORMAT);
  await a.close();
});

test('HA-ID1 Identität: 64-Bit-Sitzungskürzel, Kollisionsschutz bei der Übernahme, generische Namen, eigener Spieler, Namenskennung wie Gedächtnis', async () => {
  const env = { id: 'e', identitaet: 'sitzung' };
  const k = identify(env, 'Vera', '0d9aac8eb343f2b9-k1').player;
  assert.match(k, /^Vera\.s[0-9a-f]{16}$/);
  // das 24-Bit-Kollisionspaar aus der Prüfung (M1) ergibt jetzt verschiedene Schlüssel
  assert.notEqual(identify(env, 'Hanna', '0d9aac8eb343f2b9-k1').player, identify(env, 'Hanna', '17414b3fd6432948-k1').player);
  for (const n of ['Player_1', 'Player (1)', 'Player One', 'P1', 'Bot_3', 'Bot 1000', 'Gast_7', 'Player 1 (Bot)', 'Human Player', 'Du']) assert.ok(isGenericName(n), n);
  for (const n of ['Vera', 'Player Bob', 'Botond', 'Hanna']) assert.ok(!isGenericName(n), n);
  // eigener Spieler: ausdrücklich bestätigter Name ⇒ fester Schlüssel über alle Sitzungen, nie mit einem Gegner verwechselbar
  const own = { id: 'e', identitaet: 'sitzung', eigenerName: 'Du' };
  assert.equal(identify(own, 'Du', 's1').player, EIGENER);
  assert.equal(identify(own, 'Du', 's2').player, EIGENER);
  assert.equal(identify(own, 'Du', 's1').kind, 'eigener');
  // Namenskennung = Gedächtnisverfahren (NEU-3)
  const st = { id: 'e', identitaet: 'stabil', freigegeben: true };
  for (const n of ['Anna Lee', 'Jürgen', "A_n*n.a'L e.eX", 'A.nn!a.L e_eX']) assert.equal(identify(st, n, 's').player, playerIdFor(n));
  assert.notEqual(identify(st, "A_n*n.a'L e.eX", 's').player, identify(st, 'A.nn!a.L e_eX', 's').player);
  // Übernahme: derselbe Sitzungsschlüssel in einer zweiten Sitzung ⇒ Abbruch statt Zusammenlegen
  const a = await Archive.open(join(tmp(), 'h.sqlite'));
  await freigebenSynthetisch(a, 'e', ['r1', 'r2']);
  const r1 = result({ ...env, freigegeben: true }, 'r1', '5'.repeat(64)), r2 = result({ ...env, freigegeben: true }, 'r2', '6'.repeat(64));
  r2.contexts[0].players = r2.contexts[0].players.map((p, i) => (i === 1 ? { ...p, key: r1.contexts[0].players[1].key } : p));
  let b = await a.beginAnalysis({ id: 'r1', chain: '5'.repeat(64) }, 't'); await a.ingestAnalysis(r1, b.nr);
  b = await a.beginAnalysis({ id: 'r2', chain: '6'.repeat(64) }, 't');
  await assert.rejects(a.ingestAnalysis(r2, b.nr), /Schlüsselkollision/);
  await a.close();
});

test('HA-ID2 Zusammenführung: kein eigener Spieler mit Gegner, generisch nur mit Nachweis, keine Zyklen/Ketten, Profile ohne Doppelzählung', async () => {
  const a = await Archive.open(join(tmp(), 'h.sqlite'));
  const env = { id: 'e2', identitaet: 'sitzung', freigegeben: true };
  await freigebenSynthetisch(a, 'e2', ['r1', 'r2']);
  for (const [i, c] of ['7', '8'].entries()) { const b = await a.beginAnalysis({ id: `r${i + 1}`, chain: c.repeat(64) }, 't'); await a.ingestAnalysis(result(env, `r${i + 1}`, c.repeat(64)), b.nr); }
  const ps = a.players();
  const vera = ps.filter((p) => p.name === 'Vera').map((p) => p.key), du = ps.filter((p) => p.name === 'Du').map((p) => p.key), kalle = ps.filter((p) => p.name === 'Kalle').map((p) => p.key);
  assert.equal(vera.length, 2);
  const sitz = (k) => a.playerSessions(k)[0].sitzung;
  const veraAnders = vera.find((k) => sitz(k) !== sitz(du[0])); // andere Sitzung: nicht gleichzeitig am Tisch
  await assert.rejects(a.confirmMerge([du[0], veraAnders], veraAnders, 't'), /eigene Spieler/);
  await assert.rejects(a.confirmMerge([du[0], du[1]], du[0], 't'), /eigene Spieler|Identitätsnachweis/);
  assert.ok(!a.mergeSuggestions().some((s) => s.keys.some((k) => du.includes(k))));
  // Gegenprüfung: gleichzeitig am Tisch (dieselbe Hand) ⇒ nie dieselbe Person
  const kalleR1 = kalle.find((k) => a.playerSessions(k).some((x) => x.sitzung === a.playerSessions(vera[0])[0].sitzung));
  await assert.rejects(a.confirmMerge([kalleR1, vera[0]], vera[0], 't', { nachweis: 'gleiches Spielverhalten über Wochen' }), /derselben Hand am Tisch/);
  await a.confirmMerge(vera, vera[0], 't');
  await assert.rejects(a.confirmMerge(vera, vera[1], 't'), /bereits zusammengeführt|Ziel einer anderen/, 'Zyklus Hanna→Hedda→Hanna (NEU-1) verhindert');
  await assert.rejects(a.confirmMerge([kalle[0], vera[1]], kalle[0], 't'), /bereits zusammengeführt/);
  const p = await playerProfile(a, vera[0]);
  assert.deepEqual(p.keys.sort(), [...vera].sort());
  assert.equal(p.hands.complete, 6);
  assert.equal((await allProfiles(a)).filter((x) => x.names.includes('Vera')).length, 1);
  // Zyklus, der durch Altdaten entstanden wäre, ergibt keine Zusammenführung (merges filtert)
  a.db.prepare('INSERT INTO ha_zusammenfuehrung (key, ziel, bestaetigt, grund) VALUES (?, ?, ?, ?)').run(vera[0], vera[1], 'x', 'alt');
  assert.ok(![...a.merges()].some(([k, z]) => k === z));
  const v = await a.verify();
  assert.equal(v.ok, false); assert.ok(v.archive.mergeAnomalies >= 1, 'Archivprüfung meldet den Kreis');
  await a.close();
});

test('HA-AU6 AGENTS.md Grundsatz 3: verdeckte Karten (oracle) werden bei der Übernahme entfernt; Excel-Grenzen ohne Abbruch', async () => {
  const a = await Archive.open(join(tmp(), 'h.sqlite'));
  const env = { id: 'synth-o', identitaet: 'stabil', freigegeben: true };
  await freigebenSynthetisch(a, 'synth-o', ['recO'], { identitaet: 'stabil' });
  const r = result(env, 'recO', '9'.repeat(64), 1);
  r.contexts[0].hands[0].hand.oracle = { cards: { 1: 'QcJc', 2: '8d8c' } };
  const b = await a.beginAnalysis({ id: 'recO', chain: '9'.repeat(64) }, 't');
  await a.ingestAnalysis(r, b.nr);
  const ids = a.all('SELECT id FROM hands').map((x) => x.id);
  assert.equal(ids.length, 1);
  const stored = JSON.parse((await a.memory.b.getHand(ids[0])).json);
  assert.equal(stored.oracle, undefined, 'oracle nicht gespeichert');
  assert.ok(!JSON.stringify(stored).includes('8d8c'), 'verdeckte Karten nirgends gespeichert');
  await a.close();
  // Excel: Blatt mit zu vielen Zeilen wird aufgeteilt, überlange Zelle gekürzt – kein Abbruch
  const { fitToExcel } = await import('../../src/export/workbook.js');
  const f = fitToExcel([{ name: 'Handhistorien', columns: [{ key: 'a', header: 'A' }], rows: Array.from({ length: 7 }, (_, i) => ({ a: i === 0 ? 'x'.repeat(50) : String(i) })) }], { maxRows: 3, maxCell: 20 });
  assert.deepEqual(f.sheets.map((s) => [s.name, s.rows.length]), [['Handhistorien', 3], ['Handhistorien (2)', 3], ['Handhistorien (3)', 1]]);
  assert.match(f.sheets[0].rows[0].a, /\[gekürzt\]$/);
  assert.equal(f.hinweise.length, 2);
});

test('HA-AU7 H1-c: Zwischenspeicher behält beim Start nur noch auszuwertende Aufzeichnungen (Reste älterer Stände entfernt)', async () => {
  const { FrameCache } = await import('../../src/pipeline/cache.js');
  const f = join(tmp(), 'zw.sqlite');
  const put = (scope, n) => { const c = new FrameCache(f, scope); for (let i = 0; i < n; i++) c.put('ocr', i, ['Hanna checks.']); c.close(); };
  put(`${'a'.repeat(64)}:sig1`, 3); put(`${'a'.repeat(64)}:sig2`, 2); put(`${'b'.repeat(64)}:sig1`, 4); put(`${'c'.repeat(64)}:sig1`, 1); put('ohne-kette', 1);
  const c = new FrameCache(f, '');
  assert.equal(c.dropExcept(new Set(['b'.repeat(64)])), 7, 'a (zwei Einstellungsstände), c und Eintrag ohne Kette entfernt');
  assert.deepEqual(c.db.prepare('SELECT DISTINCT scope FROM cache').all().map((r) => r.scope), [`${'b'.repeat(64)}:sig1`]);
  assert.equal(c.dropExcept(new Set()), 4);
  assert.equal(Number(c.db.prepare('SELECT COUNT(*) AS n FROM cache').get().n), 0);
  c.compact();
  assert.equal(Number(c.db.prepare('PRAGMA freelist_count').get().freelist_count), 0, 'Datei verdichtet');
  c.close();
});
