// Langlauf an der gebauten Desktop-Anwendung (0.6.0): die Abnahmepunkte, die der kurze Selbsttest nicht abdeckt, soweit sie sich ohne
// Person prüfen lassen. L1 Aufnahme, während das Trainerfenster das PAI-Fenster vollständig verdeckt (Minuten, W-2/A4); L2 Sicherung und
// Wiederherstellung in einem neuen Datenordner (W6); L3 großer Bestand mit Neustart und Speicherbedarf (W7, Teil); L4 Quellwahl-Dialog
// der Aufnahme als Bildschirmfoto, mit Esc geschlossen (A3, W-3; nur Windows). Eigene Datenordner unter --arbeit; Standardordner unberührt.
// Aufruf: node tests/desktop/langlauf.mjs <programm> --arbeit <ordner> [--trainer <html>] [--minuten 6] [--haende 100000] [--nur L1,L2,L3,L4]
import { mkdirSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { launchApp, DISPLAY, WINDOWS, T } from './platform.mjs';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';

const exe = process.argv[2];
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const work = resolve(arg('arbeit', join(os.tmpdir(), 'pai-lang')));
const trainer = arg('trainer');
const MIN = Number(arg('minuten', 6)), HANDS = Number(arg('haende', 100000));
const only = arg('nur') ? new Set(arg('nur').split(',')) : null;
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: String(detail).slice(0, 900) }); console.error(`${ok ? '[ OK ]' : '[FEHLER]'} ${name} — ${String(detail).slice(0, 300)}`); };
const dirOf = (n) => { const d = join(work, n); rmSync(d, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); mkdirSync(d, { recursive: true }); return d; };
const waitMem = (w) => w.waitForFunction(() => window.__pai && window.__pai.mem && window.__pai.backend !== '–', null, { timeout: T(120000) });
const memMB = (app) => app.evaluate(({ app: a }) => Math.round(a.getAppMetrics().reduce((s, p) => s + (p.memory ? p.memory.workingSetSize : 0), 0) / 1024));
const hands = (seed, n, tag = '') => generate({ seed, players: [...Array(8)].map((_, i) => ({ id: `d${i}${tag}`, type: ['tag', 'lag', 'fish', 'nit'][i % 4] })), hands: n, sessionHands: 50, rotate: true }).hands.map(publicView);
async function step(name, fn) { try { await fn(); } catch (e) { check(name, false, `abgebrochen: ${String(e && e.message || e).split('\n')[0]}`); } }
const run = (id) => !only || only.has(id);

if (run('L1')) await step('L1 Aufnahme hinter dem Trainerfenster', async () => {
  if (!DISPLAY) return check('L1 Aufnahme hinter dem Trainerfenster', true, 'nicht geprüft: kein Bildschirm');
  const dir = dirOf('l1');
  const app = await launchApp(exe, dir);
  const win = await app.firstWindow({ timeout: T(60000) });
  await win.waitForLoadState('domcontentloaded');
  await win.goto('app://pai/app/offline.html');
  await win.waitForFunction(() => window.paiDesktop && typeof document.getElementById('bRecStart').onclick === 'function', null, { timeout: T(30000) });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async (...a) => { const o = a.length > 1 ? a[1] : a[0]; const i = (o.buttons || []).findIndex((b) => /^(Ganzer Bildschirm|Bildschirm)/.test(b)); return { response: i < 0 ? (o.cancelId ?? 0) : i }; }; });
  await win.evaluate(() => { document.getElementById('recTrainer').value = 'Langlauf verdeckt'; document.getElementById('bModeA').click(); });
  await win.waitForFunction(() => /Betriebsart A aktiv/.test(document.getElementById('modeStatus').textContent), null, { timeout: T(15000) });
  const fps = Number(await win.evaluate(() => document.getElementById('recFps').value));
  await win.evaluate(() => document.getElementById('bRecStart').click());
  const frames = () => win.evaluate(() => { const m = document.getElementById('recIndicator').textContent.match(/(\d+) Bilder/); return m ? Number(m[1]) : -1; });
  await win.waitForFunction(() => /[1-9]\d* Bilder/.test(document.getElementById('recIndicator').textContent), null, { timeout: T(60000) });
  // Vordergrund: eigenes Trainerfenster (falls angegeben), sonst ein Testfenster – maximiert, über dem PAI-Fenster
  if (trainer) await app.evaluate(({ app: a }, p) => a.paiOpenTrainer(p), trainer);
  await win.waitForTimeout(2000);
  const cover = await app.evaluate(({ BrowserWindow }, own) => {
    const main = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith('app://pai/'));
    let top = BrowserWindow.getAllWindows().find((w) => w !== main);
    if (!top && !own) { top = new BrowserWindow({ webPreferences: { sandbox: true } }); top.loadURL('data:text/html,<body style="background:%23246"><h1 style="color:white;font:60px sans-serif" id=c>0</h1><script>let n=0;setInterval(()=>c.textContent=++n,200)</script>'); }
    if (!top) return { ok: false };
    top.maximize(); top.setAlwaysOnTop(true); top.show(); top.focus();
    return { ok: true, title: top.getTitle(), topBounds: top.getBounds(), mainBounds: main.getBounds(), mainFocused: main.isFocused() };
  }, !!trainer);
  await win.waitForTimeout(3000);
  const a = await frames(), t0 = Date.now();
  const marks = [];
  for (let m = 1; m <= MIN; m++) { await win.waitForTimeout(60000); marks.push(await frames()); }
  const b = marks.at(-1) ?? a, secs = (Date.now() - t0) / 1000;
  const vis = await win.evaluate(() => document.visibilityState);
  const st = await win.evaluate(async () => (await window.paiDesktop.modes.get()).status);
  const perMin = marks.map((x, i) => x - (i ? marks[i - 1] : a));
  const mem = await memMB(app);
  await win.evaluate(() => document.getElementById('bRecStop').click());
  await win.waitForFunction(() => /Prüfkette bestätigt|nicht auswertbar|fehlgeschlagen/.test(document.getElementById('recInfo').textContent), null, { timeout: T(120000) });
  const info = await win.evaluate(() => document.getElementById('recInfo').textContent);
  const ind = await win.evaluate(() => document.getElementById('recIndicator').textContent);
  check('L1a Bildrate bleibt über die ganze Dauer erhalten, während das Fenster verdeckt ist', cover.ok && b - a >= 0.85 * fps * secs && Math.min(...perMin) >= 0.7 * fps * 60,
    JSON.stringify({ bilder: b - a, sekunden: Math.round(secs), soll: Math.round(fps * secs), jeMinute: perMin, vordergrund: cover.title, sichtbarkeitLautSeite: vis, aufnahmeLautHauptprozess: st.recording, arbeitsspeicherMB: mem }));
  check('L1b Aufnahme abgeschlossen, Prüfkette bestätigt', /abgeschlossen, Prüfkette bestätigt/.test(info), `${info} ${ind}`);
  await app.close().catch(() => {});
  rmSync(dir, { recursive: true, force: true, maxRetries: 40, retryDelay: 250 }); // Aufnahmen zeigen den echten Bildschirm
  check('L1c Testaufnahme wieder gelöscht', !existsSync(dir), '');
});

if (run('L2')) await step('L2 Sicherung und Wiederherstellung', async () => {
  const d1 = dirOf('l2a'), d2 = dirOf('l2b');
  let app = await launchApp(exe, d1); let win = await app.firstWindow({ timeout: T(60000) }); await waitMem(win);
  const src = await win.evaluate(async (hs) => { const m = window.__pai.mem; await m.ingest(hs); const b = await m.exportBackup(); const ps = await m.players(); return { n: await m.b.countHands(), keys: ps.map((p) => p.key).sort(), p: JSON.stringify(await m.rawProfile('sim/d1')), backup: typeof b === 'string' ? b : JSON.stringify(b) }; }, hands('lang-sicherung', 600));
  await app.close();
  app = await launchApp(exe, d2); win = await app.firstWindow({ timeout: T(60000) }); await waitMem(win);
  const dst = await win.evaluate(async (txt) => { const m = window.__pai.mem; const before = await m.b.countHands(); let r; try { r = await m.importBackup(JSON.parse(txt)); } catch (e) { try { r = await m.importBackup(txt); } catch (e2) { return { error: String(e2.message || e2) }; } } const ps = await m.players(); return { before, n: await m.b.countHands(), keys: ps.map((p) => p.key).sort(), p: JSON.stringify(await m.rawProfile('sim/d1')), ok: (await m.verify()).ok }; }, src.backup);
  check('L2 Sicherung aus einem Datenordner in einem neuen, leeren Datenordner wiederhergestellt: gleiche Hände, Spieler und Profile, Prüfung in Ordnung', !dst.error && dst.before === 0 && dst.n === src.n && src.n === 600 && JSON.stringify(dst.keys) === JSON.stringify(src.keys) && dst.p === src.p && dst.ok,
    JSON.stringify({ fehler: dst.error, vorher: dst.before, haende: `${dst.n}/${src.n}`, spieler: dst.keys && dst.keys.length, profilGleich: dst.p === src.p, pruefung: dst.ok, sicherungKB: Math.round(src.backup.length / 1024) }));
  await app.close();
});

if (run('L3')) await step('L3 großer Bestand', async () => {
  const dir = dirOf('l3');
  let app = await launchApp(exe, dir); let win = await app.firstWindow({ timeout: T(60000) }); await waitMem(win);
  const CH = 5000, t0 = Date.now(); let added = 0, peak = 0; const times = [];
  for (let i = 0; added < HANDS; i++) {
    const hs = hands(`lang-menge-${i}`, Math.min(CH, HANDS - added), `-${i}`), t = Date.now(); // je Block andere Spieler (wie viele Tische)
    const r = await win.evaluate(async (x) => (await window.__pai.mem.ingest(x)).added, hs);
    added += r; times.push(Date.now() - t); peak = Math.max(peak, await memMB(app));
    if (r === 0) throw new Error(`Block ${i}: nichts übernommen`);
    if (i % 4 === 3) console.error(`# ${added} Hände, Block ${Date.now() - t} ms, ${peak} MB`);
  }
  const importS = Math.round((Date.now() - t0) / 1000);
  const tq = Date.now();
  const q = await win.evaluate(async () => { const m = window.__pai.mem; const p = await m.profile('sim/d1-0'); const ps = await m.players(); return { n: await m.b.countHands(), players: ps.length, profile: !!p }; });
  const queryMs = Date.now() - tq;
  await app.close();
  const ts = Date.now();
  app = await launchApp(exe, dir); win = await app.firstWindow({ timeout: T(60000) }); await waitMem(win);
  const startS = Math.round((Date.now() - ts) / 100) / 10;
  const after = await win.evaluate(async () => { const m = window.__pai.mem; const v = await m.verifySample({ every: 2 }); return { n: await m.b.countHands(), sample: v && v.ok, storage: (await m.b.integrity ? await m.b.integrity() : null) }; });
  const mem2 = await memMB(app);
  check(`L3 ${HANDS} Hände importiert, abgefragt, nach Neustart vollständig; Arbeitsspeicher unter 2 GB`, q.n === HANDS && after.n === HANDS && after.sample !== false && peak < 2048,
    JSON.stringify({ haende: after.n, importSekunden: importS, langsamsterBlockMs: Math.max(...times), ersterBlockMs: times[0], letzterBlockMs: times.at(-1), abfrageMs: queryMs, neustartSekunden: startS, stichprobe: after.sample, hoechsterArbeitsspeicherMB: peak, nachNeustartMB: mem2, systemFreiGB: Number((os.freemem() / 2 ** 30).toFixed(1)) }));
  await app.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 40, retryDelay: 250 });
});

if (run('L4')) await step('L4 Quellwahl-Dialog', async () => {
  if (!WINDOWS) return check('L4 Quellwahl-Dialog als Bildschirmfoto', true, 'nicht geprüft: nur unter Windows');
  const dir = dirOf('l4'), shot = join(work, 'quellwahl-dialog.png');
  const app = await launchApp(exe, dir);
  const win = await app.firstWindow({ timeout: T(60000) });
  await win.waitForLoadState('domcontentloaded');
  await win.goto('app://pai/app/offline.html');
  await win.waitForFunction(() => window.paiDesktop && typeof document.getElementById('bRecStart').onclick === 'function', null, { timeout: T(30000) });
  // Dialog bleibt echt; nur festhalten, was er anbietet
  await app.evaluate(({ dialog }) => { const orig = dialog.showMessageBox.bind(dialog); globalThis.__dlg = []; dialog.showMessageBox = (...a) => { const o = a.length > 1 ? a[1] : a[0]; globalThis.__dlg.push({ buttons: o.buttons, noLink: o.noLink, message: o.message }); return orig(...a); }; });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.show(); w.focus(); });
  await win.evaluate(() => { document.getElementById('recTrainer').value = 'Dialogprüfung'; document.getElementById('bModeA').click(); });
  await win.waitForFunction(() => /Betriebsart A aktiv/.test(document.getElementById('modeStatus').textContent), null, { timeout: T(15000) });
  await win.evaluate(() => { document.getElementById('bRecStart').click(); });
  await win.waitForTimeout(T(2500));
  const ps = (cmd) => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8', env: { ...process.env, PAI_BILD: shot } });
  const cap = ps('Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Left,$b.Top,0,0,$bmp.Size); $bmp.Save($env:PAI_BILD,[System.Drawing.Imaging.ImageFormat]::Png)');
  ps('Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait("{ESC}")');
  let closed = true;
  try { await win.waitForFunction(() => /nicht gestartet/.test(document.getElementById('recInfo').textContent), null, { timeout: T(15000) }); } catch { closed = false; }
  const dlg = await app.evaluate(() => globalThis.__dlg);
  const info = closed ? await win.evaluate(() => document.getElementById('recInfo').textContent) : '';
  const d = dlg[0] || {};
  check('L4 Quellwahl-Dialog erscheint, bietet Bildschirm zuerst und „Abbrechen“ zuletzt, schließt mit Esc ohne Aufnahme', dlg.length === 1 && /^(Ganzer Bildschirm|Bildschirm)/.test(d.buttons[0]) && d.buttons.at(-1) === 'Abbrechen' && closed && /Bildschirmfreigabe nicht erteilt/.test(info),
    JSON.stringify({ angeboten: d.buttons, alsListe: d.noLink === false, mitEscGeschlossen: closed, meldung: info, bildschirmfoto: existsSync(shot) ? shot : `nicht erzeugt (${(cap.stderr || '').slice(0, 120)})` }));
  if (closed) await app.close().catch(() => {}); else { const { killHard } = await import('./platform.mjs'); await killHard(app).catch(() => {}); }
  rmSync(dir, { recursive: true, force: true, maxRetries: 40, retryDelay: 250 });
});

const pass = results.filter((r) => r.ok).length;
const out = { format: 'pai.langlauf/1', finished: new Date().toISOString(), system: { os: os.version ? os.version() : os.type(), release: os.release(), memoryGB: Number((os.totalmem() / 2 ** 30).toFixed(1)), cpus: os.cpus().length }, minuten: MIN, haende: HANDS, pass, total: results.length, results };
try { mkdirSync(work, { recursive: true }); writeFileSync(join(work, 'langlauf-ergebnis.json'), JSON.stringify(out, null, 2)); } catch { /* nur Ausgabe */ }
console.log(JSON.stringify(out, null, 2));
process.exit(pass === results.length ? 0 : 1);
