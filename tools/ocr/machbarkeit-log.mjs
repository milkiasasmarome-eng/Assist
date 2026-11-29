// Machbarkeitsnachweis (0.5.1, Entwicklungsdaten R5/R6 – beide als Bewertungsaufnahmen verbraucht): Liest das sichtbare Textprotokoll
// des Trainers (PokerTH: Fenster „Log“ unten rechts) per OCR aus abgeschlossenen Aufzeichnungen und vergleicht mit dem Protokoll (.pdb).
// OCR: tesseract.js (Apache-2.0) aus einem lokalen Ordner (TESS_DIR), kein Netz, nicht im Paket.
// Aufruf: TESS_DIR=<ordner mit node_modules/tesseract.js> node tools/ocr/machbarkeit-log.mjs <aufzeichnung> [jedes-n-te-bild=1] [max-bilder]
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { decodePng } from '../../tests/vision/png.js';

const dir = process.argv[2], step = Number(process.argv[3] || 1), maxN = Number(process.argv[4] || Infinity);
const require = createRequire(join(process.env.TESS_DIR, 'x.js'));
const Tesseract = require('tesseract.js'), eng = require('@tesseract.js-data/eng');
const RECT = { x: 768, y: 434, w: 236, h: 134 }, SCALE = 3;

// Vorverarbeitung: Helligkeit, invertiert (dunkle Schrift auf hell), 3-fach vergrößert (bilinear), als PNG-freies RGBA für tesseract
function prep(img) {
  const W = RECT.w * SCALE, H = RECT.h * SCALE, d = new Uint8ClampedArray(W * H * 4);
  // hellster Kanal: weiße und orange Schrift gleich hell, grüner Grund dunkel (max(R,G,B) ≈ 80)
  const lum = (x, y) => { const k = ((RECT.y + y) * img.width + RECT.x + x) * 4; return Math.max(img.data[k], img.data[k + 1], img.data[k + 2]); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = x / SCALE, fy = y / SCALE, x0 = Math.min(RECT.w - 2, Math.floor(fx)), y0 = Math.min(RECT.h - 2, Math.floor(fy)), ax = fx - x0, ay = fy - y0;
    const v = (1 - ay) * ((1 - ax) * lum(x0, y0) + ax * lum(x0 + 1, y0)) + ay * ((1 - ax) * lum(x0, y0 + 1) + ax * lum(x0 + 1, y0 + 1));
    const g = 255 - Math.max(0, Math.min(255, (v - 100) * 2.2)); const k = (y * W + x) * 4;
    d[k] = d[k + 1] = d[k + 2] = g; d[k + 3] = 255;
  }
  return { width: W, height: H, data: d };
}
// Minimaler BMP-Schreiber (tesseract.js liest BMP), vermeidet zusätzliche Abhängigkeiten
function bmp(im) {
  const rowLen = im.width * 3, pad = (4 - (rowLen % 4)) % 4, size = 54 + (rowLen + pad) * im.height, b = Buffer.alloc(size);
  b.write('BM'); b.writeUInt32LE(size, 2); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14); b.writeInt32LE(im.width, 18); b.writeInt32LE(-im.height, 22);
  b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28); b.writeUInt32LE((rowLen + pad) * im.height, 34);
  let o = 54; for (let y = 0; y < im.height; y++) { for (let x = 0; x < im.width; x++) { const k = (y * im.width + x) * 4; b[o++] = im.data[k + 2]; b[o++] = im.data[k + 1]; b[o++] = im.data[k]; } o += pad; }
  return b;
}

// Grammatik der Protokollzeilen (PokerTH 1.1.2); Namen: beliebiger Text vor dem Verb
const RX = [
  [/^## Game: (\d+) \| Hand: (\d+) ##$/, (m) => ({ kind: 'hand', hand: +m[2] })],
  [/^(.+?) posts small blind \(\$([\d,]+)\)$/, (m) => ({ kind: 'act', name: m[1], type: 'sb', amount: +m[2].replace(/,/g, '') })],
  [/^(.+?) posts big blind \(\$([\d,]+)\)$/, (m) => ({ kind: 'act', name: m[1], type: 'bb', amount: +m[2].replace(/,/g, '') })],
  [/^(.+?) (checks|folds)\.$/, (m) => ({ kind: 'act', name: m[1], type: m[2] === 'checks' ? 'check' : 'fold' })],
  [/^(.+?) (calls|bets) \$([\d,]+)\.$/, (m) => ({ kind: 'act', name: m[1], type: m[2] === 'calls' ? 'call' : 'bet', amount: +m[3].replace(/,/g, '') })],
  [/^(.+?) is all in with \$([\d,]+)\.$/, (m) => ({ kind: 'act', name: m[1], type: 'allin', amount: +m[2].replace(/,/g, '') })],
  [/^(?:[^A-Za-z#]|\b\w{1,2}\b)*\s*(Flop|Turn|Tur|Tun|Tum|River|Rive)\b[^$]*\[/, (m) => ({ kind: 'street', street: { F: 1, T: 2, R: 3 }[m[1][0]] })],
  [/^(.+?) wins \$([\d,]+)/, (m) => ({ kind: 'win', name: m[1], amount: +m[2].replace(/,/g, '') })],
  [/^(.+?) shows /, (m) => ({ kind: 'show', name: m[1] })],
];
const parse = (line) => { for (const [rx, f] of RX) { const m = line.match(rx); if (m) return f(m); } return null; };

const files = readdirSync(join(dir, 'frames')).filter((f) => f.endsWith('.png')).sort((a, b) => Number(a.slice(0, -4)) - Number(b.slice(0, -4))).filter((_, i) => i % step === 0).slice(0, maxN);
const CACHE = process.env.OCR_CACHE;
let perFrame = [], t0 = Date.now();
if (CACHE && existsSync(CACHE)) perFrame = JSON.parse(readFileSync(CACHE, 'utf8')).filter((x) => files.includes(x.f));
else {
  const worker = await Tesseract.createWorker('eng', 1, { langPath: eng.langPath, gzip: true, cacheMethod: 'none' });
  await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  for (const f of files) {
    const img = decodePng(readFileSync(join(dir, 'frames', f)));
    const { data } = await worker.recognize(bmp(prep(img)));
    perFrame.push({ f, lines: data.text.split('\n').map((l) => l.trim()).filter(Boolean) });
  }
  await worker.terminate();
  if (CACHE) writeFileSync(CACHE, JSON.stringify(perFrame));
}
const ms = (Date.now() - t0) / files.length;

// Zeilen über die Bilder zusammenführen: größte Überlappung Ende(bisher) ≈ Anfang(neu), Zeilen unscharf gleich (Editierabstand ≤ 20 %)
const lev = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
const canon = (l) => { const m = l.match(/^(?:[^A-Za-z#]|\b\w{1,2}\b)*\s*(Flop|Turn|Tur|Tun|Tum|River|Rive)\b/); return m ? `STRASSE:${m[1][0]}${m[1][1]}` : l.replace(/[^A-Za-z0-9$]/g, ''); };
const same = (a, b) => canon(a) === canon(b) || (!canon(a).startsWith('STRASSE') && !canon(b).startsWith('STRASSE') && lev(canon(a), canon(b)) <= Math.max(1, Math.floor(0.15 * Math.max(a.length, b.length))));
const seq = []; let gaps = 0;
// Jedes Bild zeigt ein zusammenhängendes Fenster des wachsenden Protokolls. Ausrichtung: Position j im Ende der bisherigen Folge und
// Start s im Fenster mit der größten Überlappung, bei der ≥ 75 % der überlappenden Zeilen unscharf gleich sind (mind. 2 Zeilen).
function align(lines) {
  let best = null;
  for (let s0 = 0; s0 < Math.min(3, lines.length); s0++) {
    for (let j = Math.max(0, seq.length - 16); j < seq.length; j++) {
      const k = Math.min(seq.length - j, lines.length - s0);
      if (k < 2 && !(k === 1 && seq.length - j === 1 && lines.length - s0 > 1 && same(lines[s0], seq[j]))) continue;
      let m = 0; for (let i = 0; i < k; i++) if (same(lines[s0 + i], seq[j + i])) m++;
      if (m / k >= 0.75 && (!best || k > best.k || (k === best.k && m > best.m))) best = { k, m, s0 };
    }
  }
  return best;
}
for (const { lines } of perFrame) {
  if (!seq.length) { seq.push(...lines); continue; }
  const a = align(lines);
  if (!a) { gaps++; seq.push(...lines); continue; }
  for (const l of lines.slice(a.s0 + a.k)) seq.push(l);
}
// Referenz: Protokoll (.pdb), Aktionen je Hand in Reihenfolge
const ld = join(dir, 'home/.pokerth/log-files'), db = new DatabaseSync(join(ld, readdirSync(ld).find((x) => x.endsWith('.pdb'))), { readOnly: true });
const names = Object.fromEntries(db.prepare('select Seat, Player from Player').all().map((r) => [r.Seat, r.Player]));
const MAP = { folds: 'fold', checks: 'check', calls: 'call', bets: 'bet', 'is all in with': 'allin', 'posts small blind': 'sb', 'posts big blind': 'bb' };
const truth = new Map();
for (const a of db.prepare('select * from Action order by HandID, ActionID').all()) {
  if (!MAP[a.Action]) continue;
  if (!truth.has(a.HandID)) truth.set(a.HandID, []);
  truth.get(a.HandID).push({ name: names[a.Player], type: MAP[a.Action], amount: a.Amount || undefined, street: a.BeRo });
}
// Auswertung: Zeilen nach Handkopf gruppieren, Aktionen je Hand mit Referenz vergleichen
let hand = null, street = 0; const got = new Map(); let parsed = 0, unparsed = 0; const bad = [];
for (const l of seq) {
  const p = parse(l);
  if (!p) { unparsed++; continue; }
  parsed++;
  if (p.kind === 'hand') { hand = p.hand; street = 0; got.set(hand, []); continue; }
  if (p.kind === 'street') { street = p.street; continue; }
  if (p.kind === 'act' && hand != null) got.get(hand).push({ ...p, street });
}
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
  exactHands, actionPrecision: actOk / actGot, actionCoverage: actOk / actTruth, actOk, actGot, actTruth, bad, unparsedExamples: seq.filter((l) => !parse(l)).slice(0, 15) };
console.log(JSON.stringify(out, null, 1));
if (process.argv[5]) writeFileSync(process.argv[5], JSON.stringify({ ...out, seq }, null, 1));
