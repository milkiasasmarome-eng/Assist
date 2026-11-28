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
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await ctx.addInitScript(() => { try { localStorage.setItem('pai-modes', JSON.stringify({ format: 'pai.modes/1', active: 'echtzeit-eigener-trainer' })); } catch {} }); // Betriebsart B (Modul 11)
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
for (const v of ['dashboard', 'coach', 'analyse', 'memory', 'ml', 'versions', 'data', 'system']) {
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
for (const v of ['dashboard', 'coach', 'analyse', 'memory', 'ml', 'versions', 'data', 'system']) for (const expert of [false, true]) {
  await m.evaluate((x) => { window.__pai.settings.expert = x; }, expert);
  await m.click(`button[data-view="${v}"]`); await m.waitForTimeout(350);
  const w = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (w > 1) over.push(`${v}${expert ? '/Experte' : ''}: ${w}px`);
}
ok('Smartphone mit Inhalt: kein horizontaler Überlauf (alle Ansichten, beide Darstellungen)', over.length === 0, over.join(', ') || '0 px');
await m.close();

// ---------------------------------------------------------------- 0.4.0 (Arbeitspaket 14): technische Transparenz
// Erwartungswerte aus src/strategy/config.js und den Ergebnisdateien, nicht im Test festgeschrieben.
const { STANDARD, FALLBACK, configFor } = await import('../src/strategy/config.js');
const { mlLabel } = await import('../src/coach/status.js');
const WITH_ML = configFor(true), NO_ML = configFor(false);
const reg = JSON.parse(readFileSync(join(ROOT, 'models/registry.json')));
// Register und Datei des konfigurierten Modells (0.4.0: eigenes Register STANDARD.mlRegistry, z. B. models/ref-0.2.0)
const CFG_DIR = WITH_ML.mlRegistry ? `${WITH_ML.mlRegistry}/` : '';
const cfgReg = JSON.parse(readFileSync(join(ROOT, 'models', CFG_DIR, 'registry.json')));
const CFG_FILE = `${CFG_DIR}${cfgReg.entries.find((e) => e.id === WITH_ML.mlModel).file}`;
const MODEL_LABEL = `${WITH_ML.mlModel}${WITH_ML.mlRegistry && /^ref-\d+\.\d+\.\d+$/.test(WITH_ML.mlRegistry) ? `@${WITH_ML.mlRegistry.slice(4, -2)}` : ''} (Register models/${WITH_ML.mlRegistry || 'registry.json'}${WITH_ML.mlChecksum ? `, Prüfsumme ${WITH_ML.mlChecksum.slice(0, 8)}…` : ''})`;
const VGL = JSON.parse(readFileSync(join(ROOT, 'app/data/vergleich.json')));
const txt = async (p = page) => p.locator('#main').innerText();
const view = async (v, p = page, ms = 500) => { await p.click(`button[data-view="${v}"]`); await p.waitForTimeout(ms); };
const demo = async (p = page) => {
  await view('coach', p, 300);
  const n0 = await p.evaluate(() => window.__pai.session.history.length);
  await p.click('button[data-action="demo"] >> nth=0');
  await p.waitForFunction((n) => { const h = window.__pai.session.history; return h.length > n && h.at(-1).status !== 'rechnet'; }, n0, { timeout: 20000 });
  await p.waitForTimeout(400);
  return p.evaluate(() => { const h = window.__pai.session.history.at(-1); return { status: h.status, config: h.result && h.result.config }; });
};
await page.evaluate(() => { window.__pai.settings.expert = false; });
await page.waitForFunction(() => window.__pai.mlStatus && window.__pai.mlStatus.state === 'geladen' && window.__pai.engineCfg && window.__pai.engineCfg.fallback === false, null, { timeout: 20000 });
{
  await view('dashboard');
  const d = await txt(), hdr = await page.locator('#cfgStatus').innerText();
  ok('Dashboard: aktive Strategie aus der Konfiguration (Kennung, Bezeichnung, Validierungsnachweis), kein Rückfall bei geladenem ML-Modell', d.includes(WITH_ML.id) && d.includes(WITH_ML.label) && d.includes(String(WITH_ML.validated)) && hdr.includes(WITH_ML.id) && !/Rückfall ohne ML/.test(d), hdr);
  // B4: „ML aktiv“ nur nach einer Entscheidung, bei der die Engine ML verwendet hat (nach dem Neustart oben: noch keine Entscheidung)
  const lastCfg = await page.evaluate(() => { const h = [...window.__pai.session.history].reverse().find((x) => x.result && x.result.config); return h ? h.result.config : null; });
  const r = await demo();
  const card = await page.locator('#main .card').first().innerText();
  const hdrAfter = await page.locator('#cfgStatus').innerText();
  ok('Kopfzeile: „ML aktiv“ erst, nachdem die Engine laut result.config ML verwendet hat (Prüfbefund B4)', lastCfg === null && !/ML aktiv/.test(hdr) && /noch keine Entscheidung/.test(hdr) && r.config && r.config.fallback === false && hdrAfter.includes(`ML aktiv (${r.config.mlModel})`), `vorher: ${hdr} | nachher: ${hdrAfter}`);
  ok('Coach-Karte: Strategie und ML-Modell aus result.config', r.config && r.config.strategy === WITH_ML.id && r.config.fallback === false && card.includes(`Strategie ${r.config.strategy}`) && card.includes(mlLabel(r.config)), JSON.stringify({ strategy: r.config && r.config.strategy, mlModel: r.config && r.config.mlModel, fallback: r.config && r.config.fallback }));
  ok('Coach-Karte: Unsicherheit in Alltagssprache (Intervall in Worten, Stichprobengröße, Datenbasis)', /Equity: wahrscheinlich zwischen .+ und .+ \(Simulation mit \d+ Stichproben/.test(card) && /Datenbasis je Gegner/.test(card), (card.match(/Equity: [^\n]*/) || [''])[0]);
  await view('ml', page, 800);
  const t = await txt();
  ok('Modelle: Standard und Rückfall nebeneinander, aktives ML-Modell mit Zustand, Version und Quelle', t.includes(STANDARD.label) && t.includes(FALLBACK.label) && /Zustand\s+geladen/.test(t) && t.includes(reg.active) && t.includes('models/registry.json') && /Validierungsnachweis aus den Ergebnisdateien/.test(t), (t.match(/Zustand[^\n]*/) || [''])[0]);
  ok('Modelle: angezeigtes Modell entspricht mlMatches (Version, Register, Prüfsumme); aktives Modell des Hauptregisters getrennt gekennzeichnet (Prüfbefund C M-4)', t.includes(MODEL_LABEL) && (reg.active === WITH_ML.mlModel || new RegExp(`aktive Modell des Hauptregisters \\(${reg.active}\\) wird von der Strategie ${WITH_ML.id} nicht verwendet`).test(t)) && !/ersetzt das aktive nur bei/.test(t) && /Vorhersagefehler zur Laufzeit\s+\d+/.test(t), MODEL_LABEL);
  await page.click('button[data-action="ml-verify"]');
  await page.waitForFunction(() => window.__pai.mlVerify, null, { timeout: 20000 });
  const ver = await page.evaluate(() => window.__pai.mlVerify.list);
  ok('Modellregister: Prüfsummen aller Versionen geprüft (gespeicherte Gewichte in Ordnung, nicht gespeicherte gemeldet)', ver.length === reg.entries.length && ver.every((x) => x.ok === !!reg.entries.find((e) => e.id === x.id).file), ver.map((x) => `${x.id}:${x.ok ? 'ok' : 'nein'}`).join(' '));
  // Rückkehr im Hauptregister (nur dieser Browser): betrifft das Modell der Strategie nicht, wenn diese ein eigenes Register nutzt
  const prevId = [...reg.activeHistory].reverse().find((id) => id !== reg.active && reg.entries.some((e) => e.id === id && e.validated && !e.rolledBack));
  if (prevId) {
    await view('ml', page, 600);
    await page.click('button[data-action="ml-rollback"]');
    await page.waitForFunction(() => !!localStorage.getItem('pai-ml-register-lokal'), null, { timeout: 20000 });
    await page.waitForTimeout(500);
    const ml0 = await txt();
    const r2 = await demo();
    const c2 = await page.locator('#main .card').first().innerText();
    const sep = !!WITH_ML.mlRegistry;
    ok('Modellregister: Rückkehr im Hauptregister zur validierten Vorversion (nur dieser Browser); Strategie und angezeigtes Modell folgen result.config', ml0.includes(`aktiv dort: ${prevId}`) && (sep ? r2.config.fallback === false && r2.config.mlModel === WITH_ML.mlModel && c2.includes(`ML aktiv (${WITH_ML.mlModel})`) : r2.config.fallback === true && c2.includes(mlLabel(r2.config))),
      `${reg.active} → ${prevId}; result.config: ${r2.config.strategy}, mlModel ${r2.config.mlModel}, fallback ${r2.config.fallback}`);
    await view('ml', page, 600);
    await page.click('button[data-action="ml-reset"]');
    await page.waitForFunction(() => !localStorage.getItem('pai-ml-register-lokal'), null, { timeout: 20000 });
    await page.waitForTimeout(400);
    const reg2 = JSON.parse(readFileSync(join(ROOT, 'models/registry.json')));
    ok('Modellregister: Rückkehr zum veröffentlichten Register; veröffentlichte Dateien unverändert', (await txt()).includes(`aktiv dort: ${reg.active}`) && reg2.active === reg.active, `aktiv dort ${reg.active}`);
  } else ok('Modellregister: Rückkehr (keine frühere validierte Version vorhanden – nicht prüfbar)', false, 'offen');
  await view('versions', page, 700);
  const vt = await txt();
  const shown = (vt.match(/Lauf \S+ ·/g) || []).length;
  ok('Versionen: Vergleich aus vorhandenen Ergebnisdateien (je Lauf Varianten, Intervalle in Worten, Kriterien)', VGL.runs.length > 0 && shown === VGL.runs.length && VGL.runs.every((x) => vt.includes(`Lauf ${x.id}`)) && /wahrscheinlich zwischen/.test(vt), `${shown} Läufe: ${VGL.runs.map((x) => x.id).join(', ')}`);
  const vrows = await page.$$eval('#main table', (ts) => { const t = ts.find((x) => /Endergebnis/.test(x.querySelector('thead')?.textContent || '')); return t ? [...t.querySelectorAll('tbody tr')].map((r) => r.innerText) : []; });
  const v4 = VGL.versions.find((x) => x.version === '0.4.0');
  ok('Versionen: Überblick 0.1.0–0.4.0; 0.4.0 ohne Ergebnisdatei test5 „ausstehend“ und ohne Zahlen', vrows.length === 4 && ['0.1.0', '0.2.0', '0.3.0', '0.4.0'].every((v, i) => vrows[i].startsWith(v)) && v4.status === (VGL.runs.some((r) => r.pool === 'test5') ? 'gemessen' : 'ausstehend')
    && (v4.status !== 'ausstehend' || (/ausstehend/.test(vrows[3]) && !/BB\/100/.test(vrows[3]))) && VGL.versions.slice(0, 3).every((v, i) => v.measured.every((m) => vrows[i].includes(`Lauf ${m.run}`))), vrows.map((r) => r.split('\t').slice(0, 3).join(' ').slice(0, 60)).join(' | '));
  await view('memory', page, 800);
  const mt = await txt();
  const legend = await page.evaluate(() => document.querySelector('details.legend')?.textContent || '');
  const cats = ['beobachtet', 'geschätzt', 'unbestätigt', 'belastbar gestützt', 'widersprüchlich', 'nachhaltige Veränderung'];
  ok('Gegnergedächtnis: Hypothesenstatus mit sechs Kategorien, Bruchpunkt-Test und Kennzahlen in Worten', /Hypothesenstatus/.test(mt) && /Bruchpunkt-Test/.test(mt) && /In Worten/.test(mt) && cats.every((c) => legend.includes(c)), (mt.match(/Bruchpunkt-Test[^\n]*/) || [''])[0].slice(0, 90));
  // Beleglage gezielter Muster: Zustand je Muster aus src/patterns/targeted.js (evidence), Fälle seit der Schlussfolgerung, letzter bestätigender Fall
  const evShown = await page.evaluate(async () => {
    const S = window.__pai, key = S.memSel || (await S.mem.players({ ns: 'pokertrainer' })).filter((p) => !p.self && p.key !== 'pokertrainer/hero').sort((a, b) => b.hands - a.hands)[0].key;
    const { targetedFor } = await import('../src/patterns/targeted.js');
    const t = await targetedFor(S.mem, key);
    const rows = [...document.querySelectorAll('#main table')].find((x) => /Fälle seit der Schlussfolgerung/.test(x.querySelector('thead')?.textContent || ''));
    return { states: t.report.map((r) => r.evidence.state), cells: rows ? [...rows.querySelectorAll('tbody tr')].map((r) => r.children[1].textContent.trim()) : [] };
  });
  const evLegend = await page.evaluate(() => document.querySelector('details.evlegend')?.textContent || '');
  const shownOk = evShown.cells.length === evShown.states.length && evShown.states.every((st, i) => (st === 'ausgeschlossen' ? evShown.cells[i] === 'ausgeschlossen – nicht vorhanden' : evShown.cells[i] === st));
  ok('Gegnergedächtnis: Beleglage je gezieltem Muster (vorhanden · ausgeschlossen · verändert · unzureichende Daten · widersprüchlich) mit Fällen seit der Schlussfolgerung und letztem bestätigenden Fall', shownOk && /letzter bestätigender Fall/.test(mt) && /Fälle seit der Schlussfolgerung/.test(mt) && ['vorhanden', 'ausgeschlossen', 'verändert', 'unzureichende Daten', 'widersprüchlich'].every((x) => evLegend.includes(x)) && (!evShown.states.includes('unzureichende Daten') || /Unzureichende Daten – das heißt nicht „nicht vorhanden“/.test(mt)), `${evShown.states.join(', ')} | angezeigt: ${evShown.cells.join(', ')}`);
  await view('analyse', page, 600);
  const at = await txt();
  ok('Trainingsanalyse: Analysehistorie mit Strategie und ML-Modell je Entscheidung', /Analysehistorie/.test(at) && at.includes(WITH_ML.id), (at.match(/Analysehistorie[^\n]*/) || [''])[0]);
  const arch = await page.evaluate(() => (window.__pai.session.archived || []).filter((h) => h.strategy).length);
  ok('Analysehistorie nach Neustart erhalten (gespeicherte Einträge mit Strategie)', arch > 0, `${arch} Einträge`);
  await view('data', page, 700);
  const dtx = await txt();
  ok('Datenverwaltung: Datenbankdiagnose (Formate, Zählwerte, Prüfstatus)', /Datenbankdiagnose/.test(dtx) && /Speicherversion \(gespeichert \/ Software\)/.test(dtx) && /Profilformat/.test(dtx), (dtx.match(/Hände · Profile[^\n]*/) || [''])[0]);
  await view('system', page, 500);
  const letters = await page.evaluate(() => { const t = [...document.querySelectorAll('#main table')].at(-1); return [...t.querySelectorAll('tbody tr td:first-child')].map((x) => x.textContent.trim()); });
  ok('Systemübersicht: Modulübersicht A–K vollständig', letters.join('') === 'ABCDEFGHIJK', letters.join(''));
  const diag = await page.evaluate(() => { const t = [...document.querySelectorAll('#main table')].find((x) => /result\.config/.test(x.querySelector('thead')?.textContent || '')); return t ? [...t.querySelectorAll('tbody th code')].map((c) => c.textContent) : []; });
  const lastKeys = await page.evaluate(() => { const h = [...window.__pai.session.history].reverse().find((x) => x.result && x.result.config); return h ? Object.keys(h.result.config) : []; });
  ok('Systemübersicht: Diagnose zeigt result.config vollständig (alle Felder der letzten Entscheidung)', lastKeys.length >= 10 && lastKeys.every((k) => diag.includes(k)) && ['strategy', 'label', 'validated', 'fallback', 'mlModel', 'robustRule', 'reraise', 'features', 'calibration', 'targeted'].every((k) => diag.includes(k)), diag.join(', '));
}
// Rückfall ohne ML, wenn das aktive ML-Modell fehlt oder beschädigt ist (frische Browserprofile, Modelldatei abgefangen)
{
  const file = CFG_FILE;
  const cases = [
    ['fehlt', (r) => r.fulfill({ status: 404, body: '' })],
    ['beschädigt', async (r) => { const j = JSON.parse(readFileSync(join(ROOT, 'models', file))); j.manipuliert = true; await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) }); }],
  ];
  for (const [kind, handler] of cases) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript(() => { try { localStorage.setItem('pai-modes', JSON.stringify({ format: 'pai.modes/1', active: 'echtzeit-eigener-trainer' })); } catch {} }); // Betriebsart B (Modul 11)
    await c.route(`**/models/${file}`, handler);
    const p = await c.newPage();
    p.on('console', (msg) => { if (msg.type() === 'error' && !/Failed to load resource.*404/.test(msg.text())) out.errors.push(`${kind}: ${msg.text()}`); });
    p.on('pageerror', (e) => out.errors.push(`${kind}: ${e}`));
    await p.goto(`${BASE}/app/index.html`);
    await p.waitForFunction(() => window.__pai && window.__pai.session && window.__pai.mlStatus && !['aus', 'lädt'].includes(window.__pai.mlStatus.state), null, { timeout: 20000 });
    const st = await p.evaluate(() => window.__pai.mlStatus);
    const r = await demo(p);
    const card = await p.locator('#main .card').first().innerText();
    await view('dashboard', p, 500);
    const d = await txt(p), hdr = await p.locator('#cfgStatus').innerText();
    ok(`Rückfall ohne ML aktiv und begründet, wenn das ML-Modell ${kind === 'fehlt' ? 'fehlt' : 'beschädigt ist'}`, st.state === kind && r.config && r.config.fallback === true && r.config.strategy === NO_ML.id && r.config.mlModel === null && card.includes(mlLabel(r.config)) && card.includes(String(NO_ML.validated)) && d.includes(NO_ML.id) && d.includes(mlLabel(r.config)) && /Rückfall ohne ML/.test(hdr) && !/ML aktiv/.test(hdr + card + d), `${st.state}: ${st.reason}`);
    await c.close();
  }
}
// Prüfbefund B4 (Regression): Modell geladen (Quelle aktiv), aber nicht das konfigurierte ⇒ Engine ohne ML; Anzeige darf nicht „ML aktiv“ sagen
{
  const other = cfgReg.entries.find((e) => e.id !== WITH_ML.mlModel && e.validated && e.file && e.status !== 'candidate') || cfgReg.entries.find((e) => e.id !== WITH_ML.mlModel && e.file);
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript(() => { try { localStorage.setItem('pai-modes', JSON.stringify({ format: 'pai.modes/1', active: 'echtzeit-eigener-trainer' })); } catch {} }); // Betriebsart B (Modul 11)
  await c.route(`**/models/${CFG_DIR}registry.json`, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...cfgReg, active: other.id }) }));
  const p = await c.newPage();
  p.on('pageerror', (e) => out.errors.push(`B4: ${e}`));
  p.on('console', (msg) => { if (msg.type() === 'error') out.errors.push(`B4: ${msg.text()}`); });
  await p.goto(`${BASE}/app/index.html`);
  await p.waitForFunction(() => window.__pai && window.__pai.session && window.__pai.mlStatus && window.__pai.mlStatus.state === 'geladen' && window.__pai.engineCfg, null, { timeout: 20000 });
  await view('ml', p, 700);
  const m0 = await txt(p), h0 = await p.locator('#cfgStatus').innerText();
  const r = await demo(p);
  const card = await p.locator('#main .card').first().innerText();
  const h1 = await p.locator('#cfgStatus').innerText();
  ok('Prüfbefund B4: anderes Modell geladen (Zustand „geladen“) ⇒ Engine ohne ML; Kopfzeile, Ansicht „Modelle“ und Coach-Karte zeigen „Rückfall ohne ML (validiert …)“ mit Grund, nie „ML aktiv“',
    r.config && r.config.fallback === true && r.config.mlModel === null && r.config.strategy === NO_ML.id && !/ML aktiv/.test(h0 + h1 + card + m0) && /Rückfall ohne ML/.test(h0) && /Von der Engine verwendet\s+nein/.test(m0) && card.includes(mlLabel(r.config)) && card.includes(`Geladen ist ${other.id}`),
    `geladen ${other.id}; result.config ${r.config && r.config.strategy}/${r.config && r.config.mlModel}; Kopfzeile: ${h1}`);
  await c.close();
}
// 0.5.0 Modul 11: ohne ausdrücklich eingeschaltete Betriebsart B werden Trainer-Ereignisse nicht verarbeitet (Gegenprobe: mit B ja)
{
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } }); // bewusst ohne Betriebsart B
  const p = await c.newPage();
  p.on('pageerror', (e) => out.errors.push(`Modi: ${e}`));
  await p.goto(`${BASE}/app/index.html`);
  await p.waitForFunction(() => window.__pai && window.__pai.session);
  const snd = await c.newPage(); await snd.goto(`${BASE}/app/app.css`);
  const d0 = fx.decisions[0].event;
  await snd.evaluate((e) => { const ch = new BroadcastChannel('pai-events-v1'); ch.postMessage(e); ch.close(); }, d0);
  await p.waitForTimeout(800);
  const off = await p.evaluate((id) => ({ seen: !!window.__pai.session.byId.get(id), status: document.getElementById('bridgeStatus').textContent, btn: document.getElementById('bModeB').textContent }), d0.decisionId);
  await p.click('#bModeB');
  const d1 = fx.decisions[1].event;
  await snd.evaluate((e) => { const ch = new BroadcastChannel('pai-events-v1'); ch.postMessage(e); ch.close(); }, d1);
  await p.waitForFunction((id) => { const h = window.__pai.session.byId.get(id); return h && h.status !== 'rechnet'; }, d1.decisionId, { timeout: 15000 });
  // Herzschlag einer laufenden Bildschirmaufzeichnung ⇒ wieder keine Verarbeitung
  await p.evaluate(() => localStorage.setItem('pai-aufnahme-aktiv', String(Date.now())));
  const d2 = fx.decisions[2].event;
  await snd.evaluate((e) => { const ch = new BroadcastChannel('pai-events-v1'); ch.postMessage(e); ch.close(); }, d2);
  await p.waitForTimeout(800);
  const rec = await p.evaluate((id) => ({ seen: !!window.__pai.session.byId.get(id), status: document.getElementById('bridgeStatus').textContent }), d2.decisionId);
  ok('Betriebsart B aus ⇒ Ereignis nicht verarbeitet und gemeldet; an ⇒ verarbeitet; laufende Aufzeichnung ⇒ nicht verarbeitet', !off.seen && /nicht verarbeitet/.test(off.status) && /aus/.test(off.btn) && !rec.seen && /aufzeichnung/i.test(rec.status), JSON.stringify({ off, rec }));
  await c.close();
}
await browser.close();
ok('Keine Konsolenfehler', out.errors.length === 0, out.errors.slice(0, 3).join(' | '));
for (const c of out.checks) console.log(`${c.ok ? 'BESTANDEN' : 'FEHLER   '} ${c.name}${c.info ? ` – ${c.info}` : ''}`);
console.log(`${out.checks.filter((c) => c.ok).length}/${out.checks.length} bestanden`);
writeFileSync(join(ROOT, 'tests/results/e2e.json'), JSON.stringify({ date: new Date().toISOString(), passed: out.checks.filter((c) => c.ok).length, total: out.checks.length, checks: out.checks }, null, 1));
server.close();
process.exit(out.checks.every((c) => c.ok) ? 0 : 1);
