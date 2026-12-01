// Zusätzlicher Reporter für node:test: Ergebnis je Testdatei (für die Moduldokumentation, Arbeitspaket 14).
// Aufruf zusammen mit dem üblichen Reporter (gleicher Lauf, keine zweite Ausführung):
//   node --no-warnings --test --test-reporter=spec --test-reporter-destination=stdout \
//     --test-reporter=./tools/test-files-reporter.mjs --test-reporter-destination=tests/results/unit-files.json tests/unit/*.test.js
// Ausgabe: JSON {date, files: {"tests/unit/x.test.js": {pass, fail, skipped, tests: [{name, ok, ms}]}}, total: {pass, fail}}.
import { relative } from 'node:path';

export default async function* reporter(source) {
  const files = {};
  const root = process.cwd();
  for await (const ev of source) {
    if (ev.type !== 'test:pass' && ev.type !== 'test:fail') continue;
    const d = ev.data;
    if (!d.file || d.nesting !== 0 || (d.details && d.details.type === 'suite')) continue;
    const f = relative(root, d.file);
    const e = files[f] || (files[f] = { pass: 0, fail: 0, skipped: 0, tests: [] });
    const ok = ev.type === 'test:pass';
    if (d.skip || d.todo) e.skipped++;
    else if (ok) e.pass++; else e.fail++;
    e.tests.push({ name: d.name, ok, ms: Math.round((d.details && d.details.duration_ms) || 0) });
  }
  const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
  const total = Object.values(sorted).reduce((a, x) => ({ pass: a.pass + x.pass, fail: a.fail + x.fail }), { pass: 0, fail: 0 });
  yield `${JSON.stringify({ date: new Date().toISOString(), tool: 'tools/test-files-reporter.mjs', total, files: sorted }, null, 1)}\n`;
}
