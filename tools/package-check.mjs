// Vollständigkeitsprüfung des Desktop-Pakets (Modul 10/12): alle statisch und dynamisch geladenen Module der Oberfläche und des
// Workers, alle Modellgewichte der Register (weightsStored) und alle per fetch geladenen Daten müssen im Paketverzeichnis liegen.
// Aufruf: node tools/package-check.mjs <web-Verzeichnis>   (Ausgabe JSON, Exit 1 bei Fehlen)
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, normalize, relative } from 'node:path';

export function checkPackage(web) {
  const missing = [], seen = new Set();
  // ipc-server.js: vom Hauptprozess (desktop/main.cjs) dynamisch geladen (SQLite-Gedächtnis, 0.5.0)
  const queue = ['app/main.js', 'app/coach-worker.js', 'app/index.html', 'app/app.css', 'app/offline.html', 'app/offline.js', 'src/memory/backends/ipc-server.js', 'src/capture/rec-store.js', 'src/modes/authority.js', 'src/data/adapters/registry.js',
    // 0.6.0: vom Adapterverzeichnis dynamisch geladene Adapter (berechnete Adresse) ausdrücklich prüfen
    ...['pokertrainer.js', 'pokertrainer-events.js', 'pokerth-log.js', 'pokerth-textlog.js', 'pokerth-reader.js'].map((f) => `src/data/adapters/${f}`)];
  const isNodeOnly = (spec) => spec.startsWith('node:');
  while (queue.length) {
    const rel = normalize(queue.shift());
    if (seen.has(rel)) continue;
    seen.add(rel);
    const full = join(web, rel);
    if (!existsSync(full)) { missing.push(rel); continue; }
    if (!rel.endsWith('.js')) continue;
    const src = readFileSync(full, 'utf8');
    const specs = [...src.matchAll(/(?:import\s[^'"]*?from\s*|import\s*\(\s*|export\s[^'"]*?from\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);
    const urls = [...src.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g)].map((m) => m[1]);
    for (const s of [...specs, ...urls]) if (!isNodeOnly(s) && s.startsWith('.')) queue.push(join(dirname(rel), s));
  }
  // per fetch geladene Daten (relativ zu app/index.html bzw. zum Worker in app/)
  for (const f of ['models/registry.json', 'app/data/vergleich.json', 'tests/fixtures/pt-events.json']) if (!existsSync(join(web, f))) missing.push(f);
  // Modellgewichte aller Register
  const models = [];
  for (const reg of ['models/registry.json', 'models/ref-0.2.0/registry.json']) {
    const p = join(web, reg);
    if (!existsSync(p)) { missing.push(reg); continue; }
    const idx = JSON.parse(readFileSync(p, 'utf8'));
    for (const e of idx.entries || []) {
      if (e.weightsStored === false) continue;
      const f = join(dirname(reg), e.file || `${e.id}.json`);
      models.push(f);
      if (!existsSync(join(web, f))) missing.push(f);
    }
  }
  return { ok: missing.length === 0, modules: [...seen].filter((s) => s.endsWith('.js')).length, models, missing };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = checkPackage(process.argv[2]);
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}
