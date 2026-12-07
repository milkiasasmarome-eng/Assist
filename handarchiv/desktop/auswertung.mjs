// Auswertungsthread der Desktop-Anwendung: wertet genau EINE abgeschlossene Aufzeichnung offline aus (Layoutzuordnung, Bilderkennung,
// Texterkennung, Rekonstruktion, Regelprüfung, Identität, Teilbeobachtungen) und liefert das Ergebnis an den Hauptprozess. Startet nur,
// wenn keine Aufnahme offen ist; der Hauptprozess beendet den Thread, sobald eine Aufnahme beginnt. Zwischenstände je Bild liegen in
// einer eigenen Datei (Fortsetzung nach Abbruch). Keine Netzzugriffe, keine Schreibzugriffe auf Aufzeichnungen.
import { parentPort, workerData } from 'node:worker_threads';

const R = (rel) => new URL(rel, workerData.root).href;
const send = (m) => parentPort.postMessage(m);
try {
  const { RecordingStore } = await import(R('src/capture/rec-store.js'));
  const { storeSource } = await import(R('src/pipeline/source.js'));
  const { analyzeRecording, CACHE_VERSION } = await import(R('src/pipeline/analyze.js'));
  const { FrameCache } = await import(R('src/pipeline/cache.js'));
  const { nodeOcrFactory } = await import(R('src/pipeline/ocr-node.js'));
  const { buildEnvironment, environmentsSignature } = await import(R('src/layouts/profiles.js'));

  const envs = [];
  for (const e of workerData.environments) {
    try { envs.push(buildEnvironment(e.layout, e.grammar, e.settings)); } // settings.freigegeben vom Archiv (Nachweisprüfung)
    catch (err) { send({ type: 'progress', text: `Profil ${e.layout && e.layout.id} übersprungen: ${err.message}` }); }
  }
  const store = new RecordingStore(workerData.recDir);
  send({ type: 'progress', text: 'Prüfkette der Aufzeichnung wird geprüft …' });
  const { recording, getFrame } = storeSource(store, workerData.id);
  const freigabe = Array.isArray(workerData.freigabe) ? workerData.freigabe : []; // H1: zugeordnet UND freigegeben (Archiv)
  const scope = `${recording.chain}:${await environmentsSignature(envs, CACHE_VERSION, freigabe)}`;
  const cache = new FrameCache(workerData.cacheFile, scope);
  const resumed = cache.count();
  if (Object.keys(resumed).length) send({ type: 'progress', text: `Fortsetzung aus Zwischenstand (${Object.entries(resumed).map(([k, v]) => `${k}: ${v}`).join(', ')})` });
  let lastP = 0;
  try {
    const res = await analyzeRecording({
      recording, getFrame, environments: envs, freigabe, ocrFactory: nodeOcrFactory(), cache,
      onProgress: (p) => { if (Date.now() - lastP > 1000) { lastP = Date.now(); send({ type: 'progress', text: p.text }); } },
    });
    send({ type: 'result', res });
  } finally { cache.close(); store.closeReaders(); }
} catch (e) {
  send({ type: 'error', error: String((e && e.message) || e).slice(0, 1000) });
}
