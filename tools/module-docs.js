// Prüft die Moduldokumentation docs/module/*.md auf die zehn Pflichtpunkte (Arbeitspaket 14) und erzeugt die Prüftabelle
// Modul × Pflichtpunkt in docs/module/README.md (zwischen den Markierungen PRUEFTABELLE:START/END).
//
// Jede Moduldatei enthält einen Abschnitt „## Pflichtangaben (Stand 0.4.0 …)“ mit einer Tabelle „| Nr. | Punkt | Inhalt |“ und den
// Zeilen P1–P10 in dieser Reihenfolge: Zweck, Eingaben, Ausgaben, Schnittstellen, Abhängigkeiten, Verfahren (method), Grenzen,
// Tests mit Ergebnis, Konfiguration, Offene Punkte. Geprüft wird nur dieser Abschnitt (nicht Fließtext oder ältere Tabellen):
// jede Zeile vorhanden und mit Inhalt; „Verfahren (method)“ nennt exact, monte-carlo oder model bzw. ausdrücklich „kein method“;
// „Tests mit Ergebnis“ nennt ein Ergebnis (Zählung „x/y“) oder ausdrücklich „nicht ausgeführt“. Ob der Inhalt fachlich stimmt,
// kann ein Werkzeug nicht entscheiden – das ist in README.md als manuelle Durchsicht mit Datum vermerkt.
// Aufruf: node tools/module-docs.js [--write | --check]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DEFAULT = resolve(fileURLToPath(new URL('../', import.meta.url)));
/** Pflichtpunkte: [Bezeichnung, Zusatzprüfung des Inhalts oder null, Beschreibung der Zusatzprüfung]. */
export const FIELDS = [
  ['Zweck', null],
  ['Eingaben', null],
  ['Ausgaben', null],
  ['Schnittstellen', null],
  ['Abhängigkeiten', null],
  ['Verfahren (method)', /\bexact\b|monte-carlo|\bmodel\b|[Kk]ein(e[sn]?)? (eigenes )?`?method/, 'nennt exact, monte-carlo oder model bzw. „kein method“'],
  ['Grenzen', null],
  ['Tests mit Ergebnis', /\d[\d.]*\s*\/\s*\d[\d.]*|nicht ausgeführt/, 'nennt ein Ergebnis „x/y“ oder „nicht ausgeführt“'],
  ['Konfiguration', null],
  ['Offene Punkte', null],
];
export const MODULES = [['A', 'A_'], ['B', 'B_'], ['C', 'C_'], ['D/I', 'D_I_'], ['E', 'E_'], ['F', 'F_'], ['G', 'G_'], ['H', 'H_'], ['J', 'J_'], ['K', 'K_']];
const SECTION = /^##\s+Pflichtangaben \(Stand 0\.4\.0/;

/**
 * Pflichtpunkte einer Moduldatei. Ergebnis je Punkt: {nr, content} oder null (fehlt) sowie problems (Text je Abweichung).
 * @returns {{section:boolean, found:Object<string,{nr:string,content:string}|null>, problems:string[]}}
 */
export function scanDoc(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => SECTION.test(l));
  const found = Object.fromEntries(FIELDS.map(([f]) => [f, null]));
  const problems = [];
  if (start < 0) return { section: false, found, problems: ['Abschnitt „## Pflichtangaben (Stand 0.4.0 …)“ fehlt'] };
  const order = [];
  for (let i = start + 1; i < lines.length && !/^##\s/.test(lines[i]); i++) {
    const m = lines[i].match(/^\|\s*(P\d+)\s*\|\s*([^|]+?)\s*\|(.*)\|\s*$/);
    if (!m) continue;
    const [, nr, label, rest] = m;
    const f = FIELDS.find(([x]) => x === label);
    if (!f) { problems.push(`${nr}: unbekannter Punkt „${label}“`); continue; }
    if (found[label]) { problems.push(`${label} doppelt`); continue; }
    const content = rest.trim();
    found[label] = { nr, content };
    order.push(label);
    if (content.replace(/[–\-\s]/g, '').length < 10) problems.push(`${label}: ohne Inhalt`);
    else if (f[1] && !f[1].test(content)) problems.push(`${label}: ${f[2]}`);
    if (nr !== `P${FIELDS.indexOf(f) + 1}`) problems.push(`${label}: Nummer ${nr} statt P${FIELDS.indexOf(f) + 1}`);
  }
  for (const [f] of FIELDS) if (!found[f]) problems.push(`${f} fehlt`);
  return { section: true, found, problems };
}

export function scanAll(root = ROOT_DEFAULT) {
  const dir = join(root, 'docs/module');
  const files = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md');
  return MODULES.map(([mod, prefix]) => {
    const file = files.find((f) => f.startsWith(prefix));
    const r = file ? scanDoc(readFileSync(join(dir, file), 'utf8')) : { section: false, found: {}, problems: ['Datei fehlt'] };
    return { mod, file, ...r, missing: FIELDS.map(([f]) => f).filter((f) => !r.found[f]) };
  });
}

export function table(res) {
  let md = `| Modul | Datei | ${FIELDS.map(([f]) => f).join(' | ')} |\n|---|---|${FIELDS.map(() => '---').join('|')}|\n`;
  for (const r of res) {
    md += `| ${r.mod} | ${r.file ? `[${r.file}](${r.file})` : '**fehlt**'} | ${FIELDS.map(([f]) => {
      const x = r.found && r.found[f];
      if (!x) return '❌ fehlt';
      return r.problems.some((p) => p.startsWith(`${f}:`)) ? `⚠️ ${x.nr}` : `✅ ${x.nr}`;
    }).join(' | ')} |\n`;
  }
  return md;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = scanAll();
  const md = table(res);
  const problems = res.flatMap((r) => r.problems.map((p) => `${r.mod}: ${p}`));
  if (process.argv.includes('--write')) {
    const p = join(ROOT_DEFAULT, 'docs/module/README.md');
    const s = readFileSync(p, 'utf8');
    const out = s.replace(/(<!-- PRUEFTABELLE:START -->\n)[\s\S]*?(<!-- PRUEFTABELLE:END -->)/, `$1${md}$2`);
    writeFileSync(p, out);
    console.log('docs/module/README.md aktualisiert');
  } else console.log(md);
  if (problems.length) { console.error(`Abweichungen: ${problems.join('; ')}`); process.exit(1); }
  if (process.argv.includes('--check')) console.log(`Alle ${FIELDS.length} Pflichtpunkte in allen ${res.length} Moduldateien vorhanden.`);
}
