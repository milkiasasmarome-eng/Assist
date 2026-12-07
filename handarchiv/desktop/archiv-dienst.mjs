// Archivdienst der Desktop-Anwendung (eigener Thread): besitzt die Archivdatei (handarchiv.sqlite) und beantwortet die zugelassenen
// Aufträge des Hauptprozesses. Der Hauptprozess prüft Absender und Aufnahmesperre; hier werden Argumente geprüft und begrenzt.
// Berichtsrechnungen brechen ab, sobald eine Aufnahme beginnt (gemeinsames Flag), und werden danach nachgeholt.
import { parentPort, workerData } from 'node:worker_threads';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const R = (rel) => new URL(rel, workerData.root).href;
const { Archive, restoreArchive } = await import(R('src/archive/archive.js'));
const { buildEnvironment, loadProfileDir, builtinProfileDirs } = await import(R('src/layouts/profiles.js'));
const { compileGrammar } = await import(R('src/layouts/grammar.js'));
const { playerProfile, allProfiles, perSessionStats, STYLE_MIN_HANDS } = await import(R('src/stats/profiles.js'));
const { sessionReport } = await import(R('src/review/retro.js'));
const { exportXlsx, exportCsv } = await import(R('src/export/workbook.js'));

const flag = workerData.flag;
const recordingActive = () => Atomics.load(flag, 0) === 1;
let archive = await Archive.open(workerData.file);
await syncBuiltins();

/** Mitgelieferte Profile (src/layouts/<ordner>) eintragen bzw. aktualisieren; Festlegungen des Nutzers bleiben erhalten. */
async function syncBuiltins() {
  const known = new Map(archive.environments().map((e) => [e.id, e]));
  for (const dir of builtinProfileDirs(fileURLToPath(R('src/layouts/')))) {
    try {
      const old = known.get(loadProfileDir(dir).id);
      const env = loadProfileDir(dir, old ? { identitaet: old.identitaet, generischStabil: old.generischStabil, autorisiert: old.autorisiert, version: old.version } : {});
      if (!old || JSON.stringify(old.layout) !== JSON.stringify(env.layoutSource) || JSON.stringify(old.grammatik) !== JSON.stringify(env.grammarSource)) await archive.saveEnvironment(env, { mitgeliefert: true });
    } catch (e) { console.error(`Profil ${dir}: ${e.message}`); }
  }
}
const str = (v, n = 200) => String(v ?? '').slice(0, n);
const int = (v, lo, hi, d) => { const x = Number(v); return Number.isInteger(x) ? Math.min(hi, Math.max(lo, x)) : d; };

/** Berichte für Sitzungen ohne Bericht (mit eigenem Platz) erstellen; bricht bei Aufnahmebeginn ab. */
async function missingReports() {
  const have = new Set(archive.all('SELECT sitzung FROM ha_berichte').map((r) => r.sitzung));
  const todo = archive.sessions().filter((s) => !have.has(s.id));
  let erstellt = 0, ohneEigenenPlatz = 0;
  for (const s of todo) {
    if (recordingActive()) return { erstellt, ohneEigenenPlatz, unterbrochen: true };
    try {
      const r = await sessionReport(archive, s.id, { shouldAbort: recordingActive });
      if (!r.haende.length && !r.datengrundlage.vollstaendig) { ohneEigenenPlatz++; continue; }
      await archive.saveReport(r); erstellt++;
    } catch (e) { if (recordingActive()) return { erstellt, ohneEigenenPlatz, unterbrochen: true }; throw e; }
  }
  return { erstellt, ohneEigenenPlatz };
}

function overview() {
  const one = (sql, ...p) => Number(archive.get(sql, ...p).n);
  const byStatus = Object.fromEntries(archive.all('SELECT status, COUNT(*) AS n FROM ha_haende GROUP BY status').map((r) => [r.status, Number(r.n)]));
  return {
    aufnahmen: one('SELECT COUNT(*) AS n FROM ha_aufnahmen'), sitzungen: one('SELECT COUNT(*) AS n FROM ha_sitzungen'),
    haende: byStatus, teilhaende: one('SELECT COUNT(*) AS n FROM ha_teilhaende WHERE ersetzt_durch IS NULL'), teilhaendeErsetzt: one('SELECT COUNT(*) AS n FROM ha_teilhaende WHERE ersetzt_durch IS NOT NULL'),
    spieler: one('SELECT COUNT(*) AS n FROM ha_spieler'), berichte: one('SELECT COUNT(*) AS n FROM ha_berichte'), umgebungen: one('SELECT COUNT(*) AS n FROM ha_umgebungen'),
    zuletzt: (archive.get('SELECT MAX(uebernommen) AS t FROM ha_aufnahmen') || {}).t || null, stilMindestHaende: STYLE_MIN_HANDS,
  };
}

const OPS = {
  uebersicht: () => overview(),
  aufnahmen: () => archive.recordings(),
  aufnahmeNachKette: (a) => { const r = archive.recordingByChain(str(a.chain, 64)); return r ? { id: r.id, status: r.status } : null; },
  auswertungen: (a) => (a.id ? archive.analyses(str(a.id, 40)) : archive.all('SELECT a.*, r.trainer FROM ha_auswertungen a LEFT JOIN ha_aufnahmen r ON r.id = a.aufnahme ORDER BY a.nr DESC LIMIT 100').map((r) => ({ ...r, zusammenfassung: r.zusammenfassung ? JSON.parse(r.zusammenfassung) : null }))),
  beginAnalysis: (a) => archive.beginAnalysis(a.info, 'ha-auswertung/1'),
  failAnalysis: (a) => archive.failAnalysis(str(a.id, 40), int(a.nr, 0, 1e9, 0), str(a.error, 2000), a.status === 'abgebrochen' ? 'abgebrochen' : 'fehlgeschlagen'),
  ingest: (a) => archive.ingestAnalysis(a.res, int(a.nr, 0, 1e9, 0)),
  berichteErstellen: () => missingReports(),
  // Umgebungen
  umgebungen: () => archive.environments().map((e) => ({ ...e, layout: { id: e.layout.id, trainer: e.layout.trainer, seats: (e.layout.regions && e.layout.regions.seats || []).length, logGrammar: e.layout.logGrammar || null, heroSeat: e.layout.heroSeat ?? null }, grammatik: e.grammatik ? { id: e.grammatik.id, label: e.grammatik.label || e.grammatik.id } : null })),
  umgebungVoll: (a) => { const e = archive.environments().find((x) => x.id === str(a.id, 80)); if (!e) throw new Error('Umgebung unbekannt'); return e; },
  aktiveUmgebungen: () => archive.environments().filter((e) => e.aktiv).map((e) => ({ layout: e.layout, grammar: e.grammatik, settings: { identitaet: e.identitaet, generischStabil: e.generischStabil, autorisiert: e.autorisiert, version: e.version } })),
  grammatiken: () => {
    const seen = new Map();
    for (const e of archive.environments()) if (e.grammatik && !seen.has(e.grammatik.id)) seen.set(e.grammatik.id, e.grammatik);
    return [...seen.values()];
  },
  umgebungSpeichern: async (a) => {
    const grammar = a.grammar ? (typeof a.grammar === 'string' ? JSON.parse(a.grammar) : a.grammar) : null;
    if (grammar) compileGrammar(grammar); // prüft vor dem Speichern
    const env = buildEnvironment(a.layout, grammar, { identitaet: a.identitaet, generischStabil: !!a.generischStabil, autorisiert: !!a.autorisiert, version: a.version ? str(a.version, 40) : null });
    await archive.saveEnvironment(env);
    return { id: env.id, name: env.name };
  },
  umgebungFestlegung: (a) => archive.setEnvironmentSettings(str(a.id, 80), { identitaet: a.identitaet, generischStabil: a.generischStabil, autorisiert: a.autorisiert, aktiv: a.aktiv, version: a.version }),
  umgebungLoeschen: (a) => archive.deleteEnvironment(str(a.id, 80)),
  // Archiv
  sitzungen: () => archive.sessions(),
  haende: (a) => {
    const rows = archive.handStatus({ sitzung: a.sitzung ? str(a.sitzung, 120) : null, aufnahme: a.aufnahme ? str(a.aufnahme, 40) : null });
    const f = a.status ? rows.filter((r) => r.status === a.status) : rows;
    const off = int(a.offset, 0, 1e9, 0), lim = int(a.limit, 1, 1000, 200);
    return { total: f.length, rows: f.slice(off, off + lim) };
  },
  hand: async (a) => {
    const row = archive.get('SELECT * FROM ha_haende WHERE hand_id = ? ORDER BY nr LIMIT 1', str(a.id, 200));
    const r = await archive.memory.b.getHand(str(a.id, 200));
    const h = r ? JSON.parse(r.json) : null;
    if (h) delete h.oracle; // nie verdeckte Informationen zeigen
    return { status: row ? { ...row, gruende: row.gruende ? JSON.parse(row.gruende) : null } : null, hand: h };
  },
  teilhaende: (a) => archive.partials({ key: a.key ? str(a.key, 200) : null, includeReplaced: !!a.mitErsetzten }),
  spieler: async () => {
    const merged = archive.merges();
    const profs = await allProfiles(archive, { changes: false });
    const byKey = new Map(profs.map((p) => [p.key, p]));
    return archive.players().map((p) => {
      const pr = byKey.get(p.key);
      return { ...p, zusammengefuehrtIn: merged.get(p.key) || null, haende: pr ? pr.hands : null, sitzungen: pr ? pr.sessions : null, vpip: pr ? pr.basic.vpip : null, pfr: pr ? pr.basic.pfr : null, stil: pr ? pr.style : null };
    });
  },
  profil: (a) => playerProfile(archive, str(a.key, 200)),
  profile: () => allProfiles(archive, { changes: false }),
  sitzungsstatistik: (a) => perSessionStats(archive, str(a.key, 200)),
  vorschlaege: () => archive.mergeSuggestions(),
  zusammenfuehrungen: () => archive.all('SELECT * FROM ha_zusammenfuehrung ORDER BY bestaetigt'),
  zusammenfuehren: (a) => {
    if (!Array.isArray(a.keys) || a.keys.length < 2 || a.keys.length > 50) throw new Error('mindestens zwei Spieler wählen');
    return archive.confirmMerge(a.keys.map((k) => str(k, 200)), str(a.ziel, 200), str(a.grund, 200) || 'vom Nutzer bestätigt');
  },
  zusammenfuehrungAufheben: (a) => archive.undoMerge(str(a.key, 200)),
  berichte: (a) => archive.reports(a.sitzung ? str(a.sitzung, 120) : null).map((r) => (a.voll ? r : { ...r, haende: r.haende.length })),
  bericht: (a) => archive.reports(str(a.sitzung, 120))[0] || null,
  protokoll: (a) => archive.log(int(a.limit, 1, 1000, 200)),
  aufnahmeDatenLoeschen: (a) => archive.deleteRecordingData(str(a.id, 40)),
  spielerLoeschen: (a) => archive.deletePlayer(str(a.key, 200)),
  pruefen: () => archive.verify(),
  sicherung: (a) => archive.backup(workerData.backups, str(a.inhalt, 40) || 'Vollsicherung'),
  exportXlsx: (a) => exportXlsx(archive, str(a.file, 1000)),
  exportCsv: (a) => exportCsv(archive, str(a.dir, 1000)),
  wiederherstellen: async (a) => {
    const file = str(a.file, 1000);
    if (!existsSync(file)) throw new Error('Sicherungsdatei nicht gefunden');
    await archive.close();
    try { return await restoreArchive(file, workerData.file, workerData.backups); }
    finally { archive = await Archive.open(workerData.file); await syncBuiltins(); }
  },
  schliessen: async () => { await archive.close(); archive = null; return true; },
};

// Aufträge nacheinander (ein Schreiber, keine Verschränkung von Lese- und Schreibschritten)
let chain = Promise.resolve();
parentPort.on('message', (m) => {
  chain = chain.then(async () => {
    const fn = OPS[m.op];
    if (!fn) return parentPort.postMessage({ seq: m.seq, ok: false, reason: 'unbekannter Auftrag' });
    if (!archive) return parentPort.postMessage({ seq: m.seq, ok: false, reason: 'Archiv geschlossen' });
    try { parentPort.postMessage({ seq: m.seq, ok: true, result: await fn(m.args || {}) }); }
    catch (e) { parentPort.postMessage({ seq: m.seq, ok: false, reason: String((e && e.message) || e).slice(0, 500) }); }
  });
});
