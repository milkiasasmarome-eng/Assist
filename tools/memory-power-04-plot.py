#!/usr/bin/env python3
"""Teststärkekurven des Musters „limpt Premium-Hände“ (Gegnergedächtnis 0.4.0, Arbeitspaket 7).

Liest tests/results/v04/memory/power-04.json (erzeugt von tools/memory-power-04.js --zusammenfassen) und schreibt
docs/img/gedaechtnis-teststaerke-0.4.svg. Aufruf: python3 tools/memory-power-04-plot.py
Farben: ordinale Blau-Rampe für die geordneten Effekte (geprüft mit dem Palettenprüfer: monoton, Lichtabstand ≥ 0,06,
helles Ende 2,06:1), kategoriale Plätze 1–3 für die Typgruppen; Text in Textfarben, nie in Datenfarben.
"""
import json
import os
import sys

import matplotlib

matplotlib.use("svg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tests/results/v04/memory/power-04.json")
DST = os.path.join(ROOT, "docs/img/gedaechtnis-teststaerke-0.4.svg")

RAMP = ["#84b9f3", "#519ced", "#257de0", "#1b64be", "#0f4a96"]  # Effekt 0,15 → 0,85
CAT = ["#257de0", "#f47230", "#00b894"]
TEXT, TEXT2, GRID, SURFACE = "#191919", "#666666", "#e6e6e6", "#ffffff"

plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 9, "text.color": TEXT, "axes.labelcolor": TEXT2,
    "xtick.color": TEXT2, "ytick.color": TEXT2, "axes.edgecolor": GRID, "svg.fonttype": "none",
    "figure.facecolor": SURFACE, "axes.facecolor": SURFACE,
})


def de(x, d=0):
    return f"{x:,.{d}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def style(ax, title):
    ax.set_title(title, loc="left", fontsize=10, color=TEXT, pad=8)
    ax.grid(axis="y", color=GRID, linewidth=1, linestyle="-")
    ax.set_axisbelow(True)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    ax.set_ylim(-0.02, 1.02)
    ax.set_yticks([0, 0.25, 0.5, 0.75, 1])
    ax.set_yticklabels(["0 %", "25 %", "50 %", "75 %", "100 %"])
    ax.set_xscale("log")
    ax.set_xlim(800, 25000)
    ax.minorticks_off()
    ax.set_xlabel("Hände des Spielers (logarithmisch)")


def main():
    if not os.path.exists(SRC):
        sys.exit(f"fehlt: {SRC}")
    S = json.load(open(SRC, encoding="utf-8"))
    hands = S["settings"]["checkpoints"]
    fig, axes = plt.subplots(1, 3, figsize=(13.5, 5.6), sharey=True)
    for ax, policy, title in ((axes[0], "gewinner", "Teststärke „belastbar“ – nur Gewinner decken auf"),
                              (axes[1], "alle", "Teststärke „belastbar“ – alle Showdowns aufgedeckt")):
        style(ax, title)
        for i, cell in enumerate(S["grid"][policy]):
            if not cell.get("byHands"):
                continue
            ys = [c["power"]["rate"] for c in cell["byHands"]]
            lo = [c["power"]["rate"] - c["power"]["lo"] for c in cell["byHands"]]
            hi = [c["power"]["hi"] - c["power"]["rate"] for c in cell["byHands"]]
            pred = [c["predicted"] for c in cell["byHands"]]
            col = RAMP[i]
            ax.errorbar(hands, ys, yerr=[lo, hi], color=col, linewidth=2, marker="o", markersize=5, capsize=0,
                        elinewidth=1, markeredgecolor=SURFACE, markeredgewidth=1.5, solid_capstyle="round",
                        label=f"p = {de(cell['effect'], 2)} (gemessen {de(cell['trueRate']['rate'], 3)})")
            if all(p is not None for p in pred):
                ax.plot(hands, pred, color=col, linewidth=1, linestyle=(0, (3, 2)), alpha=0.9)
        ax.set_xticks(hands)
        ax.set_xticklabels([de(h) for h in hands], rotation=0)
    axes[0].set_ylabel("Anteil der Läufe (Wilson-95-%-Intervall)")
    axes[0].plot([], [], color=TEXT2, linewidth=1, linestyle=(0, (3, 2)), label="exakte Rechnung (gestrichelt)")
    for a in axes[:2]:
        a.legend(*axes[0].get_legend_handles_labels(), frameon=False, fontsize=8, loc="upper left", bbox_to_anchor=(0, -0.2), title="Limp-Rate für Premium-Hände", title_fontsize=8, ncol=2) if a is axes[0] else None
    # Ausschluss
    ax = axes[2]
    style(ax, "Angabe „ausgeschlossen“ – nur Gewinner decken auf")
    groups = []
    nt = S["nullTypes"]["gewinner"]
    zero = [t for t in nt if t["type"] != "fish"]
    fish = [t for t in nt if t["type"] == "fish"]

    def pooled(ts, idx):
        x = sum(t["excludedByHands"][idx]["excludedNow"]["x"] for t in ts)
        n = sum(t["excludedByHands"][idx]["excludedNow"]["n"] for t in ts)
        return x, n

    from math import sqrt

    def wil(x, n, z=1.959964):
        if n == 0:
            return (0, 0, 1)
        p = x / n
        den = 1 + z * z / n
        c = (p + z * z / (2 * n)) / den
        hw = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
        return (p, 0 if x == 0 else max(0, c - hw), 1 if x == n else min(1, c + hw))

    if zero:
        groups.append((f"ohne Premium-Limps ({', '.join(t['type'] for t in zero)}; {sum(t['runs'] for t in zero)} Läufe)", zero, CAT[0]))
    if fish:
        groups.append((f"fish ohne Muster (wahre Rate {de(fish[0]['trueRate']['rate'], 3)}; {fish[0]['runs']} Läufe)", fish, CAT[1]))
    b = S["boundary"]["gewinner"]
    if b:
        groups.append((f"Grenztypen mit Rate 0,15 – falscher Ausschluss ({sum(t['runs'] for t in b)} Läufe)", b, CAT[2]))
    for label, ts, col in groups:
        vals = [wil(*pooled(ts, i)) for i in range(len(hands))]
        ax.errorbar(hands, [v[0] for v in vals], yerr=[[v[0] - v[1] for v in vals], [v[2] - v[0] for v in vals]], color=col,
                    linewidth=2, marker="o", markersize=5, elinewidth=1, markeredgecolor=SURFACE, markeredgewidth=1.5, label=label)
    ax.set_xticks(hands)
    ax.set_xticklabels([de(x) for x in hands])
    ax.legend(frameon=False, fontsize=8, loc="upper left", bbox_to_anchor=(0, -0.2))
    fig.text(0.01, 0.005, "Quelle: tests/results/v04/memory/power-04.json (tools/memory-power-04.js). Geschachtelte Prüfpunkte: dieselben Läufe für alle Handzahlen.",
             fontsize=7.5, color=TEXT2)
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    fig.subplots_adjust(bottom=0.36)
    os.makedirs(os.path.dirname(DST), exist_ok=True)
    fig.savefig(DST, format="svg", metadata={"Date": None})
    print(DST)


if __name__ == "__main__":
    main()
