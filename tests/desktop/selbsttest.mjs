// PAI – Selbsttest der gebauten Desktop-Anwendung (0.6.0). Prüft das Paket gegen seine Prüfsummen, entpackt es in einen Arbeitsordner und
// lässt die Desktop-Tests nacheinander dagegen laufen. Gedacht für den ersten Lauf unter Windows (z. B. in einer virtuellen Maschine):
// ohne Internet, ohne Installation, jeder Test mit eigenem leeren Nutzerdatenordner im Arbeitsordner – der Standard-Datenordner des
// Nutzers wird nicht berührt. Kein Ersatz für die Abnahme durch den Nutzer (docs/FAT_0.6.md); die verbleibenden Handprüfungen stehen
// am Ende der Ausgabe. Das Programm ist nicht signiert; der Selbsttest startet es direkt und beurteilt keine Windows-Warnung.
// Aufruf: node tests/desktop/selbsttest.mjs --paket <Poker-Trainingsanalyse-…zip> [--arbeit <Ordner>] [--ergebnis <Ordner>]
//         [--zeitfaktor <1..10>] [--nur smoke,instance,security,mode-b,capture] [--trainer <trainer.html>] [--behalten]
//         [--entwicklung]  (nur für die Entwicklung: Paket aus einem Stand mit nicht committeten Änderungen zulassen)
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import os from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const WIN = process.platform === 'win32';
const arg = (name, def = null) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const lines = [];
const say = (s = '') => { lines.push(s); process.stdout.write(`${s}\n`); };
const pad = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
const sha256File = (f) => new Promise((res, rej) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });
const walk = (d, out = []) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); } return out; };

const kit = existsSync(join(ROOT, 'kit.json')) ? JSON.parse(readFileSync(join(ROOT, 'kit.json'), 'utf8')) : null;
const zip = arg('paket') ? resolve(arg('paket')) : null;
const started = new Date();
const work = resolve(arg('arbeit') || join(os.tmpdir(), 'PAI-Selbsttest'), `lauf-${stamp(started)}`);
const factor = Math.min(10, Math.max(1, Number(arg('zeitfaktor')) || (WIN ? 3 : 1)));
const only = arg('nur') ? new Set(arg('nur').split(',')) : null;
const trainer = arg('trainer') ? resolve(arg('trainer')) : (() => { const d = join(ROOT, 'trainer'); const f = existsSync(d) ? readdirSync(d).find((x) => /\.html?$/i.test(x)) : null; return f ? join(d, f) : null; })();

const SUITES = [
  { id: 'smoke', title: 'Rauchtest: Start, Oberfläche, Netzsperre, Gegnergedächtnis, Neustart, Datenübernahme, Abbruch', file: 'smoke.mjs', minutes: 45 },
  { id: 'instance', title: 'Einzelinstanz: zweiter Start', file: 'instance.mjs', minutes: 10 },
  { id: 'security', title: 'Sicherheit: feindlicher Test-Trainer, Betriebsartentrennung', file: 'security.mjs', minutes: 15 },
  { id: 'mode-b', title: 'Betriebsart B mit dem eigenen Trainer', file: 'mode-b.mjs', minutes: 20, needsTrainer: true },
  { id: 'capture', title: 'Bildschirmaufnahme mit echter Quelle, Abbruch und Wiederherstellung', file: 'capture.mjs', minutes: 15 },
];
// Zuordnung zu den Abnahmefällen (docs/FAT_0.6.md): Kennungen der automatischen Prüfungen je Fall
const FAT = [
  ['W1', 'Start (Paket unverändert, Fenster, deutsche Oberfläche)', ['P1', 'P2', 'P3', 'T1', 'T4']],
  ['W2', 'Offline (Netzsperre, eigene Dateien lesbar)', ['T5', 'T6']],
  ['W3', 'Einzelinstanz', ['I1', 'I2', 'I3']],
  ['W4', 'Daten im Nutzerdatenordner, nicht im Programmordner', ['T9', 'T9b', 'T15']],
  ['W5', 'Daten überdauern Neustart', ['T8', 'T17']],
  ['A1', 'Ohne Betriebsart B keine Verarbeitung', ['B3']],
  ['A2', 'Betriebsart B mit eigenem Trainer', ['B1', 'B2', 'B4']],
  ['A3', 'Aufnahme sperrt Betriebsart B', ['SE15', 'SE16', 'SE17', 'C4']],
  ['A4', 'Aufnahme über die Oberfläche (auch bei verdecktem Fenster), abgeschlossen und bestätigt', ['C3', 'C5', 'C12', 'C6', 'C7']],
  ['A5', 'Abbruch während der Aufnahme, Wiederherstellung', ['C8', 'C9', 'C11']],
  ['A7', 'Offline-Auswertung einer Aufzeichnung', ['T12', 'T13', 'T14']],
  ['D2', 'PokerTH-Protokoll lesen', ['T22']],
  ['S1', 'Trainer getrennt, Gedächtnis unberührt', ['SE1', 'SE2', 'SE3', 'SE4', 'SE5', 'SE6', 'SE7', 'SE8', 'SE9', 'SE10', 'SE11', 'SE12', 'SE13', 'SE14']],
];
const MANUAL = [
  'W1 Start per Doppelklick; die Windows-Warnung „nicht signiert“ selbst beurteilen (der Selbsttest startet das Programm direkt)',
  'W4 Menü Hilfe → Datenordner: Standardordner %APPDATA%\\Poker-Trainingsanalyse (der Selbsttest nutzt eigene Testordner)',
  'W6 Sicherung herunterladen und in einen neuen Datenordner importieren',
  'W7 Verhalten auf einem 8-GB-Rechner mit 60-min-Aufnahme und 100.000 Händen',
  'W8 Bedienung nur mit Tastatur und mit der Windows-Sprachausgabe',
  'A3 Quellwahl-Dialog der Aufnahme ansehen (Liste der Quellen, „Abbrechen“)',
  'A6 Aufnahme auf einem fast vollen Laufwerk',
];

const sections = [];
const section = (id, title) => { const s = { id, title, results: [], note: '' }; sections.push(s); return s; };
const add = (s, name, ok, detail = '', extra = {}) => s.results.push({ name, ok: !!ok, detail: String(detail).slice(0, 700), ...extra });

function extract(file, dest) {
  mkdirSync(dest, { recursive: true });
  if (WIN) {
    const tar = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    if (existsSync(tar) && spawnSync(tar, ['-xf', file, '-C', dest], { stdio: 'ignore' }).status === 0) return 'tar';
    const ps = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Expand-Archive -LiteralPath $env:PAI_ZIP -DestinationPath $env:PAI_ZIEL -Force'], { stdio: 'ignore', env: { ...process.env, PAI_ZIP: file, PAI_ZIEL: dest } });
    if (ps.status === 0) return 'PowerShell';
    throw new Error('Entpacken fehlgeschlagen (tar und PowerShell)');
  }
  if (spawnSync('unzip', ['-q', '-o', file, '-d', dest], { stdio: 'ignore' }).status !== 0) throw new Error('Entpacken fehlgeschlagen (unzip)');
  return 'unzip';
}
function killTree(pid) {
  try { if (WIN) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-pid, 'SIGKILL'); } catch { /* schon beendet */ }
}
function runSuite(s, exe, env) {
  return new Promise((done) => {
    const p = spawn(process.execPath, [join(HERE, s.file), exe, ...(s.needsTrainer ? [trainer] : [])], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], detached: !WIN, windowsHide: true });
    let out = '', err = '', timedOut = false;
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; if (err.length > 200000) err = err.slice(-100000); });
    const timer = setTimeout(() => { timedOut = true; killTree(p.pid); }, s.minutes * 60000);
    p.on('error', (e) => { clearTimeout(timer); done({ code: null, out, err: `${err}\n${e.message}`, timedOut }); });
    p.on('close', (code) => { clearTimeout(timer); done({ code, out, err, timedOut }); });
  });
}
const parse = (out) => { const i = out.indexOf('{'), j = out.lastIndexOf('}'); if (i < 0 || j <= i) return null; try { return JSON.parse(out.slice(i, j + 1)); } catch { return null; } };

// ------------------------------------------------------------------ Kopf
say('');
say('  PAI – Selbsttest der Desktop-Anwendung');
say('  =====================================');
say(`  Beginn: ${started.toLocaleString('de-DE')}`);
say(`  System: ${os.version ? os.version() : os.type()} (${os.release()}, ${os.arch()}) · ${os.cpus().length} Prozessorkerne · ${(os.totalmem() / 2 ** 30).toFixed(1)} GB Arbeitsspeicher, ${(os.freemem() / 2 ** 30).toFixed(1)} GB frei`);
const net = Object.values(os.networkInterfaces()).flat().filter((i) => i && !i.internal && i.family === 'IPv4').length;
say(`  Netzwerk: ${net ? `${net} aktive Schnittstelle(n) – die Anwendung selbst nutzt kein Netz (wird geprüft)` : 'keine aktive Schnittstelle – der ganze Lauf ist offline'}`);
say(`  Testwerkzeug: Node ${process.version}${kit ? ` · Stand ${kit.commit.slice(0, 7)} · gebaut ${kit.built}` : ''} · Zeitfaktor ${factor}`);
say('  Hinweis: Fenster öffnen und schließen sich von selbst. Bitte währenddessen Maus und Tastatur nicht benutzen.');
say('');
if (!zip || !existsSync(zip)) { say(`  FEHLER: Paket nicht gefunden (${zip || 'Angabe --paket fehlt'}).`); process.exit(2); }

// ------------------------------------------------------------------ Paketprüfung
const P = section('paket', 'Paket: Prüfsummen und Herkunft');
say(`  [1] ${P.title}`);
let exe = null, build = null;
try {
  const have = await sha256File(zip);
  const sideFile = `${zip}.sha256`;
  const side = existsSync(sideFile) ? (readFileSync(sideFile, 'utf8').match(/[0-9a-f]{64}/) || [null])[0] : null;
  const want = kit ? kit.zipSha256 : side;
  add(P, 'P1 Paketdatei unverändert (SHA-256 wie beim Bau)', !!want && have === want, `${have}${want ? '' : ' – kein Vergleichswert vorhanden'}${side && side !== have ? ' · Achtung: die Datei …zip.sha256 daneben nennt einen anderen Wert (veraltet?)' : ''}`);
  const dest = join(work, 'paket');
  const how = extract(zip, dest);
  const sumsFile = join(dest, 'SHA256SUMS.txt');
  const sums = readFileSync(sumsFile, 'utf8').split('\n').filter(Boolean).map((l) => l.match(/^([0-9a-f]{64}) {2}(.+)$/));
  const bad = [];
  for (const m of sums) { if (!m) { bad.push('unlesbare Zeile'); continue; } const f = join(dest, ...m[2].split('/')); if (!existsSync(f)) bad.push(`fehlt: ${m[2]}`); else if (await sha256File(f) !== m[1]) bad.push(`verändert: ${m[2]}`); }
  const listed = new Set(sums.filter(Boolean).map((m) => m[2]));
  const extra = walk(dest).map((f) => relative(dest, f).split('\\').join('/')).filter((f) => f !== 'SHA256SUMS.txt' && !listed.has(f));
  const sumsOk = !kit || (await sha256File(sumsFile)) === kit.sumsSha256;
  add(P, 'P2 alle Dateien des Pakets entsprechen der Prüfsummenliste', sums.length > 50 && bad.length === 0 && extra.length === 0 && sumsOk, `${sums.length} Dateien geprüft (entpackt mit ${how})${bad.length ? ` · ${bad.slice(0, 5).join('; ')}` : ''}${extra.length ? ` · zusätzlich: ${extra.slice(0, 5).join(', ')}` : ''}${sumsOk ? '' : ' · Prüfsummenliste selbst weicht vom Bau ab'}`);
  build = JSON.parse(readFileSync(join(dest, 'BUILD.json'), 'utf8'));
  add(P, 'P3 Herkunft: Version, eindeutiger Stand, passende Plattform', (build.dirty === false || flag('entwicklung')) && build.platform === process.platform && (!kit || (build.commit === kit.packageCommit && build.version === kit.version)), `Version ${build.version} · Stand ${String(build.commit).slice(0, 7)} · unveränderter Stand: ${build.dirty === false ? 'ja' : 'NEIN'} · Plattform ${build.platform}/${build.arch} · Electron ${build.electron}`);
  exe = join(dest, WIN ? 'Poker-Trainingsanalyse.exe' : 'Poker-Trainingsanalyse');
  if (!existsSync(exe)) { add(P, 'P4 Programmdatei vorhanden', false, exe); exe = null; }
  if (WIN && exe) {
    const sig = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-AuthenticodeSignature -LiteralPath $env:PAI_EXE).Status'], { env: { ...process.env, PAI_EXE: exe }, encoding: 'utf8' });
    P.note = `Signatur der Programmdatei laut Windows: ${(sig.stdout || '').trim() || 'nicht lesbar'} – das Programm ist nicht signiert (so ausgeliefert und gekennzeichnet).`;
  }
} catch (e) { add(P, 'P0 Paket lesbar', false, e.message); }
for (const r of P.results) say(`      ${r.ok ? '[ OK ]' : '[FEHLER]'} ${r.name}${r.ok ? '' : ` — ${r.detail}`}`);
if (P.note) say(`      Hinweis: ${P.note}`);

// ------------------------------------------------------------------ Testläufe
const tmp = join(work, 'tmp');
mkdirSync(tmp, { recursive: true });
// Windows: Testdaten in den Arbeitsordner lenken (sauber aufzuräumen). Unter Linux bleibt der System-Temp-Ordner: ein langer Pfad
// sprengt dort die Längengrenze für Socket-Pfade, über die Chromium die Einzelinstanz erkennt.
const env = { ...process.env, PAI_TEST_ZEITFAKTOR: String(factor), ...(WIN ? { TEMP: tmp, TMP: tmp } : {}) };
let n = 1;
for (const s of SUITES) {
  if (only && !only.has(s.id)) continue;
  n++;
  const S = section(s.id, s.title);
  say('');
  say(`  [${n}] ${s.title}`);
  if (!exe || P.results.some((r) => !r.ok)) { S.note = 'nicht ausgeführt: Paketprüfung nicht bestanden'; say(`      ${S.note}`); continue; }
  if (s.needsTrainer && !trainer) { S.note = 'nicht geprüft: kein eigener Trainer im Testpaket (Ordner „trainer“ fehlt)'; say(`      ${S.note}`); continue; }
  const t0 = Date.now();
  const r = await runSuite(s, exe, env);
  const secs = Math.round((Date.now() - t0) / 1000);
  const j = parse(r.out);
  if (!j || !Array.isArray(j.results)) {
    const tail = r.err.trim().split('\n').slice(-6).join(' | ').slice(0, 900);
    add(S, `${s.id}: Testlauf liefert ein Ergebnis`, false, `${r.timedOut ? `Zeitgrenze von ${s.minutes} min überschritten` : `ohne Ergebnis beendet (Code ${r.code})`} · ${tail}`);
    if (WIN && s.id === 'smoke') S.note = 'Startet das Programm gar nicht, kann eine Windows-Schutzfunktion den Start des nicht signierten Programms verhindert haben. Bitte die Meldung notieren und keine Schutzfunktion abschalten.';
  } else if (j.skipped && !j.results.length) {
    S.note = `nicht geprüft: ${j.skipped}`;
  } else {
    for (const x of j.results) add(S, x.name, x.ok, x.detail, x.skipped ? { skipped: true } : {});
  }
  for (const x of S.results) say(`      ${x.skipped ? '[  –  ]' : x.ok ? '[ OK ]' : '[FEHLER]'} ${x.name}${x.ok && !x.skipped ? '' : ` — ${x.detail}`}`);
  if (S.note) say(`      Hinweis: ${S.note}`);
  say(`      Dauer: ${secs} s`);
}

// ------------------------------------------------------------------ Zusammenfassung
const all = sections.flatMap((s) => s.results);
const counted = all.filter((r) => !r.skipped);
const failed = counted.filter((r) => !r.ok);
const notRun = sections.filter((s) => !s.results.length);
const byId = new Map(all.map((r) => [r.name.split(' ')[0], r]));
say('');
say('  Zusammenfassung');
say('  ---------------');
say(`  Automatische Prüfungen: ${counted.length - failed.length} von ${counted.length} bestanden${failed.length ? ` · ${failed.length} FEHLGESCHLAGEN` : ''}${all.length - counted.length ? ` · ${all.length - counted.length} nicht geprüft` : ''}${notRun.length ? ` · Abschnitte ohne Lauf: ${notRun.map((s) => s.id).join(', ')}` : ''}`);
say('');
say('  Abnahmefälle (FAT 0.6.0), soweit automatisch prüfbar:');
const fat = FAT.map(([id, title, ids]) => {
  const rs = ids.map((i) => byId.get(i)).filter(Boolean);
  const status = !rs.length || rs.every((r) => r.skipped) ? 'nicht geprüft' : rs.some((r) => !r.ok) ? 'FEHLGESCHLAGEN' : rs.length < ids.length || rs.some((r) => r.skipped) ? 'teilweise geprüft, bestanden' : 'bestanden';
  say(`      ${id.padEnd(3)} ${status.padEnd(30)} ${title}`);
  return { id, title, status, checks: ids };
});
say('');
say('  Weiterhin von Hand zu prüfen (Abnahme durch den Nutzer):');
for (const m of MANUAL) say(`      - ${m}`);
say('');
const verdict = failed.length || notRun.some((s) => !s.note.startsWith('nicht geprüft')) || !counted.length ? 'NICHT BESTANDEN' : 'BESTANDEN';
say(`  Ergebnis des Selbsttests: ${verdict}${verdict === 'BESTANDEN' ? ' (automatische Prüfungen; keine Abnahme, keine Freigabe)' : ''}`);

// ------------------------------------------------------------------ Ergebnisdateien, Aufräumen
const desktop = join(os.homedir(), 'Desktop');
const outDir = resolve(arg('ergebnis') || (WIN && existsSync(desktop) ? join(desktop, 'PAI-Selbsttest-Ergebnis') : join(work, 'ergebnis')));
let saved = null;
try {
  mkdirSync(outDir, { recursive: true });
  const base = join(outDir, `PAI-Selbsttest_${stamp(started)}`);
  const system = { os: os.version ? os.version() : os.type(), release: os.release(), arch: os.arch(), cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model || '', memoryGB: Number((os.totalmem() / 2 ** 30).toFixed(1)), networkInterfaces: net, node: process.version };
  writeFileSync(`${base}.json`, JSON.stringify({ format: 'pai.selbsttest/1', started: started.toISOString(), finished: new Date().toISOString(), verdict, factor, system, kit, build, sections, fat, manual: MANUAL }, null, 2));
  writeFileSync(`${base}.txt`, `\uFEFF${lines.join('\r\n')}\r\n`);
  saved = base;
} catch (e) { say(`  Ergebnisdateien nicht geschrieben: ${e.message}`); }
if (saved) say(`  Ergebnis gespeichert: ${saved}.txt und .json`);
if (!flag('behalten') && verdict === 'BESTANDEN') { try { rmSync(join(work, 'paket'), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); rmSync(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } catch { /* bleibt liegen, stört nicht */ } }
else say(`  Arbeitsordner (entpacktes Paket, Testdaten) bleibt zur Ansicht erhalten: ${work}`);
say('');
process.exit(verdict === 'BESTANDEN' ? 0 : 1);
