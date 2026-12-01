// Migrationen des Speicherformats. Jede Migration: { from, to, description, up(backend) }.
// Vor jeder Migration übergibt OpponentMemory.open eine vollständige Rohdatensicherung an den Rückruf onBeforeMigration
// (die Browser-App hält sie zum Herunterladen bereit; Node-Werkzeuge speichern sie als Datei).
//
// Version 1 ist das erste veröffentlichte Format; Migrationen kommen hinzu, sobald sich das Format ändert.
// Version 0 = Speicher mit Händen, aber ohne Versionskennung (z. B. von Hand befüllt): wird als 1 übernommen,
// danach erfolgt eine Neuberechnung der Profile aus den Rohdaten.

import { canonical, sha256 } from '../core/hash.js';
import { playerIdFor } from '../data/identity.js';
import { dedupKeys, indexKeysOf } from './dedup.js';

export const MIGRATIONS = [
  {
    from: 0, to: 1,
    description: 'Unversionierter Speicher: Profile aus Rohdaten neu berechnen',
    async up(backend) {
      // Profile sind abgeleitet; sie werden verworfen und beim nächsten rebuild() neu erzeugt.
      for (const p of await backend.allProfiles()) await backend.deleteProfile(p.key);
      await backend.setMeta('needsRebuild', true);
    },
  },
  {
    from: 1, to: 2,
    description: 'PAI 0.3.0: Profilformat 2 (Relevanz-Sicht nach Pausen, Abschnitte) – Profile aus Rohdaten neu berechnen; Rohdaten bleiben unverändert',
    async up(backend) {
      await backend.setMeta('needsRebuild', true);
    },
  },
  {
    from: 2, to: 3,
    description: 'PAI 0.4.0: keine Relevanz-Sicht für Verhältnis-Kennzahlen (af), keine NaN-Werte in Profilen – Profile aus Rohdaten neu berechnen; Rohdaten bleiben unverändert',
    async up(backend) {
      await backend.setMeta('needsRebuild', true);
    },
  },
  {
    from: 3, to: 4,
    description: 'PAI 0.6.0: stabile Spielerkennungen für namensbasierte Quellen (Handprotokoll, Bildauswertung), Dublettenindex für alle Hände, eigener Spieler nicht in den Populationswerten, keine zeitabhängige Auswertung ohne tatsächlichen Zeitpunkt – Profile neu berechnen; Bericht in meta migration4Report',
    async up(backend) {
      // Vor dieser Migration liegt immer eine geprüfte Sicherung vor (OpenOpponentMemory). Geändert werden nur Spielerkennungen in Händen
      // aus namensbasierten Quellen (bisher durch Ersetzen/Kürzen gebildet, Befund D2) und der Index; Anzeigenamen, Aktionen, Beträge,
      // Karten und Herkunft bleiben unverändert. Hypothesen umbenannter Spieler sind abgeleitet und werden verworfen (Bericht).
      const names = new Map(), kinds = {}, renamed = new Map();
      let n = 0, rewritten = 0, indexed = 0;
      for (const id of await backend.allHandIds()) {
        const r = await backend.getHand(id);
        let h; try { h = JSON.parse(r.json); } catch { continue; }
        n++;
        const ns = String(h.source && h.source.ns || ''), via = String(h.source && h.source.via || '');
        const k = h.source && h.source.time && h.source.time.kind || (via.startsWith('bildauswertung') ? 'recording-relative' : via === 'handprotokoll' ? 'sequence' : 'absolute');
        kinds[k] = (kinds[k] || 0) + 1;
        let changed = false;
        for (const st of h.seats || []) {
          const key = `${ns}/${st.player}`;
          if (!names.has(key)) names.set(key, new Set()); names.get(key).add(st.name);
          if ((via === 'handprotokoll' || via.startsWith('bildauswertung')) && !String(st.player).startsWith('deleted-') && st.name) {
            const nid = playerIdFor(st.name);
            if (nid !== st.player) { renamed.set(key, `${ns}/${nid}`); st.player = nid; changed = true; }
          }
        }
        const players = [...(h.seats || []).filter((x) => !String(x.player).startsWith('deleted-')).map((x) => `${ns}/${x.player}`), ...indexKeysOf(await dedupKeys(h))];
        const { file, importedAt, app, ...src } = h.source || {};
        const hash = changed ? await sha256(canonical({ ...h, source: src })) : r.hash;
        await backend.replaceHand({ id, ts: h.ts, hash, json: changed ? canonical(h) : r.json, players });
        if (changed) rewritten++; indexed++;
      }
      let hypotheses = 0;
      for (const oldKey of renamed.keys()) for (const x of await backend.hypothesesOf(oldKey)) { await backend.deleteHypothesis(x.id); hypotheses++; }
      const collisions = [...names].filter(([, v]) => v.size > 1).map(([key, v]) => ({ key, names: [...v].slice(0, 10) }));
      await backend.setMeta('migration4Report', { at: new Date().toISOString(), hands: n, indexed, rewrittenHands: rewritten, renamedKeys: renamed.size, renamedExamples: [...renamed].slice(0, 20), hypothesesDropped: hypotheses, timeKinds: kinds, nameCollisions: collisions.slice(0, 500), nameCollisionCount: collisions.length });
      await backend.setMeta('needsRebuild', true);
    },
  },
];
