// Testgerüst (nicht Teil der Anwendung): K11 – verbotene Aussagen. Durchsucht Ausgaben und Programmtexte nach „GTO“, „Solver“,
// „optimal“, „garantiert“ (verboten in jeder Ausgabe), nach Empfehlungsformulierungen und nach dem Wort „Bot“ (beides nur mit Kontext
// zulässig: verneinende Hinweise wie „keine Empfehlungen“, die Nutzerangabe „autorisierte Bot-Trainingsumgebung“).
// Quellen:   --archiv <handarchiv.sqlite>  gespeicherte Trainingsberichte (ha_berichte.inhalt) – Archiv wird nur gelesen (Kopie)
//            --xlsx <datei.xlsx>           alle Zellen aller Blätter (gemeinsame Zeichenketten und Inline-Text)
//            --csv <ordner>                alle CSV-Dateien
//            --app <resources/app>         Oberfläche (web/app/*.html, *.js) und Programmtexte (main.cjs, web/src/**/*.js: nur Zeichenketten)
// Ausgabe: JSON mit allen Treffern (Quelle, Ort, Kontext) und Zählwerten; „verboten“ = Treffer der ersten Gruppe in Berichten/Export.
import { readFileSync, readdirSync, statSync, copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const args = process.argv.slice(2);
const all = (k) => args.flatMap((a, i) => (a === `--${k}` ? [args[i + 1]] : []));
const FORBIDDEN = /\bGTO\b|solver|optimal|garantiert/i;
const ADVICE = /empfehl|empfohlen|solltest|sollten sie|sollte man|besser wäre|setzen sie|callen sie|folden sie|erhöhen sie/i;
const BOT = /\bbots?\b|bot-/i;
const hits = [], berichte = [];
const scan = (quelle, ort, text) => {
  for (const [gruppe, re] of [['verboten', FORBIDDEN], ['empfehlung', ADVICE], ['bot', BOT]]) {
    const g = new RegExp(re.source, 'gi');
    for (let m; (m = g.exec(text));) hits.push({ gruppe, quelle, ort, kontext: text.slice(Math.max(0, m.index - 70), m.index + m[0].length + 70).replace(/\s+/g, ' ') });
  }
};
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(join(d, e.name))) : [join(d, e.name)]));
// Zeichenketten aus JS (Kommentare zählen nicht als Ausgabe): '…', "…", `…`
const strings = (src) => {
  const out = [];
  const re = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;
  for (let m; (m = re.exec(src));) if (!m[0].startsWith('/')) out.push(m[0].slice(1, -1));
  return out;
};

for (const f of all('archiv')) {
  const tmp = mkdtempSync(join(tmpdir(), 'k11-')); const c = join(tmp, 'a.sqlite'); copyFileSync(f, c);
  const db = new DatabaseSync(c, { readOnly: true });
  for (const r of db.prepare('SELECT id, version, erstellt, inhalt FROM ha_berichte').all()) { berichte.push({ id: r.id, version: r.version, erstellt: r.erstellt }); scan('bericht', `${r.id} (Version ${r.version}, erstellt ${r.erstellt})`, r.inhalt); }
  db.close(); rmSync(tmp, { recursive: true, force: true });
}
for (const f of all('xlsx')) {
  const names = execFileSync('unzip', ['-Z1', f], { encoding: 'utf8' }).split('\n').filter((n) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(n));
  for (const n of names) {
    const xml = execFileSync('unzip', ['-p', f, n], { encoding: 'utf8', maxBuffer: 1 << 28 });
    for (const m of xml.matchAll(/<t[^>]*>([^<]*)<\/t>/g)) scan('xlsx', n, m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
  }
}
for (const d of all('csv')) for (const f of walk(d).filter((x) => x.endsWith('.csv'))) scan('csv', relative(d, f), readFileSync(f, 'utf8'));
for (const d of all('app')) {
  for (const f of walk(d)) {
    const r = relative(d, f), ext = extname(f);
    if (r.startsWith('Dokumentation') || r.startsWith('LIZENZEN')) continue;
    if (ext === '.html') scan('oberflaeche', r, readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, ''));
    else if (['.js', '.cjs', '.mjs'].includes(ext)) for (const s of strings(readFileSync(f, 'utf8'))) scan(r.startsWith('web/app') ? 'oberflaeche' : 'programmtext', r, s);
    else if (ext === '.json') scan('programmtext', r, readFileSync(f, 'utf8'));
  }
}
const count = (pred) => hits.filter(pred).length;
const out = {
  quellen: { archiv: all('archiv'), xlsx: all('xlsx'), csv: all('csv'), app: all('app') },
  zaehlung: Object.fromEntries(['verboten', 'empfehlung', 'bot'].map((g) => [g, Object.fromEntries(['bericht', 'xlsx', 'csv', 'oberflaeche', 'programmtext'].map((q) => [q, count((h) => h.gruppe === g && h.quelle === q)]))])),
  berichte,
  verbotenInAusgaben: count((h) => h.gruppe === 'verboten' && ['bericht', 'xlsx', 'csv'].includes(h.quelle)),
  treffer: hits,
};
const ziel = all('ergebnis')[0];
if (ziel) writeFileSync(ziel, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
