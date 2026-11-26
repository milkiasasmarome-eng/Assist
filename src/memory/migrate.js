// Migrationen des Speicherformats. Jede Migration: { from, to, description, up(backend) }.
// Vor jeder Migration erstellt OpponentMemory.open eine vollständige Sicherung (onBeforeMigration).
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
];
