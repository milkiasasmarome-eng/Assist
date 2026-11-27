// Gemeinsamer End-to-End-Test System A (PokerTrainer) ↔ System B (PAI) im selben Browser und unter derselben Herkunft
// (BroadcastChannel). Server: /pokertrainer/ = Arbeitskopie des PokerTrainers (Umgebung PT_DIR), /assist/ = dieses Repository.
// Prüft: Kopplung, Vollständigkeit der beobachtbaren Informationen, Unabhängigkeit der Engines, keine Datenlecks,
// Verhalten bei unterbrochener Verbindung (PAI-Seite geschlossen und wieder geöffnet), Versionsprüfung, beide Empfehlungen.
// Aufruf: PT_DIR=/pfad/zum/pokertrainer node tests/e2e-integration.mjs
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const ASSIST = new URL('../', import.meta.url).pathname.replace(/\/$/, '');
const PT_DIR = process.env.PT_DIR || '/home/claude/pokertrainer';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (p === '/spy.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<!DOCTYPE html><html><head><link rel="icon" href="data:,"><title>Mithörer</title></head><body></body></html>'); return; }
  const [root, rest] = p.startsWith('/pokertrainer/') ? [PT_DIR, p.slice('/pokertrainer'.length)] : p.startsWith('/assist/') ? [ASSIST, p.slice('/assist'.length)] : [null, null];
  if (!root) { res.writeHead(404); res.end(); return; }
  let f = join(root, rest);
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!f.startsWith(root) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const checks = [], errors = [];
const ok = (name, cond, info = '') => checks.push({ name, ok: !!cond, info });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
const watch = (page, tag) => { page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); }); page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`)); };

// Mithörer auf dem Kanal (prüft Inhalt aller Ereignisse)
const spy = await ctx.newPage(); watch(spy, 'spy');
await spy.goto(`${BASE}/spy.html`);
await spy.evaluate(() => { window.__ev = []; const c = new BroadcastChannel('pai-events-v1'); c.onmessage = (e) => window.__ev.push(e.data); });

const pai = await ctx.newPage(); watch(pai, 'pai');
await pai.goto(`${BASE}/assist/app/index.html`);
await pai.waitForFunction(() => window.__pai && window.__pai.session);

const pt = await ctx.newPage(); watch(pt, 'trainer');
await pt.goto(`${BASE}/pokertrainer/index.html#tisch`);
await pt.waitForFunction(() => window.PTUI && window.PTUI.S.ready, null, { timeout: 20000 });
await pt.evaluate(() => window.PTUI.setSetting('paiBridge', true));
async function waitTurnOrNext(page, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const st = await page.evaluate(() => ({ my: !document.getElementById('bCall').disabled, next: !document.getElementById('bNext').disabled }));
    if (st.my || st.next) return st;
    await page.waitForTimeout(60);
  }
  return { my: false, next: false };
}
async function playHand(page, i) {
  const next = page.locator('#bNext');
  if (await next.isEnabled()) await next.click();
  for (let k = 0; k < 40; k++) {
    const st = await waitTurnOrNext(page);
    if (st.next) return true;
    if (st.my) { if ((i + k) % 3 === 0 && await page.locator('#bFold').isEnabled()) await page.click('#bFold'); else await page.click('#bCall'); }
  }
  return false;
}
const N1 = 12;
for (let i = 0; i < N1; i++) await playHand(pt, i);
await pai.waitForTimeout(1500);
const s1 = await pai.evaluate(async () => ({ decisions: window.__pai.session.stats.decisions, graded: window.__pai.session.history.filter((h) => h.grade).length, hands: await window.__pai.mem.b.countHands(), lat: window.__pai.session.latency(), rejected: window.__pai.log.filter((l) => /abgelehnt|Unzulässig/.test(l)) }));
const ev = await spy.evaluate(() => window.__ev);
const dec = ev.filter((e) => e.type === 'decision'), acted = ev.filter((e) => e.type === 'acted'), hands = ev.filter((e) => e.type === 'hand');
ok('Kopplung: Entscheidungen, Aktionen und Hände kommen in PAI an', s1.decisions >= dec.length && dec.length > 0 && s1.hands >= hands.length && hands.length >= N1 - 1, JSON.stringify({ sent: { dec: dec.length, acted: acted.length, hands: hands.length }, pai: s1 }));
ok('Nachbewertung je eigener Aktion', s1.graded >= acted.length - 1 && acted.length > 0, `${s1.graded}/${acted.length}`);
ok('Keine abgelehnten Ereignisse', s1.rejected.length === 0, s1.rejected.slice(0, 2).join(' | '));
ok('Antwortzeit p95 ≤ 2 s', s1.lat && s1.lat.p95 <= 2000, s1.lat ? `Median ${Math.round(s1.lat.median)} ms, p95 ${Math.round(s1.lat.p95)} ms` : '–');
// Vollständigkeit der beobachtbaren Informationen und keine Lecks
const DEC = ['actions', 'bb', 'board', 'button', 'decisionId', 'handId', 'heroCards', 'heroSeat', 'sb', 'seats', 'street', 'ts', 'type', 'v'].join();
ok('Entscheidungsereignis: genau die beobachtbaren Felder', dec.every((e) => Object.keys(e).sort().join() === DEC), Object.keys(dec[0] || {}).sort().join());
ok('Entscheidungsereignis: eigene Karten vorhanden, Aktionen vollständig nachspielbar', dec.every((e) => /^[2-9TJQKA][cdhs][2-9TJQKA][cdhs]$/.test(e.heroCards) && Array.isArray(e.actions) && e.actions.length >= 2));
const forbidden = /"(seed|typ|style|skill|grade|score|evs|opps|coach|tip|noise|cards)"/;
// aufgedeckte Karten (record.shown) sind öffentlich und werden getrennt geprüft
const strip = (e) => (e.type === 'hand' ? { ...e, record: { ...e.record, shown: undefined } } : e);
ok('Keine verbotenen Felder (Seeds, Bot-Stile, Coach-Daten, fremde Karten) in Ereignissen', ev.every((e) => !forbidden.test(JSON.stringify(strip(e)))), JSON.stringify(strip(ev.find((e) => forbidden.test(JSON.stringify(strip(e)))) || {})).slice(0, 200));
const shownOk = hands.every((h) => h.record.shown.every((x) => typeof x.seat === 'number') && Object.keys(h.record).sort().join() === ['actions', 'bb', 'board', 'button', 'hero', 'heroSeat', 'id', 'n', 'no', 'rake', 'returned', 'sb', 'seats', 'showdown', 'shown', 'ts', 'v', 'won'].join());
ok('Handereignis: nur öffentliche Form + eigene Karten', shownOk);
// Unabhängigkeit der Engines: PAI rechnet selbst; Trainer-Coach-Ausgaben sind weder im Ereignis noch in PAI
const indep = await pai.evaluate(() => { const h = window.__pai.session.history.filter((x) => x.result).at(-1); return h ? { engine: h.result.engine, method: h.result.method, cfg: h.result.config } : null; });
ok('PAI-Empfehlung aus eigener Engine (pai-g-0.3.0, Methode model)', indep && indep.engine === 'pai-g-0.3.0' && indep.method === 'model', JSON.stringify(indep));
// beide Empfehlungen sichtbar: Trainer-Coach im Trainer, PAI-Empfehlung in PAI
await pai.click('button[data-view="coach"]'); await pai.waitForTimeout(400);
const paiTxt = await pai.locator('#main').innerText();
const ptTxt = await pt.locator('body').innerText();
ok('Beide unabhängigen Empfehlungen sichtbar (PAI-Coach und Trainer-Coach in getrennten Fenstern)', /Empfehlung|Vergangen/.test(paiTxt) && /Coach|Equity|EV/.test(ptTxt));
await pai.screenshot({ path: join(ASSIST, 'tests/results/tmp/integration-pai.png') }).catch(() => {});
// Unterbrochene Verbindung: PAI-Seite schließen, weiterspielen, wieder öffnen
await pai.close();
for (let i = 0; i < 4; i++) await playHand(pt, i + 100);
const ptErr = errors.filter((e) => e.startsWith('trainer')).length;
ok('Trainer läuft ohne PAI-Seite weiter (keine Fehler)', ptErr === 0, errors.filter((e) => e.startsWith('trainer')).slice(0, 2).join(' | '));
const pai2 = await ctx.newPage(); watch(pai2, 'pai2');
await pai2.goto(`${BASE}/assist/app/index.html`);
await pai2.waitForFunction(() => window.__pai && window.__pai.session);
const before = await pai2.evaluate(() => window.__pai.mem.b.countHands());
for (let i = 0; i < 4; i++) await playHand(pt, i + 200);
await pai2.waitForTimeout(1500);
const after = await pai2.evaluate(() => window.__pai.mem.b.countHands());
ok('Nach Wiederöffnen: Gedächtnis erhalten und neue Hände kommen an (verpasste Hände über Trainer-Sicherung nachholbar)', before >= s1.hands && after > before, `${s1.hands} → ${before} → ${after}`);
// Versionsprüfung: Ereignis mit unbekannter Schnittstellenversion wird abgelehnt, nicht geraten
await spy.evaluate((e) => { const c = new BroadcastChannel('pai-events-v1'); c.postMessage({ ...e, v: 2, decisionId: 'v2-test' }); c.close(); }, dec[0]);
await pai2.waitForTimeout(800);
const v2 = await pai2.evaluate(() => { const h = window.__pai.session.byId.get('v2-test'); return h ? h.status : 'nicht angenommen'; });
ok('Unbekannte Schnittstellenversion wird abgelehnt', v2 === 'abgelehnt' || v2 === 'nicht angenommen', v2);
// Trainer-Sicherung nachträglich importieren: Dubletten statt Konflikte
const backup = await pt.evaluate(async () => { const S = window.PTUI.S; const hands = await window.PTUI.Store.all('hands'); return JSON.parse(window.PT.stats.backupExport({ opponents: window.PT.stats.dbList(S.db), hero: S.heroRec, hands, learning: S.learning, settings: S.settings, table: S.table }, new Date().toISOString())); }).catch((e) => ({ error: e.message }));
if (backup && !backup.error) {
  const imp = await pai2.evaluate(async (b) => { const { fromPokerTrainerBackup } = await import('/assist/src/data/adapters/pokertrainer.js'); const { hands } = fromPokerTrainerBackup(b, { file: 'x.json' }); return await window.__pai.mem.ingest(hands); }, backup);
  ok('Trainer-Sicherung nachträglich: verpasste Hände ergänzt, bekannte als Dubletten, keine Konflikte', imp.conflicts.length === 0 && imp.added + imp.duplicates > 0, JSON.stringify({ added: imp.added, duplicates: imp.duplicates, conflicts: imp.conflicts.length, rejected: imp.rejected.length }));
} else ok('Trainer-Sicherung nachträglich importiert', false, backup && backup.error);
await browser.close();
server.close();
ok('Keine Konsolenfehler (Trainer und PAI)', errors.length === 0, errors.slice(0, 3).join(' | '));
for (const c of checks) console.log(`${c.ok ? 'BESTANDEN' : 'FEHLER   '} ${c.name}${c.info ? ` – ${c.info}` : ''}`);
console.log(`${checks.filter((c) => c.ok).length}/${checks.length} bestanden`);
writeFileSync(join(ASSIST, 'tests/results/e2e-integration.json'), JSON.stringify({ date: new Date().toISOString(), trainer: { dir: PT_DIR }, passed: checks.filter((c) => c.ok).length, total: checks.length, checks }, null, 1));
process.exit(checks.every((c) => c.ok) ? 0 : 1);
