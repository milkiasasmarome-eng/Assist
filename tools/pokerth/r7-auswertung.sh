#!/bin/bash
# Auswertung R7 nach docs/VISION_KRITERIEN_POKERTH_R7.md (feste Reihenfolge; Profil fest, keine Kalibrierung in R7).
# Aufruf: tools/pokerth/r7-auswertung.sh <aufnahme> <tesseract-ordner>   (vorher: labels.json mit P4 abgelesen und eingecheckt)
set -e
D=$1; T=$2; R=$(cd "$(dirname "$0")/../.." && pwd); P=$R/tests/fixtures/pokerth/profil-pokerth-1.1.2.json; O=$R/tests/results/v05/pokerth-r7
mkdir -p "$O"; cd "$R"
echo "40cfcb11c905cf55a0721a8821f3aaa3843a2913aa5b7e777b5121d91cdf8391  $P" | sha256sum -c -
OCR_CACHE=$D/ocr-frames.json TESS_DIR=$T nice node tools/ocr/machbarkeit-log.mjs "$D" 1 100000 "$O/protokoll-ocr.json" > /dev/null
PROFILE=$P P4_SEED=p4-R7 nice node tools/pokerth/evaluate-r5.mjs "$D" --dump-frames "$D/frames-dump.json"
PROFILE=$P P4_SEED=p4-R7 nice node tools/pokerth/evaluate-r5.mjs "$D" "$O/bild.json" > /dev/null
nice node tools/ocr/machbarkeit-kette.mjs "$D" "$D/ocr-frames.json" "$D/frames-dump.json" "$O/kette.json" > /dev/null
echo fertig
