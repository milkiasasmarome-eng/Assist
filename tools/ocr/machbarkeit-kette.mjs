// Machbarkeitsnachweis der Kette (0.5.1) auf Entwicklungsaufnahmen (R5/R6, verbraucht): Textprotokoll per OCR (Zwischenspeicher aus
// tools/ocr/machbarkeit-log.mjs) + Stacks/Board/Dealer-Marke aus der Bildauswertung (tools/pokerth/evaluate-r5.mjs --dump-frames)
// → src/vision/textlog.js → Regelprüfung → SQLite → Gegnerprofil. Referenz: PokerTH-Protokoll (.pdb) über den Import-Adapter.
// Aufruf: node tools/ocr/machbarkeit-kette.mjs <aufzeichnung> <ocr-cache.json> <frames-dump.json> [ausgabe.json]
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mergeWindows, segmentHands, handFromTextlog, endStacks } from '../../src/vision/textlog.js';
import { readPokerThLog } from '../../src/data/adapters/pokerth-reader.js';
import { fromPokerThLog } from '../../src/data/adapters/pokerth-log.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';

const [dir, cacheFile, dumpFile, outFile] = process.argv.slice(2);
const ocr = JSON.parse(readFileSync(cacheFile, 'utf8'));
const dump = JSON.parse(readFileSync(dumpFile, 'utf8'));
const tOf = (f) => Number(f.slice(0, -4));
const perFrame = ocr.map((x) => ({ frame: tOf(x.f), lines: x.lines }));
const merged = mergeWindows(perFrame);
const segs = segmentHands(merged);
const frames = dump.frames.sort((a, b) => a.t - b.t);
// Bildangaben je Hand: Startstacks aus dem letzten Bild vor dem Handkopf mit allen Stacks sicher (≤ 3 s davor), Button aus der
// Dealer-Marke desselben Bildes, Board = längstes sicheres Board zwischen Kopf und nächstem Kopf
function imageFacts(seg, next) {
  const before = frames.filter((f) => f.t < seg.startFrame && f.t >= seg.startFrame - 3000 && f.layout === 'passend');
  const at = before.length ? before[before.length - 1] : null;
  const during = frames.filter((f) => f.t >= seg.startFrame && (!next || f.t < next.startFrame) && f.layout === 'passend');
  // Board je Platz: häufigste sicher erkannte Karte über die Bilder der Hand (Plätze ohne sichere Karte bleiben offen)
  const board = [];
  for (let i = 0; i < 5; i++) { const c = new Map(); for (const f of during) { const x = f.board[i]; if (x && x !== '?') c.set(x, (c.get(x) || 0) + 1); } const best = [...c].sort((a, b) => b[1] - a[1])[0]; if (!best) break; board.push(best[0]); }
  const btnFrame = during.slice(0, 6).find((f) => f.button != null); // Marke rückt mit dem Handkopf weiter (Bild davor zeigt die Vorhand)
  return { stacks: at ? at.stacks.map((v) => (v == null ? 0 : v)) : Array(6).fill(-1), button: btnFrame ? btnFrame.button : null, board };
}
const ref = (() => {
  const ld = join(dir, 'home/.pokerth/log-files'); const rows = readPokerThLog(new Uint8Array(readFileSync(join(ld, readdirSync(ld).find((x) => x.endsWith('.pdb'))))));
  const r = fromPokerThLog(rows, { fileSha256: rows.fileSha256 });
  return { rows, byHand: new Map(r.accepted.map((h) => [h.source.hand, h])) };
})();
const accepted = [], rejected = [];
let correct = 0, wrong = 0; const wrongEx = [];
let carry = null, carryFor = null; const seatMap = new Map();
segs.forEach((seg, i) => {
  const calib = seg.hand <= dump.calibratedThrough; // Kalibrierungshände: nur Platzzuordnung/Fortschreibung lernen, nicht werten
  const img = imageFacts(seg, segs[i + 1]);
  const r = handFromTextlog(seg, img, { trainer: 'PokerTH 1.1.2', recording: 'r-machbarkeit', carry: carryFor === seg.hand ? carry : null, seatMap });
  if (r.seatMap) for (const [k, v] of r.seatMap) seatMap.set(k, v);
  if (!r.ok) { if (!calib) rejected.push({ hand: seg.hand, reasons: r.reasons }); carry = r.end || null; carryFor = r.end ? seg.hand + 1 : null; return; }
  carry = endStacks(r.hand); carryFor = seg.hand + 1;
  if (calib) return;
  accepted.push(r.hand); for (const [k, v] of r.seatMap) seatMap.set(k, v);
  const T = ref.byHand.get(seg.hand);
  const sig = (h) => JSON.stringify({ seats: h.seats.map((s) => [s.seat, s.name, s.stack]), button: h.button, actions: h.actions, board: h.board, collected: h.result.collected });
  if (T && sig(T) === sig(r.hand)) correct++; else { wrong++; if (wrongEx.length < 5) wrongEx.push({ hand: seg.hand, ref: T ? JSON.parse(sig(T)) : null, got: JSON.parse(sig(r.hand)) }); }
});
const evalHands = ref.rows.hands.filter((h) => h.HandID > dump.calibratedThrough).length;
// Gedächtnis: SQLite, Neustart, Dubletten; Profil gegen Referenzprofil aus dem Protokoll (gleiche Hände)
const file = join(mkdtempSync(join(tmpdir(), 'pai-kette-')), 'g.sqlite');
let m = await OpponentMemory.open(new SqliteBackend(file)); const a1 = await m.ingest(accepted); await m.close();
m = await OpponentMemory.open(new SqliteBackend(file)); const a2 = await m.ingest(accepted);
const reasons = new Map(); for (const x of rejected) for (const q of x.reasons) reasons.set(q.replace(/\d+/g, '#'), (reasons.get(q.replace(/\d+/g, '#')) || 0) + 1);
const out = {
  recording: dir, lines: merged.lines.length, gaps: merged.gaps.length, handsInLog: segs.length, evaluatedHands: evalHands,
  accepted: accepted.length, correct, wrong, acceptRate: accepted.length / evalHands, ingest: { added: a1.added, reingestAdded: a2.added, duplicates: a2.duplicates },
  perHand: rejected.slice(0, 12).map((x) => `${x.hand}: ${x.reasons.join("; ")}`),
  topReasons: [...reasons].sort((x, y) => y[1] - x[1]).slice(0, 8), wrongEx,
};
await m.close();
console.log(JSON.stringify(out, null, 1));
if (outFile) writeFileSync(outFile, JSON.stringify(out, null, 1));
