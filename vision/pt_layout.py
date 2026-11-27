"""Geometrie, Farben und Schriften der Tischansicht des PokerTrainers 2.0.

Einzige nachgebildete Oberfläche ist der PokerTrainer des Nutzers (eigene Trainingsumgebung).
Quellen im PokerTrainer-Repository (nur gelesen, nicht verändert):
  - assets/css/app.css, Abschnitte „Tisch“, „Karten“ und „Schmale Bildschirme“ (@media max-width:600px)
  - assets/js/ui/app.js: cardHtml(), backHtml(), renderSeats(), renderCenter(), potsHtml()
  - assets/js/engine/core.js: RANK_LABEL, SUIT_SYM, fmt()
Alle Längen in CSS-Pixeln; der Generator multipliziert mit dem Gerätepixelverhältnis (DPR).
Varianten nur innerhalb dieser Oberfläche: Darstellung hell/dunkel (Einstellung „theme“),
vierfarbiges Deck (Einstellung „fourColor“) und das eigene responsive Layout (Desktop/Tablet bzw. Smartphone).
"""
import hashlib
import os

MODULE_VERSION = "0.2.0"
DATASET_FORMAT = "pai.vision.dataset/1"
RESULT_FORMAT = "pai.vision.result/1"

# Kartenwerte und Farben wie im PokerTrainer (core.js): Karte c -> Rang c>>2, Farbe c&3
RANK_LABELS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
RANK_CODES = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A']
SUIT_CODES = ['c', 'd', 'h', 's']                      # 0 Kreuz, 1 Karo, 2 Herz, 3 Pik
SUIT_SYMBOLS = ['♣', '♦', '♥', '♠']  # PokerTrainer hängt U+FE0E an (Textdarstellung)
SUIT_NAMES_DE = {'c': 'Kreuz', 'd': 'Karo', 'h': 'Herz', 's': 'Pik'}
POT_GLYPHS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '.', 'P', 'o', 't']


def hexrgb(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# :root-Variablen (hell) und [data-theme=dark]
THEMES = {
    'light': dict(room='#e6e4df', ink='#15181b', muted='#565c63', panel='#fbfaf7', line='#d1cec6',
                  rail='#3b2d24', shadow_a=0.18),
    'dark': dict(room='#0e1113', ink='#ebe9e4', muted='#a0a7ae', panel='#171b1e', line='#2d343a',
                 rail='#2b211b', shadow_a=0.5),
}
COLORS = dict(
    felt_hi='#1b7d67', felt='#11604f', felt_lo='#0a4438', card='#fbf8f0',
    suit_red='#c3332b', suit_black='#16181b', four_d='#1f5fbf', four_c='#1d7a3c',
    accent='#cf3f2c', center_text='#eef5f1', back1='#8e2a22', back2='#a8352b', back_border='#f3ece0',
    lastact_bg='#1d2226', active='#f1c94b', good='#1d7f47',
    chip_d_bg='#ffffff', chip_d_fg='#111111', chip_sb_bg='#3a73c2', chip_sb_fg='#ffffff',
    chip_bb_bg='#d6a92b', chip_bb_fg='#111111',
)


def suit_color(suit, four_color):
    """Farbe des Kartensymbols (cardHtml + .card.red + .four .card.s-d/.s-c)."""
    if four_color and suit == 'd':
        return hexrgb(COLORS['four_d'])
    if four_color and suit == 'c':
        return hexrgb(COLORS['four_c'])
    return hexrgb(COLORS['suit_red'] if suit in ('d', 'h') else COLORS['suit_black'])


# Kartengrößen: (Breite, Höhe, Schriftgröße Rang, Schriftgröße Symbol, padding-top, border-radius)
LAYOUTS = {
    'desktop': dict(
        felt_inset=(0.13, 0.11, 0.12, 0.11),           # oben, rechts, unten, links (.felt inset)
        seats={0: (0.50, 0.89), 1: (0.12, 0.69), 2: (0.12, 0.31), 3: (0.50, 0.12), 4: (0.88, 0.31), 5: (0.88, 0.69)},
        bets={0: (0.50, 0.66), 1: (0.33, 0.58), 2: (0.33, 0.42), 3: (0.50, 0.30), 4: (0.67, 0.42), 5: (0.67, 0.58)},
        card={'normal': (36, 50, 15, 19, 3, 6), 'lg': (48, 66, 20, 26, 3, 6), 'board': (50, 68, 20, 27, 3, 6)},
        hole_gap=4, board_gap=6, board_min_h=66, center_top=0.46, center_gap=7,
        pot_font=15, pot_pad=(3, 12), result=True, result_font=14, result_pad=(6, 10),
        plate_w=170, plate_pad=(6, 9), plate_font=14, nm_font=15, pos_font=12, hud_font=12, hud2_font=12,
        hud_label=True, hud2_wrap=True,
        hole_place={0: ('above', 8), 1: ('right', 8), 2: ('right', 8), 3: ('below', 8), 4: ('left', 8), 5: ('left', 8)},
        chip_side={0: ('left', 28), 1: ('left', 28), 2: ('left', 28), 3: ('left', 28), 4: ('right', 28), 5: ('right', 28)},
        logo_font=22, logo_top=0.72, pot_line=1.45,
    ),
    'mobile': dict(
        felt_inset=(0.14, 0.04, 0.13, 0.04),
        seats={0: (0.50, 0.90), 1: (0.17, 0.67), 2: (0.17, 0.31), 3: (0.50, 0.10), 4: (0.83, 0.31), 5: (0.83, 0.67)},
        bets={0: (0.50, 0.74), 1: (0.42, 0.60), 2: (0.42, 0.37), 3: (0.50, 0.27), 4: (0.58, 0.37), 5: (0.58, 0.60)},
        card={'normal': (25, 36, 12, 14, 2, 6), 'lg': (38, 54, 16, 21, 2, 6), 'board': (35, 49, 15, 19, 2, 6)},
        hole_gap=4, board_gap=3, board_min_h=50, center_top=0.48, center_gap=7,
        pot_font=13, pot_pad=(2, 8), result=False, result_font=14, result_pad=(6, 10),
        plate_w=122, plate_pad=(5, 6), plate_font=12, nm_font=13, pos_font=12, hud_font=11, hud2_font=11,
        hud_label=False, hud2_wrap=True,
        hole_place={0: ('above', 6), 1: ('above', 4), 2: ('below', 4), 3: ('below', 6), 4: ('below', 4), 5: ('above', 4)},
        chip_side={0: ('left', 28), 1: ('right', 27), 2: ('right', 27), 3: ('left', 28), 4: ('left', 27), 5: ('left', 27)},
        logo_font=14, logo_top=0.72, pot_line=1.45,
    ),
}

# Seitenrand um das .table-Element (Raumfarbe), damit Namensschilder und Marker vollständig im Bild liegen
CANVAS_MARGIN = (48, 16)  # (x, y) in CSS-Pixeln

FONT_FILES = {
    'rank': '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf',   # .card b{font-weight:750} -> 800
    'bold': '/usr/share/fonts/opentype/inter/Inter-Bold.otf',        # 650/700
    'semibold': '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf',  # 600
    'medium': '/usr/share/fonts/opentype/inter/Inter-Medium.otf',    # 500
    'regular': '/usr/share/fonts/opentype/inter/Inter-Regular.otf',  # 400
    'logo': '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf',   # 800
    'symbol': '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',     # .card i: "Segoe UI Symbol","DejaVu Sans",…
}
FONT_NOTE = ("system-ui wird in der Linux-Testumgebung des PokerTrainers (fc-match system-ui) zu Inter aufgelöst, "
             "die Kartensymbole zu DejaVu Sans (erste installierte Schrift aus der CSS-Liste). "
             "Unter Windows/macOS rendert der Trainer mit anderen Systemschriften.")


def font_fingerprint():
    out = {}
    for k, p in sorted(FONT_FILES.items()):
        if not os.path.exists(p):
            raise FileNotFoundError('Schriftdatei fehlt: %s (%s)' % (p, k))
        with open(p, 'rb') as fh:
            out[k] = {'file': p, 'sha256': hashlib.sha256(fh.read()).hexdigest()}
    return out


def fmt_cents(u):
    """Wie PT.util.fmt: Betrag in Cent -> „1.234,50“."""
    neg = u < 0
    u = abs(int(round(u)))
    w, c = divmod(u, 100)
    s = '{:,}'.format(w).replace(',', '.')
    return ('−' if neg else '') + s + ',' + ('%02d' % c)


def parse_cents(text):
    """„1.234,50“ -> 123450; None bei ungültigem Format."""
    import re
    if not re.fullmatch(r'\d{1,3}(\.\d{3})*,\d{2}', text or ''):
        return None
    w, c = text.split(',')
    return int(w.replace('.', '')) * 100 + int(c)


def felt_box(layout, W, H):
    t, r, b, l = LAYOUTS[layout]['felt_inset']
    return (l * W, t * H, W - r * W, H - b * H)


def table_from_felt(layout, fx0, fy0, fx1, fy1):
    """Umkehrung von felt_box: Tischrechteck aus dem gefundenen Filz (für den Erkenner)."""
    t, r, b, l = LAYOUTS[layout]['felt_inset']
    W = (fx1 - fx0) / (1 - l - r)
    H = (fy1 - fy0) / (1 - t - b)
    x0 = fx0 - l * W
    y0 = fy0 - t * H
    return (x0, y0, x0 + W, y0 + H)


def card_order_key(group):
    order = {'board': 0, 'hero': 1}
    return order.get(group, 2), group
