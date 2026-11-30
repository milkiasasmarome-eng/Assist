// Messung Aufzeichnungsformat pai.aufzeichnung/2 (0.6.0, AP5): Aufnahmen von 10, 30 und 60 Minuten bei 1 Bild/s mit echten
// PokerTH-Bildern (verbrauchte Entwicklungsdaten R7, zyklisch wiederholt; keine R8-Daten). Je Lauf in einem eigenen Prozess:
// Schreiblatenz je Bild, Spitzen-RSS, Dateigröße, sequenzielles Lesen (Latenz, RSS), vollständige Prüfung; für 60 min zusätzlich
// Abbruch (SIGKILL) bei der Hälfte und Wiederherstellung. Linux-Vorprüfung – kein Windows-Nachweis.
// Aufruf: node tools/rec-perf.mjs <ordner-mit-png> [ausgabe.json]
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const [framesDir, out = 'tests/results/v06/aufzeichnung-leistung.json'] = process.argv.slice(2);
const STORE = new URL('../src/capture/rec-store.js', import.meta.url).href;
const files = readdirSync(framesDir).filter((f) => f.endsWith('.png')).sort().slice(0, 200).map((f) => join(framesDir, f));
const avg = files.reduce((s, f) => s + statSync(f).size, 0) / files.length;

function child(code, args) {
  return new Promise((res, rej) => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', code, ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
    let o = ''; p.stdout.on('data', (b) => { o += b; });
    p.on('exit', (c, sig) => (c === 0 || sig ? res({ out: o, code: c, sig }) : rej(new Error(`Kind beendet ${c}`))));
    p.child = p;
  });
}
const WRITE = (killAt) => `
import { readFileSync } from 'node:fs';
import { RecordingStore } from ${JSON.stringify(STORE)};
const [dir, n, list] = [process.argv[1], +process.argv[2], JSON.parse(process.argv[3])];
const imgs = list.map((f) => readFileSync(f));
const st = new RecordingStore(dir);
const { id } = st.create({ trainer: 'Messung', source: 'bildschirm', fps: 1 });
const lat = []; let peak = 0;
for (let i = 0; i < n; i++) {
  const t0 = performance.now();
  const r = st.append(id, { t: i * 1000, png: imgs[i % imgs.length], w: 1024, h: 600 });
  lat.push(performance.now() - t0);
  if (!r.ok) { console.log(JSON.stringify({ error: r.reason, at: i })); process.exit(1); }
  if (i % 50 === 0) peak = Math.max(peak, process.memoryUsage().rss);
  ${killAt ? `if (i === ${killAt}) { console.log(JSON.stringify({ id, killedAt: i })); process.kill(process.pid, 'SIGKILL'); }` : ''}
}
const info = st.finish(id);
lat.sort((a, b) => a - b);
console.log(JSON.stringify({ id, frames: info.frames, fileBytes: info.fileBytes, write: { p50: +lat[lat.length >> 1].toFixed(2), p95: +lat[Math.floor(lat.length * 0.95)].toFixed(2), max: +lat[lat.length - 1].toFixed(1) }, peakRssMb: Math.round(peak / 1048576) }));`;
const READ = `
import { RecordingStore } from ${JSON.stringify(STORE)};
const [dir, id] = [process.argv[1], process.argv[2]];
const st = new RecordingStore(dir);
const rec = st.recover(id);
const t0 = performance.now(); const v = st.verify(id); const verifyMs = performance.now() - t0;
const times = st.times(id); const lat = []; let peak = 0;
for (let i = 0; i < times.length; i++) { const a = performance.now(); const f = st.frame(id, i); lat.push(performance.now() - a); if (!f) throw new Error('fehlt ' + i); if (i % 50 === 0) peak = Math.max(peak, process.memoryUsage().rss); }
st.closeReaders(); lat.sort((a, b) => a - b);
console.log(JSON.stringify({ recover: rec, verify: { ok: v.ok, frames: v.frames, ms: Math.round(verifyMs) }, read: { frames: times.length, p50: +lat[lat.length >> 1].toFixed(2), p95: +lat[Math.floor(lat.length * 0.95)].toFixed(2), max: +lat[lat.length - 1].toFixed(1) }, peakRssMb: Math.round(peak / 1048576) }));`;

const res = { tool: 'tools/rec-perf.mjs', date: new Date().toISOString(), node: process.version, platform: `${process.platform} ${process.arch}`, frameSource: 'R7 (verbrauchte Entwicklungsdaten), 1024×600 PNG', frameAvgKb: Math.round(avg / 1024), fps: 1, runs: [] };
for (const [min, kill] of [[10, 0], [30, 0], [60, 0], [60, 1800]]) {
  const dir = mkdtempSync(join(tmpdir(), `pai-recperf-${min}-`));
  try {
    const n = min * 60;
    const w = await child(WRITE(kill), [dir, String(n), JSON.stringify(files)]);
    const wl = JSON.parse(w.out.trim().split('\n').pop());
    const r = JSON.parse((await child(READ, [dir, wl.id])).out.trim().split('\n').pop());
    const run = { minutes: min, frames: n, killedAt: kill || null, writer: wl, reader: r };
    res.runs.push(run);
    process.stderr.write(`${min} min${kill ? ' (Abbruch bei der Hälfte)' : ''}: ${JSON.stringify(run)}\n`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
res.passed = res.runs.every((r) => r.reader.verify.ok && (r.killedAt ? r.reader.recover.status === 'wiederhergestellt' && r.reader.read.frames >= r.killedAt : r.reader.read.frames === r.frames));
writeFileSync(out, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ passed: res.passed, runs: res.runs.map((r) => ({ min: r.minutes, kill: r.killedAt, mb: r.writer.fileBytes ? Math.round(r.writer.fileBytes / 1048576) : null, wP95: r.writer.write && r.writer.write.p95, wRss: r.writer.peakRssMb, rP95: r.reader.read.p95, rRss: r.reader.peakRssMb, frames: r.reader.read.frames })) }));
