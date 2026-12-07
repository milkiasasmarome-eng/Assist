// Korrekturrahmen K2 (M7, Befund NEU-1 Speicher) – Grenzen einer Aufzeichnung an einer Stelle, rein (Renderer und Node).
// Es gilt die erste erreichte Grenze. Bei 2 Bildern/s ist das die Bildzahl (20.000 Bilder ≈ 2 h 46 min), nicht die Dauer von 4 h.
export const AUFNAHME_GRENZEN = Object.freeze({
  frames: 20000,              // Bilder je Aufzeichnung (zugleich Grenze der Auswertung)
  durationMs: 4 * 3600000,    // Aufnahmedauer
  fileBytes: 12 * 1024 ** 3,  // Dateigröße (GiB)
});

/**
 * Geschätzte Restdauer bis zur ersten Grenze in Sekunden (Bildzahl, Dauer, Dateigröße; die Dateigröße erst nach 30 s mit gemessener Rate).
 * @param {{ frames: number, seconds: number, bytes: number, fps: number }} st
 */
export function restSekunden({ frames, seconds, bytes, fps }) {
  const G = AUFNAHME_GRENZEN, r = [(G.frames - frames) / Math.max(0.1, fps), G.durationMs / 1000 - seconds];
  if (seconds >= 30 && bytes > 0) r.push((G.fileBytes - bytes) / (bytes / seconds));
  return Math.max(0, Math.floor(Math.min(...r)));
}
