// PAI 0.5.1 – Auswertung des sichtbaren Textprotokolls (src/vision/textlog.js), ohne OCR: Fenster mit Lesefehlern, Überlappung,
// Lücken, Platz-Zuordnung, Regelprüfung. Echte Daten: Machbarkeitsnachweis auf R5/R6 (docs/BILDERKENNUNG_URSACHEN_0.5.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeWindows, segmentHands, handFromTextlog, endStacks, parseLine, registerGrammar } from '../../src/vision/textlog.js';
import { GRAMMAR } from '../../src/data/adapters/pokerth-textlog.js';
// 0.6.0: die Grammatik kommt vom Adapter (kein trainerspezifischer Standard im Kern)
const G = registerGrammar(GRAMMAR);
import { validateHand } from '../../src/data/hand.js';

// Eine Hand (6 Plätze, Button Platz 2 ⇒ SB Platz 3 = „Player 3“, BB „Player 4“), wie PokerTH sie protokolliert
const LOG = [
  '## Game: 1 | Hand: 7 ##',
  'Player 3 posts small blind ($20)', 'Player 4 posts big blind ($40)',
  'Player 5 folds.', 'Human Player calls $40.', 'Player 1 folds.', 'Player 2 calls $40.', 'Player 3 calls $20.', 'Player 4 checks.',
  '--- Flop --- [J♦,Q♦,8♣]', 'Player 3 checks.', 'Player 4 bets $80.', 'Human Player calls $80.', 'Player 2 folds.', 'Player 3 folds.',
  '--- Turn --- [J♦,Q♦,8♣,2s]', 'Player 4 checks.', 'Human Player checks.',
  '--- River --- [J♦,Q♦,8♣,2s,3h]', 'Player 4 checks.', 'Human Player checks.',
  'Player 4 shows [Ah,Kd] - "High Card"', 'Human Player shows [Jc,Th] - "One Pair, Jacks"', 'Human Player wins $320',
  '## Game: 1 | Hand: 8 ##', 'Player 4 posts small blind ($20)',
];
const windows = (lines, size = 10, noise = () => (x) => x) => {
  const out = [];
  for (let end = 3, f = 0; end <= lines.length; end += 2, f++) out.push({ frame: 1000 * (f + 1), lines: lines.slice(Math.max(0, end - size), end).map(noise(f)) });
  return out;
};
// typische Lesefehler: oberste Zeile halb verdeckt, „big“ als „hig“, Satzzeichen, Straßenzeilen mit falschen Farbsymbolen
const ocrNoise = (f) => (x, i) => (i === 0 && f % 2 ? x.slice(0, 6) + '~' + x.slice(9) : x).replace('big', f % 3 ? 'hig' : 'big').replace('--- Flop ---', f % 2 ? 'co Flop' : '--- Flop ---').replace(/[♦♣]/g, f % 2 ? 'e' : '4');

test('V5-TL1 Fenster mit Lesefehlern ⇒ vollständige Zeilenfolge, beste Lesart je Zeile, Hände an den Köpfen getrennt', () => {
  const m = mergeWindows(windows(LOG, 10, ocrNoise), { grammar: G });
  assert.equal(m.gaps.length, 0);
  const segs = segmentHands(m, { grammar: G });
  assert.deepEqual(segs.map((s) => s.hand), [7, 8]);
  const h7 = segs[0];
  assert.equal(h7.unparsed, 0);
  assert.equal(h7.rows.filter((r) => r.street === 0).length, 8);
  assert.deepEqual(h7.rows.filter((r) => r.action === 'posts big blind').map((r) => [r.name, r.amount]), [['Player 4', 40]]);
  assert.equal(h7.rows.find((r) => r.action === 'wins').amount, 320);
  assert.equal(parseLine('Player 4 posts hig blind ($40)', G).action, 'posts big blind');
  assert.equal(parseLine('Player 1 has [Jc 9h] - "Full House"', G).kind, 'info');
  assert.equal(parseLine('Player 1 bets $1,240.', G).amount, 1240);
});

test('V5-TL2 Hand bilden: Plätze über Button/Blind-Reihenfolge, Stacks aus Bild bzw. Fortschreibung, Regelprüfung; Widersprüche abgelehnt', () => {
  const [seg] = segmentHands(mergeWindows(windows(LOG), { grammar: G }), { grammar: G });
  const stacks = [5000, 4000, 3000, 2000, 6000, 7000];
  const img = { stacks, button: 2, board: ['Jd', 'Qd', '8c', '2s', '3h'] };
  const r = handFromTextlog(seg, img, { trainer: 'PokerTH 1.1.2', recording: 'abc' });
  assert.ok(r.ok, JSON.stringify(r.reasons));
  assert.ok(validateHand(r.hand).ok);
  assert.equal(r.hand.source.via, 'bildauswertung-textprotokoll'); assert.equal(r.hand.source.ns, 'visuell-pokerth-1.1.2');
  assert.deepEqual(r.hand.seats.map((s) => [s.seat, s.name]), [[0, 'Human Player'], [1, 'Player 1'], [2, 'Player 2'], [3, 'Player 3'], [4, 'Player 4'], [5, 'Player 5']]);
  assert.deepEqual([...endStacks(r.hand)].find(([n]) => n === 'Human Player'), ['Human Player', 5000 - 40 - 80 + 320]);
  // Fortschreibung statt Bildwert (Bild unsicher = -1); Widerspruch Bild ↔ Fortschreibung ⇒ abgelehnt
  const carry = new Map([['Human Player', 5000]]);
  assert.ok(handFromTextlog(seg, { ...img, stacks: [-1, ...stacks.slice(1)] }, { trainer: 'PokerTH 1.1.2', recording: 'abc', carry, seatMap: r.seatMap }).ok); // Platz aus der Partie, Stack fortgeschrieben
  assert.ok(!handFromTextlog(seg, { ...img, stacks: [-1, ...stacks.slice(1)] }, { trainer: 'PokerTH 1.1.2', recording: 'abc', carry }).ok, 'ohne Partie-Zuordnung zählt ein unsicheres Feld nicht als belegt');
  assert.match(handFromTextlog(seg, img, { trainer: 'x', recording: 'abc', carry: new Map([['Human Player', 4999]]) }).reasons[0], /Fortschreibung/);
  // Board der erreichten Straße fehlt ⇒ abgelehnt (unbekannt bleibt unbekannt)
  assert.ok(!handFromTextlog(seg, { ...img, board: ['Jd', 'Qd', '8c'] }, { trainer: 'x', recording: 'abc' }).ok);
  // Platz widerspricht der Partie (seatMap) ⇒ abgelehnt
  assert.match(handFromTextlog(seg, img, { trainer: 'x', recording: 'abc', seatMap: new Map([['Player 4', 2]]) }).reasons[0], /widerspricht der Partie/);
  // Dealer-Marke fehlt ⇒ abgelehnt
  assert.ok(!handFromTextlog(seg, { ...img, button: null }, { trainer: 'x', recording: 'abc' }).ok);
});

test('V5-TL3 Lücke zwischen zwei Bildern und unlesbare Aktionszeile ⇒ Hand unvollständig', () => {
  const w = windows(LOG);
  const gap = [...w.slice(0, 2), ...w.slice(6)]; // dazwischen fehlen mehr Zeilen, als ein Fenster zeigt
  const m = mergeWindows(gap, { grammar: G });
  assert.ok(m.gaps.length >= 1);
  const [seg] = segmentHands(m, { grammar: G });
  assert.equal(seg.gap, true);
  const r = handFromTextlog(seg, { stacks: [5000, 4000, 3000, 2000, 6000, 7000], button: 2, board: ['Jd', 'Qd', '8c', '2s', '3h'] }, { trainer: 'x', recording: 'abc' });
  assert.ok(!r.ok); assert.ok(r.reasons.includes('Lücke im Textprotokoll'));
  const bad = segmentHands(mergeWindows(windows(LOG.map((l) => l.replace('Player 2 calls $40.', 'Player 2 calls $4O.'))), { grammar: G }), { grammar: G });
  assert.equal(bad[0].unparsed, 1);
});

test('V5-TL4 nach R7: verlesene Straßenzeile (Kartenklammer ohne Aktionswort) ⇒ nächste Straße; River nicht mit Turn verwechselt', () => {
  const L2 = LOG.map((l) => l.replace('--- Turn --- [J♦,Q♦,8♣,2s]', 'co Turm [J4,Q4 8& 2s]').replace('--- River --- [J♦,Q♦,8♣,2s,3h]', 'Rivero [J4 Q4 84 2s 3h)'));
  const [seg] = segmentHands(mergeWindows(windows(L2), { grammar: G }), { grammar: G });
  assert.deepEqual(seg.rows.filter((r) => r.name === 'Human Player').map((r) => r.street), [0, 1, 2, 3, 4, 4]); // shows und wins
  assert.equal(parseLine('Player 1 has [Ke, 74] - "Two Pair"', G).kind, 'info');
  assert.equal(parseLine('[Ke, 74] - "Two Pair', G), null, 'Fortsetzungszeile mit Anführungszeichen ist keine Straße');
  const r = handFromTextlog(seg, { stacks: [5000, 4000, 3000, 2000, 6000, 7000], button: 2, board: ['Jd', 'Qd', '8c', '2s', '3h'] }, { trainer: 'x', recording: 'abc' });
  assert.ok(r.ok, JSON.stringify(r.reasons));
});

test('V5-TL5 nach R7: keine Fortschreibung aus einer Hand mit Regelverstoß', () => {
  const bad = LOG.filter((l) => l !== 'Player 2 calls $40.'); // fehlende Aktion ⇒ Regelverstoß
  const [seg] = segmentHands(mergeWindows(windows(bad), { grammar: G }), { grammar: G });
  const r = handFromTextlog(seg, { stacks: [5000, 4000, 3000, 2000, 6000, 7000], button: 2, board: ['Jd', 'Qd', '8c', '2s', '3h'] }, { trainer: 'x', recording: 'abc', carry: new Map([['Human Player', 5000], ['Player 1', 4000], ['Player 2', 3000], ['Player 3', 2000], ['Player 4', 6000], ['Player 5', 7000]]) });
  assert.ok(!r.ok); assert.equal(r.end, undefined);
});
