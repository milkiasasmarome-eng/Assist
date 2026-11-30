// PAI 0.5.1 – Import regulär exportierter PokerTH-Handprotokolle (Betriebsart A, Modul 08/04).
// Fixture: eigene lokale Bot-Partie (PokerTH 1.1.2, Spielgeld, Aufnahme R6), unverändert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readPokerThLog } from '../../src/data/adapters/pokerth-reader.js';
import { fromPokerThLog, POKERTH_NS, pokerthCard } from '../../src/data/adapters/pokerth-log.js';
import { validateHand } from '../../src/data/hand.js';
import { playerIdFor } from '../../src/data/identity.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';

const BYTES = readFileSync(new URL('../fixtures/pokerth/r6-lokale-botpartie.pdb', import.meta.url));
const rows = readPokerThLog(new Uint8Array(BYTES));

test('V5-PT1 Protokoll lesen und umwandeln: regelgeprüft, Endstacks = Startstacks der Folgehand, Herkunft je Hand', () => {
  assert.equal(rows.hands.length, 39);
  const r = fromPokerThLog(rows, { fileSha256: rows.fileSha256 });
  assert.equal(r.accepted.length, 37); // 0.5.1 nach R7: totes Button über „starts as dealer“ (vorher 36)
  assert.deepEqual([...new Set(r.rejected.flatMap((x) => x.reasons))].sort(), ['Button-Platz ist nicht besetzt', 'Raise nicht erlaubt'].sort());
  let checked = 0;
  for (const h of r.accepted) {
    assert.ok(validateHand(h).ok);
    assert.equal(h.source.ns, POKERTH_NS); assert.equal(h.source.via, 'handprotokoll'); assert.equal(h.source.file, rows.fileSha256);
    const next = rows.hands.find((x) => x.UniqueGameID === h.source.game && x.HandID === h.source.hand + 1);
    if (!next) continue;
    for (const s of h.seats) {
      const end = s.stack - h.actions.filter((a) => a.seat === s.seat).reduce((q, a) => q + a.amount, 0) + (h.result.collected[s.seat] || 0);
      assert.equal(end, next[`Seat_${s.seat + 1}_Cash`] ?? 0, `Hand ${h.source.hand}, Platz ${s.seat + 1}`);
    }
    checked++;
  }
  assert.ok(checked >= 35);
});

test('V5-PT2 Keine verdeckten Informationen: Gegnerkarten nur nach „shows“, Board nur bis zur erreichten Straße', () => {
  const r = fromPokerThLog(rows, { fileSha256: rows.fileSha256 });
  for (const h of r.accepted) {
    const shows = new Set(rows.actions.filter((a) => a.HandID === h.source.hand && a.Action === 'shows').map((a) => a.Player - 1));
    for (const s of h.shown) assert.ok(shows.has(s.seat));
  }
  // Manipulation: Karten eines gefoldeten Spielers und volles Board in einer Vorflop-Hand ⇒ nicht übernommen
  const pre = rows.hands.find((h) => { const A = rows.actions.filter((a) => a.HandID === h.HandID && !['shows', 'wins', 'has', 'sits out', 'starts as dealer', 'wins game'].includes(a.Action)); return A.every((a) => a.BeRo === 0); });
  assert.ok(pre, 'Vorflop-Hand vorhanden');
  const t = structuredClone({ players: rows.players, hands: rows.hands, actions: rows.actions });
  const H = t.hands.find((h) => h.HandID === pre.HandID);
  for (let s = 1; s <= 6; s++) if (H[`Seat_${s}_Cash`] != null) { H[`Seat_${s}_Card_1`] = 0; H[`Seat_${s}_Card_2`] = 13; }
  Object.assign(H, { BoardCard_1: 1, BoardCard_2: 2, BoardCard_3: 3, BoardCard_4: 4, BoardCard_5: 5 });
  const x = fromPokerThLog(t, { fileSha256: rows.fileSha256 }).accepted.find((h) => h.source.hand === pre.HandID);
  if (x) { assert.deepEqual(x.board, []); assert.deepEqual(x.shown, []); }
  assert.equal(pokerthCard(51), 'Ac'); assert.equal(pokerthCard(0), '2d'); assert.equal(pokerthCard(52), null);
});

test('V5-PT3 Gedächtnis: SQLite, Neustart ohne Dubletten, eigener Namensraum, VPIP gleich unabhängiger Zählung aus den Rohzeilen', async () => {
  const { accepted } = fromPokerThLog(rows, { fileSha256: rows.fileSha256, baseTs: Date.UTC(2026, 10, 28) });
  const file = join(mkdtempSync(join(tmpdir(), 'pai-pth-')), 'g.sqlite');
  let m = await OpponentMemory.open(new SqliteBackend(file));
  assert.equal((await m.ingest(accepted)).added, accepted.length);
  await m.close();
  m = await OpponentMemory.open(new SqliteBackend(file));
  const r2 = await m.ingest(accepted);
  assert.equal(r2.added, 0); assert.equal(r2.duplicates, accepted.length);
  // 0.6.0 (D2): stabile, kollisionsfreie Kennung statt Ersetzen/Kürzen des Namens
  const name = 'Player 3', key = `${POKERTH_NS}/${playerIdFor(name)}`, seat = rows.players.find((p) => p.Player === name).Seat;
  const p = await m.profile(key);
  const ids = new Set(accepted.filter((h) => h.seats.some((s) => s.name === name)).map((h) => h.source.hand));
  assert.equal(p.hands, ids.size);
  const vol = [...ids].filter((hid) => rows.actions.some((a) => a.HandID === hid && a.Player === seat && a.BeRo === 0 && ['calls', 'bets', 'is all in with'].includes(a.Action))).length;
  assert.equal(p.stats.vpip.x, vol, 'VPIP-Zähler = unabhängige Zählung aus dem Protokoll');
  console.log(`# ${name}: ${p.hands} Hände, VPIP ${p.stats.vpip.x}/${p.stats.vpip.n}, PFR ${p.stats.pfr.x}/${p.stats.pfr.n}`);
  await m.close();
});

test('V5-PT4 Ungültige Dateien werden abgelehnt (kein SQLite, fehlende Tabellen)', () => {
  assert.throws(() => readPokerThLog(new TextEncoder().encode('kein sqlite'.repeat(20))), /Keine SQLite-Datei/);
  assert.throws(() => fromPokerThLog(rows, { fileSha256: 'x' }), /fileSha256/);
});
