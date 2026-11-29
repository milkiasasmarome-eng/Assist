// Modul 06 – reine Funktionen für den grafischen Kalibrierungsassistenten (Betriebsart A): Rechtecke aufziehen, verschieben,
// Größe ändern, Treffer-Test, Normalisierung auf 0..1 und Zuordnung zu den Bereichstypen eines Layoutprofils (pai.layout/1).
// Keine DOM-Zugriffe, damit alles in Node getestet werden kann. Keine Verbindung zu Coach oder Strategie (tools/deps.js).
import { layoutStatus, NAME_CHARS } from './layout.js';

export const MIN_SIZE = 0.002;  // kleinste Kantenlänge relativ zum Rahmen
const R5 = (v) => Math.round(v * 1e5) / 1e5;
export const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Rechteck auf 0..1 begrenzen, Mindestgröße sichern, auf 5 Nachkommastellen runden. Wirft bei nicht endlichen Werten. */
export function normalizeRect(r, min = MIN_SIZE) {
  if (!r || ![r.x, r.y, r.w, r.h].every((v) => typeof v === 'number' && Number.isFinite(v))) throw new Error('Rechteck: Zahlen x, y, w, h erwartet');
  let { x, y, w, h } = r;
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  w = Math.min(1, Math.max(min, w)); h = Math.min(1, Math.max(min, h));
  x = Math.min(1 - w, Math.max(0, x)); y = Math.min(1 - h, Math.max(0, y));
  return { x: R5(x), y: R5(y), w: R5(Math.min(w, 1 - R5(x))), h: R5(Math.min(h, 1 - R5(y))) };
}

/** Zwei Punkte (Pixel, beliebige Zugrichtung) → relatives Rechteck; null, wenn kleiner als minPx. */
export function rectFromPoints(a, b, W, H, minPx = 3) {
  const x0 = Math.max(0, Math.min(a.x, b.x)), y0 = Math.max(0, Math.min(a.y, b.y));
  const x1 = Math.min(W, Math.max(a.x, b.x)), y1 = Math.min(H, Math.max(a.y, b.y));
  if (x1 - x0 < minPx || y1 - y0 < minPx) return null;
  return normalizeRect({ x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H });
}

/** Relatives Rechteck → Pixel (Fließkomma) bzw. Pixel → relativ. */
export const toPixelRect = (r, W, H) => ({ x: r.x * W, y: r.y * H, w: r.w * W, h: r.h * H });
export const fromPixelRect = (p, W, H) => normalizeRect({ x: p.x / W, y: p.y / H, w: p.w / W, h: p.h / H });

/** Teilrechteck inner (relativ zu outer) → relativ zum Gesamtbild, und umgekehrt. */
export const subToParent = (outer, inner) => ({ x: outer.x + inner.x * outer.w, y: outer.y + inner.y * outer.h, w: inner.w * outer.w, h: inner.h * outer.h });
export const parentToSub = (outer, r) => normalizeRect({ x: (r.x - outer.x) / outer.w, y: (r.y - outer.y) / outer.h, w: r.w / outer.w, h: r.h / outer.h });

export const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/**
 * Treffer-Test an Pixelposition (px, py): Griffe (Ecken, Kanten) des ausgewählten Rechtecks zuerst, dann das kleinste Rechteck,
 * das den Punkt enthält (innere Bereiche bleiben auswählbar). items: [{ key, rect }]. Ergebnis { key, handle } oder null.
 */
export function hitTest(items, px, py, W, H, { selected = null, tol = 6 } = {}) {
  const near = (a, b) => Math.abs(a - b) <= tol;
  const order = selected ? [...items.filter((i) => i.key === selected), ...items.filter((i) => i.key !== selected)] : items;
  for (const it of order) {
    if (it.key !== selected) continue;
    const p = toPixelRect(it.rect, W, H);
    const inX = px >= p.x - tol && px <= p.x + p.w + tol, inY = py >= p.y - tol && py <= p.y + p.h + tol;
    if (!inX || !inY) continue;
    const l = near(px, p.x), r = near(px, p.x + p.w), t = near(py, p.y), b = near(py, p.y + p.h);
    const h = (t ? 'n' : b ? 's' : '') + (l ? 'w' : r ? 'e' : '');
    if (h) return { key: it.key, handle: h };
  }
  let best = null;
  for (const it of items) {
    const p = toPixelRect(it.rect, W, H);
    if (px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h) {
      const area = p.w * p.h;
      if (!best || area < best.area || (area === best.area && it.key === selected)) best = { key: it.key, handle: 'move', area };
    }
  }
  return best && { key: best.key, handle: best.handle };
}

/** Verschieben um (dx, dy) relativ; Größe bleibt, Rechteck bleibt im Rahmen. */
export function moveRect(r, dx, dy) {
  return normalizeRect({ x: clamp01(Math.min(1 - r.w, r.x + dx)), y: clamp01(Math.min(1 - r.h, r.y + dy)), w: r.w, h: r.h });
}

/** Größe über einen Griff ändern (dx, dy relativ). Gegenüberliegende Kante bleibt stehen; Mindestgröße min. */
export function resizeRect(r, handle, dx, dy, min = MIN_SIZE) {
  let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h;
  if (handle.includes('w')) x0 = Math.min(x1 - min, clamp01(x0 + dx));
  if (handle.includes('e')) x1 = Math.max(x0 + min, clamp01(x1 + dx));
  if (handle.includes('n')) y0 = Math.min(y1 - min, clamp01(y0 + dy));
  if (handle.includes('s')) y1 = Math.max(y0 + min, clamp01(y1 + dy));
  return normalizeRect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, min);
}

/**
 * Tastatur-Alternative: Pfeiltasten verschieben, mit resize (Strg) ändern sie die Größe (rechts/unten wachsen, links/oben
 * schrumpfen; linke und obere Kante bleiben). step = Schrittweite in Pixeln, W/H = Rahmengröße in Pixeln. Unbekannte Taste → null.
 */
export function nudge(r, key, { resize = false, step = 1, W = 1000, H = 1000 } = {}) {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  if (!d) return null;
  const dx = (d[0] * step) / W, dy = (d[1] * step) / H;
  return resize ? resizeRect(r, 'se', dx, dy, Math.max(MIN_SIZE, 2 / Math.min(W, H))) : moveRect(r, dx, dy);
}

/** Neues Rechteck mittig im Rahmen (Tastaturbedienung ohne Maus). */
export const centeredRect = (w = 0.1, h = 0.1) => normalizeRect({ x: 0.5 - w / 2, y: 0.5 - h / 2, w, h });

// ---------------------------------------------------------------- Bereichstypen eines Profils

/** Alle Bereichstypen eines Profils mit deutscher Bezeichnung. kind steuert Farbe und Assistentenschritt. */
export function regionTypes(L) {
  const t = [];
  t.push(...Array.from({ length: Math.max(1, (L.pendingChecks || L.checks.map((c) => c.rect)).length + 1) }, (_, i) => ({ key: `check:${i}`, label: `Prüfpunkt ${i + 1}`, kind: 'check' })).slice(0, 8));
  t.push({ key: 'hero:0', label: 'Eigene Karte 1', kind: 'card' }, { key: 'hero:1', label: 'Eigene Karte 2', kind: 'card' });
  for (let i = 0; i < 5; i++) t.push({ key: `board:${i}`, label: `Board ${i + 1}`, kind: 'card' });
  t.push({ key: 'pot', label: 'Pot', kind: 'number' });
  L.regions.seats.forEach((_, i) => t.push({ key: `seat:${i}:stack`, label: `Stack Sitz ${i + 1}`, kind: 'number' }, { key: `seat:${i}:name`, label: `Name Sitz ${i + 1}`, kind: 'name' },
    { key: `seat:${i}:action`, label: `Aktion Sitz ${i + 1}`, kind: 'action' }, { key: `seat:${i}:button`, label: `Dealer-Button Sitz ${i + 1}`, kind: 'button' }));
  t.push({ key: 'log', label: 'Textprotokoll (Log-Fenster)', kind: 'log' });
  t.push({ key: 'card.rank', label: 'Rangfeld (in der Karte)', kind: 'glyph' }, { key: 'card.suit', label: 'Farbfeld (in der Karte)', kind: 'glyph' });
  return t;
}
export const labelOf = (L, key) => (regionTypes(L).find((t) => t.key === key) || { label: key }).label;
export const kindOf = (key) => (key === 'log' ? 'log' : key.startsWith('check') ? 'check' : key.startsWith('hero') || key.startsWith('board') ? 'card' : key === 'pot' || key.endsWith(':stack') ? 'number' : key.endsWith(':name') ? 'name' : 'glyph');

const checkRects = (L) => (L.pendingChecks || L.checks.map((c) => c.rect));

/** Rechteck eines Bereichstyps (oder null). */
export function getRegion(L, key) {
  const [k, a, b] = key.split(':');
  if (k === 'check') return checkRects(L)[+a] || null;
  if (k === 'hero') return L.regions.hero[+a] || null;
  if (k === 'board') return L.regions.board[+a] || null;
  if (k === 'pot') return L.regions.pot;
  if (k === 'log') return L.regions.log || null;
  if (k === 'seat') return (L.regions.seats[+a] || {})[b] || null;
  if (key === 'card.rank') return L.card.rank;
  if (key === 'card.suit') return L.card.suit;
  return null;
}

/**
 * Bereich setzen (rect) oder löschen (null). Karten bleiben lückenlos (board[i] nur nach board[i-1]); geänderte Prüfpunkte
 * verlieren ihre gelernte Farbe (müssen neu gelernt werden). Verändert L und gibt den tatsächlich gesetzten Schlüssel zurück.
 */
export function setRegion(L, key, rect) {
  const r = rect ? normalizeRect(rect) : null;
  const [k, a, b] = key.split(':');
  const i = +a;
  const list = (arr, max) => {
    if (r) { const at = Math.min(i, arr.length, max - 1); arr[at] = r; return at; }
    if (i < arr.length) arr.splice(i, 1);
    return i;
  };
  if (k === 'check') {
    const pend = checkRects(L).slice();
    const at = list(pend, 8);
    L.pendingChecks = pend;
    const keep = new Set(pend.map((x) => JSON.stringify(x)));
    L.checks = L.checks.filter((c) => keep.has(JSON.stringify(c.rect)));
    return `check:${at}`;
  }
  if (k === 'hero') return `hero:${list(L.regions.hero, 2)}`;
  if (k === 'board') return `board:${list(L.regions.board, 5)}`;
  if (k === 'pot') { L.regions.pot = r; return 'pot'; }
  if (k === 'log') { if (r) L.regions.log = r; else delete L.regions.log; return 'log'; }
  if (k === 'seat') {
    if (!L.regions.seats[i]) throw new Error(`Sitz ${i + 1} gibt es im Profil nicht`);
    L.regions.seats[i] = { ...L.regions.seats[i], [b]: r };
    return key;
  }
  if (key === 'card.rank' || key === 'card.suit') { if (!r) throw new Error('Rang- und Farbfeld können nicht gelöscht werden'); L.card[key.slice(5)] = r; return key; }
  throw new Error(`Unbekannter Bereich ${key}`);
}

/** Sitz hinzufügen (höchstens 8). */
export function addSeat(L) {
  if (L.regions.seats.length >= 8) throw new Error('Höchstens 8 Sitze');
  L.regions.seats.push({ name: null, stack: null });
  return L.regions.seats.length - 1;
}

/** Alle gesetzten Bereiche einer Art (oder aller Arten) als [{ key, label, kind, rect }] für Anzeige und Treffer-Test. */
export function listRegions(L, kinds = null) {
  return regionTypes(L).filter((t) => t.kind !== 'glyph' && (!kinds || kinds.includes(t.kind))).map((t) => ({ ...t, rect: getRegion(L, t.key) })).filter((t) => t.rect);
}

/** Nächster freier Bereichstyp einer Schrittart (für das automatische Weiterschalten nach dem Aufziehen). */
export function nextFreeType(L, kinds, after = null) {
  const free = regionTypes(L).filter((t) => kinds.includes(t.kind) && !getRegion(L, t.key));
  if (!after) return free[0] ? free[0].key : null;
  const all = regionTypes(L).map((t) => t.key);
  const pos = all.indexOf(after);
  return (free.find((t) => all.indexOf(t.key) > pos) || free[0] || { key: null }).key;
}

// ---------------------------------------------------------------- Schritte des Assistenten

export const STEPS = [
  { id: 'checks', title: 'Prüfpunkte', kinds: ['check'], hint: 'Ein bis drei Rechtecke auf Flächen aufziehen, die sich nie ändern (z. B. Filz neben dem Board), dann „Prüfpunkte lernen“.' },
  { id: 'cards', title: 'Kartenbereiche', kinds: ['card'], hint: 'Für jede Kartenposition ein Rechteck um die ganze Karte aufziehen: Eigene Karte 1 und 2, Board 1 bis 5.' },
  { id: 'face', title: 'Kartenvorderseite und Rang-/Farbfeld', kinds: ['glyph'], hint: 'Eine sichtbare Karte wählen, „Kartenvorderseite lernen“, dann in der vergrößerten Karte das Feld mit dem Rang und das Feld mit der Farbe einrahmen.' },
  { id: 'learn', title: 'Karten beschriften und lernen', kinds: ['card'], hint: 'Karte in der Liste wählen, Beschriftung wie „Ah“ oder „Td“ eingeben, „Karte lernen“. Wiederholen, bis jeder Rang und jede Farbe gelernt ist.' },
  { id: 'numbers', title: 'Zahlen', kinds: ['number'], hint: 'Pot und Stacks einrahmen (optional), einen Bereich wählen, die angezeigte Zahl eintragen, „Zahl lernen“, bis alle Ziffern 0–9 gelernt sind.' },
  { id: 'names', title: 'Namen', kinds: ['name'], hint: 'Namensfelder der Sitze einrahmen (optional), einen Bereich wählen, den angezeigten Namen genau abschreiben, „Namen lernen“.' },
  { id: 'actions', title: 'Aktionen, Button, Textprotokoll, eigener Platz', kinds: ['action', 'button', 'log'], hint: 'Optional für die Gedächtnis-Übernahme: je Sitz das Feld der sichtbaren Aktionsbeschriftung und die Stelle des Dealer-Buttons einrahmen. Ein Aktionsfeld wählen, das angezeigte Wort abschreiben, Typ wählen, „Aktion lernen“; einen Button-Bereich wählen, in dem der Button gerade liegt, „Button lernen“; eigenen Platz wählen. Zeigt der Trainer ein laufendes Textprotokoll (Log-Fenster), dessen Textfläche einrahmen und die Grammatik wählen – es ist die zuverlässigste Quelle für Aktionen und Handgrenzen.' },
  { id: 'control', title: 'Kontrolle', kinds: [], hint: 'Erkennung an mehreren Bildern prüfen: grün = erkannt, gelb = unsicher, grau = leer. Unsichere Bereiche nachkalibrieren.' },
];

/** Stand eines Schritts: { done, optional, missing: [Texte] } – rein aus dem Profil berechnet. */
export function stepStatus(L, id) {
  const st = layoutStatus(L);
  const has = (p) => st.missing.filter((m) => p.test(m));
  switch (id) {
    case 'checks': {
      const pend = checkRects(L), learned = L.checks.length;
      const missing = !pend.length ? ['mindestens ein Prüfpunkt'] : learned < pend.length ? ['Prüfpunkte lernen'] : [];
      return { done: missing.length === 0, optional: false, missing };
    }
    case 'cards': return { done: L.regions.board.length + L.regions.hero.length > 0, optional: false, missing: L.regions.board.length + L.regions.hero.length ? [] : ['mindestens ein Kartenbereich'] };
    case 'face': return { done: !!L.card.face, optional: false, missing: L.card.face ? [] : ['Kartenvorderseite'] };
    case 'learn': { const m = has(/^(Rang|Farbe) /); return { done: m.length === 0, optional: false, missing: m }; }
    case 'numbers': { const m = has(/^Ziffer /); return { done: m.length === 0, optional: true, missing: m }; }
    case 'names': {
      const any = L.regions.seats.some((s) => s.name);
      const learned = Object.keys(L.templates.name || {});
      return { done: !any || learned.length > 0, optional: true, missing: any && !learned.length ? ['Namenszeichen'] : [], learned: learned.sort().join(''), unknown: [...NAME_CHARS].filter((c) => !learned.includes(c)).join('') };
    }
    case 'actions': {
      const anyA = L.regions.seats.some((s) => s.action), anyB = L.regions.seats.some((s) => s.button);
      const missing = [...(anyA && !Object.keys(L.actionWords || {}).length ? ['Aktionswörter'] : []), ...(anyB && !L.buttonColor ? ['Button-Farbe'] : []), ...((anyA || anyB) && L.heroSeat == null ? ['eigener Platz'] : []),
        ...(L.regions.log && !L.logGrammar ? ['Protokollgrammatik'] : []), ...(L.regions.log && !anyB && !(L.tokenColors && L.tokenColors.dealer) ? ['Dealer-Button (für die Platzzuordnung des Protokolls)'] : [])];
      return { done: missing.length === 0, optional: true, missing };
    }
    case 'control': return { done: st.calibrated, optional: false, missing: st.missing };
    default: throw new Error(`Unbekannter Schritt ${id}`);
  }
}

/** Fortschritt über alle Schritte: Anzahl erledigter Schritte (optionale ohne Bereiche zählen als erledigt). */
export const progress = (L) => STEPS.filter((s) => stepStatus(L, s.id).done).length;

// ---------------------------------------------------------------- Kontrolle

/**
 * Erkennungsergebnis eines Bildes (recognizeFrame) je Bereich: [{ key, label, state: 'erkannt'|'unsicher'|'leer', text }].
 * Bei unpassendem Layout ein einziger Eintrag „Layout“ mit Zustand „unpassend“.
 */
export function frameReport(res, L) {
  if (res.layout !== 'passend') return [{ key: 'layout', label: 'Layout', state: 'unpassend', text: 'Layout passt nicht zu diesem Bild' }];
  const out = [];
  const val = (x, f) => (x.state === 'erkannt' ? f(x) : x.state === 'leer' ? '–' : `? ${x.candidate || x.text || ''}`.trim());
  res.hero.forEach((c, i) => out.push({ key: `hero:${i}`, label: labelOf(L, `hero:${i}`), state: c.state, text: val(c, (x) => x.card) }));
  res.board.forEach((c, i) => out.push({ key: `board:${i}`, label: labelOf(L, `board:${i}`), state: c.state, text: val(c, (x) => x.card) }));
  if (res.pot) out.push({ key: 'pot', label: 'Pot', state: res.pot.state, text: val(res.pot, (x) => String(x.value)) });
  res.stacks.forEach((s, i) => { if (s) out.push({ key: `seat:${i}:stack`, label: labelOf(L, `seat:${i}:stack`), state: s.state, text: val(s, (x) => String(x.value)) }); });
  (res.names || []).forEach((n, i) => { if (n) out.push({ key: `seat:${i}:name`, label: labelOf(L, `seat:${i}:name`), state: n.state, text: val(n, (x) => x.name) }); });
  return out;
}

/** Zusammenfassung mehrerer Bildberichte: Zähler je Zustand. */
export function summarizeReports(reports) {
  const c = { erkannt: 0, unsicher: 0, leer: 0, unpassend: 0 };
  for (const rep of reports) for (const e of rep) c[e.state] = (c[e.state] || 0) + 1;
  return c;
}

/** Gleichmäßig verteilte Bildnummern für die Kontrolle (höchstens n, einschließlich erstem und letztem Bild). */
export function sampleFrames(count, n = 6) {
  if (count <= 0) return [];
  if (count <= n) return Array.from({ length: count }, (_, i) => i);
  return [...new Set(Array.from({ length: n }, (_, i) => Math.round((i * (count - 1)) / (n - 1))))];
}
