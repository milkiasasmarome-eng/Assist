// Herkunftsnachweis der aus dem Ausgangsprojekt übernommenen Dateien (Ausgangscommit 6b85b8c, Zweig entwicklung/0.4.0).
// Aufruf: node tools/herkunft.mjs            → HERKUNFT.json neu schreiben (Quelle, Git-Blob-Kennung der Quelle, Zustand)
//         node tools/herkunft.mjs --pruefen  → prüft, dass jede Quelldatei im Ausgangscommit mit der verzeichneten Kennung existiert
// Benötigt das Git-Repository mit dem Ausgangscommit (git -C .. ). Ändert nichts am Ausgangsprojekt.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const AUSGANG = '6b85b8cba6c0acae34f9d738f0547935cf2db5f4';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
// Zuordnung Zielpfad → Quellpfad, wo sie nicht gleich sind
const MAP = (p) => p.startsWith('tests/sim/') ? p.replace('tests/sim/', 'src/sim/')
  : p.startsWith('tests/unit/bestand-') ? p.replace('tests/unit/bestand-', 'tests/unit/')
  : p === 'tests/fixtures/grammatik-code-pokerth.js' ? 'src/data/adapters/pokerth-textlog.js'
  : p === 'tests/reference/pokerth-log.js' ? 'src/data/adapters/pokerth-log.js'
  : p === 'tests/reference/pokerth-reader.js' ? 'src/data/adapters/pokerth-reader.js'
  : p === 'src/layouts/pokerth-1.1/profil.json' ? 'tests/fixtures/pokerth/profil-pokerth-1.1.2.json'
  : p === 'src/vision/png.js' ? 'tests/vision/png.js'
  : p;

// Dateien, die am selben Pfad wie im Ausgangsprojekt liegen, aber neu geschrieben wurden (nur einzelne Teile übernommen)
const NEU_GESCHRIEBEN = new Set(['app/index.html', 'app/app.css', 'desktop/main.cjs', 'desktop/preload.cjs']);
const tree = new Map(git('ls-tree', '-r', '--full-tree', AUSGANG).split('\n').map((l) => { const [meta, path] = l.split('\t'); return [path, meta.split(' ')[2]]; }));
if (process.argv.includes('--pruefen')) {
  const h = JSON.parse(readFileSync(join(root, 'HERKUNFT.json'), 'utf8'));
  let bad = 0;
  for (const e of h.dateien) if (tree.get(e.quelle) !== e.quellBlob) { console.error(`abweichend: ${e.quelle}`); bad++; }
  console.log(`${h.dateien.length} Einträge, ${bad} Abweichungen gegenüber ${AUSGANG.slice(0, 7)}`);
  process.exit(bad ? 1 : 0);
}
const files = git('ls-files', '--cached', '--others', '--exclude-standard', '--full-name', '.').split('\n').filter(Boolean)
  .map((p) => p.replace(/^handarchiv\//, ''));
const out = [];
for (const p of files) {
  const q = MAP(p);
  if (!tree.has(q)) continue; // neue Datei
  const now = existsSync(join(root, p)) ? git('hash-object', p) : null;
  out.push({ datei: p, quelle: q, quellBlob: tree.get(q), zustand: now === tree.get(q) ? 'unverändert' : NEU_GESCHRIEBEN.has(p) ? 'neu geschrieben' : 'angepasst' });
}
writeFileSync(join(root, 'HERKUNFT.json'), JSON.stringify({ format: 'pai.handarchiv.herkunft/1', ausgangscommit: AUSGANG, zweig: 'entwicklung/0.4.0',
  hinweis: 'Übernommene Dateien; „angepasst“ = im Handarchiv verändert, „neu geschrieben“ = gleicher Pfad, Inhalt neu (Gründe: docs/UEBERNAHME.md). Neue Dateien sind nicht aufgeführt.', dateien: out }, null, 1) + '\n');
console.log(`${out.length} Einträge: ${['unverändert', 'angepasst', 'neu geschrieben'].map((z) => `${out.filter((e) => e.zustand === z).length} ${z}`).join(', ')}`);
