// Oberflächentest der PAI-App (Chrome headless über playwright-core). Startet einen eigenen statischen Server.
// Aufruf: npm run test:e2e   (CHROME=/pfad/zu/chrome überschreibt den Browser)
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { generate } from '../src/sim/generate.js';
import { publicView } from '../src/data/hand.js';
import { handsToJsonl } from '../src/data/jsonl.js';
const ROOT = new URL('../', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.md': 'text/plain; charset=utf-8' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([.][.][/\\])+/, '');
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  try { res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f)); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const SHOTS = join(ROOT, 'tests/results/tmp/e2e');
mkdirSync(SHOTS, { recursive: true });
const out = { errors: [], checks: [] };
const ok = (name, cond, info = '') => { out.checks.push({ name, ok: !!cond, info }); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') out.errors.push(m.text()); });
page.on('pageerror', (e) => out.errors.push(String(e)));
await page.goto(`${BASE}/app/index.html`);
await page.waitForFunction(() => window.__pai && window.__pai.session);
await page.screenshot({ path: join(SHOTS, '1-dashboard.png'), fullPage: true });
ok('Dashboard gerendert', await page.locator('text=Gegnergedächtnis').first().isVisible());
// Coach: Beispielsituation
await page.click('button[data-view="coach"]');
await page.click('button[data-action="demo"] >> nth=0');
await page.waitForFunction(() => { const h = window.__pai.session.history; return h.length && h[h.length - 1].status !== 'rechnet'; }, null, { timeout: 15000 });
const st = await page.evaluate(() => { const h = window.__pai.session.history.at(-1); return { status: h.status, ms: h.latencyMs, best: h.result && h.result.best.label }; });
ok('Beispielsituation berechnet', st.status === 'angezeigt', JSON.stringify(st));
ok('Latenz ≤ 2 s', st.ms < 2000, `${Math.round(st.ms)} ms`);
// ML-Fold-Schätzung ist seit Lauf R2c Standard (K6): Modell muss im Browser geladen sein
const mlInfo = await page.evaluate(() => ({ on: window.__pai.settings.useMl, info: window.__pai.mlInfo }));
// 0.4.0: konfiguriertes Modell (STANDARD.mlModel aus STANDARD.mlRegistry), aus den gespeicherten Händen aufgebaut (Prüfbefund C H-1)
const { STANDARD: STD } = await import(new URL('../src/strategy/config.js', import.meta.url));
ok('ML-Fold-Schätzung standardmäßig aktiv und geladen (konfiguriertes Modell, aus gespeicherten Händen aufgebaut)', mlInfo.on && (mlInfo.info || '').startsWith(`${STD.mlModel} (active)`) && /gespeicherte Hände eingelesen/.test(mlInfo.info || ''), JSON.stringify(mlInfo));
const cfg = await page.evaluate(() => { const h = window.__pai.session.history.at(-1); return h.result && h.result.config; });
ok('Coach nutzt Standardkonfiguration 0.4.0 mit ML (kein Rückfall, kein Re-Raise-Modell, kein Kalibrator)', cfg && cfg.strategy === STD.id && cfg.fallback === false && cfg.mlModel === STD.mlModel && cfg.reraise === false && cfg.calibration === null, JSON.stringify(cfg));
await page.screenshot({ path: join(SHOTS, '2-coach.png'), fullPage: true });
// Schnittstelle: zweite Seite derselben Herkunft sendet Ereignisse wie der PokerTrainer
const fx = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/pt-events.json')));
const sender = await ctx.newPage();
await sender.goto(`${BASE}/app/app.css`);
const lat = [];
for (let i = 0; i < 12; i++) {
  const d = fx.decisions[i].event;
  await sender.evaluate((e) => { const c = new BroadcastChannel('pai-events-v1'); c.postMessage(e); c.close(); }, d);
  await page.waitForFunction((id) => { const h = window.__pai.session.byId.get(id); return h && h.status !== 'rechnet'; }, d.decisionId, { timeout: 15000 });
  lat.push(await page.evaluate((id) => window.__pai.session.byId.get(id).latencyMs, d.decisionId));
  await sender.evaluate((e) => { const c = new BroadcastChannel('pai-events-v1'); c.postMessage({ v: 1, type: 'acted', decisionId: e.decisionId, handId: e.handId, ts: Date.now(), action: { t: 'fold', a: 0 } }); c.close(); }, d);
}
for (const h of fx.hands.slice(0, 30)) await sender.evaluate((e) => { const c = new BroadcastChannel('pai-events-v1'); c.postMessage(e); c.close(); }, h);
await page.waitForFunction(() => window.__pai.mem.b && window.__pai.session.stats.hands >= 30, null, { timeout: 15000 });
await page.waitForTimeout(800);
const n = await page.evaluate(() => window.__pai.mem.b.countHands());
ok('Hände über die Schnittstelle im Gedächtnis', n >= 30, `${n}`);
lat.sort((a, b) => a - b);
ok('Schnittstellen-Latenz p95 ≤ 2 s', lat[Math.floor(lat.length * 0.95)] < 2000, `Median ${Math.round(lat[6])} ms, max ${Math.round(lat.at(-1))} ms`);
const graded = await page.evaluate(() => window.__pai.session.history.filter((h) => h.grade).length);
// Coach-Karte nach der eigenen Aktion nicht mehr „Empfehlung“ (Prüfrunde 3, H-2)
await page.click('button[data-view="coach"]'); await page.waitForTimeout(400);
const head = await page.locator('#main .card h3').first().innerText();
ok('Nach der Aktion keine „Empfehlung“ mehr für die alte Situation', !head.startsWith('Empfehlung'), head.slice(0, 70));
ok('Live-Region für Screenreader gefüllt', (await page.locator('#live').innerText()).startsWith('Empfehlung:'), await page.locator('#live').innerText());
await page.click('button[data-view="dashboard"]'); await page.waitForTimeout(400);
const gtxt = await page.locator('#main').innerText();
ok('Eigener Spieler nicht als Gegner gezählt (5 Gegner)', /5 Gegner/.test(gtxt), (gtxt.match(/\d+ Gegner/) || [''])[0]);
ok('Nachbewertung nach „acted“', graded >= 12, `${graded}`);
// veraltete Empfehlung: acted sofort nach decision
const d2 = { ...fx.decisions[20].event, decisionId: 'stale-test' };
await sender.evaluate((e) => { const c = new BroadcastChannel('pai-events-v1'); c.postMessage(e); c.postMessage({ v: 1, type: 'acted', decisionId: e.decisionId, handId: e.handId, ts: Date.now(), action: { t: 'fold', a: 0 } }); c.close(); }, d2);
await page.waitForFunction(() => { const h = window.__pai.session.byId.get('stale-test'); return h && h.status !== 'rechnet' && h.result; }, null, { timeout: 15000 });
ok('Veraltete Empfehlung wird nicht als aktuell angezeigt', (await page.evaluate(() => window.__pai.session.byId.get('stale-test').status)) === 'veraltet');
// alle Ansichten, beide Darstellungen
for (const v of ['dashboard', 'coach', 'analyse', 'memory', 'ml', 'data', 'system']) {
  for (const expert of [false, true]) {
    await page.evaluate((x) => { window.__pai.settings.expert = x; }, expert);
    await page.click(`button[data-view="${v}"]`);
    await page.waitForTimeout(400);
    const txt = await page.locator('#main').innerText();
    ok(`Ansicht ${v} (${expert ? 'Experte' : 'Kompakt'})`, txt.length > 40 && !/Fehler in der Ansicht/.test(txt), txt.slice(0, 60).replace(/\n/g, ' '));
    if (!expert) await page.screenshot({ path: join(SHOTS, `v-${v}.png`), fullPage: true });
  }
}
// 0.3.0: Gegnergedächtnis zeigt Langzeitgedächtnis/Relevanz, zeitliche Entwicklung und gezielte Muster
await page.evaluate(() => { window.__pai.settings.expert = false; });
await page.click('button[data-view="memory"]'); await page.waitForTimeout(600);
const memTxt = await page.locator('#main').innerText();
ok('Gedächtnis: Relevanz, Verlauf und Beleglage sichtbar', /aktuell relevant/.test(memTxt) && /Zeitliche Entwicklung/.test(memTxt) && /Gezielte Muster/.test(memTxt) && /unbekannte Karten/.test(memTxt), memTxt.match(/Langzeitgedächtnis[^\n]*/)?.[0] || '');
await page.click('button[data-view="system"]'); await page.waitForTimeout(400);
ok('Systemübersicht: technische Diagnose', /Technische Diagnose/.test(await page.locator('#main').innerText()));
// Import und Nachanalyse einer PokerTrainer-Sicherung
await page.click('button[data-view="data"]');
await page.setInputFiles('input[data-action="import-pt"]', join(ROOT, 'tests/fixtures/pokertrainer-sicherung.json'));
await page.waitForFunction(() => window.__pai.log.some((l) => l.includes('Import')), null, { timeout: 15000 });
ok('Import Trainer-Sicherung', true, await page.evaluate(() => window.__pai.log.find((l) => l.includes('Import'))));
// 0.3.0 (AP 10): Import einer Handhistorie (JSON Lines) nur mit Bestätigung der Berechtigung, standardmäßig pseudonymisiert
{
  const HP = [...Array(6)].map((_, i) => ({ id: `e2eh${i}`, name: `Klar${i}`, type: ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'][i] }));
  const jl = handsToJsonl(generate({ seed: 'e2e-hist', players: HP, hands: 120, fixedTable: HP.map((p) => p.id), muckLoser: true }).hands.map(publicView));
  const f1 = join(tmpdir(), 'pai-e2e-hist-1.jsonl'), f2 = join(tmpdir(), 'pai-e2e-hist-2.jsonl');
  writeFileSync(f1, jl); writeFileSync(f2, jl);
  await page.setInputFiles('input[data-action="import-jsonl"]', f1);
  await page.waitForFunction(() => (document.getElementById('importOut')?.textContent || '').includes('bestätigen'), null, { timeout: 15000 });
  ok('Import Handhistorie ohne Bestätigung abgelehnt', true, await page.locator('#importOut').innerText());
  await page.check('#impAuth');
  await page.setInputFiles('input[data-action="import-jsonl"]', f2);
  await page.waitForFunction(() => (document.getElementById('importOut')?.textContent || '').includes('pseudonymisiert'), null, { timeout: 30000 });
  const impTxt = await page.locator('#importOut').innerText();
  const keys = await page.evaluate(async () => (await window.__pai.mem.players()).map((p) => p.key));
  ok('Import Handhistorie pseudonymisiert', /120 gültig/.test(impTxt) && /120 neu/.test(impTxt) && !keys.some((k) => k.includes('e2eh')), impTxt);
}
await page.click('button[data-action="verify"]');
await page.waitForFunction(() => document.getElementById('verifyOut') && document.getElementById('verifyOut').textContent.length > 5, null, { timeout: 30000 });
ok('Integritätsprüfung', (await page.locator('#verifyOut').innerText()).startsWith('In Ordnung'), await page.locator('#verifyOut').innerText());
await page.click('button[data-action="verify-sample"]');
await page.waitForFunction(() => document.getElementById('verifyOut') && document.getElementById('verifyOut').textContent.startsWith('Stichprobe'), null, { timeout: 30000 });
ok('Stichprobenprüfung', (await page.locator('#verifyOut').innerText()).startsWith('Stichprobe in Ordnung'), await page.locator('#verifyOut').innerText());
await page.click('button[data-view="analyse"]');
await page.setInputFiles('input[data-action="replay-file"]', join(ROOT, 'tests/fixtures/pokertrainer-sicherung.json'));
await page.waitForFunction(() => window.__pai.replay && window.__pai.replay.rows, null, { timeout: 60000 });
ok('Nachanalyse', (await page.evaluate(() => window.__pai.replay.rows.filter((r) => r.lossBB != null).length)) > 10, `${await page.evaluate(() => window.__pai.replay.rows.length)} Zeilen`);
await page.screenshot({ path: join(SHOTS, '3-analyse.png'), fullPage: true });
// Neustart: Daten bleiben erhalten
await page.reload();
await page.waitForFunction(() => window.__pai && window.__pai.session);
const after = await page.evaluate(async () => ({ hands: await window.__pai.mem.b.countHands(), err: window.__pai.session.errorProfile().length }));
ok('Nach Neustart: Gedächtnis und Fehlerprofil erhalten', after.hands >= 30 && after.err > 0, JSON.stringify(after));
// Smartphone-Breite mit Inhalt (gleiches Browserprofil ⇒ Gedächtnis vorhanden), alle Ansichten, beide Darstellungen
const m = await ctx.newPage();
await m.setViewportSize({ width: 390, height: 844 });
await m.goto(`${BASE}/app/index.html`);
await m.waitForFunction(() => window.__pai && window.__pai.session);
await m.click('button[data-view="coach"]');
await m.click('button[data-action="demo"] >> nth=0');
await m.waitForFunction(() => { const h = window.__pai.session.history; return h.length && h[h.length - 1].status !== 'rechnet'; }, null, { timeout: 15000 });
await m.screenshot({ path: join(SHOTS, '4-mobil.png'), fullPage: true });
const over = [];
for (const v of ['dashboard', 'coach', 'analyse', 'memory', 'ml', 'data', 'system']) for (const expert of [false, true]) {
  await m.evaluate((x) => { window.__pai.settings.expert = x; }, expert);
  await m.click(`button[data-view="${v}"]`); await m.waitForTimeout(350);
  const w = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (w > 1) over.push(`${v}${expert ? '/Experte' : ''}: ${w}px`);
}
ok('Smartphone mit Inhalt: kein horizontaler Überlauf (alle Ansichten, beide Darstellungen)', over.length === 0, over.join(', ') || '0 px');
await browser.close();
ok('Keine Konsolenfehler', out.errors.length === 0, out.errors.slice(0, 3).join(' | '));
for (const c of out.checks) console.log(`${c.ok ? 'BESTANDEN' : 'FEHLER   '} ${c.name}${c.info ? ` – ${c.info}` : ''}`);
console.log(`${out.checks.filter((c) => c.ok).length}/${out.checks.length} bestanden`);
writeFileSync(join(ROOT, 'tests/results/e2e.json'), JSON.stringify({ date: new Date().toISOString(), passed: out.checks.filter((c) => c.ok).length, total: out.checks.length, checks: out.checks }, null, 1));
server.close();
process.exit(out.checks.every((c) => c.ok) ? 0 : 1);
