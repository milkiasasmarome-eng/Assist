// Modul 06 – Erkennung auf einem Einzelbild mit einem kalibrierten Layoutprofil (Vorlagenvergleich, normierte Kreuzkorrelation).
// Jede Angabe trägt eine Sicherheit; unter den Schwellen des Profils lautet das Ergebnis „unsicher“ (Wert null), nie ein Rateergebnis.
// Methode der Ergebnisse: method: 'model' (Mustervergleich), kein exaktes Verfahren.
import { grayCrop, meanColor, resize, otsu, inkBox, normalize, ncc, toPixels } from './image.js';
import { GLYPH, NAME_CHARS, NAME_MAX, MAX_NAME_TEMPLATES, WORD, MAX_WORDS, MAX_WORD_TEMPLATES } from './layout.js';

const sub = (outer, inner) => ({ x: outer.x + inner.x * outer.w, y: outer.y + inner.y * outer.h, w: inner.w * outer.w, h: inner.h * outer.h });
const DEFAULT_STRIP = { x: 0.1, y: 0.82, w: 0.8, h: 0.12 };
const colorDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Glyphvektor aus einem Teilrechteck: Otsu, Tintenrahmen (dunkel auf hell oder umgekehrt), auf feste Größe, normiert. */
export function glyphVector(img, r, kind) {
  const g = grayCrop(img, r);
  if (g.w < 3 || g.h < 3) return null;
  const th = otsu(g.v);
  let dark = 0; for (const v of g.v) if (v < th) dark++;
  const darkInk = dark <= g.v.length / 2; // Tinte = Minderheit der Pixel
  const box = inkBox(g, th, darkInk);
  if (!box || box.n < 4) return null;
  const [w, h] = GLYPH[kind];
  const v = resize(g, w, h, box);
  if (!darkInk) for (let i = 0; i < v.length; i++) v[i] = 1 - v[i];
  return normalize(v);
}

/**
 * Tatsächliche Kartenfläche innerhalb des Bereichs r: Zeilen/Spalten, in denen mindestens die Hälfte der Pixel der kalibrierten
 * Vorderseitenfarbe entspricht. Macht die Erkennung unabhängig von Rändern (Filz) und kleinen Verschiebungen.
 */
export function cardBounds(img, r, L) {
  const p = toPixels(img, r);
  const tol = L.card.faceTol;
  const near = (x, y) => { const i = (y * img.width + x) * 4; return colorDist([img.data[i], img.data[i + 1], img.data[i + 2]], L.card.face) <= tol; };
  const cols = new Array(p.w).fill(0), rows = new Array(p.h).fill(0);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (near(p.x0 + x, p.y0 + y)) { cols[x]++; rows[y]++; }
  const span = (arr, total) => { let a = -1, b = -1; arr.forEach((c, i) => { if (c >= total * 0.5) { if (a < 0) a = i; b = i; } }); return a < 0 ? null : [a, b + 1]; };
  const sx = span(cols, p.h), sy = span(rows, p.w);
  if (!sx || !sy) return null;
  return { x: (p.x0 + sx[0]) / img.width, y: (p.y0 + sy[0]) / img.height, w: (sx[1] - sx[0]) / img.width, h: (sy[1] - sy[0]) / img.height };
}

/** Glyphvektor auf der Kartenvorderseite: Tinte = Abstand zur Vorderseitenfarbe (unabhängig von Tintenfarbe und Filz). */
export function faceGlyphVector(img, r, kind, L) {
  const p = toPixels(img, r);
  if (p.w < 3 || p.h < 3) return null;
  const v = new Float32Array(p.w * p.h);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = ((p.y0 + y) * img.width + p.x0 + x) * 4;
    v[y * p.w + x] = Math.min(1, colorDist([img.data[i], img.data[i + 1], img.data[i + 2]], L.card.face) / 255);
  }
  const g = { w: p.w, h: p.h, v };
  const th = Math.max(otsu(v), (L.card.faceTol + 10) / 255);
  trimEdgeInk(g, th);
  const box = inkBox(g, th, false);
  if (!box || box.n < 4) return null;
  const [w, h] = GLYPH[kind];
  return normalize(resize(g, w, h, box));
}

/**
 * L-H18: Fremde Tinte am oberen/unteren Rand eines Kartenfeldes entfernen (in place). Zeilen mit Tinte bilden Läufe; ein Lauf, der den
 * Rand berührt und durch mindestens eine leere Zeile vom tintenreichsten Lauf getrennt ist, gehört zum Nachbarzeichen (z. B. Spitze des
 * Pik-Symbols unter dem Rang „A“) und verfälschte sonst den Tintenrahmen. Felder mit nur einem Lauf bleiben unverändert.
 */
export function trimEdgeInk(g, th) {
  const rows = new Array(g.h).fill(0);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.v[y * g.w + x] > th) rows[y]++;
  const runs = [];
  for (let y = 0, a = -1, n = 0; y <= g.h; y++) {
    if (y < g.h && rows[y]) { if (a < 0) { a = y; n = 0; } n += rows[y]; } else if (a >= 0) { runs.push({ y0: a, y1: y, n }); a = -1; }
  }
  if (runs.length < 2) return 0;
  const main = runs.reduce((m, r) => (r.n > m.n ? r : m));
  let cut = 0;
  for (const r of runs) {
    if (r === main || (r.y0 !== 0 && r.y1 !== g.h)) continue;
    for (let y = r.y0; y < r.y1; y++) for (let x = 0; x < g.w; x++) g.v[y * g.w + x] = 0;
    cut++;
  }
  return cut;
}

/** Inkfarbe (Mittel der Tintenpixel) – trennt rote und schwarze Farben bei gleicher Form. */
function inkColor(img, r) {
  const p = toPixels(img, r);
  const g = grayCrop(img, r);
  const th = otsu(g.v);
  let s = [0, 0, 0], n = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (g.v[y * p.w + x] >= th) continue;
    const i = ((p.y0 + y) * img.width + p.x0 + x) * 4;
    s[0] += img.data[i]; s[1] += img.data[i + 1]; s[2] += img.data[i + 2]; n++;
  }
  return n ? s.map((v) => v / n) : null;
}
const redness = (c) => (c ? (c[0] - Math.max(c[1], c[2])) / 255 : 0);

/** Beste Klasse mit Abstand zur zweitbesten (andere Klasse). */
export function classify(vec, templates, th) {
  if (!vec) return { label: null, score: 0, margin: 0, reason: 'keine Struktur' };
  let best = null, bestS = -2, second = -2;
  for (const [label, list] of Object.entries(templates)) {
    let s = -2; for (const t of list) s = Math.max(s, ncc(vec, t));
    if (s > bestS) { if (best !== null) second = Math.max(second, bestS); bestS = s; best = label; } else second = Math.max(second, s);
  }
  if (best === null) return { label: null, score: 0, margin: 0, reason: 'keine Vorlagen' };
  const margin = bestS - (second > -2 ? second : -1);
  const ok = bestS >= th.minScore && margin >= th.minMargin;
  return { label: ok ? best : null, score: bestS, margin, candidate: best, reason: ok ? null : 'unsicher' };
}

/** Ist im Kartenbereich eine Kartenvorderseite zu sehen? (Farbe der Vorderseite aus der Kalibrierung) */
export function cardPresent(img, r, L) {
  if (!L.card.face) return { present: null, reason: 'Kartenfarbe nicht kalibriert' };
  // Rand der Karte (ohne Symbole): Standard schmaler Streifen unten, im Profil einstellbar
  const strip = sub(r, r.strip || L.card.faceStrip || DEFAULT_STRIP);
  const d = colorDist(meanColor(img, strip), L.card.face);
  return { present: d <= L.card.faceTol, distance: d };
}

/** Eine Karte erkennen: { card: 'Ah' | null, state: 'leer' | 'erkannt' | 'unsicher', confidence } */
export function recognizeCard(img, r, L) {
  const pres = cardPresent(img, r, L);
  if (pres.present === null) return { card: null, state: 'unsicher', reason: pres.reason, confidence: 0 };
  if (!pres.present) return { card: null, state: 'leer', confidence: 1 };
  const fixed = r.rank && r.suit; // eigene Felder des Bereichs (überlappende Karten) statt Flächensuche
  const cb = fixed ? r : cardBounds(img, r, L);
  if (!cb) return { card: null, state: 'unsicher', reason: 'Kartenfläche nicht gefunden', confidence: 0 };
  const rk = classify(faceGlyphVector(img, sub(cb, fixed ? r.rank : L.card.rank), 'rank', L), L.templates.rank, L.thresholds);
  const sr = sub(cb, fixed ? r.suit : L.card.suit);
  const sv = classify(faceGlyphVector(img, sr, 'suit', L), L.templates.suit, L.thresholds);
  // Plausibilität der Farbe: rot/schwarz muss zur Tintenfarbe passen, wenn das Deck zweifarbig ist (Kalibrierung legt red fest)
  let suit = sv.label;
  if (suit && L.suitRed) {
    const red = redness(inkColor(img, sr)) > 0.15;
    if (red !== !!L.suitRed[suit]) suit = null;
  }
  const conf = Math.min(rk.score, sv.score);
  if (!rk.label || !suit) return { card: null, state: 'unsicher', confidence: conf, candidate: (rk.candidate || '?') + (sv.candidate || '?'), rankScore: rk.score, suitScore: sv.score, rankMargin: rk.margin, suitMargin: sv.margin };
  return { card: rk.label + suit, state: 'erkannt', confidence: conf };
}

/** Tintenfunktion eines Bereichs (Otsu; dunkle Schrift auf hellem Grund oder umgekehrt – die Minderheit ist Tinte). */
function inkOf(img, r) {
  const g = grayCrop(img, r);
  if (g.w < 3 || g.h < 3) return null;
  const th = otsu(g.v);
  let dark = 0; for (const v of g.v) if (v < th) dark++;
  const darkInk = dark <= g.v.length / 2;
  return { g, darkInk, ink: (x, y) => (darkInk ? g.v[y * g.w + x] < th : g.v[y * g.w + x] > th) };
}

/**
 * Handarchiv (L-H10): Textzeilen eines Bereichs (Zeilen mit Tinte, durch tintenfreie Zeilen getrennt). touches: berührt den oberen
 * oder unteren Rand (Zeile möglicherweise abgeschnitten).
 */
export function lineBands(img, r) {
  const k = inkOf(img, r);
  if (!k) return [];
  const { g, ink } = k, bands = [];
  let s = -1;
  for (let y = 0; y <= g.h; y++) {
    let on = false; if (y < g.h) for (let x = 0; x < g.w && !on; x++) on = ink(x, y);
    if (on && s < 0) s = y;
    if (!on && s >= 0) { bands.push({ y0: s, y1: y, touches: s === 0 || y === g.h }); s = -1; }
  }
  return bands;
}

/** Glyphen einer Zahlenzeile über Spaltenprojektion trennen (Trennzeichen = kleine Glyphen ohne Ziffernhöhe). band: nur diese Zeilen. */
export function segmentLine(img, r, band = null) {
  const k = inkOf(img, r);
  if (!k) return { glyphs: [], darkInk: true };
  const { g, darkInk, ink } = k;
  const Y0 = band ? band.y0 : 0, Y1 = band ? band.y1 : g.h;
  const cols = []; for (let x = 0; x < g.w; x++) { let c = 0; for (let y = Y0; y < Y1; y++) if (ink(x, y)) c++; cols.push(c); }
  const segs = []; let s = -1;
  for (let x = 0; x <= g.w; x++) { const on = x < g.w && cols[x] > 0; if (on && s < 0) s = x; if (!on && s >= 0) { segs.push([s, x]); s = -1; } }
  // Zeilenhöhe über alle Tintenpixel
  let ly0 = Y1, ly1 = Y0 - 1;
  for (let y = Y0; y < Y1; y++) for (let x = 0; x < g.w; x++) if (ink(x, y)) { if (y < ly0) ly0 = y; if (y > ly1) ly1 = y; }
  const LH = ly1 - ly0 + 1;
  const lowOnly = (x) => { for (let y = Y0; y < Y1; y++) if (ink(x, y) && y < ly0 + 0.65 * LH) return false; return true; };
  const pieces = [];
  for (let [x0, x1] of segs) {
    // An eine Ziffer angrenzende Trennzeichen (Komma, Punkt) abtrennen: Randspalten mit Tinte nur im unteren Drittel
    let a = x0; while (a < x1 - 1 && lowOnly(a)) a++;
    let b = x1; while (b > a + 1 && lowOnly(b - 1)) b--;
    if (a > x0) pieces.push([x0, a]);
    pieces.push([a, b]);
    if (b < x1) pieces.push([b, x1]);
  }
  const glyphs = pieces.map(([x0, x1]) => {
    let y0 = Y1, y1 = Y0 - 1;
    for (let y = Y0; y < Y1; y++) for (let x = x0; x < x1; x++) if (ink(x, y)) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0, x1, y0, y1: y1 + 1 };
  }).filter((q) => q.y1 > q.y0);
  const H = Math.max(0, ...glyphs.map((q) => q.y1 - q.y0));
  return { g, darkInk, glyphs: glyphs.map((q) => ({ ...q, separator: q.y1 - q.y0 < 0.5 * H || q.y0 >= ly0 + 0.6 * LH })) };
}

const glyphVec = (seg, q) => {
  const [w, h] = GLYPH.digit;
  const v = resize(seg.g, w, h, q);
  if (!seg.darkInk) for (let i = 0; i < v.length; i++) v[i] = 1 - v[i];
  return normalize(v);
};

/**
 * Glyphen einer Zahl. Handarchiv (L-H09): Ist im Profil eine Lückenschwelle gesetzt (thresholds.numberGap, relativ zur Ziffernhöhe),
 * endet die Zahl an der ersten so breiten Lücke – eine dahinter stehende Beschriftung (z. B. „94 BB“ neben dem Stack) gehört nicht
 * zur Zahl. Ohne Angabe wie bisher alle Glyphen des Bereichs.
 */
function numberGlyphs(seg, L) {
  const gap = L && L.thresholds && L.thresholds.numberGap;
  if (!gap) return seg.glyphs;
  const qs = [...seg.glyphs].sort((a, b) => a.x0 - b.x0);
  const H = Math.max(1, ...qs.filter((q) => !q.separator).map((q) => q.y1 - q.y0));
  const out = [];
  for (const q of qs) { if (out.length && q.x0 - out[out.length - 1].x1 >= gap * H) break; out.push(q); }
  return out;
}

/** Zahl aus einer segmentierten Zeile lesen; numberDecimals (Profil): genau so viele Ziffern nach dem letzten Trennzeichen. */
function readNumber(seg, L) {
  const qs = numberGlyphs(seg, L);
  const digits = qs.filter((q) => !q.separator);
  if (!digits.length) return { value: null, state: 'leer', confidence: 1 };
  let text = '', conf = 1;
  for (const q of digits) {
    const c = classify(glyphVec(seg, q), L.templates.digit, L.thresholds);
    if (!c.label) return { value: null, state: 'unsicher', confidence: c.score, text: text + '?' };
    text += c.label; conf = Math.min(conf, c.score);
  }
  if (text.length > 1 && text[0] === '0' && !L.thresholds.numberDecimals) return { value: null, state: 'unsicher', confidence: conf, text, reason: 'führende Null' };
  const dec = L.thresholds && L.thresholds.numberDecimals;
  if (dec) { // Handarchiv (L-H10): Form „…,NN“ verlangt – eine Zeile ohne Dezimaltrenner (z. B. „86 H“) ist keine Betragsangabe
    const sorted = [...qs].sort((a, b) => a.x0 - b.x0), last = sorted.map((q) => q.separator).lastIndexOf(true);
    const after = last < 0 ? -1 : sorted.slice(last + 1).filter((q) => !q.separator).length;
    if (after !== dec || last === 0) return { value: null, state: 'unsicher', confidence: conf, text, reason: 'Zahlform passt nicht zum Profil' };
    if (text.length - dec > 1 && text[0] === '0') return { value: null, state: 'unsicher', confidence: conf, text, reason: 'führende Null' };
  }
  return { value: Number(text), state: 'erkannt', confidence: conf, text };
}

/**
 * Zahl erkennen (Pot, Stack): { value: Zahl | null, state, confidence, text }.
 * Handarchiv (L-H10): Mit thresholds.numberLineSearch darf der Bereich mehrere Textzeilen enthalten (Beschriftung springt je nach
 * Boxhöhe um einige Pixel). Gewertet werden nur Zeilen, die vollständig im Bereich liegen; genau eine muss eine Zahl ergeben, sonst
 * „unsicher“ (nie die erste beste Zeile).
 */
export function recognizeNumber(img, r, L) {
  if (!(L.thresholds && L.thresholds.numberLineSearch)) return readNumber(segmentLine(img, r), L);
  const bands = lineBands(img, r);
  if (!bands.length) return { value: null, state: 'leer', confidence: 1 };
  const hits = bands.filter((b) => !b.touches).map((b) => readNumber(segmentLine(img, r, b), L)).filter((x) => x.state === 'erkannt');
  if (hits.length === 1) return hits[0];
  return { value: null, state: 'unsicher', confidence: 0, reason: hits.length ? 'mehrere Zahlenzeilen im Bereich' : 'keine vollständige Zahlenzeile im Bereich' };
}

// ---- Spielernamen (Glyphenvorlagen, ohne Texterkennungsbibliothek) ---------------------------------------------------------

const NAME_RE = new RegExp(`^[${NAME_CHARS.replace('-', '\\-')}]{1,${NAME_MAX}}$`);
// 0.5.0: einzelne Leerzeichen zwischen Wortteilen erlaubt (z. B. „Player 1“); Gesamtlänge wie bisher begrenzt
export const isValidName = (t) => typeof t === 'string' && t.length <= NAME_MAX && !/^ | $|  /.test(t) && t.split(' ').every((p) => NAME_RE.test(p));
const MIN_CONTRAST = 0.2; // Mindestabstand Tinte/Hintergrund (Helligkeit 0..1), darunter gilt das Feld als leer

/**
 * Tintenkarte eines Namensfelds: Helligkeit → Tintenstärke 0..1 (Polarität: Tinte = Minderheit), Glyphen per Spaltenprojektion.
 * Liefert { w, h, v, glyphs: [{x0,x1,y0,y1}], empty, contrast }.
 */
export function segmentName(img, r) {
  const g = grayCrop(img, r);
  if (g.w < 4 || g.h < 4) return { ...g, glyphs: [], empty: true, contrast: 0 };
  const th = otsu(g.v);
  let sLo = 0, nLo = 0, sHi = 0, nHi = 0;
  for (const x of g.v) if (x < th) { sLo += x; nLo++; } else { sHi += x; nHi++; }
  const contrast = nLo && nHi ? sHi / nHi - sLo / nLo : 0;
  if (contrast < MIN_CONTRAST) return { ...g, glyphs: [], empty: true, contrast };
  const darkInk = nLo <= nHi;
  const bg = darkInk ? sHi / nHi : sLo / nLo, fg = darkInk ? sLo / nLo : sHi / nHi;
  const v = new Float32Array(g.v.length);
  for (let i = 0; i < v.length; i++) v[i] = Math.min(1, Math.max(0, (g.v[i] - bg) / (fg - bg)));
  const cols = new Array(g.w).fill(0);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (v[y * g.w + x] > 0.5) cols[x]++;
  const glyphs = []; let s0 = -1, n = 0;
  for (let x = 0; x <= g.w; x++) {
    const on = x < g.w && cols[x] > 0;
    if (on) { if (s0 < 0) { s0 = x; n = 0; } n += cols[x]; }
    if (!on && s0 >= 0) {
      if (n >= 2) {
        let y0 = g.h, y1 = -1;
        for (let y = 0; y < g.h; y++) for (let xx = s0; xx < x; xx++) if (v[y * g.w + xx] > 0.5) { if (y < y0) y0 = y; y1 = Math.max(y1, y); }
        glyphs.push({ x0: s0, x1: x, y0, y1: y1 + 1 });
      }
      s0 = -1;
    }
  }
  return { w: g.w, h: g.h, v, glyphs, empty: glyphs.length === 0, contrast };
}

/** Grundlinie einer Zeile: häufigste Glyphen-Unterkante (±1 Pixel), unabhängig von der Verschiebung des Textes im Feld. */
export function baselineOf(seg) {
  let best = null, bestN = -1;
  for (const q of seg.glyphs) {
    const n = seg.glyphs.filter((p) => Math.abs(p.y1 - q.y1) <= 1).length;
    if (n > bestN || (n === bestN && q.y1 < best)) { best = q.y1; bestN = n; }
  }
  return best;
}

/** Rahmenhöhe in Pixeln (aus dem Profil, sonst Feldhöhe). */
const frameHeight = (img, r, L) => (L.nameFrame ? L.nameFrame.h * img.height : r.h * img.height);

/**
 * Glyphvektor eines Namenszeichens: Rahmen fester Höhe (Profil) und Breite 0,75·Höhe, waagerecht auf die Glyphe zentriert,
 * senkrecht um die Feldmitte + dy. Nur Tinte der eigenen Glyphenspalten zählt (Nachbarn = 0). Lage und Breite bleiben erhalten
 * (unterscheidet z. B. „o“/„O“, „.“/„-“/„_“).
 */
export function nameGlyphVector(seg, q, Hf, dy) {
  const [W, H] = GLYPH.name;
  const Wf = 0.75 * Hf;
  const cx = (q.x0 + q.x1) / 2, top = seg.h / 2 - Hf / 2 + dy;
  const at = (x, y) => (x < q.x0 || x >= q.x1 || y < 0 || y >= seg.h ? 0 : seg.v[y * seg.w + x]);
  const bil = (fx, fy) => {
    const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
    return (1 - ay) * ((1 - ax) * at(x0, y0) + ax * at(x0 + 1, y0)) + ay * ((1 - ax) * at(x0, y0 + 1) + ax * at(x0 + 1, y0 + 1));
  };
  const out = new Float32Array(W * H), SS = 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const fx = cx - Wf / 2 + ((x + (sx + 0.5) / SS) * Wf) / W - 0.5, fy = top + ((y + (sy + 0.5) / SS) * Hf) / H - 0.5;
      s += bil(fx, fy);
    }
    out[y * W + x] = s / (SS * SS);
  }
  return normalize(out);
}

/** Senkrechte Verschiebungen für die Zeilensuche (±25 % der Rahmenhöhe, ganze Pixel). */
const shifts = (Hf) => { const k = Math.max(1, Math.round(0.25 * Hf)); return Array.from({ length: 2 * k + 1 }, (_, i) => i - k); };

/**
 * Beste gemeinsame senkrechte Verschiebung einer Zeile (Summe der Ähnlichkeiten aller Glyphen). Ohne labels: Klassifikation;
 * mit labels: Ähnlichkeit zur beschrifteten Klasse (nur für bereits gelernte Zeichen).
 */
function bestLine(seg, Hf, templates, th, labels = null) {
  let best = null;
  for (const dy of shifts(Hf)) {
    const res = seg.glyphs.map((q, i) => {
      const vec = nameGlyphVector(seg, q, Hf, dy);
      if (!labels) return { vec, ...classify(vec, templates, th) };
      const list = templates[labels[i]] || [];
      let s = list.length ? -1 : 0; for (const t of list) if (vec) s = Math.max(s, ncc(vec, t));
      return { vec, score: s, known: list.length > 0 };
    });
    const total = res.reduce((a, c) => a + (c.score || 0), 0);
    if (!best || total > best.total) best = { dy, total, res };
  }
  return best;
}

const nameTh = (L) => ({ minScore: L.thresholds.nameMinScore ?? 0.96, minMargin: L.thresholds.nameMinMargin ?? 0.03 });

// ---- Wortvorlagen (0.5.0, nach PokerTH R5) ---------------------------------------------------------------------------
// Fette Schrift mit Kontur: Buchstaben berühren sich, die Zeichentrennung findet zu wenige Glyphen. Dann wird das ganze Wort
// verglichen: Tinte (wie bei Namen, Polarität nach Otsu) im gemeinsamen Rahmen aller Glyphen, auf WORD Raster gebracht, dazu das
// Seitenverhältnis. Nur für eine geschlossene Menge (Aktionswörter, Namen am Tisch); unbekannte Wörter bleiben „unsicher“.
function wordFeature(seg) {
  if (seg.empty || !seg.glyphs.length) return null;
  const x0 = Math.min(...seg.glyphs.map((q) => q.x0)), x1 = Math.max(...seg.glyphs.map((q) => q.x1));
  const y0 = Math.min(...seg.glyphs.map((q) => q.y0)), y1 = Math.max(...seg.glyphs.map((q) => q.y1));
  const bw = x1 - x0, bh = y1 - y0;
  if (bw < 3 || bh < 3) return null;
  const [W, H] = WORD, out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const xa = x0 + (x * bw) / W, xb = x0 + ((x + 1) * bw) / W, ya = y0 + (y * bh) / H, yb = y0 + ((y + 1) * bh) / H;
    let s = 0, n = 0;
    for (let yy = Math.floor(ya); yy < Math.ceil(yb); yy++) for (let xx = Math.floor(xa); xx < Math.ceil(xb); xx++) { s += seg.v[yy * seg.w + xx]; n++; }
    out[y * W + x] = n ? s / n : 0;
  }
  return { v: normalize(out), aspect: bw / bh };
}
/** Ganzes Wort lernen (Name oder Aktionswort). Liefert die Zahl der Vorlagen des Wortes. */
export function learnWord(img, r, text, L) {
  if (!isValidName(text)) throw new Error(`Ungültiges Wort "${text}"`);
  const f = wordFeature(segmentName(img, r));
  if (!f) throw new Error('Kein Text im Bereich gefunden');
  L.words ||= {};
  if (!L.words[text] && Object.keys(L.words).length >= MAX_WORDS) throw new Error(`Höchstens ${MAX_WORDS} Wörter`);
  const e = (L.words[text] ||= { aspect: f.aspect, t: [] });
  e.aspect = (e.aspect * e.t.length + f.aspect) / (e.t.length + 1);
  if (e.t.length < MAX_WORD_TEMPLATES) e.t.push(f.v);
  return e.t.length;
}
/** Wort aus einer Kandidatenmenge erkennen: { word | null, score, margin }. */
export function recognizeWord(img, r, L, candidates = null) {
  const seg = segmentName(img, r);
  if (seg.empty) return { state: 'leer', word: null };
  const f = wordFeature(seg);
  if (!f || !L.words) return { state: 'unsicher', word: null };
  const minScore = L.thresholds.wordMinScore ?? 0.85, minMargin = L.thresholds.wordMinMargin ?? 0.05;
  const scored = Object.entries(L.words).filter(([w]) => !candidates || candidates.includes(w)).map(([w, e]) => {
    const okAspect = Math.abs(Math.log(f.aspect / e.aspect)) <= Math.log(1.3);
    let s = -1; for (const t of e.t) s = Math.max(s, ncc(f.v, t));
    return { w, s: okAspect ? s : -1 };
  }).sort((a, b) => b.s - a.s);
  if (!scored.length) return { state: 'unsicher', word: null };
  const best = scored[0], margin = best.s - (scored[1] ? Math.max(scored[1].s, 0) : 0);
  return best.s >= minScore && margin >= minMargin ? { state: 'erkannt', word: best.w, score: best.s, margin } : { state: 'unsicher', word: null, score: best.s, margin };
}

/** Spielernamen erkennen: { name: 'Text' | null, state: 'erkannt' | 'unsicher' | 'leer', confidence, text } */
export function recognizeName(img, r, L) {
  const seg = segmentName(img, r);
  if (seg.empty) return { name: null, state: 'leer', confidence: 1 };
  if (!Object.keys(L.templates.name || {}).length) return { name: null, state: 'unsicher', confidence: 0, reason: 'keine Namensvorlagen' };
  if (seg.glyphs.length > NAME_MAX) return { name: null, state: 'unsicher', confidence: 0, reason: 'zu viele Glyphen' };
  if (!Object.keys(L.templates.name || {}).length && L.words) { const names = Object.keys(L.words).filter((w) => !(L.actionWords || {})[w]); const w = recognizeWord(img, r, L, names); return w.state === 'erkannt' ? { name: w.word, state: 'erkannt', confidence: w.score, text: w.word, via: 'Wort' } : { name: null, state: 'unsicher', confidence: w.score ?? 0 }; }
  const line = bestLine(seg, frameHeight(img, r, L), L.templates.name, nameTh(L));
  let text = '', conf = 1, sure = true;
  const gapTh = L.nameFrame && typeof L.nameFrame.spaceGap === 'number' ? L.nameFrame.spaceGap * frameHeight(img, r, L) : Infinity;
  line.res.forEach((c, i) => { if (i > 0 && seg.glyphs[i].x0 - seg.glyphs[i - 1].x1 > gapTh) text += ' '; text += c.label || '?'; conf = Math.min(conf, c.score); if (!c.label) sure = false; });
  if (!sure) {
    // Wortvorlagen (nur gelernte Namen, keine Aktionswörter), wenn die Zeichenerkennung nicht sicher ist
    const names = Object.keys(L.words || {}).filter((w) => !(L.actionWords || {})[w]);
    if (names.length) { const w = recognizeWord(img, r, L, names); if (w.state === 'erkannt') return { name: w.word, state: 'erkannt', confidence: w.score, text: w.word, via: 'Wort' }; }
    return { name: null, state: 'unsicher', confidence: conf, text };
  }
  return { name: text, state: 'erkannt', confidence: conf, text };
}

/**
 * Namen lernen: Feld r zeigt text (Zeichen [A-Za-z0-9_.-]). Lehnt ab, wenn die Glyphenzahl nicht passt. Senkrechte Ausrichtung
 * der neuen Vorlagen: an mindestens zwei bereits sicher gelernten Zeichen der Zeile, sonst an der Grundlinie (Lage der Grundlinie im
 * Rahmen aus der ersten Beschriftung). So passen Vorlagen aus verschiedenen Sitzen und leicht verschobenen Texten zusammen.
 */
export function learnName(img, r, text, L) {
  if (!isValidName(text)) throw new Error(`Ungültiger Name "${text}" – erlaubt sind A–Z, a–z, 0–9, _ . - (höchstens ${NAME_MAX} Zeichen)`);
  const seg = segmentName(img, r);
  const chars = text.replace(/ /g, '');
  if (seg.glyphs.length !== chars.length) throw new Error(`Glyphen (${seg.glyphs.length}) passen nicht zu "${text}" (${chars.length} Zeichen) – Bereich prüfen`);
  L.templates.name ||= {};
  const first = !L.nameFrame;
  if (first) L.nameFrame = { h: r.h };
  const Hf = frameHeight(img, r, L);
  const top0 = seg.h / 2 - Hf / 2; // Rahmenoberkante bei dy = 0
  const base = baselineOf(seg);
  if (first || typeof L.nameFrame.base !== 'number') L.nameFrame.base = Math.min(1, Math.max(0, (base - top0) / Hf));
  const labels = [...chars];
  // Leerzeichen-Schwelle: Mitte zwischen größter Lücke im Wort und kleinster Lücke an einem Leerzeichen
  if (text.includes(' ')) {
    const spaceAfter = new Set(); let k = -1; for (const ch of text) { if (ch === ' ') spaceAfter.add(k); else k++; }
    const gaps = seg.glyphs.slice(1).map((q, i) => ({ g: q.x0 - seg.glyphs[i].x1, space: spaceAfter.has(i) }));
    const inWord = Math.max(0, ...gaps.filter((x) => !x.space).map((x) => x.g)), atSpace = Math.min(...gaps.filter((x) => x.space).map((x) => x.g));
    if (atSpace > inWord) L.nameFrame.spaceGap = Math.min(4.9, ((inWord + atSpace) / 2) / Hf);
  }
  let dy = Math.round(base - L.nameFrame.base * Hf - top0);
  const knownIdx = labels.map((c, i) => ((L.templates.name[c] || []).length ? i : -1)).filter((i) => i >= 0);
  if (knownIdx.length >= 2) {
    const line = bestLine(seg, Hf, L.templates.name, nameTh(L), labels);
    const mean = knownIdx.reduce((a, i) => a + line.res[i].score, 0) / knownIdx.length;
    if (mean >= 0.93) dy = line.dy;
  }
  let added = 0;
  seg.glyphs.forEach((q, i) => {
    const v = nameGlyphVector(seg, q, Hf, dy);
    const list = (L.templates.name[labels[i]] ||= []);
    if (v && list.length < MAX_NAME_TEMPLATES) { list.push(v); added++; }
  });
  return added;
}

/**
 * L-H16: Board als Kartenreihe in regions.boardBand suchen (thresholds.boardSearch). Für Oberflächen, die die Kartenreihe zentrieren
 * (Flop auf den mittleren Plätzen, Turn um eine halbe Karte versetzt) oder je nach Anzeige in der Höhe verschieben. Karten sind
 * zusammenhängende Spaltenläufe mit Vorderseitenfarbe; jede muss Breite und Höhe einer Board-Karte haben (Platz regions.board[0],
 * Karte 70–105 % davon). Ein Lauf anderer Größe (Animation, verdeckte Karte, Überlagerung) macht die ganze Reihe unsicher.
 * @returns {{rects:object[]}|{unsicher:string}} rects: Kartenbereiche (relativ, mit Rand wie ein Platz), von links nach rechts
 */
export function boardRow(img, L) {
  const band = L.regions.boardBand, slot = toPixels(img, L.regions.board[0]);
  if (!L.card.face) return { unsicher: 'Kartenfarbe nicht kalibriert' };
  const p = toPixels(img, band), tol = L.card.faceTol;
  const near = (x, y) => { const i = (y * img.width + x) * 4; return colorDist([img.data[i], img.data[i + 1], img.data[i + 2]], L.card.face) <= tol; };
  const minH = 0.7 * slot.h, maxH = 1.05 * slot.h, minW = 0.7 * slot.w, maxW = 1.05 * slot.w;
  const cols = new Array(p.w).fill(0);
  for (let x = 0; x < p.w; x++) for (let y = 0; y < p.h; y++) if (near(p.x0 + x, p.y0 + y)) cols[x]++;
  const runs = []; let a = -1;
  for (let x = 0; x <= p.w; x++) { const on = x < p.w && cols[x] >= 0.3 * minH; if (on && a < 0) a = x; if (!on && a >= 0) { runs.push([a, x]); a = -1; } }
  const rects = [];
  for (const [x0, x1] of runs) {
    const w = x1 - x0;
    if (w < 0.25 * minW) continue; // einzelne helle Spalten (Kanten, Schrift) sind keine Karte
    if (w < minW || w > maxW) return { unsicher: `Kartenreihe: Breite ${w} px passt nicht zur Kartengröße` };
    if (x0 === 0 || x1 === p.w) return { unsicher: 'Kartenreihe: Karte am Rand des Suchbereichs' };
    const rows = new Array(p.h).fill(0);
    for (let y = 0; y < p.h; y++) for (let x = x0; x < x1; x++) if (near(p.x0 + x, p.y0 + y)) rows[y]++;
    // längster zusammenhängender Zeilenlauf: helle Schrift darüber (z. B. Pot-Schild) ist durch Filz getrennt und zählt nicht mit
    let y0 = -1, y1 = -1;
    for (let y = 0, s = -1; y <= p.h; y++) {
      const on = y < p.h && rows[y] >= 0.3 * w;
      if (on && s < 0) s = y;
      if (!on && s >= 0) { if (y - s > y1 - y0) { y0 = s; y1 = y; } s = -1; }
    }
    if (y0 < 0) return { unsicher: 'Kartenreihe: keine Kartenzeilen' };
    const h = y1 - y0;
    if (y0 <= 0 || y1 >= p.h) return { unsicher: 'Kartenreihe: Karte am Rand des Suchbereichs' };
    if (h < minH || h > maxH) return { unsicher: `Kartenreihe: Höhe ${h} px passt nicht zur Kartengröße` };
    // Bereich wie ein Platz: Karte mittig mit dem Rand des kalibrierten Platzes
    const px = Math.round((slot.w - w) / 2), py = Math.round((slot.h - h) / 2);
    rects.push({ x: (p.x0 + x0 - px) / img.width, y: (p.y0 + y0 - py) / img.height, w: slot.w / img.width, h: slot.h / img.height });
  }
  if (rects.length > 5) return { unsicher: 'Kartenreihe: mehr als fünf Karten' };
  return { rects };
}

/** Board eines Bildes: feste Plätze oder (L-H16) gesuchte Kartenreihe, immer so viele Einträge wie Plätze. */
export function recognizeBoard(img, L) {
  const card = (r) => recognizeCard(img, r, L);
  if (!(L.thresholds.boardSearch && L.regions.boardBand)) return L.regions.board.map(card);
  const row = boardRow(img, L), n = L.regions.board.length;
  if (row.unsicher) return Array.from({ length: n }, () => ({ card: null, state: 'unsicher', reason: row.unsicher, confidence: 0 }));
  const found = (r) => {
    // gefundene Kartenform, aber Randstreifen nicht in Kartenfarbe (z. B. abgedunkelt): nie „leer“ melden
    const c = card(r);
    return c.state === 'leer' ? { card: null, state: 'unsicher', reason: 'Kartenform gefunden, Kartenfarbe abweichend', confidence: 0 } : c;
  };
  return Array.from({ length: n }, (_, i) => (i < row.rects.length ? found(row.rects[i]) : { card: null, state: 'leer', confidence: 1 }));
}

/** Passt das Bild zum Profil? (Prüfpunkte mit kalibrierter Farbe, z. B. Filz) */
export function layoutMatches(img, L) {
  if (!L.checks.length) return { ok: false, reason: 'keine Prüfpunkte' };
  const bad = L.checks.filter((c) => colorDist(meanColor(img, c.rect), c.color) > c.tol);
  return { ok: bad.length === 0, failed: bad.length };
}

/** Ein ganzes Bild auswerten. Bei unpassendem Layout werden keine Spielinformationen ausgegeben. */
export function recognizeFrame(img, L) {
  const lm = layoutMatches(img, L);
  if (!lm.ok) return { layout: 'unpassend', board: [], hero: [], pot: null, stacks: [], names: [], method: 'model' };
  const card = (r) => recognizeCard(img, r, L);
  const num = (r) => (r ? recognizeNumber(img, r, L) : null);
  return {
    layout: 'passend', method: 'model',
    board: recognizeBoard(img, L), hero: L.regions.hero.map(card),
    pot: num(L.regions.pot), stacks: L.regions.seats.map((s) => num(s.stack)),
    names: L.regions.seats.map((s) => (s.name ? recognizeName(img, s.name, L) : null)),
    actions: L.regions.seats.map((s) => (s.action ? recognizeAction(img, s.action, L) : null)),
    tokens: L.tokenColors ? L.regions.seats.map((s) => (s.token ? recognizeToken(img, s.token, L) : null)) : null,
    button: recognizeButton(img, L),
  };
}

/** Sichtbare Aktionsbeschriftung: Wort über die Namensvorlagen lesen, über actionWords einem Typ zuordnen; sonst „unsicher“. */
export function recognizeAction(img, r, L) {
  const aw = Object.keys(L.actionWords || {}).filter((w) => L.words && L.words[w]);
  if (aw.length) {
    const w = recognizeWord(img, r, L, aw);
    if (w.state === 'leer') return { state: 'leer', label: null, text: null };
    if (w.state === 'erkannt') return { state: 'erkannt', label: L.actionWords[w.word], text: w.word, via: 'Wort' };
  }
  const n = recognizeName(img, r, L);
  if (n.state !== 'erkannt') return { state: n.state, label: null, text: n.text ?? null };
  const type = (L.actionWords || {})[n.name ?? n.text];
  return type ? { state: 'erkannt', label: type, text: n.name ?? n.text } : { state: 'unsicher', label: null, text: n.name ?? n.text, reason: 'unbekanntes Wort' };
}

/** Dealer-Button: Sitz, dessen Button-Bereich der kalibrierten Farbe entspricht (genau einer, sonst null). */
/** Marke eines Sitzes: nächste kalibrierte Farbe (dealer, sb, bb) innerhalb 45, sonst keine. */
export function recognizeToken(img, r, L) {
  const c = meanColor(img, r);
  let best = null, d = 45;
  for (const [k, col] of Object.entries(L.tokenColors || {})) { const x = colorDist(c, col); if (x <= d) { d = x; best = k; } }
  return best;
}

export function recognizeButton(img, L) {
  if (L.tokenColors && L.tokenColors.dealer) {
    const hits = L.regions.seats.map((s, i) => (s.token && recognizeToken(img, s.token, L) === 'dealer' ? i : -1)).filter((i) => i >= 0);
    return hits.length === 1 ? hits[0] : null;
  }
  if (!L.buttonColor) return null;
  const hits = L.regions.seats.map((s, i) => (s.button && colorDist(meanColor(img, s.button), L.buttonColor) <= 40 ? i : -1)).filter((i) => i >= 0);
  return hits.length === 1 ? hits[0] : null;
}

// L.card.rank / L.card.suit sind relativ zur tatsächlichen Kartenfläche (cardBounds), nicht zum Bereich.
/** Aktionswort lernen: Zeichenvorlagen wie bei Namen, Zuordnung Wort → Typ im Profil. */
export function learnAction(img, r, word, type, L) {
  if (!['fold', 'check', 'call', 'bet', 'raise', 'sb', 'bb'].includes(type)) throw new Error(`Unbekannter Aktionstyp ${type}`);
  // 0.5.0: immer als ganzes Wort; Zeichenvorlagen zusätzlich, wenn die Zeichentrennung passt
  learnWord(img, r, word, L);
  try { learnName(img, r, word, L); } catch { /* sich berührende Buchstaben: nur Wortvorlage */ }
  (L.actionWords ||= {})[word] = type;
}
/** Button-Farbe lernen (Bereich, in dem der Dealer-Button gerade sichtbar ist). */
export function learnButton(img, r, L) { L.buttonColor = meanColor(img, r); }
/** Markenfarbe lernen: Bereich r zeigt gerade die Marke kind (dealer | sb | bb). */
export function learnToken(img, r, kind, L) { if (!['dealer', 'sb', 'bb'].includes(kind)) throw new Error(`Unbekannte Marke ${kind}`); (L.tokenColors ||= {})[kind] = meanColor(img, r); }
// ---- Kalibrierung (aus vom Nutzer beschrifteten Beispielen) -------------------------------------------------------------

const pushT = (L, kind, label, v) => { if (!v) return false; const list = (L.templates[kind][label] ||= []); if (list.length < 40) list.push(v); return true; };

/** Karte lernen: Bereich r zeigt die Karte label (z. B. 'Ah'). */
export function learnCard(img, r, label, L) {
  if (!/^[2-9TJQKA][cdhs]$/.test(label)) throw new Error(`Ungültige Karte "${label}"`);
  if (!L.card.face) throw new Error('Zuerst die Kartenvorderseite kalibrieren (learnFace)');
  const fixed = r.rank && r.suit;
  const cb = fixed ? r : cardBounds(img, r, L);
  if (!cb) throw new Error('Keine Kartenfläche im Bereich gefunden');
  const okR = pushT(L, 'rank', label[0], faceGlyphVector(img, sub(cb, fixed ? r.rank : L.card.rank), 'rank', L));
  const sr = sub(cb, fixed ? r.suit : L.card.suit);
  const okS = pushT(L, 'suit', label[1], faceGlyphVector(img, sr, 'suit', L));
  (L.suitRed ||= {})[label[1]] = redness(inkColor(img, sr)) > 0.15;
  return okR && okS;
}

/** Kartenvorderseite lernen (Streifen am unteren Rand einer sichtbaren Karte). */
export function learnFace(img, r, L) {
  L.card.face = meanColor(img, sub(r, r.strip || L.card.faceStrip || DEFAULT_STRIP));
}

/** Prüfpunkt lernen (Bereich ohne wechselnde Inhalte, z. B. Filz neben dem Board). */
export function learnCheck(img, r, L, tol = 40) {
  L.checks.push({ rect: { ...r }, color: meanColor(img, r), tol });
}

/** Zahl lernen: Bereich r zeigt text (Ziffern, optional Trennzeichen). Lehnt ab, wenn die Glyphen nicht zur Ziffernzahl passen. */
export function learnNumber(img, r, text, L) {
  const digits = String(text).replace(/[^0-9]/g, '');
  let seg = segmentLine(img, r);
  if (L.thresholds && L.thresholds.numberLineSearch) { // L-H10: die eine vollständige Zeile mit passender Ziffernzahl
    const fit = lineBands(img, r).filter((b) => !b.touches).map((b) => segmentLine(img, r, b)).filter((sg) => numberGlyphs(sg, L).filter((q) => !q.separator).length === digits.length);
    if (fit.length !== 1) throw new Error(`Keine eindeutige Zahlenzeile für "${text}" im Bereich (${fit.length} passende Zeilen) – Bereich prüfen`);
    seg = fit[0];
  }
  const qs = numberGlyphs(seg, L).filter((q) => !q.separator);
  if (qs.length !== digits.length) throw new Error(`Glyphen (${qs.length}) passen nicht zu "${text}" (${digits.length} Ziffern) – Bereich prüfen`);
  qs.forEach((q, i) => pushT(L, 'digit', digits[i], glyphVec(seg, q)));
  return true;
}
