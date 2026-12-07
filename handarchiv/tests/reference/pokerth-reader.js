// Nur Referenz für Tests und Messungen (nicht im Anwendungspaket): liest das reguläre PokerTH-Protokoll (.pdb) als unabhängige Wahrheit.
// Liest ein PokerTH-Handprotokoll (*.pdb, SQLite) nur lesend und liefert die Tabellenzeilen für fromPokerThLog (pokerth-log.js).
// Nur Node (Desktop-Hauptprozess, Werkzeuge): node:sqlite. Prüft Dateikopf, Größe und die erwarteten Tabellen; liest nur die
// Spalten-/Zeileninhalte, führt keine Anweisungen aus der Datei aus.
import { DatabaseSync } from 'node:sqlite';
import { writeFileSync, unlinkSync, mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

export const MAX_POKERTH_BYTES = 64 * 1024 * 1024;
// 0.6.0 (R4): Zeilengrenzen, damit eine kleine, aber stark komprimierte Datei den Speicher nicht sprengt
export const MAX_ROWS = Object.freeze({ hands: 200000, actions: 4000000, players: 200000 });
const MAGIC = Buffer.from('SQLite format 3\0', 'latin1');

/** @param {Uint8Array} bytes Inhalt der Datei → { players, hands, actions, session, fileSha256 } */
export function readPokerThLog(bytes) {
  const b = Buffer.from(bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes);
  if (b.length > MAX_POKERTH_BYTES) throw new Error('Datei zu groß');
  if (b.length < 100 || !b.subarray(0, 16).equals(MAGIC)) throw new Error('Keine SQLite-Datei (PokerTH-Protokoll *.pdb erwartet)');
  const dir = mkdtempSync(join(tmpdir(), 'pai-pokerth-')), file = join(dir, 'log.pdb');
  writeFileSync(file, b);
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
    for (const t of ['Session', 'Player', 'Hand', 'Action']) if (!tables.has(t)) throw new Error(`Tabelle ${t} fehlt – kein PokerTH-Protokoll`);
    const session = db.prepare('SELECT PokerTH_Version, Date, Time, LogVersion FROM Session').all();
    const players = db.prepare('SELECT UniqueGameID, Seat, Player FROM Player').all().map((r) => ({ ...r }));
    const cols = ['HandID', 'UniqueGameID', 'Dealer_Seat', 'Sb_Amount', 'Sb_Seat', 'Bb_Amount', 'Bb_Seat',
      ...Array.from({ length: 10 }, (_, i) => [`Seat_${i + 1}_Cash`, `Seat_${i + 1}_Card_1`, `Seat_${i + 1}_Card_2`]).flat(),
      'BoardCard_1', 'BoardCard_2', 'BoardCard_3', 'BoardCard_4', 'BoardCard_5'];
    for (const [t, k] of [['Hand', 'hands'], ['Action', 'actions'], ['Player', 'players']]) {
      const n = db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n;
      if (n > MAX_ROWS[k]) throw new Error(`Tabelle ${t}: ${n} Zeilen (höchstens ${MAX_ROWS[k]})`);
    }
    const hands = db.prepare(`SELECT ${cols.join(', ')} FROM Hand`).all().map((r) => ({ ...r }));
    const actions = db.prepare('SELECT ActionID, HandID, UniqueGameID, BeRo, Player, Action, Amount FROM Action').all().map((r) => ({ ...r }));
    return { session: session.map((r) => ({ ...r })), players, hands, actions, fileSha256: createHash('sha256').update(b).digest('hex') };
  } finally {
    try { db && db.close(); } catch { /* bereits geschlossen */ }
    try { unlinkSync(file); rmdirSync(dir); } catch { /* temporäre Datei */ }
  }
}
