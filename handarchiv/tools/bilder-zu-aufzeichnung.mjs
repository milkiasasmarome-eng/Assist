// Entwicklungs- und Testwerkzeug: Bildfolge eines Ordners (frames/<ms>.png, z. B. aus einer Xvfb-Testaufnahme) als abgeschlossene
// Aufzeichnung pai.aufzeichnung/2 ablegen – dasselbe Format, das die Anwendung bei der Bildschirmaufnahme schreibt.
// Aufruf: node tools/bilder-zu-aufzeichnung.mjs <ordner-mit-frames> <aufzeichnungsordner> [trainer] [startzeit-iso]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RecordingStore } from '../src/capture/rec-store.js';

const [src, outDir, trainer = 'Testaufnahme', start = null] = process.argv.slice(2);
if (!src || !outDir) { console.error('Aufruf: node tools/bilder-zu-aufzeichnung.mjs <ordner-mit-frames> <aufzeichnungsordner> [trainer] [startzeit-iso]'); process.exit(2); }
const files = readdirSync(join(src, 'frames')).filter((f) => /^\d+\.png$/.test(f)).map((f) => ({ f, t: Number(f.slice(0, -4)) })).sort((a, b) => a.t - b.t);
const store = new RecordingStore(outDir);
const { id } = store.create({ trainer, source: 'datei' });
let n = 0;
for (const { f, t } of files) {
  const png = readFileSync(join(src, 'frames', f));
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  const r = store.append(id, { t, png, w, h });
  if (!r.ok) { console.error(`Bild ${f}: ${r.reason}`); if (r.stop) break; } else n++;
}
store.finish(id);
if (start) { // Startzeit der ursprünglichen Aufnahme übernehmen (für Zeitangaben und Dublettenprüfung)
  const db = new DatabaseSync(store.path(id)); db.prepare("UPDATE meta SET v = ? WHERE k = 'created'").run(JSON.stringify(new Date(start).toISOString())); db.close();
}
console.log(JSON.stringify({ id, frames: n, verify: store.verify(id) }));
