// Betriebsart B in der Desktop-Anwendung: eigener PokerTrainer (Build mit pai-events-v1) im eigenen Fenster, ab 0.6.0 im getrennten
// Ursprung trainer://local/ mit eigener Sitzung; Ereignisse nur über den Hauptprozess,
// Coach erhält Ereignisse nur bei eingeschalteter Betriebsart B. Der Test spielt als Tester einige Hände im eigenen Trainer
// (lokale Simulation, kein Echtgeld) – die Anwendung selbst führt keine Spielhandlungen aus.
// Aufruf: node tests/desktop/mode-b.mjs <programm> <trainer.html>
import { _electron as electron } from 'playwright-core';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const [exe, trainer] = process.argv.slice(2);
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail: String(detail) });
const app = await electron.launch({ executablePath: exe, args: ['--no-sandbox', '--ozone-platform=headless', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'pai-b-'))}`] });
const coach = await app.firstWindow();
await coach.waitForFunction(() => window.__pai && window.__pai.session, null, { timeout: 30000 });
const res = await app.evaluate(({ app: a }, p) => a.paiOpenTrainer(p), trainer);
check('B1 Trainer-Datei übernommen, Schnittstelle erkannt', res.ok && res.bridge, JSON.stringify(res));
const pt = await app.waitForEvent('window', { timeout: 20000 });
await pt.waitForFunction(() => window.PTUI && window.PTUI.S && window.PTUI.S.ready, null, { timeout: 30000 });
check('B2 Trainer läuft im getrennten Ursprung trainer://local/ (0.6.0)', pt.url() === 'trainer://local/trainer.html', pt.url());
await pt.evaluate(() => window.PTUI.setSetting('paiBridge', true));
const click = (page, id) => page.evaluate((x) => document.getElementById(x).click(), id);
async function playHands(n) {
  for (let i = 0; i < n; i++) {
    if (await pt.evaluate(() => !document.getElementById('bNext').disabled)) await click(pt, 'bNext');
    for (let k = 0; k < 40; k++) {
      let st = { my: false, next: false };
      for (let w = 0; w < 200 && !st.my && !st.next; w++) { st = await pt.evaluate(() => ({ my: !document.getElementById('bCall').disabled, next: !document.getElementById('bNext').disabled })); if (!st.my && !st.next) await pt.waitForTimeout(60); }
      if (st.next) break;
      if (st.my) await click(pt, (i + k) % 3 === 0 && await pt.evaluate(() => !document.getElementById('bFold').disabled) ? 'bFold' : 'bCall');
    }
  }
}
// 1) Betriebsart B aus ⇒ keine Verarbeitung
await playHands(2);
await coach.waitForTimeout(800);
const off = await coach.evaluate(() => ({ dec: window.__pai.session.stats.decisions, status: document.getElementById('bridgeStatus').textContent }));
check('B3 ohne Betriebsart B: Ereignisse nicht verarbeitet (0.6.0: schon im Hauptprozess verworfen)', off.dec === 0 && /nicht verarbeitet|verworfen/.test(off.status), JSON.stringify(off));
// 2) Betriebsart B an ⇒ Empfehlungen
await coach.evaluate(() => document.getElementById('bModeB').click());
await playHands(6);
await coach.waitForTimeout(2000);
const on = await coach.evaluate(() => ({ dec: window.__pai.session.stats.decisions, shown: window.__pai.session.history.filter((h) => h.status === 'angezeigt' || h.result).length, engine: (window.__pai.session.history.find((h) => h.result) || {}).result?.engine }));
check('B4 mit Betriebsart B: Entscheidungen berechnet (eigene Engine)', on.dec > 0 && on.shown > 0 && /^pai-g-/.test(on.engine || ''), JSON.stringify(on));
// 3) Trainer-Seite erhält keine Bildschirmfreigabe
const cap = await pt.evaluate(async () => { try { await navigator.mediaDevices.getDisplayMedia({ video: true }); return 'erteilt'; } catch (e) { return `abgelehnt (${e.name})`; } });
check('B5 Trainer-Fenster erhält keine Bildschirmfreigabe', cap.startsWith('abgelehnt'), cap);
await app.close();
const pass = results.filter((r) => r.ok).length;
console.log(JSON.stringify({ pass, total: results.length, results }, null, 2));
process.exit(pass === results.length ? 0 : 1);
