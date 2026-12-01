#!/bin/bash
# Auswertung R8 nach docs/VISION_KRITERIEN_POKERTH_R8.md (feste Reihenfolge; Profil fest, keine Kalibrierung an R8; Produktlogik).
# Aufruf: tools/pokerth/r8-auswertung.sh <aufnahme> <programm (Linux-Build des eingefrorenen Commits)>
#   vorher: labels.json (Stack-Stichprobe p4-R8) manuell abgelesen und eingecheckt
set -e
D=$1; E=$2; R=$(cd "$(dirname "$0")/../.." && pwd); P=$R/tests/fixtures/pokerth/profil-pokerth-1.1.2.json; O=$R/tests/results/v06/pokerth-r8
mkdir -p "$O"; cd "$R"
echo "40cfcb11c905cf55a0721a8821f3aaa3843a2913aa5b7e777b5121d91cdf8391  $P" | sha256sum -c -
# eingefrorener Stand (Prüfbefund M7): Commit und Prüfsumme der relevanten Bäume einschließlich Werkzeuge und Desktop-Tests
git diff --quiet HEAD -- src app desktop models tools tests/desktop || { echo "Arbeitsbaum geändert – kein eingefrorener Stand"; exit 3; }
printf '{"commit":"%s","tree":"%s","time":"%s"}\n' "$(git rev-parse HEAD)" "$(git rev-parse HEAD:)" "$(date -u +%FT%TZ)" > "$O/stand.json"
rm -f "$D/ocr-frames.json" "$D/frames-dump.json"   # kein wiederverwendeter Zwischenstand
PDB=$(ls "$D"/home/.pokerth/log-files/*.pdb | head -1)
PROFILE=$P P4_SEED=p4-R8 nice node --no-warnings tools/pokerth/evaluate-r5.mjs "$D" --dump-frames "$D/frames-dump.json"
FRAMES_DUMP=$D/frames-dump.json OCR_CACHE=$D/ocr-frames.json TESS_DIR=$R nice node --no-warnings tools/ocr/machbarkeit-log.mjs "$D" 1 100000 "$O/protokoll-ocr.json" > /dev/null
PROFILE=$P P4_SEED=p4-R8 nice node --no-warnings tools/pokerth/evaluate-r5.mjs "$D" "$O/bild.json" > /dev/null
nice node --no-warnings tools/ocr/machbarkeit-kette.mjs "$D" "$D/ocr-frames.json" "$D/frames-dump.json" "$O/kette.json" > /dev/null
set +e
nice node tests/desktop/textlog.mjs "$E" "$D" "$P" "$PDB" "$O/anwendung.json" > /dev/null; RC=$?
echo "{\"anwendungExit\":$RC}" > "$O/anwendung-exit.json"
echo "fertig (Anwendung: Exit $RC)"
