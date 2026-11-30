// Migrationen des Speicherformats. Jede Migration: { from, to, description, up(backend) }.
// Vor jeder Migration übergibt OpponentMemory.open eine vollständige Rohdatensicherung an den Rückruf onBeforeMigration
// (die Browser-App hält sie zum Herunterladen bereit; Node-Werkzeuge speichern sie als Datei).
//
// Version 1 ist das erste veröffentlichte Format; Migrationen kommen hinzu, sobald sich das Format ändert.
// Version 0 = Speicher mit Händen, aber ohne Versionskennung (z. B. von Hand befüllt): wird als 1 übernommen,
// danach erfolgt eine Neuberechnung der Profile aus den Rohdaten.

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
    description: 'PAI 0.6.0: eigener Spieler nicht in den Populationswerten, keine zeitabhängige Auswertung ohne tatsächlichen Zeitpunkt, Dublettenindex – Profile und Index aus Rohdaten neu berechnen; Rohdaten bleiben unverändert; Bericht zu Altdaten (mögliche Namenskollisionen, Zeitart)',
    async up(backend) {
      // Bericht (nicht zerstörend): Spielerkennungen, hinter denen mehrere Anzeigenamen stehen (frühere Kürzung/Ersetzung), und
      // Hände ohne tatsächlichen Zeitpunkt. Nichts wird geändert oder zusammengeführt; der Bericht liegt in meta 'migration4Report'.
      const names = new Map(), kinds = {};
      let n = 0;
      const ids = await backend.allHandIds();
      for (const id of ids) {
        const r = await backend.getHand(id);
        let h; try { h = JSON.parse(r.json); } catch { continue; }
        n++;
        const ns = String(h.source && h.source.ns || ''), via = String(h.source && h.source.via || '');
        const k = h.source && h.source.time && h.source.time.kind || (via.startsWith('bildauswertung') ? 'recording-relative' : via === 'handprotokoll' ? 'sequence' : 'absolute');
        kinds[k] = (kinds[k] || 0) + 1;
        for (const s of h.seats || []) { const key = `${ns}/${s.player}`; if (!names.has(key)) names.set(key, new Set()); names.get(key).add(s.name); }
      }
      const collisions = [...names].filter(([, v]) => v.size > 1).map(([k, v]) => ({ key: k, names: [...v].slice(0, 10) }));
      await backend.setMeta('migration4Report', { at: new Date().toISOString(), hands: n, timeKinds: kinds, nameCollisions: collisions.slice(0, 500), nameCollisionCount: collisions.length });
      await backend.setMeta('needsRebuild', true);
    },
  },
];
