// Einzige Quelle der Programmversion des Poker-Handarchivs (Kern, Oberfläche, Desktop-Paket, Sicherungen, Exporte).
// Schema: MAJOR.MINOR.PATCH[-dev|-rc.N] (rc = Freigabekandidat; Freigabe nur nach Abnahme und ausdrücklicher Nutzerfreigabe).
// Abgeleitet aus PAI 0.6.0-dev (Ausgangscommit 6b85b8c); SCHEMA.hand und SCHEMA.store bleiben die Formate des übernommenen
// Gegnergedächtnisses (Änderungen nur mit Migration, src/memory/migrate.js).
export const VERSION = '0.2.0-rc.2';
export const PRODUCT = 'Poker-Handarchiv';
export const APP_ID = 'de.pai.handarchiv';
export const SCHEMA = {
  hand: 'pai.hand/1',
  store: 4,
  archive: 'pai.handarchiv/2', // K2: Nachweise, Quellenzuordnung, Abdeckung (Migration src/memory/migrate.js ARCHIVE_MIGRATIONS)
  recording: 'pai.aufzeichnung/2',
};
