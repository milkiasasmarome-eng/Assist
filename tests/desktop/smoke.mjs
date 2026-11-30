// Rauchtest der gebauten Desktop-Anwendung (Linux-Build desselben Codes; unter Windows mit dem Windows-Paket, siehe platform.mjs).
// Prüft: Start ohne Browser, Oberfläche geladen, Worker/IndexedDB aktiv, Netzsperre wirksam (Negativkontrolle), Neustart
// behält Nutzerdaten, Daten im userData-Verzeichnis statt im Programmordner.
// 0.5.0: Gegnergedächtnis in SQLite (Hauptprozess) – Datei in userData, Daten über Neustart erhalten, schmale Brücke (nur
// zugelassene Methoden, nur Hauptseite), Übernahme einer vorhandenen IndexedDB (mit Sicherung und Prüfung) und Wiederholung nach
// einem Prozessabbruch während der Übernahme.
import { launchApp, killHard, T } from './platform.mjs';
import { mkdtempSync, existsSync, readdirSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { writeFileSync } from 'node:fs';
import { render, handSequence, calibrateSynthetic } from '../vision/synth.js';
import { encodePng } from '../vision/png.js';
import { Rng } from '../../src/core/rng.js';
import { newRecording, addFrame, finishRecording } from '../../src/vision/recording.js';
import { exportLayout } from '../../src/vision/layout.js';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { SCHEMA } from '../../src/core/version.js'; // 0.6.0: Speicherformat aus dem Programm statt fest 3

const exe = process.argv[2];
const userData = mkdtempSync(join(tmpdir(), 'pai-desktop-'));
const results = [];
const pageErrors = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); };

async function launch(dir = userData) {
  const app = await launchApp(exe, dir);
  const win = await app.firstWindow({ timeout: T(60000) });
  win.on('pageerror', (e) => pageErrors.push(String(e)));
  win.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pageErrors.push(m.text()); });
  win.on('response', (r) => { if (r.status() >= 400) pageErrors.push(`HTTP ${r.status()} ${r.url()}`); });
  await win.waitForLoadState('domcontentloaded');
  return { app, win };
}

let { app, win } = await launch();
check('T1 Fenster mit Oberfläche geladen', (await win.url()).startsWith('app://pai/app/index.html'), await win.url());
await win.waitForTimeout(T(2500));
const caps = await win.evaluate(() => ({ idb: !!globalThis.indexedDB, worker: typeof Worker === 'function', node: typeof require !== 'undefined' || typeof process !== 'undefined', title: document.title, body: document.body.innerText, nav: document.querySelectorAll('nav button, nav a, [role=tab]').length }));
check('T2 IndexedDB und Worker verfügbar', caps.idb && caps.worker);
check('T3 kein Node im Renderer (Sandbox)', !caps.node);
check('T4 Oberfläche initialisiert (Kopfzeile, Navigation, deutsche Bedienelemente)', /Adaptive Poker Intelligence/.test(caps.body) && caps.nav >= 3 && /Schnittstelle|Einstellungen|Gegner/.test(caps.body), `Navigation ${caps.nav}`);
const diag = await win.evaluate(async () => { const b = [...document.querySelectorAll('nav button, nav a, [role=tab]')].find((x) => /Diagnose|System/.test(x.textContent)); if (b) b.click(); await new Promise((r) => setTimeout(r, 800)); return document.body.innerText.match(/Worker: (ja|nein)/)?.[1] || null; });
check('T4b Diagnose meldet aktiven Rechen-Worker', diag === 'ja', String(diag));
const net = await win.evaluate(async () => { try { await fetch('https://example.org/'); return 'erreicht'; } catch (e) { return 'blockiert'; } });
check('T5 Netzsperre: externe Anfrage blockiert', net === 'blockiert', net);
const own = await win.evaluate(async () => { try { const r = await fetch('app://pai/models/registry.json'); return r.ok; } catch { return false; } });
check('T6 Positivkontrolle: eigene Datei über app:// lesbar', own);
const escape = await win.evaluate(async () => { try { const r = await fetch('app://pai/../../../../etc/passwd'); return r.status; } catch { return 'blockiert'; } });
check('T7 kein Ausbruch aus dem Programmordner', escape !== 200, String(escape));
// kodierte Ausbruchsversuche erreichen den Protokollbehandler unverändert (die Adresse oben bereinigt schon der Browser): Schrägstrich,
// Rückstrich (Windows), Laufwerk, Netzwerkpfad; Gegenprobe mit kodiertem Pfad innerhalb des Programmordners
const escapes = await win.evaluate(async () => { const out = {}; for (const [k, u] of [['schraegstrich', 'app://pai/..%2f..%2f..%2f..%2f..%2f..%2fetc%2fpasswd'], ['rueckstrich', 'app://pai/..%5c..%5c..%5c..%5c..%5c..%5cWindows%5cwin.ini'], ['paket', 'app://pai/..%2f..%2fapp.asar'], ['paketWin', 'app://pai/..%5c..%5c..%5cresources.pak'], ['laufwerk', 'app://pai/C:%5cWindows%5cwin.ini'], ['netzpfad', 'app://pai/%5c%5clocalhost%5cc$%5cWindows%5cwin.ini'], ['innen', 'app://pai/app%2f..%2fmodels%2fregistry.json']]) { try { out[k] = (await fetch(u)).status; } catch { out[k] = 'blockiert'; } } return out; });
check('T7b kodierte Ausbruchsversuche abgewiesen (Gegenprobe: kodierter Pfad im Programmordner lesbar)', Object.entries(escapes).every(([k, v]) => (k === 'innen' ? v === 200 : v !== 200)), JSON.stringify(escapes));
await win.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('pai-smoke', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => { const tx = r.result.transaction('s', 'readwrite'); tx.objectStore('s').put('wert', 'k'); tx.oncomplete = () => { r.result.close(); res(); }; }; r.onerror = () => rej(r.error); }));
// Betriebsart B (Coach-Seite) darf keine Bildschirmfreigabe erhalten
const coachCapture = await win.evaluate(async () => { try { await navigator.mediaDevices.getDisplayMedia({ video: true }); return 'erteilt'; } catch (e) { return `abgelehnt (${e.name})`; } });
check('T11 Coach-Seite erhält keine Bildschirmfreigabe', coachCapture.startsWith('abgelehnt'), coachCapture);
// Betriebsart A: synthetische Aufzeichnung (Stil B) mit kalibriertem Profil laden und auswerten
const { states, truth } = handSequence('smoke-offline', 6);
const rng = new Rng('smoke-offline');
const rec = newRecording({ trainer: 'Synthetisch B', source: 'bilddateien' });
for (const st of states) addFrame(rec, st.t + 1, `data:image/png;base64,${encodePng(render('B', st, rng)).toString('base64')}`);
await finishRecording(rec);
const recFile = join(userData, 'aufzeichnung.json'), layFile = join(userData, 'layout.json');
writeFileSync(recFile, JSON.stringify(rec)); writeFileSync(layFile, JSON.stringify(exportLayout(calibrateSynthetic('B', 'kal-B'))));
await win.goto('app://pai/app/offline.html');
await win.waitForLoadState('domcontentloaded');
const blocked = await win.evaluate(() => document.getElementById('bAnalyze') && (document.getElementById('bAnalyze').click(), new Promise((r) => setTimeout(() => r(document.getElementById('anaInfo').textContent), 300))));
check('T12 ohne Betriebsart A keine Auswertung (Gegenprobe)', /nicht möglich/.test(blocked), blocked);
await win.evaluate(() => document.getElementById('bModeA').click());
await win.setInputFiles('#fRec', recFile);
await win.waitForFunction(() => /Prüfsumme bestätigt/.test(document.getElementById('recInfo').textContent), null, { timeout: T(30000) });
await win.setInputFiles('#fLayout', layFile);
await win.waitForFunction(() => /vollständig kalibriert/.test(document.getElementById('layoutInfo').textContent), null, { timeout: T(10000) });
await win.evaluate(() => document.getElementById('bAnalyze').click());
await win.waitForFunction(() => /Hände:/.test(document.getElementById('anaInfo').textContent), null, { timeout: T(120000) });
const ana = await win.evaluate(() => ({ info: document.getElementById('anaInfo').textContent, rows: [...document.querySelectorAll('#anaTable tr')].slice(1).map((r) => [...r.children].map((c) => c.textContent)) }));
const right = ana.rows.filter((r, i) => truth[i] && r[1] === 'vollständig' && r[2] === truth[i].hero && r[3] === (truth[i].board.join(' ') || '–')).length;
check('T13 Offline-Auswertung in der gebauten Anwendung: alle Hände vollständig und richtig', ana.rows.length === truth.length && right === truth.length, `${right}/${truth.length} · ${ana.info}`);
const tampered = JSON.parse(JSON.stringify(rec)); tampered.frames[3].image = tampered.frames[4].image; const badFile = join(userData, 'aufzeichnung-veraendert.json'); writeFileSync(badFile, JSON.stringify(tampered));
await win.setInputFiles('#fRec', badFile);
await win.waitForFunction(() => /abgelehnt/.test(document.getElementById('recInfo').textContent), null, { timeout: T(30000) });
check('T14 veränderte Aufzeichnung wird abgelehnt', true);
await app.close();
({ app, win } = await launch());
const kept = await win.evaluate(() => new Promise((res) => { const r = indexedDB.open('pai-smoke', 1); r.onsuccess = () => { const g = r.result.transaction('s').objectStore('s').get('k'); g.onsuccess = () => res(g.result); g.onerror = () => res(null); }; r.onerror = () => res(null); }));
check('T8 Nutzerdaten überdauern Neustart', kept === 'wert', String(kept));
// ---- 0.5.0: SQLite-Gedächtnis
const smokeHands = (seed, n) => generate({ seed, players: [...Array(8)].map((_, i) => ({ id: `d${i}`, type: ['tag', 'lag'][i % 2] })), hands: n, sessionHands: 20, rotate: true }).hands.map(publicView);
const waitMem = (w) => w.waitForFunction(() => window.__pai && window.__pai.mem && window.__pai.backend !== '–', null, { timeout: T(120000) });
await waitMem(win);
const st1 = await win.evaluate(() => ({ backend: window.__pai.backend, kind: window.__pai.mem.b.kind, mig: window.__pai.migration && window.__pai.migration.state }));
check('T15 Gegnergedächtnis in SQLite (Hauptprozess), Datei in userData', st1.kind === 'sqlite-desktop' && /^SQLite/.test(st1.backend) && existsSync(join(userData, 'pai-gedaechtnis.sqlite')), `${st1.backend} · Übernahme ${st1.mig}`);
const put = await win.evaluate(async (hs) => { const m = window.__pai.mem; const r = await m.ingest(hs); const p = await m.rawProfile('sim/d1'); return { added: r.added, n: await m.b.countHands(), p: JSON.stringify(p) }; }, smokeHands('smoke-sql', 300));
const bridge = await win.evaluate(async () => { const out = []; for (const [n, a] of [['exec', ['DROP TABLE hands']], ['_backupFile', ['x']], ['getMeta', ['../../x']], ['getMeta', 'kein Array']]) { try { const r = await window.paiDesktop.db.call(n, a); out.push(`${n}: ${r && r.ok === false ? 'abgelehnt' : 'angenommen'}`); } catch (e) { out.push(`${n}: abgelehnt`); } } return { out, keys: Object.keys(window.paiDesktop), dbKeys: Object.keys(window.paiDesktop.db), node: typeof require !== 'undefined' }; });
// 0.5.1: PokerTH-Protokoll über die Brücke lesen (Fixture) und Ablehnung einer Nicht-SQLite-Datei
const pth = await win.evaluate(async (b64) => { const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const ok = await window.paiDesktop.pokerth.read(bytes); const bad = await window.paiDesktop.pokerth.read(new Uint8Array(200)); return { ok: ok.ok, hands: ok.rows && ok.rows.hands.length, bad: bad.ok === false && /SQLite/.test(bad.error) }; }, readFileSync(new URL('../fixtures/pokerth/r6-lokale-botpartie.pdb', import.meta.url)).toString('base64'));
check('T22 PokerTH-Handprotokoll über die Brücke gelesen (39 Hände), Nicht-SQLite abgelehnt', pth.ok && pth.hands === 39 && pth.bad, JSON.stringify(pth));
// 0.6.0: zusätzlich modes (Betriebsart über den Hauptprozess) und live (geprüfte Trainer-Ereignisse) – beide ohne Datenzugriff
check('T16 Brücke: nur db.call, pokerth.read, modes, live; unzulässige Methoden und Argumente abgewiesen', bridge.keys.join() === 'db,pokerth,modes,live' && bridge.dbKeys.join() === 'call' && bridge.out.every((x) => x.endsWith('abgelehnt')) && !bridge.node, bridge.out.join('; '));
await app.close();
({ app, win } = await launch());
await waitMem(win);
const again = await win.evaluate(async () => { const m = window.__pai.mem; const v = await m.verify(); return { n: await m.b.countHands(), p: JSON.stringify(await m.rawProfile('sim/d1')), ok: v.ok, storage: v.storage && v.storage.ok, kind: m.b.kind }; });
check('T17 SQLite-Daten überdauern Neustart (Hände, Profil zeichengleich, Prüfung in Ordnung)', put.added === 300 && again.kind === 'sqlite-desktop' && again.n === put.n && again.p === put.p && again.ok && again.storage, `${again.n} Hände, verify ${again.ok}`);
const offlineBridge = await (async () => { await win.goto('app://pai/app/offline.html'); await win.waitForLoadState('domcontentloaded'); return win.evaluate(() => (window.paiDesktop ? typeof window.paiDesktop.db + '/' + typeof window.paiDesktop.pokerth : 'undefined')); })();
// 0.6.0: die Offline-Seite erhält nur Betriebsart/Aufnahme-Meldung (paiDesktop.modes/recording), weiterhin keine Datenbankbrücke
check('T18 Offline-Seite ohne Datenbankbrücke', offlineBridge === 'undefined' || offlineBridge === 'undefined/undefined', offlineBridge);
await app.close();
check('T9 Daten im userData-Verzeichnis', existsSync(join(userData, 'IndexedDB')) && existsSync(join(userData, 'pai-gedaechtnis.sqlite')), 'IndexedDB und SQLite-Datei vorhanden');
check('T9b keine Datenbank im Programmordner', !readdirSync(join(exe, '..')).some((f) => /\.sqlite|pai-sicherung/.test(f)));

// ---- Übernahme aus einer vorhandenen IndexedDB (Stand einer Desktop-Fassung ohne SQLite)
// Vorbereitung: IndexedDB „pai-memory“ im Format 3 mit dem Code der Oberfläche anlegen; danach Zustand und Datei von SQLite entfernen,
// sodass der nächste Start wie nach einer Aktualisierung von einer IndexedDB-Fassung aussieht.
async function prepareIdb(dir, n, seed) {
  const a = await launch(dir);
  await waitMem(a.win);
  const info = await a.win.evaluate(async ({ hs }) => {
    const { OpponentMemory } = await import('../src/memory/memory.js');
    const { IndexedDbBackend } = await import('../src/memory/backends/indexeddb.js');
    const m = await OpponentMemory.open(new IndexedDbBackend('pai-memory'));
    await m.ingest(hs.slice(0, hs.length / 2)); await m.ingest(hs.slice(hs.length / 2));
    await m.b.putHypotheses([{ id: 'smoke-h1', player: 'sim/d2', status: 'offen' }]);
    const out = { n: await m.b.countHands(), sv: await m.b.getMeta('storeVersion'), p: JSON.stringify(await m.rawProfile('sim/d3')) };
    await m.close();
    return out;
  }, { hs: smokeHands(seed, n) });
  await a.app.close();
  // Windows: eben geschlossene Dateien können noch kurz gesperrt sein (Virenschutz, Indexdienst) ⇒ mit Wiederholung löschen
  for (const f of readdirSync(dir)) if (f.startsWith('pai-gedaechtnis') || f.startsWith('pai-sicherung')) rmSync(join(dir, f), { force: true, maxRetries: 20, retryDelay: 250 });
  return info;
}
const migDir = mkdtempSync(join(tmpdir(), 'pai-desktop-mig-'));
const before = await prepareIdb(migDir, 600, 'smoke-mig');
({ app, win } = await launch(migDir));
await waitMem(win);
const mig = await win.evaluate(async () => { const S = window.__pai; const m = S.mem; return { kind: m.b.kind, state: S.migration && S.migration.state, error: S.migration && S.migration.error, report: S.migration && S.migration.report, n: await m.b.countHands(), hyp: (await m.b.allHypotheses()).length, p: JSON.stringify(await m.rawProfile('sim/d3')), ok: (await m.verify()).ok }; });
const idbAfter = await win.evaluate(async () => { const { OpponentMemory } = await import('../src/memory/memory.js'); const { IndexedDbBackend } = await import('../src/memory/backends/indexeddb.js'); const m = await OpponentMemory.open(new IndexedDbBackend('pai-memory')); const n = await m.b.countHands(); await m.close(); return n; });
const bakFile = join(migDir, 'pai-sicherung-indexeddb-vor-sqlite.json');
const bak = existsSync(bakFile) ? JSON.parse(readFileSync(bakFile, 'utf8')) : null;
check('T19 Übernahme IndexedDB → SQLite beim ersten Start: Sicherung in userData, beide Seiten geprüft, Profile gleich, IndexedDB unverändert',
  before.sv === SCHEMA.store && mig.kind === 'sqlite-desktop' && mig.state === 'done' && mig.n === before.n && mig.hyp === 1 && mig.ok && mig.p === before.p && idbAfter === before.n && bak && bak.payload.hands.length === before.n,
  `${mig.state}${mig.error ? `: ${mig.error}` : ''} · ${mig.n}/${before.n} Hände · Sicherung ${bak ? bak.payload.hands.length : 'fehlt'} · IndexedDB danach ${idbAfter} · größte rel. Abweichung ${mig.report && mig.report.maxRelDiff}`);
await app.close();
({ app, win } = await launch(migDir));
await waitMem(win);
const mig2 = await win.evaluate(async () => ({ state: window.__pai.migration.state, n: await window.__pai.mem.b.countHands(), kind: window.__pai.mem.b.kind }));
check('T20 zweiter Start: keine erneute Übernahme, SQLite aktiv', mig2.state === 'already' && mig2.kind === 'sqlite-desktop' && mig2.n === before.n, JSON.stringify(mig2));
await app.close();

// ---- Prozessabbruch während der Übernahme (SIGKILL des Hauptprozesses), danach sauberer Neustart
const killDir = mkdtempSync(join(tmpdir(), 'pai-desktop-kill-'));
const kbefore = await prepareIdb(killDir, 2000, 'smoke-kill');
({ app, win } = await launch(killDir));
await win.waitForFunction(() => window.__pai === undefined || window.__pai.backend === '–', null, { timeout: T(30000) }).catch(() => {});
await new Promise((r) => setTimeout(r, 1500)); // Übernahme läuft (Sicherung, Prüfung, Import)
const stateFile = join(killDir, 'pai-gedaechtnis.uebernahme.json');
const doneBeforeKill = existsSync(stateFile);
await killHard(app);
await new Promise((r) => setTimeout(r, 1000));
const afterKill = { state: existsSync(stateFile), tmp: readdirSync(killDir).filter((f) => f.endsWith('.tmp')).length, backup: existsSync(join(killDir, 'pai-sicherung-indexeddb-vor-sqlite.json')), sqlite: existsSync(join(killDir, 'pai-gedaechtnis.sqlite')) };
({ app, win } = await launch(killDir));
await waitMem(win);
const k2 = await win.evaluate(async () => ({ state: window.__pai.migration.state, error: window.__pai.migration.error, n: await window.__pai.mem.b.countHands(), kind: window.__pai.mem.b.kind, ok: (await window.__pai.mem.verify()).ok }));
check('T21 Abbruch (SIGKILL) während der Übernahme: nächster Start übernimmt vollständig und geprüft', !doneBeforeKill && !afterKill.state && k2.state === 'done' && k2.kind === 'sqlite-desktop' && k2.n === kbefore.n && k2.ok,
  `Abbruch vor Abschluss: ${!doneBeforeKill} · Kennzeichen nach Abbruch: ${afterKill.state} · liegengebliebene .tmp: ${afterKill.tmp} · Sicherung schon gespeichert: ${afterKill.backup} · SQLite-Datei: ${afterKill.sqlite} · danach ${k2.state}${k2.error ? `: ${k2.error}` : ''}, ${k2.n}/${kbefore.n} Hände`);
await app.close();
const relevant = pageErrors.filter((e) => !/example\.org|ERR_BLOCKED_BY_CLIENT|etc\/passwd|%2f|%5c/i.test(e)); // absichtliche Ausbruchsversuche (T7/T7b) ausgenommen
check('T10 keine Skriptfehler beim Start (außer der absichtlich blockierten Anfrage)', relevant.length === 0, relevant.slice(0, 3).join(' | '));
const pass = results.filter((r) => r.ok).length;
console.log(JSON.stringify({ exe, pass, total: results.length, results }, null, 2));
process.exit(pass === results.length ? 0 : 1);
