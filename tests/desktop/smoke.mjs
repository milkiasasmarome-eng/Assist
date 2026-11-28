// Rauchtest der gebauten Desktop-Anwendung (Linux-Build desselben Codes; Windows-Start nur auf Windows prüfbar).
// Prüft: Start ohne Browser, Oberfläche geladen, Worker/IndexedDB aktiv, Netzsperre wirksam (Negativkontrolle), Neustart
// behält Nutzerdaten, Daten im userData-Verzeichnis statt im Programmordner.
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const exe = process.argv[2];
const userData = mkdtempSync(join(tmpdir(), 'pai-desktop-'));
const results = [];
const pageErrors = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); };

async function launch() {
  const app = await electron.launch({ executablePath: exe, args: ['--no-sandbox', '--ozone-platform=headless', `--user-data-dir=${userData}`] });
  const win = await app.firstWindow();
  win.on('pageerror', (e) => pageErrors.push(String(e)));
  win.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pageErrors.push(m.text()); });
  win.on('response', (r) => { if (r.status() >= 400) pageErrors.push(`HTTP ${r.status()} ${r.url()}`); });
  await win.waitForLoadState('domcontentloaded');
  return { app, win };
}

let { app, win } = await launch();
check('T1 Fenster mit Oberfläche geladen', (await win.url()).startsWith('app://pai/app/index.html'), await win.url());
await win.waitForTimeout(2500);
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
await win.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('pai-smoke', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => { const tx = r.result.transaction('s', 'readwrite'); tx.objectStore('s').put('wert', 'k'); tx.oncomplete = () => { r.result.close(); res(); }; }; r.onerror = () => rej(r.error); }));
await app.close();
({ app, win } = await launch());
const kept = await win.evaluate(() => new Promise((res) => { const r = indexedDB.open('pai-smoke', 1); r.onsuccess = () => { const g = r.result.transaction('s').objectStore('s').get('k'); g.onsuccess = () => res(g.result); g.onerror = () => res(null); }; r.onerror = () => res(null); }));
check('T8 Nutzerdaten überdauern Neustart', kept === 'wert', String(kept));
await app.close();
check('T9 Daten im userData-Verzeichnis', existsSync(join(userData, 'IndexedDB')), 'IndexedDB vorhanden');
const relevant = pageErrors.filter((e) => !/example\.org|ERR_BLOCKED_BY_CLIENT|etc\/passwd/.test(e));
check('T10 keine Skriptfehler beim Start (außer der absichtlich blockierten Anfrage)', relevant.length === 0, relevant.slice(0, 3).join(' | '));
const pass = results.filter((r) => r.ok).length;
console.log(JSON.stringify({ exe, pass, total: results.length, results }, null, 2));
process.exit(pass === results.length ? 0 : 1);
