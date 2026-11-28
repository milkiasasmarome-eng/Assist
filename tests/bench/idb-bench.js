import { IndexedDbBackend } from '../../src/memory/backends/indexeddb.js';
import { runBench } from './common.js';
const p = new URLSearchParams(location.search);
(async () => {
  try {
    const r = await runBench(new IndexedDbBackend('pai-bench'), { N: Number(p.get('n') || 20000) });
    const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    window.__result = { ...r, storageBytes: est ? est.usage : null };
  } catch (e) { window.__result = { error: String(e && e.stack || e) }; }
  document.getElementById('s').textContent = 'fertig';
})();
