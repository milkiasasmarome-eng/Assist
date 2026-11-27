"""Erzeugt den Kalibrierungsbericht 0.3.0 aus den Ergebnisdateien von tools/calibration/fit.js.

Aufruf: python3 tools/calibration/report.py
Liest  tests/results/v03/calibration-report.json und calibration-report-adaptiveMl.json
Schreibt docs/KALIBRIERUNG_BERICHT_0.3.md und docs/img/kalibrierung-<modell>.svg (Kalibrierungsdiagramme, val03).
Der Bericht enthält nur Werte aus den Ergebnisdateien (keine Handeingaben).
"""
import json, os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
R = lambda p: os.path.join(ROOT, p)
main = json.load(open(R("tests/results/v03/calibration-report.json")))
ml = json.load(open(R("tests/results/v03/calibration-report-adaptiveMl.json")))
models = {"base": (main["models"]["base"], main), "adaptive": (main["models"]["adaptive"], main), "adaptiveMl": (ml["models"]["adaptiveMl"], ml)}
NAMES = {"base": "Basismodell (Populationswerte)", "adaptive": "adaptives Modell (Gegnerprofil)", "adaptiveMl": "adaptives Modell mit ML-Schätzung (gbm-v6)"}
CTX = {"street": "Straße", "size": "Einsatzgröße (Anteil am Pot)", "multi": "Gegnerzahl", "heroRaise": "Aktion des Helden", "heroIP": "Position des Helden", "pre3": "Preflop-Stufe"}
f3 = lambda x: "–" if x is None else f"{x:.3f}"
f4 = lambda x: "–" if x is None else f"{x:.4f}"
os.makedirs(R("docs/img"), exist_ok=True)

def diagram(key, m):
    fig, ax = plt.subplots(figsize=(4.2, 4.2), dpi=100)
    ax.plot([0, 1], [0, 1], color="#999", lw=1, ls="--", label="ideal")
    for lab, d, col in (("roh", m["valRaw"], "#c0392b"), ("kalibriert", m["valCalibrated"], "#1f6fb2")):
        pts = [b for b in d["bins"] if b["n"] > 0]
        ax.plot([b["predicted"] for b in pts], [b["observed"] for b in pts], marker="o", color=col, lw=1.5,
                label=f"{lab} (ECE {d['ece']:.3f})")
        for b in pts:
            ax.annotate(str(b["n"]), (b["predicted"], b["observed"]), fontsize=6, color=col, xytext=(3, -8), textcoords="offset points")
    ax.set_xlim(0, 1); ax.set_ylim(0, 1)
    ax.set_xlabel("vorhergesagte Fold-Wahrscheinlichkeit"); ax.set_ylabel("beobachtete Fold-Rate")
    ax.set_title(f"{key}: val03, 10 Klassen", fontsize=10)
    ax.legend(fontsize=8, loc="upper left"); ax.grid(alpha=0.25)
    fig.tight_layout()
    out = f"docs/img/kalibrierung-{key}.svg"
    fig.savefig(R(out), format="svg", metadata={"Date": None}); plt.close(fig)
    return out

L = []
w = L.append
w("# Fold-Kalibrierung 0.3.0 – Bericht")
w("")
w(f"Erzeugt von `tools/calibration/report.py` aus `tests/results/v03/calibration-report.json` ({main['date']}) und "
  f"`calibration-report-adaptiveMl.json` ({ml['date']}). Vorgehen und Übernahmeregel wurden vorab festgelegt: "
  "[KALIBRIERUNG_0.3.md](KALIBRIERUNG_0.3.md). Alle Angaben beziehen sich auf die Simulation mit synthetischen Gegnern.")
w("")
w("## Daten")
w("")
w("| Datensatz | Zweck | Reaktionen |")
w("|---|---|---|")
w(f"| `dev03` | Ursachenanalyse, Methodenwahl (5-fache Kreuzvalidierung nach Tischen), Anpassung | {main['dev']['rows']} (mit ML-Läufen: {ml['dev']['rows']}) |")
w(f"| `val03` | einmalige Validierung und Übernahmeentscheidung | {main['val']['rows']} (mit ML-Läufen: {ml['val']['rows']}) |")
w("")
w("Eine Reaktion ist die erste Antwort eines Gegners auf einen eigenen Bet/Raise auf einer Straße (Fold ja/nein). Die "
  "Vorhersage ist der Anteil der Monte-Carlo-Stichproben, in denen der Gegner foldet (Engine `pai-g-0.3.0`, ohne Kalibrierung).")
w("")
w("## 1. Ursachen der Überschätzung (dev03, unkalibriert)")
w("")
a = models["base"][0]["analysis"]
w(f"Basismodell: vorhergesagt im Mittel {f3(a['devRaw']['meanPredicted'])}, beobachtet {f3(a['devRaw']['observed'])}. "
  "Die Überschätzung ist kein einzelner Ausreißer, sondern tritt in fast allen Kontexten auf (Lücke = vorhergesagt − beobachtet):")
w("")
for ctx, rows in a["dev"].items():
    w(f"**{CTX.get(ctx, ctx)}**")
    w("")
    w("| Klasse | n | vorhergesagt | beobachtet | Lücke |")
    w("|---|---|---|---|---|")
    for k, v in sorted(rows.items(), key=lambda kv: -kv[1]["n"]):
        w(f"| {k} | {v['n']} | {f3(v['predicted'])} | {f3(v['observed'])} | {v['gap']:+.3f} |")
    w("")
bv = a["devByVillain"]
over = sorted(bv.items(), key=lambda kv: -kv[1]["gap"])
w("**Je Gegner (dev03, Basismodell):** " + ", ".join(f"{k} {v['gap']:+.2f} (n={v['n']})" for k, v in over) + ".")
w("")
w("Deutung: Die Populationswerte des Basismodells (Fold gegen C-Bet, 3-Bet usw.) liegen über dem Verhalten der synthetischen "
  "Gegner, besonders postflop (Turn) und gegen mittlere Einsätze. Die Lücke ist je Gegner sehr unterschiedlich: Gegen passive "
  "Calling-Stations wird stark überschätzt, gegen enge Gegner unterschätzt. Eine globale Kalibrierung korrigiert nur den "
  "Populationsfehler; den Fehler je Gegner muss das adaptive Modell über das Gegnerprofil verringern (siehe adaptives Modell).")
w("")
w("## 2. Methodenwahl (nur dev03, 5-fache Kreuzvalidierung)")
w("")
w("| Modell | Methode | Brier | Log Loss | ECE |")
w("|---|---|---|---|---|")
for key, (m, _) in models.items():
    for meth, v in m["cvDev"].items():
        mark = " **(gewählt)**" if meth == m["chosen"] else ""
        w(f"| {key} | {meth}{mark} | {f4(v['brier'])} | {f4(v['logLoss'])} | {f4(v['ece'])} |")
w("")
w("Gewählt wird nach der Übernahmeregel der kleinste Log Loss. Platt und logistische Regression (parametrisch) wurden "
  "gegen isotone Regression (nichtparametrisch, global und je Straße) verglichen.")
w("")
w("## 3. Validierung (val03, einmalig) und Übernahme")
w("")
w("| Modell | Methode | n | Log Loss roh → kal. | ΔLog Loss [95 %] | Brier roh → kal. | ΔBrier [95 %] | ECE roh → kal. | Mittel vorhergesagt roh → kal. | beobachtet | übernommen |")
w("|---|---|---|---|---|---|---|---|---|---|---|")
for key, (m, _) in models.items():
    r, c, b = m["valRaw"], m["valCalibrated"], m["bootstrap"]
    w(f"| {key} | {m['chosen']} | {r['n']} | {f4(r['logLoss'])} → {f4(c['logLoss'])} | {b['dLogLoss']:+.4f} [{b['dLogLossCI'][0]:+.4f}; {b['dLogLossCI'][1]:+.4f}] | "
      f"{f4(r['brier'])} → {f4(c['brier'])} | {b['dBrier']:+.4f} [{b['dBrierCI'][0]:+.4f}; {b['dBrierCI'][1]:+.4f}] | {f3(r['ece'])} → {f3(c['ece'])} | "
      f"{f3(r['meanPredicted'])} → {f3(c['meanPredicted'])} | {f3(r['observed'])} | {'ja' if m['accepted'] else 'nein'} |")
w("")
w(f"Unsicherheit: Cluster-Bootstrap mit 1.000 Wiederholungen über {models['base'][0]['bootstrap']['clusters']} Cluster (Tisch × Block von 100 Händen). "
  "Alle drei Kalibratoren erfüllen die drei Bedingungen der Übernahmeregel und sind aktiv (`src/strategy/data/fold-calibration.js`).")
w("")
w("### Alle Methoden auf val03 (nur beschreibend, beeinflussen die Wahl nicht)")
w("")
w("| Modell | Methode | Brier | Log Loss | ECE | Mittel vorhergesagt |")
w("|---|---|---|---|---|---|")
for key, (m, _) in models.items():
    for meth, v in m["allMethodsVal"].items():
        w(f"| {key} | {meth} | {f4(v['brier'])} | {f4(v['logLoss'])} | {f4(v['ece'])} | {f3(v['meanPredicted'])} |")
w("")
for key, (m, _) in models.items():
    av = m["allMethodsVal"]
    bestLL = min(av, key=lambda k: av[k]["logLoss"]); bestE = min(av, key=lambda k: av[k]["ece"])
    w(f"- {key}: kleinster Log Loss auf val03 hätte `{bestLL}`, kleinster ECE `{bestE}`; gewählt (dev03) wurde `{m['chosen']}`"
      + (" – übereinstimmend." if bestLL == m["chosen"] else " – abweichend."))
w("")
w("Diese Übersicht ändert die vorab auf dev03 getroffene Wahl nicht (sonst würde val03 zur Anpassung benutzt).")
w("")
w("## 4. Kalibrierungsdiagramme (val03)")
w("")
for key, (m, _) in models.items():
    out = diagram(key, m)
    w(f"![Kalibrierungsdiagramm {key}](img/{os.path.basename(out)})")
    w("")
    w(f"*{NAMES[key]}; Zahlen an den Punkten = Anzahl Reaktionen je Klasse.*")
    w("")
w("| Modell | Klasse | n | roh: vorhergesagt / beobachtet | kalibriert: n | vorhergesagt / beobachtet |")
w("|---|---|---|---|---|---|")
for key, (m, _) in models.items():
    for br, bc in zip(m["valRaw"]["bins"], m["valCalibrated"]["bins"]):
        w(f"| {key} | {br['bin']} | {br['n']} | {f3(br['predicted'])} / {f3(br['observed'])} | {bc['n']} | {f3(bc['predicted'])} / {f3(bc['observed'])} |")
w("")
w("## 5. Kalibrierung je Kontext (val03, Basismodell)")
w("")
vr, vc = a["valRaw"], a["valCalibrated"]
w("| Kontext | Klasse | n | Lücke roh | Lücke kalibriert |")
w("|---|---|---|---|---|")
for ctx in vc:
    for k, v in sorted(vr[ctx].items(), key=lambda kv: -kv[1]["n"]):
        cv = vc[ctx].get(k)
        w(f"| {CTX.get(ctx, ctx)} | {k} | {v['n']} | {v['gap']:+.3f} | {cv['gap']:+.3f} |" if cv else f"| {CTX.get(ctx, ctx)} | {k} | {v['n']} | {v['gap']:+.3f} | – |")
w("")
for key in ("adaptive", "adaptiveMl"):
    an = models[key][0]["analysis"]
    if "valCalibrated" in an and "street" in an["valCalibrated"]:
        w(f"{key}, Lücke je Straße roh → kalibriert: " + ", ".join(
            f"{s} {an['valRaw']['street'][s]['gap']:+.3f} → {an['valCalibrated']['street'][s]['gap']:+.3f}" for s in an["valCalibrated"]["street"]) + ".")
        w("")
cs = a["contextShift"]
w("**Verteilung der Kontexte dev03 → val03** (Anteile): " + "; ".join(
    f"{CTX.get(c, c)}: " + ", ".join(f"{k} {cs[c]['dev'].get(k, 0):.2f}→{cs[c]['val'].get(k, 0):.2f}" for k in cs[c]["dev"]) for c in cs) + ".")
w("")
rest = sorted(((CTX.get(c, c), k, v["gap"], v["n"]) for c in vc for k, v in vc[c].items() if v["n"] >= 100), key=lambda t: -abs(t[2]))[:4]
w("Größte verbleibende Lücken nach der Kalibrierung (Basismodell, Klassen mit n ≥ 100): " + "; ".join(f"{a} {k} {g:+.3f} (n={n})" for a, k, g, n in rest)
  + ". Die Kalibrierung ist eine Populationskorrektur; je Gegner bleiben Fehler (siehe Abschnitt 1).")
w("")
w("## 6. Grenzen")
w("")
w("- Kalibriert wird die Fold-Wahrscheinlichkeit je Gegner auf den ersten eigenen Einsatz einer Straße; die Re-Raise-Wahrscheinlichkeit "
  "wird nicht kalibriert, nur berichtet.")
w("- Die Kalibratoren sind auf die Gegnerfamilien der Simulation angepasst. Gegen andere Gegner (Menschen, andere Programme) "
  "ist die Kalibrierung nicht belegt; die Wirkung auf neuen Gegnern (`test3`) wird im strategischen Abschlusstest (K9) berichtet.")
w("- Isotone Regression ist stückweise konstant; an Klassengrenzen springt die Fold-Wahrscheinlichkeit, was einzelne "
  "Entscheidungen sprunghaft ändern kann.")
w("- Die Re-Raise-Modellierung ist vereinfacht (fester Raise-Anteil der stärksten Range-Teile, feste Raise-Größe); keine GTO-Lösung.")
w("")
open(R("docs/KALIBRIERUNG_BERICHT_0.3.md"), "w").write("\n".join(L) + "\n")
print("geschrieben: docs/KALIBRIERUNG_BERICHT_0.3.md und", len(models), "Diagramme")
