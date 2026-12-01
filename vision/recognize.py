#!/usr/bin/env python3
"""Modul B – Erkenner für Bilder der eigenen PokerTrainer-Tischansicht (offline).

Ablauf: Filz finden -> Tischrechteck (bekannte CSS-Geometrie) -> Kartenflächen per Farbsegmentierung
-> Rang- und Farb-Glyphen normieren -> Klassifikation (Template-Matching, logistische Regression oder kNN)
-> Sicherheit je Merkmal (temperaturskalierte Softmax) -> „nicht erkannt“ unter der Schwelle -> Positionen/Slots
-> Pot-Zeile lesen (Ziffernglyphen, Formatprüfung).

Arbeitet ausschließlich mit Bilddateien (eigener Generator oder vom Nutzer berechtigt aufgezeichnete Bilder des
eigenen Trainers). Keine Bildschirmaufnahme, keine Schnittstelle zum Coach oder zur Strategie-Engine.

Aufruf:
  python3 vision/recognize.py BILD.png [--model PFAD] [--method logreg|template|knn] [--json]
Das Modell entsteht mit `python3 vision/evaluate.py` (Training auf dem Trainingssplit).
"""
import argparse
import json
import os
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pt_layout as L  # noqa: E402

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 0.4.0: Merkmalsversion 2 (Pot-Glyphen hochskaliert segmentiert, Topologie-Merkmale) ⇒ eigene Modelldatei;
# model-v1.npz (0.2.0/0.3.0) bleibt unverändert liegen.
DEFAULT_MODEL = os.path.join(REPO, 'tests', 'results', 'vision', 'tmp', 'model-v2.npz')
FEATURE_VERSION = 2
MAP = 20                     # Kantenlänge der normierten Glyphenkarte
POT_UP = 32                  # 0.4.0: Ziel-Versalhöhe (px) der Pot-Zeile nach Hochskalierung
POT_GEOM = slice(MAP * MAP, MAP * MAP + 4)        # Breite/Höhe/Lage relativ zur Zeilenhöhe
POT_TOPO = slice(MAP * MAP + 4, MAP * MAP + 11)   # Topologie: Löcher (0/1/≥2), Lage/Höhe/Fläche des größten, Lage des zweiten
DIGITS = '0123456789'
# 0.4.0: Geometrie der Pot-Zeile der Trainerschrift (Inter Bold, Tabellenziffern), gemessen an richtig segmentierten
# Zeilen des Trainingssplits (vision/_dev, nur train): Wortlücke „Pot“|Zahl ≥ 0,31, Lücken innerhalb der Wörter ≤ 0,21,
# Ziffernabstand Median 0,867, Ziffernbreite (ohne 1) Median 0,765, Breiten P/o/t 0,75/0,74/0,47 – alles relativ zur Versalhöhe.
POT_WORD_GAP = 0.26
POT_WORD_W = (1.2, 2.8)      # Breite des Worts „Pot“ (Training ≈ 2,0)
POT_WORD_CUTS = [0.375, 0.76]  # Grenzen P|o und o|t als Anteil der Wortbreite
POT_PITCH = 0.867
POT_DIGIT_W = 0.765
POT_PUNCT_TAIL = 0.17        # Mindestbreite eines abgetrennten Satzzeichens (Komma/Punkt ≈ 0,27)
POT_PUNCT_EXCESS = 0.2       # Mindestüberbreite der Komponente gegenüber ihren Ziffern
RANK_SPLIT = 0.42            # Trennzeile Rang/Farbsymbol relativ zur Kartenhöhe
TASKS = {'rank': L.RANK_CODES, 'suit': L.SUIT_CODES, 'pot': L.POT_GLYPHS}
METHODS = ['template', 'logreg', 'knn']
STRUCT8 = np.ones((3, 3), bool)

# Bereichsgrenzen für die Zuordnung zu Positionen (relativ zum Tischrechteck), aus pt_layout abgeleitet
ZONES = {'desktop': dict(board_du=0.25, board_v=(0.36, 0.60), hero_du=0.10, hero_v=0.60, s3_v=0.36, pitch=56 / 50.0, exp_pot_v=0.40),
         'mobile': dict(board_du=0.26, board_v=(0.36, 0.60), hero_du=0.10, hero_v=0.60, s3_v=0.36, pitch=38 / 35.0, exp_pot_v=0.43)}


def load_image(src):
    if isinstance(src, np.ndarray):
        return src
    img = Image.open(src)
    img.load()
    return np.asarray(img.convert('RGB'), np.uint8)


def lum(a):
    a = a.astype(np.float32)
    return 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]


# --------------------------------------------------------------------------------------------
# Tisch und Kartenflächen
# --------------------------------------------------------------------------------------------
def find_table(a):
    h, w = a.shape[:2]
    k = max(1, int(round(max(w, h) / 500.0)))
    hh, ww = h // k, w // k
    if hh < 10 or ww < 10:
        return None
    sm = a[:hh * k, :ww * k].astype(np.float32).reshape(hh, k, ww, k, 3).mean(axis=(1, 3))
    r, g, b = sm[..., 0], sm[..., 1], sm[..., 2]
    # Filzfarbton (blaugrün): (G-B) ≈ 0,2·(G-R); invariant gegen Kontrast/Helligkeit. Grüne Gewinner-Umrandung
    # (#1d7f47) und grüne Kreuz-Symbole (vierfarbiges Deck) liegen bei ≈ 0,6 und werden ausgeschlossen.
    gr = g - r
    mask = (gr > 15) & (g - b < 0.4 * gr) & (g - b > -0.15 * gr)
    mask = ndi.binary_opening(mask, structure=STRUCT8, iterations=1)
    lab, n = ndi.label(mask)
    if n == 0:
        return None
    sizes = ndi.sum(mask, lab, np.arange(1, n + 1))
    i = int(np.argmax(sizes)) + 1
    if sizes[i - 1] < 0.02 * mask.size:
        return None
    objs = ndi.find_objects(lab)
    sl = objs[i - 1]
    ey, ex = 0.05 * (sl[0].stop - sl[0].start), 0.05 * (sl[1].stop - sl[1].start)
    keep = [i]
    for j, o in enumerate(objs):   # durch Namensschilder/Karten abgetrennte Filzstücke wieder hinzunehmen
        if j + 1 == i or o is None or sizes[j] < 0.003 * sizes[i - 1]:
            continue
        if o[0].start < sl[0].stop + ey and o[0].stop > sl[0].start - ey and o[1].start < sl[1].stop + ex and o[1].stop > sl[1].start - ex:
            keep.append(j + 1)
    comp = np.isin(lab, keep)
    ys, xs = np.nonzero(comp)
    X, Y = (xs + 0.5) * k, (ys + 0.5) * k
    # Layout aus den sichtbaren Ausdehnungen: Desktop-Filz 1,45–1,66 breit wie hoch, Smartphone 0,75–1,05
    # (dort verdecken Namensschilder oben/unten Teile, das Verhältnis wird eher größer)
    layout = 'desktop' if (X.max() - X.min() + k) / (Y.max() - Y.min() + k) > 1.3 else 'mobile'
    fx0, fx1, fy0, fy1 = _fit_stadium(X, Y, k, horizontal=(layout == 'desktop'))
    tb = L.table_from_felt(layout, fx0, fy0, fx1, fy1)
    felt_L = float(np.median(lum(sm)[comp]))
    return dict(layout=layout, felt=[int(round(v)) for v in (fx0, fy0, fx1, fy1)], table=[float(v) for v in tb], felt_L=felt_L)


def _fit_stadium(X, Y, k, horizontal):
    """Engste Stadion-Form (border-radius:999px), die alle sichtbaren Filzpixel enthält.

    Jedes sichtbare Filzpixel liefert eine Schranke für die Lage des runden Endes; das Minimum (bzw. Maximum)
    über alle Pixel ergibt das wahre Ende, sobald irgendwo ein Randpixel sichtbar ist – auch wenn
    Namensschilder den äußersten Punkt verdecken."""
    h2 = k / 2.0
    if horizontal:
        y0, y1 = Y.min() - h2, Y.max() + h2
        r = (y1 - y0) / 2.0
        cy = (y0 + y1) / 2.0
        s_ = np.sqrt(np.maximum(r * r - (Y - cy) ** 2, 0))
        x0 = float(np.min(X - r + s_)) - h2
        x1 = float(np.max(X + r - s_)) + h2
        return min(x0, X.min() - h2), max(x1, X.max() + h2), y0, y1
    x0, x1 = X.min() - h2, X.max() + h2
    r = (x1 - x0) / 2.0
    cx = (x0 + x1) / 2.0
    s_ = np.sqrt(np.maximum(r * r - (X - cx) ** 2, 0))
    y0 = float(np.min(Y - r + s_)) - h2
    y1 = float(np.max(Y + r - s_)) + h2
    return x0, x1, min(y0, Y.min() - h2), max(y1, Y.max() + h2)


def _crop_box(table, a, margin=0.03):
    x0, y0, x1, y1 = table['table']
    TW = x1 - x0
    h, w = a.shape[:2]
    return (max(0, int(x0 - margin * TW)), max(0, int(y0 - margin * TW)), min(w, int(x1 + margin * TW)), min(h, int(y1 + margin * TW)))


def find_regions(a, table):
    """Kartenflächen (Vorderseite: helle, rechteckige Fläche; Rückseite: rote Streifenfläche)."""
    X0, Y0, X1, Y1 = _crop_box(table, a)
    sub = a[Y0:Y1, X0:X1]
    if sub.size == 0:
        return [], {}
    Ls = lum(sub)
    TW = table['table'][2] - table['table'][0]
    felt_L = table['felt_L']
    white_L = float(np.percentile(Ls, 99.7))
    info = dict(white_L=white_L, felt_L=felt_L, crop=[X0, Y0, X1, Y1])
    regions = []
    if white_L - felt_L < 40:
        info['warning'] = 'zu geringer Kontrast zwischen Karten und Filz'
        return regions, info
    hmin, hmax = 0.03 * TW, 0.22 * TW
    # Rückseiten
    s = sub.astype(np.float32)
    R, G, B = s[..., 0], s[..., 1], s[..., 2]
    red = (R - G > 30) & (R - B > 30) & (R > 1.25 * G)
    lab, n = ndi.label(red)
    backs = []
    for j, sl in enumerate(ndi.find_objects(lab)):
        if sl is None:
            continue
        hh, ww = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if hh < hmin * 0.85 or hh > hmax or not (0.5 <= ww / hh <= 0.95):
            continue
        comp = lab[sl] == j + 1
        if ndi.binary_fill_holes(comp).mean() < 0.9:   # Streifenfläche ist fast rechteckig, rote Symbole nicht
            continue
        e = 0.045 * hh
        bx = [sl[1].start - e + X0, sl[0].start - e + Y0, sl[1].stop + e + X0, sl[0].stop + e + Y0]
        backs.append(bx)
        regions.append(dict(kind='back', box=[int(round(v)) for v in bx]))
    # Vorderseiten
    thr = felt_L + 0.6 * (white_L - felt_L)
    chroma = sub.max(-1).astype(np.int16) - sub.min(-1).astype(np.int16)
    mask = (Ls > thr) & (chroma < 70)
    # dünne Brücken (Schrift der Aktionsplakette direkt unter Karten, Rauschen) trennen
    mask = ndi.binary_opening(mask, structure=STRUCT8)
    lab, n = ndi.label(mask)
    for j, sl in enumerate(ndi.find_objects(lab)):
        if sl is None:
            continue
        hh, ww = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if hh < hmin or hh > hmax * 1.3:
            continue
        comp = lab[sl] == j + 1
        filled = ndi.binary_fill_holes(comp)
        # auf das Kartenrechteck trimmen: nur Zeilen/Spalten, die zu mindestens 50 % gefüllt sind
        rows = np.nonzero(filled.mean(1) >= 0.5)[0]
        if rows.size == 0:
            continue
        r0, r1 = rows[0], rows[-1] + 1
        cols = np.nonzero(filled[r0:r1].mean(0) >= 0.5)[0]
        if cols.size == 0:
            continue
        c0, c1 = cols[0], cols[-1] + 1
        comp, filled = comp[r0:r1, c0:c1], filled[r0:r1, c0:c1]
        hh, ww = r1 - r0, c1 - c0
        if hh < hmin or hh > hmax:
            continue
        sl2 = (slice(sl[0].start + r0, sl[0].start + r1), slice(sl[1].start + c0, sl[1].start + c1))
        asp = ww / float(hh)
        if 1.2 <= asp <= 4.8:
            for bx in _split_merged(comp, sl2, X0, Y0):
                if not any(iou(bx, b) > 0.3 for b in backs):
                    regions.append(dict(kind='face', box=bx, split=True))
            continue
        # Kartenformat 0,69–0,74; enger Bereich, damit teilweise verdeckte Karten nicht mit verschobenem
        # Rang-/Symbolbereich gelesen werden
        if not (0.62 <= asp <= 0.81):
            continue
        if comp.mean() < 0.55 or filled.mean() < 0.85:
            continue
        bx = [sl2[1].start + X0, sl2[0].start + Y0, sl2[1].stop + X0, sl2[0].stop + Y0]
        if any(iou(bx, b) > 0.3 for b in backs):
            continue
        regions.append(dict(kind='face', box=[int(v) for v in bx]))
    return regions, info


def _split_merged(comp, sl, X0, Y0):
    """Nebeneinanderliegende Karten gleicher Höhe, die über helle Pixel in der Lücke verbunden sind
    (z. B. Pot-Schrift hinter den Karten), in n Karten teilen. Namensschilder werden über die Lückenprüfung
    abgewiesen: in den Lückenspalten muss die Fläche deutlich weniger gefüllt sein als in den Karten."""
    hh, ww = comp.shape
    if ndi.binary_fill_holes(comp).mean() < 0.75:
        return []
    fits = []
    for n in (2, 3, 4, 5):
        cw = ww / (n + (n - 1) * 0.1)
        if 0.66 <= cw / hh <= 0.77:
            fits.append((n, cw))
    if len(fits) != 1:
        return []
    n, cw = fits[0]
    g = 0.1 * cw
    colfill = ndi.binary_fill_holes(comp).mean(0)
    out = []
    for i in range(n):
        a_ = int(round(i * (cw + g)))
        b_ = int(round(i * (cw + g) + cw))
        if colfill[a_ + 1:max(a_ + 2, b_ - 1)].mean() < 0.9:
            return []
        if i < n - 1:
            ga, gb = b_, int(round((i + 1) * (cw + g)))
            gap = colfill[max(0, ga):max(ga + 1, gb)]
            if gap.size == 0 or gap.min() > 0.7:
                return []
        out.append([sl[1].start + X0 + a_, sl[0].start + Y0, sl[1].start + X0 + b_, sl[0].stop + Y0])
    return out


def iou(a, b):
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    if inter <= 0:
        return 0.0
    ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / ua if ua > 0 else 0.0


# --------------------------------------------------------------------------------------------
# Merkmale
# --------------------------------------------------------------------------------------------
def _resize(arr, size):
    return np.asarray(Image.fromarray(arr.astype(np.float32), 'F').resize((size, size), Image.BILINEAR), np.float32)


def glyph_map(ink, ref_h, ref_w, mask=None, thr=0.4):
    """Normierte Glyphenkarte (MAP×MAP, Seitenverhältnis erhalten) und Formmerkmale."""
    m = (ink > thr) if mask is None else mask
    if m.sum() < 3:
        return None
    lab, n = ndi.label(m, structure=STRUCT8)
    if n > 1:
        sizes = ndi.sum(m, lab, np.arange(1, n + 1))
        keep = np.nonzero(sizes >= max(2.0, 0.15 * sizes.max()))[0] + 1
        m = np.isin(lab, keep)
    rows = np.nonzero(m.any(1))[0]
    cols = np.nonzero(m.any(0))[0]
    r0, r1, c0, c1 = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
    g = ink[r0:r1, c0:c1]
    if mask is not None:
        g = g * ndi.binary_dilation(m[r0:r1, c0:c1], structure=STRUCT8)
    gh, gw = g.shape
    side = max(gh, gw)
    sq = np.zeros((side, side), np.float32)
    oy, ox = (side - gh) // 2, (side - gw) // 2
    sq[oy:oy + gh, ox:ox + gw] = g
    gm = _resize(sq, MAP)
    extra = [gw / float(gh), gh / float(ref_h), gw / float(ref_w)]
    return gm.ravel(), extra, (int(r0), int(r1), int(c0), int(c1))


def card_features(a, box):
    """Merkmalsvektoren (Rang, Farbe) einer Kartenvorderseite; None, wenn keine lesbaren Glyphen."""
    x0, y0, x1, y1 = box
    crop = a[y0:y1, x0:x1].astype(np.float32)
    h, w = crop.shape[:2]
    if h < 8 or w < 6:
        return None, None, 'Kartenfläche zu klein'
    ix, iy = max(1, int(round(0.05 * w))), max(1, int(round(0.03 * h)))
    crop = crop[iy:h - iy, ix:w - ix]
    Lc = lum(crop)
    bg = float(np.percentile(Lc, 75))
    dk = float(np.percentile(Lc, 1))
    con = bg - dk
    if con < 25:
        return None, None, 'kein Glyphenkontrast'
    ink = np.clip((bg - Lc) / con, 0, 1)
    split = max(1, int(round(RANK_SPLIT * h)) - iy)
    r = glyph_map(ink[:split], h, w)
    s = glyph_map(ink[split:], h, w)
    if r is None or s is None:
        return None, None, 'Rang oder Farbsymbol fehlt'
    # Plausibilität der Lage: Glyphen liegen mittig und berühren den Kartenrand nicht. Eine fremde Fläche
    # (z. B. Ecke einer darüberliegenden Rückseite, Mauszeiger am Rand) verletzt das.
    W2 = ink.shape[1]
    for (r0, r1, c0, c1), H2, part in ((r[2], split, 'rank'), (s[2], ink.shape[0] - split, 'suit')):
        if c0 == 0 or c1 >= W2 or (part == 'rank' and r0 == 0) or (part == 'suit' and r1 >= H2):
            return None, None, 'Glyphe berührt den Kartenrand (Verdeckung?)'
        if abs((c0 + c1) / 2.0 - W2 / 2.0) > 0.12 * w:
            return None, None, 'Glyphe außermittig (Verdeckung?)'
    wgt = ink ** 2
    sw = float(wgt.sum()) + 1e-6
    R, G, B = crop[..., 0], crop[..., 1], crop[..., 2]
    col = [float(((R - G) * wgt).sum() / sw / con), float(((B - G) * wgt).sum() / sw / con), float(((R - B) * wgt).sum() / sw / con)]
    rx = np.concatenate([r[0], np.array([r[1][0], 5 * r[1][1], 5 * r[1][2]], np.float32)])
    sx = np.concatenate([s[0], np.array([s[1][0], 5 * s[1][1], 5 * s[1][2]] + [2 * c for c in col], np.float32)])
    return rx.astype(np.float32), sx.astype(np.float32), None


def pot_lines(a, table, regions, info):
    """Kandidaten für die Pot-Zeile: helle Textglyphen nahe der Tischmitte oberhalb des Boards."""
    tx0, ty0, tx1, ty1 = table['table']
    TW, TH = tx1 - tx0, ty1 - ty0
    cx = (tx0 + tx1) / 2.0
    z = ZONES[table['layout']]
    board = [r for r in regions if r.get('group') == 'board']
    ybot = min(r['box'][1] for r in board) if board else ty0 + 0.6 * TH
    X0, X1 = int(max(0, cx - 0.22 * TW)), int(min(a.shape[1], cx + 0.22 * TW))
    Y0, Y1 = int(max(0, ty0 + 0.18 * TH)), int(min(a.shape[0], ybot))
    if X1 - X0 < 10 or Y1 - Y0 < 10:
        return []
    sub = a[Y0:Y1, X0:X1]
    Ls = lum(sub)
    felt_L, white_L = info.get('felt_L', table['felt_L']), info.get('white_L', 250.0)
    thr = felt_L + 0.55 * (white_L - felt_L)
    chroma = sub.max(-1).astype(np.int16) - sub.min(-1).astype(np.int16)
    mask = (Ls > thr) & (chroma < 80)
    for r in regions:
        bx = r['box']
        e = 3
        a0, a1 = max(0, bx[1] - e - Y0), max(0, bx[3] + e - Y0)
        b0, b1 = max(0, bx[0] - e - X0), max(0, bx[2] + e - X0)
        mask[a0:a1, b0:b1] = False
    return lines_from_mask(Ls, mask, X0, Y0, TW, cx)


def lines_from_mask(Ls, mask, X0, Y0, TW, cx):
    """Textzeilen aus der Maske heller Glyphen bilden und als Pot-Kandidaten segmentieren (Fensterkoordinaten X0/Y0)."""
    lab, n = ndi.label(mask, structure=STRUCT8)
    comps = []
    for j, sl in enumerate(ndi.find_objects(lab)):
        if sl is None:
            continue
        hh, ww = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if hh > 0.05 * TW or ww > 0.06 * TW:
            continue
        area = int((lab[sl] == j + 1).sum())
        if area < 2:
            continue
        comps.append(dict(id=j + 1, y0=sl[0].start, y1=sl[0].stop, x0=sl[1].start, x1=sl[1].stop))
    if not comps:
        return []
    comps.sort(key=lambda c: -(c['y1'] - c['y0']))
    lines = []
    for c in comps:
        ch = c['y1'] - c['y0']
        best = None
        for ln in lines:
            lh = ln['y1'] - ln['y0']
            ov = min(ln['y1'], c['y1']) - max(ln['y0'], c['y0'])
            gap = max(ln['x0'] - c['x1'], c['x0'] - ln['x1'], 0)
            small = ch < 0.5 * lh   # Komma/Punkt sitzen an der Grundlinie und ragen unter die Versalhöhe
            if ((ov >= 0.5 * min(ch, lh)) or (small and ov > 0 and c['y1'] <= ln['y1'] + 0.6 * lh)) and gap <= 2.5 * lh:
                best = ln
                break
        if best is None:
            lines.append(dict(y0=c['y0'], y1=c['y1'], x0=c['x0'], x1=c['x1'], comps=[c]))
        else:
            best['comps'].append(c)
            if ch >= 0.6 * (best['y1'] - best['y0']):
                best['y0'], best['y1'] = min(best['y0'], c['y0']), max(best['y1'], c['y1'])
            best['x0'], best['x1'] = min(best['x0'], c['x0']), max(best['x1'], c['x1'])
    # 0.4.0: Zeilen nachträglich vereinigen. Die gierige Zuordnung nach Höhe legt eine Glyphe in eine eigene Zeile, wenn sie
    # vor den näheren Glyphen ihrer Zeile an die Reihe kommt (z. B. „P“ vor „o“/„t“, wenn die Ziffern minimal höher sind).
    merged_any = True
    while merged_any:
        merged_any = False
        for i in range(len(lines)):
            for j in range(i + 1, len(lines)):
                a_, b_ = lines[i], lines[j]
                ha, hb = a_['y1'] - a_['y0'], b_['y1'] - b_['y0']
                ov = min(a_['y1'], b_['y1']) - max(a_['y0'], b_['y0'])
                gap = max(a_['x0'] - b_['x1'], b_['x0'] - a_['x1'], 0)
                if ov >= 0.5 * min(ha, hb) and gap <= 2.5 * max(ha, hb) and min(ha, hb) >= 0.6 * max(ha, hb):
                    a_['comps'] += b_['comps']
                    a_['y0'], a_['y1'] = min(a_['y0'], b_['y0']), max(a_['y1'], b_['y1'])
                    a_['x0'], a_['x1'] = min(a_['x0'], b_['x0']), max(a_['x1'], b_['x1'])
                    del lines[j]
                    merged_any = True
                    break
            if merged_any:
                break
    out = []
    for ln in lines:
        cs = sorted(ln['comps'], key=lambda c: c['x0'])
        if not (4 <= len(cs) <= 18):   # 0.4.0: 4 statt 6 (in Originalauflösung verschmolzene Glyphen); Prüfung über „Pot“
            continue
        lcx = X0 + (ln['x0'] + ln['x1']) / 2.0
        if abs(lcx - cx) > 0.08 * TW:
            continue
        hs = sorted(c['y1'] - c['y0'] for c in cs)
        lh = float(hs[-1])
        capc = [c for c in cs if (c['y1'] - c['y0']) >= 0.6 * lh]
        top = min(c['y0'] for c in capc)
        bot = max(c['y1'] for c in capc)
        lh = float(bot - top)
        if lh < 3:
            continue
        # 0.4.0: Glyphen nicht mehr in Originalauflösung trennen, sondern die Zeile hochskaliert neu segmentieren
        glyphs, info2 = pot_glyphs_v2(Ls, ln, top, bot, lh, X0, Y0)
        if glyphs is None:
            continue
        out.append(dict(box=[ln['x0'] + X0, top + Y0, ln['x1'] + X0, bot + Y0], cy=(top + bot) / 2.0 + Y0, glyphs=glyphs,
                        seg=info2))
    return out


def _resize_f(arr, w, h):
    return np.asarray(Image.fromarray(arr.astype(np.float32), 'F').resize((w, h), Image.BICUBIC), np.float32)


def topo_features(m):
    """Topologie einer binären Glyphe (Ausschnitt = Begrenzungsrechteck): Löcher und ihre Lage.

    Schriftunabhängig: 0 hat ein hohes, mittiges Loch, 6 ein Loch unten, 9 oben, 8 zwei, 1/2/3/5/7 keines."""
    h, w = m.shape
    out = np.zeros(7, np.float32)
    if h < 3 or w < 2:
        out[0] = 1
        return out
    holes = ndi.binary_fill_holes(m) & ~m
    lab, n = ndi.label(holes)
    hs = []
    if n:
        sizes = ndi.sum(holes, lab, np.arange(1, n + 1))
        objs = ndi.find_objects(lab)
        for j in np.argsort(-sizes):
            if sizes[j] < max(2.0, 0.012 * h * w):
                continue
            sl = objs[j]
            ys = np.nonzero(lab[sl] == j + 1)[0] + sl[0].start
            hs.append(((ys.mean() + 0.5) / h, (sl[0].stop - sl[0].start) / float(h), sizes[j] / float(h * w)))
    nh = len(hs)
    out[min(nh, 2)] = 1
    if nh:
        out[3], out[4], out[5] = hs[0]
    if nh > 1:
        out[6] = hs[1][0]
    return out


def pot_glyphs_v2(Ls, ln, top, bot, lh, X0, Y0):
    """Pot-Zeile hochskaliert (bikubisch, Versalhöhe ≈ POT_UP px) neu segmentieren.

    Gegenüber 0.3.0 (Komponenten in Originalauflösung, Teilung verschmolzener Glyphen in gleich breite Stücke):
    - Hochskalieren trennt Glyphen, die in Originalauflösung über kantengeglättete Pixel verbunden sind, und erhält
      kleine Satzzeichen (Komma 1–2 px) über einer Hysterese-Schwelle;
    - Bruchstücke einer Glyphe (horizontal überlappend) werden vereinigt;
    - zu breite Komponenten werden an Minima des Spaltenprofils geteilt (nicht in gleiche Stücke).
    Liefert (Glyphenliste, Segmentierungsangaben) oder (None, Grund)."""
    H_, W_ = Ls.shape
    ry0, ry1 = max(0, int(np.floor(top - 0.45 * lh))), min(H_, int(np.ceil(bot + 0.45 * lh)))
    rx0, rx1 = max(0, int(np.floor(ln['x0'] - 0.5 * lh))), min(W_, int(np.ceil(ln['x1'] + 0.5 * lh)))
    reg = Ls[ry0:ry1, rx0:rx1]
    if reg.size == 0:
        return None, 'leer'
    lo, hi = float(np.percentile(reg, 30)), float(np.percentile(reg, 98))
    if hi - lo < 20:
        return None, 'kontrastarm'
    U = int(min(8, max(1, np.ceil(POT_UP / lh))))
    up = _resize_f(reg, reg.shape[1] * U, reg.shape[0] * U)
    ink = np.clip((up - lo) / (hi - lo), 0, 1)
    LH = lh * U
    TOP, BOT = (top - ry0) * U, (bot - ry0) * U
    strong = ink > 0.5
    weak = ink > 0.32
    lab, n = ndi.label(weak, structure=STRUCT8)
    if n == 0:
        return None, 'keine Glyphen'
    keep = np.zeros(n + 1, bool)
    keep[np.unique(lab[strong])] = True
    keep[0] = False
    objs = ndi.find_objects(lab)
    comps = []
    for j, sl in enumerate(objs):
        if sl is None or not keep[j + 1]:
            continue
        y0_, y1_, x0_, x1_ = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        area = int((lab[sl] == j + 1).sum())
        if area < max(3, 0.004 * LH * LH):
            continue
        if y1_ < TOP - 0.2 * LH or y0_ > BOT + 0.4 * LH or (y1_ - y0_) > 1.6 * LH:
            continue
        comps.append(dict(ids=[j + 1], y0=y0_, y1=y1_, x0=x0_, x1=x1_))
    if not comps:
        return None, 'keine Glyphen'
    comps.sort(key=lambda c: c['x0'])
    # Bruchstücke derselben Glyphe vereinigen (deutliche horizontale Überlappung)
    merged = []
    for c in comps:
        if merged:
            p = merged[-1]
            ov = min(p['x1'], c['x1']) - max(p['x0'], c['x0'])
            if ov >= 0.5 * min(p['x1'] - p['x0'], c['x1'] - c['x0']):
                p['ids'] += c['ids']
                p['y0'], p['y1'] = min(p['y0'], c['y0']), max(p['y1'], c['y1'])
                p['x0'], p['x1'] = min(p['x0'], c['x0']), max(p['x1'], c['x1'])
                continue
        merged.append(dict(c))
    final, wmed, how = _segment_words(merged, lab, ink, LH, TOP, BOT)
    glyphs = []
    for c, gx0, gx1, was_split in final:
        mm = np.isin(lab[:, gx0:gx1], c['ids'])
        rows = np.nonzero(mm.any(1))[0]
        if rows.size == 0:
            glyphs.append(None)
            continue
        gy0, gy1 = int(rows[0]), int(rows[-1]) + 1
        gm = glyph_map(ink[gy0:gy1, gx0:gx1], LH, LH, mask=mm[gy0:gy1])
        if gm is None:
            glyphs.append(None)
            continue
        cyrel = ((gy0 + gy1) / 2.0 - (TOP + BOT) / 2.0) / LH
        botrel = (gy1 - BOT) / LH
        mb = (ink[gy0:gy1, gx0:gx1] > 0.5) & mm[gy0:gy1]
        topo = topo_features(mb) if mb.any() else topo_features(mm[gy0:gy1])
        stroke = 2.0 * float(ndi.distance_transform_edt(mb).max()) / LH if mb.any() else 0.0
        x = np.concatenate([gm[0], np.array([(gx1 - gx0) / LH, (gy1 - gy0) / LH, cyrel, botrel], np.float32), topo])
        box = [rx0 + gx0 / float(U) + X0, ry0 + gy0 / float(U) + Y0, rx0 + gx1 / float(U) + X0, ry0 + gy1 / float(U) + Y0]
        glyphs.append(dict(x=x.astype(np.float32), box=[round(v, 2) for v in box], split=was_split, stroke=round(stroke, 4)))
    return glyphs, dict(U=U, wmed_rel=round(wmed / LH, 4), n=len(glyphs), how=how)


def _profile_cuts(prof, fracs, win):
    """Schnitte an Minima des Spaltenprofils nahe den erwarteten Anteilen `fracs` (Suchfenster ± win Spalten)."""
    wd = len(prof)
    cuts = [0]
    for f in fracs:
        e = int(round(f * wd))
        a_, b_ = max(cuts[-1] + 1, e - win), min(wd - 1, e + win + 1)
        cuts.append(int(a_ + np.argmin(prof[a_:b_])) if b_ > a_ else min(max(e, cuts[-1] + 1), wd - 1))
    cuts.append(wd)
    return cuts


def _comp_profile(c, lab, ink, x0=None, x1=None):
    x0 = c['x0'] if x0 is None else x0
    x1 = c['x1'] if x1 is None else x1
    mm = np.isin(lab[c['y0']:c['y1'], x0:x1], c['ids'])
    return (ink[c['y0']:c['y1'], x0:x1] * mm).sum(0)


def _segment_words(merged, lab, ink, LH, TOP, BOT):
    """0.4.0: Pot-Zeile als zwei Wörter segmentieren – „Pot“ (genau drei Glyphen) und die Zahl (Tabellenziffern).

    Wortgrenze = erste Lücke ≥ POT_WORD_GAP·Versalhöhe, links davon ein Wort plausibler Breite. Verschmolzene Buchstaben
    von „Pot“ werden an Profilminima auf drei Glyphen geteilt; verschmolzene Ziffern der Zahl nach dem bekannten
    Ziffernabstand der Trainerschrift (POT_PITCH, Tabellenziffern) statt nach dem Median der Zeile, der durch
    Verschmelzungen selbst verfälscht wird. Ohne erkennbare Wortgrenze: Verfahren 0.4.0-Entwurf (Median der Zeile).
    Liefert (Liste (Komponente, x0, x1, geteilt), Ziffernbreite, Verfahren)."""
    gaps = [merged[i + 1]['x0'] - max(c['x1'] for c in merged[:i + 1]) for i in range(len(merged) - 1)]
    split_at = None
    for i, g in enumerate(gaps):
        if g >= POT_WORD_GAP * LH:
            w1 = max(c['x1'] for c in merged[:i + 1]) - merged[0]['x0']
            if POT_WORD_W[0] * LH <= w1 <= POT_WORD_W[1] * LH:
                split_at = i + 1
            break
    final = []
    if split_at is None:
        tall = [c['x1'] - c['x0'] for c in merged if (c['y1'] - c['y0']) >= 0.8 * LH]
        wmed = float(np.median(tall)) if tall else 0.6 * LH
        for c in merged:
            wd, hg = c['x1'] - c['x0'], c['y1'] - c['y0']
            k = int(round(wd / (1.08 * wmed))) if (hg >= 0.6 * LH and wd > 1.35 * wmed) else 1
            if k <= 1:
                final.append((c, c['x0'], c['x1'], False))
                continue
            cuts = _profile_cuts(_comp_profile(c, lab, ink), [q / float(k) for q in range(1, k)], int(0.25 * wd / k))
            final.extend((c, c['x0'] + cuts[q], c['x0'] + cuts[q + 1], True) for q in range(k))
        return final, wmed, 'zeile'
    # Wort 1: „Pot“ → drei Glyphen
    word = [(c, c['x0'], c['x1'], False) for c in merged[:split_at]]
    while len(word) < 3:
        if len(word) == 1:
            c = word[0][0]
            wd = c['x1'] - c['x0']
            cuts = _profile_cuts(_comp_profile(c, lab, ink), POT_WORD_CUTS, max(1, int(0.1 * wd)))
            word = [(c, c['x0'] + cuts[q], c['x0'] + cuts[q + 1], True) for q in range(3)]
            break
        j = int(np.argmax([x1 - x0 for _, x0, x1, _ in word]))
        c, x0, x1, _ = word[j]
        wd = x1 - x0
        if wd < 2:
            break
        cuts = _profile_cuts(_comp_profile(c, lab, ink, x0, x1), [0.5], max(1, int(0.2 * wd)))
        word[j:j + 1] = [(c, x0, x0 + cuts[1], True), (c, x0 + cuts[1], x1, True)]
    final.extend(word)
    # Wort 2: Zahl – Ziffernzahl je Komponente aus der Breite und dem Ziffernabstand der Trainerschrift
    p = POT_PITCH * LH
    nd = lambda w_: max(1, int(round((w_ + (POT_PITCH - POT_DIGIT_W) * LH) / p)))   # noqa: E731
    for c in merged[split_at:]:
        wd, hg = c['x1'] - c['x0'], c['y1'] - c['y0']
        if hg < 0.6 * LH:
            final.append((c, c['x0'], c['x1'], False))
            continue
        pieces = _split_punct_tails(c, lab, ink, LH, TOP, BOT, nd)
        for x0, x1, kind in pieces:
            if kind == 'p':
                final.append((c, x0, x1, True))
                continue
            k = nd(x1 - x0)
            if k <= 1:
                final.append((c, x0, x1, len(pieces) > 1))
                continue
            cuts = _profile_cuts(_comp_profile(c, lab, ink, x0, x1), [q / float(k) for q in range(1, k)], int(0.25 * (x1 - x0) / k))
            final.extend((c, x0 + cuts[q], x0 + cuts[q + 1], True) for q in range(k))
    return final, POT_DIGIT_W * LH, 'woerter'


def _split_punct_tails(c, lab, ink, LH, TOP, BOT, nd):
    """Satzzeichen, das mit einer Ziffer verschmolzen ist (Unschärfe, kleine Darstellung), abtrennen.

    Merkmal: Spalten am Rand der Komponente ohne Tinte im oberen Band (Satzzeichen reichen nur bis ≈ 0,5 Versalhöhen über
    die Grundlinie), aber mit Tinte an der Grundlinie – und die Komponente ist breiter, als die Ziffern ihres oberen Bands
    erwarten lassen (schützt Ziffern mit breitem Fuß wie die 1 der Tabellenziffern). Liefert [(x0, x1, 'd'|'p')]."""
    x0, x1 = c['x0'], c['x1']
    wd = x1 - x0
    mm = np.isin(lab[:, x0:x1], c['ids'])
    a = ink[:, x0:x1] * mm
    u0, u1 = max(0, int(round(TOP - 0.1 * LH))), max(1, int(round(BOT - 0.45 * LH)))
    b0, b1 = max(0, int(round(BOT - 0.22 * LH))), min(a.shape[0], int(round(BOT + 0.45 * LH)))
    if u1 <= u0 or b1 <= b0:
        return [(x0, x1, 'd')]
    pu, pb = a[u0:u1].max(0), a[b0:b1].max(0)
    cols = np.nonzero(pu > 0.5)[0]
    if cols.size == 0:
        return [(x0, x1, 'd')]
    ua, ub = int(cols[0]), int(cols[-1]) + 1
    span = ub - ua
    k = nd(span)
    expect = (k * POT_PITCH - (POT_PITCH - POT_DIGIT_W)) * LH
    if wd < expect + POT_PUNCT_EXCESS * LH:
        return [(x0, x1, 'd')]
    prof = a.sum(0)
    out = [(x0, x1, 'd')]
    tail = POT_PUNCT_TAIL * LH
    if wd - ub >= tail and pb[ub:].max() > 0.5:
        lo_, hi_ = ub, max(ub + 1, wd - int(0.12 * LH))
        cut = int(lo_ + np.argmin(prof[lo_:hi_]))
        out = [(x0, x0 + cut, 'd'), (x0 + cut, x1, 'p')]
    elif ua >= tail and pb[:ua].max() > 0.5:
        lo_, hi_ = min(int(0.12 * LH), ua - 1), ua
        cut = int(lo_ + np.argmin(prof[lo_:hi_])) if hi_ > lo_ else ua
        out = [(x0, x0 + cut, 'p'), (x0 + cut, x1, 'd')]
    return out


def assign_group(box, table):
    tx0, ty0, tx1, ty1 = table['table']
    u = ((box[0] + box[2]) / 2.0 - tx0) / (tx1 - tx0)
    v = ((box[1] + box[3]) / 2.0 - ty0) / (ty1 - ty0)
    z = ZONES[table['layout']]
    if abs(u - 0.5) < z['board_du'] and z['board_v'][0] <= v <= z['board_v'][1]:
        return 'board'
    if abs(u - 0.5) < z['hero_du'] and v > z['hero_v']:
        return 'hero'
    if abs(u - 0.5) < z['hero_du'] and v < z['s3_v']:
        return 's3'
    if u < 0.5:
        return 's1' if v > 0.5 else 's2'
    return 's5' if v > 0.5 else 's4'


def analyze(src):
    """Bildanalyse ohne Klassifikation: Tisch, Regionen mit Merkmalen, Pot-Zeilen-Kandidaten."""
    a = load_image(src)
    t0 = time.perf_counter()
    c0 = time.process_time()
    table = find_table(a)
    res = dict(size=[int(a.shape[1]), int(a.shape[0])], table=table, regions=[], pot_lines=[], info={})
    if table is None:
        res['info']['warning'] = 'kein Pokertisch (Filz) gefunden'
        return res
    regions, info = find_regions(a, table)
    for i, r in enumerate(regions):
        r['rid'] = i
        r['group'] = assign_group(r['box'], table)
        if r['kind'] == 'face':
            rx, sx, why = card_features(a, r['box'])
            r['rank_x'], r['suit_x'], r['why'] = rx, sx, why
    res['regions'] = regions
    res['info'] = info
    res['pot_lines'] = pot_lines(a, table, regions, info)
    res['t_analyze'] = time.perf_counter() - t0
    res['cpu_analyze'] = time.process_time() - c0   # 0.4.0: CPU-Zeit (weniger lastabhängig als die Wandzeit, L-45)
    return res


# --------------------------------------------------------------------------------------------
# Klassifikatoren
# --------------------------------------------------------------------------------------------
def softmax(z):
    z = z - z.max(1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(1, keepdims=True)


class Model:
    """Glyphenklassifikator; logits(X) / T -> Softmax. Methoden: template (NCC), logreg, knn."""

    def __init__(self, method, classes):
        self.method = method
        self.classes = list(classes)
        self.T = 1.0
        self.p = {}

    def fit(self, X, y, C=1.0, k=5):
        yi = np.array([self.classes.index(v) for v in y])
        if self.method == 'template':
            M = X[:, :MAP * MAP]
            M = M - M.mean(1, keepdims=True)
            M = M / (np.linalg.norm(M, axis=1, keepdims=True) + 1e-6)
            tpl = np.zeros((len(self.classes), M.shape[1]), np.float32)
            for c in range(len(self.classes)):
                if (yi == c).any():
                    t = M[yi == c].mean(0)
                    tpl[c] = t / (np.linalg.norm(t) + 1e-6)
            self.p = dict(tpl=tpl)
        else:
            mu = X.mean(0)
            sd = X.std(0) + 1e-3
            Xs = (X - mu) / sd
            if self.method == 'logreg':
                from sklearn.linear_model import LogisticRegression
                clf = LogisticRegression(C=C, max_iter=3000)
                clf.fit(Xs, yi)
                coef = np.zeros((len(self.classes), X.shape[1]), np.float32)
                icpt = np.full(len(self.classes), -30.0, np.float32)
                for j, c in enumerate(clf.classes_):
                    coef[c] = clf.coef_[j] if len(clf.classes_) > 2 else (clf.coef_[0] if j == 1 else -clf.coef_[0])
                    icpt[c] = clf.intercept_[j] if len(clf.classes_) > 2 else (clf.intercept_[0] if j == 1 else -clf.intercept_[0])
                self.p = dict(mu=mu.astype(np.float32), sd=sd.astype(np.float32), coef=coef, icpt=icpt)
            else:
                self.p = dict(mu=mu.astype(np.float32), sd=sd.astype(np.float32), Xs=Xs.astype(np.float32),
                              y=yi.astype(np.int16), k=np.array(k))
        return self

    def logits(self, X):
        X = np.asarray(X, np.float32)
        if X.ndim == 1:
            X = X[None]
        if self.method == 'template':
            M = X[:, :MAP * MAP]
            M = M - M.mean(1, keepdims=True)
            M = M / (np.linalg.norm(M, axis=1, keepdims=True) + 1e-6)
            return M @ self.p['tpl'].T
        Xs = (X - self.p['mu']) / self.p['sd']
        if self.method == 'logreg':
            return Xs @ self.p['coef'].T + self.p['icpt']
        k = int(self.p['k'])
        T_ = self.p['Xs']
        out = np.zeros((len(Xs), len(self.classes)), np.float32)
        tn = (T_ ** 2).sum(1)
        for i0 in range(0, len(Xs), 512):
            xb = Xs[i0:i0 + 512]
            d2 = (xb ** 2).sum(1)[:, None] + tn[None] - 2 * xb @ T_.T
            nn = np.argpartition(d2, k, axis=1)[:, :k]
            lab = self.p['y'][nn]
            for c in range(len(self.classes)):
                out[i0:i0 + 512, c] = (lab == c).sum(1)
        return np.log(out + 0.1)

    def proba(self, X):
        return softmax(self.logits(X) / self.T)

    def fit_temperature(self, X, y):
        yi = np.array([self.classes.index(v) for v in y])
        z = self.logits(X)
        best = (np.inf, 1.0)
        for T in np.logspace(-2.5, 1.5, 121):
            p = softmax(z / T)
            nll = -np.mean(np.log(p[np.arange(len(yi)), yi] + 1e-12))
            if nll < best[0]:
                best = (nll, float(T))
        self.T = best[1]
        return best

    def to_arrays(self, prefix):
        d = {prefix + 'T': np.array(self.T), prefix + 'classes': np.array(self.classes)}
        for k_, v in self.p.items():
            d[prefix + k_] = np.asarray(v)
        return d

    @classmethod
    def from_arrays(cls, method, arrs, prefix):
        m = cls(method, [str(c) for c in arrs[prefix + 'classes']])
        m.T = float(arrs[prefix + 'T'])
        for k_ in arrs.files:
            if k_.startswith(prefix) and k_[len(prefix):] not in ('T', 'classes'):
                m.p[k_[len(prefix):]] = arrs[k_]
        return m


def save_models(path, bundle):
    """bundle = dict(models={task:{method:Model}}, thresholds={task:{method:tau}}, selected=method, meta=dict)."""
    arrs = {}
    for task, ms in bundle['models'].items():
        for method, m in ms.items():
            arrs.update(m.to_arrays('%s/%s/' % (task, method)))
    arrs['meta_json'] = np.array(json.dumps(dict(thresholds=bundle['thresholds'], selected=bundle['selected'],
                                                 plaus=bundle.get('plaus', {}), meta=bundle.get('meta', {})), ensure_ascii=False))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    np.savez_compressed(path, **arrs)


def load_models(path):
    arrs = np.load(path, allow_pickle=False)
    meta = json.loads(str(arrs['meta_json']))
    models = {}
    for task in TASKS:
        models[task] = {}
        for method in METHODS:
            pre = '%s/%s/' % (task, method)
            if pre + 'T' in arrs.files:
                models[task][method] = Model.from_arrays(method, arrs, pre)
    return dict(models=models, thresholds=meta['thresholds'], selected=meta['selected'], plaus=meta.get('plaus', {}),
                meta=meta.get('meta', {}))


# --------------------------------------------------------------------------------------------
# Entscheidung: Klassifikation, Schwellen, Slots, Pot
# --------------------------------------------------------------------------------------------
def shape_ok(bundle, task, X, idx):
    """Formprüfung: Korrelation der Glyphe mit der Vorlage der vorhergesagten Klasse ≥ Mindestwert (aus Training)."""
    tm = bundle['models'][task].get('template')
    pl = bundle.get('plaus', {}).get(task)
    if tm is None or pl is None:
        return np.ones(len(idx), bool), np.ones(len(idx))
    ncc = tm.logits(X)[np.arange(len(idx)), idx]
    return ncc >= pl, ncc


def classify_regions(analysis, bundle, method):
    m_r, m_s = bundle['models']['rank'][method], bundle['models']['suit'][method]
    faces = [r for r in analysis['regions'] if r['kind'] == 'face' and r.get('rank_x') is not None]
    if faces:
        Xr = np.stack([r['rank_x'] for r in faces])
        Xs = np.stack([r['suit_x'] for r in faces])
        pr = m_r.proba(Xr)
        ps = m_s.proba(Xs)
        okr, nr = shape_ok(bundle, 'rank', Xr, pr.argmax(1))
        oks, ns = shape_ok(bundle, 'suit', Xs, ps.argmax(1))
        for i, r in enumerate(faces):
            r['rank_p'], r['suit_p'] = pr[i], ps[i]
            r['rank_shape'], r['suit_shape'] = bool(okr[i]), bool(oks[i])
            r['rank_ncc'], r['suit_ncc'] = float(nr[i]), float(ns[i])
    return faces


def _slot_board(cards, table):
    """Board-Slots: zentrierte Reihe (Abstand aus Kartenbreite); fehlende Slots als „nicht erkannt“ markieren."""
    if not cards:
        return cards, None
    z = ZONES[table['layout']]
    tx0, ty0, tx1, ty1 = table['table']
    cxt = (tx0 + tx1) / 2.0
    wcard = float(np.median([c['box'][2] - c['box'][0] for c in cards]))
    pitch = wcard * z['pitch']
    xs = sorted(((c['box'][0] + c['box'][2]) / 2.0, i) for i, c in enumerate(cards))
    for N in (3, 4, 5):
        if N < len(cards):
            continue
        slots = [cxt + (k - (N - 1) / 2.0) * pitch for k in range(N)]
        used, ok = {}, True
        for x, i in xs:
            k = int(np.argmin([abs(x - s_) for s_ in slots]))
            if abs(x - slots[k]) > 0.3 * pitch or k in used:
                ok = False
                break
            used[k] = i
        if ok:
            out = []
            for k in range(N):
                if k in used:
                    c = cards[used[k]]
                    c['slot'] = k
                    out.append(c)
                else:
                    out.append(dict(kind='missing', group='board', slot=k, box=None))
            return out, None
    for k, (x, i) in enumerate(xs):
        cards[i]['slot'] = k
    return [cards[i] for _, i in xs], 'Board-Anordnung unplausibel (%d Karten, Abstände passen nicht zu 3/4/5 Karten)' % len(cards)


def decide(analysis, bundle, method=None):
    method = method or bundle['selected']
    thr = {t: bundle['thresholds'][t][method] for t in TASKS}
    out = dict(format=L.RESULT_FORMAT, module_version=L.MODULE_VERSION, method='model', classifier=method,
               size=analysis['size'], table=None, cards=[], positions={}, pot=None, warnings=[],
               thresholds=thr)
    tb = analysis['table']
    if tb is None:
        out['warnings'].append(analysis['info'].get('warning', 'kein Tisch'))
        out['pot'] = dict(status='nicht erkannt', reason='kein Tisch')
        return out
    out['table'] = dict(layout=tb['layout'], box=[int(round(v)) for v in tb['table']])
    if analysis['info'].get('warning'):
        out['warnings'].append(analysis['info']['warning'])
    classify_regions(analysis, bundle, method)
    m_r, m_s = bundle['models']['rank'][method], bundle['models']['suit'][method]
    groups = {}
    for r in analysis['regions']:
        c = dict(group=r['group'], slot=None, box=r['box'], kind=r['kind'], rid=r['rid'])
        if r['kind'] == 'back':
            c.update(status='verdeckt', rank=None, suit=None)
        elif r.get('rank_x') is None:
            c.update(status='nicht erkannt', rank=None, suit=None, rank_conf=0.0, suit_conf=0.0, reason=r.get('why'))
        else:
            ri, si = int(np.argmax(r['rank_p'])), int(np.argmax(r['suit_p']))
            rc, sc = float(r['rank_p'][ri]), float(r['suit_p'][si])
            rank = m_r.classes[ri] if (rc >= thr['rank'] and r['rank_shape']) else None
            suit = m_s.classes[si] if (sc >= thr['suit'] and r['suit_shape']) else None
            c.update(rank=rank, suit=suit, rank_conf=round(rc, 4), suit_conf=round(sc, 4),
                     rank_best=m_r.classes[ri], suit_best=m_s.classes[si],
                     shape_check=dict(rank=r['rank_shape'], suit=r['suit_shape']),
                     status='erkannt' if (rank and suit) else ('teilweise erkannt' if (rank or suit) else 'nicht erkannt'))
            if not (rank and suit):
                c['reason'] = 'Formprüfung nicht bestanden' if not (r['rank_shape'] and r['suit_shape']) else 'Sicherheit unter der Schwelle'
        groups.setdefault(c['group'], []).append(c)
    cards = []
    for g in sorted(groups, key=L.card_order_key):
        lst = groups[g]
        if g == 'board':
            lst, warn = _slot_board([c for c in lst if c['kind'] == 'face'] + [c for c in lst if c['kind'] != 'face'], tb)
            if warn:
                out['warnings'].append(warn)
        else:
            lst.sort(key=lambda c: c['box'][0])
            for k, c in enumerate(lst):
                c['slot'] = k
            if g == 'hero' and len(lst) == 1:
                cxt = (tb['table'][0] + tb['table'][2]) / 2.0
                left = (lst[0]['box'][0] + lst[0]['box'][2]) / 2.0 < cxt
                lst[0]['slot'] = 0 if left else 1
                miss = dict(group='hero', slot=1 if left else 0, box=None, kind='missing')
                lst = [lst[0], miss] if left else [miss, lst[0]]
            elif g != 'hero' and len(lst) == 1:
                lst.append(dict(group=g, slot=None, box=None, kind='missing'))
            elif len(lst) > 2:
                out['warnings'].append('Position %s: %d Karten gefunden (erwartet höchstens 2)' % (g, len(lst)))
        for c in lst:
            if c['kind'] == 'missing':
                c.update(status='nicht erkannt', rank=None, suit=None,
                         reason='erwartete Karte nicht gefunden (verdeckt, abgeschnitten oder nicht lesbar)')
            cards.append(c)
    if 'hero' not in groups:
        out['warnings'].append('keine eigenen Karten (hero) gefunden')
    out['cards'] = cards
    for c in cards:
        if c['status'] == 'erkannt':
            v = c['rank'] + c['suit']
        elif c['status'] == 'verdeckt':
            v = 'verdeckt'
        else:
            v = None
        out['positions'].setdefault(c['group'], []).append(v)
    out['pot'] = decide_pot(analysis, bundle, method, thr['pot'])
    return out


def decide_pot(analysis, bundle, method, tau):
    lines = analysis.get('pot_lines') or []
    if not lines:
        return dict(status='nicht erkannt', reason='keine Pot-Zeile gefunden')
    m = bundle['models']['pot'][method]
    tb = analysis['table']
    tx0, ty0, tx1, ty1 = tb['table']
    board = [r for r in analysis['regions'] if r.get('group') == 'board']
    if board:
        top = min(r['box'][1] for r in board)
        bh = float(np.median([r['box'][3] - r['box'][1] for r in board]))
        exp_y = top - bh * (0.1 + 0.2)
    else:
        exp_y = ty0 + ZONES[tb['layout']]['exp_pot_v'] * (ty1 - ty0)
    return decide_pot_lines(sorted(lines, key=lambda l_: abs(l_['cy'] - exp_y)), bundle, method, tau)


def decide_pot_lines(lines, bundle, method, tau):
    """Pot-Entscheidung über Kandidatenzeilen in Prüfreihenfolge (nächste zur erwarteten Lage zuerst)."""
    m = bundle['models']['pot'][method]
    best_fail = None
    cls = np.array(m.classes)
    allowed = np.isin(cls, list(DIGITS) + [',', '.'])
    for ln in lines:
        if any(g is None for g in ln['glyphs']):
            best_fail = best_fail or 'Glyphe nicht lesbar'
            continue
        if len(ln['glyphs']) < 7:   # „Pot“ + mindestens „d,dd“
            continue
        Xg = np.stack([g['x'] for g in ln['glyphs']])
        P = m.proba(Xg)
        raw = P.argmax(1)
        if ''.join(cls[raw[:3]]) != 'Pot':
            continue
        # 0.4.0: Grammatik – nach „Pot“ nur Ziffern und Satzzeichen. Die Sicherheit ist die (nicht neu normierte)
        # Wahrscheinlichkeit der besten erlaubten Klasse: widerspricht das Modell der Grammatik, bleibt sie klein.
        idx = raw.copy()
        Pa = np.where(allowed[None, :], P, -1.0)
        idx[3:] = Pa[3:].argmax(1)
        conf = P[np.arange(len(idx)), idx]
        chars = [str(cls[i]) for i in idx]
        text = ''.join(chars)
        cents = L.parse_cents(text[3:])
        cmin = float(conf.min())
        if cents is None:
            best_fail = 'Format ungültig (%s)' % text
            continue
        guess = L.fmt_cents(cents)
        if cmin < tau:
            return dict(status='nicht erkannt', reason='Sicherheit unter der Schwelle', conf=round(cmin, 4), box=ln['box'])
        # 0.4.0: Formprüfung je Glyphe – Vorlage der vorhergesagten Klasse (klassenweise Mindestkorrelation) und
        # Topologie (Zahl, Lage und Höhe der Löcher) wie bei richtigen Trainingsglyphen dieser Klasse.
        bad = pot_shape_failures(bundle, Xg, chars)
        if bad:
            return dict(status='unsicher', reason='Formprüfung je Glyphe nicht bestanden (%s)' % ', '.join(bad[:4]),
                        text_guess=guess, conf=round(cmin, 4), box=ln['box'])
        # 0.4.0: Zweitmeinung – die Vorlagenkorrelation (anderes Verfahren, gleiche Merkmale) muss jede Ziffer und jedes
        # Satzzeichen gleich lesen. Fängt Verwechslungen ähnlicher Ziffern (6/8, 6/0) in abweichender Darstellung ab,
        # bei denen das lineare Modell sicher, aber falsch ist (Entwicklung: dev4-00270, kräftige Glättung).
        dis = pot_template_disagreement(bundle, Xg, chars, method)
        if dis:
            return dict(status='unsicher', reason='Verfahren uneinig (%s)' % ', '.join(dis[:4]), text_guess=guess,
                        conf=round(cmin, 4), box=ln['box'])
        # 0.3.0 (L-35/L-41): Glyphenzählung über Ziffernabstand und Lücken (tnum)
        chk = digit_pitch_check([g['box'] for g in ln['glyphs']], chars)
        if chk is not None:
            return dict(status='unsicher', reason=chk, text_guess=guess, conf=round(cmin, 4), box=ln['box'])
        # 0.4.0: Schriftprüfung – weicht das Schriftbild (Ziffernabstand, Ziffernbreite, Strichstärke, x-Höhe) vom
        # Bereich der Trainingsschrift ab, gilt der Wert als „unsicher“ (unbekannte Systemschrift).
        fchk = font_check(bundle, ln, chars)
        if fchk is not None:
            return dict(status='unsicher', reason=fchk, text_guess=guess, conf=round(cmin, 4), box=ln['box'])
        return dict(status='erkannt', cents=int(cents), text=guess, conf=round(cmin, 4), box=ln['box'])
    return dict(status='nicht erkannt', reason=best_fail or 'keine Zeile beginnt mit „Pot“')


def pot_line_stats(glyphs, chars):
    """Schriftbild einer Pot-Zeile (relativ zur Versalhöhe): Ziffernabstand, Ziffernbreite, Strichstärke, x-Höhe."""
    boxes = [g['box'] for g in glyphs]
    tall = [b[3] - b[1] for b, c in zip(boxes, chars) if c.isdigit() or c == 'P']
    if not tall:
        return None
    lh = float(np.median(tall))
    if lh <= 0:
        return None
    dig = [(b, g) for b, g, c in zip(boxes, glyphs, chars) if c.isdigit()]
    steps = []
    for i in range(4, len(chars)):
        if chars[i].isdigit() and chars[i - 1].isdigit():
            steps.append(((boxes[i][0] + boxes[i][2]) - (boxes[i - 1][0] + boxes[i - 1][2])) / 2.0)
    st = dict(width=float(np.median([b[2] - b[0] for b, _ in dig])) / lh if dig else None,
              stroke=float(np.median([g.get('stroke', 0.0) for _, g in dig])) if dig else None,
              pitch=float(np.median(steps)) / lh if steps else None,
              xheight=(boxes[1][3] - boxes[1][1]) / lh if len(boxes) > 1 else None)
    return st


def font_check(bundle, ln, chars):
    rng = (bundle.get('plaus') or {}).get('pot_font')
    if not rng:
        return None
    st = pot_line_stats(ln['glyphs'], chars)
    if st is None:
        return 'Schriftbild nicht bestimmbar'
    out = []
    names = dict(width='Ziffernbreite', stroke='Strichstärke', pitch='Ziffernabstand', xheight='x-Höhe')
    for k, (lo, hi) in rng.items():
        v = st.get(k)
        if v is not None and not (lo <= v <= hi):
            out.append('%s %.3f außerhalb [%.3f; %.3f]' % (names.get(k, k), v, lo, hi))
    return ('Schriftbild weicht von der Trainingsschrift ab: ' + '; '.join(out)) if out else None


def pot_template_disagreement(bundle, Xg, chars, method):
    """Positionen nach „Pot“, an denen die Vorlagenkorrelation (beste erlaubte Klasse) anders liest als `method`."""
    tm = bundle['models']['pot'].get('template')
    if tm is None or method == 'template' or len(chars) <= 3:
        return []
    cls = np.array(tm.classes)
    allowed = np.isin(cls, list(DIGITS) + [',', '.'])
    z = np.where(allowed[None, :], tm.logits(Xg[3:]), -np.inf)
    alt = cls[z.argmax(1)]
    return ['%d:%s/%s' % (i + 3, chars[i + 3], a) for i, a in enumerate(alt) if a != chars[i + 3]]


def pot_shape_failures(bundle, Xg, chars):
    """Liste der Glyphen, die Vorlagen- oder Topologieprüfung ihrer Klasse nicht bestehen (Satzzeichen ausgenommen)."""
    pl = (bundle.get('plaus') or {})
    pc = pl.get('pot_cls') or {}
    tm = bundle['models']['pot'].get('template')
    bad = []
    if tm is None:
        return bad
    ncc = tm.logits(Xg)
    for i, ch in enumerate(chars):
        if ch in ',.':
            continue
        spec = pc.get(ch)
        ci = tm.classes.index(ch)
        lim = spec['ncc'] if spec else pl.get('pot', -1.0)
        if ncc[i, ci] < lim:
            bad.append('%d:%s Vorlage %.2f<%.2f' % (i, ch, ncc[i, ci], lim))
            continue
        if not spec:
            continue
        t = Xg[i, POT_TOPO]
        nh = int(np.argmax(t[:3]))
        if nh not in spec['nh']:
            bad.append('%d:%s %d Löcher' % (i, ch, nh))
            continue
        if nh >= 1 and spec.get('cy') and spec.get('hh'):
            if not (spec['cy'][0] <= t[3] <= spec['cy'][1]) or not (spec['hh'][0] <= t[4] <= spec['hh'][1]):
                bad.append('%d:%s Lochlage %.2f/%.2f' % (i, ch, t[3], t[4]))
    return bad


def digit_pitch_check(boxes, chars):
    """Prüft die Ziffernfolge nach „Pot“ auf gleichmäßige Abstände (Tabellenziffern). None = plausibel, sonst Grund."""
    d = [(b, c) for b, c in zip(boxes[3:], chars[3:])]
    digits = [(b, c) for b, c in d if c.isdigit()]
    if len(digits) < 3:
        return None
    widths = np.array([b[2] - b[0] for b, _ in digits], float)
    wmed = float(np.median(widths))
    if wmed <= 0:
        return 'Glyphenbreite unbestimmt'
    if widths.max() > 1.45 * wmed and widths.max() - wmed >= 2:
        return 'Glyphe zu breit (verschmolzene Ziffern?)'
    # 0.3.0 Nachtrag (L-41): Lücken zwischen aufeinanderfolgenden Glyphen der Zahl (auch neben Satzzeichen). Eine nicht
    # segmentierte Ziffer hinterlässt eine Lücke von etwa einer Ziffernbreite.
    gaps = [d[i][0][0] - d[i - 1][0][2] for i in range(1, len(d))]
    pos = [g for g in gaps if g > 0]
    gmed = float(np.median(pos)) if pos else 0.0
    if gaps and max(gaps) > max(3.0 * gmed + 1.0, 0.45 * wmed):
        return 'Lücke in der Zahl (fehlende Glyphe?)'
    # Abstände benachbarter Ziffern ohne Satzzeichen dazwischen
    steps = []
    for i in range(1, len(d)):
        (b0, c0), (b1, c1) = d[i - 1], d[i]
        if c0.isdigit() and c1.isdigit():
            steps.append(((b1[0] + b1[2]) - (b0[0] + b0[2])) / 2.0)
    if len(steps) < 2:
        return None
    pitch = float(np.median(steps))
    if pitch <= 0:
        return 'Ziffernabstand unbestimmt'
    if max(steps) > 1.5 * pitch or min(steps) < 0.6 * pitch:
        return 'Ziffernabstand unregelmäßig (fehlende oder zusätzliche Glyphe?)'
    return None


def recognize(src, bundle, method=None):
    t0 = time.perf_counter()
    an = analyze(src)
    res = decide(an, bundle, method)
    res['timing_ms'] = round((time.perf_counter() - t0) * 1000, 1)
    return res


def summary_text(res):
    lines = ['Tisch: %s' % ('nicht gefunden' if not res['table'] else res['table']['layout'])]
    names = {'board': 'Board', 'hero': 'Eigene Karten'}
    for g, vals in res['positions'].items():
        lines.append('%-14s %s' % (names.get(g, 'Platz ' + g[1:]) + ':', ' '.join(v or '??' for v in vals)))
    p = res['pot']
    lines.append('Pot:           %s' % (p['text'] + ' (Sicherheit %.3f)' % p['conf'] if p and p['status'] == 'erkannt'
                                       else 'nicht erkannt (%s)' % (p or {}).get('reason', '')))
    for c in res['cards']:
        if c['status'] in ('nicht erkannt', 'teilweise erkannt'):
            lines.append('  Hinweis: %s Slot %s – %s (%s)' % (c['group'], c['slot'], c['status'], c.get('reason', '')))
    for w in res['warnings']:
        lines.append('  Warnung: ' + w)
    lines.append('Verfahren: %s, Zeit %.0f ms' % (res['classifier'], res.get('timing_ms', 0)))
    return '\n'.join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description='Offline-Erkennung von Karten und Pot in Bildern der eigenen PokerTrainer-Oberfläche')
    ap.add_argument('images', nargs='+')
    ap.add_argument('--model', default=DEFAULT_MODEL)
    ap.add_argument('--method', choices=METHODS, default=None, help='Standard: auf den Validierungsdaten ausgewähltes Verfahren')
    ap.add_argument('--json', action='store_true', help='Ergebnis als JSON ausgeben')
    a = ap.parse_args(argv)
    if not os.path.exists(a.model):
        print('Modelldatei fehlt: %s\nZuerst trainieren: python3 vision/generate.py && python3 vision/evaluate.py' % a.model, file=sys.stderr)
        return 2
    bundle = load_models(a.model)
    for p in a.images:
        res = recognize(p, bundle, a.method)
        res['image'] = os.path.basename(p)
        if a.json:
            print(json.dumps(res, ensure_ascii=False))
        else:
            print('== %s' % p)
            print(summary_text(res))
    return 0


if __name__ == '__main__':
    sys.exit(main())
