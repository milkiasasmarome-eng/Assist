// Bilder einer PokerTH-Aufnahme (frames/<ms>.png) als abgeschlossene Aufzeichnung pai.aufzeichnung/1 (für Tests der Anwendung).
// Aufruf: node tools/pokerth/to-recording.mjs <aufzeichnung> <ausgabe.json> [von-ms] [bis-ms]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { newRecording, addFrame, finishRecording } from '../../src/vision/recording.js';

const [dir, out, from = '0', to = 'Infinity'] = process.argv.slice(2);
const files = readdirSync(join(dir, 'frames')).filter((f) => f.endsWith('.png')).map((f) => ({ f, t: Number(f.slice(0, -4)) }))
  .filter((x) => x.t >= Number(from) && x.t <= Number(to)).sort((a, b) => a.t - b.t);
const rec = newRecording({ trainer: 'PokerTH 1.1.2', source: 'datei', note: 'lokale Bot-Partie (Spielgeld), Testaufnahme' });
for (const { f, t } of files) addFrame(rec, t, `data:image/png;base64,${readFileSync(join(dir, 'frames', f)).toString('base64')}`);
await finishRecording(rec);
writeFileSync(out, JSON.stringify(rec));
console.log(JSON.stringify({ frames: rec.frames.length, checksum: rec.checksum }));
