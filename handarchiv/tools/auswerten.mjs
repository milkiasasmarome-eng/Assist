// Werkzeug: Offline-Auswertung einer abgeschlossenen Aufzeichnung mit denselben Modulen wie die Anwendung (Layoutzuordnung,
// Bilderkennung, Texterkennung, Rekonstruktion, Regelprüfung, Identität, Teilbeobachtungen). Optionaler Abgleich mit dem regulären
// PokerTH-Protokoll (.pdb) oder der Sicherung des PokerTrainers (JSON) als unabhängige Referenz – nur für Messungen, nicht Teil der
// Anwendung.
// Aufruf: node tools/auswerten.mjs <aufzeichnungsordner> <aufzeichnungs-id> [--profil <ordner>]… [--cache <datei>] [--ausgabe <datei>]
//         [--referenz-pokerth <ordner mit .pdb> | --referenz-pokertrainer <sicherung.json>] [--identitaet stabil|sitzung]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RecordingStore } from '../src/capture/rec-store.js';
import { storeSource } from '../src/pipeline/source.js';
import { analyzeRecording, CACHE_VERSION } from '../src/pipeline/analyze.js';
import { FrameCache } from '../src/pipeline/cache.js';
import { nodeOcrFactory } from '../src/pipeline/ocr-node.js';
import { loadProfileDir, builtinProfileDirs, environmentsSignature } from '../src/layouts/profiles.js';
import { pruefeAngebot } from '../src/policy/quelle.js';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const opts = (k) => args.flatMap((a, i) => (a === k ? [args[i + 1]] : []));
const [dir, id] = args;
if (!dir || !id) { console.error('Aufruf: node tools/auswerten.mjs <aufzeichnungsordner> <aufzeichnungs-id> --programmdatei <datei> --bestaetigt [--profil <ordner>]… [--cache <datei>] [--ausgabe <datei>] [--referenz-pokerth <ordner>]'); process.exit(2); }
// H1 (K2): keine pauschale Freigabe. Ausgewertet werden nur Profile, deren Herkunft (quelle.json) zulässig ist und deren Programmdatei-Nachweis
// zur übergebenen Datei passt (SHA-256), und nur mit ausdrücklicher Bestätigung (--bestaetigt: nur Computergegner, kein Echtgeld).
const programm = opt('--programmdatei');
const programmSha = programm ? createHash('sha256').update(readFileSync(programm)).digest('hex') : null;
const base = (opts('--profil').length ? opts('--profil') : builtinProfileDirs()).map((d) => loadProfileDir(d));
const freigabe = new Set(args.includes('--bestaetigt') ? base.filter((e) => pruefeAngebot(e.quelle, { art: e.quelle.nachweis ? e.quelle.nachweis.art : '', sha256: programmSha }).ok).map((e) => e.id) : []);
const envs = base.map((e) => ({ ...e, freigegeben: freigabe.has(e.id), eigenerName: opt('--eigener') || null, identitaet: opt('--identitaet') === 'stabil' ? 'stabil' : 'sitzung' }));
process.stderr.write(`Freigegeben: ${[...freigabe].join(', ') || 'keine (es werden keine Daten erzeugt)'}\n`);
const store = new RecordingStore(dir);
const { recording, getFrame } = storeSource(store, id);
const scope = `${recording.chain}:${await environmentsSignature(envs, CACHE_VERSION, freigabe)}`;
const cache = opt('--cache') ? new FrameCache(opt('--cache'), scope) : null;
let lastP = 0;
const res = await analyzeRecording({
  recording, getFrame, environments: envs, freigabe, ocrFactory: nodeOcrFactory(), cache,
  onProgress: (p) => { if (Date.now() - lastP > 5000) { lastP = Date.now(); process.stderr.write(`${p.text}\n`); } },
});
if (cache) cache.close();
store.closeReaders();

const summary = {
  version: res.version, status: res.status, frames: res.frames, unmatchedFrames: res.unmatchedFrames, runtimeMs: res.runtimeMs, notes: res.notes || [],
  contexts: res.contexts.map((c) => ({ index: c.index, env: c.env, frames: c.frames, quality: c.quality, players: c.players.length, seatChanges: (c.seatChanges || []).length, notes: c.notes,
    partialByQuality: c.partials.reduce((o, p) => ({ ...o, [p.quality]: (o[p.quality] || 0) + 1 }), {}),
    topReasons: topReasons(c.rejected) })),
};

const refDir = opt('--referenz-pokerth');
if (refDir) summary.referenz = await compareWithPokerTh(res, refDir);
if (opt('--referenz-pokertrainer')) {
  // nur Hände aus dem Zeitraum der Aufnahme (die Sicherung enthält alle Sitzungen des Trainers; Handnummern wiederholen sich)
  const { handsFromBackup } = await import('../tests/reference/pokertrainer-sicherung.js');
  const t0 = Date.parse(recording.start || recording.created), t1 = t0 + recording.times[recording.times.length - 1];
  const conv = handsFromBackup(readFileSync(opt('--referenz-pokertrainer'), 'utf8'), { von: t0 - 300000, bis: t1 + 300000 });
  summary.referenz = compareWith(res, { games: 1, accepted: conv.accepted, rejected: conv.rejected });
}
console.log(JSON.stringify(summary, null, 1));
if (opt('--ausgabe')) writeFileSync(opt('--ausgabe'), JSON.stringify({ summary, result: res }, null, 1));

function topReasons(rej) {
  const m = new Map();
  for (const x of rej) for (const q of x.reasons) { const k = q.replace(/\d+/g, '#').slice(0, 120); m.set(k, (m.get(k) || 0) + 1); }
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8);
}

/** Abgleich mit dem PokerTH-Protokoll: vollständige Hände exakt gleich? Teilbeobachtungen mit den Aktionen der Referenz verträglich? */
async function compareWithPokerTh(res, ref) {
  const { readPokerThLog } = await import('../tests/reference/pokerth-reader.js');
  const { fromPokerThLog } = await import('../tests/reference/pokerth-log.js');
  const ld = readdirSync(ref).find((x) => x.endsWith('.pdb'));
  const rows = readPokerThLog(new Uint8Array(readFileSync(join(ref, ld))));
  const games = new Set(rows.hands.map((h) => h.UniqueGameID));
  const conv = fromPokerThLog(rows, { fileSha256: rows.fileSha256, selfName: process.env.REF_SELF || 'Human Player' });
  return compareWith(res, { games: games.size, accepted: conv.accepted, rejected: conv.rejected });
}

/** Vergleich mit einer Referenzliste pai.hand/1 (source.hand = Handnummer, source.game = Partie, falls mehrere). */
function compareWith(res, { games: nGames, accepted, rejected }) {
  const games = { size: nGames }, conv = { accepted, rejected };
  const byHand = new Map(conv.accepted.map((h) => [`${h.source.game ?? ''}|${h.source.hand}`, h]));
  const byHandOnly = new Map(conv.accepted.map((h) => [h.source.hand, h]));
  const find = (game, hand) => (games.size === 1 ? byHandOnly.get(hand) : byHand.get(`${game}|${hand}`));
  const sig = (h) => JSON.stringify({ seats: h.seats.map((s) => [s.seat, s.name, s.stack]), button: h.button, actions: h.actions, board: h.board, collected: h.result.collected });
  let correct = 0, wrong = 0, heroCardsOk = 0, heroCardsWrong = 0, heroCardsMissing = 0; const wrongEx = [];
  let pCompatible = 0, pIncompatible = 0; const pEx = [];
  for (const c of res.contexts) {
    for (const x of c.hands) {
      const T = find(x.game, x.hand.source.hand);
      if (T && sig(T) === sig(x.hand)) correct++; else { wrong++; if (wrongEx.length < 5) wrongEx.push({ hand: x.hand.source.hand, ref: T ? JSON.parse(sig(T)) : null, got: JSON.parse(sig(x.hand)) }); }
      if (T && T.hero != null) {
        if (!x.hand.heroCards) heroCardsMissing++;
        else if (x.hand.heroCards === T.heroCards) heroCardsOk++; else heroCardsWrong++;
      }
    }
    for (const p of c.partials) {
      const T = find(p.game, p.hand);
      if (!T) { pIncompatible++; if (pEx.length < 5) pEx.push({ hand: p.hand, why: 'nicht in Referenz' }); continue; }
      // Referenz-Aktionsfolge (Name, Art, Straße) der beobachteten Straßen; Teilbeobachtung muss exakt übereinstimmen
      const name = new Map(T.seats.map((s) => [s.seat, s.name]));
      const streets = new Set(p.rows.map((r) => r.street));
      const refSeq = T.actions.filter((a) => streets.has(a.st) && a.type !== 'ante').map((a) => `${name.get(a.seat)}:${a.st}:${a.type === 'sb' || a.type === 'bb' ? a.type : a.type === 'fold' || a.type === 'check' ? a.type : 'put'}:${a.type === 'fold' || a.type === 'check' ? 0 : a.amount}`);
      const gotSeq = p.rows.filter((r) => ['sb', 'bb', 'fold', 'check', 'call', 'put'].includes(r.act)).map((r) => `${r.name}:${r.street}:${r.act}:${r.act === 'fold' || r.act === 'check' ? 0 : r.amount}`);
      const norm = (s) => s.map((x) => x.replace(/:call:/, ':put:'));
      // Beträge, die als ungeprüft markiert sind (nicht gecallter Rest), gehen nicht in Statistiken ein ⇒ hier nur die Aktionsart vergleichen
      const unchecked = new Set(p.rows.filter((r) => ['sb', 'bb', 'fold', 'check', 'call', 'put'].includes(r.act)).flatMap((r, i) => (r.unchecked ? [i] : [])));
      const cut = (s) => norm(s).map((x, i) => (unchecked.has(i) ? x.replace(/:\d+$/, ':?') : x));
      if (p.quality === 'preflop') { // nur Aktionsarten werden verwendet
        const kind = (s) => norm(s).map((x) => x.replace(/:\d+$/, ''));
        if (JSON.stringify(kind(refSeq)) === JSON.stringify(kind(gotSeq))) pCompatible++; else { pIncompatible++; if (pEx.length < 5) pEx.push({ hand: p.hand, quality: p.quality, ref: refSeq, got: gotSeq }); }
      } else if (JSON.stringify(cut(refSeq)) === JSON.stringify(cut(gotSeq))) pCompatible++; else { pIncompatible++; if (pEx.length < 5) pEx.push({ hand: p.hand, quality: p.quality, ref: refSeq, got: gotSeq }); }
    }
  }
  return { games: games.size, refHands: conv.accepted.length, refRejected: conv.rejected?.length ?? null, correct, wrong, heroCards: { ok: heroCardsOk, wrong: heroCardsWrong, missing: heroCardsMissing },
    partials: { compatible: pCompatible, incompatible: pIncompatible, examples: pEx }, wrongEx };
}
