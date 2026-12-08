// Korrekturrahmen K2 (M7-h) – Aufbewahrung von Aufzeichnungsdateien. Rein (ohne Datei- oder Archivzugriff), damit testbar.
// Sichere Vorgabe: nie löschen. Mit einer Frist von N Tagen werden nur Aufzeichnungen VORGESCHLAGEN, deren Auswertung vollständig
// ins Archiv übernommen wurde (Status „übernommen“, kein gesperrter Kontext) und deren Übernahme mindestens N Tage zurückliegt.
// Nie vorgeschlagen: offene, laufende, eingereihte, unvollständige, nicht ausgewertete, fehlgeschlagene, unterbrochene,
// gesperrte („Quelle nicht freigegeben“) Aufzeichnungen und solche mit „Kalibrierung erforderlich“. Gelöscht wird erst nach
// Bestätigung durch den Nutzer; die Archivdaten (Hände, Spieler, Berichte) bleiben erhalten.

export const AUFBEWAHRUNG_STANDARD = null; // nie löschen
export const TAG_MS = 86400000;

/** Frist prüfen: null (nie) oder ganze Tage 1–3650. */
export function normalizeTage(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 3650) throw new Error('Aufbewahrungsfrist: ganze Tage von 1 bis 3650 oder leer (nie löschen)');
  return n;
}

/**
 * @param {Array<{id:string, chain:string, status:string, open?:boolean, fileBytes?:number, trainer?:string, created?:string}>} dateien Aufzeichnungsdateien
 * @param {Array<{chain:string, status:string, ergebnis?:string|null, uebernommen?:string|null, gesperrt?:number}>} archiv Archivstand je Aufzeichnung
 * @param {{ tage: number|null, jetzt: number, belegt?: Set<string> }} o belegt = offen, eingereiht oder in Auswertung (ids)
 */
export function loeschKandidaten(dateien, archiv, { tage, jetzt, belegt = new Set() }) {
  if (tage === null || tage === undefined) return [];
  const grenze = jetzt - normalizeTage(tage) * TAG_MS, byChain = new Map(archiv.map((a) => [a.chain, a]));
  const out = [];
  for (const f of dateien) {
    if (f.open || belegt.has(f.id) || !['abgeschlossen', 'wiederhergestellt'].includes(f.status)) continue;
    const a = byChain.get(f.chain);
    // nur mit Ergebnis „ausgewertet“: „übernommen“ steht auch bei „kalibrierung-erforderlich“ und „ohne-handuebernahme“ (keine Daten;
    // die Datei wird nach einer Kalibrierung noch gebraucht – Gegenprüfung K2)
    if (!a || a.status !== 'übernommen' || a.ergebnis !== 'ausgewertet' || !a.uebernommen || (a.gesperrt || 0) > 0) continue;
    const t = Date.parse(a.uebernommen);
    if (!Number.isFinite(t) || t > grenze) continue;
    out.push({ id: f.id, chain: f.chain, trainer: f.trainer || '', created: f.created || null, uebernommen: a.uebernommen, bytes: f.fileBytes || 0 });
  }
  return out;
}
