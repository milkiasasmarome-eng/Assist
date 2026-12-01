#!/bin/bash
# Abschlusstest test6 – Ausführung und Wiederaufnahme (Plan: docs/KALIBRIERUNG_0.5.md, Abschnitt „Vollständiger Plan test6“).
# Code eingefroren auf Commit 36436c5 (eigener Arbeitsbaum), Ergebnisse als Blöcke zu 8 Tischen direkt in dieses Repository
# (tests/results/v05/test6/blocks). Fertige Blöcke werden übersprungen; ein abgebrochener Block wird vollständig neu gerechnet
# (Ergebnis erst nach Abschluss umbenannt, L-65). Gleicher Seed je Tisch für alle Varianten: "test6-<tisch>".
# Aufruf: tools/test6/run.sh [prozesse=3] [arbeitsbaum=/tmp/pai-test6wt]
set -e
REPO=$(cd "$(dirname "$0")/../.." && pwd)
P=${1:-3}; WT=${2:-/tmp/pai-test6wt}; FROZEN=36436c594726383a03cedd525ef8605c571b1550
if [ ! -d "$WT" ]; then git -C "$REPO" worktree add -q "$WT" "$FROZEN" --detach; fi
[ "$(git -C "$WT" rev-parse HEAD)" = "$FROZEN" ] || { echo "Arbeitsbaum steht nicht auf $FROZEN"; exit 1; }
[ -z "$(git -C "$WT" status --porcelain -- src tools models)" ] || { echo "Arbeitsbaum verändert"; exit 1; }
[ -e "$WT/node_modules" ] || ln -s "$REPO/node_modules" "$WT/node_modules"
# Nur für den Wiederaufnahmetest (nie für test6 selbst ändern): T6_POOL, T6_HANDS, T6_OUT, T6_SMALL=1
POOL=${T6_POOL:-test6}; HANDS=${T6_HANDS:-2000}; export POOL HANDS T6_TABLES
B="${T6_OUT:-$REPO/tests/results/v05/test6}/blocks"; L="${T6_OUT:-$REPO/tests/results/v05/test6}/logs"; mkdir -p "$B" "$L"
jobs=()
if [ -n "$T6_SMALL" ]; then jobs=("pai-050 0" "pai-040 0" "pai-050 8" "pai-040 8"); else
for s in $(seq 0 8 368); do jobs+=("pai-050 $s" "pai-040 $s"); done          # 376 Tische je Variante
for s in $(seq 0 8 96); do jobs+=("pai-040-noml $s" "tag $s"); done          # 100 Tische (letzter Block 4)
fi
printf '%s\n' "${jobs[@]}" | (cd "$WT" && xargs -P "$P" -L 1 bash -c '
v=$0; s=$1; n=8; [ $v = pai-040-noml -o $v = tag ] && [ $s -ge 96 ] && n=4
f='"$B"'/$v-$s.json; [ -f "$f" ] && exit 0
n=${T6_TABLES:-$n}; PAI_SAMPLES=600 nice -n 3 node tools/strategy-eval-03.js $POOL $HANDS $n "$v" "$f.tmp.json" --von $s > '"$L"'/$v-$s.out 2> '"$L"'/$v-$s.log && \
  for x in .raw .folds .ms ""; do [ -f "'"$B"'/$v-$s.json.tmp$x.json" ] && mv "'"$B"'/$v-$s.json.tmp$x.json" "'"$B"'/$v-$s$x.json"; done
echo "$(date +%FT%T) fertig $v $s" >> '"$L"'/queue.log')
echo "$(date +%FT%T) ALLE FERTIG" >> "$L/queue.log"
