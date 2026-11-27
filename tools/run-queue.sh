#!/usr/bin/env bash
# Führt Befehle aus einer Datei (eine Zeile je Befehl) mit P parallelen Prozessen aus (Standard 2).
# Jede Zeile läuft in einem eigenen Prozess mit eigener Ergebnisdatei (L-37); Protokoll je Zeile in <logdir>/<nr>.log.
# Aufruf: tools/run-queue.sh <befehlsdatei> <logdir> [P]
set -u
file="$1"; logdir="$2"; P="${3:-2}"
mkdir -p "$logdir"
nl -ba -w3 -s'|' "$file" | grep -v '|\s*$' | xargs -P "$P" -I{} bash -c 'line="{}"; nr="${line%%|*}"; cmd="${line#*|}"; echo "$(date -u +%FT%TZ) start $nr: $cmd" >> "'"$logdir"'/queue.log"; bash -c "$cmd" > "'"$logdir"'/$nr.log" 2>&1; echo "$(date -u +%FT%TZ) ende $nr ($?)" >> "'"$logdir"'/queue.log"'
