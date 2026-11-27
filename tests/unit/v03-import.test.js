// 0.3.0, Arbeitspaket 10 – Importarchitektur für historische, zur Analyse berechtigte Handdaten (src/memory/import-history.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { handsToJsonl, gzipText } from '../../src/data/jsonl.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { importHistory, IMPORT_FORMAT } from '../../src/memory/import-history.js';

const P = [...Array(6)].map((_, i) => ({ id: `hist${i}`, name: `Klarname${i}`, type: ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'][i] }));
const sim = generate({ seed: 'v03-import', players: P, hands: 300, fixedTable: P.map((p) => p.id), muckLoser: true }).hands;
const hands = sim.map(publicView);
const text = handsToJsonl(hands, { quelle: 'Test' });
const open = () => OpponentMemory.open(new MemoryBackend());

test('V3-I1 Ohne ausdrückliche Berechtigung kein Import', async () => {
  const m = await open();
  await assert.rejects(importHistory(m, text, {}), /berechtigte/);
  await assert.rejects(importHistory(m, text, { authorized: 'ja' }), /berechtigte/);
  assert.equal((await m.players()).length, 0);
});

test('V3-I2 Prüflauf schreibt nichts und meldet, was geschehen würde', async () => {
  const m = await open();
  await m.ingest(hands.slice(0, 100));
  const r = await importHistory(m, text, { authorized: true, dryRun: true, file: '/pfad/zu/verlauf.jsonl' });
  assert.equal(r.format, IMPORT_FORMAT);
  assert.equal(r.dryRun, true);
  assert.equal(r.valid, 300);
  assert.equal(r.alreadyStored, 100);
  assert.equal(r.added, 0);
  assert.equal(r.file, 'verlauf.jsonl', 'nur Dateiname, kein Pfad');
  const v = await m.verify();
  assert.equal(v.hands, 100);
  assert.ok(!(await m.b.getLog(50)).some((l) => l.kind === 'import'), 'Prüflauf ohne Protokolleintrag');
});

test('V3-I3 Herkunft: Prüfsumme der Datei, Dateiname und Zeitpunkt in den Händen, Protokolleintrag; gzip wird erkannt', async () => {
  const m = await open();
  const gz = await gzipText(text);
  const r = await importHistory(m, gz, { authorized: true, file: 'verlauf.jsonl.gz', now: 1767225600000, purpose: 'Test' });
  assert.equal(r.gzip, true);
  assert.equal(r.added, 300);
  assert.match(r.fileSha256, /^[0-9a-f]{64}$/);
  const h = (await m.handsOf('sim/hist0'))[0];
  assert.equal(h.source.file, 'verlauf.jsonl.gz');
  assert.equal(h.source.importedAt, 1767225600000);
  const log = (await m.b.getLog(50)).filter((l) => l.kind === 'import');
  assert.equal(log.length, 1);
  assert.equal(log[0].fileSha256, r.fileSha256);
  assert.equal(log[0].added, 300);
});

test('V3-I4 Dubletten und Konflikte: erneuter Import = Dubletten; geänderter Inhalt bei gleicher ID = Konflikt, nicht überschrieben', async () => {
  const m = await open();
  await importHistory(m, text, { authorized: true });
  const r2 = await importHistory(m, text, { authorized: true });
  assert.equal(r2.added, 0);
  assert.equal(r2.duplicates, 300);
  const changed = structuredClone(hands[3]); changed.ts += 1;
  const r3 = await importHistory(m, handsToJsonl([changed]), { authorized: true });
  assert.deepEqual(r3.conflicts, [changed.id]);
  assert.equal((await m.b.getHand(changed.id)).json.includes(`"ts":${hands[3].ts}`), true, 'Original bleibt');
});

test('V3-I5 Fehlerbehandlung: kaputte, zu lange, fremde Zeilen und Oracle werden einzeln gemeldet; gültige Zeilen trotzdem übernommen', async () => {
  const m = await open();
  const withOracle = { ...sim[10] }; // Simulator-Hand mit verdeckten Karten (oracle)
  const foreign = structuredClone(hands[11]); foreign.source.origin = 'fremde-plattform';
  const lines = [handsToJsonl(hands.slice(0, 5)).trim(), '{kaputt', 'x'.repeat(6000), JSON.stringify(withOracle), JSON.stringify(foreign), JSON.stringify(hands[12])].join('\n');
  const r = await importHistory(m, lines, { authorized: true, limits: { maxLineChars: 5000 } });
  assert.equal(r.added, 6);
  const msgs = r.errors.map((e) => e.error).join(' | ');
  assert.match(msgs, /JSON/);
  assert.match(msgs, /zu lang/);
  assert.match(msgs, /oracle/);
  assert.match(msgs, /nicht vorgesehen/);
  assert.equal(r.invalid, 4);
  assert.ok(r.warnings.some((w) => /Kopfzeile nennt 5/.test(w)));
  await assert.rejects(importHistory(m, text, { authorized: true, limits: { maxBytes: 100 } }), /zu groß/);
  await assert.rejects(importHistory(m, new Uint8Array([0xff, 0xfe, 0x00, 0xd8]), { authorized: true }), /nicht lesbar/);
});

test('V3-I6 Pseudonymisierung: keine Original-IDs, Namen oder Dateinamen im Speicher; Salz nur als Fingerabdruck im Bericht', async () => {
  const m = await open();
  const salt = 'geheimes-salz-0123456789';
  const r = await importHistory(m, text, { authorized: true, salt, file: 'verlauf-klarname.jsonl' });
  assert.equal(r.added, 300);
  assert.equal(r.file, null);
  assert.match(r.pseudonymized.saltFingerprint, /^[0-9a-f]{12}$/);
  assert.ok(!JSON.stringify(r).includes(salt));
  const keys = (await m.players()).map((p) => p.key);
  assert.equal(keys.length, 6);
  assert.ok(keys.every((k) => /^sim\/p[0-9a-f]{16}$/.test(k)), keys.join(','));
  const dump = JSON.stringify(await m.handsOf(keys[0])) + JSON.stringify(await m.b.getLog(50));
  for (const p of P) { assert.ok(!dump.includes(p.id), p.id); assert.ok(!dump.includes(p.name), p.name); }
  assert.ok(!dump.includes('verlauf-klarname'));
});
