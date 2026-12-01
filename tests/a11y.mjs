// Barrierefreiheitsprüfung der PAI-App mit axe-core (Chrome headless über playwright-core). Startet einen eigenen statischen Server.
// Aufruf: node tests/a11y.mjs [ausgabe.json]   (Standard: tests/results/a11y.json; CHROME=/pfad/zu/chrome überschreibt den Browser)
//
// Geprüft wird jede Ansicht der Navigationsleiste (aus dem DOM gelesen, neue Ansichten sind automatisch dabei) in Kompakt- und
// Expertenansicht, im hellen und im dunklen Farbschema, zusätzlich in Smartphone-Breite und im Zustand „ML-Modell fehlt“ (Rückfall).
// Regeln: axe-core mit den Kennzeichen WCAG 2.0/2.1/2.2 A und AA sowie „best-practice“. Jeder Verstoß zählt (alle Schweregrade).
// Zusätzlich die Logik der Sprachausgabe ohne Audio (Ersatzobjekt für speechSynthesis): deutsche Sprache und deutsche Ansagetexte,
// Abbruch veralteter Ansagen bei neuer Entscheidung und eigener Aktion, keine Ansage für eine bereits veraltete Empfehlung.
//
// Nicht automatisierbar und deshalb ausdrücklich OFFEN (nie „bestanden“): Bedienung mit einem echten Screenreader (NVDA, VoiceOver,
// TalkBack) und ein Hörtest der deutschen Stimme. axe-core findet nach eigenen Angaben nur einen Teil der möglichen Barrieren.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const ROOT = new URL('../', import.meta.url).pathname;
const OUT = process.argv[2] || join(ROOT, 'tests/results/a11y.json');
const AXE_PATH = join(ROOT, 'node_modules/axe-core/axe.min.js');
const AXE_SRC = readFileSync(AXE_PATH, 'utf8');
const AXE_VERSION = JSON.parse(readFileSync(join(ROOT, 'node_modules/axe-core/package.json'))).version;
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.md': 'text/plain; charset=utf-8' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([.][.][/\\])+/, '');
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  try { res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f)); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
mkdirSync(join(ROOT, 'tests/results/tmp/a11y'), { recursive: true });

const scans = [], speech = [], errors = [];
const ok = (name, cond, info = '') => speech.push({ name, ok: !!cond, info });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const watch = (page) => { page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); };

async function axeScan(page, name) {
  // axe als Skript über die Entwicklerschnittstelle einspielen (nicht über <script>, das die CSP der App zu Recht blockiert)
  if (!(await page.evaluate(() => typeof window.axe !== 'undefined'))) await page.evaluate(AXE_SRC);
  const res = await page.evaluate(async ({ tags }) => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations', 'incomplete'] });
    const nodes = (v) => v.nodes.map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), summary: (n.failureSummary || '').slice(0, 300) }));
    return {
      violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: nodes(v) })),
      incomplete: r.incomplete.map((v) => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length, reasons: [...new Set(v.nodes.map((n) => ((n.any[0] && n.any[0].message) || '').replace(/[0-9.]+/g, '#')))].slice(0, 5), examples: nodes(v).slice(0, 3) })),
    };
  }, { tags: TAGS });
  scans.push({ name, ...res });
  return res;
}
async function setExpert(page, on) {
  const pressed = (await page.getAttribute('#bExpert', 'aria-pressed')) === 'true';
  if (pressed !== on) { await page.click('#bExpert'); await page.waitForTimeout(250); }
}
async function openView(page, v) { await page.click(`.tabs [data-view="${v}"]`); await page.waitForTimeout(450); }
const views = (page) => page.$$eval('.tabs [data-view]', (bs) => bs.map((b) => b.dataset.view));
const send = (sender, ev) => sender.evaluate((e) => { const c = new BroadcastChannel('pai-events-v1'); c.postMessage(e); c.close(); }, ev);
const fx = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/pt-events.json')));

/** Inhalte erzeugen wie im Oberflächentest: Beispielsituation, 12 Entscheidungen mit eigener Aktion, 30 Hände, Nachanalyse. */
async function populate(ctx, page) {
  await openView(page, 'coach');
  await page.click('button[data-action="demo"] >> nth=0');
  await page.waitForFunction(() => { const h = window.__pai.session.history; return h.length && h[h.length - 1].status !== 'rechnet'; }, null, { timeout: 20000 });
  const sender = await ctx.newPage();
  await sender.goto(`${BASE}/app/app.css`);
  for (let i = 0; i < 12; i++) {
    const d = fx.decisions[i].event;
    await send(sender, d);
    await page.waitForFunction((id) => { const h = window.__pai.session.byId.get(id); return h && h.status !== 'rechnet'; }, d.decisionId, { timeout: 20000 });
    await send(sender, { v: 1, type: 'acted', decisionId: d.decisionId, handId: d.handId, ts: Date.now(), action: { t: 'fold', a: 0 } });
  }
  for (const h of fx.hands.slice(0, 30)) await send(sender, h);
  await page.waitForFunction(() => window.__pai.session.stats.hands >= 30, null, { timeout: 20000 });
  // eine aktuelle, noch nicht gehandelte Empfehlung für die Coach-Ansicht
  const d = { ...fx.decisions[30].event, decisionId: 'a11y-offen' };
  await send(sender, d);
  await page.waitForFunction(() => { const h = window.__pai.session.byId.get('a11y-offen'); return h && h.status !== 'rechnet'; }, null, { timeout: 20000 });
  await sender.close();
  await openView(page, 'analyse');
  await page.setInputFiles('input[data-action="replay-file"]', join(ROOT, 'tests/fixtures/pokertrainer-sicherung.json'));
  await page.waitForFunction(() => window.__pai.replay && window.__pai.replay.rows, null, { timeout: 90000 });
  await openView(page, 'data');
  await page.click('button[data-action="verify"]');
  await page.waitForFunction(() => (document.getElementById('verifyOut')?.textContent || '').length > 5, null, { timeout: 30000 });
}

// ---------------------------------------------------------------- 1. Alle Ansichten (Desktop hell/dunkel, Kompakt/Experte)
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await ctx.addInitScript(() => { try { localStorage.setItem('pai-modes', JSON.stringify({ format: 'pai.modes/1', active: 'echtzeit-eigener-trainer' })); } catch {} }); // Betriebsart B (Modul 11)
const page = await ctx.newPage();
watch(page);
await page.goto(`${BASE}/app/index.html`);
await page.waitForFunction(() => window.__pai && window.__pai.session);
await populate(ctx, page);
const V = await views(page);
for (const scheme of ['light', 'dark']) {
  await page.emulateMedia({ colorScheme: scheme });
  for (const expert of [false, true]) {
    await setExpert(page, expert);
    for (const v of V) {
      await openView(page, v);
      if (v === 'ml' && await page.$('button[data-action="ml-verify"]')) { await page.click('button[data-action="ml-verify"]'); await page.waitForTimeout(600); }
      await axeScan(page, `${v} · ${expert ? 'Experte' : 'Kompakt'} · ${scheme === 'dark' ? 'dunkel' : 'hell'}`);
    }
  }
}
await page.emulateMedia({ colorScheme: 'light' });
// Tastatur: Pfeiltasten in der Registerleiste wechseln die Ansicht, Fokus bleibt auf dem Reiter
await openView(page, V[0]);
await page.focus(`.tabs [data-view="${V[0]}"]`);
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400);
const kb = await page.evaluate(() => ({ view: window.__pai.settings.view, focus: document.activeElement && document.activeElement.dataset.view }));
ok('Tastatur: Pfeiltaste wechselt den Reiter und behält den Fokus', kb.view === V[1] && kb.focus === V[1], JSON.stringify(kb));

// ---------------------------------------------------------------- 2. Smartphone-Breite (gleiches Profil ⇒ Inhalte vorhanden)
const m = await ctx.newPage();
watch(m);
await m.setViewportSize({ width: 390, height: 844 });
await m.goto(`${BASE}/app/index.html`);
await m.waitForFunction(() => window.__pai && window.__pai.session);
for (const expert of [false, true]) {
  await setExpert(m, expert);
  for (const v of V) { await openView(m, v); await axeScan(m, `${v} · ${expert ? 'Experte' : 'Kompakt'} · Smartphone`); }
}
await m.close();
// 0.5.0: Offline-Seite (Betriebsart A), hell und dunkel
for (const scheme of ['light', 'dark']) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`${BASE}/app/offline.html`);
  await page.waitForTimeout(400);
  await axeScan(page, `offline · ${scheme === 'dark' ? 'dunkel' : 'hell'}`);
}
// 0.5.0: Kalibrierungsassistent mit geladenen Bildern, jeder Schritt (hell und dunkel), Expertenansicht aufgeklappt
{
  const { render, handSequence, calibrateSynthetic, calibrateNames } = await import('./vision/synth.js');
  const { exportLayout } = await import('../src/vision/layout.js');
  const { encodePng } = await import('./vision/png.js');
  const { Rng } = await import('../src/core/rng.js');
  const rngW = new Rng('a11y-wizard');
  const imgs = handSequence('a11y-wizard', 2, { hold: 1, names: true }).states.slice(0, 4).map((st, i) => {
    const f = join(ROOT, `tests/results/tmp/a11y/assistent-${i}.png`); writeFileSync(f, encodePng(render('A', st, rngW))); return f;
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${BASE}/app/offline.html`);
  await page.setInputFiles('#fImgs', imgs);
  await page.waitForFunction(() => /Prüfsumme bestätigt/.test(document.getElementById('recInfo').textContent));
  const LA = calibrateSynthetic('A', 'kal-A'); calibrateNames(LA, 'A', 'kaln-A', { per: 1 });
  const layFile = join(ROOT, 'tests/results/tmp/a11y/assistent-layout.json'); writeFileSync(layFile, JSON.stringify(exportLayout(LA)));
  await page.setInputFiles('#fLayout', layFile);
  await page.waitForFunction(() => /vollständig kalibriert/.test(document.getElementById('layoutInfo').textContent));
  await page.waitForSelector('#preview:not([hidden])');
  await page.focus('#preview'); await page.keyboard.press('Enter'); // ein Bereich per Tastatur
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    for (let i = 1; i <= 8; i++) {
      await page.click(`#wizSteps li:nth-child(${i}) button`); await page.waitForTimeout(200);
      if (i === 8) { await page.click('#bCheckFrames'); await page.waitForTimeout(300); }
      await axeScan(page, `offline · Assistent Schritt ${i} · ${scheme === 'dark' ? 'dunkel' : 'hell'}`);
    }
  }
  await page.click('#expert summary'); await page.waitForTimeout(100);
  await axeScan(page, 'offline · Expertenansicht aufgeklappt · dunkel');
  await page.emulateMedia({ colorScheme: 'light' });
}
await page.close();
await ctx.close();

// ---------------------------------------------------------------- 3. Zustand „ML-Modell fehlt“ (Rückfall ohne ML sichtbar)
{
  // Datei des konfigurierten Modells (0.4.0: eigenes Register STANDARD.mlRegistry)
  const { STANDARD } = await import('../src/strategy/config.js');
  const dir = STANDARD.mlRegistry ? `${STANDARD.mlRegistry}/` : '';
  const reg = JSON.parse(readFileSync(join(ROOT, 'models', dir, 'registry.json')));
  const f0 = reg.entries.find((e) => e.id === STANDARD.mlModel)?.file;
  const file = f0 ? `${dir}${f0}` : null;
  const c2 = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await c2.addInitScript(() => { try { localStorage.setItem('pai-modes', JSON.stringify({ format: 'pai.modes/1', active: 'echtzeit-eigener-trainer' })); } catch {} }); // Betriebsart B (Modul 11)
  if (file) await c2.route(`**/models/${file}`, (r) => r.fulfill({ status: 404, body: '' }));
  const p2 = await c2.newPage();
  watch(p2);
  await p2.goto(`${BASE}/app/index.html`);
  await p2.waitForFunction(() => window.__pai && window.__pai.session);
  await openView(p2, 'coach');
  await p2.click('button[data-action="demo"] >> nth=0');
  await p2.waitForFunction(() => { const h = window.__pai.session.history; return h.length && h[h.length - 1].status !== 'rechnet'; }, null, { timeout: 20000 });
  for (const expert of [false, true]) {
    await setExpert(p2, expert);
    for (const v of (await views(p2)).filter((x) => ['dashboard', 'coach', 'ml'].includes(x))) { await openView(p2, v); await axeScan(p2, `${v} · ${expert ? 'Experte' : 'Kompakt'} · ML-Modell fehlt`); }
  }
  await c2.close();
}

// ---------------------------------------------------------------- 4. Sprachausgabe ohne Audio (Ersatzobjekt)
{
  const c3 = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await c3.addInitScript(() => { try { localStorage.setItem('pai-modes', JSON.stringify({ format: 'pai.modes/1', active: 'echtzeit-eigener-trainer' })); } catch {} }); // Betriebsart B (Modul 11)
  await c3.addInitScript(() => {
    const log = [];
    class FakeUtterance { constructor(text) { this.text = text; this.lang = ''; this.rate = 1; this.voice = null; } }
    const fake = {
      speak(u) { log.push({ t: 'speak', text: u.text, lang: u.lang, voice: u.voice ? u.voice.lang : null, rate: u.rate }); },
      cancel() { log.push({ t: 'cancel' }); },
      getVoices() { return [{ lang: 'de-DE', name: 'Prüfstimme (Ersatz)', default: true, localService: true }]; },
      speaking: false, pending: false, paused: false, onvoiceschanged: null,
    };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => fake });
    window.SpeechSynthesisUtterance = FakeUtterance;
    window.__speechLog = log;
  });
  const p3 = await c3.newPage();
  watch(p3);
  await p3.goto(`${BASE}/app/index.html`);
  await p3.waitForFunction(() => window.__pai && window.__pai.session);
  await openView(p3, 'coach');
  await p3.check('input[data-setting="speech"]');
  const sender = await c3.newPage();
  await sender.goto(`${BASE}/app/app.css`);
  const logOf = () => p3.evaluate(() => window.__speechLog.slice());
  const waitDone = (id) => p3.waitForFunction((x) => { const h = window.__pai.session.byId.get(x); return h && h.status !== 'rechnet' && h.result; }, id, { timeout: 20000 });
  const DE = /^Empfehlung: (Fold|Check|Call \d+(,\d)? BB|Bet \d+(,\d)? BB|Raise auf \d+(,\d)? BB)( \(All-in\))?$/;
  // a) angezeigte Empfehlung wird deutsch gesprochen
  const d1 = { ...fx.decisions[40].event, decisionId: 'sp-1' };
  await send(sender, d1); await waitDone('sp-1');
  let L = await logOf();
  const s1 = L.filter((x) => x.t === 'speak').at(-1);
  const best1 = await p3.evaluate(() => window.__pai.session.byId.get('sp-1').result.best.label);
  ok('Sprachausgabe: Ansage auf Deutsch (de-DE, deutsche Stimme)', s1 && s1.lang === 'de-DE' && s1.voice === 'de-DE', JSON.stringify(s1));
  ok('Sprachausgabe: deutscher Ansagetext mit Empfehlung (Fachbegriffe englisch, Dezimalkomma)', s1 && s1.text === `Empfehlung: ${best1}` && DE.test(s1.text), s1 && s1.text);
  // b) neue Entscheidung ⇒ laufende Ansage wird abgebrochen, bevor die neue gesprochen wird
  const before = L.length;
  const d2 = { ...fx.decisions[41].event, decisionId: 'sp-2' };
  await send(sender, d2); await waitDone('sp-2');
  L = await logOf();
  const tail = L.slice(before).map((x) => x.t);
  ok('Sprachausgabe: neue Entscheidung bricht die vorherige Ansage ab', tail[0] === 'cancel' && tail.includes('speak') && tail.indexOf('cancel') < tail.indexOf('speak'), tail.join(','));
  // c) eigene Aktion ⇒ Ansage abgebrochen
  const b3 = L.length;
  await send(sender, { v: 1, type: 'acted', decisionId: 'sp-2', handId: d2.handId, ts: Date.now(), action: { t: 'fold', a: 0 } });
  await p3.waitForFunction(() => window.__pai.session.byId.get('sp-2').status === 'gehandelt', null, { timeout: 10000 });
  L = await logOf();
  ok('Sprachausgabe: eigene Aktion bricht die Ansage ab', L.slice(b3).some((x) => x.t === 'cancel'), L.slice(b3).map((x) => x.t).join(','));
  // d) Aktion vor Ende der Berechnung ⇒ veraltete Empfehlung wird nie gesprochen
  const b4 = L.length;
  const d4 = { ...fx.decisions[42].event, decisionId: 'sp-4' };
  await sender.evaluate((e) => { const c = new BroadcastChannel('pai-events-v1'); c.postMessage(e); c.postMessage({ v: 1, type: 'acted', decisionId: e.decisionId, handId: e.handId, ts: Date.now(), action: { t: 'fold', a: 0 } }); c.close(); }, d4);
  await waitDone('sp-4');
  await p3.waitForTimeout(300);
  L = await logOf();
  const st4 = await p3.evaluate(() => window.__pai.session.byId.get('sp-4').status);
  ok('Sprachausgabe: veraltete Empfehlung wird nicht gesprochen', st4 === 'veraltet' && !L.slice(b4).some((x) => x.t === 'speak'), `${st4}; ${L.slice(b4).map((x) => x.t).join(',')}`);
  // e) Abschalten bricht ab
  const b5 = L.length;
  await p3.uncheck('input[data-setting="speech"]');
  L = await logOf();
  ok('Sprachausgabe: Abschalten bricht eine laufende Ansage ab', L.slice(b5).some((x) => x.t === 'cancel'), L.slice(b5).map((x) => x.t).join(','));
  // f) Live-Region (Screenreader) erhält dieselbe Empfehlung als Text
  ok('Live-Region: Empfehlung als Text für Screenreader', /^Empfehlung: /.test(await p3.locator('#live').innerText()), await p3.locator('#live').innerText());
  await sender.close();
  await c3.close();
}
await browser.close();
server.close();

// ---------------------------------------------------------------- Ergebnis
const rules = new Map();
for (const s of scans) for (const v of s.violations) { const r = rules.get(v.id) || { id: v.id, impact: v.impact, help: v.help, scans: 0, nodes: 0, examples: [] }; r.scans++; r.nodes += v.nodes.length; if (r.examples.length < 3) r.examples.push(`${s.name}: ${v.nodes[0]?.target}`); rules.set(v.id, r); }
const totalViolations = scans.reduce((a, s) => a + s.violations.length, 0);
const totalNodes = scans.reduce((a, s) => a + s.violations.reduce((b, v) => b + v.nodes.length, 0), 0);
const out = {
  date: new Date().toISOString(), tool: `axe-core ${AXE_VERSION}`, tags: TAGS, views: V,
  summary: { scans: scans.length, scansWithViolations: scans.filter((s) => s.violations.length).length, violations: totalViolations, nodes: totalNodes, rules: [...rules.values()],
    // „incomplete“: axe konnte nicht automatisch entscheiden (z. B. Kontrast über überlagerten Elementen) – manuell zu prüfen, nicht bestanden
    needsReview: Object.values(scans.reduce((a, s) => { for (const v of s.incomplete) { const e = a[v.id] || (a[v.id] = { id: v.id, scans: 0, nodes: 0, reasons: new Set() }); e.scans++; e.nodes += v.n; for (const x of v.reasons || []) e.reasons.add(x); } return a; }, {})).map((e) => ({ ...e, reasons: [...e.reasons] })) },
  speech: { passed: speech.filter((c) => c.ok).length, total: speech.length, checks: speech },
  consoleErrors: errors.slice(0, 20),
  open: [
    'Bedienung mit einem echten Screenreader (NVDA, JAWS, VoiceOver, TalkBack): nicht ausgeführt (in dieser Umgebung nicht verfügbar) – offen.',
    'Hörtest der deutschen Sprachausgabe (Verständlichkeit, Aussprache der Fachbegriffe, Tempo): nicht ausgeführt (kein Audio) – offen.',
    'axe-core prüft nur automatisch erkennbare Regeln; Verständlichkeit der Texte, sinnvolle Fokusreihenfolge über alle Abläufe und Bedienung per Sprachsteuerung sind damit nicht belegt.',
  ],
  scans,
};
writeFileSync(OUT, JSON.stringify(out, null, 1));
for (const r of rules.values()) console.log(`VERSTOSS ${r.id} (${r.impact}) in ${r.scans} Prüfungen, ${r.nodes} Elemente – ${r.help}; z. B. ${r.examples[0]}`);
for (const c of speech) console.log(`${c.ok ? 'BESTANDEN' : 'FEHLER   '} ${c.name}${c.info ? ` – ${c.info}` : ''}`);
console.log(`axe-core ${AXE_VERSION}: ${scans.length} Prüfungen, ${out.summary.scansWithViolations} mit Verstößen, ${totalViolations} Verstöße (${rules.size} Regeln, ${totalNodes} Elemente)`);
for (const e of out.summary.needsReview) console.log(`MANUELL ZU PRÜFEN ${e.id} in ${e.scans} Prüfungen, ${e.nodes} Elemente – ${e.reasons.join(' | ')}`);
console.log(`Sprachausgabe (Logik): ${out.speech.passed}/${out.speech.total} bestanden; Konsolenfehler: ${errors.length}`);
console.log('Offen: echter Screenreader-Test, Hörtest der Sprachausgabe');
process.exit(totalViolations === 0 && out.speech.passed === out.speech.total && errors.length === 0 ? 0 : 1);
