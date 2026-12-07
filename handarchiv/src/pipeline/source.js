// Modul 02 – Bildquelle der Offline-Auswertung: eine ABGESCHLOSSENE Aufzeichnung (pai.aufzeichnung/2). RecordingStore.frame() lehnt
// offene Aufzeichnungen ab (keine Auswertung während der Aufnahme); hier wird zusätzlich der Status geprüft und die Prüfkette
// vollständig verifiziert, bevor ein Bild gelesen wird.
import { decodePng } from '../vision/png.js';

/**
 * @param {import('../capture/rec-store.js').RecordingStore} store
 * @param {string} id
 * @returns {{recording:{id:string, chain:string, created:string|null, times:number[], trainer:string}, getFrame:(seq:number)=>Promise<object>}}
 */
export function storeSource(store, id) {
  const info = store.info(id);
  if (!['abgeschlossen', 'wiederhergestellt'].includes(info.status)) throw new Error(`Aufzeichnung nicht abgeschlossen (Status ${info.status}) – Auswertung erst nach Ende der Aufnahme`);
  const v = store.verify(id);
  if (!v.ok) throw new Error(`Aufzeichnung beschädigt: ${v.reason}`);
  const times = store.times(id);
  // kleiner Lesepuffer: dasselbe Bild wird für Erkennung und Texterkennung direkt nacheinander gebraucht
  let last = null;
  const getFrame = async (seq) => {
    if (last && last.seq === seq) return last.img;
    const f = store.frame(id, seq);
    if (!f) throw new Error(`Bild ${seq} fehlt`);
    const img = decodePng(f.png);
    last = { seq, img };
    return img;
  };
  return { recording: { id, chain: v.chain, created: info.created || null, start: info.start || null, times, trainer: info.trainer }, getFrame };
}
