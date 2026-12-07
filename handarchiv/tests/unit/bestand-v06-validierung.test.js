// PAI 0.6.0 – dreiwertige Handprüfung (Befund D1): gültig / ungültig / nicht abschließend validierbar; nicht abschließend geprüfte
// Hände gehen nie ins Gegnergedächtnis. Dazu Seitentöpfe, All-in, unvollständige Aktionen, Kartenkonflikte, Beträge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateHand, PAYOUT_BUDGET } from '../../src/data/hand.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { scriptHand } from '../helpers.js';

const board = ['Kc', '7d', '2h', '9s', '3c'];
// Vier Spieler mit verschiedenen Stacks, alle all-in ⇒ Hauptpot + zwei Seitentöpfe; Karten verdeckt (show: [])
const sidepots = (show) => scriptHand({ id: `sp-${show ? 'o' : 'v'}`, players: ['A', 'B', 'C', 'D'], stacks: [300, 300, 200, 100], button: 0,
  script: [['call'], ['raise', 300], ['call'], ['call']], board, cards: { 0: 'AhAd', 1: 'QhQd', 2: 'JhJd', 3: 'ThTd' }, show });

test('V6-HV1 Budget erschöpft ⇒ „nicht abschließend validierbar“ (früher fälschlich gültig), mit vollem Budget eindeutig', () => {
  const h = sidepots([]);
  const imp = structuredClone(h); imp.result.collected = { 0: 0, 1: 0, 2: 500, 3: 400 }; // Einzelgrenzen erfüllt, Verteilung unmöglich
  const small = validateHand(imp, { payoutBudget: 3 });
  assert.equal(small.status, 'undecidable'); assert.equal(small.ok, false); assert.match(small.errors[0], /nicht abschließend validierbar/);
  const full = validateHand(imp);
  assert.equal(full.status, 'invalid'); assert.match(full.errors[0], /Gewinnerverteilung/);
  // gültige Verteilung bleibt gültig, auch wenn sie erst spät in der Suche gefunden wird; mit Budget 0 nie „gültig“
  assert.equal(validateHand(h).status, 'valid');
  assert.equal(validateHand(h, { payoutBudget: 0 }).status, 'undecidable');
  assert.ok(PAYOUT_BUDGET >= 100000);
});

test('V6-HV2 Gedächtnis übernimmt nur „gültig“: unentschiedene Hand getrennt ausgewiesen, keine Beobachtung', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const und = sidepots([]); // gültig, aber mit Prüfbudget 0 nicht abschließend prüfbar
  const r = await m.ingest([und], { payoutBudget: 0 });
  assert.equal(r.added, 0); assert.equal(r.undecidable.length, 1); assert.equal(r.rejected.length, 0);
  assert.match(r.undecidable[0].error, /nicht abschließend validierbar/);
  assert.equal(await m.profile('test/A'), null, 'keine Beobachtung aus einer nicht abschließend geprüften Hand');
  const r2 = await m.ingest([und]); // mit vollem Budget gültig ⇒ übernommen
  assert.equal(r2.added, 1); assert.deepEqual(r2.undecidable, []);
  assert.equal((await m.profile('test/A')).hands, 1);
  await m.close();
});

test('V6-HV3 Gegenproben: Kartenkonflikt, Betrag, unvollständige Aktionen, Straßenfolge, Showdown ohne Teilnahme', () => {
  const h = sidepots(undefined);
  assert.equal(validateHand(h).status, 'valid');
  const dup = structuredClone(h); dup.shown[0].cards = 'KcAd'; // Kc liegt auf dem Board
  assert.match(validateHand(dup).errors[0], /doppelte Karte/);
  const amt = structuredClone(h); amt.actions[3].amount += 1;
  assert.equal(validateHand(amt).status, 'invalid');
  const cut = structuredClone(h); cut.actions = cut.actions.slice(0, 4);
  assert.equal(validateHand(cut).status, 'invalid');
  const fold = scriptHand({ id: 'fd', players: ['A', 'B', 'C'], stacks: 5000, script: [['raise', 300], ['fold'], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']], board, cards: { 0: 'AhAd', 2: 'QhQd' } });
  assert.equal(validateHand(fold).status, 'valid');
  const shownFolded = structuredClone(fold); shownFolded.shown.push({ seat: 1, cards: '5h5d' });
  assert.match(validateHand(shownFolded).errors[0], /ohne Showdown-Teilnahme/);
  const order = structuredClone(fold); const x = order.actions.findIndex((a) => a.st === 2); order.actions[x].st = 1;
  assert.equal(validateHand(order).status, 'invalid');
});
