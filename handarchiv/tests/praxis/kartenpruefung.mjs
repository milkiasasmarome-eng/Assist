// Testgerüst (nicht Teil der Anwendung, wird nicht verpackt): Board-Kartenerkennung JEDES Bildes einer Entwicklungsaufnahme gegen das
// PokerTH-Protokoll (.pdb). Die Zuordnung Bild → Hand kommt aus dem bereits gelesenen Textprotokoll (Zwischenspeicher der Auswertung,
// Art „ocr“); die Referenz dient nur der Messung. Ergebnis je Karte: erkannt richtig / falsch / unsicher.
// Aufruf: node tests/praxis/kartenpruefung.mjs --aufzeichnungen <ordner> --id <aufzeichnung> --cache <auswertungs-cache.sqlite>
//         --referenz-pokerth <ordner mit .pdb> [--profil <profilordner>] [--ausgabe <datei.json>]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RecordingStore } from '../../src/capture/rec-store.js';
import { storeSource } from '../../src/pipeline/source.js';
import { loadProfileDir } from '../../src/layouts/profiles.js';
import { QUELLKLASSEN } from '../../src/policy/quelle.js';
import { recognizeFrame } from '../../src/vision/recognize.js';
import { mergeWindows, segmentHands } from '../../src/vision/textlog.js';
import { readPokerThLog } from '../reference/pokerth-reader.js';

const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const env = loadProfileDir(arg('profil', new URL('../../src/layouts/pokerth-1.1', import.meta.url).pathname), { identitaet: 'sitzung' });
// H1 (K2): nur Profile mit zulässiger Herkunft (AGENTS.md Grundsatz 2); PokerTH ist ein fremdes Programm und derzeit nicht zulässig
if (!QUELLKLASSEN[env.quelle.quellklasse] || !QUELLKLASSEN[env.quelle.quellklasse].zulaessig) { console.error(`Abgelehnt: ${env.name} – ${QUELLKLASSEN[env.quelle.quellklasse]?.text || 'Herkunft unbekannt'}`); process.exit(3); }
const L = env.layout;

// Referenz: Board je Handnummer (PokerTH-Kartencode 0–51: Farbe d/h/s/c je 13, Rang 2…A)
const dir = arg('referenz-pokerth'), pdb = readdirSync(dir).find((x) => x.endsWith('.pdb'));
const ref = readPokerThLog(new Uint8Array(readFileSync(join(dir, pdb))));
const code = (c) => (c == null || c === '' || c < 0 ? null : '23456789TJQKA'[c % 13] + 'dhsc'[Math.floor(c / 13)]);
const boards = new Map(ref.hands.map((h) => [h.HandID, [1, 2, 3, 4, 5].map((i) => code(h[`BoardCard_${i}`]))]));

// Bild → Hand aus dem Textprotokoll (jüngster Schlüssel des Zwischenspeichers)
const db = new DatabaseSync(arg('cache'), { readOnly: true });
const scope = db.prepare("SELECT scope FROM cache WHERE art = 'ocr' ORDER BY rowid DESC LIMIT 1").get().scope;
const per = db.prepare("SELECT seq, v FROM cache WHERE art = 'ocr' AND scope = ? ORDER BY seq").all(scope).map((r) => ({ frame: r.seq, lines: JSON.parse(r.v) }));
db.close();
const hands = segmentHands(mergeWindows(per, { grammar: env.grammar }), { grammar: env.grammar }).filter((h) => boards.has(h.hand));
const handAt = (f) => { let cur = null; for (const h of hands) if (h.startFrame <= f) cur = h; return cur; };

const { recording, getFrame } = storeSource(new RecordingStore(arg('aufzeichnungen')), arg('id'));
const stat = { bilder: 0, plaetze: 0, richtig: 0, falsch: 0, unsicher: 0, uebergang: 0 }, jeKarte = {}, falsch = [], unsicherBsp = [];
const k = (c) => (jeKarte[c] ||= { richtig: 0, falsch: 0, unsicher: 0 });
for (let f = 0; f < recording.times.length; f++) {
  const h = handAt(f); if (!h) continue;
  const prev = hands[hands.indexOf(h) - 1];
  const fr = recognizeFrame(await getFrame(f), L);
  if (fr.layout !== 'passend') continue;
  stat.bilder++;
  fr.board.forEach((c, i) => {
    if (c.state === 'leer') return;
    const truth = boards.get(h.hand)[i], before = prev ? boards.get(prev.hand)[i] : null;
    stat.plaetze++;
    if (c.state === 'erkannt') {
      if (c.card === truth) { stat.richtig++; k(truth).richtig++; } else if (c.card === before && f - h.startFrame <= 4) stat.uebergang++; // Board der Vorhand noch sichtbar
      else { stat.falsch++; if (truth) k(truth).falsch++; if (falsch.length < 20) falsch.push({ bild: f, hand: h.hand, platz: i + 1, erkannt: c.card, referenz: truth }); }
    } else if (c.state === 'unsicher' && truth) {
      stat.unsicher++; k(truth).unsicher++;
      if (unsicherBsp.length < 20 && !unsicherBsp.some((u) => u.referenz === truth)) unsicherBsp.push({ bild: f, hand: h.hand, platz: i + 1, referenz: truth, kandidat: c.candidate, rang: c.rankScore, farbe: c.suitScore });
    }
  });
}
const out = { aufzeichnung: arg("id"), profil: L.id, haende: hands.length, ...stat, karten: Object.fromEntries(Object.entries(jeKarte).filter(([, v]) => v.unsicher || v.falsch).sort()), falschBsp: falsch, unsicherBsp };
if (arg('ausgabe')) writeFileSync(arg('ausgabe'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
