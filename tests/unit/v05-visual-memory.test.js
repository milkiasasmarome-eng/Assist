// Modul 07 → 04: geprüfte Übernahme visueller Hände ins Gedächtnis (nur vollständig, regelkonform, sichtbare Grundlage).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { toPaiHand, memoryCandidates, sourceNs } from '../../src/vision/to-memory.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';

// Beobachtete Form einer simulierten Hand, als wären alle Angaben sichtbar gewesen
function observedFrom(h) {
  const p = publicView(h);
  return {
    status: 'vollständig', start: p.ts, hero: null, board: p.board, completeness: { cards: true, stacks: true, actions: true },
    observed: { seats: p.seats.map((s) => ({ seat: s.seat, name: s.name, stack: s.stack })), button: p.button, blinds: { sb: p.game.sb, bb: p.game.bb },
      actions: p.actions.map((a) => ({ ...a, source: ['sb', 'bb'].includes(a.type) ? 'Blind' : 'sichtbare Beschriftung' })), result: p.result, shown: p.shown, board: p.board },
  };
}
const { hands } = generate({ seed: 'vis-mem', players: [{ id: 'Anna', type: 'tag' }, { id: 'Bert', type: 'fish' }, { id: 'Cleo', type: 'lag' }], hands: 30 });

test('V5-VM1 vollständige sichtbare Hand ⇒ pai.hand/1, regelkonform, Namensraum der Quelle', () => {
  for (const [i, h] of hands.entries()) {
    const r = toPaiHand(observedFrom(h), { trainer: 'PokerTH 1.1.2', recording: 'abcdef0123456789', index: i });
    assert.ok(r.ok, JSON.stringify(r.reasons));
    assert.equal(r.hand.source.ns, 'visuell-pokerth-1.1.2');
    assert.deepEqual(r.hand.actions, publicView(h).actions);
  }
});

test('V5-VM2 Gegenproben: fehlende Aktion, Stack-Abnahme statt Aktion, fehlender Name, unvollständige Karten ⇒ abgelehnt mit Grund', () => {
  const h = observedFrom(hands.find((x) => x.actions.length > 4));
  const drop = structuredClone(h); drop.observed.actions.splice(3, 1);
  const derived = structuredClone(h); derived.observed.actions[3].source = 'Stack-Abnahme';
  const noName = structuredClone(h); noName.observed.seats[0].name = null;
  const partial = structuredClone(h); partial.status = 'unvollständig';
  const incomplete = structuredClone(h); incomplete.completeness.actions = false;
  for (const [x, re] of [[drop, /Regelprüfung/], [derived, /ohne sichtbare Grundlage/], [noName, /Namen/], [partial, /unvollständig/], [incomplete, /nicht vollständig belegt/]]) {
    const r = toPaiHand(x, { trainer: 'T', recording: 'r', index: 0 });
    assert.equal(r.ok, false); assert.ok(r.reasons.some((m) => re.test(m)), r.reasons.join('; '));
  }
});

test('V5-VM3 Rekonstruktion ohne sichtbare Aktionen ⇒ nichts ins Gedächtnis; gleichnamige Spieler zweier Trainer getrennt', async () => {
  const recon = { recording: 'x', hands: [{ status: 'vollständig', start: 1, hero: 'AhKd', board: [], completeness: { cards: true, stacks: true, actions: false }, observed: { actions: [] }, derived: { contributions: [{ seat: 1, amount: 100 }] } }] };
  const c = memoryCandidates(recon, { trainer: 'PokerTH' });
  assert.equal(c.accepted.length, 0); assert.ok(c.rejected[0].reasons.length > 0);
  const m = await OpponentMemory.open(new MemoryBackend());
  const a = toPaiHand(observedFrom(hands[0]), { trainer: 'Trainer A', recording: 'a', index: 0 }).hand;
  // 0.6.0: eine inhaltsgleiche Hand aus einem anderen Trainer wird nicht zusammengeführt, sondern zur Prüfung zurückgestellt (R4);
  // für die Trennung gleichnamiger Spieler dient daher eine andere Hand derselben Spieler
  const same = toPaiHand(observedFrom(hands[0]), { trainer: 'Trainer B', recording: 'b', index: 0 }).hand;
  const b = toPaiHand(observedFrom(hands[1]), { trainer: 'Trainer B', recording: 'b', index: 1 }).hand;
  const r = await m.ingest([a, same, b]);
  assert.equal(r.review.length, 1); assert.equal(r.review[0].rule, 'R4');
  const keys = (await m.players()).map((p) => p.key);
  assert.ok(keys.includes(`${sourceNs('Trainer A')}/Anna`) && keys.includes(`${sourceNs('Trainer B')}/Anna`), keys.join(','));
});
