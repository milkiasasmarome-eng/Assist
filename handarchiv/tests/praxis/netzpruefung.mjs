// Testgerüst (nicht Teil der Anwendung, wird nicht verpackt): K12 zur Laufzeit – die Desktop-Anwendung baut keine Verbindung nach
// außen auf. Zwei unabhängige Mitschnitte über einen ganzen Ablauf (Start, alle Bereiche, Aufnahme 15 s, automatische Auswertung,
// Excel- und CSV-Export, Beenden, zweiter Start):
//   1. Chromium-Netzprotokoll (--log-net-log): jede URL-Anfrage, Socket-Verbindung und DNS-Abfrage des Browser- und Netzprozesses;
//   2. strace (connect/sendto/sendmsg aller Prozesse und Threads, auch Node-Threads der Auswertung und des Archivdienstes).
// Bestanden: keine Anfrage außer app://, devtools://, blob:, data:; keine DNS-Abfrage; keine IP-Verbindung außer Loopback (Loopback zum
// Port eines eingestellten Proxys zählt als Verbindung nach außen).
// Aufruf: DISPLAY=:98 node tests/praxis/netzpruefung.mjs --electron <electron> --arbeit <neuer ordner> [--ergebnis <datei.json>] [--ohne-strace]
//         oder mit --paket <ausführbare Datei des gebauten Pakets> statt --electron (Paket startet seine eigene main.cjs)
import { mkdirSync, existsSync, readFileSync, writeFileSync, chmodSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const work = resolve(arg('arbeit'));
if (existsSync(work)) throw new Error('Arbeitsordner existiert bereits (wird nie überschrieben)');
const data = join(work, 'daten'), files = join(work, 'dateien');
mkdirSync(files, { recursive: true });
const paket = arg('paket') ? resolve(arg('paket')) : null;
const electron = paket || resolve(arg('electron'));
const useStrace = !process.argv.includes('--ohne-strace');
if (useStrace) execFileSync('strace', ['-V']);

/** Startet die Anwendung (optional unter strace) mit Netzprotokoll; liefert { app, win }. */
async function launch(n) {
  let exe = electron;
  if (useStrace) {
    exe = join(work, `electron-strace-${n}.sh`);
    writeFileSync(exe, `#!/bin/sh\nexec strace -f -qq -e trace=connect,sendto,sendmsg -o '${join(work, `strace-${n}.txt`)}' '${electron}' "$@"\n`);
    chmodSync(exe, 0o755);
  }
  const app = await pw._electron.launch({ executablePath: exe, args: [...(paket ? [] : [join(ROOT, 'desktop', 'main.cjs')]), '--no-sandbox', `--user-data-dir=${data}`, `--log-net-log=${join(work, `netlog-${n}.json`)}`, '--net-log-capture-mode=Default'],
    env: { ...process.env, NODE_OPTIONS: '', HA_TEST_QUELLE: '1' } });
  const win = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1280, height: 900 }));
  return { app, win };
}
const idle = async (app, limitMs = 600e3) => { const t = Date.now(); for (let s = await app.evaluate(({ app: a }) => a.haStatus()); s.analysis.job || s.analysis.queue.length || s.recording; s = await app.evaluate(({ app: a }) => a.haStatus())) { if (Date.now() - t > limitMs) throw new Error('Auswertung endet nicht'); await sleep(2000); } };

const ablauf = [];
// ---- Lauf 1: vollständiger Ablauf
{
  const { app, win } = await launch(1);
  await sleep(4000);
  for (const b of await win.$$('nav button[data-area]')) { const a = await b.getAttribute('data-area'); await b.click(); await sleep(700); ablauf.push(`Bereich ${a}`); }
  await win.click('nav button[data-area="aufnahme"]');
  await win.fill('#recTrainer', 'Netzpruefung');
  await win.fill('#recRegion', '');
  if (!(await win.isChecked('#recAuto'))) await win.check('#recAuto');
  await win.click('#bRecStart'); ablauf.push('Aufnahme gestartet');
  await sleep(15000);
  await win.click('#bRecStop'); ablauf.push('Aufnahme beendet');
  await sleep(3000); await idle(app); ablauf.push('Auswertung beendet');
  const xlsx = join(files, 'export.xlsx'), csv = join(files, 'csv'); mkdirSync(csv);
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, xlsx);
  const e1 = await win.evaluate(() => window.handarchiv.call('system', 'exportXlsx'));
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, csv);
  const e2 = await win.evaluate(() => window.handarchiv.call('system', 'exportCsv'));
  ablauf.push(`Excel-Export ${e1.ok ? 'ok' : e1.reason}`, `CSV-Export ${e2.ok ? 'ok' : e2.reason}`);
  // eine externe Anfrage der Oberfläche muss scheitern (CSP connect-src bzw. Netzfilter des Hauptprozesses)
  const fetchExtern = await win.evaluate(() => fetch('https://example.org/').then(() => 'erreicht', (e) => `abgewiesen: ${e.name}`));
  ablauf.push(`fetch https://example.org/: ${fetchExtern}`);
  await app.close();
}
// ---- Lauf 2: zweiter Start mit vorhandenem Datenordner (Einstellungen der ersten Sitzung bereits gespeichert)
{
  const { app } = await launch(2);
  await sleep(8000); ablauf.push('zweiter Start');
  await app.close();
}

// ---- Auswertung der Mitschnitte
const PROXY_PORTS = [...new Set(['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy'].map((k) => process.env[k]).filter(Boolean)
  .map((u) => { try { const x = new URL(u); return Number(x.port || (x.protocol === 'https:' ? 443 : 80)); } catch { return null; } }).filter(Boolean))];
const LOCAL = /^(app:\/\/pai\/|devtools:\/\/|blob:|data:|chrome-extension:\/\/|chrome:\/\/)/;
function netlog(n) {
  const d = JSON.parse(readFileSync(join(work, `netlog-${n}.json`), 'utf8'));
  const et = Object.fromEntries(Object.entries(d.constants.logEventTypes).map(([k, v]) => [v, k]));
  const ev = d.events.filter((e) => e.phase === 1 || e.phase === 0);
  const urls = ev.filter((e) => et[e.type] === 'REQUEST_ALIVE' && e.params && e.params.url).map((e) => e.params.url);
  const sockets = ev.filter((e) => ['TCP_CONNECT', 'UDP_CONNECT'].includes(et[e.type])).map((e) => JSON.stringify(e.params || {}));
  const dns = ev.filter((e) => et[e.type] === 'HOST_RESOLVER_MANAGER_REQUEST').map((e) => (e.params && e.params.host) || '?');
  return { anfragen: urls.length, extern: [...new Set(urls.filter((u) => !LOCAL.test(u)))], verbindungen: sockets, dns: [...new Set(dns)] };
}
function strace(n) {
  const f = join(work, `strace-${n}.txt`);
  if (!existsSync(f)) return null;
  const lines = readFileSync(f, 'utf8').split('\n').filter((l) => /AF_INET6?/.test(l));
  // Loopback zählt als lokal – außer zum Port eines eingestellten Proxys (dann ginge die Anfrage über ihn nach außen)
  const viaProxy = (l) => PROXY_PORTS.some((p) => l.includes(`htons(${p})`));
  const fremd = lines.filter((l) => viaProxy(l) || !/sin_addr=inet_addr\("127\.|inet_pton\(AF_INET6, "::1"|sin6_addr=::1|inet_pton\(AF_INET6, "::ffff:127\./.test(l));
  return { ipAufrufe: lines.length, proxyPorts: PROXY_PORTS, nichtLoopback: fremd.slice(0, 20), nichtLoopbackAnzahl: fremd.length };
}
const out = { programm: paket ? `Paket ${paket}` : `Entwicklungsstand ${ROOT}`, ablauf, laeufe: [1, 2].map((n) => ({ lauf: n, netzprotokoll: netlog(n), strace: strace(n) })) };
out.bestanden = out.laeufe.every((l) => !l.netzprotokoll.extern.length && !l.netzprotokoll.dns.length && !l.netzprotokoll.verbindungen.length && (!l.strace || !l.strace.nichtLoopbackAnzahl))
  && ablauf.some((a) => /fetch https:\/\/example\.org\/: abgewiesen/.test(a));
out.dateien = readdirSync(work);
writeFileSync(arg('ergebnis', join(work, 'netzpruefung.json')), JSON.stringify(out, null, 1));
log(JSON.stringify(out, null, 1));
