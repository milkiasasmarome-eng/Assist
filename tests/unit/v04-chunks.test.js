// 0.4.0: Tischblöcke im Messwerkzeug (--von N) und Zusammenführung (tools/merge-chunks-04.js) liefern exakt dasselbe Ergebnis wie ein
// durchgehender Lauf (jeder Tisch hat eigenen Seed, Helden und ML-Profile); Lücken und Überschneidungen werden abgewiesen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const node = (...a) => spawnSync(process.execPath, a, { encoding: 'utf8', env: { ...process.env, PAI_SAMPLES: '150' } });

test('V4-R1 Tischblöcke = durchgehender Lauf (Hand für Hand), Lücken und Überschneidungen ⇒ Abbruch', () => {
  const d = mkdtempSync(join(tmpdir(), 'pai-chunk-'));
  try {
    const v = 'x:v021-noml';
    assert.equal(node('tools/strategy-eval-03.js', 'dev03', '15', '3', v, join(d, 'full.json')).status, 0);
    assert.equal(node('tools/strategy-eval-03.js', 'dev03', '15', '2', v, join(d, 'a.json'), '--von', '0').status, 0);
    assert.equal(node('tools/strategy-eval-03.js', 'dev03', '15', '1', v, join(d, 'b.json'), '--von', '2').status, 0);
    const m = node('tools/merge-chunks-04.js', join(d, 'm.json'), join(d, 'b.json'), join(d, 'a.json'));
    assert.equal(m.status, 0, m.stderr);
    const r = (f) => JSON.parse(readFileSync(join(d, f), 'utf8'));
    assert.deepEqual(r('m.raw.json'), r('full.raw.json'));
    assert.deepEqual(r('m.json').perTable, r('full.json').perTable);
    assert.equal(r('m.json').technical.decisions, r('full.json').technical.decisions);
    assert.equal(r('m.json').tables, 3);
    // Lücke (Tisch 2 fehlt) und Überschneidung
    let x = node('tools/merge-chunks-04.js', join(d, 'x.json'), join(d, 'a.json'));
    assert.equal(x.status, 0); // ein Block allein ist lückenlos 0…1
    assert.equal(node('tools/strategy-eval-03.js', 'dev03', '15', '1', v, join(d, 'c.json'), '--von', '3').status, 0);
    x = node('tools/merge-chunks-04.js', join(d, 'x.json'), join(d, 'a.json'), join(d, 'c.json'));
    assert.equal(x.status, 2); assert.match(x.stderr, /lückenlos/);
    x = node('tools/merge-chunks-04.js', join(d, 'x.json'), join(d, 'a.json'), join(d, 'full.json'));
    assert.equal(x.status, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
