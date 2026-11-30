// Arbeitspaket 4 (0.4.0): Der validierte Rückfall ohne ML wird tatsächlich verwendet – nicht nur gemeldet –, wenn das ML-Modell
// fehlt, beschädigt oder nicht kompatibel ist. Prüft die ganze Kette Register → ML-Brücke → Coach (computeDecision) mit echten Dateien.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, readFileSync, writeFileSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as CFG from '../../src/strategy/config.js';
import { createMlFold } from '../../src/strategy/ml-bridge.js';
import { computeDecision } from '../../src/coach/compute.js';

// Register des konfigurierten Modells (0.4.0: models/ref-0.2.0 für ensemble-v8 aus 0.2.0)
const MODELS = fileURLToPath(new URL(`../../models/${CFG.STANDARD.mlRegistry ? `${CFG.STANDARD.mlRegistry}/` : ''}`, import.meta.url));
const ev = JSON.parse(readFileSync(new URL('../fixtures/pt-events.json', import.meta.url), 'utf8')).decisions[0].event;
const active = JSON.parse(readFileSync(join(MODELS, 'registry.json'), 'utf8')).active;
const activeFile = JSON.parse(readFileSync(join(MODELS, 'registry.json'), 'utf8')).entries.find((e) => e.id === active).file;

function copyRegistry() {
  const d = mkdtempSync(join(tmpdir(), 'pai-noml-'));
  const reg = JSON.parse(readFileSync(join(MODELS, 'registry.json'), 'utf8'));
  copyFileSync(join(MODELS, 'registry.json'), join(d, 'registry.json'));
  for (const e of reg.entries) if (e.file) try { copyFileSync(join(MODELS, e.file), join(d, e.file)); } catch { /* nicht jede Version hat eine Datei */ }
  return d;
}
const decide = (ml) => computeDecision(ev, { ns: 'pokertrainer', ml, samples: 300, seed: 'noml' }).result;
const best = (r) => r.recommendation ? r.recommendation.label || r.recommendation.type : JSON.stringify(r.options.map((o) => o.label));

test('V4-N1 Konfiguration: Rückfall ohne ML ist validiert, ohne ML-Modell und sonst gleich dem Standard', () => {
  assert.equal(CFG.FALLBACK.ml, false); assert.equal(CFG.FALLBACK.mlModel, null);
  assert.ok(CFG.FALLBACK.validated && !/schwächer/.test(CFG.FALLBACK.validated), CFG.FALLBACK.validated);
  assert.equal(CFG.configFor(false), CFG.FALLBACK);
  assert.equal(CFG.configFor(true), CFG.STANDARD.ml ? CFG.STANDARD : CFG.FALLBACK);
});

test('V4-N2 Modell fehlt, beschädigt, ungültig, inkompatibel oder Register fehlt ⇒ Coach entscheidet mit FALLBACK (wie ganz ohne ML)', async () => {
  const ref = decide(null);
  assert.equal(ref.config.strategy, CFG.FALLBACK.id);
  assert.equal(ref.config.fallback, true);
  const cases = {
    intakt: () => {},
    'Modell fehlt': (d) => unlinkSync(join(d, activeFile)),
    'Modell beschädigt (Prüfsumme)': (d) => { const j = JSON.parse(readFileSync(join(d, activeFile), 'utf8')); j.__x = 1; writeFileSync(join(d, activeFile), JSON.stringify(j)); },
    'kein gültiges JSON': (d) => writeFileSync(join(d, activeFile), '{ abgeschnitten'),
    'inkompatibel: andere aktive Version': (d) => { const r = JSON.parse(readFileSync(join(d, 'registry.json'), 'utf8')); const other = r.entries.find((e) => e.id !== active && e.file && e.kind === 'bayes'); r.active = other ? other.id : 'unbekannt-v0'; writeFileSync(join(d, 'registry.json'), JSON.stringify(r)); },
    'Register fehlt': (d) => unlinkSync(join(d, 'registry.json')),
  };
  // Hauptregister models/ (aktiv gbm-v6): kompatibles, aber nicht konfiguriertes Modell ⇒ ebenfalls Rückfall
  { const ml = await createMlFold({}); const r = decide(ml); assert.equal(ml.source, 'active'); assert.equal(r.config.strategy, CFG.STANDARD.mlModel === ml.version ? CFG.STANDARD.id : CFG.FALLBACK.id); }
  { const ml = await createMlFold({ subdir: CFG.STANDARD.mlRegistry }); assert.equal(decide(ml).config.strategy, CFG.STANDARD.id); }
  for (const [name, damage] of Object.entries(cases)) {
    const d = copyRegistry();
    try {
      damage(d);
      const ml = await createMlFold({ registryDir: d });
      const r = decide(ml);
      if (name === 'intakt') {
        assert.equal(ml.source, 'active'); assert.equal(ml.version, CFG.STANDARD.mlModel); assert.equal(ml.checksum, CFG.STANDARD.mlChecksum);
        assert.equal(r.config.fallback, false, name); assert.equal(r.config.mlModel, CFG.STANDARD.mlModel);
        continue;
      }
      assert.equal(r.config.strategy, CFG.FALLBACK.id, name);
      assert.equal(r.config.fallback, true, name);
      assert.equal(r.config.mlModel, null, name);
      // tatsächlich verwendet: gleiche Optionen und gleiche Empfehlung wie ganz ohne ML
      assert.equal(best(r), best(ref), name);
      assert.deepEqual(r.options.map((o) => [o.label, o.ev]), ref.options.map((o) => [o.label, o.ev]), name);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }
});
