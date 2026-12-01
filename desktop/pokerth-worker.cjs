// Lesethread für PokerTH-Handprotokolle (0.6.0, S10): node:sqlite liest synchron – hier außerhalb des Hauptprozess-Threads,
// mit Speicher- und Zeitgrenze (main.cjs). Liefert nur Tabellenzeilen zurück.
'use strict';
const { parentPort, workerData } = require('node:worker_threads');
import(workerData.reader)
  .then((m) => parentPort.postMessage({ ok: true, rows: m.readPokerThLog(workerData.bytes) }))
  .catch((e) => parentPort.postMessage({ ok: false, error: String(e && e.message || e) }));
