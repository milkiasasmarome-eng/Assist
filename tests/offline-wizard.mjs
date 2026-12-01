// Oberflächentest des Kalibrierungsassistenten (Betriebsart A, app/offline.html) in Chrome headless über playwright-core.
// Aufruf: node tests/offline-wizard.mjs   (CHROME=/pfad/zu/chrome überschreibt den Browser)
// Ablauf wie ein Nutzer ohne JSON: synthetische Bilder (Stil A) importieren, Profil anlegen, alle 7 Schritte nur mit Maus und Tastatur
// durchlaufen (Rechtecke aufziehen, verschieben, Größe ändern, löschen, beschriften und lernen), Kontrolle an mehreren Bildern.
// Die Bereiche werden aus der bekannten Zeichengeometrie der synthetischen Bilder abgeleitet (Pixel → Mausposition).
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { render, handSequence, STYLES, regionsOf } from './vision/synth.js';
import { encodePng } from './vision/png.js';
import { Rng } from '../src/core/rng.js';

const ROOT = new URL('../', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([.][.][/\\])+/, '');
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// Bilder: eine Hand mit allen Straßen und Namen; Kalibrierbilder decken alle Ränge, Farben und Ziffern ab
const DIR = join(ROOT, 'tests/results/tmp/wizard'); mkdirSync(DIR, { recursive: true });
const rng = new Rng('wizard-ui');
const { states } = handSequence('wizard-ui', 60, { hold: 1, names: true });
const frames = [], seen = new Set(), hands = new Set();
for (const st of states.filter((x) => x.animation == null && x.hero.length && x.board.length === 5)) {
  if (hands.has(st.hand)) continue; // je Hand ein Bild mit vollem Board
  const cs = [...st.hero, ...st.board].flatMap((c) => [`r${c[0]}`, `s${c[1]}`]);
  if (frames.length >= 6 && cs.every((c) => seen.has(c))) continue;
  hands.add(st.hand); cs.forEach((c) => seen.add(c)); frames.push(st);
  if (seen.size === 17 && frames.length >= 6) break;
}
const files = frames.map((st, i) => { const f = join(DIR, `bild-${String(i).padStart(2, '0')}.png`); writeFileSync(f, encodePng(render('A', st, rng))); return f; });

const results = [], errors = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? 'BESTANDEN' : 'FEHLER   '} ${name}${info ? ` – ${info}` : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${BASE}/app/offline.html`);
await page.evaluate(() => { localStorage.clear(); });
await page.reload();
await page.click('#bModeA');
await page.setInputFiles('#fImgs', files);
await page.waitForFunction(() => /Prüfsumme bestätigt/.test(document.getElementById('recInfo').textContent));
await page.fill('#lId', 'ui-test'); await page.fill('#lTrainer', 'Synthetisch A'); await page.fill('#lSeats', '2');
await page.click('#bLNew');
await page.waitForSelector('#preview:not([hidden])');
check('Expertenansicht (JSON) ist eingeklappt', !(await page.evaluate(() => document.getElementById('expert').open)));

const S = STYLES.A, R = regionsOf('A');
const boxOf = async (sel) => { await page.locator(sel).scrollIntoViewIfNeeded(); return page.locator(sel).boundingBox(); };
/** Rechteck in Bildpixeln mit der Maus aufziehen. */
async function drag(px) {
  await page.focus('#preview'); await page.keyboard.press('Escape'); // Auswahl aufheben: Griffe des letzten Rechtecks nicht treffen
  const box = await boxOf('#preview');
  const k = box.width / S.W;
  await page.mouse.move(box.x + px[0] * k, box.y + px[1] * k);
  await page.mouse.down();
  await page.mouse.move(box.x + (px[0] + px[2]) * k, box.y + (px[1] + px[3]) * k, { steps: 4 });
  await page.mouse.up();
}
const layout = () => page.evaluate(() => JSON.parse(localStorage.getItem('pai-layout-aktuell')));
const status = () => page.textContent('#calStatus');
const step = async (n) => { await page.click(`#wizSteps li:nth-child(${n}) button`); await page.waitForTimeout(150); };

// Schritt 1: Prüfpunkte
await step(1);
for (const c of S.check) await drag(c);
await page.click('#bLearnChecks');
let L = await layout();
check('Schritt 1: zwei Prüfpunkte aufgezogen und gelernt', L.checks.length === 2, JSON.stringify(L.checks.map((c) => c.color.map(Math.round))));

// Schritt 2: Kartenbereiche (Typ springt nach jedem Rechteck automatisch weiter)
await step(2);
const card = ([x, y]) => [x - 2, y - 2, S.card.w + 4, S.card.h + 4];
for (const p of [...S.hero, ...S.board]) await drag(card(p));
L = await layout();
check('Schritt 2: 2 eigene Karten und 5 Boardkarten', L.regions.hero.length === 2 && L.regions.board.length === 5);
// Verschieben mit der Maus, zurück mit der Tastatur; Größe mit Strg+Pfeil
const b0 = L.regions.board[0];
{
  await page.click('#regionList li:nth-child(3) .regionbtn'); // Board 1
  const box = await boxOf('#preview'); const k = box.width / S.W;
  const cx = box.x + (b0.x + b0.w / 2) * S.W * k, cy = box.y + (b0.y + b0.h / 2) * S.H * k;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 10 * k, cy, { steps: 3 }); await page.mouse.up();
}
L = await layout();
const moved = Math.round((L.regions.board[0].x - b0.x) * S.W);
await page.focus('#preview');
for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
await page.keyboard.press('Control+ArrowRight'); await page.keyboard.press('Control+ArrowLeft');
L = await layout();
check('Maus verschiebt, Pfeiltasten verschieben zurück, Strg+Pfeil ändert die Größe', moved === 10 && Math.abs(L.regions.board[0].x - b0.x) < 1e-4 && Math.abs(L.regions.board[0].w - b0.w) < 1e-4, `verschoben ${moved} px; Ansage „${await status()}“`);
// Ecke ziehen (Größe ändern) und rückgängig per Tastatur
{
  const box = await boxOf('#preview'); const k = box.width / S.W;
  const ex = box.x + (b0.x + b0.w) * S.W * k, ey = box.y + (b0.y + b0.h) * S.H * k;
  await page.mouse.move(ex, ey); await page.mouse.down(); await page.mouse.move(ex + 6 * k, ey + 4 * k, { steps: 3 }); await page.mouse.up();
  L = await layout();
  const grown = [Math.round((L.regions.board[0].w - b0.w) * S.W), Math.round((L.regions.board[0].h - b0.h) * S.H)];
  await page.focus('#preview');
  for (let i = 0; i < 6; i++) await page.keyboard.press('Control+ArrowLeft');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+ArrowUp');
  L = await layout();
  check('Ecke ziehen ändert die Größe (Maus), Strg+Pfeil stellt sie wieder her', grown[0] === 6 && grown[1] === 4 && Math.abs(L.regions.board[0].w - b0.w) < 1e-4 && Math.abs(L.regions.board[0].h - b0.h) < 1e-4, `gewachsen ${grown.join('×')} px`);
}
// Löschen per Taste und neu anlegen per Tastatur (Eingabetaste) + Pfeile
await page.click('#regionList li:nth-child(7) .regionbtn'); // Board 5
await page.focus('#preview'); await page.keyboard.press('Delete');
L = await layout();
const afterDel = L.regions.board.length;
await page.selectOption('#calType', 'board:4');
await page.focus('#preview'); await page.keyboard.press('Enter');
L = await layout();
const created = L.regions.board.length;
// mit Tastatur an die richtige Stelle schieben und auf Kartengröße bringen
{
  const want = card(S.board[4]);
  let r = L.regions.board[4];
  const dx = Math.round(want[0] - r.x * S.W), dy = Math.round(want[1] - r.y * S.H), dw = Math.round(want[2] - r.w * S.W), dh = Math.round(want[3] - r.h * S.H);
  const press = async (key, n) => { for (let i = 0; i < Math.abs(n) % 10; i++) await page.keyboard.press(key); for (let i = 0; i < Math.floor(Math.abs(n) / 10); i++) await page.keyboard.press(`Shift+${key}`); };
  await press(dx < 0 ? 'ArrowLeft' : 'ArrowRight', dx); await press(dy < 0 ? 'ArrowUp' : 'ArrowDown', dy);
  await press(dw < 0 ? 'Control+ArrowLeft' : 'Control+ArrowRight', dw); await press(dh < 0 ? 'Control+ArrowUp' : 'Control+ArrowDown', dh);
  L = await layout(); r = L.regions.board[4];
  const err = Math.max(Math.abs(r.x * S.W - want[0]), Math.abs(r.y * S.H - want[1]), Math.abs(r.w * S.W - want[2]), Math.abs(r.h * S.H - want[3]));
  check('Entf löscht, Eingabetaste legt an, nur mit Tastatur auf Kartengröße gebracht', afterDel === 4 && created === 5 && err < 1.01, `Abweichung ${err.toFixed(2)} px`);
}

// Schritt 3: Kartenvorderseite und Rang-/Farbfeld in der vergrößerten Karte
await step(3);
await page.click('#regionList li:nth-child(1) .regionbtn'); // Eigene Karte 1
await page.click('#bLearnFace');
await page.waitForSelector('#zoom:not([hidden])');
await page.waitForTimeout(200);
L = await layout();
const zoomOk = !!L.card.face;
async function dragZoom(rel) {
  const box = await boxOf('#zoom');
  await page.mouse.move(box.x + rel.x * box.width + 1, box.y + rel.y * box.height + 1);
  await page.mouse.down();
  await page.mouse.move(box.x + (rel.x + rel.w) * box.width - 1, box.y + (rel.y + rel.h) * box.height - 1, { steps: 4 });
  await page.mouse.up();
}
await page.selectOption('#zoomType', 'card.rank'); await dragZoom(R.cardRank);
await page.selectOption('#zoomType', 'card.suit'); await dragZoom(R.cardSuit);
await page.screenshot({ path: join(DIR, 'schritt3.png'), fullPage: true });
L = await layout();
const zr = ['rank', 'suit'].map((k) => { const a = L.card[k], b = k === 'rank' ? R.cardRank : R.cardSuit; return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.w - b.w), Math.abs(a.h - b.h)); });
check('Schritt 3: Vorderseite gelernt, Rang- und Farbfeld in der vergrößerten Karte aufgezogen', zoomOk && zr.every((e) => e < 0.04), `Abweichung relativ ${zr.map((e) => e.toFixed(3)).join(' / ')}`);

// Schritt 4: Karten beschriften und lernen (an allen Bildern, alle Positionen)
await step(4);
const keys = ['hero:0', 'hero:1', 'board:0', 'board:1', 'board:2', 'board:3', 'board:4'];
for (let f = 0; f < frames.length; f++) {
  await page.fill('#frameIdx', String(f)); await page.dispatchEvent('#frameIdx', 'input'); await page.waitForTimeout(60);
  const st = frames[f];
  const truth = [...st.hero, ...st.board];
  for (let i = 0; i < keys.length; i++) {
    await page.click(`#regionList li:nth-child(${i + 1}) .regionbtn`);
    await page.fill('#calLabel', truth[i]);
    await page.click('#bLearnCard');
  }
  const miss = await page.textContent('#wizMissing');
  if (/Erledigt/.test(miss)) break;
}
check('Schritt 4: alle Ränge und Farben gelernt', /Erledigt/.test(await page.textContent('#wizMissing')), (await page.textContent('#wizMissing')).slice(0, 120));

// Schritt 5: Zahlen (Pot und zwei Stacks)
await step(5);
for (const [t, px] of [['pot', S.pot], ['seat:0:stack', S.seats[0]], ['seat:1:stack', S.seats[1]]]) { await page.selectOption('#calType', t); await drag(px); }
for (let f = 0; f < frames.length; f++) {
  await page.fill('#frameIdx', String(f)); await page.dispatchEvent('#frameIdx', 'input'); await page.waitForTimeout(60);
  const st = frames[f];
  for (const [i, v] of [[1, st.pot], [2, st.stacks[0]], [3, st.stacks[1]]]) {
    await page.click(`#regionList li:nth-child(${i}) .regionbtn`);
    await page.fill('#calLabel', v.toLocaleString('en-US')); await page.click('#bLearnNum');
  }
  if (/Erledigt/.test(await page.textContent('#wizMissing'))) break;
}
check('Schritt 5: alle Ziffern gelernt', /Erledigt/.test(await page.textContent('#wizMissing')), (await page.textContent('#wizMissing')).slice(0, 120));

// Schritt 6: Namen
await step(6);
for (const [t, px] of [['seat:0:name', S.names[0]], ['seat:1:name', S.names[1]]]) { await page.selectOption('#calType', t); await drag(px); }
for (const i of [0, 1]) {
  await page.click(`#regionList li:nth-child(${i + 1}) .regionbtn`);
  await page.fill('#frameIdx', '0'); await page.dispatchEvent('#frameIdx', 'input'); await page.waitForTimeout(60);
  if (frames[0].names[i]) { await page.fill('#calLabel', frames[0].names[i]); await page.click('#bLearnName'); }
}
const nm = await page.textContent('#wizMissing');
check('Schritt 6: Namen beschriftet und gelernt', /Gelernte Zeichen/.test(nm), nm.slice(0, 120));

await page.screenshot({ path: join(DIR, 'schritt6.png'), fullPage: true });
// Schritt 7 (0.5.0): Aktionen/Button – optional, ohne Bereiche erledigt
await step(7);
check('Schritt 7: Aktionen und Button optional (ohne Bereiche erledigt)', await page.evaluate(() => /Aktionen, Button/.test(document.getElementById('wizTitle').textContent)), await page.textContent('#wizTitle'));
// Schritt 8: Kontrolle
await step(8);
await page.click('#bCheckFrames');
await page.waitForFunction(() => /Bilder geprüft/.test(document.getElementById('checkInfo').textContent));
const info = await page.textContent('#checkInfo');
const cells = await page.$$eval('#checkTable td', (t) => t.map((x) => x.className));
check('Schritt 7: Kontrolle an mehreren Bildern mit Zustand je Bereich (farbig und als Text)', cells.length > 20 && cells.every((c) => /st-(erkannt|unsicher|leer)/.test(c)) && cells.filter((c) => c.includes('erkannt')).length > cells.length / 2, info);
check('Profil vollständig kalibriert', /vollständig kalibriert/.test(await page.textContent('#layoutInfo')), (await page.textContent('#layoutInfo')).slice(0, 100));
await page.screenshot({ path: join(DIR, 'schritt7.png'), fullPage: true });
const prog = await page.evaluate(() => [document.getElementById('wizProgress').value, document.getElementById('wizProgressTxt').textContent]);
check('Fortschritt 8 von 8', prog[0] === 8, prog[1]);
// Auswertung mit dem grafisch erstellten Profil
await page.click('#bAnalyze');
await page.waitForFunction(() => /Hände:/.test(document.getElementById('anaInfo').textContent), null, { timeout: 60000 });
check('Auswertung mit dem grafisch kalibrierten Profil läuft', true, await page.textContent('#anaInfo'));
check('keine Skriptfehler', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
const pass = results.filter((r) => r.ok).length;
console.log(`${pass}/${results.length} bestanden`);
process.exit(pass === results.length ? 0 : 1);
