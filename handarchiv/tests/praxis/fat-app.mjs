// Testgerüst (nicht Teil der Anwendung, wird nicht verpackt): FAT-Fälle 10–14 mit der echten Desktop-Anwendung auf einer KOPIE eines
// Datenordners (die Bewertungsdaten selbst bleiben unberührt). Dateidialoge werden im Hauptprozess durch feste Pfade ersetzt (sonst
// müsste ein Mensch klicken); alle übrigen Wege – IPC-Aufträge der Oberfläche, Archivdienst, Sperren – laufen wie im Programm.
//   10 Programmneustart ohne Datenverlust (Zählwerte aller Tabellen, Archivprüfung)
//   11 Dieselbe Aufnahme erneut importieren (gleiche Kennung; gleiche Prüfkette unter neuer Kennung)
//   12 Fehlerhafte oder unvollständige Aufzeichnung (Zufallsbytes, abgeschnittene Datei, fremde SQLite-Datei, falscher Dateiname,
//      Programmabbruch während der Aufnahme ⇒ Wiederherstellung)
//   13 Excel- und CSV-Export (Gegenprobe openpyxl getrennt: tests/reference/xlsx_check.py)
//   14 Sicherung → kontrollierte Löschung → Wiederherstellung → Vergleich
//   7   (mit --anderer-trainer <x.pai-rec.sqlite>) Aufzeichnung eines anderen Trainers mit denselben sichtbaren Namen: getrennte Schlüssel,
//       bisherige Profile unverändert, keine umgebungsübergreifenden Vorschläge, Zusammenführung über Trainer hinweg abgelehnt
//   5/6 (mit --zweite-sitzung <x.pai-rec.sqlite>) weitere Sitzung derselben Spieler: Profile erweitert, Summe je Sitzung, alte Sitzung unverändert,
//      generische Namen nicht über Sitzungen zusammengeführt
// Aufruf: DISPLAY=:98 node tests/praxis/fat-app.mjs --electron <electron> --quelle <datenordner> --arbeit <neuer ordner> --ergebnis <datei.json>
//         [--fremdaufnahme <x.pai-rec.sqlite>]  (Aufzeichnung, die nicht im Archiv ist: wird abgeschnitten importiert; sonst die eigene)
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const work = resolve(arg('arbeit')), data = join(work, 'daten'), files = join(work, 'dateien');
if (existsSync(work)) throw new Error('Arbeitsordner existiert bereits (wird nie überschrieben)');
mkdirSync(files, { recursive: true });
cpSync(resolve(arg('quelle')), data, { recursive: true });
const out = { programm: arg('paket') ? `Paket ${resolve(arg('paket'))}` : `Entwicklungsstand ${ROOT}`, quelle: resolve(arg('quelle')), arbeit: work, faelle: {} };

let app, win;
async function launch(extraEnv = {}) {
  // --paket <ausführbare Datei>: gebautes Paket (startet seine eigene main.cjs) statt Entwicklungsstand mit --electron
  app = await pw._electron.launch({ executablePath: arg('paket') || arg('electron'), args: [...(arg('paket') ? [] : [join(ROOT, 'desktop', 'main.cjs')]), '--no-sandbox', `--user-data-dir=${data}`],
    env: { ...process.env, NODE_OPTIONS: '', ...extraEnv } });
  win = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 1215, width: 1280, height: 85 }));
  await idle();
}
const status = () => app.evaluate(({ app: a }) => a.haStatus());
async function idle(limitMs = 3 * 3600e3) { const t = Date.now(); for (let s = await status(); s.analysis.job || s.analysis.queue.length; s = await status()) { if (Date.now() - t > limitMs) throw new Error('Auswertung endet nicht'); await sleep(2000); } }
const call = (area, op, a = {}) => win.evaluate(([ar, o, aa]) => window.handarchiv.call(ar, o, aa), [area, op, a]);
const stubOpen = (p) => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, p);
const stubSave = (p) => app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, p);
const stubConfirm = () => app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
/** Zeilenzahl jeder Tabelle (Archivdatei nur lesend; WAL wird mitgelesen). */
function tableCounts() {
  const db = new DatabaseSync(join(data, 'handarchiv.sqlite'), { readOnly: true });
  try {
    const t = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((r) => r.name);
    return Object.fromEntries(t.map((n) => [n, Number(db.prepare(`SELECT COUNT(*) AS n FROM "${n}"`).get().n)]));
  } finally { db.close(); }
}
const recDir = () => join(data, 'aufzeichnungen');
const recFiles = () => readdirSync(recDir()).filter((f) => f.endsWith('.pai-rec.sqlite')).sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Datentabellen (ohne Verwaltung: Aufnahmen, Auswertungen, Protokoll) – fehlerhafte Eingaben dürfen hier nichts verändern
const BOOK = ['ha_aufnahmen', 'ha_auswertungen', 'ha_protokoll'];
const dataOnly = (c) => Object.fromEntries(Object.entries(c).filter(([k]) => !BOOK.includes(k)));

await launch();
const c0 = tableCounts(), u0 = (await call('archiv', 'uebersicht')).result, p0 = (await call('archiv', 'pruefen')).result;
log('Ausgang:', JSON.stringify(u0));

// ---- 10 Neustart
await app.close();
await launch();
const c1 = tableCounts(), p1 = (await call('archiv', 'pruefen')).result;
out.faelle[10] = { vorher: c0, nachher: c1, gleich: same(c0, c1), pruefungVorher: p0.ok, pruefungNachher: p1.ok, bestanden: same(c0, c1) && p0.ok && p1.ok };
log('10 Neustart:', out.faelle[10].bestanden);

// ---- 11 Doppelimport
const orig = recFiles()[0], origId = orig.replace('.pai-rec.sqlite', '');
const d1 = join(files, 'gleiche-kennung'); mkdirSync(d1); cpSync(join(recDir(), orig), join(d1, orig));
await stubOpen(join(d1, orig));
const i1 = await call('aufnahme', 'importFile');
const newId = randomUUID(), d2 = join(files, 'neue-kennung'); mkdirSync(d2); cpSync(join(recDir(), orig), join(d2, `${newId}.pai-rec.sqlite`));
await stubOpen(join(d2, `${newId}.pai-rec.sqlite`));
const i2 = await call('aufnahme', 'importFile');
await idle();
const c2 = tableCounts();
out.faelle[11] = { aufzeichnung: origId, gleicheKennung: i1, neueKennungGleicheKette: i2, zaehlwerteUnveraendert: same(c1, c2), aufzeichnungsdateien: recFiles().length,
  bestanden: !i1.ok && !i2.ok && same(c1, c2) && !recFiles().includes(`${newId}.pai-rec.sqlite`) };
log('11 Doppelimport:', out.faelle[11].bestanden, i1.reason, '|', i2.reason);

// ---- 12 fehlerhafte Dateien
const bad = [];
const tryImport = async (label, file) => { await stubOpen(file); const r = await call('aufnahme', 'importFile'); await idle(); bad.push({ fall: label, ok: r.ok, grund: r.reason || null, id: r.id || null }); return r; };
const mk = (name, bytes) => { const d = join(files, `kaputt-${bad.length}`); mkdirSync(d); const f = join(d, name); writeFileSync(f, bytes); return f; };
await tryImport('Zufallsbytes', mk(`${randomUUID()}.pai-rec.sqlite`, Buffer.from(Array.from({ length: 50000 }, (_, i) => (i * 7919 + 13) % 256))));
const full = readFileSync(join(recDir(), orig)), fremd = arg('fremdaufnahme') ? readFileSync(resolve(arg('fremdaufnahme'))) : full;
await tryImport(`abgeschnittene Aufzeichnung (40 %${arg('fremdaufnahme') ? ', nicht im Archiv' : ''})`, mk(`${randomUUID()}.pai-rec.sqlite`, fremd.subarray(0, Math.floor(fremd.length * 0.4))));
await tryImport('fremde SQLite-Datei (Archiv statt Aufzeichnung)', mk(`${randomUUID()}.pai-rec.sqlite`, readFileSync(join(data, 'handarchiv.sqlite'))));
await tryImport('falscher Dateiname', mk('aufnahme.sqlite', full));
const c3 = tableCounts();
const accepted = bad.filter((b) => b.ok);
// Folgen angenommener Dateien prüfen (eine angenommene, aber unbrauchbare Datei darf keine Daten erzeugen)
for (const b2 of accepted) b2.auswertungen = (await call('archiv', 'auswertungen', { id: b2.id })).result; // angenommene Datei: Auswertungsergebnis belegen
out.faelle[12] = { importe: bad, datenUnveraendert: same(dataOnly(c2), dataOnly(c3)), angenommen: accepted.length };
// Programmabbruch während einer Aufnahme (SIGKILL) ⇒ beim nächsten Start Status und Wiederherstellung
await app.close();
await launch({ HA_TEST_QUELLE: '1' });
await win.click('nav button[data-area="aufnahme"]');
await win.fill('#recTrainer', 'Abbruchprobe');
await win.fill('#recRegion', '');
if (await win.isChecked('#recAuto')) await win.uncheck('#recAuto');
await win.click('#bRecStart');
await sleep(15000);
const sKill = await status();
const killedId = sKill.recording && sKill.recording.id;
app.process().kill('SIGKILL');
await sleep(3000);
await launch();
const listAfter = (await call('aufnahme', 'list')).list;
const killed = listAfter.find((r) => r.id === killedId) || null;
const rec = killed ? await call('aufnahme', 'recover', { id: killedId }) : null;
const ver = killed ? await call('aufnahme', 'verify', { id: killedId }) : null;
const killedAfter = (await call('aufnahme', 'list')).list.find((r) => r.id === killedId) || null;
out.faelle[12].abbruch = { aufzeichnung: killedId, statusNachNeustart: killed && killed.status, bilderNachNeustart: killed && killed.frames, wiederherstellung: rec, pruefung: ver, statusDanach: killedAfter && killedAfter.status };
// Auswertung der wiederhergestellten Aufnahme (leerer Bildschirm, kein Tisch) ⇒ keine Daten
await call('system', 'auswerten', { id: killedId });
await sleep(3000); await idle();
const c4 = tableCounts(), u4 = (await call('archiv', 'uebersicht')).result;
out.faelle[12].nachAuswertung = { uebersicht: u4, auswertungen: (await call('archiv', 'auswertungen', { id: killedId })).result };
const onlyBookkeeping = same(dataOnly(c3), dataOnly(c4));
out.faelle[12].nurVerwaltungseintraege = onlyBookkeeping;
// bestanden: keine fehlerhafte Datei erzeugt Daten (abgelehnt oder ohne Daten ausgewertet), abgebrochene Aufnahme wiederhergestellt und geprüft
out.faelle[12].bestanden = same(dataOnly(c2), dataOnly(c3)) && bad.every((x) => !x.ok || x.auswertungen) && !!killed && !!rec && rec.ok !== false && !!ver && ver.ok !== false && onlyBookkeeping;
log('12 fehlerhafte Aufzeichnungen:', out.faelle[12].bestanden, JSON.stringify(bad.map((b) => [b.fall, b.ok, b.grund])), JSON.stringify(out.faelle[12].abbruch).slice(0, 300));

// ---- 13 Export
const xlsx = join(files, 'export.xlsx'), csvDir = join(files, 'csv');
mkdirSync(csvDir);
await stubSave(xlsx);
const e1 = await call('system', 'exportXlsx');
await stubOpen(csvDir);
const e2 = await call('system', 'exportCsv');
const csvSub = existsSync(csvDir) ? readdirSync(csvDir) : [];
const csvFiles = csvSub.length ? readdirSync(join(csvDir, csvSub[0])) : [];
out.faelle[13] = { xlsx: { ergebnis: e1, datei: xlsx, bytes: existsSync(xlsx) ? statSync(xlsx).size : 0 }, csv: { ergebnis: e2, dateien: csvFiles }, haendeImArchiv: tableCounts().ha_haende,
  bestanden: !!e1.ok && existsSync(xlsx) && !!e2.ok && csvFiles.filter((f) => f.endsWith('.csv')).length === 9 };
log('13 Export:', out.faelle[13].bestanden, '(Gegenprobe openpyxl folgt getrennt)');

// ---- 14 Sicherung, kontrollierte Löschung, Wiederherstellung
const cA = tableCounts();
const b = await call('system', 'sicherung', { inhalt: 'FAT14' });
const top = (() => { const db = new DatabaseSync(join(data, 'handarchiv.sqlite'), { readOnly: true }); try { return db.prepare('SELECT aufnahme, COUNT(*) AS n FROM ha_haende GROUP BY aufnahme ORDER BY n DESC LIMIT 1').get(); } finally { db.close(); } })();
const delId = top ? top.aufnahme : null;
const del = delId ? await call('archiv', 'aufnahmeDatenLoeschen', { id: delId }) : { ok: false, reason: 'keine Aufnahme mit Daten' };
const cB = tableCounts(), pB = (await call('archiv', 'pruefen')).result;
const file = b.ok && b.result.file;
await stubOpen(file); await stubConfirm();
const r = await call('system', 'wiederherstellen');
await sleep(1000);
const cC = tableCounts(), pC = (await call('archiv', 'pruefen')).result;
out.faelle[14] = { sicherung: b, geloeschteAufnahme: delId, loeschung: del, vorher: cA, nachLoeschung: cB, pruefungNachLoeschung: pB.ok, wiederherstellung: r, nachWiederherstellung: cC, pruefungNachWiederherstellung: pC.ok,
  sicherungenOrdner: existsSync(join(data, 'Sicherungen')) ? readdirSync(join(data, 'Sicherungen')) : [],
  bestanden: !!b.ok && !!del.ok && !same(cA, cB) && pB.ok && !!r.ok && same(cA, cC) && pC.ok };
log('14 Sicherung/Wiederherstellung:', out.faelle[14].bestanden);

// ---- 5/6 Zweite Trainingssitzung derselben Spieler (optional): Aufzeichnung einer weiteren Sitzung desselben Trainers importieren
if (arg('zweite-sitzung')) {
  const envs = (await call('archiv', 'umgebungen')).result;
  const before = new Map(((await call('archiv', 'profile')).result || []).map((p) => [p.key, p]));
  const perBefore = new Map();
  for (const k of before.keys()) perBefore.set(k, (await call('archiv', 'sitzungsstatistik', { key: k })).result);
  const src = resolve(arg('zweite-sitzung')), d = join(files, 'zweite-sitzung'); mkdirSync(d);
  const name = src.split(/[\\/]/).pop(); cpSync(src, join(d, name));
  await stubOpen(join(d, name));
  const imp = await call('aufnahme', 'importFile');
  await sleep(3000); await idle();
  const after = ((await call('archiv', 'profile')).result || []);
  const checks = [];
  for (const p of after) {
    const old = before.get(p.key);
    const per = (await call('archiv', 'sitzungsstatistik', { key: p.key })).result || [];
    const sumHands = per.reduce((n, x) => n + x.hands, 0);
    const oldPer = perBefore.get(p.key) || [];
    const oldUnchanged = oldPer.every((o) => { const n = per.find((x) => x.sitzung === o.sitzung); return n && n.hands === o.hands && JSON.stringify(n.vpip) === JSON.stringify(o.vpip); });
    checks.push({ key: p.key, name: p.names.join('/'), umgebung: p.umgebung, generisch: p.generisch, sitzungenVorher: old ? old.sessions : 0, sitzungenNachher: p.sessions,
      haendeVorher: old ? old.hands.total : 0, haendeNachher: p.hands.total, summeJeSitzung: sumHands, alteSitzungUnveraendert: oldUnchanged, zuletztVorher: old ? old.lastSeen : null, zuletztNachher: p.lastSeen,
      erstmalsVorher: old ? old.firstSeen : null, erstmalsNachher: p.firstSeen }); // Beobachtungszeitraum: Erstmals = frühester, Zuletzt = spätester Zeitpunkt
  }
  const extended = checks.filter((c) => c.sitzungenVorher >= 1 && c.sitzungenNachher > c.sitzungenVorher);
  const keysByEnv = new Map(); for (const c of checks) { const ns = c.key.split('/')[0]; if (!keysByEnv.has(c.key)) keysByEnv.set(c.key, new Set()); keysByEnv.get(c.key).add(c.umgebung); }
  out.faelle['5/6'] = { import: imp, umgebungen: envs.map((e) => ({ id: e.id, identitaet: e.identitaet, autorisiert: e.autorisiert })), erweitert: extended, alle: checks,
    bestanden: !!imp.ok && extended.length > 0 && extended.every((c) => c.haendeNachher === c.summeJeSitzung && c.alteSitzungUnveraendert && c.haendeNachher > c.haendeVorher && (c.zuletztNachher ?? 0) >= (c.zuletztVorher ?? 0) && (c.erstmalsNachher ?? Infinity) <= (c.erstmalsVorher ?? Infinity))
      && checks.every((c) => c.haendeNachher === c.summeJeSitzung) && [...keysByEnv.values()].every((s) => s.size === 1) && checks.filter((c) => c.generisch).every((c) => c.sitzungenNachher <= 1) };
  log('5/6 zweite Sitzung:', out.faelle['5/6'].bestanden, `${extended.length} Profile erweitert`);
}

// ---- 7 Gleichnamige Spieler verschiedener Trainer (optional): Aufzeichnung eines ANDEREN Trainers mit denselben sichtbaren Namen
if (arg('anderer-trainer')) {
  const profBefore = new Map(((await call('archiv', 'profile')).result || []).map((p) => [p.key, p]));
  const src = resolve(arg('anderer-trainer')), d = join(files, 'anderer-trainer'); mkdirSync(d);
  const name = src.split(/[\\/]/).pop(); cpSync(src, join(d, name));
  await stubOpen(join(d, name));
  const imp = await call('aufnahme', 'importFile');
  await sleep(3000); await idle();
  const after = (await call('archiv', 'profile')).result || [];
  const byName = new Map();
  for (const p of after) for (const n of p.names) { if (!byName.has(n)) byName.set(n, []); byName.get(n).push({ key: p.key, umgebung: p.umgebung, haende: p.hands.total, generisch: p.generisch }); }
  const shared = [...byName].filter(([, ps]) => new Set(ps.map((x) => x.umgebung)).size > 1).map(([n, ps]) => ({ name: n, spieler: ps }));
  const keysDistinct = shared.every((s) => new Set(s.spieler.map((x) => x.key)).size === s.spieler.length);
  const oneEnvPerKey = after.every((p) => after.filter((q) => q.key === p.key).length === 1);
  const oldUnchanged = [...profBefore.values()].every((o) => { const n = after.find((p) => p.key === o.key); return n && n.hands.total === o.hands.total && n.sessions === o.sessions; });
  const sug = (await call('archiv', 'vorschlaege')).result || [];
  const sugCross = sug.filter((s) => new Set(s.keys.map((k) => (after.find((p) => p.key === k) || {}).umgebung)).size > 1);
  // ausdrücklicher Versuch, zwei gleichnamige Spieler verschiedener Trainer zusammenzuführen ⇒ muss abgelehnt werden
  const probe = shared.find((s) => s.spieler.length >= 2);
  const mergeTry = probe ? await call('archiv', 'zusammenfuehren', { keys: probe.spieler.slice(0, 2).map((x) => x.key), ziel: probe.spieler[0].key, grund: 'FAT 7: Gegenprobe' }) : null;
  const afterTry = (await call('archiv', 'zusammenfuehrungen')).result || [];
  out.faelle[7] = { import: imp, gleicheNamenInMehrerenUmgebungen: shared, schluesselGetrennt: keysDistinct, jederSchluesselEineUmgebung: oneEnvPerKey, bisherigeProfileUnveraendert: oldUnchanged,
    vorschlaegeUmgebungsuebergreifend: sugCross.length, zusammenfuehrungsversuch: mergeTry, zusammenfuehrungenDanach: afterTry.length,
    bestanden: !!imp.ok && shared.length > 0 && keysDistinct && oneEnvPerKey && oldUnchanged && sugCross.length === 0 && !!mergeTry && mergeTry.ok === false && afterTry.length === 0 };
  log('7 gleichnamige Spieler verschiedener Trainer:', out.faelle[7].bestanden, `${shared.length} Namen in mehreren Umgebungen`, mergeTry && mergeTry.reason);
}

await app.close();
writeFileSync(arg('ergebnis', join(work, 'fat-app.json')), JSON.stringify(out, null, 1));
log('Ergebnis:', JSON.stringify(Object.fromEntries(Object.entries(out.faelle).map(([k, v]) => [k, v.bestanden]))));
