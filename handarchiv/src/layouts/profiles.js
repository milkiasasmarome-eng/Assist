// Modul 03 – Trainingsumgebungen: Layoutprofil (pai.layout/1) + optionale Grammatik des Textprotokolls (pai.grammatik/1) + Festlegungen
// des Nutzers (Identitätsregel; Herkunft quelle.json, Freigabe nur per Nachweis im Archiv, src/policy/quelle.js). Der Kern kennt keinen Trainer: Er erhält nur dieses
// Umgebungsobjekt. Mitgelieferte Profile liegen als reine Daten unter src/layouts/<ordner>/ (profil.json, grammatik.json); eigene Profile
// aus der Kalibrierung im Nutzerdatenordner. Ein Trainer wird entfernt, indem sein Ordner bzw. seine Profildatei gelöscht wird.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLayout } from '../vision/layout.js';
import { compileGrammar } from './grammar.js';
import { environmentId } from '../identity/identity.js';
import { sha256, canonical } from '../core/hash.js';
import { normalizeQuelle } from '../policy/quelle.js';

const MAX_PROFILE_BYTES = 2 * 1048576;

/**
 * @param {object} layoutJson Layoutprofil
 * @param {object|null} grammarJson Grammatik oder null (dann keine Handübernahme, nur Bildangaben)
 * @param {{identitaet?:'stabil'|'sitzung', generischStabil?:boolean, freigegeben?:boolean, eigenerName?:string|null, version?:string}} [settings]
 *   freigegeben setzt nur das Archiv (Nachweisprüfung, src/policy/quelle.js); Werkzeuge und Tests übergeben es ausdrücklich.
 * @param {object|null} [quelleJson] Herkunftsangabe (quelle.json des Profilordners); fehlt sie, ist die Quelle „unbekannt“
 */
export function buildEnvironment(layoutJson, grammarJson = null, settings = {}, quelleJson = null) {
  const layout = validateLayout(layoutJson);
  let grammar = null;
  if (grammarJson) {
    grammar = compileGrammar(grammarJson);
    if (layout.logGrammar && layout.logGrammar !== grammar.id) throw new Error(`Layoutprofil ${layout.id} erwartet Grammatik ${layout.logGrammar}, erhalten ${grammar.id}`);
  }
  return {
    id: environmentId(layout.id), name: layout.trainer, layoutId: layout.id, layout, grammar,
    grammarSource: grammarJson || null, layoutSource: layoutJson,
    identitaet: settings.identitaet === 'stabil' ? 'stabil' : 'sitzung',
    generischStabil: settings.generischStabil === true,
    freigegeben: settings.freigegeben === true,
    eigenerName: typeof settings.eigenerName === 'string' && settings.eigenerName ? settings.eigenerName.slice(0, 80) : null,
    quelle: normalizeQuelle(quelleJson), quelleSource: quelleJson || null,
    version: typeof settings.version === 'string' ? settings.version.slice(0, 40) : null,
  };
}

/** Profilordner lesen (profil.json, optional grammatik.json). */
export function loadProfileDir(dir, settings = {}) {
  const read = (f) => {
    const p = join(dir, f);
    if (!existsSync(p)) return null;
    if (statSync(p).size > MAX_PROFILE_BYTES) throw new Error(`${f} zu groß`);
    return JSON.parse(readFileSync(p, 'utf8'));
  };
  const layout = read('profil.json');
  if (!layout) throw new Error(`Kein Layoutprofil in ${dir}`);
  return buildEnvironment(layout, read('grammatik.json'), settings, read('quelle.json'));
}

/** Alle mitgelieferten Profilordner (src/layouts/<ordner>/profil.json). */
export function builtinProfileDirs(root = fileURLToPath(new URL('.', import.meta.url))) { // fileURLToPath: unter Windows kein „/C:/…“
  return readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(root, d.name, 'profil.json'))).map((d) => join(root, d.name));
}

/** Prüfsumme der auswertungsrelevanten Einstellungen (für den Zwischenspeicher). */
export async function environmentsSignature(envs, version, freigabe = []) {
  // Freigabestand gehört zum Schlüssel (H1): Bilder einer gesperrten Umgebung werden ohne Erkennung zwischengespeichert; nach einer
  // späteren Freigabe dürfen diese Einträge nicht wiederverwendet werden.
  return (await sha256(canonical({ v: version, e: envs.map((e) => ({ id: e.id, l: e.layoutSource, g: e.grammarSource })), f: [...freigabe].sort() }))).slice(0, 24);
}
