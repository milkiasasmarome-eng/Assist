// Adapterverzeichnis (0.6.0, AP3): einzige Stelle des Kerns, die die vorhandenen Traineradapter kennt. Adapter werden dynamisch
// geladen; fehlt eine Adapterdatei (entfernt oder nicht ausgeliefert), meldet loadAdapter „nicht verfügbar“ mit Grund, und die
// abhängigen Funktionen werden in der Oberfläche als nicht verfügbar gekennzeichnet. Allgemeine Datenverarbeitung, Prüfung,
// Mathematik, ML, Gedächtnis und Datenbank importieren keinen Adapter (Prüfung: tools/deps.js, Regel „Kern → Adapter“).
import { registerGrammar } from '../../vision/textlog.js';

/** Bekannte Adapter. ns: Namensraum der Spieler-Kennungen dieser Quelle (getrennt von allen anderen Quellen). */
export const ADAPTERS = Object.freeze([
  Object.freeze({ id: 'pokertrainer', label: 'Eigener PokerTrainer', file: 'pokertrainer.js', ns: 'pokertrainer', url: 'https://milkiasasmarome-eng.github.io/pokertrainer/', provides: ['backup-import', 'live-events'] }),
  Object.freeze({ id: 'pokertrainer-events', label: 'PokerTrainer-Ereignisprotokoll', file: 'pokertrainer-events.js', ns: 'pokertrainer', provides: ['event-log-import'] }),
  Object.freeze({ id: 'pokerth-log', label: 'PokerTH-Handprotokoll (*.pdb)', file: 'pokerth-log.js', ns: 'pokerth-log', provides: ['handlog-import'] }),
  Object.freeze({ id: 'pokerth-textlog', label: 'PokerTH 1.1 (Textprotokoll)', file: 'pokerth-textlog.js', ns: null, provides: ['textlog-grammar'] }),
]);

const cache = new Map();
/** @returns {Promise<{available:true, id:string, module:object, descriptor:object}|{available:false, id:string, reason:string, descriptor?:object}>} */
export function loadAdapter(id) {
  const d = ADAPTERS.find((a) => a.id === id);
  if (!d) return Promise.resolve({ available: false, id, reason: `Adapter „${id}“ ist nicht bekannt` });
  if (!cache.has(id)) {
    const url = new URL(`./${d.file}`, import.meta.url).href; // berechnete Adresse: optional, kein statischer Import
    cache.set(id, import(url).then(
      (module) => ({ available: true, id, module, descriptor: d }),
      (e) => ({ available: false, id, descriptor: d, reason: `Adapter „${d.label}“ nicht verfügbar (${String(e && e.message || e).slice(0, 160)})` })));
  }
  return cache.get(id);
}

/** Alle Adapter mit einer Fähigkeit, jeweils mit Verfügbarkeit. */
export const adaptersProviding = (cap) => Promise.all(ADAPTERS.filter((a) => a.provides.includes(cap)).map((a) => loadAdapter(a.id)));

/** Grammatiken aller verfügbaren Textprotokoll-Adapter registrieren; liefert die verfügbaren Grammatiken. */
export async function loadTextlogGrammars() {
  const out = [];
  for (const r of await adaptersProviding('textlog-grammar')) if (r.available && r.module.GRAMMAR) out.push(registerGrammar(r.module.GRAMMAR));
  return out.map((g) => ({ id: g.id, label: g.label }));
}
