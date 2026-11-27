// Migrationen des Speicherformats. Jede Migration: { from, to, description, up(backend) }.
// Vor jeder Migration übergibt OpponentMemory.open eine vollständige Rohdatensicherung an den Rückruf onBeforeMigration
// (die Browser-App hält sie zum Herunterladen bereit; Node-Werkzeuge speichern sie als Datei).
//
// Version 1 ist das erste veröffentlichte Format; Migrationen kommen hinzu, sobald sich das Format ändert.
// Version 0 = Speicher mit Händen, aber ohne Versionskennung (z. B. von Hand befüllt): wird als 1 übernommen,
// danach erfolgt eine Neuberechnung der Profile aus den Rohdaten.

export const MIGRATIONS = [
  {
    from: 0, to: 1,
    description: 'Unversionierter Speicher: Profile aus Rohdaten neu berechnen',
    async up(backend) {
      // Profile sind abgeleitet; sie werden verworfen und beim nächsten rebuild() neu erzeugt.
      for (const p of await backend.allProfiles()) await backend.deleteProfile(p.key);
      await backend.setMeta('needsRebuild', true);
    },
  },
  {
    from: 1, to: 2,
    description: 'PAI 0.3.0: Profilformat 2 (Relevanz-Sicht nach Pausen, Abschnitte) – Profile aus Rohdaten neu berechnen; Rohdaten bleiben unverändert',
    async up(backend) {
      await backend.setMeta('needsRebuild', true);
    },
  },
  {
    from: 2, to: 3,
    description: 'PAI 0.4.0: keine Relevanz-Sicht für Verhältnis-Kennzahlen (af), keine NaN-Werte in Profilen – Profile aus Rohdaten neu berechnen; Rohdaten bleiben unverändert',
    async up(backend) {
      await backend.setMeta('needsRebuild', true);
    },
  },
];
