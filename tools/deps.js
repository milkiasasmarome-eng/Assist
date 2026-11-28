// Erzeugt die tatsächliche Abhängigkeitsmatrix der Module aus den import-Anweisungen (Dokumentation, Arbeitspaket 11).
// Aufruf: node tools/deps.js  → Markdown-Tabelle auf stdout; Exit-Code 1 bei Zyklen zwischen Modulen.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
const ROOT = resolve(new URL('../', import.meta.url).pathname);
const MOD = { core: 'Basis', math: 'C', data: 'A', sim: 'A', memory: 'D/I', patterns: 'E', ml: 'F', strategy: 'G', coach: 'H', benchmark: 'J', vision: '06', capture: '06', modes: '11', tables: '09' };
// Verbotene Kanten (BETRIEBSARTEN Regel 2): Bildverarbeitung darf weder Coach noch Strategie verwenden, der Coach nie die Bildverarbeitung.
export const FORBIDDEN = ['06→H', '06→G', 'H→06', 'G→06'];
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
walk(join(ROOT, 'src'));
const modOf = (p) => { const r = relative(join(ROOT, 'src'), p).split('/')[0]; return MOD[r] || r; };
const edges = new Map();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/(?:import|export)[^'"]*?from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
    const target = resolve(dirname(f), m[1] || m[2]);
    const a = modOf(f), b = modOf(target);
    if (a === b) continue;
    const k = `${a}→${b}`;
    edges.set(k, (edges.get(k) || 0) + 1);
  }
}
const mods = ['Basis', 'A', 'C', 'D/I', 'E', 'F', 'G', 'H', 'J', '06', '09', '11'];
export const forbiddenEdges = (e = edges) => FORBIDDEN.filter((k) => e.has(k));
let md = `| importiert ↓ / von → | ${mods.join(' | ')} |\n|---|${mods.map(() => '---').join('|')}|\n`;
for (const a of mods) md += `| **${a}** | ${mods.map((b) => (a === b ? '·' : edges.has(`${a}→${b}`) ? `${edges.get(`${a}→${b}`)}` : '')).join(' | ')} |\n`;
// Zyklen auf Modulebene
const adj = new Map(mods.map((m) => [m, [...edges.keys()].filter((k) => k.startsWith(`${m}→`)).map((k) => k.split('→')[1])]));
const cycles = [];
for (const s of mods) { const stack = [[s, [s]]]; while (stack.length) { const [n, path] = stack.pop(); for (const t of adj.get(n) || []) { if (t === s) cycles.push([...path, s].join(' → ')); else if (!path.includes(t) && path.length < mods.length) stack.push([t, [...path, t]]); } } }
md += `\nZeile = importierendes Modul, Spalte = verwendetes Modul, Zahl = Anzahl Importanweisungen. Erzeugt mit \`node tools/deps.js\` (${files.length} Quelldateien).\n`;
md += cycles.length ? `\n**Zyklen zwischen Modulen:** ${[...new Set(cycles)].join('; ')}\n` : '\nKeine Zyklen zwischen Modulen.\n';
const forb = forbiddenEdges();
md += forb.length ? `\n**Verbotene Abhängigkeiten:** ${forb.join(', ')}\n` : '\nKeine verbotenen Abhängigkeiten (06 ↔ G/H).\n';
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(md);
  process.exit(cycles.length || forb.length ? 1 : 0);
}
