// Testgerüst (nicht Teil der Anwendung): K13 – Inhalt eines gebauten Pakets. Prüft das ZIP (Inhaltsliste) gegen die Regeln der
// Architekturprüfung (R4: keine ausgeschlossenen Funktionen; nur freigegebene Abhängigkeiten, nichts aus der Ausschlussliste von
// BUILD.json), gegen Dinge, die nie ins Paket gehören (Tests, Werkzeuge, Aufzeichnungen, Archive, Quellverwaltung, app.asar), und
// die Prüfsummen in SHA256SUMS.txt (unabhängig nachgerechnet). Aufruf: node tests/praxis/paketpruefung.mjs --dist <ordner> [--ergebnis <datei.json>]
import { readFileSync, writeFileSync, createReadStream, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const dist = resolve(arg('dist'));
const build = JSON.parse(readFileSync(join(dist, 'BUILD.json'), 'utf8'));
const sums = readFileSync(join(dist, 'SHA256SUMS.txt'), 'utf8').trim().split('\n').map((l) => { const [h, ...f] = l.split(/\s+/); return { h, f: f.join(' ') }; });
const zipName = sums.map((s) => s.f).find((f) => f.endsWith('.zip'));
const sha = (f) => new Promise((res, rej) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });

const out = { dist, version: build.version, plattform: build.platform, commit: build.commit, dirty: build.dirty, signiert: build.signed, pruefsummen: [], verstoesse: [] };
for (const s of sums) { const ist = await sha(join(dist, s.f)); out.pruefsummen.push({ datei: s.f, ok: ist === s.h }); if (ist !== s.h) out.verstoesse.push(`Prüfsumme weicht ab: ${s.f}`); }

const entries = execFileSync('unzip', ['-Z1', join(dist, zipName)], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter(Boolean);
out.zip = { datei: zipName, bytes: statSync(join(dist, zipName)).size, eintraege: entries.length };
const top = entries[0].split('/')[0];
const app = `${top}/resources/app/`;
const v = (m) => out.verstoesse.push(m);
// R4 – gleiche Regel wie tools/deps.mjs (Strategie, Coach, Betriebsarten, Live, Solver, Spielsteuerung, ML, Overlay, Echtzeit)
const EXCLUDED = /(^|\/)(strategy|coach|modes|live|solver|autoplay|bot-control|steuerung|ml|models|overlay|realtime|echtzeit)(\/|\.js$)/i;
for (const e of entries.filter((x) => x.startsWith(app))) { const r = e.slice(app.length); if (EXCLUDED.test(r)) v(`ausgeschlossenes Modul im Paket: ${r}`); }
// nie im Paket – Daten und Quellverwaltung überall; Projektordner (Tests, Werkzeuge, Build-Ausgabe) außerhalb von node_modules
// (Abhängigkeiten liefern ihren Laufzeitcode teils in eigenen dist/-Ordnern, z. B. wasm-feature-detect für die Texterkennung).
const NEVER_DATA = [/\.pai-rec\.sqlite$/, /handarchiv\.sqlite/, /\/\.git(\/|$)/, /resources\/app\.asar$/, /\.env$/, /Sicherung_/];
const NEVER_PROJECT = [/\/tests?\//, /\/tools\//, /\/dist\//];
for (const e of entries) {
  for (const re of NEVER_DATA) if (re.test(e)) v(`gehört nicht ins Paket: ${e}`);
  if (!e.includes('/node_modules/')) for (const re of NEVER_PROJECT) if (re.test(e)) v(`gehört nicht ins Paket: ${e}`);
}
if (!entries.includes(`${app}main.cjs`)) v('resources/app/main.cjs fehlt');
// Abhängigkeiten: nur die in BUILD.json aufgeführten Pakete, keines aus der Ausschlussliste
// Paketname aus Dateipfaden; der bloße Ordnereintrag eines Scopes (node_modules/@scope/) ist kein Paket
const nm = new Set(entries.map((e) => /\/node_modules\/((?:@[^/]+\/)?[^/@][^/]*)\//.exec(e)).filter(Boolean).map((m) => m[1]));
const allowed = new Set(build.dependencies.map((d) => d.paket));
for (const p of nm) if (!allowed.has(p)) v(`Paket nicht in BUILD.json freigegeben: ${p}`);
for (const x of build.excluded) { const p = x.split(' ')[0]; if (!p.includes('/') && nm.has(p)) v(`ausgeschlossenes Paket im ZIP: ${p}`); }
if (entries.some((e) => /node_modules\/tesseract\.js\/dist\//.test(e))) v('Browser-Bündel tesseract.js/dist im Paket');
// Programmmodule: Anzahl src/-Dateien im Paket = BUILD.json.modules
const srcJs = entries.filter((e) => new RegExp(`^${top}/resources/app/web/src/.+\\.(m?js|cjs)$`).test(e));
out.module = { imPaket: srcJs.length, buildJson: Array.isArray(build.modules) ? build.modules.length : build.modules };
if (out.module.imPaket !== out.module.buildJson) v(`Programmmodule: ${out.module.imPaket} im ZIP, ${out.module.buildJson} laut BUILD.json`);
out.pakete = [...nm].sort();
out.bestanden = out.verstoesse.length === 0;
if (arg('ergebnis')) writeFileSync(arg('ergebnis'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
