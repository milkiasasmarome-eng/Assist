#!/usr/bin/env python3
"""Modul B – Generator für synthetische Bilder der eigenen PokerTrainer-Tischansicht.

Erzeugt aus festen Seeds einen versionierten Referenzdatensatz mit bekannten Sollwerten
(Kartenwerte und -farben je Position, Board, verdeckte Karten, Pot) und schreibt ein Manifest
mit Seed, Parametern, Sollwerten und SHA-256 je Bild.

Nachgebildet wird ausschließlich die Oberfläche des PokerTrainers (siehe pt_layout.py).
Kein Bildschirmmitschnitt, keine Fenster-/Screen-Capture-APIs: die Bilder entstehen rein rechnerisch.

Aufruf (aus dem Repository-Wurzelverzeichnis):
  nice -n 10 python3 vision/generate.py                       # vollständiger Datensatz v1
  python3 vision/generate.py --limit 20 --out /tmp/pai-vision  # kleiner Probelauf
  python3 vision/generate.py --verify 5                        # Reproduzierbarkeit gegen das Manifest prüfen
"""
import argparse
import hashlib
import io
import json
import math
import os
import random
import sys
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pt_layout as L  # noqa: E402

GENERATOR_VERSION = '1.1.0'   # 1.1.0 (Modul B 0.4.0): Systemschriften, Textdarstellung, Gamma, Splits dev4/test4s/test4v; ältere Splits unverändert
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_OUT = os.path.join(REPO, 'tests', 'results', 'vision', 'tmp', 'images')
DEFAULT_MANIFEST = os.path.join(REPO, 'vision', 'dataset', 'manifest-v1.json')

ROBUST_CONDITIONS = ['aufloesung_niedrig', 'aufloesung_hoch', 'skalierung', 'jpeg_stark', 'kontrast_helligkeit',
                     'rauschen_stark', 'unschaerfe_stark', 'verdeckung_stark', 'einblenden', 'kombiniert']
# 0.3.0: unabhängiger neuer Testsplit mit bisher nicht verwendeten Darstellungen (Schriftarten, Kontrast, Auflösungen),
# festgelegt vor jeder Auswertung; eigenes Manifest vision/dataset/manifest-test2.json.
NEW_CONDITIONS = ['standard_neu', 'schrift_dejavu', 'schrift_carlito', 'schrift_dmsans', 'kontrast_sehr_niedrig',
                  'aufloesung_075', 'aufloesung_3', 'kombiniert_neu']
ALT_FONTS = {'schrift_dejavu': '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
             'schrift_carlito': '/usr/share/fonts/truetype/crosextra/Carlito-Bold.ttf',
             'schrift_dmsans': None}  # DM Sans: Pfad wird beim Start über fc-match bestimmt
SPLITS = {
    'train': dict(seed=11, count=400, profile='standard'),
    'val': dict(seed=22, count=150, profile='standard'),
    'test': dict(seed=33, count=250, profile='standard'),
    'robust': dict(seed=44, count=30 * len(ROBUST_CONDITIONS), profile='robust', per_condition=30),
    'test2': dict(seed=55, count=30 * len(NEW_CONDITIONS), profile='neu', per_condition=30),
    # Nachtrag 0.3.0 (L-41): weiterer unabhängiger Split für die Lückenprüfung, zusätzlich mit starker Skalierung
    'test2b': dict(seed=66, count=30 * (len(NEW_CONDITIONS) + 1), profile='neu', per_condition=30, conditions=NEW_CONDITIONS + ['skalierung_neu']),
}

# ---- 0.4.0: Darstellungen des eigenen Trainers unter anderen Betriebssystemen ----
# Der Trainer setzt Pot, Kartenwerte und Beschriftungen in `system-ui` (assets/css/app.css). Unter Windows/macOS/Android/
# anderen Linux-Systemen löst `system-ui` zu anderen Schriften auf, und die Textglättung unterscheidet sich (Hinting,
# Subpixel-Glättung, keine Glättung, kräftigere Darstellung). Die hier verfügbaren Schriften sind Stellvertreter für „eine
# andere Systemschrift“ (Segoe UI und SF Pro sind nicht installiert); ausgewählt nur, um die eigene Oberfläche unter anderen
# Systemen nachzubilden, nicht um fremde Programme abzudecken. Kartensymbole bleiben DejaVu Sans (CSS-Liste der Symbole).
_GF = '/usr/share/fonts/truetype/google-fonts/ofl/'
FONT_FAMILIES = {
    # Entwicklungsschriften (schon in test2/test2b für die Pot-Zeile verwendet) – nur für die Entwicklungsdaten dev4
    'dejavu': {400: ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', None), 700: ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', None)},
    'carlito': {400: ('/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf', None), 700: ('/usr/share/fonts/truetype/crosextra/Carlito-Bold.ttf', None)},
    'dmsans': {w: (_GF + 'dmsans/DMSans[opsz,wght].ttf', w) for w in (400, 500, 600, 700, 800)},
    # Prüfschriften – ausschließlich im unabhängigen Split test4v, in keiner Entwicklung verwendet oder angesehen
    'roboto': {w: (_GF + 'roboto/Roboto[wdth,wght].ttf', w) for w in (400, 500, 600, 700, 800)},      # Android/ChromeOS
    'opensans': {w: (_GF + 'opensans/OpenSans[wdth,wght].ttf', w) for w in (400, 500, 600, 700, 800)},
    'firasans': {400: (_GF + 'firasans/FiraSans-Regular.ttf', None), 500: (_GF + 'firasans/FiraSans-Medium.ttf', None),
                 600: (_GF + 'firasans/FiraSans-SemiBold.ttf', None), 700: (_GF + 'firasans/FiraSans-Bold.ttf', None),
                 800: (_GF + 'firasans/FiraSans-ExtraBold.ttf', None)},
    'liberation': {400: ('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', None),
                   700: ('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', None)},          # Arial-metrisch (Windows-ähnlich)
    'sourcesans': {w: (_GF + 'sourcesans3/SourceSans3[wght].ttf', w) for w in (400, 500, 600, 700, 800)},
    'freesans': {400: ('/usr/share/fonts/truetype/freefont/FreeSans.ttf', None),
                 700: ('/usr/share/fonts/truetype/freefont/FreeSansBold.ttf', None)},                   # Helvetica-ähnlich (macOS-ähnlich)
}
DEV_FAMILIES = ['dejavu', 'carlito', 'dmsans']
TEST_FAMILIES = ['roboto', 'opensans', 'firasans', 'liberation', 'sourcesans', 'freesans']
# CSS-Gewicht je Schlüssel (pt_layout.FONT_FILES): .card b 750, .pot/.stk 650, Beschriftungen 400–800
KEY_WEIGHT = {'rank': 750, 'bold': 650, 'semibold': 600, 'medium': 500, 'regular': 400, 'logo': 800}
RENDER_MODES = ['ohne_hinting', 'subpixel', 'monochrom', 'kraeftig']
V4_DEV_PLAN = ([('standard', 120)] + [('sys_' + f, 30) for f in DEV_FAMILIES]
               + [('render_' + m, 20) for m in RENDER_MODES] + [('dpr_fraktional', 20), ('kontrast_gamma', 20)])
# Abschlussprüfung 0.4.0 (vision/KRITERIEN_0.4.md, vor der Erzeugung festgelegt): test4s = Standardbedingungen mit neuem
# Seed (Nachfolger von `test` für K8 & Co.), test4v = Varianten mit ausschließlich hier verwendeten Prüfschriften und
# Prüfvarianten (DPR-Werte und Gammabereich außerhalb von dev4); die vier Textglättungen sind aus dev4 bekannt (neue Seeds).
# Der im Entwurf vorgesehene Split test3v (Seed 99) wurde nie erzeugt und ist durch test4v ersetzt.
V4_TEST_PLAN = ([('standard_v', 60)] + [('sys_' + f, 40) for f in TEST_FAMILIES] + [('render_' + m, 25) for m in RENDER_MODES]
                + [('dpr_pruef', 30), ('gamma_pruef', 30), ('os_kombiniert', 40)])
SPLITS['dev4'] = dict(seed=77, count=sum(n for _, n in V4_DEV_PLAN), profile='v4', plan=V4_DEV_PLAN)
SPLITS['test4s'] = dict(seed=88, count=300, profile='standard')
SPLITS['test4v'] = dict(seed=99, count=sum(n for _, n in V4_TEST_PLAN), profile='v4', plan=V4_TEST_PLAN)
NEW_SPLITS_04 = ('dev4', 'test4s', 'test4v')
RENDER = {}    # Textdarstellung des aktuellen Bildes (0.4.0); leer = FreeType-Standard (Graustufen mit Hinting)
OVERRIDE = {}  # Schriftdatei je Schlüssel für das aktuelle Bild (Pot-Zeile in test2/test2b; alle system-ui-Texte in dev4/test4v)
NAMES = ['Anton', 'Emil', 'Lina', 'Dana', 'Jule', 'Sven', 'Udo', 'Carlo', 'Nina', 'Selma', 'Fiona', 'Yara', 'Tilda',
         'Jan', 'Ines', 'Aylin', 'Nele', 'Valentin', 'Enno', 'Pia', 'Clea', 'Yusuf', 'Björn', 'Vera', 'Mara', 'Timo',
         'Lea', 'Hanna', 'Ole', 'Kai']
POS6 = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO']
HANDS = ['High Card', 'One Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House']
TNUM = ['tnum']

_FONTS = {}


def font(key, px):
    px = max(1.0, round(px * 4) / 4.0)
    path = OVERRIDE.get(key) or L.FONT_FILES['bold' if key == 'pot' else key]
    k = (path, px)
    f = _FONTS.get(k)
    if f is None:
        if isinstance(path, tuple):   # (Datei, Gewicht einer variablen Schrift oder None)
            f = ImageFont.truetype(path[0], px)
            if path[1] is not None:
                vals = []
                for ax in f.get_variation_axes():
                    nm = ax['name'].decode() if isinstance(ax['name'], bytes) else str(ax['name'])
                    v = {'Weight': path[1], 'Width': 100, 'Optical size': 14}.get(nm, ax['default'])
                    vals.append(max(ax['minimum'], min(ax['maximum'], v)))
                f.set_variation_by_axes(vals)
        else:
            f = ImageFont.truetype(path, px)
        _FONTS[k] = f
    return f


def css_weight_match(available, want):
    """CSS-Schriftabgleich (font-weight): passende verfügbare Stufe zu einem gewünschten Gewicht."""
    av = sorted(available)
    if want in av:
        return want
    if 400 <= want <= 500:
        up = [w for w in av if want < w <= 500]
        if up:
            return up[0]
        down = [w for w in av if w < want]
        return down[-1] if down else av[0]
    if want > 500:
        up = [w for w in av if w > want]
        return up[0] if up else av[-1]
    down = [w for w in av if w < want]
    return down[-1] if down else av[0]


def family_override(fam):
    """Schriftdateien je Schlüssel für eine Systemschrift-Familie (alle system-ui-Texte; Symbole bleiben)."""
    spec = FONT_FAMILIES[fam]
    out = {}
    for key, w in KEY_WEIGHT.items():
        fw = css_weight_match(spec.keys(), w)
        out[key] = spec[fw]
    out['pot'] = out['bold']
    return out


def families_fingerprint():
    out = {}
    for fam, spec in sorted(FONT_FAMILIES.items()):
        files = sorted({p for p, _ in spec.values()})
        out[fam] = {}
        for p in files:
            if os.path.exists(p):
                with open(p, 'rb') as fh:
                    out[fam][p] = hashlib.sha256(fh.read()).hexdigest()
            else:
                out[fam][p] = None
    return out


def _dmsans():
    import subprocess
    try:
        out = subprocess.run(['fc-match', '-f', '%{file}', 'DM Sans:bold'], capture_output=True, text=True, timeout=10).stdout.strip()
        return out or None
    except Exception:
        return None


def card_str(c):
    return L.RANK_CODES[c >> 2] + L.SUIT_CODES[c & 3]


# --------------------------------------------------------------------------------------------
# Zeichenfläche: Koordinaten in CSS-Pixeln, Ausgabe in Gerätepixeln (Faktor s = DPR)
# --------------------------------------------------------------------------------------------
class Canvas:
    def __init__(self, img, s):
        self.img = img
        self.s = s
        self.ox = 0  # Pixelversatz für Teilbereiche (Gruppen-Deckkraft)
        self.oy = 0
        self.draw = ImageDraw.Draw(img)

    def px(self, x, y):
        return x * self.s - self.ox, y * self.s - self.oy

    def box(self, x0, y0, x1, y1):
        X0, Y0 = self.px(x0, y0)
        X1, Y1 = self.px(x1, y1)
        return [int(round(X0)), int(round(Y0)), max(int(round(X0)), int(round(X1)) - 1), max(int(round(Y0)), int(round(Y1)) - 1)]

    def rrect(self, x0, y0, x1, y1, r, fill=None, outline=None, width=0):
        b = self.box(x0, y0, x1, y1)
        rr = max(0, min(r * self.s, (b[2] - b[0]) / 2, (b[3] - b[1]) / 2))
        w = int(round(width * self.s)) if width else 0
        if outline is not None and w < 1:
            w = 1
        self.draw.rounded_rectangle(b, radius=rr, fill=fill, outline=outline, width=w)

    def ellipse(self, x0, y0, x1, y1, fill=None, outline=None, width=0):
        b = self.box(x0, y0, x1, y1)
        self.draw.ellipse(b, fill=fill, outline=outline, width=int(round(width * self.s)) if width else 0)

    def alpha_shape(self, x0, y0, x1, y1, color, alpha, fn):
        """Halbtransparente Form: fn(draw_mask, canvas_view) zeichnet mit Füllwert 255 in eine Maske."""
        b = self.box(x0 - 2, y0 - 2, x1 + 2, y1 + 2)
        W, H = self.img.size
        X0, Y0 = max(0, b[0]), max(0, b[1])
        X1, Y1 = min(W, b[2] + 1), min(H, b[3] + 1)
        if X1 <= X0 or Y1 <= Y0:
            return
        mask = Image.new('L', (X1 - X0, Y1 - Y0), 0)
        view = Canvas(mask, self.s)
        view.ox, view.oy = self.ox + X0, self.oy + Y0
        fn(view)
        if alpha < 1:
            mask = mask.point(lambda v: int(v * alpha + 0.5))
        self.img.paste(color, (X0, Y0, X1, Y1), mask)

    def text(self, x, baseline, s, key, size, fill, anchor='ls', features=None):
        f = font(key, size * self.s)
        X, Y = self.px(x, 0)
        Yb = baseline * self.s - self.oy
        mode = RENDER.get('mode')
        if not mode:
            self.draw.text((X, Yb), s, font=f, fill=fill, anchor=anchor, features=features)
            return
        self._text_mode(mode, X, Yb, s, key, size * self.s, f, fill, anchor, features)

    def _text_mode(self, mode, X, Yb, s, key, px, f, fill, anchor, features):
        """0.4.0: andere Textglättung (Betriebssystem-/Browser-Einstellungen), nur für dev4/test4v.

        monochrom    – keine Kantenglättung (FreeType Schwarzweiß)
        kraeftig     – Graustufen mit Stammverstärkung (Deckung 1−(1−a)^1,8, wie kräftige Schriftglättung)
        ohne_hinting – 4-fache Überabtastung mit Box-Filter: ungehintet, Subpixel-Positionierung
        subpixel     – RGB-Subpixel-Glättung (3-fache horizontale Auflösung, FreeType-LCD-Filter)"""
        if mode == 'monochrom':
            old = self.draw.fontmode
            self.draw.fontmode = '1'
            self.draw.text((X, Yb), s, font=f, fill=fill, anchor=anchor, features=features)
            self.draw.fontmode = old
            return
        bx = f.getbbox(s, anchor=anchor, features=features)
        W, H = self.img.size
        ix0, iy0 = max(0, int(math.floor(X + bx[0])) - 2), max(0, int(math.floor(Yb + bx[1])) - 2)
        ix1, iy1 = min(W, int(math.ceil(X + bx[2])) + 3), min(H, int(math.ceil(Yb + bx[3])) + 3)
        if ix1 <= ix0 or iy1 <= iy0:
            return
        w, h = ix1 - ix0, iy1 - iy0
        if mode == 'kraeftig':
            m = Image.new('L', (w, h), 0)
            ImageDraw.Draw(m).text((X - ix0, Yb - iy0), s, font=f, fill=255, anchor=anchor, features=features)
            a = np.asarray(m, np.float32) / 255.0
            a = 1.0 - (1.0 - a) ** 1.8
            alpha = np.repeat(a[..., None], 3, axis=2)
        elif mode == 'ohne_hinting':
            k = 4
            f4 = font(key, px * k)
            m = Image.new('L', (w * k, h * k), 0)
            ImageDraw.Draw(m).text(((X - ix0) * k, (Yb - iy0) * k), s, font=f4, fill=255, anchor=anchor, features=features)
            a = np.asarray(m.resize((w, h), Image.BOX), np.float32) / 255.0
            alpha = np.repeat(a[..., None], 3, axis=2)
        elif mode == 'subpixel':
            k = 3
            f3 = font(key, px * k)
            m = Image.new('L', (w * k, h * k), 0)
            ImageDraw.Draw(m).text(((X - ix0) * k, (Yb - iy0) * k), s, font=f3, fill=255, anchor=anchor, features=features)
            a = np.asarray(m.resize((w * k, h), Image.BOX), np.float32) / 255.0
            fir = np.array([0x08, 0x4D, 0x56, 0x4D, 0x08], np.float32) / 256.0   # FreeType-Standard-LCD-Filter
            ap_ = np.pad(a, ((0, 0), (2, 2)))
            a = np.clip(sum(fir[j] * ap_[:, j:j + a.shape[1]] for j in range(5)), 0, 1)
            alpha = np.stack([a[:, 0::3], a[:, 1::3], a[:, 2::3]], axis=2)
        else:
            raise ValueError('unbekannte Textdarstellung %r' % mode)
        reg = np.asarray(self.img.crop((ix0, iy0, ix1, iy1)), np.float32)
        if reg.ndim == 2:   # Maske (alpha_shape): Mittel der Kanäle
            fv = float(fill if not isinstance(fill, tuple) else np.mean(fill))
            out = reg * (1 - alpha.mean(2)) + fv * alpha.mean(2)
            self.img.paste(Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), 'L'), (ix0, iy0))
            return
        fv = np.array(fill if isinstance(fill, tuple) else (fill, fill, fill), np.float32)
        out = reg * (1 - alpha) + fv * alpha
        self.img.paste(Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), 'RGB'), (ix0, iy0))

    def text_len(self, s, key, size, features=None):
        return font(key, size * self.s).getlength(s, features=features) / self.s

    def baseline(self, line_top, line_h, key, size):
        """CSS-Grundlinie in einer Zeilenbox (halber Durchschuss oben und unten)."""
        f = font(key, size * self.s)
        asc, desc = f.getmetrics()
        return line_top + ((line_h * self.s - (asc + desc)) / 2 + asc) / self.s

    def group(self, x0, y0, x1, y1, opacity, fn):
        """Gruppen-Deckkraft (CSS opacity): Bereich kopieren, deckend zeichnen, überblenden."""
        if opacity >= 0.999:
            fn(self)
            return
        b = self.box(x0 - 4, y0 - 4, x1 + 4, y1 + 4)
        W, H = self.img.size
        X0, Y0 = max(0, b[0]), max(0, b[1])
        X1, Y1 = min(W, b[2] + 1), min(H, b[3] + 1)
        if X1 <= X0 or Y1 <= Y0:
            return
        orig = self.img.crop((X0, Y0, X1, Y1))
        work = orig.copy()
        view = Canvas(work, self.s)
        view.ox, view.oy = self.ox + X0, self.oy + Y0
        fn(view)
        self.img.paste(Image.blend(orig, work, opacity), (X0, Y0))


def stadium_sd(xs, ys, box):
    """Vorzeichenbehafteter Abstand zu einem Rechteck mit border-radius:999px (Stadion-Form)."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    if w >= h:
        r = h / 2.0
        cy = (y0 + y1) / 2.0
        dx = np.maximum(np.maximum((x0 + r) - xs, xs - (x1 - r)), 0)
        dy = ys - cy
    else:
        r = w / 2.0
        cx = (x0 + x1) / 2.0
        dy = np.maximum(np.maximum((y0 + r) - ys, ys - (y1 - r)), 0)
        dx = xs - cx
    return np.sqrt(dx * dx + dy * dy) - r


def render_background(scene, s):
    lay = L.LAYOUTS[scene['layout']]
    th = L.THEMES[scene['theme']]
    W, H = scene['table_css']
    mx, my = L.CANVAS_MARGIN
    w, h = int(round((W + 2 * mx) * s)), int(round((H + 2 * my) * s))
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    xs = (xs + 0.5) / s - mx
    ys = (ys + 0.5) / s - my
    fb = L.felt_box(scene['layout'], W, H)
    sd = stadium_sd(xs, ys, fb)
    out = np.empty((h, w, 3), np.float32)
    out[:] = np.array(L.hexrgb(th['room']), np.float32)
    # box-shadow der .felt (von unten nach oben): 0 16px 34px rgba(0,0,0,.28), 0 0 0 14px rgba(0,0,0,.35), 0 0 0 12px rail
    sd_sh = stadium_sd(xs, ys - 16, fb)
    a = 0.28 / (1 + np.exp(np.clip(1.702 * sd_sh / 17.0, -30, 30)))
    out *= (1 - a)[..., None]
    del sd_sh, a
    cov = np.clip(0.5 - (sd - 14) * s, 0, 1)
    out *= (1 - 0.35 * cov)[..., None]
    cov = np.clip(0.5 - (sd - 12) * s, 0, 1)[..., None]
    out = out * (1 - cov) + np.array(L.hexrgb(th['rail']), np.float32) * cov
    # Filz: radial-gradient(ellipse at 50% 35%, felt-hi, felt 55%, felt-lo), Größe farthest-corner
    fx0, fy0, fx1, fy1 = fb
    fw, fh = fx1 - fx0, fy1 - fy0
    cx, cy = fx0 + 0.5 * fw, fy0 + 0.35 * fh
    k = math.sqrt(1 + (0.65 / 0.35) ** 2)
    t = np.sqrt(((xs - cx) / (k * 0.5 * fw)) ** 2 + ((ys - cy) / (k * 0.35 * fh)) ** 2)
    hi, mid, lo = (np.array(L.hexrgb(L.COLORS[n]), np.float32) for n in ('felt_hi', 'felt', 'felt_lo'))
    t1 = np.clip(t / 0.55, 0, 1)[..., None]
    t2 = np.clip((t - 0.55) / 0.45, 0, 1)[..., None]
    felt = np.where(t[..., None] <= 0.55, hi + (mid - hi) * t1, mid + (lo - mid) * t2)
    del t, t1, t2
    # inset 0 0 40px rgba(0,0,0,.35)
    a_in = 0.35 / (1 + np.exp(np.clip(1.702 * (-sd) / 20.0, -30, 30)))
    felt *= (1 - a_in)[..., None]
    cov = np.clip(0.5 - sd * s, 0, 1)[..., None]
    out = out * (1 - cov) + felt * cov
    del felt, a_in
    # ::after: inset 7 %, 1px rgba(255,255,255,.10)
    ib = (fx0 + 0.07 * fw, fy0 + 0.07 * fh, fx1 - 0.07 * fw, fy1 - 0.07 * fh)
    sd2 = stadium_sd(xs, ys, ib)
    band = np.clip(0.5 - sd2 * s, 0, 1) - np.clip(0.5 - (sd2 + 1) * s, 0, 1)
    out += (255 - out) * (0.10 * band)[..., None]
    img = Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), 'RGB')
    cv = Canvas(img, s)
    cv.ox, cv.oy = -mx * s, -my * s  # Tischkoordinaten: Ursprung = linke obere Ecke von .table
    # Schriftzug .logo-felt (rgba(255,255,255,.08), letter-spacing .2em)
    fs = lay['logo_font']
    word = 'POKERTRAINER'
    adv = [cv.text_len(ch, 'logo', fs) for ch in word]
    total = sum(adv) + 0.2 * fs * len(word)
    lx = W / 2 - total / 2
    ly = lay['logo_top'] * H - fs * 1.45 / 2
    bl = cv.baseline(ly, fs * 1.45, 'logo', fs)

    def logo(v):
        x = lx
        for ch, a_ in zip(word, adv):
            v.text(x, bl, ch, 'logo', fs, 255)
            x += a_ + 0.2 * fs
    cv.alpha_shape(lx, ly, lx + total, ly + fs * 1.45, (255, 255, 255), 0.08, logo)
    return img, cv


# --------------------------------------------------------------------------------------------
# Karten (cardHtml / backHtml)
# --------------------------------------------------------------------------------------------
def draw_card(cv, x, y, size, card=None, four=False):
    """Zeichnet eine Karte mit linker oberer Ecke (x, y) in CSS-Pixeln. card=None -> Rückseite."""
    w, h, rf, sf, pad, rad = size
    # box-shadow: 0 1px 0 rgba(0,0,0,.25), 0 3px 8px rgba(0,0,0,.25) (Unschärfe angenähert)
    cv.alpha_shape(x - 2, y + 1, x + w + 2, y + h + 5, (0, 0, 0), 0.10,
                   lambda v: v.rrect(x - 1.5, y + 1.5, x + w + 1.5, y + h + 4.5, rad + 2, fill=255))
    cv.alpha_shape(x, y + 1, x + w, y + h + 1, (0, 0, 0), 0.25, lambda v: v.rrect(x, y + 1, x + w, y + h + 1, rad, fill=255))
    if card is None:
        b = cv.box(x, y, x + w, y + h)
        tw, th_ = b[2] - b[0] + 1, b[3] - b[1] + 1
        jj, ii = np.meshgrid(np.arange(tw, dtype=np.float32), np.arange(th_, dtype=np.float32))
        u = (jj + 0.5) / cv.s - w / 2.0
        v_ = (ii + 0.5) / cv.s - h / 2.0
        glen = (w + h) * math.sqrt(0.5)
        p = (u - v_) * math.sqrt(0.5) + glen / 2.0     # repeating-linear-gradient(45deg, …)
        stripe = (np.floor(p / 4.0) % 2).astype(bool)
        arr = np.where(stripe[..., None], np.array(L.hexrgb(L.COLORS['back2']), np.uint8),
                       np.array(L.hexrgb(L.COLORS['back1']), np.uint8)).astype(np.uint8)
        tile = Image.fromarray(arr, 'RGB')
        mask = Image.new('L', (tw, th_), 0)
        mv = Canvas(mask, cv.s)
        mv.ox, mv.oy = cv.ox + b[0], cv.oy + b[1]
        mv.rrect(x, y, x + w, y + h, rad, fill=255)
        cv.img.paste(tile, (b[0], b[1]), mask)
        cv.rrect(x, y, x + w, y + h, rad, outline=L.hexrgb(L.COLORS['back_border']), width=2)
        return
    rank, suit = card >> 2, L.SUIT_CODES[card & 3]
    col = L.suit_color(suit, four)
    cv.rrect(x, y, x + w, y + h, rad, fill=L.hexrgb(L.COLORS['card']))
    bl = cv.baseline(y + pad, rf, 'rank', rf)
    cv.text(x + w / 2.0, bl, L.RANK_LABELS[rank], 'rank', rf, col, anchor='ms')
    row_top = y + pad + rf
    row_h = h - pad - rf
    line_top = row_top + (row_h - sf) / 2.0
    bl2 = cv.baseline(line_top, sf, 'symbol', sf)
    cv.text(x + w / 2.0, bl2, L.SUIT_SYMBOLS[card & 3], 'symbol', sf, col, anchor='ms')


def draw_card_anim(cv, x, y, size, card, four, anim):
    """Einblende-Animation @keyframes deal: opacity 0->1, translateY(-6px), scale(.96)."""
    if not anim:
        draw_card(cv, x, y, size, card, four)
        return (x, y, x + size[0], y + size[1])
    p = anim['p']
    sc = 0.96 + 0.04 * p
    dy = -6 * (1 - p)
    w, h = size[0], size[1]
    nw, nh = w * sc, h * sc
    nx, ny = x + (w - nw) / 2.0, y + (h - nh) / 2.0 + dy
    ns = (nw, nh, size[2] * sc, size[3] * sc, size[4] * sc, size[5] * sc)
    cv.group(nx - 3, ny - 3, nx + nw + 3, ny + nh + 6, p, lambda v: draw_card(v, nx, ny, ns, card, four))
    return (nx, ny, nx + nw, ny + nh)


# --------------------------------------------------------------------------------------------
# Szene
# --------------------------------------------------------------------------------------------
def sample_scene(rng):
    layout = 'desktop' if rng.random() < 0.65 else 'mobile'
    theme = rng.choice(['light', 'dark'])
    four = rng.random() < 0.3
    if layout == 'desktop':
        W = rng.randint(600, 1000)
        H = round(max(W / 1.6, 430.0), 2)
    else:
        W = rng.randint(340, 480) - 12
        H = 560
    street = rng.choice(['preflop', 'flop', 'turn', 'river', 'showdown'])
    deck = list(range(52))
    rng.shuffle(deck)
    hero = [deck.pop(), deck.pop()]
    nb = {'preflop': 0, 'flop': 3, 'turn': 4, 'river': 5, 'showdown': 5}[street]
    board = [deck.pop() for _ in range(nb)]
    button = rng.randrange(6)
    names = rng.sample(NAMES, 5)
    seats = {}
    for i in range(1, 6):
        seats[i] = dict(name=names[i - 1], pos=POS6[(i - button) % 6], stack=rng.randint(20, 300) * 50, state='folded', cards=None)
    if street == 'showdown':
        shown = rng.sample(range(1, 6), rng.choice([1, 1, 2]))
        for i in shown:
            seats[i]['state'] = 'shown'
            seats[i]['cards'] = [deck.pop(), deck.pop()]
    else:
        for i in range(1, 6):
            if rng.random() < 0.55:
                seats[i]['state'] = 'active'
        if not any(seats[i]['state'] == 'active' for i in seats):
            seats[rng.randrange(1, 6)]['state'] = 'active'
    hero_seat = dict(name='Du', pos=POS6[(0 - button) % 6], stack=rng.randint(20, 300) * 50,
                     session=rng.choice([0, 0, rng.randint(-5000, 5000)]))
    pot = int(round(math.exp(rng.uniform(math.log(100), math.log(250000))) / 10.0) * 10)
    bets, lastact = {}, {}
    for i in range(6):
        st = 'active' if i == 0 else seats[i]['state']
        if street != 'showdown' and st == 'active' and rng.random() < 0.35:
            bets[i] = rng.choice([50, 100, 150, 200, 250, 300, 450, 600, 900, 1200, 2500])
        if i > 0 and seats[i]['state'] == 'folded' and rng.random() < 0.6:
            lastact[i] = 'Fold'
        elif st in ('active', 'shown') and rng.random() < 0.5:
            lastact[i] = rng.choice(['Call', 'Check', 'Raise ' + L.fmt_cents(rng.choice([250, 300, 600, 1200])),
                                     'Bet ' + L.fmt_cents(rng.choice([100, 250, 400, 800]))])
    active = [i for i in range(1, 6) if seats[i]['state'] == 'active'] + [0]
    to_act = rng.choice(active) if street != 'showdown' else None
    result = None
    win = None
    if street == 'showdown':
        cands = [0] + [i for i in seats if seats[i]['state'] == 'shown']
        win = rng.choice(cands)
        nm = 'Du' if win == 0 else seats[win]['name']
        result = '%s %s %s mit %s' % (nm, 'gewinnst' if win == 0 else 'gewinnt', L.fmt_cents(pot), rng.choice(HANDS))
    return dict(layout=layout, theme=theme, four_color=four, table_css=[W, H], street=street,
                hero=hero, board=board, button=button, seats=seats, hero_seat=hero_seat, pot=pot,
                bets=bets, lastact=lastact, to_act=to_act, win=win, result=result)


def _occluder_spec(rng, fraction):
    return dict(type=rng.choice(['panel', 'toast', 'cursor']) if fraction < 0.9 else rng.choice(['panel', 'toast']),
                pick=rng.randrange(1000), fraction=round(fraction, 3),
                side=rng.choice(['left', 'right', 'top', 'bottom']),
                extra=[rng.randint(4, 60), rng.randint(4, 40), rng.randint(4, 40)],
                tip=[round(rng.uniform(0.15, 0.85), 3), round(rng.uniform(0.1, 0.9), 3)])


def sample_conditions(rng, profile, condition=None):
    if profile == 'v4':
        # 0.4.0: Grundlage sind die Standard-Bildbedingungen; dazu genau eine neue Darstellungsvariante
        c = sample_conditions(rng, 'standard')
        c['condition'] = condition
        if condition in ('standard', 'standard_v'):
            pass
        elif condition.startswith('render_'):
            c['text_render'] = condition[len('render_'):]
        elif condition == 'dpr_fraktional':
            c['dpr'] = rng.choice([0.9, 1.1, 1.75, 2.25])
        elif condition == 'kontrast_gamma':
            c['gamma'] = round(rng.uniform(0.6, 1.5), 3)
            c['contrast'] = round(rng.uniform(0.55, 0.8), 3)
        elif condition == 'dpr_pruef':       # nur test4v: DPR-Werte, die in keinem anderen Split vorkommen
            c['dpr'] = rng.choice([1.2, 1.33, 1.6, 2.5])
        elif condition == 'gamma_pruef':     # nur test4v: Gamma außerhalb des dev4-Bereichs 0,6–1,5
            c['gamma'] = round(rng.uniform(0.5, 0.6), 3) if rng.random() < 0.5 else round(rng.uniform(1.5, 1.8), 3)
            c['contrast'] = round(rng.uniform(0.55, 0.8), 3)
        elif condition.startswith('sys_'):
            c['font_family'] = condition[len('sys_'):]
        elif condition == 'os_kombiniert':
            c.update(font_family=rng.choice(TEST_FAMILIES), text_render=rng.choice(RENDER_MODES),
                     dpr=rng.choice([1.0, 1.25, 1.5, 1.75]), jpeg=rng.randint(75, 90))
        else:
            raise ValueError('unbekannte Bedingung %r' % condition)
        return c
    if profile == 'neu':
        c = sample_conditions(rng, 'standard')
        c['condition'] = condition
        if condition == 'kontrast_sehr_niedrig':
            c.update(contrast=round(rng.uniform(0.35, 0.45), 3), brightness=round(rng.uniform(-0.08, 0.08), 3))
        elif condition == 'aufloesung_075':
            c['dpr'] = 0.75
        elif condition == 'aufloesung_3':
            c['dpr'] = 3.0
        elif condition == 'skalierung_neu':
            c['scale'] = round(rng.uniform(0.6, 0.75), 3) if rng.random() < 0.6 else round(rng.uniform(1.3, 1.6), 3)
        elif condition == 'kombiniert_neu':
            c.update(blur=0.6, jpeg=60, noise=4.0, contrast=0.8, brightness=0.04, scale=1.2)
        elif condition.startswith('schrift_'):
            c['font_pot'] = ALT_FONTS.get(condition) or _dmsans()
        elif condition != 'standard_neu':
            raise ValueError('unbekannte Bedingung %r' % condition)
        return c
    if profile == 'standard':
        c = dict(dpr=rng.choices([1.0, 1.25, 1.5, 2.0], [0.35, 0.2, 0.2, 0.25])[0],
                 scale=1.0 if rng.random() < 0.7 else round(rng.uniform(0.85, 1.15), 3),
                 blur=0.0 if rng.random() < 0.6 else round(rng.uniform(0.2, 0.7), 3),
                 contrast=round(rng.uniform(0.85, 1.15), 3), brightness=round(rng.uniform(-0.06, 0.06), 3),
                 noise=0.0 if rng.random() < 0.5 else round(rng.uniform(1.0, 5.0), 2),
                 jpeg=None if rng.random() < 0.5 else rng.randint(70, 95),
                 occlusion=[], anim=None, condition='standard')
        if rng.random() < 0.15:
            c['occlusion'] = [_occluder_spec(rng, rng.uniform(0.05, 0.35))]
        return c
    c = dict(dpr=rng.choice([1.0, 1.25, 1.5, 2.0]), scale=1.0, blur=0.0, contrast=1.0, brightness=0.0, noise=0.0,
             jpeg=None, occlusion=[], anim=None, condition=condition)
    if condition == 'aufloesung_niedrig':
        c['dpr'] = round(rng.uniform(0.7, 0.85), 3)
    elif condition == 'aufloesung_hoch':
        c['dpr'] = round(rng.uniform(2.5, 3.0), 3)
    elif condition == 'skalierung':
        c['scale'] = round(rng.uniform(0.6, 0.75), 3) if rng.random() < 0.6 else round(rng.uniform(1.3, 1.6), 3)
    elif condition == 'jpeg_stark':
        c['jpeg'] = rng.randint(25, 45)
    elif condition == 'kontrast_helligkeit':
        c['contrast'] = round(rng.uniform(0.5, 0.65), 3)
        c['brightness'] = round(rng.choice([-1, 1]) * rng.uniform(0.1, 0.2), 3)
    elif condition == 'rauschen_stark':
        c['noise'] = round(rng.uniform(9.0, 14.0), 2)
    elif condition == 'unschaerfe_stark':
        c['blur'] = round(rng.uniform(1.0, 1.6), 3)
    elif condition == 'verdeckung_stark':
        c['occlusion'] = [_occluder_spec(rng, 1.2 if rng.random() < 0.3 else rng.uniform(0.35, 0.95))
                          for _ in range(rng.choice([1, 2]))]
    elif condition == 'einblenden':
        c['anim'] = dict(p=round(rng.uniform(0.25, 0.7), 3))
    elif condition == 'kombiniert':
        c.update(blur=0.8, jpeg=55, noise=6.0, contrast=0.75, brightness=-0.05, scale=0.9)
    else:
        raise ValueError('unbekannte Bedingung %r' % condition)
    return c


def plate_rows(lay, d, me, theme):
    """Zeilen des Namensschilds (.plate) wie renderSeats(); liefert Liste (Höhe, Zeichenfunktion)."""
    th = L.THEMES[theme]
    ink, muted = L.hexrgb(th['ink']), L.hexrgb(th['muted'])
    pf = lay['plate_font']
    lh = 1.3
    rows = []

    def r1(v, x0, x1, top, hgt):
        bl = v.baseline(top, hgt, 'bold', lay['nm_font'])
        v.text(x0, bl, d['name'], 'bold', lay['nm_font'], ink)
        v.text(x1, bl, d['pos'], 'bold', lay['pos_font'], muted, anchor='rs')
    rows.append((lay['nm_font'] * lh, r1))

    def stk(v, x0, x1, top, hgt):
        bl = v.baseline(top, hgt, 'bold', pf)
        a = L.fmt_cents(d['stack'])
        v.text(x0, bl, a, 'bold', pf, ink, features=TNUM)
        xx = x0 + v.text_len(a + ' ', 'bold', pf, TNUM)
        bb = '%d BB' % round(d['stack'] / 100.0)
        v.text(xx, bl, bb, 'medium', pf * 0.833, muted, features=TNUM)
    rows.append((pf * lh, stk))
    hud2_lh = 1.3 if lay['hud2_font'] == 12 else 1.2
    if me:
        def sess(v, x0, x1, top, hgt):
            bl = v.baseline(top, hgt, 'semibold', lay['hud2_font'])
            val = d.get('session', 0)
            sign = '+' if val > 0 else ('−' if val < 0 else '±')
            v.text(x0, bl, 'Session ' + sign + L.fmt_cents(abs(val)), 'semibold', lay['hud2_font'], muted, features=TNUM)
        rows.append((lay['hud2_font'] * hud2_lh, sess))
    else:
        def hud(v, x0, x1, top, hgt):
            bl = v.baseline(top, hgt, 'regular', lay['hud_font'])
            xx = x0
            if lay['hud_label']:
                lbl = 'VPIP/PFR/3B '
                v.text(xx, bl, lbl, 'regular', lay['hud_font'], muted)
                xx += v.text_len(lbl, 'regular', lay['hud_font'])
            v.text(xx, bl, d.get('hud', '–/–/–'), 'bold', lay['hud_font'], ink, features=TNUM)
        rows.append((lay['hud_font'] * lh, hud))

        def hud2(v, x0, x1, top, hgt):
            lh2 = hgt / 2.0
            bl = v.baseline(top, lh2, 'regular', lay['hud2_font'])
            v.text(x0, bl, '%d H · unsicher ·' % d.get('hands', 0), 'regular', lay['hud2_font'], muted)
            bl2 = v.baseline(top + lh2, lh2, 'bold', lay['hud2_font'])
            v.text(x0, bl2, d.get('typ', 'unbekannt'), 'bold', lay['hud2_font'], ink)
        rows.append((2 * lay['hud2_font'] * hud2_lh, hud2))
    return rows


def render_scene(scene, cond):
    """Rendert die Szene und liefert (PIL-Bild RGB vor Bildstörungen, Sollwerte in Tisch-CSS-Koordinaten)."""
    s = cond['dpr']
    lay = L.LAYOUTS[scene['layout']]
    th = L.THEMES[scene['theme']]
    W, H = scene['table_css']
    four = scene['four_color']
    anim = cond.get('anim')
    img, cv = render_background(scene, s)
    cards = []  # (Gruppe, Slot, Karte|None, Box CSS)

    # ---------- Mitte: Pot, Board, Ergebnis ----------
    cw_, ch_ = lay['card']['board'][:2]
    pot_font = lay['pot_font']
    pot_h = pot_font * lay['pot_line'] + 2 * lay['pot_pad'][0]
    board_h = max(lay['board_min_h'], ch_ if scene['board'] else 0)
    show_result = bool(scene['result']) and lay['result']
    res_h = lay['result_font'] * 1.35 + 2 * lay['result_pad'][0]
    rows = [pot_h, board_h] + ([res_h] if show_result else [])
    total = sum(rows) + lay['center_gap'] * (len(rows) - 1)
    top = lay['center_top'] * H - total / 2.0
    cx = W / 2.0
    pot_text = 'Pot ' + L.fmt_cents(scene['pot'])
    tw = cv.text_len(pot_text, 'pot', pot_font, TNUM)
    pw = tw + 2 * lay['pot_pad'][1]
    px0, py0 = cx - pw / 2.0, top
    cv.alpha_shape(px0, py0, px0 + pw, py0 + pot_h, (0, 0, 0), 0.30,
                   lambda v: v.rrect(px0, py0, px0 + pw, py0 + pot_h, pot_h / 2.0, fill=255))
    bl = cv.baseline(py0 + lay['pot_pad'][0], pot_font * lay['pot_line'], 'pot', pot_font)
    cv.text(cx, bl, pot_text, 'pot', pot_font, L.hexrgb(L.COLORS['center_text']), anchor='ms', features=TNUM)
    pot_box = (px0, py0, px0 + pw, py0 + pot_h)
    by0 = top + pot_h + lay['center_gap']
    n = len(scene['board'])
    if n:
        bw = n * cw_ + (n - 1) * lay['board_gap']
        x = cx - bw / 2.0
        for k, c in enumerate(scene['board']):
            bx = draw_card_anim(cv, x, by0, lay['card']['board'], c, four, anim)
            cards.append(('board', k, c, bx))
            x += cw_ + lay['board_gap']
    if show_result:
        ry0 = by0 + board_h + lay['center_gap']
        rf = lay['result_font']
        rw = min(cv.text_len(scene['result'], 'regular', rf, TNUM) + 2 * lay['result_pad'][1], min(0.62 * W, 480))
        rx0 = cx - rw / 2.0
        cv.alpha_shape(rx0, ry0, rx0 + rw, ry0 + res_h, (0, 0, 0), 0.32,
                       lambda v: v.rrect(rx0, ry0, rx0 + rw, ry0 + res_h, 10, fill=255))
        bl = cv.baseline(ry0 + lay['result_pad'][0], rf * 1.35, 'regular', rf)
        cv.text(cx, bl, scene['result'], 'regular', rf, L.hexrgb(L.COLORS['center_text']), anchor='ms', features=TNUM)

    # ---------- Plätze ----------
    pwid = lay['plate_w']
    for i in range(6):
        me = i == 0
        d = scene['hero_seat'] if me else scene['seats'][i]
        state = 'active' if me else d['state']
        rws = plate_rows(lay, d, me, scene['theme'])
        ph = 2 * lay['plate_pad'][0] + sum(r[0] for r in rws) + (len(rws) - 1) * 1 + 2
        sx, sy = lay['seats'][i][0] * W, lay['seats'][i][1] * H
        x0, y0 = sx - pwid / 2.0, sy - ph / 2.0
        x1, y1 = x0 + pwid, y0 + ph
        folded = state == 'folded'
        act = scene['to_act'] == i
        winner = scene['win'] == i

        def plate(v, x0=x0, y0=y0, x1=x1, y1=y1, rws=rws, me=me, act=act, winner=winner, i=i, d=d, state=state):
            sha = th['shadow_a']
            v.alpha_shape(x0 - 3, y0 + 2, x1 + 3, y1 + 8, (0, 0, 0), sha * 0.45,
                          lambda m: m.rrect(x0 - 2, y0 + 3, x1 + 2, y1 + 7, 14, fill=255))
            if act:
                v.alpha_shape(x0 - 10, y0 - 10, x1 + 10, y1 + 10, L.hexrgb(L.COLORS['active']), 0.25,
                              lambda m: m.rrect(x0 - 10, y0 - 10, x1 + 10, y1 + 10, 20, fill=255))
                v.rrect(x0 - 4, y0 - 4, x1 + 4, y1 + 4, 15, outline=L.hexrgb(L.COLORS['active']), width=3)
            if winner:
                v.rrect(x0 - 3, y0 - 3, x1 + 3, y1 + 3, 14, fill=L.hexrgb(L.COLORS['good']))
            v.rrect(x0, y0, x1, y1, 12, fill=L.hexrgb(th['panel']),
                    outline=L.hexrgb(th['muted'] if me else th['line']), width=1)
            yy = y0 + 1 + lay['plate_pad'][0]
            for hgt, fn in rws:
                fn(v, x0 + 1 + lay['plate_pad'][1], x1 - 1 - lay['plate_pad'][1], yy, hgt)
                yy += hgt + 1
            # Marker D/SB/BB
            mk = None
            if scene['button'] == i:
                mk = ('D', 'chip_d')
            elif (scene['button'] + 1) % 6 == i:
                mk = ('SB', 'chip_sb')
            elif (scene['button'] + 2) % 6 == i:
                mk = ('BB', 'chip_bb')
            if mk:
                side, off = lay['chip_side'][i]
                mx0 = x0 - off if side == 'left' else x1 + off - 24
                my0 = (y0 + y1) / 2.0 - 12
                v.alpha_shape(mx0, my0 + 1, mx0 + 24, my0 + 27, (0, 0, 0), 0.25, lambda m: m.ellipse(mx0, my0 + 2, mx0 + 24, my0 + 26, fill=255))
                v.ellipse(mx0, my0, mx0 + 24, my0 + 24, fill=L.hexrgb(L.COLORS[mk[1] + '_bg']))
                fsz = 13 if mk[0] == 'D' else 11
                v.text(mx0 + 12, v.baseline(my0, 24, 'rank', fsz), mk[0], 'rank', fsz, L.hexrgb(L.COLORS[mk[1] + '_fg']), anchor='ms')
            la = scene['lastact'].get(i)
            if la:
                lw = v.text_len(la, 'semibold', 12) + 18
                lh_ = 12 * 1.3 + 2
                lx1 = x1 - 8
                ly0 = (y1 + 12 - lh_) if i == 0 else (y0 - 12)
                v.rrect(lx1 - lw, ly0, lx1, ly0 + lh_, lh_ / 2.0, fill=L.hexrgb(L.COLORS['lastact_bg']))
                v.text(lx1 - lw / 2.0, v.baseline(ly0 + 1, 12 * 1.3, 'semibold', 12), la, 'semibold', 12, (255, 255, 255), anchor='ms', features=TNUM)
        cv.group(x0 - 40, y0 - 20, x1 + 40, y1 + 20, 0.72 if folded else 1.0, plate)

        # Karten des Platzes (.hole)
        hole = None
        if me:
            hole = [(c, 'lg') for c in scene['hero']]
        elif state == 'active':
            hole = [(None, 'normal'), (None, 'normal')]
        elif state == 'shown':
            hole = [(c, 'normal') for c in d['cards']]
        if hole:
            size = lay['card'][hole[0][1]]
            cw, ch = size[0], size[1]
            hw = 2 * cw + lay['hole_gap']
            place, off = lay['hole_place'][i]
            if place == 'above':
                hx, hy = sx - hw / 2.0, y0 - off - ch
            elif place == 'below':
                hx, hy = sx - hw / 2.0, y1 + off
            elif place == 'right':
                hx, hy = x1 + off, sy - ch / 2.0
            else:
                hx, hy = x0 - off - hw, sy - ch / 2.0
            grp = 'hero' if me else 's%d' % i
            for k, (c, _) in enumerate(hole):
                bx = draw_card_anim(cv, hx + k * (cw + lay['hole_gap']), hy, size, c, four, anim)
                cards.append((grp, k, c if c is not None else -1, bx))

    # Maske aller Elemente, die über Karten liegen (Einsätze z-index 4, Verdeckungen) – für den verdeckten Anteil
    occ_mask = Image.new('L', img.size, 0)
    om = Canvas(occ_mask, s)
    om.ox, om.oy = cv.ox, cv.oy

    # ---------- Einsätze (.bet, z-index 4) ----------
    for i, amt in sorted(scene['bets'].items()):
        bxc, byc = lay['bets'][i][0] * W, lay['bets'][i][1] * H
        txt = L.fmt_cents(amt)
        tw = cv.text_len(txt, 'regular', 13, TNUM)
        bw_ = 9 + 10 + 6 + tw + 9
        bh_ = 13 * 1.45 + 4
        bx0, by0_ = bxc - bw_ / 2.0, byc - bh_ / 2.0
        cv.alpha_shape(bx0, by0_, bx0 + bw_, by0_ + bh_, (0, 0, 0), 0.45,
                       lambda v: v.rrect(bx0, by0_, bx0 + bw_, by0_ + bh_, bh_ / 2.0, fill=255))
        cyc = by0_ + bh_ / 2.0
        cv.ellipse(bx0 + 9, cyc - 5, bx0 + 19, cyc + 5, fill=(255, 255, 255))
        cv.ellipse(bx0 + 11, cyc - 3, bx0 + 17, cyc + 3, fill=L.hexrgb(L.COLORS['accent']))
        cv.text(bx0 + 25, cv.baseline(by0_ + 2, 13 * 1.45, 'regular', 13), txt, 'regular', 13, (255, 255, 255), features=TNUM)
        om.rrect(bx0, by0_, bx0 + bw_, by0_ + bh_, bh_ / 2.0, fill=255)

    # ---------- Verdeckungen (Hinweisfeld, Toast, Mauszeiger) ----------
    face = [c for c in cards if c[2] is not None and c[2] >= 0]
    occ_log = []
    for spec in cond.get('occlusion') or []:
        if not face:
            break
        tgt = face[spec['pick'] % len(face)]
        x0, y0, x1, y1 = tgt[3]
        w, h = x1 - x0, y1 - y0
        f = spec['fraction']
        e1, e2, e3 = spec['extra']
        if spec['type'] == 'cursor':
            tx, ty = x0 + spec['tip'][0] * w, y0 + spec['tip'][1] * h
            pts = [(0, 0), (0, 17), (4.2, 13.2), (7, 19.5), (9.6, 18.4), (6.9, 12.3), (12.3, 12.3)]

            def cur(v, tx=tx, ty=ty, fill=0, outline=255):
                P = [v.px(tx + a, ty + b) for a, b in pts]
                v.draw.polygon(P, fill=fill, outline=outline, width=max(1, int(round(v.s))))
            cur(cv, fill=(0, 0, 0), outline=(255, 255, 255))
            cur(om, fill=255, outline=255)
            occ_log.append(dict(type='cursor', target=[tgt[0], tgt[1]]))
            continue
        if f >= 1.0:
            ox0, oy0, ox1, oy1 = x0 - e2 / 4.0 - 3, y0 - e3 / 4.0 - 3, x1 + e1 / 4.0 + 3, y1 + e3 / 4.0 + 3
        elif spec['side'] == 'left':
            ox0, oy0, ox1, oy1 = x0 - e1, y0 - e2, x0 + f * w, y1 + e3
        elif spec['side'] == 'right':
            ox0, oy0, ox1, oy1 = x1 - f * w, y0 - e2, x1 + e1, y1 + e3
        elif spec['side'] == 'top':
            ox0, oy0, ox1, oy1 = x0 - e2, y0 - e1, x1 + e3, y0 + f * h
        else:
            ox0, oy0, ox1, oy1 = x0 - e2, y1 - f * h, x1 + e3, y1 + e1
        if spec['type'] == 'panel':
            cv.rrect(ox0, oy0, ox1, oy1, 10, fill=L.hexrgb(th['panel']), outline=L.hexrgb(th['line']), width=1)
            txtc = L.hexrgb(th['muted'])
        else:
            cv.rrect(ox0, oy0, ox1, oy1, 12, fill=L.hexrgb(th['ink']))
            txtc = L.hexrgb(th['panel'])
        if oy1 - oy0 > 20 and ox1 - ox0 > 40:
            cv.text(ox0 + 8, cv.baseline(oy0 + 4, 14 * 1.45, 'regular', 13), 'Hinweis', 'regular', 13, txtc)
        om.rrect(ox0, oy0, ox1, oy1, 10, fill=255)
        occ_log.append(dict(type=spec['type'], target=[tgt[0], tgt[1]]))

    truth = dict(cards=cards, pot=dict(cents=scene['pot'], text=L.fmt_cents(scene['pot']), box=pot_box),
                 occ_mask=occ_mask, occ_log=occ_log, offset=(-cv.ox, -cv.oy))
    return img, truth


def degrade(img, cond, seed):
    """Bildbedingungen in fester Reihenfolge: Skalierung, Unschärfe, Kontrast/Helligkeit, Rauschen (JPEG beim Speichern)."""
    f = cond['scale']
    if abs(f - 1.0) > 1e-9:
        img = img.resize((max(1, int(round(img.width * f))), max(1, int(round(img.height * f)))), Image.BILINEAR)
    if cond['blur'] > 0:
        img = img.filter(ImageFilter.GaussianBlur(cond['blur']))
    if cond['contrast'] != 1.0 or cond['brightness'] != 0.0 or cond['noise'] > 0 or cond.get('gamma'):
        arr = np.asarray(img, np.float32)
        if cond.get('gamma'):   # 0.4.0: abweichende Anzeige-/Aufnahme-Gammakurve
            arr = 255.0 * (arr / 255.0) ** float(cond['gamma'])
        arr = (arr - 128.0) * cond['contrast'] + 128.0 + cond['brightness'] * 255.0
        if cond['noise'] > 0:
            arr = arr + np.random.default_rng(seed).normal(0.0, cond['noise'], arr.shape).astype(np.float32)
        img = Image.fromarray(np.clip(np.rint(arr), 0, 255).astype(np.uint8), 'RGB')
    return img


def encode(img, cond):
    buf = io.BytesIO()
    if cond.get('jpeg'):
        img.save(buf, 'JPEG', quality=int(cond['jpeg']))
        return buf.getvalue(), 'jpg'
    img.save(buf, 'PNG', compress_level=1)
    return buf.getvalue(), 'png'


def pixel_sha(img):
    a = np.ascontiguousarray(np.asarray(img.convert('RGB'), np.uint8))
    return hashlib.sha256(('%dx%d|' % (a.shape[1], a.shape[0])).encode() + a.tobytes()).hexdigest()


def make_entry(split, seed, index, profile, condition=None):
    """Erzeugt Bildbytes und Manifesteintrag für ein Bild – deterministisch aus (split, seed, index)."""
    rng = random.Random('pai-vision-v1|%s|%d|%d' % (split, seed, index))
    scene = sample_scene(rng)
    cond = sample_conditions(rng, profile, condition)
    noise_seed = rng.getrandbits(63)
    OVERRIDE.clear()
    RENDER.clear()
    if cond.get('font_pot'):
        OVERRIDE['pot'] = cond['font_pot']
    if cond.get('font_family'):
        OVERRIDE.update(family_override(cond['font_family']))
    if cond.get('text_render'):
        RENDER['mode'] = cond['text_render']
    try:
        img, truth = render_scene(scene, cond)
    finally:
        OVERRIDE.clear()
        RENDER.clear()
    s = cond['dpr']
    f = cond['scale']
    ox, oy = truth['offset']
    occ = None
    if truth['occ_mask'] is not None:
        occ = np.asarray(truth['occ_mask'], np.float32) / 255.0
    out_cards = []
    pix = [(x0 * s + ox, y0 * s + oy, x1 * s + ox, y1 * s + oy) for _, _, _, (x0, y0, x1, y1) in truth['cards']]
    for ci, (grp, slot, c, _) in enumerate(truth['cards']):
        X0, Y0, X1, Y1 = pix[ci]
        a, b_ = int(round(Y0)), int(round(Y1))
        c0, c1 = int(round(X0)), int(round(X1))
        m = np.zeros((max(1, b_ - a), max(1, c1 - c0)), np.float32)
        if occ is not None:
            reg = occ[max(0, a):max(0, b_), max(0, c0):max(0, c1)]
            m[:reg.shape[0], :reg.shape[1]] = reg
        # später gezeichnete Karten (Plätze liegen über der Tischmitte) verdecken ebenfalls
        for P in pix[ci + 1:]:
            ra0, ra1 = int(round(P[1])) - a, int(round(P[3])) - a
            rb0, rb1 = int(round(P[0])) - c0, int(round(P[2])) - c0
            if ra1 > 0 and rb1 > 0 and ra0 < m.shape[0] and rb0 < m.shape[1]:
                m[max(0, ra0):ra1, max(0, rb0):rb1] = 1.0
        frac = float(m.mean())
        bb = [int(round(X0 * f)), int(round(Y0 * f)), int(round(X1 * f)), int(round(Y1 * f))]
        if c == -1:
            out_cards.append([grp, slot, 'back', None, bb, round(frac, 3)])
        else:
            out_cards.append([grp, slot, L.RANK_CODES[c >> 2], L.SUIT_CODES[c & 3], bb, round(frac, 3)])
    px0, py0, px1, py1 = truth['pot']['box']
    pot_bb = [int(round((px0 * s + ox) * f)), int(round((py0 * s + oy) * f)),
              int(round((px1 * s + ox) * f)), int(round((py1 * s + oy) * f))]
    # Pot verdeckt durch Einsätze/Verdeckungen (Maske) oder darüberliegende Karten eines Platzes (schmale Tische)
    pa, pb, pc, pd = int(round(py0 * s + oy)), int(round(py1 * s + oy)), int(round(px0 * s + ox)), int(round(px1 * s + ox))
    pm = np.zeros((max(1, pb - pa), max(1, pd - pc)), np.float32)
    if occ is not None:
        reg = occ[max(0, pa):max(0, pb), max(0, pc):max(0, pd)]
        pm[:reg.shape[0], :reg.shape[1]] = reg
    for grp, slot, c, (x0, y0, x1, y1) in truth['cards']:
        if grp == 'board':
            continue
        a0, a1 = int(round(y0 * s + oy)) - pa, int(round(y1 * s + oy)) - pa
        b0, b1 = int(round(x0 * s + ox)) - pc, int(round(x1 * s + ox)) - pc
        if a1 > 0 and b1 > 0 and a0 < pm.shape[0] and b0 < pm.shape[1]:
            pm[max(0, a0):a1, max(0, b0):b1] = 1.0
    pot_occ = float(pm.mean())
    final = degrade(img, cond, noise_seed)
    data, ext = encode(final, cond)
    if ext == 'jpg':
        decoded = Image.open(io.BytesIO(data))
        decoded.load()
    else:
        decoded = final
    seats_desc = {str(k): v['state'] for k, v in scene['seats'].items()}
    entry = dict(
        id='%s-%05d' % (split, index), split=split, file='%s/%s-%05d.%s' % (split, split, index, ext),
        sha256=hashlib.sha256(data).hexdigest(), sha256_pixels=pixel_sha(decoded), size=[final.width, final.height],
        scene=dict(layout=scene['layout'], theme=scene['theme'], four_color=scene['four_color'],
                   table_css=scene['table_css'], street=scene['street'], button=scene['button'], seats=seats_desc),
        cond=dict(cond, noise_seed=noise_seed, occlusion_applied=truth['occ_log']),
        truth=dict(cards=out_cards, pot=dict(cents=truth['pot']['cents'], text=truth['pot']['text'], box=pot_bb,
                                             occluded=round(pot_occ, 3))),
    )
    return data, entry, decoded


def iter_split(name, limit=None):
    sp = SPLITS[name]
    n = sp['count'] if limit is None else min(limit, sp['count'])
    if sp['profile'] == 'v4':
        conds = [c for c, k in sp['plan'] for _ in range(k)]
        order = range(n) if limit is None else sorted(range(len(conds)), key=lambda i: (i % 7, i))[:n]
        for i in order:
            yield i, conds[i]
        return
    for i in range(n):
        cond = None
        if sp['profile'] in ('robust', 'neu'):
            CL = ROBUST_CONDITIONS if sp['profile'] == 'robust' else sp.get('conditions', NEW_CONDITIONS)
            per = sp['per_condition']
            if limit is not None:  # Probelauf: Bedingungen gleichmäßig verteilen
                cond = CL[i % len(CL)]
                idx = (i % len(CL)) * per + i // len(CL)
            else:
                cond = CL[i // per]
                idx = i
            yield idx, cond
        else:
            yield i, None


def write_manifest(path, header, entries):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as fh:
        head = json.dumps(header, ensure_ascii=False, indent=1)
        fh.write(head[:-2] + ',\n "images": [\n')
        fh.write(',\n'.join(json.dumps(e, ensure_ascii=False, separators=(',', ':')) for e in entries))
        fh.write('\n ]\n}\n')
    os.replace(tmp, path)


def manifest_header():
    return dict(
        format=L.DATASET_FORMAT, dataset_version='v1', generator='vision/generate.py', generator_version=GENERATOR_VERSION,
        module_version=L.MODULE_VERSION,
        surface='PokerTrainer 2.0 – Tischansicht (eigene Trainingsoberfläche; nachgebildet aus assets/css/app.css und assets/js/ui/app.js)',
        fonts=L.font_fingerprint(), font_note=L.FONT_NOTE,
        library_versions=dict(pillow=__import__('PIL').__version__, numpy=np.__version__),
        splits={k: dict(v) for k, v in SPLITS.items()}, robust_conditions=ROBUST_CONDITIONS,
        seed_rule="random.Random('pai-vision-v1|<split>|<seed>|<index>'); Robustheit: index = Bedingungsnummer*30 + laufende Nummer",
        truth_format=dict(cards='[Gruppe, Slot, Rang (2-9,T,J,Q,K,A) oder "back", Farbe (c,d,h,s) oder null, Box [x0,y0,x1,y1] in Bildpixeln (x1,y1 exklusiv), verdeckter Anteil 0-1]',
                          groups='board, hero, s1-s5 (Plätze wie im PokerTrainer, s0 = hero)',
                          pot='cents (ganzzahlig), text wie PT.util.fmt, box der Pot-Pille, occluded'),
        sha256='SHA-256 der Bilddatei; sha256_pixels = SHA-256 über "BxH|" + RGB-Rohdaten (unabhängig vom PNG-Encoder)',
        images_location='nicht im Repository; Standard tests/results/vision/tmp/images (gitignored)',
        usage='Nur Forschung an der eigenen Trainingsoberfläche (siehe docs/module/B_Computer_Vision_Research.md, „Zulässiger Nutzungsumfang“).',
        v4=dict(note='0.4.0: Darstellung des eigenen Trainers unter anderen Systemschriften (alle system-ui-Texte) und Textglättungen; '
                     'Entwicklungsschriften nur in dev4, Prüfschriften nur in test4v',
                font_families=families_fingerprint(), dev_families=DEV_FAMILIES, test_families=TEST_FAMILIES,
                key_weight=KEY_WEIGHT, render_modes=RENDER_MODES),
    )


def build(out_dir, manifest_path, splits, limit=None, quiet=False, budget_s=None):
    """Erzeugt die Bilder. 0.4.0: fortsetzbar – je Bild wird der Manifesteintrag neben dem Bild abgelegt
    (`<bild>.entry.json`, nicht versioniert); vorhandene Bilder mit passender Prüfsumme werden übernommen.
    Mit budget_s endet der Lauf nach dieser Zeit ohne Manifest (Rückgabe None) und wird später fortgesetzt."""
    entries = []
    t0 = time.time()
    for sp in splits:
        prof = SPLITS[sp]['profile']
        for idx, cond in iter_split(sp, limit):
            side = os.path.join(out_dir, sp, '%s-%05d.entry.json' % (sp, idx))
            entry = None
            if os.path.exists(side):
                with open(side, encoding='utf-8') as fh:
                    cached = json.load(fh)
                p = os.path.join(out_dir, cached['file'])
                if os.path.exists(p):
                    with open(p, 'rb') as fh:
                        if hashlib.sha256(fh.read()).hexdigest() == cached['sha256']:
                            entry = cached
            if entry is None:
                if budget_s is not None and time.time() - t0 > budget_s:
                    print('Zeitbudget erreicht nach %d Bildern; erneut aufrufen zum Fortsetzen' % len(entries), flush=True)
                    return None, entries
                data, entry, _ = make_entry(sp, SPLITS[sp]['seed'], idx, prof, cond)
                p = os.path.join(out_dir, entry['file'])
                os.makedirs(os.path.dirname(p), exist_ok=True)
                with open(p, 'wb') as fh:
                    fh.write(data)
                if sp in NEW_SPLITS_04:
                    with open(side + '.tmp', 'w', encoding='utf-8') as fh:
                        json.dump(entry, fh, ensure_ascii=False)
                    os.replace(side + '.tmp', side)
            entries.append(entry)
            if not quiet and len(entries) % 100 == 0:
                print('  %d Bilder, %.1f s' % (len(entries), time.time() - t0), flush=True)
    header = manifest_header()
    header['count'] = len(entries)
    header['limit'] = limit
    if manifest_path:
        write_manifest(manifest_path, header, entries)
    return header, entries


def load_manifest(path):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def verify(manifest_path, per_split):
    """Erzeugt die ersten N Bilder je Split neu und vergleicht die Prüfsummen mit dem Manifest."""
    man = load_manifest(manifest_path)
    by_split = {}
    for e in man['images']:
        by_split.setdefault(e['split'], []).append(e)
    ok = bad = 0
    for sp, lst in by_split.items():
        for e in lst[:per_split]:
            idx = int(e['id'].rsplit('-', 1)[1])
            data, entry, _ = make_entry(sp, SPLITS[sp]['seed'], idx, SPLITS[sp]['profile'],
                                        e['cond'].get('condition') if SPLITS[sp]['profile'] != 'standard' else None)
            same = entry['sha256'] == e['sha256'] and entry['sha256_pixels'] == e['sha256_pixels'] and entry['truth'] == e['truth']
            ok += same
            bad += not same
            if not same:
                print('Abweichung:', e['id'])
    return ok, bad


def write_samples(dst):
    """Wenige kleine Beispielbilder (≤ 10) für die Dokumentation."""
    os.makedirs(dst, exist_ok=True)
    plan = [('beispiel-desktop-hell', 'standard', None, dict(layout='desktop', theme='light', four_color=False, street='flop')),
            ('beispiel-desktop-dunkel-vierfarbig', 'standard', None, dict(layout='desktop', theme='dark', four_color=True, street='showdown')),
            ('beispiel-smartphone-hell', 'standard', None, dict(layout='mobile', theme='light', four_color=False, street='river')),
            ('beispiel-robust-unschaerfe', 'robust', 'unschaerfe_stark', None),
            ('beispiel-robust-verdeckung', 'robust', 'verdeckung_stark', None),
            ('beispiel-robust-einblenden', 'robust', 'einblenden', None)]
    meta = []
    for name, prof, condn, want in plan:
        for k in range(500):
            rng = random.Random('pai-vision-v1|samples|%s|%d' % (name, k))
            scene = sample_scene(rng)
            if want and any(scene[a] != b for a, b in want.items()):
                continue
            if scene['layout'] == 'desktop':
                scene['table_css'] = [640, 430]
            cond = sample_conditions(rng, prof, condn)
            cond['dpr'] = 1.0
            if prof == 'standard':
                cond.update(scale=1.0, blur=0.0, contrast=1.0, brightness=0.0, noise=0.0, jpeg=None, occlusion=[])
            img, truth = render_scene(scene, cond)
            img = degrade(img, cond, 7)
            p = os.path.join(dst, name + '.png')
            img.save(p, 'PNG', optimize=True)
            with open(p, 'rb') as fh:
                sha = hashlib.sha256(fh.read()).hexdigest()
            meta.append(dict(file=name + '.png', sha256=sha, seed='pai-vision-v1|samples|%s|%d' % (name, k),
                             layout=scene['layout'], theme=scene['theme'], four_color=scene['four_color'],
                             street=scene['street'], condition=cond.get('condition'),
                             hero=[card_str(c) for c in scene['hero']], board=[card_str(c) for c in scene['board']],
                             pot=L.fmt_cents(scene['pot'])))
            break
    with open(os.path.join(dst, 'samples.json'), 'w', encoding='utf-8') as fh:
        json.dump(dict(note='Kleine Beispielbilder (DPR 1) der nachgebildeten PokerTrainer-Tischansicht; nur zur Anschauung.',
                       samples=meta), fh, ensure_ascii=False, indent=1)
    return meta


def main(argv=None):
    ap = argparse.ArgumentParser(description='Synthetischer Referenzdatensatz der eigenen PokerTrainer-Oberfläche (Modul B)')
    ap.add_argument('--out', default=DEFAULT_OUT, help='Zielordner der Bilder (nicht im Repository)')
    ap.add_argument('--manifest', default=DEFAULT_MANIFEST)
    ap.add_argument('--splits', default='train,val,test,robust')
    ap.add_argument('--limit', type=int, default=None, help='höchstens N Bilder je Split (Probelauf, eigenes Manifest verwenden)')
    ap.add_argument('--verify', type=int, default=None, help='N Bilder je Split neu erzeugen und mit dem Manifest vergleichen')
    ap.add_argument('--samples', default=None, help='Beispielbilder in diesen Ordner schreiben (z. B. vision/samples)')
    ap.add_argument('--budget', type=float, default=None, help='0.4.0: nach N Sekunden ohne Manifest enden (fortsetzbar, nur Splits dev4/test4s/test4v)')
    a = ap.parse_args(argv)
    if a.samples:
        meta = write_samples(a.samples)
        print('Beispielbilder:', len(meta))
        return 0
    if a.verify is not None:
        ok, bad = verify(a.manifest, a.verify)
        print('Reproduzierbarkeit: %d identisch, %d abweichend' % (ok, bad))
        return 1 if bad else 0
    t0 = time.time()
    header, entries = build(a.out, a.manifest, [s.strip() for s in a.splits.split(',') if s.strip()], a.limit, budget_s=a.budget)
    if header is None:
        return 3
    print('%d Bilder in %.1f s erzeugt; Manifest: %s' % (len(entries), time.time() - t0, a.manifest))
    return 0


if __name__ == '__main__':
    sys.exit(main())
