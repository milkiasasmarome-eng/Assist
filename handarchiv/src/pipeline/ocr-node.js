// Modul 02 – Texterkennung des Protokollbereichs in Node (Desktop-Hauptprozess bzw. dessen Auswertungs-Thread, Werkzeuge, Tests).
// tesseract.js (Apache-2.0) mit lokal mitgelieferten englischen Sprachdaten (@tesseract.js-data/eng); kein Netzzugriff: langPath zeigt
// auf den lokalen Ordner, cacheMethod 'none' verhindert Schreibzugriffe außerhalb des Nutzerdatenordners.
import { createRequire } from 'node:module';
import { prepLog, toBmp, OCR_PARAMS, readLogLines } from '../vision/ocr-log.js';

const require = createRequire(import.meta.url);

/**
 * Fabrik für analyzeRecording({ ocrFactory }). Ein Arbeiter je Auswertung, sequenziell (Speicher- und CPU-Begrenzung).
 * @returns {() => Promise<{read:(img:object, rect:object)=>Promise<string[]>, close:()=>Promise<void>}>}
 */
export function nodeOcrFactory() {
  return async () => {
    const Tesseract = require('tesseract.js');
    const eng = require('@tesseract.js-data/eng');
    const worker = await Tesseract.createWorker('eng', 1, { langPath: eng.langPath, gzip: true, cacheMethod: 'none' });
    await worker.setParameters(OCR_PARAMS);
    return {
      read: (img, rect) => readLogLines(worker, Buffer.from(toBmp(prepLog(img, rect)))),
      close: () => worker.terminate(),
    };
  };
}
