// Sicherung des Entwicklungsstands (Auftrag 0.6.0, AP1) – Testgerüst, nicht Teil der Anwendung.
// Erstellen:  node tools/sicherung.mjs erstellen <Inhalt> [Zielwurzel]
//   ⇒ <Zielwurzel>/Sicherung_PAI_<Datum>_<Inhalt>/ mit git-Bündel (gesamte Historie des Zweigs), Prüfsummenliste aller versionierten
//     Dateien, Kennungen (Programm, Engine, Konfiguration, Modelle, Formate), test6-Prüfsummen und – falls vorhanden – den gebauten
//     Paketen samt SHA-256. Das Manifest wird zusätzlich nach docs/sicherungen/ geschrieben (versioniert, ohne Binärdaten).
// Prüfen:     node tools/sicherung.mjs pruefen <Sicherungsordner>
//   ⇒ klont das Bündel in einen leeren temporären Ordner, prüft jede Datei gegen die Prüfsummenliste, die test6-Blöcke gegen
//     MANIFEST.json und die Paket-Prüfsummen. Verändert keine bestehenden Daten.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (args, cwd = ROOT) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

function erstellen(inhalt, zielwurzel = join(ROOT, '..', 'Sicherungen')) {
  if (!/^[A-Za-z0-9.-]{1,60}$/.test(inhalt || '')) throw new Error('Inhalt: 1–60 Zeichen aus A–Z, a–z, 0–9, Punkt, Bindestrich');
  if (git(['status', '--porcelain'])) throw new Error('Arbeitsbaum nicht sauber – erst committen');
  const datum = new Date().toISOString().slice(0, 10);
  const name = `Sicherung_PAI_${datum}_${inhalt}`;
  const dir = join(zielwurzel, name);
  if (existsSync(dir)) throw new Error(`${dir} existiert bereits (wird nie überschrieben)`);
  mkdirSync(dir, { recursive: true });
  const commit = git(['rev-parse', 'HEAD']), branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  git(['bundle', 'create', join(dir, 'repository.bundle'), branch]);
  const files = git(['ls-files', '-z']).split('\0').filter(Boolean);
  const dateien = Object.fromEntries(files.map((f) => [f, sha(join(ROOT, f))]));
  const versionSrc = readFileSync(join(ROOT, 'src/core/version.js'), 'utf8');
  const engineSrc = readFileSync(join(ROOT, 'src/strategy/engine.js'), 'utf8');
  const kennungen = {
    programm: versionSrc.match(/VERSION = '([^']+)'/)?.[1],
    formate: versionSrc.match(/SCHEMA = \{([^}]+)\}/)?.[1].replace(/\s+/g, ' ').trim(),
    engine: engineSrc.match(/ENGINE_VERSION = '([^']+)'/)?.[1],
    modellregister: JSON.parse(readFileSync(join(ROOT, 'models/registry.json'), 'utf8')),
  };
  const pakete = {};
  const dist = join(ROOT, 'dist/desktop');
  if (existsSync(dist)) for (const f of readdirSync(dist).filter((x) => x.endsWith('.zip'))) {
    copyFileSync(join(dist, f), join(dir, f));
    const build = join(dist, f.replace(/\.zip$/, ''), 'BUILD.json');
    pakete[f] = { sha256: sha(join(dir, f)), build: existsSync(build) ? JSON.parse(readFileSync(build, 'utf8')) : null };
  }
  const manifest = {
    format: 'pai.sicherung/1', name, erstellt: new Date().toISOString(), zweig: branch, commit, tree: git(['rev-parse', 'HEAD^{tree}']),
    bundle: { datei: 'repository.bundle', sha256: sha(join(dir, 'repository.bundle')) }, kennungen,
    test6: { manifest: 'tools/test6/MANIFEST.json', auswertung: 'tests/results/v05/test6/auswertung.json' },
    pakete, dateien: { anzahl: files.length, sha256: dateien },
    wiederherstellung: [
      `git clone ${name}/repository.bundle PAI && cd PAI && git checkout ${commit}`,
      'npm ci  (nur devDependencies; Laufzeit ohne npm-Pakete außer tesseract.js im Paket)',
      `node tools/sicherung.mjs pruefen <Pfad zu ${name}>`,
      'Durabler Ort des Codes: Commit im Fernzweig (Historie wird nie umgeschrieben); Pakete zusätzlich beim Nutzer.',
    ],
  };
  writeFileSync(join(dir, 'MANIFEST.json'), JSON.stringify(manifest, null, 1));
  mkdirSync(join(ROOT, 'docs/sicherungen'), { recursive: true });
  writeFileSync(join(ROOT, 'docs/sicherungen', `${name}.json`), JSON.stringify(manifest, null, 1));
  console.log(JSON.stringify({ ordner: dir, commit, dateien: files.length, pakete: Object.keys(pakete), bundle: manifest.bundle.sha256 }));
}

function pruefen(dir) {
  const m = JSON.parse(readFileSync(join(dir, 'MANIFEST.json'), 'utf8'));
  const fehler = [];
  if (sha(join(dir, m.bundle.datei)) !== m.bundle.sha256) fehler.push('Bündel-Prüfsumme');
  const tmp = mkdtempSync(join(tmpdir(), 'pai-wiederherstellung-'));
  const repo = join(tmp, 'PAI');
  try {
    execFileSync('git', ['clone', '-q', join(dir, m.bundle.datei), repo]);
    git(['checkout', '-q', m.commit], repo);
    if (git(['rev-parse', 'HEAD^{tree}'], repo) !== m.tree) fehler.push('Tree-Kennung');
    let ok = 0;
    for (const [f, h] of Object.entries(m.dateien.sha256)) { if (sha(join(repo, f)) === h) ok++; else fehler.push(`Datei ${f}`); }
    const t6 = JSON.parse(readFileSync(join(repo, m.test6.manifest), 'utf8'));
    let blocks = 0;
    for (const [f, h] of Object.entries(t6.blocksSecured)) {
      const p = join(repo, 'tests/results/v05/test6/blocks', f);
      if (existsSync(p) && sha(p) === h) blocks++; else fehler.push(`test6-Block ${f}`);
    }
    const ausw = JSON.parse(readFileSync(join(repo, m.test6.auswertung), 'utf8'));
    for (const [f, p] of Object.entries(m.pakete)) if (existsSync(join(dir, f)) && sha(join(dir, f)) !== p.sha256) fehler.push(`Paket ${f}`);
    console.log(JSON.stringify({ sicherung: basename(dir), commit: m.commit, dateienOk: `${ok}/${m.dateien.anzahl}`, test6BloeckeOk: `${blocks}/${Object.keys(t6.blocksSecured).length}`, test6Entscheidung: ausw.decision, pakete: Object.keys(m.pakete).length, fehler: fehler.slice(0, 10), bestanden: fehler.length === 0 }));
    process.exitCode = fehler.length ? 1 : 0;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'erstellen') erstellen(a, b);
else if (cmd === 'pruefen') pruefen(a);
else { console.error('Aufruf: node tools/sicherung.mjs erstellen <Inhalt> [Zielwurzel] | pruefen <Ordner>'); process.exitCode = 2; }
