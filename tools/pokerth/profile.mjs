// Layoutprofil für PokerTH 1.1.2 (Fenster 1024×600, 6 Spieler, Standardtisch) – wie ein Nutzer es im Kalibrierungsassistenten anlegen
// würde: Bereiche aus den Pixelkoordinaten eines Entwicklungsbilds (Aufzeichnung R1), relativ zum Fenster.
import { newLayout } from '../../src/vision/layout.js';

const W = 1024, H = 600;
const rel = (x, y, w, h) => ({ x: x / W, y: y / H, w: w / W, h: h / H });
const TOP_RIGHT = { x: 0.55, y: 0.07, w: 0.35, h: 0.1 };      // Vorderseite rechts oben (ohne Rang, ohne Bildfeld)
const LEFT_LOW = { x: 0.1, y: 0.72, w: 0.12, h: 0.16 };       // sichtbarer Rest der überlappten ersten eigenen Karte
// Stack-Zeilen: „$“ linksbündig an x0, Ziffern ab x0 + 7, Textmitte yc (Sitzreihenfolge wie im Protokoll: 1 = eigener Platz)
const STACKS = [[486, 378], [279, 378], [72, 343], [72, 87], [279, 52], [486, 52]];
// 0.5.0 (an R4 eingemessen, Entwicklung): Namen (Textanfang x, Textmitte y), Aktionswörter (Mitte), Marken Dealer/SB/BB (Mitte)
const NAMES = [[487, 391], [280, 391], [72, 355], [72, 72], [280, 37], [487, 37]];
const ACTS = [[536, 355], [329, 355], [121, 317], [122, 155], [336, 122], [541, 122]];
const TOKENS = [[453, 305], [246, 305], [39, 268], [40, 160], [246, 124], [454, 129]];

export function pokerthLayout() {
  const L = newLayout({ id: 'pokerth-1.1.2-6max-1024', trainer: 'PokerTH 1.1.2', seats: 6 });
  L.regions.board = [0, 1, 2, 3, 4].map((i) => rel(390 + 55 * i, 174, 54, 81));
  L.regions.hero = [
    { ...rel(500, 290, 28, 81), rank: { x: 0.18, y: 0.06, w: 0.62, h: 0.33 }, suit: { x: 0.18, y: 0.4, w: 0.62, h: 0.24 }, strip: LEFT_LOW },
    { ...rel(524, 290, 54, 81), rank: { x: 0.09, y: 0.06, w: 0.32, h: 0.33 }, suit: { x: 0.09, y: 0.4, w: 0.32, h: 0.26 }, strip: TOP_RIGHT },
  ];
  L.card.rank = { x: 0.02, y: 0.03, w: 0.40, h: 0.42 };
  L.card.suit = { x: 0.02, y: 0.44, w: 0.40, h: 0.30 };
  L.card.faceStrip = TOP_RIGHT;
  L.regions.pot = rel(300, 216, 50, 14);
  L.regions.seats = STACKS.map(([x0, yc], i) => ({
    name: rel(NAMES[i][0] - 2, NAMES[i][1] - 7, 115, 14), stack: rel(x0 + 7, yc - 6, 42, 11), // Stack ohne Rand der Kartenrücken darunter
    action: rel(ACTS[i][0] - 38, ACTS[i][1] - 8, 76, 16), token: rel(TOKENS[i][0] - 8, TOKENS[i][1] - 7, 16, 14),
  }));
  L.heroSeat = 0; // Protokollsitz 1 = „Human Player“
  return L;
}
export const CHECKS = [rel(700, 290, 60, 30), rel(150, 220, 60, 20)]; // Filz ohne wechselnde Inhalte
