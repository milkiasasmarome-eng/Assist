"""Audit 0.3.0, AP 2: statistische Aussagekraft von R2c.

Liest die Rohwerte je Hand (BB je Hand, Tische nacheinander) und vergleicht die in 0.2.0 berichteten
Batch-Means-Intervalle (400 Blöcke à 250 Hände, Normalquantil) mit
  (a) Batch Means bei größeren Blöcken (Empfindlichkeit gegenüber Abhängigkeiten zwischen Händen),
  (b) Cluster-Intervall über die 10 Tische (t-Verteilung, 9 Freiheitsgrade),
  (c) Aufteilung nach Tischbesetzung (nur 2 verschiedene Gegnergruppen w*/x*),
  (d) Autokorrelation der Blockmittel innerhalb eines Tisches.
Aufruf: python3 tools/audit/r2c_stats.py tests/results/strategy/R2c-a.raw.json ... > tests/results/audit/r2c-stats.json
"""
import json, sys
import numpy as np
from scipy import stats

TABLES, HANDS = 10, 10000
raw = {}
for f in sys.argv[1:]:
    raw.update(json.load(open(f)))
pairs = [("pai-robust", "tag"), ("pai-robust", "pai-base"), ("pai-robust", "pai-adaptive"),
         ("pai-robust-ml", "pai-robust"), ("pai-robust", "pai-010"), ("pai-adaptive", "pai-base")]

def batch(d, block):
    m = d[: len(d) // block * block].reshape(-1, block).mean(1)
    se = m.std(ddof=1) / np.sqrt(len(m))
    z = stats.norm.ppf(0.975)
    return {"block": block, "blocks": int(len(m)), "mean": float(m.mean() * 100), "ci95": [float((m.mean() - z * se) * 100), float((m.mean() + z * se) * 100)]}

def cluster(d):
    t = d.reshape(TABLES, HANDS).mean(1) * 100
    se = t.std(ddof=1) / np.sqrt(TABLES)
    q = stats.t.ppf(0.975, TABLES - 1)
    return {"tables": [round(float(x), 2) for x in t], "mean": float(t.mean()), "ci95_t9": [float(t.mean() - q * se), float(t.mean() + q * se)],
            "sign_test_p": float(stats.binomtest(int((t > 0).sum()), TABLES, 0.5).pvalue)}

def acf1(d, block=250):
    out = []
    for t in d.reshape(TABLES, HANDS):
        m = t[: len(t) // block * block].reshape(-1, block).mean(1)
        m = m - m.mean()
        out.append(float((m[:-1] * m[1:]).sum() / (m * m).sum()))
    return {"mean_lag1": float(np.mean(out)), "per_table": [round(x, 3) for x in out]}

res = {"note": "Rohwerte aus R2c; Tische 0,2,4,6,8 = Besetzung w1–w5, 1,3,5,7,9 = x1–x5", "pairs": {}}
for a, b in pairs:
    if a not in raw or b not in raw:
        continue
    d = np.asarray(raw[a]) - np.asarray(raw[b])
    lineup = {k: float(d.reshape(TABLES, HANDS)[i::2].mean() * 100) for i, k in ((0, "w"), (1, "x"))}
    # Erste 1.000 Hände je Tisch (Strategiewechsel, Lernphase) gegen Rest
    phase = d.reshape(TABLES, HANDS)
    res["pairs"][f"{a} − {b}"] = {
        "reported_batch250": batch(d, 250), "batch1000": batch(d, 1000), "batch2500": batch(d, 2500),
        "cluster_tables": cluster(d), "by_lineup": lineup, "acf_blocks250": acf1(d),
        "first1000_vs_rest": [float(phase[:, :1000].mean() * 100), float(phase[:, 1000:].mean() * 100)],
    }
print(json.dumps(res, indent=1, ensure_ascii=False))
