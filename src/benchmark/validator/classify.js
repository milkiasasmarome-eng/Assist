// System C (Prototyp) – nachvollziehbare Fehlerklassifikation. Jede Klasse hat einen Standard-Schweregrad und eine
// Nachweisregel: Ein Befund wird nur erzeugt, wenn der dort genannte Nachweis vorliegt (Spezifikation, Abschnitt 7).

export const SEVERITIES = ['hinweis', 'gering', 'mittel', 'hoch', 'kritisch'];

export const ERROR_CLASSES = Object.freeze({
  'E-REGEL': { name: 'Regelfehler', severity: 'kritisch', evidence: 'Gegenbeispiel: Aktion bzw. Abrechnung verletzt eine benannte Regel des Regelsatzes systemc-nlhe-1 (Regelnummer, Zustand vor der Aktion, zulässige Menge).' },
  'E-RECHEN': { name: 'Rechenfehler', severity: 'hoch', evidence: 'Als "exact" gekennzeichneter Wert weicht um mehr als die Toleranz vom exakt bewiesenen Referenzwert ab; oder ein "monte-carlo"-Wert liegt nach Holm-Korrektur signifikant neben dem exakten Wert.' },
  'E-LECK': { name: 'Informationsleck', severity: 'kritisch', evidence: 'Feldpfad im Entscheidungsteil, der Information enthält, die zur Entscheidungszeit nicht öffentlich war (verdeckte Karten anderer, spätere Board-Karten oder Aktionen, Ergebnisfelder).' },
  'E-KALIB': { name: 'Kalibrierungsfehler', severity: 'mittel', evidence: 'Je Kontext mit Mindestumfang: ECE über der Grenze oder mindestens ein Block (≥ Mindestblockgröße) nach Holm-Korrektur signifikant fehlkalibriert; Zuverlässigkeitsdiagramm beigefügt.' },
  'E-STRAT': { name: 'Strategischer Fehler mit EV-Verlust', severity: 'nach EV-Verlust', evidence: 'Nur in Referenzsituationen mit festgelegter, dokumentierter Gegnerstrategie: exakter EV jeder Alternative; Verlust = max EV − EV(gewählt) > 0. Schweregrad: < 0,1 BB gering, < 1 BB mittel, sonst hoch.' },
  'E-ZEIT': { name: 'Zeitüberschreitung', severity: 'mittel', evidence: 'Gemessene Rechenzeit über dem Zeitbudget (Standard 2.000 ms) bei einer Messung ohne parallele Last; Messungen unter Last nur als Hinweis.' },
  'E-FORMAT': { name: 'Datenformatfehler', severity: 'hoch', evidence: 'Verstoß gegen das JSON-Schema bzw. die Formatprüfung (Feldpfad), falsches Siegel/Prüfsumme oder nicht lesbare Zeile (Zeilennummer).' },
  'E-ABBRUCH': { name: 'Unvollständiger Lauf', severity: 'hoch', evidence: 'Erwartete Ergebnisse fehlen (abgebrochener Lauf, fehlende Seeds); der betroffene Vergleich gilt als nicht durchgeführt.' },
});

/** Schweregrad eines strategischen Fehlers aus dem EV-Verlust in Big Blinds. */
export function strategicSeverity(lossBB) {
  if (!(lossBB > 0)) return 'hinweis';
  if (lossBB < 0.1) return 'gering';
  if (lossBB < 1) return 'mittel';
  return 'hoch';
}

/**
 * Erzeugt einen Befund. Ohne Nachweis (proof) wird kein Befund erzeugt.
 * @param {keyof ERROR_CLASSES} cls
 * @param {{path?:string, message:string, expected?:any, observed?:any, proof:string|object, severity?:string, rule?:string}} d
 */
export function finding(cls, d) {
  const def = ERROR_CLASSES[cls];
  if (!def) throw new Error(`System C: unbekannte Fehlerklasse ${cls}`);
  if (!d || d.proof === undefined || d.proof === null || d.proof === '') throw new Error(`System C: Befund ${cls} ohne Nachweis`);
  const severity = d.severity || (def.severity === 'nach EV-Verlust' ? 'mittel' : def.severity);
  if (!SEVERITIES.includes(severity)) throw new Error(`System C: unbekannter Schweregrad ${severity}`);
  const out = { class: cls, name: def.name, severity, message: d.message, proof: d.proof };
  for (const k of ['path', 'expected', 'observed', 'rule', 'tolerance']) if (d[k] !== undefined) out[k] = d[k];
  return out;
}

/** Zählt Befunde je Klasse und Schweregrad. */
export function summarizeFindings(list) {
  const byClass = {}, bySeverity = {};
  for (const f of list) {
    byClass[f.class] = (byClass[f.class] || 0) + 1;
    bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
  }
  return { total: list.length, byClass, bySeverity };
}

/**
 * Vollständigkeit eines Laufs: Fehlen erwartete Einheiten (Seeds, Tische, Datensätze), wird der Vergleich nicht als
 * durchgeführt gewertet (E-ABBRUCH). Spezifikation, Abschnitt 6.5.
 */
export function checkCompleteness(expected, got, what = 'Seeds') {
  const have = new Set(got);
  const missing = expected.filter((x) => !have.has(x));
  if (!missing.length) return [];
  return [finding('E-ABBRUCH', { message: `${missing.length} von ${expected.length} ${what} fehlen`, expected: expected.length, observed: got.length, proof: { missing } })];
}
