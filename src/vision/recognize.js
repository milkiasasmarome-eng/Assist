// Modul 06 – Erkennung auf einem Einzelbild mit einem kalibrierten Layoutprofil (Vorlagenvergleich, normierte Kreuzkorrelation).
// Jede Angabe trägt eine Sicherheit; unter den Schwellen des Profils lautet das Ergebnis „unsicher“ (Wert null), nie ein Rateergebnis.
// Methode der Ergebnisse: method: 'model' (Mustervergleich), kein exaktes Verfahren.
import { grayCrop, meanColor, resize, otsu, inkBox, normalize, ncc, toPixels } from './image.js';
import { GLYPH } from './layout.js';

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
  const box = inkBox(g, th, false);
  if (!box || box.n < 4) return null;
  const [w, h] = GLYPH[kind];
  return normalize(resize(g, w, h, box));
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
  if (!rk.label || !suit) return { card: null, state: 'unsicher', confidence: conf, candidate: (rk.candidate || '?') + (sv.candidate || '?') };
  return { card: rk.label + suit, state: 'erkannt', confidence: conf };
}

/** Glyphen einer Zahlenzeile über Spaltenprojektion trennen (Trennzeichen = kleine Glyphen ohne Ziffernhöhe). */
export function segmentLine(img, r) {
  const g = grayCrop(img, r);
  if (g.w < 3 || g.h < 3) return { glyphs: [], darkInk: true };
  const th = otsu(g.v);
  let dark = 0; for (const v of g.v) if (v < th) dark++;
  const darkInk = dark <= g.v.length / 2;
  const ink = (x, y) => (darkInk ? g.v[y * g.w + x] < th : g.v[y * g.w + x] > th);
  const cols = []; for (let x = 0; x < g.w; x++) { let c = 0; for (let y = 0; y < g.h; y++) if (ink(x, y)) c++; cols.push(c); }
  const segs = []; let s = -1;
  for (let x = 0; x <= g.w; x++) { const on = x < g.w && cols[x] > 0; if (on && s < 0) s = x; if (!on && s >= 0) { segs.push([s, x]); s = -1; } }
  // Zeilenhöhe über alle Tintenpixel
  let ly0 = g.h, ly1 = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (ink(x, y)) { if (y < ly0) ly0 = y; if (y > ly1) ly1 = y; }
  const LH = ly1 - ly0 + 1;
  const lowOnly = (x) => { for (let y = 0; y < g.h; y++) if (ink(x, y) && y < ly0 + 0.65 * LH) return false; return true; };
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
    let y0 = g.h, y1 = -1;
    for (let y = 0; y < g.h; y++) for (let x = x0; x < x1; x++) if (ink(x, y)) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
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

/** Zahl erkennen (Pot, Stack): { value: Zahl | null, state, confidence, text } */
export function recognizeNumber(img, r, L) {
  const seg = segmentLine(img, r);
  const digits = seg.glyphs.filter((q) => !q.separator);
  if (!digits.length) return { value: null, state: 'leer', confidence: 1 };
  let text = '', conf = 1;
  for (const q of digits) {
    const c = classify(glyphVec(seg, q), L.templates.digit, L.thresholds);
    if (!c.label) return { value: null, state: 'unsicher', confidence: c.score, text: text + '?' };
    text += c.label; conf = Math.min(conf, c.score);
  }
  if (text.length > 1 && text[0] === '0') return { value: null, state: 'unsicher', confidence: conf, text, reason: 'führende Null' };
  return { value: Number(text), state: 'erkannt', confidence: conf, text };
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
  if (!lm.ok) return { layout: 'unpassend', board: [], hero: [], pot: null, stacks: [], method: 'model' };
  const card = (r) => recognizeCard(img, r, L);
  const num = (r) => (r ? recognizeNumber(img, r, L) : null);
  return {
    layout: 'passend', method: 'model',
    board: L.regions.board.map(card), hero: L.regions.hero.map(card),
    pot: num(L.regions.pot), stacks: L.regions.seats.map((s) => num(s.stack)),
  };
}

// L.card.rank / L.card.suit sind relativ zur tatsächlichen Kartenfläche (cardBounds), nicht zum Bereich.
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
  const seg = segmentLine(img, r);
  const qs = seg.glyphs.filter((q) => !q.separator);
  if (qs.length !== digits.length) throw new Error(`Glyphen (${qs.length}) passen nicht zu "${text}" (${digits.length} Ziffern) – Bereich prüfen`);
  qs.forEach((q, i) => pushT(L, 'digit', digits[i], glyphVec(seg, q)));
  return true;
}
