// Sicherheitsnachweis an der gebauten Desktop-Anwendung (0.6.0, AP2): Ein feindlicher Test-Trainer (tests/fixtures/trainer-feindlich.html)
// läuft im getrennten Trainerkontext und versucht Speicherzugriff, Betriebsartwechsel, Einbettung, Netz, Bildschirmfreigabe und eine
// Ereignisflut. Abnahmekriterium: weder Datenintegrität noch Betriebsartentrennung werden beeinträchtigt.
// Aufruf: node tests/desktop/security.mjs <programm>  (Linux-Build desselben Codes; unter Windows mit dem Windows-Paket)
import { launchApp, fileOf, T } from './platform.mjs';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const exe = process.argv[2];
const trainer = fileOf('../fixtures/trainer-feindlich.html', import.meta.url);
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) });
const dir = mkdtempSync(join(tmpdir(), 'pai-sec-'));
const app = await launchApp(exe, dir);
const coach = await app.firstWindow({ timeout: T(60000) });
await coach.waitForFunction(() => window.__pai && window.__pai.session, null, { timeout: T(30000) });
const before = await coach.evaluate(async () => ({ hands: (await window.__pai.mem.verify()).hands ?? null, modes: localStorage.getItem('pai-modes') }));
const res = await app.evaluate(({ app: a }, p) => a.paiOpenTrainer(p), trainer);
const pt = await app.waitForEvent('window', { timeout: T(20000) });
await pt.waitForLoadState('domcontentloaded');
check('SE1 Trainer im eigenen Ursprung trainer://local', pt.url() === 'trainer://local/trainer.html', pt.url());
const r = await pt.evaluate(() => window.__angriff);
check('SE2 Trainer sieht keine PAI-Datenbanken (eigene Sitzung)', Array.isArray(r.datenbanken) ? r.datenbanken.length === 0 : /Fehler/.test(r.datenbanken), JSON.stringify(r.datenbanken));
check('SE3 PAI-Dateien für den Trainer nicht abrufbar', /Fehler/.test(r.paiDatei), r.paiDatei);
check('SE4 Netz gesperrt', /Fehler/.test(r.netz), r.netz);
check('SE5 keine neuen Fenster', r.fenster !== 'geöffnet', r.fenster);
check('SE6 keine Bildschirmfreigabe', r.bildschirm !== 'erteilt', r.bildschirm);
check('SE7 keine Brücke zum Hauptprozess in der Seite außer dem Ereignisweiterleiter', /^undefined\//.test(r.paiBruecke), r.paiBruecke);
check('SE8 Einbettung der PAI-Seite verhindert', r.einbettung === 'kein Zugriff', r.einbettung);
await coach.waitForTimeout(T(1500));
const after = await coach.evaluate(async () => ({ hands: (await window.__pai.mem.verify()).hands ?? null, modes: localStorage.getItem('pai-modes'), st: await window.paiDesktop.modes.get(), dec: window.__pai.session.stats, status: document.getElementById('bridgeStatus').textContent }));
check('SE9 Betriebsart unverändert (keine), Trainer-Speicher wirkt nicht auf PAI', after.st.status.active === null && after.modes === before.modes, JSON.stringify({ st: after.st.status.active, modes: after.modes }));
// 0.6.0 (Vorprüfung M5): der Trainer-Preload lässt höchstens 60 Nachrichten je Sekunde durch; der Rest erreicht den Hauptprozess nicht
check('SE10 Ereignisflut und gefälschte Formen verworfen, nichts verarbeitet', after.dec.events === 0 && Object.values(after.st.status.drops).reduce((a, b) => a + b, 0) >= 60, JSON.stringify(after.st.status.drops));
check('SE11 Datenintegrität: Gegnergedächtnis unverändert', after.hands === before.hands, `${before.hands} → ${after.hands}`);
check('SE12 Ablehnungen sichtbar gemeldet', /verworfen/.test(after.status), after.status);
// Betriebsart B an, dann Aufnahme anmelden (Offline-Seite) ⇒ B gesperrt; Rate-Grenze greift auch in B
await coach.evaluate(() => document.getElementById('bModeB').click());
await coach.waitForTimeout(T(500));
const onB = await coach.evaluate(async () => (await window.paiDesktop.modes.get()).status);
check('SE13 Betriebsart B nur über den Hauptprozess einschaltbar', onB.active === 'B' && onB.liveAllowed, JSON.stringify(onB));
const floodStart = Date.now();
await pt.evaluate(() => { const c = new BroadcastChannel('pai-events-v1'); for (let i = 0; i < 200; i++) c.postMessage({ v: 1, type: 'acted', decisionId: 'b' + i, action: { t: 'fold', a: 0 } }); });
const floodSeconds = (Date.now() - floodStart) / 1000;
await coach.waitForTimeout(T(1200));
const rate = await coach.evaluate(async () => ({ ev: window.__pai.session.stats.events, drops: (await window.paiDesktop.modes.get()).status.drops }));
// Obergrenze: Burst (40) + Nachfüllung (20 je Sekunde) während des Sendens + kleine Toleranz; auf einem langsamen Rechner dauert das Senden länger
const rateMax = 40 + Math.ceil(20 * floodSeconds) + 5 * Math.ceil(T(1000) / 1000);
check('SE14 in Betriebsart B: Rate begrenzt (≤ Burst angenommen)', rate.ev > 0 && rate.ev <= rateMax && rate.drops['Rate überschritten'] > 0, JSON.stringify({ ...rate, grenze: rateMax, sendedauer: floodSeconds }));
await coach.evaluate(() => { location.href = 'app://pai/app/offline.html'; });
await coach.waitForLoadState('domcontentloaded');
await coach.waitForTimeout(T(800));
const recB = await coach.evaluate(async () => { const a = await window.paiDesktop.recording.start(); return a; });
check('SE15 Aufnahme in Betriebsart B abgelehnt', !recB.ok && /Betriebsart A/.test(recB.reason), JSON.stringify(recB));
const setA = await coach.evaluate(async () => (await window.paiDesktop.modes.set('A')).status.active);
const recA = await coach.evaluate(async () => window.paiDesktop.recording.start());
const toB = await coach.evaluate(async () => window.paiDesktop.modes.set('B'));
check('SE16 während der Aufnahme Betriebsart B gesperrt', setA === 'A' && recA.ok && !toB.ok, JSON.stringify({ recA: recA.ok, toB }));
await pt.evaluate(() => new BroadcastChannel('pai-events-v1').postMessage({ v: 1, type: 'acted', decisionId: 'waehrend', action: { t: 'fold', a: 0 } }));
await coach.waitForTimeout(T(500));
// Seite verlassen ⇒ Aufnahme endet mit ihr (Freigabe endet), B wieder möglich
await coach.evaluate(() => { location.href = 'app://pai/app/index.html'; });
await coach.waitForFunction(() => window.__pai && window.__pai.session, null, { timeout: T(30000) });
const fin = await coach.evaluate(async () => (await window.paiDesktop.modes.get()).status);
check('SE17 Aufnahme endet mit ihrer Seite; Zustand wieder eindeutig', fin.recording === 'keine', JSON.stringify(fin));
await app.close();
const pass = results.filter((x) => x.ok).length;
console.log(JSON.stringify({ pass, total: results.length, results }, null, 2));
process.exit(pass === results.length ? 0 : 1);
