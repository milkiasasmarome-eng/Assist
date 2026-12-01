#!/bin/bash
# Übersicht zum manuellen Ablesen von Stacks: je Bild die 6 Stack-Bereiche, 4-fach vergrößert, beschriftet „Bild/Sitz“.
# Aufruf: tools/pokerth/montage.sh <aufzeichnung> <ausgabe.png> <bild1.png> [bild2.png …]
REC=$1; OUT=$2; shift 2
TMP=$(mktemp -d)
# Sitz 1..6 (Protokollnummerierung): „$“-Spalte x0, Textmitte yc (wie tools/pokerth/profile.mjs)
POS=("486 378" "279 378" "72 343" "72 87" "279 52" "486 52")
i=0
for F in "$@"; do
  for s in 1 2 3 4 5 6; do
    set -- ${POS[$((s-1))]}
    convert "$REC/frames/$F" -crop 60x16+$(( $1 - 2 ))+$(( $2 - 8 )) +repage -scale 400% "$TMP/$(printf %03d $i)-$s.png"
  done
  i=$((i+1))
done
montage "$TMP"/*.png -tile 6x -geometry +4+4 -background white -label '%f' -pointsize 14 "$OUT" 2>/dev/null || montage "$TMP"/*.png -tile 6x -geometry +4+4 "$OUT"
rm -rf "$TMP"
