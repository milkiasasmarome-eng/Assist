// Handarchiv – Nachweis der Modularität (Modul 03): Ein Trainingsprogramm ist nur ein Datenordner (src/layouts/<ordner>/ mit
// profil.json und grammatik.json). Entfernt man ihn, laufen Kern, Archiv und Auswertung unverändert; es entsteht nur keine Umgebung
// mehr für dieses Programm (unbekanntes Layout ⇒ „Kalibrierung erforderlich“, keine Daten). Geprüft an einer Kopie des Programms,
// das Original bleibt unberührt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, rmSync, readdirSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('HA-M1 Trainerprofil entfernbar: Kern unverändert lauffähig, keine Umgebung, keine erfundenen Daten', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ha-ohne-trainer-'));
  cpSync(join(ROOT, 'src'), join(dir, 'src'), { recursive: true });
  cpSync(join(ROOT, 'package.json'), join(dir, 'package.json'));
  const before = readdirSync(join(dir, 'src', 'layouts')).filter((d) => existsSync(join(dir, 'src', 'layouts', d, 'profil.json')));
  assert.ok(before.includes('pokerth-1.1') && before.includes('pokertrainer-2.1'));
  // Kern-Dateien vor dem Entfernen (Prüfsummen) – sie dürfen sich durch das Entfernen nicht ändern
  const excl = before.map((d) => `-not -path './layouts/${d}/*'`).join(' ');
  const coreHash = () => execFileSync('sh', ['-c', `cd "${dir}/src" && find . -name '*.js' ${excl} | sort | xargs sha256sum`]).toString();
  const h0 = coreHash();
  const U = (p) => pathToFileURL(join(dir, p)).href;
  const { builtinProfileDirs } = await import(U('src/layouts/profiles.js'));
  // ein Trainer entfernt: der andere bleibt unverändert verfügbar
  rmSync(join(dir, 'src', 'layouts', 'pokertrainer-2.1'), { recursive: true });
  assert.deepEqual(builtinProfileDirs().map((p) => p.split(/[\\/]/).pop()), before.filter((d) => d !== 'pokertrainer-2.1'));
  // alle Trainer entfernt
  for (const d of before) rmSync(join(dir, 'src', 'layouts', d), { recursive: true, force: true });
  assert.equal(coreHash(), h0, 'Entfernen der Profilordner berührt keine Programmdatei');
  assert.deepEqual(builtinProfileDirs(), []);
  // alle Programmmodule laden ohne den Profilordner
  for (const m of ['src/pipeline/analyze.js', 'src/archive/archive.js', 'src/stats/profiles.js', 'src/review/retro.js', 'src/export/workbook.js', 'src/capture/rec-store.js']) await import(U(m));
  const { analyzeRecording } = await import(U('src/pipeline/analyze.js'));
  const img = { width: 320, height: 200, data: new Uint8ClampedArray(320 * 200 * 4).fill(120) };
  const r = await analyzeRecording({ recording: { id: 'z', chain: 'a'.repeat(64), created: null, times: [0, 500, 1000] }, getFrame: async () => img, environments: [], freigabe: [], ocrFactory: null });
  assert.equal(r.status, 'kalibrierung-erforderlich');
  assert.equal(r.contexts.length, 0);
  const { Archive } = await import(U('src/archive/archive.js'));
  const a = await Archive.open(join(dir, 'archiv.sqlite'));
  assert.equal(a.environments().length, 0);
  await a.close();
  // Wiederhinzufügen = Ordner zurückkopieren
  cpSync(join(ROOT, 'src', 'layouts', 'pokerth-1.1'), join(dir, 'src', 'layouts', 'pokerth-1.1'), { recursive: true });
  assert.equal(builtinProfileDirs(join(dir, 'src', 'layouts')).length, 1);
  rmSync(dir, { recursive: true, force: true });
});

test('HA-M2 Architekturprüfung (tools/deps.mjs): Kern ohne Trainernamen, Aufnahme ohne Analyse, keine ausgeschlossenen Module, kein Netz', () => {
  const out = execFileSync(process.execPath, [join(ROOT, 'tools', 'deps.mjs'), '--json'], { encoding: 'utf8' });
  const r = JSON.parse(out);
  assert.equal(r.ok, true, JSON.stringify(r.violations));
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).dependencies).sort(), Object.keys(r.dependencies).sort());
});
