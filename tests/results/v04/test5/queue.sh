#!/bin/bash
# Abschlusstest test5 (Präregistrierung docs/STRATEGIE_VALIDIERUNG_0.4.md), Tischblöcke zu 10, fortsetzbar (fertige Blöcke werden übersprungen)
cd /home/claude/wt/test5
B=tests/results/v04/test5/blocks
jobs=()
for s in 0 10 20 30 40 50 60 70 80 90; do jobs+=("pai-040 $s" "pai-020 $s"); done
for s in 0 10 20 30 40; do jobs+=("pai-040-noml $s" "pai-030 $s" "tag $s"); done
for s in 0 10; do jobs+=("pai-010 $s" "pai-040-base $s" "pai-040-adaptive $s"); done
printf '%s\n' "${jobs[@]}" | xargs -P 2 -L 1 bash -c '
v=$0; s=$1; f='"$B"'/$v-$s.json
[ -f "$f" ] && exit 0
PAI_SAMPLES=600 nice -n 3 node tools/strategy-eval-03.js test5 2000 10 "$v" "$f.tmp.json" --von $s > /home/claude/t5logs/$v-$s.out 2> /home/claude/t5logs/$v-$s.log && \
  for x in .raw .folds .ms ""; do [ -f "'"$B"'/$v-$s.json.tmp$x.json" ] && mv "'"$B"'/$v-$s.json.tmp$x.json" "'"$B"'/$v-$s$x.json"; done
echo "$(date +%H:%M) fertig $v $s" >> /home/claude/t5logs/queue.log'
echo "$(date +%H:%M) ALLE FERTIG" >> /home/claude/t5logs/queue.log
