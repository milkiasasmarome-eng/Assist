// Machbarkeitsnachweis der Kette (0.5.1) auf Entwicklungsaufnahmen (R5/R6, verbraucht): Textprotokoll per OCR (Zwischenspeicher aus
// tools/ocr/machbarkeit-log.mjs) + Stacks/Board/Dealer-Marke aus der Bildauswertung (tools/pokerth/evaluate-r5.mjs --dump-frames)
// → src/vision/textlog.js → Regelprüfung → SQLite → Gegnerprofil. Referenz: PokerTH-Protokoll (.pdb) über den Import-Adapter.
// Aufruf: node tools/ocr/machbarkeit-kette.mjs <aufzeichnung> <ocr-cache.json> <frames-dump.json> [ausgabe.json]
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { handsFromTextlog } from '../../src/vision/textlog-run.js';
import { readPokerThLog } from '../../src/data/adapters/pokerth-reader.js';
import { fromPokerThLog } from '../../src/data/adapters/pokerth-log.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { sourceNs } from '../../src/vision/to-memory.js';
import { POKERTH_NS } from '../../src/data/adapters/pokerth-log.js';
// 0.6.0: Grammatik aus dem Adapter, eigener Platz aus dem festen Profil, stabile Spielerkennungen – wie in der Anwendung
import { GRAMMAR } from '../../src/data/adapters/pokerth-textlog.js';
import { playerIdFor } from '../../src/data/identity.js';
import { validateLayout } from '../../src/vision/layout.js';
const PROFILE = process.env.PROFILE || new URL('../../tests/fixtures/pokerth/profil-pokerth-1.1.2.json', import.meta.url).pathname;
const HERO = validateLayout(JSON.parse(readFileSync(PROFILE, 'utf8'))).heroSeat ?? null;

const [dir, cacheFile, dumpFile, outFile] = process.argv.slice(2);
const ocr = JSON.parse(readFileSync(cacheFile, 'utf8'));
const dump = JSON.parse(readFileSync(dumpFile, 'utf8'));
const tOf = (f) => Number(f.slice(0, -4));
const perFrame = ocr.map((x) => ({ frame: tOf(x.f), lines: x.lines }));
const byT = new Map(dump.frames.map((f) => [f.t, f.res]));
const frames = perFrame.map((p) => ({ t: p.frame, lines: p.lines, res: byT.get(p.frame) || null })).filter((f) => f.res);
const run = handsFromTextlog(frames, { trainer: 'PokerTH 1.1.2', recording: 'r-machbarkeit', grammar: GRAMMAR, heroSeat: HERO, skipHand: (h) => h <= dump.calibratedThrough });
const { accepted, rejected } = run;
const ref = (() => {
  const ld = join(dir, 'home/.pokerth/log-files'); const rows = readPokerThLog(new Uint8Array(readFileSync(join(ld, readdirSync(ld).find((x) => x.endsWith('.pdb'))))));
  if (new Set(rows.hands.map((h) => h.UniqueGameID)).size !== 1) { console.error('Referenz enthält mehrere Partien – Zuordnung über die Handnummer nicht eindeutig'); process.exit(4); }
  const r = fromPokerThLog(rows, { fileSha256: rows.fileSha256 });
  return { rows, byHand: new Map(r.accepted.map((h) => [h.source.hand, h])) };
})();
let correct = 0, wrong = 0; const wrongEx = [];
const sig = (h) => JSON.stringify({ seats: h.seats.map((s) => [s.seat, s.name, s.stack]), button: h.button, actions: h.actions, board: h.board, collected: h.result.collected });
for (const h of accepted) { const T = ref.byHand.get(h.source.hand); if (T && sig(T) === sig(h)) correct++; else { wrong++; if (wrongEx.length < 5) wrongEx.push({ hand: h.source.hand, ref: T ? JSON.parse(sig(T)) : null, got: JSON.parse(sig(h)) }); } }
const merged = { lines: { length: run.lines }, gaps: { length: run.gaps } }, segs = { length: run.handsInLog };
const evalHands = ref.rows.hands.filter((h) => h.HandID > dump.calibratedThrough).length;
// Gedächtnis: SQLite, Neustart, Dubletten; Profil gegen Referenzprofil aus dem Protokoll (gleiche Hände)
const file = join(mkdtempSync(join(tmpdir(), 'pai-kette-')), 'g.sqlite');
let m = await OpponentMemory.open(new SqliteBackend(file)); const a1 = await m.ingest(accepted); await m.close();
m = await OpponentMemory.open(new SqliteBackend(file)); const a2 = await m.ingest(accepted);
// Gegnerprofil (SQLite, aus den übernommenen Händen) gegen Referenzprofil aus denselben Händen des PokerTH-Protokolls
const refMem = await OpponentMemory.open(new MemoryBackend());
await refMem.ingest(accepted.map((h) => ref.byHand.get(h.source.hand)).filter(Boolean));
const STATS = ['vpip', 'pfr', 'threeBet', 'cbetFlop', 'foldToCbetFlop', 'wtsd', 'af'];
const profileCmp = [];
for (const name of [...new Set(accepted.flatMap((h) => h.seats.map((x) => x.name)))]) {
  const k = playerIdFor(name);
  const p = await m.profile(`${sourceNs('PokerTH 1.1.2')}/${k}`), q = await refMem.profile(`${POKERTH_NS}/${k}`);
  const same = !!p && !!q && p.hands === q.hands && STATS.every((st) => JSON.stringify([p.stats[st]?.x, p.stats[st]?.n]) === JSON.stringify([q.stats[st]?.x, q.stats[st]?.n]));
  profileCmp.push({ name, hands: p?.hands ?? 0, same, vpip: p ? [p.stats.vpip.x, p.stats.vpip.n] : null, pfr: p ? [p.stats.pfr.x, p.stats.pfr.n] : null });
}
// R8-DUP: reguläres Protokoll derselben Partie ins selbe Gedächtnis ⇒ Bildhände als Dubletten aus anderer Quelle, Profile unverändert
const vis = async () => JSON.stringify((await m.players()).filter((p) => p.key.startsWith('visuell-')));
const visBefore = await vis();
const dupRun = await m.ingest([...ref.byHand.values()]);
const overlap = accepted.filter((h) => ref.byHand.has(h.source.hand)).length;
const dup = { refHands: ref.byHand.size, crossDuplicates: dupRun.crossDuplicates.length, overlap, review: dupRun.review.length, profilesUnchanged: (await vis()) === visBefore, passed: dupRun.crossDuplicates.length === overlap && (await vis()) === visBefore };
const reasons = new Map(); for (const x of rejected) for (const q of x.reasons) reasons.set(q.replace(/\d+/g, '#'), (reasons.get(q.replace(/\d+/g, '#')) || 0) + 1);
const out = {
  recording: dir, lines: merged.lines.length, gaps: merged.gaps.length, handsInLog: segs.length, evaluatedHands: evalHands,
  accepted: accepted.length, correct, wrong, acceptRate: accepted.length / evalHands, profiles: profileCmp, profilesEqual: profileCmp.every((x) => x.same), ingest: { added: a1.added, reingestAdded: a2.added, duplicates: a2.duplicates }, dup,
  perHand: rejected.slice(0, 12).map((x) => `${x.hand}: ${x.reasons.join("; ")}`),
  topReasons: [...reasons].sort((x, y) => y[1] - x[1]).slice(0, 8), wrongEx,
};
await m.close();
console.log(JSON.stringify(out, null, 1));
if (outFile) writeFileSync(outFile, JSON.stringify(out, null, 1));
