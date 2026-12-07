// Testgerüst (nicht Teil der Anwendung, wird nicht verpackt): misst das ARCHIV der Desktop-Anwendung (Ergebnis der vollständigen
// Kette Aufnahme → Offline-Auswertung → Übernahme) gegen die unabhängige Referenz des Trainers. Kriterien: docs/ABNAHMEKRITERIEN.md
// (K1 falsch vollständige Hände, K2 falsche Zuordnungen, K3 korrekte vollständige Hände, K4 unverträgliche Teilbeobachtungen,
// K10 eigene Karten). Arbeitet auf einer Kopie der Archivdatei; das Archiv selbst wird nicht verändert.
// Aufruf: node tests/praxis/messung.mjs --daten <datenordner der App> --aufnahme <id> (--referenz-pokerth <ordner mit .pdb> [--selbst
//         "Human Player"] | --referenz-pokertrainer <sicherung.json>) [--ausgabe <datei.json>]
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Archive } from '../../src/archive/archive.js';

const arg = (k, d = null) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const data = arg('daten'), rec = arg('aufnahme');
if (!data || !rec) { console.error('Aufruf: siehe Kopf der Datei'); process.exit(2); }

// Archivkopie öffnen
const tmp = mkdtempSync(join(tmpdir(), 'ha-messung-'));
for (const s of ['', '-wal', '-shm']) if (existsSync(join(data, `handarchiv.sqlite${s}`))) copyFileSync(join(data, `handarchiv.sqlite${s}`), join(tmp, `handarchiv.sqlite${s}`));
const A = await Archive.open(join(tmp, 'handarchiv.sqlite'));
const rows = A.handStatus({ aufnahme: rec });
const loadHand = async (id) => { const r = await A.memory.b.getHand(id); return r ? JSON.parse(r.json) : null; };

// Referenz laden: Liste pai.hand/1 mit Handnummer und Zeitstempel
let ref = [], refRejected = [], refKind;
const rawRows = new Map(); // nur PokerTH: Handnummer → Rohzeilen (abgelehnte Referenzhände)
if (arg('referenz-pokerth')) {
  refKind = 'PokerTH-Protokoll (.pdb)';
  const { readPokerThLog } = await import('../reference/pokerth-reader.js');
  const { fromPokerThLog } = await import('../reference/pokerth-log.js');
  const dir = arg('referenz-pokerth'), f = readdirSync(dir).find((x) => x.endsWith('.pdb'));
  const r = readPokerThLog(new Uint8Array(readFileSync(join(dir, f))));
  const conv = fromPokerThLog(r, { fileSha256: r.fileSha256, selfName: arg('selbst', 'Human Player') });
  const games = new Set(r.hands.map((h) => h.UniqueGameID));
  if (games.size !== 1) throw new Error(`Referenz enthält ${games.size} Partien – Messung erwartet genau eine`);
  ref = conv.accepted.map((h) => ({ no: h.source.hand, ts: null, h })); refRejected = conv.rejected || [];
  // Rohzeilen des Protokolls je Hand: Abgleich von Teilbeobachtungen, deren Hand der Referenzumsetzer ablehnt (z. B. totes Button,
  // Raise-Regel); dieselben Spalten wie der Umsetzer (Name, Straße, Art, Betrag), ohne dessen Regelprüfung
  const KIND = { 'posts small blind': 'sb', 'posts big blind': 'bb', folds: 'fold', checks: 'check', calls: 'call', bets: 'put', 'is all in with': 'put' };
  const nm = new Map(r.players.map((p) => [p.Seat, p.Player]));
  for (const x of refRejected) rawRows.set(x.hand, r.actions.filter((a) => a.HandID === x.hand && KIND[a.Action]).map((a) => ({ name: nm.get(a.Player), st: a.BeRo, type: KIND[a.Action], amount: a.Amount ?? 0 })));
} else if (arg('referenz-pokertrainer')) {
  refKind = 'PokerTrainer-Sicherung (JSON)';
  const { handsFromBackup } = await import('../reference/pokertrainer-sicherung.js');
  const conv = handsFromBackup(readFileSync(arg('referenz-pokertrainer'), 'utf8'));
  ref = conv.accepted.map((h) => ({ no: h.source.hand, ts: h.ts, h })); refRejected = conv.rejected;
} else throw new Error('Referenz fehlt');
/** Referenzhand zu Handnummer (und, falls vorhanden, Zeitpunkt ±3 min). */
const findRef = (no, absMs) => {
  const c = ref.filter((x) => x.no === no && (x.ts == null || absMs == null || Math.abs(x.ts - absMs) <= 180000));
  return c.length === 1 ? c[0].h : c.length > 1 ? c.sort((a, b) => Math.abs(a.ts - absMs) - Math.abs(b.ts - absMs))[0].h : null;
};

const view = (h) => ({
  seats: h.seats.map((s) => [s.seat, s.name, s.stack]), button: h.button, blinds: ((g) => [g.sb, g.bb, g.ante || 0])(h.game || h.blinds || {}), // pai.hand/1: Blinds unter game
  actions: h.actions.map((a) => [a.st, a.seat, a.type, a.amount, a.allIn ? 1 : 0]), board: h.board, collected: h.result.collected,
});
const diffFields = (a, b) => Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
// Gezeigte Karten: Die Auswertung liest sie nicht (Feld als unbekannt gekennzeichnet, shown leer). Geprüft wird, dass jede
// BEHAUPTETE gezeigte Karte stimmt; Referenzhände mit gezeigten Karten ohne Angabe im Archiv werden gezählt und berichtet.
const shownWrong = (got, ref) => (got.shown || []).filter((s) => !(ref.shown || []).some((r) => r.seat === s.seat && r.cards === s.cards)).length;

// K1/K2/K3/K10 – vollständige Hände
const out = { aufnahme: rec, referenz: refKind, refHaende: ref.length, refAbgelehnt: refRejected.length, haende: { gesamt: rows.length, nachStatus: {} },
  vollstaendig: { korrekt: 0, falsch: 0, ohneReferenz: 0, gezeigteKartenNichtErfasst: 0, beispiele: [] }, zuordnung: { falscheNamen: 0, spielerUmgebungen: null, automatischeZusammenfuehrungen: null },
  eigeneKarten: { richtig: 0, falsch: 0, fehlend: 0, haendeMitReferenzkarten: 0 }, teil: { vertraeglich: 0, unvertraeglich: 0, nichtPruefbar: 0, rohAbgleich: 0, ungepruefteBetraege: 0, beispiele: [] } };
for (const r of rows) out.haende.nachStatus[r.status] = (out.haende.nachStatus[r.status] || 0) + 1;
for (const r of rows.filter((x) => x.status === 'vollständig')) {
  const got = await loadHand(r.hand_id);
  const T = findRef(r.hand, r.abs_ms);
  if (!T) { out.vollstaendig.ohneReferenz++; out.vollstaendig.beispiele.push({ hand: r.hand, grund: 'nicht in der Referenz' }); continue; }
  const a = view(got), b = view(T), d = diffFields(a, b);
  if (shownWrong(got, T)) d.push('shown');
  if ((T.shown || []).length && !(got.shown || []).length) out.vollstaendig.gezeigteKartenNichtErfasst++;
  if (!d.length) out.vollstaendig.korrekt++;
  else { out.vollstaendig.falsch++; if (out.vollstaendig.beispiele.length < 8) out.vollstaendig.beispiele.push({ hand: r.hand, felder: d, erkannt: Object.fromEntries(d.map((k) => [k, k === 'shown' ? got.shown : a[k]])), referenz: Object.fromEntries(d.map((k) => [k, k === 'shown' ? T.shown : b[k]])) }); }
  if (JSON.stringify(a.seats.map((s) => [s[0], s[1]])) !== JSON.stringify(b.seats.map((s) => [s[0], s[1]]))) out.zuordnung.falscheNamen++;
  if (T.heroCards) {
    out.eigeneKarten.haendeMitReferenzkarten++;
    if (!got.heroCards) out.eigeneKarten.fehlend++; else if (got.heroCards === T.heroCards) out.eigeneKarten.richtig++; else out.eigeneKarten.falsch++;
  }
}
// K4 – Teilbeobachtungen (aktuelle, nicht ersetzte)
const norm = (t) => (t === 'call' || t === 'bet' || t === 'raise' ? 'put' : t);
for (const p of A.partials().filter((x) => x.aufnahme === rec)) {
  const T = findRef(p.hand, p.abs_ms), raw = T ? null : rawRows.get(p.hand);
  if (!T && !raw) { out.teil.nichtPruefbar++; if (out.teil.beispiele.length < 5) out.teil.beispiele.push({ hand: p.hand, grund: 'nicht in der Referenz' }); continue; }
  const streets = new Set(p.zeilen.map((z) => z.street));
  let refSeq;
  if (T) { const name = new Map(T.seats.map((s) => [s.seat, s.name])); refSeq = T.actions.filter((a) => streets.has(a.st) && a.type !== 'ante').map((a) => [name.get(a.seat), a.st, norm(a.type), a.type === 'fold' || a.type === 'check' ? 0 : a.amount]); }
  else { out.teil.rohAbgleich++; refSeq = raw.filter((a) => streets.has(a.st)).map((a) => [a.name, a.st, norm(a.type), a.type === 'fold' || a.type === 'check' ? 0 : a.amount]); }
  const gotSeq = p.zeilen.filter((z) => ['sb', 'bb', 'fold', 'check', 'call', 'put'].includes(z.act)).map((z) => [z.name, z.street, norm(z.act), z.act === 'fold' || z.act === 'check' ? 0 : z.amount, !!z.unchecked]);
  out.teil.ungepruefteBetraege += gotSeq.filter((x) => x[4]).length;
  const cmp = (s, withAmount) => JSON.stringify(s.map((x, i) => [x[0], x[1], x[2], withAmount && !(gotSeq[i] && gotSeq[i][4]) ? x[3] : '?']));
  const ok = p.qualitaet === 'preflop' ? cmp(refSeq, false) === cmp(gotSeq, false) : cmp(refSeq, true) === cmp(gotSeq, true);
  if (ok) out.teil.vertraeglich++; else { out.teil.unvertraeglich++; if (out.teil.beispiele.length < 5) out.teil.beispiele.push({ hand: p.hand, qualitaet: p.qualitaet, referenz: refSeq, erkannt: gotSeq }); }
}
// K2 – Archivregeln: Spielerschlüssel je Umgebung, keine Zusammenführung ohne Bestätigung
const pl = A.players();
out.zuordnung.spielerUmgebungen = pl.filter((p) => !p.key.startsWith(`env-${p.umgebung}/`)).length; // Schlüssel außerhalb des Namensraums seiner Umgebung
out.zuordnung.automatischeZusammenfuehrungen = A.all('SELECT COUNT(*) AS n FROM ha_zusammenfuehrung')[0].n;
out.spieler = pl.length;
await A.close();
rmSync(tmp, { recursive: true, force: true });

out.kriterien = {
  K1: out.vollstaendig.falsch === 0 && out.vollstaendig.ohneReferenz === 0,
  K2: out.zuordnung.falscheNamen === 0 && out.zuordnung.spielerUmgebungen === 0 && out.zuordnung.automatischeZusammenfuehrungen === 0,
  K3: out.vollstaendig.korrekt >= 10, K4: out.teil.unvertraeglich === 0 && out.teil.nichtPruefbar === 0, // nicht in der Referenz ⇒ nicht nachweisbar ⇒ nicht bestanden
  K10: out.eigeneKarten.falsch === 0,
};
if (arg('ausgabe')) writeFileSync(arg('ausgabe'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
