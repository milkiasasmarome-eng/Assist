# Trennschärfe der Nichtunterlegenheit H1 (0.4.0, docs/STRATEGIE_VALIDIERUNG_0.4.md): nichtzentrale t-Verteilung über Tische,
# dazu Simulation der gemeinsamen Trennschärfe von H1 (Tische) und H1L (10 Besetzungsmittel). Aufruf: python3 tools/analysis/power-04.py
import numpy as np
from scipy import stats

def power(n, sd, delta, alpha, margin=10):
    se = sd / np.sqrt(n); ncp = (delta + margin) / se; tc = stats.t.ppf(1 - alpha, n - 1)
    return 1 - stats.nct.cdf(tc, n - 1, ncp)

print('Tische SD Δ  α=0,025  α=0,0125  halbe Breite 95 %')
for n in (50, 100):
    for sd in (22, 31, 42):
        for d in (0, -4):
            print(n, sd, d, f'{power(n, sd, d, 0.025) * 100:.1f}', f'{power(n, sd, d, 0.0125) * 100:.1f}', f'{stats.t.ppf(0.975, n - 1) * sd / np.sqrt(n):.1f}')
rng = np.random.default_rng(1)
for sd in (31, 42):
    for d in (0, -4):
        ok = 0; R = 20000
        for _ in range(R):
            x = rng.normal(d, sd, 100); t = (x.mean() + 10) / (x.std(ddof=1) / 10)
            L = x.reshape(10, 10).mean(axis=0); tl = (L.mean() + 10) / (L.std(ddof=1) / np.sqrt(10))
            ok += stats.t.sf(t, 99) <= 0.025 and stats.t.sf(tl, 9) <= 0.025
        print('H1 und H1L, 100 Tische', sd, d, f'{ok / R * 100:.1f}')
print('H2, 50 Tische, SD 74, Δ 92:', f'{(1 - stats.nct.cdf(stats.t.ppf(1 - 0.0125, 49), 49, 92 / (74 / np.sqrt(50)))) * 100:.3f}')
