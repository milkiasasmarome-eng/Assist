// Arbeitspaket 9 (0.4.0) – Langläufer: Konsistenz nach echten Prozessabbrüchen (SIGKILL) und Langzeitstabilität.
//
// Ein Kindprozess schreibt in eine SQLite-Datei (großer Import, Import einer JSON-Lines-Datei, gezielte Löschung,
// Layout-Migration einer mit PAI 0.2.0 angelegten Datei, Wiederherstellung einer Sicherung) und wird mitten darin mit SIGKILL
// beendet – entweder durch den Elternprozess nach einer zufälligen Wartezeit (Zeitpunkt seedbar, tatsächlich lastabhängig) oder
// an einer genau bestimmten Stelle durch sich selbst (process.kill(pid, 'SIGKILL'); für die Datei gleichwertig mit kill -9).
// Danach prüft der Elternprozess die Datei: quick_check, Öffnen (Wiederanlauf), verify() vollständig (Prüfsummen, Profile,
// Index, Populationswerte, verwaiste Datensätze), keine Teil-Lieferung (gespeicherte Hände = vollständige Lieferungen), und
// setzt die unterbrochene Arbeit fort; das Endergebnis muss mit einem Lauf ohne Abbruch übereinstimmen (Prüfsummen über
// Rohdaten und Profile).
// Zusätzlich: Langzeitstabilität (viele Sitzungen mit Öffnen/Schließen, Löschungen, Stichproben; Arbeitsspeicher nach GC,
// Dateideskriptoren, Dateiwachstum; Endstand = Referenz).
//
// Aufruf: node tools/db-crash-test.js [ausgabe=tests/results/v04/db/crash-test.json] [--quick] [--only=import,ingest,…]
//         (intern: node tools/db-crash-test.js --child '<json>')
import { mkdtempSync, rmSync, writeFileSync, readFileSync, copyFileSync, existsSync, readdirSync, statSync, writeSync } from 'node:fs';
import { tmpdir, loadavg, cpus } from 'node:os';
import { join } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { OpponentMemory } from '../src/memory/memory.js';
import { SqliteBackend } from '../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../src/memory/backends/memory.js';
import { importHistory } from '../src/memory/import-history.js';
import { generate } from '../src/sim/generate.js';
import { publicView } from '../src/data/hand.js';
import { handsToJsonl } from '../src/data/jsonl.js';
import { canonical, sha256 } from '../src/core/hash.js';
import { Rng } from '../src/core/rng.js';

const SELF = new URL(import.meta.url).pathname;
const out = (s) => writeSync(1, `${s}\n`);


// ---------------------------------------------------------------------------------------------------------------
// Kindprozess
// ---------------------------------------------------------------------------------------------------------------
async function child(a) {
  const kill = (why) => { out(`KILL ${why}`); process.kill(process.pid, 'SIGKILL'); };
  const hook = a.hook || {};
  if (a.mode === 'migrate') {
    // Markierungen der Migrationsphasen (Sicherung, Umbau, COMMIT, VACUUM) für zeitgesteuerte Abbrüche
    const bf = SqliteBackend.prototype._backupFile;
    SqliteBackend.prototype._backupFile = function (tag) { out(`BK0 ${tag}`); const r = bf.call(this, tag); out(`BK1 ${tag}`); return r; };
    const ex = DatabaseSync.prototype.exec;
    DatabaseSync.prototype.exec = function (sql) {
      const s = String(sql).trim();
      if (s === 'COMMIT' && hook.point === 'mig-precommit') kill('mig-precommit');
      if (s.startsWith('ALTER TABLE hands RENAME')) out('COPY');
      if (s.startsWith('VACUUM;')) out('VAC');
      const r = ex.call(this, sql);
      if (s === 'COMMIT') out('COMMITTED');
      return r;
    };
  }
  const b = new SqliteBackend(a.file);
  const m = await OpponentMemory.open(b, { onBeforeMigration: () => {} });
  out('OPEN');
  let k = -1, calls = 0;
  const wrap = (name, after) => { const f = b[name].bind(b); b[name] = async (...x) => { const r = await f(...x); after(...x); return r; }; };
  const ex = b.db.exec.bind(b.db);
  b.db.exec = (sql) => {
    const pre = { precommit: true, 'del-precommit': true }[hook.point];
    if (sql === 'COMMIT' && pre && (hook.k === undefined || hook.k === k)) kill(hook.point);
    if (sql === 'VACUUM') out('VAC');
    const r = ex(sql);
    if (sql === 'COMMIT' && { postcommit: true, 'del-postcommit': true }[hook.point] && (hook.k === undefined || hook.k === k)) kill(hook.point);
    return r;
  };
  if (hook.point === 'start') wrap('setMeta', (key, v) => { if (k === hook.k && key === 'needsRebuild' && v === true) kill('start'); });
  if (hook.point === 'hands') wrap('putHands', () => { if (k === hook.k) kill('hands'); });
  if (hook.point === 'profiles') wrap('putProfiles', () => { if (k === hook.k) kill('profiles'); });
  if (hook.point === 'del-pending') wrap('setMeta', (key, v) => { if (key === 'pendingDelete' && v) kill('del-pending'); });
  if (hook.point === 'del-mid') for (const n of ['replaceHand', 'deleteHand']) wrap(n, () => { if (++calls === hook.n) kill('del-mid'); });
  if (hook.point === 'del-forget') wrap('forgetPlayer', () => kill('del-forget'));
  if (a.mode === 'ingest') {
    const hands = readFileSync(a.hands, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    for (k = 0; k * a.delivery < hands.length; k++) {
      out(`B ${k}`);
      await m.ingest(hands.slice(k * a.delivery, (k + 1) * a.delivery));
      out(`D ${k}`);
    }
  } else if (a.mode === 'import') {
    const text = readFileSync(a.jsonl);
    out('B');
    await importHistory(m, text, { authorized: true, now: a.now, file: 'absturz.jsonl', purpose: 'Absturztest' });
    out('D');
  } else if (a.mode === 'delete') {
    out('B');
    await m.deletePlayer(a.key, { mode: a.delMode });
    out('D');
  } else if (a.mode === 'restore') {
    const j = JSON.parse(readFileSync(a.backup, 'utf8'));
    out('B');
    await m.importBackup(j);
    out('D');
  }
  await m.close();
  out('END');
}

// ---------------------------------------------------------------------------------------------------------------
// Elternprozess
// ---------------------------------------------------------------------------------------------------------------
function runChild(args, killer) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const p = spawn(process.execPath, ['--no-warnings', SELF, '--child', JSON.stringify(args)], { stdio: ['ignore', 'pipe', 'pipe'] });
    const markers = [];
    let buf = '', err = '', killedAt = null, timer = null;
    const doKill = (why) => { if (killedAt === null && p.exitCode === null) { killedAt = { ms: Math.round(performance.now() - t0), why, afterMarker: markers.at(-1)?.m ?? null }; p.kill('SIGKILL'); } };
    p.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const m = buf.slice(0, i); buf = buf.slice(i + 1);
        markers.push({ m, ms: Math.round(performance.now() - t0) });
        if (killer && killer.onMarker) { const delay = killer.onMarker(m); if (delay !== undefined && delay !== null && !timer) timer = setTimeout(() => doKill(`${killer.label} (${delay} ms nach „${m}“)`), delay); }
      }
    });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code, signal) => { if (timer) clearTimeout(timer); resolve({ code, signal, markers, killedAt, ms: Math.round(performance.now() - t0), stderr: err.slice(-2000) }); });
  });
}

const dbBytesHave = (f, s) => [f, `${f}-wal`].some((x) => existsSync(x) && readFileSync(x).includes(Buffer.from(s)));
async function digestRows(m) {
  const ids = await m.b.allHandIds();
  const rows = [];
  for (const id of ids) { const r = await m.b.getHand(id); rows.push([r.id, r.hash]); }
  const profs = (await m.b.allProfiles()).map((p) => canonical(p)).sort();
  return { hands: ids.length, raw: await sha256(canonical(rows)), profiles: await sha256(profs.join('\n')), population: await sha256(canonical((await m.b.getMeta('population')) || {})) };
}
function rawCheck(f) {
  const db = new DatabaseSync(f);
  try {
    const qc = db.prepare('PRAGMA quick_check').all().map((r) => Object.values(r)[0]);
    const layout1 = !!db.prepare("SELECT 1 AS x FROM pragma_table_info('hands') WHERE name = 'json'").get();
    const n = Number(db.prepare('SELECT COUNT(*) AS n FROM hands').get().n);
    return { quickCheck: qc.length === 1 && qc[0] === 'ok' ? 'ok' : qc.slice(0, 5), layout1, hands: n };
  } finally { db.close(); }
}
async function openAndVerify(f) {
  const m = await OpponentMemory.open(new SqliteBackend(f), { onBeforeMigration: () => {} });
  const v = await m.verify();
  const meta = { needsRebuild: (await m.b.getMeta('needsRebuild')) ?? null, pendingDelete: (await m.b.getMeta('pendingDelete')) ?? null };
  return { m, verify: { ok: v.ok, hands: v.hands, hashErrors: v.hashErrors.length, invalid: v.invalid.length, profileMismatches: v.profileMismatches.length, missingProfiles: v.missingProfiles.length, indexErrors: v.indexErrors.length, populationMismatch: v.populationMismatch, storage: v.storage }, meta };
}

async function parent() {
  const args = process.argv.slice(2);
  const outFile = args.find((x) => !x.startsWith('--')) || 'tests/results/v04/db/crash-test.json';
  const quick = args.includes('--quick');
  const only = (args.find((x) => x.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
  const want = (s) => !only.length || only.includes(s);
  const git = (a) => { try { return execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
  const rng = new Rng('db-crash-0.4.0');
  const dir = mkdtempSync(join(tmpdir(), 'pai-crash-'));
  const res = { tool: 'tools/db-crash-test.js', date: new Date().toISOString(), node: process.version, quick,
    code: { commit: git(['rev-parse', '--short', 'HEAD']), uncommittedChanges: !!git(['status', '--porcelain', '--', 'src', 'tools']) },
    machine: { cpus: cpus().length }, load: { start: loadavg().map((x) => +x.toFixed(2)) }, scenarios: {} };
  const save = () => writeFileSync(outFile, JSON.stringify(res, null, 1));
  const t0 = performance.now(), c0 = process.cpuUsage();
  try {
    // Gemeinsame Daten: Grundbestand und große Lieferung (Simulation, 300 Spieler, darunter ein Spieler mit erkennbarem Klarnamen)
    const TYPES = ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'];
    const players = [...Array(300)].map((_, i) => ({ id: i === 7 ? 'Klarname4711' : `C${i}`, type: TYPES[i % 6] }));
    const P = quick ? 600 : 1500, D = quick ? 2000 : 6000, DEL = quick ? 1000 : 2000; // Umfang klein gehalten (Rechenzeit), Abbruchstellen vollständig
    const all = generate({ seed: 'crash-0.4.0', players, hands: P + D, sessionHands: 25, rotate: true }).hands.map(publicView);
    const baseHands = all.slice(0, P), newHands = all.slice(P);
    const base = join(dir, 'base.db');
    { const m = await OpponentMemory.open(new SqliteBackend(base)); await m.ingest(baseHands); await m.close(); }
    const handsFile = join(dir, 'neu.jsonl');
    writeFileSync(handsFile, newHands.map((h) => JSON.stringify(h)).join('\n'));
    const fresh = (name) => { const f = join(dir, `${name}.db`); for (const x of readdirSync(dir)) if (x.startsWith(`${name}.db`)) rmSync(join(dir, x), { force: true }); copyFileSync(base, f); return f; };
    res.data = { players: players.length, baseHands: P, importHands: D, delivery: DEL };

    // Referenz ohne Abbruch (Lieferungen à DEL)
    const refFile = fresh('ref');
    let ref;
    if (want('ingest')) { const m = await OpponentMemory.open(new SqliteBackend(refFile)); for (let i = 0; i < D; i += DEL) await m.ingest(newHands.slice(i, i + DEL)); ref = await digestRows(m); await m.close(); }
    const baseIds = new Set(baseHands.map((h) => h.id));
    const deliveryIds = []; for (let i = 0; i < D; i += DEL) deliveryIds.push(newHands.slice(i, i + DEL).map((h) => h.id));

    // ---- Szenario 1: großer Import in Lieferungen, Abbruch an festen Stellen und zu zufälligen Zeitpunkten ----
    if (want('ingest')) {
      const trials = [];
      const nDel = deliveryIds.length;
      const points = ['start', 'hands', 'profiles', 'precommit', 'postcommit'];
      const plan = [...points.map((p) => ({ hook: { point: p, k: 1 + rng.int(Math.max(1, nDel - 2)) } }))];
      let avgDelivery = null;
      for (let i = 0; i < (quick ? 1 : 3); i++) plan.push({ random: true });
      for (const t of plan) {
        const f = fresh('ingest');
        const killer = t.random ? { label: 'zufällig', onMarker: (mk) => { if (!mk.startsWith('B ')) return null; const kk = Number(mk.slice(2)); if (t.k === undefined) t.k = rng.int(nDel - 1); /* nicht die letzte Lieferung */ if (kk !== t.k) return null; t.frac = +rng.float().toFixed(3); return Math.round(t.frac * (avgDelivery ?? 1500)); } } : null;
        const r = await runChild({ mode: 'ingest', file: f, hands: handsFile, delivery: DEL, hook: t.hook }, killer);
        const ds = r.markers.filter((x) => x.m.startsWith('D ')).map((x) => x.ms), bs = r.markers.filter((x) => x.m.startsWith('B ')).map((x) => x.ms);
        if (ds.length) { const per = ds.map((d, j) => d - bs[j]); avgDelivery = Math.round(per.reduce((a, b) => a + b, 0) / per.length); }
        const dSeen = ds.length;
        const raw = rawCheck(f);
        const { m, verify, meta } = await openAndVerify(f);
        const ids = new Set(await m.b.allHandIds());
        let committed = null;
        for (const c of [dSeen, dSeen + 1]) {
          if (c > nDel) continue;
          const exp = new Set([...baseIds, ...deliveryIds.slice(0, c).flat()]);
          if (exp.size === ids.size && [...exp].every((x) => ids.has(x))) committed = c;
        }
        const expectC = t.hook ? (['postcommit'].includes(t.hook.point) ? t.hook.k + 1 : t.hook.k) : null;
        // fortsetzen: alle Lieferungen erneut (bereits gespeicherte sind Dubletten)
        let dup = 0, added = 0;
        for (let i = 0; i < D; i += DEL) { const x = await m.ingest(newHands.slice(i, i + DEL)); dup += x.duplicates; added += x.added; }
        const fin = await digestRows(m);
        const v2 = await m.verify();
        await m.close();
        const trial = { kill: t.hook ? { point: t.hook.point, delivery: t.hook.k } : { random: true, delivery: t.k ?? null, fractionOfDelivery: t.frac ?? null, ...r.killedAt },
          signal: r.signal, childMs: r.ms, markersSeen: r.markers.length, deliveriesReported: dSeen, rawAfterKill: raw, openMeta: meta, verifyAfterKill: verify,
          committedDeliveries: committed, expectedCommitted: expectC, noPartialDelivery: committed !== null,
          resume: { duplicates: dup, added, finalEqualsReference: canonical(fin) === canonical(ref), verifyOk: v2.ok } };
        trial.passed = r.signal === 'SIGKILL' && raw.quickCheck === 'ok' && verify.ok && meta.needsRebuild === false && trial.noPartialDelivery && (expectC === null || committed === expectC)
          && dup === committed * DEL && added === D - committed * DEL && trial.resume.finalEqualsReference && v2.ok;
        if (r.signal !== 'SIGKILL') trial.stderr = r.stderr;
        trials.push(trial); res.scenarios.ingest = { description: `Grundbestand ${P} Hände, Import von ${D} Händen in Lieferungen à ${DEL} (je Lieferung ein Schreibabschnitt); Abbruch an 5 festen Stellen und zu zufälligen Zeitpunkten innerhalb einer zufälligen Lieferung`, trials }; save();
        process.stderr.write(`ingest ${trials.length}/${plan.length}: ${trial.passed ? 'ok' : 'FEHLER'} ${JSON.stringify(trial.kill)}\n`);
      }
    }

    // ---- Szenario 2: Import einer großen JSON-Lines-Datei (intern Teile à 5.000 Hände), zeitgesteuerter Abbruch ----
    if (want('import')) {
      const trials = [];
      const NOW = Date.UTC(2026, 10, 27);
      const jsonl = join(dir, 'gross.jsonl');
      writeFileSync(jsonl, handsToJsonl(newHands, { created: new Date(NOW).toISOString() }));
      // Referenz: dieselbe Datei ohne Abbruch
      const rf = fresh('impref');
      let iref, sorted;
      { const m = await OpponentMemory.open(new SqliteBackend(rf)); const rep = await importHistory(m, readFileSync(jsonl), { authorized: true, now: NOW, file: 'absturz.jsonl', purpose: 'Absturztest' }); if (rep.added !== D) throw new Error(`Referenzimport: ${rep.added}`); iref = await digestRows(m); sorted = (await m.b.allHandIds()).filter((x) => !baseIds.has(x)); await m.close(); }
      let dur = null;
      for (let i = 0; i < (quick ? 2 : 4); i++) {
        const f = fresh('import');
        const frac = +(0.05 + 0.9 * rng.float()).toFixed(3);
        const r = await runChild({ mode: 'import', file: f, jsonl, now: NOW }, { label: 'zufällig', onMarker: (mk) => (mk === 'B' ? Math.round(frac * (dur ?? 20000)) : null) });
        const bm = r.markers.find((x) => x.m === 'B'), dm = r.markers.find((x) => x.m === 'D');
        if (bm && dm) dur = dm.ms - bm.ms;
        const raw = rawCheck(f);
        const { m, verify, meta } = await openAndVerify(f);
        const ids = (await m.b.allHandIds()).filter((x) => !baseIds.has(x));
        const idset = new Set(ids);
        const c = ids.length;
        const prefix = (c === D || c % 5000 === 0) && sorted.slice(0, c).every((x) => idset.has(x));
        const rep = await importHistory(m, readFileSync(jsonl), { authorized: true, now: NOW, file: 'absturz.jsonl', purpose: 'Absturztest' });
        const fin = await digestRows(m);
        const v2 = await m.verify();
        const log = (await m.b.getLog(1000)).filter((x) => x.kind === 'import');
        await m.close();
        const trial = { kill: { fractionOfEstimatedDuration: frac, ...r.killedAt }, signal: r.signal, finishedBeforeKill: !!dm, rawAfterKill: raw, openMeta: meta, verifyAfterKill: verify,
          storedNewHands: c, wholeParts: prefix, resume: { added: rep.added, duplicates: rep.duplicates, finalEqualsReference: canonical(fin) === canonical(iref), verifyOk: v2.ok, importLogEntries: log.length } };
        trial.passed = (r.signal === 'SIGKILL' || !!dm) && raw.quickCheck === 'ok' && verify.ok && meta.needsRebuild === false && prefix && rep.added === D - c && rep.duplicates === c && trial.resume.finalEqualsReference && v2.ok;
        trials.push(trial); res.scenarios.import = { description: `importHistory einer JSON-Lines-Datei mit ${D} Händen (intern Schreibabschnitte à 5.000 Hände in Reihenfolge Zeit/ID) in einen Bestand von ${P} Händen; SIGKILL nach zufälligem Anteil der geschätzten Dauer; danach erneuter Import derselben Datei`, trials }; save();
        process.stderr.write(`import ${trials.length}: ${trial.passed ? 'ok' : 'FEHLER'} ${c} Hände gespeichert\n`);
      }
    }

    // ---- Szenario 3: gezielte Löschung, Abbruch an festen Stellen und während VACUUM ----
    if (want('delete')) {
      const trials = [];
      const KEY = 'sim/Klarname4711';
      const nHands = baseHands.filter((h) => h.seats.some((s) => s.player === 'Klarname4711')).length;
      const plan = [];
      for (const mode of ['pseudonymize', 'remove-hands']) for (const p of ['del-pending', 'del-mid', 'del-forget', 'del-precommit', 'del-postcommit', 'del-vacuum']) plan.push({ mode, point: p });
      for (const t of (quick ? plan.filter((_, i) => i % 3 === 0) : plan)) {
        const f = fresh('delete');
        const delay = t.point === 'del-vacuum' ? rng.int(120) : null;
        const killer = t.point === 'del-vacuum' ? { label: 'während VACUUM', onMarker: (mk) => (mk === 'VAC' ? delay : null) } : null;
        const r = await runChild({ mode: 'delete', file: f, key: KEY, delMode: t.mode, hook: t.point === 'del-vacuum' ? {} : { point: t.point, n: Math.floor(nHands / 2) } }, killer);
        const raw = rawCheck(f);
        const { m, verify, meta } = await openAndVerify(f);
        const prof = await m.b.getProfile(KEY), idx = (await m.b.handIdsOf(KEY)).length;
        let inRaw = 0;
        for (const id of await m.b.allHandIds()) if ((await m.b.getHand(id)).json.includes('"Klarname4711"')) inRaw++;
        const inPlayers = !!m.b.db.prepare('SELECT 1 AS x FROM players WHERE key = ?').get(KEY);
        const count = await m.b.countHands();
        const deleted = !prof && idx === 0 && inRaw === 0 && !inPlayers && count === (t.mode === 'remove-hands' ? P - nHands : P);
        const untouched = !!prof && prof.hands === nHands && idx === nHands && inRaw === nHands && inPlayers && count === P;
        await m.close();
        // physisch: nach Schließen (Checkpoint) darf der Klarname bei abgeschlossener Löschung nicht mehr in der Datei stehen
        const physAfterReopen = dbBytesHave(f, 'Klarname4711');
        let repeated = null;
        if (untouched) { // Löschung war atomar zurückgerollt ⇒ erneut ausführen
          const m2 = await OpponentMemory.open(new SqliteBackend(f));
          const x = await m2.deletePlayer(KEY, { mode: t.mode });
          const v = await m2.verify(); await m2.close();
          repeated = { compacted: x.compacted, verifyOk: v.ok, nameInFile: dbBytesHave(f, 'Klarname4711') };
        }
        const pre = ['del-pending', 'del-mid', 'del-forget', 'del-precommit'].includes(t.point);
        const trial = { mode: t.mode, kill: { point: t.point, ...(delay !== null ? { delayMs: delay } : {}), ...r.killedAt }, signal: r.signal, finishedBeforeKill: r.markers.some((x) => x.m === 'D'),
          rawAfterKill: raw, openMeta: meta, verifyAfterKill: verify, state: deleted ? 'vollständig gelöscht' : untouched ? 'unverändert (zurückgerollt)' : 'TEILZUSTAND',
          expected: pre ? 'unverändert (zurückgerollt)' : 'vollständig gelöscht', nameInFileAfterReopenClose: physAfterReopen, repeated };
        trial.passed = (r.signal === 'SIGKILL' || trial.finishedBeforeKill) && raw.quickCheck === 'ok' && verify.ok && meta.pendingDelete === null && (deleted || untouched)
          && (t.point === 'del-vacuum' ? deleted : trial.state === trial.expected) && (deleted ? !physAfterReopen : repeated && repeated.verifyOk && repeated.compacted && !repeated.nameInFile);
        trials.push(trial); res.scenarios.delete = { description: `deletePlayer eines Spielers mit ${nHands} Händen (Bestand ${P} Hände) in beiden Modi; SIGKILL nach Vermerk des Auftrags, nach der Hälfte der Rohdaten, nach dem Entfernen aus der Spieler-Tabelle, vor und nach COMMIT, während VACUUM`, trials }; save();
        process.stderr.write(`delete ${trials.length}: ${trial.passed ? 'ok' : 'FEHLER'} ${t.mode} ${t.point} ${trial.state} Klarname in Datei: ${physAfterReopen}\n`);
      }
    }

    // ---- Szenario 4: Layout-Migration einer mit PAI 0.2.0 angelegten Datei ----
    const root020 = process.env.PAI_020_ROOT || '/home/claude/pai-0.2.0';
    if (want('migrate') && existsSync(join(root020, 'src/memory/memory.js'))) {
      const trials = [];
      const old = await import(join(root020, 'src/memory/memory.js'));
      const oldSql = await import(join(root020, 'src/memory/backends/sqlite.js'));
      const N1 = quick ? 1500 : 4000;
      const oldBase = join(dir, 'old.db');
      { const m = await old.OpponentMemory.open(new oldSql.SqliteBackend(oldBase)); await m.ingest(all.slice(0, N1)); await m.close(); }
      const odb = new DatabaseSync(oldBase, { readOnly: true });
      const origRows = odb.prepare('SELECT id, hash FROM hands ORDER BY ts, id').all().map((r) => [r.id, r.hash]);
      odb.close();
      const origDigest = await sha256(canonical(origRows));
      const phases = ['BK0', 'BK1', 'COPY', 'mig-precommit', 'VAC', 'BK0', 'COPY', 'VAC'];
      let est = {};
      for (const ph of (quick ? phases.slice(0, 3) : phases)) {
        const f = join(dir, 'mig.db');
        for (const x of readdirSync(dir)) if (x.startsWith('mig.db')) rmSync(join(dir, x), { force: true });
        copyFileSync(oldBase, f);
        const delay = ph === 'mig-precommit' ? null : rng.int(Math.max(20, est[ph] ?? 400));
        const r = await runChild({ mode: 'migrate', file: f, hook: ph === 'mig-precommit' ? { point: ph } : {} }, ph === 'mig-precommit' ? null : { label: `Phase ${ph}`, onMarker: (mk) => (mk.startsWith(ph) ? delay : null) });
        const at = (name) => r.markers.find((x) => x.m.startsWith(name))?.ms;
        if (at('BK0') !== undefined && at('BK1') !== undefined) est.BK0 = at('BK1') - at('BK0');
        if (at('COPY') !== undefined && at('COMMITTED') !== undefined) est.COPY = at('COMMITTED') - at('COPY');
        if (at('VAC') !== undefined && at('OPEN') !== undefined) est.VAC = at('OPEN') - at('VAC');
        const raw = rawCheck(f);
        // Sicherungsdateien direkt nach dem Abbruch: jede .bak vollständig (Layout 1, alle Hände, gleiche Prüfsummen)
        const baks = readdirSync(dir).filter((x) => x.startsWith('mig.db.') && x.endsWith('.bak'));
        const tmps = readdirSync(dir).filter((x) => x.startsWith('mig.db.') && x.endsWith('.tmp'));
        const bakOk = [];
        for (const x of baks) {
          const bdb = new DatabaseSync(join(dir, x), { readOnly: true });
          const rows = bdb.prepare('SELECT id, hash FROM hands ORDER BY ts, id').all().map((q) => [q.id, q.hash]);
          bakOk.push((await sha256(canonical(rows))) === origDigest && bdb.prepare('PRAGMA quick_check').get().quick_check === 'ok');
          bdb.close();
        }
        const { m, verify } = await openAndVerify(f);
        const rows = []; for (const id of await m.b.allHandIds()) rows.push([id, (await m.b.getHand(id)).hash]);
        const same = (await sha256(canonical(rows))) === origDigest;
        const sv = await m.b.getMeta('storeVersion');
        const baksAfter = m.b.backupFiles().filter((x) => x.endsWith('.bak')).length;
        await m.close();
        const trial = { killDuring: ph, delayMs: delay, ...r.killedAt ? { killedAt: r.killedAt } : {}, signal: r.signal, finishedBeforeKill: r.markers.some((x) => x.m === 'OPEN'),
          rawAfterKill: raw, backupsAfterKill: { complete: bakOk.filter(Boolean).length, incomplete: bakOk.filter((x) => !x).length, tmpLeftovers: tmps.length },
          verifyAfterReopen: verify, rawDataUnchanged: same, storeVersion: sv, backupsAfterReopen: baksAfter };
        trial.passed = (r.signal === 'SIGKILL' || trial.finishedBeforeKill) && raw.quickCheck === 'ok' && raw.hands === N1 && bakOk.every(Boolean) && verify.ok && same && sv === 2 && baksAfter >= 1;
        trials.push(trial); res.scenarios.migrate = { description: `Datei mit ${N1} Händen, angelegt mit dem Code von PAI 0.2.0 (Layout 1, Speicherformat 1); Öffnen mit dem aktuellen Code (Sicherung, Umbau, VACUUM), SIGKILL in jeder Phase`, trials }; save();
        process.stderr.write(`migrate ${trials.length}: ${trial.passed ? 'ok' : 'FEHLER'} ${ph} Layout1=${raw.layout1}\n`);
      }
    } else if (want('migrate')) res.scenarios.migrate = { skipped: `Code von PAI 0.2.0 nicht gefunden (${root020}); Szenario offen` };

    // ---- Szenario 5: Wiederherstellung einer Sicherung in einen leeren Speicher ----
    if (want('restore')) {
      const trials = [];
      const bm = await OpponentMemory.open(new SqliteBackend(base));
      const backup = await bm.exportBackup();
      const baseDigest = await digestRows(bm);
      await bm.close();
      const bfile = join(dir, 'sicherung.json');
      writeFileSync(bfile, JSON.stringify(backup));
      let dur = null;
      for (let i = 0; i < (quick ? 1 : 3); i++) {
        const f = join(dir, 'restore.db');
        for (const x of readdirSync(dir)) if (x.startsWith('restore.db')) rmSync(join(dir, x), { force: true });
        const frac = +(0.1 + 0.85 * rng.float()).toFixed(3);
        const r = await runChild({ mode: 'restore', file: f, backup: bfile }, { label: 'zufällig', onMarker: (mk) => (mk === 'B' ? Math.round(frac * (dur ?? 8000)) : null) });
        const b0 = r.markers.find((x) => x.m === 'B'), d0 = r.markers.find((x) => x.m === 'D');
        if (b0 && d0) dur = d0.ms - b0.ms;
        const raw = existsSync(f) ? rawCheck(f) : null;
        const { m, verify } = await openAndVerify(f);
        const n = await m.b.countHands();
        let again = null;
        if (n === 0) { const x = await m.importBackup(JSON.parse(readFileSync(bfile, 'utf8'))); again = x.hands; }
        const fin = await digestRows(m);
        await m.close();
        const trial = { kill: { fraction: frac, ...r.killedAt }, signal: r.signal, finishedBeforeKill: !!d0, rawAfterKill: raw, handsAfterKill: n, verifyAfterKill: verify, restoredAgain: again, finalEqualsSource: canonical(fin) === canonical(baseDigest) };
        trial.passed = (r.signal === 'SIGKILL' || !!d0) && (!raw || raw.quickCheck === 'ok') && verify.ok && (n === 0 || n === P) && trial.finalEqualsSource;
        trials.push(trial); res.scenarios.restore = { description: `importBackup einer Sicherung mit ${P} Händen in eine leere Datei (ein Schreibabschnitt); SIGKILL nach zufälligem Anteil der geschätzten Dauer`, trials }; save();
        process.stderr.write(`restore ${trials.length}: ${trial.passed ? 'ok' : 'FEHLER'} n=${n}\n`);
      }
    }

    // ---- Szenario 6: Langzeitstabilität ----
    if (want('longterm')) {
      setFlagsFromString('--expose-gc');
      const gc = runInNewContext('gc');
      const f = join(dir, 'lang.db');
      const S = quick ? 30 : 120, H = 40;
      const lp = [...Array(120)].map((_, i) => ({ id: `L${i}`, type: TYPES[i % 6] }));
      const lh = generate({ seed: 'lang-0.4.0', players: lp, hands: S * H, sessionHands: H, rotate: true, tableSize: 6 }).hands.map(publicView);
      const fds = () => readdirSync('/proc/self/fd').length;
      const fd0 = fds();
      const series = [];
      const deleted = [];
      const lt0 = performance.now();
      for (let s = 0; s < S; s++) {
        const m = await OpponentMemory.open(new SqliteBackend(f));
        await m.ingest(lh.slice(s * H, (s + 1) * H));
        for (const h of lh.slice(s * H, s * H + 3)) for (const st of h.seats) await m.profile(`sim/${st.player}`);
        await m.handsOf(`sim/${lp[s % lp.length].id}`);
        if (s % 30 === 29) { const k = `sim/${lp[(s * 7) % lp.length].id}`; await m.deletePlayer(k); deleted.push(k); }
        if (s % 15 === 14) {
          const vs = await m.verifySample({ every: 10 });
          await m.close(); gc(); gc();
          const u = process.memoryUsage();
          series.push({ session: s + 1, hands: (s + 1) * H, heapMB: +(u.heapUsed / 1048576).toFixed(1), rssMB: Math.round(u.rss / 1048576), fileMB: +((statSync(f).size + (existsSync(`${f}-wal`) ? statSync(`${f}-wal`).size : 0)) / 1048576).toFixed(2), fds: fds() - fd0, sampleOk: vs.ok });
          process.stderr.write(`Langzeit ${s + 1}/${S}: Heap ${series.at(-1).heapMB} MB, Datei ${series.at(-1).fileMB} MB\n`);
        } else await m.close();
      }
      const m = await OpponentMemory.open(new SqliteBackend(f));
      const v = await m.verify();
      const got = new Map((await m.b.allProfiles()).map((p) => [p.key, canonical(p)]));
      await m.close();
      // Referenz: dieselben Lieferungen und Löschungen ohne Schließen im Arbeitsspeicher-Speicher
      const r = await OpponentMemory.open(new MemoryBackend());
      for (let s = 0; s < S; s++) { await r.ingest(lh.slice(s * H, (s + 1) * H)); if (s % 30 === 29) await r.deletePlayer(`sim/${lp[(s * 7) % lp.length].id}`); }
      const want2 = new Map((await r.b.allProfiles()).map((p) => [p.key, canonical(p)]));
      const equal = got.size === want2.size && [...want2].every(([k, x]) => got.get(k) === x);
      // Wachstum: Datei je Hand in der zweiten Hälfte nicht größer als 1,5 × erste Hälfte; Heap ohne Aufwärtstrend über 10 %
      const half = Math.floor(series.length / 2);
      const g = (a, b) => (series[b].fileMB - series[a].fileMB) / (series[b].hands - series[a].hands);
      const growth = series.length >= 4 ? { firstHalfMBPerKHand: +(1000 * g(0, half)).toFixed(3), secondHalfMBPerKHand: +(1000 * g(half, series.length - 1)).toFixed(3) } : null;
      const heap = series.map((x) => x.heapMB);
      const heapTrend = heap.length >= 4 ? +((heap.slice(-2).reduce((a, b) => a + b, 0) / 2) / (heap.slice(1, 3).reduce((a, b) => a + b, 0) / 2)).toFixed(3) : null;
      res.scenarios.longterm = { description: `${S} Sitzungen à ${H} Hände (120 Spieler) mit Öffnen/Schließen je Sitzung, Profilabrufen, Handverlauf, Löschung alle 30 Sitzungen, Stichprobenprüfung und GC alle 15 Sitzungen`,
        seconds: +((performance.now() - lt0) / 1000).toFixed(1), series, deleted, verify: { ok: v.ok, storage: v.storage }, equalsReference: equal, growth, heapTrendLastToEarly: heapTrend, fdLeak: series.at(-1).fds,
        passed: v.ok && equal && series.every((x) => x.sampleOk && x.fds === 0) && (!growth || growth.secondHalfMBPerKHand <= 1.5 * growth.firstHalfMBPerKHand + 0.05) && (heapTrend === null || heapTrend <= 1.1) };
      save();
    }
  } catch (e) {
    res.error = String(e && e.stack || e);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const cu = process.cpuUsage(c0);
  res.seconds = +((performance.now() - t0) / 1000).toFixed(1);
  res.parentCpuSeconds = +((cu.user + cu.system) / 1e6).toFixed(1);
  res.load.end = loadavg().map((x) => +x.toFixed(2));
  const sc = Object.values(res.scenarios).filter((x) => !x.skipped);
  const trialsAll = sc.flatMap((x) => x.trials || []);
  res.summary = { trials: trialsAll.length, passed: trialsAll.filter((t) => t.passed).length, sigkill: trialsAll.filter((t) => t.signal === 'SIGKILL').length,
    longtermPassed: res.scenarios.longterm ? res.scenarios.longterm.passed : null, skipped: Object.entries(res.scenarios).filter(([, x]) => x.skipped).map(([k]) => k) };
  res.passed = !res.error && trialsAll.every((t) => t.passed) && (res.scenarios.longterm ? res.scenarios.longterm.passed : true);
  save();
  console.log(JSON.stringify(res.summary), res.passed ? 'BESTANDEN' : 'NICHT BESTANDEN', res.error || '');
  process.exit(res.passed ? 0 : 1);
}

// Einstieg am Dateiende (alle Hilfsfunktionen und Konstanten sind dann initialisiert)
if (process.argv[2] === '--child') await child(JSON.parse(process.argv[3]));
else await parent();
