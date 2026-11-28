// Synthetische Tischbilder für Modul-06-Tests (keine echten Trainer). Zwei Stile mit unterschiedlicher Auflösung, Farbe, Lage und
// Glyphenform. Zufall über src/core/rng.js (reproduzierbar).
import { Rng } from '../../src/core/rng.js';
import { newLayout } from '../../src/vision/layout.js';
import { learnCard, learnFace, learnCheck, learnNumber } from '../../src/vision/recognize.js';

// 5×7-Bitmaps (Stil A) und abweichende 5×7-Formen (Stil B); '#' = Tinte
const FONT_A = {
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'], 3: ['####.', '....#', '...#.', '..##.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'], 1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'], J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'], K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], ',': ['.....', '.....', '.....', '.....', '.....', '..#..', '.#...'],
};
const FONT_B = { ...FONT_A,
  1: ['.##..', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'], 4: ['#..#.', '#..#.', '#..#.', '#####', '...#.', '...#.', '...#.'],
  7: ['#####', '#...#', '....#', '...#.', '..#..', '..#..', '..#..'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  T: ['#####', '#.#.#', '..#..', '..#..', '..#..', '..#..', '.###.'], J: ['.####', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  A: ['..#..', '.#.#.', '#...#', '#...#', '#####', '#...#', '#...#'], 0: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
};
const SUITS = {
  s: ['...#...', '..###..', '.#####.', '#######', '#######', '...#...', '..###..'], h: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  d: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'], c: ['..###..', '..###..', '#######', '#######', '#######', '...#...', '..###..'],
};
const RED = { h: true, d: true, s: false, c: false };

export const STYLES = {
  A: { W: 800, H: 500, felt: [30, 110, 60], face: [245, 245, 240], black: [20, 20, 20], red: [200, 20, 30], font: FONT_A, scale: 3,
    card: { w: 50, h: 72 }, board: [[250, 200], [306, 200], [362, 200], [418, 200], [474, 200]], hero: [[350, 380], [406, 380]],
    pot: [340, 160, 140, 26], seats: [[60, 60, 120, 26], [620, 60, 120, 26]], text: [235, 235, 235], check: [[20, 450, 60, 30], [700, 450, 60, 30]] },
  B: { W: 1000, H: 625, felt: [20, 40, 110], face: [235, 228, 205], black: [10, 10, 40], red: [210, 40, 60], font: FONT_B, scale: 4,
    card: { w: 64, h: 92 }, board: [[300, 240], [372, 240], [444, 240], [516, 240], [588, 240]], hero: [[430, 470], [502, 470]],
    pot: [420, 190, 190, 34], seats: [[80, 80, 160, 34], [760, 80, 160, 34]], text: [250, 220, 90], check: [[30, 560, 80, 40], [880, 560, 80, 40]] },
};

const blank = (S) => { const d = new Uint8ClampedArray(S.W * S.H * 4); for (let i = 0; i < d.length; i += 4) { d[i] = S.felt[0]; d[i + 1] = S.felt[1]; d[i + 2] = S.felt[2]; d[i + 3] = 255; } return { width: S.W, height: S.H, data: d }; };
const fill = (img, x, y, w, h, c) => { for (let yy = Math.max(0, y); yy < Math.min(img.height, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(img.width, x + w); xx++) { const i = (yy * img.width + xx) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; } };
const bitmap = (img, rows, x, y, s, c) => rows.forEach((r, ry) => [...r].forEach((ch, rx) => { if (ch === '#') fill(img, x + rx * s, y + ry * s, s, s, c); }));

function drawCard(img, S, x, y, card, opts = {}) {
  fill(img, x, y, S.card.w, S.card.h, S.face);
  if (opts.animation) return; // Karte im Aufdecken: Vorderseite ohne Symbole
  const ink = RED[card[1]] ? S.red : S.black;
  const s = Math.max(2, Math.round(S.scale * 0.85));
  bitmap(img, S.font[card[0]], x + 4, y + 4, s, ink);
  bitmap(img, SUITS[card[1]], x + 3, y + 4 + 7 * s + 4, Math.max(2, s - 1), ink);
}
function drawNumber(img, S, rect, value) {
  const [x, y, , h] = rect;
  const txt = value.toLocaleString('en-US');
  const s = Math.max(2, Math.floor((h - 4) / 8));
  let cx = x + 4;
  for (const ch of txt) { bitmap(img, S.font[ch], cx, y + 2, s, S.text); cx += (ch === ',' ? 3 : 6) * s; }
}
function noise(img, rng, amp) {
  for (let i = 0; i < img.data.length; i += 4) for (let k = 0; k < 3; k++) img.data[i + k] = img.data[i + k] + Math.round((rng.float() - 0.5) * 2 * amp);
}

/** Bild eines Zustands: { hero: ['Ah','Kd']|[], board: [...], pot, stacks:[a,b], animation: index|null, jitter } */
export function render(styleName, st, rng) {
  const S = STYLES[styleName];
  const img = blank(S);
  const j = () => (st.jitter ? rng.int(3) - 1 : 0);
  S.board.forEach(([x, y], i) => { if (i < st.board.length) drawCard(img, S, x + j(), y + j(), st.board[i], { animation: st.animation === i }); });
  S.hero.forEach(([x, y], i) => { if (st.hero[i]) drawCard(img, S, x + j(), y + j(), st.hero[i]); });
  if (st.pot != null) drawNumber(img, S, S.pot, st.pot);
  S.seats.forEach((r, i) => { if (st.stacks && st.stacks[i] != null) drawNumber(img, S, r, st.stacks[i]); });
  noise(img, rng, 6);
  return img;
}

/** Relative Rechtecke des Stils (so, wie ein Nutzer sie bei der Kalibrierung festlegen würde). */
export function regionsOf(styleName) {
  const S = STYLES[styleName];
  const rel = (x, y, w, h) => ({ x: x / S.W, y: y / S.H, w: w / S.W, h: h / S.H });
  return {
    board: S.board.map(([x, y]) => rel(x - 2, y - 2, S.card.w + 4, S.card.h + 4)),
    hero: S.hero.map(([x, y]) => rel(x - 2, y - 2, S.card.w + 4, S.card.h + 4)),
    pot: rel(...S.pot), seats: S.seats.map((r) => ({ name: null, stack: rel(...r) })),
    checks: S.check.map((r) => rel(...r)),
    // Rang- und Farbfeld innerhalb des Kartenrechtecks (Karte + 2 px Rand), aus der Zeichengeometrie des Stils
    // (relativ zur Kartenfläche selbst, wie im Profil vorgesehen)
    ...(() => { const s = Math.max(2, Math.round(S.scale * 0.85)), cw = S.card.w, ch = S.card.h;
      return { cardRank: { x: 0, y: 0, w: (4 + 5 * s + 3) / cw, h: (4 + 7 * s + 2) / ch },
        cardSuit: { x: 0, y: (4 + 7 * s + 2) / ch, w: (3 + 7 * (s - 1) + 3) / cw, h: (7 * (s - 1) + 4) / ch } }; })(),
  };
}

const DECK = [...'23456789TJQKA'].flatMap((r) => [...'cdhs'].map((s) => r + s));

/** Folge von Händen als Bildzustände mit Wahrheit. Jede sichtbare Lage dauert `hold` Bilder; Animationsbilder beim Aufdecken. */
export function handSequence(seed, nHands, { hold = 3, conflictHand = -1 } = {}) {
  const rng = new Rng(seed);
  const states = [], truth = [];
  let t = 0, stacks = [10000, 10000];
  for (let h = 0; h < nHands; h++) {
    const deck = rng.shuffle(DECK.slice());
    const hero = [deck[0], deck[1]], full = deck.slice(2, 7);
    const streets = [0, 3, 4, 5].slice(0, 1 + rng.int(4));
    let pot = 150;
    const push = (st, n = hold) => { for (let k = 0; k < n; k++) { states.push({ t, ...st, jitter: true }); t += 400; } };
    for (const n of streets) {
      const bet = Math.min(100 * (1 + rng.int(20)), Math.max(0, Math.min(...stacks) - 100));
      stacks = stacks.map((s) => s - bet); pot += 2 * bet;
      if (n > 0) push({ hero, board: full.slice(0, n - 1), pot, stacks, animation: null, extra: full[n - 1] }, 0);
      if (n > 0) push({ hero, board: full.slice(0, n), pot, stacks, animation: n - 1 }, 1); // Aufdeck-Animation
      push({ hero, board: full.slice(0, n), pot, stacks, animation: null });
    }
    if (h === conflictHand) { const b = full.slice(0, 3); b[1] = deck[10]; push({ hero, board: b, pot, stacks, animation: null }); }
    push({ hero: [], board: [], pot: null, stacks, animation: null }, 2); // Hand beendet
    truth.push({ hero: hero.join(''), board: full.slice(0, streets[streets.length - 1]), conflict: h === conflictHand });
    if (stacks[0] < 3000) stacks = [10000, 10000];
  }
  return { states, truth };
}

/** Kalibrierung wie durch einen Nutzer: Bereiche festlegen, an beschrifteten Bildern lernen (je Klasse höchstens 3 Vorlagen). */
export function calibrateSynthetic(style, seed) {
  const R = regionsOf(style);
  const L = newLayout({ id: `synth-${style}`, trainer: `Synthetisch ${style}`, seats: 2 });
  L.regions.board = R.board; L.regions.hero = R.hero; L.regions.pot = R.pot; L.regions.seats = R.seats;
  L.card.rank = R.cardRank; L.card.suit = R.cardSuit;
  const rng = new Rng(seed);
  const { states } = handSequence(seed, 40, { hold: 1 });
  let first = true;
  const count = (kind, k) => (L.templates[kind][k] || []).length;
  for (const st of states) {
    if (st.animation != null || !st.hero.length) continue;
    const img = render(style, st, rng);
    if (first) { for (const c of R.checks) learnCheck(img, c, L); learnFace(img, R.hero[0], L); first = false; }
    st.hero.forEach((c, i) => { if (count('rank', c[0]) < 3 || count('suit', c[1]) < 3) learnCard(img, R.hero[i], c, L); });
    st.board.forEach((c, i) => { if (count('rank', c[0]) < 3 || count('suit', c[1]) < 3) learnCard(img, R.board[i], c, L); });
    if (st.pot != null && [...String(st.pot)].some((d) => count('digit', d) < 3)) learnNumber(img, R.pot, st.pot.toLocaleString('en-US'), L);
  }
  return L;
}

