// Handarchiv – Erkennung im Bild und Protokollnummern: Kartenreihen-Suche für zentrierte bzw. höhenverschobene Boards (L-H16) und
// lückenlose Zeilennummern bei je Hand neu beginnendem Protokoll (L-H15). Synthetische Bilder, keine Aufzeichnungen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardRow, recognizeBoard, recognizeCard, learnCard, trimEdgeInk } from '../../src/vision/recognize.js';
import { validateLayout, exportLayout } from '../../src/vision/layout.js';
import { compileGrammar } from '../../src/layouts/grammar.js';
import { mergeWindows, segmentHands } from '../../src/vision/textlog.js';

const here = (p) => new URL(p, import.meta.url);
const W = 400, H = 200, FELT = [20, 90, 60], FACE = [240, 240, 232], INK = [20, 20, 20];

/** leeres Bild (Filz) und Rechteck-Zeichner */
function canvas() {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) data.set([...FELT, 255], i * 4);
  const img = { width: W, height: H, data };
  img.fill = (x, y, w, h, c) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) data.set([...c, 255], (yy * W + xx) * 4); return img; };
  img.card = (x, y, w = 38, h = 54) => img.fill(x, y, w, h, FACE).fill(x + 12, y + 10, 14, 18, INK);
  return img;
}

// Band 300×120 px ab (50, 40); Plätze 40×56 px (Karte 38×54 mit Rand)
const layout = (search = true) => ({
  regions: {
    boardBand: { x: 50 / W, y: 40 / H, w: 300 / W, h: 120 / H },
    board: Array.from({ length: 5 }, (_, i) => ({ x: (60 + 40 * i) / W, y: 50 / H, w: 40 / W, h: 56 / H })),
  },
  card: { face: FACE, faceTol: 45, faceStrip: { x: 0.1, y: 0.88, w: 0.8, h: 0.08 } },
  thresholds: { boardSearch: search },
});
const px = (r) => ({ x: Math.round(r.x * W), y: Math.round(r.y * H), w: Math.round(r.w * W), h: Math.round(r.h * H) });

test('HA-B1 Kartenreihe (L-H16): zentrierte und höhenverschobene Karten gefunden; Schrift darüber, Rand, Breite, Höhe, Anzahl sicher', () => {
  const L = layout();
  // drei zentrierte Karten (Flop auf den mittleren Plätzen), Bereich wie ein Platz: Karte mittig mit 1 px Rand
  const flop = boardRow(canvas().card(130, 60).card(170, 60).card(210, 60), L);
  assert.deepEqual(flop.rects.map(px), [{ x: 129, y: 59, w: 40, h: 56 }, { x: 169, y: 59, w: 40, h: 56 }, { x: 209, y: 59, w: 40, h: 56 }]);
  // dieselbe Reihe 35 px tiefer (Pot-Schild sichtbar)
  assert.deepEqual(boardRow(canvas().card(130, 95).card(170, 95).card(210, 95), L).rects.map((r) => px(r).y), [94, 94, 94]);
  // helle Schrift über der Karte (durch Filz getrennt) verlängert die Karte nicht (D2b: „Höhe 92 px“ vor der Korrektur)
  const label = boardRow(canvas().fill(172, 46, 30, 4, FACE).card(130, 60).card(170, 60).card(210, 60), L);
  assert.deepEqual(label.rects.map(px), flop.rects.map(px));
  // kein Board
  assert.deepEqual(boardRow(canvas(), L), { rects: [] });
  // unsicher statt geraten
  assert.match(boardRow(canvas().fill(130, 60, 80, 54, FACE), L).unsicher, /Breite 80/); // zwei verschmolzene Karten
  assert.match(boardRow(canvas().card(50, 60), L).unsicher, /Rand/); // abgeschnitten am Bandrand
  assert.match(boardRow(canvas().card(130, 106), L).unsicher, /Rand/); // unten abgeschnitten
  assert.match(boardRow(canvas().card(130, 60, 38, 30), L).unsicher, /Höhe 30/); // zu flach für eine Karte
  const six = canvas(); for (let i = 0; i < 6; i++) six.card(70 + 40 * i, 60);
  assert.match(boardRow(six, L).unsicher, /mehr als fünf/);
  assert.match(boardRow(canvas().card(130, 60), { ...L, card: { ...L.card, face: null } }).unsicher, /nicht kalibriert/);
});

test('HA-B2 Board mit Suche: gefundene Karte nie „leer“, unsichere Reihe ⇒ alle Plätze unsicher, ohne Suche feste Plätze', () => {
  // Randstreifen (Mitte der Karte) abgedunkelt: Kartenform gefunden, Kartenfarbe passt nicht ⇒ unsicher, restliche Plätze leer
  const L = layout(); L.card = { ...L.card, faceStrip: { x: 0.1, y: 0.45, w: 0.8, h: 0.1 } };
  const dim = canvas().fill(130, 60, 38, 54, FACE).fill(140, 84, 20, 7, INK);
  const b = recognizeBoard(dim, L);
  assert.equal(b.length, 5);
  assert.deepEqual(b.map((c) => c.state), ['unsicher', 'leer', 'leer', 'leer', 'leer']);
  assert.match(b[0].reason, /Kartenform gefunden/);
  const wide = recognizeBoard(canvas().fill(130, 60, 80, 54, FACE), layout());
  assert.deepEqual(wide.map((c) => c.state), Array(5).fill('unsicher'));
  assert.ok(wide.every((c) => /Breite/.test(c.reason) && c.card === null));
  // ohne Suche: feste Plätze (leeres Bild ⇒ fünf leere Plätze)
  assert.deepEqual(recognizeBoard(canvas(), layout(false)).map((c) => c.state), Array(5).fill('leer'));
});

test('HA-B3 Layoutprofil: boardSearch nur mit boardBand, nur true/false; Band übersteht Export/Import', () => {
  const P = JSON.parse(readFileSync(here('../../src/layouts/pokertrainer-2.1/profil.json'), 'utf8'));
  const L = validateLayout(P);
  assert.equal(L.thresholds.boardSearch, true);
  assert.deepEqual(L.regions.boardBand, P.regions.boardBand);
  const again = validateLayout(JSON.parse(JSON.stringify(exportLayout(L))));
  assert.deepEqual(again.regions.boardBand, P.regions.boardBand);
  assert.equal(again.thresholds.boardSearch, true);
  const noBand = JSON.parse(JSON.stringify(P)); delete noBand.regions.boardBand;
  assert.throws(() => validateLayout(noBand), /boardSearch verlangt regions\.boardBand/);
  const notBool = JSON.parse(JSON.stringify(P)); notBool.thresholds.boardSearch = 'ja';
  assert.throws(() => validateLayout(notBool), /true\/false/);
  const outside = JSON.parse(JSON.stringify(P)); outside.regions.boardBand = { x: 0.9, y: 0.3, w: 0.3, h: 0.1 };
  assert.throws(() => validateLayout(outside), /boardBand/);
});

test('HA-B5 Kartenfeld (L-H18): fremde Tinte am Feldrand (Spitze des Pik-Symbols im Rangfeld) verfälscht den Rang nicht', () => {
  // trimEdgeInk: Lauf am unteren Rand, durch leere Zeile getrennt ⇒ entfernt; einzelner Lauf oder tintenreichster Lauf am Rand bleibt
  const grid = (rows) => ({ w: rows[0].length, h: rows.length, v: Float32Array.from(rows.join('').split('').map((c) => (c === '#' ? 1 : 0))) });
  const g = grid(['.###.', '.#.#.', '.###.', '.....', '..#..']);
  assert.equal(trimEdgeInk(g, 0.5), 1);
  assert.deepEqual([...g.v.slice(20)], [0, 0, 0, 0, 0]);
  const one = grid(['.###.', '.#.#.', '.###.']); assert.equal(trimEdgeInk(one, 0.5), 0);
  const big = grid(['..#..', '.....', '#####', '#####']); assert.equal(trimEdgeInk(big, 0.5), 1); // kleiner Randlauf oben fällt weg
  assert.deepEqual([...big.v.slice(0, 5)], [0, 0, 0, 0, 0]);
  // Karte 48×80 px: Rangfeld Zeilen 12–46, Farbfeld ab Zeile 45; Pik reicht mit der Spitze ins Rangfeld, Kreuz nicht
  const L = { card: { rank: { x: 0.02, y: 0.03, w: 0.4, h: 0.42 }, suit: { x: 0.02, y: 0.44, w: 0.4, h: 0.3 }, face: FACE, faceTol: 45, faceStrip: { x: 0.55, y: 0.07, w: 0.35, h: 0.1 } },
    templates: { rank: {}, suit: {} }, thresholds: { minScore: 0.72, minMargin: 0.06 } };
  const r = { x: 10 / W, y: 10 / H, w: 48 / W, h: 80 / H };
  const card = (rank, suit) => {
    const img = canvas().fill(10, 10, 48, 80, FACE);
    if (rank === 'A') img.fill(14, 15, 12, 3, INK).fill(14, 15, 3, 23, INK).fill(23, 15, 3, 23, INK).fill(14, 26, 12, 3, INK);
    else img.fill(14, 15, 3, 23, INK).fill(17, 24, 4, 4, INK).fill(21, 15, 4, 9, INK).fill(21, 28, 4, 10, INK);
    if (suit === 's') img.fill(19, 43, 2, 3, INK).fill(16, 46, 8, 12, INK); // Spitze in Zeilen 43–45 (im Rangfeld)
    else img.fill(15, 49, 10, 12, INK);
    return img;
  };
  learnCard(card('A', 'c'), r, 'Ac', L); learnCard(card('K', 'c'), r, 'Kc', L); learnCard(card('K', 's'), r, 'Ks', L);
  assert.equal(recognizeCard(card('A', 's'), r, L).card, 'As');
  assert.equal(recognizeCard(card('K', 's'), r, L).card, 'Ks');
  assert.equal(recognizeCard(card('A', 'c'), r, L).card, 'Ac');
});

const PT = JSON.parse(readFileSync(here('../../src/layouts/pokertrainer-2.1/grammatik.json'), 'utf8'));
const G = compileGrammar(PT);
const lines = (arr, frame = 1) => arr.map((text) => ({ text, frame }));

test('HA-G11 Protokoll je Hand neu nummeriert (L-H15): Grammatikangaben geprüft, Nummernsprung ⇒ Lücke mit Straße, Neubeginn ⇒ Handgrenze', () => {
  // ungültige Angaben werden vollständig abgelehnt
  assert.throws(() => compileGrammar({ ...PT, protokoll: 'ja' }), /protokoll/);
  assert.throws(() => compileGrammar({ ...PT, protokoll: { neuJeHand: true } }), /neuJeHand verlangt zeilennummer/);
  assert.throws(() => compileGrammar({ ...PT, protokoll: { zeilennummer: '^\\d+\\.' } }), /Gruppe/);
  assert.throws(() => compileGrammar({ ...PT, protokoll: { zeilennummer: '^(\\d+)\\.', neuJeHand: 'ja' } }), /protokoll/);
  assert.throws(() => compileGrammar({ ...PT, protokoll: { zeilennummer: '^(\\d+)\\.', zeitlimit: 3 } }), /protokoll/);
  // OCR-Varianten von „zurück“ (D2b: zuriick, zurlck, zurick) sind dieselbe Rückgabezeile
  for (const v of ['zurück', 'zuriick', 'zurlck', 'zurick']) {
    const [h] = segmentHands({ lines: lines(['1. Hand #9 · Button: Vivi', `2. Nicht gecallter Einsatz 3,00 ${v} an Vivi`]), gaps: [], boundaries: [] }, { grammar: G });
    assert.deepEqual(h.rows.map((r) => [r.name, r.act, r.amount]), [['Vivi', 'win', 300]], v);
  }
  const hands = segmentHands({
    lines: lines([
      '1. Hand #5 · Button: Hanna', '2. Du postet Small Blind 0,50', '3. Hedda postet Big Blind 1,00', '4. Vivi: Fold',
      '7. Flop: 2c 7d 9h', '8. Hedda: Check',                                      // Zeilen 5–6 nicht gesehen (Schnelldurchlauf)
      '1. Hand #6 · Button: Du', '2. Hedda postet Small Blind 0,50', '3. Vivi postet Big Blind 1,00', '4. Du: Fold',
      '3. Hand #7 · Button: Hedda', '4. Vivi: Fold',                               // Kopf nicht Zeile 1 ⇒ Handanfang fehlt
    ]), gaps: [], boundaries: [],
  }, { grammar: G });
  assert.deepEqual(hands.map((h) => h.hand), [5, 6, 7]);
  assert.equal(hands[0].gap, true);
  assert.deepEqual(hands[0].numberJumps, [[4, 7]]);
  assert.deepEqual([...new Set(hands[0].gapStreets)].sort(), [0, 1]); // vor der Flop-Zeile: Preflop und Flop betroffen
  assert.equal(hands[1].gap, false);
  assert.deepEqual(hands[1].numberJumps, []);
  assert.equal(hands[2].gap, true);
  assert.deepEqual(hands[2].numberJumps, [[null, 3]]);
  assert.deepEqual(hands[2].gapStreets, [0]);
  // Fensterfolge: neue Hand ab Zeile 1 ist eine Grenze, ein nicht anschließendes Fenster mitten in der Hand eine Lücke
  const m = mergeWindows([
    { frame: 1, lines: ['1. Hand #5 · Button: Hanna', '2. Du postet Small Blind 0,50', '3. Hedda postet Big Blind 1,00'] },
    { frame: 2, lines: ['1. Hand #6 · Button: Du', '2. Hedda postet Small Blind 0,50'] },
    { frame: 3, lines: ['5. Du: Fold', '6. Vivi: Call 1,00'] },
  ], { grammar: G });
  assert.deepEqual(m.boundaries, [3]);
  assert.deepEqual(m.gaps, [5]);
  // ohne Angabe „protokoll“ bleibt das bisherige Verhalten (jeder nicht anschließende Neubeginn ist eine Lücke)
  const { protokoll, ...ohne } = PT;
  const m0 = mergeWindows([
    { frame: 1, lines: ['1. Hand #5 · Button: Hanna', '2. Du postet Small Blind 0,50'] },
    { frame: 2, lines: ['1. Hand #6 · Button: Du', '2. Hedda postet Small Blind 0,50'] },
  ], { grammar: compileGrammar(ohne) });
  assert.deepEqual([m0.boundaries, m0.gaps], [[], [2]]);
});
