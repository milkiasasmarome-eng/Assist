// Modul 06 – Layoutprofile (pai.layout/1): trainerabhängige visuelle Merkmale, getrennt von der trainerunabhängigen Spiellogik.
// Alle Bereiche relativ (0..1) zum aufgezeichneten Bildausschnitt. Import nur über validateLayout (Whitelist, Größen- und
// Wertegrenzen), damit manipulierte Profildateien keine unerwarteten Felder oder riesigen Daten einschleusen.

export const LAYOUT_FORMAT = 'pai.layout/1';
const MAX_TEMPLATES = 40;     // je Klasse
export const MAX_NAME_TEMPLATES = 12; // je Namenszeichen (65 Klassen, begrenzt die Profilgröße)
const MAX_SEATS = 8;
const RANKS = '23456789TJQKA', SUITS = 'cdhs', DIGITS = '0123456789';
/** Zeichenklassen für Spielernamen (Whitelist). */
export const NAME_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-';
export const NAME_MAX = 24;

const rect = (r, name) => {
  if (!r || typeof r !== 'object') throw new Error(`${name}: Rechteck fehlt`);
  const o = {};
  for (const k of ['x', 'y', 'w', 'h']) {
    const v = r[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) throw new Error(`${name}.${k}: Wert 0..1 erwartet`);
    o[k] = v;
  }
  if (o.w <= 0 || o.h <= 0 || o.x + o.w > 1.0001 || o.y + o.h > 1.0001) throw new Error(`${name}: Rechteck außerhalb des Bildes`);
  return o;
};
const vecList = (list, len, name, max = MAX_TEMPLATES) => {
  if (!Array.isArray(list) || list.length > max) throw new Error(`${name}: höchstens ${max} Vorlagen`);
  return list.map((v, i) => {
    if (!Array.isArray(v) || v.length !== len || !v.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1)) throw new Error(`${name}[${i}]: ungültige Vorlage`);
    return Float32Array.from(v);
  });
};
export const GLYPH = { rank: [12, 16], suit: [12, 12], digit: [10, 14], name: [12, 16] };
/** 0.5.0 (nach R5): Wortvorlage – ganzes Wort (Name oder Aktionswort), wenn sich Buchstaben berühren. */
export const WORD = [40, 10];
export const MAX_WORDS = 40, MAX_WORD_TEMPLATES = 12;
const glyphLen = (k) => GLYPH[k][0] * GLYPH[k][1];

/** Leeres Profil für einen Trainer (Quelle = Datenquellengruppe; trennt Spieleridentitäten verschiedener Trainer). */
export function newLayout({ id, trainer, name = '', seats = 0 } = {}) {
  if (!id || !trainer) throw new Error('id und trainer erforderlich');
  return {
    format: LAYOUT_FORMAT, id: String(id), trainer: String(trainer), name: String(name), created: new Date().toISOString(),
    regions: { board: [], hero: [], pot: null, seats: Array.from({ length: seats }, () => ({ name: null, stack: null })) },
    card: { rank: { x: 0, y: 0, w: 0.45, h: 0.36 }, suit: { x: 0, y: 0.36, w: 0.45, h: 0.26 }, face: null, faceTol: 45 }, // relativ zur Kartenfläche
    checks: [],
    templates: { rank: {}, suit: {}, digit: {}, name: {} },
    nameFrame: null, // { h, base }: Rahmenhöhe für Namensglyphen relativ zur Bildhöhe, Lage der Grundlinie im Rahmen (erste Beschriftung)
    thresholds: { minScore: 0.72, minMargin: 0.06, nameMinScore: 0.96, nameMinMargin: 0.03 },
  };
}

/** Strenge Prüfung und Normalisierung eines (importierten) Profils. Wirft mit verständlicher Meldung. */
export function validateLayout(x) {
  if (!x || typeof x !== 'object' || x.format !== LAYOUT_FORMAT) throw new Error(`Kein Layoutprofil (${LAYOUT_FORMAT})`);
  const L = newLayout({ id: x.id, trainer: x.trainer, name: x.name });
  if (typeof x.id !== 'string' || x.id.length > 80 || typeof x.trainer !== 'string' || x.trainer.length > 80) throw new Error('id/trainer ungültig');
  if (typeof x.created === 'string') L.created = x.created.slice(0, 40);
  const R = x.regions || {};
  if (!Array.isArray(R.board) || R.board.length > 5) throw new Error('regions.board: höchstens 5 Karten');
  if (!Array.isArray(R.hero) || R.hero.length > 2) throw new Error('regions.hero: höchstens 2 Karten');
  // Kartenbereich optional mit eigenen Rang-/Farbfeldern relativ zum Bereich (z. B. überlappende eigene Karten)
  const cardRect = (r, n) => ({ ...rect(r, n), ...(r.rank ? { rank: rect(r.rank, `${n}.rank`) } : {}), ...(r.suit ? { suit: rect(r.suit, `${n}.suit`) } : {}), ...(r.strip ? { strip: rect(r.strip, `${n}.strip`) } : {}) });
  L.regions.board = R.board.map((r, i) => cardRect(r, `board[${i}]`));
  L.regions.hero = R.hero.map((r, i) => cardRect(r, `hero[${i}]`));
  L.regions.pot = R.pot ? rect(R.pot, 'pot') : null;
  // 0.5.1: sichtbares Textprotokoll des Trainers (optional) und seine Grammatik (src/vision/textlog.js GRAMMARS)
  if (R.log) L.regions.log = rect(R.log, 'log');
  // L-H16: Band, in dem das Board als Kartenreihe gesucht wird (thresholds.boardSearch), für zentrierte bzw. höhenverschobene Boards
  if (R.boardBand) L.regions.boardBand = rect(R.boardBand, 'boardBand');
  if (!Array.isArray(R.seats) || R.seats.length > MAX_SEATS) throw new Error(`regions.seats: höchstens ${MAX_SEATS}`);
  L.regions.seats = R.seats.map((s, i) => ({ name: s && s.name ? rect(s.name, `seats[${i}].name`) : null, stack: s && s.stack ? rect(s.stack, `seats[${i}].stack`) : null,
    // 0.5.0: sichtbare Aktionsbeschriftung und Dealer-Button je Sitz (optional)
    ...(s && s.action ? { action: rect(s.action, `seats[${i}].action`) } : {}), ...(s && s.button ? { button: rect(s.button, `seats[${i}].button`) } : {}), ...(s && s.token ? { token: rect(s.token, `seats[${i}].token`) } : {}) }));
  // Marken (Dealer, Small/Big Blind) je Sitz: kalibrierte Farben
  if (x.tokenColors != null) { L.tokenColors = {}; for (const k of ['dealer', 'sb', 'bb']) { const c = x.tokenColors[k]; if (c == null) continue; if (!Array.isArray(c) || c.length !== 3 || !c.every((v) => typeof v === 'number' && v >= 0 && v <= 255)) throw new Error(`tokenColors.${k}`); L.tokenColors[k] = c.slice(); } }
  // Aktionswörter (sichtbare Beschriftung → Aktionstyp), eigener Platz, Button-Farbe, feste Blinds (nur wenn der Trainer sie fest anzeigt)
  const TYPES = ['fold', 'check', 'call', 'bet', 'raise', 'sb', 'bb'];
  if (x.actionWords != null) {
    if (typeof x.actionWords !== 'object' || Object.keys(x.actionWords).length > 24) throw new Error('actionWords ungültig');
    L.actionWords = {};
    for (const [w, t] of Object.entries(x.actionWords)) { if (!/^[A-Za-z0-9_.-]{1,16}$/.test(w) || !TYPES.includes(t)) throw new Error(`actionWords: ${w}`); L.actionWords[w] = t; }
  }
  // 0.6.0: nur die Form der Kennung wird hier geprüft; ob die Grammatik verfügbar ist, entscheidet das Adapterverzeichnis beim Auswerten
  if (x.logGrammar != null) { if (typeof x.logGrammar !== 'string' || !/^[a-z0-9.-]{1,40}$/.test(x.logGrammar)) throw new Error('logGrammar ungültig'); L.logGrammar = x.logGrammar; }
  if (x.heroSeat != null) { if (!Number.isInteger(x.heroSeat) || x.heroSeat < 0 || x.heroSeat >= L.regions.seats.length) throw new Error('heroSeat ungültig'); L.heroSeat = x.heroSeat; }
  if (x.buttonColor != null) { if (!Array.isArray(x.buttonColor) || x.buttonColor.length !== 3 || !x.buttonColor.every((v) => typeof v === 'number' && v >= 0 && v <= 255)) throw new Error('buttonColor ungültig'); L.buttonColor = x.buttonColor.slice(); }
  const C = x.card || {};
  L.card.rank = rect(C.rank, 'card.rank'); L.card.suit = rect(C.suit, 'card.suit');
  L.card.face = Array.isArray(C.face) && C.face.length === 3 && C.face.every((v) => typeof v === 'number' && v >= 0 && v <= 255) ? C.face.slice() : null;
  L.card.faceTol = typeof C.faceTol === 'number' && C.faceTol > 0 && C.faceTol <= 255 ? C.faceTol : 45;
  // Streifen (relativ zum Kartenbereich), an dem die Vorderseitenfarbe geprüft wird – je Trainer wählbar (z. B. ohne Bildfelder)
  if (C.faceStrip) L.card.faceStrip = rect(C.faceStrip, 'card.faceStrip');
  if (!Array.isArray(x.checks) || x.checks.length > 8) throw new Error('checks: höchstens 8');
  L.checks = x.checks.map((c, i) => ({ rect: rect(c.rect, `checks[${i}]`), color: (Array.isArray(c.color) && c.color.length === 3 && c.color.every((v) => typeof v === 'number' && v >= 0 && v <= 255)) ? c.color.slice() : (() => { throw new Error(`checks[${i}].color`); })(), tol: typeof c.tol === 'number' && c.tol > 0 && c.tol <= 255 ? c.tol : 40 }));
  const T = x.templates || {};
  for (const [kind, labels] of [['rank', RANKS], ['suit', SUITS], ['digit', DIGITS], ['name', NAME_CHARS]]) {
    const src = T[kind] || {};
    if (typeof src !== 'object' || Array.isArray(src)) throw new Error(`templates.${kind}: Objekt erwartet`);
    for (const k of Object.keys(src)) {
      if (k.length !== 1 || !labels.includes(k)) throw new Error(`templates.${kind}: unbekannte Klasse "${k}"`);
      L.templates[kind][k] = vecList(src[k], glyphLen(kind), `templates.${kind}.${k}`, kind === 'name' ? MAX_NAME_TEMPLATES : MAX_TEMPLATES);
    }
  }
  // 0.5.0: Wortvorlagen (ganzes Wort) mit Seitenverhältnis
  if (x.words != null) {
    if (typeof x.words !== 'object' || Array.isArray(x.words) || Object.keys(x.words).length > MAX_WORDS) throw new Error('words ungültig');
    L.words = {};
    for (const [w, e] of Object.entries(x.words)) {
      if (typeof w !== 'string' || w.length < 1 || w.length > NAME_MAX || !/^[A-Za-z0-9_.-]+( [A-Za-z0-9_.-]+)*$/.test(w)) throw new Error(`words: ungültiges Wort "${w}"`);
      if (!e || typeof e.aspect !== 'number' || !(e.aspect > 0 && e.aspect < 40)) throw new Error(`words.${w}.aspect`);
      L.words[w] = { aspect: e.aspect, t: vecList(e.t, WORD[0] * WORD[1], `words.${w}.t`, MAX_WORD_TEMPLATES) };
    }
  }
  if (x.nameFrame != null) {
    const h = x.nameFrame && x.nameFrame.h;
    if (typeof h !== 'number' || !Number.isFinite(h) || h <= 0 || h > 1) throw new Error('nameFrame.h: Wert 0..1 erwartet');
    L.nameFrame = { h };
    // 0.5.0: Lückenschwelle für Leerzeichen (relativ zur Rahmenhöhe), gelernt an einer Beschriftung mit Leerzeichen
    if (typeof x.nameFrame.spaceGap === 'number' && x.nameFrame.spaceGap > 0 && x.nameFrame.spaceGap < 5) L.nameFrame.spaceGap = x.nameFrame.spaceGap;
    const base = x.nameFrame.base;
    if (base != null) {
      if (typeof base !== 'number' || !Number.isFinite(base) || base < 0 || base > 1) throw new Error('nameFrame.base: Wert 0..1 erwartet');
      L.nameFrame.base = base;
    }
  }
  const th = x.thresholds || {};
  for (const k of ['minScore', 'nameMinScore']) if (typeof th[k] === 'number' && th[k] > 0 && th[k] < 1) L.thresholds[k] = th[k];
  for (const k of ['minMargin', 'nameMinMargin']) if (typeof th[k] === 'number' && th[k] >= 0 && th[k] < 1) L.thresholds[k] = th[k];
  // Handarchiv (L-H09): optionale Lückenschwelle für Zahlen (relativ zur Ziffernhöhe); fehlt sie, gilt der ganze Bereich als Zahl
  if (th.numberGap !== undefined) { if (typeof th.numberGap !== 'number' || !(th.numberGap > 0 && th.numberGap < 5)) throw new Error('thresholds.numberGap: Wert zwischen 0 und 5 erwartet'); L.thresholds.numberGap = th.numberGap; }
  // Handarchiv (L-H10): Zeilensuche im Zahlenbereich und feste Zahl der Nachkommastellen (beides optional)
  if (th.numberLineSearch !== undefined) { if (typeof th.numberLineSearch !== 'boolean') throw new Error('thresholds.numberLineSearch: true/false erwartet'); L.thresholds.numberLineSearch = th.numberLineSearch; }
  if (th.boardSearch !== undefined) {
    if (typeof th.boardSearch !== 'boolean') throw new Error('thresholds.boardSearch: true/false erwartet');
    if (th.boardSearch && !(R.boardBand && R.board.length)) throw new Error('thresholds.boardSearch verlangt regions.boardBand und regions.board (Kartengröße)');
    L.thresholds.boardSearch = th.boardSearch;
  }
  if (th.numberDecimals !== undefined) { if (!Number.isInteger(th.numberDecimals) || th.numberDecimals < 1 || th.numberDecimals > 3) throw new Error('thresholds.numberDecimals: 1–3 erwartet'); L.thresholds.numberDecimals = th.numberDecimals; }

  return L;
}

/** Export als JSON-taugliches Objekt (Float32Array → Zahlenlisten, 4 Nachkommastellen). */
export function exportLayout(L) {
  const T = {};
  for (const kind of Object.keys(L.templates)) { T[kind] = {}; for (const [k, list] of Object.entries(L.templates[kind])) T[kind][k] = list.map((v) => Array.from(v, (x) => Math.round(x * 1e4) / 1e4)); }
  const W = L.words ? Object.fromEntries(Object.entries(L.words).map(([w, e]) => [w, { aspect: Math.round(e.aspect * 1e4) / 1e4, t: e.t.map((v) => Array.from(v, (x) => Math.round(x * 1e4) / 1e4)) }])) : undefined;
  return { ...L, templates: T, ...(W ? { words: W } : {}) };
}

/** Vollständigkeit eines Profils (für die Anzeige „unterstütztes Layout“). Nie „unterstützt“ ohne Kalibrierung. */
export function layoutStatus(L) {
  const missing = [];
  if (!L.regions.board.length && !L.regions.hero.length) missing.push('Kartenbereiche');
  for (const r of RANKS) if (!(L.templates.rank[r] || []).length) missing.push(`Rang ${r}`);
  for (const s of SUITS) if (!(L.templates.suit[s] || []).length) missing.push(`Farbe ${s}`);
  if (L.regions.pot || L.regions.seats.some((s) => s.stack)) for (const d of DIGITS) if (!(L.templates.digit[d] || []).length) missing.push(`Ziffer ${d}`);
  if (!L.card.face) missing.push('Kartenfarbe (Vorderseite)');
  if (!L.checks.length) missing.push('Layout-Prüfpunkte');
  if (L.regions.seats.some((s) => s.name) && !Object.keys(L.templates.name).length) missing.push('Namenszeichen');
  return { calibrated: missing.length === 0, missing };
}
