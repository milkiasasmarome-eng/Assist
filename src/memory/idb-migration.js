// Übernahme des Gegnergedächtnisses aus IndexedDB nach SQLite beim ersten Start der Desktop-Anwendung mit SQLite (0.5.0).
// Läuft in der Oberfläche (dort liegt die IndexedDB) und ist in Node mit fake-indexeddb prüfbar.
//
// Ablauf (jeder Schritt muss gelingen, sonst bleibt IndexedDB in Gebrauch):
//  1. Kennzeichen vorhanden ⇒ nichts zu tun (SQLite aktiv). Das Kennzeichen liegt außerhalb der Datenbank (Desktop: eigene Datei
//     neben ihr, ipc-server.js), damit clear() oder eine gescheiterte Wiederherstellung es nicht löschen. Ohne Kennzeichen hat nur
//     ein abgebrochener Übernahmeversuch in SQLite geschrieben; solche Reste werden verworfen.
//  2. Keine IndexedDB-Datenbank oder keine Hände ⇒ Kennzeichen „none“, SQLite aktiv.
//  3. Sicherung der IndexedDB (exportBackup) als Datei (saveBackup; Desktop: fest im Nutzerdatenordner, vom Hauptprozess geprüft).
//  4. verify() der IndexedDB.
//  5. SQLite leeren (Reste eines abgebrochenen Versuchs; vor dem Kennzeichen schreibt nur die Übernahme) und importBackup.
//  6. verify() der SQLite-Seite.
//  7. Vergleich: Hände (ID, Inhalts-Prüfsumme, Reihenfolge) exakt, Hypothesen exakt, Profile und Populationswerte mit Ganzzahlen
//     exakt und Gleitkommawerten relativ ≤ 1e-9 (L-76: andere Summationsreihenfolge bei anderer Lieferung).
//  8. Erst dann das Kennzeichen setzen (ein Schreibvorgang) ⇒ SQLite aktiv. Die IndexedDB bleibt unverändert als Rückweg.
// Ein Abbruch (Prozessende) vor Schritt 8 hinterlässt kein Kennzeichen: Der nächste Start wiederholt alles ab Schritt 1; die
// Sicherungsdatei wird dabei atomar ersetzt, der Import in SQLite ist ein Schreibabschnitt (alles oder nichts).

export const FLOAT_REL_TOL = 1e-9;

/**
 * Tiefer Vergleich zweier JSON-artiger Werte: Ganzzahlen exakt, Gleitkommawerte relativ ≤ tol, sonst strikt gleich.
 * @returns {{diffs:number, maxRel:number, first:string|null}}
 */
export function compareValues(a, b, tol = FLOAT_REL_TOL) {
  const r = { diffs: 0, maxRel: 0, first: null };
  const bad = (path) => { r.diffs++; if (r.first === null) r.first = path || '(Wurzel)'; };
  const walk = (x, y, path) => {
    if (typeof x === 'number' && typeof y === 'number') {
      if (x === y || (Number.isNaN(x) && Number.isNaN(y))) return;
      if (Number.isInteger(x) && Number.isInteger(y)) { bad(path); return; }
      const rel = Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y));
      if (!(rel <= tol)) { bad(path); return; }
      r.maxRel = Math.max(r.maxRel, rel);
      return;
    }
    if (Array.isArray(x) || Array.isArray(y)) {
      if (!Array.isArray(x) || !Array.isArray(y) || x.length !== y.length) { bad(path); return; }
      for (let i = 0; i < x.length; i++) walk(x[i], y[i], `${path}[${i}]`);
      return;
    }
    if (x && y && typeof x === 'object' && typeof y === 'object') {
      const kx = Object.keys(x).filter((k) => x[k] !== undefined), ky = Object.keys(y).filter((k) => y[k] !== undefined);
      if (kx.length !== ky.length || kx.some((k) => !Object.prototype.hasOwnProperty.call(y, k) || y[k] === undefined)) { bad(path); return; }
      for (const k of kx) walk(x[k], y[k], `${path}.${k}`);
      return;
    }
    if (x !== y) bad(path);
  };
  walk(a, b, '');
  return r;
}

async function handList(mem) {
  const out = [];
  const stream = mem.b.iterHands ? mem.b.iterHands() : (async function* (b) { for (const id of await b.allHandIds()) yield await b.getHand(id); })(mem.b);
  for await (const r of stream) out.push(`${r.id}\t${r.hash}`);
  return out;
}

/**
 * Vergleicht zwei Gedächtnisse (Quelle, Ziel): Hände, Hypothesen exakt; Profile und Population mit Toleranz.
 * @returns {Promise<{ok:boolean, hands:number, profiles:number, hypotheses:number, handDiffs:number, hypothesisDiffs:number, profileDiffs:number, missingProfiles:number, populationDiffs:number, maxRel:number, first:string|null}>}
 */
export async function compareMemories(src, dst, tol = FLOAT_REL_TOL) {
  const [ha, hb] = [await handList(src), await handList(dst)];
  let handDiffs = Math.abs(ha.length - hb.length);
  for (let i = 0; i < Math.min(ha.length, hb.length); i++) if (ha[i] !== hb[i]) handDiffs++;
  const byId = (l) => new Map(l.map((h) => [h.id, h]));
  const ya = byId(await src.b.allHypotheses()), yb = byId(await dst.b.allHypotheses());
  let hypothesisDiffs = Math.abs(ya.size - yb.size);
  for (const [id, h] of ya) if (!yb.has(id) || compareValues(h, yb.get(id), 0).diffs) hypothesisDiffs++;
  const pa = new Map((await src.b.allProfiles()).map((p) => [p.key, p])), pb = new Map((await dst.b.allProfiles()).map((p) => [p.key, p]));
  let profileDiffs = 0, missingProfiles = 0, maxRel = 0, first = null;
  for (const [k, p] of pa) {
    if (!pb.has(k)) { missingProfiles++; first ??= `Profil ${k} fehlt`; continue; }
    const c = compareValues(p, pb.get(k), tol);
    if (c.diffs) { profileDiffs++; first ??= `Profil ${k}${c.first}`; }
    maxRel = Math.max(maxRel, c.maxRel);
  }
  for (const k of pb.keys()) if (!pa.has(k)) { missingProfiles++; first ??= `Profil ${k} zusätzlich`; }
  const pop = compareValues((await src.b.getMeta('population')) || {}, (await dst.b.getMeta('population')) || {}, tol);
  maxRel = Math.max(maxRel, pop.maxRel);
  if (pop.diffs) first ??= `population${pop.first}`;
  if (handDiffs) first ??= 'Hände (ID/Prüfsumme/Reihenfolge)';
  if (hypothesisDiffs) first ??= 'Hypothesen';
  const ok = !handDiffs && !hypothesisDiffs && !profileDiffs && !missingProfiles && !pop.diffs;
  return { ok, hands: ha.length, profiles: pa.size, hypotheses: ya.size, handDiffs, hypothesisDiffs, profileDiffs, missingProfiles, populationDiffs: pop.diffs, maxRel, tolerance: tol, first };
}

const verifySummary = (v) => ({ ok: v.ok, hands: v.hands, hashErrors: v.hashErrors.length, invalid: v.invalid.length, profileMismatches: v.profileMismatches.length,
  missingProfiles: v.missingProfiles.length, indexErrors: v.indexErrors.length, populationMismatch: v.populationMismatch, storageOk: v.storage ? v.storage.ok : null });

/**
 * Übernahme IndexedDB → SQLite (siehe Kopf). target: geöffnetes OpponentMemory auf SQLite (Desktop: IpcProxyBackend).
 * state: Kennzeichen lesen/schreiben (Desktop: migrationState/setMigrationState des Proxys).
 * @param {{target:object, state:{get:()=>Promise<object|null>, set:(v:object)=>Promise<void>}, hasSource:()=>Promise<boolean>, openSource:()=>Promise<object>, saveBackup:(backup:object)=>Promise<object>,
 *   hook?:(stage:string)=>Promise<void>|void, now?:()=>number}} o
 * @returns {Promise<{state:'already'|'none'|'done'|'failed', stage?:string, error?:string, source?:object, report?:object}>}
 *   Bei 'failed' ist source (falls geöffnet) das IndexedDB-Gedächtnis zum Weiterarbeiten; SQLite ist dann nicht aktiv.
 */
export async function migrateFromIndexedDb({ target, state, hasSource, openSource, saveBackup, hook = () => {}, now = Date.now }) {
  let stage = 'Zustand lesen', src = null;
  const residue = async () => { if ((await target.b.countHands()) > 0 || (await target.b.allHypotheses()).length) await target.clearAll(); };
  const none = async (reason) => { await residue(); const report = { state: 'none', at: now(), reason }; await state.set(report); return { state: 'none', report }; };
  try {
    const mark = await state.get();
    if (mark && mark.state) return { state: 'already', report: mark };
    stage = 'Quelle prüfen';
    if (!(await hasSource())) return await none('keine IndexedDB-Datenbank');
    stage = 'IndexedDB öffnen';
    src = await openSource();
    if ((await src.b.countHands()) === 0) { await src.close(); src = null; return await none('IndexedDB ohne Hände'); }
    await hook('opened');
    stage = 'Sicherung erzeugen';
    const backup = await src.exportBackup();
    if (backup.skippedCorrupt && backup.skippedCorrupt.length) throw new Error(`${backup.skippedCorrupt.length} beschädigte Hände in IndexedDB (nicht sicherbar)`);
    stage = 'Sicherung speichern';
    const saved = await saveBackup(backup);
    await hook('backup-saved');
    stage = 'IndexedDB prüfen';
    const vs = await src.verify();
    if (!vs.ok) throw new Error(`Prüfung der IndexedDB-Daten mit Abweichungen: ${JSON.stringify(verifySummary(vs))}`);
    await hook('source-verified');
    stage = 'Import nach SQLite';
    await residue(); // Rest eines abgebrochenen Versuchs
    await hook('cleared');
    const imp = await target.importBackup(backup);
    if (imp.reopenRequired) throw new Error('Sicherung in älterem Speicherformat – erneutes Öffnen nötig');
    await hook('imported');
    stage = 'SQLite prüfen';
    const vt = await target.verify();
    if (!vt.ok) throw new Error(`Prüfung der SQLite-Daten mit Abweichungen: ${JSON.stringify(verifySummary(vt))}`);
    await hook('target-verified');
    stage = 'Vergleich';
    const cmp = await compareMemories(src, target);
    if (!cmp.ok) throw new Error(`Vergleich IndexedDB/SQLite mit Abweichungen (${cmp.first}): ${JSON.stringify(cmp)}`);
    await hook('compared');
    stage = 'Aktivieren';
    const coach = await src.b.getMeta('coachSnapshot'); // Coach-Verlauf (nicht Teil der Sicherung)
    if (coach !== undefined) await target.b.setMeta('coachSnapshot', coach);
    const report = { state: 'done', at: now(), source: 'indexeddb', hands: cmp.hands, profiles: cmp.profiles, hypotheses: cmp.hypotheses,
      maxRelDiff: cmp.maxRel, tolerance: cmp.tolerance, backup: saved ? { file: saved.file ?? null, bytes: saved.bytes ?? null } : null,
      verifySource: verifySummary(vs), verifyTarget: verifySummary(vt) };
    await state.set(report); // ab hier ist SQLite aktiv
    await hook('activated');
    await src.close();
    return { state: 'done', report };
  } catch (e) {
    return { state: 'failed', stage, error: String((e && e.message) || e), source: src };
  }
}
