"""Unabhängige Referenz für Modul F: multinomiale logistische Regression mit scikit-learn.
Eingabe (stdin, JSON): {"X": [[...]], "y": [...], "C": float}. Ausgabe (stdout, JSON): {"proba": [[...]], "version": str}.
Zielfunktion von scikit-learn: C * Σ CE + 0.5 * ||W||²  ⇔  mittlerer CE + (λ/2)||W||² mit λ = 1 / (C · n).
Nur für Tests; keine Laufzeitabhängigkeit."""
import json
import sys

import numpy as np
import sklearn
from sklearn.linear_model import LogisticRegression

d = json.load(sys.stdin)
X = np.array(d["X"], dtype=float)
y = np.array(d["y"], dtype=int)
m = LogisticRegression(C=d["C"], tol=1e-12, max_iter=20000)
m.fit(X, y)
json.dump({"proba": m.predict_proba(X).tolist(), "version": sklearn.__version__, "classes": m.classes_.tolist()}, sys.stdout)
