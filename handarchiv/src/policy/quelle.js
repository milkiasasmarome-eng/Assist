// Modul 03a – Zulässigkeit von Trainingsquellen (Korrekturrahmen K2, Befund H1/M9). Rein, ohne Trainernamen: Was ein Trainer ist,
// steht als Daten in seinem Profilordner (src/layouts/<ordner>/quelle.json). Grundlage sind die Grundsätze 1–2 in AGENTS.md:
//   „Modul B (Computer Vision Research) arbeitet nur offline auf aufgezeichneten Bildern der eigenen Oberfläche oder synthetischer
//    Renderings“ und „keine Daten echter Mitspieler ohne Berechtigung“.
// Eine erkannte Tischdarstellung, ein vorhandenes Layoutprofil, ein Konfigurationsfeld oder eine bloße Bestätigung sind KEIN Nachweis.
// Freigegeben ist eine Umgebung nur, wenn
//   1. ihre Quellklasse nach AGENTS.md zulässig ist (QUELLKLASSEN; Änderung nur durch den Eigentümer, nie im Code umgehen),
//   2. für ihre aktuelle Layout-/Grammatik-Fassung ein Nachweis im Archiv steht, der zum mitgelieferten Profil passt
//      (eigenes Programm: SHA-256 der vom Nutzer gewählten Programmdatei steht in quelle.json; die Prüfsumme bildet der Hauptprozess),
//   3. der Nutzer die Bedingungen (nur Computergegner, kein Echtgeld) ausdrücklich bestätigt hat und
//   4. kein späterer Widerruf vorliegt.
// Zusätzlich wird eine Aufzeichnung nur für die Umgebungen ausgewertet, für die sie beim Aufnahmestart oder nachträglich ausdrücklich
// zugeordnet wurde (Archivtabelle ha_quellen). Unbekannte oder nicht freigegebene Quellen werden weder ausgewertet noch übernommen,
// profiliert, berichtet oder exportiert.

import { sha256, canonical } from '../core/hash.js';

export const QUELLE_FORMAT = 'pai.quelle/1';

/** Quellklassen und ihre Zulässigkeit nach AGENTS.md (Stand 07.12.2026). */
export const QUELLKLASSEN = Object.freeze({
  'eigenes-programm': { zulaessig: true, text: 'eigenes Trainingsprogramm (eigene Oberfläche, Computergegner)' },
  synthetisch: { zulaessig: true, text: 'synthetische Renderings (Prüfumgebung)' },
  'fremdes-programm': { zulaessig: false, text: 'fremdes Programm – nach AGENTS.md Grundsatz 2 nicht zulässig (Entscheidung des Eigentümers nötig)' },
  unbekannt: { zulaessig: false, text: 'Herkunft nicht belegt (z. B. eigene Kalibrierung) – nicht zulässig' },
});

const HEX64 = /^[0-9a-f]{64}$/;

/**
 * Herkunftsangabe eines Profils prüfen (quelle.json). Fehlt sie, ist die Quelle „unbekannt“.
 * @returns {{format:string, quellklasse:string, programm:string|null, version:string|null, computergegner:boolean, echtgeld:boolean,
 *   herkunft:string|null, nachweis:{art:string, werte:{sha256:string, stand:string|null}[]}|null}}
 */
export function normalizeQuelle(json) {
  if (json == null) return { format: QUELLE_FORMAT, quellklasse: 'unbekannt', programm: null, version: null, computergegner: false, echtgeld: false, herkunft: null, nachweis: null };
  if (typeof json !== 'object' || json.format !== QUELLE_FORMAT) throw new Error(`quelle.json: Format ${QUELLE_FORMAT} erwartet`);
  const klasse = String(json.quellklasse || '');
  if (!Object.hasOwn(QUELLKLASSEN, klasse)) throw new Error(`quelle.json: unbekannte Quellklasse „${klasse}“`);
  let nachweis = null;
  if (json.nachweis) {
    if (json.nachweis.art !== 'programmdatei-sha256' && json.nachweis.art !== 'synthetisch') throw new Error('quelle.json: Nachweisart programmdatei-sha256 oder synthetisch erwartet');
    const werte = (json.nachweis.werte || []).map((w) => ({ sha256: String(w.sha256 || '').toLowerCase(), stand: w.stand ? String(w.stand).slice(0, 80) : null }));
    if (json.nachweis.art === 'programmdatei-sha256' && (!werte.length || !werte.every((w) => HEX64.test(w.sha256)))) throw new Error('quelle.json: SHA-256-Werte der Programmdatei fehlen oder sind ungültig');
    nachweis = { art: json.nachweis.art, werte };
  }
  if (klasse === 'eigenes-programm' && (!nachweis || nachweis.art !== 'programmdatei-sha256')) throw new Error('quelle.json: eigenes Programm ohne Programmdatei-Nachweis');
  return {
    format: QUELLE_FORMAT, quellklasse: klasse, programm: json.programm ? String(json.programm).slice(0, 80) : null, version: json.version ? String(json.version).slice(0, 40) : null,
    computergegner: json.computergegner === true, echtgeld: json.echtgeld === true, herkunft: json.herkunft ? String(json.herkunft).slice(0, 300) : null, nachweis,
  };
}

/**
 * Prüft, ob ein angebotener Nachweis zur Herkunftsangabe passt (vor dem Anlegen im Archiv).
 * @param {object} quelle normalisierte Herkunftsangabe der Umgebung
 * @param {{art:string, sha256?:string|null}} angebot
 * @returns {{ok:true}|{ok:false, grund:string}}
 */
export function pruefeAngebot(quelle, angebot) {
  const k = QUELLKLASSEN[quelle.quellklasse];
  if (!k || !k.zulaessig) return { ok: false, grund: `Quellklasse „${quelle.quellklasse}“: ${k ? k.text : 'unbekannt'}` };
  if (quelle.echtgeld) return { ok: false, grund: 'Programm mit Echtgeld ist nie zulässig' };
  if (!quelle.computergegner) return { ok: false, grund: 'Profil belegt keine reine Computergegner-Umgebung' };
  if (!quelle.nachweis) return { ok: false, grund: 'Profil enthält keine Nachweisangabe' };
  if (angebot.art !== quelle.nachweis.art) return { ok: false, grund: `Nachweisart ${quelle.nachweis.art} erwartet` };
  if (angebot.art === 'programmdatei-sha256') {
    const h = String(angebot.sha256 || '').toLowerCase();
    if (!HEX64.test(h)) return { ok: false, grund: 'Prüfsumme der Programmdatei fehlt' };
    if (!quelle.nachweis.werte.some((w) => w.sha256 === h)) return { ok: false, grund: 'Die gewählte Programmdatei gehört nicht zu diesem Profil (Prüfsumme unbekannt)' };
  }
  return { ok: true };
}

/**
 * Freigabe einer Umgebung aus Herkunftsangabe und Nachweisprotokoll (Einträge in Reihenfolge, append-only).
 * @param {{quelle:object, layoutSig:string}} env
 * @param {{art:'nachweis'|'widerruf', layout_sig:string|null, datei_sha256:string|null, bestaetigt:number|boolean}[]} eintraege
 * @returns {{freigegeben:boolean, klasse:string, grund:string}}
 */
export function freigabe(env, eintraege) {
  const quelle = env.quelle || normalizeQuelle(null);
  const k = QUELLKLASSEN[quelle.quellklasse];
  if (!k || !k.zulaessig) return { freigegeben: false, klasse: quelle.quellklasse, grund: k ? k.text : 'Quellklasse unbekannt' };
  let gueltig = null;
  for (const e of eintraege) {
    if (e.art === 'widerruf') { gueltig = null; continue; }
    if (e.art !== 'nachweis' || !e.bestaetigt || e.layout_sig !== env.layoutSig) continue;
    const p = pruefeAngebot(quelle, { art: quelle.nachweis ? quelle.nachweis.art : '', sha256: e.datei_sha256 });
    if (p.ok) gueltig = e;
  }
  if (!gueltig) return { freigegeben: false, klasse: quelle.quellklasse, grund: 'kein gültiger Nachweis für diese Profilfassung (Programmdatei prüfen und Bedingungen bestätigen)' };
  return { freigegeben: true, klasse: quelle.quellklasse, grund: k.text };
}

/** Prüfsumme der auswertungsrelevanten Profilfassung (Layout + Grammatik); ein Nachweis gilt nur für diese Fassung. */
export async function layoutSignatur(layoutSource, grammarSource = null) {
  return sha256(canonical({ l: layoutSource ?? null, g: grammarSource ?? null }));
}
