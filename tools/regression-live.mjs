// Regression des Live-Pfads (0.6.0, Prüfbefund G9): Gegnergedächtnis (OpponentMemory aus einer PokerTrainer-Sicherung) → Profile →
// Coach-Berechnung (computeDecision) für feste Entscheidungsereignisse, mit festem Seed. Läuft gegen einen beliebigen Arbeitsbaum, damit
// 0.5.1 (Sicherung/Commit 0f87a70) und 0.6.0 verglichen werden können. Ausgabe: Ergebnis je Entscheidung und SHA-256 der Liste.
// Aufruf: node tools/regression-live.mjs <baum> <ausgabe.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const [tree, out] = process.argv.slice(2);
const imp = (p) => import(pathToFileURL(join(tree, p)).href);
const { OpponentMemory } = await imp('src/memory/memory.js');
const { MemoryBackend } = await imp('src/memory/backends/memory.js');
const { fromPokerTrainerBackup } = await imp('src/data/adapters/pokertrainer.js');
const C = await imp('src/coach/compute.js');
const backup = JSON.parse(readFileSync(join(tree, 'tests/fixtures/pokertrainer-sicherung.json'), 'utf8'));
const m = await OpponentMemory.open(new MemoryBackend());
let ing = await m.ingest(fromPokerTrainerBackup(backup, { file: 'fixture', importedAt: 0 }).hands);
const events = JSON.parse(readFileSync(join(tree, 'tests/fixtures/pt-events.json'), 'utf8')).decisions.map((d) => d.event).slice(0, 40);
// Profile für genau die Gegner der Ereignisse: simulierte Hände (fester Seed) mit deren Kennungen im Namensraum des Trainers
const { generate } = await imp('src/sim/generate.js');
const { publicView } = await imp('src/data/hand.js');
const opp = [...new Set(events.flatMap((e) => e.seats.map((x) => x.id)).filter((x) => x !== 'hero'))];
const T = ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'];
for (let g = 0; g < opp.length; g += 5) {
  const P = [{ id: 'hero', type: 'tag' }, ...opp.slice(g, g + 5).map((id, i) => ({ id, type: T[(g + i) % 6] }))];
  const hs = generate({ seed: `live-${g}`, players: P, hands: 300, fixedTable: P.map((x) => x.id) }).hands.map(publicView).map((h) => ({ ...h, id: `pokertrainer:sim-${g}-${h.source.handId}`, source: { ...h.source, ns: 'pokertrainer', handId: `sim-${g}-${h.source.handId}` } }));
  ing.added += (await m.ingest(hs)).added;
}
const rows = [];
for (const ev of events) {
  const profiles = {};
  for (const k of C.opponentKeys(ev, 'pokertrainer')) { const p = await m.rawProfile(k); if (p) profiles[k] = p; }
  const r = C.computeDecision(ev, { ns: 'pokertrainer', profiles, samples: 400, mode: 'robust' }).result;
  rows.push({ id: ev.decisionId, profiles: Object.keys(profiles).length, best: r.best.label, ev: r.options.map((o) => [o.type, o.to ?? null, Math.round(o.ev * 1000) / 1000]) });
}
const sha = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
writeFileSync(out, JSON.stringify({ tree, added: ing.added, decisions: rows.length, withProfiles: rows.filter((x) => x.profiles > 0).length, sha256: sha, rows }, null, 1));
console.log(JSON.stringify({ added: ing.added, decisions: rows.length, withProfiles: rows.filter((x) => x.profiles > 0).length, sha256: sha }));
