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
const { refreshReports } = await import(R('src/review/retro.js'));
const { exportXlsx, exportCsv } = await import(R('src/export/workbook.js'));
const { loeschKandidaten } = await import(R('src/archive/retention.js'));

const flag = workerData.flag;
const recordingActive = () => Atomics.load(flag, 0) === 1;
// Ältere Archivformate werden beim Öffnen migriert – vorher geprüfte Sicherung im Sicherungsordner (AGENTS.md Grundsatz 6)
let archive = await Archive.open(workerData.file, { sicherungen: workerData.backups });
await syncBuiltins();

/** Mitgelieferte Profile (src/layouts/<ordner>) eintragen bzw. aktualisieren; Festlegungen des Nutzers bleiben erhalten. */
async function syncBuiltins() {
  const known = new Map(archive.environments().map((e) => [e.id, e]));
  for (const dir of builtinProfileDirs(fileURLToPath(R('src/layouts/')))) {
    try {
      const old = known.get(loadProfileDir(dir).id);
      const env = loadProfileDir(dir, old ? { identitaet: old.identitaet, generischStabil: old.generischStabil, version: old.version } : {});
      const quelleAlt = old ? JSON.stringify(old.quelle) : null, quelleNeu = JSON.stringify(env.quelle);
      if (!old || JSON.stringify(old.layout) !== JSON.stringify(env.layoutSource) || JSON.stringify(old.grammatik) !== JSON.stringify(env.grammarSource) || quelleAlt !== quelleNeu) await archive.saveEnvironment(env, { mitgeliefert: true });
    } catch (e) { console.error(`Profil ${dir}: ${e.message}`); }
  }
}
const str = (v, n = 200) => String(v ?? '').slice(0, n);
const int = (v, lo, hi, d) => { const x = Number(v); return Number.isInteger(x) ? Math.min(hi, Math.max(lo, x)) : d; };

/** Fehlende und veraltete Berichte erstellen (src/review/retro.js refreshReports); bricht bei Aufnahmebeginn ab. */
const missingReports = () => refreshReports(archive, { shouldAbort: recordingActive });

function overview() {
  const one = (sql, ...p) => Number(archive.get(sql, ...p).n);
  const byStatus = Object.fromEntries(archive.all('SELECT status, COUNT(*) AS n FROM ha_haende GROUP BY status').map((r) => [r.status, Number(r.n)]));
  return {
    aufnahmen: one('SELECT COUNT(*) AS n FROM ha_aufnahmen'), sitzungen: one('SELECT COUNT(*) AS n FROM ha_sitzungen'),
    haende: byStatus, teilhaende: one('SELECT COUNT(*) AS n FROM ha_teilhaende WHERE ersetzt_durch IS NULL'), teilhaendeErsetzt: one('SELECT COUNT(*) AS n FROM ha_teilhaende WHERE ersetzt_durch IS NOT NULL'),
    spieler: one('SELECT COUNT(*) AS n FROM ha_spieler'), berichte: one('SELECT COUNT(*) AS n FROM ha_berichte'), umgebungen: one('SELECT COUNT(*) AS n FROM ha_umgebungen'),
    zuletzt: (archive.get('SELECT MAX(uebernommen) AS t FROM ha_aufnahmen') || {}).t || null, stilMindestHaende: STYLE_MIN_HANDS,
    // H1: gespeicherte, aber nicht freigegebene Daten (nur gezählt, nicht angezeigt)
    gesperrt: { sitzungen: archive.sessions({ gesperrt: true }).length, umgebungen: archive.environments().filter((e) => !e.freigegeben).map((e) => ({ id: e.id, name: e.name, grund: e.freigabeGrund })) },
    migration: archive.migriert,
  };
}

const OPS = {
  uebersicht: () => overview(),
  aufnahmen: () => archive.recordings(),
  // K2 (M7-h): Aufbewahrung von Aufzeichnungsdateien (Frist, Stand je Aufzeichnung, Vermerk einer Löschung)
  aufbewahrung: () => archive.aufbewahrung(),
  aufbewahrungSetzen: (a) => archive.setAufbewahrung(a.tage),
  aufbewahrungsStand: () => archive.aufbewahrungsStand(),
  loeschKandidaten: (a) => loeschKandidaten((Array.isArray(a.dateien) ? a.dateien : []).map((f) => ({ id: str(f.id, 40), chain: str(f.chain, 64), status: str(f.status, 40), open: !!f.open, fileBytes: Number(f.fileBytes) || 0, trainer: str(f.trainer, 80), created: f.created ? str(f.created, 40) : null })),
    archive.aufbewahrungsStand(), { tage: archive.aufbewahrung(), jetzt: Date.now(), belegt: new Set((Array.isArray(a.belegt) ? a.belegt : []).map((x) => str(x, 40))) }),
  dateiGeloescht: (a) => archive.dateiGeloescht({ datei: str(a.id, 40), kette: str(a.chain, 64), bytes: Number(a.bytes) || 0, grund: str(a.grund, 80) }),
  aufnahmeNachKette: (a) => { const r = archive.recordingByChain(str(a.chain, 64)); return r ? { id: r.id, status: r.status } : null; },
  auswertungen: (a) => (a.id ? archive.analyses(str(a.id, 40)) : archive.all('SELECT a.*, r.trainer FROM ha_auswertungen a LEFT JOIN ha_aufnahmen r ON r.id = a.aufnahme ORDER BY a.nr DESC LIMIT 100').map((r) => ({ ...r, zusammenfassung: r.zusammenfassung ? JSON.parse(r.zusammenfassung) : null }))),
  beginAnalysis: (a) => archive.beginAnalysis(a.info, 'ha-auswertung/1'),
  failAnalysis: (a) => archive.failAnalysis(str(a.id, 40), int(a.nr, 0, 1e9, 0), a.error == null ? null : str(a.error, 2000), ['abgebrochen', 'unterbrochen', 'gesperrt'].includes(a.status) ? a.status : 'fehlgeschlagen'),
  ingest: (a) => archive.ingestAnalysis(a.res, int(a.nr, 0, 1e9, 0)),
  berichteErstellen: () => missingReports(),
  // nur beim Programmstart vor dem Einreihen (Hauptprozess, keine Auswertung aktiv): verwaiste „läuft“-Einträge schließen (L-H25)
  unterbrocheneSchliessen: () => archive.closeInterruptedAnalyses(),
  // Umgebungen
  umgebungen: () => archive.environments().map((e) => ({ ...e, layout: { id: e.layout.id, trainer: e.layout.trainer, seats: (e.layout.regions && e.layout.regions.seats || []).length, logGrammar: e.layout.logGrammar || null, heroSeat: e.layout.heroSeat ?? null }, grammatik: e.grammatik ? { id: e.grammatik.id, label: e.grammatik.label || e.grammatik.id } : null })),
  umgebungVoll: (a) => { const e = archive.environments().find((x) => x.id === str(a.id, 80)); if (!e) throw new Error('Umgebung unbekannt'); return e; },
  // Für die Auswertung: alle aktiven Umgebungen (Erkennung „gesperrt“) und die Liste, für die diese Aufzeichnung ausgewertet werden darf (H1)
  aktiveUmgebungen: () => archive.environments().filter((e) => e.aktiv).map((e) => ({ layout: e.layout, grammar: e.grammatik, settings: { identitaet: e.identitaet, generischStabil: e.generischStabil, freigegeben: e.freigegeben, eigenerName: e.eigenerBestaetigt ? e.eigenerName : null, version: e.version } })),
  zulaessigFuer: (a) => ({ umgebungen: archive.zulaessigFuer(str(a.id, 80)), zugeordnet: archive.zugeordneteQuellen(str(a.id, 80)) }),
  freigegebeneUmgebungen: () => archive.environments().filter((e) => e.aktiv && e.freigegeben).map((e) => ({ id: e.id, name: e.name })),
  quellenZuordnen: (a) => archive.quellenZuordnen(str(a.id, 80), Array.isArray(a.umgebungen) ? a.umgebungen.map((u) => str(u, 80)) : [], a.art === 'aufnahmestart' ? 'aufnahmestart' : 'nachtraeglich'),
  nachweisAnlegen: (a) => archive.nachweisAnlegen(str(a.id, 80), { art: a.art === 'synthetisch' ? 'synthetisch' : 'programmdatei-sha256', sha256: a.sha256 ? str(a.sha256, 64) : null, bestaetigt: a.bestaetigt === true, text: a.text ? str(a.text, 500) : null }),
  nachweisWiderrufen: (a) => archive.nachweisWiderrufen(str(a.id, 80), str(a.grund || 'vom Nutzer widerrufen', 500)),
  nachweise: (a) => archive.nachweise(str(a.id, 80)),
  eigenerSpieler: (a) => archive.setOwnPlayer(str(a.id, 80), a.name == null ? null : str(a.name, 80)),
  grammatiken: () => {
    const seen = new Map();
    for (const e of archive.environments()) if (e.grammatik && !seen.has(e.grammatik.id)) seen.set(e.grammatik.id, e.grammatik);
    return [...seen.values()];
  },
  umgebungSpeichern: async (a) => {
    const grammar = a.grammar ? (typeof a.grammar === 'string' ? JSON.parse(a.grammar) : a.grammar) : null;
    if (grammar) compileGrammar(grammar); // prüft vor dem Speichern
    const env = buildEnvironment(a.layout, grammar, { identitaet: a.identitaet, generischStabil: !!a.generischStabil, version: a.version ? str(a.version, 40) : null });
    await archive.saveEnvironment(env);
    return { id: env.id, name: env.name };
  },
  umgebungFestlegung: (a) => archive.setEnvironmentSettings(str(a.id, 80), { identitaet: a.identitaet, generischStabil: a.generischStabil, aktiv: a.aktiv, version: a.version }),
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
    if (!row || !archive.istFreigegeben(row.umgebung)) throw new Error('Hand unbekannt oder Quelle nicht freigegeben');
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
  profil: (a) => { if (!archive.player(str(a.key, 200))) throw new Error('Spieler unbekannt oder Quelle nicht freigegeben'); return playerProfile(archive, str(a.key, 200)); },
  profile: () => allProfiles(archive, { changes: false }),
  sitzungsstatistik: (a) => { if (!archive.player(str(a.key, 200))) throw new Error('Spieler unbekannt oder Quelle nicht freigegeben'); return perSessionStats(archive, str(a.key, 200)); },
  vorschlaege: () => archive.mergeSuggestions(),
  zusammenfuehrungen: () => archive.all('SELECT * FROM ha_zusammenfuehrung ORDER BY bestaetigt'),
  zusammenfuehren: (a) => {
    if (!Array.isArray(a.keys) || a.keys.length < 2 || a.keys.length > 50) throw new Error('mindestens zwei Spieler wählen');
    return archive.confirmMerge(a.keys.map((k) => str(k, 200)), str(a.ziel, 200), str(a.grund, 200) || 'vom Nutzer bestätigt', { nachweis: a.nachweis ? str(a.nachweis, 500) : null });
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
    finally { archive = await Archive.open(workerData.file, { sicherungen: workerData.backups }); await syncBuiltins(); await archive.closeInterruptedAnalyses('Sicherung stammt aus einer laufenden Auswertung'); }
  },
  // Beim Start: Zwischenstand aller Aufzeichnungen außer den noch auszuwertenden entfernen (auch Reste älterer Programmstände, H1-c)
  zwischenstandBereinigen: async (a) => {
    if (!workerData.cacheFile || !existsSync(workerData.cacheFile)) return 0;
    const keep = new Set((Array.isArray(a.behalten) ? a.behalten : []).map((c) => str(c, 64)));
    const { FrameCache } = await import(R('src/pipeline/cache.js'));
    const c = new FrameCache(workerData.cacheFile, '');
    try { const n = c.dropExcept(keep); if (!keep.size) c.compact(); return n; } finally { c.close(); } // ohne ausstehende Auswertung: kein gleichzeitiger Zugriff
  },
  // Zwischenstand einer Aufzeichnung löschen (nach Übernahme, Sperre oder Löschung; abgeleitete Daten)
  zwischenstandLoeschen: async (a) => {
    if (!workerData.cacheFile || !existsSync(workerData.cacheFile)) return false;
    const { FrameCache } = await import(R('src/pipeline/cache.js'));
    const c = new FrameCache(workerData.cacheFile, '');
    try { c.dropScope(`${str(a.chain, 64)}:`); } finally { c.close(); }
    return true;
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
