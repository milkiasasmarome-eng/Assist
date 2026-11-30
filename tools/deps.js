// Erzeugt die tatsächliche Abhängigkeitsmatrix der Module aus den import-Anweisungen (Dokumentation, Arbeitspaket 11).
// Aufruf: node tools/deps.js  → Markdown-Tabelle auf stdout; Exit-Code 1 bei Zyklen zwischen Modulen oder verbotenen Kanten.
// 0.6.0 (S13, AP3): geprüft werden src/, app/ und desktop/; Traineradapter (src/data/adapters, „ADP“) sind ein eigenes Modul.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
const ROOT = resolve(new URL('../', import.meta.url).pathname);
const MOD = { core: 'Basis', math: 'C', data: 'A', sim: 'A', memory: 'D/I', patterns: 'E', ml: 'F', strategy: 'G', coach: 'H', benchmark: 'J', vision: '06', capture: '06', modes: '11', tables: '09' };
// Verbotene Kanten (BETRIEBSARTEN Regel 2): Bildverarbeitung darf weder Coach noch Strategie verwenden, der Coach nie die Bildverarbeitung.
export const FORBIDDEN = ['06→H', '06→G', 'H→06', 'G→06'];
const files = [];
const walk = (d, out = files) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p, out); else if (/\.(m?js|cjs)$/.test(p)) out.push(p); } return out; };
walk(join(ROOT, 'src'));
const modOf = (p) => { const rel = relative(join(ROOT, 'src'), p); if (rel.startsWith('data/adapters/')) return 'ADP'; const r = rel.split('/')[0]; return MOD[r] || r; };
// Prüfbefund G7: auch reine Seiteneffekt-Importe (import './x.js')
const IMPORT_RX = /(?:import|export)[^'"]*?from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)|require\(\s*['"](\.[^'"]+)['"]\s*\)|import\s+['"](\.[^'"]+)['"]/g;
const edges = new Map();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(IMPORT_RX)) {
    const target = resolve(dirname(f), m[1] || m[2] || m[3] || m[4]);
    const a = modOf(f), b = modOf(target);
    if (a === b) continue;
    const k = `${a}→${b}`;
    edges.set(k, (edges.get(k) || 0) + 1);
  }
}
const mods = ['Basis', 'A', 'C', 'D/I', 'E', 'F', 'G', 'H', 'J', '06', '09', '11', 'ADP'];
// Kern → Adapter ist verboten (Programmunabhängigkeit, AP3): kein Modul außer ADP selbst darf einen Traineradapter importieren
const CORE_TO_ADP = mods.filter((m) => m !== 'ADP').map((m) => `${m}→ADP`);
export const forbiddenEdges = (e = edges) => [...FORBIDDEN, ...CORE_TO_ADP].filter((k) => e.has(k));

// Oberfläche und Desktop-Hauptprozess (Datei-Ebene): Adapter nur über das Verzeichnis registry.js; Offline-Seite (Betriebsart A) ohne
// Coach/Strategie, Coach-Seite und Worker (Betriebsart B) ohne Bildverarbeitung
const appFiles = [...walk(join(ROOT, 'app'), []), ...walk(join(ROOT, 'desktop'), [])];
export function appViolations() {
  const out = [];
  for (const f of appFiles) {
    const rel = relative(ROOT, f), src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(IMPORT_RX)) {
      const t = relative(ROOT, resolve(dirname(f), m[1] || m[2] || m[3] || m[4]));
      if (t.startsWith('src/data/adapters/') && t !== 'src/data/adapters/registry.js') out.push(`${rel} → ${t} (Adapter nur über registry.js)`);
      const mod = t.startsWith('src/') ? modOf(join(ROOT, t)) : null;
      if (/^app\/(offline|calibrate-ui)/.test(rel) && ['G', 'H'].includes(mod)) out.push(`${rel} → ${t} (Betriebsart A ohne Coach/Strategie)`);
      if (/^app\/(main|coach-worker)/.test(rel) && mod === '06') out.push(`${rel} → ${t} (Betriebsart B ohne Bildverarbeitung)`);
    }
  }
  return out;
}
let md = `| importiert ↓ / von → | ${mods.join(' | ')} |\n|---|${mods.map(() => '---').join('|')}|\n`;
for (const a of mods) md += `| **${a}** | ${mods.map((b) => (a === b ? '·' : edges.has(`${a}→${b}`) ? `${edges.get(`${a}→${b}`)}` : '')).join(' | ')} |\n`;
// Zyklen auf Modulebene
const adj = new Map(mods.map((m) => [m, [...edges.keys()].filter((k) => k.startsWith(`${m}→`)).map((k) => k.split('→')[1])]));
const cycles = [];
for (const s of mods) { const stack = [[s, [s]]]; while (stack.length) { const [n, path] = stack.pop(); for (const t of adj.get(n) || []) { if (t === s) cycles.push([...path, s].join(' → ')); else if (!path.includes(t) && path.length < mods.length) stack.push([t, [...path, t]]); } } }
md += `\nZeile = importierendes Modul, Spalte = verwendetes Modul, Zahl = Anzahl Importanweisungen. Erzeugt mit \`node tools/deps.js\` (${files.length} Quelldateien).\n`;
md += cycles.length ? `\n**Zyklen zwischen Modulen:** ${[...new Set(cycles)].join('; ')}\n` : '\nKeine Zyklen zwischen Modulen.\n';
const forb = forbiddenEdges();
md += forb.length ? `\n**Verbotene Abhängigkeiten:** ${forb.join(', ')}\n` : '\nKeine verbotenen Abhängigkeiten (06 ↔ G/H, Kern → Adapter).\n';
const appV = appViolations();
md += appV.length ? `\n**Verbotene Abhängigkeiten in app/ bzw. desktop/:** ${appV.join('; ')}\n` : `\napp/ und desktop/ (${appFiles.length} Dateien): Adapter nur über registry.js, Betriebsarten getrennt.\n`;
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(md);
  process.exit(cycles.length || forb.length || appV.length ? 1 : 0);
}
