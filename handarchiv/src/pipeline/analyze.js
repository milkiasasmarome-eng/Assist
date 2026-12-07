// Modul 02/04 – Offline-Auswertung einer ABGESCHLOSSENEN Aufzeichnung (nie während einer laufenden Aufnahme; die Desktop-Hülle startet
// sie erst nach Abschluss und geprüfter Prüfkette, siehe desktop/main.cjs). Rein: Bildquelle, Texterkennung und Zwischenspeicher werden
// übergeben, damit dieselbe Kette in Node-Tests, Werkzeugen und der Anwendung läuft.
//
// Ablauf:
//  1. Tisch- und Layoutzuordnung je Bild: jedes bekannte Layoutprofil (Umgebung) wird über seine Prüfpunkte getestet. Bilder ohne passendes
//     Profil bleiben unausgewertet („unbekannte Darstellung“); daraus werden nie Daten erzeugt.
//  2. Trainingskontexte: zusammenhängende Bildfolgen derselben Umgebung (wechselnde Trainer in einer Aufnahme ⇒ getrennte Kontexte;
//     Unterbrechungen > 60 s ohne passendes Bild ⇒ neuer Kontext).
//  3. Je Kontext: Bilderkennung (Karten, Stacks, Dealer-Marke) und – falls das Profil ein Textprotokoll mit Grammatik beschreibt – OCR des
//     Protokollbereichs; Hände über das Textprotokoll und die Regel-Engine (nur vollständig und regelkonform ⇒ „vollständig“).
//  4. Spieleridentität je Umgebung (src/identity/identity.js), Namensraum der Umgebung.
//  5. Teilbeobachtungen aus nicht übernommenen Händen (src/observations/partial.js), getrennt gespeichert.
// Ergebnisse tragen method: 'model' (Bilderkennung/OCR sind Schätzverfahren); Hände gelten erst nach validateHand als vollständig.
// Freigabe (K2, H1): Ausgewertet werden nur Kontexte von Umgebungen aus o.freigabe (für diese Aufzeichnung zugeordnet UND nachweislich
// freigegeben, ermittelt vom Archiv). Bilder anderer Umgebungen werden nur als „gesperrt“ gezählt – ohne Bild- und Texterkennung, ohne
// Zwischenspeicher-Inhalte, ohne Hände, Teilbeobachtungen oder Spieler. Fehlt o.freigabe, wird die Auswertung verweigert.
// Abdeckung (K2, H3): Für jede erkannte Hand werden die sicher gelesenen anwesenden Spieler und die Situation des eigenen Spielers
// (fold-preflop | im-pot | unbekannt) mitgeliefert, damit Profile Abdeckung und selektives Fehlen ausweisen können.
import { recognizeFrame, layoutMatches } from '../vision/recognize.js';
import { handsFromTextlog } from '../vision/textlog-run.js';
import { logCrop, sameCrop } from '../vision/ocr-log.js';
import { validateHand } from '../data/hand.js';
import { assignIdentities, identify, nsOf } from '../identity/identity.js';
import { partialFromSegment } from '../observations/partial.js';
import { sha256, canonical } from '../core/hash.js';

export const PIPELINE_VERSION = 'ha-auswertung/1';
// Stand der Bilderkennung: Teil des Zwischenspeicher-Schlüssels (neben Profilen und Grammatiken), damit nach einer Änderung der
// Erkennung keine alten Bildergebnisse wiederverwendet werden (L-H18). Das Ergebnisformat bleibt PIPELINE_VERSION.
export const RECOGNITION_VERSION = 'erkennung/2';
export const CACHE_VERSION = `${PIPELINE_VERSION}+${RECOGNITION_VERSION}`;
/**
 * Situation des eigenen Spielers in einer nicht übernommenen Hand (H3). Gegenprüfung K2: Blinds sind keine Entscheidung – liegt der
 * eigene Fold in einer Lücke, ist die Situation „unbekannt“ (nicht „im Pot“).
 * @param {{name:string, act:string, street:number}[]} rows sichtbare Zeilen; @param {Set<string>} selfNames
 */
export function situationOf(rows, selfNames) {
  const own = rows.filter((r) => selfNames.has(r.name) && ['fold', 'check', 'call', 'put'].includes(r.act));
  return !own.length ? 'unbekannt' : own.some((r) => r.act === 'fold' && r.street === 0) ? 'fold-preflop' : 'im-pot';
}
export const LIMITS = Object.freeze({ maxFrames: 20000, maxContextGapMs: 60000, maxRuntimeMs: 6 * 3600 * 1000 });

class Abbruch extends Error { constructor(m) { super(m); this.name = 'Abbruch'; } }

/**
 * @param {object} o
 * @param {{id:string, chain:string, created:string|null, start?:string|null, times:number[]}} o.recording abgeschlossene Aufzeichnung (Zeit je Bild in
 *   ms ab start; fehlt start – ältere Aufzeichnungen –, dient created als Bezug, der um die Dauer des Freigabedialogs zu früh liegt, L-H12)
 * @param {(seq:number)=>Promise<{width:number,height:number,data:Uint8ClampedArray}>} o.getFrame
 * @param {{id:string, name:string, layout:object, grammar:object|null, identitaet?:string, generischStabil?:boolean}[]} o.environments
 * @param {(()=>Promise<{read:(img:object, rect:object)=>Promise<string[]>, close:()=>Promise<void>}>)|null} o.ocrFactory
 * @param {{get:(art:string, seq:number)=>any, put:(art:string, seq:number, v:any)=>void}} [o.cache]
 * @param {(p:{phase:string, done:number, total:number, text:string})=>void} [o.onProgress]
 * @param {()=>boolean} [o.shouldAbort]
 */
export async function analyzeRecording({ recording, getFrame, environments, freigabe, ocrFactory = null, cache = null, onProgress = () => {}, shouldAbort = () => false, now = Date.now }) {
  if (!freigabe || typeof freigabe[Symbol.iterator] !== 'function') throw new Error('Auswertung ohne Freigabeliste verweigert (H1)');
  const allowed = new Set(freigabe);
  const t0 = now();
  const n = recording.times.length;
  if (n > LIMITS.maxFrames) throw new Error(`Aufzeichnung zu groß (${n} Bilder, höchstens ${LIMITS.maxFrames})`);
  const check = () => { if (shouldAbort()) throw new Abbruch('Auswertung abgebrochen'); if (now() - t0 > LIMITS.maxRuntimeMs) throw new Abbruch('Zeitgrenze der Auswertung überschritten'); };
  const recStart = recording.start ? Date.parse(recording.start) : recording.created ? Date.parse(recording.created) : NaN;
  const startNote = recording.start ? null : 'Zeitbezug ungenau: Aufzeichnung ohne Beginn der Bildübernahme (älteres Format) – Uhrzeiten der Hände liegen um die Dauer des Freigabedialogs zu früh; Reihenfolge und Abstände sind korrekt.';

  // 1. Layoutzuordnung und Erkennung je Bild (eine Umgebung je Bild; zuerst die des Vorbilds)
  const perFrame = new Array(n);
  let prev = null;
  for (let i = 0; i < n; i++) {
    check();
    let hit = cache && cache.get('erkennung', i);
    if (!hit) {
      const img = await getFrame(i);
      const order = prev ? [prev, ...environments.filter((e) => e !== prev)] : environments;
      let env = null;
      for (const e of order) if (layoutMatches(img, e.layout).ok) { env = e; break; }
      hit = !env ? { env: null, res: null, size: [img.width, img.height] }
        : allowed.has(env.id) ? { env: env.id, res: recognizeFrame(img, env.layout) } : { env: env.id, res: null, gesperrt: true };
      if (cache) cache.put('erkennung', i, hit);
    }
    perFrame[i] = { t: recording.times[i], env: hit.env, res: hit.res, size: hit.size || null };
    prev = environments.find((e) => e.id === hit.env) || prev;
    if (i % 25 === 0) onProgress({ phase: 'erkennung', done: i + 1, total: n, text: `Bilderkennung: Bild ${i + 1} von ${n}` });
  }

  // 2. Trainingskontexte
  const contexts = [];
  let cur = null, lastHit = -Infinity;
  for (let i = 0; i < n; i++) {
    const f = perFrame[i];
    if (!f.env) continue;
    if (!cur || cur.env !== f.env || f.t - lastHit > LIMITS.maxContextGapMs) { cur = { env: f.env, first: i, last: i, frames: [] }; contexts.push(cur); }
    cur.last = i; cur.frames.push(i); lastHit = f.t;
  }
  const unmatched = perFrame.filter((f) => !f.env).length;

  // 3.–5. je Kontext
  const out = { version: PIPELINE_VERSION, recording: recording.id, chain: recording.chain, frames: n, unmatchedFrames: unmatched, contexts: [], method: 'model' };
  let ocr = null;
  try {
    for (const [ci, c] of contexts.entries()) {
      const env = environments.find((e) => e.id === c.env);
      const sessionId = `${recording.chain.slice(0, 16)}-k${ci + 1}`;
      const ctx = { index: ci + 1, sessionId, env: env.id, envName: env.name, firstFrame: c.first, lastFrame: c.last, frames: c.frames.length,
        startMs: perFrame[c.first].t, endMs: perFrame[c.last].t, absStart: Number.isFinite(recStart) ? recStart : null, hands: [], partials: [], rejected: [], players: [], quality: {}, notes: [] };
      out.contexts.push(ctx);
      if (!allowed.has(env.id)) {
        ctx.gesperrt = true;
        ctx.notes.push('Quelle nicht freigegeben oder dieser Aufzeichnung nicht zugeordnet: keine Bild- oder Texterkennung, keine Daten übernommen (Nachweis in Bereich 4, Zuordnung in Bereich 2).');
        continue;
      }
      if (startNote) ctx.notes.push(startNote);
      const frames = c.frames.map((i) => ({ t: perFrame[i].t, res: perFrame[i].res, seq: i }));
      const log = env.layout.regions && env.layout.regions.log;
      if (!(env.grammar && log)) {
        ctx.ohneHandUebernahme = true; // H6-b: ohne sichtbares Textprotokoll keine Handübernahme – als eigener Status sichtbar
        ctx.notes.push('Layoutprofil ohne Textprotokoll-Bereich oder Grammatik: Aktionen sind nicht zuverlässig beobachtbar, es werden keine Hände übernommen (nur Bildangaben).');
        ctx.quality = imageQuality(frames);
        continue;
      }
      if (!ocr && ocrFactory) ocr = await ocrFactory();
      if (!ocr) { ctx.ohneHandUebernahme = true; ctx.notes.push('Texterkennung nicht verfügbar – keine Aktionen auswertbar.'); ctx.quality = imageQuality(frames); continue; }
      let prev = null, ocrRuns = 0, ocrReused = 0, ocrCached = 0; // L-H14: unveränderter Protokollbereich ⇒ Ergebnis des vorigen Bildes
      for (const [k, f] of frames.entries()) {
        check();
        let lines = cache && cache.get('ocr', f.seq);
        if (lines) { ocrCached++; prev = null; } else {
          const img = await getFrame(f.seq), crop = logCrop(img, log);
          if (prev && sameCrop(prev.crop, crop)) { lines = prev.lines; ocrReused++; } else { lines = await ocr.read(img, log); ocrRuns++; }
          prev = { crop, lines };
          if (cache) cache.put('ocr', f.seq, lines);
        }
        f.lines = lines;
        if (k % 10 === 0) onProgress({ phase: 'textprotokoll', done: k + 1, total: frames.length, text: `Kontext ${ci + 1}: Textprotokoll Bild ${k + 1} von ${frames.length}` });
      }
      const tl = handsFromTextlog(frames, { trainer: env.id, recording: recording.chain, grammar: env.grammar, heroSeat: env.layout.heroSeat ?? null, recordingStart: Number.isFinite(recStart) ? recStart : 0 });
      const ns = nsOf(env.id), seen = new Map();
      // eigener Spieler: ausdrücklich bestätigter Name der Umgebung, sonst der Name auf dem eigenen Platz (Layoutprofil) in vollständigen Händen
      const selfNames = new Set(env.eigenerName ? [env.eigenerName] : tl.accepted.map((h) => h.seats.find((q) => q.seat === h.hero)?.name).filter(Boolean));
      // Abdeckung (H3): sicher gelesene Namen (≥ 2 Lesungen) und Situation des eigenen Spielers – auch für nicht übernommene Hände
      const presence = (rows) => {
        const names = [...new Set(rows.filter((r) => r.act !== 'ignore' && r.readings >= 2).map((r) => r.name))];
        const anwesend = names.map((n) => { const r = identify(env, n, sessionId); seen.set(`${ns}/${r.player}`, { key: `${ns}/${r.player}`, name: n, ...r }); return `${ns}/${r.player}`; });
        return { anwesend, situation: situationOf(rows, selfNames) };
      };
      for (const s of tl.segments) {
        const base = { game: s.seg.game, hand: s.seg.hand, tMs: s.seg.startFrame, absMs: Number.isFinite(recStart) ? recStart + s.seg.startFrame : null };
        if (s.ok) {
          const h = tl.accepted.find((x) => x.id === s.handId);
          const handId = h.source.handId;
          h.id = `${ns}:${handId}`; h.source.ns = ns; h.source.via = 'bildauswertung-textprotokoll'; h.source.environment = env.id; h.source.session = sessionId;
          const ids = assignIdentities(h, env, sessionId);
          for (const r of ids) seen.set(r.key, r);
          const heroFold = h.hero != null && h.actions.some((a) => a.seat === h.hero && a.st === 0 && a.type === 'fold');
          const cov = { anwesend: ids.map((r) => r.key), situation: h.hero == null ? 'unbekannt' : heroFold ? 'fold-preflop' : 'im-pot' };
          const v = validateHand(h);
          if (!v.ok) { ctx.rejected.push({ ...base, ...cov, reasons: v.errors.map((e) => `Regelprüfung nach Identitätszuordnung: ${e}`) }); continue; }
          ctx.hands.push({ ...base, ...cov, hand: h });
        } else {
          const rej = { ...base, ...presence(s.seg.rows || []), reasons: [...s.reasons] }; ctx.rejected.push(rej);
          const p = partialFromSegment(s.seg, rej.reasons);
          if (!p) continue;
          const players = new Map();
          for (const name of new Set(p.rows.map((r) => r.name))) { const r = identify(env, name, sessionId); const key = `${ns}/${r.player}`; players.set(name, key); seen.set(key, { key, name, ...r }); }
          const content = (await sha256(canonical({ e: env.id, g: s.seg.game, h: s.seg.hand, r: p.rows }))).slice(0, 32);
          ctx.partials.push({ ...base, id: `${ns}:${recording.chain.slice(0, 12)}-g${s.seg.game}-h${s.seg.hand}`, quality: p.quality, content,
            rows: p.rows.map((r) => ({ ...r, player: players.get(r.name) })), allRows: p.allRows, maxStreet: p.maxStreet, reasons: s.reasons });
        }
      }
      ctx.players = [...seen.values()].map((p) => ({ ...p, self: p.kind === 'eigener' || selfNames.has(p.name) }));
      ctx.quality = { ...imageQuality(frames), handsInLog: tl.handsInLog, logLines: tl.lines, logGaps: tl.gaps, ocr: { runs: ocrRuns, reused: ocrReused, cached: ocrCached }, complete: ctx.hands.length, partial: ctx.partials.length, rejected: ctx.rejected.length };
      // Sitzplatzwechsel: Name je Platz über die Hände (nur vollständige Hände kennen Plätze sicher)
      ctx.seatChanges = seatChanges(ctx.hands.map((x) => x.hand));
    }
  } finally { if (ocr) await ocr.close().catch(() => {}); }
  out.gesperrteKontexte = out.contexts.filter((c) => c.gesperrt).length;
  const offen = out.contexts.filter((c) => !c.gesperrt);
  out.status = !contexts.length ? 'kalibrierung-erforderlich' : !offen.length ? 'quelle-nicht-freigegeben' : offen.every((c) => c.ohneHandUebernahme) ? 'ohne-handuebernahme' : 'ausgewertet';
  if (!contexts.length) out.notes = [`Kein bekanntes Tischlayout erkannt (${n} Bilder). Bitte für diese Darstellung eine grafische Kalibrierung durchführen; es wurden keine Daten übernommen.`];
  out.runtimeMs = now() - t0;
  return out;
}

/** Bildbezogene Abdeckung (Anteil sicher erkannter Angaben) eines Kontexts. */
function imageQuality(frames) {
  let cards = 0, cardsOk = 0, stacks = 0, stacksOk = 0, btn = 0;
  for (const f of frames) {
    if (!f.res || f.res.layout !== 'passend') continue;
    for (const c of [...f.res.board, ...f.res.hero]) { if (c && c.state !== 'leer') { cards++; if (c.state === 'erkannt') cardsOk++; } }
    for (const s of f.res.stacks) { if (s && s.state !== 'leer') { stacks++; if (s.state === 'erkannt') stacksOk++; } }
    if (f.res.button != null) btn++;
  }
  const r = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : null);
  return { frames: frames.length, cardCoverage: r(cardsOk, cards), stackCoverage: r(stacksOk, stacks), buttonCoverage: r(btn, frames.length) };
}

/** Wechsel der Besetzung je Platz zwischen aufeinanderfolgenden vollständigen Händen (Spieler verlässt/kommt hinzu). */
function seatChanges(hands) {
  const out = []; let prev = null;
  for (const h of hands) {
    const now = new Map(h.seats.map((s) => [s.seat, s.name]));
    if (prev) {
      for (const [seat, name] of now) if (prev.has(seat) && prev.get(seat) !== name) out.push({ hand: h.source.hand, seat, from: prev.get(seat), to: name, art: 'Wechsel' });
      for (const [seat, name] of now) if (!prev.has(seat)) out.push({ hand: h.source.hand, seat, from: null, to: name, art: 'hinzugekommen (oder vorher nicht beteiligt)' });
      for (const [seat, name] of prev) if (!now.has(seat)) out.push({ hand: h.source.hand, seat, from: name, to: null, art: 'nicht mehr beteiligt' });
    }
    prev = now;
  }
  return out;
}
