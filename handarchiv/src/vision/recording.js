// Modul 06 – Aufzeichnungsformat pai.aufzeichnung/1. Eine Aufzeichnung ist erst nach dem Abschluss auswertbar (Zustand
// 'abgeschlossen' + SHA-256 über Metadaten und Bilder). Bilder als PNG-Daten-URLs (Browser) bzw. beliebige Zeichenketten.
import { canonical, sha256 } from '../core/hash.js';

export const RECORDING_FORMAT = 'pai.aufzeichnung/1';
export const MAX_FRAMES = 20000;
const MAX_FRAME_CHARS = 8 * 1024 * 1024;

export function newRecording({ trainer, source = 'bildschirm', region = null, note = '' } = {}) {
  return { format: RECORDING_FORMAT, status: 'laufend', trainer: String(trainer || 'unbekannt'), source, region, note: String(note).slice(0, 500), started: new Date().toISOString(), ended: null, frames: [], checksum: null };
}

export function addFrame(rec, t, image) {
  if (rec.status !== 'laufend') throw new Error('Aufzeichnung ist nicht aktiv');
  if (rec.frames.length >= MAX_FRAMES) throw new Error(`Höchstens ${MAX_FRAMES} Bilder je Aufzeichnung`);
  if (typeof image !== 'string' || image.length > MAX_FRAME_CHARS) throw new Error('Bild ungültig oder zu groß');
  const last = rec.frames[rec.frames.length - 1];
  if (last && t <= last.t) throw new Error('Zeitstempel müssen streng steigen');
  rec.frames.push({ t, image });
}

const payload = (rec) => canonical({ format: rec.format, trainer: rec.trainer, source: rec.source, region: rec.region, note: rec.note, started: rec.started, ended: rec.ended, frames: rec.frames });

export async function finishRecording(rec) {
  if (rec.status !== 'laufend') throw new Error('Aufzeichnung ist nicht aktiv');
  rec.status = 'abgeschlossen';
  rec.ended = new Date().toISOString();
  rec.checksum = await sha256(payload(rec));
  return rec;
}

/** Geladene Aufzeichnung prüfen (Format, Felder, Grenzen, Prüfsumme). Gibt { ok, recording | error } zurück. */
export async function verifyRecording(x) {
  try {
    if (!x || x.format !== RECORDING_FORMAT) throw new Error('Keine Aufzeichnung');
    if (x.status !== 'abgeschlossen') throw new Error('Aufzeichnung nicht abgeschlossen');
    if (!Array.isArray(x.frames) || x.frames.length > MAX_FRAMES) throw new Error('Bilder ungültig');
    let lt = -Infinity;
    for (const f of x.frames) {
      if (!f || typeof f.t !== 'number' || !(f.t > lt) || typeof f.image !== 'string' || f.image.length > MAX_FRAME_CHARS) throw new Error('Bildfolge ungültig');
      lt = f.t;
    }
    const rec = { format: x.format, status: x.status, trainer: String(x.trainer), source: String(x.source), region: x.region ?? null, note: String(x.note || ''), started: String(x.started), ended: String(x.ended), frames: x.frames.map((f) => ({ t: f.t, image: f.image })), checksum: String(x.checksum) };
    const sum = await sha256(payload(rec));
    if (sum !== rec.checksum) throw new Error('Prüfsumme stimmt nicht – Datei verändert oder beschädigt');
    return { ok: true, recording: rec };
  } catch (e) { return { ok: false, error: e.message }; }
}
