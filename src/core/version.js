// Einzige Quelle der Programmversion (Kern, Oberfläche, Desktop-Paket, Sicherungen, Benchmark-Datensätze).
// Schema: MAJOR.MINOR.PATCH[-dev]; strategisch relevante Änderungen erhöhen zusätzlich ENGINE_VERSION (src/strategy/engine.js),
// Änderungen der Standardkonfiguration deren id (src/strategy/config.js). Verlauf: docs/VERSIONEN.md.
export const VERSION = '0.5.1-dev';
export const SCHEMA = {
  hand: 'pai.hand/1',
  store: 3,
  benchmark: 'pai.benchmark/1',
};
