// Messwerkzeug Textprotokoll (seit 0.6.0 mit den Produktmodulen; ursprünglich Machbarkeitsnachweis 0.5.1, Entwicklungsdaten R5/R6 – beide als Bewertungsaufnahmen verbraucht): Liest das sichtbare Textprotokoll
// des Trainers (PokerTH: Fenster „Log“ unten rechts) per OCR aus abgeschlossenen Aufzeichnungen und vergleicht mit dem Protokoll (.pdb).
// OCR: tesseract.js (Apache-2.0) aus einem lokalen Ordner (TESS_DIR), kein Netz, nicht im Paket.
// Aufruf: TESS_DIR=<ordner mit node_modules/tesseract.js> node tools/ocr/machbarkeit-log.mjs <aufzeichnung> [jedes-n-te-bild=1] [max-bilder]
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { decodePng } from '../../tests/vision/png.js';
import { prepLog, toBmp, OCR_PARAMS, readLogLines } from '../../src/vision/ocr-log.js';

const dir = process.argv[2], step = Number(process.argv[3] || 1), maxN = Number(process.argv[4] || Infinity);
const require = createRequire(join(process.env.TESS_DIR, 'x.js'));
const Tesseract = require('tesseract.js'), eng = require('@tesseract.js-data/eng');
// 0.6.0 (AP7, Befund B3): dieselben Produktmodule wie die Anwendung – Protokollbereich aus dem festen Layoutprofil, Grammatik aus dem
// PokerTH-Adapter, Zusammenführung und Handtrennung aus src/vision/textlog.js. Keine eigene, günstigere Grammatik oder Ausrichtung.
import { mergeWindows, segmentHands, registerGrammar, parseLine } from '../../src/vision/textlog.js';
import { GRAMMAR } from '../../src/data/adapters/pokerth-textlog.js';
import { validateLayout } from '../../src/vision/layout.js';
const PROFILE = process.env.PROFILE || new URL('../../tests/fixtures/pokerth/profil-pokerth-1.1.2.json', import.meta.url).pathname;
const RECT = validateLayout(JSON.parse(readFileSync(PROFILE, 'utf8'))).regions.log;
const G = registerGrammar(GRAMMAR);

const files = readdirSync(join(dir, 'frames')).filter((f) => f.endsWith('.png')).sort((a, b) => Number(a.slice(0, -4)) - Number(b.slice(0, -4))).filter((_, i) => i % step === 0).slice(0, maxN);
// Prüfbefund M7: wie das Produkt nur Bilder mit passendem Layout lesen (Ergebnis der Bilderkennung aus FRAMES_DUMP)
if (process.env.FRAMES_DUMP) { const ok = new Set(JSON.parse(readFileSync(process.env.FRAMES_DUMP, 'utf8')).frames.filter((x) => x.res && x.res.layout === 'passend').map((x) => x.t)); for (let i = files.length - 1; i >= 0; i--) if (!ok.has(Number(files[i].slice(0, -4)))) files.splice(i, 1); }
const CACHE = process.env.OCR_CACHE;
let perFrame = [], t0 = Date.now();
if (CACHE && existsSync(CACHE)) perFrame = JSON.parse(readFileSync(CACHE, 'utf8')).filter((x) => files.includes(x.f));
else {
  const worker = await Tesseract.createWorker('eng', 1, { langPath: eng.langPath, gzip: true, cacheMethod: 'none' });
  await worker.setParameters(OCR_PARAMS);
  for (const f of files) {
    const img = decodePng(readFileSync(join(dir, 'frames', f)));
    perFrame.push({ f, lines: await readLogLines(worker, Buffer.from(toBmp(prepLog(img, RECT)))) });
  }
  await worker.terminate();
  if (CACHE) writeFileSync(CACHE, JSON.stringify(perFrame));
}
const ms = (Date.now() - t0) / files.length;

// Zusammenführung und Handtrennung wie im Produkt (jedes Bild, Zeitstempel = Dateiname)
const merged = mergeWindows(perFrame.map((x) => ({ frame: Number(x.f.slice(0, -4)), lines: x.lines })), { grammar: G });
const segs = segmentHands(merged, { grammar: G });
const seq = merged.lines.map((l) => l.text), gaps = merged.gaps.length;
// Referenz: Protokoll (.pdb), Aktionen je Hand in Reihenfolge
const ld = join(dir, 'home/.pokerth/log-files'), db = new DatabaseSync(join(ld, readdirSync(ld).find((x) => x.endsWith('.pdb'))), { readOnly: true });
// Prüfbefund M7: Zuordnung über die Handnummer nur bei genau einer Partie in der Referenz (sonst Abbruch statt Vermischung)
const games = db.prepare('select count(distinct UniqueGameID) as n from Hand').get().n;
if (games !== 1) { console.error(`Referenz enthält ${games} Partien – Zuordnung über die Handnummer nicht eindeutig`); process.exit(4); }
const names = Object.fromEntries(db.prepare('select Seat, Player from Player').all().map((r) => [r.Seat, r.Player]));
// Referenz in die neutralen Aktionsarten des Produkts übersetzt (put = gesetzte Chips bei Bet/Raise/All-in)
const MAP = { folds: 'fold', checks: 'check', calls: 'call', bets: 'put', 'is all in with': 'put', 'posts small blind': 'sb', 'posts big blind': 'bb' };
const truth = new Map();
for (const a of db.prepare('select * from Action order by HandID, ActionID').all()) {
  if (!MAP[a.Action]) continue;
  if (!truth.has(a.HandID)) truth.set(a.HandID, []);
  truth.get(a.HandID).push({ name: names[a.Player], type: MAP[a.Action], amount: a.Amount || undefined, street: a.BeRo });
}
// Auswertung: Aktionen je Hand aus den Produkt-Segmenten mit der Referenz vergleichen
const got = new Map(); const bad = [];
for (const sg of segs) got.set(sg.hand, sg.rows.filter((r) => ['sb', 'bb', 'fold', 'check', 'call', 'put'].includes(r.act)).map((r) => ({ name: r.name, type: r.act, amount: r.amount ?? undefined, street: r.street })));
const parsed = merged.lines.filter((l) => parseLine(l.text, G)).length, unparsed = merged.lines.length - parsed;
let exactHands = 0, actOk = 0, actGot = 0, actTruth = 0;
for (const [h, T] of truth) {
  const G = got.get(h) || [];
  actTruth += T.length; actGot += G.length;
  const key = (a) => `${a.name}|${a.type}|${a.amount ?? ''}|${a.street}`;
  const tk = T.map(key), gk = G.map(key);
  let ok = 0; const used = new Set();
  for (const g of gk) { const i = tk.findIndex((t, j) => t === g && !used.has(j)); if (i >= 0) { used.add(i); ok++; } else if (bad.length < 15) bad.push([h, g]); }
  actOk += ok;
  if (JSON.stringify(tk) === JSON.stringify(gk)) exactHands++;
  if (process.env.DBG && h === 1) console.error(tk, gk);
}
const out = { recording: dir, frames: files.length, gaps, msPerFrame: Math.round(ms), lines: seq.length, parsed, unparsed, hands: truth.size, handsSeen: got.size,
  exactHands, actionPrecision: actOk / actGot, actionCoverage: actOk / actTruth, actOk, actGot, actTruth, bad, unparsedExamples: seq.filter((l) => !parseLine(l, G)).slice(0, 15), productModules: ['src/vision/ocr-log.js', 'src/vision/textlog.js', 'src/data/adapters/pokerth-textlog.js'] };
console.log(JSON.stringify(out, null, 1));
if (process.argv[5]) writeFileSync(process.argv[5], JSON.stringify({ ...out, seq }, null, 1));
