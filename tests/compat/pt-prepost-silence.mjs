// Prüft einen PokerTrainer-Stand mit Schnittstelle und Vorher-Nachher-Test (ab 2.2), z. B. den Portierungsvorschlag
// docs/patches/pokertrainer-2.3.0-pai-schnittstelle.patch: Während der Testphase (Trainer zeigt bewusst keine Tipps) darf die
// Schnittstelle nichts senden, sonst flössen PAI-Empfehlungen in die Messung ein. Positivkontrolle davor und danach.
// Nur lokale Spielgeldumgebung (Chrome headless, eigener Server). Aufruf: PT_DIR=<Arbeitsbaum> [PT_LABEL=name] node tests/compat/pt-prepost-silence.mjs
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { execFileSync } from 'node:child_process';

const ASSIST = new URL('../../', import.meta.url).pathname.replace(/\/$/, '');
const PT_DIR = process.env.PT_DIR || '/home/claude/pokertrainer';
const LABEL = (process.env.PT_LABEL || 'stand').replace(/[^A-Za-z0-9_.\-]/g, '');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (p === '/spy.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<!DOCTYPE html><html><head><link rel="icon" href="data:,"><title>Mithörer</title></head><body></body></html>'); return; }
  if (!p.startsWith('/pokertrainer/')) { res.writeHead(404); res.end(); return; }
  let f = join(PT_DIR, p.slice('/pokertrainer'.length));
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!f.startsWith(PT_DIR) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const checks = [], errors = [];
const ok = (name, cond, info = '') => checks.push({ name, ok: cond === null ? null : !!cond, info });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
const spy = await ctx.newPage();
await spy.goto(`${BASE}/spy.html`);
await spy.evaluate(() => { window.__ev = []; const c = new BroadcastChannel('pai-events-v1'); c.onmessage = (e) => window.__ev.push(e.data); });
const pt = await ctx.newPage();
pt.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); pt.on('pageerror', (e) => errors.push(e.message));
await pt.goto(`${BASE}/pokertrainer/index.html#tisch`);
await pt.waitForFunction(() => window.PTUI && window.PTUI.S.ready, null, { timeout: 30000 });
const info = await pt.evaluate(() => ({ version: window.PT.VERSION, bridge: !!window.PT.paiBridge, pp: typeof window.PT.training.prePostNew === 'function' }));
async function step(page, ms = 20000, training = false) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const st = await page.evaluate(() => ({ my: !document.getElementById('bCall').disabled, next: !document.getElementById('bNext').disabled, training: !!window.PTUI.S.training }));
    if (st.my || st.next || (training && !st.training)) return st; // nur im Training: Testende erkennen
    await page.waitForTimeout(80);
  }
  return { my: false, next: false };
}
async function playHand(page) {
  const next = page.locator('#bNext');
  if (await next.isEnabled()) await next.click();
  for (let k = 0; k < 40; k++) { const st = await step(page); if (st.next) return true; if (st.my) await page.click('#bCall'); else return false; }
  return false;
}
const count = () => spy.evaluate(() => ({ n: window.__ev.length, dec: window.__ev.filter((e) => e.type === 'decision').length }));
if (!info.bridge || !info.pp) {
  ok('Stand mit Schnittstelle und Vorher-Nachher-Test', null, `nicht anwendbar: Schnittstelle ${info.bridge}, Vorher-Nachher-Test ${info.pp}`);
} else {
  await pt.evaluate(() => window.PTUI.setSetting('paiBridge', true));
  for (let i = 0; i < 2; i++) await playHand(pt);
  await pt.waitForTimeout(300);
  const c0 = await count();
  ok('Positivkontrolle: normale Hände senden Entscheidungen', c0.dec > 0, JSON.stringify(c0));
  const started = await pt.evaluate(() => { const S = window.PTUI.S, T = window.PT.training; const t = T.prePostNew(S.learning, { now: Date.now() }); const q = T.prePostQueue(t, 'pre'); window.PTUI.startTraining(q[0].cat, q); return { n: q.length, test: S.training && S.training.test, saved: !!S.testSaved }; });
  let rounds = 0, heroTurns = 0;
  while (rounds++ < 60) {
    const st = await step(pt, 20000, true);
    if (!(await pt.evaluate(() => !!window.PTUI.S.training))) break;
    if (st.my) { heroTurns++; await pt.click('#bCall'); } else if (st.next) await pt.locator('#bNext').click(); else break;
  }
  await pt.waitForTimeout(500);
  const c1 = await count();
  ok('Vorher-Test lief mit eigenen Entscheidungen (Testaufbau)', started.test === 'Vorher-Test' && started.saved && heroTurns > 0, JSON.stringify({ ...started, heroTurns }));
  ok('Während des Vorher-Nachher-Tests sendet die Schnittstelle nichts an PAI', c1.n === c0.n, `Ereignisse vorher ${c0.n}, nach dem Test ${c1.n}`);
  await pt.evaluate(() => { location.hash = '#tisch'; });
  await pt.waitForTimeout(500);
  for (let i = 0; i < 2; i++) await playHand(pt);
  await pt.waitForTimeout(300);
  const c2 = await count();
  ok('Nach dem Test sendet die Schnittstelle wieder (Einstellung unverändert)', c2.dec > c1.dec, JSON.stringify(c2));
}
ok('Keine Konsolenfehler im Trainer', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
const git = (...a) => { try { return execFileSync('git', ['-C', PT_DIR, ...a], { encoding: 'utf8' }).trim(); } catch { return null; } };
for (const c of checks) console.log(`${c.ok ? 'BESTANDEN' : c.ok === null ? 'N. ANWENDB.' : 'FEHLER   '} ${c.name}${c.info ? ` – ${c.info}` : ''}`);
mkdirSync(join(ASSIST, 'tests/results/integration-0.4'), { recursive: true });
writeFileSync(join(ASSIST, `tests/results/integration-0.4/prepost-${LABEL}.json`), JSON.stringify({ date: new Date().toISOString(), trainer: { dir: PT_DIR, commit: git('rev-parse', 'HEAD'), uncommitted: (git('status', '--porcelain') || '').split('\n').filter(Boolean), ...info }, checks }, null, 1));
process.exit(checks.every((c) => c.ok === true) ? 0 : 1);
